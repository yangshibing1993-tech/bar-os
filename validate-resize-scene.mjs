import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1984, height: 1000 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(pathToFileURL(path.join(process.cwd(), 'index.html')).href);
await page.locator('[data-design="scenes"]').click();
await page.locator('[data-scene="code"]').click();
await page.locator('#boardSettingsBtn').click();
await page.locator('#boardEditBtn').click();
const handle = await page.locator('[data-card="gpu"] .resize-handle').boundingBox();
const x = handle.x + 18,
  y = handle.y + 18;
await page.mouse.click(x, y);
const afterClick = await page.evaluate(() => ({ scene: activeScene, size: document.querySelector('[data-card="gpu"]').dataset.size }));
await page.locator('[data-card="process"] [data-hide]').click();
const grid = await page.locator('#sceneDashboard').boundingBox();
await page.mouse.move(x, y);
await page.mouse.down();
await page.mouse.move(x + (grid.width / 12) * 2.1, y, { steps: 8 });
await page.mouse.up();
const afterDrag = await page.evaluate(() => ({ scene: activeScene, size: document.querySelector('[data-card="gpu"]').dataset.size }));
const result = {
  afterClick,
  afterDrag,
  clickKeepsScene: afterClick.scene === 'code',
  dragKeepsScene: afterDrag.scene === 'code',
  dragResizes: afterDrag.size === 'M',
  errors
};
console.log(JSON.stringify(result, null, 2));
await browser.close();
if (!result.clickKeepsScene || !result.dragKeepsScene || !result.dragResizes || errors.length) process.exit(1);
