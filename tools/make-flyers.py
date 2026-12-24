# Ötüken - puts a generated flying titan (GLB, gliding pose) on a skeleton: one skin of about 11000 triangles, a picture of
# its own, and four bones a point, moved by src/render/flight.js.
#   blender -b --python tools/make-flyers.py -- look  <dir with <id>.glb> <out dir> <id> ...   three plain views with a grid
#   blender -b --python tools/make-flyers.py -- build <dir with <id>.glb> <out dir> <id> ...   <id>.bin, <id>.webp, <id>.png
# Where the bones sit is read off the grid and written into tools/make-flyers.json. Axes: x left, y up, z forward.
import bpy, sys, os, json, struct, math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); from skin import skin
MODE, SRC, OUT, *IDS = sys.argv[sys.argv.index('--') + 1:]
CFG = json.load(open(os.path.join(HERE, 'make-flyers.json'), encoding='utf8')); SPAN = 2.9
S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def load(path):   # welded points, triangles, a texture place per corner, the picture
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=path); bpy.context.view_layer.update(); V, F, UV, TX = [], [], [], None; base = 0
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        me = o.data; me.calc_loop_triangles(); n = len(me.vertices); co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); M = np.array(o.matrix_world); co = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
        tv = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv); li = np.empty(len(tv), np.int32); me.loop_triangles.foreach_get('loops', li)
        img = next((nd.image for m in me.materials if m and m.node_tree for nd in m.node_tree.nodes if nd.type == 'TEX_IMAGE' and any(l.to_socket.name == 'Base Color' for s in nd.outputs for l in s.links)), None)
        W, H = img.size; px = np.empty(W * H * 4, np.float32); img.pixels.foreach_get(px); TX = px.reshape(H, W, 4)[..., :3]
        uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); UV.append(uv.reshape(-1, 2)[li].reshape(-1, 3, 2))
        V.append(np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)); F.append(tv.reshape(-1, 3) + base); base += n
    V, F, UV = np.concatenate(V).astype(float), np.concatenate(F), np.concatenate(UV); q = np.round(V / max(V.max(0) - V.min(0)) * 2e5).astype(np.int64)
    _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); V = V[first]; F = inv.ravel()[F]; ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); return V, F[ok], UV[ok], TX

def turn(V, ax, deg):
    a = math.radians(deg); c, s = math.cos(a), math.sin(a); i, j = [(1, 2), (2, 0), (0, 1)][ax]; W = V.copy(); W[:, i] = V[:, i] * c - V[:, j] * s; W[:, j] = V[:, i] * s + V[:, j] * c; return W
def uneven(V):   # how far the figure is from its own mirror image
    c = (V.min(0) + V.max(0)) / 2; best = 9
    for dx in np.linspace(-.05, .05, 11):
        P = V - c; P[:, 0] -= dx; h = .035; a = np.unique(np.floor(P / h).astype(int), axis=0); b = a.copy(); b[:, 0] = -b[:, 0] - 1; A = set(map(tuple, a)); best = min(best, 1 - len(A & set(map(tuple, b))) / len(A))
    return best
def stand(V, o):   # nose to +z, left and right alike, the wings level
    c = (V.min(0) + V.max(0)) / 2; V = (V - c) / (V.max(0) - V.min(0)).max(); sub = V[np.random.default_rng(1).permutation(len(V))[:60000]]
    if 'yaw' in o: y = o['yaw']
    else:
        L = [(uneven(turn(sub, 1, a)), a) for a in range(-90, 90, 6)]; y = min(L)[1]
        for st in (2, .7): y = min((uneven(turn(sub, 1, y + d * st)), y + d * st) for d in range(-3, 4))[1]
    V = turn(V, 1, y); sub = turn(sub, 1, y); r = o.get('roll')
    if r is None: r = min((uneven(turn(sub, 2, a)), abs(a), a) for a in np.linspace(-8, 8, 17))[2]
    V = turn(V, 2, r); V = turn(V, 1, o.get('flip', 0)); V = turn(V, 0, o.get('pitch', 0)); print('  yaw %.1f roll %.1f uneven %.3f' % (y, r, uneven(turn(sub, 2, r))))
    c = (V.min(0) + V.max(0)) / 2; V = V - c; mid = V[abs(V[:, 0]) < .12]; V[:, 0] -= o.get('dx', 0); return V * SPAN * o.get('size', 1) / (V[:, 0].max() - V[:, 0].min())

def shots(path, objs, views, tex, scale, grid=False, res=700):
    sc = bpy.context.scene; mt = bpy.data.materials.new('m'); mt.use_nodes = True; nd = mt.node_tree.nodes.new('ShaderNodeTexImage'); nd.image = tex; mt.node_tree.nodes.active = nd
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for v, uv, t in objs:   # uv per corner
        me = bpy.data.meshes.new('o'); me.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).tolist(), [], t.tolist()); l = me.uv_layers.new(name='u'); l.data.foreach_set('uv', uv.astype(np.float32).ravel()); me.materials.append(mt); me.shade_smooth(); sc.collection.objects.link(bpy.data.objects.new('o', me))
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = scale; sc.collection.objects.link(cam); sc.camera = cam
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'TEXTURE'; sc.view_settings.view_transform = 'Standard'; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = res; ims = []
    for d in views:
        d = Vector(d).normalized(); cam.location = d * 8; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = path + '.t.png'; bpy.ops.render.render(write_still=True)
        i = bpy.data.images.load(path + '.t.png'); a = np.empty(res * res * 4, np.float32); i.pixels.foreach_get(a); a = a.reshape(res, res, 4); bpy.data.images.remove(i); a[..., :3] = a[..., :3] * a[..., 3:] + .42 * (1 - a[..., 3:]); a[..., 3] = 1
        if grid:
            for k in np.arange(-1.6, 1.61, .1):
                p = int(res / 2 + k / scale * res)
                if 0 <= p < res: m = .5 if abs(k * 2 - round(k * 2)) < .01 else .16; col = np.array([1, .25, .1] if abs(k) < .01 else [1, 1, 1]); a[:, p, :3] = a[:, p, :3] * (1 - m) + col * m; a[p, :, :3] = a[p, :, :3] * (1 - m) + col * m
        ims.append(a)
    a = np.concatenate(ims, 1); i = bpy.data.images.new('p', a.shape[1], res); i.pixels.foreach_set(a.ravel()); i.filepath_raw = path; i.file_format = 'PNG'; i.save(); os.remove(path + '.t.png')
def image(im): i = bpy.data.images.new('s', im.shape[1], im.shape[0]); i.pixels.foreach_set(np.concatenate([np.clip(im, 0, 1), np.ones(im.shape[:2] + (1,))], 2).astype(np.float32).ravel()); return i

def normals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V)
    for k in range(3): np.add.at(N, F[:, k], n)
    return N / np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]
def thin(V, F, target, fine):   # fewer triangles; fine(v) 0..1: where more of them stay (the heads)
    SC = 100.; me = bpy.data.meshes.new('d'); me.from_pydata((V * SC).tolist(), [], F.tolist()); o = bpy.data.objects.new('d', me); bpy.context.scene.collection.objects.link(o); g = o.vertex_groups.new(name='k'); w = 1 - .8 * fine(V)
    for lv in np.unique(np.round(w, 1)): g.add([int(i) for i in np.where(np.round(w, 1) == lv)[0]], float(lv), 'REPLACE')
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = target / len(F); m.vertex_group = 'k'; m.vertex_group_factor = 1.4; ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); d = ev.to_mesh(); d.calc_loop_triangles()
    v = np.array([p.co[:] for p in d.vertices]) / SC; t = np.array([p.vertices[:] for p in d.loop_triangles], int); ev.to_mesh_clear(); bpy.data.objects.remove(o); return v, t

# the figure laid flat: every piece of skin seen from one of six sides is an island of its own
DIRS = [((0, 1, 0), (0, 2), 1.25), ((0, -1, 0), (0, 2), .62), ((1, 0, 0), (2, 1), 1.), ((-1, 0, 0), (2, 1), 1.), ((0, 0, 1), (0, 1), 1.1), ((0, 0, -1), (0, 1), .6)]
def flat(v, t, n, big):
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1), 1e-12)[:, None]; E = {}; nb = [[] for _ in t]
    for i, q in enumerate(t):
        for a, b in ((0, 1), (1, 2), (2, 0)):
            k = (min(q[a], q[b]), max(q[a], q[b])); j = E.get(k)
            if j is None: E[k] = i
            else: nb[i].append(j); nb[j].append(i)
    sc = np.stack([fn @ np.array(d, float) for d, _, _ in DIRS], 1) + np.array([.12, .05, 0, 0, 0, 0]); side = sc.argmax(1)
    for _ in range(6):   # a lone triangle goes with its neighbours
        new = side.copy()
        for i, L in enumerate(nb):
            if L: c = np.bincount(side[L], minlength=6); k = c.argmax(); new[i] = k if c[k] >= 2 and sc[i, k] > .12 else side[i]
        side = new
    lab = np.full(len(t), -1); isl = []
    for i in range(len(t)):
        if lab[i] >= 0: continue
        st = [i]; lab[i] = len(isl); L = []
        while st:
            a = st.pop(); L.append(a)
            for b in nb[a]:
                if lab[b] < 0 and side[b] == side[i]: lab[b] = lab[i]; st.append(b)
        isl.append((side[i], np.array(L)))
    rect = []
    for s, q in isl:
        _, ax, k = DIRS[s]; xy = v[t[q]][..., list(ax)]; lo = xy.reshape(-1, 2).min(0); hi = xy.reshape(-1, 2).max(0); f = k * (1.9 if big(v[t[q]].mean(1)).mean() > .5 else 1); xy = xy - lo; wh = hi - lo
        if wh[1] > wh[0]: xy = xy[..., ::-1]; wh = wh[::-1]
        rect.append((q, xy, wh, f))
    order = sorted(range(len(rect)), key=lambda j: -rect[j][2][1] * rect[j][3])
    def pack(z):
        x = y = h = 0; at = {}
        for j in order:
            w0, h0 = (np.ceil(rect[j][2] * rect[j][3] * z) + 3).astype(int)
            if x + w0 > n: x = 0; y += h; h = 0
            if w0 > n or y + h0 > n: return None
            at[j] = (x + 1.5, y + 1.5); x += w0; h = max(h, h0)
        return at
    a, b = 5., 3000.
    for _ in range(26): c = (a + b) / 2; a, b = (c, b) if pack(c) else (a, c)
    at = pack(a); uv = np.zeros((len(t), 3, 2))
    for j, (q, xy, _, f) in enumerate(rect): uv[q] = (xy * f * a + np.array(at[j])) / n
    print('  islands', len(isl), 'texels a unit %.0f' % a); return uv
def bake(v, t, nn, uv, n, src):
    pos = np.zeros((n, n, 3)); nor = np.zeros((n, n, 3)); got = np.zeros((n, n), bool)
    for k in range(len(t)):
        a = uv[k] * n - .5; x0, y0 = np.maximum(np.floor(a.min(0)).astype(int), 0); x1, y1 = np.minimum(np.ceil(a.max(0)).astype(int), n - 1); d = (a[1, 0] - a[0, 0]) * (a[2, 1] - a[0, 1]) - (a[2, 0] - a[0, 0]) * (a[1, 1] - a[0, 1])
        if abs(d) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); w1 = ((X - a[0, 0]) * (a[2, 1] - a[0, 1]) - (a[2, 0] - a[0, 0]) * (Y - a[0, 1])) / d; w2 = ((a[1, 0] - a[0, 0]) * (Y - a[0, 1]) - (X - a[0, 0]) * (a[1, 1] - a[0, 1])) / d; w0 = 1 - w1 - w2
        q = (w0 > -.02) & (w1 > -.02) & (w2 > -.02); W3 = np.stack([w0[q], w1[q], w2[q]], 1); pos[Y[q], X[q]] = W3 @ v[t[k]]; nor[Y[q], X[q]] = W3 @ nn[t[k]]; got[Y[q], X[q]] = True
    P = pos[got]; N = nor[got]; N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]; sv, sf, suv, stx = src; TH, TW = stx.shape[:2]; bvh = BVHTree.FromPolygons([tuple(p) for p in sv], [tuple(int(i) for i in f) for f in sf]); col = np.zeros_like(P)
    for i, p in enumerate(P):   # from just outside inward: the outer layer, not what is under it
        h = bvh.ray_cast(Vector(p + N[i] * .03), Vector(-N[i]), .07)
        if h[0] is None: h = bvh.find_nearest(Vector(p))
        a, b, c = sv[sf[h[2]]]; e0, e1, e2 = b - a, c - a, np.array(h[0]) - a; d00, d01, d11, d20, d21 = e0 @ e0, e0 @ e1, e1 @ e1, e2 @ e0, e2 @ e1; de = max(d00 * d11 - d01 * d01, 1e-18)
        u = (d11 * d20 - d01 * d21) / de; w = (d00 * d21 - d01 * d20) / de; q = suv[h[2]]; z = q[0] * (1 - u - w) + q[1] * u + q[2] * w; yi, xi = min(TH - 1, max(0, int(z[1] * TH))), min(TW - 1, max(0, int(z[0] * TW))); col[i] = stx[max(0, yi - 1):yi + 2, max(0, xi - 1):xi + 2].reshape(-1, 3).mean(0)
    im = np.zeros((n, n, 3)); im[got] = col
    for _ in range(5):   # the colour runs over the edges of the islands
        s2 = np.zeros((n, n, 3)); c = np.zeros((n, n))
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)): g = np.roll(got, (dy, dx), (0, 1)); s2 += np.roll(im, (dy, dx), (0, 1)) * g[..., None]; c += g
        q = ~got & (c > 0); im[q] = s2[q] / c[q][:, None]; got = got | q
    im[~got] = col.mean(0); return im

def tone(im, o):   # sat: stronger colours; blue: cloth that came out greyish (hue 200-250, at least so much colour) becomes the royal blue the game recolours
    im = np.clip(im * o.get('gain', 1.), 0, 1); g = im.mean(2, keepdims=True); mx, mn = im.max(2), im.min(2); s = (mx - mn) / np.maximum(mx, 1e-3); im = np.clip(g + (im - g) * o.get('sat', 1.), 0, 1)
    if 'blue' in o: r, gr, b = im[..., 0], im[..., 1], im[..., 2]; k = S(o['blue'], o['blue'] + .12, s) * (b >= mx - 1e-6) * S(.72, .5, (gr - mn) / np.maximum(mx - mn, 1e-3)); v = np.clip(b * 1.5 + .12, 0, .85); im = im * (1 - k[..., None]) + np.stack([v * .14, v * .27, v], 2) * k[..., None]
    return im

# ---------- the skeleton ----------
# o: chest, hip [y, z]; necks: { suffix: [[x, y, z] of n0, n1 .., head, snout] }; tail [[y, z] ..., tip]; wing [[x, y, z] shoulder,
# elbow, wrist, tip]; legs { name: [[x, y, z] hip, knee, claw, radius] }; jaw { suffix: [[y, z] corner, [y, z] front] };
# horns [[suffix, [x, y, z0, z1]] ...]
def skeleton(o):
    B = [dict(n='chest', a='', p=(0, *o['chest']))]; put = lambda n, a, p: B.append(dict(n=n, a=a, p=tuple(p)))
    if 'hip' in o: put('hip', 'chest', (0, *o['hip']))
    a = 'hip' if 'hip' in o else 'chest'
    for i, q in enumerate(o['tail'][:-1]): put('t%d' % i, a, (0, *q)); a = 't%d' % i
    for s, L in o['necks'].items():
        a = 'chest'
        for i, q in enumerate(L[:-2]): put('n%d%s' % (i, s), a, q); a = 'n%d%s' % (i, s)
        put('head' + s, a, L[-2])
        if s in o.get('jaw', {}): c = o['jaw'][s][0]; put('jaw' + s, 'head' + s, (L[-2][0], *c))
    for sg, q in ((1, 'L'), (-1, 'R')):
        a = 'chest'
        for k, p in zip('wxy', o['wing'][:3]): put(k + q, a, (sg * p[0], p[1], p[2])); a = k + q
        for k, L in o.get('legs', {}).items(): put(k + q, 'hip' if k == 'h' and 'hip' in o else 'chest', (sg * L[0][0], *L[0][1:]))
    return B
def seg(V, a, b): a, b = np.array(a, float), np.array(b, float); d = b - a; t = np.clip((V - a) @ d / max(d @ d, 1e-9), 0, 1); return np.linalg.norm(V - a - t[:, None] * d, axis=1), t
def weights(V, F, o, B):
    ix = {b['n']: i for i, b in enumerate(B)}; W = np.zeros((len(V), len(B))); x, y, z = V.T; ax = abs(x)
    # along the body: chest, hip and tail behind it, the necks before it
    hip = o.get('hip', o['tail'][0]); cz = o['chest'][1]; n0 = min(L[0][2] for L in o['necks'].values()); st = o.get('soft', .12)
    chain = ([('hip', (cz + hip[1]) / 2)] if 'hip' in o else []) + [('t%d' % i, q[1]) for i, q in enumerate(o['tail'][:-1])]; rest = np.ones(len(V))
    names = ['chest'] + [n for n, _ in chain]; cut = [zc for _, zc in chain]; prev = np.ones(len(V))
    for i, n in enumerate(names):
        nx = S(cut[i] + st, cut[i] - st, z) if i < len(cut) else np.zeros(len(V)); W[:, ix[n]] = prev * (1 - nx); prev = prev * nx
    L = list(o['necks'].items()); D = np.stack([np.min([seg(V, a, b)[0] for a, b in zip(q[:-1], q[1:])], 0) for _, q in L], 1); own = D.argmin(1)
    for j, (s, q) in enumerate(L):
        for m, sel in [(None, own == j)]:
            P = np.array(q, float); ln = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); best = np.full(len(V), 9.); arc = np.zeros(len(V))
            for i in range(len(P) - 1): d, t = seg(V, P[i], P[i + 1]); u = d < best; best[u] = d[u]; arc[u] = ln[i] + t[u] * (ln[i + 1] - ln[i])
            back = (P[0] - V) @ ((P[1] - P[0]) / np.linalg.norm(P[1] - P[0])); arc = np.where(back > 0, -back, arc)
            inn = S(-st * .9, st * .9, arc) * sel * (ax < o.get('neckw', .5)) * (z > n0 - st); prev = inn.copy(); W *= (1 - inn)[:, None]; nm = ['n%d%s' % (i, s) for i in range(len(q) - 2)] + ['head' + s]
            for i, n in enumerate(nm): nx = S(ln[i + 1] - st * .6, ln[i + 1] + st * .6, arc) if i + 1 < len(nm) else np.zeros(len(V)); W[:, ix[n]] += prev * (1 - nx); prev = prev * nx
    # the wings by how far out a point lies; what hangs under the wing line close to the body is no wing
    w0, w1, w2 = [p[0] for p in o['wing'][:3]]; ws = o.get('wsoft', .1); lo, hi = o.get('wingz', (-9, 9)); wing = S(w0 - ws * .7, w0 + ws, ax) * ((y > o.get('wingy', -9)) | (ax > o.get('wingx', .36))) * (z > lo) * (z < hi); W *= (1 - wing)[:, None]
    for sg, q in ((1, 'L'), (-1, 'R')):
        s = wing * (x * sg > 0); a, b = S(w1 - ws * 1.2, w1 + ws * 1.2, ax), S(w2 - ws * 1.4, w2 + ws * 1.4, ax); W[:, ix['w' + q]] += s * (1 - a); W[:, ix['x' + q]] += s * a * (1 - b); W[:, ix['y' + q]] += s * a * b
        for k, L in o.get('legs', {}).items():
            P = [np.array(p, float) * (sg, 1, 1) for p in L[:-1]]; r = L[-1]; d = np.min([seg(V, a, b)[0] for a, b in zip(P[:-1], P[1:])], 0); g = S(r, r * .72, d) * (x * sg > 0) * (y < o.get('legy', 9)); hp = np.linalg.norm(V - P[0], axis=1); g *= S(0, r * 1.1, hp) * .999; W *= (1 - g)[:, None]; W[:, ix[k + q]] += g
    for s, c in o.get('horns', []):   # what grows out of a head goes with it: |x - head| and y above, z between
        i = ix['head' + s]; g = S(c[0] - .012, c[0] + .012, abs(x - B[i]['p'][0])) * S(c[1] - .015, c[1] + .015, y) * (z > c[2]) * (z < c[3]); W *= (1 - g)[:, None]; W[:, i] += g
    E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); dg = np.bincount(E.ravel(), minlength=len(V))[:, None]
    for _ in range(o.get('smooth', 7)): Y = np.zeros_like(W); np.add.at(Y, E[:, 0], W[E[:, 1]]); np.add.at(Y, E[:, 1], W[E[:, 0]]); W = .5 * W + .5 * Y / np.maximum(dg, 1)
    for s, (c, f) in o.get('jaw', {}).items():   # under the line from the corner of the mouth to its front
        i, h = ix['jaw' + s], ix['head' + s]; hx = B[h]['p'][0]; ln = c[0] + (z - c[1]) * (f[0] - c[0]) / (f[1] - c[1]); g = S(ln + .012, ln - .012, y) * S(c[1] - .03, c[1] + .06, z) * (abs(x - hx) < o.get('jaww', .3)); W[:, i] = W[:, h] * g; W[:, h] *= 1 - g
    k = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, k, 1); w /= w.sum(1, keepdims=True); b = np.floor(w * 255 + 1e-6); b[:, 0] += 255 - b.sum(1); return k.astype(np.uint8), b.astype(np.uint8), W

for id in IDS:
    o = CFG.get(id, {}); V, F, UV, TX = load(os.path.join(SRC, id + '.glb')); V = stand(V, o); print(id, 'points', len(V), 'box', V.min(0).round(2), V.max(0).round(2)); scale = 3.3 * o.get('size', 1)
    if MODE == 'look':   # from above (nose up), from the left side, from the front
        look = json.loads(os.environ.get('VIEWS', '0'))   # (VIEWS='[[x,y,z],...]': other directions, Blender axes, without the grid)
        shots(os.path.join(OUT, id + '-bak.png'), [(V, UV, F)], look or ((0, -.0001, 1), (1, 0, 0), (0, -1, 0)), image(TX), scale, not look, 900); continue
    for a, y, x, k in o.get('copies', []):   # more heads: the neck before z = cut once more, turned a degrees to the side and y up or down, x aside, k times as big; the closed skin joins them
        z0, wd = o['cut']; q = (V[F].min(1)[:, 2] > z0) & (abs(V[F][:, :, 0]).max(1) < wd); f = F[q]; ids, inv = np.unique(f, return_inverse=True); c = np.array([0, o['necks'][''][0][1] if '' in o['necks'] else o['chest'][0], z0]); v = turn(turn((V[ids] - c) * k, 0, -y), 1, a) + c + (x, 0, 0); F = np.concatenate([F, inv.reshape(-1, 3) + len(V)]); V = np.concatenate([V, v]); UV = np.concatenate([UV, UV[q]])
    src = (V, F, UV, TX); D, T = skin(V, F, o.get('vox', .011)); N = normals(D, T); hd = [np.array(q[-2:], float).mean(0) for q in o['necks'].values()]
    near = lambda p: np.max([S(.42, .26, np.linalg.norm(p - h, axis=1)) for h in hd], 0); B = skeleton(o); kD = weights(D, T, o, B)[2]
    v, t = thin(D, T, o.get('tris', 11000), near); from mathutils import kdtree; kd = kdtree.KDTree(len(D)); [kd.insert(p, i) for i, p in enumerate(D)]; kd.balance(); f5 = np.array([[i for _, i, _ in kd.find_n(p, 5)] for p in v]); nn = N[f5].mean(1); nn /= np.maximum(np.linalg.norm(nn, axis=1), 1e-9)[:, None]
    W = kD[f5[:, :3]].mean(1); k = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, k, 1); w /= w.sum(1, keepdims=True); wb = np.floor(w * 255 + 1e-6); wb[:, 0] += 255 - wb.sum(1)
    n = o.get('tex', 1024); uv = flat(v, t, n, near); im = tone(bake(v, t, nn, uv, n, src), o); cu = uv.reshape(-1, 2); key = np.concatenate([t.reshape(-1, 1), np.round(cu * 65535).astype(int)], 1); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); i0 = u[:, 0]; t2 = inv.reshape(-1, 3)
    y0 = o.get('lift', .55) - o['chest'][0]; ab = {b['n']: np.array(b['p'], float) for b in B}; bones = [dict(n=b['n'], a=b['a'], p=[round(float(q), 4) for q in (ab[b['n']] - ab[b['a']] if b['a'] else ab[b['n']] + (0, y0, 0))]) for b in B]; Vv = v[i0] + (0, y0, 0); assert len(Vv) < 65536 and abs(Vv).max() < 2.04, abs(Vv).max()
    blob = np.round(Vv * 16000).astype('<i2').tobytes() + np.round(nn[i0] * 127).astype('i1').tobytes(); blob += b'\0' * (len(blob) % 2); blob += np.round(np.clip(cu[first], 0, 1) * 65535).astype('<u2').tobytes() + t2.astype('<u2').tobytes() + k[i0].astype('u1').tobytes() + wb[i0].astype('u1').tobytes()
    h = json.dumps(dict(h=o.get('h', 1.17), kind=o.get('kind', 'dragon'), fly=1, s=16000, bones=bones, parts=[dict(n='body', p=[0, 0, 0], v=len(Vv), t=len(t2))]), separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4); open(os.path.join(OUT, id + '.bin'), 'wb').write(struct.pack('<I', len(h)) + h + blob)
    i = image(im); i.filepath_raw = os.path.join(OUT, id + '.webp'); i.file_format = 'WEBP'; i.save(quality=88); print('FLYER', id, 'tris', len(t2), 'verts', len(Vv), 'bones', len(B), 'bytes', len(blob), 'picture', os.path.getsize(os.path.join(OUT, id + '.webp')))
    hue = (np.arange(len(B)) * .381) % 1; cl = np.stack([.5 + .5 * np.cos(6.283 * (hue + q)) for q in (0, .33, .67)], 1); wc = W @ cl / W.sum(1, keepdims=True)   # the picture, then the bones each in a colour
    shots(os.path.join(OUT, id + '.png'), [(v, uv, t)], ((.6, -1, .7), (0, -.0001, 1), (1, -.2, .1)), image(im), scale); pal = np.zeros((256, 256, 3)); fc = wc[t].mean(1); q = np.arange(len(t)); m = int(math.ceil(math.sqrt(len(t)))); pal = np.zeros((m, m, 3)); pal[q // m, q % m] = fc; pu = np.repeat(np.stack([(q % m + .5) / m, (q // m + .5) / m], 1)[:, None], 3, 1); shots(os.path.join(OUT, id + '-kemik.png'), [(v, pu, t)], ((0, -.0001, 1), (1, 0, .0), (0, 0, -1)), image(pal), scale)
