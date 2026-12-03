# 任务 13 · 删除 10 张卡片（30 → 20）

- 状态：待执行
- **前置：12a 必须先提交**（当前工作区有未提交的 12a 改动；先 commit/tag `state-read`，否则会和删卡混在一起）
- 涉及：`index.html`；删除 4 个旧验证脚本；改 1 个
- 目标：删掉 10 张低价值/演示卡，减少 CSS 与后续维护量（容器查询范围 30 → 20）

## 一、删除清单

| id | 名称 | 理由 |
| --- | --- | --- |
| `tetris` | 像素俄罗斯方块 | 娱乐，JS 重 |
| `snake` | 像素贪吃蛇 | 娱乐，JS 重 |
| `whack` | 打地鼠 | 娱乐，JS 重 |
| `aquarium` | 像素水族箱 | 娱乐，渲染重 |
| `browser` | 快捷浏览器 | 演示 iframe，风险高 |
| `apps` | 常用应用 | 与 Dock 重复 |
| `events` | 活动记录 | 价值弱 |
| `gpu` | 显卡 | 由 `hardware` 总览替代 |
| `cpu` | 处理器 | 同上 |
| `memory` | 内存 | 同上 |

保留 `hardware`：已确认 `applyNativeMetricCard` 有 `id==='hardware'` 分支，删掉三张单卡后**实时指标仍然有**，只是失去 per-core / 进程明细视图。

## 二、必须同步修改

### 2.1 默认布局

`DEFAULT_ITEMS` 现在是 `main + gpu + cpu + music`，删卡后会只剩两张。改为：

```js
const DEFAULT_ITEMS=[
  {id:'main',x:0,y:0,size:'L'},
  {id:'hardware',x:4,y:0,size:'M'},
  {id:'music',x:8,y:0,size:'L'}
];
```

老用户已保存的布局里如果引用了被删 id，`applyBoard` 会自动过滤掉（`cardTemplates[item.id]` 为空），不需要额外迁移；但要在删卡后保存一次，避免留下空洞。

### 2.2 注册与模板

- 从 `CARD_REGISTRY` 删除 10 条（剩 20 条）；
- 删除对应 `registerExtendedTemplate(...)` / `funTemplates` / `extraTemplates` 条目；
- 删除 `cardTemplates` 里对应的模板；
- `renderLibrary` 的分组会自动变少，不需要硬编码 30。

### 2.3 JS

| 目标 | 说明 |
| --- | --- |
| `initBrowserCard` / `normalizeWebUrl` / `browserUrl` / `baros-browser-url` | 整条浏览器链路删除 |
| `initAquariumCard` / `initWhackCard` / `initTetrisCard` / `initSnakeCard` | 以及 `initFunCard` 里的分支 |
| `renderActivityLog` / `pushNativeActivity` / `updateNativeActivity` / `nativeActivity` | 先 grep 调用方；只在 events 卡使用时删除 |
| `apps` 卡的模板与初始化 | 先 `grep 'data-card="apps"'` 定位 |
| `applyNativeMetricCard` 的 `cpu` / `gpu` / `memory` 分支 | 删除；保留 `main` / `network` / `hardware` |
| `metricCores` 等仅 cpu 卡使用的函数 | grep 确认后删除 |

**保留**：`coreMarkup`、`CORE_DEMO`、`core-grid` 样式——`hardware` 的 CPU 面板还在用。

### 2.4 CSS

只删除**仅被这 10 张卡使用**的规则。按前缀排查：

`.browser-`、`.tank-`、`.aquarium-`、`.whack-`、`.arcade-`、`.tetris-`、`.snake-`、`.event-`、`.app-tile`、`.app-grid`、`.gpu-`、`.cpu-`、`.telemetry-`（`telemetry` 仅 gpu/cpu/memory 用；`core-grid`/`core-cell` 保留）。

删除前用 `grep` 确认没有共享类；不确定就保留（多几条 CSS 比误删好）。

### 2.5 验证脚本

删除：

- `validate-break.mjs`（whack / browser / aquarium）
- `validate-lifestyle-games.mjs`（tetris / snake）
- `validate-live-task-library.mjs`（browser）
- `validate-activity-typography.mjs`（events）

修改：

- `validate-typography-persistence.mjs`：把 `[data-card="events"]` 换成 `[data-card="worktime"]` 或 `main`，保留“字号持久化”断言。

## 三、验收

1. `CARD_REGISTRY.length === 20`；组件库 20 项；
2. 默认看板 = 当前任务 + 性能 + QQ 音乐，无空洞；
3. `npm run check:core`：20 张卡 × 各自尺寸、0 失败；
4. `validate-size-typography` / `validate-interface-review` / `validate-optics` / `validate-dock-glass` 全部 0；
5. 引用归零（PowerShell）：

```powershell
Select-String -Path index.html -Pattern 'data-card="(tetris|snake|whack|aquarium|browser|apps|events|gpu|cpu|memory)"'
Select-String -Path index.html -Pattern 'baros-browser-url|initBrowserCard|normalizeWebUrl|initAquariumCard|initWhackCard'
```

应无输出（或只剩注释）。

6. 实时指标仍可用：调用 `applyNativeMetrics({source:'native', cpu:{load:50,...}, gpu:{...}, memory:{...}})` 后，`hardware` 卡的三块面板数值更新；
7. 页面无 error；
8. `git status` 只应有 `index.html` 与删除的验证脚本。

## 四、提交

```
chore: remove 10 low-value cards (30 -> 20)
```

tag `cards-20`。

## 五、报告

```
[13] 注册表：30 -> 20；组件库 20
[13] 默认布局：main + hardware + music
[13] check:core：? 组 / 0 失败
[13] hardware 实时指标：更新正常
[13] 旧脚本：删除 4、修改 1
[13] 引用检查：0
```
