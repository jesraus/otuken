# Ötüken - the snake soldier speaks in a hiss (owner 2026-12-25: "tıslayarak konuşan bir yapısı olsun"). No new recording: the foot
# soldier's lines lose their voice and keep their mouth (the shape of the sound over noise instead of over a tone), every s and
# z is drawn out, and a serpent's breath runs under them.   python tools/make-hiss-voice.py   (ffmpeg, numpy, scipy)
import subprocess, numpy as np
from scipy.signal import stft, istft, butter, sosfilt
D = 'assets/sfx/'; R = 32000; rng = np.random.default_rng(3)
LINES = {'yi_tr': ('ya_tr', dict(select=[1, 2, 3], move=[1, 2], attack=[1, 2, 4])), 'yi_en': ('sd2_en', dict(select=[1, 2, 3], move=[1, 2, 3], attack=[1, 2, 4]))}
def read(p): return np.frombuffer(subprocess.check_output(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(R), '-f', 'f32le', '-']), 'f4').astype(float)
def hiss(x, n, k):
    N = 768; _, _, X = stft(x, R, nperseg=N, noverlap=N * 3 // 4); f = np.fft.rfftfreq(N, 1 / R); M = abs(X)
    c = np.fft.irfft(np.log(M + 1e-6), axis=0); c[34:-34] = 0; E = np.exp(np.fft.rfft(c, axis=0).real)          # the mouth's shape without the voice's own tone
    E = np.stack([np.interp(f, f * .90, E[:, i]) for i in range(E.shape[1])], 1)                                     # a longer throat
    E *= (1 / (1 + (260 / np.maximum(f, 1)) ** 3) * (1 + 2.6 * np.exp(-((f - 6200) / 2300) ** 2) + .8 * np.exp(-((f - 3100) / 900) ** 2)))[:, None]
    sib = M[(f > 4200) & (f < 11000)].sum(0) / (M[(f > 200) & (f < 3500)].sum(0) + 1e-6); loud = M.sum(0) / M.sum(0).max(); at = np.clip((sib - .55) / .6, 0, 1) * (loud > .05)
    step = 1 / (1.12 + 1.3 * at); pos = np.cumsum(1 / step); out = np.interp(np.arange(int(pos[-1])), pos, np.arange(len(pos)))      # slower, and slowest on the s
    E = np.stack([np.interp(out, np.arange(E.shape[1]), row) for row in E]); Z = E * np.exp(2j * np.pi * rng.random(E.shape)); W = np.stack([np.interp(out, np.arange(M.shape[1]), row) for row in abs(X)]) * np.exp(1j * np.angle(X[:, np.clip(out.astype(int), 0, X.shape[1] - 1)]))
    _, y = istft(Z, R, nperseg=N, noverlap=N * 3 // 4); _, d = istft(W, R, nperseg=N, noverlap=N * 3 // 4); y = y[:len(d)] / abs(y).max(); d = d[:len(y)] / abs(d).max()
    t = np.arange(len(y)) / R; y = y * (1 + .22 * np.sin(2 * np.pi * 27 * t)) + .30 * d * (.55 + .45 * np.sin(2 * np.pi * 41 * t))      # a flutter, and a rest of the throat
    b = read(D + f'serpent_hiss{1 + n % 2}.mp3'); b = sosfilt(butter(2, 1800, 'high', fs=R, output='sos'), b); b = b / abs(b).max(); lead = int(.10 * R); L = len(y) + int((.62 if k == 'attack' else .42) * R); o = np.zeros(L + lead)
    o[lead:lead + len(y)] += y * .9; m = min(len(b), L + lead); env = np.interp(np.arange(m) / R, [0, .1, .25, max(.3, len(y) / R - .1), len(y) / R + .12, m / R], [0, .30, .10, .10, .42, 0]); o[:m] += b[:m] * env
    o = np.tanh(1.5 * o / abs(o).max()); e = np.sqrt((o ** 2).mean()); o *= min(.93 / abs(o).max(), .12 / e); z = int(.05 * R); o[-z:] *= np.linspace(1, 0, z); return o
for to, (src, kinds) in LINES.items():
    n = 0
    for k, L in kinds.items():
        for i, j in enumerate(L):
            y = hiss(read(f'{D}vo/{src}_{k}{j}.mp3'), n, k); n += 1
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-b:a', '64k', f'{D}vo/{to}_{k}{i + 1}.mp3'], input=y.astype('f4').tobytes(), check=True); print(to, k, i + 1, round(len(y) / R, 2), 's')
