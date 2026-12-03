import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = process.cwd();
const url = pathToFileURL(path.join(root, 'index.html')).href;
const failures = [];
const check = (name, ok, detail = '') => {
  if (!ok) failures.push(`${name}${detail ? ' — ' + detail : ''}`);
};

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true
});

async function open(options = {}) {
  const context = await browser.newContext({ viewport: { width: 2560, height: 720 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  if (options.clock) await page.clock.install({ time: Date.now() });
  await page.addInitScript(
    (init) => {
      window.chrome = { webview: { postMessage() {}, addEventListener() {} } };
      if (!init.corrupt) return;
      localStorage.setItem('baros-play-history-v1', '{bad');
    },
    { corrupt: options.corrupt === true }
  );
  await page.goto(options.shell ? `${url}?shell=1` : url);
  await page.waitForSelector('.scene-tab', { state: 'attached' });
  if (!options.shell) await page.locator('[data-design="scenes"]').click();
  return { context, page, errors };
}

async function showSuite(page) {
  await page.evaluate(() => {
    applyBoard('render', {
      items: [
        { id: 'music', x: 0, y: 0, size: 'L' },
        { id: 'albumwall', x: 4, y: 0, size: 'L' },
        { id: 'playtime', x: 8, y: 0, size: 'L' }
      ]
    });
  });
}

async function readSuite(page) {
  return page.evaluate(() => {
    const history = window.__BAROS_PLAY__.history.tracks.map((item) => ({
      title: item.title,
      album: item.album,
      seconds: item.seconds,
      lastAt: item.lastAt,
      day: item.day
    }));
    return {
      recent: document.querySelector('[data-music-history]')?.textContent || '',
      recentLabel: document.querySelector('.music-recent-head')?.textContent || '',
      album: document.querySelector('[data-card="albumwall"]')?.textContent || '',
      albumTag: document.querySelector('[data-card="albumwall"] .widget-tag')?.textContent || '',
      albums: [...document.querySelectorAll('[data-album-name]')].map((node) => node.dataset.albumName),
      play: document.querySelector('.listening-goal-copy')?.textContent || '',
      playTag: document.querySelector('[data-card="playtime"] .widget-tag')?.textContent || '',
      earned: document.querySelectorAll('.listening-medal.earned').length,
      history,
      warnings: window.__BAROS_STATE__.warnings.map((item) => item.key),
      stored: localStorage.getItem('baros-play-history-v1'),
      exported: JSON.stringify(serializeState())
    };
  });
}

async function tick(page, media) {
  await page.evaluate((media) => {
    window.__BAROS_PLAY__.tick({ connected: true, playing: true, artist: '', album: '', ...media });
  }, media);
}

const results = {};
try {
  {
    const session = await open();
    await showSuite(session.page);
    const state = await readSuite(session.page);
    check('empty recent', state.recent.includes('播放后自动记录') && !state.recent.includes('夜间飞行'), state.recent);
    check('empty label', state.recentLabel.includes('RECENT · LOCAL'), state.recentLabel);
    check('empty album', state.album.includes('今天还没有有效播放（≥30 秒）') && state.albumTag === 'TODAY · LOCAL', state.albumTag);
    check(
      'empty play',
      state.play.includes('0 / 120 分钟') && !state.play.includes('102') && state.playTag === 'LOCAL' && state.earned === 0,
      state.play
    );
    check('empty errors', session.errors.length === 0, session.errors.join(' | '));
    results.empty = session.errors.length === 0 && state.recent.includes('播放后自动记录') && state.earned === 0;
    await session.context.close();
  }

  {
    const session = await open({ shell: true, clock: true });
    await showSuite(session.page);
    const track = (title, album, artist) => tick(session.page, { title, album, artist });
    await track('曲目A', '专辑甲', '甲');
    for (let index = 0; index < 3; index++) {
      await session.page.clock.fastForward(10000);
      await track('曲目A', '专辑甲', '甲');
    }
    let state = await readSuite(session.page);
    check('played count', state.history.length === 1 && state.history[0].seconds >= 30, JSON.stringify(state.history));
    check('played album', state.albums.join() === '专辑甲' && state.album.includes('1'), state.albums.join());
    check('played time', /([1-9]\d*(?:\.\d+)?|0\.[1-9]\d*) \/ 120 分钟/.test(state.play) && state.play.includes('0.5'), state.play);
    await track('曲目B', '专辑乙', '乙');
    await track('曲目A', '专辑甲', '甲');
    state = await readSuite(session.page);
    const recent = [...state.history].sort((a, b) => b.lastAt - a.lastAt).map((item) => item.title);
    check('switch count', state.history.length === 2 && recent[0] === '曲目A' && recent[1] === '曲目B', recent.join());
    await track('曲目C', '专辑丙', '丙');
    await session.page.clock.fastForward(10000);
    await track('曲目C', '专辑丙', '丙');
    state = await readSuite(session.page);
    check(
      'threshold',
      state.history.length === 3 && state.albums.join() === '专辑甲' && !state.albums.includes('专辑丙'),
      state.albums.join()
    );
    check('export', !state.exported.includes('曲目A') && !state.exported.includes('专辑甲'), state.exported.slice(0, 180));
    await session.page.evaluate(() => window.__BAROS_PLAY__.flush());
    const stored = await session.page.evaluate(() => localStorage.getItem('baros-play-history-v1'));
    await session.page.reload();
    await session.page.waitForSelector('.scene-tab', { state: 'attached' });
    await showSuite(session.page);
    state = await readSuite(session.page);
    check('reload', state.stored === stored && state.history.length === 3 && state.albums.join() === '专辑甲', state.albums.join());
    check('record errors', session.errors.length === 0, session.errors.join(' | '));
    results.record = state.history.length === 3 && state.albums.join() === '专辑甲' && session.errors.length === 0;
    await session.context.close();
  }

  {
    const session = await open({ corrupt: true });
    await showSuite(session.page);
    const state = await readSuite(session.page);
    check(
      'corrupt ui',
      state.recent.includes('播放后自动记录') && state.album.includes('今天还没有有效播放') && state.history.length === 0
    );
    check('corrupt kept', state.stored === '{bad' && state.warnings.includes('baros-play-history-v1'), state.warnings.join());
    check('corrupt errors', session.errors.length === 0, session.errors.join(' | '));
    results.corrupt = state.stored === '{bad' && state.history.length === 0 && session.errors.length === 0;
    await session.context.close();
  }
} finally {
  await browser.close();
}

console.log(JSON.stringify({ results, failures }, null, 2));
if (failures.length) process.exit(1);
