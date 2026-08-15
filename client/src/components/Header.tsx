import { Menu, RefreshCw, User, WifiOff } from 'lucide-react';
import type { ViewKey } from '../types';
import { useStore } from '../store';
import InstallApp from './InstallApp';

const VIEW_TITLES: Record<ViewKey, string> = {
  overview: 'Overview',
  files: 'Files',
  folders: 'Folders',
  devices: 'Devices',
  transfers: 'Transfers',
  users: 'Users',
  permissions: 'Permissions',
  activity: 'Activity',
  settings: 'Settings',
  movies: 'NØX Cinema',
  moviesAdmin: 'Add Movies',
};

interface HeaderProps {
  onOpenMenu: () => void;
}

export default function Header({ onOpenMenu }: HeaderProps) {
  const { view, refreshAll, socketStatus, deviceName, role } = useStore();
  const online = socketStatus === 'connected';

  return (
    <header className="header">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
        <button className="mobile-menu-btn" onClick={onOpenMenu} aria-label="Open navigation">
          <Menu size={18} />
        </button>
        <div className="header-title">{VIEW_TITLES[view]}</div>
      </div>

      <div className="header-right">
        <InstallApp />
        <button className="btn btn-ghost btn-sm" onClick={() => void refreshAll()} aria-label="Refresh">
          <RefreshCw size={14} />
          <span className="header-btn-label">Refresh</span>
        </button>
        <span
          className="badge header-role"
          style={{ textTransform: 'uppercase', fontWeight: 'bold', color: role === 'ROOT' ? 'var(--accent)' : 'var(--text-muted)' }}
        >
          {role}
        </span>
        <span className={`badge ${online ? 'badge-online' : 'badge-offline'}`}>
          {online ? <span className="status-dot pulse" aria-hidden="true" /> : <WifiOff size={12} aria-hidden="true" />}
          {online ? 'Connected' : 'Offline'}
        </span>
        <span className="badge header-device">
          <User size={12} aria-hidden="true" />
          {deviceName}
        </span>
      </div>
    </header>
  );
}
