// Ötüken - what keeps the picture cheap to draw (owner 2026-12-22: "çok ciddi fps problemleri var, insanlar bunu en
// dandik pc'de bile oynayabilir olmalı"). Measured on a two-core integrated chip (Radeon 610M) every pixel of ground,
// building and unit read the fog-of-war texture 25 times and the shadow map 16 times. Here:
//  - SoftFog: the same 25-point blur is drawn once into a small texture whenever the fog changed; the world's shaders
//    read it once
//  - the shadow filter: 9 reads (soft) or 4 (light) in place of 16, continuous between the texels
//  - the drawing tiers (high / mid / low) and the first guess for a graphics chip
import * as THREE from 'three';

// ---- shadow filter (three r160's PCF branches, replaced once before any program is built)
const CMP = 'texture2DCompare( shadowMap, ( q + vec2( X, Y ) ) * tx, shadowCoord.z )';
const tap = (x, y) => CMP.replace('X', x.toFixed(1)).replace('Y', y.toFixed(1));
const SOFT9 = `
			vec2 tx = vec2( 1.0 ) / shadowMapSize; vec2 p = shadowCoord.xy * shadowMapSize - 0.5;
			vec2 n = floor( p + 0.5 ), d = p - n, q = n + 0.5, a = 0.5 - d, b = 0.5 + d;
			shadow = ( a.y * ( a.x * ${tap(-1, -1)} + ${tap(0, -1)} + b.x * ${tap(1, -1)} )
				+ ( a.x * ${tap(-1, 0)} + ${tap(0, 0)} + b.x * ${tap(1, 0)} )
				+ b.y * ( a.x * ${tap(-1, 1)} + ${tap(0, 1)} + b.x * ${tap(1, 1)} ) ) * 0.25;
`;
const LIGHT4 = `
			vec2 tx = vec2( 1.0 ) / shadowMapSize; vec2 p = shadowCoord.xy * shadowMapSize - 0.5;
			vec2 n = floor( p ), f = p - n, q = n + 0.5;
			shadow = mix( mix( ${tap(0, 0)}, ${tap(1, 0)}, f.x ), mix( ${tap(0, 1)}, ${tap(1, 1)}, f.x ), f.y );
`;
(() => {
  const k = 'shadowmap_pars_fragment', s = THREE.ShaderChunk && THREE.ShaderChunk[k];
  const m = s && /(#if defined\(\s*SHADOWMAP_TYPE_PCF\s*\))[\s\S]*?(#elif defined\(\s*SHADOWMAP_TYPE_PCF_SOFT\s*\))[\s\S]*?(#elif defined\(\s*SHADOWMAP_TYPE_VSM\s*\))/.exec(s);
  if (m) THREE.ShaderChunk[k] = s.slice(0, m.index) + m[1] + LIGHT4 + m[2] + SOFT9 + '\t\t' + m[3] + s.slice(m.index + m[0].length);
})();

// ---- one byte per texel: old browsers and graphics cards (WebGL 1: Windows XP) know no red-only textures
export const ONE = { data: THREE.RedFormat, target: THREE.RedFormat };
const BONES = 32;   // (texels along the side of an old card's bone texture: 256 bones)
export function oldGL(r) {
  if (r.capabilities.isWebGL2) return;
  ONE.data = THREE.LuminanceFormat; ONE.target = THREE.RGBAFormat;
  THREE.Material.prototype.extensions = { derivatives: true };   // (dFdx / fwidth have to be asked for)
  const k = 'skinning_pars_vertex', C = THREE.ShaderChunk, i = C[k].indexOf('mat4 getBoneMatrix');   // no texelFetch / textureSize either
  if (i >= 0) C[k] = C[k].slice(0, i) + `mat4 getBoneMatrix( const in float i ) {
		float j = floor( i + .5 ) * 4., y = ( floor( j / ${BONES}. ) + .5 ) / ${BONES}., x = ( mod( j, ${BONES}. ) + .5 ) / ${BONES}., d = 1. / ${BONES}.;
		return mat4( texture2D( boneTexture, vec2( x, y ) ), texture2D( boneTexture, vec2( x + d, y ) ), texture2D( boneTexture, vec2( x + 2. * d, y ) ), texture2D( boneTexture, vec2( x + 3. * d, y ) ) );
	}
#endif`;
  THREE.Skeleton.prototype.computeBoneTexture = function () {
    const m = new Float32Array(BONES * BONES * 4); m.set(this.boneMatrices.subarray(0, m.length)); this.boneMatrices = m;
    this.boneTexture = new THREE.DataTexture(m, BONES, BONES, THREE.RGBAFormat, THREE.FloatType); this.boneTexture.needsUpdate = true; return this;
  };
}

// ---- the fog of war, blurred ahead of time
export const FOG_READ = (uv) => `texture2D(uFowS, clamp(${uv}, 0.0, 1.0)).r`;
export class SoftFog {
  constructor() {
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uFow: { value: null }, uMapSize: { value: 96 } }, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D uFow; uniform float uMapSize; varying vec2 vUv;
void main() { float a = 0.0;
  for (int k = -2; k <= 2; k++) for (int q = -2; q <= 2; q++) {
    float w = (k == 0 ? 6.0 : (k == 1 || k == -1) ? 4.0 : 1.0) * (q == 0 ? 6.0 : (q == 1 || q == -1) ? 4.0 : 1.0);
    a += w * texture2D(uFow, clamp(vUv + vec2(float(k), float(q)) * 0.8 / uMapSize, 0.0, 1.0)).r; }
  a /= 256.0; a = a * a * (3.0 - 2.0 * a);
  gl_FragColor = vec4(a, a, a, 1.0); }`,
    }); this.mat.userData.now = true;      // (hazir.js: never left out)
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    this.scene = new THREE.Scene(); const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; this.scene.add(m);
    this.cam = new THREE.Camera(); this.rt = null; this.tex = null; this.ver = -1;
  }
  // draws the blur again when the fog texture changed; returns the texture to read (null: none yet)
  update(r, fow, N) {
    if (!fow) return null;
    const size = Math.min(768, Math.max(64, N * 2));
    if (!this.rt || this.rt.width !== size) {
      if (this.rt) this.rt.dispose();
      this.rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: ONE.target, type: THREE.UnsignedByteType });
      this.tex = null;
    }
    if (this.tex === fow && this.ver === fow.version) return this.rt.texture;
    this.tex = fow; this.ver = fow.version;
    this.mat.uniforms.uFow.value = fow; this.mat.uniforms.uMapSize.value = N;
    const old = r.getRenderTarget(), sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.setRenderTarget(old); r.shadowMap.autoUpdate = sh;
    return this.rt.texture;
  }
  lost() { this.tex = null; this.ver = -1; }   // (a restored WebGL context comes back with an empty target)
}

// ---- drawing tiers
// pr: highest pixel ratio, min: how far it may drop, shadow: side of the shadow map (0: none), aa: smoothed edges, fx: edges smoothed afterwards (cheap)
export const TIERS = {
  high: { pr: 2, min: .75, shadow: 2048, soft: true, aa: true, fx: true, grass: 1 },
  mid: { pr: 1.25, min: .75, shadow: 1024, soft: false, aa: false, fx: true, grass: 1 },
  low: { pr: 1, min: .55, shadow: 0, soft: false, aa: false, grass: 0 },
};
const STRONG = /\b(RTX|GTX (9|1[0-9])\d\d|RX (5[5-9]|[6-9])\d{2,3}|Radeon Pro|Quadro|Arc\W+(A|B)\d{3}|Apple (M\d|GPU))/i;
const WEAK = /SwiftShader|Basic Render|llvmpipe|Software|HD Graphics(?! \d{3,4}\b.*(6[2-9]|7)\d\d)|GMA|Mali|Adreno \(TM\) [3-5]|PowerVR|GeForce (GT )?\d{3}M?\b|Radeon (HD|R[2-5])/i;
export function guessTier(gl) {
  try {
    const e = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    return STRONG.test(n) ? 'high' : WEAK.test(n) ? 'low' : 'mid';
  } catch (err) { return 'mid'; }
}
const KEY = 'otuken.gfx';
export const savedTier = () => { try { const t = localStorage.getItem(KEY); return TIERS[t] ? t : null; } catch (err) { return null; } };
export const saveTier = (t) => { try { localStorage.setItem(KEY, t); } catch (err) { /* private window */ } };
// the picture's resolution that ran smoothly on this machine, for each tier
const prs = () => { try { return JSON.parse(localStorage.getItem('otuken.pr')) || {}; } catch (err) { return {}; } };
export const savedPr = (t) => { const v = +prs()[t]; return v >= .5 && v <= 2 ? v : 0; };
export const savePr = (t, v) => { try { localStorage.setItem('otuken.pr', JSON.stringify({ ...prs(), [t]: v })); } catch (err) { /* private window */ } };
export const startPr = (t) => Math.min(window.devicePixelRatio || 1, TIERS[t].pr, savedPr(t) || (t === 'high' ? 2 : 1));
// the tier to start with: what the player picked, else what this machine managed last time, else a guess by its chip
export function firstTier() {
  try {
    const s = JSON.parse(localStorage.getItem('otuken.settings') || localStorage.getItem('settings') || '{}');
    if (TIERS[s.gfx]) return s.gfx;
  } catch (err) { /* no settings yet */ }
  const old = savedTier(); if (old) return old;
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl'); if (!gl) return 'low';
    const t = guessTier(gl), x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext();
    return t;
  } catch (err) { return 'mid'; }
}
