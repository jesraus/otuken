# Ötüken - the signs of the buildings and the siege engines (owner 2026-12-24: "ağılda kuzu, tarımda buğday simgesi"): one clear thing a building.
#   python tools/cut-icons.py <sheet1> <sheet2> : two drawn sheets of 4 x 4 -> assets/icons/img/*.webp
import sys, numpy as np
from PIL import Image, ImageFilter
BG = np.array((27, 37, 45.)); OUT = 'assets/icons/img/'
S = (('b-pasture b-farm b-blacksmith b-archery', 'b-stable b-barracks b-lumbercamp b-minecamp', 'b-market b-storage b-bank b-university', 'b-dock b-temple b-siege b-academy'),
     ('b-house b-towncenter b-wall b-gate', 'b-tower b-castle b-kazik b-otuken', 'u-ram u-catapult u-cannon u-artillery'))
for f, rows in zip(sys.argv[1:3], S):
    a = np.asarray(Image.open(f).convert('RGB'), float); n = a.shape[0] / 4
    bg = np.median(np.concatenate([a[:30].reshape(-1, 3), a[-30:].reshape(-1, 3)]), 0)
    for r, row in enumerate(rows):
        for c, name in enumerate(row.split()):
            q = a[int(r * n):int((r + 1) * n), int(c * n):int((c + 1) * n)]; d = np.abs(q - bg).max(2); m = np.asarray(Image.fromarray(((d > 38) * 255).astype('uint8')).filter(ImageFilter.MedianFilter(7))) > 0
            ys, xs = np.where(m); y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max(); s = max(y1 - y0, x1 - x0) * 1.10; cy, cx = (y0 + y1) / 2, (x0 + x1) / 2; edge = min(y0, x0, m.shape[0] - 1 - y1, m.shape[1] - 1 - x1)
            k = np.asarray(Image.fromarray(((d > 16) * 255).astype('uint8')).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(2)), float)[..., None] / 255; o = q * k + BG * (1 - k)
            P = np.full((int(s), int(s), 3), BG); Y, X = int(s / 2 - cy), int(s / 2 - cx); ya, xa = max(0, -Y), max(0, -X); yb, xb = min(o.shape[0], int(s) - Y), min(o.shape[1], int(s) - X); P[ya + Y:yb + Y, xa + X:xb + X] = o[ya:yb, xa:xb]
            Image.fromarray(P.clip(0, 255).astype('uint8')).resize((128, 128), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1, 60, 2)).save(OUT + name + '.webp', quality=88, method=6); print(name, int(s), 'edge', edge)
