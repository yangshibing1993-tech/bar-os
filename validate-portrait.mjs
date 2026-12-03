import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const root = process.cwd(),
  browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1984, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
await page.locator('[data-design="scenes"]').click();
await page.evaluate(() => setScene('render'));
fs.mkdirSync(path.join(root, 'previews', 'portrait'), { recursive: true });
const ids = ['main', 'gpu', 'cpu', 'music', 'process', 'memory', 'network', 'events', 'apps'],
  results = [];
for (const id of ids) {
  await page.evaluate((id) => {
    currentLayout = { items: [{ id, x: 0, y: 0, size: 'T' }] };
    applyBoard('render', currentLayout);
    document.querySelector('#boardLibrary').classList.remove('open');
  }, id);
  const card = page.locator(`[data-card="${id}"]`);
  await card.evaluate((e) => (e.style.animation = 'none'));
  await page.locator('#toast').evaluate((e) => e.classList.remove('show'));
  const metrics = await card.evaluate((e) => {
    const r = e.getBoundingClientRect(),
      detail = e.querySelector('.portrait-detail,.gpu-detail,.music-detail,.main-stats');
    return {
      width: r.width,
      height: r.height,
      overflowX: e.scrollWidth - e.clientWidth,
      overflowY: e.scrollHeight - e.clientHeight,
      detailVisible: !!detail && getComputedStyle(detail).display !== 'none'
    };
  });
  await card.screenshot({ path: path.join(root, 'previews', 'portrait', id + '.png') });
  results.push({ id, ...metrics });
}
await page.evaluate(() => {
  const ids = ['main', 'gpu', 'cpu', 'music', 'process', 'memory'];
  currentLayout = { items: ids.map((id, n) => ({ id, x: n * 2, y: 0, size: 'T' })) };
  applyBoard('render', currentLayout);
});
await page.locator('#stageWrap').screenshot({ path: path.join(root, 'previews', 'B-竖版卡片.png') });
await page.evaluate(() => {
  currentLayout = freshLayout();
  applyBoard('render', currentLayout);
  toggleBoardEdit(true);
});
await page.locator('[data-card="process"] [data-hide]').click();
const handle = await page.locator('[data-card="gpu"] .resize-handle').boundingBox(),
  grid = await page.locator('#sceneDashboard').boundingBox(),
  x = handle.x + 18,
  y = handle.y + 18;
await page.mouse.move(x, y);
await page.mouse.down();
await page.mouse.move(x, y + (grid.height / 4) * 2.1, { steps: 8 });
await page.mouse.up();
const drag = await page.evaluate(() => ({
  scene: activeScene,
  size: document.querySelector('[data-card="gpu"]').dataset.size,
  supported: Object.fromEntries(Object.entries(SIZE_SUPPORT).map(([id, sizes]) => [id, sizes.includes('T')]))
}));
const ok =
  results.every((r) => r.overflowX === 0 && r.overflowY === 0 && r.detailVisible && Math.abs(r.width / r.height - 304 / 398) < 0.02) &&
  drag.scene === 'render' &&
  drag.size === 'T' &&
  ids.every((id) => drag.supported[id]) &&
  errors.length === 0;
console.log(JSON.stringify({ variants: results, drag, errors, ok }, null, 2));
await browser.close();
if (!ok) process.exit(1);
