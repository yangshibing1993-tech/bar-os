import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const root = process.cwd();
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => { try { const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); const file = path.join(root, pathname === '/' ? 'index.html' : pathname); res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream'); res.end(await readFile(file)); } catch { res.statusCode = 404; res.end(); } });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1984, height: 1000 }, deviceScaleFactor: 1 });
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.locator('[data-design="scenes"]').click();
await page.evaluate(() => {
  applyBoard(activeScene, { items: [{ id: 'main', x: 0, y: 0, size: 'M' }] });
  const canvas = document.createElement('canvas');
  canvas.width = 1920; canvas.height = 550;
  const ctx = canvas.getContext('2d');
  for (let x = 0; x < canvas.width; x += 48) {
    ctx.fillStyle = ['#ed225d', '#12bde9', '#ffe04b', '#222'][Math.floor(x / 48) % 4];
    ctx.fillRect(x, 0, 48, canvas.height);
  }
  ctx.fillStyle = '#fff';
  for (let y = 20; y < canvas.height; y += 80) for (let x = 20; x < canvas.width; x += 80) ctx.fillRect(x, y, 24, 24);
  applyCustomBackground(canvas.toDataURL('image/png'));
  const card = document.querySelector('[data-card="main"]');
  card.style.background = 'transparent'; card.style.borderColor = 'transparent'; card.style.boxShadow = 'none';
  card.querySelectorAll('.glass-content,.glass-border,.glass-sheen').forEach(el => el.style.opacity = '0');
  Object.assign(glassSettings, { blur: 0, saturation: 100, warpOpacity: 100, displacement: 0, aberration: 0 });
  applyGlassSettings();
});
const card = page.locator('[data-card="main"]');
await page.waitForTimeout(250);
const zero = await card.screenshot({ path: path.join(root, 'previews', 'B-光学探测-零折射.png') });
await page.evaluate(() => { glassSettings.displacement = 100; applyGlassSettings(); });
await page.waitForTimeout(250);
const filtered = await card.screenshot({ path: path.join(root, 'previews', 'B-光学探测-元素滤镜.png') });
await page.evaluate(() => {
  const warp = document.querySelector('[data-card="main"] .glass-warp');
  warp.style.filter = 'none';
  warp.style.backdropFilter = 'url(#baros-liquid-filter)';
  warp.style.webkitBackdropFilter = 'url(#baros-liquid-filter)';
});
await page.waitForTimeout(250);
const backdrop = await card.screenshot({ path: path.join(root, 'previews', 'B-光学探测-背景滤镜.png') });
async function difference(a, b) {
  return page.evaluate(async ([aa, bb]) => {
    const load = async data => { const im = new Image(); im.src = 'data:image/png;base64,' + data; await im.decode(); return im; };
    const [ia, ib] = await Promise.all([load(aa), load(bb)]);
    const c = document.createElement('canvas'); c.width = ia.width; c.height = ia.height;
    const ctx = c.getContext('2d'); ctx.drawImage(ia, 0, 0);
    const aData = ctx.getImageData(0, 0, c.width, c.height).data;
    ctx.clearRect(0, 0, c.width, c.height); ctx.drawImage(ib, 0, 0);
    const bData = ctx.getImageData(0, 0, c.width, c.height).data;
    let total = 0, changed = 0;
    for (let i = 0; i < aData.length; i += 4) {
      const d = (Math.abs(aData[i]-bData[i]) + Math.abs(aData[i+1]-bData[i+1]) + Math.abs(aData[i+2]-bData[i+2])) / 3;
      total += d; if (d > 3) changed++;
    }
    return { mean: total / (aData.length / 4), changedRatio: changed / (aData.length / 4) };
  }, [a.toString('base64'), b.toString('base64')]);
}
const result = { elementFilter: await difference(zero, filtered), backdropFilter: await difference(zero, backdrop), computed: await page.locator('[data-card="main"] .glass-warp').evaluate(el => ({ filter: getComputedStyle(el).filter, backdrop: getComputedStyle(el).backdropFilter })) };
console.log(JSON.stringify(result, null, 2));
await browser.close();
await new Promise(resolve => server.close(resolve));
