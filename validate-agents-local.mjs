import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';

const root = process.cwd();
const url = pathToFileURL(path.join(root, 'index.html')).href;
const failures = [];
const check = (name, ok, detail = '') => {
  if (!ok) failures.push(`${name}${detail ? ' — ' + detail : ''}`);
};

const today = new Date();
const dayKey = (offset) => {
  const date = new Date(today);
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const history = Array.from({ length: 7 }, (_, index) => ({
  date: dayKey(6 - index),
  tokens: index === 6 ? 128000 : 1000 * (index + 1),
  requests: index === 6 ? 37 : index,
  estimated: false
}));
const payload = {
  updatedAt: '2026-10-29T12:00:00+08:00',
  source: '本地会话日志',
  agents: {
    kimi: {
      connected: true,
      configured: true,
      plan: '本地统计',
      quotaLabel: '最近 7 天',
      reset: '本地日志',
      used: null,
      tokens: '1.28 M',
      cost: '--',
      secondaryLabel: '今日请求',
      secondaryValue: '37 次',
      input: '1.16 M',
      output: '120 K',
      costNote: '本地日志不含账单',
      source: '本地会话日志',
      history,
      projects: [
        { name: 'stock-track', tokens: 82000, sessions: 3 },
        { name: 'bar-os', tokens: 20000, sessions: 1 }
      ]
    },
    cursor: {
      connected: true,
      used: null,
      tokens: '10 K',
      cost: '--',
      source: '本地会话日志',
      history: [{ date: dayKey(0), tokens: 10000, requests: 2, estimated: false }],
      projects: [{ name: 'bar-os', tokens: 10000, sessions: 1 }]
    },
    dsh: {
      connected: false,
      used: null,
      tokens: '--',
      cost: '--',
      source: '未找到本地会话',
      history: [],
      projects: []
    }
  }
};

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true
});
const page = await browser.newPage({ viewport: { width: 2560, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));
try {
  await page.goto(url);
  await page.evaluate(() => setDesign('scenes'));
  await page.evaluate(() => {
    applyBoard('render', { items: [{ id: 'agents', x: 0, y: 0, size: 'XL' }] });
  });
  await page.evaluate((data) => applyAgentPayload(structuredClone(data)), payload);
  const full = await page.evaluate(() => {
    const card = document.querySelector('[data-card="agents"]');
    const days = [...card.querySelectorAll('[data-agents-days] i')];
    const projects = [...card.querySelectorAll('.agents-viz-project')];
    const shares = [...card.querySelectorAll('[data-agents-share] i')].map((item) => parseFloat(item.style.width));
    const meter = card.querySelector('[data-agent-panel="kimi"] .agents-meter');
    return {
      days: days.length,
      today: days.at(-1)?.classList.contains('today'),
      projects: projects.length,
      shares,
      shareSum: Math.round(shares.reduce((sum, value) => sum + value, 0) * 10) / 10,
      meterHidden: meter?.hidden === true,
      empty: card.querySelector('.agents-viz-empty')?.hidden
    };
  });
  check('bars', full.days === 7 && full.today, JSON.stringify(full));
  check('projects', full.projects === 2, String(full.projects));
  check('share', full.shares.length === 3 && full.shareSum === 100, JSON.stringify(full.shares));
  check('no ring', full.meterHidden === true);

  const emptyPayload = {
    updatedAt: '2026-10-29T12:00:00+08:00',
    agents: {
      kimi: { connected: false, used: null, tokens: '--', cost: '--', source: '未找到本地会话', history: [], projects: [] },
      cursor: { connected: false, used: null, tokens: '--', cost: '--', source: '未找到本地会话', history: [], projects: [] },
      dsh: { connected: false, used: null, tokens: '--', cost: '--', source: '未找到本地会话', history: [], projects: [] }
    }
  };
  await page.evaluate((data) => applyAgentPayload(structuredClone(data)), emptyPayload);
  const blank = await page.evaluate(() => {
    const card = document.querySelector('[data-card="agents"]');
    return {
      text: card.querySelector('.agents-viz-empty')?.textContent || '',
      hidden: card.querySelector('.agents-viz-empty')?.hidden,
      demo: card.textContent.includes('1.28 M') || card.textContent.includes('¥0.00')
    };
  });
  check('empty', blank.text.includes('未找到本地会话') && blank.hidden === false && blank.demo === false, JSON.stringify(blank));
  check('errors', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
}

const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'baros-usage-'));
const secret = 'SECRET_MESSAGE_BODY_SHOULD_NOT_LEAK';
fs.mkdirSync(path.join(fixture, 'kimi', 'ws', 'conv-1'), { recursive: true });
fs.writeFileSync(
  path.join(fixture, 'kimi', 'ws', 'conv-1', 'state.json'),
  JSON.stringify({
    custom: { workspacePath: 'D:/secret/stock-track' },
    messages: [{ role: 'user', content: secret }],
    usage: { inputTokens: 100, outputTokens: 20 }
  })
);
const collected = spawnSync(process.execPath, ['collectors/agent-local-usage.mjs', '--dry-run'], {
  cwd: root,
  encoding: 'utf8',
  env: {
    ...process.env,
    BAROS_KIMI_SESSIONS: path.join(fixture, 'kimi'),
    BAROS_CURSOR_WORKSPACES: path.join(fixture, 'missing-cursor'),
    BAROS_DSH_SESSIONS: path.join(fixture, 'missing-dsh')
  }
});
check('collector exit', collected.status === 0, collected.stderr);
check(
  'collector redacts',
  collected.stdout.includes('stock-track') && !collected.stdout.includes(secret) && !collected.stdout.includes('D:/secret'),
  collected.stdout.slice(0, 400)
);
fs.rmSync(fixture, { recursive: true, force: true });

console.log(JSON.stringify({ failures }, null, 2));
if (failures.length) process.exit(1);
