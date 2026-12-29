# Ötüken - the signs of the buildings (owner 2026-12-29: "yapı birimlerinin ne olduğu hiçbir çağda çok belli değil", then: no cloths and flags on
# top, the roof itself shall tell it). One sheet of 4 x 4 plain figures, cut out like the felt figures sewn into a yurt's roof: one calm tone near the
# roof's own (import-models.mjs ROOF), the inner lines left open so the roof shows through. assets/ui/isaret.webp; sancak.js lays them into the
# roofs.   python tools/make-signs.py <the drawing of 4 x 4 emblems>
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
C, K = 256, 4
# type: (column, row of the drawing, the roof, the felt, how much of the felt's tone). The order is the order of the cells (sancak.js SIGNS)
CREAM, DARK = 'e9d9b4', '2c1c10'
SIGNS = [('barracks', 1, 0, '8c443c', CREAM, .56), ('archery', 2, 0, '5d7850', CREAM, .56), ('stable', 3, 0, 'b08a50', DARK, .72), ('siege', 0, 2, '77736a', DARK, .72),
         ('academy', 1, 2, '98634a', CREAM, .56), ('blacksmith', 0, 1, '4d4a49', CREAM, .48), ('market', 1, 1, 'a5654f', CREAM, .58), ('bank', 3, 1, '6b4a5c', CREAM, .54),
         ('storage', 0, 3, 'a99564', DARK, .70), ('university', 2, 1, '557b8a', CREAM, .48), ('temple', 2, 3, 'cbbf9f', DARK, .5), ('dock', 3, 2, '587686', CREAM, .56),
         ('pasture', 1, 3, '8d7359', CREAM, .54), ('lumbercamp', 3, 3, '6f6a64', DARK, .74), ('minecamp', 3, 3, '6f6a64', DARK, .74)]
hexa = lambda h: np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32)
src = Image.open(sys.argv[1]).convert('RGB'); u = src.size[0] / 4; out = np.zeros((C * 4, C * 4, 4), np.uint8); rng = np.random.default_rng(5)
for n, (t, cx, cy, roof, felt, k) in enumerate(SIGNS):
    a = np.asarray(src.crop([int(v) for v in (cx * u, cy * u, (cx + 1) * u, (cy + 1) * u)])).astype(np.float32); s = a.shape[0]
    y, x = np.mgrid[:s, :s] / s; m = nd.binary_fill_holes(a.min(2) < 232) if t == 'storage' else a.min(2) < 236
    if t == 'lumbercamp':   # (the axe alone, without the pick across it)
        ax = np.abs((x - .32) * .70 - (y - .36) * .714) < .046; head = (x < .47) & (y < .5) & (x + y < .88); m &= (ax & (x + y > .6)) | head
    if t == 'blacksmith':   # (an anvil with the hammer over it, plain: in the drawing one covers the other)
        im = Image.new('L', (s, s), 0); d = ImageDraw.Draw(im); P = lambda *v: [(v[i] * s, v[i + 1] * s) for i in range(0, len(v), 2)]
        d.polygon(P(.08, .50, .30, .50, .30, .47, .92, .47, .92, .56, .74, .62, .64, .70, .66, .78, .80, .84, .80, .92, .28, .92, .28, .84, .42, .78, .44, .70, .36, .64, .20, .60), fill=255)
        d.polygon(P(.47, .30, .86, .10, .90, .17, .51, .37), fill=255); d.polygon(P(.30, .22, .44, .15, .60, .39, .46, .46 - .02), fill=255); m = np.asarray(im) > 0; a[m] = 180
    lab, q = nd.label(m); size = nd.sum(m, lab, range(1, q + 1)); m = np.isin(lab, 1 + np.where(size > size.max() * .02)[0])
    # the dark lines of the drawing are cut open, only the broad ones; the thin parts of the figure grow a little, to be read from afar
    g = a @ np.array([.299, .587, .114], np.float32); line = nd.gaussian_filter(g, 2.2) < nd.gaussian_filter(np.where(m, g, g[m].mean()), 16) - 17
    line &= nd.binary_erosion(m, iterations=9); lab, q = nd.label(line); size = nd.sum(line, lab, range(1, q + 1)); line = np.isin(lab, 1 + np.where(size > 130)[0]) if q else line
    if t == 'barracks':   # (the shield: two rings in place of its fine pattern)
        d = np.hypot(x - .5, y - .55); line[d < .25] = False; line |= ((d > .185) & (d < .207)) | ((d > .07) & (d < .092))
    if t == 'bank':   # (the coins of the Türgesh: a square hole in the middle)
        for px, py in ((.468, .375), (.323, .708), (.669, .59)): q = np.maximum(abs(x - px), abs(y - py)); line[np.hypot(x - px, y - py) < .16] = False; line |= q < .042
    m = nd.binary_dilation(m, iterations=3) & ~line
    ys, xs = np.where(m); h = max(xs.max() - xs.min(), ys.max() - ys.min()) / 2 + 6; mx, my = (xs.max() + xs.min()) / 2, (ys.max() + ys.min()) / 2
    al = np.asarray(Image.fromarray((nd.gaussian_filter(m.astype(np.float32), 1.6) * 255).astype(np.uint8)).crop([int(v) for v in (mx - h, my - h, mx + h, my + h)]).resize((C - 12, C - 12), Image.LANCZOS))
    grain = nd.gaussian_filter(rng.normal(0, 1, (C, C)), 2.2); wide = nd.gaussian_filter(rng.normal(0, 1, (C, C)), 14); tone = 1 + .03 * grain / grain.std() + .05 * wide / wide.std()
    c = np.empty((C, C, 4), np.float32); c[..., :3] = (hexa(roof) * (1 - k) + hexa(felt) * k) * tone[..., None]; c[..., 3] = 0; c[6:C - 6, 6:C - 6, 3] = al
    out[n // 4 * C:(n // 4 + 1) * C, n % 4 * C:(n % 4 + 1) * C] = c.clip(0, 255).astype(np.uint8)
Image.fromarray(out).save('assets/ui/isaret.webp', quality=82, method=6, exact=True); print(out.shape)
if len(sys.argv) > 2:   # (a look at them on their roofs)
    b = np.zeros((C * 4, C * 4, 3), np.float32)
    for n, z in enumerate(SIGNS): b[n // 4 * C:(n // 4 + 1) * C, n % 4 * C:(n % 4 + 1) * C] = hexa(z[3])
    f = out[..., 3:] / 255.; Image.fromarray((b * (1 - f) + out[..., :3] * f).astype(np.uint8)).save(sys.argv[2])
