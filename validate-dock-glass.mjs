import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = process.cwd();
const output = path.join(root, 'previews', 'dock-glass');
fs.mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 2560, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.addInitScript(() => {
  window.chrome = { webview: { postMessage() {}, addEventListener() {} } };
});

try {
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href + '?shell=1');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForTimeout(350);

  const variants = [];
  for (const scale of [1, 1.15, 1.3, 1.5, 1.75]) {
    const metrics = await page.evaluate((requested) => {
      fontScale = requested;
      applyTypography();
      const dock = document.querySelector('#systemDock');
      const area = document.querySelector('#systemDockArea');
      const warp = dock.querySelector(':scope > .glass-warp');
      const items = [...dock.querySelectorAll('[data-dock-app]')];
      return {
        requested,
        labels: dock.querySelectorAll('.dock-label').length,
        itemCount: items.length,
        dockX: dock.scrollWidth - dock.clientWidth,
        dockY: dock.scrollHeight - dock.clientHeight,
        areaX: area.scrollWidth - area.clientWidth,
        areaY: area.scrollHeight - area.clientHeight,
        hasWarp: Boolean(warp),
        backdropFilter: warp ? getComputedStyle(warp).backdropFilter : '',
        items: items.map((item) => {
          const rect = item.getBoundingClientRect();
          const icon = item.querySelector('.dock-icon');
          const iconRect = icon.getBoundingClientRect();
          return {
            id: item.dataset.dockApp,
            width: rect.width,
            height: rect.height,
            flexShrink: getComputedStyle(item).flexShrink,
            iconWidth: iconRect.width,
            iconHeight: iconRect.height,
            iconInside:
              iconRect.left >= rect.left && iconRect.right <= rect.right && iconRect.top >= rect.top && iconRect.bottom <= rect.bottom
          };
        })
      };
    }, scale);
    variants.push(metrics);
    await page.locator('#systemDockArea').screenshot({ path: path.join(output, `dock-${String(scale).replace('.', '-')}.png`) });
  }

  const persistence = await page.evaluate(() => {
    const dock = document.querySelector('#systemDock');
    window.__dockWarp = dock.querySelector(':scope > .glass-warp');
    for (let index = 0; index < 4; index++) {
      applyIntegrationPayload({ apps: { blender: { running: true, active: index % 2 === 0, available: true } } });
    }
    return {
      warpPreserved: dock.querySelector(':scope > .glass-warp') === window.__dockWarp,
      labelsAfterRefresh: dock.querySelectorAll('.dock-label').length
    };
  });

  const themes = {};
  for (const theme of ['classic', 'relief', 'liquid']) {
    await page.evaluate((value) => {
      cardTheme = value;
      applyCardTheme();
    }, theme);
    themes[theme] = await page.evaluate(() => {
      const dock = document.querySelector('#systemDock');
      const warp = dock.querySelector(':scope > .glass-warp');
      return {
        warpDisplay: warp ? getComputedStyle(warp).display : 'missing',
        background: getComputedStyle(dock).backgroundColor,
        radius: getComputedStyle(dock).borderRadius
      };
    });
  }

  const filterUpdate = await page.evaluate(() => {
    glassSettings.displacement = 55;
    glassSettings.blur = 9;
    applyGlassSettings();
    const dock = document.querySelector('#systemDock');
    const filter = dock.querySelector('.glass-svg filter');
    const warp = dock.querySelector(':scope > .glass-warp');
    return {
      redScale: filter.querySelector('[result="RED_DISPLACED"]').getAttribute('scale'),
      filter: warp.style.filter,
      backdrop: warp.style.backdropFilter
    };
  });
  await page.locator('#stageWrap').screenshot({ path: path.join(output, 'dock-liquid-final.png') });

  const variantsOk = variants.every(
    (variant) =>
      variant.labels === 0 &&
      variant.itemCount === 8 &&
      variant.dockX <= 0 &&
      variant.dockY <= 0 &&
      variant.areaX <= 0 &&
      variant.areaY <= 0 &&
      variant.hasWarp &&
      variant.backdropFilter.includes('blur') &&
      variant.items.every(
        (item) =>
          item.width === 44 &&
          item.height === 44 &&
          item.flexShrink === '0' &&
          item.iconWidth === 32 &&
          item.iconHeight === 32 &&
          item.iconInside
      )
  );
  const result = {
    ok:
      variantsOk &&
      persistence.warpPreserved &&
      persistence.labelsAfterRefresh === 0 &&
      themes.classic.warpDisplay === 'none' &&
      themes.relief.warpDisplay === 'none' &&
      themes.liquid.warpDisplay !== 'none' &&
      filterUpdate.redScale === '-55' &&
      filterUpdate.filter.includes('url(') &&
      filterUpdate.backdrop.includes('blur(9px)') &&
      errors.length === 0,
    variants,
    persistence,
    themes,
    filterUpdate,
    errors
  };
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
} finally {
  await browser.close();
}
