import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import type { Request } from 'express';
import { fileService, toFileItem } from '../services/fileService';
import { activityService } from '../services/activityService';
import { settingsService } from '../services/settingsService';
import { serveRange } from '../services/streamService';
import { simpleRateLimit } from '../middleware/auth';
import type { Server } from 'socket.io';
import { INCOMING_DIR } from '../config';

interface RequestWithNames extends Request {
  savedNames?: string[];
}

const router = Router();

async function emitFilesUpdate(io: Server, folderId: string): Promise<void> {
  const files = await fileService.getFiles(folderId);
  io.emit('files:update', files.map(toFileItem));
}

function buildUpload() {
  const maxFileSize = settingsService.get().maxFileSize;
  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, INCOMING_DIR),
    filename: (req, file, cb) => {
      const safe = fileService.sanitizeFileName(file.originalname);
      const unique = `${Date.now()}-${safe}`;
      const names = ((req as RequestWithNames).savedNames = (req as RequestWithNames).savedNames ?? []);
      names.push(unique);
      cb(null, unique);
    },
  });
  return multer({ storage, limits: { fileSize: maxFileSize, files: 50 } });
}

export function filesRouter(io: Server): Router {
  // Get all files for a specific folder
  router.get('/', async (req, res) => {
    try {
      const folderId = (req.query.folderId as string) || 'shared'; // default or request
      const files = await fileService.getFiles(folderId);
      res.json(files.map(toFileItem));
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  const upload = buildUpload();

  router.post(
    '/upload',
    simpleRateLimit(120, 60_000),
    (req, res) => {
      if (req.device && req.device.approved !== 1) {
        res.status(403).json({ error: 'Access denied — Uploads require administrator approval' });
        return;
      }
      upload.array('files', 50)(req, res, async (err) => {
        if (err) {
          if ((err as NodeJS.ErrnoException & { code?: string }).code === 'LIMIT_FILE_SIZE') {
            res.status(413).json({ error: 'One or more files exceed the maximum upload size' });
            return;
          }
          if ((err as NodeJS.ErrnoException & { code?: string }).code === 'LIMIT_FILE_COUNT') {
            res.status(400).json({ error: 'Too many files in a single upload' });
            return;
          }
          res.status(400).json({ error: err.message });
          return;
        }
        
        const names = (req as RequestWithNames).savedNames ?? [];
        if (names.length === 0) {
          res.status(400).json({ error: 'No files uploaded' });
          return;
        }

        const folderId = (req.body.folderId as string) || 'shared'; // Or resolve folder
        const items = [];

        try {
          for (const tempName of names) {
            const tempPath = path.join(INCOMING_DIR, tempName);
            // tempName format is "<timestamp>-<sanitizedOriginalName>"
            const dash = tempName.indexOf('-');
            const originalName = dash >= 0 ? tempName.slice(dash + 1) : tempName;

            const record = await fileService.addFile({
              folderId,
              name: originalName,
              size: fs.statSync(tempPath).size,
              mimeType: 'application/octet-stream', // fallback or lookup
              tempPath,
              uploadedBy: req.device?.deviceId || 'CLIENT',
            });

            items.push(toFileItem(record));
            await activityService.add('upload', `Uploaded ${record.name}`, req.device?.deviceId || null, req.ip);
          }

          await emitFilesUpdate(io, folderId);
          res.json({ files: items });
        } catch (uploadErr: any) {
          // Clean up any temp files left behind on failure
          for (const tempName of names) {
            try { fs.unlinkSync(path.join(INCOMING_DIR, tempName)); } catch { /* ignore */ }
          }
          res.status(500).json({ error: uploadErr.message });
        }
      });
    }
  );

  // Helper to determine accurate video/media MIME types for browser players
  const getMimeType = (fileName: string): string => {
    const ext = fileName.split('.').pop()?.toLowerCase() || '';
    const mimes: Record<string, string> = {
      'mp4': 'video/mp4',
      'webm': 'video/webm',
      'ogg': 'video/ogg',
      'mov': 'video/quicktime',
      'mkv': 'video/x-matroska',
      'mp3': 'audio/mpeg',
      'wav': 'audio/wav',
      'png': 'image/png',
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'gif': 'image/gif',
      'webp': 'image/webp',
      'svg': 'image/svg+xml',
      'pdf': 'application/pdf',
      'txt': 'text/plain',
    };
    return mimes[ext] || 'application/octet-stream';
  };

  router.get('/:id/preview', async (req, res) => {
    try {
      const file = await fileService.getFile(req.params.id);
      if (!file) {
        res.status(404).json({ error: 'File not found' });
        return;
      }

      if (!fs.existsSync(file.physicalPath)) {
        res.status(404).json({ error: 'Physical file not found' });
        return;
      }

      const mimeType = getMimeType(file.name);
      serveRange(req, res, file.physicalPath, file.size, mimeType);
    } catch (err: any) {
      res.status(400).json({ error: 'Invalid file request' });
    }
  });

  router.get('/:id/stream.mp4', async (req, res) => {
    try {
      const file = await fileService.getFile(req.params.id);
      if (!file) {
        res.status(404).json({ error: 'File not found' });
        return;
      }
      if (!fs.existsSync(file.physicalPath)) {
        res.status(404).json({ error: 'Physical file not found' });
        return;
      }
      const mimeType = getMimeType(file.name);
      serveRange(req, res, file.physicalPath, file.size, mimeType, { contentDisposition: false });
    } catch (err: any) {
      res.status(400).json({ error: 'Invalid file request' });
    }
  });

  router.get('/:id/download', async (req, res) => {
    try {
      const file = await fileService.getFile(req.params.id);
      if (!file) {
        res.status(404).json({ error: 'File not found' });
        return;
      }
      const ascii = file.name.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, "'");
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Length', String(file.size));
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.name)}`
      );
      fs.createReadStream(file.physicalPath).pipe(res);
      await activityService.add('download', `Downloaded ${file.name}`, req.device?.deviceId || null, req.ip);
    } catch {
      res.status(400).json({ error: 'Invalid file download' });
    }
  });

  router.delete('/:id', simpleRateLimit(60, 60_000), async (req, res) => {
    if (req.device && req.device.approved !== 1) {
      res.status(403).json({ error: 'Access denied — Deletions require administrator approval' });
      return;
    }
    if (!settingsService.get().allowDeletion) {
      res.status(403).json({ error: 'Deletion is disabled on this server' });
      return;
    }
    try {
      const file = await fileService.getFile(req.params.id);
      if (!file) {
        res.status(404).json({ error: 'File not found' });
        return;
      }
      await fileService.deleteFile(req.params.id);
      await activityService.add('delete', `Deleted ${file.name}`, req.device?.deviceId || null, req.ip);
      await emitFilesUpdate(io, file.folderId);
      res.json({ ok: true });
    } catch {
      res.status(400).json({ error: 'Invalid delete operation' });
    }
  });

  return router;
}
