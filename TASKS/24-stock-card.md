# 任务 24 · 股票卡（H / M / W / L）

- 状态：已完成
- 依赖：`state-v1` 已在；`npm run check:design` 当前通过
- 涉及：`index.html`、`native/src/LiveDataService.cs`、`native/src/MainWindow.cs`、新增 `validate-stock.mjs`
- 尺寸：H 2×1、M 4×2、W 6×2、L 6×3（用 `DIMENSION_OVERRIDES.stock`，不改全局 `GRID_SIZES`）

## 一、目标

新增 `stock` 卡：显示一只主股票 + 自选列表，覆盖 A 股；数据 3 秒刷新；红涨绿跌；四个尺寸信息量递进。

## 二、尺寸

```js
DIMENSION_OVERRIDES.stock = {
  H: { w: 2, h: 1 },   // 420×115
  M: { w: 4, h: 2 },   // 840×230
  W: { w: 6, h: 2 },   // 1280×230
  L: { w: 6, h: 3 }    // 1280×350
};
```

> 现有 `H` 是 2×2，`M` 是 4×3，`W` 是 6×3，`L` 是 4×6；这里只对 stock 覆盖，不影响其它卡。

## 三、原生行情桥

### 3.1 协议

页面 → 原生：

```
stock:sh600519,sz300750,sz002594
```

原生 → 页面：

```
stock:{"requestId":"...","stale":false,"items":[{...}]}
```

`MainWindow.OnWebMessage` 增加 `stock:` 分支，调用 `_liveData.StockJson(symbols, requestId)`；debug 模式写 `native-stock.json`。

### 3.2 数据源

第一版用腾讯：`https://qt.gtimg.cn/q=sh600519,sz300750`。

- **GBK**：`HttpClient` 读字节后用 `Encoding.GetEncoding(936)` 解码，不能按 UTF-8 读；
- 按 `~` 分列，先做一个探针把原始串打印出来，确认索引再写解析；
- 至少取：名称、代码、现价、昨收、今开、最高、最低、涨跌额、涨跌幅、成交量、成交额、换手率、市盈率、时间；
- 请求失败/超时 3 秒 → 返回 `error`，页面显示 `STALE` 或 `—`，不清空上一帧；
- 一次请求批量拉全部自选，不逐只请求；
- 缓存 2 秒，页面 3 秒轮询不会打爆接口。

### 3.3 刷新

- 页面侧轮询：交易时段 3s，午休/收盘 60s，周末 5min；
- 页面隐藏时暂停；
- 连续失败指数退避到 60s；
- 失败 3 次后卡片角标 `STALE · 14:52`，不弹 toast。

### 3.4 分时数据

页面 → 原生：

```
stock:minute:sh600519
```

原生 → 页面：

```json
{
  "requestId": "…",
  "symbol": "sh600519",
  "date": "2026-10-29",
  "prevClose": 1647.2,
  "source": "tencent",
  "points": [{ "t": "09:30", "p": 1650.0, "v": 1200 }]
}
```

接口二选一，**先用探针确认返回格式再写解析**：

- 腾讯：`https://web.ifzq.gtimg.cn/appstock/app/minute/query?code=sh600519`
  - JSON；`data.<symbol>.data.data` 是 `"0930 1650.00 1200"` 形式的字符串数组；
- 东方财富：`https://push2his.eastmoney.com/api/qt/stock/trends2/get?secid=1.600519&fields1=f1,f2,f3&fields2=f51,f52,f53,f54,f55,f56,f57,f58&ndays=1`
  - JSON；`data.trends` 是 `"2026-10-29 09:30,1650.00,…"`。

规则：

1. 时间统一转 `HH:MM`，只保留 09:30–11:30 与 13:00–15:00；
2. `prevClose` 取报价快照的昨收；接口没有就取第一个点；
3. 同一 symbol 同一天只拉一次，缓存 60 秒；
4. 失败返回 `{error, detail}`，不抛异常；debug 写 `native-stock-minute.json`；
5. 只拉**当前主显示**的股票，自选列表不拉分时。

## 四、前端

### 4.1 数据模型

```js
{
  symbol: "sh600519", name: "贵州茅台", price: 1682.4, prevClose: 1647.2,
  open: 1650, high: 1690, low: 1648.1, change: 35.2, changePct: 2.14,
  volume: 34200, amount: 5730000000, turnover: 0.27, pe: 28.4,
  marketCap: 2110000000000, time: "14:52:11", stale: false
}
```

### 4.2 各尺寸内容

| 尺寸 | 内容 |
|---|---|
| H 2×1 | 名称/代码、现价、涨跌幅、时间；不做列表 |
| M 4×2 | 左现价+涨跌，右 6 项指标（高/低/量/额/换手/PE），底部 5 日 sparkline |
| W 6×2 | 左主股现价+分时线，右自选 4 行 |
| L 6×3 | 大现价 + 分时面积图 + 8 项指标 + 自选 3 行 |

- 红涨绿跌（A 股），设置可切“美股约定”；
- 同时用 ▲/▼ 与正负号，不只靠颜色；
- 数字等宽、千分位、两位小数；
- 头部固定 `A 股 · 交易中 · 14:52:11`，状态枚举：`交易中 / 午休 / 已收盘 / STALE / ERROR`。

### 4.3 切换主显示（按已验证的交互）

| 尺寸 | 主路径 | 辅助 |
|---|---|---|
| W / L | 点自选行 → 升为主显示，行高亮 | 左右滑动主区；`‹ ›` |
| M | 主价格区左右滑动 | `‹ ›` + `2/5` 计数 |
| H | 左右滑动 | `‹ ›` + 计数 |

规则：

1. 横向位移 > 24px 才切换，`touch-action: pan-y`，两端回弹不循环；
2. 点行后用 120ms 淡入，不弹 toast；列表顺序不重排；
3. `‹ ›` 触屏常显 32×32，键盘左右键在卡片聚焦时可用；
4. `selectedSymbol` 存 `state.cards.stock.selected`，刷新保持；
5. `boardEditing` 为真时禁用切换，只响应拖拽/缩放；
6. `aria-live="polite"` 播报新股票；`prefers-reduced-motion` 去掉淡入。

### 4.4 分时图

**数据合并**

1. 卡片挂载、切换主股、跨日 → 请求 `stock:minute:`，先画全天基线；
2. 每次报价 tick → 追加 `{t, p}`；**同一分钟只保留最后一个价**（replace，不 push）；
3. 交易时段外不追加；
4. 每 60 秒重拉一次分时并合并：接口有的分钟以接口为准，当前分钟以本地最新 tick 为准；
5. 分时接口失败 → 从当前 tick 开始画，角标 `SAMPLED`，不假装有全天数据。

**坐标**

- x：240 个交易分钟（上午 120 + 下午 120），**午休压缩为 0 宽**，11:30 与 13:00 相邻；
- y：`min/max(points, prevClose)` 上下各留 5%；
- 昨收画虚线；线色按最后价对昨收（红/绿）；线下渐变到透明。

**渲染**

- SVG `path`，240 个点左右，`vector-effect:non-scaling-stroke`；
- 每 3 秒只更新最后一个点与 `d` 属性，不重建整张卡；
- 尺寸变化时全量重算；
- 15:00 后冻结；停牌画昨收水平线并标“停牌”；
- 空状态“今日暂无分时”。

### 4.5 新卡规范

- 新卡用 `@container`（`container-type: inline-size`），不写 `[data-size]` 选择器；
- 字号只用 14/16/20/22/26/34；
- 模板、CSS、JS 与注册表一次加齐；
- 注册表：`id:'stock'`、`title:'自选股'`、`group:'system'`、`tier:'extra'`、`sizes:['H','M','W','L']`、`defaultSize:'M'`、`tag:'A 股 · LIVE'`。

## 五、设置

- `baros-stock-watchlist-v1`：默认 `["sh600519","sz300750","sz002594","sh601318"]`；
- 第一版只读默认 + 一个逗号分隔输入框（放在现有设置面板的“更多”分组），不做拖拽排序；
- 颜色约定 `baros-stock-colors-v1`：`cn` / `us`，默认 `cn`。

## 六、验收（`validate-stock.mjs`）

注入 `stock:` 消息：

1. H/M/W/L 四个尺寸都能渲染，无重叠/裁切/溢出；
2. 涨跌颜色正确（+2.14 红、-0.48 绿），符号与百分比齐全；
3. W/L 点击第二行 → 主显示切换，行高亮，列表顺序不变；
4. 模拟横向滑动（pointerdown/move/up）→ 切换，计数从 `1/4` 变 `2/4`；
5. `‹ ›` 与键盘左右键可用；
6. `boardEditing` 时滑动/点击不切换；
7. 刷新后 `selectedSymbol` 保持；
8. `stale:true` 显示 `STALE`；`error` 时保留上一帧并显示错误角标；
9. 注入 240 点分时 → 曲线渲染，11:30 与 13:00 相邻、午休无空档；
10. 同一分钟连续 3 次报价 → 序列里只有 1 个点，取最后一个价；
11. 分时接口返回 `error` → 角标 `SAMPLED`，曲线从当前 tick 开始，不显示全天；
12. 15:00 后的报价 → 不再追加，曲线冻结；
13. 切换主股 → 旧曲线清空，新股票重新拉分时；
14. 单次 tick 更新不重建整张卡（MutationObserver 统计节点变更 ≤ 2）；
15. `npm run check:design` 通过；无 console error。

## 七、风险

- 腾讯/新浪接口是非官方，字段或反爬可能变；解析层独立，接口挂了能换源；
- 分时接口同样非官方，且可能延时；失败必须降级为 `SAMPLED`，不能画假的全天曲线；
- 非交易时段的数据是收盘价，必须显示“已收盘”，不能假装实时；
- 股票数据不进状态导出（属于运行时数据）。

## 八、提交

```
feat: stock card with watchlist and four sizes
```

tag `stock-card`。

## 九、报告

```
[24] 接口探针：字段索引确认
[24] H/M/W/L：溢出/重叠
[24] 交互：点行 / 滑动 / 箭头 / 键盘
[24] 分时：全天 240 点 / 午后压缩 / 同分钟去重
[24] 分时失败：SAMPLED 降级
[24] 编辑态禁用：通过
[24] stale/error：显示
[24] check:design：通过
```
