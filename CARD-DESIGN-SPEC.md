# 卡片 UI 设计规范（强制）

> 新设计、或修改任何卡片前，**必须先通读本规范并逐条对照**。违反任一条，`npm run check:design` 或代码评审即视为失败。

## 0. 一句话总纲

**先用内容反推尺寸，再按六档字号排版；放不下就改布局或删信息，绝不缩字、绝不铺色块破坏玻璃。**

---

## 1. 网格与尺寸

- 网格固定 **12 列 × 6 行**，`gap: 9px`。
- 卡片宽度只取 12 的约数：**1 / 2 / 3 / 4 / 6** 列（不要用 5 / 7 / 8 / 9 等）。
- 卡片高度 1–6 行，对应约 **82 / 173 / 264 / 355 / 446 / 537** px。
- 新增尺寸时：`GRID_SIZES` 或 `DIMENSION_OVERRIDES` 里必须有明确的 `w×h`；`CARD_REGISTRY.sizes` 只列有实现的尺寸；`TIER_LIMITS` 给新尺寸配 tier。
- **先量内容最大高度，再定行数**；禁止先画格子再硬塞文字。

## 2. 字体（六档，最小 14）

只允许：**`14 / 16 / 20 / 22 / 26 / 34`**。

| 层级 | 字号 | 用途示例 |
|---|---|---|
| Hero | 34 | 股价、大数值 |
| 标题 | 22 | 卡片标题 |
| 强调 | 20 | 涨跌幅、关键指标 |
| 正文 | 16 | 名称、数值 |
| 标签 | 14 | 代码、说明、辅助 |

- 卡片标题：常规 **22px**；`U / H / V / P` 小卡 **16px**。
- 最小 14px；**放不下就改布局、改尺寸或删信息，不能降字号**。
- 涨跌幅、时间、温度、Token 等「主数据」必须用正文字色（`--glass-text-body`），不能用 `muted / subtle`。

## 3. 间距

- 卡片 `padding`：**14–18px**（常规 `16px 18px`）；标题离卡片边缘 ≥ **16px**。
- 标题与内容之间 ≥ **10px**；头部内元素 `gap` **8–10px**。
- 分隔线优先（`border-top/bottom`），不要用半透明白/灰底色块模拟分隔。

## 4. 圆角

- 卡片圆角 **22px**；`U / H / V` 小卡 **16px**。
- 内层圆角 = 外层圆角 − 内层 padding。

## 5. 玻璃契约（不可破坏）

- 卡片背景 **`transparent`**，`.glass-warp` 是 `.widget-card` 的**直接子层**。
- 壁纸与 `.glass-warp` 之间禁止 `filter` / `opacity<1` / `transform` / `will-change` / `contain:paint` / `isolation:isolate` / `clip-path`（`clip-path` 会裁掉 `backdrop-filter` 采样）。
- 卡片内部面板底色用 **transparent + 分隔线**；不要铺 `rgba(255,255,255,0.1)` 之类的白灰块（会在深色壁纸上变成「奇妙高光」）。
- 不改 `createGlassFilter` / `paintGlassBorders` 的公式；不私自降低 `--glass-blur` 或去掉 sheen。

## 6. 颜色层级

| token | 用途 |
|---|---|
| `--glass-text-title` | 标题、Agent 名 |
| `--glass-text-body` | 正文、主数值 |
| `--glass-text-muted` | 次要说明 |
| `--glass-text-subtle` | 最弱辅助 |

- 涨跌用语义色（A 股红涨绿跌 / 美股绿涨红跌），**必须配符号或图标**，不能只靠颜色表达状态。
- 一个颜色一种含义；`rgba` 文本色要测渲染后对比度。

## 7. 数据驱动内容

- 用 `data-tier` + `TIER_LIMITS` 控制不同尺寸下的内容取舍。
- 校验器会**注入样例数据测 populated 状态**——不要让「空状态隐藏了内容」掩盖排版问题。
- 每个 `data-*` 字段必须能从真实数据 / 采集器填入，不能是写死的假数据却标 `LIVE`。

## 8. 验收（强制门禁）

```powershell
npm run check:design   # 格式 + 核心矩阵 + 全卡重叠/裁切/溢出/字号/标题一致性
```

- 所有尺寸实测 **无溢出**（`scrollHeight == clientHeight`、`scrollWidth == clientWidth`）。
- 无文字重叠、无裁切（`ellipsis` 除外）、字号全部在六档内、标题字号符合规则。
- 改完复制 `index.html` 到三个 `native/build/*/content/` 并重启 App。

---

## 9. 排版图先行（改卡 / 新卡前必出）

**任何「调整现有卡片布局 / 新增卡片」的任务，动手改 `index.html` 之前，必须先生成排版图发给用户确认。**

统一方法（已固化为脚本）：

```powershell
# 1. 出当前/目标尺寸的真实渲染截图
node make-card-preview.mjs <cardId> [size1 size2 ...]
# 例：node make-card-preview.mjs weather S Q Y R

# 2. 若是要「提案」一个还没实现的新布局，另写一个独立 HTML 线框图
#    （标注新增区域），再用无头 Chrome 截成 PNG，见 §9 步骤 3。
```

流程：

1. **测真实尺寸**：Playwright 打开 `index.html`，进入设计页签，把该卡 `applyBoard` 到目标尺寸，`getBoundingClientRect()` 拿真实宽高，并确认哪些元素被 `display:none` 隐藏（这就是「信息缺失」的根源）。
2. **渲染现状**：跑 `node make-card-preview.mjs <cardId> <size>`，得到 `previews/card-preview/<cardId>-<size>.png`（真实 DOM 截图，所见即所得）。
3. **画提案线框（可选，新布局时）**：写一个独立 HTML，按真实宽高用 CSS grid/SVG 搭出每个区域并标注「新增」，再用无头 Chrome 截成 PNG。
4. **发用户确认**：把 PNG 呈现给用户（附文字版 ASCII 排版 + 改动要点），确认后再落地。

产出目录：`previews/card-preview/*.png`（生成物，可覆盖）。

数据驱动卡（stock / disk / agents…）默认渲染 DEMO/空态；要看 populated 态，参考 `validate-card-system.mjs` 的注入方式在脚本 `SEED` 里补样例数据。

---

## 快速自查清单（新卡片必答）

1. 尺寸的 `w` 是 1/2/3/4/6 吗？
2. 字号只有 14/16/20/22/26/34，最小 14 吗？
3. 标题 22（小卡 16）吗？
4. padding ≥14px、标题离边 ≥16px 吗？
5. 圆角 22（小卡 16）吗？
6. 卡片背景 transparent、`.glass-warp` 直接子层、中间无 filter/transform/opacity/clip-path 吗？
7. 内部面板用分隔线、没铺白/灰块吗？
8. 主数据（涨跌/时间/温度/Token）用的是 `--glass-text-body` 而不是 muted/subtle 吗？
9. 涨跌颜色配了符号/图标吗？
10. `npm run check:design` 通过、无溢出吗？
11. 改卡/新卡前，先出排版图（`make-card-preview.mjs`）给用户确认了吗？
