import { useCallback, useEffect, useRef, useState } from 'react';
import { Clapperboard, Download, X } from 'lucide-react';
import type { MovieItem } from '../types';
import { formatBytes, movieDownloadUrl, movieStreamUrl, movieSubtitleUrl, saveMovieProgress } from '../services/api';

interface CinemaPlayerProps {
  movie: MovieItem;
  onClose: () => void;
}

const SAVE_INTERVAL = 5000;

export default function CinemaPlayer({ movie, onClose }: CinemaPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastSavedRef = useRef(0);
  const [error, setError] = useState(false);

  const persist = useCallback(
    (force = false) => {
      const video = videoRef.current;
      if (!video || Number.isNaN(video.currentTime)) return;
      const now = Date.now();
      if (!force && now - lastSavedRef.current < SAVE_INTERVAL) return;
      lastSavedRef.current = now;
      void saveMovieProgress(movie.id, Math.round(video.currentTime), Math.round(video.duration || 0)).catch(
        () => undefined
      );
    },
    [movie.id]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      persist(true);
    };
  }, [onClose, persist]);

  const onLoadedMetadata = () => {
    const video = videoRef.current;
    const pos = movie.progress?.position;
    if (!video || !pos) return;
    const duration = video.duration || 0;
    if (pos > 10 && pos < duration - 10) {
      video.currentTime = pos;
    }
  };

  return (
    <div className="cinema-backdrop" role="dialog" aria-modal="true" aria-label={`Now playing ${movie.name}`}>
      <div className="cinema-topbar">
        <div className="cinema-brand">
          <div className="cinema-logo">
            <Clapperboard size={16} aria-hidden="true" />
          </div>
          <div className="cinema-title" title={movie.name}>
            {movie.name}
          </div>
          <span className="cinema-meta">
            {formatBytes(movie.size)}
            {!movie.streamable && <span className="badge">Unsupported format</span>}
          </span>
        </div>
        <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close player">
          <X size={18} />
        </button>
      </div>

      <div className="cinema-stage">
        {error ? (
          <div className="cinema-error">
            <div className="empty">
              <div className="empty-title">Playback unavailable</div>
              <div style={{ fontSize: 12, marginTop: 4 }}>
                This format cannot be streamed in the browser. Try downloading it instead.
              </div>
            </div>
          </div>
        ) : (
          <video
            ref={videoRef}
            src={movieStreamUrl(movie.id)}
            controls
            autoPlay
            playsInline
            onLoadedMetadata={onLoadedMetadata}
            onTimeUpdate={() => persist()}
            onPause={() => persist(true)}
            onError={() => setError(true)}
            aria-label={`Now playing ${movie.name}`}
          >
            {movie.hasSubtitle && (
              <track
                kind="subtitles"
                src={movieSubtitleUrl(movie.id)}
                label="Subtitles"
                srcLang="en"
                default
              />
            )}
          </video>
        )}
      </div>

      <div className="cinema-bottombar">
        <span className="hint">Streaming from the NØX server · Esc to close · Space to play/pause</span>
        <a className="btn btn-primary" href={movieDownloadUrl(movie.id)} download={movie.name}>
          <Download size={15} aria-hidden="true" />
          Download
        </a>
      </div>
    </div>
  );
}
