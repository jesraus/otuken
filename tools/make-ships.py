# Ötüken - the ships laid by hand, with the shapes and pieces of make-houses.py.
#   python tools/make-ships.py <root dir of the drawings> <out dir>            (numpy + Pillow)
# Writes <out>/gemi.glb: one picture and one mesh per ship (ev7_0 .. ev7_4: fishing boat, transport, galley, galleon,
# dragon ship; src/render/glb-models.js loadSea). Units are tiles, the water is y = 0, the bow looks to +z.
import importlib.util, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
_s = importlib.util.spec_from_file_location('houses', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make-houses.py')); _h = importlib.util.module_from_spec(_s); _s.loader.exec_module(_h)
globals().update({k: v for k, v in vars(_h).items() if not k.startswith('__')})
TEAM = (58, 88, 176)

def sailcloth(A, name, rgb, bands=(), w=170, h=150, seed=1, art=None):   # lengths of cloth sewn side by side, bands across: (from, to, colour)
    g = np.random.default_rng(seed); o = np.zeros((h, w, 3)) + np.array(rgb, float); v = np.linspace(0, 1, h)
    for a, b, c in bands: o[(v >= a) & (v < b)] = c
    x = np.arange(w); d = np.abs((x / w * 6) % 1 - .5) * w / 6; o = o * (1 - .10 * np.clip(1 - (w / 12 - d) / 1.6, 0, 1))[None, :, None]; o += (soft_noise(g, w, h, 6) * 16)[..., None]; o[:4] *= .8; o[-4:] *= .8; im = Image.fromarray(o.clip(0, 255).astype('uint8')); A.items.append((name, art(im) if art else im))
def serpent(im):   # the coiled dragon of the steppe goldsmiths, sewn on in gold
    k = 4; W, H = im.size; q = Image.new('L', (W * k, H * k)); D_ = ImageDraw.Draw(q); c = np.array((W * k / 2, H * k * .5)); R = H * k * .30
    t = np.linspace(0, 1, 160); a = 2.6 * np.pi * t - .2; r = R * (1.08 - .74 * t); P = np.stack([c[0] + r * np.cos(a) * 1.12, c[1] + r * np.sin(a)], 1); r_ = R * (.05 + .17 * np.sin(np.pi * np.clip(t * .92 + .04, 0, 1)) ** .8)
    for p, s in zip(P, r_): D_.ellipse([p[0] - s, p[1] - s, p[0] + s, p[1] + s], fill=255)
    e, f = P[-1], P[-12]; d = (e - f) / np.linalg.norm(e - f); n = np.array((-d[1], d[0])); L = R * .5       # its head: a wedge with open jaws, two horns
    for G in ([e - d * L * .5 + n * L * .42, e + d * L * .85 + n * L * .12, e + d * L * .25, e - d * L * .5 - n * L * .1], [e - d * L * .5 - n * L * .42, e + d * L * .7 - n * L * .3, e + d * L * .1 - n * L * .04, e - d * L * .5 + n * L * .1], [e - d * L * .3 + n * L * .3, e - d * L * 1.15 + n * L * .85, e - d * L * .6 + n * L * .2]): D_.polygon([tuple(p) for p in G], fill=255)
    for i in range(14, 120, 15): p, u = P[i], P[i] - c; u = u / np.linalg.norm(u); s = r_[i]; w = np.array((-u[1], u[0])); D_.polygon([tuple(p + u * s * .7 + w * s * .7), tuple(p + u * s * 1.75), tuple(p + u * s * .7 - w * s * .7)], fill=255)      # the crest along its back
    m = q.resize((W, H), Image.LANCZOS); o = Image.composite(Image.new('RGB', im.size, (92, 40, 20)), im, m.filter(ImageFilter.MaxFilter(5))); return Image.composite(Image.new('RGB', im.size, (222, 172, 70)), o, m)
def scales(A, name, a, b, w=96, h=96, rows=7):   # overlapping scales, softly shaded
    y, x = np.mgrid[0:h, 0:w].astype(float); s = h / rows; o = np.zeros((h, w, 3)); best = np.full((h, w), -9.)
    for r in range(-1, rows + 1):
        for c in range(-1, w // int(s) + 2):
            cx, cy = (c + (r % 2) / 2) * s, r * s; d = np.hypot(x - cx, (y - cy)); m = (d < s * .78) & (y > cy - s * .3) & (r > best); t = np.clip(d / (s * .78), 0, 1)[..., None]; o[m] = (np.array(a, float) * (1 - t ** 3) + np.array(b, float) * t ** 3)[m]; best[m] = r
    A.items.append((name, Image.fromarray(o.clip(0, 255).astype('uint8'))))

def netting(A, name, w=120, h=110, n=9):   # a knotted net, folded on itself so that nothing shows through
    k = 3; im = Image.new('RGB', (w * k, h * k), (84, 72, 56)); D_ = ImageDraw.Draw(im); s = w * k / n
    for c, o, t in (((66, 56, 44), s * .3, 5), ((164, 142, 106), 0, 5)):
        for i in range(-n * 2, n * 3): D_.line([(i * s + o, 0), (i * s + o + h * k, h * k)], fill=c, width=t); D_.line([(i * s + o, h * k), (i * s + o + h * k, 0)], fill=c, width=t)
    A.items.append((name, im.resize((w, h), Image.LANCZOS)))

class Hull:      # t -1 stern .. 1 bow; w(t) half width, s(t) sheer, k(t) keel
    def __init__(h, m, L, W, H, K, out, deck='kalas', dk=.3, up=(.5, .5), full=(2.6, 3.4), n=14, rail='kalas', wale=None, inn=None):
        h.m, h.L, h.W, h.dk = m, L, W, dk; z = lambda t: t * L / 2
        h.w = w = lambda t: W * max(.0, 1 - abs(t) ** (full[1] if t < 0 else full[0])) ** .8 + .05; h.s = s = lambda t: H + (up[0] if t < 0 else up[1]) * abs(t) ** 2.6; k = lambda t: -K + (K + .12) * abs(t) ** 5
        T = [-1 + 2 * i / n for i in range(n + 1)]; T = [np.sign(t) * abs(t) ** .85 for t in T]; inn = inn or out
        P = lambda t: [(w(t), s(t), z(t)), (w(t) * 1.0, s(t) * .52 + .02, z(t) * .985), (w(t) * .84, .0 * s(t) + .02 + .16 * abs(t) ** 4, z(t) * .955), (.0, k(t), z(t) * .9)]; h.z = z
        for i, (a, b) in enumerate(zip(T, T[1:])):
            A_, B = P(a), P(b); u0, u1 = (.0, .5) if i % 2 == 0 else (.5, 1.)
            for sd in (1, -1):
                f = lambda p, o=0.: (sd * (p[0] + o), p[1], p[2]); Q = lambda q, name, v0, v1: m.quad(q if sd > 0 else [q[1], q[0], q[3], q[2]], name, [(u1, v0), (u0, v0), (u0, v1), (u1, v1)] if sd > 0 else [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
                for j in range(3): Q([f(B[j]), f(A_[j]), f(A_[j + 1], (.035, .025, 0)[j]), f(B[j + 1], (.035, .025, 0)[j])], out, j / 3, (j + 1) / 3)       # (each strake laps over the next one)
                ia, ib = (max(0, A_[0][0] - .09), A_[0][1], A_[0][2] * .985), (max(0, B[0][0] - .09), B[0][1], B[0][2] * .985); da, db = (max(0, w(a) * .93 - .09), dk, ia[2]), (max(0, w(b) * .93 - .09), dk, ib[2])
                Q([f(ia), f(ib), f(db), f(da)], inn, .1, .6)       # the inner side, then the rail
                e = .05; Q([f(B[0], e), f(A_[0], e), (sd * (A_[0][0] + e), A_[0][1] - .1, A_[0][2]), (sd * (B[0][0] + e), B[0][1] - .1, B[0][2])], rail, .1, .45); Q([f(ib, -.03), f(ia, -.03), f(A_[0], e), f(B[0], e)], rail, .5, .95); Q([f(ia, -.03), f(ib, -.03), (sd * max(0, ib[0] - .03), ib[1] - .1, ib[2]), (sd * max(0, ia[0] - .03), ia[1] - .1, ia[2])], rail, .1, .4)
                if wale: y0, y1 = wale[1:]; g = lambda t, y, o: (sd * (w(t) + o), s(t) * y + .02, z(t) * .99); Q([g(b, y1, .012), g(a, y1, .012), g(a, y1 - .03, .06), g(b, y1 - .03, .06)], wale[0], 0, .2); Q([g(b, y1 - .03, .06), g(a, y1 - .03, .06), g(a, y0, .05), g(b, y0, .05)], wale[0], .2, 1)
            xa, xb = max(0, w(a) * .93 - .09), max(0, w(b) * .93 - .09); m.quad([(-xa, dk, z(a) * .985), (xa, dk, z(a) * .985), (xb, dk, z(b) * .985), (-xb, dk, z(b) * .985)], deck, [(u0, 0), (u0, 1), (u1, 1), (u1, 0)])
    def post(h, end, top, lean, r, name, curl=0.):   # the stem or the stern post, curving up from the keel
        z0 = h.z(end); q = np.linspace(0, 1, 6); y0 = -.12; Y = y0 + (h.s(end) + top - y0) * q; Z = z0 * .93 + end * (lean * q ** 1.6 + .07 * h.L / 2 * q) - end * curl * np.clip(q - .7, 0, 1) ** 1.5 * 6; P = [(0, y, z) for y, z in zip(Y, Z)]
        for i, (a, b) in enumerate(zip(P, P[1:])): pole(h.m, a, b, r * (1 - .1 * i), name, 5, r1=r * (1 - .1 * (i + 1)), along='u', caps='b' if i == 4 else '', cap='kesit' if i == 4 else None)
        return P[-1]
    def shields(h, t0, t1, n, r, name='kalkan2', y=.02):
        for t in np.linspace(t0, t1, n):
            for sd in (1, -1): c = np.array((sd * (h.w(t) + .1), h.s(t) - r * .35 + y, h.z(t))); disc(h.m, tuple(c), (sd, .12, 0), r, name, 9, .5); pole(h.m, tuple(c - (sd * .06, 0, 0)), tuple(c), r, 'kenar', 9, turn0=.5); lathe_x(h.m, *sorted((c[0], c[0] + sd * .07)), c[1], c[2], r * .24, 'altinr') if 0 else pole(h.m, tuple(c), tuple(c + (sd * .07, 0, 0)), r * .26, 'altinr', 6, caps='b' if sd else '', cap='altinr', r1=r * .12)
    def oars(h, t0, t1, n, L=2.0, name='kurek'):
        for t in np.linspace(t0, t1, n):
            for sd in (1, -1):
                a = np.array((sd * (h.w(t) - .12), h.s(t) + .1, h.z(t) + .12)); b = np.array((sd * (h.w(t) + L * .82), -.1, h.z(t) - .5)); pole(h.m, tuple(a), tuple(b), .032, name, 4); d = (b - a) / np.linalg.norm(b - a); e = b + d * .5; n_ = np.array((0, .02, .11)); q = [tuple(b + n_), tuple(e + n_), tuple(e - n_), tuple(b - n_)]; h.m.quad(q, name)
def yelken(m, z, y0, y1, w, name, deep=.42, mast=(0, 0), r=.075, foot=1., wood_='kalas', x=0., wind=.15):   # the mast, its yard and a square sail full of wind, its lower corners held by ropes
    pole(m, (x, mast[0], z), (x, mast[1], z), r, wood_, 6, r1=r * .7, caps='b', cap='kesit'); pole(m, (x - w * .55, y1, z + .1), (x + w * .55, y1, z + .1), r * .62, wood_, 5, caps='ab', cap='kesit', along='u'); lathe(m, x, z, [(.0, mast[1] + .26), (.07, mast[1] + .14), (.03, mast[1] + .02), (.08, mast[1] - .02)], 6, 'altinr', lambda i, j, e: ((i % 2 + e) / 2, j / 3))
    P = lambda u, v: (x + (u - .5) * w * (1 - .1 * np.sin(np.pi * v) + (foot - 1) * v), y1 + (y0 - y1) * (v - .05 * np.sin(np.pi * u) * v), z + .14 + deep * np.sin(np.pi * min(1, v * .86 + .02)) * (1 - (2 * u - 1) ** 2 * .72)); nu, nv = 5, 5; old = m.w; m.w = lambda p: wind * min(1., max(0., (y1 - p[1]) / (y1 - y0)) * 1.5)
    for i in range(nu):
        for j in range(nv): q = [P(i / nu, j / nv), P((i + 1) / nu, j / nv), P((i + 1) / nu, (j + 1) / nv), P(i / nu, (j + 1) / nv)]; t = [(i / nu, j / nv), ((i + 1) / nu, j / nv), ((i + 1) / nu, (j + 1) / nv), (i / nu, (j + 1) / nv)]; m.quad(q, name, t)      # (one face; save() gives a sheet that shows both sides its second one)
    m.w = old; return [P(0, 1), P(1, 1)]
def ip(m, a, b, r=.018): pole(m, tuple(a), tuple(b), r, 'halat', 3)
def flandra(m, x, y, z, L, h, name='mavi', d=-1):   # a long pennant with two tails
    old = m.w; m.w = lambda p: .2 * min(1., abs(p[2] - z) / L); n = 4; e = lambda t: h * (1 - .45 * t)
    for i in range(n):
        a, b = i / n, (i + 1) / n; q = [(x, y, z + d * L * a), (x, y - .05 * b, z + d * L * b), (x, y - e(b) - .05 * b, z + d * L * b), (x, y - e(a) - .05 * a, z + d * L * a)]; t = [(a, 0), (b, 0), (b, 1), (a, 1)]
        if i == n - 1: q = [q[0], q[1], (x, y - e(a) / 2 - .05 * a, z + d * L * a), (x, y - e(a) / 2 - .05 * a, z + d * L * a)]; r_ = [(x, y - e(a) / 2 - .05 * a, z + d * L * a), (x, y - e(b) - .05 * b, z + d * L * b), (x, y - e(a) - .05 * a, z + d * L * a)]; m.tri(q[:3], name, t[:3]); m.tri(r_, name, [(a, .5), (b, 1), (a, 1)]); break
        m.quad(q, name, t)
    m.w = old
def dumen(m, h, t=-.86, name='kalas'):   # the steering oar at the stern
    a = (h.w(t) + .12, h.s(t) + .5, h.z(t) - .1); b = (h.w(t) + .3, -.35, h.z(t) - .55); pole(m, a, b, .05, name, 4); q = [(b[0], .35, b[2] + .24), (b[0], .35, b[2] - .16), (b[0], -.4, b[2] - .26), (b[0], -.4, b[2] + .16)]; m.quad(q, name)
def yurt(m, x, y, z, r):   # a felt tent with a band in the player's colour
    old = m.w; m.w = lambda p: .05 * np.sin(np.pi * min(1., max(0., (p[1] - y) / (r * 1.35)))); lathe(m, x, z, [(.18 * r, y + 1.32 * r), (.62 * r, y + 1.08 * r), (.98 * r, y + .72 * r)], 12, 'keceham', lambda i, j, e: ((i % 3 + e) / 3, j / 3)); lathe(m, x, z, [(1.0 * r, y + .74 * r), (1.02 * r, y + .54 * r)], 12, 'mavi', lambda i, j, e: ((i % 2 + e) / 2, j)); lathe(m, x, z, [(.98 * r, y + .56 * r), (.96 * r, y)], 12, 'keceham', lambda i, j, e: ((i % 3 + e) / 3, .4 + .6 * j)); m.w = old
    lathe(m, x, z, [(.0, y + 1.36 * r), (.17 * r, y + 1.42 * r), (.22 * r, y + 1.3 * r)], 8, 'kalas', lambda i, j, e: ((i % 2 + e) / 2, j / 2)); w = .27 * r; f = z + .97 * r; beam(m, x - w, x + w, y, y + .52 * r, f - .1, f + .03, 'kapi', skip='bu'); beam(m, x - w * 1.25, x + w * 1.25, y + .52 * r, y + .62 * r, f - .1, f + .07, 'kalas', skip='bu')
def loft(m, R, name, n=8, cap=(1, 1), rep=2, k0=0.):   # a round body along a path in the y-z plane; ring: (y, z, half width, half height)
    C = []; Q = [np.array(r_[:2], float) for r_ in R]
    for i, r_ in enumerate(R):
        d = Q[min(len(R) - 1, i + 1)] - Q[max(0, i - 1)]; d /= np.linalg.norm(d); C.append([(np.cos(a) * r_[2], r_[0] + d[1] * np.sin(a) * r_[3], r_[1] - d[0] * np.sin(a) * r_[3]) for a in [2 * np.pi * (j + .5) / n for j in range(n)]])
    for i, (a, b) in enumerate(zip(C, C[1:])):
        for j in range(n): q = (j + 1) % n; u = lambda s: abs((s * 2 * rep / n) % 2 - 1); m.quad([b[q], b[j], a[j], a[q]], name, [(u(j + 1), ((i + 1) * .34 + k0) % 1.001), (u(j), ((i + 1) * .34 + k0) % 1.001), (u(j), ((i + 1) * .34 + k0) % 1.001 - .33), (u(j + 1), ((i + 1) * .34 + k0) % 1.001 - .33)])
    for f, c in ((cap[0], C[0]), (cap[1], C[-1])):
        if f: [m.tri([c[0], c[j], c[j + 1]], name, [(.5, .5), (.6, .5), (.6, .6)]) for j in range(1, n - 1)]
def horn(m, P, r, name='boynuz', n=5): [pole(m, a, b, r * (1 - i / (len(P) - 1)) + .006, name, n, r1=r * (1 - (i + 1) / (len(P) - 1)) + .006, along='u') for i, (a, b) in enumerate(zip(P, P[1:]))]

def ships():
    A = Atlas(SRC, size=(1024, 512)); kit(A); A.items = [i for i in A.items if i[0] in ('kalas', 'tahta', 'kesit', 'keceham', 'sepet', 'altinr', 'demirr', 'koyu', 'odun', 'kabuk')]
    wood(A, 'acik', (186, 140, 92), 170, 78, 6, 21); wood(A, 'orta', (140, 92, 58), 170, 78, 6, 22); wood(A, 'koyug', (102, 70, 50), 170, 78, 6, 23); wood(A, 'karag', (72, 50, 42), 170, 78, 6, 24); wood(A, 'guverte', (172, 132, 92), 90, 110, 8, 25); A.items[-1] = ('guverte', A.items[-1][1]); wood(A, 'kurek', (164, 122, 80), 40, 20, 1, 26)
    plain(A, 'mavi', TEAM, 60, 40, 10, 3); plain(A, 'halat', (150, 122, 86), 16, 16, 6, 4); plain(A, 'balik', (150, 168, 176), 30, 30, 14, 6); netting(A, 'ag'); plain(A, 'saman', (206, 170, 92), 40, 40, 26, 7); plain(A, 'kenar', (92, 62, 42), 20, 12, 8, 5); plain(A, 'tunc', (176, 122, 60), 30, 30, 12, 8); plain(A, 'boynuz', (222, 190, 128), 40, 14, 14, 9); plain(A, 'agizi', (120, 34, 30), 20, 20, 8, 2); plain(A, 'dis', (238, 228, 204), 10, 10, 4, 2); plain(A, 'tas', (142, 138, 130), 30, 30, 18, 3)
    CR = (222, 205, 168); RU = (150, 78, 50); sailcloth(A, 'yelkenb', CR, ((.62, .86, TEAM),), 130, 110, 1); sailcloth(A, 'yelkenk', TEAM, ((.0, .1, CR), (.3, .42, CR), (.62, .74, CR), (.92, 1.1, CR)), 170, 150, 2); sailcloth(A, 'yelkeny', CR, ((.1, .15, RU), (.34, .66, TEAM), (.85, .9, RU)), 170, 150, 3); sailcloth(A, 'yelkene', (146, 48, 36), ((.05, .1, (206, 156, 70)), (.9, .95, (206, 156, 70))), 200, 170, 4, serpent)
    scales(A, 'pul', (158, 66, 42), (92, 34, 28)); scales(A, 'pulk', (196, 142, 72), (138, 88, 44), 60, 60, 5)
    def shield(name, a, b, size=64):   # a round shield seen from the front: coloured, an iron rim, rivets
        y, x = np.mgrid[0:size, 0:size] - size / 2 + .5; r = np.hypot(x, y) / (size * .47); t = np.arctan2(y, x); o = np.where((((t / np.pi * 2 + 4.5) % 2) < 1)[..., None], np.array(a, float), np.array(b, float)); o = o * (1.06 - .16 * r[..., None] ** 2); o[r > .82] = (120, 84, 52); o[(r > .86) & (np.abs((t / np.pi * 6 + 12) % 1 - .5) < .14)] = (214, 178, 104); A.items.append((name, Image.fromarray(o.clip(0, 255).astype('uint8'))))
    shield('kalkan2', TEAM, CR); shield('kalkana', (212, 164, 72), (186, 134, 54)); x = np.zeros((70, 60, 3)) + (112, 72, 46); x[:, ::15] = (74, 46, 30); x[8:14] = x[56:62] = (196, 150, 72); A.items.append(('kapi', Image.fromarray(x.astype('uint8')))); im = A.pack(); ev = {}

    # the fishing boat: a pale little boat, one sail, baskets of fish, a net over the side
    m = ev[0] = Mesh(A); h = Hull(m, 3.6, .6, .42, .3, 'acik', 'guverte', .16, (.3, .42), n=10); h.post(1, .22, .16, .07, 'acik'); h.post(-1, .14, .1, .07, 'acik'); c = yelken(m, .25, 1.05, 2.3, 1.55, 'yelkenb', .3, (.1, 2.62), .055, wind=.05); [ip(m, p, (np.sign(p[0]) * h.w(-.35), h.s(-.35), h.z(-.35))) for p in c]; ip(m, (0, 2.55, .25), (0, h.s(.95), h.z(.95))); ip(m, (0, 2.55, .25), (0, h.s(-.95), h.z(-.95))); flandra(m, 0, 2.6, .2, .7, .2)
    for t in (-.42, .5): pole(m, (-h.w(t) + .03, .34, h.z(t)), (h.w(t) - .03, .34, h.z(t)), .07, 'kalas', 4, along='u')
    [kupa(m, x, .16, z, .17, .24, 'sepet', 'balik', 7) for x, z in ((-.24, -1.05), (.2, -1.12), (.0, 1.05))]; halat(m, .22, .16, -.35, .15); h.oars(-.62, -.62, 1, .9)
    n = 5; T = [-.3 + .5 * i / n for i in range(n + 1)]; R = [(-.26, -.06), (-.05, .09), (.05, .07), (.1, -.12), (.13, -.36)]      # the net laid over the side to dry, its cork floats along the edge
    P = lambda i, j: (-h.w(T[i]) - R[j][0], h.s(T[i]) + R[j][1] - (.05 * np.sin(np.pi * i / n * 2.) ** 2 if j == 4 else 0), h.z(T[i]))
    for i in range(n):
        for j in range(4): q = [P(a, b) for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))]; m.quad(q, 'ag', [(i / n, j / 4), ((i + 1) / n, j / 4), ((i + 1) / n, (j + 1) / 4), (i / n, (j + 1) / 4)])
    for i in range(n + 1): x, y, z = P(i, 4); pole(m, (x - .03, y, z - .05), (x - .03, y, z + .05), .045, 'acik', 5, caps='ab')

    # the transport: broad and low, two felt tents for the men, hay and chests, a mast with its sail rolled up
    m = ev[1] = Mesh(A); h = Hull(m, 6.0, 1.3, .62, .42, 'orta', 'guverte', .3, (.38, .5), (3., 4.), 12, wale=('kenar', .42, .6)); h.post(1, .3, .22, .11, 'orta'); h.post(-1, .24, .14, .11, 'orta'); yurt(m, 0, .3, -1.62, .82); yurt(m, 0, .3, 1.5, .82); dumen(m, h)
    pole(m, (0, .3, -.1), (0, 3.3, -.1), .085, 'kalas', 6, r1=.06); alem(m, 0, 3.28, -.1, .6); pole(m, (-1.25, 2.75, 0), (1.25, 2.75, 0), .05, 'kalas', 5, caps='ab', cap='kesit', along='u'); [pole(m, (a, 2.66 - .05 * (a * a < .7), .02), (b, 2.66 - .05 * (b * b < .7), .02), .12, 'keceham', 6, caps='ab', along='u') for a, b in ((-1.15, -.4), (-.4, .4), (.4, 1.15))]; [pole(m, (x - .03, 2.67, .02), (x + .03, 2.67, .02), .14, 'halat', 6, caps='ab') for x in (-.78, 0, .78)]
    [ip(m, (0, 3.15, -.1), (s * h.w(q), h.s(q), h.z(q))) for s in (1, -1) for q in (-.3, .22)]; flandra(m, 0, 3.24, -.15, 1.2, .32)
    [(beam(m, x - .26, x + .26, .3, .3 + e, z - .22, z + .22, n, skip='u')) for x, z, e, n in ((-.85, -.35, .42, 'saman'), (-.85, .15, .42, 'saman'), (.85, .1, .36, 'tahta'), (.82, -.42, .3, 'tahta'))]; kupa(m, .45, .3, 2.42, .17, .34, 'kalas'); cuval(m, -.42, .3, 2.45, .2); [pole(m, (s * (h.w(t) - .06), h.s(t), h.z(t)), (s * (h.w(t) - .06), h.s(t) + .42, h.z(t)), .035, 'kalas', 4, caps='b') for s in (1, -1) for t in (-.55, -.18, .18, .55)]; [pole(m, (s * (h.w(a) - .06), h.s(a) + .36, h.z(a)), (s * (h.w(b) - .06), h.s(b) + .36, h.z(b)), .025, 'halat', 3) for s in (1, -1) for a, b in ((-.55, -.18), (-.18, .18), (.18, .55))]

    # the galley: long and lean, a row of oars and shields, the striped sail in the player's colour, a bronze ram
    m = ev[2] = Mesh(A); h = Hull(m, 6.9, .82, .56, .4, 'orta', 'guverte', .26, (.85, .75), (2.2, 2.8), 14, wale=('mavi', .5, .68)); e = h.post(1, .85, .5, .12, 'orta', .12); f = h.post(-1, 1.0, .42, .12, 'orta', -.16); [lathe(m, 0, p[2], [(0, p[1] + .2), (.13, p[1] + .08), (.05, p[1] - .06)], 6, 'altinr', lambda i, j, e: ((i % 2 + e) / 2, j / 2)) for p in (e, f)]
    c = yelken(m, .2, 1.5, 3.5, 2.7, 'yelkenk', .55, (.2, 4.0), .08); [ip(m, p, (np.sign(p[0]) * h.w(-.25), h.s(-.25), h.z(-.25))) for p in c]; ip(m, (0, 3.9, .2), (0, h.s(.97), h.z(.97))); ip(m, (0, 3.9, .2), (0, h.s(-.97), h.z(-.97))); flandra(m, 0, 3.95, .14, 1.3, .32)
    h.oars(-.62, .58, 8, 1.7); h.shields(-.56, .52, 8, .22); dumen(m, h); horn(m, [(0, .06, 3.05), (0, .04, 3.5), (0, .02, 3.95)], .17, 'tunc', 6)
    [pole(m, (-h.w(t) + .1, .36, h.z(t)), (h.w(t) - .1, .36, h.z(t)), .06, 'kalas', 4, along='u') for t in (-.5, -.32, -.14, .24, .42)]; x = h.w(-.72) - .08; [pole(m, (s * x, .4, z), (s * x, 1.5, z), .035, 'kalas', 4) for s in (1, -1) for z in (-2.9, -2.1)]; cloth(m, lambda u, v: ((2 * u - 1) * (x + .08), 1.74 - .26 * (2 * u - 1) ** 2, -3.0 + 1.02 * v), 4, 2, 'mavi', hem=.12)

    # the galleon: tall dark hull, two masts, a castle at the stern under its tent, an engine on the deck
    m = ev[3] = Mesh(A); h = Hull(m, 8.4, 1.12, 1.0, .5, 'koyug', 'guverte', .62, (.75, .7), (2.4, 3.6), 14, wale=('tunc', .3, .37)); h.post(1, .7, .55, .16, 'koyug', .1); h.post(-1, .5, .2, .15, 'koyug')
    for z, y1, w, k in ((1.9, 4.0, 2.9, 4.5), (-.75, 4.5, 3.3, 5.1)): c = yelken(m, z, y1 - 2.15, y1, w, 'yelkeny', .55, (.5, k), .1); [ip(m, p, (np.sign(p[0]) * h.w((z - 1.1) / 4.2), h.s((z - 1.1) / 4.2), z - 1.1)) for p in c]; flandra(m, 0, k - .04, z - .06, 1.3, .34); [ip(m, (0, k - .2, z), (s * h.w(z / 4.2 - .1), h.s(z / 4.2 - .1), z - .42)) for s in (1, -1)]
    ip(m, (0, 4.35, 1.9), (0, h.s(.97), h.z(.97))); h.shields(-.38, .62, 8, .24); dumen(m, h, -.9); zc = -2.95; w = .92; y = 1.62      # the castle
    pbox(m, -w, w, .62, y, zc - .75, zc + .75, 'koyug', 1.6, 1.0, skip='u', top='guverte', ttw=1.2, tth=1.4); pbox(m, -w - .08, w + .08, y - .02, y + .1, zc - .83, zc + .83, 'tunc', 2., .2, skip=''); [beam(m, *sorted((s * (w - .02), s * (w + .08))), y + .1, y + .42, zc - .8, zc + .8, 'tahta', skip='u') for s in (1, -1)]; beam(m, -w, w, y + .1, y + .42, zc - .83, zc - .74, 'tahta', skip='u'); beam(m, -.2, .2, .62, 1.4, zc + .74, zc + .79, 'kapi', skip='bu')
    [pole(m, (s * (w - .06), y + .1, zc + q * .7), (s * (w - .06), y + 1.15, zc + q * .7), .05, 'kalas', 4) for s in (1, -1) for q in (1, -1)]; pole(m, (0, y + 1.66, zc - .95), (0, y + 1.66, zc + .95), .045, 'kalas', 4, caps='ab', cap='kesit', along='u')
    for s in (1, -1): cloth(m, lambda u, v, s=s: (s * (w + .22) * v, y + 1.72 - .62 * v - .07 * np.sin(np.pi * v), zc + s * (.98 - 1.96 * u)), 3, 3, 'mavi', hem=.1)
    z = .55; [(pole(m, (s * .34, .62, z + .62), (s * .34, 1.6, z), .055, 'kalas', 4), pole(m, (s * .34, .62, z - .5), (s * .34, 1.6, z), .055, 'kalas', 4)) for s in (1, -1)]; pole(m, (-.42, 1.58, z), (.42, 1.58, z), .06, 'kalas', 5, caps='ab', cap='kesit', along='u'); pole(m, (0, 1.95, z + .5), (0, .95, z - .85), .05, 'kalas', 4, caps='ab'); beam(m, -.2, .2, 1.72, 2.12, z + .42, z + .74, 'tas'); lathe(m, 0, z - .9, [(0, 1.14), (.15, 1.04), (.17, .92), (.0, .82)], 7, 'tas', lambda i, j, e: ((i % 2 + e) / 2, j / 3))
    [lathe(m, x, z_, [(0, .62 + 2 * r), (r * .8, .62 + 1.6 * r), (r, .62 + r), (r * .7, .62)], 6, 'tas', lambda i, j, e: ((i % 2 + e) / 2, j / 3)) for x, z_, r in ((.62, .1, .13), (.66, .42, .13), (-.64, .2, .13))]; [pole(m, (x, h.s(.75), 3.0), (x * 1.15, h.s(.75) + 1.3, 3.05), .03, 'kurek', 4) for x in ()]

    # the dragon ship: black hull, red sails with the golden dragon, a carved dragon rising out of the bow
    m = ev[4] = Mesh(A); L = 9.3; h = Hull(m, 8.2, 1.05, .86, .48, 'karag', 'guverte', .5, (.7, .8), (2.3, 2.9), 14, rail='kenar', wale=('mavi', .46, .64))
    for z, y1, w, k in ((1.45, 3.9, 2.8, 4.35), (-1.35, 4.35, 3.2, 4.85)): c = yelken(m, z, y1 - 2.2, y1, w, 'yelkene', .6, (.4, k), .1); [ip(m, p, (np.sign(p[0]) * h.w((z - 1.) / 4.1), h.s((z - 1.) / 4.1), z - 1.)) for p in c]; flandra(m, 0, k - .04, z - .06, 1.4, .36); [ip(m, (0, k - .2, z), (s * h.w(z / 4.1 - .1), h.s(z / 4.1 - .1), z - .41)) for s in (1, -1)]
    h.oars(-.6, .56, 8, 1.8); h.shields(-.55, .55, 9, .23, 'kalkana'); dumen(m, h, -.84)
    N_ = [(.0, 3.35, .3, .34), (.62, 3.85, .29, .32), (1.25, 4.0, .25, .29), (1.8, 3.92, .22, .27), (2.25, 3.88, .23, .27), (2.55, 4.0, .25, .27)]; loft(m, N_, 'pul', 8, (0, 0)); n2 = [(y, z + .22, w * .72, w * .32) for y, z, w, _ in N_[:-1]]; loft(m, n2, 'pulk', 6, (0, 0), 1)      # the neck, its paler throat
    loft(m, [(2.52, 3.86, .2, .22), (2.66, 4.08, .3, .27), (2.64, 4.36, .27, .22), (2.57, 4.66, .19, .15), (2.56, 4.92, .165, .135), (2.53, 5.06, .1, .08)], 'pul', 8); loft(m, [(2.36, 4.05, .2, .1), (2.2, 4.38, .17, .08), (2.12, 4.72, .13, .065), (2.13, 4.9, .07, .04)], 'pul', 6, k0=.2); m.quad([(-.16, 2.4, 4.1), (.16, 2.4, 4.1), (.1, 2.18, 4.76), (-.1, 2.18, 4.76)], 'agizi')
    for s in (1, -1):
        horn(m, [(s * .15, 2.82, 4.05), (s * .25, 3.08, 3.8), (s * .33, 3.2, 3.45), (s * .36, 3.45, 3.2)], .075); horn(m, [(s * .26, 2.62, 4.0), (s * .42, 2.66, 3.78), (s * .5, 2.8, 3.58)], .05); lathe(m, s * .2, 4.3, [(0, 2.88), (.05, 2.85), (.06, 2.79), (.03, 2.74)], 6, 'altinr', lambda i, j, e: (.5, .5)); pole(m, (s * .12, 2.92, 4.14), (s * .27, 2.86, 4.42), .045, 'pul', 4, caps='ab')
        [m.tri([(s * x, 2.45, z - .05), (s * x, 2.45, z + .05), (s * x, 2.3, z)], 'dis', [(0, 0), (1, 0), (.5, 1)]) for x, z in ((.17, 4.5), (.155, 4.7), (.13, 4.88))]; horn(m, [(s * .12, 2.5, 4.95), (s * .3, 2.3, 5.1), (s * .36, 2.05, 5.0)], .02, 'altinr', 3)
    C = [(.95, 3.72), (1.45, 3.7), (1.9, 3.62), (2.32, 3.62), (2.72, 3.78)]; [m.tri([(0, y - .2, z + .06), (0, y + .2, z - .34), (0, y + .2, z + .06)], 'altinr', [(0, 1), (.5, 0), (1, 1)]) for y, z in C]      # the crest
    loft(m, [(.5, -3.7, .26, .26), (1.05, -4.15, .2, .22), (1.7, -4.3, .15, .17), (2.25, -4.12, .11, .12), (2.6, -3.8, .06, .07), (2.72, -3.5, .02, .02)], 'pul', 7); m.tri([(0, 2.62, -3.8), (0, 3.1, -3.25), (0, 2.6, -3.4)], 'altinr', [(0, 1), (.5, 0), (1, 1)])
    return im, {'ev7_%d' % i: q for i, q in ev.items()}
if __name__ == '__main__': os.makedirs(OUT, exist_ok=True); im, M = ships(); save(OUT, 'gemi', im, M, 1, 0); [print(n, 'tris', len(q.P) // 3) for n, q in M.items()]
