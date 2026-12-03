import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml'
};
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
const page = await browser.newPage({ viewport: { width: 1984, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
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
  const card = document.querySelector('[data-card="main"]');
  card.style.background = 'transparent';
  card.style.borderColor = 'transparent';
  card.style.boxShadow = 'none';
  card.querySelectorAll('.glass-content,.glass-border,.glass-sheen').forEach((el) => (el.style.opacity = '0'));
  Object.assign(glassSettings, { blur: 0, saturation: 100, warpOpacity: 100, displacement: 0, aberration: 0, elasticity: 0 });
  applyGlassSettings();
});
const card = page.locator('[data-card="main"]');
const capture = async (name) => {
  await page.waitForTimeout(300);
  return card.screenshot({ path: path.join(root, 'previews', name) });
};
const setGlass = async (values) =>
  page.evaluate((v) => {
    Object.assign(glassSettings, v);
    applyGlassSettings();
  }, values);
async function difference(a, b) {
  return page.evaluate(
    async ([aa, bb]) => {
      const load = async (data) => {
        const im = new Image();
        im.src = 'data:image/png;base64,' + data;
        await im.decode();
        return im;
      };
      const [ia, ib] = await Promise.all([load(aa), load(bb)]);
      const c = document.createElement('canvas');
      c.width = ia.width;
      c.height = ia.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(ia, 0, 0);
      const aData = ctx.getImageData(0, 0, c.width, c.height).data;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(ib, 0, 0);
      const bData = ctx.getImageData(0, 0, c.width, c.height).data;
      let total = 0,
        changed = 0;
      for (let i = 0; i < aData.length; i += 4) {
        const d = (Math.abs(aData[i] - bData[i]) + Math.abs(aData[i + 1] - bData[i + 1]) + Math.abs(aData[i + 2] - bData[i + 2])) / 3;
        total += d;
        if (d > 3) changed++;
      }
      return { mean: total / (aData.length / 4), changedRatio: changed / (aData.length / 4) };
    },
    [a.toString('base64'), b.toString('base64')]
  );
}
const zero = await capture('B-光学验证-零折射.png');
await setGlass({ displacement: 100 });
const refracted = await capture('B-光学验证-强折射.png');
await setGlass({ displacement: 34, aberration: 0 });
const noAberration = await capture('B-光学验证-无色散.png');
await setGlass({ aberration: 10 });
const aberrated = await capture('B-光学验证-强色散.png');
await setGlass({ displacement: 0, aberration: 0, warpOpacity: 100, saturation: 80 });
const saturation80 = await capture('B-光学验证-饱和80.png');
await setGlass({ saturation: 200 });
const saturation200 = await capture('B-光学验证-饱和200.png');
await setGlass({ saturation: 100, displacement: 100, warpOpacity: 0 });
const opacity0 = await capture('B-光学验证-折射透明.png');
await setGlass({ warpOpacity: 100 });
const opacity100 = await capture('B-光学验证-折射不透明.png');
await setGlass({ displacement: 0, blur: 0, warpOpacity: 100 });
const noCombined = await capture('B-光学验证-组合关闭.png');
await setGlass({ displacement: 70, blur: 12 });
const combined = await capture('B-光学验证-模糊折射同时.png');
await setGlass({ displacement: 34, blur: 0, warpOpacity: 40, elasticity: 0 });
await card.hover({ position: { x: 590, y: 80 } });
const elastic0 = await capture('B-光学验证-弹性0.png');
await setGlass({ elasticity: 0.5 });
await card.hover({ position: { x: 590, y: 80 } });
const elastic50 = await capture('B-光学验证-弹性50.png');
await setGlass({ displacement: 0, warpOpacity: 0, elasticity: 0 });
await page.locator('[data-card="main"]').evaluate((el) => {
  el.querySelectorAll('.glass-border,.glass-sheen').forEach((layer) => (layer.style.opacity = '0'));
});
const noSurface = await capture('B-光学验证-无边缘高光.png');
await page.locator('[data-card="main"]').evaluate((el) => {
  el.querySelector('.glass-border--screen').style.opacity = '.55';
  el.querySelector('.glass-border--overlay').style.opacity = '.35';
  el.querySelector('.glass-sheen').style.opacity = '.3';
});
const surface = await capture('B-光学验证-边缘高光.png');
const results = {
  refraction: await difference(zero, refracted),
  aberration: await difference(noAberration, aberrated),
  saturation: await difference(saturation80, saturation200),
  opacity: await difference(opacity0, opacity100),
  combinedBlurRefraction: await difference(noCombined, combined),
  elasticity: await difference(elastic0, elastic50),
  surfaceBlending: await difference(noSurface, surface)
};
await setGlass({ displacement: 34, blur: 6, warpOpacity: 40, saturation: 140 });
const background = await page.evaluate(() => {
  const card = document.querySelector('[data-card="main"]'),
    warp = card.querySelector('.glass-warp'),
    filter = card.querySelector('.glass-svg filter');
  return {
    filter: getComputedStyle(warp).filter,
    backdrop: getComputedStyle(warp).backdropFilter,
    filterId: filter.id,
    singleLayer: !card.querySelector('.glass-frost') && getComputedStyle(warp).backgroundImage === 'none'
  };
});
const ok =
  results.refraction.mean > 10 &&
  results.refraction.changedRatio > 0.2 &&
  results.aberration.mean > 0.01 &&
  results.saturation.mean > 5 &&
  results.opacity.mean > 10 &&
  results.combinedBlurRefraction.mean > 10 &&
  results.elasticity.mean > 0.1 &&
  results.surfaceBlending.mean > 0.01 &&
  background.filter.includes('baros-glass-') &&
  background.filterId &&
  background.singleLayer &&
  errors.length === 0;
console.log(JSON.stringify({ results, background, errors, ok }, null, 2));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.locator('[data-design="scenes"]').click();
await page.waitForTimeout(500);
await page.locator('#stageWrap').screenshot({ path: path.join(root, 'previews', 'B-液态玻璃默认看板.png') });
await page.locator('#boardSettingsBtn').click();
await page.locator('#stageWrap').screenshot({ path: path.join(root, 'previews', 'B-齿轮玻璃参数设置.png') });
await browser.close();
await new Promise((resolve) => server.close(resolve));
if (!ok) process.exit(1);
