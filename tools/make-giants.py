# Ötüken - puts a generated walking titan (GLB, standing with its arms a little away from the body) on a skeleton: one skin,
# one picture, four bones a point, moved by src/render/colossus.js. Shares its steps with make-flyers.py.
#   blender -b --python tools/make-giants.py -- look|build <dir with <id>.glb> <out dir> <id> ...
# tools/make-giants.json, per id. Places are read off the grid of `look`: the figure is 2 high and its middle is 0;
# axes: x left, y up, z forward.
#   kind 'giant': neck, head, chest, spine, hip [y] heights; sh, el, wr, tip [x, y]; th, kn, an [x, y] (one side, the depth is found);
#   kind 'beast': yaw; body [[z, y] of hip, spine, chest]; neck [[x, y, z] ... head, nose]; tails [[[x, y, z] ...] ...];
#     legs { fL, fR, hL, hR: [[x, y, z] upper joint, knee, ankle, radius] }; extra { name: [parent, [x, y, z], radius] }
#   draw: the picture the model was made from: what faces its camera takes its colours, the rest is tuned to them
#   lens [x, y, r, k]: a spot of that picture (1/1024) seen k times bigger (the eye); bump [[x, y, r, k]]: pushed forward
#   club: a trunk in the right hand; h: its height in the game's model units; tris, tex, vox, sat, gain, ice (pale blue skin that is no cloth)
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); exec(open(os.path.join(HERE, 'make-flyers.py'), encoding='utf8').read().split('# ---------- the skeleton')[0])
CFG = json.load(open(os.path.join(HERE, 'make-giants.json'), encoding='utf8'))

# ---------- the drawing laid over the model ----------
def cutout(path):   # the drawing (rows from the top), and where the figure is in it: the even ground reached from the edges is not
    i = bpy.data.images.load(path); W, H = i.size; a = np.empty(W * H * 4, np.float32); i.pixels.foreach_get(a); a = a.reshape(H, W, 4)[::-1, :, :3].copy(); bg = np.median(np.concatenate([a[:12].reshape(-1, 3), a[-12:].reshape(-1, 3), a[:, :12].reshape(-1, 3)]), 0)
    like = np.abs(a - bg).max(2) < .085; out = np.zeros((H, W), bool); out[0], out[-1], out[:, 0], out[:, -1] = like[0], like[-1], like[:, 0], like[:, -1]
    while True:   # (long runs along rows and columns: a few rounds are enough)
        n = out.sum()
        for ax in (0, 1):
            for rev in (0, 1):
                o = np.moveaxis(out, ax, 0); l = np.moveaxis(like, ax, 0); o = o[::-1] if rev else o; l = l[::-1] if rev else l; cur = o[0].copy()
                for k in range(1, len(o)): cur = (cur | o[k]) & l[k]; o[k] |= cur
        if out.sum() == n: break
    return a, ~out
def fit(V, mask):   # the camera of the drawing: how far away, how high; the figure fills the same box
    ys, xs = np.where(mask); q = lambda a: (np.percentile(a, .3), np.percentile(a, 99.7)); (bx0, bx1), (by0, by1) = q(xs), q(ys); H, W = mask.shape; k = 6; small = mask[::k, ::k]; best = None
    for D in (3., 3.6, 4.4, 5.6, 8., 14.):
        for e in np.radians((-6, -3, 0, 3, 6, 9, 12)):
            P = turn(V, 0, math.degrees(e)); s = 1 / (D - P[:, 2]); u, v = P[:, 0] * s, -P[:, 1] * s; (u0, u1), (v0, v1) = q(u), q(v); m = (by1 - by0) / (v1 - v0); X = ((u - (u0 + u1) / 2) * m + (bx0 + bx1) / 2) / k; Y = ((v - v0) * m + by0) / k
            g = np.zeros(small.shape, bool); xi, yi = X.astype(int), Y.astype(int); ok = (xi >= 0) & (yi >= 0) & (xi < g.shape[1]) & (yi < g.shape[0]); g[yi[ok], xi[ok]] = True
            f = g.copy(); f[1:] |= g[:-1]; f[:, 1:] |= f[:, :-1]; iou = (f & small).sum() / (f | small).sum()
            if best is None or iou > best[0]: best = (iou, D, e, m, (u0 + u1) / 2, v0, (bx0 + bx1) / 2, by0)
    print('  drawing fits %.3f, camera %.1f away, %.0f degrees' % (best[0], best[1], math.degrees(best[2]))); return best
def paint(v, t, nn, uv, n, src, o, nclub):   # the picture of the skin: the generated one, and over it the drawing where its camera saw the spot
    pos = np.zeros((n, n, 3)); nor = np.zeros((n, n, 3)); got = np.zeros((n, n), bool)
    for k in range(len(t)):
        a = uv[k] * n - .5; x0, y0 = np.maximum(np.floor(a.min(0)).astype(int), 0); x1, y1 = np.minimum(np.ceil(a.max(0)).astype(int), n - 1); d = (a[1, 0] - a[0, 0]) * (a[2, 1] - a[0, 1]) - (a[2, 0] - a[0, 0]) * (a[1, 1] - a[0, 1])
        if abs(d) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); w1 = ((X - a[0, 0]) * (a[2, 1] - a[0, 1]) - (a[2, 0] - a[0, 0]) * (Y - a[0, 1])) / d; w2 = ((a[1, 0] - a[0, 0]) * (Y - a[0, 1]) - (X - a[0, 0]) * (a[1, 1] - a[0, 1])) / d; w0 = 1 - w1 - w2
        q = (w0 > -.02) & (w1 > -.02) & (w2 > -.02); W3 = np.stack([w0[q], w1[q], w2[q]], 1); pos[Y[q], X[q]] = W3 @ v[t[k]]; nor[Y[q], X[q]] = W3 @ nn[t[k]]; got[Y[q], X[q]] = True
    P = pos[got]; N = nor[got]; N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]; sv, sf, suv, stx = src; TH, TW = stx.shape[:2]; bvh = BVHTree.FromPolygons([tuple(p) for p in sv], [tuple(int(i) for i in f) for f in sf]); col = np.zeros_like(P); club = np.zeros(len(P), bool); hit = np.zeros((len(P), 3))
    for i, p in enumerate(P):
        h = bvh.ray_cast(Vector(p + N[i] * .03), Vector(-N[i]), .07)
        if h[0] is None: h = bvh.find_nearest(Vector(p))
        hit[i] = h[0]; club[i] = h[2] >= len(sf) - nclub; a, b, c = sv[sf[h[2]]]; e0, e1, e2 = b - a, c - a, np.array(h[0]) - a; d00, d01, d11, d20, d21 = e0 @ e0, e0 @ e1, e1 @ e1, e2 @ e0, e2 @ e1; de = max(d00 * d11 - d01 * d01, 1e-18)
        u = (d11 * d20 - d01 * d21) / de; w = (d00 * d21 - d01 * d20) / de; q = suv[h[2]]; z = q[0] * (1 - u - w) + q[1] * u + q[2] * w; yi, xi = min(TH - 1, max(0, int(z[1] * TH))), min(TW - 1, max(0, int(z[0] * TW))); col[i] = stx[max(0, yi - 1):yi + 2, max(0, xi - 1):xi + 2].reshape(-1, 3).mean(0)
    if o.get('draw'):
        A, mask = cutout(os.path.join(SRC, o['draw'])); H, W = mask.shape; body = sv[np.unique(sf[:len(sf) - nclub])]; base = turn(body, 1, -o.get('drawyaw', 0)); _, D, e, m, uc, v0, xc, y0 = fit(base, mask)
        Q = turn(turn(hit, 1, -o.get('drawyaw', 0)), 0, math.degrees(e)); M = turn(turn(N, 1, -o.get('drawyaw', 0)), 0, math.degrees(e)); eye = np.array([0, 0, D]); d = eye - Q; d /= np.linalg.norm(d, axis=1)[:, None]; face = (M * d).sum(1); s = 1 / (D - Q[:, 2]); X = (Q[:, 0] * s - uc) * m + xc; Y = (-Q[:, 1] * s - v0) * m + y0
        if 'lens' in o: lx, ly, lr, lk = o['lens'][0] * W / 1024, o['lens'][1] * H / 1024, o['lens'][2] * W / 1024, o['lens'][3]; r = np.hypot(X - lx, Y - ly) / lr; f = np.where(r < 1, 1 / lk + (1 - 1 / lk) * S(.45, 1, r), 1); X, Y = lx + (X - lx) * f, ly + (Y - ly) * f
        inn = mask.copy()
        for _ in range(4): inn = inn & np.roll(inn, 1, 0) & np.roll(inn, -1, 0) & np.roll(inn, 1, 1) & np.roll(inn, -1, 1)
        xi, yi = np.clip(X.astype(int), 1, W - 2), np.clip(Y.astype(int), 1, H - 2); seen = inn[yi, xi] & (face > .2) & ~club; B = turn(turn(sv, 1, -o.get('drawyaw', 0)), 0, math.degrees(e)); bv = BVHTree.FromPolygons([tuple(p) for p in B], [tuple(int(i) for i in f) for f in sf])
        for i in np.where(seen)[0]:
            h = bv.ray_cast(Vector(Q[i] + M[i] * .012 + d[i] * .012), Vector(d[i]), 3.); seen[i] = h[0] is None
        g = np.stack([A[yi + dy, xi + dx] for dy in (-1, 0, 1) for dx in (-1, 0, 1)], 0).mean(0) * .5 + A[yi, xi] * .5; w = S(.3, .62, face) * seen; q = w > .9; F = np.concatenate([col[q], np.ones((q.sum(), 1))], 1); R = 2e-3 * q.sum(); I = np.eye(4) * R; gain = np.clip(g[q].mean() / max(col[q].mean(), 1e-3), .7, 2.4); T0 = np.concatenate([np.eye(3) * gain, np.zeros((1, 3))]); Mx = np.linalg.solve(F.T @ F + I, F.T @ g[q] + R * T0)
        fitd = np.clip(np.concatenate([col, np.ones((len(col), 1))], 1) @ Mx, 0, 1); blue = S(.06, .16, col[:, 2] - col[:, :2].max(1)); fitd = fitd * (1 - blue[:, None]) + np.clip(col * gain, 0, 1) * blue[:, None]; fitd[club] = col[club]; print('  from the drawing %.0f %%, brighter x %.2f' % (100 * w.mean(), gain)); col = fitd * (1 - w[:, None]) + g * w[:, None]
    im = np.zeros((n, n, 3)); im[got] = col
    for _ in range(5):
        s2 = np.zeros((n, n, 3)); c = np.zeros((n, n))
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)): g2 = np.roll(got, (dy, dx), (0, 1)); s2 += np.roll(im, (dy, dx), (0, 1)) * g2[..., None]; c += g2
        q = ~got & (c > 0); im[q] = s2[q] / c[q][:, None]; got = got | q
    im[~got] = col.mean(0); return im
def ice(im, k):   # blue skin would be taken for the owner's cloth: pale frost instead; the deep blue of the cloth stays
    mx, mn = im.max(2), im.min(2); b = im[..., 2]; cool = S(.02, .08, b - im[..., 0]) * S(.86, .7, (mx - mn) / np.maximum(mx, 1e-3)); l = im.mean(2); p = np.stack([l * .86, l * 1.04 + .015, l * 1.06 + .02], 2); return im * (1 - k * cool[..., None]) + p * k * cool[..., None]

# ---------- a club: a trunk with roots of rock and bronze bands ----------
def frost(im):   # frost has no black spots: the dark corners of the generated picture are lifted to the shade of the skin
    im = np.array(im, float); c = im[..., :3]; L = c.mean(-1); skin = 1 - np.clip((c[..., 2] - c[..., :2].max(-1) - .10) / .10, 0, 1); up = np.maximum(L, .50 + .30 * L) / np.maximum(L, 1e-3); k = np.clip((L - .02) / .05, 0, 1) * skin; tint = np.array((.86, 1.04, 1.10)); g = L[..., None] * tint; c2 = c * (1 - .5 * k[..., None]) + g * .5 * k[..., None]; im[..., :3] = np.clip(c2 * (1 + (up - 1) * k)[..., None], 0, 1); return im
def club(o, TX):   # its place in the hand; the picture gets a strip for it on the right
    hx, hy, hz = o['club'][:3]; L = o['club'][3]; m, n = 26, 14; r = np.random.default_rng(5); ph = r.uniform(0, 6.28, 9); P, UVs, T = [], [], []
    for i in range(m + 1):
        u = i / m; rad = (.036 + .012 * np.sin(u * 9) if u < .3 else .036 + (.108 - .036) * S(.24, .86, u)) * (1 if u < .97 else .72); rad *= o['club'][4]
        for j in range(n): a = 2 * np.pi * j / n; k = 1 + .10 * np.sin(3 * a + ph[0] + u * 5) + .07 * np.sin(5 * a + ph[1] - u * 11) * (u > .3); P.append((hx + np.cos(a) * rad * k + .02 * np.sin(u * 4 + 1), hy + np.sin(a) * rad * k + .03 * np.sin(u * 3), hz + (u - .16) * L))
    F = []
    for i in range(m):
        for j in range(n): a, b, c, d = i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j; F += [(a, b, c), (a, c, d)]; q = [(j / n, i / m), ((j + 1) / n, i / m), ((j + 1) / n, (i + 1) / m), (j / n, (i + 1) / m)]; UVs += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
    for e, i in ((0, 0), (1, m)):
        P.append(tuple(np.mean(P[i * n:i * n + n], 0) + (0, 0, .02 if e else -.01))); c = len(P) - 1
        for j in range(n): a, b = i * n + j, i * n + (j + 1) % n; F.append((a, b, c) if e else (b, a, c)); UVs.append(((j / n, .985 if e else .02),) * 3)
    for k in range(9):   # rocks grown into the head
        u = r.uniform(.6, .97); a = r.uniform(0, 6.28); rad = .1 * o['club'][4]; c = np.array((hx + np.cos(a) * rad, hy + np.sin(a) * rad + .03 * np.sin(u * 3), hz + (u - .16) * L)); d = np.array((np.cos(a), np.sin(a), .15)); s = r.uniform(.028, .045) * o['club'][4]; x = np.cross(d, (0, 0, 1)); x /= np.linalg.norm(x); y = np.cross(d, x); b = len(P); P += [tuple(c + (x * np.cos(q) + y * np.sin(q)) * s) for q in np.arange(5) * 1.2566] + [tuple(c + d * s * 1.9)]
        for j in range(5): F.append((b + j, b + (j + 1) % 5, b + 5)); UVs.append(((.1 + k * .09, 1.2),) * 3)
    H, W = TX.shape[:2]; st = max(1, W // 2048); TX = TX[::st, ::st]; H, W = TX.shape[:2]; w = W // 4; g = np.random.default_rng(2); yy, xx = np.mgrid[0:H, 0:w] / np.array([H, w])[:, None, None]
    grain = np.sin(xx * 60 + 4 * np.sin(yy * 9) + 2 * np.sin(yy * 31 + xx * 12)) * .5 + np.sin(xx * 141 + yy * 14) * .25; wood = np.array((.44, .30, .19)) * (1 + .22 * grain[..., None]) * (1 + .06 * g.standard_normal((H, w))[..., None])
    for b in (.3, .62, .84): q = np.abs(yy - b) < .018; wood[q] = np.array((.72, .50, .24)) * (.85 + .3 * np.sin((yy[q] - b) * 90 + 1.4))[..., None]
    grip = yy < .27; wood[grip] = np.array((.36, .20, .13)) * (.85 + .2 * np.sign(np.sin((yy[grip] * 1.3 + xx[grip] * .05) * 260)))[..., None]; hh = H // 5; rock = np.array((.52, .50, .47)) * (1 + .1 * g.standard_normal((hh, w)))[..., None]
    out = np.zeros((H, W + w, 3), np.float32); out[:, :W] = TX; out[:, W:] = np.clip(wood, 0, 1); out[H - hh:, W:] = np.clip(rock, 0, 1); q = np.array(UVs, float); rk = q[..., 1] > 1.1; q[..., 1] = np.where(rk, .9, q[..., 1] * .79); q[..., 0] = (W + 2 + q[..., 0] * (w - 4)) / (W + w)
    return np.array(P), np.array(F), q, out, W / (W + w)

# ---------- the skeletons ----------
near2 = lambda V, x, y, r: V[(np.hypot(V[:, 0] - x, V[:, 1] - y) < r)]
def deep(V, x, y, r=.06):   # the middle of the body's depth at a spot of the front view
    z = near2(V, x, y, r)[:, 2]; return float((np.percentile(z, 4) + np.percentile(z, 96)) / 2) if len(z) > 9 else 0.
def giant(V, o):
    c = lambda y: [0, y, deep(V, 0, y, .1)]; hz = deep(V, *o['th'], .08); B = [('hip', '', [0, o['hip'], hz]), ('spine', 'hip', c(o['spine'])), ('chest', 'spine', c(o['chest']))]
    if 'head' in o: B += [('neck', 'chest', [0, o['neck'], deep(V, .06, o['neck'] + .02, .08)]), ('head', 'neck', [0, o['head'], deep(V, .06, o['head'], .08)])]
    for s, n in ((1, 'L'), (-1, 'R')):
        J = lambda k, r=.06: [s * o[k][0], o[k][1], deep(V, s * o[k][0], o[k][1], r)]; B += [('s' + n, 'chest', J('sh', .1)), ('u' + n, 's' + n, J('sh', .1)), ('f' + n, 'u' + n, J('el')), ('h' + n, 'f' + n, J('wr')), ('t' + n, 'hip', J('th', .08)), ('k' + n, 't' + n, J('kn')), ('a' + n, 'k' + n, J('an', .05))]
    return [dict(n=n, a=a, p=tuple(p)) for n, a, p in B]
def smooth(W, F, r):
    E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); dg = np.bincount(E.ravel(), minlength=len(W))[:, None]
    for _ in range(r): Y = np.zeros_like(W); np.add.at(Y, E[:, 0], W[E[:, 1]]); np.add.at(Y, E[:, 1], W[E[:, 0]]); W = .5 * W + .5 * Y / np.maximum(dg, 1)
    return W
def wgiant(V, F, o, B, isclub):
    ix = {b['n']: i for i, b in enumerate(B)}; at = {b['n']: np.array(b['p']) for b in B}; W = np.zeros((len(V), len(B))); x, y, z = V.T
    g1 = S(o['hip'] + .06, o['spine'] + .1, y); g2 = S(o['spine'] + .08, o['chest'] + .1, y); W[:, ix['hip']] = 1 - g1; W[:, ix['spine']] = g1 * (1 - g2); W[:, ix['chest']] = g1 * g2
    if 'head' in o: a = S(o['neck'] - .05, o['neck'] + .06, y); b = S(o['head'] - .05, o['head'] + .07, y); c = W[:, ix['chest']].copy(); W[:, ix['chest']] = c * (1 - a); W[:, ix['neck']] = c * a * (1 - b); W[:, ix['head']] = c * a * b
    for s, n in ((1, 'L'), (-1, 'R')):
        th, kn, an = at['t' + n], at['k' + n], at['a' + n]; side = S(-.07, .07, x * s); t = S(th[1] + .11, th[1] - .11, y) * side; W[:, :5] *= (1 - t)[:, None] if s == 1 else 1; W[:, ix['t' + n]] = t; W[:, ix['k' + n]] = 0
        k = S(kn[1] + .06, kn[1] - .06, y) * S(.05, .09, x * s); f = S(an[1] + .05, an[1] - .02, y) * k; W[:, ix['a' + n]] = t * f; W[:, ix['k' + n]] = t * k * (1 - f); W[:, ix['t' + n]] = t * (1 - k)
    legs = sum(W[:, ix[k + n]] for k in 'tka' for n in 'LR'); body = [i for b, i in ix.items() if b[0] not in 'tka' or b in ('chest',)]; rest = 1 - legs; tot = W[:, body].sum(1); W[:, body] *= (rest / np.maximum(tot, 1e-6))[:, None]
    for s, n in ((1, 'L'), (-1, 'R')):   # the arm: below the armpit whatever lies outside the widest gap, above it a soft edge through the shoulder
        sh, el, wr = at['u' + n], at['f' + n], at['h' + n]; X = x * s; pit = o['pit']; ys = np.arange(o['tip'][1] - .06, pit + .01, .02); line = []
        for q in ys:
            ax_ = np.interp(q, [o['tip'][1], o['wr'][1], o['el'][1], o['sh'][1]], [o['tip'][0], o['wr'][0], o['el'][0], o['sh'][0]]); p = np.sort(X[(abs(y - q) < .014) & (X > ax_ - .26) & (X < ax_ + .02) & ~isclub]); g = np.diff(p); i = g.argmax() if len(g) else 0; line.append((p[i] + p[i + 1]) / 2 if len(g) and g[i] > .012 else np.nan)
        line = np.array(line); ok = ~np.isnan(line); line = np.interp(ys, ys[ok], line[ok]) if ok.any() else np.full(len(ys), o['sh'][0] - .08); print('  arm', n, 'gap found at', int(ok.sum()), 'of', len(ys), 'inner edge', line[::4].round(2))
        up = S(pit - .02, sh[1], y); edge = np.interp(y, ys, line) * (1 - up) + (o['sh'][0] - .07) * up; so = .012 + .085 * up; A = S(edge - so, edge + so, X) * (y > o['tip'][1] - .1); A = np.where(isclub, float(n == 'R'), A); W *= (1 - A)[:, None]
        d1 = el - sh; l1 = np.linalg.norm(d1); a1 = (V - sh) @ d1 / l1; d2 = wr - el; l2 = np.linalg.norm(d2); a2 = (V - el) @ d2 / l2; u = S(-.03, .17, a1); f = S(-.06, .06, a2) * (a1 > l1 * .5); h = S(l2 - .05, l2 + .03, a2) * (a1 > l1 * .5); f = np.where(isclub, 1, f); h = np.where(isclub, 1, h); u = np.maximum(u, f)
        W[:, ix['s' + n]] += A * (1 - u); W[:, ix['u' + n]] += A * u * (1 - f); W[:, ix['f' + n]] += A * f * (1 - h); W[:, ix['h' + n]] += A * f * h
    return smooth(W, F, o.get('smooth', 6))
def beast(V, o):
    (hz, hy), (sz, sy), (cz, cy) = o['body']; B = [('hip', '', (0, hy, hz)), ('spine', 'hip', (0, sy, sz)), ('chest', 'spine', (0, cy, cz))]; a = 'chest'
    for i, q in enumerate(o['neck'][:-2]): B.append(('n%d' % i, a, q)); a = 'n%d' % i
    B.append(('head', a, o['neck'][-2])); [B.append((n, q[0], q[1])) for n, q in o.get('extra', {}).items()]
    for j, L in enumerate(o.get('tails', [])):
        a = 'hip'
        for i, q in enumerate(L[:-1]): B.append(('q%d%s' % (i, chr(97 + j)), a, q)); a = 'q%d%s' % (i, chr(97 + j))
    for n, L in o['legs'].items(): B += [('t' + n, 'hip' if n[0] == 'h' else 'chest', L[0]), ('k' + n, 't' + n, L[1]), ('a' + n, 'k' + n, L[2])]
    return [dict(n=n, a=a, p=tuple(p)) for n, a, p in B]
def along(V, P):   # how far along the line P the nearest place lies, how far away it is
    P = np.array(P, float); ln = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); best = np.full(len(V), 9.); arc = np.zeros(len(V))
    for i in range(len(P) - 1): d = P[i + 1] - P[i]; t = np.clip((V - P[i]) @ d / max(d @ d, 1e-9), 0, 1); q = np.linalg.norm(V - P[i] - t[:, None] * d, axis=1); u = q < best; best[u] = q[u]; arc[u] = ln[i] + t[u] * (ln[i + 1] - ln[i])
    d = P[1] - P[0]; bk = (V - P[0]) @ d / np.linalg.norm(d); return np.where((arc <= 0) & (bk < 0), bk, arc), best, ln
def chain(W, inn, arc, ln, idx, st):   # spreads `inn` over the bones idx along the line
    prev = inn.copy()
    for i, k in enumerate(idx): nx = S(ln[i + 1] - st, ln[i + 1] + st, arc) if i + 1 < len(idx) else np.zeros(len(W)); W[:, k] += prev * (1 - nx); prev = prev * nx
def wbeast(V, F, o, B, isclub):
    ix = {b['n']: i for i, b in enumerate(B)}; W = np.zeros((len(V), len(B))); x, y, z = V.T; (hz, hy), (sz, sy), (cz, cy) = o['body']; g1 = S(hz + .08, sz + .1, z); g2 = S(sz + .08, cz + .06, z); W[:, 0] = 1 - g1; W[:, 1] = g1 * (1 - g2); W[:, 2] = g1 * g2
    N = o['neck']; arc, d, ln = along(V, N); idx = [ix['n%d' % i] for i in range(len(N) - 2)] + [ix['head']]; inn = S(-.1, .1, arc) * (d < o.get('neckr', .5)) * (z > N[0][2] - .12); W *= (1 - inn)[:, None]; chain(W, inn, arc, ln, idx, o.get('necks', .08))
    for n, q in o.get('extra', {}).items():
        P = q[1]; d = np.linalg.norm((V - np.array(q[2])) / np.array(q[3]), axis=1); g = S(1.12, .85, d); W *= (1 - g)[:, None]; W[:, ix[n]] += g
    T = o.get('tails', [])
    if T:
        A = [along(V, L) for L in T]; D = np.stack([a[1] / o.get('tailw', [1] * len(T))[j] for j, a in enumerate(A)], 1); own = D.argmin(1)
        for j, (arc, d, ln) in enumerate(A): g = S(-.02, o.get('tailin', .12), arc) * (own == j) * (d < o.get('tailr', .3)); W *= (1 - g)[:, None]; chain(W, g, arc, ln, [ix['q%d%s' % (i, chr(97 + j))] for i in range(len(T[j]) - 1)], .07)
    for n, L in o['legs'].items():
        P = [np.array(p, float) for p in L[:3]]; foot = P[2] + (0, -.12, .06); arc, d, ln = along(V, [*P, foot]); r = L[3]; g = S(r, r * .7, d) * S(P[0][1] + .1, P[0][1] - .14, y); g = np.maximum(g, S(P[1][1] + .02, P[1][1] - .05, y) * (d < r * 1.5) * (abs(x - P[2][0]) < r * 1.6)); W *= (1 - g)[:, None]; k = S(P[1][1] + .06, P[1][1] - .06, y); f = S(P[2][1] + .045, P[2][1] - .02, y); W[:, ix['t' + n]] += g * (1 - k); W[:, ix['k' + n]] += g * k * (1 - f); W[:, ix['a' + n]] += g * k * f
    return smooth(W, F, o.get('smooth', 7))

for id in IDS:
    o = CFG[id]; big = o.get('kind', 'giant') == 'beast'; V, F, UV, TX = load(os.path.join(SRC, o.get('glb', id) + '.glb')); V = turn(V, 1, o.get('yaw', 0)); lo, hi = V.min(0), V.max(0); V = (V - (lo + hi) / 2) * 2 / (hi - lo)[1 if not big else [0, 1, 2]].max(); V[:, 0] -= o.get('dx', 0); nclub = 0
    if 'club' in o: cv, cf, cu, TX, k = club(o, TX); UV = UV * (k, 1); F = np.concatenate([F, cf + len(V)]); V = np.concatenate([V, cv]); UV = np.concatenate([UV, cu]); nclub = len(cf)
    print(id, 'points', len(V), 'box', V.min(0).round(2), V.max(0).round(2))
    if MODE == 'look': shots(os.path.join(OUT, id + '-bak.png'), [(V, UV, F)], ((0, -1, 0), (1, 0, 0), (0, -.0001, 1)), image(TX), 2.4, True, 800); continue
    D, T = skin(V, F, o.get('vox', .012))
    for x, y, r, k in o.get('bump', []): q = np.hypot(D[:, 0] - x, D[:, 1] - y) / r; zf = D[(q < 1), 2].max() if (q < 1).any() else 0; D[:, 2] += np.where((q < 1) & (D[:, 2] > zf - .12), k * np.sqrt(np.clip(1 - q * q, 0, 1)), 0)
    from mathutils import kdtree; N = normals(D, T); isc = np.zeros(len(D), bool)
    if nclub: kc = kdtree.KDTree(len(cv)); [kc.insert(p, i) for i, p in enumerate(cv)]; kc.balance(); hx, hy, hz, L, cr = o['club']; ax_ = D - (hx, hy, hz); isc = (np.hypot(ax_[:, 0], ax_[:, 1]) < .16 * cr) & (((ax_[:, 2] > .13) & (ax_[:, 2] < L)) | ((ax_[:, 2] < -.1) & (ax_[:, 2] > -.2 * L)))
    B = (beast if big else giant)(V[:len(V) - (len(cv) if nclub else 0)], o); kD = (wbeast if big else wgiant)(D, T, o, B, isc); at = {b['n']: np.array(b['p'], float) for b in B}; hd = at.get('head', np.array([0, o.get('face', .7), 0])) + (0, .1, 0)
    near = lambda p: np.maximum(S(.42, .22, np.linalg.norm(p - hd, axis=1)), 0); v, t = thin(D, T, o.get('tris', 9500), near); kd = kdtree.KDTree(len(D)); [kd.insert(p, i) for i, p in enumerate(D)]; kd.balance(); f5 = np.array([[i for _, i, _ in kd.find_n(p, 5)] for p in v]); nn = N[f5].mean(1); nn /= np.maximum(np.linalg.norm(nn, axis=1), 1e-9)[:, None]
    W = kD[f5[:, :3]].mean(1); k = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, k, 1); w /= np.maximum(w.sum(1, keepdims=True), 1e-9); wb = np.floor(w * 255 + 1e-6); wb[:, 0] += 255 - wb.sum(1)
    n = o.get('tex', 1024); uv = flat(v, t, n, near); im = tone(paint(v, t, nn, uv, n, (V, F, UV, TX), o, nclub), o); im = frost(ice(im, o['ice'])) if 'ice' in o else im; cu_ = uv.reshape(-1, 2); key = np.concatenate([t.reshape(-1, 1), np.round(cu_ * 65535).astype(int)], 1); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); i0 = u[:, 0]; t2 = inv.reshape(-1, 3)
    y0 = np.percentile(D[~isc][:, 1], .02); h = o.get('h', 1.25); sc = h / (D[~isc][:, 1].max() - y0) * o.get('size', 1); put = lambda p: (np.asarray(p, float) - (0, y0, o.get('cz', 0))) * sc; Vv = put(v[i0]); s = int(32000 / abs(Vv).max()); assert len(Vv) < 65536
    bones = [dict(n=b['n'], a=b['a'], p=[round(float(q), 4) for q in ((at[b['n']] - at[b['a']]) * sc if b['a'] else put(at[b['n']]))]) for b in B]
    blob = np.round(Vv * s).astype('<i2').tobytes() + np.round(nn[i0] * 127).astype('i1').tobytes(); blob += b'\0' * (len(blob) % 2); blob += np.round(np.clip(cu_[first], 0, 1) * 65535).astype('<u2').tobytes() + t2.astype('<u2').tobytes() + k[i0].astype('u1').tobytes() + wb[i0].astype('u1').tobytes()
    hj = json.dumps(dict(h=h, kind=o.get('kind', 'giant'), club=int(nclub > 0), s=s, bones=bones, parts=[dict(n='body', p=[0, 0, 0], v=len(Vv), t=len(t2))]), separators=(',', ':')).encode(); hj += b' ' * (-(len(hj) + 4) % 4); open(os.path.join(OUT, id + '.bin'), 'wb').write(struct.pack('<I', len(hj)) + hj + blob)
    i = image(im); i.filepath_raw = os.path.join(OUT, id + '.webp'); i.file_format = 'WEBP'; i.save(quality=88); print('GIANT', id, 'tris', len(t2), 'verts', len(Vv), 'bones', len(B), 'bytes', len(blob), 'picture', os.path.getsize(os.path.join(OUT, id + '.webp')))
    hue = (np.arange(len(B)) * .381) % 1; cl = np.stack([.5 + .5 * np.cos(6.283 * (hue + q)) for q in (0, .33, .67)], 1); wc = W @ cl / np.maximum(W.sum(1, keepdims=True), 1e-9); shots(os.path.join(OUT, id + '.png'), [(v, uv, t)], ((0, -1, .05), (.8, -.8, .7), (-.3, 1, .3)), image(im), 2.4)
    fc = wc[t].mean(1); q = np.arange(len(t)); m = int(math.ceil(math.sqrt(len(t)))); pal = np.zeros((m, m, 3)); pal[q // m, q % m] = fc; pu = np.repeat(np.stack([(q % m + .5) / m, (q // m + .5) / m], 1)[:, None], 3, 1); shots(os.path.join(OUT, id + '-kemik.png'), [(v, pu, t)], ((0, -1, 0), (1, 0, 0), (0, 1, 0)), image(pal), 2.4)
