# 任务 26 · 修复 Recent 偶发缺封面

- 状态：已完成
- 依赖：23 完成后做（避免和 Cursor 同时改 `index.html`）
- 涉及：`native/src/MediaService.cs`、`index.html`、新增 `validate-music-cover.mjs`
- 优先级：用户可见 bug，排在 23 之后、25 之前

## 一、现象

音乐卡底部 `RECENT · LOCAL` 有时候没有封面，只显示渐变占位；同一首歌在主播放区却能看到封面。

## 二、根因（两处）

### 2.1 40KB 上限把封面丢了

- `MediaService.ReadCover` 目前把 SMTC 缩略图原图转成 base64，上限 8MB；
- 前端 `playCover()` 只接受 `< 40 * 1024` 的 data URL；
- 常见封面 50–300KB → 主播放区用 `media.cover` 原图能显示，历史记录却被 `playCover` 丢弃。

### 2.2 第一帧没封面，之后再没补

- `recordPlaybackTick` 在“切歌第一帧”创建历史行；此时 SMTC 的 cover 可能还没读到；
- 后续帧会补 `row.cover`，但如果用户很快切歌，这一行就永远没有封面；
- 暂停状态下也不补（暂停分支只更新 `lastAt`）。

### 2.3 附带问题：历史体积

- 400 条 × 40KB 最坏 16MB，超过 localStorage 配额；
- 写失败后 `flushPlayHistory` 会一直重试，历史可能停止更新。

## 三、修复

### 3.1 原生：封面先缩到 128px

`MediaService.ReadCover` 改为：

1. 读取缩略图流后，用 WPF 解码：
   ```csharp
   BitmapDecoder decoder = BitmapDecoder.Create(input, BitmapCreateOptions.PreservePixelFormat, BitmapCacheOption.OnLoad);
   BitmapFrame frame = decoder.Frames[0];
   double scale = Math.Min(1.0, 128.0 / Math.Max(frame.PixelWidth, frame.PixelHeight));
   TransformedBitmap resized = new TransformedBitmap(frame, new ScaleTransform(scale, scale));
   JpegBitmapEncoder encoder = new JpegBitmapEncoder { QualityLevel = 75 };
   encoder.Frames.Add(BitmapFrame.Create(resized));
   ```
2. 编码到 `MemoryStream`，转 `data:image/jpeg;base64,…`；
3. 若结果 > 32KB：降到 96px / quality 60 重试一次；
4. 仍超限或解码失败 → 返回 `null`，由前端用渐变占位，**不要回传原图**；
5. 保持现有 `_coverTrack` 缓存。

### 3.2 前端：补封面 + 限体积

1. `playCover()` 上限改成 `32 * 1024`，并且只接受 `data:image/`；
2. 每帧 `applyIntegrationPayload` 后，如果 `media.cover` 存在：
   - 找到当前 `key + day` 的行 → 即使 `playing` 为 false 也补 `row.cover`；
   - 当前行不存在 → 不新建（避免暂停时凭空记一条）。
3. `prunePlayHistory()` 在按 `lastAt` 排序后：
   - 保留最近 **120 条**的 `cover`；
   - 其余行删除 `cover` 字段（保留标题/时长，渲染渐变占位）。
4. `flushPlayHistory()` 遇到配额异常：
   - 先重试一次**去掉所有 cover** 的 payload；
   - 成功则保留历史（封面降级），不再无限重试；记 `warnState`。

### 3.3 迁移

- 旧历史里的封面按新规则处理：加载时保留，`prune` 后只留最近 120 条；
- 不要求用户清空历史；旧的缺封面行在再次播放时会自动补上。

## 四、验收（`validate-music-cover.mjs`）

1. `playCover`：8KB data URL 接受；64KB 拒绝；`http(s)` 接受；非图片 data URL 拒绝；
2. 模拟切歌：第一帧无 cover → 行 cover 为空；第二帧带 cover → 行 cover 更新，Recent 出现 `<img>`；
3. 暂停状态收到 cover → 仍然补到当前行；
4. 200 行带 cover 的历史 → 加载后只有 120 行保留 cover，其余为空，JSON < 4MB；
5. `localStorage.setItem` 抛配额异常 → 退化为无 cover 写入，历史条数不丢；
6. 主播放区与 Recent 的封面一致（同一首歌）；
7. `npm run check:design` 通过；无 console error。

## 五、手动验收

1. 构建原生版，播放 QQ 音乐，检查 `native-media.json` 的 `cover` 长度 < 32KB，尺寸约 128px；
2. 连续切 5 首歌，Recent 三条都有封面或渐变占位，不出现破图；
3. 断网/无封面歌曲：显示渐变 + `QQ MUSIC` 标签，不显示 `alt` 破图。

## 六、提交

```
fix: downscale smtc cover and backfill recent history
```

tag `music-cover`。

## 七、报告

```
[26] 原生封面尺寸/大小：?px / ?KB
[26] playCover 边界：8KB 接受 / 64KB 拒绝
[26] 切歌补封面：第二帧生效
[26] 暂停补封面：生效
[26] 120 条封面上限：通过
[26] 配额降级：历史不丢
```
