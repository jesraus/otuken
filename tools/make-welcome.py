# Ötüken - the figures of the welcome screen (tools/karsilama-film): a detailed generated model becomes a light skin that
# keeps its look, because colour, shade and the fine relief are baked from the detailed one, and gets bones to move by.
#   blender -b --python tools/make-welcome.py -- look|build <dir with <id>.glb> <out dir> <id> ...
# look: four views on a grid (left, right, front, back), to read off where the bones sit. tools/make-welcome.json per id:
#   size, fit 'x'|'y'|'z' (that side's length), turn [[axis, degrees] ...], tris, tex, gain, sat, ao,
#   bones [[name, parent, [x, y, z] pivot, [[a, b, radius] ...]] ...]   a, b: the line the bone holds; 'cut' {name: [[axis, sign, value, soft] ...]}
# Axes: x left, y up, z forward; the figure's middle is x = z = 0 and its lowest point y = 0. Format: src/render/unit-models.js parse().
import bpy, sys, os, json, struct, math
import numpy as np
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)); MODE, SRC, OUT, *IDS = sys.argv[sys.argv.index('--') + 1:]
CFG = json.load(open(os.path.join(HERE, 'make-welcome.json'), encoding='utf8'))
S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def points(me): a = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', a); return a.reshape(-1, 3).astype(float)
def reshape(V, o):   # 'narrow' [[box, axis, about, factor]], 'raise' [[box, y from, y to, by]]: a pole made longer between two heights; box: [[x0, y0, z0], [x1, y1, z1]]
    inn = lambda q: np.all((V >= np.array(q[0])) & (V <= np.array(q[1])), 1)
    for q, ax, c, k in o.get('narrow', []): m = inn(q); V[m, ax] = c + (V[m, ax] - c) * k
    for q, a, b, d in o.get('raise', []): m = inn(q); V[m, 1] += d * np.clip((V[m, 1] - a) / (b - a), 0, 1)
    return V
def load(path, o):   # the detailed model, turned and sized as wanted, still in Blender's axes (x, -z, y)
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=path); L = [q for q in bpy.data.objects if q.type == 'MESH']
    for q in bpy.data.objects: q.select_set(q in L)
    bpy.context.view_layer.objects.active = L[0]
    if len(L) > 1: bpy.ops.object.join()
    h = bpy.context.view_layer.objects.active; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); V = points(h.data); V = np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1)
    for ax, deg in o.get('turn', []): a = math.radians(deg); c, s = math.cos(a), math.sin(a); i, j = [(1, 2), (2, 0), (0, 1)][ax]; W = V.copy(); W[:, i] = V[:, i] * c - V[:, j] * s; W[:, j] = V[:, i] * s + V[:, j] * c; V = W
    lo, hi = V.min(0), V.max(0); k = o.get('size', 2.) / (hi - lo)['xyz'.index(o.get('fit', 'y'))]; V = (V - (lo + hi) / 2) * k; V[:, 1] -= V[:, 1].min(); V = reshape(V, o); h.data.vertices.foreach_set('co', np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1).astype(np.float32).ravel()); h.data.update(); return h, V
def picture_of(h): return next(nd.image for m in h.data.materials if m and m.node_tree for nd in m.node_tree.nodes if nd.type == 'TEX_IMAGE' and any(l.to_socket.name == 'Base Color' for s in nd.outputs for l in s.links))
def pixels(i): W, H = i.size; a = np.empty(W * H * 4, np.float32); i.pixels.foreach_get(a); return a.reshape(H, W, 4)[..., :3].astype(float)
def image(im, name='s'): i = bpy.data.images.new(name, im.shape[1], im.shape[0]); i.pixels.foreach_set(np.concatenate([np.clip(im, 0, 1), np.ones(im.shape[:2] + (1,))], 2).astype(np.float32).ravel()); return i

def shots(path, h, views, res, scale, mid, grid):
    sc = bpy.context.scene; cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = scale; sc.collection.objects.link(cam); sc.camera = cam
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'TEXTURE'; sc.view_settings.view_transform = 'Standard'; sc.view_settings.exposure = .9 if grid else 0; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = res; ims = []
    for d in views:
        d = Vector(d).normalized(); cam.location = Vector((0, 0, mid)) + d * 9; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = path + '.t.png'; bpy.ops.render.render(write_still=True)
        i = bpy.data.images.load(path + '.t.png'); a = np.empty(res * res * 4, np.float32); i.pixels.foreach_get(a); a = a.reshape(res, res, 4); bpy.data.images.remove(i); a[..., :3] = a[..., :3] * a[..., 3:] + .42 * (1 - a[..., 3:]); a[..., 3] = 1
        if grid:   # a line every .1, the heavy ones every .5; red: the middle and y = 1
            for k in np.arange(-2, 2.01, .1):
                p = int(res / 2 + k / scale * res)
                if 0 <= p < res: m = .5 if abs(k * 2 - round(k * 2)) < .01 else .16; col = np.array([1, .25, .1] if abs(k) < .01 else [1, 1, 1]); a[:, p, :3] = a[:, p, :3] * (1 - m) + col * m; a[p, :, :3] = a[p, :, :3] * (1 - m) + col * m
        ims.append(a)
    a = np.concatenate(ims, 1); i = bpy.data.images.new('p', a.shape[1], res); i.pixels.foreach_set(a.ravel()); i.filepath_raw = path; i.file_format = 'PNG'; i.save(); os.remove(path + '.t.png'); bpy.data.objects.remove(cam)

def low_of(h, o):   # fewer triangles, laid flat for its pictures
    bpy.ops.object.select_all(action='DESELECT'); l = h.copy(); l.data = h.data.copy(); bpy.context.scene.collection.objects.link(l); l.select_set(True); bpy.context.view_layer.objects.active = l
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=2e-5); bpy.ops.mesh.delete_loose(); bpy.ops.object.mode_set(mode='OBJECT')
    m = l.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = o.get('voxel', .0065); bpy.ops.object.modifier_apply(modifier='r')   # one clean closed skin: the generated one has inner walls that will not simplify
    fine = o.get('fine', [])   # [[x, y, z, radius] ...]: where more of them stay (faces, hands)
    m = l.modifiers.new('d', 'DECIMATE'); m.ratio = o.get('tris', 24000) / max(1, sum(len(p.vertices) - 2 for p in l.data.polygons))
    if fine:
        V = points(l.data); V = np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1); w = 1 - .85 * np.max([S(r, r * .55, np.linalg.norm(V - np.array(p), axis=1)) for *p, r in fine], 0); g = l.vertex_groups.new(name='k')
        for lv in np.unique(np.round(w, 1)): g.add([int(i) for i in np.where(np.round(w, 1) == lv)[0]], float(lv), 'REPLACE')
        m.vertex_group = 'k'; m.vertex_group_factor = 1.5
    bpy.ops.object.modifier_apply(modifier='d')
    for _ in range(4):   # (loose shells and weights leave more than asked: again, until it is light enough)
        n = sum(len(p.vertices) - 2 for p in l.data.polygons)
        if n < o.get('tris', 24000) * 1.04: break
        m = l.modifiers.new('d', 'DECIMATE'); m.ratio = o.get('tris', 24000) / n * .97; bpy.ops.object.modifier_apply(modifier='d')
    while l.data.uv_layers: l.data.uv_layers.remove(l.data.uv_layers[0])
    l.data.uv_layers.new(name='u'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=.002, area_weight=.8); bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.shade_smooth(); return l
def bake(h, l, o):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = False; P = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA'):
        try:
            P.compute_device_type = kind; P.get_devices()
            for d in P.devices: d.use = d.type == kind
            if any(d.use for d in P.devices): sc.cycles.device = 'GPU'; break
        except Exception as e: print('  no', kind, e)
    src = picture_of(h); mt = bpy.data.materials.new('h'); mt.use_nodes = True; N = mt.node_tree; N.nodes.clear(); t = N.nodes.new('ShaderNodeTexImage'); t.image = src; e = N.nodes.new('ShaderNodeEmission'); u = N.nodes.new('ShaderNodeOutputMaterial'); N.links.new(t.outputs[0], e.inputs[0]); N.links.new(e.outputs[0], u.inputs[0]); h.data.materials.clear(); h.data.materials.append(mt)
    n = o.get('tex', 2048); ml = bpy.data.materials.new('l'); ml.use_nodes = True; T = ml.node_tree.nodes.new('ShaderNodeTexImage'); ml.node_tree.nodes.active = T; l.data.materials.clear(); l.data.materials.append(ml); R = {}
    if not sc.world: sc.world = bpy.data.worlds.new('w')
    bpy.ops.object.select_all(action='DESELECT'); h.select_set(True); l.select_set(True); bpy.context.view_layer.objects.active = l; r = o.get('size', 2.) * o.get('ray', .012)
    for k in ('EMIT', 'NORMAL', 'AO') + (('POSITION',) if o.get('paint') else ()):
        i = bpy.data.images.new(k, n, n, float_buffer=k == 'POSITION'); i.colorspace_settings.name = 'sRGB' if k == 'EMIT' else 'Non-Color'; T.image = i; sc.cycles.samples = 48 if k == 'AO' else 4
        bpy.ops.object.bake(type=k, use_selected_to_active=True, cage_extrusion=r, max_ray_distance=r * 2.2, margin=10, normal_space='TANGENT'); R[k] = pixels(i)
    return R
def weights(V, F, o):   # four bones a point: near a bone's line it goes with that bone
    B = o['bones']; W = np.zeros((len(V), len(B)))
    for i, (n, a, p, L) in enumerate(B):
        for q, w, r in L: q, w = np.array(q, float), np.array(w, float); d = w - q; t = np.clip((V - q) @ d / max(d @ d, 1e-9), 0, 1); W[:, i] = np.maximum(W[:, i], np.exp(-2.4 * (np.linalg.norm(V - q - t[:, None] * d, axis=1) / r) ** 2))
        for ax, sg, v, soft in o.get('cut', {}).get(n, []): W[:, i] *= S(-soft, soft, (V[:, ax] - v) * sg)
    W[:, 0] += 1e-4; W /= W.sum(1, keepdims=True); W = W ** o.get('hard', 2.2); W /= W.sum(1, keepdims=True); key = np.round(V * 1e5).astype(int); _, g = np.unique(key, axis=0, return_inverse=True); g = g.ravel(); E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); E = g[E]; m = g.max() + 1; X = np.zeros((m, len(B))); X[g] = W; dg = np.bincount(E.ravel(), minlength=m)[:, None]
    for _ in range(o.get('smooth', 5)): Y = np.zeros_like(X); np.add.at(Y, E[:, 0], X[E[:, 1]]); np.add.at(Y, E[:, 1], X[E[:, 0]]); X = .5 * X + .5 * Y / np.maximum(dg, 1)
    W = X[g]; k = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, k, 1); w /= w.sum(1, keepdims=True); b = np.floor(w * 255 + 1e-6); b[:, 0] += 255 - b.sum(1); return k, b, W

for id in IDS:
    o = CFG.get(id, {}); h, V = load(os.path.join(SRC, id + '.glb'), o); top = V[:, 1].max(); print(id, 'points', len(V), 'box', V.min(0).round(3), V.max(0).round(3))
    if MODE == 'look': shots(os.path.join(OUT, id + '-iz.png'), h, ((1, 0, 0), (-1, 0, 0), (0, -1, 0), (0, 1, 0)), 1000, 2.5, 1., True); continue
    l = low_of(h, o); R = bake(h, l, o); me = l.data; me.calc_loop_triangles(); C = points(me); t = np.array([q.vertices[:] for q in me.loop_triangles]); li = np.array([q.loops[:] for q in me.loop_triangles]); uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)[li].reshape(-1, 2).astype(float)
    nn = np.array([v.normal[:] for v in me.vertices]); C, nn = [np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1) for q in (C, nn)]
    key = np.concatenate([t.reshape(-1, 1), np.round(uv * 65535).astype(int)], 1); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); i0 = u[:, 0]; t2 = inv.reshape(-1, 3); Vv = C[i0]; print('  corners', len(C), '->', len(Vv), 'tris', len(t)); assert len(Vv) < 65536
    if o.get('paint'):   # [[a, b, radius], [r, g, b], how much of the picture's own light stays]: a part whose colour came out wrong
        X = R['POSITION']; X = np.stack([X[..., 0], X[..., 2], -X[..., 1]], 2); X = X * (top / X[..., 1].max())   # (the bake writes places in its own measure)
        for (a, b, rr), col, own in o['paint']: a, b = np.array(a, float), np.array(b, float); d = b - a; q = np.clip(((X - a) @ d) / max(d @ d, 1e-9), 0, 1); m = S(rr, rr * .8, np.linalg.norm(X - a - q[..., None] * d, axis=2))[..., None]; lu = R['EMIT'].mean(2, keepdims=True); R['EMIT'] = R['EMIT'] * (1 - m) + m * np.array(col) * (1 - own + own * lu / .45)
    ao = R['AO'].mean(2, keepdims=True); k = o.get('ao', .6); c = R['EMIT'] * o.get('gain', 1.); g = c.mean(2, keepdims=True); c = np.clip(g + (c - g) * o.get('sat', 1.), 0, 1);
    if o.get('green'): gr = np.clip((c[..., 1:2] - np.maximum(c[..., :1], c[..., 2:] * .92)) * 7, 0, 1); q = c.mean(2, keepdims=True) * np.array([.98, 1.04, 1.]) * o['green']; c = c * (1 - gr) + q * gr   # a bright green rock becomes grey, mossy stone
    c = c * (1 - k + k * np.clip(ao * 1.15, 0, 1)); s = int(32000 / abs(Vv).max()); head = dict(h=float(top), kind='welcome', s=s, parts=[dict(n='body', p=[0, 0, 0], v=len(Vv), t=len(t2))])
    blob = np.round(Vv * s).astype('<i2').tobytes() + np.round(nn[i0] * 127).astype('i1').tobytes(); blob += b'\0' * (len(blob) % 2); blob += np.round(np.clip(uv[first], 0, 1) * 65535).astype('<u2').tobytes() + t2.astype('<u2').tobytes()
    if 'bones' in o:
        kb, wb, W = weights(Vv, t2, o); blob += kb.astype('u1').tobytes() + wb.astype('u1').tobytes(); ab = {b[0]: np.array(b[2], float) for b in o['bones']}; head['bones'] = [dict(n=n, a=a, p=[round(float(q), 4) for q in (ab[n] - ab[a] if a else ab[n])]) for n, a, _, _ in o['bones']]
    hd = json.dumps(head, separators=(',', ':')).encode(); hd += b' ' * (-(len(hd) + 4) % 4); open(os.path.join(OUT, id + '.bin'), 'wb').write(struct.pack('<I', len(hd)) + hd + blob)
    for a, q, f in ((c, '.webp', 86), (R['NORMAL'], '-n.webp', 82)): i = image(a, id + q); i.filepath_raw = os.path.join(OUT, id + q); i.file_format = 'WEBP'; i.save(quality=f)
    print('FIGURE', id, 'tris', len(t2), 'verts', len(Vv), 'bytes', len(blob), 'pictures', [os.path.getsize(os.path.join(OUT, id + q)) for q in ('.webp', '-n.webp')])
    if os.environ.get('BAK'):   # the light model with its baked picture; with bones: each in a colour
        bpy.data.objects.remove(h); T = l.data.materials[0].node_tree.nodes.active; T.image = image(c, 'b'); shots(os.path.join(os.environ['BAK'], id + '.png'), l, ((.8, -1, .35), (1, 0, 0), (-1, .6, .3)), 900, 2.9, 1.15, False)
        if 'bones' in o:
            hue = (np.arange(len(o['bones'])) * .381) % 1; cl = np.stack([.5 + .5 * np.cos(6.283 * (hue + q)) for q in (0, .33, .67)], 1); W1 = np.zeros((len(C), len(hue))); W1[i0] = W; wc = W1 @ cl; at = l.data.color_attributes.new('b', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.concatenate([wc, np.ones((len(wc), 1))], 1).astype(np.float32).ravel()); l.data.color_attributes.active_color = at
            bpy.context.scene.display.shading.color_type = 'VERTEX'; sc = bpy.context.scene; _ = sc; f = shots; src_ = None
            import types; code = f.__code__; g2 = dict(f.__globals__); sc.display.shading.color_type = 'VERTEX'; shots2 = types.FunctionType(code.replace(co_consts=tuple('VERTEX' if q == 'TEXTURE' else q for q in code.co_consts)), g2); shots2(os.path.join(os.environ['BAK'], id + '-kemik.png'), l, ((1, 0, 0), (-1, 0, 0), (0, -1, 0)), 900, 2.9, 1.15, False)
