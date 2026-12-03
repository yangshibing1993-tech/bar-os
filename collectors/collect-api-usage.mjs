import { writeFile } from 'node:fs/promises';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectAgentUsage } from './agent-usage.mjs';

// Resolve against the script location (not process.cwd()) so a scheduled task
// can run from any working directory.
const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// Load project-local .env (no dotenv dependency) so the collector runs standalone.
// Shell-exported vars win over .env values.
function loadEnv() {
  const envPath = path.join(projectRoot, '.env');
  if (!existsSync(envPath)) return;
  const content = readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    const key = match[1];
    if (process.env[key]) continue;
    const value = match[2].replace(/^["']|["']$/g, '');
    if (value) process.env[key] = value;
  }
}
loadEnv();

const file = process.env.BAROS_USAGE_FILE ? path.resolve(process.env.BAROS_USAGE_FILE) : path.join(projectRoot, 'data/agent-usage.json');
const payload = await collectAgentUsage(file);
const json = JSON.stringify(payload, null, 2) + '\n';
// Write the source-of-truth copy plus every built native copy the shell may serve.
const targets = [
  file,
  path.join(projectRoot, 'native', 'build', 'app', 'content', 'data', 'agent-usage.json'),
  path.join(projectRoot, 'native', 'build', 'BAROS-1.0.0-win64', 'content', 'data', 'agent-usage.json'),
  path.join(projectRoot, 'native', 'build', 'BAROS-Windows-x64', 'content', 'data', 'agent-usage.json')
].filter((target) => existsSync(path.dirname(target)));
await Promise.all(targets.map((target) => writeFile(target, json, 'utf8')));
const configured = ['KIMI_API_KEY', 'CURSOR_USAGE_SESSION_TOKEN', 'DEEPSEEK_API_KEY'].filter((key) => process.env[key]);
console.log(`updated ${file} (${targets.length} copies)`);
console.log(`configured: ${configured.join(', ') || 'none (local data kept)'}`);
