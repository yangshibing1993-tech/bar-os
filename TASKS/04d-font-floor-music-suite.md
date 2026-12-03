# 任务 04d · 补齐 music 套件与全局 tag 的字号下限

- 状态：**已完成**（2026-10-29）
- 触发：07 的 `check:core` 在 04c 之后仍有 10 项失败，全部是字号
- 涉及文件：`index.html`
- 结果：`check:core` 92 组 0 失败；四个旧脚本全部通过

## 失败清单（04c 之后）

| 卡 | 尺寸 | 最小 | 原因 |
| --- | --- | --- | --- |
| worktime | M | 10.71 | 卡片被 fit 压到 1.02，`.widget-tag` 用的是 `--t-unit` |
| discover | S/M/L | 9.2 | `.discover-reason` 8px、`.discover-list b/small` 8–9px、`.discover-source` 7px |
| albumwall | S/M/L | 9.2 | `.album-wall-stats span` / `.album-selection span` 8px、`.album-wall-foot` 7px、`.album-wall-count` 8px |
| playtime | S/M/L | 8.05 | `.listening-streak` / `.listening-goal-copy` 8px、`.listening-medal b/small` 9/7px |

另有 `music` L 的 `.music-times` 10.5px、`.music-text-button` 9px、`.listening-day span` 7px，在第二轮才暴露。

## 改动

1. `.widget-tag` 基准从 `--t-unit` 提到 `--t-label`（11px），`worktime` M 从 10.71 → 11.22。
2. discover：`.discover-reason`、`.discover-list b`、`.discover-list small`、`.discover-source`、`.music-cover span` 全部改为 `--t-label`；`.music-text-button` 9px → `--t-label`。
3. albumwall：`.album-wall-stats span`、`.album-selection span`（含 L 覆盖）、`.album-wall-foot`、`.album-wall-count` 改为 `--t-label`。
4. playtime：`.listening-streak`、`.listening-goal-copy`、`.listening-medal b/small`（含 L 覆盖）改为 `--t-label`；`.listening-day span` 改为 `--t-unit`。
5. `.scenes .music-player :is(.music-times,.music-history small)` 从 `--t-unit` 提到 `--t-label`。

未动：`.album-tile:after` 的 7px（它是 `content: attr()`，不产生文本节点，不参与门禁）。

## 验收记录

- `npm run check:core`：92 组、失败 0、耗时 3.0s
- `node validate-core.mjs --break`：退出码 1（自检有效）
- `validate-size-typography` / `validate-interface-review` / `validate-optics` / `validate-dock-glass`：全部 0
- 所有组合溢出 0，页面无 error

## 提交

`density 04d: font floor for music suite and tags`，tag `density-04d`。
