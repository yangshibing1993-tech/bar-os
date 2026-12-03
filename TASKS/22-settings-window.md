# 任务 22 · 设置改为可缩放独立窗口

- 状态：待执行
- 前置：`font-stability` 已提交
- 涉及：`index.html`、可选 `validate-settings-window.mjs`
- 目标：设置不再挤在 366px 侧栏里，变成可拖动、可缩放、字体随宽度缩放的浮动窗口

## 一、现状

`#boardSettings` 是 `position:absolute; width:366px; max-height:480px; overflow-y:auto` 的侧栏，所有分组竖排。控制项多、字号固定 10–11px，所以拥挤且容易错位。

## 二、目标形态

- 浮动窗口，默认 **820×640**，居中；
- 可拖动（标题栏）、可缩放（右下角），最小 **560×460**，最大 `94vw × 92vh`；
- 宽度变化时**字号与列数一起变**，排版不重叠；
- 背景遮罩，点击遮罩、按 Esc、点关闭都能关；
- 所有现有控件、ID、事件保持不变。

## 三、CSS

```css
#boardSettings {
  position: fixed;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: min(820px, 94vw);
  height: min(640px, 92vh);
  min-width: 560px;
  min-height: 460px;
  max-width: 94vw;
  max-height: 92vh;
  resize: both;
  overflow: auto;
  padding: 20px 22px;
  border-radius: 18px;
  z-index: 320;
  container-type: inline-size;
  font-size: clamp(11px, 1.35cqw, 15px);
}
#boardSettings[hidden] { display: none; }
#settingsBackdrop {
  position: fixed; inset: 0; z-index: 310;
  background: rgba(10, 12, 16, 0.35);
  backdrop-filter: blur(2px);
}
#settingsBackdrop[hidden] { display: none; }
```

注意：

- `container-type: inline-size` 让 `cqw` 生效；
- 现有固定 px 字号要覆盖：`#boardSettings :is(h2,h3,label,button,select,input,output,span,p){font-size:inherit}`，标题单独 `clamp(14px, 1.8cqw, 20px)`；
- 去掉 366px 相关的旧规则（`right:18px`、`max-height:480px`、`overflow-y:auto` 等）。

## 四、布局

在窗口内加 `.settings-grid`：

```html
<div class="settings-grid">
  <div class="scene-settings-group">配置</div>
  <div class="scene-settings-group">卡片风格</div>
  <div class="scene-settings-group">液态玻璃</div>
  <div class="scene-settings-group">字号</div>
  <div class="scene-settings-group">自动场景规则</div>
</div>
```

```css
.settings-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 14px;
  align-items: start;
}
.scene-settings-group {
  margin: 0;
  padding: 14px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.04);
}
```

- 每个分组成为一张“卡片”，不再是长竖排；
- 自动场景规则可能很高：加 `grid-column: 1 / -1`（通栏）；
- 宽度 < 620px 时自动变一列（auto-fit 已覆盖）；
- 输入框/下拉 `width:100%`，按钮 `min-height:32px`。

## 五、拖动与缩放

- 标题栏 `.scene-settings-head` 作为拖动区（`cursor:move`），按钮不触发拖动；
- 打开时把 `transform` 改为显式 `left/top`，再开始拖动；
- 拖动时限制在视口内；
- 尺寸/位置存 `baros-settings-window-v1`（`{left,top,width,height}`），下次打开恢复；
- 双击标题栏恢复默认 820×640 居中；
- `resize: both` 已经提供右下角缩放，不需要自定义手柄；
- 窗口尺寸变化时 `cqw` 自动重算字号；不要监听 resize 手动改字体。

## 六、开关与焦点

- `setBoardSettings(open)` 同时切换 `#boardSettings` 与 `#settingsBackdrop`；
- 打开时焦点到第一个控件；关闭时回到 `#boardSettingsBtn`；
- Esc 关闭；点遮罩关闭；
- 不改变 `aria-modal` 语义：这是非模态浮动窗口，但需要 `role="dialog"` 和 `aria-label`。

## 七、验收

1. 2560×720 打开：约 820×640 居中，两列，无内部横向滚动；
2. 缩到 560×460：单列，字号约 11px，控件不重叠、不裁切；
3. 放大到 1000×800：字号上限 15px，仍然两列；
4. 拖动标题栏：窗口移动且不超出视口；双击复位；
5. 关闭再打开：尺寸/位置恢复；
6. 所有设置仍生效：主题、玻璃、字号、自动场景规则、导出/导入；
7. `npm run check:core` 57/0；`format:check` 通过；
8. 截图：560 / 820 / 1000 三种宽度各一张，存 `previews/settings-window/`。

## 八、提交

```
feat: resizable settings window with container-query typography
```

tag `settings-window`。

## 九、报告

```
[22] 默认尺寸 / 最小 / 最大：?
[22] 560 / 820 / 1000 三档：列数、字号、是否溢出
[22] 拖动 / 复位 / 记忆：?
[22] 设置项功能：主题/玻璃/字号/规则/导入导出
[22] check:core / format:check：?
```
