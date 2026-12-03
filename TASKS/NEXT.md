# 下一步（给 Cursor 的入口卡）

> 先读这份。01–13、12a/12b、Prettier 都已完成，**不要重做**。

## 0. 开工前检查

```powershell
git tag                      # 应包含 state-v1、cards-20、prettier-format
git status --short           # 源码应为空；previews/ 下未跟踪截图可忽略
npm run check:core           # 期望 57 组、0 失败、约 3 秒
npm run format:check         # 期望全部通过
```

任何一项不满足：先停下，把现状写进 `TASKS/runs/` 当天的日志。

## 1. 工作顺序

| 顺序 | 任务 | 卡 | 说明 |
| --- | --- | --- | --- |
| 1 | 天气 N/K + AQI | `23-weather-aqi.md` | 先做；数据源现成，纯前端 + 天气桥 |
| 2 | 修复 Recent 缺封面 | `26-music-cover-fix.md` | 用户可见 bug；原生缩图 + 前端补封面 |
| 3 | 磁盘 S/M | `25-disk-io.md` | 原生 metrics 加 `drives`，独立 |
| 4 | 股票 H/M/W/L | `24-stock-card.md` | 最重：原生行情桥 + 交互 |
| 5 | 性能卡信息增强 | `20-hardware-rich.md` | 之后再做 |
| 6 | 智能体本地用量 + 可视化 | `21-agents-local.md` | 只读本地会话日志 |
| 7 | 设置浮动窗口 | `22-settings-window.md` | 可拖动/缩放 |
| 8 | 12c 删旧键 | 待写 | v1.0.0 使用一段时间后再做 |

## 2. 固定动作（任何改动）

1. 改前 `npm run check:core`；
2. 改完 `npm run format`，再跑 `check:core` + 受影响的旧脚本；
3. 全绿 → 单独 commit → 打 tag；
4. 失败 → 回滚该提交 → 写日志 → 停止。

## 3. 绝对不要做

- 不改玻璃滤镜链、`assets/liquid-*`、`data/*.json`；
- 不把 `native/build/`、`previews/`、`node_modules/` 提交；
- 不为通过门禁放宽 `validate-core.mjs` 的阈值；
- 不恢复 10 的捕获管线（已因视觉不一致回退）；
- 不给 3 张以内的新卡做全量容器查询迁移。

## 4. 完成后

- 更新 `TASKS/00-ROADMAP.md` 与 `HANDOFF.md`；
- 在 `TASKS/runs/<日期>.md` 追加记录（commit / tag / 门禁结果）。

## 5. 如果只做一件事

做 **23 天气 N/K + AQI**。它不改玻璃、不新增原生服务，数据源（Open-Meteo）已经接好；先把它跑通，再按顺序做 25、24。
