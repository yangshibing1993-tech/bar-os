import fs from 'node:fs';
import path from 'node:path';
import { applyCard, measure, openApp } from './tests/harness.mjs';

const breakMode = process.argv.includes('--break');
const shots = process.argv.includes('--shots');
const started = Date.now();
const { browser, page, errors } = await openApp();
const failures = [];
let matrix = [];

const fail = (item) => failures.push(item);

try {
  if (breakMode) await page.evaluate(() => document.querySelector('#scenes').style.setProperty('--t-label', '9px'));
  matrix = await page.evaluate(() => Object.keys(CARD_META).flatMap((id) => (SIZE_SUPPORT[id] || []).map((size) => [id, size])));
  const header = ['id', 'size', 'result', 'minFont', 'overflow'].join('\t');
  console.log(header);
  for (const [id, size] of matrix) {
    await applyCard(page, id, size);
    const metrics = await measure(page, id);
    const titleFont = await page.evaluate((id) => {
      const title = document.querySelector(`#sceneDashboard > [data-card="${id}"] .widget-title`);
      return title ? parseFloat(getComputedStyle(title).fontSize) : null;
    }, id);
    const reasons = [];
    if (errors.length) reasons.push('页面脚本错误');
    if (metrics.missing) reasons.push('卡片缺失');
    const expectedTitle = ['U', 'H', 'V', 'P'].includes(size) ? 16 : 22;
    if (titleFont !== expectedTitle) reasons.push(`标题字号 ${titleFont ?? '-'} ≠ ${expectedTitle}`);
    if ((metrics.overflowX ?? 0) > 0 || (metrics.overflowY ?? 0) > 0) reasons.push(`溢出 ${metrics.overflowX}/${metrics.overflowY}`);
    const fontLow = metrics.minFont != null && metrics.minFont < 10.5;
    const nonUnit = (metrics.underList || []).filter((item) => !item.unit);
    if (fontLow || nonUnit.length) reasons.push('字号低于下限');
    const unique = [...new Set(reasons)];
    const ok = unique.length === 0;
    console.log(
      [id, size, ok ? 'PASS' : 'FAIL', metrics.minFont ?? '-', `${metrics.overflowX ?? '-'}/${metrics.overflowY ?? '-'}`].join('\t')
    );
    if (!ok) {
      fail({
        id,
        size,
        reasons: unique,
        minFont: metrics.minFont,
        overflowX: metrics.overflowX,
        overflowY: metrics.overflowY,
        underList: nonUnit.slice(0, 8),
        errors: errors.slice(0, 3)
      });
      if (shots && !metrics.missing) {
        const dir = path.join(process.cwd(), 'previews', 'core-fail');
        fs.mkdirSync(dir, { recursive: true });
        await page.locator(`#sceneDashboard > [data-card="${id}"]`).screenshot({ path: path.join(dir, `${id}-${size}.png`) });
      }
    }
  }

  await applyCard(page, 'agents', 'XL');
  const agents = await page.evaluate(() => {
    const card = document.querySelector('#sceneDashboard > [data-card="agents"]');
    const viz = card.querySelector('.agents-viz');
    return { projectBlocks: card.querySelectorAll('.agents-project').length, vizColumn: viz ? getComputedStyle(viz).gridColumnStart : '' };
  });
  if (agents.projectBlocks !== 0 || !['2', 'viz'].includes(agents.vizColumn))
    fail({ check: 'agents-xl', reasons: ['项目分布未移到右侧'], agents });

  await applyCard(page, 'main', 'L');
  const glass = await page.evaluate(() => {
    const card = document.querySelector('#sceneDashboard > [data-card="main"]');
    const warp = card?.querySelector(':scope > .glass-warp');
    return {
      warp: Boolean(warp),
      radius: card ? getComputedStyle(card).borderRadius : '',
      backdrop: warp ? getComputedStyle(warp).backdropFilter : ''
    };
  });
  const radiusOk = glass.radius.split(/\s+/).every((part) => part === '22px');
  if (!glass.warp || !radiusOk || !glass.backdrop.includes('blur(')) fail({ check: 'glass', reasons: ['玻璃层不符合约定'], glass });

  const fontButtons = await page.evaluate(() => document.querySelectorAll('button[data-font-scale]').length);
  if (fontButtons !== 0) fail({ check: 'font-scale', reasons: [`字号档位按钮 = ${fontButtons}`] });
  if (errors.length) fail({ check: 'page-errors', reasons: ['页面脚本错误'], errors });
} finally {
  await browser.close();
}

const seconds = ((Date.now() - started) / 1000).toFixed(1);
console.log(`\n矩阵 ${matrix.length} 组 · 失败 ${failures.length} 项 · ${seconds}s`);
if (failures.length) {
  console.log('失败项');
  for (const item of failures) console.log(JSON.stringify(item));
  process.exitCode = 1;
}
