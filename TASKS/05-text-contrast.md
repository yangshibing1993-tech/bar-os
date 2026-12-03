# 任务 05 · 文字色变量化 + liquid 对比度审计

- 状态：待执行
- 依赖：04c 已提交并打 tag
- 涉及文件：`index.html`、新建 `validate-liquid-contrast.mjs`
- 范围：**只处理 `.scenes` 下的浅色卡片**；深色卡与 A/C 设计不动
- 明确不做：文字垫底、`text-shadow`、强制提高玻璃底色（2026-10-28 已决定）

## 一、为什么做

实测浅底对比度：

| 颜色 | 白底 | `#ededed` | 结论 |
| --- | --- | --- | --- |
| `#999` | 2.85 | 2.43 | 不达 AA |
| `#888` | 3.54 | 3.03 | 不达 AA |
| `#777` | 4.48 | 3.83 | 边缘不达 |
| `#6f6f6f` | 5.02 | 4.29 | 边缘不达 |
| `#666` | 5.74 | 4.90 | 达标 |
| `#333` | 12.63 | 10.79 | 达标 |

而且 134 处硬编码灰绕开了 `--glass-text-*`，导致“午夜”预设对它们无效。

## 二、先盘点（不要直接全局替换）

```js
// 列出所有“只改文字色”的候选，排除 background-/border-/outline-color
const css = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules] } catch { return [] } });
const hits = [];
const walk = rules => rules.forEach(r => {
  if (r.cssRules) return walk([...r.cssRules]);
  if (!r.selectorText || !r.style?.color) return;
  hits.push([r.selectorText, r.style.color]);
});
walk(css);
console.log(hits.filter(([sel]) => /\.scenes|widget-card/.test(sel)));
```

把结果按“浅色卡 / 深色卡”分组，深色卡清单固定为：`.music-widget`、`.aquarium-card`、`.hardware-card`。这三类**一律跳过**。

## 三、替换映射

在 `.scenes` 上已有 `--glass-text-muted`（默认 `#333333`）与 `--glass-text-subtle`（默认 `#666666`），直接复用，不新建变量。

| 原值（仅 `color:` 属性） | 改为 |
| --- | --- |
| `#333` / `#555` | `var(--glass-text-muted)` |
| `#666` / `#6f6f6f` / `#777` / `#888` / `#999` | `var(--glass-text-subtle)` |

替换时必须带负向断言，避免误伤：

```js
css = css.replace(/(?<!background-)(?<!border-)(?<!outline-)color:#(?:999|888|777)\b/gi, 'color:var(--glass-text-subtle)');
```

`background-color`、`border-color`、`box-shadow`、`fill`、`stroke` 一律不动。

## 四、liquid 对比度审计

新建 `validate-liquid-contrast.mjs`（参考 `validate-appearance.mjs` 的启动方式）：

1. 打开 `index.html`，切到 `scenes`，主题 `liquid`；
2. 用 `applyCustomBackground()` 依次设置**纯黑**、**纯白**两张 1×1 PNG；
3. 对 `agents / gpu / hardware / main / music / weather / worktime` 的默认尺寸：
   - 遍历可见文本节点，取 `getComputedStyle(el).color` 与当前背景（纯黑/纯白）算对比度；
   - 记录 `< 4.5` 的项（元素 class、文本、颜色、比值）；
4. 输出 `previews/contrast-liquid/report.json`，**只报告、不 `process.exit(1)`**；
5. 控制台打印失败数量与前 10 条。

原因：liquid 的背景是用户桌面，中灰区间无法保证；这是已接受的已知限制（见 `00-ROADMAP.md`），所以审计不阻断。

## 五、验收

1. `.scenes` 的浅色卡规则里不再出现 `color:#999/#888/#777`；
2. 深色卡（music / aquarium / hardware）的 `color` 未变；
3. 四个既有验证脚本退出码 0；
4. `node validate-liquid-contrast.mjs` 生成报告，且报告能列出失败项（允许有失败）；
5. `git diff --stat` 仅 `index.html` 与新脚本。

## 六、回滚

```powershell
git checkout -- index.html
Remove-Item validate-liquid-contrast.mjs
```

## 七、报告格式

```
[05] 替换：light cards ? 处；跳过 dark cards ? 处
[05] 保留：background/border/box-shadow 未改
[05] 审计：纯黑失败 ? 项 / 纯白失败 ? 项；报告路径
验证：4 个脚本 0；新增审计脚本只报告不阻断
```
