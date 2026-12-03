import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = process.cwd();
const url = pathToFileURL(path.join(root, 'index.html')).href;
const out = path.join(root, 'previews', 'weather-aqi');
fs.mkdirSync(out, { recursive: true });
const failures = [];
const check = (name, ok, detail = '') => {
  if (!ok) failures.push(`${name}${detail ? ' — ' + detail : ''}`);
};

const hours = [
  ['现在', '☀', '22°'],
  ['13:00', '☀', '23°'],
  ['14:00', '◒', '24°'],
  ['15:00', '☁', '23°'],
  ['16:00', '☁', '21°'],
  ['17:00', '雨', '20°']
];

function weather(aqi, air) {
  return {
    requestId: `w-${aqi}-${Math.random().toString(16).slice(2)}`,
    city: '北京 · 北京',
    temperature: 22,
    condition: '晴',
    icon: '☀',
    feels: 21,
    humidity: 40,
    wind: 8,
    hours,
    source: 'Open-Meteo',
    updatedAt: '2026-10-29T13:00:00',
    air:
      air === null
        ? null
        : {
            aqi,
            pm25: 18,
            pm10: 32,
            o3: 61,
            no2: 14,
            advice: aqi <= 50 ? '适合开窗通风' : aqi <= 150 ? '敏感人群减少外出' : '减少长时间户外活动',
            short: aqi <= 50 ? '适合开窗' : aqi <= 150 ? '敏感人群注意' : '减少户外',
            updatedAt: '2026-10-29T14:00:00'
          }
  };
}

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true
});
const page = await browser.newPage({ viewport: { width: 2560, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));

async function show(size, data) {
  return page.evaluate(
    async ({ size, data }) => {
      applyBoard('render', { items: [{ id: 'weather', x: 0, y: 0, size }] });
      const card = document.querySelector('#sceneDashboard > [data-card="weather"]');
      nativeWeatherRequests.set(data.requestId, { card, timeout: 0 });
      applyNativeWeather(data);
      const visibleHours = [...card.querySelectorAll('.weather-hour')].filter((el) => getComputedStyle(el).display !== 'none');
      const facts = card.querySelector('.weather-facts');
      const aqi = card.querySelector('.weather-aqi b')?.textContent || '';
      const level = card.querySelector('.weather-aqi [data-air-level]')?.textContent || '';
      return {
        size: card.dataset.size,
        temp: parseFloat(getComputedStyle(card.querySelector('.weather-temp')).fontSize),
        aqi,
        level,
        band: card.dataset.airBand,
        color: getComputedStyle(card.querySelector('.weather-aqi b')).color,
        pollutants: ['pm25', 'pm10', 'o3', 'no2'].map((key) => card.querySelector(`[data-air-${key}]`)?.textContent),
        hours: visibleHours.length,
        advice: card.querySelector('[data-air-advice]')?.textContent || '',
        state: card.querySelector('[data-weather-state]')?.textContent || '',
        condition: card.querySelector('[data-weather-condition]')?.textContent || '',
        chipOverflow: facts.scrollWidth - facts.clientWidth,
        overflowX: card.scrollWidth - card.clientWidth,
        overflowY: card.scrollHeight - card.clientHeight,
        overlap: (() => {
          const time = card.querySelector('[data-air-time]');
          const button = card.querySelector('.weather-search button');
          if (!time || getComputedStyle(time).display === 'none' || !time.textContent) return false;
          const a = time.getBoundingClientRect();
          const b = button.getBoundingClientRect();
          return a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
        })(),
        dot: card.querySelector('[data-air-dot]')?.getAttribute('aria-label') || ''
      };
    },
    { size, data }
  );
}

try {
  await page.goto(url);
  await page.evaluate(() => setDesign('scenes'));
  const wide = await show('N', weather(42));
  await page.locator('#sceneDashboard > [data-card="weather"]').screenshot({ path: path.join(out, 'N.png') });
  check(
    'N fields',
    wide.aqi === '42' && wide.level === '优' && wide.pollutants.every((item) => item && item !== '—') && wide.hours === 6,
    JSON.stringify(wide)
  );
  check('N fit', wide.overflowX <= 0 && wide.overflowY <= 0 && wide.temp === 64 && !wide.overlap, JSON.stringify(wide));

  const narrow = await show('K', weather(42));
  await page.locator('#sceneDashboard > [data-card="weather"]').screenshot({ path: path.join(out, 'K.png') });
  check(
    'K layout',
    narrow.temp === 50 && narrow.hours === 4 && narrow.chipOverflow <= 1 && narrow.advice === '适合开窗',
    JSON.stringify(narrow)
  );
  check('K fit', narrow.overflowX <= 0 && narrow.overflowY <= 0 && !narrow.overlap, JSON.stringify(narrow));

  const missing = await show('N', weather(0, null));
  check('null air', missing.aqi === '—' && missing.condition === '晴' && missing.state.includes('LIVE'), JSON.stringify(missing));

  const light = await show('M', weather(128));
  const heavy = await show('M', weather(220));
  check('band 42', wide.band === 'good' && wide.level === '优');
  check('band 128', light.band === 'light' && light.level === '轻度' && light.color !== wide.color, light.color);
  check('band 220', heavy.band === 'heavy' && heavy.level === '重度' && heavy.color !== light.color, heavy.color);

  const sizes = [];
  for (const size of ['N', 'K', 'M', 'S']) {
    const view = await show(size, weather(42));
    sizes.push({ size, overflowX: view.overflowX, overflowY: view.overflowY });
  }
  await page.locator('#sceneDashboard > [data-card="weather"]').screenshot({ path: path.join(out, 'S.png') });
  check(
    'sizes',
    sizes.every((item) => item.overflowX <= 0 && item.overflowY <= 0),
    JSON.stringify(sizes)
  );
  const dot = await show('S', weather(42));
  check('S dot', dot.dot.includes('42') && dot.dot.includes('优'), dot.dot);
  check('errors', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
}

console.log(JSON.stringify({ failures, errors }, null, 2));
if (failures.length || errors.length) process.exit(1);
