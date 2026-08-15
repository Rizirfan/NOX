import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import type { Request } from 'express';
import type { Server } from 'socket.io';
import { requireApprovedDevice, requireRoot, simpleRateLimit } from '../middleware/auth';
import { movieService, toMovieItem } from '../services/movieService';
import { playbackService } from '../services/playbackService';
import { activityService } from '../services/activityService';
import { settingsService } from '../services/settingsService';
import { serveRange } from '../services/streamService';
import { INCOMING_DIR } from '../config';

function getDeviceId(req: Request): string | null {
  if (req.device?.deviceId) return req.device.deviceId;
  const header = req.headers['x-device-id'];
  const query = req.query.deviceId;
  return (typeof header === 'string' ? header : typeof query === 'string' ? query : null);
}

// Converts a SubRip (.srt) string into WebVTT format so browsers can use it.
function srtToVtt(srt: string): string {
  const cleaned = srt.replace(/\r\n/g, '\n').replace(/^\uFEFF/, '').trim();
  let vtt = 'WEBVTT\n\n';
  for (const block of cleaned.split(/\n{2,}/)) {
    if (!block.trim()) continue;
    let lines = block.split('\n');
    while (lines.length && /^\d+$/.test(lines[0].trim())) {
      lines = lines.slice(1);
    }
    if (lines.length === 0) continue;
    const timeIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeIdx === -1) continue;
    const cueId = lines.slice(0, timeIdx).join('\n').trim();
    const timeLine = lines[timeIdx].replace(/,/g, '.');
    const text = lines.slice(timeIdx + 1).join('\n').trim();
    if (!timeLine || !text) continue;
    if (cueId) vtt += `${cueId}\n`;
    vtt += `${timeLine}\n${text}\n\n`;
  }
  return vtt;
}

export function moviesRouter(io: Server): Router {
  const router = Router();

  router.get('/', requireApprovedDevice, async (req, res) => {
    try {
      const deviceId = getDeviceId(req);
      const list = await movieService.list();
      let progressMap: Record<string, { position: number; duration: number }> = {};
      if (deviceId) {
        progressMap = await playbackService.listForFiles(
          list.map((m) => m.id),
          deviceId
        );
      }
      const items = list.map((rec) => {
        const item = toMovieItem(rec);
        const prog = progressMap[rec.id];
        return { ...item, progress: prog ? { position: prog.position, duration: prog.duration } : null };
      });
      res.json(items);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  const upload = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, INCOMING_DIR),
      filename: (_req, file, cb) => {
        const safe = movieService.sanitizeFileName(file.originalname);
        cb(null, `${Date.now()}-${safe}`);
      },
    }),
    limits: { fileSize: settingsService.get().maxFileSize, files: 20 },
  });

  router.post(
    '/upload',
    requireRoot,
    simpleRateLimit(60, 60_000),
    upload.array('files', 20),
    async (req, res) => {
      const files = req.files as Express.Multer.File[];
      if (!files || files.length === 0) {
        res.status(400).json({ error: 'No movies uploaded' });
        return;
      }
      try {
        const items = [];
        for (const f of files) {
          const record = await movieService.add({
            name: f.originalname,
            size: f.size,
            mimeType: f.mimetype || movieService.mimeOf(movieService.extensionOf(f.originalname)),
            tempPath: f.path,
            addedBy: req.session?.userId || 'ROOT',
          });
          items.push(toMovieItem(record));
          await activityService.add('upload', `Added movie ${record.name}`, null, req.ip);
        }
        io.emit('movies:update', items);
        res.json(items);
      } catch (err: any) {
        res.status(500).json({ error: err.message });
      }
    }
  );

  router.delete('/:id', requireRoot, async (req, res) => {
    try {
      const movie = await movieService.get(req.params.id);
      if (!movie) {
        res.status(404).json({ error: 'Movie not found' });
        return;
      }
      await movieService.remove(req.params.id);
      await activityService.add('delete', `Removed movie ${movie.name}`, null, req.ip);
      io.emit('movies:update', (await movieService.list()).map(toMovieItem));
      res.json({ ok: true });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  router.get('/:id/stream', requireApprovedDevice, async (req, res) => {
    try {
      const movie = await movieService.get(req.params.id);
      if (!movie) {
        res.status(404).json({ error: 'Movie not found' });
        return;
      }
      if (!fs.existsSync(movie.physicalPath)) {
        res.status(404).json({ error: 'Movie file missing on disk' });
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      if (!req.headers.range) {
        await activityService.add('download', `Streamed ${movie.name}`, getDeviceId(req), req.ip);
      }
      serveRange(req, res, movie.physicalPath, movie.size, movie.mimeType);
    } catch (err: any) {
      res.status(400).json({ error: 'Invalid stream request' });
    }
  });

  router.get('/:id/download', requireApprovedDevice, async (req, res) => {
    try {
      const movie = await movieService.get(req.params.id);
      if (!movie) {
        res.status(404).json({ error: 'Movie not found' });
        return;
      }
      if (!fs.existsSync(movie.physicalPath)) {
        res.status(404).json({ error: 'Movie file missing on disk' });
        return;
      }
      const ascii = movie.name.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, "'");
      res.setHeader('Content-Type', movie.mimeType);
      res.setHeader('Content-Length', String(movie.size));
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(movie.name)}`
      );
      fs.createReadStream(movie.physicalPath).pipe(res);
      await activityService.add('download', `Downloaded ${movie.name}`, getDeviceId(req), req.ip);
    } catch (err: any) {
      res.status(400).json({ error: 'Invalid download request' });
    }
  });

  router.get('/:id/subtitle', requireApprovedDevice, async (req, res) => {
    try {
      const movie = await movieService.get(req.params.id);
      if (!movie) {
        res.status(404).json({ error: 'Movie not found' });
        return;
      }
      const subPath = movieService.findSubtitlePath(movie.physicalPath);
      if (!subPath) {
        res.status(404).json({ error: 'No subtitle available' });
        return;
      }
      const raw = fs.readFileSync(subPath, 'utf8');
      const isVtt = path.extname(subPath).toLowerCase() === '.vtt';
      const body = isVtt ? raw : srtToVtt(raw);
      res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(body);
    } catch (err: any) {
      res.status(400).json({ error: 'Invalid subtitle request' });
    }
  });

  router.get('/:id/progress', requireApprovedDevice, async (req, res) => {
    try {
      const deviceId = getDeviceId(req);
      if (!deviceId) {
        res.status(401).json({ error: 'Device id required' });
        return;
      }
      const progress = await playbackService.getProgress(req.params.id, deviceId);
      res.json(progress ?? { position: 0, duration: 0 });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.put('/:id/progress', requireApprovedDevice, async (req, res) => {
    try {
      const deviceId = getDeviceId(req);
      if (!deviceId) {
        res.status(401).json({ error: 'Device id required' });
        return;
      }
      const body = (req.body ?? {}) as { position?: number; duration?: number };
      const position = Number(body.position) || 0;
      const duration = Number(body.duration) || 0;
      await playbackService.saveProgress(req.params.id, deviceId, position, duration);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  return router;
}
