#!/usr/bin/env node
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DEV_DESKTOP = path.join(ROOT, 'NOX Launcher.desktop');
const DEV_BAT = path.join(ROOT, 'start-dev.bat');
const DESKTOP_NAME = 'NOX Launcher.desktop';
const LNK_NAME = 'NOX Launcher.lnk';

function ask(question) {
  const readline = require('readline').createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => readline.question(question, (a) => { readline.close(); resolve(a); }));
}

function run(cmd) {
  execSync(cmd, { stdio: 'inherit', shell: true });
}

async function installLinux() {
  if (os.platform() !== 'linux') {
    console.error('✗ The Linux launcher can only be installed on Linux.');
    process.exit(1);
  }

  const home = os.homedir();
  const desktopDir = path.join(home, 'Desktop');
  const appsDir = path.join(home, '.local/share/applications');
  const autostartDir = path.join(home, '.config/autostart');
  const targetsExist = [desktopDir, appsDir].filter((d) => fs.existsSync(d));

  // Install the launcher icon so Icon=nox resolves on this machine.
  const logo = path.join(ROOT, 'client/public/nox-logo.png');
  const iconsDir = path.join(home, '.local/share/icons');
  if (fs.existsSync(logo)) {
    fs.mkdirSync(iconsDir, { recursive: true });
    fs.copyFileSync(logo, path.join(iconsDir, 'nox.png'));
  }

  // Generate the .desktop with this machine's absolute project path.
  const desktop = [
    '[Desktop Entry]',
    'Type=Application',
    'Version=1.0',
    'Name=NOX Launcher',
    'Comment=Start NØX in Development Mode',
    `Exec="${path.join(ROOT, 'start-dev.sh')}"`,
    'Icon=nox',
    'Terminal=true',
    'Categories=Network;',
    '',
  ].join('\n');

  targetsExist.forEach((dir) => {
    const out = path.join(dir, DESKTOP_NAME);
    fs.writeFileSync(out, desktop, 'utf8');
    fs.chmodSync(out, 0o755);
    if (dir === desktopDir) {
      try { run(`gio set "${out}" metadata::trusted true`); } catch { /* ignore */ }
    }
  });

  const askAuto = awaitPrompt(`Install into autostart (start NØX at login)? [y/N] `);
  if (askAuto) {
    if (!fs.existsSync(autostartDir)) fs.mkdirSync(autostartDir, { recursive: true });
    const out = path.join(autostartDir, DESKTOP_NAME);
    fs.writeFileSync(out, desktop, 'utf8');
    fs.chmodSync(out, 0o755);
    console.log('✓ Autostart entry created at ~/.config/autostart/');
  }

  console.log(`✓ Linux launcher installed to: ${targetsExist.join(', ') || 'no desktop/apps dir found'}`);
  console.log('  Run "npm run launcher:remove" to uninstall it.');
}

async function awaitPrompt(question) {
  const answer = await ask(`${question} `);
  return /^y|^yes/i.test(answer.trim());
}

function installWindows() {
  if (os.platform() !== 'win32') {
    console.error('✗ The Windows launcher can only be installed on Windows.');
    process.exit(1);
  }
  if (!fs.existsSync(DEV_BAT)) {
    console.error('✗ start-dev.bat not found in the project.');
    process.exit(1);
  }

  const lnkRoot = path.join(ROOT, LNK_NAME);
  const ps1 = path.join(ROOT, 'scripts', 'create-shortcut.ps1');

  const createLnk = `
$WshShell = New-Object -ComObject WScript.Shell
$bat = '${DEV_BAT}'
$ico = '${path.join(ROOT, 'nox_brand.ico')}'
foreach ($dir in @('${ROOT}', [Environment]::GetFolderPath('Desktop'))) {
  $lnk = Join-Path $dir '${LNK_NAME}'
  $Shortcut = $WshShell.CreateShortcut($lnk)
  $Shortcut.TargetPath = $bat
  $Shortcut.WorkingDirectory = $dir
  if (Test-Path $ico) { $Shortcut.IconLocation = $ico }
  $Shortcut.Save()
  Write-Host "✓ Created: $lnk"
}
`;

  const tmp = path.join(os.tmpdir(), `nox-lnk-${Date.now()}.ps1`);
  fs.writeFileSync(tmp, createLnk, 'utf8');
  try {
    run(`powershell -NoProfile -ExecutionPolicy Bypass -File "${tmp}"`);
  } finally {
    fs.unlinkSync(tmp);
  }
  console.log('✓ Windows launcher installed to the project root and Desktop.');
}

function removeLauncher() {
  const home = os.homedir();
  const targets = [
    path.join(home, 'Desktop', DESKTOP_NAME),
    path.join(home, '.local/share/applications', DESKTOP_NAME),
    path.join(home, '.config/autostart', DESKTOP_NAME),
  ];
  let removed = 0;
  for (const t of targets) {
    if (fs.existsSync(t)) {
      fs.unlinkSync(t);
      removed += 1;
    }
  }
  console.log(removed > 0 ? `✓ Removed ${removed} installed launcher file(s).` : '✓ No installed launcher files found to remove.');
}

async function main() {
  const args = process.argv.slice(2);
  const choice = args[0] && ['linux', 'windows', 'remove'].includes(args[0].toLowerCase()) ? args[0].toLowerCase() : null;

  console.log('┌─────────────────────────────────────────────┐');
  console.log('│          NØX LAUNCHER INSTALLER            │');
  console.log('└─────────────────────────────────────────────┘');
  console.log('');

  if (!choice) {
    console.log('Select a launcher to install:');
    console.log('  1) Linux launcher   (.desktop → Desktop / apps / autostart)');
    console.log('  2) Windows launcher (.lnk → Desktop + project root)');
    console.log('  0) Remove installed launchers');
    const sel = (await ask('Choice [1/2/0]: ')).trim();
    if (sel === '2') installWindows();
    else if (sel === '0') removeLauncher();
    else installLinux();
  } else if (choice === 'linux') {
    installLinux();
  } else if (choice === 'windows') {
    installWindows();
  } else {
    removeLauncher();
  }
}

main().catch((err) => {
  console.error('NØX launcher installer failed:', err.message);
  process.exit(1);
});
