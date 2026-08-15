import {
  Archive,
  Download,
  Eye,
  File as FileIcon,
  FileText,
  Film,
  Image,
  Trash2,
} from 'lucide-react';
import type { FileItem } from '../types';
import { useStore } from '../store';
import { deleteFile, downloadUrl, formatBytes, formatDate } from '../services/api';

interface FileRowProps {
  file: FileItem;
  onPreview: (file: FileItem) => void;
}

function categoryIcon(category: FileItem['category']) {
  switch (category) {
    case 'image':
      return Image;
    case 'video':
      return Film;
    case 'document':
      return FileText;
    case 'archive':
      return Archive;
    default:
      return FileIcon;
  }
}

export default function FileRow({ file, onPreview }: FileRowProps) {
  const { cancelTransfer, toast, transfers } = useStore();
  const Icon = categoryIcon(file.category);

  const handleDelete = async () => {
    if (!window.confirm(`Delete "${file.name}"? This removes it from the server.`)) return;
    try {
      await deleteFile(file.id);
      toast('Deleted ' + file.name, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const activeForThisFile = transfers.find(
    (t) => t.fileId === file.id && (t.status === 'requested' || t.status === 'active')
  );

  return (
    <div className="file-row">
      <div className={`file-icon ${file.category}`} aria-hidden="true">
        <Icon />
      </div>
      <div className="file-main">
        <div className="file-name" title={file.name}>
          {file.name}
        </div>
        <div className="file-meta">
          {formatBytes(file.size)} · {formatDate(file.modifiedAt)}
        </div>
      </div>
      <div className="file-actions">
        {activeForThisFile && (
          <button
            className="btn btn-danger btn-sm"
            onClick={() => cancelTransfer(activeForThisFile.transferId)}
            aria-label={`Cancel transfer of ${file.name}`}
          >
            <Trash2 size={13} aria-hidden="true" />
            <span className="label">Cancel</span>
          </button>
        )}
        <button className="btn btn-ghost btn-sm" onClick={() => onPreview(file)} aria-label={`Preview ${file.name}`}>
          <Eye size={14} aria-hidden="true" />
          <span className="label">Preview</span>
        </button>
        <a className="btn btn-sm" href={downloadUrl(file.id)} download={file.name} aria-label={`Download ${file.name}`}>
          <Download size={14} aria-hidden="true" />
          <span className="label">Download</span>
        </a>
        <button className="btn btn-danger btn-sm" onClick={() => void handleDelete()} aria-label={`Delete ${file.name}`}>
          <Trash2 size={14} aria-hidden="true" />
          <span className="label">Delete</span>
        </button>
      </div>
    </div>
  );
}
