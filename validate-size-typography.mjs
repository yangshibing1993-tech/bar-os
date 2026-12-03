import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = process.cwd();
const output = path.join(root, 'previews', 'size-typography');
fs.mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 2560, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.addInitScript(() => {
  window.chrome = { webview: { postMessage() {}, addEventListener() {} } };
});

const snapshot = async (id) =>
  page.locator(`#sceneDashboard > [data-card="${id}"]`).evaluate((card) => {
    const keyFor = (el) => {
      const parts = [];
      for (let node = el; node && node !== card; node = node.parentElement) {
        const classes = [...node.classList].filter((name) => !['is-preview', 'is-invalid'].includes(name)).join('.');
        const identity = `${node.tagName.toLowerCase()}${classes ? `.${classes}` : ''}`;
        const peers = [...node.parentElement.children].filter((peer) => {
          const peerClasses = [...peer.classList].filter((name) => !['is-preview', 'is-invalid'].includes(name)).join('.');
          return `${peer.tagName.toLowerCase()}${peerClasses ? `.${peerClasses}` : ''}` === identity;
        });
        parts.unshift(`${identity}:nth(${peers.indexOf(node)})`);
      }
      return parts.join('>');
    };
    const items = [...card.querySelectorAll('span,b,small,p,h2,h3,h4,button,input,time,.widget-title,.widget-tag')]
      .filter((el) => {
        if (el.closest('.glass-svg,.widget-controls,.resize-handle,.tank')) return false;
        const style = getComputedStyle(el),
          rect = el.getBoundingClientRect();
        return (
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          rect.width > 0 &&
          rect.height > 0 &&
          (el.tagName === 'INPUT' || [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim()))
        );
      })
      .map((el) => ({
        key: keyFor(el),
        text:
          el.tagName === 'INPUT'
            ? el.value || el.placeholder
            : [...el.childNodes]
                .filter((node) => node.nodeType === Node.TEXT_NODE)
                .map((node) => node.textContent.trim())
                .join(' ')
                .trim(),
        size: Number(parseFloat(getComputedStyle(el).fontSize).toFixed(2)),
        large: el.matches(
          '.widget-value,.telemetry-value,.main-stat b,.agent-quota-value,.agents-quota>b,.agents-numbers b,.hardware-value,.hw2-value,.network-speed b,.weather-temp,.offwork-time,.water-count,.micro-break-time,.music-name,.arcade-status b,.productivity-value,.mouse-clicks b,.render-stats b'
        )
      }));
    return {
      size: card.dataset.size,
      requested: Number(card.dataset.fontRequested),
      actual: Number(card.dataset.fontScale),
      clamped: card.dataset.fontClamped === 'true',
      issues: cardTypographyIssues(card),
      overflowX: card.scrollWidth - card.clientWidth,
      overflowY: card.scrollHeight - card.clientHeight,
      items
    };
  });

async function only(id, size) {
  await page.evaluate(
    ({ id, size }) => {
      currentLayout = { items: [{ id, x: 0, y: 0, size }] };
      applyBoard('render', currentLayout);
    },
    { id, size }
  );
  await page.waitForTimeout(90);
  return snapshot(id);
}

try {
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href + '?shell=1');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForTimeout(350);

  const support = await page.evaluate(() =>
    Object.fromEntries(
      Object.entries(SIZE_SUPPORT).map(([id, sizes]) => [
        id,
        Object.fromEntries(
          sizes.map((size) => {
            const rect = dimensionsFor(id, size);
            return [size, rect.w * rect.h];
          })
        )
      ])
    )
  );
  const regressions = [];
  const sequences = {};
  for (const [id, areas] of Object.entries(support)) {
    const ordered = Object.entries(areas)
      .sort((a, b) => b[1] - a[1])
      .map(([size]) => size);
    const states = [];
    for (const size of ordered) states.push(await only(id, size));
    sequences[id] = states;
    for (let index = 1; index < states.length; index++) {
      const before = states[index - 1],
        after = states[index];
      const beforeMap = new Map(before.items.map((item) => [item.key, item]));
      for (const item of after.items) {
        const previous = beforeMap.get(item.key);
        if (!previous || previous.size <= item.size + 0.5) continue;
        if (after.clamped || after.issues.length || after.overflowX > 0 || after.overflowY > 0) continue;
        regressions.push({
          id,
          from: before.size,
          to: after.size,
          key: item.key,
          text: item.text.slice(0, 60),
          before: previous.size,
          after: item.size,
          large: item.large,
          actualScale: after.actual
        });
      }
    }
  }

  const agentsCycle = [];
  for (const size of ['XL', 'X', 'XL', 'M', 'XL']) agentsCycle.push(await only('agents', size));
  await page.locator('#sceneDashboard > [data-card="agents"]').screenshot({ path: path.join(output, 'agents-final.png') });

  const cycleStable = [2, 4].every((index) => {
    const expected = agentsCycle[0],
      actual = agentsCycle[index];
    return (
      expected.actual === actual.actual &&
      expected.items.every((item) => {
        const match = actual.items.find((candidate) => candidate.key === item.key);
        return match && Math.abs(match.size - item.size) < 0.03;
      })
    );
  });
  await page.evaluate(() => {
    fontScale = 1.5;
    applyTypography();
  });
  const stressStates = [];
  const scenarios = [
    ['agents', 'XL', 'agentsLong'],
    ['agents', 'M', 'agentsLong'],
    ['agents', 'S', 'agentsEmpty'],
    ['music', 'S', 'musicLong'],
    ['music', 'T', 'musicLong'],
    ['weather', 'S', 'weatherLong'],
    ['weather', 'W', 'weatherLong'],
    ['worktime', 'T', 'worktimeLong'],
    ['worktime', 'S', 'worktimeEmpty'],
    ['render', 'S', 'renderError'],
    ['render', 'L', 'renderLong']
  ];
  for (const [id, size, scenario] of scenarios) {
    await only(id, size);
    await page.evaluate(
      ({ id, scenario }) => {
        const long = '长条副屏组件系统·跨尺寸排版与实时数据可靠性验收项目·最终交付版本';
        if (scenario.startsWith('agents')) {
          const empty = scenario === 'agentsEmpty';
          const project = empty
            ? { name: '', status: '', path: '', kind: 'local' }
            : {
                name: long,
                status: '正在验证超长项目状态与动态内容刷新后的排版稳定性',
                path: `D:/Very/Long/Project/${long}/src`,
                kind: 'local',
                live: true
              };
          applyAgentPayload({
            agents: {
              kimi: {
                plan: empty ? '' : 'Kimi Code · 超长订阅方案名称',
                tokens: empty ? null : '123.45 M',
                cost: empty ? null : '¥123.45',
                project
              },
              cursor: {
                plan: empty ? '' : 'Cursor · 超长订阅方案名称',
                tokens: empty ? null : '98.76 M',
                cost: empty ? null : '$98.76',
                project
              },
              dsh: {
                plan: empty ? '' : 'DeepSeek Harness · 超长 API 方案',
                tokens: empty ? null : '456.78 M',
                cost: empty ? null : '¥456.78',
                project
              }
            }
          });
        } else if (scenario === 'musicLong') {
          applyIntegrationPayload({
            apps: {},
            focusApp: '',
            media: {
              connected: true,
              playing: true,
              title: `${long} · 原声带`,
              artist: '一位名称特别长的艺人 · 与另一组特别长的合作音乐人',
              album: `${long} ·  Deluxe Edition`,
              position: 12,
              duration: 240,
              seekable: true
            }
          });
        } else if (scenario === 'weatherLong') {
          const card = document.querySelector(`[data-card="${id}"]`);
          renderWeather(card, {
            city: '新疆维吾尔自治区伊犁哈萨克自治州霍尔果斯市',
            temperature: -23,
            condition: '强雷阵雨伴有冰雹',
            icon: 'ϟ',
            feels: -28,
            humidity: 98,
            wind: 88,
            hours: [
              ['现在', 'ϟ', '-23°'],
              ['13:00', 'ϟ', '-24°'],
              ['14:00', '雨', '-22°'],
              ['15:00', '雨', '-21°'],
              ['16:00', '云', '-20°'],
              ['17:00', '云', '-19°']
            ]
          });
        } else if (scenario.startsWith('worktime')) {
          const empty = scenario === 'worktimeEmpty';
          applyProductivityPayload({
            source: 'native',
            totalActiveSeconds: empty ? 0 : 20130,
            current: empty ? null : { name: 'Cursor', project: long, projectPath: `D:/${long}`, tracking: true },
            apps: empty ? [] : [{ name: long, seconds: 7820 }],
            projects: empty ? [] : [{ name: `Cursor · ${long}`, seconds: 6900 }],
            mouse: {},
            render: {}
          });
        } else {
          const error = scenario === 'renderError';
          applyProductivityPayload({
            source: 'native',
            totalActiveSeconds: 0,
            apps: [],
            projects: [],
            mouse: {},
            render: {
              configured: true,
              directory: `D:/Very/Long/Project/${long}/Frames`,
              fileCount: 0,
              todayCount: 0,
              totalBytes: 0,
              latest: error
                ? null
                : { name: `${long}_frame_0001.png`, path: `D:/Very/Long/Project/${long}/Frames/${long}_frame_0001.png`, extension: '.png' },
              lastWrite: new Date().toISOString(),
              error: error ? '目录不可用，请重新选择输出目录' : ''
            }
          });
        }
      },
      { id, scenario }
    );
    await page.waitForTimeout(140);
    const state = await snapshot(id);
    const fullTextRecovery = await page.locator(`#sceneDashboard > [data-card="${id}"]`).evaluate((card, scenario) => {
      if (scenario === 'agentsLong') {
        const norm = (value) => String(value || '').replace(/\\/g, '/');
        const visible = (el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0;
        const names = [...card.querySelectorAll('[data-p-name]')].filter(visible);
        const paths = [...card.querySelectorAll('[data-p-path]')].filter(visible);
        const namesOk = names.every((el) => el.title === el.textContent && el.tabIndex === 0);
        // 路径标签允许被有意缩短（父目录/项目名），但完整路径必须能通过 title 取回。
        const pathsOk = paths.every((el) => {
          const full = norm(el.title),
            short = norm(el.textContent);
          return short.length > 0 && (full === short || full.endsWith(short));
        });
        const ariaOk = [...names, ...paths].every((el) => (el.getAttribute('aria-label') || '').includes(el.textContent));
        return namesOk && pathsOk && ariaOk;
      }
      if (scenario === 'musicLong') {
        const info = card.querySelector('.music-track');
        return (
          info?.tabIndex === 0 &&
          info.title.includes(card.querySelector('[data-media-title]').textContent) &&
          info.getAttribute('aria-label')?.includes(card.querySelector('[data-media-artist]').textContent)
        );
      }
      if (scenario === 'renderLong') {
        const path = card.querySelector('[data-render-path]');
        return path.tabIndex === 0 && path.title === path.textContent && path.getAttribute('aria-label')?.includes(path.textContent);
      }
      return true;
    }, scenario);
    stressStates.push({ id, size, scenario, fullTextRecovery, ...state });
    if (scenario === 'agentsLong' || scenario === 'renderError')
      await page.locator(`#sceneDashboard > [data-card="${id}"]`).screenshot({ path: path.join(output, `${id}-${size}-${scenario}.png`) });
  }

  const scopedRefit = await page.evaluate(async () => {
    currentLayout = {
      items: [
        { id: 'agents', x: 0, y: 0, size: 'XL' },
        { id: 'main', x: 3, y: 0, size: 'XL' }
      ]
    };
    applyBoard('render', currentLayout);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const original = fitCardTypography;
    let count = 0;
    window.fitCardTypography = (card) => {
      count++;
      return original(card);
    };
    paintLayout(currentLayout.items);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const unchanged = count;
    count = 0;
    currentLayout.items[0].size = 'X';
    paintLayout(currentLayout.items);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const resized = count;
    window.fitCardTypography = original;
    return { unchanged, resized };
  });

  const stressLayout = stressStates.every((state) => state.issues.length === 0 && state.overflowX <= 0 && state.overflowY <= 0);
  const fullTextRecovery = stressStates.every((state) => state.fullTextRecovery);
  const refitScoped = scopedRefit.unchanged === 0 && scopedRefit.resized === 1;
  const result = {
    ok: regressions.length === 0 && cycleStable && stressLayout && fullTextRecovery && refitScoped && errors.length === 0,
    checks: {
      noUnnecessaryShrink: regressions.length === 0,
      cycleStable,
      stressLayout,
      fullTextRecovery,
      refitScoped,
      noPageErrors: errors.length === 0
    },
    regressions,
    agents: sequences.agents,
    agentsCycle,
    stressStates: stressStates.map((state) => ({
      id: state.id,
      size: state.size,
      scenario: state.scenario,
      requested: state.requested,
      actual: state.actual,
      clamped: state.clamped,
      issues: state.issues,
      overflowX: state.overflowX,
      overflowY: state.overflowY,
      fullTextRecovery: state.fullTextRecovery
    })),
    scopedRefit,
    errors
  };
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(result, null, 2));
  console.log(
    JSON.stringify(
      {
        ok: result.ok,
        checks: result.checks,
        regressionCount: regressions.length,
        regressions: regressions.slice(0, 40),
        cycleStable,
        stressStates: result.stressStates,
        scopedRefit,
        errors
      },
      null,
      2
    )
  );
  if (!result.ok) process.exitCode = 1;
} finally {
  await browser.close();
}
