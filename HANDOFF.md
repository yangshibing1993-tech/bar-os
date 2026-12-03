# 交接说明（给 Cursor / 新接手的 Agent）

> 先读这份，再读 `AGENTS.md` 和 `TASKS/00-ROADMAP.md`。不要凭记忆改代码。

## 项目一句话

BAR/OS：面向 **2560×720 横条副屏** 的桌面看板。前端是**单文件** `index.html`（约 365KB、1035 行）；外层是 .NET Framework + WPF + WebView2（`native/src`）；原生版默认显示 B 方向「场景画布」。

## 当前状态（2026-10-29 快照）

| 项 | 状态 |
| --- | --- |
| 01 删除零信息文本 | 已完成（`9959cdc`） |
| 02 路径与缺省文案 | 已完成（`63d14ae`） |
| 03 `data-tier` 机制 + 4 卡 | 已完成（`e97b896`） |
| 03b 聚合渐进披露 + hardware/main | 已完成，tag `density-03b` |
| 04a 字号 token + telemetry/main | 已完成，tag `density-04a` |
| 04b agents/hardware/music | 已完成，tag `density-04b` |
| 04c 数据卡/生活卡 | 已完成，tag `density-04c` |
| 04d music 套件 + 全局 tag | 已完成，tag `density-04d`（`566d5d9`） |
| 05 文字色变量化 + 对比度审计 | 已完成，tag `density-05`（`7f7eb01`） |
| 06a 原生键盘守卫 | 已完成，tag `perf-p0a`（`0d385c0`） |
| 06b 定时器可见性门控 | 已完成，tag `perf-p0b`（`1f7f6ac`） |
| 06c 玻璃指针 rAF | 已完成，tag `perf-p0c`（`18c1638`）；悬停对照在 `previews/perf-p0c/` |
| 07 快速 harness | **已完成**，tag `test-core-gate`（`022f3d1`）。现在删卡后是 57 组、0 失败、约 3 秒 |
| 08 卡片清单归并 | **已完成**，tag `p1-card-registry`（`6b835e2`）。30 张卡进入 `CARD_REGISTRY`，四张表由它派生 |
| 09 自动场景 | **已完成**，tag `auto-scene`（`e8b62a2`）。默认关闭，驻留 2 个 tick，手动选择优先 2 分钟 |
| 10 / 11 捕获管线 | **已回退**（`03068fa`）。canvas 路径让玻璃变锐（std 68.1 vs 54.7），视觉不通过；捕获帧率也没有提升 |
| 12 状态 schema 设计 | 已定稿：`TASKS/12-state-schema-design.md`（不含背景、URL 脱敏、格子布局跨分辨率） |
| 12a 状态只读路径 | **已完成**，tag `state-read`（`43be08f`）。旧键 → `stateCache`，不写新键 |
| 12b 状态统一 + 导出/导入 | **已完成**，tag `state-v1`（`6b4d6eb`）。`baros-state-v1` + 双写 + 导出/导入 |
| 13 删除 10 张卡 | **已完成**，tag `cards-20`（`75f85a8`）。30 → 20 张 |
| 14 Prettier | **已完成**，tag `prettier-format`（`d86565a`）。`index.html` 13,442 行；57/0 门禁；几何零差异 |
| 15 播放历史 | **已完成**，tag `play-history`（`37500b9`）。SMTC → 最近播放 / albumwall / playtime |
| 16 健壮性 | **代码完成**，tag `robustness`（`8736b04`）；单实例 / 退出确认 / 捕获重试与恢复。待人工验收：双开、锁屏 30s、RDP、125%/150% |
| 23 天气 N/K + AQI | **已完成**，tag `weather-aqi`（`fd0fb5a`） |
| 24 股票 H/M/W/L | **已完成**，tag `stock-card`。腾讯行情 + 分时；自选切换；红涨绿跌 |
| 25 磁盘 S/M | **已完成**，tag `disk-card`。容量与读写；S 看系统盘，M 看前 4 块盘 |
| 26 Recent 封面 | **已完成**，tag `music-cover`。原生缩到 128px JPEG；暂停也补封面；最近 120 条保留封面 |

下一步 20（性能卡信息增强）。12c（删旧键）等下一个发布周期；容器查询只给新卡用。

## 接手后的第一步（不要跳）

```powershell
git tag                      # 应包含 state-v1、cards-20、prettier-format
git status --short           # 应为空（previews/ 下未跟踪截图可忽略）
npm run check:core           # 期望：57 组、0 失败、约 3 秒
npm run format:check         # 期望：All matched files use Prettier code style
```

01–13、12a、12b、Prettier 都已完成，**不要重做**。

## 接下来做什么

下一步是 **20 性能卡信息增强**。可选：

- **12c**：下一个发布周期后删除 11 个旧键与 `baros-board-layouts`（先删 `baros-state-v1` 可回滚）；
- **新增卡片**：直接用 `@container` 写，旧卡不动；不要为 3 张卡做全量容器查询迁移；
- **播放历史**：SMTC 切歌落盘，可激活 albumwall / playtime，并让“最近播放”从假数据变真；
- **容器查询全量迁移**：只有在新增尺寸或再加 8 张以上卡时才划算。

## 必读文件

- `AGENTS.md` — 项目结构、命令、不可破坏的约束
- `TASKS/00-ROADMAP.md` — 批次与状态
- `TASKS/NIGHT-RUN.md` — 夜间顺序、gate 组合、停止规则、晨检
- `TASKS/08-card-registry.md`、`09-auto-scene.md`、`TASKS/NEXT.md`

## 命令

```powershell
npm run dev                       # 本地预览
node validate-size-typography.mjs # 排版
node validate-interface-review.mjs
node validate-optics.mjs          # 玻璃
node validate-dock-glass.mjs
node validate-state.mjs           # 状态读写 / 导出导入
node validate-auto-scene.mjs      # 自动场景
npm run check:core                # 20 张卡 × 各自尺寸 = 57 组
npm run format                    # Prettier 写入
npm run format:check              # 只检查
pwsh native/build-native.ps1      # 原生构建（会拷贝 index.html）
```

验证脚本依赖 `playwright-core`（已在 `node_modules`，1.64.1），Chrome 固定路径 `C:/Program Files/Google/Chrome/Application/chrome.exe`。

## 不可破坏的约束

1. 玻璃契约：`.glass-warp` 是卡片的直接子层；壁纸必须画在页面内；壁纸与 `.glass-warp` 之间不能有 `filter / transform / opacity<1 / isolation / contain:paint`；滤镜链与 `paintGlassBorders` 公式不动。
2. 数据真伪必须可见：`DEMO / LIVE / OFFLINE / ERROR` 与 `data-agent-source` 不从 DOM 删除。
3. 只改根 `index.html`；`dist/`、`native/build/*/content/` 是构建副本，不手改。
4. 一次一张任务卡，改前提交、改后跑 gate。
5. 不做玻璃对比度保险（不加垫底、不加 `text-shadow`、不强制底色）。

## 已知坑（都是实际踩过的）

1. **`tier` 只隐藏、不显示**。自检断言 `.tier-off` 类，不要断言 `computed display`。
2. **卡片尺寸各不相同**：`agents` 聚合卡是 S/M/X/XL（没有 L/T）；`kimi/cursor/dsh` 单卡只有 H/V；`hardware` 是 S/M/X/XL。测错尺寸会得到假的“失败”。
3. **hardware 实际生效的是 `.hw2-*`**；`.hardware-*` 是已被覆盖的死模板。
4. **`.agents-numbers` 必须保留 `data-tier="3"`**，否则聚合卡 S/M 的文本量从 8/10 弹回 14/22。
5. **已 Prettier 格式化**（13,442 行）：改动前先 `npm run format:check`，改完 `npm run format`；不要手写 2KB 长行。行尾由 `.gitattributes` 强制 LF。
6. **验证脚本硬编码 Chrome 路径**；`playwright-core` 与 `prettier` 都已写进 `package.json`。
7. **玻璃背景不能移到原生层**：`backdrop-filter` 采样不到下层窗口，磨砂内容会消失。

## 验收与提交

- 每步 gate 通过再提交，只 `git add` 该步涉及的文件；
- 提交信息与 tag 名在对应任务卡里；
- 截图产物要么丢弃，要么单独 `chore: ... previews`，不要混进代码提交；
- 结束把结果写进 `TASKS/runs/2026-10-28-night.md`（或当天日期）。

## 白天再做的事（不要在夜间无人时做）

- 12c 删旧键：等下一个发布周期，先确认 `baros-state-v1` 稳定；
- 新卡用 `@container` 写，旧卡不动；全量迁移只在新增尺寸或再加 8 张卡时考虑；
- 播放历史落盘（SMTC → 本地 JSON）：可让 albumwall / playtime 从演示变真；
- 自动场景、卡片分级：产品决策。
