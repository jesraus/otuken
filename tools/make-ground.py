# Otuken - the ground, modelled: every kind is a real scene (grown grass, laid stones, split rock) seen from straight
# above under the game's own sun, repeating at its edges. Out: one grey picture per kind (light and shade only, the game
# colours it by climate). blender -b --python make-ground.py -- <out folder> <kind...>
import bpy, sys, math, numpy as np
argv = sys.argv[sys.argv.index('--') + 1:]; OUT = argv[0]; KINDS = argv[1:]
T, RES, PAD = 16.0, 1024, 2.0     # tile side in game tiles, pixels, extra rim so shade runs over the edge
SUN = (.455, -.40, .795)          # renderer.js _updateCamera (x, -z, y)
def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    w = bpy.data.worlds.new('w'); w.use_nodes = True; sc.world = w
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = .30
    l = bpy.data.lights.new('s', 'SUN'); l.energy = 1.55; l.angle = .03; o = bpy.data.objects.new('s', l); sc.collection.objects.link(o)
    from mathutils import Vector
    o.rotation_euler = Vector(SUN).to_track_quat('Z', 'Y').to_euler()
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = T; o = bpy.data.objects.new('c', c); o.location = (T / 2, -T / 2, 30); sc.collection.objects.link(o); sc.camera = o
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 40; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3
    sc.render.resolution_x = sc.render.resolution_y = RES; sc.view_settings.view_transform = 'Standard'
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'BW'; sc.render.image_settings.color_depth = '16'
    return sc
def mat(name):     # albedo = the vertex value 'v'
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links
    b = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); a = N.new('ShaderNodeAttribute'); a.attribute_name = 'v'
    L.new(a.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 1
    return m
def mesh(V, F, val, name='m', smooth=False):
    V = np.asarray(V, np.float32); F = np.asarray(F, np.int32); k = F.shape[1]
    me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, k, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(len(F), k, np.int32))
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    at = me.color_attributes.new('v', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(V), 4), np.float32); c[:, :3] = np.asarray(val, np.float32)[:, None]; at.data.foreach_set('color', c.ravel())
    me.update(calc_edges=True); me.materials.append(mat(name)); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
R = np.random.default_rng(7)
def fnoise(n, lo, hi, p=1.0, seed=1):   # periodic noise with waves of lo..hi per tile, -1..1
    r = np.random.default_rng(seed); f = np.fft.fft2(r.standard_normal((n, n))); q = np.fft.fftfreq(n) * n; k = np.hypot(*np.meshgrid(q, q)); w = np.where((k >= lo) & (k <= hi), 1 / np.maximum(k, 1) ** p, 0)
    a = np.fft.ifft2(f * w).real; return a / np.abs(a).max()
def voro(n, cnt, seed=1, jit=1.0, wx=0, wy=0):     # periodic cells: nearest id, distance to the border
    r = np.random.default_rng(seed); g = int(math.sqrt(cnt)); P = (np.stack(np.meshgrid(np.arange(g), np.arange(g)), -1).reshape(-1, 2) + .5 + (r.random((g * g, 2)) - .5) * jit) / g
    y, x = np.mgrid[0:n, 0:n] / n; x = (x + wx) % 1; y = (y + wy) % 1; d1 = np.full((n, n), 9.); d2 = d1.copy(); ids = np.zeros((n, n), int)
    for i, (px, py) in enumerate(P):
        dx = np.abs(x - px); dx = np.minimum(dx, 1 - dx); dy = np.abs(y - py); dy = np.minimum(dy, 1 - dy); d = np.hypot(dx, dy); c = d < d1
        d2 = np.where(c, d1, np.minimum(d2, d)); ids = np.where(c, i, ids); d1 = np.minimum(d1, d)
    return ids, (d2 - d1) * g, P, x, y
def ground(H, val, n):                 # a height field over the tile and its rim
    pad = int(PAD / T * n); i = np.arange(-pad, n + pad + 1); X, Y = np.meshgrid(i, i); h = H[Y % n, X % n]; v = val[Y % n, X % n]; s = T / n; m = len(i)
    V = np.stack([X * s, -Y * s, h], -1).reshape(-1, 3); a = (np.arange(m - 1)[:, None] * m + np.arange(m - 1)).ravel()
    return mesh(V, np.stack([a, a + m, a + m + 1, a + 1], 1), v.ravel(), 'g', True)
def wrap(P):                           # the points near an edge also stand beyond the other one
    out = [P]
    for ox in (-T, 0, T):
        for oy in (-T, 0, T):
            if ox or oy:
                q = P.copy(); q[:, 0] += ox; q[:, 1] += oy; out.append(q[(q[:, 0] > -PAD) & (q[:, 0] < T + PAD) & (q[:, 1] > -PAD) & (q[:, 1] < T + PAD)])
    return np.concatenate(out)
def blades(P, L, W, lean, val, seg=3): # P: x, y, turn, size, value, bend
    n = len(P); V = np.zeros((n, (seg + 1) * 2, 3), np.float32); c = np.zeros((n, (seg + 1) * 2), np.float32); ca, sa = np.cos(P[:, 2]), np.sin(P[:, 2])
    for s in range(seg + 1):
        t = s / seg; out = lean * P[:, 5] * P[:, 3] * t ** 1.5 * L; up = P[:, 3] * L * (t - .38 * t * t * P[:, 5]); w = W * P[:, 3] * (1 - t ** 1.8 * .94)
        for k, sg in enumerate((-1, 1)):
            V[:, s * 2 + k, 0] = P[:, 0] + ca * out - sa * w * sg; V[:, s * 2 + k, 1] = -P[:, 1] + sa * out + ca * w * sg; V[:, s * 2 + k, 2] = up + P[:, 6] if P.shape[1] > 6 else up
            c[:, s * 2 + k] = P[:, 4] * (val[0] + (val[1] - val[0]) * t)
    b = np.arange(n)[:, None] * (seg + 1) * 2; F = np.concatenate([np.stack([b[:, 0] + s * 2, b[:, 0] + s * 2 + 1, b[:, 0] + s * 2 + 3, b[:, 0] + s * 2 + 2], 1) for s in range(seg)])
    return mesh(V.reshape(-1, 3), F, c.ravel(), 'b')
def stones(P, flat=.55, rough=.16, val=1.0, name='st'):   # P: x, y, size, turn, value
    import bmesh
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1); B = np.array([v.co[:] for v in bm.verts]); F = np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free()
    n = len(P); k = len(B); V = np.zeros((n, k, 3), np.float32); r = np.random.default_rng(3)
    for a in range(9):                 # nine shapes: a ball cut by random planes
        S = B.copy()
        for _ in range(9):
            d = r.standard_normal(3); d /= np.linalg.norm(d); h = r.uniform(.55, .86); q = S @ d; S -= np.maximum(q - h, 0)[:, None] * d
        S += r.standard_normal(S.shape) * rough * .12; S[:, 1] *= r.uniform(.6, 1); i = np.arange(a, n, 9); ca, sa = np.cos(P[i, 3])[:, None], np.sin(P[i, 3])[:, None]
        V[i, :, 0] = P[i, 0][:, None] + (S[:, 0] * ca - S[:, 1] * sa) * P[i, 2][:, None]; V[i, :, 1] = -P[i, 1][:, None] + (S[:, 0] * sa + S[:, 1] * ca) * P[i, 2][:, None]; V[i, :, 2] = (S[:, 2] * flat + flat * .3) * P[i, 2][:, None]
    c = np.repeat(P[:, 4] * val, k); return mesh(V.reshape(-1, 3), (np.arange(n)[:, None, None] * k + F).reshape(-1, 3), c, name)
def at(A, x, y): n = A.shape[0]; return A[(y / T * n).astype(int) % n, (x / T * n).astype(int) % n]
def pts(n): return R.random(n) * T, R.random(n) * T

def grass():
    n = 512; H = fnoise(n, 2, 14, 1.4, 5) * .10; ground(H, np.full((n, n), .16), n); clump = fnoise(n, 5, 22, .8, 9); tone = fnoise(n, 3, 9, .7, 11)
    x, y = pts(26000); keep = at(clump, x, y) > R.uniform(-.75, .25, len(x)); x, y = x[keep], y[keep]; B = []
    for i in range(7):                 # tufts of seven blades each
        a = R.random(len(x)) * math.tau; s = (.62 + at(clump, x, y) * .35 + R.random(len(x)) * .3); B.append(np.stack([x + np.cos(a) * .05, y - np.sin(a) * .05, a, s, .62 + at(tone, x, y) * .2 + R.random(len(x)) * .28, .5 + R.random(len(x)) * .7, at(H, x, y)], 1))
    blades(wrap(np.concatenate(B)), .62, .030, .85, (.34, 1.0))
    x, y = pts(1500); keep = at(tone, x, y) > .12; x, y = x[keep], y[keep]; m = len(x); q = np.stack([x, y, R.random(m) * 6.3, .16 + R.random(m) * .14, .6 + R.random(m) * .3, np.ones(m), np.full(m, .22)], 1)   # clover in places
    blades(wrap(np.concatenate([q + np.array([0, 0, k * 2.09, 0, 0, 0, 0]) for k in range(3)])), .7, .30, 1.0, (.7, 1.0))
def earth():
    n = 1024; wx, wy = fnoise(n, 2, 20, 1.2, 51) * .03, fnoise(n, 2, 20, 1.2, 52) * .03; ids, b, P, X, Y = voro(n, 420, 3, .95, wx, wy); area = np.clip(fnoise(n, 2, 6, .8, 21) * 2.4 - .2, 0, 1); cr = np.exp(-b * 7) * area
    H = fnoise(n, 2, 12, 1.5, 6) * .30 + fnoise(n, 10, 60, 1.2, 8) * .16 + fnoise(n, 60, 220, .8, 18) * .035 - cr * .10; v = .52 + fnoise(n, 3, 60, .8, 12) * .16 + fnoise(n, 60, 300, .2, 13) * .14; ground(H, v - cr * .16, n)
    x, y = pts(5200); keep = at(fnoise(n, 2, 9, .7, 22), x, y) > R.uniform(-.7, .3, len(x)); x, y = x[keep], y[keep]; m = len(x); stones(wrap(np.stack([x, y, .022 + R.random(m) ** 5 * .17, R.random(m) * 6.3, .5 + R.random(m) * .45], 1)))
    x, y = pts(900); m = len(x); q = np.stack([x, y, R.random(m) * 6.3, .4 + R.random(m) * .5, .5 + R.random(m) * .4, np.full(m, .9), np.full(m, .12)], 1); blades(wrap(q), .6, .024, 1.2, (.8, 1.0))   # dry stalks
def rock():
    n = 1024; wx, wy = fnoise(n, 1, 14, 1.3, 53) * .05, fnoise(n, 1, 14, 1.3, 54) * .05; a, b, P, X, Y = voro(n, 20, 5, 1.0, wx, wy); c, d, P2, _, _ = voro(n, 130, 8, 1.0, wx * 1.3, wy * 1.3); r = np.random.default_rng(4); w = fnoise(n, 3, 24, 1.0, 14)
    def tilt(ids, P, k, s):
        g = r.uniform(-1, 1, (len(P), 2)) * s; o = r.random(len(P)); dx = X - P[ids, 0]; dx -= np.round(dx); dy = Y - P[ids, 1]; dy -= np.round(dy); return (dx * g[ids, 0] + dy * g[ids, 1]) * T + o[ids] * k
    H = tilt(a, P, .9, .42) + tilt(c, P2, .26, .34) - np.exp(-b * 14) * .30 - np.exp(-d * 16) * .10 + w * .45; H += (np.floor(H / .22) * .22 - H) * .6 + fnoise(n, 20, 200, 1.0, 17) * .09
    ground(H, .62 + fnoise(n, 4, 40, .8, 15) * .14 + (r.random(len(P2))[c] - .5) * .16, n)
    x, y = pts(700); s = .03 + R.random(700) ** 3 * .16; o = stones(wrap(np.stack([x, y, s, R.random(700) * 6.3, .6 + R.random(700) * .3], 1))); o.location.z = .35
def litter():
    n = 512; H = fnoise(n, 2, 16, 1.3, 25) * .16; ground(H, .2 + (fnoise(n, 4, 40, .8, 26) + 1) * .07, n)
    x, y = pts(19000); m = len(x); q = np.stack([x, y, R.random(m) * 6.3, .22 + R.random(m) * .3, .35 + R.random(m) ** 1.5 * .65, R.random(m) * .8, .03 + R.random(m) * .07], 1); blades(wrap(q), .62, .16, 1.0, (.8, 1.0))   # fallen leaves
    x, y = pts(620); m = len(x); q = np.stack([x, y, R.random(m) * 6.3, .4 + R.random(m) * 1.1, .3 + R.random(m) * .3, np.full(m, .95), np.full(m, .10)], 1); blades(wrap(q), .8, .028, 1.35, (.9, 1.0))   # twigs
    x, y = pts(260); stones(wrap(np.stack([x, y, .05 + R.random(260) ** 3 * .16, R.random(260) * 6.3, .5 + R.random(260) * .3], 1)))
def snow():
    n = 1024; H = fnoise(n, 1, 7, 1.7, 31) * .9 + fnoise(n, 8, 40, 1.5, 32) * .22; y = np.mgrid[0:n, 0:n][0] / n; w = fnoise(n, 2, 8, 1.2, 33)
    H += np.abs(np.sin((y * 14 + w * 1.6) * math.pi)) ** .7 * .09 * np.clip(fnoise(n, 2, 6, .8, 34) * 2 + .4, 0, 1); ground(H, np.full((n, n), .82) + fnoise(n, 90, 400, 0, 35) * .10, n)
    x, y = pts(150); stones(wrap(np.stack([x, y, .03 + R.random(150) ** 3 * .1, R.random(150) * 6.3, .4 + R.random(150) * .2], 1)))
def sand():
    n = 1024; y, x = np.mgrid[0:n, 0:n] / n; w = fnoise(n, 1, 7, 1.4, 41); q = (y * 26 + x * 6 + w * 3.2) % 1; H = np.where(q < .72, q / .72, (1 - q) / .28) * .075 * np.clip(fnoise(n, 1, 5, .8, 42) * 1.6 + .65, .1, 1) + fnoise(n, 1, 8, 1.6, 43) * .3
    ground(H, .6 + fnoise(n, 100, 420, 0, 44) * .13, n); x, y = pts(420); stones(wrap(np.stack([x, y, .02 + R.random(420) ** 4 * .13, R.random(420) * 6.3, .5 + R.random(420) * .35], 1)))
for k in KINDS:
    sc = scene(); globals()[k](); sc.render.filepath = OUT + '\\' + k + '.png'; bpy.ops.render.render(write_still=True); print('HAZIR', k, flush=True)
