# 设计一致性全量复盘 · 2026-10-29

## 范围

- 20 张卡片 × 全部支持尺寸 = 56 组（音乐 T 已移除）
- 液态玻璃主题（默认）
- 视角：视觉一致性与排版一致（`better-interface` / `better-ui` / `better-colors` / `better-layout` / `better-typography`）

## 历史问题复盘

| # | 问题 | 根因 | 结果 |
|---|---|---|---|
| 1 | 底部 Dock/场景条移到右下、顶部清空 | 改动 chrome 后玻璃被 clip-path 破坏 | 回滚 |
| 2 | 液态玻璃效果丢失 | `clip-path` 裁掉了 `backdrop-filter` 采样 | 撤回 clip-path |
| 3 | 卡片底部圆角消失 | `.scene-dashboard overflow:clip` 贴边裁切 | 改 `overflow:visible` |
| 4 | 字号 15/18/21/23/25/27/30/31/32 混乱 | 硬编码字号散落 | 统一六档 14/16/20/22/26/34 |
| 5 | 只有 Agents 标题 22px，其余 12–13px | 局部 `!important` 无全局一致性 | 标题统一 22（U/H/V 16）+ 校验门禁 |
| 6 | 性能卡 M 尺寸 CPU/GPU 文字重叠 | 2 列 410px 太窄 | 3×4（619px） |
| 7 | 性能 XL 底部溢出 3.8px | 内容高度超 6 行 | 收紧间距、隐藏多余进程行 |
| 8 | 音乐卡大块空白 | S 2×3 / T 2×6 / L 4×5 尺寸给错 | S→2×2，删 T，L→4×4 |
| 9 | 天气 S 标题压温度、M/W 中间空 | 标题 22 与温度 34 间距不足 | 内容下移、左列限宽 |
| 10 | Agents/性能卡“奇妙高光” | 面板 `rgba(255,255,255,0.1)` 白底 + Agents 米尺 `#e8e8e8` | 见下，已修 |

## 本次修复：高光异常

根因不在玻璃层（`.glass-warp/.glass-border/.glass-sheen` 各卡完全一致），而在两卡内部的面板底色：

1. `.scenes .aggregate-card .aggregate-panel` 的 `background: rgba(255,255,255,0.1)` —— 深色壁纸上表现为整条灰白光带；
2. `.scenes .agents-focus` 同款白底；
3. `.agents-card .agents-meter` 与 `.agents-viz-bar` 用 `#e8e8e8` 浅灰轨道，而其它卡的仪表轨是 `rgba(26,25,27,0.1)` 深色半透明。

修复：

- 面板 / focus 白底 → `transparent`（保留分隔线，符合“有线没问题”）；
- Agents 米尺与项目排名条轨道 → `rgba(26,25,27,0.1)`，与性能/主卡/agent-bar 统一。

## 一致性排查结果

| 维度 | 结果 |
|---|---|
| 卡片圆角 | 常规 22px；U/H/V 小卡 16px（刻意的尺寸缩放，非缺陷） |
| 标题字号 | 常规 22px / 小卡 16px（门禁强制） |
| 标签字号 | 全部 14px |
| 卡片底色 | 全部 `transparent`（玻璃统一） |
| 白色高光残留 | 0 处 |
| 字号梯队 | 仅 14/16/20/22/26/34 |
| 文字重叠 / 裁切 / 溢出 | 0 组 |

### 遗留（非阻塞）

- 卡片 `padding` 存在 15 种取值（`14px 16px` 为主，小卡 `9px 10px`，大卡 `18px 20px` 等），基本按尺寸分层但未收敛到 token 级。收敛需逐卡重跑 `check:design`，避免引入溢出，列为后续任务。

## 门禁

```powershell
npm run check:design   # format + check:core(56组) + validate:cards(56组)
```

结果：56 组 · 0 失败。
