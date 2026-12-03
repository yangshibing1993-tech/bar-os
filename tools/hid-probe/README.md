# mini-i HID 探针

只做一件事：**看 mini-i 在切换数字滤波器时，USB HID 上有没有可读的变化。**

- 不登录、不联网、不读音频；
- 只枚举 HID 接口并记录输入/feature 报告的字节；
- 日志是本地的 `.jsonl`。

## 1. 编译

```powershell
pwsh .\build.ps1
```

生成 `HidProbe.exe`（.NET Framework 4.x，无需安装依赖）。

## 2. 列出设备

```powershell
.\HidProbe.exe --list
```

找 `Matrix` / `mini-i` 的那几行，记下 `idx`、`VID/PID`、`usage page`。

mini-i 通常会出现多个 HID 接口：

- `usage page 0x000C`：音量/媒体键；
- `usage page 0xFF00` 或其它厂商页：控制协议最可能在这里；
- 有的接口 `input=0`，只有 feature report。

### 本机已经探测到的 mini-i

| idx | usage | 报告 | 说明 |
|---|---|---|---|
| 1 | `0x000C/0x0001` | input 2 bytes | `User HID Interface`，可能有按键/旋钮事件 |
| 5 | `0xFF00/0x0001` | feature 65 bytes | `mini-i Series (MQA HID)`，返回固定文本 |

idx 5 的 feature 0 当前内容：

```text
MQADecoder 2.5.0+1348,0x11,[b65a6e2e],[],[not set]
```

这是 MQA 解码器状态，不一定包含 PCM 滤波器。滤波器是否也在这条通道上，需要切换时观察。

## 3.1 两种观察方式

### A. 轮询 feature（适合 idx 5）

```powershell
.\HidProbe.exe --poll --index 5 --id 0 --duration 60
```

只打印**变化**。运行后切滤波器 FAST → SLOW → FAST；如果文本里的 `[not set]` 或其它字段变了，就说明协议在这。

### B. 监听 input（适合 idx 1）

```powershell
.\HidProbe.exe --watch --index 1 --duration 60
```

默认只打印变化；加 `--all` 会打印每一条（可能很密）。

### C. 扫描 feature ID

```powershell
.\HidProbe.exe --scan --index 5 --duration 5
```

会读 0–255 的 feature report；本机实测所有 ID 返回同一份载荷，说明设备忽略报告 ID。

先试厂商页；没有输入报告时再试其它 idx。

## 3. 监听并切滤波器

```powershell
.\HidProbe.exe --watch --index 3 --duration 60
```

或按名字匹配：

```powershell
.\HidProbe.exe --watch --match "mini" --duration 60
```

运行后：

1. 先在 DAC 上把滤波器切到 **FAST**，等 2 秒；
2. 切到 **SLOW**，等 2 秒；
3. 再切回 **FAST**；
4. 同时可以切一次输入采样率（44.1 ↔ 48），看有没有对应变化。

窗口会打印：

- 初始 baseline 报告；
- 每次字节变化：`[first change @ 7: 00 -> 01]`；
- 结束时的“变化过的字节位置”。

日志文件：`hid-probe-YYYYMMDD-HHmmss.jsonl`。

## 4. 如果输入报告一直为空

很多 HID 只支持 feature report 读取。探针启动时会自动 dump feature report 0–15；把那一段输出发回来。

还可以试其它接口：

```powershell
.\HidProbe.exe --list
.\HidProbe.exe --watch --index 4 --duration 60
```

## 5. 把什么发回来

1. `--list` 的完整输出；
2. `--watch` 的控制台输出（含 baseline、变化行、结束汇总）；
3. `hid-probe-*.jsonl` 文件；
4. 你切换的顺序（FAST → SLOW → FAST，以及有没有切采样率）。

## 6. 结论怎么读

- **切滤波器时有字节变化** → 协议在 HID 上，可以继续做只读解析，甚至做卡片；
- **只有 feature report 变化** → 也能读，但需要先知道哪个 report id 对应滤波器；
- **完全没有变化** → 滤波器不通过 HID 暴露，软件侧读不到，只能看 DAC 屏幕。

## 注意

- HID 协议未公开，固件升级可能改变字节含义；
- 不要用这个工具写设备（它只读）；
- 如果打开设备失败，试试管理员权限；有些 HID 接口被厂商驱动独占。
