import React, { useState } from 'react';
import Logo from '../components/Logo';
import PasswordInput from '../components/PasswordInput';
import { useStore } from '../store';

interface LoginProps {
  onSuccess: (user: any) => void;
}

export default function Login({ onSuccess }: LoginProps) {
  const { setRole } = useStore();
  const [activeTab, setActiveTab] = useState<'ROOT' | 'CLIENT'>('ROOT');
  const [username, setUsername] = useState('administrator');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Invalid credentials');
      }
      onSuccess(data.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleClientAccess = () => {
    setRole('CLIENT');
    try {
      localStorage.setItem('nox_client_approved', '1');
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="setup-container">
      <div className="setup-card" style={{ maxWidth: '440px' }}>
        <div className="setup-header">
          <Logo />
          <h2>NØX GATEWAY</h2>
          <p>Select your portal access pathway</p>
        </div>

        {/* Tab Selector Slider */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '24px', background: 'var(--bg)', padding: '4px', borderRadius: '8px', border: '1px solid var(--border)' }}>
          <button
            type="button"
            onClick={() => setActiveTab('ROOT')}
            style={{
              flex: 1,
              padding: '10px',
              borderRadius: '6px',
              border: 'none',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
              background: activeTab === 'ROOT' ? 'linear-gradient(135deg, #F46A3A, #B4360D)' : 'transparent',
              color: activeTab === 'ROOT' ? '#ffffff' : 'var(--text-secondary)',
              transition: 'background 0.2s, color 0.2s',
            }}
          >
            Root Admin
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('CLIENT')}
            style={{
              flex: 1,
              padding: '10px',
              borderRadius: '6px',
              border: 'none',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
              background: activeTab === 'CLIENT' ? 'linear-gradient(135deg, #F46A3A, #B4360D)' : 'transparent',
              color: activeTab === 'CLIENT' ? '#ffffff' : 'var(--text-secondary)',
              transition: 'background 0.2s, color 0.2s',
            }}
          >
            Client User
          </button>
        </div>

        {/* Root Administrator Login Form */}
        {activeTab === 'ROOT' && (
          <form onSubmit={handleSubmit}>
            {error && <div className="setup-error">{error}</div>}

            <div className="form-group">
              <label htmlFor="username">Username</label>
              <input
                type="text"
                id="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="password">Password</label>
              <PasswordInput
                id="password"
                placeholder="••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <button type="submit" disabled={loading} className="setup-btn">
              {loading ? 'Signing in...' : 'Sign in as Admin'}
            </button>
          </form>
        )}

        {/* Normal Client User Entry */}
        {activeTab === 'CLIENT' && (
          <div style={{ textAlign: 'center', padding: '8px 0' }}>
            <p style={{ color: 'var(--text-muted)', fontSize: '13px', lineHeight: '1.6', marginBottom: '24px' }}>
              Access the receiver portal to read-only shared folders, view active devices, and accept direct file transfers.
            </p>
            <button
              type="button"
              onClick={handleClientAccess}
              className="setup-btn"
              style={{ background: 'var(--accent)', color: '#ffffff' }}
            >
              Enter as Client User
            </button>
          </div>
        )}

        <div style={{ marginTop: '18px', textAlign: 'center', borderTop: '1px solid var(--border)', paddingTop: '14px' }}>
          <a href="/bbos" style={{ color: 'var(--text-muted)', fontSize: '12px', textDecoration: 'none' }}>
            Using an older device? Open the lite web UI &rarr;
          </a>
        </div>
      </div>
    </div>
  );
}
