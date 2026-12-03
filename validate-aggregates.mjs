import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = process.cwd();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1984, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
await page.locator('[data-design="scenes"]').click();
fs.mkdirSync(path.join(root, 'previews', 'aggregates'), { recursive: true });
const expected = { S: [2, 2], M: [2, 3], X: [2, 4], XL: [3, 4] };
const results = [];
for (const id of ['agents', 'hardware']) {
  for (const size of Object.keys(expected)) {
    const dimensions = await page.evaluate(
      ({ id, size }) => {
        currentLayout = { items: [{ id, x: 0, y: 0, size }] };
        applyBoard('render', currentLayout);
        const rect = rectOf(currentLayout.items[0]);
        return [rect.w, rect.h];
      },
      { id, size }
    );
    const card = page.locator(`[data-card="${id}"]`);
    const metrics = await card.evaluate(
      (node, id) => ({
        id,
        size: node.dataset.size,
        overflowX: node.scrollWidth - node.clientWidth,
        overflowY: node.scrollHeight - node.clientHeight,
        gridColumn: node.style.gridColumn,
        gridRow: node.style.gridRow,
        panels: node.querySelectorAll('.aggregate-panel').length,
        visibleProjects:
          id === 'agents'
            ? [...node.querySelectorAll('.agents-project')].filter((project) => {
                const style = getComputedStyle(project);
                const rect = project.getBoundingClientRect();
                return style.display !== 'none' && rect.width > 0 && rect.height > 0;
              }).length
            : 0,
        text: node.textContent
      }),
      id
    );
    const contentOk =
      id === 'agents'
        ? ['Kimi', 'Cursor', 'DSH', '1.28 M', '864 K', '3.82 M', '¥18.75'].every((value) => metrics.text.includes(value))
        : ['CPU', 'GPU', 'MEM', '24', '96', '42.8', '11.4 / 16 GB'].every((value) => metrics.text.includes(value));
    const projectCountOk = id === 'hardware' || metrics.visibleProjects === (size === 'XL' ? 3 : 1);
    delete metrics.text;
    results.push({ ...metrics, dimensions, contentOk, projectCountOk });
    await card.screenshot({ path: path.join(root, 'previews', 'aggregates', `${id}-${size}.png`) });
  }
}

await page.evaluate(() => {
  currentLayout = { items: [{ id: 'agents', x: 0, y: 0, size: 'M' }] };
  applyBoard('render', currentLayout);
});
await page.locator('[data-agent-select="dsh"]').click();
const focus = await page.locator('.agents-focus').evaluate((node) => ({
  id: node.querySelector('[data-agent-open]').dataset.agentOpen,
  name: node.querySelector('[data-p-name]').textContent,
  path: node.querySelector('[data-p-path]').textContent
}));
const selectionWorks = focus.id === 'dsh' && focus.name.includes('Agent 用量采集器') && focus.path.length > 3;
await page.evaluate(() => {
  const items = [
    { id: 'agents', x: 0, y: 0, size: 'XL' },
    { id: 'hardware', x: 3, y: 0, size: 'XL' },
    { id: 'main', x: 6, y: 0, size: 'XL' }
  ];
  currentLayout = { items };
  applyBoard('render', currentLayout);
});
await page.locator('#toast').evaluate((node) => node.classList.remove('show'));
await page.locator('#stageWrap').screenshot({ path: path.join(root, 'previews', 'B-集合卡片.png') });
const libraryCount = await page.locator('[data-library-card]').count();
const expectedLibraryCount = await page.evaluate(() => Object.keys(CARD_META).length);
const ok =
  results.every(
    (result) =>
      JSON.stringify(result.dimensions) === JSON.stringify(expected[result.size]) &&
      result.overflowX === 0 &&
      result.overflowY === 0 &&
      result.panels === 3 &&
      result.contentOk &&
      result.projectCountOk
  ) &&
  selectionWorks &&
  libraryCount === expectedLibraryCount &&
  errors.length === 0;
console.log(JSON.stringify({ results, focus, selectionWorks, libraryCount, errors, ok }, null, 2));
await browser.close();
if (!ok) process.exit(1);
