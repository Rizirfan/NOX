import {
  Archive,
  ArrowLeftRight,
  History,
  MonitorSmartphone,
  Settings,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ActivityEvent, ActivityType } from '../types';
import { formatTime } from '../services/api';

function typeIcon(type: ActivityType) {
  switch (type) {
    case 'upload':
      return Upload;
    case 'download':
      return Archive;
    case 'delete':
      return Trash2;
    case 'device':
      return MonitorSmartphone;
    case 'transfer':
      return ArrowLeftRight;
    default:
      return Settings;
  }
}

export default function ActivityList({ events }: { events: ActivityEvent[] }) {
  if (events.length === 0) {
    return (
      <div className="panel">
        <div className="empty">
          <div className="empty-icon">
            <History aria-hidden="true" />
          </div>
          <div className="empty-title">No activity yet</div>
          <div style={{ fontSize: 12, marginTop: 4 }}>
            Uploads, downloads, connections and transfers will appear here in real time.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="panel">
      <div className="activity-list">
        {events.slice(0, 100).map((event) => {
          const Icon = typeIcon(event.type);
          return (
            <div className="activity-item" key={event.id}>
              <div className="file-icon" style={{ width: 30, height: 30 }} aria-hidden="true">
                <Icon />
              </div>
              <div className="activity-time">{formatTime(event.at)}</div>
              <div className="activity-msg">{event.message}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
