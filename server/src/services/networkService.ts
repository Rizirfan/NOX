import os from 'os';
import type { NetworkAddress } from '../types';

export function getNetworkAddresses(): NetworkAddress[] {
  const interfaces = os.networkInterfaces();
  const out: NetworkAddress[] = [];
  for (const [name, infos] of Object.entries(interfaces)) {
    for (const info of infos ?? []) {
      if (info.family === 'IPv4' && !info.internal) {
        out.push({ name, address: info.address });
      }
    }
  }
  return out;
}

export function isPrivateAddress(ip: string): boolean {
  if (/^192\.168\./.test(ip)) return true;
  if (/^10\./.test(ip)) return true;
  const m = /^172\.(\d{1,3})\./.exec(ip);
  if (m) {
    const second = parseInt(m[1], 10);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

export function getLanIp(): string | null {
  const addresses = getNetworkAddresses();
  const privateIps = addresses.filter((a) => isPrivateAddress(a.address));
  const chosen = privateIps[0] ?? addresses[0] ?? null;
  return chosen ? chosen.address : null;
}
