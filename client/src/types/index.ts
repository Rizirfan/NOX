export type ViewKey = 'overview' | 'files' | 'folders' | 'devices' | 'transfers' | 'users' | 'permissions' | 'activity' | 'settings' | 'movies' | 'moviesAdmin';

export type DeviceType = 'Laptop' | 'Desktop' | 'Android' | 'iPhone' | 'Tablet' | 'Unknown';
export type FileCategory = 'image' | 'video' | 'document' | 'archive' | 'other';
export type ActivityType = 'upload' | 'download' | 'delete' | 'device' | 'transfer' | 'settings';
export type TransferStatus = 'requested' | 'active' | 'completed' | 'failed' | 'cancelled' | 'rejected';

export interface FileItem {
  id: string;
  name: string;
  extension: string;
  size: number;
  modifiedAt: string;
  category: FileCategory;
  mimeType: string;
}

export interface PlaybackProgress {
  position: number;
  duration: number;
}

export interface MovieItem {
  id: string;
  name: string;
  extension: string;
  size: number;
  mimeType: string;
  streamable: boolean;
  hasSubtitle: boolean;
  modifiedAt: string;
  progress?: PlaybackProgress | null;
}

export interface DeviceRecord {
  deviceId: string;
  name: string;
  type: DeviceType;
  ip: string;
  socketId: string;
  connectedAt: number;
  lastSeen: number;
  socketCount: number;
  approved?: number; // 0 = Pending, 1 = Approved, -1 = Rejected
  blocked?: number;  // 0 = No, 1 = Yes
}

export interface ActivityEvent {
  id: string;
  type: ActivityType;
  message: string;
  at: number;
}

export interface TransferRecord {
  transferId: string;
  fileId: string;
  fileName: string;
  fileSize: number;
  fromDeviceId: string;
  fromName: string;
  toDeviceId: string;
  toName: string;
  status: TransferStatus;
  received: number;
  speed: number;
  eta: number;
  createdAt: number;
  completedAt?: number;
  error?: string;
}

export interface NetworkAddress {
  name: string;
  address: string;
}

export interface ServerInfo {
  name: string;
  port: number;
  url: string;
  hasPin: boolean;
  addresses: NetworkAddress[];
}

export interface SettingsView {
  serverName: string;
  port: number;
  maxFileSize: number;
  storageDir: string;
  requireApproval: boolean;
  allowDeletion: boolean;
  hasPin: boolean;
}

export interface TransferRequest {
  transferId: string;
  fileId: string;
  fileName: string;
  fileSize: number;
  fromDeviceId: string;
  fromName: string;
  toDeviceId: string;
}

export interface UploadTask {
  id: string;
  name: string;
  size: number;
  progress: number;
  status: 'zipping' | 'uploading' | 'done' | 'error' | 'cancelled';
  error?: string;
}
