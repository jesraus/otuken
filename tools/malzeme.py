# Ötüken - real matter for the pieces of the buildings (owner 2026-12-24: "çok yapmacık duruyor kaplamalar"): the colour and the drawing of
# (owner, the same day: "oyun grafiklerine, çimene, dokulara uygun çıkmalı") not photographs on a painted meadow: every swatch is first
# painted over (boya: broad strokes, no grain), laid on larger and softer, and the colours stay as fresh as the grass and the trees.
# a piece stay, what it is made of comes from nine photographs-like swatches (tools/malzeme.webp: 3 x 3 of 340): the grain and the cracks of
# old boards, the fibres of felt, the weave of wool, pitted stone, mud with straw, thatch, hide, hammered iron, trodden earth. cutlib.Atlas.pack uses it.
import os, zlib, numpy as np
from PIL import Image, ImageFilter
KIND = dict(ahsap='tahta kiris direk sutun kaide kanat soge kalas kabuk kesit siper dam bolme kutu yan baslik tekne sove ayak capraz mertek rampa kapak ikon kutuk fici dikme torna blok orme ornek kapi1 kapi4 aldirek kafes teker levha odun mazgal dosek kesik oyma tac1 tac2 sutun4 nakis pedavra govde agac ahsap koyuahsap acik govdek uc',
  kece='keceham kecerenk kece kece1 kece2 keceak yurt yurt1 yurt2 cadir tonoz rulo duvar3 sundurma4 yan4 gun gok gokalt ak davul sundurma nakisk cati3 cati4 altindam',
  dokuma='kumas kirmizi dilim tac kilickalkan sacak tente cizgi cizgi1 cizgi2 cizgi3 cizgi4 catid sancak4 bez bez4 halikir halimav halisar mavi bayrak kasnak4 sargi cati mor',
  tas='tas doseme zemin duvartas kaya kesme halka kose orgu basamak basamakt yigma tas4 tas5 tasdoseme tasbuyuk tasyosun yuzsol yuzsag yazi yazibas balbal kirec ayak4 cakil kenar kul komur arka canak kok',
  kerpic='siva sivam duvar4', saz='sazdam saman saz samandam sepet', deri='deri yaylik sadak hedef', demir='maden demir demirr altin altinr kartal gunes kapi tac3 tac4 kalkan altintas bakirtas ocak tunc', toprak='topraky ytoprak ytas kum pismis cevher')
OF = {n: k for k, v in KIND.items() for n in v.split()}; ORD = ('ahsap', 'kece', 'dokuma', 'tas', 'kerpic', 'saz', 'deri', 'demir', 'toprak')
FORCE = dict(ahsap=.62, kece=.50, dokuma=.42, tas=.55, kerpic=.42, saz=.62, deri=.55, demir=.45, toprak=.50)      # how much of the swatch's light and dark
SIZE = dict(ahsap=300, kece=320, dokuma=230, tas=300, kerpic=320, saz=260, deri=300, demir=230, toprak=300)      # dots of the piece that one swatch covers
_S = {}
def boya(a, r=3):   # painted over: every dot takes the mean of the calmest of the four squares around it (Kuwahara), so strokes and edges stay and the grain goes
    def box(x):
        c = np.pad(x, ((r + 1, r), (r + 1, r)) + ((0, 0),) * (x.ndim - 2), 'edge').cumsum(0).cumsum(1); n = r + 1; q = (c[n:, n:] - c[:-n, n:] - c[n:, :-n] + c[:-n, :-n]) / n / n; return q
    g = a.mean(2); H, W = g.shape; m, v = box(a), box(g * g) - box(g) ** 2; best = None      # m[y, x]: the square whose far corner is (y, x)
    for dy in (0, r):
        for dx in (0, r):
            M, V = m[dy:dy + H, dx:dx + W], v[dy:dy + H, dx:dx + W]
            if best is None: best = M.copy(); low = V.copy()
            else: k = V < low; best[k] = M[k]; low[k] = V[k]
    return best
def swatch(k):
    if not _S:
        f = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'malzeme.webp'); im = Image.open(f).convert('RGB'); n = im.size[0] // 3
        for i, q in enumerate(ORD): _S[q] = im.crop((i % 3 * n, i // 3 * n, i % 3 * n + n, i // 3 * n + n))
    if (k, 0) not in _S:
        z = SIZE[k]; a = np.asarray(Image.fromarray(boya(boya(np.asarray(_S[k].resize((2 * z, 2 * z), Image.LANCZOS), float), 5), 3).clip(0, 255).astype('uint8')).resize((z, z), Image.LANCZOS), float); far = np.asarray(Image.fromarray(a.astype('uint8')).filter(ImageFilter.GaussianBlur(z / 5)), float)
        r = a / np.maximum(far, 12); r = r / r.mean((0, 1)); r = np.concatenate([r, r[:, ::-1]], 1); _S[(k, 0)] = np.concatenate([r, r[::-1]], 0)      # light and dark only, mirrored so that it goes on without a seam
    return _S[(k, 0)]
def matter(name, p, soft, kind=None):   # p: the piece as drawn; soft(p): its calm version
    k = kind or OF.get(name); w, h = p.size
    if not k or min(w, h) < 14: return soft(p)
    t = swatch(k); z = SIZE[k]; seed = zlib.crc32(name.encode()); ox, oy = seed % z, seed // 7 % z
    if w < z: ox = seed % (z - w)      # (small enough: inside one swatch, so no spot meets its own mirror image)
    if h < z: oy = seed // 7 % (z - h)
    if k == 'ahsap' and h > w * 1.35: t = t.transpose(1, 0, 2)      # the grain runs along the post
    g = np.roll(t, (-oy, -ox), (0, 1)); g = np.tile(g, (h // g.shape[0] + 1, w // g.shape[1] + 1, 1))[:h, :w]
    a = np.asarray(soft(p), float); l = g.mean(2, keepdims=True); f = FORCE[k]; flat = np.asarray(p.convert('L'), float).std(); f *= 1. if flat < 14 else .72 if flat < 30 else .55      # a piece that is already drawn needs less
    blue = (a[..., 2] > a[..., 0] * 1.5) & (a[..., 2] > 90); g = np.where(blue[..., None], l, l + (g - l) * .7)      # the cloth in the player's colour keeps its colour
    o = a * 1.05 * np.clip(1 + (g - 1) * f, .5, 1.5); L = o.mean(2, keepdims=True); o = np.where(blue[..., None], o, L + (o - L) * dict(ahsap=.92, saz=.92, kerpic=.95).get(k, 1.0)); return Image.fromarray(o.clip(0, 255).astype('uint8'))
