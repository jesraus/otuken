// How people and horses move (owner 2026-12-22: "yürüyüş mekanikleri, savaş mekanikleri"). View only: nothing here is read by the sim.
// Steps follow the ground: the stride phase grows with the distance the drawn figure covers, so feet do not slide, a slow
// giant takes long heavy steps and a fast soldier runs. Every pose is a short list of angles; the figure eases from one to the
// next, so a run ends in a stance and a blow starts from a guard. Knees, elbows and the wrist are bent in the vertex
// shader (uPose in entities.js) from v.bn: knee L, knee R, elbow L, elbow R, twist of the chest, wrist.
import * as THREE from 'three';

const PI = Math.PI, sin = Math.sin, cos = Math.cos, max = Math.max, min = Math.min, abs = Math.abs;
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
  else if (w === 'bow') { T[AL] = moving ? -.35 - s * .12 : -.15 + sin(t * 1.3) * .03; T[EL] = moving ? 1.05 : .5; if (!moving) T[ER] = .45; T[WR] = wrist(moving ? .25 : -.7); }
  else if (w === 'gun') { T[AR] = -.45; T[AL] = -.6; T[ER] = 1.25; T[EL] = 1.0; T[WR] = wrist(moving ? .35 : .1); }
  else if (w === 'blade') { if (moving) T[WR] = wrist(.5); else { T[AR] = -.05; T[ER] = .35; T[WR] = wrist(-.55); } }
  else if (w === 'club') { T[AR] = moving ? T[AR] * .6 : .05; T[ER] = moving ? .5 : .3; T[WR] = wrist(moving ? .1 : -.75); }
  else if (w === 'bowl') { T[AR] = -.35; T[ER] = 1.0; T[AL] = -.45; T[EL] = 1.15; T[WR] = wrist(0); }   // (carried level before the chest)
  else T[WR] = 0;
  if (P.shieldU) { T[AL] = moving ? T[AL] * .35 - .2 : -.15; T[EL] = 1.25; }
}

// one blow: q seconds since it landed, w seconds until the next one. The wind-up comes before the blow, the way back after it
function strike(P, w, q, left, n, riding) {
  const hit = q >= 0 ? 1 - ease(q / .42) : 0, up = ease(1 - left / .42), wide = n % 3 === 2, sh = P.shieldU;
  if (!riding) stance(max(hit, up) * .8);
  T[LOOK] = 0; T[UP] = 0;
  if (w === 'bow') {   // the string is drawn before the shot, the hand flies back after it
    const pull = ease(1 - left / .7); T[AL] = -1.42; T[EL] = .04; T[AR] = hit ? -.72 + .1 * hit : -1.3 + pull * .52; T[ER] = hit ? 2.2 : .42 + pull * 1.72; T[LEAN] = -.04 * pull; T[TW] = -.16 * pull; T[WR] = wrist(-T[LEAN]);
  } else if (w === 'gun') { T[AL] = -1.2 - hit * .15; T[EL] = .35; T[AR] = -.95 - hit * .25; T[ER] = .62; T[LEAN] = -.12 * hit; T[TW] = 0; T[WR] = wrist(.02 + hit * .12); }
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

// the ritual at the titan gate (src/sim/rites.js): the kam drums and stamps, turns to the sky; the priests of the others lift
// what they hold, bow and rise again. c: how far through one round of it, up: hands to the sky, bow: down to the pit
function rite(P, t) {
  const w = P.rite || 'staff', L = w === 'drum' ? 10 : 7.5, c = (t % L) / L, up = ease((c - .60) / .10) * (1 - ease((c - .90) / .10)), bow = ease((c - .16) / .10) * (1 - ease((c - .40) / .10)); T[LOOK] = 0;
  if (w === 'drum') {
    const b = (t * 2.1) % 1, hit = b < .16 ? 1 - b / .16 : ease((b - .16) / .84) * -.9, s = sin(t * 2.1 * PI), k = 1 - up;   // two beats, a stamp of each foot
    T[AL] = mix(-1.15 + .1 * s, -2.7, up); T[EL] = mix(1.0, .15, up); T[AR] = mix(-1.0 - .28 * hit, -2.55 + .12 * sin(t * 7), up); T[ER] = mix(1.05 - .5 * hit, .25, up);
    T[LL] = -.62 * max(0, s) * k; T[KL] = 1.15 * max(0, s) * k; T[LR] = -.62 * max(0, -s) * k; T[KR] = 1.15 * max(0, -s) * k; T[UP] = .03 * abs(s) * k; T[LEAN] = mix(.10 + .30 * bow + .05 * s, -.20, up); T[TW] = .38 * sin(t * 1.05) * k; T[WR] = 0; return;
  }
  stance(.15 * bow); T[LEAN] = .06 + .42 * bow - .20 * up; T[TW] = .10 * sin(t * .8);
  if (w === 'censer') { const s = sin(t * 2.6); T[AR] = mix(-1.05 + .42 * s, -2.1 + .2 * s, up); T[ER] = .25; T[AL] = mix(-.9, -2.3, up); T[EL] = mix(1.25, .3, up); T[WR] = -.5 * s; }
  else if (w === 'whisk') { const s = sin(t * 1.5); T[AR] = mix(-1.25 + .3 * s, -2.35, up); T[ER] = .55 - .3 * s; T[TW] = .45 * s * (1 - up); T[AL] = -1.15; T[EL] = 1.45; T[WR] = wrist(mix(.7 + .7 * s, 1.5, up)); }
  else if (w === 'firebowl') { T[AR] = T[AL] = mix(mix(-.55, -1.1, bow), -2.35, up); T[ER] = T[EL] = mix(1.0, .35, max(up, bow)); T[AL] -= .08; T[WR] = wrist(0) + T[LEAN] * .5; }
  else { T[AR] = mix(-.75 + .1 * sin(t * 1.3), -1.9, up); T[ER] = mix(1.1, .55, up); T[AL] = mix(-.7 - .3 * sin(t * .9), -2.45, up); T[EL] = mix(.8, .25, up); T[WR] = wrist(1.45); }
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
    else if (e.state === 'ritual') { rite(P, t); quick = 14; }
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

// ---- the last fall (owner 2026-12-24: "karakterlerin ölümleri hoş durmuyor, hele bozkurt ölümü çok zayıf"): the blow throws the body
// back, the legs give way, the weight comes down faster and faster, strikes the ground, gives once and lies still. d: seconds since
// death; v.push: which way the blow threw it, seen from the body itself (0 from the front, PI from behind); v.hit: when it struck the ground
const drop = (x) => { x = cl(x); return x * x * (1.9 - .9 * x); }, bump = (d, a, b) => d > a && d < b ? sin((d - a) / (b - a) * PI) : 0;
export function fallPeople(v, d, dt, riding) {
  const P = v.P, inner = v.inner; if (!v.pose || v.poseP !== P) return false;
  const h = (v.phase || 0) * 7, big = P.big || 1, slow = (1 + (h % 1 - .5) * .3) * Math.sqrt(big); d /= slow;
  // 0 thrown on his back, 1 to his knees and then on his face, 2 on his side
  const a = v.push || 0, way = riding ? 1 : cos(a) < -.35 ? 1 : abs(sin(a)) > .75 ? 2 : [0, 1, 2, 0, 1][(h | 0) % 5], sd = sin(a) || (h % 2 < 1 ? 1 : -1), side = sd > 0 ? 1 : -1;
  const knee = way === 1, t0 = knee ? .62 : .26, t1 = t0 + (knee ? .4 : .46), j = bump(d, 0, .3), p = ease((d - .04) / (knee ? .34 : .26)), f = drop((d - t0) / (t1 - t0)), hit = riding ? 0 : v.hit = t1 * slow, b = bump(d, t1, t1 + .22), lie = ease((d - t1) / .5);
  T.fill(0);
  // struck: the head and the arms fly back; then the knees fold
  T[LEAN] = -.42 * j + (knee ? .42 * ease((d - .3) / .3) * (1 - f) : way === 2 ? .15 * p : -.2 * p * (1 - f)) + (way === 1 ? -.05 : .04) * lie; T[TW] = side * (.35 * j + (way === 2 ? .3 * lie : .12 * lie)); T[LOOK] = side * (.3 * j + .55 * lie);
  if (knee) { T[LL] = -.25 * p * (1 - f) + .1 * lie; T[LR] = -.1 * p * (1 - f) - .12 * lie; T[KL] = 1.75 * p * (1 - f) + .25 * lie; T[KR] = 1.6 * p * (1 - f) + .55 * lie; }
  else { T[LL] = -.7 * p * (1 - f * .7) - .3 * b; T[LR] = -.3 * p * (1 - f * .4) - .2 * b; T[KL] = 1.2 * p * (1 - f * .4); T[KR] = .95 * p * (1 - f * .8); }
  T[AL] = -1.15 * j - .5 * p * (1 - f) + (knee ? -1.9 : -.5) * lie; T[AR] = -.8 * j - .3 * p * (1 - f) + (knee ? -1.2 : -1.5) * lie; T[EL] = .55 + .5 * p * (1 - f); T[ER] = .4 + .3 * lie; T[WR] = .5 * lie;
  put(v, 1 - Math.exp(-dt * (j > 0 ? 26 : 15)), riding, true, true);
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
