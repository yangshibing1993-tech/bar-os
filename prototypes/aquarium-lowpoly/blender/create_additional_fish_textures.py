"""Original illustrated UV maps for the independently modelled angelfish and guppy."""
from pathlib import Path
from PIL import Image, ImageDraw
import math
import random

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'textures'
OUT.mkdir(parents=True, exist_ok=True)
W, H = 2048, 1024


def helpers(img):
    d = ImageDraw.Draw(img)
    xy = lambda p: (round(p[0] * W), round((1 - p[1]) * H))
    def polygon(points, color):
        d.polygon([xy(p) for p in points], fill=color)
    def line(points, color, width=4):
        d.line([xy(p) for p in points], fill=color, width=width, joint='curve')
    def ellipse(cx, cy, rx, ry, color, outline=None, width=1):
        a = xy((cx - rx, cy + ry)); b = xy((cx + rx, cy - ry))
        d.ellipse([a[0], a[1], b[0], b[1]], fill=color, outline=outline, width=width)
    def curve(p0, p1, p2, p3, color, width=4):
        points = []
        for i in range(61):
            t = i / 60; q = 1 - t
            points.append((q**3*p0[0]+3*q*q*t*p1[0]+3*q*t*t*p2[0]+t**3*p3[0],
                           q**3*p0[1]+3*q*q*t*p1[1]+3*q*t*t*p2[1]+t**3*p3[1]))
        line(points, color, width)
    return d, polygon, line, ellipse, curve


def face(ellipse, curve, ink, cheek_u=0.865, cheek_v=0.46):
    curve((0.82, 0.73), (0.79, 0.62), (0.80, 0.39), (0.83, 0.27), ink, 5)
    ellipse(cheek_u, cheek_v, 0.015, 0.026, '#F19A91')
    curve((0.924, 0.48), (0.938, 0.445), (0.954, 0.445), (0.968, 0.485), ink, 5)


def angelfish():
    img = Image.new('RGB', (W, H), '#D9E5DF')
    d, polygon, line, ellipse, curve = helpers(img)
    # Silver-blue fins, a warm head and three irregular vertical ink bands.
    polygon([(0, 0), (0.38, 0), (0.39, 0.17), (0.34, 0.42), (0.35, 0.72), (0.40, 1), (0, 1)], '#B8CDCA')
    polygon([(0.47, 0), (0.86, 0), (0.81, 0.14), (0.51, 0.20)], '#AAC5C4')
    polygon([(0.47, 1), (0.86, 1), (0.81, 0.86), (0.51, 0.80)], '#AAC5C4')
    polygon([(0.82, 0), (1, 0), (1, 1), (0.82, 1), (0.79, 0.67), (0.80, 0.30)], '#E9E5D5')
    for u, half, lean in [(0.51, 0.018, -0.012), (0.655, 0.023, 0.014), (0.805, 0.016, -0.008)]:
        polygon([(u-half, 0.13), (u-half+lean, 0.35), (u-half-lean, 0.66), (u-half, 0.91),
                 (u+half, 0.88), (u+half+lean, 0.62), (u+half-lean, 0.36), (u+half, 0.15)], '#294355')
        curve((u-half*0.4, 0.18), (u-0.01, 0.40), (u+0.012, 0.65), (u, 0.84), '#466073', 3)
    # Fine hand-drawn fin rays.
    for i in range(11):
        u = 0.43 + i * 0.037
        curve((u, 0.985), (u-0.014, 0.95), (u-0.012, 0.89), (u+0.006, 0.82), '#E7EEE5', 3)
        curve((u, 0.015), (u-0.014, 0.05), (u-0.012, 0.11), (u+0.006, 0.18), '#E7EEE5', 3)
    for target in [0.16, 0.31, 0.50, 0.69, 0.84]:
        curve((0.38, 0.50), (0.23, 0.50), (0.10, target), (0.025, target), '#6E8E96', 4)
    for u, v in [(0.56, 0.69), (0.60, 0.72), (0.71, 0.32), (0.74, 0.35)]:
        ellipse(u, v, 0.005, 0.009, '#F4F0DE')
    face(ellipse, curve, '#20394C')
    return img


def guppy():
    img = Image.new('RGB', (W, H), '#58B7A9')
    d, polygon, line, ellipse, curve = helpers(img)
    # A huge orange fan occupies the tail end of the side-projection UV.
    polygon([(0, 0), (0.43, 0), (0.45, 0.24), (0.42, 0.52), (0.45, 0.78), (0.43, 1), (0, 1)], '#EB9B58')
    polygon([(0.38, 0), (0.48, 0), (0.46, 0.35), (0.45, 0.72), (0.48, 1), (0.38, 1)], '#4A8F9B')
    polygon([(0.80, 0), (1, 0), (1, 1), (0.80, 1), (0.78, 0.65), (0.79, 0.30)], '#B6DDC9')
    polygon([(0.50, 1), (0.78, 1), (0.74, 0.82), (0.54, 0.77)], '#4B929D')
    random.seed(3119)
    # Indigo/cyan mosaic spots stay inside the fan, with a fine pale keyline on a few.
    for i in range(45):
        u = random.uniform(0.035, 0.39)
        v = random.uniform(0.07, 0.93)
        rx = random.uniform(0.004, 0.012)
        ry = random.uniform(0.007, 0.019)
        color = '#27516B' if i % 3 else '#4F86A0'
        ellipse(u, v, rx, ry, color)
        if i % 7 == 0:
            ellipse(u-rx*0.18, v+ry*0.15, rx*0.28, ry*0.24, '#A8D6C9')
    for target in [0.10, 0.24, 0.39, 0.61, 0.76, 0.90]:
        curve((0.43, 0.50), (0.31, 0.49), (0.14, target), (0.02, target), '#F8C878', 3)
    for i in range(6):
        u = 0.51 + i * 0.042
        curve((u, 0.26), (u-0.015, 0.43), (u+0.017, 0.58), (u, 0.72), '#9AD6BE', 4)
    for u, v in [(0.54, 0.67), (0.61, 0.61), (0.67, 0.69), (0.71, 0.57)]:
        ellipse(u, v, 0.008, 0.014, '#244C64')
    face(ellipse, curve, '#21455B', 0.86, 0.45)
    return img


for name, factory in [('angelfish_illustrated', angelfish), ('guppy_illustrated', guppy)]:
    path = OUT / f'{name}.png'
    factory().save(path, optimize=True)
    print(f'{name}: {path.stat().st_size} bytes')
