# 任务 19 · v1.0.0 发布打包

- 状态：待执行
- 前置：`card-tiers` 已提交；`check:core` 57/0
- 涉及：`README.md`（新）、`CHANGELOG.md`（新）、`native/build-native.ps1`、`native/src/App.cs`
- 目标：把当前状态冻成可交付的 v1.0.0（本地 tag + zip + 文档），之后 12c 才有“一个发布周期”可等

## 一、版本号

- 在 `App.cs` 加程序集版本（`csc` 会写进 exe）：

```csharp
[assembly: System.Reflection.AssemblyVersion("1.0.0.0")]
[assembly: System.Reflection.AssemblyFileVersion("1.0.0.0")]
[assembly: System.Reflection.AssemblyInformationalVersion("1.0.0")]
```

- `build-native.ps1` 增加 `[string]$Version = '1.0.0'`：
  - 写 `app/version.txt`（内容 `1.0.0`）；
  - zip 改名 `native/build/BAROS-$Version-win64.zip`；
  - 保留 `-SkipZip`。

## 二、README.md

写清楚这些（中文即可）：

1. 项目是什么：2560×720 横条副屏看板，WPF + WebView2；
2. 环境：Windows 10/11 x64、WebView2 Runtime、.NET Framework 4.8；
3. 运行：解压 `BAROS-1.0.0-win64.zip`，双击 `BAROS.exe`；`--debug` 打开 9223 调试端口并输出截图/JSON；
4. 参数：`--width/--height/--x/--y/--fps/--no-confirm/--persist`；
5. 构建：`pwsh native/build-native.ps1`；
6. 验证：`npm run check:core`、`format:check`、四个旧脚本、`validate-state/auto-scene/play-history/card-tiers`；
7. 数据真伪：`DEMO / LIVE / OFFLINE / ERROR` 的含义；
8. 已知限制：
   - 捕获投递约 15–20 FPS（BitBlt + JPEG 固有成本，页面渲染 90–124 FPS）；
   - 壁纸必须在页面内，`backdrop-filter` 采样不到原生层；
   - QQ 音乐通过 SMTC，旧版本可能只有进程回退；
   - 历史只记本机，不导出。

## 三、CHANGELOG.md

`## 1.0.0 — 2026-10-29` 一节，按主题列：

- 信息密度 / 字号 / 对比度（01–05、04d）
- 性能 P0（06a–06c）
- 快速门禁（07）
- 卡片清单（08）
- 自动场景（09，17 可配置）
- 状态 schema + 导出/导入（12a/12b）
- 卡片收敛 30 → 20（13）
- Prettier（14）
- 播放历史（15）
- 健壮性（16）
- 卡片分级（18）

不写实现细节，只写用户可感知的变化。

## 四、构建与冒烟

1. `pwsh native/build-native.ps1`；
2. 检查 zip 内容至少包含：`BAROS.exe`、`version.txt`、`content/index.html`、`content/assets/`、`content/data/`、`WebView2Loader.dll`、`LibreHardwareMonitorLib.dll`；
3. 运行 `native/build/app/BAROS.exe --debug`，等 12 秒；
4. 确认窗口出现、玻璃正常、20 张卡（核心 8 / 更多 12）、无启动错误；
5. 截图存 `previews/release-v1/native.png`（未跟踪即可）；
6. 关闭进程。

## 五、tag

```
git tag -a v1.0.0 -m "BAR/OS 1.0.0"
```

没有远端，所以发布 = 本地 tag + zip；zip 不必进 git（`native/build/` 已忽略，但该目录有历史跟踪文件，`git add` 时不要整目录加）。

## 六、验收

1. `native/build/app/version.txt` 为 `1.0.0`；
2. zip 名称含版本，内容完整；
3. 实机启动成功、截图正常；
4. `npm run check:core` 57/0；`format:check` 通过；
5. `README.md` / `CHANGELOG.md` 可独立读懂；
6. tag `v1.0.0` 存在。

## 七、之后

12c（删旧键）等到 v1.0.0 实际使用一段时间后再做；删除前保留 `baros-state-v1` 备份。
