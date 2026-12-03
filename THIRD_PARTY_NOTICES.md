# 第三方组件与许可证

本项目本体以 [MIT](LICENSE) 发布。以下第三方库与素材各自保留原许可证，分发时须随附对应许可文本（构建脚本 `native/build-native.ps1` 会自动把其中几份拷贝进发行目录）。

## 前端 / 素材

| 组件 | 用途 | 许可证 | 说明 |
| --- | --- | --- | --- |
| Liquid Glass 位移图（`assets/liquid-*.jpg/png`） | 玻璃折射位移 | MIT（Copyright © 2025 MAX ROVENSKY） | 完整文本见 `assets/liquid-glass-LICENSE.txt` |
| Three.js | 剪纸鱼缸与 3D 鱼缸渲染 | MIT（Copyright © 2010-2025 three.js authors） | 完整文本见 `assets/three-LICENSE.txt` |
| 剪纸鱼缸素材（`assets/aquarium-papercut/`） | 鱼类、彩蛋与场景贴图 | 项目素材 | 来源与加工记录见 `prototypes/aquarium-papercut/CREDITS.md` |
| 3D 鱼缸模型与纹样（`prototypes/aquarium-lowpoly/`） | 蒙皮鱼体、水景与 UV 贴图 | 项目原创素材；形态参考含 CC0 | 来源见 `prototypes/aquarium-lowpoly/docs/credits.md` |
| 应用图标（`assets/icons/*`） | Dock 应用图标 | 各应用自有商标 | 仅作 Dock 展示用，商标归各权利方所有 |

## 原生壳依赖（vendored）

| 组件 | 用途 | 许可证 | 备注 |
| --- | --- | --- | --- |
| Microsoft Edge WebView2 SDK | 页面渲染 | WebView2 SDK 许可 | 构建时复制为 `WebView2-LICENSE.txt` |
| LibreHardwareMonitorLib | 硬件读数（CPU/GPU/温度…） | MPL 2.0 | 构建时复制 `LibreHardwareMonitor-LICENSE.txt` |
| HidSharp | 外设（键盘/鼠标）探测 | Apache-2.0 | 用于 `tools/hid-probe` |
| System.Management | WMI 查询 | MIT | 构建时复制 `SystemManagement-LICENSE.txt` |
| Windows Media SDK（`native/media-sdk`） | 系统媒体会话（SMTC） | Microsoft / Windows SDK 条款 | 仅引用 `.winmd` 元数据 |

## 运行时服务

| 服务 | 用途 | 许可/条款 |
| --- | --- | --- |
| [Open-Meteo](https://open-meteo.com/) | 天气数据（`/api/weather` 桥） | 免费非商业 API，见其[服务条款](https://open-meteo.com/en/terms) |
| 腾讯行情 | 股票卡分时与行情 | 数据来自公开行情，使用前请自行确认合规 |

## 说明

- `integrations/` 目录是本地第三方技能库的拷贝，**不随源码包发布**；如需使用，请从其上游仓库单独获取。
- 若你替换了 `assets/icons/` 下的应用图标，请一并确认这些图标在你要分发的场景下的使用授权。
