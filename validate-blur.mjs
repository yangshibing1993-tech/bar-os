import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = process.cwd();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1984, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
await page.evaluate(() => {
  localStorage.removeItem('baros-liquid-glass-settings-v2');
  localStorage.removeItem('baros-custom-background-v1');
});
await page.reload();
await page.locator('[data-design="scenes"]').click();
await page.evaluate(() => {
  applyBoard(activeScene, { items: [{ id: 'main', x: 0, y: 0, size: 'M' }] });
  document.querySelector('#toast').style.display = 'none';
  const canvas = document.createElement('canvas');
  canvas.width = 1920;
  canvas.height = 550;
  const ctx = canvas.getContext('2d');
  for (let y = 0; y < canvas.height; y += 4)
    for (let x = 0; x < canvas.width; x += 4) {
      ctx.fillStyle = (x / 4 + y / 4) % 2 ? '#101010' : '#f4f4f4';
      ctx.fillRect(x, y, 4, 4);
    }
  applyCustomBackground(canvas.toDataURL('image/png'));
  Object.assign(glassSettings, { displacement: 0, warpOpacity: 100, blur: 0 });
  applyGlassSettings();
});
await page.waitForTimeout(350);
const card = page.locator('[data-card="main"]');
const sharp = await card.screenshot({ path: path.join(root, 'previews', 'B-模糊实测-0px.png') });
await page.evaluate(() => {
  glassSettings.blur = 12;
  applyGlassSettings();
});
await page.waitForTimeout(350);
const blurred = await card.screenshot({ path: path.join(root, 'previews', 'B-模糊实测-12px.png') });

async function imageMetrics(buffer) {
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const x = 40,
      y = 145,
      w = Math.min(500, canvas.width - 80),
      h = 80;
    const pixels = ctx.getImageData(x, y, w, h).data;
    const gray = [];
    for (let i = 0; i < pixels.length; i += 4) gray.push(pixels[i] * 0.2126 + pixels[i + 1] * 0.7152 + pixels[i + 2] * 0.0722);
    const mean = gray.reduce((a, b) => a + b, 0) / gray.length;
    const variance = gray.reduce((a, b) => a + (b - mean) ** 2, 0) / gray.length;
    let delta = 0;
    for (let row = 0; row < h; row++) for (let col = 1; col < w; col++) delta += Math.abs(gray[row * w + col] - gray[row * w + col - 1]);
    return { deviation: Math.sqrt(variance), neighborDelta: delta / (h * (w - 1)) };
  }, buffer.toString('base64'));
}
const sharpMetrics = await imageMetrics(sharp);
const blurredMetrics = await imageMetrics(blurred);
await page.evaluate(() => {
  Object.assign(glassSettings, { displacement: 34, warpOpacity: 40, blur: 8 });
  applyGlassSettings();
});
await page.waitForTimeout(350);
await page.locator('#stageWrap').screenshot({ path: path.join(root, 'previews', 'B-玻璃模糊已修复.png') });
const layers = await page.evaluate(() => {
  const card = document.querySelector('[data-card="main"]');
  return {
    backdrop: getComputedStyle(card.querySelector('.glass-warp')).backdropFilter,
    refractionOpacity: getComputedStyle(card.querySelector('.glass-warp')).opacity,
    count: card.querySelectorAll('.glass-warp,.glass-border,.glass-sheen,.glass-active-sheen,.glass-overlight-dark,.glass-overlight-mix')
      .length
  };
});
const ratio = blurredMetrics.neighborDelta / sharpMetrics.neighborDelta;
const ok =
  sharpMetrics.neighborDelta > 20 &&
  blurredMetrics.deviation < sharpMetrics.deviation &&
  ratio < 0.8 &&
  layers.backdrop.includes('blur(8px)') &&
  layers.refractionOpacity === '0.4' &&
  layers.count === 7 &&
  errors.length === 0;
console.log(JSON.stringify({ sharpMetrics, blurredMetrics, ratio, layers, errors, ok }, null, 2));
await browser.close();
if (!ok) process.exit(1);
