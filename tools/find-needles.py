# python tools/find-needles.py [--fix] [unit ...] : thin spikes in assets/models/units/*.bin (left where a cast shape was cut):
# triangles far longer than wide that end in a point standing clear of the rest of their part. --fix pulls the point back to its neighbours
import json, struct, sys, glob, os
import numpy as np
A = [a for a in sys.argv[1:] if a != '--fix']; FIX = '--fix' in sys.argv
for f in sorted(glob.glob('assets/models/units/*.bin')):
    u = os.path.basename(f)[:-4]
    if A and u not in A: continue
    b = bytearray(open(f, 'rb').read()); hl = struct.unpack('<I', b[:4])[0]; h = json.loads(b[4:4 + hl]); at = 4 + hl; ch = 0
    for p in h['parts']:
        n, m = p['v'], p['t']; v = np.frombuffer(bytes(b[at:at + n * 6]), '<i2').reshape(-1, 3) / h['s']; q = at + n * 6 + n * 3; q += q % 2 - (4 + hl) % 2 if (q - 4 - hl) % 2 else 0; q += n * 4
        t = np.frombuffer(bytes(b[q:q + m * 6]), '<u2').reshape(-1, 3)
        _, w = np.unique(np.round(v * 2000).astype(int), axis=0, return_inverse=True); w = w.ravel(); c = np.zeros((w.max() + 1, 3)); c[w] = v; tw = w[t]
        nb = [set() for _ in c]
        for x in tw:
            for i in range(3): nb[x[i]].update((x[i - 1], x[i - 2]))
        E = np.array([np.median([np.linalg.norm(c[i] - c[j]) for j in s if j != i] or [0]) for i, s in enumerate(nb)]); med = np.median(E[E > 0])
        for i, s in enumerate(nb):
            s = [j for j in s if j != i]
            if len(s) < 3: continue
            g = c[s].mean(0); d = np.linalg.norm(c[i] - g); near = min(np.linalg.norm(c[i] - c[j]) for j in s); spread = np.linalg.norm(c[s] - g, axis=1).max()
            if near > max(.07, med * 2.5) and d > spread * 1.6:
                print(u, p['n'], 'point', c[i].round(3).tolist(), 'out', round(float(d), 3), 'base', round(float(spread), 3))
                if FIX:
                    for k in np.where(w == i)[0]: struct.pack_into('<3h', b, at + int(k) * 6, *[int(round(x * h['s'])) for x in g]); ch += 1
        at = q + m * 6
    if ch: open(f, 'wb').write(b); print('  fixed', u, ch)
