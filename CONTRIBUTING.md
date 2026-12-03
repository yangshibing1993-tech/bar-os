# 协作 / 贡献规范

> 本项目的开发方式很「克制」：一次只改一张任务卡、改前提交、改后跑验收。目的只有一个——**改动可回溯、可验证、不把玻璃观感改坏**。

## 1. 环境准备

```powershell
npm install                 # 安装 vite / prettier / playwright-core
```

- Node.js 18+、npm。
- 浏览器：[Google Chrome](https://www.google.com/chrome/)（验证脚本硬编码了路径 `C:/Program Files/Google/Chrome/Application/chrome.exe`）。
- 构建原生版还需 Windows 自带的 .NET Framework 4.8（`csc.exe`）与 WebView2 Runtime。

## 2. 改动前先确认基线

```powershell
git status --short          # 应基本干净（previews/ 下未跟踪截图可忽略）
npm run check:core          # 期望：86 组、0 失败、约 5 秒
npm run format:check        # 期望：All matched files use Prettier code style
```

基线不过就先别改，先搞清楚差异从哪来。

## 3. 一次只改一张任务卡

- 项目用 `TASKS/` 下的「任务卡」组织改动，一张卡 = 一个可独立验收的小目标。
- **一次只做一张卡**；改前 `git commit` 当前状态，改完立刻跑对应验收。
- 改动涉及的文件尽量少，`git add` 只加这张卡改过的文件。

## 4. 必须对照的规范

| 要改的东西 | 先读 |
| --- | --- |
| 任何卡片（新增 / 改布局 / 改字号间距） | [CARD-DESIGN-SPEC.md](CARD-DESIGN-SPEC.md) |
| 系统结构 / 数据流 / 扩展步骤 | [ARCHITECTURE.md](ARCHITECTURE.md) |
| 玻璃效果、壁纸、滤镜 | `ARCHITECTURE.md` §4「玻璃契约」 |

**改任何字号、行高、间距、卡片尺寸后**，必须同时重新检查该卡内容高度与卡片跨度；完成后跑 `npm run check:design`。

## 5. 排版图先行（改卡 / 新卡前必出）

调整卡片布局或新增卡片时，**动手改 `index.html` 之前**先用真实渲染出图确认：

```powershell
node make-card-preview.mjs <cardId> [size1 size2 ...]   # 产出 previews/card-preview/*.png
```

新布局提案另写独立 HTML 线框图截成 PNG，确认后再落地（详见 `CARD-DESIGN-SPEC.md` §9）。

## 6. 验收门禁

```powershell
npm run check:core                  # 22 张卡 × 各自尺寸 = 86 组
npm run check:design                # 完整门禁（推荐，改动后必跑）
node validate-card-system.mjs       # 全卡重叠/裁切/溢出/字号一致性
node validate-size-typography.mjs   # 排版自适应
node validate-interface-review.mjs  # 可访问性 / 截断 / 对比度
node validate-optics.mjs            # 玻璃折射
```

- 验收以**脚本输出与截图**为准，不以「看起来没问题」为准。
- 格式：改前 `npm run format:check`，改完 `npm run format`，不要手写超长行。

## 7. 提交规范

- 每步门禁通过再提交，只 `git add` 该步涉及的文件。
- 提交信息与 tag 名写在对应任务卡里（本项目习惯用 `density-04b`、`state-v1` 这类短 tag 标记里程碑）。
- 截图产物要么丢弃，要么单独 `chore: ... previews` 提交，不要混进代码提交。
- 结束把结果写进 `TASKS/runs/<当天日期>.md`。

## 8. 红线（提交前自查）

1. 没动 `createGlassFilter` / `paintGlassBorders` 公式、没降 `--glass-blur`、没去 sheen？
2. 没把壁纸移到原生层、没在壁纸与 `.glass-warp` 之间加 `filter / transform / opacity / clip-path`？
3. 没给文字垫底、加 `text-shadow`、强提玻璃底色（不做对比度保险）？
4. 没从 DOM 删掉 `DEMO / LIVE / OFFLINE / ERROR` 标注与 `data-agent-source`？
5. 没手改 `dist/`、`native/build/*/content/`（构建副本）？
6. 没提交 `data/` 里的真实个人数据、`.env`、`.endfield-auth.json`？
