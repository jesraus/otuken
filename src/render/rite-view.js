// Ötüken - the ritual at the titan gate, seen (owner 2026-12-23: "ritüellerini ... 1 dakika boyunca yapabildikten sonra
// titan çıkabilmeli"). View only: it reads ritual / ritualMax of the gate (src/sim/rites.js) and nothing else. A ring of
// signs on the grass lights up one after the other as the minute runs, light rises out of the pit, flames, embers and
// smoke grow with it; when the holy man is driven off the fires sink and the signs go out one by one. Two draws for a gate that has a
// ritual, none for the others.
import * as THREE from 'three';

const SIGNS = 24, SEG = 72, R0 = 2.12, R1 = 2.74, MOTES = 46, PI2 = Math.PI * 2;
const lin = (h) => { const c = new THREE.Color().setHex(h); return new THREE.Vector3(c.r, c.g, c.b); };
const TINT = { turk: lin(0x35d8d0), bizans: lin(0xffb845), cin: lin(0x6fe08a), sasani: lin(0xff7a2a), viking: lin(0x86c8ff) };
// the signs of a people as strokes in a unit square (x right, y up): x0,y0,x1,y1, ... The Turks' are letters of the Orkhon stones,
// the Vikings' the elder runes, the Chinese ones the eight trigrams; letters for Byzantium, suns and flames for Persia
const S = {
  turk: ['.5,0,.5,1,.5,1,.15,.7,.5,1,.85,.7', '.25,0,.25,1,.25,1,.75,.72,.25,.55,.75,.28', '.5,0,.5,1,.15,.62,.5,.36,.5,.36,.85,.62', '.2,0,.2,1,.8,0,.8,1,.2,.62,.8,.38', '.2,1,.5,.5,.5,.5,.2,0,.5,.5,.85,.5', '.3,0,.3,1,.3,1,.75,.8', '.2,0,.5,1,.5,1,.8,0,.33,.42,.67,.42', '.7,0,.7,1,.7,.7,.25,.4', '.5,0,.5,1,.2,.8,.8,.55,.2,.5,.8,.25', '.2,.2,.5,.9,.5,.9,.8,.2,.8,.2,.2,.2'],
  viking: ['.3,0,.3,1,.3,1,.8,.75,.3,.7,.8,.45', '.3,0,.3,1,.3,1,.75,.75,.75,.75,.3,.5,.3,.5,.75,0', '.5,0,.5,1,.5,1,.15,.7,.5,1,.85,.7', '.2,0,.2,1,.8,0,.8,1,.2,.65,.8,.35', '.5,0,.5,1,.2,.62,.8,.38', '.7,1,.3,.5,.3,.5,.7,0', '.2,0,.8,1,.2,1,.8,0', '.3,0,.3,1,.3,.75,.75,.5,.75,.5,.3,.25', '.7,1,.3,.65,.3,.65,.7,.4,.7,.4,.3,0'],
  cin: ['.15,.8,.85,.8,.15,.5,.85,.5,.15,.2,.85,.2', '.15,.8,.42,.8,.58,.8,.85,.8,.15,.5,.42,.5,.58,.5,.85,.5,.15,.2,.42,.2,.58,.2,.85,.2', '.15,.8,.42,.8,.58,.8,.85,.8,.15,.5,.85,.5,.15,.2,.42,.2,.58,.2,.85,.2', '.15,.8,.85,.8,.15,.5,.42,.5,.58,.5,.85,.5,.15,.2,.85,.2', '.15,.8,.42,.8,.58,.8,.85,.8,.15,.5,.42,.5,.58,.5,.85,.5,.15,.2,.85,.2', '.15,.8,.85,.8,.15,.5,.42,.5,.58,.5,.85,.5,.15,.2,.42,.2,.58,.2,.85,.2', '.15,.8,.42,.8,.58,.8,.85,.8,.15,.5,.85,.5,.15,.2,.85,.2', '.15,.8,.85,.8,.15,.5,.85,.5,.15,.2,.42,.2,.58,.2,.85,.2'],
  bizans: ['.15,0,.5,1,.5,1,.85,0,.3,.4,.7,.4', '.2,0,.2,1,.2,1,.8,1,.8,1,.8,0', '.2,1,.75,1,.2,0,.75,0,.2,1,.55,.5,.55,.5,.2,0', '.5,0,.5,1,.2,1,.2,.5,.2,.5,.8,.5,.8,.5,.8,1', '.15,0,.5,1,.5,1,.85,0', '.15,0,.5,1,.5,1,.85,0,.85,0,.15,0', '.25,0,.25,1,.25,1,.8,1', '.2,.9,.8,.9,.32,.5,.68,.5,.2,.1,.8,.1'],
  sasani: ['.5,.3,.5,.7,.3,.5,.7,.5,.5,.85,.5,1,.5,0,.5,.15,0,.5,.15,.5,.85,.5,1,.5,.2,.2,.3,.3,.7,.7,.8,.8,.2,.8,.3,.7,.7,.3,.8,.2', '.5,1,.25,.5,.25,.5,.5,0,.5,0,.75,.5,.75,.5,.5,1,.5,.6,.5,.2', '.2,0,.8,0,.35,0,.35,.4,.65,0,.65,.4,.2,.4,.8,.4,.5,1,.35,.6,.5,1,.65,.6', '.15,.7,.5,.3,.5,.3,.85,.7,.15,.4,.5,0,.5,0,.85,.4', '.5,0,.5,1,.2,.8,.8,.8,.2,.8,.2,.55,.8,.8,.8,.55'],
};
const PICS = new Map();
function signs(civ) {
  let t = PICS.get(civ); if (t) return t;
  const n = 64, cv = document.createElement('canvas'); cv.width = SIGNS * n; cv.height = n; const g = cv.getContext('2d'), L = S[civ];
  g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, n); g.lineCap = 'round';
  for (const [w, c] of [[17, '#3a3a3a'], [7, '#fff']]) {   // (a soft glow under a sharp stroke)
    g.strokeStyle = c; g.lineWidth = w; g.beginPath();
    for (let i = 0; i < SIGNS; i++) { const p = L[(i * 7) % L.length].split(',').map(Number), X = (x) => i * n + 14 + x * (n - 28), Y = (y) => n - 10 - y * (n - 20); for (let k = 0; k < p.length; k += 4) { g.moveTo(X(p[k]), Y(p[k + 1])); g.lineTo(X(p[k + 2]), Y(p[k + 3])); } }
    g.stroke();
  }
  t = new THREE.CanvasTexture(cv); t.anisotropy = 4; PICS.set(civ, t); return t;
}
const RV = 'attribute vec3 aU; varying vec3 vU; void main(){ vU = aU; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
// aU: along the ring 0..1, across it 0..1, kind (0 ring, 1 the light in the pit, 2 the light standing over it)
const RF = `uniform sampler2D uS; uniform vec3 uC; uniform float uT, uP, uA; varying vec3 vU;
void main(){
  vec3 add = vec3(0.0); float cov = 0.0;
  if (vU.z < 0.5) {
    float n = ${SIGNS}.0, i = floor(vU.x * n), at = (i + 0.5) / n, lit = smoothstep(at - 0.03, at + 0.01, uP), now = smoothstep(0.06, 0.0, abs(uP - at)) * step(uP, 0.999);
    float s = texture2D(uS, vec2(vU.x, clamp((vU.y - 0.16) / 0.68, 0.0, 1.0))).r * step(0.16, vU.y) * step(vU.y, 0.84);
    float rim = smoothstep(0.045, 0.0, abs(vU.y - 0.07)) + smoothstep(0.045, 0.0, abs(vU.y - 0.93)), done = smoothstep(vU.x - 0.01, vU.x + 0.01, uP);
    float beat = 0.82 + 0.18 * sin(uT * 2.6 + i * 1.3) + step(0.999, uP) * 0.35 * sin(uT * 4.0);
    cov = (s * 0.55 + rim * 0.35 * done) * uA; add = uC * (s * (0.10 + 1.25 * lit * beat + 1.2 * now) + rim * (0.05 + 0.75 * done)) * uA;
  } else if (vU.z < 1.5) { float r = vU.y; add = uC * uA * uP * (1.15 * smoothstep(1.0, 0.0, r) + 0.35 * smoothstep(0.35, 0.0, abs(r - fract(uT * 0.35)) )) * (0.8 + 0.2 * sin(uT * 7.0)); }
  else { float h = vU.y, f = 0.6 + 0.4 * sin(vU.x * 37.7 + uT * 1.7) * sin(vU.x * 18.85 - uT * 1.1); add = uC * uA * pow(1.0 - h, 1.7) * f * 0.42 * uP * uP; }
  gl_FragColor = vec4(linearToOutputTexel(vec4(uC * 0.10, 1.0)).rgb * cov + add, cov);
}`;
// motes: aS seed 0..1, kind (0 flame of a bowl, 1 ember, 2 smoke), side, second seed
const MV = `attribute vec4 aS; uniform float uT, uP, uA; varying vec2 vQ; varying vec3 vK;
void main(){
  float k = aS.y, sp = k < 0.5 ? 1.5 : k < 1.5 ? 0.42 : 0.20, q = fract(uT * sp + aS.x), z = aS.w * 6.2832; vec3 p; float s, on = step(aS.w * 0.92, uP);
  if (k < 0.5) { p = vec3(aS.z * 0.83, 0.80 + q * (0.45 + 0.75 * uP), 1.44) + vec3(sin(z + uT * 5.0) * 0.06, 0.0, cos(z + uT * 4.0) * 0.06) * (0.4 + q); s = (0.17 + 0.20 * uP) * (1.0 - q * 0.75); on = 1.0; }
  else if (k < 1.5) { float r = 0.75 * sqrt(aS.w); p = vec3(cos(z * 5.0 + uT * 0.7 + q * 2.0) * r, 0.2 + q * (1.4 + 2.6 * uP), sin(z * 5.0 + uT * 0.7 + q * 2.0) * r); s = 0.055 * (1.0 - q * 0.6); }
  else { p = vec3(cos(z) * 0.5 * (1.0 + q), 0.4 + q * 3.6, sin(z) * 0.5 * (1.0 + q)); s = 0.35 + q * 0.9; }
  vQ = position.xy * 2.0; vK = vec3(k, q, on * uA);
  vec4 v = modelViewMatrix * vec4(p, 1.0); v.xy += position.xy * vec2(k < 0.5 ? 0.8 : 1.0, k < 0.5 ? 1.5 : 1.0) * s * 2.0; gl_Position = projectionMatrix * v;
}`;
const MF = `uniform vec3 uC; uniform float uP; varying vec2 vQ; varying vec3 vK;
void main(){
  float d = 1.0 - dot(vQ, vQ); if (d <= 0.0 || vK.z <= 0.0) discard; float q = vK.y, f = smoothstep(0.0, 0.12, q) * (1.0 - q) * vK.z;
  if (vK.x < 0.5) { vec3 c = mix(vec3(1.0, 0.62, 0.16), vec3(0.85, 0.14, 0.02), q); c = mix(c, uC, 0.35 * uP); gl_FragColor = vec4(c * d * d * f * 1.5 * (0.25 + 0.75 * uP), 0.0); }
  else if (vK.x < 1.5) gl_FragColor = vec4(mix(uC, vec3(1.0, 0.7, 0.3), 0.35) * d * f * 1.9, 0.0);
  else { float a = d * f * 0.34 * uP; gl_FragColor = vec4(linearToOutputTexel(vec4(mix(vec3(0.20, 0.19, 0.18), uC * 0.35, 0.35), 1.0)).rgb * a, a); }
}`;
const BLEND = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
let moteGeo = null;
function motes() {
  if (moteGeo) return moteGeo;
  const g = moteGeo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position);
  const a = new Float32Array(MOTES * 4); for (let i = 0; i < MOTES; i++) { const k = i < 14 ? 0 : i < 36 ? 1 : 2; a.set([(i * .618) % 1, k, i & 1 ? 1 : -1, (i * .381 + .07) % 1], i * 4); }
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = MOTES; return g;
}

export class RiteView {
  constructor(scene, groundY) { this.scene = scene; this.groundY = groundY; this.on = new Map(); this.t = 0; }
  _make(b, civ) {
    const c = Object.prototype.hasOwnProperty.call(TINT, civ) ? civ : 'turk', y0 = this.groundY(b.x, b.z), P = [], U = [], I = [], k = b.size / 4, rot = (b.rot | 0) * Math.PI / 2;
    const put = (x, y, z, u, v, w) => { P.push(x, y, z); U.push(u, v, w); return P.length / 3 - 1; };
    const strip = (n, f) => { for (let i = 0; i <= n; i++) { const a = f(i / n, 0), d = f(i / n, 1); if (i) I.push(a - 2, a, a - 1, a, d, a - 1); } };
    // (the ring lies on the hills; its first sign is behind the gate, so that the last one closes there)
    strip(SEG, (u, v) => { const a = -u * PI2 + rot + Math.PI, r = (v ? R1 : R0) * k, x = Math.sin(a) * r, z = Math.cos(a) * r; return put(x, this.groundY(b.x + x, b.z + z) - y0 + .07, z, u, v, 0); });
    strip(24, (u, v) => put(Math.sin(u * PI2) * .9 * k * v, .10, Math.cos(u * PI2) * .9 * k * v, u, v, 1));
    strip(24, (u, v) => put(Math.sin(u * PI2) * (.82 + .35 * v) * k, .25 + v * 4.6, Math.cos(u * PI2) * (.82 + .35 * v) * k, u, v, 2));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(U, 3)); g.setIndex(I);
    const un = { uS: { value: signs(c) }, uC: { value: TINT[c] }, uT: { value: 0 }, uP: { value: 0 }, uA: { value: 0 } };
    const ring = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: RV, fragmentShader: RF, uniforms: un, side: THREE.DoubleSide, ...BLEND })), fire = new THREE.Mesh(motes(), new THREE.ShaderMaterial({ vertexShader: MV, fragmentShader: MF, uniforms: un, ...BLEND }));
    const root = new THREE.Group(); root.position.set(b.x, y0, b.z); fire.rotation.y = rot; ring.renderOrder = 3; fire.renderOrder = 6; ring.frustumCulled = fire.frustumCulled = false; root.add(ring, fire); this.scene.add(root);
    return { root, ring, fire, un, p: 0, a: 0 };
  }
  _drop(id, v) { this.scene.remove(v.root); v.ring.geometry.dispose(); v.ring.material.dispose(); v.fire.material.dispose(); this.on.delete(id); }
  clear() { for (const [id, v] of this.on) this._drop(id, v); }
  // seen(x, z): the viewer sees that place now
  update(dt, g, seen) {
    this.t = (this.t + dt) % 1000; if (!g || !g.buildings) return;
    for (const b of g.buildings) if (b.ritualMax > 0 && !b.dead && !this.on.has(b.id)) this.on.set(b.id, this._make(b, (g.players[b.owner] || {}).civ));
    for (const [id, v] of this.on) {
      const b = g.entities.get(id), live = b && !b.dead && b.ritualMax > 0, p = live ? Math.min(1, b.ritual / b.ritualMax) : 0;
      // (nobody at it: the fires sink at once, the signs go out one by one as the sim takes the time back)
      const glow = !live ? 0 : b.ritualBy || p >= 1 ? 1 : .34;
      v.p += (p - v.p) * Math.min(1, dt * (live ? 5 : 1.2)); v.a += (glow - v.a) * Math.min(1, dt * (live ? 2 : 1.4));
      if (!live && v.a < .02) { this._drop(id, v); continue; }
      v.root.visible = !b || seen(v.root.position.x, v.root.position.z); v.un.uT.value = this.t; v.un.uP.value = v.p; v.un.uA.value = v.a;
    }
  }
}
