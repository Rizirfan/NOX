/**
 * NØX Retro — server-rendered UI for legacy browsers (BlackBerry OS 6/7, etc).
 *
 * Deliberately constrained to what a BBOS 7.1 WebKit browser can render:
 *   - No ES6+ JS (pages render server-side; zero or minimal JS)
 *   - No flexbox / grid / CSS variables / @font-face
 *   - Table + block layout, hardcoded colors, system fonts
 */

export interface RetroContext {
  serverName: string;
  deviceId: string;
}

export const ACCENT = '#e95420';
export const BG = '#171512';
export const PANEL = '#211d1a';
export const TEXT = '#e8e4df';
export const MUTED = '#a79f97';
export const BORDER = '#3a322c';

export function escapeHtml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function withDevice(path: string, deviceId: string): string {
  if (!deviceId) return path;
  const sep = path.includes('?') ? '&' : '?';
  return `${path}${sep}deviceId=${encodeURIComponent(deviceId)}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 100 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

export function formatDate(iso: string | number): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${pad(d.getDate())} ${months[d.getMonth()]} ${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatElapsed(ms: number): string {
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function notice(kind: 'ok' | 'warn' | 'err', text: string): string {
  const color = kind === 'ok' ? '#8fbf6f' : kind === 'warn' ? '#e0a63c' : '#e0574a';
  return `<div style="border:1px solid ${color};border-left:6px solid ${color};background:${PANEL};padding:10px 12px;margin:12px 0;font-size:14px;color:${TEXT}">${text}</div>`;
}

export function navBar(active: string, deviceId: string): string {
  const items: Array<[string, string]> = [
    ['home', 'Home'],
    ['files', 'Files'],
    ['movies', 'Movies'],
    ['devices', 'Devices'],
    ['activity', 'Activity'],
    ['convert', 'Convert'],
  ];
  const cells = items
    .map(([id, label]) => {
      const href = withDevice(`/bbos/${id}`, deviceId);
      if (id === active) {
        return `<td style="background:${ACCENT};border-radius:4px;text-align:center;padding:8px 4px;font-weight:bold"><a href="${escapeHtml(href)}" style="color:#ffffff;text-decoration:none">${label}</a></td>`;
      }
      return `<td style="text-align:center;padding:8px 4px"><a href="${escapeHtml(href)}" style="color:${TEXT};text-decoration:none">${label}</a></td>`;
    })
    .join('');
  return `<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:10px 0 16px 0"><tr>${cells}</tr></table>`;
}

export function banner(serverName: string): string {
  return `<div style="background:${ACCENT};padding:12px 14px;border-radius:6px;margin-bottom:12px">
    <div style="color:#ffffff;font-size:20px;font-weight:bold;letter-spacing:1px">N&#216;X</div>
    <div style="color:#ffe0d0;font-size:13px">${escapeHtml(serverName)} &middot; Retro UI</div>
  </div>`;
}

export interface LayoutOptions {
  title: string;
  refresh?: number;
  context?: RetroContext | null;
}

export function layout(body: string, opts: LayoutOptions): string {
  const refreshTag = opts.refresh ? `<meta http-equiv="refresh" content="${opts.refresh}">` : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=440">
${refreshTag}
<title>${escapeHtml(opts.title)} &middot; N&#216;X</title>
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body { background:${BG}; color:${TEXT}; font-family:"Segoe UI",Arial,Helvetica,sans-serif; font-size:14px; padding:10px; }
  a { color:${ACCENT}; }
  h1 { font-size:16px; margin:10px 0 6px 0; }
  h2 { font-size:14px; margin:12px 0 6px 0; color:${TEXT}; }
  .wrap { max-width:460px; margin:0 auto; }
  .panel { background:${PANEL}; border:1px solid ${BORDER}; border-radius:6px; padding:10px 12px; margin-bottom:12px; }
  .muted { color:${MUTED}; font-size:12px; }
  table.list { width:100%; border-collapse:collapse; margin-top:6px; }
  table.list th { text-align:left; color:${MUTED}; font-size:11px; text-transform:uppercase; letter-spacing:1px; padding:4px 6px; border-bottom:1px solid ${BORDER}; }
  table.list td { padding:7px 6px; border-bottom:1px solid #2a241f; vertical-align:top; font-size:13px; }
  table.list tr.last td { border-bottom:none; }
  .btn { display:block; background:${ACCENT}; color:#ffffff; text-align:center; padding:11px 10px; border-radius:6px; text-decoration:none; font-weight:bold; font-size:15px; }
  .btn.small { display:inline-block; padding:5px 12px; font-size:12px; font-weight:normal; border:none; cursor:pointer; }
  .btn.ghost { background:#332b25; border:1px solid ${BORDER}; color:${TEXT}; }
  input[type=text], input[type=password], input[type=file] { width:100%; background:#14110f; color:${TEXT}; border:1px solid ${BORDER}; border-radius:6px; padding:10px; font-size:15px; margin:6px 0 12px 0; }
  .tag { display:inline-block; border:1px solid ${BORDER}; color:${MUTED}; border-radius:4px; font-size:11px; padding:2px 6px; margin-right:4px; }
  .foot { text-align:center; color:${MUTED}; font-size:11px; margin:18px 0 8px 0; }
</style>
</head>
<body>
<div class="wrap">
${body}
<div class="foot">N&#216;X &middot; Private. Local. Connected. &middot; Legacy browser edition</div>
</div>
</body>
</html>`;
}
