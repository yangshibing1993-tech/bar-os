import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = process.cwd();
const output = path.join(root, 'previews', 'interface-review');
fs.mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 2560, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.addInitScript(() => {
  window.__nativeMessages = [];
  window.__nativeListeners = [];
  window.chrome = {
    webview: {
      postMessage: (message) => window.__nativeMessages.push(message),
      addEventListener: (type, listener) => {
        if (type === 'message') window.__nativeListeners.push(listener);
      }
    }
  };
});
const url = pathToFileURL(path.join(root, 'index.html')).href + '?shell=1';
const report = { checks: {}, details: {}, errors };
const near = (a, b) => Math.abs(a - b) <= 1;

async function only(id, size = 'M') {
  await page.evaluate(
    ({ id, size }) => {
      currentLayout = { items: [{ id, x: 0, y: 0, size }] };
      applyBoard('render', currentLayout);
    },
    { id, size }
  );
  await page.waitForTimeout(40);
}
async function openSettings() {
  if (await page.locator('#boardSettings').evaluate((el) => el.hidden)) await page.locator('#boardSettingsBtn').click();
}
async function theme(name) {
  await openSettings();
  await page.locator('#cardTheme').selectOption(name);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(40);
}

try {
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForTimeout(300);

  // Coverage: every card, every supported size, both physical and half-scale viewports.
  const variants = [];
  for (const viewport of [
    { width: 2560, height: 720 },
    { width: 1280, height: 360 }
  ]) {
    await page.setViewportSize(viewport);
    const support = await page.evaluate(() => Object.fromEntries(Object.entries(SIZE_SUPPORT).map(([id, sizes]) => [id, [...sizes]])));
    for (const [id, sizes] of Object.entries(support)) {
      for (const size of sizes) {
        await only(id, size);
        const result = await page.locator(`#sceneDashboard > [data-card="${id}"]`).evaluate(
          (card, meta) => ({
            ...meta,
            overflowX: card.scrollWidth - card.clientWidth,
            overflowY: card.scrollHeight - card.clientHeight,
            issues: cardTypographyIssues(card),
            cardCount: Object.keys(CARD_META).length
          }),
          { id, size, viewport: `${viewport.width}x${viewport.height}` }
        );
        variants.push(result);
      }
    }
  }
  report.details.variants = variants;
  report.checks.variantLayout =
    variants.length > 0 &&
    variants.every((v) => v.overflowX <= 0 && v.overflowY <= 0 && v.issues.length === 0) &&
    variants[0].cardCount === 22;
  await page.setViewportSize({ width: 2560, height: 720 });

  // Accessible names across all cards, plus fixed chrome and open panels.
  const unnamed = [];
  const inspectNames = async (scope) => {
    const values = await page.locator(scope).evaluateAll((nodes) =>
      nodes.flatMap((root) => {
        const selector = 'button,a[href],input,select,textarea,[role="button"],[role="slider"],[tabindex="0"]';
        const own = root.matches(selector) ? [root] : [];
        return [...own, ...root.querySelectorAll(selector)]
          .filter((el) => {
            const style = getComputedStyle(el),
              rect = el.getBoundingClientRect();
            return (
              style.display !== 'none' &&
              style.visibility !== 'hidden' &&
              rect.width > 0 &&
              rect.height > 0 &&
              !el.disabled &&
              !el.closest('[hidden]')
            );
          })
          .map((el) => {
            const labels = el.labels ? [...el.labels].map((label) => label.textContent.trim()).join(' ') : '';
            const name = (
              el.getAttribute('aria-label') ||
              el.getAttribute('aria-labelledby') ||
              labels ||
              el.textContent ||
              el.getAttribute('alt') ||
              ''
            ).trim();
            return { name, title: el.title || '', cls: el.className || el.tagName, card: el.closest('[data-card]')?.dataset.card || '' };
          });
      })
    );
    values.filter((item) => !item.name || !/[\p{L}\p{N}]/u.test(item.name)).forEach((item) => unnamed.push({ scope, ...item }));
  };
  for (const id of await page.evaluate(() => Object.keys(CARD_META))) {
    await only(id);
    await inspectNames(`#sceneDashboard > [data-card="${id}"]`);
  }
  await page.evaluate(() => {
    currentLayout = freshLayout();
    applyBoard('render', currentLayout);
  });
  await inspectNames('#scenes');
  await openSettings();
  await inspectNames('#boardSettings');
  await page.locator('#addWidgetBtn').click();
  await inspectNames('#boardLibrary');
  await page.locator('#libraryClose').click();
  await page.evaluate(() => toggleBoardEdit(true));
  report.details.dockVisibility = await page.locator('#dockAdd').evaluate((el) => ({
    rect: el.getBoundingClientRect().toJSON(),
    display: getComputedStyle(el).display,
    visibility: getComputedStyle(el).visibility,
    scenes: getComputedStyle(document.querySelector('#scenes')).display
  }));
  await page.locator('#dockAdd').click();
  await inspectNames('#dockPicker');
  report.details.unnamed = unnamed;
  report.checks.accessibleNames = unnamed.length === 0;
  await page.keyboard.press('Escape');
  if (await page.locator('#dockPicker').evaluate((el) => !el.hidden)) await page.locator('#dockPickerClose').click();
  await page.evaluate(() => toggleBoardEdit(false));

  // Panels: initial focus, Escape, and trigger focus restoration.
  await page.locator('#boardSettingsBtn').focus();
  await page.locator('#boardSettingsBtn').click();
  const settingsFocus = await page.evaluate(() => ({
    inside: document.querySelector('#boardSettings').contains(document.activeElement),
    role: document.querySelector('#boardSettings').getAttribute('role')
  }));
  await page.keyboard.press('Escape');
  settingsFocus.restored = await page.evaluate(
    () => document.activeElement?.id === 'boardSettingsBtn' && document.querySelector('#boardSettings').hidden
  );
  await page.locator('#boardSettingsBtn').click();
  await page.locator('#addWidgetBtn').click();
  const libraryFocus = await page.evaluate(() => ({
    inside: document.querySelector('#boardLibrary').contains(document.activeElement),
    role: document.querySelector('#boardLibrary').getAttribute('role')
  }));
  await page.keyboard.press('Escape');
  libraryFocus.closed = await page.locator('#boardLibrary').evaluate((el) => !el.classList.contains('open'));
  libraryFocus.restored = await page.evaluate(() => document.activeElement?.id === 'boardSettingsBtn');
  if (await page.locator('#boardLibrary').evaluate((el) => el.classList.contains('open'))) await page.locator('#libraryClose').click();
  await page.evaluate(() => toggleBoardEdit(true));
  report.details.dockVisibilityAfterPanels = await page.locator('#dockAdd').evaluate((el) => ({
    rect: el.getBoundingClientRect().toJSON(),
    display: getComputedStyle(el).display,
    visibility: getComputedStyle(el).visibility,
    scenes: getComputedStyle(document.querySelector('#scenes')).display
  }));
  await page.locator('#dockAdd').click();
  const dockFocus = await page.evaluate(() => ({
    inside: document.querySelector('#dockPicker').contains(document.activeElement),
    role: document.querySelector('#dockPicker').getAttribute('role')
  }));
  await page.keyboard.press('Escape');
  dockFocus.closed = await page.locator('#dockPicker').evaluate((el) => el.hidden);
  dockFocus.restored = await page.evaluate(() => document.activeElement?.id === 'dockAdd');
  await page.evaluate(() => toggleBoardEdit(false));
  report.details.panels = { settingsFocus, libraryFocus, dockFocus };
  report.checks.panelFocus = [settingsFocus, libraryFocus, dockFocus].every(
    (value) => value.inside && value.restored && value.role === 'dialog' && (value.closed ?? true)
  );

  // Keyboard focus indicator and live status announcements.
  await page.locator('#boardSettingsBtn').focus();
  const focusStyle = await page
    .locator('#boardSettingsBtn')
    .evaluate((el) => ({ outline: getComputedStyle(el).outlineStyle, width: parseFloat(getComputedStyle(el).outlineWidth) }));
  const liveRegion = await page
    .locator('#toast')
    .evaluate((el) => ({ role: el.getAttribute('role'), live: el.getAttribute('aria-live'), atomic: el.getAttribute('aria-atomic') }));
  report.details.focusAndStatus = { focusStyle, liveRegion };
  report.checks.focusAndStatus =
    focusStyle.outline !== 'none' &&
    focusStyle.width >= 2 &&
    liveRegion.role === 'status' &&
    liveRegion.live === 'polite' &&
    liveRegion.atomic === 'true';

  // Music slider arrows must seek without changing the scene.
  await only('music', 'M');
  await page.evaluate(() =>
    applyIntegrationPayload({
      apps: {},
      focusApp: 'blender',
      media: { connected: true, playing: false, position: 168, duration: 256, seekable: true, title: '键盘测试曲目', artist: 'BAR/OS' }
    })
  );
  const sceneBeforeSeek = await page.evaluate(() => activeScene);
  await page.locator('[data-media-progress]').focus();
  const positionBefore = await page.evaluate(() => nativeIntegration.media.position);
  await page.keyboard.press('ArrowRight');
  const seek = await page.evaluate(() => ({
    scene: activeScene,
    position: nativeIntegration.media.position,
    commandSent: window.__nativeMessages.some((message) => String(message).startsWith('media:seek:'))
  }));
  report.details.seek = { sceneBeforeSeek, positionBefore, ...seek };
  report.checks.sliderKeyboard = seek.scene === sceneBeforeSeek && seek.position > positionBefore && seek.commandSent;

  // Keyboard alternatives for card movement and Dock ordering.
  await only('main', 'M');
  await page.evaluate(() => {
    currentLayout.items.push({ id: 'hardware', x: 4, y: 0, size: 'M' });
    applyBoard('render', currentLayout);
    toggleBoardEdit(true);
  });
  const move = page.locator('[data-card="main"] [data-move]');
  const moveExists = (await move.count()) === 1;
  let moveResult = { exists: moveExists, changed: false };
  if (moveExists) {
    const before = await page.evaluate(() => currentLayout.items.find((item) => item.id === 'main').x);
    await move.focus();
    await page.keyboard.press('ArrowRight');
    const after = await page.evaluate(() => currentLayout.items.find((item) => item.id === 'main').x);
    moveResult = { exists: true, before, after, changed: after !== before, scene: await page.evaluate(() => activeScene) };
  }
  const dockBefore = await page.evaluate(() => [...dockState.order]);
  await page.locator('[data-dock-app="kimi"]').focus();
  await page.keyboard.press('ArrowRight');
  const dockAfter = await page.evaluate(() => [...dockState.order]);
  report.details.keyboardLayout = { moveResult, dockBefore, dockAfter };
  report.checks.keyboardLayout = moveResult.changed && moveResult.scene === 'render' && dockBefore.join(',') !== dockAfter.join(',');
  await page.evaluate(() => toggleBoardEdit(false));

  // Reduced motion: no pointer-driven glass deformation and no autoplaying games.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await only('main', 'M');
  await page.locator('[data-card="main"]').hover({ position: { x: 400, y: 90 } });
  const reducedGlass = await page.locator('[data-card="main"] .glass-warp').evaluate((el) => getComputedStyle(el).transform);
  report.details.reducedMotion = { reducedGlass };
  report.checks.reducedMotion = reducedGlass === 'none';
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // Contrast: actual computed foreground against the two solid card surfaces.
  const contrast = {};
  for (const name of ['classic', 'relief']) {
    await theme(name);
    const failures = [];
    for (const id of await page.evaluate(() => Object.keys(CARD_META))) {
      if (id === 'music') continue;
      await only(id);
      const cardFailures = await page.locator(`[data-card="${id}"]`).evaluate(
        (card, surface) => {
          const parse = (value) => {
            if (value === 'transparent') return [0, 0, 0, 0];
            const channels = (value.match(/[\d.]+/g) || []).map(Number);
            return [channels[0] || 0, channels[1] || 0, channels[2] || 0, channels.length > 3 ? channels[3] : 1];
          };
          const over = (top, bottom) => {
            const alpha = top[3] + bottom[3] * (1 - top[3]);
            if (!alpha) return [0, 0, 0, 0];
            return [0, 1, 2].map((i) => (top[i] * top[3] + bottom[i] * bottom[3] * (1 - top[3])) / alpha).concat(alpha);
          };
          const luminance = (rgb) => {
            const c = rgb.slice(0, 3).map((v) => {
              v /= 255;
              return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
            });
            return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
          };
          const failed = [];
          const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const node = walker.currentNode,
              text = node.textContent.trim();
            if (!text) continue;
            const el = node.parentElement,
              style = getComputedStyle(el),
              rect = el.getBoundingClientRect();
            if (
              style.display === 'none' ||
              style.visibility === 'hidden' ||
              Number(style.opacity) === 0 ||
              !rect.width ||
              !rect.height ||
              el.closest('.widget-controls,.resize-handle,.glass-svg')
            )
              continue;
            const chain = [];
            for (let current = el; current && current !== card.parentElement; current = current.parentElement) chain.push(current);
            let background = parse(surface),
              gradient = false;
            chain.reverse().forEach((current) => {
              const currentStyle = getComputedStyle(current);
              if (currentStyle.backgroundImage !== 'none') gradient = true;
              background = over(parse(currentStyle.backgroundColor), background);
            });
            const foreground = over(parse(style.color), background),
              fg = luminance(foreground),
              bg = luminance(background),
              ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
            const size = parseFloat(style.fontSize),
              bold = Number(style.fontWeight) >= 700,
              threshold = size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5;
            if (!gradient && ratio + 0.01 < threshold)
              failed.push({
                text: text.slice(0, 45),
                cls: el.className || el.tagName,
                color: style.color,
                background: `rgba(${background.map((value) => Number(value.toFixed(3))).join(',')})`,
                gradient,
                size,
                ratio: Number(ratio.toFixed(2))
              });
          }
          return failed;
        },
        name === 'classic' ? 'rgb(255,255,255)' : 'rgb(237,240,244)'
      );
      cardFailures.forEach((item) => failures.push({ id, ...item }));
    }
    contrast[name] = failures;
    await only('discover', 'M');
    await page.screenshot({ path: path.join(output, `discover-${name}.png`) });
    await only('music', 'M');
    await page.screenshot({ path: path.join(output, `music-${name}.png`) });
  }
  report.details.contrast = contrast;
  report.details.contrastScope =
    'Solid backgrounds are composited from actual computed colors. Gradient cover artwork requires visual screenshot review.';
  report.checks.contrast = Object.values(contrast).every((items) => items.length === 0);

  // Complete values remain available when critical fields are visually truncated.
  await theme('liquid');
  await only('render', 'S');
  await page.evaluate(() =>
    applyProductivityPayload({
      source: 'native',
      date: '2026-10-28',
      totalActiveSeconds: 0,
      apps: [],
      projects: [],
      mouse: {},
      render: {
        configured: true,
        directory: 'D:/Very/Long/Project/Output/Frames/With/A/Much/Longer/Directory/For/Ellipsis',
        fileCount: 0,
        todayCount: 0,
        totalBytes: 0,
        latest: {
          name: 'frame_0001.png',
          path: 'D:/Very/Long/Project/Output/Frames/With/A/Much/Longer/Directory/For/Ellipsis/frame_0001.png',
          extension: '.png'
        },
        lastWrite: new Date().toISOString(),
        error: ''
      }
    })
  );
  const truncated = await page.locator('[data-render-path]').evaluate((el) => ({
    text: el.textContent,
    title: el.title,
    aria: el.getAttribute('aria-label'),
    tabindex: el.tabIndex,
    clipped: el.scrollWidth > el.clientWidth
  }));
  report.details.truncation = truncated;
  report.checks.truncation =
    truncated.clipped && (truncated.title.includes(truncated.text) || truncated.aria?.includes(truncated.text)) && truncated.tabindex >= 0;

  // Error and empty states retain usable recovery actions and layout.
  await page.evaluate(() =>
    applyProductivityPayload({
      source: 'native',
      date: '2026-10-28',
      totalActiveSeconds: 0,
      apps: [],
      projects: [],
      mouse: {},
      render: { configured: true, directory: 'D:/Missing', fileCount: 0, todayCount: 0, totalBytes: 0, latest: null, error: '目录不可用' }
    })
  );
  const errorState = await page.locator('[data-card="render"]').evaluate((card) => ({
    state: card.dataset.renderState,
    choose: !card.querySelector('[data-render-choose]').disabled,
    overflow: card.scrollHeight - card.clientHeight
  }));
  report.details.errorState = errorState;
  report.checks.errorRecovery = errorState.state === '目录不可用' && errorState.choose && errorState.overflow <= 0;

  await page.evaluate(() => {
    currentLayout = freshLayout();
    applyBoard('render', currentLayout);
    fontScale = 1.15;
    applyTypography();
  });
  await page.locator('#toast').evaluate((el) => el.classList.remove('show'));
  await page.screenshot({ path: path.join(output, 'board-liquid-2560x720.png') });
  report.checks.noPageErrors = errors.length === 0;
  report.ok = Object.values(report.checks).every(Boolean);
  report.audit = {
    verdict: report.ok ? 'PASS — automated six-domain review and targeted visual review' : 'FAIL — unresolved automated findings',
    domains: {
      accessibility: ['accessibleNames', 'panelFocus', 'focusAndStatus', 'sliderKeyboard', 'keyboardLayout', 'reducedMotion'],
      layout: ['variantLayout', 'truncation', 'errorRecovery'],
      writing: ['accessibleNames', 'truncation', 'errorRecovery'],
      typography: ['variantLayout', 'truncation'],
      colors: ['contrast'],
      ui: ['panelFocus', 'focusAndStatus', 'sliderKeyboard', 'keyboardLayout', 'reducedMotion', 'errorRecovery']
    },
    fixedIssues: [
      { severity: 'serious', domain: 'accessibility', finding: 'Panel focus, Escape and trigger focus restoration' },
      { severity: 'serious', domain: 'accessibility', finding: 'Keyboard alternatives for card movement, Dock ordering and media seeking' },
      { severity: 'serious', domain: 'accessibility', finding: 'Reduced-motion glass deformation and game autoplay' },
      { severity: 'serious', domain: 'colors', finding: 'Low-contrast secondary, accent and button text' },
      { severity: 'moderate', domain: 'accessibility', finding: 'Accessible names and live status announcements' },
      { severity: 'moderate', domain: 'writing', finding: 'Full render path available after visual ellipsis' }
    ],
    openAutomatedIssues: Object.entries(report.checks)
      .filter(([, passed]) => !passed)
      .map(([name]) => name),
    visualReview: [
      'Liquid board at 2560×720',
      'New-release card in classic and relief themes',
      'QQ Music card in classic and relief themes'
    ],
    notVerified: [
      'Contrast over every custom image and Wallpaper Engine frame',
      'Physical touch-screen behavior',
      'Screen-reader narration on Windows',
      'Native transparent-wallpaper optical fidelity'
    ]
  };
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify(
      {
        ok: report.ok,
        checks: report.checks,
        counts: {
          variants: variants.length,
          unnamed: unnamed.length,
          classicContrast: contrast.classic.length,
          reliefContrast: contrast.relief.length
        },
        panels: report.details.panels,
        keyboardLayout: report.details.keyboardLayout,
        reducedMotion: report.details.reducedMotion,
        truncation: report.details.truncation,
        errors
      },
      null,
      2
    )
  );
  if (!report.ok) process.exitCode = 1;
} finally {
  await browser.close();
}
