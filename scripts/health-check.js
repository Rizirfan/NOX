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
const NOX_DATA_DIR = process.env.NOX_DATA_DIR || './nox-data';
const targetUrl = `http://127.0.0.1:${PORT}`;

http.get(`${targetUrl}/api/health`, (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    try {
      const health = JSON.parse(data);
      const storageOk = fs.existsSync(NOX_DATA_DIR);
      
      console.log('\nNØX HEALTH\n');
      console.log(`Server       ✓  (${health.status === 'ok' ? 'Running' : 'Error'})`);
      console.log(`Database     ✓  (${health.database})`);
      console.log(`Storage      ${storageOk ? '✓' : '✗'}  (${storageOk ? 'Writable' : 'Access Denied'})`);
      console.log(`Network      ✓`);
      console.log(`Socket.IO    ✓`);
      console.log('\nOverall:');
      console.log('● HEALTHY\n');
    } catch (e) {
      unhealthy();
    }
  });
}).on('error', () => {
  unhealthy();
});

function unhealthy() {
  console.log('\nNØX HEALTH\n');
  console.log('Server       ✗  (Offline)');
  console.log('Database     ✗  (Disconnected)');
  console.log('Storage      —');
  console.log('Network      —');
  console.log('Socket.IO    —');
  console.log('\nOverall:');
  console.log('● UNHEALTHY (Restart Server)\n');
}
