# 任务 11 · 捕获管线视觉验证（只截图，不改代码）

- 状态：待执行（人工）
- 依赖：10 已合并，tag `capture-canvas`、`capture-shared-buffer` 存在
- **允许**：新增 `previews/capture-verify/*.png`；临时 worktree `..\BAROS-pre10`；Windows 壁纸设置
- **禁止**：修改 `index.html`、`native/src`、`data/*.json`、玻璃滤镜链；不要提交 `native/build/`

## 一、为什么要做

10 改了两处壁纸进入玻璃的路径（canvas + shared buffer），但纯色壁纸对比没做成：副屏采到的区域是黑的。没有这份 A/B，就不能确认 canvas 与旧路径在磨砂、折射、高光、圆角上一致。

## 二、A/B 怎么做（重要）

原生壳**没有** `--capture=legacy` 启动参数，`?capture=legacy` 只用于网页调试。所以这次不比“legacy vs canvas”，而是比 **10 之前的构建 vs 当前构建**：

- 基线：tag `auto-scene`（09，10 之前）
- 当前：`master`（10 之后）

两边用同一张壁纸、同一场景、同一尺寸截图。

## 三、步骤

### 1. 构建基线（不碰当前工作区）

```powershell
git worktree add ..\BAROS-pre10 auto-scene
pwsh ..\BAROS-pre10\native\build-native.ps1
```

### 2. 构建当前

```powershell
pwsh native\build-native.ps1
```

### 3. 准备壁纸（三张）

给副屏单独设壁纸，或把 BAR/OS 放到有可见桌面的显示器上。**先截一张纯桌面图确认背后不是黑的。**

| 名称 | 内容 |
| --- | --- |
| `black` | 纯黑 |
| `white` | 纯白 |
| `grid` | 高对比彩色网格 + 细线 + 小字（折射最容易看出来） |

### 4. 截图（每个壁纸两张）

对每张壁纸依次：

1. 运行 `..\BAROS-pre10\native\build\app\BAROS.exe --debug`；
2. 等 12 秒（`--debug` 会在 10 秒后自动截 `userdata/native-window.png`）；
3. 把这个文件复制成 `previews/capture-verify/<paper>-baseline.png`；
4. 关闭基线进程；
5. 运行 `native\build\app\BAROS.exe --debug`，同样等待、复制成 `<paper>-current.png`。

固定状态：场景 `render`、`main` 卡 L、主题 liquid、透明开、默认文字预设、鼠标移出看板。

> 如果 `native-window.png` 看不清玻璃，改用系统截图（Win+Shift+S）截整个窗口，命名规则不变。

### 5. 悬停态（可选但建议）

同一张 `grid` 壁纸，鼠标停在 `main` 卡中心，两边各截一张：
`grid-hover-baseline.png`、`grid-hover-current.png`。

### 6. 清理

```powershell
git worktree remove ..\BAROS-pre10 --force
```

`previews/capture-verify/` 可以单独 `chore: capture verify shots` 提交，也可以留未跟踪；不要把 `native/build/` 加进 git。

## 四、验收标准（人看这四点）

| # | 检查 | 一致的标准 |
| --- | --- | --- |
| 1 | 圆角 | 四角都是 22px，形状一致 |
| 2 | 模糊 | 半径与亮度一致，没有一边更糊/更亮 |
| 3 | 折射 | `grid` 细线的位移方向与幅度一致 |
| 4 | 高光 | 悬停时边缘高光位置与强度一致 |

任何一项肉眼可见差异 → 判定不通过。

## 五、判定

**通过**：不改代码，10 关闭；下一步由 DS 写状态 schema 设计卡。

**不通过**：回退 10 的两个提交，然后停下：

```powershell
git revert --no-commit a6ea20c   # Phase 2
git revert --no-commit 9ea0edf   # Phase 1
git commit -m "revert: capture pipeline (visual mismatch)"
```

回退后跑一次 `npm run check:core`（应 92/0）与 `validate-optics.mjs`，把结果写进报告。

## 六、报告

```
[11] 壁纸可见性：已确认 / 仍为黑（附桌面截图）
[11] 截图：previews/capture-verify/ 下 6 张（+2 张悬停）
[11] 圆角：一致 / 差异说明
[11] 模糊：一致 / 差异说明
[11] 折射：一致 / 差异说明
[11] 高光：一致 / 差异说明
[11] 判定：通过 / 回退
```
