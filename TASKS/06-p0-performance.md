# 任务 06 · P0 性能三连（夜间可无人执行）

- 状态：待执行（夜间）
- 前提：05 已完成并打 tag `density-05`；`git status` 干净；04b/04c/05 全部收尾
- 涉及文件：`index.html`
- 原则：每步单独提交 + tag；任何一步 gate 失败就回滚并停止，不要连续试错

## 0. 夜间规约

1. 开工前：`git status --short` 必须为空；`git tag` 里应能看到 `density-05`。
2. 每步做完：跑对应 gate → 通过 → `git add index.html` → commit → tag。
3. 失败：`git checkout -- index.html`，把失败输出写进 `TASKS/runs/2026-10-28-night.md`，然后**停止**。
4. 禁止改：玻璃滤镜链（`createGlassFilter`）、`assets/liquid-*`、捕获管线（`DesktopCapture.cs`）、`data/*.json`、`native/*`。
5. 不跑 `npm install`，不联网。

## A. 原生壳键盘守卫（零视觉风险）

**问题**：全局 keydown 里 `1/2/3` 无条件 `setDesign`。原生壳只显示 scenes，按 1 后 `currentDesign` 变成 `pulse`，方向键/滑动不再切场景（页面看起来没变，功能静默失效）。

**改法**：在 `index.html` 的全局 keydown 中，把 1/2/3 分支加上原生判断：

```js
if (!NATIVE_SHELL && ['1','2','3'].includes(e.key)) setDesign(['pulse','scenes','channels'][+e.key-1]);
```

`ArrowLeft / ArrowRight` 保持原样（原生要靠它切场景）。

**验收**（headless，`?shell=1` + webview stub）：

```js
await page.addInitScript(() => { window.chrome = { webview: { postMessage(){}, addEventListener(){} } }; });
// 打开 index.html?shell=1
await page.keyboard.press('1');
currentDesign === 'scenes';                 // 仍停在 scenes
await page.keyboard.press('ArrowRight');
activeScene 发生变化;                        // 方向键仍能切场景
// 普通模式打开：按 1 后 currentDesign === 'pulse'
```

**提交**：`perf p0a: guard design shortcuts in native shell`，tag `perf-p0a`。

## B. 定时器可见性门控（零视觉风险）

**问题**：音乐卡每秒（演示）/每 250ms（原生）全量重绘；网络假数据 1.5s、微休息 1s、时钟 1s 也在隐藏状态下继续跑。

**改法**：

1. 加一个判断：
   ```js
   const isOnScreen = el => !!el && el.offsetParent !== null;
   ```
2. 演示音乐 1s 与原生 250ms 两个 `setInterval`：
   - 开头 `if (document.hidden) return;`
   - 只对 `isOnScreen(card)` 的卡调用 `renderMusicPlayer / renderMusicPlayback`。
3. `initNetworkCard` 的 1500ms、`initMicroBreakCard` 的 1000ms：同样加 `document.hidden` 与可见性判断。
4. 时钟 `setInterval(tick, 1000)`：`if (document.hidden) return;`。

不要改 `renderMusicPlayer` 的内部结构，只减少调用次数。

**验收**：

```js
// 计数包装
await page.evaluate(() => { window.__n = 0; const o = renderMusicPlayer; window.renderMusicPlayer = (...a) => { window.__n++; return o(...a); }; });
setDesign('pulse'); 等 3s;  __n === 0;
setDesign('scenes'); 等 2s; __n > 0;
```

外加四个验证脚本通过。

**提交**：`perf p0b: gate timers by visibility`，tag `perf-p0b`。

## C. 玻璃指针 rAF + rect 缓存（唯一有视觉风险，放最后）

**问题**：`mountLiquidGlass` 的 `pointermove` 每次都 `getBoundingClientRect()`，并写两处 `style.background`，高频触发 layout/style。

**改法**：

- 在 `pointerenter` 与 `ResizeObserver` 回调里缓存 `card.getBoundingClientRect()`；
- `pointermove` 里只用缓存 rect 计算 offset，`requestAnimationFrame` 合并，一帧最多写一次；
- **`paintGlassBorders` 的公式、角度、stop 百分比、两处渐变的写法完全不变**；
- `pointerleave` 时清空缓存并恢复初始边框。

**验收**：

1. `node validate-optics.mjs`、`node validate-dock-glass.mjs` 通过；
2. 悬停截图 before/after 存 `previews/perf-p0c/`（同一坐标、同一卡），供早上人工比对；
3. 页面无 error；拖动卡片无异常。

**失败即回滚**，并把这项留给白天人工看。宁可只交付 A+B。

**提交**：`perf p0c: rAF glass pointer updates`，tag `perf-p0c`。

## 报告格式

```
[06a] 完成 / 回滚
[06b] 完成 / 回滚；隐藏设计下 renderMusicPlayer 调用数 = ?
[06c] 完成 / 回滚；optics / dock-glass 结果；截图路径
gate：size-typography / interface-review / optics / dock-glass 退出码
```
