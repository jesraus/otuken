// Turkish-myth / steppe sound set (2026-12-13): every sound here is synthesized from scratch by this script (no samples,
// no downloads, no web service): seeded noise, Karplus-Strong plucked strings, additive voices and modal drums.
// Original work for the game; same licence as the code.
//   assets/sfx/<name>.mp3     effects (44.1 kHz mono, 96 kb/s, like the recorded ones), names in SFX below
//   assets/music/<name>.m4a   the menu track (kopuz + throat singing) and the battle track (kös / davul, 9/8)
// Each effect is levelled to the peak / mean (ffmpeg volumedetect) of the sound it replaces, so the `vol` numbers in
// src/audio.js keep their meaning. Deterministic: the same script writes the same samples.
// Run: node tools/gen-myth-audio.mjs [--only <substring>] [--wav <dir>]   (needs ffmpeg on PATH)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SR = 44100, TAU = Math.PI * 2;
const args = process.argv.slice(2);
const ONLY = args.includes('--only') ? args[args.indexOf('--only') + 1] : '';
const WAVDIR = args.includes('--wav') ? path.resolve(args[args.indexOf('--wav') + 1]) : null;

// ---------- building blocks ----------
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const buf = (sec) => new Float32Array(Math.ceil(sec * SR));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
// piecewise curve through [t, v] points, smoothstep between them
function curve(pts, t) {
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [t0, v0] = pts[i - 1], [t1, v1] = pts[i]; return v0 + (v1 - v0) * smooth((t - t0) / (t1 - t0)); }
  return pts[pts.length - 1][1];
}

class Biquad {
  constructor() { this.b0 = 1; this.b1 = this.b2 = this.a1 = this.a2 = 0; this.x1 = this.x2 = this.y1 = this.y2 = 0; }
  set(type, f, Q) {
    f = clamp(f, 10, SR * 0.45);
    const w = TAU * f / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * Q);
    let b0, b1, b2; const a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; }
    else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
    else { b0 = al; b1 = 0; b2 = -al; }   // band-pass, 0 dB at the centre
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    return this;
  }
  run(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}
const filt = (x, type, f, Q = 0.707) => { const b = new Biquad().set(type, f, Q); for (let i = 0; i < x.length; i++) x[i] = b.run(x[i]); return x; };

// Freeverb-style room (8 combs, 4 all-passes); returns the wet signal only
function reverbWet(x, { room = 0.84, damp = 0.3, spread = 0, pre = 0.012 } = {}) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map((n) => ({ b: new Float32Array(n + spread), i: 0, f: 0 }));
  const aps = [556, 441, 341, 225].map((n) => ({ b: new Float32Array(n + spread), i: 0 }));
  const pd = Math.round(pre * SR), out = new Float32Array(x.length);
  for (let n = 0; n < x.length; n++) {
    const inp = (n >= pd ? x[n - pd] : 0) * 0.015;
    let s = 0;
    for (const c of combs) { const y = c.b[c.i]; c.f = y * (1 - damp) + c.f * damp; c.b[c.i] = inp + c.f * room; if (++c.i >= c.b.length) c.i = 0; s += y; }
    for (const a of aps) { const bo = a.b[a.i]; a.b[a.i] = s + bo * 0.5; s = bo - s; if (++a.i >= a.b.length) a.i = 0; }
    out[n] = s * 3;
  }
  return out;
}
function reverb(x, mix, o) { const w = reverbWet(x, o); for (let i = 0; i < x.length; i++) x[i] = x[i] * (1 - mix * 0.4) + w[i] * mix; return x; }

// modal drum: kös (big copper kettle drum), davul, tüngür (shaman frame drum)
function drum(out, t0, o, amp, r) {
  const { f0, glide = 0.4, glideT = 0.03, decay = 0.6, modes = [[1, 1, 1]], noise = 0.3, noiseF = 800, noiseDecay = 0.05, click = 0.1, clickF = 2500, len } = o;
  const n0 = Math.round(t0 * SR), N = Math.round((len || decay * 6) * SR);
  const lp = new Biquad().set('lp', noiseF, 0.8), hp = new Biquad().set('hp', clickF, 0.7);
  let ph = 0;
  for (let i = 0; i < N && n0 + i < out.length; i++) {
    if (n0 + i < 0) continue;
    const t = i / SR, f = f0 * (1 + glide * Math.exp(-t / glideT));
    ph += TAU * f / SR;
    let s = 0;
    for (const [rt, a, dm] of modes) s += a * Math.sin(ph * rt) * Math.exp(-t / (decay * dm));
    const nz = r() * 2 - 1;
    s += noise * lp.run(nz) * Math.exp(-t / noiseDecay) + click * hp.run(nz) * Math.exp(-t / 0.004);
    out[n0 + i] += amp * s * Math.min(1, i / 24);
  }
}
// (the stick's slap and the copper shell's upper modes carry the kös on small speakers)
const KOS = (f0 = 50) => ({ f0, glide: 0.6, glideT: 0.035, decay: 0.85, modes: [[1, 1, 1], [1.52, 0.45, 0.55], [1.98, 0.3, 0.45], [2.44, 0.2, 0.35], [2.9, 0.12, 0.3], [3.62, 0.08, 0.25], [4.41, 0.06, 0.2], [5.3, 0.04, 0.16]], noise: 0.9, noiseF: 1100, noiseDecay: 0.11, click: 0.35, clickF: 1800, len: 4 });
const DUM = (f0 = 78) => ({ f0, glide: 0.35, glideT: 0.025, decay: 0.3, modes: [[1, 1, 1], [1.58, 0.35, 0.5], [2.2, 0.15, 0.4]], noise: 0.6, noiseF: 1400, noiseDecay: 0.035, click: 0.2, len: 1.6 });
const TEK = () => ({ f0: 410, glide: 0.1, glideT: 0.01, decay: 0.045, modes: [[1, 0.5, 1], [1.7, 0.3, 0.7]], noise: 0.25, noiseF: 4500, noiseDecay: 0.02, click: 0.9, clickF: 2200, len: 0.3 });
const TUNGUR = (f0 = 118) => ({ f0, glide: 0.15, glideT: 0.02, decay: 0.32, modes: [[1, 1, 1], [1.62, 0.4, 0.6], [2.31, 0.22, 0.45], [2.9, 0.1, 0.3]], noise: 0.55, noiseF: 1300, noiseDecay: 0.05, click: 0.15, len: 1.6 });
// the iron pendants on a shaman's drum (çıngırak)
function jingle(out, t0, amp, r, n = 9) {
  for (let k = 0; k < n; k++) {
    const f = 2600 + r() * 3400, st = Math.round((t0 + r() * 0.07) * SR), dec = 0.1 + r() * 0.22, a = amp * (0.5 + r() * 0.5) / n * 3;
    const f2 = f * (1.37 + r() * 0.2);
    for (let i = 0; i < dec * 5 * SR && st + i < out.length; i++) { if (st + i < 0) continue; const t = i / SR, e = Math.exp(-t / dec); out[st + i] += a * e * (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f2 * t)) * Math.min(1, i / 30); }
  }
}

// Karplus-Strong plucked string with all-pass tuning
function pluck(out, t0, freq, amp, r, { t60 = 1.6, bright = 0.6, pick = 0.2, dur } = {}) {
  const D = SR / freq - 0.5, L = Math.max(2, Math.floor(D)), fr = D - L, C = (1 - fr) / (1 + fr);
  const b = new Float32Array(L);
  let lp = 0;
  for (let k = 0; k < L; k++) { lp += (0.25 + 0.75 * bright) * ((r() * 2 - 1) - lp); b[k] = lp; }
  const p = Math.max(1, Math.round(pick * L)), c = b.slice();
  let mean = 0;
  for (let k = 0; k < L; k++) { b[k] = c[k] - c[(k - p + L) % L]; mean += b[k]; }
  mean /= L; for (let k = 0; k < L; k++) b[k] -= mean;
  const rho = Math.pow(10, -3 / (t60 * freq));
  const n0 = Math.round(t0 * SR), N = Math.round((dur || t60 * 1.1) * SR);
  let idx = 0, prev = 0, ax = 0, ay = 0;
  for (let i = 0; i < N && n0 + i < out.length; i++) {
    const y = b[idx], f = rho * 0.5 * (y + prev);
    const a = C * f + ax - C * ay; ax = f; ay = a;
    b[idx] = a; prev = y; if (++idx >= L) idx = 0;
    if (n0 + i >= 0) out[n0 + i] += amp * y * (i > N - 400 ? (N - i) / 400 : 1);
  }
}
// one kopuz stroke: the melody string with the drone string struck with it; `double`: the quick down-up stroke
function stroke(out, t, midi, amp, r, { drone = 57, double = false, t60 = 1.5 } = {}) {
  pluck(out, t, mtof(midi), amp, r, { t60, bright: 0.65 });
  if (drone) pluck(out, t + 0.007, mtof(drone), amp * 0.4, r, { t60: t60 * 1.2, bright: 0.45 });
  if (double) {
    pluck(out, t + 0.075, mtof(midi), amp * 0.45, r, { t60, bright: 0.8, pick: 0.12 });
    if (drone) pluck(out, t + 0.08, mtof(drone), amp * 0.2, r, { t60, bright: 0.6 });
  }
}
// the kopuz's leather-covered bowl: two body resonances and a little skin buzz
function kopuzBody(x) {
  const a = new Biquad().set('bp', 240, 1.6), b = new Biquad().set('bp', 780, 2.2), h = new Biquad().set('hp', 70, 0.7);
  for (let i = 0; i < x.length; i++) { const s = x[i]; const y = s + 0.9 * a.run(s) + 0.45 * b.run(s); x[i] = Math.tanh(1.3 * h.run(y)) / 1.3; }
  return x;
}

// additive voice: harmonics of a moving f0, shaped by formants (Lorentz peaks), with an optional narrow emphasis on
// one harmonic (the whistle of throat singing) and a sub-harmonic (the growl of kargyraa / big beasts)
function voice(out, t0, dur, o, r) {
  const { f0 = (t) => 110, amp = (t) => 1, formants = [[500, 160, 1], [1100, 220, 0.6]], floor = 0.08, tilt = 0.9, maxF = 6000,
    whistle = null, wAmp = 5, jitter = 0.003, vib = 0, vibF = 5, sub = 0, noise = 0, noiseF = 900, noiseQ = 0.8, drive = 0 } = o;
  const n0 = Math.round(t0 * SR), N = Math.round(dur * SR);
  const nb = new Biquad().set('bp', noiseF, noiseQ);
  let th = 0, jw = 0;
  for (let i = 0; i < N && n0 + i < out.length; i++) {
    const t = i / SR;
    if ((i & 63) === 0) jw = jw * 0.9 + (r() * 2 - 1) * jitter;
    const f = f0(t) * (1 + jw + vib * Math.sin(TAU * vibF * t));
    th += TAU * f / SR; if (th > TAU * 1e4) th -= TAU * 1e4;
    const nH = Math.max(1, Math.min(80, Math.floor(maxF / f)));
    const hc = whistle ? whistle(t) : 0;
    const c2 = 2 * Math.cos(th);
    let s0 = 0, s1 = Math.sin(th), sum = 0;
    for (let n = 1; n <= nH; n++) {
      if (n > 1) { const s2 = c2 * s1 - s0; s0 = s1; s1 = s2; }
      const fn = n * f;
      let g = floor;
      for (const [F, B, A] of formants) { const d = (fn - F) / (B / 2); g += A / (1 + d * d); }
      g /= Math.pow(n, tilt);
      if (whistle) { const d = n - hc; g *= 1 + wAmp * Math.exp(-d * d / 0.18); }
      sum += g * s1;
    }
    if (sub) sum *= 1 + sub * Math.sin(th / 2);
    if (noise) sum += noise * nb.run(r() * 2 - 1) * 3;
    let y = sum * amp(t);
    if (drive) y = Math.tanh(y * drive) / drive;
    if (n0 + i >= 0) out[n0 + i] += y;
  }
}
// filtered noise with a moving centre (hiss, fire, breath)
function noiseBand(out, t0, dur, { fc, q = 1, type = 'bp', amp, crackle = 0 }, r) {
  const n0 = Math.round(t0 * SR), N = Math.round(dur * SR), b = new Biquad(), b2 = new Biquad();
  let cr = 0;
  for (let i = 0; i < N && n0 + i < out.length; i++) {
    const t = i / SR;
    if ((i & 31) === 0) { b.set(type, fc(t), q); b2.set(type, fc(t), q); }
    let s = b2.run(b.run(r() * 2 - 1));
    if (crackle) { if (r() < crackle / SR) cr = (r() * 2 - 1) * 1.5; cr *= 0.93; s += cr; }
    if (n0 + i >= 0) out[n0 + i] += s * amp(t);
  }
}
const env = (a, hold, rel) => (t) => (t < a ? t / a : t < a + hold ? 1 : Math.max(0, 1 - (t - a - hold) / rel));

// ---------- levels ----------
const stats = (chs) => { let pk = 0, ss = 0, n = 0; for (const x of chs) for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > pk) pk = v; ss += x[i] * x[i]; n++; } return { pk, rms: Math.sqrt(ss / n) }; };
const db = (v) => 20 * Math.log10(v || 1e-9);
// level to the replaced sound: mean (RMS) at `mean` dB unless that would put the peak over `peak` dB; `limit`
// allows a soft limiter on the peaks instead (drums), so the mean can be reached. `hp`: the mean above 200 Hz to
// reach as well (what laptop / phone speakers play of a kös), at most +6 dB over the full-band match. `loop`: no fade
function level(chs, peak, mean, limit, { hp, loop } = {}) {
  let { pk, rms } = stats(chs);
  let gm = Math.pow(10, mean / 20) / rms;
  const gp = Math.pow(10, peak / 20) / pk;
  if (hp !== undefined) {
    const h = chs.map((x) => { const y = x.slice(); filt(y, 'hp', 200); return filt(y, 'hp', 200); });
    gm = Math.max(gm, Math.min(Math.pow(10, hp / 20) / stats(h).rms, gm * 2));
  }
  const P = Math.pow(10, peak / 20);
  if (limit && gm > gp) {
    const g = Math.min(gm, gp * 2.2);
    for (const x of chs) for (let i = 0; i < x.length; i++) { const v = x[i] * g; const a = Math.abs(v); x[i] = a < P * 0.6 ? v : Math.sign(v) * (P * 0.6 + P * 0.4 * Math.tanh((a - P * 0.6) / (P * 0.4))); }
  } else { const g = Math.min(gm, gp); for (const x of chs) for (let i = 0; i < x.length; i++) x[i] *= g; }
  // short fades at both ends (no clicks)
  if (!loop) for (const x of chs) { const F = Math.min(220, x.length >> 2); for (let i = 0; i < F; i++) { x[x.length - 1 - i] *= i / F; } }
  return chs;
}
function trimTail(x, thr = 0.0006) { let e = x.length; while (e > SR * 0.2 && Math.abs(x[e - 1]) < thr) e--; return x.slice(0, Math.min(x.length, e + 200)); }

// ---------- the effects ----------
const kopuzFlourish = (out, t, r, notes, gap, amp) => { notes.forEach((m, k) => stroke(out, t + k * gap, m, amp * (0.75 + 0.25 * k / notes.length), r, { drone: k % 2 ? 0 : 57, t60: 1.2 })); };

function howl(out, t0, r, { lo = 390, hi = 620, dur = 2.8, amp = 1, rise = 0.5, end = 0.7 } = {}) {
  voice(out, t0, dur, {
    f0: (t) => curve([[0, lo], [rise, hi], [dur - end, hi * 0.97], [dur, lo * 0.95]], t),
    amp: (t) => amp * curve([[0, 0], [0.25, 0.8], [rise + 0.2, 1], [dur - 0.5, 0.85], [dur, 0]], t),
    formants: [[800, 900, 1], [1600, 600, 0.25]], floor: 0.02, tilt: 2.2, maxF: 3000, vib: 0.011, vibF: 5.2, jitter: 0.002,
    noise: 0.03, noiseF: 1400, noiseQ: 1.5,
  }, r);
}
function snarl(out, t0, r, { dur = 0.55, f = 120 } = {}) {
  voice(out, t0, dur, {
    f0: (t) => f * (1 + 0.25 * Math.sin(TAU * 3 * t)),
    amp: (t) => curve([[0, 0], [0.04, 0.8], [dur * 0.7, 1], [dur, 0]], t) * (0.55 + 0.45 * Math.abs(Math.sin(TAU * 14 * t))),
    formants: [[650, 300, 1], [1500, 400, 0.6], [2700, 500, 0.25]], floor: 0.1, tilt: 0.6, maxF: 5000, jitter: 0.02, sub: 0.6,
    noise: 0.35, noiseF: 900, noiseQ: 1.2, drive: 2,
  }, r);
  noiseBand(out, t0 + dur * 0.8, 0.08, { fc: () => 2600, q: 0.9, amp: (t) => 1.6 * Math.exp(-t / 0.012) }, r);   // the jaws snapping
}
function roar(out, t0, r, { dur = 1.9, f = 72, form = 1, amp = 1, rough = 0.7 } = {}) {
  voice(out, t0, dur, {
    f0: (t) => curve([[0, f * 0.85], [0.3, f * 1.15], [dur * 0.6, f], [dur, f * 0.75]], t),
    amp: (t) => amp * curve([[0, 0], [0.18, 1], [dur * 0.65, 0.9], [dur, 0]], t) * (1 - rough * 0.3 + rough * 0.3 * Math.sin(TAU * 31 * t)),
    formants: [[(380) * form, 220, 1], [900 * form, 300, 0.7], [2300 * form, 600, 0.25]], floor: 0.12, tilt: 0.7, maxF: 4500, jitter: 0.03, sub: rough,
    noise: 0.5, noiseF: 700 * form, noiseQ: 0.7, drive: 2.5,
  }, r);
}

const SFX = {
  // single kös strikes (enemy reached a new age: a war drum far away; a player beaten)
  kos1: { len: 3.2, peak: -2, mean: -19, hp: -40, limit: 1, render(o, r) { drum(o, 0, KOS(50), 1, r); reverb(o, 0.35, { room: 0.86 }); } },
  kos2: { len: 3.2, peak: -2, mean: -19, hp: -40, limit: 1, render(o, r) { drum(o, 0, KOS(56), 0.6, r); drum(o, 0.018, KOS(49), 0.8, r); reverb(o, 0.35, { room: 0.86 }); } },
  // the age-up riser (replaces k_riser): a kös roll that gathers speed over a throat-sung drone whose whistle climbs
  kos_roll: { len: 2.6, peak: -3.3, mean: -18.3, hp: -27, limit: 1, render(o, r) {
    let t = 0, gap = 0.26, k = 0;
    while (t < 1.78) { { const a = 0.3 + 0.7 * (t / 1.78) ** 1.5; drum(o, t, KOS(k % 2 ? 57 : 51), a, r); drum(o, t + 0.004, DUM(k % 2 ? 84 : 79), a * 0.5, r); } t += gap; gap = Math.max(0.045, gap * 0.84); k++; }
    voice(o, 0, 2.2, { f0: () => 110, amp: (t) => 0.6 * curve([[0, 0], [1.2, 0.8], [1.9, 1], [2.2, 0]], t), whistle: (t) => curve([[0.3, 6], [1.0, 8], [1.5, 9], [1.9, 12]], t), formants: [[520, 180, 1], [1150, 220, 0.6]], jitter: 0.001, vib: 0.003 }, r);
    reverb(o, 0.3);
  } },
  // the age-up hit (replaces impact_big / k_boom): DÜM ... DÜM on two kös
  kos_age: { len: 3.6, peak: -1, mean: -15, hp: -31, limit: 1, render(o, r) {
    drum(o, 0, KOS(48), 1, r); drum(o, 0.016, KOS(63), 0.7, r); drum(o, 0.42, KOS(50), 0.8, r); drum(o, 0.43, KOS(61), 0.55, r);
    jingle(o, 0.42, 0.25, r, 6); reverb(o, 0.4, { room: 0.88 });
  } },
  // under attack (replaces k_boom under the horn): the war davul, DÜM DÜM tek-tek DÜM
  davul_alarm: { len: 2.2, peak: -2, mean: -15.5, hp: -35, limit: 1, render(o, r) {
    drum(o, 0, KOS(52), 1, r); drum(o, 0.005, DUM(80), 0.6, r); drum(o, 0.3, KOS(52), 0.85, r); drum(o, 0.3, DUM(78), 0.5, r);
    drum(o, 0.55, TEK(), 0.5, r); drum(o, 0.66, TEK(), 0.4, r); drum(o, 0.8, KOS(50), 1, r); drum(o, 0.8, DUM(76), 0.6, r);
    reverb(o, 0.3);
  } },
  // the call to war when the peace time ends: a longer kös and davul beat
  kos_cenk: { len: 3.4, peak: -2, mean: -16.5, hp: -33, limit: 1, render(o, r) {
    const T = 0.16; const pat = [[0, 'K'], [2, 't'], [4, 'K'], [6, 't'], [7, 't'], [9, 'K'], [11, 't'], [13, 'K'], [15, 't'], [16, 't'], [18, 'KK']];
    for (const [p, w] of pat) { const t = p * T; if (w[0] === 'K') { drum(o, t, KOS(w === 'KK' ? 48 : 52), w === 'KK' ? 1 : 0.75, r); drum(o, t, DUM(79), 0.45, r); } else drum(o, t, TEK(), 0.45, r); }
    reverb(o, 0.32);
  } },
  // victory (with horn_end): kös beat, then a bright kopuz cadence
  kos_zafer: { len: 6, peak: -3, mean: -19, hp: -32, limit: 1, render(o, r) {
    for (const [t, a] of [[0, 0.9], [0.6, 0.8], [1.2, 0.9], [1.4, 0.8], [1.6, 1]]) { drum(o, t, KOS(51), a, r); drum(o, t, DUM(80), a * 0.4, r); }
    drum(o, 0.45, TEK(), 0.35, r); drum(o, 1.05, TEK(), 0.35, r);
    const k = buf(6);
    kopuzFlourish(k, 2.2, r, [57, 60, 62, 64, 67, 69, 72], 0.1, 0.55);
    stroke(k, 3.0, 69, 0.75, r, { drone: 57, double: true, t60: 2.4 }); stroke(k, 3.0, 64, 0.4, r, { drone: 0, t60: 2.4 });
    kopuzBody(k); for (let i = 0; i < o.length; i++) o[i] += k[i] * 0.8;
    drum(o, 3.0, KOS(50), 0.6, r); jingle(o, 3.0, 0.2, r, 6);
    reverb(o, 0.3);
  } },
  // defeat (with the slowed horn_end): three heavy, muffled kös strikes over a low throat drone
  kos_yenilgi: { len: 6, peak: -3, mean: -20, hp: -36, limit: 1, render(o, r) {
    const muffled = (f) => Object.assign(KOS(f), { decay: 0.6, noiseF: 380 });
    drum(o, 0, muffled(48), 1, r); drum(o, 1.25, muffled(46), 0.75, r); drum(o, 2.5, muffled(44), 0.55, r);
    voice(o, 0.4, 5.2, { f0: (t) => 55 * (1 - 0.03 * t / 5), amp: (t) => 0.12 * curve([[0, 0], [1.5, 1], [3.5, 0.8], [5.2, 0]], t), formants: [[420, 160, 1], [800, 200, 0.5]], sub: 0.5, jitter: 0.004 }, r);
    reverb(o, 0.35, { room: 0.88 });
  } },
  // research done (replaces k_bell): two rising kopuz strokes
  kopuz_up: { len: 1.8, peak: -1, mean: -23, render(o, r) { stroke(o, 0, 64, 0.7, r, { drone: 57 }); stroke(o, 0.14, 69, 0.9, r, { drone: 64, double: true, t60: 1.6 }); kopuzBody(o); reverb(o, 0.2); } },
  // quest done (replaces k_cash): a pentatonic kopuz run and a strum, a soft frame-drum beat under it
  kopuz_quest: { len: 2.4, peak: -1, mean: -22.5, render(o, r) {
    kopuzFlourish(o, 0, r, [57, 60, 62, 64, 67], 0.075, 0.6);
    stroke(o, 0.42, 69, 0.9, r, { drone: 57, double: true, t60: 1.8 }); stroke(o, 0.42, 76, 0.35, r, { drone: 0, t60: 1.8 });
    kopuzBody(o); drum(o, 0.42, TUNGUR(), 0.35, r); reverb(o, 0.22);
  } },
  // Kam Ana heals: two (or three) beats of the shaman's frame drum and its iron pendants
  tungur1: { len: 1.2, peak: -4, mean: -24, limit: 1, render(o, r) { drum(o, 0, TUNGUR(118), 1, r); drum(o, 0.17, TUNGUR(122), 0.55, r); jingle(o, 0, 0.35, r); jingle(o, 0.17, 0.2, r, 5); reverb(o, 0.2); } },
  tungur2: { len: 1.2, peak: -4, mean: -24, limit: 1, render(o, r) { drum(o, 0, TUNGUR(112), 0.9, r); drum(o, 0.13, TUNGUR(116), 0.5, r); drum(o, 0.26, TUNGUR(114), 0.7, r); jingle(o, 0, 0.3, r); jingle(o, 0.26, 0.25, r, 6); reverb(o, 0.2); } },
  // Bozkurt: howls (trained, far ambience), a short call (selected), snarls (attack), yelps (death)
  wolf_howl1: { len: 3.6, peak: -3, mean: -19, render(o, r) { howl(o, 0, r, { lo: 380, hi: 610, dur: 2.9 }); reverb(o, 0.35, { room: 0.87, damp: 0.4 }); } },
  wolf_howl2: { len: 3.9, peak: -3, mean: -19, render(o, r) { howl(o, 0, r, { lo: 360, hi: 560, dur: 2.6, rise: 0.4 }); howl(o, 0.7, r, { lo: 430, hi: 690, dur: 2.6, amp: 0.45, rise: 0.6 }); reverb(o, 0.38, { room: 0.87, damp: 0.4 }); } },
  wolf_call1: { len: 2.0, peak: -3, mean: -19, render(o, r) { howl(o, 0, r, { lo: 420, hi: 650, dur: 1.45, rise: 0.25, end: 0.45 }); reverb(o, 0.3, { damp: 0.4 }); } },
  wolf_snarl1: { len: 0.75, peak: -4, mean: -20, render(o, r) { snarl(o, 0, r, { dur: 0.5, f: 118 }); reverb(o, 0.12); } },
  wolf_snarl2: { len: 0.8, peak: -4, mean: -20, render(o, r) { snarl(o, 0, r, { dur: 0.58, f: 104 }); reverb(o, 0.12); } },
  wolf_snarl3: { len: 0.7, peak: -4, mean: -20, render(o, r) { snarl(o, 0, r, { dur: 0.42, f: 132 }); reverb(o, 0.12); } },
  wolf_yelp1: { len: 1.0, peak: -6, mean: -21, render(o, r) {
    const y = (t0, a, b, d, A) => voice(o, t0, d, { f0: (t) => a + (b - a) * (t / d), amp: (t) => A * curve([[0, 0], [0.02, 1], [d, 0]], t), formants: [[1100, 900, 1]], floor: 0.03, tilt: 1.6, maxF: 4000, jitter: 0.004, noise: 0.05, noiseF: 1800 }, r);
    y(0, 1150, 620, 0.2, 1); y(0.3, 820, 480, 0.35, 0.55); reverb(o, 0.2);
  } },
  wolf_yelp2: { len: 0.9, peak: -6, mean: -21, render(o, r) {
    voice(o, 0, 0.5, { f0: (t) => 980 - 700 * t, amp: (t) => curve([[0, 0], [0.02, 1], [0.15, 0.7], [0.5, 0]], t), formants: [[1000, 900, 1]], floor: 0.03, tilt: 1.6, maxF: 4000, jitter: 0.006, noise: 0.06, noiseF: 1600 }, r);
    reverb(o, 0.2);
  } },
  // Tepegöz: the one-eyed giant's roar
  tepegoz_roar1: { len: 2.4, peak: -2, mean: -16.5, render(o, r) { roar(o, 0, r, { dur: 1.9, f: 70 }); reverb(o, 0.3, { room: 0.86 }); } },
  tepegoz_roar2: { len: 2.2, peak: -2, mean: -16.5, render(o, r) { roar(o, 0, r, { dur: 1.6, f: 82, form: 0.9 }); reverb(o, 0.3, { room: 0.86 }); } },
  // Evren: the dragon-serpent - a lower roar with a screech in it, and its breath of fire
  evren_roar1: { len: 2.8, peak: -2, mean: -16.5, render(o, r) {
    roar(o, 0, r, { dur: 2.2, f: 56, form: 0.85, rough: 0.9 });
    voice(o, 0.15, 1.8, { f0: (t) => curve([[0, 300], [0.5, 430], [1.8, 340]], t), amp: (t) => 0.25 * curve([[0, 0], [0.3, 1], [1.4, 0.8], [1.8, 0]], t), formants: [[2400, 900, 1], [3300, 700, 0.5]], floor: 0.05, tilt: 0.8, maxF: 6000, jitter: 0.02, drive: 3 }, r);
    noiseBand(o, 0.2, 1.8, { fc: (t) => 1800 + 600 * t, q: 0.6, amp: (t) => 0.22 * curve([[0, 0], [0.5, 1], [1.8, 0]], t) }, r);
    reverb(o, 0.32, { room: 0.88 });
  } },
  evren_fire1: { len: 1.7, peak: -3, mean: -18, limit: 1, render(o, r) {
    noiseBand(o, 0, 1.3, { type: 'lp', fc: (t) => curve([[0, 400], [0.25, 3800], [1.3, 900]], t), q: 0.9, amp: (t) => curve([[0, 0], [0.12, 1], [0.8, 0.7], [1.3, 0]], t), crackle: 70 }, r);
    noiseBand(o, 0, 1.3, { type: 'lp', fc: () => 140, q: 0.8, amp: (t) => 3 * curve([[0, 0], [0.15, 1], [1.3, 0]], t) }, r);
    reverb(o, 0.22);
  } },
  evren_fire2: { len: 1.5, peak: -3, mean: -18, limit: 1, render(o, r) {
    noiseBand(o, 0, 1.1, { type: 'lp', fc: (t) => curve([[0, 500], [0.2, 3200], [1.1, 800]], t), q: 1.1, amp: (t) => curve([[0, 0], [0.1, 1], [0.7, 0.6], [1.1, 0]], t), crackle: 90 }, r);
    noiseBand(o, 0, 1.1, { type: 'lp', fc: () => 120, q: 0.8, amp: (t) => 3 * curve([[0, 0], [0.12, 1], [1.1, 0]], t) }, r);
    reverb(o, 0.22);
  } },
  // Şahmaran: a hiss kept below ~5 kHz (no sharp top), with an eerie sung glide under it (the serpent queen's voice)
  sahmaran_hiss1: { len: 1.8, peak: -6, mean: -22, render(o, r) {
    noiseBand(o, 0, 1.2, { fc: (t) => 2600 + 500 * t, q: 1.4, amp: (t) => curve([[0, 0], [0.12, 1], [0.8, 0.8], [1.2, 0]], t) * (0.7 + 0.3 * Math.sin(TAU * 16 * t)) }, r);
    voice(o, 0.15, 1.4, { f0: (t) => curve([[0, 520], [0.5, 470], [1.4, 390]], t), amp: (t) => 0.5 * curve([[0, 0], [0.3, 1], [1.0, 0.8], [1.4, 0]], t), formants: [[400, 150, 1], [900, 200, 0.4]], floor: 0.01, tilt: 1.4, maxF: 3000, vib: 0.012, vibF: 6 }, r);
    filt(o, 'lp', 5200, 0.7); reverb(o, 0.3);
  } },
  sahmaran_hiss2: { len: 1.4, peak: -6, mean: -22, render(o, r) {
    noiseBand(o, 0, 1.0, { fc: (t) => 2900 - 400 * t, q: 1.3, amp: (t) => curve([[0, 0], [0.08, 1], [0.5, 0.9], [1.0, 0]], t) * (0.75 + 0.25 * Math.sin(TAU * 21 * t)) }, r);
    filt(o, 'lp', 5200, 0.7); reverb(o, 0.25);
  } },
  // her poison bolt: a short hiss and a rising shimmer
  sahmaran_spit1: { len: 0.9, peak: -5, mean: -21, render(o, r) {
    noiseBand(o, 0, 0.35, { fc: () => 2800, q: 1.2, amp: (t) => curve([[0, 0], [0.03, 1], [0.35, 0]], t) }, r);
    voice(o, 0.05, 0.5, { f0: (t) => 700 * Math.pow(2, t * 2), amp: (t) => 0.25 * curve([[0, 0], [0.05, 1], [0.5, 0]], t), formants: [[1500, 3000, 1]], floor: 0.02, tilt: 1.5, maxF: 5000, vib: 0.03, vibF: 23 }, r);
    filt(o, 'lp', 5200, 0.7); reverb(o, 0.25);
  } },
  sahmaran_spit2: { len: 0.9, peak: -5, mean: -21, render(o, r) {
    noiseBand(o, 0, 0.3, { fc: () => 2400, q: 1.2, amp: (t) => curve([[0, 0], [0.02, 1], [0.3, 0]], t) }, r);
    voice(o, 0.04, 0.45, { f0: (t) => 600 * Math.pow(2, t * 2.4), amp: (t) => 0.25 * curve([[0, 0], [0.05, 1], [0.45, 0]], t), formants: [[1400, 3000, 1]], floor: 0.02, tilt: 1.5, maxF: 5000, vib: 0.03, vibF: 19 }, r);
    filt(o, 'lp', 5200, 0.7); reverb(o, 0.25);
  } },
  sahmaran_death1: { len: 3.0, peak: -3, mean: -19, render(o, r) {
    noiseBand(o, 0, 2.2, { fc: (t) => 2800 - 900 * t / 2.2, q: 1.2, amp: (t) => curve([[0, 0], [0.1, 1], [2.2, 0]], t) }, r);
    voice(o, 0, 2.4, { f0: (t) => 560 * Math.pow(0.5, t / 2.4), amp: (t) => 0.6 * curve([[0, 0], [0.15, 1], [2.4, 0]], t), formants: [[450, 180, 1], [950, 220, 0.4]], floor: 0.01, tilt: 1.4, maxF: 3000, vib: 0.02, vibF: 5 }, r);
    filt(o, 'lp', 5200, 0.7); reverb(o, 0.35, { room: 0.87 });
  } },
  // a titan falls: a roar that sinks, and the ground shaking
  titan_fall1: { len: 4.0, peak: -2, mean: -18, limit: 1, render(o, r) {
    voice(o, 0, 2.0, { f0: (t) => 80 * Math.pow(0.5, t / 1.8), amp: (t) => curve([[0, 0], [0.15, 1], [1.2, 0.8], [2.0, 0]], t), formants: [[400, 220, 1], [850, 300, 0.6]], floor: 0.12, tilt: 0.7, maxF: 4000, jitter: 0.03, sub: 0.7, noise: 0.4, noiseF: 600, drive: 2.5 }, r);
    drum(o, 1.6, Object.assign(KOS(38), { decay: 1.0, noise: 1.2, noiseF: 300, noiseDecay: 0.4 }), 1, r);
    noiseBand(o, 1.6, 1.8, { type: 'lp', fc: () => 220, q: 0.7, amp: (t) => 2.2 * Math.exp(-t / 0.5) }, r);
    reverb(o, 0.35, { room: 0.88 });
  } },
};

// ---------- the music ----------
// Menu: "Bozkır" - 6/8 horse-gait kopuz (melody string + drone string) in A minor pentatonic over throat singing
// (sygyt-like whistle on harmonics 6-12 of A2), a soft tüngür later on. 48 bars, starts and ends on near silence.
function menuTrack() {
  const r = rng(1071), E = 0.205, BAR = 6 * E, BARS = 48, LOOP = BARS * BAR, TAIL = 4;
  const N = Math.ceil((LOOP + TAIL) * SR);
  const kop = new Float32Array(N), thr = new Float32Array(N), drm = new Float32Array(N);
  const hum = () => (r() - 0.5) * 0.012;
  const gallop = (bar, notes, amp = 0.55, drone = 57) => {
    const pos = [0, 2, 3, 5];
    notes.forEach((m, k) => { if (m == null) return; const t = bar * BAR + pos[k] * E + hum(); stroke(kop, t, m, amp * (k === 0 ? 1 : 0.72) * (0.9 + r() * 0.2), r, { drone: k === 0 || k === 2 ? drone : 0, double: k === 0, t60: 1.4 }); });
  };
  const A = [[76, 74, 76, 79], [76, 74, 72, 69], [72, 74, 76, 74], [72, 69, 67, 69], [76, 74, 76, 79], [81, 79, 76, 74], [72, 74, 72, 69], [69, null, 64, null]];
  const A2 = [[69, 67, 69, 72], [74, 72, 69, 67], [64, 67, 69, 72], [74, null, 72, 69], [76, 74, 76, 79], [76, 74, 72, 74], [72, 69, 67, 64], [69, null, 57, null]];
  const B = [[69, 72, 74, 76], [79, 76, 74, 76], [74, 72, 69, 72], [74, null, 76, null], [79, 81, 79, 76], [74, 76, 74, 72], [69, 67, 69, 72], [69, null, null, null]];
  // bars 0-7: the drone string alone, gathering
  for (let b = 1; b < 8; b++) { stroke(kop, b * BAR, 57, 0.28 + b * 0.03, r, { drone: 45, double: true, t60: 1.8 }); stroke(kop, b * BAR + 3 * E, 64, 0.2, r, { drone: 0, t60: 1.4 }); }
  for (let b = 0; b < 8; b++) gallop(8 + b, A[b]);
  for (let b = 0; b < 8; b++) gallop(16 + b, A2[b], 0.5);
  // bars 24-31: the throat singer leads, the kopuz only marks the gait
  for (let b = 24; b < 32; b++) { stroke(kop, b * BAR, 57, 0.32, r, { drone: 45, double: true, t60: 1.6 }); stroke(kop, b * BAR + 3 * E, b % 2 ? 64 : 62, 0.2, r, { drone: 0 }); }
  for (let b = 0; b < 8; b++) gallop(32 + b, B[b], 0.55);
  for (let b = 0; b < 6; b++) gallop(40 + b, b < 4 ? A[b] : A[b + 2], 0.5 - b * 0.05);
  stroke(kop, 46 * BAR, 57, 0.3, r, { drone: 45, t60: 2.4 });
  // throat singing: present from bar 2 to bar 46; its whistle sings the melody in bars 24-31
  const W = [[0, 8], [24 * BAR, 8], [25 * BAR, 9], [26 * BAR, 8], [27 * BAR, 6], [28 * BAR, 8], [29 * BAR, 12], [30 * BAR, 9], [31 * BAR, 8], [33 * BAR, 6], [40 * BAR, 6], [44 * BAR, 8]];
  voice(thr, 1 * BAR, 45 * BAR, {
    f0: () => 110, jitter: 0.0015, vib: 0.002, vibF: 4.5,
    amp: (t) => 0.1 * curve([[0, 0], [4 * BAR, 0.7], [21 * BAR, 0.6], [23 * BAR, 1], [31 * BAR, 1], [33 * BAR, 0.6], [42 * BAR, 0.6], [45 * BAR, 0]], t),
    whistle: (t) => curve(W, t + 1 * BAR), wAmp: 3.5, formants: [[520, 170, 1], [1150, 230, 0.55]], maxF: 5000,
  }, r);
  // tüngür heartbeat
  for (let b = 16; b < 24; b++) { drum(drm, b * BAR, TUNGUR(110), 0.35, r); drum(drm, b * BAR + 3 * E, TUNGUR(114), 0.18, r); }
  for (let b = 32; b < 45; b++) { drum(drm, b * BAR, TUNGUR(110), 0.38, r); drum(drm, b * BAR + 3 * E, TUNGUR(114), 0.2, r); if (b % 4 === 3) jingle(drm, b * BAR + 5 * E, 0.08, r, 5); }
  kopuzBody(kop);
  return mixLoop([[kop, 0.6, 1], [thr, 0.5, 0.9], [drm, 0.35, 0.8]], LOOP, TAIL, 0.3);
}
// Battle: "Kös Cengi" - aksak 9/8 (2+2+2+3): kös and davul, a fast kopuz ostinato with a melody over it, horn calls
// (a synthesized boru on the natural harmonics of A), a growled drone. 40 bars.
function boru(out, t0, notes, r) {
  for (const [dt, m, len, a] of notes) {
    const f = mtof(m);
    voice(out, t0 + dt, len + 0.15, {
      f0: (t) => f * (1 - 0.035 * Math.exp(-t / 0.05)), vib: 0, jitter: 0.002,
      amp: (t) => a * curve([[0, 0], [0.05, 1], [len, 0.85], [len + 0.15, 0]], t),
      formants: [[1100, 900, 1], [2500, 900, 0.4]], floor: 0.15, tilt: 0.75, maxF: 5000, noise: 0.03, noiseF: 1500, drive: 1.6,
    }, r);
  }
}
function battleTrack() {
  const r = rng(2213), E = 0.152, BAR = 9 * E, BARS = 40, LOOP = BARS * BAR, TAIL = 4;
  const N = Math.ceil((LOOP + TAIL) * SR);
  const drm = new Float32Array(N), kop = new Float32Array(N), hrn = new Float32Array(N), thr = new Float32Array(N);
  for (let b = 0; b < BARS; b++) {
    const t = b * BAR, end = b >= BARS - 1;
    const intro = b < 2;
    drum(drm, t, KOS(b % 2 ? 54 : 50), 0.9, r);
    if (!intro) {
      drum(drm, t, DUM(80), 0.45, r);
      drum(drm, t + 2 * E, TEK(), 0.4, r);
      drum(drm, t + 4 * E, DUM(78), 0.55, r);
      drum(drm, t + 6 * E, TEK(), 0.45, r);
      drum(drm, t + 7 * E, TEK(), end ? 0.2 : 0.3, r);
      if (!end) drum(drm, t + 8 * E, b % 4 === 3 ? DUM(76) : TEK(), b % 4 === 3 ? 0.5 : 0.25, r);
      if (b % 2 === 1 && !end) drum(drm, t + 6 * E, KOS(52), 0.55, r);
    } else drum(drm, t + 6 * E, KOS(52), 0.4 + b * 0.2, r);
  }
  // kopuz ostinato (bars 2-38) and melody (bars 14-21, 30-37)
  const riff = [[57, 69, 64, 69, 67, 69, 64, 62, 64], [57, 69, 64, 69, 72, 69, 67, 64, 62]];
  for (let b = 2; b < BARS - 1; b++) riff[(b >> 1) % 2].forEach((m, k) => { if (k === 0 || k === 2 || k === 4 || k === 6) stroke(kop, b * BAR + k * E, m, 0.4, r, { drone: k === 0 ? 45 : 0, double: k === 0, t60: 0.9 }); else stroke(kop, b * BAR + k * E, m, 0.22, r, { drone: 0, t60: 0.7 }); });
  const mel = [[76, 0], [79, 4], [81, 6], [79, 8], [76, 9 + 0], [74, 9 + 4], [72, 9 + 6], [74, 9 + 8], [76, 18], [72, 22], [69, 24], [72, 26], [74, 27], [76, 31], [74, 33], [72, 35]];
  for (const start of [14, 30]) for (let rep = 0; rep < 2; rep++) for (const [m, p] of mel) stroke(kop, (start + rep * 4) * BAR + p * E, m + (rep ? 0 : 0), 0.5, r, { drone: 0, double: true, t60: 1.1 });
  // boru calls at bars 8, 24 (and a short one at 36)
  const call = [[0, 57, 0.5, 0.5], [0.6, 64, 0.25, 0.45], [0.9, 69, 0.9, 0.55], [2 * BAR, 64, 0.25, 0.45], [2 * BAR + 0.3, 69, 0.25, 0.5], [2 * BAR + 0.6, 76, 1.2, 0.55]];
  boru(hrn, 8 * BAR, call, r); boru(hrn, 24 * BAR, call, r); boru(hrn, 36 * BAR, call.slice(0, 3), r);
  // growled drone (kargyraa-like)
  voice(thr, 0, LOOP, { f0: () => 55, jitter: 0.003, sub: 0.4, amp: (t) => 0.06 * curve([[0, 0], [2 * BAR, 0.8], [6 * BAR, 1], [(BARS - 2) * BAR, 1], [LOOP, 0]], t), formants: [[440, 170, 1], [900, 220, 0.5]], maxF: 3000 }, r);
  kopuzBody(kop);
  filt(drm, 'hp', 38); return mixLoop([[drm, 0.34, 0.9], [kop, 0.8, 1], [hrn, 0.55, 0.85], [thr, 0.5, 0.8]], LOOP, TAIL, 0.22);
}
// tracks: [signal, gain, pan (0 left .. 1 right... here: share in the right channel)], a stereo room, the tail folded
// back onto the head so the loop runs on without a seam
function mixLoop(tracks, LOOP, TAIL, rev) {
  const N = tracks[0][0].length, L = new Float32Array(N), R = new Float32Array(N), send = new Float32Array(N);
  for (const [x, g, p] of tracks) { const pl = Math.cos(p * Math.PI / 2 * 0.5 + Math.PI / 8) * g, pr = Math.sin(p * Math.PI / 2 * 0.5 + Math.PI / 8) * g; for (let i = 0; i < N; i++) { L[i] += x[i] * pl; R[i] += x[i] * pr; send[i] += x[i] * g; } }
  const wl = reverbWet(send, { room: 0.87, damp: 0.35 }), wr = reverbWet(send, { room: 0.87, damp: 0.35, spread: 23 });
  for (let i = 0; i < N; i++) { L[i] += wl[i] * rev; R[i] += wr[i] * rev; }
  const n = Math.round(LOOP * SR), oL = L.slice(0, n), oR = R.slice(0, n);
  for (let i = 0; n + i < N && i < n; i++) { oL[i] += L[n + i]; oR[i] += R[n + i]; }
  return [oL, oR];
}
const MUSIC = {
  'bozkir-kopuz': { make: menuTrack, peak: -0.8, mean: -17.4 },
  'kos-cengi': { make: battleTrack, peak: -0.8, mean: -16.9, hp: -21.5 },
};

// ---------- output ----------
function wav(chs) {
  const n = chs[0].length, c = chs.length, b = Buffer.alloc(44 + n * c * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * c * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(c, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * c * 2, 28); b.writeUInt16LE(c * 2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * c * 2, 40);
  let o = 44;
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) { b.writeInt16LE(Math.round(clamp(chs[k][i], -1, 1) * 32767), o); o += 2; }
  return b;
}
function encode(chs, dest, aac) {
  const tmp = path.join(os.tmpdir(), 'otuken-myth-' + process.pid + '.wav');
  fs.writeFileSync(tmp, wav(chs));
  if (WAVDIR) { fs.mkdirSync(WAVDIR, { recursive: true }); fs.copyFileSync(tmp, path.join(WAVDIR, path.basename(dest).replace(/\.\w+$/, '.wav'))); }
  const a = aac ? ['-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart'] : ['-c:a', 'libmp3lame', '-b:a', '96k', '-ac', '1'];
  const p = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', tmp, ...a, dest], { encoding: 'utf8' });
  fs.unlinkSync(tmp);
  if (p.status !== 0) throw new Error('ffmpeg failed for ' + dest + ': ' + p.stderr);
}

let seed = 77;
for (const name of Object.keys(SFX)) {
  seed++;
  if (ONLY && !name.includes(ONLY)) continue;
  const d = SFX[name];
  let o = buf(d.len);
  d.render(o, rng(seed * 7919));
  o = trimTail(o);
  level([o], d.peak, d.mean, d.limit, { hp: d.hp });
  const s = stats([o]);
  encode([o], path.join(ROOT, 'assets', 'sfx', name + '.mp3'), false);
  console.log(name.padEnd(16), (o.length / SR).toFixed(2) + ' s', 'peak', db(s.pk).toFixed(1), 'mean', db(s.rms).toFixed(1), '(target', d.peak + '/' + d.mean + ')');
}
for (const name of Object.keys(MUSIC)) {
  if (ONLY && !name.includes(ONLY)) continue;
  const m = MUSIC[name], t = Date.now();
  const chs = m.make();
  level(chs, m.peak, m.mean, true, { hp: m.hp, loop: true });
  const s = stats(chs);
  encode(chs, path.join(ROOT, 'assets', 'music', name + '.m4a'), true);
  console.log(name.padEnd(16), (chs[0].length / SR).toFixed(1) + ' s', 'peak', db(s.pk).toFixed(1), 'mean', db(s.rms).toFixed(1), ((Date.now() - t) / 1000).toFixed(1) + ' s to render');
}
