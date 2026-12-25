# Ötüken - the ships laid by hand, with the shapes and pieces of make-houses.py.
#   python tools/make-ships.py <root dir of the drawings> <out dir>            (numpy + Pillow)
# Writes <out>/gemi.glb: one picture and one mesh per ship (ev7_0 .. ev7_4: fishing boat, transport, galley, galleon,
# dragon ship; ev7_5, ev7_6: the oars and rowers of the galley and the dragon ship, which the game moves; ev7_7, 8: a soldier aboard, the cast net; ev7_9 .. 13: the ropes of the five ships; src/render/glb-models.js loadSea). Units are tiles, the water is y = 0, the bow looks to +z.
import importlib.util, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
_s = importlib.util.spec_from_file_location('houses', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make-houses.py')); _h = importlib.util.module_from_spec(_s); _s.loader.exec_module(_h)
globals().update({k: v for k, v in vars(_h).items() if not k.startswith('__')})
TEAM = (58, 88, 176)

def sailcloth(A, name, rgb, bands=(), w=170, h=150, seed=1, art=None, fine=0):   # lengths of cloth sewn side by side, bands across: (from, to, colour)
    g = np.random.default_rng(seed); o = np.zeros((h, w, 3)) + np.array(rgb, float); v = np.linspace(0, 1, h)
    for a, b, c in bands: o[(v >= a) & (v < b)] = c
    x = np.arange(w); d = np.abs((x / w * 6) % 1 - .5) * w / 6; o = o * (1 - .10 * np.clip(1 - (w / 12 - d) / 1.6, 0, 1))[None, :, None]; o += (soft_noise(g, w, h, 6) * 16)[..., None]; o[:4] *= .8; o[-4:] *= .8
    if fine:      # lengths sewn with a double seam, reef bands with their ties, a rope along the edge, stains towards the foot
        o -= (np.clip(v - .75, 0, 1) * 60 * (.5 + soft_noise(g, w, h, 9)))[..., None] if 0 else np.clip(v - .8, 0, 1)[:, None, None] * 70
        for y in (.2, .3): k = int(h * y); o[k:k + 2] *= .86; o[k - 1] *= 1.05; [o.__setitem__((slice(k, k + int(h * .045)), slice(int(q), int(q) + 2)), o[k:k + int(h * .045), int(q):int(q) + 2] * .72) for q in np.arange(w / 24, w, w / 12)]
        o[:, :5] = o[:, -5:] = (150, 122, 86); o[-5:] = (150, 122, 86); o[:, 5:7] *= .8; o[:, -7:-5] *= .8
    im = Image.fromarray(o.clip(0, 255).astype('uint8')); A.items.append((name, art(im) if art else im))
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

def strakes(A, name, rgb, w, h, seed):   # six laid planks of a hull: grain, the lap's shade, trenails, a butt here and there
    wood(A, name, rgb, w, h, 6, seed); im = A.items[-1][1]; o = np.asarray(im, float).copy(); g = np.random.default_rng(seed); q = h / 6
    y = (np.arange(h) % q) / q; o *= (1.05 - .16 * np.clip((y - .72) / .28, 0, 1) - .10 * np.clip((.14 - y) / .14, 0, 1))[:, None, None]
    n = np.asarray(Image.fromarray((g.random((h, 14)) * 255).astype('uint8')).resize((w, h), Image.BICUBIC), float) / 255 - .5; o += (n * 20)[..., None]
    for i in range(6):
        b = int(g.uniform(.1, .9) * w); o[int(q * i) + 1:int(q * (i + 1)), b:b + 2] *= .6
        for x in np.arange(w / 36, w, w / 18): c, r_ = int(x), int(q * (i + .84)); o[r_ - 1:r_ + 2, c - 1:c + 2] = np.array(rgb) * .5; o[r_ - 1, c - 1:c + 1] = np.array(rgb) * 1.15
    A.items[-1] = (name, Image.fromarray(o.clip(0, 255).astype('uint8')))
def kaftan(A, name, rgb, trim, w=120, h=110):   # a coat unrolled: its opening in the middle, edging, a leather belt with plates; and its sleeve (name + k)
    g = np.random.default_rng(len(name)); o = np.zeros((h, w, 3)) + np.array(rgb, float); o += (soft_noise(g, w, h, 7) * 22)[..., None]; x = np.arange(w); v = np.linspace(0, 1, h); o *= (1 - .13 * np.clip(np.cos(x / w * 2 * np.pi * 7), 0, 1) * np.clip((v[:, None] - .62) * 4, 0, 1))[..., None]
    t = np.array(trim, float); c = w // 2; o[:, c - 5:c + 5] = t; o[:, c - 1:c + 1] = t * .5; o[-9:-3] = t; o[:7] = t
    for i in range(0, w, 8): o[-8:-4, i:i + 4] = np.array(rgb) * .8
    b0, b1 = int(h * .575), int(h * .645); o[b0:b1] = (84, 54, 36); o[b0] *= .6; o[b1 - 1] *= .6
    for i in range(4, w, 12): o[b0 + 2:b1 - 2, i:i + 5] = (214, 172, 92)
    o[int(h * .5):b0, c - 5:c + 5] = t; A.items.append((name, Image.fromarray(o.clip(0, 255).astype('uint8')))); s_ = np.zeros((30, 60, 3)) + np.array(rgb, float) * .96 + (soft_noise(g, 60, 30, 6) * 20)[..., None]; s_[:, :4] = s_[:, -4:] = t; A.items.append((name + 'k', Image.fromarray(s_.clip(0, 255).astype('uint8'))))
def face(A, w=96, h=72):   # a stern face unrolled, its middle in front: brows, eyes, moustache and beard, hair behind
    k = 3; im = Image.new('RGB', (w * k, h * k), (204, 148, 110)); d = ImageDraw.Draw(im); S = lambda *q: [(x * w * k, y * h * k) for x, y in q]; H = (52, 36, 26)
    d.rectangle(S((0, 0), (.27, 1)), fill=H); d.rectangle(S((.73, 0), (1, 1)), fill=H); d.polygon(S((.27, .62), (.36, .70), (.42, .66), (.58, .66), (.64, .70), (.73, .62), (.73, 1), (.27, 1)), fill=H); d.ellipse(S((.455, .735), (.545, .775)), fill=(150, 80, 66)); d.polygon(S((.47, .3), (.53, .3), (.55, .6), (.45, .6)), fill=(222, 166, 126)); d.line(S((.45, .605), (.55, .605)), fill=(150, 96, 70), width=4)
    for s_ in (1, -1): X = lambda q: .5 + s_ * q; d.polygon(S((X(.03), .30), (X(.16), .20), (X(.175), .27), (X(.04), .37)), fill=H); a, b = sorted((X(.055), X(.135))); d.ellipse(S((a, .355), (b, .50)), fill=(250, 244, 232)); a, b = sorted((X(.075), X(.118))); d.ellipse(S((a, .355), (b, .50)), fill=(34, 22, 16)); d.line(S((X(.04), .37), (X(.15), .35)), fill=(60, 38, 28), width=5)
    A.items.append(('yuz', im.resize((w, h), Image.LANCZOS)))
def frieze(A, name, rgb, c2, w=360, h=40):   # the painted board under the rail: a woven pattern of the steppe, lozenges between rows of triangles
    k = 3; im = Image.new('RGB', (w * k, h * k), tuple(rgb)); d = ImageDraw.Draw(im); W, H = w * k, h * k; n = 12; p = W / n; d.rectangle([0, 0, W, H * .07], fill=c2); d.rectangle([0, H * .93, W, H], fill=c2); dk = tuple(int(v * .55) for v in rgb)
    for i in range(n):
        x = p * (i + .5); q = lambda a, f: d.polygon([(x - p * .36 * a, H * .5), (x, H * (.5 - .33 * a)), (x + p * .36 * a, H * .5), (x, H * (.5 + .33 * a))], fill=f); q(1, c2); q(.62, dk); q(.3, c2)
        for e in (0, 1): X = p * i; Y = (H * .07, H * .3) if not e else (H * .93, H * .7); [d.polygon([(xx - p * .14, Y[0]), (xx + p * .14, Y[0]), (xx, Y[1])], fill=c2) for xx in (X, X + p)]
    o = np.asarray(im.resize((w, h), Image.LANCZOS), float); A.items.append((name, Image.fromarray((o + (soft_noise(np.random.default_rng(5), w, h, 20) * 26)[..., None]).clip(0, 255).astype('uint8'))))
def netting(A, name, w=120, h=110, n=9):   # a knotted net, folded on itself so that nothing shows through
    k = 3; im = Image.new('RGB', (w * k, h * k), (84, 72, 56)); D_ = ImageDraw.Draw(im); s = w * k / n
    for c, o, t in (((66, 56, 44), s * .3, 5), ((164, 142, 106), 0, 5)):
        for i in range(-n * 2, n * 3): D_.line([(i * s + o, 0), (i * s + o + h * k, h * k)], fill=c, width=t); D_.line([(i * s + o, h * k), (i * s + o + h * k, 0)], fill=c, width=t)
    A.items.append((name, im.resize((w, h), Image.LANCZOS)))

def ip(m, a, b, r=.018): pole(getattr(m, 'gear', m), tuple(a), tuple(b), r, 'halat', 3)      # (the ropes of a ship are a mesh of their own, m.gear: no dotted shadows of thin lines)
def tube(m, P, R, name, n=8, rep=.7, caps='', cap=None, sq=1.):   # one smooth body along a curve; R: (half width across, half height) at every point; sq < 1: a squared timber
    P = [np.array(p, float) for p in P]; C = []; S = [0.]; side = None
    for i, p in enumerate(P):
        d = P[min(len(P) - 1, i + 1)] - P[max(0, i - 1)]; d /= np.linalg.norm(d); x = np.array((1., 0, 0)) if side is None else side; x = x - d * (x @ d)
        if np.linalg.norm(x) < .2: x = np.array((0, 0, 1.)) - d * d[2]
        x /= np.linalg.norm(x); side = x; y = np.cross(d, x); f = lambda v: np.sign(v) * abs(v) ** sq; C.append([p + x * R[i][0] * f(np.cos(2 * np.pi * (j + .5) / n)) + y * R[i][1] * f(np.sin(2 * np.pi * (j + .5) / n)) for j in range(n + 1)]); S.append(S[-1] + (np.linalg.norm(P[min(len(P) - 1, i + 1)] - p)))
    fold = lambda v: abs((v / rep) % 2 - 1)
    for i, (a, b) in enumerate(zip(C, C[1:])):
        for j in range(n): t0, t1 = [abs((q * 2 / n) % 2 - 1) * .96 + .02 for q in (j, j + 1)]; m.quad([tuple(b[j]), tuple(b[j + 1]), tuple(a[j + 1]), tuple(a[j])], name, [(fold(S[i + 1]), t0), (fold(S[i + 1]), t1), (fold(S[i]), t1), (fold(S[i]), t0)])
    for k, c in (('a', C[0]), ('b', C[-1])):
        if k in caps: [m.tri([tuple(c[0]), tuple(c[j + 1]), tuple(c[j])] if k == 'a' else [tuple(c[0]), tuple(c[j]), tuple(c[j + 1])], cap or name, [(.5 + .4 * np.cos(q), .5 + .4 * np.sin(q)) for q in ((.5) * 2 * np.pi / n, (j + 1.5) * 2 * np.pi / n, (j + .5) * 2 * np.pi / n)]) for j in range(1, n - 1)]
def flandra(m, x, y, z, L, h, name='mavi', d=-1):   # a long pennant with two tails
    old = m.w; m.w = lambda p: .2 * min(1., abs(p[2] - z) / L); n = 4; e = lambda t: h * (1 - .45 * t)
    for i in range(n):
        a, b = i / n, (i + 1) / n; q = [(x, y, z + d * L * a), (x, y - .05 * b, z + d * L * b), (x, y - e(b) - .05 * b, z + d * L * b), (x, y - e(a) - .05 * a, z + d * L * a)]; t = [(a, 0), (b, 0), (b, 1), (a, 1)]
        if i == n - 1: q = [q[0], q[1], (x, y - e(a) / 2 - .05 * a, z + d * L * a), (x, y - e(a) / 2 - .05 * a, z + d * L * a)]; r_ = [(x, y - e(a) / 2 - .05 * a, z + d * L * a), (x, y - e(b) - .05 * b, z + d * L * b), (x, y - e(a) - .05 * a, z + d * L * a)]; m.tri(q[:3], name, t[:3]); m.tri(r_, name, [(a, .5), (b, 1), (a, 1)]); break
        m.quad(q, name, t)
    m.w = old
class Hull:      # t -1 stern .. 1 bow; w(t) half width at the rail, s(t) the rail's height, D depth under water; rake: how much shorter the ends are at the keel
    """A clinker-built hull: bent strakes lapping over each other, a rail, ribs inside, decks at one or more heights that follow its shape."""
    def __init__(h, m, L, W, s, D, wood_, decks, paint=(), fine=(2.4, 2.8), blunt=(.72, .72), rake=(.80, .84), N=20, J=6, inn=None, floor='guverte', ribs=1, rail='kenar'):
        h.m, h.L, h.D, h.s, h.decks = m, L, D, s, decks; inn = inn or wood_; pw = lambda t, i: max(0., 1 - abs(t) ** fine[i]) ** blunt[i]
        h.w = lambda t: W * pw(t, 0 if t < 0 else 1); top = max(s(-1), s(1))
        h.y = lambda t, q: -D * (1 - abs(t) ** 6) * (1 - q) + s(t) * q - .30 * abs(t) ** 6 * (1 - q)
        h.k = lambda y, e: rake[0 if e < 0 else 1] + (1 - rake[0 if e < 0 else 1]) * np.clip((y + D) / (top + D), 0, 1) ** .62
        h.x = lambda t, q: h.w(t) * (1 - (1 - q) ** 2.6) ** .75
        h.p = lambda t, q, o=0.: np.array((h.x(t, q) + o, h.y(t, q), t * L / 2 * h.k(h.y(t, q), t)))
        h.z = lambda t: h.p(t, 1)[2]; h.at = lambda t, y: min(1., max(0., (y - h.y(t, 0)) / (h.y(t, 1) - h.y(t, 0)))); h.half = lambda t, y: h.x(t, h.at(t, y))
        T = [np.sin(np.pi / 2 * (-1 + 2 * i / N)) * .55 + (-1 + 2 * i / N) * .45 for i in range(N + 1)]; q0 = max(.1, h.at(0, -.22)); Q = [q0 + (1 - q0) * j / J for j in range(J + 1)]; paint = dict(paint)
        mir = lambda p, sd: (sd * p[0], p[1], p[2])
        def strip(A_, B, a, b, sd, name, uv): c = [mir(p, sd) for p in (B, A_, a, b)]; (u0, v0, u1, v1) = uv; m.quad(c if sd > 0 else [c[1], c[0], c[3], c[2]], name, [(u1, v0), (u0, v0), (u0, v1), (u1, v1)] if sd > 0 else [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
        for i, (a, b) in enumerate(zip(T, T[1:])):
            u = (i % 3) / 3, (i % 3 + 1) / 3
            for sd in (1, -1):
                for j in range(J):       # each strake stands out a little at its lower edge, over the one below
                    n = paint.get(J - 1 - j, wood_); o = lambda t: (.034 if j else 0.) * (1 - abs(t) ** 7); V = (j % 6) / 6
                    strip(h.p(a, Q[j + 1]), h.p(b, Q[j + 1]), h.p(a, Q[j], o(a)), h.p(b, Q[j], o(b)), sd, n, (u[0], V + .012, u[1], V + .155) if n == wood_ else (u[0], .1, u[1], .9))
                    if j: strip(h.p(a, Q[j], o(a)), h.p(b, Q[j], o(b)), h.p(a, Q[j], -.01), h.p(b, Q[j], -.01), sd, 'kenar', (u[0], .1, u[1], .5))      # (the lap closed from below)
                ya, yb = [max(y for t0, t1, y in decks if t0 - 1e-6 <= (a + b) / 2 <= t1 + 1e-6)] * 2; th = .07
                ia, ib = h.p(a, 1, -th), h.p(b, 1, -th); da, db = np.array((max(0, h.half(a, ya) - th), ya, a * L / 2 * h.k(ya, a))), np.array((max(0, h.half(b, yb) - th), yb, b * L / 2 * h.k(yb, b)))
                ia[0], ib[0] = max(0, ia[0]), max(0, ib[0]); strip(ib, ia, db, da, sd, inn, (u[0], .02, u[1], .48))      # the inner side
                r0, r1 = .045, .075; A0, B0 = h.p(a, 1), h.p(b, 1); up = lambda p, o, y: np.array((max(0, p[0] + o), p[1] + y, p[2]))      # the rail
                strip(up(A0, r0, .05), up(B0, r0, .05), up(A0, r0, -.07), up(B0, r0, -.07), sd, rail, (u[0], .1, u[1], .5)); strip(up(A0, -r1, .05), up(B0, -r1, .05), up(A0, r0, .05), up(B0, r0, .05), sd, rail, (u[0], .5, u[1], .95)); strip(up(B0, -r1, .05), up(A0, -r1, .05), up(B0, -r1, -.05), up(A0, -r1, -.05), sd, rail, (u[0], .1, u[1], .5))
                if ribs and 1 < i < N - 1 and i % 2 == 0 and da[0] > .15: q = np.array((-.05, 0, 0)); e = np.array((0, 0, .045)); c = [ia + q - e, ia + q + e, da + q * .6 + e, da + q * .6 - e]; c = [mir(p, sd) for p in c]; m.quad(c, inn, [(0, .5), (0, .7), (1, .7), (1, .5)])
            zb = lambda t, y: t * L / 2 * h.k(y, t); xa, xb = max(0, h.half(a, ya) - .06), max(0, h.half(b, yb) - .06); m.quad([(-xa, ya, zb(a, ya)), (xa, ya, zb(a, ya)), (xb, yb, zb(b, yb)), (-xb, yb, zb(b, yb))], floor, [((i % 4) / 4, 0), ((i % 4) / 4, 1), ((i % 4 + 1) / 4, 1), ((i % 4 + 1) / 4, 0)])
        for (a0, a1, ya), (b0, b1, yb) in zip(decks, decks[1:]):      # the wall between two decks
            t = min(T, key=lambda q: abs(q - a1)); lo, hi = sorted((ya, yb)); z = zb(t, hi); x0, x1 = h.half(t, lo) - .06, h.half(t, hi) - .06; m.quad([(-x1, hi, z), (x1, hi, z), (x0, lo, zb(t, lo)), (-x0, lo, zb(t, lo))], inn, [(0, 0), (1, 0), (1, 1), (0, 1)]); beam(m, -x1, x1, hi - .06, hi + .03, z - .05, z + .06, rail, skip='')
        h.T = T
    def stem(h, e, r, name, over=()):   # the curved timber the strakes end in; over: how it goes on above the rail [(y, z beyond the end)]
        y1 = h.s(e); P = [np.array((0, y, e * (h.L / 2 * h.k(y, e) - .015))) for y in np.linspace(-.3, y1, 6)] + [np.array((0, y1 + y, e * (h.L / 2 + z))) for y, z in over]; n = len(P) - 1; k = lambda i: 1.15 - .62 * (i / n) ** 1.3
        tube(h.m, P, [(r * .62 * k(i), r * 1.15 * k(i)) for i in range(n + 1)], name, 8, .8, 'b', 'kesit', .7); return P[-1]
    def line(h, n=20): t = [np.sin(np.pi * (i / n - .5)) for i in range(n + 1)]; return [[round(float(h.half(q, .02)), 3), round(float(q * h.L / 2 * h.k(.02, q)), 3)] for q in t]      # where the water meets it: half width, z
    def shields(h, t0, t1, n, r, name='kalkan2', y=.0):
        for t in np.linspace(t0, t1, n):
            for sd in (1, -1): c = np.array((sd * (h.w(t) + .075), h.s(t) - r * .3 + y, h.z(t))); disc(h.m, tuple(c), (sd, .16, 0), r, name, 12, .5); pole(h.m, tuple(c - (sd * .04, 0, 0)), tuple(c), r * 1.02, 'kenar', 12, turn0=.5); pole(h.m, tuple(c), tuple(c + (sd * .05, .008, 0)), r * .27, 'altinr', 8, caps='b', cap='altinr', r1=r * .14)

def man(m, x, y, z, face=0., k=1., coat='kaftan', hat='keceham', sit=0, hands=None, lite=0):   # a sailor: belted kaftan, felt cap with a fur brim or a pointed helmet; face: turns; hands: the two places he holds
    c, s_ = np.cos(face * 2 * np.pi), np.sin(face * 2 * np.pi); W = lambda a, b, d: (x + (a * c + d * s_) * k, y + b * k, z + (-a * s_ + d * c) * k); n = 8; up = -.2 if sit else 0.; lean = .05 if sit else .015
    def body(prof, name, v0=0., v1=1.):   # rings from below: (height, half width, half depth, forward)
        g = lambda i, q: W(q[1] * np.sin(2 * np.pi * i / n), q[0] + up, q[2] * -np.cos(2 * np.pi * i / n) + q[3]); y0, y1 = prof[0][0], prof[-1][0]; v = lambda q: v1 - (v1 - v0) * (q[0] - y0) / (y1 - y0)
        for a, b in zip(prof, prof[1:]):
            for i in range(n): m.quad([g(i + 1, b), g(i, b), g(i, a), g(i + 1, a)], name, [((i + 1) / n, v(b)), (i / n, v(b)), (i / n, v(a)), ((i + 1) / n, v(a))])
    f = lambda q: lean * max(0, (q - .4)) / .4
    body([(.34 if sit else .24, .165, .15 if sit else .135, .03 if sit else 0), (.47, .125, .1, f(.47)), (.62, .142, .1, f(.62)), (.73, .15, .09, f(.73)), (.79, .085, .065, f(.79)), (.83, .045, .045, f(.83))], coat); e = f(.95)
    body([(.81, .035, .04, e + .012), (.87, .076, .08, e + .008), (.95, .084, .09, e), (1.02, .07, .076, e)], 'yuz')
    if hat == 'celik': body([(.955, .1, .106, e), (1.03, .094, .1, e - .003), (1.10, .06, .064, e - .008), (1.15, .018, .018, e - .01), (1.21, .004, .004, e - .012)], 'celik')
    else: body([(.95, .095, .1, e), (.985, .122, .128, e), (1.025, .094, .1, e)], 'kurk'); body([(1.015, .09, .096, e), (1.11, .062, .066, e - .01), (1.20, .006, .006, e - .025)], hat)
    for sd in (1, -1):
        h_ = np.array(hands[0 if sd > 0 else 1] if hands else W(sd * .19, .46 + up, .1)); sh = np.array(W(sd * .135, .735 + up, f(.73))); el = (sh + h_) / 2 + np.array(W(sd * .05, -.06, -.03)) - np.array((x, y, z)); wr = el + (h_ - el) * .8; tube(m, [sh, el, wr], [(.05 * k, .05 * k), (.044 * k, .044 * k), (.038 * k, .038 * k)], coat + 'k', 5 if lite else 6); tube(m, [wr, h_ + (h_ - wr) * .25], [(.027 * k, .027 * k), (.02 * k, .02 * k)], 'ten', 5, caps='b')
        if sit: tube(m, [W(sd * .075, .2, .02), W(sd * .095, .19, .27), W(sd * .095, .06, .3)], [(.068 * k, .06 * k), (.056 * k, .056 * k), (.05 * k, .05 * k)], 'pantol', 5); pole(m, W(sd * .095, .08, .3), W(sd * .095, -.13, .32), .048 * k, 'cizme', 5)
        else: pole(m, W(sd * .07, .16, 0), W(sd * .078, .3, 0), .056 * k, 'pantol', 6); pole(m, W(sd * .082, .0, .012), W(sd * .074, .19, 0), .05 * k, 'cizme', 6, r1=.055 * k); tube(m, [W(sd * .082, .028, -.02), W(sd * .088, .024, .1)], [(.045 * k, .03 * k), (.026 * k, .018 * k)], 'cizme', 5, caps='b')

def crewed_oars(m, h, t0, t1, n, L, name='kurek', men=1):   # the two banks of oars and the men on the thwarts: a mesh of its own, the game swings it
    for i, t in enumerate(np.linspace(t0, t1, n)):
        for sd in (1, -1):
            z = h.z(t); x = h.w(t); y = h.s(t) + .085; inb = np.array((sd * (x - .42), y + .1, z + .1)); por = np.array((sd * (x + .02), y, z)); [pole(m, por + (0, -.1, q), por + (0, .07, q), .016, 'kenar', 4) for q in (-.045, .045)]; out = np.array((sd * (x + L * .84), -.06, z - .34)); d = (out - por) / np.linalg.norm(out - por); e = out + d * .5; tube(m, [inb, por, out, out + d * .12, out + d * .34, e], [(.024, .024), (.028, .028), (.022, .022), (.06, .014), (.078, .012), (.05, .008)], name, 6, 1.2, 'ab')
            if men: man(m, sd * (x - .42), h.decks[0][2] + .12, z + .34, .5, .92, ('kaftan', 'kaftan2', 'kaftan3')[(i * 2 + (sd > 0)) % 3], ('keceham', 'boz', 'keceko')[(i + (sd > 0) * 2) % 3], 1, (tuple(inb + (0, .01, .02)), tuple(inb + (sd * .1, .0, .0))), 1)
mid = lambda a, b, n: (a - (b - a) / (n - 1) / 2, b + (b - a) / (n - 1) / 2, n + 1)      # shields hang between the oars
def thwarts(m, h, t0, t1, n): [beam(m, -h.half(t, h.decks[0][2] + .2) + .05, h.half(t, h.decks[0][2] + .2) - .05, h.decks[0][2] + .17, h.decks[0][2] + .23, h.z(t) + .24, h.z(t) + .44, 'acik') for t in np.linspace(t0, t1, n)]

LINES = {}
def sail(m, h, z, foot, y0, y1, w0, w1, name, k, deep=.5, r=.085, nu=7, nv=6, wind=.16, wood_='direk', shroud=(.0, .9), rungs=5, back=None, fore=None, basket=0, pen=1.2):   # the mast with its rigging and a square sail full of wind
    top = (0, k, z); pole(m, (0, foot, z), (0, foot + (k - foot) * .55, z), r, wood_, 7, r1=r * .86); pole(m, (0, foot + (k - foot) * .55, z), top, r * .86, wood_, 6, r1=r * .6, caps='b', cap='kesit'); [pole(m, (0, y, z), (0, y + .07, z), r * 1.22, 'altinr', 7, caps='b', cap='altinr') for y in (foot + .32, y1 + .12)]; alem(m, 0, k - .02, z, .62)
    B = lambda s: (s * w1 * .56, y1 - .05 * s * s, z + .11); [pole(m, B(a), B(b), r * .62 * (1 - .28 * abs(a)), wood_, 5, r1=r * .62 * (1 - .28 * abs(b)), along='u', caps='b' if b == 1 else 'a' if a == -1 else '', cap='kesit') for a, b in ((-1, -.34), (-.34, .34), (.34, 1))]      # the yard, bent a little by the pull
    P = lambda u, v: ((u - .5) * ((w1 + (w0 - w1) * v) * (1 - .055 * np.sin(np.pi * v))), y1 - .03 - .05 * (2 * u - 1) ** 2 + (y0 - y1) * (v - .075 * np.sin(np.pi * u) * v ** 3), z + .15 + deep * (np.sin(np.pi * min(1, .06 + v * .80)) ** .8) * (1 - .82 * (2 * u - 1) ** 4 - .1 * (2 * u - 1) ** 2))
    old = m.w; m.w = lambda p: wind * min(1., max(0., (y1 - p[1]) / (y1 - y0)) * 1.4)
    for i in range(nu):
        for j in range(nv): m.quad([P(i / nu, j / nv), P((i + 1) / nu, j / nv), P((i + 1) / nu, (j + 1) / nv), P(i / nu, (j + 1) / nv)], name, [(i / nu, j / nv), ((i + 1) / nu, j / nv), ((i + 1) / nu, (j + 1) / nv), (i / nu, (j + 1) / nv)])
    m.w = old; [ip(m, (0, k - .12, z), (s * w1 * .53, y1 + .02, z + .1), .014) for s in (1, -1)]; [pole(m, (u, y1 + .045, z + .13), (u, y1 - .10, z + .15), .05, 'halat', 4) for u in np.linspace(-.44, .44, 5) * w1]      # lifts, and the lashings of the sail
    tz = lambda zz: min(np.linspace(-.97, .97, 98), key=lambda t: abs(h.z(t) - zz)); hd = np.array((0, y1 + .22, z))
    for s in (1, -1):
        F = [np.array((s * (h.w(tz(z - q)) + .02), h.s(tz(z - q)) + .03, z - q)) for q in np.linspace(*shroud, 3)]; [ip(m, f, hd, .017) for f in F]
        for a in np.linspace(.12, .66, rungs): p = [f + (hd - f) * a for f in (F[0], F[2])]; ip(m, *p, .011)
        t = tz(z - 1.5); ip(m, P(.5 + s * .5, 1), (s * h.w(t), h.s(t) + .04, h.z(t)), .013)
    if fore is not None: ip(m, (0, k - .1, z), fore, .016)
    if back is not None: ip(m, (0, k - .1, z), back, .016)
    if basket: y = y1 + .5; lathe(m, 0, z, [(.33, y + .34), (.30, y + .30), (.21, y)], 9, 'sepet', lambda i, j, e: ((i % 3 + e) / 3, (0, .1, 1)[j])); disc(m, (0, y + .2, z), (0, 1, 0), .28, 'koyu', 9)
    flandra(m, 0, k - .03, z - .05, pen, .3)
def dumen(m, h, t=-.80, side=1, name='direk', L=1.0):   # the steering oar on the quarter, its tiller inboard; gives back where the helmsman holds it
    a = np.array((side * (h.w(t) + .1), h.s(t) + .42, h.z(t) + .12)); b = np.array((side * (h.w(t) + .2), -.1, h.z(t) - .5)); pole(m, a, b, .05, name, 5, caps='a', cap='kesit'); d = (b - a) / np.linalg.norm(b - a); q = lambda y, w: tuple(b + d * y + np.array((0, .05, .2)) * w); m.quad([q(-.25, .5), q(.35, 1), q(.35, -1), q(-.25, -.5)], name); pole(m, a - d * .04, a + np.array((-side * .42, .04, .02)), .028, name, 4, caps='b'); e = (h.w(t) + .05, h.s(t) + .06, h.z(t) - .02); lathe_ring = pole(m, (side * (e[0] - .04), e[1], e[2]), (side * (e[0] + .1), e[1], e[2]), .075, 'halat', 6, caps='ab'); return a + np.array((-side * .4, .04, .02))
def railing(m, h, t0, t1, H, n, name='direk'):   # a light rail on posts along both sides
    T = np.linspace(t0, t1, n)
    for s in (1, -1):
        Q = [np.array((s * (h.w(t) - .02), h.s(t) + .04, h.z(t))) for t in T]; [pole(m, q, q + (0, H, 0), .028, name, 4) for q in Q]; [pole(m, a + (0, H, 0), b + (0, H, 0), .034, name, 4, along='u') for a, b in zip(Q, Q[1:])]
    return [(h.w(t0), h.s(t0) + H, h.z(t0))]
def tilt(m, h, x, y, z0, z1, rise, name='mavi', n=3, bows=1, post=None):   # a cloth stretched over bent bows
    X = lambda z: min(x, h.w(min(h.T, key=lambda t: abs(h.z(t) - z))) - .09); A = lambda u, z: (X(z) * np.cos(np.pi * u), y + rise * np.sin(np.pi * u) ** .8); nu = 8; old = m.w; m.w = lambda p: .018
    for j in range(n):
        for i in range(nu): u0, u1 = z0 + (z1 - z0) * j / n, z0 + (z1 - z0) * (j + 1) / n; m.quad([(*A((i + 1) / nu, u0), u0), (*A(i / nu, u0), u0), (*A(i / nu, u1), u1), (*A((i + 1) / nu, u1), u1)], name, [((i + 1) / nu, j / n), (i / nu, j / n), (i / nu, (j + 1) / n), ((i + 1) / nu, (j + 1) / n)])
    m.w = old
    for z in np.linspace(z0 + .04, z1 - .04, n + 1 if bows else 2):
        P = [np.array((A(i / nu, z)[0] * .955, A(i / nu, z)[1] - .055, z)) for i in range(nu + 1)]; tube(m, P, [(.022, .022)] * (nu + 1), 'kalas', 5)
        if post is not None: [pole(m, (s * X(z) * .985, post, z), (s * X(z) * .985, y, z), .035, 'kalas', 4) for s in (1, -1)]

def shade(m, others=(), dirs=56, cell=.07):   # how much of the sky every corner sees: soft shade under decks, benches and rails (cloth does not count)
    P = np.array(m.P, np.float32); T = P.reshape(-1, 3, 3); w = np.array(m.S, np.float32).reshape(-1, 3).max(1); n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); area = np.linalg.norm(n, axis=1) / 2; n = n / (2 * area[:, None] + 1e-9); O = [T[w == 0]] + [np.array(o.P, np.float32).reshape(-1, 3, 3) for o in others]; g = np.random.default_rng(1); S = []
    for q in O:
        a = np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1) / 2; c = np.maximum(3, (a / (cell * cell) * 3).astype(int)); q = np.repeat(q, c, 0); u, v = g.random((2, len(q), 1)); f = (u + v) > 1; u = np.where(f, 1 - u, u); v = np.where(f, 1 - v, v); S.append(q[:, 0] + (q[:, 1] - q[:, 0]) * u + (q[:, 2] - q[:, 0]) * v)
    S = np.concatenate(S); N_ = np.repeat(n, 3, 0); C0 = np.repeat(T.mean(1), 3, 0); V = P + (C0 - P) * .12; see = np.zeros(len(P)); tot = np.zeros(len(P))
    for i in range(dirs):
        y = (i + .5) / dirs * .97 + .03; a = i * 2.39996; r = np.sqrt(1 - y * y); d = np.array((r * np.cos(a), y, r * np.sin(a))); x = np.cross((0, 0, 1.), d); x /= np.linalg.norm(x); e = np.cross(d, x); B = np.stack([x, e, d], 1); s, v = S @ B, V @ B; lo = np.minimum(s[:, :2].min(0), v[:, :2].min(0)) - cell; ij = ((s[:, :2] - lo) / cell).astype(int); vi = ((v[:, :2] - lo) / cell).astype(int); sh = np.maximum(ij.max(0), vi.max(0)) + 2; M = np.full(sh[0] * sh[1], -99., np.float32); np.maximum.at(M, ij[:, 0] * sh[1] + ij[:, 1], s[:, 2].astype(np.float32))
        nd = np.abs(N_ @ d) * .8 + .2; free = M[vi[:, 0] * sh[1] + vi[:, 1]] < v[:, 2] + .13; see += free * nd; tot += nd
    c = see / tot; K = np.round(P / .02).astype(int); K = np.concatenate([K, np.round(N_ * 1.5).astype(int)], 1); _, I = np.unique(K, axis=0, return_inverse=True); I = I.reshape(-1); c = (np.bincount(I, c) / np.bincount(I))[I]      # (corners that meet share their shade)
    c = .60 + .40 * np.clip((c - .06) / .62, 0, 1) ** .75; low = np.clip((P[:, 1] + .05) / .3, 0, 1); c = c * (.72 + .28 * low); c[np.repeat(w, 3) > 0] = 1.; m.C = c      # (wet and dark at the water)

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
def balik(m, x, y, z, a, L):   # one caught fish
    d = np.array((np.cos(a), .12, np.sin(a))); c = np.array((x, y, z)); tube(m, [c - d * L * .8, c - d * L * .4, c + d * L * .2, c + d * L * .7, c + d * L], [(.012, .012), (.036, .024), (.045, .03), (.03, .022), (.006, .006)], 'balik', 6); u = np.array((-d[2], 0, d[0])) * .05; e = c - d * L * 1.15; m.tri([tuple(c - d * L * .75), tuple(e + u), tuple(e - u)], 'balik', [(.5, 0), (0, 1), (1, 1)])
def capa(m, x, y, z, s=1):   # an anchor of the time: a stone in a wooden fork, hung at the bow
    tube(m, [(x, y + .1, z), (x, y - .45, z)], [(.03, .03)] * 2, 'direk', 5, caps='ab'); lathe(m, x, z, [(0, y - .06), (.09, y - .1), (.11, y - .22), (.06, y - .34), (0, y - .36)], 7, 'tas', lambda i, j, e: ((i % 2 + e) / 2, j / 4)); [tube(m, [(x, y - .45, z), (x, y - .4, z + q * .16), (x, y - .3, z + q * .24)], [(.03, .03), (.026, .026), (.01, .01)], 'direk', 5) for q in (1, -1)]; ip(m, (x, y + .1, z), (x - s * .14, y + .34, z), .014)
def izgara(m, x0, x1, y, z0, z1, n=4):   # a hatch: a frame with crossed bars over the dark hold
    [beam(m, *b, 'kenar') for b in ((x0, x1, y, y + .09, z0, z0 + .06), (x0, x1, y, y + .09, z1 - .06, z1), (x0, x0 + .06, y, y + .09, z0, z1), (x1 - .06, x1, y, y + .09, z0, z1))]; m.quad([(x0, y + .03, z0), (x1, y + .03, z0), (x1, y + .03, z1), (x0, y + .03, z1)], 'koyu'); [beam(m, x0, x1, y + .04, y + .075, z - .02, z + .02, 'direk', skip='ulr') for z in np.linspace(z0, z1, n + 2)[1:-1]]; [beam(m, x - .02, x + .02, y + .045, y + .08, z0, z1, 'direk', skip='ufb') for x in np.linspace(x0, x1, n + 1)[1:-1]]
def horn(m, P, r, name='boynuz', n=5): [pole(m, a, b, r * (1 - i / (len(P) - 1)) + .006, name, n, r1=r * (1 - (i + 1) / (len(P) - 1)) + .006, along='u') for i, (a, b) in enumerate(zip(P, P[1:]))]

def ships():
    A = Atlas(SRC, size=(2048, 1024)); kit(A); A.items = [i for i in A.items if i[0] in ('kalas', 'tahta', 'kesit', 'keceham', 'sepet', 'altinr', 'demirr', 'koyu', 'odun', 'kabuk')]
    [strakes(A, n, c, 380, 190, q) for n, c, q in (('acik', (190, 146, 98), 21), ('orta', (172, 120, 78), 22), ('koyug', (146, 100, 68), 23), ('karag', (106, 76, 62), 24))]; wood(A, 'guverte', (178, 140, 100), 190, 230, 9, 25); wood(A, 'direk', (150, 108, 70), 260, 46, 1, 27); wood(A, 'kurek', (170, 130, 88), 120, 40, 1, 26)
    for n, c, w, h, a, q in (('mavi', TEAM, 110, 80, 10, 3), ('ten', (206, 150, 112), 24, 24, 6, 4), ('celik', (172, 180, 188), 40, 30, 26, 3), ('balik', (150, 168, 176), 40, 40, 14, 6), ('saman', (206, 170, 92), 70, 70, 40, 7), ('kenar', (98, 68, 46), 60, 24, 14, 5), ('tunc', (176, 122, 60), 40, 40, 16, 8), ('boynuz', (222, 194, 140), 70, 24, 18, 9), ('agizi', (130, 36, 32), 24, 24, 8, 2), ('dis', (238, 228, 204), 12, 12, 4, 2), ('tas', (142, 138, 130), 50, 50, 26, 3), ('kurk', (112, 82, 58), 50, 24, 60, 11), ('boz', (150, 140, 124), 40, 30, 16, 12), ('keceko', (110, 70, 48), 40, 30, 16, 13), ('pantol', (92, 78, 66), 30, 24, 10, 14), ('cizme', (74, 48, 34), 30, 24, 10, 15), ('goz', (26, 18, 14), 10, 10, 2, 1)): plain(A, n, c, w, h, a, q)
    x = np.arange(48)[None, :] + np.arange(16)[:, None] * 3; x = (np.array((150, 122, 86), float) * (1 + .22 * np.sin(x / 48 * 2 * np.pi * 4))[..., None]); A.items.append(('halat', Image.fromarray(x.clip(0, 255).astype('uint8')))); netting(A, 'ag', 200, 180, 12)
    kaftan(A, 'kaftan', TEAM, (222, 205, 168)); kaftan(A, 'kaftan2', (142, 96, 62), TEAM); kaftan(A, 'kaftan3', (196, 180, 148), TEAM); face(A); frieze(A, 'friz', TEAM, (226, 208, 166)); frieze(A, 'frizk', (134, 44, 34), (222, 174, 82))
    CR = (222, 205, 168); RU = (150, 78, 50); sailcloth(A, 'yelkenb', CR, ((.62, .86, TEAM),), 260, 220, 1, None, 1); sailcloth(A, 'yelkenk', TEAM, ((.0, .1, CR), (.3, .42, CR), (.62, .74, CR), (.92, 1.1, CR)), 320, 280, 2, None, 1); sailcloth(A, 'yelkeny', CR, ((.1, .15, RU), (.34, .66, TEAM), (.85, .9, RU)), 320, 280, 3, None, 1); sailcloth(A, 'yelkene', (146, 48, 36), ((.05, .1, (206, 156, 70)), (.9, .95, (206, 156, 70))), 380, 320, 4, serpent, 1)
    scales(A, 'pul', (158, 66, 42), (92, 34, 28)); scales(A, 'pulk', (196, 142, 72), (138, 88, 44), 60, 60, 5)
    def shield(name, a, b, size=120):   # a round shield seen from the front: coloured, an iron rim, rivets
        y, x = np.mgrid[0:size, 0:size] - size / 2 + .5; r = np.hypot(x, y) / (size * .47); t = np.arctan2(y, x); o = np.where((((t / np.pi * 2 + 4.5) % 2) < 1)[..., None], np.array(a, float), np.array(b, float)); o = o * (1.06 - .16 * r[..., None] ** 2); o[r > .82] = (120, 84, 52); o[(r > .86) & (np.abs((t / np.pi * 6 + 12) % 1 - .5) < .14)] = (214, 178, 104); A.items.append((name, Image.fromarray(o.clip(0, 255).astype('uint8'))))
    shield('kalkan2', TEAM, CR); shield('kalkana', (212, 164, 72), (186, 134, 54)); x = np.zeros((70, 60, 3)) + (112, 72, 46); x[:, ::15] = (74, 46, 30); x[8:14] = x[56:62] = (196, 150, 72); A.items.append(('kapi', Image.fromarray(x.astype('uint8')))); im = A.pack(); ev = {}
    o = np.asarray(im.convert('RGB'), float).copy(); r_, g_, b_ = o[..., 0], o[..., 1], o[..., 2]; mx, mn = o.max(-1), o.min(-1); sat = 1 - mn / np.maximum(mx, 1); hue = 240 + 60 * (r_ - g_) / np.maximum(mx - mn, 1)      # the player's colour runs up to the edge of its band (the game knows it by its strong blue)
    k = (b_ == mx) & (hue > 196) & (hue < 250) & (sat > .28) & (mx > 80); o[k] = np.array(TEAM) * (np.clip(mx[k] / TEAM[2], .74, 1.12))[:, None]; im = Image.fromarray(o.clip(0, 255).astype('uint8'))


    # the fishing boat: a pale little boat with one sail, a man at the net, another at the helm, baskets of fish
    m = ev[0] = Mesh(A); m.gear = ev[9] = Mesh(A); h = Hull(m, 3.6, .66, lambda t: .40 + (.34 if t < 0 else .46) * abs(t) ** 2.4, .3, 'acik', [(-1, 1, .13)], ((0, 'friz'),), (2.4, 2.2), (.75, .8), N=14, J=4); h.stem(1, .055, 'orta', [(.12, .03), (.26, .1)]); h.stem(-1, .055, 'orta', [(.12, .02)])
    sail(m, h, .35, .12, 1.05, 2.15, 1.5, 1.35, 'yelkenb', 2.6, .34, .05, 5, 5, .05, shroud=(.1, .5), rungs=0, fore=(0, h.s(1) + .1, h.z(1)), back=(0, h.s(-1) + .06, h.z(-1)), pen=.7); [beam(m, -h.half(t, .32) + .04, h.half(t, .32) - .04, .3, .36, h.z(t) - .1, h.z(t) + .1, 'orta') for t in (-.6, -.12, .55)]
    LINES['fishboat'] = h.line(); e = dumen(m, h, -.72); man(m, .1, .16, -1.12, .02, .86, 'kaftan2', 'boz', 1, (tuple(e), (.0, .5, -.9))); man(m, -.12, .13, -.42, -.25, .86, 'kaftan', 'keceham', 0, ((-.5, .62, -.35), (-.5, .60, -.62)))
    [(kupa(m, x, .13, z, .16, .24, 'sepet', 'koyu', 8), [balik(m, x, .33 + .012 * a, z, a, .15) for a in (.3, 1.4, 2.5, 3.9)]) for x, z in ((.26, -.42), (.24, .72), (-.18, .92))]; halat(m, -.2, .13, 1.1, .14); n = 6; T = [-.42 + .5 * i / n for i in range(n + 1)]; R = [(-.24, -.05), (-.04, .08), (.05, .06), (.1, -.13), (.13, -.36)]
    P = lambda i, j: (-h.w(T[i]) - R[j][0], h.s(T[i]) + R[j][1] - (.05 * np.sin(np.pi * i / n * 2.) ** 2 if j == 4 else 0), h.z(T[i]))      # the net over the side, cork floats along its edge
    for i in range(n):
        for j in range(4): q = [P(a, b) for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))]; m.quad(q, 'ag', [(i / n, j / 4), ((i + 1) / n, j / 4), ((i + 1) / n, (j + 1) / 4), (i / n, (j + 1) / 4)])
    for i in range(n + 1): x, y, z = P(i, 4); pole(m, (x - .03, y, z - .05), (x - .03, y, z + .05), .045, 'acik', 5, caps='ab')

    # the transport: broad and round, a high stern with the helm, a felt tent and a tilt of cloth for the men, a big plain sail
    m = ev[1] = Mesh(A); m.gear = ev[10] = Mesh(A); h = Hull(m, 6.0, 1.42, lambda t: .66 + (.62 if t < 0 else .56) * abs(t) ** 2.8, .42, 'orta', [(-1, -.62, .62), (-.62, .7, .28), (.7, 1, .58)], ((0, 'friz'), (1, 'kenar')), (3.4, 2.9), (.62, .66), (.86, .84), N=20, J=6); f = h.stem(1, .1, 'orta', [(.18, .05), (.4, .18), (.5, .34)]); h.stem(-1, .1, 'orta', [(.2, .04), (.42, .02)])
    sail(m, h, .25, .28, 1.75, 3.45, 2.7, 2.5, 'yelkenb', 4.0, .52, .1, fore=f, back=(0, h.s(-1) + .4, h.z(-1)), shroud=(.1, .9), pen=1.2); yurt(m, 0, .28, 1.32, .74); tilt(m, h, .86, .78, -1.62, -.42, .56, 'keceham', 4, post=.28)
    e = dumen(m, h, -.8); man(m, .62, .62, h.z(-.8) - .1, -.05, 1., 'kaftan', 'keceko', 0, (tuple(e), tuple(e + (-.2, .02, .0)))); man(m, -.35, .58, 2.35, .0, 1., 'kaftan3', 'keceko'); [beam(m, x - .24, x + .24, .28, .28 + q, z - .2, z + .2, n, skip='u') for x, z, q, n in ((-1.0, .3, .4, 'tahta'), (-.98, -.12, .3, 'saman'), (1.02, .22, .34, 'saman'))]; kupa(m, 1.0, .28, -.2, .17, .34, 'kalas'); kupa(m, .98, .28, .62, .16, .32, 'kalas'); cuval(m, -1.0, .28, .72, .18); cuval(m, .35, .62, -2.4, .17); h.shields(-.34, .4, 5, .2); railing(m, h, -.92, -.62, .34, 4)

    LINES['transport'] = h.line(); capa(m, h.w(.78) + .1, h.s(.78) - .02, h.z(.78)); capa(m, -h.w(.78) - .1, h.s(.78) - .02, h.z(.78), -1); halat(m, .1, .62, -2.62, .17); izgara(m, -.42, .42, .28, -.36, .1 - .02)

    # the galley: long and lean, two banks of oars, shields on the rail, a striped sail, a bronze ram, both ends curling up
    sheer = lambda t: .54 + (.92 if t < 0 else .62) * abs(t) ** 3.2; m = ev[2] = Mesh(A); m.gear = ev[11] = Mesh(A); h = Hull(m, 6.8, .86, sheer, .4, 'orta', [(-1, -.66, .5), (-.66, .74, .2), (.74, 1, .5)], ((0, 'friz'), (1, 'kenar')), (2.5, 2.1), (.74, .8), (.80, .86), N=22, J=6)
    curl = [(.22, .08), (.5, .1), (.78, .04), (.98, -.12), (1.02, -.3), (.9, -.42), (.76, -.36)]; f = h.stem(1, .1, 'orta', curl); b = h.stem(-1, .1, 'orta', [(y * 1.12, z * 1.1) for y, z in curl]); [ball(m, 0, p[1], p[2], .085, 'altinr', 7, 4) for p in (f, b)]
    sail(m, h, .35, .2, 1.6, 3.45, 2.7, 2.5, 'yelkenk', 4.0, .55, .09, fore=(0, h.s(1) + .4, h.z(1)), back=(0, h.s(-1) + .4, h.z(-1)), pen=1.4); horn(m, [(0, .08, 2.9), (0, .05, 3.45), (0, .03, 4.0)], .17, 'tunc', 6); pole(m, (0, .07, 3.12), (0, .06, 3.24), .175, 'altinr', 6)
    h.shields(*mid(-.5, .52, 8), .2); thwarts(m, h, -.5, .52, 8); e = dumen(m, h, -.76); man(m, .28, .5, h.z(-.76) - .06, -.04, 1., 'kaftan', 'keceko', 0, (tuple(e), tuple(e + (-.18, .03, 0)))); tilt(m, h, .56, 1.42, -3.05, -2.3, .42, 'mavi', 2, post=.6); man(m, .0, .5, 2.72, .0, 1., 'kaftan2', 'boz'); LINES['galley'] = h.line(); K1 = ev[5] = Mesh(A); crewed_oars(K1, h, -.5, .52, 8, 1.7)

    # the galleon: a tall hull whose stern rises in a castle of the same strakes, two masts, a thrower on the deck
    rise = lambda t, a, b: np.clip((a - t) / (a - b), 0, 1) ** 2 * (3 - 2 * np.clip((a - t) / (a - b), 0, 1)); sheer = lambda t: 1.02 + .50 * max(0, t) ** 2.6 + .84 * rise(t, -.33, -.52) + .34 * max(0, -t - .5) ** 1.4 + .30 * rise(-t, -.62, -.84)
    m = ev[3] = Mesh(A); m.gear = ev[12] = Mesh(A); h = Hull(m, 8.0, 1.24, sheer, .5, 'koyug', [(-1, -.5, 1.52), (-.5, .75, .62), (.75, 1, 1.06)], ((0, 'friz'), (3, 'kenar')), (4.2, 2.3), (.55, .74), (.88, .82), N=26, J=8); f = h.stem(1, .13, 'koyug', [(.2, .06), (.42, .2), (.55, .42)]); ball(m, 0, f[1], f[2], .12, 'altinr', 7, 4); h.stem(-1, .13, 'koyug', [(.16, .02)])
    pole(m, (0, h.s(1) - .02, h.z(.9)), (0, h.s(1) + .75, h.z(1) + 1.05), .07, 'kalas', 6, r1=.045, caps='b', cap='kesit'); jib = (0, h.s(1) + .74, h.z(1) + 1.0)
    sail(m, h, 1.75, .62, 2.05, 4.1, 2.9, 2.7, 'yelkeny', 4.75, .55, .1, fore=jib, shroud=(.1, .9), pen=1.2); sail(m, h, -.95, .62, 2.35, 4.75, 3.3, 3.0, 'yelkeny', 5.5, .6, .115, back=(0, h.s(-1) + .1, h.z(-1)), fore=(0, 2.6, 1.6), basket=1, pen=1.6)
    h.shields(-.36, .60, 8, .23); railing(m, h, -.98, -.56, .34, 6); railing(m, h, .78, .95, .3, 3); tilt(m, h, .92, 2.62, -3.72, -2.72, .5, 'mavi', 3, post=1.7); e = dumen(m, h, -.86, 1); man(m, .5, 1.52, h.z(-.86) + .1, -.04, 1., 'kaftan', 'keceko', 0, (tuple(e), tuple(e + (-.2, .0, 0)))); man(m, -.45, 1.52, -2.4, .0, 1., 'kaftan3', 'keceko'); man(m, .3, 1.06, 3.2, .0, 1., 'kaftan', 'keceham'); man(m, -.62, .62, 1.1, .3, 1., 'kaftan2', 'boz'); man(m, .66, .62, -.1, .55, 1., 'kaftan', 'keceham')
    zf = h.z(min(h.T, key=lambda q: abs(q + .5))); beam(m, -.2, .2, .62, 1.36, zf + .0, zf + .07, 'kapi', skip='bu'); [beam(m, s * .62 - .13, s * .62 + .13, .92, 1.2, zf, zf + .06, 'koyu', skip='bu') for s in (1, -1)]; zs = h.z(-1) - .02      # the door, two shutters; a lantern at the stern
    pole(m, (0, h.s(-1) + .1, zs), (0, h.s(-1) + .55, zs - .12), .03, 'tunc', 4); lathe(m, 0, zs - .12, [(0, h.s(-1) + 1.0), (.12, h.s(-1) + .86), (.1, h.s(-1) + .82), (.1, h.s(-1) + .6), (.04, h.s(-1) + .52)], 6, 'altinr', lambda i, j, q: ((i % 2 + q) / 2, j / 4))
    z = .45; [(pole(m, (s * .34, .62, z + .62), (s * .34, 1.6, z), .055, 'kalas', 4), pole(m, (s * .34, .62, z - .5), (s * .34, 1.6, z), .055, 'kalas', 4), beam(m, s * .34 - .06, s * .34 + .06, .62, .74, z - .75, z + .8, 'kalas', skip='u')) for s in (1, -1)]; pole(m, (-.42, 1.58, z), (.42, 1.58, z), .06, 'kalas', 5, caps='ab', cap='kesit', along='u'); pole(m, (0, 1.95, z + .5), (0, .95, z - .85), .05, 'kalas', 4, caps='ab'); beam(m, -.2, .2, 1.72, 2.12, z + .42, z + .74, 'tas'); lathe(m, 0, z - .9, [(0, 1.14), (.15, 1.04), (.17, .92), (.0, .82)], 7, 'tas', lambda i, j, e: ((i % 2 + e) / 2, j / 3))
    [lathe(m, x, z_, [(0, .62 + 2 * r), (r * .8, .62 + 1.6 * r), (r, .62 + r), (r * .7, .62)], 6, 'tas', lambda i, j, e: ((i % 2 + e) / 2, j / 3)) for x, z_, r in ((.72, .5, .13), (.76, .8, .13), (.62, .68, .12), (-.74, .1, .13))]; halat(m, -.7, .62, 2.2, .18); kupa(m, .72, .62, 1.75, .17, .34, 'kalas')

    LINES['galleon'] = h.line(); capa(m, h.w(.8) + .1, h.s(.8) - .04, h.z(.8)); capa(m, -h.w(.8) - .1, h.s(.8) - .04, h.z(.8), -1); izgara(m, -.4, .4, .62, 2.05, 2.75); [tube(m, [(-1.0 + .05 * q, .64, -.9 + .09 * q), (-1.12, 1.62, -.86 + .09 * q)], [(.014, .014)] * 2, 'direk', 4) for q in range(5)]; [pole(m, (-1.12, 1.62, -.86 + .09 * q), (-1.137, 1.76, -.854 + .09 * q), .026, 'celik', 4, r1=.003) for q in range(5)]

    # the dragon ship: black hull, red sails with the golden dragon, oars, a carved dragon rising out of the bow
    sheer = lambda t: .82 + (.86 if t < 0 else .74) * abs(t) ** 3.; m = ev[4] = Mesh(A); m.gear = ev[13] = Mesh(A); h = Hull(m, 8.2, 1.08, sheer, .48, 'karag', [(-1, -.66, .92), (-.66, .74, .42), (.74, 1, .86)], ((0, 'frizk'), (1, 'mavi')), (2.7, 2.4), (.72, .76), (.82, .86), N=24, J=7); h.stem(1, .12, 'karag'); h.stem(-1, .12, 'karag')
    sail(m, h, 1.35, .42, 1.95, 3.95, 2.7, 2.5, 'yelkene', 4.55, .55, .1, fore=(0, 2.9, 3.6), pen=1.4); sail(m, h, -1.25, .42, 2.1, 4.5, 3.1, 2.9, 'yelkene', 5.15, .6, .11, back=(0, 2.4, -4.0), fore=(0, 2.4, 1.2), pen=1.6)
    h.shields(*mid(-.52, .52, 8), .24, 'kalkana'); thwarts(m, h, -.52, .52, 8); e = dumen(m, h, -.78); man(m, .4, .92, h.z(-.78) - .04, -.04, 1.04, 'kaftan', 'keceko', 0, (tuple(e), tuple(e + (-.2, .02, 0)))); man(m, -.3, .92, -2.95, .1, 1.04, 'kaftan2', 'celik'); man(m, 0, .86, 3.0, .0, 1.04, 'kaftan', 'keceko'); K2 = ev[6] = Mesh(A); crewed_oars(K2, h, -.52, .52, 8, 1.9)
    LINES['ironclad'] = h.line(); capa(m, h.w(.74) + .1, h.s(.74), h.z(.74)); capa(m, -h.w(.74) - .1, h.s(.74), h.z(.74), -1)
    Z = lambda L: [(0, y, z) for y, z, *_ in L]; Rr = lambda L: [(a, b) for _, _, a, b in L]; T3 = lambda L, name, n=10, **k: tube(m, Z(L), Rr(L), name, n, **k)
    T3([(-.1, 3.36, .16, .2), (.45, 3.66, .2, .27), (1.0, 3.92, .23, .28), (1.5, 3.99, .22, .25), (1.95, 3.9, .2, .23), (2.3, 3.78, .19, .22), (2.58, 3.78, .2, .23), (2.76, 3.92, .22, .22)], 'pul', 12, rep=.9)      # the neck in one sweep, a paler throat of broad plates
    T3([(.5, 3.86, .13, .1), (1.0, 4.12, .16, .1), (1.5, 4.17, .155, .1), (1.95, 4.06, .145, .1), (2.28, 3.93, .13, .1), (2.45, 3.95, .1, .08)], 'pulk', 8, rep=.6)
    T3([(2.72, 3.7, .14, .13), (2.79, 3.9, .25, .22), (2.81, 4.12, .285, .23), (2.77, 4.34, .24, .18), (2.71, 4.55, .185, .13), (2.69, 4.76, .165, .115), (2.70, 4.92, .17, .12), (2.67, 5.04, .13, .095), (2.64, 5.1, .05, .04)], 'pul', 12, rep=.7)      # the skull, the long snout with its swollen nose
    T3([(2.55, 3.92, .18, .1), (2.42, 4.14, .17, .085), (2.33, 4.4, .145, .065), (2.29, 4.65, .12, .055), (2.31, 4.84, .1, .05), (2.35, 4.92, .04, .03)], 'pul', 10, rep=.6); T3([(2.5, 4.05, .13, .04), (2.42, 4.35, .1, .03), (2.41, 4.6, .075, .022), (2.47, 4.82, .05, .016), (2.44, 5.0, .008, .008)], 'agizi', 8)
    for s in (1, -1):
        tube(m, [(s * .13, 2.96, 4.0), (s * .2, 3.16, 3.8), (s * .29, 3.28, 3.52), (s * .36, 3.44, 3.28), (s * .37, 3.66, 3.16)], [(.07, .07), (.062, .062), (.05, .05), (.032, .032), (.006, .006)], 'boynuz', 8, .5); tube(m, [(s * .25, 2.76, 3.94), (s * .42, 2.8, 3.78), (s * .53, 2.92, 3.6)], [(.045, .045), (.032, .032), (.005, .005)], 'boynuz', 6)
        ball(m, s * .225, 2.89, 4.24, .062, 'altinr', 8, 5); ball(m, s * .262, 2.895, 4.268, .028, 'goz', 6, 4); tube(m, [(s * .13, 3.0, 4.06), (s * .25, 3.0, 4.18), (s * .27, 2.93, 4.36), (s * .2, 2.84, 4.5)], [(.035, .035), (.05, .042), (.04, .034), (.012, .012)], 'pul', 6); ball(m, s * .1, 2.79, 4.95, .05, 'pul', 7, 4); ball(m, s * .115, 2.79, 4.985, .022, 'goz', 5, 3)
        [pole(m, (s * a, y0, z), (s * a * .97, y1, z + .02), r_, 'dis', 5, r1=.003) for a, y0, y1, z, r_ in ((.15, 2.64, 2.42, 4.92, .03), (.15, 2.62, 2.5, 4.72, .022), (.165, 2.63, 2.5, 4.55, .022), (.18, 2.64, 2.53, 4.4, .02), (.085, 2.34, 2.52, 4.84, .024), (.105, 2.33, 2.44, 4.66, .018), (.125, 2.36, 2.46, 4.5, .018))]
        tube(m, [(s * .13, 2.72, 5.02), (s * .3, 2.6, 5.14), (s * .42, 2.36, 5.1), (s * .5, 2.2, 4.95)], [(.02, .02), (.016, .016), (.011, .011), (.003, .003)], 'altinr', 5)
        [tube(m, [(s * .19, y, z), (s * (.19 + .7 * L), y + .3 * L, z - .6 * L), (s * (.19 + .8 * L), y + .75 * L, z - L)], [(.05, .02), (.035, .014), (.004, .003)], 'altinr', 5) for y, z, L in ((2.62, 3.86, .3), (2.42, 3.82, .24))]      # the fins behind its jaws
    for y, z, L in ((.75, 3.55, .16), (1.05, 3.65, .22), (1.35, 3.72, .26), (1.65, 3.7, .28), (1.95, 3.66, .28), (2.25, 3.58, .28), (2.53, 3.56, .27), (2.78, 3.68, .25)): tube(m, [(0, y - .06, z + .1), (0, y + .06, z - L * .5), (0, y + L * .75, z - L)], [(.03, .09), (.02, .06), (.003, .004)], 'altinr', 5)      # flames down its back
    T3([(.9, -3.82, .14, .19), (1.35, -4.06, .19, .22), (1.85, -4.24, .175, .2), (2.35, -4.26, .145, .165), (2.78, -4.08, .11, .125), (3.04, -3.78, .075, .085), (3.06, -3.46, .045, .05), (2.94, -3.26, .02, .02)], 'pul', 10, rep=.8); [tube(m, [(0, 2.98, -3.34), (0, 3.02 + q * .16, -3.1), (0, 3.0 + q * .34, -2.78)], [(.025, .06), (.02, .05), (.003, .004)], 'altinr', 5) for q in (-1, 0, 1)]; [tube(m, [(0, y, z), (0, y + .1, z - .12), (0, y + .28, z - .18)], [(.03, .07), (.02, .05), (.003, .004)], 'altinr', 5) for y, z in ((1.5, -4.28), (1.95, -4.42), (2.4, -4.4), (2.8, -4.2))]
    # the firebird ship (owner 2026-12-25: a dear ship with a long, guided reach against buildings): broad, dark, low amidships for its ramp;
    # on the ramp six birds of reed and pitched cloth with fire tubes under their wings, a brazier, the powder chests aft under a tilt
    sheer = lambda t: .78 + .50 * max(0, t) ** 2.6 + .80 * rise(t, -.40, -.60) + .30 * max(0, -t - .5) ** 1.4; m = ev[14] = Mesh(A); m.gear = ev[15] = Mesh(A); h = Hull(m, 8.6, 1.36, sheer, .5, 'karag', [(-1, -.56, 1.3), (-.56, .80, .46), (.80, 1, .9)], ((0, 'frizk'), (2, 'mavi')), (3.6, 2.4), (.6, .74), (.88, .82), N=24, J=7); f = h.stem(1, .13, 'karag', [(.2, .06), (.44, .16), (.62, .34)]); ball(m, 0, f[1], f[2], .13, 'altinr', 7, 4); h.stem(-1, .13, 'karag', [(.16, .02)])
    sail(m, h, -1.55, .46, 2.5, 4.5, 2.8, 2.6, 'yelkene', 5.1, .55, .11, back=(0, h.s(-1) + .1, h.z(-1)), fore=(0, 2.0, 3.3), pen=1.5); h.shields(-.42, .56, 7, .24, 'kalkana'); railing(m, h, -.98, -.62, .32, 5); tilt(m, h, .95, 2.2, -3.9, -2.9, .46, 'mavi', 3, post=1.45); e = dumen(m, h, -.86, 1); man(m, .5, 1.3, h.z(-.86) + .1, -.04, 1., 'kaftan', 'keceko', 0, (tuple(e), tuple(e + (-.2, 0, 0))))
    a0, a1 = np.array((0, .98, -.35)), np.array((0, 2.3, 2.75)); d = (a1 - a0) / np.linalg.norm(a1 - a0); up = np.array((0, d[2], -d[1]))
    for x in (-.86, -.29, .29, .86): pole(m, tuple(a0 + (x, 0, 0)), tuple(a1 + (x, 0, 0)), .06, 'kalas', 5, caps='ab', cap='kesit', along='u')
    for t in (.03, .36, .69, .97): c = a0 + (a1 - a0) * t - up * .07; pole(m, tuple(c + (-1.0, 0, 0)), tuple(c + (1.0, 0, 0)), .055, 'direk', 5, caps='ab', cap='kesit', along='u'); [pole(m, tuple(c + (s * .86, 0, 0)), (s * .8, .46, c[2] + .12), .055, 'direk', 4) for s in (1, -1)]
    [pole(m, (s * .86, .5, .1), tuple(a0 + (a1 - a0) * .66 + (s * .86, -.08, 0)), .04, 'kalas', 4) for s in (1, -1)]
    def kus(q, c, d, up, k=1.):   # a firebird: body, head and beak, spread wings, tail streamers, two fire tubes
        s_ = np.array((1., 0, 0)); g = lambda x, y, z: tuple(c + (s_ * x + up * y + d * z) * k)
        tube(q, [g(0, 0, -.42), g(0, .02, -.2), g(0, .03, .08), g(0, .04, .3), g(0, .09, .44), g(0, .07, .56), g(0, .03, .68)], [(.03, .03), (.085, .08), (.115, .105), (.085, .08), (.075, .075), (.045, .04), (.004, .004)], 'agizi', 8); ball(q, *g(.055, .13, .47), .02 * k, 'altinr', 4, 3); ball(q, *g(-.055, .13, .47), .02 * k, 'altinr', 4, 3)
        for s in (1, -1):
            for z0, L, w in ((.2, .52, .16), (.06, .46, .15), (-.08, .36, .13)): tube(q, [g(s * .06, .04, z0), g(s * (.06 + L * .55), .14, z0 - .1), g(s * (.06 + L), .1, z0 - .3)], [(.02 * k, w * .6 * k), (.016 * k, w * .5 * k), (.004, .01)], 'altinr' if z0 > .1 else 'pulk', 5)
            pole(q, g(s * .13, -.05, -.3), g(s * .13, -.05, .16), .045 * k, 'saman', 6, caps='ab', cap='koyu', along='u')
        [tube(q, [g(0, .02, -.36), g(x * .5, .06, -.62), g(x, .02, -.9)], [(.03, .02), (.035, .012), (.004, .004)], 'altinr', 4) for x in (-.14, 0, .14)]
    for x in (-.575, 0, .575):
        for t in (.27, .74): kus(m, a0 + (a1 - a0) * t + (x, 0, 0) + up * .17, d, up, .92)
    lathe(m, .0, -1.0, [(.0, .5), (.12, .5), (.05, .62), (.05, .84), (.2, .96), (.24, 1.1), (.17, 1.08), (.0, 1.02)], 8, 'tunc', lambda i, j, q: ((i % 2 + q) / 2, j / 7)); [tube(m, [(x, 1.02, -1.0 + z), (x * 1.3, 1.22, -1.0 + z), (x * .3, 1.4 + y, -1.0)], [(.07, .07), (.05, .05), (.004, .004)], 'altinr', 5) for x, z, y in ((.06, .04, .06), (-.07, .02, 0), (0, -.07, .1))]      # the brazier
    man(m, -.62, .46, -.75, .25, 1., 'kaftan2', 'boz'); man(m, .66, .46, -.82, -.3, 1., 'kaftan', 'keceham'); man(m, .0, .9, 3.45, 0, 1., 'kaftan3', 'keceko'); [beam(m, x - .2, x + .2, .46, .78, z - .17, z + .17, 'tahta', skip='u') for x, z in ((-.95, -.2), (.98, .1), (-.98, .35))]; LINES['alevkusu'] = h.line(); capa(m, h.w(.78) + .1, h.s(.78), h.z(.78)); capa(m, -h.w(.78) - .1, h.s(.78), h.z(.78), -1)
    q = ev[16] = Mesh(A); kus(q, np.array((0., 0, 0)), np.array((0., 0, 1)), np.array((0., 1, 0)), 1.25)      # one of them in the air
    # a soldier aboard (he stands with spear and round shield) and the cast net: a ring of cork floats with the net sagging inside, two lines to the boat
    q = ev[7] = Mesh(A); man(q, 0, 0, 0, 0, 1.0, 'kaftan', 'celik', 0, ((.24, .62, .12), (-.2, .6, .14))); pole(q, (.24, .02, .12), (.24, 1.5, .1), .02, 'kalas', 4); pole(q, (.24, 1.5, .1), (.24, 1.72, .1), .045, 'celik', 4, r1=.004); disc(q, (-.26, .55, .19), (-.3, .05, 1), .2, 'kalkan2', 9); pole(q, (-.25, .55, .15), (-.26, .55, .19), .2, 'kenar', 9)
    q = ev[8] = Mesh(A); R = lambda i, k=1.: (k * .72 * np.cos(i / 14 * 2 * np.pi), .03 - .1 * (1 - k), k * .95 * np.sin(i / 14 * 2 * np.pi)); [ball(q, *R(i), .07, 'acik', 5, 3) for i in range(14)]
    for i in range(14): ip(q, R(i), R(i + 1), .02); q.quad([R(i + 1), R(i), R(i, .45), R(i + 1, .45)], 'ag', [(1, 0), (0, 0), (0, 1), (1, 1)]); q.tri([R(i + 1, .45), R(i, .45), (0, -.06, 0)], 'ag', [(1, 0), (0, 0), (.5, 1)])
    [ip(q, R(k), (1.12, .42, z), .014) for k, z in ((1.6, .35), (12.4, -.35))]
    [shade(ev[i]) for i in (7, 8, 9, 10, 11, 12, 13, 14, 15)]; print('WATERLINE', LINES); shade(ev[2], [K1]); shade(ev[4], [K2]); shade(K1, [ev[2]]); shade(K2, [ev[4]]); [shade(ev[i]) for i in (0, 1, 3)]
    return im, {'ev7_%d' % i: q for i, q in ev.items()}
if __name__ == '__main__': os.makedirs(OUT, exist_ok=True); im, M = ships(); save(OUT, 'gemi', im, M, 1, 0); [print(n, 'tris', len(q.P) // 3) for n, q in M.items()]
