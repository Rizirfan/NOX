const { execSync } = require('child_process');
const path = require('path');
const os = require('os');

const action = process.argv[2];
if (!action) {
  console.error('Usage: node service-cmd.js [install|uninstall|start|stop|restart|status]');
  process.exit(1);
}

const isWin = os.platform() === 'win32';

function run(cmd, inherit = true) {
  try {
    execSync(cmd, { stdio: inherit ? 'inherit' : 'pipe' });
  } catch (err) {
    if (!inherit) {
      console.error(err.message);
    }
    process.exit(1);
  }
}

const scriptDir = __dirname;

switch (action) {
  case 'install':
    if (isWin) {
      run(`node "${path.join(scriptDir, 'install-windows-service.js')}"`);
    } else {
      run(`sudo bash "${path.join(scriptDir, 'install-linux-service.sh')}"`);
    }
    break;

  case 'uninstall':
    if (isWin) {
      run(`node "${path.join(scriptDir, 'uninstall-windows-service.js')}"`);
    } else {
      run(`sudo bash "${path.join(scriptDir, 'uninstall-linux-service.sh')}"`);
    }
    break;

  case 'start':
    if (isWin) {
      run('net start "NØX Root Server"');
    } else {
      run('sudo systemctl start nox');
    }
    break;

  case 'stop':
    if (isWin) {
      run('net stop "NØX Root Server"');
    } else {
      run('sudo systemctl stop nox');
    }
    break;

  case 'restart':
    if (isWin) {
      run('net stop "NØX Root Server"');
      run('net start "NØX Root Server"');
    } else {
      run('sudo systemctl restart nox');
    }
    break;

  case 'status':
    if (isWin) {
      try {
        const out = execSync('sc query NoxRootServer').toString();
        if (out.includes('RUNNING')) {
          console.log('\nNØX Windows Service: ● RUNNING\n');
        } else if (out.includes('STOPPED')) {
          console.log('\nNØX Windows Service: ○ STOPPED\n');
        } else {
          console.log(out);
        }
      } catch (e) {
        console.log('\nNØX Windows Service: NOT INSTALLED\n');
      }
    } else {
      run('systemctl status nox');
    }
    break;

  default:
    console.error(`Unknown action: ${action}`);
    process.exit(1);
}
