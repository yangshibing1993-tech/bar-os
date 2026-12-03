import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = process.cwd();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1984, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
await page.evaluate(() => {
  localStorage.removeItem('baros-scenes-v1');
  localStorage.removeItem('baros-grid-layouts-v3');
});
await page.reload();
await page.locator('[data-design="scenes"]').click();

const brand = (await page.locator('.scene-brand').textContent()).trim();
const healthRemoved = (await page.locator('.bottom-health').count()) === 0;
const initialTabs = await page.locator('.scene-tabs [data-scene]').count();
const initialActive = await page.evaluate(() => activeScene);
const dockMetrics = await page.evaluate(() => {
  const dock = document.querySelector('#systemDock');
  const add = document.querySelector('#dockAdd');
  const area = document.querySelector('#systemDockArea');
  const stage = document.querySelector('#stage');
  const d = dock.getBoundingClientRect();
  const a = add.getBoundingClientRect();
  const r = area.getBoundingClientRect();
  return {
    dockWidth: d.width,
    remainingRightSpace: r.right - 22 - d.right,
    dockFillsAvailableSpace: Math.abs(r.right - 22 - d.right) < 2,
    inside:
      d.left >= r.left &&
      d.right <= r.right &&
      r.left >= stage.getBoundingClientRect().left &&
      r.right <= stage.getBoundingClientRect().right,
    overflowX: area.scrollWidth - area.clientWidth,
    overflowY: area.scrollHeight - area.clientHeight
  };
});
await page.locator('#stageWrap').screenshot({ path: path.join(root, 'previews', 'B-BarOS-Dock.png') });

await page.locator('#boardSettingsBtn').click();
await page.locator('#boardEditBtn').click();
const editInputs = await page.locator('.scene-name-input').count();
await page.locator('[data-scene-name="code"]').fill('写代码');
const activeAfterInput = await page.evaluate(() => activeScene);
await page.locator('[data-scene-name="code"]').press('Enter');
await page.reload();
await page.locator('[data-design="scenes"]').click();
const renamedPersisted = (await page.locator('[data-scene="code"]').textContent()).trim() === '写代码';

await page.locator('#boardSettingsBtn').click();
await page.locator('#boardEditBtn').click();
await page.locator('#addSceneBtn').click();
const customId = await page.evaluate(() => activeScene);
const customAdded = customId.startsWith('scene-') && (await page.locator('.scene-name-input').count()) === 5;
await page.locator(`[data-scene-name="${customId}"]`).fill('摸鱼');
await page.locator(`[data-scene-name="${customId}"]`).press('Enter');
const customLayoutItems = await page.evaluate(() => currentLayout.items.length);
await page.locator('#stageWrap').screenshot({ path: path.join(root, 'previews', 'B-场景管理.png') });
await page.reload();
await page.locator('[data-design="scenes"]').click();
const customPersisted =
  (await page.locator(`[data-scene="${customId}"]`).count()) === 1 &&
  (await page.locator(`[data-scene="${customId}"]`).textContent()).trim() === '摸鱼';

await page.locator('#boardSettingsBtn').click();
await page.locator('#boardEditBtn').click();
await page
  .locator('[data-scene="render"]')
  .click({ position: { x: 20, y: 20 } })
  .catch(() => {});
await page.evaluate((id) => setScene(id), customId);
await page.locator('[data-delete-scene="code"]').click();
const activeAfterOtherDelete = await page.evaluate(() => activeScene);
const nonCurrentDeleteSafe = activeAfterOtherDelete === customId;
await page.locator(`[data-delete-scene="${customId}"]`).click();
const activeAfterCurrentDelete = await page.evaluate(() => activeScene);
const currentDeleteSafe =
  activeAfterCurrentDelete !== customId && sceneStateIncludes(await page.evaluate(() => sceneState.order), activeAfterCurrentDelete);
const deletedFromDom = (await page.locator(`[data-scene="${customId}"]`).count()) === 0;
await page.reload();
await page.locator('[data-design="scenes"]').click();
const deletedPersisted =
  (await page.locator(`[data-scene="${customId}"]`).count()) === 0 && (await page.locator('[data-scene="code"]').count()) === 0;

await page.locator('#boardSettingsBtn').click();
await page.locator('#boardEditBtn').click();
while (await page.locator('.scene-delete:not(:disabled)').count()) {
  await page.locator('.scene-delete:not(:disabled)').first().click();
}
const oneSceneProtected = (await page.locator('.scene-name-input').count()) === 1 && (await page.locator('.scene-delete').isDisabled());
await page.reload();
await page.locator('[data-design="scenes"]').click();
const singleScenePersisted = (await page.locator('.scene-tabs [data-scene]').count()) === 1;
await page.locator('#boardSettingsBtn').click();
await page.locator('#boardEditBtn').click();
await page.locator('#boardSettingsBtn').click();
await page.locator('#boardEditBtn').click();
const normalButtonsRestored =
  (await page.locator('.scene-name-input').count()) === 0 && (await page.locator('.scene-tabs button[data-scene]').count()) === 1;

const ok =
  brand === 'Bar/OS' &&
  healthRemoved &&
  initialTabs === 4 &&
  editInputs === 4 &&
  renamedPersisted &&
  customAdded &&
  customPersisted &&
  customLayoutItems > 0 &&
  nonCurrentDeleteSafe &&
  currentDeleteSafe &&
  deletedFromDom &&
  deletedPersisted &&
  oneSceneProtected &&
  singleScenePersisted &&
  normalButtonsRestored &&
  initialActive === activeAfterInput &&
  dockMetrics.dockWidth > 1500 &&
  dockMetrics.dockFillsAvailableSpace &&
  dockMetrics.inside &&
  dockMetrics.overflowX === 0 &&
  dockMetrics.overflowY === 0 &&
  errors.length === 0;
console.log(
  JSON.stringify(
    {
      brand,
      healthRemoved,
      initialTabs,
      editInputs,
      renamedPersisted,
      customId,
      customAdded,
      customPersisted,
      customLayoutItems,
      nonCurrentDeleteSafe,
      currentDeleteSafe,
      activeAfterCurrentDelete,
      deletedFromDom,
      deletedPersisted,
      oneSceneProtected,
      singleScenePersisted,
      normalButtonsRestored,
      initialActive,
      activeAfterInput,
      dockMetrics,
      errors,
      ok
    },
    null,
    2
  )
);
await browser.close();
if (!ok) process.exit(1);

function sceneStateIncludes(order, id) {
  return Array.isArray(order) && order.includes(id);
}
