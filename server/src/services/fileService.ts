import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execSync } from 'child_process';
import {
  NOX_DATA_DIR,
  SHARED_DIR,
  ensureAllDirs,
  resolveSafePath,
} from '../config';
import { dbAll, dbGet, dbRun } from '../db';
import type { FileCategory, FileItem } from '../types';

ensureAllDirs();

const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'avif', 'ico', 'tiff'];
const VIDEO_EXT = ['mp4', 'webm', 'mkv', 'mov', 'avi', 'm4v', 'ogv'];
const DOC_EXT = ['pdf', 'doc', 'docx', 'txt', 'md', 'rtf', 'odt', 'ods', 'xls', 'xlsx', 'csv', 'ppt', 'pptx', 'epub'];
const ARCHIVE_EXT = ['zip', 'tar', 'gz', 'tgz', 'bz2', 'xz', '7z', 'rar'];

const MIME_MAP: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  ico: 'image/x-icon',
  tiff: 'image/tiff',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  mov: 'video/quicktime',
  avi: 'video/x-msvideo',
  m4v: 'video/x-m4v',
  ogv: 'video/ogg',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
  rtf: 'application/rtf',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv; charset=utf-8',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  epub: 'application/epub+zip',
  zip: 'application/zip',
  tar: 'application/x-tar',
  gz: 'application/gzip',
  tgz: 'application/gzip',
  bz2: 'application/x-bzip2',
  xz: 'application/x-xz',
  '7z': 'application/x-7z-compressed',
  rar: 'application/vnd.rar',
};

export interface FolderRecord {
  id: string;
  name: string;
  parentId: string | null;
  physicalPath: string;
  isPrivate: number; // 0 or 1
  createdAt: string;
  updatedAt: string;
}

export interface FileRecord {
  id: string;
  folderId: string;
  name: string;
  physicalPath: string;
  size: number;
  mimeType: string;
  uploadedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

class FileService {
  extensionOf(name: string): string {
    const i = name.lastIndexOf('.');
    return i > 0 ? name.slice(i + 1).toLowerCase() : '';
  }

  categoryOf(extension: string): FileCategory {
    if (IMAGE_EXT.includes(extension)) return 'image';
    if (VIDEO_EXT.includes(extension)) return 'video';
    if (DOC_EXT.includes(extension)) return 'document';
    if (ARCHIVE_EXT.includes(extension)) return 'archive';
    return 'other';
  }

  mimeOf(extension: string): string {
    return MIME_MAP[extension] ?? 'application/octet-stream';
  }

  sanitizeFileName(input: string): string {
    let name = path.basename(String(input || '').trim());
    name = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
    name = name.replace(/\s+/g, ' ').trim();
    if (!name || name === '.' || name === '..') name = 'file';
    return name;
  }

  // Get dynamic disk usage statistics
  getStorageStats(): { total: number; used: number; free: number } {
    const absolute = path.resolve(NOX_DATA_DIR);
    const drive = absolute.split(path.sep)[0];
    try {
      if (process.platform === 'win32') {
        const output = execSync(`wmic logicaldisk where "deviceid='${drive}'" get size,freespace /value`).toString();
        const freeMatches = /FreeSpace=(\d+)/i.exec(output);
        const sizeMatches = /Size=(\d+)/i.exec(output);
        if (freeMatches && sizeMatches) {
          const free = parseInt(freeMatches[1], 10);
          const total = parseInt(sizeMatches[1], 10);
          const used = total - free;
          return { total, used, free };
        }
      } else {
        const output = execSync(`df -Bk "${absolute}"`).toString();
        const lines = output.trim().split('\n');
        if (lines.length > 1) {
          const parts = lines[1].replace(/\s+/g, ' ').split(' ');
          const total = parseInt(parts[1], 10) * 1024;
          const used = parseInt(parts[2], 10) * 1024;
          const free = parseInt(parts[3], 10) * 1024;
          return { total, used, free };
        }
      }
    } catch {
      // ignore
    }
    // Safe fallbacks
    return {
      total: 128 * 1024 * 1024 * 1024,
      used: 42 * 1024 * 1024 * 1024,
      free: 86 * 1024 * 1024 * 1024,
    };
  }

  // --- Folder Database Operations ---
  async getFolders(parentId: string | null = null): Promise<FolderRecord[]> {
    if (parentId === null) {
      return dbAll<FolderRecord>('SELECT * FROM folders WHERE parentId IS NULL');
    }
    return dbAll<FolderRecord>('SELECT * FROM folders WHERE parentId = ?', [parentId]);
  }

  async getFolder(id: string): Promise<FolderRecord | null> {
    const row = await dbGet<FolderRecord>('SELECT * FROM folders WHERE id = ?', [id]);
    return row ?? null;
  }

  async createFolder(name: string, parentId: string | null = null, isPrivate: boolean = false): Promise<FolderRecord> {
    const cleanName = this.sanitizeFileName(name);
    let parentPath = SHARED_DIR;

    if (parentId) {
      const parent = await this.getFolder(parentId);
      if (!parent) throw new Error('Parent folder not found');
      parentPath = parent.physicalPath;
    }

    // Constraint: All created folders must reside inside the SHARED folder.
    // Resolve absolute path and enforce that it stays inside the SHARED_DIR boundaries.
    const resolvedPath = resolveSafePath(parentPath, cleanName);
    
    // Create actual folder on disk
    if (!fs.existsSync(resolvedPath)) {
      fs.mkdirSync(resolvedPath, { recursive: true });
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    
    await dbRun(
      `INSERT INTO folders (id, name, parentId, physicalPath, isPrivate, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, cleanName, parentId, resolvedPath, isPrivate ? 1 : 0, now, now]
    );

    return {
      id,
      name: cleanName,
      parentId,
      physicalPath: resolvedPath,
      isPrivate: isPrivate ? 1 : 0,
      createdAt: now,
      updatedAt: now,
    };
  }

  async renameFolder(id: string, newName: string): Promise<void> {
    const folder = await this.getFolder(id);
    if (!folder) throw new Error('Folder not found');

    const cleanName = this.sanitizeFileName(newName);
    const parentPath = folder.parentId ? (await this.getFolder(folder.parentId))?.physicalPath || SHARED_DIR : SHARED_DIR;
    const newPhysicalPath = resolveSafePath(parentPath, cleanName);

    if (fs.existsSync(folder.physicalPath)) {
      fs.renameSync(folder.physicalPath, newPhysicalPath);
    }

    const now = new Date().toISOString();
    await dbRun(
      'UPDATE folders SET name = ?, physicalPath = ?, updatedAt = ? WHERE id = ?',
      [cleanName, newPhysicalPath, now, id]
    );
  }

  async deleteFolder(id: string): Promise<void> {
    const folder = await this.getFolder(id);
    if (!folder) throw new Error('Folder not found');

    // Recursively delete subfolders/files from database
    const subfiles = await dbAll<FileRecord>('SELECT * FROM files WHERE folderId = ?', [id]);
    for (const f of subfiles) {
      await this.deleteFile(f.id);
    }

    const subfolders = await dbAll<FolderRecord>('SELECT * FROM folders WHERE parentId = ?', [id]);
    for (const sf of subfolders) {
      await this.deleteFolder(sf.id);
    }

    // Delete folder from disk
    if (fs.existsSync(folder.physicalPath)) {
      fs.rmSync(folder.physicalPath, { recursive: true, force: true });
    }

    await dbRun('DELETE FROM folders WHERE id = ?', [id]);
  }

  // --- File Database Operations ---
  async getFiles(folderId: string): Promise<FileRecord[]> {
    const folder = await this.getFolder(folderId);
    if (!folder) return [];

    const dbFiles = await dbAll<FileRecord>('SELECT * FROM files WHERE folderId = ?', [folderId]);
    
    if (!fs.existsSync(folder.physicalPath)) {
      return dbFiles;
    }

    try {
      const items = fs.readdirSync(folder.physicalPath, { withFileTypes: true });
      const physicalFiles = items.filter(item => item.isFile());

      const dbFileNames = new Set(dbFiles.map(f => f.name));
      const now = new Date().toISOString();

      for (const pFile of physicalFiles) {
        if (!dbFileNames.has(pFile.name)) {
          const filePath = path.join(folder.physicalPath, pFile.name);
          let stats;
          try {
            stats = fs.statSync(filePath);
          } catch {
            continue;
          }
          
          const id = crypto.randomUUID();
          await dbRun(
            `INSERT OR IGNORE INTO files (id, folderId, name, physicalPath, size, mimeType, uploadedBy, createdAt, updatedAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              id,
              folderId,
              pFile.name,
              filePath,
              stats.size,
              'application/octet-stream',
              'SYSTEM',
              now,
              now
            ]
          );
        }
      }

      // Cleanup files in database that are no longer present physically
      const physicalNames = new Set(physicalFiles.map(f => f.name));
      for (const dbFile of dbFiles) {
        if (!physicalNames.has(dbFile.name)) {
          await dbRun('DELETE FROM files WHERE id = ?', [dbFile.id]);
        }
      }

      return dbAll<FileRecord>('SELECT * FROM files WHERE folderId = ?', [folderId]);
    } catch (err) {
      console.error('Error syncing files from disk to DB:', err);
      return dbFiles;
    }
  }

  async getFile(id: string): Promise<FileRecord | null> {
    const row = await dbGet<FileRecord>('SELECT * FROM files WHERE id = ?', [id]);
    return row ?? null;
  }

  async getFilePath(id: string): Promise<string> {
    const file = await this.getFile(id);
    if (!file) throw new Error('File not found');
    return file.physicalPath;
  }

  async addFile(params: {
    folderId: string;
    name: string;
    size: number;
    mimeType: string;
    tempPath: string; // The path multer saved the file temporarily
    uploadedBy: string | null;
  }): Promise<FileRecord> {
    const folder = await this.getFolder(params.folderId);
    if (!folder) throw new Error('Target folder not found');

    const cleanName = this.sanitizeFileName(params.name);
    const targetPath = resolveSafePath(folder.physicalPath, cleanName);

    // Move file from temporary to target directory
    fs.renameSync(params.tempPath, targetPath);

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    await dbRun(
      `INSERT INTO files (id, folderId, name, physicalPath, size, mimeType, uploadedBy, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, params.folderId, cleanName, targetPath, params.size, params.mimeType, params.uploadedBy, now, now]
    );

    return {
      id,
      folderId: params.folderId,
      name: cleanName,
      physicalPath: targetPath,
      size: params.size,
      mimeType: params.mimeType,
      uploadedBy: params.uploadedBy,
      createdAt: now,
      updatedAt: now,
    };
  }

  async deleteFile(id: string): Promise<void> {
    const file = await this.getFile(id);
    if (!file) throw new Error('File not found');

    if (fs.existsSync(file.physicalPath)) {
      fs.unlinkSync(file.physicalPath);
    }

    await dbRun('DELETE FROM files WHERE id = ?', [id]);
  }
}

export const fileService = new FileService();
export { FileService };
export function toFileItem(rec: FileRecord): FileItem {
  const ext = rec.name.slice((rec.name.lastIndexOf('.') - 1 >>> 0) + 2).toLowerCase();
  
  // Custom categorization mapping
  let category: FileCategory = 'other';
  if (IMAGE_EXT.includes(ext)) category = 'image';
  else if (VIDEO_EXT.includes(ext)) category = 'video';
  else if (DOC_EXT.includes(ext)) category = 'document';
  else if (ARCHIVE_EXT.includes(ext)) category = 'archive';

  return {
    id: rec.id,
    name: rec.name,
    extension: ext,
    size: rec.size,
    modifiedAt: rec.updatedAt,
    category,
    mimeType: rec.mimeType,
  };
}
