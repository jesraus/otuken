# Ötüken - the holy men of the other peoples (owner 2026-12-23: "secilen ülkenin dini ritüellerini yapacak kişi"): dressed out of
# the generated figures there are already. The shaman's body in another cloth, a long skirt, a bare man's head and the hat of
# his office. The Turks' kam and the Vikings' völva are the shaman and the healer as they are.
#   python tools/make-priests.py <dir of the units> <out dir>          (numpy + Pillow)
import sys, os, json, struct
import numpy as np
from PIL import Image
SRC, OUT = sys.argv[1:3]
S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def read(f):
    d = open(os.path.join(SRC, f + '.bin'), 'rb').read(); n = struct.unpack('<I', d[:4])[0]; h = json.loads(d[4:4 + n]); o = 4 + n; P = {}
    for q in h['parts']:
        v = np.frombuffer(d, '<i2', q['v'] * 3, o).reshape(-1, 3) / h['s']; o += q['v'] * 6; nn = np.frombuffer(d, 'i1', q['v'] * 3, o).reshape(-1, 3) / 127.; o += q['v'] * 3; o += o % 2
        u = np.frombuffer(d, '<u2', q['v'] * 2, o).reshape(-1, 2) / 65535.; o += q['v'] * 4; t = np.frombuffer(d, '<u2', q['t'] * 3, o).reshape(-1, 3); o += q['t'] * 6; P[q['n']] = [np.array(q['p'], float), v, nn, u, t]
    return h, P, np.asarray(Image.open(os.path.join(SRC, f + '.webp')).convert('RGB'), float) / 255
def cloth(im, robe, keep):   # everything but skin and the owner's blue becomes the robe, with its own light and shade
    r, g, b = im[..., 0], im[..., 1], im[..., 2]; L = im.mean(-1); skin = S(.10, .20, r - b) * S(.30, .45, r); blue = S(.08, .18, b - np.maximum(r, g)); k = (1 - skin) * (1 - blue) * keep; sh = (.62 + .75 * np.clip(L / max(np.median(L), 1e-3) * .30, 0, .8))[..., None]; return im * (1 - k[..., None]) + np.array(robe) * sh * k[..., None]
def turned(prof, n, sx=1., sz=1., fold=0., a0=0., a1=2 * np.pi, z0=0.):   # a turned cloth or hat: prof [(radius, height, strip, place in the strip)]
    V, U, T = [], [], []
    for r, y, c, w in prof:
        for i in range(n + 1): a = a0 + (a1 - a0) * i / n; q = r * (1 + fold * np.cos(a * 7) * (w if fold else 0)); V.append((q * np.sin(a) * sx, y, q * np.cos(a) * sz + z0)); U.append((c, w, i / n))
    for j in range(len(prof) - 1):
        for i in range(n): a, b = j * (n + 1) + i, (j + 1) * (n + 1) + i; T += [(a, b, a + 1), (a + 1, b, b + 1)]
    return np.array(V), U, np.array(T)
def normals(v, t):
    f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n = np.zeros_like(v); [np.add.at(n, t[:, i], f) for i in range(3)]; key = np.unique(np.round(v, 4), axis=0, return_inverse=True)[1].reshape(-1); m = np.zeros((key.max() + 1, 3)); np.add.at(m, key, n); n = m[key]; return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
WHO = {   # robe, skirt, trim, hat
    'bizans-ayinci': dict(robe=(.24, .11, .15), skirt=(.20, .09, .13), trim=(.86, .66, .28), hat=(.13, .10, .12), shape='boru'),
    'cin-ayinci': dict(robe=(.80, .56, .20), skirt=(.74, .50, .17), trim=(.16, .15, .18), hat=(.10, .10, .12), shape='kose'),
    'sasani-ayinci': dict(robe=(.88, .85, .76), skirt=(.86, .82, .72), trim=(.74, .22, .16), hat=(.92, .89, .80), shape='uzun')}
h, B, TB = read('karakam'); _, HD, TH = read('villager'); X = TB.shape[1]; Y = TB.shape[0]; TH = np.asarray(Image.fromarray((TH * 255).astype('uint8')).resize((X, Y), Image.LANCZOS), float) / 255; BAR = 64; WW, HH = 2 * X, Y + BAR
for id, o in WHO.items():
    im = np.zeros((HH, WW, 3)); im[:Y, :X] = cloth(TB, o['robe'], 1.); im[:Y, X:] = TH; bl = S(.08, .18, TH[..., 2] - TH[..., :2].max(-1))[..., None]; im[:Y, X:] = TH * (1 - bl) + np.array(o['robe']) * bl; cols = [o['skirt'], o['trim'], o['hat'], (.78, .72, .62)]; w = WW // len(cols); g = np.linspace(0, 1, BAR)[:, None]
    for i, c in enumerate(cols):
        x = np.linspace(0, 1, w)[None, :]; sh = (1.08 - .30 * g) * (1 + .10 * np.sin(x * 2 * np.pi * 7)) if i == 0 else (1.1 - .3 * g) * np.ones_like(x); im[Y:, i * w:(i + 1) * w] = np.array(c) * sh[..., None]
    im[Y + BAR - 9:Y + BAR - 3, :w] = o['trim']; im[Y:, w // 2 - max(2, w // 45):w // 2 + max(2, w // 45)] = o['trim']      # the hem and a stole down the front
    spot = lambda U: np.array([((c * w + 2 + t * (w - 4)) / WW, (BAR - 1.5 - q * (BAR - 3)) / HH) for c, q, t in U]); parts = []
    for n in ('legL', 'legR', 'torso', 'head', 'armL', 'armR'):
        p, v, nn, u, t = (HD if n == 'head' else B)[n]; p = B[n][0]; u = np.stack([(u[:, 0] + (n == 'head')) / 2, (u[:, 1] * Y + BAR) / HH], 1); v = v.copy(); add = []
        if n == 'torso': add.append(turned([(.150, .06, 0, 0), (.190, -.08, 0, .3), (.225, -.27, 0, .65), (.262, -.47, 0, 1)], 21, 1.12, .92, .06, np.pi, 3 * np.pi)); add.append(turned([(.165, .335, 1, .2), (.215, .285, 1, .6), (.150, .37, 1, .1)][::-1][:2] + [(.225, .27, 1, .9)], 14, 1.15, .8))
        if n == 'head':
            top = v[:, 1].max(); z0 = (v[:, 2].max() + v[:, 2].min()) / 2 - .01; r = (v[v[:, 1] > top - .12][:, 0].max() - v[v[:, 1] > top - .12][:, 0].min()) / 2 + .012; y = top - .115
            if o['shape'] == 'boru': add += [turned([(r, y, 2, .8), (r * 1.12, y + .23, 2, .2), (0, y + .245, 2, .1)][::-1], 14, 1, 1.12, z0=z0), turned([(r * 1.10, y + .17, 2, .3), (r * 1.22, y, 2, .5), (r * 1.55, y - .2, 2, .8), (r * 1.8, y - .36, 2, 1)], 10, 1, 1.05, a0=np.pi * .56, a1=np.pi * 1.44, z0=z0)]
            elif o['shape'] == 'kose': add += [turned([(0, y + .21, 2, .1), (r * 1.18, y + .20, 2, .2), (r * 1.03, y, 2, .8)], 4, 1.05, 1.15, a0=np.pi / 4, a1=np.pi * 2.25, z0=z0), turned([(r * 1.16, y + .055, 1, .5), (r * 1.12, y - .005, 1, .5)], 12, 1, 1.12, z0=z0), turned([(0, y + .285, 3, .1), (.032, y + .25, 3, .4), (.03, y + .19, 3, .8)], 6, z0=z0)]
            else: add += [turned([(0, y + .33, 2, 0), (r * .5, y + .315, 2, .1), (r * .86, y + .24, 2, .3), (r * 1.04, y + .1, 2, .6), (r * 1.08, y, 2, .9)], 14, 1, 1.12, z0=z0), turned([(r * 1.13, y + .05, 1, .3), (r * 1.13, y, 1, .8)], 14, 1, 1.12, z0=z0)]
        for a, U, T in add: t = np.concatenate([t, T + len(v)]); v = np.concatenate([v, a]); nn = np.concatenate([nn, normals(a, T)]); u = np.concatenate([u, spot(U)])
        if n == 'torso' or n == 'head':   # the veil and the skirt are seen from inside too
            pass
        parts.append((n, p, v, nn, u, t))
    top = max((v[:, 1] + p[1] + (.38 if 0 else 0)).max() for n, p, v, *_ in parts); hd = dict(h=h['h'], hand=h['hand'], s=16000, prop=1, parts=[dict(n=n, p=[round(float(q), 4) for q in p], v=len(v), t=len(t)) for n, p, v, nn, u, t in parts]); blob = b''
    for n, p, v, nn, u, t in parts: blob += np.round(v * 16000).astype('<i2').tobytes() + np.round(nn * 127).astype('i1').tobytes(); blob += b'\0' * (len(blob) % 2); blob += np.round(np.clip(u, 0, 1) * 65535).astype('<u2').tobytes() + t.astype('<u2').tobytes()
    j = json.dumps(hd, separators=(',', ':')).encode(); j += b' ' * (-(len(j) + 4) % 4); open(os.path.join(OUT, id + '.bin'), 'wb').write(struct.pack('<I', len(j)) + j + blob); Image.fromarray((np.clip(im, 0, 1) * 255).round().astype('uint8')).save(os.path.join(OUT, id + '.webp'), quality=88, method=6)
    print(id, 'triangles', sum(len(q[5]) for q in parts), 'picture', os.path.getsize(os.path.join(OUT, id + '.webp')))
