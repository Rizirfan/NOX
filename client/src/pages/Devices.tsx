import { MonitorSmartphone } from 'lucide-react';
import { useStore } from '../store';
import DeviceList from '../components/DeviceList';

export default function Devices() {
  const { devices } = useStore();

  return (
    <div>
      <div className="page-intro">
        <h2>Connected devices</h2>
        <p>Devices currently connected to this server.</p>
      </div>
      <div className="panel">
        <div className="panel-header">
          <div className="panel-title">
            <MonitorSmartphone aria-hidden="true" />
            Devices
          </div>
          <span className="badge">{devices.length}</span>
        </div>
        <DeviceList devices={devices} />
      </div>
    </div>
  );
}
