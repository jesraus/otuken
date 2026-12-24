# Ötüken - the snakes' den: a low heap of worn boulders round a dark hole in the ground, a serpent hewn out of the same rock
# that winds over it and hangs its head above the mouth, eggs, bones, a cast-off skin and some old gold. Shape and colours are
# both functions of the place (no picture files). Shares its steps with make-flyers.py.
#   blender -b --python tools/make-den.py -- build . <out dir> magara magara2
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); exec(open(os.path.join(HERE, 'make-flyers.py'), encoding='utf8').read().split('# ---------- the skeleton')[0])
VOX = .05; N1 = lambda a: a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)
LOOK = {'magara': dict(seed=3, high=1., rock=(.60, .575, .52), dark=(.33, .325, .31), moss=(.42, .47, .25), stone=(.70, .66, .56), eye=(1., .62, .12), egg=(.90, .86, .74)),
        'magara2': dict(seed=8, high=1.13, rock=(.52, .47, .47), dark=(.27, .235, .25), moss=(.42, .27, .24), stone=(.62, .53, .49), eye=(1., .30, .10), egg=(.80, .70, .66))}
def line(P, A):   # distance to a line through the places A, and how far along it (0..1)
    A = np.array(A, float); ln = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(A, axis=0), axis=1))]); best = np.full(P.shape[:-1], 99.); arc = np.zeros(P.shape[:-1])
    for i in range(len(A) - 1): d = A[i + 1] - A[i]; t = np.clip(((P - A[i]) @ d) / (d @ d), 0, 1); q = np.linalg.norm(P - A[i] - t[..., None] * d, axis=-1); u = q < best; best = np.where(u, q, best); arc = np.where(u, (ln[i] + t * (ln[i + 1] - ln[i])) / ln[-1], arc)
    return best, arc
def curve(K, n=60):   # a smooth line through a few places
    K = np.array(K, float); t = np.linspace(0, len(K) - 1, n); i = np.clip(t.astype(int), 0, len(K) - 2); f = (t - i)[:, None]; g = lambda j: K[np.clip(j, 0, len(K) - 1)]; a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2); return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)
smin = lambda a, b, k: (lambda h: b * (1 - h) + a * h - k * h * (1 - h))(np.clip(.5 + .5 * (b - a) / k, 0, 1))
def scene(o):
    r = np.random.default_rng(o['seed']); h = o['high']; R = []
    for x, y, z, a, b, c in ((-1.45, .35, .55, .80, .95 * h, .90), (1.5, .35, .5, .82, 1.0 * h, .92), (-1.6, .25, -.6, .85, 1.05 * h, .95), (1.62, .3, -.62, .86, 1.0 * h, .95), (0, .5, -1.2, 1.55, 1.35 * h, 1.0), (-.8, 1.0 * h, -.3, .95, .85, 1.0), (.8, 1.05 * h, -.3, .95, .85, 1.0), (0, 1.45 * h, -.35, .95, .66, .85), (-2.1, .1, .25, .45, .48, .5), (2.15, .05, -.1, .46, .5, .5), (-1.05, .15, 1.4, .36, .36, .34), (1.35, .1, 1.45, .3, .3, .32), (-1.9, .05, 1.15, .3, .26, .28), (1.95, .1, 1.0, .34, .34, .34)):
        Q = np.linalg.qr(r.normal(size=(3, 3)))[0]; cut = [(N1(r.normal(size=3)), r.uniform(.72, .92)) for _ in range(9)]; R.append(((x, y, z), (a, b, c), cut))
    S0 = curve([(2.05, .10, 1.35), (2.45, .22, .5), (2.2, .75, -.45), (1.35, 1.55 * h, -.95), (.2, 2.12 * h, -.75), (-.75, 1.85 * h, -.05), (-1.05, 1.38 * h, .7), (-.62, 1.62 * h, 1.12), (0, 1.60 * h, 1.22), (.05, 1.52 * h, 1.62)])
    girth = lambda u: np.interp(u, [0, .1, .35, .7, .86, .92, .97, 1], [.05, .13, .26, .27, .22, .27, .25, .13]); return R, S0, girth
def parts(P, o):   # distances to what is there: rock, serpent (and where on it), the hole
    R, S0, girth = o['_s']; rock = None
    for c, a, cut in R:
        q = (P - np.array(c)) / np.array(a); d = np.linalg.norm(q, axis=-1)
        for n, k in cut: d = np.maximum(d, (q @ n) / k * .985)   # flat faces, as if split by frost
        d = (d - 1) * min(a); rock = d if rock is None else smin(rock, d, .10)
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; rock = rock + .035 * np.sin(x * 5.1 + 2 * np.sin(z * 3.3)) * np.sin(y * 6.3 + z * 4.2) + .014 * np.sin(y * 21 + 3 * np.sin(x * 2.1 + z * 2.7))
    sd, su = line(P, S0); sn = sd - girth(su); hole = np.maximum(np.hypot(x / .84, (y - .28) / (.90 * o['high'])) - 1, np.maximum(-z - .75, -9.)) * .8; return rock, sn, su, hole
def field(P, o): rock, sn, su, hole = parts(P, o); return smin(np.maximum(rock, -hole), sn, .05)
def small(o):   # what lies about: (kind, line, radius)
    r = np.random.default_rng(o['seed'] + 40); L = [('egg', [(x, .13, z), (x + .02, .20, z + .02)], .125) for x, z in ((-.42, .72), (-.20, .95), (-.55, 1.0), (-.33, 1.2), (.0, .72))] + [('gold', [(x, .05 + .05 * r.random(), z), (x + .05, .06, z + .03)], .075) for x, z in r.uniform((.15, .45), (.72, 1.0), (7, 2))]
    for _ in range(6): x, z, a = r.uniform(-1.5, 1.6), r.uniform(1.55, 2.3), r.uniform(0, 3); d = np.array((math.cos(a), 0, math.sin(a))) * .2; c = np.array((x, .04, z)); L.append(('bone', [c - d, c + d], .032)); L += [('bone', [c + d * s, c + d * s * 1.02 + (0, .01, 0)], .055) for s in (1, -1)]
    L.append(('skull', [(.75, .11, 1.75), (.75, .09, 1.90)], .12)); L.append(('cast', curve([(-2.3, .05, 1.0), (-1.75, .06, 1.75), (-1.15, .05, 1.85), (-.75, .06, 2.25), (-.15, .05, 2.2)], 14), .075)); return L
def nets(f, lo, vox):   # the face of the solid (field below 0), as in skin.py
    ins = f < 0; n = np.array(f.shape); corners = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]; m = n - 1; cnt = sum(ins[i:i + m[0], j:j + m[1], k:k + m[2]].astype(int) for i, j, k in corners); cell = (cnt > 0) & (cnt < 8); ids = np.full(m, -1); ids[cell] = np.arange(cell.sum()); C = np.argwhere(cell); acc = np.zeros((len(C), 3)); w = np.zeros(len(C))
    for i, p in enumerate(corners):
        for q in corners[i + 1:]:
            if sum(abs(x - y) for x, y in zip(p, q)) != 1: continue
            fa = f[tuple((C + p).T)]; fb = f[tuple((C + q).T)]; h = (fa < 0) != (fb < 0); t = np.where(h, fa / np.where(fa == fb, 1, fa - fb), 0)[:, None]; acc += (np.array(p) + t * (np.array(q) - np.array(p))) * h[:, None]; w += h
    P = lo + (C + acc / w[:, None]) * vox; T = []
    for k in range(3):
        u, v = (k + 1) % 3, (k + 2) % 3; s1 = [slice(None)] * 3; s2 = [slice(None)] * 3; s1[k] = slice(None, -1); s2[k] = slice(1, None)
        for sg in (1, 0):
            e = np.argwhere(ins[tuple(s1)] & ~ins[tuple(s2)] if sg else ~ins[tuple(s1)] & ins[tuple(s2)]); eu, ev = np.zeros(3, int), np.zeros(3, int); eu[u] = 1; ev[v] = 1; e = e[(e[:, u] > 0) & (e[:, v] > 0)]; qd = [ids[tuple((e - d).T)] for d in (eu * 0, eu, eu + ev, ev)]; qd = qd if sg else qd[::-1]; T += [np.stack([qd[0], qd[1], qd[2]], 1), np.stack([qd[0], qd[2], qd[3]], 1)]
    T = np.concatenate(T); return P, T[(T >= 0).all(1)]
def tubes(L):   # the small things as light tubes with round ends
    V, F, K = [], [], []
    for k, A, r in L:
        A = np.array(A, float); m = 6; d = N1(A[-1] - A[0]); A = np.concatenate([[A[0] - d * r * .9], [A[0] - d * r * .55], A, [A[-1] + d * r * .55], [A[-1] + d * r * .9]]); rs = np.concatenate([[.15 * r, .75 * r], np.full(len(A) - 4, r), [.75 * r, .15 * r]]); b = len(V)
        for i in range(len(A)):
            t = N1(A[min(i + 1, len(A) - 1)] - A[max(i - 1, 0)]); x = N1(np.cross(t, (.1, 1, .2) if abs(t[1]) < .9 else (1, 0, 0))); y = np.cross(t, x); V += [tuple(A[i] + (x * math.cos(q) + y * math.sin(q)) * rs[i]) for q in np.arange(m) * 2 * np.pi / m]
        for i in range(len(A) - 1):
            for j in range(m): p, q = b + i * m + j, b + i * m + (j + 1) % m; F += [(p, q, q + m), (p, q + m, p + m)]
    return np.array(V), np.array(F)
def colour(P, N, o, L, thing):   # what a place looks like
    x, y, z = P.T; rock, sn, su, hole = parts(P, o); C = {k: np.array(v, float) for k, v in o.items() if isinstance(v, tuple) and k != '_s'}; mixc = lambda a, b, k: a * (1 - k[:, None]) + b * k[:, None]; w = np.sin(x * 2.3 + 1.7 * np.sin(z * 1.9) + y) * .5 + .5; gr = np.sin(x * 23 + 5 * np.sin(z * 7)) * np.sin(y * 27 + 4 * np.sin(x * 6)) * np.sin(z * 25 + 3 * np.sin(y * 8))
    c = mixc(np.broadcast_to(C['rock'], P.shape), C['dark'], .55 * w * S(.2, -.4, N[:, 1])) * (1 + .10 * gr)[:, None]; st = abs(np.sin(y * 9.5 + 1.4 * np.sin(x * 2.4 + z * 1.6))); c *= (1 - .28 * S(.13, .0, st) * S(.85, .5, N[:, 1]))[:, None]; c = mixc(c, C['moss'], S(.45, .85, N[:, 1]) * S(.30, .75, w + .18 * gr) * .75); c = mixc(c, C['rock'] * 1.18, S(.25, .8, N[:, 1]) * .35)
    on = S(.045, .0, sn - .0) * (sn < rock + .06); a = np.arctan2((np.cross(N, (0, 1, 0)) ** 2).sum(1) ** .5, N[:, 1]); leng = su * 9.4; ps = leng / .16; row = np.floor(ps); q = a * 1.9 + .5 * (row % 2); e = np.maximum(abs(ps - row - .5) * 2, abs(q - np.floor(q) - .5) * 2); sc = 1.05 - .26 * S(.6, 1., e); zz = abs(leng / .9 - np.floor(leng / .9) - .5) * 2; band = S(.14, .07, abs(a / 1.5 - .25 - .55 * zz)); ser = np.broadcast_to(C['stone'], P.shape) * (sc * (1 - .35 * band) * (1 + .05 * gr))[:, None]; ser = mixc(ser, C['moss'], S(.6, .95, N[:, 1]) * S(.55, .9, w) * .45); c = mixc(c, ser, on)
    hd = o['_s'][1][-1]; hx = abs(x - hd[0]); eye = np.hypot(hx - .20, np.hypot(y - hd[1] - .10, z - hd[2] + .10)); c = mixc(c, np.array((.10, .08, .07)), on * S(.095, .075, eye)); c = mixc(c, C['eye'], on * S(.07, .05, eye)); mouth = S(.045, .02, abs(y - hd[1] + .07)) * S(-.22, -.12, z - hd[2]) * on; c = mixc(c, np.array((.12, .07, .06)), mouth)
    inn = S(.05, -.02, hole - .06) * S(1.15, .35, z) * (1 - on); c = c * (1 - .93 * inn)[:, None]; c *= (.62 + .38 * S(-.02, .55, y))[:, None]
    col = dict(egg=C['egg'], gold=np.array((.92, .68, .24)), bone=np.array((.86, .81, .68)), skull=np.array((.88, .83, .70)), cast=np.array((.80, .77, .64)))
    if thing.any():
        # (the floor of the hole: from trodden earth into the dark)
        q = P[thing]; best = np.full(len(q), 9.); cc = np.zeros_like(q)
        for k, A, r in L: d, u = line(q, A); hit = d - r < best; best = np.where(hit, d - r, best); s = 1 - .25 * S(.3, .0, abs(np.sin(u * 40))) if k == 'cast' else 1 + .12 * np.sin(q @ (31, 17, 43)); cc = np.where(hit[:, None], col[k] * np.asarray(s).reshape(-1, 1), cc)
        fl = (q[:, 1] < .046) & (np.hypot(q[:, 0] / .92, (q[:, 2] - .2) / 1.15) < 1.02) & (q[:, 2] < 1.4) & (abs(N[thing][:, 1]) > .97); cc[fl] = (np.array((.05, .045, .04)) * (1 - S(.0, 1.25, q[:, 2]))[:, None] + np.array((.42, .33, .22)) * S(.0, 1.25, q[:, 2])[:, None])[fl]
        c[thing] = cc * (.7 + .3 * S(-.5, .5, N[thing][:, 1]))[:, None]
    return np.clip(c, 0, 1)
for id in IDS:
    o = dict(LOOK[id]); o['_s'] = scene(o); L = small(o); lo = np.array((-2.95, -.25, -2.65)); hi = np.array((2.95, 2.85 * o['high'], 2.6)); n = np.ceil((hi - lo) / VOX).astype(int); f = np.empty(n)
    for i in range(n[0]): g = np.stack(np.meshgrid([lo[0] + i * VOX], lo[1] + np.arange(n[1]) * VOX, lo[2] + np.arange(n[2]) * VOX, indexing='ij'), -1); f[i] = field(g, o)[0]
    f[:, 0] = f[0] = f[-1] = 1; f[:, -1] = 1; f[:, :, 0] = f[:, :, -1] = 1; D, T = nets(f, lo, VOX); head = o['_s'][1][-1]
    v, t = thin(D, T, 4200, lambda p: S(.7, .3, np.linalg.norm(p - head, axis=1))); keep = v[t][..., 1].max(1) > -.06; t = t[keep]; used, inv = np.unique(t, return_inverse=True); v = v[used]; t = inv.reshape(-1, 3); sv, sf = tubes(L); a = np.arange(18) * 2 * np.pi / 18; ov = np.array([(0, .042, .2)] + [(.9 * math.sin(q), .036, .2 + 1.12 * math.cos(q)) for q in a]); sf = np.concatenate([sf, np.array([(0, i + 1, (i + 1) % 18 + 1) for i in range(18)]) + len(sv)]); sv = np.concatenate([sv, ov]); nn = np.concatenate([normals(v, t), normals(sv, sf)]); nv = len(v); V = np.concatenate([v, sv]); F = np.concatenate([t, sf + nv]); thing = np.arange(len(V)) >= nv
    X = 1024; uv = flat(V, F, X, lambda p: np.zeros(len(p))); pos = np.zeros((X, X, 3)); nor = np.zeros((X, X, 3)); got = np.zeros((X, X), bool); th = np.zeros((X, X), bool)
    for k in range(len(F)):
        a = uv[k] * X - .5; x0, y0 = np.maximum(np.floor(a.min(0)).astype(int), 0); x1, y1 = np.minimum(np.ceil(a.max(0)).astype(int), X - 1); d = (a[1, 0] - a[0, 0]) * (a[2, 1] - a[0, 1]) - (a[2, 0] - a[0, 0]) * (a[1, 1] - a[0, 1])
        if abs(d) < 1e-9: continue
        A, B = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); w1 = ((A - a[0, 0]) * (a[2, 1] - a[0, 1]) - (a[2, 0] - a[0, 0]) * (B - a[0, 1])) / d; w2 = ((a[1, 0] - a[0, 0]) * (B - a[0, 1]) - (A - a[0, 0]) * (a[1, 1] - a[0, 1])) / d; w0 = 1 - w1 - w2; q = (w0 > -.05) & (w1 > -.05) & (w2 > -.05); W3 = np.stack([w0[q], w1[q], w2[q]], 1); pos[B[q], A[q]] = W3 @ V[F[k]]; nor[B[q], A[q]] = W3 @ nn[F[k]]; got[B[q], A[q]] = True; th[B[q], A[q]] = thing[F[k][0]]
    P = pos[got]; NN = N1(nor[got]); im = np.zeros((X, X, 3)); im[got] = colour(P, NN, o, L, th[got])
    bv = BVHTree.FromPolygons([tuple(p) for p in V], [tuple(int(i) for i in q) for q in F]); rg = np.random.default_rng(1); dirs = N1(rg.normal(size=(14, 3))); ao = np.zeros(len(V))   # the light that reaches a place
    for i, p in enumerate(V):
        for d in dirs:
            d = d if d @ nn[i] > 0 else -d; ao[i] += bv.ray_cast(Vector(p + nn[i] * .03), Vector(d), 1.1)[0] is None
    ao = .52 + .48 * ao / len(dirs)
    for _ in range(4):
        s2 = np.zeros((X, X, 3)); c = np.zeros((X, X))
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)): g2 = np.roll(got, (dy, dx), (0, 1)); s2 += np.roll(im, (dy, dx), (0, 1)) * g2[..., None]; c += g2
        q = ~got & (c > 0); im[q] = s2[q] / c[q][:, None]; got |= q
    im[~got] = .4; Y = 1152; pic = np.zeros((X, Y, 3)); pic[:, :X] = im; hh = np.arange(X) / X; pic[:, X:X + 24] = (.36, .25, .16); pic[:, X + 24:] = (.10, .22, .80); pic[:60, X + 24:] = pic[-60:, X + 24:] = (.86, .74, .48); pic[:, X + 24:X + 30] = (.86, .74, .48); pic[:40, X:X + 24] = (.88, .66, .26)
    # (the light goes into the picture: the game's units have no light of their own points)
    for k in range(len(F)):
        a = uv[k] * X - .5; x0, y0 = np.maximum(np.floor(a.min(0)).astype(int), 0); x1, y1 = np.minimum(np.ceil(a.max(0)).astype(int), X - 1); d = (a[1, 0] - a[0, 0]) * (a[2, 1] - a[0, 1]) - (a[2, 0] - a[0, 0]) * (a[1, 1] - a[0, 1])
        if abs(d) < 1e-9: continue
        A, B = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); w1 = ((A - a[0, 0]) * (a[2, 1] - a[0, 1]) - (a[2, 0] - a[0, 0]) * (B - a[0, 1])) / d; w2 = ((a[1, 0] - a[0, 0]) * (B - a[0, 1]) - (A - a[0, 0]) * (a[1, 1] - a[0, 1])) / d; w0 = 1 - w1 - w2; q = (w0 >= 0) & (w1 > 0) & (w2 > 0); pic[B[q], A[q]] *= (np.stack([w0[q], w1[q], w2[q]], 1) @ ao[F[k]])[:, None]
    uv = uv * (X / Y, 1); Z = 1 / 1.75
    def join(v, t, nn, uv): key = np.concatenate([t.reshape(-1, 1), np.round(uv.reshape(-1, 2) * 65535).astype(int)], 1); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); return v[u[:, 0]] * Z, nn[u[:, 0]], uv.reshape(-1, 2)[first], inv.reshape(-1, 3)
    def pole():
        a = np.arange(7) * 2 * np.pi / 6; rows = [(0, .05, .05), (1.75, .035, .93), (1.76, .09, .97), (1.88, .08, .985), (1.95, .005, .999)]; P = np.array([(np.cos(q) * r, y, np.sin(q) * r) for y, r, _ in rows for q in a]); U = np.array([((X + 4 + 16 * j / 6) / Y, 1 - vv) for _, _, vv in rows for j in range(7)]); T = np.array([x for i in range(4) for j in range(6) for x in ((i * 7 + j, i * 7 + 7 + j, i * 7 + j + 1), (i * 7 + j + 1, i * 7 + 7 + j, i * 7 + 8 + j))]); return P, T, U
    def flag():
        P, U, T = [], [], []
        for i in range(9):
            for j in range(4): u, w = i / 8, j / 3; P.append((u * 1.4 - (.28 if i == 8 and j in (1, 2) else 0), 1.66 - w * .74 * (1 - .12 * u) - u * .05, .07 * np.sin(u * 7) * u)); U.append(((X + 27 + u * 96) / Y, .01 + .98 * w))
        for i in range(8):
            for j in range(3): a, b, c, d = i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4; T += [(a, b, c), (a, c, d)]
        n = len(P); return np.array(P + [(x, y, z - .012) for x, y, z in P]), np.array(T + [(a + n, c + n, b + n) for a, b, c in T]), np.array(U + U)
    Pp, Tp, Up = pole(); Pf, Tf, Uf = flag(); G = [('cave', *join(V, F, nn, uv)), ('pole', Pp * Z, normals(Pp, Tp), Up, Tp), ('flag', Pf * Z, normals(Pf, Tf), Uf, Tf)]; s = int(32000 / max(abs(g[1]).max() for g in G)); blob = b''; top = 2.02 * o['high'] * Z
    for _, v, nn_, u, t in G: blob += np.round(v * s).astype('<i2').tobytes() + np.round(nn_ * 127).astype('i1').tobytes(); blob += b'\0' * (len(blob) % 2); blob += np.round(np.clip(u, 0, 1) * 65535).astype('<u2').tobytes() + t.astype('<u2').tobytes()
    zero = [0, 0, 0]; hj = json.dumps(dict(h=2.6, fly=0, kind='cave', s=s, nodes=[dict(n='cave', a='', p=zero, r=zero, g='cave'), dict(n='pole', a='', p=[-.1 * Z, top, -.35 * Z], r=zero, g='pole'), dict(n='flag', a='pole', p=zero, r=zero, g='flag')], parts=[dict(n=g[0], p=zero, v=len(g[1]), t=len(g[4])) for g in G]), separators=(',', ':')).encode(); hj += b' ' * (-(len(hj) + 4) % 4); open(os.path.join(OUT, id + '.bin'), 'wb').write(struct.pack('<I', len(hj)) + hj + blob)
    i = image(pic.astype(np.float32)); i.filepath_raw = os.path.join(OUT, id + '.webp'); i.file_format = 'WEBP'; i.save(quality=86); print('DEN', id, 'triangles', len(F), 'bytes', len(blob), 'picture', os.path.getsize(os.path.join(OUT, id + '.webp'))); shots(os.path.join(OUT, id + '.png'), [(V, uv, F)], ((0, -1, .35), (.8, -.8, .7), (-.7, .9, .6)), i, 6.)
