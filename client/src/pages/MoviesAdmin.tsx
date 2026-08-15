import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Clapperboard, FolderOpen, Plus, RefreshCw, Trash2, Upload, Film } from 'lucide-react';
import { useStore } from '../store';
import { deleteMovie, formatBytes, uploadMovie } from '../services/api';

interface UploadTask {
  id: string;
  name: string;
  progress: number;
  status: 'uploading' | 'done' | 'error';
  error?: string;
}

let uploadIdCounter = 0;

export default function MoviesAdmin() {
  const { movies, refreshMovies, role, settings, toast } = useStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploads, setUploads] = useState<UploadTask[]>([]);

  if (role !== 'ROOT') {
    return (
      <div className="empty">
        <div className="empty-title">Administrator access required</div>
        <div style={{ fontSize: 12, marginTop: 4 }}>
          Only the root administrator can add or remove movies.
        </div>
      </div>
    );
  }

  const uploadOne = (file: File) => {
    const id = `mu-${Date.now()}-${uploadIdCounter++}`;
    setUploads((prev) => [...prev, { id, name: file.name, progress: 0, status: 'uploading' }]);
    void uploadMovie(
      file,
      (percent) => {
        setUploads((prev) => prev.map((u) => (u.id === id ? { ...u, progress: percent } : u)));
      }
    ).then((result) => {
      setUploads((prev) =>
        prev.map((u) =>
          u.id === id ? { ...u, status: result.ok ? 'done' : 'error', error: result.error, progress: result.ok ? 100 : u.progress } : u
        )
      );
      if (result.ok) {
        toast(`Added movie ${file.name}`, 'success');
        void refreshMovies();
      } else {
        toast(result.error || 'Movie upload failed', 'error');
      }
    });
  };

  const onFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const files = Array.from(list);
    if (files.length > 20) {
      toast('Maximum 20 movies per upload', 'error');
      return;
    }
    for (const file of files) uploadOne(file);
  };

  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    onFiles(e.target.files);
    e.target.value = '';
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    onFiles(e.dataTransfer.files);
  };

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Delete "${name}" from the movie library?`)) return;
    try {
      await deleteMovie(id);
      toast(`Removed ${name}`, 'success');
      void refreshMovies();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const maxLabel = settings ? `Up to ${formatBytes(settings.maxFileSize)} per file.` : '';

  return (
    <div>
      <div className="page-intro">
        <h2>Add Movies</h2>
        <p>Upload movies to the server library or copy them directly into the movie folder.</p>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div className="panel-title">
            <Upload aria-hidden="true" />
            Upload movies
          </div>
        </div>
        <div className="panel-body">
          <div
            className={`dropzone ${dragging ? 'dragging' : ''}`}
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            role="button"
            tabIndex={0}
            aria-label="Upload movies. Drop files here or choose files."
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
          >
            <input ref={inputRef} type="file" multiple accept="video/*,.mkv,.avi" onChange={onChange} />
            <div className="dropzone-icon">
              <Clapperboard aria-hidden="true" />
            </div>
            <div className="dropzone-main">Drop movie files here</div>
            <div className="dropzone-or">or</div>
            <div className="dropzone-actions">
              <span className="file-input-label">
                <Plus size={15} aria-hidden="true" />
                Choose movies
              </span>
            </div>
            {maxLabel && <div className="dropzone-or">{maxLabel}</div>}
          </div>

          {uploads.length > 0 && (
            <div className="file-list" style={{ marginTop: 12 }}>
              {uploads.map((u) => (
                <div className="file-row" key={u.id}>
                  <div className={`file-icon ${u.status === 'done' ? 'video' : u.status === 'error' ? 'other' : ''}`}>
                    <Film />
                  </div>
                  <div className="file-main">
                    <div className="file-name" title={u.name}>
                      {u.name}
                    </div>
                    <div className="file-meta">
                      {u.status === 'done' && 'Added to library'}
                      {u.status === 'error' && (u.error || 'Upload failed')}
                    </div>
                    {u.status === 'uploading' && (
                      <div className="progress" style={{ marginTop: 8 }}>
                        <div className="progress-fill" style={{ width: `${u.progress}%` }} />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="panel" style={{ marginTop: 12 }}>
        <div className="panel-header">
          <div className="panel-title">
            <FolderOpen aria-hidden="true" />
            Direct copy folder
          </div>
          <span className="badge badge-accent">
            <RefreshCw size={11} aria-hidden="true" />
            Auto-detected
          </span>
        </div>
        <div className="panel-body">
          <div className="hint">Copy movie files into this folder on the host machine:</div>
          <div className="connect-address" style={{ marginTop: 10 }}>nox-data/movies</div>
          <div className="hint" style={{ marginTop: 10 }}>
            Files placed there (and matching <code>.srt</code> subtitle files) appear in the Cinema library
            automatically. Removing them from disk removes them from the library.
          </div>
        </div>
      </div>

      <div className="panel" style={{ marginTop: 12 }}>
        <div className="panel-header">
          <div className="panel-title">
            <Clapperboard aria-hidden="true" />
            Movie library
          </div>
          <span className="badge">{movies.length}</span>
        </div>
        <div className="file-list">
          {movies.length === 0 && (
            <div className="empty">
              <div className="empty-icon">
                <Clapperboard aria-hidden="true" />
              </div>
              <div className="empty-title">No movies in the library yet</div>
            </div>
          )}
          {movies.map((movie) => (
            <div className="file-row" key={movie.id}>
              <div className={`file-icon ${movie.streamable ? 'video' : 'other'}`} aria-hidden="true">
                <Film />
              </div>
              <div className="file-main">
                <div className="file-name" title={movie.name}>
                  {movie.name}
                </div>
                <div className="file-meta">
                  {formatBytes(movie.size)}
                  {!movie.streamable && (
                    <span className="badge" style={{ marginLeft: 8 }}>
                      Unsupported in browser
                    </span>
                  )}
                  {movie.hasSubtitle && <span className="badge" style={{ marginLeft: 8 }}>Subtitles</span>}
                </div>
              </div>
              <div className="file-actions">
                <button className="btn btn-danger btn-sm" onClick={() => void handleDelete(movie.id, movie.name)}>
                  <Trash2 size={14} aria-hidden="true" />
                  <span className="label">Delete</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
