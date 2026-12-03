import { readdir, readFile, copyFile, mkdir, rm, writeFile, rename, stat } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = process.cwd();
const dataFile = process.env.BAROS_USAGE_FILE ? path.resolve(process.env.BAROS_USAGE_FILE) : path.join(root, 'data/agent-usage.json');
const cacheRoot = process.env.BAROS_COLLECTOR_CACHE ? path.resolve(process.env.BAROS_COLLECTOR_CACHE) : path.join(root, '.collector-cache/live');
const home = os.homedir();
const appData = process.env.APPDATA || path.join(home, 'AppData/Roaming');
const sources = {
  kimi: process.env.BAROS_KIMI_SESSIONS || path.join(appData, 'kimi-desktop/daimon-share/daimon/runtime/kimi-code/home/sessions'),
  cursor: process.env.BAROS_CURSOR_WORKSPACES || path.join(appData, 'Cursor/User/workspaceStorage'),
  dsh: process.env.BAROS_DSH_SESSIONS || path.join(home, '.dsh/storages/session_projcache/sessions')
};

const timeLabel = date => new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
const projectName = folder => path.basename(folder.replace(/[\\/]$/, '')) || folder;

async function newest(entries) {
  const rows = [];
  for (const entry of entries) {
    try { rows.push({ ...entry, mtime: (await stat(entry.path)).mtimeMs }); } catch {}
  }
  return rows.sort((a, b) => b.mtime - a.mtime)[0];
}

async function parseCopied(agent, source, parser) {
  const dir = path.join(cacheRoot, agent);
  await mkdir(dir, { recursive: true });
  const raw = path.join(dir, 'source-copy.json');
  try {
    await copyFile(source, raw);
    const parsed = JSON.parse(await readFile(raw, 'utf8'));
    return parser(parsed);
  } finally {
    await rm(raw, { force: true });
  }
}

async function collectKimi() {
  const workspaces = await readdir(sources.kimi, { withFileTypes: true });
  const candidates = [];
  for (const workspace of workspaces.filter(x => x.isDirectory())) {
    const parent = path.join(sources.kimi, workspace.name);
    for (const conversation of await readdir(parent, { withFileTypes: true })) {
      if (!conversation.isDirectory() || !conversation.name.startsWith('conv-')) continue;
      const file = path.join(parent, conversation.name, 'state.json');
      candidates.push({ path: file });
    }
  }
  const latest = await newest(candidates);
  if (!latest) throw new Error('没有找到 Kimi 会话状态');
  const project = await parseCopied('kimi', latest.path, data => ({
    path: data.custom?.workspacePath || data.workDir,
    lastPromptAt: data.updatedAt
  }));
  if (!project.path) throw new Error('Kimi 会话没有工作区路径');
  return { path: project.path, mtime: latest.mtime, source: 'Kimi 本机会话 · state.json' };
}

async function collectCursor() {
  const entries = await readdir(sources.cursor, { withFileTypes: true });
  const candidates = entries.filter(x => x.isDirectory()).map(x => ({
    path: path.join(sources.cursor, x.name, 'workspace.json'),
    folder: path.join(sources.cursor, x.name)
  }));
  const withFolders = [];
  for (const item of candidates) {
    try { withFolders.push({ ...item, mtime: (await stat(item.folder)).mtimeMs }); } catch {}
  }
  withFolders.sort((a, b) => b.mtime - a.mtime);
  for (const candidate of withFolders) {
    try {
      const folder = await parseCopied('cursor', candidate.path, data => data.folder ? fileURLToPath(data.folder) : null);
      if (folder) return { path: folder, mtime: candidate.mtime, source: 'Cursor 本机工作区 · workspace.json' };
    } catch {}
  }
  throw new Error('没有找到 Cursor 非空工作区');
}

async function collectDsh() {
  const entries = await readdir(sources.dsh, { withFileTypes: true });
  const candidates = entries.filter(x => x.isFile() && x.name.endsWith('.json')).map(x => ({ path: path.join(sources.dsh, x.name) }));
  const latest = await newest(candidates);
  if (!latest) throw new Error('没有找到 DSH 会话缓存');
  const project = await parseCopied('dsh', latest.path, data => ({
    path: data.record?.rows?.workingDirectory?.val || data.record?.identity?.cwd,
    blank: data.record?.rows?.sessionListMetadata?.val?.blank
  }));
  if (!project.path) throw new Error('DSH 会话没有工作目录');
  return { path: project.path, mtime: latest.mtime, source: 'DSH 本机会话 · session cache' };
}

const collectors = { kimi: collectKimi, cursor: collectCursor, dsh: collectDsh };

export async function collectAgentProjects() {
  await mkdir(cacheRoot, { recursive: true });
  const payload = JSON.parse(await readFile(dataFile, 'utf8'));
  const results = {};
  for (const [id, collect] of Object.entries(collectors)) {
    const previous = payload.agents?.[id]?.project;
    try {
      const found = await collect();
      await stat(found.path);
      const active = new Date(found.mtime);
      const project = {
        name: projectName(found.path),
        status: `真实会话 · ${timeLabel(active)} 活跃`,
        kind: 'local',
        path: found.path,
        live: true,
        lastActive: active.toISOString(),
        source: found.source
      };
      payload.agents[id].project = project;
      payload.agents[id].projectLive = true;
      delete payload.agents[id].projectError;
      results[id] = project;
    } catch (error) {
      const project = previous?.path ? {
        ...previous,
        live: false,
        status: `离线快照 · ${previous.lastActive ? timeLabel(new Date(previous.lastActive)) + ' 活跃' : '暂无新会话'}`
      } : { name: '未检测到项目', status: '本机会话暂不可用', kind: 'local', path: '', live: false };
      payload.agents[id].project = project;
      payload.agents[id].projectLive = false;
      payload.agents[id].projectError = error.message;
      results[id] = project;
    }
    await writeFile(path.join(cacheRoot, `${id}.json`), JSON.stringify(results[id], null, 2), 'utf8');
  }
  payload.projectUpdatedAt = new Date().toISOString();
  const temp = `${dataFile}.tmp`;
  await writeFile(temp, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  await rename(temp, dataFile);
  return results;
}

export function startProjectCollector(intervalMs = 30000) {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try { await collectAgentProjects(); } catch (error) { console.warn('[project-collector]', error.message); }
    finally { running = false; }
  };
  run();
  const timer = setInterval(run, intervalMs);
  timer.unref();
  return timer;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const results = await collectAgentProjects();
  console.log(JSON.stringify(results, null, 2));
}
