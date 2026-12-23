// Ötüken - the welcome scene in 3D (src/ui/karsilama.js puts it behind the menus). A moonlit steppe: a Göktürk rider with
// the Kayı tamga on his banner gallops in slow motion past a row of balbals toward the giant Tepegöz, chained far away.
// The camera rides along: near things slide by, each row of depth at its own pace, and what is far stands still, so the
// ride has no end. The figures are generated models made light by tools/make-welcome.py, the flat pictures come from
// tools/make-welcome-art.py; tents, birds, grass and cloth are built here.
// It answers the player: the camera and the giant's eye follow the pointer, the grass bends under it; the giant, the rider,
// a balbal, the moon can be clicked. A slow machine gets fewer pixels and less grass by itself (the quality loop in tick()).
import * as THREE from 'three';
import { parse } from '../render/unit-models.js';
import { fetchAsset, assetUrls, cdnFailed } from '../cdn.js';
import { tr } from '../i18n.js';
import { FIGURES } from './karsilama-figur.js';

const DIR = 'ui/karsilama/', V3 = THREE.Vector3, { sin, cos, PI, min, max, abs, exp } = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const EYE = 1.62, FOV = 30, TAN = Math.tan(FOV * PI / 360), SPEED = 2.7, STRIDE = 1.75;   // m/s of the ride, seconds a leap (slow motion)
const RZ = -11.5, STONE_Z = -16.5, GIANT_Z = -92, FOG = [.105, .19, .265];
// how fast a row of this depth slides by: true near the rider, slower and slower behind, still where the giant sits
const pace = (z) => 1 - ss(26, 84, -z);
// the lie of the land: flat along the ride, a hollow, then the giant's rise
const land = (x, z) => { const d = -z; return .10 * sin(d * .9) * ss(6, 3, d) - 1.1 * ss(20, 38, d) + 4.4 * ss(44, 92, d) + ss(36, 70, d) * (1.5 * sin(x * .045 + 1.2) + .8 * sin(x * .021 + d * .05)); };
const GLSL_LAND = `float ss(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
float land(float x, float z) { float d = -z; return .10 * sin(d * .9) * ss(6., 3., d) - 1.1 * ss(20., 38., d) + 4.4 * ss(44., 92., d) + ss(36., 70., d) * (1.5 * sin(x * .045 + 1.2) + .8 * sin(x * .021 + d * .05)); }`;
// the words on the balbals (cells of runik.webp) and what they mean
const WORDS = [['Türk', 'güçlü, türeyen'], ['Tengri', 'gök ve göğün tanrısı'], ['Ötüken', 'kutsal yurt'], ['Kağan', 'hükümdar'], ['Bilge', 'bilen, akıllı'], ['Budun', 'halk, millet'], ['Umay', 'çocukları koruyan ana'], ['Alp', 'yiğit savaşçı']];

function picture(name, srgb = true) {
  const urls = assetUrls(DIR + name), one = (i) => new THREE.TextureLoader().loadAsync(urls[i]);
  return one(0).catch((e) => { if (urls.length < 2) throw e; cdnFailed(); return one(1); }).then((t) => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; return t; });
}
async function figure(id) {
  const [buf, map, nor] = await Promise.all([fetchAsset(DIR + id + '.bin').then((r) => { if (!r.ok) throw new Error(id + ' ' + r.status); return r.arrayBuffer(); }), picture(id + '.webp'), picture(id + '-n.webp', false)]);
  return { ...parse(buf), map, nor };
}
// a skin with its bones: { mesh, b: {name: bone} }, every bone remembers where it rests
function rig(fig, mat) {
  const mesh = new THREE.SkinnedMesh(fig.parts.body.geo, mat), b = {}, L = [];
  for (const q of fig.bones) { const o = new THREE.Bone(); o.name = q.n; o.position.set(...q.p); o.userData.p = o.position.clone(); (q.a ? b[q.a] : mesh).add(o); b[q.n] = o; L.push(o); }
  mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(L)); mesh.frustumCulled = false; return { mesh, b };
}

export async function buildScene(me) {
  me.cfg = FIGURES; const { cv } = me, low = document.documentElement.classList.contains('gfx-low');
  const [sky, runes, cloth, rider, giant, stone] = await Promise.all([picture('gok.webp'), picture('runik.webp', false), picture('sancak.webp'), figure('suvari'), figure('dev'), figure('balbal')]);
  const R = new THREE.WebGLRenderer({ canvas: cv, antialias: !low, alpha: false, stencil: false, powerPreference: 'default' });
  R.toneMapping = THREE.NoToneMapping; R.setClearColor(new THREE.Color(...FOG)); R.autoClear = false;
  const S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, 1, .3, 400); S.fog = new THREE.FogExp2(new THREE.Color(...FOG), .0062);
  const U = { T: { value: 0 }, go: { value: 0 }, P: { value: new THREE.Vector4(0, 0, -9, 0) }, fog: { value: new THREE.Color(...FOG) }, rider: { value: new V3(0, 0, RZ) }, wind: { value: 1 } };
  const dead = [];   // what to let go of at the end
  const add = (geo, mat, parent = S) => { const m = new THREE.Mesh(geo, mat); parent.add(m); dead.push(geo, mat); return m; };

  // ---------- the sky: the painting, its clouds drifting, stars that twinkle, the moon's breath
  const skyMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { M: { value: sky }, T: U.T, V: { value: new THREE.Vector4(1, 1, 0, 0) }, moon: { value: new THREE.Vector2(.639, .703) }, glow: { value: 0 }, star: { value: new THREE.Vector4(0, 0, 0, 0) }, A: { value: 2.33 } },
    vertexShader: 'uniform vec4 V; varying vec2 u; void main() { u = uv * V.xy + V.zw; gl_Position = vec4(position.xy * 2., 1., 1.); }',
    fragmentShader: `uniform sampler2D M; uniform float T, glow, A; uniform vec2 moon; uniform vec4 star; varying vec2 u;
      float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      void main() { vec2 q = u; float hi = smoothstep(.5, .62, u.y), md = length((u - moon) * vec2(A, 1.)); float free = smoothstep(.085, .14, md);
        q.x += hi * free * .010 * sin(T * .045 + u.y * 9.); q.y += hi * free * .004 * sin(T * .06 + u.x * 14.); vec3 c = texture2D(M, q).rgb;
        vec2 g = floor(u * vec2(A, 1.) * 95.), f = fract(u * vec2(A, 1.) * 95.) - .5; float r = h(g); vec2 o = vec2(h(g + 3.), h(g + 7.)) * .6 - .3;
        float dark = 1. - smoothstep(.10, .26, dot(c, vec3(.33))); c += step(.94, r) * hi * free * dark * smoothstep(.16, .0, length(f - o)) * (.35 + .65 * pow(.5 + .5 * sin(T * (1. + 2.6 * h(g + 11.)) + r * 90.), 2.)) * vec3(.75, .86, 1.);
        c += vec3(.42, .60, .85) * exp(-md * 6.5) * (.10 + .03 * sin(T * .5) + glow * .5);
        if (star.w > 0.) { vec2 d = (u - star.xy) * vec2(A, 1.), a = normalize(vec2(-.86, -.34)); float s = dot(d, -a), w = abs(dot(d, vec2(-a.y, a.x))); c += vec3(.9, .96, 1.) * smoothstep(.0045, 0., w) * smoothstep(0., .01, s) * smoothstep(.26, 0., s) * star.w; }
        gl_FragColor = vec4(c, 1.); #include <colorspace_fragment> }` });
  const skyMesh = add(new THREE.PlaneGeometry(1, 1), skyMat); skyMesh.frustumCulled = false; skyMesh.renderOrder = -10;

  // ---------- light: the moon behind on the right, its sheen from the front left, the night sky all around
  const moonL = new THREE.DirectionalLight(0xb9d4ff, 3.1); moonL.position.set(7, 9, -9); S.add(moonL);
  const key = new THREE.DirectionalLight(0xe6e9f2, 2.5); key.position.set(-5, 6, 9); S.add(key); S.add(new THREE.HemisphereLight(0x7ea2d8, 0x27331f, 1.25));

  // ---------- the ground and the grass on it
  const gg = new THREE.PlaneGeometry(1, 1, 60, 70); { const p = gg.attributes.position; for (let i = 0; i < p.count; i++) { const v = .5 - p.getY(i), z = -1.2 - 150 * v ** 1.9, x = p.getX(i) * (26 + 2.4 * -z); p.setXYZ(i, x, land(x, z), z); } }
  const GROUND = `vec3 ground(vec2 p, float d) { float n = .5 + .25 * sin(p.x * .7 + sin(p.y * .5) * 2.) + .25 * sin(p.y * 1.1 + p.x * .23); return mix(vec3(.020, .044, .036), vec3(.043, .082, .052), n); }
    vec3 far(vec3 c, float d, vec3 fog) { return mix(c, fog, 1. - exp(-d * d * .000085 - d * .0022)); }`;
  const groundMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 w; void main() { w = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 fog, rider; varying vec3 w; ${GROUND} void main() { vec3 c = ground(w.xz, -w.z); vec2 r = (w.xz - rider.xz) / vec2(1.9, .55); c *= 1. - .6 * exp(-dot(r, r)); gl_FragColor = vec4(far(c, -w.z, fog), 1.); #include <colorspace_fragment> }` });
  add(gg, groundMat).frustumCulled = false;

  const N = low ? 5200 : 13000, BL = 6, SEG = 3, gp = [], gi = [];   // one tuft: BL bent blades; the attribute: x sideways, height 0..1, which blade, which edge
  for (let b = 0; b < BL; b++) { const o = gp.length / 4; for (let s = 0; s <= SEG; s++) { if (s === SEG) gp.push(0, 1, b, 0); else gp.push(-1, s / SEG, b, 0, 1, s / SEG, b, 1); }
    for (let s = 0; s < SEG - 1; s++) { const a = o + s * 2; gi.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } const a = o + (SEG - 1) * 2; gi.push(a, a + 1, a + 2); }
  const tg = new THREE.InstancedBufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(gp.flatMap((v, i) => i % 4 === 3 ? [] : [v]), 3)); tg.setIndex(gi);
  const ia = new Float32Array(N * 4), ib = new Float32Array(N * 3); let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const order = Array.from({ length: N }, () => { const u = rnd(); return 3.4 * (88 / 3.4) ** (u ** .84); });   // more of them near; drawn in a mixed order, so fewer is thinner everywhere
  order.forEach((d, i) => { const W = 2 * d * TAN * 2.5 + 3; ia.set([rnd(), -d, W, pace(-d)], i * 4); ib.set([rnd(), rnd(), rnd()], i * 3); });
  tg.setAttribute('A', new THREE.InstancedBufferAttribute(ia, 4)); tg.setAttribute('B', new THREE.InstancedBufferAttribute(ib, 3)); tg.instanceCount = N;
  const grassMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, vertexShader: `attribute vec4 A; attribute vec3 B; uniform float T, go, wind; uniform vec4 P; uniform vec3 rider; varying vec4 c; varying float d; ${GLSL_LAND}
      void main() { float z = A.y, x = (fract(A.x - go * A.w / A.z) - .5) * A.z; d = -z; float b = position.z, r1 = fract(B.x * 7.3 + b * .37), r2 = fract(B.y * 5.1 + b * .61);
        float gust = sin(T * .9 - x * .55 + z * .35 + sin(x * .21) * 2.) * .5 + .5, far = pow(d / 11., .62);
        float h = mix(.24, .52, r1) * mix(.8, 1.25, B.z) * far * (1. + .55 * smoothstep(7.5, 4.2, d)); float dry = step(.93, B.x) * step(b, 1.5); h *= 1. + dry * .7;
        float k = position.y, a = r2 * 6.283, w = mix(.011, .019, r1) * far * (1. - .15 * k) * (1. - dry * .45); vec2 root = vec2(x, z) + vec2(cos(a), sin(a)) * .13 * far * r1;
        vec2 lean = vec2(cos(a), sin(a)) * .16 + vec2(-.34 * gust * wind - .10 * sin(T * 2.3 + a * 3. + x), .04);
        vec2 q = root - P.xz; float e = exp(-dot(q, q) / (.55 * far)) * P.w; lean += normalize(q + 1e-4) * e * 1.15; h *= 1. - .35 * e;
        vec2 rr = (root - rider.xz) / vec2(1.7, .5); float under = exp(-dot(rr, rr)); h *= 1. - .45 * under;
        vec3 p = vec3(root.x, land(x, z), root.y); p.xz += lean * h * k * k; p.y += h * k * (1. - .28 * k * dot(lean, lean) * 1.6); p.x += position.x * w * (1. - k);
        float tip = k * k; vec3 base = mix(vec3(.022, .050, .038), vec3(.030, .066, .044), B.y), top = mix(vec3(.085, .185, .120), vec3(.150, .235, .125), B.z); top = mix(top, vec3(.42, .36, .20), dry);
        c.rgb = mix(base, top, tip) + vec3(.16, .25, .30) * tip * (.12 + .55 * gust * gust) * (.5 + .5 * position.x) + vec3(.10, .32, .34) * e * tip; c.rgb *= 1. - .55 * under; c.a = 1.; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: `uniform vec3 fog; varying vec4 c; varying float d; ${GROUND} void main() { gl_FragColor = vec4(far(c.rgb, d, fog), 1.); #include <colorspace_fragment> }` });
  const grass = add(tg, grassMat); grass.frustumCulled = false;

  // ---------- the giant
  const lit = (f, o = {}) => { const m = new THREE.MeshStandardMaterial({ map: f.map, normalMap: f.nor, roughness: .82, metalness: 0, ...o }); dead.push(m, f.map, f.nor, f.parts.body.geo); return m; };
  const gm = lit(giant), G = rig(giant, gm), gRoot = new THREE.Group(); gRoot.add(G.mesh); S.add(gRoot);
  const eyeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.25, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })(); dead.push(eyeTex);
  const glow = (color, op, parent) => { const m = new THREE.SpriteMaterial({ map: eyeTex, color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), s = new THREE.Sprite(m); dead.push(m); parent.add(s); return s; };
  const EYEP = me.cfg.eye, eye = glow(0xff8a2a, .9, G.b.head), core = glow(0xffe2a0, 1, G.b.head); for (const s of [eye, core]) s.position.set(EYEP[0], EYEP[1], EYEP[2]).sub(me.cfg.headAt);

  // ---------- the rider and his banner
  const rm = lit(rider, { roughness: .72 }), H = rig(rider, rm), rRoot = new THREE.Group(), RS = me.cfg.riderScale; rRoot.add(H.mesh); H.mesh.scale.setScalar(RS); rRoot.rotation.y = PI / 2 + .16; S.add(rRoot);
  const fg = new THREE.PlaneGeometry(1, 1, 26, 12); fg.translate(.5, 0, 0);
  const flagMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, uniforms: { M: { value: cloth }, T: U.T, wind: U.wind, up: { value: 0 } }, vertexShader: `uniform float T, wind; varying vec2 u; varying float sh; varying float dd;
      vec3 bend(vec2 q) { float s = q.x, a = .11 * pow(s, .75), t = T * 5.2 * mix(.9, 1.25, wind - .5); float w = sin(s * 7.5 - t + q.y * 1.1) + .45 * sin(s * 13. - t * 1.7 + q.y * 2.3); return vec3(s * (1. - .05 * a), q.y - .13 * s * s + .03 * sin(t * .5 - s * 4.) * s, a * w); }
      void main() { u = uv; vec2 q = vec2(position.x, position.y); vec3 p = bend(q), px = bend(q + vec2(.03, 0.)) - p, py = bend(q + vec2(0., .03)) - p; vec3 n = normalize(cross(px * vec3(1., .66, 1.), py * vec3(1., .66, 1.))); vec3 N = normalize(normalMatrix * n); sh = abs(N.z) * .55 + .45 * clamp(N.x * -.6 + N.y * .5 + .5, 0., 1.);
        vec4 m = modelViewMatrix * vec4(p, 1.); dd = -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform sampler2D M; uniform float up; varying vec2 u; varying float sh, dd; void main() { vec4 c = texture2D(M, u); if (c.a < .5) discard; vec3 k = c.rgb * (.22 + .95 * sh * sh) * vec3(.93, .99, 1.1) * (1. + up * .7); gl_FragColor = vec4(k, 1.); #include <colorspace_fragment> }` }); dead.push(cloth);
  const F = me.cfg.flag, flag = add(fg, flagMat, H.b[F.bone]); flag.position.set(...F.at).sub(me.cfg.boneAt[F.bone]); flag.scale.set(F.w, F.h, F.w); flag.rotation.set(F.tilt || 0, PI / 2, 0); flag.frustumCulled = false;   // (it streams toward the horse's tail: -z of the model)

  // ---------- the balbals: one stone, each with its own carved word
  const BN = 5, GAP = 7.4, B = [];
  for (let i = 0; i < BN; i++) {
    const m = lit(stone, { roughness: .95 }), un = { W: { value: new THREE.Vector2() }, glow: { value: 0 } }; const C = me.cfg.carve;
    m.onBeforeCompile = (s) => { s.uniforms.RU = { value: runes }; s.uniforms.RW = un.W; s.uniforms.RG = un.glow;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 rp; varying float rf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nrp = position; rf = normal.z;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D RU; uniform vec2 RW; uniform float RG; varying vec3 rp; varying float rf; float rcut = 0.;
        float rune(vec2 q) { vec2 t = (q - vec2(${C.x0}, ${C.y0})) / vec2(${C.w}, ${C.h}); if (t.x < 0. || t.x > 1. || t.y < 0. || t.y > 1.) return 0.; return texture2D(RU, RW + t * vec2(.5, .25)).r; }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ float f = smoothstep(.25, .55, rf); rcut = rune(rp.xy) * f; float e = ${(C.w / 170).toFixed(5)}; vec2 g = vec2(rune(rp.xy + vec2(e, 0.)) - rune(rp.xy - vec2(e, 0.)), rune(rp.xy + vec2(0., e)) - rune(rp.xy - vec2(0., e))) * f; normal = normalize(normal + vec3(g, 0.) * 1.1); }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ndiffuseColor.rgb *= 1. - .72 * rcut; totalEmissiveRadiance += vec3(.10, .85, .95) * rcut * RG;'); };
    const o = new THREE.Mesh(stone.parts.body.geo, m); S.add(o); const halo = glow(0x35d8e8, 0, S); B.push({ o, un, halo, i, x0: i * GAP, word: i, lit: 0, hold: 0 });
  }
  dead.push(runes); const setWord = (b, w) => { b.word = w; b.un.W.value.set(w % 2 * .5, .75 - (w >> 1) * .25); }; B.forEach((b) => setWord(b, b.i));
  const shade = add(new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2)), new THREE.MeshBasicMaterial({ map: eyeTex, color: 0x02060a, transparent: true, opacity: .0, depthWrite: false })); shade.visible = false;

  // ---------- the camp far off: felt tents with a lit door, smoke above them
  const tents = [], felt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }); dead.push(felt);
  const tentGeo = (() => { const pos = [], col = [], P = (r, y, a) => [r * sin(a), y, r * cos(a)], n = 18, ring = [[1, 0, .50, .47, .42], [1.02, .10, .50, .47, .42], [1.02, .10, .36, .10, .08], [1.02, .17, .36, .10, .08], [1.02, .17, .62, .59, .53], [1, .56, .66, .63, .57], [1, .56, .36, .10, .08], [1.06, .63, .36, .10, .08], [1.06, .63, .58, .55, .49], [.6, .95, .66, .63, .57], [.2, 1.14, .60, .57, .51], [.2, 1.14, .20, .15, .11], [.13, 1.24, .20, .15, .11], [0, 1.25, .10, .07, .05]];
    for (let r = 0; r < ring.length - 1; r++) { const [r0, y0, ...c0] = ring[r], [r1, y1, ...c1] = ring[r + 1]; if (r0 === r1 && y0 === y1) continue; for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI, q = [P(r0, y0, a), P(r0, y0, b), P(r1, y1, b), P(r0, y0, a), P(r1, y1, b), P(r1, y1, a)], c = [c0, c0, c1, c0, c1, c1]; q.forEach((v, k) => { pos.push(...v); const s = i % 2 ? .92 : 1; col.push(c[k][0] * s, c[k][1] * s, c[k][2] * s); }); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g; })();
  const doorGeo = new THREE.PlaneGeometry(.42, .50), doorMat = new THREE.MeshBasicMaterial({ color: 0xffa448, fog: false }); dead.push(tentGeo, doorGeo, doorMat);
  const smokeMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { T: U.T }, vertexShader: 'uniform float T; varying vec2 u; void main() { u = uv; vec3 p = position; float k = uv.y; p.x = p.x * (.25 + k * 1.3) + k * k * .9 + .18 * sin(k * 7. - T * .8) * k; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }', fragmentShader: 'uniform float T; varying vec2 u; void main() { float k = u.y, w = 1. - abs(u.x - .5) * 2.; float a = w * w * smoothstep(0., .08, k) * pow(1. - k, 1.4) * (.7 + .3 * sin(k * 19. - T * 1.6 + u.x * 4.)); gl_FragColor = vec4(.62, .72, .84, a * .34); }' });
  const smokeGeo = new THREE.PlaneGeometry(1, 1, 1, 14).translate(0, .5, 0); dead.push(smokeMat, smokeGeo);
  for (const [x, z, s, r] of [[.70, -52, 2.5, -.5], [.86, -58, 2.9, -.3], [1.05, -50, 2.3, -.7], [-.95, -56, 2.6, .4], [-.55, -64, 2.8, .2], [-1.3, -60, 2.4, .5]]) {
    const g = new THREE.Group(), t = new THREE.Mesh(tentGeo, felt), d = new THREE.Mesh(doorGeo, doorMat), sm = new THREE.Mesh(smokeGeo, smokeMat); d.position.set(0, .30, 1.035); sm.scale.set(1.2, 4.2, 1); sm.position.y = 1.2; g.add(t, d, sm); const w = glow(0xff9a3c, .5, g); w.position.set(0, .3, 1.3); w.scale.setScalar(2.2); g.scale.setScalar(s); S.add(g); tents.push({ g, d, w, sm, x, z, r, s, f: x * 40, boost: 0 });
  }

  // ---------- mist between the rows, seeds in the air, dust under the hoofs, birds
  const mistMat = (a, v) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { T: U.T, C: { value: new THREE.Color(.24, .36, .46) }, a: { value: a }, v: { value: v } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float T, a, v; uniform vec3 C; varying vec2 u; float h(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
      void main() { vec2 q = vec2(u.x * 9. + T * v, u.y * 2.6); float m = .55 * n(q) + .3 * n(q * 2.1 + 3.) + .15 * n(q * 4.3 + 9.); gl_FragColor = vec4(C, a * smoothstep(.30, .85, m) * smoothstep(0., .35, u.y) * smoothstep(1., .4, u.y)); }` });
  for (const [z, w, h, a, v, y] of [[-30, 60, 3.2, .30, .035, -1.0], [-46, 90, 5, .42, .022, -.3], [-74, 130, 7, .5, .014, 2.2]]) { const m = add(new THREE.PlaneGeometry(w, h), mistMat(a, v)); m.position.set(0, y + h * .35, z); m.renderOrder = 3; }
  const pts = (n, vs, uni, fsCol) => { const g = new THREE.BufferGeometry(), s = new Float32Array(n * 3).map(rnd); g.setAttribute('position', new THREE.BufferAttribute(s, 3)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { T: U.T, go: U.go, px: { value: 1 }, rider: U.rider, ...uni }, vertexShader: `uniform float T, go, px; uniform vec3 rider; varying float a; ${vs}`, fragmentShader: `varying float a; void main() { float k = smoothstep(.5, .0, length(gl_PointCoord - .5)); gl_FragColor = vec4(${fsCol}, k * a); }` }); const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 4; S.add(o); dead.push(g, m); return m; };
  const seeds = pts(low ? 24 : 80, 'void main() { vec3 s = position; float z = -5. - 26. * s.z, W = 2. * -z * .8 + 3.; vec3 p = vec3((fract(s.x - (go * .9 + T * .35) / W) - .5) * W, .2 + 3.6 * fract(s.y + T * .02) + .25 * sin(T * .7 + s.x * 40.), z); a = .5 * (.5 + .5 * sin(T * (1. + s.y) + s.x * 60.)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_PointSize = px * .035 / gl_Position.w; }', {}, 'vec3(1., .93, .72)');
  const dust = pts(low ? 26 : 60, 'void main() { vec3 s = position; float t = fract(s.x + T / (1.1 + s.y)); vec3 p = rider + vec3(-.2 - 1.6 * s.z - t * 1.9, .05 + t * (.55 + .5 * s.y), (s.y - .5) * .7); a = .16 * smoothstep(0., .1, t) * (1. - t) * (1. - t); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_PointSize = px * (.35 + 1.1 * t) / gl_Position.w; }', {}, 'vec3(.55, .60, .58)');
  const birds = (() => { const n = 9, g = new THREE.BufferGeometry(), p = [], k = []; for (let i = 0; i < n; i++) { const a = rnd(), b = rnd(), c = rnd(); for (const v of [[0, 0, .25], [-1, 1, 0], [0, 0, -.25], [0, 0, -.25], [1, 1, 0], [0, 0, .25]]) { p.push(...v); k.push(a, b, c); } } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('K', new THREE.Float32BufferAttribute(k, 3));
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { T: U.T, t0: { value: -99 }, at: { value: new V3() } }, vertexShader: 'attribute vec3 K; uniform float T, t0; uniform vec3 at; void main() { float t = T - t0 - K.x * .5; vec3 p = position; p.y *= .55 * sin(T * (9. + 4. * K.y) + K.z * 9.); p *= .8; vec3 c = at + vec3((K.x - .5) * 14., (K.z - .5) * 4., (K.y - .5) * 8.) + vec3((-3. - 6. * K.y) * t, t * (2.6 + 1.6 * K.z), 3. * t); gl_Position = t < 0. || t > 9. ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(p.zyx + c, 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(.05, .08, .12, 1.); }' });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; S.add(o); dead.push(g, m); return m; })();

  // ---------- the player's hand
  const st = me.st = { roar: -99, dash: -99, howl: -99, shake: 0, hover: '', px: 0, py: 0, travel: 0, gait: 0, t: 0, wind: 1, eyeX: 0, eyeY: 0 };
  const sound = (n, v) => { try { me.ui?.app?.audio?.play(n, v); } catch { /* no sound is fine */ } };
  const say = document.createElement('div'); say.className = 'ks-soz'; me.el.append(say); let sayT = 0;
  const tell = (head, txt) => { say.textContent = ''; const b = document.createElement('b'); b.textContent = head; say.append(b, txt ? ' ' + txt : ''); say.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => say.classList.remove('on'), 3800); };
  const v = new V3(), W = [1, 1], spot = (p, r) => { v.copy(p).project(cam); return [(v.x + 1) / 2 * W[0], (1 - v.y) / 2 * W[1], r * W[1] / (2 * TAN * max(1, cam.position.z - p.z))]; };
  const tmp = new V3();
  function hit(x, y) {   // what is under the pointer, the nearest first
    const on = (p, r, sx = 1, sy = 1) => { const [a, b, q] = spot(p, r); return ((x - a) / (q * sx)) ** 2 + ((y - b) / (q * sy)) ** 2 < 1; };
    if (on(tmp.set(rRoot.position.x, rRoot.position.y + 1.45, RZ), 1.55, 1, .95)) return 'rider';
    for (const b of B) if (on(tmp.set(b.o.position.x, b.o.position.y + 1.15, b.o.position.z), 1.2, .55, 1)) return 'stone' + b.i;
    if (on(tmp.copy(gRoot.position).setY(gRoot.position.y + me.gH * .45), me.gH * .5, 1.0, 1)) return 'giant';
    for (const t of tents) if (on(tmp.copy(t.g.position).setY(t.g.position.y + t.s * .6), t.s * 1.2)) return 'tent';
    const [mx, my, mr] = me.moon || [0, 0, 0]; return Math.hypot(x - mx, y - my) < mr ? 'moon' : y < my + mr * 5 && y < W[1] * .5 ? 'sky' : '';
  }
  me.hit = hit;
  me.act = (x, y) => {
    const h = hit(x, y); if (!h) return '';
    if (h === 'giant' && st.t - st.roar > 3.4) { st.roar = st.t; sound('tepegozRoar'); birds.uniforms.t0.value = st.t + .3; tell(tr('Tepegöz')); setTimeout(() => sound('birds'), 700); }
    if (h === 'rider' && st.t - st.dash > 3) { st.dash = st.t; sound('spear'); tell(tr('Göktürk atlısı'), tr('Sancağında Kayı boyunun damgası var.')); }
    if (h.startsWith('stone')) { const b = B[+h.slice(5)], w = WORDS[b.word]; b.hold = 4; tell(w[0], tr(w[1])); sound('spark'); }
    if (h === 'tent') { for (const t of tents) t.boost = 1; }
    if (h === 'moon' && st.t - st.howl > 4) { st.howl = st.t; sound('wolfHowl'); }
    if (h === 'sky' && !(skyMat.uniforms.star.value.w > 0)) { st.star = st.t; const V = skyMat.uniforms.V.value; st.sx = x / W[0] * V.x + V.z; st.sy = (1 - y / W[1]) * V.y + V.w; }
    return h;
  };

  // ---------- one moment of the scene
  const Q = new V3(), pose = (b, x = 0, y = 0, z = 0) => b && b.rotation.set(x, y, z), rest = (b, y = 0, z = 0) => b && b.position.copy(b.userData.p).add(Q.set(0, y, z));
  function moment(dt) {
    const T = st.t, asp = W[0] / W[1], wide = ss(1.15, 1.6, asp), dash = ss(0, .5, T - st.dash) * ss(3.4, 2.2, T - st.dash), roar = T - st.roar, pull = roar < 3.2 ? ss(0, .28, roar) * ss(3.2, 1.6, roar) : 0;
    const calm = max(0, sin(T * .47)) ** 24 * .55, tug = max(pull, calm);   // now and then he tries his chains by himself
    st.travel += dt * SPEED * (1 + .75 * dash); st.gait += dt / STRIDE * (1 + .55 * dash); st.wind += (1 + .5 * dash + .5 * pull - st.wind) * min(1, dt * 2);
    U.T.value = T; U.go.value = st.travel; U.wind.value = st.wind;
    st.px += (me.tx - st.px) * min(1, dt * 2.2); st.py += (me.ty - st.py) * min(1, dt * 2.2);
    // the camera: it comes down out of the sky, then only breathes and leans with the pointer
    const intro = (1 - ss(0, 4.6, T)) ** 1.5; st.shake = max(0, st.shake + (pull * .8 - st.shake) * min(1, dt * 6)); const q = st.shake * .035;
    cam.position.set(st.px * .75 + .08 * sin(T * .21) + q * sin(T * 47), EYE - st.py * .22 + .03 * sin(T * .33) + intro * 3.2 + q * sin(T * 53 + 1), 0 + intro * 2.5);
    cam.rotation.set(.034 + st.py * -.010 - intro * .10, -st.px * .030, q * .12 * sin(T * 41), 'YXZ'); cam.updateMatrixWorld();
    // the painting covers the window; its hills stand on our horizon, the moon beside the giant
    const A = sky.image.width / sky.image.height, hz = .5 + .5 * Math.tan(-cam.rotation.x) / TAN, yy = 1 / 1.06, xx = asp / A * yy; let sx = xx, sy = yy; if (sx > .98) { sy *= .98 / sx; sx = .98; }
    const cx = .639 - sx * mix(.5, .685, wide); skyMat.uniforms.V.value.set(sx, sy, clamp(cx + st.px * .012, 0, 1 - sx), clamp(.375 - sy * hz, 0, 1 - sy)); skyMat.uniforms.A.value = A;
    { const V = skyMat.uniforms.V.value; me.moon = [(.639 - V.z) / V.x * W[0], (1 - (.703 - V.w) / V.y) * W[1], .055 / V.y * W[1] * 1.5]; }
    skyMat.uniforms.glow.value = ss(0, .4, T - st.howl) * ss(3.6, 1, T - st.howl) + (st.hover === 'moon' ? .15 : 0);
    { const k = T - (st.star ?? -9), s = skyMat.uniforms.star.value; if (k < 1.1) s.set(st.sx + k * .24, st.sy - k * .22 * .43 * A * .42, 0, sin(PI * clamp(k / 1.1))); else s.w = 0; }

    // the giant: heavy breath, his head turns to the pointer; when he pulls, the chains and the pillars shake
    const gx = mix(0, .335, wide) * -GIANT_Z * TAN * asp, gh = me.gH = me.cfg.giantH; gRoot.position.set(gx, land(gx, GIANT_Z) - .6, GIANT_Z); gRoot.scale.setScalar(gh / 2); gRoot.rotation.y = me.cfg.giantTurn;
    { const [ex, ey] = spot(tmp.copy(gRoot.position).setY(gRoot.position.y + gh * .7), 1), lx = clamp((me.mx - ex) / W[0] * 1.6, -1, 1), ly = clamp((me.my - ey) / W[1] * 1.6, -1, 1); st.eyeX += (lx - st.eyeX) * min(1, dt * 1.6); st.eyeY += (ly - st.eyeY) * min(1, dt * 1.6); }
    me.cfg.giant(G.b, { T, br: .5 - .5 * cos(T * 1.35), tug, pull, x: st.eyeX, y: st.eyeY, pose, rest });
    const fl = .82 + .12 * sin(T * 2.1) + .06 * sin(T * 7.3), hot = 1 + pull * 1.1 + (st.hover === 'giant' ? .35 : 0); eye.scale.setScalar(.34 * fl * hot); core.scale.setScalar(.11 * hot); eye.material.opacity = min(1, .8 * fl * hot);

    // the rider: the leap, the legs, the rein hand, the lance
    const rx = mix(0, .0, wide) * -RZ * TAN * asp + .25 * sin(T * .23) + dash * .5, p = st.gait * 2 * PI; rRoot.position.set(rx, land(rx, RZ) + me.cfg.riderY, RZ); U.rider.value.copy(rRoot.position).setY(land(rx, RZ));
    me.cfg.rider(H.b, { T, p, dash, pose, rest }); flagMat.uniforms.up.value = dash * .5 + (st.hover === 'rider' ? .25 : 0);

    // the balbals pass; a word lights up when the rider comes by, or under the pointer
    const span = BN * GAP, off = st.travel * pace(STONE_Z);
    for (const b of B) {
      let x = (((b.x0 - off) % span) + span) % span - span / 2; if (x > (b.lastX ?? x) + 5) setWord(b, (b.word + BN) % WORDS.length); b.lastX = x; x += span * .06;
      const s = me.cfg.stoneS * (.94 + .12 * ((b.i * 37 % 10) / 10)); b.o.position.set(x, land(x, STONE_Z) - .12, STONE_Z - (b.i % 2) * .9); b.o.scale.setScalar(s); b.o.rotation.set(-.03 + .05 * (b.i % 3), -x * .035 + .16 * ((b.i * 7 % 5) / 5 - .4), .05 * ((b.i * 13 % 7) / 7 - .5));
      b.hold = max(0, b.hold - dt); const want = max(b.hold > 0 ? 1.5 : 0, st.hover === 'stone' + b.i ? 1 : 0, .85 * exp(-(((x - rx) / 2.3) ** 2))); b.lit += (want - b.lit) * min(1, dt * 3); b.un.glow.value = b.lit * (1 + .12 * sin(T * 3 + b.i)); b.halo.position.set(x, b.o.position.y + s * me.cfg.carve.mid, b.o.position.z + .5); b.halo.scale.setScalar(2.1); b.halo.material.opacity = .13 * b.lit;
    }
    for (const t of tents) { const w = -t.z * TAN * asp * 2.6 + 8, pc = pace(t.z), x = ((((t.x / 2.6 + .5) * w - st.travel * pc) % w) + w) % w - w / 2; t.g.position.set(x, land(x, t.z) - .1, t.z); t.g.rotation.y = t.r - x * .01; t.boost = max(0, t.boost - dt * .4); t.sm.rotation.y = -t.g.rotation.y; t.w.material.opacity = (.42 + .1 * sin(T * 6 + t.f) + .06 * sin(T * 13 + t.f)) * (1 + t.boost * 1.4); t.w.scale.setScalar(2.1 + t.boost * 1.5); }
    birds.uniforms.at.value.set(gx - gh * .3, land(gx, GIANT_Z) + gh * .25, GIANT_Z + 14);
    // the grass gives way under the pointer
    { tmp.set(me.mx / W[0] * 2 - 1, 1 - me.my / W[1] * 2, .5).unproject(cam).sub(cam.position); const k = tmp.y < -.01 ? -cam.position.y / tmp.y : 0, z = tmp.z * k, on = k && -z < 40 && me.inside ? 1 : 0, P = U.P.value; P.w += (on - P.w) * min(1, dt * 5); if (on) { const m = min(1, dt * 9); P.x += (tmp.x * k + cam.position.x - P.x) * m; P.z += (z - P.z) * m; } }
    if (T - (st.look || 0) > .12) { st.look = T; const h = me.inside && me.free ? hit(me.mx, me.my) : ''; if (h !== st.hover) { st.hover = h; document.documentElement.classList.toggle('ks-el', !!h && h !== 'sky'); } }
  }

  // ---------- its size, its quality
  let dpr = low ? .85 : min(devicePixelRatio || 1, 1.5), slow = 0, cnt = 0, sum = 0; const top = dpr;
  function size() { const w = innerWidth, h = innerHeight; if (W[0] === w && W[1] === h && me.dpr === dpr) return; W[0] = w; W[1] = h; me.dpr = dpr; R.setPixelRatio(dpr); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); seeds.uniforms.px.value = dust.uniforms.px.value = h * dpr / (2 * TAN); }
  me.draw = (dt) => { size(); st.t += dt; moment(dt); R.clear(); R.render(S, cam); };
  me.tick = (now) => {
    const raw = now - (me.last || now); if (low && raw < 30 && me.last) return; me.last = now; me.draw(min(.05, raw / 1000));
    // every second and a half: too slow, one step down (pixels, then grass); it never climbs back, so it never flickers
    if (raw > 0 && raw < 250 && st.t > 1.5) { sum += raw; if (++cnt >= 60) { const ms = sum / cnt; cnt = sum = 0; const lim = low ? 40 : 21; if (ms > lim && slow < 7) { slow++; if (dpr > .62) dpr = max(.62, dpr * .84); tg.instanceCount = max(2600, Math.round(tg.instanceCount * .8)); } } }
  };
  me.stats = () => ({ dpr, slow, tris: R.info.render.triangles, calls: R.info.render.calls, grass: tg.instanceCount, top });
  me.free3 = () => { clearTimeout(sayT); document.documentElement.classList.remove('ks-el'); for (const d of dead) d?.dispose?.(); sky.dispose(); R.dispose(); R.forceContextLoss(); };
  R.compile(S, cam);
}
