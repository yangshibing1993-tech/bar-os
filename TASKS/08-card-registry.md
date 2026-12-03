# 任务 08 · 卡片清单单一化（P1a，夜间可选）

- 状态：可选，排在 07 之后
- 前提：`npm run check:core` 已绿、tag `test-core-gate` 存在
- 涉及文件：`index.html`、新增 `TASKS/card-inventory.json`
- 性质：**只做“派生表”，不改模板、不改 DOM、不改玻璃、不改尺寸枚举**

## 一、目标

现在同一张卡的信息散在 5 张表里，加一张卡要改 5 处：

- `SIZE_SUPPORT`（+ 3 处 `Object.assign` 补丁）
- `EXTRA_DEFAULT`（+ 3 处补丁）
- `CARD_META`（+ 3 处补丁）
- `CARD_TAGS`（+ 2 处补丁）
- `cardTemplates` 的注册

改成一份 `CARD_REGISTRY`，其余四张表从它派生。

## 二、步骤 1：导出清单（只读，先跑）

在页面里执行，把结果存成 `TASKS/card-inventory.json`：

```js
Object.keys(CARD_META).map(id => ({
  id,
  title: CARD_META[id][0],
  desc: CARD_META[id][1],
  tag: CARD_TAGS[id] ?? null,
  sizes: SIZE_SUPPORT[id] ?? [],
  defaultSize: EXTRA_DEFAULT[id] ?? null,
  group: ['browser','aquarium','whack','tetris','snake','toilet','smoke'].includes(id) ? 'break'
       : ['agents','kimi','cursor','dsh'].includes(id) ? 'agent' : 'system'
}))
```

要求：数组长度必须等于当前 `Object.keys(CARD_META).length`（现在 30），否则停下。

## 三、步骤 2：建立 CARD_REGISTRY

在 `SIZE_SUPPORT` 声明之前加入：

```js
const CARD_REGISTRY = [
  { id:'main', title:'当前任务', desc:'…', tag:'FOCUS', sizes:['M','T','L','XL'], defaultSize:null, group:'system' },
  // … 其余 29 张，逐条来自 card-inventory.json
];
const sizeMap = Object.fromEntries(CARD_REGISTRY.map(c => [c.id, c.sizes]));
const defaultMap = Object.fromEntries(CARD_REGISTRY.filter(c => c.defaultSize).map(c => [c.id, c.defaultSize]));
```

然后：

```js
const SIZE_SUPPORT = sizeMap;
const EXTRA_DEFAULT = defaultMap;
const CARD_META = Object.fromEntries(CARD_REGISTRY.map(c => [c.id, [c.title, c.desc]]));
const CARD_TAGS = Object.fromEntries(CARD_REGISTRY.filter(c => c.tag).map(c => [c.id, c.tag]));
```

## 四、步骤 3：删除冗余补丁

确认 registry 覆盖之后，删除这些散落的 `Object.assign`：

- `Object.assign(GRID_SIZES, …)` **保留**（那是尺寸枚举，不是卡片表）
- `Object.assign(SIZE_SUPPORT, {weather…})`、`{worktime…}`、`{music…}` → 删除
- `Object.assign(EXTRA_DEFAULT, …)` 三处 → 删除
- `Object.assign(CARD_META, …)` 三处 → 删除
- `Object.assign(CARD_TAGS, …)` 两处 → 删除

`renderLibrary` 里的 `groupOf` 改为读 `CARD_REGISTRY` 的 `group`，不再维护硬编码数组。

**不要动** `registerExtendedTemplate` / `cardTemplates` 的注册顺序——模板与清单是两件事。

## 五、验收

1. `node -e` 或页面断言：`Object.keys(CARD_META).length === 30`，且每个 id 都有 `cardTemplates[id]`；
2. 逐卡逐尺寸冒烟：对每个 `id` 的每个 `sizes`，`applyBoard('render', { items:[{id,x:0,y:0,size}] })` 后：
   - 卡片存在（`[data-card=id]` 数量为 1）；
   - 无页面 error；
3. 组件库渲染 30 项；
4. `npm run check:core` 通过（矩阵会自动覆盖全部卡）；
5. `node validate-size-typography.mjs`、`node validate-interface-review.mjs` 通过；
6. `git status` 只显示 `index.html` 与 `TASKS/card-inventory.json`。

任何一项不满足：`git checkout -- index.html`，不要“修一半”。

## 六、提交

```
p1a: single card registry
```

tag `p1-card-registry`。

## 七、报告格式

```
[08] inventory：30 条
[08] registry：30 条；派生表 4 张
[08] 冒烟：30 卡 × ? 尺寸组合，全部通过
[08] check:core：?s；旧脚本：size/interface 0
```
