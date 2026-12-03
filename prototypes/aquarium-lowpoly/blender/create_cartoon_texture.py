"""Create an original, reference-inspired UV illustration for the blue tang.

UV convention: tail at u=0, head at u=1, ventral fin at v=0, dorsal fin at v=1.
The image uses flat colour and hand-drawn decorative marks rather than scales.
"""
from pathlib import Path
from PIL import Image, ImageDraw
import math
import random

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'textures' / 'blue_tang_illustrated.png'
OUT.parent.mkdir(parents=True, exist_ok=True)
W, H = 2048, 1024
img = Image.new('RGB', (W, H), '#69B7CE')
d = ImageDraw.Draw(img)
random.seed(821)


def xy(point):
    return (round(point[0] * W), round((1 - point[1]) * H))


def box(cx, cy, rx, ry):
    return [xy((cx - rx, cy + ry)), xy((cx + rx, cy - ry))]


def ellipse(cx, cy, rx, ry, color):
    d.ellipse([xy((cx - rx, cy + ry))[0], xy((cx - rx, cy + ry))[1],
               xy((cx + rx, cy - ry))[0], xy((cx + rx, cy - ry))[1]], fill=color)


def polygon(points, color):
    d.polygon([xy(p) for p in points], fill=color)


def line(points, color, width=5, joint='curve'):
    d.line([xy(p) for p in points], fill=color, width=width, joint=joint)


def bezier(p0, p1, p2, p3, steps=48):
    result = []
    for i in range(steps + 1):
        t = i / steps
        q = 1 - t
        result.append((
            q ** 3 * p0[0] + 3 * q * q * t * p1[0] + 3 * q * t * t * p2[0] + t ** 3 * p3[0],
            q ** 3 * p0[1] + 3 * q * q * t * p1[1] + 3 * q * t * t * p2[1] + t ** 3 * p3[1],
        ))
    return result


def stroke_curve(points, color, width=5):
    line(bezier(*points), color, width)


NAVY = '#173C5E'
DEEP = '#214F78'
FIN = '#326D9C'
BLUE = '#69B7CE'
LIGHT = '#8ACBDA'
PALE = '#C9E6E5'
CREAM = '#F5F0DC'
YELLOW = '#F2C84B'
GOLD = '#D89A32'
CORAL = '#F39A8B'

# Broad colour regions: yellow tail, blue fins, pale head.
d.rectangle([0, 0, xy((0.255, 0))[0], H], fill=YELLOW)
polygon([(0.235, 1), (0.82, 1), (0.79, 0.86), (0.30, 0.83)], FIN)
polygon([(0.25, 0), (0.80, 0), (0.77, 0.15), (0.31, 0.17)], FIN)
polygon([(0.82, 0), (1, 0), (1, 1), (0.83, 1), (0.79, 0.76), (0.80, 0.24)], LIGHT)

# The blue tang's palette mark, loosened into a hand-drawn ornamental ribbon.
palette = []
palette += bezier((0.31, 0.69), (0.41, 0.89), (0.68, 0.91), (0.81, 0.69))
palette += bezier((0.81, 0.69), (0.75, 0.67), (0.72, 0.61), (0.70, 0.56))[1:]
palette += bezier((0.70, 0.56), (0.59, 0.69), (0.46, 0.67), (0.40, 0.55))[1:]
palette += bezier((0.40, 0.55), (0.35, 0.45), (0.38, 0.34), (0.46, 0.29))[1:]
palette += bezier((0.46, 0.29), (0.57, 0.17), (0.72, 0.24), (0.78, 0.40))[1:]
palette += bezier((0.78, 0.40), (0.73, 0.22), (0.55, 0.08), (0.43, 0.25))[1:]
palette += bezier((0.43, 0.25), (0.32, 0.36), (0.28, 0.55), (0.31, 0.69))[1:]
polygon(palette, NAVY)

# A quiet inner colour field keeps the centre readable at small card sizes.
inner = []
inner += bezier((0.45, 0.51), (0.48, 0.64), (0.62, 0.67), (0.72, 0.54))
inner += bezier((0.72, 0.54), (0.68, 0.40), (0.51, 0.35), (0.45, 0.51))[1:]
polygon(inner, '#78C2D3')

# Hand-drawn tail rays and fin hatching.
for index, target_y in enumerate([0.10, 0.24, 0.39, 0.61, 0.76, 0.90]):
    stroke_curve(((0.245, 0.49), (0.18, 0.49 + (target_y - 0.5) * 0.25),
                  (0.08, target_y), (0.015, target_y)), NAVY, 7)
for index in range(9):
    u = 0.29 + index * 0.055
    stroke_curve(((u, 0.98), (u - 0.018, 0.94), (u - 0.012, 0.89), (u + 0.005, 0.85)), PALE, 5)
    stroke_curve(((u, 0.02), (u - 0.018, 0.06), (u - 0.012, 0.11), (u + 0.005, 0.15)), PALE, 5)
line([(0.255, 0.16), (0.25, 0.50), (0.255, 0.84)], GOLD, 6)

# Cream spots and short strokes on the dark ribbon; slight deterministic irregularity.
spots = [
    (0.37, 0.72, 0.009, 0.015, -18), (0.43, 0.79, 0.011, 0.014, 12),
    (0.50, 0.82, 0.010, 0.014, -8), (0.57, 0.82, 0.012, 0.015, 16),
    (0.64, 0.80, 0.010, 0.014, -14), (0.71, 0.75, 0.009, 0.014, 20),
    (0.43, 0.25, 0.009, 0.012, 16), (0.50, 0.20, 0.010, 0.013, -12),
    (0.58, 0.19, 0.011, 0.013, 10), (0.66, 0.22, 0.009, 0.012, -18),
]
for cx, cy, rx, ry, angle in spots:
    # Small rotated dashes drawn on a transparent tile.
    tile = Image.new('RGBA', (180, 180), (0, 0, 0, 0))
    td = ImageDraw.Draw(tile)
    td.ellipse([45, 70, 135, 110], fill=CREAM)
    tile = tile.rotate(angle, resample=Image.Resampling.BICUBIC, expand=False)
    px, py = xy((cx, cy))
    sx, sy = max(12, round(rx * W)), max(10, round(ry * H))
    tile = tile.resize((sx * 2, sy * 2), Image.Resampling.LANCZOS)
    img.paste(tile, (px - sx, py - sy), tile)
d = ImageDraw.Draw(img)

# Gill, decorative body contours and a few hand-drawn wave lines.
stroke_curve(((0.80, 0.77), (0.76, 0.63), (0.77, 0.38), (0.81, 0.24)), DEEP, 6)
stroke_curve(((0.84, 0.79), (0.88, 0.73), (0.90, 0.66), (0.91, 0.59)), PALE, 5)
for index in range(4):
    y = 0.37 + index * 0.065
    stroke_curve(((0.48, y), (0.54, y + 0.035), (0.62, y - 0.025), (0.68, y + 0.005)), PALE, 5)

# Pectoral fin motif sits behind the separate fin geometry and reads as an illustrated accent.
fin_shape = [(0.66, 0.47), (0.72, 0.54), (0.77, 0.50), (0.73, 0.40), (0.67, 0.39)]
polygon(fin_shape, DEEP)
for i in range(3):
    stroke_curve(((0.68, 0.43 + i * 0.035), (0.71, 0.45 + i * 0.025),
                  (0.74, 0.45 + i * 0.015), (0.755, 0.46 + i * 0.01)), PALE, 4)

# Soft cheek and a tiny smile, mirrored by the side-projection UVs.
ellipse(0.845, 0.435, 0.019, 0.033, CORAL)
stroke_curve(((0.925, 0.43), (0.94, 0.405), (0.955, 0.405), (0.967, 0.44)), NAVY, 5)
ellipse(0.913, 0.61, 0.0045, 0.008, PALE)
ellipse(0.93, 0.65, 0.0035, 0.006, PALE)

img.save(OUT, optimize=True)
print(f'TEXTURE {OUT} {W}x{H} {OUT.stat().st_size} bytes')
