# NØX — Private. Local. Connected.

NØX is a **LAN-only** file sharing app. No cloud, no accounts, no internet dependency. One device runs the server and shares a folder; every device on the same local network can upload, download, preview, and send files to each other through a clean, dark web UI.

```
React + TypeScript + Vite (client)  ·  Node.js + Express + Socket.IO (server)
```

## Features

- **File sharing** — upload, download, preview, and delete files in the shared folder
- **Device discovery** — live list of connected devices with names, OS, and addresses
- **Peer-to-peer transfers** — send a file to another connected device over Socket.IO
  with approval prompts (auto-accept optional)
- **Activity log** — full history of uploads, downloads, transfers, and events
- **NØX Cinema** — a Movies library with a full-screen in-app player: stream video in
  the browser with per-device resume and `.srt` subtitle support
- **Optional PIN lock** — gate the whole UI behind a PIN shared with your devices
- **Same-LAN only** — binds to `0.0.0.0`, reachable only from your local network
- **Dark Ubuntu/GNOME look** — warm charcoal UI with the `#E95420` accent
- **Responsive** — sidebar collapses to a bottom nav on phones

## Quick start

Requires **Node.js 18+** (built and tested on Node 22).

```bash
npm install
npm run dev
```

- **Server** starts at `http://0.0.0.0:3001`
- **Client** (Vite) starts at `http://localhost:5173`, hot reload enabled
- Open the app on any LAN device at **`http://<server-ip>:3001`**

> The server also serves the production client build automatically when one exists
> (`client/dist`), so the single URL `http://<server-ip>:3001` always works.

### Production mode

```bash
npm run build      # builds client + server into server/dist
npm start          # serves UI + API from one process on port 3000
```

### Checks

```bash
npm run typecheck  # TypeScript checks for client + server
```

## Termux (Android mobile server)

NØX can run on Android using [Termux](https://termux.dev).

```bash
pkg update
pkg install nodejs-lts git python make clang
git clone https://github.com/Rizirfan/NOX.git
cd NOX
npm install
npm run build
npm start
```

Or use the helper script:

```bash
bash scripts/start-termux.sh
```

Then open `http://<phone-ip>:3001` from any device on the same Wi-Fi/LAN.

Notes:
- Default port is `3001` (set `PORT=xxxx` to change).
- Keep Termux running in the foreground, or use a Termux wake-lock/session manager for long uptime.
- The server binds to `0.0.0.0` so other LAN devices can connect.

## Layout

```
NOX/
├─ client/                 React + TypeScript + Vite app
│  ├─ src/
│  │  ├─ App.tsx           Shell: PIN gate, routing, sidebar state
│  │  ├─ store.tsx         Central state, socket listeners, transfer buffering
│  │  ├─ index.css         Design system (colors, layout, components)
│  │  ├─ services/         api.ts (fetch + XHR uploads), socket.ts
│  │  ├─ components/       Sidebar, Header, TransferModal, panels, lists
│  │  └─ pages/            Dashboard, Files, Devices, Transfers, Activity, Settings
│  └─ vite.config.ts       Dev proxy /api → :3000
├─ server/                 Express + Socket.IO backend
│  ├─ src/
│  │  ├─ index.ts          Entry, startup banner, graceful EADDRINUSE handling
│  │  ├─ config.ts         HOST / PORT / MAX_FILE_SIZE / dirs (env-driven)
│  │  ├─ middleware/       requireAuth, rate limit, PIN token sign/verify
│  │  ├─ services/         file, device, activity, settings, transfer, network
│  │  ├─ routes/           info, auth, settings, files, devices, activity, transfers
│  │  └─ socket/           socketServer.ts — device sessions + transfer events
│  ├─ data/                settings.json, activity.json (runtime, gitignored)
│  └─ dist/                Compiled server
├─ shared/                 The shared folder served to every device
├─ .env.example            Copy to .env to override defaults
└─ package.json            Workspace root (npm workspaces)
```

## Configuration

Copy `.env.example` to `.env` in the project root to override defaults:

| Variable         | Default            | Meaning                                             |
| ---------------- | ------------------ | --------------------------------------------------- |
| `PORT`           | `3001`             | Port the server listens on                          |
| `HOST`           | `0.0.0.0`          | Bind address (keep `0.0.0.0` for LAN access)        |
| `MAX_FILE_SIZE`  | `2147483648`       | Max upload size in bytes (default 2 GB)             |
| `SHARED_DIR`     | `./shared`         | Shared folder path (absolute or relative to root)   |

You can also change server name, port, max file size, shared folder path, auto-approve,
allow-delete, and the PIN from **Settings** in the UI — changes persist to
`server/data/settings.json`.

## Using NØX

1. Run `npm run dev` (or `npm start` for production) on the host machine.
2. Open **`http://<host-ip>:3000`** on any device on the same network.
   - Windows: find the IP with `ipconfig` (look for your WiFi/Ethernet IPv4).
   - Linux/macOS: `hostname -I`.
3. Upload files from the **Files** page, or drag & drop on the Dashboard.
4. Downloads and previews open in the browser — the file name is preserved.
5. Other connected devices appear on **Devices**; use **Send file** to push a file to
   them directly (they get an approval prompt unless auto-accept is enabled).

### Transfer flow (device → device)

1. Sender picks a file and the target device → `transfer:request`.
2. Receiver sees a modal → **Accept** (or auto-accepted if `requireApproval` is off).
3. Server streams the file to the receiver in chunks (`transfer:data`).
4. Receiver buffers the chunks and auto-downloads the file on `transfer:complete`.

Transfers are logged to the Activity page and recorded in `server/data/activity.json`.

### Movies (NØX Cinema)

1. Add movies either by **uploading** on the **Add Movies** page (root only), or by
   **copying video files directly** into `nox-data/movies/` — they appear in the library automatically.
2. Open **Movies** in the sidebar, pick a title, and press **Play** to open the full-screen Cinema player.
3. Resume position is remembered **per device** — reopen any movie to continue where you left off.
4. Place a `.srt` or `.vtt` file with the same name next to the video (`Movie.mp4` + `Movie.srt`) to enable subtitles.

> Only browser-playable formats are streamed (MP4, WebM, OGV, M4V, MOV). Other video files
> are listed but marked **"Unsupported in browser"** — they can still be downloaded.

## Security

- **Local network only** — no public/cloud service, no reverse proxy needed.
- **Optional PIN** — once set, every page requires the PIN; login issues a short-lived
  signed token (HMAC) used for downloads and API calls. PIN is rate-limited
  (10 attempts/min) and compared with `crypto.timingSafeEqual`.
- **Path traversal protection** — all file operations are confined to the shared folder;
  `../`, `..\`, absolute, and weird encodings are rejected.
- **Filename sanitization** — illegal/control characters are stripped on upload.
- **No secrets committed** — the shared folder is gitignored.

## LAN access & firewall

To be reachable from other devices, allow inbound TCP on port 3000.

**Windows (firewall rule added during setup — verify if you moved machines):**

```powershell
New-NetFirewallRule -DisplayName "NØX (TCP 3000)" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private,Public
```

**Ubuntu (ufw):**

```bash
sudo ufw allow 3000/tcp
```

**Still unreachable?** Check that the phone/device is on the **same network** and that
the router isn't doing **AP/client isolation** (a common setting on guest or
"AirFiber"-style networks that blocks device-to-device traffic). The app intentionally
binds `0.0.0.0`, so this is never a bind problem — it's firewall or isolation.

## Troubleshooting

### `EADDRINUSE` / "Unable to start server"
Something is already on port 3000 (often VS Code's **Live Preview** extension, which
occupies `127.0.0.1:3000`; or a second `npm run dev` instance). Find and stop it:

```powershell
netstat -ano | findstr :3000     # note the PID
taskkill /PID <pid> /F
```

Or run NØX on another port: set `PORT=3100` in `.env`.

> Live Preview on `127.0.0.1:3000` does **not** block NØX on `0.0.0.0:3000`, so the
> LAN URL keeps working — but `localhost:3000` in a browser will show Live Preview's
> page instead of NØX. Use the LAN IP, or close the Live Preview panel.

### `npm run dev` shows two server logs / port conflicts
Only run one `npm run dev` at a time. `tsx watch` restarts the server on file edits —
it's normal to see the banner again after a save.

### The browser shows an old build
Rebuild the client: `npm run build -w client`. The server serves `client/dist` when it
exists.

### Client loads but API calls fail in dev
The Vite dev server proxies `/api` → `localhost:3000`. If that port is taken by Live
Preview, the API returns "File not found" pages. Close Live Preview or use `npm start`.

## API reference

Base URL: `http://<host>:3000/api` · JSON in/out · `Authorization: Bearer <pin-token>` for protected routes.

| Method & Path            | Auth | Description                              |
| ------------------------ | ---- | ---------------------------------------- |
| `GET  /info`             | —    | Server name, port, URL, PIN state, addresses |
| `POST /auth/pin`         | —    | Submit PIN → signed token (rate limited) |
| `GET  /settings`         | —    | Public settings (no PIN)                 |
| `PUT  /settings`         | ✓    | Update settings (incl. enable/disable PIN) |
| `GET  /files`            | ✓    | List files in the shared folder          |
| `POST /files`            | ✓    | Upload (`multipart/form-data`, `file`)   |
| `GET  /files/download?id`| ✓    | Download a file (Content-Disposition)    |
| `GET  /files/preview?id` | ✓    | Inline preview (images/PDF/video/audio/text) |
| `DELETE /files?id`       | ✓    | Delete a file (if `allowDeletion`)       |
| `GET  /devices`          | ✓    | Connected devices                        |
| `GET  /activity`         | ✓    | Activity log                             |
| `GET  /transfers`        | —    | Server transfer stats                    |
| `GET  /movies`           | ✓    | List movies (+ per-device resume progress) |
| `POST /movies/upload`    | ✓    | Upload movie(s) (root only)              |
| `DELETE /movies/:id`     | ✓    | Delete a movie (root only)               |
| `GET  /movies/:id/stream`| ✓    | Range-capable video stream (206)         |
| `GET  /movies/:id/subtitle` | ✓ | Subtitle track (`.srt` converted to WebVTT) |
| `GET /movies/:id/progress` | ✓  | Read per-device resume position          |
| `PUT /movies/:id/progress` | ✓  | Save per-device resume position          |

### Socket.IO events

- `device:register` → server `device:list` — device announces itself and gets the device list
- `transfer:request` → `transfer:request` (target) — offer a file to a device
- `transfer:accept` / `transfer:decline` — target responds
- `transfer:data` → `transfer:data` (target) — binary chunks
- `transfer:complete` / `transfer:error` — final state to both ends

## License

Private project. All rights reserved.
