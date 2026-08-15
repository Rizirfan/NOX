const http = require('http');
const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');

// Load environment variables manually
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
const AUTO_OPEN_DASHBOARD = process.env.AUTO_OPEN_DASHBOARD !== 'false';
const AUTO_OPEN_DELAY = parseInt(process.env.AUTO_OPEN_DELAY || '1500', 10);
const targetUrl = `http://127.0.0.1:${PORT}`;

function checkHealth(callback) {
  const req = http.get(`${targetUrl}/api/health`, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
      try {
        const parsed = JSON.parse(data);
        if (parsed.status === 'ok') {
          callback(true);
        } else {
          callback(false);
        }
      } catch (e) {
        callback(false);
      }
    });
  });

  req.on('error', () => {
    callback(false);
  });
  
  req.end();
}

function openBrowser(url) {
  console.log(`Opening dashboard at ${url}...`);
  const start = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start ""' : 'xdg-open';
  exec(`${start} ${url}`, (err) => {
    if (err) {
      console.error('Failed to open browser automatically:', err.message);
    }
  });
}

if (!AUTO_OPEN_DASHBOARD) {
  console.log('AUTO_OPEN_DASHBOARD is disabled. Exiting launcher.');
  process.exit(0);
}

console.log('Waiting for NØX Root Server to be online...');
let attempts = 0;
const maxAttempts = 20;

function poll() {
  checkHealth((isAlive) => {
    if (isAlive) {
      setTimeout(() => {
        openBrowser(targetUrl);
        process.exit(0);
      }, AUTO_OPEN_DELAY);
    } else {
      attempts++;
      if (attempts >= maxAttempts) {
        console.error('Server failed to start or pass health check. Aborting launcher.');
        process.exit(1);
      }
      setTimeout(poll, 1000);
    }
  });
}

poll();
