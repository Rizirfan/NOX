import { useMemo, useState } from 'react';
import { Clapperboard, Film, Play, Plus, Search, MonitorPlay } from 'lucide-react';
import type { MovieItem } from '../types';
import { useStore } from '../store';
import { formatBytes } from '../services/api';

function playIcon(movie: MovieItem) {
  const progress = movie.progress;
  const started = progress && progress.position > 0 && progress.duration > 0;
  const finished = started && progress.position >= progress.duration - 10;
  return { label: started && !finished ? 'Resume' : 'Play', started: !!started && !finished };
}

export default function Movies() {
  const { movies, setCurrentMovie, role, setView } = useStore();
  const [query, setQuery] = useState('');

  const continueWatching = useMemo(
    () =>
      movies
        .filter((m) => {
          const p = m.progress;
          return p && p.position > 0 && p.duration > 0 && p.position < p.duration - 10;
        })
        .sort((a, b) => (b.modifiedAt < a.modifiedAt ? -1 : 1)),
    [movies]
  );

  const allMovies = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q ? movies.filter((m) => m.name.toLowerCase().includes(q)) : movies;
    return [...filtered].sort((a, b) => a.name.localeCompare(b.name));
  }, [movies, query]);

  const streamableCount = movies.filter((m) => m.streamable).length;

  const renderRow = (movie: MovieItem, showProgress: boolean) => {
    const { started } = playIcon(movie);
    const pct = showProgress && movie.progress && movie.progress.duration > 0
      ? Math.min(100, (movie.progress.position / movie.progress.duration) * 100)
      : 0;
    return (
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
          {showProgress && pct > 0 && (
            <div className="progress" style={{ marginTop: 8 }}>
              <div className="progress-fill" style={{ width: `${pct}%` }} />
            </div>
          )}
        </div>
        <div className="file-actions">
          <button
            className="btn btn-primary btn-sm"
            onClick={() => setCurrentMovie(movie)}
            aria-label={`${started ? 'Resume' : 'Play'} ${movie.name}`}
          >
            <Play size={14} aria-hidden="true" />
            <span className="label">{started ? 'Resume' : 'Play'}</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div>
      <div className="page-intro">
        <h2>NØX Cinema</h2>
        <p>
          Movie library streamed from this server · {movies.length} movie{movies.length === 1 ? '' : 's'} ·{' '}
          {streamableCount} playable
        </p>
      </div>

      {role === 'ROOT' && (
        <div className="panel" style={{ marginBottom: 12 }}>
          <div className="panel-header">
            <div className="panel-title">
              <Clapperboard aria-hidden="true" />
              Library management
            </div>
            <div className="panel-actions">
              <button className="btn btn-primary btn-sm" onClick={() => setView('moviesAdmin')}>
                <Plus size={14} aria-hidden="true" />
                <span className="label">Add Movies</span>
              </button>
            </div>
          </div>
          <div className="panel-body">
            <div className="hint">
              Add movies through the web UI or copy files directly into the server's movie folder — they are
              picked up automatically.
            </div>
          </div>
        </div>
      )}

      {continueWatching.length > 0 && (
        <div className="panel" style={{ marginBottom: 12 }}>
          <div className="panel-header">
            <div className="panel-title">
              <MonitorPlay aria-hidden="true" />
              Continue watching
            </div>
            <span className="badge">{continueWatching.length}</span>
          </div>
          <div className="file-list">
            {continueWatching.map((movie) => renderRow(movie, true))}
          </div>
        </div>
      )}

      <div className="panel">
        <div className="panel-header">
          <div className="panel-title">
            <Clapperboard aria-hidden="true" />
            Movie library
          </div>
          <span className="badge">{allMovies.length}</span>
        </div>
        <div className="toolbar">
          <div className="search-box">
            <Search aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search movies…"
              aria-label="Search movies by name"
            />
          </div>
        </div>
        <div className="file-list">
          {allMovies.length === 0 && (
            <div className="empty">
              <div className="empty-icon">
                <Film aria-hidden="true" />
              </div>
              <div className="empty-title">
                {movies.length === 0 ? 'No movies in the library yet' : 'No movies match your search'}
              </div>
              <div style={{ fontSize: 12, marginTop: 4 }}>
                {movies.length === 0
                  ? 'Add movies from the Add Movies page, or copy files into the server movie folder.'
                  : 'Try a different name.'}
              </div>
            </div>
          )}
          {allMovies.map((movie) => renderRow(movie, false))}
        </div>
      </div>
    </div>
  );
}
