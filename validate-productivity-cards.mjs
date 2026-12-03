import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = process.cwd();
const output = path.join(root, 'previews', 'productivity-cards');
fs.mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 2560, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.addInitScript(() => {
  window.__nativeMessages = [];
  window.__nativeListeners = [];
  window.chrome = {
    webview: {
      postMessage: (message) => window.__nativeMessages.push(message),
      addEventListener: (type, listener) => {
        if (type === 'message') window.__nativeListeners.push(listener);
      }
    }
  };
});

const now = new Date().toISOString();
const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZrXsAAAAASUVORK5CYII=';
const payload = {
  source: 'native',
  date: '2026-10-28',
  updatedAt: now,
  totalActiveSeconds: 20130,
  current: {
    name: 'Blender',
    process: 'blender',
    title: '* 高配款狗屋 [D:/Design/高配款狗屋.blend] - Blender',
    project: '高配款狗屋',
    projectPath: 'D:/Design/高配款狗屋.blend',
    projectSource: 'Blender 窗口标题',
    tracking: true,
    idleSeconds: 2
  },
  apps: [
    { name: 'Blender', seconds: 7820 },
    { name: 'Cursor', seconds: 5930 },
    { name: 'Kimi', seconds: 3310 },
    { name: 'Tabbit', seconds: 1870 },
    { name: 'QQ 音乐', seconds: 1200 }
  ],
  projects: [
    { name: 'Blender · 高配款狗屋', seconds: 7520 },
    { name: 'Cursor · 长条副屏组件系统', seconds: 5610 },
    { name: 'Kimi · 未分组', seconds: 1280 }
  ],
  mouse: { distancePx: 182640.4, leftClicks: 2841, rightClicks: 427, sampleHz: 30, clickPrecision: '30 Hz 边沿采样 · 快速点击可能漏记' },
  render: {
    configured: true,
    directory: 'D:/Renders/Doghouse',
    fileCount: 148,
    todayCount: 24,
    totalBytes: 1879000000,
    lastWrite: now,
    latest: { name: 'doghouse_0148.png', path: 'D:/Renders/Doghouse/doghouse_0148.png', extension: '.png', thumbnail: pixel },
    error: ''
  }
};
const support = { worktime: ['S', 'M', 'T'], mouse: ['H', 'S', 'M'], shortcuts: ['S', 'M', 'T'], render: ['S', 'M', 'L'] };
const scales = [1, 1.15, 1.3, 1.5, 1.75];
const states = [];

async function showOnly(id, size) {
  await page.evaluate(
    ({ id, size, payload }) => {
      currentLayout = { items: [{ id, x: 0, y: 0, size }] };
      applyBoard('render', currentLayout);
      applyProductivityPayload(structuredClone(payload));
      applyIntegrationPayload({ apps: {}, focusApp: 'blender', media: {} });
    },
    { id, size, payload }
  );
}
async function setScale(scale) {
  await page.evaluate((scale) => {
    fontScale = scale;
    applyTypography();
  }, scale);
  await page.waitForTimeout(35);
}
async function inspect(id, size, scale, viewport) {
  return page.locator(`#sceneDashboard > [data-card="${id}"]`).evaluate(
    (card, meta) => ({
      ...meta,
      requested: Number(card.dataset.fontRequested),
      actual: Number(card.dataset.fontScale),
      issues: cardTypographyIssues(card),
      overflowX: card.scrollWidth - card.clientWidth,
      overflowY: card.scrollHeight - card.clientHeight,
      source: card.dataset.productivitySource || 'native'
    }),
    { id, size, scale, viewport }
  );
}

try {
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href + '?shell=1');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForTimeout(300);

  for (const viewport of [
    { width: 2560, height: 720 },
    { width: 1280, height: 360 }
  ]) {
    await page.setViewportSize(viewport);
    for (const [id, sizes] of Object.entries(support)) {
      for (const size of sizes) {
        await showOnly(id, size);
        for (const scale of scales) {
          await setScale(scale);
          states.push(await inspect(id, size, scale, `${viewport.width}x${viewport.height}`));
        }
      }
    }
  }

  await page.setViewportSize({ width: 2560, height: 720 });
  await page.evaluate((payload) => {
    currentLayout = {
      items: [
        { id: 'worktime', x: 0, y: 0, size: 'M' },
        { id: 'mouse', x: 4, y: 0, size: 'M' },
        { id: 'render', x: 8, y: 0, size: 'M' },
        { id: 'shortcuts', x: 0, y: 2, size: 'M' }
      ]
    };
    applyBoard('render', currentLayout);
    applyProductivityPayload(structuredClone(payload));
    applyIntegrationPayload({ apps: {}, focusApp: 'cursor', media: {} });
    fontScale = 1.5;
    applyTypography();
  }, payload);
  await page.waitForTimeout(100);
  const cursor = await page
    .locator('[data-card="shortcuts"]')
    .evaluate((card) => ({ app: card.dataset.shortcutApp, text: card.textContent }));
  const smallSelector = '[data-card="worktime"] .productivity-row :is(span,b)';
  const fontsBefore = await page
    .locator(smallSelector)
    .evaluateAll((nodes) => nodes.map((node) => Number(parseFloat(getComputedStyle(node).fontSize).toFixed(2))));
  await page.evaluate((payload) => {
    const next = structuredClone(payload);
    next.totalActiveSeconds += 2;
    next.mouse.distancePx += 120;
    next.render.todayCount += 1;
    applyProductivityPayload(next);
  }, payload);
  await page.waitForTimeout(150);
  const fontsAfter = await page
    .locator(smallSelector)
    .evaluateAll((nodes) => nodes.map((node) => Number(parseFloat(getComputedStyle(node).fontSize).toFixed(2))));
  const values = await page.evaluate(() => ({
    total: document.querySelector('[data-work-total]').textContent,
    current: document.querySelector('[data-work-current]').textContent,
    project: document.querySelector('[data-work-project]').textContent,
    distance: document.querySelector('[data-mouse-distance]').textContent,
    renderName: document.querySelector('[data-render-name]').textContent,
    renderState: document.querySelector('.render-latest [data-render-state]').textContent,
    thumbnail: !!document.querySelector('[data-render-preview] img'),
    cardCount: Object.keys(CARD_META).length
  }));
  await page.locator('[data-render-choose]').click();
  await page.locator('[data-render-open]').click();
  const commands = await page.evaluate(() => window.__nativeMessages.filter((message) => message.startsWith('render:')));
  await page.evaluate(() => applyIntegrationPayload({ apps: {}, focusApp: 'blender', media: {} }));
  const blender = await page
    .locator('[data-card="shortcuts"]')
    .evaluate((card) => ({ app: card.dataset.shortcutApp, text: card.textContent }));
  await page.evaluate((payload) => {
    const paused = structuredClone(payload);
    paused.render.lastWrite = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    applyProductivityPayload(paused);
  }, payload);
  const paused = await page
    .locator('[data-card="render"]')
    .evaluate((card) => ({ state: card.dataset.renderState, text: card.textContent }));
  await page.screenshot({ path: path.join(output, 'board-2560x720.png') });
  await showOnly('render', 'L');
  await setScale(1.5);
  await page.locator('[data-card="render"]').screenshot({ path: path.join(output, 'render-L.png') });

  const stableFonts =
    fontsBefore.length > 0 &&
    fontsBefore.length === fontsAfter.length &&
    fontsBefore.every((value, index) => Math.abs(value - fontsAfter[index]) < 0.03);
  const failedStates = states.filter(
    (state) =>
      state.issues.length || state.overflowX > 0 || state.overflowY > 0 || state.requested !== state.scale || state.source !== 'native'
  );
  const checks = {
    states: states.length === 120 && failedStates.length === 0,
    worktime: values.total.includes('5 时') && values.current === 'Blender' && values.project === '高配款狗屋',
    mouse: values.distance.includes('182.8') && values.distance.includes('k px'),
    render: values.renderName === 'doghouse_0148.png' && values.renderState === '最近有输出' && values.thumbnail,
    cursor: cursor.app === 'cursor' && cursor.text.includes('命令面板') && cursor.text.includes('Ctrl Shift P'),
    blender: blender.app === 'blender' && blender.text.includes('渲染静帧') && blender.text.includes('F12'),
    commands: commands.includes('render:choose') && commands.includes('render:open'),
    paused: paused.state === '输出暂停' && !paused.text.includes('%') && !paused.text.includes('渲染失败'),
    stableFonts,
    cardCount: values.cardCount === 20,
    errors: errors.length === 0
  };
  const result = {
    ok: Object.values(checks).every(Boolean),
    checks,
    stateCount: states.length,
    failedStates,
    values,
    commands,
    stableFonts,
    errors
  };
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
} finally {
  await browser.close();
}
