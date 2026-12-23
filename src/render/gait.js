// How people and horses move (owner 2026-12-22: "yürüyüş mekanikleri, savaş mekanikleri"). View only: nothing here is read by the sim.
// Steps follow the ground: the stride phase grows with the distance the drawn figure covers, so feet do not slide, a slow
// giant takes long heavy steps and a fast soldier runs. Every pose is a short list of angles; the figure eases from one to the
// next, so a run ends in a stance and a blow starts from a guard. Knees, elbows and the wrist are bent in the vertex
// shader (uPose in entities.js) from v.bn: knee L, knee R, elbow L, elbow R, twist of the chest, wrist.
import * as THREE from 'three';

const PI = Math.PI, sin = Math.sin, cos = Math.cos, max = Math.max, min = Math.min;
const cl = (x) => x < 0 ? 0 : x > 1 ? 1 : x, mix = (a, b, k) => a + (b - a) * k, ease = (x) => { x = cl(x); return x * x * (3 - 2 * x); };
// a pose: thigh L, thigh R, knee L, knee R, upper arm L, R, elbow L, R, lean, twist, look, wrist, extra height
const LL = 0, LR = 1, KL = 2, KR = 3, AL = 4, AR = 5, EL = 6, ER = 7, LEAN = 8, TW = 9, LOOK = 10, WR = 11, UP = 12, N = 13;
const T = new Float64Array(N);
// the right hand holds a shaft that points forward when the arm hangs: the wrist angle that gives it this pitch (0: level, PI/2: up)
const wrist = (pitch) => pitch - (T[ER] - T[AR]);
const UP_ = 1.45;

export const bends = () => new Float64Array(6);

// pace: how fast the drawn figure goes and how far through its stride it is. H: its height, len: strides per height
function pace(v, ox, oz, dt, H, a, b, lo, hi) {
  const d = dt > 0 ? Math.hypot(v.x - ox, v.z - oz) : 0, sp = min(12, dt > 0 ? d / dt : 0);
  v.spd = (v.spd || 0) + (sp - (v.spd || 0)) * min(1, dt * 9);
  const r = v.spd / H, st = H * min(hi, max(lo, a + b * r));
  v.gait = ((v.gait === undefined ? (v.phase || 0) * 3 : v.gait) + min(d, 1.2) / st * PI * 2) % (PI * 200);
  return r;
}

function run(ph, r, heavy) {
  const k = cl((r - 1.1) / 1.2), s = sin(ph), A = mix(.46, .74, k), off = mix(-.06, -.2, k), Kn = mix(.8, 1.45, k), k0 = mix(.1, .22, k);
  T[LL] = off + A * s; T[LR] = off - A * s;
  T[KL] = k0 + Kn * Math.pow(max(0, -cos(ph + .55)), 1.3); T[KR] = k0 + Kn * Math.pow(max(0, cos(ph + .55)), 1.3);
  const B = mix(.4, .72, k) * (heavy ? 1.15 : 1);
  T[AL] = .08 - B * s; T[AR] = .08 + B * s; T[EL] = mix(.28, 1.35, k) - .25 * s; T[ER] = mix(.28, 1.35, k) + .25 * s;
  T[LEAN] = mix(.05, .17, k) + (heavy ? .1 : 0); T[TW] = -mix(.12, .2, k) * s * (heavy ? 1.5 : 1); T[LOOK] = 0;
  T[UP] = k * .05 * s * s;
}
const stance = (deep) => { T[LL] = -.34 - deep * .2; T[LR] = .3 + deep * .15; T[KL] = .34 + deep * .4; T[KR] = .3 + deep * .35; };

// what the hands do while the legs run or stand: by weapon
function carry(P, w, moving, s, t) {
  if (w === 'long') { T[AR] = moving ? .3 + s * .16 : -.2; T[ER] = moving ? 1.35 : 1.2; T[WR] = wrist(moving ? .3 : UP_); }
  else if (w === 'pike') { T[AR] = -.15; T[ER] = 1.25; T[WR] = wrist(moving ? 1.2 : UP_); }
  else if (w === 'staff') { T[AR] = moving ? -.35 + s * .2 : -.3; T[ER] = 1.15; T[WR] = wrist(1.4); }
  else if (w === 'heavy') { T[AR] = moving ? -.1 + s * .1 : -.15; T[ER] = 1.6; T[WR] = wrist(2.2); T[AL] = moving ? T[AL] : -.35; T[EL] = moving ? T[EL] : 1.4; }   // the head rests on the shoulder
  else if (w === 'bow') { T[AL] = moving ? -.35 - s * .12 : -.15 + sin(t * 1.3) * .03; T[EL] = moving ? 1.05 : .5; T[WR] = 0; }
  else if (w === 'gun') { T[AR] = -.45; T[AL] = -.6; T[ER] = 1.25; T[EL] = 1.0; T[WR] = -.7; }
  else if (w === 'blade') { if (moving) T[WR] = wrist(.5); else { T[AR] = -.05; T[ER] = .35; T[WR] = wrist(-.55); } }
  else if (w === 'club') { T[AR] = moving ? T[AR] * .6 : .05; T[ER] = moving ? .5 : .3; T[WR] = wrist(moving ? .1 : -.75); }
  else T[WR] = 0;
  if (P.shieldU) { T[AL] = moving ? T[AL] * .35 - .2 : -.15; T[EL] = 1.25; }
}

// one blow: q seconds since it landed, w seconds until the next one. The wind-up comes before the blow, the way back after it
function strike(P, w, q, left, n, riding) {
  const hit = q >= 0 ? 1 - ease(q / .42) : 0, up = ease(1 - left / .42), wide = n % 3 === 2, sh = P.shieldU;
  if (!riding) stance(max(hit, up) * .8);
  T[LOOK] = 0; T[UP] = 0;
  if (w === 'bow') {   // the string is drawn before the shot, the hand flies back after it
    const pull = ease(1 - left / .7); T[AL] = -1.5; T[EL] = .05; T[AR] = hit ? -.35 + .1 * hit : -1.25 + pull * .5; T[ER] = hit ? 2.1 : .5 + pull * 1.65; T[LEAN] = -.04 * pull; T[TW] = -.16 * pull; T[WR] = 0;
  } else if (w === 'gun') { T[AL] = -1.2 - hit * .15; T[EL] = .35; T[AR] = -.95 - hit * .25; T[ER] = .62; T[LEAN] = -.12 * hit; T[TW] = 0; T[WR] = 0; }
  else if (w === 'long' || w === 'pike') {
    T[AR] = mix(mix(-.05, .72, up), -1.05, hit); T[ER] = mix(mix(1.1, 1.35, up), .12, hit); T[LEAN] = mix(mix(.12, .02, up), .36, hit); T[TW] = mix(mix(.1, .5, up), -.38, hit) * -1;
    T[TW] = -T[TW]; T[AL] = sh ? -.65 : mix(-.7, -1.1, hit); T[EL] = sh ? 1.2 : mix(.8, .25, hit); T[WR] = wrist(riding ? -.22 : -.06);
  } else if (w === 'staff') { T[AR] = mix(mix(-.6, -1.7, up), -1.35, hit); T[ER] = mix(.9, .3, hit); T[AL] = -1.1 * max(hit, up); T[EL] = .5; T[LEAN] = .18 * hit; T[TW] = 0; T[WR] = wrist(mix(1.5, .5, hit)); }
  else {   // blade, axe, mace, club, fist: from over the shoulder, or (every third) flat from the side
    const h = w === 'heavy' || w === 'club' ? 1.15 : 1;
    T[AR] = mix(mix(-.45, wide ? -1.25 : -2.35, up), wide ? -1.0 : -.42, hit); T[ER] = mix(mix(1.25, wide ? 1.0 : 1.35, up), .15, hit);
    T[LEAN] = mix(mix(.08, -.14 * h, up), .34 * h, hit); T[TW] = mix(mix(.12, wide ? .85 : .42, up), wide ? -.75 : -.42, hit);
    T[WR] = wrist(mix(mix(.85, wide ? .1 : 2.3, up), wide ? -.05 : -.45, hit));
    if (w === 'heavy') { T[AL] = T[AR]; T[EL] = T[ER]; } else { T[AL] = sh ? -.75 : mix(-.5, .35, hit); T[EL] = sh ? 1.3 : 1.0; }
  }
}

function work(a, t) {   // a villager at his job; one stroke a second, slow up and fast down
  const c = (t * (a === 'build' ? 1.7 : 1)) % 1, up = ease(c / .58), hit = c > .58 ? c < .7 ? ease((c - .58) / .12) : 1 - ease((c - .7) / .3) * .75 : 0, k = cl(up - hit);
  stance(.5); T[LOOK] = 0; T[UP] = 0;
  if (a === 'forage') { const s = sin(t * 3.2); T[LL] = -1.05; T[LR] = -.5; T[KL] = 1.75; T[KR] = 1.85; T[LEAN] = .62; T[AL] = -.75 - s * .3; T[AR] = -.75 + s * .3; T[EL] = .5 + s * .3; T[ER] = .5 - s * .3; T[TW] = s * .12; T[WR] = 0; return ''; }
  if (a === 'farm') { T[LEAN] = .34 + hit * .12; T[AR] = mix(-1.0, -1.5, k); T[AL] = T[AR] + .2; T[ER] = mix(.35, .9, k); T[EL] = T[ER] + .15; T[TW] = -.12; T[WR] = wrist(mix(-.75, .45, k)); return 'hoe'; }
  const m = a === 'mine', b = a === 'build';
  T[AR] = mix(b ? -.85 : -.75, b ? -1.5 : m ? -2.5 : -1.9, k); T[ER] = mix(.25, b ? 1.3 : 1.1, k); T[LEAN] = mix(m ? .42 : b ? .3 : .2, m ? .02 : b ? .24 : -.02, k); T[TW] = mix(-.3, b ? .1 : .5, k);
  T[WR] = wrist(mix(m ? -.6 : b ? -.3 : -.1, b ? 1.1 : m ? 2.2 : 1.4, k)); if (b) { T[AL] = -.8; T[EL] = .7; } else { T[AL] = T[AR] + .15; T[EL] = T[ER] + .2; }
  return m ? 'pick' : b ? 'hammer' : 'axe';
}

const kindOf = (P) => P.grip || (P.bow ? 'bow' : P.gun ? 'gun' : P.staff ? 'staff' : P.spear ? 'long' : 'blade');

// returns the tool a villager has in hand
export function animPeople(v, e, t, gt, dt, ox, oz, riding, rof) {
  const P = v.P, a = e.anim, H = 1.1 * (P.big || 1), w = kindOf(P); let tool = '', quick = 16;
  if (v.pose === undefined || v.poseP !== P) { v.pose = new Float64Array(N); v.poseP = P; v.bn = bends(); v.ty0 = P.torso.position.y; v.az0 = P.armR.position.z; v.fresh = true; }
  T.fill(0);
  const walk = a === 'walk' || (v.spd > .5 && a !== 'attack');
  if (riding) {
    const r = v.spd / 1.4, k = cl(r / 2.2), s = sin(v.gait);
    T[LEAN] = .04 + k * .2 + s * .05 * k; T[AL] = -.62 - s * .1 * k; T[EL] = .95; T[UP] = k * .02 * cos(v.gait + .6);
    carry(P, w, walk, 0, t); if (w === 'long') { T[AR] = .32; T[ER] = 1.35; T[WR] = wrist(walk ? .22 : 1.2); } if (w === 'bow') { T[AL] = -.75; T[EL] = .8; }
    if (P.shieldU) { T[AL] = -.45; T[EL] = 1.2; }
  } else {
    const r = pace(v, ox, oz, dt, H, .74, .46, .85, 2.15);
    if (walk) { run(v.gait, r, P.big > 2); carry(P, w, true, sin(v.gait), t); }
    else if (a === 'chop' || a === 'mine' || a === 'build' || a === 'farm' || a === 'forage') { tool = work(a, t); quick = 22; }
    else {
      const b = sin(t * 1.7); T[LL] = -.05; T[LR] = .06; T[KL] = .08; T[KR] = .05; T[AL] = .02 + b * .03; T[AR] = .02 - b * .03; T[EL] = T[ER] = .22; T[LEAN] = b * .012; T[LOOK] = sin(t * .55) * .45;
      carry(P, w, false, 0, t);
    }
    if (walk) T[LOOK] = -T[TW] * .8;
  }
  if (a === 'attack') {
    const q = gt - (e.attackT == null ? -9 : e.attackT);
    if (e.attackT !== v.blow) { v.blow = e.attackT; v.blows = (v.blows || 0) + 1; }
    strike(P, w, q, q < rof ? rof - q : 9, v.blows || 0, riding); quick = q < .12 ? 45 : 20;
    if (riding && w !== 'bow' && w !== 'heavy') { T[AL] = P.shieldU ? -.5 : -.62; T[EL] = 1; T[TW] = T[TW] * .6 - .5; }   // (the foe is ahead on the right: entities.js turns the horse)
    if (P.big > 2) { T[LEAN] *= 1.35; T[UP] = -.02; }
  }
  // struck: the chest gives way for a moment
  if (e.hp < v.hp0 - .01) v.hurtT = gt; v.hp0 = e.hp;
  if (v.hurtT !== undefined && !(P.big > 2)) { const q = gt - v.hurtT; if (q >= 0 && q < .3) { const k = 1 - q / .3; T[LEAN] -= .2 * k; T[TW] += (v.phase % 1 > .5 ? .25 : -.25) * k; } }
  put(v, v.fresh ? 1 : 1 - Math.exp(-dt * quick / max(1, Math.sqrt(P.big || 1))), riding, false, a !== 'walk'); v.fresh = false;
  return tool;
}

function put(v, k, riding, dead, all) {
  const P = v.P, p = v.pose, b = v.bn;
  // (running legs follow their phase exactly: eased, they would lag behind the ground)
  for (let i = 0; i < N; i++) p[i] += (T[i] - p[i]) * (i < 4 && !all ? max(k, .55) : k);
  if (!riding) {
    P.legL.rotation.x = p[LL]; P.legR.rotation.x = p[LR];
    const hip = P.legL.position.y, ex = (a, n) => .52 * cos(a) + .48 * cos(a + n), y = (max(ex(p[LL], p[KL]), ex(p[LR], p[KR])) - 1) * hip * (dead ? .8 : 1) + p[UP];
    v.inner.position.y = y * v.inner.scale.y; P.torso.position.y = v.ty0;
  } else P.torso.position.y = v.ty0 + p[UP];
  const box = !P.gu;   // (the plain box figure, until its model is there, has no elbows or knees: the whole limb goes along)
  P.armL.rotation.x = box ? p[AL] - p[EL] * .75 : p[AL]; P.armR.rotation.x = box ? p[AR] - p[ER] * .75 : p[AR]; P.torso.rotation.x = p[LEAN]; P.head.rotation.y = p[LOOK] - p[TW] * .75;
  b[0] = p[KL]; b[1] = p[KR]; b[2] = p[EL]; b[3] = p[ER]; b[4] = p[TW]; b[5] = p[WR];
}

// the last fall: the knees give way, then he goes down backwards, forwards or on his side (d: seconds since death)
export function fallPeople(v, d, dt, riding) {
  const P = v.P, inner = v.inner; if (!v.pose || v.poseP !== P) return false;
  const p = ease(d / .32), f = ease((d - .14) / .5), way = ((v.phase || 0) * 7 | 0) % 3;
  T.fill(0); T[LL] = -.75 * p * (1 - f * .6); T[LR] = -.35 * p * (1 - f * .5); T[KL] = 1.25 * p * (1 - f * .45); T[KR] = 1.1 * p * (1 - f * .7); T[LEAN] = way === 1 ? .3 * p : -.12 * p; T[AL] = -.9 * p + f * .3; T[AR] = -.5 * p - f * .9; T[EL] = .7; T[ER] = .4; T[TW] = .3 * p;
  put(v, 1 - Math.exp(-dt * 14), riding, true, true);
  if (!riding) {
    const y = inner.position.y * (1 - f) + .09 * f * (P.big || 1);
    if (way === 2) { inner.rotation.z = PI / 2 * f; inner.rotation.x = 0; } else { inner.rotation.x = (way === 1 ? 1 : -1) * PI / 2 * f; inner.rotation.z = 0; }
    inner.position.y = y;
  }
  return true;
}

// horses, wolves, deer: a walk with one foot after another that opens into a gallop; the body rocks, the head nods, legs fold.
// H: height of the back. legs: 0, 1 front, 2, 3 back
export function animFourLegs(v, t, dt, ox, oz, H, graze) {
  const P = v.P, hl = P.hl; if (!v.lb) v.lb = [0, 0, 0, 0];
  const r = pace(v, ox, oz, dt, H, 1.0, .46, 1.05, 3.0), on = cl(v.spd * 2.2), g = ease((r - 1.6) / 1.3), ph = v.gait, k = 1 - Math.exp(-dt * 18);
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
