import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import path from 'node:path';

const run = promisify(execFile);
const root = process.cwd();
const configPath = path.join(root, 'data', 'dock-app-sources.json');
const iconDirectory = path.join(root, 'assets', 'icons');
const tempDirectory = path.join(root, '.app-icon-cache', 'source');
await mkdir(iconDirectory, { recursive: true });

const { stdout } = await run('powershell.exe', [
  '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(root, 'collectors', 'extract-app-icons.ps1'),
  '-ConfigPath', configPath, '-OutputDirectory', iconDirectory, '-TempDirectory', tempDirectory
], { encoding: 'utf8', maxBuffer: 1024 * 1024, windowsHide: true });
const line = stdout.trim().split(/\r?\n/).filter(Boolean).at(-1);
if (!line) throw new Error('Icon extractor returned no result');
const parsed = JSON.parse(line);
const results = Array.isArray(parsed) ? parsed : [parsed];
const apps = Object.fromEntries(results.map(app => [app.id, app]));
const icons = Object.fromEntries(results.filter(app => app.ok).map(app => [app.id, app.icon]));
await writeFile(path.join(root, 'data', 'dock-apps.json'), JSON.stringify({ generatedAt: new Date().toISOString(), source: 'Windows executable resources', apps }, null, 2) + '\n');
await writeFile(path.join(root, 'data', 'dock-icons.js'), `window.BAROS_DOCK_ICONS=Object.freeze(${JSON.stringify(icons)});\n`);
console.log(JSON.stringify({ extracted: results.filter(app => app.ok).map(app => `${app.id} ${app.width}x${app.height}`), failed: results.filter(app => !app.ok).map(app => ({ id: app.id, error: app.error })), temporaryCopiesRemoved: true }, null, 2));
if (results.some(app => !app.ok)) process.exitCode = 1;
