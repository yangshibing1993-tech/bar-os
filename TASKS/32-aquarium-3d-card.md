# 32 · 独立 3D 版鱼缸卡片

## 目标

把已验收的三渲二整缸场景接成主项目独立卡片 `aquarium3d`，与剪纸版 `aquarium` 并存。剪纸版卡片 ID、布局、交互和 `stateCache.cards.aquarium` 存档保持不变。

## 排版依据

- 已确认真实比例排版图：`previews/aquarium-species/card-species-proposal.png`。
- 新卡只提供 A（12×6，约 2441×527）；不压缩进小卡。
- 标题 22px，其余文字只使用 14 / 16 / 20px。
- 展示信息：8 条鱼、6 类水景、7 套原创纹样、24 秒循环。

## 双卡边界

- 新卡稳定 ID：`aquarium3d`；标题：`3D版鱼缸`。
- 新 CSS / DOM / API 使用 `aquarium3d` 前缀。
- 本卡是 `LOCAL · 3D 展示`，不伪装支持剪纸版的喂食、换水、成长和 15 种访客。
- 不改 `aquarium` 的代码、模板、样式和存档。
- 展示卡没有需要持久化的用户状态；不把空白 `aquarium3d` 状态写入存档。

## 资源与运行

- 源场景继续保留在 `prototypes\aquarium-lowpoly`，Edit3D 项目与编辑记录不删除。
- 复用 Three.js 场景、3 个 GLB、7 张 UV 纹样、8 套鱼骨骼和 9 条绝对时间动画。
- 打包成内嵌 IIFE，模型和贴图使用 data URI；根 `index.html` 不依赖原型服务器或 `/models`、`/textures` 绝对 URL，可从 `file://` 运行。
- 生成脚本只更新根文件明确的生成标记区间；其他主项目代码由人工定向修改。
- 卸载、场景切换、页面隐藏和卡片离开视口时停止 rAF；卸载时断开 observer、移除事件并释放 renderer / geometry / material / texture。
- 减少动态效果偏好下展示静帧。

## 验收

1. 8 鱼、9 动画、7 纹样、24 秒闭环；0 / 24 秒和 4 → 1 → 4 秒截图一致。
2. 控制台无模型、贴图、WebGL 或运行错误。
3. 反复挂载 / 卸载、页面隐藏和场景切换后，rAF 停止、WebGL 资源释放。
4. 剪纸版 `node validate-aquarium.mjs` 全量回归通过，状态仍只读写 `cards.aquarium`。
5. 新增 `node validate-aquarium3d.mjs`，记录 draw calls、三角面和实测 fps。
6. `npm run check:design` 通过，A 尺寸无重叠、裁切、溢出和非法字号。
7. 保留最终卡片截图与验证 JSON；不把“编译通过”当作运行或视觉通过。

## 结果（2026-11-30）

- 已完成：独立 `aquarium3d` A 卡接入根 `index.html`，剪纸版未改，原生构建已更新。
- `node validate-aquarium3d.mjs`：0 失败、0 控制台错误；8 鱼、9 动画、7 纹样，0 / 24 秒与 4 → 1 → 4 秒姿态和像素一致。
- 双卡同 DOM 压力验证通过；剪纸版使用独立 `_aquariumPapercut` 运行时，3D 版不写入 `cards.aquarium3d`。
- `node validate-aquarium.mjs`：已迁移到新版剪纸 iframe API，通过临时 HTTP 服务验证加载、240 秒循环、播放暂停、可见性与卸载，0 失败、0 错误。
- `npm run check:design`：86 组全部通过；新卡最小字号 14px，溢出 0 / 0。
- 限帧 60fps；本轮无头浏览器实测约 48fps、419 draw calls、195,774 三角面。该数值不是原生 WebView2 实机帧率。
- 最终证据：`previews/aquarium3d/card.png`、`previews/aquarium3d/report.json`。
- 可编辑 Edit3D 原型保留，`data/edit3d.state.json` 仍为空覆盖；本轮没有可控制的既有浏览器标签页，未宣称刷新右侧专用场景页。
- 未留下后台任务或临时开发服务器。
