import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const collect = path.join(root, 'collectors', 'collect-api-usage.mjs');
const INTERVAL_MS = 10 * 60 * 1000;

function run() {
  try {
    execFileSync(process.execPath, [collect], { stdio: 'inherit', cwd: root });
  } catch (error) {
    console.error(`[watch-usage] ${new Date().toISOString()} ${error.message}`);
  }
}

run();
setInterval(run, INTERVAL_MS);
console.log(`[watch-usage] started · every ${INTERVAL_MS / 60000} min`);
