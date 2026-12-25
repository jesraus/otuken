# Ötüken - the walls, corner towers, archer towers and gates of the four wall ages: clean hand-laid shapes dressed in
# the drawn pictures (no generated mesh: straight edges, few triangles, one picture per set).
#   python tools/make-walls.py <dir with the drawings> <out dir>            (numpy + Pillow)
# Writes <out>/<set>.glb: one mesh per piece, all with the same picture. Units are tiles, the ground is y = 0.
#   duz0 duz1            one tile of a straight wall along x; a bay (post to post) is two tiles long, 0: its first tile
#   kol0+ kol1+ kol0- kol1-   from the middle of the tile to its +x / -x edge (corners, junctions, ends)
#   kose                 the slim tower of a corner, a junction or an end
#   okcu                 the archer tower (3x3 plot)
#   kapi                 the whole gate (3 tiles; its towers stand over the ends of the walls beside it)
import sys, os
from cutlib import *
from PIL import ImageDraw
SRC, OUT = sys.argv[1:3]; ONLY = sys.argv[3:]

# ---------- the pictures, put right ----------
def boya(p):   # (owner 2026-12-23: early Turks, no glazed tile) the turquoise tile band becomes one painted in madder red, like felt and kilim borders
    h, s, v = np.moveaxis(np.array(p.convert('HSV'), float), 2, 0); k = np.clip((s - 60) / 50, 0, 1) * ((h > 105) & (h < 145)); a = np.array(p, float)
    c = np.stack([v * .80 + 6, v * .30 + 10, v * .20 + 10], 2); return Image.fromarray((a + (c - a) * k[..., None]).clip(0, 255).astype(np.uint8))
def halka(p, x, y, r, rgb):   # a ring to pull the leaf by, on a round boss
    q = 4; w, h = p.size; o = p.resize((w * q, h * q), Image.BICUBIC); d = ImageDraw.Draw(o); x *= w * q; y *= h * q; r *= w * q; c = lambda k: tuple(min(255, int(v * k)) for v in rgb)
    def el(x, y, a, col, wd=0): d.ellipse((x - a, y - a, x + a, y + a), **(dict(outline=col, width=int(wd)) if wd else dict(fill=col)))
    g = .24 * r; s = .1 * r
    for dx, k in ((s, .22), (0, .8)): el(x + dx, y + r * .95 + dx, r, c(k), g)
    el(x - .03 * r, y + r * .92, r * .95, c(1.35), g * .35); el(x + s, y + s, r * .62, c(.22)); el(x, y, r * .6, c(.7)); el(x - .06 * r, y - .06 * r, r * .44, c(1.05)); el(x - .14 * r, y - .14 * r, r * .17, c(1.6))
    return o.resize((w, h), Image.LANCZOS)
def sade(rgb, x1, fills, src, r=.13, at=(.6, .36), patch=None):   # (owner 2026-12-23: "boynuz yapısını her yere koyma") plain planks and a ring where the horns were: the left leaf, x1 = where its iron edge starts
    def f(p):
        w, h = p.size; s = p.crop((0, int(src[0] * h), int(x1 * w), int(src[1] * h)))
        for a, b in fills: p.paste(s.resize((s.size[0], int(b * h) - int(a * h)), Image.BICUBIC), (0, int(a * h)))
        if patch: a, c, y0, y1 = patch; p.paste(p.crop((int(c * w), int(y0 * h), int(c * w) + int((x1 - a) * w), int(y1 * h))), (int(a * w), int(y0 * h)))
        return halka(p, *at, r, rgb)
    return f
ayna = lambda f: lambda p: f(p.transpose(0)).transpose(0)

# ---------- an upgraded archer tower ----------
# (owner 2026-12-23: "kuleler geliştirilebilir özelliklerde olmalı") each step adds a fighting gallery round the shaft with the owner's banners under it:
# okcu, okcu1 (one gallery), okcu2 (two). y: the floors, w: half the shaft, face: the piece and the part of its height that is the parapet
def kat(m, w, ys, k, face, part, beam, floor):
    for y in ys:
        g = w * 1.34; h = .62 * k
        def f(o, y=y):
            F = half(o, face, g, y, y + h, lin(y + h, y, *part)); sides(F, 0, g, y, y + h, g); sides(F, 0, g + .05, y - .04, y + .1, g + .05, z0=g - .05, sd='tb'); sides(F, 0, g + .04, y + h - .05, y + h + .05, g + .04, z0=g - .12, sd='tb')
            o.quad([(-g, y, g), (g, y, g), (w * .98, y - .42 * k, w * .98), (-w * .98, y - .42 * k, w * .98)], beam); o.quad([(g - .1, y + h, -(g - .1)), (-(g - .1), y + h, -(g - .1)), (-(g - .1), y, -(g - .1)), (g - .1, y, -(g - .1))][::-1], beam)
            banner(o, 0, y - .1, y - 1.35, w * .62, w + .12)
        four(m, f); top(m, g, y + .06, floor)

# ---------- the four sets ----------
def kutuk(m, x, z, r, y0, y1, tip, name='direk'):   # an upright log, six-sided, sharpened to a point
    c = [(x + r * np.cos(a), z + r * np.sin(a)) for a in np.arange(6) * np.pi / 3]
    for i in range(6):
        (xa, za), (xb, zb) = c[(i + 1) % 6], c[i]; u = i / 6
        m.quad([(xa, y1, za), (xb, y1, zb), (xb, y0, zb), (xa, y0, za)], name, [(u, 0), (u + 1 / 6, 0), (u + 1 / 6, 1), (u, 1)]); m.tri([(x, y1 + tip, z), (xb, y1, zb), (xa, y1, za)], name, [(u + .08, 0), (u + 1 / 6, .12), (u, .12)])
def kalas(m, a, b, t, name='kiris'):   # a beam of thickness t from a to b
    a, b = np.array(a, float), np.array(b, float); d = b - a; d /= np.linalg.norm(d); s = np.cross(d, (0, 1, 0) if abs(d[1]) < .9 else (0, 0, 1)); s /= np.linalg.norm(s); n = np.cross(s, d); s *= t; n *= t
    for p, q in ((s, n), (n, -s), (-s, -n), (-n, s)): m.quad([tuple(a + p + q), tuple(b + p + q), tuple(b + p - q), tuple(a + p - q)], name)
# (owner 2026-12-25: "surların çağlara göre gelişme sırası yanlış, en kötüden en iyiye göre gelişmeli") the first and poorest: rough stakes
# rammed into the ground and tied to a rail, no stone, no roofed towers; then kazik, toprak, tas
def cit():
    A = Atlas(SRC, 'kazik', size=(512, 512)); A.kind = {**dict.fromkeys('gal kiris direk kapi kapi2 zemin sur'.split(), 'ahsap'), 'cati': 'saz'}; A.cut('sur', 'sur', [(467, 278), (634, 266), (634, 823), (467, 839)], 200, 300)
    A.cut('gal', 'okcu', [(402, 178), (520, 178), (520, 262), (402, 258)], 120, 128); A.cut('cati', 'okcu', (240, 50, 522, 172), 200, 130); A.cut('kiris', 'okcu', (345, 664, 490, 686), 150, 34); A.cut('direk', 'okcu', (500, 590, 519, 800), 20, 200)
    A.cut('zemin', 'okcu', (345, 690, 495, 800), 100, 100); A.cut('bayrak', 'kapi', (490, 340, 536, 440), 24, 24); A.flat('koyu', (46, 29, 18)); im = A.pack(); M = {}
    B = (1.72, 1.98, 1.6, 1.86, 1.6, 1.98, 1.72)
    def lay(m, c, back):
        for s0, s1 in ((c[0], min(c[1], 0.)), (max(c[0], 0.), c[1])):
            if s1 - s0 < 1e-4: continue
            G = Face(m, 'sur', (lambda x, b=s1 <= 0: 1 + x / 2 if b else x / 2), lin(2.4, 0)); k = (s0, s1); K = Face(m, 'kiris', lambda x: (x + 1) / 2, lin(1.36, 1.2)); K.block(-1, 1, 1.2, 1.36, .23, .1, 'tb', clip=k)
            for i in range(-1, 8):      # the stakes, of uneven height (the same seen from the back); the thickest carries the rail
                post = i in (-1, 7); w = .16 if post else .121; cx = (0. if i < 0 else 2.) if post else .16 + .12 + i * .24; cx -= 0 if s1 > 0 else 2; ys = 2.02 if post else B[i]; r = w * 1.04; tp = .2 if post else .26
                if cx + r <= s0 + 1e-4 or cx - r >= s1 - 1e-4: continue
                p = [(cx - r, 0.), (cx - r * .5, r * .87), (cx + r * .5, r * .87), (cx + r, 0.)]; X = min(max(cx, s0), s1)
                for (xa, za), (xb, zb) in zip(p, p[1:]):
                    xa, xb = max(xa, s0), min(xb, s1)
                    if xb - xa < 1e-4: continue
                    m.quad([(xa, ys, za), (xb, ys, zb), (xb, 0, zb), (xa, 0, za)], 'sur', [(G.u(xa), G.v(ys)), (G.u(xb), G.v(ys)), (G.u(xb), 1), (G.u(xa), 1)]); m.tri([(X, ys + tp, 0), (xb, ys, zb), (xa, ys, za)], 'sur', [(G.u(X), .1), (G.u(xb), .2), (G.u(xa), .2)])
    M.update(walls(A, lay, .2))
    k = M['kose'] = Mesh(A)
    for x, z, h in ((-.2, -.2, 2.5), (.2, -.2, 2.35), (-.2, .2, 2.4), (.2, .2, 2.62), (0, 0, 2.9)): kutuk(k, x, z, .2, 0, h, .34)
    four(k, lambda o: (kalas(o, (-.44, 1.95, .4), (.44, 1.95, .4), .07), kalas(o, (-.44, .8, .4), (.44, .8, .4), .07))); flag(k, 0, 3.1, 0, .8)
    def kule(m, ys):
        w = .95; h = 5.1 + .35 * len(ys)
        def ayak(o):
            kutuk(o, w, w, .15, 0, h + 1.9, 0)
            for a, b in ((.25, 2.2), (2.3, h - .35)): kalas(o, (-w, a, w), (w, b, w), .07); kalas(o, (w, a, w - .1), (-w, b, w - .1), .07)
            for y in (2.25, h - .12): kalas(o, (-w - .2, y, w), (w + .2, y, w), .1)
            g = w * 1.26; F = half(o, 'gal', g, h, h + .85, lin(h + .85, h, .45, 1)); sides(F, 0, g, h, h + .8, g); o.quad([(g, h + .8, -g), (-g, h + .8, -g), (-g, h, -g), (g, h, -g)][::-1], 'zemin'); sides(half(o, 'kiris', g, h + .74, h + .88), 0, g + .04, h + .74, h + .88, g + .05, z0=g - .06, sd='tb')
        four(m, ayak); top(m, w * 1.26, h + .02); m.quad([(-w * 1.26, h, w * 1.26), (w * 1.26, h, w * 1.26), (w * 1.26, h, -w * 1.26), (-w * 1.26, h, -w * 1.26)], 'koyu')
        for x in (-.26, .26): kalas(m, (x, 0, w + .62), (x, h, w * 1.26 + .04), .05)      # the ladder
        for i in range(1, 11): t = i / 11; z = w + .62 + (w * .26 + .04 - .62) * t; kalas(m, (-.3, h * t, z), (.3, h * t, z), .035)
        kat(m, w * .96, ys, 1, 'gal', (.42, 1), 'kiris', 'zemin'); roof(m, w * 1.42, h + 1.85, h + 2.75, 'cati', TRI(A, 'cati', (240, 50, 522, 172), (512, 55), (252, 168), (521, 158))); flag(m, 0, h + 2.75, 0, .9)
    for n, ys in (('okcu', ()), ('okcu1', (2.4,)), ('okcu2', (1.8, 3.5))): M[n] = Mesh(A); kule(M[n], ys)
    g = M['kapi'] = Mesh(A)
    for s in (1, -1):
        kutuk(g, s * 1.42, 0, .24, 0, 3.1, .3); kutuk(g, s * 1.42, -.42, .15, 0, 2.2, .24); kutuk(g, s * 1.42, .42, .15, 0, 2.2, .24)
        kalas(g, (s * 1.42, 1.5, -.5), (s * 1.42, 1.5, .5), .08)
        x0, x1 = (.1, 1.2) if s > 0 else (-1.2, -.1); h = 1.95; lf = Mesh(A)      # a leaf of stakes, open towards the front
        for i in range(5): kutuk(lf, .12 + i * .23, 0, .115, .08, h - .1 * (i % 2), .2)
        for y in (.55, 1.45): kalas(lf, (0, y, .13), (1.12, y, .13), .06)
        c, n = np.cos(np.radians(64)), np.sin(np.radians(64)); f = lambda p: (-1.2 + p[0] * c - p[2] * n, p[1], .1 + p[0] * n + p[2] * c)
        if s < 0: g.join(lf, f)
        else: k = Mesh(A); k.join(lf, f); k.P = [(-p[0], p[1], p[2]) for p in k.P]; k.P = [k.P[i - i % 3 + (0, 2, 1)[i % 3]] for i in range(len(k.P))]; k.U = [k.U[i - i % 3 + (0, 2, 1)[i % 3]] for i in range(len(k.U))]; g.join(k, lambda p: p)
    kalas(g, (-1.75, 2.75, 0), (1.75, 2.75, 0), .13); kalas(g, (-1.6, 2.4, 0), (1.6, 2.4, 0), .08)
    for t in (0, 2): o = Mesh(A); banner(o, 0, 2.72, 1.75, .4, .16); g.join(o, turn(t))
    return im, M

def kazik():
    A = Atlas(SRC, 'kazik'); A.kind = {**dict.fromkeys('gal orme gov kiris direk kapi kapi2 kopru korkuluk zemin perde kiremit altin'.split(), 'ahsap'), 'sur': 'ahsap', 'ayak': 'tas', 'cati': 'saz'}; A.cut('sur', 'sur', [(467, 278), (634, 266), (634, 823), (467, 839)], 250, 400)
    A.cut('gal', 'okcu', [(402, 178), (520, 178), (520, 262), (402, 258)], 120, 128); A.cut('orme', 'kapi', (82, 316, 172, 388), 150, 76)
    A.cut('gov', 'okcu', [(407, 512), (520, 512), (520, 920), (407, 908)], 116, 560); A.cut('ayak', 'okcu', [(407, 909), (520, 921), (520, 1000), (387, 985)], 116, 100)
    A.cut('cati', 'okcu', (240, 50, 522, 172), 282, 183); A.cut('kiris', 'okcu', (345, 664, 490, 686), 150, 34); A.cut('direk', 'okcu', (500, 590, 519, 800), 20, 240)
    yaprak = sade((92, 84, 80), 1, ((0, .115), (.215, .725)), (.835, .955)); A.cut('kapi', 'kapi', (311, 470, 511, 938), 220, 380, yaprak); A.cut('kapi2', 'kapi', (515, 470, 712, 938), 220, 380, ayna(yaprak)); A.cut('kopru', 'kapi', (312, 416, 484, 482), 180, 60); A.cut('korkuluk', 'kapi', (312, 330, 484, 352), 180, 26)
    A.cut('zemin', 'okcu', (345, 690, 495, 800), 110, 110); A.cut('bayrak', 'kapi', (490, 340, 536, 440), 24, 24); A.flat('koyu', (46, 29, 18)); im = A.pack(); M = {}
    H = 2.95; v = lin(H, 0)
    def lay(m, c, back):
        F = Face(m, 'sur', (lambda x: (x / 2) % 1. if abs(x) > 1e-6 and abs(abs(x) - 2) > 1e-6 else (0. if x >= 0 else 1.)), v)
        # (the picture runs post to post; a bay laid round its post takes the end of one and the start of the next)
        for s0, s1 in ((c[0], min(c[1], 0.)), (max(c[0], 0.), c[1])):
            if s1 - s0 < 1e-4: continue
            G = Face(m, 'sur', (lambda x, b=s1 <= 0: 1 + x / 2 if b else x / 2), v); k = (s0, s1)
            G.block(-1, 1, 0, .56, .36, clip=k, z1b=.43); G.block(-1, 1, .56, .57, .36, 0, 't', clip=k, cap='ayak')
            for y0, y1, z in ((2.2, 2.36, .19), (.88, 1.05, .19), (1.52, 1.72, .185)): G.block(-1, 1, y0, y1, z, .1, 'tb', clip=k)
            G.block(-.27, .27, .56, H - .03, .2, 0, 'lrt', clip=k, cap='direk')
            for y0, y1 in ((2.17, 2.39), (.85, 1.08)): G.block(-.29, .29, y0, y1, .24, .1, 'lrtb', clip=k)
            for i in range(5):      # the stakes: half of a six-sided log each side, sharpened
                w = .146; cx = .27 + w + i * 2 * w - (0 if s1 > 0 else 2); r = w * 1.02
                if cx - r < s0 - 1e-6 and cx + r > s0 + 1e-6 and abs(s0) < .999 and s0 != 0: pass
                if cx + r <= s0 + 1e-4 or cx - r >= s1 - 1e-4: continue
                pts = [(cx - r, 0.), (cx - r * .5, r * .87), (cx + r * .5, r * .87), (cx + r, 0.)]; ys = 2.62 - .03 * ((i * 7) % 3)
                for (xa, za), (xb, zb) in zip(pts, pts[1:]):
                    xa, xb = max(xa, s0), min(xb, s1)
                    if xb - xa < 1e-4: continue
                    G.m.quad([(xa, ys, za), (xb, ys, zb), (xb, .5, zb), (xa, .5, za)], 'sur', [(G.u(xa), v(ys)), (G.u(xb), v(ys)), (G.u(xb), v(.5)), (G.u(xa), v(.5))])
                    G.m.tri([(min(max(cx, s0), s1), ys + .3, 0), (xb, ys, zb), (xa, ys, za)], 'sur', [(G.u(min(max(cx, s0), s1)), v(ys + .1)), (G.u(xb), v(ys - .08)), (G.u(xa), v(ys - .08))])
    M.update(walls(A, lay, .2))
    def tower(m, w, hb, frame, k=1.):
        f = .62 * k; y1 = f + hb; w2 = w * 1.0
        four(m, lambda o: sides(half(o, 'ayak', w * 1.32, 0, f), 0, w * 1.32, 0, f, w * 1.08, z1b=w * 1.32)); top(m, w * 1.09, f, 'kiris')
        V = bend([f, f + hb * .2, f + hb * .27, f + hb * .54, f + hb * .62, f + hb * .83, f + hb * .9, y1], [1, .81, .745, .43, .37, .17, .11, 0]); pw = .24 * w
        def body(o):
            F = half(o, 'gov', w, f, y1, V); n = 3; lw = (w - pw) / n
            for i in range(n):
                x0 = i * lw; sides(F, x0, x0 + lw, f, y1 - .28 * k, w - .06)
                for s, G in zip((1, -1), F): c = s * (x0 + lw / 2); o.tri([(c, y1, w - .14), (c + lw / 2, y1 - .28 * k, w - .06), (c - lw / 2, y1 - .28 * k, w - .06)], 'gov', [(x0 / w + lw / 2 / w, 0), (x0 / w + (lw if s > 0 else 0) / w, .065), (x0 / w + (0 if s > 0 else lw) / w, .065)])
            sides(F, w - pw, w + .03, f, y1 + (.02 if not frame else .02), w + .03, z0=w - .08, sd='lt')
            for a, b, z in ((.2, .27, .02), (.83, .9, .02), (.54, .62, .015)): sides(F, 0, w - pw, f + hb * a, f + hb * b, w + z, z0=w - .06, sd='tb')
            for a, b in ((.195, .275), (.825, .905)): sides(F, w - pw - .03, w + .06, f + hb * a, f + hb * b, w + .06, z0=w - .02, sd='ltb')
        four(m, body); y = y1
        if frame:            # the open upper half: four posts, crossed braces, a core of logs
            y2 = y1 + frame; c = w * .5
            def up(o):
                o.quad([(-c, y2, c), (c, y2, c), (c, y1 - .4, c), (-c, y1 - .4, c)], 'zemin'); r = pw * .72
                for s in (1, -1):
                    a, b = (w - r, w + .02) if s > 0 else (-w - .02, -w + r)
                    o.quad([(a, y2, w + .02), (b, y2, w + .02), (b, y1 - .02, w + .02), (a, y1 - .02, w + .02)], 'direk')
                    i = w - r; o.quad([(s * i, y2, w + .02 if s > 0 else i), (s * i, y2, i if s > 0 else w + .02), (s * i, y1 - .02, i if s > 0 else w + .02), (s * i, y1 - .02, w + .02 if s > 0 else i)][::-1] if s > 0 else [(s * i, y2, w + .02), (s * i, y2, i), (s * i, y1 - .02, i), (s * i, y1 - .02, w + .02)], 'direk')
                    t = .075 * k; e = w - r * .6; ya, yb = y1 + .08, y2 - .12; z = w - .02 - (0 if s > 0 else .05); d = np.array([2 * e * s, yb - ya]); d /= np.linalg.norm(d); nx, ny = -d[1] * t * s, d[0] * t * s
                    p0, p1 = (-e * s, ya), (e * s, yb); q = [(p0[0] + nx, p0[1] + ny, z), (p1[0] + nx, p1[1] + ny, z), (p1[0] - nx, p1[1] - ny, z), (p0[0] - nx, p0[1] - ny, z)]; o.quad(q if s > 0 else [q[1], q[0], q[3], q[2]], 'kiris')
            four(m, up); y = y2
        g = w * 1.2; gh = 1.15 * k      # the gallery under its thatched roof
        def gal(o):
            V2 = lin(y + gh, y); F = half(o, 'gal', g, y, y + gh, V2); sides(F, 0, g, y, y + gh * .78, g); r = .2 * g
            sides(F, 0, g + .04, y - .02, y + gh * .27, g + .04, z0=g - .05, sd='tb'); sides(F, g - r, g + .02, y + gh * .2, y + gh, g + .02, z0=g - r, sd='l')
            o.quad([(-g, y, g), (g, y, g), (w * .9, y - .3 * k, w * .9), (-w * .9, y - .3 * k, w * .9)], 'kiris')
        four(m, gal); top(m, g, y + gh * .5); four(m, lambda o: o.quad([(g - .06, y + gh * .78, -(g - .06)), (-(g - .06), y + gh * .78, -(g - .06)), (-(g - .06), y + gh * .5, -(g - .06)), (g - .06, y + gh * .5, -(g - .06))][::-1], 'kiris') if 0 else None)
        ry = y + gh; rh = 1.0 * k * (w / .62 if w < .62 else 1); roof(m, g * 1.32, ry, ry + rh, 'cati', TRI(A, 'cati', (240, 50, 522, 172), (512, 55), (252, 168), (521, 158))); flag(m, 0, ry + rh, 0, k)
    M['kose'] = Mesh(A); tower(M['kose'], .56, 2.75, 0, .8); 
    for n, ys in (('okcu', ()), ('okcu1', (2.9,)), ('okcu2', (2.0, 3.75))): M[n] = Mesh(A); tower(M[n], .92, 3.7 + .35 * len(ys), 2.3); kat(M[n], .92, ys, 1, 'gal', (.42, 1), 'kiris', 'zemin')
    g = M['kapi'] = Mesh(A); t = Mesh(A); tower(t, .5, 2.75, 0, .78)
    for s in (1, -1): g.join(t, shift(s * 1.62))
    for back in (0, 1):
        o = Mesh(A)
        for s in (1, -1):
            a, b = (0, 1.3) if s > 0 else (-1.3, 0); uv = [(0, 0), (1, 0), (1, 1), (0, 1)]; fl = [(1, 0), (0, 0), (0, 1), (1, 1)]; z = .3
            o.quad([(a, 2.72, z), (b, 2.72, z), (b, 2.36, z), (a, 2.36, z)], 'kopru', fl if s > 0 else uv); o.quad([(a, 3.22, z), (b, 3.22, z), (b, 3.1, z), (a, 3.1, z)], 'korkuluk', uv); o.quad([(a, 2.98, z), (b, 2.98, z), (b, 2.88, z), (a, 2.88, z)], 'korkuluk', uv)
            for x in (.36, .98): x *= s; o.quad([(x - .05, 3.25, z + .02), (x + .05, 3.25, z + .02), (x + .05, 2.7, z + .02), (x - .05, 2.7, z + .02)], 'direk')
        o.quad([(-1.3, 2.7, 0), (1.3, 2.7, 0), (1.3, 2.7, .3), (-1.3, 2.7, .3)], 'zemin'); o.quad([(-1.3, 2.36, .3), (1.3, 2.36, .3), (1.3, 2.36, 0), (-1.3, 2.36, 0)], 'koyu')
        banner(o, 0, 3.2, 2.0, .3, .33); g.join(o, turn(2) if back else (lambda p: p))
    leaves(g, 1.18, 2.34, 'kapi', 'kapi2'); return im, M

def TRI(A, name, box, *pts):   # points of a drawing -> places in the piece cut from it (a little inside, clear of the background)
    x0, y0, x1, y1 = box; P = [np.array([(x - x0) / (x1 - x0), (y - y0) / (y1 - y0)]) for x, y in pts]; c = sum(P) / 3; return [p + (c - p) * .035 for p in P]
def banner(o, x, y1, y0, w, z):
    m = (y0 + .16); p = [(x - w / 2, y1, z), (x + w / 2, y1, z), (x + w / 2, y0, z), (x, m, z), (x - w / 2, y0, z)]
    o.quad([p[0], p[1], (x + w / 2, m, z), (x - w / 2, m, z)], 'bayrak'); o.tri([(x - w / 2, m, z), p[3], p[4]], 'bayrak', [(0, 0), (1, 0), (0, 1)]); o.tri([(x + w / 2, m, z), p[2], p[3]], 'bayrak', [(1, 0), (1, 1), (0, 0)])
def leaves(g, w, h, a, b, ang=62, z=.2):   # the two door leaves stand open towards the front
    c, n = np.cos(np.radians(ang)), np.sin(np.radians(ang))
    for s, name in ((-1, a), (1, b)):
        o = Mesh(g.at); t = .045; q = lambda z, f: [(0, h, z), (w, h, z), (w, 0, z), (0, 0, z)] if f else [(w, h, z), (0, h, z), (0, 0, z), (w, 0, z)]; U = [(0, 0), (1, 0), (1, 1), (0, 1)] if s < 0 else [(1, 0), (0, 0), (0, 1), (1, 1)]; R = [U[1], U[0], U[3], U[2]]
        o.quad(q(t, 1), name, U); o.quad(q(-t, 0), name, R); o.quad([(w, h, t), (w, h, -t), (w, 0, -t), (w, 0, t)], 'direk'); o.quad([(0, h, -t), (w, h, -t), (w, h, t), (0, h, t)], 'direk')
        f = lambda p: (-w + p[0] * c - p[2] * n, p[1], z + p[0] * n + p[2] * c)
        if s < 0: g.join(o, f)
        else:
            k = Mesh(g.at); k.P = [f(p) for p in o.P]; k.U = o.U; k.P = [(-p[0], p[1], p[2]) for p in k.P]
            for i in range(0, len(k.P), 3): k.P[i + 1], k.P[i + 2] = k.P[i + 2], k.P[i + 1]; u = list(k.U); u[i + 1], u[i + 2] = u[i + 2], u[i + 1]; k.U = u
            g.P += k.P; g.U += k.U
def walls(A, lay, hw):
    M = {}
    for p in (0, 1): M[f'duz{p}'] = run(A, p, p + 1, lay, p + .5); M[f'kol{p}+'] = run(A, p + .5 - hw, p + 1, lay, p + .5); M[f'kol{p}-'] = run(A, p, p + .5 + hw, lay, p + .5)
    return M

def toprak():
    A = Atlas(SRC); A.kind = {**dict.fromkeys('gal orme gov kiris direk kapi kapi2 kopru korkuluk zemin perde kiremit altin'.split(), 'ahsap'), 'sur': 'kerpic', 'ayak': 'tas', 'cati': 'saz', 'gov': 'kerpic', 'mazgal': 'kerpic', 'tabla': 'kerpic', 'kemer': 'kerpic'}; A.cut('sur', 'sur', [(485, 388), (650, 375), (650, 823), (485, 839)], 250, 400); A.cut('kiremit', 'kapi', (330, 263, 738, 345), 300, 100)
    f = 'kazik/okcu-toprak'; A.cut('gal', f, (405, 163, 516, 262), 116, 150); A.cut('gov', f, [(430, 297), (516, 300), (516, 892), (430, 876)], 112, 740); A.cut('ayak', f, [(430, 877), (516, 893), (520, 1000), (404, 984)], 112, 130)
    A.cut('cati', f, (280, 50, 518, 160), 238, 165); A.cut('kiris', 'kapi', (128, 752, 258, 781), 150, 34); A.cut('direk', 'kapi', (100, 526, 122, 742), 24, 200); A.cut('zemin', 'kapi', (118, 336, 184, 394), 90, 90)
    def clean(p):   # (the banner hangs over the inner top corner of the leaf: planks from further down in its place)
        w, h = p.size; x = int(w * (500 - 353) / 176) - 3; y = int(h * (552 - 507) / 403); p.paste(p.crop((x, int(h * .3), w, int(h * .3) + y)), (x, 0)); return p
    yaprak = lambda p: sade((150, 104, 52), .86, ((.17, .54),), (.635, .81), at=(.62, .27), patch=(.5, .1, .535, .62))(clean(p))
    A.cut('kapi', 'kapi', (353, 507, 529, 910), 210, 380, yaprak); A.cut('kapi2', 'kapi', (529, 507, 701, 910), 210, 380, ayna(yaprak))
    A.cut('perde', 'kapi', (315, 348, 500, 486), 200, 150); A.cut('bayrak', 'kapi', (506, 400, 550, 500), 24, 24); A.flat('koyu', (43, 26, 17)); im = A.pack(); M = {}
    H = 2.98; v = lin(H, 0)
    def lay(m, c, back):
        for s0, s1 in ((c[0], min(c[1], 0.)), (max(c[0], 0.), c[1])):
            if s1 - s0 < 1e-4: continue
            G = Face(m, 'sur', (lambda x, b=s1 <= 0: 1 + x / 2 if b else x / 2), v); k = (s0, s1)
            G.block(-1, 1, 0, .67, .37, clip=k, z1b=.44); G.block(-1, 1, .67, .68, .37, .2, 't', clip=k, cap='ayak'); G.block(-1, 1, .67, 1.92, .28, clip=k); G.block(-1, 1, .67, .84, .33, .28, 'tb', clip=k)
            G.block(-1, 1, 1.9, 2.08, .35, .26, 'tb', clip=k); G.block(-1, 1, 2.08, 2.64, .31, 0, 't', clip=k); G.block(-1, 1, 2.52, 2.65, .335, .25, 'tb', clip=k)
            G.block(-.17, .17, .67, H, .375, .2, 'lr', clip=k); G.block(-.2, .2, 1.86, 2.13, .41, .28, 'lrtb', clip=k)
            u = lambda x: ((x + 2) / 2) % 1.; a, b = u(s0 + 1e-4), u(s1 - 1e-4); e, y0, y1 = .5, 2.95, 3.4
            m.quad([(s0, y1, 0), (s1, y1, 0), (s1, y0, e), (s0, y0, e)], 'kiremit', [(a, 0), (b, 0), (b, 1), (a, 1)]); m.quad([(s0, y0, e), (s1, y0, e), (s1, y0 - .07, e), (s0, y0 - .07, e)], 'kiremit', [(a, .9), (b, .9), (b, 1), (a, 1)])
    M.update(walls(A, lay, .36))
    for n in M:                       # the gable where an arm ends
        if n[0] == 'k':
            s = 1 if n[-1] == '-' else -1; x = s * .36; p = [(x, 3.4, 0), (x, 2.95, .5), (x, 2.95, -.5)]; M[n].tri(p if s > 0 else [p[0], p[2], p[1]], 'zemin', [(.5, 0), (1, 1), (0, 1)])
            q = [(x, 2.64, .3), (x, 2.64, -.3), (x, 0, -.4), (x, 0, .4)]; M[n].quad(q if s > 0 else [q[1], q[0], q[3], q[2]], 'sur', [(.1, .12), (.5, .12), (.5, 1), (.1, 1)])
    def tower(m, w, hb, cut, k=1.):
        f0 = .8 * k; y1 = f0 + hb; four(m, lambda o: sides(half(o, 'ayak', w * 1.34, 0, f0), 0, w * 1.34, 0, f0, w * 1.06, z1b=w * 1.34)); top(m, w * 1.07, f0, 'kiris'); pw = .27 * w
        V = lin(y1, f0, 0, 1) if not cut else bend([f0, f0 + hb * .14, y1], [1, .9, .4]); V = V if not cut else (lambda y: float(np.interp(y, [f0, f0 + .22 * k, f0 + .221 * k, y1], [1, .945, .36, 0])))
        def body(o):
            F = half(o, 'gov', w, f0, y1, V); sides(F, 0, w - pw, f0, y1, w - .05); sides(F, w - pw, w + .02, f0, y1, w + .02, z0=w - .06, sd='l'); sides(F, 0, w - pw, f0, f0 + .2 * k, w, z0=w - .06, sd='t')
            if not cut: a, b = y1 - hb * .43, y1 - hb * .385; sides(F, 0, w - pw, a, b, w + .01, z0=w - .06, sd='tb'); sides(F, w - pw - .03, w + .07, a - .04, b + .04, w + .07, z0=w - .02, sd='ltb')
            sides(F, w - pw - .03, w + .06, y1 - .24 * k, y1, w + .06, z0=w - .02, sd='lb'); sides(F, w - pw - .03, w + .06, f0, f0 + .26 * k, w + .06, z0=w - .02, sd='lt')
        four(m, body); y = y1 + .22 * k; g = w * 1.24; gh = 1.3 * k
        def gal(o):
            F = half(o, 'gal', g, y, y + gh); r = .22 * g; sides(F, 0, g, y, y + gh * .68, g); sides(F, 0, g + .04, y - .02, y + gh * .24, g + .04, z0=g - .06, sd='tb'); sides(F, g - r, g + .02, y + gh * .2, y + gh, g + .02, z0=g - r, sd='l'); sides(F, g - r - .04, g + .08, y - .05, y + gh * .28, g + .08, z0=g - .02, sd='ltb')
            o.quad([(-g, y, g), (g, y, g), (w * .96, y1 - .12 * k, w * .96), (-w * .96, y1 - .12 * k, w * .96)], 'kiris')
        four(m, gal); top(m, g, y + gh * .5); ry = y + gh; rh = 1.05 * k; roof(m, g * 1.3, ry, ry + rh, 'cati', TRI(A, 'cati', (280, 50, 518, 160), (512, 54), (290, 151), (517, 153))); flag(m, 0, ry + rh, 0, k)
    M['kose'] = Mesh(A); tower(M['kose'], .6, 2.5, 1, .84); 
    for n, ys in (('okcu', ()), ('okcu1', (3.9,)), ('okcu2', (2.7, 4.75))): M[n] = Mesh(A); tower(M[n], .86, 5.7 + .35 * len(ys), 0); kat(M[n], .86, ys, 1, 'gal', (.3, 1), 'kiris', 'zemin')
    g = M['kapi'] = Mesh(A); t = Mesh(A); tower(t, .56, 2.55, 1, .8)
    for s in (1, -1): g.join(t, shift(s * 1.66))
    for back in (0, 1):
        o = Mesh(A); y0, y1 = 2.36, 3.3
        for s in (1, -1):
            F = Face(o, 'perde', (lambda x, s=s: 1 - s * x / 1.3), lin(y1, y0)); a = lambda x0, x1: (x0, x1) if s > 0 else (-x1, -x0)
            F.block(*a(0, 1.3), y0, y0 + .72, .32); F.block(*a(0, 1.3), y0, y0 + .3, .37, .3, 'tb')
            for x in (.32, 1.2): F.block(*a(x - .07, x + .07), y0, y1, .38, .1, 'lr')
            o.quad([(a(1.12, 1.3)[0], y0, .3), (a(1.12, 1.3)[1], y0, .3), (a(1.12, 1.3)[1], 0, .3), (a(1.12, 1.3)[0], 0, .3)], 'direk')
        o.quad([(-1.3, y1 + .42, 0), (1.3, y1 + .42, 0), (1.3, y1 - .04, .58), (-1.3, y1 - .04, .58)], 'kiremit', [(0, 0), (1, 0), (1, 1), (0, 1)]); o.quad([(-1.3, y0 + .72, 0), (1.3, y0 + .72, 0), (1.3, y0 + .72, .32), (-1.3, y0 + .72, .32)], 'koyu'); o.quad([(-1.3, y0, .32), (1.3, y0, .32), (1.3, y0, 0), (-1.3, y0, 0)], 'koyu')
        banner(o, 0, y1 - .15, y0 - .28, .36, .4); g.join(o, turn(2) if back else (lambda p: p))
    leaves(g, 1.14, 2.34, 'kapi', 'kapi2'); return im, M

def gri(p):   # cut grey stone (the sandy drawing stood too near the rammed earth of the age before); the red band stays
    p = boya(p); h, s, v = np.moveaxis(np.array(p.convert('HSV'), float), 2, 0); k = 1 - np.clip((s - 135) / 25, 0, 1); g = (v * .94)[..., None] * np.array([.985, .99, 1.0]); a = np.array(p, float) * .97; t = (.74 * k)[..., None]; return Image.fromarray((a + (g - a) * t).clip(0, 255).astype(np.uint8))
def tas():
    A = Atlas(SRC, 'tas'); A.kind = {**dict.fromkeys('gal orme gov kiris direk kapi kapi2 kopru korkuluk zemin perde kiremit altin'.split(), 'ahsap'), 'sur': 'tas', 'ayak': 'tas', 'cati': 'ahsap', 'mazgal': 'tas', 'tabla': 'tas', 'kemer': 'tas', 'cini': 'tas', 'kusak': 'tas', 'gov': 'tas', 'zemin': 'tas', 'altin': 'tas'}; A.cut('sur', 'sur', [(478, 300), (646, 290), (646, 835), (478, 846)], 250, 400, gri); A.cut('mazgal', 'sur', [(500, 560), (620, 556), (620, 640), (500, 644)], 120, 84, gri)
    A.cut('gov', 'okcu', [(439, 345), (516, 345), (516, 937), (439, 928)], 104, 740, gri); A.cut('ayak', 'okcu', [(439, 928), (516, 937), (516, 1002), (425, 990)], 104, 100, gri); A.cut('tabla', 'okcu', (383, 262, 515, 283), 150, 34, gri)
    A.cut('cati', 'okcu', (300, 54, 520, 196), 220, 213); A.cut('direk', 'kapi', (64, 372, 93, 600), 26, 190); A.cut('zemin', 'kule', [(277, 480), (493, 500), (493, 700), (277, 690)], 110, 110, gri); A.cut('altin', 'kapi', (177, 60, 183, 105), 10, 60)
    A.cut('kapi', 'kapi', (340, 441, 512, 932), 210, 400); A.cut('kapi2', 'kapi', (512, 441, 686, 932), 210, 400); A.cut('kemer', 'kapi', (302, 342, 512, 440), 210, 98, gri); A.cut('cini', 'kapi', (304, 445, 332, 930), 26, 300, gri)
    A.cut('kusak', 'kapi', (96, 402, 266, 450), 160, 45, boya); A.cut('bayrak', 'kapi', (160, 520, 212, 640), 24, 24); A.flat('koyu', (38, 30, 26)); im = A.pack(); M = {}
    H = 3.12; v = lin(H + .06, 0); ST = ((0, .8, 0.), (.8, 1, -.05))      # (owner 2026-12-25: the stepped ones looked broken) an even merlon under a cap stone: height from, to, how far in
    def merlon(m, x, y, w, h, z1, z0, clip=(-9, 9), back=True):
        F = Face(m, 'mazgal', lin(x - w / 2, x + w / 2), lin(y + h, y))
        for a, b, i in ST:
            x0, x1 = x - w / 2 + i * w, x + w / 2 - i * w; F.block(x0, x1, y + a * h, y + b * h, z1, z0, 'lrt', clip=clip)
            x0, x1 = max(x0, clip[0]), min(x1, clip[1])
            if back and x1 - x0 > 1e-4: m.quad([(x1, y + b * h, z0), (x0, y + b * h, z0), (x0, y + a * h, z0), (x1, y + a * h, z0)], 'mazgal', [(F.u(x1), F.v(y + b * h)), (F.u(x0), F.v(y + b * h)), (F.u(x0), F.v(y + a * h)), (F.u(x1), F.v(y + a * h))])
    def lay(m, c, back):
        for s0, s1 in ((c[0], min(c[1], 0.)), (max(c[0], 0.), c[1])):
            if s1 - s0 < 1e-4: continue
            G = Face(m, 'sur', (lambda x, b=s1 <= 0: 1 + x / 2 if b else x / 2), v); k = (s0, s1)
            G.block(-1, 1, 0, .69, .4, clip=k, z1b=.5); G.block(-1, 1, .69, .7, .4, .2, 't', clip=k, cap='ayak'); G.block(-1, 1, .69, 2.5, .33, clip=k); G.block(-1, 1, 2.48, 2.56, .37, .3, 'tb', clip=k); G.block(-1, 1, 2.56, 2.86, .345, clip=k); G.block(-1, 1, 2.86, H - .02, .395, 0, 'tb', clip=k)
            G.block(-.23, .23, .56, H + .02, .42, 0, 'lrt', clip=k, cap='direk')
            for i in range(-2, 3): merlon(m, i * 2 / 3 * .75 if 0 else i / 2, H - .02, .3, .6, .39, .17, k)
            G.block(-1, 1, H - .02, H + .2, .36, .17, 't', clip=k); m.quad([(s1, H + .2, .17), (s0, H + .2, .17), (s0, H - .02, .17), (s1, H - .02, .17)], 'zemin')
    M.update(walls(A, lay, .4))
    for n in M: M[n].P = [(p[0], p[1] * 1.13, p[2]) for p in M[n].P]      # (the highest of the four)
    def tower(m, w, hb, cut, k=1.):
        f0 = .74 * k; y1 = f0 + hb; four(m, lambda o: sides(half(o, 'ayak', w * 1.3, 0, f0), 0, w * 1.3, 0, f0, w * 1.08, z1b=w * 1.3)); top(m, w * 1.09, f0, 'koyu'); pw = .27 * w
        V = lin(y1, f0) if not cut else (lambda y: float(np.interp(y, [f0, y1], [.55, 0])))
        def body(o): F = half(o, 'gov', w, f0, y1, V); sides(F, 0, w - pw, f0, y1, w - .05); sides(F, w - pw, w + .02, f0, y1, w + .02, z0=w - .06, sd='l')
        four(m, body); y = y1; n = 4; g = w * 1.46
        for i in range(n):          # the stepped stone lip that carries the platform
            a = w + (g - w) * (i + 1) / n; h = .15 * k
            def lip(o, a=a, y=y, h=h): sides(half(o, 'tabla', a, y, y + h), 0, a, y, y + h, a); b = a - (g - w) / n; o.quad([(-a, y, a), (a, y, a), (b, y, b), (-b, y, b)], 'zemin')
            four(m, lip); y += h
        top(m, g, y); mw = g * .3
        def par(o):
            for s in (-.85, 0, .85): merlon(o, s * g, y, mw, .56 * k, g - .02, g - .16)
            p = .1 * k; i = w * .86; o.quad([(i - 2 * p, y + 1.25 * k, i), (i, y + 1.25 * k, i), (i, y, i), (i - 2 * p, y, i)], 'direk'); o.quad([(-i, y + 1.25 * k, i), (-i + 2 * p, y + 1.25 * k, i), (-i + 2 * p, y, i), (-i, y, i)], 'direk')
            o.quad([(i - 2 * p, y + 1.25 * k, i - 2 * p), (i - 2 * p, y + 1.25 * k, i), (i - 2 * p, y, i), (i - 2 * p, y, i - 2 * p)], 'direk'); o.quad([(-i + 2 * p, y + 1.25 * k, i), (-i + 2 * p, y + 1.25 * k, i - 2 * p), (-i + 2 * p, y, i - 2 * p), (-i + 2 * p, y, i)], 'direk')
        four(m, par); ry = y + 1.25 * k; rh = 1.35 * k * w / .8 if w > .7 else 1.0 * k; roof(m, w * 1.24, ry, ry + rh, 'cati', TRI(A, 'cati', (300, 54, 520, 196), (512, 60), (312, 189), (517, 180))); flag(m, 0, ry + rh, 0, k, 'altin')
    M['kose'] = Mesh(A); tower(M['kose'], .62, 3.5, 1, .84); 
    for n, ys in (('okcu', ()), ('okcu1', (4.3,)), ('okcu2', (3.0, 5.3))): M[n] = Mesh(A); tower(M[n], .84, 6.5 + .35 * len(ys), 0); kat(M[n], .84, ys, 1, 'kusak', (0, 1), 'tabla', 'zemin')
    g = M['kapi'] = Mesh(A); t = Mesh(A); tower(t, .58, 3.7, 1, .82)
    for s in (1, -1): g.join(t, shift(s * 1.66))
    for back in (0, 1):
        o = Mesh(A); y0, y1 = 2.5, 3.5
        for s in (1, -1):
            F = Face(o, 'kemer', (lambda x, s=s: 1 - s * x / 1.32), lin(y1, y0)); a = lambda x0, x1: (x0, x1) if s > 0 else (-x1, -x0); F.block(*a(0, 1.32), y0, y1, .36); F.block(*a(0, 1.32), y1 - .47, y1, .41, .3, 'tb'); x = a(1.12, 1.32)
            o.quad([(x[0], y0, .36), (x[1], y0, .36), (x[1], 0, .36), (x[0], 0, .36)], 'cini'); i = s * 1.12; q = [(i, y0, .36), (i, y0, 0), (i, 0, 0), (i, 0, .36)]; o.quad(q if s < 0 else [q[1], q[0], q[3], q[2]], 'cini'); [merlon(o, s * x, y1, .3, .6, .39, .2) for x in (.25, .75, 1.2)]
        o.quad([(-1.32, y1 - .01, 0), (1.32, y1 - .01, 0), (1.32, y1 - .01, .41), (-1.32, y1 - .01, .41)], 'zemin'); o.quad([(-1.32, y0, .36), (1.32, y0, .36), (1.32, y0, 0), (-1.32, y0, 0)], 'koyu')
        for s in (1, -1): banner(o, s * 1.66, 3.1, 1.55, .36, .6)
        g.join(o, turn(2) if back else (lambda p: p))
    leaves(g, 1.12, 2.48, 'kapi', 'kapi2'); return im, M

os.makedirs(OUT, exist_ok=True)
for n, f in (('cit', cit), ('kazik', kazik), ('toprak', toprak), ('tas', tas)):
    if not ONLY or n in ONLY: print(n); save(OUT, n, *f(), faces=lambda m: m[:3] not in ('duz', 'kol'))      # (a tile of a wall is open at both ends: looked at alone it shows its inside, so its faces stay as laid)
