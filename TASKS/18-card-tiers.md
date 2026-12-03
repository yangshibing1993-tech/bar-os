# 任务 18 · 卡片分级（核心 8 / 更多 12）

- 状态：待执行
- 前置：`auto-scene-rules` 已提交；工作区干净
- 涉及：`index.html`、新增 `validate-card-tiers.mjs`
- 目标：组件库从“20 张平铺”变成“核心 8 张 + 更多 12 张”，首屏更像成品

## 一、分级方案

在 `CARD_REGISTRY` 每条加 `tier: 'core' | 'extra'`，缺省按 `extra`。

**核心 8 张**：

```
main, music, hardware, agents, weather, worktime, offwork, water
```

**更多 12 张**：

```
network, kimi, cursor, dsh, mouse, shortcuts, render,
discover, albumwall, playtime, toilet, smoke
```

> 这是建议划分；如果要换，只改 8 个 `tier` 值，不动逻辑。

## 二、数据与派生

```js
const CARD_TIER_LABELS = { core: '核心', extra: '更多' };
function cardsByTier(tier){ return CARD_REGISTRY.filter(c => (c.tier || 'extra') === tier); }
```

- `CARD_REGISTRY.length` 仍是 20；
- 不新增/删除卡片；
- `SIZE_SUPPORT` / `CARD_META` / `CARD_TAGS` 的派生不变。

## 三、组件库界面

现在 `renderLibrary()` 按 `group` 分组。改为：

1. 顶部加分段按钮：

```html
<div class="library-tier-tabs" role="tablist" aria-label="卡片分级">
  <button type="button" data-library-tier="core" aria-pressed="true">核心 8</button>
  <button type="button" data-library-tier="extra" aria-pressed="false">更多 12</button>
</div>
```

2. `libraryTier` 默认 `'core'`，切换只重渲染列表；
3. 列表仍按 `group` 分组（系统 / 智能体 / 摸鱼），只显示当前档的卡；
4. 每张卡的“添加”按钮逻辑不变；
5. 空档显示“这一档没有卡片”（正常不会出现）；
6. 不持久化 `libraryTier`（每次打开回到核心）；如果需要持久化，另开任务。

样式：

- 复用 `.board-edit-btn` 的按钮外观；
- 分段按钮一行，字号 10–11px，不挤压 366px 面板；
- 选中态用现有 active 样式。

## 四、边界

- 不改默认看板（`main + hardware + music`，都在核心档）；
- 不改卡片尺寸、模板、玻璃、排版；
- 不因为“更多”而隐藏添加能力：两档都可以添加；
- 不改 `check:core` 的矩阵（仍覆盖全部 20 张）。

## 五、测试（`validate-card-tiers.mjs`）

1. `CARD_REGISTRY` 中 `core` 恰好 8 条、`extra` 恰好 12 条；
2. 默认打开组件库只显示 8 张，分段按钮 `aria-pressed` 正确；
3. 点“更多 12” → 显示 12 张，且不含核心卡；
4. 在“更多”里添加 `mouse` → 看板出现，布局项写入；
5. 切回“核心” → 列表 8 张，已添加的 `mouse` 不受影响；
6. reload 后看板仍有 `mouse`（布局持久化与分级无关）；
7. `npm run check:core` 57/0；`format:check` 通过；页面无 error。

## 六、提交

```
feat: split card library into core and extra tiers
```

tag `card-tiers`。

## 七、报告

```
[18] core / extra 数量：8 / 12
[18] 默认档：core；切换正常
[18] 从“更多”添加卡片：通过?
[18] reload 后布局保留：通过?
[18] check:core / format:check：?
```
