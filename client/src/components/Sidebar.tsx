import {
  ArrowLeftRight,
  Activity,
  Clapperboard,
  FolderOpen,
  LayoutDashboard,
  MonitorSmartphone,
  Settings,
  Upload,
  X,
  LogIn,
  LogOut,
} from 'lucide-react';
import type { ViewKey } from '../types';
import { useStore } from '../store';
import Logo from './Logo';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  onAdminLogin?: () => void;
}

const ROOT_NAV: { key: ViewKey; label: string; icon: typeof LayoutDashboard }[] = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'files', label: 'Files', icon: FolderOpen },
  { key: 'movies', label: 'Movies', icon: Clapperboard },
  { key: 'moviesAdmin', label: 'Add Movies', icon: Upload },
  { key: 'devices', label: 'Devices', icon: MonitorSmartphone },
  { key: 'transfers', label: 'Transfers', icon: ArrowLeftRight },
  { key: 'activity', label: 'Activity', icon: Activity },
  { key: 'settings', label: 'Settings', icon: Settings },
];

const CLIENT_NAV: { key: ViewKey; label: string; icon: typeof LayoutDashboard }[] = [
  { key: 'files', label: 'Shared Files', icon: FolderOpen },
  { key: 'movies', label: 'Movies', icon: Clapperboard },
  { key: 'devices', label: 'Devices', icon: MonitorSmartphone },
  { key: 'transfers', label: 'Transfers', icon: ArrowLeftRight },
  { key: 'activity', label: 'Activity', icon: Activity },
  { key: 'settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({ open, onClose, onAdminLogin }: SidebarProps) {
  const { view, setView, info, socketStatus, role, setAdminSession, checkAuth, setRole } = useStore();
  const online = socketStatus === 'connected';

  const navigate = (key: ViewKey) => {
    setView(key);
    onClose();
  };

  const navItems = role === 'ROOT' ? ROOT_NAV : CLIENT_NAV;

  const handleLogout = async () => {
    try {
      if (role === 'ROOT') {
        await fetch('/api/auth/logout', { method: 'POST' });
        setAdminSession(null);
      } else {
        try {
          localStorage.removeItem('nox_client_approved');
        } catch {
          /* ignore */
        }
      }
      setRole('PENDING');
      void checkAuth();
    } catch {
      /* ignore */
    }
  };

  return (
    <>
      {open && <div className="sidebar-backdrop" onClick={onClose} aria-hidden="true" />}
      <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Primary">
        <div className="sidebar-brand">
          <div className="sidebar-logo">
            <Logo size={32} />
            <div>
              <div className="sidebar-name">NØX</div>
              <div className="sidebar-sub">LOCAL NETWORK</div>
            </div>
            {open && (
              <button
                className="btn btn-ghost btn-icon mobile-close"
                onClick={onClose}
                aria-label="Close navigation"
                style={{ marginLeft: 'auto' }}
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        <nav className="sidebar-nav">
          <div className="nav-section-label">Workspace</div>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                className={`nav-item ${view === item.key ? 'active' : ''}`}
                onClick={() => navigate(item.key)}
                aria-current={view === item.key ? 'page' : undefined}
              >
                <Icon aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {role === 'CLIENT' && onAdminLogin && (
            <button
              onClick={onAdminLogin}
              className="btn btn-ghost"
              style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', fontSize: '13px' }}
            >
              <LogIn size={16} />
              Admin Portal
            </button>
          )}

          {(role === 'ROOT' || role === 'CLIENT') && (
            <button
              onClick={handleLogout}
              className="btn btn-ghost"
              style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', fontSize: '13px', color: 'var(--danger)' }}
            >
              <LogOut size={16} />
              Sign Out
            </button>
          )}
        </div>

        <div className="sidebar-network">
          <div className="network-label">Network</div>
          <div className="network-status">
            <span className={`status-dot ${online ? 'pulse' : 'offline'}`} aria-hidden="true" />
            {online ? `${role} MODE ONLINE` : 'Connecting…'}
          </div>
          <div className="network-address">
            {info?.url?.replace('http://', '') || '—'}
          </div>
          <div className="network-note">
            Private. Local. Connected.
          </div>
        </div>
      </aside>
    </>
  );
}
