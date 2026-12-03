# 任务 12b · 新键 + 双写 + 导出/导入

- 状态：待执行
- 前置：`12a`（tag `state-read`）与 `13`（tag `cards-20`）都已提交，`git status` 干净
- 涉及：`index.html`、`validate-state.mjs`
- 目标：引入唯一的 `baros-state-v1`，双写一个周期；提供导出/导入

## 一、切换策略（重要）

- **读**：优先 `baros-state-v1`；不存在或损坏 → 回退 12a 的旧键迁移路径。
- **写**：新键与旧键**同时写**（双写），旧键继续保留，至少一个发布周期。
- **不删旧键**：回滚只需删除 `baros-state-v1`（或 revert 本提交）。

## 二、实现

### 2.1 常量与序列化

```js
const STATE_KEY='baros-state-v1', STATE_SCHEMA=1;
function serializeState(){
  return {
    schema: STATE_SCHEMA, app:'baros', savedAt:new Date().toISOString(),
    scenes: sceneState,
    layouts: sceneLayouts,
    dock: dockState,
    appearance: { theme: cardTheme, glass: glassSettings, text: textSettings, typography:{ scale: fontScale } },
    behavior: { autoScene: autoSceneEnabled, captureFps: Number(fpsInput?.value)||60 },
    cards: stateCache.cards || {}
  };
}
```

字段必须与 `12-state-schema-design.md` 一致；**不含背景图、不含浏览器 URL**（该卡已删除）。

### 2.2 写入

```js
let stateWriteTimer=0;
function scheduleStateWrite(){
  clearTimeout(stateWriteTimer);
  stateWriteTimer=setTimeout(()=>{
    try { localStorage.setItem(STATE_KEY, JSON.stringify(serializeState())); }
    catch(e){ STATE_WARNINGS.push({key:STATE_KEY,error:String(e)}); }
  }, 300);
}
```

调用点：`saveBoard`、`saveDock`、`applyCardTheme`、`saveGlassSettings`、`saveTextSettings`、（字号保存）、自动场景开关、微休息计时保存。**保留原有写旧键的语句**。

另外在 `visibilitychange`（隐藏时）与 `beforeunload` 立即刷一次，避免 300ms 内关窗丢写。

### 2.3 读取

- 启动时先 `JSON.parse(localStorage.getItem(STATE_KEY))`：
  - `schema===1` → `normalizeState()` 后作为 `stateCache`；
  - 否则走 12a 的 `migrateLegacy()`。
- 迁移成功后**立即写一次新键**（这就是“首次迁移”），旧键不动。
- 新键损坏 → 回退旧键，记 warning，不覆盖新键（留给用户导出排查）。

### 2.4 导出 / 导入 UI

放在「看板设置」里，两个按钮 + 一个隐藏 file input：

- **导出**：`Blob` 下载 `baros-state-YYYYMMDD-HHmm.json`；
  - 内容 = `serializeState()`；
  - 断言不含 `background`，不含任何 `url`/`path` 字段（浏览卡已删，仍要兜底删除）；
  - 体积预期 < 100KB。
- **导入**：
  1. 读文件，`>1MB` 拒绝；
  2. `JSON.parse` 失败 → 提示“文件无法解析”；
  3. `schema !== 1` → 提示“版本不支持”；
  4. `confirm` 显示摘要：场景数、卡片数、主题、字号；
  5. 备份当前新键到 `baros-state-backup-<ISO>`（只留最近 2 份）；
  6. 写入导入内容 → `location.reload()`。
- **恢复默认**：二次 `confirm` → 备份 → 删除 `STATE_KEY` → reload（旧键保留，可回滚）。

## 三、验收（扩展 `validate-state.mjs`）

1. 切换主题后：`baros-state-v1` 存在，`schema===1`，且内容与旧键一致；
2. 新键优先：把旧键改成非法值、保留新键，reload 后界面仍按新键；
3. 新键损坏：`baros-state-v1="{bad"`，reload 后回退旧键，`STATE_WARNINGS` 有记录，页面无 error；
4. 导出：`page.waitForEvent('download')` 读取 JSON，断言无 `background`、无 `url`/`path`；
5. 导入：写入一个改过主题/字号的夹具 → reload 后生效；
6. 写失败：mock `localStorage.setItem` 抛异常 → 旧键不被破坏，warning 记录；
7. `npm run check:core`：20 张卡、0 失败；
8. 四个旧脚本（size / interface / optics / dock-glass）退出码 0。

> headless 下 `confirm` 默认被自动关闭，测试里要 `page.on('dialog', d => d.accept())`。

## 四、禁止

- 不删除任何旧键；
- 不把背景图或 URL 写进导出；
- 不改玻璃、排版、卡片模板、栅格；
- 不在没有备份的情况下覆盖状态。

## 五、回滚

- 运行时：删除 `baros-state-v1`，旧键仍是完整数据源；
- 代码：`git revert` 本提交即可。

## 六、提交

```
feat: unify persisted state (v1) with export/import
```

tag `state-v1`。

## 七、报告

```
[12b] 新键写入：切换主题后存在 / schema=1
[12b] 读取优先级：新键 > 旧键；损坏回退
[12b] 导出：无背景/无 url/path，体积 ?KB
[12b] 导入：夹具生效；备份键已写
[12b] check:core：20 卡 / 0 失败
[12b] 四脚本：0/0/0/0
```
