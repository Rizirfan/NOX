import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import os from 'os';

function getLanIp(): string {
  const interfaces = os.networkInterfaces();
  for (const infos of Object.values(interfaces)) {
    for (const info of infos ?? []) {
      if (info.family === 'IPv4' && !info.internal) {
        if (/^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)/.test(info.address)) {
          return info.address;
        }
      }
    }
  }
  return '127.0.0.1';
}

const lanIp = getLanIp();
const target = `http://${lanIp}:3001`;

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': target,
      '/socket.io': {
        target: target,
        ws: true,
      },
    },
  },
  build: {
    outDir: 'dist',
  },
});
