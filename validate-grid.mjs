import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const root = process.cwd(),
  browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1984, height: 1000 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
await page.locator('[data-design="scenes"]').click();
await page.evaluate(() => setScene('render'));
fs.mkdirSync(path.join(root, 'previews', 'variants'), { recursive: true });
const results = [];
for (const [id, size, file] of [
  ['main', 'M', 'Blender-M'],
  ['main', 'XL', 'Blender-XL'],
  ['gpu', 'S', 'GPU-S'],
  ['gpu', 'M', 'GPU-M'],
  ['gpu', 'L', 'GPU-L'],
  ['music', 'S', 'Music-S'],
  ['music', 'W', 'Music-W'],
  ['music', 'L', 'Music-L']
]) {
  await page.evaluate(
    ({ id, size }) => {
      currentLayout = { items: [{ id, x: 0, y: 0, size }] };
      applyBoard('render', currentLayout);
      $('#boardLibrary').classList.remove('open');
    },
    { id, size }
  );
  const card = page.locator(`[data-card="${id}"]`);
  await card.evaluate((e) => {
    e.style.animation = 'none';
  });
  await page.locator('#toast').evaluate((e) => (e.style.display = 'none'));
  const overflow = await card.evaluate((e) => ({ x: e.scrollWidth - e.clientWidth, y: e.scrollHeight - e.clientHeight }));
  const visible = await card.isVisible();
  await card.screenshot({ path: path.join(root, 'previews', 'variants', file + '.png') });
  results.push({ id, size, visible, overflow });
}
await page.evaluate(() => {
  currentLayout = freshLayout();
  applyBoard('render', currentLayout);
  toggleBoardEdit(true);
});
const before = await page.locator('[data-card="gpu"]').getAttribute('data-size');
await page.locator('[data-card="process"] [data-hide]').click();
await page.locator('[data-card="gpu"] [data-size]').evaluate((e) => (e.style.display = 'block'));
await page.locator('[data-card="gpu"] [data-size]').click();
const after = await page.locator('[data-card="gpu"]').getAttribute('data-size');
await page.keyboard.press('Control+z');
await page.waitForTimeout(150);
const gpuCount = await page.locator('[data-card="gpu"]').count();
const undone = gpuCount ? await page.locator('[data-card="gpu"]').getAttribute('data-size') : null;
const diagnostic = await page.evaluate(() => ({
  editing: boardEditing,
  design: currentDesign,
  undo: undoLayout,
  current: currentLayout,
  html: document.querySelector('#sceneDashboard').innerHTML.slice(0, 300)
}));
await page.reload();
const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('baros-grid-layouts-v3') || '{}'));
console.log(
  JSON.stringify(
    {
      variants: results,
      resize: { before, after, undone },
      undoWorked: after !== undone && undone === before,
      persistenceKeyExists: !!persisted.render,
      diagnostic,
      errors
    },
    null,
    2
  )
);
await browser.close();
