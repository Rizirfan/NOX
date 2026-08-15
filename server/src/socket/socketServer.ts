import crypto from 'crypto';
import { Server } from 'socket.io';
import type { Socket } from 'socket.io';
import type { Server as HttpServer } from 'http';
import type { DeviceType } from '../types';
import { deviceService } from '../services/deviceService';
import { activityService } from '../services/activityService';
import { transferService } from '../services/transferService';
import { detectDeviceType } from '../services/settingsService';

interface HandshakeAuth {
  token?: string;
  deviceId?: string;
  name?: string;
  type?: DeviceType;
}

export function initSocket(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: true,
      credentials: true,
    },
    maxHttpBufferSize: 4 * 1024 * 1024,
  });

  activityService.setIo(io);
  transferService.setIo(io);

  // Authenticate socket connections based on device approval/blocks
  io.use(async (socket, next) => {
    const auth = (socket.handshake.auth ?? {}) as HandshakeAuth;
    const deviceId = auth.deviceId || crypto.randomUUID();
    const name = (auth.name || '').trim() || 'Unknown device';
    const type = auth.type || detectDeviceType(socket.handshake.headers['user-agent'] || '');
    const ip = String(socket.handshake.address || 'unknown').replace(/^::ffff:/, '');

    try {
      // Register device or get existing record
      const record = await deviceService.join({ deviceId, name, type, ip, socketId: socket.id });

      if (record.blocked === 1) {
        next(new Error('Access denied: Device is blocked'));
        return;
      }
      if (record.approved === -1) {
        next(new Error('Access denied: Device rejected by administrator'));
        return;
      }

      // Attach device info to socket
      (socket as any).deviceRecord = record;
      next();
    } catch (err: any) {
      next(err);
    }
  });

  io.on('connection', async (socket: Socket) => {
    const record = (socket as any).deviceRecord;
    if (!record) return;

    socket.emit('device:registered', record);
    socket.broadcast.emit('device:join', record);
    io.emit('devices:update', await deviceService.list());
    await activityService.add('device', `${record.name} connected`, record.deviceId);

    socket.on('device:rename', async (payload: { name?: string }) => {
      const updated = await deviceService.rename(record.deviceId, payload?.name || '');
      if (updated) {
        io.emit('device:join', updated);
        io.emit('devices:update', await deviceService.list());
      }
    });

    socket.on('transfer:request', async (payload: { fileId?: string; toDeviceId?: string }) => {
      if (!payload?.fileId || !payload?.toDeviceId) {
        socket.emit('transfer:error', { message: 'Invalid transfer request' });
        return;
      }
      // Check if approved first
      const dev = await deviceService.get(record.deviceId);
      if (!dev || dev.approved !== 1 || dev.blocked === 1) {
        socket.emit('transfer:error', { message: 'Access denied: Device not approved' });
        return;
      }
      await transferService.request(socket, { fileId: payload.fileId, toDeviceId: payload.toDeviceId });
    });

    socket.on('transfer:accept', (payload: { transferId?: string }) => {
      if (!payload?.transferId) return;
      transferService.accept(payload.transferId);
    });

    socket.on('transfer:reject', (payload: { transferId?: string }) => {
      if (!payload?.transferId) return;
      transferService.reject(payload.transferId);
    });

    socket.on('transfer:cancel', (payload: { transferId?: string }) => {
      if (!payload?.transferId) return;
      transferService.cancel(payload.transferId);
    });

    socket.on('disconnect', async () => {
      const left = await deviceService.leave(socket.id);
      if (left) {
        io.emit('device:leave', left);
        io.emit('devices:update', await deviceService.list());
        await activityService.add('device', `${left.name} disconnected`, left.deviceId);
      }
      transferService.deviceLeft(left?.deviceId);
    });
  });

  return io;
}
