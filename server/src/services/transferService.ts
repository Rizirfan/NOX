import fs from 'fs';
import crypto from 'crypto';
import type { Server, Socket } from 'socket.io';
import type { TransferRecord } from '../types';
import { fileService } from './fileService';
import { deviceService } from './deviceService';
import { activityService } from './activityService';
import { settingsService } from './settingsService';

const CHUNK_SIZE = 64 * 1024;

export interface TransferRequestPayload {
  fileId: string;
  toDeviceId: string;
}

class TransferService {
  private transfers = new Map<string, TransferRecord>();
  private streams = new Map<string, fs.ReadStream>();
  private io: Server | null = null;

  setIo(io: Server): void {
    this.io = io;
  }

  list(): TransferRecord[] {
    return [...this.transfers.values()].sort((a, b) => b.createdAt - a.createdAt);
  }

  get(transferId: string): TransferRecord | null {
    const t = this.transfers.get(transferId);
    return t ? { ...t } : null;
  }

  private emitToDevice(deviceId: string, event: string, payload: unknown): void {
    const socketIds = deviceService.getSocketIds(deviceId);
    for (const socketId of socketIds) {
      this.io?.to(socketId).emit(event, payload);
    }
  }

  private emitBoth(record: TransferRecord, event: string, payload: unknown): void {
    this.emitToDevice(record.fromDeviceId, event, payload);
    this.emitToDevice(record.toDeviceId, event, payload);
  }

  async request(socket: Socket, payload: TransferRequestPayload): Promise<void> {
    const sender = await deviceService.getBySocketId(socket.id);
    const file = await fileService.getFile(payload.fileId);
    const target = await deviceService.get(payload.toDeviceId);

    if (!sender) {
      socket.emit('transfer:error', { message: 'Sender not registered' });
      return;
    }
    if (!file) {
      socket.emit('transfer:error', { message: 'File no longer exists' });
      return;
    }
    if (!target) {
      socket.emit('transfer:error', { message: 'Target device is offline' });
      return;
    }
    if (payload.toDeviceId === sender.deviceId) {
      socket.emit('transfer:error', { message: 'Cannot send a transfer to yourself' });
      return;
    }

    const record: TransferRecord = {
      transferId: crypto.randomUUID(),
      fileId: file.id,
      fileName: file.name,
      fileSize: file.size,
      fromDeviceId: sender.deviceId,
      fromName: sender.name,
      toDeviceId: target.deviceId,
      toName: target.name,
      status: 'requested',
      received: 0,
      speed: 0,
      eta: 0,
      createdAt: Date.now(),
    };
    this.transfers.set(record.transferId, record);

    this.emitToDevice(record.toDeviceId, 'transfer:request', {
      transferId: record.transferId,
      fileId: record.fileId,
      fileName: record.fileName,
      fileSize: record.fileSize,
      fromDeviceId: record.fromDeviceId,
      fromName: record.fromName,
    });

    if (!settingsService.get().requireApproval) {
      this.accept(record.transferId);
    }
  }

  accept(transferId: string): void {
    const record = this.transfers.get(transferId);
    if (!record || record.status !== 'requested') return;
    record.status = 'active';
    this.emitBoth(record, 'transfer:start', this.publicRecord(record));
    this.stream(record);
  }

  reject(transferId: string): void {
    const record = this.transfers.get(transferId);
    if (!record || (record.status !== 'requested' && record.status !== 'active')) return;
    record.status = 'rejected';
    record.completedAt = Date.now();
    this.emitBoth(record, 'transfer:reject', { transferId });
    this.emitToDevice(record.toDeviceId, 'transfer:done', this.publicRecord(record));
  }

  cancel(transferId: string): void {
    const record = this.transfers.get(transferId);
    if (!record || record.status === 'completed' || record.status === 'failed') return;
    const stream = this.streams.get(transferId);
    if (stream) {
      stream.destroy();
      this.streams.delete(transferId);
    }
    record.status = 'cancelled';
    record.completedAt = Date.now();
    this.emitBoth(record, 'transfer:cancel', { transferId });
    this.emitBoth(record, 'transfer:done', this.publicRecord(record));
  }

  deviceLeft(deviceId: string | undefined): void {
    if (!deviceId) return;
    for (const record of this.transfers.values()) {
      if (record.toDeviceId === deviceId && (record.status === 'active' || record.status === 'requested')) {
        const stream = this.streams.get(record.transferId);
        if (stream) {
          stream.destroy();
          this.streams.delete(record.transferId);
        }
        record.status = 'failed';
        record.error = 'Device disconnected';
        record.completedAt = Date.now();
        this.emitToDevice(record.fromDeviceId, 'transfer:error', {
          transferId: record.transferId,
          message: 'Receiver disconnected',
        });
        this.emitToDevice(record.fromDeviceId, 'transfer:done', this.publicRecord(record));
      }
    }
  }

  private async stream(record: TransferRecord): Promise<void> {
    let filePath: string;
    try {
      filePath = await fileService.getFilePath(record.fileId);
    } catch {
      this.fail(record, 'Invalid file');
      return;
    }
    if (!fs.existsSync(filePath)) {
      this.fail(record, 'File no longer exists on server');
      return;
    }

    const targetIds = deviceService.getSocketIds(record.toDeviceId);
    if (targetIds.length === 0) {
      this.fail(record, 'Receiver disconnected');
      return;
    }

    const read = fs.createReadStream(filePath, { highWaterMark: CHUNK_SIZE });
    this.streams.set(record.transferId, read);

    let received = 0;
    let lastTime = Date.now();
    let lastBytes = 0;
    let lastPct = -1;

    const emitProgress = () => {
      const now = Date.now();
      const dt = (now - lastTime) / 1000;
      if (dt >= 0.4) {
        record.speed = (received - lastBytes) / dt;
        lastBytes = received;
        lastTime = now;
      }
      record.eta = record.speed > 0 ? (record.fileSize - received) / record.speed : 0;
      const pct = record.fileSize > 0 ? Math.floor((received / record.fileSize) * 100) : 100;
      if (pct !== lastPct) {
        lastPct = pct;
        this.emitBoth(record, 'transfer:progress', {
          transferId: record.transferId,
          received,
          total: record.fileSize,
          speed: record.speed,
          eta: record.eta,
          pct,
        });
      }
    };

    read.on('data', (chunk: string | Buffer) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      received += buf.length;
      record.received = received;
      for (const socketId of targetIds) {
        this.io?.to(socketId).emit('transfer:data', {
          transferId: record.transferId,
          chunk: buf,
        });
      }
      emitProgress();
    });

    read.on('end', () => {
      record.status = 'completed';
      record.received = record.fileSize;
      record.speed = 0;
      record.eta = 0;
      record.completedAt = Date.now();
      this.streams.delete(record.transferId);
      this.emitBoth(record, 'transfer:complete', this.publicRecord(record));
      this.emitBoth(record, 'transfer:done', this.publicRecord(record));
      activityService.add('transfer', `Sent ${record.fileName} to ${record.toName}`);
    });

    read.on('error', (err) => {
      this.streams.delete(record.transferId);
      if (record.status === 'cancelled') return;
      this.fail(record, err.message);
    });
  }

  private fail(record: TransferRecord, message: string): void {
    if (record.status === 'completed' || record.status === 'cancelled') return;
    record.status = 'failed';
    record.error = message;
    record.completedAt = Date.now();
    this.emitBoth(record, 'transfer:error', { transferId: record.transferId, message });
    this.emitBoth(record, 'transfer:done', this.publicRecord(record));
  }

  private publicRecord(record: TransferRecord): TransferRecord {
    return { ...record };
  }
}

export const transferService = new TransferService();
