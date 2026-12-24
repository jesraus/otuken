# Ötüken - clean arms (owner 2026-12-24: "kılıç, sopa, ok tutma hataları"). The generated figures were cut into rigid parts by
# tools/make-units.py, and an arm that hangs beside the coat took the coat's side panel along: a loose shred under the fist that
# flew about with the blow, and the lowest point of the arm - where the game puts the weapon - was this shred, not the hand.
# This gives every shred back to the thigh it hangs on and writes the place of the real fist into the file.
#   python tools/fix-hands.py [--write] [id ...]
import sys, os, json, struct, glob
import numpy as np
DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'models', 'units'); A = sys.argv[1:]; WR = '--write' in A; IDS = [a for a in A if a[0] != '-']
def read(p):
    b = open(p, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; h = json.loads(b[4:4 + n]); o = 4 + n; P = []
    for q in h['parts']:
        v, t = q['v'], q['t']; pos = np.frombuffer(b, '<i2', v * 3, o).reshape(-1, 3); o += v * 6; nor = np.frombuffer(b, 'i1', v * 3, o).reshape(-1, 3); o += v * 3; o += o % 2
        uv = np.frombuffer(b, '<u2', v * 2, o).reshape(-1, 2); o += v * 4; I = np.frombuffer(b, '<u2', t * 3, o).reshape(-1, 3); o += t * 6; P.append([pos, nor, uv, I])
    return h, P, o == len(b)
def write(p, h, P):
    for q, (pos, nor, uv, I) in zip(h['parts'], P): q['v'], q['t'] = len(pos), len(I)
    hd = json.dumps(h, separators=(',', ':')).encode(); hd += b' ' * (-(len(hd) + 4) % 4); b = struct.pack('<I', len(hd)) + hd
    for pos, nor, uv, I in P: b += pos.tobytes() + nor.tobytes(); b += b'\0' * (len(b) % 2); b += uv.tobytes() + I.tobytes()
    open(p, 'wb').write(b)
def comps(pos, I):   # pieces that hang together, by place
    _, g = np.unique(np.round(pos / 24).astype(int), axis=0, return_inverse=True); g = g.ravel(); f = np.arange(g.max() + 1)
    def r(a):
        while f[a] != a: f[a] = f[f[a]]; a = f[a]
        return a
    for a, b, c in g[I]: x, y, z = r(a), r(b), r(c); f[y] = x; f[r(z)] = x
    return np.array([r(k) for k in g])
def area(pos, I): a, b, c = [pos[I[:, i]].astype(float) for i in range(3)]; return np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2
for p in sorted(glob.glob(os.path.join(DIR, '*.bin'))):
    uid = os.path.basename(p)[:-4]
    if IDS and uid not in IDS: continue
    h, P, ok = read(p); names = [q['n'] for q in h['parts']]
    if 'armR' not in names or 'hand' not in h or not ok: continue
    s = h['s']; say = []; at = {q['n']: np.array(q['p'], float) for q in h['parts']}
    for n in ('armL', 'armR'):
        i = names.index(n); pos, nor, uv, I = P[i]; C = comps(pos, I); ar = area(pos, I); ids = np.unique(C); tot = {c: ar[C[I[:, 0]] == c].sum() for c in ids}; main = max(tot, key=tot.get)
        kv = C == main; kt = kv[I[:, 0]]; low = np.zeros(len(pos), bool)
        for c in ids:   # (a crumb no bigger than a button is dropped)
            if c != main and tot[c] > .02 * tot[main]: low |= C == c
        leg = 'legL' if n == 'armL' else 'legR'
        if low.any() and leg in names:
            j = names.index(leg); A = P[j]; mv = np.round(pos[low] + (at[n] + at['torso'] - at[leg]) * s).astype('<i2'); mp = np.cumsum(low) - 1; lt = low[I[:, 0]]
            P[j] = [np.vstack([A[0], mv]), np.vstack([A[1], nor[low]]), np.vstack([A[2], uv[low]]), np.vstack([A[3], (mp[I[lt]] + len(A[0])).astype('<u2')])]
        mp = np.cumsum(kv) - 1; P[i] = [pos[kv], nor[kv], uv[kv], mp[I[kt]].astype('<u2')]
        q = P[i][0] / s; lo = q[:, 1].min(); w = q[q[:, 1] < lo + .085 * h['h'] / 1.26]; c = (w.min(0) + w.max(0)) / 2; say.append(f'{n} gave {(1 - ar[kt].sum() / ar.sum()) * 100:.0f}% hand {np.round(c, 3).tolist()}')
    new = c.round(3).tolist()
    for i, n in enumerate(names):   # crumbs of cloth that hang in the air beside a leg or the coat
        if n not in ('legL', 'legR', 'torso'): continue
        pos, nor, uv, I = P[i]; C = comps(pos, I); ar = area(pos, I); g = np.bincount(C[I[:, 0]], ar, len(C) + 1); kv = g[C] > (.02 if n != 'torso' else .006) * g.max(); kt = kv[I[:, 0]]
        if not kv.all(): mp = np.cumsum(kv) - 1; P[i] = [pos[kv], nor[kv], uv[kv], mp[I[kt]].astype('<u2')]; say.append(f'{n} -{(1 - ar[kt].sum() / ar.sum()) * 100:.1f}%')
    print(uid.ljust(18), 'was', h['hand'], ' | '.join(say))
    if WR: h['hand'] = new; write(p, h, P)
