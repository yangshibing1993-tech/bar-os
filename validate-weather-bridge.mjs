import { spawn } from 'node:child_process';
import path from 'node:path';

const port = 5193;
const child = spawn(
  process.execPath,
  [path.resolve('node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
  { stdio: ['ignore', 'pipe', 'pipe'] }
);
let output = '';
child.stdout.on('data', (chunk) => {
  output += chunk;
});
child.stderr.on('data', (chunk) => {
  output += chunk;
});
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let result;
try {
  let ready = false;
  for (let i = 0; i < 40; i++) {
    if (child.exitCode !== null) throw new Error(`Vite exited: ${output}`);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/`);
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {}
    await sleep(250);
  }
  if (!ready) throw new Error(`Vite did not start: ${output}`);
  const response = await fetch(`http://127.0.0.1:${port}/api/weather?city=${encodeURIComponent('北京')}`);
  const data = await response.json();
  const ok = response.ok && data.city && Number.isFinite(data.temperature) && data.hours?.length === 6 && data.source === 'Open-Meteo';
  result = {
    status: response.status,
    city: data.city,
    temperature: data.temperature,
    condition: data.condition,
    hours: data.hours?.length,
    source: data.source,
    ok
  };
  if (!ok) throw new Error(JSON.stringify(data));
} finally {
  if (child.exitCode === null) {
    if (process.platform === 'win32') {
      await new Promise((resolve) => {
        const killer = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
        killer.on('exit', resolve);
      });
    } else child.kill('SIGTERM');
  }
}
console.log(JSON.stringify(result, null, 2));
