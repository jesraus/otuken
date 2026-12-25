// Ötüken - the giant snakes of the caves (owner 2026-12-23: "yılan gibi süzülerek hareket etsin"). One skin over bones that
// have no parents (tools/make-snake.py): every frame each bone is laid where the body is. View only.
// How it glides: the head draws a winding line over the ground and the whole body runs through that same line, as a real snake
// does; nothing slides sideways. At rest it lies in a coil with its neck up in the middle, sways, tastes the air and hisses;
// to bite it draws the neck back and throws the head forward.
import * as THREE from 'three';

const sin = Math.sin, cos = Math.cos, max = Math.max, min = Math.min, PI = Math.PI;
const cl = (x) => x < 0 ? 0 : x > 1 ? 1 : x, ease = (x) => { x = cl(x); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k;
const WAVE = 2 * PI / 4.2, NECK = 3.4, STEP = .3;
const _t = new THREE.Vector3(), _u = new THREE.Vector3(), _x = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();

export function makeSerpent(g, P, M, material, size) {
  const m = P.m = {}, list = [], root = new THREE.Group();
  for (const q of M.bones) { const b = m[q.n] = new THREE.Bone(); b.position.set(q.p[0], q.p[1], q.p[2]); list.push(b); (q.a ? m[q.a] : root).add(b); }
  const mesh = new THREE.SkinnedMesh(M.parts.body.geo, material); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  mesh.add(root); g.add(mesh); g.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(list));
  P.skin = P.snake = 1; P.S = size; P.r = M.r; P.seg = M.seg; P.b = M.r.map((_, i) => m['b' + i]); P.at = new Float32Array(M.r.length * 3);
}
// the coil: where the body lies at rest, `s` along it from the head; x, z before turning
function coil(s, o) {
  if (s < 2.5) {   // the neck rises out of the middle
    const k = s / 2.5, a = 1 - k, p = a * a * a, q = 3 * a * a * k, r = 3 * a * k * k, w = k * k * k;
    o[0] = r * -.75 + w * -.1; o[1] = p * 1.75 + q * 2.05 + r * .35; o[2] = p * .62 + q * -.35 + r * -.72 + w * -.72; return;
  }
  const u = s - 2.5; let a = 0, R = .73;   // a flat spiral, each turn beside the last
  R = Math.sqrt(.73 * .73 + 2 * u * .148); a = (R - .73) / .148; o[0] = sin(a) * R - .1; o[2] = -cos(a) * R; o[1] = 0;
}
const _c = [0, 0, 0];
// t clock, q seconds since the last bite, left seconds until the next (9: no fight), on 1 alive .. 0 dead; ground(x, z) height
export function animSerpent(v, P, t, dt, q, left, on, ground) {
  if (P.naga) return animNaga(v, P, t, dt, q, left, on, ground);
  const S = P.S, n = P.b.length, fx = sin(v.rot), fz = cos(v.rot), hx = v.x + fx * .5 * S, hz = v.z + fz * .5 * S;
  let F = v.N;
  if (!F || Math.hypot(hx - F.x, hz - F.z) > 5) {   // (a new one, or it was somewhere else: the body lies straight behind it)
    F = v.N = { x: hx, z: hz, tr: [], d: 0, sp: 0, c: 1, still: 9, turn: v.rot, late: 0, hiss: 3 + (v.phase || 0) % 4 };
    for (let i = 40; i > 0; i--) F.tr.push(hx - fx * i * STEP * S, hz - fz * i * STEP * S);
  }
  // the line the head has drawn: one point every STEP
  const mv = Math.hypot(hx - F.x, hz - F.z); F.x = hx; F.z = hz; F.sp += ((dt > 0 ? mv / dt : 0) - F.sp) * min(1, dt * 5);
  const T = F.tr; let k = T.length, gap = Math.hypot(hx - T[k - 2], hz - T[k - 1]); const st = STEP * S;
  while (gap >= st) { const f = st / gap; T.push(T[k - 2] + (hx - T[k - 2]) * f, T[k - 1] + (hz - T[k - 1]) * f); k += 2; F.d += STEP; gap = Math.hypot(hx - T[k - 2], hz - T[k - 1]); }
  if (k > 140) { T.splice(0, k - 100); k = T.length; }
  if (F.sp > .25) F.still = 0; else F.still += dt;
  F.c = cl(F.c + (F.still > .5 && on > .5 ? dt * .6 : -dt * 1.1 * (F.sp > .25 ? 1 : 0))); const c = ease(F.c);
  let y = v.rot - F.turn; while (y > PI) y -= 2 * PI; while (y < -PI) y += 2 * PI; F.turn = v.rot; F.late += ((dt > 0 ? y / dt : 0) - F.late) * min(1, dt * 4);
  const fight = left < 8 ? 1 : 0, wind = fight && q > .6 ? ease(1 - left / .55) : 0, bite = q >= 0 && q < .85 ? (q < .09 ? q / .09 : q < .24 ? 1 : ease(1 - (q - .24) / .6)) : 0;
  F.up = (F.up || 0) + (fight - (F.up || 0)) * min(1, dt * 3); F.hiss -= dt; if (F.hiss < -1.3) F.hiss = fight ? 2.5 : 6 + 3 * sin(t); const hiss = F.hiss < 0 ? sin(cl(-F.hiss / 1.3) * PI) : 0;

  // where every piece of the body is, seen from the middle of the figure (root: turned by rot)
  const A = P.at, y0 = ground(v.x, v.z), d0 = F.d + gap / S, dead = 1 - on;
  for (let i = 0; i < n; i++) {
    const s = i * P.seg, o = i * 3; let X, Y, Z, w = 0;
    if (c < 1) {
      const f = max(0, s - gap / S) / STEP, j = min(k / 2 - 2, Math.floor(f)), e = min(1, f - j), a = k - 2 - j * 2, b = a - 2; let px, pz, nx, nz;
      if (s < gap / S) { const g2 = gap > 1e-4 ? s * S / gap : 0; px = hx + (T[k - 2] - hx) * g2; pz = hz + (T[k - 1] - hz) * g2; } else { px = T[a] + (T[b] - T[a]) * e; pz = T[a + 1] + (T[b + 1] - T[a + 1]) * e; }
      const a2 = min(k - 2, a + 4), b2 = max(0, b - 4); nx = T[a2] - T[b2]; nz = T[a2 + 1] - T[b2 + 1]; const l = Math.hypot(nx, nz) || 1;
      const amp = .62 * S * ease((s + .5) / 2.6) * mix(1, .75, s / 10), sw = amp * sin(WAVE * (d0 - s)); px += nz / l * sw; pz -= nx / l * sw;
      const dx = px - v.x, dz = pz - v.z; X = dx * fz - dz * fx; Z = dx * fx + dz * fz; Y = (.5 + .75 * F.up) * S * ease(1 - s / 1.9) * on;
    }
    if (c > 0) { coil(s, _c); const br = s > 2.5 ? 0 : 1; if (c < 1) { X = mix(X, _c[0] * S, c); Y = mix(Y, _c[1] * S * on, c); Z = mix(Z, _c[2] * S, c); } else { X = _c[0] * S; Y = _c[1] * S * on; Z = _c[2] * S; } if (br) Y += .03 * S * sin(t * 1.3 - s) * c * (1 - s / 2.5) * on; }
    if (s < NECK) {   // what the head does, the neck follows
      w = (1 - s / NECK); w = w * w * (3 - 2 * w); const wv = (.13 * sin(t * .9 - s * .7) + .05 * sin(t * 2.1 - s)) * (.35 + .65 * c) * S * on;
      X += w * (wv - F.late * .12 * S); Z += w * (-.75 * wind + 2.0 * bite) * S * on; Y += w * (.28 * wind - mix(.35, .95, c) * bite) * S * on; Z += .05 * S * w * sin(t * 1.1) * c * on;
    }
    if (dead) X += dead * (1 - dead) * .7 * S * sin(s * 1.7 + dead * 9);   // (it writhes as it dies)
    const wx = v.x + X * fz + Z * fx, wz = v.z - X * fx + Z * fz; A[o] = X; A[o + 1] = ground(wx, wz) - y0 + Y + P.r[i] * S * mix(.80, .92, on); A[o + 2] = Z;
  }
  // each bone looks along the body; its back is up, or away from where it faces while the neck stands
  for (let i = 0; i < n; i++) {
    const a = max(0, i - 1) * 3, b = min(n - 1, i + 1) * 3, B = P.b[i]; _t.set(A[a] - A[b], A[a + 1] - A[b + 1], A[a + 2] - A[b + 2]).normalize();
    _u.set(0, 1.02 - abs(_t.y), -_t.y * 1.3); if (_u.lengthSq() < 1e-4) _u.set(0, 1, 0);
    if (dead) { const r = dead * (2.2 + .7 * sin(i * .8)); _x.crossVectors(_u, _t).normalize(); _u.crossVectors(_t, _x).normalize().multiplyScalar(cos(r)).addScaledVector(_x, sin(r)); }
    _x.crossVectors(_u, _t).normalize(); _u.crossVectors(_t, _x); _m.makeBasis(_x, _u, _t); B.quaternion.setFromRotationMatrix(_m); B.position.set(A[i * 3], A[i * 3 + 1], A[i * 3 + 2]); B.scale.setScalar(S);
  }
  const m = P.m, H = m.head; H.position.copy(P.b[0].position);
  _e.set((.10 + .16 * c * (1 - bite) - .25 * wind - .12 * hiss) * on, (.22 * sin(t * .62) * (1 - fight) + .07 * sin(t * 1.7)) * on + F.late * .1, .05 * sin(t * .8) * on + dead * 2.3); H.quaternion.setFromEuler(_e); H.scale.setScalar(S);
  P.b[0].quaternion.slerp(H.quaternion, .6); if (n > 1) P.b[1].quaternion.slerp(H.quaternion, .22);
  m.jaw.rotation.x = .04 + .3 * hiss + .28 * wind + .85 * (q >= 0 && q < .16 ? 1 : bite * .25) * (fight || bite ? 1 : 0) * on + .3 * dead;
  const lick = (t * .55 + (v.phase || 0)) % 1, out = max(hiss * .8, lick < .34 ? sin(lick / .34 * PI) : 0) * (1 - bite) * on; m.tongue.scale.set(1, 1, .55 + .47 * out); m.tongue.rotation.x = .10 * sin(t * 23) * out;
  return F;
}
// The snake soldier (tools/make-naga.py): a man to the waist, carried upright by a snake's body that runs through the line he
// has drawn, like the serpents above; standing he lies coiled round himself. s: along the tail from the waist
const RISE_S = 1.0, WAIST = .63, ST2 = .2, WAVE2 = 2 * PI / 1.75;
function animNaga(v, P, t, dt, q, left, on, ground) {
  const S = P.S, n = P.b.length, fx = sin(v.rot), fz = cos(v.rot), hx = v.x, hz = v.z, st = ST2 * S; let F = v.N;
  if (!F || Math.hypot(hx - F.x, hz - F.z) > 4) { F = v.N = { x: hx, z: hz, tr: [], d: 0, sp: 0, c: 1, still: 9, turn: v.rot, late: 0, up: 0, k: 0 }; for (let i = 26; i > 0; i--) F.tr.push(hx - fx * i * st, hz - fz * i * st); }
  const mv = Math.hypot(hx - F.x, hz - F.z); F.x = hx; F.z = hz; F.sp += ((dt > 0 ? mv / dt : 0) - F.sp) * min(1, dt * 7);
  const T = F.tr; let k = T.length, gap = Math.hypot(hx - T[k - 2], hz - T[k - 1]);
  while (gap >= st) { const f = st / gap; T.push(T[k - 2] + (hx - T[k - 2]) * f, T[k - 1] + (hz - T[k - 1]) * f); k += 2; F.d += ST2; gap = Math.hypot(hx - T[k - 2], hz - T[k - 1]); }
  if (k > 90) { T.splice(0, k - 60); k = T.length; }
  if (F.sp > .25) F.still = 0; else F.still += dt;
  F.c = cl(F.c + (F.still > .35 && on > .5 ? dt * 1.1 : F.sp > .25 ? -dt * 2.2 : 0)); const c = ease(F.c), go = F.k += (cl(F.sp / 2) - F.k) * min(1, dt * 6);
  let y = v.rot - F.turn; while (y > PI) y -= 2 * PI; while (y < -PI) y += 2 * PI; F.turn = v.rot; F.late += ((dt > 0 ? y / dt : 0) - F.late) * min(1, dt * 5); const late = max(-4, min(4, F.late));
  const fight = left < 8 ? 1 : 0, dead = 1 - on, f = F.up += (fight - F.up) * min(1, dt * 6), wind = fight && q > .45 ? ease(1 - left / .5) : 0, hit = q >= 0 && q < .7 ? (q < .1 ? ease(q / .1) : q < .2 ? 1 : ease(1 - (q - .2) / .5)) : 0;
  const d0 = F.d + gap / S, ph = WAVE2 * d0, sway = (.05 * sin(ph + .6) * go + .018 * sin(t * 1.3) * (1 - go)) * on, bob = .02 * sin(ph * 2) * go + .012 * sin(t * 1.9), push = (.62 * hit - .20 * wind) * on, rear = (.16 * wind + .05 * F.up - .12 * hit) * on, A = P.at, y0 = ground(v.x, v.z);
  for (let i = 0; i < n; i++) {
    const s = i * P.seg, o = i * 3, h = s < RISE_S ? s * s / (2 * RISE_S) : s - RISE_S / 2, near = s < RISE_S ? 1 - s / RISE_S : 0; let X = 0, Z = 0;
    if (c < 1) {
      const g = max(0, h - gap / S) / ST2, j = min(k / 2 - 2, Math.floor(g)), e = min(1, g - j), a = k - 2 - j * 2, b = a - 2; let px, pz;
      if (h < gap / S) { const w = gap > 1e-4 ? h * S / gap : 0; px = hx + (T[k - 2] - hx) * w; pz = hz + (T[k - 1] - hz) * w; } else { px = T[a] + (T[b] - T[a]) * e; pz = T[a + 1] + (T[b + 1] - T[a + 1]) * e; }
      const a2 = min(k - 2, a + 2), b2 = max(0, b - 2), nx = T[a2] - T[b2], nz = T[a2 + 1] - T[b2 + 1], l = Math.hypot(nx, nz) || 1, sw = .25 * S * ease((s - .35) / 1.1) * sin(ph - WAVE2 * h); px += nz / l * sw; pz -= nx / l * sw;
      const dx = px - v.x, dz = pz - v.z; X = dx * fz - dz * fx; Z = dx * fx + dz * fz;
    }
    if (c > 0) { const w = max(0, h - .28), r = min(1, h / .34) * .34 + w * .075, a = w / .42; X = mix(X, sin(a) * r * S, c); Z = mix(Z, -cos(a) * r * S, c); if (s > 2.6) X += .05 * S * c * (s - 2.6) * sin(t * 2.2 - s * 2) * on; }
    X += near * sway * S; Z += near * push * S * .8; if (dead) X += dead * (1 - dead) * .5 * S * sin(s * 2.6 + dead * 9);
    const wx = v.x + X * fz + Z * fx, wz = v.z - X * fx + Z * fz; A[o] = X; A[o + 2] = Z; A[o + 1] = ground(wx, wz) - y0 + (WAIST - .1) * S * (1 - ease(s / RISE_S)) * on + P.r[i] * S * mix(.8, .9, on) + near * (bob + rear) * S * on;
  }
  for (let i = 0; i < n; i++) {
    const a = max(0, i - 1) * 3, b = min(n - 1, i + 1) * 3, B = P.b[i]; _t.set(A[a] - A[b], A[a + 1] - A[b + 1], A[a + 2] - A[b + 2]).normalize(); _u.set(0, 1.02 - abs(_t.y), -_t.y * 1.3); if (_u.lengthSq() < 1e-4) _u.set(0, 1, 0);
    _x.crossVectors(_u, _t).normalize(); _u.crossVectors(_t, _x); _m.makeBasis(_x, _u, _t); B.quaternion.setFromRotationMatrix(_m); B.position.set(A[i * 3], A[i * 3 + 1], A[i * 3 + 2]); B.scale.setScalar(S);
  }
  // the man: he leans into the way, bends to the turn, rears up and back, then throws himself forward: one claw after the other, and a bite; dying he falls over his own coils
  const m = P.m, lean = (.17 * go + .10 * f + .50 * hit - .26 * wind) * on, fall = ease(dead); if (q >= 0 && q < F.q) F.n = -(F.n || 1); F.q = q;
  const slash = (o) => { const w = q - o; return w >= 0 && w < .5 ? (w < .12 ? ease(w / .12) : 1 - ease((w - .12) / .38)) : 0; }, one = F.n || 1, hR = slash(one > 0 ? 0 : .13), hL = slash(one > 0 ? .13 : 0), swing = .22 * sin(ph) * go;
  m.torso.position.set(A[0], A[1] + (.05 - .30 * fall) * S, A[2] + .10 * S * fall); m.torso.scale.setScalar(S); m.torso.rotation.set(lean + .25 * fall, (-.16 * sin(ph + 1) * go + (.34 * hR - .34 * hL) * f) * on + late * .05, -.07 * sin(ph + .6) * go * on - late * .04 + 1.35 * fall);
  m.head.rotation.set(-lean * (.75 - .5 * hit) + .22 * hit - .15 * wind + .05 * sin(t * 1.1) - .3 * fall, .28 * sin(t * .53) * (1 - f) * (1 - go) + .10 * sin(ph + 1) * go, .06 * sin(t * .8));
  const arm = (o, h, side, w) => o.rotation.set(mix(mix(-.38 + w, -1.05 - .95 * wind - .25 * h, f), -.4, fall), side * .5 * h * f, side * mix(.24 + .04 * sin(t * 1.4 + side), .42 + .28 * wind - .75 * h, f) * (1 - .5 * fall));
  arm(m.armR, hR, -1, swing); arm(m.armL, hL, 1, -swing);
  return F;
}
const abs = Math.abs;
