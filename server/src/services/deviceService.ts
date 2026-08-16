import { dbAll, dbGet, dbRun } from '../db';
import type { DeviceRecord, DeviceType } from '../types';
import { settingsService } from './settingsService';

interface JoinPayload {
  deviceId: string;
  name: string;
  type: DeviceType;
  ip: string;
  socketId: string;
}

class DeviceService {
  private devices = new Map<string, DeviceRecord>();
  private socketToDevice = new Map<string, string>();

  // In-memory list is used for fast active connections tracking.
  // SQLite is used as the single source of truth for device properties (approved/blocked).

  async join(payload: JoinPayload): Promise<DeviceRecord> {
    const now = new Date().toISOString();
    
    // Query database for this device
    let row = await dbGet<any>('SELECT * FROM devices WHERE id = ?', [payload.deviceId]);
    
    if (!row) {
      const settings = settingsService.get();
      const approvedStatus = settings.requireApproval ? 0 : 1; // 0 = Pending, 1 = Approved
      
      await dbRun(
        `INSERT INTO devices (id, deviceName, deviceType, ipAddress, socketId, status, approved, blocked, createdAt, lastSeen)
         VALUES (?, ?, ?, ?, ?, 'ONLINE', ?, 0, ?, ?)`,
        [payload.deviceId, payload.name, payload.type, payload.ip, payload.socketId, approvedStatus, now, now]
      );
      
      row = {
        id: payload.deviceId,
        deviceName: payload.name,
        deviceType: payload.type,
        ipAddress: payload.ip,
        socketId: payload.socketId,
        status: 'ONLINE',
        approved: approvedStatus,
        blocked: 0,
        createdAt: now,
        lastSeen: now
      };
    } else {
      // If blocked, we still record IP/socket but they will be kicked
      await dbRun(
        `UPDATE devices SET deviceName = ?, deviceType = ?, ipAddress = ?, socketId = ?, status = 'ONLINE', lastSeen = ? WHERE id = ?`,
        [payload.name, payload.type, payload.ip, payload.socketId, now, payload.deviceId]
      );
      row.deviceName = payload.name;
      row.deviceType = payload.type;
      row.ipAddress = payload.ip;
      row.socketId = payload.socketId;
      row.status = 'ONLINE';
      row.lastSeen = now;
    }
    
    this.socketToDevice.set(payload.socketId, payload.deviceId);
    
    const record: DeviceRecord = {
      deviceId: row.id,
      name: row.deviceName,
      type: row.deviceType as DeviceType,
      ip: row.ipAddress,
      socketId: row.socketId,
      connectedAt: new Date(row.createdAt).getTime(),
      lastSeen: new Date(row.lastSeen).getTime(),
      socketCount: 1,
      approved: row.approved,
      blocked: row.blocked
    };
    
    this.devices.set(payload.deviceId, record);
    return record;
  }

  /**
   * Registers (or re-registers) a device over plain HTTP — used by legacy/browser
   * clients (e.g. BlackBerry OS 7) that cannot open a Socket.IO connection.
   * Unlike `join`, this only upserts the database row and never marks the device
   * as ONLINE, so the device shows up in the list but not as a live socket peer.
   */
  async registerHttp(deviceId: string, name: string, ip: string): Promise<DeviceRecord> {
    const now = new Date().toISOString();
    const clean = (name || '').trim().slice(0, 40) || 'BlackBerry 9720';

    let row = await dbGet<any>('SELECT * FROM devices WHERE id = ?', [deviceId]);
    if (!row) {
      const settings = settingsService.get();
      const approvedStatus = settings.requireApproval ? 0 : 1;
      await dbRun(
        `INSERT INTO devices (id, deviceName, deviceType, ipAddress, socketId, status, approved, blocked, createdAt, lastSeen)
         VALUES (?, ?, 'Unknown', ?, '', 'OFFLINE', ?, 0, ?, ?)`,
        [deviceId, clean, ip, approvedStatus, now, now]
      );
    } else {
      await dbRun(
        'UPDATE devices SET deviceName = ?, ipAddress = ?, lastSeen = ? WHERE id = ?',
        [clean, ip, now, deviceId]
      );
    }

    const record = await this.get(deviceId);
    if (!record) throw new Error('Failed to register device');
    return record;
  }

  async leave(socketId: string): Promise<DeviceRecord | null> {
    const deviceId = this.socketToDevice.get(socketId);
    if (!deviceId) return null;
    this.socketToDevice.delete(socketId);
    
    const device = this.devices.get(deviceId);
    if (!device) return null;
    
    device.socketCount = Math.max(0, device.socketCount - 1);
    
    const now = new Date().toISOString();
    if (device.socketCount <= 0) {
      await dbRun("UPDATE devices SET status = 'OFFLINE', lastSeen = ? WHERE id = ?", [now, deviceId]);
      this.devices.delete(deviceId);
      return { ...device, socketId: '' };
    }
    
    return null;
  }

  async rename(deviceId: string, name: string): Promise<DeviceRecord | null> {
    const clean = (name || '').trim().slice(0, 40) || 'Unknown device';
    await dbRun('UPDATE devices SET deviceName = ? WHERE id = ?', [clean, deviceId]);
    const device = this.devices.get(deviceId);
    if (!device) return null;
    device.name = clean;
    return { ...device };
  }

  async get(deviceId: string): Promise<DeviceRecord | null> {
    const row = await dbGet<any>('SELECT * FROM devices WHERE id = ?', [deviceId]);
    if (!row) return null;
    return {
      deviceId: row.id,
      name: row.deviceName,
      type: row.deviceType as DeviceType,
      ip: row.ipAddress,
      socketId: row.socketId || '',
      connectedAt: new Date(row.createdAt).getTime(),
      lastSeen: new Date(row.lastSeen).getTime(),
      socketCount: this.devices.get(deviceId)?.socketCount || 0,
      approved: row.approved,
      blocked: row.blocked
    };
  }

  async getBySocketId(socketId: string): Promise<DeviceRecord | null> {
    const deviceId = this.socketToDevice.get(socketId);
    return deviceId ? this.get(deviceId) : null;
  }

  getSocketIds(deviceId: string): string[] {
    const ids: string[] = [];
    for (const [socketId, dId] of this.socketToDevice.entries()) {
      if (dId === deviceId) ids.push(socketId);
    }
    return ids;
  }

  async setApproval(deviceId: string, status: number): Promise<void> {
    await dbRun('UPDATE devices SET approved = ? WHERE id = ?', [status, deviceId]);
    const device = this.devices.get(deviceId);
    if (device) device.approved = status;
  }

  async setBlocked(deviceId: string, blocked: number): Promise<void> {
    await dbRun('UPDATE devices SET blocked = ? WHERE id = ?', [blocked, deviceId]);
    const device = this.devices.get(deviceId);
    if (device) device.blocked = blocked;
  }

  async list(): Promise<DeviceRecord[]> {
    const rows = await dbAll<any>('SELECT * FROM devices ORDER BY lastSeen DESC');
    return rows.map((row) => ({
      deviceId: row.id,
      name: row.deviceName,
      type: row.deviceType as DeviceType,
      ip: row.ipAddress,
      socketId: row.socketId || '',
      connectedAt: new Date(row.createdAt).getTime(),
      lastSeen: new Date(row.lastSeen).getTime(),
      socketCount: this.devices.get(row.id)?.socketCount || 0,
      approved: row.approved,
      blocked: row.blocked
    }));
  }
}

export const deviceService = new DeviceService();
export { DeviceService };
