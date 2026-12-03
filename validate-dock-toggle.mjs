import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = process.cwd();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 2560, height: 720 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.addInitScript(() => {
  window.__nativeMessages = [];
  window.chrome = {
    webview: {
      postMessage(message) {
        window.__nativeMessages.push(message);
      },
      addEventListener() {}
    }
  };
});
await page.goto(pathToFileURL(path.join(root, 'index.html')).href + '?shell=1');
await page.waitForTimeout(250);

const result = {};
await page.evaluate(() => applyIntegrationPayload({ apps: { explorer: { running: true, active: true, available: true } } }));
result.activeTitle = await page.locator('[data-dock-app="explorer"]').getAttribute('title');
await page.locator('[data-dock-app="explorer"]').click();
result.minimizeToast = await page.locator('#toast').textContent();
result.minimizeMessage = await page.evaluate(() => window.__nativeMessages.at(-1));

await page.evaluate(() => applyIntegrationPayload({ apps: { explorer: { running: true, active: false, available: true } } }));
result.inactiveTitle = await page.locator('[data-dock-app="explorer"]').getAttribute('title');
await page.locator('[data-dock-app="explorer"]').click();
result.restoreToast = await page.locator('#toast').textContent();
result.restoreMessage = await page.evaluate(() => window.__nativeMessages.at(-1));
result.sceneUnchanged = await page.evaluate(() => activeScene === 'render');
result.errors = errors;
result.ok =
  result.activeTitle.includes('点击最小化') &&
  result.minimizeToast.includes('正在最小化') &&
  result.minimizeMessage === 'dock:toggle:explorer' &&
  result.inactiveTitle.includes('点击调入前台') &&
  result.restoreToast.includes('正在启动或切换至') &&
  result.restoreMessage === 'dock:toggle:explorer' &&
  result.sceneUnchanged &&
  errors.length === 0;
console.log(JSON.stringify(result, null, 2));
await browser.close();
if (!result.ok) process.exit(1);
