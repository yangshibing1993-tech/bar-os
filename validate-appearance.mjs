import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = process.cwd();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1984, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const url = pathToFileURL(path.join(root, 'index.html')).href;
  await page.goto(url);
  await page.evaluate(() => {
    localStorage.removeItem('baros-liquid-glass-settings-v2');
    localStorage.removeItem('baros-text-colors-v1');
  });
  await page.reload();
  await page.locator('[data-design="scenes"]').click();
  await page.evaluate(() => {
    currentLayout = {
      items: [
        { id: 'main', x: 0, y: 0, size: 'M' },
        { id: 'cpu', x: 4, y: 0, size: 'M' },
        { id: 'music', x: 8, y: 0, size: 'M' }
      ]
    };
    applyBoard('render', currentLayout);
  });
  const setColor = async (id, value) =>
    page.locator('#' + id).evaluate((el, color) => {
      el.value = color;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);
  await setColor('textTitleColor', '#123456');
  await setColor('textBodyColor', '#654321');
  await setColor('textMutedColor', '#336699');
  await setColor('textSubtleColor', '#795548');
  await setColor('textHeaderColor', '#004d40');
  await setColor('textDarkColor', '#fedcba');
  await page.waitForTimeout(250);
  const colors = await page.evaluate(() => ({
    title: getComputedStyle(document.querySelector('[data-card="main"] .widget-title')).color,
    body: getComputedStyle(document.querySelector('[data-card="main"] .main-stat b')).color,
    muted: getComputedStyle(document.querySelector('[data-card="main"] .main-widget-desc')).color,
    subtle: getComputedStyle(
      document.querySelector('[data-card="main"] .main-stat small') || document.querySelector('[data-card="cpu"] .telemetry-value small')
    ).color,
    header: getComputedStyle(document.querySelector('.scene-tab.active')).color,
    dock: getComputedStyle(document.querySelector('.dock-caption b')).color,
    dark: getComputedStyle(document.querySelector('[data-card="music"] .widget-title')).color,
    darkMuted: getComputedStyle(document.querySelector('[data-card="music"] .music-artist')).color,
    saved: JSON.parse(localStorage.getItem('baros-text-colors-v1'))
  }));
  await page.reload();
  await page.locator('[data-design="scenes"]').click();
  const persisted = await page.evaluate(() => ({
    title: document.querySelector('#textTitleColor').value,
    body: document.querySelector('#textBodyColor').value,
    muted: document.querySelector('#textMutedColor').value,
    subtle: document.querySelector('#textSubtleColor').value,
    header: document.querySelector('#textHeaderColor').value,
    dark: document.querySelector('#textDarkColor').value
  }));
  await page.locator('#boardSettingsBtn').click();
  await page.locator('#glassTransparent').check();
  const transparent = await page.evaluate(() => ({
    sceneClass: document.querySelector('#scenes').classList.contains('glass-transparent'),
    bodyClass: document.body.classList.contains('glass-overlay-preview'),
    sceneBackground: getComputedStyle(document.querySelector('.scene-body')).backgroundColor,
    backdropDisplay: getComputedStyle(document.querySelector('.scene-body'), '::before').display,
    rootBackground: getComputedStyle(document.documentElement).backgroundColor,
    blur: getComputedStyle(document.querySelector('[data-card="main"] .glass-warp')).backdropFilter,
    saved: JSON.parse(localStorage.getItem('baros-liquid-glass-settings-v2')).transparent
  }));
  await page.locator('#stageWrap').screenshot({ path: path.join(root, 'previews', 'B-文字配色与透明设置.png') });
  await page.locator('#textColorReset').click();
  const reset = await page.evaluate(() => ({
    title: document.querySelector('#textTitleColor').value,
    body: document.querySelector('#textBodyColor').value,
    muted: document.querySelector('#textMutedColor').value,
    subtle: document.querySelector('#textSubtleColor').value,
    header: document.querySelector('#textHeaderColor').value,
    dark: document.querySelector('#textDarkColor').value,
    transparent: document.querySelector('#glassTransparent').checked
  }));
  await page.locator('#glassTransparent').uncheck();
  const restored = await page.evaluate(() => ({
    sceneClass: document.querySelector('#scenes').classList.contains('glass-transparent'),
    backdropDisplay: getComputedStyle(document.querySelector('.scene-body'), '::before').display
  }));
  const ok =
    colors.title === 'rgb(18, 52, 86)' &&
    colors.body === 'rgb(101, 67, 33)' &&
    colors.muted === 'rgb(51, 102, 153)' &&
    colors.subtle === 'rgb(121, 85, 72)' &&
    colors.header === 'rgb(0, 77, 64)' &&
    colors.dock === 'rgb(0, 77, 64)' &&
    colors.dark === 'rgb(254, 220, 186)' &&
    colors.darkMuted === 'rgb(254, 220, 186)' &&
    colors.saved.body === '#654321' &&
    colors.saved.subtle === '#795548' &&
    colors.saved.header === '#004d40' &&
    persisted.title === '#123456' &&
    persisted.body === '#654321' &&
    persisted.muted === '#336699' &&
    persisted.subtle === '#795548' &&
    persisted.header === '#004d40' &&
    persisted.dark === '#fedcba' &&
    transparent.sceneClass &&
    transparent.bodyClass &&
    transparent.sceneBackground === 'rgba(0, 0, 0, 0)' &&
    transparent.backdropDisplay === 'none' &&
    transparent.rootBackground === 'rgba(0, 0, 0, 0)' &&
    transparent.blur.includes('blur(6px)') &&
    transparent.saved &&
    reset.title === '#1a191b' &&
    reset.body === '#242327' &&
    reset.muted === '#333333' &&
    reset.subtle === '#666666' &&
    reset.header === '#1a191b' &&
    reset.dark === '#f5f5f5' &&
    reset.transparent &&
    !restored.sceneClass &&
    restored.backdropDisplay !== 'none' &&
    errors.length === 0;
  console.log(JSON.stringify({ colors, persisted, transparent, reset, restored, errors, ok }, null, 2));
  if (!ok) process.exitCode = 1;
} finally {
  await browser.close();
}
