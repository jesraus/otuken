# Ötüken - shapes laid by hand and dressed in pieces cut out of the drawn pictures: shared by make-walls.py (walls,
# towers, gates) and make-houses.py (buildings). Straight edges, few triangles, one crisp picture per file.
import os, json, struct, io
import numpy as np
from PIL import Image, ImageFilter
N = 1024

# ---------- the picture: flat pieces cut out of the drawings (corners in 1/1024 of the drawing) ----------
from malzeme import matter
SOFT = dict(koc=.8, tac=.75, yurt=.7, sancak4=.8, kartal=.9, gunes=.85, yazi=.85, yazibas=.85, davul=.8, balbal=.8, alev=1, cadir=.72, yurt1=.72, cati3=.75, cati4=.75, duvar3=.75, yan3=.7, yan4=.7, zemin=1, duvartas=1, kalas=1, tahta=1, kabuk=1, kesit=1, sivam=1, topraky=1, deri=.9, keceham=1, sepet=1, sazdam=1, tasdoseme=1, doseme=1, cati=.75, tente=.8, altindam=.45, gok=.8, levha=.75, yuzsol=.7, yuzsag=.7, isik=1, tasbuyuk=1, kapi=.55, cizgi=1, cizgi1=1, cizgi2=1, cizgi3=1, cizgi4=1)      # pieces that keep more of their drawing: name -> 0..1 (1: untouched)
class Atlas:
    def __init__(s, root, dir='', size=(N, N)): s.size = size; s.root = root; s.dir = dir; s.im = {}; s.items = []; s.at = {}; s.kind = {}      # kind: what a piece is made of, where its name alone would mislead (tools/malzeme.py)
    def src(s, f):
        if f not in s.im: s.im[f] = Image.open(os.path.join(s.root, s.dir, f + '.png')).convert('RGB')
        return s.im[f]
    def cut(s, name, f, q, w, h, fix=None):   # q: 4 corners (top left, top right, bottom right, bottom left) or a box x0 y0 x1 y1
        im = s.src(f)
        if len(q) == 4 and not hasattr(q[0], '__len__'): x0, y0, x1, y1 = q; q = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
        P = np.array(q, float) * [im.size[0] / 1024, im.size[1] / 1024]; W, H = w * 3, h * 3; D = [(0, 0), (W, 0), (W, H), (0, H)]
        A = []; b = []
        for (u, v), (x, y) in zip(D, P): A += [[u, v, 1, 0, 0, 0, -x * u, -x * v], [0, 0, 0, u, v, 1, -y * u, -y * v]]; b += [x, y]
        p = im.transform((W, H), Image.PERSPECTIVE, np.linalg.solve(np.array(A), np.array(b)).tolist(), Image.BICUBIC).resize((w, h), Image.LANCZOS)
        p = p.filter(ImageFilter.UnsharpMask(1.2, 70, 2)); p = fix(p) if fix else p; s.items.append((name, p)); return p
    def warp(s, name, f, fn, w, h, fix=None):   # a bent piece: fn(U, V) (arrays 0..1, from the top left) says where in the drawing (1/1024) each spot lies
        im = np.asarray(s.src(f), float); H, W = im.shape[:2]; k = 3; U, V = np.meshgrid((np.arange(w * k) + .5) / (w * k), (np.arange(h * k) + .5) / (h * k)); X, Y = fn(U, V); X = np.clip(X * W / 1024 - .5, 0, W - 1.01); Y = np.clip(Y * H / 1024 - .5, 0, H - 1.01)
        x, y = X.astype(int), Y.astype(int); a, b = (X - x)[..., None], (Y - y)[..., None]; q = (im[y, x] * (1 - a) + im[y, x + 1] * a) * (1 - b) + (im[y + 1, x] * (1 - a) + im[y + 1, x + 1] * a) * b
        p = Image.fromarray(q.clip(0, 255).astype('uint8')).resize((w, h), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2, 60, 2)); p = fix(p) if fix else p; s.items.append((name, p)); return p
    def soft(s, p, k=.5):   # (owner 2026-12-23: "grafikleri çok yoğun, göz yoruyor") one piece made calm: the big shapes stay, grain, scratches and black outlines fade into the colour around them
        if min(p.size) < 14 or k >= 1: return p
        a = np.asarray(p, float); big = np.asarray(p.filter(ImageFilter.MedianFilter(5 if min(p.size) > 40 else 3)), float); r = max(2, min(p.size) / 22); base = np.asarray(Image.fromarray(big.astype('uint8')).filter(ImageFilter.GaussianBlur(r)), float)
        d = big - base; l = d.mean(2, keepdims=True); d = d * np.where(l < 0, k * .8, k + .12); o = base + d      # (dark lines fade more than light ones)
        m = o.mean((0, 1)); o = m + (o - m) * .92; g = o.mean(2, keepdims=True); o = g + (o - g) * .93; return Image.fromarray(o.clip(0, 255).astype('uint8'))
    def flat(s, name, rgb, w=12, h=12): s.items.append((name, Image.new('RGB', (w, h), rgb)))
    def pack(s):
        W, H = s.size; im = Image.new('RGB', (W, H), (90, 70, 50)); x = y = row = 0; G = 4
        for name, p in sorted(s.items, key=lambda i: -i[1].size[1]):
            w, h = p.size; p = matter(name, p, lambda q: s.soft(q, max(.62, SOFT.get(name, .5))), s.kind.get(name))
            if x + w + 2 * G > W: x = 0; y += row; row = 0
            assert y + h + 2 * G <= H, ('picture full', name)
            a = np.pad(np.asarray(p), ((G, G), (G, G), (0, 0)), 'edge'); im.paste(Image.fromarray(a), (x, y)); s.at[name] = (x + G, y + G, w, h); x += w + 2 * G; row = max(row, h + 2 * G)
        print('  picture used to', y + row, 'of', H); return im
    def uv(s, name, u, v):   # u, v 0..1 from the top left of the piece
        x, y, w, h = s.at[name]; e = .6; return ((x + e + u * (w - 2 * e)) / s.size[0], (y + e + v * (h - 2 * e)) / s.size[1])

# ---------- the shapes ----------
class Mesh:
    alias = {}      # piece -> the piece laid in its place (None: left out): how a building looks in an earlier age
    def __init__(s, at): s.at = at; s.P = []; s.U = []; s.S = []; s.g0 = 0.; s.w = None      # w: fn(corner) -> how far (tiles) the wind moves it, for the pieces laid while it is set (cloth)
    def wind(s, w): s.w = w; return s
    def quad(s, p, name, uv=((0, 0), (1, 0), (1, 1), (0, 1))):   # corners as seen: top left, top right, bottom right, bottom left
        name = Mesh.alias.get(name, name)
        if name is None: return
        t = [s.at.uv(name, *c) for c in uv]
        for i in (0, 3, 2, 0, 2, 1): s.P.append(p[i]); s.U.append(t[i]); s.S.append(s.w(p[i]) if s.w else 0.)
    def tri(s, p, name, uv):
        name = Mesh.alias.get(name, name)
        if name is None: return
        t = [s.at.uv(name, *c) for c in uv]
        for i in (0, 2, 1): s.P.append(p[i]); s.U.append(t[i]); s.S.append(s.w(p[i]) if s.w else 0.)     # (top, right, left as seen)
    def join(s, o, f):
        s.P += [f(p) for p in o.P]; s.U += o.U; s.S += o.S; return s
def turn(k): c, n = ((1, 0), (0, 1), (-1, 0), (0, -1))[k % 4]; return lambda p: (p[0] * c + p[2] * n, p[1], -p[0] * n + p[2] * c)
def shift(x, y=0, z=0): return lambda p: (p[0] + x, p[1] + y, p[2] + z)

# a face laid with a picture: the point (x, y) of the face takes the spot u(x), v(y) of the piece `name`
class Face:
    def __init__(s, m, name, u, v): s.m = m; s.n = name; s.u = u; s.v = v
    # a block standing out of the face from z0 to z1 (front, and the sides that show: l r t b); clip: only its part in x range
    def block(s, x0, x1, y0, y1, z1, z0=None, sides='', clip=None, z1b=None, cap=None):   # (cap: another piece for its top)
        if clip:
            if x0 < clip[0]: x0 = clip[0]; sides = sides.replace('l', '')
            if x1 > clip[1]: x1 = clip[1]; sides = sides.replace('r', '')
            if x1 - x0 < 1e-4: return
        zb = z1 if z1b is None else z1b; q = lambda x, y: (s.u(x), s.v(y)); m = s.m
        m.quad([(x0, y1, z1), (x1, y1, z1), (x1, y0, zb), (x0, y0, zb)], s.n, [q(x0, y1), q(x1, y1), q(x1, y0), q(x0, y0)])
        if z0 is None: return
        ex, ey = (x1 - x0) * .25, (y1 - y0) * .25
        if 'l' in sides: m.quad([(x0, y1, z0), (x0, y1, z1), (x0, y0, zb), (x0, y0, z0)], s.n, [q(x0, y1), q(x0 + ex, y1), q(x0 + ex, y0), q(x0, y0)])
        if 'r' in sides: m.quad([(x1, y1, z1), (x1, y1, z0), (x1, y0, z0), (x1, y0, zb)], s.n, [q(x1 - ex, y1), q(x1, y1), q(x1, y0), q(x1 - ex, y0)])
        if 't' in sides and cap: m.quad([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], cap, [(0, .3), (1, .3), (1, .45), (0, .45)])
        elif 't' in sides: m.quad([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], s.n, [q(x0, y1), q(x1, y1), q(x1, y1 - ey), q(x0, y1 - ey)])
        if 'b' in sides: m.quad([(x0, y0, zb), (x1, y0, zb), (x1, y0, z0), (x0, y0, z0)], s.n, [q(x0, y0 + ey), q(x1, y0 + ey), q(x1, y0), q(x0, y0)])
lin = lambda a, b, c=0., d=1.: (lambda x: c + (d - c) * (x - a) / (b - a))
bend = lambda xs, ys: (lambda x: float(np.interp(x, xs, ys)))
def flag(m, x, y, z, k=1., pole='direk'):
    r = .035 * k; h = .95 * k
    for t in range(4):
        o = Mesh(m.at); o.quad([(-r, y + h, r), (r, y + h, r), (r, y - .1, r), (-r, y - .1, r)], pole); m.join(o, lambda p, f=turn(t): shift(x, 0, z)(f(p)))
    a, b, c = (x, y + h * .95, z), (x, y + h * .5, z), (x + .62 * k, y + h * .72, z); n = 3; L = lambda p, q, t: tuple(p[i] + (q[i] - p[i]) * t for i in range(3)); old = m.w; m.w = lambda p: .16 * k * max(0, (p[0] - x) / (.62 * k))
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n; q = [L(a, c, t0), L(a, c, t1), L(b, c, t1), L(b, c, t0)]; u = [(t0, t0 / 2), (t1, t1 / 2), (t1, 1 - t1 / 2), (t0, 1 - t0 / 2)]; m.quad(q, 'bayrak', u); m.quad([q[1], q[0], q[3], q[2]], 'bayrak', [u[1], u[0], u[3], u[2]])
    m.w = old
def roof(m, w, y0, y1, name, tri, lip=.07):   # a four-sided roof: tri = apex, left end, near corner of one drawn side; the drawn half by the near corner is used twice
    A, L, C = [np.array(t, float) for t in tri]; M = (L + C) / 2
    for k in range(4):
        o = Mesh(m.at)
        for s in (1, -1):
            p = [(0, y1, 0), (s * w, y0, w), (0, y0, w)]; t = [A, C, M]
            if s > 0: o.tri(p, name, t)
            else: o.tri([p[0], p[2], p[1]], name, [t[0], t[2], t[1]])
            q = [(0, y0, w), (s * w, y0, w), (s * w, y0 - lip, w), (0, y0 - lip, w)]; e = [M - [0, .06], C - [0, .06], C, M]
            o.quad(q if s > 0 else [q[1], q[0], q[3], q[2]], name, e if s > 0 else [e[1], e[0], e[3], e[2]])
        o.quad([(-w, y0 - lip, w), (w, y0 - lip, w), (0, y0 - lip, 0), (0, y0 - lip, 0)], 'koyu'); m.join(o, turn(k))
def four(m, f):   # the same face on the four sides
    o = Mesh(m.at); f(o)
    for k in range(4): m.join(o, turn(k))
def half(m, name, w, y0, y1, cor=None):   # a tower's face: the drawn half (middle -> near corner) on both sides of the middle
    return [Face(m, name, (lambda x, s=s: min(1, max(0, s * x / w))), cor or lin(y1, y0)) for s in (1, -1)]
def sides(F, x0, x1, *a, sd='', **k):   # a block and its mirror image on the other half
    F[0].block(x0, x1, *a, sides=sd, **k); F[1].block(-x1, -x0, *a, sides=sd.replace('l', '#').replace('r', 'l').replace('#', 'r'), **k)
def top(m, w, y, name='zemin'): m.quad([(-w, y, -w), (w, y, -w), (w, y, w), (-w, y, w)], name)

# a straight run: f(face, clip) lays one bay's blocks; both faces of the wall, any stretch a..b of it (0..2 = one bay)
def run(at, a, b, lay, off):
    m = Mesh(at)
    for back in (0, 1):
        o = Mesh(at)
        for n in range(-1, 3):
            c = (max(a, n * 2 - 1) - n * 2, min(b, n * 2 + 1) - n * 2)     # (a bay is laid from the middle of one field to the next: its post in the middle)
            if c[1] - c[0] < 1e-4: continue
            q = Mesh(at); lay(q, c if not back else (-c[1], -c[0]), back); o.join(q, shift(n * 2) if not back else shift(-n * 2))
        m.join(o, turn(2) if back else (lambda p: p))
    m.P = [(p[0] - off, p[1], p[2]) for p in m.P]; return m

# ---------- which way every face looks ----------
# The game draws only the front of a face. Every triangle is looked at from 25 sides (as the camera goes: from above and
# around); one that only ever shows its back is turned over, one that shows both sides gets a second, opposite face.
def yuzler(P):
    T = P.reshape(-1, 3, 3).astype(np.float32); n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    S = np.concatenate([T.mean(1)] + [T[:, i] * .76 + T[:, (i + 1) % 3] * .12 + T[:, (i + 2) % 3] * .12 for i in range(3)]); N = len(T); on = np.zeros(N, int); arka = np.zeros(N, int)
    D = [(0, 1, 1e-3)] + [(np.cos(e) * np.cos(a), np.sin(e), np.cos(e) * np.sin(a)) for e in (.3, .65, 1.05) for a in np.arange(8) * np.pi / 4 + e]
    for d in D:
        d = np.array(d, np.float32); d /= np.linalg.norm(d); x = np.cross((0, 1, 0), d); x /= np.linalg.norm(x); y = np.cross(d, x); B = np.stack([x, y, d], 1).astype(np.float32); t = T @ B; q = S @ B; yon = n @ d
        A, E, F = t[:, 0], t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]; det = E[:, 0] * F[:, 1] - E[:, 1] * F[:, 0]; ok = np.abs(det) > 1e-6; lo, hi = t[ok, :, :2].min(1), t[ok, :, :2].max(1); ix = np.nonzero(ok)[0]; aday = np.nonzero(np.tile(np.abs(yon) > .06, 4))[0]; gor = np.zeros(len(S), bool); aday = aday[np.argsort(q[aday, 0])]
        for c in np.array_split(aday, max(1, len(aday) // 400)):
            if not len(c): continue
            k = c % N; v = np.nonzero((lo[:, 0] <= q[c[-1], 0]) & (hi[:, 0] >= q[c[0], 0]))[0]; l, h = lo[v], hi[v]; g, u = np.nonzero((q[c, None, 0] >= l[None, :, 0]) & (q[c, None, 0] <= h[None, :, 0]) & (q[c, None, 1] >= l[None, :, 1]) & (q[c, None, 1] <= h[None, :, 1])); u = ix[v[u]]; w = q[c[g]] - A[u]
            a = (w[:, 0] * F[u, 1] - w[:, 1] * F[u, 0]) / det[u]; b = (E[u, 0] * w[:, 1] - E[u, 1] * w[:, 0]) / det[u]; ust = A[u, 2] + a * E[u, 2] + b * F[u, 2] - q[c[g], 2]
            # (hidden by what lies before it; its back also by a face lying on it that looks this way)
            kapa = (a > 0) & (b > 0) & (a + b < 1) & (u != k[g]) & ((ust > .004) | ((ust > -.004) & (yon[k[g]] < 0) & (yon[u] > 0))); kapali = np.zeros(len(c), bool); kapali[g[kapa]] = True; gor[c] = ~kapali
        g = gor.reshape(4, N).sum(0) >= 2; on += g & (yon > 0); arka += g & (yon < 0)
    return on, arka
# ---------- one GLB ----------
WIND = .25
def save(OUT, name, im, M, sway=0, ground=1, faces=1):   # one mesh per piece, all with the same picture (sway = 1: cloth that moves in the wind carries _SAL)
    if os.environ.get('SALSIZ'): sway = 0      # (for a look in Blender, whose reader stumbles over _SAL)
    b = io.BytesIO(); im.save(b, 'WEBP', quality=90, method=6); im.save(os.path.join(OUT, name + '.png')) if os.environ.get('RESIM') else None; blob = bytearray(); views = []; acc = []; meshes = []; nodes = []
    def view(d, tgt=None):
        while len(blob) % 4: blob.append(0)
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(d), **({'target': tgt} if tgt else {}))); blob.extend(d); return len(views) - 1
    for n, m in M.items():
        # (owner 2026-12-23: "modellerin altına kaldırım taşı asfalt sakın koyma") no slab under a building: it is let down by g0 onto the grass, and what stands on the ground goes a little into it, so that nothing hangs over a slope
        P = np.array(m.P, np.float32); P[:, 1] -= m.g0; P[(P[:, 1] > -.6) & (P[:, 1] < .03), 1] = -.28 if ground else P[(P[:, 1] > -.6) & (P[:, 1] < .03), 1]; U = np.array(m.U, np.float32); W = np.array(m.S if len(m.S) == len(m.P) else [0.] * len(m.P), np.float32); a = np.linalg.norm(np.cross(P[1::3] - P[::3], P[2::3] - P[::3]), axis=1) > 1e-7; k = np.repeat(a, 3); P, U, W = P[k], U[k], W[k]; C = np.array(m.C, np.float32)[k] if getattr(m, 'C', None) is not None else None
        on, arka = yuzler(P) if (faces(n) if callable(faces) else faces) else (np.ones(len(P) // 3, int), np.zeros(len(P) // 3, int)); ters = (arka > 0) & (on == 0); iki = (arka > 1) & (on > 0); t = np.arange(len(P)).reshape(-1, 3); t = np.concatenate([np.where(ters[:, None], t[:, ::-1], t), t[iki][:, ::-1]]).ravel(); P, U, W = P[t], U[t], W[t]; C = C[t] if C is not None else None; print('   turned', int(ters.sum()), 'doubled', int(iki.sum()), 'never seen', int(((on + arka) == 0).sum()))
        V, I = np.unique(np.concatenate([P.round(5), U.round(6), (W[:, None] / WIND).clip(0, 1).round(3)] + ([(C[:, None] * 20).round() / 20] if C is not None else []), 1) + 0., axis=0, return_inverse=True); I = I.reshape(-1); P, U = V[:, :3].astype(np.float32), V[:, 3:5].astype(np.float32); sal = (V[:, 5] * 255).round().astype(np.uint8)
        acc.append(dict(bufferView=view(P.tobytes(), 34962), componentType=5126, count=len(P), type='VEC3', min=P.min(0).tolist(), max=P.max(0).tolist())); acc.append(dict(bufferView=view(U.tobytes(), 34962), componentType=5126, count=len(U), type='VEC2'))
        if sway: acc.append(dict(bufferView=view(sal.tobytes(), 34962), componentType=5121, normalized=True, count=len(P), type='SCALAR'))      # the wind, 1 = WIND tiles
        if C is not None: c4 = np.repeat((V[:, 6:7] * 255).round().astype(np.uint8), 4, 1); c4[:, 3] = 255; col = view(c4.tobytes(), 34962)      # soft shade in the corners (m.C: light 0..1 of every corner)
        assert len(P) < 65536; acc.append(dict(bufferView=view(I.astype(np.uint16).tobytes(), 34963), componentType=5123, count=len(I), type='SCALAR'))
        meshes.append(dict(name=n, primitives=[dict(attributes=dict(POSITION=len(acc) - 3 - sway, TEXCOORD_0=len(acc) - 2 - sway, **({'_SAL': len(acc) - 2} if sway else {})), indices=len(acc) - 1, material=0)]))
        if C is not None: acc.append(dict(bufferView=col, componentType=5121, normalized=True, count=len(P), type='VEC4')); meshes[-1]['primitives'][0]['attributes']['COLOR_0'] = len(acc) - 1
        nodes.append(dict(name=n, mesh=len(meshes) - 1)); print('  %-6s' % n, 'triangles', len(I) // 3, 'box', P.min(0).round(2), P.max(0).round(2))
    pic = view(b.getvalue()); J = dict(asset=dict(version='2.0', generator='Otuken make-walls.py'), extensionsUsed=['EXT_texture_webp'], extensionsRequired=['EXT_texture_webp'], scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, accessors=acc, bufferViews=views, images=[dict(bufferView=pic, mimeType='image/webp')], textures=[dict(extensions=dict(EXT_texture_webp=dict(source=0)))], materials=[dict(pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicFactor=0, roughnessFactor=.9))])
    while len(blob) % 4: blob.append(0)
    J['buffers'] = [dict(byteLength=len(blob))]; j = json.dumps(J, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    open(os.path.join(OUT, name + '.glb'), 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(blob)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)); print(name, 'KB', (28 + len(j) + len(blob)) // 1024)
