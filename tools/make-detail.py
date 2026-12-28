# Ötüken - assets/textures/doku.webp: the brushed grain laid over the buildings (glb-models.js dokuMat), one tile that repeats without a seam,
# out of the hand-painted tiles the map itself is dressed in (assets/textures/painted, beefpuppy, CC BY 4.0), so both show the same brush.
# Red: stone and earth (dirt.jpg), green: wood, its grain along x (planks.jpg without its joints), blue: cloth, hide and tiles (a weave with
# soft dabs). Mid grey changes nothing, so from afar it fades away by itself.   python tools/make-detail.py
import os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'textures'); N = 256
def grey(n): return np.asarray(Image.open(os.path.join(A, 'painted', n + '.jpg')).convert('L')).astype(np.float32)
def tone(c, s, k): c = np.log(c + 8); c = c - nd.gaussian_filter(c, s, mode='wrap'); return np.tanh((c - c.mean()) / c.std() / k) * k   # (its light and shade alone, the far spots held back)
stone = tone(grey('dirt'), 22, 2.2)
w = grey('planks').T; low = nd.gaussian_filter(w, 1.5, mode='wrap') < 52; low = nd.binary_dilation(np.tile(low, (3, 3)), iterations=2)[N:2 * N, N:2 * N]   # (the dark joints)
ix = nd.distance_transform_edt(np.tile(low, (3, 3)), return_distances=False, return_indices=True)[:, N:2 * N, N:2 * N]; w = np.tile(w, (3, 3))[ix[0], ix[1]]; wood = tone(w, 14, 2)
yy, xx = np.mgrid[0:N, 0:N]; t = 2 * np.pi / 8; weave = np.sin(xx * t) * np.sin(yy * t); cloth = .75 * tone(grey('dirt')[::-1].T, 9, 1.8) + .5 * weave
out = np.stack([128 + 34 * (q - q.mean()) / q.std() for q in (stone, wood, cloth)], 2)
p = os.path.join(A, 'doku.webp'); Image.fromarray(np.clip(out + .5, 0, 255).astype(np.uint8)).save(p, 'WEBP', lossless=True, quality=100, method=6); print(os.path.getsize(p))
