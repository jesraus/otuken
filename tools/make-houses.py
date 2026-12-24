# Ötüken - the buildings laid by hand (clean edges, few triangles) and dressed in pieces cut out of their drawings.
#   python tools/make-houses.py <root dir of the drawings> <out dir> [id ...]            (numpy + Pillow)
# Writes <out>/<id>.glb: one mesh, one 1024 picture. Units are tiles, the ground is y = 0, the front looks to +z.
import sys, os
from PIL import ImageDraw
from cutlib import *
SRC, OUT = sys.argv[1:3]; ONLY = sys.argv[3:]
SUR = 'sur/tas/'; D = 'yapi5/cizim/'

# ---------- more shapes ----------
def panel(o, TL, TR, BR, BL, name, tw, th, ox=.5, oy=0., mirror=True):   # a four-cornered face paved with a piece of tw x th tiles (laid from the bottom; ox: where along the width a joint falls)
    TL, TR, BR, BL = [np.array(p, float) for p in (TL, TR, BR, BL)]; W = (np.linalg.norm(TR - TL) + np.linalg.norm(BR - BL)) / 2; H = (np.linalg.norm(TL - BL) + np.linalg.norm(TR - BR)) / 2
    def cuts(L, t, o0): k0 = int(np.floor(-o0 / t)); c = [0.] + [o0 + k * t for k in range(k0, int(L / t) + 3) if 1e-3 < o0 + k * t < L - 1e-3] + [L]; return c
    X, Y = cuts(W, tw, ox * W), cuts(H, th, oy); P = lambda x, y: tuple((BL + (BR - BL) * x / W) * (1 - y / H) + (TL + (TR - TL) * x / W) * (y / H))
    for a, b in zip(X, X[1:]):
        k = int(np.floor(((a + b) / 2 - ox * W) / tw)); f = lambda x: min(1, max(0, (x - ox * W) / tw - k)); u = (lambda x: 1 - f(x)) if mirror and k % 2 else f
        for c, d in zip(Y, Y[1:]):
            j = int(np.floor(((c + d) / 2 - oy) / th)); v = lambda y: 1 - min(1, max(0, (y - oy) / th - j))
            o.quad([P(a, d), P(b, d), P(b, c), P(a, c)], name, [(u(a), v(d)), (u(b), v(d)), (u(b), v(c)), (u(a), v(c))])
def card(o, x0, x1, y0, y1, z, name, d=.05, uv=(0, 0, 1, 1), sd='lrt'):   # a whole piece on a face, standing out by d
    a, b, c, e = uv; F = Face(o, name, lin(x0, x1, a, c), lin(y1, y0, b, e)); F.block(x0, x1, y0, y1, z, z - d, sd)
def ball(o, x, y, z, r, name, n=6, k=3):
    p = lambda i, j: (x + r * np.sin(np.pi * j / k) * np.sin(2 * np.pi * i / n), y + r * np.cos(np.pi * j / k), z + r * np.sin(np.pi * j / k) * np.cos(2 * np.pi * i / n))
    for i in range(n):
        for j in range(k): o.quad([p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)], name, [(.25, j / k), (.75, j / k), (.75, (j + 1) / k), (.25, (j + 1) / k)])
def spot(box):   # places of the drawing -> places in the piece cut from that box
    x0, y0, x1, y1 = box; return lambda x, y: np.array([(x - x0) / (x1 - x0), (y - y0) / (y1 - y0)])
def box(o, w, y0, y1, name, tw, th, w1=None, **k):   # four paved sides, w wide at the foot, w1 at the top
    w1 = w if w1 is None else w1; four(o, lambda f: panel(f, (-w1, y1, w1), (w1, y1, w1), (w, y0, w), (-w, y0, w), name, tw, th, **k))
def hip(o, w0, w1, y0, y1, name, pts, lip=.1):   # a cut-off four-sided roof; pts: foot middle, foot corner, top corner, top middle of the drawn half
    M0, C0, C1, M1 = pts
    def f(q):
        for s in (1, -1):
            a = [(0, y1, w1), (s * w1, y1, w1), (s * w0, y0, w0), (0, y0, w0)]; t = [M1, C1, C0, M0]; q.quad(a if s > 0 else [a[1], a[0], a[3], a[2]], name, t if s > 0 else [t[1], t[0], t[3], t[2]])
            a = [(0, y0, w0), (s * w0, y0, w0), (s * w0, y0 - lip, w0), (0, y0 - lip, w0)]; t = [M0 - [0, .12], C0 - [0, .12], C0, M0]; q.quad(a if s > 0 else [a[1], a[0], a[3], a[2]], name, t if s > 0 else [t[1], t[0], t[3], t[2]])
        q.quad([(-w0, y0 - lip, w0), (w0, y0 - lip, w0), (0, y0 - lip, 0), (0, y0 - lip, 0)], 'koyu')
    four(o, f)

def pole(o, a, b, r, name, n=6, caps='', cap=None, along='v', turn0=.5, r1=None, rep=1):   # a round beam from a to b; along: which way of the piece its grain runs; caps: a b ends closed with the piece `cap`
    a, b = np.array(a, float), np.array(b, float); d = (b - a) / np.linalg.norm(b - a); h = np.array([0, 1, 0]) if abs(d[1]) < .9 else np.array([0, 0, 1]); x = np.cross(h, d); x /= np.linalg.norm(x); y = np.cross(d, x); r1 = r if r1 is None else r1
    ring = lambda c, q: [c + q * (x * np.cos(2 * np.pi * (i + turn0) / n) + y * np.sin(2 * np.pi * (i + turn0) / n)) for i in range(n + 1)]
    t = [.5 - .5 * np.sin(2 * np.pi * (i + turn0) / n) for i in range(n + 1)] if along == 'u' else [abs((i * 2 / n) % 2 - 1) for i in range(n + 1)]
    for k in range(rep):
        A, B = ring(a + (b - a) * k / rep, r + (r1 - r) * k / rep), ring(a + (b - a) * (k + 1) / rep, r + (r1 - r) * (k + 1) / rep); u0, u1 = (0, 1) if k % 2 == 0 else (1, 0)
        for i in range(n): o.quad([tuple(B[i]), tuple(B[i + 1]), tuple(A[i + 1]), tuple(A[i])], name, [(u1, t[i]), (u1, t[i + 1]), (u0, t[i + 1]), (u0, t[i])] if along == 'u' else [(t[i], 0), (t[i + 1], 0), (t[i + 1], 1), (t[i], 1)])
    for k, c, q, s in (('a', a, r, -1), ('b', b, r1, 1)):
        if k in caps: disc(o, c, d * s, q, cap or name, n, turn0 if s > 0 else -turn0, x, y * s)
def disc(o, c, d, r, name, n, turn0=0., x=None, y=None, uv=.47):   # a flat round plate facing d
    c, d = np.array(c, float), np.array(d, float)
    if x is None: d = d / np.linalg.norm(d); h = np.array([0, 1, 0]) if abs(d[1]) < .9 else np.array([0, 0, -1]); x = np.cross(h, d); x /= np.linalg.norm(x); y = np.cross(d, x)
    g = [2 * np.pi * (i + turn0) / n for i in range(n)]; P = [tuple(c + r * (x * np.cos(q) + y * np.sin(q))) for q in g]; T = [(.5 + uv * np.cos(q), .5 - uv * np.sin(q)) for q in g]
    for i in range(1, n - 1): o.tri([P[0], P[i + 1], P[i]][::-1] if 0 else [P[0], P[i], P[i + 1]][::1] if 0 else (P[0], P[i + 1], P[i]), name, (T[0], T[i + 1], T[i]))
def lathe(o, x, z, prof, n, name, uv, turn0=.5):   # a turned body: prof [(radius, height)] from the top down; uv(i, j): the spot of side line i (0..n), ring j
    p = lambda i, j: (x + prof[j][0] * np.sin(2 * np.pi * (i + turn0) / n), prof[j][1], z + prof[j][0] * np.cos(2 * np.pi * (i + turn0) / n))
    for i in range(n):
        for j in range(len(prof) - 1): o.quad([p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)], name, [uv(i, j, 0), uv(i, j, 1), uv(i, j + 1, 1), uv(i, j + 1, 0)])
def beam(o, x0, x1, y0, y1, z0, z1, name, uv=(0, 0, 1, 1), skip=''):   # a plain block, the whole piece on every side
    a, b, c, d = uv; t = [(a, b), (c, b), (c, d), (a, d)]; V = lambda x, y, z: ((x0, x1)[x], (y0, y1)[y], (z0, z1)[z])
    for k, q in dict(f=((0, 1, 1), (1, 1, 1), (1, 0, 1), (0, 0, 1)), b=((1, 1, 0), (0, 1, 0), (0, 0, 0), (1, 0, 0)), l=((0, 1, 0), (0, 1, 1), (0, 0, 1), (0, 0, 0)), r=((1, 1, 1), (1, 1, 0), (1, 0, 0), (1, 0, 1)), t=((0, 1, 0), (1, 1, 0), (1, 1, 1), (0, 1, 1)), u=((0, 0, 1), (1, 0, 1), (1, 0, 0), (0, 0, 0))).items():
        if k not in skip: o.quad([V(*c) for c in q], name, t)
def stake(o, x, z, r, h, name, a=0.):   # a square pointed stake standing on the ground
    c, s = np.cos(a) * r, np.sin(a) * r; P = [(x - c + s, z + s + c), (x + c + s, z - s + c), (x + c - s, z - s - c), (x - c - s, z + s - c)]
    for i in range(4): (x0, z0), (x1, z1) = P[i], P[(i + 1) % 4]; y = h - r * 2; o.quad([(x0, y, z0), (x1, y, z1), (x1, 0, z1), (x0, 0, z0)], name, [(0, .17), (1, .17), (1, 1), (0, 1)]); o.tri([(x, h, z), (x1, y, z1), (x0, y, z0)], name, [(.5, .02), (.95, .17), (.05, .17)])

def model(A, name, path, size, ramp=None):   # a small generated thing made light by make-props.py: its picture joins the atlas (ramp: dark, middle, light colour), its shape comes back as a function
    b = open(os.path.join(SRC, path + '.bin'), 'rb').read(); n = struct.unpack('<I', b[:4])[0]; h = json.loads(b[4:4 + n]); p = h['parts'][0]; o = 4 + n; v, t = p['v'], p['t']
    P = np.frombuffer(b, '<i2', v * 3, o).reshape(-1, 3) / h['s']; o += v * 6 + v * 3; o += (o - 4 - n) % 2; U = np.frombuffer(b, '<u2', v * 2, o).reshape(-1, 2) / 65535; I = np.frombuffer(b, '<u2', t * 3, o + v * 4).reshape(-1, 3)
    im = Image.open(os.path.join(SRC, path + '.webp')).convert('RGB').resize((size, size), Image.LANCZOS)
    if ramp: g = np.asarray(im.convert('L'), float); lo, hi = np.percentile(g[g > 8], (4, 97)); s = np.clip((g - lo) / (hi - lo), 0, 1); im = Image.fromarray(np.stack([np.interp(s, (0, .5, 1), [c[k] for c in ramp]) for k in range(3)], 2).astype('uint8'))
    A.items.append((name, im)); lo, hi = P.min(0), P.max(0); c = (lo + hi) / 2
    def put(m, x, y, z, w):      # standing on y, w wide
        k = w / (hi - lo)[0]; Q = (P - [c[0], lo[1], c[2]]) * k + [x, y, z]
        for f in I:
            for i in f: m.P.append(tuple(Q[i])); m.U.append(m.at.uv(name, U[i][0], 1 - U[i][1]))
    return put
GOLD = ((92, 48, 10), (196, 126, 30), (246, 200, 92))

# ---------- the family of the steppe town: field stone foot, ochre plaster and carved timber body, a cloth or felt top in the building's own colour ----------
# A warrior is 1.3 high: doors 1.6-2.0, racks, shields and standards never bigger than a man could use (the horse-tail standard: 2).
def pbox(o, x0, x1, y0, y1, z0, z1, name, tw, th, skip='u', top=None, ttw=None, tth=None, foot=0., ox=.5, mirror=True):   # a block paved with pieces; foot: how much wider it stands on the ground
    q = foot; F = dict(f=((x0, y1, z1), (x1, y1, z1), (x1 + q, y0, z1 + q), (x0 - q, y0, z1 + q)), b=((x1, y1, z0), (x0, y1, z0), (x0 - q, y0, z0 - q), (x1 + q, y0, z0 - q)),
                       l=((x0, y1, z0), (x0, y1, z1), (x0 - q, y0, z1 + q), (x0 - q, y0, z0 - q)), r=((x1, y1, z1), (x1, y1, z0), (x1 + q, y0, z0 - q), (x1 + q, y0, z1 + q)))
    for k, c in F.items():
        if k not in skip: panel(o, *c, name, tw, th, ox)
    if 't' not in skip: panel(o, (x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1), top or name, ttw or tw, tth or th, mirror=mirror)
    if 'u' not in skip: o.quad([(x0, y0, z1), (x1, y0, z1), (x1, y0, z0), (x0, y0, z0)], 'koyu')
def rim(o, X0, X1, Z0, Z1, w, y0, y1, face, tw, plank, pw, drop=.14):   # the edge of a flat roof: a carved band outside, planks on top, the inner side down to the roof
    for a, c in (('f', face),): pbox(o, X0, X1, y0, y1, Z0, Z1, c, tw, y1 - y0, skip='t')
    O = [(X0, Z1), (X1, Z1), (X1, Z0), (X0, Z0)]; I = [(X0 + w, Z1 - w), (X1 - w, Z1 - w), (X1 - w, Z0 + w), (X0 + w, Z0 + w)]
    for k in range(4):
        a, b, c, d = O[k], O[(k + 1) % 4], I[(k + 1) % 4], I[k]; L = np.hypot(b[0] - a[0], b[1] - a[1]); n = max(1, round(L / pw)); e = w / L
        for i in range(n):
            s0, s1 = i / n, (i + 1) / n; P = lambda p, q, t: (p[0] + (q[0] - p[0]) * t, y1, p[1] + (q[1] - p[1]) * t); o.quad([P(d, c, s0), P(d, c, s1), P(a, b, s1), P(a, b, s0)], plank)
            Q = lambda t, y: (d[0] + (c[0] - d[0]) * t, y, d[1] + (c[1] - d[1]) * t); o.quad([Q(s1, y1), Q(s0, y1), Q(s0, y1 - drop), Q(s1, y1 - drop)], plank)
def swag(o, x0, x1, y, z, sag, drop, name, n=8, tail=0.):   # a cloth hung between two points
    esint = o.w is None
    if esint: o.w = lambda p: .08 * min(1., max(0., (y + .02 - p[1]) / (sag + drop + .1)))
    X = [x0 + (x1 - x0) * i / n for i in range(n + 1)]; u = lambda i: 1 - (2 * i / n - 1) ** 2; T = [(x, y - sag * u(i), z + .05 * u(i)) for i, x in enumerate(X)]; B = [(x, y - .1 - (sag + drop) * u(i), z + .12 * u(i)) for i, x in enumerate(X)]
    for i in range(n):
        q = [T[i], T[i + 1], B[i + 1], B[i]]; t = [(i / n, 0), ((i + 1) / n, 0), ((i + 1) / n, 1), (i / n, 1)]; o.quad(q, name, t); o.quad([q[1], q[0], q[3], q[2]], name, [t[1], t[0], t[3], t[2]])
    if tail:
        for a, b in ((x0 - .02, x0 + .2), (x1 - .2, x1 + .02)): q = [(a, y + .02, z + .06), (b, y + .02, z + .06), (b, y - tail, z + .1), (a, y - tail, z + .1)]; o.quad(q, name, [(0, 0), (.22, 0), (.22, 1), (0, 1)]); o.quad([q[1], q[0], q[3], q[2]], name, [(.22, 0), (0, 0), (0, 1), (.22, 1)])
    if esint: o.w = None
def turned(o, x, z, y0, K, prof, name, half, top, bottom, n=8, turn0=.5):   # a turned post after its drawing: prof [(half width, height)] in drawing units from the top down; the piece shows it `half` wide each way
    R = [(r * K, y0 + (bottom - y) * K) for r, y in prof]; lathe(o, x, z, R, n, name, lambda i, j, e: (.5 + .47 * prof[j][0] / half * np.sin(2 * np.pi * (i + e + turn0) / n), (prof[j][1] - top) / (bottom - top)), turn0)
def tug(o, x, y, z, k=1.):   # a horse-tail standard, 2.2 k high
    beam(o, x - .16 * k, x + .16 * k, y, y + .24 * k, z - .16 * k, z + .16 * k, 'direk', skip='u'); pole(o, (x, y + .2 * k, z), (x, y + 1.0 * k, z), .055 * k, 'direk')
    lathe(o, x, z, [(.08 * k, y + 1.78 * k), (.17 * k, y + 1.56 * k), (.23 * k, y + .92 * k), (.1 * k, y + .88 * k)], 8, 'kil', lambda i, j, e: ((i % 2 + e) / 2, (0, .3, .97, 1)[j]))
    lathe(o, x, z, [(.04 * k, y + 1.98 * k), (.12 * k, y + 1.93 * k), (.19 * k, y + 1.84 * k), (.2 * k, y + 1.76 * k), (.08 * k, y + 1.74 * k)], 8, 'maden', lambda i, j, e: (.2 + .3 * (i % 2 + e), (.1, .5, .9, .5, 1)[j])); ball(o, x, y + 2.08 * k, z, .12 * k, 'maden', 6, 4)
def smooth(f, a, b, n): return [f(a + (b - a) * i / n) for i in range(n + 1)]
def dye(p, rgb, k=1.):   # the same weave in another colour (k: how much of its light and dark stays)
    a = np.asarray(p, float).mean(2, keepdims=True); return Image.fromarray((np.array(rgb, float) * (1 + (a / a.mean() - 1) * k)).clip(0, 255).astype('uint8'))
def calm(k):   # a cloth without its painted folds and shadows, so that it can cover a whole side
    def f(p): a = np.asarray(p, float); m = a.mean((0, 1)); return Image.fromarray((m + (a - m) * k).clip(0, 255).astype('uint8'))
    return f
def even(p): a = np.asarray(p, float); m = a.mean((0, 1)); return Image.fromarray((a - a.mean(1, keepdims=True) + m).clip(0, 255).astype('uint8'))   # no light and dark from top to bottom, so that strips laid under each other match
AMB = dict(kurt=(0, 0), kilickalkan=(1, 0), yayok=(2, 0), at=(3, 0), ors=(0, 1), terazi=(1, 1), kitap=(2, 1), sikke=(3, 1), mancinik=(0, 2), migfer=(1, 2), korukler=(2, 2), gemi=(3, 2), basak=(0, 3), koyun=(1, 3), gunes=(2, 3), balta=(3, 3))      # the emblems of the buildings: name -> (column, row) on W/yapi5/cizim/amblem.png (4 x 4)
def emblem(A, name, felt, size=150, as_=None):   # an emblem sewn on a piece of the felt it lies on
    k = AMB[name]; s = A.src(D + 'amblem'); c = s.size[0] / 4; im = s.crop([int(v) for v in (k[0] * c, k[1] * c, (k[0] + 1) * c, (k[1] + 1) * c)]); a = np.asarray(im, float); w = np.clip((250 - a.min(2)) / 40, 0, 1); ys, xs = np.where(w > .5); h = max(xs.max() - xs.min(), ys.max() - ys.min()) / 2 + 6; cx, cy = (xs.max() + xs.min()) / 2, (ys.max() + ys.min()) / 2
    q = [int(v) for v in (cx - h, cy - h, cx + h, cy + h)]; im = im.crop(q).resize((size, size), Image.LANCZOS); w = Image.fromarray((w * 255).astype('uint8')).crop(q).resize((size, size), Image.LANCZOS)
    b = [p for n, p in A.items if n == felt][0].resize((size, size), Image.LANCZOS); b.paste(im, (0, 0), w); A.items.append((as_ or name, b))

def ears(P):   # triangles of a simple outline (counter-clockwise)
    I = list(range(len(P))); T = []; X = lambda a, b, c: (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0])
    while len(I) > 3:
        best = None
        for k in range(len(I)):
            a, b, c = I[k - 1], I[k], I[(k + 1) % len(I)]
            if X(a, b, c) <= 0 or any(q not in (a, b, c) and X(a, b, q) >= 0 and X(b, c, q) >= 0 and X(c, a, q) >= 0 for q in I): continue
            d = np.hypot(P[c][0] - P[a][0], P[c][1] - P[a][1])
            if best is None or d < best[0]: best = (d, k, (a, b, c))
        if best is None: break
        T.append(best[2]); I.pop(best[1])
    return T + [tuple(I)] if len(I) == 3 else T
def outline(m):   # the edge of the biggest shape of a mask, walked pixel by pixel
    ys, xs = np.where(m); y0 = ys.min(); st = (int(xs[ys == y0].min()), int(y0)); D = [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]; C = [st]; c = st; d = 0; H, W = m.shape
    for _ in range(40000):
        for k in range(8):
            e = (d + 5 + k) % 8; x, y = c[0] + D[e][0], c[1] + D[e][1]
            if 0 <= x < W and 0 <= y < H and m[y, x]: break
        c, d = (x, y), e; C.append(c)
        if c == st: break
    return np.array(C, float)
def thin(C, e):   # fewer corners: none moves farther than e
    def f(a, b):
        if b - a < 2: return []
        p, q = C[a], C[b]; v = q - p; L = np.hypot(*v); w = C[a + 1:b] - p; d = np.abs(v[0] * w[:, 1] - v[1] * w[:, 0]) / L if L > 1e-6 else np.hypot(w[:, 0], w[:, 1]); k = int(d.argmax())
        return [] if d[k] < e else f(a, a + 1 + k) + [a + 1 + k] + f(a + 1 + k, b)
    n = len(C) - 1; h = int(np.hypot(*(C - C[0]).T).argmax()); return C[[0] + f(0, h) + [h] + f(h, n)]
def plate(A, name, f, box, size=100, eps=.012, bg=None):   # a flat thing cut along its outline out of a drawing (box in 1/1024): put(mesh, width, thickness, place, back) lays it in the plane z = 0, its middle at the origin; bg: the colour of the plain ground behind it (none: white paper)
    s = A.src(f); k = s.size[0] / 1024; im = np.asarray(s.crop([int(v * k) for v in box])); F = lambda b, g, n: np.asarray(Image.fromarray((b * 255).astype('uint8')).filter(g(n))) > 127
    if isinstance(bg, str): bg = np.median(np.concatenate([im[:6].reshape(-1, 3), im[:, -6:].reshape(-1, 3)]), 0)      # (its own upper and right edge)
    m = im.min(2) < 236 if bg is None else np.abs(im.astype(int) - np.array(bg)).max(2) > 30; m = F(F(m, ImageFilter.MaxFilter, 13), ImageFilter.MinFilter, 13); q = Image.fromarray((m * 255).astype('uint8')).resize((m.shape[1] // 4, m.shape[0] // 4)); lab = biggest(np.asarray(q) > 127); m &= np.asarray(Image.fromarray((lab * 255).astype('uint8')).filter(ImageFilter.MaxFilter(3)).resize((m.shape[1], m.shape[0]))) > 127
    m[0] = m[-1] = False; m[:, 0] = m[:, -1] = False; C = outline(m); x, y = C.min(0); w, h = C.max(0) - C.min(0); q = max(w, h); x0, y0 = x + w / 2 - q / 2, y + h / 2 - q / 2; O = thin(C, eps * q); a, b, c, d = int(max(0, x0)), int(max(0, y0)), int(x0 + q), int(y0 + q)
    g = im[b:d, a:c].copy(); core = F(m, ImageFilter.MinFilter, 5)[b:d, a:c]; g[~core] = np.median(g[core], 0) * .6; A.items.append((name, Image.fromarray(g).resize((size, size), Image.LANCZOS))); sx, sy = c - a, d - b
    P = [((u - x0) / q - .5, .5 - (v - y0) / q) for u, v in O]
    if sum(e[0] * f_[1] - f_[0] * e[1] for e, f_ in zip(P, P[1:] + P[:1])) < 0: P = P[::-1]
    T = ears(P); t = lambda e: (min(1, max(0, (x0 + (e[0] + .5) * q - a) / sx)), min(1, max(0, (y0 + (.5 - e[1]) * q - b) / sy)))
    def put(o, w, d, f, back=False):
        V = lambda e, z: f((e[0] * w, e[1] * w, z)); G = lambda e: t((e[0] * .93, e[1] * .93))
        for u, v, c in T:
            o.tri([V(P[u], d), V(P[c], d), V(P[v], d)], name, [t(P[u]), t(P[c]), t(P[v])])
            if back: o.tri([V(P[u], -d), V(P[v], -d), V(P[c], -d)], name, [t(P[u]), t(P[v]), t(P[c])])
        e = -d if back else 0.
        for u, v in zip(P, P[1:] + P[:1]): o.quad([V(v, d), V(u, d), V(u, e), V(v, e)], name, [G(v), G(u), G(u), G(v)])
    return put
def biggest(m):   # the largest connected piece of a small mask
    lab = np.zeros(m.shape, int); n = 0; best = (0, 0)
    for y, x in zip(*np.where(m)):
        if lab[y, x]: continue
        n += 1; lab[y, x] = n; st = [(y, x)]; k = 0
        while st:
            a, b = st.pop(); k += 1
            for c, d in ((a + 1, b), (a - 1, b), (a, b + 1), (a, b - 1)):
                if 0 <= c < m.shape[0] and 0 <= d < m.shape[1] and m[c, d] and not lab[c, d]: lab[c, d] = n; st.append((c, d))
        best = max(best, (k, n))
    return lab == best[1]
def plaque(A, name, size=140, eps=.012, as_=None): c, r_ = AMB[name]; return plate(A, as_ or name + 'levha', D + 'amblem', (c * 256, r_ * 256, c * 256 + 256, r_ * 256 + 256), size, eps)

# ---------- barracks: the hall of the alps. A deep porch on carved posts (the old halls of Khiva), a square crimson tent roof, shield and sabres ----------
def barracks():
    A = Atlas(SRC, size=(1024, 1024)); f = D + 'barracks'
    A.cut('tas', f, [(545, 773), (772, 795), (772, 836), (545, 809)], 300, 56); A.cut('doseme', f, [(364, 707), (470, 716), (466, 735), (362, 726)], 160, 64); A.cut('siva', f, [(848, 510), (945, 449), (945, 648), (848, 710)], 200, 260); A.cut('oyma', f, [(42, 415), (318, 441), (318, 457), (42, 431)], 440, 28)
    A.cut('tahta', f, [(120, 407), (318, 428), (318, 436), (120, 414)], 220, 22); A.cut('kiris', f, [(70, 458), (300, 481), (300, 494), (70, 471)], 300, 26); A.cut('direk', f, [(803, 545), (837, 538), (837, 700), (800, 702)], 46, 200); A.cut('sutun', f, (603, 557, 643, 731), 84, 330); A.cut('kaide', f, [(610, 730), (637, 731), (641, 757), (604, 755)], 60, 48)
    A.cut('kanat', f, [(421, 556), (464, 562), (464, 704), (421, 696)], 74, 230); A.cut('soge', f, [(393, 560), (412, 562), (413, 698), (393, 694)], 30, 200); A.cut('kumas', f, (385, 527, 440, 555), 100, 46); A.cut('kalkan', f, (671, 588, 718, 636), 84, 84); A.cut('kirmizi', f, (640, 345, 672, 385), 200, 220, calm(.45)); A.cut('ip', f, (440, 419, 520, 424), 100, 8)
    A.cut('kil', f, (523, 602, 554, 652), 50, 110); A.cut('maden', f, (530, 562, 542, 574), 24, 24); emblem(A, 'kilickalkan', 'kirmizi', 190)
    A.flat('koyu', (38, 26, 20)); A.flat('demir', (96, 98, 104))
    kit(A); plain(A, 'mavi', (58, 88, 176), 40, 30, 10, 3); A.items = list({n: (n, q) for n, q in A.items}.values()); boyali(A, 'barracks', band=0); im = A.pack()
    def tam():
        m = Mesh(A); G = .5; H = 3.12
        zemin(m, -3.46, 3.46, -3.04, 3.04, G); basamak(m, 1.35, .33, 3.0, 3.28); basamak(m, 1.6, .17, 3.28, 3.5)
        X, Z0, Z1 = 2.95, -2.7, 1.25; pbox(m, -X, X, G, H, Z0, Z1, 'siva', 2.4, 2.7, skip='tu'); pbox(m, -X - .05, X + .05, G, G + .36, Z0 - .05, Z1 - .02, 'tas', 2.8, .42, top='tas', skip='uf'); [pbox(m, *sorted((s * 1.05, s * (X + .05))), G, G + .36, Z1 - .05, Z1 + .05, 'tas', 2.8, .42, top='tas', skip='ub') for s in (1, -1)]
        for x in (-X + .1, X - .1):                     # carved corner posts on their blocks
            for z in (Z0 + .1, Z1 - .1): pbox(m, x - .24, x + .24, G, H, z - .24, z + .24, 'direk', .48, 2.7, skip='tu'); pbox(m, x - .31, x + .31, G, G + .5, z - .31, z + .31, 'kaide', .62, .5, skip='u', top='tahta')
        for s in (1, -1): pbox(m, *sorted((s * (X - .2), s * (X + .12))), G, H, -.95, -.6, 'direk', .34, 2.7, skip='tu')
        pbox(m, -.2, .2, G, H, Z0 - .12, Z0 + .1, 'direk', .4, 2.7, skip='tuf')
        # the door, its frame, shields and spear racks behind the porch
        card(m, -.76, 0, G, G + 1.95, Z1 + .02, 'kanat', .02, sd=''); m.quad([(0, G + 1.95, Z1 + .02), (.76, G + 1.95, Z1 + .02), (.76, G, Z1 + .02), (0, G, Z1 + .02)], 'kanat', [(1, 0), (0, 0), (0, 1), (1, 1)])
        for s in (1, -1): beam(m, *sorted((s * .76, s * 1.06)), G, G + 2.05, Z1 - .1, Z1 + .16, 'soge', skip='bu')
        beam(m, -1.16, 1.16, G + 1.95, G + 2.24, Z1 - .1, Z1 + .2, 'kiris', skip='b')
        for s in (1, -1):
            for x in (1.42, 2.02, 2.56): disc(m, (s * x, G + 1.62, Z1 + .09), (0, 0, 1), .27, 'kalkan', 10, .5, np.array([1, 0, 0]), np.array([0, 1, 0]))
            a, b = sorted((s * 1.3, s * 2.55)); zr = Z1 + .34
            for y in (G + .16, G + .62): beam(m, a, b, y, y + .07, zr - .04, zr + .04, 'kiris', skip='b')
            for x in (a, b): beam(m, x - .05, x + .05, G, G + .74, zr - .12, zr + .12, 'soge', skip='u')
            for i in range(5): x = a + (b - a) * (i + .5) / 5; pole(m, (x, G + .04, zr + .02), (x, G + 1.2, zr - .1), .024, 'soge', 3); m.tri([(x, G + 1.5, zr - .13), (x + .05, G + 1.2, zr - .08), (x - .05, G + 1.2, zr - .08)], 'demir', [(.5, 0), (1, 1), (0, 1)])
        # the porch: six turned posts, brackets, beam
        zp = 2.62; K = .0121; prof = [(19, 557), (17, 570), (12, 583), (10.5, 592), (10.5, 601), (14, 680), (14.5, 692), (16, 706), (13, 716), (8, 723), (10, 731)]
        for x in (-3.05, -1.95, -1.0, 1.0, 1.95, 3.05):
            pbox(m, x - .25, x + .25, G, G + .1, zp - .25, zp + .25, 'tas', 2.8, .5, skip='u'); y = G + .1; pbox(m, x - .17, x + .17, y, y + .3, zp - .17, zp + .17, 'kaide', .34, .3, skip='u', top='tahta', foot=.05); turned(m, x, zp, y + .3, K, prof, 'sutun', 20, 557, 731, 6); y += .3 + 174 * K
            beam(m, x - .27, x + .27, y, y + .09, zp - .27, zp + .27, 'tahta'); a, b = max(x - .48, -3.3), min(x + .48, 3.3); beam(m, max(x - .3, -3.28), min(x + .3, 3.28), y + .09, y + .17, zp - .12, zp + .12, 'kiris'); beam(m, a, b, y + .17, H - .24, zp - .13, zp + .13, 'kiris')
        pbox(m, -3.32, 3.32, H - .24, H + .06, zp - .16, zp + .18, 'kiris', 2.8, .3, skip='t')
        for s in (1, -1): pbox(m, *sorted((s * 3.0, s * 3.3)), H - .24, H + .06, Z1, zp, 'kiris', 2.8, .3, skip='tfb')
        pbox(m, -3.3, 3.3, H - .2, H + .06, Z0 - .1, Z1, 'kiris', 2.8, .26, skip='tfu')
        Q0, Q1 = -3.05, 3.1; m.quad([(-3.4, H + .05, zp), (3.4, H + .05, zp), (3.4, H + .05, Z1), (-3.4, H + .05, Z1)], 'koyu')
        for i in range(11): x = -3.0 + i * .6; beam(m, x - .09, x + .09, H + .02, H + .18, zp + .1, Q1 - .08, 'kaide', skip='tb')
        for s in (1, -1):
            for i in range(9): z = -2.6 + i * .6; beam(m, *sorted((s * 3.2, s * 3.42)), H + .02, H + .18, z - .09, z + .09, 'kaide', skip='tl' if s > 0 else 'tr')
        # the flat roof with its carved edge
        y0, y1 = H + .16, H + .46; pbox(m, -3.5, 3.5, y0, y0 + .06, Q0 - .06, Q1 + .06, 'tahta', 2.4, .06, skip='t'); rim(m, -3.46, 3.46, Q0, Q1, .3, y0 + .06, y1, 'oyma', 3.4, 'tahta', 2.4)
        panel(m, (-3.2, y1 - .12, Q0 + .3), (3.2, y1 - .12, Q0 + .3), (3.2, y1 - .12, Q1 - .3), (-3.2, y1 - .12, Q1 - .3), 'siva', 2.4, 2.7)
        # the square tent roof: four bellied sides of crimson felt, the emblem on each, ropes along the edges
        cz = .02; yb = y1 - .12; R = [(2.62, 0.), (2.5, .34), (1.62, 1.12), (.72, 1.62), (.3, 1.74)]; V = lambda k, s, j: (s * R[j][0] * 1., yb + R[j][1], R[j][0] * .97); yuk = lambda p: (p[0], p[1] + .045, p[2])
        for k in range(4):
            o = Mesh(m.at)
            for j in range(len(R) - 1):
                p = [V(k, -1, j + 1), V(k, 1, j + 1), V(k, 1, j), V(k, -1, j)]; w = max(1, round(R[j][0] * 2 / 1.7))
                if j == 1:                             # the emblem in the middle of the big field
                    a = .95; t = lambda u, q: tuple(np.array(q[0]) + (np.array(q[1]) - np.array(q[0])) * u); u0 = lambda q: .5 - a / (q[1][0] - q[0][0]) ; up, dn = (p[0], p[1]), (p[3], p[2]); e0, e1 = u0(up), u0(dn)
                    o.quad([t(e0, up), t(1 - e0, up), t(1 - e1, dn), t(e1, dn)], 'kilickalkan', [(0, 0), (1, 0), (1, 1), (0, 1)]); o.quad([p[0], t(e0, up), t(e1, dn), p[3]], 'kirmizi'); o.quad([t(1 - e0, up), p[1], p[2], t(1 - e1, dn)], 'kirmizi', [(1, 0), (0, 0), (0, 1), (1, 1)])
                else: o.quad(p, 'kirmizi')
            for a, b in zip(range(4), range(1, 5)): pole(o, yuk(V(k, 1, a)), yuk(V(k, 1, b)), .06, 'ip', 4, along='u')
            pole(o, V(k, -1, 0), V(k, 1, 0), .055, 'ip', 4, along='u', rep=3); m.join(o, lambda p, g=turn(k): shift(0, 0, cz)(g(p)))
        y = yb + 1.74; lathe(m, 0, cz, [(.0, y + .02), (.38, y - .02), (.44, y + .12), (.34, y + .12), (.34, y)], 8, 'koyu', lambda i, j, e: (.5, .5)); tug(m, 0, y - .1, cz, .72)
        swag(m, -.95, .95, H - .26, zp + .2, .2, .3, 'kumas', 8, .5)
        for s in (1, -1): tug(m, s * 1.48, G, zp + .02, .92)
        return m
    ev = {}
    for a in (0, 1):      # the war camp: a hide tent with its arms, then a felt pavilion
        m = ev[a] = Mesh(A); G = .14; base(m, 3.35, G, 0)
        if a == 0: postcadir(m, -2.3, 1.1, -1.35, G, 2.35, 1.45, 'deri')
        else:
            E, R = 2.0, 3.0; c = -1.2; [dik(m, x, c + q * 1.35, G, E, .12, 0) for x in (-2.7, 0, 2.7) for q in (1, -1)]; [kiris(m, (-2.95, E + .06, c + q * 1.35), (2.95, E + .06, c + q * 1.35), .09) for q in (1, -1)]; kiris(m, (-3.0, R - .06, c), (3.0, R - .06, c), .09); [beam(m, x - .09, x + .09, E, R - .1, c - .09, c + .09, 'kalas', skip='u') for x in (-2.7, 2.7)]
            cadirdam(m, 3.05, 1.85, E, R + .02, 'keceham', 'keceham', (0, c), 4, .06, amp=.06); cloth(m, lambda u, v: (-2.65 + 5.3 * u, E * (1 - v) + .02, c - 1.36), 4, 2, 'deri', hem=.0)
        x, z = 2.1, .9; beam(m, x - .7, x + .7, G + .78, G + .86, z - .05, z + .05, 'kalas'); [beam(m, x + q * .64 - .05, x + q * .64 + .05, G, G + 1.0, z - .06, z + .06, 'kalas', skip='u') for q in (1, -1)]; [(pole(m, (x + t, G, z + .16), (x + t, G + 1.55, z - .02), .028, 'odun', 4), lathe(m, x + t, z - .03, [(0, G + 1.86), (.06, G + 1.66), (.02, G + 1.52)], 4, 'demirr', lambda i, j, e: ((i % 2 + e) / 2, j / 2))) for t in (-.48, -.24, 0, .24, .48)]
        for x, z in ((-1.7, 1.7), (-.2, 2.1)) + (((1.2, 2.3),) if a else ()): kukla(m, x, G, z)
        [lathe(m, x, z, [(0, G + .5 + h), (.0, G + .5 + h)], 6, 'kirmizi', lambda i, j, e: (0, 0)) for x, z, h in ()]; [disc(m, (x, G + .62, z), (0, .25, 1), .42, 'kalkan', 10, .5, np.array([1, 0, 0]), np.array([0, 1, 0])) for x, z in ((-2.75, .55), (-1.9, .45))[:1 + a]]; standard(m, 2.75, G, 2.6, .85 + .1 * a, 'kil', 'maden' if 0 else 'kil'); halat(m, .8, G, .9, .3)
    Mesh.alias = dict(kirmizi='kecerenk', kilickalkan='kecerenk', oyma='kalas', maden='demirr'); ev[2] = tam(); Mesh.alias = {}; ev[3] = tam(); m = ev[4] = tam()
    [alem(m, x, 3.55, z, .9) for x in (-3.3, 3.3) for z in (-2.9, 2.95)]; [flama(m, x, 3.05, 3.0, .62, 1.25, 'mavi', 0) for x in (-2.5, 2.5)]
    return im, {'barracks': ev}

# ---------- castle: one broad fluted block (the old kiz-kala halls of Merv) on a stone foot, a covered fighting gallery all round, shooting bays at the corners, ballistas on the roof, the khan's white dome with the golden wolf in the middle ----------
def bracket(o, x, y, z, w, h, d, name):   # a carved bracket under a jutting floor: d deep at the top, nothing at the foot
    a, b = x - w / 2, x + w / 2; o.quad([(a, y, z + d), (b, y, z + d), (b, y - h * .3, z + d), (a, y - h * .3, z + d)], name, [(0, 0), (1, 0), (1, .15), (0, .15)]); o.quad([(a, y - h * .3, z + d), (b, y - h * .3, z + d), (b, y - h, z + .06), (a, y - h, z + .06)], name, [(0, .15), (1, .15), (1, .5), (0, .5)])
    for s, q in ((1, b), (-1, a)):
        P = [(q, y, z + d), (q, y, z - .1), (q, y - h, z - .1), (q, y - h, z + .06), (q, y - h * .3, z + d)]; T = [(0, 0), (1, 0), (1, .5), (.7, .5), (0, .2)]
        for i in range(1, 4): f = (P[0], P[i], P[i + 1]); t = (T[0], T[i], T[i + 1]); o.tri(f if s > 0 else (f[0], f[2], f[1]), name, t if s > 0 else (t[0], t[2], t[1]))
def ballista(m, x, y, z, a, k=1.):   # a big bow on a stand, shooting to a (0 = the front)
    o = Mesh(m.at); h = 1.75; beam(o, -.17, .17, 0, h, -.17, .17, 'direk', skip='u')
    for u, v in ((1, 1), (1, -1), (-1, 1), (-1, -1)): pole(o, (u * .7, 0, v * .7), (u * .1, h * .62, v * .1), .08, 'direk', 4)
    beam(o, -.85, .85, 0, .14, -.1, .1, 'kiris', skip='u'); beam(o, -.1, .1, 0, .14, -.85, .85, 'kiris', skip='u')
    q = Mesh(m.at); beam(q, -.17, .17, -.13, .13, -1.35, 1.25, 'kiris'); beam(q, -.07, .07, .13, .2, -1.2, 1.25, 'direk', skip='u'); beam(q, -.34, .34, -.2, .26, .78, 1.05, 'baslik')
    pole(q, (0, .26, -.7), (0, .26, 1.62), .035, 'direk', 4); lathe_z(q, .26, 1.6, 2.02, .1, 'demir')
    for s in (1, -1):
        P = [(s * .3, .03, .92), (s * .8, .03, 1.12), (s * 1.25, .03, .98), (s * 1.5, .03, .62)]; r = [.1, .09, .07, .05]
        for i in range(3): pole(q, P[i], P[i + 1], r[i], 'direk', 4, r1=r[i + 1])
        pole(q, P[3], (0, .22, -.62), .022, 'ip', 3); pole(q, (s * .2, -.02, -1.12), (s * .3, -.02, -1.12), .3, 'direk', 8, caps='ab', cap='tekne')
        for i in range(4): g = np.pi * i / 4; pole(q, (s * .36, -.02 - .42 * np.sin(g), -1.12 - .42 * np.cos(g)), (s * .36, -.02 + .42 * np.sin(g), -1.12 + .42 * np.cos(g)), .035, 'direk', 3)
    pole(q, (-.36, -.02, -1.12), (.36, -.02, -1.12), .11, 'kiris', 6); c, n = np.cos(.3), np.sin(.3); o.join(q, lambda p: (p[0], h + .06 + p[1] * c + p[2] * n, -p[1] * n + p[2] * c))
    c1, n1 = np.cos(a), np.sin(a); m.join(o, lambda p: (x + k * (p[0] * c1 + p[2] * n1), y + k * p[1], z + k * (-p[0] * n1 + p[2] * c1)))
def lathe_z(o, y, z0, z1, r, name):   # a small arrow head along z
    for i in range(4): a, b = np.pi / 2 * i, np.pi / 2 * (i + 1); o.tri([(0, y, z1), (r * np.cos(a), y + r * np.sin(a), z0), (r * np.cos(b), y + r * np.sin(b), z0)], name, [(.5, .5)] * 3)
def nowolf(p):   # planks instead of the wolf painted in the middle
    a = np.asarray(p).copy(); b = a[:, 66:92].copy(); x = 92; k = 0
    while x < 192: w = min(26, 192 - x); a[:, x:x + w] = (b if k % 2 else b[:, ::-1])[:, :w]; x += w; k += 1
    return Image.fromarray(a)
def castle():
    A = Atlas(SRC); f = D + 'castle'
    A.cut('tas', f, [(545, 712), (752, 740), (762, 838), (540, 806)], 380, 170); A.cut('zemin', f, [(318, 713), (412, 727), (318, 866), (198, 848)], 200, 190); A.cut('kenar', f, [(425, 728), (447, 724), (346, 880), (325, 872)], 44, 130); A.cut('sutun', f, [(577, 603), (617, 607), (616, 718), (579, 713)], 70, 200); A.cut('siva', f, [(709, 566), (747, 570), (752, 738), (702, 728)], 90, 290)
    A.cut('mazgal', f, [(546, 541), (564, 543), (564, 588), (546, 585)], 44, 110); A.cut('kiris', f, [(148, 440), (316, 454), (316, 464), (148, 450)], 300, 20); A.cut('direk', f, [(202, 393), (213, 395), (213, 440), (202, 438)], 30, 120); A.cut('siper', f, [(213, 413), (257, 420), (257, 450), (213, 444)], 150, 104); A.cut('dam', f, [(172, 358), (308, 373), (292, 397), (155, 379)], 250, 76)
    A.cut('bolme', f, [(53, 362), (132, 372), (132, 443), (53, 433)], 170, 150); A.cut('kutu', f, [(325, 417), (463, 434), (463, 489), (325, 474)], 280, 116, nowolf); A.cut('yan', f, [(464, 436), (481, 430), (481, 480), (464, 488)], 50, 110); A.cut('baslik', f, [(174, 451), (187, 453), (187, 465), (174, 463)], 28, 28); A.cut('tekne', f, (302, 316, 315, 334), 36, 36)
    A.cut('kapi', f, [(376, 583), (459, 592), (459, 686), (376, 674)], 200, 226); A.cut('sove', f, [(336, 535), (352, 537), (352, 658), (336, 654)], 36, 200); A.cut('ayak', f, [(331, 660), (357, 663), (357, 689), (331, 684)], 52, 52); A.cut('capraz', f, [(328, 510), (349, 513), (349, 532), (328, 528)], 44, 40); A.cut('kumas', f, (370, 536, 438, 562), 110, 46)
    A.cut('dilim', f, [(524, 285), (549, 284), (577, 372), (529, 377)], 70, 190, lambda p: dye(even(p), (118, 50, 42), .9)); A.cut('ip', f, [(440, 365), (520, 372), (520, 377), (440, 370)], 110, 9); A.cut('tac', f, (512, 196, 578, 231), 150, 80); A.cut('kirmizi', f, [(700, 396), (730, 382), (742, 414), (700, 410)], 130, 90, calm(.6)); A.cut('mertek', f, [(716, 372), (724, 372), (768, 432), (757, 432)], 20, 110)
    A.cut('kil', f, (288, 562, 316, 618), 50, 110); A.cut('maden', f, (293, 512, 308, 527), 24, 24); A.cut('altin', f, (280, 541, 312, 550), 40, 14); A.cut('mavi', f, (384, 542, 420, 560), 80, 110, calm(.5))
    A.flat('koyu', (38, 26, 20)); A.flat('demir', (130, 134, 142)); A.flat('bayrak', (38, 74, 190)); yerler(A, 220, 11); wood(A, 'rampa', (150, 108, 72), 200, 120, 6, 4); im = A.pack(); m = Mesh(A)
    zc = -.97; G = 1.2; H = 5.4; Wx, Wz = (5.95, 5.6), (5.05, 4.72); lerp = lambda q, y: q[0] + (q[1] - q[0]) * (y - G) / (H - G); mv = lambda g, z=zc: (lambda p: shift(0, 0, z)(g(p)))
    # the stone foot, the landing before the gate, the ramp
    pbox(m, -6.15, 6.15, 0, G, zc - 5.28, zc + 5.28, 'tas', 2.9, 1.25, foot=.3, skip='tu'); yuzey(m, [(-6.15, zc + 5.28), (6.15, zc + 5.28), (6.15, zc - 5.28), (-6.15, zc - 5.28)], G, 'ytas', (-6.2, 6.2, zc - 6.2, zc + 6.2), (0, zc)); zl = 4.75; pbox(m, -2.35, 2.35, 0, G + .01, zc + 5.2, zl, 'tas', 2.9, 1.25, skip='ub', foot=.18, top='dam', ttw=2.35, tth=2.0)
    zr = 6.72; m.quad([(-1.4, G + .02, zl - .05), (1.4, G + .02, zl - .05), (1.4, .0, zr), (-1.4, .0, zr)], 'rampa', [(0, 0), (0, 1), (1, 1), (1, 0)]); [beam(m, -1.4, 1.4, (G + .02) * (1 - t) + .0, (G + .02) * (1 - t) + .07, zl - .05 + (zr - zl) * t - .05, zl - .05 + (zr - zl) * t + .05, 'mertek', skip='ub') for t in (.2, .4, .6, .8)]      # (a timber ramp with cross-bars, no paving)
    for s in (1, -1):
        a, b = sorted((s * 1.4, s * 1.82)); y = .16; m.quad([(a, G + y, zl - .1), (b, G + y, zl - .1), (b, y, zr), (a, y, zr)], 'kenar'); m.quad([(a, y, zr), (b, y, zr), (b, 0, zr), (a, 0, zr)], 'kenar', [(0, .9), (1, .9), (1, 1), (0, 1)]); m.quad([(a, G + y, zl - .1), (b, G + y, zl - .1), (b, G, zl - .1), (a, G, zl - .1)][::1] if 0 else [(b, G + y, zl - .1), (a, G + y, zl - .1), (a, G, zl - .1), (b, G, zl - .1)], 'kenar', [(0, 0), (1, 0), (1, .1), (0, .1)])
        o, i = s * 1.82, s * 1.4; q = [(o, G + y, zl - .1), (o, y, zr), (o, 0, zr), (o, 0, zl - .1)]; t = [(0, 0), (1, .75), (1, 1), (0, 1)]; m.quad(q if s < 0 else [q[1], q[0], q[3], q[2]], 'tas', t if s < 0 else [t[1], t[0], t[3], t[2]]); q = [(i, G + y, zl - .1), (i, y, zr), (i, 0, zr), (i, G, zl - .1)]; m.quad(q if s > 0 else [q[1], q[0], q[3], q[2]], 'kenar')
    # the body: corner piers, half columns between them, an arrow slit in every column
    for k in range(4):
        al, ou = (Wx, Wz) if k % 2 == 0 else (Wz, Wx); o = Mesh(m.at); p = lambda x, y, d=0.: (x, y, lerp(ou, y) + d); ip = 4.62 if k % 2 == 0 else 3.72
        for s in (1, -1):
            q = [(s * ip, H, p(0, H)[2]), (s * al[1], H, p(0, H)[2]), (s * al[0], G, p(0, G)[2]), (s * ip, G, p(0, G)[2])]; t = [(0, 0), (1, 0), (1, 1), (0, 1)]; o.quad(q if s > 0 else [q[1], q[0], q[3], q[2]], 'siva', t if s > 0 else [t[1], t[0], t[3], t[2]])
            q = [(s * ip, H, p(0, H, -.4)[2]), (s * ip, H, p(0, H)[2]), (s * ip, G, p(0, G)[2]), (s * ip, G, p(0, G, -.4)[2])]; o.quad(q if s > 0 else [q[1], q[0], q[3], q[2]], 'siva', [(0, 0), (.3, 0), (.3, 1), (0, 1)])
        runs = [(-ip, -1.86), (1.86, ip)] if k == 0 else [(-ip, ip)]
        if k == 0: o.quad([p(-1.9, H, -.3), p(1.9, H, -.3), p(1.9, G, -.3), p(-1.9, G, -.3)], 'siva', [(0, 1), (0, 0), (1, 0), (1, 1)])
        for a, b in runs:
            n = round((b - a) / .69); w = (b - a) / n
            for i in range(n):
                xc = a + w * (i + .5); g = [np.pi * j / 6 for j in range(7)]; X = [xc - w / 2 * np.cos(q) for q in g]; Z = [-.32 + .36 * np.sin(q) for q in g]; ym = (H + G) / 2
                for j in range(6):
                    for y1, y0, v1, v0 in ((H, ym, 1, 0), (ym, G, 0, 1)): o.quad([p(X[j], y1, Z[j]), p(X[j + 1], y1, Z[j + 1]), p(X[j + 1], y0, Z[j + 1]), p(X[j], y0, Z[j])], 'sutun', [(j / 6, v1), ((j + 1) / 6, v1), ((j + 1) / 6, v0), (j / 6, v0)])
                y0, y1, e = 3.4, 4.45, .21; z = p(0, y1)[2] + .07; Face(o, 'mazgal', lin(xc - e, xc + e), lin(y1, y0)).block(xc - e, xc + e, y0, y1, z, z - .26, 'lrtb', z1b=p(0, y0)[2] + .07)
        m.join(o, mv(turn(k)))
    # the fighting gallery: floor beam on joists, plank parapet with shields, posts, a sloping plank roof
    F = H - .1; T0 = F + .28; T1 = T0 + .86; E = T1 + .62; J = .34; dp = 1.25
    for k in range(4):
        al, ou = (Wx[1], Wz[1]) if k % 2 == 0 else (Wz[1], Wx[1]); o = Mesh(m.at); Z = ou + J; L = al + J; ends = al - .72
        beam_ = lambda y0, y1, z0, z1, nm='kiris', sk='lru': [beam(o, a, b, y0, y1, z0, z1, nm, skip=sk) for a, b in zip(np.linspace(-L, L, 5)[:-1], np.linspace(-L, L, 5)[1:])]
        beam_(F, T0, Z - .22, Z + .06); o.quad([(-L, F, Z), (L, F, Z), (L, F, ou - .3), (-L, F, ou - .3)], 'koyu')
        n = round(2 * L / .98)
        for i in range(1, n): x = -L + 2 * L * i / n; beam(o, x - .13, x + .13, F - .24, F, ou - .1, Z - .05, 'baslik', skip='tb')
        R = [(-ends, -2.1), (2.1, ends)] if k == 0 else [(-ends, ends)]
        for a, b in R:
            n = round((b - a) / 1.36); w = (b - a) / n
            for i in range(n):
                x0, x1 = a + w * i + .1, a + w * (i + 1) - .1; Face(o, 'siper', lin(x0, x1), lin(T1, T0)).block(x0, x1, T0, T1, Z, Z - .14, 't'); o.quad([(x1, T1, Z - .14), (x0, T1, Z - .14), (x0, T0, Z - .14), (x1, T0, Z - .14)], 'siper')
            for i in range(n + 1): x = a + w * i; beam(o, x - .13, x + .13, T0, E, Z - .2, Z + .03, 'direk', skip='tu'); beam(o, x - .11, x + .11, T0, E + .3, Z - dp, Z - dp + .2, 'direk', skip='tu')
            y0, y1, z0, z1 = E - .06, E + .42, Z + .3, Z - dp - .05; panel(o, (a, y1, z1), (b, y1, z1), (b, y0, z0), (a, y0, z0), 'dam', 2.5, 1.7); o.quad([(a, y0, z0), (b, y0, z0), (b, y0 - .08, z0), (a, y0 - .08, z0)], 'kiris'); o.quad([(b, y1 - .1, z1), (a, y1 - .1, z1), (a, y0 - .08, z0), (b, y0 - .08, z0)][::-1], 'koyu')
            for q0, q1 in zip(np.linspace(a, b, 4)[:-1], np.linspace(a, b, 4)[1:]): beam(o, q0, q1, y1 - .12, y1 + .07, z1 - .1, z1 + .08, 'kiris', skip='lru')
        m.join(o, mv(turn(k)))
    y = H + .12; m.quad([(-Wx[1], y, zc - Wz[1]), (Wx[1], y, zc - Wz[1]), (Wx[1], y, zc + Wz[1]), (-Wx[1], y, zc + Wz[1])], 'siva', [(0, .1), (1, .1), (1, .4), (0, .4)])
    # the shooting bays at the corners
    for sx in (1, -1):
        for sz in (1, -1):
            cx, cz = sx * (Wx[1] - .02), zc + sz * (Wz[1] - .02); o = Mesh(m.at); r = .88; b0, b1 = F - .12, E + .3
            four(o, lambda q: (q.quad([(-r, b1, r), (r, b1, r), (r, b0 + .26, r), (-r, b0 + .26, r)], 'bolme'), beam(q, -r - .08, r + .08, b0, b0 + .28, r - .1, r + .08, 'kiris', skip='lr')))
            o.quad([(-r, b0, r), (r, b0, r), (r, b0, -r), (-r, b0, -r)], 'koyu'); w, yt = r + .32, b1 + 1.02
            def cap(q):
                q.quad([(-.2, yt - .16, .2), (.2, yt - .16, .2), (w, b1, w), (-w, b1, w)], 'kirmizi', [(.4, 0), (.6, 0), (1, 1), (0, 1)]); q.quad([(-w, b1, w), (w, b1, w), (w, b1 - .09, w), (-w, b1 - .09, w)], 'kiris'); q.quad([(-w, b1 - .09, w), (w, b1 - .09, w), (0, b1 - .09, 0), (0, b1 - .09, 0)], 'koyu')
                pole(q, (w, b1 + .05, w), (.18, yt - .08, .18), .085, 'mertek', 4); q.tri([(0, yt + .1, 0), (.28, yt - .16, .28), (-.28, yt - .16, .28)], 'mertek', [(.5, 0), (1, .3), (0, .3)])
                for x in (-.6, -.2, .2, .6): beam(q, x - .07, x + .07, b1 - .2, b1 - .07, r, r + .16, 'baslik', skip='tb')
            four(o, cap); m.join(o, shift(cx, 0, cz)); flag(m, cx, yt + .12, cz, 1.1)
            for k in ((0, 1) if sx > 0 else (0, 3)):      # two brackets under each outer side
                g = turn(k if sz > 0 or k else 2); q = Mesh(m.at); ou = 0
                for x in (-.55, .55): bracket(q, x, b0, .06 - .02, .26, .95, r - .06, 'direk')
                m.join(q, lambda p, g=g: shift(cx, 0, cz)(g(p)))
    for k in (0,):          # the banners on the two corner piers of the front (the people's flag is laid on them in the game)
        al, ou = (Wx, Wz) if k % 2 == 0 else (Wz, Wx); o = Mesh(m.at); xm = al[1] - (.42 if k % 2 == 0 else .4)
        for s in (1, -1):
            x0, x1 = s * xm - .4, s * xm + .4; ya, yb, yc = 4.25, 3.45, 2.15; z = lambda y: lerp(ou, y) + .07; o.quad([(x0, ya, z(ya)), (x1, ya, z(ya)), (x1, yc, z(yc)), (x0, yc, z(yc))], 'mavi'); o.quad([(x0, yc, z(yc)), (x1, yc, z(yc)), (x1, yc - .12, z(yc)), (x0, yc - .12, z(yc))], 'altin'); pole(o, (x0 - .08, ya + .02, z(ya)), (x1 + .08, ya + .02, z(ya)), .05, 'altin', 4)
        m.join(o, mv(turn(k)))
    # the gate: door, posts, lintel, blue cloth; the box above it with drop holes, slits and the wolf
    zf = zc + Wz[1] + .2; dw, dh = 1.12, 2.55; m.quad([(-dw, G + dh, zf), (dw, G + dh, zf), (dw, G, zf), (-dw, G, zf)], 'kapi')
    for s in (1, -1):
        x = s * (dw + .24); beam(m, x - .26, x + .26, G, G + 2.9, zf - .5, zf + .3, 'sove', skip='bu'); beam(m, x - .34, x + .34, G, G + .55, zf - .5, zf + .4, 'ayak', skip='bu'); beam(m, x - .36, x + .36, G + 2.78, G + 3.2, zf - .5, zf + .42, 'capraz', skip='b')
    beam(m, -dw, dw, G + 2.8, G + 3.12, zf - .5, zf + .32, 'kiris', skip='blr'); m.quad([(-dw, G + 2.85, zf + .02), (dw, G + 2.85, zf + .02), (dw, G + 2.5, zf + .02), (-dw, G + 2.5, zf + .02)], 'koyu'); swag(m, -dw - .1, dw + .1, G + 2.98, zf + .4, .3, .5, 'kumas', 8, 1.0)
    bx, bz, b0, b1 = 2.12, zc + Wz[1] + J + .72, F - .12, E + .02; m.quad([(-bx, b1, bz), (bx, b1, bz), (bx, b0 + .26, bz), (-bx, b0 + .26, bz)], 'kutu')
    for s in (1, -1): q = [(s * bx, b1 + .25, bz - 1.4), (s * bx, b1, bz), (s * bx, b0 + .26, bz), (s * bx, b0 + .26, bz - 1.4)]; m.quad(q if s < 0 else [q[1], q[0], q[3], q[2]], 'yan', [(0, 0), (1, 0), (1, 1), (0, 1)])
    beam(m, -bx - .08, 0, b0, b0 + .28, bz - .12, bz + .08, 'kiris', skip='r'); beam(m, 0, bx + .08, b0, b0 + .28, bz - .12, bz + .08, 'kiris', skip='l'); [beam(m, *sorted((s * (bx - .1), s * (bx + .08))), b0, b0 + .28, bz - 1.2, bz - .12, 'kiris', skip='fb') for s in (1, -1)]; m.quad([(-bx, b0, bz), (bx, b0, bz), (bx, b0, bz - 1.3), (-bx, b0, bz - 1.3)], 'koyu')
    y0, y1, z0, z1 = b1 - .02, E + .62, bz + .34, zc + Wz[1] + J - dp - .1; panel(m, (-bx - .22, y1, z1), (bx + .22, y1, z1), (bx + .22, y0, z0), (-bx - .22, y0, z0), 'dam', 2.4, 2.4); m.quad([(-bx - .22, y0, z0), (bx + .22, y0, z0), (bx + .22, y0 - .1, z0), (-bx - .22, y0 - .1, z0)], 'kiris'); m.quad([(-bx - .22, y0 - .1, z0), (bx + .22, y0 - .1, z0), (bx + .22, y1 - .1, z1), (-bx - .22, y1 - .1, z1)], 'koyu'); beam(m, -bx - .25, bx + .25, y1 - .1, y1 + .1, z1 - .1, z1 + .1, 'kiris')
    for s in (1, -1): pole(m, (s * (bx + .24), y1 + .02, z1), (s * (bx + .24), y0, z0 + .02), .07, 'direk', 4)
    for x in (-1.75, -.62, .62, 1.75): bracket(m, x, b0, zc + Wz[1] - .02, .28, .8, .98, 'direk')
    pole(m, (-1.3, b1 - .1, bz + .1), (1.3, b1 - .1, bz + .1), .05, 'altin', 5)          # the rod of the flag
    # the white dome
    c = (0, zc); n = 24; P = lambda i, r, y: (c[0] + r * np.sin(2 * np.pi * i / n), y, c[1] + r * np.cos(2 * np.pi * i / n))
    def strip(a, b, name, k, v0=0., v1=1.):
        for i in range(n): j = i % k; m.quad([P(i, *a), P(i + 1, *a), P(i + 1, *b), P(i, *b)], name, [(j / k, v0), ((j + 1) / k, v0), ((j + 1) / k, v1), (j / k, v1)])
    y = H + .12; R = [(1.3, y + 4.02), (1.86, y + 3.62), (2.34, y + 3.12), (2.86, y + 2.4), (3.22, y + 1.6), (3.38, y + .82), (3.4, y)]
    strip(R[0], R[1], 'dilim', 1, 0, .5); strip(R[1], R[2], 'dilim', 1, .5, 1); strip(R[2], R[3], 'dilim', 1, 0, .4); strip(R[3], R[4], 'dilim', 1, .4, .75); strip(R[4], R[5], 'dilim', 1, .75, 1); strip((3.42, R[5][1]), (3.46, y + .28), 'kumas', 4, .1, .8); strip(R[5], (3.42, R[5][1]), 'ip', 3); strip((3.4, y + .3), R[6], 'dilim', 1, .5, .6)
    for r, h in (R[2], R[5]): strip((r - .04, h + .09), (r + .08, h + .03), 'ip', 3); strip((r + .08, h + .03), (r + .05, h - .07), 'ip', 3)
    y = R[0][1] - .06; strip((1.4, y + .5), (1.36, y), 'tac', 4, .15, .9); strip((1.24, y + .5), (1.4, y + .5), 'altin', 4); strip((1.2, y + .3), (1.24, y + .5), 'altin', 4); strip((.72, y + .72), (1.22, y + .36), 'dilim', 1, .3, .7); strip((.02, y + .9), (.72, y + .72), 'dilim', 1, 0, .3)
    for s in (1, -1): ballista(m, s * 3.62, H + .12, zc + 2.62, s * .22, 1.1); tug(m, s * 2.05, G, zl - .42, 1.25)
    return im, {'castle': m}

# ---------- things more than one building uses ----------
def cloth(o, P, nu, nv, name, uv=None, under='koyu', hem=.09):   # a cloth roof: P(u, v) from the ridge (v = 0) to the eave (v = 1), its hem hanging down, dark beneath
    esint = o.w is None and name not in ('samandam', 'sacak')      # (owner 2026-12-23: "bayraklar flamalar çadırlar vs dalgalansın") a cloth moves in the wind also when nobody says so: held at the ridge, free at the eave
    if esint: ya, yb = P(.5, 0)[1], P(.5, 1)[1]; o.w = lambda p: .075 * min(1., max(0., (ya - p[1]) / (ya - yb + 1e-6))) ** 1.3
    uv = uv or (lambda u, v: (u, v)); q = lambda i, j: P(i / nu, j / nv); t = lambda i, j: uv(i / nu, j / nv); dn = lambda p, h=hem: (p[0], p[1] - h, p[2])
    for i in range(nu):
        for j in range(nv): o.quad([q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)], name, [t(i, j), t(i + 1, j), t(i + 1, j + 1), t(i, j + 1)]); o.quad([dn(q(i + 1, j)), dn(q(i, j)), dn(q(i, j + 1)), dn(q(i + 1, j + 1))], under)
        e = lambda p: (p[0], p[1] - .06); o.quad([q(i, nv), q(i + 1, nv), dn(q(i + 1, nv)), dn(q(i, nv))], name, [e(t(i, nv)), e(t(i + 1, nv)), t(i + 1, nv), t(i, nv)])
    for i, s in ((0, -1), (nu, 1)):
        for j in range(nv):
            a, b = q(i, j), q(i, j + 1); e = lambda p: (abs(p[0] - .02), p[1]); c = [a, b, dn(b), dn(a)] if s < 0 else [b, a, dn(a), dn(b)]; ta, tb = t(i, j), t(i, j + 1); o.quad(c, name, [ta, tb, e(tb), e(ta)] if s < 0 else [tb, ta, e(ta), e(tb)])
    if esint: o.w = None
def bars(o, x0, x1, z, y, n, h=.55, r=.075, post='direk', rail='kiris'):   # a low rail along x: n posts, two bars
    for i in range(n): x = x0 + (x1 - x0) * i / (n - 1); beam(o, x - r, x + r, y, y + h, z - r, z + r, post, skip='u')
    for t in (.38, .78): beam(o, x0, x1, y + h * t - .045, y + h * t + .045, z - .035, z + .035, rail, skip='lr')
def family(A):   # the common pieces: stone, paving, plaster, carved posts and beams of the barracks drawing, gold of the castle's
    f = D + 'barracks'; A.cut('tas', f, [(545, 773), (772, 795), (772, 836), (545, 809)], 300, 56); A.cut('doseme', f, [(364, 707), (470, 716), (466, 735), (362, 726)], 160, 64); A.cut('siva', f, [(848, 510), (945, 449), (945, 648), (848, 710)], 160, 200)
    A.cut('oyma', f, [(42, 415), (318, 441), (318, 457), (42, 431)], 360, 24); A.cut('tahta', f, [(120, 407), (318, 428), (318, 436), (120, 414)], 200, 20); A.cut('kiris', f, [(70, 458), (300, 481), (300, 494), (70, 471)], 260, 24); A.cut('direk', f, [(803, 545), (837, 538), (837, 700), (800, 702)], 46, 180); A.cut('sutun', f, (603, 557, 643, 731), 84, 300); A.cut('kaide', f, [(610, 730), (637, 731), (641, 757), (604, 755)], 60, 48)
    A.cut('kumas', f, (385, 527, 440, 555), 100, 46); f = D + 'castle'; A.cut('altin', f, (280, 541, 312, 550), 40, 14); A.cut('maden', f, (293, 512, 308, 527), 24, 24); A.flat('koyu', (38, 26, 20)); A.flat('demir', (96, 98, 104)); A.flat('odun', (112, 74, 44))
def post(m, x, z, y0, top, k=.98, n=6):   # a turned post of the family with its foot stone and capital, up to `top`
    prof = [(19, 557), (17, 570), (12, 583), (10.5, 592), (10.5, 601), (14, 680), (14.5, 692), (16, 706), (13, 716), (8, 723), (10, 731)]; s = k; pbox(m, x - .15 * s, x + .15 * s, y0, y0 + .28 * s, z - .15 * s, z + .15 * s, 'kaide', .3 * s, .28 * s, skip='u', top='tahta', foot=.05); K = (top - .1 - y0 - .28 * s) / 174
    R = [(r * .0121 * s, y0 + .28 * s + (731 - y) * K) for r, y in prof]; lathe(m, x, z, R, n, 'sutun', lambda i, j, e: (.5 + .47 * prof[j][0] / 20 * np.sin(2 * np.pi * (i + e + .5) / n), (prof[j][1] - 557) / 174), .5); beam(m, x - .24 * s, x + .24 * s, top - .1, top, z - .22 * s, z + .22 * s, 'tahta')
def rope_disc(size, rings, seed=3):   # a straw butt: coloured rings with the grain of plaited straw
    y, x = np.mgrid[0:size, 0:size]; c = (size - 1) / 2; r = np.hypot(x - c, y - c) / c; a = np.arctan2(y - c, x - c); g = np.random.default_rng(seed); im = np.zeros((size, size, 3))
    for q, col in rings: im[r <= q] = col
    im *= (.86 + .14 * np.cos(r * 58) + .07 * np.cos(a * 60 + r * 40) + g.normal(0, .035, r.shape))[..., None]; return Image.fromarray(im.clip(0, 255).astype('uint8'))

# ---------- archery: a long low lodge under a green felt awning, straw butts in a sand yard, the tall pole of the golden gourd game ----------
def archery():
    A = Atlas(SRC, size=(1024, 1024)); family(A); f = D + 'archery'
    A.cut('kece1', f, [(268, 284), (451, 297), (362, 437), (174, 416)], 250, 210); A.cut('kece2', f, [(451, 297), (727, 318), (648, 461), (362, 437)], 380, 210); A.cut('kum', f, (330, 652, 452, 728), 190, 120); A.cut('yaylik', f, [(772, 514), (848, 519), (848, 598), (772, 592)], 96, 100); A.cut('sadak', f, (617, 490, 664, 572), 60, 100)
    A.items.append(('hedef', rope_disc(110, [(1.1, (196, 158, 92)), (.8, (206, 170, 104)), (.66, (120, 66, 36)), (.5, (204, 166, 100)), (.34, (122, 62, 34)), (.2, (208, 172, 104)), (.1, (150, 40, 30))]))); A.flat('tuy', (232, 226, 210))
    kit(A); plain(A, 'mavi', (58, 88, 176), 40, 30, 10, 3); A.items = list({n: (n, q) for n, q in A.items}.values()); boyali(A, 'archery'); im = A.pack()
    def tam():
        m = Mesh(A); G = .42; H = 2.62; zemin(m, -3.46, 3.46, -3.46, -.26, G, seed=2); zemin(m, -3.44, 3.44, -1.0, 3.46, .12, 0, seed=3)
        for s in (1, -1):
            bars(m, *sorted((s * .74, s * 3.2)), 3.24, .1, 4); o = Mesh(m.at); bars(o, -.1, 2.95, 0, .1, 5); m.join(o, lambda p, s=s: (s * 3.24 + p[2] * 1., p[1], 3.02 - p[0]))
        # the lodge
        pbox(m, -3.2, 3.2, G, H, -3.2, -3.0, 'siva', 2.2, 2.4, skip='tu'); pbox(m, -3.22, 3.22, G, G + .42, -3.0, -2.9, 'tas', 2.8, .45, skip='ublr')
        for s in (1, -1):
            pbox(m, *sorted((s * 3.02, s * 3.2)), G, H, -3.0, -1.75, 'siva', 2.2, 2.4, skip='tub')
            for z in (-3.1, -1.75): beam(m, *sorted((s * 2.98, s * 3.26)), G, H, z - .13, z + .13, 'direk', skip='tu')
            q = [(s * 3.12, 3.98, -2.35), (s * 3.12, H, -.75), (s * 3.12, H, -3.2)]; t = [(.5, 0), (1, 1), (0, 1)]; m.tri(q if s < 0 else [q[0], q[2], q[1]], 'siva', t if s < 0 else [t[0], t[2], t[1]]); beam(m, *sorted((s * 3.0, s * 3.2)), H - .1, H + .12, -3.3, -.6, 'kiris', skip='fb'); beam(m, *sorted((s * 3.02, s * 3.2)), H + .1, 3.95, -2.43, -2.27, 'direk', skip='tu')
        for x in (-1.1, 1.1): beam(m, x - .13, x + .13, G, H, -3.05, -2.88, 'direk', skip='tub')
        for x, n in ((-2.1, 'yaylik'), (.0, 'sadak'), (2.1, 'yaylik'), (-.75, 'sadak'), (.75, 'sadak')): w = .55 if n == 'yaylik' else .26; m.quad([(x - w, 2.0, -2.99), (x + w, 2.0, -2.99), (x + w, .98, -2.99), (x - w, .98, -2.99)], n)
        for x in (-3.0, -1.8, -.6, .6, 1.8, 3.0): post(m, x, -.72, G, H - .16, .95)
        pbox(m, -3.3, 3.3, H - .16, H + .08, -.86, -.58, 'kiris', 2.6, .24, skip=''); [beam(m, x - .07, x + .07, H + .02, H + .14, -.6, -.22, 'odun', skip='tb') for x in np.linspace(-3.0, 3.0, 9)]
        # the green felt, three lengths sewn together
        y0, y1 = 4.12, 2.66
        for k, n in ((-1, 'kece1'), (0, 'kece2'), (1, 'kece1')):
            a, b = ((-3.55, -1.35), (-1.35, 1.35), (1.35, 3.55))[k + 1]; P = lambda u, v, a=a, b=b: (a + (b - a) * u, y0 + (y1 - y0) * v - .13 * np.sin(np.pi * v) - .07 * np.sin(np.pi * u), -2.4 + 2.52 * v); cloth(m, P, 3, 3, n, (lambda u, v: (1 - u, v)) if k > 0 else None)
            P = lambda u, v, a=a, b=b: (b + (a - b) * u, y0 + (2.86 - y0) * v - .06 * np.sin(np.pi * v) - .07 * np.sin(np.pi * u), -2.4 - 1.1 * v); cloth(m, P, 3, 2, n if k else 'kece1', (lambda u, v, k=k: (1 - u if k < 0 else u, .25 + .75 * v)) if k else (lambda u, v: (.3 + .6 * u, .25 + .75 * v)))
        pole(m, (-3.72, y0 - .1, -2.4), (3.72, y0 - .1, -2.4), .09, 'odun', 6, caps='ab')
        # the butts on their tripods, arrows in them
        for z in (.45, 1.42, 2.4):
            o = Mesh(m.at); c = 1.02; pole(o, (0, c, -.08), (0, c, .08), .5, 'hedef', 14, caps='b', cap='hedef', along='u'); disc(o, (0, c, -.08), (0, 0, -1), .5, 'hedef', 14)
            for a, b in (((-.32, .0, .2), (-.02, 1.6, -.14)), ((.32, 0, .2), (.02, 1.6, -.14)), ((0, 0, -.62), (0, 1.35, -.12))): pole(o, a, b, .045, 'odun', 4)
            beam(o, -.3, .3, c - .56, c - .48, -.02, .14, 'odun')
            for x, y in ((.08, .06), (-.14, -.1), (.2, -.2)): pole(o, (x, c + y, .06), (x + .08, c + y + .1, .72), .017, 'odun', 3); pole(o, (x + .06, c + y + .075, .6), (x + .08, c + y + .1, .73), .028, 'tuy', 3)
            g = np.cos(1.15), np.sin(1.15); m.join(o, lambda p, z=z: (-2.45 + p[0] * g[0] + p[2] * g[1], .1 + p[1], z - p[0] * g[1] + p[2] * g[0]))
        # the pole of the golden gourd
        x, z = 2.55, 2.45; beam(m, x - .16, x + .16, .1, .5, z - .16, z + .16, 'direk', skip='u'); pole(m, (x, .4, z), (x, 4.2, z), .085, 'direk', 6, r1=.06, rep=2); [lathe(m, x, z, [(.09, y + .16), (.13, y + .1), (.13, y), (.09, y - .06)], 6, 'altin', lambda i, j, e: ((i % 2 + e) / 2, j / 3)) for y in (1.0, 2.6)]
        lathe(m, x, z, [(.0, 4.86), (.085, 4.56), (.03, 4.36), (.11, 4.28), (.11, 4.18), (.05, 4.08)], 7, 'altin', lambda i, j, e: ((i % 2 + e) / 2, j / 5))
        pole(m, (x - .45, 3.72, z), (x + .45, 3.72, z), .035, 'altin', 4); q = [(x + .06, 3.7, z), (x + .44, 3.7, z), (x + .4, 2.62, z + .12), (x + .1, 2.62, z + .12)]; m.quad(q, 'kumas'); m.quad([q[1], q[0], q[3], q[2]], 'kumas')
        return m
    m = Mesh(A); G = .14; ev = {1: m}; base(m, 3.4, G, 0); E, R = 1.9, 2.75; c = -2.2; [dik(m, x, c + q * .95, G, E if q > 0 else 1.5, .1, 0) for x in (-2.8, 0, 2.8) for q in (1, -1)]; kiris(m, (-3.0, E + .05, c + .95), (3.0, E + .05, c + .95), .08); kiris(m, (-3.0, 1.5, c - .95), (3.0, 1.5, c - .95), .08)
    m.w = lambda p: .06; cloth(m, lambda u, v: (-3.1 + 6.2 * u, 1.62 + .5 * v - .1 * np.sin(np.pi * v), c - 1.15 + 2.4 * v), 5, 3, 'deri'); m.w = None
    for x, z in ((-2.2, 1.0), (0, 1.5), (2.2, 1.0)): o = Mesh(A); pole(o, (0, .95, -.08), (0, .95, .08), .5, 'hedef', 14, caps='b', cap='hedef', along='u'); disc(o, (0, .95, -.08), (0, 0, -1), .5, 'hedef', 14); [pole(o, a, b, .045, 'odun', 4) for a, b in (((-.34, .0, .2), (-.02, 1.5, -.14)), ((.34, 0, .2), (.02, 1.5, -.14)), ((0, 0, -.62), (0, 1.3, -.12)))]; m.join(o, shift(x, G, z))
    cit(m, (-3.2, 3.0), (-1.0, 3.0), G, .7, 'dal'); cit(m, (1.0, 3.0), (3.2, 3.0), G, .7, 'dal'); [m.quad([(x - w, 1.55, c - .84), (x + w, 1.55, c - .84), (x + w, .6, c - .84), (x - w, .6, c - .84)], n) for x, n, w in ((-1.4, 'yaylik', .5), (1.4, 'yaylik', .5), (0, 'sadak', .28))]; halat(m, 2.6, G, -.4, .3); kupa(m, -2.7, G, -.5, .26, .5, 'sepet')
    Mesh.alias = dict(kece1='kecerenk', kece2='kecerenk'); ev[2] = tam(); Mesh.alias = {}; ev[3] = tam(); m = ev[4] = tam()
    [alem(m, x, 4.12, -2.4, 1.0) for x in (-3.62, 3.62)]; [flama(m, x, 2.5, -.5, .5, 1.0, 'mavi', 0) for x in (-2.4, 2.4)]
    return im, {'archery': ev}

# ---------- stable: a long horse hall under a round vault of ochre felt, like a yurt drawn out in length ----------
def stable():
    A = Atlas(SRC, size=(1024, 1024)); family(A); f = D + 'stable'
    V = np.array([0, .175, .3, .49, .7, .9, 1.]); L = (280 + np.array([0, -32, -48, -65, -77, -86, -88.]), 311 + np.array([0, 30, 52, 85, 120, 155, 172.])); R = (846 + np.array([0, -27, -43, -59, -69, -75, -76.]), 358 + np.array([0, 33, 57, 95, 136, 178, 196.]))
    A.warp('tonoz', f, lambda u, v: tuple(np.interp(v, V, L[k]) * (1 - u) + np.interp(v, V, R[k]) * u for k in (0, 1)), 640, 250); A.cut('kece', f, [(150, 402), (196, 408), (186, 455), (138, 450)], 60, 60)
    A.cut('kapak', f, [(271, 598), (354, 613), (354, 662), (271, 647)], 130, 84); A.cut('saman', f, (508, 712, 546, 742), 90, 70); A.cut('ikon', f, [(262, 500), (276, 502), (276, 640), (262, 637)], 30, 190); A.cut('kesme', f, [(236, 690), (320, 700), (318, 724), (240, 716)], 130, 40)
    A.flat('su', (92, 128, 140)); A.flat('deri', (128, 66, 36))
    kit(A); plain(A, 'mavi', (58, 88, 176), 40, 30, 10, 3); A.items = list({n: (n, q) for n, q in A.items}.values()); boyali(A, 'stable'); im = A.pack()
    def tam():
        m = Mesh(A); G = .42; H = 2.6
        zemin(m, -4.44, 4.44, -4.32, 3.74, G, seed=4); [basamak(m, 1.3 + i * .2, y, z, z + .32) for i, (z, y) in enumerate(((3.7, .28), (4.0, .14)))]
        zf, zb = .95, -4.05; X = np.linspace(-4.0, 4.0, 7); pbox(m, -4.1, 4.1, G, H, zb, zb + .2, 'siva', 2.2, 2.4, skip='tu'); pbox(m, -4.14, 4.14, G, G + .4, zb - .04, zb + .1, 'tas', 2.8, .42, skip='uf')
        for s in (1, -1):
            pbox(m, *sorted((s * 3.9, s * 4.1)), G, H, zb + .1, zf, 'siva', 2.2, 2.4, skip='tufb'); pbox(m, *sorted((s * 3.96, s * 4.14)), G, G + .4, zb, zf, 'tas', 2.8, .42, skip='ufb'); [beam(m, *sorted((s * 3.94, s * 4.18)), G, H, z - .13, z + .13, 'direk', skip='tu') for z in (zb + .06, -1.5)]
            beam(m, *sorted((s * 3.98, s * 4.24)), H - .1, H + .14, zb - .1, zf + .2, 'kiris', skip='')
        for x in X: beam(m, x - .15, x + .15, G, H - .06, zf - .15, zf + .15, 'ikon', skip='tu'); pbox(m, x - .2, x + .2, G, G + .32, zf - .2, zf + .2, 'kesme', .8, .3, skip='u', foot=.04); beam(m, x - .42, x + .42, H - .2, H - .06, zf - .12, zf + .12, 'kiris', skip='b')
        beam(m, -4.24, 0, H - .06, H + .16, zf - .16, zf + .2, 'kiris', skip='r'); beam(m, 0, 4.24, H - .06, H + .16, zf - .16, zf + .2, 'kiris', skip='l')
        m.quad([(-3.95, H, -1.3), (3.95, H, -1.3), (3.95, G, -1.3), (-3.95, G, -1.3)], 'koyu')          # the dark back of the stalls, straw in them
        for a, b in zip(X, X[1:]):
            m.quad([(a, G + .7, -.9), (b, G + .7, -.9), (b, G + .3, zf - .1), (a, G + .3, zf - .1)], 'saman'); card(m, a + .16, b - .16, G + .06, G + 1.08, zf + .05, 'kapak', .1); m.quad([(b - .16, G + 1.08, zf - .05), (a + .16, G + 1.08, zf - .05), (a + .16, G + .06, zf - .05), (b - .16, G + .06, zf - .05)], 'kapak')
        for x in X[1:-1]: beam(m, x - .06, x + .06, G, G + 1.25, -1.3, zf - .1, 'odun', skip='bfu')
        # the vault
        zc = (zf + zb) / 2; D0, Y = 2.86, 2.25; n = 9; T = [np.pi / 2 * (1 - i / n) for i in range(n + 1)]; prof = [(D0 * max(0, np.cos(t)) ** .82, H + .06 + Y * np.sin(t) ** .92) for t in T]; k = [(Y - (y - H - .06)) * .87 + z * .5 for z, y in prof]; k = [q / k[-1] for q in k]
        for side in (0, 1):
            o = Mesh(m.at); o.w = lambda p: .06 * np.sin(np.pi * min(1., max(0., (H + .06 + Y - p[1]) / Y)) * .8)
            for i in range(n):
                (z0, y0), (z1, y1) = prof[i], prof[i + 1]
                for a, b, nm, u0, u1 in ((-4.42, -3.72, 'kece', 0, 1), (-3.72, 0, 'tonoz', 0, .5), (0, 3.72, 'tonoz', .5, 1), (3.72, 4.42, 'kece', 1, 0)): v = (k[i], k[i + 1]) if nm == 'tonoz' else (i % 2, 1 - i % 2); o.quad([(a, y0, z0), (b, y0, z0), (b, y1, z1), (a, y1, z1)], nm, [(u0, v[0]), (u1, v[0]), (u1, v[1]), (u0, v[1])])
                for s in (1, -1): q = [(s * 4.42, y0, z0), (s * 4.42, y1, z1), (s * 4.42, y1 - .12, z1 * .95), (s * 4.42, y0 - .12, z0 * .95)]; o.quad(q if s < 0 else [q[1], q[0], q[3], q[2]], 'kece', [(0, 0), (.4, 0), (.4, .2), (0, .2)])
                for s in (1, -1): q = [(s * 4.08, y0 - .1, z0 * .96), (s * 4.08, y1 - .1, z1 * .96), (s * 4.08, H, 0)]; t = lambda z, y: (min(1, .5 + z / 6), min(1, max(0, 1 - (y - H) / 2.4))); w = [t(z0, y0), t(z1, y1), t(0, H)]; o.tri(q if s < 0 else [q[0], q[2], q[1]], 'siva', w if s < 0 else [w[0], w[2], w[1]])
                o.quad([(4.42, y0 - .1, z0 * .96), (-4.42, y0 - .1, z0 * .96), (-4.42, y1 - .1, z1 * .96), (4.42, y1 - .1, z1 * .96)], 'koyu')
            z, y = prof[-1]; o.quad([(-4.42, y, z), (4.42, y, z), (4.42, y - .12, z), (-4.42, y - .12, z)], 'kece', [(0, .8), (1, .8), (1, 1), (0, 1)])
            for a, b in ((-4.45, -1.5), (-1.5, 1.5), (1.5, 4.45)): pole(o, (a, y + .22, z + .02), (b, y + .22, z + .02), .045, 'ip2', 4, along='u') if 0 else None
            m.join(o, (lambda g: lambda p: shift(0, 0, zc)(g(p)))(turn(side * 2)))
        for s in (1, -1): beam(m, *sorted((s * 4.0, s * 4.2)), H, H + Y, zc - .1, zc + .1, 'direk', skip='tu')
        y = H + .02 + Y; [beam(m, a, b, y, y + .2, zc - .12, zc + .12, 'kiris', skip='u') for a, b in ((-4.6, -1.5), (-1.5, 1.5), (1.5, 4.6))]
        for s in (1, -1): [pole(m, (s * 4.5, y - .35, zc - q * .45), (s * 4.62, y + .75, zc + q * .32), .07, 'odun', 5, caps='b') for q in (1, -1)]      # (the crossed poles of a yurt's crown on each gable)
        swag(m, -.62, .62 + .0, H - .12, zf + .24, .2, .28, 'kumas', 8, .5)
        # before the doors: trough, hitching rail, bundles of straw, the saddle rack
        pbox(m, -3.0, -1.6, G, G + .42, 2.0, 2.62, 'kesme', 1.4, .44, skip='u', foot=-.05, top='su'); [beam(m, a, b, G + .34, G + .47, c, d, 'kesme', skip='u') for a, b, c, d in ((-3.04, -1.56, 2.54, 2.66), (-3.04, -1.56, 1.96, 2.08), (-3.04, -2.92, 2.08, 2.54), (-1.68, -1.56, 2.08, 2.54))]
        for x in (-4.0, -2.9): beam(m, x - .09, x + .09, G, G + 1.0, 3.2, 3.38, 'direk', skip='u')
        pole(m, (-4.25, G + .86, 3.29), (-2.6, G + .86, 3.29), .07, 'odun', 5, caps='ab')
        for x, z, a in ((1.95, 2.0, .3), (2.6, 2.45, -.2), (2.2, 2.35, .1)): h = G + .27 if a != .1 else G + .7; c, d = np.cos(a) * .42, np.sin(a) * .42; pole(m, (x - c, h, z + d), (x + c, h, z - d), .27, 'saman', 7, caps='ab', along='u')
        for x in (3.15, 4.05): [pole(m, (x, G, 2.9 + s * .3), (x, G + .85, 2.9), .05, 'odun', 4) for s in (1, -1)]
        pole(m, (3.0, G + .86, 2.9), (4.2, G + .86, 2.9), .08, 'odun', 5, caps='ab')
        for x in (3.3, 3.85):
            lathe_x(m, x - .2, x + .2, G + .86, 2.9, .17, 'deri'); [beam(m, x - .1, x + .1, G + .42, G + .84, 2.9 + s * .17 - .02, 2.9 + s * .17 + .02, 'deri') for s in (1, -1)]; beam(m, x - .22, x - .16, G + .95, G + 1.14, 2.8, 3.0, 'deri', skip='u')
        return m
    m = Mesh(A); G = .14; ev = {1: m}; base(m, 4.35, G, 0); E, R = 1.85, 2.95; c = -1.9; [dik(m, x, c + q * 1.7, G, E, .11, 0) for x in (-3.6, -1.2, 1.2, 3.6) for q in (1, -1)]; [kiris(m, (-3.9, E + .06, c + q * 1.7), (3.9, E + .06, c + q * 1.7), .09) for q in (1, -1)]; kiris(m, (-3.95, R - .06, c), (3.95, R - .06, c), .09); [beam(m, x - .09, x + .09, E, R - .1, c - .09, c + .09, 'kalas', skip='u') for x in (-3.6, 3.6)]
    cadirdam(m, 4.0, 2.15, E, R + .02, 'deri', 'deri', (0, c), 4, .08, amp=.06); cit(m, (-3.6, c - 1.7), (3.6, c - 1.7), G, 1.1, 'dal'); [cit(m, (x, c - 1.6), (x, c + 1.6), G, .9, 'dal', 1.6) for x in (-1.2, 1.2)]; [cit(m, p, q, G, .8, 'dal') for p, q in (((-4.1, 0.2), (-4.1, 3.9)), ((4.1, .2), (4.1, 3.9)), ((-4.1, 3.9), (-1.1, 3.9)), ((1.1, 3.9), (4.1, 3.9)))]
    pbox(m, -3.2, -1.7, G, G + .42, 1.6, 2.2, 'tahta', 1.4, .44, skip='u', foot=-.05, top='su'); [pole(m, (x - .4, G + h, z), (x + .4, G + h, z + .1), .26, 'saman', 7, caps='ab', along='u') for x, z, h in ((2.0, 1.5, .26), (2.5, 2.1, .26), (2.2, 1.8, .7))]; [pole(m, (x, G, 2.9), (x, G + .9, 2.9), .08, 'kabuk', 6, caps='b', cap='kesit') for x in (.6, 1.9)]; pole(m, (.4, G + .82, 2.9), (2.1, G + .82, 2.9), .06, 'kabuk', 6, caps='ab', cap='kesit', along='u')
    Mesh.alias = dict(tonoz='kecerenk', kece='kecerenk'); ev[2] = tam(); Mesh.alias = {}; ev[3] = tam(); m = ev[4] = tam()
    [alem(m, x, 5.0, -1.55, 1.1) for x in (-3.0, 3.0)]; [flama(m, x, 2.72, 1.22, .55, 1.0, 'mavi', 0) for x in (-3.35, 3.35)]
    return im, {'stable': ev}
def lathe_x(o, x0, x1, y, z, r, name):   # the upper half of a round thing lying along x
    for i in range(4): a, b = np.pi * i / 4, np.pi * (i + 1) / 4; P = lambda x, t: (x, y + r * np.sin(t), z + r * np.cos(t)); o.quad([P(x0, b), P(x1, b), P(x1, a), P(x0, a)], name); [o.tri([(x, y, z), P(x, b), P(x, a)] if s > 0 else [(x, y, z), P(x, a), P(x, b)], name, [(.5, .5)] * 3) for x, s in ((x1, 1), (x0, -1))]

# ---------- blacksmith: the great clay furnace of Ergenekon, a working shelter leaning on it ----------
def blacksmith():
    A = Atlas(SRC, size=(1024, 1024)); family(A); f = D + 'blacksmith'
    Yc = [237, 262, 290, 330, 376, 420, 470, 520, 570, 624]; Rr = [97, 98, 104, 122, 143, 150, 160, 166, 167, 164]; Rk = [66, 74, 86, 102, 119, 134, 147, 157, 164, 166]      # (as drawn / as built: a tapering kiln, not a barrel)
    A.warp('ocak', f, lambda u, v: (347 + np.interp(v, np.linspace(0, 1, 10), Rr) * np.sin(np.radians(-62 + 60 * u)), np.interp(v, np.linspace(0, 1, 10), Yc) - .2 * np.interp(v, np.linspace(0, 1, 10), Rr) * (1 - np.cos(np.radians(-62 + 60 * u)))), 190, 420)
    A.cut('agiz', f, (335, 556, 479, 660), 210, 160); A.cut('lav', f, [(414, 686), (428, 685), (488, 716), (474, 722)], 24, 70); A.cut('kece', f, [(556, 319), (942, 347), (842, 497), (433, 463)], 420, 230); A.cut('halka', f, (180, 632, 330, 680), 200, 70, even); A.cut('kutuk', f, (614, 710, 690, 750), 80, 46); A.cut('fici', f, (695, 742, 775, 782), 90, 50); A.cut('komur', f, [(262, 672), (298, 660), (302, 668), (266, 684)], 60, 20); A.cut('cevher', f, (122, 650, 150, 680), 50, 50); A.cut('korük', f, [(640, 590), (700, 575), (704, 630), (640, 636)], 90, 70)
    A.flat('su', (84, 120, 130)); A.flat('kor', (150, 44, 14)); A.flat('kara', (44, 40, 40))
    kit(A); plain(A, 'mavi', (58, 88, 176), 40, 30, 10, 3); plain(A, 'kil', (176, 108, 72), 90, 100, 18, 4, 14); A.items = list({n: (n, q) for n, q in A.items}.values()); boyali(A, 'blacksmith'); im = A.pack()
    def tam():
        m = Mesh(A); G = .4
        zemin(m, -3.46, 3.46, -3.34, 3.14, G, seed=5); basamak(m, .9, .2, 3.1, 3.42, -.6)
        # the furnace
        cx, cz = -1.42, -.95; n = 20; H = [3.95, 3.7, 3.42, 3.0, 2.52, 2.1, 1.6, 1.12, .72, .3]; S = .0106; P = lambda i, r, y: (cx + r * np.sin(2 * np.pi * i / n), y, cz + r * np.cos(2 * np.pi * i / n))
        def q(i): j = (i + .0) % 10; return j / 5 if j <= 5 else 2 - j / 5
        for j in range(9):
            for i in range(n): u0, u1 = q(i), (q(i + 1) if (i + 1) % 10 else (0 if i % 10 >= 5 else 1)); m.quad([P(i, Rk[j] * S, G + .75 + H[j] - .3), P(i + 1, Rk[j] * S, G + .75 + H[j] - .3), P(i + 1, Rk[j + 1] * S, G + .75 + H[j + 1] - .3), P(i, Rk[j + 1] * S, G + .75 + H[j + 1] - .3)], 'ocak', [(u0, j / 9), (u1, j / 9), (u1, (j + 1) / 9), (u0, (j + 1) / 9)])
        yt = G + .75 + 3.65; r = 67 * S
        for i in range(n): m.quad([P(i, r - .2, yt + .02), P(i + 1, r - .2, yt + .02), P(i + 1, r, yt), P(i, r, yt)], 'kara'); m.quad([P(i + 1, r - .2, yt + .02), P(i, r - .2, yt + .02), P(i, r - .25, yt - .8), P(i + 1, r - .25, yt - .8)], 'kara'); m.tri([(cx, yt - .8, cz), P(i + 1, r - .24, yt - .8), P(i, r - .24, yt - .8)], 'kor', [(.5, .5)] * 3)
        for y, rr in ((G + .75 + 3.42, 73),):                 # an iron hoop round the neck
            for i in range(n): a, b = rr * S + .05, rr * S + .06; m.quad([P(i, a, y + .1), P(i + 1, a, y + .1), P(i + 1, b, y - .1), P(i, b, y - .1)], 'kara'); m.quad([P(i, a - .08, y + .1), P(i + 1, a - .08, y + .1), P(i + 1, a, y + .1), P(i, a, y + .1)], 'kara')
        for i in range(n): r0, r1 = 1.92, 2.0; k = i % 5; m.quad([P(i, r0, G + .78), P(i + 1, r0, G + .78), P(i + 1, r1, G), P(i, r1, G)], 'halka', [(k / 5, 0), ((k + 1) / 5, 0), ((k + 1) / 5, 1), (k / 5, 1)]); m.quad([P(i, 1.6, G + .8), P(i + 1, 1.6, G + .8), P(i + 1, r0, G + .78), P(i, r0, G + .78)], 'halka', [(k / 5, .1), ((k + 1) / 5, .1), ((k + 1) / 5, .35), (k / 5, .35)])
        # its mouth: an arch of stones with the fire in it, the iron runs out into a mould
        o = Mesh(m.at); w, h = .82, 1.42; E = [(-w, 0), (w, 0), (w, .55)] + [(w * np.cos(t), .55 + (h - .55) * np.sin(t)) for t in np.linspace(0, np.pi, 9)[1:-1]] + [(-w, .55)]; t = lambda p: (.5 + p[0] / w * .49, 1 - p[1] / h * .98)
        for i in range(1, len(E) - 1): a, b, c = E[0], E[i], E[i + 1]; o.tri([(*a, .0), (*c, .0), (*b, .0)], 'agiz', [t(a), t(c), t(b)])
        for a, b in zip(E[1:], E[2:]): o.quad([(*b, 0), (*a, 0), (*a, -.9), (*b, -.9)][::-1], 'halka', [(0, 0), (0, .4), (.3, .4), (.3, 0)])
        mz = cz + 2.12; m.join(o, shift(cx + .15, G, mz)); x = cx + .3
        beam(m, x - .3, x + .3, G, G + .16, mz, mz + 1.5, 'halka', skip='ub', uv=(0, .1, .6, .5)); m.quad([(x - .13, G + .175, mz - .02), (x + .13, G + .175, mz - .02), (x + .13, G + .175, mz + 1.4), (x - .13, G + .175, mz + 1.4)], 'lav')
        [beam(m, *sorted((x + s * .16, x + s * .3)), G + .16, G + .27, mz, mz + 1.5, 'halka', skip='ub', uv=(0, .1, .5, .4)) for s in (1, -1)]; beam(m, x - .16, x + .16, G + .16, G + .27, mz + 1.4, mz + 1.5, 'halka', skip='u', uv=(0, .1, .3, .4))
        # ore and charcoal
        for a, b, q_, y in ((-3.0, 1.9, .34, 0), (-2.55, 2.25, .24, 0), (-3.1, 2.45, .2, 0), (-2.75, 1.45, .26, 0), (-2.85, 1.95, .24, .36)): ball(m, a, G + q_ * .75 + y, b, q_, 'cevher', 5, 3)
        for i, (z, y) in enumerate(((2.35, .1), (2.55, .1), (2.75, .1), (2.45, .27), (2.65, .27), (2.55, .44))): pole(m, (-2.35, G + y, z), (-1.65, G + y, z + .06), .1, 'komur', 5, caps='ab', along='u')
        # the shelter: turned posts in front, taller ones behind, the grey felt on it
        for x in (.86, 3.12): post(m, x, 2.3, G, 2.62, .95); beam(m, x - .13, x + .13, G, 3.56, -2.23, -1.97, 'direk', skip='tu'); o = Mesh(m.at); pole(o, (x, 2.68, 2.55), (x, 3.62, -2.35), .09, 'odun', 4, caps='ab'); m.join(o, lambda p: p)
        beam(m, .5, 3.4, 2.62, 2.84, 2.18, 2.42, 'kiris'); beam(m, .5, 3.4, 3.42, 3.62, -2.22, -1.98, 'kiris'); cloth(m, lambda u, v: (.38 + 3.12 * u, 4.02 - 1.0 * v - .13 * np.sin(np.pi * v) - .07 * np.sin(np.pi * u), -2.5 + 5.25 * v), 4, 4, 'kece'); swag(m, 1.25, 2.7, 2.6, 2.46, .2, .3, 'kumas', 8, .5)
        # anvil on its log, tub, bellows, tool rack
        lathe(m, 1.75, 1.35, [(.0, G + .52), (.34, G + .52), (.37, G)], 9, 'kutuk', lambda i, j, e: ((i % 4 + e) / 4, (0, .15, 1)[j])); beam(m, 1.6, 1.9, G + .52, G + .62, 1.22, 1.48, 'demir', skip='u'); beam(m, 1.67, 1.83, G + .62, G + .76, 1.27, 1.43, 'demir', skip='tu'); beam(m, 1.48, 2.02, G + .76, G + .93, 1.22, 1.48, 'demir'); pole(m, (1.5, G + .85, 1.35), (1.14, G + .9, 1.35), .1, 'demir', 5, r1=.015)
        lathe(m, 2.75, 1.4, [(.34, G + .5), (.36, G + .5), (.32, G)], 9, 'fici', lambda i, j, e: ((i % 4 + e) / 4, (0, .05, 1)[j])); disc(m, (2.75, G + .44, 1.4), (0, 1, 0), .34, 'su', 9)
        o = Mesh(m.at); [o.quad(q_, 'korük') for q_ in ([(-.42, .75, -.5), (.42, .75, -.5), (.1, .5, .55), (-.1, .5, .55)], [(.42, .75, -.5), (-.42, .75, -.5), (-.42, .15, -.5), (.42, .15, -.5)], [(-.42, .75, -.5), (-.1, .5, .55), (-.1, .32, .55), (-.42, .15, -.5)], [(.1, .5, .55), (.42, .75, -.5), (.42, .15, -.5), (.1, .32, .55)])]; pole(o, (0, .41, .5), (0, .36, .95), .07, 'demir', 5); [pole(o, (s * .15, .72, -.5), (s * .15, .86, -.95), .04, 'odun', 4) for s in (1, -1)]; g = np.cos(-1.9), np.sin(-1.9); m.join(o, lambda p: (1.45 + p[0] * g[0] + p[2] * g[1], G + p[1], -.75 - p[0] * g[1] + p[2] * g[0]))
        for x in (1.7, 3.0): beam(m, x - .06, x + .06, G, G + 1.3, -1.36, -1.24, 'odun', skip='u')
        beam(m, 1.6, 3.1, G + 1.08, G + 1.2, -1.36, -1.24, 'odun'); [beam(m, x - .03, x + .03, G + .35, G + 1.05, -1.22, -1.19, 'demir') for x in (1.95, 2.15, 2.6, 2.75)]; beam(m, 2.3, 2.46, G + .86, G + .98, -1.24, -1.1, 'demir'); beam(m, 2.355, 2.405, G + .35, G + .9, -1.2, -1.15, 'odun')
        return m
    m = Mesh(A); G = .14; ev = {1: m}; base(m, 3.35, G, 0); kiln(m, -1.35, -.7, G, 1.05, 2.2); o = Mesh(A); w, h = .36, .7; E = [(-w, 0), (w, 0)] + [(w * np.cos(t), h - w + w * np.sin(t)) for t in np.linspace(0, np.pi, 7)]; [o.tri([(*E[0], 0), (*E[i + 1], 0), (*E[i], 0)], 'kor', [(.5, .5)] * 3) for i in range(1, len(E) - 1)]; Q = [(p[0] * 1.45, p[1] * 1.2) for p in E]
    for i in range(1, len(E) - 1): o.quad([(*Q[i + 1], .06), (*Q[i], .06), (*E[i], .06), (*E[i + 1], .06)], 'kirec'); o.quad([(*Q[i], .06), (*Q[i + 1], .06), (*Q[i + 1], -.5), (*Q[i], -.5)], 'kirec')
    m.join(o, shift(-1.35, G + .3, .6)); X0, X1, Z0, Z1 = .5, 3.0, -1.7, 1.2; [dik(m, u, v, G, G + q, .08, 0, 0) for u, v, q in ((X0, Z0, 2.4), (X1, Z0, 2.4), (X0, Z1, 1.9), (X1, Z1, 1.9))]; m.w = lambda p: .06; cloth(m, lambda u, v: (X0 - .15 + (X1 - X0 + .3) * u, G + 2.46 - .5 * v - .12 * np.sin(np.pi * v), Z0 - .15 + (Z1 - Z0 + .3) * v), 4, 4, 'deri'); m.w = None
    x, z = 1.7, .5; pole(m, (x, G, z), (x, G + .5, z), .32, 'kabuk', 9, caps='b', cap='kesit'); beam(m, x - .28, x + .28, G + .5, G + .7, z - .13, z + .13, 'demirr'); kupa(m, 2.6, G, .8, .28, .42, 'kalas'); [cevher(m, a, G, b, q, i + 3) for i, (a, b, q) in enumerate(((-2.8, 1.5, .34), (-2.4, 1.95, .26), (-2.95, 2.1, .24)))]; [pole(m, (a, G + h, 2.1), (a + .9, G + h, 2.15), .1, 'kabuk', 6, caps='ab', cap='kesit', along='u') for a, h in ((-.3, .1), (-.3, .28), (-.32, .46))]
    Mesh.alias = dict(kece='kecerenk'); ev[2] = tam(); Mesh.alias = {}; ev[3] = tam(); m = ev[4] = tam()
    [alem(m, x, 3.72, -2.4, .9) for x in (.55, 3.35)]; flama(m, 3.3, 3.2, 2.72, .55, 1.0, 'mavi', 0) if 0 else None
    return im, {'blacksmith': ev}

# ---------- round tents: the drawn front half unrolled, wrapped round (the door side drawn once, the rest there and back) ----------
def shell(A, name, f, cx, e, prof, door, w=440, h=230, fix=None, k=.975):   # prof: rings of the drawing from the top down (half width, height of the ring's middle); e: how flat a ring looks; door: at how many degrees right of the middle the door is drawn
    q = np.array(prof, float); s = np.r_[0, np.cumsum(np.hypot(np.diff(q[:, 0]), np.diff(q[:, 1])))]; s /= s[-1]
    def at(U, V): t = np.radians(door - 112.5 + 135 * U); R = np.interp(V, s, q[:, 0]) * k; return cx + R * np.sin(t), np.interp(V, s, q[:, 1]) + e * R * np.cos(t)
    A.warp(name, f, at, w, h, fix); return s
def wrap(o, name, s, R3, x=0., z=0., a0=0., n=24, sk=1.):   # R3: (radius, height) of the same rings; a0: where the door looks (turns); sk: depth / width
    P = lambda i, j: (lambda t: (x + R3[j][0] * np.sin(t), R3[j][1], z + R3[j][0] * np.cos(t) * sk))(2 * np.pi * ((i - n / 16) / n + a0)); q = n // 8
    for i in range(n):
        if i < q: a, b = 6 + i * 3 / q, 6 + (i + 1) * 3 / q
        else:
            g = 6 / (n // 4); k = (n - 1 - i) % (n // 2); a, b = (6 - (k + 1) * g, 6 - k * g) if k < n // 4 else ((k - n // 4 + 1) * g, (k - n // 4) * g)
        for j in range(len(R3) - 1): o.quad([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], name, [(a / 9, s[j]), (b / 9, s[j]), (b / 9, s[j + 1]), (a / 9, s[j + 1])])
def rings(prof, k, foot, e, up=1., y0=0.): return [(r * k, y0 + (foot - y) * k / np.sqrt(1 - e * e) * up) for r, y in prof]   # the drawing's rings in tiles
def crown(A, name, f, cx, cy, rx, ry, size=80): A.warp(name, f, lambda U, V: (cx + rx * (2 * U - 1), cy + ry * (2 * V - 1)), size, size)   # a smoke ring seen from above
def crowned(o, name, x, y, z, r, n=12, up=.1):   # it laid on the roof: a low cone
    P = lambda i: (x + r * np.sin(2 * np.pi * i / n), y, z + r * np.cos(2 * np.pi * i / n)); T = lambda i: (.5 + .49 * np.sin(2 * np.pi * i / n), .5 + .49 * np.cos(2 * np.pi * i / n))
    for i in range(n): o.tri([(x, y + up, z), P(i + 1), P(i)], name, [(.5, .5), T(i + 1), T(i)])
def nogrey(p, rgb=(44, 32, 25)):   # the drawing's grey ground seen through an open tent: dark inside
    a = np.asarray(p, float); g = (a.max(2) - a.min(2) < 24) & (a.mean(2) > 95); g = np.asarray(Image.fromarray((g * 255).astype('uint8')).filter(ImageFilter.MaxFilter(5))) > 127; a = a.copy(); a[g] = rgb; return Image.fromarray(a.astype('uint8')).filter(ImageFilter.GaussianBlur(.4))
def warm(p, k=(.96, .925, .86)): return Image.fromarray((np.asarray(p, float) * np.array(k)).clip(0, 255).astype('uint8'))   # natural wool, not a white that dazzles
def nosky(p):   # the drawing's grey ground caught at the edge of a round body: the felt beside it goes on over it
    a = np.asarray(p, float); g = (a.max(2) - a.min(2) < 13) & (a.mean(2) > 150); g = np.asarray(Image.fromarray((g * 255).astype('uint8')).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(13))) > 127; W = a.shape[1]; o = a.copy(); X = np.arange(W); last = None
    for y in list(range(a.shape[0]))[::-1]:
        v = np.where(~g[y])[0]
        if len(v) < W * .25:
            if last is not None: o[y] = last
            continue
        n = v[np.abs(X[:, None] - v[None]).argmin(1)]; m = np.clip(2 * n - X, 0, W - 1); m = np.where(g[y][m], n, m); o[y] = np.where(g[y][:, None], a[y][m], a[y]); last = o[y]
    q = Image.fromarray(o.astype('uint8')); return Image.composite(q.filter(ImageFilter.GaussianBlur(1.2)), q, Image.fromarray((g * 255).astype('uint8')))
def over(p, x0, x1, y0, y1, dx, e=7):   # a painted thing that is modelled now: covered with the same height of the piece dx to the side
    w, h = p.size; m = Image.new('L', (w, h), 0); m.paste(255, tuple(int(q) for q in (x0 * w, y0 * h, x1 * w, y1 * h))); q = Image.new('RGB', (w, h)); q.paste(p, (int(-dx * w), 0)); return Image.composite(q, p, m.filter(ImageFilter.GaussianBlur(e / 2)))
def felt(m, y0, y1, amp, free=None):   # the wind in a tent's cloth: nothing at the foot and the top, most in between; free(p): 0 where something stiff stands (the door)
    return lambda p: amp * max(0., np.sin(np.pi * min(1, max(0, (p[1] - y0) / (y1 - y0))))) * (free(p) if free else 1.)
def fourroof(o, name, prof, V, x=0., z=0., kz=1., hem=.12):   # a four-sided bulging roof; prof: (half width, height) of its rows from the top down, V: their places in the piece; the piece shows one side from its near corner to its far one
    for f in range(4):
        q = Mesh(o.at); q.w = None; g = (lambda u: 1 - u) if f % 2 else (lambda u: u); n = 2
        for i in range(n):
            u0, u1 = i / n, (i + 1) / n; X = lambda j, u: (prof[j][0] * (2 * u - 1), prof[j][1], prof[j][0])
            for j in range(len(prof) - 1): q.quad([X(j, u0), X(j, u1), X(j + 1, u1), X(j + 1, u0)], name, [(g(u0), V[j]), (g(u1), V[j]), (g(u1), V[j + 1]), (g(u0), V[j + 1])])
            a, b = X(-1, u0), X(-1, u1); dn = lambda p: (p[0] * .985, p[1] - hem, p[2] * .985); q.quad([a, b, dn(b), dn(a)], name, [(g(u0), .93), (g(u1), .93), (g(u1), 1), (g(u0), 1)])
        w = prof[-1][0] * .985; y = prof[-1][1] - hem; q.quad([(-w, y, w), (w, y, w), (0, y, 0), (0, y, 0)], 'koyu'); o.join(q, (lambda t: lambda p: (lambda a: (a[0] + x, a[1], a[2] * kz + z))(t(p)))(turn(f)))

# ---------- house: the home of one family from a hide tent to a small house, always on the same square ----------
def house():
    A = Atlas(SRC); f = D + 'house'; ev = {}
    a0 = [(16, 118), (45, 160), (78, 205), (108, 245), (135, 285)]; s0 = shell(A, 'deri', f, 237, .33, a0, 28, 420, 220, nogrey)
    a1 = [(49, 121), (98, 146), (128, 164), (141, 182), (144, 200), (144, 245), (146, 292)]; s1 = shell(A, 'yurt1', f, 771, .33, a1, 31, 420, 220, warm); crown(A, 'tac1', f, 771, 121, 49, 16)
    a2 = [(66, 374), (118, 398), (150, 415), (172, 433), (183, 455), (184, 480), (184, 520), (186, 561)]; s2 = shell(A, 'yurt2', f, 510, .32, a2, 30, 560, 280, warm); crown(A, 'tac2', f, 511, 374, 66, 21)
    A.warp('dosek', f, lambda U, V: (510 + (190 + 23 * V) * np.sin(np.radians(-68 + 72 * U)), 568 + .32 * (190 + 23 * V) * np.cos(np.radians(-68 + 72 * U))), 240, 30)
    V3 = [0, .25, .5, .75, .9, 1]; L = np.array([(260, 690), (246, 709), (233, 739), (225, 772), (221, 796), (218, 816)], float).T; R = np.array([(264, 690), (310, 701), (352, 719), (392, 742), (414, 757), (436, 772)], float).T
    A.warp('cati3', f, lambda U, V: tuple(np.interp(V, V3, L[k]) * (1 - U) + np.interp(V, V3, R[k]) * U for k in (0, 1)), 300, 230)
    L4 = np.array([(733, 700), (722, 716), (712, 743), (702, 773), (695, 797), (691, 812)], float).T; R4 = np.array([(738, 700), (765, 711), (795, 727), (835, 747), (866, 760), (893, 767)], float).T
    A.warp('cati4', f, lambda U, V: tuple(np.interp(V, V3, L4[k]) * (1 - U) + np.interp(V, V3, R4[k]) * U for k in (0, 1)), 320, 240)
    A.cut('sacak', f, [(735, 800), (895, 770), (915, 800), (765, 828)], 160, 60); A.cut('siva', f, [(108, 812), (210, 842), (210, 920), (108, 878)], 200, 150); A.cut('tas', f, [(104, 886), (203, 927), (203, 955), (104, 906)], 260, 70); A.cut('direk', f, [(214, 847), (238, 844), (238, 922), (214, 927)], 40, 150); A.cut('kose', f, (206, 929, 236, 957), 44, 40)
    A.cut('kapi', f, [(305, 851), (351, 840), (351, 925), (305, 939)], 110, 190); A.cut('dikme', f, [(293, 860), (302, 858), (302, 940), (293, 944)], 22, 160); A.cut('kumas', f, (312, 841, 336, 847), 48, 16); A.cut('torna', f, (748, 840, 766, 925), 44, 200); A.cut('tahta', f, [(770, 925), (850, 901), (886, 918), (806, 942)], 120, 70)
    A.cut('altin', D + 'castle', (280, 541, 312, 550), 40, 14); A.cut('maden', D + 'castle', (293, 512, 308, 527), 24, 24); A.cut('cakil', f, (314, 327, 330, 336), 20, 16); A.flat('koyu', (38, 26, 20)); A.flat('odun', (122, 82, 50)); A.flat('kesik', (196, 146, 96)); A.flat('kul', (58, 50, 46)); A.flat('kor', (196, 84, 26))
    im = A.pack(); door = lambda w: (lambda p: 0. if p[2] > .6 and abs(p[0]) < w else 1.)
    # age 0: hides over poles, a fire before it
    m = ev[0] = Mesh(A); k = 1.52 / 135; R3 = rings(a0, k, 285, .33, 1.18); m.w = lambda p: .06 * max(0, 1 - p[1] / 2.3) * (1 if p[2] < .5 or abs(p[0]) > .75 else 0); wrap(m, 'deri', s0, R3, 0, -.18); m.w = None; top = R3[0][1]
    disc(m, (0, top - .06, -.18), (0, 1, 0), R3[0][0] * .95, 'koyu', 8)
    for i in range(6): t = 2 * np.pi * (i + .3) / 6; c, n = np.cos(t), np.sin(t); pole(m, (.16 * n, top - .25, -.18 + .16 * c), (-.34 * n, top + .62 + .1 * (i % 3), -.18 - .34 * c), .045, 'odun', 4, caps='b', cap='kesik')
    pole(m, (0, top - .1, -.18), (0, top + .06, -.18), .16, 'kesik', 7, caps='b')
    for i in range(7): t = 2 * np.pi * i / 7; ball(m, 1.18 + .27 * np.sin(t), .05, 1.52 + .27 * np.cos(t), .1, 'cakil', 4, 2)
    disc(m, (1.18, .03, 1.52), (0, 1, 0), .24, 'kul', 6); [pole(m, (1.18 + .2 * np.sin(t), .04, 1.52 + .2 * np.cos(t)), (1.18 - .03 * np.sin(t), .24, 1.52 - .03 * np.cos(t)), .035, 'odun', 3) for t in (0, 2.1, 4.2)]; disc(m, (1.18, .08, 1.52), (0, 1, 0), .1, 'kor', 5)
    # age 1: a small yurt of plain felt
    m = ev[1] = Mesh(A); k = 1.56 / 146; R3 = rings(a1, k, 292, .33, 1.12); m.w = felt(m, .1, R3[0][1], .04, door(.55)); wrap(m, 'yurt1', s1, R3); m.w = None; crowned(m, 'tac1', 0, R3[0][1] - .02, 0, R3[0][0] + .02, up=.12)
    # age 2: a bigger, sewn one on a plank floor
    m = ev[2] = Mesh(A); k = 1.56 / 186; G = .24; R3 = rings(a2, k, 561, .32, 1.28, G); m.w = felt(m, G + .1, R3[0][1], .04, door(.6)); wrap(m, 'yurt2', s2, R3); m.w = None; crowned(m, 'tac2', 0, R3[0][1] - .02, 0, R3[0][0] + .02, up=.16)
    n = 20
    for i in range(n):
        P = lambda j, r_, y: (r_ * np.sin(2 * np.pi * j / n), y, r_ * np.cos(2 * np.pi * j / n)); u = (0, .5, 1, .5)[i % 4], (.5, 1, .5, 0)[i % 4]; m.quad([P(i, 1.52, G), P(i + 1, 1.52, G), P(i + 1, 1.88, G), P(i, 1.88, G)], 'dosek', [(u[0], 0), (u[1], 0), (u[1], 1), (u[0], 1)]); m.quad([P(i, 1.88, G), P(i + 1, 1.88, G), P(i + 1, 1.86, G - .1), P(i, 1.86, G - .1)], 'odun'); m.quad([P(i, 1.74, G - .08), P(i + 1, 1.74, G - .08), P(i + 1, 1.72, 0), P(i, 1.72, 0)], 'koyu')
        if i % 2: x, z = 1.8 * np.sin(2 * np.pi * i / n), 1.8 * np.cos(2 * np.pi * i / n); beam(m, x - .06, x + .06, 0, G - .06, z - .06, z + .06, 'odun', skip='tu')
    for i, (z, y) in enumerate(((.0, .08), (.17, .08), (.34, .08), (.085, .22), (.255, .22))): pole(m, (1.42, y, 1.38 + z), (1.86, y, 1.24 + z), .085, 'odun', 6, caps='ab', cap='kesik')
    # age 3: a small house of clay and carved timber under a round felt roof; age 4: the same square with an eagle on the roof, a porch and a golden finial
    def walls(m, w, z0, z1, H, d=.4):
        pbox(m, -w - .06, w + .06, 0, d, z0 - .06, z1 + .06, 'tas', 1.5, .42, skip='u', foot=.03, top='kose', ttw=.6, tth=.6); pbox(m, -w, w, d, H, z0, z1, 'siva', 1.7, 1.3, skip='tu')
        for x in (-w, w):
            for z in (z0, z1): beam(m, x - .12, x + .12, d - .02, H, z - .12, z + .12, 'direk', skip='tu'); pbox(m, x - .17, x + .17, 0, d + .04, z - .17, z + .17, 'kose', .4, .44, skip='u', foot=.03)
        zc, hz = (z0 + z1) / 2, (z1 - z0) / 2
        for g in range(4):
            q = Mesh(m.at); a, b = (w, hz) if g % 2 == 0 else (hz, w)
            for t in (-.62, -.2, .22, .64): beam(q, t * a - .06, t * a + .06, H - .2, H - .06, b - .05, b + .2, 'odun', skip='tb')
            m.join(q, (lambda t: lambda p: (lambda a_: (a_[0], a_[1], a_[2] + zc))(t(p)))(turn(g)))
    def entry(m, z, H, y0=.0, w=.4, sw=True):
        card(m, -w, w, y0, y0 + H, z + .1, 'kapi', .14, sd='t'); [beam(m, *sorted((s * w, s * (w + .13))), y0, y0 + H + .1, z - .04, z + .15, 'dikme', skip='bu') for s in (1, -1)]; beam(m, -w - .24, w + .24, y0 + H + .02, y0 + H + .17, z - .04, z + .17, 'odun', skip='b')
        if sw: m.w = lambda p: .05 * max(0, (y0 + H + .05 - p[1]) / .3); swag(m, -w - .16, w + .16, y0 + H + .1, z + .19, .16, .14, 'kumas', 6, .34); m.w = None
    m = ev[3] = Mesh(A); H = 1.82; walls(m, 1.46, -1.46, 1.46, H); entry(m, 1.5, 1.46); m.w = lambda p: .035 * max(0, 1 - (p[1] - H) / .5); fourroof(m, 'cati3', [(.0, H + 1.05), (.62, H + .96), (1.1, H + .76), (1.5, H + .44), (1.68, H + .23), (1.8, H + .04)], V3); m.w = None
    m = ev[4] = Mesh(A); H = 1.86; G = .22; walls(m, 1.4, -1.66, .86, H, .46); entry(m, .9, 1.44, G, sw=True)
    kz = 1.62 / 1.72; m.w = lambda p: .035 * max(0, 1 - (p[1] - H) / .5); fourroof(m, 'cati4', [(.08, H + 1.32), (.46, H + 1.08), (.92, H + .7), (1.36, H + .33), (1.6, H + .14), (1.74, H + .03)], V3, 0, -.4, .9); m.w = None
    y = H + 1.3; lathe(m, 0, -.4, [(.0, y + .5), (.05, y + .4), (.11, y + .28), (.06, y + .2), (.09, y + .14), (.05, y + .1), (.17, y + .05), (.2, y - .04)], 8, 'maden', lambda i, j, e: (.2 + .3 * (i % 2 + e), (.1, .1, .4, .8, .3, .8, .3, .9)[j]))
    pbox(m, -1.2, 1.2, 0, G, .92, 1.8, 'odun', 1.6, .6, skip='u', top='tahta', ttw=.8, tth=.92, mirror=False); pbox(m, -.5, .5, 0, .11, 1.8, 2.0, 'odun', 1.6, .6, skip='bu', top='tahta', ttw=.8, tth=.4, mirror=False)
    tp = [(8.5, 841), (5.5, 846), (6.5, 852), (4.5, 857), (6, 872), (7, 898), (5, 911), (7, 917), (8.5, 924)]; Y = 1.5
    for s in (1, -1): K = (Y - G) / 83; lathe(m, s * 1.04, 1.64, [(r_ * .0122, G + (924 - y_) * K) for r_, y_ in tp], 6, 'torna', lambda i, j, e: (.5 + .47 * tp[j][0] / 9 * np.sin(2 * np.pi * (i + e + .5) / 6), (tp[j][1] - 840) / 85)); beam(m, *sorted((s * .94, s * 1.14)), H - .16, H - .04, .9, 1.62, 'odun', skip='bu')
    beam(m, -1.26, 1.26, Y - .02, Y + .12, 1.56, 1.72, 'odun', skip='')
    m.w = lambda p: .05 * max(0, (p[2] - 1.) / .85); cloth(m, lambda u, v: (-1.36 + 2.72 * u, H + .12 - .32 * v - .04 * np.sin(np.pi * v), .96 + .9 * v), 3, 2, 'sacak', under='koyu', hem=.08); m.w = None
    return im, {'house': ev}

# (the town centre's first drawing: three white felt domes with golden rams' horns on a stone terrace ----------
def bent(A, name, f, cx, e, prof, a0, a1, w, h, fix=None, k=.985):   # a stretch of a drawn round body between two angles (degrees right of the middle), unrolled; gives back the places of its rings
    q = np.array(prof, float); s = np.r_[0, np.cumsum(np.hypot(np.diff(q[:, 0]), np.diff(q[:, 1])))]; s /= s[-1]
    def at(U, V): t = np.radians(a0 + (a1 - a0) * U); R = np.interp(V, s, q[:, 0]) * k; return cx + R * np.sin(t), np.interp(V, s, q[:, 1]) + e * R * np.cos(t)
    A.warp(name, f, at, w, h, fix); return s
def round_(o, name, s, R3, x=0., z=0., n=20, per=1, off=0., skip=()):   # laid round, `per` sides to a length, every second one mirrored
    P = lambda i, j: (lambda t: (x + R3[j][0] * np.sin(t), R3[j][1], z + R3[j][0] * np.cos(t)))(2 * np.pi * (i + off) / n)
    for i in range(n):
        if i in skip: continue
        q = i // per; a, b = (i % per) / per, (i % per + 1) / per
        if q % 2: a, b = 1 - a, 1 - b
        for j in range(len(R3) - 1): o.quad([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], name, [(a, s[j]), (b, s[j]), (b, s[j + 1]), (a, s[j + 1])])
def standard(m, x, y, z, k=1., hair='kil', top='maden'):   # a horse-tail standard on a thin pole, 3 k high
    pole(m, (x, y, z), (x, y + 2.1 * k, z), .05 * k, 'odun', 5); lathe(m, x, z, [(.07 * k, y + 2.2 * k), (.19 * k, y + 2.0 * k), (.2 * k, y + 1.35 * k), (.04 * k, y + 1.1 * k)], 7, hair, lambda i, j, e: ((i % 2 + e) / 2, (0, .3, .9, 1)[j]))
    lathe(m, x, z, [(.0, y + 2.85 * k), (.07 * k, y + 2.62 * k), (.03 * k, y + 2.46 * k), (.13 * k, y + 2.36 * k), (.15 * k, y + 2.22 * k), (.07 * k, y + 2.17 * k)], 7, top, lambda i, j, e: (.2 + .3 * (i % 2 + e), (.1, .1, .6, .3, .8, 1)[j]))
def hang(m, x0, x1, y0, y1, z, name, uv=(0, 0, 1, 1), n=3, amp=.12, out=0.):   # a cloth hanging from a rod, free below: seen from both sides
    old = m.w; m.w = lambda p: amp * max(0., (y1 - p[1]) / (y1 - y0)) ** 1.3; a, b, c, d = uv
    for i in range(n):
        for j in range(3):
            X = [x0 + (x1 - x0) * (i + q) / n for q in (0, 1)]; Y = [y1 + (y0 - y1) * (j + q) / 3 for q in (0, 1)]; Z = [z + out * (j + q) / 3 for q in (0, 1)]; q = [(X[0], Y[0], Z[0]), (X[1], Y[0], Z[0]), (X[1], Y[1], Z[1]), (X[0], Y[1], Z[1])]
            U = [a + (c - a) * (i + g) / n for g in (0, 1)]; V = [b + (d - b) * (j + g) / 3 for g in (0, 1)]; t = [(U[0], V[0]), (U[1], V[0]), (U[1], V[1]), (U[0], V[1])]; m.quad(q, name, t); m.quad([q[1], q[0], q[3], q[2]], name, [t[1], t[0], t[3], t[2]])
    m.w = old

# ---------- town centre: the khan's tent, grander with every age: hides, sewn felt, three domes with golden suns, the great two-storeyed otağ ----------
def sundisc(A, name, felt, w=250, h=158):   # a golden sun sewn on white felt
    k = 4; im = felt.convert('RGB').resize((w * k, h * k), Image.BICUBIC); c = (w * k / 2, h * k * .5); R = h * k * .2; pt = lambda r, a: (c[0] + r * np.cos(a), c[1] + r * np.sin(a))
    def shape(g):      # eight long flames and eight short ones round a ring and a disc
        q = Image.new('L', im.size); D_ = ImageDraw.Draw(q)
        for i in range(16): a = np.pi * i / 8; L = (2.28, 1.75)[i % 2]; D_.polygon([pt(R * 1.3 - g, a - .15 - g * .0007), pt(R * L + g * 1.6, a), pt(R * 1.3 - g, a + .15 + g * .0007)], fill=255)
        for r0, f in ((R * 1.2 + g, 255), (R * .97 - g, 0), (R * .8 + g, 255)): D_.ellipse([c[0] - r0, c[1] - r0, c[0] + r0, c[1] + r0], fill=f)
        return q
    y, x = np.mgrid[0:h * k, 0:w * k]; t = np.clip(1.12 - (y - c[1]) / (R * 4.6) * .5 - np.hypot(x - c[0], y - c[1]) / (R * 9), .7, 1.3); gold = Image.fromarray((np.array((216, 164, 62))[None, None] * t[..., None]).clip(0, 255).astype('uint8'))
    im = Image.composite(Image.new('RGB', im.size, (120, 78, 34)), im, shape(7)); im = Image.composite(gold, im, shape(0)); A.items.append((name, im.resize((w, h), Image.LANCZOS)))
def tc_cuts(A):   # the drawing of the three white domes (the step of the Ergenekon Age) and what every later step takes from it
    f = D + 'towncenter'; B2, B3 = (430, 160, 624, 238), (26, 484, 164, 752)
    wool = lambda p: warm(p, (.92, .87, .78)); A.cut('tac', f, B2, 230, 93, wool); A.cut('yurt', f, B3, 170, 330, wool); A.cut('kece', f, (638, 330, 702, 392), 80, 80, wool); A.cut('bez', f, (330, 478, 450, 506), 90, 22); A.cut('ip', f, (440, 303, 600, 312), 120, 9); sundisc(A, 'gun', next(q for n, q in A.items if n == 'kece'))
    A.cut('kapi', f, (371, 569, 564, 750), 250, 234); A.cut('direk', f, (603, 582, 640, 688), 40, 116); A.cut('blok', f, (601, 704, 640, 757), 44, 60); A.cut('kiris', f, (396, 520, 560, 541), 170, 22); A.cut('kil', f, (640, 500, 680, 604), 56, 146); A.cut('altin', f, (640, 672, 664, 681), 26, 12)
    A.cut('orme', f, [(690, 698), (820, 703), (820, 744), (690, 742)], 220, 70); A.cut('tas', f, [(752, 773), (950, 727), (950, 793), (752, 862)], 330, 120); A.cut('zemin', f, [(606, 815), (716, 815), (700, 878), (600, 872)], 120, 100); A.cut('basamak', f, (240, 818, 560, 838), 260, 18); A.cut('ornek', f, (268, 736, 296, 758), 30, 26)
    flags(A, 'tasdoseme', (176, 154, 134), 180, 5, 2, 6); A.flat('koyu', (38, 26, 20)); return spot(B2), spot(B3)
def terrace(m, G):   # the stone terrace of the later ages with its worn steps
    P = [(-4.4, 1.9), (-2.35, 3.75), (2.35, 3.75), (4.4, 1.9), (4.4, -2.0), (2.5, -4.35), (-2.5, -4.35), (-4.4, -2.0)]
    for (x0, z0), (x1, z1) in zip(P, P[1:] + P[:1]): panel(m, (x0, G, z0), (x1, G, z1), (x1 * 1.03, 0, z1 * 1.03), (x0 * 1.03, 0, z0 * 1.03), 'duvartas', 1.7, 1.7)
    yuzey(m, P, G, 'ytas', (-4.45, 4.45, -4.45, 4.45), (0, 0)); [basamak(m, 1.95, G * (4 - i) / 4, 3.75 + (i - 1) * .27, 3.75 + i * .27) for i in range(1, 4)]
    for s in (1, -1): beam(m, *sorted((s * 1.95, s * 2.4)), 0, G * 1.08, 3.4, 4.2, 'basamakt', skip='u'); beam(m, *sorted((s * 1.95, s * 2.4)), 0, G * .62, 4.2, 4.6, 'basamakt', skip='bu')
def tc2(A, q2, q3):   # the Ergenekon Age: three white domes, golden suns sewn on the big one
    m = Mesh(A); G = .85; terrace(m, G)
    # a dome: rings [(radius, height)] from the top; each strip says how it is dressed
    n = 24; p = lambda c, i, r, h: (c[0] + r * np.sin(2 * np.pi * i / n), h, c[1] + r * np.cos(2 * np.pi * i / n))
    def ring(c, a, b, name, uv, I=range(n)):
        for i in I: m.quad([p(c, i, *a), p(c, i + 1, *a), p(c, i + 1, *b), p(c, i, *b)], name, [uv(i, 0), uv(i + 1, 0), uv(i + 1, 1), uv(i, 1)])
    flat_ = lambda k=2: (lambda i, v: ((i / k) % 1. if (i / k) % 1. or v is None else 0., v))
    def strip(c, a, b, name, k, v0=0., v1=1.):     # the piece laid round, k sides to a length
        for i in range(n): j = i % k; m.quad([p(c, i, *a), p(c, i + 1, *a), p(c, i + 1, *b), p(c, i, *b)], name, [(j / k, v0), ((j + 1) / k, v0), ((j + 1) / k, v1), (j / k, v1)])
    K = .009; c = (0, -.35); m.w = lambda p: .05 * np.sin(np.pi * min(1., max(0., (p[1] - G - .62) / 3.5))); R = [(1.12, G + 4.18, 233, .12), (1.72, G + 3.58, 309, .146), (2.42, G + 3.05, 388, .16), (2.92, G + 2.55, 457, .172), (3.16, G + 2.1, 0, 0)]
    felt = lambda j: 1 if j % 2 else 0
    strip(c, R[0][:2], R[1][:2], 'kece', 2); strip(c, (R[1][0] + .05, R[1][1] + .05), (R[1][0] + .07, R[1][1] - .06), 'ip', 3); strip(c, (R[1][0] - .1, R[1][1] + .07), (R[1][0] + .05, R[1][1] + .05), 'ip', 3)
    for a, b in ((1, 2), (2, 3)):
        for i in range(n):
            j = (i + 3) % 6 - 3; V = [p(c, i, *R[a][:2]), p(c, i + 1, *R[a][:2]), p(c, i + 1, *R[b][:2]), p(c, i, *R[b][:2])]
            if -2 <= j < 2: u, v = (j + 2) / 4, (0, .5) if a == 1 else (.5, 1); m.quad(V, 'gun', [(u, v[0]), (u + .25, v[0]), (u + .25, v[1]), (u, v[1])])
            else: v = (0, .5) if a == 1 else (.5, 1); u = 0 if j == 2 else .5; m.quad(V, 'kece', [(u, v[0]), (u + .5, v[0]), (u + .5, v[1]), (u, v[1])])
    strip(c, (2.96, R[3][1]), (3.2, R[4][1]), 'bez', 3); strip(c, (3.2, R[4][1]), (3.02, R[4][1] - .04), 'koyu', 3); strip(c, (3.02, R[4][1]), (3.06, G + .62), 'kece', 2); strip(c, (3.14, G + .66), (3.17, G - .02), 'orme', 4); strip(c, (3.0, G + .66), (3.14, G + .66), 'orme', 4, 0, .15)
    m.w = None; y = G + 4.12; tr = lambda i, v: q2(527 + 124 * np.sin(2 * np.pi * i / n), 232 - (1 - v) * 58 - 15 * (1 - np.cos(2 * np.pi * i / n)))      # the golden smoke ring, a felt cap in it
    for i in range(n): j = (i + 3) % 6 - 3; m.quad([p(c, i, 1.17, y + .58), p(c, i + 1, 1.17, y + .58), p(c, i + 1, 1.15, y), p(c, i, 1.15, y)], 'tac', [tr(j, 0), tr(j + 1, 0), tr(j + 1, 1), tr(j, 1)])
    strip(c, (1.03, y + .58), (1.17, y + .58), 'altin', 4); strip(c, (.98, y + .36), (1.03, y + .58), 'tac', 24, .1, .2); strip(c, (.62, y + .8), (1.0, y + .42), 'kece', 2); strip(c, (.02, y + .98), (.62, y + .8), 'kece', 2)
    # the two small yurts
    S = [(.36, 2.62, 494, .19), (.86, 2.33, 527, .19), (1.2, 1.74, 584, .185), (1.24, .95, 672, .2), (1.24, .0, 738, .21)]
    for s in (1, -1):
        c = (s * 3.05, 1.25)
        for a, b in zip(S, S[1:]):
            def u(i, g):
                j = (i + 4) % 8 - 4; j = -abs(j); t = 2 * np.pi * j / n; q = 125 * min(g[0], 1.24) / 1.24; return q3(157 + q * np.sin(t), g[2] - q * g[3] * (1 - np.cos(t)))
            for i in range(n): m.quad([p(c, i, a[0], G + a[1]), p(c, i + 1, a[0], G + a[1]), p(c, i + 1, b[0], G + b[1]), p(c, i, b[0], G + b[1])], 'yurt', [u(i, a), u(i + 1, a), u(i + 1, b), u(i, b)])
        strip(c, (1.2, G + 1.79), (1.26, G + 1.7), 'ip', 3); strip(c, (.16, G + 2.78), (.4, G + 2.72), 'altin', 4); strip(c, (.4, G + 2.72), (.42, G + 2.6), 'ip', 6); strip(c, (.0, G + 2.84), (.16, G + 2.78), 'altin', 4)
    # the golden door between two posts
    zf = 3.05; dw, dh = .92, 1.78; card(m, -dw, dw, G, G + dh, zf, 'kapi', .5, sd='')
    for s in (1, -1):
        x = s * (dw + .2); beam(m, x - .2, x + .2, G, G + dh + .3, zf - .6, zf + .14, 'direk', skip='bu'); beam(m, x - .25, x + .25, G, G + .52, zf - .6, zf + .2, 'blok', skip='bu'); beam(m, x - .3, x + .3, G + dh + .22, G + dh + .6, zf - .7, zf + .24, 'ornek', skip='b')
    beam(m, -dw, dw, G + dh, G + dh + .24, zf - .6, zf + .02, 'koyu', skip='b'); beam(m, -dw - .05, dw + .05, G + dh + .26, G + dh + .54, zf - .7, zf + .16, 'kiris', skip='b')
    for s in (1, -1):            # the horse-tail standards
        x, z = s * 1.95, 3.42; beam(m, x - .24, x + .24, G, G + .3, z - .24, z + .24, 'ornek', skip='u'); beam(m, x - .17, x + .17, G + .3, G + .42, z - .17, z + .17, 'altin', skip='u'); pole(m, (x, G + .4, z), (x, G + 1.5, z), .1, 'direk')
        lathe(m, x, z, [(.13, G + 2.62), (.27, G + 2.3), (.38, G + 1.42), (.2, G + 1.36)], 8, 'kil', lambda i, j, e: ((i % 2 + e) / 2, (0, .3, .97, 1)[j])); lathe(m, x, z, [(.05, G + 2.92), (.2, G + 2.86), (.22, G + 2.74), (.3, G + 2.7), (.32, G + 2.6), (.14, G + 2.56)], 8, 'altin', lambda i, j, e: (.2 + .3 * (i % 2 + e), (.1, .3, .9, .1, .5, 1)[j])); ball(m, x, G + 3.08, z, .2, 'altin', 8, 4)
    return m

def stele_cuts(A): f = D + 'towncenter-cag'; A.cut('yazi', f, [(767, 838), (785, 834), (785, 898), (767, 906)], 80, 220); A.cut('yazibas', f, [(768, 822), (785, 818), (785, 832), (768, 836)], 80, 60); A.cut('tas4', f, (755, 912, 778, 920), 50, 30, lambda p: dye(p, (132, 136, 126), .45))
def stele(m, x, z, y=0., k=1.):   # a rune stone on its tortoise (after the Orkhon stones), 2.4 k high
    X = lambda v: x + v * k; Y = lambda v: y + v * k; Z = lambda v: z + v * k
    beam(m, X(-.5), X(.5), Y(0), Y(.16), Z(-.55), Z(.55), 'tas4', skip='u'); lathe(m, x, z, [(q * k, Y(h)) for q, h in ((.02, .62), (.26, .58), (.42, .42), (.48, .26), (.4, .16))], 8, 'tas4', lambda i, j, e: ((i % 2 + e) / 2, j / 4)); ball(m, x, Y(.34), Z(.52), .15 * k, 'tas4', 6, 4)
    beam(m, X(-.27), X(.27), Y(.5), Y(1.9), Z(-.13), Z(.13), 'yazi', skip='tu'); beam(m, X(-.27), X(.27), Y(1.9), Y(2.14), Z(-.13), Z(.13), 'yazibas', (0, .4, 1, 1), skip='tu')
    H = [(-.27 * np.cos(np.pi * q / 6), 2.14 + .25 * np.sin(np.pi * q / 6)) for q in range(7)]; g = lambda u, v: (.5 + u / .54, .4 - (v - 2.14) / .62); V = lambda u, v, w: (X(u), Y(v), Z(w))
    for (a, b), (a1, b1) in zip(H, H[1:]): m.tri([V(0, 2.14, .13), V(a1, b1, .13), V(a, b, .13)], 'yazibas', [g(0, 2.14), g(a1, b1), g(a, b)]); m.tri([V(0, 2.14, -.13), V(a, b, -.13), V(a1, b1, -.13)], 'yazibas', [g(0, 2.14), g(a, b), g(a1, b1)]); m.quad([V(a, b, -.13), V(a1, b1, -.13), V(a1, b1, .13), V(a, b, .13)], 'tas4')
def flags(A, name, rgb, size=170, rows=5, seed=1, amp=9):   # flagstones seen from above: rows of rounded stones with dark joints; goes on without a seam on every side
    k = 3; N_ = size * k; g = np.random.default_rng(seed); Y, X = np.mgrid[0:N_, 0:N_].astype(float); o = np.zeros((N_, N_, 3)); h = N_ / rows; soft = amp / 9; joint = np.array(rgb, float) * (.86 - .2 * soft)
    n1 = np.asarray(Image.fromarray((g.random((24, 24)) * 255).astype('uint8')).resize((N_, N_), Image.BICUBIC), float) / 255 - .5; n2 = np.asarray(Image.fromarray((g.random((90, 90)) * 255).astype('uint8')).resize((N_, N_), Image.BICUBIC), float) / 255 - .5
    o[:] = joint
    for r_ in range(rows):
        W = g.uniform(.75, 1.5, 4); W = W / W.sum() * N_; x = g.uniform(0, N_)
        for w in W:
            c = np.array(rgb, float) * g.uniform(1 - .14 * soft, 1 + .1 * soft) + g.uniform(-5, 5, 3) * soft ** 2; dx = (X - x + N_ * 2) % N_; dy = Y - r_ * h; q = np.minimum(np.minimum(dx, w - dx), np.minimum(dy, h - dy)) + n1 * 7; cx, cy = np.maximum(0, abs(dx - w / 2) - w / 2 + h * .2), np.maximum(0, abs(dy - h / 2) - h / 2 + h * .2); q = np.minimum(q, h * .2 - np.hypot(cx, cy) + n1 * 5)
            m = (dx < w) & (dy >= 0) & (dy < h) & (q > 5); e = np.clip((q - 5) / 10, 0, 1); lit = (1 - e) * np.where((dy < h * .5) | (dx < w * .25), 16, -20); v = c[None, None] + (lit + n1 * amp * 1.6 + n2 * amp * 1.4)[..., None]; o[m] = v[m]; x += w
    A.items.append((name, Image.fromarray(o.clip(0, 255).astype('uint8')).resize((size, size), Image.LANCZOS)))
def paved(m, X0, X1, Z0, Z1, y, name, t=2.4):   # level ground covered with it
    nx, nz = max(1, round((X1 - X0) / t)), max(1, round((Z1 - Z0) / t)); a, b = (X1 - X0) / nx, (Z1 - Z0) / nz
    for i in range(nx):
        for j in range(nz): x, z = X0 + a * i, Z0 + b * j; m.quad([(x, y, z), (x + a, y, z), (x + a, y, z + b), (x, y, z + b)], name)
def platform(m, w, y, side, top, tw=2.6, d=None, foot=1.0):   # a square of masonry with a paved top
    d = d or w
    for a, b in (((-w, d), (w, d)), ((w, d), (w, -d)), ((w, -d), (-w, -d)), ((-w, -d), (-w, d))): panel(m, (a[0], y, a[1]), (b[0], y, b[1]), (b[0] * foot, 0, b[1] * foot), (a[0] * foot, 0, a[1] * foot), side, tw, y)
    paved(m, -w, w, -d, d, y, top)
def rounddeck(m, r, y0, y1, side, top, n=24, x=0., z=0.):   # a round step
    P = lambda i, R, y: (x + R * np.sin(2 * np.pi * i / n), y, z + R * np.cos(2 * np.pi * i / n))
    for i in range(n): a, b = (i % 4) / 4, (i % 4 + 1) / 4; m.quad([P(i, r, y1), P(i + 1, r, y1), P(i + 1, r, y0), P(i, r, y0)], side, [(a, 0), (b, 0), (b, 1), (a, 1)]); q = r * .72; m.quad([P(i, q, y1), P(i + 1, q, y1), P(i + 1, r, y1), P(i, r, y1)], top, [(a * .8, .02), (b * .8, .02), (b * .8, .39), (a * .8, .39)]); m.quad([P(i, q * .5, y1), P(i + 1, q * .5, y1), P(i + 1, q, y1), P(i, q, y1)], top, [(a * .6, .41), (b * .6, .41), (b * .6, .79), (a * .6, .79)])
    for i in range(0, n, 2): m.tri([(x, y1, z), P(i + 2, r * .36, y1), P(i, r * .36, y1)], top, [(.5, .8), (.75, 1), (.25, 1)])
def halka(m, r, y0, y1, n=20):   # a round step of field stone, trodden earth on it
    P = [(r * np.sin(2 * np.pi * i / n), r * np.cos(2 * np.pi * i / n)) for i in range(n)]
    for i, (a, b) in enumerate(zip(P, P[1:] + P[:1])): u = (i % 2) / 2; m.quad([(a[0], y1, a[1]), (b[0], y1, b[1]), (b[0] * 1.02, y0, b[1] * 1.02), (a[0] * 1.02, y0, a[1] * 1.02)], 'duvartas', [(u, 0), (u + .5, 0), (u + .5, .28), (u, .28)])
    yuzey(m, P, y1, 'ytas', (-3.6, 3.6, -3.6, 3.6), (0, 0))
def flame_cut(A):   # fire painted for a small cone: dark red foot, yellow heart
    a = np.linspace(0, 1, 40)[:, None, None]; c = np.where(a < .5, np.array((232, 84, 20)) + (np.array((255, 176, 40)) - np.array((232, 84, 20))) * a * 2, np.array((255, 176, 40)) + (np.array((255, 232, 120)) - np.array((255, 176, 40))) * (a * 2 - 1)); A.items.append(('alev', Image.fromarray(np.broadcast_to(c, (40, 12, 3)).clip(0, 255).astype('uint8'))))
def flame(m, x, y, z, k=1.):
    old = m.w; m.w = lambda p: .35 * max(0, p[1] - y); lathe(m, x, z, [(.0, y + .62 * k), (.09 * k, y + .36 * k), (.2 * k, y + .14 * k), (.14 * k, y)], 5, 'alev', lambda i, j, e: ((i % 2 + e) / 2, (0, .3, .7, 1)[j])); [lathe(m, x + a * k, z + b * k, [(.0, y + .36 * k), (.08 * k, y + .14 * k), (.06 * k, y)], 4, 'alev', lambda i, j, e: ((i % 2 + e) / 2, (.1, .6, 1)[j])) for a, b in ((.14, .04), (-.12, -.08))]; m.w = old
def bowl(m, x, y, z, r, name): lathe(m, x, z, [(r * .8, y + r * .5), (r, y + r * .62), (r * .92, y + r * .3), (r * .5, y)], 8, name, lambda i, j, e: ((i % 2 + e) / 2, (.1, 0, .5, 1)[j])); disc(m, (x, y + r * .5, z), (0, 1, 0), r * .82, 'kor', 7); flame(m, x, y + r * .45, z, r * 1.9)
def ribbon(m, x, y, z, h, name, w=.13, a=0.):   # a prayer ribbon tied to a branch, blowing
    old = m.w; m.w = lambda p: .3 * max(0., (y - p[1]) / h); c, s = np.cos(a) * w / 2, np.sin(a) * w / 2; Q = [(x - c, y, z - s), (x + c, y, z + s), (x + c * 1.5 + .04, y - h * .5, z + s * 1.5 + .05), (x - c * 1.5 + .04, y - h * .5, z - s * 1.5 + .05)]; R = [Q[3], Q[2], (x + c * 1.3 - .02, y - h, z + s * 1.3 + .09), (x - c * 1.6 - .02, y - h * .9, z - s * 1.6 + .09)]
    for q, v in ((Q, (0, .5)), (R, (.5, 1))): t = [(0, v[0]), (1, v[0]), (1, v[1]), (0, v[1])]; m.quad(q, name, t); m.quad([q[1], q[0], q[3], q[2]], name, [t[1], t[0], t[3], t[2]])
    m.w = old
def bush(m, x, y, z, rx, ry, name, seed=0, n=9, k=5):   # a ball of leaves with a broken outline
    g = np.random.default_rng(seed); J = 1 + g.uniform(-.16, .16, (n, k + 1)); J[:, 0] = J[:, k] = 1; f = [0, .55, .95, 1, .8, 0]
    P = lambda i, j: (x + rx * f[j] * J[i % n, j] * np.sin(2 * np.pi * (i + .5 * (j % 2)) / n), y + ry * np.cos(np.pi * j / k) * (1 if j < 4 else .75), z + rx * f[j] * J[i % n, j] * np.cos(2 * np.pi * (i + .5 * (j % 2)) / n))
    for i in range(n):
        for j in range(k): u = (i % 3) / 3; m.quad([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], name, [(u, j / k), (u + 1 / 3, j / k), (u + 1 / 3, (j + 1) / k), (u, (j + 1) / k)])
    for q in range(15):      # sprigs that stand out of it
        t = 2 * np.pi * (q * .382 + g.uniform(0, .1)); v = g.uniform(-.35, .95); r = np.sqrt(max(0, 1 - v * v)) * .92; c = np.array((x + rx * r * np.sin(t), y + ry * v * .9, z + rx * r * np.cos(t))); o = np.array((np.sin(t) * r, v * .9 + .1, np.cos(t) * r)); o /= np.linalg.norm(o); l = .30 * rx; b = np.cross(o, (0, 1, .2)); b = b / max(.1, np.linalg.norm(b)) * l * .42
        Q = [c + o * l, c + o * l * .35 + b, c - o * l * .3, c + o * l * .35 - b]; e = g.uniform(0, .75); d = g.uniform(.0, .4); U = [(e + .1, d), (e + .2, d + .12), (e + .1, d + .25), (e, d + .12)]; m.quad([tuple(c) for c in Q], name, U); m.quad([tuple(c) for c in Q[::-1]], name, U[::-1])

# ---------- temple of the sky: a heap of stones, the shaman's tent, the World Tree, its ring and rune stones, the golden tree with the eagle ----------
def temple():
    A = Atlas(SRC, size=(1024, 1024)); f = D + 'temple'; ev = {}; tan = (168, 152, 134); yerler(A, 220, 7)
    A.cut('orgu', f, [(236, 436), (488, 342), (488, 361), (236, 451)], 300, 34); A.cut('basamak', f, [(700, 926), (790, 893), (790, 910), (700, 942)], 200, 34); flags(A, 'doseme', tan, 190); A.flat('koyu', (38, 26, 20)); A.flat('kul', (58, 50, 46)); A.flat('kor', (222, 92, 26)); A.flat('ot', (108, 118, 58)); A.flat('odun', (126, 82, 50)); A.flat('kesik', (196, 146, 96)); flame_cut(A)
    hp = [(66, 244), (92, 256), (104, 275), (113, 300), (119, 326), (121, 346)]; hs = bent(A, 'yigma', f, 243, .22, hp, -66, -4, 210, 170)
    A.cut('mavi', f, [(212, 143), (218, 141), (216, 163), (209, 163)], 20, 56); A.cut('ak', f, [(224, 157), (229, 156), (227, 170), (222, 170)], 20, 56, lambda p: warm(p)); A.cut('sargi', f, (243, 162, 256, 190), 24, 50); A.cut('canak', f, (322, 350, 362, 368), 60, 26); stele_cuts(A)
    A.cut('balbal', f, [(247, 264), (298, 264), (298, 390), (247, 390)], 110, 250, lambda p: nosky(p)); A.cut('tas5', f, (262, 340, 284, 356), 40, 30)
    tp = [(45, 163), (80, 181), (112, 202), (132, 221), (138, 240), (139, 290), (138, 332)]; ts = shell(A, 'cadir', f, 762, .27, tp, 32, 470, 270, lambda p: warm(nosky(p))); crown(A, 'tac', f, 762, 163, 43, 14, 90); A.cut('davul', f, (724, 300, 787, 371), 110, 124)
    A.cut('kapi', f, [(809, 287), (868, 278), (868, 350), (809, 366)], 110, 150); A.cut('rulo', f, [(812, 268), (872, 259), (872, 271), (812, 280)], 110, 24)
    A.cut('govde', f, [(247, 700), (272, 700), (274, 780), (248, 780)], 90, 200); leaves(A, 'yaprak', (142, 176, 78), seed=6, size=7.5, n=1300); A.cut('agac', f, (212, 772, 225, 828), 34, 120); A.cut('kece', f, [(160, 728), (212, 737), (196, 750), (146, 740)], 110, 40, warm)
    A.cut('halka', f, [(739, 719), (790, 717), (799, 765), (731, 768)], 130, 116, lambda p: warm(p, (.98, .95, .88))); A.cut('sutun', f, (794, 768, 812, 850), 44, 170); plain(A, 'altin', (200, 152, 68), 80, 120, 24, 7); leaves(A, 'altinyaprak', (232, 186, 84), seed=5, size=7.5, n=1300); A.cut('sap', D + 'castle', (293, 512, 308, 527), 24, 24)
    kartal = plate(A, 'kartal', f, (704, 521, 803, 582), 150, .012, 'kenar'); gunes = plate(A, 'gunes', D + 'amblem', (512, 768, 768, 1024), 110, .012)
    im = A.pack()
    balbal = lambda m, x, z, y, k=1.: (beam(m, x - .3 * k, x + .3 * k, y, y + .14 * k, z - .26 * k, z + .26 * k, 'tas5', skip='u'), lathe(m, x, z, [(r_ * k, y + h * k) for r_, h in ((.0, 1.62), (.1, 1.53), (.16, 1.34), (.17, 1.2), (.14, 1.1), (.27, .98), (.3, .72), (.26, .5), (.29, .16), (.2, .14))], 8, 'balbal', lambda i, j, e: (.5 + .44 * np.sin(2 * np.pi * (i + e + .5) / 8) * (1 if np.cos(2 * np.pi * (i + e + .5) / 8) > -.1 else .3) * (.06, .4, .55, .6, .5, .85, .95, .85, .95, .8)[j], (.01, .06, .16, .25, .31, .4, .55, .7, .86, .9)[j])))
    def cairn(m, x, z, y, k, up=.9, n=22): R3 = [(r_ * k, y + (346 - q) * k * up) for r_, q in hp]; round_(m, 'yigma', hs, R3, x, z, n, 4); T = [(x + R3[0][0] * np.sin(2 * np.pi * i / 10), R3[0][1], z + R3[0][0] * np.cos(2 * np.pi * i / 10)) for i in range(11)]; [m.tri([(x, R3[0][1] + .16, z), T[i + 1], T[i]], 'yigma', [(.5, .02), (.4 + .2 * (i % 2), .22), (.6 - .2 * (i % 2), .22)]) for i in range(10)]; return R3[0][1]
    def sticks(m, x, z, y, h, n, r_, seed=0, rb=2):      # poles leaning together, wound with cloth, ribbons on their tops
        g = np.random.default_rng(seed); c = y + h * .55; lathe(m, x, z, [(.13 * h / 2.4, c + .3 * h / 2.4), (.19 * h / 2.4, c + .1), (.19 * h / 2.4, c - .25 * h / 2.4), (.13 * h / 2.4, c - .42 * h / 2.4)], 7, 'sargi', lambda i, j, e: ((i % 2 + e) / 2, (0, .3, .75, 1)[j]))
        for i in range(n):
            t = 2 * np.pi * (i + .3) / n; a = (x + r_ * np.sin(t), y - .1, z + r_ * np.cos(t)); q = 1 + g.uniform(-.1, .25); b = (x - r_ * .85 * q * np.sin(t), y + h * q, z - r_ * .85 * q * np.cos(t)); pole(m, a, b, .075 * h / 2.4, 'odun', 5, caps='b', cap='kesik', r1=.05 * h / 2.4)
            for j in range(rb): w = .72 + .22 * j; ribbon(m, *[a[q_] + (b[q_] - a[q_]) * w for q_ in range(3)], .5 * h / 2.4 * g.uniform(.8, 1.2), ('mavi', 'ak')[(i + j) % 2], .15 * h / 2.4, t)
    # age 0: the heap of stones on the hilltop, two stone men, a fire
    m = ev[0] = Mesh(A); zemin(m, -3.4, 3.4, -3.4, 3.4, .34, seed=6); y = cairn(m, 0, -.35, .34, 2.15 / 121); sticks(m, 0, -.35, y, 2.3, 6, .75); balbal(m, 1.2, 2.55, .34, 1.05); balbal(m, 2.75, .9, .34, 1.05); balbal(m, -2.6, 1.5, .34, .9); lathe(m, 2.45, 2.45, [(.36, .76), (.44, .8), (.42, .5), (.24, .34)], 8, 'canak', lambda i, j, e: ((i % 2 + e) / 2, (.1, 0, .5, 1)[j])); disc(m, (2.45, .74, 2.45), (0, 1, 0), .37, 'kor', 7); flame(m, 2.45, .7, 2.45, 1.0)
    # age 1: the shaman's tent with his drum
    m = ev[1] = Mesh(A); zemin(m, -3.4, 3.4, -3.4, 3.4, .34, seed=6); k = 2.6 / 139; c = -.45; R3 = rings(tp, k, 332, .27, 1.0, .34); top = R3[0][1]; m.w = felt(m, .4, top, .055, lambda p: 0. if p[2] > 1.6 and abs(p[0]) < .9 else 1.); wrap(m, 'cadir', ts, R3, 0, c); m.w = None; crowned(m, 'tac', 0, top - .02, c, R3[0][0] + .03, 12, .24)
    zf = c + 2.6; card(m, -.55, .55, .34, 2.1, zf + .1, 'kapi', .5, sd='lrt'); pole(m, (-.85, 2.2, zf + .1), (.85, 2.2, zf + .1), .16, 'rulo', 8, caps='ab', cap='kesik', along='u'); x, z = -1.75, 2.55
    disc(m, (x, 1.05, z), (0, .12, 1), .56, 'davul', 14, uv=.44); pole(m, (x, 1.02, z - .26), (x, 1.045, z - .005), .56, 'odun', 14); disc(m, (x, 1.02, z - .26), (0, -.12, -1), .56, 'kece', 14); [pole(m, (x + s * .5, .34, z + d), (x + s * .3, 1.0, z - .12), .05, 'odun', 5) for s in (1, -1) for d in (.25, -.45)]
    y = cairn(m, -2.5, -2.5, .34, .72 / 121, 1.2, 12); sticks(m, -2.5, -2.5, y, 1.1, 3, .22, 3, 1); pole(m, (2.6, .3, 2.2), (2.75, 2.7, 2.2), .08, 'odun', 6, caps='b', cap='kesik'); lathe(m, 2.69, 2.2, [(.09, 2.45), (.12, 2.3), (.12, 1.7), (.08, 1.55)], 6, 'sargi', lambda i, j, e: ((i % 2 + e) / 2, (0, .2, .8, 1)[j])); [ribbon(m, 2.72, 2.45 - .25 * i, 2.2, .6, ('ak', 'mavi')[i % 2], .15, i) for i in range(4)]
    def tree(m, y, gold):      # the World Tree: nine boughs
        T, L = ('altin', 'altinyaprak') if gold else ('govde', 'yaprak'); lathe(m, 0, 0, [(.2, y + 3.0), (.25, y + 2.3), (.3, y + 1.6), (.34, y + .9), (.42, y + .45), (.62, y + .16), (.95, y)], 9, T, lambda i, j, e: ((i % 3 + e) / 3, (0, .2, .45, .65, .82, .93, 1)[j]))
        B = [(0, 4.55, 0, 1.1, .72), (-1.1, 4.0, .35, .92, .6), (1.1, 4.05, -.2, .95, .62), (.25, 3.95, 1.0, .85, .55), (-.2, 3.95, -1.05, .9, .58), (-1.85, 3.15, .3, .8, .5), (1.85, 3.2, .25, .82, .52), (.95, 3.1, -1.6, .75, .48), (-.85, 3.05, -1.65, .72, .46), (.7, 3.05, 1.75, .66, .42), (-.95, 3.15, 1.5, .7, .45)]
        for i, (x, h, z, rx, ry) in enumerate(B):
            if i: b = (.0, y + (1.7 if h < 3.5 else 2.2), .0); e = (x * .86, y + h - ry * .45, z * .86); pole(m, b, e, .13, T, 6, r1=.06)
            m.w = lambda p: .07; bush(m, x, y + h, z, rx, ry, L, i); m.w = None
        if not gold:
            for i in range(10): t = 2 * np.pi * i / 10 + .2; q = 1.05 + .35 * (i % 2); ribbon(m, q * np.sin(t), y + 2.55 + .12 * (i % 3), q * np.cos(t), .62, ('mavi', 'ak')[i % 2], .15, t)
    def ring(m, y, gold, gap=0):      # the round roof on posts about the tree; gap: bays left open before it
        n = 12; r0, r1 = 1.85, 2.75; h0, h1 = y + 2.12, y + 1.86; P = lambda i, r_, h: (r_ * np.sin(2 * np.pi * i / n), h, r_ * np.cos(2 * np.pi * i / n)); I = [i for i in range(n) if not (i < gap / 2 or i >= n - gap / 2)]
        for i in I:
            for a, b in ((i, i + .5), (i + .5, i + 1)):
                u0, u1 = a - i, b - i
                if gold: m.quad([P(a, r0, h0), P(b, r0, h0), P(b, r1, h1), P(a, r1, h1)], 'halka', [(u0, 0), (u1, 0), (u1, .66), (u0, .66)]); m.quad([P(a, r1, h1), P(b, r1, h1), P(b, r1 - .02, h1 - .26), P(a, r1 - .02, h1 - .26)], 'halka', [(u0, .66), (u1, .66), (u1, 1), (u0, 1)])
                else: m.quad([P(a, r0, h0), P(b, r0, h0), P(b, r1, h1), P(a, r1, h1)], 'kece', [(u0, 0), (u1, 0), (u1, 1), (u0, 1)]); m.quad([P(a, r1, h1), P(b, r1, h1), P(b, r1 - .02, h1 - .2), P(a, r1 - .02, h1 - .2)], 'agac', [(.1, u0), (.1, u1), (.9, u1), (.9, u0)])
                m.quad([P(b, r0, h0), P(a, r0, h0), P(a, r0, h0 - .22), P(b, r0, h0 - .22)], 'agac', [(.1, u1), (.1, u0), (.9, u0), (.9, u1)]); m.quad([P(b, r0, h0 - .08), P(a, r0, h0 - .08), P(a, r1, h1 - .14), P(b, r1, h1 - .14)], 'odun')
        for i in sorted({i for i in I} | {i + 1 for i in I}):
            if gold: x, _, z = P(i, 2.55, 0); lathe(m, x, z, [(.2, h1 - .1), (.15, h1 - .32), (.12, h1 - .6), (.12, y + .4), (.18, y + .3), (.2, y)], 7, 'sutun', lambda i, j, e: ((i % 2 + e) / 2, (0, .16, .33, .75, .86, 1)[j]))
            else: x, _, z = P(i, 2.55, 0); pole(m, (x, y, z), (x, h1 - .08, z), .13, 'agac', 6); beam(m, x - .17, x + .17, y, y + .26, z - .17, z + .17, 'agac', skip='u'); beam(m, x - .2, x + .2, h1 - .34, h1 - .1, z - .2, z + .2, 'agac', skip='')
        if gap: [beam(m, *sorted((s * r0 * np.sin(np.pi * gap / n) * .95, s * r1 * np.sin(np.pi * gap / n) * 1.12)), h1 - .16, h1 + .02, r1 * np.cos(np.pi * gap / n) * .86, r1 * np.cos(np.pi * gap / n) * .98, 'agac') for s in (1, -1)]
    # age 2: the World Tree in a ring of posts, open before the altar
    m = ev[2] = Mesh(A); zemin(m, -3.4, 3.4, -3.4, 3.4, .36, seed=6); halka(m, 3.05, .36, .68); rounddeck(m, 1.35, .68, .82, 'duvartas', 'ot', 16); tree(m, .8, 0); ring(m, .68, 0, 2); beam(m, -.62, .62, .82, 1.0, 2.62, 3.2, 'tas5'); [beam(m, *sorted((s * .3, s * .5)), .68, .82, 2.7, 3.12, 'tas5', skip='tu') for s in (1, -1)]; bowl(m, 0, 1.0, 2.9, .3, 'canak')
    # ages 3 and 4: a higher platform with steps, the ring closed and gilded; then the tree itself turns to gold and the eagle sits on it
    for a in (3, 4):
        m = ev[a] = Mesh(A); G = .62; zemin(m, -3.4, 3.4, -3.4, 3.4, .42, seed=6); halka(m, 3.05, .42, G); [basamak(m, 1.0, .42 * (3 - i) / 3, 3.2, 3.42 + i * .2) for i in (1, 2)]; rounddeck(m, 1.35, G, G + .14, 'duvartas', 'ot', 16); tree(m, G + .12, a == 4); ring(m, G, 1)
        for s in (1, -1): stele(m, s * 2.72, 2.72, G, .82); bowl(m, s * 1.6, G + .02, 3.02, .28, 'canak')
        if a == 4:
            stele(m, 2.72, -2.72, G, .82); stele(m, -2.72, -2.72, G, .82); y = G + .12 + 5.2; kartal(m, 2.3, .06, lambda p: (p[0], y + .32 + p[1] - .1 * abs(p[0]) ** 2 * 0, p[2] + .12 - .1 * abs(p[0])), True); lathe(m, 0, .1, [(.02, y + .72), (.16, y + .55), (.2, y + .3), (.1, y - .1)], 6, 'altin', lambda i, j, e: ((i % 2 + e) / 2, j / 3)); gunes(m, .95, .09, lambda p: (p[0], G + 1.86 + p[1], 2.78 + p[2]), True)
        else: gunes(m, .62, .07, lambda p: (p[0], G + 1.78 + p[1], 2.78 + p[2]), True)
    return im, {'temple': ev}
def pedavra(A, name, rgb, w=200, h=150, rows=4, cols=7, seed=1):   # split wooden shingles: staggered rows, each board its own tone, a soft shadow under every row
    g = np.random.default_rng(seed); k = 2; W, H = w * k, h * k; Y, X = np.mgrid[0:H, 0:W].astype(float); r = np.minimum((Y / H * rows).astype(int), rows - 1); fx = (X / W * cols + (r % 2) * .5) % cols; c = fx.astype(int); u = fx - c; v = Y / H * rows - r
    ton = g.uniform(-15, 15, (rows, cols)); e = g.uniform(-.05, .05, (rows, cols)); gr = np.asarray(Image.fromarray((g.random((6, W // 5)) * 255).astype('uint8')).resize((W, H), Image.BICUBIC), float) / 255 - .5
    l = ton[r, c] + gr * 24 + 12 * (v - .4) - 46 * np.clip(1 - np.minimum(u, 1 - u) / .045, 0, 1) - 42 * np.clip(1 - (v - e[r, c]) / .13, 0, 1); o = np.array(rgb, float) + l[..., None] * np.array((1.05, 1, .92))
    A.items.append((name, Image.fromarray(o.clip(0, 255).astype('uint8')).resize((w, h), Image.LANCZOS)))
def nakis(A, name, bg, a, b, w=150, h=70):   # a carved and painted band: stepped lozenges between two gold lines, as on the felts of Pazyryk and Noin Ula
    k = 3; im = Image.new('RGB', (w * k, h * k), bg); d = ImageDraw.Draw(im); W, H = w * k, h * k; [d.rectangle([0, y, W, y + H * .07], fill=a) for y in (H * .07, H * .86)]
    for i in range(3):
        x = W * (i * .5); [d.polygon([(x - W * .21 * q, H / 2), (x, H / 2 - H * .31 * q), (x + W * .21 * q, H / 2), (x, H / 2 + H * .31 * q)], fill=c) for q, c in ((1, a), (.72, bg), (.42, b))]
    for i in range(2): x = W * (.25 + i * .5); [d.polygon([(x, H / 2 + s * H * .05), (x - W * .05, H / 2 + s * H * .27), (x + W * .05, H / 2 + s * H * .27)], fill=b) for s in (1, -1)]
    o = np.asarray(im.resize((w, h), Image.LANCZOS), float) + soft_noise(np.random.default_rng(3), w, h, 9)[..., None] * 18; A.items.append((name, Image.fromarray(o.clip(0, 255).astype('uint8'))))
def kafes(A, name, w=70, h=90):   # a wooden lattice before a dark room
    k = 3; im = Image.new('RGB', (w * k, h * k), (40, 27, 20)); d = ImageDraw.Draw(im); c = (150, 104, 66); W, H = w * k, h * k
    for i in range(-4, 9): [d.line([(W * i / 4, 0), (W * i / 4 + s * H, H)], fill=c, width=int(W * .055)) for s in (1, -1)]
    d.rectangle([0, 0, W - 1, H - 1], outline=(112, 72, 46), width=int(W * .1)); A.items.append((name, im.resize((w, h), Image.LANCZOS)))
def octa(r, z=0.): return [(r * np.sin(np.pi * (i - .5) / 4), z + r * np.cos(np.pi * (i - .5) / 4)) for i in range(8)]      # corners; side i (0 the front) runs from corner i to i + 1
def side8(m, P0, P1, y0, y1, name, tw, th, skip=()):   # eight faces from the ring P0 at y0 up to the ring P1 at y1
    for i in range(8):
        if i not in skip: a, b = i, (i + 1) % 8; panel(m, (P1[a][0], y1, P1[a][1]), (P1[b][0], y1, P1[b][1]), (P0[b][0], y0, P0[b][1]), (P0[a][0], y0, P0[a][1]), name, tw, th)
def kutukev(A):   # Demir Cagi (owner 2026-12-24: another shape than the domes): the eight-sided log hall of the Altai (the ayil), two roofs of shingles, smoke poles, a smith's hearth beside it
    m = Mesh(A); G = .5; c = -.25; B = octa(4.2, c); B2 = octa(4.32, c); side8(m, B2, B, 0, G, 'duvartas', 1.6, 1.6); yuzey(m, B, G, 'ytas', (-4.4, 4.4, -4.6, 4.1), (0, c)); H = G + 2.3; W = octa(3.3, c)
    side8(m, octa(3.2, c), octa(3.2, c), G, H + .1, 'koyu', 3, 3)
    n = 8; r = .152
    for i in range(8):      # the logs, laid across each other at the corners
        a, b = np.array(W[i]), np.array(W[(i + 1) % 8]); d = (b - a) / np.linalg.norm(b - a)
        for j in range(n):
            y = G + r + j * 2 * r * .96 + (r if i % 2 else 0)
            if y > H + .1: continue
            for p, q in (((a - d * .24, a + d * .42), (b - d * .42, b + d * .24)) if i == 0 and y < G + 2.0 else ((a - d * .24, b + d * .24),)): pole(m, (p[0], y, p[1]), (q[0], y, q[1]), r, 'kabuk', 6, caps='ab', cap='kesit', along='u')
    E, T = octa(4.05, c), octa(1.62, c); yT = H + 1.42; side8(m, E, T, H - .05, yT, 'pedavra', 1.9, 1.42); side8(m, octa(3.2, c), E, H + .06, H - .06, 'koyu', 3, 3)
    for i in range(8):
        a, b = E[i], E[(i + 1) % 8]; kiris(m, (a[0], H - .08, a[1]), (b[0], H - .08, b[1]), .085); t = np.pi * (i - .5) / 4; s_, c_ = np.sin(t), np.cos(t); pole(m, (4.32 * s_, H - .13, c + 4.32 * c_), (1.62 * s_, yT + .05, c + 1.62 * c_), .1, 'kalas', 5, caps='a', cap='kesit')
    Dm = octa(1.46, c); yD = yT + .62; side8(m, Dm, Dm, yT - .15, yD, 'tahta', 1.4, .8)      # the drum with its smoke windows
    for i in range(8):
        a, b = np.array(Dm[i]), np.array(Dm[(i + 1) % 8]); o = (a + b) / 2; o = o + (o - (0, c)) * .012; d = (b - a) * .3; m.quad([(o[0] - d[0], yD - .16, o[1] - d[1]), (o[0] + d[0], yD - .16, o[1] + d[1]), (o[0] + d[0], yT + .12, o[1] + d[1]), (o[0] - d[0], yT + .12, o[1] - d[1])], 'koyu')
        [kiris(m, (o[0] + d[0] * q, yT + .1, o[1] + d[1] * q), (o[0] + d[0] * q, yD - .14, o[1] + d[1] * q), .03) for q in (-.5, 0, .5)]; pole(m, (a[0], yT - .05, a[1]), (a[0], yD, a[1]), .08, 'kalas', 5)
    E2, T2 = octa(2.12, c), octa(.46, c); yU = yD + 1.55; M2 = octa(1.5, c); side8(m, E2, M2, yD - .16, yD + .3, 'nakisk', 1.7, .8); side8(m, M2, T2, yD + .3, yU, 'keceak', 1.7, 1.6); side8(m, octa(1.4, c), E2, yD - .05, yD - .17, 'koyu', 3, 3)
    for i in range(8):
        a, b = E2[i], E2[(i + 1) % 8]; kiris(m, (a[0], yD - .18, a[1]), (b[0], yD - .18, b[1]), .06); t = np.pi * (i - .5) / 4; s_, c_ = np.sin(t), np.cos(t); pole(m, (2.28 * s_, yD - .25, c + 2.28 * c_), (-.2 * s_, yU + .52, c - .2 * c_), .065, 'kalas', 5, caps='ab', cap='kesit')
    disc(m, (0, yU - .06, c), (0, 1, 0), .5, 'koyu', 8)
    F = octa(4.17, c)      # the owner's cloth under the eave
    for i in range(8):
        a, b = np.array(F[i]), np.array(F[(i + 1) % 8]); m.w = lambda p: .06 * max(0, (H - .1 - p[1]) / .4)
        for q in range(4): p0, p1 = a + (b - a) * q / 4, a + (b - a) * (q + 1) / 4; pm = (p0 + p1) / 2; m.quad([(p0[0], H - .02, p0[1]), (p1[0], H - .02, p1[1]), (p1[0], H - .4, p1[1]), (p0[0], H - .4, p0[1])], 'bez', [(0, 0), (1, 0), (1, .8), (0, .8)]); m.tri([(p0[0], H - .4, p0[1]), (p1[0], H - .4, p1[1]), (pm[0], H - .64, pm[1])], 'bez', [(0, .5), (1, .5), (.5, 1)])
        m.w = None
    zf = c + 3.05; card(m, -.78, .78, G, G + 1.78, zf + .1, 'kapi', .4, sd=''); [dik(m, s * .92, zf + .1, G, G + 1.98, .13) for s in (1, -1)]; beam(m, -1.05, 1.05, G + 1.8, G + 2.05, zf - .1, zf + .26, 'kalas')
    zp = zf + 1.12; yr = H + .74; ye = H - .32      # the porch: a gable of shingles on two posts, its boards crossed at the top
    for s in (1, -1):
        dik(m, s * 1.32, zp - .1, G, ye + .12, .15); q = [(0, yr, zf - 1.35), (0, yr, zp + .25), (s * 1.78, ye, zp + .25), (s * 1.78, ye, zf - .2)]; f = 'pedavra'; L = [(0, 0), (1, 0), (1, 1), (0, 1)]
        m.quad(q if s < 0 else [q[1], q[0], q[3], q[2]], f, L); m.quad([q[1], q[0], q[3], q[2]] if s < 0 else q, 'koyu'); kiris(m, (-s * .34, yr + .2, zp + .28), (s * 1.92, ye - .1, zp + .28), .085); kiris(m, (s * 1.32, ye + .12, zf), (s * 1.32, ye + .12, zp + .2), .09)
    kiris(m, (-1.5, ye + .12, zp - .1), (1.5, ye + .12, zp - .1), .1); kiris(m, (0, yr + .02, zf - 1.2), (0, yr + .02, zp + .3), .07)
    [basamak(m, 1.15, G * (3 - i) / 3, 3.62 + (i - 1) * .3 + .02, 3.62 + i * .3 + .02) for i in range(1, 3)]; [standard(m, s * 2.25, 0, 3.75, 1.2) for s in (1, -1)]
    x, z = 3.62, 3.3; pbox(m, x - .62, x + .62, 0, .85, z - .5, z + .5, 'duvartas', 1.2, 1.2, skip='u', top='kul', foot=.06); disc(m, (x, .87, z + .08), (0, 1, 0), .36, 'kor', 8); pbox(m, x - .42, x + .42, .85, 2.15, z - .5, z - .08, 'duvartas', 1.2, 1.2, foot=.1, top='koyu'); flame(m, x, .86, z + .1, .7)      # the hearth of Ergenekon
    pole(m, (x - 1.15, 0, z + .5), (x - 1.15, .42, z + .5), .2, 'kabuk', 7, caps='b', cap='kesit'); beam(m, x - 1.43, x - .87, .42, .62, z + .38, z + .62, 'demirr', skip='u'); beam(m, x - 1.25, x - 1.05, .34, .44, z + .42, z + .58, 'demirr')
    tomruk(m, -3.62, 3.35, 0, 1.3, .16, (4, 3, 2), 'x', 3); return m
def altinotag(A, s3, t3, a3, w3):   # Fetih Cagi: the khagan's hall, flat-roofed, with his golden tent standing on the roof (as Tamim ibn Bahr saw it in the Uyghur capital)
    m = Mesh(A); G = .9; X, Z0, Z1 = 4.25, -4.25, 3.15; P = [(-X, Z1 - .5), (-X + .5, Z1), (X - .5, Z1), (X, Z1 - .5), (X, Z0 + .5), (X - .5, Z0), (-X + .5, Z0), (-X, Z0 + .5)]
    for (x0, z0), (x1, z1) in zip(P, P[1:] + P[:1]): panel(m, (x0, G, z0), (x1, G, z1), (x1 * 1.025, 0, z1 * 1.025), (x0 * 1.025, 0, z0 * 1.025), 'duvartas', 1.7, 1.7)
    yuzey(m, P, G, 'ytas', (-X, X, Z0, Z1), (0, -.5)); [basamak(m, 2.1, G * (5 - i) / 5, Z1 + (i - 1) * .27, Z1 + i * .27) for i in range(1, 5)]
    for s in (1, -1): beam(m, *sorted((s * 2.1, s * 2.55)), 0, G * 1.1, Z1 - .1, Z1 + .62, 'basamakt', skip='u'); beam(m, *sorted((s * 2.1, s * 2.55)), 0, G * .6, Z1 + .62, Z1 + 1.12, 'basamakt', skip='bu')
    H = G + 2.55; hx, z0, z1 = 3.35, -3.65, 1.55; pbox(m, -hx, hx, G, H, z0, z1, 'sivam', 2.2, 2.6, skip='ut', foot=.14); pbox(m, -hx - .03, hx + .03, G, G + .42, z0 - .03, z1 + .03, 'duvartas', 1.5, 1.5, skip='ut', foot=.16)
    for s in (1, -1):      # posts in the walls, beam ends under the roof
        for z in np.linspace(z0 + .1, z1 - .1, 5): beam(m, *sorted((s * (hx - .1), s * (hx + .12))), G + .3, H, z - .11, z + .11, 'aldirek', skip='bu')
        for z in np.linspace(z0 + .55, z1 - .55, 8): beam(m, *sorted((s * hx, s * (hx + .34))), H - .3, H - .14, z - .08, z + .08, 'kalas')
    for x in np.linspace(-hx + .1, hx - .1, 6): beam(m, x - .11, x + .11, G + .3, H, z0 - .12, z0 + .1, 'aldirek', skip='u')
    rim(m, -hx - .22, hx + .22, z0 - .22, z1 + .22, .34, H - .08, H + .46, 'nakis', 1.15, 'kalas', .3); m.quad([(-hx, H + .3, z0), (-hx, H + .3, z1), (hx, H + .3, z1), (hx, H + .3, z0)], 'ytoprak', [(.25, .25), (.25, .75), (.75, .75), (.75, .25)])
    zv = 2.62; yv = H - .62      # the veranda: six red posts, a roof of shingles
    q = [(-hx - .3, H - .12, z1), (hx + .3, H - .12, z1), (hx + .5, yv, zv + .3), (-hx - .5, yv, zv + .3)]; panel(m, *q, 'pedavra', 1.9, 1.42); m.quad([(-hx - .5, yv - .02, zv + .3), (hx + .5, yv - .02, zv + .3), (hx + .3, H - .16, z1), (-hx - .3, H - .16, z1)], 'koyu'); beam(m, -hx - .5, hx + .5, yv - .16, yv + .02, zv + .22, zv + .34, 'altinr')
    for x in (-3.35, -2.1, -.98, .98, 2.1, 3.35): beam(m, x - .2, x + .2, G, G + .22, zv - .2, zv + .2, 'basamakt', skip='u'); lathe(m, x, zv, [(.15, yv - .2), (.13, yv - .9), (.15, G + .2)], 8, 'aldirek', lambda i, j, e: ((i % 2 + e) / 2, (0, .5, 1)[j])); beam(m, x - .3, x + .3, yv - .32, yv - .16, zv - .13, zv + .13, 'altinr')
    beam(m, -hx - .35, hx + .35, yv - .18, yv + .02, zv - .1, zv + .1, 'aldirek'); m.w = lambda p: .05 * max(0, (yv - .2 - p[1]) / .4); [swag(m, a, b, yv - .2, zv + .13, .16, .24, 'bez', 6) for a, b in ((-3.2, -2.25), (-1.95, -1.13), (1.13, 1.95), (2.25, 3.2))]; m.w = None
    card(m, -.85, .85, G, G + 1.8, z1 + .1, 'kapi', .3, sd='t'); [beam(m, *sorted((s * .85, s * 1.08)), G, G + 1.92, z1 - .1, z1 + .2, 'aldirek', skip='bu') for s in (1, -1)]
    for s in (1, -1):
        for x in (1.62, 2.72): beam(m, *sorted((s * x - .32, s * x + .32)), G + .8, G + 1.62, z1 - .1, z1 + .05, 'kafes', skip='b')
    c = -1.05; Y = H + .3; rounddeck(m, 2.62, Y, Y + .2, 'nakis', 'tahta', 24, 0, c); Y += .2; k = 2.36 / 117; R3 = rings(a3 + w3[1:], k, 819, .22, .95, Y); r5, y5 = R3[5]; R3 = [(q, y5 + (r5 - q) * .78 + .10 * np.sin(np.pi * min(1, (r5 - q) / 1.55)) - (.10 if q == r5 else 0)) for q, _ in R3[:6]] + [(R3[5][0] * .93, y5 - .1)] * 0 + R3[6:]; top = R3[0][1]; m.w = lambda p: .045 * np.sin(np.pi * min(1, max(0, (p[1] - Y) / (top - Y))))      # the golden tent
    round_(m, 'cati3', s3, R3[:6], 0, c, 20, 2, -1); round_(m, 'duvar3', t3, R3[5:], 0, c, 20, 1); m.w = None; r5, y5 = R3[5]; round_(m, 'aldirek', [0, 1], [(r5 + .06, y5 + .06), (r5 + .06, y5 - .12)], 0, c, 20); crowned(m, 'tac3', 0, top - .02, c, R3[0][0] + .03, 14, .3)
    for i in range(10): t = 2 * np.pi * (i + .5) / 10; a_, b_ = np.sin(t), np.cos(t); pole(m, (.98 * a_, top - .02, c + .98 * b_), (-.2 * a_, top + .78, c - .2 * b_), .05, 'kalas', 5, caps='b', cap='kesit'); pole(m, ((r5 + .05) * a_, y5 + .02, c + (r5 + .05) * b_), ((R3[0][0] + .05) * a_, top + .05, c + (R3[0][0] + .05) * b_), .03, 'kalas', 4)      # the roof poles, crossed over the smoke ring, and the ropes
    for sx in (1, -1):
        for sz in (z0 + .1, z1 - .1): standard(m, sx * (hx - .05), H + .4, sz, .72)
        stele(m, sx * 3.45, 3.95); bowl(m, sx * 2.32, G * 1.1, Z1 + .26, .26, 'demirr'); flame(m, sx * 2.32, G * 1.1 + .12, Z1 + .26, .62)
    return m
def towncenter():
    A = Atlas(SRC, size=(2048, 1024)); f = D + 'towncenter-cag'; spots = tc_cuts(A); ev = {}; yerler(A, 260, 9)
    a0 = [(50, 175), (74, 187), (98, 204), (126, 222), (147, 238), (153, 268), (160, 302), (167, 337)]; s0 = shell(A, 'deri', f, 250, .34, a0, 30, 640, 330, lambda p: over(nogrey(p), .68, 1.01, .2, .565, -.33))
    a1 = [(64, 138), (104, 158), (139, 181), (163, 203), (175, 226), (176, 246), (176, 300), (175, 341)]; q = np.array(a1, float); s1 = np.r_[0, np.cumsum(np.hypot(np.diff(q[:, 0]), np.diff(q[:, 1])))]; s1 /= s1[-1]
    def at1(U, V): t = np.radians(np.where(U < 2 / 3, -84 + 79.5 * U * 1.5, 11.5 + 43 * (U - 2 / 3) * 3)); R = np.interp(V, s1, q[:, 0]) * .975; return 757 + R * np.sin(t), np.interp(V, s1, q[:, 1]) + .26 * R * np.cos(t)      # (the drawn standard before the wall is left out)
    A.warp('yurt1', f, at1, 660, 360, lambda p: over(warm(nosky(p)), .7, 1.01, .4, .65, -.34)); crown(A, 'tac1', f, 760, 137, 62, 18, 110); A.warp('dosek', D + 'house', lambda U, V: (510 + (190 + 23 * V) * np.sin(np.radians(-68 + 72 * U)), 568 + .32 * (190 + 23 * V) * np.cos(np.radians(-68 + 72 * U))), 240, 30)
    A.cut('sove', f, [(809, 296), (824, 293), (824, 366), (809, 369)], 30, 130); A.cut('kapi1', f, [(825, 285), (880, 275), (880, 365), (825, 377)], 120, 190); A.cut('rulo', f, [(822, 270), (893, 259), (893, 270), (822, 282)], 120, 24)
    a3 = [(40, 663), (67, 677), (92, 695), (109, 714), (116, 733), (117, 748)]; s3 = bent(A, 'cati3', f, 257, .22, a3, -53, -16, 200, 220, lambda p: dye(nosky(p), (204, 142, 58), .8)); w3 = [(117, 748), (117, 790), (116, 819)]; t3 = bent(A, 'duvar3', f, 257, .22, w3, -22.6, -3.6, 110, 200, lambda p: warm(p)); crown(A, 'tac3', f, 257, 661, 40, 13, 90)
    b4 = [(34, 628), (52, 640), (72, 655), (85, 668), (89.5, 676), (89.5, 684)]; s4 = bent(A, 'cati4', f, 768.5, .17, b4, -56, -20, 220, 220, lambda p: warm(nosky(p))); k4 = [(84, 689), (84, 711)]; t4 = bent(A, 'kasnak4', f, 768.5, .2, k4, -31.5, -7, 100, 90); e4 = [(88, 711), (112, 725), (135, 742), (134, 755)]; v4 = bent(A, 'sundurma4', f, 770, .2, e4, -24, -7, 110, 170, warm)
    crown(A, 'tac4', f, 768, 627, 34, 11, 90); y4 = [(8, 719), (27, 727), (42, 741), (51, 757), (53, 768), (53, 777), (53, 825)]; u4 = shell(A, 'yan4', f, 608, .2, y4, 22, 380, 220, lambda p: warm(nosky(p)))
    A.cut('sutun4', f, (703, 789, 716, 826), 40, 120); A.cut('ayak4', f, (705, 829, 719, 838), 40, 26); A.cut('duvar4', f, (720, 784, 749, 828), 90, 130); A.cut('kapi4', f, [(812, 783), (846, 776), (846, 816), (812, 824)], 120, 150); A.cut('sancak4', f, [(797, 694), (829, 689), (835, 735), (802, 741)], 110, 150); A.cut('bez4', f, (727, 703, 755, 712), 60, 24); stele_cuts(A); flame_cut(A)
    pedavra(A, 'pedavra', (124, 92, 66), 240, 180); wood(A, 'kabuk', (124, 88, 60), 130, 40, 1, 7); wood(A, 'kalas', (98, 66, 44), 130, 26, 1, 3); wood(A, 'tahta', (150, 108, 72), 140, 80, 4, 5); wood(A, 'aldirek', (138, 52, 38), 40, 120, 1, 4); logend(A, 'kesit'); nakis(A, 'nakisk', (206, 190, 158), (140, 62, 44), (62, 98, 110), 170, 80); plain(A, 'keceak', (212, 198, 168), 110, 110, 12, 6); nakis(A, 'nakis', (126, 46, 34), (208, 158, 66), (58, 104, 112)); kafes(A, 'kafes'); plain(A, 'kirec', (170, 160, 144), 30, 30, 10, 9); plain(A, 'demirr', (92, 96, 104), 24, 24, 10, 8); plain(A, 'altinr', (212, 160, 60), 24, 24, 14, 8); plain(A, 'sivam', (216, 198, 164), 160, 160, 12, 2, 14)
    A.cut('maden', D + 'castle', (293, 512, 308, 527), 24, 24); A.cut('cakil', D + 'house', (314, 327, 330, 336), 20, 16); A.cut('akkil', f, (682, 668, 690, 684), 24, 40); A.flat('odun', (122, 82, 50)); A.flat('kesik', (196, 146, 96)); A.flat('kul', (58, 50, 46)); A.flat('kor', (196, 84, 26)); A.flat('kirmizi', (140, 62, 48))
    im = A.pack()
    def fire(m, x, z, r=.32):
        for i in range(8): t = 2 * np.pi * i / 8; ball(m, x + r * np.sin(t), .06, z + r * np.cos(t), .13, 'cakil', 4, 2)
        disc(m, (x, .03, z), (0, 1, 0), r * .9, 'kul', 7); [pole(m, (x + .26 * np.sin(t), .05, z + .26 * np.cos(t)), (x - .04 * np.sin(t), .32, z - .04 * np.cos(t)), .045, 'odun', 4) for t in (0, 1.6, 3.2, 4.8)]; disc(m, (x, .1, z), (0, 1, 0), .14, 'kor', 5)
    # age 0: one wide tent of hides
    m = ev[0] = Mesh(A); k = 3.35 / 167; c = -.35; R3 = rings(a0, k, 337, .34, 1.02); top = R3[0][1]; m.w = lambda p: 0. if p[2] > 2 and abs(p[0]) < 1.2 else .09 * np.sin(np.pi * min(1, max(0, p[1] / top))); wrap(m, 'deri', s0, R3, 0, c); m.w = None
    disc(m, (0, top - .12, c), (0, 1, 0), R3[0][0] * .97, 'koyu', 10)
    for i in range(6): t = 2 * np.pi * (i + .5) / 6; pole(m, (.98 * np.sin(t), top - .06, c + .98 * np.cos(t)), (-.18 * np.sin(t), top + .62, c - .18 * np.cos(t)), .06, 'odun', 5, caps='b', cap='kesik')
    for i in range(12):      # the poles that hold the roof's edge, their ropes and pegs
        t = 2 * np.pi * (i + .5) / 12; r0, y0 = R3[4]; n_, c_ = np.sin(t), np.cos(t); pole(m, ((r0 + .32) * n_, 0, c + (r0 + .32) * c_), ((r0 + .02) * n_, y0 + .3, c + (r0 + .02) * c_), .065, 'odun', 5, caps='b', cap='kesik')
        if i % 2: pole(m, ((r0 + .05) * n_, y0 + .1, c + (r0 + .05) * c_), ((r0 + 1.05) * n_, .1, c + (r0 + 1.05) * c_), .022, 'kesik', 3); pole(m, ((r0 + 1.05) * n_, -.02, c + (r0 + 1.05) * c_), ((r0 + 1.12) * n_, .22, c + (r0 + 1.12) * c_), .05, 'odun', 4, caps='b', cap='kesik')
    pole(m, (-1.0, 2.2, c + R3[4][0] + .12), (1.0, 2.2, c + R3[4][0] + .12), .17, 'rulo', 8, caps='ab', cap='kesik', along='u'); fire(m, 1.9, 3.7); [standard(m, x, 0, 3.6, .95) for x in (-1.75,)]; standard(m, 3.1, 0, 2.9, .95)
    # age 1: a great yurt sewn with beasts, on a plank floor
    m = ev[1] = Mesh(A); k = 3.45 / 176; G = .36; c = -.35; R3 = rings(a1, k, 341, .26, .95, G); top = R3[0][1]; m.w = felt(m, G + .1, top, .06, lambda p: 0. if p[2] > 2 and abs(p[0]) < 1.2 else 1.); wrap(m, 'yurt1', s1, R3, 0, c); m.w = None; crowned(m, 'tac1', 0, top - .02, c, R3[0][0] + .03, 14, .3)
    n = 28; ro = 4.12
    for i in range(n):
        P = lambda j, r_, y: (r_ * np.sin(2 * np.pi * j / n), y, c + r_ * np.cos(2 * np.pi * j / n)); u = (0, .5, 1, .5)[i % 4], (.5, 1, .5, 0)[i % 4]; m.quad([P(i, 3.4, G), P(i + 1, 3.4, G), P(i + 1, ro, G), P(i, ro, G)], 'dosek', [(u[0], 0), (u[1], 0), (u[1], 1), (u[0], 1)]); m.quad([P(i, ro, G), P(i + 1, ro, G), P(i + 1, ro - .03, G - .13), P(i, ro - .03, G - .13)], 'odun'); m.quad([P(i, ro - .2, G - .1), P(i + 1, ro - .2, G - .1), P(i + 1, ro - .22, 0), P(i, ro - .22, 0)], 'koyu')
        if i % 2: x, z = (ro - .12) * np.sin(2 * np.pi * i / n), c + (ro - .12) * np.cos(2 * np.pi * i / n); beam(m, x - .1, x + .1, 0, G - .06, z - .1, z + .1, 'odun', skip='tu')
    zf = c + 3.45; card(m, -.62, .62, G, G + 1.95, zf + .1, 'kapi1', .5, sd='t'); [beam(m, *sorted((s * .62, s * .9)), G, G + 2.05, zf - .5, zf + .2, 'sove', skip='bu') for s in (1, -1)]; pole(m, (-1.12, G + 2.2, zf + .1), (1.12, G + 2.2, zf + .1), .2, 'rulo', 8, caps='ab', cap='kesik', along='u')
    beam(m, -.8, .8, 0, G * .55, c + ro - .1, c + ro + .32, 'odun', skip='bu'); [standard(m, s * 1.75, G, c + 3.85, 1.0) for s in (1, -1)]
    # age 2: the log hall of the smiths; age 3: the khagan's hall with the golden tent on its roof
    sway = lambda y0, y1, a: (lambda p: a * np.sin(np.pi * min(1, max(0, (p[1] - y0) / (y1 - y0))))); ev[2] = kutukev(A); ev[3] = altinotag(A, s3, t3, a3, w3)
    # age 4: the great otağ: a pillared round hall, the upper storey over it
    m = ev[4] = Mesh(A); G = 1.05; terrace(m, G); c = -.95; k = 3.1 / 135; H = G + 1.95      # (H: under the eave)
    E = [(88 * k, H + 1.0), (112 * k, H + .66), (3.1, H + .26), (3.07, H - .02)]; m.w = sway(H - .05, H + 1.05, .03); round_(m, 'sundurma4', v4, E, 0, c, 20, 1); m.w = None; round_(m, 'koyu', [0, 1], [(3.07, H - .02), (2.2, H + .1)], 0, c, 20)
    wr = 2.3
    for i in range(16):
        P = lambda j, y: (wr * np.sin(2 * np.pi * (j - .5) / 16), y, c + wr * np.cos(2 * np.pi * (j - .5) / 16)); q = i % 2; m.quad([P(i, H + .1), P(i + 1, H + .1), P(i + 1, G), P(i, G)], 'duvar4', [(q, 0), (1 - q, 0), (1 - q, 1), (q, 1)])
    for i in range(12):
        t = 2 * np.pi * (i + .5) / 12; x, z = 2.86 * np.sin(t), c + 2.86 * np.cos(t); pole(m, (x, G + .26, z), (x, H - .1, z), .13, 'sutun4', 6); beam(m, x - .18, x + .18, G, G + .28, z - .18, z + .18, 'ayak4', skip='u'); beam(m, x - .22, x + .22, H - .2, H + .02, z - .22, z + .22, 'kirmizi', skip='t')
    dr = 84 * k; D0, D1 = H + .98, H + 1.78; round_(m, 'kasnak4', [0, 1], [(dr, D1), (dr, D0)], 0, c, 20, 1); k2 = 2.32 / 89.5; R = [(r * k2, D1 - .22 + (684 - y) * k2 * 1.08) for r, y in b4]; top = R[0][1]; m.w = sway(D1 - .3, top, .04); round_(m, 'cati4', s4, R, 0, c, 20, 2, -1); m.w = None; round_(m, 'koyu', [0, 1], [(R[-1][0], R[-1][1]), (dr - .05, D1)], 0, c, 20); crowned(m, 'tac4', 0, top - .02, c, R[0][0] + .03, 14, .34)
    zu = c + 2.32; hang(m, -.55, .55, H + .55, D1 - .22, zu + .1, 'sancak4', out=.55)
    zf = c + wr * np.cos(np.pi / 16); card(m, -.7, .7, G, G + 1.75, zf + .08, 'kapi4', .3, sd='lrt'); m.w = lambda p: .06 * max(0, (H - p[1]) / .5); swag(m, -.72, .72, H - .12, c + 2.98, .2, .16, 'bez4', 6, .42); m.w = None
    k = 1.18 / 53
    for s in (1, -1):
        R = rings(y4, k, 825, .2, 1.0, G); m.w = sway(G, R[0][1], .035); wrap(m, 'yan4', u4, R, s * 3.18, 1.25, s * .04, 16); m.w = None; y = R[0][1]; lathe(m, s * 3.18, 1.25, [(.0, y + .72), (.06, y + .5), (.03, y + .4), (.14, y + .26), (.05, y + .14), (.22, y - .03)], 7, 'maden', lambda i, j, e: (.2 + .3 * (i % 2 + e), (.1, .1, .7, .3, .7, 1)[j]))
        standard(m, s * 1.95, G, 3.35, 1.05, 'akkil')
        stele(m, s * 2.95, 3.95)
    return im, {'towncenter': ev}

# ---------- the calm kit (owner 2026-12-23: "grafikleri çok yoğun, göz yoruyor"): stone, wood, plaster and earth painted soft, few marks, no black lines ----------
def soft_noise(g, w, h, n):   # soft clouds that go on without a seam on every side
    m = max(2, n * h // w); a = np.pad(g.random((m, n)), 2, 'wrap'); k = Image.fromarray((a * 255).astype('uint8')).resize((round(w * (n + 4) / n), round(h * (m + 4) / m)), Image.BICUBIC); x, y = round(w * 2 / n), round(h * 2 / m); return np.asarray(k.crop((x, y, x + w, y + h)), float) / 255 - .5
def thatch(A, name, rgb, w=180, h=100, rows=3, seed=1):   # straw laid in rows, its stalks running down the roof
    g = np.random.default_rng(seed); k = 2; W, H = w * k, h * k; q = H / rows; v = np.asarray(Image.fromarray((g.random((rows, W // 5)) * 255).astype('uint8')).resize((W, rows), Image.BICUBIC), float) / 255 - .5; o = np.zeros((H, W, 3)); X = np.arange(W)
    for i in range(rows): e = q * (i + 1) + v[i] * 12; y = np.arange(H)[:, None]; m = (y >= q * i + (v[i - 1] * 12 if i else -99)) & (y < e); t = np.clip((y - q * i) / q, 0, 1); c = np.array(rgb, float) * (1.09 - .2 * t[..., None]) + (v[i] * 26)[None, :, None] - 30 * np.clip(1 - (e - y) / 5, 0, 1)[..., None]; o[m] = np.broadcast_to(c, o.shape)[m]
    A.items.append((name, Image.fromarray(o.clip(0, 255).astype('uint8')).resize((w, h), Image.LANCZOS)))
def wood(A, name, rgb, w=128, h=64, planks=3, seed=1):   # boards lying along u, a thin soft joint between them
    g = np.random.default_rng(seed); k = 2; W, H = w * k, h * k; o = np.zeros((H, W, 3)); b = H / planks
    for i in range(planks):
        y0, y1 = int(b * i), int(b * (i + 1)); c = np.array(rgb, float) * g.uniform(.92, 1.08); q = y1 - y0; v = np.arange(q)[:, None] / q; n = np.asarray(Image.fromarray((g.random((max(4, q // 5), 5)) * 255).astype('uint8')).resize((W, q), Image.BICUBIC), float) / 255 - .5
        l = 9 * (1 - v * 2) * .8 + n * 20; e = np.minimum(np.arange(q), q - 1 - np.arange(q))[:, None]; l = l - 34 * np.clip(1 - e / (1.6 * k), 0, 1); o[y0:y1] = c + l[..., None] * np.array((1.05, 1, .9))
    A.items.append((name, Image.fromarray(o.clip(0, 255).astype('uint8')).resize((w, h), Image.LANCZOS)))
def plain(A, name, rgb, w=96, h=96, amp=12, seed=1, edge=0):   # plaster, cloth or earth: one colour with a few soft clouds; edge: darker towards the foot
    g = np.random.default_rng(seed); n = soft_noise(g, w, h, 5) * amp * 1.5 + soft_noise(g, w, h, 14) * amp * .7; v = np.linspace(0, 1, h)[:, None]; n = n - edge * np.clip(v - .6, 0, 1) * 2.5; A.items.append((name, Image.fromarray((np.array(rgb, float) + n[..., None]).clip(0, 255).astype('uint8'))))
def leaves(A, name, rgb, w=170, h=130, seed=1, size=9., n=900):   # a mass of single leaves, laid from the shade up into the light
    from PIL import ImageDraw
    g = np.random.default_rng(seed); q = 3; W, H = w * q, h * q; im = Image.new('RGB', (W, H), tuple(int(c * .5) for c in rgb)); d = ImageDraw.Draw(im)
    for i in range(n):
        t = i / n; x, y, a = g.uniform(0, W), g.uniform(0, H), g.uniform(-.9, .9) + np.pi / 2; r = size * q * g.uniform(.75, 1.2) * .5; b = r * .46; k = (.62 + .55 * t ** .8) * g.uniform(.92, 1.08); c = tuple(int(min(255, v * k + (10 * t if j < 2 else 0))) for j, v in enumerate(rgb)); e = tuple(int(v * .84) for v in c)
        for dx in (-W, 0, W):
            if -2 * r < x + dx < W + 2 * r:
                P = [(x + dx + np.cos(a) * u * r - np.sin(a) * v * b, y + np.sin(a) * u * r + np.cos(a) * v * b) for u, v in ((-1, 0), (-.45, .8), (.2, .85), (1, 0), (.2, -.85), (-.45, -.8))]; d.polygon(P, fill=c); d.line([P[0], P[3]], fill=e, width=2)
    A.items.append((name, im.resize((w, h), Image.LANCZOS)))
def logend(A, name, a=(206, 164, 112), b=(150, 106, 66), size=40):
    y, x = np.mgrid[0:size, 0:size] - size / 2 + .5; d = np.hypot(x, y) / (size / 2); t = .5 + .5 * np.cos(d * 15); c = np.array(a, float) * (1 - .22 * t[..., None]); c[d > .86] = b; A.items.append((name, Image.fromarray(c.clip(0, 255).astype('uint8'))))
def hides(A, name, w=170, h=110, seed=4, cols=((150, 116, 88), (128, 96, 76), (170, 140, 108), (140, 122, 104))):   # sewn hides: big patches of quiet browns
    g = np.random.default_rng(seed); k = 2; W, H = w * k, h * k; P = np.stack([g.uniform(0, W, 13), g.uniform(0, H, 13)], 1); Y, X = np.mgrid[0:H, 0:W].astype(float); X = X + soft_noise(g, W, H, 8) * 40; Y = Y + soft_noise(g, W, H, 9) * 40
    D_ = np.stack([np.hypot(X - a, Y - b) for a, b in P]); o = np.argsort(D_, 0)[:2]; d = np.take_along_axis(D_, o, 0); c = np.array([cols[i % len(cols)] for i in range(13)], float)[o[0]]; j = np.clip(1 - (d[1] - d[0]) / 7, 0, 1); c = c * (1 - .28 * j[..., None]) + (soft_noise(g, W, H, 10) * 16)[..., None]; A.items.append((name, Image.fromarray(c.clip(0, 255).astype('uint8')).resize((w, h), Image.LANCZOS)))
# (owner 2026-12-24: buildings must be told apart) in the third age the big roofs are felt dyed with roots and leaves, each trade in its own quiet colour, with a pale hem and a row of horn-shaped steps
RENK = dict(barracks=(158, 78, 62), archery=(110, 130, 84), stable=(196, 154, 88), blacksmith=(112, 106, 102), siege=(134, 124, 96), academy=(180, 108, 70), university=(88, 110, 142), market=(186, 118, 78), dock=(108, 140, 146))
def boyali(A, who, w=170, h=120, band=1):
    c = np.array(RENK[who], float); g = np.random.default_rng(len(who)); a = np.broadcast_to(c, (h, w, 3)) + (soft_noise(g, w, h, 5) * 16 + soft_noise(g, w, h, 14) * 8)[..., None]; Y, X = np.mgrid[0:h, 0:w]; v = (Y + .5) / h; pale = np.array((222, 208, 180), float) * .8 + c * .2
    if band:
        t = abs(((X + .5) / w * 9) % 1 - .5) * 2; m = (v > .95) | ((v > .70) & (v < .725)) | ((v > .77) & (v < .77 + .11 * np.floor((1 - t) * 4) / 3)); a = np.where(m[..., None], pale + (soft_noise(g, w, h, 9) * 10)[..., None], a)
    A.items.append(('kecerenk', Image.fromarray(a.clip(0, 255).astype('uint8'))))
CALM = ('zemin', 'duvartas', 'kalas', 'tahta', 'kabuk', 'kesit', 'sivam', 'topraky', 'deri', 'keceham', 'sepet', 'altinr', 'demirr', 'kirec', 'kaya', 'sazdam')
def kit(A):
    flags(A, 'zemin', (172, 158, 138), 180, 5, 2, 4); flags(A, 'duvartas', (164, 150, 132), 150, 4, 5, 5); wood(A, 'kalas', (142, 98, 64), 150, 26, 1, 3); wood(A, 'tahta', (158, 114, 76), 140, 80, 4, 5); wood(A, 'kabuk', (118, 84, 60), 110, 34, 2, 7); logend(A, 'kesit'); plain(A, 'sivam', (214, 190, 150), 110, 90, 12, 2, 16); plain(A, 'topraky', (150, 122, 90), 120, 120, 16, 3)
    hides(A, 'deri'); plain(A, 'keceham', (206, 192, 166), 110, 80, 12, 6); wood(A, 'sepet', (176, 132, 82), 60, 40, 5, 9); plain(A, 'altinr', (214, 164, 62), 24, 24, 14, 8); plain(A, 'demirr', (104, 108, 116), 24, 24, 10, 8); plain(A, 'kirec', (196, 188, 174), 30, 30, 10, 9); plain(A, 'kaya', (140, 134, 126), 80, 80, 20, 11); wood(A, 'sazdam', (196, 158, 92), 110, 90, 9, 12); yerler(A, 150 if A.size[1] < 1024 else 190); A.flat('koyu', (46, 34, 28)); A.flat('kor', (228, 104, 32)); A.flat('odun', (126, 86, 56)); flame_cut(A)
# (owner 2026-12-23: "asfalt olmayacak dediğim ... modern zemin kullanma anlamında demiştim") what a building stands on, as the steppe had it: trodden earth
# that fades into the grass, or a low footing of field stone with rough flat stones lying in the earth. Never dressed paving.
def yer(A, name, stones, size=190, seed=1, rgb=(150, 124, 92), tas=(166, 155, 138)):   # the ground of a whole building seen from above, its front below
    k = 2; n = size * k; g = np.random.default_rng(seed); Y, X = np.mgrid[0:n, 0:n] / n; c = np.array(rgb, float); q = np.maximum(abs(X - .5), abs(Y - .5)) * 2; z = soft_noise(g, n, n, 6) * 26 + soft_noise(g, n, n, 17) * 13 + soft_noise(g, n, n, 40) * 7
    yol = np.exp(-((X - .5 + soft_noise(g, n, n, 5) * .08) / .13) ** 2) * np.clip((Y - .45) * 3, 0, 1); o = c + z[..., None] + yol[..., None] * (15, 12, 8)      # (paler where people walk in)
    if stones:
        m = 15; J = (g.random((m + 2, m + 2, 2)) - .5) * .86; keep = g.random((m + 2, m + 2)); ton = g.uniform(-13, 13, (m + 2, m + 2)); wx, wy = X * m + soft_noise(g, n, n, 14) * .5, Y * m + soft_noise(g, n, n, 13) * .5; i0, j0 = np.floor(wx).astype(int), np.floor(wy).astype(int); d1 = np.full((n, n), 9.); d2 = d1.copy(); w = np.zeros((n, n)); t = w.copy()
        for a in (-1, 0, 1):
            for b_ in (-1, 0, 1): i, j = np.clip(i0 + a + 1, 0, m + 1), np.clip(j0 + b_ + 1, 0, m + 1); d = np.hypot(i0 + a + .5 + J[j, i, 0] - wx, j0 + b_ + .5 + J[j, i, 1] - wy); near = d < d1; d2 = np.where(near, d1, np.minimum(d2, d)); w = np.where(near, keep[j, i], w); t = np.where(near, ton[j, i], t); d1 = np.where(near, d, d1)
        e = np.clip((d2 - d1 - .17) / .1, 0, 1) * (w < stones) * np.clip((.52 - d1) / .1, 0, 1); lit = np.clip((d2 - d1) * 1.4, 0, 1); f = np.array(tas, float) + (t + z * .5 + lit * 9 - 5)[..., None]; o = o * (1 - .16 * np.clip(np.roll(np.roll(e, 3, 0), 2, 1) - e, 0, 1)[..., None]); o = o * (1 - e[..., None]) + f * e[..., None]
    ot = np.clip((q + soft_noise(g, n, n, 11) * .22 - (.9 if stones else .8)) / .13, 0, 1)[..., None]; o = o * (1 - ot) + (np.array((96, 128, 62), float) + z[..., None] * .5) * ot; A.items.append((name, Image.fromarray(o.clip(0, 255).astype('uint8')).resize((size, size), Image.LANCZOS)))
def yerler(A, size=190, seed=1):
    yer(A, 'ytoprak', 0, size, seed); yer(A, 'ytas', .5, size, seed + 1); plain(A, 'basamakt', (160, 150, 134), 120, 40, 22, seed + 2)
    if not any(n == 'duvartas' for n, _ in A.items): flags(A, 'duvartas', (164, 150, 132), 150, 4, 5, 5)
def yuzey(m, P, y, name, box, c=None):   # level ground inside the outline P (seen from above, front to the viewer: counter-clockwise), one picture over the whole box
    X0, X1, Z0, Z1 = box; t = lambda q: ((q[0] - X0) / (X1 - X0), (q[1] - Z0) / (Z1 - Z0)); c = c or (sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P))
    for a, b in zip(P, P[1:] + P[:1]): m.tri([(c[0], y, c[1]), (b[0], y, b[1]), (a[0], y, a[1])], name, [t(c), t(b), t(a)])
def zemin(m, X0, X1, Z0, Z1, G, tas=1, side='duvartas', tw=1.6, seed=0, foot=.05, n=8):   # a footing with worn corners and an uneven edge
    g = np.random.default_rng(seed + 5); a, b, cx, cz = (X1 - X0) / 2, (Z1 - Z0) / 2, (X0 + X1) / 2, (Z0 + Z1) / 2; P = []; k = .34 if tas else .8
    for (sx, sz), ax in (((1, 1), 0), ((1, -1), 1), ((-1, -1), 0), ((-1, 1), 1)):      # corner by corner, rounded, then the side to the next one with a little wave
        A0 = [(sx * (a - k * (1 - np.cos(u))), sz * (b - k * (1 - np.sin(u)))) for u in np.linspace(0, np.pi / 2, 4)]; P += A0[::-1] if sx * sz > 0 else A0
    Q = []
    for p, q in zip(P, P[1:] + P[:1]):
        L = np.hypot(q[0] - p[0], q[1] - p[1]); h = max(1, round(L / 1.15)); u = np.array((-(q[1] - p[1]), q[0] - p[0])) / L; Q += [(p[0] + (q[0] - p[0]) * i / h + (u[0] * v), p[1] + (q[1] - p[1]) * i / h + (u[1] * v)) for i in range(h) for v in [g.uniform(-.05, .05) * (i > 0) * (1.6 if not tas else 1)]]
    P = [(cx + x, cz + z) for x, z in Q]; yuzey(m, P, G, 'ytas' if tas else 'ytoprak', (X0 - .02, X1 + .02, Z0 - .02, Z1 + .02), (cx, cz)); dis = 0.; e = foot if tas else .22
    out = lambda p: (cx + (p[0] - cx) * (1 + e / a), cz + (p[1] - cz) * (1 + e / b))
    for p, q in zip(P, P[1:] + P[:1]):
        L = np.hypot(q[0] - p[0], q[1] - p[1]); u0 = dis / tw % 1; u1 = u0 + L / tw; dis += L
        if u1 > 1: u0, u1 = u0 - (u1 - 1) if u0 >= u1 - 1 else 0, 1
        A_, B_ = out(p), out(q); m.quad([(p[0], G, p[1]), (q[0], G, q[1]), (B_[0], 0, B_[1]), (A_[0], 0, A_[1])][::1], side if tas else 'topraky' if 'topraky' in m.at.at else 'ytoprak', [(u0, 0), (u1, 0), (u1, min(1, G / tw * 1.4)), (u0, min(1, G / tw * 1.4))] if tas else [(.3, .5), (.6, .5), (.6, .6), (.3, .6)])
def basamak(m, w, y, z0, z1, x=0., side='duvartas', tw=1.6): pbox(m, x - w, x + w, 0, y, z0, z1, side, tw, y, skip='bu', top='basamakt', ttw=2.4, tth=.8)      # one worn step
def base(m, w, y, stone, d=None): d = d or w; zemin(m, -w - .06, w + .06, -d - .06, d + .06, y, 1 if stone else 0)
def dik(m, x, z, y0, y1, r=.12, stone=1, cap=1, name='kalas'):   # a square post standing on its foot stone, its bracketed head under the beam
    if stone: beam(m, x - r * 1.7, x + r * 1.7, y0, y0 + .24, z - r * 1.7, z + r * 1.7, 'kirec', skip='u')
    for a, b, c, e in (((-1, 1), (1, 1), 0, 0), ((1, 1), (1, -1), 0, 0), ((1, -1), (-1, -1), 0, 0), ((-1, -1), (-1, 1), 0, 0)): m.quad([(x + a[0] * r, y1, z + a[1] * r), (x + b[0] * r, y1, z + b[1] * r), (x + b[0] * r, y0, z + b[1] * r), (x + a[0] * r, y0, z + a[1] * r)], name, [(0, 0), (0, 1), (1, 1), (1, 0)])
    if cap: beam(m, x - r * 2.1, x + r * 2.1, y1 - .16, y1, z - r * 1.8, z + r * 1.8, name)
def kiris(m, a, b, r=.1, name='kalas'):   # a squared beam from a to b, its ends closed
    pole(m, a, b, r * 1.35, name, 4, caps='ab', cap='kesit', along='u')
def cadirdam(m, hx, hz, ye, yr, on, arka, c=(0, 0), n=5, sag=.14, rim_=None, amp=.07):   # a cloth over a ridge pole that runs along x: the front with the emblem, the back plain; it hangs a little past the beams and moves in the wind
    old = m.w; ye += .1; yr += .16; m.w = lambda p: amp * min(1, max(0, (yr - p[1]) / (yr - ye))) ** 1.5; x, z = c
    F = lambda s: (lambda u, v: (x + (hx * (1 + .03 * v)) * (2 * u - 1) * s, yr - (yr - ye) * v - sag * np.sin(np.pi * v) - .05 * np.sin(np.pi * u) * (1 - v), z + s * hz * v))
    cloth(m, F(1), 4, n, on); cloth(m, F(-1), 4, n, arka); m.w = old
def emblemroof(A, name, f, q, w=300, h=150, fix=None): A.cut(name, f, q, w, h, fix or nosky)
def tomruk(m, x, z, y, L, r, rows, ax='x', seed=0, name='kabuk'):   # a stack of trunks: rows from the ground up
    for j, k in enumerate(rows):
        for i in range(k):
            o = (i - (k - 1) / 2) * r * 2.02; h = y + r + j * r * 1.74; q = .06 * ((i * 7 + j * 5 + seed) % 5 - 2)
            a, b = ((x - L / 2 + q, h, z + o), (x + L / 2 + q, h, z + o)) if ax == 'x' else ((x + o, h, z - L / 2 + q), (x + o, h, z + L / 2 + q)); pole(m, a, b, r, name, 7, caps='ab', cap='kesit', along='u')
def sandik(m, x, y, z, s, name='tahta'): beam(m, x - s, x + s, y, y + s * 1.5, z - s, z + s, name, skip='u')
def kupa(m, x, y, z, r, h, name='sepet', fill=None, n=8):   # basket, tub or barrel
    lathe(m, x, z, [(r, y + h), (r * 1.04, y + h * .6), (r * .78, y)], n, name, lambda i, j, e: ((i % 2 + e) / 2, (0, .4, 1)[j])); disc(m, (x, y + h * .86, z), (0, 1, 0), r * .96, fill or 'koyu', n)
def cuval(m, x, y, z, r, name='keceham'): lathe(m, x, z, [(.16 * r, y + 1.75 * r), (.34 * r, y + 1.62 * r), (.2 * r, y + 1.4 * r), (.85 * r, y + 1.0 * r), (r, y + .45 * r), (.8 * r, y)], 7, name, lambda i, j, e: ((i % 2 + e) / 2, j / 5))
def testi(m, x, y, z, r, name='pismis'): lathe(m, x, z, [(.42 * r, y + 2.3 * r), (.5 * r, y + 2.2 * r), (.36 * r, y + 1.95 * r), (.95 * r, y + 1.35 * r), (r, y + 1.0 * r), (.5 * r, y)], 8, name, lambda i, j, e: ((i % 2 + e) / 2, j / 5))
def kayalik(m, x, z, y, rx, rz, h, seed=0, n=11, name='kaya', arc=(0, 1)):   # a rocky outcrop with broken faces
    g = np.random.default_rng(seed); K = ((1., 0), (.96, .3), (.8, .62), (.52, .88), (0, 1.)); J = 1 + g.uniform(-.13, .13, (n, 5)); Hj = 1 + g.uniform(-.1, .12, (n, 5)); P = lambda i, j: (x + rx * K[j][0] * J[i % n, j] * np.sin(2 * np.pi * (i + .5 * (j % 2)) / n), y + h * K[j][1] * (Hj[i % n, j] if 0 < j < 4 else 1), z + rz * K[j][0] * J[i % n, j] * np.cos(2 * np.pi * (i + .5 * (j % 2)) / n))
    for i in range(n):
        for j in range(4):
            u = (i * 3 + j * 5) % 4 / 5; v = (i * 2 + j * 3) % 4 / 5; q = [P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), P(i, j)]; t = [(u, v), (u + .2, v), (u + .2, v + .2), (u, v + .2)]
            if j < 3: m.quad(q, name, t)
            else: m.tri([q[0], q[2], q[3]], name, t[:3])
def cevher(m, x, y, z, r, seed, name='kaya'): kayalik(m, x, z, y, r, r, r * 1.35, seed, 6, name)
def halat(m, x, y, z, r, name='sepet'):   # a coil of rope
    for k, (a, b) in enumerate(((r, 0), (r * .92, .1))): lathe(m, x, z, [(a - .1, y + b), (a - .1, y + b + .1), (a, y + b + .1), (a, y + b)][::-1] if 0 else [(a - .12, y + b + .09), (a - .05, y + b + .12), (a, y + b + .05), (a - .02, y + b)], 10, name, lambda i, j, e: ((i % 2 + e) / 2, j / 3))
def flama(m, x, y, z, w, h, name, rod=1):   # a banner hanging from a cross rod
    if rod: pole(m, (x - w * .62, y, z), (x + w * .62, y, z), .035, 'odun', 4, caps='ab')
    hang(m, x - w / 2, x + w / 2, y - h, y, z + .03, name, n=2)
def tekne(m, x, y, z, L, a=0.):   # a small boat
    c, s = np.cos(a), np.sin(a); T = lambda u, v, w: (x + u * c + w * s, y + v, z - u * s + w * c); n = 6; X = [-1 + 2 * i / n for i in range(n + 1)]; W = lambda t: .3 * (1 - abs(t) ** 2.4) + .02; H = lambda t: .34 + .16 * t * t
    for t0, t1 in zip(X, X[1:]):
        for q in (1, -1):
            A_ = T(t0 * L / 2, H(t0), q * W(t0) * L / 2.2); B = T(t1 * L / 2, H(t1), q * W(t1) * L / 2.2); C = T(t1 * L / 2 * .86, 0, q * W(t1) * L / 4.5); E = T(t0 * L / 2 * .86, 0, q * W(t0) * L / 4.5); u = [(0, 0), (.5, 0), (.5, .7), (0, .7)]; f = [A_, B, C, E] if q > 0 else [B, A_, E, C]; m.quad(f, 'tahta', u); m.quad([f[1], f[0], f[3], f[2]], 'tahta', u)
        m.quad([T(t0 * L / 2 * .86, .02, -W(t0) * L / 4.5), T(t1 * L / 2 * .86, .02, -W(t1) * L / 4.5), T(t1 * L / 2 * .86, .02, W(t1) * L / 4.5), T(t0 * L / 2 * .86, .02, W(t0) * L / 4.5)], 'kalas', [(0, 0), (.3, 0), (.3, 1), (0, 1)])
    for t in (-.35, .3): A_, B = T(t * L / 2, .3, -W(t) * L / 2.3), T(t * L / 2, .3, W(t) * L / 2.3); pole(m, A_, B, .07, 'kalas', 4, along='u')
def tekerlek(m, x, y, z, r, ax='x', name='kalas'):   # a solid cart wheel
    d = (1, 0, 0) if ax == 'x' else (0, 0, 1); c = np.array((x, y, z), float); k = np.array(d) * .06; pole(m, tuple(c - k), tuple(c + k), r, name, 10, caps='ab', cap='kesit', along='u')
def capa(m, x, y0, z, a, L, w=.09, name='kalas'): kiris(m, (x, y0, z), (x + L * np.sin(a), y0 + L * np.cos(a), z), w, name)
def saz(m, a, b, name='kirmizi'): pass

LATE = 'late'
def bank():      # the treasury: a strong stone room, a purple roof with the golden griffin
    A = Atlas(SRC, size=(1024, 512)); kit(A); f = D + LATE; A.cut('cati', f, (214, 90, 406, 236), 230, 170); T = spot((214, 90, 406, 236)); A.cut('kapi', f, [(281, 252), (327, 246), (327, 349), (282, 355)], 90, 150); A.cut('pencere', f, [(149, 243), (176, 256), (176, 294), (149, 279)], 44, 60); A.flat('mor', (92, 62, 72)); im = A.pack(); m = Mesh(A); G = .34; H = 2.35
    base(m, 2.36, G, 1); pbox(m, -1.72, 1.72, G, G + .5, -1.82, 1.42, 'duvartas', 1.5, .5, skip='ut', foot=.06); pbox(m, -1.72, 1.72, G + .5, H, -1.82, 1.42, 'duvartas', 1.9, 1.3, skip='ut'); w = 1.98; cz = -.2; ap = (0, H + 1.42, cz); L = [(-w, cz + w), (w, cz + w), (w, cz - w), (-w, cz - w)]
    for k in range(4):
        a, b = L[k], L[(k + 1) % 4]; m.tri([ap, (b[0], H + .16, b[1]), (a[0], H + .16, a[1])], 'cati', [T(246, 94), T(402, 168), T(217, 229)]); m.quad([(a[0], H + .16, a[1]), (b[0], H + .16, b[1]), (b[0], H - .08, b[1]), (a[0], H - .08, a[1])], 'mor')
    m.quad([(-w, H - .08, cz + w), (w, H - .08, cz + w), (w, H - .08, cz - w), (-w, H - .08, cz - w)], 'koyu'); lathe(m, 0, cz, [(0, H + 1.95), (.1, H + 1.75), (.05, H + 1.62), (.16, H + 1.48), (.3, H + 1.24)], 8, 'altinr', lambda i, j, e: ((i % 2 + e) / 2, j / 4))
    card(m, -.5, .5, G, G + 1.55, 1.42 + .08, 'kapi', .2, sd=''); beam(m, -.72, .72, G + 1.55, G + 1.8, 1.4, 1.56, 'kirec'); [beam(m, *sorted((s * .5, s * .72)), G, G + 1.55, 1.4, 1.56, 'kirec', skip='u') for s in (1, -1)]
    for x in (-1.2, 1.2): card(m, x - .2, x + .2, G + .85, G + 1.4, 1.42 + .03, 'pencere', .05, sd='lrt')
    for s in (1, -1): beam(m, *sorted((s * 1.0, s * 1.6)), G, G + .3, 1.7, 2.1, 'tahta', skip='u'); beam(m, *sorted((s * .96, s * 1.64)), G + .3, G + .38, 1.66, 2.14, 'altinr'); standard(m, s * 2.1, G, 2.05, .8, 'kil_', 'altinr') if 0 else None; [ball(m, s * 1.3 + a, G + .42, 1.9 + b, .1, 'altinr', 5, 2) for a, b in ((-.16, 0), (0, .06), (.16, -.02))]
    return im, {'bank': m}
def siege():      # the siege workshop: a big open shed, an engine under work
    ev = {}; A = Atlas(SRC, size=(1024, 512)); kit(A); f = D + LATE; emblemroof(A, 'cati', f, [(618, 156), (833, 112), (901, 187), (683, 240)], 330, 160); plain(A, 'arka', (104, 104, 98), 80, 60, 8, 5); A.cut('teker', f, (729, 236, 791, 306), 70, 78); boyali(A, 'siege'); im = A.pack()
    for a in (2, 3, 4):
        Mesh.alias = {'keceham': 'kecerenk'} if a == 2 else {}; m = ev[a] = Mesh(A); G = .3; base(m, 3.35, G, 1); on, ar = ('keceham', 'keceham') if a == 2 else ('cati', 'arka'); E, R = G + 2.5, G + 3.75; c = -.75
        for x in (-2.7, 2.7):
            for z in (c - 1.75, c + 1.75): dik(m, x, z, G, E, .14)
            kiris(m, (x, E + .1, c - 2.0), (x, E + .1, c + 2.0), .1); beam(m, x - .1, x + .1, E, R - .1, c - .1, c + .1, 'kalas', skip='u'); [kiris(m, (x, E + .15, c + s * 1.75), (x, R - .12, c + s * .05), .07) for s in (1, -1)]
        for z in (c - 1.75, c + 1.75): kiris(m, (-3.0, E + .1, z), (3.0, E + .1, z), .1)
        kiris(m, (-3.05, R - .08, c), (3.05, R - .08, c), .1); cadirdam(m, 3.1, 2.3, E + .04, R + .08, on, ar, (0, c), sag=.09)
        # the engine: frame, four wheels, arm with a spoon
        x, z = .9, 1.35
        for s in (1, -1): kiris(m, (x - 1.35, G + .42, z + s * .5), (x + 1.35, G + .42, z + s * .5), .1); [tekerlek(m, x + q, G + .3, z + s * .72, .3, 'z') for q in (-1.0, 1.0)]; kiris(m, (x - .1, G + .45, z + s * .5), (x - .1, G + 1.45, z + s * .5), .1); kiris(m, (x + .8, G + .5, z + s * .5), (x - .05, G + 1.35, z + s * .5), .06)
        [kiris(m, (x + q, G + .42, z - .55), (x + q, G + .42, z + .55), .08) for q in (-1.2, 1.2)]; kiris(m, (x - .1, G + 1.42, z - .6), (x - .1, G + 1.42, z + .6), .1); kiris(m, (x + .3, G + .5, z), (x - 1.3, G + 1.75, z), .08); lathe(m, x - 1.36, z, [(.24, G + 1.95), (.2, G + 1.78), (.06, G + 1.7)], 7, 'kalas', lambda i, j, e: ((i % 2 + e) / 2, j / 2)); ball(m, x - 1.36, G + 1.92, z, .17, 'kirec', 6, 4)
        tomruk(m, -1.5, -1.5, G, 2.0, .16, (4, 3)); disc(m, (2.45, G + .62, -2.35), (0, .1, 1), .62, 'teker', 12, uv=.46); halat(m, -2.2, G, 1.5, .34)
        for i, (px, pz, py) in enumerate(((-1.2, 2.4, 0), (-.85, 2.4, 0), (-1.55, 2.4, 0), (-1.02, 2.7, 0), (-1.38, 2.7, 0), (-1.02, 2.52, .28), (-1.38, 2.52, .28), (-1.2, 2.55, .52))): ball(m, px, G + .17 + py, pz, .18, 'kirec', 6, 4)
        if a == 4: [lathe(m, s * 3.05, c, [(0, R + .55), (.1, R + .32), (.05, R + .2), (.15, R + .02)], 7, 'altinr', lambda i, j, e: ((i % 2 + e) / 2, j / 3)) for s in (1, -1)]
    Mesh.alias = {}; return im, {'siege': ev}
def academy():      # the war school: ochre house under a rust roof with the snow leopard, a sand ring with wooden men before it
    ev = {}; A = Atlas(SRC, size=(1024, 512)); kit(A); f = D + LATE; stele_cuts(A); A.cut('cati', f, [(168, 678), (252, 661), (340, 706), (152, 755)], 330, 120, nosky); plain(A, 'catid', (178, 88, 54), 90, 60, 12, 5); A.cut('kapi', f, [(220, 757), (258, 747), (258, 822), (220, 831)], 90, 140); A.cut('davul', f, [(347, 742), (383, 742), (383, 796), (347, 796)], 70, 90); plain(A, 'kum', (222, 196, 142), 90, 90, 10, 7); plain(A, 'mavi', (58, 88, 176), 40, 30, 10, 3); boyali(A, 'academy'); im = A.pack()
    for a in (2, 3, 4):
        Mesh.alias = {'keceham': 'kecerenk'} if a == 2 else {}; m = ev[a] = Mesh(A); G = .3; base(m, 3.35, G, 1); c = (-.35, -1.45); W, Z, H = 2.3, 1.45, G + 2.25; pbox(m, c[0] - W, c[0] + W, G, G + .45, c[1] - Z, c[1] + Z, 'duvartas', 1.5, .45, skip='ut', foot=.05); pbox(m, c[0] - W, c[0] + W, G + .45, H, c[1] - Z, c[1] + Z, 'sivam', 2.3, 1.8, skip='ut')
        for x in (c[0] - W, c[0] + W):
            for z in (c[1] - Z, c[1] + Z): dik(m, x, z, G, H, .15)
        for z in (c[1] + Z + .04, c[1] - Z - .04): kiris(m, (c[0] - W - .2, H - .06, z), (c[0] + W + .2, H - .06, z), .1)
        w0, z0, w1, z1 = W + .55, Z + .55, W * .42, Z * .3; y0, y1 = H - .08, H + 1.12; q = lambda s, t, n: [(c[0] - w1, y1, c[1] + z1), (c[0] + w1, y1, c[1] + z1), (c[0] + w0, y0, c[1] + z0), (c[0] - w0, y0, c[1] + z0)]
        F = [(q(0, 0, 0), 'cati' if a > 2 else 'keceham'), ([(c[0] + w1, y1, c[1] + z1), (c[0] + w1, y1, c[1] - z1), (c[0] + w0, y0, c[1] - z0), (c[0] + w0, y0, c[1] + z0)], 'catid' if a > 2 else 'keceham'), ([(c[0] + w1, y1, c[1] - z1), (c[0] - w1, y1, c[1] - z1), (c[0] - w0, y0, c[1] - z0), (c[0] + w0, y0, c[1] - z0)], 'catid' if a > 2 else 'keceham'), ([(c[0] - w1, y1, c[1] - z1), (c[0] - w1, y1, c[1] + z1), (c[0] - w0, y0, c[1] + z0), (c[0] - w0, y0, c[1] - z0)], 'catid' if a > 2 else 'keceham')]
        for v, nm in F: m.quad(v, nm); m.quad([v[3], v[2], (v[2][0], y0 - .12, v[2][2]), (v[3][0], y0 - .12, v[3][2])], 'catid' if a > 2 else 'keceham', [(0, .8), (1, .8), (1, 1), (0, 1)])
        o = Mesh(m.at); hip(o, 1.12, .01, 0, .42, 'catid' if a > 2 else 'keceham', [np.array(v, float) for v in ((.5, .9), (.9, .9), (.7, .1), (.5, .1))]); m.join(o, lambda p: (c[0] + p[0], y1 - .04 + p[1], c[1] + p[2] * .55)); m.quad([(c[0] - w0, y0 - .12, c[1] + z0), (c[0] + w0, y0 - .12, c[1] + z0), (c[0] + w0, y0 - .12, c[1] - z0), (c[0] - w0, y0 - .12, c[1] - z0)], 'koyu')
        zf = c[1] + Z; card(m, c[0] - .5, c[0] + .5, G, G + 1.7, zf + .08, 'kapi', .2, sd='lrt'); beam(m, c[0] - .7, c[0] + .7, G + 1.7, G + 1.86, zf, zf + .16, 'kalas'); old = m.w; m.w = lambda p: .08; swag(m, c[0] - .7, c[0] + .7, G + 1.84, zf + .18, .16, .16, 'mavi', 6, .45); m.w = old
        X0, X1, Z0, Z1 = -2.6, 1.3, .75, 3.0; m.quad([(X0, G + .02, Z0), (X1, G + .02, Z0), (X1, G + .02, Z1), (X0, G + .02, Z1)], 'kum')
        for a_, b_ in (((X0 - .2, Z1), (X1 + .2, Z1)), ((X0 - .2, Z0), (X1 + .2, Z0)), ((X0, Z0), (X0, Z1)), ((X1, Z0), (X1, Z1))): pole(m, (a_[0], G + .07, a_[1]), (b_[0], G + .07, b_[1]), .11, 'kabuk', 6, caps='ab', cap='kesit', along='u')
        for x, z in ((-1.7, 1.6), (.2, 2.1)) + (((-.8, 2.5),) if a > 3 else ()): beam(m, x - .3, x + .3, G + .02, G + .12, z - .06, z + .06, 'kalas'); beam(m, x - .06, x + .06, G + .02, G + .12, z - .3, z + .3, 'kalas'); lathe(m, x, z, [(0, G + 1.32), (.13, G + 1.22), (.1, G + 1.04), (.2, G + .96), (.15, G + .55), (.05, G + .5), (.05, G + .1)], 7, 'sepet', lambda i, j, e: ((i % 2 + e) / 2, j / 6)); kiris(m, (x - .42, G + .88, z), (x + .42, G + .88, z), .06)
        x, z = 2.45, 1.2; pole(m, (x, G + .85, z - .3), (x, G + .85, z + .3), .5, 'kalas', 12); disc(m, (x, G + .85, z + .305), (0, 0, 1), .5, 'davul', 12, uv=.46); disc(m, (x, G + .85, z - .305), (0, 0, -1), .5, 'keceham', 12); [kiris(m, (x + s * .5, G, z + t), (x + s * .25, G + .5, z + t), .06) for s in (1, -1) for t in (.25, -.25)]
        for x, z in ((2.55, -1.0),): beam(m, x - .55, x + .55, G + .75, G + .84, z - .05, z + .05, 'kalas'); [beam(m, x + s * .5 - .05, x + s * .5 + .05, G, G + .95, z - .05, z + .05, 'kalas', skip='u') for s in (1, -1)]; [beam(m, x + t - .035, x + t + .035, G + .15, G + 1.05, z + .05, z + .09, 'demirr', skip='u') for t in (-.3, -.1, .1, .3)]
        if a > 2: stele(m, 2.6, 2.7, G, .8)
        if a > 3: [lathe(m, c[0] + s * .9, c[1], [(0, y1 + .75), (.09, y1 + .55), (.05, y1 + .45), (.13, y1 + .3)], 7, 'altinr', lambda i, j, e: ((i % 2 + e) / 2, j / 3)) for s in (0,)]
    Mesh.alias = {}; return im, {'academy': ev}
def kiln(m, x, z, y, r, h, n=14):   # a clay melting tower with iron hoops, fire in its mouth
    lathe(m, x, z, [(r * 1.18, y + .5), (r * 1.24, y)], n, 'duvartas', lambda i, j, e: ((i % 4 + e) / 4, j * .6)); lathe(m, x, z, [(r * .98, y + .52), (r * 1.18, y + .5)], n, 'duvartas', lambda i, j, e: ((i % 4 + e) / 4, j * .2)); K = [(.52, 1), (.56, .88), (.78, .62), (.95, .34), (1., .13), (.98, .12)]
    lathe(m, x, z, [(r * a, y + h * b) for a, b in K], n, 'kil', lambda i, j, e: ((lambda q: q if q <= 1 else 2 - q)((i % 6 + e) / 3), 1 - K[j][1])); lathe(m, x, z, [(r * .4, y + h + .06), (r * .58, y + h + .06), (r * .6, y + h - .16)], n, 'demirr', lambda i, j, e: ((i % 2 + e) / 2, j / 2)); disc(m, (x, y + h - .05, z), (0, 1, 0), r * .46, 'kor', 8)
    for b in (.34, .64): w = np.interp(b, [k[1] for k in K][::-1], [k[0] for k in K][::-1]) * r; lathe(m, x, z, [(w - .03, y + h * b + .1), (w + .05, y + h * b + .07), (w + .07, y + h * b - .07), (w, y + h * b - .1)], n, 'demirr', lambda i, j, e: ((i % 2 + e) / 2, j / 3))
def lumbercamp():
    ev = {}; A = Atlas(SRC, size=(1024, 512)); kit(A); f = D + 'camps'; emblemroof(A, 'cati', f, [(620, 157), (827, 109), (901, 185), (684, 240)], 300, 150); plain(A, 'arka', (104, 116, 70), 80, 60, 10, 5); im = A.pack()
    for a in range(5):
        m = ev[a] = Mesh(A); G = .16 if a < 2 else .24; base(m, 1.92, G, a > 1); c = -.7
        if a < 2:      # a lean-to of hides
            for x in (-1.6, .35): pole(m, (x, G, c + .75), (x, G + 1.5, c + .75), .07, 'kabuk', 6, caps='b', cap='kesit'); pole(m, (x, G, c - .85), (x, G + 1.05, c - .85), .07, 'kabuk', 6, caps='b', cap='kesit'); pole(m, (x, G + .98, c - 1.0), (x, G + 1.5, c + 1.0), .06, 'kabuk', 6, caps='ab', cap='kesit')
            for z, h in ((c + .75, 1.44), (c - .85, 1.06)): pole(m, (-1.8, G + h, z), (.55, G + h, z), .06, 'kabuk', 6, caps='ab', cap='kesit')
            m.w = lambda p: .06 * min(1, max(0, (p[2] - c + 1) / 2)); cloth(m, lambda u, v: (-1.75 + 2.25 * u, G + 1.12 + .48 * v - .1 * np.sin(np.pi * v), c - 1.0 + 2.0 * v), 4, 3, ('deri', 'keceham')[a]); m.w = None
        else:
            E, R = G + 1.6, G + 2.4
            for x in (-1.6, .55):
                for z in (c - .85, c + .85): dik(m, x, z, G, E, .1)
                kiris(m, (x, E + .07, c - 1.0), (x, E + .07, c + 1.0), .07); beam(m, x - .07, x + .07, E, R - .06, c - .07, c + .07, 'kalas', skip='u')
            for z in (c - .85, c + .85): kiris(m, (-1.75, E + .07, z), (.7, E + .07, z), .07)
            kiris(m, (-1.8, R - .06, c), (.75, R - .06, c), .07); cadirdam(m, 1.32, 1.2, E, R + .04, 'cati', 'arka', (-.52, c), 4, .06, amp=.05)
            if a > 3: [lathe(m, x, c, [(0, R + .42), (.08, R + .24), (.04, R + .16), (.12, R + .02)], 6, 'altinr', lambda i, j, e: ((i % 2 + e) / 2, j / 3)) for x in (-1.84, .79)]
        tomruk(m, 1.2, -.9, G, 1.5, .15, ((3, 2), (3, 2), (3, 2, 1), (4, 3, 2), (4, 3, 2, 1))[a], 'z'); tomruk(m, -.65, c, G, 1.4, .12, (3, 2)); x, z = -.95, 1.1; pole(m, (x, G, z), (x, G + .42, z), .27, 'kabuk', 9, caps='b', cap='kesit'); kiris(m, (x + .02, G + .5, z), (x + .55, G + .8, z + .05), .04); beam(m, x - .1, x + .1, G + .4, G + .62, z - .03, z + .03, 'demirr')
        if a > 1:      # sawn boards and the saw horse
            [beam(m, .1 + .02 * (i % 2), 1.5 + .02 * (i % 2), G + .07 * i, G + .07 * i + .06, .3, .75, 'tahta', skip='u') for i in range(5)]
            x, z = .8, 1.35; [kiris(m, (x + s * .4 + t * .18, G, z + q * .0 - .22 * t), (x + s * .4 - t * .18, G + .55, z + .22 * t), .04) for s in (1, -1) for t in (1, -1) for q in (0,)]; pole(m, (x - .75, G + .5, z), (x + .75, G + .5, z), .13, 'kabuk', 7, caps='ab', cap='kesit', along='u')
        else: [pole(m, (.3 + .25 * i, G + .06, 1.2 + .1 * i), (.75 + .25 * i, G + .06, 1.05 + .12 * i), .06, 'kabuk', 5, caps='ab', cap='kesit', along='u') for i in range(3)]
    return im, {'lumbercamp': ev}
def minecamp():
    ev = {}; A = Atlas(SRC, size=(1024, 512)); kit(A); f = D + 'camps'; emblemroof(A, 'cati', f, [(762, 680), (853, 657), (903, 712), (813, 740)], 200, 130); plain(A, 'arka', (190, 130, 54), 60, 50, 10, 5); plain(A, 'altintas', (222, 178, 70), 40, 40, 26, 3); plain(A, 'bakirtas', (150, 104, 92), 40, 40, 26, 4); im = A.pack()
    for a in range(5):
        m = ev[a] = Mesh(A); G = .16 if a < 2 else .24; base(m, 1.92, G, a > 1)
        if a < 2:      # a hide tent on two crossed poles, ore heaped beside it
            x0, x1, z0, h, d = -1.7, -.05, -.45, 1.55, .85; sk = ('deri', 'keceham')[a]
            for x in (x0, x1): [pole(m, (x, G, z0 + s * d), (x, G + h * 1.16, z0 - s * d * .16), .05, 'kabuk', 5, caps='b', cap='kesit') for s in (1, -1)]
            pole(m, (x0 - .15, G + h, z0), (x1 + .15, G + h, z0), .05, 'kabuk', 5, caps='ab', cap='kesit'); m.w = lambda p: .07 * np.sin(np.pi * min(1, max(0, (p[1] - G) / h)))
            for s in (1, -1): cloth(m, lambda u, v, s=s: ((x0 - .05 + (x1 - x0 + .1) * u) if s > 0 else (x1 + .05 - (x1 - x0 + .1) * u), G + h + .03 - h * v, z0 + s * (d * v - .06 * np.sin(np.pi * v))), 3, 3, sk, hem=.04)
            m.tri([(x0, G + h, z0), (x0, G, z0 + d), (x0, G, z0 - d)], sk, [(.5, 0), (1, 1), (0, 1)]); m.tri([(x1 - .1, G + h, z0), (x1 - .1, G, z0 - d), (x1 - .1, G, z0 + d)], 'koyu', [(.5, .5)] * 3); m.w = None
            for i, (x, z, r_, nm) in enumerate(((.95, -1.05, .5, 'kaya'), (1.45, -.7, .36, 'kaya'), (.55, -.75, .3, 'bakirtas'), (1.0, -.5, .3, 'altintas'), (1.35, -.25, .24, 'bakirtas'), (.7, -.3, .22, 'kaya')) + (((1.55, -1.2, .4, 'kaya'), (1.1, -.05, .2, 'altintas')) if a else ())): cevher(m, x, G - .02, z, r_, i + 2, nm)
        else:      # the mouth of the mine in a rock, an awning over the winch
            kayalik(m, -.55, -.95, G - .04, 1.35, 1.0, 1.95, 5, 12); x, z = -.6, .12; beam(m, x - .42, x + .42, G, G + 1.1, z - .3, z - .02, 'koyu', skip='u'); [beam(m, *sorted((x + s * .42, x + s * .6)), G, G + 1.2, z - .5, z + .1, 'kalas', skip='u') for s in (1, -1)]; beam(m, x - .78, x + .78, G + 1.1, G + 1.32, z - .5, z + .16, 'kalas')
            X0, X1, Z0, Z1 = .45, 1.75, -1.0, .35; [dik(m, u, v, G, G + q, .07, cap=0) for u, v, q in ((X0, Z0, 1.75), (X1, Z0, 1.75), (X0, Z1, 1.4), (X1, Z1, 1.4))]; m.w = lambda p: .05; cloth(m, lambda u, v: (X0 - .12 + (X1 - X0 + .24) * u, G + 1.8 - .36 * v - .1 * np.sin(np.pi * v), Z0 - .12 + (Z1 - Z0 + .24) * v), 3, 3, 'cati'); m.w = None
            pole(m, (.7, G + .75, -.3), (1.5, G + .75, -.3), .12, 'sepet', 7, caps='ab', cap='kesit'); [kiris(m, (q, G, -.3), (q, G + .85, -.3), .06) for q in (.68, 1.52)]; kupa(m, 1.1, G + .15, -.3, .16, .3, 'kalas')
            for i, (q, nm) in enumerate(((-1.45, 'altintas'), (-1.0, 'bakirtas'), (-.55, 'altintas'))[:2 + (a > 2)]): sandik(m, q, G, 1.25 + .1 * i, .18); [cevher(m, q + d, G + .22, 1.25 + .1 * i + e, .12, i * 3 + k, nm) for k, (d, e) in enumerate(((-.07, .04), (.08, -.03)))]
        x, z = 1.15, 1.1; [kiris(m, (.2, G + .03, z + s * .2), (1.8, G + .03, z + s * .2), .03, 'demirr') for s in (1, -1)] if a > 1 else None
        if a > 1: pbox(m, x - .38, x + .38, G + .2, G + .62, z - .26, z + .26, 'tahta', .8, .42, skip='t', foot=-.06); m.quad([(x - .36, G + .55, z - .24), (x + .36, G + .55, z - .24), (x + .36, G + .55, z + .24), (x - .36, G + .55, z + .24)], 'altintas' if a > 2 else 'kaya'); [tekerlek(m, x + u, G + .14, z + v, .13, 'z') for u in (-.24, .24) for v in (-.24, .24)]
        else: kupa(m, -.2, G, 1.05, .22, .36, 'sepet', 'bakirtas'); kupa(m, .4, G, 1.3, .2, .32, 'sepet', 'altintas'); kiris(m, (.9, G, .75), (1.25, G + .75, .7), .04); beam(m, .98, 1.5, G + .7, G + .78, .67, .75, 'demirr')
        if a > 3: standard(m, -1.65, G, 1.4, .6, 'koyu', 'altinr')
    return im, {'minecamp': ev}
def storage():
    ev = {}; A = Atlas(SRC, size=(1024, 512)); kit(A); f = D + 'storage-dock'; plain(A, 'pismis', (178, 108, 72), 40, 60, 14, 4); plain(A, 'mavi', (58, 88, 176), 40, 30, 10, 3)
    tp = [(6, 94), (40, 107), (70, 130), (93, 156)]; ts = bent(A, 'saz', f, 246, .32, tp, -52, 52, 220, 110, lambda p: warm(nosky(p))); wp = [(80, 172), (80, 222)]; bent(A, 'orgu', f, 246, .32, wp, -60, -8, 130, 90); A.cut('kapi', f, [(797, 288), (858, 271), (858, 345), (797, 363)], 90, 130)
    N_ = lambda v: (np.interp(v, (0, .3, .7, 1), (765, 758, 754, 752)), np.interp(v, (0, .3, .7, 1), (119, 160, 218, 262))); R_ = lambda v: (np.interp(v, (0, .3, .7, 1), (766, 822, 886, 915)), np.interp(v, (0, .3, .7, 1), (119, 130, 170, 206))); A.warp('altindam', f, lambda U, V: (N_(V)[0] * (1 - U) + R_(V)[0] * U, N_(V)[1] * (1 - U) + R_(V)[1] * U + 10 * V * np.sin(np.pi * U)), 250, 170, nosky); im = A.pack()
    for a in range(5):
        m = ev[a] = Mesh(A); G = .16 if a < 2 else .24; base(m, 1.92, G, a > 1)
        if a < 2:      # a round store of wattle, safe from mice on its platform
            F = G + (.75 if a else .6); w = 1.3; cz = -.35; [pole(m, (s * 1.12, G - .02, cz + t * 1.12), (s * 1.12, F + .5, cz + t * 1.12), .09, 'kabuk', 6, caps='b', cap='kesit') for s in (1, -1) for t in (1, -1)]; beam(m, -w, w, F - .1, F, cz - w, cz + w, 'tahta'); [pole(m, (-w - .12, F - .16, cz + t * 1.12), (w + .12, F - .16, cz + t * 1.12), .07, 'kabuk', 6, caps='ab', cap='kesit', along='u') for t in (1, -1)]
            round_(m, 'orgu', [0, 1], [(.88, F + 1.0), (.9, F)], 0, cz, 16, 4); beam(m, -.26, .26, F, F + .75, cz + .78, cz + .93, 'koyu', skip='u'); [beam(m, *sorted((s * .26, s * .35)), F, F + .82, cz + .74, cz + .97, 'kalas', skip='u') for s in (1, -1)]; beam(m, -.4, .4, F + .75, F + .86, cz + .74, cz + .97, 'kalas'); R3 = [(.06, F + 1.85), (.52, F + 1.62), (.88, F + 1.3), (1.14, F + .92)]; round_(m, 'saz', ts, R3, 0, cz, 16, 4); round_(m, 'koyu', [0, 1], [(1.14, F + .92), (.86, F + .98)], 0, cz, 16)
            [kiris(m, (q, G, cz + 2.0), (q, F + .1, cz + 1.26), .035) for q in (-.18, .18)]; [kiris(m, (-.2, G + (F - G) * t, cz + 2.0 - .74 * t), (.2, G + (F - G) * t, cz + 2.0 - .74 * t), .03) for t in (.25, .5, .75)]; cuval(m, .8, F, cz + 1.0, .2); cuval(m, 1.05, F, cz + .75, .18); testi(m, -1.35, G, 1.2, .2); testi(m, -1.0, G, 1.45, .17); cuval(m, 1.3, G, 1.35, .24)
        else:      # the square granary under its golden thatch
            H = G + 1.55; w = 1.28; cz = -.25; pbox(m, -w, w, G, G + .35, cz - w, cz + w, 'duvartas', 1.3, .35, skip='ut', foot=.04); pbox(m, -w, w, G + .35, H, cz - w, cz + w, 'sivam', 1.8, 1.3, skip='ut'); [dik(m, s * w, cz + t * w, G, H, .11) for s in (1, -1) for t in (1, -1)]
            m.w = lambda p: .02; fourroof(m, 'altindam', [(.0, H + 1.36), (.72, H + 1.12), (1.32, H + .55), (1.62, H - .05)], (0, .3, .7, 1), 0, cz, 1., .12); m.w = None; m.quad([(-1.6, H - .14, cz + 1.6), (1.6, H - .14, cz + 1.6), (1.6, H - .14, cz - 1.6), (-1.6, H - .14, cz - 1.6)], 'koyu')
            zf = cz + w; card(m, -.36, .36, G, G + 1.2, zf + .07, 'kapi', .15, sd='lrt'); beam(m, -.5, .5, G + 1.2, G + 1.32, zf, zf + .14, 'kalas'); cuval(m, -1.1, G, 1.45, .24); cuval(m, -.7, G, 1.6, .2); kupa(m, .85, G, 1.45, .22, .36, 'sepet', 'altinr'); testi(m, 1.4, G, 1.2, .2); testi(m, 1.55, G, .8, .17)
            if a > 2: m.w = lambda p: .06; swag(m, -.5, .5, G + 1.44, zf + .16, .08, .16, 'mavi', 5, 0); m.w = None
            if a > 3: lathe(m, 0, cz, [(0, H + 1.85), (.09, H + 1.65), (.05, H + 1.55), (.16, H + 1.36)], 7, 'altinr', lambda i, j, e: ((i % 2 + e) / 2, j / 3))
    return im, {'storage': ev}

def stripes(A, name, a, b, n=5, w=120, h=80, seed=1):   # a woven cloth with soft stripes running down it
    g = np.random.default_rng(seed); u = (np.arange(w) + .5) / w * n; t = np.clip((np.abs((u % 1) - .5) - .22) * w / n / 2.5 + .5, 0, 1)[None, :, None]; c = np.array(a, float) * (1 - t) + np.array(b, float) * t; A.items.append((name, Image.fromarray((np.broadcast_to(c, (h, w, 3)) + (soft_noise(g, w, h, 7) * 14)[..., None]).clip(0, 255).astype('uint8'))))
def balbal_cuts(A): f = D + 'temple'; A.cut('balbal', f, [(247, 264), (298, 264), (298, 390), (247, 390)], 90, 200, lambda p: nosky(p)); A.cut('tas5', f, (262, 340, 284, 356), 40, 30)
def balbal(m, x, z, y, k=1.):   # a stone ancestor holding his cup
    beam(m, x - .3 * k, x + .3 * k, y, y + .14 * k, z - .26 * k, z + .26 * k, 'tas5', skip='u'); lathe(m, x, z, [(r_ * k, y + h * k) for r_, h in ((.0, 1.62), (.1, 1.53), (.16, 1.34), (.17, 1.2), (.14, 1.1), (.27, .98), (.3, .72), (.26, .5), (.29, .16), (.2, .14))], 8, 'balbal', lambda i, j, e: (.5 + .44 * np.sin(2 * np.pi * (i + e + .5) / 8) * (1 if np.cos(2 * np.pi * (i + e + .5) / 8) > -.1 else .3) * (.06, .4, .55, .6, .5, .85, .95, .85, .95, .8)[j], (.01, .06, .16, .25, .31, .4, .55, .7, .86, .9)[j]))
def kukla(m, x, y, z):   # a wooden man to strike at
    beam(m, x - .3, x + .3, y, y + .1, z - .06, z + .06, 'kalas'); beam(m, x - .06, x + .06, y, y + .1, z - .3, z + .3, 'kalas'); lathe(m, x, z, [(0, y + 1.32), (.13, y + 1.22), (.1, y + 1.04), (.2, y + .96), (.15, y + .55), (.05, y + .5), (.05, y + .1)], 7, 'sepet', lambda i, j, e: ((i % 2 + e) / 2, j / 6)); kiris(m, (x - .42, y + .88, z), (x + .42, y + .88, z), .06)
def alem(m, x, y, z, k=1.): lathe(m, x, z, [(0, y + .5 * k), (.055 * k, y + .3 * k), (.02 * k, y + .2 * k), (.075 * k, y + .15 * k), (.075 * k, y + .08 * k), (.03 * k, y)], 6, 'altinr', lambda i, j, e: ((i % 2 + e) / 2, j / 5))   # a gilded spear-ball on a ridge or a crown
def postcadir(m, x0, x1, z0, G, h, d, sk):   # a hide tent on two crossed pairs of poles, open at its right end
    for x in (x0, x1): [pole(m, (x, G, z0 + s * d), (x, G + h * 1.16, z0 - s * d * .16), .05, 'kabuk', 5, caps='b', cap='kesit') for s in (1, -1)]
    old = m.w; pole(m, (x0 - .15, G + h, z0), (x1 + .15, G + h, z0), .05, 'kabuk', 5, caps='ab', cap='kesit'); m.w = lambda p: .07 * np.sin(np.pi * min(1, max(0, (p[1] - G) / h)))
    for s in (1, -1): cloth(m, lambda u, v, s=s: ((x0 - .05 + (x1 - x0 + .1) * u) if s > 0 else (x1 + .05 - (x1 - x0 + .1) * u), G + h + .03 - h * v, z0 + s * (d * v - .06 * np.sin(np.pi * v))), 3, 3, sk, hem=.04)
    m.tri([(x0, G + h, z0), (x0, G, z0 + d), (x0, G, z0 - d)], sk, [(.5, 0), (1, 1), (0, 1)]); m.tri([(x1 - .1, G + h, z0), (x1 - .1, G, z0 - d), (x1 - .1, G, z0 + d)], 'koyu', [(.5, .5)] * 3); m.w = old
def university():      # the lodge of wisdom: a wide round hall under a night-blue cloth of deer, sun and stars; rune stones and stone ancestors before it, no dome, no tower
    ev = {}; A = Atlas(SRC, size=(1024, 512)); kit(A); f = D + 'university'; stele_cuts(A); balbal_cuts(A); tp = [(89, 271), (237, 351), (385, 432)]; ts = bent(A, 'gok', f, 576, .2, tp, -39, 39, 400, 190, lambda p: over(nosky(p), .32, .54, .8, 1, .24)); A.cut('kapi', f, (412, 588, 496, 690), 100, 140); plain(A, 'gokalt', (62, 74, 98), 40, 30, 8, 3); plain(A, 'mavi', (58, 88, 176), 40, 30, 10, 3); plain(A, 'rulo', (224, 204, 160), 30, 20, 8, 3); boyali(A, 'university', 84, 46); im = A.pack()
    for a in (2, 3, 4):
        Mesh.alias = {'keceham': 'kecerenk'} if a == 2 else {}; m = ev[a] = Mesh(A); G = .32; H = G + 1.95; cz = -.55; on = 'gok' if a > 2 else 'keceham'; tt = ts if a > 2 else [0, .5, 1]; base(m, 3.35, G, 1)
        round_(m, 'duvartas', [0, 1], [(2.42, G + .42), (2.48, G)], 0, cz, 12, 1, -.5); round_(m, 'sivam', [0, 1], [(2.36, H), (2.36, G + .42)], 0, cz, 12, 3, -.5); round_(m, 'kirec', [0, 1], [(2.36, G + .44), (2.44, G + .4)], 0, cz, 12, 3, -.5)
        for i in range(12):
            if i % 2 == 0: t = 2 * np.pi * (i + .5) / 12; dik(m, 2.42 * np.sin(t), cz + 2.42 * np.cos(t), G, H, .12)
        m.w = felt(m, H - .3, H + 1.8, .05); round_(m, on, tt, [(.52, H + 1.42), (1.66, H + .72), (2.86, H - .08)], 0, cz, 24, 6, -3); m.w = lambda p: .06; round_(m, 'gokalt' if a > 2 else 'keceham', [0, 1], [(2.86, H - .08), (2.84, H - .24)], 0, cz, 24, 6, -3); m.w = None
        P = lambda i, r_, y: (r_ * np.sin(2 * np.pi * i / 24), y, cz + r_ * np.cos(2 * np.pi * i / 24)); [m.quad([P(i + 1, 2.3, H - .06), P(i, 2.3, H - .06), P(i, 2.84, H - .22), P(i + 1, 2.84, H - .22)], 'koyu') for i in range(24)]
        lathe(m, 0, cz, [(.42, H + 1.6), (.6, H + 1.58), (.62, H + 1.36)], 14, 'kalas', lambda i, j, e: ((i % 4 + e) / 4, j / 2)); disc(m, (0, H + 1.52, cz), (0, 1, 0), .46, 'koyu', 12); [kiris(m, (-.44 * c, H + 1.6, cz - .44 * s), (.44 * c, H + 1.6, cz + .44 * s), .035) for c, s in ((1, 0), (0, 1))]
        zf = cz + 2.36 * np.cos(np.pi / 12); card(m, -.55, .55, G, G + 1.5, zf + .1, 'kapi', .2, sd='lrt'); [beam(m, *sorted((s * .55, s * .7)), G, G + 1.62, zf - .05, zf + .14, 'kalas', skip='u') for s in (1, -1)]; beam(m, -.8, .8, G + 1.5, G + 1.66, zf - .05, zf + .16, 'kalas')
        if a > 2: m.w = lambda p: .08; swag(m, -.75, .75, G + 1.62, zf + .18, .14, .16, 'mavi', 6, .4); m.w = None
        for s in ((1, -1) if a > 2 else (-1,)): stele(m, s * 1.35, 2.45, G, .95)
        for x, z in ((-2.75, 2.35), (2.75, 2.35))[:1 if a < 3 else 2]: balbal(m, x, z, G, .95)
        x, z = -2.65, .75; beam(m, x - .42, x + .42, G + .42, G + .5, z - .24, z + .24, 'tahta'); [beam(m, x + s * .34 - .05, x + s * .34 + .05, G, G + .42, z - .2, z + .2, 'kalas', skip='u') for s in (1, -1)]; [pole(m, (x - .3, G + .57 + q * .11, z + d), (x + .3, G + .57 + q * .11, z + d), .06, 'rulo', 6, caps='ab', cap='kirec') for d, q in ((-.12, 0), (.02, 0), (.15, 0), (-.05, 1), (.09, 1))]
        if a > 3:      # the sky globe
            x, z, y = 2.65, .75, G + 1.05; [kiris(m, (x + s * .3, G, z), (x, G + .55, z), .05) for s in (1, -1)]; ball(m, x, y, z, .11, 'altinr', 6, 4); alem(m, 0, H + 1.62, cz, 1.2); n = 14
            for q in range(3):
                e1 = np.array([(1, 0, 0), (0, 0, 1), (.7, .0, .7)][q], float); e2 = np.array([(0, 1, 0), (.35, .94, 0), (-.5, .7, .5)][q], float); C = np.array((x, y, z)); V = lambda i, r_: tuple(C + r_ * (np.cos(2 * np.pi * i / n) * e1 + np.sin(2 * np.pi * i / n) * e2))
                for i in range(n): t = [V(i, .5), V(i + 1, .5), V(i + 1, .42), V(i, .42)]; m.quad(t, 'altinr'); m.quad([t[1], t[0], t[3], t[2]], 'altinr')
    Mesh.alias = {}; return im, {'university': ev}
def tezgah(m, x, z, y, w, d, name, h=1.45, mal=0):   # a stall: four posts, a striped cloth falling to the front, a counter with its goods
    for s in (-w, w): dik(m, x + s, z - d, y, y + h + .32, .055, 0, 0); dik(m, x + s, z + d, y, y + h, .055, 0, 0)
    old = m.w; m.w = lambda p: .07 * np.sin(np.pi * min(1, max(0, (p[2] - z + d) / (2 * d)))) + .03; cloth(m, lambda u, v: (x - w - .12 + (2 * w + .24) * u, y + h + .42 - .38 * v - .07 * np.sin(np.pi * v), z - d - .14 + (2 * d + .32) * v), 3, 3, name, hem=.12); m.w = old
    beam(m, x - w + .1, x + w - .1, y + .46, y + .56, z - .1, z + d - .06, 'tahta'); beam(m, x - w + .16, x + w - .16, y, y + .46, z, z + d - .14, 'kalas', skip='u'); t = y + .56; q = z + d * .45
    if mal == 0: [pole(m, (x - w + .2, t + .1 + .17 * j, q + g), (x + w - .2, t + .1 + .17 * j, q + g), .095, c, 7, caps='ab', cap='keceham') for g, j, c in ((-.1, 0, 'halikir'), (.1, 0, 'halimav'), (0, 1, 'halisar'))]
    if mal == 1:
        for i in range(3): k = x - w + .3 + i * (2 * w - .6) / 2; kupa(m, k, t, q, .17, .2, 'sepet', ('elma', 'altinr', 'yesil')[i]); [ball(m, k + a, t + .2, q + b, .07, ('elma', 'altinr', 'yesil')[i], 5, 2) for a, b in ((-.06, .04), (.07, .02), (0, -.07))]
    if mal == 2: [testi(m, x - w + .28 + i * .28, t, q, .11, ('pismis', 'altinr')[i % 2]) for i in range(int((2 * w - .4) / .28) + 1)]
    if mal == 3: [cuval(m, x - w + .32 + i * .36, y, z + d + .22, .17) for i in range(3)]; [testi(m, x - w + .32 + i * .4, t, q, .1) for i in range(3)]
def market():      # the market: from two hide stalls to a long pavilion with its row of striped awnings
    ev = {}; A = Atlas(SRC, size=(1024, 512)); kit(A); f = D + 'market'; A.cut('levha', f, [(512, 274), (660, 282), (660, 362), (512, 354)], 200, 120); stripes(A, 'cizgi1', (72, 134, 132), (226, 212, 182), 5, seed=1); stripes(A, 'cizgi2', (206, 158, 74), (164, 82, 56), 5, seed=2); stripes(A, 'cizgi3', (196, 106, 58), (228, 206, 168), 5, seed=3); stripes(A, 'cizgi4', (150, 62, 66), (226, 208, 178), 5, seed=4)
    stripes(A, 'cati', (160, 74, 58), (190, 104, 72), 9, 240, 110, 5); plain(A, 'halikir', (158, 62, 54), 40, 30, 14, 1); plain(A, 'halimav', (74, 108, 122), 40, 30, 14, 2); plain(A, 'halisar', (204, 154, 80), 40, 30, 14, 3); plain(A, 'elma', (188, 56, 46), 20, 20, 10, 4); plain(A, 'yesil', (124, 142, 70), 20, 20, 10, 5); plain(A, 'pismis', (178, 108, 72), 40, 60, 14, 4); plain(A, 'mavi', (58, 88, 176), 40, 30, 10, 3); boyali(A, 'market', 120, 80); im = A.pack()
    for a in range(1, 5):
        Mesh.alias = {'keceham': 'kecerenk'} if a == 2 else {}; m = ev[a] = Mesh(A); G = .2 if a < 2 else .3; base(m, 3.35, G, a > 1); T = ('deri', 'keceham', 'deri', 'keceham') if a < 2 else ('cizgi1', 'cizgi2', 'cizgi3', 'cizgi4')
        if a < 2: postcadir(m, -2.6, .2, -1.7, G, 1.7, 1.0, 'keceham'); tezgah(m, 1.9, -1.5, G, .85, .55, 'deri', mal=2); tezgah(m, -1.8, 1.5, G, .85, .55, 'deri', mal=0); tezgah(m, 1.6, 1.6, G, .85, .55, 'keceham', mal=1); [cuval(m, x, G, z, .24) for x, z in ((.7, -1.2), (1.0, -.85), (-.2, 2.6))]; testi(m, -.2, G, -.4, .2)
        else:      # the long pavilion: three open bays under one cloth
            H, z0, z1 = G + 2.0, -3.0, -1.35; pbox(m, -2.55, 2.55, G, H, z0, z0 + .5, 'sivam', 2.5, 1.9, skip='ut'); [pbox(m, *sorted((s * 2.55, s * 2.3)), G, H, z0 + .5, z1, 'sivam', 1.6, 1.9, skip='ut') for s in (1, -1)]; m.quad([(-2.3, H - .02, z0 + .52), (2.3, H - .02, z0 + .52), (2.3, G, z0 + .52), (-2.3, G, z0 + .52)], 'koyu')
            for x in (-2.55, -.85, .85, 2.55): dik(m, x, z1, G, H, .11)
            for x in (-2.55, 2.55): dik(m, x, z0, G, H, .11)
            kiris(m, (-2.9, H + .06, z1), (2.9, H + .06, z1), .1); kiris(m, (-2.9, H + .06, z0), (2.9, H + .06, z0), .1); c = (z0 + z1) / 2; kiris(m, (-2.95, H + 1.0, c), (2.95, H + 1.0, c), .1); [m.tri([(s * 2.5, H + 1.0, c), (s * 2.5, H, z1 if s < 0 else z0), (s * 2.5, H, z0 if s < 0 else z1)], 'sivam', [(.5, 0), (1, 1), (0, 1)]) for s in (1, -1)]
            cadirdam(m, 2.95, 1.42, H + .02, H + 1.06, 'cati' if a > 2 else 'keceham', 'cati' if a > 2 else 'keceham', (0, c), 4, .06, amp=.05)
            for x in (-1.7, 1.7): beam(m, x - .72, x + .72, G + .62, G + .72, z1 - .32, z1 + .06, 'tahta'); beam(m, x - .68, x + .68, G, G + .62, z1 - .22, z1 - .04, 'kalas', skip='u')
            [testi(m, x, G + .72, z1 - .15, .12, c_) for x, c_ in ((-2.15, 'pismis'), (-1.8, 'altinr'), (-1.45, 'pismis'))]; [kupa(m, x, G + .72, z1 - .14, .16, .18, 'sepet', c_) for x, c_ in ((1.3, 'elma'), (1.7, 'yesil'), (2.1, 'altinr'))]
            z = c + 1.56; card(m, -.78, .78, H - .12, H + .82, z, 'levha', .1); [beam(m, s * .6 - .05, s * .6 + .05, H - .12, H + .5, z - .2, z - .1, 'kalas') for s in (1, -1)]
            if a > 2: m.w = lambda p: .08; swag(m, -.78, .78, H - .16, z1 + .16, .16, .18, 'mavi', 6, 0); m.w = None
            S = [(-2.25, .55, 0, 0), (2.25, .65, 3, 1)] + ([(-2.05, 2.3, 1, 2)] if a > 2 else []) + ([(2.0, 2.35, 2, 0)] if a > 3 else [])
            for x, z, c_, g in S: tezgah(m, x, z, G, .8, .5, T[c_], 1.35, g)
            beam(m, -.6, .6, G + .42, G + .54, 1.0, 1.6, 'kirec'); [beam(m, s * .4 - .09, s * .4 + .09, G, G + .42, 1.1, 1.5, 'kirec', skip='u') for s in (1, -1)]      # the weighing table with its scales
            lathe(m, 0, 1.3, [(0, G + 1.4), (.06, G + 1.32), (.03, G + 1.2), (.05, G + .75), (.16, G + .6), (.18, G + .54)], 7, 'altinr', lambda i, j, e: ((i % 2 + e) / 2, j / 5)); beam(m, -.42, .42, G + 1.16, G + 1.21, 1.27, 1.33, 'altinr'); [(pole(m, (s * .4, G + .86, 1.3), (s * .4, G + 1.18, 1.3), .012, 'odun', 3), lathe(m, s * .4, 1.3, [(.15, G + .88), (.04, G + .8)], 7, 'altinr', lambda i, j, e: ((i % 2 + e) / 2, j)), disc(m, (s * .4, G + .875, 1.3), (0, 1, 0), .14, 'altinr', 7)) for s in (1, -1)]
            if a > 3: [alem(m, s * 2.9, H + 1.14, c, .8) for s in (1, -1)]
    Mesh.alias = {}; return im, {'market': ev}
def iskele(m, z0, z1, w, y, piles):   # a jetty on its piles, seen above and under the water
    pbox(m, -w, w, y - .13, y, z0, z1, 'kalas', 1.4, .13, skip='', top='tahta', ttw=2 * w, tth=.95, mirror=False)
    for z in piles: [pole(m, (s * (w + .06), -1.7, z), (s * (w + .06), y + .42, z), .12, 'kabuk', 7, caps='b', cap='kesit') for s in (1, -1)]; lathe(m, (w + .06), z, [(.15, y + .28), (.15, y + .14)], 7, 'sepet', lambda i, j, e: ((i % 2 + e) / 2, j))
def dock():      # the harbour: a fishing camp with a jetty, then a stone quay with a crane (+z: the water; 10.35 long, drawn at its own size)
    ev = {}; A = Atlas(SRC, size=(1024, 512)); kit(A); f = D + 'storage-dock'; emblemroof(A, 'cati', f, [(678, 654), (790, 620), (842, 680), (736, 714)], 260, 140); plain(A, 'arka', (92, 124, 132), 60, 50, 10, 5); plain(A, 'balik', (150, 168, 176), 30, 30, 14, 6); plain(A, 'pismis', (178, 108, 72), 40, 60, 14, 4); plain(A, 'mavi', (58, 88, 176), 40, 30, 10, 3); boyali(A, 'dock', 120, 80); im = A.pack()
    for a in range(5):
        Mesh.alias = {'keceham': 'kecerenk'} if a == 2 else {}; m = ev[a] = Mesh(A); G = .55; Z0, Z1 = -5.15, -.1; W = 3.3; st = a > 1; pbox(m, -W, W, 0, G, Z0, Z1, 'duvartas' if st else 'topraky', 1.6, G, skip='u', top='tahta' if st else 'topraky', ttw=2.2 if st else 2.6, tth=.9 if st else 2.5)
        for q, (u0, u1) in (('f', (-W, W)),): m.quad([(-W, .02, Z1), (W, .02, Z1), (W, -1.7, Z1 - .1), (-W, -1.7, Z1 - .1)], 'duvartas' if st else 'topraky')
        for s in (1, -1): x = s * W; e = [(x, .02, Z1), (x, .02, Z0), (x, -1.7, Z0), (x, -1.7, Z1)]; m.quad(e if s > 0 else [e[1], e[0], e[3], e[2]], 'duvartas' if st else 'topraky')
        iskele(m, -.5, 5.2, .9 if a < 2 else 1.15, G + .04, (.6, 2.1, 3.6, 5.05))
        if a < 2:      # hide tent, fish on a rack, the boat drawn up
            postcadir(m, -2.8, -.6, -3.4, G, 1.65, .95, ('deri', 'keceham')[a]); x0, x1, z = .4, 2.7, -3.6; [kiris(m, (x, G, z + s * .3), (x, G + 1.5, z - s * .05), .045) for x in (x0, x1) for s in (1, -1)]; pole(m, (x0 - .15, G + 1.42, z), (x1 + .15, G + 1.42, z), .045, 'kabuk', 5, caps='ab', cap='kesit')
            [lathe(m, x0 + .3 + i * .34, z, [(.0, G + 1.36), (.09, G + 1.18), (.07, G + .95), (.02, G + .86), (.08, G + .76)], 5, 'balik', lambda i, j, e: ((i % 2 + e) / 2, j / 4)) for i in range(6)]; tekne(m, 2.1, G, -1.55, 2.3, .5); kupa(m, -2.3, G, -1.5, .28, .36, 'sepet', 'balik'); kupa(m, -1.7, G, -1.2, .24, .3, 'sepet', 'balik'); halat(m, -1.9, G, -2.0, .3)
            if a: kupa(m, -2.75, G, -2.05, .22, .42, 'kalas', 'mavi' if 0 else 'koyu'); sandik(m, .1, G, -2.4, .24)
        else:
            c = -3.7; E, R = G + 1.75, G + 2.7; [dik(m, x, c + s * 1.0, G, E, .11) for x in (-2.7, .1) for s in (1, -1)]; [kiris(m, (-3.0, E + .06, c + s * 1.0), (.4, E + .06, c + s * 1.0), .08) for s in (1, -1)]; [(kiris(m, (x, E + .06, c - 1.15), (x, E + .06, c + 1.15), .08), beam(m, x - .08, x + .08, E, R - .1, c - .08, c + .08, 'kalas', skip='u')) for x in (-2.7, .1)]; kiris(m, (-3.05, R - .06, c), (.45, R - .06, c), .08)
            cadirdam(m, 1.78, 1.38, E, R + .04, 'cati' if a > 2 else 'keceham', 'arka' if a > 2 else 'keceham', (-1.3, c), 4, .06, amp=.06); pbox(m, -2.6, 0, G, G + .7, c - .95, c - .85, 'tahta', 1.4, .7, skip='u'); sandik(m, -2.2, G, c - .3, .3); sandik(m, -1.5, G, c - .35, .26); sandik(m, -2.15, G + .45, c - .3, .22); kupa(m, -.8, G, c - .2, .26, .6, 'kalas'); kupa(m, -.3, G, c - .4, .24, .55, 'kalas')
            x, z = 2.2, -1.5; beam(m, x - .5, x + .5, G, G + .16, z - .5, z + .5, 'kalas', skip='u'); kiris(m, (x, G + .1, z), (x, G + 2.3, z), .13); kiris(m, (x, G + 2.2, z - .35), (x, G + 2.75, z + 2.1), .1); kiris(m, (x, G + 1.0, z + .05), (x, G + 2.45, z + 1.1), .07); pole(m, (x, G + 1.35, z + 2.0), (x, G + 2.7, z + 2.0), .025, 'sepet', 4); sandik(m, x, G + .85, z + 2.0, .27); pole(m, (x - .35, G + .75, z - .25), (x + .35, G + .75, z - .25), .17, 'sepet', 8, caps='ab', cap='kesit')      # the crane, a crate on its rope
            halat(m, -2.6, G, -1.0, .34); tekne(m, -2.1, .3, 1.3, 2.4, 1.45); kupa(m, 1.0, G, -3.0, .25, .55, 'kalas')
            if a > 2: x, z = 2.7, -4.6; pole(m, (x, G, z), (x, G + 3.1, z), .06, 'odun', 6); flama(m, x + .42, G + 2.85, z, .62, 1.2, 'mavi'); alem(m, x, G + 3.08, z, .7)
            if a > 3: [alem(m, x, R + .16, c, .8) for x in (-3.0, .4)]; [(dik(m, s * 1.22, 5.05, G, G + 1.15, .06, 0, 0), bowl(m, s * 1.22, G + 1.15, 5.05, .2, 'demirr')) for s in (1, -1)]
    Mesh.alias = {}; return im, {'dock': ev}
def saman(m, x, y, z, L=.55, r_=.17, ax='x'):   # a tied sheaf
    e = (L / 2, 0, 0) if ax == 'x' else (0, 0, L / 2); C = np.array((x, y + r_, z)); pole(m, tuple(C - e), tuple(C + e), r_, 'sazdam', 7, caps='ab', cap='altinr', along='u'); pole(m, tuple(C - np.array(e) * .12), tuple(C + np.array(e) * .12), r_ * 1.08, 'kalas', 7)
def saban(m, x, y, z): kiris(m, (x - .5, y + .12, z), (x + .55, y + .3, z), .05); kiris(m, (x - .2, y + .15, z), (x - .62, y + .72, z), .04); m.quad([(x - .32, y + .16, z + .05), (x + .02, y + .2, z + .05), (x - .02, y - .02, z + .12), (x - .3, y, z + .14)], 'demirr'); m.quad([(x + .02, y + .2, z + .05), (x - .32, y + .16, z + .05), (x - .3, y, z + .14), (x - .02, y - .02, z + .12)], 'demirr')
def farmmill():      # the barn in the middle of the fields: a round thatched store, then a long one with its hay
    ev = {}; A = Atlas(SRC, size=(1024, 512)); kit(A); f = D + 'ciftlik-kapi'; tp = [(6, 130), (50, 158), (90, 188), (131, 224)]; ts = bent(A, 'saz', f, 247, .29, tp, -52, 52, 220, 120, nosky); thatch(A, 'samandam', (206, 168, 98), 200, 110, 4, 3); plain(A, 'mavi', (58, 88, 176), 40, 30, 10, 3); im = A.pack()
    for a in range(1, 5):
        m = ev[a] = Mesh(A); G = .1 if a < 3 else .2; base(m, 1.9, G, a > 2)
        if a < 2:
            F = G; z = -.35; round_(m, 'sepet', [0, 1], [(1.06, F + 1.05), (1.1, F)], 0, z, 16, 2); [round_(m, 'kalas', [0, .6], [(1.12, F + h + .1), (1.13, F + h)], 0, z, 16, 4) for h in (.25, .85)]; R3 = [(.0, F + 2.15), (.55, F + 1.82), (1.05, F + 1.4), (1.5, F + .9)]; m.w = lambda p: .015; round_(m, 'saz', ts, R3, 0, z, 16, 4); round_(m, 'koyu', [0, 1], [(1.5, F + .9), (1.05, F + 1.0)], 0, z, 16); m.w = None
            beam(m, -.34, .34, F, F + .9, z + .95, z + 1.13, 'koyu', skip='u'); [beam(m, *sorted((s * .34, s * .45)), F, F + .95, z + .9, z + 1.18, 'kalas', skip='u') for s in (1, -1)]; saman(m, -1.35, G, 1.05); saman(m, -1.2, G, 1.4); saman(m, -1.28, G + .28, 1.22); saban(m, .55, G, 1.45); cuval(m, 1.4, G, .95, .24); cuval(m, 1.5, G, .5, .2)
        else:
            H = G + 1.15; w, d, c = 1.42, .95, -.55; wall = 'sepet' if a < 3 else 'sivam'; pbox(m, -w, w, G, H, c - d, c + d, wall, 1.4 if a > 2 else .7, 1.2 if a > 2 else .5, skip='ut')
            if a > 2: pbox(m, -w, w, G, G + .3, c - d - .05, c + d + .05, 'duvartas', 1.2, .3, skip='ut'); [beam(m, x0, x1, G + .28, G + .32, c - d - .05, c + d + .05, 'kirec') for x0, x1 in ((-w - .02, w + .02),)]
            [dik(m, x, c + s * d, G, H, .09, a > 2) for x in (-w, 0 if 0 else w) for s in (1, -1)]; kiris(m, (-w - .2, H + .04, c + d), (w + .2, H + .04, c + d), .08); kiris(m, (-w - .2, H + .04, c - d), (w + .2, H + .04, c - d), .08)
            [m.tri([(s * w, H + 1.0, c), (s * w, H, c + d if s < 0 else c - d), (s * w, H, c - d if s < 0 else c + d)], wall, [(.5, 0), (1, 1), (0, 1)]) for s in (1, -1)]
            for s in (1, -1): cloth(m, lambda u, v, s=s: (s * (-w - .3 + (2 * w + .6) * u), H + 1.2 - 1.22 * v + .1 * np.sin(np.pi * v), c + s * (d + .34) * v), 3, 4, 'samandam', lambda u, v: (u, v), hem=.2)
            pole(m, (-w - .34, H + 1.2, c), (w + .34, H + 1.2, c), .11, 'sazdam', 6, caps='ab', cap='altinr', along='u'); z = c + d; beam(m, -.62, .62, G, G + 1.0, z - .1, z + .03, 'koyu', skip='u'); [beam(m, *sorted((s * .62, s * .76)), G, G + 1.08, z - .1, z + .1, 'kalas', skip='u') for s in (1, -1)]; beam(m, -.82, .82, G + 1.0, G + 1.12, z - .1, z + .1, 'kalas')
            saman(m, -.28, G, z + .12, .5); saman(m, .26, G, z + .1, .5); saman(m, 0, G + .28, z + .1, .5); saban(m, 1.15, G, 1.55); cuval(m, 1.55, G, .85, .22)
            x, z = -1.0, 1.25; [tekerlek(m, x + q, G + .24, z + s * .36, .24, 'z') for s in (1, -1) for q in (0,)]; pbox(m, x - .5, x + .5, G + .26, G + .52, z - .28, z + .28, 'tahta', .9, .28, skip='', foot=-.05); [saman(m, x + q, G + .5 + h, z + g, .8, .15) for q, h, g in ((0, 0, -.13), (0, 0, .15), (0, .22, 0))]; [kiris(m, (x + .5, G + .34, z + s * .18), (x + 1.1, G + .06, z + s * .16), .03) for s in (1, -1)]
            if a > 3: [alem(m, s * (w + .3), H + 1.24, c, .7) for s in (1, -1)]; pole(m, (1.62, G, -1.6), (1.62, G + 2.3, -1.6), .045, 'odun', 5); flama(m, 1.62, G + 2.15, -1.55, .5, .9, 'mavi')
    return im, {'farmmill': ev}
def cit(m, a, b, y, h, kind, step=1.05):   # a stretch of fence from a to b: branches, wattle or boards between its posts
    a, b = np.array(a, float), np.array(b, float); L = np.hypot(*(b - a)); n = max(1, round(L / step)); u = (b - a) / L; q = np.array((-u[1], u[0])) * .04; P = lambda t, o, h_: (a[0] + (b[0] - a[0]) * t + q[0] * o, y + h_, a[1] + (b[1] - a[1]) * t + q[1] * o)
    for i in range(n + 1): x, _, z = P(i / n, 0, 0); pole(m, (x, y, z), (x, y + h * 1.18, z), .065, 'kabuk', 5, caps='b', cap='kesit')
    if kind == 'dal': [kiris(m, P(i / n, 0, h * k + .05 * ((i + j) % 2)), P((i + 1) / n, 0, h * k - .05 * ((i + j) % 2)), .035) for i in range(n) for j, k in enumerate((.4, .85))]; return
    bands = [(0.03, h)] if kind == 'orgu' else [(.14 * h, .38 * h), (.46 * h, .7 * h), (.78 * h, 1.0 * h)]
    for l, t in bands:
        for i in range(n): t0, t1 = i / n, (i + 1) / n; nm, U = ('sepet', [(0, 0), (1, 0), (1, 1), (0, 1)]) if kind == 'orgu' else ('kalas', [(0, 0), (.7, 0), (.7, 1), (0, 1)]); m.quad([P(t0, 1, t), P(t1, 1, t), P(t1, 1, l), P(t0, 1, l)], nm, U); m.quad([P(t1, -1, t), P(t0, -1, t), P(t0, -1, l), P(t1, -1, l)], nm, U); m.quad([P(t0, -1, t), P(t1, -1, t), P(t1, 1, t), P(t0, 1, t)], 'kalas', [(0, 0), (.5, 0), (.5, .3), (0, .3)])
def pasture():      # the sheepfold: its fence, a cloth shelter, trough and hay rack (the sheep are the game's own)
    ev = {}; A = Atlas(SRC, size=(1024, 512)); kit(A); stripes(A, 'cizgi', (212, 196, 166), (150, 96, 68), 4, seed=2); plain(A, 'su', (96, 138, 150), 30, 30, 10, 3); plain(A, 'mavi', (58, 88, 176), 40, 30, 10, 3); im = A.pack()
    for a in range(5):
        m = ev[a] = Mesh(A); w = 4.2; pbox(m, -4.4, 4.4, 0, .05, -4.4, 4.4, 'topraky', 3, .05, skip='u', top='topraky', ttw=2.9, tth=2.9, foot=.06); k = ('dal', 'orgu', 'orgu', 'tahta', 'tahta')[a]; h = (.75, .8, .85, .85, .85)[a]
        for p, q in (((-w, -w), (w, -w)), ((-w, -w), (-w, w)), ((w, -w), (w, w)), ((-w, w), (-.95, w)), ((.95, w), (w, w))): cit(m, p, q, .04, h, k)
        cit(m, (.95, w), (1.75, w + .0) if 0 else (.95 + .25, w - 1.55), .04, h * .95, 'dal' if a < 3 else 'tahta', 1.6); G = .05; x0, x1, z0, z1 = -3.7, -1.5, -3.75, -2.1; on = ('deri', 'keceham', 'keceham', 'cizgi', 'cizgi')[a]      # (the gate stands open)
        [dik(m, x, z, G, G + e, .08, a > 1, 0) for x in (x0, x1) for z, e in ((z0, 1.75), (z1, 1.4))]; kiris(m, (x0 - .15, G + 1.75, z0), (x1 + .15, G + 1.75, z0), .06); kiris(m, (x0 - .15, G + 1.4, z1), (x1 + .15, G + 1.4, z1), .06); m.w = lambda p: .07; cloth(m, lambda u, v: (x0 - .2 + (x1 - x0 + .4) * u, G + 1.92 - .42 * v - .08 * np.sin(np.pi * v), z0 - .2 + (z1 - z0 + .45) * v), 3, 3, on); m.w = None
        if a > 1: pbox(m, x0, x1, G, G + .8, z0 - .05, z0 + .05, 'tahta' if a < 3 else 'sivam', 1.6, .8, skip='u')
        x, z = 2.4, -3.35; pbox(m, x - .85, x + .85, G, G + .38, z - .28, z + .28, 'tahta' if a < 3 else 'kirec', 1.2, .4, skip='', foot=-.06 if a < 3 else 0); m.quad([(x - .76, G + .39, z - .2), (x + .76, G + .39, z - .2), (x + .76, G + .39, z + .2), (x - .76, G + .39, z + .2)], 'su')
        saman(m, -.45, G, -3.45, .7, .22); saman(m, .2, G, -3.4, .7, .22, 'z'); saman(m, -.15, G + .36, -3.45, .7, .2)
        if a > 2: x, z = -3.85, 3.85; pole(m, (x, G, z), (x, G + 2.5, z), .06, 'odun', 5); flama(m, x, G + 2.3, z + .06, .56, 1.0, 'mavi'); alem(m, x, G + 2.48, z, .6 if a > 3 else .4)
    return im, {'pasture': ev}
def otuken():      # the Titan Gate (owner 2026-12-24): a ring of leaning rune stones round the mouth of the deep, out of which a titan climbs; the great gate stones behind it, an altar in front, where the holy man of any people does his ritual
    A = Atlas(SRC, size=(1024, 1024)); kit(A); f = D + 'ciftlik-kapi'; A.cut('yuzsol', f, [(684, 640), (726, 640), (731, 830), (680, 830)], 130, 330); A.cut('yuzsag', f, [(818, 612), (850, 606), (872, 792), (822, 806)], 130, 330); plain(A, 'tasbuyuk', (138, 134, 128), 110, 110, 20, 6); plain(A, 'tasyosun', (112, 120, 88), 80, 80, 16, 9); flame_cut(A)
    v, u = np.mgrid[-1:1:96j, -1:1:96j]; r = np.hypot(u, v); a_ = np.arctan2(v, u); g = np.clip(1 - r / .92, 0, 1) ** 1.6 * (.8 + .2 * np.sin(a_ * 5 + r * 9)); c = np.array((15, 17, 20.)) + (np.array((58, 176, 168.)) - np.array((15, 17, 20.))) * g[..., None]; A.items.append(('dip', Image.fromarray(c.clip(0, 255).astype('uint8')))); A.flat('karanlik', (24, 24, 26)); plain(A, 'pismis', (178, 108, 72), 40, 60, 14, 4)
    im = A.pack(); m = Mesh(A); m.g0 = 0; rg = np.random.default_rng(4); n = 20; G = .34; RP = 1.0
    ring = lambda R, y, jit=0., seed=1: [(R * (1 + jit * j) * np.sin(2 * np.pi * i / n), y, R * (1 + jit * j) * np.cos(2 * np.pi * i / n)) for i, j in enumerate(np.random.default_rng(seed).uniform(-1, 1, n))]
    def band(P, Q, name, k=.16, flip=0):      # between two rings, P the inner or upper one
        for i in range(n):
            j = (i + 1) % n; u0 = (i % 4) / 4; q = [P[i], P[j], Q[j], Q[i]]; t = [(u0, .05), (u0 + .25, .05), (u0 + .25, .05 + k), (u0, .05 + k)]; m.quad(q if not flip else [q[1], q[0], q[3], q[2]], name, t)
    o0, o1, o2, o3 = ring(1.99, -.28, .02, 2), ring(1.9, .2, .03, 3), ring(1.62, G, .03, 5), ring(RP + .1, G + .02, .03, 6); i0, i1 = ring(RP, G - .02, .02, 6), ring(RP * .9, .06, 0, 7)      # (a low rise of trodden earth, no paving)
    band(o1, o0, 'kaya', .3); band(o2, o1, 'ytas', .2); band(o3, o2, 'ytas', .34); band(i0, i1, 'karanlik', .3, 1)
    for i in range(n): m.tri([(0, .05, 0), i1[i], i1[(i + 1) % n]], 'dip', [(.5, .5)] + [(.5 + .5 * np.sin(2 * np.pi * q / n), .5 + .5 * np.cos(2 * np.pi * q / n)) for q in (i, i + 1)])
    for i in range(13): a = 2 * np.pi * (i + rg.uniform(-.25, .25)) / 13; cevher(m, (RP + .06) * np.sin(a), G - .1, (RP + .06) * np.cos(a), rg.uniform(.15, .23), i)      # the broken lip of the pit
    def dikit(a, R, w, d, h, lean, face, w1=.78, y=G - .1):      # a standing stone at angle a (0: the front), its face to the pit
        s, k = np.sin(a), np.cos(a); P = lambda x, yy, z: (R * s + x * k - z * s, yy, R * k - x * s - z * k); e = rg.uniform(-.07, .07, 8)      # (z: towards the pit)
        B = [P(-w, y, d), P(w, y, d), P(w, y, -d), P(-w, y, -d)]; T = [P(-w * w1 + e[0], y + h + e[1], d * .7 + lean), P(w * w1 + e[2], y + h * .95 + e[3], d * .7 + lean), P(w * w1 + e[4], y + h * .93, -d * .7 + lean), P(-w * w1, y + h * .98 + e[5], -d * .7 + lean)]
        for i in range(4): j = (i + 1) % 4; m.quad([T[j], T[i], B[i], B[j]], face if i == 0 else 'tasbuyuk', [(1, 0), (0, 0), (0, 1), (1, 1)])
        m.quad([T[0], T[1], T[2], T[3]], 'tasyosun')
    for a, h, w in ((58, 1.25, .27), (92, 1.7, .31), (126, 2.1, .33)):
        for s_ in (1, -1): dikit(np.radians(a * s_ + rg.uniform(-4, 4)), 1.62, w, .19, h * rg.uniform(.94, 1.06), .16, 'yuzsol' if (s_ > 0) == (a != 92) else 'yuzsag')
    for s_ in (1, -1): dikit(np.pi - s_ * .5, 1.66, .4, .27, 3.0, .12, 'yuzsol' if s_ > 0 else 'yuzsag', .86)      # the gate stones and what they carry
    y = G + 2.84; L = [(-1.42, .0, .26), (-.7, .05, .31), (0, .02, .29), (.75, .08, .31), (1.45, .03, .25)]; z0 = -1.36
    for (x0, e0, d0), (x1, e1, d1) in zip(L, L[1:]):
        F = lambda x, e, d: [(x, y + .62 + e, z0 + d * .85), (x, y - e * .3, z0 + d), (x, y - e * .3, z0 - d), (x, y + .62 + e, z0 - d * .85)]; P, Q = F(x0, e0, d0), F(x1, e1, d1); t = lambda x: (x + 1.5) / 3
        for i, j in ((0, 1), (1, 2), (2, 3), (3, 0)): m.quad([P[i], Q[i], Q[j], P[j]], 'tasyosun' if i == 3 else 'tasbuyuk', [(t(x0), .1), (t(x1), .1), (t(x1), .7), (t(x0), .7)])
    for (x, e, d), s in ((L[0], -1), (L[-1], 1)): q = [(x, y + .62 + e, z0 - d * .85), (x, y + .62 + e, z0 + d * .85), (x, y - e * .3, z0 + d), (x, y - e * .3, z0 - d)]; m.quad(q if s < 0 else [q[1], q[0], q[3], q[2]], 'tasbuyuk')
    for s in (1, -1):      # chains from the lintel to the lip of the pit: what is down there was bound
        a, b = np.array((s * 1.05, y + .1, z0 + .34)), np.array((s * .86, G + .16, .56)); C = [a + (b - a) * t - np.array((0, .62 * np.sin(np.pi * t), 0)) * (1 - t * .5) for t in np.linspace(0, 1, 13)]
        for i, (p, q_) in enumerate(zip(C, C[1:])): d = (q_ - p) * .12; pole(m, tuple(p - d), tuple(q_ + d), .062 if i % 2 else .044, 'demirr', 4, caps='ab', cap='demirr')
        beam(m, s * 1.05 - .08, s * 1.05 + .08, y - .06, y + .74, z0 + .28, z0 + .36, 'demirr')
        dikit(s * np.radians(30), 1.66, .2, .2, .42, 0, 'tasbuyuk', .9); bowl(m, 1.66 * np.sin(s * np.radians(30)), G + .3, 1.66 * np.cos(np.radians(30)), .25, 'demirr')      # fires on both sides of the altar
    beam(m, -.2, .2, G - .1, G + .2, 1.44, 1.68, 'tasbuyuk', skip='u'); beam(m, -.36, .36, G + .2, G + .32, 1.36, 1.76, 'kirec'); kupa(m, -.16, G + .32, 1.56, .09, .12, 'pismis'); testi(m, .15, G + .32, 1.54, .06, 'pismis')
    for i, (a, R, r_, h) in enumerate(((75, 1.86, .24, .42), (-78, 1.84, .26, .5), (110, 1.88, .26, .5), (-112, 1.86, .22, .42), (150, 1.84, .3, .62), (-150, 1.84, .3, .56), (180, 1.75, .34, .7), (40, 1.92, .15, .26), (-44, 1.9, .16, .3))): kayalik(m, R * np.sin(np.radians(a)), R * np.cos(np.radians(a)), -.05, r_, r_, h + .1, i + 2, 7)
    return im, {'otuken': m}

def karakol():      # the outpost at a serpent's cave: a lookout on four trunks under hides, a ring of stakes, a fire, the shed skin of the snake hung up as a trophy
    A = Atlas(SRC, size=(1024, 512)); kit(A); im = A.pack(); m = Mesh(A); m.g0 = 0; rg = np.random.default_rng(7); H = 2.35; c = .62
    for i in range(30):      # sharpened stakes, a way in at the front
        a = 2 * np.pi * i / 30
        if min(a, 2 * np.pi - a) > .42: stake(m, 1.36 * np.sin(a), 1.36 * np.cos(a), .085, rg.uniform(.78, 1.0), 'kabuk', a)
    for y in (.36, .62):      # tied together by two rounds of poles
        for i in range(11): a, b = [.46 + (2 * np.pi - .92) * (i + e) / 11 for e in (0, 1)]; pole(m, (1.27 * np.sin(a), y, 1.27 * np.cos(a)), (1.27 * np.sin(b), y, 1.27 * np.cos(b)), .035, 'kabuk', 4)
    P = {(sx, sz): ((sx * (c + .2), 0, sz * (c + .2) - .12), (sx * c * .82, H + 1.25, sz * c * .82 - .12)) for sx in (1, -1) for sz in (1, -1)}; at = lambda k, y: tuple(np.array(P[k][0]) + (np.array(P[k][1]) - np.array(P[k][0])) * y / (H + 1.25))
    for k in P: pole(m, *P[k], .085, 'kabuk', 6, caps='b', cap='kesit', r1=.07)
    for p, q in (((1, 1), (1, -1)), ((-1, 1), (-1, -1)), ((1, -1), (-1, -1))): pole(m, at(p, .35), at(q, H - .3), .045, 'kabuk', 4); pole(m, at(q, .35), at(p, H - .3), .045, 'kabuk', 4)
    for s in (1, -1): kiris(m, (-.86, H - .1, s * .55 - .12), (.86, H - .1, s * .55 - .12), .07)
    beam(m, -.82, .82, H, H + .09, -.94, .70, 'tahta', uv=(0, 0, 1, 1))      # the floor, a breastwork of hides on three sides and half of the front
    old = m.w
    for a, b in (((-.78, .64), (.05, .64)), ((.78, .64), (.78, -.88)), ((.78, -.88), (-.78, -.88)), ((-.78, -.88), (-.78, .64))):
        a, b = np.array(a), np.array(b); kiris(m, (a[0], H + .66, a[1]), (b[0], H + .66, b[1]), .035); q = [(a[0], H + .66, a[1]), (b[0], H + .66, b[1]), (b[0], H + .1, b[1]), (a[0], H + .1, a[1])]; m.quad(q, 'deri', [(0, 0), (1, 0), (1, .7), (0, .7)]); m.quad([q[1], q[0], q[3], q[2]], 'deri', [(1, 0), (0, 0), (0, .7), (1, .7)])
    kiris(m, (-.72, H + 1.62, -.12), (.72, H + 1.62, -.12), .05); [kiris(m, (s * .5, H + 1.2, -.12), (s * .5, H + 1.62, -.12), .04) for s in (1, -1)]; [kiris(m, at((s, 1), H + 1.2), at((s, -1), H + 1.2), .045) for s in (1, -1)]
    cadirdam(m, .92, .86, H + 1.02, H + 1.6, 'deri', 'deri', (0, -.12), sag=.08)
    for s in (1, -1): pole(m, (s * .17 + .36, 0, 1.12), (s * .15 + .36, H + .5, .68), .04, 'kabuk', 5, caps='b', cap='kesit')      # the ladder
    for i in range(8): t = (i + .7) / 8.4; kiris(m, (.17, (H + .5) * t, 1.12 - .44 * t), (.55, (H + .5) * t, 1.12 - .44 * t), .025)
    bowl(m, -.72, .3, 1.02, .2, 'demirr'); kayalik(m, -.72, 1.02, 0, .2, .2, .34, 3, 6); [cevher(m, x, 0, z, r_, i) for i, (x, z, r_) in enumerate(((1.2, .55, .2), (-1.25, -.4, .24), (.55, -1.28, .2), (-.5, -1.3, .16)))]
    m.w = lambda p: .3 * max(0., min(1., (H + .1 - p[1]) / 1.2)); X = [(-.79 - .03 * np.sin(y * 5), H + .02 - y, -.35 + .10 * np.sin(y * 3.4)) for y in np.linspace(0, 1.7, 9)]; w = lambda i: .13 * np.sin(np.pi * min(1, .25 + i / 11))      # the snake's cast-off skin
    for i in range(8): p, q = X[i], X[i + 1]; F = [(p[0] - .06, p[1], p[2] - w(i)), (p[0] - .06, p[1], p[2] + w(i)), (q[0] - .06, q[1], q[2] + w(i + 1)), (q[0] - .06, q[1], q[2] - w(i + 1))]; t = [(0, i / 8), (1, i / 8), (1, (i + 1) / 8), (0, (i + 1) / 8)]; m.quad(F, 'sazdam', t); m.quad([F[1], F[0], F[3], F[2]], 'sazdam', t)
    m.w = old; sandik(m, .95, 0, -.5, .17); testi(m, .98, 0, -.05, .12, 'altinr'); cuval(m, -.95, 0, .25, .2); return im, {'karakol': m}

ALL = ('barracks', 'castle', 'towncenter', 'archery', 'stable', 'blacksmith', 'house', 'temple', 'bank', 'siege', 'academy', 'lumbercamp', 'minecamp', 'storage', 'university', 'market', 'dock', 'farmmill', 'pasture', 'otuken', 'karakol')
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); SIZE = dict(towncenter=9, castle=13, stable=9, bank=5, house=4, storage=4, lumbercamp=4, minecamp=4, farmmill=4, otuken=4, pasture=9, karakol=3)      # footprints (src/data.js BUILDING_SIZES), else 7
    for n, f in list(globals().items()):
        if n in ALL and (not ONLY or n in ONLY): print(n); im, M = f(); e = 'ev%d' % SIZE.get(n, 7); save(OUT, n, im, {'%s_%d' % (e, a): q for a, q in M[n].items()} if isinstance(M[n], dict) else {e: M[n]}, 1)      # (ev<footprint>_<the age it starts in>)
