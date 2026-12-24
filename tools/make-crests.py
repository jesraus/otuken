# Ötüken - the signs of the peoples in relief, made from their drawings (numpy + scipy + Pillow).
#   python tools/make-crests.py <dir with turk.png sasani.png bizans.png cin.png viking.png> <out dir>
# (owner 2026-12-23: "türklerin şehir merkezinin simgesi keçi boynuzu değil bozkurt olmalı, keçiyi başka bir ülkede kullan")
# The outline of the drawing is filled with triangles and swells towards its middle; what stands out in life (a snout, the
# curl of a horn, a breast) is pushed forward by BUMP. Writes <out>/simge.glb: meshes ev1_0 .. ev1_4 in gold and
# ev1_5 .. ev1_9 as weathered carved wood for the first ages; each 1 tile high, its middle at 0, its back at z = 0.
import os, sys
from scipy import ndimage as nd
from scipy.spatial import Delaunay, cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cutlib import *
SRC, OUT = sys.argv[1:3]; S = 512; TEX = 200
# (x, y, half width, half height, how far) in shares of the picture, y down
BUMP = dict(turk=[(.5, .42, .2, .22, .1), (.5, .66, .12, .2, .24), (.5, .745, .08, .06, .1)],
            sasani=[(.5, .5, .13, .2, .16), (.5, .62, .09, .1, .12), (.24, .45, .13, .2, .08), (.76, .45, .13, .2, .08), (.5, .27, .09, .06, .1)],
            bizans=[(.5, .56, .14, .24, .16), (.33, .29, .12, .08, .08), (.67, .29, .12, .08, .08), (.5, .22, .08, .07, .06)],
            cin=[(.5, .48, .2, .24, .14), (.5, .6, .13, .1, .14), (.42, .39, .06, .05, .05), (.58, .39, .06, .05, .05)],
            viking=[(.5, .5, .15, .3, .16), (.5, .3, .1, .1, .1), (.5, .33, .035, .08, .12)])
def relief(id, tris):
    im = Image.open(os.path.join(SRC, id + '.png')).convert('RGB').resize((S, S), Image.LANCZOS); a = np.asarray(im, float); near = a.min(2) > 236; lab, n = nd.label(near); out = np.isin(lab, np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))[1:]) & near
    hole = [i for i in range(1, n + 1) if (lab == i).sum() > 60]; M = ~(out | np.isin(lab, hole)); M = nd.gaussian_filter(M.astype(float), 1.6) > .5; q, n = nd.label(M); M = np.isin(q, [i for i in range(1, n + 1) if (q == i).sum() > 900])
    ys, xs = np.where(M); cy, H = (ys.min() + ys.max()) / 2, np.ptp(ys) + 1; D = nd.distance_transform_edt(M) / H; g = lambda s: nd.gaussian_filter(a.mean(2), s)
    z = .115 * np.sqrt(np.clip(1 - (1 - np.clip(D / .085, 0, 1)) ** 2, 0, 1)); Y, X = np.mgrid[0:S, 0:S] / S; f = np.clip(D / .05, 0, 1)
    for x, y, rx, ry, k in BUMP[id]: z += f * k * np.exp(-((X - x) / rx) ** 2 - ((Y - y) / ry) ** 2)
    z += f * np.clip((g(3) - g(16)) / 255, -.25, .25) * .16; z = nd.gaussian_filter(z, 1.5)
    # points: along the outline, then a net inside it that is finer where the relief bends
    step = np.sqrt(M.sum() / tris * 2.1); edge = M & ~nd.binary_erosion(M, iterations=2); E = np.argwhere(edge)[:, ::-1].astype(float); keep = []; tree = []
    r = np.random.default_rng(3); order = np.argsort(np.arctan2(E[:, 1] - cy, E[:, 0] - S / 2), kind='stable')
    for p in E[order]:
        if not keep or np.min(np.hypot(*(np.array(keep) - p).T)) > step * .62: keep.append(p)
    B = np.array(keep); G = []
    for j, y in enumerate(np.arange(0, S, step * .87)):
        for x in np.arange((j % 2) * step / 2, S, step):
            if M[int(y), int(x)] and D[int(y), int(x)] * H > step * .5: G.append((x, y))
    P = np.concatenate([B, np.array(G)]); T = Delaunay(P).simplices; C = P[T].mean(1); mid = lambda i, j: (P[T[:, i]] + P[T[:, j]]) / 2; ins = lambda q: M[np.clip(q[:, 1].astype(int), 0, S - 1), np.clip(q[:, 0].astype(int), 0, S - 1)]
    ok = ins(C) & ((ins(mid(0, 1)).astype(int) + ins(mid(1, 2)) + ins(mid(0, 2))) >= 2); T = T[ok]
    zz = z[np.clip(P[:, 1].astype(int), 0, S - 1), np.clip(P[:, 0].astype(int), 0, S - 1)]; zz[:len(B)] *= .35
    # the picture: the colours run on past the outline, so no white shows at the edge
    ix = nd.distance_transform_edt(~nd.binary_erosion(M, iterations=4), return_distances=False, return_indices=True); tex = a[ix[0], ix[1]]; tex = 118 + (tex - 118) * 1.05
    return P, zz, T, len(B), Image.fromarray(tex.clip(0, 255).astype('uint8')).resize((TEX, TEX), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1, 60, 2)), cy, H
def wooden(im):   # the same carving in old wood and bone
    a = np.asarray(im, float); l = a.mean(2, keepdims=True) / 150; return Image.fromarray((np.array((186, 142, 96)) * l ** 1.05).clip(0, 255).astype('uint8'))
IDS = ('turk', 'sasani', 'bizans', 'cin', 'viking'); R = {i: relief(i, 620) for i in IDS}; A = Atlas(OUT, size=(1088, 416)); SOFT.update({i + k: 1 for i in IDS for k in ('', '0')})
for i in IDS: A.items += [(i, R[i][4]), (i + '0', wooden(R[i][4]))]
im = A.pack(); M = {}
for k, s in enumerate(('', '0')):
    for n, id in enumerate(IDS):
        P, z, T, nb, _, cy, H = R[id]; m = Mesh(A); V = lambda i, q=None: ((P[i, 0] - S / 2) / H, (cy - P[i, 1]) / H, z[i] if q is None else q); uv = lambda i: (P[i, 0] / S, P[i, 1] / S); cnt = {}
        for t in T:
            d, e = P[t[1]] - P[t[0]], P[t[2]] - P[t[0]]; t = t[::-1] if d[0] * e[1] - d[1] * e[0] < 0 else t
            m.tri([V(t[0]), V(t[1]), V(t[2])], id + s, [uv(i) for i in t])
            for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): e = (min(a, b), max(a, b)); cnt[e] = None if e in cnt else (a, b)
        for e in cnt.values():
            if e: a, b = e; m.quad([V(a), V(b), V(b, -.04), V(a, -.04)], id + s, [uv(a), uv(b), uv(b), uv(a)])
        M['ev1_%d' % (k * 5 + n)] = m
os.makedirs(OUT, exist_ok=True); save(OUT, 'simge', im, M, 0, 0, 0)
