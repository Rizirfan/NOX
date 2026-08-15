import { useEffect, useState } from 'react';
import { useStore, StoreProvider } from './store';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import Toasts from './components/Toasts';
import TransferRequestModal from './components/TransferRequestModal';
import CinemaPlayer from './components/CinemaPlayer';
import Setup from './pages/Setup';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Files from './pages/Files';
import Movies from './pages/Movies';
import MoviesAdmin from './pages/MoviesAdmin';
import Devices from './pages/Devices';
import Transfers from './pages/Transfers';
import Activity from './pages/Activity';
import Settings from './pages/Settings';

// New view pages mapping
import Folders from './pages/Files'; 
import Permissions from './pages/Settings'; 

function Shell() {
  const { view, role, setupRequired, checkAuth, currentMovie, closeCinema, setRole } = useStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    document.title = 'NØX — Private Local Network';
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-role', role.toLowerCase());
  }, [role]);

  // 1. Initial Setup Screen (when database is empty)
  if (setupRequired) {
    return (
      <>
        <Setup onSuccess={checkAuth} />
        <Toasts />
      </>
    );
  }

  // 2. Gateway Login Screen (when role is PENDING or REJECTED)
  if (role === 'PENDING' || role === 'REJECTED') {
    return (
      <>
        <Login onSuccess={checkAuth} />
        {role === 'REJECTED' && (
          <div style={{ textAlign: 'center', marginTop: '-15px', color: 'var(--danger)', fontSize: '13px', fontWeight: 600 }}>
            ⚠ Access Restricted: This device was blocked by the administrator.
          </div>
        )}
        <Toasts />
      </>
    );
  }

  // 3. Offline / Server Disconnected Screen
  if (role === 'DISCONNECTED') {
    return (
      <div className="setup-container">
        <div className="setup-card" style={{ textAlign: 'center' }}>
          <h2 style={{ color: 'var(--text-muted)', fontSize: '24px', marginBottom: '16px' }}>ROOT SERVER UNAVAILABLE</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px', lineHeight: '1.6', marginBottom: '24px' }}>
            NØX cannot connect to the server. Please check your network connection or verify that the NØX server is online.
          </p>
          <button
            onClick={() => void checkAuth()}
            className="btn btn-accent"
            style={{ width: '100%', fontSize: '14px', padding: '12px', fontWeight: 'bold' }}
          >
            Retry Connection
          </button>
        </div>
        <Toasts />
      </div>
    );
  }

  // 4. Main Approved Application View (ROOT or CLIENT role)
  return (
    <div className="app">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onAdminLogin={() => setRole('PENDING')}
      />
      <div className="main">
        <Header onOpenMenu={() => setSidebarOpen(true)} />
        <main className="content" id="main-content">
          {view === 'overview' && <Dashboard />}
          {view === 'files' && <Files />}
          {view === 'folders' && <Folders />}
          {view === 'movies' && <Movies />}
          {view === 'moviesAdmin' && <MoviesAdmin />}
          {view === 'devices' && <Devices />}
          {view === 'transfers' && <Transfers />}
          {view === 'activity' && <Activity />}
          {view === 'settings' && <Settings />}
          {view === 'permissions' && <Permissions />}
        </main>
      </div>
      <TransferRequestModal />
      {currentMovie && <CinemaPlayer movie={currentMovie} onClose={closeCinema} />}
      <Toasts />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
