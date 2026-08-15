import { useState } from 'react';
import {
  FolderOpen,
  HelpCircle,
  Laptop,
  Monitor,
  MonitorSmartphone,
  Send,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import type { DeviceRecord, DeviceType, FileItem } from '../types';
import { useStore } from '../store';
import { formatBytes, formatDate } from '../services/api';

function typeIcon(type: DeviceType) {
  switch (type) {
    case 'Laptop':
      return Laptop;
    case 'Desktop':
      return Monitor;
    case 'Android':
    case 'iPhone':
      return Smartphone;
    case 'Tablet':
      return Tablet;
    default:
      return HelpCircle;
  }
}

interface DeviceListProps {
  devices: DeviceRecord[];
  compact?: boolean;
}

export default function DeviceList({ devices, compact }: DeviceListProps) {
  const { myDeviceId, setView, requestTransfer, files, toast } = useStore();
  const [sendTarget, setSendTarget] = useState<DeviceRecord | null>(null);
  const [selectedFile, setSelectedFile] = useState<FileItem | null>(null);

  const openSender = (device: DeviceRecord) => {
    if (files.length === 0) {
      toast('No shared files to send', 'info');
      setView('files');
      return;
    }
    setSelectedFile(files[0]);
    setSendTarget(device);
  };

  const confirmSend = () => {
    if (!sendTarget || !selectedFile) return;
    requestTransfer(selectedFile.id, sendTarget.deviceId);
    toast(`Transfer request sent to ${sendTarget.name}`, 'success');
    setSendTarget(null);
    setSelectedFile(null);
  };

  if (devices.length === 0) {
    return (
      <div className="empty">
        <div className="empty-icon">
          <MonitorSmartphone aria-hidden="true" />
        </div>
        <div className="empty-title">No devices connected yet</div>
        <div style={{ fontSize: 12, marginTop: 4 }}>
          Open this NØX address from another device on the same Wi-Fi.
        </div>
      </div>
    );
  }

  if (compact) {
    return (
      <div className="file-list">
        {devices.slice(0, 5).map((device) => {
          const Icon = typeIcon(device.type);
          const isMe = device.deviceId === myDeviceId;
          return (
            <div className="file-row" key={device.deviceId}>
              <div className="file-icon" aria-hidden="true">
                <Icon />
              </div>
              <div className="file-main">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  <span className="file-name" style={{ flex: 1 }}>{device.name}</span>
                  {isMe && <span className="badge">you</span>}
                </div>
                <div className="file-meta">
                  {device.type} · {device.ip}
                </div>
              </div>
              <span className="badge badge-online">
                <span className="status-dot" aria-hidden="true" />
                Online
              </span>
            </div>
          );
        })}
        {devices.length > 5 && (
          <button className="btn btn-ghost" onClick={() => setView('devices')} style={{ margin: 10 }}>
            View all devices
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="table-wrap">
        <table className="data-table" aria-label="Connected devices">
          <thead>
            <tr>
              <th>Device</th>
              <th>Type</th>
              <th>IP address</th>
              <th>Status</th>
              <th style={{ textAlign: 'right' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {devices.map((device) => {
              const Icon = typeIcon(device.type);
              const isMe = device.deviceId === myDeviceId;
              return (
                <tr key={device.deviceId}>
                  <td data-label="Device">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <div className="file-icon" aria-hidden="true">
                        <Icon />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {device.name}
                          </span>
                          {isMe && <span className="badge">you</span>}
                        </div>
                        <div className="file-meta">
                          Connected {formatDate(device.connectedAt)}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td data-label="Type">{device.type}</td>
                  <td className="mono" data-label="IP address">{device.ip}</td>
                  <td data-label="Status">
                    <span className="badge badge-online">
                      <span className="status-dot" aria-hidden="true" />
                      Online
                    </span>
                  </td>
                  <td data-label="Action" style={{ textAlign: 'right' }}>
                    {!isMe && (
                      <button className="btn btn-sm" onClick={() => openSender(device)}>
                        <Send size={13} aria-hidden="true" />
                        Send file
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {sendTarget && (
        <div className="modal-backdrop" role="presentation" onClick={() => setSendTarget(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="modal-header">
              <div className="modal-title">Send file to {sendTarget.name}</div>
              <button
                className="btn btn-ghost btn-icon"
                onClick={() => setSendTarget(null)}
                aria-label="Cancel sending"
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ padding: 12 }}>
              <div className="file-list">
                {files.map((file) => (
                  <button
                    key={file.id}
                    onClick={() => setSelectedFile(file)}
                    className="file-row"
                    style={{
                      background: selectedFile?.id === file.id ? 'var(--accent-soft)' : 'transparent',
                      cursor: 'pointer',
                      border: selectedFile?.id === file.id ? '1px solid rgba(233,84,32,0.35)' : '1px solid transparent',
                      borderRadius: 'var(--radius-sm)',
                      margin: 2,
                    }}
                  >
                    <div className="file-icon document" aria-hidden="true">
                      <FolderOpen />
                    </div>
                    <div className="file-main">
                      <div className="file-name">{file.name}</div>
                      <div className="file-meta">{formatBytes(file.size)}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setSendTarget(null)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={confirmSend}>
                <Send size={15} aria-hidden="true" />
                Send transfer request
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
