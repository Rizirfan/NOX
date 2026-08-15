import { dbAll, dbRun } from '../db';
import type { DeviceType } from '../types';

export interface ResolvedSettings {
  serverName: string;
  port: number;
  maxFileSize: number;
  storageDir: string;
  requireApproval: boolean; // Device approval
  requireTransferApproval: boolean;
  allowClientUploads: boolean;
  allowDeletion: boolean; // Client deletion
  enableAuditLogging: boolean;
}

export function detectDeviceType(userAgent: string): DeviceType {
  const ua = (userAgent || '').toLowerCase();
  if (/android/.test(ua)) return 'Android';
  if (/iphone|ipod/.test(ua)) return 'iPhone';
  if (/ipad|tablet|silk|kindle|playbook/.test(ua)) return 'Tablet';
  if (/windows nt|cros|chromebook/.test(ua)) return 'Desktop';
  if (/linux|ubuntu|debian|fedora|arch|manjaro|opensuse|kubuntu|xubuntu|linuxmint/.test(ua)) return 'Laptop';
  if (/mac os x|macintosh|darwin/.test(ua)) return 'Laptop';
  return 'Unknown';
}

class SettingsService {
  private settings: ResolvedSettings;

  constructor() {
    this.settings = this.defaults();
  }

  private defaults(): ResolvedSettings {
    return {
      serverName: 'NØX Root Server',
      port: 3001,
      maxFileSize: 2 * 1024 * 1024 * 1024, // 2 GB
      storageDir: './nox-data',
      requireApproval: true,
      requireTransferApproval: true,
      allowClientUploads: true,
      allowDeletion: false,
      enableAuditLogging: true
    };
  }

  async initialize(): Promise<void> {
    try {
      const rows = await dbAll<{ key: string; value: string }>('SELECT * FROM settings');
      const loaded: Partial<ResolvedSettings> = {};
      for (const row of rows) {
        if (row.key === 'serverName') loaded.serverName = row.value;
        if (row.key === 'port') loaded.port = parseInt(row.value, 10);
        if (row.key === 'storageDir') loaded.storageDir = row.value;
        if (row.key === 'maxFileSize') loaded.maxFileSize = parseInt(row.value, 10);
        if (row.key === 'requireDeviceApproval') loaded.requireApproval = row.value === '1';
        if (row.key === 'requireTransferApproval') loaded.requireTransferApproval = row.value === '1';
        if (row.key === 'allowClientUploads') loaded.allowClientUploads = row.value === '1';
        if (row.key === 'allowClientDeletion') loaded.allowDeletion = row.value === '1';
        if (row.key === 'enableAuditLogging') loaded.enableAuditLogging = row.value === '1';
      }
      this.settings = { ...this.defaults(), ...loaded };
    } catch {
      /* fallback to defaults */
    }
  }

  get(): ResolvedSettings {
    return { ...this.settings };
  }

  async update(patch: Partial<ResolvedSettings>): Promise<ResolvedSettings> {
    if (typeof patch.serverName === 'string') {
      this.settings.serverName = patch.serverName.trim().slice(0, 40) || 'NØX Root Server';
      await dbRun("INSERT OR REPLACE INTO settings (key, value) VALUES ('serverName', ?)", [this.settings.serverName]);
    }
    if (typeof patch.port === 'number' && patch.port >= 1 && patch.port <= 65535) {
      this.settings.port = Math.floor(patch.port);
      await dbRun("INSERT OR REPLACE INTO settings (key, value) VALUES ('port', ?)", [String(this.settings.port)]);
    }
    if (typeof patch.maxFileSize === 'number' && patch.maxFileSize > 0) {
      this.settings.maxFileSize = Math.floor(patch.maxFileSize);
      await dbRun("INSERT OR REPLACE INTO settings (key, value) VALUES ('maxFileSize', ?)", [String(this.settings.maxFileSize)]);
    }
    if (typeof patch.storageDir === 'string' && patch.storageDir.trim()) {
      this.settings.storageDir = patch.storageDir.trim();
      await dbRun("INSERT OR REPLACE INTO settings (key, value) VALUES ('storageDir', ?)", [this.settings.storageDir]);
    }
    if (typeof patch.requireApproval === 'boolean') {
      this.settings.requireApproval = patch.requireApproval;
      await dbRun("INSERT OR REPLACE INTO settings (key, value) VALUES ('requireDeviceApproval', ?)", [patch.requireApproval ? '1' : '0']);
    }
    if (typeof patch.requireTransferApproval === 'boolean') {
      this.settings.requireTransferApproval = patch.requireTransferApproval;
      await dbRun("INSERT OR REPLACE INTO settings (key, value) VALUES ('requireTransferApproval', ?)", [patch.requireTransferApproval ? '1' : '0']);
    }
    if (typeof patch.allowClientUploads === 'boolean') {
      this.settings.allowClientUploads = patch.allowClientUploads;
      await dbRun("INSERT OR REPLACE INTO settings (key, value) VALUES ('allowClientUploads', ?)", [patch.allowClientUploads ? '1' : '0']);
    }
    if (typeof patch.allowDeletion === 'boolean') {
      this.settings.allowDeletion = patch.allowDeletion;
      await dbRun("INSERT OR REPLACE INTO settings (key, value) VALUES ('allowClientDeletion', ?)", [patch.allowDeletion ? '1' : '0']);
    }
    if (typeof patch.enableAuditLogging === 'boolean') {
      this.settings.enableAuditLogging = patch.enableAuditLogging;
      await dbRun("INSERT OR REPLACE INTO settings (key, value) VALUES ('enableAuditLogging', ?)", [patch.enableAuditLogging ? '1' : '0']);
    }

    return { ...this.settings };
  }
}

export const settingsService = new SettingsService();
export { SettingsService };
