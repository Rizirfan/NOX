import { useEffect, useState } from 'react';
import { Download, EyeOff, X } from 'lucide-react';
import type { FileItem } from '../types';
import { downloadUrl, formatBytes, previewUrl } from '../services/api';

interface PreviewModalProps {
  file: FileItem;
  onClose: () => void;
}

const PREVIEWABLE = ['image', 'video', 'document'];

export default function PreviewModal({ file, onClose }: PreviewModalProps) {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const canPreview = PREVIEWABLE.includes(file.category) || file.extension === 'pdf';

  const renderPreview = () => {
    if (!canPreview) {
      return (
        <div className="empty">
          <div className="empty-icon">
            <EyeOff aria-hidden="true" />
          </div>
          <div className="empty-title">Preview unavailable</div>
          <div style={{ fontSize: 12, marginTop: 4 }}>
            This file type can only be downloaded.
          </div>
        </div>
      );
    }
    if (file.category === 'image') {
      return (
        <div style={{ textAlign: 'center' }}>
          {!loaded && <div className="empty">Loading preview…</div>}
          {!error && (
            <img
              src={previewUrl(file.id)}
              alt={file.name}
              onLoad={() => setLoaded(true)}
              onError={() => setError(true)}
              style={{
                maxWidth: '100%',
                maxHeight: 420,
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border)',
                display: loaded ? 'inline-block' : 'none',
              }}
            />
          )}
          {error && (
            <div className="empty">
              <div className="empty-title">Preview unavailable</div>
            </div>
          )}
        </div>
      );
    }
    if (file.category === 'video') {
      return (
        <video
          src={previewUrl(file.id)}
          controls
          style={{ width: '100%', maxHeight: 420, borderRadius: 'var(--radius-sm)', background: '#000' }}
          aria-label={`Video preview of ${file.name}`}
        />
      );
    }
    if (file.extension === 'pdf') {
      return (
        <iframe
          src={previewUrl(file.id)}
          title={`Preview of ${file.name}`}
          style={{ width: '100%', height: 420, border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', background: '#fff' }}
        />
      );
    }
    return (
      <div className="empty">
        <div className="empty-icon">
          <EyeOff aria-hidden="true" />
        </div>
        <div className="empty-title">Preview unavailable</div>
        <div style={{ fontSize: 12, marginTop: 4 }}>
          This file can only be downloaded.
        </div>
      </div>
    );
  };

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="presentation"
      aria-label={`Preview of ${file.name}`}
    >
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div className="modal-title" style={{ minWidth: 0 }}>
            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file.name}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400, marginTop: 2 }}>
              {formatBytes(file.size)}
            </div>
          </div>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close preview">
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">{renderPreview()}</div>
        <div className="modal-footer">
          <a className="btn btn-primary" href={downloadUrl(file.id)} download={file.name}>
            <Download size={15} aria-hidden="true" />
            Download
          </a>
        </div>
      </div>
    </div>
  );
}
