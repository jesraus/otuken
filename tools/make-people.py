# Ötüken - turns a generated person (GLB, front +z, arms held away from the body) into the game's unit model. It took the place of
# make-units.py for people (owner 2026-12-25: "karakter modellemeleri üzerine iyice çalış, çok sırıtmalar oluyor"): the parts are cut
# with planes and closed, the legs turn at the hip and have thighs under the coat, the arm leaves the shoulder without a gap, the
# colours are the figure's own, lifted to those of the drawn picture.
#   blender -b --python tools/make-people.py -- <src dir with <id>.glb> <concept dir with <id>.png> <out dir> [id ...]
# Settings that could not be measured: tools/make-people.json {id: {neck, hem, hip, pit, sh, H, tris, tex, turn, as}}. All heights are parts of his height.
import bpy, bmesh, sys, os, json, math
import numpy as np
from mathutils import Vector, kdtree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
argv = sys.argv[sys.argv.index('--') + 1:]; SRC, PIC, OUT = argv[:3]; IDS = argv[3:]
# (the tools it shares with make-units.py: that file does its work on being run, so only its functions are taken)
code = open(os.path.join(HERE, 'make-units.py'), encoding='utf8').read().split('\nfor uid in IDS or list(UNITS):')[0]
exec(compile(code, 'make-units.py', 'exec'), globals()); SRC, PIC, OUT = argv[:3]; IDS = argv[3:]
P_JSON = os.path.join(HERE, 'make-people.json'); SET = json.load(open(P_JSON, encoding='utf8')) if os.path.exists(P_JSON) else {}

def to_bm(v, f):
    bm = bmesh.new(); vs = [bm.verts.new(p) for p in v.tolist()]
    for t in f.tolist():
        try: bm.faces.new([vs[i] for i in t])
        except ValueError: pass
    bm.normal_update(); return bm
def from_bm(bm):
    bmesh.ops.triangulate(bm, faces=[x for x in bm.faces if len(x.verts) > 3]); bm.verts.index_update()
    v = np.array([a.co[:] for a in bm.verts], float).reshape(-1, 3); f = np.array([[a.index for a in x.verts] for x in bm.faces], int).reshape(-1, 3); bm.free()
    u = np.unique(f); m = np.full(len(v), -1); m[u] = np.arange(len(u)); return v[u], m[f]
def cut(bm, co, no):   # what lies on the side `no` points to is taken away
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True, clear_inner=False, dist=1e-6)
def shut(bm):
    e = [e for e in bm.edges if e.is_boundary]
    if e: bmesh.ops.holes_fill(bm, edges=e, sides=0)
    bm.normal_update()
def comps(bm):
    seen, out = set(), []
    for f in bm.faces:
        if f in seen: continue
        st = [f]; seen.add(f); g = []
        while st:
            x = st.pop(); g.append(x)
            for e in x.edges:
                for y in e.link_faces:
                    if y not in seen: seen.add(y); st.append(y)
        out.append(g)
    return out
def keep(bm, faces): s = set(faces); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in s], context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')

def limb(bm, co, no, sd, top, near=-1, back=-9, low=-1):   # the faces of an arm: from the hand up to the plane at the armpit (further down the air parts it from the body)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, dist=1e-6); bm.faces.ensure_lookup_table()
    free = lambda f: (c := f.calc_center_median()).x * sd > near and c.z > back and c.y > low and (c.y < co.y - .035 or ((c - co).dot(no) > 0 and c.y < top))
    far = max(bm.faces, key=lambda f: f.calc_center_median().x * sd); st = [far]; seen = {far}
    while st:
        x = st.pop()
        for e in x.edges:
            for y in e.link_faces:
                if y not in seen and free(y): seen.add(y); st.append(y)
    return list(seen)

ys = np.linspace(0, 1, 401)
def look(V, o):
    k = {}; near = lambda y, e=.004: abs(V[:, 1] - y) < e
    # the arm: at each height the widest gap between the body and what is outside it; the armpit is where it ends upward
    pit = []
    for sd in (1, -1):
        g = np.zeros(len(ys)); at = np.zeros(len(ys))
        for i, y in enumerate(ys):
            if not .3 < y < .9: continue
            q = np.sort(V[near(y) & (V[:, 0] * sd > .03), 0] * sd)
            if len(q) < 6: continue
            d = np.diff(q); j = d.argmax()
            if q[-1] - q[j] > .02: g[i] = d[j]; at[i] = (q[j] + q[j + 1]) / 2
        i = [i for i in range(len(ys)) if g[i] > .014 and .4 < ys[i]]; top = max(i) if i else 240; pit.append((at[top], ys[top]))
    k['pit'] = pit
    mid = V[abs(V[:, 0]) < .3]; half = np.array([np.quantile(abs(q), .98) if len(q := V[near(y), 0]) > 5 else 0 for y in ys]); y0 = max(p[1] for p in pit)
    # the neck: the narrowest place between the shoulders and the widest of the head
    up = ys > y0 + .05; hd = np.where((ys > y0 + .1) & (ys < .985))[0]; wide = hd[half[hd].argmax()] if len(hd) else 360
    top = [i for i in range(len(ys)) if y0 + .02 < ys[i] < .97]; sh = max(half[i] for i in top[:12] or [240])
    c = [i for i in top if half[i] < sh * .62]; first = c[0] if c else top[len(top) // 3]; seg = [i for i in range(first, min(first + 40, 395))]; k['neck'] = float(ys[min(seg, key=lambda i: half[i] + abs(ys[i] - ys[first]) * .25)])
    # the hem: where, going up, the two legs become one wide skirt
    ar = []
    for y in ys:
        q = V[near(y) & (abs(V[:, 0]) < .19)]; ar.append((np.quantile(abs(q[:, 0]), .97) * (np.quantile(q[:, 2], .97) - np.quantile(q[:, 2], .03))) if len(q) > 8 else 0)
    ar = np.array(ar); j = max((i for i in range(len(ys)) if .15 < ys[i] < .47), key=lambda i: ar[min(i + 5, 400)] / max(ar[i - 3], 1e-4)); k['hem'] = float(ys[j])
    k.update({a: b for a, b in o.items() if a in ('neck', 'hem', 'hip')})
    if 'pit' in o: k['pit'] = [tuple(o['pit'])] * 2
    k.setdefault('hip', k['neck'] * .615); k['hip'] = max(k['hip'], k['hem'] + .02); print('  neck %.3f hem %.3f hip %.3f armpits' % (k['neck'], k['hem'], k['hip']), np.round(k['pit'], 3).tolist()); return k

def lift(TX, F, UV, V, N, pic):   # the figure's colours brought to the brightness and strength of the picture's (seen from the front)
    im = bpy.data.images.load(pic); W, H = im.size; px = np.empty(W * H * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(H, W, 4)[..., :3]
    bg = np.median(np.concatenate([px[-20:].reshape(-1, 3), px[:, :20].reshape(-1, 3), px[:, -20:].reshape(-1, 3)]), 0); fg = (abs(px - bg).max(2) > .12) | (px.max(2) - px.min(2) > .12); a = px[fg]
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); fr = fn[:, 2] > .4 * np.linalg.norm(fn, axis=1); c = UV[fr].mean(1); h, w = TX.shape[:2]; b = TX[np.clip((c[:, 1] * h).astype(int), 0, h - 1), np.clip((c[:, 0] * w).astype(int), 0, w - 1)]; wt = fn[fr, 2]
    r = np.random.RandomState(1).choice(len(b), 60000, p=wt / wt.sum()); b = b[r]; la, lb = a.mean(1), b.mean(1); q = np.linspace(.03, .97, 33); x, y = np.quantile(lb, q), np.quantile(la, q); x += np.arange(33) * 1e-5
    L = TX.mean(2); g = np.interp(L, x, y) / np.maximum(L, .02); g = np.clip(g, .9, 2.1); out = TX * g[..., None]; m = out.mean(2, keepdims=True); s = np.clip((a.max(1) - a.min(1)).mean() / max(1e-3, ((b * np.clip(np.interp(lb, x, y) / np.maximum(lb, .02), .9, 2.1)[:, None]).max(1) - (b * np.clip(np.interp(lb, x, y) / np.maximum(lb, .02), .9, 2.1)[:, None]).min(1)).mean()), .85, 1.35)
    print('  brighter x%.2f, stronger x%.2f' % (la.mean() / lb.mean(), s)); return np.clip(m + (out - m) * s, 0, 1).astype(np.float32)

for uid in IDS:
    o = SET.get(uid, {}); V, F, C, UV, TX = load(os.path.join(SRC, uid + '.glb')); H = o.get('H', 1.26)
    lo, hi = V.min(0), V.max(0); s = 1 / (hi[1] - lo[1]); feet = V[V[:, 1] < lo[1] + .1 / s]; V = (V - np.array([(feet[:, 0].min() + feet[:, 0].max()) / 2, lo[1], 0])) * s
    body = V[(V[:, 1] > .5) & (V[:, 1] < .7) & (abs(V[:, 0]) < .08)]; V[:, 2] -= (body[:, 2].min() + body[:, 2].max()) / 2
    TX = lift(TX, F, UV, V, None, os.path.join(PIC, uid + '.png')); src = (V, F, UV, TX); V, F = skin(V, F, o.get('vox', .0042)); N = normals(V, F); k = look(V, o)
    neck, hem, hip, pit = k['neck'], k['hem'], k['hip'], k['pit']; T3 = o.get('tris', (760, 1250, 430, 250)); parts = {}; pivs = dict(torso=(0, hip, 0), head=(0, neck, 0)); turn = {}
    # the arms: outside a plane through the armpit that leans a little toward the neck
    arms = {}
    for n, sd, (px_, py_) in (('armL', 1, pit[0]), ('armR', -1, pit[1])):
        no = Vector((sd * math.cos(o.get('lean', .03)), math.sin(o.get('lean', .03)), 0)); co = Vector((sd * px_, py_, 0)); bm = to_bm(V, F); keep(bm, limb(bm, co - no * .010, no, sd, neck, o.get('near', -1), o.get('back', -9), o.get('low', -1)))
        lowest = min(v.co.y for v in bm.verts)
        if lowest < .3: print('  !! the', n, 'hangs on to the coat, lowest', round(lowest, 3))
        shut(bm); a, f = from_bm(bm); parts[n] = (a, f); up = a[(a[:, 0] * sd < px_ + .05), 1].max(); arms[n] = (co, no); print('  ', n, a.min(0).round(3), a.max(0).round(3))
        tip = a[abs(a[:, 0]) > abs(a[:, 0]).max() - .05].mean(0); pv = np.array([sd * (px_ + .012), up - o.get('shy', .042), a[a[:, 1] > up - .08, 2].mean()]); pivs[n] = pv; d = tip - pv; turn[n] = math.degrees(math.atan2(d[0] * sd, -d[1])) - o.get('hang', 7)
    # the body: no arms, no head, down to the hem
    bm = to_bm(V, F)
    for n, sd in (('armL', 1), ('armR', -1)):
        co, no = arms[n]; c0 = co + no * .012; g = set(limb(bm, c0, no, sd, neck, o.get('near', -1), o.get('back', -9), o.get('low', -1))) | {f for f in bm.faces if co.y - .035 < (c := f.calc_center_median()).y < neck and (c - c0).dot(no) > 0}; bmesh.ops.delete(bm, geom=list(g), context='FACES'); shut(bm)
    pk = o.get('pack'); back = None   # what he carries on his back (all that lies behind z = pack) stays whole and goes with the chest
    if pk is not None:
        bb = to_bm(V, F); cut(bb, (0, 0, pk), (0, 0, 1)); cut(bb, (0, o.get('packlow', .5), 0), (0, -1, 0)); shut(bb); keep(bb, max(comps(bb), key=len)); back = from_bm(bb)
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, pk), plane_no=(0, 0, 1), dist=1e-6); bmesh.ops.delete(bm, geom=[f for f in bm.faces if (c := f.calc_center_median()).z < pk and c.y > o.get('packlow', .5)], context='FACES'); shut(bm); keep(bm, max(comps(bm), key=len))
    cut(bm, (0, neck + .010, 0), (0, 1, 0)); cut(bm, (0, hem + .006, 0), (0, -1, 0)); shut(bm); keep(bm, max(comps(bm), key=len)); parts['torso'] = from_bm(bm)
    if back: a, f = parts['torso']; parts['torso'] = (np.concatenate([a, back[0]]), np.concatenate([f, back[1] + len(a)]))
    print('   torso', parts['torso'][0].min(0).round(3), parts['torso'][0].max(0).round(3))
    bm = to_bm(V, F); cut(bm, (0, neck - .010, 0), (0, -1, 0)); pk is not None and cut(bm, (0, 0, pk), (0, 0, -1)); shut(bm); keep(bm, max(comps(bm), key=lambda g: max(v.co.y for f in g for v in f.verts) + len(g) * 1e-6)); parts['head'] = from_bm(bm)
    # the legs: each to its side; open at the top, the thigh is drawn on from there to the hip
    for n, sd in (('legL', 1), ('legR', -1)):
        bm = to_bm(V, F); cut(bm, (0, hem - .024, 0), (0, 1, 0)); cut(bm, (sd * -.001, 0, 0), (-sd, 0, 0)); keep(bm, max(comps(bm), key=len))
        e = [e for e in bm.edges if e.is_boundary and max(v.co.y for v in e.verts) < hem - .027]
        if e: bmesh.ops.holes_fill(bm, edges=e, sides=0)
        bm.normal_update(); parts[n] = from_bm(bm); a = parts[n][0]; t = a[a[:, 1] > hem - .044]; pivs[n] = (float(np.clip(abs(t[:, 0]).min() * .5 + abs(t[:, 0]).max() * .5, .032, .048)) * sd, hip, float((t[:, 2].min() + t[:, 2].max()) / 2) * .5)
    kd = kdtree.KDTree(len(V)); [kd.insert(p, i) for i, p in enumerate(V)]; kd.balance(); low = []
    for n, tr in (('legL', 3), ('legR', 3), ('torso', 1), ('head', 0), ('armL', 2), ('armR', 2)):
        v, f = decimate(parts[n][0], parts[n][1], T3[tr], (lambda p: (p[:, 2] > .0)) if n == 'head' else None)
        nn = N[np.array([[i for _, i, _ in kd.find_n(p, 6)] for p in v])].mean(1); nn /= np.maximum(np.linalg.norm(nn, axis=1), 1e-9)[:, None]; low.append((n, v.astype(np.float64), f, nn, 1.5 if n == 'head' else .85 if n.startswith('leg') else 1.))
    uv, im = paint(low, o.get('tex', 512), src, None); out = []; at = 0; hand = handL = None
    for n, v, t, nn, _ in low:
        cu = uv[at:at + len(t)].reshape(-1, 2); at += len(t); key = np.concatenate([t.reshape(-1, 1), np.round(cu * 65535).astype(int)], 1); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); pid = u[:, 0]
        w, m, q, f = v[pid].copy(), nn[pid].copy(), cu[first], inv.reshape(-1, 3); sd = 1 if n.endswith('L') else -1; pv = np.array(pivs[n], float)
        spot = lambda ok, p: q[f[(l_ := np.where(ok)[0])[np.linalg.norm(w[f[l_]].mean(1) - p, axis=1).argmin()]]].mean(0)   # the colour in the middle of the nearest of these triangles
        for (x0, x1, y0, y1, z0, z1), pt in o.get('as', []):   # a smudge of the generator: this box takes the colour of that point
            c_ = w[f].mean(1); b_ = np.where((c_ >= [x0, y0, z0]).all(1) & (c_ <= [x1, y1, z1]).all(1))[0]
            if len(b_): t_ = spot(np.ones(len(f), bool), np.array(pt)); g_ = f[b_].reshape(-1); f[b_] = np.arange(len(g_)).reshape(-1, 3) + len(w); w = np.concatenate([w, w[g_]]); m = np.concatenate([m, m[g_]]); pid = np.concatenate([pid, pid[g_]]); q = np.concatenate([q, np.repeat(t_[None], len(g_), 0)])
        if n.startswith('leg'):   # the thigh, in the colour the leg has a little below the hem (at the hem it is the coat's lining)
            fy = w[f].mean(1)[:, 1]; lo_ = (fy < hem - .05) & (fy > hem - .15); lo_ = lo_ if lo_.any() else fy < hem - .03
            cs_ = q[f[lo_]].mean(1); br = im[np.clip((cs_[:, 1] * im.shape[0]).astype(int), 0, im.shape[0] - 1), np.clip((cs_[:, 0] * im.shape[1]).astype(int), 0, im.shape[1] - 1)].mean(1); own = cs_[np.argsort(br)[int(len(br) * .3)]]
            es = {}
            for tri in f:
                for i in range(3): a, b = tri[i], tri[(i + 1) % 3]; es[(pid[a], pid[b])] = (a, b)
            rim = [(a, b) for (x, y), (a, b) in es.items() if (y, x) not in es and min(v[x][1], v[y][1]) > hem - .036]; ring = v[[pid[a] for a, _ in rim]]; c0 = ring.mean(0); r0 = np.quantile(np.linalg.norm((ring - c0)[:, [0, 2]], axis=1), .8)
            def th(p, h): d = p - c0; r = np.array([1, 0, 1]) * d; l = max(1e-6, np.linalg.norm(r)); return np.array([pv[0] * h + c0[0] * (1 - h), c0[1] + (hip + .015 - c0[1]) * h, pv[2] * h + c0[2] * (1 - h)]) + r * ((1 - h) + h * (min(r0, .040)) / l), r / l
            aw, am, aq, af = [], [], [], []; bs = len(w)
            for a, b in rim:
                for h0, h1 in ((0, .5), (.5, 1)):
                    for x, h in ((a, h0), (b, h0), (a, h1), (b, h1)): p, nr = th(v[pid[x]], h); aw.append(p); am.append(nr); aq.append(own)
                    i = bs + len(aw) - 4; af += [(i + 1, i, i + 2), (i + 1, i + 2, i + 3)]
            if aw: w = np.concatenate([w, aw]); m = np.concatenate([m, am]); q = np.concatenate([q, aq]); f = np.concatenate([f, af])
        w = w - pv
        if n.startswith('arm'):   # lowered to hang beside him; at the seam it stays where it was, so the shoulder is whole
            co, no = arms[n]; dist = (w + pv - np.array(co)) @ np.array(no); e = np.clip((dist + .012) / .085, 0, 1); e = e * e * (3 - 2 * e); a = -sd * np.radians(turn[n]) * e; c, s_ = np.cos(a), np.sin(a)
            w = np.stack([c * w[:, 0] - s_ * w[:, 1], s_ * w[:, 0] + c * w[:, 1], w[:, 2]], 1); m = np.stack([c * m[:, 0] - s_ * m[:, 1], s_ * m[:, 0] + c * m[:, 1], m[:, 2]], 1)
            d = (w[w[:, 1] < w[:, 1].min() + .075].mean(0) * H).round(3).tolist()   # the middle of the fist: what he holds goes through it
            if n == 'armR': hand = d
            else: handL = d
        out.append((n, pv * H - (np.array([0, hip * H, 0]) if n in ('head', 'armL', 'armR') else 0), w * H, m, q, f))
    size = write(os.path.join(OUT, uid + '.bin'), out, dict(h=H, hand=hand, handL=handL, ty=round(hip * H, 4))); tex = save(os.path.join(OUT, uid + '.webp'), im, 'WEBP')
    print('UNIT', uid, 'tris', sum(len(p[5]) for p in out), 'verts', sum(len(p[2]) for p in out), 'bytes', size, 'picture', os.path.getsize(os.path.join(OUT, uid + '.webp')), 'hand', hand, 'turn', {a: round(b) for a, b in turn.items()})
    preview(os.path.join(OUT, uid + '.png'), [(n, p + (np.array([0, hip * H - .38, 0]) if n in ('head', 'armL', 'armR') else 0), v, nn, q, t) for n, p, v, nn, q, t in out], tex)
