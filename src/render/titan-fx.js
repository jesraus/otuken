// Ötüken - what a titan's blow does to the ground (owner 2026-12-22: "titanların vuruşları efektli olsun"). View only: the
// simulation knows nothing of it. Rings, cracks, scorch marks and wind slashes are flat discs laid on the hills, all in
// one mesh with one procedural shader (no picture files); rocks and feathers are two small instanced meshes; dust, embers
// and flame are sprites of the shared Fx pools. Everything is pooled: nothing is allocated per blow, nothing is drawn
// when no titan fights, and at most three draw calls when one does.
import * as THREE from 'three';

const SLOTS = 16, RINGS = 7, SEG = 24, PV = 1 + RINGS * SEG, PI2 = Math.PI * 2;
const RING = 0, CRACK = 1, SCORCH = 2, SLASH = 3;
const ROCKS = 44, PLUMES = 24, WAIT = 12;
const lin = (h) => { const c = new THREE.Color().setHex(h); return [c.r, c.g, c.b]; };

// each people's titans strike in their own colours: g glow, d dust / haze, r rock (or ice), f flame [hot, warm, cool]
const LOOK = {
  turk: { g: lin(0xffa838), d: lin(0xcdb387), r: lin(0x8b8073), w: lin(0xbfe3ff), p: lin(0xe9dcc2), f: [lin(0xffe28a), lin(0xff8a1e), lin(0xd63a10)] },
  bizans: { g: lin(0xff7a1c), d: lin(0xc9a97a), r: lin(0x9a6a34), w: lin(0xffb04a), p: lin(0xff9a3c), f: [lin(0xfff0a0), lin(0xffa028), lin(0xe04a12)] },
  cin: { g: lin(0x58e08a), d: lin(0xb9b088), r: lin(0x6d7a68), w: lin(0x9a8cff), p: lin(0xb6a4ff), f: [lin(0xd8ffd0), lin(0x4fdc8c), lin(0xff8a2a)] },
  sasani: { g: lin(0xffe9a8), d: lin(0xe2d6ba), r: lin(0xcfc6b4), w: lin(0xe7b8ff), p: lin(0xffe07a), f: [lin(0xfff6d0), lin(0xffc850), lin(0xb060e0)] },
  viking: { g: lin(0x9fe4ff), d: lin(0xdcebf2), r: lin(0xa9d8ee), w: lin(0xcdf2ff), p: lin(0xf2fbff), f: [lin(0xe0fff4), lin(0x58e0c8), lin(0x2a78d8)] },
};
const lookOf = (civ) => (civ && Object.prototype.hasOwnProperty.call(LOOK, civ) ? LOOK[civ] : LOOK.turk);

const VERT = `
attribute vec2 aP; attribute vec4 aI; attribute vec3 aC;   // aP: place in the disc (-1..1), aI: kind, start, length, seed
uniform float uT; varying vec2 vP; varying vec3 vI; varying vec3 vC;
void main(){
  float k = (uT - aI.y) / max(aI.z, 0.01); vP = aP; vI = vec3(aI.x, k, aI.w); vC = aC;
  gl_Position = k < 0.0 || k >= 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;
// colours leave premultiplied: glow adds light (alpha 0), dust and soot cover what is below
const FRAG = `
varying vec2 vP; varying vec3 vI; varying vec3 vC;
float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
void main(){
  float r = length(vP), k = vI.y, s = vI.z * 17.0; if (r >= 1.0) discard;
  float an = r > 0.001 ? atan(vP.y, vP.x) : 0.0, n = ns(vP * 6.0 + s); vec3 add = vec3(0.0); vec4 cov = vec4(0.0);
  if (vI.x < 0.5) {   // the ring that runs over the ground: a bright front, a wall of dust behind it
    float e = 1.0 - (1.0 - k) * (1.0 - k), fr = 0.12 + 0.80 * e, d = r - fr - (n - 0.5) * 0.07, fade = (1.0 - k) * (1.0 - k);
    float front = smoothstep(0.036, 0.0, abs(d)), tail = smoothstep(-0.34, -0.02, d) * smoothstep(0.03, -0.02, d);
    add = vC * front * fade * fade * 0.34; cov = vec4(mix(vec3(0.60, 0.51, 0.38), vC, 0.10), max(tail * (0.30 + 0.5 * n), front * 0.42) * fade);
  } else if (vI.x < 1.5) {   // cracks: they burst open, glow, and close as dark lines
    float open = smoothstep(0.0, 0.10, k), m = 7.0, w = (ns(vec2(r * 7.0, s)) - 0.5) * 0.55 + (ns(vec2(r * 19.0, s + 4.0)) - 0.5) * 0.18;
    float a = an / 6.2831853 * m + s + w * smoothstep(0.05, 0.4, r), id = mod(floor(a), m), c = abs(fract(a) - 0.5) * r * 0.9;
    float len = open * (0.55 + 0.42 * h1(vec2(id, s))), wd = 0.034 * (1.0 - smoothstep(0.1, len, r)) * smoothstep(1.0, 0.7, k);
    float ln = r < len ? smoothstep(wd, wd * 0.35, c) : 0.0, core = max(ln, smoothstep(0.13, 0.02, r) * step(k, 0.95));
    float hot = smoothstep(0.45, 0.0, k);
    cov = vec4(vec3(0.035, 0.028, 0.022), core * 0.85 * smoothstep(1.0, 0.6, k)); add = vC * core * hot * 1.35 + vC * smoothstep(0.6, 0.0, r) * hot * hot * 0.14;
  } else if (vI.x < 2.5) {   // scorched ground with embers that die away
    float edge = smoothstep(0.98, 0.35, r + (n - 0.5) * 0.6), e1 = ns(vP * 9.0 + s), e2 = ns(vP * 21.0 + s * 2.0), em = smoothstep(0.075, 0.0, abs(e1 - 0.5) + (e2 - 0.35) * 0.07) * smoothstep(0.25, 0.75, ns(vP * 4.0 - s)) * smoothstep(0.55, 0.0, k);
    cov = vec4(vec3(0.05, 0.04, 0.035), edge * 0.62 * smoothstep(1.0, 0.55, k)); add = vC * em * edge * edge * 1.1 + vC * edge * smoothstep(0.10, 0.0, k) * 0.35;
  } else {   // two crossing crescents of wind
    float t = smoothstep(0.0, 0.55, k), f2 = smoothstep(1.0, 0.45, k), v = 0.0;
    for (int i = 0; i < 2; i++) {
      float g = float(i) * 2.0 - 1.0, b = an * g + s * 6.28 + float(i) * 1.7 - t * 2.6; b = mod(b, 6.2831853);
      float arc = smoothstep(0.0, 1.1, b) * smoothstep(3.0, 2.2, b), rr = 0.42 + 0.34 * t + 0.10 * sin(b);
      v += arc * smoothstep(0.075 * arc + 0.012, 0.0, abs(r - rr - (n - 0.5) * 0.02));
    }
    add = vC * v * f2 * 0.9; cov = vec4(vC, v * f2 * 0.45);
  }
  // (each colour is turned to screen colours before it is weighed with its alpha: the other way round thin dust shone like neon)
  gl_FragColor = vec4(linearToOutputTexel(vec4(cov.rgb, 1.0)).rgb * cov.a + add * 1.25, cov.a);
}`;

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const R = (a, b) => a + Math.random() * (b - a), R_ = R;

export class TitanFx {
  constructor(scene, fx, groundY) {
    this.scene = scene; this.fx = fx; this.groundY = groundY; this.t = 0; this.next = 0; this.until = 0; this.few = false;
    // the discs
    const n = SLOTS * PV, P = (this.pos = new Float32Array(n * 3)), uv = new Float32Array(n * 2), I = (this.info = new Float32Array(n * 4).fill(-99)), C = (this.col = new Float32Array(n * 3)), ix = [];
    for (let s = 0; s < SLOTS; s++) {
      const o = s * PV;
      for (let r = 0; r < RINGS; r++) for (let a = 0; a < SEG; a++) {
        const k = o + 1 + r * SEG + a, an = a / SEG * PI2, d = (r + 1) / RINGS, b = (a + 1) % SEG; uv[k * 2] = Math.cos(an) * d; uv[k * 2 + 1] = Math.sin(an) * d;
        if (r === 0) ix.push(o, o + 1 + b, k); else ix.push(k - SEG, o + 1 + (r - 1) * SEG + b, k, o + 1 + (r - 1) * SEG + b, o + 1 + r * SEG + b, k);
      }
    }
    this.uv = uv;
    const g = (this.geo = new THREE.BufferGeometry()), dyn = (arr, k) => { const a = new THREE.BufferAttribute(arr, k); a.setUsage(THREE.DynamicDrawUsage); return a; };
    g.setAttribute('position', (this.aPos = dyn(P, 3))); g.setAttribute('aP', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aI', (this.aInfo = dyn(I, 4))); g.setAttribute('aC', (this.aCol = dyn(C, 3))); g.setIndex(ix);
    this.uT = { value: 0 };
    this.mat = new THREE.ShaderMaterial({ uniforms: { uT: this.uT }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.discs = new THREE.Mesh(g, this.mat); this.discs.frustumCulled = false; this.discs.renderOrder = 5; this.discs.visible = false; scene.add(this.discs);
    // rocks (ice for the frost giant) and feathers
    this.rock = this._inst(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ flatShading: true }), ROCKS);
    const fg = new THREE.PlaneGeometry(.34, 1, 1, 2); { const p = fg.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i)) > .4) p.setX(i, p.getX(i) * .25); }
    this.plume = this._inst(fg, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), PLUMES);
    // blows that have begun but not landed yet: role, civ, x, z, dx, dz, big, when
    this.wait = Array.from({ length: WAIT }, () => ({ at: 0, role: '', civ: '', x: 0, z: 0, dx: 0, dz: 0, big: false, pow: 1, of: -1 }));
    this.rises = []; this.onLand = null;   // onLand(x, z, how hard, how strong, whose): the ground shakes, small ones are thrown (renderer.js)
  }
  _inst(geo, mat, max) {
    const m = new THREE.InstancedMesh(geo, mat, max); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, _c.setRGB(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = false; this.scene.add(m);
    return { m, max, n: 0, next: 0, d: new Float32Array(max * 12) };   // d: x y z, vx vy vz, turn x, turn z, spin, size, life, whole life
  }
  set quality(q) { this.few = q === 'low'; }

  _disc(kind, x, z, rad, dur, c, lift = .07, delay = 0) {
    const s = this.next, o = s * PV, P = this.pos, I = this.info, C = this.col, uv = this.uv, seed = Math.random(); this.next = (s + 1) % SLOTS;
    for (let i = 0; i < PV; i++) {
      const k = o + i, X = x + uv[k * 2] * rad, Z = z + uv[k * 2 + 1] * rad;
      P[k * 3] = X; P[k * 3 + 1] = (kind === SLASH ? this.groundY(x, z) : this.groundY(X, Z)) + lift; P[k * 3 + 2] = Z;
      I[k * 4] = kind; I[k * 4 + 1] = this.t + delay; I[k * 4 + 2] = dur; I[k * 4 + 3] = seed; C[k * 3] = c[0]; C[k * 3 + 1] = c[1]; C[k * 3 + 2] = c[2];
    }
    this.aPos.needsUpdate = this.aInfo.needsUpdate = this.aCol.needsUpdate = true;
    this.until = Math.max(this.until, this.t + delay + dur); this.discs.visible = true;
  }
  _throw(S, x, y, z, vx, vy, vz, size, life, c) {
    const i = S.next, o = i * 12, d = S.d; S.next = (i + 1) % S.max; S.n = Math.max(S.n, i + 1);
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = R(0, 6); d[o + 7] = R(0, 6); d[o + 8] = R(-9, 9); d[o + 9] = size; d[o + 10] = d[o + 11] = life;
    const j = R(.82, 1.15); S.m.setColorAt(i, _c.setRGB(c[0] * j, c[1] * j, c[2] * j)); S.m.instanceColor.needsUpdate = true; S.m.visible = true;
  }
  _dust(x, z, n, r0, sp, size, c, life = 1.2) {
    const P = this.fx.normal; if (this.few) n = n >> 1;
    for (let i = 0; i < n; i++) { const a = R(0, PI2), X = x + Math.cos(a) * r0, Z = z + Math.sin(a) * r0, v = sp * R(.6, 1.1), j = R(.8, 1.05); P.spawn(X, this.groundY(X, Z) + .25, Z, Math.cos(a) * v, R(.4, 1.3), Math.sin(a) * v, c[0] * j, c[1] * j, c[2] * j, .5, size * R(.7, 1.3), life * R(.7, 1.2), -.15, 2.2, 1.7); }
  }
  _flame(x, y, z, vx, vy, vz, f, size, life) {
    const c = f[Math.random() < .14 ? 0 : Math.random() < .5 ? 1 : 2]; this.fx.additive.spawn(x, y, z, vx, vy, vz, c[0], c[1], c[2], .36, size, life, -1.6, 1.8, 1.3);
  }

  // a blow begins now and lands after `delay` seconds
  // pow: how strong this titan is with all it has learnt (1: as it comes out of the gate), of: its owner
  strike(role, civ, x, z, dx, dz, big, delay = 0, pow = 1, of = -1) {
    if (!(delay > 0)) return this._land(role, civ, x, z, dx, dz, big, pow, of);
    let w = this.wait[0]; for (const o of this.wait) { if (!o.at) { w = o; break; } if (o.at < w.at) w = o; }
    w.at = this.t + delay; w.role = role; w.civ = civ; w.x = x; w.z = z; w.dx = dx; w.dz = dz; w.big = big; w.pow = pow; w.of = of;
  }
  _land(role, civ, x, z, dx, dz, big, pow = 1, of = -1) {
    if (this.onLand) this.onLand(x, z, role === 'fall' ? 2.4 : pow * (role === 'tepegoz' ? 1.15 : .9), role === 'fall' ? 0 : pow * (role === 'tugrul' ? .7 : 1), of);
    if (!this.fx.enabled) return; if (role === 'fall') return this._fall(big, civ, x, z);
    const L = lookOf(civ), y = this.groundY(x, z), few = this.few, P = this.fx.normal, A = this.fx.additive;
    if (role === 'tugrul' && (civ === 'bizans' || civ === 'cin')) role = 'evren';   // (the Chimera and the fox throw fire)
    if (role === 'tugrul') {   // wings: crossing slashes, whirling dust, feathers coming down
      this._disc(SLASH, x, z, 3.2, .55, L.w, .9); if (few) return;
      this._disc(RING, x, z, 3.4, .5, L.w); this._dust(x, z, 12, .5, 3.4, .55, L.d, .9);
      for (let i = 0; i < 5; i++) this._throw(this.plume, x + R(-.6, .6), y + R(.8, 1.8), z + R(-.6, .6), R(-1.6, 1.6), R(1.8, 3.4), R(-1.6, 1.6), R(.45, .8), R(1.6, 2.6), L.p);
      for (let i = 0; i < 12; i++) { const a = R(0, PI2); A.spawn(x, y + .8, z, Math.cos(a) * R(2, 6), R(.5, 3), Math.sin(a) * R(2, 6), L.w[0], L.w[1], L.w[2], 1, R(.1, .22), R(.2, .45), 4, 2, 0); }
      return;
    }
    if (role === 'evren') {   // fire rolls out over the ground and leaves it black
      this._disc(SCORCH, x, z, 3.4, 4.5, L.f[1]); this._disc(RING, x, z, 4.2, .55, L.f[1]);
      const n = few ? 8 : 24;
      for (let i = 0; i < n; i++) { const a = R(0, PI2), v = R(1.5, 5.5); this._flame(x + Math.cos(a) * .4, y + R(.2, .7), z + Math.sin(a) * .4, Math.cos(a) * v + dx * 2, R(.4, 2.2), Math.sin(a) * v + dz * 2, L.f, R(.55, 1.15), R(.35, .8)); }
      if (few) return;
      for (let i = 0; i < 14; i++) { const a = R(0, PI2), r = R(0, 2.4); A.spawn(x + Math.cos(a) * r, y + .2, z + Math.sin(a) * r, R(-.6, .6), R(1.2, 3), R(-.6, .6), L.f[0][0], L.f[0][1], L.f[0][2], 1, R(.05, .12), R(.9, 1.8), -.6, .6, 0); }
      for (let i = 0; i < 7; i++) P.spawn(x + R(-1, 1), y + R(.6, 1.4), z + R(-1, 1), R(-.5, .5), R(1, 2), R(-.5, .5), .05, .045, .04, .4, R(.8, 1.3), R(1.1, 1.9), -.4, 1, 1.8);
      return;
    }
    // the giant: the ground bursts, a ring runs out, stones fly and come down again
    const k = (big ? 1.15 : 1) * pow;
    this._disc(RING, x, z, 4.7 * k, .6, L.g); this._disc(CRACK, x, z, 3.1 * k, 3.2, L.g); this._dust(x, z, Math.round(18 * pow), .8, 4.6 * pow, .8 * pow, L.d); if (pow > 1.12) this._disc(RING, x, z, 6.4 * k, .85, L.d, .07, .12);
    const n = few ? 5 : Math.round((big ? 13 : 10) * pow);
    for (let i = 0; i < n; i++) { const a = R(0, PI2), v = R(1.4, 4.2); this._throw(this.rock, x + Math.cos(a) * .5, y + .2, z + Math.sin(a) * .5, Math.cos(a) * v + dx * 1.2, R(4, 8.5), Math.sin(a) * v + dz * 1.2, R(.1, .3) * (i < 2 ? 1.35 : 1), R(1.6, 2.6), L.r); }
    if (few) return;
    for (let i = 0; i < 16; i++) { const a = R(0, PI2), v = R(3, 8); A.spawn(x, y + .3, z, Math.cos(a) * v, R(1.5, 5), Math.sin(a) * v, L.g[0], L.g[1], L.g[2], 1, R(.07, .16), R(.25, .55), 9, 1, 0); }
  }
  // the shot of a flying titan on its way from the mouth to the target
  breath(role, civ, x0, y0, z0, x1, y1, z1, dur) {
    if (!this.fx.enabled) return;
    const L = lookOf(civ), T = Math.max(.18, dur), vx = (x1 - x0) / T, vy = (y1 - y0) / T, vz = (z1 - z0) / T, fire = role === 'evren' || (role === 'tugrul' && (civ === 'bizans' || civ === 'cin')), n = (fire ? 22 : 14) >> (this.few ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const k = i / n * .5, s = 1 - k * .35, j = fire ? 1.1 : .5, X = x0 + vx * T * k * .5, Y = y0 + vy * T * k * .5, Z = z0 + vz * T * k * .5;
      if (fire) this._flame(X, Y, Z, vx * s + R(-j, j), vy * s + R(-j, j) * .6, vz * s + R(-j, j), L.f, R(.35, .7), T * R(.8, 1.25));
      else this.fx.additive.spawn(X, Y, Z, vx * s + R(-j, j), vy * s + R(-j, j), vz * s + R(-j, j), L.w[0], L.w[1], L.w[2], .9, R(.14, .34), T * R(.8, 1.1), 0, .2, .8);
    }
  }
  // a heavy foot comes down
  step(x, z, size) {
    if (!this.fx.enabled || this.few) return;
    const P = this.fx.normal, y = this.groundY(x, z) + .15;
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI2 + R(-.3, .3), g = R(.5, .64); P.spawn(x + Math.cos(a) * .35 * size, y, z + Math.sin(a) * .35 * size, Math.cos(a) * 1.3 * size, R(.2, .6), Math.sin(a) * 1.3 * size, g, g * .87, g * .66, .32, R(.3, .5) * size, R(.5, .9), -.1, 2.6, 1.6); }
  }
  // a titan falls
  fall(role, civ, x, z, delay = 0) { if (delay > 0) this.strike('fall', civ, x, z, 0, 0, role, delay); else this._land('fall', civ, x, z, 0, 0, role); }
  // a titan comes out of the ground: the earth cracks and trembles, dust and light burst up, stones fly; `burst`: a flyer (all at once)
  rise(civ, x, z, burst) {
    this.rises.push({ t: 0, n: 0, x, z, L: lookOf(civ), T: burst ? .55 : 2.5, done: false, step: 0 }); if (this.rises.length > 4) this.rises.shift();
    if (!this.fx.enabled) return; const L = lookOf(civ); this._disc(CRACK, x, z, 5.4, 7, L.g); this._disc(CRACK, x, z, 3.4, 6, L.g, .09, .3); this._disc(RING, x, z, 7, 1.2, L.d);
  }
  _rise(R, dt) {
    R.t += dt; const L = R.L, x = R.x, z = R.z;
    if (R.t >= R.step && !R.done) {
      R.step += .16; if (this.onLand) this.onLand(x, z, .8 + .7 * R.t / R.T, 0, -1);
      if (this.fx.enabled) {
        const y = this.groundY(x, z), n = this.few ? 2 : 6; this._dust(x, z, this.few ? 4 : 8, R_(1, 2.4), 2.2, .9, L.d, 1.6);
        for (let i = 0; i < n; i++) { const a = R_(0, PI2), r = R_(.2, 1.7); this.fx.additive.spawn(x + Math.cos(a) * r, y + .2, z + Math.sin(a) * r, 0, R_(3, 7), 0, L.g[0], L.g[1], L.g[2], .8, R_(.12, .4), R_(.5, 1), -1, .4, .3); }
        for (let i = 0; i < (this.few ? 1 : 2); i++) { const a = R_(0, PI2), v = R_(1.5, 3.5); this._throw(this.rock, x + Math.cos(a) * 1.4, y + .3, z + Math.sin(a) * 1.4, Math.cos(a) * v, R_(4, 8), Math.sin(a) * v, R_(.12, .3), R_(1.8, 2.8), L.r); }
      }
    }
    if (!R.done && R.t >= R.T) { R.done = true; if (this.onLand) this.onLand(x, z, 2.6, 0, -1); if (this.fx.enabled) { this._disc(RING, x, z, 9.5, 1.2, L.g); this._disc(RING, x, z, 7, 1, L.d, .07, .15); this._dust(x, z, 30, 2, 6.5, 1.3, L.d, 2); } }
    return !R.done;
  }
  _fall(role, civ, x, z) {
    const L = lookOf(civ), y = this.groundY(x, z);
    this._disc(RING, x, z, 8.5, 1.1, L.g); this._disc(CRACK, x, z, 4.6, 5, L.g); this._disc(RING, x, z, 6.5, .9, L.d, .07, .16); this._dust(x, z, 34, 1.6, 6, 1.2, L.d, 1.9);
    for (let i = 0, n = this.few ? 6 : 18; i < n; i++) { const a = R(0, PI2), v = R(2, 6); this._throw(this.rock, x + Math.cos(a), y + .3, z + Math.sin(a), Math.cos(a) * v, R(4, 10), Math.sin(a) * v, R(.12, .36), R(2, 3.2), L.r); }
  }

  update(dt) {
    this.t += dt; if (this.t > 4000 && !this.discs.visible) { this.t -= 4000; this.until = 0; this.info.fill(-99); this.aInfo.needsUpdate = true; for (const w of this.wait) if (w.at) w.at -= 4000; }
    this.uT.value = this.t;
    for (const w of this.wait) if (w.at && this.t >= w.at) { w.at = 0; this._land(w.role, w.civ, w.x, w.z, w.dx, w.dz, w.big, w.pow, w.of); }
    if (this.rises.length) this.rises = this.rises.filter((r) => this._rise(r, dt));
    if (this.discs.visible && this.t >= this.until) this.discs.visible = false;
    if (this.rock.n) this._move(this.rock, dt, false); if (this.plume.n) this._move(this.plume, dt, true);
  }
  _move(S, dt, soft) {
    const d = S.d; let live = 0;
    for (let i = 0; i < S.n; i++) {
      const o = i * 12; if (!(d[o + 10] > 0)) { _m.makeScale(0, 0, 0); S.m.setMatrixAt(i, _m); continue; }
      d[o + 10] -= dt; live++;
      if (soft) {   // a feather: it soon stops and rocks down
        const f = Math.max(0, 1 - 2.4 * dt); d[o + 3] *= f; d[o + 5] *= f; d[o + 4] = Math.max(-.75, d[o + 4] - 5 * dt);
        d[o] += (d[o + 3] + Math.sin(d[o + 10] * 3 + d[o + 6]) * .7) * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt; _e.set(1.2 + Math.sin(d[o + 10] * 3 + d[o + 6]) * .5, d[o + 7], Math.cos(d[o + 10] * 2.6) * .5);
        const y = this.groundY(d[o], d[o + 2]) + .06; if (d[o + 1] < y) { d[o + 1] = y; d[o + 3] = d[o + 5] = 0; }
      } else {   // a stone: it bounces once or twice and lies still
        d[o + 4] -= 17 * dt; d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt; d[o + 6] += d[o + 8] * dt; d[o + 7] += d[o + 8] * .7 * dt;
        const y = this.groundY(d[o], d[o + 2]) + d[o + 9] * .5; if (d[o + 1] < y) { d[o + 1] = y; if (d[o + 4] < -2) d[o + 4] *= -.34; else { d[o + 4] = 0; } d[o + 3] *= .5; d[o + 5] *= .5; d[o + 8] *= .45; }
        _e.set(d[o + 6], 0, d[o + 7]);
      }
      const z = d[o + 9] * Math.min(1, Math.max(0, d[o + 10]) * 2.5);
      _m.compose(_p.set(d[o], d[o + 1], d[o + 2]), _q.setFromEuler(_e), soft ? _s.set(z, z, z) : _s.set(z * 1.15, z * .8, z)); S.m.setMatrixAt(i, _m);
    }
    S.m.count = S.n; S.m.instanceMatrix.needsUpdate = true;
    if (!live) { S.n = S.next = 0; S.m.count = 0; S.m.visible = false; }
  }
  clear() { this.rises.length = 0; this.until = 0; this.discs.visible = false; this.info.fill(-99); this.aInfo.needsUpdate = true; for (const w of this.wait) w.at = 0; for (const S of [this.rock, this.plume]) { S.d.fill(0); S.n = S.next = 0; S.m.count = 0; S.m.visible = false; } }
  dispose() { for (const m of [this.discs, this.rock.m, this.plume.m]) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); if (m.dispose) m.dispose(); } }
}
