# Ötüken - the flat pictures of the welcome screen (tools/karsilama-film/sahne.js): python tools/make-welcome-art.py <sky picture>
#   gok.webp   the painted sky and mountains            sancak.webp  the rider's banner: the Göktürk wolf's head, sewn on wool
#   runik.webp the words carved into the balbals, 2 x 4 cells of 512 x 256 (Old Turkic letters, read from right to left)
import sys, os, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools', 'karsilama-film', 'model')
rng = np.random.default_rng(7)
if len(sys.argv) > 1: im = Image.open(sys.argv[1]).convert('RGB'); im.resize((2560, round(2560 * im.height / im.width)), Image.LANCZOS).save(os.path.join(OUT, 'gok.webp'), quality=88, method=6)

# --- the carved words (as they stand in the Orkhon inscriptions)
WORDS = ['\U00010C45\U00010C07\U00010C3C\U00010C1C', '\U00010C45\U00010C2D\U00010C3C\U00010C03', '\U00010C07\U00010C45\U00010C1C\U00010C24', '\U00010C34\U00010C0D\U00010C23',
         '\U00010C0B\U00010C03\U00010C20\U00010C0F\U00010C00', '\U00010C09\U00010C06\U00010C11\U00010C23', '\U00010C06\U00010C22\U00010C16', '\U00010C1E\U00010C2F']
f = ImageFont.truetype('C:/Windows/Fonts/seguihis.ttf', 220); sheet = Image.new('L', (1024, 1024))
def noise(w, h, n): return np.asarray(Image.fromarray((rng.random((max(2, h // n), max(2, w // n))) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(float) / 255
for i, w in enumerate(WORDS):   # each letter by itself, from the right: the direction does not depend on the drawing library
    L = [Image.new('L', (320, 320)) for _ in w]; W = []
    for q, ch in zip(L, w): d = ImageDraw.Draw(q); d.text((160, 160), ch, font=f, fill=255, anchor='mm', stroke_width=5, stroke_fill=255); W.append(q.crop(q.getbbox()))
    tw = sum(q.width for q in W) + 34 * (len(W) - 1); cell = Image.new('L', (max(tw, 10) + 40, 256)); x = cell.width - 20
    for q in W: x -= q.width; cell.paste(q, (x, 128 - q.height // 2)); x -= 34
    k = min(1, 480 / cell.width); cell = cell.resize((round(cell.width * k), round(256 * k)), Image.LANCZOS); c = Image.new('L', (512, 256)); c.paste(cell, ((512 - cell.width) // 2, (256 - cell.height) // 2)); sheet.paste(c, (i % 2 * 512, i // 2 * 256))
a = np.asarray(sheet.filter(ImageFilter.GaussianBlur(3.2))).astype(float) / 255; a = np.clip((a - .5 + (noise(1024, 1024, 9) - .5) * .5 + (noise(1024, 1024, 4) - .5) * .25) * 3.2 + .5, 0, 1)   # chipped edges
a = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6))); Image.fromarray(np.dstack([a] * 3)).save(os.path.join(OUT, 'runik.webp'), quality=90, method=6)

# --- the opening words: Kül Tigin stele, east side, line 22 (as on tr.wikisource.org, "Orhun Yazıtları (Kül Tigin)", D22), right to left
SOZ = ['𐱅𐰇𐰼𐰜 𐰆𐰍𐰕 𐰋𐰏𐰠𐰼𐰃 𐰉𐰆𐰑𐰣 𐰾𐰓𐰭', '𐰇𐰕𐰀 𐱅𐰭𐰼𐰃 𐰉𐰽𐰢𐰽𐰺 𐰽𐰺𐰀 𐰘𐰃𐰼 𐱅𐰠𐰤𐰢𐰾𐰼', '𐱅𐰇𐰼𐰜 𐰉𐰆𐰑𐰣 𐰠𐰭𐰤 𐱅𐰇𐰼𐰇𐰭𐰤 𐰚𐰢 𐰺𐱃𐱃𐰃 𐰆𐰑𐰀𐰲𐰃 𐰼𐱅𐰃']
g = ImageFont.truetype('C:/Windows/Fonts/seguihis.ttf', 150); rows = []
for ln in SOZ:
    P = []
    for wi, w in enumerate(ln.split()):
        for ch in ([] if wi == 0 else [':']) + list(w):
            if ch == ':': q = Image.new('L', (60, 300)); d = ImageDraw.Draw(q); [d.ellipse([19, y - 11, 41, y + 11], fill=255) for y in (122, 178)]
            else: q = Image.new('L', (300, 300)); ImageDraw.Draw(q).text((150, 150), ch, font=g, fill=255, anchor='mm', stroke_width=2, stroke_fill=255); b = q.getbbox(); q = q.crop((b[0] - 13, 0, b[2] + 13, 300))
            P.append(q)
    r = Image.new('L', (sum(q.width for q in P), 300)); x = r.width
    for q in P: x -= q.width; r.paste(q, (x, 0))
    rows.append(r)
wd = max(r.width for r in rows); A = Image.new('L', (wd + 40, 190 * len(rows) + 20))
for i, r in enumerate(rows): A.paste(r.crop((0, 60, r.width, 240)), ((A.width - r.width) // 2, 10 + i * 190))
k = 1800 / A.width; A = np.asarray(A.resize((1800, round(A.height * k)), Image.LANCZOS)); C = np.zeros(A.shape + (4,), np.uint8); C[..., :3] = (238, 224, 190); C[..., 3] = A; Image.fromarray(C).save(os.path.join(OUT, 'soz.webp'), quality=88, method=6); print('soz', A.shape)

# --- the banner (cut like the cloth of tools/karsilama-film/kumas.js: three tongues from CUT on): wool dyed blue with woad, a woven
# braid sewn round it, the wolf's head of the Göktürks cut from white felt and stitched on; sancak-n.webp: its threads, seams and wear
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as blur
W, H, CUT = 2048, 856, .56; X, Y = np.meshgrid((np.arange(W) + .5) / W, (np.arange(H) + .5) / H); t3 = np.clip((Y * 3).astype(int), 0, 2); s = np.clip((X - CUT) / (1 - CUT), 0, 1)
hw = (1 / 6 - .012 * np.minimum(1, s * 12)) * (1 - .80 * s ** 1.25); fray = .010 * (noise(W, H, 5) - .5) + .012 * (noise(W, H, 17) - .5)
ins = np.where(s > 0, np.abs(Y - (t3 + .5) / 3) < hw + fray * np.clip(s * 5, .3, 1), True) & (Y > .006 + fray) & (Y < .994 + fray) & (X < .988 + 2.4 * fray)
pad = np.pad(ins, 1); pad[:, 0] = True; D = edt(pad)[1:-1, 1:-1]   # how far from the free edge, in dots
big = noise(W, H, 240); mid = noise(W, H, 46); fine = noise(W, H, 3); col = np.array((58, 142, 186.)) * (.90 + .14 * big + .10 * mid)[..., None]; col += np.array((26, 20, 6.)) * np.clip(big * 1.6 - .7, 0, 1)[..., None]
hgt = .5 * (np.sin(X * W * np.pi / 3.2 + 1.2 * mid * 6) * np.sin(Y * H * np.pi / 3.2 + 1.2 * big * 6)) + 1.1 * fine + 3 * mid
def lay(m, c, up, soft=1.6):   # a piece sewn on: its colour, its thickness, a shade round it
    global col, hgt
    k = blur(m.astype(float), soft); sh = np.clip(blur(m.astype(float), 9) - k, 0, 1); col *= (1 - .55 * sh)[..., None]; col = col * (1 - k[..., None]) + c * k[..., None]; hgt = hgt + up * blur(m.astype(float), 3)
def seam(d, at, per, c, wide=1.7):   # stitches along a line of equal distance; per: dots from one to the next
    m = (np.abs(d - at) < wide) & (((X * W + Y * H * .9) % per) < per * .58); col[m] = c; hgt[m] += 3; col[(np.abs(d - at) < wide) & ~m] *= .72; hgt[(np.abs(d - at) < wide) & ~m] -= 4
band = (D > 9) & (D < 35); u = (X * W + (t3 % 2) * 9); zig = np.abs(((u * .9 + 0) % 44) / 22 - 1); br = np.where((np.abs((D - 22) / 9 - (zig * 2 - 1)) < .42)[..., None], np.array((150, 44, 30.)), np.array((206, 170, 104.))) * (.80 + .28 * fine + .10 * mid)[..., None]
lay(band, br, 7); seam(D, 11, 13, (120, 92, 50)); seam(D, 33, 13, (120, 92, 50))
K9 = Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'ui', 'kurt-basi.webp')).convert('RGBA'); kh = round(H * .70); K9 = K9.resize((round(K9.width * kh / K9.height), kh), Image.LANCZOS); pg = Image.new('RGBA', (W, H)); pg.paste(K9, (round(W * .305 - K9.width / 2), (H - kh) // 2)); pg = np.asarray(pg).astype(float)
al9 = pg[..., 3] / 255; lt = pg[..., :3].mean(-1) / 255; tm = blur(al9, 2.5) + .10 * (noise(W, H, 9) - .5) > .5; Dt = edt(tm); rim9 = edt(~tm) < 7   # the wolf's head (tools/make-gokturk-flag.py): white felt, its lines embroidered, a gold cord round it
lay(rim9 | tm, np.array((196, 156, 78.)) * (.8 + .3 * fine)[..., None], 6); lay(tm, np.array((238, 234, 222.)) * (.84 + .12 * mid + .14 * fine)[..., None], 9)
ln9 = (np.clip((.62 - lt) * 2.6, 0, 1) * tm)[..., None]; col = col * (1 - ln9) + np.array((44, 56, 76.)) * ln9; hgt = hgt - 5 * blur(ln9[..., 0], 1.2); seam(np.where(tm, Dt, 0), 8, 15, (150, 140, 120))
for q in range(3):   # a small lozenge on every tongue
    m = np.abs((X - .70) * W) / 62 + np.abs((Y - (q + .5) / 3) * H) / 30; lay(m < 1, np.array((206, 170, 104.)) * (.8 + .3 * fine)[..., None], 6); lay(m < .52, np.array((150, 44, 30.)) * (.8 + .3 * fine)[..., None], 3)
hoist = X * W < 40; lay(hoist, np.array((84, 54, 34.)) * (.75 + .5 * mid)[..., None], 10); seam(X * W, 35, 16, (180, 150, 104))
wear = np.clip((noise(W, H, 90) - .60) * 3, 0, 1) * (.4 + .6 * X); col = col * (1 - .22 * wear[..., None]) + np.array((146, 134, 110.)) * .22 * wear[..., None]; col *= (1 - .30 * np.clip((X - .80) / .2, 0, 1) * (.4 + mid))[..., None]   # dust, and the tips dark from the weather
al = blur(ins.astype(float), .8); A = np.dstack([np.clip(col, 0, 255), al * 255]).astype(np.uint8); Image.fromarray(A).save(os.path.join(OUT, 'sancak.webp'), quality=92, method=6, exact=True)
hgt = blur(hgt, .7); gy, gx = np.gradient(hgt); nv = np.dstack([-gx * .42, gy * .42, np.ones_like(gx)]); nv /= np.linalg.norm(nv, axis=2, keepdims=True); Image.fromarray(((nv * .5 + .5) * 255).astype(np.uint8)).save(os.path.join(OUT, 'sancak-n.webp'), quality=92, method=6)
print({q: os.path.getsize(os.path.join(OUT, q)) for q in ('gok.webp', 'runik.webp', 'sancak.webp', 'sancak-n.webp') if os.path.exists(os.path.join(OUT, q))})
