# 任务 21 · 智能体：本地日志用量 + 可视化

- 状态：待执行
- 前置：`hardware-rich`（或至少 `font-stability`）已提交
- 涉及：`collectors/agent-local-usage.mjs`（新）、`data/agent-usage.json`、`index.html`、`validate-agents-local.mjs`（新）
- 目标：不依赖任何 API Key，用本机会话日志算出用量；把 agents 卡右侧空白变成图表

## 一、数据来源（只读本地）

沿用 `collectors/agent-projects.mjs` 的路径：

| 智能体 | 目录 |
| --- | --- |
| Kimi | `%APPDATA%\kimi-desktop\daimon-share\daimon\runtime\kimi-code\home\sessions` |
| Cursor | `%APPDATA%\Cursor\User\workspaceStorage` |
| DSH | `%USERPROFILE%\.dsh\storages\session_projcache\sessions` |

新增 `collectors/agent-local-usage.mjs`：

1. 扫描最近 **7 天**修改过的会话（目录/文件 mtime）；
2. 每个会话提取：
   - 消息数、用户请求数；
   - token：优先读日志里的 `usage / tokens / inputTokens / outputTokens`；没有就用字符数 `/4` 估算，并标记 `estimated:true`；
   - 项目名：Kimi `state.json` 的 `custom.workspacePath` / `workDir`；Cursor `workspace.json` 的 folder；DSH 会话里的 cwd；
3. **只写数字与项目名，不写任何消息内容、路径全文只保留项目名**；
4. 输出到 `data/agent-usage.json`：

```json
{
  "updatedAt": "2026-10-29T…",
  "source": "本地会话日志",
  "agents": {
    "kimi": {
      "connected": true,
      "configured": true,
      "plan": "本地统计",
      "quotaLabel": "最近 7 天",
      "reset": "本地日志",
      "used": null,
      "tokens": "1.28 M",
      "cost": "--",
      "secondaryLabel": "今日请求",
      "secondaryValue": "37 次",
      "input": "1.16 M",
      "output": "120 K",
      "costNote": "本地日志不含账单",
      "source": "Kimi 本机会话",
      "history": [{ "date": "2026-10-29", "tokens": 128000, "requests": 37, "estimated": false }],
      "projects": [{ "name": "stock-track", "tokens": 82000, "sessions": 3 }]
    }
  }
}
```

- 某一家没有会话 → `connected:false`，`source:"未找到本地会话"`；
- 采集失败 → 保留旧 JSON，退出码 1，不写半份数据；
- `npm run collect:local` 加入 `package.json`；
- 原生 `LiveDataService` 已经读这个文件，不需要改 C#。

## 二、agents 卡可视化

`agents` 聚合卡（S/M/X/XL）在现有三行面板右侧/下方增加 `.agents-viz`：

- **7 天 Token 柱**：7 根柱，今天高亮；高度按最大值归一；tooltip 显示日期/Token/请求数；
- **项目分布**：最近 7 天 Top 4 项目，横向条 + Token 数；
- **占比**：Kimi / Cursor / DSH 三段条（conic-gradient 或三根横条），按 Token 占比；
- **空态**：没有本地数据时显示“未找到本地会话”，不显示演示数字。

显示规则：

| 尺寸 | 显示 |
| --- | --- |
| S/M | 7 天柱（紧凑，无标签） |
| X | 7 天柱 + 项目分布（3 条） |
| XL | 全部 + 占比条 + 每项 tooltip |

数据标签：

- 卡片 tag 从 `PROJECTS LIVE · USAGE DEMO` 改为 `LOCAL · 会话日志`；
- 每家 `data-agent-source` 写“本地会话日志”；
- 费用、额度显示 `--`，并注明“本地日志不含账单”，**不要**编造。

## 三、刷新

- 采集器手动/定时跑；原生每次 `usage:refresh` 重新读文件，页面 `applyUsagePayload` 重渲染；
- 页面不直接读本地文件（WebView2 没有权限）；
- 设置里加一行“本地用量：更新于 …”，提供“重新采集”按钮（`nativeSend('usage:refresh')` 已有）。

## 四、验收（`validate-agents-local.mjs`）

1. 夹具：写入一份带 `history/projects` 的 `agent-usage.json`，加载后断言：
   - 7 天柱数量 7，今天高亮；
   - 项目分布条数 = min(4, projects.length)；
   - 占比条三段宽度和为 100%；
2. 空夹具：显示“未找到本地会话”，没有演示数字；
3. `used:null` 时不显示百分比环；
4. 页面无 error；`check:core` 57/0；`format:check` 通过；
5. 采集器单元：用临时目录夹具跑 `node collectors/agent-local-usage.mjs --dry-run`，输出 JSON 不含消息正文。

## 五、提交

```
feat: local agent usage from session logs with visual summary
```

tag `agents-local`。

## 六、报告

```
[21] 采集：kimi/cursor/dsh 是否找到会话
[21] token 来源：真实 / 估算占比
[21] 可视化：柱 / 项目 / 占比 是否显示
[21] 空态：无演示数字
[21] check:core / format:check：?
```
