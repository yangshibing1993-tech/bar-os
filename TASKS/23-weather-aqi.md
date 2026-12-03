# 任务 23 · 天气 N(4×4) / K(3×4) + 空气质量

- 状态：待执行
- 依赖：`test-core-gate` / `state-v1` 已在；`git status` 干净
- 涉及：`index.html`、`native/src/LiveDataService.cs`、新增 `validate-weather-aqi.mjs`
- 尺寸：新增 `N = 4×4`、`K = 3×4`；天气同时保留 S/M/W/Q/R/E

## 一、目标

1. 天气卡新增两个尺寸：N 4×4（主推）、K 3×4；
2. 两种尺寸都走 A 布局：**左天气 / 右空气，底部逐小时**；
3. 天气数据里带上空气质量（AQI / PM2.5 / PM10 / O₃ / NO₂）。

## 二、尺寸注册

`GRID_SIZES` 增加：

```js
N: { w: 4, h: 4 },
K: { w: 3, h: 4 }
```

- 只把 `N`、`K` 加进 `CARD_REGISTRY` 里 weather 的 `sizes`；
- 不要给其它卡开这两个尺寸；
- `DIMENSION_OVERRIDES` 不动。

## 三、原生数据（`LiveDataService.WeatherJson`）

在现有 forecast 请求之后，用同一组 `latitude/longitude` 再请求：

```
https://air-quality-api.open-meteo.com/v1/air-quality
  ?latitude=…&longitude=…
  &current=european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide
  &timezone=auto
```

在返回 JSON 中增加：

```json
"air": {
  "aqi": 42,
  "level": "优",
  "pm25": 18,
  "pm10": 32,
  "o3": 61,
  "no2": 14,
  "advice": "适合开窗通风",
  "updatedAt": "2026-10-29T14:00"
}
```

规则：

- AQI 分级：0–50 优 / 51–100 良 / 101–150 轻度 / 151–200 中度 / 201–300 重度 / >300 严重；
- 建议文案按级别给固定短句，不在前端拼；
- 空气请求失败 → `air: null`，天气其余字段照常返回，**不能让整张卡失败**；
- 缓存沿用现有天气请求，不额外加定时器。

## 四、前端渲染

模板增加节点：`[data-air-aqi]`、`[data-air-level]`、`[data-air-pm25]`、`[data-air-pm10]`、`[data-air-o3]`、`[data-air-no2]`、`[data-air-advice]`。

### N 4×4（840×470）

- 头部：城市 · 日期 · `LIVE · n 分钟前`；
- 左栏 58%：温度 64px、天气、三个 chip（体感/湿度/风）；
- 右栏 42%：AQI 40px + 级别、污染物 2×2、建议一句；
- 底部：6 格逐小时；
- 字号只用 14/16/20/22/26/34，温度 64px 属于展示数字，不进入正文层级。

### K 3×4（630×470）

- 温度 50px，AQI 32px；
- chip 两行（体感/湿度，风单独一行）；
- 污染物仍 2×2；
- 逐小时 4 格；
- 建议缩成短语（“适合开窗”）。

### 其它尺寸

- M/W/Q/R：AQI 作为右上角小徽标（数字 + 级别），不展开污染物；
- S：只显示一个小圆点，颜色按级别；`aria-label` 带 AQI；
- 数据缺失：所有尺寸显示 `—`，不隐藏区块、不回退演示值。

## 五、错误与真伪

- `air` 为 null 或字段缺失：显示 `AQI —`，tag 保持天气的 `LIVE`；
- 空气数据时间与天气不同：卡片右下角显示 `AQI · 14:00`；
- 不新增 `DEMO` 标注，因为这是实时数据；失败时显示 `OFFLINE`。

## 六、验收（`validate-weather-aqi.mjs`）

用 Playwright 注入 `weather:` 消息（参考现有天气测试）：

1. N 尺寸：温度、AQI、四项污染物、6 个逐小时全部存在；
2. K 尺寸：温度 50px、4 个逐小时、chip 不溢出；
3. `air: null`：AQI 显示 `—`，页面无 error，天气其余正常；
4. AQI 分级：42 → 优，128 → 轻度，颜色/级别对应；
5. 尺寸切换：N ↔ K ↔ M ↔ S 无裁切、无重叠；
6. `npm run check:design` 通过；
7. 页面无 console error。

## 七、提交

```
feat: weather N/K sizes with air quality
```

tag `weather-aqi`。

## 八、报告

```
[23] N/K 尺寸：切换正常 / 溢出
[23] AQI 字段：实时 / null 回退
[23] 分级颜色：42/128/220 对应
[23] check:design：通过
[23] 截图：N、K、S 各一张
```
