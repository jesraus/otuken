# Otuken - packs the modelled ground pictures (make-ground.py) into the two the game loads: zemin-a (grass, earth, rock)
# and zemin-b (litter, sand, noise). Every channel: large blotches evened out (no visible repeat), linear mean 0.25.
import sys, numpy as np
from PIL import Image
SRC, OUT = sys.argv[1], sys.argv[2]; N = 1024
q = np.hypot(*np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N))
def load(k, even, gain=1.0, soft=1.0):   # soft: how much of the deepest shade stays
    a = np.asarray(Image.open(f'{SRC}/{k}.png')).astype(float); a = a / (65535 if a.max() > 255 else 255)
    a = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
    f = np.fft.fft2(a); low = np.fft.ifft2(f * np.exp(-(q / 5.0) ** 2)).real; a = a - (low - a.mean()) * even
    a = a.mean() + (a - a.mean()) * gain; a = a / a.mean(); a = np.where(a < .7, .7 - (.7 - a) * soft, a); return np.clip(a / a.mean() * .25, 0, 1)
def enc(a): return (np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055) * 255 + .5).astype('uint8')
def noise(seed):
    r = np.random.default_rng(seed); f = np.fft.fft2(r.standard_normal((N, N))); w = np.where((q >= 2) & (q <= 160), 1 / np.maximum(q, 1) ** 1.35, 0)
    a = np.fft.ifft2(f * w).real; o = np.empty(N * N); o[np.argsort(a.ravel())] = np.linspace(0, 1, N * N); return o.reshape(N, N)
def save(name, ch):
    im = Image.fromarray(np.stack([enc(c) for c in ch], -1)); im.save(f'{OUT}/{name}.webp', quality=88, method=6); print(name, im.size)
save('zemin-a', [load('grass', .85, 1.1, .45), load('earth', .7, 1.5), load('rock', .35, 1.1)])
save('zemin-b', [load('litter', .8, 1.0), load('sand', .5, 1.8), noise(5)])
