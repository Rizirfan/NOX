import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { MOVIES_DIR, ensureAllDirs } from '../config';
import { dbAll, dbGet, dbRun } from '../db';
import { playbackService } from './playbackService';

ensureAllDirs();

const STREAMABLE_EXT = ['mp4', 'webm', 'ogv', 'm4v', 'mov'];
const SUBTITLE_EXT = ['srt', 'vtt'];

const MIME_MAP: Record<string, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  ogv: 'video/ogg',
  m4v: 'video/x-m4v',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  wmv: 'video/x-ms-wmv',
  flv: 'video/x-flv',
  ts: 'video/mp2t',
};

const VIDEO_EXT = Object.keys(MIME_MAP);

export interface MovieRecord {
  id: string;
  name: string;
  physicalPath: string;
  size: number;
  mimeType: string;
  addedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MovieItem {
  id: string;
  name: string;
  extension: string;
  size: number;
  mimeType: string;
  streamable: boolean;
  hasSubtitle: boolean;
  modifiedAt: string;
}

class MovieService {
  extensionOf(name: string): string {
    const i = name.lastIndexOf('.');
    return i > 0 ? name.slice(i + 1).toLowerCase() : '';
  }

  mimeOf(extension: string): string {
    return MIME_MAP[extension] ?? 'application/octet-stream';
  }

  isStreamable(extension: string): boolean {
    return STREAMABLE_EXT.includes(extension);
  }

  sanitizeFileName(input: string): string {
    let name = path.basename(String(input || '').trim());
    name = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
    name = name.replace(/\s+/g, ' ').trim();
    if (!name || name === '.' || name === '..') name = 'movie';
    return name;
  }

  findSubtitlePath(moviePath: string): string | null {
    const ext = path.extname(moviePath);
    const base = moviePath.slice(0, -ext.length);
    for (const subExt of SUBTITLE_EXT) {
      const candidate = `${base}.${subExt}`;
      if (fs.existsSync(candidate)) return candidate;
    }
    return null;
  }

  // Syncs the movies folder on disk into the database, picking up files
  // copied directly into MOVIES_DIR and removing deleted ones.
  async list(): Promise<MovieRecord[]> {
    const dbMovies = await dbAll<MovieRecord>('SELECT * FROM movies');

    if (!fs.existsSync(MOVIES_DIR)) {
      return dbMovies;
    }

    try {
      const items = fs.readdirSync(MOVIES_DIR, { withFileTypes: true });
      const physicalFiles = items.filter((item) => item.isFile());

      const dbNames = new Set(dbMovies.map((m) => m.name));
      const now = new Date().toISOString();

      for (const pFile of physicalFiles) {
        const ext = this.extensionOf(pFile.name);
        if (!VIDEO_EXT.includes(ext)) continue;
        if (!dbNames.has(pFile.name)) {
          const filePath = path.join(MOVIES_DIR, pFile.name);
          let stats;
          try {
            stats = fs.statSync(filePath);
          } catch {
            continue;
          }
          const id = crypto.randomUUID();
          await dbRun(
            `INSERT OR IGNORE INTO movies (id, name, physicalPath, size, mimeType, addedBy, createdAt, updatedAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [id, pFile.name, filePath, stats.size, this.mimeOf(ext), 'SYSTEM', now, now]
          );
        }
      }

      const physicalNames = new Set(physicalFiles.map((f) => f.name));
      for (const dbMovie of dbMovies) {
        const ext = this.extensionOf(dbMovie.name);
        if (!VIDEO_EXT.includes(ext)) {
          await dbRun('DELETE FROM movies WHERE id = ?', [dbMovie.id]);
          await playbackService.deleteForFile(dbMovie.id);
          continue;
        }
        if (!physicalNames.has(dbMovie.name)) {
          await dbRun('DELETE FROM movies WHERE id = ?', [dbMovie.id]);
          await playbackService.deleteForFile(dbMovie.id);
        }
      }

      return dbAll<MovieRecord>('SELECT * FROM movies');
    } catch (err) {
      console.error('Error syncing movies from disk to DB:', err);
      return dbMovies;
    }
  }

  async get(id: string): Promise<MovieRecord | null> {
    const row = await dbGet<MovieRecord>('SELECT * FROM movies WHERE id = ?', [id]);
    return row ?? null;
  }

  async add(params: {
    name: string;
    size: number;
    mimeType: string;
    tempPath: string;
    addedBy: string | null;
  }): Promise<MovieRecord> {
    const cleanName = this.sanitizeFileName(params.name);
    let finalPath = path.join(MOVIES_DIR, cleanName);
    let finalName = cleanName;

    let counter = 1;
    while (fs.existsSync(finalPath)) {
      const ext = path.extname(cleanName);
      const base = cleanName.slice(0, -ext.length) || cleanName;
      finalName = `${base} (${counter})${ext}`;
      finalPath = path.join(MOVIES_DIR, finalName);
      counter += 1;
    }

    fs.renameSync(params.tempPath, finalPath);

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await dbRun(
      `INSERT INTO movies (id, name, physicalPath, size, mimeType, addedBy, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, finalName, finalPath, params.size, params.mimeType, params.addedBy, now, now]
    );

    return {
      id,
      name: finalName,
      physicalPath: finalPath,
      size: params.size,
      mimeType: params.mimeType,
      addedBy: params.addedBy,
      createdAt: now,
      updatedAt: now,
    };
  }

  async remove(id: string): Promise<void> {
    const movie = await this.get(id);
    if (!movie) throw new Error('Movie not found');

    if (fs.existsSync(movie.physicalPath)) {
      fs.unlinkSync(movie.physicalPath);
    }
    const sub = this.findSubtitlePath(movie.physicalPath);
    if (sub && fs.existsSync(sub)) {
      fs.unlinkSync(sub);
    }

    await dbRun('DELETE FROM movies WHERE id = ?', [id]);
    await playbackService.deleteForFile(id);
  }
}

export const movieService = new MovieService();
export { MovieService };
export function toMovieItem(rec: MovieRecord): MovieItem {
  const ext = movieService.extensionOf(rec.name);
  return {
    id: rec.id,
    name: rec.name,
    extension: ext,
    size: rec.size,
    mimeType: rec.mimeType,
    streamable: movieService.isStreamable(ext),
    hasSubtitle: movieService.findSubtitlePath(rec.physicalPath) !== null,
    modifiedAt: rec.updatedAt,
  };
}
