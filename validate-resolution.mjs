import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = process.cwd();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const errors = [];
const report = { native: null, scaled: null, themes: {}, variants: [], errors };
try {
  const page = await browser.newPage({ viewport: { width: 2560, height: 720 }, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.chrome = { webview: { postMessage() {}, addEventListener() {} } };
  });
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href + '?shell=1');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForTimeout(500);

  const geometry = () =>
    page.evaluate(() => {
      const rect = (selector) => {
        const r = document.querySelector(selector).getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      };
      const dashboard = document.querySelector('#sceneDashboard');
      const cards = [...dashboard.querySelectorAll(':scope > .widget-card')].map((card) => ({
        id: card.dataset.card,
        size: card.dataset.size,
        x: card.scrollWidth - card.clientWidth,
        y: card.scrollHeight - card.clientHeight
      }));
      return {
        viewport: { width: innerWidth, height: innerHeight },
        stage: rect('#stage'),
        top: rect('.scene-top'),
        body: rect('.scene-body'),
        dock: rect('.scene-bottom'),
        boardX: dashboard.scrollWidth - dashboard.clientWidth,
        boardY: dashboard.scrollHeight - dashboard.clientHeight,
        documentX: document.documentElement.scrollWidth - innerWidth,
        documentY: document.documentElement.scrollHeight - innerHeight,
        cards
      };
    });

  report.native = await geometry();
  fs.mkdirSync(path.join(root, 'previews'), { recursive: true });
  await page.screenshot({ path: path.join(root, 'previews', 'BAROS-2560x720.png') });

  for (const theme of ['classic', 'relief', 'liquid']) {
    await page.locator('#boardSettingsBtn').click();
    await page.locator('#cardTheme').selectOption(theme);
    await page.locator('#boardSettingsClose').click();
    await page.waitForTimeout(120);
    report.themes[theme] = await page.locator('#sceneDashboard > .widget-card').evaluateAll((cards) =>
      cards.map((card) => ({
        id: card.dataset.card,
        x: card.scrollWidth - card.clientWidth,
        y: card.scrollHeight - card.clientHeight
      }))
    );
  }

  const variants = await page.evaluate(() => Object.fromEntries(Object.entries(SIZE_SUPPORT).map(([id, sizes]) => [id, [...sizes]])));
  for (const [id, sizes] of Object.entries(variants)) {
    for (const size of sizes) {
      const metrics = await page.evaluate(
        ({ id, size }) => {
          currentLayout = { items: [{ id, x: 0, y: 0, size }] };
          applyBoard('render', currentLayout);
          fontScale = 1.15;
          applyTypography();
          const card = document.querySelector(`#sceneDashboard > [data-card="${id}"]`);
          return {
            x: card.scrollWidth - card.clientWidth,
            y: card.scrollHeight - card.clientHeight,
            fontScale: Number(card.dataset.fontScale),
            width: card.clientWidth,
            height: card.clientHeight
          };
        },
        { id, size }
      );
      report.variants.push({ id, size, ...metrics });
    }
  }

  await page.evaluate(() => {
    currentLayout = freshLayout();
    applyBoard('render', currentLayout);
  });
  await page.setViewportSize({ width: 1280, height: 360 });
  await page.waitForTimeout(250);
  report.scaled = await geometry();
  await page.screenshot({ path: path.join(root, 'previews', 'BAROS-1280x360-scaled.png') });

  const cleanCards = (cards) => cards.every((card) => card.x <= 0 && card.y <= 0);
  const geometryOk = (result, scale) => {
    const near = (actual, expected) => Math.abs(actual - expected) < 0.1;
    return (
      near(result.stage.width, 2560 * scale) &&
      near(result.stage.height, 720 * scale) &&
      near(result.top.height, 84 * scale) &&
      near(result.body.height, 576 * scale) &&
      near(result.dock.height, 60 * scale) &&
      near(result.top.height + result.body.height + result.dock.height, 720 * scale) &&
      result.boardX === 0 &&
      result.boardY === 0 &&
      result.documentX === 0 &&
      result.documentY === 0 &&
      cleanCards(result.cards)
    );
  };
  report.ok =
    geometryOk(report.native, 1) &&
    geometryOk(report.scaled, 0.5) &&
    Object.values(report.themes).every(cleanCards) &&
    report.variants.every((item) => item.x <= 0 && item.y <= 0) &&
    errors.length === 0;
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exitCode = 1;
} finally {
  await browser.close();
}
