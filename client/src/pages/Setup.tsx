import React, { useState } from 'react';
import Logo from '../components/Logo';
import PasswordInput from '../components/PasswordInput';

interface SetupProps {
  onSuccess: () => void;
}

export default function Setup({ onSuccess }: SetupProps) {
  const [username, setUsername] = useState('administrator');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [storageDir, setStorageDir] = useState('./nox-data/');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters long');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, storageDir }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to setup root server');
      }
      onSuccess();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="setup-container">
      <div className="setup-card">
        <div className="setup-header">
          <Logo />
          <h2>NØX ROOT SERVER</h2>
          <p>Create administrator account & storage</p>
        </div>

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

          <div className="form-group">
            <label htmlFor="confirmPassword">Confirm Password</label>
            <PasswordInput
              id="confirmPassword"
              placeholder="••••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="storageDir">Root Storage</label>
            <input
              type="text"
              id="storageDir"
              value={storageDir}
              onChange={(e) => setStorageDir(e.target.value)}
              required
            />
          </div>

          <button type="submit" disabled={loading} className="setup-btn">
            {loading ? 'Initializing...' : 'Create Root Server'}
          </button>
        </form>
      </div>
    </div>
  );
}
