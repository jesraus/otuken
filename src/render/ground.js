// Ötüken - the ground (owner 2026-12-22: "harita görünümlerini de değiştir"). Six kinds of ground lie over each other:
// grass, bare earth, rock, forest floor, sand and snow. Each was modelled (grown tufts, laid stones, split rock) and
// pictured from straight above under the game's own sun: tools/make-ground.py, tools/pack-ground.py. The pictures hold
// light and shade only (linear mean 0.25), the colours come from the climate. How much of each lies at a map vertex is
// decided once by GroundPaint; the shader breaks the seams up with noise. The pictures only tint the climate's colours
// (owner 2026-12-23: soft and friendly, not photo-like; 2026-12-28: "doku kalitesini uygun yap haritaya", so the tufts, pebbles and
// ripples show a good deal more than they did). Costs three texture reads a pixel, five on cliffs.
import * as THREE from 'three';
import { assetUrls } from '../cdn.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (x, z) => { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, z) {
  const x0 = Math.floor(x), z0 = Math.floor(z); let fx = x - x0, fz = z - z0; fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hash(x0, z0), b = hash(x0 + 1, z0), c = hash(x0, z0 + 1), d = hash(x0 + 1, z0 + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
const fbm = (x, z) => noise(x, z) * .56 + noise(x * 2.07 + 19.1, z * 2.07 + 7.3) * .29 + noise(x * 4.3 + 3.7, z * 4.3 + 31.9) * .15;

// ---- textures
let TEX = null;
export function groundTextures() {
  if (TEX) return TEX;
  TEX = ['zemin-a', 'zemin-b'].map((f) => {
    const t = new THREE.Texture(), c = document.createElement('canvas'); c.width = c.height = 1;
    const g = c.getContext('2d'); g.fillStyle = 'rgb(137,137,188)'; g.fillRect(0, 0, 1, 1);   // (plain until the file is in: linear .25, .25, .5)
    t.image = c; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true;
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => { t.dispose(); t.image = im; t.needsUpdate = true; };
    const urls = assetUrls('textures/ground/' + f + '.webp');
    im.onerror = () => { urls.shift(); if (urls.length) im.src = urls[0]; else console.warn('[zemin] texture did not load', f); };
    im.src = urls[0];
    return t;
  });
  return TEX;
}

const VERT_HEAD = `attribute vec4 aLay; attribute float aSnow;
varying vec4 vLay; varying float vSnow; varying vec3 vGP; varying vec3 vGN;
`;
const FRAG_HEAD = `uniform sampler2D uGA; uniform sampler2D uGB;
uniform vec3 uEarth; uniform vec3 uRock; uniform vec3 uLitter; uniform vec3 uSand; uniform vec3 uSnow;
varying vec4 vLay; varying float vSnow; varying vec3 vGP; varying vec3 vGN;
`;
const FRAG = `
  {
    vec2 gq = mat2(0.8, -0.6, 0.6, 0.8) * vGP.xz;
    vec3 gA = texture2D(uGA, vGP.xz * 0.0769).rgb * 4.0;
    vec3 gB = texture2D(uGB, gq * 0.0769).rgb;
    float wide = texture2D(uGB, gq * 0.0137 + 0.37).b;
    float edge = (gB.b * 0.6 + wide * 0.4 - 0.5) * 1.1;
    vec4 w = clamp(vLay, 0.0, 1.0);
    vec4 e = w + 4.0 * w * (1.0 - w) * (edge + vec4(-0.12, -0.12, -0.06, -0.08) * (gA.r - 1.0));
    e = smoothstep(0.28, 0.72, e);
    float _gd = 1.0 - smoothstep(30.0, 58.0, distance(cameraPosition, vGP));
    float _gs = mix(0.34, 0.62, _gd);
    vec3 gc = vColor * mix(1.0, gA.r, _gs) * (0.88 + 0.24 * wide);
    float dab = smoothstep(0.42, 0.58, gB.b * 0.55 + wide * 0.45 + (gA.r - 1.0) * 0.16);   // (dabs of drier and of juicier grass, their rims broken by the tufts)
    gc *= mix(vec3(0.90, 0.98, 0.94), vec3(1.10, 1.04, 0.90), dab);
    gc = mix(gc, uLitter * mix(1.0, gB.r * 4.0, mix(0.24, 0.42, _gd)) * (0.9 + 0.2 * wide), e.z * 0.7);
    gc = mix(gc, uEarth * mix(1.0, gA.g, mix(0.34, 0.60, _gd)) * (0.88 + 0.24 * wide), e.x);
    gc = mix(gc, uSand * mix(1.0, gB.g * 4.0, mix(0.26, 0.45, _gd)) * (0.94 + 0.12 * wide), e.w);
    if (e.y > 0.01) {
      float rk = gA.b; vec3 n = abs(vGN);
      vec3 dx = dFdx(vGP), dy = dFdy(vGP);
      float side = smoothstep(0.88, 0.62, n.y);
      if (side > 0.01) {
        float sx = textureGrad(uGA, vGP.zy * 0.11, dx.zy * 0.11, dy.zy * 0.11).b, sz = textureGrad(uGA, vGP.xy * 0.11 + 0.31, dx.xy * 0.11, dy.xy * 0.11).b;
        rk = mix(rk, mix(sz, sx, smoothstep(0.35, 0.65, n.x / (n.x + n.z + 1e-4))) * 4.0, side);
      }
      float bed = sin(vGP.y * 4.6 + wide * 9.0 + vGP.x * 0.22) * 0.5 + 0.5;
      gc = mix(gc, uRock * mix(1.0, rk, 0.62 - 0.46 * smoothstep(0.86, 0.97, n.y)) * (0.88 + 0.24 * wide) * mix(vec3(1.05, 0.97, 0.88), vec3(0.93, 0.98, 1.05), bed), e.y * (1.0 - 0.5 * smoothstep(0.86, 0.97, n.y)));   // (level ground: never like paving)
    }
    float sn = vSnow + 4.0 * vSnow * (1.0 - vSnow) * (edge * 0.9 - 0.18 * (gA.b - 1.0));
    sn = smoothstep(0.40, 0.58, sn);
    vec3 snCol = uSnow * mix(vec3(0.84, 0.89, 0.96), vec3(1.0), clamp(0.45 + 0.55 * gB.g * 3.4, 0.0, 1.0)) * (0.91 + 0.14 * wide);
    gc = mix(gc, snCol, sn);
    gc *= mix(0.60, 1.0, smoothstep(-0.05, 0.24, vGP.y + (gB.b - 0.5) * 0.18));   // (wet along the water)
    diffuseColor.rgb = gc;
  }
`;

// what a climate's ground is made of (missing: these)
const EARTH = 0x7d6446, ROCK = 0x8c8478, LITTER = 0x5d4c33, SAND = 0xc6ad7c, SNOW = 0xdbe4ec;
export function groundMaterial(K) {
  const [a, b] = groundTextures(), C = (h) => ({ value: new THREE.Color(h) }), mid = (h, q, t) => ({ value: new THREE.Color(h).lerp(new THREE.Color(q), t) });
  const U = { uGA: { value: a }, uGB: { value: b }, uEarth: mid(K.earth || EARTH, K.dry, .34), uRock: C(K.rock || ROCK), uLitter: mid(K.litter || LITTER, K.forest, .45), uSand: C(K.shore || K.sand || SAND), uSnow: C(SNOW) };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.userData.groundU = U;
  mat.onBeforeCompile = (sh, r) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLay = aLay; vSnow = aSnow; vGP = (modelMatrix * vec4(transformed, 1.0)).xyz; vGN = normal;');
    sh.fragmentShader = FRAG_HEAD + sh.fragmentShader.replace('#include <color_fragment>', FRAG);
    if (r && !r.capabilities.isWebGL2) sh.fragmentShader = sh.fragmentShader.replace(/textureGrad\((\w+), (.+?), dx\.\w+ \* [\d.]+, dy\.\w+ \* [\d.]+\)/g, 'texture2D($1, $2)');   // (WebGL 1 has no textureGrad)
  };
  mat.customProgramCacheKey = () => 'zemin';
  return mat;
}

// ---- how much of each kind lies at a point
// share: { grass, earth, sand, wet, rock, wood } of the tiles around it (adds up to 1); wet 0..1: how near water is.
export class GroundPaint {
  constructor(K, snowH) {
    const C = (h) => new THREE.Color(h);
    this.K = K; this.snowH = snowH;
    this.g1 = C(K.grass); this.g2 = C(K.grass2); this.g3 = C(K.grass3); this.lush = C(K.forest).lerp(this.g3, .45); this.wood = C(K.forest);
    this.c = new THREE.Color(); this.lay = [0, 0, 0, 0]; this.snow = 0;
  }
  at(x, z, h, ny, s, wet) {
    const K = this.K, c = this.c, L = this.lay;
    const a = fbm(x * .085 + 7, z * .085 + 3), b = fbm(x * .028 + 31, z * .028 + 17);
    c.copy(this.g1); if (a > .5) c.lerp(this.g2, clamp((a - .5) * 2.2, 0, 1)); else c.lerp(this.g3, clamp((.5 - a) * 1.9, 0, 1));
    if (wet > 0) c.lerp(this.lush, wet * .7);
    c.lerp(this.wood, s.wood * .7);
    const bare = K.bare != null ? K.bare : .5;   // (share of the open land that shows earth)
    const thr = .665 - bare * .28, patch = smooth(thr, thr + .17, b * .68 + a * .32);
    L[0] = clamp(s.earth + s.grass * patch * .92 * (1 - wet) , 0, 1);
    const steep = clamp((.9 - ny) * 4.2, 0, 1), high = h > .15 ? steep : steep * .4;
    L[1] = clamp(s.rock * .9 + high * (1 - wet * .6), 0, 1);
    L[2] = clamp(s.wood * 1.5 * (.6 + a * .7), 0, 1);
    const beach = h < .32 && h > -.9 ? 1 - Math.abs(h - .02) / (h > .02 ? .3 : .92) : 0;
    L[3] = clamp(s.sand + s.wet * .85 + Math.max(0, beach) * (K.snowy ? .25 : .55), 0, 1);
    let sn = K.noSnow ? 0 : smooth(this.snowH - .8, this.snowH + 1.6, h + (a - .5) * 2.2) * clamp(ny * 1.9 - .55, 0, 1);
    if (K.snowy) sn = Math.max(sn, clamp(1.05 - steep * .95 - s.earth * .5 - s.wood * .3 - s.wet * .8 - smooth(.56, .78, b * .5 + a * .5) * .75, 0, 1));
    this.snow = sn;
    return this;
  }
}
export const LAY = (n) => ({ lay: new Float32Array(n * 4), snow: new Float32Array(n) });
export function setLayers(geo, D) { geo.setAttribute('aLay', new THREE.BufferAttribute(D.lay, 4)); geo.setAttribute('aSnow', new THREE.BufferAttribute(D.snow, 1)); }
export { noise as groundNoise, fbm as groundFbm };
