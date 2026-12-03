import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = process.cwd();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1984, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
await page.locator('[data-design="scenes"]').click();

const result = await page.evaluate(() => {
  const expected = {
    main: '当前任务',
    gpu: '显卡',
    cpu: '处理器',
    music: 'QQ 音乐',
    process: '应用负载',
    memory: '内存',
    hardware: '性能',
    network: '网络',
    events: '活动记录',
    apps: '常用应用',
    agents: '智能体',
    kimi: 'Kimi 智能体',
    cursor: 'Cursor 智能体',
    dsh: 'DSH 智能体',
    browser: '快捷浏览器',
    aquarium: '像素水族箱',
    whack: '打地鼠',
    weather: '天气',
    offwork: '下班倒计时',
    water: '喝水提醒',
    tetris: '像素俄罗斯方块',
    snake: '像素贪吃蛇',
    toilet: '带薪拉屎',
    smoke: '带薪抽烟'
  };
  const variants = [];
  const banned = [
    'HARD TELEMETRY',
    'PAID BREAK',
    'TOP MEMORY',
    'TOP NETWORK',
    '3 FISH · CHILL',
    '30 SEC ARCADE',
    'PROJECTS LIVE · USAGE DEMO'
  ];
  for (const [id, title] of Object.entries(expected)) {
    for (const size of SIZE_SUPPORT[id]) {
      applyBoard(activeScene, { items: [{ id, x: 0, y: 0, size }] });
      const card = document.querySelector(`[data-card="${id}"]`);
      const head = card.querySelector('.widget-head');
      const actualTitle = card.querySelector('.widget-title').textContent.trim();
      const tag = card.querySelector('.widget-tag')?.textContent.trim() || '';
      variants.push({
        id,
        size,
        title: actualTitle,
        tag,
        titleOk: actualTitle === title && /[\u4e00-\u9fff]/.test(actualTitle),
        metaOk: CARD_META[id][0] === title,
        headOverflow: head.scrollWidth - head.clientWidth,
        cardOverflowX: card.scrollWidth - card.clientWidth,
        cardOverflowY: card.scrollHeight - card.clientHeight,
        banned: banned.filter((text) => card.textContent.includes(text))
      });
    }
  }
  const sceneLabels = Object.entries(sceneData).map(([id, data]) => ({
    id,
    label: data.label,
    ok: /[\u4e00-\u9fff]/.test(data.label) && !/CURSOR|BLENDER|WECOM|QQ MUSIC/.test(data.label)
  }));
  applyBoard(activeScene, {
    items: [
      { id: 'agents', x: 0, y: 0, size: 'XL' },
      { id: 'hardware', x: 3, y: 0, size: 'X' },
      { id: 'kimi', x: 5, y: 0, size: 'M' },
      { id: 'cursor', x: 5, y: 2, size: 'M' }
    ]
  });
  return { variants, sceneLabels, libraryTitles: Object.fromEntries(Object.entries(CARD_META).map(([id, meta]) => [id, meta[0]])) };
});
await page.locator('#stageWrap').screenshot({ path: path.join(root, 'previews', 'B-中文标题与副标题.png') });
const badVariants = result.variants.filter(
  (item) => !item.titleOk || !item.metaOk || item.headOverflow > 1 || item.cardOverflowX > 1 || item.cardOverflowY > 1 || item.banned.length
);
const badScenes = result.sceneLabels.filter((item) => !item.ok);
const expectedCardCount = await page.evaluate(() => Object.keys(CARD_META).length);
const ok =
  Object.keys(result.libraryTitles).length === expectedCardCount &&
  badVariants.length === 0 &&
  badScenes.length === 0 &&
  errors.length === 0;
console.log(
  JSON.stringify(
    {
      cardCount: Object.keys(result.libraryTitles).length,
      variantCount: result.variants.length,
      badVariants,
      badScenes,
      samples: result.variants.filter((item) => ['agents', 'hardware', 'kimi', 'cursor', 'dsh'].includes(item.id)),
      errors,
      ok
    },
    null,
    2
  )
);
await browser.close();
if (!ok) process.exit(1);
