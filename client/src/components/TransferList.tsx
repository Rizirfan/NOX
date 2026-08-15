import { useState } from 'react';
import { ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, Check, CheckCircle2, XCircle } from 'lucide-react';
import type { TransferRecord } from '../types';
import { useStore } from '../store';
import { formatBytes, formatEta, formatSpeed } from '../services/api';

type SectionKey = 'active' | 'completed' | 'failed';

const SECTIONS: { key: SectionKey; label: string }[] = [
  { key: 'active', label: 'Active' },
  { key: 'completed', label: 'Completed' },
  { key: 'failed', label: 'Failed' },
];

function progressOf(t: TransferRecord): number {
  if (t.fileSize <= 0) return 0;
  return Math.min(100, Math.round((t.received / t.fileSize) * 100));
}

function matchesSection(t: TransferRecord, section: SectionKey): boolean {
  if (section === 'active') return t.status === 'requested' || t.status === 'active';
  if (section === 'completed') return t.status === 'completed';
  return t.status === 'failed' || t.status === 'cancelled' || t.status === 'rejected';
}

function StatusIcon({ t }: { t: TransferRecord }) {
  if (t.status === 'completed') return <CheckCircle2 size={14} style={{ color: 'var(--success)' }} aria-hidden="true" />;
  if (t.status === 'failed' || t.status === 'cancelled' || t.status === 'rejected')
    return <XCircle size={14} style={{ color: 'var(--danger)' }} aria-hidden="true" />;
  if (t.status === 'requested')
    return <ArrowDownToLine size={14} style={{ color: 'var(--warning)' }} aria-hidden="true" />;
  return <ArrowUpFromLine size={14} style={{ color: 'var(--accent-hover)' }} aria-hidden="true" />;
}

function TransferRow({ t }: { t: TransferRecord }) {
  const { myDeviceId, cancelTransfer } = useStore();
  const isIncoming = t.toDeviceId === myDeviceId;
  const pct = progressOf(t);
  const active = t.status === 'active' || t.status === 'requested';

  return (
    <div className="transfer-item">
      <div className="transfer-item-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <StatusIcon t={t} />
          <div style={{ minWidth: 0 }}>
            <div className="transfer-name">{t.fileName}</div>
            <div className="transfer-sub">
              {t.status === 'requested' && isIncoming && `Request from ${t.fromName} awaiting approval`}
              {t.status === 'requested' && !isIncoming && `Waiting for ${t.toName} to approve…`}
              {t.status === 'active' && isIncoming && `Receiving from ${t.fromName}`}
              {t.status === 'active' && !isIncoming && `Sending to ${t.toName}`}
              {t.status === 'completed' && `Sent to ${t.toName}`}
              {t.status === 'cancelled' && 'Cancelled'}
              {t.status === 'rejected' && 'Rejected'}
              {t.status === 'failed' && (t.error || 'Failed')}
            </div>
          </div>
        </div>
        {active && (
          <button className="btn btn-danger btn-sm" onClick={() => cancelTransfer(t.transferId)}>
            Cancel
          </button>
        )}
      </div>
      {(t.status === 'active' || t.status === 'completed') && (
        <>
          <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${t.fileName} transfer progress`}>
            <div
              className={`progress-fill ${t.status === 'completed' ? 'success' : ''}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="progress-meta">
            <span>
              {formatBytes(t.received)} / {formatBytes(t.fileSize)}
            </span>
            <span>{pct}%</span>
            {t.status === 'active' && (
              <>
                <span>{formatSpeed(t.speed)}</span>
                <span>ETA {formatEta(t.eta)}</span>
              </>
            )}
          </div>
        </>
      )}
      {t.status === 'completed' && (
        <div className="progress-meta" style={{ color: 'var(--success)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Check size={13} aria-hidden="true" /> Completed
          </span>
          <span>{formatBytes(t.fileSize)}</span>
        </div>
      )}
    </div>
  );
}

export default function TransferList() {
  const { transfers } = useStore();
  const [section, setSection] = useState<SectionKey>('active');

  const counts = SECTIONS.reduce(
    (acc, s) => {
      acc[s.key] = transfers.filter((t) => matchesSection(t, s.key)).length;
      return acc;
    },
    { active: 0, completed: 0, failed: 0 } as Record<SectionKey, number>
  );

  const filtered = transfers.filter((t) => matchesSection(t, section));

  return (
    <div>
      <div className="filter-tabs" style={{ padding: '0 4px 14px' }} role="tablist" aria-label="Transfer sections">
        {SECTIONS.map((s) => (
          <button
            key={s.key}
            role="tab"
            aria-selected={section === s.key}
            className={`filter-tab ${section === s.key ? 'active' : ''}`}
            onClick={() => setSection(s.key)}
          >
            {s.label} ({counts[s.key]})
          </button>
        ))}
      </div>
      <div className="panel">
        {filtered.length === 0 ? (
          <div className="empty">
            <div className="empty-icon">
              <ArrowLeftRight aria-hidden="true" />
            </div>
            <div className="empty-title">
              {section === 'active' ? 'No active transfers' : `No ${section} transfers`}
            </div>
            <div style={{ fontSize: 12, marginTop: 4 }}>
              Use “Send” on the Devices page to start a device-to-device transfer.
            </div>
          </div>
        ) : (
          <div className="file-list">
            {filtered.map((t) => (
              <TransferRow key={t.transferId} t={t} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
