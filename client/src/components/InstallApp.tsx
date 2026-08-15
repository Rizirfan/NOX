import { useEffect, useMemo, useState } from 'react';
import { Download, MonitorSmartphone, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isIOS() {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) && !(window as unknown as { MSStream?: unknown }).MSStream;
}

export default function InstallApp() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const ios = useMemo(isIOS, []);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleClick = async () => {
    if (deferred) {
      try {
        await deferred.prompt();
        const { outcome } = await deferred.userChoice;
        if (outcome === 'accepted') setInstalled(true);
      } catch {
        /* ignore */
      }
      setDeferred(null);
    } else {
      setShowHelp(true);
    }
  };

  if (installed) return null;

  return (
    <>
      <button className="btn btn-ghost btn-sm" onClick={() => void handleClick()} aria-label="Install app">
        <Download size={14} />
        <span className="header-btn-label">Install</span>
      </button>

      {showHelp && (
        <div className="modal-backdrop" onClick={() => setShowHelp(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">Install NØX App</div>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowHelp(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
                Install NØX as an app for one-tap startup — it opens full-screen, just like a native app.
              </div>

              {deferred && (
                <button className="setup-btn" onClick={() => { void handleClick(); setShowHelp(false); }}>
                  <Download size={15} style={{ verticalAlign: -2, marginRight: 6 }} />
                  Install Now
                </button>
              )}

              <div
                style={{
                  display: 'flex',
                  gap: 12,
                  padding: 12,
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border)',
                  background: 'var(--bg)',
                }}
              >
                {ios ? <Smartphone size={18} style={{ flexShrink: 0, marginTop: 1 }} /> : <MonitorSmartphone size={18} style={{ flexShrink: 0, marginTop: 1 }} />}
                <div style={{ fontSize: 12.5, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
                  {ios ? (
                    <>
                      In <strong>Safari</strong>, tap the <strong>Share</strong> button (square with an arrow), then choose{' '}
                      <strong>Add to Home Screen</strong> and press <strong>Add</strong>.
                    </>
                  ) : (
                    <>
                      In your browser menu, choose <strong>Install app</strong> (or <strong>Add to Home screen</strong>).
                      On desktop Chrome/Edge, click the install icon in the address bar.
                    </>
                  )}
                </div>
              </div>

              <div style={{ fontSize: 12, lineHeight: 1.6, color: 'var(--text-muted)' }}>
                Open NØX from another device on this network: <strong>{window.location.origin}</strong>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setShowHelp(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
