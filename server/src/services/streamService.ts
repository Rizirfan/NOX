import fs from 'fs';
import type { Request, Response } from 'express';

/**
 * Serves a file with HTTP Range support for streaming (video/audio).
 * Responds with 206 partial content when a Range header is present,
 * otherwise streams the whole file inline.
 *
 * `opts.contentDisposition` defaults to true; pass false to omit the
 * Content-Disposition header (some older device media players reject it).
 */
export function serveRange(
  req: Request,
  res: Response,
  filePath: string,
  size: number,
  mimeType: string,
  opts?: { contentDisposition?: boolean }
): void {
  const range = req.headers.range;
  const cd = opts?.contentDisposition !== false ? 'inline' : undefined;

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : size - 1;

    if (!Number.isFinite(start) || start >= size || end >= size) {
      res.status(416).setHeader('Content-Range', `bytes */${size}`);
      res.end();
      return;
    }

    const chunksize = end - start + 1;
    const fileStream = fs.createReadStream(filePath, { start, end });

    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunksize,
      'Content-Type': mimeType,
      ...(cd ? { 'Content-Disposition': cd } : {}),
    });
    fileStream.pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': size,
      'Content-Type': mimeType,
      'Accept-Ranges': 'bytes',
      ...(cd ? { 'Content-Disposition': cd } : {}),
    });
    fs.createReadStream(filePath).pipe(res);
  }
}
