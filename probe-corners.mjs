import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const root = process.cwd();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1984, height: 1000 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
  await page.locator('[data-design="scenes"]').click();
  const cases = ['baseline', 'square', 'clip-path', 'overflow-clip', 'isolated', 'near-opaque'];
  for (const name of cases) {
    await page.evaluate(() => applyBoard(activeScene, { items: [{ id: 'main', x: 0, y: 0, size: 'M' }] }));
    await page.evaluate(name => {
      const card = document.querySelector('[data-card="main"]');
      if (name === 'no-shadow') card.style.boxShadow = 'none';
      if (name === 'no-border') card.querySelectorAll('.glass-border').forEach(el => el.style.display = 'none');
      if (name === 'no-filter') card.querySelector('.glass-warp').style.filter = 'none';
      if (name === 'no-sheen') card.querySelectorAll('.glass-sheen,.glass-active-sheen').forEach(el => el.style.display = 'none');
      if (name === 'no-svg') card.querySelector('.glass-svg').style.display = 'none';
      if (name === 'no-warp') card.querySelector('.glass-warp').style.display = 'none';
      if (name === 'no-glass') card.querySelectorAll('.glass-svg,.glass-warp,.glass-border,.glass-sheen,.glass-active-sheen,.glass-overlight-dark,.glass-overlight-mix').forEach(el => el.style.display = 'none');
      if (name === 'only-card') { card.querySelectorAll(':scope > *').forEach(el => el.style.display = 'none'); card.style.boxShadow = 'none'; }
      card.style.boxShadow = 'none';
      if (name === 'square') card.style.borderRadius = '0';
      if (name === 'clip-path') { card.style.overflow = 'visible'; card.style.clipPath = 'inset(0 round 22px)'; }
      if (name === 'overflow-clip') card.style.overflow = 'clip';
      if (name === 'isolated') card.style.isolation = 'isolate';
      if (name === 'near-opaque') card.style.background = 'rgba(255,255,255,.01)';
    }, name);
    await page.waitForTimeout(250);
    await page.locator('[data-card="main"]').screenshot({ path: path.join(root, 'previews', `corner-${name}.png`) });
  }
} finally { await browser.close(); }
