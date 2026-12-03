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
await page.waitForTimeout(1900);
await page.locator('#stageWrap').screenshot({ path: path.join(root, 'previews', 'B-Swiss默认看板.png') });
const base = await page.evaluate(() => {
  const scene = document.querySelector('#scenes');
  const main = document.querySelector('[data-card="main"]');
  const title = main.querySelector('.widget-title');
  const music = document.querySelector('[data-card="music"]');
  return {
    accent: getComputedStyle(scene).getPropertyValue('--orange').trim(),
    radius: getComputedStyle(main).borderRadius,
    border: getComputedStyle(main).borderTopColor,
    index: getComputedStyle(title, '::before').content,
    titleFont: getComputedStyle(title).fontFamily,
    musicBackground: getComputedStyle(music).backgroundColor,
    musicBackgroundImage: getComputedStyle(music).backgroundImage,
    boardOverflowX: document.querySelector('#sceneDashboard').scrollWidth - document.querySelector('#sceneDashboard').clientWidth,
    boardOverflowY: document.querySelector('#sceneDashboard').scrollHeight - document.querySelector('#sceneDashboard').clientHeight
  };
});
await page.locator('#boardSettingsBtn').click();
await page.locator('#boardEditBtn').click();
await page.locator('#stageWrap').screenshot({ path: path.join(root, 'previews', 'B-Swiss编辑布局.png') });
await page.locator('#boardSettingsBtn').click();
await page.locator('#boardEditBtn').click();
const aggregate = await page.evaluate(() => {
  applyBoard(activeScene, {
    items: [
      { id: 'agents', x: 0, y: 0, size: 'XL' },
      { id: 'hardware', x: 3, y: 0, size: 'XL' }
    ]
  });
  const agents = document.querySelector('[data-card="agents"]');
  const hardware = document.querySelector('[data-card="hardware"]');
  const panel = agents.querySelector('.aggregate-panel');
  return {
    agentsIndex: getComputedStyle(agents.querySelector('.widget-title'), '::before').content,
    hardwareIndex: getComputedStyle(hardware.querySelector('.widget-title'), '::before').content,
    panelRadius: getComputedStyle(panel).borderRadius,
    panelRule: getComputedStyle(panel).borderBottomWidth,
    panelBackground: getComputedStyle(panel).backgroundColor,
    numericFont: getComputedStyle(hardware.querySelector('.hw2-value')).fontFamily
  };
});
const ok =
  base.accent === '#ff670d' &&
  base.radius === '22px' &&
  base.border === 'rgb(36, 35, 39)' &&
  base.index === '"01"' &&
  /Microsoft YaHei|PingFang SC/.test(base.titleFont) &&
  base.musicBackgroundImage.includes('linear-gradient') &&
  base.boardOverflowX === 0 &&
  base.boardOverflowY === 0 &&
  aggregate.agentsIndex === '"11"' &&
  aggregate.hardwareIndex === '"07"' &&
  aggregate.panelRadius === '0px' &&
  aggregate.panelRule === '1px' &&
  aggregate.panelBackground === 'rgba(255, 103, 13, 0.1)' &&
  /Arial|Helvetica Neue/.test(aggregate.numericFont) &&
  errors.length === 0;
console.log(JSON.stringify({ base, aggregate, errors, ok }, null, 2));
await browser.close();
if (!ok) process.exit(1);
