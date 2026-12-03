"""Original colour/pattern variants for the whole-tank layout proposal.

All maps share the blue tang's side-projection UV convention. These are material
variants for composition review, not claims of separately modelled species.
"""
from pathlib import Path
from PIL import Image, ImageDraw
import math

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'textures'
OUT.mkdir(parents=True, exist_ok=True)
W, H = 1024, 512


def make_texture(name, base, head, fin, ink, accent, style):
    img = Image.new('RGB', (W, H), base)
    d = ImageDraw.Draw(img)
    xy = lambda p: (round(p[0] * W), round((1 - p[1]) * H))
    def polygon(points, color):
        d.polygon([xy(p) for p in points], fill=color)
    def line(points, color, width=3):
        d.line([xy(p) for p in points], fill=color, width=width, joint='curve')
    def ellipse(cx, cy, rx, ry, color):
        a = xy((cx - rx, cy + ry)); b = xy((cx + rx, cy - ry))
        d.ellipse([a[0], a[1], b[0], b[1]], fill=color)
    def curve(p0, p1, p2, p3, color, width=3):
        points = []
        for i in range(41):
            t = i / 40; q = 1 - t
            points.append((q**3*p0[0]+3*q*q*t*p1[0]+3*q*t*t*p2[0]+t**3*p3[0],
                           q**3*p0[1]+3*q*q*t*p1[1]+3*q*t*t*p2[1]+t**3*p3[1]))
        line(points, color, width)

    # Common head, fin and tail colour blocks.
    d.rectangle([0, 0, xy((0.25, 0))[0], H], fill=fin)
    polygon([(0.24, 1), (0.82, 1), (0.78, 0.85), (0.30, 0.84)], fin)
    polygon([(0.25, 0), (0.80, 0), (0.77, 0.15), (0.30, 0.16)], fin)
    polygon([(0.82, 0), (1, 0), (1, 1), (0.82, 1), (0.79, 0.72), (0.80, 0.27)], head)
    for target in [0.12, 0.28, 0.72, 0.88]:
        curve((0.24, 0.5), (0.16, 0.5), (0.08, target), (0.02, target), ink, 3)
    for i in range(8):
        u = 0.31 + i * 0.06
        curve((u, 0.98), (u - 0.02, 0.94), (u - 0.01, 0.90), (u, 0.85), accent, 2)
        curve((u, 0.02), (u - 0.02, 0.06), (u - 0.01, 0.10), (u, 0.15), accent, 2)

    if style == 'bands':
        # Three irregular cream bands with a fine dark keyline.
        for u, width in [(0.36, 0.042), (0.61, 0.052), (0.83, 0.034)]:
            polygon([(u-width, 0.15), (u-width*0.7, 0.42), (u-width, 0.83),
                     (u+width, 0.86), (u+width*0.65, 0.52), (u+width, 0.18)], accent)
            curve((u-width, 0.17), (u-width*1.2, 0.40), (u-width*0.6, 0.66), (u-width, 0.82), ink, 2)
            curve((u+width, 0.18), (u+width*1.1, 0.40), (u+width*0.7, 0.65), (u+width, 0.84), ink, 2)
    elif style == 'stripes':
        for i in range(6):
            u = 0.34 + i * 0.073
            curve((u, 0.76), (u-0.018, 0.65), (u+0.016, 0.42), (u-0.005, 0.28), ink, 5)
        for u, v in [(0.39, 0.67), (0.51, 0.72), (0.64, 0.68), (0.72, 0.59)]:
            ellipse(u, v, 0.009, 0.017, accent)
    elif style == 'waves':
        for i in range(5):
            v = 0.30 + i * 0.10
            curve((0.30, v), (0.43, v+0.06), (0.61, v-0.05), (0.77, v+0.01), accent, 3)
        for u, v in [(0.39, 0.72), (0.48, 0.78), (0.59, 0.76), (0.69, 0.70)]:
            ellipse(u, v, 0.008, 0.014, ink)
    else:
        for i in range(7):
            u = 0.32 + i * 0.067
            curve((u, 0.18), (u-0.025, 0.38), (u+0.025, 0.63), (u, 0.83), accent, 4)

    # Gill, pectoral motif, cheek and smile match the hero fish's visual language.
    curve((0.80, 0.76), (0.76, 0.61), (0.77, 0.39), (0.81, 0.24), ink, 3)
    polygon([(0.65, 0.46), (0.71, 0.54), (0.76, 0.50), (0.72, 0.40), (0.66, 0.39)], ink)
    for i in range(3):
        curve((0.67, 0.42+i*0.04), (0.70, 0.45+i*0.02), (0.73, 0.44+i*0.02), (0.745, 0.46+i*0.01), accent, 2)
    ellipse(0.845, 0.435, 0.019, 0.034, '#F39A8B')
    curve((0.925, 0.43), (0.94, 0.405), (0.955, 0.405), (0.967, 0.44), ink, 3)
    path = OUT / f'{name}.png'
    img.save(path, optimize=True)
    print(f'{name}: {path.stat().st_size} bytes')


make_texture('clownfish_illustrated', '#E98A4E', '#F2A65F', '#D9723F', '#173C5E', '#F6F0D9', 'bands')
make_texture('golden_illustrated', '#E9B94E', '#F3CF6B', '#C88B35', '#5B4630', '#FFF0C7', 'waves')
make_texture('mint_illustrated', '#83C7BC', '#A4D8C9', '#347B78', '#20545E', '#D7EEE1', 'stripes')
make_texture('violet_illustrated', '#9AA8D5', '#B9C2E2', '#53658F', '#293B61', '#E3E7F2', 'lines')
