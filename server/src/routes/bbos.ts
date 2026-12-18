import { Router } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { settingsService } from '../services/settingsService';
import { deviceService } from '../services/deviceService';
import { fileService, toFileItem } from '../services/fileService';
import { movieService, toMovieItem } from '../services/movieService';
import { playbackService } from '../services/playbackService';
import { activityService } from '../services/activityService';
import { INCOMING_DIR } from '../config';
import {
  authService,
  createSession,
  destroySession,
  getSession,
  verifyPassword,
  SESSION_TOKEN_KEY,
} from '../services/authService';
import { getBbosCompatibility, transcodeToBbos } from '../services/transcodeService';
import { RetroContext, banner, escapeHtml, layout, navBar, notice } from '../legacy/render';
import {
  ConvertRow,
  activityPage,
  convertPage,
  devicesPage,
  filesPage,
  homePage,
  loginPage,
  moviesPage,
  registerPage,
  RetroMovie,
} from '../legacy/pages';

const router = Router();

const DEVICE_COOKIE = 'nox_did';

function getCookie(req: { headers: { cookie?: string } }, name: string): string | null {
  const raw = req.headers.cookie || '';
  const m = raw.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

function setDeviceCookie(res: { setHeader: (k: string, v: string) => void }, deviceId: string): void {
  res.setHeader('Set-Cookie', `${DEVICE_COOKIE}=${encodeURIComponent(deviceId)}; Path=/; HttpOnly; Max-Age=31536000`);
}

function setSessionCookie(res: { setHeader: (k: string, v: string) => void }, token: string): void {
  res.setHeader('Set-Cookie', `${SESSION_TOKEN_KEY}=${token}; Path=/; HttpOnly; Max-Age=86400`);
}

function clearSessionCookie(res: { setHeader: (k: string, v: string) => void }): void {
  res.setHeader('Set-Cookie', `${SESSION_TOKEN_KEY}=; Path=/; HttpOnly; Max-Age=0`);
}

function isRootSession(req: any): boolean {
  const token = getCookie(req, SESSION_TOKEN_KEY);
  if (!token) return false;
  const session = getSession(token);
  return !!session && session.role === 'ROOT';
}

async function bbosTagHtml(filePath: string): Promise<string> {
  try {
    return compatTagHtml(await getBbosCompatibility(filePath));
  } catch {
    return '';
  }
}

function compatTagHtml(r: { tag: string }): string {
  if (r.tag === 'ok') return '<div style="color:#8fbf6f;font-size:12px">&#10003; BBOS-ready</div>';
  if (r.tag === 'convert') return '<div style="color:#e0a63c;font-size:12px">&#9888; Not BBOS-friendly &mdash; convert from Admin &gt; Convert</div>';
  if (r.tag === 'audio') return '<div class="muted" style="font-size:12px">Audio only</div>';
  return '';
}

const FILE_VIDEO_EXT = ['mp4', 'webm', 'mkv', 'mov', 'avi', 'm4v', 'ogv'];
const FILE_AUDIO_EXT = ['mp3', 'm4a', 'aac', 'amr', 'wav', '3gp', '3g2', 'ogg', 'wma', 'mid', 'flac'];
const BBOS_VIDEO_EXT = ['mp4', '3gp', '3g2'];
const BBOS_AUDIO_EXT = ['mp3', 'm4a', 'aac', 'amr', 'wav', '3gp', '3g2', 'ogg', 'wma', 'mid'];

function extensionOf(name: string): string {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i + 1).toLowerCase() : '';
}

function isBbosPlayable(tag: string, ext: string): boolean {
  if (tag === 'ok') return BBOS_VIDEO_EXT.includes(ext);
  if (tag === 'audio') return BBOS_AUDIO_EXT.includes(ext);
  return false;
}

interface PageCtx {
  deviceId: string;
  serverName: string;
  pending: boolean;
  blocked: boolean;
}

async function resolveContext(req: any): Promise<PageCtx | null> {
  const deviceId = getCookie(req, DEVICE_COOKIE);
  if (!deviceId) return null;
  const dev = await deviceService.get(deviceId);
  if (!dev) return null;
  return {
    deviceId: dev.deviceId,
    serverName: settingsService.get().serverName,
    pending: dev.approved !== 1,
    blocked: dev.blocked === 1,
  };
}

function retroCtx(ctx: PageCtx): RetroContext {
  return { serverName: ctx.serverName, deviceId: ctx.deviceId };
}

function withPendingNotice(ctx: PageCtx): string {
  return ctx.pending
    ? notice(
        'warn',
        'This device is registered but <b>not yet approved</b>. Approve it from the Devices page of the main N&#216;X app. (Reading is allowed in the meantime.)'
      )
    : '';
}

// ── Register / status ────────────────────────────────────────────────

router.get(['/', ''], async (req, res) => {
  const ctx = await resolveContext(req);
  if (ctx && !ctx.blocked) {
    res.redirect(302, '/bbos/home');
    return;
  }
  const settings = settingsService.get();
  res.send(
    registerPage(settings.serverName, {
      deviceId: ctx?.deviceId ?? '',
      name: ctx?.deviceId ? (await deviceService.get(ctx.deviceId))?.name ?? '' : '',
      approved: ctx ? (await deviceService.get(ctx.deviceId))?.approved ?? 0 : 0,
      blocked: ctx?.blocked ? 1 : 0,
      requireApproval: settings.requireApproval,
    })
  );
});

router.post('/register', async (req, res) => {
  const body = (req.body ?? {}) as { name?: unknown };
  const existing = getCookie(req, DEVICE_COOKIE);
  const deviceId = existing || crypto.randomUUID();
  const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : 'BlackBerry 9720';
  const ip = (req.ip || 'unknown').replace(/^::ffff:/, '');
  await deviceService.registerHttp(deviceId, name, ip);
  setDeviceCookie(res, deviceId);
  res.redirect(302, '/bbos/home');
});

// ── Authenticated pages ──────────────────────────────────────────────

router.get('/home', async (req, res) => {
  const ctx = await resolveContext(req);
  if (!ctx || ctx.blocked) {
    res.redirect(302, '/bbos');
    return;
  }
  const files = await fileService.getFiles('shared');
  const movies = await movieService.list();
  const devices = await deviceService.list();
  const online = devices.filter((d) => d.socketId).length;
  const settings = settingsService.get();
  res.send(
    homePage(retroCtx(ctx), {
      fileCount: files.length,
      movieCount: movies.length,
      deviceCount: devices.length,
      onlineCount: online,
      requireApproval: settings.requireApproval,
      allowDeletion: settings.allowDeletion,
    })
  );
});

router.get('/files', async (req, res) => {
  const ctx = await resolveContext(req);
  if (!ctx || ctx.blocked) {
    res.redirect(302, '/bbos');
    return;
  }
  const records = await fileService.getFiles('shared');
  const files = records.map(toFileItem);
  const tags: Record<string, string> = {};
  const playable: Record<string, boolean> = {};
  for (const f of files) {
    const ext = extensionOf(f.name);
    if (FILE_VIDEO_EXT.includes(ext) || FILE_AUDIO_EXT.includes(ext)) {
      const rec = records.find((r) => r.id === f.id);
      if (rec) {
        try {
          const compat = await getBbosCompatibility(rec.physicalPath);
          tags[f.id] = compatTagHtml(compat);
          playable[f.id] = isBbosPlayable(compat.tag, ext);
        } catch {
          /* skip */
        }
      }
    }
  }
  let msg = '';
  if (req.query.ok === '1') msg = notice('ok', 'File uploaded successfully.');
  if (req.query.err === 'nofile') msg = notice('warn', 'No file was selected.');
  const body = msg + withPendingNotice(ctx) + filesPage(retroCtx(ctx), files, tags, playable, {
    canUpload: !ctx.pending && !ctx.blocked,
    deviceId: ctx.deviceId,
  });
  res.send(body);
});

// ── Upload (BBOS-friendly HTML form) ────────────────────────────────

function buildBbosUpload() {
  const maxFileSize = settingsService.get().maxFileSize;
  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, INCOMING_DIR),
    filename: (req, file, cb) => {
      const safe = fileService.sanitizeFileName(file.originalname);
      const unique = `${Date.now()}-${safe}`;
      ((req as any).savedNames = (req as any).savedNames ?? []).push(unique);
      cb(null, unique);
    },
  });
  return multer({ storage, limits: { fileSize: maxFileSize, files: 20 } });
}

router.post('/upload', async (req, res) => {
  const ctx = await resolveContext(req);
  if (!ctx || ctx.blocked) {
    res.redirect(302, '/bbos');
    return;
  }
  if (ctx.pending) {
    res.status(403).send(
      layout(
        `${banner(ctx.serverName)}${navBar('files', ctx.deviceId)}${notice('err', 'Upload blocked: this device is not approved yet. Ask the administrator to approve it from the main N&#216;X app.')}<p><a class="btn ghost" href="/bbos/files" style="display:inline-block;padding:8px 16px">Back to files</a></p>`,
        { title: 'Not approved', context: retroCtx(ctx) }
      )
    );
    return;
  }

  const upload = buildBbosUpload();
  upload.array('files', 20)(req, res, async (err) => {
    if (err) {
      const msg = (err as NodeJS.ErrnoException & { code?: string }).code === 'LIMIT_FILE_SIZE'
        ? 'File is too large for this server.'
        : (err.message || 'Upload failed.');
      res.status(400).send(
        layout(
          `${banner(ctx.serverName)}${navBar('files', ctx.deviceId)}${notice('err', escapeHtml(msg))}<p><a class="btn ghost" href="/bbos/files">Back to files</a></p>`,
          { title: 'Upload error', context: retroCtx(ctx) }
        )
      );
      return;
    }

    const names = ((req as any).savedNames as string[] | undefined) ?? [];
    if (names.length === 0) {
      res.redirect(302, '/bbos/files?err=nofile');
      return;
    }

    try {
      const folderId = 'shared';
      for (const tempName of names) {
        const tempPath = path.join(INCOMING_DIR, tempName);
        const originalName = tempName.slice(tempName.indexOf('-') + 1);
        const record = await fileService.addFile({
          folderId,
          name: originalName,
          size: fs.statSync(tempPath).size,
          mimeType: 'application/octet-stream',
          tempPath,
          uploadedBy: ctx.deviceId,
        });
        await activityService.add('upload', `Uploaded ${record.name}`, ctx.deviceId, req.ip);
      }
      res.redirect(302, '/bbos/files?ok=1');
    } catch (uploadErr: any) {
      // Clean up any leftover temp files
      for (const tempName of names) {
        try { fs.unlinkSync(path.join(INCOMING_DIR, tempName)); } catch { /* ignore */ }
      }
      res.status(500).send(
        layout(
          `${banner(ctx.serverName)}${navBar('files', ctx.deviceId)}${notice('err', 'Upload failed: ' + escapeHtml(uploadErr?.message || 'unknown error'))}<p><a class="btn ghost" href="/bbos/files">Back to files</a></p>`,
          { title: 'Upload error', context: retroCtx(ctx) }
        )
      );
    }
  });
});

router.get('/movies', async (req, res) => {
  const ctx = await resolveContext(req);
  if (!ctx || ctx.blocked) {
    res.redirect(302, '/bbos');
    return;
  }
  const list = await movieService.list();
  const progressMap = await playbackService.listForFiles(
    list.map((m) => m.id),
    ctx.deviceId
  );
  const items: RetroMovie[] = list.map((rec) => {
    const item = toMovieItem(rec);
    const p = progressMap[rec.id];
    return { ...item, progress: p ? { position: p.position, duration: p.duration } : null };
  });
  const tags: Record<string, string> = {};
  for (const m of items) {
    const rec = list.find((r) => r.id === m.id);
    if (rec) tags[m.id] = await bbosTagHtml(rec.physicalPath);
  }
  const body = withPendingNotice(ctx) + moviesPage(retroCtx(ctx), items, tags);
  res.send(body);
});

router.get('/devices', async (req, res) => {
  const ctx = await resolveContext(req);
  if (!ctx || ctx.blocked) {
    res.redirect(302, '/bbos');
    return;
  }
  const devices = await deviceService.list();
  const body = withPendingNotice(ctx) + devicesPage(retroCtx(ctx), devices);
  res.send(body);
});

router.get('/activity', async (req, res) => {
  const ctx = await resolveContext(req);
  if (!ctx || ctx.blocked) {
    res.redirect(302, '/bbos');
    return;
  }
  const events = await activityService.list();
  const body = withPendingNotice(ctx) + activityPage(retroCtx(ctx), events);
  res.send(body);
});

// ── Admin: sign in / convert for BlackBerry ──────────────────────────

router.get('/convert', async (req, res) => {
  const serverName = settingsService.get().serverName;
  if (!isRootSession(req)) {
    res.send(loginPage(serverName, req.query.error === '1'));
    return;
  }

  const sharedRecords = await fileService.getFiles('shared');
  const sharedRows: ConvertRow[] = [];
  for (const f of sharedRecords) {
    const compat = await getBbosCompatibility(f.physicalPath);
    if (compat.tag !== 'audio' && compat.tag !== 'unknown') {
      sharedRows.push({ id: f.id, name: f.name, size: f.size, compat: compat.label });
    }
  }

  const movieList = await movieService.list();
  const movieRows: ConvertRow[] = [];
  for (const m of movieList) {
    const compat = await getBbosCompatibility(m.physicalPath);
    movieRows.push({ id: m.id, name: m.name, size: m.size, compat: compat.label });
  }

  let bannerNote = '';
  if (req.query.ok === '1') bannerNote = notice('ok', 'Conversion complete. The new (BBOS) copy is in the Movies library.');
  if (req.query.fail === '1') bannerNote = notice('err', 'Conversion failed. Check that ffmpeg is installed on the server.');

  res.send(bannerNote + convertPage(serverName, sharedRows, movieRows));
});

router.post('/login', async (req, res) => {
  const body = (req.body ?? {}) as { username?: unknown; password?: unknown };
  const username = typeof body.username === 'string' ? body.username : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const user = await authService.findByUsername(username);
  if (!user || user.role !== 'ROOT' || !verifyPassword(password, user.passwordHash)) {
    res.redirect(302, '/bbos/convert?error=1');
    return;
  }
  const token = createSession(user.id, user.username, user.role);
  setSessionCookie(res, token);
  res.redirect(302, '/bbos/convert');
});

router.post('/logout', (req, res) => {
  const token = getCookie(req, SESSION_TOKEN_KEY);
  if (token) destroySession(token);
  clearSessionCookie(res);
  res.redirect(302, '/bbos/convert');
});

router.post('/convert', async (req, res) => {
  if (!isRootSession(req)) {
    res.redirect(302, '/bbos/convert');
    return;
  }
  const body = (req.body ?? {}) as { sourceFileId?: unknown; sourceMovieId?: unknown };
  try {
    let sourcePath: string | null = null;
    let title = '';
    if (typeof body.sourceMovieId === 'string' && body.sourceMovieId) {
      const movie = await movieService.get(body.sourceMovieId);
      if (movie) {
        sourcePath = movie.physicalPath;
        title = movie.name;
      }
    } else if (typeof body.sourceFileId === 'string' && body.sourceFileId) {
      const file = await fileService.getFile(body.sourceFileId);
      if (file) {
        sourcePath = file.physicalPath;
        title = file.name;
      }
    }
    if (!sourcePath) {
      res.redirect(302, '/bbos/convert?fail=1');
      return;
    }
    await transcodeToBbos(sourcePath, title);
    await activityService.add('settings', `Converted ${title} for BlackBerry`, null, req.ip);
    res.redirect(302, '/bbos/convert?ok=1');
  } catch {
    res.redirect(302, '/bbos/convert?fail=1');
  }
});

router.get('*', (_req, res) => {
  res.redirect(302, '/bbos');
});

export default router;
