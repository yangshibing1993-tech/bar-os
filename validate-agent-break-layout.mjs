import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = process.cwd();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 2560, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
const report = { singles: [], aggregates: [], emptyAggregates: [], breaks: [], migration: null, errors };
page.on('pageerror', (error) => errors.push(error.message));
const outDir = path.join(root, 'previews', 'agents-layout');
const intersects = (a, b, tolerance = 1) =>
  a.left < b.right - tolerance && a.right > b.left + tolerance && a.top < b.bottom - tolerance && a.bottom > b.top + tolerance;

try {
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
  await page.locator('[data-design="scenes"]').click();
  await page.evaluate(() => {
    localStorage.clear();
    document.querySelector('#toast').style.display = 'none';
  });
  fs.mkdirSync(outDir, { recursive: true });

  for (const id of ['kimi', 'cursor', 'dsh']) {
    for (const size of ['H', 'V']) {
      for (const scale of [1, 1.15, 1.3]) {
        report.singles.push(
          await page.evaluate(
            ({ id, size, scale }) => {
              agentUsage[id] = JSON.parse(JSON.stringify(AGENT_DEMO[id]));
              currentLayout = { items: [{ id, x: 0, y: 0, size }] };
              applyBoard('render', currentLayout);
              fontScale = scale;
              applyTypography();
              const card = document.querySelector(`[data-card="${id}"]`);
              const rect = (selector) => card.querySelector(selector).getBoundingClientRect();
              const visible = (selector) => getComputedStyle(card.querySelector(selector)).display !== 'none';
              const cr = card.getBoundingClientRect(),
                summary = rect('.agent-live-summary'),
                project = rect('.agent-project'),
                open = rect('[data-project-open]');
              const overlap =
                summary.left < project.right - 1 &&
                summary.right > project.left + 1 &&
                summary.top < project.bottom - 1 &&
                summary.bottom > project.top + 1;
              return {
                id,
                size,
                requestedScale: scale,
                appliedScale: Number(card.dataset.fontScale),
                support: [...SIZE_SUPPORT[id]],
                dimensions: (({ w, h }) => [w, h])(rectOf(currentLayout.items[0])),
                projectVisible: visible('.agent-project'),
                quotaVisible: visible('.agent-quota-value'),
                todayHidden: !visible('.agent-today'),
                detailHidden: !visible('.agent-detail'),
                summaryProjectOverlap: overlap,
                openInside: open.left >= cr.left && open.right <= cr.right && open.top >= cr.top && open.bottom <= cr.bottom,
                x: card.scrollWidth - card.clientWidth,
                y: card.scrollHeight - card.clientHeight
              };
            },
            { id, size, scale }
          )
        );
        if (id === 'kimi' && size === 'V' && scale === 1.15)
          await page.locator('[data-card="kimi"]').screenshot({ path: path.join(outDir, 'single-kimi-V.png') });
      }
    }
  }

  for (const size of ['S', 'M', 'X', 'XL']) {
    for (const scale of [1, 1.15, 1.3]) {
      report.aggregates.push(
        await page.evaluate(
          ({ size, scale }) => {
            AGENT_IDS.forEach((id) => {
              agentUsage[id] = JSON.parse(JSON.stringify(AGENT_DEMO[id]));
            });
            currentLayout = { items: [{ id: 'agents', x: 0, y: 0, size }] };
            applyBoard('render', currentLayout);
            fontScale = scale;
            applyTypography();
            const card = document.querySelector('[data-card="agents"]');
            const intersects = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
            const panels = [...card.querySelectorAll('.agents-panel')].map((panel) => {
              const blocks = [...panel.querySelectorAll(':scope > .agents-summary,:scope > .agents-extra,:scope > .agents-project')].filter(
                (el) => {
                  const r = el.getBoundingClientRect();
                  return getComputedStyle(el).display !== 'none' && r.width > 0 && r.height > 0;
                }
              );
              const overlaps = [];
              for (let i = 0; i < blocks.length; i++)
                for (let j = i + 1; j < blocks.length; j++) {
                  if (intersects(blocks[i].getBoundingClientRect(), blocks[j].getBoundingClientRect()))
                    overlaps.push(`${blocks[i].className} / ${blocks[j].className}`);
                }
              const summary = panel.querySelector('.agents-summary');
              const children = [...summary.children].filter((el) => {
                const r = el.getBoundingClientRect();
                return getComputedStyle(el).display !== 'none' && r.width > 0 && r.height > 0;
              });
              const summaryOverlaps = [];
              for (let i = 0; i < children.length; i++)
                for (let j = i + 1; j < children.length; j++) {
                  if (intersects(children[i].getBoundingClientRect(), children[j].getBoundingClientRect()))
                    summaryOverlaps.push(`${children[i].className} / ${children[j].className}`);
                }
              return {
                id: panel.dataset.agentPanel,
                overlaps,
                summaryOverlaps,
                summaryDisplay: getComputedStyle(summary).display,
                planVisible: getComputedStyle(panel.querySelector('.agents-plan')).display !== 'none',
                meterVisible: getComputedStyle(panel.querySelector('.agents-meter')).display !== 'none',
                extraVisible: getComputedStyle(panel.querySelector('.agents-extra')).display !== 'none',
                projectVisible: getComputedStyle(panel.querySelector('.agents-project')).display !== 'none',
                x: panel.scrollWidth - panel.clientWidth,
                y: panel.scrollHeight - panel.clientHeight
              };
            });
            const visibleProjects = [...card.querySelectorAll('.agents-project')].filter((el) => {
              const r = el.getBoundingClientRect();
              return getComputedStyle(el).display !== 'none' && r.width > 0 && r.height > 0;
            }).length;
            return {
              size,
              requestedScale: scale,
              appliedScale: Number(card.dataset.fontScale),
              dimensions: (({ w, h }) => [w, h])(rectOf(currentLayout.items[0])),
              visibleProjects,
              x: card.scrollWidth - card.clientWidth,
              y: card.scrollHeight - card.clientHeight,
              panels
            };
          },
          { size, scale }
        )
      );
      if (scale === 1.15) await page.locator('[data-card="agents"]').screenshot({ path: path.join(outDir, `agents-${size}.png`) });
    }
  }

  for (const size of ['X', 'XL']) {
    report.emptyAggregates.push(
      await page.evaluate((size) => {
        AGENT_IDS.forEach((id) => {
          agentUsage[id] = {
            ...JSON.parse(JSON.stringify(AGENT_DEMO[id])),
            connected: id === 'kimi',
            configured: id === 'kimi',
            used: id === 'kimi' ? 0 : null,
            tokens: '--',
            cost: '--',
            input: '--',
            output: '--',
            costNote: '--',
            secondaryLabel: id === 'kimi' ? '月度共享额度' : '--',
            secondaryValue: id === 'kimi' ? '0% / ¥0.00' : '--',
            source: id === 'kimi' ? '官方实时额度 · 无每日 Token 与费用字段' : '尚未配置连接'
          };
        });
        currentLayout = { items: [{ id: 'agents', x: 0, y: 0, size }] };
        applyBoard('render', currentLayout);
        fontScale = 1.3;
        applyTypography();
        const card = document.querySelector('[data-card="agents"]');
        const panels = [...card.querySelectorAll('.agents-panel')].map((panel) => ({
          id: panel.dataset.agentPanel,
          numbersHidden: panel.querySelector('.agents-numbers').hidden,
          tokenHidden: panel.querySelector('[data-a-tokens]').parentElement.hidden,
          costHidden: panel.querySelector('[data-a-cost]').parentElement.hidden,
          secondaryHidden: panel.querySelector('[data-a-secondary]').hidden,
          ioHidden: panel.querySelector('[data-a-io]').hidden,
          costNoteHidden: panel.querySelector('[data-a-cost-note]').hidden,
          emptyUsage: panel.dataset.emptyUsage,
          x: panel.scrollWidth - panel.clientWidth,
          y: panel.scrollHeight - panel.clientHeight
        }));
        return { size, panels, x: card.scrollWidth - card.clientWidth, y: card.scrollHeight - card.clientHeight };
      }, size)
    );
    if (size === 'XL') await page.locator('[data-card="agents"]').screenshot({ path: path.join(outDir, 'agents-empty-XL.png') });
  }

  report.migration = await page.evaluate(() => {
    currentLayout = {
      items: [
        { id: 'kimi', x: 0, y: 0, size: 'L' },
        { id: 'cursor', x: 3, y: 0, size: 'T' },
        { id: 'dsh', x: 5, y: 0, size: 'M' },
        { id: 'toilet', x: 9, y: 0, size: 'V' },
        { id: 'smoke', x: 10, y: 0, size: 'V' }
      ]
    };
    applyBoard('render', currentLayout);
    return currentLayout.items.map((item) => ({ id: item.id, size: item.size }));
  });

  for (const id of ['toilet', 'smoke']) {
    for (const scale of [1, 1.15, 1.3]) {
      report.breaks.push(
        await page.evaluate(
          ({ id, scale }) => {
            currentLayout = { items: [{ id, x: 0, y: 0, size: 'V' }] };
            applyBoard('render', currentLayout);
            fontScale = scale;
            applyTypography();
            const card = document.querySelector(`[data-card="${id}"]`),
              title = card.querySelector('.widget-title');
            const range = document.createRange();
            range.selectNodeContents(title);
            const button = card.querySelector('[data-break-toggle]').getBoundingClientRect(),
              cr = card.getBoundingClientRect();
            return {
              id,
              scale,
              size: currentLayout.items[0].size,
              titleLines: range.getClientRects().length,
              buttonInside: button.left >= cr.left && button.right <= cr.right && button.top >= cr.top && button.bottom <= cr.bottom,
              x: card.scrollWidth - card.clientWidth,
              y: card.scrollHeight - card.clientHeight
            };
          },
          { id, scale }
        )
      );
    }
  }

  await page.evaluate(() => {
    AGENT_IDS.forEach((id) => {
      agentUsage[id] = JSON.parse(JSON.stringify(AGENT_DEMO[id]));
    });
    currentLayout = {
      items: [
        { id: 'kimi', x: 0, y: 0, size: 'H' },
        { id: 'cursor', x: 2, y: 0, size: 'H' },
        { id: 'dsh', x: 4, y: 0, size: 'H' },
        { id: 'kimi', x: 0, y: 1, size: 'V' }
      ]
    };
    currentLayout.items.pop();
    currentLayout.items.push({ id: 'agents', x: 6, y: 0, size: 'S' });
    applyBoard('render', currentLayout);
    fontScale = 1.3;
    applyTypography();
  });
  await page.locator('#stageWrap').screenshot({ path: path.join(outDir, 'single-H-and-aggregate-S.png') });

  const expectedSingle = { H: [2, 1], V: [1, 2] },
    expectedAggregate = { S: [2, 2], M: [2, 3], X: [2, 4], XL: [3, 4] };
  const singlesOk = report.singles.every(
    (item) =>
      item.support.join(',') === 'H,V' &&
      JSON.stringify(item.dimensions) === JSON.stringify(expectedSingle[item.size]) &&
      item.projectVisible &&
      item.quotaVisible &&
      item.todayHidden &&
      item.detailHidden &&
      !item.summaryProjectOverlap &&
      item.openInside &&
      item.x === 0 &&
      item.y === 0
  );
  const aggregatesOk = report.aggregates.every(
    (item) =>
      JSON.stringify(item.dimensions) === JSON.stringify(expectedAggregate[item.size]) &&
      item.visibleProjects === (item.size === 'XL' ? 3 : 1) &&
      item.x === 0 &&
      item.y === 0 &&
      item.panels.every(
        (panel) =>
          panel.summaryDisplay === 'grid' &&
          panel.overlaps.length === 0 &&
          panel.summaryOverlaps.length === 0 &&
          panel.x === 0 &&
          panel.y === 0 &&
          panel.planVisible === (item.size !== 'S') &&
          panel.meterVisible === (item.size !== 'S') &&
          panel.extraVisible === ['X', 'XL'].includes(item.size) &&
          panel.projectVisible === (item.size === 'XL')
      )
  );
  const emptyOk = report.emptyAggregates.every(
    (item) =>
      item.x === 0 &&
      item.y === 0 &&
      item.panels.every(
        (panel) =>
          panel.numbersHidden &&
          panel.tokenHidden &&
          panel.costHidden &&
          panel.ioHidden &&
          panel.costNoteHidden &&
          panel.x === 0 &&
          panel.y === 0 &&
          (panel.id === 'kimi'
            ? !panel.secondaryHidden && panel.emptyUsage === 'false'
            : panel.secondaryHidden && panel.emptyUsage === 'true')
      )
  );
  const expectedMigration = { kimi: 'H', cursor: 'V', dsh: 'H', toilet: 'U', smoke: 'U' };
  const migrationOk = report.migration.every((item) => item.size === expectedMigration[item.id]);
  const breaksOk = report.breaks.every(
    (item) => item.size === 'U' && item.titleLines === 1 && item.buttonInside && item.x === 0 && item.y === 0
  );
  report.ok = singlesOk && aggregatesOk && emptyOk && migrationOk && breaksOk && errors.length === 0;
  report.checks = { singlesOk, aggregatesOk, emptyOk, migrationOk, breaksOk };
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exitCode = 1;
} finally {
  await browser.close();
}
