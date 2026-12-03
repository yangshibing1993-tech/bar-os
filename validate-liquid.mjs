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
const main = page.locator('[data-card="main"]');
await main.hover({ position: { x: 220, y: 90 } });
await page.waitForTimeout(250);
await page.locator('#stageWrap').screenshot({ path: path.join(root, 'previews', 'B-液态玻璃默认看板.png') });
const base = await page.evaluate(() => {
  const card = document.querySelector('[data-card="main"]');
  const warp = card.querySelector('.glass-warp');
  const border = card.querySelector('.glass-border--screen');
  const music = document.querySelector('[data-card="music"]');
  return {
    radius: getComputedStyle(card).borderRadius,
    background: getComputedStyle(card).backgroundColor,
    layers: card.querySelectorAll('.glass-warp,.glass-border,.glass-sheen,.glass-active-sheen,.glass-overlight-dark,.glass-overlight-mix')
      .length,
    warpFilter: getComputedStyle(warp).filter,
    backdrop: getComputedStyle(warp).backdropFilter,
    borderMask: getComputedStyle(border).webkitMaskComposite,
    transform: warp.style.transform,
    cardTransform: card.style.transform,
    borderBackground: border.style.background,
    titleZ: getComputedStyle(card.querySelector('.widget-head')).zIndex,
    musicBackground: getComputedStyle(music).backgroundColor,
    musicBackgroundImage: getComputedStyle(music).backgroundImage,
    boardOverflowX: document.querySelector('#sceneDashboard').scrollWidth - document.querySelector('#sceneDashboard').clientWidth,
    boardOverflowY: document.querySelector('#sceneDashboard').scrollHeight - document.querySelector('#sceneDashboard').clientHeight
  };
});
await page.locator('#boardSettingsBtn').click();
await page.locator('#boardEditBtn').click();
await page.locator('#stageWrap').screenshot({ path: path.join(root, 'previews', 'B-液态玻璃编辑布局.png') });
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
  return {
    agentsLayers: agents.querySelectorAll(
      '.glass-warp,.glass-border,.glass-sheen,.glass-active-sheen,.glass-overlight-dark,.glass-overlight-mix'
    ).length,
    hardwareLayers: hardware.querySelectorAll(
      '.glass-warp,.glass-border,.glass-sheen,.glass-active-sheen,.glass-overlight-dark,.glass-overlight-mix'
    ).length,
    panelRadius: getComputedStyle(agents.querySelector('.aggregate-panel')).borderRadius,
    panelBackground: getComputedStyle(agents.querySelector('.aggregate-panel')).backgroundColor,
    agentsIndex: getComputedStyle(agents.querySelector('.widget-title'), '::before').content,
    hardwareIndex: getComputedStyle(hardware.querySelector('.widget-title'), '::before').content
  };
});
await page.locator('#stageWrap').screenshot({ path: path.join(root, 'previews', 'B-液态玻璃集合卡片.png') });
const ok =
  base.radius === '22px' &&
  base.layers === 7 &&
  base.warpFilter.includes('baros-glass-') &&
  base.backdrop.includes('blur(6px)') &&
  base.transform.includes('scale') &&
  base.borderBackground.includes('linear-gradient') &&
  base.titleZ === '2' &&
  base.musicBackgroundImage.includes('linear-gradient') &&
  base.boardOverflowX === 0 &&
  base.boardOverflowY === 0 &&
  aggregate.agentsLayers === 7 &&
  aggregate.hardwareLayers === 7 &&
  aggregate.panelRadius === '0px' &&
  aggregate.agentsIndex === '"11"' &&
  aggregate.hardwareIndex === '"07"' &&
  errors.length === 0;
console.log(JSON.stringify({ base, aggregate, errors, ok }, null, 2));
await browser.close();
if (!ok) process.exit(1);
