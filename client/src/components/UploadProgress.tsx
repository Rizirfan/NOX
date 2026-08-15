import { Loader2, X, XCircle } from 'lucide-react';
import { useStore } from '../store';
import { formatBytes } from '../services/api';

export default function UploadProgress() {
  const { uploads, cancelUpload } = useStore();
  const visible = uploads.filter((u) => u.status !== 'done');

  if (visible.length === 0) return null;

  return (
    <div className="panel" style={{ marginTop: 14 }}>
      <div className="panel-header">
        <div className="panel-title">Uploads</div>
      </div>
      <div className="file-list">
        {visible.map((upload) => (
          <div className="transfer-item" key={upload.id}>
            <div className="transfer-item-head">
              <div style={{ minWidth: 0 }}>
                <div className="transfer-name">{upload.name}</div>
                <div className="transfer-sub">
                  {upload.status === 'zipping' && `Compressing folder… (${upload.progress}%)`}
                  {upload.status === 'uploading' && `${formatBytes(upload.size)} · uploading…`}
                  {upload.status === 'error' && (upload.error || 'Upload failed')}
                  {upload.status === 'cancelled' && 'Cancelled'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
                {(upload.status === 'zipping' || upload.status === 'uploading') && (
                  <button className="btn btn-danger btn-sm" onClick={() => cancelUpload(upload.id)}>
                    Cancel
                  </button>
                )}
                {(upload.status === 'zipping' || upload.status === 'uploading') && (
                  <Loader2 size={14} className="spin" aria-hidden="true" />
                )}
                {upload.status === 'error' && <XCircle size={14} style={{ color: 'var(--danger)' }} aria-hidden="true" />}
                {upload.status === 'cancelled' && <X size={14} style={{ color: 'var(--text-muted)' }} aria-hidden="true" />}
              </div>
            </div>
            <div className="progress" role="progressbar" aria-valuenow={upload.progress} aria-valuemin={0} aria-valuemax={100} aria-label={`${upload.name} upload progress`}>
              <div className="progress-fill" style={{ width: `${upload.progress}%` }} />
            </div>
            <div className="progress-meta">
              <span>{upload.progress}%</span>
              <span>
                {(upload.status === 'zipping' || upload.status === 'uploading') && formatBytes(upload.size)}
                {upload.status === 'error' && 'Failed'}
                {upload.status === 'cancelled' && 'Stopped'}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
