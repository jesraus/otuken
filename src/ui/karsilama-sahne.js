// Ötüken • daylight pursuit, based on the rider, banner and chained Tepegöz in otuken-animasyon.blend.
// Keep the camera with the horse. Ground, grass, balbals and camp pass in the opposite direction.
// The distant ridge is the vanishing point. Each moving depth band recycles beyond view or in haze.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { parse } from '../render/unit-models.js';
import { fetchAsset, assetUrls, cdnFailed } from '../cdn.js';
import { tr } from '../i18n.js';
import { FIGURES } from './karsilama-figur.js';

const DIR = 'ui/karsilama/', V3 = THREE.Vector3, { sin, cos, PI, min, max, abs, exp } = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const EYE = 2.43, FOV = 33, TAN = Math.tan(FOV * PI / 360), STRIDE = 1.08, SPEED = 4.65 / STRIDE;
const RZ = -13.2, GIANT_Z = -92, FOG = [.63, .74, .77];
const wrap = (x, length) => x - length * Math.floor(x / length);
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
  const [sky, runes, cloth, rider, giant, stone, camp] = await Promise.all([picture('gok.webp'), picture('runik.webp', false), picture('sancak.webp'), figure('suvari'), figure('dev'), figure('balbal'),
    new GLTFLoader().loadAsync(assetUrls('models/yapi/house.glb')[0]).catch(() => null)]);
  const R = new THREE.WebGLRenderer({ canvas: cv, antialias: !low, alpha: false, stencil: false, powerPreference: 'default' });
  R.toneMapping = THREE.NoToneMapping; R.setClearColor(new THREE.Color(...FOG)); R.autoClear = false;
  const S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, 1, .3, 400); S.fog = new THREE.FogExp2(new THREE.Color(...FOG), .0043);
  const U = { T: { value: 0 }, go: { value: 0 }, P: { value: new THREE.Vector4(0, 0, -9, 0) }, fog: { value: new THREE.Color(...FOG) }, rider: { value: new V3(0, 0, RZ) }, wind: { value: 1 } };
  const dead = [];   // what to let go of at the end
  const add = (geo, mat, parent = S) => { const m = new THREE.Mesh(geo, mat); parent.add(m); dead.push(geo, mat); return m; };

  // Daylight over the original mountain panorama. Keep the peaks below the cloud layer.
  const skyMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false,
    uniforms: { M: { value: sky }, T: U.T, V: { value: new THREE.Vector4() }, sun: { value: new THREE.Vector2(.413, .718) }, glow: { value: 0 }, A: { value: 2.33 } },
    vertexShader: 'uniform vec4 V; varying vec2 u; void main() { u = uv * V.xy + V.zw; gl_Position = vec4(position.xy * 2., 1., 1.); }',
    fragmentShader: `uniform sampler2D M; uniform float T, glow, A; uniform vec2 sun; varying vec2 u;
      void main() {
        vec2 q = u;
        float h = smoothstep(.45,.93,u.y);
        q.x += .012 * sin(.09*T + u.y*4.) * h;
        vec3 land = texture2D(M,q).rgb;
        // Sample the left bank of clouds above the old night horizon.
        float edge = smoothstep(.54,.61,q.x)*(1.-smoothstep(.67,.74,q.x))*smoothstep(.60,.65,q.y);
        vec3 cloud = mix(land,texture2D(M,q-vec2(.245,0.)).rgb,edge);
        vec3 air = mix(vec3(.82,.86,.815),vec3(.215,.49,.76),h);
        float wisp = smoothstep(.018,.17,cloud.r*.7+cloud.g*.3);
        air = mix(air,vec3(1.,.975,.91),wisp*.67);
        vec3 ridge = vec3(.14,.245,.30) + land * vec3(1.65,1.43,1.17);
        ridge = mix(ridge, vec3(.77,.82,.77), .24);
        vec3 c = mix(ridge,air,smoothstep(.45,.54,u.y));
        float d=length((u-sun)*vec2(A,1.));
        c += vec3(1.,.86,.58)*(.32+glow*.45)*exp(-8.*d);
        c = mix(c,vec3(1.,.99,.905),1.-smoothstep(.03,.033,d));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }` });
  const skyMesh = add(new THREE.PlaneGeometry(1, 1), skyMat); skyMesh.frustumCulled = false; skyMesh.renderOrder = -10;

  // Warm backlight, pale skylight and a soft frontal fill.
  const rim = new THREE.DirectionalLight(0xffe4b9, 3.45); rim.position.set(-7, 7, -6); S.add(rim);
  const key = new THREE.DirectionalLight(0xfff5e6, 1.68); key.position.set(5, 6, 9); S.add(key);
  S.add(new THREE.HemisphereLight(0xcfe6ff, 0xb3a783, 1.65));

  // ---------- the ground and the grass on it
  const gg = new THREE.PlaneGeometry(1, 1, 60, 70); { const p = gg.attributes.position; for (let i = 0; i < p.count; i++) { const v = .5 - p.getY(i), z = -1.2 - 150 * v ** 1.9, x = p.getX(i) * (26 + 2.4 * -z); p.setXYZ(i, x, land(x, z), z); } }
  const GROUND = `
    vec3 haze(vec3 c,float d,vec3 fog){return mix(c,fog,1.-exp(-d*d*.000059));}
    float trail(vec2 p){
      float track=p.x-.30*sin(p.y*.38)-.18*sin(p.y*.69);
      return 1.-smoothstep(.35,1.48,abs(track));
    }`;
  const groundMat = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: U, vertexShader: 'varying vec3 w; void main() { w = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 fog,rider; uniform float go; varying vec3 w; ${GROUND}
      float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      void main(){
        vec2 p=vec2(w.x+.87+.164*(w.z+13.2),w.z-go);
        float n=.47*noise(p*.44)+.26*noise(p*2.9)+.17*noise(p*12.)+.10*noise(p*42.);
        vec3 c=mix(vec3(.052,.095,.023),vec3(.47,.55,.205),n);
        float road=trail(p+vec2((n-.5)*1.4,0.))*(1.-smoothstep(23.,63.,-w.z));
        c=mix(c,vec3(.42,.305,.163)*(.48+1.03*n),road*.85);
        vec2 r=(w.xz-rider.xz-vec2(.32,.25))/vec2(.78,1.63);
        c*=1.-.63*exp(-dot(r,r));
        gl_FragColor=vec4(haze(c,-w.z,fog),1.);
        #include <colorspace_fragment>
      }` });
  add(gg, groundMat).frustumCulled = false;

  const N = low ? 4800 : 12200, BL = 6, SEG = 3, gp = [], gi = [];   // one tuft: BL bent blades; the attribute: x sideways, height 0..1, which blade, which edge
  for (let b = 0; b < BL; b++) { const o = gp.length / 4; for (let s = 0; s <= SEG; s++) { if (s === SEG) gp.push(0, 1, b, 0); else gp.push(-1, s / SEG, b, 0, 1, s / SEG, b, 1); }
    for (let s = 0; s < SEG - 1; s++) { const a = o + s * 2; gi.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } const a = o + (SEG - 1) * 2; gi.push(a, a + 1, a + 2); }
  const tg = new THREE.InstancedBufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(gp.flatMap((v, i) => i % 4 === 3 ? [] : [v]), 3)); tg.setIndex(gi);
  const ia = new Float32Array(N * 4), ib = new Float32Array(N * 3); let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i=0; i<N; i++) {
    // Three belts keep a constant world speed at the near edge and a dense foreground.
    const belt = rnd(), [start,span,width] = belt < .55 ? [3,17,26] : belt < .89 ? [16,22,54] : [33,41,92];
    ia.set([rnd(),rnd(),start,span],i*4); ib.set([rnd(),rnd(),width],i*3);
  }
  tg.setAttribute('A', new THREE.InstancedBufferAttribute(ia, 4)); tg.setAttribute('B', new THREE.InstancedBufferAttribute(ib, 3)); tg.instanceCount = N;
  const grassMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, vertexShader: `attribute vec4 A; attribute vec3 B; uniform float T, go, wind; uniform vec4 P; uniform vec3 rider; varying vec4 c; varying float d; ${GLSL_LAND}
      void main() {
        float local = fract(A.y - go / A.w) * A.w;
        d = A.z + local;
        float fade = smoothstep(0.,A.w*.13,local)*(1.-smoothstep(A.w*.82,A.w,local));
        float z = -d, x = (fract(A.x - .164*go/B.z) - .5)*B.z;
        float center = x+.87+.164*(z+13.2)-.30*sin((z-go)*.38)-.18*sin((z-go)*.69);
        float verge = smoothstep(.45,1.55,abs(center));
        float b = position.z, r1 = fract(B.x * 7.3 + b * .37), r2 = fract(B.y * 5.1 + b * .61);
        float gust = sin(T * .9 - x * .55 + z * .35 + sin(x * .21) * 2.) * .5 + .5, far = pow(d / 11., .62);
        float h = mix(.10,.39,r1) * far * fade * mix(.05,1.,verge); float dry = step(.93, B.x) * step(b, 1.5); h *= 1. + dry * .7;
        float k = position.y, a = r2 * 6.283, w = mix(.011, .019, r1) * far * (1. - .15 * k) * (1. - dry * .45); vec2 root = vec2(x, z) + vec2(cos(a), sin(a)) * .13 * far * r1;
        vec2 lean = vec2(cos(a), sin(a)) * .16 + vec2(-.34 * gust * wind - .10 * sin(T * 2.3 + a * 3. + x), .04);
        vec2 q = root - P.xz; float e = exp(-dot(q, q) / (.55 * far)) * P.w; lean += normalize(q + 1e-4) * e * 1.15; h *= 1. - .35 * e;
        vec2 rr = (root - rider.xz) / vec2(.7, 1.6); float under = exp(-dot(rr, rr)); h *= 1. - .45 * under;
        vec3 p = vec3(root.x, land(x, z), root.y); p.xz += lean * h * k * k; p.y += h * k * (1. - .28 * k * dot(lean, lean) * 1.6); p.x += position.x * w * (1. - k);
        float tip=k*k;
        vec3 base=mix(vec3(.047,.098,.025),vec3(.154,.21,.065),B.y);
        vec3 top=mix(vec3(.25,.39,.085),vec3(.63,.59,.19),B.x);
        top=mix(top,vec3(.9,.69,.32),dry);
        c.rgb=mix(base,top,tip)+vec3(.13,.115,.05)*gust*tip;
        c.rgb*=1.-.5*under; c.a=1.; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform vec3 fog; varying vec4 c; varying float d; ${GROUND}
      void main(){gl_FragColor=vec4(haze(c.rgb,d,fog),1.);
        #include <colorspace_fragment>
      }` });
  const grass = add(tg, grassMat); grass.frustumCulled = false;

  // ---------- the giant
  const lit = (f, o = {}) => { const m = new THREE.MeshStandardMaterial({ map: f.map, normalMap: f.nor, roughness: .82, metalness: 0, ...o }); dead.push(m, f.map, f.nor, f.parts.body.geo); return m; };
  const gm = lit(giant), G = rig(giant, gm), gRoot = new THREE.Group(); gRoot.add(G.mesh); S.add(gRoot);
  const eyeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.25, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })(); dead.push(eyeTex);
  const glow = (color, op, parent) => { const m = new THREE.SpriteMaterial({ map: eyeTex, color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), s = new THREE.Sprite(m); dead.push(m); parent.add(s); return s; };
  const EYEP = me.cfg.eye, eye = glow(0xff8a2a, .9, G.b.head), core = glow(0xffe2a0, 1, G.b.head); for (const s of [eye, core]) s.position.set(EYEP[0], EYEP[1], EYEP[2]).sub(me.cfg.headAt);

  // ---------- the rider and his banner
  const rm = lit(rider, { roughness: .72 }), H = rig(rider, rm), rRoot = new THREE.Group(), RS = me.cfg.riderScale; rRoot.add(H.mesh); H.mesh.scale.setScalar(RS); rRoot.rotation.y = PI - .163; S.add(rRoot);
  const fg = new THREE.PlaneGeometry(1, 1, 26, 12); fg.translate(.5, 0, 0);
  const flagMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, uniforms: { M: { value: cloth }, T: U.T, wind: U.wind, up: { value: 0 } }, vertexShader: `uniform float T, wind; varying vec2 u; varying float sh; varying float dd;
      vec3 bend(vec2 q) { float s = q.x, a = .11 * pow(s, .75), t = T * 5.2 * mix(.9, 1.25, wind - .5); float w = sin(s * 7.5 - t + q.y * 1.1) + .45 * sin(s * 13. - t * 1.7 + q.y * 2.3); return vec3(s * (1. - .05 * a), q.y - .13 * s * s + .03 * sin(t * .5 - s * 4.) * s, a * w); }
      void main() { u = uv; vec2 q = vec2(position.x, position.y); vec3 p = bend(q), px = bend(q + vec2(.03, 0.)) - p, py = bend(q + vec2(0., .03)) - p; vec3 n = normalize(cross(px * vec3(1., .66, 1.), py * vec3(1., .66, 1.))); vec3 N = normalize(normalMatrix * n); sh = abs(N.z) * .55 + .45 * clamp(N.x * -.6 + N.y * .5 + .5, 0., 1.);
        vec4 m = modelViewMatrix * vec4(p, 1.); dd = -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform sampler2D M; uniform float up; varying vec2 u; varying float sh, dd; void main() { vec4 c = texture2D(M, u); if (c.a < .5) discard; vec3 k = c.rgb * (.65 + .68 * sh * sh) * vec3(.93, .99, 1.1) * (1. + up * .7); gl_FragColor = vec4(k, 1.);
      #include <colorspace_fragment>
    }` }); dead.push(cloth);
  const F = me.cfg.flag, flag = add(fg, flagMat, H.b[F.bone]); flag.position.set(...F.at).sub(me.cfg.boneAt[F.bone]); flag.scale.set(F.w * 1.22, F.h * 1.22, F.w); flag.rotation.set(F.tilt || 0, PI - .53, 0); flag.frustumCulled = false;   // A crosswind carries the free edge to the rider’s right.

  // ---------- the balbals: one stone, each with its own carved word
  const BN = 6, GAP = 10.5, B = [];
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
  // Soft contact under the stones and tents without another shadow render pass.
  const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-PI/2),
    new THREE.MeshBasicMaterial({map:eyeTex,color:0x272514,transparent:true,opacity:.64,depthWrite:false}),BN+6);
  const shadow = new THREE.Object3D();
  const darken = (index, obj, radius) => {
    const {x,z}=obj.position;
    shadow.position.set(x+radius*.09,land(x,z)+.031,z+radius*.09);
    shadow.rotation.x = -Math.atan((land(x,z+.4)-land(x,z-.4))/.8);
    shadow.scale.set(radius,1,radius*.91); shadow.updateMatrix(); shade.setMatrixAt(index,shadow.matrix);
  };
  shade.frustumCulled=false;S.add(shade);dead.push(shade,shade.geometry,shade.material,H.mesh.skeleton,G.mesh.skeleton);

  // ---------- the camp far off: felt tents with a lit door, smoke above them
  // Reuse the game's felt yurts. A missing optional house must not stop the ride.
  const tents = [], houses = [1,2].map(i => camp?.scene.getObjectByName('ev4_'+i)).filter(Boolean);
  camp?.scene.traverse(o => { if(o.isMesh) dead.push(o.geometry, o.material, o.material.map); });
  const smokeMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { T: U.T }, vertexShader: 'uniform float T; varying vec2 u; void main() { u = uv; vec3 p = position; float k = uv.y; p.x = p.x * (.25 + k * 1.3) + k * k * .9 + .18 * sin(k * 7. - T * .8) * k; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }', fragmentShader: 'uniform float T; varying vec2 u; void main() { float k = u.y, w = 1. - abs(u.x - .5) * 2.; float a = w * w * smoothstep(0., .08, k) * pow(1. - k, 1.4) * (.7 + .3 * sin(k * 19. - T * 1.6 + u.x * 4.)); gl_FragColor = vec4(.62, .72, .84, a * .34); }' });
  const smokeGeo = new THREE.PlaneGeometry(1, 1, 1, 14).translate(0, .5, 0); dead.push(smokeMat, smokeGeo);
  if (houses.length) for (const s of [2.45,2.8,2.1,2.6,2.65,2.4]) {
    const g=new THREE.Group(), t=houses[tents.length % houses.length].clone();
    t.scale.setScalar(t.name === 'ev4_1' ? .59 : .53);
    const sm=new THREE.Mesh(smokeGeo,smokeMat);
    sm.scale.set(1.2,3.2,1); sm.position.y=1.25;
    g.add(t,sm);
    const w=glow(0xffad55,.08,g); w.position.set(0,.31,1.05); w.scale.setScalar(1.6);
    S.add(g); tents.push({g,w,sm,s,boost:0});
  }
  shade.count=BN+tents.length;

  // ---------- mist between the rows, seeds in the air, dust under the hoofs, birds
  const mistMat = (a, v) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { T: U.T, C: { value: new THREE.Color(.87, .90, .87) }, a: { value: a }, v: { value: v } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float T, a, v; uniform vec3 C; varying vec2 u; float h(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
      void main() { vec2 q = vec2(u.x * 9. + T * v, u.y * 2.6); float m = .55 * n(q) + .3 * n(q * 2.1 + 3.) + .15 * n(q * 4.3 + 9.); gl_FragColor = vec4(C, a * smoothstep(.30, .85, m) * smoothstep(0., .35, u.y) * (1.-smoothstep(.4,1.,u.y))); }` });
  for (const [z, w, h, a, v, y] of [[-30, 60, 3.2, .30, .035, -1.0], [-46, 90, 5, .42, .022, -.3], [-74, 130, 7, .5, .014, 2.2]]) { const m = add(new THREE.PlaneGeometry(w, h), mistMat(a, v)); m.position.set(0, y + h * .35, z); m.renderOrder = 3; }
  const pts = (n, vs, uni, fsCol) => { const g = new THREE.BufferGeometry(), s = new Float32Array(n * 3).map(rnd); g.setAttribute('position', new THREE.BufferAttribute(s, 3)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { T: U.T, go: U.go, px: { value: 1 }, rider: U.rider, ...uni }, vertexShader: `uniform float T, go, px; uniform vec3 rider; varying float a; ${vs}`, fragmentShader: `varying float a; void main() { float k = (1.-smoothstep(.0,.5,length(gl_PointCoord-.5))); gl_FragColor = vec4(${fsCol}, k * a); }` }); const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 4; S.add(o); dead.push(g, m); return m; };
  const seeds = pts(low ? 24 : 68, 'void main() { vec3 s = position; float z = -3. - mod(29.*s.z-go,29.); vec3 p = vec3((fract(s.x - (go * .164 + T * .35) / 34.) - .5) * 34., .2 + 3.6 * fract(s.y + T * .02) + .25 * sin(T * .7 + s.x * 40.), z); a = .36 * smoothstep(3.,7.,-z) * (1.-smoothstep(23.,32.,-z)) * (.5 + .5 * sin(T * (1. + s.y) + s.x * 60.)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_PointSize = px * .035 / gl_Position.w; }', {}, 'vec3(1., .93, .72)');
  const dust = pts(low ? 26 : 60, 'void main() { vec3 s = position; float t = fract(s.x + T / (1.1 + s.y)); vec3 p = rider + vec3((s.y-.5)*(.48+t)-.56*t, .04+t*(.40+.3*s.y), .45+.6*s.z+t*2.5); a = .23 * smoothstep(0., .1, t) * (1. - t) * (1. - t); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_PointSize = px * (.35 + 1.1 * t) / gl_Position.w; }', {}, 'vec3(.85, .76, .60)');
  const birds = (() => { const n = 9, g = new THREE.BufferGeometry(), p = [], k = []; for (let i = 0; i < n; i++) { const a = rnd(), b = rnd(), c = rnd(); for (const v of [[0, 0, .25], [-1, 1, 0], [0, 0, -.25], [0, 0, -.25], [1, 1, 0], [0, 0, .25]]) { p.push(...v); k.push(a, b, c); } } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('K', new THREE.Float32BufferAttribute(k, 3));
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { T: U.T, t0: { value: -99 }, at: { value: new V3() } }, vertexShader: 'attribute vec3 K; uniform float T, t0; uniform vec3 at; void main() { float t = T - t0 - K.x * .5; vec3 p = position; p.y *= .55 * sin(T * (9. + 4. * K.y) + K.z * 9.); p *= .8; vec3 c = at + vec3((K.x - .5) * 14., (K.z - .5) * 4., (K.y - .5) * 8.) + vec3((-3. - 6. * K.y) * t, t * (2.6 + 1.6 * K.z), 3. * t); gl_Position = t < 0. || t > 9. ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(p.zyx + c, 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(.05, .08, .12, 1.); }' });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; S.add(o); dead.push(g, m); return m; })();

  // ---------- the player's hand
  const st = me.st = { roar: -99, dash: -99, howl: -99, shake: 0, hover: '', px: 0, py: 0, travel: 0, gait: 0, t: 0, wind: 1, eyeX: 0, eyeY: 0 };
  let birdTimer;
  const sound = (n, v) => { try { me.ui?.app?.audio?.play(n, v); } catch { /* no sound is fine */ } };
  const say = document.createElement('div'); say.className = 'ks-soz'; me.el.append(say); let sayT = 0;
  const tell = (head, txt) => { say.textContent = ''; const b = document.createElement('b'); b.textContent = head; say.append(b, txt ? ' ' + txt : ''); say.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => say.classList.remove('on'), 3800); };
  const v = new V3(), W = [1, 1], spot = (p, r) => { v.copy(p).project(cam); return [(v.x + 1) / 2 * W[0], (1 - v.y) / 2 * W[1], r * W[1] / (2 * TAN * max(1, cam.position.z - p.z))]; };
  const tmp = new V3();
  function hit(x, y) {   // what is under the pointer, the nearest first
    const on = (p, r, sx = 1, sy = 1) => { const [a, b, q] = spot(p, r); return ((x - a) / (q * sx)) ** 2 + ((y - b) / (q * sy)) ** 2 < 1; };
    if (on(tmp.set(rRoot.position.x, rRoot.position.y + 1.45, rRoot.position.z), 1.55, .49, 1.08) || on(tmp.copy(rRoot.position).add(Q.set(1.03,2.72,.14)),.69,1,.55)) return 'rider';
    for (const b of B) if (b.o.visible && on(tmp.set(b.o.position.x, b.o.position.y + 1.15, b.o.position.z), 1.2, .55, 1)) return 'stone' + b.i;
    if (on(tmp.copy(gRoot.position).setY(gRoot.position.y + me.gH * .45), me.gH * .5, 1.0, 1)) return 'giant';
    for (const t of tents) if (t.g.visible && on(tmp.copy(t.g.position).setY(t.g.position.y + t.s * .6), t.s * 1.2)) return 'tent';
    const [mx, my, mr] = me.sun || [0, 0, 0]; return Math.hypot(x - mx, y - my) < mr ? 'sun' : y < my + mr * 5 && y < W[1] * .5 ? 'sky' : '';
  }
  me.hit = hit;
  me.act = (x, y) => {
    const h = hit(x, y); if (!h) return '';
    if (h === 'giant' && st.t - st.roar > 3.4) { st.roar = st.t; sound('tepegozRoar'); birds.uniforms.t0.value = st.t + .3; tell(tr('Tepegöz')); birdTimer = setTimeout(() => sound('birds'), 700); }
    if (h === 'rider' && st.t - st.dash > 3) { st.dash = st.t; sound('spear'); tell(tr('Göktürk atlısı'), tr('Sancağında Kayı boyunun damgası var.')); }
    if (h.startsWith('stone')) { const b = B[+h.slice(5)], w = WORDS[b.word]; b.hold = 4; tell(w[0], tr(w[1])); sound('spark'); }
    if (h === 'tent') { for (const t of tents) t.boost = 1; }
    if (h === 'sun' && st.t - st.howl > 4) { st.howl = st.t; sound('wolfHowl'); }
    if (h === 'sky' && st.t-birds.uniforms.t0.value>5) { birds.uniforms.t0.value=st.t; sound('birds'); }
    return h;
  };

  // ---------- one moment of the scene
  const Q = new V3(), pose = (b, x = 0, y = 0, z = 0) => b && b.rotation.set(x, y, z), rest = (b, y = 0, z = 0) => b && b.position.copy(b.userData.p).add(Q.set(0, y, z));
  function moment(dt) {
    const T = st.t, asp = W[0] / W[1], wide = ss(1.15, 1.6, asp), dash = ss(0, .5, T - st.dash) * ss(3.4, 2.2, T - st.dash), roar = T - st.roar, pull = roar < 3.2 ? ss(0, .28, roar) * ss(3.2, 1.6, roar) : 0;
    const calm = max(0, sin(T * .47)) ** 24 * .55, tug = max(pull, calm);   // now and then he tries his chains by himself
    st.travel += dt * SPEED * (1 + .55 * dash); st.gait += dt / STRIDE * (1 + .55 * dash); st.wind += (1 + .5 * dash + .5 * pull - st.wind) * min(1, dt * 2);
    U.T.value = T; U.go.value = st.travel; U.wind.value = st.wind;
    st.px += (me.tx - st.px) * min(1, dt * 2.2); st.py += (me.ty - st.py) * min(1, dt * 2.2);
    // The camera floats just behind the saddle. The rider and giant stay clear of the left menu.
    st.shake = max(0, st.shake + (pull*.8-st.shake)*min(1,dt*6));
    const q=st.shake*.027, lift=.12*(1-ss(0,3.5,T));
    cam.position.set(st.px*.49+.13*sin(T*.37)+q*sin(T*47),EYE-st.py*.16+.024*sin(T*.63)+lift+q*sin(T*53+1),.08*sin(T*.43));
    cam.rotation.set(.036-st.py*.009, -st.px*.036, q*.10*sin(T*41),'YXZ'); cam.updateMatrixWorld();
    const A=sky.image.width/sky.image.height, sy=min(.89,.99*A/asp), sx=asp/A*sy;
    const V=skyMat.uniforms.V.value;
    V.set(sx,sy,clamp(.413-.41*sx+.012*st.px,0,1-sx),clamp(.38-sy*.44,0,1-sy));
    skyMat.uniforms.A.value=A;
    me.sun=[(.413-V.z)/sx*W[0],(1-(.718-V.w)/sy)*W[1],.052/sy*W[1]];
    skyMat.uniforms.glow.value=ss(0,.4,T-st.howl)*ss(3.6,1,T-st.howl)+(st.hover === 'sun' ? .15 : 0);

    // the giant: heavy breath, his head turns to the pointer; when he pulls, the chains and the pillars shake
    const gx = min(19, mix(asp <= 1 ? .045 : .21,.24,wide) * -GIANT_Z * TAN * asp), gh = me.gH = min(me.cfg.giantH, 23.1, 26*asp, asp > 1 ? 14*asp : 23.1); gRoot.position.set(gx, land(gx, GIANT_Z) - 1.1, GIANT_Z); gRoot.scale.setScalar(gh / 2); gRoot.rotation.y = me.cfg.giantTurn;
    { const [ex, ey] = spot(tmp.copy(gRoot.position).setY(gRoot.position.y + gh * .7), 1), lx = clamp((me.mx - ex) / W[0] * 1.6, -1, 1), ly = clamp((me.my - ey) / W[1] * 1.6, -1, 1); st.eyeX += (lx - st.eyeX) * min(1, dt * 1.6); st.eyeY += (ly - st.eyeY) * min(1, dt * 1.6); }
    me.cfg.giant(G.b, { T, br: .5 - .5 * cos(T * 1.35), tug, pull, x: st.eyeX, y: st.eyeY, pose, rest });
    const fl = .82 + .12 * sin(T * 2.1) + .06 * sin(T * 7.3), hot = 1 + pull * 1.1 + (st.hover === 'giant' ? .35 : 0); eye.scale.setScalar(.34 * fl * hot); core.scale.setScalar(.11 * hot); eye.material.opacity = min(1, .8 * fl * hot);

    // the rider: the leap, the legs, the rein hand, the lance
    const rx = -.87 + .13 * sin(T * .61) + dash * .23, p = st.gait * 2 * PI; rRoot.position.set(rx, land(rx, RZ) + me.cfg.riderY + me.cfg.lift(p), RZ-dash*1.12); U.rider.value.copy(rRoot.position).setY(land(rx, RZ));
    me.cfg.rider(H.b, { T, p, dash, pose, rest }); flagMat.uniforms.up.value = dash * .5 + (st.hover === 'rider' ? .25 : 0);

    // the balbals pass; a word lights up when the rider comes by, or under the pointer
    const span = BN*GAP;
    for (const b of B) {
      const d = .5+wrap(b.x0+13.5-st.travel,span), z=-d;
      if (d>(b.lastD??d)+5) { setWord(b,(b.word+BN)%WORDS.length); b.hold=0; }
      b.lastD=d;
      const x=3.28+.164*(d+RZ)+.33*sin(2.1*b.i);
      const s=me.cfg.stoneS*(.91+.1*sin(7*b.i))*ss(.5,1.15,d)*ss(63.5,50,d);
      b.o.visible=s>.01; b.o.position.set(x,land(x,z)-.1,z); b.o.scale.setScalar(s);
      b.o.rotation.set(-.03+.025*(b.i%3),-.43+.12*cos(b.i*2),.022*sin(3*b.i));
      darken(b.i,b.o,s*2.85);
      b.hold=max(0,b.hold-dt);
      const want=max(b.hold>0?1.5:0,st.hover==='stone'+b.i?1:0,.88*exp(-(((z-RZ)/2.5)**2)));
      b.lit+=(want-b.lit)*min(1,dt*3); b.un.glow.value=b.lit*(1+.12*sin(T*3+b.i));
      b.halo.position.set(x-.22,b.o.position.y+s*me.cfg.carve.mid,z+.5);
      b.halo.scale.setScalar(2.1*s); b.halo.material.opacity=.18*b.lit;
    }
    tents.forEach((t,i)=>{
      const d=1+wrap(22+i*11-st.travel,69), z=-d;
      const x=.164*(d+RZ)+[-6,-13,-8.2,11,-17,15][i];
      const scale=t.s*ss(70,53,d);
      t.g.visible=scale>.01; t.g.scale.setScalar(scale);
      t.g.position.set(x,land(x,z)-.065,z);
      t.g.rotation.x=-Math.atan((land(x,z+.4)-land(x,z-.4))/.8); t.g.rotation.y=x<0?.59:-.68;
      t.boost=max(0,t.boost-dt*.4); t.sm.rotation.y=-t.g.rotation.y;
      t.w.material.opacity=.06+t.boost*.64; t.w.scale.setScalar(2.1+t.boost*1.5);
      darken(BN+i,t.g,scale*3.6);
    });
    shade.instanceMatrix.needsUpdate=true;
    birds.uniforms.at.value.set(gx - gh * .3, land(gx, GIANT_Z) + gh * .25, GIANT_Z + 14);
    // the grass gives way under the pointer
    { tmp.set(me.mx / W[0] * 2 - 1, 1 - me.my / W[1] * 2, .5).unproject(cam).sub(cam.position); const k = tmp.y < -.01 ? -cam.position.y / tmp.y : 0, z = tmp.z * k, on = k && -z < 40 && me.inside ? 1 : 0, P = U.P.value; P.w += (on - P.w) * min(1, dt * 5); if (on) { const m = min(1, dt * 9); P.x += (tmp.x * k + cam.position.x - P.x) * m; P.z += (z - P.z) * m; } }
    if (T - (st.look || 0) > .12) { st.look = T; const h = me.inside && me.free ? hit(me.mx, me.my) : ''; if (h !== st.hover) { st.hover = h; document.documentElement.classList.toggle('ks-el', !!h && h !== 'sky'); } }
  }

  // ---------- its size, its quality
  let dpr = low ? .85 : min(devicePixelRatio || 1, 1.35), slow = 0, cnt = 0, sum = 0; const top = dpr;
  function size() { const w = innerWidth, h = innerHeight; if (W[0] === w && W[1] === h && me.dpr === dpr) return; W[0] = w; W[1] = h; me.dpr = dpr; R.setPixelRatio(dpr); R.setSize(w, h, false); cam.aspect = w / h;
    if (w <= h) cam.setViewOffset(w, h, -.15*w, 0, w, h);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix(); seeds.uniforms.px.value = dust.uniforms.px.value = h * dpr / (2 * TAN); }
  me.draw = (dt) => { size(); st.t += dt; moment(dt); R.clear(); R.render(S, cam); if (failed) throw new Error("welcome shader link failed"); };
  me.tick = (now) => {
    const raw = now - (me.last || now); if (low && raw < 30 && me.last) return; me.last = now; me.draw(min(.075, raw / 1000));
    // every second and a half: too slow, one step down (pixels, then grass); it never climbs back, so it never flickers
    if (raw > 0 && raw < 250 && st.t > 1.5) { sum += raw; if (++cnt >= 60) { const ms = sum / cnt; cnt = sum = 0; const lim = low ? 40 : 21; if (ms > lim && slow < 7) { slow++; if (dpr > .62) dpr = max(.62, dpr * .84); tg.instanceCount = max(2600, Math.round(tg.instanceCount * .8)); } } }
  };
  me.stats = () => ({ dpr, slow, tris: R.info.render.triangles, calls: R.info.render.calls, grass: tg.instanceCount, top });
  me.free3 = () => { me.free3 = null; clearTimeout(birdTimer); clearTimeout(sayT); document.documentElement.classList.remove('ks-el'); for (const d of new Set(dead)) d?.dispose?.(); sky.dispose(); R.dispose(); R.forceContextLoss(); };
  // Three reports shader link errors via this callback. Fall back to the still instead of a partial scene.
  let failed = false;
  R.debug.onShaderError = () => { failed = true; };
  R.compile(S, cam);
}
