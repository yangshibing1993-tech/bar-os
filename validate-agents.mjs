import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const root = process.cwd(),
  browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1984, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
await page.locator('[data-design="scenes"]').click();
await page.evaluate(() => {
  currentLayout = freshLayout();
  applyBoard('render', currentLayout);
});
await page.locator('#boardSettingsBtn').click();
await page.locator('#addWidgetBtn').click();
const library = {
  count: await page.locator('[data-library-card]').count(),
  added: await page.locator('[data-library-card][data-added="true"]').count(),
  agents: await page.locator('[data-library-card="kimi"],[data-library-card="cursor"],[data-library-card="dsh"]').count()
};
await page.locator('#boardLibrary').screenshot({ path: path.join(root, 'previews', '组件库.png') });
await page.locator('#libraryClose').click();
fs.mkdirSync(path.join(root, 'previews', 'agents'), { recursive: true });
const results = [];
for (const id of ['kimi', 'cursor', 'dsh'])
  for (const size of ['H', 'V']) {
    await page.evaluate(
      ({ id, size }) => {
        currentLayout = { items: [{ id, x: 0, y: 0, size }] };
        applyBoard('render', currentLayout);
      },
      { id, size }
    );
    const card = page.locator(`[data-card="${id}"]`),
      metrics = await card.evaluate((e) => ({
        x: e.scrollWidth - e.clientWidth,
        y: e.scrollHeight - e.clientHeight,
        status: e.querySelector('[data-agent-status]').textContent,
        tokens: e.querySelector('[data-agent-tokens]').textContent
      }));
    if (size === 'V') await card.screenshot({ path: path.join(root, 'previews', 'agents', id + '.png') });
    results.push({ id, size, ...metrics });
  }
await page.evaluate(() => {
  const items = [
    { id: 'main', x: 0, y: 0, size: 'L' },
    { id: 'kimi', x: 4, y: 0, size: 'V' },
    { id: 'cursor', x: 6, y: 0, size: 'V' },
    { id: 'dsh', x: 8, y: 0, size: 'V' },
    { id: 'memory', x: 10, y: 0, size: 'T' }
  ];
  currentLayout = { items };
  applyBoard('render', currentLayout);
});
await page.locator('#stageWrap').screenshot({ path: path.join(root, 'previews', 'B-Agent额度卡片.png') });
await page.evaluate(() => {
  currentLayout = freshLayout();
  applyBoard('render', currentLayout);
  toggleBoardEdit(true);
});
await page.locator('[data-card="gpu"] [data-hide]').click();
await page.locator('#boardSettingsBtn').click();
await page.locator('#addWidgetBtn').click();
await page.locator('[data-library-card="kimi"]').click();
const added = (await page.locator('[data-card="kimi"]').count()) === 1;
await page.locator('#libraryClose').click();
await page.locator('#boardSettingsBtn').click();
await page.locator('#addWidgetBtn').click();
const markedAdded = (await page.locator('[data-library-card="kimi"]').getAttribute('data-added')) === 'true';
await page.locator('#libraryClose').click();
await page.locator('[data-card="kimi"] [data-hide]').click();
await page.locator('#boardSettingsBtn').click();
await page.locator('#addWidgetBtn').click();
const restored = (await page.locator('[data-library-card="kimi"]').getAttribute('data-added')) === 'false';
const { expectedLibraryCount, expectedDefaultCount } = await page.evaluate(() => ({
  expectedLibraryCount: Object.keys(CARD_META).length,
  expectedDefaultCount: DEFAULT_ITEMS.length
}));
const ok =
  library.count === expectedLibraryCount &&
  library.added === expectedDefaultCount &&
  library.agents === 3 &&
  results.every((r) => r.x === 0 && r.y === 0 && r.status === 'DEMO' && r.tokens !== '--') &&
  added &&
  markedAdded &&
  restored &&
  errors.length === 0;
console.log(JSON.stringify({ library, variants: results, addHideRestore: { added, markedAdded, restored }, errors, ok }, null, 2));
await browser.close();
if (!ok) process.exit(1);
