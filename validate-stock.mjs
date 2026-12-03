import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = process.cwd();
const url = pathToFileURL(path.join(root, 'index.html')).href;
const failures = [];
const check = (name, ok, detail = '') => {
  if (!ok) failures.push(`${name}${detail ? ' — ' + detail : ''}`);
};
const symbols = ['sh600519', 'sz300750', 'sz002594', 'sh601318'];
const names = ['贵州茅台', '宁德时代', '比亚迪', '中国平安'];

function item(index, change, pct, time = '14:52:11', price = 1682.4) {
  return {
    symbol: symbols[index],
    name: names[index],
    price,
    prevClose: 1647.2,
    open: 1650,
    high: 1690,
    low: 1648.1,
    change,
    changePct: pct,
    volume: 34200,
    amount: 5730000000,
    turnover: 0.27,
    pe: 28.4,
    time,
    halted: false
  };
}

function quote(items, extra = {}) {
  return { requestId: 'q', stale: false, items, ...extra };
}

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true
});
const page = await browser.newPage({ viewport: { width: 2560, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));

async function show(size) {
  await page.evaluate((size) => applyBoard('render', { items: [{ id: 'stock', x: 0, y: 0, size }] }), size);
}

async function read() {
  return page.evaluate(() => {
    const card = document.querySelector('#sceneDashboard > [data-card="stock"]');
    const visible = (selector) => [...card.querySelectorAll(selector)].find((el) => getComputedStyle(el).display !== 'none');
    const change = visible('[data-stock-change]');
    const layouts = ['h', 'm', 'w', 'l'].map((name) => ({ name, display: getComputedStyle(card.querySelector(`.stock-${name}`)).display }));
    return {
      status: card.querySelector('[data-stock-status]').textContent,
      name: visible('[data-stock-name]')?.textContent || '',
      price: visible('[data-stock-price]')?.textContent || '',
      change: change?.textContent || '',
      color: change ? getComputedStyle(change).color : '',
      count: card.querySelector('[data-stock-count]').textContent,
      rows: [...card.querySelectorAll('.stock-w .stock-row')].map((row) => row.dataset.stockSymbol),
      selected: [...card.querySelectorAll('.stock-w .stock-row.is-selected')].map((row) => row.dataset.stockSymbol),
      note: [...card.querySelectorAll('[data-stock-note]')].map((node) => (node.hidden ? '' : node.textContent)).find(Boolean) || '',
      gap: card.querySelector('[data-stock-chart]')?.dataset.gap || '',
      line: card.querySelector('[data-stock-line]')?.getAttribute('d') || '',
      layouts,
      width: Math.round(card.getBoundingClientRect().width),
      height: Math.round(card.getBoundingClientRect().height),
      overflowX: card.scrollWidth - card.clientWidth,
      overflowY: card.scrollHeight - card.clientHeight,
      points: window.__BAROS_STOCK__.points(),
      requests: window.__BAROS_STOCK__.requests.slice(),
      selectedSymbol: window.__BAROS_STOCK__.selected
    };
  });
}

try {
  await page.goto(url);
  await page.evaluate(() => setDesign('scenes'));
  const up = [item(0, 35.2, 2.14), item(1, -1.1, -0.48), item(2, 0.2, 0.1), item(3, 1, 0.2)];
  await show('H');
  await page.evaluate((payload) => applyNativeStock(payload), quote(up));
  let view = await read();
  check(
    'H fields',
    view.name.includes('贵州茅台') && view.price.includes('1,682.40') && view.change.includes('▲') && view.change.includes('+2.14%'),
    JSON.stringify(view)
  );
  check(
    'H fit',
    view.overflowX <= 0 && view.overflowY <= 0 && view.layouts.find((item) => item.name === 'h').display !== 'none',
    JSON.stringify(view)
  );
  check('up color', view.color === 'rgb(214, 69, 69)', view.color);

  await page.evaluate((payload) => applyNativeStock(payload), quote([item(0, -8, -0.48, '14:52:11', 1639.2), up[1], up[2], up[3]]));
  view = await read();
  check(
    'down color',
    view.color === 'rgb(31, 138, 76)' && view.change.includes('▼') && view.change.includes('-0.48%'),
    JSON.stringify(view)
  );
  await page.evaluate((payload) => applyNativeStock(payload), quote(up));

  const fits = [];
  for (const size of ['H', 'M', 'W', 'L']) {
    await show(size);
    await page.evaluate((payload) => applyNativeStock(payload), quote(up));
    const next = await read();
    fits.push({
      size,
      overflowX: next.overflowX,
      overflowY: next.overflowY,
      width: next.width,
      height: next.height,
      layouts: next.layouts
    });
  }
  check(
    'sizes',
    fits.every((item) => item.overflowX <= 0 && item.overflowY <= 0),
    JSON.stringify(fits)
  );

  await show('W');
  await page.evaluate((payload) => applyNativeStock(payload), quote(up));
  const before = (await read()).rows.join();
  check('five slots', before === 'sh600519,sz300750,sz002594,sh601318,hk00700', before);
  const rowCount = await page.locator('.stock-w .stock-row').count();
  if (rowCount < 2) check('row present', false, String(rowCount) + ' ' + before);
  else await page.locator('.stock-w .stock-row').nth(1).click();
  view = await read();
  check(
    'row click',
    view.selectedSymbol === 'sz300750' && view.selected.join() === 'sz300750' && view.rows.join() === before,
    JSON.stringify(view)
  );

  await show('H');
  await page.locator('#sceneDashboard > [data-card="stock"]').focus();
  const box = await page.locator('.stock-h .stock-price').boundingBox();
  await page.mouse.move(box.x + 10, box.y + 8);
  await page.mouse.down();
  await page.mouse.move(box.x - 40, box.y + 8);
  await page.mouse.up();
  view = await read();
  check('swipe', view.count === '3/5' && view.selectedSymbol === 'sz002594', JSON.stringify(view));
  await page.locator('[data-stock-back]').click();
  view = await read();
  check('arrow', view.count === '2/5' && view.selectedSymbol === 'sz300750', view.count);
  await page.locator('#sceneDashboard > [data-card="stock"]').focus();
  await page.keyboard.press('ArrowLeft');
  view = await read();
  check('keyboard', view.count === '1/5' && view.selectedSymbol === 'sh600519', view.count);

  await page.evaluate(() => window.__BAROS_STOCK__.editing(true));
  await page.locator('#sceneDashboard [data-stock-forward]').click();
  view = await read();
  check('editing', view.selectedSymbol === 'sh600519', view.selectedSymbol);
  await page.evaluate(() => window.__BAROS_STOCK__.editing(false));

  await page.locator('[data-stock-forward]').click();
  await page.evaluate(() => flushStateWrite());
  await page.reload();
  await page.evaluate(() => setDesign('scenes'));
  await show('H');
  view = await read();
  check('persist', view.selectedSymbol === 'sz300750', view.selectedSymbol);

  await page.evaluate((payload) => applyNativeStock(payload), quote(up, { stale: true }));
  view = await read();
  check('stale', view.status.startsWith('STALE'), view.status);
  const kept = view.price;
  await page.evaluate(() => applyNativeStock({ requestId: 'e', error: 'down' }));
  view = await read();
  check('error', view.status === 'ERROR' && view.price === kept && view.price !== '—', JSON.stringify(view));

  const points = [];
  for (let minute = 0; minute <= 120; minute++) {
    const total = 9 * 60 + 30 + minute;
    points.push({
      t: `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`,
      p: 1650 + minute / 100,
      v: 10
    });
  }
  for (let minute = 0; minute <= 120; minute++) {
    const total = 13 * 60 + minute;
    points.push({
      t: `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`,
      p: 1700 + minute / 100,
      v: 10
    });
  }
  await page.evaluate(() => window.__BAROS_STOCK__.editing(false));
  while ((await read()).selectedSymbol !== 'sh600519') await page.locator('[data-stock-back]').click();
  await page.evaluate((payload) => applyNativeStock(payload), {
    requestId: 'm',
    symbol: 'sh600519',
    prevClose: 1647.2,
    source: 'tencent',
    points
  });
  view = await read();
  check(
    'minute',
    points.length >= 240 && Number(view.gap) > 0.5 && Number(view.gap) < 1.5 && view.line.includes('M'),
    JSON.stringify({ gap: view.gap, count: points.length, line: view.line.slice(0, 80) })
  );

  await page.evaluate(
    (payloads) => payloads.forEach((payload) => applyNativeStock(payload)),
    [1, 2, 3].map((price) => quote([item(0, price, 0.1, `14:52:${String(price).padStart(2, '0')}`, 1600 + price), up[1], up[2], up[3]]))
  );
  view = await read();
  const same = view.points.filter((point) => point.t === '14:52');
  check('dedupe', same.length === 1 && same[0].p === 1603, JSON.stringify(same));

  await page.evaluate(() => applyNativeStock({ requestId: 'bad', symbol: 'sh600519', error: 'minute' }));
  view = await read();
  check('sampled', view.note === 'SAMPLED' && view.points.length < 10, JSON.stringify({ note: view.note, points: view.points.length }));

  await page.evaluate((payload) => applyNativeStock(payload), quote([item(0, 1, 0.1, '14:59:00', 1610), up[1], up[2], up[3]]));
  await page.evaluate((payload) => applyNativeStock(payload), quote([item(0, 1, 0.1, '15:01:00', 1590), up[1], up[2], up[3]]));
  view = await read();
  check(
    'freeze',
    view.points.some((point) => point.t === '14:59' && point.p === 1610) && !view.points.some((point) => point.t === '15:01'),
    JSON.stringify(view.points)
  );

  const requestsBefore = view.requests.length;
  await show('W');
  await page.locator('.stock-w .stock-row').nth(1).click();
  view = await read();
  check(
    'switch minute',
    view.selectedSymbol === 'sz300750' &&
      view.requests.length > requestsBefore &&
      view.requests.at(-1) === 'sz300750' &&
      view.note === '今日暂无分时',
    JSON.stringify(view)
  );

  await page.evaluate((payload) => applyNativeStock(payload), quote(up));
  const mutations = await page.evaluate(
    (payload) => {
      const card = document.querySelector('#sceneDashboard > [data-card="stock"]');
      let nodes = 0;
      const observer = new MutationObserver((records) => {
        records.forEach((record) => {
          if (record.type === 'childList') nodes += record.addedNodes.length + record.removedNodes.length;
        });
      });
      observer.observe(card, { childList: true, subtree: true });
      applyNativeStock(payload);
      observer.disconnect();
      return nodes;
    },
    quote([item(0, 36, 2.2, '14:53:00', 1688), up[1], up[2], up[3]])
  );
  check('tick nodes', mutations <= 2, String(mutations));
  check('errors', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
}

console.log(JSON.stringify({ failures, errors }, null, 2));
if (failures.length || errors.length) process.exit(1);
