import { useState } from 'react';
import { File as FileIcon, Inbox, Search } from 'lucide-react';
import type { FileCategory, FileItem } from '../types';
import FileRow from './FileRow';
import PreviewModal from './PreviewModal';
import { formatBytes } from '../services/api';

interface FileListProps {
  files: FileItem[];
  compact?: boolean;
}

const FILTERS: { key: FileCategory | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'image', label: 'Images' },
  { key: 'video', label: 'Videos' },
  { key: 'document', label: 'Documents' },
  { key: 'archive', label: 'Archives' },
  { key: 'other', label: 'Other' },
];

export default function FileList({ files, compact }: FileListProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FileCategory | 'all'>('all');
  const [preview, setPreview] = useState<FileItem | null>(null);

  const filtered = files.filter((file) => {
    const matchesFilter = filter === 'all' || file.category === filter;
    const q = query.trim().toLowerCase();
    const matchesQuery = !q || file.name.toLowerCase().includes(q);
    return matchesFilter && matchesQuery;
  });

  const totalSize = files.reduce((sum, f) => sum + f.size, 0);
  const shownSize = filtered.reduce((sum, f) => sum + f.size, 0);

  return (
    <div>
      {!compact && (
        <div className="toolbar">
          <div className="search-box">
            <Search aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search files…"
              aria-label="Search files by name or extension"
            />
          </div>
          <div className="filter-tabs" role="tablist" aria-label="Filter files">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                role="tab"
                aria-selected={filter === f.key}
                className={`filter-tab ${filter === f.key ? 'active' : ''}`}
                onClick={() => setFilter(f.key)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="file-list">
        {filtered.length === 0 && (
          <div className="empty">
            <div className="empty-icon">
              <Inbox aria-hidden="true" />
            </div>
            <div className="empty-title">
              {files.length === 0 ? 'No shared files yet' : 'No files match your search'}
            </div>
            <div style={{ fontSize: 12, marginTop: 4 }}>
              {files.length === 0
                ? 'Upload a file to make it available on the network.'
                : 'Try a different name or filter.'}
            </div>
          </div>
        )}
        {filtered.map((file) => (
          <FileRow key={file.id} file={file} onPreview={setPreview} />
        ))}
      </div>

      {files.length > 0 && (
        <div className="file-footer">
          <FileIcon size={12} aria-hidden="true" style={{ verticalAlign: -1, marginRight: 6 }} />
          {filtered.length === files.length
            ? `${files.length} files · ${formatBytes(totalSize)} total`
            : `${filtered.length} of ${files.length} files · ${formatBytes(shownSize)} shown`}
        </div>
      )}

      {preview && <PreviewModal file={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}
