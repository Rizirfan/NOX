import sqlite3 from 'sqlite3';
import path from 'path';
import { DB_PATH, ensureAllDirs, NOX_DATA_DIR } from './config';

// Ensure the directory structure exists first
ensureAllDirs();

const db = new sqlite3.Database(DB_PATH);

// Helper functions to promisify sqlite3 methods
export function dbRun(sql: string, params: any[] = []): Promise<{ lastID: number; changes: number }> {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

export function dbGet<T>(sql: string, params: any[] = []): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row as T | undefined);
    });
  });
}

export function dbAll<T>(sql: string, params: any[] = []): Promise<T[]> {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows as T[]);
    });
  });
}

export async function initDatabase(): Promise<void> {
  // 1. Users Table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      passwordHash TEXT NOT NULL,
      role TEXT NOT NULL, -- 'ROOT', 'CLIENT', 'GUEST'
      createdAt TEXT NOT NULL,
      lastLogin TEXT,
      status TEXT NOT NULL -- 'ACTIVE', 'INACTIVE'
    )
  `);

  // 2. Devices Table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS devices (
      id TEXT PRIMARY KEY,
      userId TEXT,
      deviceName TEXT NOT NULL,
      deviceType TEXT NOT NULL,
      ipAddress TEXT NOT NULL,
      socketId TEXT,
      status TEXT NOT NULL, -- 'ONLINE', 'OFFLINE'
      approved INTEGER NOT NULL DEFAULT 0, -- 0 = Pending, 1 = Approved, -1 = Rejected
      blocked INTEGER NOT NULL DEFAULT 0, -- 0 = No, 1 = Yes
      createdAt TEXT NOT NULL,
      lastSeen TEXT NOT NULL,
      FOREIGN KEY(userId) REFERENCES users(id)
    )
  `);

  // 3. Folders Table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS folders (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      parentId TEXT,
      physicalPath TEXT NOT NULL,
      isPrivate INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      FOREIGN KEY(parentId) REFERENCES folders(id)
    )
  `);

  // 4. Files Table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS files (
      id TEXT PRIMARY KEY,
      folderId TEXT NOT NULL,
      name TEXT NOT NULL,
      physicalPath TEXT NOT NULL,
      size INTEGER NOT NULL,
      mimeType TEXT NOT NULL,
      uploadedBy TEXT, -- deviceId or userId
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      FOREIGN KEY(folderId) REFERENCES folders(id)
    )
  `);

  // 5. Permissions Table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS permissions (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL, -- OR deviceId depending on auth model
      folderId TEXT NOT NULL,
      read INTEGER NOT NULL DEFAULT 1,
      download INTEGER NOT NULL DEFAULT 1,
      upload INTEGER NOT NULL DEFAULT 0,
      modify INTEGER NOT NULL DEFAULT 0,
      [delete] INTEGER NOT NULL DEFAULT 0,
      createFolder INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY(folderId) REFERENCES folders(id)
    )
  `);

  // 6. AuditLog Table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId TEXT,
      deviceId TEXT,
      action TEXT NOT NULL,
      resource TEXT NOT NULL,
      resourceId TEXT,
      ipAddress TEXT NOT NULL,
      result TEXT NOT NULL, -- 'SUCCESS', 'FAILED'
      timestamp TEXT NOT NULL
    )
  `);

  // 7. Settings Table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `);

  // 8. Movies Table (dedicated cinema library folder)
  await dbRun(`
    CREATE TABLE IF NOT EXISTS movies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      physicalPath TEXT NOT NULL,
      size INTEGER NOT NULL,
      mimeType TEXT NOT NULL,
      addedBy TEXT, -- deviceId or userId
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    )
  `);

  // 9. Playback Progress Table (per-device resume)
  await dbRun(`
    CREATE TABLE IF NOT EXISTS playback_progress (
      id TEXT PRIMARY KEY,
      deviceId TEXT NOT NULL,
      fileId TEXT NOT NULL,
      position REAL NOT NULL,
      duration REAL NOT NULL,
      updatedAt TEXT NOT NULL,
      UNIQUE(deviceId, fileId)
    )
  `);

  // Initialize Default Settings if not populated
  const defaultSettings = [
    ['serverName', 'NØX Root Server'],
    ['port', '3001'],
    ['storageDir', './nox-data'],
    ['maxFileSize', String(2 * 1024 * 1024 * 1024)], // 2 GB
    ['requireDeviceApproval', '1'],
    ['requireTransferApproval', '1'],
    ['allowClientUploads', '1'],
    ['allowClientDeletion', '0'],
    ['enableAuditLogging', '1']
  ];

  for (const [key, value] of defaultSettings) {
    await dbRun('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', [key, value]);
  }

  // Initialize Default Folders if folders table is empty
  const existingFolders = await dbAll('SELECT * FROM folders');
  if (existingFolders.length === 0) {
    const now = new Date().toISOString();
    const systemFolders = [
      { id: 'shared', name: 'shared', isPrivate: 0 },
      { id: 'private', name: 'root-private', isPrivate: 1 },
      { id: 'incoming', name: 'incoming', isPrivate: 1 },
      { id: 'outgoing', name: 'outgoing', isPrivate: 0 },
      { id: 'backups', name: 'backups', isPrivate: 1 },
      { id: 'trash', name: 'trash', isPrivate: 1 }
    ];
    for (const f of systemFolders) {
      const physicalPath = path.resolve(NOX_DATA_DIR, f.id === 'private' ? 'root-private' : f.id);
      await dbRun(
        `INSERT OR IGNORE INTO folders (id, name, parentId, physicalPath, isPrivate, createdAt, updatedAt)
         VALUES (?, ?, NULL, ?, ?, ?, ?)`,
        [f.id, f.name, physicalPath, f.isPrivate, now, now]
      );
    }
  }
}

export default db;
