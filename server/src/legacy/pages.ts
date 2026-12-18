import type { ActivityEvent, DeviceRecord, FileItem } from '../types';
import { MovieItem } from '../services/movieService';
import {
  RetroContext,
  ACCENT,
  TEXT,
  MUTED,
  banner,
  escapeHtml,
  formatBytes,
  formatDate,
  formatElapsed,
  layout,
  navBar,
  notice,
  withDevice,
} from './render';

export type RetroMovie = MovieItem & {
  progress?: { position: number; duration: number } | null;
};

export interface HomeStats {
  fileCount: number;
  movieCount: number;
  deviceCount: number;
  onlineCount: number;
  requireApproval: boolean;
  allowDeletion: boolean;
}

const EMPTY_ROW = `<tr class="last"><td colspan="3" class="muted" style="padding:14px 6px;text-align:center">Nothing here yet.</td></tr>`;

export function registerPage(
  serverName: string,
  state: {
    deviceId: string;
    name: string;
    approved: number;
    blocked: number;
    requireApproval: boolean;
  }
): string {
  const bodyParts = [banner(serverName)];

  if (state.blocked === 1) {
    bodyParts.push(
      notice(
        'err',
        'This device has been <b>blocked</b> by the administrator. Contact them to be unblocked before using N&#216;X.'
      )
    );
    return layout(bodyParts.join('\n'), { title: 'Blocked', context: null });
  }

  if (!state.deviceId) {
    bodyParts.push(`
      <div class="panel">
        <h1>Connect this device</h1>
        <p class="muted" style="line-height:1.6">This is the lightweight N&#216;X interface for older browsers. Register your device once, then open the shared files and movies over your local network.</p>
        <form method="post" action="/bbos/register" style="margin-top:12px">
          <label class="muted" for="devname">Device name</label>
          <input type="text" id="devname" name="name" value="BlackBerry 9720" maxlength="40">
          <button type="submit" class="btn">Connect to N&#216;X</button>
        </form>
        <p class="muted" style="margin-top:10px">${state.requireApproval ? 'The administrator must approve new devices from the main N&#216;X app.' : 'New devices are approved automatically on this server.'}</p>
      </div>`);
  } else if (state.approved !== 1) {
    bodyParts.push(
      notice(
        'warn',
        'Your device is <b>registered but not yet approved</b> by the administrator. Approve <b>"' +
          escapeHtml(state.name) +
          '"</b> from the <b>Devices</b> page of the main N&#216;X app, then reload this page.'
      )
    );
    bodyParts.push(`
      <div class="panel">
        <h2>Device status</h2>
        <p><span class="tag">${escapeHtml(state.name)}</span><span class="tag">Pending approval</span></p>
        <p style="margin-top:10px"><a class="btn ghost" href="/bbos/home" style="display:inline-block;padding:8px 16px">Check again</a></p>
        <p style="margin-top:12px" class="muted">You can also re-register with a new name:
        <form method="post" action="/bbos/register" style="margin-top:8px">
          <input type="text" name="name" value="${escapeHtml(state.name)}" maxlength="40">
          <button type="submit" class="btn ghost" style="font-size:13px;padding:8px">Update device name</button>
        </form></p>
      </div>`);
  } else {
    bodyParts.push(
      notice('ok', 'Your device <b>' + escapeHtml(state.name) + '</b> is connected and approved. <a href="/bbos/home">Enter N&#216;X</a>.')
    );
  }

  return layout(bodyParts.join('\n'), { title: 'Connect', context: null });
}

export function homePage(ctx: RetroContext, stats: HomeStats): string {
  const rows = [
    ['Shared files', String(stats.fileCount), '/bbos/files'],
    ['Movies', String(stats.movieCount), '/bbos/movies'],
    ['Devices on network', `${stats.onlineCount} online / ${stats.deviceCount} total`, '/bbos/devices'],
    ['Activity log', 'View recent events', '/bbos/activity'],
  ];
  const cards = rows
    .map(
      ([label, value, href]) => `
      <div class="panel">
        <a href="${withDevice(href, ctx.deviceId)}" style="text-decoration:none">
          <div class="muted" style="font-size:12px;text-transform:uppercase;letter-spacing:1px">${label}</div>
          <div style="font-size:18px;font-weight:bold;margin-top:4px;color:${TEXT}">${value}</div>
        </a>
      </div>`
    )
    .join('\n');

  return layout(
    `
${banner(ctx.serverName)}
${navBar('home', ctx.deviceId)}
${cards}
<div class="panel">
  <h2>Server</h2>
  <p style="margin:6px 0"><span class="tag">${escapeHtml(ctx.serverName)}</span></p>
  <p class="muted" style="margin-top:6px">${stats.requireApproval ? 'Device approval: required' : 'Device approval: automatic'}</p>
  <p class="muted">${stats.allowDeletion ? 'Deletion: allowed for approved devices' : 'Deletion: disabled'}</p>
</div>
`,
    { title: 'Home', context: ctx }
  );
}

export function filesPage(
  ctx: RetroContext,
  files: FileItem[],
  bbos?: Record<string, string>,
  playable?: Record<string, boolean>,
  opts?: { canUpload?: boolean; deviceId?: string }
): string {
  const uploadBlock = opts?.canUpload
    ? `
<div class="panel">
  <h2>Upload a file</h2>
  <p class="muted" style="margin-bottom:8px">Send a file from this device to the shared folder.</p>
  <form method="post" action="/bbos/upload" enctype="multipart/form-data">
    <input type="file" name="files">
    <button type="submit" class="btn" style="margin-top:8px">Upload</button>
  </form>
  <p class="muted" style="margin-top:8px;font-size:12px">Large uploads may take a while on older devices. Stay on this page until it finishes.</p>
</div>`
    : `
<div class="panel">
  <h2>Upload a file</h2>
  <p class="muted">Uploads are available after this device is approved by the administrator.</p>
</div>`;

  const head = `
${banner(ctx.serverName)}
${navBar('files', ctx.deviceId)}
<h1>Shared files</h1>
<p class="muted">${files.length} file${files.length === 1 ? '' : 's'} in the shared folder</p>
${uploadBlock}
<div class="panel">
<table class="list">
<tr><th>Name</th><th style="width:70px">Size</th><th style="width:120px">Action</th></tr>
${files.length === 0 ? EMPTY_ROW : ''}
${files
  .map((f, i) => {
    const save = withDevice(`/api/files/${encodeURIComponent(f.id)}/download`, ctx.deviceId);
    const last = i === files.length - 1 ? ' class="last"' : '';
    const tag = bbos?.[f.id] || '';
    let action: string;
    if (playable?.[f.id]) {
      const view = withDevice(`/api/files/${encodeURIComponent(f.id)}/stream.mp4`, ctx.deviceId);
      action = `<a href="${escapeHtml(save)}">Save</a> &middot; <a href="${escapeHtml(view)}">Play</a>`;
    } else if (playable?.[f.id] === false) {
      action = `<a href="${escapeHtml(save)}">Save</a> &middot; <span class="muted">Not playable on BBOS</span>`;
    } else {
      const view = withDevice(`/api/files/${encodeURIComponent(f.id)}/preview`, ctx.deviceId);
      action = `<a href="${escapeHtml(save)}">Save</a> &middot; <a href="${escapeHtml(view)}">View</a>`;
    }
    return `<tr${last}>
      <td>${escapeHtml(f.name)}<div class="muted">${escapeHtml(f.category)} &middot; ${formatDate(f.modifiedAt)}</div>${tag}</td>
      <td>${formatBytes(f.size)}</td>
      <td>${action}</td>
    </tr>`;
  })
  .join('\n')}
</table>
</div>
`;
  return layout(head, { title: 'Files', context: ctx });
}

function progressHtml(p: { position: number; duration: number } | null | undefined): string {
  if (!p || !p.duration || p.duration <= 0) return '<span class="muted">Not started</span>';
  const pct = Math.max(0, Math.min(100, Math.floor((p.position / p.duration) * 100)));
  const mins = Math.floor(p.position / 60);
  return `<span class="muted">${pct}% watched (${mins}m)</span>`;
}

export function moviesPage(ctx: RetroContext, movies: RetroMovie[], bbos?: Record<string, string>): string {
  const head = `
${banner(ctx.serverName)}
${navBar('movies', ctx.deviceId)}
<h1>Movies</h1>
<p class="muted">${movies.length} title${movies.length === 1 ? '' : 's'} &middot; resume position is remembered per device</p>
<div class="panel">
<table class="list">
<tr><th>Title</th><th style="width:70px">Size</th><th style="width:130px">Action</th></tr>
${movies.length === 0 ? EMPTY_ROW : ''}
${movies
  .map((m, i) => {
    const stream = withDevice(`/api/movies/${encodeURIComponent(m.id)}/stream.mp4`, ctx.deviceId);
    const save = withDevice(`/api/movies/${encodeURIComponent(m.id)}/download`, ctx.deviceId);
    const sub = m.hasSubtitle ? ' <span class="tag">sub</span>' : '';
    const tag = bbos?.[m.id] || '';
    const last = i === movies.length - 1 ? ' class="last"' : '';
    const action = m.streamable
      ? `<a href="${escapeHtml(stream)}" style="color:#ffffff;background:${ACCENT};padding:5px 12px;border-radius:4px;text-decoration:none;font-weight:bold">Play</a>`
      : '<span class="muted">Not streamable</span>';
    return `<tr${last}>
      <td>${escapeHtml(m.name)}${sub}<div class="muted">${formatDate(m.modifiedAt)} &middot; ${progressHtml(m.progress)}</div>${tag}</td>
      <td>${formatBytes(m.size)}</td>
      <td>${action}<div style="margin-top:4px"><a href="${escapeHtml(save)}">Save</a></div></td>
    </tr>`;
  })
  .join('\n')}
</table>
</div>
<p class="muted">Play opens the file in your device&rsquo;s media player. Movies stream over your local network with resume support.</p>
`;
  return layout(head, { title: 'Movies', context: ctx });
}

function statusDot(online: boolean): string {
  return online
    ? `<span style="color:#8fbf6f;font-weight:bold">&#9679;</span> Online`
    : `<span style="color:${MUTED}">&#9675;</span> Offline`;
}

export function devicesPage(ctx: RetroContext, devices: DeviceRecord[]): string {
  const head = `
${banner(ctx.serverName)}
${navBar('devices', ctx.deviceId)}
<h1>Devices</h1>
<p class="muted">Devices that have connected to this server (refreshes automatically)</p>
<div class="panel">
<table class="list">
<tr><th>Device</th><th style="width:120px">Status</th></tr>
${devices.length === 0 ? EMPTY_ROW : ''}
${devices
  .map((d, i) => {
    const last = i === devices.length - 1 ? ' class="last"' : '';
    const online = !!d.socketId;
    const approval =
      d.approved === 1
        ? '<span style="color:#8fbf6f">approved</span>'
        : d.approved === -1
          ? '<span style="color:#e0574a">rejected</span>'
          : '<span style="color:#e0a63c">pending</span>';
    const self = d.deviceId === ctx.deviceId ? ' <span class="tag">this device</span>' : '';
    return `<tr${last}>
      <td>${escapeHtml(d.name)}${self}<div class="muted">${escapeHtml(d.type)} &middot; ${escapeHtml(d.ip || '—')} &middot; ${approval}</div><div class="muted">Last seen ${formatElapsed(Date.now() - d.lastSeen)}</div></td>
      <td>${statusDot(online)}</td>
    </tr>`;
  })
  .join('\n')}
</table>
</div>
`;
  return layout(head, { title: 'Devices', context: ctx, refresh: 30 });
}

export interface ConvertRow {
  id: string;
  name: string;
  size: number;
  compat: string;
}

export function convertPage(serverName: string, shared: ConvertRow[], movies: ConvertRow[]): string {
  const table = (rows: ConvertRow[], field: 'sourceFileId' | 'sourceMovieId') => `
<div class="panel">
<table class="list">
<tr><th>File</th><th style="width:70px">Size</th><th style="width:90px">Compatibility</th><th style="width:90px">Action</th></tr>
${rows.length === 0 ? `<tr class="last"><td colspan="4" class="muted" style="padding:14px 6px;text-align:center">Nothing here yet.</td></tr>` : ''}
${rows
  .map(
    (r, i) => `<tr${i === rows.length - 1 ? ' class="last"' : ''}>
      <td>${escapeHtml(r.name)}</td>
      <td>${formatBytes(r.size)}</td>
      <td style="font-size:12px">${r.compat}</td>
      <td><form method="post" action="/bbos/convert" style="margin:0">
        <input type="hidden" name="${field}" value="${escapeHtml(r.id)}">
        <button type="submit" class="btn small ${r.compat.includes('BBOS-ready') ? 'ghost' : ''}">${r.compat.includes('BBOS-ready') ? 'Re-convert' : 'Convert'}</button>
      </form></td>
    </tr>`
  )
  .join('\n')}
</table>
</div>`;

  return layout(
    `
${banner(serverName)}
${navBar('convert', '')}
<h1>Convert for BlackBerry</h1>
<p class="muted">The BlackBerry 9720 player can only handle MP4 (H.264 Baseline up to 720p, AAC audio). Files below that are not compatible get transcoded into a small &ldquo;(BBOS)&rdquo; copy in the Movies library. Requires the root administrator password.</p>
${table(shared, 'sourceFileId')}
<h2>Movie library</h2>
${table(movies, 'sourceMovieId')}
<p class="muted">Conversion happens on the server and can take a minute or two for longer videos. The converted copy appears in the Movies page automatically.</p>
`,
    { title: 'Convert', context: null }
  );
}

export function loginPage(serverName: string, error: boolean): string {
  const head = `
${banner(serverName)}
<div class="panel">
  <h1>Administrator sign in</h1>
  <p class="muted" style="margin-bottom:10px">The converter is restricted to the root administrator account.</p>
  ${error ? notice('err', 'Invalid username or password.') : ''}
  <form method="post" action="/bbos/login">
    <label class="muted" for="username">Username</label>
    <input type="text" id="username" name="username">
    <label class="muted" for="password">Password</label>
    <input type="password" id="password" name="password">
    <button type="submit" class="btn">Sign in</button>
  </form>
  <p class="muted" style="margin-top:10px">Sign in with the same credentials you use on the main N&#216;X app.</p>
</div>
`;
  return layout(head, { title: 'Admin sign in', context: null });
}

export function activityPage(ctx: RetroContext, events: ActivityEvent[]): string {
  const head = `
${banner(ctx.serverName)}
${navBar('activity', ctx.deviceId)}
<h1>Activity</h1>
<p class="muted">Recent uploads, downloads, transfers and device events (refreshes automatically)</p>
<div class="panel">
<table class="list">
<tr><th>Time</th><th>Event</th></tr>
${events.length === 0 ? EMPTY_ROW : ''}
${events
  .map((e, i) => {
    const last = i === events.length - 1 ? ' class="last"' : '';
    return `<tr${last}><td class="muted" style="white-space:nowrap">${formatDate(e.at)}</td><td>${escapeHtml(e.message)}</td></tr>`;
  })
  .join('\n')}
</table>
</div>
`;
  return layout(head, { title: 'Activity', context: ctx, refresh: 30 });
}
