# Ötüken - the deer's antlers: tools/make-units.py had cut the outer tines off with the body, so they hung in the air as soon as the
# head moved. Every loose piece of the body that lies up beside the head goes back to the head.   python tools/fix-antlers.py
import sys, os, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); s = open(os.path.join(HERE, 'fix-hands.py'), encoding='utf8').read().split('for p in sorted(glob')[0]; exec(compile(s, os.path.join(HERE, 'fix-hands.py'), 'exec'))
p = os.path.join(DIR, 'deer.bin'); h, P, ok = read(p); assert ok; N = [q['n'] for q in h['parts']]; B, H = N.index('hbody'), N.index('hhead'); off = (np.array(h['parts'][B]['p'], float) - np.array(h['parts'][H]['p'], float)) * h['s']
pos, nor, uv, I = P[B]; C = comps(pos, I); ar = area(pos, I); ids = np.unique(C); tot = {c: ar[C[I[:, 0]] == c].sum() for c in ids}; main = max(tot, key=tot.get); mv = C != main; print('pieces', len(ids) - 1, 'points', int(mv.sum()), 'offset', off)
def take(keep): m = np.cumsum(keep) - 1; return pos[keep], nor[keep], uv[keep], m[I[keep[I[:, 0]]]].astype('<u2')
if mv.any():
    a, n, u, f = take(mv); P[B] = list(take(~mv)); q = P[H]; k = len(q[0]); x = np.round(a + off); assert np.abs(x).max() < 32767, np.abs(x).max()
    P[H] = [np.concatenate([q[0], x.astype('<i2')]), np.concatenate([q[1], n]), np.concatenate([q[2], u]), np.concatenate([q[3], (f + k).astype('<u2')])]; write(p, h, P); print('written')
