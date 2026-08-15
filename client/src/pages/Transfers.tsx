import { useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import { useStore } from '../store';
import TransferList from '../components/TransferList';
import { formatBytes } from '../services/api';

export default function Transfers() {
  const { files, devices, myDeviceId, requestTransfer, toast } = useStore();
  const [fileId, setFileId] = useState('');
  const [deviceId, setDeviceId] = useState('');

  const peers = devices.filter((d) => d.deviceId !== myDeviceId);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!fileId || !deviceId) {
      toast('Select a file and a device', 'info');
      return;
    }
    const file = files.find((f) => f.id === fileId);
    const device = peers.find((d) => d.deviceId === deviceId);
    if (!file || !device) return;
    requestTransfer(fileId, deviceId);
    toast(`Transfer request sent to ${device.name}`, 'success');
    setDeviceId('');
    setFileId('');
  };

  return (
    <div>
      <div className="page-intro">
        <h2>Transfers</h2>
        <p>Device-to-device transfers across your local network.</p>
      </div>

      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-header">
          <div className="panel-title">New transfer</div>
        </div>
        <div className="panel-body">
          <form onSubmit={submit} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div style={{ flex: 1, minWidth: 180 }}>
              <label className="form-label" htmlFor="t-file">
                File
              </label>
              <select id="t-file" value={fileId} onChange={(e) => setFileId(e.target.value)} style={{ width: '100%' }}>
                <option value="">Select a file…</option>
                {files.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({formatBytes(f.size)})
                  </option>
                ))}
              </select>
            </div>
            <div style={{ flex: 1, minWidth: 180 }}>
              <label className="form-label" htmlFor="t-device">
                Device
              </label>
              <select id="t-device" value={deviceId} onChange={(e) => setDeviceId(e.target.value)} style={{ width: '100%' }}>
                <option value="">Select a device…</option>
                {peers.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.name} ({d.type})
                  </option>
                ))}
              </select>
            </div>
            <button className="btn btn-primary" type="submit">
              <Send size={15} aria-hidden="true" />
              Send request
            </button>
          </form>
        </div>
      </div>

      <TransferList />
    </div>
  );
}
