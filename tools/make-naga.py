# Ötüken - the snake soldier (owner 2026-12-25: "10 tane yılan adam asker ... sürünerek hareket etmeli"): the chest, head and
# arms of the Baltacı, his skin turned to scales, a cobra's hood behind the head, claws and fangs instead of a weapon, and from the waist down a snake.
#   python tools/make-naga.py <out dir>      yilan.bin / yilan.webp    (numpy and Pillow only)
# Axes and units as in make-units.py (a man is 1.26 high). The tail lies straight back along -z in the file, one bone every SEG
# (b0 .. b17); torso > head, armL, armR. src/render/serpent.js (animNaga) lays the tail along the way he has gone.
import sys, os, json, struct
import numpy as np
from PIL import Image
OUT = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(HERE, '..', 'assets', 'models', 'units', 'heavyinf')
L, NB = 3.4, 18; SEG = L / (NB - 1); TW, TH = 1024, 512
snake = open(os.path.join(HERE, 'make-snake.py'), encoding='utf8').read(); S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
I = lambda x, p: np.interp(x, [q[0] for q in p], [q[1] for q in p]); mixc = lambda a, b, k: a * (1 - k[..., None]) + np.asarray(b, float) * k[..., None]
exec(snake[snake.index('def scales('):snake.index('def picture(')])   # (scales, cloud, hide: the same skin as the great serpents')
rad = lambda s: I(s, [(0, .125), (.25, .145), (.6, .15), (1.1, .145), (1.8, .115), (2.5, .072), (3.1, .034), (3.4, .008)])
C = dict(back=(.20, .36, .25), dark=(.07, .15, .12), rim=(.80, .68, .30), flank=(.36, .50, .33), belly=(.86, .79, .55)); BLUE = np.array((.04, .33, .74))
V, N, UV, W, F = [], [], [], [], []; BONES = [(f'b{i}', '', (0, 0, -i * SEG)) for i in range(NB)]
raw = open(SRC + '.bin', 'rb').read(); k = struct.unpack('<I', raw[:4])[0]; H = json.loads(raw[4:4 + k]); o = 4 + k; PART = {q['n']: q for q in H['parts']}
hip = np.array(PART['torso']['p']); hand = np.array(H['hand'])
BONES += [('torso', '', tuple(hip))] + [(n, 'torso', tuple(PART[n]['p'])) for n in ('head', 'armL', 'armR')]
IDX = {b[0]: i for i, b in enumerate(BONES)}; AT = {'torso': hip, **{n: hip + PART[n]['p'] for n in ('head', 'armL', 'armR')}}
def add(p, uv, w): V.append(tuple(p)); UV.append(uv); W.append(w); return len(V) - 1
# the man above the waist, as he is in his own file (his picture: the left half of ours)
for q in H['parts']:
    P = np.frombuffer(raw, '<i2', q['v'] * 3, o).reshape(-1, 3) / H['s']; o += q['v'] * 6; n8 = np.frombuffer(raw, 'i1', q['v'] * 3, o).reshape(-1, 3) / 127; o += q['v'] * 3; o += o & 1
    U = np.frombuffer(raw, '<u2', q['v'] * 2, o).reshape(-1, 2) / 65535; o += q['v'] * 4; T = np.frombuffer(raw, '<u2', q['t'] * 3, o).reshape(-1, 3); o += q['t'] * 6
    if q['n'].startswith('leg'): continue
    k0 = len(V); big = 1.12 if q['n'].startswith('arm') else 1
    for p, u in zip(P, U): add(AT[q['n']] + p * (big, 1, big), (u[0] / 2, 1 - u[1]), {q['n']: 1.})
    N += [tuple(x) for x in n8]; F += [tuple(int(j) + k0 for j in t) for t in T]
MAN = len(V)
def skin(rows, mid, out=1):   # a net of points; every face looks away from mid(point)
    for a, b in zip(rows, rows[1:]):
        for j in range(len(a) - 1):
            for f in ((a[j], b[j], b[j + 1]), (a[j], b[j + 1], a[j + 1])):
                p, q, r = (np.array(V[i]) for i in f); m = (p + q + r) / 3; F.append(f if np.dot(np.cross(q - p, r - p), m - mid(m)) * out > 0 else (f[0], f[2], f[1]))
def bw(s): u = min(NB - 1.001, max(0, s / SEG)); i = int(u); return {f'b{i}': 1 - (u - i), f'b{i + 1}': u - i}
# the tail: both sides share the picture's right half, in two strips one above the other
HALF, HL = 8, L / 2
for side in (1, -1):
    for c in range(2):
        rows = []
        for s in np.linspace(c * HL, (c + 1) * HL, 19):
            r = float(rad(s)); rows.append([add((side * np.sin(a) * r * 1.12, np.cos(a) * r * (.84 if np.cos(a) < 0 else 1), -s), (.5 + .5 * (.004 + .992 * (s - c * HL) / HL), (c + .012 + .976 * a / np.pi) * .30), bw(s)) for a in np.linspace(0, np.pi, HALF + 1)])
        skin(rows, lambda m: np.array((0, 0, m[2])))
X = lambda x, y, w, h: (.5 + x / 512 * .5, y / 512, w / 1024, h / 512)   # a patch of the right half, in its pixels from the left top
HOOD, HOODF, CLOTH, CLAW = X(4, 316, 180, 190), X(190, 316, 180, 190), X(376, 316, 90, 150), X(472, 316, 36, 150)
puv = lambda P, u, v: (P[0] + P[2] * u, P[1] + P[3] * v)
# the hood: a wide leaf from the crown to the shoulders, its edges forward, seen from both sides
hp = AT['head']
for face, P in ((-1, HOOD), (1, HOODF)):
    rows = []
    for t in np.linspace(0, 1, 11):
        w = float(I(t, [(0, .05), (.12, .13), (.35, .225), (.55, .235), (.8, .165), (1, .10)])); y = .215 - .40 * t; z = -.075 - .055 * np.sin(np.pi * min(1, t * 1.05)) + face * .009
        rows.append([add(hp + (u * w, y - .03 * u * u, z + .10 * u * u * w / .235), puv(P, .5 + .5 * u * w / .24, t), {'head': 1 - .8 * float(S(.45, 1, t)), 'torso': .8 * float(S(.45, 1, t))}) for u in np.linspace(-1, 1, 11)])
    skin(rows, lambda m, f=face: m - np.array((0, 0, f)))
# the cloth over the hips, in the owner's colour: it hides where the man ends
rows = []
for t in np.linspace(0, 1, 6):
    rx, rz = .138 + .06 * t, .118 + .085 * t; rows.append([add((np.sin(a) * rx * (1 + .05 * t * np.cos(a * 7)), hip[1] + .035 - (.17 + .11 * (.5 + .5 * np.cos(2 * a))) * t, np.cos(a) * rz * (1 + .05 * t * np.cos(a * 7)) - .005), puv(CLOTH, j / 20, t), {'torso': 1.}) for j, a in enumerate(np.linspace(0, 2 * np.pi, 21))])
CLO = len(V); skin(rows, lambda m: np.array((0, m[1], 0)))
# (owner 2026-12-25: "kılıçlı olmasın", "direkt kendisi silahsız saldırsın") no weapon: long claws on both hands, two fangs
def spike(at, d, r, ln, bone, n=5):
    d = np.array(d, float); d /= np.linalg.norm(d); x = np.cross(d, (1, .2, .1)); x /= np.linalg.norm(x); y = np.cross(d, x); c = AT[bone] + at; bend = np.array((0, 0, .22 * ln)); k0 = len(V)
    rows = [[add(c + d * ln * q + bend * q * q + (x * np.cos(a) + y * np.sin(a)) * r * (1 - q) ** .8, puv(CLAW, j / n, q), {bone: 1.}) for j, a in enumerate(np.linspace(0, 2 * np.pi, n + 1))] for q in (0, .45, .8, 1)]
    skin(rows, lambda m: c + d * ln * float(np.clip((m - c) @ d / ln, 0, 1)) + bend * float(np.clip((m - c) @ d / ln, 0, 1)) ** 2)
for side, bone in ((-1, 'armR'), (1, 'armL')):
    for k in range(4): spike((side * .036 + (k - 1.5) * .021, hand[1] - .028, hand[2] + .018 - .010 * abs(k - 1.5)), ((k - 1.5) * .10, -1, .30), .0125, .115, bone)
for side in (-1, 1): spike((side * .015, .030, .096), (0, -1, .10), .0055, .038, 'head', 4)

# ---------- the picture ----------
rng = np.random.default_rng(7); im = np.zeros((TH, TW, 3)); man = np.asarray(Image.open(SRC + '.webp').convert('RGB').resize((512, 512), Image.LANCZOS), float) / 255
yy, xx = np.mgrid[0:512, 0:512] + .5; r, g, b = man[..., 0], man[..., 1], man[..., 2]; lum = man @ (.3, .59, .11)
flesh = S(.17, .27, r - b) * S(.44, .56, r) * S(.30, .40, g) * S(.24, .14, abs((r - g) - .27))          # his bare skin ...
sc = scales(xx + 9, yy + 9, 8.); green = np.array((.47, .62, .38)) * (.34 + .92 * lum[..., None]) * (.55 + .45 * sc[..., None]); man = mixc(man, green, flesh)
band = S(.25, .38, r - g) * S(.3, .45, r) * (1 - flesh); man = mixc(man, np.array((.78, .62, .26)) * (.5 + lum[..., None]), band)   # ... the headband in old gold
for cx in (250.5, 275.5):   # the eyes: yellow, with a slit, in a dark hollow
    d = np.hypot((xx - cx) / 5.2, (yy - 128.5) / 3.1); man = mixc(man, (.05, .07, .04), S(1.5, 1.05, d)); man = mixc(man, (1., .80, .12), S(1.0, .75, d)); man = mixc(man, (.03, .02, .01), S(1.1, .7, np.hypot((xx - cx) / 1.1, (yy - 128.5) / 2.9)))
im[:, :512] = man
yy, xx = np.mgrid[0:154, 0:512] + .5
for c in range(2):
    h0, h1 = int(c * .30 * 512), int((c + 1) * .30 * 512); yy, xx = np.mgrid[h0:h1, 0:512] + .5; a = np.clip((yy / 512 / .30 - c - .012) / .976, 0, 1) * np.pi; s = c * HL + np.clip((xx / 512 - .004) / .992, 0, 1) * HL
    q = hide(C, s * 1.9, a, np.maximum(rad(s) * 1.9, .1), .085); im[h0:h1, 512:] = q
im[int(.6 * 512):, 512:] = C['back']
def patch(P, f):
    x0, y0, w, h = int(round(P[0] * TW)), int(round(P[1] * TH)), int(round(P[2] * TW)), int(round(P[3] * TH)); yy, xx = np.mgrid[-3:h + 3, -3:w + 3]; u, v = np.clip(xx / w, 0, 1), np.clip(yy / h, 0, 1); c = f(u, v); y1, x1 = min(TH, y0 + h + 3), min(TW, x0 + w + 3); im[y0 - 3:y1, x0 - 3:x1] = c[:y1 - y0 + 3, :x1 - x0 + 3]
def hood(front):
    def f(u, v):
        d = abs(u - .5) * 2; w = I(v, [(0, .05), (.12, .13), (.35, .225), (.55, .235), (.8, .165), (1, .10)]) / .24; e = d / np.maximum(w, .1); c = np.broadcast_to(np.array(C['belly' if front else 'back'], float), u.shape + (3,)).copy()
        if front: k = v * 13; k = k - np.floor(k); c = c * (.74 + .3 * S(0, .4, k) - .1 * S(.8, 1, k))[..., None]; c = mixc(c, C['flank'], S(.45, .8, e)); c = c * (.8 + .25 * scales(u * 30, v * 30, 1.6) * S(.4, .7, e) + .2 * (1 - S(.4, .7, e)))[..., None]
        else: q = np.hypot(d / .52, (v - .45) / .2); c = mixc(c, C['rim'], S(1.25, 1.1, q)); c = mixc(c, C['dark'], S(1.02, .9, q)); c = mixc(c, C['rim'], S(.5, .38, q)); c = c * scales(u * 30 + 9, v * 30 + 9, 1.5)[..., None]
        return mixc(c, C['dark'], S(.86, .97, e))
    return f
patch(HOOD, hood(False)); patch(HOODF, hood(True))
patch(CLOTH, lambda u, v: mixc(BLUE[None, None] * (.82 + .2 * np.sin(u * 2 * np.pi * 7) * S(0, .7, v) + .1 * cloud(u * 9, v * 9, 3))[..., None], (.84, .66, .26), S(.90, .92, v) * S(.99, .97, v)))
patch(CLAW, lambda u, v: mixc(np.broadcast_to(np.array((.92, .86, .68)), u.shape + (3,)) * (.9 + .15 * np.cos(u * 2 * np.pi))[..., None], (.16, .11, .07), S(.35, 1, v) * .85))
im = np.clip(im, 0, 1)

v = np.array(V, float); t = np.array(F, int); fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); ok = np.linalg.norm(fn, axis=1) > 1e-10; t, fn = t[ok], fn[ok]; new = t[:, 0] >= MAN; key = {}
hoodn = set(range(MAN, CLO)); same = np.array([key.setdefault((tuple(np.round(p, 4)), i < MAN), len(key)) for i, p in enumerate(v)]); acc = np.zeros((len(key), 3))
for k in range(3): np.add.at(acc, same[t[new, k]], fn[new])
n = acc[same]; ln = np.linalg.norm(n, axis=1); n = np.where(ln[:, None] > 1e-12, n / np.maximum(ln, 1e-12)[:, None], (0, 1, 0)); n[:MAN] = np.array(N)
si = np.zeros((len(v), 4), 'u1'); sw = np.zeros((len(v), 4), 'u1')
for i, w in enumerate(W):
    q = sorted(((b, x) for b, x in w.items() if x > .003), key=lambda e: -e[1])[:4]; b = [int(e[1] / sum(z[1] for z in q) * 255) for e in q]; b[0] += 255 - sum(b)
    for j, e in enumerate(q): si[i, j] = IDX[e[0]]; sw[i, j] = b[j]
uv = np.array(UV); uv[:, 1] = 1 - uv[:, 1]; s = int(32000 / abs(v).max()); blob = np.round(v * s).astype('<i2').tobytes() + np.round(n * 127).astype('i1').tobytes(); blob += b'\0' * (len(blob) % 2); blob += np.round(np.clip(uv, 0, 1) * 65535).astype('<u2').tobytes() + t.astype('<u2').tobytes() + si.tobytes() + sw.tobytes()
hj = json.dumps(dict(h=1.35, kind='naga', s=s, seg=round(SEG, 5), r=[round(float(rad(i * SEG)), 3) for i in range(NB)], bones=[dict(n=a, a=b, p=[round(float(x), 4) for x in p]) for a, b, p in BONES], parts=[dict(n='body', p=[0, 0, 0], v=len(v), t=len(t))]), separators=(',', ':')).encode(); hj += b' ' * (-(len(hj) + 4) % 4)
open(os.path.join(OUT, 'yilan.bin'), 'wb').write(struct.pack('<I', len(hj)) + hj + blob); Image.fromarray((im * 255).astype('u1')).save(os.path.join(OUT, 'yilan.webp'), quality=88); print('yilan points', len(v), 'triangles', len(t))
