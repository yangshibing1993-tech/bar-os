import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = process.cwd();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1984, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const url = pathToFileURL(path.join(root, 'index.html')).href;
await page.goto(url);
await page.evaluate(() => localStorage.removeItem('baros-liquid-glass-settings-v2'));
await page.reload();
await page.locator('[data-design="scenes"]').click();
await page.waitForTimeout(250);
const header = await page.evaluate(() => ({
  gear: !!document.querySelector('#boardSettingsBtn')?.getBoundingClientRect().width,
  actionsVisible: ['chooseBackground', 'addWidgetBtn', 'boardEditBtn'].some(
    (id) => document.querySelector('#' + id).getClientRects().length
  ),
  overflow: document.querySelector('.scene-top').scrollWidth - document.querySelector('.scene-top').clientWidth,
  settingsHidden: document.querySelector('#boardSettings').hidden
}));
await page.locator('#boardSettingsBtn').click();
await page.locator('#stageWrap').screenshot({ path: path.join(root, 'previews', 'B-齿轮玻璃参数设置.png') });
const setRange = async (id, value) =>
  page.locator('#' + id).evaluate((el, v) => {
    el.value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
await setRange('glassDisplacement', 72);
await setRange('glassWarpOpacity', 55);
await setRange('glassBlur', 6.5);
await setRange('glassSaturation', 165);
await setRange('glassAberration', 4);
await setRange('glassElasticity', 0.35);
await setRange('glassRadius', 31);
await page.locator('#glassMode').selectOption('polar');
await page.locator('#glassOverLight').check();
await page.locator('[data-card="main"]').hover({ position: { x: 480, y: 150 } });
await page.waitForTimeout(250);
const adjusted = await page.evaluate(() => {
  const scenes = document.querySelector('#scenes');
  const card = document.querySelector('[data-card="main"]');
  const warp = card.querySelector('.glass-warp');
  const filter = card.querySelector('.glass-svg filter');
  return {
    opacity: getComputedStyle(warp).opacity,
    backdrop: getComputedStyle(warp).backdropFilter,
    radius: getComputedStyle(card).borderRadius,
    transform: getComputedStyle(warp).transform,
    cardTransform: getComputedStyle(card).transform,
    href: filter.querySelector('feImage').getAttribute('href'),
    red: filter.querySelector('[result="RED_DISPLACED"]').getAttribute('scale'),
    green: filter.querySelector('[result="GREEN_DISPLACED"]').getAttribute('scale'),
    blue: filter.querySelector('[result="BLUE_DISPLACED"]').getAttribute('scale'),
    edge: filter.querySelector('feFuncA').getAttribute('tableValues'),
    overLight: scenes.classList.contains('glass-over-light'),
    saved: JSON.parse(localStorage.getItem('baros-liquid-glass-settings-v2')),
    boardX: document.querySelector('#sceneDashboard').scrollWidth - document.querySelector('#sceneDashboard').clientWidth,
    boardY: document.querySelector('#sceneDashboard').scrollHeight - document.querySelector('#sceneDashboard').clientHeight
  };
});
await page.reload();
await page.locator('[data-design="scenes"]').click();
await page.locator('#boardSettingsBtn').click();
const persisted = await page.evaluate(() => ({
  displacement: document.querySelector('#glassDisplacement').value,
  blur: document.querySelector('#glassBlur').value,
  mode: document.querySelector('#glassMode').value,
  radius: document.querySelector('#glassRadius').value,
  overLight: document.querySelector('#glassOverLight').checked
}));
await page.locator('#glassMode').selectOption('prominent');
const prominent = await page.locator('[data-card="main"] .glass-svg filter feImage').getAttribute('href');
await page.locator('#addWidgetBtn').click();
const libraryOpened = await page.evaluate(
  () => document.querySelector('#boardSettings').hidden && document.querySelector('#boardLibrary').classList.contains('open')
);
await page.locator('#libraryClose').click();
await page.locator('#boardSettingsBtn').click();
await page.locator('#boardEditBtn').click();
const editOpened = await page.evaluate(
  () => document.querySelector('#boardSettings').hidden && document.querySelector('#scenes').classList.contains('board-editing')
);
await page.locator('#boardSettingsBtn').click();
await page.locator('#glassReset').click();
await page.waitForTimeout(300);
const reset = await page.evaluate(() => ({
  displacement: document.querySelector('#glassDisplacement').value,
  opacity: getComputedStyle(document.querySelector('[data-card="main"] .glass-warp')).opacity,
  radius: getComputedStyle(document.querySelector('[data-card="main"]')).borderRadius,
  mode: document.querySelector('#glassMode').value,
  overLight: document.querySelector('#glassOverLight').checked
}));
await page.locator('#boardSettingsClose').click();
const sceneBefore = await page.evaluate(() => activeScene);
await page.locator('.scene-brand').click();
const closedOutside = await page.locator('#boardSettings').evaluate((el) => el.hidden);
const sceneAfter = await page.evaluate(() => activeScene);

const ok =
  header.gear &&
  !header.actionsVisible &&
  header.overflow === 0 &&
  header.settingsHidden &&
  adjusted.opacity === '0.55' &&
  adjusted.backdrop.includes('blur(18.5px)') &&
  adjusted.backdrop.includes('saturate(1.65)') &&
  adjusted.radius === '31px' &&
  adjusted.transform !== 'none' &&
  adjusted.href === 'assets/liquid-polar.jpg' &&
  adjusted.red === '-36' &&
  Math.abs(Number(adjusted.green) + 43.2) < 1e-9 &&
  adjusted.blue === '-50.4' &&
  adjusted.edge === '0 0.2 1' &&
  adjusted.overLight &&
  adjusted.saved.elasticity === 0.35 &&
  adjusted.boardX === 0 &&
  adjusted.boardY === 0 &&
  persisted.displacement === '72' &&
  persisted.blur === '6.5' &&
  persisted.mode === 'polar' &&
  persisted.radius === '31' &&
  persisted.overLight &&
  prominent === 'assets/liquid-prominent.png' &&
  libraryOpened &&
  editOpened &&
  reset.displacement === '70' &&
  reset.opacity === '1' &&
  reset.radius === '22px' &&
  reset.mode === 'standard' &&
  !reset.overLight &&
  closedOutside &&
  sceneBefore === sceneAfter &&
  errors.length === 0;
console.log(
  JSON.stringify(
    { header, adjusted, persisted, prominent, libraryOpened, editOpened, reset, closedOutside, sceneBefore, sceneAfter, errors, ok },
    null,
    2
  )
);
await browser.close();
if (!ok) process.exit(1);
