const os = require('os');

function isPrivateAddress(ip) {
  if (/^192\.168\./.test(ip)) return true;
  if (/^10\./.test(ip)) return true;
  const m = /^172\.(\d{1,3})\./.exec(ip);
  if (m) {
    const second = parseInt(m[1], 10);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

function detectNetwork() {
  const interfaces = os.networkInterfaces();
  const active = [];
  
  for (const [name, infos] of Object.entries(interfaces)) {
    for (const info of infos || []) {
      if (info.family === 'IPv4' && !info.internal) {
        active.push({ name, address: info.address, private: isPrivateAddress(info.address) });
      }
    }
  }

  console.log('╔══════════════════════════════════════════╗');
  console.log('║               NØX NETWORK                ║');
  console.log('╚══════════════════════════════════════════╝');
  console.log('');
  
  if (active.length === 0) {
    console.log('● NETWORK OFFLINE');
    console.log('  No active network interfaces detected.');
    return;
  }

  active.forEach(net => {
    console.log(`${net.name}`);
    console.log(`  IP Address: ${net.address}`);
    console.log(`  Profile:    ${net.private ? '● Active LAN' : '● Public/WAN'}`);
    console.log('');
  });
}

detectNetwork();
