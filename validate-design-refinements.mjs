import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = process.cwd();
const out = path.join(root, 'previews', 'design-refinements');
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1984, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
await page.locator('[data-design="scenes"]').click();
const settle = async () => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const shot = async (locator, name) => locator.screenshot({ path: path.join(out, name) });
const rgb = (value) => (value.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
const isRgb = (value, expected) => JSON.stringify(rgb(value)) === JSON.stringify(expected);

// White, fixed-contrast component library and editing navigation.
await page.evaluate(() => {
  toggleBoardEdit(true);
  document.querySelector('#boardLibrary').classList.add('open');
});
await settle();
const chrome = await page.evaluate(() => {
  const read = (selector) => {
    const style = getComputedStyle(document.querySelector(selector));
    return { color: style.color, background: style.backgroundColor };
  };
  return {
    library: read('#boardLibrary'),
    libraryTitle: read('.library-item b'),
    libraryDescription: read('.library-item span'),
    libraryButton: read('.library-item'),
    sceneEditor: read('.scene-tab-editor'),
    sceneInput: read('.scene-name-input'),
    sceneDelete: read('.scene-delete'),
    sceneAdd: read('.scene-add')
  };
});
await shot(page.locator('#boardLibrary'), 'component-library.png');
await shot(page.locator('.scene-top'), 'edit-navigation.png');
await page.evaluate(() => {
  document.querySelector('#boardLibrary').classList.remove('open');
  toggleBoardEdit(false);
});

// The process card has one supported size and migrates old saved layouts.
const processResult = await page.evaluate(() => {
  currentLayout = { items: [{ id: 'process', x: 0, y: 0, size: 'M' }] };
  applyBoard('render', currentLayout);
  applyTypography();
  const card = document.querySelector('[data-card="process"]');
  return {
    support: [...SIZE_SUPPORT.process],
    preferred: EXTRA_DEFAULT.process,
    migratedSize: currentLayout.items[0].size,
    dimensions: [rectOf(currentLayout.items[0]).w, rectOf(currentLayout.items[0]).h],
    colors: [...card.querySelectorAll('.process-list span,.process-list b')].map((node) => getComputedStyle(node).color),
    fontIssues: card.dataset.fontIssues,
    resizeHidden: card.querySelector('.resize-handle').hidden
  };
});
await settle();
await shot(page.locator('[data-card="process"]'), 'process-2x2.png');

// Every visible Chinese text run must use a sans-serif stack, never an explicit Song/serif face.
const fonts = await page.evaluate(() => {
  const bad = [];
  const cjk = /[\u3400-\u9fff]/;
  for (const node of document.querySelectorAll('#scenes *')) {
    const direct = [...node.childNodes].some((child) => child.nodeType === Node.TEXT_NODE && cjk.test(child.textContent));
    if (!direct) continue;
    const style = getComputedStyle(node);
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    const family = style.fontFamily;
    if (
      /simsun|nsimsun|宋体/i.test(family) ||
      /(^|,)\s*serif\s*(,|$)/i.test(family) ||
      !/microsoft yahei|pingfang sc|sans-serif/i.test(family)
    ) {
      bad.push({ tag: node.tagName, className: node.className, text: node.textContent.trim().slice(0, 40), family });
    }
  }
  return { bad, mono: getComputedStyle(document.querySelector('.dock-caption b')).fontFamily };
});

// Agent aggregate: alignment, complete-width rules and five-step typography.
const agentResults = [];
for (const scale of [1, 1.15, 1.3, 1.5, 1.75]) {
  for (const size of ['S', 'M', 'X', 'XL']) {
    const result = await page.evaluate(
      ({ scale, size }) => {
        fontScale = scale;
        currentLayout = { items: [{ id: 'agents', x: 0, y: 0, size }] };
        applyBoard('render', currentLayout);
        applyTypography();
        const card = document.querySelector('[data-card="agents"]');
        const head = card.querySelector('.widget-head').getBoundingClientRect();
        const firstPanel = card.querySelector('.agents-panel').getBoundingClientRect();
        const rows = [...card.querySelectorAll('.agents-panel')].map((panel) => {
          const name = panel.querySelector('.agents-name').getBoundingClientRect();
          const quota = panel.querySelector('.agents-quota > b').getBoundingClientRect();
          const numbers = panel.querySelector('.agents-numbers').getBoundingClientRect();
          const meter = panel.querySelector('.agents-meter');
          const summary = panel.querySelector('.agents-summary').getBoundingClientRect();
          return {
            nameTop: name.top,
            quotaTop: quota.top,
            numbersTop: numbers.top,
            numbersRight: numbers.right,
            meterWidth: meter.getBoundingClientRect().width,
            summaryWidth: summary.width,
            meterColumns: getComputedStyle(meter).gridColumn
          };
        });
        return {
          scale,
          size,
          actualScale: Number(card.dataset.fontScale),
          fontIssues: Number(card.dataset.fontIssues),
          overflowX: card.scrollWidth - card.clientWidth,
          overflowY: card.scrollHeight - card.clientHeight,
          headerGap: firstPanel.top - head.bottom,
          previewScale: card.getBoundingClientRect().width / card.offsetWidth,
          rows
        };
      },
      { scale, size }
    );
    agentResults.push(result);
    if (scale === 1.15 || (scale === 1.75 && ['M', 'XL'].includes(size))) {
      await settle();
      await shot(page.locator('[data-card="agents"]'), `agents-${size}-scale-${String(scale).replace('.', '-')}.png`);
    }
  }
}

// Missing daily values must not change the three-column geometry.
const noDaily = await page.evaluate(() => {
  fontScale = 1.15;
  currentLayout = { items: [{ id: 'agents', x: 0, y: 0, size: 'M' }] };
  applyBoard('render', currentLayout);
  const saved = { tokens: agentUsage.kimi.tokens, cost: agentUsage.kimi.cost };
  agentUsage.kimi.tokens = null;
  agentUsage.kimi.cost = null;
  renderAgentsAggregate(document.querySelector('[data-card="agents"]'));
  const panel = document.querySelector('[data-agent-panel="kimi"]');
  const result = {
    columns: getComputedStyle(panel.querySelector('.agents-summary')).gridTemplateColumns,
    planColumns: getComputedStyle(panel.querySelector('.agents-plan')).gridColumn,
    meterColumns: getComputedStyle(panel.querySelector('.agents-meter')).gridColumn
  };
  Object.assign(agentUsage.kimi, saved);
  renderAgentsAggregate(document.querySelector('[data-card="agents"]'));
  return result;
});

// Representative full boards for the professional hierarchy/readability review.
for (const theme of ['liquid', 'classic', 'relief']) {
  await page.evaluate((theme) => {
    fontScale = 1.15;
    cardTheme = theme;
    applyCardTheme();
    currentLayout = {
      items: [
        { id: 'agents', x: 0, y: 0, size: 'XL' },
        { id: 'hardware', x: 3, y: 0, size: 'XL' },
        { id: 'music', x: 6, y: 0, size: 'L' },
        { id: 'process', x: 10, y: 0, size: 'S' },
        { id: 'weather', x: 10, y: 2, size: 'S' }
      ]
    };
    applyBoard('render', currentLayout);
    applyTypography();
    document.querySelector('#toast').classList.remove('show');
  }, theme);
  await settle();
  await shot(page.locator('#stageWrap'), `board-${theme}.png`);
}

const darkEnough = (value, maximum = 40) => rgb(value).every((channel) => channel <= maximum);
const chromeOk =
  isRgb(chrome.library.background, [255, 255, 255]) &&
  darkEnough(chrome.libraryTitle.color) &&
  darkEnough(chrome.libraryDescription.color, 85) &&
  rgb(chrome.libraryButton.background).every((channel) => channel >= 240) &&
  isRgb(chrome.sceneEditor.background, [255, 255, 255]) &&
  isRgb(chrome.sceneInput.background, [255, 255, 255]) &&
  darkEnough(chrome.sceneInput.color) &&
  isRgb(chrome.sceneAdd.background, [255, 255, 255]) &&
  darkEnough(chrome.sceneAdd.color);
const processOk =
  JSON.stringify(processResult.support) === '["S"]' &&
  processResult.preferred === 'S' &&
  processResult.migratedSize === 'S' &&
  JSON.stringify(processResult.dimensions) === '[2,2]' &&
  processResult.colors.every((color) => isRgb(color, [255, 103, 13])) &&
  processResult.fontIssues === '0' &&
  processResult.resizeHidden;
const agentsOk = agentResults.every((result) => {
  const unit = result.previewScale;
  const rowAlignment = result.rows.every(
    (row) =>
      Math.abs(row.nameTop - row.quotaTop) / unit <= 1.6 &&
      Math.abs(row.nameTop - row.numbersTop) / unit <= 1.6 &&
      (result.size === 'S' || Math.abs(row.meterWidth - (row.summaryWidth - 20 * unit)) / unit <= 1.6)
  );
  const rightEdges = result.rows.map((row) => row.numbersRight);
  const alignedRight = (Math.max(...rightEdges) - Math.min(...rightEdges)) / unit <= 1.6;
  return (
    result.fontIssues === 0 &&
    result.overflowX === 0 &&
    result.overflowY === 0 &&
    result.headerGap / unit >= 10 &&
    rowAlignment &&
    alignedRight
  );
});
const ok = chromeOk && processOk && fonts.bad.length === 0 && agentsOk && errors.length === 0;
console.log(
  JSON.stringify({ chrome, chromeOk, process: processResult, processOk, fonts, agentResults, agentsOk, noDaily, errors, ok }, null, 2)
);
await browser.close();
if (!ok) process.exit(1);
