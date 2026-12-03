# 任务 16 · 健壮性（单实例 / 退出确认 / 捕获恢复 / DPI）

- 状态：待执行
- 前置：15（`play-history`）完成并提交；`git status` 干净
- 涉及：`native/src/App.cs`、`native/src/MainWindow.cs`、`native/src/DesktopCapture.cs`、`index.html`（只改捕获消息处理）
- 目标：从“能跑的 demo”变成“每天敢挂着的工具”

## 一、单实例

`App.Main` 里加命名 Mutex：

```csharp
private static Mutex _instanceMutex;
_instanceMutex = new Mutex(true, @"Global\BAROS.SingleInstance", out bool createdNew);
if (!createdNew)
{
    ActivateExistingWindow();
    return;
}
```

`ActivateExistingWindow()`：

- `FindWindow(null, "BAR/OS")`；
- 找到后 `ShowWindow(hwnd, SW_RESTORE)` + `SetForegroundWindow(hwnd)`；
- 找不到就静默退出（不要弹错）。

要求：

- Mutex 用静态字段持有，不能提前被 GC；
- 第二个实例**不创建窗口、不初始化 WebView2**，直接退出；
- 第一个实例最小化时，第二次启动要恢复并置前。

## 二、退出确认

现在 `window:exit` 直接 `Close()`。改为：

1. `window:exit` → `RequestClose()`；
2. `OnClosing` 里：`_allowClose` 为真 → 放行；否则 `Cancel = true`，弹 `MessageBox.Show(this, "退出 BAR/OS？", "BAR/OS", YesNo, Question)`；
3. 选 Yes → `_allowClose = true; Close();`；选 No → 什么都不做；
4. 启动参数含 `--no-confirm` → 开始时 `_allowClose = true`（自动化/调试用）；
5. 对话框必须归 `this` 所有，避免被 Topmost 窗口盖住。

## 三、捕获失败不黑屏、能自己恢复

现状：`DesktopCapture.Run` 的 `catch` 直接把 `_running = false`，页面收到 `capture-error:` 后移除 `glass-native-wallpaper`，锁屏回来就是空的。

改为：

1. **帧失败不终止线程**：
   - 连续失败 < 3 次：sleep 500ms 后重试；
   - 连续 ≥ 3 次：发 `capture-stalled:<原因>`，sleep 2s 继续重试；
   - 成功一帧：重置计数，发 `capture-ok`；
2. **保留最后一帧**：
   - 页面收到 `capture-stalled:` 只更新状态文字，**不**移除 `glass-native-wallpaper`；
   - 收到 `capture-ok` 且 `liquid + transparent` 时重新加上该类；
   - `capture-error:`（仅 `WDA_EXCLUDEFROMCAPTURE` 失败、必须避免画面循环）保持现有“移除类”的行为。
3. **锁屏 / 休眠 / RDP 恢复**：
   - `MainWindow` 订阅 `SystemEvents.SessionSwitch` 与 `PowerModeChanged`；
   - 解锁或恢复时在 Dispatcher 上调用 `_capture.RefreshViewport()`，若 `_captureRequested` 则 `_capture.Start()`；
   - 必须能连续经受两次锁屏/解锁。

## 四、DPI 与多屏验证

`DesktopCapture.RefreshViewport()` 已用 Win32 客户区（物理像素），理论上正确。本卡只做验证与必要修正：

- 100% / 125% / 150% 三档；
- 副屏在主屏左侧（负坐标）时用 `--x=-2560`；
- 检查：无黑边、无偏移、无裁切、玻璃采样位置正确；
- 若发现偏移，修 `RefreshViewport` 或窗口定位，不要动页面 CSS。

## 五、不做

- 自启动（注册表 Run）留到 16b，本卡不碰；
- 不改玻璃参数、不改播放/历史逻辑、不改卡片。

## 六、验收

1. 双击两次 → 只有一个窗口；第二个进程退出；第一个恢复并置前；
2. 设置里“退出” → 弹确认；取消后继续运行；确认后干净退出；
3. `--no-confirm` 启动 → 退出无对话框；
4. 锁屏 30 秒再解锁 → 3 秒内恢复动态壁纸；锁屏期间保留最后一帧，不黑屏；
5. RDP 断开/重连 → 同上；
6. 125% 与 150% 缩放截图：无偏移/黑边；副屏负坐标同样正确；
7. `pwsh native/build-native.ps1` 通过；
8. `npm run check:core` 57/0；`npm run format:check` 通过（若改了 index.html）。

## 七、提交

```
feat: harden native shell (single instance, safe exit, capture recovery)
```

tag `robustness`。

## 八、报告

```
[16] 单实例：第二次启动是否退出/置前
[16] 退出确认：取消/确认/--no-confirm
[16] 锁屏恢复：30s 后是否自动恢复；是否保留最后一帧
[16] RDP：恢复情况
[16] DPI：100/125/150 与负坐标结果
[16] build-native / check:core / format:check：?
```
