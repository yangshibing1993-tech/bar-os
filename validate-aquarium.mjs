// 剪纸鱼缸卡验收：加载 / 内容规模 / 绝对时间 / 播放控制 / 编辑与页面可见性 / 卸载。
import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { startStaticServer } from './tests/static-server.mjs';

const root = process.cwd();
const output = path.join(root, 'previews', 'aquarium');
await mkdir(output, { recursive: true });
const server = await startStaticServer(root);
const url = server.url;
const failures = [];
const check = (name, ok, detail = '') => {
  if (!ok) failures.push(`${name}${detail ? ' — ' + detail : ''}`);
};

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--enable-unsafe-swiftshader']
});
const page = await browser.newPage({ viewport: { width: 2560, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));
page.on('console', (message) => {
  if (message.type() !== 'error') return;
  const text = message.text();
  if (/CORS|ERR_FAILED|endfield|net::|Failed to load resource/i.test(text)) return;
  errors.push(text);
});
page.on('response', (response) => {
  const resource = new URL(response.url());
  if (response.status() >= 400 && resource.origin === new URL(url).origin && resource.pathname.startsWith('/assets/')) {
    errors.push(`${response.status()} ${resource.pathname}`);
  }
});

async function mount() {
  await page.evaluate(() => {
    applyBoard(activeScene, { items: [{ id: 'aquarium', x: 0, y: 0, size: 'A' }] });
  });
  await page.waitForFunction(
    () => {
      const card = document.querySelector('#sceneDashboard [data-card="aquarium"]');
      return Boolean(card?._aquariumPapercut?.ready);
    },
    null,
    { timeout: 30000 }
  );
}

const stats = () => page.evaluate(() => document.querySelector('#sceneDashboard [data-card="aquarium"]')?._aquariumPapercut.stats());
const motion = () =>
  page.evaluate(() => {
    const card = document.querySelector('#sceneDashboard [data-card="aquarium"]');
    const frame = card.querySelector('[data-aquarium-papercut-frame]');
    return frame.contentWindow.__PAPER_SCENE__.motion();
  });

try {
  await page.goto(url);
  await page.evaluate(() => setDesign('scenes'));
  await mount();

  const initial = await stats();
  check('scene ready', initial && initial.calls > 0 && initial.triangles > 0, JSON.stringify(initial));
  check('13 fish species', initial.fishSpecies === 13, String(initial.fishSpecies));
  check('5 school members', initial.schoolMembers === 5, String(initial.schoolMembers));
  check('10 fish layers', initial.fishLayerCount === 10, String(initial.fishLayerCount));
  check('30 fish capacity', initial.maxFish === 30, String(initial.maxFish));
  check('240 second loop', initial.duration === 240, String(initial.duration));

  const geometry = await page.evaluate(() => {
    const card = document.querySelector('#sceneDashboard [data-card="aquarium"]');
    const frame = card.querySelector('[data-aquarium-papercut-frame]');
    const box = card.getBoundingClientRect();
    const dash = document.getElementById('sceneDashboard').getBoundingClientRect();
    return {
      cardW: Math.round(box.width),
      cardH: Math.round(box.height),
      dashW: Math.round(dash.width),
      dashH: Math.round(dash.height),
      overflowX: card.scrollWidth - card.clientWidth,
      overflowY: card.scrollHeight - card.clientHeight,
      frameW: Math.round(frame.getBoundingClientRect().width),
      frameH: Math.round(frame.getBoundingClientRect().height)
    };
  });
  check(
    'card fills board',
    Math.abs(geometry.cardW - geometry.dashW) <= 1 && Math.abs(geometry.cardH - geometry.dashH) <= 1,
    JSON.stringify(geometry)
  );
  check('no overflow', geometry.overflowX <= 0 && geometry.overflowY <= 0, JSON.stringify(geometry));
  check('iframe fills card', geometry.frameW === geometry.cardW && geometry.frameH === geometry.cardH, JSON.stringify(geometry));

  await page.evaluate(() => document.querySelector('[data-card="aquarium"]')._aquariumPapercut.seek(0));
  const zeroMotion = await motion();
  await page.evaluate(() => document.querySelector('[data-card="aquarium"]')._aquariumPapercut.seek(240));
  const loopMotion = await motion();
  check('0 / 240 seconds identical motion', JSON.stringify(zeroMotion) === JSON.stringify(loopMotion));

  await page.evaluate(() => document.querySelector('[data-card="aquarium"]')._aquariumPapercut.seek(6));
  const sixMotion = await motion();
  check('6 seconds changes motion', JSON.stringify(sixMotion) !== JSON.stringify(zeroMotion));
  await page.locator('[data-card="aquarium"]').screenshot({ path: path.join(output, 'card.png') });

  await page.evaluate(() => document.querySelector('[data-card="aquarium"]')._aquariumPapercut.resume());
  await page.waitForTimeout(250);
  check('resume starts simulation', !(await stats()).paused);
  await page.evaluate(() => document.querySelector('[data-card="aquarium"]')._aquariumPapercut.pause());
  check('pause stops simulation', (await stats()).paused);
  await page.evaluate(() => document.querySelector('[data-card="aquarium"]')._aquariumPapercut.resume());

  await page.evaluate(() => toggleBoardEdit(true));
  await page.waitForTimeout(100);
  check('editing pauses iframe', (await stats()).paused);
  await page.evaluate(() => toggleBoardEdit(false));
  await page.waitForTimeout(100);
  check('leaving edit resumes iframe', !(await stats()).paused);

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(50);
  check('hidden page pauses iframe', (await stats()).paused);
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(100);
  check('visible page resumes iframe', !(await stats()).paused);

  await page.evaluate(() => {
    window.__oldPaperCard = document.querySelector('[data-card="aquarium"]');
    window.__oldPaperRuntime = window.__oldPaperCard._aquariumPapercut;
    applyBoard(activeScene, { items: [] });
  });
  const disposed = await page.evaluate(() => ({
    ready: window.__oldPaperRuntime.ready,
    stats: window.__oldPaperRuntime.stats(),
    marker: window.__oldPaperCard.dataset.aquariumPapercutReady
  }));
  check(
    'unmount disposes iframe runtime',
    !disposed.ready && disposed.stats === null && disposed.marker === 'false',
    JSON.stringify(disposed)
  );

  for (let index = 0; index < 3; index += 1) {
    await mount();
    await page.evaluate(() => applyBoard(activeScene, { items: [] }));
  }
  await mount();
  check('repeat mount remains complete', (await stats()).fishSpecies === 13);
  check('no console errors', errors.length === 0, errors.join(' | '));

  await writeFile(
    path.join(output, 'report.json'),
    JSON.stringify({ failures, errors, initial, geometry, disposed, final: await stats() }, null, 2)
  );
} finally {
  await browser.close();
  await server.close();
}

console.log(JSON.stringify({ failures, errors }, null, 2));
if (failures.length || errors.length) process.exit(1);
