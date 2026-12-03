# 任务 17 · 自动场景映射（可配置“应用 → 场景”）

- 状态：待执行
- 前置：`robustness`、`play-history` 已提交；工作区干净
- 涉及：`index.html`、`validate-auto-scene.mjs`、`validate-state.mjs`
- 目标：把写死的 4 条映射改成设置里可增删改的规则，存进 `baros-state-v1`

## 一、现状

```js
const APP_SCENES = { cursor:'code', blender:'render', wecom:'chat', wechat:'chat', qqmusic:'music' };
```

`maybeAutoScene()` 只认这 5 个键；自动场景开关在场景头部，设置面板里没有规则编辑。

## 二、数据

### 2.1 结构

`state.behavior.autoSceneRules`：

```json
{ "cursor": "code", "blender": "render", "wecom": "chat", "wechat": "chat", "qqmusic": "music" }
```

- 键是 dock 应用 id（必须在 `DOCK_APPS` 里）；
- 值是场景 id（必须在 `sceneState.order` 里）；
- 一个应用只能映射一个场景；多个应用可以映射同一场景。

### 2.2 状态层

- `emptyState().behavior` 增加 `autoSceneRules`，默认值就是上面 5 条；
- `normalizeState()` 校验：丢弃不存在的 app、不存在的 scene、非字符串值；结果为空对象也接受（表示“没有规则”）；
- `serializeState()` 的 `behavior` 带上 `autoSceneRules`；
- 导入/导出自动包含（属于配置）。

### 2.3 运行时

- 把 `APP_SCENES` 改为 `let autoSceneRules = {...默认}`；
- 启动时 `autoSceneRules = { ...stateCache.behavior.autoSceneRules }`；
- `maybeAutoScene` 里 `const scene = autoSceneRules[app]`；
- 规则改动后立即 `scheduleStateWrite()`，不需要重载。

## 三、设置界面

在 `#boardSettings` 里、`配置` 组之后插入一组：

```html
<div class="scene-settings-group" id="autoSceneRulesGroup">
  <h3>自动场景规则</h3>
  <p class="scene-settings-note">前台应用停留约 4 秒后切换；手动选场景优先 2 分钟。仅原生版生效。</p>
  <div id="autoSceneRulesList"></div>
  <div class="auto-scene-add">
    <select id="autoSceneAppSelect"></select>
    <select id="autoSceneSceneSelect"></select>
    <button class="board-edit-btn" id="autoSceneAddRule" type="button">添加</button>
  </div>
  <button class="board-edit-btn" id="autoSceneResetRules" type="button">恢复默认规则</button>
</div>
```

交互：

- 每行：应用名（`DOCK_APPS[app].name`）+ 场景下拉 + 删除 `×`；
- 下拉选项来自 `DOCK_APPS` 与 `sceneState.order`；
- 添加：只列出尚未配置的应用；重复添加同一个 app 视为改映射；
- 修改/删除/添加/恢复默认 → 立即写 `stateCache.behavior.autoSceneRules` + `scheduleStateWrite()`；
- 规则为空时显示“未配置，自动场景不会切换”；
- 样式复用 `.glass-mode-select` / `.board-edit-btn`，行高紧凑，面板 366px 内不溢出。

## 四、不可破坏

- 驻留 2 tick（约 4 秒）不变；
- 手动选择优先 2 分钟、应用变化解除覆盖，不变；
- 编辑布局、页面隐藏时不切，不变；
- 没有 `focusApp` / 规则未命中 / 目标场景被删 → 不切；
- 非原生版不执行切换，但规则仍可编辑。

## 五、测试

### `validate-auto-scene.mjs` 扩展

1. 默认规则：`blender` 两次 → `render`；
2. 改映射：设置里把 `cursor` 改成 `chat`，`cursor` 两次 → `chat`；
3. 新规则：添加 `explorer → render`，`explorer` 两次 → `render`；
4. 删除规则：删掉 `cursor`，`cursor` 两次 → 不切；
5. 恢复默认：按钮点击后规则回到 5 条；
6. reload 后规则仍在；
7. 手动覆盖、编辑态、关闭态的原断言全部仍通过。

### `validate-state.mjs` 扩展

8. `autoSceneRules` 导出/导入往返一致；
9. 非法 app / 非法 scene 被过滤，其余保留；
10. 缺失字段 → 默认 5 条。

## 六、回归

- `npm run check:core` 57/0；
- `npm run format:check` 通过；
- 不新增卡片、不改玻璃/排版/栅格。

## 七、提交

```
feat: configurable auto-scene rules
```

tag `auto-scene-rules`。

## 八、报告

```
[17] 默认规则：5 条
[17] 改映射 / 新增 / 删除 / 重置：通过?
[17] reload 持久化：通过?
[17] 非法规则过滤：通过?
[17] check:core / format:check：?
```
