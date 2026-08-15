import crypto from 'crypto';
import type { Server } from 'socket.io';
import type { ActivityEvent, ActivityType } from '../types';
import { dbAll, dbRun } from '../db';

class ActivityService {
  private io: Server | null = null;

  setIo(io: Server): void {
    this.io = io;
  }

  load(): void {
    // No-op as database handles persistence
  }

  async add(type: ActivityType, message: string, deviceId: string | null = null, ip: string = 'local'): Promise<ActivityEvent> {
    const at = new Date().toISOString();
    const id = crypto.randomUUID();

    // Map activity types to actions and log to SQLite audit_logs
    await dbRun(
      `INSERT INTO audit_logs (deviceId, action, resource, ipAddress, result, timestamp)
       VALUES (?, ?, ?, ?, 'SUCCESS', ?)`,
      [deviceId, type.toUpperCase(), message, ip, at]
    );

    const event: ActivityEvent = {
      id,
      type,
      message,
      at: Date.now(),
    };

    this.io?.emit('activity:new', event);
    return event;
  }

  async list(): Promise<ActivityEvent[]> {
    try {
      const rows = await dbAll<any>('SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 200');
      return rows.map((row) => {
        let type: ActivityType = 'settings';
        const action = String(row.action).toLowerCase();
        if (action.includes('upload')) type = 'upload';
        else if (action.includes('download')) type = 'download';
        else if (action.includes('delete')) type = 'delete';
        else if (action.includes('device')) type = 'device';
        else if (action.includes('transfer')) type = 'transfer';
        
        return {
          id: String(row.id),
          type,
          message: row.resource || `${row.action} performed`,
          at: new Date(row.timestamp).getTime(),
        };
      });
    } catch {
      return [];
    }
  }
}

export const activityService = new ActivityService();
export { ActivityService };
