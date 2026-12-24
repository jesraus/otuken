# Otuken - trees, rocks and plants of the maps, modelled piece by piece (every branch, leaf spray and stone is its own
# shape, no pictures on cards). Light that does not reach the inside of a crown is measured here (rays) and kept in the
# vertex colours, so the game draws them with its cheapest material. Out: doga.json + a preview picture.
# blender -b --python make-nature.py -- <out.json> <preview.png>
import bpy, sys, math, json, base64, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
OUT, PIC = sys.argv[sys.argv.index('--') + 1:][:2]
class M:                                    # triangles: corners, normals, grey, leaf (1: takes the climate's colour)
    def __init__(s): s.p, s.n, s.c, s.l = [], [], [], []
    def tri(s, a, b, c, col, leaf, nrm=None):
        a, b, c = map(np.asarray, (a, b, c)); f = np.cross(b - a, c - a); f = f / (np.linalg.norm(f) + 1e-9)
        for k, v in enumerate((a, b, c)):
            s.p.append(v); s.n.append(f if nrm is None else nrm(v, f)); s.c.append(col[k] if isinstance(col, (list, tuple)) and isinstance(col[0], (list, tuple, np.ndarray)) else col); s.l.append(leaf)
G = lambda v: (v, v, v)
def tube(m, pts, rad, col, sides=5):        # a trunk or bough through the points
    rings = []
    for i, p in enumerate(pts):
        p = np.asarray(p, float); d = np.asarray(pts[min(i + 1, len(pts) - 1)], float) - np.asarray(pts[max(i - 1, 0)], float); d /= np.linalg.norm(d)
        u = np.cross(d, (0, 1, 0) if abs(d[1]) < .9 else (1, 0, 0)); u /= np.linalg.norm(u); w = np.cross(d, u)
        rings.append([p + (u * math.cos(k / sides * math.tau) + w * math.sin(k / sides * math.tau)) * rad[i] for k in range(sides)])
    for i in range(len(rings) - 1):
        for k in range(sides):
            a, b, c, d = rings[i][k], rings[i][(k + 1) % sides], rings[i + 1][k], rings[i + 1][(k + 1) % sides]; cc = col(i, k) if callable(col) else col
            m.tri(a, c, b, cc, 0); m.tri(b, c, d, cc, 0)
def spray(m, o, d, L, W, droop, col, cen, soft, fold=.25, leaf=1):   # one leaf spray: a kite folded along its spine
    o, d = np.asarray(o, float), np.asarray(d, float); d /= np.linalg.norm(d); side = np.cross(d, (0, 0, 1.)); side /= np.linalg.norm(side) + 1e-9; up = np.cross(side, d)
    mid = o + d * L * .5 + up * L * .06; tip = o + d * L + np.array((0, 0, -droop * L)); a = mid + side * W - up * fold * W; b = mid - side * W - up * fold * W
    def nr(v, f):
        s = v - cen; s = s / (np.linalg.norm(s) + 1e-9); f = f if f @ s > 0 else -f; q = f * (1 - soft) + s * soft + np.array((0, 0, .15)); return q / np.linalg.norm(q)
    c0, c1 = G(col * .62), G(col); ct = G(col * 1.22)
    m.tri(o, a, tip, [c0, c1, ct], leaf, nr); m.tri(o, tip, b, [c0, ct, c1], leaf, nr)
def fib(n, r): 
    k = np.arange(n) + .5; ph = np.arccos(1 - 2 * k / n); th = np.pi * (1 + 5 ** .5) * k + r; return np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1)
R = np.random.default_rng(12)
def bunch(m, o, d, L, W, droop, col, cen, soft, tips=3, spread=.62):   # a leaf bunch: pointed tongues fanned out from one twig
    o, d = np.asarray(o, float), np.asarray(d, float); d /= np.linalg.norm(d); s = o - cen; s /= np.linalg.norm(s) + 1e-9; side = np.cross(d, s); side /= np.linalg.norm(side) + 1e-9
    def nr(v, f):
        q = v - cen; q = q / (np.linalg.norm(q) + 1e-9); f = f if f @ q > 0 else -f; q = f * (1 - soft) + q * soft + np.array((0, 0, .12)); return q / np.linalg.norm(q)
    for t in range(tips):
        a = (t - (tips - 1) / 2) * spread; e = d * math.cos(a) + side * math.sin(a); l = L * (1 if tips % 2 and t == tips // 2 else .84) * R.uniform(.9, 1.1); w = np.cross(e, s); w /= np.linalg.norm(w) + 1e-9
        k = col * R.uniform(.92, 1.08); b0 = o - w * W + e * l * .06; b1 = o + w * W + e * l * .06; tip = o + e * l + s * l * .12 - np.array((0, 0, droop * l)); m.tri(b0, b1, tip, [G(k * .66), G(k * .66), G(k * 1.20)], 1, nr)
LOD = 1
def crown(m, cen, rad, n, L, W, squash=1.0, droop=.25, col=.86, soft=.72, hang=.55, tips=3):   # a clump of leaf bunches over a dark heart
    import bmesh
    if LOD == 3: n = 9; L *= 1.5; W *= 1.75; rad *= 1.06
    cen = np.asarray(cen, float); sq = np.array((1, 1, squash)); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1); B = [[np.array(v.co) for v in f.verts] for f in bm.faces]; bm.free()
    for f in B: m.tri(*[cen + v * rad * .66 * sq for v in f], [G(col * (.46 + .14 * v[2])) for v in f], 1, lambda v, q: (v - cen) / (np.linalg.norm(v - cen) + 1e-9))
    for q in fib(n, R.random() * 6):
        if q[2] < -.80: continue
        j = q + R.normal(0, .09, 3); j /= np.linalg.norm(j); o = cen + j * rad * .62 * sq; down = np.array((0, 0, -1.)) - j * -j[2]; down /= np.linalg.norm(down) + 1e-6; g = np.array((math.cos(h := R.random() * 6.3), math.sin(h), 0)) * max(0, j[2]) * .8
        bunch(m, o, j * .62 + down * hang * (1 - max(0, j[2]) * .6) + g * 1.3 + R.normal(0, .12, 3), L * R.uniform(.85, 1.2), W * R.uniform(.9, 1.1), droop, col * (.80 + .26 * (j[2] * .5 + .5) + R.uniform(-.06, .06)), cen, soft, tips)
BARK = lambda i, k: tuple(np.array((.46, .345, .245)) * (.85 + .3 * ((k * 7 + i * 3) % 5) / 4))
def spruce(tiers, spokes, H=3.5, R0=.82, lean=.0, dens=1.0, start=.42, p=.92):
    m = M(); tube(m, [(0, 0, 0), (0, 0, .5), (lean, 0, H * .78)], [.13, .095, .03], BARK, 5)
    for t in range(tiers):
        f = t / (tiers - 1); z = start + (H - start - .30) * f ** p; r = R0 * (1 - f) ** .86 + .10; n = max(5, round(spokes * (1 - f * .45)))
        for k in range(n):
            a = (k + (t % 2) * .5) / n * math.tau + R.uniform(-.1, .1); rr = r * R.uniform(.86, 1.12); d = np.array((math.cos(a), math.sin(a), -.16 - .30 * (1 - f)))
            spray(m, (lean * f, 0, z + .16), d, rr, r * 1.9 / n * 1.45 * dens, .10, .74 + .34 * f + R.uniform(-.05, .05), np.array((lean * f, 0, z - r * .9)), .55, .42)
    for k in range(4): a = k / 4 * math.tau; spray(m, (lean, 0, H - .62), (math.cos(a) * .24, math.sin(a) * .24, 1), .64, .13, 0, 1.12, np.array((lean, 0, H - .7)), .6)
    return m
THIN = lambda L: L if LOD < 3 else [(x * .8, y * .8, z, r * 1.22) for (x, y, z, r) in L[:4 if len(L) > 5 else 3]]
def pine(n=1.0):       # Scots pine: a bare leaning red trunk, flat crowns up high
    m = M(); RB = lambda i, k: (.46, .33, .24) if i < 1 else (.66, .41, .24); tube(m, [(0, 0, 0), (.05, .02, .9), (.0, .08, 1.9), (.10, .05, 2.75)], [.13, .10, .075, .03], RB, 5)
    for (x, y, z, r) in THIN(((.10, .05, 2.80, .46), (.46, -.12, 2.30, .40), (-.42, .16, 2.12, .42), (.08, .50, 1.92, .34), (-.02, -.46, 1.98, .34))):
        tube(m, [(.02, .05, z - .42), (x * .8, y * .8, z - .08)], [.04, .02], RB, 3); crown(m, (x, y, z), r, round(24 * n), .34, .088 / n ** .5, .50, -.06, .84, .62, .25)
    return m
def birch(n=1.0):
    m = M(); W = lambda i, k: (.74, .71, .64) if (i * 5 + k * 3) % 7 else (.16, .15, .14)
    tube(m, [(0, 0, 0), (.02, .01, .35), (.03, .03, .75), (.01, .02, 1.15), (-.03, .03, 1.6), (0, 0, 2.6)], [.10, .08, .07, .06, .05, .015], W, 5)
    for (x, y, z, r) in THIN(((0, 0, 2.75, .40), (.30, .10, 2.25, .42), (-.30, .06, 2.05, .42), (.05, -.32, 1.85, .40), (.02, .34, 1.72, .38), (.22, -.12, 1.45, .32))):
        tube(m, [(0, .02, z - .5), (x * .8, y * .8, z - .1)], [.03, .014], W, 3); crown(m, (x, y, z), r * .92, round(24 * n), .31, .078 / n ** .5, 1.12, .25, .9, .72, .9)
    return m
def poplar(n=1.0):
    m = M(); tube(m, [(0, 0, 0), (.01, 0, .6), (0, 0, 3.4)], [.115, .09, .02], lambda i, k: (.54, .50, .42), 5)
    K = 7 if LOD < 3 else 4
    for i in range(K):
        f = i / (K - 1); z = .80 + 2.85 * f; r = (.40 * math.sin(math.pi * min(1, .20 + f * .80)) ** .62 + .06) * (1 if LOD < 3 else 1.25); a = i * 2.4; crown(m, (math.cos(a) * .07, math.sin(a) * .07, z), r, round(18 * n), .32, .080 / n ** .5, 1.35, -.30, .82 + .1 * f, .7, -.8)
    return m
def oak(n=1.0):
    m = M(); tube(m, [(0, 0, 0), (.04, .02, .45), (-.02, .04, .95), (.02, 0, 1.7)], [.19, .135, .12, .05], BARK, 6)
    for (x, y, z, r) in THIN(((.02, .02, 2.30, .50), (.52, .12, 1.88, .46), (-.50, .20, 1.80, .47), (.10, -.52, 1.74, .46), (.0, .56, 1.72, .44), (-.34, -.34, 1.55, .36), (.40, .45, 1.50, .34))):
        tube(m, [(0, .02, .85), (x * .75, y * .75, z - .2)], [.06, .025], BARK, 3); crown(m, (x, y, z), r, round(24 * n), .35, .098 / n ** .5, .84, .08, .86, .75, .7)
    return m
def bush(n=1.0):
    m = M()
    for (x, y, z, r) in ((0, 0, .20, .30), (.26, .06, .15, .22), (-.18, .20, .14, .23)): crown(m, (x, y, z), r, round(16 * n), .21, .060 / n ** .5, .85, .05, .88, .7, .5)
    return m
def tuft(k, h, w, lean, seed):              # a grass tuft: bent blades of three corners each
    m = M(); r = np.random.default_rng(seed)
    for i in range(k):
        a = i / k * math.tau + r.uniform(-.4, .4); q = np.array((math.cos(a), math.sin(a), 0)); s = np.array((-q[1], q[0], 0)); o = q * r.uniform(.01, .07); L = h * r.uniform(.7, 1.15); wd = w * r.uniform(.8, 1.2)
        up = lambda v, f: np.array((q[0] * .25, q[1] * .25, .93)); mid = o + q * L * lean * .35 + np.array((0, 0, L * .62)); tip = o + q * L * lean + np.array((0, 0, L))
        m.tri(o - s * wd, o + s * wd, mid + s * wd * .6, [G(.5), G(.5), G(.86)], 1, up); m.tri(o - s * wd, mid + s * wd * .6, tip, [G(.5), G(.86), G(1.2)], 1, up)
    return m
def stone(m, o, r, sq, seed, cuts=11, sub=1, tone=1.0, tall=1.0):   # a ball split by planes, edges left hard
    import bmesh
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2); g = np.random.default_rng(seed)
    for i in range(cuts):
        a = i * 2.4 + g.uniform(-.5, .5); u = (g.uniform(-.25, .35), g.uniform(.5, 1.1), g.uniform(1.6, 3))[(0, 0, 1, 1, 0, 2)[i % 6]]; d = np.array((math.cos(a), math.sin(a), u)); d /= np.linalg.norm(d); h = g.uniform(.62, .98) * (.92 if u > 1.5 else 1)
        res = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=d * h, plane_no=d, clear_outer=True); e = [x for x in res['geom_cut'] if isinstance(x, bmesh.types.BMEdge)]
        if e: bmesh.ops.contextual_create(bm, geom=e)
    bmesh.ops.dissolve_limit(bm, angle_limit=.10, verts=bm.verts[:], edges=bm.edges[:]); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    a = g.uniform(0, 6.3); ca, sa = math.cos(a), math.sin(a)
    for f in bm.faces:
        q = [np.array(((v.co.x * ca - v.co.y * sa) * r + o[0], (v.co.x * sa + v.co.y * ca) * r * sq + o[1], v.co.z * r * tall + o[2])) for v in f.verts]
        if max(v[2] for v in q) < -.02: continue
        t = tone * g.uniform(.92, 1.06); m.tri(*q, tuple(np.array((1.0, .97, .92)) * t), 0)
    bm.free()
def rocks(seed, items):
    m = M(); g = np.random.default_rng(seed)
    for (x, y, r, tall) in items: stone(m, (x, y, r * tall * .42), r, g.uniform(.72, 1), int(g.integers(1e6)), 12, tone=g.uniform(.92, 1.05), tall=tall)
    return m
def ao(m, rays=72, reach=1.6):
    P = np.array(m.p); N = np.array(m.n); T = [(i, i + 1, i + 2) for i in range(0, len(P), 3)]; V = [Vector(p) for p in P]; lo = P[:, 2].min(); k = len(V)
    V += [Vector((-9, -9, lo)), Vector((9, -9, lo)), Vector((9, 9, lo)), Vector((-9, 9, lo))]; T += [(k, k + 1, k + 2), (k, k + 2, k + 3)]; B = BVHTree.FromPolygons(V, T); D = fib(rays, 0); out = np.ones(k)
    for i in range(k):
        t = i // 3 * 3; c = (P[t] + P[t + 1] + P[t + 2]) / 3; o = P[i] * .86 + c * .14 + N[i] * .02; hit = 0; tot = 0
        for d in D:
            w = d @ N[i]
            if w <= .05: continue
            tot += w; h = B.ray_cast(Vector(o), Vector(d), reach)
            if h[0] is not None: hit += w * (1 - h[3] / reach * .6)
        out[i] = 1 - hit / max(tot, 1e-6)
    return out
SET = {}
def add(name, m, dark=.42):
    a = ao(m); C = np.array(m.c, float) * (dark + (1 - dark) * a ** .8)[:, None]; SET[name] = (np.array(m.p), np.array(m.n), C, np.array(m.l)); print(name, len(m.p) // 3, 'ucgen', C.max().round(2), flush=True)
add('ladin', spruce(9, 9)); add('ladin2', spruce(5, 7, dens=1.15)); add('cam', pine()); add('cam2', pine(.5)); add('hus', birch()); add('hus2', birch(.45)); add('kavak', poplar()); add('kavak2', poplar(.5)); add('mese', oak()); add('mese2', oak(.42))
add('cali', bush())
LOD = 3
add('ladin3', spruce(4, 6, dens=1.2)); add('cam3', pine()); add('hus3', birch()); add('kavak3', poplar()); add('mese3', oak())
LOD = 1
def berry(seed):          # a berry bush: low leafy clumps with fruit sitting on them
    m = M()
    for (x, y, z, r) in ((0, 0, .24, .34), (.30, .10, .17, .25), (-.24, .22, .17, .26), (-.04, -.30, .16, .25)): crown(m, (x, y, z), r, 15, .20, .062, .9, .05, .88, .7, .5)
    g = np.random.default_rng(seed)
    for (x, y, z, r) in ((0, 0, .24, .34), (.30, .10, .17, .25), (-.24, .22, .17, .26), (-.04, -.30, .16, .25)):
        for q in fib(12, seed):
            if q[2] < .05 or g.random() < .25: continue
            c = np.array((x, y, z)) + q * r * np.array((.98, .98, .95)); d = .042; T = [np.array(v) * d for v in ((1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0), (0, 0, 1))]
            for k in range(4): m.tri(c + T[k], c + T[(k + 1) % 4], c + T[4], (1.05, .16, .13), 0, lambda v, f: (v - c + (0, 0, .01)) / (np.linalg.norm(v - c + (0, 0, .01)) + 1e-9))
    return m
def lode(seed, kind):     # a deposit: split rock with the find showing on its broken faces. leaf 1 = the find
    g = np.random.default_rng(seed); a0 = g.uniform(0, 6.3); it = [(0, 0, .40, .95)] + [(math.cos(a0 + i * 2.1) * .36, math.sin(a0 + i * 2.1) * .36, g.uniform(.20, .27), g.uniform(.8, 1.1)) for i in range(3)] + [(math.cos(a0 + 1 + i * 1.6) * .50, math.sin(a0 + 1 + i * 1.6) * .50, g.uniform(.06, .10), .8) for i in range(4)]
    m = rocks(seed, it); n = len(m.p) // 3; P = np.array(m.p).reshape(n, 3, 3); N = np.array(m.n).reshape(n, 3, 3)[:, 0]; A = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1); ok = np.where((N[:, 2] > .1) & (A > .012))[0]
    def gem(c, d, r, L, tone):   # a crystal or nugget: six-sided, pointed
        d = d / np.linalg.norm(d); u = np.cross(d, (.3, .8, .5)); u /= np.linalg.norm(u); w = np.cross(d, u); k6 = [c + (u * math.cos(k / 5 * math.tau) + w * math.sin(k / 5 * math.tau)) * r for k in range(5)]; top = c + d * L; mid = [q + d * L * .55 for q in k6]
        for k in range(5):
            a, b = k, (k + 1) % 5; t = tone * g.uniform(.8, 1.15); m.tri(k6[a], k6[b], mid[b], G(t), 1); m.tri(k6[a], mid[b], mid[a], G(t), 1); m.tri(mid[a], mid[b], top, G(t * 1.1), 1)
    if kind == 'tas':     # cut blocks leaning on the rock
        for (x, y, w, h, l, a) in ((.46, -.30, .20, .13, .30, .4), (.50, -.26, .17, .12, .24, .9)):
            z = h * 1.0 if w < .19 else 0; ca, sa = math.cos(a), math.sin(a); Q = [np.array((x + (sx * w * ca - sy * l * sa) * .5, y + (sx * w * sa + sy * l * ca) * .5, z + sz * h)) for sz in (0, 1) for (sx, sy) in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            for f in ((4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
                t = 1.28 * g.uniform(.95, 1.05); m.tri(Q[f[0]], Q[f[1]], Q[f[2]], G(t), 0); m.tri(Q[f[0]], Q[f[2]], Q[f[3]], G(t), 0)
        return m
    for i in range(15 if kind == 'altin' else 11):
        t = g.choice(ok, p=A[ok] / A[ok].sum()); w = g.dirichlet((2, 2, 2)); c = w @ P[t]
        if kind == 'altin':
            for q in range(3):
                e = g.normal(0, .035, 3); gem(c + e - N[t] * .02, N[t] + g.normal(0, .5, 3), g.uniform(.026, .044), g.uniform(.05, .085), 1.0)
        else:
            for q in range(3): gem(c + g.normal(0, .03, 3) - N[t] * .02, N[t] * .8 + np.array((0, 0, .5)) + g.normal(0, .35, 3), g.uniform(.022, .040), g.uniform(.12, .26), 1.0)
    return m
for i in range(3): add('altin%d' % i, lode(100 + i * 7, 'altin')); add('tas%d' % i, lode(200 + i * 7, 'tas')); add('bor%d' % i, lode(300 + i * 7, 'bor'))
add('uzum0', berry(2)); add('uzum1', berry(5))
add('ot', tuft(9, .30, .020, .55, 3), .8); add('ot2', tuft(6, .46, .016, .30, 5), .8); add('saz', tuft(9, .95, .020, .22, 8), .7)
add('kaya', rocks(3, ((0, 0, .27, .8), (.30, -.08, .13, .8)))); add('kaya2', rocks(8, ((0, 0, .30, .9), (.34, .10, .17, .8), (-.14, .32, .13, .8), (.16, -.30, .09, .8))))
def crag(seed, n, R0, H):                     # an outcrop: slabs leaning on each other, tallest in the middle, rubble at the foot
    g = np.random.default_rng(seed); it = []
    for i in range(n):
        f = i / (n - 1); a = i * 2.4 + g.uniform(-.4, .4); q = R0 * f ** .75; it.append((math.cos(a) * q, math.sin(a) * q, R0 * (.52 - .30 * f) * g.uniform(.9, 1.15), H * (1 - f) ** 1.3 * g.uniform(.85, 1.1) + .75))
    return rocks(seed, it)
add('sarp', crag(21, 9, 1.25, 1.2)); add('sivri', crag(34, 10, 1.1, 2.6)); add('sarp2', crag(57, 8, 1.5, .8))
def b64(a): return base64.b64encode(a.tobytes()).decode()
J = {}
for k, (P, N, C, L) in SET.items():         # game axes: x, height, -y
    P = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1); N = np.stack([N[:, 0], N[:, 2], -N[:, 1]], 1); q = float(np.abs(P).max()); J[k] = dict(n=len(P), q=round(q, 5), p=b64(np.round(P / q * 32767).astype('<i2')), m=b64(np.round(N * 127).astype('i1')), c=b64(np.clip(np.round(np.concatenate([C / 1.5, L[:, None]], 1) * 255), 0, 255).astype('u1')))
json.dump(J, open(OUT, 'w'), separators=(',', ':'))
# ---- preview
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; TINT = dict(ladin=(.10, .19, .085), cam=(.16, .24, .09), hus=(.36, .42, .12), kavak=(.26, .36, .12), mese=(.20, .30, .09), cali=(.18, .27, .09), ot=(.3, .36, .13), saz=(.32, .34, .15), uzum0=(.18, .27, .09), uzum1=(.18, .27, .09)); GEM = dict(altin=(.9, .58, .12), bor=(.55, .8, .9))
mt = bpy.data.materials.new('m'); mt.use_nodes = True; bs = next(n for n in mt.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); at = mt.node_tree.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'c'; mt.node_tree.links.new(at.outputs['Color'], bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = 1
x = 0
for i, (k, (P, N, C, L)) in enumerate(SET.items()):
    me = bpy.data.meshes.new(k); me.from_pydata([tuple(p) for p in P], [], [(j, j + 1, j + 2) for j in range(0, len(P), 3)]); t = np.array(TINT.get(k.rstrip('23'), (.25, .235, .21))); ca = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); cc = np.ones((len(P), 4)); cc[:, :3] = np.where(L[:, None] > 0, C * np.array(GEM.get(k[:-1], t)), C if k.rstrip('23') in TINT else C * t); ca.data.foreach_set('color', cc.astype('f4').ravel())
    me.normals_split_custom_set([tuple(n) for n in N]); me.materials.append(mt); o = bpy.data.objects.new(k, me); o.location = (i % 8 * 2.0, -(i // 8) * 3.0, 0); sc.collection.objects.link(o)
g = bpy.data.meshes.new('g'); g.from_pydata([(-9, -20, 0), (30, -20, 0), (30, 9, 0), (-9, 9, 0)], [], [(0, 1, 2, 3)]); gm = bpy.data.materials.new('g'); gm.use_nodes = True; next(n for n in gm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (.16, .19, .07, 1); g.materials.append(gm); sc.collection.objects.link(bpy.data.objects.new('g', g))
w = bpy.data.worlds.new('w'); w.use_nodes = True; sc.world = w; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.6, .75, .9, 1); bg.inputs[1].default_value = .7
l = bpy.data.lights.new('s', 'SUN'); l.energy = 4.2; l.angle = .02; l.color = (1, .93, .82); o = bpy.data.objects.new('s', l); o.rotation_euler = Vector((.455, -.40, .795)).to_track_quat('Z', 'Y').to_euler(); sc.collection.objects.link(o)
c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 17; o = bpy.data.objects.new('c', c); d = Vector((0, -.64, .77)); o.location = Vector((7.0, -4.2, .9)) + d * 40; o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); sc.collection.objects.link(o); sc.camera = o
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 24; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 2; sc.render.resolution_x, sc.render.resolution_y = 1700, 1000; sc.view_settings.view_transform = 'Standard'; sc.render.filepath = PIC; bpy.ops.render.render(write_still=True)
