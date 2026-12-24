"""Longer legs, a smaller head and calmer shoulders for the generated people (tools/make-units.py writes them as they were
painted: a big head on short legs). Also puts every one of them on the same eye height, whatever hat he wears.

  python tools/proportion.py assets/models/units/<id>.bin ...      (a file that was done already is left alone)
"""
import json, struct, sys
import numpy as np

HIP, EYE = .47, .985      # hip pivot over the ground before the last scaling, neck height after it (figure units)
ONLY = {'tepegoz': dict(head=.74, hip=.45), 'healer': dict(hip=.42)}

def run(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; h = json.loads(b[4:4 + n]); o = 4 + n
    if h.get('nodes') or h.get('mode') or h.get('prop') or not any(q['n'] == 'legL' for q in h['parts']): return 'left'
    uid = path.replace('\\', '/').split('/')[-1][:-4]; k = ONLY.get(uid, {}); P = {}
    for q in h['parts']:
        v = np.frombuffer(b, '<i2', q['v'] * 3, o).reshape(-1, 3) / h['s']; o += q['v'] * 6
        nn = np.frombuffer(b, 'i1', q['v'] * 3, o).reshape(-1, 3); o += q['v'] * 3; o += o % 2
        size = q['v'] * 4 + q['t'] * 6; P[q['n']] = [q, v.astype(np.float64).copy(), nn, b[o:o + size]]; o += size
    hip0 = P['legL'][0]['p'][1]; hip1 = max(k.get('hip', HIP), hip0); up = hip1 - hip0
    hd = P['head'][1]; ks = k.get('head', float(np.clip(.30 / np.ptp(hd[:, 1]), .78, .92)))
    for n_ in ('legL', 'legR'):      # the boot keeps its shape, the shin and the thigh grow
        q, v, _, _ = P[n_]; y = v[:, 1] + hip0; foot = min(.09, hip0 * .4); g = (hip1 - foot) / (hip0 - foot)
        v[:, 1] = np.where(y < foot, y, foot + (y - foot) * g) - hip1; v[:, 0] *= .94; q['p'][1] = hip1; q['p'][0] *= .96
    P['head'][1] = hd * ks; P['torso'][1][:, 0] *= .95; P['torso'][0]['p'][1] += up
    for n_ in ('armL', 'armR'): P[n_][0]['p'][0] *= .95
    neck = P['torso'][0]['p'][1] + P['head'][0]['p'][1]; S = EYE / neck
    for q, v, _, _ in P.values(): v *= S; q['p'] = [round(float(x) * S, 4) for x in q['p']]
    top = P['torso'][0]['p'][1] + P['head'][0]['p'][1] + P['head'][1][:, 1].max()
    if h.get('hand'): h['hand'] = [round(x * S, 3) for x in h['hand']]
    h['h'] = round(float(top), 3); h['prop'] = 1; blob = b''
    for q, v, nn, rest in P.values():
        assert abs(v).max() < 2.04
        blob += np.round(v * h['s']).astype('<i2').tobytes() + nn.tobytes(); blob += b'\0' * (len(blob) % 2) + rest
    j = json.dumps(h, separators=(',', ':')).encode(); j += b' ' * (-(len(j) + 4) % 4)
    open(path, 'wb').write(struct.pack('<I', len(j)) + j + blob)
    return 'hip %.2f of %.2f, head x%.2f' % (P['legL'][0]['p'][1], top, ks)

for p in sys.argv[1:]: print(p.replace('\\', '/').split('/')[-1], run(p))
