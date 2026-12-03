import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chromium } from 'playwright-core';
const root = process.cwd(),
  port = 5187,
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: root,
    stdio: 'inherit'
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
  browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage({ viewport: { width: 1984, height: 1000 } }),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.locator('[data-design="scenes"]').click();
  await page.evaluate(() => {
    currentLayout = { items: [{ id: 'kimi', x: 0, y: 0, size: 'T' }] };
    applyBoard('render', currentLayout);
  });
  await page.route('**/api/agent-usage', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ agents: { kimi: { connected: true, tokens: '9.99 M', source: '实时测试数据' } } })
    })
  );
  await page.evaluate(() => refreshAgentUsage());
  const live = await page.locator('[data-card="kimi"]').evaluate((e) => ({
    status: e.querySelector('[data-agent-status]').textContent,
    tokens: e.querySelector('[data-agent-tokens]').textContent,
    source: e.querySelector('[data-agent-source]').textContent
  }));
  const kimi = payload.agents.kimi,
    kimiContract = kimi.connected
      ? Number.isFinite(kimi.used) && kimi.source.includes('Kimi Coding usages') && kimi.tokens === '--'
      : kimi.configured === false && kimi.quotaDisplay === '--';
  const result = {
    bridgeAgents: Object.keys(payload.agents),
    kimiConnected: kimi.connected,
    kimiSource: kimi.source,
    live,
    errors,
    ok:
      Object.keys(payload.agents).length === 3 && kimiContract && live.status === 'LIVE' && live.tokens === '9.99 M' && errors.length === 0
  };
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (server.exitCode === null && server.signalCode === null) {
    const exited = once(server, 'exit');
    server.kill();
    await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 1500))]);
  }
}
