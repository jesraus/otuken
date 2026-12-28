// Ötüken - world renderer: terrain, water, trees, decor, sky, lights, fog of war, camera
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Fx } from './fx.js';
import { TitanFx } from './titan-fx.js';
import { RiteView } from './rite-view.js';
import { EntityView } from './entities.js';
import { WorldBatches, Scenery } from './world-batches.js';
import { Floaters } from './floaters.js';
import { Shake, DamageNumbers, TIER, fallTier } from './feel.js';
import { OrderLines } from './orderlines.js';
import { PLAYER_COLORS, BUILDINGS, UNITS } from '../data.js';
import { glbWarm, eraSettled, setGlbFastPrep } from './glb-models.js';
import { texturize } from './textures.js';
import { GroundPaint, groundMaterial, groundTextures, setLayers, LAY } from './ground.js';
import { loadNature, natureVersion, natureGeo, plainNature, leafMaterial, rockMaterial, TREES_OF } from './nature.js';
import { ONE, SoftFog, TIERS, firstTier, oldGL, saveTier, savePr, startPr } from './hafif.js';
import { SmoothEdges } from './kenar.js';
import { ReadyPrograms } from './hazir.js';

const HORIZON = 0xc4dcee;
const ZENITH = 0x3a7bd0;
const FOG_DENSITY = 0.0034;
// Climates (view only: the simulation never sees them). cfg.climate picks one; 'random' / missing is resolved
// from the map seed, so every client of a match sees the same. Colours are hex; atmo tints the age skies.
export const CLIMATES = {
  // (owner 2026-12-23: grass and trees keep their soft, friendly old look; only the ground around them is new)
  temperate: { name: 'Ilıman', grass: 0x5f9a45, forest: 0x4f7536, grass2: 0x86ab4c, grass3: 0x4f8a42, dry: 0xc98544, sand: 0xc9b283, earth: 0x7a6850, litter: 0x5b4a31, bare: .5,
    leaf: [0x6aa83c, 0x8fb447, 0x5a9236, 0xb0b84a], pine: [0x2f6b3a, 0x3a7a44, 0x285c38, 0x44804a], blade: [0x7fbf45, 0x9ccc50, 0x66a83c, 0xb5c95a],
    atmo: { h: 0xc8e2d0, z: 0x5fb3c6, s: 0xfff4e6, mix: 0.75 }, fog: 1.1, hemi: [0xa2d2d8, 0x6f5a42], hemiI: 1.2, sunK: 1.0,
    deep: 0x174e70, shallow: 0x5ab4b6, mm: [[79, 125, 58], [47, 90, 44]] },
  spring: { name: 'İlkbahar', grass: 0x6fb83e, forest: 0x4a8a34, grass2: 0x8fd052, grass3: 0x58a63a, dry: 0x9fbf55, sand: 0xcdb98a, earth: 0x7c6345, litter: 0x57492f, bare: .32,
    leaf: [0x7cc04a, 0xf2a6c6, 0x98d058, 0xf7d0e0], pine: [0x2f6b3a, 0x3a7a44, 0x2d6a3e, 0x44804a], blade: [0x86c84a, 0xa4d658, 0x6cb440, 0xbcd862],
    atmo: { h: 0xd4e8f4, mix: 0.35 }, fog: 0.9,
    deep: 0x195776, shallow: 0x64bebd, mm: [[86, 140, 62], [54, 104, 48]] },
  autumn: { name: 'Sonbahar', grass: 0x8f9a3e, forest: 0x6a6a32, grass2: 0xb0a24c, grass3: 0x76843a, dry: 0xc0a050, sand: 0xc8b083, earth: 0x78593a, litter: 0x7b4e29, bare: .5,
    leaf: [0xd4762c, 0xc4482a, 0xe2a83a, 0xb86a2a], pine: [0x34613a, 0x3d6a40, 0x2c5636, 0x4a7446], blade: [0xa8a048, 0xc0a850, 0x8c9440, 0xd0b058],
    atmo: { h: 0xe8d2b4, z: 0x5a86b8, s: 0xffd6a2, mix: 0.55 }, fog: 1.1,
    deep: 0x204b63, shallow: 0x66a2a0, mm: [[128, 128, 60], [96, 92, 48]] },
  winter: { name: 'Kış', grass: 0xd6e1e8, forest: 0xbac8ce, grass2: 0xe3ecf2, grass3: 0xc2d0da, dry: 0xaebbb4, sand: 0xb4ada0, snowy: true, earth: 0x6b5f50, litter: 0x5c5648, bare: .4,
    leaf: [0xc2ccca, 0xa3b0a8, 0xd4ddda, 0x899487], pine: [0x2f5844, 0x3a6650, 0x2a4e3e, 0x46705a], blade: [0xb2c0bc, 0xc8d2cf, 0x9eaba4, 0xd8e0df],
    atmo: { h: 0xd8e3ec, z: 0x658bb6, s: 0xeaf2ff, mix: 0.7 }, fog: 1.35, hemi: [0xb8cfe2, 0x6a7888], hemiI: 1.02, sunK: 0.85,
    deep: 0x2b566e, shallow: 0x8dbcc4, mm: [[214, 222, 228], [178, 192, 196]] },
  arid: { name: 'Kurak', sandy: true, grass: 0xc7ad6a, forest: 0x9a8c4e, grass2: 0xd8c17e, grass3: 0xa89a58, dry: 0xd2b066, sand: 0xcfb27c, earth: 0xab8555, rock: 0xa78a67, litter: 0x8a7146, bare: .85,
    leaf: [0x8a9a4a, 0x9fa856, 0x76863e, 0xb0aa5c], pine: [0x5c6e3a, 0x667840, 0x52643a, 0x748048], blade: [0xc4b468, 0xd6c278, 0xa89c56, 0xe0cc84],
    atmo: { h: 0xeadab4, z: 0x5f8fc6, s: 0xffe4b8, mix: 0.6 }, fog: 1.15,
    deep: 0x20566a, shallow: 0x6bbab2, mm: [[190, 168, 104], [150, 136, 82]] },
  // (owner: every map should feel like a real place) region themes
  mediterranean: { name: 'Akdeniz', grass: 0x9aa65a, forest: 0x6b7a3e, grass2: 0xb3b468, grass3: 0x7f9048, dry: 0xc8b27a, sand: 0xd6c396, earth: 0x98694a, rock: 0xb3a894, litter: 0x6e5a3a, bare: .55,
    leaf: [0x6f8a4a, 0x8a9c5a, 0x5c7840, 0x9aa868], pine: [0x34552e, 0x3e6236, 0x2e4c2a, 0x4a6a3c], blade: [0xb0ac66, 0xc4bc72, 0x98985a, 0xd2c47e],
    atmo: { h: 0xf2e6c8, z: 0x4f8fd0, s: 0xfff0c8, mix: 0.55 }, fog: 0.8,
    deep: 0x125a87, shallow: 0x4ac8c8, mm: [[160, 162, 94], [118, 126, 70]] },
  nordic: { name: 'Kuzey', grass: 0x5f8a4a, forest: 0x3a5c3a, grass2: 0x76985a, grass3: 0x4c7642, dry: 0x8f9466, sand: 0xaba491, earth: 0x5d5040, rock: 0x787a7c, litter: 0x4b4030, bare: .42,
    leaf: [0x4a7a46, 0x5c8a50, 0x3e6a3e, 0x6e9458], pine: [0x24473a, 0x2c5242, 0x1f3e34, 0x36584a], blade: [0x6c9454, 0x82a462, 0x5a8448, 0x96ac70],
    atmo: { h: 0xd6e0e6, z: 0x5f86ad, s: 0xffe6c8, mix: 0.6 }, fog: 1.25,
    deep: 0x153a4d, shallow: 0x50898f, mm: [[86, 120, 70], [56, 86, 58]] },
  nile: { name: 'Nil', noSnow: true, grass: 0x6f9a3c, forest: 0x4f7a2e, grass2: 0x86a848, grass3: 0x5e8a34, dry: 0xe8c88a, sand: 0xdcc494, dirt: 0xf4e0aa, earth: 0xbd9a66, rock: 0xb3936a, litter: 0x7a6540, bare: .45,
    leaf: [0x5f8a34, 0x76a03e, 0x4c7a2c, 0x8aa848], pine: [0x3c6a2c, 0x467432, 0x345e28, 0x527e38], blade: [0x86a848, 0x9ab454, 0x72963e, 0xc8b878],
    atmo: { h: 0xf4e4c0, z: 0x5a96d6, s: 0xfff0c8, mix: 0.5 }, fog: 0.85,
    deep: 0x205e72, shallow: 0x60b8a8, mm: [[200, 180, 120], [110, 150, 60]] },
  steppe: { name: 'Bozkır', grass: 0xb0a45e, forest: 0x7c7c44, grass2: 0xc4b46a, grass3: 0x969350, dry: 0xd0b46e, sand: 0xcbb688, earth: 0x8f7349, rock: 0x968a76, litter: 0x74613d, bare: .6,
    leaf: [0x8c9a4c, 0xa0a456, 0x7a8a44, 0xb4aa5e], pine: [0x4c6438, 0x566e3e, 0x445a34, 0x627844], blade: [0xc8b468, 0xd8c276, 0xb0a05a, 0xe2cc84],
    atmo: { h: 0xeee0c0, z: 0x6a9ad0, s: 0xffe8c0, mix: 0.5 }, fog: 0.9,
    deep: 0x1d566f, shallow: 0x68b2ae, mm: [[176, 164, 98], [134, 128, 74]] },
};
// (owner 2026-12-23: "çok göz yoruyor çimenler aynı şekilde") the ground's greens a good step quieter, and the tufts
// close to the colour of the grass they stand in, so that they no longer sparkle over the whole screen
{
  const calm = (h, k, to = null, t = 0) => { const r = h >> 16 & 255, g = h >> 8 & 255, b = h & 255, m = r * .3 + g * .59 + b * .11, q = [r, g, b].map((v, i) => { v = m + (v - m) * k; return Math.max(0, Math.min(255, Math.round(to === null ? v : v + ((to >> (16 - i * 8) & 255) - v) * t))); }); return q[0] << 16 | q[1] << 8 | q[2]; };
  for (const k in CLIMATES) {
    const c = CLIMATES[k]; if (c.snowy) continue;
    for (const n of ['grass', 'grass3', 'forest']) c[n] = calm(c[n], .74, 0x86905a, n === 'forest' ? .12 : .26);
    c.grass2 = calm(c.grass2, .72, c.grass, .5); if (!c.sandy) { c.dry = calm(c.dry, .62, 0x9a8660, .4); c.earth = calm(c.earth, .85); } c.blade = c.blade.map((h) => calm(h, .74, c.grass, .6)); c.leaf = c.leaf.map((h) => calm(h, .78)); c.pine = c.pine.map((h) => calm(h, .84));
  }
}
export const CLIMATE_KEYS = Object.keys(CLIMATES);
export function climateOf(cfg) {
  const want = cfg && cfg.climate;
  if (want && CLIMATES[want]) return want;
  let h = ((cfg && cfg.seed) | 0) ^ 0x9e3779b9; h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); h ^= h >>> 16;
  return CLIMATE_KEYS[(h >>> 0) % CLIMATE_KEYS.length];
}

// per-age atmosphere for player 0 (horizon/fog, zenith, sun colour, fog density) - subtle, blended smoothly
const AGE_ATMO = [
  { h: 0xe6d3b6, z: 0x4f84c4, s: 0xffdcae, d: 0.0037 }, // Tas Devri: warm dawn
  { h: 0xc4dcee, z: 0x3a7bd0, s: 0xffedcf, d: 0.0034 }, // Tunc Devri: clear day
  { h: 0xbad6f2, z: 0x3170d2, s: 0xfff3e0, d: 0.0032 }, // Orta Cag: crisp blue
  { h: 0xd2d4d6, z: 0x4577bc, s: 0xffe6c4, d: 0.0038 }, // Barut Cagi: powder haze
  { h: 0xe8dcc6, z: 0x4f86c8, s: 0xfff0d6, d: 0.0036 }, // Sanayi Cagi: bright day, light warm industrial haze
];
const SUN_BASE = 2.6;
// the main menu's village at night (owner 2026-12-14): moonlight, a dark blue sky and fog, and a warm glow at the
// hearths of player 0's town centre and nearest houses (only the menu's demo game; a match is never lit like this)
const NIGHT = { exposure: 0.92, hemi: [0x6a8cc4, 0x141c2c], hemiI: 0.62, moon: 0xaac6f0, moonI: 1.8, fog: 0x1c3456, zenith: 0x050a13, glow: 0xffa04a, glowMax: 4 };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const TREE_CHUNK = 16;   // tiles per side of one tree draw chunk (merged into one draw per species by WorldBatches)
const WORLD_MACRO = 96;  // tiles per side of a spatial group of tree / decor chunks (frustum + shadow culled)
// The ground of a map bigger than TERRAIN_WHOLE tiles is drawn in chunks of TERRAIN_CHUNK x TERRAIN_CHUNK tiles
// that share the one set of vertices (position, normal, uv, colour) and only split the triangle list, so the
// camera skips what it does not see; the same vertices and triangles, so the same picture and no seams.
// (TERRAIN_WHOLE = Infinity: one never-culled mesh of the whole map, as before)
const TERRAIN_CHUNK = 32, TERRAIN_WHOLE = 64;

function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const fx = x - xi, fz = z - zi;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SKY_VERT = `
varying vec3 vDir;
void main(){
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const SKY_FRAG = `
uniform vec3 uHorizon; uniform vec3 uZenith; uniform vec3 uSunDir; uniform float uSkyDim;
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uZenith, pow(h, 0.55));
  float s = max(dot(d, uSunDir), 0.0);
  col += vec3(1.0, 0.85, 0.6) * (pow(s, 350.0) * 2.0 + pow(s, 12.0) * 0.18);
  gl_FragColor = vec4(col * uSkyDim, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const WATER_VERT = `
varying vec3 vWorld;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const WATER_FRAG = `
uniform float uTime; uniform float uMapSize; uniform float uFogDensity;
uniform sampler2D uFow; uniform sampler2D uFowS; uniform sampler2D uDepth; uniform float uEdge;
uniform vec3 uSunDir; uniform vec3 uFogColor; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky; uniform sampler2D uGB;
varying vec3 vWorld;
void main(){
  vec2 p = vWorld.xz;
  float t = uTime;
  vec3 n1 = texture2D(uGB, p * 0.031 + vec2(t * 0.0065, t * 0.0040)).rgb, n2 = texture2D(uGB, mat2(0.8, -0.6, 0.6, 0.8) * p * 0.058 + vec2(-t * 0.0060, t * 0.0085)).rgb;
  vec2 g = (vec2(n1.b, n2.b) - 0.5) * 0.24 + (vec2(n1.r, n2.r) - 0.25) * 0.42;
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
  vec3 v = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  vec2 uv = p / uMapSize;
  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  float depth = mix(1.0, texture2D(uDepth, (p + 0.5 + (vec2(n1.b, n2.b) - 0.5) * 0.9) / (uMapSize + 1.0)).r, inside);
  float dk = 1.0 - exp(-depth * 3.2);
  vec3 col = mix(uShallow, uDeep, dk) * (0.90 + 0.22 * n1.b);
  col = mix(col, uSky, clamp(fres * 0.55 + 0.03, 0.0, 1.0));
  vec3 hv = normalize(uSunDir + v);
  float d = distance(cameraPosition, vWorld);
  col += vec3(1.0, 0.95, 0.82) * pow(max(dot(n, hv), 0.0), 90.0) * 0.55 * (1.0 - 0.45 * smoothstep(32.0, 56.0, d));
  // foam: a torn line along the shore, and thin crests that run in and break up
  float lap = depth * 26.0 + n1.b * 5.0 - t * 0.9;
  float foam = smoothstep(0.085, 0.0, depth + (n2.b - 0.5) * 0.10) * smoothstep(0.25, 0.7, n1.b + n2.r);
  foam = max(foam, smoothstep(0.80, 1.0, sin(lap)) * smoothstep(0.30, 0.05, depth) * smoothstep(0.45, 0.75, n2.b) * 0.7);
  foam *= inside;
  col = mix(col, vec3(0.93, 0.96, 0.95), foam * 0.8);
  float alpha = clamp(max(mix(0.30, 0.95, dk), foam * 0.8) + fres * 0.2, 0.0, 1.0);
  vec2 fo = max(-uv, uv - 1.0);
  float _f0 = texture2D(uFowS, clamp(uv, 0.0, 1.0)).r;
  float fws = _f0 + (fract(dot(floor(gl_FragCoord.xy), vec2(0.5, 0.25))) - 0.375) * 0.04 * _f0 * (1.0 - _f0);
  float fw = fws;
  if (uEdge > 0.5 && max(fo.x, fo.y) > 0.0) { float sp = (2.0 + max(fo.x, fo.y) * uMapSize) / uMapSize; float a = 0.0; for (int k = -4; k <= 4; k++) for (int q = -4; q <= 4; q++) a += texture2D(uFow, clamp(uv + vec2(float(k), float(q)) * sp * 0.25, 0.0, 1.0)).r; fw = a / 81.0 * (1.0 - smoothstep(0.0, 3.0, max(fo.x, fo.y) * uMapSize)); }   // outside the map: daylight within a few tiles, like the border hills
  fw = mix(fw, 1.0, (1.0 - uEdge) * smoothstep(0.5, 7.0, (length(max(fo * uMapSize + 24.0, 0.0)) - 24.0)));
  col *= mix(0.26, 1.0, fw);
  float ff = 1.0 - exp(-uFogDensity * uFogDensity * d * d);
  col = mix(col, uFogColor, ff);
  col *= mix(1.0, 1.0 - 0.96 * smoothstep(-3.0, 10.0, (length(max(fo * uMapSize + 24.0, 0.0)) - 24.0)), uEdge);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// (owner: "adaların etrafı kötü duruyor") the coast is cut from tiles, so it ran as square steps and
// little cliffs. View only: a copy of the heights is blurred in a narrow band around the waterline, so the shore
// becomes a soft slope and the waterline (where it crosses 0) a rounded curve. Inland and open sea are untouched.
function coastSmooth(map) {
  const N = map.size, W = N + 1, H0 = map.heights, T = map.tiles, H = Float32Array.from(H0);
  const wet = (tx, tz) => { if (tx < 0 || tz < 0 || tx >= N || tz >= N) return false; const t = T[tz * N + tx]; return t === 3 || t === 4; };
  const band = new Uint8Array(W * W);
  for (let vz = 0; vz < W; vz++) for (let vx = 0; vx < W; vx++) {
    let w = 0, l = 0;
    for (let dz = -3; dz <= 2; dz++) for (let dx = -3; dx <= 2; dx++) { const tx = vx + dx, tz = vz + dz; if (tx < 0 || tz < 0 || tx >= N || tz >= N) continue; if (wet(tx, tz)) w++; else l++; }
    if (w && l) band[vz * W + vx] = 1;
  }
  const tmp = new Float32Array(W * W);
  for (let pass = 0; pass < 6; pass++) {
    tmp.set(H);
    for (let vz = 1; vz < W - 1; vz++) for (let vx = 1; vx < W - 1; vx++) {
      const i = vz * W + vx; if (!band[i]) continue;
      tmp[i] = (H[i] * 4 + H[i - 1] + H[i + 1] + H[i - W] + H[i + W]) / 8;
    }
    H.set(tmp);
  }
  // (the shoreline wanders: no square ponds)
  tmp.set(H);
  for (let vz = 1; vz < W - 1; vz++) for (let vx = 1; vx < W - 1; vx++) { const i = vz * W + vx; if (band[i]) tmp[i] = H[i] + (vnoise(vx * 0.24 + 5, vz * 0.24 + 8) - 0.5) * 0.9; else tmp[i] = H[i]; }
  for (let vz = 1; vz < W - 1; vz++) for (let vx = 1; vx < W - 1; vx++) { const i = vz * W + vx; if (band[i]) H[i] = (tmp[i] * 4 + tmp[i - 1] + tmp[i + 1] + tmp[i - W] + tmp[i + W]) / 8; }
  return H;
}

// (owner 2026-12-22: "dağlık harita") where the map says mountain the picture climbs on: ridges and gullies on top of the
// sim's flat-headed hill, from nothing at the foot (units stand there) to full height four tiles in
function raiseMountains(map, H) {
  const N = map.size, W = N + 1, T = map.tiles, D = new Float32Array(W * W).fill(99), q = [];
  let any = false;
  for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
    let all = true;
    for (let k = 0; k < 4 && all; k++) { const a = clamp(x - (k & 1), 0, N - 1), b = clamp(z - (k >> 1), 0, N - 1); if (T[b * N + a] !== 5) all = false; }
    if (!all) { D[z * W + x] = 0; q.push(z * W + x); } else any = true;
  }
  if (!any) return null;
  for (let h = 0; h < q.length; h++) { const i = q[h], x = i % W, z = (i / W) | 0, d = D[i] + 1; if (d > 14) continue; if (x > 0 && D[i - 1] > d) { D[i - 1] = d; q.push(i - 1); } if (x < N && D[i + 1] > d) { D[i + 1] = d; q.push(i + 1); } if (z > 0 && D[i - W] > d) { D[i - W] = d; q.push(i - W); } if (z < N && D[i + W] > d) { D[i + W] = d; q.push(i + W); } }
  const C = new Float32Array(W * W), rid = (x, z) => { const v = 1 - Math.abs(vnoise(x, z) * 2 - 1); return v * v; };
  for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
    const i = z * W + x, d = Math.min(D[i], 14); if (!d) continue;
    const r = rid(x * 0.085 + 4, z * 0.085 + 9) * 0.6 + rid(x * 0.21 + 40, z * 0.21 + 2) * 0.3 + vnoise(x * 0.7, z * 0.7) * 0.18;
    C[i] = Math.pow(d, 0.82) * (0.34 + r * 1.02);
  }
  for (let i = 0; i < C.length; i++) H[i] += C[i];
  return C;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.quality = 'auto'; this.tier = firstTier();   // (hafif.js: what this machine can draw smoothly)
    this.time = 0;
    this.game = null;
    this.entityView = null;
    this.N = 96;

    let r;
    try {
      r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: TIERS[this.tier].aa, powerPreference: 'high-performance' }));
    } catch (err) {
      try {
        r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false }));
      } catch (err2) {
        const e = new Error('WebGL context could not be created');
        e.code = 'WEBGL_UNAVAILABLE';
        e.cause = err2;
        throw e;
      }
    }
    oldGL(r);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.outputColorSpace = THREE.SRGBColorSpace;
    // Shadow-only batches set their camera count to zero in onBeforeRender.
    // Three r160 otherwise binds a program, uniforms and VAO before noticing
    // the empty draw. Keep both passes' object callbacks and uploads intact.
    const submit = r.renderBufferDirect, ready = this.ready = new ReadyPrograms(r); this.eraSettled = eraSettled;      // (the loading screen of ui.js asks)
    r.debug.checkShaderErrors = typeof location !== 'undefined' && /[?&]gldebug\b/.test(location.search);   // (asking for errors waits for the driver)
    r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      if (geometry.drawRange.count === 0 || (object.isInstancedMesh && object.count === 0)) return;
      if (!ready.ok(material, object)) return;
      return submit.call(this, camera, scene, geometry, material, object, group);
    };
    r.shadowMap.enabled = TIERS[this.tier].shadow > 0;
    r.localClippingEnabled = true; // construction sites reveal buildings course by course
    r.shadowMap.type = TIERS[this.tier].soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    r.setPixelRatio(startPr(this.tier));
    // a lost WebGL context (driver reset, GPU memory) shows a black canvas: let the browser restore it
    canvas.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); console.warn('[Renderer] WebGL context lost'); this._ctxLost = true; }, false);
    canvas.addEventListener('webglcontextrestored', () => { console.warn('[Renderer] WebGL context restored'); this._ctxLost = false; this._arAvg = null; this._softFog.lost(); if (this._edges) this._edges.lost(); this.ready.lost(); }, false);

    this.scene = new THREE.Scene();
    // (Three.js Object3D.updateMatrix() sets matrixWorldNeedsUpdate = true, which forces every child in the scene
    //  to recompute its matrix even when child.matrixWorldAutoUpdate = false. The scene itself never moves.)
    this.scene.matrixAutoUpdate = false;
    this.scene.updateMatrix();
    this.scene.matrixWorld.copy(this.scene.matrix);
    this.scene.matrixWorldNeedsUpdate = false;
    this.scene.fog = new THREE.FogExp2(HORIZON, FOG_DENSITY);
    // depth precision (z-fighting): near follows the zoom (_updateCamera, 1 close up .. 4 zoomed out); far just past
    // the sky dome (radius 1200, centred on the camera)
    this.camera = new THREE.PerspectiveCamera(40, 1, 1, 1300);
    this.cam = { tx: 48, tz: 48, dist: 26, yaw: 0, pitch: 0.87 };
    this._c = { tx: 48, tz: 48, dist: 26, yaw: 0, pitch: 0.87 };

    // shared uniforms (fog of war, time)
    this._blankFow = new THREE.DataTexture(new Uint8Array([255]), 1, 1, ONE.data, THREE.UnsignedByteType);
    this._blankFow.needsUpdate = true;
    this._softFog = new SoftFog();
    this.shared = { uFow: { value: this._blankFow }, uFowS: { value: this._blankFow }, uMapSize: { value: 96 }, uTime: { value: 0 }, uEdge: { value: 0 } };
    this.sunDir = new THREE.Vector3(0.7, 0.44, 0.3).normalize();   // (style trial: a lower sun, longer shadows)

    // lights
    this.hemi = new THREE.HemisphereLight(0xd6eaff, 0x7a6845, 1.15);
    this.scene.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(0xffedcf, 3.0));
    sun.castShadow = TIERS[this.tier].shadow > 0;
    sun.shadow.mapSize.setScalar(TIERS[this.tier].shadow || 1024);
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.032;
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 260;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this._shadowHalf = 0;

    // sky dome
    this.skyU = {
      uHorizon: { value: new THREE.Color(HORIZON) },
      uZenith: { value: new THREE.Color(ZENITH) },
      uSkyDim: { value: 1 },   // (script maps: the sky dims with the world past the edge - no bright band above the dark)
      uSunDir: { value: this.sunDir },
    };
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(1200, 24, 12),
      new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false })
    );
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);

    this.fx = new Fx(this.scene);
    this.titanFx = new TitanFx(this.scene, this.fx, (x, z) => this.groundY(x, z)); this.titanFx.quality = this.tier; this._mouth = new THREE.Vector3(); this.riteView = new RiteView(this.scene, (x, z) => this.groundY(x, z));
    this._atmoAge = -1; this._atmoT = { h: new THREE.Color(HORIZON), z: new THREE.Color(ZENITH), s: new THREE.Color(0xffedcf), d: FOG_DENSITY };
    this._fogD = FOG_DENSITY; this._sunBoost = 0; this._celebrate = [];
    this.world = null;
    this._subs = [];
    this._markers = [];
    this._flashes = [];
    this._markerGeo = new THREE.RingGeometry(0.72, 0.9, 40).rotateX(-Math.PI / 2);
    this._ray = new THREE.Raycaster();
    this._v = new THREE.Vector3();
    this.floaters = new Floaters(this.camera); this._fv = new THREE.Vector3();
    this.shake = new Shake(); this.dmgNums = new DamageNumbers(this.camera);
    this.orderLines = new OrderLines(this.scene); this._olH = (x, z) => this.groundY(x, z); this._olC = (pid) => PLAYER_COLORS[pid] ?? 0xffffff;
    this._v2 = new THREE.Vector2();
    this._dummy = new THREE.Object3D();
    this._dummy.rotation.order = 'YXZ';
    this._camFr = new THREE.Frustum();
    this._frM = new THREE.Matrix4();
    this._wPt = new THREE.Vector3();
    this._worldMacro = null;
    this._warned = false;

    this._drawScene = () => this.renderer.render(this.scene, this.camera);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  // ---------------------------------------------------------------- helpers
  heightAt(x, z) {
    const N = this.N, H = this._heights;
    if (!H) return 0;
    x = clamp(x, 0, N - 0.0001); z = clamp(z, 0, N - 0.0001);
    const xi = x | 0, zi = z | 0, fx = x - xi, fz = z - zi, W = N + 1;
    const a = H[zi * W + xi], b = H[zi * W + xi + 1], c = H[(zi + 1) * W + xi], d = H[(zi + 1) * W + xi + 1];
    // match _buildTerrain() quad split along the b-c diagonal (fx + fz = 1)
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }
  // lowest terrain height across a small footprint radius r so rocks, bushes, grass and trees stay seated on slopes
  slopeGroundY(x, z, r = 0) {
    let y = this.heightAt(x, z);
    if (!(r > 0)) return y;
    const y1 = this.heightAt(x - r, z), y2 = this.heightAt(x + r, z), y3 = this.heightAt(x, z - r), y4 = this.heightAt(x, z + r);
    if (y1 < y) y = y1; if (y2 < y) y = y2; if (y3 < y) y = y3; if (y4 < y) y = y4;
    return y;
  }
  groundY(x, z) { return Math.max(this.heightAt(x, z), 0); }

  _fogAt(x, z) {
    const g = this.game;
    if (!g || !g.fog) return 2;
    const N = this.N, tx = clamp(x | 0, 0, N - 1), tz = clamp(z | 0, 0, N - 1);
    return g.fog[tz * N + tx];
  }

  /** Patch a built-in material: fog-of-war darkening (+ optional wind sway / hide when unexplored). Usable by other views too. */
  patchMaterial(mat, opt = {}) {
    const u = this.shared;
    const sway = opt.sway || 0, hide = !!opt.hide;
    const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey && mat.customProgramCacheKey.call(mat);   // keep a material's own patch (the mine glint)
    mat.onBeforeCompile = (sh, rr) => {
      if (prev) prev.call(mat, sh, rr);
      sh.uniforms.uFow = u.uFow; sh.uniforms.uFowS = u.uFowS; sh.uniforms.uMapSize = u.uMapSize; sh.uniforms.uTime = u.uTime; sh.uniforms.uEdge = u.uEdge;
      let bv = '#include <begin_vertex>\n';
      if (sway > 0) {
        sh.uniforms.uSway = { value: sway };
        bv += `#ifdef USE_INSTANCING
        float swP = instanceMatrix[3].x * 0.71 + instanceMatrix[3].z * 0.93;
        transformed.x += sin(uTime * 1.7 + swP) * uSway * position.y;
        transformed.z += cos(uTime * 1.3 + swP * 1.3) * (uSway * 0.7) * position.y;
        #endif\n`;
      }
      if (hide) {
        bv += `#ifdef USE_INSTANCING
        transformed *= step(0.02, texture2D(uFow, instanceMatrix[3].xz / uMapSize).r);   // (owner: no seed-like growing as the fog fades in; full size once explored)
        #endif\n`;
      }
      sh.vertexShader = 'uniform sampler2D uFow;\nuniform float uMapSize;\nuniform float uTime;\n' + (sway > 0 ? 'uniform float uSway;\n' : '') + 'varying vec2 vFowUv;\n' +
        sh.vertexShader
          .replace('#include <begin_vertex>', bv)
          .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 fowWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        fowWp = instanceMatrix * fowWp;
        #endif
        fowWp = modelMatrix * fowWp;
        vFowUv = fowWp.xz / uMapSize;`);
      // outside the map (opt.outside: the scenery around it): at the edge exactly the map's own fog shade (no seam),
      // then within a few tiles the full daylight of the map (owner: the land goes on, no dark band), and
      // far out a soft haze of the sky's fog colour
      const fowLine = opt.outside
        ? 'vec2 fo = max(-vFowUv, vFowUv - 1.0); float fd = (length(max(fo * uMapSize + 24.0, 0.0)) - 24.0);\n' +
          'vec2 fwc = clamp(vFowUv, 0.0, 1.0); float fwo = texture2D(uFowS, fwc).r;\n' +   // (owner: same soft sample as the map itself, so no bright seam line at the edge)
          'if (uEdge > 0.5 && fd > 0.0) { float sp = (2.0 + fd) / uMapSize; float a = 0.0; for (int k = -4; k <= 4; k++) for (int q = -4; q <= 4; q++) a += texture2D(uFow, clamp(vFowUv + vec2(float(k), float(q)) * sp * 0.25, 0.0, 1.0)).r; fwo = mix(fwo, a / 81.0, smoothstep(0.0, 2.0, fd)) * (1.0 - smoothstep(0.0, 3.0, fd)); }\n' +
          'gl_FragColor.rgb *= mix(mix(0.26, 1.0, fwo), 1.0, (1.0 - uEdge) * smoothstep(0.5, 7.0, fd));\n' +
          '#ifdef USE_FOG\ngl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, (1.0 - uEdge) * 0.3 * smoothstep(6.0, 90.0, fd));\n#endif\n' +
          // (owner, as 0 A.D. does it: on script maps the world past the edge sinks into darkness within ~10 tiles)
          'gl_FragColor.rgb *= mix(1.0, 1.0 - 0.96 * smoothstep(-3.0, 10.0, fd), uEdge);\n'   // (owner: dark, but the land out there still shows)
        : 'float _f0 = texture2D(uFowS, clamp(vFowUv, 0.0, 1.0)).r; float fws = _f0 + (fract(dot(floor(gl_FragCoord.xy), vec2(0.5, 0.25))) - 0.375) * 0.04 * _f0 * (1.0 - _f0);\n' +
          'gl_FragColor.rgb *= mix(0.26, 1.0, fws);\n';   // (owner: sight edges soft and natural, no tile steps)
      sh.fragmentShader = 'uniform sampler2D uFow;\nuniform sampler2D uFowS;\nuniform float uMapSize;\nuniform float uEdge;\nvarying vec2 vFowUv;\n' +
        sh.fragmentShader.replace('#include <dithering_fragment>', fowLine + '#include <dithering_fragment>');
    };
    mat.customProgramCacheKey = () => 'otuken_' + (sway > 0 ? 1 : 0) + '_' + (hide ? 1 : 0) + (opt.outside ? '_out' : '') + (prevKey ? '_' + prevKey : '');
    return mat;
  }

  // ---------------------------------------------------------------- world build
  setGame(game) {
    this._disposeWorld();
    this.game = game; this._far = null; this._farMat = null;
    this._ghostSpec = null;
    this._routePreview = null;
    this._warnedEV = false; this._warnedOL = false;
    if (this.orderLines) this.orderLines.clear();
    this._atmoAge = -1; this._sunBoost = 0; this._celebrate = [];
    this._arAvg = null; this._arT = performance.now() + 8000;   // (a world being built stutters: no measure of the machine)
    if (!game) return;
    loadNature();
    const map = game.map, N = (this.N = map.size);
    this._heights = coastSmooth(map); this._crest = raiseMountains(map, this._heights);   // (view only: the sim keeps map.heights)
    this.climateKey = climateOf(game.cfg); this.climate = CLIMATES[this.climateKey];
    this.hemi.groundColor.setHex(this.climate.snowy ? 0xb4c2c8 : this.climateKey === 'arid' ? 0x9a8458 : 0x7a6845);   // (light bounced off the ground)
    this.hemi.color.setHex(this.climate.hemi ? this.climate.hemi[0] : 0xd6eaff); this.hemi.intensity = this.climate.hemiI || 1.15; if (this.climate.hemi) this.hemi.groundColor.setHex(this.climate.hemi[1]);
    // (owner 2026-12-14: "gece olsun") the main menu's village stands under the moon, as the loading and login screens
    // do (the night steppe); every real match gets its daylight back here, since each new game comes through setGame
    this._night = !!(game.cfg && game.cfg.demo);
    this.renderer.toneMappingExposure = this._night ? NIGHT.exposure : 1.05;
    if (this._night) { this.hemi.color.setHex(NIGHT.hemi[0]); this.hemi.groundColor.setHex(NIGHT.hemi[1]); this.hemi.intensity = NIGHT.hemiI; }
    this.shared.uMapSize.value = N;
    this.world = new THREE.Group();
    this._worldMacro = new Map();
    this._worldBatches = new WorldBatches(this.world);
    this.scene.add(this.world);

    this._buildFow();
    this._buildTerrain();
    this._buildWater();
    this._buildTrees();
    this._buildDecor();
    if (this._night) this._buildHearthGlow(game);
    this.world.updateMatrixWorld(true);
    this.world.matrixAutoUpdate = false;
    this.world.matrixWorldAutoUpdate = false;

    const me0 = game.me ?? 0;
    const p0 = game.players && (game.players[me0] || game.players[0]);
    if (p0 && p0.startX != null) { this.cam.tx = p0.startX; this.cam.tz = p0.startZ; }
    else { this.cam.tx = N / 2; this.cam.tz = N / 2; }
    this.cam.dist = 26; this.cam.yaw = 0; this.cam.pitch = 0.87;
    Object.assign(this._c, this.cam);

    try {
      this.entityView = new EntityView(this.scene, game, { renderer: this, fx: this.fx });
    } catch (err) {
      console.error('[Renderer] EntityView failed', err);
      this.entityView = null;
    }
    this._subscribe();
  }

  _disposeWorld() {
    const ev = this.game && this.game.events;
    if (ev && ev.off) for (const [n, f] of this._subs) { try { ev.off(n, f); } catch (e) { /* ignore */ } }
    this._subs = [];
    if (this.entityView) { try { this.entityView.dispose(); } catch (e) { console.warn(e); } this.entityView = null; }
    if (this.world) {
      this._worldBatches.dispose();
      this._worldBatches = null;
      const keepGeo = new Set(), keepMap = new Set();
      this.world.traverse((o) => { if (o.geometry && o.geometry.userData.doga) keepGeo.add(o.geometry); });   // (the nature models are shared by every match)
      this.world.traverse((o) => {
        if (o.geometry && !keepGeo.has(o.geometry)) o.geometry.dispose();
        if (o.material) {
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) { if (m.map && !keepMap.has(m.map)) m.map.dispose(); m.dispose(); }
        }
      });
      this.scene.remove(this.world);
      this.world = null;
    }
    this._treeTexMat = null;
    for (const m of this._markers) { this.scene.remove(m.mesh); m.mesh.material.dispose(); }
    this._markers = [];
    for (const f of this._flashes) { this.scene.remove(f.mesh); f.mesh.material.dispose(); }
    this._flashes = [];
    if (this.floaters) this.floaters.clear();
    if (this.shake) { this.shake.clear(); this.dmgNums.clear(); }
    if (this.fowTex) { this.fowTex.dispose(); this.fowTex = null; }
    this._fowPrev = null; this._fowPrev32 = null; this._fowAct = null; this._fowInAct = null; this._fowActN = 0; this._fowFogRef = null; this._fowFog32 = null;
    if (this.depthTex) { this.depthTex.dispose(); this.depthTex = null; }
    this.shared.uFow.value = this.shared.uFowS.value = this._blankFow;
    this.trees = new Map(); this._treeIdx = new Map();
    this._falling = [];
    this.treeMeshes = null;
    this._worldMacro = null;
    this.decor = null; this._decorIdx = null; this._decorMeshes = null; this._decorMeta = null;
    this.terrain = null; this._terrChunks = null; this._terrNC = 0; this._seat = null;
    this.water = null;
  }

  _buildFow() {
    const N = this.N, n = N * N;
    this._fowData = new Uint8Array(n);
    this._fowCur = new Float32Array(n);
    this._fowPrev = new Uint8Array(n).fill(255);
    this._fowPrev32 = (n & 3) === 0 ? new Uint32Array(this._fowPrev.buffer) : null;
    this._fowAct = new Int32Array(n);
    this._fowInAct = new Uint8Array(n);
    this._fowActN = 0;
    this._fowFogRef = null; this._fowFog32 = null;
    // (owner: "soft yayılan bir aydınlık, dümdüz daire değil") the texture gets a blurred copy of the fog
    // (two box passes each way, ~4 tiles), so the light fades out softly round what units see
    this._fowBlur = new Uint8Array(n);
    this._fowMid = new Uint8Array(n);
    this._fowSums = [new Uint16Array(n), new Uint16Array(n)];
    this._fowLo = [new Int32Array(N), new Int32Array(N)];
    this._fowHi = [new Int32Array(N), new Int32Array(N)];
    const t = (this.fowTex = new THREE.DataTexture(this._fowBlur, N, N, ONE.data, THREE.UnsignedByteType));
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.needsUpdate = true;
    this.shared.uFow.value = t;
    this._fowVer = -1; this._fowFirst = true; this._fowAcc = 0;
  }

  _updateFow(dt) {
    const g = this.game;
    if (!g || !this.fowTex) return;
    const fog = g.fog, cur = this._fowCur, out = this._fowData, prev = this._fowPrev, n = out.length;
    const act = this._fowAct, inAct = this._fowInAct;
    if (this._fowFirst) {
      this._fowFirst = false;
      this._fowVer = g.fogVersion;
      this._fowAcc = 0;
      for (let i = 0; i < n; i++) {
        const f = fog ? fog[i] : 2;
        const target = f === 2 ? 255 : f === 1 ? 38 : 0;   // (owner: explored-but-unseen ground darker, 112 felt like an open map)
        cur[i] = target; out[i] = target; prev[i] = f; inAct[i] = 0;
      }
      this._fowActN = 0;
      this._fowSoft(); this.fowTex.needsUpdate = true;
      return;
    }
    let actN = this._fowActN;
    if (g.fogVersion !== this._fowVer) {
      this._fowVer = g.fogVersion;
      if (fog !== this._fowFogRef) {
        this._fowFogRef = fog;
        this._fowFog32 = (fog && this._fowPrev32 && (fog.byteOffset & 3) === 0 && fog.length === n) ? new Uint32Array(fog.buffer, fog.byteOffset, n >> 2) : null;
      }
      const f32 = this._fowFog32, p32 = this._fowPrev32;
      if (f32 && p32) {
        for (let w = 0, wn = f32.length; w < wn; w++) {
          if (f32[w] === p32[w]) continue;
          const base = w << 2;
          for (let j = 0; j < 4; j++) {
            const i = base + j, f = fog[i];
            if (f !== prev[i]) {
              prev[i] = f;
              if (!inAct[i]) { inAct[i] = 1; act[actN++] = i; }
            }
          }
        }
      } else {
        for (let i = 0; i < n; i++) {
          const f = fog ? fog[i] : 2;
          if (f !== prev[i]) {
            prev[i] = f;
            if (!inAct[i]) { inAct[i] = 1; act[actN++] = i; }
          }
        }
      }
    }
    if (actN === 0) { this._fowActN = 0; this._fowAcc = 0; return; }
    // Upload softened FOW texture at ~20 Hz instead of every 60-144 Hz frame (cuts texSubImage2D + SoftFog pass 3x).
    this._fowAcc += dt;
    if (this._fowAcc < 0.05) { this._fowActN = actN; return; }
    const fdt = this._fowAcc; this._fowAcc = 0;
    const step = fdt * 520;
    const sparse = actN < (n >> 4);
    let changed = false;
    for (let k = actN - 1; k >= 0; k--) {
      const i = act[k];
      const f = prev[i];
      const target = f === 2 ? 255 : f === 1 ? 38 : 0;   // (owner: explored-but-unseen ground darker, 112 felt like an open map)
      let c = cur[i];
      if (c !== target) {
        const d = target - c;
        c += d > step ? step : d < -step ? -step : d;
        cur[i] = c;
        const old = out[i];
        out[i] = c;
        if (out[i] !== old) {
          changed = true;
          if (sparse) {
            const z = (i / this.N) | 0, x = i - z * this.N;
            this._fowLo[0][z] = Math.min(this._fowLo[0][z], x);
            this._fowHi[0][z] = Math.max(this._fowHi[0][z], x);
          }
        }
      }
      if (c === target) { inAct[i] = 0; act[k] = act[--actN]; }
    }
    this._fowActN = actN;
    if (changed) { this._fowSoft(sparse); this.fowTex.needsUpdate = true; }
  }

  // Keep horizontal sums and the rounded first pass between frames. Each
  // changed byte affects at most two more tiles per axis per box pass.
  _fowSoft(incremental = false) {
    const N = this.N;
    if (!incremental) { this._fowLo[0].fill(0); this._fowHi[0].fill(N - 1); }
    for (let pass = 0; pass < 2; pass++) {
      const src = pass ? this._fowMid : this._fowData;
      const dst = pass ? this._fowBlur : this._fowMid;
      const sums = this._fowSums[pass], lo = this._fowLo[pass], hi = this._fowHi[pass];
      for (let z = 0; z < N; z++) {
        if (lo[z] > hi[z]) continue;
        const row = z * N, end = row + N - 1;
        const left = lo[z] = Math.max(0, lo[z] - 2);
        const right = hi[z] = Math.min(N - 1, hi[z] + 2);
        for (let i = row + left; i <= row + right; i++) {
          sums[i] = src[Math.max(row, i - 2)] + src[Math.max(row, i - 1)] + src[i]
            + src[Math.min(end, i + 1)] + src[Math.min(end, i + 2)];
        }
      }
      // Union five input spans per row. Walk contiguous memory even for
      // the vertical pass, clamping the sample rows at the map edges.
      const nextLo = this._fowLo[1], nextHi = this._fowHi[1];
      for (let z = 0; z < N; z++) {
        const a = Math.max(0, z - 2), b = Math.max(0, z - 1);
        const c = Math.min(N - 1, z + 1), d = Math.min(N - 1, z + 2);
        const left = Math.min(lo[a], lo[b], lo[z], lo[c], lo[d]);
        const right = Math.max(hi[a], hi[b], hi[z], hi[c], hi[d]);
        if (!pass) { nextLo[z] = left; nextHi[z] = right; }
        for (let x = left; x <= right; x++) {
          dst[z * N + x] = ((sums[a * N + x] + sums[b * N + x] + sums[z * N + x]
            + sums[c * N + x] + sums[d * N + x]) / 25) | 0;
        }
      }
    }
    this._fowLo[0].fill(N); this._fowHi[0].fill(-1);
  }

  _buildTerrain() {
    const map = this.game.map, N = this.N, W = N + 1, H = this._heights || map.heights, T = map.tiles;
    const pos = new Float32Array(W * W * 3), uv = new Float32Array(W * W * 2), col = new Float32Array(W * W * 3);
    for (let vz = 0; vz < W; vz++) for (let vx = 0; vx < W; vx++) {
      const i = vz * W + vx;
      pos[i * 3] = vx; pos[i * 3 + 1] = H[i]; pos[i * 3 + 2] = vz;
      uv[i * 2] = vx / 5; uv[i * 2 + 1] = vz / 5;
    }
    const idx = new Uint32Array(N * N * 6);
    let k = 0;
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const a = z * W + x, b = a + 1, c = a + W, d = c + 1;
      idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal.array;

    const K = this.climate || CLIMATES.temperate;
    const snowH = this.game && this.game.map && this.game.map.outer ? 10.5 : 8.5;   // (snow only on real peaks)
    const paint = (this._paint = new GroundPaint(K, snowH));
    // tiles within 4 of water: 1 at the shore, fading out
    const wetD = new Uint8Array(N * N).fill(9);
    for (let k = 0; k < N * N; k++) if (T[k] === 3 || T[k] === 4) wetD[k] = 0;
    for (let pass = 1; pass <= 4; pass++) for (let tz = 0; tz < N; tz++) for (let tx = 0; tx < N; tx++) { const k = tz * N + tx; if (wetD[k] < 9) continue; if ((tx > 0 && wetD[k - 1] === pass - 1) || (tx < N - 1 && wetD[k + 1] === pass - 1) || (tz > 0 && wetD[k - N] === pass - 1) || (tz < N - 1 && wetD[k + N] === pass - 1)) wetD[k] = pass; }
    const D = LAY(W * W), soil = new Float32Array(W * W), S = { grass: 0, earth: 0, sand: 0, wet: 0, rock: 0, wood: 0 };
    for (let vz = 0; vz < W; vz++) for (let vx = 0; vx < W; vx++) {
      const i = vz * W + vx; let n = 0, wl = 0;
      S.grass = S.earth = S.sand = S.wet = S.rock = S.wood = 0;
      // (the sixteen tiles round the vertex, the near four counting most: kinds hand over within three tiles)
      for (let dz = -2; dz <= 1; dz++) for (let dx = -2; dx <= 1; dx++) {
        const tx = vx + dx, tz = vz + dz; if (tx < 0 || tz < 0 || tx >= N || tz >= N) continue;
        const k = tz * N + tx, t = T[k], w = (dx === -1 || dx === 0 ? 3 : 1) * (dz === -1 || dz === 0 ? 3 : 1); n += w;
        if (t === 0) { if (K.sandy) S.sand += w * .5; S.grass += w; } else if (t === 1) S.earth += w; else if (t === 2) { const q = K.sandy || K.dirt ? 1 : [1, 1, .55, .22, .1][Math.min(4, wetD[k])]; S.sand += w * q; S.grass += w * (1 - q); } else if (t === 5) S.rock += w; else if (t === 6) S.wood += w; else S.wet += w;
        const wd = wetD[k]; if (wd >= 1 && wd <= 4) wl += w * (5 - wd) / 4;
      }
      if (n) { S.grass /= n; S.earth /= n; S.sand /= n; S.rock /= n; S.wood /= n; S.wet /= n; wl /= n; }
      paint.at(vx, vz, H[i], nrm[i * 3 + 1], S, wl);
      const c = paint.c, L = paint.lay, j = i * 4;
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      D.lay[j] = L[0]; D.lay[j + 1] = L[1]; D.lay[j + 2] = L[2]; D.lay[j + 3] = L[3]; D.snow[i] = paint.snow;
      soil[i] = Math.max(L[0], L[1], L[3]);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    setLayers(geo, D); geo.userData.soil = soil;
    const mat = groundMaterial(K);
    this.patchMaterial(mat);
    this._seat = new Uint8Array(N * N);   // per tile: decor (1) / trees (2) to seat again on the next terrain patch there
    this._terrChunks = null;
    const mesh = this.terrain = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.world.add(mesh);
    if (N > TERRAIN_WHOLE) {
      // Keep one vertex buffer and reuse the original full-size index buffer
      // for the ordered subset of chunks visible to the camera.
      geo.index.setUsage(THREE.DynamicDrawUsage);
      const TC = TERRAIN_CHUNK, nC = Math.ceil(N / TC), chunks = [];
      for (let cz = 0; cz < nC; cz++) for (let cx = 0; cx < nC; cx++) {
        const x0 = cx * TC, z0 = cz * TC, x1 = Math.min(N, x0 + TC), z1 = Math.min(N, z0 + TC);
        const ci = new Uint32Array((x1 - x0) * (z1 - z0) * 6);
        let q = 0;
        for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
          const a = z * W + x, b = a + 1, c = a + W, d = c + 1;
          ci[q++] = a; ci[q++] = c; ci[q++] = b; ci[q++] = b; ci[q++] = c; ci[q++] = d;
        }
        const m = { x0, z0, x1, z1, indices: ci, sphere: new THREE.Sphere(), id: chunks.length };
        this._terrBound(m);
        chunks.push(m);
      }
      mesh.chunks = []; mesh.previous = [];
      this._terrChunks = chunks; this._terrNC = nC;
    }

    // dark skirt under the map so edges do not show sky
    const skirt = new THREE.Mesh(new THREE.PlaneGeometry(N + 600, N + 600).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1b3a4a }));
    skirt.position.set(N / 2, -3.2, N / 2);
    this.world.add(skirt);
    const start = this.world.children.length;
    try {
      this._buildBorderHills();
      for (const mesh of this.world.children.slice(start)) this._worldBatches.scenery.push(new Scenery(mesh));
    } catch (err) { console.warn('[Renderer] border hills', err); }
  }

  // Natural hills around the map (view only; the simulation never sees them): a ring of rolling, rocky,
  // partly snowy hills that rises from the map's edge, with pines on the lower slopes, so the world does not
  // end in a cut-off edge. Fog of war darkens them like the map edge next to them.
  // (owner: no frame round the map) a map script built the world far past the edge (map.outer): show it
  // as it is - same ground types, heights, water and woods - so the land just runs on; past it, it fades into haze
  _buildOuter(O) {
    const N = this.N, B = O.B, M = O.M, MV = M + 1, hv = O.hv, T = O.t, K = this.climate || CLIMATES.temperate;
    this.shared.uEdge.value = 1; this.skyU.uSkyDim.value = 0.04;
    const hAt = (x, z) => {
      const X = clamp(x + B, 0, M - 0.001), Z = clamp(z + B, 0, M - 0.001), x0 = X | 0, z0 = Z | 0, fx = X - x0, fz = Z - z0, i = z0 * MV + x0;
      const ho = (hv[i] + (hv[i + 1] - hv[i]) * fx) * (1 - fz) + (hv[i + MV] + (hv[i + MV + 1] - hv[i + MV]) * fx) * fz;
      // at the edge the ground is exactly the map's own (whatever the game did to it since), easing to the world's in 6 tiles
      const ex = clamp(x, 0, N), ez = clamp(z, 0, N), dd = Math.max(Math.abs(x - ex), Math.abs(z - ez)); if (dd >= 6) return ho;
      const W1 = N + 1, gx = Math.min(N - 1, ex | 0), gz = Math.min(N - 1, ez | 0), u = ex - gx, w = ez - gz, j = gz * W1 + gx, MH = this._heights;
      const hm = (MH[j] + (MH[j + 1] - MH[j]) * u) * (1 - w) + (MH[j + W1] + (MH[j + W1 + 1] - MH[j + W1]) * u) * w;
      let t = dd / 6; t = t * t * (3 - 2 * t); return hm + (ho - hm) * t;
    };
    const tAt = (x, z) => T[clamp(Math.floor(z + B), 0, M - 1) * M + clamp(Math.floor(x + B), 0, M - 1)];
    const inside = (x, z) => x > 0.5 && z > 0.5 && x < N - 0.5 && z < N - 0.5;
    const dOut = (x, z) => Math.max(x < 0 ? -x : x > N ? x - N : 0, z < 0 ? -z : z > N ? z - N : 0);
    const R = B + 260;
    const build = (S, keep) => {
      const G = Math.round((N + 2 * R) / S) + 1, verts = [], idx = [], id = new Int32Array(G * G).fill(-1);
      const cellOk = (i, j) => { if (i < 0 || j < 0 || i >= G - 1 || j >= G - 1) return false; const x = -R + (i + 0.5) * S, z = -R + (j + 0.5) * S; return keep(x, z); };
      for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
        if (!cellOk(i, j) && !cellOk(i - 1, j) && !cellOk(i, j - 1) && !cellOk(i - 1, j - 1)) continue;
        const x = -R + i * S, z = -R + j * S;
        id[j * G + i] = verts.length / 3; verts.push(x, hAt(x, z) - (inside(x, z) ? 0.6 : 0), z);
      }
      for (let j = 0; j < G - 1; j++) for (let i = 0; i < G - 1; i++) if (cellOk(i, j)) { const a = id[j * G + i], b = id[j * G + i + 1], cc = id[(j + 1) * G + i], d = id[(j + 1) * G + i + 1]; idx.push(a, cc, b, b, cc, d); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      const nv = verts.length / 3, uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3);
      for (let v = 0; v < nv; v++) { uv[v * 2] = verts[v * 3] / 5; uv[v * 2 + 1] = verts[v * 3 + 2] / 5; }
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      const nrm = geo.attributes.normal.array, D = LAY(nv), S1 = {};
      for (let v = 0; v < nv; v++) {
        const x = verts[v * 3], z = verts[v * 3 + 2];
        S1.grass = S1.earth = S1.sand = S1.wet = S1.rock = S1.wood = 0;
        for (let k = 0; k < 4; k++) { const t = tAt(x + (k & 1 ? .8 : -.8), z + (k & 2 ? .8 : -.8)); S1[t === 0 ? 'grass' : t === 1 ? 'earth' : t === 2 ? 'sand' : t === 5 ? 'rock' : t === 6 ? 'wood' : 'wet'] += .25; }
        this._outGround(v, x, verts[v * 3 + 1], z, nrm[v * 3 + 1], S1, dOut(x, z), col, D);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); setLayers(geo, D);
      const mesh = new THREE.Mesh(geo, this.patchMaterial(groundMaterial(K), { outside: true }));
      mesh.receiveShadow = true; mesh.frustumCulled = false; this.world.add(mesh);
    };
    build(1, (x, z) => !(x > 2 && z > 2 && x < N - 2 && z < N - 2) && dOut(x, z) < B - 2);
    build(6, (x, z) => dOut(x, z) >= B - 8);
    // grass tufts and a few flowers beyond the edge, as thick as on the map near it, thinning out into the dark
    {
      const tufts = [];
      for (let z = -16; z < N + 16; z += 0.9) for (let x = -16; x < N + 16; x += 0.9) {
        const dd = dOut(x, z); if (dd <= 0) continue;
        const jx = x + (hash2((x * 9) | 0, (z * 7) | 0) - 0.5) * 0.9, jz = z + (hash2((x * 5) | 0, (z * 13) | 0) - 0.5) * 0.9, t = tAt(jx, jz);
        if (t !== 0 && t !== 1 || hash2((jx * 17) | 0, (jz * 19) | 0) < 0.55 + dd / 16 * 0.4) continue;
        tufts.push(jx, hAt(jx, jz), jz);
      }
      const n = tufts.length / 3;
      if (n) {
        const im = this._farPlants('ot', n);
        const bc = (K.blade || [K.grass2]).map((cc) => new THREE.Color(cc)), fl = (K.flowers || []).map((cc) => new THREE.Color(cc));
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
        for (let k = 0; k < n; k++) {
          const x = tufts[k * 3], z = tufts[k * 3 + 2], r = hash2((x * 31) | 0, (z * 29) | 0);
          q.setFromAxisAngle(up, r * 6.283); const sc = 0.8 + r * 0.6; sv.set(sc, sc, sc); p.set(x, tufts[k * 3 + 1] - 0.02, z);
          m.compose(p, q, sv); im.setMatrixAt(k, m); im.setColorAt(k, bc[k % bc.length]);   // (no flower-coloured tufts)
        }
        im.castShadow = false; im.receiveShadow = false; im.frustumCulled = false; this.world.add(im);
      }
    }
    // woods: one tree per forest tile beyond the edge, round crowns like the map's own
    const spots = [];
    for (let z = -B; z < N + B; z++) for (let x = -B; x < N + B; x++) {
      if (x >= -1 && z >= -1 && x <= N && z <= N) continue;
      if (tAt(x + 0.5, z + 0.5) !== 6) continue;
      const jx = x + 0.5 + (hash2(x * 7, z * 3) - 0.5) * 0.8, jz = z + 0.5 + (hash2(x * 5, z * 11) - 0.5) * 0.8;
      spots.push(jx, hAt(jx, jz), jz);
    }
    const n = spots.length / 3; if (!n) return;
    const im = this._farPlants(TREES_OF[0][0], n);
    const lc = K.leaf.map((cc) => new THREE.Color(cc)), m = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (let k = 0; k < n; k++) {
      const x = spots[k * 3], y = spots[k * 3 + 1], z = spots[k * 3 + 2], r = hash2((x * 31) | 0, (z * 17) | 0);
      q.setFromAxisAngle(up, r * 6.283); const sc = 0.9 + r * 0.6; sv.set(sc, sc, sc); p.set(x, y - 0.05, z);
      m.compose(p, q, sv); im.setMatrixAt(k, m); im.setColorAt(k, lc[k % lc.length]);
    }
    im.castShadow = false; im.receiveShadow = false; im.frustumCulled = false; this.world.add(im);
  }

  // one vertex of the land past the map: painted like the map's own ground; near the edge it runs on from the edge
  // vertex next to it and hands over within a wandering 6-14 tiles
  _outGround(v, x, y, z, ny, share, dd, col, D) {
    const N = this.N, P = this._paint.at(x, z, y, ny, share, share.wet), L = P.lay;
    let r = P.c.r, g = P.c.g, b = P.c.b, sn = P.snow, l0 = L[0], l1 = L[1], l2 = L[2], l3 = L[3];
    const G = this.terrain && this.terrain.geometry.attributes;
    if (G && G.aLay && dd < 16) {
      const k = clamp(Math.round(z), 0, N) * (N + 1) + clamp(Math.round(x), 0, N), c = G.color.array, q = G.aLay.array;
      let t = 1 - clamp(dd / (6 + vnoise(x * 0.07 + 9, z * 0.07 + 4) * 8), 0, 1); t = t * t * (3 - 2 * t);
      r += (c[k * 3] - r) * t; g += (c[k * 3 + 1] - g) * t; b += (c[k * 3 + 2] - b) * t; sn += (G.aSnow.array[k] - sn) * t;
      l0 += (q[k * 4] - l0) * t; l1 += (q[k * 4 + 1] - l1) * t; l2 += (q[k * 4 + 2] - l2) * t; l3 += (q[k * 4 + 3] - l3) * t;
    }
    col[v * 3] = r; col[v * 3 + 1] = g; col[v * 3 + 2] = b; D.snow[v] = sn;
    D.lay[v * 4] = l0; D.lay[v * 4 + 1] = l1; D.lay[v * 4 + 2] = l2; D.lay[v * 4 + 3] = l3;
  }

  // plants past the map's edge: the light shape, no shadows
  _farPlants(name, n) {
    const m = new THREE.InstancedMesh(this._natureLook(name), this._farMat || (this._farMat = this.patchMaterial(leafMaterial((this.climate || {}).snowy), { outside: true })), n);
    m.userData.doga = name; (this._far = this._far || []).push(m); return m;
  }

  _buildBorderHills() {
    this.shared.uEdge.value = 0; this.skyU.uSkyDim.value = 1;
    { const O = this.game && this.game.map && this.game.map.outer; if (O) return this._buildOuter(O); }
    const N = this.N, H = this._heights, W = N + 1, B = 40, S = 1;      // ring width (tiles), grid step
    const edgeH = (x, z) => { const cx = clamp(Math.round(x), 0, N), cz = clamp(Math.round(z), 0, N); return H[cz * W + cx]; };
    // (owner: no "you are inside the borders" feel) the world runs on past the edge: the ground keeps its
    // own height for a while (how far wanders with noise, so there is no straight line) before it rises into hills,
    // and water at the edge flows on outward, winding a little, so rivers and seas do not stop at a wall
    const side = (x, z) => { const ox = x < 0 ? -x : x > N ? x - N : 0, oz = z < 0 ? -z : z > N ? z - N : 0; return ox >= oz ? 0 : 1; };
    // (owner: "dış çevre de değişmesi lazım") the land beyond the edge differs per map and per direction:
    // around the map a few seeded control points each pick alpine peaks, low hills, flat lowland, open sea or
    // stepped mesas; they blend smoothly with the angle, so one side may be mountains and another a coast
    let sseed = 0; for (let k = 0; k < 24; k++) sseed = (sseed * 31 + Math.round(H[((k * 7919) % (W * W))] * 1000)) | 0;
    const shh = (k) => { let h = Math.imul(sseed ^ (k * 2654435761), 1274126177); h ^= h >>> 15; h = Math.imul(h, 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
    const SO = shh(1) * 500, NC = 5, CTL = [];
    const STY = [[1, 1, 0, 0], [0.35, 0.15, 0, 0], [0.15, 0.05, 0, 0], [0.2, 0, 1, 0], [0.7, 0.35, 0, 1]];   // [top, mountains, sea, mesa]
    for (let k = 0; k < NC; k++) CTL.push(STY[(shh(10 + k) * STY.length) | 0]);
    const styleAt = (x, z) => {
      let a = (Math.atan2(z - N / 2, x - N / 2) / (Math.PI * 2) + 1 + shh(3)) % 1 * NC; const i0 = Math.floor(a) % NC, i1 = (i0 + 1) % NC; let t = a - Math.floor(a); t = t * t * (3 - 2 * t);
      const A = CTL[i0], Bq = CTL[i1]; return [A[0] + (Bq[0] - A[0]) * t, A[1] + (Bq[1] - A[1]) * t, A[2] + (Bq[2] - A[2]) * t, A[3] + (Bq[3] - A[3]) * t];
    };
    const hAt = (x, z) => {
      const ox = x < 0 ? -x : x > N ? x - N : 0, oz = z < 0 ? -z : z > N ? z - N : 0;
      const d = Math.max(ox, oz);
      if (d <= 0) return edgeH(x, z);
      const sd = side(x, z);
      const wob = (vnoise(d * 0.045 + (sd ? 13 : 57), (sd ? x : z) * 0.02 + 3) - 0.5) * Math.min(d, 40) * 0.5;
      const e = sd ? edgeH(x + wob, z) : edgeH(x, z + wob);
      const n1 = vnoise(x * 0.06 + 11 + SO, z * 0.06 + 5), n2 = vnoise(x * 0.17 + 3, z * 0.17 + 29 + SO);
      const s0 = 2 + vnoise(x * 0.035 + 23, z * 0.035 + 61) * 14 + vnoise(x * 0.11 + 7, z * 0.11 + 2) * 6;
      const rise = clamp((d - s0) / 34, 0, 1), foot = rise * rise * (3 - 2 * rise);
      const top = 2.6 + n1 * 6.5 + n2 * 1.6 + Math.min(1, Math.max(0, (d - 20) / 24)) * 2.5;
      const far = Math.min(1, Math.max(0, (d - 22) / 70)), mtn = far * (0.4 + far * 0.6) * (vnoise(x * 0.011 + 71 + SO, z * 0.011 + 13) * 30 + vnoise(x * 0.034 + 5, z * 0.034 + 41 + SO) * 10 + Math.pow(vnoise(x * 0.02 + 9 + SO, z * 0.02 + 3), 3) * 18);
      const roll = (n2 - 0.5) * 0.5 * Math.min(1, d / 6);
      if (e < 0) return e;
      // near water that runs on outward, the land stays low (river banks, a coast), not a wall
      let wd = 12; for (let k = 1; k < 12; k++) { const a = sd ? edgeH(x + wob + k, z) : edgeH(x, z + wob + k), b = sd ? edgeH(x + wob - k, z) : edgeH(x, z + wob - k); if (a < 0 || b < 0) { wd = k; break; } }
      const bank = clamp((wd - 1) / 10, 0, 1), bk = bank * bank * (3 - 2 * bank);
      const base = Math.max(e, 0.05), st = styleAt(x, z);
      let hh = base + roll * (1 - foot) + (foot * top * st[0] + mtn * st[1]) * bk;
      if (st[3] > 0.01) { const q = Math.floor(hh / 2.6) * 2.6, fr = hh - q; hh += ((q + Math.min(1, fr * 4) * 2.6 * 0.15) - hh) * st[3] * foot; }
      hh = Math.max(hh, 0.12);
      if (st[2] > 0.01) { const sea = clamp((d - s0 * 0.6) / 10, 0, 1) * st[2]; hh = hh + (-1.3 - hh) * sea * sea * (3 - 2 * sea); }
      return hh;
    };
    const distOut = (x, z) => Math.max(x < 0 ? -x : x > N ? x - N : 0, z < 0 ? -z : z > N ? z - N : 0);
    // signed: outside the map the distance to it, inside MINUS the distance to the nearest edge. (The grids pick
    // their cells with it; distOut is 0 everywhere inside, so the near grid used to cover the WHOLE map 0.3 under
    // the terrain - wasted triangles, and it showed through wherever a foundation lowered the ground.)
    const sdist = (x, z) => { const o = distOut(x, z); return o > 0 ? o : -Math.min(x, z, N - x, N - z); };
    // one grid over [-R, N+R] with step S; keep(cellDist) picks the cells; drop lowers it (the far grid sits
    // a little under the near one where they overlap, so no seam shows)
    const grid = (R, S, keep, drop, near) => {
      const G = Math.round((N + 2 * R) / S) + 1, verts = [], idx = [], id = new Int32Array(G * G).fill(-1);
      const cellOk = (i, j) => i >= 0 && j >= 0 && i < G - 1 && j < G - 1 && keep(sdist(-R + (i + 0.5) * S, -R + (j + 0.5) * S));
      for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
        if (!cellOk(i, j) && !cellOk(i - 1, j) && !cellOk(i, j - 1) && !cellOk(i - 1, j - 1)) continue;
        const x = -R + i * S, z = -R + j * S;
        id[j * G + i] = verts.length / 3;
        // (near grid: only its part under the map is lowered; at the edge it meets the map's own heights)
        verts.push(x, hAt(x, z) - (near ? (distOut(x, z) > 0 || !(x > 0 && z > 0 && x < N && z < N) ? 0 : drop) : drop), z);
      }
      for (let j = 0; j < G - 1; j++) for (let i = 0; i < G - 1; i++) {
        if (!cellOk(i, j)) continue;
        const a = id[j * G + i], b = id[j * G + i + 1], cc = id[(j + 1) * G + i], d = id[(j + 1) * G + i + 1];
        idx.push(a, cc, b, b, cc, d);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      const uv = new Float32Array((verts.length / 3) * 2);
      for (let v = 0; v < verts.length / 3; v++) { uv[v * 2] = verts[v * 3] / 5; uv[v * 2 + 1] = verts[v * 3 + 2] / 5; }
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const nrm = geo.attributes.normal.array, nv = verts.length / 3, col = new Float32Array(nv * 3), D = LAY(nv), S1 = { grass: 0, earth: 0, sand: 0, wet: 0, rock: 0, wood: 0 };
      if (near) {   // normals from the height field itself (as the map's terrain has them): no shading seam at the edge
        for (let v = 0; v < nv; v++) {
          const x = verts[v * 3], z = verts[v * 3 + 2], gx = (hAt(x + 1, z) - hAt(x - 1, z)) / 2, gz = (hAt(x, z + 1) - hAt(x, z - 1)) / 2, l = Math.hypot(gx, 1, gz);
          nrm[v * 3] = -gx / l; nrm[v * 3 + 1] = 1 / l; nrm[v * 3 + 2] = -gz / l;
        }
      }
      for (let v = 0; v < nv; v++) {
        const x = verts[v * 3], y = verts[v * 3 + 1] + (near ? 0 : drop), z = verts[v * 3 + 2];
        S1.wood = clamp((vnoise(x * 0.09 + 50, z * 0.09 + 20) - 0.45) * 3, 0, 0.8) * (y > 0.4 && y < 6.4 ? 1 : 0); S1.rock = clamp((y - 8) / 7, 0, 0.7); S1.grass = 1 - S1.wood - S1.rock; S1.wet = y < -0.1 ? 1 : 0;
        this._outGround(v, x, y > 8 ? y * 0.55 : y, z, nrm[v * 3 + 1], S1, distOut(x, z), col, D);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); setLayers(geo, D);
      const mesh = new THREE.Mesh(geo, this.patchMaterial(groundMaterial(this.climate || CLIMATES.temperate), { outside: true }));
      mesh.receiveShadow = true; mesh.frustumCulled = false;
      this.world.add(mesh);
      return mesh;
    };
    grid(B, 2, (d) => d > -2, 0.6, true);           // near hills: 2-tile cells, reaching 2 tiles under the map's edge (0.6 below it)
    grid(340, 8, (d) => d >= 34, 0.6);              // far mountains to the horizon: 8-tile cells (cheap), under the fog
    // pines on the lower, not too steep slopes
    const spots = [];
    for (let z = -B + 1; z < N + B - 1; z += 2.1) for (let x = -B + 1; x < N + B - 1; x += 2.1) {
      const ox = x < 0 ? -x : x > N ? x - N : 0, oz = z < 0 ? -z : z > N ? z - N : 0, d = Math.max(ox, oz);
      if (d < 3) continue;
      const jx = x + (hash2((x * 7) | 0, (z * 7) | 0) - 0.5) * 1.3, jz = z + (hash2((x * 13) | 0, (z * 3) | 0) - 0.5) * 1.3;
      const y = hAt(jx, jz), slope = Math.abs(hAt(jx + 0.6, jz) - y) + Math.abs(hAt(jx, jz + 0.6) - y);
      if (y < 0.3 || y > 6.4 || slope > 1.1) continue;
      // the woods thicken gradually with distance (where they start wanders), so they do not begin in a line at the edge
      const tStart = 2 + vnoise(jx * 0.05 + 77, jz * 0.05 + 19) * 16, dens = clamp((d - tStart) / 14, 0, 1);
      if (vnoise(jx * 0.09 + 50, jz * 0.09 + 20) < 0.48 || hash2((jx * 5) | 0, (jz * 5) | 0) < 0.25 + (1 - dens) * 0.75) continue;
      spots.push(jx, y, jz);
    }
    const n = spots.length / 3; if (!n) return;
    const leaf = this._farPlants(TREES_OF[1][0], n);
    const pc = (this.climate || CLIMATES.temperate).pine.map((c) => new THREE.Color(c));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (let k = 0; k < n; k++) {
      const x = spots[k * 3], y = spots[k * 3 + 1], z = spots[k * 3 + 2], r = hash2((x * 31) | 0, (z * 17) | 0);
      q.setFromAxisAngle(up, r * 6.283); const sc = 0.9 + r * 0.8; s.set(sc, sc * (0.9 + hash2(k, 3) * 0.4), sc); p.set(x, y - 0.05, z);
      m.compose(p, q, s); leaf.setMatrixAt(k, m); leaf.setColorAt(k, pc[k & 3]);
    }
    leaf.castShadow = false; leaf.receiveShadow = false; leaf.frustumCulled = false; this.world.add(leaf);
  }

  // a ground chunk's bounding sphere from the heights of its own vertices (around its box, a hair wider)
  _terrBound(m) {
    const { x0, z0, x1, z1 } = m, W = this.N + 1, H = this._heights;
    this._terrDirty = true;
    let lo = Infinity, hi = -Infinity;
    for (let z = z0; z <= z1; z++) for (let x = x0, i = z * W + x0; x <= x1; x++, i++) { const h = H[i]; if (h < lo) lo = h; if (h > hi) hi = h; }
    const s = m.sphere;
    s.center.set((x0 + x1) / 2, (lo + hi) / 2, (z0 + z1) / 2);
    s.radius = Math.hypot((x1 - x0) / 2, (hi - lo) / 2, (z1 - z0) / 2) + 0.05;
  }
  _cullTerrain(fr) {
    if (!this._terrChunks || (!this._terrDirty && this._worldBatches.projection.equals(this._frM))) return;
    this._terrDirty = false;
    const mesh = this.terrain, list = mesh.chunks, prev = mesh.previous;
    list.length = 0;
    for (const c of this._terrChunks) if (fr.intersectsSphere(c.sphere)) {
      c.depth = this._worldBatches.point.copy(c.sphere.center).applyMatrix4(this._frM).z;
      list.push(c);
    }
    list.sort((a, b) => a.depth - b.depth || a.id - b.id);
    mesh.visible = list.length > 0;
    if (list.length === prev.length && list.every((c, i) => c === prev[i])) return;
    mesh.previous = list; mesh.chunks = prev;
    const g = mesh.geometry, idx = g.index;
    let n = 0;
    for (const c of list) { idx.array.set(c.indices, n); n += c.indices.length; }
    g.setDrawRange(0, n);
    if (n) {
      idx.clearUpdateRanges();
      idx.addUpdateRange(0, n);
      idx.needsUpdate = true;
    }
  }
  // the sim changed heights in a rectangle of vertices (a levelled foundation): move those terrain vertices and
  // recompute their normals (the heights array is shared with the sim, units and buildings follow by themselves)
  _patchTerrain(r) {
    const t = this.terrain; if (!t || !r || !this._seat) return;
    const N = this.N, W = N + 1, H = this._heights, pos = t.geometry.attributes.position, nrm = t.geometry.attributes.normal;
    const x0 = Math.max(0, r.x0 - 1), z0 = Math.max(0, r.z0 - 1), x1 = Math.min(N, r.x1 + 1), z1 = Math.min(N, r.z1 + 1);
    // the view keeps its own coast-smoothed copy of the heights: take the sim's new ground (a building's
    //  level pad) into it first, or the patch redrew the old slope and the pad never showed; the shore keeps its smoothing
    { const S = this.game && this.game.map && this.game.map.heights; if (S && S !== H) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = z * W + x; if (S[i] > -0.05) H[i] = S[i] + (this._crest ? this._crest[i] : 0); } }
    const h = (x, z) => H[clamp(z, 0, N) * W + clamp(x, 0, N)];
    // (every building asks for its patch and most find the ground as it already is: what really changed is tracked,
    //  so an unchanged patch uploads nothing and re-seats nothing)
    const P = pos.array, Q = nrm.array, seat = this._seat;
    let pLo = 1e9, pHi = -1, nLo = 1e9, nHi = -1;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const i = z * W + x, j = i * 3;
      if (P[j + 1] !== H[i]) {
        P[j + 1] = H[i];
        if (i < pLo) pLo = i; pHi = i;
        // decor and trees sit on the lowest ground within their radius (under a tile): every tile this vertex reaches
        for (let tz = Math.max(0, z - 2), tzE = Math.min(N - 1, z + 1); tz <= tzE; tz++) for (let tx = Math.max(0, x - 2), txE = Math.min(N - 1, x + 1); tx <= txE; tx++) seat[tz * N + tx] = 3;
      }
      const nx = h(x - 1, z) - h(x + 1, z), nz = h(x, z - 1) - h(x, z + 1), l = Math.hypot(nx, 2, nz);
      const a = Q[j], b = Q[j + 1], c = Q[j + 2];
      Q[j] = nx / l; Q[j + 1] = 2 / l; Q[j + 2] = nz / l;
      if (Q[j] !== a || Q[j + 1] !== b || Q[j + 2] !== c) { if (i < nLo) nLo = i; nHi = i; }
    }
    this._terrRange(pos, pLo, pHi); this._terrRange(nrm, nLo, nHi);
    if (pHi >= pLo && this._terrChunks) {   // (heights moved: the chunks that hold these vertices get their bounds again)
      const TC = TERRAIN_CHUNK, nC = this._terrNC;
      for (let cz = Math.max(0, Math.floor((z0 - 1) / TC)), czE = Math.min(nC - 1, Math.floor(z1 / TC)); cz <= czE; cz++)
        for (let cx = Math.max(0, Math.floor((x0 - 1) / TC)), cxE = Math.min(nC - 1, Math.floor(x1 / TC)); cx <= cxE; cx++) this._terrBound(this._terrChunks[cz * nC + cx]);
    }
    // re-seat decor (grass, flowers, rocks) and standing trees inside the levelled area so they never float above a lowered bank
    // (only on tiles whose ground moved since they were last seated: what stands on the others is where it would be put again)
    const idx = this._decorMeshes ? this._decorIdx : null, ms = this._decorMeshes, metas = this._decorMeta, tIdx = this.trees ? this._treeIdx : null;
    const tx1 = Math.min(N - 1, x1), tz1 = Math.min(N - 1, z1);
    for (let tz = z0; tz <= tz1; tz++) for (let tx = x0; tx <= tx1; tx++) {
      const key = tz * N + tx, f = seat[key];
      if (f & 1) {
        seat[key] = f & 2;
        const list = idx && idx.get(key);
        if (list) for (let k = 0; k < list.length; k++) {
          const p = list[k], mi = p >> 16, ii = p & 0xffff, m = ms[mi], arr = m.instanceMatrix.array, off = ii * 16;
          if (arr[off] === 0 && arr[off + 5] === 0 && arr[off + 10] === 0) continue; // hidden under a building
          const x = arr[off + 12], z = arr[off + 14], mt = metas && metas[mi];
          const rad = mt ? mt[ii * 2] : 0, sink = mt ? mt[ii * 2 + 1] : -0.02;
          const old = arr[off + 13];
          arr[off + 13] = this.slopeGroundY(x, z, rad) + sink;
          if (arr[off + 13] !== old) { m.instanceMatrix.needsUpdate = true; this._worldBatches.dirty = true; }
        }
      }
      const tl = tIdx && tIdx.get(key);
      if (tl) for (let k = 0; k < tl.length; k++) {
        const rec = tl[k];
        if (rec.fall >= 0 || rec.x < x0 || rec.x > x1 || rec.z < z0 || rec.z > z1) continue;
        const y = f & 2 ? this.slopeGroundY(rec.x, rec.z, 0.2) - 0.04 : rec.y;
        // (the matrix is the one already there unless the ground or the wood left in the tree changed)
        if (y === rec.y && rec.e.amount === rec.amt) continue;
        rec.y = y; rec.amt = rec.e.amount;
        this._setTree(rec, this._amtScale(rec), 0);
      }
      // (a tile on the far edge of the box is only partly inside it: its trees beyond the edge are still to be seated)
      if ((f & 2) && tx + 1 <= x1 && tz + 1 <= z1) seat[key] &= 1;
    }
  }
  // part of a terrain attribute changed (vertices lo..hi): only that span is sent to the GPU, not the whole map's
  // buffer (three r160 update ranges; the spans of one frame are joined; without them everything is sent as before)
  _terrRange(attr, lo, hi) {
    if (hi < lo) return;   // (nothing moved: nothing to send)
    attr.needsUpdate = true;
    const R = attr.updateRanges;
    if (!R || !attr.addUpdateRange) return;
    let s = lo * 3, e = (hi + 1) * 3;
    for (let i = R.length - 1; i >= 0; i--) {
      const r = R[i];
      if (s > r.start + r.count || e < r.start) continue;
      if (r.start < s) s = r.start;
      if (r.start + r.count > e) e = r.start + r.count;
      R.splice(i, 1); i = R.length;   // (the grown span may now touch another one)
    }
    if (R.length >= 8) { for (const r of R) { if (r.start < s) s = r.start; if (r.start + r.count > e) e = r.start + r.count; } R.length = 0; }
    attr.addUpdateRange(s, e - s);
  }
  // standing trees by tile (z * N + x, clamped into the map), so a terrain patch visits only its own box
  _treeIdxAdd(rec) {
    const N = this.N, key = clamp(Math.floor(rec.z), 0, N - 1) * N + clamp(Math.floor(rec.x), 0, N - 1);
    let l = this._treeIdx.get(key);
    if (!l) this._treeIdx.set(key, l = []);
    l.push(rec);
  }
  _treeIdxDel(rec) {
    const N = this.N, key = clamp(Math.floor(rec.z), 0, N - 1) * N + clamp(Math.floor(rec.x), 0, N - 1), l = this._treeIdx && this._treeIdx.get(key);
    if (!l) return;
    const i = l.indexOf(rec);
    if (i >= 0) { l[i] = l[l.length - 1]; l.pop(); }
    if (!l.length) this._treeIdx.delete(key);
  }

  _buildWater() {
    const N = this.N, W = N + 1, H = this._heights || this.game.map.heights;
    const d = new Uint8Array(W * W);
    for (let i = 0; i < d.length; i++) d[i] = clamp(-H[i] / 1.4, 0, 1) * 255;
    const dt = (this.depthTex = new THREE.DataTexture(d, W, W, ONE.data, THREE.UnsignedByteType));
    dt.magFilter = dt.minFilter = THREE.LinearFilter;
    dt.needsUpdate = true;
    this.waterU = {
      uTime: this.shared.uTime, uMapSize: this.shared.uMapSize, uFow: this.shared.uFow, uFowS: this.shared.uFowS, uEdge: this.shared.uEdge,
      uGB: { value: groundTextures()[1] }, uDepth: { value: dt }, uSunDir: { value: this.sunDir },
      uFogColor: { value: new THREE.Color(HORIZON) }, uFogDensity: { value: FOG_DENSITY },
      uDeep: { value: new THREE.Color((this.climate || CLIMATES.temperate).deep) }, uShallow: { value: new THREE.Color((this.climate || CLIMATES.temperate).shallow) },
      uSky: { value: new THREE.Color(0xa9d2f2) },
    };
    const mat = new THREE.ShaderMaterial({ uniforms: this.waterU, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, transparent: true, depthWrite: false });
    const w = (this.water = new THREE.Mesh(new THREE.PlaneGeometry(N + 600, N + 600).rotateX(-Math.PI / 2), mat));
    w.position.set(N / 2, 0, N / 2);
    w.renderOrder = 1;
    this.world.add(w);
  }

  _foliageGeo(parts) {
    const gs = parts.map((g) => (g.index ? g.toNonIndexed() : g));
    const geo = mergeGeometries(gs);
    geo.computeBoundingBox();
    const p = geo.attributes.position, y0 = geo.boundingBox.min.y, y1 = geo.boundingBox.max.y;
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const k = 0.62 + 0.5 * ((p.getY(i) - y0) / (y1 - y0));
      c[i * 3] = k; c[i * 3 + 1] = k; c[i * 3 + 2] = k;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return geo;
  }

  _addToWorldChunk(mesh, cx, cz) {
    mesh.matrixAutoUpdate = false;
    mesh.matrixWorldAutoUpdate = false;
    mesh.updateMatrix();
    mesh.matrixWorld.copy(mesh.matrix);
    mesh.matrixWorldNeedsUpdate = false;
    if (!this._worldMacro) { this.world.add(mesh); return; }
    const key = Math.floor(cx / WORLD_MACRO) + ',' + Math.floor(cz / WORLD_MACRO);
    let wc = this._worldMacro.get(key);
    if (!wc) {
      const group = new THREE.Group();
      group.visible = false;   // source data only, drawn by WorldBatches
      group.matrixAutoUpdate = false; group.matrixWorldAutoUpdate = false;
      group.updateMatrix(); group.matrixWorld.copy(group.matrix); group.matrixWorldNeedsUpdate = false;
      this.world.add(group);
      this._worldMacro.set(key, wc = { group, box: new THREE.Box3(), sphere: new THREE.Sphere() });
    }
    wc.group.add(mesh);
    const bs = mesh.boundingSphere;
    if (bs) {
      const r = bs.radius + 2, p = this._wPt;
      wc.box.expandByPoint(p.set(bs.center.x - r, bs.center.y - r, bs.center.z - r));
      wc.box.expandByPoint(p.set(bs.center.x + r, bs.center.y + r, bs.center.z + r));
      wc.box.getBoundingSphere(wc.sphere);
    }
  }

  _buildTrees() {
    this.trees = new Map(); this._treeIdx = new Map();
    this._falling = [];
    const list = [];
    for (const e of this.game.entities.values()) if (e.kind === 'resource' && e.type === 'tree') list.push(e);
    const KT = this.climate || CLIMATES.temperate;
    this._leafMat = this.patchMaterial(leafMaterial(KT.snowy), { sway: 0.012, hide: true });
    loadNature();
    // Trees are drawn in chunks of TREE_CHUNK x TREE_CHUNK tiles, each its own instanced mesh with a bounding
    // sphere: the camera and the sun's shadow camera skip every chunk they do not see (one mesh for the whole map
    // drew all forests twice a frame, the biggest GPU cost on large maps).
    // (owner: the round low-poly tree mixed in, in stands, for variety) pines mostly up high, round trees
    // mostly low; a slow noise turns whole stands to the other kind
    const kindOf = (e) => (e.variant & 8 ? (e.variant & 4 ? 1 : 0) : this._treeKind(e.x, e.z, this.heightAt(e.x, e.z)));   // (the sim decides the kind: wood differs)
    const keyOf = (sp, x, z) => sp + ':' + Math.floor(x / TREE_CHUNK) + ':' + Math.floor(z / TREE_CHUNK);
    const caps = new Map();
    for (const e of list) { const k = keyOf(this._treeSpecies(kindOf(e), e.x, e.z), e.x, e.z); caps.set(k, (caps.get(k) || 0) + 1); }
    this.treeMeshes = new Map();
    // the chunk of a tree, made when first needed (room for a few trees added later)
    this._treeChunk = (sp, x, z) => {
      const key = keyOf(sp, x, z);
      let tm = this.treeMeshes.get(key);
      if (!tm) {
        const n = (caps.get(key) || 0) + 24, cx = (Math.floor(x / TREE_CHUNK) + 0.5) * TREE_CHUNK, cz = (Math.floor(z / TREE_CHUNK) + 0.5) * TREE_CHUNK;
        const m = new THREE.InstancedMesh(this._natureLook(sp), this._leafMat, n);
        m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = true;
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        // (fixed sphere around the chunk: trees only ever shrink or fall inside it)
        m.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, 3, cz), TREE_CHUNK * 0.75 + 3);
        this._addToWorldChunk(m, cx, cz);
        tm = { mesh: m, n: 0, cap: n, sp };
        this.treeMeshes.set(key, tm);
      }
      return tm;
    };
    this._leafCols = [KT.leaf.map((c) => new THREE.Color(c)), KT.pine.map((c) => new THREE.Color(c))];
    for (const e of list) this._addTree(e);
    this._treeScan = 0;
    this._treeV = natureVersion();
  }

  _natureLook(k) { return natureGeo(k) || plainNature(k); }
  _natureSwap() {
    this._worldBatches.dirty = true;
    for (const tm of this.treeMeshes.values()) tm.mesh.geometry = this._natureLook(tm.sp);
    for (const m of [...(this._decorMeshes || []), ...(this._far || [])]) if (m.userData.doga) m.geometry = natureGeo(m.userData.doga) || m.geometry;
  }
  // the tree of its kind with two crowns or three
  _treeSpecies(kind, x, z) {
    return TREES_OF[kind][hash2(x * 7.7, z * 3.9) < 0.6 ? 0 : 1];
  }

  // 1 = pine, 0 = round tree: by height, a slow noise flips some stands so both kinds show up in places (view only)
  _treeKind(x, z, y) {
    const n = vnoise(x * 0.05 + 13, z * 0.05 + 71);
    return y > 3.0 ? (n < 0.3 ? 0 : 1) : (n > 0.62 ? 1 : 0);
  }

  _addTree(e) {
    if (!this.treeMeshes || this.trees.has(e.id)) return;
    const y = this.slopeGroundY(e.x, e.z, 0.2);
    const kind = e.variant & 8 ? (e.variant & 4 ? 1 : 0) : this._treeKind(e.x, e.z, y);   // (old saves: by height and noise)
    const sp = this._treeSpecies(kind, e.x, e.z), tm = this._treeChunk(sp, e.x, e.z);
    if (tm.n >= tm.cap) return;
    const v = (e.variant | 0) & 3;
    const h = hash2(e.x * 3.3, e.z * 5.1);
    const rec = {
      e, kind, tm, idx: tm.n++, x: e.x, y: y - 0.04, z: e.z,
      s: (e.scale || 1) * (0.85 + v * 0.09 + h * 0.2), sy: 0.9 + hash2(e.z, e.x) * 0.3,
      rot: h * Math.PI * 2, amt: e.amount, fall: -1,
    };
    this.trees.set(e.id, rec); this._treeIdxAdd(rec);
    tm.mesh.count = tm.n;
    this._setTree(rec, this._amtScale(rec), 0);
    const c = this._leafCols[kind][v].clone().multiplyScalar(0.92 + h * 0.25);
    tm.mesh.setColorAt(rec.idx, c);
    tm.mesh.instanceColor.needsUpdate = true;
  }

  _amtScale(rec) {
    const e = rec.e;
    const m = e.maxAmount || e.amount || 1;
    return 0.72 + 0.28 * clamp((e.amount || 0) / m, 0, 1);
  }

  _setTree(rec, mul, tilt) {
    this._worldBatches.dirty = true;
    const d = this._dummy, tm = rec.tm;
    d.position.set(rec.x, rec.y, rec.z);
    d.rotation.set(tilt, rec.rot, 0);
    const s = rec.s * mul;
    d.scale.set(s, s * rec.sy, s);
    d.updateMatrix();
    tm.mesh.setMatrixAt(rec.idx, d.matrix);
    tm.mesh.instanceMatrix.needsUpdate = true;
  }

  _fellTree(e) {
    const rec = this.trees && this.trees.get(e.id);
    if (!rec || rec.fall >= 0) return;
    rec.fall = 0;
    this._falling.push(rec);
    if (this._fogAt(rec.x, rec.z) === 2) {
      this.fx.burst('leaf', rec.x, rec.y + 1.4, rec.z);
      this.fx.burst('wood', rec.x, rec.y + 0.3, rec.z);
    }
  }

  _updateTrees(dt) {
    if (!this.treeMeshes) return;
    if (this._treeV !== natureVersion()) { this._treeV = natureVersion(); this._natureSwap(); }   // (the rock models arrived)
    // falling animation
    for (let i = this._falling.length - 1; i >= 0; i--) {
      const rec = this._falling[i];
      rec.fall += dt;
      const t = rec.fall;
      if (t >= 1.5) {
        this._setTree(rec, 0, 0);
        this.trees.delete(rec.e.id); this._treeIdxDel(rec);
        this._falling.splice(i, 1);
        if (this._fogAt(rec.x, rec.z) === 2) this.fx.burst('dust', rec.x, rec.y + 0.1, rec.z);
      } else {
        const k = Math.min(t / 0.9, 1);
        const mul = t > 1.0 ? 1 - (t - 1.0) / 0.5 : 1;
        this._setTree(rec, this._amtScale(rec) * Math.max(mul, 0.001), k * k * 1.45);
      }
    }
    // amount-based shrink (throttled)
    this._treeScan -= dt;
    if (this._treeScan <= 0) {
      this._treeScan = 0.5;
      for (const rec of this.trees.values()) {
        if (rec.fall >= 0) continue;
        if (rec.e.amount !== rec.amt) { rec.amt = rec.e.amount; this._setTree(rec, this._amtScale(rec), 0); }
      }
    }
  }

  _buildDecor() {
    const map = this.game.map, N = this.N, T = map.tiles;
    const rnd = mulberry((this.game.cfg && this.game.cfg.seed) || 1337);
    const d = this._dummy;
    const KD = this.climate || CLIMATES.temperate;
    const CH = 16, cs = Math.ceil(N / CH);
    const put = (map, x, y, z, matEl, col, rad, sink) => {
      const ck = Math.floor(z / CH) * cs + Math.floor(x / CH);
      let c = map.get(ck);
      if (!c) map.set(ck, c = { mats: [], cols: col ? [] : null, meta: [], x0: x, x1: x, y0: y, y1: y, z0: z, z1: z });
      else {
        if (x < c.x0) c.x0 = x; else if (x > c.x1) c.x1 = x;
        if (y < c.y0) c.y0 = y; else if (y > c.y1) c.y1 = y;
        if (z < c.z0) c.z0 = z; else if (z > c.z1) c.z1 = z;
      }
      for (let m = 0; m < 16; m++) c.mats.push(matEl[m]);
      c.meta.push(rad, sink);
      if (col) c.cols.push(col);
    };
    const DA = this.terrain ? this.terrain.geometry.userData.soil : null, DW = N + 1;
    const soilAt = (x, z) => DA ? DA[Math.round(z) * DW + Math.round(x)] || 0 : 0;
    const buildChunks = (bk, geo, mat, cast, recv) => {
      const out = [], metas = [];
      for (const c of bk.values()) {
        const cnt = c.mats.length >> 4;
        const m = new THREE.InstancedMesh(geo, mat, cnt);
        m.instanceMatrix.array.set(c.mats);
        m.instanceMatrix.needsUpdate = true;
        if (c.cols) {
          for (let i = 0; i < cnt; i++) m.setColorAt(i, c.cols[i]);
          if (m.instanceColor) m.instanceColor.needsUpdate = true;
        }
        const mx = (c.x0 + c.x1) * 0.5, my = (c.y0 + c.y1) * 0.5, mz = (c.z0 + c.z1) * 0.5;
        const rx = (c.x1 - c.x0) * 0.5, ry = (c.y1 - c.y0) * 0.5, rz = (c.z1 - c.z0) * 0.5;
        m.boundingSphere = new THREE.Sphere(new THREE.Vector3(mx, my, mz), Math.hypot(rx, ry, rz) + 1.5);
        m.frustumCulled = true;
        m.castShadow = cast; m.receiveShadow = recv;
        this._addToWorldChunk(m, mx, mz);
        out.push(m);
        metas.push(new Float32Array(c.meta));
      }
      return { out, metas };
    };
    const isW = (t) => t === 3 || t === 4, cOf = (l, k = 1) => l.map((c) => new THREE.Color(c).multiplyScalar(k)), one = [new THREE.Color(1, 1, 1)];
    const near = (x, z, rr, f) => { for (let zz = Math.max(0, (z | 0) - rr); zz <= Math.min(N - 1, (z | 0) + rr); zz++) for (let xx = Math.max(0, (x | 0) - rr); xx <= Math.min(N - 1, (x | 0) + rr); xx++) if (f(T[zz * N + xx])) return true; return false; };
    // how far inside a mountain a tile lies (0: not one)
    const deep = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) deep[i] = T[i] === 5 ? 9 : 0;
    for (let p = 1; p < 9; p++) for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const i = z * N + x; if (deep[i] === 9 && ((x > 0 && deep[i - 1] === p - 1) || (x < N - 1 && deep[i + 1] === p - 1) || (z > 0 && deep[i - N] === p - 1) || (z < N - 1 && deep[i + N] === p - 1))) deep[i] = p; }
    const kaya = this.patchMaterial(rockMaterial(KD), { hide: true }), bitki = (sway, grass) => this.patchMaterial(leafMaterial(KD.snowy, grass), { sway, hide: true });
    const dry = cOf([0xc9a25a, 0xb88a46, 0xd8b878]), blade = cOf(KD.blade), reed = cOf(KD.blade).map((c) => c.lerp(new THREE.Color(0x7d8a3a), 0.35)), leafy = cOf(KD.leaf, .85), A = N * N, ot = bitki(0.26, true);
    const clump = (x, z, k) => vnoise(x * 0.21 + k, z * 0.21 + k * 1.7);
    // [model, how many, colours, size from, to, sink, radius, group, casts a shadow, material, where(tile, x, z, soil)]
    const L = [
      ['ot', Math.min(5000, A * .2 | 0), blade, .8, 1.8, -.02, .09, 0, false, ot, (t, x, z, s) => t === 0 && s < .4 && clump(x, z, 3) > .42],
      ['ot2', Math.min(2200, A * .07 | 0), dry, .5, 1.0, -.02, .09, 0, false, ot, (t, x, z, s) => (t === 0 || t === 2) && s > .2 && s < .95 && clump(x, z, 17) > .4],
      ['kaya', Math.min(700, A * .020 | 0), one, .35, 1.0, -.05, .2, 2, true, kaya, (t, x, z, s) => (t === 0 || t === 2 || t === 1) && s > .25 && clump(x, z, 41) > .45],
      ['kaya2', Math.min(420, A * .011 | 0), one, .5, 1.5, -.06, .24, 2, true, kaya, (t, x, z, s) => t !== 5 && !isW(t) && (near(x, z, 2, (q) => q === 5) || (s > .5 && clump(x, z, 29) > .62))],
      ['cali', Math.min(420, A * .011 | 0), leafy, .7, 1.5, -.05, .24, 1, true, bitki(0.05), (t, x, z, s) => !KD.snowy && ((t === 6 && rnd() < .5) || (t === 0 && s < .6 && (near(x, z, 2, (q) => q === 6) || near(x, z, 3, isW)) && clump(x, z, 51) > .5))],
      ['saz', KD.snowy ? 0 : Math.min(1500, A * .026 | 0), reed, .8, 1.4, -.05, .15, 1, false, bitki(0.16), (t, x, z) => (t === 0 || t === 2 || t === 3) && near(x, z, 1, isW) && clump(x, z, 7) > .5],
    ];
    const G3 = [{ out: [], metas: [] }, { out: [], metas: [] }, { out: [], metas: [] }];
    const lay = (name, bk, mat, cast, grp) => { const b = buildChunks(bk, natureGeo(name) || plainNature(name), mat, cast, true); for (const m of b.out) m.userData.doga = name; G3[grp].out.push(...b.out); G3[grp].metas.push(...b.metas); };
    for (const [name, n, cols, s0, s1, sink, rad, grp, cast, mat, ok] of L) {
      const bk = new Map(); let c = 0;
      for (let i = 0; i < n * 14 && c < n; i++) {
        const x = 1 + rnd() * (N - 2), z = 1 + rnd() * (N - 2), ti = (z | 0) * N + (x | 0), t = T[ti];
        if (!ok(t, x, z, soilAt(x, z)) || (map.blocked && map.blocked[ti] && grp === 2)) continue;
        if (this.heightAt(x, z) < (name === 'saz' ? -.12 : .1)) continue;
        const s = s0 + rnd() * (s1 - s0), gy = this.slopeGroundY(x, z, rad * s) + sink * s;
        d.rotation.set(0, rnd() * 6.28, 0); d.position.set(x, gy, z); d.scale.set(s, s * (.8 + rnd() * .4), s); d.updateMatrix();
        put(bk, x, gy, z, d.matrix.elements, cols[(rnd() * cols.length) | 0], rad * s, sink * s); c++;
      }
      lay(name, bk, mat, cast, grp);
    }
    // outcrops on the mountains: slabs along the foot, tall ones towards the ridge
    const crag = { sarp: new Map(), sivri: new Map(), sarp2: new Map() };
    for (let z = 1; z < N - 1; z++) for (let x = 1; x < N - 1; x++) {
      const q = deep[z * N + x]; if (!q) continue;
      const h = hash2(x * 1.7 + 3, z * 2.3 + 9); if (h > (q === 1 ? .20 : .13)) continue;
      const u = hash2(x * 5.1, z * 4.7), name = q >= 3 && u < .5 ? 'sivri' : u < .75 ? 'sarp' : 'sarp2', s = Math.min(.62 + q * .22 + u * .35, 1.9);
      const cx = x + .5, cz = z + .5, gy = this.slopeGroundY(cx, cz, .7 * s) - .12 * s;
      d.rotation.set((h * 20 % 1 - .5) * .22, u * 6.28, (h * 37 % 1 - .5) * .22); d.position.set(cx, gy, cz); d.scale.set(s, s * (.85 + h * 2), s); d.updateMatrix();
      put(crag[name], cx, gy, cz, d.matrix.elements, one[0], .7 * s, -.12 * s);
    }
    for (const k of Object.keys(crag)) lay(k, crag[k], kaya, true, 2);
    const grass = G3[0].out, flowers = G3[1].out, rocks = G3[2].out;
    this.decor = { grass, flowers, rocks };
    if (!TIERS[this.tier].grass) for (const m of [...grass, ...flowers]) m.visible = false;
    d.rotation.set(0, 0, 0);
    // tile -> decor instances (packed meshIndex * 2^16 + instance), so buildings / rails can hide what they cover
    const idx = new Map(), meshes = grass.concat(flowers, rocks);
    this._decorMeta = G3[0].metas.concat(G3[1].metas, G3[2].metas);
    for (let k = 0; k < meshes.length; k++) {
      const m = meshes[k], arr = m.instanceMatrix.array;
      for (let i = 0; i < m.count; i++) {
        const tx = Math.floor(arr[i * 16 + 12]), tz = Math.floor(arr[i * 16 + 14]);
        if (tx < 0 || tz < 0 || tx >= N || tz >= N) continue;
        const key = tz * N + tx; let a = idx.get(key); if (!a) idx.set(key, a = []); a.push(k * 65536 + i);
      }
    }
    this._decorIdx = idx; this._decorMeshes = meshes;
    const bs = this.game && this.game.buildings; if (bs) for (const b of bs) if (b && !b.dead) this._hideDecor(b);
  }
  // scale to zero the decor instances (grass / flowers / rocks) on a building's footprint tiles
  _hideDecor(b) {
    const idx = this._decorIdx, ms = this._decorMeshes; if (!idx || !ms || !b) return;
    const N = this.N, s = b.size || 1, tx0 = b.tx != null ? b.tx : Math.floor(b.x - s / 2), tz0 = b.tz != null ? b.tz : Math.floor(b.z - s / 2);
    const Z = this._zeroM || (this._zeroM = new THREE.Matrix4().makeScale(0, 0, 0));
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) {
      const a = idx.get((tz0 + j) * N + tx0 + i); if (!a) continue;
      this._worldBatches.dirty = true;
      for (const p of a) { const m = ms[(p / 65536) | 0]; if (!m) continue; m.setMatrixAt(p & 65535, Z); m.instanceMatrix.needsUpdate = true; }
      idx.delete((tz0 + j) * N + tx0 + i);
    }
  }

  // ---------------------------------------------------------------- events -> particles
  _subscribe() {
    const g = this.game, ev = g.events;
    if (!ev || !ev.on) return;
    const on = (n, f) => {
      const w = (p) => { try { f(p || {}); } catch (err) { if (!this._warned) { this._warned = true; console.warn('[Renderer] fx handler', n, err); } } };
      ev.on(n, w); this._subs.push([n, w]);
    };
    const vis = (x, z) => this._fogAt(x, z) === 2;
    // the camera trembles for what falls or lands near where the player looks (never over the menu's village)
    const jolt = (k, x, z) => { if (!this._night) this.shake.hit(k, Math.hypot(x - this._c.tx, z - this._c.tz), this._c.dist); };
    // how strong a titan's blow is, with all its owner has learnt, against the same titan fresh from the gate
    const titanPow = (a) => { const U = UNITS[a.type], p = g.players[a.owner], m = p && p.mods; return m ? Math.min(1.7, Math.pow((U.atk + ((m.atk && m.atk[U.cls]) || 0)) * (1 + ((m.atkMul && m.atkMul[U.cls]) || 0)) / U.atk, 1.4) * Math.pow(U.atk / 48, .3)) : 1; };
    this.titanFx.clear(); this.riteView.clear();
    this.titanFx.onLand = (x, z, hard, strong, of) => { if (!vis(x, z)) return; jolt(Math.min(.95, TIER.titanHit * hard * (this.tier === 'low' ? .6 : 1)), x, z); if (strong > 0 && this.entityView) this.entityView.toss(x, z, 2.6 * strong, strong, of); };
    if (this.entityView) { this.entityView.onStep = (x, z, big) => { this.titanFx.step(x, z, Math.min(1.7, big / 3.4)); jolt(.10, x, z); }; this.entityView.onSlam = (x, z) => { jolt(TIER.titanHit * 1.2, x, z); }; }
    on('titan-rise', ({ id, type, owner, x, z }) => {
      if (this.entityView) this.entityView.rise(id, x, z); if (!vis(x, z)) return;
      const c = (g.players[owner] || {}).civ || ''; this.titanFx.rise(c, x, z, type === 'evren' || (type === 'tugrul' && c !== 'bizans' && c !== 'cin'));
    });
    // a titan strikes (titan-fx.js): the giant's club lands before him, the flying ones' breath takes its time to the target
    on('attack', ({ attacker: a, target: t }) => {
      const U = a && t && UNITS[a.type]; if (!U || !U.titan || !vis(t.x, t.z)) return;
      const dx = t.x - a.x, dz = t.z - a.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, civ = (g.players[a.owner] || {}).civ || '';
      if (a.type !== 'tugrul' && a.type !== 'evren') {
        const r = Math.max(1.6, Math.min(d, 3.4));
        this.titanFx.strike(a.type, civ, a.x + ux * r, a.z + uz * r, ux, uz, t.kind === 'building', this.entityView ? this.entityView.blowDelay(a.id) : 0, titanPow(a), a.owner); return;
      }
      const T = Math.max(0.14, 0.1 + d / 22) + (this.entityView ? this.entityView.blowDelay(a.id) * .5 : 0), m = this.entityView && this.entityView.mouthOf(a.id, this._mouth);
      if (m) this.titanFx.breath(a.type, civ, m.x, m.y, m.z, t.x, this.groundY(t.x, t.z) + 0.7, t.z, T);
      this.titanFx.strike(a.type, civ, t.x, t.z, ux, uz, t.kind === 'building', T, titanPow(a), a.owner);
    });
    on('hit', ({ target, x, y, z, proj, dmg }) => {
      const px = x != null ? x : target && target.x, pz = z != null ? z : target && target.z;
      if (px == null || !vis(px, pz)) return;
      const py = y != null ? y : this.groundY(px, pz) + 0.8;
      if (proj === 'cannonball' || proj === 'stone') jolt(TIER.shot, px, pz);
      // how much it took: the viewer's own (red) and the foes of the viewer (gold)
      const me = g.me ?? 0;
      if (dmg > 0 && target && target.owner >= 0 && !this._night && (target.owner === me || g.isEnemy(me, target.owner))) this.dmgNums.add(target.id, px, py + (target.kind === 'building' ? 1.2 : 0.7), pz, dmg, target.owner === me, this._c.dist, this._fv);
      if (proj === 'cannonball') { this.fx.burst('explosion', px, py, pz); this.fx.burst('flash', px, py, pz); this.fx.burst('debris', px, py - 0.4, pz); this.fx.burst('dust', px, py - 0.5, pz); return; }
      if (proj === 'alevkusu') { jolt(TIER.shot * 1.6, px, pz); this.fx.burst('explosion', px, py, pz); this.fx.burst('flash', px, py, pz); this.fx.burst('debris', px, py, pz); this.fx.burst('dust', px, py - .4, pz); return; }
      if (proj === 'stone') { this.fx.burst('dust', px, py, pz); this.fx.burst('debris', px, py - 0.4, pz); this.fx.burst('stone', px, py, pz); }
      if (target && target.kind === 'building') this.fx.burst(proj ? 'dust' : 'spark', px, py, pz);
      else if (target && target.kind === 'unit') {
        const siege = target.type === 'ram' || target.type === 'catapult' || target.type === 'cannon' || target.type === 'artillery';
        this.fx.burst(siege ? 'spark' : 'blood', px, py, pz);
      } else this.fx.burst('hit', px, py, pz);
    });
    // a healer's pulse (Game._healTick): soft green motes on the friends she healed that this viewer can see
    on('heal', ({ targets }) => {
      if (!targets || !targets.length || !this.fx.burst) return;
      let n = 0;
      for (const t of targets) {
        if (n >= 6) break;
        if (!t || t.dead || t.aboard || t.garrisoned || !g.isEntityVisible(t)) continue;
        this.fx.burst('heal', t.x, this.groundY(t.x, t.z) + 0.56, t.z); n++;
      }
    });
    // the gods' one-time powers (src/sim/kut.js)
    on('power', ({ id, x, z }) => {
      if (!vis(x, z)) return;
      const y = this.groundY(x, z);
      if (id === 'umay') for (let i = 0; i < 14; i++) { const a = i * 2.4, r = Math.sqrt(i / 14) * 7; this.fx.burst('heal', x + Math.cos(a) * r, y + 0.5, z + Math.sin(a) * r); }
      else {
        jolt(id === 'erlik' ? TIER.shot : TIER.titanFall, x, z);
        const n = id === 'kurgan' ? 12 : 6, R = id === 'kurgan' ? 6 : 3;
        for (let i = 0; i < n; i++) { const a = i * 2.4, r = Math.sqrt(i / n) * R; this.fx.burst(id === 'ulgen' ? (i % 2 ? 'spark' : 'explosion') : id === 'erlik' ? 'smoke' : i % 2 ? 'debris' : 'dust', x + Math.cos(a) * r, y + 0.4, z + Math.sin(a) * r); }
        if (id === 'ulgen') for (let h = 0; h < 9; h++) this.fx.burst('flash', x + Math.sin(h * 2.1) * 0.35, y + h * 1.1, z);
      }
    });
    on('death', ({ e }) => {
      if (!e || !vis(e.x, e.z)) return;
      const y = this.groundY(e.x, e.z);
      if (e.kind === 'building') jolt(fallTier(e.size || 2), e.x, e.z); else if (UNITS[e.type]?.titan) { this.titanFx.fall(e.type, (g.players[e.owner] || {}).civ || '', e.x, e.z, 1.05); }
      if (e.kind === 'building') {
        const s = (e.size || 2) * 0.35;
        for (let i = 0; i < 4; i++) {
          const ox = (Math.random() - 0.5) * 2 * s, oz = (Math.random() - 0.5) * 2 * s;
          this.fx.burst(i === 0 ? 'explosion' : 'dust', e.x + ox, y + 0.6 + Math.random(), e.z + oz);
        }
        this.fx.burst('smoke', e.x, y + 1.2, e.z);
        const n = Math.min(9, 2 + Math.round((e.size || 2) * 1.5)), r = (e.size || 2) * 0.5;
        for (let i = 0; i < n; i++) {
          const ox = (Math.random() - 0.5) * 2 * r, oz = (Math.random() - 0.5) * 2 * r;
          this.fx.burst(i % 3 === 0 ? 'build' : 'debris', e.x + ox, y + 0.3 + Math.random() * 1.2, e.z + oz);
          if (i % 2 === 0) this.fx.burst('dust', e.x + ox, y + 0.2, e.z + oz);
        }
      } else if (e.kind === 'unit' && (e.naval || UNITS[e.type]?.titan || UNITS[e.type]?.siege)) {      // (people and beasts raise theirs when they strike the ground: entities.js _thrown)
        this.fx.burst('dust', e.x, y + 0.2, e.z);
      }
    });
    on('buildComplete', ({ e }) => {
      if (!e || !vis(e.x, e.z)) return;
      this.fx.burst('build', e.x, this.groundY(e.x, e.z) + 0.6, e.z);
    });
    // "+13" over the drop-off building: the local player's own deposits only, where they can see it
    on('deposit', ({ unit, owner, res, amount }) => {
      if (!unit || owner !== (g.me ?? 0) || !(amount > 0)) return;
      const o = unit.order, ge = (id) => (id != null && g.getEntity ? g.getEntity(id) : null);
      let b = o ? ge(o.dropId) : null;
      if (!b && o) { const t = ge(o.targetId); if (t && t.kind === 'building') b = t; }
      const at = b && !b.dead ? b : unit;
      if (!vis(at.x, at.z)) return;
      const y = this.groundY(at.x, at.z) + (at === b ? Math.min(4.2, 1.3 + (b.size || 1) * 0.36) : 2.2);
      this.floaters.add(at.x, y, at.z, res, amount, at.id, this._fv);
    });
    on('gatherTick', ({ unit, res }) => {
      if (!unit || !vis(unit.x, unit.z)) return;
      if (unit.type === 'fishboat') {
        let x = unit.x, z = unit.z;
        const t = unit.targetId != null && g.getEntity ? g.getEntity(unit.targetId) : null;
        if (t) { x = x + (t.x - x) * 0.55; z = z + (t.z - z) * 0.55; }
        this.fx.burst('splash', x, 0.08, z);
        return;
      }
      const k = res === 'wood' ? 'wood' : res === 'stone' || res === 'bor' ? 'stone' : res === 'gold' ? 'gold' : null;
      if (!k) return;
      let x = unit.x, z = unit.z;
      const t = unit.targetId != null && g.getEntity ? g.getEntity(unit.targetId) : null;
      if (t) { x = x + (t.x - x) * 0.75; z = z + (t.z - z) * 0.75; }
      this.fx.burst(k, x, this.groundY(x, z) + 0.75, z);
      if (k === 'wood' && Math.random() < 0.35) this.fx.burst('leaf', x, this.groundY(x, z) + 1.6, z);
    });
    on('ageUp', ({ owner }) => {
      let x, z;
      const tc = g.buildingsOf ? g.buildingsOf(owner).find((b) => b.type === 'towncenter') : null;
      if (tc) { x = tc.x; z = tc.z; } else { const p = g.players[owner]; if (!p) return; x = p.startX; z = p.startZ; }
      const me = g.me ?? 0;
      if (owner !== me && !vis(x, z)) return;
      const y = this.groundY(x, z);
      this.fx.burst('ageup', x, y + 1.5, z);
      this.fx.burst('ageup', x, y + 3.2, z);
      if (owner !== me) return;
      // celebration: golden bursts ripple outward over every own building + warm light boost
      this._sunBoost = 1;
      const bs = (g.buildingsOf ? g.buildingsOf(me) : []).filter((b) => b && !b.dead)
        .map((b) => ({ b, d: Math.hypot(b.x - x, b.z - z) })).sort((a, b) => a.d - b.d).slice(0, 40);
      this._celebrate = bs.map(({ b, d }) => ({ x: b.x, z: b.z, h: 0.8 + (b.size || 2) * 0.45, t: 0.25 + Math.min(2.6, d * 0.06) }));
    });
    on('treeFelled', ({ e }) => { if (e) this._fellTree(e); });
    on('remove', ({ e }) => {
      if (!e || e.type !== 'tree') return;
      const rec = this.trees.get(e.id);
      if (!rec) return;
      if (rec.fall < 0) { this._fellTree(e); }
    });
    on('spawn', ({ e }) => { if (e && e.kind === 'resource' && e.type === 'tree') this._addTree(e); else if (e && e.kind === 'building') this._hideDecor(e); });
    on('buildStart', ({ e }) => {
      if (!e || e.kind !== 'building') return;
      this._hideDecor(e);
      // a cloud of dust where the foundation is laid (the ground under it was just levelled)
      if (this._fogAt(e.x, e.z) === 2) { const s = e.size || 1; for (let k = 0; k < Math.min(6, 1 + (s >> 1)); k++) this.fx.burst('dust', e.x + (Math.random() - .5) * s * .7, this.groundY(e.x, e.z) + .1, e.z + (Math.random() - .5) * s * .7); }
    });
    on('buildingMoved', ({ e }) => { if (e && e.kind === 'building') this._hideDecor(e); });   // (grass and flowers out of the new footprint)
    on('terrain', (r) => this._patchTerrain(r));
  }

  // ---------------------------------------------------------------- public API
  resize() {
    const c = this.canvas;
    const w = Math.max(1, c.clientWidth || window.innerWidth), h = Math.max(1, c.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this._w = w; this._h = h;
  }

  setQuality(q) {
    // 'auto': the tier this machine managed last time, or a first guess by its graphics chip; _adaptResolution steps
    // it down when frames stay slow. high / mid / low: as the player asked, whatever the frame rate
    this.quality = TIERS[q] ? q : 'auto';
    this._setTier(this.quality === 'auto' ? firstTier() : this.quality);
  }
  // a match is loading: what a step down in the last match left for later (see _setTier) is done now, behind the loading screen
  settleTier() { if (this._later) { const t = this.tier; this._later = this._shOff = false; this._tierSet = null; this._setTier(t); } }
  // inPlay: the game itself steps down in the middle of a match. Turning the shadow maps off, or changing their kind, builds every program
  // of the scene again (a stop of 1.5-2.5 s on a weak chip, or a picture without the village until they are ready): the programs stay as they
  // are, the shadows are only no longer drawn (_shOff: their matrix points outside the map, so the shaders skip the reads)
  _setTier(t, inPlay) {
    const T = TIERS[t] || TIERS.mid, low = t === 'low', was = this._tierSet;
    this.tier = this._tierSet = t; if (this.titanFx) this.titanFx.quality = t; this._arStep = null; this._arAvg = null; this._arT = performance.now();
    // (low quality also drops the HUD's frosted-glass blur: it costs GPU time every frame over the map; theme3.css .gfx-low)
    if (typeof document !== 'undefined') document.documentElement.classList.toggle('gfx-low', low);
    if (typeof document !== 'undefined') document.documentElement.classList.toggle('gfx-lite', t !== 'high');
    if (was === t) return;
    const prevShEn = this.renderer.shadowMap.enabled, prevShType = this.renderer.shadowMap.type;
    const keep = !!(inPlay && prevShEn); if (keep) this._later = true;
    this._shOff = keep && !(T.shadow > 0);
    const nextShEn = keep || T.shadow > 0, nextShType = keep ? prevShType : T.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.renderer.setPixelRatio(startPr(TIERS[t] ? t : 'mid'));   // (what this machine managed last time)
    this.renderer.shadowMap.enabled = this.sun.castShadow = nextShEn;
    this.renderer.shadowMap.type = nextShType;
    if (T.shadow && this.sun.shadow.mapSize.x !== T.shadow) { this.sun.shadow.mapSize.setScalar(T.shadow); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }
    if (this.decor) {
      for (const m of this.decor.grass) m.visible = !low;
      for (const m of this.decor.flowers) m.visible = !low;
    }
    if (prevShEn !== nextShEn || (nextShEn && prevShType !== nextShType)) {
      const seen = new Set();
      this.scene.traverse((o) => {
        const m = o.material;
        if (!m || Array.isArray(m) || seen.has(m)) return;
        seen.add(m);
        if (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial) m.needsUpdate = true;
      });
    }
    this.resize();
  }

  _ndc(cx, cy) {
    const r = this.canvas.getBoundingClientRect();
    return this._v2.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  }

  screenToGround(clientX, clientY) {
    if (!this.game) return null;
    this._ray.setFromCamera(this._ndc(clientX, clientY), this.camera);
    const o = this._ray.ray.origin, d = this._ray.ray.direction;
    if (d.y >= -0.0001) return null;
    const N = this.N;
    let t = Math.max(0, (o.y - 9) / -d.y), prev = t;
    const tMax = t + 700;
    for (; t < tMax; t += 0.4) {
      const x = o.x + d.x * t, z = o.z + d.z * t, y = o.y + d.y * t;
      if (y <= this.groundY(x, z)) {
        let a = prev, b = t;
        for (let i = 0; i < 7; i++) {
          const m = (a + b) / 2;
          const mx = o.x + d.x * m, mz = o.z + d.z * m;
          if (o.y + d.y * m <= this.groundY(mx, mz)) b = m; else a = m;
        }
        return { x: clamp(o.x + d.x * b, 0.01, N - 0.01), z: clamp(o.z + d.z * b, 0.01, N - 0.01) };
      }
      prev = t;
    }
    return null;
  }

  pick(clientX, clientY, opts = null) {
    if (!this.game) return null;
    this._ray.setFromCamera(this._ndc(clientX, clientY), this.camera);
    if (this.entityView && this.entityView.pick) {
      try {
        const preferBehind = !opts || opts.preferBehind !== false;
        let evOpts = null;
        if (!preferBehind) evOpts = { preferBehind: false };
        else if (this.canvas && this._v && this.groundY) {
          const rect = this.canvas.getBoundingClientRect();
          evOpts = {
            preferBehind: true,
            nearScreen: (e) => {
              const v = this._v.set(e.x, this.groundY(e.x, e.z) + 0.5, e.z).project(this.camera);
              if (!(v.z > -1 && v.z < 1 && v.x >= -1 && v.x <= 1 && v.y >= -1 && v.y <= 1)) return false;
              const sx = (v.x * 0.5 + 0.5) * rect.width + rect.left, sy = (-v.y * 0.5 + 0.5) * rect.height + rect.top;
              const dx = sx - clientX, dy = sy - clientY;
              return dx * dx + dy * dy <= 14 * 14;
            },
          };
        }
        const id = this.entityView.pick(this._ray, evOpts);
        if (id != null) return id;
      } catch (err) { /* ignore */ }
    }
    const p = this.screenToGround(clientX, clientY);
    if (p) {
      if (this.game.deer) {
        let best = null, bd = 1.4 * 1.4;
        for (const a of this.game.deer) {
          if (a.dead || !this.game.isEntityVisible(a)) continue;
          const d = (a.x - p.x) * (a.x - p.x) + (a.z - p.z) * (a.z - p.z);
          if (d <= bd) { bd = d; best = a; }
        }
        if (best) return best.id;
      }
      if (this.game.resourceNear) {
        const r = this.game.resourceNear(p.x, p.z, 1.4);
        if (r && !r.dead && this._fogAt(r.x, r.z) > 0) {
          if (r.type === 'tree') return r.id;
          if (r.type !== 'fish' && (r.x - p.x) * (r.x - p.x) + (r.z - p.z) * (r.z - p.z) <= 1.2 * 1.2) return r.id;
        }
      }
    }
    // Screen-space fallback for small / thin unit proxies in the open (~14 px around cursor), after resource checks.
    // opts.fallback: 'select' (default, any visible unit), 'command' (enemy/neutral only, never own/allied), or false (skip).
    const fb = opts && opts.fallback !== undefined ? opts.fallback : 'select';
    if (fb !== false && this.game.units && this.canvas && this._v && this.groundY) {
      const rect = this.canvas.getBoundingClientRect();
      const me = this.game.me ?? 0, R2 = 14 * 14;
      let bestId = null, bestD2 = R2, bestEnemy = false;
      for (const u of this.game.units) {
        if (u.dead || u.aboard || u.garrisoned || !this.game.isEntityVisible(u)) continue;
        const enemy = !!(this.game.isEnemy && this.game.isEnemy(me, u.owner));
        if (fb === 'command' && (u.owner === me || (this.game.isAlly && this.game.isAlly(u.owner, me)))) continue;
        const v = this._v.set(u.x, this.groundY(u.x, u.z) + 0.5, u.z).project(this.camera);
        if (!(v.z > -1 && v.z < 1 && v.x >= -1 && v.x <= 1 && v.y >= -1 && v.y <= 1)) continue;
        const sx = (v.x * 0.5 + 0.5) * rect.width + rect.left, sy = (-v.y * 0.5 + 0.5) * rect.height + rect.top;
        const dx = sx - clientX, dy = sy - clientY, d2 = dx * dx + dy * dy;
        if (d2 > R2) continue;
        if (bestId == null || (enemy && !bestEnemy) || (enemy === bestEnemy && d2 < bestD2)) {
          bestId = u.id; bestD2 = d2; bestEnemy = enemy;
        }
      }
      if (bestId != null) {
        if (opts && opts.meta) opts.meta.fallback = true;
        return bestId;
      }
    }
    return null;
  }

  worldToScreen(x, y, z) {
    const v = this._v.set(x, y, z).project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    const sx = (v.x * 0.5 + 0.5) * r.width + r.left, sy = (-v.y * 0.5 + 0.5) * r.height + r.top;
    return { x: sx, y: sy, visible: v.z > -1 && v.z < 1 && v.x >= -1 && v.x <= 1 && v.y >= -1 && v.y <= 1 };
  }

  unitsInRect(x0, y0, x1, y1) {
    const out = [];
    if (!this.game) return out;
    const ax = Math.min(x0, x1), bx = Math.max(x0, x1), ay = Math.min(y0, y1), by = Math.max(y0, y1);
    const me = this.game.me ?? 0;
    for (const e of this.game.entities.values()) {
      if (e.kind !== 'unit' || e.owner !== me || e.dead || e.aboard || e.garrisoned) continue;
      const s = this.worldToScreen(e.x, this.groundY(e.x, e.z) + 0.5, e.z);
      if (s.visible && s.x >= ax && s.x <= bx && s.y >= ay && s.y <= by) out.push(e.id);
    }
    return out;
  }

  buildingsInRect(x0, y0, x1, y1, foundationsOnly = false) {
    const out = [];
    if (!this.game) return out;
    const ax = Math.min(x0, x1), bx = Math.max(x0, x1), ay = Math.min(y0, y1), by = Math.max(y0, y1);
    const me = this.game.me ?? 0;
    for (const e of this.game.buildings || []) {
      if (!e || e.owner !== me || e.dead) continue;
      if (foundationsOnly && e.done) continue;
      const s = this.worldToScreen(e.x, this.groundY(e.x, e.z) + 0.3, e.z);
      if (s.visible && s.x >= ax && s.x <= bx && s.y >= ay && s.y <= by) out.push(e.id);
    }
    return out;
  }

  setSelection(ids) {
    if (this.entityView && this.entityView.setSelection) { try { this.entityView.setSelection(ids || []); } catch (e) { /* ignore */ } }
  }

  setGhost(spec) {
    // placement calls this every frame: the order lines skip their refresh throttle only when the ghost's type
    // changes, or a tower-like ghost (range ring) moves to another tile
    const s = (!spec || Array.isArray(spec)) ? null : spec, o = this._ghostSpec;
    this._ghostSpec = s;
    const ringy = (t) => { const d = t && BUILDINGS[t]; return !!(d && d.atk > 0 && t !== 'towncenter'); };
    const st = s && s.type, ot = o && o.type;
    const mh = s && s.moveHome, omh = o && o.moveHome;
    const mhDiff = (!!mh !== !!omh) || (mh && omh && (mh[0] !== omh[0] || mh[1] !== omh[1]));
    if (this.orderLines && (st !== ot || mhDiff || (ringy(st) && (o.tx !== s.tx || o.tz !== s.tz || o.size !== s.size)))) this.orderLines._t = 0;
    if (this.entityView && this.entityView.setGhost) { try { this.entityView.setGhost(spec); } catch (e) { /* ignore */ } }
  }

  setRoutePreview(pts) {
    const next = Array.isArray(pts) && pts.length >= 4 ? pts : null;
    if (this._routePreview === next) return;
    this._routePreview = next;
    if (this.orderLines) this.orderLines._t = 0;
  }

  // placement ghost turn in quarter turns (0..3), kept until changed; a spec's own .rot wins over it
  setGhostRot(rot) {
    if (this.entityView && this.entityView.setGhostRot) { try { this.entityView.setGhostRot(rot); } catch (e) { /* ignore */ } }
  }

  // the entity an order went to (a tree, mine, bush, fish, animal, farm, foundation...): a ring round it pulses for
  // about a second so the player sees which one the workers took; follows a moving target. Returns false if unknown.
  flashTarget(id, colorHex = 0xffd84a) {
    const g = this.game, e = g && g.entities && g.entities.get(id);
    if (!e || e.dead) return false;
    const r = e.kind === 'building' ? Math.max(1, (e.size || 1) * .71) : e.kind === 'unit' ? .7 : e.type === 'tree' ? .62 * (e.scale || 1) : e.type === 'fish' ? .9 : .75;
    for (let i = this._flashes.length - 1; i >= 0; i--) {   // (a second order on the same target restarts its flash)
      const f = this._flashes[i];
      if (f.id === id) { this.scene.remove(f.mesh); f.mesh.material.dispose(); this._flashes.splice(i, 1); }
    }
    if (!this._markerGeoB) this._markerGeoB = new THREE.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2);
    if (!this._flashGeoS) this._flashGeoS = new THREE.RingGeometry(0.8, 1, 48).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const mesh = new THREE.Mesh(r > 1.5 ? this._markerGeoB : this._flashGeoS, mat);
    mesh.renderOrder = 30;
    this.scene.add(mesh);
    this._flashes.push({ id, e, mesh, t: 0, r });
    if (this._flashes.length > 8) { const f = this._flashes.shift(); this.scene.remove(f.mesh); f.mesh.material.dispose(); }
    this._updateFlashes(0);
    return true;
  }

  _updateFlashes(dt) {
    const FT = 1.1;
    for (let i = this._flashes.length - 1; i >= 0; i--) {
      const f = this._flashes[i], e = f.e;
      f.t += dt;
      if (f.t >= FT || !e || e.dead) { this.scene.remove(f.mesh); f.mesh.material.dispose(); this._flashes.splice(i, 1); continue; }
      // three beats: the ring breathes out and back while its brightness blinks, fading out on the last one
      const k = f.t / FT, beat = .5 + .5 * Math.cos(f.t * Math.PI * 2 * 2.7), s = f.r * (1 + .14 * beat);
      f.mesh.position.set(e.x, this.groundY(e.x, e.z) + 0.13, e.z);
      f.mesh.scale.set(s, 1, s);
      f.mesh.material.opacity = (.35 + .65 * beat) * (k < .75 ? 1 : (1 - k) / .25);
    }
  }

  // radius > 0: the ring closes onto a footprint of that radius and stays around it (a building as the target),
  // drawn with a thinner ring of radius 1 so a big ring is not a thick band
  addMarker(x, z, colorHex = 0x7dff7a, radius = 0) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false });
    if (radius > 0 && !this._markerGeoB) this._markerGeoB = new THREE.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(radius > 0 ? this._markerGeoB : this._markerGeo, mat);
    mesh.position.set(x, this.groundY(x, z) + 0.12, z);
    mesh.renderOrder = 30;
    this.scene.add(mesh);
    this._markers.push({ mesh, t: 0, r: radius });
    if (this._markers.length > 24) { const m = this._markers.shift(); this.scene.remove(m.mesh); m.mesh.material.dispose(); }
  }

  _updateMarkers(dt) {
    for (let i = this._markers.length - 1; i >= 0; i--) {
      const m = this._markers[i];
      m.t += dt;
      const k = m.t / 0.65;
      if (k >= 1) { this.scene.remove(m.mesh); m.mesh.material.dispose(); this._markers.splice(i, 1); continue; }
      const e = 1 - (1 - k) * (1 - k), s = m.r > 0 ? m.r * (1.35 - 0.35 * e) : 1.5 - 1.2 * e;
      m.mesh.scale.set(s, 1, s);
      m.mesh.material.opacity = 1 - k * k;
    }
  }

  _updateCamera(dt) {
    const cam = this.cam, c = this._c, N = this.N;
    if (!isFinite(cam.tx)) cam.tx = N / 2;
    if (!isFinite(cam.tz)) cam.tz = N / 2;
    if (!isFinite(cam.dist)) cam.dist = 26;
    if (!isFinite(cam.yaw)) cam.yaw = 0;
    if (!isFinite(cam.pitch)) cam.pitch = 0.87;
    cam.tx = clamp(cam.tx, 0, N); cam.tz = clamp(cam.tz, 0, N);
    cam.dist = clamp(cam.dist, 8, 90);
    cam.pitch = clamp(cam.pitch, 0.42, 1.4);
    const k = 1 - Math.exp(-dt * 12);
    c.tx += (cam.tx - c.tx) * k; c.tz += (cam.tz - c.tz) * k;
    c.dist += (cam.dist - c.dist) * k; c.yaw += (cam.yaw - c.yaw) * k; c.pitch += (cam.pitch - c.pitch) * k;
    const ty = this.groundY(c.tx, c.tz);
    const hd = c.dist * Math.cos(c.pitch);
    const px = c.tx + Math.sin(c.yaw) * hd, pz = c.tz + Math.cos(c.yaw) * hd;
    let py = ty + c.dist * Math.sin(c.pitch);
    py = Math.max(py, this.groundY(px, pz) + 1.5);
    this.camera.position.set(px, py, pz);
    this.camera.lookAt(c.tx, ty, c.tz);
    const nr = clamp(c.dist * 0.05, 1, 4);   // (the camera stays >= ~0.4 x dist above the ground it looks at)
    if (Math.abs(this.camera.near - nr) > 0.02) { this.camera.near = nr; this.camera.updateProjectionMatrix(); }
    this.camera.updateMatrixWorld();
    this.sky.position.copy(this.camera.position);

    // sun: slow drift, shadow frustum follows camera target
    const az = 0.85, el = 0.92;   // (owner: the slow sun drift turned the shadow map a hair every frame - shadows flickered; the sun now stands still)
    this.sunDir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();
    const half = Math.ceil(clamp(c.dist * 0.88, 16, 72) / 4) * 4;   // tight view-fitted shadow bounds: sharper texels and fewer off-screen casters
    const sc = this.sun.shadow.camera;
    if (Math.abs(half - this._shadowHalf) > 0.5) {
      this._shadowHalf = half;
      sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half;
      sc.updateProjectionMatrix();
    }
    // focus slightly ahead of the target (toward the far side of the view), snapped to shadow-map texel increments
    // in light space so shadow edges stay stable instead of shimmering while the camera pans
    const sh = this._shadowHalf || half;
    const fx = c.tx - Math.sin(c.yaw) * sh * 0.25, fz = c.tz - Math.cos(c.yaw) * sh * 0.25;
    const zx = this.sunDir.x, zy = this.sunDir.y, zz = this.sunDir.z;
    const rl = Math.hypot(zz, zx) || 1, rx = zz / rl, rz = -zx / rl;
    const ux = zy * rz, uy = zz * rx - zx * rz, uz = -zy * rx;
    const texel = (2 * sh) / ((this.sun.shadow.mapSize && this.sun.shadow.mapSize.x) || 2048);
    const sr = Math.round((fx * rx + fz * rz) / texel) * texel;
    const su = Math.round((fx * ux + ty * uy + fz * uz) / texel) * texel;
    const sw = fx * zx + ty * zy + fz * zz;
    const sx = sr * rx + su * ux + sw * zx;
    const sy = su * uy + sw * zy;
    const sz = sr * rz + su * uz + sw * zz;
    this.sun.target.position.set(sx, sy, sz);
    this.sun.position.set(sx + zx * 140, sy + zy * 140, sz + zz * 140);
    this.sun.target.updateMatrixWorld();
  }

  /** The menu's night village: warm point lights in front of player 0's town centre and its nearest houses (in the
   *  world group, so the next setGame takes them away with the rest of the world). */
  _buildHearthGlow(game) {
    const bt = game.demoBattle;
    if (bt) {   // (the titan battle out on the field: a warm firelight behind each side's lines and one over the middle)
      for (const [k, I, R] of [[-10, 9, 10], [10, 9, 10], [0, 5, 12]]) {
        const x = bt.x + bt.ux * k, z = bt.z + bt.uz * k, L = new THREE.PointLight(NIGHT.glow, I, R, 1.6);
        L.position.set(x, this.groundY(x, z) + 2.5, z); this.world.add(L);
      }
      return;
    }
    const tc = (game.buildings || []).find((b) => b.owner === 0 && b.type === 'towncenter');
    if (!tc) return;
    const near = (game.buildings || []).filter((b) => b.owner === 0 && b.type === 'house')
      .sort((a, b) => Math.hypot(a.x - tc.x, a.z - tc.z) - Math.hypot(b.x - tc.x, b.z - tc.z)).slice(0, NIGHT.glowMax - 1);
    for (const b of [tc, ...near]) {
      const big = b === tc, L = new THREE.PointLight(NIGHT.glow, big ? 14 : 5, big ? 9 : 5, 1.6);
      L.position.set(b.x, this.groundY(b.x, b.z) + 1.2, b.z + (big ? 2.2 : 1));
      this.world.add(L);
    }
  }

  /** Per-age sky/fog/sun tint (local player game.me) + age-up celebration bursts and light boost. */
  _updateAtmosphere(dt) {
    const p = this.game && this.game.players ? this.game.players[this.game.me ?? 0] : null;
    const age = clamp(p && p.age != null ? p.age | 0 : 1, 0, AGE_ATMO.length - 1);
    const T = this._atmoT;
    if (age !== this._atmoAge) {
      const first = this._atmoAge < 0;
      this._atmoAge = age;
      const a = AGE_ATMO[age], ca = this.climate && this.climate.atmo;
      T.h.setHex(a.h); T.z.setHex(a.z); T.s.setHex(a.s); T.d = a.d * ((this.climate && this.climate.fog) || 1);
      if (ca) { const t = new THREE.Color(); if (ca.h) T.h.lerp(t.setHex(ca.h), ca.mix); if (ca.z) T.z.lerp(t.setHex(ca.z), ca.mix); if (ca.s) T.s.lerp(t.setHex(ca.s), ca.mix); }
      if (this._night) { T.h.setHex(NIGHT.fog); T.z.setHex(NIGHT.zenith); T.s.setHex(NIGHT.moon); }   // (the menu's moonlit village)
      if (first) { this.scene.fog.color.copy(T.h); this.skyU.uHorizon.value.copy(T.h); this.skyU.uZenith.value.copy(T.z); this.sun.color.copy(T.s); this._fogD = T.d; }
    }
    const k = 1 - Math.exp(-dt * 0.9);
    this.scene.fog.color.lerp(T.h, k);
    this.skyU.uHorizon.value.lerp(T.h, k);
    this.skyU.uZenith.value.lerp(T.z, k);
    this.sun.color.lerp(T.s, k);
    this._fogD += (T.d - this._fogD) * k;
    this.scene.fog.density = this._fogD;
    if (this.waterU) {
      if (this.waterU.uFogColor) this.waterU.uFogColor.value.copy(this.scene.fog.color);
      if (this.waterU.uFogDensity) this.waterU.uFogDensity.value = this._fogD;
    }
    if (this._sunBoost > 0) this._sunBoost = Math.max(0, this._sunBoost - dt / 2);
    const e = this._sunBoost;
    this.sun.intensity = this._night ? NIGHT.moonI : SUN_BASE * ((this.climate && this.climate.sunK) || 1) * (1 + 0.25 * e * e * (3 - 2 * e));
    const c = this._celebrate;
    if (c.length) {
      for (let i = c.length - 1; i >= 0; i--) {
        const q = c[i]; q.t -= dt;
        if (q.t > 0) continue;
        c.splice(i, 1);
        const y = this.groundY(q.x, q.z);
        this.fx.burst('gold', q.x, y + q.h, q.z);
        this.fx.burst('spark', q.x, y + q.h + 0.4, q.z);
        this.fx.burst('gold', q.x, y + q.h + 0.9, q.z);
      }
    }
  }

  render(dt) {
    const gl = this.renderer.getContext();
    if (this._ctxLost || gl.isContextLost()) return;
    dt = clamp(dt || 0, 0, 0.1);
    this.time += dt;
    this.shared.uTime.value = this.time;
    this._updateCamera(dt);
    const camFr = this._camFr.setFromProjectionMatrix(this._frM.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    let shFr = null;
    if (this._shOff) {
      this.renderer.shadowMap.autoUpdate = this.renderer.shadowMap.needsUpdate = false; if (this._shLast) this._shLast.x = 1e9;
      this.sun.shadow.matrix.set(0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 1);
    } else if (this.renderer.shadowMap.enabled && this.sun.castShadow) {
      // Shadows cost nearly as much as the main pass: cap shadow redraws by time (45 Hz high, 30 Hz mid) while always
      // redrawing immediately when the camera pans or zooms so shadows never lag behind.
      const sm = this.renderer.shadowMap, sp = this.sun.target.position, L = this._shLast || (this._shLast = { x: 1e9, z: 0, d: 0, t: 0 }), d = this._c ? this._c.dist : 0;
      const shGap = this.tier === 'high' ? 0.022 : 0.033;
      L.t += dt;
      const now = L.t >= shGap || Math.abs(sp.x - L.x) + Math.abs(sp.z - L.z) > 1.0 || Math.abs(d - L.d) > 1.0;
      sm.autoUpdate = false;
      if (now) {
        this.sun.updateMatrixWorld(); this.sun.shadow.updateMatrices(this.sun);
        sm.needsUpdate = true; L.t = 0; L.x = sp.x; L.z = sp.z; L.d = d;
      }
      shFr = this.sun.shadow.getFrustum();
    }
    if (this.game) {
      this._updateFow(dt);
      this._updateTrees(dt);
      if (this.entityView) {
        try { this.entityView.update(dt, this.time, camFr, shFr); }
        catch (err) { if (!this._warnedEV) { this._warnedEV = true; console.error('[Renderer] entityView.update', err); try { if (window.app && window.app.ui) window.app.ui.toast('Çizim hatası: ' + String(err && err.message || err).slice(0, 140) + ' — ekran görüntüsü alıp gönder', 'warn'); } catch (e) { /* no UI */ } } }
      }
      this._cullTerrain(camFr);
      this._worldBatches.update(this._worldMacro, camFr, shFr, this._frM);
      // rally flag line / shift waypoint line / range outline of the selection or placement ghost (view only)
      try { this.orderLines.update(dt, this.game, this.entityView && this.entityView.selected, this._olH, this._olC, this._ghostSpec, this._routePreview); }
      catch (err) { if (!this._warnedOL) { this._warnedOL = true; console.error('[Renderer] orderLines', err); } }
    }
    this._updateMarkers(dt);
    this._updateFlashes(dt);
    this._updateAtmosphere(dt);
    this.fx.scale = (this._h * this.renderer.getPixelRatio() * 0.5) / Math.tan((this.camera.fov * Math.PI) / 360);
    this.fx.update(dt); this.titanFx.update(dt); this.riteView.update(dt, this.game, this._riteSeen || (this._riteSeen = (x, z) => this._fogAt(x, z) === 2));
    this.floaters.update(dt, this._fv);
    this.dmgNums.update(dt, this._fv); this.shake.update(dt);
    // (a resolution change clears the canvas: it happens right before drawing, so no frame is left black)
    this._adaptResolution();
    const isLoading = performance.now() < (this.loadingTo || 0);
    setGlbFastPrep(isLoading);
    try { glbWarm(this.renderer, this.scene, this.camera, this.ready, isLoading); } catch (err) { /* warming is only a head start */ }
    try {
      this.shared.uFowS.value = this._softFog.update(this.renderer, this.fowTex, this.N) || this._blankFow;
      this.shake.draw(this.camera, this._c.dist, this._drawScene);
      if (TIERS[this.tier].fx && !gl.getContextAttributes().antialias) (this._edges || (this._edges = new SmoothEdges())).draw(this.renderer);
      this.ready.step(this.scene, this.camera, isLoading);
    } catch (err) {
      // Loss can occur inside the draw, before webglcontextlost is dispatched.
      // Three r160 passes a null createShader result straight to shaderSource.
      if (!gl.isContextLost()) throw err;
    }
  }

  // a screenshot for a @nuve feedback line : draws the scene again and copies the canvas in the same
  // task (the WebGL buffer is still intact then, no preserveDrawingBuffer needed), downscaled to maxW, as a JPEG
  // data URL; null when it fails. The HUD (HTML) is not in it.
  snapshot(maxW = 960, q = 0.6) {
    try {
      if (this._ctxLost || this.renderer.getContext().isContextLost()) return null;
      const src = this.renderer.domElement;
      this.renderer.render(this.scene, this.camera);
      const k = Math.min(1, maxW / Math.max(1, src.width)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(src.width * k)); c.height = Math.max(1, Math.round(src.height * k));
      c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
      let url = c.toDataURL('image/jpeg', q);
      if (url.length > 200000) url = c.toDataURL('image/jpeg', 0.4);
      return /^data:image\/jpeg;base64,/.test(url) && url.length <= 300000 ? url : null;
    } catch { return null; }
  }

  // (still slow at the lowest resolution of this tier: the next lighter one, remembered for the next visit)
  _stepDown() {
    const t = this.tier === 'high' ? 'mid' : 'low';
    if (!this._td) this._td = { tier: this.tier, avg: this._arAvg };
    saveTier(t); this._setTier(t, true);
  }
  // Dynamic resolution. Every change makes the browser build the picture's memory again (a stop of 50-250 ms on an integrated chip), so there
  // are as few as possible: judged by the middle frame of the last seconds (a hitch says nothing about the machine), straight to the size
  // that fits instead of step by step, and remembered, so the next match starts with it. Smoothness first; the HUD is not affected.
  _adaptResolution() {
    const now = performance.now(), last = this._arLast || now;
    this._arLast = now;
    const ft = now - last;
    if (ft <= 0 || ft > 250) return;                       // (first frame, tab switch, a stall: not a measure)
    const F = this._arF || (this._arF = new Float32Array(240));
    if (this._arAvg == null) { this._arN = 0; this._arAvg = ft; }
    F[this._arN++ % 240] = ft;
    if (now - (this._arT || 0) < 4000 || this._arN < 60 || this._arN % 30) return;
    const a = F.slice(0, Math.min(240, this._arN)).sort(), mid = this._arAvg = a[a.length >> 1];
    const maxPr = Math.min(window.devicePixelRatio || 1, TIERS[this.tier].pr), minPr = Math.min(maxPr, TIERS[this.tier].min);
    const pr = this.renderer.getPixelRatio(), low = pr <= minPr + 0.01;
    const go = (v) => { this._arT = now; this._arN = 0; savePr(this.tier, v); this.renderer.setPixelRatio(v); this.resize(); };
    // stepping all the way down did not make frames any faster (the browser holds the frame rate itself, e.g.
    // Chrome's Energy Saver caps every page at 30 fps): go back to the resolution the steps started from, and do not
    // step down again while frames stay about that slow
    const st = this._arStep;
    if (st) {
      if (mid < st.avg * 0.9) this._arStep = null;   // (a gain: keep the lower resolution)
      else if (low && this.quality === 'auto' && this.tier !== 'low') return this._stepDown();
      else if (low) {
        this._arT = now; const cap = this._arCapAvg = mid, td = this._td; this._arStep = null; this._td = null;
        // (no tier was any faster either: it is not the drawing. Back to the look it started with)
        if (td && cap > td.avg * 0.9) { saveTier(td.tier); this._setTier(td.tier, true); this._arCapAvg = cap; return; }
        return go(st.pr);
      }
    }
    if (this._arCapAvg != null && mid < this._arCapAvg * 0.6) this._arCapAvg = null;   // (the cap is gone)
    if (mid > 21 && !low && !(this._arCapAvg != null && mid < this._arCapAvg * 1.15)) {
      if (!this._arStep) this._arStep = { pr, avg: mid };
      if (this._arUp) { this._arUp = false; this._arWait = Math.min(600000, (this._arWait || 45000) * 3); }   // (the last raise was too much)
      this._arSlowAt = now; go(Math.max(minPr, Math.min(pr - 0.15, Math.round(pr * Math.sqrt(15 / mid) * 20) / 20)));
    } else if (mid > 30 && this.quality === 'auto' && this.tier !== 'low' && this._arCapAvg == null) this._stepDown();
    else if (mid < 17.2 && pr < maxPr - 0.01 && now - Math.max(this._arSlowAt || 0, this._arT || 0) > (this._arWait || 45000)) { this._arUp = true; go(Math.min(maxPr, pr + 0.25)); }
  }
}
