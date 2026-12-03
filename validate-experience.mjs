import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = process.cwd();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const url = pathToFileURL(path.join(root, 'index.html')).href;
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1984, height: 1000 }, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(url);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('baros-grid-layouts-v3', JSON.stringify({ render: { items: [{ id: 'main', x: 0, y: 0, size: 'M' }] } }));
  });
  await page.reload();
  await page.locator('[data-design="scenes"]').click();
  await page.locator('#boardSettingsBtn').click();
  await page.locator('#addWidgetBtn').click();
  const library = page.locator('#boardLibrary');
  await library.locator('[data-library-card="gpu"]').click();
  const openAfterFirst = await library.evaluate((node) => node.classList.contains('open'));
  await library.locator('[data-library-card="cpu"]').click();
  const openAfterSecond = await library.evaluate((node) => node.classList.contains('open'));
  const addedCount = await page.locator('#sceneDashboard > .widget-card').count();
  await page.locator('#libraryClose').click();

  await page.evaluate(() => {
    currentLayout = {
      items: [
        { id: 'kimi', x: 0, y: 0, size: 'T' },
        { id: 'agents', x: 2, y: 0, size: 'XL' }
      ]
    };
    applyBoard('render', currentLayout);
    applyTypography();
  });
  await page.locator('#boardSettingsBtn').click();
  const presets = {};
  for (const name of ['daylight', 'midnight', 'contrast']) {
    await page.locator(`[data-text-preset="${name}"]`).click();
    presets[name] = await page.evaluate(() => ({
      tokenLabel: getComputedStyle(document.querySelector('[data-card="kimi"] [data-agent-tokens-label]')).color,
      tokenValue: getComputedStyle(document.querySelector('[data-card="kimi"] [data-agent-tokens]')).color,
      aggregateLabel: getComputedStyle(document.querySelector('[data-card="agents"] .agents-numbers small')).color,
      project: getComputedStyle(document.querySelector('[data-card="agents"] .agents-project-name')).color,
      active: document.querySelectorAll('[data-text-preset].active').length,
      saved: JSON.parse(localStorage.getItem('baros-text-colors-v1'))
    }));
  }
  await page.locator('[data-text-preset="daylight"]').click();
  await page.locator('#boardSettingsClose').click();

  const variants = await page.evaluate(() => {
    const result = [];
    for (const id of Object.keys(CARD_META)) {
      for (const size of SIZE_SUPPORT[id]) {
        currentLayout = { items: [{ id, x: 0, y: 0, size }] };
        applyBoard('render', currentLayout);
        fontScale = 1.3;
        applyTypography();
        const card = document.querySelector(`#sceneDashboard > [data-card="${id}"]`);
        result.push({
          id,
          size,
          scale: Number(card.dataset.fontScale),
          clamped: card.dataset.fontClamped === 'true',
          x: card.scrollWidth - card.clientWidth,
          y: card.scrollHeight - card.clientHeight
        });
      }
    }
    return result;
  });
  await page.evaluate(() => {
    currentLayout = { items: [{ id: 'main', x: 0, y: 0, size: 'L' }] };
    applyBoard('render', currentLayout);
    fontScale = 1;
    applyTypography();
  });
  const compact = await page.evaluate(() => ({
    title: parseFloat(getComputedStyle(document.querySelector('[data-card="main"] .widget-title')).fontSize),
    reading: parseFloat(getComputedStyle(document.querySelector('[data-card="main"] .main-stat b')).fontSize)
  }));
  await page.locator('#boardSettingsBtn').click();
  await page.locator('[data-font-scale="1.3"]').click();
  const large = await page.evaluate(() => ({
    title: parseFloat(getComputedStyle(document.querySelector('[data-card="main"] .widget-title')).fontSize),
    reading: parseFloat(getComputedStyle(document.querySelector('[data-card="main"] .main-stat b')).fontSize),
    saved: JSON.parse(localStorage.getItem('baros-typography-v1'))
  }));
  await page.reload();
  const persistedFont = await page.evaluate(() => fontScale);
  const boardBounds = await page.evaluate(() => ({
    stageX: document.querySelector('#stage').scrollWidth - document.querySelector('#stage').clientWidth,
    stageY: document.querySelector('#stage').scrollHeight - document.querySelector('#stage').clientHeight,
    dashboardX: document.querySelector('#sceneDashboard').scrollWidth - document.querySelector('#sceneDashboard').clientWidth,
    dashboardY: document.querySelector('#sceneDashboard').scrollHeight - document.querySelector('#sceneDashboard').clientHeight
  }));
  await page.close();

  const native = await browser.newPage({ viewport: { width: 1920, height: 550 } });
  native.on('pageerror', (error) => errors.push(error.message));
  await native.addInitScript(() => {
    window.__nativeMessages = [];
    window.__nativeListeners = [];
    window.chrome = {
      webview: {
        postMessage(message) {
          window.__nativeMessages.push(message);
        },
        addEventListener(type, callback) {
          if (type === 'message') window.__nativeListeners.push(callback);
        }
      }
    };
  });
  await native.goto(url + '?shell=1');
  await native.evaluate(() => {
    currentLayout = {
      items: [
        { id: 'music', x: 0, y: 0, size: 'M' },
        { id: 'cursor', x: 4, y: 0, size: 'M' }
      ]
    };
    applyBoard('render', currentLayout);
    applyIntegrationPayload({
      apps: { qqmusic: { running: true, active: false, available: true }, cursor: { running: true, active: true, available: true } },
      media: { running: true, connected: true, title: 'All Because of Love', artist: 'Cleo Sol', source: 'LIVE · test snapshot' }
    });
  });
  await native.locator('[data-media-command="previous"]').click();
  await native.locator('[data-media-command="playpause"]').click();
  await native.locator('[data-media-command="next"]').click();
  await native.locator('[data-dock-app="kimi"]').click();
  await native.locator('[data-card="cursor"] [data-project-open]').click();
  const nativeResult = await native.evaluate(() => ({
    messages: window.__nativeMessages.filter((message) => /^(media|dock|project):/.test(message)),
    title: document.querySelector('[data-media-title]').textContent,
    artist: document.querySelector('[data-media-artist]').textContent,
    times: document.querySelector('[data-media-times]').textContent,
    dockLive: document.querySelector('#dockCount').textContent,
    cursorState: document.querySelector('[data-dock-app="cursor"]').dataset.state
  }));

  const expectedPreset = {
    daylight: ['rgb(51, 51, 51)', 'rgb(36, 35, 39)'],
    midnight: ['rgb(194, 203, 217)', 'rgb(232, 237, 245)'],
    contrast: ['rgb(26, 37, 64)', 'rgb(5, 8, 16)']
  };
  const presetsOk = Object.entries(expectedPreset).every(
    ([name, colors]) =>
      presets[name].tokenLabel === colors[0] &&
      presets[name].tokenValue === colors[1] &&
      presets[name].aggregateLabel === colors[0] &&
      presets[name].active === 1
  );
  const expectedMessages = ['media:previous', 'media:playpause', 'media:next', 'dock:toggle:kimi', 'project:launch:cursor'];
  const nativeOk =
    expectedMessages.every((message) => nativeResult.messages.includes(message)) &&
    nativeResult.title === 'All Because of Love' &&
    nativeResult.artist === 'Cleo Sol' &&
    nativeResult.times === '--:----:--' &&
    nativeResult.dockLive.includes('LIVE') &&
    nativeResult.cursorState === 'active';
  const ok =
    openAfterFirst &&
    openAfterSecond &&
    addedCount === 3 &&
    presetsOk &&
    variants.every((item) => item.x <= 2 && item.y <= 2) &&
    large.title > compact.title &&
    large.reading === compact.reading &&
    large.saved === 1.3 &&
    persistedFont === 1.3 &&
    Object.values(boardBounds).every((value) => value <= 2) &&
    nativeOk &&
    errors.length === 0;
  console.log(
    JSON.stringify(
      {
        batchAdd: { openAfterFirst, openAfterSecond, addedCount },
        presets,
        variants,
        typography: { compact, large, persistedFont, boardBounds },
        nativeResult,
        errors,
        ok
      },
      null,
      2
    )
  );
  if (!ok) process.exitCode = 1;
} finally {
  await browser.close();
}
