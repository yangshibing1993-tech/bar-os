import { chromium } from 'playwright-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const SCALE = [14, 16, 20, 22, 26, 34];
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true
});
const page = await browser.newPage({ viewport: { width: 2560, height: 720 } });
const failures = [];
let combosCount = 0;

try {
  await page.goto(pathToFileURL(path.join(process.cwd(), 'index.html')).href);
  await page.waitForTimeout(900);
  await page.locator('.design-tab').nth(1).click();
  await page.waitForTimeout(500);

  const combos = await page.evaluate(() => CARD_REGISTRY.flatMap((card) => card.sizes.map((size) => ({ id: card.id, size }))));
  combosCount = combos.length;
  const compactSizes = ['U', 'H', 'V', 'P'];

  // Populate data-driven content (agents viz) so empty-state blind spots are measured.
  await page.evaluate(() => {
    const day = (offset, tokens, requests) => {
      const d = new Date();
      d.setHours(12, 0, 0, 0);
      d.setDate(d.getDate() + offset);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return { date: k, tokens, requests };
    };
    const mk = (projects) => ({
      connected: true,
      history: [
        day(-6, 120000, 80),
        day(-5, 90000, 60),
        day(-4, 150000, 90),
        day(-3, 70000, 50),
        day(-2, 200000, 120),
        day(-1, 160000, 100),
        day(0, 180000, 110)
      ],
      projects
    });
    agentUsage.kimi = mk([
      { name: 'Blender 场景渲染', tokens: 1280000 },
      { name: '长条副屏组件系统', tokens: 640000 },
      { name: 'Agent 用量采集器', tokens: 310000 }
    ]);
    agentUsage.cursor = mk([
      { name: 'cursor-web', tokens: 980000 },
      { name: 'docs-rewrite', tokens: 220000 }
    ]);
    agentUsage.dsh = mk([{ name: 'DSH Harness', tokens: 460000 }]);
  });

  // Populate play history so the music card's Recent/Local section renders.
  await page.evaluate(() => {
    const now = Date.now();
    playHistory.tracks = [
      {
        key: 'a',
        day: '2026-10-29',
        title: '夜间飞行',
        artist: '日间咖啡馆',
        album: '城市漫步',
        lastAt: now - 60e3,
        a: '#273b3a',
        b: '#657b70',
        ink: '#f4faf6',
        pattern: 1
      },
      {
        key: 'b',
        day: '2026-10-29',
        title: '星尘漫游',
        artist: '午夜电台',
        album: '宇宙航线',
        lastAt: now - 3600e3,
        a: '#4a2b3a',
        b: '#a86b62',
        ink: '#fff8ef',
        pattern: 2
      },
      {
        key: 'c',
        day: '2026-10-29',
        title: '雨后初晴',
        artist: '晨光乐队',
        album: '四季轮转',
        lastAt: now - 7200e3,
        a: '#2b3a4a',
        b: '#6b8fa8',
        ink: '#eef8ff',
        pattern: 0
      }
    ];
  });

  for (const { id, size } of combos) {
    const result = await page.evaluate(
      ({ id, size, SCALE, compactSizes }) => {
        const l = layoutFor(activeScene);
        l.items = [{ id, x: 0, y: 0, size }];
        l.order = [id];
        l.hidden = [];
        l.added = [];
        applyBoard(activeScene);
        applyTypography();
        const card = document.querySelector(`[data-card="${id}"]`);
        if (!card) return { missing: true };
        const title = card.querySelector('.widget-title');
        const titleSize = title ? parseFloat(getComputedStyle(title).fontSize) : null;
        const cardRect = card.getBoundingClientRect();
        const nodes = [...card.querySelectorAll('*')]
          .filter((el) => {
            if (el.closest('.glass-warp')) return false;
            const style = getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
            return el.children.length === 0 && el.textContent.trim();
          })
          .map((el) => {
            const style = getComputedStyle(el);
            const rect = el.getBoundingClientRect();
            return {
              text: el.textContent.trim().slice(0, 30),
              size: Math.round(parseFloat(style.fontSize) * 10) / 10,
              x: rect.left,
              y: rect.top,
              w: rect.width,
              h: rect.height,
              scrollWidth: el.scrollWidth,
              clientWidth: el.clientWidth,
              overflow: style.overflow,
              textOverflow: style.textOverflow
            };
          });
        const badFonts = nodes.filter((node) => !SCALE.includes(node.size));
        const titleExpected = compactSizes.includes(size) ? 16 : 22;
        const overlaps = [];
        for (let i = 0; i < nodes.length; i += 1) {
          for (let j = i + 1; j < nodes.length; j += 1) {
            const a = nodes[i];
            const b = nodes[j];
            const width = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
            const height = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
            if (width > 2 && height > 2 && width * height > Math.min(a.w * a.h, b.w * b.h) * 0.25) {
              overlaps.push(`${a.text} × ${b.text}`);
            }
          }
        }
        const clipped = nodes
          .filter((node) => node.scrollWidth > node.clientWidth + 1 && node.overflow !== 'hidden' && node.textOverflow !== 'ellipsis')
          .map((node) => node.text);
        const contentBottom = nodes.reduce((bottom, node) => Math.max(bottom, node.y + node.h), Number.NEGATIVE_INFINITY);
        return {
          titleSize,
          titleExpected,
          badFonts,
          overlaps,
          clipped,
          overflowX: Math.max(0, card.scrollWidth - card.clientWidth),
          overflowY: Math.max(0, card.scrollHeight - card.clientHeight),
          contentOverflow: Number.isFinite(contentBottom) ? Math.max(0, contentBottom - cardRect.bottom) : 0,
          fontScale: getComputedStyle(document.querySelector('#scenes')).getPropertyValue('--font-scale').trim()
        };
      },
      { id, size, SCALE, compactSizes }
    );
    if (result.missing) {
      failures.push({ id, size, reason: '卡片缺失' });
      continue;
    }
    const reasons = [];
    if (result.fontScale !== '1') reasons.push(`全局缩放 ${result.fontScale}`);
    if (result.titleSize !== result.titleExpected) reasons.push(`标题 ${result.titleSize} ≠ ${result.titleExpected}`);
    if (result.badFonts.length)
      reasons.push(`非梯队字号 ${[...new Set(result.badFonts.map((node) => `${node.text}:${node.size}`))].join(', ')}`);
    if (result.overlaps.length) reasons.push(`文字重叠 ${result.overlaps.slice(0, 3).join(' / ')}`);
    if (result.clipped.length) reasons.push(`文字裁切 ${result.clipped.slice(0, 3).join(', ')}`);
    if (result.overflowX || result.overflowY || result.contentOverflow)
      reasons.push(`溢出 x${result.overflowX} y${result.overflowY} content${result.contentOverflow}`);
    if (reasons.length) failures.push({ id, size, reasons });
  }
} finally {
  await browser.close();
}

console.log(`排版检查 ${failures.length ? 'FAIL' : 'PASS'} · 卡片尺寸组合 ${combosCount}`);
for (const failure of failures) console.log(JSON.stringify(failure));
process.exitCode = failures.length ? 1 : 0;
