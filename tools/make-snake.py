# Ötüken - the giant serpents that guard the caves (owner 2026-12-23: "yılanlı bir şeyle değiştirelim ... yılan gibi süzülerek
# hareket etsin"): a real snake, no legs, no wings. Shape and picture are both made here, with numpy and Pillow only (no Blender):
#   python tools/make-snake.py <out dir>      abra.bin/.webp, yutpa.bin/.webp
# Axes: x left, y up, z forward, in units of the map. The neck joint is 0; the body lies straight back along -z, one bone every
# SEG of it (b0 .. b25), then head, jaw, tongue. src/render/serpent.js lays the bones along the way the head has gone.
import sys, os, json, struct
import numpy as np
from PIL import Image
OUT = sys.argv[1]; L, NB = 10., 26; SEG = L / (NB - 1); T = 1024
S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
I = lambda x, p: np.interp(x, [q[0] for q in p], [q[1] for q in p])
rad = lambda s: I(s, [(0, .25), (.8, .27), (2, .35), (3.6, .43), (5.6, .42), (7.2, .33), (8.6, .2), (9.6, .085), (10, .02)])
LOOK = {   # back, dark saddle, its light rim, flank, belly, lips
    'abra': dict(back=(.47, .47, .24), dark=(.17, .20, .10), rim=(.86, .70, .34), flank=(.60, .57, .32), belly=(.88, .80, .58), horn=(.80, .70, .52), eye=(1., .68, .08)),
    'yutpa': dict(back=(.40, .20, .16), dark=(.12, .08, .08), rim=(.84, .42, .20), flank=(.50, .29, .22), belly=(.84, .70, .56), horn=(.30, .25, .23), eye=(1., .42, .06))}
V, UV, W, F = [], [], [], []   # points, places in the picture, weights {bone: w}, triangles
B = {f'b{i}': i for i in range(NB)}; B.update(head=NB, jaw=NB + 1, tongue=NB + 2)
def add(p, uv, w): V.append(p); UV.append(uv); W.append(w); return len(V) - 1
def tube(rows):   # rows of point numbers, each as long as the next: the skin between them
    for a, b in zip(rows, rows[1:]):
        for k in range(len(a) - 1): F.extend([(a[k], b[k], b[k + 1]), (a[k], b[k + 1], a[k + 1])])
def faceout(k0, mid):   # every face since k0 looks away from the line mid(z)
    for k in range(k0, len(F)):
        a, b, c = [np.array(V[i], float) for i in F[k]]; m = (a + b + c) / 3
        if np.dot(np.cross(b - a, c - a), m - mid(m)) < 0: F[k] = (F[k][0], F[k][2], F[k][1])
def bodyw(z):
    u = -z / SEG
    if u <= 0: k = float(S(.02, .3, z)); return {'b0': 1 - k, 'head': k}
    i = min(NB - 2, int(u)); f = u - i; return {f'b{i}': 1 - f, f'b{i + 1}': f}

# the body: both halves share one half of a picture, in four strips of 2.5 (the lower half of the picture)
HALF = 9; around = np.linspace(0, np.pi, HALF + 1)   # 0 the ridge of the back, pi the belly
def ring(s, a, side):
    r = float(rad(s)); x = np.sin(a) * r * 1.06; y = np.cos(a) * r; y = y * .8 if y < 0 else y * (1 + .05 * np.cos(a) ** 6); return (side * x, y, -s)
for side in (1, -1):
    for c in range(4):
        rows = []
        for s in np.linspace(c * 2.5, c * 2.5 + 2.5, 17): rows.append([add(ring(s, a, side), ((c + .012 + .976 * k / HALF) / 4, .5 + .5 * (.004 + .992 * (s - c * 2.5) / 2.5)), bodyw(-s)) for k, a in enumerate(around)])
        tube(rows if side > 0 else [r[::-1] for r in rows])
faceout(0, lambda m: np.array((0, 0, m[2]))); _k = len(F)
# the head: broad at the back of the jaws, brows that overhang the eyes, a blunt snout. Its under side is the palate
LIP = lambda z: -.055 + .05 * S(.55, .95, z) - .035 * S(.95, 1.15, z)
hw = lambda z: I(z, [(0, .265), (.14, .36), (.32, .455), (.5, .44), (.72, .34), (.92, .265), (1.06, .21), (1.15, .11), (1.18, .02)])
ht = lambda z: I(z, [(0, .25), (.2, .285), (.45, .315), (.68, .31), (.85, .235), (1.02, .185), (1.12, .12), (1.18, .03)])
def skull(z, a, side):
    w, h = float(hw(z)), float(ht(z)); c, s = np.cos(a), np.sin(a); e = .78; x = np.sign(s) * abs(s) ** e * w; y = np.sign(c) * abs(c) ** e * (h if c > 0 else .2)
    b = np.exp(-((z - .70) / .15) ** 2) * np.exp(-((a - .92) / .26) ** 2); x += .075 * b; y += (.045 + .16 * (.70 - z)) * b   # the brow, lower towards the nose
    x -= .055 * np.exp(-((z - .76) / .09) ** 2) * np.exp(-((a - 1.32) / .22) ** 2)                               # the eye lies in a hollow
    x += .03 * np.exp(-((z - .35) / .16) ** 2) * np.exp(-((a - 1.75) / .35) ** 2)
    k = float(S(.12, .3, z)); return (side * x, max(y, float(LIP(z)) * k - .3 * (1 - k)), z)
HZ = np.concatenate([np.linspace(0, .5, 8), np.linspace(.57, .95, 9), [1.02, 1.08, 1.125, 1.16, 1.18]]); HN = 14; ha = np.linspace(0, np.pi, HN + 1)
def headuv(z, a): return (.01 + .47 * min(1, z / 1.18), .01 + .47 * a / np.pi)
for side in (1, -1):
    rows = [[add(skull(z, a, side), headuv(z, a), bodyw(z)) for a in ha] for z in HZ[::-1]]; tube(rows if side > 0 else [r[::-1] for r in rows])
faceout(_k, lambda m: np.array((0, .1, min(m[2], 1.0)))); _k = len(F)
# the lower jaw: a trough closed on top (the floor of the mouth)
JZ = np.concatenate([np.linspace(.14, .9, 9), [1.0, 1.07, 1.11, 1.13]]); ja = np.linspace(0, np.pi, 9)
def jaw(z, a, side):
    w = float(hw(z)) * .93; d = .17 * float(S(.1, .3, z)) * float(I(z, [(0, 1), (.7, .85), (1.05, .55), (1.13, .1)])); top = float(LIP(z)) - .012; y = top - max(0, np.sin(a)) ** .8 * d if a > np.pi / 2 else top - .02 * np.cos(a)
    x = np.sin(a) * w if a <= np.pi / 2 else np.sin(a) ** .7 * w; y = top - (.02 * np.cos(a) if a < np.pi / 2 else d * abs(np.cos(a)) ** .75); return (side * x, y, z)
for side in (1, -1):
    rows = [[add(jaw(z, a, side), (.51 + .235 * (z - .14) / .99, .01 + .23 * a / np.pi), {'jaw': 1.}) for a in ja] for z in JZ[::-1]]; tube(rows if side > 0 else [r[::-1] for r in rows])
faceout(_k, lambda m: np.array((0, float(LIP(m[2])) - .05, min(m[2], .95)))); _k = len(F)
# cones: horns, fangs; balls: the eyes; a forked ribbon: the tongue. u0, v0: their patch of the picture
def cone(pts, rs, patch, bone, n=6):
    P = np.array(pts, float); rows = []
    for i, (p, r) in enumerate(zip(P, rs)):
        d = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]; d /= np.linalg.norm(d); x = np.cross(d, (.3, 1, .1)); x /= np.linalg.norm(x); y = np.cross(d, x); rows.append([add(tuple(p + (x * np.cos(q) + y * np.sin(q)) * r), (patch[0] + .06 * k / n, patch[1] + .11 * i / (len(P) - 1)), {bone: 1.}) for k, q in enumerate(np.linspace(0, 2 * np.pi, n + 1))])
    k0 = len(F); tube(rows); faceout(k0, lambda m: P[0] + (P[-1] - P[0]) * np.clip((m - P[0]) @ (P[-1] - P[0]) / ((P[-1] - P[0]) @ (P[-1] - P[0])), 0, 1))
HORN, FANG, TONG, EYE = (.51, .26), (.59, .26), (.67, .26), (.76, .01)
for s in (1, -1):
    cone([(s * .27, .24, .66), (s * .33, .40, .56), (s * .35, .50, .40)], [.06, .038, .004], HORN, 'head')
    cone([(s * .31, .22, .44), (s * .40, .31, .30), (s * .44, .36, .15)], [.055, .034, .004], HORN, 'head')
    cone([(s * .38, .09, .24), (s * .49, .12, .10), (s * .54, .12, -.03)], [.055, .032, .004], HORN, 'head')
    cone([(s * .155, -.0, 1.0), (s * .16, -.13, 1.02), (s * .155, -.27, .95)], [.036, .026, .003], FANG, 'head')
    cone([(s * .14, -.06, 1.0), (s * .145, .03, 1.02), (s * .14, .10, 1.0)], [.024, .016, .003], FANG, 'jaw', 5)
    c = np.array((s * .318, .125, .775)); out = np.array((s * .80, .06, .60)); out /= np.linalg.norm(out); up = np.array((0, 1, 0)) - out * out[1]; up /= np.linalg.norm(up); rt = np.cross(up, out); rows = []
    for q in np.linspace(0, np.pi * .62, 5): rows.append([add(tuple(c + .082 * (out * np.cos(q) + (rt * np.cos(b) + up * np.sin(b)) * np.sin(q))), (EYE[0] + .11 + .105 * q / 1.95 * np.cos(b), EYE[1] + .11 + .105 * q / 1.95 * np.sin(b)), {'head': 1.}) for b in np.linspace(0, 2 * np.pi, 11)])
    k0 = len(F); tube(rows); faceout(k0, lambda m: c)
    z = [(0, .9), (0, 1.25), (s * .015, 1.36), (s * .075, 1.52)]; q = [[add((x + d, -.045, y), (TONG[0] + .03, TONG[1] + .05), {'tongue': 1.}) for d in (-w, w)] for (x, y), w in zip(z, (.03, .025, .018, .004))]; tube(q); tube([r[::-1] for r in q])

# ---------- the picture ----------
rng = np.random.default_rng(4); mixc = lambda a, b, k: a * (1 - k[..., None]) + np.asarray(b, float) * k[..., None]
def scales(u, v, size):   # rows of scales over one another: light in the middle, dark where the next one lies on it; and a keel
    a, b = u / size, v / size * .62; best = np.full(u.shape, -9.); sh = np.zeros(u.shape)
    r = np.floor(b)
    for d in (1, 0):
        rr = r + d; x = a - .5 * (rr % 2); x = x - np.floor(x) - .5; y = b - rr; e = (x / .56) ** 2 + ((y - .0) / 1.12) ** 2; on = (e < 1) & (y > -.02) if d == 0 else (e < 1); q = 1 - e; on = (abs(x) < .56 * np.sqrt(np.clip(1 - np.clip(y, 0, 1.1) / 1.12, 0, 1))) & (y >= -.02); sh = np.where(on, .74 + .34 * np.clip(1 - (abs(x) / .5) ** 2.4, 0, 1) - .20 * np.clip(y, 0, 1) + .12 * np.exp(-(x / .07) ** 2), sh); best = np.where(on, 1, best)
    return np.where(best > 0, sh, .58)
def cloud(u, v, f): return .5 + .25 * np.sin(u * f + 1.7 * np.sin(v * f * .7)) + .25 * np.sin(v * f * 1.3 + 1.3 * np.sin(u * f * .9 + 2))
def hide(C, s, a, r, size):   # s along, a around (0 back .. pi belly), r the girth there
    arc = a * r; per = 1.12; k = s / per; ph = abs(k - np.floor(k) - .5) * 2; w = .98 - .62 * ph; d = a / 1.35 - w; back, dark, rim = (np.array(C[n], float) for n in ('back', 'dark', 'rim')); c = np.broadcast_to(back, s.shape + (3,)).copy(); c = mixc(c, C['flank'], S(.7, 1.7, a))
    c = mixc(c, rim, S(.115, .06, abs(d))); c = mixc(c, dark, S(0, -.05, d)); c = mixc(c, back * 1.05, S(-.42, -.5, d)); k2 = k + .5; e = np.hypot((k2 - np.floor(k2) - .5) * per / .2, (a - 1.72) / .3); c = mixc(c, rim, S(1.25, 1.05, e)); c = mixc(c, dark, S(1., .85, e)); c = c * (.9 + .2 * cloud(s, arc, 3.1))[..., None] * scales(arc + 40, s + 40, size)[..., None]
    b = S(2.12, 2.24, a); g = s / .15; g = g - np.floor(g); bel = np.array(C['belly'])[None, None] * (.72 + .3 * S(0, .35, g) - .1 * S(.75, 1, g))[..., None] * (.93 + .12 * cloud(s, a, 5.))[..., None]; return c * (1 - b[..., None]) + bel * b[..., None]
def picture(C):
    im = np.zeros((T, T, 3)); H = T // 2; yy, xx = np.mgrid[0:H, 0:T] + .5
    st = np.minimum(3, (xx / T * 4).astype(int)); a = np.clip((xx / T * 4 - st - .012) / .976, 0, 1) * np.pi; s = st * 2.5 + np.clip((yy / H - .004) / .992, 0, 1) * 2.5; im[H:] = hide(C, s, a, np.maximum(rad(s), .12), .085)
    yy, xx = np.mgrid[0:H, 0:H] + .5; z = np.clip((xx / T - .01) / .47, 0, 1) * 1.18; a = np.clip((yy / T - .01) / .47, 0, 1) * np.pi; back, dark, rim = (np.array(C[n], float) for n in ('back', 'dark', 'rim')); lip = np.arccos(np.clip(-(-LIP(z) / .2) ** (1 / .78), -1, 1)); c = np.broadcast_to(back, z.shape + (3,)).copy()
    c = mixc(c, C['flank'], S(.75, 1.35, a)); arrow = a - (.16 + .5 * S(.9, .1, z)); c = mixc(c, rim, S(.1, .05, abs(arrow))); c = mixc(c, dark, S(-.02, -.07, arrow)); line = a - (1.42 + .3 * S(.7, .1, z)); c = mixc(c, dark, S(.13, .09, abs(line)) * S(.80, .7, z)); c = mixc(c, rim, S(.06, .02, abs(line - .2)) * S(.8, .7, z))
    c = c * (.9 + .2 * cloud(z, a, 6))[..., None]; big = S(.45, .8, z); c = c * (scales(a * .33 + 9, z + 9, .07) * (1 - big) + scales(a * .33 + 9, z + 9, .115) * big)[..., None]; bel = np.array(C['belly'], float); g = z / .085; g = g - np.floor(g); c = mixc(c, bel * .92, S(-.30, -.24, a - lip)); c *= (1 - .3 * S(.12, 0, g) * S(-.30, -.24, a - lip))[..., None]
    c *= (1 - .75 * np.exp(-(((z - .775) / .10) ** 2 + ((a - 1.27) / .2) ** 2) * 1.2))[..., None]; c *= (1 - .85 * S(1.2, .7, np.hypot((z - 1.09) / .022, (a - 1.02) / .1)))[..., None]; c *= (1 - .8 * S(1.2, .7, np.hypot((z - .95) / .026, (a - 1.28) / .085)))[..., None]
    pal = S(-.02, .03, a - lip) * S(.14, .24, z); c = mixc(c, (.10, .02, .02), S(.07, .0, abs(a - lip - .01)) * S(.2, .3, z)); c = mixc(c, (.52, .13, .12), pal * S(.02, .12, a - lip)); c = np.where((z < .16)[..., None] & (a > 2.12)[..., None], hide(C, z * 0 + .07, a, .3, .085), c); im[:H, :H] = c
    n = T // 4; yy, xx = np.mgrid[0:n, 0:n] + .5; z = .14 + np.clip((xx / T - .01 + .0) / .235, 0, 1) * .99; a = np.clip((yy / T - .01) / .23, 0, 1) * np.pi; c = np.broadcast_to(bel, z.shape + (3,)).copy() * (.95 - .15 * S(2.5, 1.7, a))[..., None]; g = z / .085; g = g - np.floor(g); c *= (1 - .3 * S(.12, 0, g))[..., None]; c = mixc(c, np.array(C['flank']) * .9, S(2.0, 1.75, a) * .6); c = mixc(c, (.50, .12, .11), S(1.5, 1.35, a)); c = mixc(c, (.12, .02, .02), S(.12, 0, abs(a - 1.5))); im[:n, H:H + n] = c
    def patch(p, w, h, f): y0, x0 = int(p[1] * T) - 3, int(p[0] * T) - 3; yy, xx = np.mgrid[0:int(h * T) + 6, 0:int(w * T) + 6]; im[y0:y0 + yy.shape[0], x0:x0 + yy.shape[1]] = f((xx - 3) / (w * T), (yy - 3) / (h * T))
    horn = np.array(C['horn']); patch(HORN, .06, .11, lambda u, v: horn[None, None] * (.55 + .5 * v + .08 * np.sin(v * 60))[..., None]); patch(FANG, .06, .11, lambda u, v: np.array((.96, .92, .80))[None, None] * (.75 + .3 * v)[..., None]); patch(TONG, .06, .1, lambda u, v: np.broadcast_to(np.array((.30, .04, .05)), u.shape + (3,)))
    def eye(u, v):
        x, y = (u - .5) * 2, (v - .5) * 2; r = np.hypot(x, y); e = np.array(C['eye'], float)[None, None] * (1.05 - .5 * S(.2, .66, r) + .12 * np.sin(np.arctan2(y, x) * 17))[..., None]; e = mixc(e, (.05, .03, .02), S(.64, .72, r)); e = mixc(e, (.02, .01, .01), S(1.1, .8, np.hypot(x / .11, y / .62))); return mixc(e, (1, 1, .95), S(1.2, .6, np.hypot(x + .2, y - .26) / .085))
    patch(EYE, .22, .22, eye); return np.clip(im, 0, 1)

v = np.array(V, float); t = np.array(F, int); n = np.zeros_like(v); fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); key = {}; same = np.array([key.setdefault((tuple(np.round(p, 4)), 0 if i < len(V) else 1), len(key)) for i, p in enumerate(v)]); t = t[np.linalg.norm(fn, axis=1) > 1e-9]; fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); acc = np.zeros((len(key), 3))
for k in range(3): np.add.at(acc, same[t[:, k]], fn)
n = acc[same]; ln = np.linalg.norm(n, axis=1); n = np.where(ln[:, None] > 1e-9, n / np.maximum(ln, 1e-9)[:, None], (0, 1, 0)); si = np.zeros((len(v), 4), 'u1'); sw = np.zeros((len(v), 4), 'u1')
for i, w in enumerate(W):
    q = sorted(w.items(), key=lambda e: -e[1])[:4]; b = [int(e[1] * 255) for e in q]; b[0] += 255 - sum(b)
    for j, e in enumerate(q): si[i, j] = B[e[0]]; sw[i, j] = b[j]
bones = [dict(n=f'b{i}', a='', p=[0, 0, round(-i * SEG, 4)]) for i in range(NB)] + [dict(n='head', a='', p=[0, 0, 0]), dict(n='jaw', a='head', p=[0, -.05, .2]), dict(n='tongue', a='head', p=[0, 0, 0])]
s = int(32000 / abs(v).max()); blob = np.round(v * s).astype('<i2').tobytes() + np.round(n * 127).astype('i1').tobytes(); blob += b'\0' * (len(blob) % 2); blob += np.round(np.clip(np.array(UV), 0, 1) * 65535).astype('<u2').tobytes() + t.astype('<u2').tobytes() + si.tobytes() + sw.tobytes()
hj = json.dumps(dict(h=2.2, kind='snake', s=s, seg=SEG, r=[round(float(rad(i * SEG)), 3) for i in range(NB)], bones=bones, parts=[dict(n='body', p=[0, 0, 0], v=len(v), t=len(t))]), separators=(',', ':')).encode(); hj += b' ' * (-(len(hj) + 4) % 4)
for id, C in LOOK.items(): open(os.path.join(OUT, id + '.bin'), 'wb').write(struct.pack('<I', len(hj)) + hj + blob); Image.fromarray((picture(C)[::-1] * 255).astype('u1')).save(os.path.join(OUT, id + '.webp'), quality=86); print(id, 'points', len(v), 'triangles', len(t))
