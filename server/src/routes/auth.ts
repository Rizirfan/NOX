import crypto from 'crypto';
import { Router } from 'express';
import { authService, hashPassword, verifyPassword, createSession, destroySession, SESSION_TOKEN_KEY } from '../services/authService';
import { settingsService } from '../services/settingsService';
import { simpleRateLimit } from '../middleware/auth';
import { auditLogService } from '../services/auditLogService';

import { deviceService } from '../services/deviceService';

const router = Router();

// Helper to set HTTP-only cookie
function setSessionCookie(res: any, token: string): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_TOKEN_KEY}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`
  );
}

// Helper to clear HTTP-only cookie
function clearSessionCookie(res: any): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_TOKEN_KEY}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  );
}

// Check if Root Server is already setup
router.get('/setup-status', async (_req, res) => {
  try {
    const hasRoot = await authService.hasRootUser();
    res.json({ setupRequired: !hasRoot });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Check device registration and approval status
router.get('/device-status', async (req, res) => {
  try {
    const deviceId = req.headers['x-device-id'] || req.query.deviceId;
    if (!deviceId || typeof deviceId !== 'string') {
      res.json({ registered: false, approved: 0, blocked: 0 });
      return;
    }
    const dev = await deviceService.get(deviceId);
    if (!dev) {
      res.json({ registered: false, approved: 0, blocked: 0 });
      return;
    }
    res.json({
      registered: true,
      approved: dev.approved,
      blocked: dev.blocked,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Register a device over plain HTTP (used by legacy/browser clients that
// cannot open a Socket.IO connection, e.g. the BlackBerry OS 7 web UI).
router.post('/device-register', simpleRateLimit(30, 60_000), async (req, res) => {
  try {
    const body = (req.body ?? {}) as { deviceId?: unknown; name?: unknown };
    const deviceId =
      typeof body.deviceId === 'string' && body.deviceId.trim()
        ? body.deviceId.trim()
        : crypto.randomUUID();
    const name = typeof body.name === 'string' ? body.name : '';
    const ip = (req.ip || 'unknown').replace(/^::ffff:/, '');

    const record = await deviceService.registerHttp(deviceId, name, ip);
    res.json({
      deviceId: record.deviceId,
      name: record.name,
      registered: true,
      approved: record.approved,
      blocked: record.blocked,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Setup Root Server
router.post('/setup', simpleRateLimit(5, 60_000), async (req, res) => {
  try {
    const hasRoot = await authService.hasRootUser();
    if (hasRoot) {
      res.status(400).json({ error: 'Root Server is already configured' });
      return;
    }

    const { username, password, storageDir } = req.body;
    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required' });
      return;
    }

    // Hash password and create user
    const passwordHash = hashPassword(password);
    await authService.createRootUser(username, passwordHash);

    // Update settings if storageDir is customized
    if (storageDir) {
      await settingsService.update({ storageDir });
    }

    await auditLogService.log({
      action: 'SETUP',
      resource: 'Root Server initialized',
      ipAddress: req.ip || 'unknown',
      result: 'SUCCESS',
    });

    res.json({ message: 'Root account created successfully' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Authenticate / Login
router.post('/login', simpleRateLimit(10, 60_000), async (req, res) => {
  const { username, password } = req.body;
  const ip = req.ip || 'unknown';

  if (!username || !password) {
    res.status(400).json({ error: 'Username and password are required' });
    return;
  }

  try {
    const user = await authService.findByUsername(username);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      await auditLogService.log({
        action: 'LOGIN',
        resource: `Failed login attempt for username: ${username}`,
        ipAddress: ip,
        result: 'FAILED',
      });
      res.status(401).json({ error: 'Invalid username or password' });
      return;
    }

    await authService.recordLogin(user.id);
    const token = createSession(user.id, user.username, user.role);
    setSessionCookie(res, token);

    await auditLogService.log({
      userId: user.id,
      action: 'LOGIN',
      resource: 'User logged in successfully',
      ipAddress: ip,
      result: 'SUCCESS',
    });

    res.json({
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Logout
router.post('/logout', (req, res) => {
  const cookies = req.headers.cookie || '';
  const tokenMatch = cookies.match(new RegExp(`(?:^|; )${SESSION_TOKEN_KEY}=([^;]*)`));
  const token = tokenMatch ? tokenMatch[1] : '';

  if (token) {
    destroySession(token);
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

// Get session details
router.get('/session', async (req, res) => {
  const cookies = req.headers.cookie || '';
  const tokenMatch = cookies.match(new RegExp(`(?:^|; )${SESSION_TOKEN_KEY}=([^;]*)`));
  const token = tokenMatch ? tokenMatch[1] : '';

  if (!token) {
    res.status(401).json({ error: 'No active session' });
    return;
  }

  const { getSession } = require('../services/authService');
  const session = getSession(token);
  if (!session) {
    res.status(401).json({ error: 'Session expired or invalid' });
    return;
  }

  res.json({
    user: {
      id: session.userId,
      username: session.username,
      role: session.role,
    },
  });
});

export default router;
