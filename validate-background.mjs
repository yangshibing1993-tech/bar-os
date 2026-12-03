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
await page.evaluate(() => localStorage.removeItem('baros-custom-background-v1'));
await page.reload();
await page.locator('[data-design="scenes"]').click();
await page.waitForTimeout(300);

const initial = await page.evaluate(() => ({
  orange: getComputedStyle(document.querySelector('#scenes')).getPropertyValue('--orange').trim(),
  opacity: getComputedStyle(document.querySelector('[data-card="main"] .glass-warp')).opacity,
  secondary: getComputedStyle(document.querySelector('[data-card="main"] .widget-tag')).color,
  custom: document.querySelector('#scenes').classList.contains('has-custom-background'),
  resetHidden: document.querySelector('#resetBackground').hidden
}));

await page.locator('#backgroundInput').setInputFiles(path.join(root, 'assets', 'liquid-displacement.jpg'));
await page.waitForFunction(() => document.querySelector('#scenes').classList.contains('has-custom-background'));
await page.waitForTimeout(300);
const uploaded = await page.evaluate(() => ({
  custom: document.querySelector('#scenes').classList.contains('has-custom-background'),
  resetHidden: document.querySelector('#resetBackground').hidden,
  button: document.querySelector('#chooseBackground').textContent,
  stored: (localStorage.getItem('baros-custom-background-v1') || '').startsWith('data:image/jpeg;base64,'),
  background: getComputedStyle(document.querySelector('.scene-body'), '::before').backgroundImage.startsWith(
    'url("data:image/jpeg;base64,'
  ),
  overflowX: document.querySelector('.scene-top').scrollWidth - document.querySelector('.scene-top').clientWidth
}));
await page.locator('#stageWrap').screenshot({ path: path.join(root, 'previews', 'B-液态玻璃自定义背景.png') });

await page.reload();
await page.locator('[data-design="scenes"]').click();
const persisted = await page.evaluate(() => ({
  custom: document.querySelector('#scenes').classList.contains('has-custom-background'),
  resetHidden: document.querySelector('#resetBackground').hidden
}));
await page.locator('#boardSettingsBtn').click();
await page.locator('#resetBackground').click();
const restored = await page.evaluate(() => ({
  custom: document.querySelector('#scenes').classList.contains('has-custom-background'),
  resetHidden: document.querySelector('#resetBackground').hidden,
  stored: localStorage.getItem('baros-custom-background-v1'),
  background: getComputedStyle(document.querySelector('.scene-body'), '::before').backgroundImage.includes('radial-gradient')
}));
await page.reload();
const resetPersisted = await page.evaluate(() => !document.querySelector('#scenes').classList.contains('has-custom-background'));

const ok =
  initial.orange === '#ff670d' &&
  initial.opacity === '1' &&
  initial.secondary === 'rgb(51, 51, 51)' &&
  !initial.custom &&
  initial.resetHidden &&
  uploaded.custom &&
  !uploaded.resetHidden &&
  uploaded.button === '换背景' &&
  uploaded.stored &&
  uploaded.background &&
  uploaded.overflowX === 0 &&
  persisted.custom &&
  !persisted.resetHidden &&
  !restored.custom &&
  restored.resetHidden &&
  restored.stored === null &&
  restored.background &&
  resetPersisted &&
  errors.length === 0;
console.log(JSON.stringify({ initial, uploaded, persisted, restored, resetPersisted, errors, ok }, null, 2));
await browser.close();
if (!ok) process.exit(1);
