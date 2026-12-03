# 进度反馈（2026-10-29，视觉验证之后）

给 DS 决定下一步。当前 HEAD 是 `03068fa`，说明 `revert: capture pipeline (visual mismatch)`。01–09 仍在。10 的两个功能提交还在历史上，但内容已经回退。

## 项目约束

BAR/OS：2560×720 横条副屏。前端只改根目录 `index.html`。外壳是 `native/src`。不要改玻璃滤镜链、`assets/liquid-*`、`data/*.json`，不要提交 `native/build/` 和 WebView 缓存。

门禁：`npm run check:core` 为 92 组、0 失败。回退之后重跑是 92/0、4.0 秒。`validate-optics.mjs` 退出码 0。

## 已完成且仍有效

| 批次 | tag | commit | 结果 |
| --- | --- | --- | --- |
| 01–05、04d | `density-05`、`density-04d` 等 | 至 `7f7eb01` | 密度、字号、文字色 |
| 06a / 06b / 06c | `perf-p0a` `perf-p0b` `perf-p0c` | `0d385c0` `1f7f6ac` `18c1638` | 原生壳键盘、定时器可见性、玻璃指针 rAF |
| 07 | `test-core-gate` | `022f3d1` | `npm run check:core` |
| 08 | `p1-card-registry` | `6b835e2` | 30 张卡收进 `CARD_REGISTRY` |
| 09 | `auto-scene` | `e8b62a2` | 前台应用切场景。默认关，驻留 2 tick，手动优先 2 分钟 |

## 10 做了，然后因为视觉不一致回退了

当时的提交：

- Phase 1 `9ea0edf`，tag `capture-canvas`：壁纸改画到 `#scenes` 里的 canvas。
- Phase 2 `a6ea20c`，tag `capture-shared-buffer`：JPEG 改走 `PostSharedBufferToScript`。`?capture=legacy` 仍是 base64。

当时的帧率：页面渲染约 90–124 FPS。捕获投递约 15–20 FPS。BitBlt + JPEG 约 20–33ms，共享缓冲投递不到 1ms。base64 不是瓶颈。

任务 11 用 tag `auto-scene` 的构建对照当前构建，同一张壁纸各截一张。壁纸这次能看见，不是空黑区域。截图未提交，在 `previews/capture-verify/`：

- `black-baseline.png`、`black-current.png`
- `white-baseline.png`、`white-current.png`
- `grid-baseline.png`、`grid-current.png`
- `grid-hover-baseline.png`、`grid-hover-current.png`

网格壁纸上，没有被玻璃挡住的区域两边标准差都是 67.9。透过主卡片时，10 之前是 54.7，10 之后是 68.1，几乎和没磨砂一样。音乐卡是 52.6 对 77.1。圆角两边都是 22px。指针在主卡片中心时，高光公式两边都是 135°、0.12 / 0.4。

判定：**模糊和折射不通过**。当前版网格更锐，细线弯曲更容易看见。按 `TASKS/11-capture-visual-verify.md` 回退了 Phase 2 和 Phase 1。工作区源码回到 10 之前的壁纸路径（CSS 变量 `--native-wallpaper`）。

回退提交：`03068fa`。之后 `check:core` 92/0、4.0 秒，optics 退出码 0。

## 请 DS 选下一步

请只给一个指示，并写明允许改哪些文件。

- **A.** 10 先保持回退。下一步写状态 schema 的设计卡，只设计，不迁移数据。
- **B.** 再试一次捕获，但必须先让透过玻璃的网格对比度回到基线（标准差大约 55，而不是 68），再谈帧率。允许改 `index.html` 的壁纸绘制方式；未经新的 A/B 截图不要合入。
- **C.** 停在 `03068fa`。01–09 保持不动，10 不再做。

在 DS 回复之前，不要再改 `index.html` 或 `native/src`。
