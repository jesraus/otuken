# Ötüken - turns a generated thing that does not bend by bones (the Kraken's head, one of its arms, the treasure ship ...)
# into one skin with its own picture, in the format of src/render/unit-models.js. Shares its steps with make-flyers.py.
#   blender -b --python tools/make-props.py -- look|build <dir with <id>.glb> <out dir> <id> ...
# tools/make-props.json, per id: turn [[axis 0 x | 1 y | 2 z, degrees] ...], fit 'x' | 'y' | 'z' and size (that side's
# length), at 'base' (stands on y = 0) or 'mid', tris, tex, vox, cut (drop triangles under this y), sat, gain, blue.
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); exec(open(os.path.join(HERE, 'make-flyers.py'), encoding='utf8').read().split('# ---------- the skeleton')[0])
CFG = json.load(open(os.path.join(HERE, 'make-props.json'), encoding='utf8'))
for id in IDS:
    o = CFG.get(id, {}); V, F, UV, TX = load(os.path.join(SRC, id + '.glb'))
    for ax, deg in o.get('turn', []): V = turn(V, ax, deg)
    lo, hi = V.min(0), V.max(0); V = V - (lo + hi) / 2
    if o.get('level'):   # an arm: its thick end's middle and its tip on one line
        a = V[V[:, 1] < V[:, 1].min() + .04 * np.ptp(V[:, 1])].mean(0); b = V[V[:, 1] > V[:, 1].max() - .04 * np.ptp(V[:, 1])].mean(0); s = (V[:, 1] - a[1]) / (b[1] - a[1]); V[:, 0] -= a[0] + (b[0] - a[0]) * s; V[:, 2] -= a[2] + (b[2] - a[2]) * s
    lo, hi = V.min(0), V.max(0); k = o.get('size', 2.) / (hi - lo)['xyz'.index(o.get('fit', 'y'))]; V = V * k; lo, hi = lo * k, hi * k
    if o.get('at', 'base') == 'base': V[:, 1] -= lo[1]
    print(id, 'points', len(V), 'box', V.min(0).round(2), V.max(0).round(2)); sc = 1.15 * np.ptp(V, 0).max(); mid = np.array([0, (V[:, 1].min() + V[:, 1].max()) / 2, 0])
    if MODE == 'look': shots(os.path.join(OUT, id + '-bak.png'), [(V - mid, UV, F)], ((0, -1, 0), (1, 0, 0), (0, -.0001, 1)), image(TX), sc, False, 800); continue
    if 'cut' in o: F, UV = F[V[F][:, :, 1].max(1) > o['cut']], UV[V[F][:, :, 1].max(1) > o['cut']]; use, F = np.unique(F, return_inverse=True); F = F.reshape(-1, 3); V = V[use]
    src = (V, F, UV, TX); D, T = skin(V, F, o.get('vox', .011)); T = T[D[T][:, :, 1].max(1) > V[:, 1].min() + o.get('open', 0)]; N = normals(D, T)
    c = o.get('fine'); near = (lambda p: S(c[3], c[3] * .6, np.linalg.norm(p - np.array(c[:3]), axis=1))) if c else (lambda p: np.zeros(len(p)))
    v, t = thin(D, T, o.get('tris', 6000), near); from mathutils import kdtree; kd = kdtree.KDTree(len(D)); [kd.insert(p, i) for i, p in enumerate(D)]; kd.balance(); f5 = np.array([[i for _, i, _ in kd.find_n(p, 5)] for p in v]); nn = N[f5].mean(1); nn /= np.maximum(np.linalg.norm(nn, axis=1), 1e-9)[:, None]
    n = o.get('tex', 1024); uv = flat(v, t, n, near); im = tone(bake(v, t, nn, uv, n, src), o); cu = uv.reshape(-1, 2); key = np.concatenate([t.reshape(-1, 1), np.round(cu * 65535).astype(int)], 1); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); i0 = u[:, 0]; t2 = inv.reshape(-1, 3)
    Vv = v[i0]; s = int(32000 / abs(Vv).max()); assert len(Vv) < 65536
    blob = np.round(Vv * s).astype('<i2').tobytes() + np.round(nn[i0] * 127).astype('i1').tobytes(); blob += b'\0' * (len(blob) % 2); blob += np.round(np.clip(cu[first], 0, 1) * 65535).astype('<u2').tobytes() + t2.astype('<u2').tobytes()
    h = json.dumps(dict(h=float(np.ptp(V[:, 1])), kind='prop', s=s, parts=[dict(n='body', p=[0, 0, 0], v=len(Vv), t=len(t2))]), separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4); open(os.path.join(OUT, id + '.bin'), 'wb').write(struct.pack('<I', len(h)) + h + blob)
    i = image(im); i.filepath_raw = os.path.join(OUT, id + '.webp'); i.file_format = 'WEBP'; i.save(quality=88); print('PROP', id, 'tris', len(t2), 'verts', len(Vv), 'bytes', len(blob), 'picture', os.path.getsize(os.path.join(OUT, id + '.webp')))
    shots(os.path.join(OUT, id + '.png'), [(v - mid, uv, t)], ((0, -1, .35), (1, -.3, .4), (-.6, -.6, 1)), image(im), sc)
