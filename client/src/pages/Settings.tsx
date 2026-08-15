import { useState, type FormEvent } from 'react';
import { Check, Moon, RefreshCw, Save, Server, Smartphone, Sun, Wifi } from 'lucide-react';
import { useStore } from '../store';
import { updateSettings } from '../services/api';

export default function Settings() {
  const { settings, setSettings, info, toast, deviceName, setDeviceName, theme, setTheme, role } = useStore();
  const [saving, setSaving] = useState(false);
  const [savingDevice, setSavingDevice] = useState(false);
  const [deviceForm, setDeviceForm] = useState(() => deviceName);
  const [form, setForm] = useState(() => ({
    serverName: settings?.serverName ?? 'NØX',
    requireApproval: settings?.requireApproval ?? true,
    allowDeletion: settings?.allowDeletion ?? true,
    accessPin: '',
  }));

  const toggle = (key: 'requireApproval' | 'allowDeletion') => {
    setForm((f) => ({ ...f, [key]: !f[key] }));
  };

  const saveDevice = async (e: FormEvent) => {
    e.preventDefault();
    if (!deviceForm.trim() || savingDevice) return;
    setSavingDevice(true);
    setDeviceName(deviceForm.trim());
    toast('Device name saved', 'success');
    setSavingDevice(false);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await updateSettings({
        serverName: form.serverName,
        requireApproval: form.requireApproval,
        allowDeletion: form.allowDeletion,
        accessPin: form.accessPin,
      });
      setSettings(updated);
      setForm((f) => ({ ...f, accessPin: '' }));
      toast('Settings saved', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  // If role is Client, they only manage display preferences and device identity
  if (role === 'CLIENT') {
    return (
      <div>
        <div className="page-intro">
          <h2>Settings</h2>
          <p>Configure display settings and device name for this connection.</p>
        </div>

        {/* Theme Settings */}
        <div className="panel">
          <div className="panel-header">
            <div className="panel-title">
              <Moon aria-hidden="true" />
              Theme Appearance
            </div>
          </div>
          <div className="panel-body">
            <div className="toggle-row">
              <div>
                <div className="toggle-label">Color Theme</div>
                <div className="toggle-hint">Applied to this device only. Saved locally in browser.</div>
              </div>
            </div>
            <div className="segmented">
              <button
                type="button"
                className={`seg-btn ${theme === 'dark' ? 'active' : ''}`}
                onClick={() => setTheme('dark')}
              >
                <Moon size={14} aria-hidden="true" />
                Dark
              </button>
              <button
                type="button"
                className={`seg-btn ${theme === 'light' ? 'active' : ''}`}
                onClick={() => setTheme('light')}
              >
                <Sun size={14} aria-hidden="true" />
                Light
              </button>
            </div>
          </div>
        </div>

        {/* Device Settings */}
        <div className="panel" style={{ marginTop: 12 }}>
          <div className="panel-header">
            <div className="panel-title">
              <Smartphone aria-hidden="true" />
              Device Identity
            </div>
          </div>
          <div className="panel-body">
            <form onSubmit={saveDevice}>
              <div className="form-group">
                <label className="form-label" htmlFor="s-device">
                  Device name
                </label>
                <input
                  id="s-device"
                  value={deviceForm}
                  onChange={(e) => setDeviceForm(e.target.value)}
                  maxLength={40}
                />
                <div className="form-hint">
                  How this device appears to others on the local network.
                </div>
              </div>
              <button className="btn btn-primary" type="submit" disabled={savingDevice || !deviceForm.trim()}>
                {savingDevice ? (
                  <>
                    <RefreshCw size={15} className="spin" aria-hidden="true" /> Saving…
                  </>
                ) : (
                  <>
                    <Save size={15} aria-hidden="true" /> Save device name
                  </>
                )}
              </button>
            </form>
          </div>
        </div>

        {/* Connection Details */}
        <div className="panel" style={{ marginTop: 12 }}>
          <div className="panel-header">
            <div className="panel-title">
              <Wifi aria-hidden="true" />
              Server connection
            </div>
          </div>
          <div className="panel-body">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 500 }}>NØX Root Server</div>
                <div className="mono" style={{ color: 'var(--text-secondary)', marginTop: 4 }}>
                  {info?.url || '—'}
                </div>
              </div>
              <span className="badge badge-online">
                <Check size={12} aria-hidden="true" />
                Connected
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- Root settings ---
  if (!settings) {
    return <div className="empty">Loading settings…</div>;
  }

  return (
    <div>
      <div className="page-intro">
        <h2>Root Server Settings</h2>
        <p>Configure server configurations, security parameters, and themes.</p>
      </div>

      <form onSubmit={save}>
        <div className="panel">
          <div className="panel-header">
            <div className="panel-title">
              <Server aria-hidden="true" />
              Server &amp; Security
            </div>
          </div>
          <div className="panel-body">
            <div className="form-group">
              <label className="form-label" htmlFor="s-name">
                Server name
              </label>
              <input
                id="s-name"
                value={form.serverName}
                onChange={(e) => setForm((f) => ({ ...f, serverName: e.target.value }))}
                maxLength={40}
              />
              <div className="form-hint">Shown to every device on the network.</div>
            </div>
            <div className="toggle-row" style={{ paddingTop: 2 }}>
              <div>
                <div className="toggle-label">Require transfer approval</div>
                <div className="toggle-hint">Receivers must accept incoming transfers.</div>
              </div>
              <input
                type="checkbox"
                className="toggle"
                checked={form.requireApproval}
                onChange={() => toggle('requireApproval')}
                aria-label="Require transfer approval"
              />
            </div>
            <div className="toggle-row">
              <div>
                <div className="toggle-label">Allow file deletion</div>
                <div className="toggle-hint">Devices may delete files from the server.</div>
              </div>
              <input
                type="checkbox"
                className="toggle"
                checked={form.allowDeletion}
                onChange={() => toggle('allowDeletion')}
                aria-label="Allow file deletion"
              />
            </div>
            <div style={{ marginTop: 14 }}>
              <button className="btn btn-primary" type="submit" disabled={saving}>
                {saving ? (
                  <>
                    <RefreshCw size={15} className="spin" aria-hidden="true" /> Saving…
                  </>
                ) : (
                  <>
                    <Save size={15} aria-hidden="true" /> Save settings
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </form>

      <div className="panel" style={{ marginTop: 12 }}>
        <div className="panel-header">
          <div className="panel-title">
            <Moon aria-hidden="true" />
            Theme
          </div>
        </div>
        <div className="panel-body">
          <div className="toggle-row">
            <div>
              <div className="toggle-label">Appearance</div>
              <div className="toggle-hint">Applied to this device only. Stored in your browser.</div>
            </div>
          </div>
          <div className="segmented">
            <button
              type="button"
              className={`seg-btn ${theme === 'dark' ? 'active' : ''}`}
              onClick={() => setTheme('dark')}
            >
              <Moon size={14} aria-hidden="true" />
              Dark
            </button>
            <button
              type="button"
              className={`seg-btn ${theme === 'light' ? 'active' : ''}`}
              onClick={() => setTheme('light')}
            >
              <Sun size={14} aria-hidden="true" />
              Light
            </button>
          </div>
        </div>
      </div>

      <div className="panel" style={{ marginTop: 12 }}>
        <div className="panel-header">
          <div className="panel-title">
            <Smartphone aria-hidden="true" />
            This device
          </div>
        </div>
        <div className="panel-body">
          <form onSubmit={saveDevice}>
            <div className="form-group">
              <label className="form-label" htmlFor="s-device">
                Device name
              </label>
              <input
                id="s-device"
                value={deviceForm}
                onChange={(e) => setDeviceForm(e.target.value)}
                maxLength={40}
              />
              <div className="form-hint">
                How this device appears to others on the network.
              </div>
            </div>
            <button className="btn btn-primary" type="submit" disabled={savingDevice || !deviceForm.trim()}>
              {savingDevice ? (
                <>
                  <RefreshCw size={15} className="spin" aria-hidden="true" /> Saving…
                </>
              ) : (
                <>
                  <Save size={15} aria-hidden="true" /> Save device name
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      <div className="panel" style={{ marginTop: 12 }}>
        <div className="panel-header">
          <div className="panel-title">
            <Wifi aria-hidden="true" />
            Network interfaces
          </div>
        </div>
        <div className="panel-body">
          <div className="network-card-list">
            {(info?.addresses ?? []).map((addr) => (
              <div className="network-card" key={`${addr.name}-${addr.address}`}>
                <div className="network-card-icon">
                  <Wifi aria-hidden="true" />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>{addr.name}</div>
                  <div className="mono" style={{ color: 'var(--text-secondary)' }}>
                    {addr.address}
                  </div>
                </div>
                <span className="badge badge-online">
                  <Check size={12} aria-hidden="true" />
                  Active
                </span>
              </div>
            ))}
            {(info?.addresses ?? []).length === 0 && (
              <div className="hint">No active network interfaces detected.</div>
            )}
          </div>
        </div>
      </div>

      {/* Automatic Startup & Service Controls */}
      <div className="panel" style={{ marginTop: 12 }}>
        <div className="panel-header">
          <div className="panel-title">
            <Server aria-hidden="true" />
            Automatic Startup &amp; Service Controls
          </div>
        </div>
        <div className="panel-body">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 500 }}>Automatic Startup Daemon</div>
                <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 2 }}>
                  Start NØX automatically when the computer boots up.
                </div>
              </div>
              <span className="badge badge-online">
                <Check size={12} aria-hidden="true" />
                ENABLED
              </span>
            </div>

            <div style={{ background: 'var(--panel-hover)', padding: '12px', borderRadius: '4px', fontSize: '12px', display: 'flex', flexDirection: 'column', gap: '6px', border: '1px solid var(--border-soft)' }}>
              <div><strong>Platform:</strong> {navigator.platform.includes('Win') ? 'Windows Service (NoxRootServer)' : 'systemd Service (nox.service)'}</div>
              <div><strong>Status:</strong> ● RUNNING</div>
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await fetch('/api/root/restart', { method: 'POST' });
                    toast('Restarting NØX Root Server...', 'success');
                  } catch (e) {
                    toast('Failed to restart server', 'error');
                  }
                }}
                className="btn btn-primary"
                style={{ fontSize: 12, padding: '8px 16px' }}
              >
                Restart Server
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (confirm('Are you sure you want to stop the NØX Root Server? All active transfers will be terminated.')) {
                    try {
                      await fetch('/api/root/shutdown', { method: 'POST' });
                      toast('Stopping server...', 'success');
                    } catch (e) {
                      toast('Failed to stop server', 'error');
                    }
                  }
                }}
                className="btn btn-secondary"
                style={{ fontSize: 12, padding: '8px 16px', color: 'var(--danger)' }}
              >
                Stop Server
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
