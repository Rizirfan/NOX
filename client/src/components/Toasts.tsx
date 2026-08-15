import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useStore } from '../store';

export default function Toasts() {
  const { toasts, dismissToast } = useStore();

  if (toasts.length === 0) return null;

  return (
    <div className="toast-wrap" aria-live="polite" aria-label="Notifications">
      {toasts.map((toast) => {
        const Icon = toast.kind === 'success' ? CheckCircle2 : toast.kind === 'error' ? AlertTriangle : Info;
        return (
          <div className={`toast ${toast.kind}`} key={toast.id} role="status">
            <Icon aria-hidden="true" />
            <div style={{ flex: 1 }}>{toast.message}</div>
            <button
              className="btn btn-ghost btn-icon"
              style={{ padding: 2 }}
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
            >
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
