# `data/` 目录说明

这个目录存放**运行时生成的数据文件**。它们由 `collectors/` 里的采集脚本扫描本机（Kimi / Cursor / DeepSeek Harness 会话、已安装应用的图标、游戏数据等）后写入，**不属于源码、也不应提交**（已写进 `.gitignore`）。

## 为什么只有 `.example` 文件

仓库里只保留了脱敏后的 `.example` 模板，原因是这些真实文件里含有：

- `agent-usage.json` —— 本机项目名、账户余额、token 用量、会话次数；
- `dock-apps.json` / `dock-app-sources.json` —— 你电脑上的软件安装路径；
- `endfield.json` —— 游戏账号数据。

把 `.example` 复制成同名文件（去掉 `.example` 后缀）即可让界面从「空态 / DEMO / OFFLINE」进入真实数据。

## 快速开始

```powershell
# 让智能体用量卡、Dock 图标卡拿到本机真实数据
Copy-Item data\agent-usage.example.json data\agent-usage.json
Copy-Item data\dock-apps.example.json data\dock-apps.json
Copy-Item data\dock-app-sources.example.json data\dock-app-sources.json
Copy-Item data\endfield.example.json data\endfield.json
```

之后运行采集脚本，覆盖成真实内容：

| 命令 | 生成的文件 | 说明 |
| --- | --- | --- |
| `npm run collect:api` | `data/agent-usage.json` | 从 Kimi / Cursor / DSH 的用量接口拉取 |
| `npm run collect:local` | `data/agent-usage.json` | 只扫本机会话日志（不联网） |
| `npm run collect:icons` | `data/dock-apps.json`、`data/dock-app-sources.json`、`data/dock-icons.js` | 发现已安装应用并提取图标 |
| `npm run collect:endfield` | `data/endfield.json` | 拉取游戏数据 |

## 唯一例外：`dock-icons.js`

`dock-icons.js` 只是「应用 ID → 图标文件路径」的映射，不含任何个人或机器信息，且被 `index.html` 直接 `<script>` 引用、`vite.config.js` 也会内联它，所以**保留了一个默认版本**并被 git 跟踪。想自定义 Dock 图标时运行 `npm run collect:icons` 重新生成即可。
