import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import { MOVIES_DIR } from '../config';
import { movieService } from './movieService';

const execFileAsync = promisify(execFile);

export type BbosTag = 'ok' | 'convert' | 'audio' | 'unknown';

export interface CompatResult {
  tag: BbosTag;
  label: string;
  known: boolean;
}

const cache = new Map<string, { result: CompatResult; expiresAt: number }>();
const CACHE_TTL_MS = 5 * 60 * 1000;

const BASELINE_LIKE = ['Baseline', 'Constrained Baseline', 'Main'];
const MAX_DIM = 1280;

let ffmpegPath: string | null = null;
let ffprobePath: string | null = null;

/**
 * Resolves the ffmpeg/ffprobe executable. Server processes started outside the
 * user shell (shortcuts, services) often lack PATH entries, so we also check
 * common install locations and allow override via NOX_FFMPEG / NOX_FFPROBE.
 */
function resolveBinary(name: 'ffmpeg' | 'ffprobe'): string {
  const cached = name === 'ffmpeg' ? ffmpegPath : ffprobePath;
  if (cached) return cached;

  const envVar = name === 'ffmpeg' ? process.env.NOX_FFMPEG : process.env.NOX_FFPROBE;
  if (envVar) {
    const p = envVar;
    if (name === 'ffmpeg') ffmpegPath = p;
    else ffprobePath = p;
    return p;
  }

  const exe = `${name}.exe`;
  const home = process.env.USERPROFILE || process.env.HOME || '';
  const progFiles = process.env.ProgramW6432 || 'C:\\Program Files';
  const progFiles86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';

  const candidates: string[] = [
    name,
    path.join(home, 'AppData', 'Local', 'Microsoft', 'WinGet', 'Links', exe),
    path.join(progFiles, 'ffmpeg', 'bin', exe),
    path.join(progFiles86, 'ffmpeg', 'bin', exe),
    'C:\\ffmpeg\\bin\\' + exe,
    'C:\\ProgramData\\chocolatey\\bin\\' + exe,
    path.join(home, 'scoop', 'shims', exe),
  ];

  for (const c of candidates) {
    try {
      fs.accessSync(c);
      if (name === 'ffmpeg') ffmpegPath = c;
      else ffprobePath = c;
      return c;
    } catch {
      /* keep looking */
    }
  }

  if (name === 'ffmpeg') ffmpegPath = name;
  else ffprobePath = name;
  return name; // fall back to PATH resolution (may still fail)
}

interface FfprobeStream {
  codec_type?: string;
  codec_name?: string;
  profile?: string;
  width?: number;
  height?: number;
}

interface FfprobeOutput {
  format?: { format_name?: string };
  streams?: FfprobeStream[];
}

function cacheKey(filePath: string): string {
  try {
    return `${filePath}:${Math.floor(Date.now() / CACHE_TTL_MS)}`;
  } catch {
    return filePath;
  }
}

async function probe(filePath: string): Promise<FfprobeOutput> {
  const { stdout } = await execFileAsync(
    resolveBinary('ffprobe'),
    [
      '-v', 'error',
      '-show_entries', 'format=format_name',
      '-show_entries', 'stream=codec_type,codec_name,profile,width,height',
      '-of', 'json',
      filePath,
    ],
    { maxBuffer: 1024 * 1024 }
  );
  return JSON.parse(stdout) as FfprobeOutput;
}

/**
 * Checks whether a video file is playable by the BlackBerry OS 6/7 media player
 * (WebKit browser hands video links to the native player).
 *
 * BBOS 7 supports roughly: MP4/3GP containers, H.264 Baseline up to ~720p,
 * AAC/MP3 audio. Everything else (Main/High profile, 1080p, PCM audio, MOV/AVI,
 * HEVC/VP9, WebM) should be transcoded.
 */
export async function getBbosCompatibility(filePath: string): Promise<CompatResult> {
  const key = cacheKey(filePath);
  const hit = cache.get(key);
  if (hit) return hit.result;

  const result = await detect(filePath);
  cache.set(key, { result, expiresAt: Date.now() + CACHE_TTL_MS });
  return result;
}

async function detect(filePath: string): Promise<CompatResult> {
  let info: FfprobeOutput;
  try {
    info = await probe(filePath);
  } catch (err: any) {
    const notFound = err && (err.code === 'ENOENT' || /not recognized|not found|spawn.*ENOENT/i.test(err.message || ''));
    return {
      tag: 'unknown',
      label: notFound ? 'ffmpeg not installed on server' : 'Cannot inspect file',
      known: false,
    };
  }

  const container = (info.format?.format_name || '').toLowerCase();
  const video = (info.streams || []).find((s) => s.codec_type === 'video');
  const audio = (info.streams || []).find((s) => s.codec_type === 'audio');

  if (!video) {
    return { tag: 'audio', label: audio ? 'Audio only (no video)' : 'No video stream', known: true };
  }

  const codec = (video.codec_name || '').toLowerCase();
  const profile = video.profile || '';
  const width = video.width || 0;
  const height = video.height || 0;
  const audioCodec = (audio?.codec_name || '').toLowerCase();

  const containerOk = /(mp4|3gp|mov)/.test(container);
  const codecOk = codec === 'h264' && BASELINE_LIKE.includes(profile);
  const sizeOk = width <= MAX_DIM && height <= MAX_DIM;
  const audioOk = audio ? ['aac', 'mp3', 'mp4a'].includes(audioCodec) : true;

  if (containerOk && codecOk && sizeOk && audioOk) {
    return { tag: 'ok', label: `${width}x${height} · ${profile}`, known: true };
  }

  const reasons: string[] = [];
  if (!containerOk) reasons.push('container not MP4/3GP');
  if (!codecOk) reasons.push(`${codec}/${profile || '?'} codec`);
  if (!sizeOk) reasons.push(`${width}x${height} too large (max ${MAX_DIM}p)`);
  if (!audioOk) reasons.push(`audio ${audioCodec} not supported`);

  return { tag: 'convert', label: reasons.join(' · '), known: true };
}

export interface TranscodeResult {
  name: string;
  path: string;
  size: number;
}

/**
 * Transcodes any video into a BlackBerry OS-friendly MP4 (H.264 Constrained
 * Baseline, max 480px wide, AAC audio) inside the movies library.
 */
export async function transcodeToBbos(sourcePath: string, title: string): Promise<TranscodeResult> {
  const base = movieService.sanitizeFileName(title || path.basename(sourcePath));
  const stem = base.replace(/\.(mp4|mov|mkv|avi|webm|m4v|wmv|flv|ts|ogv|3gp|mpg|mpeg)$/i, '');
  const outName = `${stem} (BBOS).mp4`;
  const outPath = path.join(MOVIES_DIR, outName);

  const args = [
    '-y',
    '-i', sourcePath,
    '-vf', 'scale=480:-2',
    '-c:v', 'libx264',
    '-profile:v', 'baseline',
    '-level', '3.0',
    '-preset', 'medium',
    '-crf', '27',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '96k',
    '-ar', '44100',
    '-ac', '2',
    '-movflags', '+faststart',
    outPath,
  ];

  try {
    await execFileAsync(resolveBinary('ffmpeg'), args, {
      maxBuffer: 4 * 1024 * 1024,
      timeout: 30 * 60 * 1000,
    });
  } catch (err: any) {
    const notFound = err && (err.code === 'ENOENT' || /not recognized|not found|spawn.*ENOENT/i.test(err.message || ''));
    throw new Error(
      notFound
        ? 'ffmpeg is not installed or not found on the server'
        : `Transcoding failed: ${err.stderr || err.message || 'unknown error'}`
    );
  }

  const stat = fs.statSync(outPath);
  return { name: outName, path: outPath, size: stat.size };
}
