import type { NextFunction, Request, Response } from 'express';
import { getSession, SESSION_TOKEN_KEY } from '../services/authService';
import { deviceService } from '../services/deviceService';

const DEVICE_COOKIE = 'nox_did';

function getCookie(req: Request, name: string): string | null {
  const raw = req.headers.cookie || '';
  const match = raw.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

// Extend Request interface to include session and device details
declare global {
  namespace Express {
    interface Request {
      session?: {
        userId: string;
        username: string;
        role: string;
      };
      device?: {
        deviceId: string;
        name: string;
        approved: number;
        blocked: number;
      };
    }
  }
}

// Middleware to authenticate and authorize the ROOT user
export function requireRoot(req: Request, res: Response, next: NextFunction): void {
  const cookies = req.headers.cookie || '';
  const tokenMatch = cookies.match(new RegExp(`(?:^|; )${SESSION_TOKEN_KEY}=([^;]*)`));
  const token = tokenMatch ? tokenMatch[1] : '';

  if (!token) {
    res.status(401).json({ error: 'Access denied — login required' });
    return;
  }

  const session = getSession(token);
  if (!session || session.role !== 'ROOT') {
    res.status(403).json({ error: 'Access denied — Root privilege required' });
    return;
  }

  req.session = session;
  next();
}

// Middleware to authenticate and authorize a CLIENT device
export async function requireApprovedDevice(req: Request, res: Response, next: NextFunction): Promise<void> {
  // Check if it is the ROOT user requesting (Root has bypass to client APIs)
  const cookies = req.headers.cookie || '';
  const tokenMatch = cookies.match(new RegExp(`(?:^|; )${SESSION_TOKEN_KEY}=([^;]*)`));
  const token = tokenMatch ? tokenMatch[1] : '';
  if (token) {
    const session = getSession(token);
    if (session && session.role === 'ROOT') {
      next();
      return;
    }
  }

  // Otherwise validate deviceId (header, query, or BBOS cookie)
  const deviceId =
    req.headers['x-device-id'] ||
    req.query.deviceId ||
    getCookie(req, DEVICE_COOKIE);
  if (!deviceId || typeof deviceId !== 'string') {
    res.status(401).json({ error: 'Access denied — X-Device-Id header required' });
    return;
  }

  try {
    const dev = await deviceService.get(deviceId);
    if (!dev) {
      res.status(401).json({ error: 'Device not registered' });
      return;
    }

    if (dev.blocked === 1) {
      res.status(403).json({ error: 'Access denied — Device is blocked' });
      return;
    }

    if (dev.approved === -1) {
      res.status(403).json({ error: 'Access denied — Device connection rejected by administrator' });
      return;
    }

    req.device = {
      deviceId: dev.deviceId,
      name: dev.name,
      approved: dev.approved ?? 0,
      blocked: dev.blocked ?? 0,
    };
    next();
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}

export function simpleRateLimit(max: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = (req.ip || 'unknown') + (req.headers['user-agent'] || '');
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.resetAt < now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    entry.count += 1;
    if (entry.count > max) {
      res.status(429).json({ error: 'Too many requests — slow down' });
      return;
    }
    next();
  };
}
