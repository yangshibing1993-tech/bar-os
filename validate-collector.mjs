import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdir, readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
const exec = promisify(execFile),
  root = process.cwd(),
  collector = path.join(root, 'collectors/agent-projects.mjs'),
  usage = path.join(root, 'data/agent-usage.json');
const realRun = await exec(process.execPath, [collector], { cwd: root });
const real = JSON.parse(realRun.stdout),
  ids = ['kimi', 'cursor', 'dsh'];
for (const id of ids) {
  if (!real[id].live || !real[id].path) throw new Error(`${id} real project was not collected`);
  await stat(real[id].path);
}
const liveCache = path.join(root, '.collector-cache/live'),
  rawCopies = [];
for (const entry of await readdir(liveCache, { withFileTypes: true })) {
  if (entry.isDirectory() && (await readdir(path.join(liveCache, entry.name))).includes('source-copy.json')) rawCopies.push(entry.name);
}
const testDir = path.join(root, '.collector-cache/offline-test');
await mkdir(testDir, { recursive: true });
const fixture = path.join(testDir, 'usage.json');
await writeFile(fixture, await readFile(usage, 'utf8'), 'utf8');
const missing = path.join(testDir, 'missing'),
  env = {
    ...process.env,
    BAROS_USAGE_FILE: fixture,
    BAROS_COLLECTOR_CACHE: path.join(testDir, 'cache'),
    BAROS_KIMI_SESSIONS: missing,
    BAROS_CURSOR_WORKSPACES: missing,
    BAROS_DSH_SESSIONS: missing
  };
const offlineRun = await exec(process.execPath, [collector], { cwd: root, env });
const offline = JSON.parse(offlineRun.stdout),
  degraded = ids.every((id) => offline[id].live === false && offline[id].status.startsWith('离线快照'));
const persisted = JSON.parse(await readFile(usage, 'utf8')),
  realPreserved = ids.every((id) => persisted.agents[id].project.live === true);
await rm(testDir, { recursive: true, force: true });
const ok = rawCopies.length === 0 && degraded && realPreserved;
console.log(
  JSON.stringify(
    {
      projects: Object.fromEntries(ids.map((id) => [id, { name: real[id].name, live: real[id].live, source: real[id].source }])),
      rawCopies,
      degraded,
      realPreserved,
      ok
    },
    null,
    2
  )
);
if (!ok) process.exit(1);
