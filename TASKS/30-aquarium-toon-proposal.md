# 任务 30 · 整缸三渲二视觉与排版提案

- 状态：已完成独立整缸场景、真实比例排版图与运行验收，等待用户确认排版方向
- 范围：仅在 `prototypes/aquarium-lowpoly` 增加独立整缸场景与 `previews/` 排版图；未修改根 `index.html`，未触碰现有鱼缸存档
- 依赖：任务 28 的蓝吊连续蒙皮、20 秒游动、四阶卡通材质与原创 UV 贴图

## 目标

1. 在真实 A 卡比例下验证多条鱼、前后景水景和 HUD 的整体效果。
2. 保留蓝吊主角；其它鱼先使用同一蒙皮模型的原创色彩／纹样变体，提案阶段不冒充独立造型建模完成。
3. 保留现有标题、`LOCAL · 模拟`、操作提示、水质／饱食／鱼数／见闻与换水按钮。
4. 两侧布置水草、珊瑚与礁石，中间保留巡游负空间；HUD 区域减少高对比装饰。
5. 用户确认整缸排版图后，才能另开集成任务修改根 `index.html`。

## 交付

- 整缸场景：`src/tank-scene.js`，默认场景 `tank`，六条独立蒙皮鱼、五张原创 UV 纹理、24 秒统一时间线。
- 真实比例排版：`previews/aquarium-toon/card-proposal.html` 与 `card-toon-proposal.png`，2441×527。
- 运动中帧：`scene-00s.png`、`scene-06s.png`、`scene-12s.png`、`scene-18s.png`。
- 多视角与编辑器：`editor-contact-sheet.png`、`editor-materials.png`。

## 验收记录

- 六鱼、材质、UV、骨骼与动画加载：见 `test-results/aquarium-toon-scene.json`，无 console error，`sceneLint` 为空。
- 24 秒循环：见 `test-results/aquarium-toon-animation.json`；0／24 秒截图哈希完全一致，4→1→4 秒定位一致，四个运动中帧不同。
- HUD：见 `test-results/aquarium-toon-card.json`；卡片容器无裁切，字号仅 14／16／20／22px。
- 编辑器：见 `test-results/aquarium-toon-editor.json`；描边、缩放、材质、撤销／重做、保存重开通过，测试值已还原，`data/edit3d.state.json` 的 `overrides` 为空。
- 多视角：见 `test-results/aquarium-toon-views.json` 与明确机位接触表；`framingReport.ok=true`。
- 内嵌 offscreen 握手超时，以上实际画面检查由本机 Chrome / Playwright + SwiftShader 完成。

## 限制与后续

- 小丑、金色、薄荷、紫蓝仍是同一鱼体的纹样变体；尚未制作六种独立物种造型。
- HUD 是静态排版提案，不包含喂食、悬停或换水交互。
- 尚未验证主项目 WebView2 性能预算与既有 15 种访客玩法兼容性。
- 用户确认后另开任务 31：确定主项目 Three.js 资源加载、WebView2 性能预算、现有 15 种访客与玩法兼容方案。
