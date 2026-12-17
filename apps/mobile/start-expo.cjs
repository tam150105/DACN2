const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const VIRTUAL_ADAPTER_PATTERN =
  /vmware|vmnet|virtualbox|vbox|vethernet|wsl|hyper-v|bluetooth|loopback|tailscale|zerotier/i;
const WIFI_ADAPTER_PATTERN = /wi-fi|wifi|wlan|wireless/i;

function pickLanIpv4() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, entries] of Object.entries(interfaces)) {
    if (!entries || VIRTUAL_ADAPTER_PATTERN.test(name)) {
      continue;
    }
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) {
        candidates.push({ name, address: entry.address });
      }
    }
  }

  const wifi = candidates.find((c) => WIFI_ADAPTER_PATTERN.test(c.name));
  return (wifi || candidates[0] || {}).address || null;
}

const lanIp = pickLanIpv4();
const env = { ...process.env };

if (lanIp && !env.REACT_NATIVE_PACKAGER_HOSTNAME) {
  env.REACT_NATIVE_PACKAGER_HOSTNAME = lanIp;
}

if (!env.EXPO_PUBLIC_API_BASE_URL) {
  env.EXPO_PUBLIC_API_BASE_URL = lanIp
    ? `http://${lanIp}:3000/api/v1`
    : 'http://localhost:3000/api/v1';
}

const args = process.argv.slice(2);
const expoCli = path.join(__dirname, 'node_modules', 'expo', 'bin', 'cli');

console.log(
  `[Expo] IP Wi-Fi/LAN được chọn: ${env.REACT_NATIVE_PACKAGER_HOSTNAME || 'auto'}`,
);
console.log(`[Expo] API Base URL: ${env.EXPO_PUBLIC_API_BASE_URL}`);
console.log(`[Expo] Khởi chạy: expo start ${args.join(' ')}`);

const child = spawn(process.execPath, [expoCli, 'start', ...args], {
  stdio: 'inherit',
  env,
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
