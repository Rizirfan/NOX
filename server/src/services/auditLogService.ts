import { dbAll, dbRun } from '../db';
import { settingsService } from './settingsService';

export interface AuditLogEntry {
  id: number;
  userId: string | null;
  deviceId: string | null;
  action: string;
  resource: string;
  resourceId: string | null;
  ipAddress: string;
  result: 'SUCCESS' | 'FAILED';
  timestamp: string;
}

export class AuditLogService {
  async log(params: {
    userId?: string | null;
    deviceId?: string | null;
    action: string;
    resource: string;
    resourceId?: string | null;
    ipAddress: string;
    result: 'SUCCESS' | 'FAILED';
  }): Promise<void> {
    const { enableAuditLogging } = settingsService.get();
    if (!enableAuditLogging) return;

    const timestamp = new Date().toISOString();
    await dbRun(
      `INSERT INTO audit_logs (userId, deviceId, action, resource, resourceId, ipAddress, result, timestamp)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        params.userId ?? null,
        params.deviceId ?? null,
        params.action,
        params.resource,
        params.resourceId ?? null,
        params.ipAddress,
        params.result,
        timestamp
      ]
    );
  }

  async getLogs(): Promise<AuditLogEntry[]> {
    return dbAll<AuditLogEntry>('SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 500');
  }
}

export const auditLogService = new AuditLogService();
