import crypto from 'crypto';
import { dbGet, dbRun } from '../db';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}.${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split('.');
  if (parts.length !== 2) return false;
  const [salt, hash] = parts;
  const computed = crypto.scryptSync(password, salt, 64).toString('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(computed, 'hex'), Buffer.from(hash, 'hex'));
  } catch {
    return false;
  }
}

export interface UserRow {
  id: string;
  username: string;
  passwordHash: string;
  role: string;
  createdAt: string;
  lastLogin: string | null;
  status: string;
}

export class AuthService {
  async hasRootUser(): Promise<boolean> {
    const rootUser = await dbGet<{ count: number }>(
      "SELECT COUNT(*) as count FROM users WHERE role = 'ROOT'"
    );
    return (rootUser?.count ?? 0) > 0;
  }

  async createRootUser(username: string, passwordHash: string): Promise<void> {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    await dbRun(
      `INSERT INTO users (id, username, passwordHash, role, createdAt, status) 
       VALUES (?, ?, ?, 'ROOT', ?, 'ACTIVE')`,
      [id, username, passwordHash, createdAt]
    );
  }

  async findByUsername(username: string): Promise<UserRow | undefined> {
    return dbGet<UserRow>('SELECT * FROM users WHERE username = ?', [username]);
  }

  async recordLogin(userId: string): Promise<void> {
    const now = new Date().toISOString();
    await dbRun('UPDATE users SET lastLogin = ? WHERE id = ?', [now, userId]);
  }
}

export const authService = new AuthService();
export const SESSION_TOKEN_KEY = 'nox_session_token';
export const SESSION_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 hours

// In-memory sessions store (since SQLite could be slow for every single socket check,
// we can cache sessions in memory but validate them).
interface SessionData {
  userId: string;
  username: string;
  role: string;
  createdAt: number;
}

export const activeSessions = new Map<string, SessionData>();

export function createSession(userId: string, username: string, role: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  activeSessions.set(token, {
    userId,
    username,
    role,
    createdAt: Date.now(),
  });
  return token;
}

export function getSession(token: string): SessionData | undefined {
  const session = activeSessions.get(token);
  if (!session) return undefined;
  if (Date.now() - session.createdAt > SESSION_EXPIRY_MS) {
    activeSessions.delete(token);
    return undefined;
  }
  return session;
}

export function destroySession(token: string): void {
  activeSessions.delete(token);
}
