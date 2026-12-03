import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

export async function openApp({ shell = false } = {}) {
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  const page = await browser.newPage({ viewport: { width: 2560, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.chrome = { webview: { postMessage() {}, addEventListener() {} } };
  });
  const url = pathToFileURL(path.join(process.cwd(), 'index.html')).href + (shell ? '?shell=1' : '');
  await page.goto(url);
  if (!shell) await page.locator('[data-design="scenes"]').click();
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  return { browser, page, errors };
}

export async function applyCard(page, id, size) {
  await page.evaluate(
    async ({ id, size }) => {
      currentLayout = { items: [{ id, x: 0, y: 0, size }] };
      applyBoard('render', currentLayout);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    },
    { id, size }
  );
}

export async function measure(page, id) {
  return page.evaluate((cardId) => {
    const card = document.querySelector(`#sceneDashboard > [data-card="${cardId}"]`);
    if (!card) return { minFont: null, under: 0, overflowX: null, overflowY: null, underList: [], missing: true };
    const nodes = [...card.querySelectorAll('span,b,small,p,h2,h3,h4,button,input,time,.widget-title,.widget-tag')]
      .filter((el) => {
        if (el.closest('.glass-svg,.widget-controls,.resize-handle,.tank,.tier-off')) return false;
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
        if (rect.width <= 0 || rect.height <= 0) return false;
        return el.tagName === 'INPUT' || [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
      })
      .map((el) => {
        const text =
          el.tagName === 'INPUT'
            ? (el.value || el.placeholder || '').trim()
            : [...el.childNodes]
                .filter((node) => node.nodeType === Node.TEXT_NODE)
                .map((node) => node.textContent.trim())
                .join(' ')
                .trim();
        const size = Number(parseFloat(getComputedStyle(el).fontSize).toFixed(2));
        return { text: text.slice(0, 32), size, unit: el.tagName === 'SMALL' || text.length <= 3, tag: el.tagName.toLowerCase() };
      });
    const sizes = nodes.map((node) => node.size).filter(Number.isFinite);
    const underList = nodes.filter((node) => node.size < 11);
    return {
      minFont: sizes.length ? Math.min(...sizes) : null,
      under: underList.length,
      overflowX: card.scrollWidth - card.clientWidth,
      overflowY: card.scrollHeight - card.clientHeight,
      underList
    };
  }, id);
}
