# 参考与素材

## 蓝吊造型参考（仅工作文档，不参与最终渲染）

1. Holger Krisp / Holleday，*Paracanthurus-hepatus-paletten-doktorfisch.jpg*，Wikimedia Commons，CC BY 3.0。页面：https://commons.wikimedia.org/wiki/File:Paracanthurus-hepatus-paletten-doktorfisch.jpg 。本地缩略参考：`docs/ref/blue-tang-detail.jpg`。
2. Tropical Fish Keeping，*Blue Tang (Paracanthurus hepatus)*，物种形态参考。页面：https://tropical-fish-keeping.com/blue-tang-paracanthurus-hepatus.html 。本地缩略参考：`docs/ref/blue-tang-side.jpg`。
3. Australian Museum，*Blue Tang, Paracanthurus hepatus*，识别特征核对。https://australian.museum/learn/animals/fishes/blue-tang-paracanthurus-hepatus/

## 代码与模型

- `blender/creature_build.py` 来自当前环境已安装的 Edit3D 官方技能套件，并针对蓝吊增加侧眼适配。
- `src/kit/edit3d.js`、`src/kit/tonemap.js` 来自同一官方技能套件。
- 鱼体、场景、材质、动画均由本项目生成；没有下载第三方模型或纹理。

## 三渲二风格参考

- Three.js 官方示例 *Toon Material with OutlineEffect*：https://threejs.org/examples/webgl_materials_toon.html 。本地缩略参考：`docs/ref/threejs-toon-outline.jpg`。仅用于确认分阶明暗与外轮廓特征，不进入最终渲染。

## 卡通插画贴图参考

- 用户提供 `docs/ref/cartoon-fish-reference.png`，仅用于提取白底圆眼、装饰斑点、波浪线、鳍条排线、腮红与笑嘴等风格特征。
- `public/textures/blue_tang_illustrated.png` 为本项目重新绘制的原创 UV 贴图，没有复制参考图像素或第三方模型。

## 整缸材质变体

- `blender/create_tank_textures.py` 生成 `clownfish_illustrated.png`、`golden_illustrated.png`、`mint_illustrated.png`、`violet_illustrated.png` 四张原创 UV 纹样，仅使用项目内绘图代码，没有外部图像素材。
- 这些变体与蓝吊共用同一蒙皮 GLB 和骨骼；它们用于整缸配色提案，不代表小丑鱼等物种的独立外形建模。
- 水景、珊瑚、水草、礁石、气泡和微粒均由 Three.js 程序生成；整缸 HUD 提案沿用用户项目现有文字与布局。

## 新增物种形态参考（任务 31）

- Andy Wilson，*Pterophyllum scalare*，PhyloPic，CC0 1.0。页面：https://www.phylopic.org/images/9ece62f9-a922-40ff-a0dd-1cc4fa40a565/pterophyllum-scalare 。本地剪影：`docs/ref/angelfish-cc0.png`，浅色底检查图：`docs/ref/angelfish-cc0-on-white.png`。
- seung9park，*Poecilia reticulata*，PhyloPic，CC0 1.0。页面：https://www.phylopic.org/images/61dfa771-73fc-453b-8fd3-499446144640/poecilia-reticulata 。本地剪影：`docs/ref/guppy-cc0.png`，浅色底检查图：`docs/ref/guppy-cc0-on-white.png`。
- FishBase，*Pterophyllum scalare*：https://fishbase.se/summary/Speciessummary.php?id=4717 ；*Poecilia reticulata*：https://fishbase.org.au/v4/summary/3228 。用于核对侧扁体型、鳍和色斑特征。
- Tropical Fish Hobbyist，*Pterophyllum scalare Care*：https://www.tfhmagazine.com/articles/freshwater/pterophyllum-scalare 。用于核对三角轮廓和由前至后渐长的背鳍／臀鳍。
- BioOne / Zoological Science，*Genetic Basis of the Variegated Tail Pattern in the Guppy*：https://bioone.org/journals/zoological-science/volume-16/issue-3/zsj.16.431/Genetic-Basis-of-the-Variegated-Tail-Pattern-in-the-Guppy/10.2108/zsj.16.431.full 。用于核对雄性体型、绿色金属感与橙尾深色斑点。
- Animal Diversity Web，*Gorgonia ventalina*：https://animaldiversity.org/accounts/Gorgonia_ventalina/ 。用于核对扇形珊瑚的近平面网状分枝。
- 皇冠草／螺旋丝带草仅借鉴宽叶莲座与螺旋窄叶的一般形态；四种新水景和两张新鱼贴图均由项目脚本原创生成，不使用外部模型或纹理像素。

## 新增模型与程序水景（任务 31）

- `blender/create_additional_fish_textures.py`：生成神仙鱼、孔雀鱼原创 UV 纹样；`blender/apply_additional_fish_texture.py`：将纹样应用到各自连续蒙皮鱼体并导出。
- `public/models/angelfish_illustrated.glb`、`public/models/guppy_illustrated.glb` 与对应 `.blend` 均为本项目新建，不是第三方模型或蓝吊换皮。
- `src/tank-plants.js`：原创皇冠草、螺旋丝带草、扇形珊瑚和蘑菇珊瑚几何及绝对时间动画；海扇含横向网枝，菌盖含放射褶纹。
