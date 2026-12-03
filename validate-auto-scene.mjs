import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = process.cwd();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 2560, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.addInitScript(() => {
  window.chrome = { webview: { postMessage() {}, addEventListener() {} } };
});
const url = pathToFileURL(path.join(root, 'index.html')).href + '?shell=1';
await page.goto(url);
await page.evaluate(() => localStorage.removeItem('baros-auto-scene-v1'));
await page.reload();
await page.waitForTimeout(300);

const scene = () => page.evaluate(() => activeScene);
const send = (focusApp) => page.evaluate((app) => applyIntegrationPayload({ focusApp: app, apps: {}, media: {} }), focusApp);
const toggle = () => page.evaluate(() => document.querySelector('#autoSwitch').click());
const switchState = () =>
  page.evaluate(() => {
    const button = document.querySelector('#autoSwitch');
    return {
      off: button.classList.contains('off'),
      pressed: button.getAttribute('aria-pressed'),
      title: button.title,
      label: button.getAttribute('aria-label')
    };
  });

const initial = await switchState();
await page.evaluate(() => setScene('code'));
await toggle();
const enabled = await switchState();
await send('blender');
const dwell = await scene();
await send('blender');
const render = await scene();
await send('cursor');
await send('cursor');
const code = await scene();
await page.evaluate(() => document.querySelector('.scene-tab[data-scene="music"]').click());
await send('cursor');
await send('cursor');
await send('cursor');
const manual = await scene();
await send('wecom');
await send('wecom');
const chat = await scene();
await page.evaluate(() => {
  boardEditing = true;
});
await send('blender');
await send('blender');
const editing = await scene();
await page.evaluate(() => {
  boardEditing = false;
});
await toggle();
const disabled = await switchState();
await send('cursor');
await send('cursor');
const closed = await scene();
await page.reload();
await page.waitForTimeout(300);
const reloadedOff = await switchState();
await toggle();
await page.reload();
await page.waitForTimeout(300);
const reloadedOn = await switchState();
await page.click('#boardSettingsBtn');
await page.locator('[data-auto-scene-for="cursor"]').selectOption('chat');
await page.click('#boardSettingsClose');
await send('cursor');
await send('cursor');
const cursorRemap = await scene();
await page.click('#boardSettingsBtn');
await page.locator('#autoSceneAppSelect').selectOption('explorer');
await page.locator('#autoSceneSceneSelect').selectOption('render');
await page.locator('#autoSceneAddRule').click();
await page.click('#boardSettingsClose');
await send('explorer');
await send('explorer');
const explorerAdded = await scene();
await page.click('#boardSettingsBtn');
await page.locator('[data-auto-rule-remove="cursor"]').click();
await page.click('#boardSettingsClose');
await send('cursor');
await send('cursor');
const cursorRemoved = await scene();
await page.click('#boardSettingsBtn');
await page.locator('#autoSceneResetRules').click();
const resetCount = await page.locator('.auto-scene-rule').count();
const resetRules = await page.evaluate(() => ({ ...autoSceneRules }));
await page.waitForTimeout(400);
await page.reload();
await page.waitForTimeout(300);
const persistedRules = await page.evaluate(() => ({ ...autoSceneRules }));
await page.evaluate(() => removeScene('render'));
await send('blender');
await send('blender');
const deleted = await scene();
await browser.close();

const result = {
  errors,
  initial,
  enabled,
  dwell,
  render,
  code,
  manual,
  chat,
  editing,
  disabled,
  closed,
  reloadedOff,
  reloadedOn,
  cursorRemap,
  explorerAdded,
  cursorRemoved,
  resetCount,
  resetRules,
  persistedRules,
  deleted,
  ok:
    errors.length === 0 &&
    initial.off &&
    initial.pressed === 'false' &&
    !initial.title.includes('预留') &&
    enabled.pressed === 'true' &&
    !enabled.off &&
    dwell === 'code' &&
    render === 'render' &&
    code === 'code' &&
    manual === 'music' &&
    chat === 'chat' &&
    editing === 'chat' &&
    disabled.off &&
    closed === 'chat' &&
    reloadedOff.off &&
    reloadedOff.pressed === 'false' &&
    !reloadedOn.off &&
    reloadedOn.pressed === 'true' &&
    cursorRemap === 'chat' &&
    explorerAdded === 'render' &&
    cursorRemoved === 'render' &&
    resetCount === 5 &&
    resetRules.cursor === 'code' &&
    resetRules.blender === 'render' &&
    resetRules.qqmusic === 'music' &&
    persistedRules.cursor === 'code' &&
    persistedRules.explorer == null &&
    Object.keys(persistedRules).length === 5 &&
    deleted !== 'render'
};
console.log(JSON.stringify(result, null, 2));
if (!result.ok) process.exit(1);
