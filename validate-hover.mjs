import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.join(root, pathname === '/' ? 'index.html' : pathname);
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    res.end(await readFile(file));
  } catch {
    res.statusCode = 404;
    res.end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1984, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(() => localStorage.removeItem('baros-liquid-glass-settings-v2'));
  await page.reload();
  await page.locator('[data-design="scenes"]').click();
  await page.evaluate(() => {
    applyBoard(activeScene, { items: [{ id: 'main', x: 0, y: 0, size: 'M' }] });
    document.querySelector('#toast').style.display = 'none';
    const canvas = document.createElement('canvas');
    canvas.width = 1920;
    canvas.height = 550;
    const ctx = canvas.getContext('2d');
    for (let x = 0; x < canvas.width; x += 48) {
      ctx.fillStyle = ['#ed225d', '#12bde9', '#ffe04b', '#222'][Math.floor(x / 48) % 4];
      ctx.fillRect(x, 0, 48, canvas.height);
    }
    ctx.fillStyle = '#fff';
    for (let y = 20; y < canvas.height; y += 80) for (let x = 20; x < canvas.width; x += 80) ctx.fillRect(x, y, 24, 24);
    applyCustomBackground(canvas.toDataURL('image/png'));
    Object.assign(glassSettings, { blur: 6, saturation: 140, warpOpacity: 100, displacement: 70, aberration: 2, elasticity: 0.15 });
    applyGlassSettings();
  });
  const card = page.locator('[data-card="main"]');
  const readState = () =>
    card.evaluate((el) => {
      const warp = el.querySelector('.glass-warp');
      return {
        filter: getComputedStyle(warp).filter,
        backdrop: getComputedStyle(warp).backdropFilter,
        opacity: getComputedStyle(warp).opacity,
        transform: getComputedStyle(warp).transform,
        cardTransform: getComputedStyle(el).transform,
        sheen: getComputedStyle(el.querySelector('.glass-sheen')).opacity,
        rect: {
          x: el.getBoundingClientRect().x,
          y: el.getBoundingClientRect().y,
          width: el.getBoundingClientRect().width,
          height: el.getBoundingClientRect().height
        }
      };
    });
  await page.mouse.move(1, 1);
  await page.waitForTimeout(300);
  const before = await readState();
  const beforeImage = await card.screenshot({ path: path.join(root, 'previews', 'B-悬停光学-未悬停.png') });
  await card.hover({ position: { x: 480, y: 150 } });
  await page.waitForTimeout(350);
  const after = await readState();
  const afterImage = await card.screenshot({ path: path.join(root, 'previews', 'B-悬停光学-悬停.png') });
  await page.evaluate(() => {
    glassSettings.blur = 0;
    applyGlassSettings();
  });
  await page.waitForTimeout(300);
  const noBlurImage = await card.screenshot({ path: path.join(root, 'previews', 'B-悬停光学-关闭模糊对照.png') });
  const energies = await page.evaluate(
    async (images) => {
      const energy = async (data) => {
        const image = new Image();
        image.src = 'data:image/png;base64,' + data;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0);
        const pixels = ctx.getImageData(0, 0, image.width, image.height);
        let total = 0,
          count = 0;
        for (let y = 0; y < pixels.height; y++)
          for (let x = 1; x < pixels.width; x++) {
            const a = (y * pixels.width + x) * 4,
              b = a - 4;
            total +=
              Math.abs(pixels.data[a] - pixels.data[b]) +
              Math.abs(pixels.data[a + 1] - pixels.data[b + 1]) +
              Math.abs(pixels.data[a + 2] - pixels.data[b + 2]);
            count += 3;
          }
        return total / count;
      };
      const result = [];
      for (const image of images) result.push(await energy(image));
      return result;
    },
    [beforeImage, afterImage, noBlurImage].map((buffer) => buffer.toString('base64'))
  );
  const [beforeEnergy, afterEnergy, noBlurEnergy] = energies;
  const ok =
    before.filter === after.filter &&
    before.backdrop === after.backdrop &&
    before.opacity === after.opacity &&
    after.filter.startsWith('url(') &&
    after.backdrop.includes('blur(6px)') &&
    after.backdrop.includes('saturate(1.4)') &&
    after.transform !== 'none' &&
    after.cardTransform === 'none' &&
    after.sheen === '0.5' &&
    afterEnergy < noBlurEnergy * 0.9 &&
    Math.abs(afterEnergy - beforeEnergy) / beforeEnergy < 0.1 &&
    errors.length === 0;
  console.log(JSON.stringify({ before, after, energies: { beforeEnergy, afterEnergy, noBlurEnergy }, errors, ok }, null, 2));
  if (!ok) process.exitCode = 1;
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
