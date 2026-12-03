# 任务 03b · 聚合卡渐进披露 + hardware / main 密度

- 状态：待执行
- 依赖：`03-density-tiers.md` 已完成（commit `e97b896`）
- 涉及文件：`index.html`
- 前置认知：**`tier` 只能隐藏，不能显示**；不要再用 `computed display` 判断机制是否生效，改断言 `.tier-off` 类

## 一、先记住这两张卡的真实结构

| 卡 id | 模板 | 支持的尺寸 | 说明 |
| --- | --- | --- | --- |
| `agents` | `agentsAggregateTemplate` | **S / M / X / XL** | 聚合卡；没有 L / T。`renderAgentsAggregate` 已有 `.selected` 面板与 `data-agent-select` 点击切换 |
| `hardware` | `hardwarePanel()`（`registerExtendedTemplate('hardware')`） | **S / M / X / XL** | 实际生效的是 `.hw2-*` 标记；`hardwareAggregateTemplate()`（`.hardware-*`）已被覆盖，**不要去改它** |
| `main` | 静态 markupper + `variantContent()` | M / T / L / XL | `.main-extra` 在网页版由 `variantContent` 注入；原生壳里由 `updateMainLiveTask` 移除 |
| `music` | `musicPlayerTemplate()` | S / M / T / W / L | 实测已经足够稀疏，**本卡不动** |

## 二、实测基线（可见文本节点数）

| 卡片 | 尺寸 → 数量 |
| --- | --- |
| `agents` | S 8 · M 10 · X **39** · XL **47** |
| `hardware` | S 14 · M 20 · X 31 · XL 50 |
| `main` | M 7 · T 15 · L 13 · XL 16 |
| `music` | S 3 · M 5 · T 5 · W 5 · L 13 |

## 三、Part A：聚合 agents 的 X / XL 渐进披露

### 目标

3 个面板保留“名称 / 额度% / 重置 / Tokens / 费用”用于横向对比；**只有选中面板**展开项目块与次级明细；非选中面板收起 `.agents-plan`、`.agents-project`、`.agents-extra`。

### CSS（追加到 `</style>` 之前，必须放在现有 `.agents-*` 规则之后）

```css
.agents-card:is([data-size="X"],[data-size="XL"]) .agents-panel:not(.selected) :is(.agents-plan,.agents-project,.agents-extra){display:none}
```

- 只作用于 `agents` 卡、只作用于 X/XL；
- 不隐藏 `.agents-summary`、`.agents-numbers`，保证额度与 Tokens 仍可对比；
- 非选中面板仍可点击（summary 按钮覆盖整个面板）。

### 可访问性（JS，`renderAgentsAggregate` 内）

在 `AGENT_IDS.forEach` 里、`panel.classList.toggle('selected',...)` 之后补一句：

```js
$('.agents-summary', panel).setAttribute('aria-expanded', String(id === selected));
```

### 预期结果

| 尺寸 | 改前 | 目标 |
| --- | --- | --- |
| X | 39 | ≤ 33 |
| XL | 47 | ≤ 33 |

## 四、Part B：hardware（`.hw2-*`）

| 元素 | tier | 理由 |
| --- | --- | --- |
| `.hw2-sub`（温度 / 频率一行） | 2 | S 尺寸隐藏，M+ 显示 |
| `.hw2-secondary`（第二行指标） | 3 | M 起才显示 |
| `.hw2-deep`（core grid / 进程列表） | 4 | 仅 XL |
| `b.hw2-value > small`（单位） | 1 | **不要隐藏**，否则“24”没有单位 |

标注到 `hardwarePanel()` 生成的模板字符串里（`index.html` 的 `function hardwarePanel`）。

预期：

| 尺寸 | 改前 | 目标 |
| --- | --- | --- |
| S | 14 | ≤ 12 |
| M | 20 | ≤ 14 |
| X | 31 | ≤ 24 |
| XL | 50 | 50（core grid 属 XL 内容，暂不压） |

## 五、Part C：main

| 元素 | tier | 理由 |
| --- | --- | --- |
| `.main-extra` | 4 | T / L 隐藏，仅 XL 显示；网页版由 `variantContent` 注入，原生版本来就没有 |

预期：T 15 → ≤ 13；M / L 不变；XL 16 不变（XL 需要这些信息）。

> 注意：`variantContent()` 动态创建 `.main-extra`，它没有 `data-tier`。请在创建时直接写上 `data-tier="4"`，或在 `variantContent` 里给新节点补属性；不要依赖 `decorateCard` 之后再套。

## 六、Part D：music —— 本卡不改

实测 S/M/T/W 只有 3–5 项，L 为 13（最近播放 3 条）。已经低于预算，**不要为了统一而隐藏播放控制或曲目信息**。

## 七、自检（必须按“支持的尺寸”）

```js
// A. agents XL：只有选中面板展开项目
const card = document.querySelector('#sceneDashboard [data-card="agents"]');
[...card.querySelectorAll('.agents-panel')].every(p =>
  p.classList.contains('selected')
    ? getComputedStyle(p.querySelector('.agents-project')).display !== 'none'
    : getComputedStyle(p.querySelector('.agents-project')).display === 'none'
);
```

```js
// B. hardware：断言 class，而不是 display
const card = document.querySelector('#sceneDashboard [data-card="hardware"]');
card.querySelector('.hw2-deep').classList.contains('tier-off'); // X → true, XL → false
```

尺寸清单（只测这些）：`agents` S/M/X/XL；`hardware` S/M/X/XL；`main` M/T/L/XL。

## 八、验收

1. `node validate-size-typography.mjs` → 退出码 0
2. `node validate-interface-review.mjs` → 退出码 0
3. `node validate-optics.mjs` → 退出码 0
4. `node validate-dock-glass.mjs` → 退出码 0
5. 可见文本数达到第三节的目标值
6. 所有尺寸 `overflowX = 0`、`overflowY = 0`
7. 非选中面板必须仍可点击切换（点 Cursor 面板 → 它的项目块展开，Kimi 收起）

## 九、禁止

- 不要改 `SIZE_SUPPORT` / `GRID_SIZES`
- 不要动 `hardwareAggregateTemplate()`（`.hardware-*` 是死模板）
- 不要隐藏 `.agents-numbers`（额度对比是聚合卡的核心）
- 不要隐藏播放控制（`.music-buttons`）
- 不要改玻璃相关代码

## 十、报告格式

```
[03b] A 聚合渐进披露：完成
- CSS 追加：agents X/XL 非选中收起 plan/project/extra
- aria-expanded：3 个 summary
- 实测：X 39→?，XL 47→?
[03b] B hardware：S 14→?，M 20→?，X 31→?，XL 50→?
[03b] C main：T 15→?
[03b] D music：未改（基线已达标）
验证：4 个脚本退出码 0；溢出 0
```
