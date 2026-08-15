import { Sparkles, Download, Copy, Check } from 'lucide-react';
import { useState } from 'react';
import { useStore } from '../store';

export default function Brand() {
  const { toast } = useStore();
  const [copied, setCopied] = useState(false);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.origin + '/nox-logo.png');
    setCopied(true);
    toast('Logo image link copied to clipboard', 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div>
      <div className="page-intro">
        <h2>Brand Assets</h2>
        <p>Preview and download official NØX Root Server logo marks and desktop icons.</p>
      </div>

      <div className="panel" style={{ maxWidth: '600px', margin: '0 auto' }}>
        <div className="panel-header">
          <div className="panel-title">
            <Sparkles aria-hidden="true" />
            Official NØX Logo Mark
          </div>
        </div>
        <div className="panel-body" style={{ textAlign: 'center', padding: '40px 20px' }}>
          <div style={{ display: 'inline-block', padding: '24px', background: 'var(--bg)', borderRadius: '16px', border: '1px solid var(--border)', marginBottom: '24px' }}>
            <img
              src="/nox-logo.png"
              alt="NØX Logo High-Res"
              style={{ width: '180px', height: '180px', borderRadius: '22%', boxShadow: '0 8px 30px rgba(0,0,0,0.5)' }}
            />
          </div>

          <h3 style={{ fontSize: '18px', fontWeight: 600, color: '#ffffff', marginBottom: '8px' }}>NØX Root Application Icon</h3>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '24px', lineHeight: '1.6' }}>
            High-resolution 256x256 pixel PNG app container logo mark with glowing neon orange slash theme.
          </p>

          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
            <a
              href="/nox-logo.png"
              download="nox-logo.png"
              className="btn btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', textDecoration: 'none', padding: '10px 20px' }}
            >
              <Download size={16} />
              Download PNG
            </a>
            <button
              onClick={handleCopyLink}
              className="btn btn-secondary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 20px' }}
            >
              {copied ? <Check size={16} style={{ color: 'var(--success)' }} /> : <Copy size={16} />}
              Copy Image Link
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
