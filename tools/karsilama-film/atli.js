// Ötüken - the rider of the welcome film (owner 2026-12-24: "karakter aşırı çakma duruyor, eli bile devamlı hareketsiz, saçı miğferi
// uyumlu değil", "türk kaskı takmalı, eski Türklerin miğferleri gibi"). A horse and a man, two figures of their own: the horse gallops
// by the angles of a real gallop, the man sits it - his hips go with the saddle, his feet stand in the stirrups, one hand gives with
// the reins, the other carries the lance, and arms and legs are worked out from where hands and feet must be.
import * as THREE from 'three';
import { hair, spearhead } from './esya.js';
const { sin, cos, PI, min, max, abs, sqrt, atan2, exp } = Math, TAU = 2 * PI, V3 = THREE.Vector3, mix = (a, b, t) => a + (b - a) * t;
export const HS = .95, AS = .96, SEAT = [-.04 * AS, .752, .125];   // the horse's size, the man's size on it, where he sits (horse measure)

// a value over one leap through [moment 0..1, value] ...: a smooth curve that never stops on its way
const curve = (K) => { const n = K.length, at = (i) => { const q = ((i % n) + n) % n; return [K[q][0] + Math.floor(i / n), K[q][1]]; }; return (t) => { t -= Math.floor(t); let i = n - 1; while (i >= 0 && K[i][0] > t) i--; const [x0, a] = at(i), [x1, b] = at(i + 1), h = x1 - x0, s = (t - x0) / h, m = (j) => { const p = at(j - 1), q = at(j + 1); return (q[1] - p[1]) / (q[0] - p[0]); }; const m0 = m(i) * h, m1 = m(i + 1) * h, s2 = s * s, s3 = s2 * s; return a * (2 * s3 - 3 * s2 + 1) + m0 * (s3 - 2 * s2 + s) + b * (3 * s2 - 2 * s3) + m1 * (s3 - s2); }; };
// how a leg's parts lean, from its strike (0) on: 0 straight down, + forward
const FORE = [[[0, .56], [.14, .02], [.27, -.56], [.40, -.38], [.55, .42], [.70, 1.02], [.86, 1.0]], [[0, .52], [.14, 0], [.27, -.56], [.38, -1.42], [.54, -1.22], [.70, -.40], [.86, .66]], [[0, .72], [.14, .62], [.27, -.18], [.38, -1.95], [.54, -1.85], [.70, -.85], [.86, .50]]].map(curve);
const HIND = [[[0, .88], [.13, .46], [.27, -.06], [.40, .12], [.55, .66], [.72, 1.08], [.87, 1.12]], [[0, -.22], [.13, -.62], [.27, -.96], [.40, -1.16], [.55, -1.08], [.72, -.62], [.87, -.24]], [[0, .56], [.13, .06], [.27, -.56], [.40, -1.10], [.55, -.80], [.72, .15], [.87, .72]], [[0, .85], [.13, .60], [.27, -.30], [.40, -1.75], [.55, -1.45], [.72, -.30], [.87, .62]]].map(curve);
const LEGS = [['hl', HIND, 0], ['hr', HIND, .12], ['fl', FORE, .31], ['fr', FORE, .45]];
export const FEET = ['fr3', 'fl3', 'hr4', 'hl4'], PER_ROUND = 138 / 44;   // metres in one leap: 44 of them make the film's round

export function rider(me, { horse, man, env, rig, lit, hairMat, add }) {
  const root = new THREE.Group(), HG = new THREE.Group(); HG.scale.setScalar(HS); root.add(HG);
  const rim = (m, extra, uni = '') => { m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 rp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nrp = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 rp; float coat = 0.;' + uni).replace('#include <map_fragment>', '#include <map_fragment>\n{ vec3 k = diffuseColor.rgb; float hi = max(k.r, max(k.g, k.b)), lo = min(k.r, min(k.g, k.b)), sat = (hi - lo) / (hi + .001);' + extra[0] + '}').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.; ' + (extra[1] || '')).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float e = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.); totalEmissiveRadiance += coat * e * vec3(.20, .165, .115); }'); }; return m; };
  // his white horse: the picture's own coat, a soft sheen of short hair along the edge
  const hm = rim(lit(horse, { roughness: .74 }), ['coat = smoothstep(.12, .30, hi) * (1. - smoothstep(.16, .34, sat)); diffuseColor.rgb = mix(k, k * vec3(.96, .945, .92), coat);']);
  // iron shines where it is iron: the helmet, its neck guard, the plates of his coat; not the fur
  const mm = rim(lit(man, { roughness: .8, envMap: env, envMapIntensity: .95 }), ['float grey = (1. - smoothstep(.10, .26, sat)) * smoothstep(.02, .07, hi), up = smoothstep(1.785, 1.80, rp.y), guard = smoothstep(1.60, 1.64, rp.y) * (1. - up) * step(rp.z, -.10); iron = max(up * .92, max(guard * grey * .8, grey * .62 * step(rp.y, 1.44))); fur = smoothstep(1.43, 1.47, rp.y) * smoothstep(1.66, 1.60, rp.y) * smoothstep(.02, .09, hi) * (1. - smoothstep(.22, .34, sat)) * (1. - guard) * smoothstep(.0, .05, abs(rp.y - 1.44) + abs(rp.z)); diffuseColor.rgb = mix(k, k * vec3(.50, .41, .33), fur); coat = fur * .22;'], ' float iron = 0., fur = 0.;'.replace(/^/, ''));
  { const f = mm.onBeforeCompile; mm.onBeforeCompile = (s) => { f(s); s.fragmentShader = s.fragmentShader.replace('float metalnessFactor = 0.; ', 'float metalnessFactor = iron; roughnessFactor = mix(roughnessFactor, .40, iron);'); }; }
  const H = rig(horse, hm), M = rig(man, mm); for (const q of [H.mesh, M.mesh]) q.castShadow = q.receiveShadow = true;
  HG.add(H.mesh); M.mesh.scale.setScalar(AS); M.mesh.position.set(SEAT[0], SEAT[1] - 1.25, SEAT[2]); H.b.body.add(M.mesh);   // (the horse's body bone stands at y 1.25)
  const abs3 = (fig) => { const A = {}; for (const q of fig.bones) { const a = q.a ? A[q.a] : new V3(); A[q.n] = new V3(...q.p).add(a); } return A; }, hA = abs3(horse), mA = abs3(man), b = H.b, m = M.b;
  const on = (o, bone, A, B, x, y, z) => { o.position.set(x, y, z).sub(A[bone]); B[bone].add(o); return o; };

  // ---------- the gallop: where each part leans at rest, so that a wanted lean becomes a turn of its bone
  const END = { hl: [.155, 0, -.13], hr: [-.18, .04, -.40], fl: [.155, .24, .44], fr: [-.17, .24, .12] };
  const legs = LEGS.map(([n, K, o]) => { const P = K.map((_, i) => hA[n + (i + 1)]).concat([new V3(...END[n])]), rest = K.map((_, i) => atan2(P[i + 1].z - P[i].z, P[i].y - P[i + 1].y)), L = K.map((_, i) => Math.hypot(P[i + 1].z - P[i].z, P[i].y - P[i + 1].y)); return { n, K, o, rest, L, top: P[0].y }; });
  // the horse's height over the ground: what the standing legs ask for, made soft, and the moment in the air after the last foreleg
  const NL = 128, need = Array.from({ length: NL }, (_, i) => max(...legs.map((l) => l.K.reduce((s, k, j) => s + l.L[j] * cos(k(i / NL - l.o)), 0) - l.top))), rise = need.map((_, i) => { let s = 0, w = 0; for (let j = -24; j <= 24; j++) { const e = exp(-j * j / 90); s += e * need[(i + j + NL) % NL]; w += e; } return (s / w - .015 + .022 * cos(TAU * (i / NL - .86))) * HS; });
  const lift = (p) => { let t = p / TAU; t = (t - Math.floor(t)) * NL; const i = Math.floor(t), f = t - i; return mix(rise[i % NL], rise[(i + 1) % NL], f); };

  // ---------- two bones that reach: up, lo and what hangs on them go to `to`, bent towards `pole` (all in the world)
  const mW = new THREE.Matrix4(), mR = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), vX = new V3(), vY = new V3(), vZ = new V3(), U0 = new V3(), kn = new V3(), D = new V3(), pp = new V3();
  const frame = (M4, x, n) => { vX.copy(x).normalize(); vY.copy(n).addScaledVector(vX, -n.dot(vX)).normalize(); vZ.crossVectors(vX, vY); return M4.makeBasis(vX, vY, vZ); };
  const turnTo = (bone, restDir, restN, dir, n) => { frame(mR, restDir, restN); q1.setFromRotationMatrix(mR).invert(); frame(mW, dir, n); q2.setFromRotationMatrix(mW).multiply(q1); bone.parent.getWorldQuaternion(q1).invert(); bone.quaternion.copy(q1.multiply(q2)); bone.updateWorldMatrix(false, true); };
  const LIMB = ([u, l, e]) => { const A = mA[u], B = mA[l], C = mA[e]; return { u: m[u], l: m[l], e: m[e], d1: B.clone().sub(A), d2: C.clone().sub(B), n: C.clone().sub(A).cross(B.clone().sub(A)) }; };
  const limbs = { aL: LIMB(['armL', 'foreL', 'handL']), aR: LIMB(['armR', 'foreR', 'handR']), lL: LIMB(['legL', 'shinL', 'footL']), lR: LIMB(['legR', 'shinR', 'footR']) }, nn = new V3(), W2 = HS * AS;
  function reach(k, to, pole, endQ) {
    k.u.parent.updateWorldMatrix(true, false); U0.copy(k.u.position).applyMatrix4(k.u.parent.matrixWorld); const a = k.d1.length() * W2, c = k.d2.length() * W2; D.subVectors(to, U0); const d = min(D.length(), (a + c) * .996); D.normalize();
    pp.copy(pole).addScaledVector(D, -pole.dot(D)).normalize(); const x = (a * a - c * c + d * d) / (2 * d), h = sqrt(max(1e-6, a * a - x * x)); kn.copy(U0).addScaledVector(D, x).addScaledVector(pp, h); nn.crossVectors(D, pp);
    turnTo(k.u, k.d1, k.n, vA.subVectors(kn, U0), nn); vA.copy(U0).addScaledVector(D, d).sub(kn); turnTo(k.l, k.d2, k.n, vA, nn);
    if (endQ) { k.l.getWorldQuaternion(q1).invert(); k.e.quaternion.copy(q1.multiply(endQ)); k.e.updateWorldMatrix(false, true); }
  }
  const vA = new V3(), T1 = new V3(), pol = new V3(), eq = new THREE.Quaternion(), eu = new THREE.Euler(), hq = new THREE.Quaternion();

  // ---------- the lance: carried upright, its foot near the stirrup; own shaft, own iron, tuğ and banner
  const lance = new THREE.Group(); lance.scale.setScalar(1 / HS); HG.add(lance);
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a2a16, roughness: .62, envMap: env, envMapIntensity: .35 }), gold = new THREE.MeshStandardMaterial({ color: 0xb98a3c, metalness: .95, roughness: .34, envMap: env, envMapIntensity: 1.35 }), hide = new THREE.MeshStandardMaterial({ color: 0x3a2114, roughness: .78 });
  const put = (g, mt, to, x = 0, y = 0, z = 0) => { const o = add(g, mt, to); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
  put(new THREE.CylinderGeometry(.0145, .0175, 2.62, 20), wood, lance, 0, -.06, 0); put(new THREE.CylinderGeometry(.0185, .0185, .20, 20), hide, lance); for (const y of [-.105, .105, 1.17]) put(new THREE.CylinderGeometry(.0205, .0205, .016, 20), gold, lance, 0, y, 0); put(new THREE.ConeGeometry(.02, .12, 16).rotateX(PI), gold, lance, 0, -1.42, 0);
  { const s = spearhead(env); s.scale.setScalar(1.3); s.position.y = 1.25; lance.add(s); }
  for (const [y, n, c0, c1, d] of [[1.165, 260, [.016, .012, .010], [.10, .07, .05], 1.85], [1.06, 200, [.10, .010, .008], [.36, .05, .035], 1.95]]) { const t = hair(hairMat, n, { size: .42, thick: .30, droop: d, c0, c1, seed: 61 + n, roots: 'vec3(cos(B1 * 6.283) * .013, 0., sin(B1 * 6.283) * .013)', out: .05 }); t.position.y = y; lance.add(t); }

  // ---------- the helmet's spike with its horsehair tuğ
  { const g = new THREE.Group(); on(g, 'skull', mA, m, .04, 1.965, -.155); g.rotation.x = -.05; put(new THREE.LatheGeometry([[.030, -.012], [.024, .004], [.011, .018], [.009, .060], [.015, .066], [.015, .074], [.007, .080], [.005, .125], [0, .132]].map(([x, y]) => new THREE.Vector2(x, y)), 28), gold, g);
    const t = hair(hairMat, 300, { size: .25, thick: .20, lift: .20, droop: 1.05, c0: [.09, .008, .006], c1: [.42, .045, .028], sheen: [.44, .14, .08], seed: 21, roots: 'vec3(cos(B1 * 6.283) * .010, .006 * B2, sin(B1 * 6.283) * .010)', out: .03 }); t.position.y = .068; g.add(t); }
  // ---------- his hair: long braids from under the neck guard, as on the stone figures of the Göktürks
  const KN = 30, BR = [[-.075, 1.605, -.345, 1.0], [.155, 1.605, -.345, .94], [.04, 1.60, -.375, 1.1]], locks = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshStandardMaterial({ color: 0x17100c, roughness: .46, envMap: env, envMapIntensity: .5 }), BR.length * KN * 2), ties = BR.map(() => { const g = new THREE.Group(); put(new THREE.CylinderGeometry(.0135, .0125, .040, 14), new THREE.MeshStandardMaterial({ color: 0x8c1a14, roughness: .8 }), g); put(new THREE.SphereGeometry(.0145, 14, 10), gold, g, 0, -.026, 0); m.chest.add(g); return g; });
  locks.castShadow = locks.receiveShadow = true; locks.frustumCulled = false; m.chest.add(locks); const o3 = new THREE.Object3D(), pr = new V3(), at = new V3(), dn = new V3(0, -1, 0);
  function braids(T, p, dash) {
    let i = 0; BR.forEach(([x, y, z, len], j) => { pr.set(x, y + .02, z + .02); for (let k = 0; k < KN; k++) { const s = (k + 1) / KN, L = .60 * len * s, lag = p - TAU * (.20 + .34 * s) - j * .5, out = .098 * Math.min(1, s * 2.4) ** 1.5, fly = s * s * (.050 + .055 * sin(lag) + .05 * dash);
        at.set(x + s * s * (.030 * sin(lag * .5 + j * 2) + .022 * sin(T * 2.3 + j)) + (x - .04) * .25 * s, y - L * (1 - .25 * s * (.2 + dash * .3)) + .018 * s * sin(lag + .8), z - out - fly).sub(mA.chest); at.z = min(at.z, -.215 - mA.chest.z - .03); pr.sub(at).normalize();
        const r = .0205 * (1 - .28 * s) * (.93 + .07 * sin(k * 2.4)); for (const q of [-1, 1]) { o3.position.copy(at); o3.position.x += q * r * .52; o3.quaternion.setFromUnitVectors(dn, vA.copy(pr).negate()); o3.rotateZ(q * (.62)); o3.scale.set(r * .74, r * 1.18, r * .80); if ((k + (q > 0 ? 1 : 0)) % 2) o3.scale.multiplyScalar(1.06); o3.updateMatrix(); locks.setMatrixAt(i++, o3.matrix); } pr.copy(at); }
      ties[j].position.copy(pr).y -= .014; });
    locks.instanceMatrix.needsUpdate = true; }

  // ---------- the tied tail lets its long hair go from the knot; a little loose hair along the crest
  const tail = hair(hairMat, 520, { size: .80, thick: .42, droop: 1.15, lift: 0, c0: [.20, .185, .165], c1: [.66, .63, .58], sheen: [.42, .36, .26], seed: 7, roots: 'vec3((B1 - .5) * .07, (B2 - .5) * .06, 0.)', out: .06 }); on(tail, 'tail2', hA, b, 0, 1.0, -1.225);
  const mane = [0, 1, 2, 3, 4, 5].map((i) => { const k = i / 5, y = mix(1.60, 1.95, k), z = mix(.36, .86, k); return on(hair(hairMat, 90, { size: .23, thick: .36, droop: .8, lift: .06, c0: [.36, .335, .30], c1: [.74, .71, .66], sheen: [.40, .34, .25], seed: 80 + i, roots: `vec3((B1 - .5) * .035, (B2 - .5) * ${(.07 * .7).toFixed(3)}, (B2 - .5) * .10)` }), i < 3 ? 'neck' : 'neck2', hA, b, 0, y + .012, z); });
  // ---------- the reins from his fist down to the leather on the neck
  const RN = 14, strap = [-1, 1].map((s) => { const g = new THREE.BufferGeometry(), P = new Float32Array((RN + 1) * 2 * 3), I = []; for (let i = 0; i < RN; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I); const o = add(g, new THREE.MeshStandardMaterial({ color: 0x3b2013, roughness: .66, side: THREE.DoubleSide }), HG); o.frustumCulled = false; o.castShadow = true; return { o, g, P, s }; });

  const inv = new THREE.Matrix4(), sL = [new V3(-.05, -.01, .085), new V3(.03, .085, .085)];   // where a shaft or a strap lies in the fist, from the wrist
  function move({ T, p, dash }) {
    const c = (o) => cos(p - TAU * o), t = p / TAU, bp = .058 * c(.50) + .012 * dash, rp = -.075 * c(.95), R = (n, x = 0, y = 0, z = 0) => b[n].rotation.set(x, y, z), Q = (n, x = 0, y = 0, z = 0) => m[n].rotation.set(x, y, z);
    R('body', bp, .012 * sin(T * .7), .014 * c(.22)); b.body.position.set(0, hA.body.y, .030 * c(.30)); R('rump', rp, 0, .010 * c(.1));
    for (const l of legs) { let sum = bp + (l.n[0] === 'h' ? rp : 0); l.K.forEach((k, i) => { const want = l.rest[i] - k(t - l.o); b[l.n + (i + 1)].rotation.x = want - sum; sum = want; }); }
    R('neck', .085 * c(.56) + .03 * dash - .6 * bp, .025 * sin(T * .9)); R('neck2', .055 * c(.62) + .04 * dash, .02 * sin(T * .9 - .4)); R('head', -.075 * c(.60) - .02 * dash + .03 * sin(T * .8), .05 * sin(T * .53));
    R('tail1', .14 * c(.30) - .12 + .05 * sin(T * 2.1), .10 * sin(T * 1.7)); R('tail2', -.06 + .20 * c(.48) + .06 * sin(T * 2.9 + 1), .14 * sin(T * 1.9 + 1)); R('stirL', .05 * c(.3), 0, 0); R('stirR', .05 * c(.36), 0, 0); b.stirL.position.y = b.stirL.userData.p.y + .045; b.stirR.position.y = b.stirR.userData.p.y + .045;

    // the seat: he rolls with the saddle and rises a little out of it when the horse stretches; the head keeps still
    const seat = .016 + .020 * c(.80) + .035 * dash, lean = .13 + .20 * dash, hx = -.45 * bp + .075 * c(.34), sx = lean * .5 - .06 * c(.42) - .3 * bp, cx = lean * .5 - .055 * c(.50);
    m.hip.position.copy(m.hip.userData.p); m.hip.position.y += seat; m.hip.position.z += .018 * c(.52) - .02 * dash; Q('hip', hx, .015 * sin(T * .8), -.012 * c(.22)); Q('spine', sx, .02 * sin(T * .8), .012 * c(.3)); Q('chest', cx, .035 * sin(T * .62) + .02 * c(.2), .010 * sin(T * .9));
    const up = bp + hx + sx + cx, look = .20 * sin(T * .41) + .10; Q('neck', -up * .42 + .02 * c(.62), look * .4, 0); Q('skull', -up * .46 + .05 + .022 * c(.68), look * .6, .025 * sin(T * .5));
    for (const [n, s] of [['skirtL', 1], ['skirtR', -1]]) Q(n, .62 + .16 * c(.42) + .08 * sin(T * 3.1 + s) + .12 * dash, 0, s * (.30 + .05 * c(.5)));
    root.updateMatrixWorld(true);

    // feet in the stirrups, knees along the saddle
    H.mesh.getWorldQuaternion(hq); b.body.getWorldQuaternion(eq);
    for (const [k, s, st] of [[limbs.lL, 1, 'stirL'], [limbs.lR, -1, 'stirR']]) { T1.set(s * .405, .865, .085).sub(hA[st]).applyMatrix4(b[st].matrixWorld); pol.set(s * .62, .12, 1).applyQuaternion(eq); q3.copy(eq).multiply(q4.setFromEuler(eu.set(-.10 + .05 * c(.62), s > 0 ? -.22 : .05, 0))); reach(k, T1, pol, q3); }
    // the left fist holds the reins low over the pommel and gives as the neck reaches out
    T1.set(.135 + .008 * sin(T * 1.3), 1.785 + .020 * c(.70) + .012 * sin(T * 2.1), .250 + .050 * c(.58) + .035 * dash).sub(hA.body).applyMatrix4(b.body.matrixWorld); pol.set(.75, -.8, -.55).applyQuaternion(eq); q3.copy(eq).multiply(q4.setFromEuler(eu.set(.10 + .16 * c(.62), -.10, .10 * sin(T * 1.7) + .05 * c(.4)))); reach(limbs.aL, T1, pol, q3);
    // the lance floats above the horse's leaps: it follows late and leans out a little; the right hand goes where the shaft is
    const bob = lift(p), late = .5 * lift(p - TAU * .10) + .5 * lift(p - TAU * .20); lance.position.set(-.405 + .012 * sin(T * 1.1), 2.075 + (late - bob) / HS * .75 + .010 * c(.9) + .02 * dash, .465 + .020 * c(.45) + .05 * dash); lance.rotation.set(.105 + .030 * c(.55) + .07 * dash + .012 * sin(T * 1.6), 0, .045 + .020 * sin(T * 1.1) + .016 * c(.35)); lance.updateMatrixWorld(true);
    lance.getWorldQuaternion(q3).multiply(q4.setFromEuler(eu.set(-.04, -.10, .02))); T1.copy(sL[1]).multiplyScalar(-W2).applyQuaternion(q3); vB.setFromMatrixPosition(lance.matrixWorld).add(T1); pol.set(-.85, -.62, -.30).applyQuaternion(eq); reach(limbs.aR, vB, pol, q3);

    // the straps: from the left fist to where the leather lies on each side of the neck
    inv.copy(HG.matrixWorld).invert(); vC.copy(sL[0]).applyMatrix4(m.handL.matrixWorld).applyMatrix4(inv);
    for (const { g, P, s } of strap) { vB.set(s * .115, 1.575, .27).sub(hA.body).applyMatrix4(b.body.matrixWorld).applyMatrix4(inv); for (let i = 0; i <= RN; i++) { const k = i / RN, sag = -.035 * 4 * k * (1 - k) * (1 + .5 * c(.75)), x = mix(vC.x, vB.x, k), y = mix(vC.y, vB.y, k) + sag, z = mix(vC.z, vB.z, k) + .04 * 4 * k * (1 - k); P.set([x - .004 * s, y, z - .011, x + .004 * s, y, z + .011], i * 6); } g.attributes.position.needsUpdate = true; g.computeVertexNormals(); }
    braids(T, p, dash);
  }
  const vB = new V3(), vC = new V3(), q3 = new THREE.Quaternion(), q4 = new THREE.Quaternion();
  return { root, H, M, lance, lift, move, skeletons: [H.mesh.skeleton, M.mesh.skeleton], feet: FEET.map((n) => H.b[n]) };
}
