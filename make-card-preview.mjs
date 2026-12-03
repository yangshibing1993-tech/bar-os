// 卡片排版预览工具 —— 新卡/改卡前，先出「排版图」给用户确认（固化流程，见 CARD-DESIGN-SPEC.md §9）。
//
// 用法：
//   node make-card-preview.mjs <cardId> [size1 size2 ...]
//
// 例：
//   node make-card-preview.mjs weather S Q Y R
//   node make-card-preview.mjs stock M L
//
// 输出：
//   previews/card-preview/<cardId>-<size>.png   （实际渲染截图）
//
// 说明：
//   - 直接渲染 index.html 里该卡的真实 DOM，不做手绘线框，保证「所见即所得」。
//   - 数据驱动卡（stock/disk/agents…）默认是 DEMO/空态；需要看 populated 态时，
//     参考 validate-card-system.mjs 的注入方式，在本脚本 SEED 里补样例数据。
//   - 依赖 playwright-core（已在 node_modules）与固定 Chrome 路径，和验证脚本一致。

import { chromium } from 'playwright-core';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const [cardId, ...sizes] = process.argv.slice(2);
if (!cardId || !sizes.length) {
  console.error('用法: node make-card-preview.mjs <cardId> [size1 size2 ...]');
  process.exit(1);
}

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const outDir = path.join(process.cwd(), 'previews', 'card-preview');
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage({ viewport: { width: 2560, height: 720 } });
await page.goto(pathToFileURL(path.join(process.cwd(), 'index.html')).href);
await page.waitForTimeout(900);

// 进入「设计」页签，暴露 layoutFor / applyBoard / applyTypography
await page.locator('.design-tab').nth(1).click();
await page.waitForTimeout(500);

for (const size of sizes) {
  const ok = await page.evaluate(
    ({ cardId, size }) => {
      if (typeof layoutFor !== 'function' || typeof applyBoard !== 'function') return false;
      const l = layoutFor(activeScene);
      l.items = [{ id: cardId, x: 0, y: 0, size }];
      l.order = [cardId];
      l.hidden = [];
      l.added = [];
      applyBoard(activeScene);
      applyTypography();
      return !!document.querySelector(`[data-card="${cardId}"]`);
    },
    { cardId, size }
  );
  if (!ok) {
    console.error(`× ${cardId}/${size}：未找到卡片（id 或 size 不存在？）`);
    continue;
  }
  await page.waitForTimeout(350);
  const card = page.locator(`[data-card="${cardId}"]`);
  const box = await card.boundingBox();
  if (!box) {
    console.error(`× ${cardId}/${size}：卡片不可见`);
    continue;
  }
  const file = path.join(outDir, `${cardId}-${size}.png`);
  await page.screenshot({ path: file, clip: { x: box.x, y: box.y, width: box.width, height: box.height } });
  console.log(`✓ previews/card-preview/${cardId}-${size}.png  (${Math.round(box.width)}×${Math.round(box.height)})`);
}

await browser.close();
console.log('完成。请把生成的 PNG 发给用户确认后再继续实现。');
