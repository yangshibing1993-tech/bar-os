# 任务 12a · 状态只读路径（不写新键、不迁移真实数据）

- 状态：待执行
- 依赖：`12-state-schema-design.md` 已定稿；HEAD `03068fa`
- 涉及文件：`index.html`、新增 `validate-state.mjs`
- **核心约束：本卡只改“读”，不改任何“写”**

## 一、目标

把现在散落的 `localStorage.getItem` 读取收进一个函数，产出规范化对象 `stateCache`；所有初始化读它。

真正的“单一根状态 + 迁移 + 导入导出”留给 12b。本卡**不创建** `baros-state-v1`，**不写**任何新键，旧键仍是唯一数据源。

## 二、为什么先只做读

- 写路径一改，就可能丢用户布局；读路径可以先证明“读出来和现在一模一样”。
- 12b 再引入 `baros-state-v1` 与双写；届时本卡已经保证迁移结果正确。
- 出问题只需 `git checkout -- index.html`，没有数据被改写。

## 三、实现

### 3.1 新增

在常量区（`BACKGROUND_KEY` 附近）加入：

```js
const STATE_WARNINGS = [];
function normalizeState(raw) { /* 逐段校验 + 默认值，见 3.2 */ }
function migrateLegacy() { /* 读旧键 → normalizeState，任何键失败只记 warning */ }
let stateCache = null;     // 启动时赋值一次
```

`migrateLegacy()` 负责这些键：

| 旧键 | 目标字段 |
| --- | --- |
| `baros-scenes-v1` | `scenes` |
| `baros-grid-layouts-v3` | `layouts` |
| `baros-system-dock-v1` | `dock` |
| `baros-card-theme-v1` | `appearance.theme` |
| `baros-liquid-glass-settings-v2` | `appearance.glass` |
| `baros-text-colors-v1` | `appearance.text` |
| `baros-typography-v1` | `appearance.typography` |
| `baros-auto-scene-v1` | `behavior.autoScene` |
| `baros-native-capture-fps-v1` | `behavior.captureFps` |
| `baros-browser-url` | `browser.url` |
| `baros-toilet-v1` / `baros-smoke-v1` | `cards.toilet` / `cards.smoke` |

`baros-custom-background-v1` **不读进来**（继续由现有背景逻辑处理）。

### 3.2 规范化规则

- 每个键单独 `try/catch`；失败 → 用现有默认值，并 `STATE_WARNINGS.push({key, error})`。
- 类型不符（例如 `scenes.order` 不是数组）→ 该段整体回默认，不半信半疑。
- 未知字段丢弃；缺省字段补默认；不改变现有默认值。
- 返回结构照 `12-state-schema-design.md` 的 v1（但没有 `schema`/`savedAt`，因为还没落盘）。

### 3.3 替换读取点

只在初始化读取处替换，**不要动写入函数**：

- `sceneState` / `sceneLayouts` 的启动读取；
- `dockState` 的启动读取；
- `initThemeSettings` / `initGlassSettings` / `initTextSettings` / `initTypography` / `initAutoScene` 的“已存值”读取；
- 快捷浏览器初始 URL；
- `initMicroBreakCard` 里 `${id}` 的当日状态读取。

写入仍然写各自旧键（`saveBoard`、`saveDock`、`applyCardTheme`、`saveGlassSettings`……）。

### 3.4 观测

测试需要看到规范化结果与警告：

```js
window.__BAROS_STATE__ = { get cache() { return stateCache }, warnings: STATE_WARNINGS };
```

仅此一处全局挂载，不加其它调试接口。

## 四、验收（`validate-state.mjs`）

用 `addInitScript` 在页面加载前写入夹具，逐条断言：

1. **空存储** → 默认场景、默认布局、主题 liquid、字号 1.15、自动场景关；
2. **完整夹具**（4 个场景、2 个自定义场景、dock 顺序、glass 参数、text 颜色、fontScale 1.3、autoScene true、toilet 计数、browser url）→ 页面状态与夹具一致；
3. **损坏键**：`baros-grid-layouts-v3 = "{bad"` → 布局回默认，其余键仍生效，`STATE_WARNINGS` 长度 ≥ 1，页面无 error；
4. **类型错误**：`scenes.order = "oops"` → 场景回默认，其余不受影响；
5. **写路径未变**：切换主题后，`baros-card-theme-v1` 仍被写入，刷新后保持；
6. `npm run check:core` 92 组 / 0 失败；
7. 默认看板截图与改动前一致（`git diff` 只应有读取替换，不改默认值）。

脚本通过退出码 0，失败 1。

## 五、禁止

- 不创建 `baros-state-v1`，不写任何新键；
- 不改任何 `save*` / `setItem` 调用；
- 不改默认值（字号、主题、玻璃参数、场景列表）；
- 不改玻璃、排版、栅格、卡片模板；
- 不删旧键，不清理 `baros-board-layouts`。

## 六、回滚

```powershell
git checkout -- index.html
Remove-Item validate-state.mjs
```

## 七、提交

```
state: normalized read path (legacy source of truth)
```

tag `state-read`。

## 八、报告

```
[12a] stateCache 覆盖键：? 个
[12a] 夹具：空 / 完整 / 损坏 / 类型错误 结果
[12a] 写路径未变：主题切换后旧键仍写入
[12a] check:core：92/0
[12a] 截图：默认看板与改动前一致
```
