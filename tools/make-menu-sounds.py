# Ötüken - the sounds of the "Yeni Oyun" screen (owner 2026-12-25: every map its own sound, every flag the sound of its people).
#   python tools/make-menu-sounds.py [name ...]   -> assets/sfx/menu/<name>.mp3
# Water, birds, wolves, hooves, fire and iron are the recordings the game already has; wind, gong, dice, gulls, the chant and the
# Persian tune are made here from nothing, so nobody holds a right on them.
import numpy as np, subprocess, sys, os
from scipy import signal
SR = 44100; HERE = os.path.dirname(os.path.abspath(__file__)); SFX = os.path.join(HERE, '..', 'assets', 'sfx'); OUT = os.path.join(SFX, 'menu'); R = np.random.RandomState(7)
n_ = lambda s: int(s * SR); T = lambda s: np.arange(n_(s)) / SR
def rec(name, rate=1.0):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(SFX, name + '.mp3'), '-ac', '1', '-ar', str(int(SR / rate)), '-f', 'f32le', '-'], capture_output=True).stdout; x = np.frombuffer(b, np.float32).astype(float); return x / max(1e-6, abs(x).max())
def put(a, x, at, g=1.0): i = n_(at); m = min(len(x), len(a) - i); a[i:i + m] += x[:m] * g if m > 0 else 0
def band(x, lo, hi, o=2): return signal.sosfilt(signal.butter(o, [lo, min(hi, 20000)], 'band', fs=SR, output='sos'), x)
def low(x, f, o=2): return signal.sosfilt(signal.butter(o, f, 'low', fs=SR, output='sos'), x)
def high(x, f, o=2): return signal.sosfilt(signal.butter(o, f, 'high', fs=SR, output='sos'), x)
def pink(n): f = np.fft.rfft(R.randn(n)); k = np.maximum(np.arange(len(f)), 20); x = np.fft.irfft(f / np.sqrt(k), n); return x / x.std()
def wander(n, step, lo=0., hi=1.):   # a smooth line through random points
    m = max(4, int(n / SR / step) + 3); return np.interp(np.arange(n), np.linspace(0, n, m), R.uniform(lo, hi, m)) if step < .03 else np.clip(signal.resample(np.pad(R.uniform(lo, hi, m), 4, 'edge'), n * (m + 8) // m)[n * 4 // m:][:n], lo, hi)
def sweep(x, fc, q):   # a resonant band whose middle moves: what makes a wind howl
    y = np.empty(len(x)); lo = bd = 0.; f = 2 * np.sin(np.pi * np.minimum(fc, 7000) / SR); d = 1 / q
    for i, (a, k) in enumerate(zip(x.tolist(), f.tolist())): lo += k * bd; hi = a - lo - d * bd; bd += k * hi; y[i] = bd
    return y / max(1e-9, y.std())
def room(x, s=1.8, wet=.35, dark=4500):
    t = T(s); h = low(R.randn(len(t)) * np.exp(-6.9 * t / s), dark); h[:n_(.012)] = 0; w = signal.fftconvolve(x, h)[:len(x)]; return x + wet * w * (np.sqrt((x ** 2).mean()) / max(1e-9, np.sqrt((w ** 2).mean())))
def ends(x, a=.25, b=1.2): e = np.ones(len(x)); i, j = n_(a), n_(b); e[:i] = np.sin(np.linspace(0, np.pi / 2, i)) ** 2; e[-j:] = np.cos(np.linspace(0, np.pi / 2, j)) ** 2; return x * e
def bed(name, s, at=0., rate=1.): x = rec(name, rate); i = n_(at); x = np.tile(x, 3 + (i + n_(s)) // len(x))[i:i + n_(s)]; return x / max(1e-9, x.std())
def tone(f, amps, vib=0., rate=5.2):   # harmonics on a moving pitch
    ph = 2 * np.pi * np.cumsum(f * (1 + vib * np.sin(2 * np.pi * rate * np.arange(len(f)) / SR + R.uniform(0, 6)))) / SR; return sum(a * np.sin((k + 1) * ph) for k, a in enumerate(amps) if a)

def wind(s, lo, hi, q, gust, air):
    n = n_(s); g = wander(n, gust, .25, 1.) ** 1.6; x = pink(n); y = sweep(x, lo + (hi - lo) * (.65 * g + .35 * wander(n, .35)), q) * g; z = sweep(pink(n), (lo + (hi - lo) * wander(n, .8)) * 1.9, q * 1.4) * wander(n, .7) ** 2
    return y + .42 * z + air * band(R.randn(n), 1200, 5200) * g + .5 * low(x, 160) * g
def gull(f0=1000, d=.38, rough=.25):
    t = T(d); u = t / d; f = f0 * (.72 + .5 * np.sin(np.pi * np.minimum(1, u * 1.35 + .12)) ** 1.3 - .22 * u); am = [.5, 1, .95, .7, .5, .3, .18, .1]; x = tone(f, am, .012, 31); x *= 1 + rough * np.sin(2 * np.pi * 92 * t); return x * np.sin(np.pi * np.minimum(1, u * 6) / 2) * (1 - u) ** .55
def gulls(n, bird):
    a = np.zeros(n)
    for at, f, k, g in bird:
        t = at
        for i in range(k): d = max(.17, .46 - .045 * i) * R.uniform(.92, 1.08); put(a, gull(f * R.uniform(.97, 1.03), d), t, g * (1 - .06 * i)); t += d + .06 + .02 * i
    return room(high(a, 450), 1.6, .55, 5000)
def waves(s, k=2):
    n = n_(s); t = np.arange(n) / SR; g = sum(np.exp(-.5 * ((t - c) / w) ** 2) for c, w in [(1.1, .75), (4.0, .95), (7., .8)][:k + 1]); return low(pink(n), 700) * (.3 + g) + .42 * band(R.randn(n), 900, 6500) * (.1 + np.roll(g, n_(.35)) ** 1.5)
def anvil(f=1480, g=1.):
    t = T(1.6); x = sum(a * np.sin(2 * np.pi * f * r * t + R.uniform(0, 6)) * np.exp(-t * d) for r, a, d in ((1, 1, 4), (1.51, .7, 5.5), (2.32, .75, 7), (2.94, .4, 9), (3.87, .35, 13), (5.1, .2, 18))); x[:n_(.004)] += R.randn(n_(.004)) * 2; return x * g
def pluck(f, d=1.6, br=.5):
    N = int(SR / f); y = list(R.uniform(-1, 1, N) * np.hanning(N) ** .2); a = .996
    for i in range(N, n_(d)): y.append(a * ((1 - br * .5) * y[i - N] + br * .5 * y[i - N + 1]))
    y = np.array(y); fr = SR / f - N; y = np.interp(np.arange(len(y)) * (N / (N + fr)), np.arange(len(y)), y); return y * np.exp(-T(d)[:len(y)] * 1.6)
def voice(notes, vowels, br=.0):   # one singer: a glottal buzz through the mouth's resonances; notes [(Hz, s)]
    f = np.concatenate([np.full(n_(d), p) for p, d in notes]); f = signal.filtfilt([1 / 2600.] * 2600, [1], np.pad(f, 6000, 'edge'))[6000:-6000] * (1 + .004 * wander(len(f), .12, -1, 1)); n = len(f)
    x = tone(f, [1 / (k + 1) ** 1.05 for k in range(26)], .008, R.uniform(4.6, 5.6)); F = dict(a=(700, 1150, 2600), e=(460, 1750, 2500), i=(310, 2050, 2750), o=(470, 830, 2500)); out = np.zeros(n); at = 0; ln = [d for _, d in notes]; w = np.zeros((len(vowels), n))
    for i in range(len(vowels)): m = n_(ln[i]); w[i, at:at + m] = 1; at += m
    w = signal.filtfilt([1 / 3000.] * 3000, [1], w, axis=1); shift = R.uniform(.95, 1.06)
    for v in set(vowels): g = sum(w[i] for i, q in enumerate(vowels) if q == v); out += g * sum(a * band(x, c * shift * .88, c * shift * 1.13, 1) for c, a in zip(F[v], (1, .55, .32)))
    return out + .25 * low(x, 320)

def soguk(): return ends(room(wind(7, 380, 1050, 9, 1.0, .10), 2.4, .35, 5000), .35, 1.8)
def bozkir(): n = n_(7); return ends(wind(7, 150, 430, 4.5, 1.3, .10) + .10 * high(R.randn(n), 3500) * wander(n, .5) ** 3, .4, 1.8)
def kum():
    n = n_(7); w = wind(7, 260, 720, 3.2, .8, .32); g = wander(n, .6, .15, 1) ** 1.5; grain = (R.rand(n) < .02) * R.randn(n); return ends(w + 1.5 * band(grain, 3000, 9000) * g / .1 * .35 + .30 * high(R.randn(n), 4200) * g, .35, 1.8)
def dere(): n = n_(7); return ends(.9 * bed('amb_water', 7, .5) + .55 * bed('amb_meadow', 7, 1.), .5, 1.8)
def cayir(): return ends(bed('amb_meadow', 7, 3.) + .25 * bed('amb_water', 7, 3.), .5, 1.8)
def demir():
    n = n_(7); a = np.zeros(n); t = np.arange(n) / SR; bel = np.clip(np.sin(2 * np.pi * t / 2.3 - .6), 0, 1) ** 1.4; a += .16 * band(pink(n), 180, 1500) * bel + .10 * bed('fire1', 7)
    h = [rec('heavy_clang%d' % i) for i in (1, 2, 3)]
    for i, (at, g) in enumerate([(.45, 1), (1.05, .75), (1.33, .5), (2.35, 1), (2.95, .75), (3.23, .5), (4.25, 1), (4.85, .7)]): put(a, h[i % 3], at, .55 * g); put(a, anvil(1480 * (1 + .012 * (i % 3)), .22), at, g)
    s = band(R.randn(n_(1.4)), 2500, 9000) * np.exp(-T(1.4) * 2.6); put(a, s, 5.35, .5)   # the hot iron goes into the water
    return ends(room(a, 1.5, .32, 4200), .1, 1.0)
def at_kosusu():
    n = n_(7); a = np.zeros(n); st = [rec('thud%d' % i) for i in (1, 2, 3)] + [rec('step%d' % i, .8) for i in (1, 2, 3)]
    for h in range(7):
        p = R.uniform(.43, .49); t = R.uniform(0, .4); hg = R.uniform(.6, 1)
        while t < 6.6:
            for d, g in ((0, .7), (.13, .8), (.235, 1.)): x = st[R.randint(6)]; put(a, x[:n_(.22)] * np.exp(-T(.22)[:len(x[:n_(.22)])] * 14), t + d + R.uniform(-.012, .012), hg * g * R.uniform(.7, 1))
            t += p
    e = np.exp(-.5 * ((np.arange(n) / SR - 3.1) / 1.9) ** 2); far = low(a, 500); a = far * (1 - e) * .8 + a * e; a = a * (.18 + e); return ends(room(a / a.std(), 1.1, .2, 3000) + .10 * wind(7, 150, 420, 4, 1.2, .1), .3, 1.4)
def marti(): n = n_(7); return ends(.55 * waves(7) + .30 * bed('amb_water', 7) * .5 + .9 * gulls(n, [(.5, 1020, 5, .9), (2.5, 1180, 3, .5), (4.0, 940, 6, .75)]), .3, 1.6)
def kraken():
    n = n_(7); a = np.zeros(n); put(a, rec('evren_roar1', .42), 2.4, 1); a = low(a, 420); return ends(.75 * waves(7) + .5 * gulls(n, [(.5, 1000, 4, .8)]) + 1.5 * room(a, 3, .6, 900) / max(1e-9, a.std()) * .55, .3, 1.6)
def zar():
    n = n_(1.9); a = np.zeros(n)
    def click(f, g): t = T(.05); return g * (np.sin(2 * np.pi * f * t) + .6 * np.sin(2 * np.pi * f * 1.62 * t) + .5 * R.randn(len(t)) * np.exp(-t * 900)) * np.exp(-t * R.uniform(110, 170))
    for i in range(15): put(a, click(R.uniform(1700, 2900), R.uniform(.25, .55)), .04 + i * .046 + R.uniform(-.012, .012))
    t, d = .86, .15
    for i in range(9): put(a, click(R.uniform(1200, 2100), .95 * .84 ** i), t); put(a, click(R.uniform(1300, 2300), .7 * .84 ** i), t + d * R.uniform(.3, .6)); w = click(330, .6 * .8 ** i); put(a, w, t); t += d; d *= .82
    return ends(room(a, .35, .22, 5000), .002, .25)
def gong():
    t = T(5.5); a = np.zeros(len(t)); base = 92.
    for k in range(70): f = base * (1 + k * .47 + R.uniform(-.16, .16)) * (1 + .0008 * k); up = .008 + .22 * min(1, k / 30) * R.uniform(.6, 1.3); a += (1 / (1 + k * .055)) * np.sin(2 * np.pi * f * t * (1 - .0035 * np.exp(-t * 3)) + R.uniform(0, 6)) * (1 - np.exp(-t / up)) * np.exp(-t * (.55 + .045 * k)) * (1 + .22 * np.sin(2 * np.pi * R.uniform(.6, 3.) * t + R.uniform(0, 6)))
    a[:n_(.12)] += 9 * low(R.randn(n_(.12)), 420) * np.exp(-T(.12) * 38); return ends(room(a, 2.6, .25, 3800), .001, 2.0)
def ilahi():
    m = [(146.8, .8), (164.8, .45), (174.6, .75), (196., .5), (174.6, .4), (164.8, .45), (155.6, .5), (146.8, 1.75)]; v = list('ieeaaeeo'); n = n_(sum(d for _, d in m) + 1.4); a = np.zeros(n)
    for i in range(6): x = voice([(f * 2 ** (R.uniform(-9, 9) / 1200), d) for f, d in m], v); put(a, x / x.std(), R.uniform(0, .035), .8)
    s = sum(d for _, d in m)
    for i in range(4): x = voice([(146.8 / 2 * 2 ** (R.uniform(-7, 7) / 1200), s)], ['o']); put(a, x / x.std(), R.uniform(0, .04), .6)
    k = n_(s); a[k - n_(.5):k + n_(.05)] *= np.linspace(1, 0, n_(.5) + n_(.05)) if True else 1; a[k + n_(.05):] = 0; return ends(room(a, 3.2, .8, 3000), .18, 1.2)
def fars():
    c = lambda x: 293.7 * 2 ** (x / 1200); S = [0, 140, 300, 500, 700, 800, 1000, 1200]; n = n_(6.4); a = np.zeros(n)   # Shur: the second is a quarter tone low
    line = [(4, 0, .5), (5, .5, .18), (4, .68, .18), (3, .86, .5), (4, 1.4, .18), (3, 1.58, .18), (2, 1.76, .62), (3, 2.42, .18), (2, 2.6, .18), (1, 2.78, .8), (2, 3.62, .16), (1, 3.78, .16), (0, 3.94, 1.5)]
    for k, at, d in line:
        put(a, pluck(c(S[k]), 1.7, .34), at, 1.); put(a, pluck(c(S[k]) * 2.003, 1.3, .3), at + .004, .45)
        if d > .45:
            q = at + .085
            while q < at + d - .05: put(a, pluck(c(S[k]) * R.uniform(.999, 1.001), .9, .4), q, .42); q += .078
    f = np.concatenate([np.full(n_(d), c(S[k])) for k, d in ((0, .5), (3, .9), (2, .55), (1, .85), (0, 1.9))]); f = signal.filtfilt([1 / 2500.] * 2500, [1], np.pad(f, 5200, 'edge'))[5200:-5200]; e = np.minimum(1, np.minimum(np.arange(len(f)), np.arange(len(f))[::-1]) / n_(.3)); ney = (tone(f, [1, .28, .16, .05], .011, 5.3) + .25 * band(R.randn(len(f)), 900, 3800)) * e; put(a, ney, .9, .20)
    for at, g in ((0, 1), (.86, .6), (1.4, .8), (2.42, .6), (2.78, 1), (3.94, 1)): t = T(.5); put(a, np.sin(2 * np.pi * (82 + 30 * np.exp(-t * 30)) * t) * np.exp(-t * 9), at, .55 * g)
    return ends(room(a, 1.7, .3, 5000), .003, 1.4)
def kurt(): a = np.zeros(n_(6)); put(a, rec('wolf_howl1'), .1, 1); put(a, rec('wolf_howl2', .94), 2.3, .5); return ends(room(a, 2.6, .5, 3200) + .03 * wind(6, 250, 600, 6, 1.1, .05), .05, 1.6)
def viking():
    n = n_(4.8); a = np.zeros(n); w = [rec('bld_hit1'), rec('bld_hit2')]
    for i, at in enumerate((0, .62, 1.24, 1.55, 1.86)): t = T(.8); put(a, np.sin(2 * np.pi * (58 + 42 * np.exp(-t * 26)) * t) * np.exp(-t * 6), at, 1.1); put(a, low(w[i % 2], 2600)[:n_(.4)], at + .008, .55)
    f = np.concatenate([np.full(n_(.55), 98.), np.full(n_(1.7), 146.8)]); f = signal.filtfilt([1 / 1800.] * 1800, [1], np.pad(f, 4000, 'edge'))[4000:-4000]; u = np.arange(len(f)) / len(f); e = np.minimum(1, u * 14) * np.minimum(1, (1 - u) * 5); h = low(np.tanh(1.6 * tone(f, [1, .9, .75, .55, .4, .28, .18, .1], .004, 4.8)), 1500) * e; put(a, h, 1.95, .42); return ends(room(a, 2.4, .42, 2600), .002, 1.2)

ALL = dict(mountains=soguk, ergenekon=demir, river=dere, highlands=at_kosusu, plains=bozkir, deniz=marti, kraken=kraken, nile=kum, valley=cayir, random=zar, turk=kurt, bizans=ilahi, cin=gong, sasani=fars, viking=viking)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for k in sys.argv[1:] or ALL:
        R.seed(7); x = ALL[k](); x = x / abs(x).max() * .9; x = np.tanh(x * 1.15) / np.tanh(1.15)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', 'loudnorm=I=-19:TP=-2:LRA=14', '-ar', '44100', '-b:a', '80k', os.path.join(OUT, k + '.mp3')], input=x.astype(np.float32).tobytes(), check=True)
        print(k, round(len(x) / SR, 1), 's', os.path.getsize(os.path.join(OUT, k + '.mp3')))
