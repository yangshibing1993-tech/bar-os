import { chromium } from 'playwright-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const failures = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' · ' + detail : ''}`);
  if (!ok) failures.push(name);
};

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 2560, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(pathToFileURL(path.join(process.cwd(), 'index.html')).href);
await page.waitForTimeout(900);
await page.locator('.design-tab').nth(1).click();
await page.waitForTimeout(900);

const metrics = (load = 42, temperature = 58) => ({
  source: 'native',
  cpu: {
    load,
    temperature,
    clockGHz: 4.35,
    power: 71,
    cores: Array.from({ length: 16 }, (_, i) => ({ index: i + 1, load: (i * 7) % 100 }))
  },
  gpu: { load: 52, temperature: 66, power: 182, fanRpm: 1340, memoryUsedGB: 7.6, memoryTotalGB: 16 },
  memory: { totalGB: 64, availableGB: 25.4, usedGB: 38.6, load: 47, commitUsedGB: 47.2, commitTotalGB: 64 },
  processes: [
    { name: 'chrome', cpu: 12.4, memoryMB: 2400 },
    { name: 'Cursor', cpu: 8.1, memoryMB: 1800 }
  ]
});

for (const load of [32, 48, 42]) await page.evaluate((m) => applyNativeMetrics(m), metrics(load));
await page.waitForTimeout(500);

const read = () =>
  page.evaluate(() => {
    const card = document.querySelector('.scene-dashboard > .widget-card[data-card="hardware"]');
    const panels = [...card.querySelectorAll('.hardware-panel')].map((p) => ({
      metric: p.dataset.metric,
      scrollH: p.scrollHeight,
      clientH: p.clientHeight,
      secondaryOff: p.querySelector('.hw2-secondary')?.classList.contains('tier-off') ?? true,
      sparkOff: p.querySelector('.hw2-spark')?.classList.contains('tier-off') ?? true,
      procOff: p.querySelector('.hw2-top-process')?.classList.contains('tier-off') ?? true,
      deepOff: p.querySelector('.hw2-deep')?.classList.contains('tier-off') ?? true,
      proc: p.querySelector('.hw2-proc-name')?.textContent || '',
      points: p.querySelector('.hw2-spark polyline')?.getAttribute('points') || '',
      cores: p.querySelectorAll('.core-cell').length
    }));
    return { size: card.dataset.size, scrollH: card.scrollHeight, clientH: card.clientHeight, panels };
  });

let state = await read();
check('M size', state.size === 'M', state.size);
check('M panels = 3', state.panels.length === 3, String(state.panels.length));
check(
  'M secondary visible',
  state.panels.every((p) => !p.secondaryOff)
);
check(
  'M spark visible',
  state.panels.every((p) => !p.sparkOff)
);
check(
  'M top process visible',
  state.panels.every((p) => !p.procOff)
);
check(
  'M spark has >= 2 points',
  state.panels.every((p) => p.points.trim().split(' ').length >= 2)
);
check('M cpu per-core = 16', state.panels.find((p) => p.metric === 'cpu')?.cores === 16);
check('M no card overflow', state.scrollH <= state.clientH + 1, `${state.scrollH}/${state.clientH}`);
check(
  'M no panel overflow',
  state.panels.every((p) => p.scrollH <= p.clientH + 1)
);

await page.evaluate(() => previewCommit('hardware', { size: 'X' }));
await page.waitForTimeout(700);
state = await read();
check('X size', state.size === 'X', state.size);
check(
  'X deep visible',
  state.panels.every((p) => !p.deepOff)
);
check(
  'X top process visible',
  state.panels.every((p) => !p.procOff)
);
check('X no card overflow', state.scrollH <= state.clientH + 1, `${state.scrollH}/${state.clientH}`);

await page.evaluate((m) => applyNativeMetrics(m), metrics(95, 85));
await page.waitForTimeout(400);
const hot = await page.evaluate(() => {
  const panel = document.querySelector('.hardware-panel[data-metric="cpu"]');
  return {
    value: panel.querySelector('.hw2-value')?.classList.contains('is-hot'),
    sub: panel.querySelector('.hw2-sub')?.classList.contains('is-hot')
  };
});
check('hot load class', hot.value === true);
check('hot temp class', hot.sub === true);
check('no page errors', errors.length === 0, errors.join('; '));

await browser.close();
console.log(failures.length ? `FAILED ${failures.length}: ${failures.join(', ')}` : 'ALL PASS');
process.exit(failures.length ? 1 : 0);
