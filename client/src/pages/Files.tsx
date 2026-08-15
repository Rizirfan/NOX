import { FolderOpen } from 'lucide-react';
import { useStore } from '../store';
import FileList from '../components/FileList';
import UploadDropzone from '../components/UploadDropzone';
import UploadProgress from '../components/UploadProgress';

export default function Files() {
  const { files } = useStore();

  return (
    <div>
      <div className="page-intro">
        <h2>Shared files</h2>
        <p>Files available to devices connected to this server.</p>
      </div>
      <UploadDropzone />
      <UploadProgress />
      <div className="panel" style={{ marginTop: 12 }}>
        <div className="panel-header">
          <div className="panel-title">
            <FolderOpen aria-hidden="true" />
            Shared files
          </div>
          <span className="badge">{files.length}</span>
        </div>
        <FileList files={files} />
      </div>
    </div>
  );
}
