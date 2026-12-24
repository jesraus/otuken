# Ötüken - one arm of the Kraken, built by hand: a tapering tube of length 1 (its foot at y 0, straight up, belly to +z) with
# two rows of raised suckers, and its painted skin in the colours of the generated head. src/render/kraken-view.js bends it.
#   python tools/make-kraken-arm.py <out dir>   ->  kraken-kol.bin, kraken-kol.webp (format: src/render/unit-models.js)
import sys, os, json, struct
import numpy as np
from PIL import Image, ImageFilter
OUT = sys.argv[1]; RAD, RING, SUCK = 11, 26, 15; rng = np.random.default_rng(7)
r = lambda s: .078 * np.power(np.maximum(1 - s, 0), .72) * (1 - .12 * s) + .004
V, N, U, T = [], [], [], []
ys = 1 - np.power(1 - np.linspace(0, 1, RING), 1.15)
for i, s in enumerate(ys):
    for j in range(RAD + 1):
        a = j / RAD * 2 * np.pi; x, z = np.sin(a), -np.cos(a); f = 1 if z < 0 else .82   # u 0 and 1: the back, u .5: the belly (flatter)
        V.append((x * r(s), s, z * f * r(s))); n = np.array([x, .07, z / f]); N.append(n / np.linalg.norm(n)); U.append((j / RAD, .02 + .96 * s))
for i in range(RING - 1):
    for j in range(RAD): a, b = i * (RAD + 1) + j, (i + 1) * (RAD + 1) + j; T += [(a, b, a + 1), (a + 1, b, b + 1)]
sp = 1 - np.power(1 - np.linspace(.03, .93, SUCK), 1.1)
for s in sp:
    for side in (-1, 1):
        q = r(s) * .40; ang = side * .46; n = np.array([np.sin(ang), 0, np.cos(ang)]); c = np.array([np.sin(ang) * r(s), s, np.cos(ang) * .82 * r(s)]); t = np.cross([0, 1, 0], n); o = len(V); K = 7
        for ring, (rad, up, uu) in enumerate(((1.15, -.35, .98), (.92, .55, .9), (.42, .12, .72))):
            for k in range(K): a = k / K * 2 * np.pi; d = t * np.cos(a) + np.array([0, 1, 0]) * np.sin(a); V.append(tuple(c + d * q * rad + n * q * up)); m = d * (.8 if ring == 0 else .3 if ring == 1 else -.5) + n; N.append(m / np.linalg.norm(m)); U.append((.05 + .04 * np.cos(a) * uu, .0)); U[-1] = ('s', ring, a)
        for ring in range(2):
            for k in range(K): a, b = o + ring * K + k, o + ring * K + (k + 1) % K; T += [(a, b, a + K), (b, b + K, a + K)]
        T += [(o + 2 * K, o + 2 * K + k, o + 2 * K + k + 1) for k in range(1, K - 1)]
# the picture: the left 7/8 the skin (u round, v along), the right strip the sucker: rim, wall, cup
W, H = 256, 512; SK = 224; noise = lambda k, seed: np.asarray(Image.fromarray((np.random.default_rng(seed).random((H // k + 2, SK // k + 2)) * 255).astype('uint8')).resize((SK, H), Image.BICUBIC), float) / 255
u = np.linspace(0, 1, SK)[None, :].repeat(H, 0); v = np.linspace(1, 0, H)[:, None].repeat(SK, 1); belly = np.clip((.5 - abs(u - .5) * 2 - .02) / .22 + .5, 0, 1); belly = belly * belly * (3 - 2 * belly)
back = np.stack([noise(24, 1) * .6 + noise(9, 2) * .3 + noise(4, 3) * .1] * 3, 2) * np.array([26, 46, 48]) + np.array([14, 36, 46]); spot = np.clip((noise(14, 5) - .62) * 6, 0, 1)[..., None]; back = back * (1 - spot * .55) + np.array([112, 62, 50]) * spot * .55
under = np.array([196, 166, 150]) * (.82 + .3 * noise(12, 6)[..., None]); edge = np.clip(1 - abs(belly - .5) * 3, 0, 1)[..., None]; im = back * (1 - belly[..., None]) + under * belly[..., None]; im = im * (1 - edge * .5) + np.array([136, 66, 58]) * edge * .5
im *= (.9 + .16 * np.sin(v * 150 + 5 * noise(20, 9)))[..., None] * (1 - .35 * (1 - np.clip(v * 7, 0, 1)))[..., None]   # fine rings of the skin; darker where it leaves the water
yy, xx = np.mgrid[0:H, 0:SK]
for _ in range(34):   # barnacles on the back
    cx = (rng.normal(0, .16) % 1) * SK; cy = rng.uniform(.25, .97) * H; R = rng.uniform(4, 9); dx = (xx - cx + SK / 2) % SK - SK / 2; d = np.hypot(dx * 1.25, yy - cy) / R; k = np.clip((1 - d) * 5, 0, 1)[..., None]; col = np.array([176, 168, 140]) * (1.08 - .45 * np.clip(1 - d * 2.6, 0, 1) - .3 * np.clip((yy - cy) / R, 0, 1))[..., None]; im = im * (1 - k) + col * k
full = np.zeros((H, W, 3)); full[:, :SK] = im; strip = np.linspace(0, 1, H)[:, None]; g = lambda a, b, c: a * (1 - strip * 2).clip(0) + b * (1 - abs(strip * 2 - 1)) + c * (strip * 2 - 1).clip(0); full[:, SK:] = (g(np.array([150, 82, 70]), np.array([236, 212, 190]), np.array([120, 48, 46])))[:, None, :]
Image.fromarray(full.clip(0, 255).astype('uint8')).filter(ImageFilter.UnsharpMask(1.2, 60, 0)).save(os.path.join(OUT, 'kraken-kol.webp'), quality=88)
UV = np.array([(q[0] * (SK - 1) / W + .5 / W, q[1]) if q[0] != 's' else ((SK + 16) / W, 1 - (.02, .5, .97)[q[1]]) for q in U]); V, N, T = np.array(V), np.array(N), np.array(T)
fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); bad = (fn * N[T].mean(1)).sum(1) < 0; T[bad] = T[bad][:, ::-1]
s = 30000; blob = np.round(V * s).astype('<i2').tobytes() + np.round(N * 127).astype('i1').tobytes(); blob += b'\0' * (len(blob) % 2); blob += np.round(np.clip(UV, 0, 1) * 65535).astype('<u2').tobytes() + T.astype('<u2').tobytes()
h = json.dumps(dict(h=1, kind='prop', s=s, parts=[dict(n='body', p=[0, 0, 0], v=len(V), t=len(T))]), separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4); open(os.path.join(OUT, 'kraken-kol.bin'), 'wb').write(struct.pack('<I', len(h)) + h + blob); print('arm', len(T), 'triangles')
