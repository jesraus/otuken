// Ötüken - the titans that walk: the giants and the great beasts (owner 2026-12-23: "titan modellemeleri hareketleri hiç güzel
// gelmiyor"). One skin over a skeleton (tools/make-giants.py), so hips, back, shoulders and knees bend. View only.
// What makes a body look heavy: the feet stand still on the ground while it goes over them (the stride follows the way it has
// really gone), the hips sink on every step and sway over the leg that carries, the chest turns against the hips, the arms
// follow late and the head stays steady; a blow is drawn back slowly, comes down fast, and the body needs a while to rise again.
import * as THREE from 'three';

const PI = Math.PI, sin = Math.sin, cos = Math.cos, max = Math.max, min = Math.min, abs = Math.abs;
const cl = (x) => x < 0 ? 0 : x > 1 ? 1 : x, ease = (x) => { x = cl(x); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k, lim = (x, a) => x < -a ? -a : x > a ? a : x;
const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _e = new THREE.Euler();
export const BLOW = .16, FIRST = .46, RISE = 4.6;   // seconds from the blow the simulation deals to the one seen: with the arm already up, and from standing; how long he takes to come out of the ground

export function makeColossus(g, P, M, material) {
  const m = P.m = {}, at = P.rest = {}, up = P.up = {}, list = []; let root = null;
  for (const q of M.bones) {
    const b = m[q.n] = new THREE.Bone(); b.position.set(q.p[0], q.p[1], q.p[2]); list.push(b); up[q.n] = q.a;
    at[q.n] = q.a ? [at[q.a][0] + q.p[0], at[q.a][1] + q.p[1], at[q.a][2] + q.p[2]] : q.p.slice(); if (q.a) m[q.a].add(b); else root = b;
  }
  const mesh = new THREE.SkinnedMesh(M.parts.body.geo, material); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  mesh.add(root); g.add(mesh); mesh.bind(new THREE.Skeleton(list));
  P.skin = P.walk = 1; P.kind = M.kind; P.club = M.club; P.h0 = M.h; P.legs = [];
  for (const [n, ph, trot] of M.kind === 'beast' ? [['hL', 0, 0], ['fL', .25, .5], ['hR', .5, .5], ['fR', .75, 0]] : [['L', 0, 0], ['R', .5, .5]]) {
    const k = m['k' + n].position, a = m['a' + n].position, a0 = Math.atan2(k.z, -k.y), b0 = Math.atan2(a.z, -a.y), f0 = Math.atan2(k.z + a.z, -k.y - a.y);
    P.legs.push({ n, ph, trot, l1: Math.hypot(k.y, k.z), l2: Math.hypot(a.y, a.z), x0: k.x + a.x, a0, b0, bend: M.kind === 'beast' && a0 < f0 ? -1 : 1, foot: at['a' + n], len: at['t' + n][1] - at['a' + n][1], on: 1 });
  }
  P.leg = P.legs.reduce((s, l) => s + l.len, 0) / P.legs.length;
  P.tails = 'abcdefghij'.split('').map(c => [0, 1, 2, 3, 4, 5].map(i => 'q' + i + c).filter(n => m[n])).filter(L => L.length); P.nk = Object.keys(m).filter(n => /^n\d$/.test(n));
}
// where a bone is and how it is turned, seen from the feet of the figure
function world(P, n, p, q) {
  const b = P.m[n]; if (!P.up[n]) { p.copy(b.position); q.copy(b.quaternion); return; }
  world(P, P.up[n], p, q); p.add(_d.copy(b.position).applyQuaternion(q)); q.multiply(b.quaternion);
}
// one leg: the ankle goes to (x, y, z), the foot keeps to the ground
function leg(P, L, x, y, z, pitch, yaw) {
  const m = P.m, T = m['t' + L.n], K = m['k' + L.n], A = m['a' + L.n]; world(P, P.up['t' + L.n], _p, _q); _p.add(_d.copy(T.position).applyQuaternion(_q));
  _d.set(x - _p.x, y - _p.y, z - _p.z).applyQuaternion(_r.copy(_q).invert()); const g = lim((_d.x - L.x0) / max(.05, -_d.y), .5), d = min((L.l1 + L.l2) * .998, max(abs(L.l1 - L.l2) + .02, Math.hypot(_d.y, _d.z)));
  const f = Math.atan2(_d.z, -_d.y), a = f + L.bend * Math.acos(lim((L.l1 * L.l1 + d * d - L.l2 * L.l2) / (2 * L.l1 * d), 1)), b = a - L.bend * (PI - Math.acos(lim((L.l1 * L.l1 + L.l2 * L.l2 - d * d) / (2 * L.l1 * L.l2), 1)));
  const rt = -(a - L.a0), rk = -(b - L.b0) - rt; T.rotation.set(rt, 0, g); K.rotation.set(rk, 0, 0);
  _q.multiply(T.quaternion).multiply(K.quaternion).invert(); _r.setFromEuler(_e.set(pitch, yaw, 0)); A.quaternion.copy(_q.multiply(_r));
}
export const blowDelay = (v) => (v && v.C && v.C.w > .5 ? BLOW : FIRST);

// t clock; q seconds since the last blow the simulation dealt, left until its next one (9: no fight); sp speed and yaw turning of the
// drawn body; on 1 alive .. 0 dead; ground(x, z); rise: seconds since he began to come out of the ground (or -1); step(x, z): a foot comes down
export function animColossus(v, P, t, dt, q, left, sp, yaw, on, ground, rise, step) {
  const m = P.m, beast = P.kind === 'beast', K = .9 * (P.big || 1), H = P.h0, k = (r) => 1 - Math.exp(-r * dt);
  const C = v.C || (v.C = { sp: 0, go: 0, ph: 0, w: 0, T: BLOW, q: 9, n: 0, y: 0, y2: 0, sink: 0, lean: 0, arm: 0, acc: 0 });
  const a0 = dt > 0 ? (sp - C.sp) / dt : 0; C.sp += (sp - C.sp) * k(8); C.acc += (lim(a0 * .3, 3) - C.acc) * k(3); C.go += (ease((C.sp - .12) / .9) - C.go) * k(4); C.y += (lim(yaw, 2.4) - C.y) * k(5); C.y2 += (C.y - C.y2) * k(3);
  const go = C.go * on, fast = beast ? ease((C.sp / K - .55) / .5) : 0, cyc = P.leg * (beast ? mix(1.75, 2.5, fast) : 1.95), duty = beast ? mix(.66, .5, fast) : .62;
  const adv = (sp * dt / K + abs(C.y) * dt * .22 * P.leg * (1 - go)) / cyc; C.ph = (C.ph + adv) % 1; const turnStep = ease(abs(C.y) / .5) * (1 - go), act = max(go, turnStep * .55);

  // the blow: C.w how far it is drawn back, then the fall, the weight on the ground and the slow rise
  if (q < C.q - .05 && q < .5) { C.T = C.w > .5 ? BLOW : FIRST; C.w0 = C.w; C.n++; } C.q = q;
  const tl = q - C.T, fall = tl > -.15 ? cl((tl + .15) / .15) : 0, strike = q < 2.4 && q >= 0;
  let w = left < 8 && q > .9 ? ease(1 - (left + BLOW - .15) / (beast ? .6 : .85)) : 0; if (strike && tl <= -.15) w = max(w, mix(C.w0 || 0, 1, ease(q / max(.01, C.T - .15))));
  let hit = 0; if (strike && tl > -.15) { if (tl < 0) w = 1 - fall * fall; hit = tl < 0 ? Math.pow(fall, 2.2) : tl < .22 ? 1 : 1 - ease((tl - .22) / .85); }
  w *= on; hit *= on; C.w = w; const shock = strike && tl > 0 && tl < .5 ? sin(tl * 38) * Math.exp(-tl * 9) * on : 0;
  const stomp = !beast && C.n % 3 === 2 ? 1 : 0, W = w * (1 - stomp), X = hit * (1 - stomp), Ws = w * stomp, Xs = hit * stomp;
  // out of the ground
  const R = rise >= 0 && rise < RISE ? rise : -1, rk = R < 0 ? 1 : ease(R / 2.5), roar = R < 0 ? 0 : ease((R - 2.5) / .4) * (1 - ease((R - 4) / .6)), climb = R < 0 ? 0 : 1 - ease((R - 1.9) / .7);
  const dn = 1 - on, br = sin(t * 1.35), idle = (1 - go) * on, p2 = C.ph * 2 * PI;

  // feet
  C.sink += (0 - C.sink) * k(7); let bobY = 0;
  if (beast) bobY = -.018 * act * cos(p2 * 2 + .6); else bobY = -.022 * act * cos(p2 * 2 + .35);
  const hip = m.hip, hr = P.rest.hip, sway = beast ? .012 * sin(p2) * act : .040 * sin(p2 - .5) * act + .018 * sin(t * .42 + (v.phase || 0)) * idle, low = P.leg * ((beast ? .05 : .045) * act + .02 * idle + (beast ? .16 : .30) * X + .08 * W * (beast ? 0 : 1) + .12 * Xs + .1 * roar);
  hip.position.set(hr[0] + sway * H + Ws * .05 * H, hr[1] + bobY * H - low - C.sink * H + .008 * br * idle * H - H * 1.12 * (1 - rk) - dn * hr[1] * (beast ? .42 : .30), hr[2] + H * (beast ? .16 * hit - .12 * w : .10 * X - .05 * W + .02 * go));
  const lean = lim(C.acc * .05, .12);

  if (!beast) {
    const cs = sin(p2 - .35) * act; C.arm += (sin(p2 - .9) * act - C.arm) * k(9);
    hip.rotation.set(.04 * go + .10 * X - .05 * W + dn * -.15, .13 * cs, .05 * sin(p2 - .5) * act - .03 * sin(t * .42 + (v.phase || 0)) * idle + .10 * Ws);
    const tw = P.club ? 1 : .15, cx = .05 * go + lean + .012 * br - .30 * W + .55 * X - .12 * Ws + .22 * Xs + .03 * shock - .28 * roar + .35 * climb * (1 - rk) + dn * .35, cy = -.20 * cs + C.y2 * .10 - .42 * W * tw + .34 * X * tw;
    m.spine.rotation.set(cx * .45, cy * .4, -.03 * sin(p2 - .5) * act + sin(R * 5) * .06 * climb); m.chest.rotation.set(cx * .75, cy * .6, -.03 * sin(p2 - .5) * act - sin(R * 5) * .05 * climb); const bs = .013 * br * on + .035 * roar; m.chest.scale.set(1 + bs * .8, 1, 1 + bs * 1.5);
    if (m.head) { const cX = cx * 1.2 + hip.rotation.x; m.neck.rotation.set(-cX * .35 + .10 * X, C.y * .12 - cy * .4, 0); m.head.rotation.set(-cX * .42 + .02 * sin(t * 1.35 - .7) * on - .10 * W + .12 * X - .42 * roar + .3 * dn, C.y * .16 - cy * .4 + .16 * sin(t * .37 + (v.phase || 0)) * idle * (left < 8 ? 0 : 1) + sin(R * 9) * .07 * roar, -.03 * sin(p2 - .5) * act); }
    for (const s of [1, -1]) {
      const n = s > 0 ? 'L' : 'R', sw = C.arm * s, both = P.club && s > 0 ? .32 : 1, cl2 = climb * ease((sin(R * 5 + (s > 0 ? 0 : PI)) + .6) / 1.2), hang = idle * .02 * sin(t * 1.35 - .5);
      const ux = -.40 * sw * go - .06 + hang - 2.35 * W * both - 1.02 * X * both + .30 * Ws - .35 * Xs - 1.9 * cl2 - .5 * climb + .55 * roar - .4 * dn;
      const uz = s * (.03 * act + .10 * W * (P.club ? 1 : -1.2) - .14 * X + .45 * Ws + .20 * Xs + .55 * roar + .5 * climb + .25 * dn + .015 * br * idle);
      m['s' + n].rotation.set(ux * .36, 0, uz * .45 + s * (.03 * br * idle * .5 + .10 * W)); m['u' + n].rotation.set(ux * .64, 0, uz * .55);
      m['f' + n].rotation.set(-.14 - .22 * max(0, -sw) * go - (P.club && s < 0 ? .16 * (1 - W - X) : 0) - 1.0 * W * both - .10 * X - .4 * Ws - .7 * cl2 - .75 * roar - .2 * dn, 0, 0);
      m['h' + n].rotation.set(P.club && s < 0 ? .30 * (1 - W - X) - .25 * W + .82 * X : -.05 + .2 * X, 0, 0);
    }
  } else {
    // the beasts: the back is a bow between the shoulders and the hips; to strike they rise on the hind legs and come down with the fore paws
    const rear = -.50 * w + .16 * hit - .35 * roar, gal = .05 * sin(p2 * 2) * fast * go;
    hip.rotation.set(rear + gal + .3 * dn - lean * .5, .05 * sin(p2) * act - C.y2 * .06, .05 * sin(p2) * act * (1 - fast) + dn * .3);
    m.spine.rotation.set(-.06 * w + .10 * hit - gal * .9, -.05 * sin(p2) * act + C.y2 * .10, -.03 * sin(p2) * act); const bs = .014 * sin(t * 1.7) * on; m.chest.scale.set(1 + bs, 1 + bs, 1); m.chest.rotation.set(-.05 * w + .06 * hit - gal * .6 + .012 * br, C.y2 * .10, -.03 * sin(p2 + .6) * act);
    const cX = rear + gal * -.5 + .10 * hit, nn = P.nk.length || 1; for (const n of P.nk) m[n].rotation.set((-cX * .5 - .10 * w + .30 * hit - .35 * roar + .02 * sin(t * 1.1) * idle + .035 * sin(p2 * 2 + .4) * act) / nn, (C.y * .16 + .10 * sin(t * .45 + (v.phase || 0)) * idle) / nn, 0);
    m.head.rotation.set(-cX * .45 + .14 * w - .16 * hit - .25 * roar + .03 * sin(t * 1.1 - .6) * on + .25 * dn, C.y * .12 + .16 * sin(t * .45 - .4 + (v.phase || 0)) * idle * (left < 8 ? 0 : 1), .04 * sin(t * .7) * idle);
    if (m.goat) m.goat.rotation.set(.05 * sin(t * 1.2 + 1) * on, .16 * sin(t * .6 + 2) * on - .5 * hit, .22 * hit - .15 * w + .06 * sin(p2 * 2) * act); if (m.goat2) m.goat2.rotation.set(0, .12 * sin(t * .9) * on, .18 * hit);
    const many = P.tails.length > 1;
    // Continuous accumulated tail phases avoid violent phase-jumps when go changes (Chimera snake tail).
    C.tpx = ((C.tpx || 0) + dt * (1.05 + go * 1.1)) % (PI * 200);
    C.tpy = ((C.tpy || 0) + dt * (0.85 + go * 0.95)) % (PI * 200);
    const cy = lim(C.y2, 1.2);
    for (let j = 0; j < P.tails.length; j++) {
      const T = P.tails[j], u = many ? j / (P.tails.length - 1) - .5 : 0;
      for (let i = 0; i < T.length; i++) {
        const px = (many ? .06 : .042) * sin(C.tpx - i * .65 + j * 1.3) * on + (many ? .10 * w - .14 * hit : (i < 2 ? .06 : -.03) * w + (i < 2 ? .08 : -.04) * hit) + .08 * go * (many ? -1 : 0) + .12 * dn;
        const py = (many ? .055 : .06) * sin(C.tpy - i * .6 + j * .9) * on - cy * (many ? .08 + .03 * i : .045 + .015 * i) + (many ? u * (.30 * w - .22 * go) : 0);
        m[T[i]].rotation.set(px, py, many ? u * (.10 * w - .10 * go) : 0);
      }
    }
  }

  // legs last: the feet stay where they stand whatever the hips do
  const fx = sin(v.rot), fz = cos(v.rot), y0 = ground ? ground(v.x, v.z) : 0;
  for (let i = 0; i < P.legs.length; i++) {
    const L = P.legs[i], F = L.foot, ph = (C.ph + 1 - mix(L.ph, L.trot, fast) + 1) % 1, range = duty * cyc * go; let z, up = 0, pitch = 0;
    if (ph < duty) { const u = ph / duty; z = range * (.5 - u); pitch = u < .14 ? -.30 * (1 - u / .14) * go : u > .72 ? .42 * ease((u - .72) / .28) * go : 0; if (pitch > 0) up = pitch * .055; } else { const u = (ph - duty) / (1 - duty); z = range * (ease(u) - .5); up = sin(PI * Math.pow(u, .85)) * P.leg * (beast ? mix(.16, .24, fast) : .15) * act; pitch = mix(.42, -.30, ease(u)) * go; }
    const on1 = ph < duty; if (on1 && !L.on && act > .35 && on > .9) { if (!beast || i & 1) C.sink = max(C.sink, beast ? .006 : .014); if (step) step(F[0] * K, (F[2] + z) * K); } L.on = on1;
    let x = F[0] * (1 - .16 * go * (beast ? 0 : 1)), y = F[1] + up; z += F[2];
    if (beast) { if (L.n[0] === 'f') { const lift = w * .62 * P.leg + (R >= 0 ? roar * .3 * P.leg : 0); y += lift * (L.n === 'fR' ? 1.15 : .9); z += w * .22 * P.leg + hit * .50 * P.leg; pitch += -.5 * w; } else z -= .10 * w * P.leg; } else { x *= 1 + .16 * X + .15 * roar; if (L.n === 'L') z += (.34 * X + .12 * W) * P.leg; else z -= (.22 * X + .14 * W) * P.leg; if (L.n === 'R' && stomp) { y += Ws * .62 * P.leg; z += (.42 * Ws + .30 * Xs) * P.leg; pitch += -.25 * Ws; } }
    if (ground && rk > .99) { const wx = v.x + (x * fz + z * fx) * K, wz = v.z + (z * fz - x * fx) * K; y += lim((ground(wx, wz) - y0) / K, .14 * H); }
    if (R >= 0) y -= H * 1.12 * (1 - rk); if (dn) y = mix(y, F[1], dn);
    leg(P, L, x, y, z, pitch, 0);
  }
  C.roar = roar;
}
