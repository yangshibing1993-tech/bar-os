# 任务 09 · 自动场景（把死开关变成真功能）

- 状态：待执行
- 依赖：无（可在 08 之前或之后做）
- 涉及文件：`index.html`、新增 `validate-auto-scene.mjs`
- 目标：根据前台应用自动切换场景；保留手动选择的优先权

## 一、现状

- `#autoSwitch` 现在只切换 `.off` 类并弹一句“预留功能”，没有任何行为。
- 原生每 2 秒调用一次 `applyIntegrationPayload(payload)`，`payload.focusApp` 是前台应用的 dock id（`blender` / `cursor` / `wecom` / `qqmusic` / `kimi` / `wechat` / `tabbit` / `explorer`）。
- 已有映射：`TASK_SCENE_APPS = { code:'cursor', render:'blender', chat:'wecom', music:'qqmusic' }`。
- `setScene(k)` 负责切换并保存布局；`boardEditing` 表示是否在编辑布局。

## 二、行为规则（按顺序判断）

1. **默认关闭**，状态持久化到 `baros-auto-scene-v1`（`safeStorage`）。
2. 开启后，每次 `applyIntegrationPayload`：
   - `boardEditing` 为真 → 不切；
   - `document.hidden` → 不切；
   - 没有 `payload.focusApp` → 重置候选，不切；
   - **手动优先**：如果用户最近手动点过场景，且前台应用没变，不切（见第 4 条）；
   - 把 `focusApp` 映射成场景 id（`blender→render`、`cursor→code`、`wecom/wechat→chat`、`qqmusic→music`）；
   - 目标场景不存在（用户删过）→ 不切；
   - **驻留 2 个 tick（约 4 秒）**才切，避免 Alt-Tab 抖动；
   - 目标就是当前场景 → 不切。
3. 自动切换**静默**，不弹 toast（`setScene` 加一个 `{silent:true}`）。
4. **手动覆盖**：用户点击场景 tab 时记录 `manualApp = 当前 focusApp` 与时间；在同一个应用内 2 分钟内不自动切；一旦前台应用变化，覆盖自动解除。
5. 关闭自动场景时清空候选与手动覆盖状态。
6. 网页版（没有 `window.chrome.webview`）允许打开开关，但只提示“自动场景需要原生版”，不执行切换。

## 三、实现点

- 在 `setScene(k)` 增加第二参数 `opts = {}`：
  - `opts.silent` → 不弹“场景 · …”toast；
  - `opts.manual` → 记录手动覆盖（`manualApp` / `manualAt`）。
- `renderSceneTabs()` 里 tab 的 `onclick` 改为 `setScene(id, { manual: true })`。
- 新增 `autoScene` 状态与 `maybeAutoScene(payload)`，在 `applyIntegrationPayload` 末尾调用。
- 新增反向映射（只包含已存在的场景）：
  ```js
  const APP_SCENES = { cursor:'code', blender:'render', wecom:'chat', wechat:'chat', qqmusic:'music' };
  ```
- `#autoSwitch` 的点击逻辑改为：翻转开关 → 持久化 → 更新 `aria-pressed` / `aria-label` / `.off` 类 → 开启时提示一次（原生）或“需要原生版”（网页）。
- 去掉按钮 title 里的“预留功能”。

## 四、边界

- 不要自动切到用户删除/重命名过的场景；`sceneState.order` 里没有就跳过。
- 不要在编辑布局、拖拽、弹窗打开时切场景。
- 自动切换只调用现有 `setScene`，不新增布局逻辑。
- 不改玻璃、不改字号、不改 tier。

## 五、验收（`validate-auto-scene.mjs`）

用 `?shell=1` + `window.chrome.webview` stub 打开页面，逐条断言：

1. 开启自动场景后，连续两次 `applyIntegrationPayload({focusApp:'blender'})` → `activeScene === 'render'`；
2. 切到 `cursor` 两次 → `activeScene === 'code'`；
3. 手动点 `music` tab 后，继续用 `cursor` 发 3 次 payload → 仍是 `music`（手动优先）；
4. 前台改成 `wecom` 两次 → `activeScene === 'chat'`（应用变化解除覆盖）；
5. `boardEditing = true` 时发 `blender` 两次 → 不切；
6. 关闭开关后发 `cursor` 两次 → 不切；
7. 刷新后开关状态保持（localStorage）；
8. 没有页面错误。

脚本失败退出码 1，通过 0。

## 六、回归

- `npm run check:core` 必须仍为 92 组 / 0 失败；
- `validate-optics.mjs`、`validate-dock-glass.mjs` 通过（确认没碰玻璃）；
- `git status` 只应有 `index.html` 与新脚本。

## 七、提交

```
feat: auto scene by foreground app
```

tag `auto-scene`。

## 八、报告

```
[09] 开关持久化：是/否
[09] 映射：render/code/chat/music 命中情况
[09] 驻留 2 tick：验证结果
[09] 手动覆盖与解除：验证结果
[09] 编辑态/关闭态：不切
[09] check:core / optics / dock-glass 结果
```
