import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = process.cwd();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1984, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const url = pathToFileURL(path.join(root, 'index.html')).href;
await page.goto(url);
await page.evaluate(() => localStorage.removeItem('baros-system-dock-v1'));
await page.reload();
await page.locator('[data-design="scenes"]').click();

const ids = ['kimi', 'cursor', 'blender', 'tabbit', 'wechat', 'wecom', 'qqmusic', 'explorer'];
const initial = await page.locator('[data-dock-app]').evaluateAll((nodes) => nodes.map((node) => node.dataset.dockApp));
const activityRemoved = await page.locator('#systemDockArea').evaluate((node) => !node.textContent.includes('ACTIVITY LOG'));
const sceneBefore = await page.locator('.scene-tab.active').getAttribute('data-scene');
await page.locator('[data-dock-app="explorer"]').click();
const explorerActive = (await page.locator('[data-dock-app="explorer"]').getAttribute('data-state')) === 'running';
const webToast = await page.locator('#toast').textContent();
const webDoesNotFakeLaunch = webToast.includes('Windows 原生版');
const sceneAfterClick = await page.locator('.scene-tab.active').getAttribute('data-scene');
await page.locator('[data-dock-app="wecom"]').click();
const wecomRunning = (await page.locator('[data-dock-app="wecom"]').getAttribute('data-state')) === 'stopped';

await page.locator('#boardSettingsBtn').click();
await page.locator('#boardEditBtn').click();
await page.locator('[data-dock-remove="explorer"]').click();
const removed = (await page.locator('[data-dock-app]').count()) === 7;
await page.locator('#dockAdd').click();
await page.locator('[data-dock-restore="explorer"]').click();
const restored = (await page.locator('[data-dock-app]').count()) === 8;
await page.locator('#dockPickerClose').click();

const kimi = await page.locator('[data-dock-app="kimi"]').boundingBox();
const cursor = await page.locator('[data-dock-app="cursor"]').boundingBox();
await page.mouse.move(kimi.x + kimi.width / 2, kimi.y + kimi.height / 2);
await page.mouse.down();
await page.mouse.move(cursor.x + cursor.width * 0.8, cursor.y + cursor.height / 2, { steps: 12 });
await page.mouse.up();
const reordered = await page.locator('[data-dock-app]').evaluateAll((nodes) => nodes.map((node) => node.dataset.dockApp));
const dragWorks = reordered[0] === 'cursor' && reordered[1] === 'kimi';
const sceneAfterDrag = await page.locator('.scene-tab.active').getAttribute('data-scene');
await page.screenshot({ path: path.join(root, 'previews', 'B-Dock编辑.png') });
await page.locator('#boardSettingsBtn').click();
await page.locator('#boardEditBtn').click();
await page.reload();
await page.locator('[data-design="scenes"]').click();
const persisted = await page.locator('[data-dock-app]').evaluateAll((nodes) => nodes.map((node) => node.dataset.dockApp));
const persistenceWorks = persisted[0] === 'cursor' && persisted[1] === 'kimi';

await page.locator('#boardSettingsBtn').click();
await page.locator('#boardEditBtn').click();
await page.locator('#dockAdd').click();
await page.locator('#dockReset').click();
await page.locator('#dockPickerClose').click();
await page.locator('#boardSettingsBtn').click();
await page.locator('#boardEditBtn').click();
const reset = await page.locator('[data-dock-app]').evaluateAll((nodes) => nodes.map((node) => node.dataset.dockApp));
const metrics = await page.evaluate(() => {
  const stage = document.querySelector('#stage');
  const dock = document.querySelector('#systemDockArea');
  const stageRect = stage.getBoundingClientRect();
  const dockRect = dock.getBoundingClientRect();
  return {
    stageScrollLeft: stage.scrollLeft,
    stageScrollTop: stage.scrollTop,
    dockInsideStage:
      dockRect.left >= stageRect.left &&
      dockRect.right <= stageRect.right &&
      dockRect.top >= stageRect.top &&
      dockRect.bottom <= stageRect.bottom,
    dockX: dock.scrollWidth - dock.clientWidth,
    dockY: dock.scrollHeight - dock.clientHeight,
    count: document.querySelectorAll('[data-dock-app]').length,
    icons: [...document.querySelectorAll('[data-dock-app]')].map((node) => {
      const image = node.querySelector('[data-real-app-icon]');
      return {
        id: node.dataset.dockApp,
        src: image?.getAttribute('src') || null,
        loaded: Boolean(image && image.complete && image.naturalWidth === 256)
      };
    }),
    runtimeFields: Object.values(dockRuntime).every(
      (app) => app.processName && app.action && typeof app.running === 'boolean' && typeof app.active === 'boolean'
    )
  };
});
const temporaryCopiesRemoved = !fs.existsSync(path.join(root, '.app-icon-cache', 'source'));
await page.locator('#stageWrap').screenshot({ path: path.join(root, 'previews', 'B-系统Dock.png') });
await page.evaluate(() => {
  document.querySelector('[data-dock-app="kimi"] [data-real-app-icon]').src = 'assets/icons/__missing__.png';
});
await page.waitForSelector('[data-dock-app="kimi"] .dock-icon svg');
const fallbackWorks = (await page.locator('[data-dock-app="kimi"] .dock-icon svg').count()) === 1;
await page.evaluate(() => renderDock());
const ok =
  JSON.stringify(initial) === JSON.stringify(ids) &&
  activityRemoved &&
  explorerActive &&
  wecomRunning &&
  webDoesNotFakeLaunch &&
  removed &&
  restored &&
  dragWorks &&
  persistenceWorks &&
  JSON.stringify(reset) === JSON.stringify(ids) &&
  sceneBefore === sceneAfterClick &&
  sceneBefore === sceneAfterDrag &&
  metrics.stageScrollLeft === 0 &&
  metrics.stageScrollTop === 0 &&
  metrics.dockInsideStage &&
  metrics.dockX === 0 &&
  metrics.dockY === 0 &&
  metrics.icons.length === 8 &&
  metrics.icons.every((icon) => icon.loaded) &&
  metrics.runtimeFields &&
  temporaryCopiesRemoved &&
  fallbackWorks &&
  errors.length === 0;
console.log(
  JSON.stringify(
    {
      initial,
      activityRemoved,
      explorerActive,
      wecomRunning,
      webDoesNotFakeLaunch,
      removed,
      restored,
      reordered,
      persisted,
      reset,
      sceneBefore,
      sceneAfterClick,
      sceneAfterDrag,
      metrics,
      temporaryCopiesRemoved,
      fallbackWorks,
      errors,
      ok
    },
    null,
    2
  )
);
await browser.close();
if (!ok) process.exit(1);
