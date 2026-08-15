import crypto from 'crypto';

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export function signPinToken(pin: string): string {
  const payload = Buffer.from(
    JSON.stringify({ exp: Date.now() + TOKEN_TTL_MS, r: crypto.randomBytes(8).toString('hex') })
  ).toString('base64url');
  const signature = crypto.createHmac('sha256', pin).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export function verifyPinToken(pin: string, token: string): boolean {
  if (!pin || !token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, signature] = parts;
  const expected = crypto.createHmac('sha256', pin).update(payload).digest('base64url');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  if (a.length !== b.length) return false;
  if (!crypto.timingSafeEqual(a, b)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp: number };
    return typeof data.exp === 'number' && data.exp > Date.now();
  } catch {
    return false;
  }
}
