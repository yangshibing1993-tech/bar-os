# BAR/OS · 长条副屏组件系统

> 面向 **2560×720 横条副屏**的桌面看板。窗口是 .NET Framework + WPF，画面是 WebView2 里的**一个页面**（`index.html`，CSS / 结构 / 脚本全部内联）。默认放在副屏底部，用来看当前任务、硬件、音乐和少量效率卡片。

![License](https://img.shields.io/badge/license-MIT-green)

## 特性

- **22 张卡片**：当前任务（Kimi / Cursor / DeepSeek Harness）、性能（CPU / GPU / 内存 / 磁盘）、音乐（最近播放 / 专辑墙 / 播放时长）、天气、股票、剪纸鱼缸、3D 鱼缸、生活效率等。
- **液态玻璃观感**：`backdrop-filter` + 位移图实现磨砂折射，随指针移动。
- **单文件前端**：所有界面在根目录 `index.html`，改这一个文件即可；外层是轻量 WPF 壳，负责 WebView2 与本机数据采集。
- **数据真伪可见**：每张卡明确标注 `DEMO / LIVE / OFFLINE / ERROR`，不拿假数据冒充实时数据。
- **可验证**：约 40 个 Playwright 脚本做排版、溢出、对比度、玻璃、状态的自动化验收。

## 运行环境

| 依赖 | 说明 |
| --- | --- |
| Windows 10 / 11（64 位） | 目标平台 |
| [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) | 页面渲染运行时（系统通常已自带） |
| .NET Framework 4.8 | 运行原生壳（系统自带，无需装 SDK 才能运行） |

> 开发前端还需要 Node.js 18+ 与 npm。

## 目录结构

```
├── index.html                 # 唯一前端源文件（改这里）
├── assets/                    # 玻璃位移图、应用图标
├── data/                      # 运行时生成的数据（含 *.example 模板，见 data/README.md）
├── collectors/                # 本机 Kimi / Cursor / DSH 会话与图标采集
├── native/
│   ├── src/                   # WPF 壳 C# 源码
│   ├── build-native.ps1       # 原生构建脚本
│   └── sdk/ hardware/ media-sdk/   # vendored 依赖（WebView2 / LibreHardwareMonitor / HidSharp…）
├── validate-*.mjs             # Playwright 验证脚本（约 40 个，各自独立）
├── CARD-DESIGN-SPEC.md        # 卡片 UI 设计规范（新卡/改卡强制对照）
├── ARCHITECTURE.md            # 系统设计与设计标准
├── CONTRIBUTING.md            # 协作 / 贡献规范
├── THIRD_PARTY_NOTICES.md     # 第三方组件与许可证
└── TASKS/                     # 逐批执行的改动任务卡（历史与工作方法）
```

## 快速开始

### 方式一：直接用发行版

解压 `BAROS-1.0.0-win64.zip`，双击 `BAROS.exe`。调试时：

```text
BAROS.exe --debug
```

`--debug` 打开 `9223` 远程调试端口，并在程序目录 `userdata` 里写出窗口截图与若干 JSON。

常用参数：

| 参数 | 作用 |
| --- | --- |
| `--width=` `--height=` | 窗口大小，默认 2560×720 |
| `--x=` `--y=` | 窗口位置。副屏在主屏左侧时 `--x` 可为负数 |
| `--fps=` | 动态桌面捕获的目标帧率 |
| `--no-confirm` | 退出时不再询问 |
| `--persist-preferences` | 把主题与玻璃参数写进本机配置 |

### 方式二：从源码跑前端

```powershell
npm install        # 安装 devDependencies（vite / prettier / playwright-core）
npm run dev        # 本地预览（带 /api 桥，见 ARCHITECTURE.md）
```

## 构建

```powershell
pwsh native/build-native.ps1        # 产物在 native/build/app，压缩包 native/build/BAROS-1.0.0-win64.zip
pwsh native/build-native.ps1 -SkipZip
```

构建脚本直接用系统自带的 C# 编译器 `csc.exe` 编译 `native/src`，不依赖 Visual Studio。

## 验证

```powershell
npm run check:core                  # 快速门禁：22 张卡 × 各自尺寸 = 86 组，约 5 秒
npm run check:design                # 完整门禁：格式 + 核心矩阵 + 全卡排版/重叠/裁切/溢出
node validate-card-system.mjs       # 全卡重叠/裁切/溢出/字号一致性
node validate-size-typography.mjs   # 排版自适应
node validate-interface-review.mjs  # 可访问性 / 截断 / 对比度
node validate-optics.mjs            # 玻璃折射
```

> 验证脚本依赖 `playwright-core`（已写进 `package.json`），Chrome 路径固定为 `C:/Program Files/Google/Chrome/Application/chrome.exe`。脚本会覆盖 `previews/` 与 `test-results/`。

## 数据是真是假

卡片上的标记说明数据来源：

| 标记 | 含义 |
| --- | --- |
| `DEMO` | 页面里的示例，不是这台电脑的实时数据 |
| `LIVE` | 原生壳正在送来本机数据 |
| `OFFLINE` | 这项还没配好，或当前拿不到 |
| `ERROR` | 读过一次，但是失败了 |

直接双击打开 `index.html` 时没有系统媒体会话，最近播放、专辑墙和播放时长是空的——这是正常的。让卡片显示本机真实数据的步骤见 [`data/README.md`](data/README.md)。

## 想在上面二次开发？

按顺序读这三份，就能高效开工：

1. **[ARCHITECTURE.md](ARCHITECTURE.md)** —— 系统怎么分层、数据怎么流、加一张卡 / 加一个数据源的标准步骤。
2. **[CARD-DESIGN-SPEC.md](CARD-DESIGN-SPEC.md)** —— 卡片 UI 的强制规范（网格、六档字号、间距、圆角、玻璃契约、颜色层级、数据驱动、验收）。
3. **[CONTRIBUTING.md](CONTRIBUTING.md)** —— 环境准备、改动流程、验收门禁、提交规范。

## 第三方组件

本项目引用了若干第三方库与素材（液态玻璃位移图、WebView2 SDK、LibreHardwareMonitor、HidSharp、System.Management、Open-Meteo 天气服务等）。完整清单与各自许可证见 **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)**。

## 已知限制

- 动态桌面捕获约 15–20 FPS，时间主要花在截屏与 JPEG 编码；页面自身渲染可到 90–124 FPS。
- 壁纸必须画在页面内——`backdrop-filter` 采样不到窗口下方的原生桌面，所以不能移到原生层。
- QQ 音乐走系统媒体控件；太旧的客户端可能只剩「进程是否在运行」，没有歌名和进度。
- 播放历史只留在本机，不进配置导出。
- liquid 主题的文字对比度在「中灰亮度」壁纸下无法保证 ≥ 4.5:1（设计上不做垫底/阴影兜底，见 `TASKS/00-ROADMAP.md` 的「已知限制」）。

## 许可证

[MIT](LICENSE)。第三方组件的许可证各自独立，见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
