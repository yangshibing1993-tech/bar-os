import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = process.cwd();
const output = path.join(root, 'previews', 'contrast-liquid');
fs.mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 2560, height: 720 }, deviceScaleFactor: 1 });
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
await page.addInitScript(() => {
  window.chrome = { webview: { postMessage() {}, addEventListener() {} } };
});

const cards = ['agents', 'gpu', 'hardware', 'main', 'music', 'weather', 'worktime'];
const report = { theme: 'liquid', threshold: 4.5, backgrounds: {}, pageErrors };

try {
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href + '?shell=1');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    setDesign('scenes');
    cardTheme = 'liquid';
    applyCardTheme();
  });

  for (const background of ['black', 'white']) {
    await page.evaluate((color) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const context = canvas.getContext('2d');
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      applyCustomBackground(canvas.toDataURL('image/png'));
    }, background);

    const failures = [];
    let visibleTextCount = 0;
    for (const id of cards) {
      const items = await page.evaluate(
        async ({ id, background }) => {
          const size = DEFAULT_ITEMS.find((item) => item.id === id)?.size || EXTRA_DEFAULT[id];
          currentLayout = { items: [{ id, x: 0, y: 0, size }] };
          applyBoard('render', currentLayout);
          applyTypography();
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          const card = document.querySelector(`#sceneDashboard [data-card="${id}"]`);
          const parseColor = (value) => {
            const channels = value
              .match(/[\d.]+/g)
              ?.slice(0, 3)
              .map(Number);
            if (!channels || channels.length !== 3) throw new Error(`Unsupported color: ${value}`);
            return channels;
          };
          const luminance = (rgb) => {
            const linear = rgb.map((channel) => {
              const value = channel / 255;
              return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
            });
            return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
          };
          const backgroundRgb = background === 'black' ? [0, 0, 0] : [255, 255, 255];
          const backgroundLuminance = luminance(backgroundRgb);
          const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
          const results = [];
          let node;
          while ((node = walker.nextNode())) {
            const text = node.textContent.replace(/\s+/g, ' ').trim();
            const element = node.parentElement;
            if (!text || !element || element.closest('.glass-svg,.widget-controls,.resize-handle')) continue;
            const style = getComputedStyle(element);
            const rect = element.getBoundingClientRect();
            if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0 || !rect.width || !rect.height)
              continue;
            const color = style.color;
            const textLuminance = luminance(parseColor(color));
            const ratio = (Math.max(textLuminance, backgroundLuminance) + 0.05) / (Math.min(textLuminance, backgroundLuminance) + 0.05);
            results.push({
              card: id,
              size,
              elementClass: element.className || element.tagName,
              text: text.slice(0, 120),
              color,
              ratio: Number(ratio.toFixed(2)),
              fails: ratio < 4.5
            });
          }
          return results;
        },
        { id, background }
      );
      visibleTextCount += items.length;
      failures.push(...items.filter((item) => item.fails));
    }
    report.backgrounds[background] = { visibleTextCount, failureCount: failures.length, failures };
  }

  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
  for (const background of ['black', 'white']) {
    const result = report.backgrounds[background];
    console.log(`[liquid-contrast] ${background}: ${result.failureCount} failures / ${result.visibleTextCount} visible text nodes`);
    console.log(JSON.stringify(result.failures.slice(0, 10), null, 2));
  }
  console.log(`[liquid-contrast] report: ${path.join(output, 'report.json')}`);
  console.log(`[liquid-contrast] page errors: ${pageErrors.length}`);
} finally {
  await browser.close();
}
