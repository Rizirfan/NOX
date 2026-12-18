import path from 'path';
import fs from 'fs';
import http from 'http';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

import { HOST, CLIENT_DIST_DIR } from './config';
import { settingsService } from './services/settingsService';
import { fileService } from './services/fileService';
import { getLanIp } from './services/networkService';
import { requireApprovedDevice } from './middleware/auth';
import { initSocket } from './socket/socketServer';
import { initDatabase } from './db';

import infoRouter from './routes/info';
import devicesRouter from './routes/devices';
import activityRouter from './routes/activity';
import transfersRouter from './routes/transfers';
import settingsRouter from './routes/settings';
import authRouter from './routes/auth';
import rootRouter from './routes/root';
import clientRouter from './routes/client';
import bbosRouter from './routes/bbos';
import { filesRouter } from './routes/files';
import { moviesRouter } from './routes/movies';

dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

const app = express();
const server = http.createServer(app);
const io = initSocket(server);

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

import { getNetworkAddresses } from './services/networkService';

// Health and Network Status Endpoints (public)
app.use('/api/health/network', (_req, res) => {
  res.json({
    online: getLanIp() !== null,
    addresses: getNetworkAddresses(),
  });
});

app.use('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'nox',
    role: 'root-server',
    version: '1.0.0',
    uptime: Math.floor(process.uptime()),
    database: 'connected',
  });
});

// Setup API routes
app.use('/api/info', infoRouter);
app.use('/api/auth', authRouter);
app.use('/api/settings', settingsRouter);

// Root administration routes
app.use('/api/root', rootRouter);

// Client restricted routes
app.use('/api/client', clientRouter);

// Movies / Cinema routes (per-route auth: watch = approved device, manage = ROOT)
app.use('/api/movies', moviesRouter(io));

// Legacy compatible endpoints mapped to use approved device protection
app.use('/api/files', requireApprovedDevice, filesRouter(io));
app.use('/api/devices', requireApprovedDevice, devicesRouter);
app.use('/api/activity', requireApprovedDevice, activityRouter);
app.use('/api/transfers', requireApprovedDevice, transfersRouter);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// NØX Retro — server-rendered UI for legacy browsers (BlackBerry OS 6/7, etc.)
app.use('/bbos', bbosRouter);

// Auto-send BlackBerry OS 6/7 browsers to the lightweight UI.
function isBbosBrowser(userAgent: string): boolean {
  const s = (userAgent || '').toLowerCase();
  if (!/blackberry/.test(s)) return false;
  if (/bb10|playbook|blackberry10/.test(s)) return false;
  const m = s.match(/version\/(\d+)\./);
  const v = m ? parseInt(m[1], 10) : 0;
  return (v >= 1 && v <= 7) || /profile\/midp/.test(s);
}

app.use((req, res, next) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/bbos')) {
    next();
    return;
  }
  if (isBbosBrowser(req.headers['user-agent'] || '')) {
    res.redirect(302, '/bbos');
    return;
  }
  next();
});

if (fs.existsSync(CLIENT_DIST_DIR)) {
  app.use(express.static(CLIENT_DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(path.join(CLIENT_DIST_DIR, 'index.html'));
  });
}

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[NØX error]', err.message);
  if (!res.headersSent) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') {
    const port = settingsService.get().port;
    console.error('');
    console.error('⚠  Port ' + port + ' is already in use.');
    console.error('   Another process is running on 0.0.0.0:' + port + '.');
    console.error('');
    process.exit(1);
  }
  console.error('[NØX error]', err.message);
  process.exit(1);
});

// Initialize DB and Settings Service before listening
async function bootstrap() {
  await initDatabase();
  await settingsService.initialize();

  const PORT = settingsService.get().port;
  fileService.getStorageStats(); // initializes paths

  server.listen(PORT, HOST, () => {
    const lanIp = getLanIp();
    printBanner(PORT, lanIp);
  });
}

bootstrap().catch((err) => {
  console.error('Server boot failed:', err);
  process.exit(1);
});

function printBanner(port: number, lanIp: string | null): void {
  const line = '═'.repeat(42);
  const pad = (text: string) => {
    const total = 42 - 2;
    const left = Math.floor((total - text.length) / 2);
    const right = total - text.length - left;
    return ' '.repeat(Math.max(0, left)) + text + ' '.repeat(Math.max(0, right));
  };
  console.log('');
  console.log(`╔${line}╗`);
  console.log(`║${pad('NØX ROOT SERVER')}║`);
  console.log(`║${pad('PRIVATE LOCAL NETWORK')}║`);
  console.log(`╚${line}╝`);
  console.log('');
  console.log('● Server: ONLINE');
  console.log('');
  console.log('Local:');
  console.log(`  http://localhost:${port}`);
  console.log('');
  console.log('LAN:');
  if (lanIp) {
    console.log(`  http://${lanIp}:${port}`);
  } else {
    console.log('  No LAN address detected');
  }
  console.log('');
  console.log('Private. Local. Connected.');
  console.log('');
}

const handleShutdown = () => {
  console.log('');
  console.log('NØX shutting down...');
  io.close();
  server.close(() => {
    console.log('✓ Connections closed');
    const db = require('./db').default;
    db.close((err: any) => {
      if (err) {
        console.error('Error closing database:', err.message);
      } else {
        console.log('✓ Database closed');
      }
      console.log('✓ Server stopped');
      process.exit(0);
    });
  });
};

process.on('SIGINT', handleShutdown);
process.on('SIGTERM', handleShutdown);
