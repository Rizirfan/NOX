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
  description: 'NØX private local network file server.',
  script: path.resolve(__dirname, 'start.js'),
  env: [
    { name: 'NODE_ENV', value: 'production' }
  ]
});

svc.on('install', () => {
  console.log('');
  console.log('✓ NØX Root Server Windows Service registered.');
  console.log('Starting NØX background service...');
  svc.start();
});

svc.on('alreadyinstalled', () => {
  console.log('NØX Root Server service is already installed.');
  svc.start();
});

svc.on('start', () => {
  console.log('● NØX Root Server is running in the background.');
  console.log('');
});

svc.install();
