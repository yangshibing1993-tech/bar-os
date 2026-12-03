import { readdir, readFile, writeFile, rename, stat, mkdir } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = process.cwd();
const dryRun = process.argv.includes('--dry-run');
const dataFile = process.env.BAROS_USAGE_FILE ? path.resolve(process.env.BAROS_USAGE_FILE) : path.join(root, 'data/agent-usage.json');
const home = os.homedir();
const appData = process.env.APPDATA || path.join(home, 'AppData/Roaming');
const sources = {
  kimi: process.env.BAROS_KIMI_SESSIONS || path.join(appData, 'kimi-desktop/daimon-share/daimon/runtime/kimi-code/home/sessions'),
  cursor: process.env.BAROS_CURSOR_WORKSPACES || path.join(appData, 'Cursor/User/workspaceStorage'),
  dsh: process.env.BAROS_DSH_SESSIONS || path.join(home, '.dsh/storages/session_projcache/sessions')
};
const WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_FILE = 1_500_000;
const TOKEN_KEYS = ['inputTokens', 'outputTokens', 'promptTokens', 'completionTokens', 'totalTokens', 'tokens', 'input', 'output'];

function dayKey(time) {
  const date = new Date(time);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function projectName(folder) {
  if (!folder || typeof folder !== 'string') return '';
  const clean = folder.replace(/^file:\/\//, '').replace(/[\\/]+$/, '');
  try {
    return path.basename(clean.startsWith('/') && /^[A-Za-z]:/.test(clean.slice(1)) ? clean.slice(1) : clean) || '';
  } catch {
    return '';
  }
}

function compactTokens(value) {
  if (!Number.isFinite(value) || value <= 0) return '--';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)} M`;
  if (value >= 1000) return `${Math.round(value / 1000)} K`;
  return String(Math.round(value));
}

function addNumber(target, key, value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 1e12) return;
  target[key] = (target[key] || 0) + number;
}

function absorbUsage(node, bucket) {
  if (!node || typeof node !== 'object') return;
  addNumber(bucket, 'input', node.inputTokens ?? node.promptTokens ?? node.input);
  addNumber(bucket, 'output', node.outputTokens ?? node.completionTokens ?? node.output);
  if (node.totalTokens != null) addNumber(bucket, 'total', node.totalTokens);
  else if (node.tokens != null && node.inputTokens == null && node.outputTokens == null) addNumber(bucket, 'total', node.tokens);
  bucket.explicit = true;
}

function walk(node, bucket, project) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    node.forEach((item) => walk(item, bucket, project));
    return;
  }
  if (node.usage && typeof node.usage === 'object') absorbUsage(node.usage, bucket);
  TOKEN_KEYS.forEach((key) => {
    if (typeof node[key] === 'number') absorbUsage({ [key]: node[key] }, bucket);
  });
  if (typeof node.role === 'string') {
    bucket.messages += 1;
    if (/user|human/i.test(node.role)) bucket.requests += 1;
  }
  ['workspacePath', 'workDir', 'cwd', 'folder'].forEach((key) => {
    if (typeof node[key] === 'string' && !project.name) project.name = projectName(node[key]);
  });
  if (node.workingDirectory?.val && !project.name) project.name = projectName(node.workingDirectory.val);
  if (node.identity?.cwd && !project.name) project.name = projectName(node.identity.cwd);
  Object.entries(node).forEach(([key, value]) => {
    if (key === 'usage') return;
    if (['content', 'text', 'message', 'body', 'prompt'].includes(key)) {
      bucket.chars += typeof value === 'string' ? value.length : 0;
      return;
    }
    if (value && typeof value === 'object') walk(value, bucket, project);
  });
}

async function* filesUnder(dir, pred) {
  let entries = [];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* filesUnder(full, pred);
    else if (pred(entry.name, full)) yield full;
  }
}

async function recentFiles(dir, pred) {
  const now = Date.now();
  const found = [];
  for await (const file of filesUnder(dir, pred)) {
    try {
      const info = await stat(file);
      if (now - info.mtimeMs <= WINDOW_MS && info.size <= MAX_FILE) found.push({ file, mtime: info.mtimeMs });
    } catch {}
  }
  return found;
}

function finishBucket(bucket, mtime) {
  const explicit = bucket.input + bucket.output + (bucket.total || 0) > 0 && bucket.explicit;
  let input = bucket.input;
  let output = bucket.output;
  let total = bucket.total || input + output;
  let estimated = false;
  if (!explicit) {
    total = Math.round(bucket.chars / 4);
    input = total;
    output = 0;
    estimated = total > 0;
  } else if (!total) total = input + output;
  return { input, output, total, requests: bucket.requests, messages: bucket.messages, estimated, day: dayKey(mtime) };
}

async function readSessions(files, projectHint) {
  const days = new Map();
  const projects = new Map();
  let anyEstimated = false;
  let explicit = false;
  for (const item of files) {
    let text = '';
    try {
      text = await readFile(item.file, 'utf8');
    } catch {
      continue;
    }
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
    const bucket = { input: 0, output: 0, total: 0, requests: 0, messages: 0, chars: text.length, explicit: false };
    const project = { name: projectHint?.(item.file, data) || '' };
    if (data) walk(data, bucket, project);
    const row = finishBucket(bucket, item.mtime);
    if (row.estimated) anyEstimated = true;
    if (bucket.explicit) explicit = true;
    const day = days.get(row.day) || { date: row.day, tokens: 0, requests: 0, input: 0, output: 0, estimated: false };
    day.tokens += row.total;
    day.input += row.input;
    day.output += row.output;
    day.requests += row.requests;
    day.estimated = day.estimated || row.estimated;
    days.set(row.day, day);
    const name = project.name || '未命名项目';
    const agg = projects.get(name) || { name, tokens: 0, sessions: 0 };
    agg.tokens += row.total;
    agg.sessions += 1;
    projects.set(name, agg);
  }
  return {
    days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
    projects: [...projects.values()].sort((a, b) => b.tokens - a.tokens).slice(0, 8),
    input: [...days.values()].reduce((sum, day) => sum + (day.input || 0), 0),
    output: [...days.values()].reduce((sum, day) => sum + (day.output || 0), 0),
    estimated: anyEstimated && !explicit
  };
}

function emptyAgent(source) {
  return {
    connected: false,
    configured: false,
    plan: '本地统计',
    quotaLabel: '最近 7 天',
    reset: '本地日志',
    used: null,
    tokens: '--',
    cost: '--',
    secondaryLabel: '今日请求',
    secondaryValue: '--',
    input: '--',
    output: '--',
    costNote: '本地日志不含账单',
    source,
    history: [],
    projects: []
  };
}

function presentAgent(label, summary) {
  const today = dayKey(Date.now());
  const todayRow = summary.days.find((day) => day.date === today);
  const total = summary.days.reduce((sum, day) => sum + day.tokens, 0);
  const requests = summary.days.reduce((sum, day) => sum + day.requests, 0);
  const agent = emptyAgent(label);
  if (!summary.days.length || total <= 0) return agent;
  agent.connected = true;
  agent.configured = true;
  agent.tokens = compactTokens(total);
  agent.input = compactTokens(summary.input || total);
  agent.output = compactTokens(summary.output || 0);
  agent.secondaryValue = `${todayRow?.requests || requests} 次`;
  agent.costNote = summary.estimated ? '本地日志估算 · 不含账单' : '本地日志不含账单';
  agent.history = summary.days;
  agent.projects = summary.projects;
  return agent;
}

async function collectKimi() {
  const files = await recentFiles(sources.kimi, (name) => name.endsWith('.json'));
  const summary = await readSessions(files, (file, data) => projectName(data?.custom?.workspacePath || data?.workDir || ''));
  return presentAgent('Kimi 本机会话', summary);
}

async function collectCursor() {
  const files = await recentFiles(sources.cursor, (name) => name.endsWith('.json'));
  const folders = new Map();
  for (const item of files.filter((item) => item.file.endsWith(`${path.sep}workspace.json`))) {
    try {
      const data = JSON.parse(await readFile(item.file, 'utf8'));
      if (typeof data.folder === 'string') folders.set(path.dirname(item.file), projectName(fileURLToPathSafe(data.folder)));
    } catch {}
  }
  const summary = await readSessions(files, (file) => folders.get(path.dirname(file)) || '');
  return presentAgent('Cursor 本机会话', summary);
}

function fileURLToPathSafe(value) {
  try {
    return value.startsWith('file:') ? fileURLToPath(value) : value;
  } catch {
    return value;
  }
}

async function collectDsh() {
  const files = await recentFiles(sources.dsh, (name) => name.endsWith('.json'));
  const summary = await readSessions(
    files,
    (_file, data) => projectName(data?.record?.rows?.workingDirectory?.val || data?.record?.identity?.cwd || '')
  );
  return presentAgent('DSH 本机会话', summary);
}

export async function collectLocalUsage() {
  const agents = {
    kimi: await collectKimi().catch(() => emptyAgent('未找到本地会话')),
    cursor: await collectCursor().catch(() => emptyAgent('未找到本地会话')),
    dsh: await collectDsh().catch(() => emptyAgent('未找到本地会话'))
  };
  for (const agent of Object.values(agents)) if (!agent.connected && agent.source !== '未找到本地会话' && !agent.history.length) agent.source = '未找到本地会话';
  return { updatedAt: new Date().toISOString(), source: '本地会话日志', agents };
}

async function main() {
  let previous = {};
  try {
    previous = JSON.parse(await readFile(dataFile, 'utf8'));
  } catch {}
  let payload;
  try {
    payload = await collectLocalUsage();
    for (const id of ['kimi', 'cursor', 'dsh']) {
      const oldProject = previous.agents?.[id]?.project;
      if (oldProject?.name && !oldProject.path) payload.agents[id].project = { name: oldProject.name, live: false, kind: 'local' };
      else if (payload.agents[id].projects[0]) payload.agents[id].project = { name: payload.agents[id].projects[0].name, live: true, kind: 'local' };
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }
  const text = JSON.stringify(payload, null, 2) + '\n';
  if (dryRun) {
    process.stdout.write(text);
    return;
  }
  try {
    await mkdir(path.dirname(dataFile), { recursive: true });
    const temp = `${dataFile}.tmp`;
    await writeFile(temp, text, 'utf8');
    await rename(temp, dataFile);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) await main();
