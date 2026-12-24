"""Ötüken - the grass of the welcome scene: four clumps of fine blades side by side (tools/karsilama-film/model/cimen.webp).
Red: light on the blade (rounded across, dark at the root). Green: how dry it is. Blue: how far up it is. Alpha: the blade.
Our own drawing, python tools/make-grass-card.py"""
import math, random
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
S, C, K = 512, 4, 3          # cell, clumps, supersampling
random.seed(11)
W, H = S * C * K, S * K
rgb = Image.new('RGB', (W, H), (90, 90, 128)); a = Image.new('L', (W, H), 0)
dr, da = ImageDraw.Draw(rgb), ImageDraw.Draw(a)
def blade(cx, x0, h, lean, curl, w, dry, lum, seed):
    P = []; n = 18
    for i in range(n + 1):
        t = i / n; x = x0 + lean * t * h + curl * t * t * h; y = H - 2 - h * (t - .16 * abs(curl + lean) * t * t); P.append((x, y))
    for i in range(n):
        t = i / n; t2 = (i + 1) / n; r = w * (1 - t ** 1.7) + 1.1; r2 = w * (1 - t2 ** 1.7) + 1.1
        (x, y), (u, v) = P[i], P[i + 1]; d = math.hypot(u - x, v - y) or 1; nx, ny = -(v - y) / d, (u - x) / d
        if not (cx + 6 < min(x, u) and max(x, u) < cx + S * K - 6): continue
        root = .34 + .66 * min(1, t * 1.7) ** .8
        for s0, s1, k in ((-1, -.25, .74), (-.25, .2, 1.0), (.2, 1, .86)):
            c = (int(255 * min(1, lum * root * k)), int(255 * min(1, dry * (.55 + .6 * t))), int(255 * t))
            q = [(x + nx * r * s0, y + ny * r * s0), (x + nx * r * s1, y + ny * r * s1), (u + nx * r2 * s1, v + ny * r2 * s1), (u + nx * r2 * s0, v + ny * r2 * s0)]
            dr.polygon(q, fill=c); da.polygon(q, fill=255)
    if seed:                                     # a light head of feather grass / fescue
        (x, y), (u, v) = P[-4], P[-1]
        for i in range(26):
            t = i / 26; px, py = x + (u - x) * t, y + (v - y) * t; L = (7 + 9 * (1 - t)) * K * .42; an = math.atan2(v - y, u - x) + random.choice((-1, 1)) * random.uniform(.25, .7)
            c = (int(255 * min(1, lum * random.uniform(.85, 1.15))), 235, int(255 * (.8 + .2 * t)))
            q = [(px, py), (px + L * math.cos(an), py + L * math.sin(an))]; 
            if cx + 6 < q[1][0] < cx + S * K - 6 and q[1][1] > 4: dr.line(q, fill=c, width=4); da.line(q, fill=255, width=4)
for c in range(C):
    cx = c * S * K; n = (120, 95, 140, 80)[c]; tall = (.62, .80, .50, .92)[c]
    B = []
    for i in range(n):
        u = random.betavariate(1.7, 1.7); x0 = cx + S * K * (.08 + .84 * u); side = (u - .5) * 2
        h = H * tall * random.uniform(.38, 1.0) * (1 - .35 * side * side); back = i / n
        B.append((h, cx, x0, h, .30 * side + random.gauss(0, .13), random.gauss(0, .20) + .15 * side, K * random.uniform(1.5, 3.1), random.random() ** 2.2 * (1 if random.random() < .5 else .5), .50 + .5 * back + random.uniform(-.08, .08), False))
    for i in range((3, 7, 0, 10)[c]):
        x0 = cx + S * K * random.uniform(.25, .75); h = H * min(.95, tall * random.uniform(1.0, 1.15)); B.append((0, cx, x0, h, random.gauss(0, .08), random.gauss(0, .16), K * 1.0, .9, .95, True))
    for b in B: blade(*b[1:])
rgb = rgb.resize((S * C, S), Image.LANCZOS); a = a.resize((S * C, S), Image.LANCZOS)
# the colour runs on under the clear part, so no dark rim shows when it is made small
m = np.asarray(a, float)[..., None] / 255; c = np.asarray(rgb, float); acc, w = c * m, m.copy()
for r in (2, 5, 12, 30):
    bl = lambda z: np.stack([np.apply_along_axis(np.convolve, 0, np.apply_along_axis(np.convolve, 1, z[..., i], np.ones(2 * r + 1) / (2 * r + 1), 'same'), np.ones(2 * r + 1) / (2 * r + 1), 'same') for i in range(z.shape[2])], -1)
    A, B2 = bl(acc.astype('float32')), bl(w.astype('float32')); fill = A / np.maximum(B2, 1e-4); need = np.clip(1 - w, 0, 1); ok = (B2 > 1e-3)
    acc = acc + fill * need * ok; w = w + need * ok
out = np.dstack([np.clip(acc / np.maximum(w, 1e-4), 0, 255), np.asarray(a)]).astype('uint8')
Image.fromarray(out, 'RGBA').save('tools/karsilama-film/model/cimen.webp', quality=86, alpha_quality=92, method=6, exact=True)
