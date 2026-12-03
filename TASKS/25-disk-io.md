# 任务 25 · 磁盘与 IO 卡（S / M）

- 状态：已完成
- 依赖：`check:design` 通过；`metrics:` 通道已在
- 涉及：`index.html`、`native/src/SystemMonitor.cs`、新增 `validate-disk.mjs`
- 尺寸：S 2×3、M 4×3（现有尺寸，不加新码）

## 一、目标

新增 `disk` 卡：显示磁盘容量与实时读写。S 尺寸只看系统盘，M 尺寸看全部盘。

## 二、原生数据

`SystemMonitor.Collect()` 增加：

```json
"drives": [
  { "name": "C:", "label": "系统", "total": 1024000000000, "free": 312000000000,
    "readBps": 12500000, "writeBps": 4300000, "ready": true }
],
"disk": { "readBps": 12500000, "writeBps": 4300000, "queue": 0.4 }
```

规则：

- 容量用 `DriveInfo.GetDrives()`，只保留 `IsReady` 的固定盘；
- 吞吐用 `PerformanceCounter("LogicalDisk", "Disk Read Bytes/sec", "_Total")` 与 `Disk Write Bytes/sec`；`NextValue()` 在采样循环里调用；
- 单盘吞吐拿不到就填 `null`，不要用 0 冒充；
- 队列长度可选，拿不到就省略；
- 任何异常只影响 `drives`，不能让整个 `metrics:` 失败；
- 采样频率沿用现有 metrics 周期（约 1 秒）。

## 三、前端

### 3.1 注册表

`id:'disk'`、`title:'磁盘'`、`desc:'容量与实时读写'`、`group:'system'`、`tier:'extra'`、`sizes:['S','M']`、`defaultSize:'S'`、`tag:'DISK · LIVE'`。

### 3.2 S 2×3（420×470）

- 系统盘名称 + 已用百分比大数字；
- 一条容量条（已用/总量）；
- 两行：`读 12.5 MB/s`、`写 4.3 MB/s`；
- 底部：剩余空间 `312 GB 可用`；
- 数据缺失：`—`。

### 3.3 M 4×3（840×470）

- 顶部：总读写（`读 12.5 MB/s · 写 4.3 MB/s`）；
- 中间：每个盘一行，盘符 + 标签 + 容量条 + `312 / 1024 GB`；
- 盘数超过 4 个时只显示前 4 个，末尾 `+N`；
- 底部：总队列（有则显示，无则省略）。

### 3.4 规范

- 新卡用 `@container`，不写 `[data-size]`；
- 字号只用 14/16/20/22/26/34；
- 容量条颜色用语义色，不跟随涨跌色；
- 数据 1 秒更新，页面隐藏时暂停渲染（沿用现有可见性门控）。

## 四、验收（`validate-disk.mjs`）

注入 `metrics:` 消息：

1. S：系统盘剩余/总量/百分比/读写四项正确；
2. M：多盘渲染，超过 4 个显示 `+N`；
3. `readBps: null` → 显示 `—`，不显示 0；
4. `drives: []` → 空状态“未检测到磁盘”，不报错；
5. S/M 切换无裁切/重叠；
6. `npm run check:design` 通过；无 console error。

## 五、边界

- 不显示 SMART、温度、健康度（需要额外权限与库）；
- 不做“清理磁盘”等写操作；
- 不改 `hardware` 卡现有的存储信息（如果以后有，则复用同一份 `drives`）。

## 六、提交

```
feat: disk capacity and io card
```

tag `disk-card`。

## 七、报告

```
[25] drives 字段：C/D 盘
[25] 读写速率：MB/s 换算
[25] 空状态 / null：通过
[25] check:design：通过
```
