# Ötüken - turns a generated figure (GLB, front +z, A-pose) into the game's light unit model: six rigid parts for the
# human rig of src/render/entities.js (legL legR torso head armL armR), about 1700 triangles and a small picture of its own.
#   blender -b --python tools/make-units.py -- <src dir with <id>.glb> <concept dir with <id>.png> <out dir> [id ...]
# Writes <out>/<id>.bin (see write()), <out>/<id>.webp (its picture) and, for checking, <out>/<id>.png. Needs Blender 5 (numpy is in it).
import bpy, sys, os, json, struct, math
import numpy as np
from mathutils import Vector, kdtree
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from skin import skin
argv = sys.argv[sys.argv.index('--') + 1:]
SRC, PIC, OUT = argv[:3]; IDS = argv[3:]
# measured on the figure, its height = 1: neck (head above it), hem (legs below it), sh (shoulder x, y), arm (the line
# x = a + b * (sh_y - y) that parts the arm from the body), low (arms end above it), turn (degrees the arm is lowered)
BASE = dict(neck=.53, hem=.165, sh=(.17, .50), arm=(.138, .3), low=.2, turn=24, H=1.22, tris=(500, 620, 200, 130), tex=256, vox=.0075, face=(.13, .56, .76))
# mode: man (default), snake (no legs: what is under the hem stands still, `base`), beast (snake without arms),
# quad (the picture shows it from the side, facing right: hbody, hhead and four legs hl0..3 of the horse's rig)
MODE = dict(snake=dict(hem=.3, tris=(900, 480, 160, 0)), beast=dict(hem=.3, neck=.68, tris=(1100, 700, 0, 0), headw=9), quad=dict(H=1.12, tris=(700, 420, 0, 110), hip=.42, head=(.62, .2)))
# FINE=1.9: that many times the triangles, a picture twice as wide and thinner folds kept (owner 2026-12-25: "mevcut askerlerin modellenmesini detaylandır")
FINE = float(os.environ.get('FINE', 1))
if FINE > 1:
    BASE.update(tex=512, vox=BASE['vox'] * .72)
    for m in [BASE, *MODE.values()]: m['tris'] = tuple(int(n * FINE) for n in m['tris']) if 'tris' in m else tuple(int(n * FINE) for n in BASE['tris'])
UNITS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make-units.json'), encoding='utf8'))

def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path); bpy.context.view_layer.update()
    V, F, C, UV, TX = [], [], [], [], None; base = 0
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        me = o.data; me.calc_loop_triangles(); n = len(me.vertices)
        co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        M = np.array(o.matrix_world); co = co @ M[:3, :3].T + M[:3, 3]
        tv = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv)
        img = next((nd.image for m in me.materials if m and m.node_tree for nd in m.node_tree.nodes if nd.type == 'TEX_IMAGE' and any(l.to_socket.name == 'Base Color' for s in nd.outputs for l in s.links)), None)
        col = np.full((n, 3), .7, np.float32)
        if img and me.uv_layers:
            W, H = img.size; px = np.empty(W * H * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(H, W, 4)
            uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
            lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv)
            s = px[np.clip((uv[:, 1] * H).astype(int), 0, H - 1), np.clip((uv[:, 0] * W).astype(int), 0, W - 1), :3]
            acc = np.zeros((n, 3)); cnt = np.zeros(n); np.add.at(acc, lv, s); np.add.at(cnt, lv, 1); col = (acc / np.maximum(cnt, 1)[:, None]).astype(np.float32)
        if img and me.uv_layers:
            li = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', li); UV.append(uv[li].reshape(-1, 3, 2)); TX = px[..., :3]
        else: UV.append(np.zeros((len(me.loop_triangles), 3, 2), np.float32))
        V.append(np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)); C.append(col); F.append(tv.reshape(-1, 3) + base); base += n
    V, F, C, UV = np.concatenate(V), np.concatenate(F), np.concatenate(C), np.concatenate(UV)
    # one vertex per place (the file splits them along the texture's seams)
    q = np.round(V / max(V.max(0) - V.min(0)) * 2e5).astype(np.int64); _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    acc = np.zeros((len(first), 3)); np.add.at(acc, inv, C); C = acc / np.bincount(inv)[:, None]; V = V[first].astype(np.float64); F = inv[F]
    ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F, UV = F[ok], UV[ok]
    print('  mesh', len(V), len(F), 'mean colour', C.mean(0).round(3)); return V, F, C, UV, TX

def normals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V)
    for k in range(3): np.add.at(N, F[:, k], n)
    return N / np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]

# the concept picture seen from the front: gives (colour, weight) for points of the figure that look at the viewer
class Front:
    def __init__(self, V, F, pic, side=False):
        self.side = side
        im = bpy.data.images.load(pic); W, H = im.size; px = np.empty(W * H * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(H, W, 4)[..., :3]
        bg = np.median(np.concatenate([px[-20:].reshape(-1, 3), px[:, :20].reshape(-1, 3), px[:, -20:].reshape(-1, 3)]), 0)
        fg = np.abs(px - bg).max(2) > .09; fg |= (px.max(2) - px.min(2)) > .12
        # only what the picture's edge can reach is background: a grey breastplate on the grey ground stays part of him
        st = max(1, H // 320); lo_ = ~fg[::st, ::st]; out = np.zeros_like(lo_); out[0] = lo_[0]; out[-1] = lo_[-1]; out[:, 0] = lo_[:, 0]; out[:, -1] = lo_[:, -1]
        while True:
            y = out.copy(); y[1:] |= out[:-1]; y[:-1] |= out[1:]; y[:, 1:] |= out[:, :-1]; y[:, :-1] |= out[:, 1:]; y &= lo_
            if y.sum() == out.sum(): break
            out = y
        fg |= ~np.repeat(np.repeat(out, st, 0), st, 1)[:H, :W] if (H % st == 0 and W % st == 0) else ~out[np.minimum(np.arange(H) // st, out.shape[0] - 1)][:, np.minimum(np.arange(W) // st, out.shape[1] - 1)]
        ys = np.where(fg.sum(1) > 6)[0]; xs = np.where(fg.sum(0) > 6)[0]   # (rows / columns with a real part of the figure in them)
        self.px, self.fg, self.box, self.lo, self.hi = px, fg, (xs[0], xs[-1], ys[0], ys[-1]), V.min(0), V.max(0)
        self.bvh = BVHTree.FromPolygons([tuple(p) for p in V], [tuple(int(i) for i in f) for f in F])
        print('  picture box', self.box, 'of', W, H, 'aspect picture %.3f figure %.3f' % ((xs[-1] - xs[0]) / (ys[-1] - ys[0]), (self.hi[0] - self.lo[0]) / (self.hi[1] - self.lo[1])))
    def at(self, P, N):
        if self.side: P, N = np.stack([P[:, 2], P[:, 1], -P[:, 0]], 1), np.stack([N[:, 2], N[:, 1], -N[:, 0]], 1)   # (back to how the picture saw it)
        x0, x1, y0, y1 = self.box; H, W = self.fg.shape; lo, hi = self.lo, self.hi
        u = np.clip(x0 + (P[:, 0] - lo[0]) / (hi[0] - lo[0]) * (x1 - x0), 1, W - 2); v = np.clip(y0 + (P[:, 1] - lo[1]) / (hi[1] - lo[1]) * (y1 - y0), 1, H - 2)
        ui, vi = u.astype(int), v.astype(int); r = 2; ok = np.ones(len(P), bool); col = 0
        for a in range(-r, r + 1):
            for b in range(-r, r + 1): q = (np.clip(vi + a, 0, H - 1), np.clip(ui + b, 0, W - 1)); col = col + self.px[q] / (2 * r + 1) ** 2; ok &= self.fg[q]
        w = np.clip((N[:, 2] - .25) / .3, 0, 1) * ok; z = hi[2] + 1
        for i in np.where(w > 0)[0]:
            h = self.bvh.ray_cast(Vector((P[i, 0], P[i, 1], z)), Vector((0, 0, -1)))
            if h[0] is None or h[0].z - P[i, 2] > .02: w[i] = 0
        return col, w

# lays every part flat, seen from its four sides (front, back, left, right), and paints the picture from the generated
# figure's own texture and, in front, the concept picture. parts: [(name, V, T, N, scale)] -> UV per triangle corner, picture
def paint(parts, n, src, front):
    rect, dirs = [], [np.array(d, float) for d in ((0, 0, 1), (0, 0, -1), (1, 0, 0), (-1, 0, 0))]
    for i, (nm, v, t, nn, sc) in enumerate(parts):
        side = np.argmax(np.stack([nn[t].sum(1) @ d * w for d, w in zip(dirs, (1.25, 1.1, 1, 1))], 1), 1)
        for s in range(4):
            q = np.where(side == s)[0]
            if not len(q): continue
            pl = v[t[q]]; xy = np.stack([pl[..., 0] * (1, -1)[s] if s < 2 else pl[..., 2] * (-1, 1)[s - 2], pl[..., 1]], 2); lo = xy.reshape(-1, 2).min(0); k = sc * (1.3, 1, .8, .8)[s]
            rect.append([i, q, xy - lo, (xy.reshape(-1, 2).max(0) - lo), k, pl @ dirs[s]])
    def pack(z):   # shelves, tallest first
        x = y = h = 0; at = {}
        for j in sorted(range(len(rect)), key=lambda j: -rect[j][3][1] * rect[j][4]):
            w0, h0 = (np.ceil(rect[j][3] * rect[j][4] * z) + 4).astype(int)
            if x + w0 > n: x = 0; y += h; h = 0
            if w0 > n or y + h0 > n: return None
            at[j] = (x + 2, y + 2); x += w0; h = max(h, h0)
        return at
    a, b = 10., 4000.
    for _ in range(30):
        c = (a + b) / 2
        if pack(c): a = c
        else: b = c
    at = pack(a); uv = [np.zeros((len(t), 3, 2)) for _, v, t, nn, sc in parts]; dep = [np.zeros((len(t), 3)) for _, v, t, nn, sc in parts]
    for j, (i, q, xy, _, k, dp) in enumerate(rect): uv[i][q] = (xy * k * a + np.array(at[j]) + .5) / n; dep[i][q] = dp
    uv = np.concatenate(uv); dep = np.concatenate(dep); zb = np.full((n, n), -9.); print('  picture scale %.0f texels a figure' % a)
    pos = np.zeros((n, n, 3)); nor = np.zeros((n, n, 3)); got = np.zeros((n, n), bool); tri_of = np.zeros((n, n), int); k = 0
    for nm, v, t, nn, sc in parts:
        for tri in t:
            a = uv[k] * n - .5; k += 1; x0, y0 = np.floor(a.min(0)).astype(int); x1, y1 = np.ceil(a.max(0)).astype(int); x0, y0 = max(0, x0), max(0, y0); x1, y1 = min(n - 1, x1), min(n - 1, y1)
            d = (a[1, 0] - a[0, 0]) * (a[2, 1] - a[0, 1]) - (a[2, 0] - a[0, 0]) * (a[1, 1] - a[0, 1])
            if abs(d) < 1e-9: continue
            X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); w1 = ((X - a[0, 0]) * (a[2, 1] - a[0, 1]) - (a[2, 0] - a[0, 0]) * (Y - a[0, 1])) / d; w2 = ((a[1, 0] - a[0, 0]) * (Y - a[0, 1]) - (X - a[0, 0]) * (a[1, 1] - a[0, 1])) / d; w0 = 1 - w1 - w2
            q = (w0 > -.02) & (w1 > -.02) & (w2 > -.02); W3 = np.stack([w0[q], w1[q], w2[q]], 1); dz = W3 @ dep[k - 1]; f = dz > zb[Y[q], X[q]]; W3 = W3[f]; Y, X = Y[q][f], X[q][f]; q = ...; zb[Y, X] = dz[f]; pos[Y[q], X[q]] = W3 @ v[tri]; nor[Y[q], X[q]] = W3 @ nn[tri]; got[Y[q], X[q]] = True; tri_of[Y[q], X[q]] = k - 1
    P = pos[got]; N = nor[got]; N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]; sv, sf, suv, stx = src; TH, TW = stx.shape[:2]
    bvh = BVHTree.FromPolygons([tuple(p) for p in sv], [tuple(int(i) for i in f) for f in sf]); col = np.zeros_like(P)
    for i, p in enumerate(P):   # from just outside inward: the outer layer, not what is under it
        p2 = p + N[i] * .02; h = bvh.ray_cast(Vector(p2), Vector(-N[i]), .05)
        if h[0] is None: h = bvh.find_nearest(Vector(p))
        a, b, c = sv[sf[h[2]]]; e0, e1, e2 = b - a, c - a, np.array(h[0]) - a; d00, d01, d11, d20, d21 = e0 @ e0, e0 @ e1, e1 @ e1, e2 @ e0, e2 @ e1; de = max(d00 * d11 - d01 * d01, 1e-18)
        u = (d11 * d20 - d01 * d21) / de; v = (d00 * d21 - d01 * d20) / de; q = suv[h[2]]; z = q[0] * (1 - u - v) + q[1] * u + q[2] * v
        yi, xi = int(z[1] * TH), int(z[0] * TW); col[i] = stx[max(0, yi - 1):yi + 2, max(0, xi - 1):xi + 2].reshape(-1, 3).mean(0) if 0 <= yi < TH and 0 <= xi < TW else .5
    if front: c2, w = front.at(P, N); col = col * (1 - w[:, None]) + c2 * w[:, None]
    # the floor's shine between the legs (pale, colourless spots) takes the colour of the legs
    own = np.concatenate([np.full(len(t), nm.startswith('leg')) for nm, v, t, nn, sc in parts]); lg = own[tri_of[got]]
    if lg.any():
        c = col[lg]; md = np.median(c, 0); bad = (c.max(1) > max(.42, md.max() * 1.9)) & (c.max(1) - c.min(1) < .16); c[bad] = md; col[lg] = c
    im = np.zeros((n, n, 3)); im[got] = col
    for _ in range(6):   # the colour runs over the edges of the pieces, so no seam shows
        s2 = np.zeros((n, n, 3)); c = np.zeros((n, n))
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)): g = np.roll(got, (dy, dx), (0, 1)); s2 += np.roll(im, (dy, dx), (0, 1)) * g[..., None]; c += g
        q = ~got & (c > 0); im[q] = s2[q] / c[q][:, None]; got = got | q
    im[~got] = col.mean(0); return uv, im

def close(v, f):
    # a part cut out of the skin: its torn rim is drawn smooth and the hole is shut, so a lifted arm shows no gap
    import bmesh
    bm = bmesh.new(); P = [bm.verts.new(p) for p in v.tolist()]; bm.verts.ensure_lookup_table()
    for t in f.tolist():
        try: bm.faces.new([P[i] for i in t])
        except ValueError: pass
    rim = {}
    for e in bm.edges:
        if e.is_boundary:
            for a in e.verts: rim.setdefault(a, []).append(e.other_vert(a))
    for _ in range(14):
        new = {a: a.co * .4 + sum((b.co for b in n), Vector()) * (.6 / len(n)) for a, n in rim.items() if len(n) == 2}
        for a, c in new.items(): a.co = c
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0); bmesh.ops.triangulate(bm, faces=[x for x in bm.faces if len(x.verts) > 3])
    bm.normal_update(); bm.verts.index_update(); v = np.array([a.co[:] for a in bm.verts]); f = np.array([[a.index for a in x.verts] for x in bm.faces]); bm.free(); return v, f

def decimate(V, F, target, keep=None, shut=False):
    used = np.unique(F); mp = np.full(len(V), -1); mp[used] = np.arange(len(used)); v, f = V[used], mp[F]; SC = 200.   # (Blender thins tiny meshes badly: worked on 200 times as big)
    if shut: v, f = close(v, f)
    me = bpy.data.meshes.new('d'); me.from_pydata((v * SC).tolist(), [], f.tolist()); o = bpy.data.objects.new('d', me); bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('w', 'WELD'); m.merge_threshold = 1e-3
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, target / max(1, len(f)))
    if keep is not None:
        g = o.vertex_groups.new(name='k'); idx = np.where(keep(v))[0]
        if len(idx): g.add([int(i) for i in np.where(~keep(v))[0]], 1, 'REPLACE'); g.add([int(i) for i in idx], .22, 'REPLACE'); m.vertex_group = 'k'; m.vertex_group_factor = 1.6
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); d = ev.to_mesh(); d.calc_loop_triangles()
    a = np.array([p.co[:] for p in d.vertices], np.float32).reshape(-1, 3); t = np.array([p.vertices[:] for p in d.loop_triangles], np.int32).reshape(-1, 3)
    ev.to_mesh_clear(); bpy.data.objects.remove(o); return a / SC, t

# what the cut between arm and coat left hanging in the air: loose shreds far smaller than the part they are in
# the skin nobody can see (the inner side of a hollow shape): it ate half the triangles and its corners came out through the outside
def outer(V, F):
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    p = V[F]; n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]; c = p.mean(1) + n * .002
    tree = BVHTree.FromPolygons(V.tolist(), F.tolist()); k = np.arange(26) + .5; ph = np.arccos(1 - 2 * k / 26); th = np.pi * (1 + 5 ** .5) * k; D = np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], 1); DV = [Vector(d) for d in D]
    see = np.zeros(len(F), bool); step = max(1, len(F) // 60000); at = np.arange(0, len(F), step); W = np.argsort(-(n[at] @ D.T), axis=1)
    for j, i in enumerate(at):
        o = Vector(c[i])
        for q in W[j, :12]:
            if tree.ray_cast(o, DV[q])[0] is None: see[i] = True; break
    vis = np.zeros(len(V), bool); vis[F[see].ravel()] = True
    for _ in range(4 + step): vis[F[vis[F].any(1)].ravel()] = True   # (a few rings wider: folds and armpits stay closed)
    keep = vis[F].all(1); print('  hidden skin', int((~keep).sum()), 'of', len(F)); F = F[keep]; use, f = np.unique(F, return_inverse=True); return V[use], f.reshape(-1, 3).astype(F.dtype)

def tidy(v, t, share=.035):
    q = np.round(v * 4000).astype(np.int64); _, w = np.unique(q, axis=0, return_inverse=True); w = w.ravel(); p = np.arange(w.max() + 1)
    def top(i):
        while p[i] != i: p[i] = p[p[i]]; i = p[i]
        return i
    for a, b, c in w[t]:
        a, b, c = top(a), top(b), top(c); p[b] = a; p[top(c)] = a
    r = np.array([top(i) for i in w[t[:, 0]]]); ar = np.linalg.norm(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), axis=1); ids, inv = np.unique(r, return_inverse=True); big = np.bincount(inv, ar); keep = (big > ar.sum() * share)[inv]
    t = t[keep]; use, t2 = np.unique(t, return_inverse=True); return v[use], t2.reshape(-1, 3).astype(np.int32)

def write(path, parts, meta):
    # u32 header length, JSON { parts:[{n,p:[pivot],v,t}], s, ... }, then per part: i16 xyz (/s), i8 normal, (pad) u16 uv (/65535), u16 index
    head = dict(meta, s=16000, parts=[dict(n=n, p=[round(float(x), 4) for x in p], v=len(v), t=len(t)) for n, p, v, nn, uv, t in parts]); blob = b''
    for n, p, v, nn, uv, t in parts:
        assert len(v) < 65536 and abs(v).max() < 2.04
        blob += np.round(v * 16000).astype('<i2').tobytes(); blob += np.round(nn * 127).astype('i1').tobytes(); blob += b'\0' * (len(blob) % 2)
        blob += np.round(np.clip(uv, 0, 1) * 65535).astype('<u2').tobytes(); blob += t.astype('<u2').tobytes()
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4)
    open(path, 'wb').write(struct.pack('<I', len(h)) + h + blob); return len(h) + 4 + len(blob)

def save(path, im, kind):
    h, w = im.shape[:2]; i = bpy.data.images.new('s', w, h); i.pixels.foreach_set(np.concatenate([np.clip(im, 0, 1), np.ones((h, w, 1))], 2).astype(np.float32).ravel()); i.filepath_raw = path; i.file_format = kind; i.save(quality=88) if kind == 'WEBP' else i.save(); return i

def preview(path, parts, tex):
    sc = bpy.context.scene
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    mt = bpy.data.materials.new('m'); mt.use_nodes = True; nd = mt.node_tree.nodes.new('ShaderNodeTexImage'); nd.image = tex; mt.node_tree.nodes.active = nd
    for n, p, v, nn, uv, t in parts:
        q = v + np.array(p) + (np.array([0, .38, 0]) if n in ('head', 'armL', 'armR') else 0)
        me = bpy.data.meshes.new(n); me.from_pydata(np.stack([q[:, 0], -q[:, 2], q[:, 1]], 1).tolist(), [], t.tolist())
        l = me.uv_layers.new(name='u'); l.data.foreach_set('uv', uv[t].astype(np.float32).ravel()); me.materials.append(mt); me.shade_smooth(); sc.collection.objects.link(bpy.data.objects.new(n, me))
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.45; sc.collection.objects.link(cam); sc.camera = cam
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'TEXTURE'; sc.view_settings.view_transform = 'Standard'; sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = 420; ims = []
    for d in ((0, -1, 0), (.55, -1, .75), (1, .15, .1), (0, 1, .3)):
        d = Vector(d).normalized(); cam.location = Vector((0, 0, .6)) + d * 5; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = path + '.tmp.png'; bpy.ops.render.render(write_still=True)
        i = bpy.data.images.load(path + '.tmp.png'); a = np.empty(420 * 420 * 4, np.float32); i.pixels.foreach_get(a); ims.append(a.reshape(420, 420, 4)); bpy.data.images.remove(i)
    a = np.concatenate(ims, 1); a[..., :3] = a[..., :3] * a[..., 3:] + .32 * (1 - a[..., 3:]); a[..., 3] = 1
    i = bpy.data.images.new('p', a.shape[1], 420); i.pixels.foreach_set(a.ravel()); i.filepath_raw = path; i.file_format = 'PNG'; i.save(); os.remove(path + '.tmp.png')

# where this person's neck, shoulders, arms and legs are: read off the front view (V: height 1, middle x = 0). Returns the
# keys of BASE plus edge(side): the inner edge of the arm at every height
def measure(V):
    ys = np.linspace(0, 1, 201); fr = V[V[:, 2] > -.1]
    ext = np.array([[abs(q).max() if len(q) else 0 for q in (V[(abs(V[:, 1] - y) < .006) & (V[:, 0] * sd > 0) & (V[:, 2] > -.12), 0],)][0] for sd in (1, -1) for y in ys]).reshape(2, -1); half = ext.mean(0)
    up = (ys > .45) & (ys < .85); wide = half[up].max(); top = half[(ys > .8) & (ys < .9)].max()
    i = np.where(up & (half > top + (wide - top) * .45))[0].max(); neck = float(ys[i]) - .005; S = float(half[(ys > neck - .16) & (ys < neck - .05)].max())
    # the legs part where nothing is left in the middle (seen from the front, without the coat's back)
    gap = [y for y in ys[(ys > .04) & (ys < .4)] if not ((abs(fr[:, 1] - y) < .006) & (abs(fr[:, 0]) < .012)).any()]; hem = float(np.clip((max(gap) if gap else .165) - .005, .12, .32))
    edges = []
    for j, sd in enumerate((1, -1)):
        e = np.full(len(ys), np.nan)
        for k, y in enumerate(ys):
            if not neck - .47 < y < neck + .02: continue
            q = np.sort(V[(abs(V[:, 1] - y) < .006) & (V[:, 0] * sd > .05) & (V[:, 2] > -.12), 0] * sd)
            if len(q) < 4: continue
            d = np.diff(q); g = np.argmax(d); e[k] = (q[g] + q[g + 1]) / 2 if d[g] > .018 and q[-1] - q[g] > .03 else max(.075, q[-1] - .115)
        ok = ~np.isnan(e); e = np.interp(ys, ys[ok], e[ok]); e = np.array([np.median(e[max(0, k - 4):k + 5]) for k in range(len(e))]); e = np.convolve(np.pad(e, 4, 'edge'), np.ones(9) / 9, 'valid'); edges.append(e)
    r = dict(neck=neck, hem=hem, sh=(S - .07, neck - .055), low=neck - .42, face=(.13, neck + .02, min(.97, neck + .19)), edge=lambda x, y: np.where(x > 0, np.interp(y, ys, edges[0]), np.interp(y, ys, edges[1])))
    print('  neck %.3f hem %.3f shoulder %.3f %.3f' % (neck, hem, *r['sh'])); return r

for uid in IDS or list(UNITS):
    o = UNITS.get(uid, {}); mode = o.get('mode', 'man'); k = dict(BASE, **MODE.get(mode, {})); V, F, C, UV, TX = load(os.path.join(SRC, uid + '.glb'))
    if mode == 'quad':   # turned so that its long side runs along z, its head (the high end) to the front
        g = V[:, [0, 2]] - (V[:, [0, 2]].min(0) + V[:, [0, 2]].max(0)) / 2; w, e = np.linalg.eigh(g.T @ g); d = e[:, 1]; t = V[:, 1] > np.quantile(V[:, 1], .9); d = d * np.sign((g[t] @ d).mean()); V = np.stack([V[:, 0] * d[1] - V[:, 2] * d[0], V[:, 1], V[:, 0] * d[0] + V[:, 2] * d[1]], 1)
        if 'look' in o: d = np.array(o['look'], float); d /= np.linalg.norm(d); V = np.stack([V[:, 0] * d[1] - V[:, 2] * d[0], V[:, 1], V[:, 0] * d[0] + V[:, 2] * d[1]], 1)   # (a beast as wide as it is long: where it looks after the first turn, x z)
    lo, hi = V.min(0), V.max(0); s = 1 / (hi[1] - lo[1]); feet = V[V[:, 1] < lo[1] + .1 / s]
    V = (V - np.array([(feet[:, 0].min() + feet[:, 0].max()) / 2, lo[1], 0])) * s; body = V[(V[:, 1] > .3) & (V[:, 1] < .4) & (abs(V[:, 0]) < .1)]; V[:, 2] -= (body[:, 2].min() + body[:, 2].max()) / 2
    front = None if k.get('noproj') or o.get('noproj') or mode == 'quad' else Front(V, F, os.path.join(PIC, uid + '.png'), False)
    if mode == 'quad': V[:, 2] -= (V[:, 2].min() + V[:, 2].max()) / 2; V[:, 0] -= (V[:, 0].min() + V[:, 0].max()) / 2
    src = (V, F, UV, TX)
    V, F = skin(V, F, o.get('vox', k['vox']))
    if FINE > 1: V, F = outer(V, F)
    N = normals(V, F)
    if mode == 'man': k.update(measure(V))
    k.update(o)
    c = V[F].mean(1); x, y = c[:, 0], c[:, 1]; ax = abs(x); a0, b0 = k['arm']; m = .012
    arm = lambda e: (ax > a0 + b0 * np.maximum(0, k['sh'][1] - y) - e) & (y > k['low']) & (y < k['neck'] + .03 + e) & ~((y > k['neck'] - .01) & (ax < k['sh'][0]))
    if 'edge' in k and 'arm' not in o: ed = k['edge'](x, y); arm = lambda e: (ax > ed - e) & (y > k['low'] - e) & (y < k['neck'] + .01) & (c[:, 2] > -.13)
    head = lambda e: (y > k['neck'] - e) & (ax < k.get('headw', .5))
    isarm = arm(0) & ~head(0) if k.get('headover', 1) else arm(0)
    if mode == 'quad':   # head: above and in front of the line; legs: under the hip, left / right and front / back of the middle
        z = c[:, 2]; hy, hz = k['head']; hip = k['hip']; hd = lambda e: (y > hy - e) & (z > hz - e); lg = lambda e: (y < hip + e) & ~hd(0) & (abs(z) < k.get('tail', 9)); zm = k.get('mid', 0)
        lz = [(y < hip * .6) & (z > zm), (y < hip * .6) & (z <= zm)]; at = [(z[q].mean() if q.any() else 0) for q in lz]
        lw = lambda e: (np.minimum(abs(z - at[0]), abs(z - at[1])) < k.get('legw', .13) + e) & (ax < k.get('legx', 9) + e)   # (what hangs under the hip line between the legs is belly)
        nk = 3 if FINE > 1 else 1   # (the neck: head and body overlap more, or the mane shows a slit when the head nods)
        sel = dict(hbody=~(lg(-m * 3) & lw(-m * 3)) & ~hd(-m * 2 * nk), hhead=hd(m * nk))
        for i in range(4): sel['hl%d' % i] = lg(m) & ((x > 0) == bool(i & 1)) & ((z > zm) != bool(i & 2)) & (abs(z - at[i >> 1]) < k.get('legw', .13)) & (ax < k.get('legx', 9))
        pivs = dict(hbody=(0, 0, 0), hhead=(0, hy + .02, hz + .02)); [pivs.__setitem__('hl%d' % i, ((1 if i & 1 else -1) * .08, hip, at[i >> 1])) for i in range(4)]
        order = [('hl%d' % i, 3) for i in range(4)] + [('hbody', 0), ('hhead', 1)]
    else:
        noarm = mode == 'beast'
        if noarm: isarm = np.zeros(len(F), bool); arm = lambda e: isarm
        sel = dict(head=head(m) & ~isarm, torso=~arm(-m * 2) & ~head(-m * 2) & (y > k['hem']), armL=isarm & (x > 0), armR=isarm & (x < 0), legL=(y < k['hem'] + .05) & (x > 0) & (ax < k.get('legx', .2)), legR=(y < k['hem'] + .05) & (x <= 0) & (ax < k.get('legx', .2)), base=y < k['hem'] + m * 2)
        order = [('base', 0), ('torso', 1), ('head', 1 if noarm else 0), ('armL', 2), ('armR', 2)][:3 if noarm else 5] if mode != 'man' else [('legL', 3), ('legR', 3), ('torso', 1), ('head', 0), ('armL', 2), ('armR', 2)]
        if mode == 'snake': order[2] = ('head', 1)
    kd = kdtree.KDTree(len(V)); [kd.insert(p, i) for i, p in enumerate(V)]; kd.balance()
    H = k['H']; shx, shy = k['sh']; hip = k['hip'] if mode == 'quad' else k['hem'] + .045; fx, fy0, fy1 = k['face']; low = []
    if mode != 'quad': pivs = dict(head=(0, k['neck'], k.get('headz', 0)), torso=(0, .38 / H, 0), armL=(shx, shy, 0), armR=(-shx, shy, 0), legL=(.085, hip, 0), legR=(-.085, hip, 0), base=(0, 0, 0))
    for n, tr in order:
        v, t = decimate(V, F[sel[n]], k['tris'][tr], (lambda p: (abs(p[:, 0]) < fx) & (p[:, 1] > fy0) & (p[:, 1] < fy1) & (p[:, 2] > 0)) if n == 'head' and mode in ('man', 'snake') else None, mode == 'man')
        if FINE > 1 and n not in ('head', 'hhead'): v, t = tidy(v, t)
        if FINE > 1 and mode == 'quad':   # a triangle that spans a fold (its middle hangs clear of the skin) is a flap
            q = v[t]; far = np.array([max(kd.find((a + b) / 2)[2] for a, b in ((x[0], x[1]), (x[1], x[2]), (x[2], x[0]))) for x in q]); print('  ', n, 'flaps', int((far > .03).sum()), 'of', len(t)); t = t[far <= .03]
        nn = N[np.array([[i for _, i, _ in kd.find_n(p, 5)] for p in v])].mean(1); nn /= np.maximum(np.linalg.norm(nn, axis=1), 1e-9)[:, None]; low.append((n, v.astype(np.float64), t, nn, k.get('headtex', 1.45) if n in ('head', 'hhead') else 1.))
    uv, im = paint(low, k['tex'], src, front); parts = []; at = 0; hand = None
    for n, v, t, nn, _ in low:
        cu = uv[at:at + len(t)].reshape(-1, 2); at += len(t); key = np.concatenate([t.reshape(-1, 1), np.round(cu * 65535).astype(int)], 1); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        v, nn, q, t = v[u[:, 0]], nn[u[:, 0]], cu[first], inv.reshape(-1, 3)
        sgn = 1 if n.endswith('L') else -1; piv = np.array(pivs[n]); w = v - piv
        if n.startswith('arm'):
            hd = w[w[:, 1] < w[:, 1].min() + .09].mean(0) * (sgn, 1, 1); tn = o['turn'] if 'turn' in o else np.clip(math.degrees(math.atan2(hd[0], -hd[1])) - 5, -4, 40) if mode == 'man' else k['turn']   # the hand comes to hang under the shoulder
            a = -sgn * math.radians(tn); R = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]]); w = w @ R.T; nn = nn @ R.T
            if n == 'armR': d = w[w[:, 1] < w[:, 1].min() + .07]; hand = (d.mean(0) * H).round(3).tolist()
        parts.append((n, piv * H - (np.array([0, .38, 0]) if n in ('head', 'armL', 'armR') else 0), w * H, nn, q, t))
    size = write(os.path.join(OUT, uid + '.bin'), parts, dict(h=H, **(dict(hand=hand) if hand else {}), **(dict(mode=mode) if mode != 'man' else {}))); tex = save(os.path.join(OUT, uid + '.webp'), im, 'WEBP')
    print('UNIT', uid, 'tris', sum(len(p[5]) for p in parts), 'verts', sum(len(p[2]) for p in parts), 'bytes', size, 'picture', os.path.getsize(os.path.join(OUT, uid + '.webp')), 'hand', hand)
    preview(os.path.join(OUT, uid + '.png'), parts, tex)
