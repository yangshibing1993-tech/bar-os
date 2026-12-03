"""把 egg-school.png 中边缘干净的单条小鱼拆成独立纹理。

只取连通区域宽高比接近单鱼（2.4-2.8）且未合并的组件，
掩膜掉框内其他组件的像素后按 alpha 紧致裁剪，输出 school-XX.png。
"""

import numpy as np
from PIL import Image
from scipy import ndimage

SRC = "public/textures/egg-school.png"
# 人工核对过的干净单鱼组件编号（大→小），见 verification-shots 的目检记录
KEEP = [8, 5, 7, 3, 10, 16, 2, 9]

im = np.array(Image.open(SRC).convert("RGBA"))
alpha = (im[:, :, 3] > 40).astype(np.uint8)
lab, _ = ndimage.label(alpha)

for out_index, comp in enumerate(KEEP, 1):
    mask = lab == comp
    ys, xs = np.where(mask)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    piece = np.zeros((y1 - y0, x1 - x0, 4), dtype=np.uint8)
    region = im[y0:y1, x0:x1].copy()
    region[~mask[y0:y1, x0:x1]] = 0
    piece[:, :, :] = region
    # 去掉全透明边缘，留 2px 呼吸边
    row_has = np.where(piece[:, :, 3].max(axis=1) > 0)[0]
    col_has = np.where(piece[:, :, 3].max(axis=0) > 0)[0]
    r0, r1 = max(0, row_has[0] - 2), min(piece.shape[0], row_has[-1] + 3)
    c0, c1 = max(0, col_has[0] - 2), min(piece.shape[1], col_has[-1] + 3)
    piece = piece[r0:r1, c0:c1]
    out = Image.fromarray(piece, "RGBA")
    name = f"public/textures/school-{out_index:02d}.png"
    out.save(name)
    print(name, out.size, f"aspect={out.size[0] / out.size[1]:.3f}")
