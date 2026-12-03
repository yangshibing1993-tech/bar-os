# 任务 04b · 字号下限：agents / hardware / music + 倍率收口

- 状态：待执行
- 依赖：04a 已提交（`970b9a4`，tag `density-04a`）
- 涉及文件：`index.html`
- 范围：`agents`（聚合 + 单卡）、`hardware`、`music`，以及字号倍率档位收口
- 不做：weather / worktime / network / render / shortcuts / mouse（04c）；浏览器 / 水族箱 / 打地鼠 / 下班 / 喝水（04d）

## 一、实测基线（可见文本最小字号 / <11px 数量）

| 卡 | 尺寸 | 最小 | <11 |
| --- | --- | --- | --- |
| agents | S / M / X / XL | 11.5 / 9.2 / 9.2 / 9.2 | 0 / 1 / 16 / 16 |
| kimi | H / V | 9.2 / 9.2 | 1 / 2 |
| hardware | S / M / X / XL | 9.2 / 8.1 / 8.1 / 8.1 | 6 / 9 / 12 / 45 |
| music | S / M / T / W / L | 12.1 / 8 / 8 / 8 / 7 | 0 / 2 / 2 / 2 / 10 |

> 注意：`agents` 聚合卡没有 L/T；`kimi` 单卡只有 H/V；`hardware` 是 S/M/X/XL。不要用错尺寸。

## 二、替换规则

统一原则：**普通文字用 `var(--t-label)`（11px），单位/枚举行用 `var(--t-unit)`（10.5px），大数字一律不动。**

### 2.1 agents 聚合（X / XL 是重点）

| 选择器 | 现字号 | 改为 |
| --- | --- | --- |
| `.agents-name` | 10px | `var(--t-label)` |
| `.agents-plan` | 9px | `var(--t-label)` |
| `.agents-quota small`（重置时间） | 8px | `var(--t-unit)` |
| `.agents-numbers small`（TOKENS / 费用） | 8px | `var(--t-unit)` |
| `.agents-numbers b` | 10px | `var(--t-label)` |
| `.agents-project-name` | 8px | `var(--t-label)` |
| `.agents-project-status` | 7px | `var(--t-label)` |
| `.agents-project-path` | 6px | `var(--t-unit)`（保持 ellipsis，不要换行） |
| `.agents-project-open` | 10px | `var(--t-unit)` |
| `.agents-extra` | 6–7px | `var(--t-label)`（仅选中面板可见，见 03b） |

### 2.2 agents 单卡（H / V）

| 选择器 | 改为 |
| --- | --- |
| `.agent-project-open` | `var(--t-unit)` |
| `.agent-project-status` | `var(--t-label)` |
| `.agent-source` | `var(--t-unit)`（保持既有隐藏规则，不要强行显示） |

### 2.3 hardware（`.hw2-*`，不是已废弃的 `.hardware-*`）

| 选择器 | 现字号 | 改为 |
| --- | --- | --- |
| `.hw2-name` | 9px | `var(--t-label)` |
| `.hw2-value small`（单位） | 8px | `var(--t-unit)` |
| `.hw2-sub` | 7px | `var(--t-label)` |
| `.hw2-secondary` | 8–9px | `var(--t-label)` |
| `.hw2-processes` | 9px | `var(--t-label)` |
| `.core-cell` | 8px | `var(--t-unit)` |

> `core-grid` 有 16 个数字，XL 下是最容易溢出的地方。若 `--t-unit` 仍然放不下，**允许把 core-cell 单独降到 10px 并在报告里注明**，不要动其它字号。

### 2.4 music

| 选择器 | 现字号 | 改为 |
| --- | --- | --- |
| `.music-times` | 8px | `var(--t-unit)` |
| `.music-album` | 9px | `var(--t-label)` |
| `.music-history small` | 7px | `var(--t-unit)` |
| `.music-recent-head` | 9px | `var(--t-label)` |
| `.music-detail-row` | 9px | `var(--t-label)` |

不要改 `.music-name`、`.music-artist`、`.music-progress`、播放按钮尺寸。

## 三、倍率档位收口

现在 `FONT_SCALES=[1,1.15,1.3,1.5,1.75]`，1.75 档在多数卡片上只会触发 auto-fit 回缩，等于假档位。

改动：

1. `FONT_SCALES` 改为 `[1,1.15,1.3,1.5]`；
2. `initTypography()` 里把已存的 1.75 迁移到 1.5：

```js
const saved = Number(safeStorage.get(FONT_KEY, 1.15));
fontScale = FONT_SCALES.includes(saved) ? saved : saved >= 1.75 ? 1.5 : 1.15;
```

3. 删除 HTML 里 `data-font-scale="1.75"` 的按钮；
4. `updateTypographyStatus()` 的 label 表去掉 1.75 项。

## 四、验收

1. 对 agents（S/M/X/XL）、kimi（H/V）、hardware（S/M/X/XL）、music（S/M/T/W/L）：
   - 普通文本 `≥ 11px`；单位 `≥ 10.5px`（core-cell 允许 10px，需注明）；
   - `overflowX = 0`、`overflowY = 0`；
   - `data-font-clamped !== 'true'`，或 `data-font-scale ≥ 0.95`。
2. 字号按钮数量为 4；localStorage 里存过 1.75 时刷新后为 1.5。
3. 四个验证脚本退出码 0。
4. `git diff --stat` 仅 `index.html`。

测量脚本：

```js
const card = document.querySelector('#sceneDashboard [data-card="hardware"]');
[...card.querySelectorAll('span,b,small,p,button,time')]
  .filter(el => el.offsetParent && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
  .map(el => [el.className, +parseFloat(getComputedStyle(el).fontSize).toFixed(1)])
  .filter(([, s]) => s < 11);
```

## 五、溢出处理

优先顺序：**tier 再藏一层 → 省略号 → 允许单位 10.5 → 最后才是 core-cell 单独 10px**。
**不允许**为了塞下而回退到 8–9px，也不允许改玻璃或栅格。

## 六、回滚

```powershell
git checkout -- index.html
```

## 七、报告格式

```
[04b] agents：S/M/X/XL 最小字号 ?/?/?/?；<11 数量 ?
[04b] kimi：H/V 最小 ?/?
[04b] hardware：S/M/X/XL 最小 ?/?/?/?；XL core-cell ?
[04b] music：S/M/T/W/L 最小 ?/?/?/?/?
[04b] 倍率：4 档；1.75 迁移到 1.5 已验证
验证：4 个脚本退出码 0；溢出全 0
```

## 八、后续

- 04c：weather / worktime / network / render / shortcuts / mouse（实测 <11px 8–16 项）
- 04d：browser / aquarium / whack / offwork / water（1–5 项）
