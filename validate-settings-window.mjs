import { chromium } from 'playwright-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const failures = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' · ' + detail : ''}`);
  if (!ok) failures.push(name);
};

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 2560, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(pathToFileURL(path.join(process.cwd(), 'index.html')).href);
await page.waitForTimeout(900);
await page.locator('.design-tab').nth(1).click();
await page.waitForTimeout(700);
await page.locator('#boardSettingsBtn').click();
await page.waitForTimeout(400);

const state = () =>
  page.evaluate(() => {
    const panel = document.querySelector('#boardSettings');
    const grid = panel.querySelector('.settings-grid');
    const visible = (tab) =>
      [...panel.querySelectorAll(`[data-panel="${tab}"]`)].filter((el) => getComputedStyle(el).display !== 'none').length;
    return {
      hidden: panel.hidden,
      tab: panel.dataset.tab,
      cols: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
      scrollH: grid.scrollHeight,
      clientH: grid.clientHeight,
      appearance: visible('appearance'),
      layout: visible('layout'),
      auto: visible('auto'),
      fontSize: getComputedStyle(panel.querySelector('h3')).fontSize
    };
  });

let s = await state();
check('settings opens', s.hidden === false);
check('default tab appearance', s.tab === 'appearance', s.tab);
check('appearance panels = 4', s.appearance === 4, String(s.appearance));
check('layout hidden on appearance', s.layout === 0);
check('auto hidden on appearance', s.auto === 0);
check('default two columns', s.cols === 2, String(s.cols));
check('default no vertical scroll', s.scrollH <= s.clientH + 1, `${s.scrollH}/${s.clientH}`);

await page.locator('.settings-tabs button[data-settings-tab="layout"]').click();
await page.waitForTimeout(250);
s = await state();
check('layout tab active', s.tab === 'layout', s.tab);
check('layout shows actions + 2 groups', s.layout === 2, String(s.layout));
check('appearance hidden on layout', s.appearance === 0);

await page.locator('.settings-tabs button[data-settings-tab="auto"]').click();
await page.waitForTimeout(250);
s = await state();
check('auto tab active', s.tab === 'auto', s.tab);
check('auto shows rules', s.auto === 1, String(s.auto));

await page.locator('.settings-tabs button[data-settings-tab="appearance"]').click();
await page.evaluate(() => Object.assign(document.querySelector('#boardSettings').style, { width: '600px', height: '480px' }));
await page.waitForTimeout(350);
s = await state();
check('narrow one column', s.cols === 1, String(s.cols));
check('narrow font >= 12px', parseFloat(s.fontSize) >= 12, s.fontSize);

await page.evaluate(() => Object.assign(document.querySelector('#boardSettings').style, { width: '1000px', height: '662px' }));
await page.waitForTimeout(350);
s = await state();
check('wide two columns', s.cols === 2, String(s.cols));
check('wide font <= 16px', parseFloat(s.fontSize) <= 16, s.fontSize);
check('no page errors', errors.length === 0, errors.join('; '));

await browser.close();
console.log(failures.length ? `FAILED ${failures.length}: ${failures.join(', ')}` : 'ALL PASS');
process.exit(failures.length ? 1 : 0);
