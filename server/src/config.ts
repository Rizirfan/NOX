import path from 'path';
import fs from 'fs';

export const SERVER_DIR = path.resolve(__dirname, '..');
export const PROJECT_ROOT = path.resolve(SERVER_DIR, '..');
export const CLIENT_DIST_DIR = path.join(PROJECT_ROOT, 'client', 'dist');

// Central application-specific storage root
export const NOX_DATA_DIR = path.resolve(PROJECT_ROOT, 'nox-data');
export const SHARED_DIR = path.join(NOX_DATA_DIR, 'shared');
export const MOVIES_DIR = path.join(NOX_DATA_DIR, 'movies');
export const PRIVATE_DIR = path.join(NOX_DATA_DIR, 'root-private');
export const INCOMING_DIR = path.join(NOX_DATA_DIR, 'incoming');
export const OUTGOING_DIR = path.join(NOX_DATA_DIR, 'outgoing');
export const BACKUPS_DIR = path.join(NOX_DATA_DIR, 'backups');
export const TRASH_DIR = path.join(NOX_DATA_DIR, 'trash');
export const DB_PATH = path.join(NOX_DATA_DIR, 'nox.db');

export const HOST = process.env.HOST || '0.0.0.0';
export const DEFAULT_PORT = parseInt(process.env.PORT || '3001', 10);
export const DEFAULT_MAX_FILE_SIZE = parseInt(
  process.env.MAX_FILE_SIZE || String(2 * 1024 * 1024 * 1024),
  10
);

export function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

export function ensureAllDirs(): void {
  ensureDir(NOX_DATA_DIR);
  ensureDir(SHARED_DIR);
  ensureDir(MOVIES_DIR);
  ensureDir(PRIVATE_DIR);
  ensureDir(INCOMING_DIR);
  ensureDir(OUTGOING_DIR);
  ensureDir(BACKUPS_DIR);
  ensureDir(TRASH_DIR);
}

/**
 * Resolves a target path relative to a base directory safely, preventing path traversal attacks.
 * Throws an error if the target path escapes the base directory.
 */
export function resolveSafePath(baseDir: string, relativePath: string): string {
  const resolved = path.resolve(baseDir, relativePath);
  // Ensure the resolved path resides within the baseDir
  const relative = path.relative(baseDir, resolved);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('Access denied: path traversal attempt');
  }
  return resolved;
}

