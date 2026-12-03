# 任务 20 · 性能卡信息增强（hardware）

- 状态：待执行
- 前置：`font-stability` 已提交；`check:core` 57/0
- 涉及：`index.html`、新增 `validate-hardware-rich.mjs`
- 目标：默认 M 尺寸下信息量翻倍；X/XL 展示 per-core 与进程归因

## 一、现状

`hardware` 的 M 尺寸只显示每个面板的：名称、大数字、温度/频率、进度条。`data-tier` 决定：

- 二级信息（核心数/功耗、显存/风扇、可用/提交）在 tier 3，M 看不到；
- 深层信息（per-core、进程）在 tier 4，只有 XL 看得到。

所以默认看板上“性能”卡只有 9 个数字。

## 二、目标形态

### 2.1 M 尺寸改为 2×2

```css
.hardware-card[data-size='M'] .aggregate-grid {
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
  gap: 6px;
}
.hardware-card[data-size='M'] .hardware-panel[data-metric='memory'] {
  grid-column: 1 / -1;
}
```

- CPU、GPU 各占左上/右上，MEM 横跨底部；
- 每个面板高度约 110px，足够放 5 行。

### 2.2 面板结构

在 `.hw2-meter` 之后插入：

```html
<div class="hw2-secondary" data-tier="2">…</div>
<div class="hw2-spark" data-tier="2">
  <svg viewBox="0 0 100 18" preserveAspectRatio="none"><polyline /></svg>
</div>
<div class="hw2-top-process" data-tier="3">
  <span class="hw2-proc-label">CPU TOP</span>
  <span class="hw2-proc-name">—</span>
  <b class="hw2-proc-value">—</b>
</div>
```

tier 调整：

| 元素 | 现在 | 改为 |
| --- | --- | --- |
| `.hw2-secondary` | 3 | **2** |
| `.hw2-spark` | — | **2** |
| `.hw2-top-process` | — | **3** |
| `.hw2-deep`（core-grid / processes） | 4 | **3** |

结果：M 显示二级 + 火花线；X 显示 per-core + top process；XL 全量。

## 三、数据

每次 `applyNativeMetricCard('hardware')` 时：

1. **历史**：`card._hwHistory = { cpu:[], gpu:[], mem:[] }`，每次 push 当前 load，最多 30 个；
2. **火花线**：把数组映射成 `<polyline points="x,y …">`，空/单点时画平线；
3. **CPU**：
   - sub：`温度 · 频率`
   - secondary：`N 核心` / `功耗 W`
   - top process：`nativeProcessRows(m, 'cpu', 1)` → 名称 + `%`
   - 火线：load
4. **GPU**：
   - sub：`温度 · 功耗`
   - secondary：`显存 used/total GB` / `风扇 RPM`
   - top process：显示 `—`，title “GPU 进程归因尚未接入”
   - 火线：load
5. **MEM**：
   - sub：`总量 · 使用率`
   - secondary：`可用 GB` / `提交 used/total GB`
   - top process：`nativeProcessRows(m, 'memoryMB', 1)` → 名称 + GB
   - 火线：load
6. **热态**：load ≥ 85 → `.hw2-value.is-hot`；温度 ≥ 80 → `.hw2-sub.is-hot`；
7. 所有数值保留现有 `metricText` 的占位符（`--`），不显示 NaN。

## 四、样式

```css
.hw2-spark { height: 14px; margin-top: 4px; color: rgba(255, 255, 255, 0.55); }
.hw2-spark svg { width: 100%; height: 100%; display: block; }
.hw2-spark polyline { fill: none; stroke: currentColor; stroke-width: 1.5; vector-effect: non-scaling-stroke; }
.hardware-panel[data-metric='gpu'] .hw2-spark { color: var(--orange); }
.hardware-panel[data-metric='memory'] .hw2-spark { color: #b6a6ff; }
.hw2-top-process { display: flex; gap: 6px; align-items: baseline; min-width: 0; font-size: 9px; }
.hw2-proc-label { color: rgba(255, 255, 255, 0.45); letter-spacing: 0.06em; }
.hw2-proc-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hw2-proc-value { margin-left: auto; color: #fff; }
.hw2-value.is-hot { color: var(--orange); }
.hw2-sub.is-hot { color: #ff6b5a; }
```

字号遵守现有 token（≥ `--t-unit`），不新增小于 9px 的文本。

## 五、约束

- 只改 `index.html` 的 hardware 模板、CSS、`applyNativeMetricCard`；
- 不改 `SystemMonitor` 采集字段（现有字段够用）；
- 不新增定时器，复用 2 秒 metrics tick；
- 不影响玻璃、字号拟合、其他卡片；
- M 的 2×2 布局不能让 `check:core` 出现溢出。

## 六、验收（`validate-hardware-rich.mjs`）

1. M 下 3 个面板都可见，每个都有 `.hw2-secondary` 与 `.hw2-spark svg`；
2. 连续两次 `applyNativeMetrics` 后，火花线点数增加，最多 30；
3. 切到 X：`.core-grid` 与 `.hw2-top-process` 可见，top process 文本非空；
4. XL：全部可见；
5. 注入 `cpu.load=95`：`.hw2-value.is-hot` 存在；温度 85：`.hw2-sub.is-hot`；
6. 所有尺寸无溢出（scrollHeight ≤ clientHeight + 1）；
7. `npm run check:core` 57/0；`format:check` 通过；页面无 error；
8. 截图：M/X 各一张，存 `previews/hardware-rich/`。

## 七、提交

```
feat: enrich hardware card metrics
```

tag `hardware-rich`。

## 八、报告

```
[20] M 信息行：? 条；火花线：?
[20] X per-core / top process：?
[20] 热态：?
[20] 溢出：0
[20] check:core / format:check：?
```
