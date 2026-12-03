# BAR/OS · 长条副屏组件系统

> 新接手的 Agent：先读根目录 `HANDOFF.md`（当前状态、下一步、已知坑），再读本文件。

面向 2560×720 横条副屏的桌面看板。前端是**一个文件** `index.html`（Prettier 后约 13,400 行，CSS / 结构 / 脚本全部内联），外层是 .NET Framework 4.5 + WPF + WebView2 的 Windows 壳（`native/src`）。原生版默认显示 B 方向「场景画布」。

## 目录

| 路径 | 说明 |
| --- | --- |
| `index.html` | 唯一前端源文件（改这里） |
| `assets/` | 玻璃位移图、应用图标 |
| `data/` | `agent-usage.json`（用量/项目快照）、`dock-apps.json`、`dock-icons.js` |
| `collectors/` | 本机 Kimi / Cursor / DSH 会话与图标采集 |
| `native/` | WPF 壳源码、WebView2 与硬件 SDK、`build-native.ps1` |
| `previews/`、`test-results/` | 验证截图与日志（生成物，可覆盖） |
| `validate-*.mjs` | Playwright 验证脚本（约 40 个，各自独立） |
| `TASKS/` | 逐批执行的改动任务卡 |
| `CARD-DESIGN-SPEC.md` | 卡片 UI 设计规范（新卡/改卡**强制对照**） |

## 命令

```powershell
npm run dev                                  # 本地预览（带 /api 桥）
npm run check:design                         # 排版/布局完整门禁（推荐）
node validate-card-system.mjs                # 全卡重叠/裁切/溢出/字号一致性
node validate-size-typography.mjs            # 排版自适应
node validate-interface-review.mjs           # 可访问性 / 截断 / 对比度
node validate-optics.mjs                     # 玻璃折射
node validate-appearance.mjs                 # 主题外观
node validate-dock-glass.mjs                 # Dock 玻璃
node make-card-preview.mjs <id> <size...>    # 出卡片排版图（改卡/新卡前先跑，发给用户确认）
pwsh native/build-native.ps1                 # 构建原生版（会拷贝 index.html）
```

验证脚本依赖 `playwright-core`（已在 `node_modules`，未写入 `package.json`），Chrome 路径固定为 `C:/Program Files/Google/Chrome/Application/chrome.exe`。脚本运行会覆盖 `previews/<主题>/` 与 `test-results/`。

## 不可破坏的约束

1. **玻璃契约**：
   - `.glass-warp` 必须是 `.widget-card` 的直接绝对定位子层，不得包 wrapper；
   - 壁纸必须画在**页面内**（背景图 / canvas / img），不得移到原生层——`backdrop-filter` 采样不到下层原生窗口；
   - 壁纸与 `.glass-warp` 之间禁止出现 `filter`、`opacity<1`、`transform`、`will-change`、`contain:paint`、`isolation:isolate`；
   - `createGlassFilter` 的滤镜链、`assets/liquid-*`、`paintGlassBorders` 的公式保持不变；
   - 不得为“性能”私自降低 `--glass-blur` 或去掉 sheen（那是改设计）。
2. **只改根 `index.html`**。`dist/`、`native/build/app/content/`、`native/build/BAROS-Windows-x64/content/` 是构建副本，不要手工同步。
3. **数据真伪必须可见**：`DEMO / LIVE / OFFLINE / ERROR` 标注与 `data-agent-source` 不得从 DOM 删除；小尺寸下被既有尺寸规则隐藏属于现状，不要强行显示，也不要新增隐藏条件。
4. **一次只执行一张任务卡**；改前先提交，改后必须跑验收脚本。
5. 不以“看起来没问题”作为验收依据，以脚本输出与截图为依据。
6. **不做玻璃对比度保险**（2026-10-28 决定）：不在文字下垫半透明底色、不加 `text-shadow`、不为对比度强制提高玻璃底色。液态玻璃观感优先；对比度只通过语义文字色解决，剩余风险作为已知限制记录，不得用改观感的方式兜底。
7. **排版变更规定（强制）**：
   - 字号只允许六档：`14 / 16 / 20 / 22 / 26 / 34`；卡片标题常规尺寸 22px，U/H/V 小卡 16px；
   - 不允许单卡自动缩字；放不下时改布局、改尺寸或删信息，不能降字号；
   - 改任何字号、行高、间距、卡片尺寸后，必须同时重新检查该卡内容高度和卡片跨度；
   - 完成前必须跑 `npm run check:design`（格式 + 核心矩阵 + 全卡排版/重叠/裁切/溢出）；
   - 新增卡片先用内容最大高度反推行数，不允许先画格子再硬塞文字。
8. **卡片设计规范（强制）**：新设计或修改任何卡片前，**必须先通读 `CARD-DESIGN-SPEC.md` 并逐条对照**（网格、六档字号、间距、圆角、玻璃契约、颜色层级、数据驱动、验收）。凡新卡/改卡未对照该规范即提交，视为失败。
9. **排版图先行（强制）**：调整卡片布局或新增卡片时，**动手改 `index.html` 之前**先用 `node make-card-preview.mjs <cardId> [size...]` 出真实渲染截图（`previews/card-preview/`），把排版图发给用户确认后再实现；新布局提案另写独立 HTML 线框图截成 PNG。流程见 `CARD-DESIGN-SPEC.md` §9。

## 当前任务

- 交接快照、下一步与已知坑：`HANDOFF.md`
- 批次进度：`TASKS/00-ROADMAP.md`
- 已完成：01–13、12a/12b、Prettier（20 张卡）
- 下一步：无必须项；12c 等下个发布周期，新卡用 `@container`
- 快速门禁：`npm run check:core`（57 组、约 3 秒）；格式化 `npm run format:check`
