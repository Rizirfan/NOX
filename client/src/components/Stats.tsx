import { FolderOpen, HardDrive, MonitorSmartphone, Server } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useStore } from '../store';
import { formatBytes } from '../services/api';

interface Stat {
  label: string;
  value: string;
  icon: LucideIcon;
  online?: boolean;
}

export default function Stats() {
  const { files, devices, socketStatus } = useStore();
  const online = socketStatus === 'connected';
  const totalSize = files.reduce((sum, f) => sum + f.size, 0);

  const stats: Stat[] = [
    { label: 'Shared files', value: String(files.length), icon: FolderOpen },
    { label: 'Connected devices', value: String(devices.length), icon: MonitorSmartphone },
    { label: 'Storage used', value: formatBytes(totalSize), icon: HardDrive },
    { label: 'Server', value: online ? 'Online' : 'Offline', icon: Server, online },
  ];

  return (
    <div className="stats-grid">
      {stats.map((stat) => {
        const Icon = stat.icon;
        return (
          <div className="stat-card" key={stat.label}>
            <div className="stat-label">
              <Icon aria-hidden="true" />
              {stat.label}
            </div>
            <div className={`stat-value ${stat.online ? 'online' : ''}`}>{stat.value}</div>
          </div>
        );
      })}
    </div>
  );
}
