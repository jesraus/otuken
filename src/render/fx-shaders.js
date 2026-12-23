// Ötüken - moving fire, lava and water on the buildings (owner 2026-12-16: "yapılardaki suya, lava, ateşe animasyon ve
// doku ekleyelim shader"). Each is a patch on the material's own standard shader (so light, shadows, the fog of war and
// the painted shade stay): a pattern worked out in the fragment shader from the point's world position and a shared
// clock (the lava also reads its CC0 texture).
//  - fire (the hearths, forge mouths, the cauldrons' fires): flames rising through it, red at the root, yellow at the
//    tips, flickering
//  - lava (Ergenekon's stream and pool): the CC0 lava texture flowing down the stream and drifting across the pool
//  - water (troughs): ripples sliding over it, the sun glinting on them
// A look only: nothing in the game reads it. ?fx=0 draws the old still colours.
import * as THREE from 'three';
import { assetUrls } from '../cdn.js';
export const FX_ON = (() => { try { return !/[?&]fx=0\b/.test(location.search); } catch (e) { return true; } })();
export const FX_T = { value: 0 };   // seconds, set by the entity view every frame

const NOISE = `
uniform float uFxT;
varying vec3 vFxW;
varying vec3 vFxN;
float fxH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fxN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fxH(i), fxH(i + vec2(1.0, 0.0)), f.x), mix(fxH(i + vec2(0.0, 1.0)), fxH(i + vec2(1.0, 1.0)), f.x), f.y); }
float fxS(vec2 p) { return 0.65 * fxN(p) + 0.35 * fxN(p * 2.03 + 1.7); }   // (two octaves: broad, soft patches)
float fxF(vec2 p) { return 0.5 * fxN(p) + 0.25 * fxN(p * 2.03 + 1.7) + 0.125 * fxN(p * 4.01 + 3.1) + 0.0625 * fxN(p * 8.1 + 5.3); }
`;
// the point's world position and normal (instanced static batches included)
const VERT = `
vec4 fxWp = vec4(transformed, 1.0);
vec3 fxNo = objectNormal;
#ifdef USE_INSTANCING
fxWp = instanceMatrix * fxWp; fxNo = mat3(instanceMatrix) * fxNo;
#endif
fxWp = modelMatrix * fxWp;
vFxW = fxWp.xyz; vFxN = normalize(mat3(modelMatrix) * fxNo);
`;

function patch(mat, key, frag, ext) {
  if (!FX_ON || !mat || mat.userData.fx) return mat;
  mat.userData.fx = key;
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey && mat.customProgramCacheKey.call(mat);
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(mat, sh, r);
    sh.uniforms.uFxT = FX_T;
    if (ext) Object.assign(sh.uniforms, ext.uniforms);
    sh.vertexShader = 'uniform float uFxT;\nvarying vec3 vFxW;\nvarying vec3 vFxN;\n' + (ext ? ext.vhead : '') +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (ext && ext.vbegin || ''))
        .replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT + (ext && ext.vbody || ''));
    sh.fragmentShader = NOISE + (ext ? ext.fhead : '') + frag(sh.fragmentShader);
  };
  mat.customProgramCacheKey = () => (prevKey || '') + '|fx-' + key;
  mat.needsUpdate = true;
  return mat;
}

// fire: flames rise (the pattern scrolls up), the colour runs from deep red to yellow with the flame's heat, and the
// whole glow flickers
export function fxFire(mat) {
  return patch(mat, 'fire', (f) => f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  {
    vec2 q = vec2((vFxW.x + vFxW.z) * 6.0, vFxW.y * 8.0 - uFxT * 3.0);
    float n = fxS(q + vec2(sin(uFxT * 1.3 + vFxW.y * 6.0) * 0.6, 0.0));
    float fl = 0.82 + 0.1 * sin(uFxT * 11.0 + vFxW.x * 5.0) + 0.16 * fxN(vec2(uFxT * 5.0, vFxW.z * 3.0 + vFxW.x));
    float flame = smoothstep(0.32, 0.62, n);                          // tongues of flame over a bed of embers
    vec3 c = mix(vec3(0.9, 0.22, 0.02), vec3(1.0, 0.66, 0.12), smoothstep(0.55, 0.85, n));
    diffuseColor.rgb = mix(vec3(0.22, 0.04, 0.01), c, flame);
    totalEmissiveRadiance = c * flame * fl * 1.15 + vec3(0.32, 0.06, 0.01) * fl;
  }`));
}

// lava (owner 2026-12-16, after three code-drawn tries were turned down: "o lav olmuş mu", "hala olmuyor"; they chose
// the texture): Stylized Lava 001 from the CC0 pack the game already uses (assets/textures/stylized/lava*.jpg, its
// basecolor and emissive maps). Down the stream it flows along the uv (uv.y runs downhill), with a slight wobble so
// it never slides as one rigid sheet; across the pool it drifts slowly in the world's plane. The middle of the stream
// and of the pool runs hottest: extra molten glow there, the rims cooler and darker (uv.x: 0..1 across, .5..1 from
// the pool's middle to its rim). The molten rock breathes a little. Until the maps arrive it glows plain orange.
const LAVA_U = { uLavaB: { value: null }, uLavaE: { value: null } };
function lavaMaps() {
  if (LAVA_U.uLavaB.value) return;
  const blank = (r, g, b) => { const d = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); d.colorSpace = THREE.SRGBColorSpace; d.needsUpdate = true; return d; };
  LAVA_U.uLavaB.value = blank(150, 40, 8); LAVA_U.uLavaE.value = blank(200, 70, 10);
  const ld = new THREE.TextureLoader();
  for (const [k, file] of [['uLavaB', 'lava'], ['uLavaE', 'lava-emissive']]) {
    const urls = assetUrls('textures/stylized/' + file + '.jpg');
    const go = () => ld.load(urls.shift(), tx => {
      tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.anisotropy = 4;
      LAVA_U[k].value = tx;
    }, undefined, () => { if (urls.length) go(); else console.warn('[lav] texture did not load', file); });
    go();
  }
}
export function fxLava(mat) {
  if (FX_ON) lavaMaps();
  return patch(mat, 'lava', (f) => f
    .replace('#include <color_fragment>', `#include <color_fragment>
  float fxLC; vec3 fxLavaE;
  {
    float pool = step(vFxUv.y, 0.0005);                                         // (the pool alone has uv.y = 0)
    vec2 sf = vec2(vFxUv.x * 0.5, vFxUv.y * 1.0 - uFxT * 0.16);               // the stream: flowing downhill
    vec2 sp = vFxW.xz * 0.7 + vec2(uFxT * 0.014, -uFxT * 0.01);              // the pool: drifting
    vec2 s = mix(sf, sp, pool);
    s += (vec2(fxN(s * 7.0 + uFxT * 0.35), fxN(s * 7.0 + 4.1 - uFxT * 0.3)) - 0.5) * 0.025;   // (a slight wobble)
    vec3 b = texture2D(uLavaB, s).rgb, e = texture2D(uLavaE, s).rgb;
    float across = abs(vFxUv.x - 0.5) * 2.0;                                    // 0 in the middle, 1 at the rim
    float mid = 1.0 - smoothstep(0.35, 1.0, across);
    float breathe = 0.9 + 0.1 * sin(uFxT * 1.4 + fxN(s * 3.0) * 6.0);
    float le = dot(e, vec3(0.3, 0.5, 0.2));
    vec3 melt = vec3(1.0, 0.36, 0.05) * mid * (1.0 - smoothstep(0.0, 0.5, le)) * mix(0.28, 0.15, pool);   // (the middle runs molten between the bright veins)
    float src = mix(smoothstep(0.1, 0.3, vFxUv.y), 1.0, pool);                 // (the stream wells out of a dark cleft)
    diffuseColor.rgb = mix(vec3(0.05, 0.035, 0.03), b * mix(0.5, 1.0, mid), src);
    fxLavaE = (e * (0.45 + 0.9 * mid) + melt) * breathe * mix(0.25, 1.0, src);
    fxLC = le;
  }`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(0.92, 0.5, fxLC);')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance = fxLavaE;'),
  { uniforms: LAVA_U, vhead: 'varying vec2 vFxUv;\n', vbody: 'vFxUv = uv;\n', fhead: 'uniform sampler2D uLavaB;\nuniform sampler2D uLavaE;\nvarying vec2 vFxUv;\n' });
}

// water: two layers of ripples slide across each other; the surface normal follows their slope, so the sun glints on
// the moving crests, and the crests are a little lighter
export function fxWater(mat) {
  return patch(mat, 'water', (f) => f
    .replace('#include <color_fragment>', `#include <color_fragment>
  float fxR = fxN(vFxW.xz * 4.0 + vec2(uFxT * 0.5, uFxT * 0.3)) * 0.6 + fxN(vFxW.xz * 6.5 - vec2(uFxT * 0.4, -uFxT * 0.45)) * 0.4;
  diffuseColor.rgb *= 0.88 + 0.24 * fxR;`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    vec2 a = vFxW.xz * 4.0 + vec2(uFxT * 0.5, uFxT * 0.3), b = vFxW.xz * 6.5 - vec2(uFxT * 0.4, -uFxT * 0.45);   // (broad, soft swells: no glitter)
    float h = fxN(a) * 0.6 + fxN(b) * 0.4;
    float hx = fxN(a + vec2(0.3, 0.0)) * 0.6 + fxN(b + vec2(0.5, 0.0)) * 0.4 - h;
    float hz = fxN(a + vec2(0.0, 0.3)) * 0.6 + fxN(b + vec2(0.0, 0.5)) * 0.4 - h;
    vec3 wn = vec3(-hx * 0.9, 0.0, -hz * 0.9) * smoothstep(0.6, 0.9, abs(vFxN.y));   // (level faces only)
    normal = normalize(normal + (viewMatrix * vec4(wn, 0.0)).xyz);
  }`));
}

// flags (owner 2026-12-16: "oyundaki bayrak görüntüleri de hiç hoş değil dalgalansın böyle olmasın"): a cloth of
// 18 strips in place of a stiff board. Its uv.x runs from the pole (0) to the free end (1); two travelling waves
// push it off its own plane, more the further from the pole (the pole edge stays put), and each flag has its own
// phase from where it stands. The light is taken from the bent surface itself (flat shading), so the folds show as
// lighter and darker bands. Seen from either side. Only the drawing moves: the flag's box and size are as before.
export const FLAG_GEO = (() => { const g = new THREE.PlaneGeometry(1, 1, 18, 1); g.translate(.5, 0, 0); return g; })();
// cloth of a building's own model (owner 2026-12-23: "bayraklar flamalar çadırlar vs dalgalansın"): the corners carry how
// far the wind moves them (attribute sal, in the geometry's own units: tents' hems, awnings, hung banners). Corners at the same place move
// alike, so nothing tears; the light tilts along, so the folds are seen. Vertex work only.
export function fxSal(mat) {
  if (!FX_ON || !mat || mat.userData.sal) return mat;
  mat.userData.sal = 1;
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey && mat.customProgramCacheKey.call(mat);
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(mat, sh, r);
    sh.uniforms.uFxT = FX_T;
    sh.vertexShader = 'uniform float uFxT;\nattribute float sal;\nvec3 vSal = vec3(0.0);\nvarying float vFold;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
  vFold = 0.0;
  if (sal > 0.0) {
    vec4 sw = vec4(position, 1.0);
    #ifdef USE_INSTANCING
    sw = instanceMatrix * sw;
    #endif
    sw = modelMatrix * sw;
    float sg = uFxT + (sw.x + sw.z) * 0.12, sa = (0.62 + 0.38 * sin(sg * 0.8)) * sal;   // (gusts run over the town)
    vec3 sp = vec3(sw.x * 1.9 + sw.z * 1.3 + sw.y * 1.1, sw.x * 1.1 - sw.z * 2.1 + sw.y * 0.7, sw.z * 1.7 + sw.x * 1.5 - sw.y * 1.3) - uFxT * vec3(3.4, 4.3, 3.9);
    vSal = vec3(sin(sp.x), sin(sp.y) * 0.5 + 0.35, sin(sp.z)) * sa;   // (billowing up rather than down onto the beams)
    objectNormal = normalize(objectNormal + vec3(cos(sp.x), 0.0, cos(sp.z)) * min(sa * 26.0, 0.45));
    vFold = (sin(sp.x + 0.6) + sin(sp.z + 0.6)) * min(sa * 14.0, 1.0) * 0.075;
  }`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += vSal;');
    sh.fragmentShader = 'varying float vFold;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= 1.0 + vFold;');   // (the folds as soft light and shade)
  };
  mat.customProgramCacheKey = () => (prevKey || '') + '|sal';
  mat.needsUpdate = true;
  return mat;
}
export function fxFlag(mat) {
  if (!FX_ON || !mat) return mat;
  mat.side = THREE.DoubleSide; mat.flatShading = true;
  return patch(mat, 'flag', (f) => f, { uniforms: {}, vhead: '', vbody: '', fhead: '', vbegin: `
  {
    float fu = uv.x;
    vec3 fo = modelMatrix[3].xyz;
    #ifdef USE_INSTANCING
    fo += instanceMatrix[3].xyz;
    #endif
    float fph = fo.x * 1.7 + fo.z * 2.3;   // (the bend depends on uv.x alone: each strip stays flat, so the folds read as clean bands)
    float fw = sin(fu * 7.0 - uFxT * 5.2 + fph) * 0.65 + sin(fu * 12.5 - uFxT * 8.1 + fph * 1.6) * 0.3;
    transformed += normalize(objectNormal) * fw * (0.25 + 0.75 * fu) * fu * 0.075;
    transformed.y -= fu * fu * 0.012 * (1.0 + 0.5 * sin(uFxT * 2.3 + fph));   // (the free end sags a little)
  }` });
}
