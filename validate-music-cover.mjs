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
  if (options.history) {
    await page.addInitScript((tracks) => {
      localStorage.setItem('baros-play-history-v1', JSON.stringify({ v: 1, tracks }));
    }, options.history);
  }
  await page.goto(`${url}?shell=1`);
  await page.waitForSelector('.scene-tab', { state: 'attached' });
  await page.evaluate(() => {
    applyBoard('render', { items: [{ id: 'music', x: 0, y: 0, size: 'L' }] });
  });
  return { context, page, errors };
}

function image(bytes, mime = 'image/jpeg') {
  return `data:${mime};base64,${'A'.repeat(bytes)}`;
}

try {
  {
    const session = await open();
    const small = image(8 * 1024);
    const huge = image(64 * 1024);
    const remote = 'https://cdn.example/cover.jpg';
    const insecure = 'http://cdn.example/cover.jpg';
    const text = 'data:text/plain;base64,AAAA';
    const accepted = await session.page.evaluate(
      async ({ small, huge, remote, insecure, text }) => {
        const play = (title, extra) => {
          window.__BAROS_PLAY__.tick({
            connected: true,
            playing: true,
            title,
            artist: '甲',
            album: '专辑',
            receivedAt: Date.now(),
            ...extra
          });
        };
        play('小封面', { cover: small });
        play('大封面', { cover: huge });
        play('远程', { cover: remote });
        play('明文', { cover: insecure });
        play('非图片', { cover: text });
        const row = (title) => window.__BAROS_PLAY__.history.tracks.find((item) => item.title === title);
        return {
          small: row('小封面')?.cover === small,
          huge: row('大封面')?.cover === '',
          remote: row('远程')?.cover === remote,
          insecure: row('明文')?.cover === insecure,
          text: row('非图片')?.cover === ''
        };
      },
      { small, huge, remote, insecure, text }
    );
    check('playCover 8KB', accepted.small);
    check('playCover 64KB', accepted.huge);
    check('playCover https', accepted.remote);
    check('playCover http', accepted.insecure);
    check('playCover non-image', accepted.text);
    check('boundary errors', session.errors.length === 0, session.errors.join(' | '));
    await session.context.close();
  }

  {
    const session = await open();
    const cover = image(1024);
    const flow = await session.page.evaluate((cover) => {
      const tick = (playing, nextCover) => {
        applyIntegrationPayload({
          apps: {},
          media: {
            connected: true,
            playing,
            title: '切歌',
            artist: '甲',
            album: '专辑',
            cover: nextCover,
            receivedAt: Date.now()
          }
        });
      };
      tick(true, '');
      const first = window.__BAROS_PLAY__.history.tracks.find((item) => item.title === '切歌');
      const empty = first ? first.cover || '' : null;
      const recentEmpty = document.querySelector('[data-music-history] img');
      tick(true, cover);
      const second = window.__BAROS_PLAY__.history.tracks.find((item) => item.title === '切歌');
      const player = document.querySelector('[data-media-cover] img')?.getAttribute('src') || '';
      const recent = document.querySelector('[data-music-history] img')?.getAttribute('src') || '';
      applyIntegrationPayload({
        apps: {},
        media: {
          connected: true,
          playing: true,
          title: '暂停歌',
          artist: '甲',
          album: '专辑',
          cover: '',
          receivedAt: Date.now()
        }
      });
      applyIntegrationPayload({
        apps: {},
        media: {
          connected: true,
          playing: false,
          title: '暂停歌',
          artist: '甲',
          album: '专辑',
          cover,
          receivedAt: Date.now()
        }
      });
      const paused = window.__BAROS_PLAY__.history.tracks.find((item) => item.title === '暂停歌');
      const before = window.__BAROS_PLAY__.history.tracks.length;
      applyIntegrationPayload({
        apps: {},
        media: {
          connected: true,
          playing: false,
          title: '从未播放',
          artist: '乙',
          album: '空',
          cover,
          receivedAt: Date.now()
        }
      });
      return {
        empty,
        recentEmpty: !!recentEmpty,
        filled: second?.cover === cover,
        recent: recent === cover,
        player: player === cover,
        paused: paused?.cover === cover,
        created: window.__BAROS_PLAY__.history.tracks.length !== before
      };
    }, cover);
    check('first frame empty', flow.empty === '' && !flow.recentEmpty, JSON.stringify(flow));
    check('second frame cover', flow.filled && flow.recent, JSON.stringify(flow));
    check('paused cover', flow.paused && !flow.created, JSON.stringify(flow));
    check('same cover', flow.player && flow.recent, JSON.stringify(flow));
    check('flow errors', session.errors.length === 0, session.errors.join(' | '));
    await session.context.close();
  }

  {
    const now = Date.now();
    const cover = image(2048);
    const history = Array.from({ length: 200 }, (_, index) => ({
      key: `甲|曲${index}|`,
      title: `曲${index}`,
      artist: '甲',
      album: '',
      cover,
      day: '2026-11-02',
      seconds: 1,
      lastAt: now - index * 1000
    }));
    const session = await open({ history });
    const pruned = await session.page.evaluate(() => {
      const tracks = window.__BAROS_PLAY__.history.tracks;
      const withCover = tracks.filter((item) => item.cover).length;
      const newestKeeps = tracks.slice(0, 120).every((item) => item.cover);
      const olderDrops = tracks.slice(120).every((item) => !Object.prototype.hasOwnProperty.call(item, 'cover'));
      return {
        count: tracks.length,
        withCover,
        newestKeeps,
        olderDrops,
        bytes: JSON.stringify(window.__BAROS_PLAY__.history).length
      };
    });
    check(
      'cover cap',
      pruned.count === 200 && pruned.withCover === 120 && pruned.newestKeeps && pruned.olderDrops && pruned.bytes < 4 * 1024 * 1024,
      JSON.stringify(pruned)
    );
    check('cap errors', session.errors.length === 0, session.errors.join(' | '));
    await session.context.close();
  }

  {
    const session = await open();
    const quota = await session.page.evaluate((cover) => {
      window.__BAROS_PLAY__.tick({
        connected: true,
        playing: true,
        title: '配额',
        artist: '甲',
        album: '专辑',
        cover,
        receivedAt: Date.now()
      });
      const before = window.__BAROS_PLAY__.history.tracks.length;
      const original = localStorage.setItem.bind(localStorage);
      const attempts = [];
      localStorage.setItem = (key, value) => {
        if (key === 'baros-play-history-v1') {
          const hasCover = value.includes('"cover"');
          attempts.push(hasCover);
          if (hasCover) throw new DOMException('quota', 'QuotaExceededError');
        }
        return original(key, value);
      };
      window.__BAROS_PLAY__.flush();
      window.__BAROS_PLAY__.flush();
      const stored = localStorage.getItem('baros-play-history-v1');
      const tracks = window.__BAROS_PLAY__.history.tracks;
      return {
        before,
        after: tracks.length,
        attempts,
        storedHasCover: !!stored && stored.includes('"cover"'),
        memoryCover: tracks.some((item) => item.cover),
        warned: window.__BAROS_STATE__.warnings.some((item) => item.key === 'baros-play-history-v1')
      };
    }, image(512));
    check(
      'quota fallback',
      quota.before === 1 &&
        quota.after === 1 &&
        quota.attempts.length === 2 &&
        quota.attempts[0] === true &&
        quota.attempts[1] === false &&
        !quota.storedHasCover &&
        !quota.memoryCover &&
        quota.warned,
      JSON.stringify(quota)
    );
    check('quota errors', session.errors.length === 0, session.errors.join(' | '));
    await session.context.close();
  }
} finally {
  await browser.close();
}

console.log(JSON.stringify({ failures }, null, 2));
if (failures.length) process.exit(1);
