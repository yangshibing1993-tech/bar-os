import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1984, height: 1000 }, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => errors.push(error.message));
  const url = pathToFileURL(path.join(root, 'index.html')).href;
  await page.goto(url);
  await page.evaluate(() => {
    localStorage.removeItem('baros-liquid-glass-settings-v2');
    localStorage.removeItem('baros-text-colors-v1');
  });
  await page.reload();
  await page.locator('[data-design="scenes"]').click();
  await page.locator('#boardSettingsBtn').click();
  const snapshot = () =>
    page.evaluate(() => {
      const card = document.querySelector('[data-card="main"]');
      const warp = card.querySelector('.glass-warp');
      const filter = card.querySelector('.glass-svg filter');
      return {
        filter: filter.outerHTML,
        warpStyle: warp.getAttribute('style'),
        warpOpacity: getComputedStyle(warp).opacity,
        backdrop: getComputedStyle(warp).backdropFilter,
        borderScreen: card.querySelector('.glass-border--screen').getAttribute('style'),
        borderOverlay: card.querySelector('.glass-border--overlay').getAttribute('style'),
        sheen: getComputedStyle(card.querySelector('.glass-sheen')).cssText,
        tint: document.querySelector('#scenes').dataset.glassTint,
        tintColor: getComputedStyle(card.querySelector('.glass-tint')).backgroundColor,
        transparent: document.querySelector('#glassTransparent').checked
      };
    });
  const clear = await snapshot();
  await page.locator('button[data-glass-tint="smoke"]').click();
  await page.waitForTimeout(250);
  const smoke = await snapshot();
  await page.locator('button[data-glass-tint="warm"]').click();
  await page.waitForTimeout(250);
  const warm = await snapshot();
  const opticsUnchanged = [smoke, warm].every((value) =>
    ['filter', 'warpStyle', 'warpOpacity', 'backdrop', 'borderScreen', 'borderOverlay', 'sheen', 'transparent'].every(
      (key) => value[key] === clear[key]
    )
  );
  await page.locator('[data-text-preset="midnight"]').click();
  const settings = await page.evaluate(() => {
    const panel = document.querySelector('#boardSettings');
    const midnight = panel.querySelector('[data-text-preset="midnight"]');
    return {
      background: getComputedStyle(panel).backgroundColor,
      heading: getComputedStyle(panel.querySelector('h2')).color,
      note: getComputedStyle(panel.querySelector('.scene-settings-note')).color,
      selectBackground: getComputedStyle(panel.querySelector('#glassMode')).backgroundColor,
      selectColor: getComputedStyle(panel.querySelector('#glassMode')).color,
      midnightBackground: getComputedStyle(midnight).backgroundColor,
      midnightColor: getComputedStyle(midnight).color
    };
  });
  await page.reload();
  await page.locator('[data-design="scenes"]').click();
  const persisted = await page.evaluate(() => ({
    tint: document.querySelector('#scenes').dataset.glassTint,
    active: document.querySelector('button[data-glass-tint="warm"]').getAttribute('aria-pressed'),
    saved: JSON.parse(localStorage.getItem('baros-liquid-glass-settings-v2')).tint
  }));
  await page.locator('#boardSettingsBtn').click();
  if (await page.locator('#glassTransparent').isChecked()) await page.locator('#glassTransparent').uncheck();
  await page.locator('#glassTransparent').check();
  const transparent = await page.evaluate(() => ({
    tint: document.querySelector('#scenes').dataset.glassTint,
    transparent: document.querySelector('#scenes').classList.contains('glass-transparent'),
    saved: JSON.parse(localStorage.getItem('baros-liquid-glass-settings-v2')).transparent
  }));
  await page.locator('#glassReset').click();
  await page.waitForTimeout(250);
  const reset = await page.evaluate(() => ({
    tint: document.querySelector('#scenes').dataset.glassTint,
    transparent: document.querySelector('#glassTransparent').checked,
    tintColor: getComputedStyle(document.querySelector('[data-card="main"] .glass-tint')).backgroundColor
  }));
  await page.locator('#cardTheme').selectOption('classic');
  const flat = await page.evaluate(() => ({
    tintDisplay: getComputedStyle(document.querySelector('[data-card="main"] .glass-tint')).display,
    warpDisplay: getComputedStyle(document.querySelector('[data-card="main"] .glass-warp')).display,
    transparent: document.querySelector('#scenes').classList.contains('glass-transparent')
  }));

  const native = await browser.newPage({ viewport: { width: 1280, height: 367 } });
  native.on('pageerror', (error) => errors.push(error.message));
  await native.addInitScript(() => {
    window.__nativeListeners = [];
    window.chrome = {
      webview: {
        postMessage: () => {},
        addEventListener: (type, listener) => {
          if (type === 'message') window.__nativeListeners.push(listener);
        }
      }
    };
  });
  await native.goto(url + '?shell=1');
  await native.waitForTimeout(300);
  const messages = await native.evaluate(() => {
    const toast = document.querySelector('#toast');
    toast.classList.remove('show');
    toast.textContent = 'UNCHANGED';
    window.__nativeListeners.forEach((listener) => listener({ data: 'capture-status:动态桌面捕获 · 投递 60.0 FPS' }));
    const capture = {
      status: document.querySelector('#nativeStatus').textContent,
      toast: toast.textContent,
      shown: toast.classList.contains('show')
    };
    window.__nativeListeners.forEach((listener) => listener({ data: 'status:QQ 音乐已播放' }));
    const action = {
      status: document.querySelector('#nativeStatus').textContent,
      toast: toast.textContent,
      shown: toast.classList.contains('show')
    };
    return { capture, action };
  });
  const mainWindow = await readFile(path.join(root, 'native', 'src', 'MainWindow.cs'), 'utf8');
  const nativeChannel = mainWindow.includes('_capture.StatusChanged += status => Send("capture-status:" + status);');
  const result = { clear, smoke, warm, opticsUnchanged, settings, persisted, transparent, reset, flat, messages, nativeChannel, errors };
  const ok =
    clear.tint === 'clear' &&
    clear.tintColor === 'rgba(0, 0, 0, 0)' &&
    smoke.tint === 'smoke' &&
    smoke.tintColor === 'rgba(30, 32, 36, 0.42)' &&
    warm.tint === 'warm' &&
    warm.tintColor === 'rgba(255, 247, 232, 0.36)' &&
    opticsUnchanged &&
    settings.background === 'rgb(255, 255, 255)' &&
    settings.heading === 'rgb(26, 25, 27)' &&
    settings.note === 'rgb(51, 51, 51)' &&
    settings.selectBackground === 'rgb(255, 255, 255)' &&
    settings.selectColor === 'rgb(26, 25, 27)' &&
    settings.midnightBackground === 'rgb(255, 255, 255)' &&
    settings.midnightColor === 'rgb(26, 25, 27)' &&
    persisted.tint === 'warm' &&
    persisted.active === 'true' &&
    persisted.saved === 'warm' &&
    transparent.tint === 'warm' &&
    transparent.transparent &&
    transparent.saved &&
    reset.tint === 'clear' &&
    reset.transparent &&
    reset.tintColor === 'rgba(0, 0, 0, 0)' &&
    flat.tintDisplay === 'none' &&
    flat.warpDisplay === 'none' &&
    !flat.transparent &&
    messages.capture.status.includes('60.0 FPS') &&
    messages.capture.toast === 'UNCHANGED' &&
    !messages.capture.shown &&
    messages.action.status === 'QQ 音乐已播放' &&
    messages.action.toast === 'QQ 音乐已播放' &&
    messages.action.shown &&
    nativeChannel &&
    errors.length === 0;
  console.log(JSON.stringify({ ...result, ok }, null, 2));
  if (!ok) process.exitCode = 1;
} finally {
  await browser.close();
}
