# The five pictures of the mouse pointer (assets/cursors, 32 px; src/cursor.js PICS holds each one's tip): a horseman's axe, a pick, a
# sickle, a hammer and a sabre, drawn here with simple shapes. Run: python tools/make-cursors.py
import math, os
from PIL import Image, ImageDraw, ImageFilter, ImageChops
S = 640; OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'cursors')
STEEL = ((236, 242, 248), (120, 134, 150)); WOOD = ((196, 134, 78), (104, 60, 30)); GOLD = ((255, 214, 118), (168, 104, 30)); BLUE = ((70, 130, 196), (24, 56, 112))

def bez(*p):   # a cubic curve as points
    return [tuple(sum(c * q[k] for c, q in zip(((1-t)**3, 3*t*(1-t)**2, 3*t*t*(1-t), t**3), p)) for k in (0, 1)) for t in (i / 24 for i in range(25))]
class Pic:
    def __init__(s): s.im = Image.new('RGBA', (S, S))
    def part(s, pts, col, dirn=(1, 1)):   # a shape shaded from its light side (up left) to its dark one, with a light rim
        m = Image.new('L', (S, S)); ImageDraw.Draw(m).polygon([(x * 20, y * 20) for x, y in pts], fill=255)
        q = [(x * dirn[0] + y * dirn[1]) for x, y in pts]; lo, hi = min(q), max(q); n = 32
        g = Image.new('RGB', (n, n)); g.putdata([tuple(round(a + (b - a) * max(0, min(1, (x * dirn[0] + y * dirn[1] - lo) / (hi - lo)))) for a, b in zip(*col)) for y in range(n) for x in range(n)])
        c = g.resize((S, S), Image.BICUBIC); rim = ImageChops.subtract(m, ImageChops.offset(m, 9, 9)).filter(ImageFilter.GaussianBlur(2))
        c = Image.composite(Image.blend(c, Image.new('RGB', (S, S), 'white'), .45), c, rim); s.im.paste(c, (0, 0), m)
    def bar(s, a, b, w0, w1, col):   # a straight handle from a to b
        d = math.hypot(b[0] - a[0], b[1] - a[1]); n = (-(b[1] - a[1]) / d, (b[0] - a[0]) / d)
        s.part([(a[0] + n[0] * w0, a[1] + n[1] * w0), (b[0] + n[0] * w1, b[1] + n[1] * w1), (b[0] - n[0] * w1, b[1] - n[1] * w1), (a[0] - n[0] * w0, a[1] - n[1] * w0)], col, (-n[0], -n[1]) if n[0] + n[1] > 0 else n)
    def save(s, name):
        a = s.im.getchannel('A'); o = a.filter(ImageFilter.MaxFilter(27)).filter(ImageFilter.GaussianBlur(3))
        im = Image.new('RGBA', (S, S), (24, 16, 12, 255)); im.putalpha(o); im.alpha_composite(s.im)
        im.resize((32, 32), Image.LANCZOS).save(os.path.join(OUT, name + '.png'), optimize=True)

p = Pic(); p.bar((10.5, 5.5), (28.5, 29), 1.3, 1.6, WOOD)                                   # axe: a bearded blade, a small poll behind
p.part(bez((2.2, 6.6), (5.5, 7), (8, 5), (10.2, 3.2)) + [(15, 9.4)] + bez((12.4, 11.6), (10.4, 13.6), (9.4, 16.6), (9.6, 20)) + bez((5.4, 17), (2.4, 12), (2.2, 9), (2.2, 6.6)), STEEL)
p.part([(12.6, 3.4), (15.8, 1.8), (18.6, 5.6), (15.6, 8)], STEEL); p.bar((23.6, 22.6), (25, 24.4), 2, 2, GOLD); p.save('axe')
p = Pic(); p.bar((14.5, 8.5), (28.5, 28.5), 1.3, 1.6, WOOD)                                 # pick
p.part(bez((3, 20.5), (4, 11), (9, 4.4), (17, 4)) + bez((21, 3.4), (26, 3), (29, 4), (30.4, 5.6)) + bez((25, 6.4), (21, 7.6), (17.6, 10), (17.6, 10)) + bez((12, 9.6), (7.4, 12.6), (3, 20.5), (3, 20.5)), STEEL)
p.bar((13.4, 5.2), (17.4, 10.6), 2.3, 2.3, GOLD); p.save('pickaxe')
p = Pic(); p.bar((19.5, 20), (28.5, 29), 1.7, 1.9, WOOD)                                    # sickle
p.part(bez((19, 21.6), (6, 20.6), (0, 10), (5.6, 2.4)) + bez((5, 9), (9, 16.4), (21.4, 18.4), (21.4, 18.4)), STEEL); p.bar((18.4, 19), (21, 21.6), 2.2, 2.2, GOLD)
for x, y in ((21, 10), (23.6, 8), (25.4, 11), (22.8, 12.8), (27, 14)): p.part([(x, y - 2.6), (x + 1.7, y), (x, y + 2.6), (x - 1.7, y)], GOLD)
p.bar((24, 12), (27.5, 21), .5, .5, GOLD); p.save('food')
p = Pic(); p.bar((14, 11), (28.5, 29), 1.4, 1.7, WOOD)                                      # hammer
p.part([(2.6, 11.4), (13.4, 2.4), (19, 9.2), (8.2, 18.2)], STEEL); p.part([(2.6, 11.4), (4.8, 9.6), (10.4, 16.4), (8.2, 18.2)], GOLD); p.part([(11.2, 4.2), (13.4, 2.4), (19, 9.2), (16.8, 11)], GOLD); p.save('hammer')
p = Pic(); p.bar((21.4, 21.4), (27.6, 28.4), 1.5, 1.5, BLUE)                                # sabre: a curved blade
p.part([(2.4, 2.4)] + bez((8, 3.6), (18, 9), (23.4, 19.6), (23.4, 19.6)) + bez((20.4, 22.6), (12, 17), (4.6, 10), (2.4, 2.4)), STEEL)
p.bar((17.4, 24.8), (25.8, 16.6), 1.3, 1.3, GOLD); p.part([(27, 27), (29.6, 27.4), (29.6, 30), (27, 30)], GOLD); p.save('sword')
