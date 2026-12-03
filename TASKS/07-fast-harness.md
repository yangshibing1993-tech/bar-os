# 任务 07 · 快速验证 harness（夜间可无人执行）

- 状态：待执行（夜间，排在 06 之后）
- 前提：06 已结束（无论 A/B/C 成功或回滚），`git status` 干净
- 新增：`tests/harness.mjs`、`validate-core.mjs`
- 修改：`package.json`（只加一个 script 和 devDependency）
- 不动：现有 40 个 `validate-*.mjs`、`index.html`

## 一、目标

一条命令、2 分钟内跑完“最常回归的四类问题”：

| # | 检查 | 覆盖 |
| --- | --- | --- |
| 1 | 页面无 JS 错误 | 全部 |
| 2 | 每张卡 × 支持尺寸：溢出 = 0 | 30 张 × 各自尺寸，约 100–120 组 |
| 3 | 可见文本 ≥ 10.5px；<11px 只允许单位 | 全矩阵 |
| 4 | tier 行为：agents XL 非选中面板收起项目；gpu S/M 收起 section、L 显示 | 3 组 |
| 5 | 玻璃存在性：`.glass-warp`、圆角 22、`backdrop-filter` 含 `blur(` | main 卡 |
| 6 | 字号档位按钮 = 4 个 | 全局 |

矩阵**不要写死**，在页面里从数据源自动生成：

```js
const ids = Object.keys(CARD_META);                 // 当前 30 张
const matrix = ids.flatMap(id => (SIZE_SUPPORT[id] || []).map(size => [id, size]));
```

这样新增/删除卡片时 gate 自动覆盖，也是 08（manifest）能安全重构的前提。预计约 100–120 组，仍应 < 2 分钟。

## 二、`tests/harness.mjs`

导出：

```js
export async function openApp({ shell = false } = {})
// - chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true })
// - viewport 2560×720
// - addInitScript 注入 window.chrome.webview stub
// - goto file://…/index.html（shell 时加 ?shell=1）
// - 非 shell 时点击 [data-design="scenes"]
// - 返回 { browser, page, errors }

export async function applyCard(page, id, size)
// - page.evaluate 设置 currentLayout = { items: [{ id, x: 0, y: 0, size }] }
// - applyBoard('render', currentLayout)
// - 等两帧

export async function measure(page, id)
// - 返回 { minFont, under, overflowX, overflowY, underList }
// - 文本节点筛选沿用 04a 的口径：可见、有直接文本、排除玻璃/控件
```

启动一次 Chromium、只开一个 page；所有卡片矩阵复用同一个 page。

## 三、`validate-core.mjs`

流程：

1. 解析 `--break` / `--shots`；
2. `openApp()`；
3. 若 `--break`：`page.evaluate(() => document.querySelector('#scenes').style.setProperty('--t-label','9px'))`，用于自检；
4. 遍历矩阵，收集 `failures`：
   - `errors.length > 0`；
   - `overflowX/overflowY !== 0`；
   - `minFont < 10.5`；
   - `underList` 中存在“不是单位”的项（单位判定：`<small>` 或文本长度 ≤ 3）；
5. 单独检查：
   - agents XL：非选中 `.agents-panel .agents-project` 的 `display === 'none'`；
   - gpu S/M：`.telemetry-section` 有 `tier-off`；gpu L：没有；
   - main：`.glass-warp` 存在，`border-radius === '22px'`，`backdrop-filter` 含 `blur(`；
   - `button[data-font-scale]` 数量 === 4；
6. 打印表格（通过/失败、minFont、overflow），失败项逐条列出；
7. 有失败 → `process.exitCode = 1`；
8. `--shots` 时把失败卡截图存 `previews/core-fail/`。

## 四、package.json

```json
"scripts": { "check:core": "node validate-core.mjs" },
"devDependencies": { "playwright-core": "1.64.1", "vite": "^7.1.0" }
```

`node_modules` 里已有 1.64.1，不需要联网安装；写进 package.json 只是为了让新机器能复现。

## 五、验收

1. `npm run check:core` 在当前代码上退出码 0；
2. `node validate-core.mjs --break` 退出码 1，并打印“字号低于下限”的失败项（自检证明它真的会失败）；
3. `Measure-Command { npm run check:core }` 总耗时 **< 120 秒**（目标 20–40 秒）；
4. 抽一个旧脚本（`node validate-size-typography.mjs`）仍然通过，证明没有改动旧资产；
5. `git status` 只显示 `tests/`、`validate-core.mjs`、`package.json`。

## 六、提交

```
test: add fast core gate (single browser, <2min)
```

tag `test-core-gate`。

## 七、报告格式

```
[07] check:core 耗时 ?s；矩阵 ? 组；失败 ? 项
[07] --break 自检：退出码 1（符合预期）
[07] 旧脚本抽查：size-typography 通过
[07] 新增文件：tests/harness.mjs / validate-core.mjs / package.json
```
