import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = process.cwd();
const output = path.join(root, 'previews', 'typography-persistence');
fs.mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 2560, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.addInitScript(() => {
  window.__nativeMessages = [];
  window.__nativeListeners = [];
  window.chrome = {
    webview: {
      postMessage: (message) => window.__nativeMessages.push(message),
      addEventListener: (type, listener) => {
        if (type === 'message') window.__nativeListeners.push(listener);
      }
    }
  };
});

const metrics = {
  source: 'native',
  cpu: {
    load: 37,
    temperature: 54,
    clockGHz: 4.8,
    power: 72,
    cores: Array.from({ length: 20 }, (_, index) => ({ index: index + 1, load: 20 + index }))
  },
  gpu: { load: 61, temperature: 63, power: 181, memoryUsedGB: 8.2, memoryTotalGB: 16, fanRPM: 1420 },
  memory: { usedGB: 31.4, totalGB: 64, availableGB: 32.6, load: 49, commitUsedGB: 42.1, commitTotalGB: 96 },
  network: { downMBps: 2.4, upMBps: 0.8 },
  processes: [
    { name: 'Blender', cpu: 22, memoryMB: 4800, connections: 0 },
    { name: 'Cursor', cpu: 9, memoryMB: 2200, connections: 3 },
    { name: 'Kimi', cpu: 4, memoryMB: 1300, connections: 2 },
    { name: 'Tabbit', cpu: 3, memoryMB: 1600, connections: 5 },
    { name: 'QQMusic', cpu: 1, memoryMB: 500, connections: 1 }
  ]
};
const media = {
  connected: true,
  playing: true,
  title: '字号持久性测试曲目',
  artist: 'BAR/OS',
  album: '实时刷新',
  position: 12,
  duration: 240,
  seekable: true,
  receivedAt: Date.now()
};
const equalFonts = (a, b) => a.length === b.length && a.every((value, index) => Math.abs(value - b[index]) < 0.03);

async function showOnly(id, size) {
  await page.evaluate(
    ({ id, size }) => {
      currentLayout = { items: [{ id, x: 0, y: 0, size }] };
      applyBoard('render', currentLayout);
    },
    { id, size }
  );
  await page.waitForTimeout(100);
}
async function chooseScale(scale) {
  if (await page.locator('#boardSettings').evaluate((node) => node.hidden)) await page.locator('#boardSettingsBtn').click();
  await page.locator(`button[data-font-scale="${scale}"]`).click();
  await page.locator('#boardSettingsClose').click();
  await page.waitForTimeout(100);
}
async function fonts(selector) {
  return page.locator(selector).evaluateAll((nodes) =>
    nodes
      .filter((node) => {
        const style = getComputedStyle(node);
        return style.display !== 'none' && style.visibility !== 'hidden' && node.getBoundingClientRect().width > 0;
      })
      .map((node) => Number(parseFloat(getComputedStyle(node).fontSize).toFixed(2)))
  );
}
async function cardState(id) {
  return page.locator(`#sceneDashboard > [data-card="${id}"]`).evaluate((card) => ({
    requested: Number(card.dataset.fontRequested),
    actual: Number(card.dataset.fontScale),
    clamped: card.dataset.fontClamped === 'true',
    issues: cardTypographyIssues(card),
    overflowX: card.scrollWidth - card.clientWidth,
    overflowY: card.scrollHeight - card.clientHeight
  }));
}

try {
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href + '?shell=1');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForTimeout(350);

  const removal = await page.evaluate(() => {
    const initial = {
      meta: !CARD_META.process,
      support: !SIZE_SUPPORT.process,
      template: !cardTemplates.process,
      defaults: !DEFAULT_ITEMS.some((item) => item.id === 'process'),
      library: !document.querySelector('[data-library-card="process"]')
    };
    applyBoard('render', {
      items: [
        { id: 'process', x: 0, y: 0, size: 'S' },
        { id: 'worktime', x: 2, y: 0, size: 'S' }
      ]
    });
    return {
      ...initial,
      migrated:
        currentLayout.items.length === 1 && currentLayout.items[0].id === 'worktime' && !document.querySelector('[data-card="process"]')
    };
  });

  await showOnly('music', 'L');
  await page.evaluate((media) => applyIntegrationPayload({ apps: {}, focusApp: '', media }), media);
  await chooseScale(1);
  const musicBase = await fonts('[data-card="music"] [data-media-times] span');
  await chooseScale(1.5);
  const musicBefore = await fonts('[data-card="music"] [data-media-times] span');
  const musicStateBefore = await cardState('music');
  await page.waitForTimeout(700);
  const musicAfter = await fonts('[data-card="music"] [data-media-times] span');
  const musicStateAfter = await cardState('music');
  const music = {
    enlarged: musicBefore.length > 0 && musicBefore.every((value, index) => value > musicBase[index]),
    stable: equalFonts(musicBefore, musicAfter),
    requestedStable: musicStateBefore.requested === 1.5 && musicStateAfter.requested === 1.5,
    actualStable: musicStateBefore.actual === musicStateAfter.actual,
    noOverflow: musicStateAfter.issues.length === 0 && musicStateAfter.overflowX <= 0 && musicStateAfter.overflowY <= 0,
    musicBase,
    musicBefore,
    musicAfter,
    before: musicStateBefore,
    after: musicStateAfter
  };

  await showOnly('hardware', 'XL');
  await page.evaluate((data) => applyNativeMetrics(structuredClone(data)), metrics);
  await chooseScale(1.5);
  const hardwareSelector = '[data-card="hardware"] .hw2-processes :is(span,b),[data-card="hardware"] .hw2-value small';
  const hardwareBefore = await fonts(hardwareSelector);
  await page.evaluate((data) => applyNativeMetrics(structuredClone(data)), metrics);
  await page.waitForTimeout(180);
  const hardwareAfter = await fonts(hardwareSelector);
  const hardwareState = await cardState('hardware');
  const hardware = {
    stable: hardwareBefore.length > 0 && equalFonts(hardwareBefore, hardwareAfter),
    requested: hardwareState.requested === 1.5,
    noOverflow: hardwareState.issues.length === 0 && hardwareState.overflowX <= 0 && hardwareState.overflowY <= 0,
    hardwareBefore,
    hardwareAfter,
    state: hardwareState
  };

  await showOnly('worktime', 'M');
  await page.evaluate(() =>
    applyProductivityPayload({
      source: 'native',
      date: '2026-10-29',
      totalActiveSeconds: 3600,
      current: { name: 'Cursor', project: 'BAR/OS', tracking: true },
      apps: [{ name: 'Cursor', seconds: 3600 }],
      projects: [],
      mouse: {},
      render: {}
    })
  );
  await chooseScale(1.5);
  const workSelector = '[data-card="worktime"] :is(.productivity-kicker,.productivity-value,.worktime-current span,.worktime-current b)';
  const workBefore = await fonts(workSelector);
  await page.evaluate(() =>
    applyProductivityPayload({
      source: 'native',
      date: '2026-10-29',
      totalActiveSeconds: 7200,
      current: { name: 'Blender', project: 'BAR/OS', tracking: true },
      apps: [{ name: 'Blender', seconds: 7200 }],
      projects: [],
      mouse: {},
      render: {}
    })
  );
  await page.waitForTimeout(180);
  const workAfter = await fonts(workSelector);
  const workState = await cardState('worktime');
  const worktime = {
    stable:
      workBefore.length > 0 &&
      workAfter.length > 0 &&
      workAfter.every((value, index) => Math.abs(value - workBefore[index % workBefore.length]) < 0.03),
    requested: workState.requested === 1.5,
    noOverflow: workState.issues.length === 0 && workState.overflowX <= 0 && workState.overflowY <= 0,
    workBefore,
    workAfter,
    state: workState
  };

  await showOnly('music', 'L');
  await page.evaluate((media) => applyIntegrationPayload({ apps: {}, focusApp: '', media }), media);
  const sequence = [];
  for (const scale of [1.5, 1.3, 1.5, 1, 1.5]) {
    await chooseScale(scale);
    const first = await fonts('[data-card="music"] [data-media-times] span');
    await page.waitForTimeout(380);
    const second = await fonts('[data-card="music"] [data-media-times] span');
    const state = await cardState('music');
    sequence.push({ scale, stable: equalFonts(first, second), first, second, state });
  }

  await page.locator('#sceneDashboard > [data-card="music"]').screenshot({ path: path.join(output, 'music-final.png') });
  const checks = {
    removal: Object.values(removal).every(Boolean),
    music: music.enlarged && music.stable && music.requestedStable && music.actualStable && music.noOverflow,
    hardware: hardware.stable && hardware.requested && hardware.noOverflow,
    worktime: worktime.stable && worktime.requested && worktime.noOverflow,
    sequence: sequence.every(
      (item) =>
        item.stable &&
        item.state.requested === item.scale &&
        item.state.issues.length === 0 &&
        item.state.overflowX <= 0 &&
        item.state.overflowY <= 0
    ),
    errors: errors.length === 0
  };
  const result = { ok: Object.values(checks).every(Boolean), checks, removal, music, hardware, worktime, sequence, errors };
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
} finally {
  await browser.close();
}
