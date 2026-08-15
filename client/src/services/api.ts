import JSZip from 'jszip';
import type {
  ActivityEvent,
  DeviceRecord,
  FileItem,
  MovieItem,
  PlaybackProgress,
  ServerInfo,
  SettingsView,
  TransferRecord,
} from '../types';

const TOKEN_KEY = 'nox_pin_token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

export function getDeviceId(): string {
  let id = localStorage.getItem('nox_device_id');
  if (!id) {
    id = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
    localStorage.setItem('nox_device_id', id);
  }
  return id;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  headers.set('x-device-id', getDeviceId());
  const response = await fetch(path, { ...init, headers });
  if (response.status === 401) {
    clearToken();
    window.dispatchEvent(new CustomEvent('nox:unauthorized'));
    throw new Error('Session expired');
  }
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = (await response.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

export async function getInfo(): Promise<ServerInfo> {
  return request<ServerInfo>('/api/info');
}

export async function getSettings(): Promise<SettingsView> {
  return request<SettingsView>('/api/settings');
}

export async function updateSettings(patch: Partial<SettingsView> & { accessPin?: string }): Promise<SettingsView> {
  return request<SettingsView>('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
}

export async function authenticatePin(pin: string): Promise<void> {
  const response = await fetch('/api/auth/pin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  });
  if (!response.ok) {
    let message = 'Incorrect PIN';
    try {
      const data = (await response.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  const data = (await response.json()) as { token: string };
  setToken(data.token);
}

export async function getFiles(): Promise<FileItem[]> {
  return request<FileItem[]>('/api/files');
}

export async function getDevices(): Promise<DeviceRecord[]> {
  return request<DeviceRecord[]>('/api/devices');
}

export async function getActivity(): Promise<ActivityEvent[]> {
  return request<ActivityEvent[]>('/api/activity');
}

export async function getTransfers(): Promise<TransferRecord[]> {
  return request<TransferRecord[]>('/api/transfers');
}

export function deleteFile(id: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/api/files/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function downloadUrl(id: string): string {
  const token = getToken();
  const base = `/api/files/${encodeURIComponent(id)}/download`;
  const url = token ? `${base}?token=${encodeURIComponent(token)}` : base;
  return `${url}${url.includes('?') ? '&' : '?'}deviceId=${encodeURIComponent(getDeviceId())}`;
}

export function previewUrl(id: string): string {
  const token = getToken();
  const base = `/api/files/${encodeURIComponent(id)}/preview`;
  const url = token ? `${base}?token=${encodeURIComponent(token)}` : base;
  return `${url}${url.includes('?') ? '&' : '?'}deviceId=${encodeURIComponent(getDeviceId())}`;
}

// ── Movies / Cinema API ───────────────────────────────────────────

export async function getMovies(): Promise<MovieItem[]> {
  return request<MovieItem[]>('/api/movies');
}

export function deleteMovie(id: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/api/movies/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function uploadMovie(
  file: File,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<UploadResult> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/movies/upload');
    const token = getToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve({ ok: true });
      } else {
        let message = `Upload failed (${xhr.status})`;
        try {
          const data = JSON.parse(xhr.responseText) as { error?: string };
          if (data.error) message = data.error;
        } catch {
          /* ignore */
        }
        resolve({ ok: false, error: message });
      }
    };
    xhr.onerror = () => resolve({ ok: false, error: 'Network error during upload' });
    xhr.onabort = () => resolve({ ok: false, error: 'Upload cancelled' });
    if (signal) {
      signal.addEventListener('abort', () => xhr.abort(), { once: true });
    }
    const form = new FormData();
    form.append('files', file, file.name);
    xhr.send(form);
  });
}

function movieUrl(id: string, action: string): string {
  const token = getToken();
  const base = `/api/movies/${encodeURIComponent(id)}/${action}`;
  const url = token ? `${base}?token=${encodeURIComponent(token)}` : base;
  return `${url}${url.includes('?') ? '&' : '?'}deviceId=${encodeURIComponent(getDeviceId())}`;
}

export function movieStreamUrl(id: string): string {
  return movieUrl(id, 'stream');
}

export function movieDownloadUrl(id: string): string {
  return movieUrl(id, 'download');
}

export function movieSubtitleUrl(id: string): string {
  return movieUrl(id, 'subtitle');
}

export async function getMovieProgress(id: string): Promise<PlaybackProgress> {
  return request<PlaybackProgress>(`/api/movies/${encodeURIComponent(id)}/progress`);
}

export async function saveMovieProgress(
  id: string,
  position: number,
  duration: number
): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/api/movies/${encodeURIComponent(id)}/progress`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ position, duration }),
  });
}

export interface UploadResult {
  ok: boolean;
  error?: string;
}

export function uploadFile(
  file: File,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<UploadResult> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/files/upload');
    xhr.setRequestHeader('x-device-id', getDeviceId());
    const token = getToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve({ ok: true });
      } else {
        let message = `Upload failed (${xhr.status})`;
        try {
          const data = JSON.parse(xhr.responseText) as { error?: string };
          if (data.error) message = data.error;
        } catch {
          /* ignore */
        }
        resolve({ ok: false, error: message });
      }
    };
    xhr.onerror = () => resolve({ ok: false, error: 'Network error during upload' });
    xhr.onabort = () => resolve({ ok: false, error: 'Upload cancelled' });
    if (signal) {
      signal.addEventListener('abort', () => xhr.abort(), { once: true });
    }
    const form = new FormData();
    form.append('files', file, file.name);
    xhr.send(form);
  });
}

export interface ZipResult {
  blob: Blob;
  rootName: string;
}

export function zipFiles(
  files: File[],
  onProgress: (percent: number) => void
): Promise<ZipResult> {
  if (files.length === 0) throw new Error('Folder is empty');
  const rootName = files[0].webkitRelativePath?.split('/')[0] || 'folder';
  const zip = new JSZip();
  for (const file of files) {
    const rel = file.webkitRelativePath || file.name;
    zip.file(rel, file, { createFolders: true });
  }
  return zip.generateAsync(
    { type: 'blob', streamFiles: true, compression: 'DEFLATE', compressionOptions: { level: 6 } },
    (meta) => onProgress(Math.round(meta.percent))
  ).then((blob) => ({ blob, rootName }));
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${Number(value.toFixed(digits))} ${units[unit]}`;
}

export function formatDate(iso: string | number): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (sameDay) return `${time}`;
  return `${d.toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' })} ${time}`;
}

export function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatSpeed(bytesPerSec: number): string {
  if (!bytesPerSec || bytesPerSec <= 0) return '—';
  return `${formatBytes(bytesPerSec)}/s`;
}

export function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  if (seconds < 60) return `${Math.ceil(seconds)}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${Math.ceil(seconds % 60)}s`;
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}
