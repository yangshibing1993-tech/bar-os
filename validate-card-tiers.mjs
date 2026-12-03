import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = process.cwd();
const url = pathToFileURL(path.join(root, 'index.html')).href;
const failures = [];
const check = (name, ok, detail = '') => {
  if (!ok) failures.push(`${name}${detail ? ' — ' + detail : ''}`);
};
const same = (left, right) => left.length === right.length && left.every((id) => right.includes(id));
const coreIds = ['main', 'music', 'hardware', 'agents', 'weather', 'worktime', 'offwork', 'water'];
const extraIds = [
  'network',
  'disk',
  'stock',
  'kimi',
  'cursor',
  'dsh',
  'mouse',
  'shortcuts',
  'render',
  'discover',
  'albumwall',
  'playtime',
  'toilet',
  'smoke'
];

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true
});
const page = await browser.newPage({ viewport: { width: 2560, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));

const listed = () =>
  page.evaluate(() => [...document.querySelectorAll('#libraryItems [data-library-card]')].map((card) => card.dataset.libraryCard));
const pressed = () =>
  page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('[data-library-tier]')].map((button) => [
        button.dataset.libraryTier,
        button.getAttribute('aria-pressed')
      ])
    )
  );

try {
  await page.goto(url);
  await page.evaluate(() => setDesign('scenes'));
  const registry = await page.evaluate(() => ({
    length: CARD_REGISTRY.length,
    core: CARD_REGISTRY.filter((card) => card.tier === 'core').map((card) => card.id),
    extra: CARD_REGISTRY.filter((card) => (card.tier || 'extra') === 'extra').map((card) => card.id)
  }));
  check(
    'registry',
    registry.length === 22 && same(registry.core, coreIds) && same(registry.extra, extraIds),
    `${registry.core.length}/${registry.extra.length}`
  );

  await page.click('#boardSettingsBtn');
  await page.click('[data-settings-tab="layout"]');
  await page.click('#addWidgetBtn');
  await page.waitForSelector('#boardLibrary.open');
  const initial = await listed();
  const initialPressed = await pressed();
  check(
    'default core',
    initial.length === 8 && same(initial, coreIds) && initialPressed.core === 'true' && initialPressed.extra === 'false',
    initial.join()
  );

  await page.locator('[data-library-tier="extra"]').click();
  const extra = await listed();
  const extraPressed = await pressed();
  check(
    'extra tier',
    extra.length === 14 &&
      same(extra, extraIds) &&
      extra.every((id) => !coreIds.includes(id)) &&
      extraPressed.extra === 'true' &&
      extraPressed.core === 'false',
    extra.join()
  );

  await page.evaluate(() => {
    currentLayout.items = currentLayout.items.filter((item) => item.id !== 'weather');
    applyBoard(activeScene, currentLayout);
  });
  await page.locator('[data-library-card="mouse"]').click();
  const added = await page.evaluate(() => ({
    card: !!document.querySelector('#sceneDashboard [data-card="mouse"]'),
    item: !!currentLayout.items.find((item) => item.id === 'mouse')
  }));
  check('add mouse', added.card && added.item, JSON.stringify(added));

  await page.locator('[data-library-tier="core"]').click();
  const back = await listed();
  const kept = await page.evaluate(() => !!document.querySelector('#sceneDashboard [data-card="mouse"]'));
  check('back to core', back.length === 8 && same(back, coreIds) && kept && !back.includes('mouse'), back.join());

  await page.waitForTimeout(450);
  await page.reload();
  await page.waitForSelector('#sceneDashboard [data-card="main"]', { state: 'attached' });
  const persisted = await page.evaluate(() => !!document.querySelector('#sceneDashboard [data-card="mouse"]'));
  check('reload keeps mouse', persisted);
  check('errors', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
}

console.log(JSON.stringify({ failures, errors }, null, 2));
if (failures.length || errors.length) process.exit(1);
