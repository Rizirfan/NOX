import { Inbox, X } from 'lucide-react';
import { useStore } from '../store';
import { formatBytes } from '../services/api';

export default function TransferRequestModal() {
  const { pendingRequest, respondToTransfer } = useStore();

  if (!pendingRequest) return null;

  return (
    <div className="modal-backdrop" role="presentation">
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Transfer request from ${pendingRequest.fromName}`}
      >
        <div className="modal-header">
          <div className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Inbox size={16} style={{ color: 'var(--accent-hover)' }} aria-hidden="true" />
            Transfer request
          </div>
          <button
            className="btn btn-ghost btn-icon"
            onClick={() => respondToTransfer(pendingRequest.transferId, false)}
            aria-label="Dismiss request"
          >
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">
          <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            <strong style={{ color: 'var(--text)' }}>{pendingRequest.fromName}</strong> wants to send:
          </p>
          <div
            style={{
              marginTop: 14,
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-sm)',
              padding: '14px 16px',
            }}
          >
            <div style={{ fontWeight: 600 }}>{pendingRequest.fileName}</div>
            <div className="file-meta" style={{ marginTop: 2 }}>
              {formatBytes(pendingRequest.fileSize)}
            </div>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={() => respondToTransfer(pendingRequest.transferId, false)}>
            Reject
          </button>
          <button
            className="btn btn-primary"
            onClick={() => respondToTransfer(pendingRequest.transferId, true)}
          >
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}
