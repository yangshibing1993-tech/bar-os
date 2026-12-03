# 夜间执行清单（无人值守）

- 目标：一个晚上完成 P0 性能三连 + 快速验证 harness
- 预计：2–3 小时机时（gate 占一半）
- 前置：04b / 04c / 05 已全部完成，`density-05` 标签存在

## 0. 开工前检查

```powershell
git status --short          # 必须为空
git tag                     # 应包含 density-03b / density-04a / density-04b / density-04c / density-05
git log --oneline -3
```

任何一项不满足：**不要开工**，把现状写进日志后停止。

## 1. 顺序

```
06a 原生键盘守卫  →  06b 定时器门控  →  06c 玻璃 rAF  →  07 harness  →  08 卡片清单（可选）
```

- 06a / 06b 零视觉风险，失败就回滚，不影响后续。
- 06c 是唯一有视觉风险的一步；任何 gate 失败或截图异常 → 回滚并跳过，直接做 07。
- 07 只碰测试文件，不会破坏 `index.html`。
- 08 只在 `npm run check:core` 已绿、`test-core-gate` 标签存在时才做；它是机械重构，靠 07 的全卡矩阵兜底。

## 2. 每步固定动作

1. 按任务卡改 `index.html`（07 除外）；
2. 跑该步要求的 gate；
3. 通过后：
   ```powershell
   git add index.html
   git commit -m "<任务卡里给的 message>"
   git tag -a <任务卡里给的 tag> -m "<简述>"
   ```
4. 失败：
   ```powershell
   git checkout -- index.html
   ```
   记录失败输出，**停止后续步骤**（06c 例外：可回滚后继续 07）。

## 3. gate 组合

| 步骤 | gate |
| --- | --- |
| 06a | `validate-size-typography`、`validate-interface-review` |
| 06b | 同上 |
| 06c | 同上 + `validate-optics`、`validate-dock-glass` |
| 07 | `npm run check:core`、`--break` 自检、抽一个旧脚本 |
| 08 | `check:core`、`validate-size-typography`、`validate-interface-review`、逐卡逐尺寸冒烟 |

每次 gate 把退出码与耗时写进日志。

## 4. 日志

追加到 `TASKS/runs/2026-10-28-night.md`，每条格式：

```
## HH:MM 步骤
- 结果：完成 / 回滚
- commit：<hash> / tag：<name>
- gate：size=0 interface=0 optics=0 dock=0（耗时 ?s）
- 备注：失败原因 / 截图路径
```

## 5. 早上检查清单

1. `git log --oneline -8` 与 `git tag`；
2. `npm run check:core` 重跑一次，记耗时；
3. 打开 `previews/perf-p0c/` 对比悬停截图；
4. 真机开一次原生版，按 `1` 后确认方向键仍能切场景；
5. 跑一次完整四脚本（确认夜间改动没有引入回归）；
6. 看 `TASKS/runs/2026-10-28-night.md` 是否有回滚项。

## 6. 绝对不要做

- 不跑 `npm install`、不联网；
- 不改 `native/`、`data/`、玻璃滤镜链、捕获管线；
- 不在 gate 未通过时提交；
- 不把多个步骤合成一个 commit（回滚粒度会丢）；
- **不做**单文件拆分（CSS/JS 拆文件）与状态 schema 迁移——这两项 diff 大、依赖人工看 cascade 顺序与真实布局，留白天；
- 08 里不新增/删除卡片，只做“表结构归并”。
