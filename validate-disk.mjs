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
const page = await browser.newPage({ viewport: { width: 2560, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));

function drive(name, label, total, free, readBps, writeBps) {
  return { name, label, total, free, readBps, writeBps, ready: true };
}

const system = drive('C:', '系统', 1024000000000, 312000000000, 12500000, 4300000);
const data = drive('D:', '数据', 2000000000000, 500000000000, 1000000, 2000000);

function payload(drives, disk) {
  return { source: 'native', drives, disk: disk || { readBps: 12500000, writeBps: 4300000, queue: 0.4 } };
}

async function show(size, metrics) {
  return page.evaluate(
    async ({ size, metrics }) => {
      applyBoard('render', { items: [{ id: 'disk', x: 0, y: 0, size }] });
      if (metrics) applyNativeMetrics(metrics);
      const card = document.querySelector('#sceneDashboard > [data-card="disk"]');
      const body = card.querySelector('.disk-body');
      const style = (selector) => getComputedStyle(card.querySelector(selector)).display;
      return {
        state: body.dataset.state,
        width: Math.round(body.getBoundingClientRect().width),
        single: style('.disk-single'),
        multi: style('.disk-multi'),
        empty: card.querySelector('.disk-empty')?.textContent || '',
        name: card.querySelector('[data-disk-name]')?.textContent || '',
        percent: card.querySelector('[data-disk-percent]')?.textContent || '',
        bar: card.querySelector('[data-disk-bar] i')?.style.width || '',
        read: card.querySelector('[data-disk-read]')?.textContent || '',
        write: card.querySelector('[data-disk-write]')?.textContent || '',
        free: card.querySelector('[data-disk-free]')?.textContent || '',
        total: card.querySelector('[data-disk-total]')?.textContent || '',
        rows: [...card.querySelectorAll('.disk-row')].map((row) => row.textContent),
        more: card.querySelector('[data-disk-more]')?.textContent || '',
        moreHidden: card.querySelector('[data-disk-more]')?.hidden,
        queue: card.querySelector('[data-disk-queue]')?.textContent || '',
        queueHidden: card.querySelector('[data-disk-queue]')?.hidden,
        overflowX: card.scrollWidth - card.clientWidth,
        overflowY: card.scrollHeight - card.clientHeight
      };
    },
    { size, metrics }
  );
}

try {
  await page.goto(url);
  await page.evaluate(() => setDesign('scenes'));
  const wide = await show('S', payload([system, data]));
  check(
    'S fields',
    wide.single !== 'none' &&
      wide.multi === 'none' &&
      wide.name.includes('C:') &&
      wide.name.includes('系统') &&
      wide.percent === '70%' &&
      wide.bar === '70%' &&
      wide.read === '读 12.5 MB/s' &&
      wide.write === '写 4.3 MB/s' &&
      wide.free === '312 GB 可用',
    JSON.stringify(wide)
  );
  check('S fit', wide.overflowX <= 0 && wide.overflowY <= 0, JSON.stringify(wide));

  const many = [
    system,
    data,
    drive('E:', '工作', 1e12, 4e11, 1, 1),
    drive('F:', '备份', 1e12, 4e11, 1, 1),
    drive('G:', '归档', 1e12, 4e11, 1, 1)
  ];
  const multi = await show('M', payload(many));
  check(
    'M drives',
    multi.multi !== 'none' &&
      multi.single === 'none' &&
      multi.total === '读 12.5 MB/s · 写 4.3 MB/s' &&
      multi.rows.length === 4 &&
      multi.rows[0].includes('C:') &&
      multi.rows[0].includes('312 / 1024 GB') &&
      multi.rows[1].includes('D:') &&
      multi.more === '+1' &&
      !multi.moreHidden &&
      multi.queue === '队列 0.4' &&
      !multi.queueHidden,
    JSON.stringify(multi)
  );
  check('M fit', multi.overflowX <= 0 && multi.overflowY <= 0, JSON.stringify(multi));

  const missing = await show('S', payload([{ ...system, readBps: null }], { readBps: null, writeBps: 4300000 }));
  check('null rate', missing.read === '读 —' && !missing.read.includes('0'), missing.read);

  const empty = await show('M', payload([]));
  check(
    'empty',
    empty.state === 'empty' && empty.empty === '未检测到磁盘' && empty.single === 'none' && empty.multi === 'none',
    JSON.stringify(empty)
  );

  const sizes = [];
  for (const size of ['S', 'M']) {
    const view = await show(size, payload([system, data]));
    sizes.push({ size, overflowX: view.overflowX, overflowY: view.overflowY, single: view.single, multi: view.multi, width: view.width });
  }
  check(
    'sizes',
    sizes[0].overflowX <= 0 &&
      sizes[0].overflowY <= 0 &&
      sizes[1].overflowX <= 0 &&
      sizes[1].overflowY <= 0 &&
      sizes[0].single !== 'none' &&
      sizes[0].multi === 'none' &&
      sizes[1].single === 'none' &&
      sizes[1].multi !== 'none',
    JSON.stringify(sizes)
  );
  check('errors', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
}

console.log(JSON.stringify({ failures, errors }, null, 2));
if (failures.length || errors.length) process.exit(1);
