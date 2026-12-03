# 桌面看板 · 音乐专注版面 — MVP 需求文档

## 项目背景

开发一个开源桌面看板应用（推荐 Tauri + React/Vue），其中包含一个"专注音乐"版面，用于展示当前播放状态并提供轻量控制。数据来源优先使用**系统媒体会话（Windows SMTC）**，不依赖 QQ 音乐私有协议。

## 选定功能清单

| 编号 | 功能 | 优先级 | 数据来源 |
|------|------|--------|----------|
| 1 | 正在播放卡 | P0 | SMTC 媒体会话 |
| 2 | 播放/暂停/切歌控制 | P0 | SMTC 控制指令 |
| 3 | 封面取色 → 背景渐变 | P1 | 封面图片分析 |
| 5 | 最近播放回溯 | P1 | 本地播放历史记录 |

---

## 功能详细说明

### 功能 1：正在播放卡

**目标**：在看板中展示当前 QQ 音乐（或其他播放器）正在播放的曲目信息。

**数据字段**：
- 歌名（Title）
- 歌手（Artist）
- 专辑名（Album Title）
- 专辑封面（Thumbnail）
- 当前进度（Position）
- 总时长（Duration）

**交互与视觉**：
- 卡片布局：封面图（左侧或顶部）+ 文字信息（右侧或底部）
- 实时进度条：随播放自动推进，可点击/拖拽 seek
- 当无歌曲播放时，显示占位状态（如"暂无播放"或静态封面）

**技术要点**：
- Windows：通过 `GlobalSystemMediaTransportControlsSessionManager` 获取当前会话
- 监听 `MediaPropertiesChanged` 和 `PlaybackInfoChanged` 事件实现实时更新
- 按 AppId（`QQMusic.exe`）过滤会话，避免与其他播放器冲突

### 功能 2：播放/暂停/切歌控制

**目标**：在看板中提供基础播放控制，无需切换到 QQ 音乐窗口。

**控制指令**：
- 播放 / 暂停（Toggle Play/Pause）
- 上一首（Previous）
- 下一首（Next）
- 进度拖拽（Seek to position）

**交互**：
- 按钮式控制栏，悬停显示
- 播放/暂停按钮状态与当前播放状态同步

**技术要点**：
- 通过 SMTC Session 的 `try_play_async()` / `try_pause_async()` 等方法发送指令
- 注意处理"无活跃会话"时的按钮禁用状态

### 功能 3：封面取色 → 背景渐变

**目标**：从当前专辑封面提取主色调，动态改变看板背景，营造沉浸式氛围。

**实现逻辑**：
1. 从 SMTC 获取封面缩略图（或本地缓存原图）
2. 使用颜色提取算法（如 ColorThief / 像素采样取中位数）提取 2-3 个主色
3. 生成径向渐变或线性渐变作为看板背景
4. 切歌时平滑过渡（CSS transition 或渐变动画）

**视觉要求**：
- 渐变柔和，不刺眼，确保文字可读性
- 可叠加毛玻璃（backdrop-filter: blur）提升质感
- 支持"跟随系统主题色"的开关作为备选

### 功能 5：最近播放回溯

**目标**：在看板中展示最近播放过的曲目列表，方便快速回溯。

**数据来源方案**（推荐本地记录，不依赖授权）：
- 监听 SMTC 的曲目切换事件（`MediaPropertiesChanged`）
- 每次切歌时将当前曲目信息写入本地存储（JSON 文件或轻量数据库如 SQLite）
- 去重策略：同一曲目在 N 分钟内重复播放只记录一次

**视觉呈现**：
- 横向滚动卡片列表 或 纵向简洁列表
- 每张卡片：小封面 + 歌名 + 歌手 + 播放时间（如"3 分钟前"）
- 点击卡片：通过 SMTC 发送"播放"指令并 seek 到该曲目（如果仍在队列中）

**边界情况**：
- 首次启动无历史：显示空状态引导
- 历史上限：默认保留最近 50 首，可配置

---

## 技术栈建议

| 层级 | 推荐方案 |
|------|----------|
| 桌面壳 | Tauri (Rust + WebView) 或 Electron |
| 媒体采集 | Windows: `winrt-windows-media-control` (Rust) 或 `@electron/...` (Node) |
| 前端框架 | React / Vue / Svelte |
| 样式 | Tailwind CSS + CSS Variables（动态主题色） |
| 本地存储 | JSON 文件（MVP）→ SQLite（后续） |
| 颜色提取 | `color-thief` / `node-vibrant` / 自写 Canvas 采样 |

---

## 非目标（本次 MVP 不做）

- ❌ 歌词显示（逐字/逐行）
- ❌ 音频频谱可视化（WASAPI loopback）
- ❌ QQ 音乐私有协议逆向
- ❌ 登录授权 / 歌单同步
- ❌ 跨平台支持（先聚焦 Windows）

---

## 架构提示

```
music-widget/
├── media-session.ts      # SMTC 封装：读取状态 + 发送控制
├── playback-history.ts   # 本地播放历史记录与读取
├── color-extractor.ts    # 封面取色逻辑
├── components/
│   ├── NowPlayingCard.tsx
│   ├── PlayerControls.tsx
│   ├── DynamicBackground.tsx
│   └── RecentTracks.tsx
└── store/                # 状态管理（Zustand / Pinia）
```
