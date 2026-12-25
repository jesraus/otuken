# Ötüken - the frames of the game's screens (owner 2026-12-25: "oyun içi çerçevelerin tasarımını komple değiştir").
#   python tools/make-frames.py <out dir>            (numpy + Pillow)
# Beaten bronze laid over dark felt, the ram's horn of the steppe rugs at the corners. Each piece is drawn as a height field and lit
# from the upper left, so edges, hammer marks and shadows belong together. Writes
#   cerceve.webp  512, nine slices of 150: every window     kenar.webp  the long edge of the bars, repeats sideways
#   harita.webp   600, the map's bezel (its middle is clear)   baslik.webp  the plate behind a title, three slices
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); SS = 4; rng = np.random.default_rng(7)
def blur(a, r):   # a gaussian as three box passes per axis (Pillow blurs no float pictures)
    a = np.asarray(a, float); k = max(1, int(round(r * 1.0)))
    if r <= .3: return a
    for ax in (0, 1):
        for _ in range(3):
            p = np.pad(a, [(k + 1, k) if i == ax else (0, 0) for i in (0, 1)], mode='edge'); c = np.cumsum(p, ax); n = a.shape[ax]
            a = (np.take(c, np.arange(2 * k + 1, 2 * k + 1 + n), ax) - np.take(c, np.arange(0, n), ax)) / (2 * k + 1)
    return a
def noise(h, w, cell, wrap=False):
    n = rng.random((max(2, h // cell + 2), max(2, w // cell + 2)))
    if wrap: n[:, -1] = n[:, 0]
    return np.asarray(Image.fromarray(n.astype('float32'), 'F').resize((w, h), Image.BICUBIC), float) - .5
class Pen:   # shapes in final pixels, drawn SS times larger
    def __init__(s, w, h): s.w, s.h = w, h; s.im = Image.new('L', (w * SS, h * SS)); s.d = ImageDraw.Draw(s.im)
    def line(s, P, w0, w1=None, fill=255):   # a round stroke that may taper
        w1 = w0 if w1 is None else w1; n = len(P) - 1
        for i in range(n):
            a, b = np.array(P[i], float), np.array(P[i + 1], float); m = max(1, int(np.hypot(*(b - a)) * 2))
            for j in range(m + 1):
                t = j / m; p = (a + (b - a) * t) * SS; r = (w0 + (w1 - w0) * (i + t) / n) / 2 * SS; s.d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=fill)
    def poly(s, P, fill=255): s.d.polygon([(x * SS, y * SS) for x, y in P], fill=fill)
    def rect(s, x0, y0, x1, y1, r=0, fill=255): s.d.rounded_rectangle([x0 * SS, y0 * SS, x1 * SS - 1, y1 * SS - 1], r * SS, fill=fill)
    def a(s): return np.asarray(s.im, float) / 255
def curl(cx, cy, r0, turns, a0, d, n=46, k=.12): return [(cx + r0 * (1 - t) ** 1.0 * math.cos(a0 + d * t * turns * 2 * math.pi) + 0, cy + r0 * (1 - t) ** 1.0 * math.sin(a0 + d * t * turns * 2 * math.pi)) for t in np.linspace(0, 1 - k, n)]
def bevel(mask, r, wrap=False):   # a soft swelling: high in the middle of a stroke, falling to its edge
    m = np.concatenate([mask] * 3, 1) if wrap else mask; h = sum(blur(m, q * SS) for q in (r * .35, r * .7, r)) / 3
    if wrap: w = mask.shape[1]; h = h[:, w:2 * w]
    return h * mask
def light(H, mask, base, hi, lo, bump=1., gloss=1., ham=None):   # base colour, bright and dark metal
    if ham is not None: H = H + ham
    gy, gx = np.gradient(H * bump); nz = 1 / np.sqrt(gx ** 2 + gy ** 2 + 1); nx, ny = -gx * nz, -gy * nz
    L = np.array((-.45, -.66, .60)); d = np.clip(nx * L[0] + ny * L[1] + nz * L[2], 0, 1); hv = np.array((-.24, -.36, .90)); s = np.clip(nx * hv[0] + ny * hv[1] + nz * hv[2], 0, 1) ** 26
    c = np.array(lo, float) + (np.array(base, float) - lo) * np.clip(d * 1.5, 0, 1)[..., None]; c = c + (np.array(hi, float) - c) * np.clip((d - .62) * 1.6, 0, 1)[..., None]
    return c + s[..., None] * 95 * gloss
BRONZE = ((150, 112, 66), (228, 190, 126), (38, 26, 16)); IRON = ((84, 80, 74), (150, 142, 128), (18, 17, 17)); TURK = ((26, 128, 138), (120, 214, 218), (6, 40, 48))
def over(img, alpha, col, m):   # paint col through m
    img[:] = img * (1 - m[..., None]) + col * m[..., None]; alpha[:] = np.maximum(alpha, m)
def shadow(img, alpha, m, r, dy, k): s = np.roll(blur(m, r * SS), int(dy * SS), 0) * k * (1 - m); img[:] = img * (1 - s[..., None]); alpha[:] = np.maximum(alpha, s)
def done(name, img, alpha, q=92):
    a = np.dstack([img, alpha * 255]).clip(0, 255).astype('uint8'); im = Image.fromarray(a, 'RGBA').resize((a.shape[1] // SS, a.shape[0] // SS), Image.LANCZOS); im.save(os.path.join(OUT, name + '.webp'), quality=q, method=6, alpha_quality=95); print(name, im.size, os.path.getsize(os.path.join(OUT, name + '.webp')) // 1024, 'KB')
def felt(h, w, top, bot, grain=5, wrap=False):
    y = np.linspace(0, 1, h)[:, None, None]; c = np.array(top, float) * (1 - y) + np.array(bot, float) * y; c = np.broadcast_to(c, (h, w, 3)).copy()
    return c + (noise(h, w, 5 * SS, wrap) * grain + noise(h, w, 2 * SS, wrap) * grain * .8 + noise(h, w, 40 * SS, wrap) * grain * 1.2)[..., None]
def horns(p, x, y, sx, sy, k, w):   # the corner: a stem from the corner, two horns rolling away along both edges, a bud between them
    P = lambda L: [(x + sx * a * k, y + sy * b * k) for a, b in L]
    for f in (0, 1):
        F = (lambda a, b: (a, b)) if not f else (lambda a, b: (b, a)); c = [F(a, b) for a, b in curl(66, 27, 15, 1.35, math.pi * .5, -1)]
        stem = [F(*q) for q in ((20, 20), (31, 34), (47, 42.5), (66, 42))]; bez = [tuple(np.array(stem[0]) * (1 - t) ** 3 + 3 * np.array(stem[1]) * t * (1 - t) ** 2 + 3 * np.array(stem[2]) * t * t * (1 - t) + np.array(stem[3]) * t ** 3) for t in np.linspace(0, 1, 26)]
        p.line(P(bez), 8.5 * w, 7 * w); p.line(P(c), 7 * w, 3.4 * w); p.line(P([F(66, 41), F(82, 39), F(96, 30), F(108, 21)]), 5 * w, 1.6 * w)      # the tip runs out into the edge
    p.line(P([(26, 26), (45, 45), (56, 56)]), 6 * w, 2.2 * w); p.poly(P([(57, 57 - 7), (57 + 7, 57), (57, 57 + 7), (57 - 7, 57)]))
def window(n, name, clear=None, body=((24, 33, 42), (13, 19, 26)), k=1., edge=(7, 15)):
    N = n * SS; img = felt(N, N, *body); alpha = np.zeros((N, N)); q = Pen(n, n); q.rect(4, 4, n - 4, n - 4, 9); base = q.a(); alpha[:] = base * .95
    yy, xx = np.mgrid[0:N, 0:N]; e = np.minimum(np.minimum(xx, N - xx), np.minimum(yy, N - yy)) / SS; img *= (.62 + .38 * np.clip((e - 12) / 42, 0, 1))[..., None]      # the felt darkens under the rim
    if clear: c = Pen(n, n); c.rect(clear, clear, n - clear, n - clear, 2); alpha *= 1 - c.a()
    ham = noise(N, N, 5 * SS) * 5 + noise(N, N, 3 * SS) * 3
    r = Pen(n, n); r.rect(4, 4, n - 4, n - 4, 9); r.rect(edge[1], edge[1], n - edge[1], n - edge[1], 4, fill=0); rim = r.a(); shadow(img, alpha, rim, 5, 2, .8); over(img, alpha, light(bevel(rim, 3.2) * 26, rim, *IRON, bump=.8, gloss=.5, ham=ham * .7), rim)
    for a, w_ in ((edge[0] - .6, 1.7), (edge[1] - .8, 2.2)):      # two bronze wires, outside and inside
        r = Pen(n, n); r.rect(a - w_ / 2, a - w_ / 2, n - a + w_ / 2, n - a + w_ / 2, 7); r.rect(a + w_ / 2, a + w_ / 2, n - a - w_ / 2, n - a - w_ / 2, 6, fill=0); m = r.a(); over(img, alpha, light(bevel(m, 1.1) * 12, m, *BRONZE, bump=1.), m)
    h = Pen(n, n); [horns(h, x, y, sx, sy, k, 1.) for x, y, sx, sy in ((-9, -9, 1, 1), (n + 9, -9, -1, 1), (-9, n + 9, 1, -1), (n + 9, n + 9, -1, -1))]; m = h.a(); shadow(img, alpha, m, 3.2, 2.2, .85); over(img, alpha, light(bevel(m, 3.4) * 34, m, *BRONZE, bump=.95, ham=ham * .5), m)
    j = Pen(n, n)
    for x, y, sx, sy in ((-9, -9, 1, 1), (n + 9, -9, -1, 1), (-9, n + 9, 1, -1), (n + 9, n + 9, -1, -1)): cx, cy = x + sx * 57 * k, y + sy * 57 * k; j.poly([(cx, cy - 4.2 * k), (cx + 4.2 * k, cy), (cx, cy + 4.2 * k), (cx - 4.2 * k, cy)])
    m = j.a(); over(img, alpha, light(bevel(m, 1.6) * 16, m, *TURK), m); done(name, img, alpha)
def edge():   # 132 wide, 16 high: iron with a running ram's horn in bronze between two wires
    w, h = 132, 16; W, H = w * SS, h * SS; img = np.zeros((H, W, 3)) + 10; alpha = np.zeros((H, W)); q = Pen(w, h); q.rect(0, 0, w, h - 3); m = q.a(); alpha[:] = m; ham = noise(H, W, 5 * SS, True) * 4
    over(img, alpha, light(bevel(np.pad(m, ((0, 0), (0, 0))), 3, True) * 14, m, (48, 46, 43), (92, 87, 78), (13, 13, 13), bump=.6, gloss=.25, ham=ham), m)
    p = Pen(w * 3, h)
    for i in range(-1, 10):
        x = 22 + i * 44; [p.line([(x + s * a, b) for a, b in ((0, 10.4), (2.5, 6.4), (6.5, 3.9), (10.5, 4.2), (12.2, 6.8), (10.4, 8.9), (8, 8.2), (8, 6.7))], 2.5, 1.3) for s in (1, -1)]; p.poly([(x + 22, 4.4), (x + 25, 6.8), (x + 22, 9.2), (x + 19, 6.8)])
    m = p.a()[:, W:2 * W]; shadow(img, alpha, m, 1.2, .9, .8); over(img, alpha, light(bevel(m, 1.3, True) * 15, m, *BRONZE), m)
    for y, t in ((.9, 1.5), (h - 4.0, 2.2)): p = Pen(w, h); p.rect(0, y - t / 2, w, y + t / 2); m = p.a(); over(img, alpha, light(bevel(m, .9, True) * 10, m, *BRONZE, ham=ham * .2), m)
    sh = np.zeros((H, W)); y0 = int((h - 3) * SS); sh[y0:] = np.linspace(.6, 0, H - y0)[:, None]; img[y0:] = 4; alpha[y0:] = sh[y0:]; done('kenar', img, alpha, 94); 
    Image.open(os.path.join(OUT, 'kenar.webp')).transpose(Image.FLIP_TOP_BOTTOM).save(os.path.join(OUT, 'kenar-alt.webp'), quality=94, method=6, alpha_quality=95)
def plate():   # behind a title: a bronze-edged strip of dark turquoise leather with pointed ends
    w, h = 420, 64; W, H = w * SS, h * SS; img = felt(H, W, (26, 74, 82), (12, 38, 46), 7); alpha = np.zeros((H, W)); P = lambda i: [(34 + i, 7 + i), (w - 34 - i, 7 + i), (w - 8 - i * 1.5, h / 2), (w - 34 - i, h - 7 - i), (34 + i, h - 7 - i), (8 + i * 1.5, h / 2)]
    q = Pen(w, h); q.poly(P(0)); m = q.a(); s = blur(m, 4 * SS); alpha[:] = np.maximum(m, np.roll(s, 2 * SS, 0) * .6); img *= m[..., None]; r = Pen(w, h); r.poly(P(0)); r.poly(P(4), fill=0); m = r.a(); ham = noise(H, W, 5 * SS) * 4
    over(img, alpha, light(bevel(m, 1.8) * 20, m, *BRONZE, ham=ham), m); c = Pen(w, h); [c.line([(x + sg * a, h / 2 + s * b) for a, b in ((0, 0), (5, 3), (9, 9), (15, 10), (18, 5), (14, 2.4), (11.5, 5))], 3, 1.6) for x, sg in ((34, 1), (w - 34, -1)) for s in (1, -1)]; m = c.a(); shadow(img, alpha, m, 1.6, 1, .7); over(img, alpha, light(bevel(m, 1.4) * 15, m, *BRONZE), m); done('baslik', img, alpha)
window(512, 'cerceve', k=.92); window(600, 'harita', clear=26, k=.74, edge=(7, 24)); edge(); plate()
