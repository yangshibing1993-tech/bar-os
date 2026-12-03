// 独立 3D 版鱼缸：内嵌资源 / 骨骼动画 / 绝对时间闭环 / 生命周期 / 双卡隔离。
import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { startStaticServer } from './tests/static-server.mjs';

const root = process.cwd();
const output = path.join(root, 'previews', 'aquarium3d');
await mkdir(output, { recursive: true });
const server = await startStaticServer(root);
const url = server.url;
const failures = [];
const check = (name, ok, detail = '') => {
  if (!ok) failures.push(`${name}${detail ? ' — ' + detail : ''}`);
};
const hash = (buffer) => createHash('sha256').update(buffer).digest('hex');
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
  if (!/CORS|ERR_FAILED|endfield|net::|Failed to load resource/i.test(text)) errors.push(text);
});
page.on('response', (response) => {
  const resource = new URL(response.url());
  if (response.status() >= 400 && resource.origin === new URL(url).origin && resource.pathname.startsWith('/assets/')) {
    errors.push(`${response.status()} ${resource.pathname}`);
  }
});

async function mount3d() {
  await page.evaluate(() => applyBoard(activeScene, { items: [{ id: 'aquarium3d', x: 0, y: 0, size: 'A' }] }));
  await page.evaluate(async () => {
    const card = document.querySelector('[data-card="aquarium3d"]');
    await card._aquarium3d.ready;
  });
}
const stats = () => page.evaluate(() => document.querySelector('[data-card="aquarium3d"]')?._aquarium3d.stats());
async function captureFrame(time, filename) {
  await page.evaluate((nextTime) => {
    const api = document.querySelector('[data-card="aquarium3d"]')._aquarium3d;
    api.seek(nextTime);
    const canvas = document.querySelector('.aquarium3d-canvas');
    const copy = document.createElement('canvas');
    copy.width = canvas.width;
    copy.height = canvas.height;
    const context = copy.getContext('2d');
    context.drawImage(canvas, 0, 0);
    window.__aquariumFrame = context.getImageData(0, 0, copy.width, copy.height).data;
    window.__aquariumPose = api.pose();
  }, time);
  return page.locator('[data-card="aquarium3d"]').screenshot({ path: path.join(output, filename) });
}
async function compareCapturedFrames() {
  return page.evaluate(() => {
    const current = window.__aquariumFrame;
    const previous = window.__aquariumFrameReference;
    const poseEqual = JSON.stringify(window.__aquariumPose) === JSON.stringify(window.__aquariumPoseReference);
    let changed = 0;
    let max = 0;
    let sum = 0;
    for (let index = 0; index < current.length; index += 1) {
      const delta = Math.abs(current[index] - previous[index]);
      if (delta) changed += 1;
      max = Math.max(max, delta);
      sum += delta;
    }
    return { poseEqual, changed, max, mean: sum / current.length };
  });
}
async function rememberCapturedFrame() {
  await page.evaluate(() => {
    window.__aquariumFrameReference = window.__aquariumFrame;
    window.__aquariumPoseReference = window.__aquariumPose;
  });
}

try {
  await page.goto(url);
  await page.evaluate(() => setDesign('scenes'));
  await mount3d();
  const initial = await stats();
  check('eight fish', initial.fish === 8, JSON.stringify(initial));
  check('nine absolute animations', initial.animations === 9, String(initial.animations));
  check('seven original textures', initial.textures === 7, String(initial.textures));
  check('WebGL draws scene', initial.drawCalls > 0 && initial.triangles > 0, JSON.stringify(initial));
  check(
    'canvas matches card',
    Math.abs(initial.width - initial.cssWidth) <= 1 && Math.abs(initial.height - initial.cssHeight) <= 1,
    JSON.stringify(initial)
  );

  const zero = await captureFrame(0, 'card-0.png');
  await rememberCapturedFrame();
  const twentyFour = await captureFrame(24, 'card-24.png');
  const loopDifference = await compareCapturedFrames();
  check('0 / 24 seconds identical pose', loopDifference.poseEqual, JSON.stringify(loopDifference));
  check(
    '0 / 24 seconds within GPU pixel tolerance',
    loopDifference.max <= 2 && loopDifference.mean <= 0.01,
    JSON.stringify(loopDifference)
  );

  const fourA = await captureFrame(4, 'card.png');
  await rememberCapturedFrame();
  await captureFrame(1, 'card-1.png');
  const fourB = await captureFrame(4, 'card-4-return.png');
  const returnDifference = await compareCapturedFrames();
  check('4 → 1 → 4 seconds deterministic pose', returnDifference.poseEqual, JSON.stringify(returnDifference));
  check(
    '4 → 1 → 4 seconds within GPU pixel tolerance',
    returnDifference.max <= 2 && returnDifference.mean <= 0.01,
    JSON.stringify(returnDifference)
  );

  await page.evaluate(() => document.querySelector('[data-card="aquarium3d"]')._aquarium3d.resume());
  await page.waitForTimeout(2400);
  const playing = await stats();
  check('animation running', playing.running && playing.frames > initial.frames + 10, JSON.stringify(playing));
  check('useful measured fps', playing.fps >= 20, String(playing.fps));

  await page.evaluate(() => toggleBoardEdit(true));
  await page.waitForTimeout(100);
  check('editing stops rAF', !(await stats()).running);
  await page.evaluate(() => toggleBoardEdit(false));
  await page.waitForTimeout(100);
  check('leaving edit resumes', (await stats()).running);

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  check('hidden page stops rAF', !(await stats()).running);
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(100);
  check('visible page resumes', (await stats()).running);

  await page.evaluate(() => {
    window.__oldAquarium3d = document.querySelector('[data-card="aquarium3d"]')._aquarium3d;
    applyBoard(activeScene, { items: [] });
  });
  const disposed = await page.evaluate(() => window.__oldAquarium3d.stats());
  check('unmount disposes runtime', disposed.disposed && !disposed.running, JSON.stringify(disposed));

  for (let index = 0; index < 3; index += 1) {
    await mount3d();
    await page.evaluate(() => applyBoard(activeScene, { items: [] }));
  }
  await mount3d();
  check('repeat mount remains complete', (await stats()).fish === 8 && (await stats()).animations === 9);

  // Stress both cards in one DOM. Half-width placement is test-only because both production cards are A-only.
  await page.evaluate(() => {
    stateCache.cards.aquarium = {
      savedAt: Date.now(),
      quality: 76,
      satiety: 42,
      fish: [{ species: 'blue', growth: 66, born: Date.now() - 864e5 }],
      feedCount: 0,
      decor: []
    };
    applyBoard(activeScene, {
      items: [
        { id: 'aquarium', x: 0, y: 0, size: 'A' },
        { id: 'aquarium3d', x: 0, y: 0, size: 'A' }
      ]
    });
    const pixel = document.querySelector('[data-card="aquarium"]');
    const three = document.querySelector('[data-card="aquarium3d"]');
    pixel.style.gridColumn = '1 / span 6';
    three.style.gridColumn = '7 / span 6';
  });
  await page.waitForFunction(() => document.querySelector('[data-card="aquarium"]')?._aquariumPapercut?.ready, null, { timeout: 30000 });
  await page.evaluate(async () => {
    const card = document.querySelector('[data-card="aquarium3d"]');
    await card._aquarium3d.ready;
  });
  await page.waitForTimeout(250);
  const dual = await page.evaluate(() => {
    const paper = document.querySelector('[data-card="aquarium"]')._aquariumPapercut;
    paper.pause();
    return {
      paperSpecies: paper.stats().fishSpecies,
      paperPaused: paper.stats().paused,
      threeFish: document.querySelector('[data-card="aquarium3d"]')._aquarium3d.stats().fish,
      separateState: !Object.prototype.hasOwnProperty.call(stateCache.cards, 'aquarium3d')
    };
  });
  check(
    'dual-card interaction isolation',
    dual.paperSpecies === 13 && dual.paperPaused && dual.threeFish === 8 && dual.separateState,
    JSON.stringify(dual)
  );

  await page.evaluate(() => flushStateWrite());
  const stored = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('baros-state-v1') || '{}');
    return { pixel: Boolean(state.cards?.aquarium), three: Object.prototype.hasOwnProperty.call(state.cards || {}, 'aquarium3d') };
  });
  check('3D aquarium does not persist state', !stored.three, JSON.stringify(stored));
  check('no console errors', errors.length === 0, errors.join(' | '));

  await writeFile(
    path.join(output, 'report.json'),
    JSON.stringify(
      {
        failures,
        errors,
        initial,
        playing,
        dual,
        stored,
        loopDifference,
        returnDifference,
        hashes: { zero: hash(zero), twentyFour: hash(twentyFour), fourA: hash(fourA), fourB: hash(fourB) }
      },
      null,
      2
    )
  );
} finally {
  await browser.close();
  await server.close();
}

console.log(JSON.stringify({ failures, errors }, null, 2));
if (failures.length || errors.length) process.exit(1);
