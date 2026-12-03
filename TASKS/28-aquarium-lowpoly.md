# 任务 28 · 鱼缸 low-poly 游动原型

- 状态：用户已确认三渲二方向；参考插画 UV 贴图版完成，待用户确认贴图；整缸集成另开任务
- 三渲二：四阶 `MeshToonMaterial`、共享骨骼的反向壳描边、青绿水景与暖沙色；描边强度可调，原 low-poly 模型与游动保持不变
- 插画贴图：依据用户参考图重新绘制 2048×1024 UV 纹理，加入眼白／瞳孔、腮红、笑嘴、装饰斑点与鳍条排线；改版另存 `blue_tang_illustrated.glb/.blend`，原模型保留
- 贴图实测：Blender 双视角与 Three.js 多视角已复查；UV／骨骼跟随／材质卡／保存恢复通过；循环首尾仅 1 像素单通道相差 1/255；证据在 `previews/aquarium-lowpoly/illustrated/`、`test-results/lowpoly-illustrated-*.json`
- 实测：`npm run check` / `npm run build` 通过；Chrome 运行无 console error；20 秒循环首尾仅 1 像素单通道相差 1/255；速度、摆幅、材质、撤销重做、保存重开均通过并恢复默认值
- 证据：`previews/aquarium-lowpoly/`、`test-results/lowpoly-*.json`
- 范围：独立 Edit3D 原型，不修改根 `index.html`，不触碰现有鱼缸存档
- 目标：一条 low-poly 蓝吊，验证连续身体波动、平滑转向、悬停、加速与冲刺
- 视觉：固定侧视 / 微视角；宝蓝鱼身、黑色调色盘纹、黄色尾鳍；清晰切面，不用光晕遮住造型
- 路由：鱼体与骨骼在 Blender 生成；运动、光照、水景与交互在 Three.js / Edit3D 中实现
- 验收：编译通过；模型加载无错误；多视角与运动中帧截图；动画绝对时间可重复定位；材质命名与参数恢复检查
- 下一步：用户确认原型后，另开任务将效果移植回根 `index.html`，移植前先出整缸排版图
