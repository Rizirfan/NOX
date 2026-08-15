import { io, type Socket } from 'socket.io-client';
import type { DeviceType } from '../types';
import { getToken } from './api';

let socket: Socket | null = null;

const DEVICE_ID_KEY = 'nox_device_id';

export function getOrCreateDeviceId(): string {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      id = crypto.randomUUID();
    } else {
      // Fallback for non-secure HTTP context
      id = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
      });
    }
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

export function getDeviceName(): string {
  return localStorage.getItem('nox_device_name') || 'Unknown device';
}

export function setDeviceName(name: string): void {
  localStorage.setItem('nox_device_name', name);
}

export function detectDeviceType(): DeviceType {
  const ua = navigator.userAgent.toLowerCase();
  if (/android/.test(ua)) return 'Android';
  if (/iphone|ipod/.test(ua)) return 'iPhone';
  if (/ipad|tablet|silk|kindle|playbook/.test(ua)) return 'Tablet';
  if (/windows nt|cros|chromebook/.test(ua)) return 'Desktop';
  if (/linux|ubuntu|debian|fedora|arch|manjaro|opensuse/.test(ua)) return 'Laptop';
  if (/mac os x|macintosh/.test(ua)) return 'Laptop';
  return 'Unknown';
}

export function connect(): Socket {
  if (socket) return socket;
  socket = io({
    auth: {
      token: getToken() || undefined,
      deviceId: getOrCreateDeviceId(),
      name: getDeviceName(),
      type: detectDeviceType(),
    },
  });
  return socket;
}

export function getSocket(): Socket | null {
  return socket;
}

export function disconnect(): void {
  socket?.disconnect();
  socket = null;
}

export function reconnect(): void {
  disconnect();
  connect();
}
