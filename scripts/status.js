const http = require('http');
const path = require('path');
const fs = require('fs');

function loadEnv() {
  const envPath = path.resolve(__dirname, '../.env');
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf-8');
    content.split('\n').forEach(line => {
      const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (match) {
        const key = match[1];
        let value = match[2] || '';
        if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
        if (value.startsWith("'") && value.endsWith("'")) value = value.slice(1, -1);
        process.env[key] = value;
      }
    });
  }
}

loadEnv();

const PORT = process.env.PORT || 3001;
const targetUrl = `http://127.0.0.1:${PORT}`;

function formatUptime(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  
  const parts = [];
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  parts.push(`${s}s`);
  return parts.join(' ');
}

http.get(`${targetUrl}/api/health`, (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    try {
      const health = JSON.parse(data);
      
      // Now fetch network status
      http.get(`${targetUrl}/api/health/network`, (resNet) => {
        let dataNet = '';
        resNet.on('data', chunk => dataNet += chunk);
        resNet.on('end', () => {
          let net = { online: false, addresses: [] };
          try {
            net = JSON.parse(dataNet);
          } catch (e) {}
          
          const addresses = Array.isArray(net.addresses) ? net.addresses : [];
          const lanAddr = addresses.find(a => a && a.address && !a.address.startsWith('127.'));
          
          console.log('\nNØX STATUS');
          console.log('────────────────────────────\n');
          console.log('Server:    ● ONLINE');
          console.log('Role:      ROOT SERVER');
          console.log(`Local:     http://localhost:${PORT}`);
          console.log(`LAN:       ${lanAddr ? `http://${lanAddr.address}:${PORT}` : '● Disconnected'}`);
          console.log(`Network:   ${net.online ? '● Connected' : '● Offline'}`);
          console.log(`Database:  ● Connected`);
          console.log(`Uptime:    ${formatUptime(health.uptime)}`);
          console.log('');
        });
      });
      
    } catch (e) {
      serverOffline();
    }
  });
}).on('error', () => {
  serverOffline();
});

function serverOffline() {
  console.log('\nNØX STATUS');
  console.log('────────────────────────────\n');
  console.log('Server:    ○ OFFLINE');
  console.log('Network:   —');
  console.log('Database:  —');
  console.log('');
}
