# 系统设计与设计标准

> 本文讲「整个系统怎么搭起来的、数据怎么流、想扩展时标准步骤是什么」。卡片 UI 的**逐像素规范**在 [CARD-DESIGN-SPEC.md](CARD-DESIGN-SPEC.md)，两者配合阅读。

## 1. 总体架构

```
┌────────────────────────────────────────────────────────────┐
│  原生壳（native/src，.NET Framework 4.8 + WPF）              │
│  ┌────────────┐  ┌──────────────┐  ┌─────────────────────┐ │
│  │ 窗口/DPI   │  │ 数据采集服务   │  │ WebView2 容器        │ │
│  │ App/Main   │  │ LiveData/     │  │ 加载 content/        │ │
│  │ Window     │  │ SystemMonitor │  │ index.html          │ │
│  └────────────┘  └──────┬───────┘  └──────────┬──────────┘ │
│                         │   JSON / 原生桥       │ JS 注入    │
└─────────────────────────┼──────────────────────┼────────────┘
                          │                      │
              ┌───────────▼──────────────────────▼──────────┐
              │  index.html（单文件前端）                      │
              │  · CARD_REGISTRY → 四张表派生                  │
              │  · 卡片模板 / data-tier / 玻璃渲染             │
              │  · 状态 schema（baros-state-v1）              │
              └─────────────────────────────────────────────┘
```

三条原则：

1. **前端是单文件**。所有 CSS / 结构 / 脚本都在根目录 `index.html`；`dist/` 与 `native/build/*/content/` 都是构建副本，只读不改。
2. **原生壳很薄**。它只做三件事：开窗口、采数据、把数据喂给页面；不做界面逻辑。
3. **壁纸永远画在页面里**。这是玻璃效果的硬约束（见 §4）。

## 2. 数据流

本机数据有三条进入前端的路径，共用同一套「真伪标注」：

| 路径 | 场景 | 例子 |
| --- | --- | --- |
| 原生壳注入 | 发行版运行时 | SMTC 播放信息、硬件读数、桌面捕获 |
| Vite `/api` 桥 | 前端开发调试 | `/api/agent-usage`、`/api/weather`、`/api/endfield` |
| `data/` 静态文件 | 采集器落盘 | `data/agent-usage.json`、`data/dock-icons.js` |

`vite.config.js` 里的桥（`agentUsageBridge` / `endfieldBridge` / `weatherBridge` / `dockStaticAssets`）是为了让前端在**没有原生壳**时也能开发——它们模拟原生壳会送来的数据。因此**加一种数据源时，通常要同时改三处**：采集器、原生桥（或 `/api` 桥）、前端卡片。标准步骤见 §6。

## 3. 前端结构（`index.html` 内部）

- **`CARD_REGISTRY`**：唯一卡片清单（id、尺寸集合、默认布局、tier）。四张派生表（尺寸枚举、默认布局、tier 限制……）都由它生成，**不要另立第二份清单**。
- **尺寸系统**：网格固定 12 列 × 6 行、`gap: 9px`；卡片宽度取 12 的约数（1/2/3/4/6 列），高度 1–6 行。
- **`data-tier` + `TIER_LIMITS`**：同一张卡在不同尺寸下显示不同信息量。靠「先隐藏、再按需显示」渐进披露，**不靠缩字**。
- **玻璃渲染**：`createGlassFilter`（滤镜链）、`paintGlassBorders`（描边公式）、`assets/liquid-*`（位移图）与 `--glass-blur` / sheen 是玻璃观感的核心，**公式与资源不得改**。
- **状态**：单一根状态 `baros-state-v1`（旧键双写到 `stateCache`），支持导出 / 导入。

## 4. 不可破坏的约束（玻璃契约）

这些是踩过的坑，**改任何卡片或样式前必须对照**：

1. `.glass-warp` 必须是 `.widget-card` 的**直接绝对定位子层**，不得包 wrapper。
2. 壁纸必须画在**页面内**（背景图 / canvas / img）；`backdrop-filter` 采样不到下层原生窗口，所以不能移到原生层。
3. 壁纸与 `.glass-warp` 之间禁止 `filter`、`opacity<1`、`transform`、`will-change`、`contain:paint`、`isolation:isolate`、`clip-path`（会裁掉采样）。
4. 不改 `createGlassFilter` / `paintGlassBorders` 公式；不为「性能」私自降低 `--glass-blur` 或去掉 sheen。
5. 不做「玻璃对比度保险」：不在文字下垫半透明底色、不加 `text-shadow`、不为对比度强制提高玻璃底色。

## 5. 目录职责

| 路径 | 职责 | 可改？ |
| --- | --- | --- |
| `index.html` | 前端唯一源文件 | ✅ 改这里 |
| `assets/` | 玻璃位移图、应用图标 | 谨慎（玻璃资源受约束） |
| `data/` | 运行时数据（含 `.example`） | 采集器写，不手改真实数据 |
| `collectors/` | 本机数据采集脚本 | ✅ |
| `native/src/` | 原生壳 C# 源码 | ✅ |
| `native/sdk/` `hardware/` `media-sdk/` | vendored 依赖 | ❌ 升级才动 |
| `native/build/` | 构建产物 | ❌ 生成物，删掉重建 |
| `validate-*.mjs` | 自动化验收脚本 | ✅ 与改动配套 |
| `previews/` `test-results/` `dist/` | 生成物 | ❌ 可随时覆盖 |

## 6. 扩展标准步骤

### 加一张卡

1. 通读 [CARD-DESIGN-SPEC.md](CARD-DESIGN-SPEC.md)，逐条对照（网格 / 六档字号 / 间距 / 圆角 / 玻璃契约 / 颜色层级 / 数据驱动）。
2. **先出排版图**：`node make-card-preview.mjs <cardId> [size...]`，确认布局后再动手（规范 §9）。
3. 在 `CARD_REGISTRY` 登记 id、尺寸、默认布局、tier；`GRID_SIZES` / `DIMENSION_OVERRIDES` 补 `w×h`；`TIER_LIMITS` 配好各尺寸的 tier。
4. 写模板时：卡片背景 `transparent`，`.glass-warp` 直接子层，内部面板用分隔线、不铺白/灰块。
5. 跑 `npm run check:design`，全尺寸无溢出（`scrollHeight == clientHeight` 且 `scrollWidth == clientWidth`）。

### 加一种数据源

1. **采集器**：`collectors/` 里写采集脚本，落盘到 `data/`（真实数据不要提交，用 `.example` 模板代替）。
2. **桥**：原生壳加对应服务（或先在 `vite.config.js` 加 `/api` 桥用于前端调试）。
3. **前端**：卡片读取数据，标注 `DEMO / LIVE / OFFLINE / ERROR`，保留 `data-agent-source`。
4. 校验器注入样例数据测 populated 态，确认「空状态没把排版问题藏起来」。

### 加一个原生能力

1. 在 `native/src` 写服务类，注入 WebView2 页面（`window` 上的桥方法）。
2. `native/build-native.ps1` 的 `$cscArgs` 补新 `.cs` 文件，引用第三方 DLL 时同步补 `/reference` 与拷贝、许可证。
3. 重新构建并人工验收（双开 / 锁屏 / RDP / DPI 等，见 `TASKS/` 里的健壮性任务卡）。

## 7. 自动化验收

「看起来没问题」不算验收，以脚本输出与截图为准。核心门禁：

```powershell
npm run check:core      # 快：57 组，约 3 秒
npm run check:design    # 全：格式 + 核心矩阵 + 全卡排版/重叠/裁切/溢出
```

改动前的基线、改动后的对比、提交时机，见 [CONTRIBUTING.md](CONTRIBUTING.md)。
