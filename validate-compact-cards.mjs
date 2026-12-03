import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = process.cwd();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1984, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
try {
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
  await page.locator('[data-design="scenes"]').click();
  fs.mkdirSync(path.join(root, 'previews'), { recursive: true });
  const breaks = [];
  for (const id of ['toilet', 'smoke']) {
    for (const scale of [1, 1.15, 1.3]) {
      const result = await page.evaluate(
        ({ id, scale }) => {
          currentLayout = { items: [{ id, x: 0, y: 0, size: 'V' }] };
          applyBoard('render', currentLayout);
          fontScale = scale;
          applyTypography();
          const card = document.querySelector(`[data-card="${id}"]`);
          const title = card.querySelector('.widget-title');
          const range = document.createRange();
          range.selectNodeContents(title);
          const titleLines = range.getClientRects().length;
          const titleRect = title.getBoundingClientRect();
          const titleTextRight = range.getBoundingClientRect().right;
          const time = card.querySelector('.micro-break-time');
          const timeRange = document.createRange();
          timeRange.selectNodeContents(time);
          const button = card.querySelector('[data-break-toggle]');
          const tr = timeRange.getBoundingClientRect(),
            br = button.getBoundingClientRect();
          const cardRect = card.getBoundingClientRect();
          const total = card.querySelector('.micro-break-total'),
            note = card.querySelector('.micro-break-note');
          const totalRect = total.getBoundingClientRect(),
            noteRect = note.getBoundingClientRect();
          const overlapsButton = [card.querySelector('.micro-break-status'), total, note].some((node) => {
            const r = node.getBoundingClientRect();
            return br.left < r.right && br.right > r.left && br.top < r.bottom && br.bottom > r.top;
          });
          return {
            id,
            requestedScale: scale,
            appliedScale: Number(card.dataset.fontScale),
            titleLines,
            titleFits: titleTextRight <= titleRect.right + 1,
            buttonRight: tr.right <= br.left + 1 && br.left >= time.getBoundingClientRect().left,
            buttonInside: br.right <= cardRect.right && br.bottom <= cardRect.bottom,
            overlapsButton,
            totalFont: parseFloat(getComputedStyle(total).fontSize),
            noteFont: parseFloat(getComputedStyle(note).fontSize),
            noteInside: noteRect.bottom <= cardRect.bottom + 1,
            x: card.scrollWidth - card.clientWidth,
            y: card.scrollHeight - card.clientHeight,
            buttonLabel: button.getAttribute('aria-label'),
            buttonText: button.textContent
          };
        },
        { id, scale }
      );
      breaks.push(result);
    }
  }
  await page.locator('[data-break-toggle]').click();
  const running = await page.locator('[data-break-toggle]').evaluate((button) => ({
    label: button.getAttribute('aria-label'),
    pressed: button.getAttribute('aria-pressed'),
    running: button.classList.contains('running')
  }));
  await page.locator('[data-break-toggle]').click();
  const stopped = await page.locator('[data-break-toggle]').evaluate((button) => ({
    label: button.getAttribute('aria-label'),
    pressed: button.getAttribute('aria-pressed'),
    running: button.classList.contains('running')
  }));

  const weather = [];
  for (const size of ['S', 'M', 'W']) {
    for (const scale of [1, 1.15, 1.3]) {
      weather.push(
        await page.evaluate(
          ({ size, scale }) => {
            currentLayout = { items: [{ id: 'weather', x: 0, y: 0, size }] };
            applyBoard('render', currentLayout);
            fontScale = scale;
            applyTypography();
            const card = document.querySelector('[data-card="weather"]');
            const date = card.querySelector('.weather-date');
            const span = date.querySelector('[data-weather-date]');
            const range = document.createRange();
            range.selectNodeContents(span);
            const dr = range.getBoundingClientRect(),
              container = date.getBoundingClientRect();
            const firstHour = card.querySelector('.weather-hour');
            const hour = firstHour?.getBoundingClientRect();
            const cardRect = card.getBoundingClientRect();
            return {
              size,
              requestedScale: scale,
              appliedScale: Number(card.dataset.fontScale),
              date: span.textContent,
              dateFits: dr.right <= container.right + 1,
              clearsDivider: !hour || getComputedStyle(card.querySelector('.weather-hours')).display === 'none' || dr.right < hour.left,
              dateInside: dr.bottom <= cardRect.bottom + 1,
              x: card.scrollWidth - card.clientWidth,
              y: card.scrollHeight - card.clientHeight
            };
          },
          { size, scale }
        )
      );
    }
  }
  await page.evaluate(() => {
    currentLayout = {
      items: [
        { id: 'weather', x: 0, y: 0, size: 'M' },
        { id: 'toilet', x: 4, y: 0, size: 'V' },
        { id: 'smoke', x: 5, y: 0, size: 'V' }
      ]
    };
    applyBoard('render', currentLayout);
    fontScale = 1.3;
    applyTypography();
    document.querySelector('#toast').style.display = 'none';
  });
  await page.locator('#stageWrap').screenshot({ path: path.join(root, 'previews', 'B-紧凑卡片排版修复.png') });
  const breakOk = breaks.every(
    (item) =>
      item.titleLines === 1 &&
      item.titleFits &&
      item.buttonRight &&
      item.buttonInside &&
      !item.overlapsButton &&
      item.totalFont >= 9 &&
      item.noteFont >= 8 &&
      item.noteInside &&
      item.x === 0 &&
      item.y === 0 &&
      item.buttonLabel === '开始计时' &&
      !item.buttonText
  );
  const weatherOk = weather.every((item) => item.dateFits && item.clearsDivider && item.dateInside && item.x === 0 && item.y === 0);
  const interactionOk =
    running.label === '结束并记录' &&
    running.pressed === 'true' &&
    running.running &&
    stopped.label === '开始计时' &&
    stopped.pressed === 'false' &&
    !stopped.running;
  const ok = breakOk && weatherOk && interactionOk && errors.length === 0;
  console.log(JSON.stringify({ breakOk, weatherOk, interactionOk, breaks, weather, running, stopped, errors, ok }, null, 2));
  if (!ok) process.exitCode = 1;
} finally {
  await browser.close();
}
