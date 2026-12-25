// How people and horses move (owner 2026-12-22: "yürüyüş mekanikleri, savaş mekanikleri"). View only: nothing here is read by the sim.
// Steps follow the ground: the stride phase grows with the distance the drawn figure covers, so feet do not slide, a slow
// giant takes long heavy steps and a fast soldier runs. Every pose is a short list of angles; the figure eases from one to the
// next, so a run ends in a stance and a blow starts from a guard. Knees, elbows and the wrist are bent in the vertex
// shader (uPose in entities.js) from v.bn: knee L, knee R, elbow L, elbow R, twist of the chest, wrist.
import * as THREE from 'three';

const PI = Math.PI, sin = Math.sin, cos = Math.cos, max = Math.max, min = Math.min, abs = Math.abs;
const cl = (x) => x < 0 ? 0 : x > 1 ? 1 : x, lim = (x, a, b) => x < a ? a : x > b ? b : x;
const mix = (a, b, k) => a + (b - a) * k, ease = (x) => { x = cl(x); return x * x * (3 - 2 * x); };
// a pose: thigh L, thigh R, knee L, knee R, upper arm L, R, elbow L, R, lean, twist, look, wrist, extra height, how far the arms turn
// in (L, R), how firmly the second hand holds the weapon (0..1) and where: so far along the shaft before the right fist; a bow: so far behind the left one
const LL = 0, LR = 1, KL = 2, KR = 3, AL = 4, AR = 5, EL = 6, ER = 7, LEAN = 8, TW = 9, LOOK = 10, WR = 11, UP = 12, YL = 13, YR = 14, HO = 15, GR = 16, N = 17;
const T = new Float64Array(N), FREE = -9;
// the right hand holds a shaft that points forward when the arm hangs: wrist angle for world pitch (0: level, PI/2: up), clamped to human wrist limits
const wrist = (pitch) => lim(pitch + T[LEAN] - (T[ER] - T[AR]), -1.35, 1.25);

const aim = (pitch) => lim(pitch + T[LEAN] - (T[ER] - T[AR]), -2.4, 1.2);   // (a gun's stock lies along the forearm; a tool is swung down past it)

export const bends = () => new Float64Array(8);

// The second hand (owner 2026-12-25: "ellerinde tuttuğu materyaller hala buglu"): the first hand's arm is followed out to the weapon, and
// the other arm is bent so that its fist lies there. Everything in the chest's frame, the same joints as uPose() in entities.js.
const Q3 = new Float64Array(3), RA = new Float64Array(3), O = new Float64Array(6);   // (O: upper arm, elbow, turn; left, then right)
function follow(s, h, elb, x, y, z, up, el, yaw) {   // where a point that goes with the forearm (seen from the shoulder) comes to lie
  let c = cos(el), n = sin(el), a = y - elb, b = z; y = elb + c * a + n * b; z = c * b - n * a;
  c = cos(up); n = sin(up); a = y; b = z; y = c * a - n * b; z = n * a + c * b;
  c = cos(yaw); n = sin(yaw); Q3[0] = s.x + c * x + n * z; Q3[1] = s.y + y; Q3[2] = s.z + c * z - n * x;
}
function reach(s, h, elb) {   // RA: upper arm, elbow, turn that bring the fist h of the arm at s to Q3 (or as near as it goes)
  const gx = Q3[0] - s.x, gy = Q3[1] - s.y, gz = Q3[2] - s.z, r = max(1e-4, Math.hypot(gx, gz)), k = Math.asin(lim(h[0] / r, -.9, .9)), z = r * cos(k);
  const a = -elb, ly = h[1] - elb, b = Math.hypot(ly, h[2]), d0 = Math.atan2(h[2], -ly), D = lim(Math.hypot(gy, z), abs(a - b) + .03, (a + b) * .995);
  const t = Math.acos(lim((D * D - a * a - b * b) / (2 * a * b), -1, 1));
  RA[0] = -(Math.atan2(z, -gy) - Math.atan2(b * sin(t), a + b * cos(t))); RA[1] = max(0, t - d0); RA[2] = lim(Math.atan2(gx, gz) - k, -1.4, 1.4);
}
function secondHand(P, p) {
  const k = p[HO], H = P.handAt, L = P.handL || H, elb = -.512 * min(.67, -H[1]);
  if (P.grip === 'bow') {
    follow(P.armL.position, L, elb, L[0] - .023, L[1] + p[GR], L[2] - .022, p[AL], p[EL], -p[YL]); reach(P.armR.position, H, elb);
    O[3] = mix(O[3], RA[0], k); O[4] = mix(O[4], RA[1], k); O[5] = mix(O[5], RA[2], k);
  } else {
    follow(P.armR.position, H, elb, H[0], H[1] + p[GR] * sin(p[WR]), H[2] + p[GR] * cos(p[WR]), p[AR], p[ER], p[YR]); reach(P.armL.position, L, elb);
    O[0] = mix(O[0], RA[0], k); O[1] = mix(O[1], RA[1], k); O[2] = mix(O[2], -RA[2], k);
  }
}

// pace: how fast the drawn figure goes and how far through its stride it is (derived from actual world leg length so feet do not slide)
function pace(v, ox, oz, dt, legH, a, b, lo, hi, exact) {
  const d = dt > 0 ? Math.hypot(v.x - ox, v.z - oz) : 0, sp = min(12, dt > 0 ? d / dt : 0);
  v.spd = (v.spd || 0) + (sp - (v.spd || 0)) * min(1, dt * 10);
  if (exact) {
    const r = v.spd / (legH * 2.2), k = cl((r - 1.1) / 2.2), A = mix(.40, .62, k), off = mix(-.06, -.15, k);
    const mw = max(.38, v.mw || 0), st = max(.32, 4 * legH * sin(A * mw) * cos(off * mw) * mix(1.0, 1.08, k));
    v.gait = ((v.gait === undefined ? (v.phase || 0) * 3 : v.gait) + min(d, 1.2) / st * PI * 2) % (PI * 200);
    return r;
  }
  const r = v.spd / legH, st = legH * min(hi, max(lo, a + b * r));
  v.gait = ((v.gait === undefined ? (v.phase || 0) * 3 : v.gait) + min(d, 1.2) / st * PI * 2) % (PI * 200);
  return r;
}

function loco(ph, r, mw, t, heavy) {
  // smooth blend from relaxed stance (mw = 0) to grounded jog/run (mw = 1); feet sweep at ground speed, knee bends cleanly on swing
  const k = cl((r - 1.1) / 2.2), s = sin(ph), A = mix(.40, .62, k) * mw, off = mix(-.06, -.15, k) * mw;
  const Kn = mix(.78, 1.28, k) * mw, k0 = mix(.06, .16, k) * mw, b = sin(t * 1.7) * (1 - mw);
  T[LL] = mix(-.04, off + A * s, mw); T[LR] = mix(.05, off - A * s, mw);
  T[KL] = mix(.07, k0 + Kn * Math.pow(max(0, -cos(ph + .16)), 1.35), mw);
  T[KR] = mix(.05, k0 + Kn * Math.pow(max(0, cos(ph + .16)), 1.35), mw);
  const B = mix(.34, .56, k) * (heavy ? 1.12 : 1) * mw;
  T[AL] = mix(.02 + b * .03, .06 - B * s, mw); T[AR] = mix(.02 - b * .03, .06 + B * s, mw);
  T[EL] = mix(.22, mix(.38, 1.12, k) - .20 * s, mw); T[ER] = mix(.22, mix(.38, 1.12, k) + .20 * s, mw);
  T[LEAN] = mix(b * .012, mix(.05, .20, k) + (heavy ? .08 : 0), mw);
  T[TW] = -mix(.10, .18, k) * s * (heavy ? 1.35 : 1) * mw;
  T[LOOK] = mix(sin(t * .55) * .42, -T[TW] * .8, mw);
  T[UP] = mix(.010, .042, k) * s * s * mw;
}
const stance = (deep) => { T[LL] = -.30 - deep * .18; T[LR] = .28 + deep * .14; T[KL] = .28 + deep * .34; T[KR] = .26 + deep * .30; };

// what the hands do while standing or running (mw: 0 standing .. 1 running)
function carry(P, w, mw, s, t) {
  const b = sin(t * 1.3) * (1 - mw);
  if (w === 'long') {
    T[AR] = mix(-.08, .08 + s * .15, mw); T[ER] = mix(1.10, 1.16 - s * .08, mw); T[WR] = wrist(mix(1.38, .96 + s * .05, mw));
  } else if (w === 'pike') {
    T[AR] = mix(-.10, .06 + s * .12, mw); T[ER] = mix(1.10, 1.15 - s * .06, mw); T[WR] = wrist(mix(1.44, 1.06 + s * .04, mw));
  } else if (w === 'staff') {
    T[AR] = mix(-.12, .04 + s * .16, mw); T[ER] = mix(1.05, 1.08 - s * .08, mw); T[WR] = wrist(mix(1.48, 1.16 + s * .05, mw));
  } else if (w === 'heavy') {
    T[AR] = mix(.06, .10 + s * .14, mw); T[ER] = mix(1.15, 1.20 - s * .08, mw); T[WR] = wrist(mix(1.20, 1.00 + s * .06, mw));
    if (!P.shieldU) {   // both hands on the shaft, the blade over the left shoulder
      T[AR] = mix(.10, .06 + s * .06, mw); T[ER] = mix(1.42, 1.40, mw); T[YR] = .62; T[TW] -= .30; T[WR] = wrist(mix(.95, .85, mw)); T[HO] = 1; T[GR] = .17; T[AL] = -.6; T[EL] = 1;
    }
  } else if (w === 'bow') {
    T[AL] = mix(-.12 + b * .03, -.18 - s * .14, mw); T[EL] = mix(.48, .78 - s * .08, mw);
    T[AR] = mix(.04 - b * .03, T[AR] * .75, mw); T[ER] = mix(.24, mix(.45, .85, mw) + .12 * s * mw, mw); T[WR] = 0;
  } else if (w === 'gun') {
    T[AR] = mix(.12, .10 + s * .06, mw); T[ER] = 1.38; T[YR] = .75; T[TW] -= .32; T[WR] = aim(mix(.28, .42, mw)); T[AL] = -.5; T[EL] = 1; T[HO] = 1; T[GR] = .17;
  } else if (w === 'blade') {
    T[AR] = mix(.10, .12 + s * .18, mw); T[ER] = mix(1.15 + b * .03, 1.20 - s * .10, mw); T[WR] = wrist(mix(1.06, .90 + s * .06, mw));
  } else if (w === 'club') {
    T[AR] = mix(.05, T[AR] * .6, mw); T[ER] = mix(.35, .55, mw); T[WR] = wrist(mix(-.55, .15, mw));
  } else if (w === 'bowl') {
    T[AR] = -.35; T[ER] = 1.0; T[AL] = -.45; T[EL] = 1.15; T[WR] = wrist(0);
  } else T[WR] = 0;
  // shield strapped on forearm at chest height: upright while standing and running, never rises before the face
  if (P.shieldU) { T[AL] = mix(.14, .18 + s * .12, mw); T[EL] = mix(.92, .98 - s * .06, mw); }
}

// one blow: q seconds since it landed, left seconds until the next one.
// Three readable phases: wind-up from shoulder (raise), fast downward chop / lunge (impact), smooth recovery back to guard.
function strike(P, w, q, left, n, riding) {
  const sh = P.shieldU, wide = n % 3 === 2;
  let raise = left < .48 ? ease(1 - left / .48) : 0, impact = 0;
  if (q >= 0 && q < .56) {
    if (q < .14) { const ch = ease(q / .14); raise = max(raise, 1 - ch); impact = ch; }
    else if (q < .22) impact = 1;
    else impact = 1 - ease((q - .22) / .34);
  }
  if (!riding) stance(max(impact, raise) * .75);
  T[LOOK] = 0; T[UP] = 0;
  if (w === 'bow') {
    // left shoulder forward, bow + arrow point dead straight at the target; right hand draws string back and snaps after release
    const rel = q >= 0 && q < .22, pull = rel ? 0 : left > 8 ? 1 : ease(1 - left / .75);   // (left 9: not shot yet, he draws at once)
    const br = P.armL.position.x, tn = lim((.19 - br) * 8, -.35, .34);   // (broad shoulders: he stands less sideways, or his hand would not come to the string)
    T[TW] = -tn; T[YL] = -tn; T[LEAN] = -.02; T[LOOK] = tn; T[HO] = cl(pull * 2.5); T[GR] = .29;   // the two turns cancel: the arrow points dead ahead
    T[AL] = -1.50; T[EL] = .06;
    T[AR] = rel ? -.55 : -.10;   // let go: the hand springs back; then it goes to the quiver at his hip
    T[ER] = rel ? 1.95 : 1.05;
    T[WR] = 0;
  } else if (w === 'gun') {
    const rec = q >= 0 && q < .32 ? 1 - ease(q / .32) : 0;
    T[LEAN] = .05 - .14 * rec; T[TW] = -.60; T[YR] = .60; T[LOOK] = .50; T[AR] = -.50 + rec * .16; T[ER] = 1.90 + rec * .08; T[WR] = aim(.02 + rec * .16); T[AL] = -1.0; T[EL] = .8; T[HO] = 1; T[GR] = .18;
  } else if (w === 'long' || w === 'pike') {
    T[AR] = mix(mix(-.08, .52, raise), -1.12, impact);
    T[ER] = mix(mix(1.12, 1.25, raise), .18, impact);
    T[LEAN] = mix(mix(.08, .02, raise), .26, impact);
    T[TW] = mix(mix(-.04, -.26, raise), .08, impact);
    T[AL] = sh ? mix(.06, -.02, impact) : mix(-.35, -.65, impact);
    T[EL] = sh ? 1.00 : mix(.95, .45, impact);
    T[YR] = -T[TW]; T[WR] = wrist(riding ? mix(.35, -.16, impact) : mix(.25, .08, impact));   // (straight ahead whatever the chest does)
  } else if (w === 'staff') {
    T[AR] = mix(mix(-.45, -1.55, raise), -1.18, impact);
    T[ER] = mix(mix(1.0, .85, raise), .32, impact);
    T[AL] = -.95 * max(impact, raise); T[EL] = .55; T[LEAN] = .16 * impact; T[TW] = 0;
    T[WR] = wrist(mix(1.42, .52, impact));
  } else {
    // sword, axe, mace, club: raise cleanly over shoulder, drive down in front of chest, recover; never clips legs or torso
    const twoH = w === 'heavy' && !sh, h = w === 'heavy' || w === 'club' ? 1.12 : 1;
    T[AR] = mix(mix(-.25, wide ? -1.25 : -1.98, raise), wide ? -.78 : -.75, impact);
    T[ER] = mix(mix(1.15, wide ? .82 : .85, raise), .24, impact);
    T[LEAN] = mix(mix(.06, -.08 * h, raise), .24 * h, impact);
    T[TW] = mix(mix(-.04, wide ? -.46 : -.32, raise), wide ? .44 : .34, impact);
    T[WR] = wrist(mix(mix(.92, wide ? .65 : 2.05, raise), wide ? .12 : .08, impact));
    if (twoH) {
      T[AR] = mix(mix(.0, wide ? -.95 : -1.30, raise), -.45, impact); T[ER] = mix(mix(1.35, 1.45, raise), .78, impact); T[YR] = mix(.60, .66, impact); T[TW] = mix(mix(-.25, wide ? -.75 : -.55, raise), wide ? .10 : -.15, impact);
      T[WR] = wrist(mix(mix(.95, wide ? 1.1 : 1.9, raise), .05, impact)); T[AL] = -.9; T[EL] = .8; T[HO] = 1; T[GR] = .16;
    }
    else { T[AL] = sh ? mix(.06, -.02, impact) : mix(-.25, .28, impact); T[EL] = sh ? 1.00 : .92; }
  }
}

// the ritual at the titan gate (src/sim/rites.js): the kam drums and stamps, turns to the sky; the priests of the others lift
// what they hold, bow and rise again. c: how far through one round of it, up: hands to the sky, bow: down to the pit
function rite(P, t) {
  const w = P.rite || 'staff', L = w === 'drum' ? 10 : 7.5, c = (t % L) / L, up = ease((c - .60) / .10) * (1 - ease((c - .90) / .10)), bow = ease((c - .16) / .10) * (1 - ease((c - .40) / .10)); T[LOOK] = 0;
  if (w === 'drum') {
    const b = (t * 2.1) % 1, hit = b < .16 ? 1 - b / .16 : ease((b - .16) / .84) * -.9, s = sin(t * 2.1 * PI), k = 1 - up;   // two beats, a stamp of each foot
    T[AL] = mix(-1.15 + .1 * s, -2.1, up); T[EL] = mix(1.0, .2, up); T[AR] = mix(-1.0 - .28 * hit, -2.05 + .12 * sin(t * 7), up); T[ER] = mix(1.05 - .5 * hit, .28, up);
    T[LL] = -.62 * max(0, s) * k; T[KL] = 1.15 * max(0, s) * k; T[LR] = -.62 * max(0, -s) * k; T[KR] = 1.15 * max(0, -s) * k; T[UP] = .03 * abs(s) * k; T[LEAN] = mix(.10 + .30 * bow + .05 * s, -.16, up); T[TW] = .38 * sin(t * 1.05) * k; T[WR] = 0; return;
  }
  stance(.15 * bow); T[LEAN] = .06 + .42 * bow - .18 * up; T[TW] = .10 * sin(t * .8);
  if (w === 'censer') { const s = sin(t * 2.6); T[AR] = mix(-1.05 + .42 * s, -2.0 + .2 * s, up); T[ER] = .25; T[AL] = mix(-.9, -2.05, up); T[EL] = mix(1.25, .3, up); T[WR] = -.5 * s; }
  else if (w === 'whisk') { const s = sin(t * 1.5); T[AR] = mix(-1.25 + .3 * s, -2.05, up); T[ER] = .55 - .3 * s; T[TW] = .45 * s * (1 - up); T[AL] = -1.15; T[EL] = 1.35; T[WR] = wrist(mix(.7 + .7 * s, 1.5, up)); }
  else if (w === 'firebowl') { T[AR] = T[AL] = mix(mix(-.55, -1.1, bow), -2.05, up); T[ER] = T[EL] = mix(1.0, .35, max(up, bow)); T[AL] -= .08; T[WR] = wrist(0); }
  else { T[AR] = mix(-.75 + .1 * sin(t * 1.3), -1.85, up); T[ER] = mix(1.1, .55, up); T[AL] = mix(-.7 - .3 * sin(t * .9), -2.05, up); T[EL] = mix(.8, .25, up); T[WR] = wrist(1.45); }
}

function work(a, t) {   // a villager at his job; one stroke a second, slow up and fast down
  const c = (t * (a === 'build' ? 1.7 : 1)) % 1, up = ease(c / .58), hit = c > .58 ? c < .7 ? ease((c - .58) / .12) : 1 - ease((c - .7) / .3) * .75 : 0, k = cl(up - hit);
  stance(.45); T[LOOK] = 0; T[UP] = 0;
  if (a === 'forage') { const s = sin(t * 3.2); T[LL] = -1.0; T[LR] = -.48; T[KL] = 1.55; T[KR] = 1.65; T[LEAN] = .58; T[AL] = -.72 - s * .28; T[AR] = -.72 + s * .28; T[EL] = .48 + s * .25; T[ER] = .48 - s * .25; T[TW] = s * .12; T[WR] = 0; return ''; }
  if (a === 'farm') { T[LEAN] = .32 + hit * .10; T[AR] = mix(-.42, -.95, k); T[AL] = T[AR] + .2; T[ER] = mix(.72, 1.25, k); T[EL] = T[ER] + .15; T[TW] = -.40; T[YR] = .66; T[HO] = 1; T[GR] = .12; T[WR] = aim(mix(-.98, .45, k)); return 'hoe'; }
  const m = a === 'mine', b = a === 'build';
  T[AR] = mix(b ? -.85 : -.38, b ? -1.45 : m ? -1.42 : -1.30, k); T[ER] = mix(b ? .25 : .76, b ? 1.15 : 1.42, k); T[LEAN] = mix(m ? .38 : b ? .28 : .2, m ? .02 : b ? .22 : -.02, k); T[TW] = mix(-.28, b ? .1 : .42, k);
  T[WR] = aim(mix(m ? -.90 : b ? -.55 : -.1, b ? 1.05 : m ? 1.75 : 1.35, k)); if (b) { T[AL] = -.78; T[EL] = .7; } else { T[AL] = T[AR] + .15; T[EL] = T[ER] + .2; T[YR] = .68; T[HO] = 1; T[GR] = .12; }   // both hands on the haft
  return m ? 'pick' : b ? 'hammer' : 'axe';
}

const kindOf = (P) => P.grip || (P.bow ? 'bow' : P.gun ? 'gun' : P.staff ? 'staff' : P.spear ? 'long' : 'blade');

// returns the tool a villager has in hand
export function animPeople(v, e, t, gt, dt, ox, oz, riding, rof) {
  const P = v.P, a = e.anim, w = kindOf(P); let tool = '', quick = 16;
  if (v.pose === undefined || v.poseP !== P) { v.pose = new Float64Array(N); v.poseP = P; v.bn = bends(); v.ty0 = P.torso.position.y; v.az0 = P.armR.position.z; v.mw = 0; v.fresh = true; }
  T.fill(0); T[YL] = T[YR] = FREE; T[GR] = .15;
  const working = a === 'chop' || a === 'mine' || a === 'build' || a === 'farm' || a === 'forage';
  if (riding) {
    const r = (v.spd || 0) / 1.4, k = cl(r / 2.2), s = sin(v.gait || 0);
    const mwT = a === 'walk' || (v.spd || 0) > .35 ? cl(max(a === 'walk' ? .35 : 0, r / 1.6)) : 0;
    v.mw = (v.mw || 0) + (mwT - (v.mw || 0)) * (1 - Math.exp(-dt * 10));
    T[LEAN] = .04 + k * .18 + s * .04 * k; T[AL] = -.55 - s * .08 * k; T[EL] = .95; T[UP] = k * .018 * cos((v.gait || 0) + .6);
    carry(P, w, v.mw, 0, t);
    if (w === 'long') { T[AR] = mix(-.10, .08, v.mw); T[ER] = mix(1.15, 1.20, v.mw); T[WR] = wrist(mix(1.32, .68, v.mw)); }
    if (w === 'bow') { T[AL] = -.32; T[EL] = .82; T[AR] = -.12; T[ER] = .72; T[WR] = 0; }
    if (P.shieldU) { T[AL] = .06; T[EL] = 1.00; }
  } else {
    const legH = max(.25, P.legL.position.y * v.inner.scale.y);
    const r = pace(v, ox, oz, dt, legH, 0, 0, 0, 0, true);
    const mwT = a !== 'attack' && !working && e.state !== 'ritual' && (a === 'walk' || v.spd > .12)
      ? cl(max(a === 'walk' ? .28 : 0, v.spd / (legH * 2.4))) : 0;
    v.mw = (v.mw || 0) + (mwT - (v.mw || 0)) * (1 - Math.exp(-dt * 11));
    if (working) { tool = work(a, t); quick = 22; }
    else if (e.state === 'ritual') { rite(P, t); quick = 14; }
    else {
      loco(v.gait, r, v.mw, t, P.big > 2);
      carry(P, w, v.mw, sin(v.gait) * v.mw, t);
    }
  }
  if (a === 'attack') {
    const q = gt - (e.attackT == null ? -9 : e.attackT);
    if (e.attackT !== v.blow) { v.blow = e.attackT; v.blows = (v.blows || 0) + 1; }
    strike(P, w, q, q < rof ? rof - q : 9, v.blows || 0, riding); quick = q >= 0 && q < .16 ? 42 : 20;
    if (riding && w !== 'bow' && !(w === 'heavy' && !P.shieldU)) { T[AL] = P.shieldU ? .04 : -.55; T[EL] = P.shieldU ? 1.00 : .95; T[TW] = T[TW] * .7 - .22; }
    if (P.big > 2) { T[LEAN] *= 1.3; T[UP] = -.02; }
  }
  // struck: the chest gives way for a moment
  if (e.hp < v.hp0 - .01) v.hurtT = gt; v.hp0 = e.hp;
  if (v.hurtT !== undefined && !(P.big > 2)) { const q = gt - v.hurtT; if (q >= 0 && q < .3) { const k = 1 - q / .3; T[LEAN] -= .18 * k; T[TW] += (v.phase % 1 > .5 ? .22 : -.22) * k; } }
  const k = v.fresh ? 1 : 1 - Math.exp(-dt * quick / max(1, Math.sqrt(P.big || 1)));
  const kLeg = v.fresh ? 1 : 1 - Math.exp(-dt * mix(12, 36, v.mw || 0));
  put(v, k, kLeg, riding, false); v.fresh = false;
  return tool;
}

function put(v, k, kLeg, riding, dead) {
  if (T[YL] === FREE) T[YL] = .28 * max(0, -sin(T[AL])); if (T[YR] === FREE) T[YR] = .28 * max(0, -sin(T[AR]));   // (an arm raised forward turns in a little, unless the pose says how far)
  const P = v.P, p = v.pose, b = v.bn;
  for (let i = 0; i < N; i++) p[i] += (T[i] - p[i]) * (i < 4 ? kLeg : k);
  const gp = !!v.gp;
  if (!riding) {
    if (gp) { P.legL.rotation._x = p[LL]; P.legR.rotation._x = p[LR]; }
    else { P.legL.rotation.x = p[LL]; P.legR.rotation.x = p[LR]; }
    const hip = P.legL.position.y;
    const eL = .52 * cos(p[LL]) + .48 * cos(p[LL] + p[KL]), eR = .52 * cos(p[LR]) + .48 * cos(p[LR] + p[KR]);
    const y = ((eL > eR ? eL : eR) - 1) * hip * (dead ? .8 : 1) + p[UP];
    v.inner.position.y = y * v.inner.scale.y; P.torso.position.y = v.ty0;
  } else P.torso.position.y = v.ty0 + p[UP];
  const box = !P.gu;   // (the plain box figure, until its model is there, has no elbows or knees: the whole limb goes along)
  O[0] = p[AL]; O[1] = p[EL]; O[2] = p[YL]; O[3] = p[AR]; O[4] = p[ER]; O[5] = p[YR]; if (p[HO] > .01 && P.handAt && !box) secondHand(P, p);
  const aL = box ? O[0] - O[1] * .75 : O[0], aR = box ? O[3] - O[4] * .75 : O[3], hY = p[LOOK] - p[TW] * .75;
  if (gp) {
    P.armL.rotation._x = aL; P.armR.rotation._x = aR; P.torso.rotation._x = p[LEAN]; P.head.rotation._y = hY;
  } else {
    P.armL.rotation.x = aL; P.armR.rotation.x = aR; P.torso.rotation.x = p[LEAN]; P.head.rotation.y = hY;
  }
  b[0] = p[KL]; b[1] = p[KR]; b[2] = O[1]; b[3] = O[4]; b[4] = p[TW]; b[5] = p[WR]; b[6] = O[2]; b[7] = O[5];
}

// ---- the last fall (owner 2026-12-24: "karakterlerin ölümleri hoş durmuyor, hele bozkurt ölümü çok zayıf"): the blow throws the body
// back, the legs give way, the weight comes down faster and faster, strikes the ground, gives once and lies still. d: seconds since
// death; v.push: which way the blow threw it, seen from the body itself (0 from the front, PI from behind); v.hit: when it struck the ground
const drop = (x) => { x = cl(x); return x * x * (1.9 - .9 * x); }, bump = (d, a, b) => d > a && d < b ? sin((d - a) / (b - a) * PI) : 0;
export function fallPeople(v, d, dt, riding) {
  const P = v.P, inner = v.inner; if (!v.pose || v.poseP !== P) return false;
  if (P.arrow) P.arrow.visible = false;
  const h = (v.phase || 0) * 7, big = P.big || 1, slow = (1 + (h % 1 - .5) * .3) * Math.sqrt(big); d /= slow;
  // 0 thrown on his back, 1 to his knees and then on his face, 2 on his side
  const a = v.push || 0, way = riding ? 1 : cos(a) < -.35 ? 1 : abs(sin(a)) > .75 ? 2 : [0, 1, 2, 0, 1][(h | 0) % 5], sd = sin(a) || (h % 2 < 1 ? 1 : -1), side = sd > 0 ? 1 : -1;
  const knee = way === 1, t0 = knee ? .62 : .26, t1 = t0 + (knee ? .4 : .46), j = bump(d, 0, .3), p = ease((d - .04) / (knee ? .34 : .26)), f = drop((d - t0) / (t1 - t0)), hit = riding ? 0 : v.hit = t1 * slow, b = bump(d, t1, t1 + .22), lie = ease((d - t1) / .5);
  T.fill(0); T[YL] = T[YR] = FREE;
  // struck: the head and the arms fly back; then the knees fold
  T[LEAN] = -.42 * j + (knee ? .42 * ease((d - .3) / .3) * (1 - f) : way === 2 ? .15 * p : -.2 * p * (1 - f)) + (way === 1 ? -.05 : .04) * lie; T[TW] = side * (.35 * j + (way === 2 ? .3 * lie : .12 * lie)); T[LOOK] = side * (.3 * j + .55 * lie);
  if (knee) { T[LL] = -.25 * p * (1 - f) + .1 * lie; T[LR] = -.1 * p * (1 - f) - .12 * lie; T[KL] = 1.75 * p * (1 - f) + .25 * lie; T[KR] = 1.6 * p * (1 - f) + .55 * lie; }
  else { T[LL] = -.7 * p * (1 - f * .7) - .3 * b; T[LR] = -.3 * p * (1 - f * .4) - .2 * b; T[KL] = 1.2 * p * (1 - f * .4); T[KR] = .95 * p * (1 - f * .8); }
  T[AL] = -1.15 * j - .5 * p * (1 - f) + (knee ? -1.9 : -.5) * lie; T[AR] = -.8 * j - .3 * p * (1 - f) + (knee ? -1.2 : -1.5) * lie; T[EL] = .55 + .5 * p * (1 - f); T[ER] = .4 + .3 * lie; T[WR] = .5 * lie;
  const fk = 1 - Math.exp(-dt * (j > 0 ? 26 : 15));
  put(v, fk, fk, riding, true);
  if (!riding) {
    const y = inner.position.y * (1 - f) + (.1 * f + .05 * b) * big, r = PI / 2 * f - .1 * b;
    if (way === 2) { inner.rotation.z = -side * r; inner.rotation.x = -.1 * j; } else { inner.rotation.x = (knee ? 1 : -1) * r; inner.rotation.z = side * .06 * p; }
    inner.position.y = y;
    v.slide = (knee ? .12 : .42) * (1 - Math.exp(-d * 5)) * big;
  }
  return true;
}

// a beast of four legs. wolf: he takes the blow with his head up, staggers on, his forelegs give way, he goes down heavily on his side,
// kicks, lifts his head once more and lets it sink. horse and deer: pitched forward over the forelegs in mid stride
export function fallBeast(v, d, dt, wolf, H) {
  const P = v.P, inner = v.inner, hl = P.hl, b = P.hbody, s = b.scale.x; if (!v.lb) v.lb = [0, 0, 0, 0];
  if (!v.die0) v.die0 = { l: hl.map((o) => o.rotation.x), h: P.hhead.rotation.x, y: b.position.y, x: b.rotation.x, b: v.lb.slice() };
  const h = (v.phase || 0) * 5, sd = sin(v.push || 0), side = abs(sd) > .3 ? (sd > 0 ? -1 : 1) : (h | 0) % 2 ? 1 : -1, o = v.die0, k = ease(d / .14);
  const t0 = wolf ? .95 : .36, t1 = t0 + (wolf ? .42 : .5), j = bump(d, 0, wolf ? .38 : .24), p = ease((d - (wolf ? .3 : .05)) / (wolf ? .5 : .32)), f = drop((d - t0) / (t1 - t0)), after = max(0, d - t1), c = d > t1 ? Math.exp(-after * 1.7) : 0, bo = bump(d, t1, t1 + .26), lie = ease(after / .9);
  v.hit = t1;
  const sway = wolf ? sin(d * 8.5 + 1) * .13 * ease(d / .3) * (1 - f) : 0, kick = sin(after * 10.5) * c * (wolf ? .42 : .34);
  // forelegs fold under him, hind legs still push; on the ground all four go slack, each its own way
  const REST = [-.35, .12, .3, -.1], BEND = [.75, .35, .5, .8];
  for (let i = 0; i < 4; i++) {
    const fr = i < 2, st = wolf ? sin(d * 8.5 + i * 2.1) * .3 * (1 - p) * k : 0, up = fr ? -.55 * p - .35 * j : .38 * p + .12 * j;
    hl[i].rotation.x = mix(mix(o.l[i], up + st, k), REST[i] + kick * (i % 2 ? 1 : -.8), f); v.lb[i] = mix(mix(o.b[i], (fr ? 1.75 : .55) * p + .1, k), BEND[i] + max(0, kick) * .8, f);
  }
  b.position.y = mix(o.y, 0, k) + .03 * j * s; b.rotation.x = mix(o.x, 0, k);
  const last = wolf ? bump(d, t1 + .45, t1 + 1.25) : 0;      // (he looks up once more)
  P.hhead.rotation.x = mix(o.h, 0, k) - (wolf ? .95 : .6) * j + (wolf ? .55 : .3) * p * (1 - f) - .55 * last + .22 * lie - .3 * bo; P.hhead.rotation.y = -side * (.35 * last + .1 * j) + sway * 1.2;
  inner.rotation.x = (-.16 * j + (wolf ? .3 : .42) * p) * (1 - f); inner.rotation.z = side * (PI / 2 * f - .09 * bo) + sway;
  inner.position.y = -(wolf ? .16 : .13) * H * p * (1 - f) + (.13 * f + .06 * bo) * (H || 1);
  v.slide = (wolf ? .5 : .55) * (1 - Math.exp(-d * 2.6)) * (H || 1) * (wolf ? 1 : -1);      // (thrown back by the blow; a running horse slides on ahead)
}

// horses, wolves, deer: a walk with one foot after another that opens into a gallop; the body rocks, the head nods, legs fold.
// H: height of the back. legs: 0, 1 front, 2, 3 back
export function animFourLegs(v, t, dt, ox, oz, H, graze) {
  const P = v.P, hl = P.hl; if (!v.lb) v.lb = [0, 0, 0, 0];
  const r = pace(v, ox, oz, dt, H, 1.0, .46, 1.05, 3.0, false), on = cl(v.spd * 2.2), g = ease((r - 1.6) / 1.3), ph = v.gait, k = 1 - Math.exp(-dt * 18);
  const WALK = [0, PI, PI * 1.5, PI * .5], RUN = [.0, .75, PI + .15, PI - .55], A = mix(.42, .78, g);
  for (let i = 0; i < 4; i++) {
    const q = ph + mix(WALK[i], RUN[i], g), th = (i < 2 ? -.05 : .06) + A * sin(q), kn = (i < 2 ? 1.35 : 1.0) * mix(.7, 1, g) * Math.pow(max(0, -cos(q + .5)), 1.3);
    hl[i].rotation.x += (th * on - hl[i].rotation.x) * max(k, on * .6); v.lb[i] += (kn * on - v.lb[i]) * max(k, on * .6);
  }
  const b = P.hbody, s = P.hbody.scale.x;
  b.position.y = (on * (mix(.012, .055, g) * sin(ph + 1.9) * (g > .5 ? 1 : 1) + mix(0, .03, g)) - (1 - on) * .003 * sin(t * 1.4)) * s;
  b.rotation.x = on * g * .085 * sin(ph + .4);
  P.hhead.rotation.x += (on * mix(.06, .16, g) * sin(ph + 1.1) + on * g * .12 + (1 - on) * (sin(t * .7) * .1 + (graze && sin(t * .23) > .3 ? .8 : 0)) - P.hhead.rotation.x) * min(1, k * .6 + on * .3);
  return r;
}

// a rider's leg: bent at the knee once and for all, the shin hanging down beside the horse
const SEAT = new Map();
export function seatLeg(geo, hip, side) {
  const key = geo.uuid + side; let g = SEAT.get(key); if (g) return g;
  g = geo.clone(); const p = g.attributes.position, n = g.attributes.normal, ky = -hip * .5, m = new THREE.Matrix4(), v = new THREE.Vector3(), E = new THREE.Euler();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), w = 1 - ease((y - ky + .05) / .1); if (w <= 0) continue;
    m.makeRotationFromEuler(E.set(1.28 * w, 0, -side * .62 * w, 'ZXY')); v.set(p.getX(i), y - ky, p.getZ(i)).applyMatrix4(m); p.setXYZ(i, v.x, v.y + ky, v.z);
    v.set(n.getX(i), n.getY(i), n.getZ(i)).applyMatrix4(m); n.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeBoundingBox(); SEAT.set(key, g); return g;
}
