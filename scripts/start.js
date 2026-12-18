const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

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

const NOX_DATA_DIR = process.env.NOX_DATA_DIR || './nox-data';
const PORT = process.env.PORT || 3001;

// 1. Automatic Directory Creation
const requiredDirs = [
  '',
  '/shared',
  '/root-private',
  '/incoming',
  '/outgoing',
  '/backups',
  '/trash'
];

console.log('Starting NØX Root Server...');
console.log('✓ Configuration loaded');

try {
  requiredDirs.forEach(dir => {
    const fullPath = path.resolve(process.cwd(), NOX_DATA_DIR + dir);
    if (!fs.existsSync(fullPath)) {
      fs.mkdirSync(fullPath, { recursive: true });
    }
  });
  console.log('✓ Storage initialized');
} catch (err) {
  console.error('NØX STARTUP FAILED: Storage could not be initialized.');
  console.error(err.message);
  process.exit(1);
}

// 2. Start compiled NØX server process
const serverPath = path.resolve(__dirname, '../server/dist/index.js');
if (!fs.existsSync(serverPath)) {
  console.error('NØX STARTUP FAILED: Compiled server not found.');
  console.error('Please run "npm run build" first to compile the project.');
  process.exit(1);
}

// Start open-dashboard helper process in background if allowed (skip on Termux/Android/headless)
const isTermux = Boolean(process.env.TERMUX_VERSION || process.env.PREFIX?.includes('com.termux'));
if (!isTermux && process.env.NODE_ENV === 'production' && process.env.AUTO_OPEN_DASHBOARD !== 'false') {
  const launcherPath = path.resolve(__dirname, 'open-dashboard.js');
  if (fs.existsSync(launcherPath)) {
    const launcher = spawn('node', [launcherPath], {
      detached: true,
      stdio: 'ignore'
    });
    launcher.unref();
  }
}

// Start the server process (inherits stdio so prints banner and checks logs)
const serverProcess = spawn('node', [serverPath], {
  stdio: 'inherit',
  env: process.env
});

serverProcess.on('exit', (code) => {
  process.exit(code || 0);
});

// Forward termination signals cleanly
process.on('SIGINT', () => {
  serverProcess.kill('SIGINT');
});

process.on('SIGTERM', () => {
  serverProcess.kill('SIGTERM');
});
