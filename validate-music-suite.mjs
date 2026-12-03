import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = process.cwd();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const errors = [];
const variants = [];
const output = path.join(root, 'previews', 'music-suite');
fs.mkdirSync(output, { recursive: true });
try {
  const page = await browser.newPage({ viewport: { width: 1984, height: 1000 }, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('[data-design="scenes"]').click();
  for (const id of ['music', 'discover', 'albumwall', 'playtime']) {
    for (const size of ['S', 'M', 'L']) {
      await page.evaluate(
        ({ id, size }) => {
          currentLayout = { items: [{ id, x: 0, y: 0, size }] };
          applyBoard('render', currentLayout);
          fontScale = 1.15;
          applyTypography();
        },
        { id, size }
      );
      await page.waitForTimeout(60);
      const card = page.locator(`#sceneDashboard > [data-card="${id}"]`);
      const metrics = await card.evaluate((node) => ({
        x: node.scrollWidth - node.clientWidth,
        y: node.scrollHeight - node.clientHeight,
        fontScale: Number(node.dataset.fontScale),
        visible: node.getBoundingClientRect().width > 0
      }));
      variants.push({ id, size, ...metrics });
      await card.screenshot({ path: path.join(output, `${id}-${size}.png`) });
    }
  }

  await page.evaluate(() => {
    currentLayout = { items: [{ id: 'music', x: 0, y: 0, size: 'S' }] };
    applyBoard('render', currentLayout);
  });
  const beforeTrack = await page.locator('[data-media-title]').textContent();
  await page.locator('[data-media-command="next"]').click();
  const afterTrack = await page.locator('[data-media-title]').textContent();
  await page.locator('[data-media-command="playpause"]').click();
  const paused = await page.locator('[data-card="music"]').getAttribute('data-playing');
  const progress = await page.locator('[data-media-progress]').boundingBox();
  await page.mouse.click(progress.x + progress.width * 0.7, progress.y + progress.height / 2);
  const seeked = Number(await page.locator('[data-media-progress]').getAttribute('aria-valuenow')) > 55;

  await page.evaluate(() => {
    currentLayout = { items: [{ id: 'discover', x: 0, y: 0, size: 'M' }] };
    applyBoard('render', currentLayout);
  });
  const beforeRecommendation = await page.locator('[data-discover-title]').textContent();
  await page.locator('[data-discover-refresh]').click();
  const afterRecommendation = await page.locator('[data-discover-title]').textContent();
  const recommendationRows = await page.locator('[data-discover-list] li').count();

  await page.evaluate(() => {
    currentLayout = { items: [{ id: 'albumwall', x: 0, y: 0, size: 'M' }] };
    applyBoard('render', currentLayout);
  });
  const albumEmpty = await page.locator('[data-card="albumwall"]').textContent();
  const albumSelected = albumEmpty.includes('今天还没有有效播放');

  await page.evaluate(() => {
    currentLayout = { items: [{ id: 'playtime', x: 0, y: 0, size: 'L' }] };
    applyBoard('render', currentLayout);
  });
  await page.locator('[data-badge-detail]').first().click();
  const badgeToast = await page.locator('#toast').textContent();

  const boards = {};
  for (const theme of ['liquid', 'classic', 'relief']) {
    await page.evaluate((theme) => {
      cardTheme = theme;
      applyCardTheme();
      currentLayout = {
        items: [
          { id: 'music', x: 0, y: 0, size: 'L' },
          { id: 'discover', x: 4, y: 0, size: 'M' },
          { id: 'albumwall', x: 8, y: 0, size: 'M' },
          { id: 'playtime', x: 4, y: 2, size: 'M' }
        ]
      };
      applyBoard('render', currentLayout);
      fontScale = 1.15;
      applyTypography();
    }, theme);
    await page.waitForTimeout(150);
    await page.locator('#scenes').screenshot({ path: path.join(output, `board-${theme}.png`) });
    boards[theme] = await page
      .locator('#sceneDashboard > .widget-card')
      .evaluateAll((cards) =>
        cards.map((card) => ({ id: card.dataset.card, x: card.scrollWidth - card.clientWidth, y: card.scrollHeight - card.clientHeight }))
      );
  }

  const native = await browser.newPage({ viewport: { width: 2560, height: 720 } });
  native.on('pageerror', (error) => errors.push(error.message));
  await native.addInitScript(() => {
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
  await native.goto(pathToFileURL(path.join(root, 'index.html')).href + '?shell=1');
  await native.evaluate(() => {
    currentLayout = { items: [{ id: 'music', x: 0, y: 0, size: 'M' }] };
    applyBoard('render', currentLayout);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 8;
    const context = canvas.getContext('2d');
    context.fillStyle = '#287dcc';
    context.fillRect(0, 0, 8, 8);
    applyIntegrationPayload({
      apps: {},
      media: {
        running: true,
        connected: true,
        playing: true,
        title: 'All Because of Love',
        artist: 'Cleo Sol',
        album: 'Heaven',
        cover: canvas.toDataURL('image/png'),
        position: 60,
        duration: 240,
        seekable: true,
        sampledAt: new Date().toISOString(),
        source: 'LIVE · Windows SMTC · test snapshot'
      }
    });
  });
  await native.locator('[data-media-command="next"]').click();
  const nativeProgress = await native.locator('[data-media-progress]').boundingBox();
  await native.mouse.click(nativeProgress.x + nativeProgress.width * 0.75, nativeProgress.y + nativeProgress.height / 2);
  const nativeResult = await native.evaluate(() => ({
    title: document.querySelector('[data-media-title]').textContent,
    album: document.querySelector('[data-media-album]').textContent,
    times: document.querySelector('[data-media-times]').textContent,
    disabled: document.querySelector('[data-media-progress]').getAttribute('aria-disabled'),
    cover: document.querySelector('[data-media-cover] img')?.src.startsWith('data:image/png;base64,'),
    progress: Number(document.querySelector('[data-media-progress]').getAttribute('aria-valuenow')),
    messages: window.__nativeMessages.filter((message) => message.startsWith('media:'))
  }));

  const interactions = {
    trackChanged: beforeTrack !== afterTrack,
    paused: paused === 'false',
    seeked,
    recommendationChanged: beforeRecommendation !== afterRecommendation,
    recommendationRows,
    albumSelected,
    badgeToast
  };
  const ok =
    variants.every((item) => item.visible && item.x <= 2 && item.y <= 2) &&
    Object.values(boards)
      .flat()
      .every((item) => item.x <= 2 && item.y <= 2) &&
    interactions.trackChanged &&
    interactions.paused &&
    interactions.seeked &&
    interactions.recommendationChanged &&
    interactions.recommendationRows === 4 &&
    interactions.albumSelected === true &&
    badgeToast.includes('0 分钟') &&
    nativeResult.title === 'All Because of Love' &&
    nativeResult.album === 'Heaven' &&
    nativeResult.times === '03:0004:00' &&
    nativeResult.disabled === 'false' &&
    nativeResult.cover === true &&
    nativeResult.progress === 75 &&
    nativeResult.messages.includes('media:next') &&
    nativeResult.messages.includes('media:seek:180.000') &&
    errors.length === 0;
  console.log(JSON.stringify({ variants, interactions, boards, nativeResult, errors, ok }, null, 2));
  if (!ok) process.exitCode = 1;
} finally {
  await browser.close();
}
