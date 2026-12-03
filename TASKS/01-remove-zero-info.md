# 任务 01 · 信息密度第 1 批：删除零信息 / 重复文本

- 状态：待执行
- 依据：2026-10-28 的信息密度评审（≤9px 文本约 139 处，其中含重复标签与调试信息）
- 涉及文件：`index.html`（唯一）
- 预计改动：4 处，均为文本节点，不动 CSS 尺寸规则

## 目标

删掉「看一眼不需要、或与别处重复、或只给开发者看」的文本，先降低卡片密度；字号体系与布局留到第 2、3 批。

## 非目标（本卡不做）

- 不改任何 `font-size` / `line-height` / `padding` / `gap`
- 不改 `[data-size]` 规则、`CARD_META`、`SIZE_SUPPORT`、`EXTRA_DEFAULT`
- 不碰 `createGlassFilter` / `mountLiquidGlass` / `paintGlassBorders` / `--glass-*`
- 不改项目路径文本（路径降噪需要先决定“目录名 vs 完整路径”的层级，放到第 2 批）
- 不改颜色、不引入 `data-tier`、不做容器查询
- 不删除 `DEMO / LIVE / OFFLINE / ERROR` 与 `data-agent-source`（数据真伪必须可见）

## 步骤 0：安全网（必须先做）

```powershell
git status                # 若已是仓库且干净，直接进入下一步
git init                  # 若还不是仓库
git add -A
git commit -m "baseline: before density pass 01"
```

若 `git status` 显示已有未提交改动，**先停下来问用户**，不要替用户提交他不认识的改动。

## 改动清单

行号是当前版本（`index.html` 共 1032 行）的锚点；若行号漂移，以字符串锚点为准。

### 1. 删除 `AGENT USAGE` 标签（重复）

- 位置：`index.html:635`，`agentTemplate(id)` 返回的模板
- 原文：`<div class="agent-plan"><span data-agent-plan></span><b>AGENT USAGE</b></div>`
- 改为：`<div class="agent-plan"><span data-agent-plan></span></div>`
- 理由：卡片标题已是「Kimi / Cursor / DSH」，右侧 tag 已显示 `DEMO / LIVE`，`AGENT USAGE` 不携带任何新信息。
- 风险：`.agent-plan` 是 `display:flex;justify-content:space-between`，删掉 `<b>` 后 plan 文本靠左，属预期。

### 2. 删除 `CURRENT PROJECT` 小标题（重复），保留状态位

- 位置：`index.html:635`，同一模板
- 原文：`<div class="agent-project-kicker"><span>CURRENT PROJECT</span><i data-project-state>LOCAL</i></div>`
- 改为：`<div class="agent-project-kicker"><i data-project-state>LOCAL</i></div>`
- 理由：紧接着就是项目名与状态，`CURRENT PROJECT` 只是区块标签；保留 `<i>`，因为 `LIVE / LOCAL / --` 是真实状态。
- 风险：`justify-content:space-between` 下单元素会靠左，状态位位置变化属预期；**不要改 CSS**。
- 可选（仅当用户要求）：把 `<i>` 文案改成「项目 LIVE」以补足语境。

### 3. 删除「16 核心」重复标注

- 位置：`index.html:773`，`registerExtendedTemplate('cpu', ...)`
- 原文：`<div class="telemetry-section-title"><span>PER-CORE LOAD</span><span>16 核心</span></div>`
- 改为：`<div class="telemetry-section-title"><span>PER-CORE LOAD</span></div>`
- 理由：卡片 tag 已经是 `16 CORES · DEMO`，同卡重复。

### 4. 下线原生调试块（WINDOW / DATA SOURCE）

- 位置：`index.html:755`，`updateMainLiveTask()` 尾部
- 原文（结构）：

  ```js
  const extra=$('.main-extra',card);if(extra){extra.replaceChildren();const windowSection=...;...;extra.append(windowSection,sourceSection)}card.dataset.liveApp=id;...
  ```

- 改为：

  ```js
  const extra=$('.main-extra',card);if(extra)extra.remove();card.dataset.liveApp=id;...
  ```

- 理由：这是 9px 的开发者信息（窗口标题、数据来源路径），只在原生壳出现，用户不需要。
- 风险：`.main-extra` 在 T 尺寸有 `position:absolute` 与 `border-top`，清空会留下一条空框，所以用 `remove()` 而不是 `replaceChildren()`。`variantContent()` 在网页预览里仍会创建该节点，不受影响。
- 不改：`card.dataset.liveApp` / `card.dataset.liveState` 等状态写入，保持原样。

## 禁止修改

- `index.html` 以外任何文件（`dist/`、`native/build/*/content/` 尤其不要动）
- 任何 CSS 规则（本卡零 CSS 改动）
- 玻璃、排版、颜色、场景、Dock 相关逻辑
- `data-agent-source`、`DEMO/LIVE` 文案

## 验收

逐条执行，任何一条失败即回滚：

1. `node validate-size-typography.mjs` → 输出 `ok: true`、`regressions: []`
2. `node validate-interface-review.mjs` → `checks` 11 项全为 `true`
3. `node validate-optics.mjs` → 通过（退出码 0）
4. `node validate-dock-glass.mjs` → 通过（退出码 0）
5. 截图 3 张（2560×720，liquid 主题，`#stageWrap`）：`agents` XL、`agents` M、`main` T
6. `git diff --stat` 只应有 `index.html` 一个文件，且增删行数在 ±20 以内

截图建议：

```js
// 可复用现有脚本里的 only(id,size) 写法
await page.evaluate(() => { currentLayout = { items: [{ id: 'agents', x: 0, y: 0, size: 'XL' }] }; applyBoard('render', currentLayout); });
```

## 回滚

```powershell
git checkout -- index.html
```

回滚后把失败的那条验收输出贴回来，不要自行“顺手修好”。

## 报告格式

```
[01] 完成 / 失败（回滚）
1. 635 删除 <b>AGENT USAGE</b>
2. 635 删除 <span>CURRENT PROJECT</span>（保留 data-project-state）
3. 773 删除 <span>16 核心</span>
4. 755 main-extra 改为 remove()
验证：size-typography ok=true / interface-review 11/11 / optics 0 / dock-glass 0
截图：previews/density-01/agents-XL.png、agents-M.png、main-T.png
diff：index.html | 8 +-4
```

## 下一批预告（不要在本卡做）

- 02：项目路径与缺省文案降噪 → `02-path-noise.md`
- 03：`data-tier` 密度机制 + 首批 4 张卡 → `03-density-tiers.md`
- 04：字号下限 11px 与 token 化
- 05：灰色变量化 + 对比度审计（**不做任何玻璃对比度保险**：不加文字垫底、不加 text-shadow、不强制提高玻璃底色）
