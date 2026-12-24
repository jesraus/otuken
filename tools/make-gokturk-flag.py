# Ötüken - the Göktürk standard (owner 2026-12-24: "bayrak göktürk bayrağı olarak değiştirilsin"): sky blue with a white wolf's head, the
# way the "Gökbayrak" is told of; the golden wolf's head on the pole is the one the Chinese annals write about. The wolf is the game's own.
#   python tools/make-gokturk-flag.py <old bayrak.webp>   ->  assets/ui/bayrak.webp (first cell) and assets/ui/kurt-basi.webp (the wolf alone, big)
import sys, os, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur, binary_fill_holes, label
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'ui'); sh = Image.open(sys.argv[1]).convert('RGBA'); W, H = 480, 320
c = np.asarray(sh.crop((0, 0, W, H))).astype(float); rgb = c[..., :3]
box = (slice(48, 274), slice(84, 328)); p = rgb[box]; warm = p[..., 0] - p[..., 2]; m = blur(warm, .5) > -28   # gold, brown and ivory against the blue
lab, n = label(m); big = np.argmax(np.bincount(lab.ravel())[1:]) + 1; m = lab == big
lum = p @ (.30, .59, .11); body = np.clip((lum - 60) / 128, 0, 1)   # the drawing's own light and lines
K = 4; up = lambda a: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((a.shape[1] * K, a.shape[0] * K), Image.LANCZOS)).astype(float) / 255
A = np.clip((blur(up(m.astype(float)), 2.6) - .5) * 3 + .5, 0, 1); B = blur(up(body), 1.3); B = np.clip((B - .42) * 1.9 + .42, 0, 1)
wolf = np.array((58, 66, 82.)) * (1 - B[..., None]) + np.array((248, 246, 238.)) * B[..., None]
Image.fromarray(np.dstack([wolf, A * 255]).astype(np.uint8)).save(os.path.join(R, 'kurt-basi.webp'), quality=92, method=6)
a = blur(m.astype(float), .5)[..., None]; w1 = np.array((58, 66, 82.)) * (1 - body[..., None]) + np.array((248, 246, 238.)) * np.clip(body[..., None] * 1.12, 0, 1)
c2 = c.copy(); c2[box][..., :3] = p * (1 - a) + w1 * a; sh.paste(Image.fromarray(np.clip(c2, 0, 255).astype(np.uint8)), (0, 0)); sh.save(os.path.join(R, 'bayrak.webp'), quality=93, method=6, exact=True)
print(A.shape, os.path.getsize(os.path.join(R, 'bayrak.webp')), os.path.getsize(os.path.join(R, 'kurt-basi.webp')))
