# Ötüken - the great beasts, modelled by hand in code (owner 2026-12-22: "çok dikkat et gerekirse kendin modelle"): the dragon
# Evren, the two-headed eagle Tuğrul, the cave serpents Abra and Yutpa, and the dragons and birds of the other peoples.
#   python tools/make-beasts.py <out dir> [id ...]        (numpy + Pillow; look at them with tools/look-beasts.py in Blender)
# Writes <id>.bin (the format of make-units.py plus `nodes`, the skeleton: a part may be used by many nodes, so a long tail
# is one piece drawn often) and <id>.webp, the painted picture. The rig 'myth' of src/render/entities.js moves them.
# Axes: x left, y up, z forward. The saturated blue of the picture is the owner's colour.
import sys, os, json, struct, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
OUT = sys.argv[1]; IDS = sys.argv[2:]
V3 = lambda *a: np.array(a, float)
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
hexc = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
mix = lambda a, b, t: a + (b - a) * t
TX = 512; SS = 2   # picture size, painted twice as large

# ---------- geometry: a mesh is (V, T, UV) ----------
class Rect:   # a place in the picture (pixels of the 512 one); at(u, v) with v downwards
    def __init__(s, x, y, w, h): s.x, s.y, s.w, s.h = x, y, w, h
    def at(s, u, v): return np.stack([(s.x + 1.5 + np.clip(u, 0, 1) * (s.w - 3)) / TX, 1 - (s.y + 1.5 + np.clip(v, 0, 1) * (s.h - 3)) / TX], -1)
BODY, WING, HEAD = Rect(0, 0, 256, 256), Rect(256, 0, 256, 256), Rect(0, 256, 320, 256)
HORN, CLAW, FIN, MOUTH, EYE, CLOTH, SKIN = Rect(320, 256, 48, 128), Rect(368, 256, 48, 128), Rect(416, 256, 96, 128), Rect(320, 384, 48, 64), Rect(368, 384, 64, 64), Rect(432, 384, 80, 64), Rect(320, 448, 192, 64)

# a round body along a path: r = [(half width, up, down)] per ring; the picture runs from the back (u 0) to the belly (1)
def tube(path, r, n=10, rect=BODY, tile=None, up=V3(0, 1, 0), v0=0., v1=1., sq=1., cap=(False, False), uvf=None):
    P = np.asarray(path, float); r = np.array([(q, q, q) if np.isscalar(q) else q for q in r], float); K = len(P)
    tg = unit(np.gradient(P, axis=0)); S = unit(np.cross(np.broadcast_to(up, tg.shape), tg)); U = unit(np.cross(tg, S)); a = np.linspace(0, 2 * math.pi, n + 1)
    ca, sa = np.cos(a), np.sin(a); f = lambda q: np.sign(q) * np.abs(q) ** sq
    ry = np.where(ca >= 0, 1, 0)[None] * r[:, 1:2] + np.where(ca < 0, 1, 0)[None] * r[:, 2:3]
    V = P[:, None] + S[:, None] * (f(sa)[None] * r[:, :1])[..., None] + U[:, None] * (f(ca)[None] * ry)[..., None]
    u = 1 - np.abs(1 - a / math.pi); vs = np.linspace(v0, v1, K); Vs, Ts, Us = [], [], []; at = 0
    step = K - 1 if tile is None else tile   # rings per repeat of the picture
    for s in range(0, K - 1, step):
        e = min(s + step, K - 1); m = e - s + 1; Vs.append(V[s:e + 1].reshape(-1, 3))
        w = vs[s:e + 1] if tile is None else np.arange(m) / step
        Us.append((uvf(V[s:e + 1]) if uvf else rect.at(np.broadcast_to(u, (m, n + 1)), np.broadcast_to(w[:, None], (m, n + 1)))).reshape(-1, 2))
        i, j = np.meshgrid(np.arange(m - 1), np.arange(n), indexing='ij'); q = at + i * (n + 1) + j; q = q.ravel()
        Ts.append(np.concatenate([np.stack([q, q + n + 1, q + 1], 1), np.stack([q + 1, q + n + 1, q + n + 2], 1)])); at += m * (n + 1)
    for end, on in zip((0, K - 1), cap):
        if on:
            c = P[end:end + 1]; ring = V[end]; Vs.append(np.concatenate([c, ring])); Us.append(np.repeat(Us[0].reshape(-1, 2)[:1] if end == 0 else Us[-1].reshape(-1, 2)[-1:], n + 2, 0)); k = np.arange(n)
            t = np.stack([np.full(n, at), at + 1 + k, at + 2 + k], 1); Ts.append(t if end == 0 else t[:, ::-1]); at += n + 2
    V = np.concatenate(Vs); T = np.concatenate(Ts); UV = np.concatenate(Us)
    return outward(V, T, UV)
def outward(V, T, UV):   # the faces look away from the middle line of the mesh
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    return V, (T if (a * np.cross(b, c)).sum() >= 0 else T[:, ::-1]), UV
def drop(m):   # no empty triangles
    V, T, UV = m; a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]; ok = np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-9; return V, T[ok], UV
def curve(pts, n):   # smooth line through the points
    p = np.asarray(pts, float); q = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]]); o = []
    for t in np.linspace(0, len(p) - 1, n):
        i = min(int(t), len(p) - 2); f = t - i; a, b, c, d = q[i:i + 4]; o.append(.5 * ((2 * b) + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3))
    return np.array(o)
def horn(pts, r0, n=6, seg=6, rect=HORN, tip=.004, up=V3(0, 1, .01)):
    p = curve(pts, seg); return tube(p, [mix(r0, tip, (i / (seg - 1)) ** .85) for i in range(seg)], n, rect, up=up)
def ball(c, r, rect=EYE, n=8, m=6):
    a = np.linspace(0, math.pi, m); p = V3(*c) + np.stack([0 * a, -np.cos(a), 0 * a], 1) * np.array(r); return tube(p, [(r[0] * math.sin(q) + 1e-4, r[2] * math.sin(q) + 1e-4, r[2] * math.sin(q) + 1e-4) for q in a], n, rect, up=V3(0, 0, 1))
def sheet(V, T, UV, thick=.004):   # thin things (skins, feathers, fins) have two faces
    V = np.asarray(V, float); T = np.asarray(T); N = normals(V, T); return np.concatenate([V + N * thick, V - N * thick]), np.concatenate([T, T[:, ::-1] + len(V)]), np.concatenate([UV, UV])
def move(m, p=(0, 0, 0), r=(0, 0, 0), s=1.):
    V, T, UV = m; V = V * np.asarray(s) @ rot(r).T + np.asarray(p); return V, (T[:, ::-1] if np.prod(np.broadcast_to(s, 3)) < 0 else T), UV
def flip(m): return move(m, s=(-1, 1, 1))
def rot(r):   # the matrix of three's XYZ euler angles
    x, y, z = r; X = np.array([[1, 0, 0], [0, math.cos(x), -math.sin(x)], [0, math.sin(x), math.cos(x)]]); Y = np.array([[math.cos(y), 0, math.sin(y)], [0, 1, 0], [-math.sin(y), 0, math.cos(y)]]); Z = np.array([[math.cos(z), -math.sin(z), 0], [math.sin(z), math.cos(z), 0], [0, 0, 1]]); return X @ Y @ Z
def normals(V, T):   # smooth over vertices that share a place
    n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); _, inv = np.unique(np.round(V * 2e4).astype(int), axis=0, return_inverse=True); inv = inv.ravel(); N = np.zeros((inv.max() + 1, 3))
    for k in range(3): np.add.at(N, inv[T[:, k]], n)
    return unit(N)[inv]

class Beast:
    def __init__(s, id): s.id, s.geo, s.nodes = id, {}, []
    def part(s, n, meshes): s.geo[n] = [drop(m) for m in meshes]; return n
    def node(s, n, parent='', p=(0, 0, 0), r=(0, 0, 0), sc=1., g=None): s.nodes.append(dict(n=n, a=parent, p=[round(float(x), 4) for x in p], r=[round(float(x), 4) for x in r], s=round(float(sc), 4), g=n if g is None else g)); return n
    def write(s, im, meta):
        blob = b''; parts = []
        for n, ms in s.geo.items():
            at = 0; V, N, T, UV = [], [], [], []
            for v, t, uv in ms: V.append(v); N.append(normals(v, t)); T.append(t + at); UV.append(uv); at += len(v)
            V, N, T, UV = map(np.concatenate, (V, N, T, UV)); assert len(V) < 65536 and abs(V).max() < 2.04, (n, len(V), abs(V).max())
            parts.append(dict(n=n, p=[0, 0, 0], v=len(V), t=len(T))); blob += np.round(V * 16000).astype('<i2').tobytes() + np.round(N * 127).astype('i1').tobytes(); blob += b'\0' * (len(blob) % 2)
            blob += np.round(np.clip(UV, 0, 1) * 65535).astype('<u2').tobytes() + T.astype('<u2').tobytes()
        h = json.dumps(dict(meta, mode='myth', s=16000, parts=parts, nodes=s.nodes), separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4)
        open(os.path.join(OUT, s.id + '.bin'), 'wb').write(struct.pack('<I', len(h)) + h + blob); im.save(os.path.join(OUT, s.id + '.webp'), quality=86, method=6)
        tr = {q['n']: q['t'] for q in parts}; print('BEAST', s.id, 'nodes', len(s.nodes), 'tris', sum(tr[q['g']] for q in s.nodes if q['g']), 'bytes', len(h) + len(blob), 'picture', os.path.getsize(os.path.join(OUT, s.id + '.webp')))

# ---------- the painted picture ----------
class Paint:
    def __init__(s, base): s.im = Image.new('RGB', (TX * SS, TX * SS), tuple(int(x) for x in base)); s.d = ImageDraw.Draw(s.im); s.rng = np.random.default_rng(7)
    def box(s, R): return [int(R.x * SS), int(R.y * SS), int((R.x + R.w) * SS), int((R.y + R.h) * SS)]
    def layer(s, R): im = Image.new('RGB', (R.w * SS, R.h * SS)); return im, ImageDraw.Draw(im)
    def put(s, R, im): s.im.paste(im, (R.x * SS, R.y * SS))
    def shade(s, im, f):   # multiply by f(u, v)
        a = np.asarray(im).astype(float); h, w = a.shape[:2]; v, u = np.mgrid[0:h, 0:w]; k = f(u / w, v / h); return Image.fromarray(np.clip(a * (k if k.ndim == 3 else k[..., None]), 0, 255).astype(np.uint8))
    def done(s):
        a = np.asarray(s.im.resize((TX, TX), Image.LANCZOS)).astype(float); g = s.rng.normal(0, 1, (TX, TX)); g = (g + np.roll(g, 1, 0) + np.roll(g, 1, 1) + np.roll(g, (1, 1), (0, 1))) / 2; a *= (1 + g * .05)[..., None]; return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
C = lambda c: tuple(int(min(255, max(0, x))) for x in c)

# overlapping scales, each lit from the front: `col(u)` the colour from the back (0) to the belly, plates below `belly`
def scales(P, R, rows, cols, col, plate=None, belly=.72, rough=.16, edge=.45):
    im, d = P.layer(R); W, H = im.size; d.rectangle([0, 0, W, H], fill=C(col(.4) * edge)); cw, ch = W * belly / cols if plate is not None else W / cols, H / rows
    tone = P.rng.uniform(1 - rough, 1 + rough, (rows, cols + 2))
    for r in range(rows + 1, -3, -1):
        for c in range(-1, cols + 2):
            x = (c + (.5 if r % 2 else 0) + .25) * cw; y = r * ch; u = min(1, max(0, x / W)); k = tone[r % rows, c % (cols + 2)]; b = col(u) * k; w, h = cw * .56, ch * 1.55
            for f, g, o in ((1, edge, 0), (.9, .8, .02), (.74, 1.05, .1), (.42, 1.3, .3)):
                d.ellipse([x - w * f, y - h * .55 + h * o, x + w * f, y - h * .55 + h * o + h * (f if o == 0 else f * .92)], fill=C(b * g))
    if plate is not None:   # belly plates
        x0 = W * belly; n = rows // 2; ph = H / n
        for r in range(n):
            y = r * ph
            d.rectangle([x0, y, W, y + ph], fill=C(plate * .5)); d.polygon([(x0 - W * .03, y + ph * .5), (x0 + W * .03, y + ph * .06), (W, y + ph * .06), (W, y + ph * .86), (x0 + W * .03, y + ph * .86)], fill=C(plate * .92)); d.rectangle([x0 + W * .04, y + ph * .12, W, y + ph * .4], fill=C(plate * 1.16))
    P.put(R, im)
def stripes(P, R, a, b, n, dark=.6):   # rings of a horn or a claw, from the root (a) to the tip (b)
    im, d = P.layer(R); W, H = im.size
    for y in range(H): d.line([0, y, W, y], fill=C(mix(a, b, (y / H) ** 1.2) * (dark if n and (y * n / H) % 1 < .22 else 1)))
    P.put(R, P.shade(im, lambda u, v: 1.12 - .5 * u))
def eye(P, R, iris, slit=True):
    im, d = P.layer(R); W, H = im.size; d.rectangle([0, 0, W, H], fill=C(iris)); d.rectangle([0, 0, W, H * .3], fill=C(iris * .45)); d.rectangle([0, H * .3, W, H * .42], fill=C(iris * .75)); P.put(R, im)

# ---------- parts of a dragon ----------
HZ, HY = (-.2, .44), (-.2, .24)   # the head's side view in the picture: z, y
hpx = lambda R, z, y: ((z - HZ[0]) / (HZ[1] - HZ[0]) * R.w * SS, (HY[1] - y) / (HY[1] - HY[0]) * R.h * SS)
huv = lambda V, R=HEAD: R.at((V[..., 2] - HZ[0]) / (HZ[1] - HZ[0]), (HY[1] - V[..., 1]) / (HY[1] - HY[0]))
def loft(sec, n=12, sq=.82, R=HEAD, cap=(True, True)):   # sec: z, half width, top y, bottom y
    s = np.array(sec, float); z = np.linspace(s[0, 0], s[-1, 0], 13); z[-2] = mix(z[-1], z[-2], .4); w, t, b = (np.interp(z, s[:, 0], s[:, i]) for i in (1, 2, 3)); k = np.array([.25, .5, .25])
    sm = lambda q: np.concatenate([q[:1], np.convolve(q, k, 'valid'), q[-1:]]); w, t, b = sm(w), sm(t), sm(b); m = (t + b) / 2
    return tube(np.stack([0 * z, m, z], 1), np.stack([w, t - m, m - b], 1), n, sq=sq, cap=cap, uvf=lambda V: huv(V, R))

def dragon_head(o):
    f = o.get('fat', 1.); up = [loft([(-.15, .075, .08, -.085), (-.06, .112 * f, .125, -.085), (.03, .122 * f, .14, -.058), (.09, .104 * f, .112, -.05), (.17, .078 * f, .07, -.048), (.27, .07 * f, .058, -.045), (.335, .066 * f, .066, -.04), (.375, .036 * f, .03, -.028)])]
    for s in (1, -1):
        up.append(move(ball((0, 0, 0), (.02, .028, .034)), (s * .1 * f, .066, .078), (0, 0, -s * .25)))                                   # eye
        up.append(tube(curve([(s * .118 * f, .1, -.03), (s * .122 * f, .108, .045), (s * .095 * f, .084, .125), (s * .06 * f, .062, .17)], 6), [.012, .024, .024, .02, .013, .004], 6, SKIN))   # the angry brow
        up.append(ball((s * .036 * f, .052, .338), (.013, .013, .022), SKIN))                                                               # nostril
        h = o.get('horns', 'back')
        if h == 'back': up += [horn([(s * .075, .11, -.07), (s * .12, .19, -.15), (s * .15, .23, -.28), (s * .13, .3, -.4)], .032, 7, 8), horn([(s * .1, .06, -.1), (s * .16, .08, -.18), (s * .18, .07, -.27)], .018)]
        elif h == 'antler': up += [horn([(s * .06, .11, -.05), (s * .1, .22, -.12), (s * .13, .33, -.24), (s * .1, .4, -.36)], .022, 6, 8), horn([(s * .1, .22, -.12), (s * .17, .29, -.1), (s * .19, .36, -.13)], .013), horn([(s * .125, .31, -.21), (s * .19, .37, -.25), (s * .2, .43, -.32)], .011)]
        elif h == 'ram': up += [horn([(s * .08, .11, -.05), (s * .17, .15, -.12), (s * .2, .05, -.2), (s * .2, -.05, -.1), (s * .22, -.03, .02)], .036, 7, 10)]
        elif h == 'small': up += [horn([(s * .07, .11, -.05), (s * .1, .17, -.12), (s * .1, .19, -.2)], .02)]
        if o.get('ears', 1):   # a fin of three spines behind the jaw
            r = V3(s * .1, .0, -.09); tips = [V3(s * .2, .13, -.2), V3(s * .25, .02, -.24), V3(s * .21, -.1, -.2)]; mid = [mix((tips[0] + tips[1]) / 2, r, .3), mix((tips[1] + tips[2]) / 2, r, .3)]
            v = np.array([r, tips[0], mid[0], tips[1], mid[1], tips[2]]); up.append(sheet(v, np.array([[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5]]), FIN.at(np.array([.5, 0, .25, .5, .75, 1]), np.array([0, 1, .7, 1, .7, 1]))))
        if o.get('whiskers', 1): up.append(horn([(s * .05, .02, .35), (s * .13, .0, .4), (s * .2, -.07, .33), (s * .24, -.05, .2)], .009, 5, 8, CLAW, .002))
        for z, l in ((.33, .045), (.27, .03), (.21, .034), (.15, .026)): up.append(horn([(s * (.058 if z > .3 else .068) * f, -.036, z), (s * .068 * f, -.036 - l * .6, z + .004), (s * .062 * f, -.036 - l, z - .004)], .011, 5, 4, CLAW))
    if o.get('crest', 1):
        for i, (y, z, l) in enumerate(((.12, .06, .05), (.135, .0, .075), (.125, -.07, .09), (.09, -.14, .08))): up.append(horn([(0, y - .02, z), (0, y + l * .55, z - l * .5), (0, y + l * .8, z - l * 1.3)], .016, 5, 4, HORN))
    jaw = [move(loft([(-.09, .07 * f, .0, -.06), (.0, .085 * f, .012, -.066), (.12, .062 * f, .006, -.05), (.24, .056 * f, .006, -.046), (.32, .05 * f, .01, -.04), (.35, .025 * f, .0, -.025)], 10), (0, -.055, 0))]
    jaw = [(m[0], m[1], huv(m[0])) for m in jaw]
    for s in (1, -1):
        for z, l in ((.31, .04), (.24, .024), (.18, .026)): jaw.append(horn([(s * .044 * f, -.05, z), (s * .05 * f, -.05 + l, z + .004)], .009, 5, 3, CLAW))
        if o.get('beard', 1): jaw += [horn([(s * .03, -.1, .28), (s * .035, -.16, .27), (s * .03, -.2, .22)], .012, 5, 4), horn([(s * .06, -.1, .1), (s * .075, -.16, .06), (s * .07, -.18, .0)], .013, 5, 4)]
    jaw.append(move(ball((0, 0, 0), (.036, .012, .13), MOUTH, 8, 5), (0, -.047, .17)))
    piv = V3(0, -.05, -.03); return up, [move(m, -piv) for m in jaw], piv

def leg(L, claw=.07, r=.05, hind=False):   # from the hip at 0: thigh, shin, a foot with four claws
    k = V3(.03, -.14 * L, -.07 if not hind else .1) ; a = V3(.03, -.3 * L, .03 if not hind else -.03); m = [tube(curve([(0, .03, 0), k * .5 + V3(.015, 0, .0), k], 5), [r * 1.15, r * 1.3, r * 1.05, r * .85, r * .72], 8), tube(curve([k, (k + a) / 2 + V3(0, 0, -.012), a], 5), [r * .74, r * .72, r * .6, r * .5, r * .52], 8), tube([a + V3(0, .02, -.02), a + V3(0, -.005, .035), a + V3(0, -.015, .075)], [(r * .55, r * .4, r * .4), (r * .75, r * .42, r * .4), (r * .6, r * .3, r * .3)], 7, cap=(False, True))]
    for x in (-.034, 0, .034): b = a + V3(x, -.012, .07); m.append(horn([b, b + V3(x * .4, .008, claw * .5), b + V3(x * .5, -.03, claw)], .014, 5, 4, CLAW))
    b = a + V3(0, 0, -.03); m.append(horn([b, b + V3(0, 0, -claw * .5), b + V3(0, -.03, -claw * .8)], .012, 5, 4, CLAW)); return m

def skin_wing(sp=1.):   # a dragon's wing (left): the arm to the elbow, then the hand with its fingers; membranes between them
    E = V3(.4, .16, -.02) * sp; arm = [tube(curve([(0, 0, 0), E * .5 + V3(0, .035, .02), E], 6), [.045, .05, .036, .03, .028, .03], 7)]
    root = V3(-.02, -.03, -.34) * sp; tip4 = V3(.33, -.04, -.5) * sp
    def web(a0, a1, b0, b1, cut, u0, u1, n=6, m=4, sag=.03):   # between two spars, its free edge drawn in
        g = []; uv = []
        for i in range(n + 1):
            t = i / n; p, q = mix(a0, a1, t), mix(b0, b1, t)
            for j in range(m + 1):
                s = j / m; x = mix(p, q, s); c = 4 * s * (1 - s) * cut * t ** 2; x = mix(x, mix(a0, b0, s), c); x = x - V3(0, 1, 0) * sag * 4 * s * (1 - s) * t; g.append(x); uv.append((mix(u0, u1, s), t * (1 - c)))
        i, j = np.meshgrid(np.arange(n), np.arange(m), indexing='ij'); q = (i * (m + 1) + j).ravel(); T = np.concatenate([np.stack([q, q + m + 1, q + 1], 1), np.stack([q + 1, q + m + 1, q + m + 2], 1)]); uv = np.array(uv); return sheet(np.array(g), T, WING.at(uv[:, 0], uv[:, 1]), .003)
    arm.append(web(V3(0, 0, -.02), root, E, tip4, .28, 0, .25)); arm.append(tube(curve([E, mix(E, tip4, .5) + V3(0, .02, 0), tip4], 5), [.02, .016, .013, .009, .003], 5))
    T = [V3(.62, .1, .05) * sp, V3(.66, .0, -.26) * sp, V3(.4, -.06, -.5) * sp, tip4 - E]; hand = []; W = V3(.1, .035, .03) * sp
    hand.append(tube(curve([(0, 0, 0), W * .6 + V3(0, .01, 0), W], 4), [.03, .03, .027, .024], 7)); hand.append(horn([W, W + V3(.0, .05, .05), W + V3(-.02, .07, .12)], .018, 6, 5, CLAW))
    for i, t in enumerate(T[:3]): hand.append(tube(curve([W, mix(W, t, .5) + V3(0, .035, 0) * sp, t], 7), [.021, .019, .016, .013, .01, .007, .002], 5))
    for i in range(2): hand.append(web(W, T[i], W, T[i + 1], .3, .25 + i * .25, .5 + i * .25))
    hand.append(web(W * .4, T[2], V3(0, 0, 0), T[3], .3, .75, 1)); return arm, hand, E

def dragon_paint(o):
    P = Paint(hexc(o['side'])); bk, sd, pl = hexc(o['back']), hexc(o['side']), hexc(o['belly']); col = lambda u: mix(bk, sd, min(1, u / .45)) if u < .45 else mix(sd, sd * 1.12, (u - .45) / .3)
    scales(P, BODY, 12, 7, col, pl, .72)
    im, d = P.layer(WING); W, H = im.size; w0 = hexc(o.get('web', '#1e50e6')); d.rectangle([0, 0, W, H], fill=C(w0))
    for i in range(4):   # each quarter one skin between two fingers: veins running down, darker at the spars and the free edge
        for k in range(5): x = (i + (k + .5) / 5) * W / 4; d.line([(mix((i + .5) * W / 4, x, .25), 0), (x, H)], fill=C(w0 * .72), width=3)
        for y in (.34, .6, .82): d.arc([i * W / 4 - W * .03, H * (y - .12), (i + 1) * W / 4 + W * .03, H * (y + .06)], 20, 160, fill=C(w0 * .78), width=3)
    P.put(WING, P.shade(im.filter(ImageFilter.GaussianBlur(1.5)), lambda u, v: (.62 + .5 * np.sin(np.pi * ((u * 4) % 1)) ** .5) * (1.08 - .42 * v ** 3)))
    hd = Rect(HEAD.x, HEAD.y, HEAD.w, HEAD.h); scales(P, hd, 20, 26, lambda u: sd, None, 1, .12, .62); im = P.im.crop(P.box(hd)); d = ImageDraw.Draw(im); h = lambda z, y: hpx(hd, z, y)
    top = Image.new('RGB', im.size, C(bk)); mask = Image.new('L', im.size, 0); md = ImageDraw.Draw(mask); md.polygon([h(-.2, .24), h(.44, .24), h(.4, .045), (h(.2, .062)), h(.1, .098), h(-.05, .1), h(-.2, .05)], fill=150); im.paste(top, (0, 0), mask.filter(ImageFilter.GaussianBlur(14)))
    d = ImageDraw.Draw(im); lo = Image.new('RGB', im.size, C(pl)); mask = Image.new('L', im.size, 0); md = ImageDraw.Draw(mask); md.polygon([h(-.2, -.075), h(0, -.1), h(.4, -.085), h(.44, -.2), h(-.2, -.2)], fill=200); im.paste(lo, (0, 0), mask.filter(ImageFilter.GaussianBlur(8))); d = ImageDraw.Draw(im)
    d.line([h(.38, -.03), h(.26, -.042), h(.1, -.046), h(-.02, -.055), h(-.08, -.03)], fill=C(bk * .35), width=9, joint='curve')
    x, y = h(.078, .066); d.ellipse([x - 40, y - 34, x + 40, y + 34], fill=C(bk * .35)); x, y = h(.335, .055); d.ellipse([x - 13, y - 9, x + 13, y + 9], fill=(18, 12, 10))
    for z in (.15, .2, .25): d.line([h(z, .055), h(z + .02, .02)], fill=C(bk * .6), width=5)
    P.put(hd, im); stripes(P, HORN, hexc(o.get('horn', '#6b5a43')), hexc(o.get('horn2', '#e6d6ae')), 9); stripes(P, CLAW, hexc('#8d8168'), hexc('#fbf3dc'), 0)
    im, d = P.layer(FIN); W, H = im.size; f0 = hexc(o.get('fin', o['belly'])); d.rectangle([0, 0, W, H], fill=C(f0))
    for i in range(9): d.line([(W / 2, 0), (i * W / 8, H)], fill=C(f0 * .6), width=7)
    P.put(FIN, P.shade(im, lambda u, v: 1.1 - .5 * v)); P.put(MOUTH, Image.new('RGB', (MOUTH.w * SS, MOUTH.h * SS), C(hexc(o.get('mouth', '#5a1210'))))); eye(P, EYE, hexc(o.get('eye', '#ffb21e')))
    im, d = P.layer(CLOTH); W, H = im.size; d.rectangle([0, 0, W, H], fill=(30, 80, 230))
    for y in (.1, .84): d.rectangle([0, H * y, W, H * (y + .07)], fill=(232, 190, 90))
    P.put(CLOTH, im); im, d = P.layer(SKIN); d.rectangle([0, 0, 9999, 9999], fill=C(bk * .8)); P.put(SKIN, P.shade(im, lambda u, v: 1.25 - .55 * u)); return P.done()

def spines(L, r, k=2, h=.07, rect=HORN):   # spikes along the back of a piece that runs along -z
    return [horn([(0, r * .8, -L * (i + .5) / k), (0, r + h * .6, -L * (i + .5) / k - h * .35), (0, r + h, -L * (i + .5) / k - h)], .02, 5, 4, rect) for i in range(k)]
def collar(z0, z1, r): return tube([(0, 0, z0), (0, 0, z0 + .004), (0, 0, (z0 + z1) / 2), (0, 0, z1 - .004), (0, 0, z1)], [(r[0] * k, r[1] * k, r[2] * k) for k in (1, 1.12, 1.17, 1.12, 1)], 14, CLOTH)

def dragon(id, o):
    B = Beast(id); necks = o.get('necks', 1); R = .15 * o.get('body', 1.)
    # chest (z -.2 .. .2)
    z = np.linspace(-.24, .24, 9); w = np.array([.86, .95, 1.02, 1.1, 1.14, 1.12, 1.02, .86, .66]) * R
    ch = [tube(np.stack([0 * z, 0 * z + np.linspace(0, .02, 9), z], 1)[::-1], np.stack([w, w * 1.05, w * 1.12], 1)[::-1], 14, tile=4)] + [move(m, (0, .01, .16)) for m in spines(.34, R * 1.1, 3, .085)]
    if o.get('legs', 1):
        for s in (1, -1): ch += [move(m if s > 0 else flip(m), (s * R * .85, -.05, .1), (-.35, 0, s * .28)) for m in leg(.95)]
    B.part('chest', ch); y0 = o.get('y', .62); B.node('chest', '', (0, y0, 0))
    # neck: pieces along +z, each turned up a little
    L, nr = .15, .115 * (1 if necks == 1 else .72) * o.get('body', 1.); K = o.get('neckn', 4); tp = .93
    zz = np.linspace(-.05, L + .045, 7); rr = nr * np.interp(zz, [0, L], [1, tp]); piece = [tube(np.stack([0 * zz, 0 * zz, zz], 1)[::-1], np.stack([rr, rr * 1.04, rr * 1.06], 1)[::-1], 12, tile=3)]
    piece += [(m[0] + V3(0, 0, L), m[1], m[2]) for m in spines(L, nr * .97, 2, .055)]; B.part('neck', piece)
    if o.get('collar', 1): B.part('neckc', piece + [collar(.02, .1, (nr * 1.03, nr * 1.07, nr * 1.09))])
    up, jaw, pv = dragon_head(o); hs = o.get('head', 1.) * (1 if necks == 1 else .82); B.part('head', up); B.part('jaw', jaw)
    fan = [(i - (necks - 1) / 2) for i in range(necks)]
    for i, f in enumerate(fan):
        a = '' if necks == 1 else 'abcde'[i]; pa = 'chest'; at = (f * R * (1.5 / max(1, necks - 1) if necks > 1 else 0), .035 - abs(f) * .015, .17); rx = o.get('rise', [-.75, -.42, -.05, .32]); yaw = -f * (.95 / max(1, necks - 1)) if necks > 1 else 0
        for k in range(K):
            n = 'n%d%s' % (k, a); B.node(n, pa, at, (rx[min(k, len(rx) - 1)] + abs(f) * (.16 if k == 0 else -.03), -yaw * (1.5 if k == 0 else -.25), 0), 1 if k == 0 else tp, 'neckc' if k == 1 and o.get('collar', 1) else 'neck'); pa = n; at = (0, 0, L)
        B.node('head' + a, pa, (0, .02, L + .07), (o.get('nod', .62), 0, 0), hs / tp ** (K - 1), 'head'); B.node('jaw' + a, 'head' + a, pv, (0, 0, 0), 1, 'jaw')
    # tail: one piece used again and again, each a little smaller
    TL, tr, tp2, TN = .19, R * .9, o.get('taper', .885), o.get('tailn', 12); zz = np.linspace(.05, -TL - .04, 7); rr = tr * np.interp(-zz, [0, TL], [1, tp2]); t = [tube(np.stack([0 * zz, 0 * zz, zz], 1), np.stack([rr, rr * 1.04, rr * 1.08], 1), 12, tile=3)] + spines(TL, tr, 2, .075); B.part('tail', t)
    sag = o.get('sag', [.1, .16, .1, 0, -.1, -.17, -.2, -.2, -.14, -.02, .1, .18]); pa, at = 'chest', (0, 0, -.2)
    for k in range(TN):
        n = 't%d' % k; g = 'tail'
        if k == 1 and o.get('legs', 1):
            g = 'hip'; B.part('hip', t + [q for s in (1, -1) for q in [move(m if s > 0 else flip(m), (s * tr * .8, -.03, -.06), (.25, 0, s * .3)) for m in leg(1.1, hind=True, r=.058)]])
        B.node(n, pa, at, (-sag[min(k, len(sag) - 1)], 0, 0), 1 if k == 0 else tp2, g); pa = n; at = (0, 0, -TL)
    zz = np.linspace(.05, -.5, 7); rr = tr * np.array([1.03, .94, .8, .64, .46, .26, .06]); e = [tube(np.stack([0 * zz, 0 * zz, zz], 1), np.stack([rr, rr, rr], 1), 10, tile=2)]; k = V3(0, 0, -.38); v = np.array([k + V3(0, 0, .12), k + V3(.36, .03, -.26), k + V3(.12, 0, -.28), k + V3(0, .05, -.86), k + V3(-.12, 0, -.28), k + V3(-.36, .03, -.26)]); e.append(sheet(v, np.array([[0, 2, 1], [0, 3, 2], [0, 4, 3], [0, 5, 4]]), FIN.at(np.array([.5, 0, .3, .5, .7, 1]), np.array([0, .9, .6, 1, .6, .9])), .008)); B.part('tip', e); B.node('tip', pa, at, (0, 0, 0), tp2)
    if o.get('wings', 1):
        arm, hand, E = skin_wing(o.get('span', 1.25)); B.part('wL', arm); B.part('xL', hand); B.part('wR', [flip(m) for m in arm]); B.part('xR', [flip(m) for m in hand])
        for s, q in ((1, 'L'), (-1, 'R')): B.node('w' + q, 'chest', (s * R * .7, R * .72, .05), (0, 0, s * .32)); B.node('x' + q, 'w' + q, (s * E[0], E[1], E[2]), (0, 0, s * -.16))
    B.write(dragon_paint(o), dict(h=round(y0 + .55, 2), fly=int(bool(o.get('fly', 1))), kind='dragon')); return B

# the serpents of the caves: a long body on the ground, the front third raised
def serpent(id, o): return dragon(id, dict(dict(legs=0, wings=0, fly=0, y=.17, neckn=5, tailn=14, taper=.92, rise=[-.95, -.42, .1, .5, .42], nod=.5, sag=[-.08, .02, .02, .02, .01, .01, 0, 0, 0], body=1.12, collar=0, ears=1, beard=0), **o))

# ---------- the great birds ----------
def feathers(P, R, rows, cols, col, rough=.12):
    im, d = P.layer(R); W, H = im.size; d.rectangle([0, 0, W, H], fill=C(col(.5) * .5)); cw, ch = W / cols, H / rows
    for r in range(rows + 1, -3, -1):
        for c in range(-1, cols + 1):
            x, y = (c + (.5 if r % 2 else 0) + .5) * cw, r * ch; b = col(min(1, max(0, x / W))) * P.rng.uniform(1 - rough, 1 + rough); w, h = cw * .56, ch * 1.7
            for f, g in ((1, .5), (.86, 1.0), (.55, 1.14)): d.polygon([(x - w * f, y - h * .3), (x + w * f, y - h * .3), (x + w * f * .85, y + h * .28 * f), (x, y + h * .62 * f), (x - w * f * .85, y + h * .28 * f)], fill=C(b * g))
            d.line([(x, y), (x, y + h * .5)], fill=C(b * .62), width=3)
    P.put(R, im)
QU = Rect(256, 0, 128, 256); CO = Rect(384, 0, 128, 256)   # one long quill; the small feathers over the arm in the owner's colour
def quill(a, b, w, bend=.02, n=5):   # a long feather from a to b
    a, b = V3(*a), V3(*b); d = b - a; s = unit(np.cross(V3(0, 1, 0), d)); g, uv = [], []
    for i in range(n + 1):
        t = i / n; p = mix(a, b, t) + V3(0, 1, 0) * bend * 4 * t * (1 - t); q = w * (.55 + .6 * t) if t < .8 else w * 1.03 * (1 - ((t - .8) / .2) ** 2 * .85)
        for k, u in ((-1, 0), (0, .5), (1, 1)): g.append(p + s * q * k + V3(0, 1, 0) * (.008 if k == 0 else 0)); uv.append((u, t))
    T = [t for i in range(n) for k in range(2) for t in ((i * 3 + k, i * 3 + k + 3, i * 3 + k + 1), (i * 3 + k + 1, i * 3 + k + 3, i * 3 + k + 4))]; uv = np.array(uv, float); return sheet(np.array(g), np.array(T), QU.at(uv[:, 0], uv[:, 1]), .0035)
def pad(pts, w, n=6):   # the feathered front of the wing: a flat cushion along the arm, w = (forward, back) reach per point
    p = curve(pts, n); wd = np.array([np.interp(np.linspace(0, len(w) - 1, n), np.arange(len(w)), [q[i] for q in w]) for i in (0, 1)]).T; V, U = [], []
    prof = [(1, 0), (.7, .032), (.1, .045), (-.45, .03), (-1, .004), (-.45, -.012), (.1, -.022), (.7, -.02), (1, 0)]
    for i in range(n):
        for k, (a, y) in enumerate(prof): V.append(p[i] + V3(0, y, a * (wd[i, 0] if a > 0 else wd[i, 1]))); U.append((1 - abs(1 - 2 * i / (n - 1)) * .999 if False else i / (n - 1), (1 - a) / 2))
    m = len(prof); T = [t for i in range(n - 1) for k in range(m - 1) for t in ((i * m + k, i * m + k + 1, (i + 1) * m + k), (i * m + k + 1, (i + 1) * m + k + 1, (i + 1) * m + k))]; U = np.array(U, float); return outward(np.array(V), np.array(T), CO.at(U[:, 0], U[:, 1]))
def eagle_head(o):
    up = [loft([(-.13, .07, .06, -.075), (-.05, .098, .105, -.085), (.03, .095, .108, -.08), (.09, .072, .082, -.06), (.12, .052, .062, -.045)], 12, .92)]
    bk = curve([(0, .03, .1), (0, .032, .17), (0, .004, .235), (0, -.062, .262)], 8); up.append(tube(bk, [(.046, .04, .04), (.042, .038, .036), (.037, .034, .03), (.031, .029, .026), (.025, .024, .021), (.018, .018, .016), (.011, .011, .01), (.003, .003, .003)], 9, CLAW, up=V3(0, 1, .3), v0=0, v1=.6))
    for s in (1, -1):
        up.append(move(ball((0, 0, 0), (.015, .022, .024)), (s * .079, .038, .062))); up.append(tube(curve([(s * .092, .072, -.01), (s * .094, .072, .05), (s * .066, .05, .105)], 5), [.008, .019, .02, .015, .005], 6, SKIN))
    for i in range(o.get('crest', 3)):
        k = i - (o.get('crest', 3) - 1) / 2; up.append(sheet(np.array([V3(k * .03 - .02, .085, -.04), V3(k * .03 + .02, .085, -.04), V3(k * .085, .2 - abs(k) * .02, -.2)]), np.array([[0, 1, 2]]), FIN.at(np.array([.2, .8, .5]), np.array([0, 0, 1])), .008))
    jaw = [tube(curve([(0, -.01, .07), (0, -.022, .14), (0, -.036, .2)], 5), [(.036, .012, .022), (.032, .01, .019), (.024, .008, .015), (.014, .006, .01), (.004, .003, .004)], 8, CLAW, v0=.1, v1=.7)]; pv = V3(0, -.01, .05); return up, [move(m, -pv) for m in jaw], pv
def bird_paint(o):
    P = Paint(hexc(o['side'])); bk, sd, br = hexc(o['back']), hexc(o['side']), hexc(o['breast']); feathers(P, BODY, 10, 7, lambda u: mix(bk, sd, u / .5) if u < .5 else mix(sd, br, (u - .5) / .5)); hc, hc2 = hexc(o['headc']), hexc(o['headc']) * .82
    feathers(P, HEAD, 20, 24, lambda u: mix(hc2, hc, min(1, u * 2))); im = P.im.crop(P.box(HEAD)); d = ImageDraw.Draw(im); h = lambda z, y: hpx(HEAD, z, y); x, y = h(.062, .038); d.ellipse([x - 36, y - 28, x + 44, y + 26], fill=C(hexc(o.get('mask', '#4a3520')))); P.put(HEAD, im)
    im, d = P.layer(QU); W, H = im.size; q0, q1, q2 = hexc(o['quill']), hexc(o['quill2']), hexc(o.get('tip', o['quill2']))
    for y in range(H): t = y / H; c = mix(q0, q1, t); c = q2 if t > .86 else c * (.62 if .78 < t < .86 or (t * 9) % 1 < .2 and t < .7 else 1); d.line([0, y, W, y], fill=C(c))
    for y in range(-60, H, 11): d.line([(W / 2, y), (0, y + 60)], fill=C(q0 * .7), width=2); d.line([(W / 2, y), (W, y + 60)], fill=C(q0 * .7), width=2)
    d.rectangle([W / 2 - 3, 0, W / 2 + 3, H], fill=C(mix(q0, hexc('#efe3c4'), .5))); P.put(QU, P.shade(im, lambda u, v: .72 + .5 * np.sin(np.pi * u)))
    blue = hexc('#1e50e6'); feathers(P, CO, 9, 5, lambda u: blue, .16); im = P.im.crop(P.box(CO)); d = ImageDraw.Draw(im); W, H = im.size
    for y in (.02, .93): d.rectangle([0, H * y, W, H * (y + .035)], fill=C(hexc(o.get('trim', '#d9a441'))))
    P.put(CO, im); stripes(P, HORN, hexc('#6b5a43'), hexc('#e6d6ae'), 0); stripes(P, CLAW, hexc(o.get('beak', '#f0a81c')), hexc(o.get('beak2', '#3a2a18')), 0); im, d = P.layer(FIN); W, H = im.size; f = hexc(o.get('fin', o['headc'])); d.rectangle([0, 0, W, H], fill=C(f)); d.line([(W / 2, 0), (W / 2, H)], fill=C(f * .6), width=10); P.put(FIN, P.shade(im, lambda u, v: 1.1 - .4 * v))
    P.put(MOUTH, Image.new('RGB', (MOUTH.w * SS, MOUTH.h * SS), (90, 24, 20))); eye(P, EYE, hexc(o.get('eye', '#ffb21e'))); im, d = P.layer(CLOTH); W, H = im.size; d.rectangle([0, 0, W, H], fill=(30, 80, 230))
    for y in (.08, .84): d.rectangle([0, H * y, W, H * (y + .08)], fill=(232, 190, 90))
    P.put(CLOTH, im); im, d = P.layer(SKIN); d.rectangle([0, 0, 9999, 9999], fill=C(hc * .8)); P.put(SKIN, im); return P.done()
def bird(id, o):
    B = Beast(id); H2 = o.get('heads', 1); y0 = .62; z = np.linspace(-.3, .27, 10); w = np.array([.3, .52, .72, .86, .97, 1.03, 1.02, .92, .72, .42]) * .175
    b = [tube(np.stack([0 * z, np.interp(z, [-.3, 0, .27], [-.03, 0, .055]), z], 1)[::-1], np.stack([w, w * .95, w * 1.12], 1)[::-1], 14, tile=3, cap=(True, True))]
    v = []; uv = []   # the shield on the breast
    for i in range(7):
        for j in range(7):
            x, y = (j / 6 - .5) * 2, i / 6; hw = .13 * (1 if y < .55 else 1 - ((y - .55) / .45) ** 1.7 * .97); a = x * hw / .16; v.append((math.sin(a) * .2, .05 - y * .225, .3 - (1 - math.cos(a)) * .2 - y * .045 - max(0, y - .45) * .1)); uv.append((x / 2 + .5, y))
    uv = np.array(uv); q = np.array([i * 7 + j for i in range(6) for j in range(6)]); T = np.concatenate([np.stack([q, q + 7, q + 1], 1), np.stack([q + 1, q + 7, q + 8], 1)]); b.append(sheet(np.array(v), T, CLOTH.at(uv[:, 0], uv[:, 1]), .012))
    for s in (1, -1):   # feathered thighs, golden shanks and talons, drawn up under him
        h = V3(s * .085, -.1, -.03); k = h + V3(s * .02, -.13, .05); a = k + V3(0, -.13, .02); b.append(tube(curve([h + V3(0, .05, 0), h, k], 5), [.07, .08, .072, .052, .03], 9)); b.append(tube([k + V3(0, .03, 0), a], [.024, .02], 7, CLAW, v0=0, v1=.15))
        for x, l in ((-.035, .1), (0, .12), (.035, .1)): b.append(horn([a, a + V3(x, -.012, l * .5), a + V3(x * 1.7, -.02, l), a + V3(x * 1.8, -.075, l * 1.25)], .019, 6, 7, CLAW))
        b.append(horn([a, a + V3(0, -.01, -.06), a + V3(0, -.06, -.1)], .017, 6, 5, CLAW))
    TF = o.get('tailf', 7); tl = o.get('taill', .46)
    B.part('body', b); B.node('body', '', (0, y0, 0)); B.part('fan', [quill((0, .0, 0), (math.sin(t) * tl, -.02 - abs(t) * .05, -math.cos(t) * tl * (1 - abs(t) * .12)), .042 * 7 / TF * (tl / .46) ** .3, .015) for t in np.linspace(-.62, .62, TF)]); B.node('fan', 'body', (0, -.01, -.25), (.12, 0, 0))
    zz = np.linspace(-.04, .15, 6); rr = np.interp(zz, [-.04, .02, .15], [.095, .093, .073]) * (1 if H2 == 1 else .86); B.part('neck', [tube(np.stack([0 * zz, 0 * zz, zz], 1)[::-1], np.stack([rr, rr, rr], 1)[::-1], 11, HEAD, uvf=lambda V: HEAD.at(.12 + .2 * np.abs(np.arctan2(V[..., 0], V[..., 1])) / math.pi, .62 + .3 * (.15 - V[..., 2]) / .19))]); up, jaw, pv = eagle_head(o); B.part('head', up); B.part('jaw', jaw)
    for i in range(H2):
        a = '' if H2 == 1 else 'ab'[i]; s = 0 if H2 == 1 else (1, -1)[i]; pa = B.node('n0' + a, 'body', (s * .062, .06, .19), (-.85, s * .62, 0), 1, 'neck'); pa = B.node('n1' + a, pa, (0, 0, .11), (.05, s * -.12, 0), .95, 'neck'); B.node('head' + a, pa, (0, .012, .17), (.78, s * -.1, 0), 1.06, 'head'); B.node('jaw' + a, 'head' + a, pv, (0, 0, 0), 1, 'jaw')
    # wings: the arm with its cushion of small feathers, the long feathers under it; the hand with the fingers of the wing
    k = o.get('span', 1.2); E = V3(.42, .1, .05) * k; arm = [pad([(0, 0, 0), E * .5 + V3(0, .02, .03), E], [(.07, .13), (.09, .16), (.07, .13)])]; hand = [pad([(0, 0, 0), V3(.17, .01, .035) * k, V3(.36, -.01, .0) * k], [(.07, .13), (.06, .11), (.015, .03)])]
    for i in range(6): t = (i + .4) / 6; p = E * t; arm.append(quill(p + V3(0, .0, -.04), p + V3(.05 * t, -.03, -.36 - .05 * t) * V3(1, 1, k), .046 * k, .012))
    for i in range(8): t = i / 7; p = mix(V3(.02, 0, -.02), V3(.34, -.005, 0), t) * k; an = mix(.1, 1.35, t ** .9); l = (.4 + .16 * math.sin(math.pi * min(1, t * 1.15))) * k; hand.append(quill(p, p + V3(math.sin(an) * l, -.02 - .03 * t, -math.cos(an) * l), .04 * k, .02))
    B.part('wL', arm); B.part('xL', hand); B.part('wR', [flip(m) for m in arm]); B.part('xR', [flip(m) for m in hand])
    for s, q in ((1, 'L'), (-1, 'R')): B.node('w' + q, 'body', (s * .11, .1, .08), (0, 0, s * .26)); B.node('x' + q, 'w' + q, (s * E[0], E[1], E[2]), (0, 0, s * -.2))
    B.write(bird_paint(o), dict(h=1.15, fly=1, kind='bird')); return B

# ---------- the serpents' cave (5 x 5 tiles; 1 unit = 1 tile, its mouth looks to +z) ----------
def rock(c, r, seed, n=9, m=7, rough=.2, rect=BODY):   # a boulder with flat faces
    g = np.random.default_rng(seed); a = np.linspace(0, math.pi, m); b = np.linspace(0, 2 * math.pi, n + 1)[:-1]; off = g.uniform(-1, 1, 3); dirs = np.array([[math.sin(q) * math.cos(w + (.3 if i % 2 else 0)), math.cos(q), math.sin(q) * math.sin(w + (.3 if i % 2 else 0))] for i, q in enumerate(a) for w in b])
    k = 1 + rough * (np.sin(dirs @ g.uniform(2, 4, 3) + off[0] * 3) * .6 + np.sin(dirs @ g.uniform(-5, 5, 3) + off[1] * 3) * .5 + g.uniform(-.35, .35, len(dirs))); k[:n] = k[0]; k[-n:] = k[-1]; V = dirs * k[:, None] * np.array(r); T = []
    for i in range(m - 1):
        for j in range(n): p, q = i * n + j, i * n + (j + 1) % n; T += [(p, q, p + n), (q, q + n, p + n)]
    V, T, _ = outward(V, np.array(T), None); V = V + V3(*c); F = V[T].reshape(-1, 3); fn = unit(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])); ax = np.argmax(np.abs(fn), 1); uv = np.zeros((len(F), 2)); o = np.array([(2, 1), (0, 2), (0, 1)])[np.repeat(ax, 3)]
    uv[:, 0] = F[np.arange(len(F)), o[:, 0]]; uv[:, 1] = F[np.arange(len(F)), o[:, 1]]; mn = uv.reshape(-1, 3, 2).min(1); uv = uv - np.repeat(np.floor(mn / 1.6) * 1.6, 3, 0); uv = np.clip(uv / 3.0, 0, 1)
    F2 = F + np.repeat(fn, 3, 0) * 1e-3   # (faces a hair apart: every one keeps its own flat light)
    return F2, np.arange(len(F2)).reshape(-1, 3), rect.at(uv[:, 0], 1 - uv[:, 1])
def slab(c, r, rect, turn=(0, 0, 0), top=1.):   # a worked stone: a box, its front showing the whole picture
    V, T, U = [], [], []
    for ax, sg in ((2, 1), (2, -1), (0, 1), (0, -1), (1, 1), (1, -1)):
        u, v = [(1, 2), (0, 2), (0, 1)][ax]; q = np.zeros((4, 3)); q[:, ax] = sg * r[ax]; q[:, u] = np.array([-1, 1, 1, -1]) * r[u]; q[:, v] = np.array([-1, -1, 1, 1]) * r[v]; q[:, [0, 2]] *= np.where(q[:, 1:2] > 0, top, 1); b = len(V) * 4; V.append(q); n = np.cross(q[1] - q[0], q[2] - q[0]); T += [(b, b + 1, b + 2), (b, b + 2, b + 3)] if n[ax] * sg > 0 else [(b, b + 2, b + 1), (b, b + 3, b + 2)]
        w = {2: q[:, 0] / r[0] * sg, 0: -q[:, 2] / r[2] * sg, 1: q[:, 0] / r[0]}[ax] / 2 + .5; h = (q[:, 1] / r[1] if ax != 1 else q[:, 2] / r[2]) / 2 + .5; U.append(rect.at(w, 1 - h if ax != 1 else h * .1))
    return move((np.concatenate(V), np.array(T), np.concatenate(U)), c, turn)
def balbal(c, h, turn, k=0):   # a warrior of stone, a cup in both hands before him
    m = [tube([(0, y * h, z * h) for y, z in ((0, 0), (.3, .01), (.52, .02), (.64, .0), (.68, 0))], [(.17 * h, .12 * h, .12 * h), (.175 * h, .12 * h, .13 * h), (.18 * h, .12 * h, .14 * h), (.15 * h, .1 * h, .1 * h), (.07 * h, .06 * h, .06 * h)], 8, STONE, up=V3(0, 0, -1), cap=(False, True)),
         tube([(0, y * h, z * h) for y, z in ((.64, 0), (.72, .012), (.84, .01), (.95, 0), (1., 0))], [(.075 * h, .07 * h, .07 * h), (.1 * h, .08 * h, .09 * h), (.105 * h, .09 * h, .09 * h), (.08 * h, .08 * h, .07 * h), (.02 * h, .02 * h, .02 * h)], 8, FACE, up=V3(0, 0, -1))]
    for s in (1, -1): m.append(tube(curve([(s * .16 * h, .58 * h, 0), (s * .19 * h, .42 * h, .06 * h), (s * .03 * h, .38 * h, .17 * h)], 5), [.045 * h, .045 * h, .04 * h, .034 * h, .03 * h], 6, SKIN))
    m.append(tube([(0, .36 * h, .17 * h), (0, .46 * h, .17 * h)], [.035 * h, .05 * h], 6, SKIN, cap=(False, True), up=V3(0, 0, -1))); return [move(q, c, turn) for q in m]
STONE, FACE, GLOW = Rect(0, 256, 128, 128), Rect(128, 256, 128, 128), Rect(256, 256, 64, 64)
PORTAL, DARK, GOLD = Rect(256, 0, 128, 256), Rect(0, 384, 64, 64), Rect(64, 384, 64, 64)
LINT = Rect(384, 0, 128, 128)
def cave(id, o):
    B = Beast(id); m = []; k = o.get('seed', 0); h = o.get('high', 1.); Z = 1 / 1.75   # (stored smaller: the file holds +-2.04; CAVE_S in src/render/entities.js sets it back)
    small = lambda parts: [(q[0] * Z,) + tuple(q[1:]) for q in parts]
    for i, (x, y, z, a, b, c) in enumerate(((-1.55, .5, .7, .85, 1.25, .95), (1.55, .5, .7, .85, 1.3, .95), (-1.75, .4, -.6, .9, 1.35, 1.), (1.75, .45, -.6, .9, 1.4, 1.), (0, .7, -1.35, 1.7, 1.7, 1.05), (-.95, 1.5, -.35, 1.05, 1.0, 1.1), (.95, 1.55, -.35, 1.05, 1.05, 1.1), (0, 2.25, -.65, 1.0, .75, 1.), (-2.15, .1, .35, .5, .55, .6), (2.2, .1, .1, .5, .6, .6), (-2., .1, -1.7, .7, .7, .6), (1.95, .1, -1.75, .7, .75, .6), (.0, 2.02, .42, .95, .4, .5), (-1.2, 1.55, .75, .5, .5, .45), (1.25, 1.6, .7, .5, .5, .45))): m.append(rock((x, y * h, z), (a, b * h, c), 11 + i + k * 40, 9 if a > .8 else 7, 7 if a > .8 else 5))
    m.append(tube([(0, .72, -.75), (0, .74, .1), (0, .76, .82)], [(.5, .7, .8), (.72, .8, .85), (.86, .92, .9)], 10, DARK, cap=(True, False))); V, T, U = m[-1]; m[-1] = (V, T[:, ::-1], U)   # the dark way down (seen from inside)
    fl = np.array([(-.78, .1, .98), (.78, .1, .98), (.86, .1, -.2), (-.86, .1, -.2), (-.8, 1.5, -.55), (.8, 1.5, -.55)]); m.append((fl, np.array([(0, 1, 2), (0, 2, 3), (3, 2, 5), (3, 5, 4)]), DARK.at(np.full(6, .5), np.array([.35, .35, .02, .02, 0, 0]))))   # its floor and its end, in the dark
    for s in (1, -1): m.append(slab((s * .98, .78 * h, .98), (.2, .85 * h, .2), PORTAL, (.0, s * -.12, s * .05), .88)); m += balbal((s * 1.75, 0, 1.75), 1.12 if s > 0 else .98, (0, s * -.25, s * .05)); m += [tube([(s * 1.02, 0, 1.62), (s * 1.02, .42, 1.62), (s * 1.02, .5, 1.62), (s * 1.02, .6, 1.62)], [.1, .07, .15, .17], 7, GOLD, cap=(False, False)), ball((s * 1.02, .63, 1.62), (.14, .13, .14), GLOW, 7, 5)]
    m.append(slab((0, 1.72 * h, 1.0), (1.3, .2, .26), LINT, (.04, 0, .02)))
    for s in (1, -1): m.append(horn([(s * 1.2, 1.8 * h, 1.02), (s * 1.62, 1.95 * h, 1.05), (s * 1.72, 2.4 * h, 1.02)], .12, 6, 7, HORN))
    g = np.random.default_rng(5 + k)
    for i in range(9): a = g.uniform(-1, 1) * .75; m.append(ball((a, .03 + g.uniform(0, .08), .45 + g.uniform(0, .5)), (.11, .07, .11), GOLD, 6, 4))   # the hoard behind the threshold
    for i in range(5):   # old bones on the yard
        x, z, a = g.uniform(-1.6, 1.6), g.uniform(1.5, 2.3), g.uniform(0, 3); d = V3(math.cos(a), 0, math.sin(a)) * .17; c = V3(x, .035, z); m.append(tube([c - d * 1.1, c - d * .8, c, c + d * .8, c + d * 1.1], [.045, .025, .02, .025, .045], 5, HORN, v0=.8, v1=1, cap=(True, True)))
    sk = V3(-.62, .1, 1.95); m += [ball(sk, (.13, .11, .16), CLAW, 7, 5), ball(sk + V3(.05, .02, .13), (.032, .035, .03), DARK, 5, 4), ball(sk + V3(-.05, .02, .13), (.032, .035, .03), DARK, 5, 4)]
    B.part('cave', small(m)); B.node('cave'); fl = [tube([(0, 0, 0), (0, 1.75, 0)], [.045, .035], 6, HORN, up=V3(0, 0, -1)), ball((0, 1.8, 0), (.08, .1, .08), GOLD, 6, 5)]; B.part('pole', small(fl)); B.node('pole', '', (-.02 * Z, 2.75 * h * Z, -.55 * Z), (0, 0, .0))
    u, v = np.meshgrid(np.linspace(0, 1, 7), np.linspace(0, 1, 4)); P = np.stack([u * 1.35, 1.62 - v * .72 * (1 - .12 * u) - u * .06, .06 * np.sin(u * 7) * u], -1).reshape(-1, 3); P[:, 0] -= np.where((u.ravel() > .99) & (abs(v.ravel() - .5) < .2), .28, 0); q = np.array([i * 7 + j for i in range(3) for j in range(6)]); B.part('flag', small([sheet(P, np.concatenate([np.stack([q, q + 7, q + 1], 1), np.stack([q + 1, q + 7, q + 8], 1)]), CLOTH.at(u.ravel(), v.ravel()), .012)])); B.node('flag', 'pole')
    B.write(cave_paint(o), dict(h=2.6, fly=0, kind='cave')); return B
def cave_paint(o):
    P = Paint((70, 74, 80)); st, sh = hexc(o['stone']), hexc(o['dark']); im, d = P.layer(BODY); W, H = im.size; d.rectangle([0, 0, W, H], fill=C(st)); g = P.rng
    for i in range(420): x, y, r = g.uniform(0, W), g.uniform(0, H), g.uniform(6, 46); d.ellipse([x - r, y - r * .5, x + r, y + r * .5], fill=C(mix(st, sh, g.uniform(-.25, .75))))
    im = im.filter(ImageFilter.GaussianBlur(5)); d = ImageDraw.Draw(im)
    for i in range(26):   # cracks and layers
        x, y = g.uniform(0, W), g.uniform(0, H); q = [(x, y)]
        for j in range(6): x += g.uniform(8, 34); y += g.uniform(-13, 13); q.append((x, y))
        d.line(q, fill=C(sh * .7), width=3); d.line([(a, b + 4) for a, b in q], fill=C(st * 1.25), width=2)
    for i in range(34): x, y, r = g.uniform(0, W), g.uniform(0, H), g.uniform(4, 16); d.ellipse([x - r, y - r * .6, x + r, y + r * .6], fill=C(mix(st, hexc(o['moss']), g.uniform(.3, .8))))   # lichen
    P.put(BODY, im.filter(ImageFilter.GaussianBlur(1)))
    def worked(R, base):
        im, d = P.layer(R); W, H = im.size; d.rectangle([0, 0, W, H], fill=C(base))
        for i in range(160): x, y, r = g.uniform(0, W), g.uniform(0, H), g.uniform(3, 14); d.ellipse([x - r, y - r, x + r, y + r], fill=C(base * g.uniform(.84, 1.12)))
        im = im.filter(ImageFilter.GaussianBlur(2)); return im, ImageDraw.Draw(im), W, H
    cut = lambda d, q, w, c=st: (d.line([(x + 2, y + 3) for x, y in q], fill=C(c * 1.35), width=w, joint='curve'), d.line(q, fill=C(sh * .55), width=w, joint='curve'))
    b = st * 1.12; im, d, W, H = worked(PORTAL, b); d.rectangle([10, 10, W - 10, H - 10], outline=C(sh * .6), width=5); pt = [(W / 2 + math.sin(i / 60 * math.pi * 5) * W * .24, H * (.1 + .78 * i / 60)) for i in range(61)]; cut(d, pt, 20)   # the serpent winds up the post
    for x, y in pt[::3]: d.ellipse([x - 4, y - 4, x + 4, y + 4], fill=C(b * 1.2))
    x, y = pt[0]; d.polygon([(x - 22, y + 6), (x, y - 26), (x + 22, y + 6), (x, y + 18)], fill=C(sh * .5)); d.ellipse([x - 7, y - 8, x + 7, y + 6], fill=C(hexc(o['glow']))); P.put(PORTAL, im)
    im, d, W, H = worked(LINT, b); d.rectangle([4, H * .12, W - 4, H * .88], outline=C(sh * .6), width=6); cx, cy = W / 2, H / 2   # ram's horns and tamga marks along the beam
    for s in (1, -1):
        cut(d, [(cx, cy + 30)] + [(cx + s * (22 + 34 * math.sin(t)), cy + 4 - 30 * math.cos(t) * (1 - t * .1)) for t in np.linspace(-.9, 3.6, 16)], 9); cut(d, [(cx + s * 88, cy - 30), (cx + s * 88, cy + 30)], 8); cut(d, [(cx + s * 72, cy - 10), (cx + s * 104, cy - 10)], 8); cut(d, [(cx + s * 118 - 10, cy + 28), (cx + s * 118 - 4 * s, cy - 26)], 7)
    P.put(LINT, im); im, d, W, H = worked(STONE, st * 1.05); d.rectangle([0, H * .52, W, H * .6], fill=C(sh * .75)); [d.rectangle([x, H * .53, x + 10, H * .59], fill=C(st * 1.3)) for x in range(6, W, 26)]; P.put(STONE, im)
    im, d, W, H = worked(FACE, st * 1.1); d.rectangle([0, 0, W, H], outline=None)   # (u: 0 the back of the head, 1 the face; v: from the chin up)
    x = W; d.line([(x - 46, H * .56), (x - 12, H * .5)], fill=C(sh * .5), width=10); d.ellipse([x - 40, H * .42, x - 16, H * .5], fill=C(sh * .55)); d.line([(x, H * .28), (x - 34, H * .22)], fill=C(sh * .5), width=9); d.line([(x, H * .36), (x, H * .54)], fill=C(st * 1.4), width=14); P.put(FACE, im)
    im, d, W, H = worked(SKIN, st * 1.02); P.put(SKIN, im); stripes(P, HORN, hexc('#8d8168'), hexc('#efe3c4'), 7, .8); stripes(P, CLAW, hexc('#cfc4a4'), hexc('#f4ead0'), 0)
    im, d = P.layer(DARK); W, H = im.size
    for y in range(H): d.line([0, y, W, y], fill=C(mix(V3(3, 5, 9), sh * .55, (y / H) ** 1.6)))
    P.put(DARK, im); im, d = P.layer(GOLD); W, H = im.size; d.rectangle([0, 0, W, H], fill=(176, 118, 34)); [d.ellipse([q[0] - 9, q[1] - 9, q[0] + 9, q[1] + 9], fill=C(V3(236, 180, 70) * q[2]), outline=(110, 68, 16), width=2) for q in zip(g.uniform(0, W, 90), g.uniform(0, H, 90), g.uniform(.7, 1.15, 90))]; P.put(GOLD, im)
    im, d = P.layer(GLOW); W, H = im.size; gl = hexc(o['glow'])
    for y in range(H): d.line([0, y, W, y], fill=C(mix(V3(255, 246, 200), gl, abs(y / H - .4) * 1.7)))
    P.put(GLOW, im); im, d = P.layer(CLOTH); W, H = im.size; d.rectangle([0, 0, W, H], fill=(30, 80, 230))
    for y in (.05, .87): d.rectangle([0, H * y, W, H * (y + .07)], fill=(232, 190, 90))
    P.put(CLOTH, im); return P.done()

BEASTS = {
    'magara': (cave, dict(stone='#8b8a80', dark='#4a4d50', moss='#6d7f42', glow='#ff9a2a')),
    'magara2': (cave, dict(stone='#6f6a78', dark='#33303e', moss='#7a4a6a', glow='#c04cff', seed=1, high=1.12)),
    'evren': (dragon, dict(back='#0f4a4a', side='#1f8f7c', belly='#e0b45c', fin='#e0a24a', horns='back')),
    'tugrul': (bird, dict(heads=2, back='#4a2d17', side='#7a4c26', breast='#c08a4a', headc='#f3ead6', quill='#6b4322', quill2='#2f1c10', tip='#ead9b4', fin='#e2ad3f')),
    'abra': (serpent, dict(back='#16301f', side='#3f7a3a', belly='#d9c17a', fin='#a8862f', horns='small', whiskers=0, eye='#ffd23a', fat=1.12)),
    'yutpa': (serpent, dict(back='#1c1326', side='#5b2f6e', belly='#c9a0a8', fin='#b0304a', horns='ram', whiskers=1, eye='#ff5a2a', fat=1.2, head=1.12, horn='#3a2a2e', horn2='#cdb9a0')),
    'bizans-evren': (dragon, dict(necks=5, back='#23382a', side='#57794a', belly='#dccb8a', fin='#c8693a', horns='small', whiskers=0, crest=0, wings=0, fly=0, y=.5, body=1.25, collar=1, beard=0)),
    'cin-evren': (dragon, dict(back='#7d1a16', side='#c9342a', belly='#f0c65a', fin='#f0a02c', horns='antler', horn='#8a6a34', horn2='#f1dca0', tailn=11)),
    'mogol-evren': (dragon, dict(back='#28324a', side='#5b7391', belly='#d9e2e6', fin='#8fd0e8', horns='antler', eye='#8fe8ff', tailn=11, horn='#4a4f5c', horn2='#e8edf0')),
    'sasani-evren': (dragon, dict(necks=3, back='#1d1a1c', side='#4a3a3a', belly='#b8492e', fin='#d8702a', horns='back', whiskers=0, eye='#ff6a1a', horn='#2c2624', horn2='#c2a98a')),
    'viking-evren': (dragon, dict(back='#1a2530', side='#3d5566', belly='#9fb6bd', fin='#5f8ea0', horns='ram', whiskers=0, eye='#7ff0ff', horn='#4d5358', horn2='#e4ecec')),
    'mogol-tugrul': (bird, dict(heads=1, back='#5a2a14', side='#a4562a', breast='#e2b05e', headc='#e9c77a', quill='#8a3d1c', quill2='#3a1a10', tip='#f2cf7a', fin='#c8342a', crest=5)),
    'sasani-tugrul': (bird, dict(heads=1, back='#7a1f3a', side='#c8552f', breast='#f0b84a', headc='#f3a53a', quill='#1f8f8a', quill2='#6a2a7a', tip='#ffd45a', fin='#2aa0a8', crest=5, tailf=9, taill=.72, mask='#6a1f2a')),
    'viking-tugrul': (bird, dict(heads=1, back='#5d7284', side='#a9bccb', breast='#eef4f7', headc='#f6fafc', quill='#8ea6b8', quill2='#33475a', tip='#ffffff', fin='#cfe4ee', eye='#7fe6ff', beak='#c9b26a', mask='#46586a', crest=4)),
}
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for id in IDS or list(BEASTS): f, o = BEASTS[id]; f(id, o)
