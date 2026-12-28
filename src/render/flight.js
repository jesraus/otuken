// Ötüken - the flying titans (owner 2026-12-23: "özellikle uçan modellerde vücut uçuyormuş gibi değil"). One skin over a
// skeleton (tools/make-flyers.py), so shoulders, neck and tail bend instead of turning like the parts of a puppet. View
// only: the simulation still has them on the ground.
// What makes a heavy body look airborne: it hangs from its wings when it stands (chest up, legs and tail down, great slow
// strokes) and lies flat when it travels (legs tucked, neck out, a few strokes and then a glide); it rises while the wings
// go down and sinks while they come up; it leans into a turn and the tail follows later; the head stays steady.
import * as THREE from 'three';
import { LOD, withLod, useLod } from './lod.js';

const PI = Math.PI, sin = Math.sin, cos = Math.cos, max = Math.max, min = Math.min;
const cl = (x) => x < 0 ? 0 : x > 1 ? 1 : x, ease = (x) => { x = cl(x); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k;

const FLY_GEO = new WeakMap();
// the bones of a model under g; the skin takes the picture and the owner's colour from `material`
export function makeFlyer(g, P, M, material) {
  const m = P.m = {}, list = []; let root = null;
  for (const q of M.bones) {
    const b = m[q.n] = new THREE.Bone(); b.position.set(q.p[0], q.p[1], q.p[2]); list.push(b);
    if (q.a) m[q.a].add(b); else root = b;
  }
  const src = M.parts.body.geo, L = withLod(src, 0.48, 0.26);
  let geo = src;
  if (L) {
    geo = FLY_GEO.get(src);
    if (!geo) {
      geo = new THREE.BufferGeometry();
      for (const k in src.attributes) geo.setAttribute(k, src.attributes[k]);
      geo.setIndex(L.index); geo.boundingSphere = src.boundingSphere; geo.boundingBox = src.boundingBox;
      geo.setDrawRange(0, L.full);
      FLY_GEO.set(src, geo);
    }
  }
  const mesh = new THREE.SkinnedMesh(geo, material);
  if (L) {
    useLod(mesh, L);
    mesh.onBeforeRender = () => {
      const far = LOD.low || (L.r * LOD.px < LOD.near * 2.2);
      mesh.userData.far = far;
      geo.setDrawRange(far ? L.visStart : 0, far ? L.vis : L.full);
    };
  }
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  mesh.add(root); g.add(mesh); mesh.bind(new THREE.Skeleton(list));
  P.skin = 1; P.fly = 1; P.kind = M.kind; P.y0 = root.position.y;
  const run = (re) => M.bones.map(q => q.n).filter(n => re.test(n));
  P.tail = run(/^t\d+$/); P.neck = [];
  for (const s of ['', 'a', 'b', 'c', 'd', 'e']) if (m['head' + s]) P.neck.push({ n: run(new RegExp('^n\\d+' + s + '$')), head: m['head' + s], jaw: m['jaw' + s] });
}

// t: clock, q: seconds since the last blow, left: seconds until the next one (9: no fight), sp: how fast the drawn body
// moves, yaw: how fast it turns, on: 1 alive .. 0 dead. Returns how high above its resting height the body is.
export function animFlyer(v, P, t, dt, q, left, sp, yaw, on) {
  const m = P.m, bird = P.kind === 'bird', S = (P.big || 1) / 3.5, k = (r) => 1 - Math.exp(-r * dt);
  const F = v.F || (v.F = { go: 0, sp: 0, acc: 0, bank: 0, low: 0, ph: (v.phase || 0) * 3, beat: 1, alt: 0, y: new Float32Array(10) });
  const a0 = dt > 0 ? (sp - F.sp) / dt : 0; F.sp += (sp - F.sp) * k(6); F.acc += (max(-9, min(9, a0 * .35)) - F.acc) * k(2.5);
  F.go += (ease((F.sp - .3) / 2.4) - F.go) * k(1.9);
  const go = F.go, hang = 1 - go, fight = left < 8 ? 1 : 0;
  // strokes: always when it stands or climbs, in bouts when it travels
  const bout = ease((sin(t * (bird ? .95 : .8) + (v.phase || 0) * 5) + .55) / .5), want = max(bout, 1 - ease((go - .55) / .3), fight, cl(Math.abs(yaw) * .7), cl(F.acc * .25));
  F.beat += (mix(.1, 1, want) - F.beat) * k(2.2); const B = F.beat * on;
  F.ph = (F.ph + dt * mix(bird ? 5.4 : 4.5, bird ? 4.4 : 3.7, go) / Math.sqrt(max(.6, S))) % (PI * 200);
  const p = F.ph + .28 * cos(F.ph), a = sin(p), b = sin(p - .75), c = sin(p - 1.45), up = max(0, cos(p)) * B, dn = max(0, -cos(p)) * B, limp = 1 - on;   // (the way down is quicker than the way up)
  const wind = fight && q > .55 ? ease(1 - left / .6) : 0, hit = q >= 0 && q < .95 ? (q < .1 ? q / .1 : q < .5 ? 1 : ease(1 - (q - .5) / .45)) : 0;
  // turning: the chest leans first, what hangs behind it comes later
  F.bank += (max(-.62, min(.62, -yaw * mix(.22, .5, go))) - F.bank) * k(3.2); F.low += (F.bank - F.low) * k(2);
  let y = max(-2.2, min(2.2, yaw)); for (let i = 0; i < 10; i++) { F.y[i] += (y - F.y[i]) * k(i ? 5 : 7); y = F.y[i]; }

  const A = mix(.62, .46, go) * B, dih = mix(.12, .16, go) + (1 - B) * .1, quiver = .012 * sin(t * 8.3) * (1 - B), claps = bird ? 1 : .35;
  const wz = dih + A * a + wind * .55 * claps - hit * .8 * claps + limp * .9, wy = -.12 * up - hit * .4 * claps, wx = .2 * dn - .24 * up;
  const xz = -.04 + A * .5 * b - up * .42 + quiver - limp * .9, xy = up * .4 - hit * .2 * claps + limp * .5, yz = (1 - B) * .16 + A * .55 * c - up * .3 - limp * .7, yy = up * .34 + limp * .4;
  m.wL.rotation.set(wx, wy, wz); m.wR.rotation.set(wx, -wy, -wz); m.xL.rotation.set(0, xy, xz); m.xR.rotation.set(0, -xy, -xz);
  if (m.yL) { m.yL.rotation.set(-.1 * dn, yy, yz); m.yR.rotation.set(-.1 * dn, -yy, -yz); }

  const pitch = (mix(bird ? -.62 : -.5, .05, go) + max(-.3, min(.22, F.acc * .06)) - .05 * cos(p) * B - wind * (bird ? .25 : .12) + hit * (bird ? .1 : .14)) * on;
  const ch = m.chest; ch.rotation.set(pitch, 0, F.bank * on); ch.position.z = (hit * .14 - wind * .1) * on;
  if (m.hip) m.hip.rotation.set((-pitch * .22 + .05 * sin(p - 1.1) * B) * on, -F.y[1] * .1, (F.low - F.bank) * .6);
  // the neck: an S when it hangs, stretched out when it travels; it takes up the rise and fall so the head stays steady
  const bob = -sin(p - .55) * B;
  for (let h = 0; h < P.neck.length; h++) {
    const N = P.neck[h], n = N.n.length, o = h * 1.9, w = P.neck.length > 1 ? .7 : 1; let sum = pitch, late = max(0, min(1, hit * 1.3 - h * .15));
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) : 0;
      const x = (hang * mix(-.42, .3, u) * w + bob * .07 * (1 - 2 * u) - wind * mix(.32, -.12, u) + late * mix(.34, -.02, u) + .035 * sin(t * 1.1 + o - i * .7)) * on + limp * .2;
      m[N.n[i]].rotation.set(x, (F.y[0] * .13 + .07 * sin(t * .62 + o - i * .4)) * on, 0); sum += x;
    }
    N.head.rotation.set((mix(.06, .16, hang) - sum) * .85 * on + wind * .1 - late * .1 + .03 * sin(t * 1.3 + o), (F.y[0] * .1 + .1 * sin(t * .47 + o)) * on, -F.bank * .5 * on);
    if (N.jaw) N.jaw.rotation.x = .04 + .04 * sin(t * .9 + o) + (bird ? .3 : .55) * late + limp * .3;
  }
  // the tail: hangs and curls up again at its end, streams out in flight, swings out late in a turn
  F.tph = ((F.tph || 0) + dt * mix(1, 1.8, go)) % (PI * 200);
  const T = P.tail, tn = T.length;
  for (let i = 0; i < tn; i++) {
    const u = tn > 1 ? i / (tn - 1) : 1;
    m[T[i]].rotation.set((-pitch * mix(-.1, .62, u) * 2 / max(2, tn) * 1.6 + (bird ? .05 : .075) * sin(p - 1.3 - i * .75) * B + .03 * sin(t * 1.05 - i * .6)) * on - limp * .1,
      (-F.y[min(9, i + 2)] * .85 / max(3, tn) + (bird ? .015 : mix(.09, .05, go)) * sin(F.tph - i * .62)) * on, bird ? (F.low - F.bank) * .4 : 0);
  }
  // legs: tucked along the belly on the way, hanging under it when it stands in the air, claws first when a bird strikes
  const l = hang * on + limp * .7, sw = .07 * sin(p - 1.6) * B;
  for (const [n, d, ph] of LEGS) if (m[n]) m[n].rotation.set(-(bird ? .95 : d) * l - (bird ? hit * .55 : 0) - sw + .04 * sin(t * 1.2 + ph) * hang, 0, 0);

  F.alt += ((B - .55) * .5 - F.alt) * k(.9);
  return (bob * mix(.24, .15, go) + F.alt * go) * S - hit * (bird ? .1 : .45);
}
const LEGS = [['fL', .75, 0], ['fR', .75, .9], ['hL', .95, 1.7], ['hR', .95, 2.6]];
