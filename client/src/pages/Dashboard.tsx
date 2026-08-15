import { useEffect, useState } from 'react';
import { Copy, FolderOpen, MonitorSmartphone, Server, HardDrive } from 'lucide-react';
import { useStore } from '../store';
import Stats from '../components/Stats';
import FileList from '../components/FileList';
import DeviceList from '../components/DeviceList';
import QRToggle from '../components/QRToggle';

export default function Dashboard() {
  const { files, devices, info, setView, toast, role } = useStore();
  const [stats, setStats] = useState<any>(null);

  useEffect(() => {
    if (role === 'ROOT') {
      fetch('/api/root/stats')
        .then((res) => res.json())
        .then((data) => setStats(data))
        .catch(() => undefined);
    }
  }, [role]);

  const copyAddress = async () => {
    const url = info?.url ?? '';
    try {
      await navigator.clipboard.writeText(url);
      toast('Connection address copied to clipboard', 'success');
    } catch {
      toast('Address: ' + url, 'info');
    }
  };

  const formatBytes = (bytes: number) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  // --- 1. Root Administrator Dashboard ---
  if (role === 'ROOT') {
    const storage = stats?.storage || { total: 137438953472, used: 45097156608, free: 92341796864 };
    const pct = ((storage.used / storage.total) * 100).toFixed(0);

    return (
      <div className="dashboard-root">
        {/* Storage Panel */}
        <div className="panel" style={{ marginBottom: '24px' }}>
          <div className="panel-header">
            <div className="panel-title">
              <HardDrive aria-hidden="true" style={{ color: 'var(--accent)' }} />
              Root Storage Overview
            </div>
            <span className="badge">Central Storage</span>
          </div>
          <div className="panel-body">
            <div className="storage-summary-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '20px', marginBottom: '20px' }}>
              <div>
                <div style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 600 }}>Total Disk Capacity</div>
                <div style={{ fontSize: '20px', fontWeight: 'bold', marginTop: '4px' }}>{formatBytes(storage.total)}</div>
              </div>
              <div>
                <div style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 600 }}>Space Used</div>
                <div style={{ fontSize: '20px', fontWeight: 'bold', color: 'var(--accent)', marginTop: '4px' }}>{formatBytes(storage.used)} ({pct}%)</div>
              </div>
              <div>
                <div style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 600 }}>Available Space</div>
                <div style={{ fontSize: '20px', fontWeight: 'bold', color: 'var(--success)', marginTop: '4px' }}>{formatBytes(storage.free)}</div>
              </div>
            </div>

            {/* Storage Progress Bar */}
            <div className="storage-bar-track">
              <div className="storage-bar-fill" style={{ width: `${pct}%` }}></div>
            </div>

            <div style={{ marginTop: '16px', display: 'flex', gap: '10px' }}>
              <button className="btn btn-accent" onClick={() => setView('files')}>
                Open Storage
              </button>
            </div>
          </div>
        </div>

        <Stats />

        <div className="dash-grid">
          <div className="panel">
            <div className="panel-header">
              <div className="panel-title">
                <FolderOpen aria-hidden="true" />
                Root Files
              </div>
              <div className="panel-actions">
                <span className="badge">{files.length}</span>
                <button className="btn btn-ghost btn-sm" onClick={() => setView('files')}>
                  View all
                </button>
              </div>
            </div>
            <FileList files={files} compact />
          </div>

          <div className="panel">
            <div className="panel-header">
              <div className="panel-title">
                <MonitorSmartphone aria-hidden="true" />
                Connected Devices
              </div>
              <div className="panel-actions">
                <span className="badge">{devices.length}</span>
                <button className="btn btn-ghost btn-sm" onClick={() => setView('devices')}>
                  View all
                </button>
              </div>
            </div>
            <DeviceList devices={devices} compact />
          </div>
        </div>
      </div>
    );
  }

  // --- 2. Client restricted view Dashboard ---
  return (
    <div>
      <div className="panel">
        <div className="panel-header">
          <div className="panel-title">
            <Server aria-hidden="true" />
            Connected to NØX Root Server
          </div>
          <span className="badge badge-online">
            <span className="status-dot pulse" aria-hidden="true" />
            Connected
          </span>
        </div>
        <div className="panel-body">
          <div className="connect-row">
            <div className="connect-address" title={info?.url}>
              {info?.url || '192.168.31.200:3001'}
            </div>
            <QRToggle url={info?.url ?? ''} />
            <button className="btn" onClick={() => void copyAddress()}>
              <Copy size={14} aria-hidden="true" />
              Copy
            </button>
          </div>
          <div className="hint" style={{ marginTop: 8 }}>
            Your device is authorized to access allowed folders and share files.
          </div>
        </div>
      </div>

      <Stats />

      <div className="dash-grid">
        <div className="panel">
          <div className="panel-header">
            <div className="panel-title">
              <FolderOpen aria-hidden="true" />
              Shared Files
            </div>
            <div className="panel-actions">
              <span className="badge">{files.length}</span>
              <button className="btn btn-ghost btn-sm" onClick={() => setView('files')}>
                View all
              </button>
            </div>
          </div>
          <FileList files={files} compact />
        </div>

        <div className="panel">
          <div className="panel-header">
            <div className="panel-title">
              <MonitorSmartphone aria-hidden="true" />
              Devices on LAN
            </div>
            <div className="panel-actions">
              <span className="badge">{devices.length}</span>
              <button className="btn btn-ghost btn-sm" onClick={() => setView('devices')}>
                View all
              </button>
            </div>
          </div>
          <DeviceList devices={devices} compact />
        </div>
      </div>
    </div>
  );
}
