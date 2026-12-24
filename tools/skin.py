# Ötüken - used by make-units.py and make-buildings.py (Blender)
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# one closed skin around the figure: the generated mesh has layers inside each other, which fall to pieces when thinned.
# Its surface is marked on a grid, everything the air outside cannot reach counts as solid, and the solid's face is
# drawn again (surface nets), then laid back onto the figure.
def skin(V, F, vox):
    lo = V.min(0) - 4 * vox; n = np.ceil((V.max(0) - lo) / vox).astype(int) + 5; occ = np.zeros(n, bool)
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; L = np.sqrt(np.maximum(np.maximum(((a - b) ** 2).sum(1), ((b - c) ** 2).sum(1)), ((a - c) ** 2).sum(1)))
    for m in range(1, 60):   # points on every triangle, closer together than a cell
        q = np.ceil(L / (vox * .7)).astype(int).clip(1, 59) == m
        if not q.any(): continue
        for i in range(m + 1):
            for j in range(m + 1 - i):
                g = ((a[q] * i + b[q] * j + c[q] * (m - i - j)) / m - lo) / vox; g = g.astype(int); occ[g[:, 0], g[:, 1], g[:, 2]] = True
    def grow(x):
        y = x.copy()
        for k in range(3):
            s1 = [slice(None)] * 3; s2 = [slice(None)] * 3; s1[k] = slice(1, None); s2[k] = slice(None, -1)
            y[tuple(s1)] |= x[tuple(s2)]; y[tuple(s2)] |= x[tuple(s1)]
        return y
    wall = grow(occ); out = np.zeros(n, bool); out[0] = out[-1] = True; out[:, 0] = out[:, -1] = True; out[:, :, 0] = out[:, :, -1] = True; out &= ~wall
    while True:
        y = grow(out) & ~wall
        if y.sum() == out.sum(): break
        out = y
    solid = ~grow(out)   # (the wall was one cell too thick)
    # a softened field gives the net its slopes
    f = solid.astype(np.float32)
    for _ in range(2):
        for k in range(3): f = (np.roll(f, 1, k) + 2 * f + np.roll(f, -1, k)) / 4
    ins = f > .5; corners = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]; m = n - 1
    cnt = sum(ins[i:i + m[0], j:j + m[1], k:k + m[2]].astype(int) for i, j, k in corners); cell = (cnt > 0) & (cnt < 8)
    ids = np.full(m, -1); ids[cell] = np.arange(cell.sum()); C = np.argwhere(cell); acc = np.zeros((len(C), 3)); w = np.zeros(len(C))
    for i, p in enumerate(corners):
        for q in corners[i + 1:]:
            if sum(abs(x - y) for x, y in zip(p, q)) != 1: continue
            fa = f[tuple((C + p).T)]; fb = f[tuple((C + q).T)]; h = (fa > .5) != (fb > .5); t = np.where(h, (.5 - fa) / np.where(fb == fa, 1, fb - fa), 0)[:, None]
            acc += (np.array(p) + t * (np.array(q) - np.array(p))) * h[:, None]; w += h
    P = lo + (C + acc / w[:, None] + .5) * vox; T = []
    for k in range(3):
        u, v = (k + 1) % 3, (k + 2) % 3; s1 = [slice(None)] * 3; s2 = [slice(None)] * 3; s1[k] = slice(None, -1); s2[k] = slice(1, None)
        for sg in (1, 0):
            e = np.argwhere(ins[tuple(s1)] & ~ins[tuple(s2)] if sg else ~ins[tuple(s1)] & ins[tuple(s2)]); eu, ev = np.zeros(3, int), np.zeros(3, int); eu[u] = 1; ev[v] = 1
            qd = [ids[tuple((e - d).T)] for d in (eu * 0, eu, eu + ev, ev)]
            if not sg: qd = qd[::-1]
            T += [np.stack([qd[0], qd[1], qd[2]], 1), np.stack([qd[0], qd[2], qd[3]], 1)]
    T = np.concatenate(T); par = np.arange(len(P))
    for _ in range(400):   # drop loose crumbs
        q = par.copy(); mn = par[T].min(1)
        for k in range(3): np.minimum.at(q, T[:, k], mn)
        q = q[q]
        if (q == par).all(): break
        par = q
    lab, ct = np.unique(par[T[:, 0]], return_counts=True); T = T[np.isin(par[T[:, 0]], lab[ct > .01 * len(T)])]
    bvh = BVHTree.FromPolygons([tuple(p) for p in V], [tuple(int(i) for i in x) for x in F]); D = np.zeros_like(P)
    for i, p in enumerate(P):
        h = bvh.find_nearest(Vector(p), vox * 2.5)
        if h[0] is not None: D[i] = np.array(h[0]) - p
    E = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); dg = np.bincount(E.ravel(), minlength=len(P))
    def soft(x, r):
        for _ in range(r):
            y = np.zeros_like(x); np.add.at(y, E[:, 0], x[E[:, 1]]); np.add.at(y, E[:, 1], x[E[:, 0]]); x = .5 * x + .5 * y / np.maximum(dg, 1)[:, None]
        return x
    P = soft(P + soft(D, 2), 1); print('  skin', len(P), len(T), 'pieces', len(lab)); return P, T
