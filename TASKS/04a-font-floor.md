# 任务 04a · 字号 token 与 11px 下限（首批范围）

- 状态：待执行
- 依赖：03b 已验收并提交（`previews/density-03b/` 不算进代码提交）
- 涉及文件：`index.html`
- 范围：**只做 4 处**——全局 `widget-tag`、gpu / cpu / memory、main
- 不做：agents、hardware、music、生活卡、Dock、设置面板（放 04b）

## 为什么分批

CSS 里 <10px 的声明约 139 条，一次性全改必然大面积溢出。先把**已经降过密度、结构最简单**的卡片抬到 11px，验证“提字号不会被 auto-fit 压回去”，再推广。

## 一、定义 token（加在 `.scenes` 规则里）

```css
--t-display:34px;
--t-title:21px;
--t-heading:16px;
--t-body:12.5px;
--t-label:11px;
--t-unit:10.5px;
```

说明：页面默认字号倍率是 **1.15**，所以 `--t-label:11px` 的实际显示约 12.65px；auto-fit 最坏缩到 0.9 时仍有 9.9px——因此下面要求“关键标签 ≥11px 实际字号”，必要时把倍率补到 1.2。

## 二、替换规则（只改这四类）

原则：**6–9px 一律替换；10px 只换成 label，不跳到 body；≥11px 不动。**

| 选择器 | 现字号 | 改为 |
| --- | --- | --- |
| `.widget-tag` | 9px | `var(--t-unit)` |
| `.telemetry-section-title` | 7 / 8 / 9px | `var(--t-label)` |
| `.core-cell` | 8px | `var(--t-unit)` |
| `.telemetry-processes` | 9px | `var(--t-label)` |
| `.telemetry-meta` | 9px | `var(--t-label)` |
| `.hw2-processes` | 7px | `var(--t-label)` |
| `.hw2-secondary` | 7 / 9px | `var(--t-label)` |
| `.hw2-sub` | 7 / 9px | `var(--t-label)` |
| `.gpu-process` / `.gpu-brief span` | 9px | `var(--t-label)` |
| `.main-progress-meta` | 10px | `var(--t-label)` |
| `.main-stat span` | 10px | `var(--t-label)` |
| `.main-extra h4` / `.main-extra p` | 10px | `var(--t-label)` |

**不要改**：`.widget-value`、`.telemetry-value`、`.main-widget-heading`、`.main-stat b`、`.music-name`、`.music-times`、`.music-progress`，以及任何玻璃/圆角/间距。

同时把这些选择器在 `[data-size="S" / "M" / "T" / "L"]` 下的覆盖值一并替换（例如 `.telemetry-card[data-size="M"] .telemetry-meta`），否则小尺寸会残留 8–9px。

## 三、验收标准（默认倍率 1.15）

1. 对 gpu / cpu / memory / main 的每个支持尺寸，**所有可见文本**满足：
   - 普通文本 `≥ 11px`；
   - 单位（`%`、`°C`、`GB`、`W`）允许 `≥ 10.5px`，但必须在报告里列出；
   - 无 `scrollWidth/scrollHeight` 溢出；
   - `data-font-clamped !== 'true'`，或 `data-font-scale ≥ 0.95`。
2. 若某张卡因提字号溢出：**优先用 tier 再藏一层内容**（如 `.telemetry-meta` 在 M 只保留温度），**不要回头缩字号**。
3. `node validate-size-typography.mjs` / `validate-interface-review.mjs` / `validate-optics.mjs` / `validate-dock-glass.mjs` 全部退出码 0。
4. `git diff --stat` 仅 `index.html`。

## 四、测量脚本（可直接粘进控制台）

```js
const card = document.querySelector('#sceneDashboard [data-card="gpu"]');
const texts = [...card.querySelectorAll('span,b,small,p,h4,time,button')]
  .filter(el => el.offsetParent !== null && !el.closest('.glass-svg,.widget-controls'))
  .filter(el => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
  .map(el => ({ text: el.textContent.trim().slice(0, 12), size: parseFloat(getComputedStyle(el).fontSize) }));
console.log(texts.filter(t => t.size < 11));
```

期望：输出为空数组（单位元素单独看）。

## 五、回滚

```powershell
git checkout -- index.html
```

## 六、报告格式

```
[04a] token 已加：--t-label 11 / --t-unit 10.5 / --t-body 12.5
[04a] 替换：widget-tag、telemetry-*、hw2-*、main-*
- gpu：最小可见字号 ?px，溢出 0
- cpu：?px
- memory：?px
- main：?px
- 被豁免的单位：?
验证：4 个脚本退出码 0
```

## 七、04b 预告（本卡不做）

agents、hardware、music、生活卡；以及倍率档位重标（1.15 → 标准，1.75 移除）。
