# 任务 02 · 路径与状态文案降噪

- 状态：待执行（测试契约已更新，直接执行即可）
- 依赖：`01-remove-zero-info.md` 完成并通过验收
- 涉及文件：`index.html`（唯一；`validate-size-typography.mjs` 的断言已由 DSH 于 2026-10-28 更新，**不要改测试**）
- 预计改动：1 个新函数 + 2 处取值 + 3 处缺省文案，零 CSS

## 目标

智能体卡片上的绝对路径占一整行 8px 文本（约 45 字符），且与项目名重复；缺省文案风格不统一。本卡把它们压到两段路径，并统一空状态措辞。

## 非目标

- 不改字号、颜色、CSS、布局
- 不改状态枚举（`LIVE / LOCAL / DEMO / OFFLINE / ERROR` 语义不变）
- 不删除 `data-agent-source`（数据真伪必须可见）
- 不引入 `data-tier`（那是 03）

## 改动清单

### 1. 新增 `shortPath` 工具函数

- 位置：`openAgentProject`（`index.html:681`）之前
- 内容：

```js
function shortPath(value) {
  if (!value) return '未登记目录';
  const parts = String(value).split(/[\\/]+/).filter(Boolean);
  return parts.length > 1 ? parts.slice(-2).join('/') : parts[0] || '未登记目录';
}
```

- 说明：保留最后两段（父目录 / 项目名），既短又能区分同名项目。`C:\foo` 这类短路径原样返回。

### 2. 单卡路径显示

- 位置：`renderAgentCard`（`index.html:680`）内的

```js
set('[data-project-path]', project.path || '暂无本地路径');
const pathEl = $('[data-project-path]', card);
pathEl.title = project.path ? `打开 ${project.path}` : '暂无本地路径';
```

- 改为：

```js
set('[data-project-path]', shortPath(project.path));
const pathEl = $('[data-project-path]', card);
pathEl.title = project.path ? `打开 ${project.path}` : '未登记目录';
pathEl.setAttribute('aria-label', project.path ? `打开项目目录：${project.path}` : '未登记目录');
```

- 注意：`title` 与 `aria-label` 必须仍是**完整路径**，只有可见文本变短。测试现在允许“可见文本是完整路径的后缀”，但 `title` 必须包含完整路径。

### 3. 聚合卡路径显示

- 位置：`fillAggregateProject`（`index.html:641`）内的

```js
set('[data-p-path]', project.path || '暂无本地路径');
```

- 改为：

```js
set('[data-p-path]', shortPath(project.path));
const pathNode = $('[data-p-path]', container);
if (pathNode) pathNode.title = project.path || '未登记目录';
```

- 注意：`set()` 内部会把 `title` 设成刚写入的文本；所以必须**在 `set()` 之后**覆盖 `title` 为完整路径，顺序不能颠倒。

### 4. 缺省文案统一

| 位置 | 原文 | 改为 |
| --- | --- | --- |
| `fillAggregateProject` | `未识别当前项目` | `未登记项目` |
| `fillAggregateProject` | `等待项目数据` | `等待数据` |
| `renderAgentCard` | `未识别当前项目` | `未登记项目` |
| `renderAgentCard` | `等待项目数据` | `等待数据` |

（`暂无本地路径` 已被上面的 `shortPath` 覆盖为 `未登记目录`。）

## 禁止修改

- 任何 CSS 规则
- `data-project-state` / `data-agent-status` 的取值与配色
- `data-agent-source` 文本
- 打开项目的两个入口（`data-project-open`、`data-project-path` 的点击逻辑）

## 验收

1. `node validate-size-typography.mjs` → `ok: true`
2. `node validate-interface-review.mjs` → 11 项全 `true`
3. 截图：`agents` M、`agents` L（liquid 主题，2560×720）
4. 断言（可在页面控制台执行）：

```js
const p = document.querySelector('[data-card="kimi"] [data-project-path]');
p.textContent.split('/').length <= 2        // 可见文本最多两段
p.title.includes(':\\')                     // title 仍是完整路径
```

5. `git diff --stat` 仅 `index.html`，增删 < 30 行

## 已知坑（上次失败原因）

- 上次失败**不是代码错误**：旧断言要求聚合卡路径的 `title === textContent`，而本卡让可见文本变短、`title` 保留完整路径，于是 `agents XL / agentsLong` 返回 false。断言已改为“可见文本是完整路径的后缀，且 `title` 含完整路径”，基线已跑通（`ok: true`）。
- 若 `git status` 出现**整文件 1031 行**改动，说明行尾被工具改写成了 CRLF；不要提交，先执行 `git checkout -- index.html` 再重做。仓库已加入 `.gitattributes` 强制 LF。

## 回滚

```powershell
git checkout -- index.html
```

## 报告格式

```
[02] 完成 / 失败（回滚）
- 新增 shortPath()
- 680 单卡路径 -> 两段 + title 全文
- 641 聚合路径 -> 两段 + title 全文
- 缺省文案 4 处
验证：size-typography ok / interface-review 11/11
截图：previews/density-02/agents-M.png、agents-L.png
```
