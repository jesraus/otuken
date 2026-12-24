# Ötüken - the four siege engines (owner 2026-12-24: "kuşatma silahlarının modellemeleri değişmeli"), laid by hand in clean shapes and
# dressed in painted wood, hide, rope and iron. Written in the form of the game's units (tools/make-units.py, write()).
#   python tools/make-siege.py <out dir> [id ...]            (numpy + Pillow)
# ram: a log with an iron ram's head hanging in a hide-roofed shed on wheels. catapult: men haul its ropes (the steppe's own engine).
# cannon (Dev Yay): one great curved bow of horn and wood on a wheeled bed, wound back by a windlass. artillery (Büyük Mancınık): a box of
# stones falls and throws the arm. Parts turn on their pivots (makeEngine in src/render/entities.js). The front looks to +z.
import sys, os, json, struct
ARG = sys.argv[1:]; OUT, ONLY = ARG[0], ARG[1:]; sys.argv = ['make-houses.py', '.', OUT]
import importlib.util
sp = importlib.util.spec_from_file_location('mh', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make-houses.py')); mh = importlib.util.module_from_spec(sp); sp.loader.exec_module(mh)
from cutlib import *; import cutlib
from PIL import ImageDraw
pole, disc, beam, lathe, ball, panel = mh.pole, mh.disc, mh.beam, mh.lathe, mh.ball, mh.panel
for n in ('ahsap', 'koyuahsap', 'acik', 'govdek', 'uc', 'demir', 'tunc', 'ip', 'deri', 'kece', 'mavi', 'tas', 'boynuz', 'sinir', 'kara', 'nakis', 'tahta'): cutlib.SOFT[n] = 1

def picture():
    A = Atlas('.', '', (512, 512)); mh.wood(A, 'ahsap', (150, 104, 66), 180, 34, 1, 3); mh.wood(A, 'koyuahsap', (104, 70, 46), 180, 34, 1, 4); mh.wood(A, 'acik', (186, 142, 92), 180, 30, 1, 5); mh.wood(A, 'govdek', (128, 92, 64), 150, 44, 2, 7); mh.wood(A, 'tahta', (146, 100, 64), 130, 92, 4, 9)
    mh.logend(A, 'uc', size=56); mh.plain(A, 'demir', (98, 104, 114), 60, 60, 26, 8, 14); mh.plain(A, 'tunc', (206, 152, 60), 40, 40, 20, 8, 12); mh.plain(A, 'tas', (150, 146, 138), 64, 64, 40, 11, 12); mh.plain(A, 'boynuz', (212, 178, 120), 90, 26, 26, 6, 10); mh.plain(A, 'sinir', (120, 70, 44), 90, 26, 24, 7, 10); mh.plain(A, 'kara', (52, 42, 38), 24, 24, 8, 3)
    mh.hides(A, 'deri', 200, 130, 4, ((142, 104, 74), (118, 84, 62), (160, 124, 90), (130, 106, 86))); mh.nakis(A, 'nakis', (128, 46, 34), (212, 162, 70), (60, 108, 116), 140, 44)
    im = Image.new('RGB', (80, 24)); d = ImageDraw.Draw(im); d.rectangle([0, 0, 80, 24], fill=(150, 118, 76)); [d.line([(x, 24), (x + 9, 0)], fill=(112, 84, 52), width=2) for x in range(-10, 90, 8)]; A.items.append(('ip', im))
    y, x = np.mgrid[0:90, 0:90] / 90.; l = .82 + .16 * np.cos(x * 12.6) - .12 * y; o = np.stack([26 * l, 92 * l, 206 * l], 2); e = (y > .84) & (y < .92); o[e] = (222, 176, 78); A.items.append(('mavi', Image.fromarray(o.clip(0, 255).astype('uint8'))))      # the owner's colour (the game repaints a full blue)
    return A
def wheel(A, r, w, spokes=8, solid=False):   # round the x axis; iron tyre, hub and spokes (or three planks held by a crossbar)
    m = Mesh(A); n = 16; P = lambda q, i, x: (x, q * np.cos(2 * np.pi * i / n), q * np.sin(2 * np.pi * i / n)); h = w / 2; ri = r * .97 if solid else r * .76
    for i in range(n):
        m.quad([P(r, i, -h), P(r, i, h), P(r, i + 1, h), P(r, i + 1, -h)], 'demir', [(0, .2), (1, .2), (1, .8), (0, .8)])
        for s in (1, -1):
            q = [P(r, i, s * h), P(r, i + 1, s * h), P(r * .93, i + 1, s * h * 1.02), P(r * .93, i, s * h * 1.02)]; m.quad(q if s > 0 else [q[1], q[0], q[3], q[2]], 'demir')
            if not solid: q = [P(r * .93, i, s * h * .9), P(r * .93, i + 1, s * h * .9), P(ri, i + 1, s * h * .9), P(ri, i, s * h * .9)]; m.quad(q if s > 0 else [q[1], q[0], q[3], q[2]], 'ahsap', [(i % 4 / 4, 0), ((i % 4 + 1) / 4, 0), ((i % 4 + 1) / 4, 1), (i % 4 / 4, 1)])
        if not solid: m.quad([P(ri, i, -h * .9), P(ri, i, h * .9), P(ri, i + 1, h * .9), P(ri, i + 1, -h * .9)][::-1], 'koyuahsap', [(0, 0), (.2, 0), (.2, 1), (0, 1)])
    if solid:
        for s in (1, -1):
            c = [P(r * .93, i, s * h * .9) for i in range(n)]; u = [(.5 + .48 * p[2] / r, .5 - .48 * p[1] / r) for p in c]
            for i in range(1, n - 1): m.tri([c[0], c[i], c[i + 1]] if s < 0 else [c[0], c[i + 1], c[i]], 'tahta', [u[0], u[i], u[i + 1]] if s < 0 else [u[0], u[i + 1], u[i]])
            for z in (-.42, .42): beam(m, *sorted((s * h * .85, s * h * 1.35)), -r * .74, r * .74, z * r - r * .08, z * r + r * .08, 'koyuahsap', skip='')
    else:
        for i in range(spokes // 2): t = np.pi * (i + .5) / (spokes / 2); a, b = np.cos(t) * r * .8, np.sin(t) * r * .8; pole(m, (0, -a, -b), (0, a, b), r * .062, 'acik', 4, along='u')
    for s in (1, -1): pole(m, (0, 0, 0), (s * h * 1.9, 0, 0), r * .2, 'koyuahsap', 8, 'b', 'uc', 'u'); pole(m, (s * h * 1.25, 0, 0), (s * h * 1.6, 0, 0), r * .225, 'demir', 8)
    return m
def bed(m, X, Z0, Z1, y, r, wz, wx, t=.07):   # two long beams, cross beams, axles
    for s in (1, -1): beam(m, s * X - t, s * X + t, y - t, y + t, Z0, Z1, 'ahsap'); [beam(m, s * X - t * 1.15, s * X + t * 1.15, y - t * 1.15, y + t * 1.15, z - .04, z + .04, 'demir') for z in (Z0 + .12, Z1 - .12)]
    for z in (Z0 + .22, Z1 - .22): beam(m, -X - .1, X + .1, y - t * .4, y + t * 1.5, z - .06, z + .06, 'koyuahsap')
    for z in wz: pole(m, (-wx, r, z), (wx, r, z), .05, 'koyuahsap', 6, along='u'); [beam(m, s * X - t, s * X + t, min(r, y - t) - .02, y - t, z - .09, z + .09, 'koyuahsap') for s in (1, -1)]
def lash(m, p, d, r): pole(m, tuple(np.array(p) - np.array(d) * .5), tuple(np.array(p) + np.array(d) * .5), r, 'ip', 8, along='u')      # rope wound round a joint
def clothflag(m, x0, x1, y0, y1, z, s=1, n=4):   # a cloth with a pointed hem, seen from both sides
    for i in range(n):
        a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n; q = [(a, y1, z), (b, y1, z), (b, y0, z), (a, y0, z)]; u = [(i / n, 0), ((i + 1) / n, 0), ((i + 1) / n, 1), (i / n, 1)]; m.quad(q, 'mavi', u); m.quad([q[1], q[0], q[3], q[2]], 'mavi', [u[1], u[0], u[3], u[2]])
        t = [(a, y0, z), (b, y0, z), ((a + b) / 2, y0 - (y1 - y0) * .45, z)]; m.tri([t[0], t[1], t[2]], 'mavi', [(0, .5), (1, .5), (.5, .8)]); m.tri([t[1], t[0], t[2]], 'mavi', [(0, .5), (1, .5), (.5, .8)])
def side(m, f): o = Mesh(m.at); f(o); m.join(o, lambda p: p); q = Mesh(m.at); f(q); k = len(m.P); m.join(q, lambda p: (-p[0], p[1], p[2])); [m.P.__setitem__(slice(i, i + 3), [m.P[i], m.P[i + 2], m.P[i + 1]]) or m.U.__setitem__(slice(i, i + 3), [m.U[i], m.U[i + 2], m.U[i + 1]]) for i in range(k, len(m.P), 3)]      # the same on the left

def ram(A):
    m = Mesh(A); Y = .42; bed(m, .42, -.95, .95, Y, .27, (.62, -.62), .52); H, R = 1.02, 1.56
    for z in (-.86, 0, .86):
        for s in (1, -1): pole(m, (s * .42, Y, z), (s * .47, H, z), .05, 'ahsap', 6); pole(m, (s * .62, H - .12, z), (-s * .05, R + .06, z), .045, 'koyuahsap', 6, 'ab', 'uc'); lash(m, (s * .47, H, z), (0, .09, 0), .068)
        beam(m, -.5, .5, H - .05, H + .03, z - .04, z + .04, 'ahsap')
    pole(m, (0, R, -1.12), (0, R, 1.16), .055, 'koyuahsap', 6, 'ab', 'uc', 'u')
    L = [(0, R + .07), (.30, 1.36), (.56, 1.05), (.74, .78)]; Z = np.linspace(-1.06, 1.08, 6)      # the hides: sagging a little between the poles, their edge uneven
    def yan(o):
        S = lambda i, j: (L[j][0] + (.03 if j == 3 and i % 2 else 0), L[j][1] - (.025 if i % 2 and 0 < j else 0) + (.05 if j == 3 and i % 2 else 0), Z[i])
        for i in range(5):
            for j in range(3):
                q = [S(i + 1, j), S(i, j), S(i, j + 1), S(i + 1, j + 1)]; u = [((i + 1) / 5, j / 3), (i / 5, j / 3), (i / 5, (j + 1) / 3), ((i + 1) / 5, (j + 1) / 3)]; o.quad(q, 'deri', u); d = lambda p: (p[0] - .03, p[1] - .035, p[2]); o.quad([d(q[1]), d(q[0]), d(q[3]), d(q[2])], 'kara')
            q = [S(i + 1, 3), S(i, 3), d(S(i, 3)), d(S(i + 1, 3))]; o.quad(q, 'koyuahsap')
        for z in (-.45, .45): [pole(o, (L[j][0], L[j][1] + .012, z), (L[j + 1][0], L[j + 1][1] + .012, z), .018, 'ip', 4, along='u') for j in range(3)]
    side(m, yan)
    for z, s in ((.98, 1), (-.98, -1)):      # painted boards under the gable
        q = [(-.1, 1.42, z), (.1, 1.42, z), (.46, 1.06, z), (-.46, 1.06, z)]; m.quad(q if s > 0 else [q[1], q[0], q[3], q[2]], 'tahta')
    beam(m, -.5, .5, 1.0, 1.12, .96, 1.03, 'nakis'); clothflag(m, -.46, -.2, .74, 1.0, 1.0, 1, 1); clothflag(m, .2, .46, .74, 1.0, 1.0, 1, 1)
    for s in (1, -1): beam(m, *sorted((s * .47, s * .505)), Y + .06, Y + .34, -.8, .8, 'tahta')
    k = Mesh(A); y = .80; pole(k, (0, y, -.98), (0, y, .84), .135, 'govdek', 10, 'a', 'uc', 'u'); [pole(k, (0, y, z - .035), (0, y, z + .035), .148, 'demir', 10) for z in (-.8, .08, .66)]
    for z in (-.5, .5):
        for s in (1, -1): pole(k, (s * .13, y, z), (s * .02, R - .02, z), .016, 'ip', 4, along='u')
        pole(k, (0, y, z - .03), (0, y, z + .03), .152, 'ip', 10, along='u')
    G = [(.148, .82), (.165, .95), (.15, 1.10), (.105, 1.26), (.075, 1.36), (.0, 1.39)]; n = 10      # the ram's head: long nose, curled horns
    q = lambda i, j: (G[j][0] * np.cos(2 * np.pi * i / n), y + (.03, .05, .03, -.02, -.045, -.04)[j] + G[j][0] * 1.08 * np.sin(2 * np.pi * i / n), G[j][1])
    for i in range(n):
        for j in range(5): k.quad([q(i, j + 1), q(i, j), q(i + 1, j), q(i + 1, j + 1)][::1], 'demir', [(i / n, j / 5), (i / n, (j + 1) / 5), ((i + 1) / n, (j + 1) / 5), ((i + 1) / n, j / 5)])
    def horn(o):
        T = np.linspace(-.5, 4.9, 12); C = [(.13 + .05 * i / 3.2, y + .03 + (.155 - .0085 * i) * np.sin(2.2 - t) * 1.0 + .01, .98 + (.155 - .0085 * i) * np.cos(2.2 - t) * -1.0) for i, t in enumerate(T)]
        for i in range(11): pole(o, C[i], C[i + 1], .05 - i * .0036, 'tunc', 6, 'b' if i == 10 else '', 'tunc', r1=.05 - (i + 1) * .0036)
        ball(o, .135, y + .045, 1.13, .022, 'kara', 6, 3)
    side(k, horn); k2 = Mesh(A); k2.join(k, lambda p: (p[0] * (1.25 if p[2] > .8 else 1), .8 + (p[1] - .8) * (1.25 if p[2] > .8 else 1), p[2] + .2 + max(0, p[2] - .82) * .22)); w = wheel(A, .27, .1, solid=True)
    return dict(govde=((0, 0, 0), m), log=((0, 0, 0), k2), **{'teker%d' % i: ((sx * .56, .27, z), w) for i, (sx, z) in enumerate(((1, .62), (-1, .62), (1, -.62), (-1, -.62)))}), dict(h=1.55)

def frame(m, X, y, H, za, zb, zc, big):   # two towers of leaning posts under the axle
    for s in (1, -1):
        x = s * X; a, b = (x, y, za), (x, y, zb); top = (x * .8, H, zc); r = .06 if not big else .07
        for p in (a, b): d = (np.array(top) - p) / np.linalg.norm(np.array(top) - p); pole(m, p, tuple(np.array(top) + d * .16), r, 'ahsap', 6, 'b', 'uc'); pole(m, (p[0], p[1] - .02, p[2]), tuple(np.array(p) + d * .1), r * 1.35, 'demir', 6)
        for t in ((.36, .72) if big else (.45,)): p, q = [tuple(np.array(c) + (np.array(top) - c) * t) for c in (a, b)]; pole(m, (p[0], p[1], p[2] + .07), (q[0], q[1], q[2] - .07), r * .7, 'koyuahsap', 5, 'ab', 'uc', 'u'); [lash(m, c, (0, .1, 0), r * 1.3) for c in (p, q)]
        pole(m, (s * (X + .36), y + .02, zc), tuple(np.array(top) * (1, .84, 1)), r * .72, 'koyuahsap', 5, 'b', 'uc'); lash(m, tuple(np.array(top) - (0, .02, 0)), (0, .16, 0), r * 1.75)
        beam(m, *sorted((s * X, s * (X + .42))), y - .05, y + .05, zc - .05, zc + .05, 'koyuahsap')
def stones(m, x, z, y, r, seed=1):
    g = np.random.default_rng(seed)
    for dx, dy, dz in ((-1, 0, -.6), (1, 0, -.6), (0, 0, .95), (0, 1.35, 0)): stone(m, x + dx * r, y + r * .8 + dy * r, z + dz * r, r * g.uniform(.9, 1.08), int(g.integers(99)))
def stone(m, x, y, z, r, seed=0):
    g = np.random.default_rng(seed); n, k = 7, 4; J = g.uniform(.86, 1.1, (n, k + 1)); p = lambda i, j: (x + r * J[i % n, j] * np.sin(np.pi * j / k) * np.sin(2 * np.pi * i / n), y + r * np.cos(np.pi * j / k), z + r * J[i % n, j] * np.sin(np.pi * j / k) * np.cos(2 * np.pi * i / n))
    for i in range(n):
        for j in range(k): m.quad([p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)], 'tas', [(i / n, j / k), ((i + 1) / n, j / k), ((i + 1) / n, (j + 1) / k), (i / n, (j + 1) / k)])
def sling(A, L, r):   # hangs from the arm's tip: two ropes, a hide pouch, the stone apart
    m = Mesh(A); n = 6
    for s in (1, -1): pole(m, (0, 0, 0), (s * r * .9, -L, 0), .013, 'ip', 4, along='u')
    p = lambda i, j: (r * 1.12 * np.cos(np.pi * i / n), -L - r * 1.12 * np.sin(np.pi * i / n) * (1 if j in (1, 2) else .96), (-.8, -.35, .35, .8)[j] * r)
    for i in range(n):
        for j in range(3): q = [p(i + 1, j), p(i, j), p(i, j + 1), p(i + 1, j + 1)]; u = [((i + 1) / n * .5, j / 3 * .5), (i / n * .5, j / 3 * .5), (i / n * .5, (j + 1) / 3 * .5), ((i + 1) / n * .5, (j + 1) / 3 * .5)]; m.quad(q, 'deri', u); m.quad([q[1], q[0], q[3], q[2]], 'deri', [u[1], u[0], u[3], u[2]])
    t = Mesh(A); stone(t, 0, 0, 0, r, 5); return m, t
def catapult(A):
    m = Mesh(A); Y = .44; bed(m, .46, -1.0, 1.0, Y, .30, (.66, -.66), .56); H = 1.62; frame(m, .46, Y, H, .62, -.62, 0, False)
    pole(m, (-.52, H, 0), (.52, H, 0), .055, 'koyuahsap', 8, 'ab', 'uc', 'u'); [pole(m, (s * .2 - .04, H, 0), (s * .2 + .04, H, 0), .085, 'demir', 8, 'ab') for s in (1, -1)]
    for i in range(5): beam(m, -.40, .40, Y + .07, Y + .10, -.86 + i * .15, -.73 + i * .15, 'acik')
    beam(m, -.46, .46, Y + .02, Y + .2, .97, 1.04, 'nakis'); stones(m, .02, -.42, Y + .1, .12, 3); clothflag(m, -.30, .30, Y - .28, Y + .02, 1.015, 1, 3)
    a = Mesh(A); pole(a, (0, 0, .62), (0, 0, -.3), .085, 'acik', 8, 'a', 'uc', 'u', r1=.072); pole(a, (0, 0, -.3), (0, 0, -1.78), .072, 'acik', 8, 'b', 'uc', 'u', r1=.034, rep=2)
    [lash(a, (0, 0, z), (0, 0, .1), r) for z, r in ((.14, .098), (-.14, .094), (-.62, .078), (-1.1, .066))]; pole(a, (0, 0, -1.78), (0, 0, -1.68), .05, 'demir', 6); pole(a, (-.34, 0, .56), (.34, 0, .56), .04, 'koyuahsap', 6, 'ab', 'uc', 'u'); lash(a, (0, 0, .56), (.1, 0, 0), .06)
    p = Mesh(A)      # the hauling ropes, each with its wooden grip
    for i, x in enumerate((-.31, -.2, -.09, .09, .2, .31)): L = .82 + .07 * ((i * 5) % 3); pole(p, (x, 0, 0), (x * 1.15, -L, 0), .014, 'ip', 4, along='u'); pole(p, (x * 1.15 - .05, -L, 0), (x * 1.15 + .05, -L, 0), .02, 'acik', 5, 'ab', 'uc', 'u')
    s, t = sling(A, .42, .15); w = wheel(A, .30, .09)
    return dict(govde=((0, 0, 0), m), kol=((0, H, 0), a), ipler=((0, 0, .56), p), sapan=((0, 0, -1.76), s), tas=((0, -.46, 0), t), **{'teker%d' % i: ((sx * .60, .30, z), w) for i, (sx, z) in enumerate(((1, .66), (-1, .66), (1, -.66), (-1, -.66)))}), dict(h=1.9)
def artillery(A):
    m = Mesh(A); Y = .46; bed(m, .56, -1.25, 1.25, Y, .32, (.86, -.86), .68, .08); H = 1.92; frame(m, .56, Y, H, .84, -.84, 0, True)
    pole(m, (-.62, H, 0), (.62, H, 0), .07, 'demir', 8, 'ab', 'demir'); [pole(m, (s * .2 - .05, H, 0), (s * .2 + .05, H, 0), .11, 'tunc', 8, 'ab') for s in (1, -1)]
    for i in range(6): beam(m, -.50, .50, Y + .08, Y + .11, -1.12 + i * .15, -.99 + i * .15, 'acik')
    beam(m, -.56, .56, Y + .02, Y + .24, 1.22, 1.30, 'nakis'); stones(m, .28, -.86, Y + .11, .13, 7)
    pole(m, (-.62, Y + .32, -.42), (.62, Y + .32, -.42), .075, 'ahsap', 8, 'ab', 'uc', 'u'); pole(m, (-.2, Y + .32, -.42), (.2, Y + .32, -.42), .1, 'ip', 8, along='u')      # the windlass
    for s in (1, -1): beam(m, *sorted((s * .5, s * .6)), Y + .07, Y + .42, -.5, -.34, 'koyuahsap'); [pole(m, (s * .68, Y + .32 - .24 * np.cos(t), -.42 - .24 * np.sin(t)), (s * .68, Y + .32 + .24 * np.cos(t), -.42 + .24 * np.sin(t)), .02, 'acik', 5, 'ab', 'uc') for t in (.4, 1.97)]
    a = Mesh(A); beam(a, -.085, .085, -.1, .1, -.5, .66, 'ahsap'); pole(a, (0, 0, -.45), (0, 0, -1.98), .085, 'ahsap', 8, 'b', 'uc', 'u', r1=.042, rep=2)
    for z, r in ((.5, .11), (.2, .11), (-.2, .11), (-.46, .11)): beam(a, -r, r, -r * 1.12, r * 1.12, z - .035, z + .035, 'demir')
    [lash(a, (0, 0, z), (0, 0, .1), r) for z, r in ((-.85, .088), (-1.3, .07))]; pole(a, (0, 0, -1.98), (0, 0, -1.86), .06, 'demir', 6); pole(a, (-.3, 0, .56), (.3, 0, .56), .05, 'demir', 6, 'ab')
    b = Mesh(A); B = lambda x, y: (x, y)      # the box of stones on its two iron straps
    for s in (1, -1): beam(b, s * .26 - .03, s * .26 + .03, -.42, .04, -.05, .05, 'demir')
    for (x0, z0), (x1, z1) in (((-.33, .3), (.33, .3)), ((.33, .3), (.33, -.3)), ((.33, -.3), (-.33, -.3)), ((-.33, -.3), (-.33, .3))): b.quad([(x0, -.34, z0), (x1, -.34, z1), (x1 * .88, -.92, z1 * .88), (x0 * .88, -.92, z0 * .88)], 'tahta')
    b.quad([(-.29, -.92, .264), (.29, -.92, .264), (.29, -.92, -.264), (-.29, -.92, -.264)], 'koyuahsap'); b.quad([(-.33, -.38, -.3), (.33, -.38, -.3), (.33, -.38, .3), (-.33, -.38, .3)], 'kara')
    for y, k in ((-.42, 1.03), (-.84, .93)): [beam(b, -.33 * k, .33 * k, y - .035, y + .035, *sorted((s * .3 * k, s * (.3 * k + .018))), 'demir') or beam(b, *sorted((s * .33 * k, s * (.33 * k + .018))), y - .035, y + .035, -.3 * k, .3 * k, 'demir') for s in (1, -1)]
    for i, (x, z) in enumerate(((-.18, -.13), (.14, -.15), (.2, .12), (-.12, .14), (.02, 0))): stone(b, x, -.33 + (.06 if i == 4 else 0), z, .13, i)
    clothflag(b, -.17, .17, -.78, -.5, .33, 1, 2); s, t = sling(A, .5, .19); w = wheel(A, .32, .11, 8)
    return dict(govde=((0, 0, 0), m), kol=((0, H, 0), a), kutu=((0, 0, .56), b), sapan=((0, 0, -1.94), s), tas=((0, -.54, 0), t), **{'teker%d' % i: ((sx * .73, .32, z), w) for i, (sx, z) in enumerate(((1, .86), (-1, .86), (1, -.86), (-1, -.86)))}), dict(h=2.1)
def cannon(A):
    m = Mesh(A); Y = .44; bed(m, .34, -.85, .62, Y, .32, (.40, -.55), .46)
    for z, y0 in ((.42, .86), (-.5, .74)):
        for s in (1, -1): pole(m, (s * .34, Y, z), (s * .1, y0, z * .96), .05, 'ahsap', 6)
    beam(m, -.13, .13, .80, .96, -1.1, .80, 'ahsap'); beam(m, -.05, .05, .96, .985, -1.0, .8, 'demir'); [beam(m, s * .1 - .035, s * .1 + .035, .96, 1.0, -1.05, .8, 'koyuahsap') for s in (1, -1)]; [beam(m, -.145, .145, .785, 1.005, z - .035, z + .035, 'demir') for z in (.2, -.55)]
    beam(m, -.2, .2, .74, 1.06, .56, .84, 'koyuahsap'); beam(m, -.215, .215, .80, 1.0, .60, .845, 'nakis'); clothflag(m, -.17, .17, .48, .74, .85, 1, 2)
    for s in (1, -1): beam(m, *sorted((s * .13, s * .2)), .68, 1.06, -1.08, -.88, 'koyuahsap')
    R = [(0, 0, .075), (.28, .10, .07), (.58, .12, .062), (.86, .02, .052), (1.08, -.16, .043), (1.22, -.33, .036), (1.36, -.38, .032), (1.48, -.33, .028)]      # the limb: bulges forward, its end turned forward again; horn inside, sinew outside
    def limb(s):
        o = Mesh(A)
        for i in range(7):
            (x0, z0, r0), (x1, z1, r1) = R[i], R[i + 1]; w0, w1 = r0 * .75, r1 * .75
            for f, n in ((1, 'sinir'), (-1, 'boynuz')): q = [(s * x0, w0 * 1.6, z0 + f * r0), (s * x1, w1 * 1.6, z1 + f * r1), (s * x1, -w1 * 1.6, z1 + f * r1), (s * x0, -w0 * 1.6, z0 + f * r0)]; o.quad(q if s * f > 0 else [q[1], q[0], q[3], q[2]], n, [(i / 7, 0), ((i + 1) / 7, 0), ((i + 1) / 7, 1), (i / 7, 1)])
            for f in (1, -1): q = [(s * x0, f * w0 * 1.6, z0 - r0), (s * x1, f * w1 * 1.6, z1 - r1), (s * x1, f * w1 * 1.6, z1 + r1), (s * x0, f * w0 * 1.6, z0 + r0)]; o.quad(q if s * f > 0 else [q[1], q[0], q[3], q[2]], 'koyuahsap', [(i / 7, 0), ((i + 1) / 7, 0), ((i + 1) / 7, 1), (i / 7, 1)])
        for i in (1, 3, 5): x, z, r = R[i]; dx, dz = R[i + 1][0] - x, R[i + 1][1] - z; pole(o, (s * x, 0, z), (s * (x + dx * .3), 0, z + dz * .3), r * 1.62, 'ip' if i < 5 else 'tunc', 8, along='u')
        x, z, r = R[7]; pole(o, (s * R[6][0], 0, R[6][1]), (s * (x + .03), 0, z + .02), .05, 'tunc', 6, 'b'); return o
    st = Mesh(A); pole(st, (0, 0, 0), (0, 0, 1), .014, 'ip', 4, along='u')      # half the string, one long: the game stretches it from the nock to the bow's end
    ok = Mesh(A); pole(ok, (0, 0, .02), (0, 0, 1.42), .034, 'acik', 7, 'a', 'uc', 'u'); q = [(.0, 1.86), (.075, 1.50), (.036, 1.42)]
    for i in range(4):
        c = lambda r, k: (r * np.sin(np.pi / 2 * k), r * np.cos(np.pi / 2 * k)); a0, a1, b0, b1 = c(q[1][0], i), c(q[1][0], i + 1), c(q[2][0], i), c(q[2][0], i + 1)
        ok.tri([(0, 0, q[0][1]), (*a1, q[1][1]), (*a0, q[1][1])][::-1], 'demir', [(0, 0), (1, 1), (.5, 1)]); ok.quad([(*a0, q[1][1]), (*a1, q[1][1]), (*b1, q[2][1]), (*b0, q[2][1])][::-1], 'demir')
    for t in (np.pi / 2, np.pi * 7 / 6, np.pi * 11 / 6):
        v = lambda r, z: (r * np.cos(t), r * np.sin(t), z); f = [v(.03, .5), v(.13, .36), v(.13, .1), v(.03, .06)]; ok.quad(f, 'mavi', [(0, 0), (.5, 0), (.5, .5), (0, .5)]); ok.quad(f[::-1], 'mavi', [(0, 0), (.5, 0), (.5, .5), (0, .5)])
    c = Mesh(A); pole(c, (-.36, 0, 0), (.36, 0, 0), .06, 'ahsap', 8, 'ab', 'uc', 'u'); pole(c, (-.11, 0, 0), (.11, 0, 0), .085, 'ip', 8, along='u'); [pole(c, (s * .33, -.26 * np.cos(t), -.26 * np.sin(t)), (s * .33, .26 * np.cos(t), .26 * np.sin(t)), .022, 'acik', 5, 'ab', 'uc') for s in (1, -1) for t in (.3, 1.87)]
    w = wheel(A, .32, .09)
    return dict(govde=((0, 0, 0), m), yayR=((.12, .92, .74), limb(1)), yayL=((-.12, .92, .74), limb(-1)), kiris=((0, .95, 0), st), ok=((0, 1.03, 0), ok), cark=((0, .93, -.98), c), **{'teker%d' % i: ((sx * .50, .32, z), w) for i, (sx, z) in enumerate(((1, .40), (-1, .40), (1, -.55), (-1, -.55)))}), dict(h=1.15, uc=[round(R[7][0], 3), round(R[7][1], 3)])

def solid(m, k=.62):   # corners -> points with soft normals over gentle edges, shared where all is the same
    P = np.array(m.P, float).reshape(-1, 3, 3); U = np.array(m.U, float).reshape(-1, 3, 2); n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); a = np.linalg.norm(n, axis=1); ok = a > 1e-9; P, U, n, a = P[ok], U[ok], n[ok], a[ok]; f = n / a[:, None]
    at = {}; key = np.round(P * 2000).astype(int)
    for i in range(len(P)):
        for j in range(3): at.setdefault(tuple(key[i, j]), []).append(i)
    V, T = {}, []; vs = []
    for i in range(len(P)):
        t = []
        for j in range(3):
            q = sum(n[b] for b in at[tuple(key[i, j])] if f[b] @ f[i] > k); q = q / np.linalg.norm(q); h = (*key[i, j], *np.round(U[i, j] * 4096).astype(int), *np.round(q * 40).astype(int))
            if h not in V: V[h] = len(vs); vs.append((P[i, j], q, (U[i, j, 0], 1 - U[i, j, 1])))
            t.append(V[h])
        T.append(t)
    v, nn, uv = (np.array(x) for x in zip(*vs)); return v, nn, uv, np.array(T)
def write(path, parts, meta):   # (as in tools/make-units.py)
    S = 12000; head = dict(meta, s=S, parts=[dict(n=n, p=[round(float(x), 4) for x in p], v=len(v), t=len(t)) for n, p, v, nn, uv, t in parts]); blob = b''
    for n, p, v, nn, uv, t in parts:
        assert len(v) < 65536 and abs(v).max() * S < 32767, n
        blob += np.round(v * S).astype('<i2').tobytes(); blob += np.round(nn * 127).astype('i1').tobytes(); blob += b'\0' * (len(blob) % 2); blob += np.round(np.clip(uv, 0, 1) * 65535).astype('<u2').tobytes(); blob += t.astype('<u2').tobytes()
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4); open(path, 'wb').write(struct.pack('<I', len(h)) + h + blob)
A = picture(); im = A.pack()
for n, f in dict(ram=ram, catapult=catapult, cannon=cannon, artillery=artillery).items():
    if ONLY and n not in ONLY: continue
    M, meta = f(A); parts = []; seen = {}
    for k, (p, m) in M.items():
        if k[:5] == 'teker' and k != 'teker0': meta.setdefault('teker', []).append([round(float(x), 4) for x in p]); continue
        if k == 'teker0': meta['teker'] = [[round(float(x), 4) for x in p]]
        parts.append((k, p, *solid(m)))
    write(os.path.join(OUT, n + '.bin'), parts, meta); im.save(os.path.join(OUT, n + '.webp'), quality=86, method=6); print(n, 'triangles', sum(len(q[5]) * (4 if q[0] == 'teker0' else 1) for q in parts), {q[0]: len(q[5]) for q in parts}, os.path.getsize(os.path.join(OUT, n + '.bin')) // 1024, 'KB +', os.path.getsize(os.path.join(OUT, n + '.webp')) // 1024)
