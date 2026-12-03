import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';
const root = process.cwd(),
  port = 5191,
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: root,
    stdio: 'ignore'
  });
let browser;
try {
  let payload;
  for (let n = 0; n < 40; n++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/api/agent-usage`);
      if (r.ok) {
        payload = await r.json();
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  if (!payload) throw new Error('usage bridge did not start');
  const bridge = [];
  for (const id of ['kimi', 'cursor', 'dsh']) {
    const r = await fetch(`http://127.0.0.1:${port}/api/open-project?dryRun=1`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agent: id })
    });
    bridge.push({ id, status: r.status, ...(await r.json()) });
  }
  const invalid = await fetch(`http://127.0.0.1:${port}/api/open-project?dryRun=1`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ agent: 'unknown' })
  });
  browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage({ viewport: { width: 1984, height: 1000 } }),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.locator('[data-design="scenes"]').click();
  await page.waitForFunction(() => agentUsage.kimi.project?.path && agentUsage.dsh.project?.path);
  await page.route('**/api/open-project', (route) =>
    route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true }) })
  );
  fs.mkdirSync(path.join(root, 'previews', 'agents'), { recursive: true });
  const variants = [];
  for (const id of ['kimi', 'cursor', 'dsh'])
    for (const size of ['M', 'T']) {
      await page.evaluate(
        ({ id, size }) => {
          currentLayout = { items: [{ id, x: 0, y: 0, size }] };
          applyBoard('render', currentLayout);
        },
        { id, size }
      );
      const card = page.locator(`[data-card="${id}"]`),
        project = card.locator('.agent-project');
      const visible = await project.isVisible();
      await card.locator(size === 'T' ? '[data-project-path]' : '[data-project-open]').click();
      await page.waitForFunction(() => document.querySelector('#toast').textContent.startsWith('已打开'));
      const metrics = await card.evaluate((e) => ({
        id: e.dataset.card,
        size: e.dataset.size,
        x: e.scrollWidth - e.clientWidth,
        y: e.scrollHeight - e.clientHeight,
        name: e.querySelector('[data-project-name]').textContent,
        live: e.querySelector('[data-project-state]').textContent,
        path: e.querySelector('[data-project-path]').textContent,
        visible: getComputedStyle(e.querySelector('.agent-project')).display !== 'none',
        button: getComputedStyle(e.querySelector('[data-project-open]')).display !== 'none'
      }));
      variants.push(metrics);
      await page.locator('#toast').evaluate((e) => {
        e.classList.remove('show');
        e.style.display = 'none';
      });
      await card.screenshot({ path: path.join(root, 'previews', 'agents', `${id}-${size}.png`) });
    }
  await page.evaluate(() => {
    currentLayout = {
      items: [
        { id: 'kimi', x: 0, y: 0, size: 'M' },
        { id: 'cursor', x: 4, y: 0, size: 'M' },
        { id: 'dsh', x: 8, y: 0, size: 'M' },
        { id: 'gpu', x: 0, y: 2, size: 'S' },
        { id: 'cpu', x: 2, y: 2, size: 'S' },
        { id: 'music', x: 4, y: 2, size: 'M' },
        { id: 'process', x: 8, y: 2, size: 'M' }
      ]
    };
    applyBoard('render', currentLayout);
  });
  await page.locator('#stageWrap').screenshot({ path: path.join(root, 'previews', 'B-Agent项目卡片.png') });
  const ok =
    bridge.every((r) => r.status === 200 && r.ok && r.dryRun && r.path.toLowerCase() === payload.agents[r.id].project.path.toLowerCase()) &&
    invalid.status === 400 &&
    variants.every(
      (v) =>
        v.x === 0 &&
        v.y === 0 &&
        v.visible &&
        v.button &&
        v.live === 'LIVE' &&
        v.name === payload.agents[v.id].project.name &&
        v.path.toLowerCase() === payload.agents[v.id].project.path.toLowerCase()
    ) &&
    errors.length === 0;
  console.log(JSON.stringify({ bridge, invalidStatus: invalid.status, variants, errors, ok }, null, 2));
  if (!ok) process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (!server.killed) {
    const exited = once(server, 'exit');
    server.kill();
    await exited;
  }
}
