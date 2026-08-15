import crypto from 'crypto';
import { dbAll, dbGet, dbRun } from '../db';

export interface PlaybackProgress {
  deviceId: string;
  fileId: string;
  position: number;
  duration: number;
  updatedAt: string;
}

class PlaybackService {
  async getProgress(fileId: string, deviceId: string): Promise<{ position: number; duration: number } | null> {
    const row = await dbGet<PlaybackProgress>(
      'SELECT * FROM playback_progress WHERE fileId = ? AND deviceId = ?',
      [fileId, deviceId]
    );
    if (!row) return null;
    return { position: row.position, duration: row.duration };
  }

  async saveProgress(fileId: string, deviceId: string, position: number, duration: number): Promise<void> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const safePosition = Number.isFinite(position) && position > 0 ? position : 0;
    const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
    await dbRun(
      `INSERT INTO playback_progress (id, deviceId, fileId, position, duration, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(deviceId, fileId) DO UPDATE SET
         position = excluded.position,
         duration = excluded.duration,
         updatedAt = excluded.updatedAt`,
      [id, deviceId, fileId, safePosition, safeDuration, now]
    );
  }

  async deleteForFile(fileId: string): Promise<void> {
    await dbRun('DELETE FROM playback_progress WHERE fileId = ?', [fileId]);
  }

  async listForFiles(fileIds: string[], deviceId: string): Promise<Record<string, PlaybackProgress>> {
    if (fileIds.length === 0) return {};
    const placeholders = fileIds.map(() => '?').join(',');
    const rows = await dbAll<PlaybackProgress>(
      `SELECT * FROM playback_progress WHERE deviceId = ? AND fileId IN (${placeholders})`,
      [deviceId, ...fileIds]
    );
    const map: Record<string, PlaybackProgress> = {};
    for (const row of rows) map[row.fileId] = row;
    return map;
  }
}

export const playbackService = new PlaybackService();
export { PlaybackService };
