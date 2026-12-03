import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = process.cwd();
const url = pathToFileURL(path.join(root, 'index.html')).href;
const failures = [];
const check = (name, ok, detail = '') => {
  if (!ok) failures.push(`${name}${detail ? ' — ' + detail : ''}`);
};

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function scenePayload(title) {
  return {
    label: '自定义',
    title,
    desc: 'd',
    progress: 1,
    progressText: '1',
    left: 'l',
    one: '1',
    oneL: 'a',
    two: '2',
    twoL: 'b',
    three: '3',
    threeL: 'c',
    action: 'go',
    event: 'e',
    source: 's',
    app: 'A'
  };
}

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true
});

async function open(options = {}) {
  const context = await browser.newContext({ viewport: { width: 2560, height: 720 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.addInitScript(
    (init) => {
      window.chrome = { webview: { postMessage() {}, addEventListener() {} } };
      if (init.keep) return;
      localStorage.clear();
      Object.entries(init.entries).forEach(([key, value]) => localStorage.setItem(key, value));
    },
    { entries: options.entries || {}, keep: options.keep === true }
  );
  await page.goto(url);
  await page.waitForSelector('.scene-tab', { state: 'attached' });
  return { context, page, errors };
}

async function readState(page) {
  return page.evaluate(() => {
    const cache = window.__BAROS_STATE__.cache;
    return {
      cache,
      warnings: window.__BAROS_STATE__.warnings.map((item) => item.key),
      sceneOrder: sceneState.order.slice(),
      sceneNames: { ...sceneState.names },
      customAlpha: sceneState.custom['scene-alpha'] || null,
      alphaTitle: sceneData['scene-alpha'] ? sceneData['scene-alpha'].title : null,
      cardTheme,
      fontScale,
      autoSceneEnabled,
      autoPressed: document.querySelector('#autoSwitch').getAttribute('aria-pressed'),
      glassBlur: glassSettings.blur,
      glassMode: glassSettings.mode,
      textTitle: textSettings.title,
      textSubtle: textSettings.subtle,
      dockOrder: dockState.order.slice(),
      dockHidden: dockState.hidden.slice(),
      dockDom: [...document.querySelectorAll('[data-dock-app]')].map((item) => item.dataset.dockApp),
      tabs: [...document.querySelectorAll('.scene-tab')].map((tab) => tab.textContent),
      themeValue: document.querySelector('#cardTheme').value,
      themeDataset: document.querySelector('#scenes').dataset.theme,
      fontPressed: document.querySelector('button[data-font-scale="1.3"]')?.getAttribute('aria-pressed'),
      rules: { ...(window.__BAROS_STATE__.cache.behavior.autoSceneRules || {}) },
      main: !!document.querySelector('[data-card="main"]'),
      layoutItem: sceneLayouts.render && sceneLayouts.render.items ? sceneLayouts.render.items[0] : null,
      v1: localStorage.getItem('baros-state-v1'),
      themeStored: localStorage.getItem('baros-card-theme-v1')
    };
  });
}

const results = {};
try {
  {
    const session = await open();
    const state = await readState(session.page);
    fs.mkdirSync('previews/state-read', { recursive: true });
    await session.page.screenshot({ path: 'previews/state-read/default.png' });
    check(
      'empty scenes',
      state.sceneOrder.join() === 'code,render,chat,music' && state.tabs.join() === '编码,渲染,沟通,音乐',
      state.tabs.join()
    );
    check('empty theme', state.cardTheme === 'liquid' && state.themeValue === 'liquid');
    check('empty scale', state.fontScale === 1.15 && state.cache.appearance.typography.scale === 1.15);
    check('empty auto', state.autoSceneEnabled === false && state.autoPressed === 'false');
    check('empty board', state.main && state.cache.appearance.glass.blur === 6);
    check('empty warnings', state.warnings.length === 0, state.warnings.join());
    const emptyV1 = state.v1 ? JSON.parse(state.v1) : null;
    check('empty v1', !!emptyV1 && emptyV1.schema === 1 && emptyV1.appearance.theme === 'liquid' && emptyV1.app === 'baros');
    check('empty errors', session.errors.length === 0, session.errors.join(' | '));
    results.empty = session.errors.length === 0 && state.warnings.length === 0 && state.cardTheme === 'liquid';
    await session.context.close();
  }

  {
    const date = today();
    const session = await open({
      entries: {
        'baros-scenes-v1': JSON.stringify({
          legacy: true,
          order: ['code', 'render', 'chat', 'music', 'scene-alpha', 'scene-beta'],
          names: { code: '编码台', 'scene-alpha': '草图', 'scene-beta': '夜航' },
          custom: {
            'scene-alpha': { data: scenePayload('草图'), extra: 1 },
            'scene-beta': { data: scenePayload('夜航') }
          }
        }),
        'baros-grid-layouts-v3': JSON.stringify({
          render: { items: [{ id: 'main', x: 1, y: 0, size: 'L', note: 'drop' }], extra: 'drop' }
        }),
        'baros-system-dock-v1': JSON.stringify({ order: ['explorer', 'kimi'], hidden: ['wechat'], extra: 1 }),
        'baros-card-theme-v1': 'classic',
        'baros-liquid-glass-settings-v2': JSON.stringify({ blur: 12, mode: 'polar', mystery: true }),
        'baros-text-colors-v1': JSON.stringify({ title: '#112233', subtle: '#777777', mystery: '#abcdef' }),
        'baros-typography-v1': JSON.stringify(1.3),
        'baros-auto-scene-v1': JSON.stringify(true),
        'baros-native-capture-fps-v1': JSON.stringify(90),
        'baros-toilet-v1': JSON.stringify({ date, count: 3, total: 90, runningSince: null, extra: 'drop' }),
        'baros-smoke-v1': JSON.stringify({ date, count: 1, total: 10, runningSince: null })
      }
    });
    const state = await readState(session.page);
    const cache = state.cache;
    check('full order', state.sceneOrder.join() === 'code,render,chat,music,scene-alpha,scene-beta', state.sceneOrder.join());
    check('full names', state.tabs.join() === '编码台,渲染,沟通,音乐,草图,夜航' && state.alphaTitle === '草图', state.tabs.join());
    check(
      'full custom drop',
      state.customAlpha &&
        state.customAlpha.extra == null &&
        cache.scenes.legacy == null &&
        cache.scenes.custom['scene-alpha'].data.title === '草图'
    );
    check(
      'full layout',
      state.layoutItem && state.layoutItem.x === 1 && state.layoutItem.note == null && cache.layouts.render.extra == null
    );
    check(
      'full dock',
      state.dockOrder[0] === 'explorer' &&
        state.dockHidden.join() === 'wechat' &&
        state.dockDom[0] === 'explorer' &&
        !state.dockDom.includes('wechat'),
      state.dockDom.join()
    );
    check('full theme', state.cardTheme === 'classic' && state.themeDataset === 'classic' && state.themeStored === 'classic');
    check(
      'full glass',
      state.glassBlur === 12 &&
        state.glassMode === 'polar' &&
        cache.appearance.glass.mystery == null &&
        cache.appearance.glass.displacement === 70
    );
    check('full text', state.textTitle === '#112233' && state.textSubtle === '#666666' && cache.appearance.text.mystery == null);
    check('full type', state.fontScale === 1.3 && state.fontPressed === 'true' && cache.appearance.typography.scale === 1.3);
    check('full auto', state.autoSceneEnabled === true && state.autoPressed === 'true' && cache.behavior.captureFps === 90);
    check('full cards', cache.cards.toilet.count === 3 && cache.cards.toilet.extra == null && cache.cards.smoke.count === 1);
    const storedFull = JSON.parse(state.v1);
    check(
      'full schema',
      cache.schema == null &&
        cache.savedAt == null &&
        storedFull.schema === 1 &&
        storedFull.appearance.theme === 'classic' &&
        storedFull.appearance.typography.scale === 1.3 &&
        storedFull.behavior.captureFps === 90 &&
        storedFull.behavior.autoScene === true &&
        Object.keys(storedFull.behavior.autoSceneRules).length === 5 &&
        storedFull.behavior.autoSceneRules.blender === 'render'
    );
    check('full warnings', state.warnings.length === 0, state.warnings.join());
    check('full errors', session.errors.length === 0, session.errors.join(' | '));
    const toilet = await session.page.evaluate(() => {
      applyBoard('render', { items: [{ id: 'toilet', x: 0, y: 0, size: 'U' }] });
      return document.querySelector('[data-card="toilet"] [data-break-total]')?.textContent || '';
    });
    check('full toilet', toilet.includes('今日 3 次'), toilet);
    results.full = state.cardTheme === 'classic' && state.fontScale === 1.3 && cache.cards.toilet.count === 3;
    await session.context.close();
  }

  {
    const session = await open({
      entries: {
        'baros-grid-layouts-v3': '{bad',
        'baros-card-theme-v1': 'classic',
        'baros-scenes-v1': JSON.stringify({
          order: ['code', 'render', 'chat', 'music'],
          names: { code: '改名' },
          custom: {}
        })
      }
    });
    const state = await readState(session.page);
    check('corrupt layout default', state.main && state.warnings.includes('baros-grid-layouts-v3'));
    check('corrupt keeps scenes', state.tabs[0] === '改名', state.tabs.join());
    check('corrupt keeps theme', state.cardTheme === 'classic');
    check('corrupt errors', session.errors.length === 0, session.errors.join(' | '));
    results.corrupt = state.warnings.includes('baros-grid-layouts-v3') && state.cardTheme === 'classic' && session.errors.length === 0;
    await session.context.close();
  }

  {
    const session = await open({
      entries: {
        'baros-scenes-v1': JSON.stringify({ order: 'oops', names: { code: 'X' } }),
        'baros-card-theme-v1': 'relief'
      }
    });
    const state = await readState(session.page);
    check(
      'type scenes',
      state.sceneOrder.join() === 'code,render,chat,music' && state.sceneNames.code === '编码' && state.tabs[0] === '编码',
      state.tabs.join()
    );
    check('type theme', state.cardTheme === 'relief' && state.themeDataset === 'relief');
    check('type warning', state.warnings.includes('baros-scenes-v1'), state.warnings.join());
    check('type errors', session.errors.length === 0, session.errors.join(' | '));
    results.typed = state.sceneNames.code === '编码' && state.cardTheme === 'relief';
    await session.context.close();
  }

  {
    const session = await open({ keep: true });
    const stored = await session.page.evaluate(() => {
      const select = document.querySelector('#cardTheme');
      select.value = 'classic';
      select.dispatchEvent(new Event('change'));
      return localStorage.getItem('baros-card-theme-v1');
    });
    await session.page.waitForTimeout(400);
    const v1 = await session.page.evaluate(() => localStorage.getItem('baros-state-v1'));
    const written = JSON.parse(v1);
    check('write raw', stored === 'classic', JSON.stringify(stored));
    check('write v1', written.schema === 1 && written.appearance.theme === 'classic' && written.app === 'baros');
    await session.page.reload();
    await session.page.waitForSelector('.scene-tab', { state: 'attached' });
    const state = await readState(session.page);
    check(
      'write reload',
      state.cardTheme === 'classic' &&
        state.themeValue === 'classic' &&
        state.cache.appearance.theme === 'classic' &&
        state.themeStored === 'classic'
    );
    check('write errors', session.errors.length === 0, session.errors.join(' | '));
    results.write = stored === 'classic' && written.schema === 1 && state.cardTheme === 'classic';
    await session.context.close();
  }

  {
    const session = await open({
      entries: {
        'baros-state-v1': JSON.stringify({
          schema: 1,
          app: 'baros',
          savedAt: '2026-10-29T00:00:00.000Z',
          scenes: {
            order: ['code', 'render', 'chat', 'music'],
            names: { code: '编码', render: '渲染', chat: '沟通', music: '音乐' },
            custom: {}
          },
          layouts: { render: { items: [{ id: 'music', x: 8, y: 0, size: 'L' }] } },
          dock: { order: ['explorer'], hidden: [] },
          appearance: { theme: 'relief', typography: { scale: 1.5 } },
          behavior: { autoScene: false, captureFps: 60 },
          cards: {}
        }),
        'baros-card-theme-v1': 'classic',
        'baros-typography-v1': JSON.stringify(1),
        'baros-grid-layouts-v3': JSON.stringify({ render: { items: [{ id: 'main', x: 1, y: 0, size: 'L' }] } })
      }
    });
    const state = await readState(session.page);
    const card = await session.page.evaluate(() => document.querySelector('#sceneDashboard > [data-card]')?.dataset.card || '');
    check(
      'priority theme',
      state.cardTheme === 'relief' && state.fontScale === 1.5 && card === 'music',
      `${state.cardTheme} ${state.fontScale} ${card}`
    );
    check('priority errors', session.errors.length === 0, session.errors.join(' | '));
    results.priority = state.cardTheme === 'relief' && state.fontScale === 1.5 && card === 'music' && session.errors.length === 0;
    await session.context.close();
  }

  {
    const session = await open({
      entries: {
        'baros-state-v1': '{bad',
        'baros-card-theme-v1': 'classic',
        'baros-typography-v1': JSON.stringify(1.3)
      }
    });
    const state = await readState(session.page);
    check('corrupt v1 theme', state.cardTheme === 'classic' && state.fontScale === 1.3, `${state.cardTheme} ${state.fontScale}`);
    check('corrupt v1 warning', state.warnings.includes('baros-state-v1') && state.v1 === '{bad', state.warnings.join());
    check('corrupt v1 errors', session.errors.length === 0, session.errors.join(' | '));
    results.corruptV1 =
      state.cardTheme === 'classic' && state.v1 === '{bad' && state.warnings.includes('baros-state-v1') && session.errors.length === 0;
    await session.context.close();
  }

  {
    const session = await open();
    await session.page.evaluate(() => {
      sceneState.custom.exportProbe = {
        background: 'data:image/png;base64,AAAA',
        url: 'https://secret.example/a',
        path: 'D:/secret/project',
        projectPath: 'D:/secret',
        title: 'keep'
      };
    });
    await session.page.evaluate(() => setDesign('scenes'));
    await session.page.click('#boardSettingsBtn');
    const downloadPromise = session.page.waitForEvent('download');
    await session.page.click('#stateExport');
    const download = await downloadPromise;
    const exported = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
    const secretKeys = [];
    const walk = (value, trail) => {
      if (Array.isArray(value)) value.forEach((item, index) => walk(item, `${trail}.${index}`));
      else if (value && typeof value === 'object')
        Object.entries(value).forEach(([key, item]) => {
          if (/background|url|path/i.test(key)) secretKeys.push(`${trail}.${key}`);
          walk(item, `${trail}.${key}`);
        });
    };
    walk(exported, 'state');
    const bytes = Buffer.byteLength(JSON.stringify(exported));
    check('export name', /^baros-state-\d{8}-\d{4}\.json$/.test(download.suggestedFilename()), download.suggestedFilename());
    check('export schema', exported.schema === 1 && exported.app === 'baros' && secretKeys.length === 0, secretKeys.join());
    check('export size', bytes < 100 * 1024, String(bytes));
    check('export kept', exported.scenes.custom.exportProbe.title === 'keep');
    check(
      'export rules',
      exported.behavior.autoSceneRules.cursor === 'code' &&
        exported.behavior.autoSceneRules.qqmusic === 'music' &&
        Object.keys(exported.behavior.autoSceneRules).length === 5
    );
    results.export = { bytes, secrets: secretKeys.length, ok: exported.schema === 1 && secretKeys.length === 0 && bytes < 100 * 1024 };
    await session.context.close();
  }

  {
    const fixture = path.join(root, 'previews', 'state-v1', 'import-fixture.json');
    fs.mkdirSync(path.dirname(fixture), { recursive: true });
    fs.writeFileSync(
      fixture,
      JSON.stringify({
        schema: 1,
        app: 'baros',
        savedAt: '2026-10-29T01:02:03.000Z',
        scenes: {
          order: ['code', 'render', 'chat', 'music'],
          names: { code: '编码', render: '渲染', chat: '沟通', music: '音乐' },
          custom: {}
        },
        layouts: { render: { items: [{ id: 'hardware', x: 4, y: 0, size: 'M' }] } },
        dock: { order: ['kimi'], hidden: [] },
        appearance: { theme: 'relief', typography: { scale: 1.5 } },
        behavior: { autoScene: true, captureFps: 120 },
        cards: {},
        background: 'data:image/png;base64,AAAA',
        browser: { url: 'https://secret.example/baros', path: 'D:/secret' }
      })
    );
    const session = await open({ keep: true });
    session.page.on('dialog', (dialog) => dialog.accept());
    await Promise.all([
      session.page.waitForNavigation({ waitUntil: 'load' }),
      session.page.locator('#stateImportInput').setInputFiles(fixture)
    ]);
    await session.page.waitForSelector('.scene-tab', { state: 'attached' });
    const state = await readState(session.page);
    const imported = JSON.parse(state.v1);
    const backups = await session.page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('baros-state-backup-')));
    const card = await session.page.evaluate(() => document.querySelector('#sceneDashboard > [data-card]')?.dataset.card || '');
    const secretKeys = [];
    const walk = (value) => {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object')
        Object.entries(value).forEach(([key, item]) => {
          if (/background|url|path/i.test(key)) secretKeys.push(key);
          walk(item);
        });
    };
    walk(imported);
    check(
      'import applied',
      state.cardTheme === 'relief' && state.fontScale === 1.5 && state.autoSceneEnabled === true && card === 'hardware',
      `${state.cardTheme} ${state.fontScale} ${card}`
    );
    check(
      'import stored',
      imported.schema === 1 && imported.behavior.captureFps === 120 && secretKeys.length === 0 && backups.length === 1,
      `${secretKeys.join()} backups=${backups.length}`
    );
    check('import errors', session.errors.length === 0, session.errors.join(' | '));
    check(
      'import default rules',
      state.rules.cursor === 'code' && state.rules.blender === 'render' && Object.keys(state.rules).length === 5,
      JSON.stringify(state.rules)
    );
    results.import = state.cardTheme === 'relief' && state.fontScale === 1.5 && backups.length === 1 && secretKeys.length === 0;
    await session.context.close();
  }

  {
    const session = await open({ entries: { 'baros-card-theme-v1': 'classic' } });
    await session.page.evaluate(() => {
      const original = localStorage.setItem.bind(localStorage);
      localStorage.setItem = (key, value) => {
        if (key === 'baros-state-v1') throw new Error('quota');
        return original(key, value);
      };
      const select = document.querySelector('#cardTheme');
      select.value = 'relief';
      select.dispatchEvent(new Event('change'));
    });
    await session.page.waitForTimeout(400);
    const after = await session.page.evaluate(() => ({
      theme: localStorage.getItem('baros-card-theme-v1'),
      v1Theme: JSON.parse(localStorage.getItem('baros-state-v1')).appearance.theme,
      warnings: window.__BAROS_STATE__.warnings.map((item) => item.key)
    }));
    check('quota legacy', after.theme === 'relief' && after.v1Theme === 'classic', JSON.stringify(after));
    check('quota warning', after.warnings.includes('baros-state-v1'), after.warnings.join());
    check('quota errors', session.errors.length === 0, session.errors.join(' | '));
    results.quota =
      after.theme === 'relief' && after.v1Theme === 'classic' && after.warnings.includes('baros-state-v1') && session.errors.length === 0;
    await session.context.close();
  }

  {
    const session = await open({
      entries: {
        'baros-state-v1': JSON.stringify({
          schema: 1,
          app: 'baros',
          scenes: { order: ['code', 'render', 'chat', 'music'], names: {}, custom: {} },
          behavior: { autoSceneRules: { cursor: 'chat', nope: 'code', blender: 'missing', explorer: 'render', wecom: 1 } }
        })
      }
    });
    const state = await readState(session.page);
    check(
      'rules filtered',
      state.rules.cursor === 'chat' &&
        state.rules.explorer === 'render' &&
        state.rules.nope == null &&
        state.rules.blender == null &&
        state.rules.wecom == null,
      JSON.stringify(state.rules)
    );
    check('rules filtered errors', session.errors.length === 0, session.errors.join(' | '));
    results.rules = state.rules.cursor === 'chat' && state.rules.explorer === 'render' && Object.keys(state.rules).length === 2;
    await session.context.close();
  }
} finally {
  await browser.close();
}

const covered = ['scenes', 'layouts', 'dock', 'theme', 'glass', 'text', 'typography', 'autoScene', 'captureFps', 'toilet', 'smoke'];
console.log(JSON.stringify({ covered: covered.length, results, failures }, null, 2));
if (failures.length) process.exit(1);
