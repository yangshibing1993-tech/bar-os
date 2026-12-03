# 信息密度 / 字号 / 对比度 · 执行路线

- 制定：2026-10-28
- 范围：只处理信息密度、字号、对比度；性能与工程重构另立任务
- 执行方式：一次一张任务卡，改前提交、改后跑验收

## 批次

| # | 任务卡 | 内容 | 状态 |
| --- | --- | --- | --- |
| 01 | `01-remove-zero-info.md` | 删除零信息 / 重复文本（4 处，零 CSS） | **已完成**（`9959cdc`） |
| 02 | `02-path-noise.md` | 完整路径 → 父目录/项目名 + `title` 全文；缺省文案统一 | **已完成**（`63d14ae`） |
| 03 | `03-density-tiers.md` | 机制 `data-tier` + 首批 4 张卡（agents / gpu / cpu / memory） | **已完成**（`e97b896`） |
| 03b | `03b-aggregate-disclosure.md` | 聚合 agents 渐进披露 + hardware / main 密度（music 不动） | **已完成**（`5daeccd`，tag `density-03b`） |
| 04a | `04a-font-floor.md` | token 定义 + 全局 `widget-tag` + gpu/cpu/memory/main 抬到 11px | **已完成**（`density-04a`） |
| 04b | `04b-font-floor-agents-hardware-music.md` | agents / hardware / music + 倍率收口 | **已完成**（`density-04b`） |
| 04c | `04c-font-floor-data-life.md` | 数据卡 + 生活卡：weather / worktime / network / render / shortcuts / mouse / events / apps / browser / aquarium / whack / offwork / water | **已完成**（`density-04c`） |
| 04d | `04d-font-floor-music-suite.md` | music 套件（discover / albumwall / playtime）+ 全局 tag 补到 11px | **已完成**（`density-04d`） |
| 05 | `05-text-contrast.md` | 浅色卡硬编码灰 → `--glass-text-*`；liquid 纯黑/纯白对比度审计（只报告） | **已完成**（`density-05`） |
| 06 | `06-p0-performance.md` | 原生键盘守卫 / 定时器可见性门控 / 玻璃指针 rAF | **已完成**（`perf-p0a` / `perf-p0b` / `perf-p0c`） |
| 07 | `07-fast-harness.md` | `npm run check:core` 快速门禁（单浏览器，全卡矩阵 92 组，3 秒） | **已完成**（`test-core-gate`） |
| 08 | `08-card-registry.md` | P1a：5 张卡片表 → 1 个 `CARD_REGISTRY`（不改模板/尺寸枚举） | **已完成**（`p1-card-registry`） |
| 09 | `09-auto-scene.md` | 自动场景：前台应用驱动 + 驻留 + 手动优先 | **已完成**（`auto-scene`） |
| 10 | `10-capture-pipeline.md` | 捕获管线：canvas 壁纸（Phase 1）+ 可选二进制传输（Phase 2） | **已回退**（`03068fa`，视觉不一致） |
| 11 | `11-capture-visual-verify.md` | 10 的视觉 A/B：pre-10 构建 vs 当前，三张壁纸截图 | **已完成**（判定不通过，10 已回退） |
| 12 | `12-state-schema-design.md` | 状态 schema 设计：单一根状态 + 迁移 + 导出/导入 | 设计稿，已定稿 |
| 12a | `12a-state-read.md` | 只读路径：旧键 → 规范化 `stateCache`，不写新键 | **已完成**（`state-read`） |
| 12b | `12b-state-unify.md` | 新键 `baros-state-v1` + 双写 + 导出/导入 | **已完成**（`state-v1`） |
| 13 | `13-remove-cards.md` | 删除 10 张低价值卡（30 → 20） | **已完成**（`cards-20`） |
| 14 | `TASKS/NEXT.md` | Prettier 3.9.10 格式化（无逻辑变更，几何零差异） | **已完成**（`prettier-format`） |
| 15 | `15-play-history.md` | 播放历史落盘：SMTC → 最近播放 / albumwall / playtime | **已完成**（`play-history`） |
| 16 | `16-robustness.md` | 单实例 / 退出确认 / 捕获恢复 / DPI | 代码完成（`robustness`），待人工验收 |
| 17 | `17-auto-scene-rules.md` | 自动场景映射：设置里编辑“应用 → 场景” | **已完成**（`auto-scene-rules`） |
| 18 | `18-card-tiers.md` | 卡片分级：核心 8 张 / 更多 12 张 | **已完成**（`card-tiers`） |
| 19 | `19-release.md` | v1.0.0 发布打包：README / CHANGELOG / 版本号 / zip | **已完成**（`e381187`） |
| 20 | `20-hardware-rich.md` | 性能卡信息增强：2×2 M 布局、火花线、per-core、进程归因 | 待执行 |
| 21 | `21-agents-local.md` | 智能体：本地会话日志用量 + 7 天柱/项目/占比可视化 | **已完成**（`agents-local`） |
| 22 | `22-settings-window.md` | 设置改为可拖动/缩放浮动窗口，容器查询控制字号与列数 | **已完成**（`settings-window`） |
| 23 | `23-weather-aqi.md` | 天气 N(4×4) / K(3×4) + 空气质量 | **已完成**（`weather-aqi`） |
| 24 | `24-stock-card.md` | 股票卡 H/M/W/L + 原生行情桥 + 切换交互 | **已完成**（`stock-card`） |
| 25 | `25-disk-io.md` | 磁盘卡 S/M：容量 + 实时读写 | **已完成**（`disk-card`） |
| 26 | `26-music-cover-fix.md` | 修复 Recent 偶发缺封面：原生缩图 + 补封面 + 限体积 | **已完成**（`music-cover`） |
| 32 | `32-aquarium-3d-card.md` | 三渲二整缸接入独立 `aquarium3d` 卡，保留剪纸版与存档 | **已完成**（86 组门禁 / 双卡回归通过） |

> 10/11 已闭环：捕获优化没有提升投递帧率，且改变了磨砂观感，保持回退。
> 当前优先：20（性能卡信息增强）。23、24、25、26 已完成。

> 05b（壁纸亮度自适应）已按决定取消。
> 06/07 的执行顺序、gate 组合与停止规则见 `NIGHT-RUN.md`；前提是 04b/04c/05 全部完成。

## 明确不做（已决定）

1. **不做玻璃对比度保险**：不加文字垫底、不加 `text-shadow`、不强制提高玻璃底色。
2. 不改玻璃滤镜链、不降低 `--glass-blur`、不去 sheen。
3. 不把壁纸移到原生层（会让 `backdrop-filter` 采样不到）。
4. 本路线不处理性能 P0（快捷键、定时器、捕获管线），另立任务卡。

## 已知限制（记录，不兜底）

去掉保险后，liquid 主题的文字对比度**无法在任意壁纸下保证**：当壁纸亮度落在中灰区间（约 0.35–0.55）时，浅色/深色文字都可能低于 4.5:1。

可用的手段只剩：
- 语义文字色（05）——只调整文字本身；
- 壁纸亮度自适应（05b）——在极端亮度下可救，中灰仍无解；
- 用户自选 `glass-tint`（smoke / warm）——属于用户选择，不做默认值改动。

因此审计在 liquid 下对中灰壁纸**只报告、不阻断**；若未来要求“任何壁纸都达标”，必须先重新讨论是否允许保险或强制底色。

## 依赖关系

- 03 依赖 01 完成（先减文本，再谈层级）
- 04 依赖 03（内容降到预算内，提字号才不会立刻被 auto-fit 压回）
- 05 可与 04 并行，但需 04 的 token 落地后再改色值
- 每批都需跑：`validate-size-typography` / `validate-interface-review` / `validate-optics` / `validate-dock-glass`
