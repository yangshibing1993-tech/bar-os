import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = process.cwd();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 2560, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.__nativeMessages = [];
    window.chrome = { webview: { postMessage: (message) => window.__nativeMessages.push(message), addEventListener: () => {} } };
  });
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href + '?shell=1');
  await page.waitForTimeout(500);
  const sceneBefore = await page.evaluate(() => activeScene);
  await page.locator('.scene-brand').click({ button: 'right' });
  await page.keyboard.press('Control+f');
  await page.keyboard.press('Control+m');
  const windowMessages = await page.evaluate(() => window.__nativeMessages.filter((x) => x.startsWith('window:')));
  const sceneAfter = await page.evaluate(() => activeScene);
  await page.locator('#boardSettingsBtn').click();
  const selectTheme = async (theme) => {
    await page.locator('#cardTheme').selectOption(theme);
    await page.waitForTimeout(200);
    return page.evaluate(() => ({
      theme: document.querySelector('#scenes').dataset.theme,
      glassDisplay: getComputedStyle(document.querySelector('.widget-card .glass-warp')).display,
      background: getComputedStyle(document.querySelector('[data-card="main"]')).backgroundColor,
      shadow: getComputedStyle(document.querySelector('[data-card="main"]')).boxShadow,
      glassGroupHidden: document.querySelector('#glassSettingsGroup').hidden,
      capture: window.__nativeMessages.filter((x) => x.startsWith('capture:')).at(-1),
      saved: localStorage.getItem('baros-card-theme-v1')
    }));
  };
  const classic = await selectTheme('classic');
  await page.locator('#boardSettingsClose').click();
  await page.screenshot({ path: path.join(root, 'previews', 'BAROS-theme-classic.png') });
  await page.locator('#boardSettingsBtn').click();
  const relief = await selectTheme('relief');
  await page.locator('#boardSettingsClose').click();
  await page.screenshot({ path: path.join(root, 'previews', 'BAROS-theme-relief.png') });
  await page.locator('#boardSettingsBtn').click();
  const liquid = await selectTheme('liquid');
  const ok =
    sceneBefore === sceneAfter &&
    windowMessages.includes('window:drag-right') &&
    windowMessages.includes('window:fullscreen') &&
    windowMessages.includes('window:minimize') &&
    classic.theme === 'classic' &&
    classic.glassDisplay === 'none' &&
    classic.background === 'rgb(255, 255, 255)' &&
    classic.glassGroupHidden &&
    classic.capture === 'capture:off' &&
    relief.shadow !== 'none' &&
    relief.background === 'rgb(237, 240, 244)' &&
    relief.capture === 'capture:off' &&
    liquid.glassDisplay !== 'none' &&
    liquid.capture === 'capture:on' &&
    liquid.saved === 'liquid' &&
    errors.length === 0;
  console.log(JSON.stringify({ windowMessages, sceneUnchanged: sceneBefore === sceneAfter, classic, relief, liquid, errors, ok }, null, 2));
  if (!ok) process.exitCode = 1;
} finally {
  await browser.close();
}
