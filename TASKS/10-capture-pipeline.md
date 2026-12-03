# 任务 10 · 捕获管线优化（需人工盯视觉）

- 状态：待执行（人工监督）
- 依赖：`check:core` 绿、tag `auto-scene` 存在
- 涉及文件：`index.html`（Phase 1）；`native/src/DesktopCapture.cs`（Phase 2，可选）
- 原则：**分两段做，Phase 1 先落地并测量，达标就停**

## 一、现状与问题

每帧路径：

```
DesktopCapture.cs：BitBlt → JPEG(q72) → base64 → PostWebMessageAsString("frame:data:image/jpeg;base64,…")
index.html：scheduleNativeFrame() → 在 rAF 里写 CSS 变量 --native-wallpaper
CSS：.glass-native-wallpaper{background:var(--native-wallpaper) …}
```

问题：每帧都在搬 33% 膨胀的 base64 字符串，并让浏览器重新解析一个巨大的 background-image，触发样式/绘制失效。玻璃本身没问题，是“壁纸更新方式”浪费。

## 二、Phase 1（只改 index.html，先做这一段）

目标：壁纸改为**页面内的 canvas 层**，用 `createImageBitmap` + `drawImage` 更新；旧的 CSS 变量路径保留为回退。

### 2.1 DOM 与样式

在 `#scenes` 内、`.scene-top` 之前插入：

```html
<canvas id="nativeWallpaper" class="native-wallpaper" aria-hidden="true"></canvas>
```

样式：

```css
.native-wallpaper{display:none;position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none}
.scenes.glass-native-canvas .native-wallpaper{display:block}
.scenes.glass-native-canvas .scene-top,
.scenes.glass-native-canvas .scene-body,
.scenes.glass-native-canvas .scene-bottom{position:relative;z-index:1;background:transparent}
```

不要改 `.glass-native-wallpaper` 的旧规则。

### 2.2 JS

- `initNativeShell` 收到 `frame:` 后不再直接写 CSS 变量，改为：
  - `dataURL → Blob → createImageBitmap`；
  - 在 rAF 里 `ctx.drawImage(bitmap, 0, 0)`，`bitmap.close()`；
  - 若上一帧还在解码，丢掉当前帧（`pending` 标记），避免堆积；
  - canvas 像素尺寸跟随 bitmap，CSS 尺寸保持 100%×100%。
- 加 `?capture=legacy`：走旧 `--native-wallpaper` 路径，用于回退与对比。
- 仅当 `NATIVE_SHELL && cardTheme==='liquid' && glassSettings.transparent` 时绘制（与原逻辑一致）。
- 切换主题/透明开关时清空 canvas。

### 2.3 自检（可 headless）

用 `?shell=1` + webview stub 打开页面，把 `addEventListener('message', fn)` 的回调存下来，然后喂一张 2×2 的 JPEG data URL：

- 新路径：等待两帧后 `canvas.getContext('2d').getImageData(0,0,1,1).data[3] > 0`；
- 旧路径 `?capture=legacy`：`--native-wallpaper` 非空、canvas 未绘制；
- 页面无 error；`check:core` 仍 92/0。

## 三、Phase 1 人工检查点（必须做，做完再决定是否 Phase 2）

1. `pwsh native/build-native.ps1`，运行 `BAROS.exe --debug`；
2. 桌面壁纸换成 **纯黑 / 纯白 / 彩色** 三张，各截一张看板图；
3. 对比改动前的同位置截图：磨砂、折射、边缘高光、圆角应完全一致；
4. 看 `userdata/native-render.json` 的 `actualFps`（目标 60）；
5. 拖一张卡、悬停一张卡，确认玻璃形变正常、无闪烁；
6. 打开 `?capture=legacy` 再跑一次，确认回退路径可用。

**任何一项观感不一致 → `git checkout -- index.html`，回到旧路径，不要继续 Phase 2。**

## 四、Phase 2（可选，仅在 Phase 1 仍不达标时做）

前提：Phase 1 已通过人工检查点，且 `actualFps < 55` 或 CPU 仍明显偏高。

方向：native 侧改发二进制而不是 base64 字符串。

- 优先评估 `CoreWebView2.PostSharedBufferToScript`（WebView2 SDK 支持即可）；
- JS 侧 `sharedbufferreceived` → `createImageBitmap(new Blob([buffer]))` → 同一个 canvas；
- 保留 base64 路径作为 `?capture=legacy` 的完整回退；
- 构建 + 实机验证同第三节。

若 SDK 不支持或改造过大，**停在 Phase 1**，把测量数据写进报告即可。

## 五、回归

- `npm run check:core` 92 组 / 0 失败；
- `validate-optics.mjs`、`validate-dock-glass.mjs` 通过；
- `validate-interface-review.mjs` 通过；
- `git status` 只应有 `index.html`（Phase 2 再加 native 文件）。

## 六、提交

- Phase 1：`perf: draw captured wallpaper on canvas`，tag `capture-canvas`
- Phase 2（若做）：`perf: shared-buffer capture transport`，tag `capture-shared-buffer`

## 七、报告

```
[10-P1] canvas 路径：headless 自检 通过/失败
[10-P1] legacy 回退：可用
[10-P1] 原生：actualFps = ?；三张壁纸截图路径
[10-P1] check:core / optics / dock-glass：结果
[10-P2] 是否执行：是/否；理由
```
