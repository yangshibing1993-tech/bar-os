# 任务 15 · 播放历史落盘（让音乐套件从演示变真）

- 状态：待执行
- 前置：`state-v1`、`cards-20`、`prettier-format` 都已提交；`git status` 干净
- 涉及：`index.html`、新增 `validate-play-history.mjs`
- 目标：把 SMTC 的当前曲目累积成本地历史，驱动「最近播放」「每日专辑墙」「播放时长徽章」

## 一、为什么做

现在这三处都是假数据：

- 音乐卡的 `RECENT` 列表来自 `MUSIC_TRACKS` 演示数组；
- `albumwall` 用 `MUSIC_ALBUMS`（从演示数组去重）；
- `playtime` 的 102 分钟、七天柱状、三枚徽章全是硬编码。

原生已经每 2 秒送来 `nativeIntegration.media`（`title / artist / album / cover / playing / duration / position / connected`）。只差一层历史。

## 二、数据层

### 2.1 键与结构

```js
const PLAY_HISTORY_KEY = 'baros-play-history-v1';
// { v:1, tracks:[ { key, title, artist, album, cover, day, seconds, lastAt } ] }
```

- `key = artist + '|' + title + '|' + album`；
- `day = YYYY-MM-DD`（本地时区）；
- 只保留最近 **60 天**、最多 **400 条**；
- `cover` 仅在 `data:` 且长度 < 40KB，或 `http(s)` URL 时保存；否则留空（用渐变封面）。

历史**不进**状态导出（`12b` 的导出只含配置）。

### 2.2 记录

在 `applyIntegrationPayload()` 里、`nativeIntegration = payload` 之后调用：

```js
recordPlaybackTick(payload.media);
```

规则：

1. `media.playing !== true` 或没有 `title` → 不累计，只更新 `lastAt`（可选）；
2. 用 `media.receivedAt` 与上一 tick 的时间差累计，单次最多 10 秒（防休眠跳变）；
3. 曲目变化 → 结算上一首，新建一条；
4. 同一首累计 ≥ 30 秒才算“有效播放”，进入专辑墙与徽章统计；
5. 每 5 秒防抖写一次 `localStorage`；`visibilitychange` 隐藏时立即写；
6. 解析失败 → 放弃本次写入，保留旧值，记 warning（沿用 `STATE_WARNINGS`）。

## 三、展示层

### 3.1 音乐卡「最近播放」

- 用历史里 `lastAt` 最近的 3 首，渲染现有 `.music-history` 结构；
- 标题、艺人、封面沿用 `musicCoverHTML`；
- 历史为空 → 显示“播放后自动记录”，不要回退演示曲目；
- 区域标签改为 `RECENT · LOCAL`。

### 3.2 每日专辑墙 `albumwall`

- 今日曲目按专辑分组，取有效播放的专辑；
- 统计：今日曲目数、不同专辑数；
- 选中专辑：显示专辑名 + 总时长；
- 空状态：“今天还没有有效播放（≥30 秒）”；
- 标签 `TODAY · LOCAL`，去掉“当前为本地演示”。

### 3.3 播放时长徽章 `playtime`

- 今日总时长 = 当天 `seconds` 求和；
- 七日柱状 = 最近 7 天（含今天）的每日秒数；
- 目标保持 120 分钟；
- 徽章按真实数据计算：
  - 今日 ≥ 60 分钟；
  - 连续 7 天 ≥ 30 分钟；
  - 本周 ≥ 600 分钟；
- 标签 `LOCAL`（不是 `LOCAL DEMO`）；
- 空状态：0 分钟 + 未获得徽章，不显示假数字。

## 四、边界

- 只在 `NATIVE_SHELL` 且 `media.connected` 时记录；网页演示模式显示空状态；
- 不请求任何外部 API；封面缺失时用现有渐变封面；
- 不改播放控制、进度条、seek 逻辑；
- 不改玻璃、字号、tier；
- 历史写入失败不能影响播放卡渲染。

## 五、测试（`validate-play-history.mjs`）

用 Playwright `page.clock` 控制时间：

1. 空历史：`albumwall` 显示空态、`playtime` 为 0 分钟、音乐卡 recent 显示“播放后自动记录”；
2. 播放 A 30 秒：`recordPlaybackTick` 若干次后，历史有 1 条，`albumwall` 统计 +1，`playtime` 今日 ≥ 0.5 分钟；
3. 切到 B 后再切回 A：历史 2 条，最近顺序正确；
4. 有效播放门槛：只播 10 秒的 C 不进入专辑墙；
5. reload 后历史仍在（localStorage）；
6. 损坏的 `baros-play-history-v1`：页面正常、显示空态、旧数据不被覆盖；
7. `npm run check:core` 57/0；`npm run format:check` 通过；
8. 页面无 error。

> 测试可调用 `window.__BAROS_PLAY__ = { tick, history, render }`（只读/注入用），但**不要**为测试在 UI 里加假数据。

## 六、提交

```
feat: persist play history and drive music suite
```

tag `play-history`。

## 七、报告

```
[15] 历史条数 / 有效播放门槛：?
[15] recent / albumwall / playtime：真实数据 or 空态
[15] reload 持久化：通过/失败
[15] 损坏键回退：通过/失败
[15] check:core / format:check：?
```
