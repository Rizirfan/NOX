const path = require('path');

try {
  require.resolve('node-windows');
} catch (e) {
  console.error('');
  console.error('⚠  Required package "node-windows" is not installed.');
  console.error('   Please run the following command to install it first:');
  console.error('   npm install node-windows --save-dev');
  console.error('');
  process.exit(1);
}

const Service = require('node-windows').Service;

const svc = new Service({
  name: 'NØX Root Server',
  script: path.resolve(__dirname, 'start.js')
});

svc.on('uninstall', () => {
  console.log('');
  console.log('✓ NØX Root Server Windows Service uninstalled successfully.');
  console.log('  Your SQLite database and files in "nox-data/" were kept safe.');
  console.log('');
});

svc.uninstall();
