// Ötüken - how the Kraken looks (owner 2026-12-23; its rules: src/sim/kraken.js). A great head out of the water, arms round it
// that rise, curl and dive, and arms that come up beside the ships it goes for, lean back and fall on them. The head and one
// arm are generated models (tools/make-props.py); all arms are drawn in one go and bent in the vertex shader: an arm is a
// line of growing angle, so it costs nothing on the processor but five numbers. View only.
import * as THREE from 'three';

const PI = Math.PI, sin = Math.sin, cos = Math.cos, cl = (x) => x < 0 ? 0 : x > 1 ? 1 : x, ease = (x) => { x = cl(x); return x * x * (3 - 2 * x); };
const HEAD = 3.5, DEEP = 1.5;            // size of the head model (2 units high), how much of it stays under water
const ARMS = 8, HITS = 16, MAX = ARMS + HITS;
const UP = 0.75, HOLD = 0.55, DOWN = 1.1;   // seconds: an arm comes up, lies on the ship, slides back
const mats = {}; let armGeo = null, foamGeo = null, foamMat = null;

// `lit`: a material with the model's picture, `fow`: the renderer's fog of war patch
function bodyMat(M, fow) {
  if (mats.body) return mats.body;
  const m = mats.body = new THREE.MeshStandardMaterial({ map: M.tex, roughness: .5, metalness: .05, emissive: 0xffffff, emissiveIntensity: .2 });
  m.onBeforeCompile = (sh) => {   // light from below, and the eyes glow by themselves
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'float kGlow = smoothstep(.45, .8, diffuseColor.r - diffuseColor.b) * smoothstep(.15, .3, diffuseColor.r - diffuseColor.g);\ntotalEmissiveRadiance *= diffuseColor.rgb * (1. + kGlow * 9.);');
  };
  m.customProgramCacheKey = () => 'krakenBody'; if (fow) fow(m); return m;
}
function armMat(M, fow) {
  if (mats.arm) return mats.arm;
  const m = mats.arm = new THREE.MeshStandardMaterial({ map: M.tex, roughness: .5, metalness: .03, emissive: 0xffffff, emissiveIntensity: .18 });
  // aBend: angle at the root, growth of the angle over the length, more growth towards the tip, sideways sway
  const G = `
attribute vec4 aBend;
vec3 kTan(float s){ float a = aBend.x + aBend.y * s + aBend.z * s * s, w = aBend.w * s; return normalize(vec3(sin(w), cos(a) * cos(w), sin(a) * cos(w))); }
void kFrame(float s, out vec3 p, out mat3 R){
  p = vec3(0.); float d = s / 8.; for (int i = 0; i < 8; i++) p += kTan((float(i) + .5) * d) * d;
  vec3 T = kTan(s), B = normalize(cross(vec3(1., 0., 0.), T)); R = mat3(normalize(cross(T, B)), T, B); }
`;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + G)
      .replace('#include <beginnormal_vertex>', 'vec3 kP; mat3 kR; kFrame(clamp(position.y, 0., 1.), kP, kR);\nvec3 objectNormal = kR * vec3(normal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = kP + kR * vec3(position.x, position.y - clamp(position.y, 0., 1.), position.z);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb;');
  };
  m.customProgramCacheKey = () => 'krakenArm'; if (fow) fow(m); return m;
}
// foam breaks up into patches: a few waves of different length over each other, never a regular pattern
const spots = (a, r) => cl(.5 + .6 * sin(a * 3 + r * 7 + 1.7 * sin(a * 2 + r * 11)) * cos(a * 5 - r * 9 + 2 * sin(a + r * 17)));
function foam() {
  if (foamGeo) return;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), I = x.createImageData(128, 128);
  for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) {
    const u = (i - 63.5) / 64, v = (j - 63.5) / 64, r = Math.hypot(u, v), a = Math.atan2(v, u), w = .6 + .05 * sin(a * 2 + 1) + .035 * sin(a * 3 + 4), n = .55 + .45 * spots(a, r);
    const k = .8 * Math.exp(-Math.pow((r - w) / (r < w ? .3 : .16), 2)) * n + .5 * Math.exp(-Math.pow((r - .45) / .3, 2)) * n, o = (j * 128 + i) * 4;
    I.data[o] = 236; I.data[o + 1] = 248; I.data[o + 2] = 252; I.data[o + 3] = 255 * cl(k) * cl((1 - r) * 8);
  }
  x.putImageData(I, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  foamGeo = new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2);
  foamMat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: .6, polygonOffset: true, polygonOffsetFactor: -2 });
}

// head: the head's model, arm: the arm's (its foot at y 0, straight up, length 1); null while they are on their way
// size: 1 the great one, less the young one of a player (its foam takes a little of his colour)
export function makeKraken(inner, P, head, arm, fow, size = 1, color = null) {
  P.kraken = { hits: [], slam: null, lean: 0, bob: 0, k: size, own: color != null }; inner.scale.setScalar(size); P.glb = 1;
  if (!head || !arm) return { h: 5 * size, pw: 4 * size, pd: 4 * size };
  foam();
  const K = P.kraken, b = K.body = new THREE.Mesh(head.parts.body.geo, bodyMat(head, fow)); b.scale.setScalar(HEAD); b.position.y = -DEEP; b.castShadow = b.receiveShadow = true; inner.add(b);
  if (!armGeo) { armGeo = arm.parts.body.geo.clone(); }
  const g = armGeo.clone(); K.bend = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); K.bend.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aBend', K.bend);
  const A = K.arms = new THREE.InstancedMesh(g, armMat(arm, fow), MAX); A.instanceMatrix.setUsage(THREE.DynamicDrawUsage); A.frustumCulled = false; A.count = 0; A.receiveShadow = true; inner.add(A);
  const F = K.foam = new THREE.InstancedMesh(foamGeo, color == null ? foamMat : ownFoam(color), MAX + 1); F.instanceMatrix.setUsage(THREE.DynamicDrawUsage); F.frustumCulled = false; F.count = 0; F.renderOrder = 3; inner.add(F);
  P.m = {};
  return { h: (HEAD * 2 - DEEP) * size, pw: 4.6 * size, pd: 4.6 * size };
}
const OWN = new Map();
function ownFoam(color) { let m = OWN.get(color); if (!m) { m = foamMat.clone(); m.color.set(color).lerp(new THREE.Color(0xffffff), .35); m.opacity = .85; OWN.set(color, m); } return m; }

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
// view: the entity view (its fx and game), v.root already stands at the drawn place, turned to e.rot; gt: the game's time
export function animKraken(view, v, e, dt, t, gt) {
  const K = v.P.kraken; if (!K || !K.body) return;
  const g = view.game, fx = view.fx, Q = K.k, gone = K.own ? !!e.dead : !e.live, d = gone ? Math.max(0, gt - (e.deathTime == null ? gt : e.deathTime)) : 0, sink = gone ? ease((d - .6) / 5.5) : 0;
  // hidden under the wreck, breaking the surface beside a ship, or going down again (src/sim/kraken.js: hid, upT, dnT)
  if (e.hid) { K.body.visible = K.arms.visible = K.foam.visible = false; K.under = 1; K.hits.length = 0; return; }
  if (K.under) { K.under = 0; K.body.visible = K.arms.visible = K.foam.visible = true; K.burst = 0; }
  const upQ = gone || e.upT == null ? 9 : gt - e.upT, below = gone ? 0 : e.dnT ? ease((gt - e.dnT) / 1.6) : 1 - ease((upQ - .25) / 1.5);
  if (fx && v.vis !== false && !gone && upQ < 2.2 && Math.floor(upQ * 9) !== K.burst) {   // the water boils, then it is thrown up
    K.burst = Math.floor(upQ * 9); for (let k = 0; k < 4; k++) { const a = K.burst * 1.9 + k * 1.57, r = 1.2 + ((K.burst * 7 + k * 5) % 10) * .36; fx.burst('splash', v.x + sin(a) * r, .15 + (k & 1) * .4, v.z + cos(a) * r); }
    if (K.burst === 4 && view.onSlam) view.onSlam(v.x, v.z);
  }
  const c = cos(v.rot), s = sin(v.rot), far = v.x, faz = v.z;
  // a player's own: its blow falls when its cooldown runs out, so the arms come up a second before
  if (K.own && !gone && e.state === 'attack' && e.targetId && e.cd < 1 && !(K.mine && K.mine.t > gt - .5)) K.mine = { t: gt + Math.max(.25, e.cd), ids: [e.targetId] };
  const slam = K.own ? K.mine : e.slam;
  // new arms for a blow that has just been ordered (e.slam: when it lands and on whom)
  if (slam && slam !== K.slam) {
    K.slam = slam; const ids = slam.ids, two = ids.length < 4 ? 2 : 1;
    ids.forEach((id, i) => {
      const u = g.entities.get(id); if (!u) return;
      const w = Math.atan2(u.x - v.x, u.z - v.z);
      for (let n = 0; n < two; n++) {
        const a = w + PI + (two > 1 ? (n ? 1 : -1) * 1.05 : ((i % 2) * 2 - 1) * .7), r = 1.9 + (i % 3) * .2;   // (it comes up on the Kraken's side of the ship)
        if (K.hits.length < HITS) K.hits.push({ id, ox: sin(a) * r, oz: cos(a) * r, x: u.x + sin(a) * r, z: u.z + cos(a) * r, yaw: a + PI, land: slam.t + n * .12, len: 7.4 + ((i * 7 + n * 3) % 4) * .5, seed: i * 1.7 + n, up: 0, hit: 0 });
      }
    });
  }
  let n = 0, f = 0; const B = K.bend.array;
  const arm = (x, z, y, yaw, len, wide, a0, a1, a2, sw) => {   // world place -> under the root
    const dx = x - far, dz = z - faz; _p.set((dx * c - dz * s) / Q, y, (dx * s + dz * c) / Q); _q.setFromAxisAngle(Y, yaw - v.rot); _s.set(len * wide, len, len * wide);
    K.arms.setMatrixAt(n, _m.compose(_p, _q, _s)); const o = n * 4; B[o] = a0; B[o + 1] = a1; B[o + 2] = a2; B[o + 3] = sw; n++;
  };
  const ring = (x, z, r, a) => { const dx = x - far, dz = z - faz; _p.set((dx * c - dz * s) / Q, .06 / Q, (dx * s + dz * c) / Q); _q.setFromAxisAngle(Y, a); _s.set(r, 1, r); K.foam.setMatrixAt(f++, _m.compose(_p, _q, _s)); };
  // the arms about the head: each rises out of the water, bows over and feels its way about; while it strikes they stay low
  const busy = K.hits.length ? 1 : 0; K.bob += (busy - K.bob) * Math.min(1, dt * 2.5);
  for (let i = 0; i < ARMS; i++) {
    const a = v.rot + (i + .5) / ARMS * PI * 2 + .12 * sin(t * .4 + i * 2.1), r = 3.3 + .5 * sin(i * 2.7), w = t * (.7 + .09 * (i % 3)) + i * 1.9, front = cos(a - v.rot);
    const up = (.5 + .5 * sin(w * .55)) * (1 - .55 * K.bob), len = 7.6 + 1.1 * sin(i * 3.3) - (front > .5 ? 1.9 : 0), x = v.x + sin(a) * r * Q, z = v.z + cos(a) * r * Q;
    const lim = gone ? cl(d / 1.2) : 0;   // (dying: they shoot up, then fall limp)
    arm(x, z, -.9 - (1 - up) * .8 - sink * 7 - lim * .2 - 9.5 * cl(below * 1.25 - .05 * (i % 4)), a, len, 1.12, (.2 + .2 * sin(w)) * (1 - lim) + lim * .3, (.6 + 1.1 * (1 - up) + .5 * sin(w * .8 + 1)) * (1 - lim) + lim * 1.9, (1.5 * sin(w * .6 + 2) + .5) * (1 - lim) + lim * .6, .3 * sin(w * .9 + 3) * (1 - lim));
    if (sink < .8 && below < .75) ring(x + sin(a) * .2, z + cos(a) * .2, 1.35 + .15 * sin(t * 1.4 + i), t * .12 + i * 1.7);
  }
  // the blows
  for (let i = K.hits.length - 1; i >= 0; i--) {
    const h = K.hits[i], q = gt - h.land, u = g.entities.get(h.id);
    if (q > HOLD + DOWN || q < -4) { K.hits.splice(i, 1); continue; }
    if (u && !u.dead && q < 0) { h.x = u.x + h.ox; h.z = u.z + h.oz; }
    const up = ease((q + 1) / UP), fall = cl((q + .16) / .2), back = ease((q - HOLD) / DOWN), F = fall * fall;
    if (up > 0 && !h.up) { h.up = 1; if (fx) for (let k = 0; k < 4; k++) fx.burst('splash', h.x + sin(k * 1.6) * .5, .15, h.z + cos(k * 1.6) * .5); }
    if (q >= 0 && !h.hit) {
      h.hit = 1; if (fx && v.vis !== false) for (let k = 0; k < 9; k++) { const L = .6 + k * .5; fx.burst(k === 4 ? 'debris' : 'splash', h.x + sin(h.yaw) * L + sin(k * 2.4) * .4, .25, h.z + cos(h.yaw) * L + cos(k * 2.4) * .4); }
      if (view.onSlam) view.onSlam(h.x + sin(h.yaw) * 2, h.z + cos(h.yaw) * 2);
    }
    const sway = sin(gt * 3 + h.seed) * .12 * (1 - F);
    // upright and leaning back with a curled tip, then flat across the ship, then it slides under
    arm(h.x, h.z, -7.2 * (1 - up) - .5 - back * 6.5 - sink * 6, h.yaw + sway * .4, h.len, 1.18, -.34 * (1 - F) + F * .55 + back * .3, -.55 * (1 - F) + F * 1.35, -.9 * (1 - F) - F * .35 + back * .8, sway);
    if (up > .15 && back < .7) ring(h.x, h.z, .9 + .6 * up + (q > 0 ? 1.3 * cl(q / .5) : 0), h.seed);
  }
  // the head: it rides the swell, draws back while the arms rise and thrusts forward with the blow
  const now = slam ? gt - slam.t : K.slam ? gt - K.slam.t : 9, lean = now < 0 ? -.16 * ease(now + 1) : now < .9 ? .24 * (1 - ease(now / .9)) : 0;
  K.lean += (lean - K.lean) * Math.min(1, dt * 9);
  const b = K.body; b.position.y = -DEEP + (.14 * sin(t * .8) + .05 * sin(t * 1.9)) * (1 - sink) + (now < 0 ? .5 * ease(now + 1) : now < 1 ? .5 * (1 - now) : 0) - sink * 8.5 - below * 7.5 + (upQ > .9 && upQ < 2.4 ? .9 * sin((upQ - .9) / 1.5 * PI) : 0);
  b.rotation.x = K.lean + .035 * sin(t * .7 + 1) - (gone ? .55 * ease(d / 2.4) : 0); b.rotation.z = .04 * sin(t * .55) + (gone ? .35 * ease(d / 3) * sin(d * 1.4) : 0); b.rotation.y = .05 * sin(t * .5);
  if (sink < .85) { ring(v.x, v.z, 4.4 + .18 * sin(t * 1.3), t * .05); if (gone && fx && Math.floor(d * 5) !== K.bub) { K.bub = Math.floor(d * 5); const a = K.bub * 2.4; fx.burst('splash', v.x + sin(a) * 2.2, .1, v.z + cos(a) * 2.2); } }
  K.arms.count = n; K.arms.instanceMatrix.needsUpdate = true; K.bend.needsUpdate = true; K.foam.count = f; K.foam.instanceMatrix.needsUpdate = true;
}
