import { useState, type FormEvent } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import PasswordInput from './PasswordInput';
import { authenticatePin } from '../services/api';

interface PinGateProps {
  url: string;
  onSuccess: () => void;
}

export default function PinGate({ url, onSuccess }: PinGateProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pin || busy) return;
    setBusy(true);
    setError(null);
    try {
      await authenticatePin(pin);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pin-screen">
      <div className="pin-card">
        <div className="pin-mark" aria-hidden="true">
          NØX
        </div>
        <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: 1 }}>NØX Access PIN</div>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
          This workspace is protected. Enter the PIN to connect.
        </div>
        <form onSubmit={submit}>
          <PasswordInput
            className="pin-input"
            inputMode="numeric"
            autoComplete="current-password"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="••••"
            aria-label="Access PIN"
            maxLength={16}
            autoFocus
          />
          {error && <div style={{ color: 'var(--danger)', fontSize: 12.5, marginTop: 10 }}>{error}</div>}
          <button className="btn btn-primary" type="submit" disabled={busy || !pin} style={{ width: '100%', marginTop: 14 }}>
            <Lock size={14} aria-hidden="true" />
            {busy ? 'Connecting…' : 'Connect'}
          </button>
        </form>
        <div className="hint" style={{ marginTop: 16, display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'center' }}>
          <ShieldCheck size={12} aria-hidden="true" />
          {url}
        </div>
      </div>
    </div>
  );
}
