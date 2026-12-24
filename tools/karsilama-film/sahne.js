// Ötüken • daylight pursuit, based on the rider, banner and chained Tepegöz in otuken-animasyon.blend.
// Keep the camera with the horse. Ground, grass, balbals and camp pass in the opposite direction.
// The distant ridge is the vanishing point. Each moving depth band recycles beyond view or in haze.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { parse } from '../../src/render/unit-models.js';
import { fetchAsset, assetUrls, cdnFailed } from '../../src/cdn.js';
import { kumas } from './kumas.js';
import { FIGURES } from './figur.js';
import { birches, tent } from './esya.js';
import { rider, PER_ROUND } from './atli.js';

const DIR = '../tools/karsilama-film/model/', V3 = THREE.Vector3, { sin, cos, PI, min, max, abs, exp } = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const EYE = 2.06, FOV = 33, TAN = Math.tan(FOV * PI / 360), STRIDE = 1.08, SPEED = 4.6 / STRIDE;
const RZ = -6.9, GIANT_Z = -92, FOG = [.205, .232, .240], SUN = [.4074, .626], HOR = .175;   // the sun and the skyline in gok.webp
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
  me.cfg = FIGURES; const { cv } = me, low = false, X = me.film?.dense || 1;
  const [sky, blades, runes, cloth, clothN, horse, man, giant, stone, camp] = await Promise.all([picture('gok.webp'), picture('cimen.webp', false), picture('runik.webp', false), picture('sancak.webp'), picture('sancak-n.webp', false), figure('at'), figure('adam'), figure('dev'), figure('balbal'),
    new GLTFLoader().loadAsync(assetUrls('models/yapi/house.glb')[0]).catch(() => null)]);
  const R = new THREE.WebGLRenderer({ canvas: cv, antialias: !low, alpha: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  R.toneMapping = THREE.NoToneMapping; R.setClearColor(new THREE.Color(...FOG)); R.autoClear = false; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  const S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, 1, .3, 400); S.fog = new THREE.FogExp2(new THREE.Color(...FOG), .0043);
  const U = { T: { value: 0 }, go: { value: 0 }, P: { value: new THREE.Vector4(0, 0, -9, 0) }, fog: { value: new THREE.Color(...FOG) }, zap: { value: 0 }, rider: { value: new V3(0, 0, RZ) }, wind: { value: 1 }, ST: { value: Array.from({ length: 9 }, () => new V3(0, 99, 1)) } };   // ST: the stones, x z size
  const dead = [];   // what to let go of at the end
  const add = (geo, mat, parent = S) => { const m = new THREE.Mesh(geo, mat); parent.add(m); dead.push(geo, mat); return m; };

  // Late light under a breaking storm (owner 2026-12-24: "hava hafif daha karanlık ... ultra realist"): a painted panorama whose
  // clouds drift and boil a little, with the sun's gap breathing in it.
  const skyMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false,
    uniforms: { M: { value: sky }, T: U.T, V: { value: new THREE.Vector4() }, sun: { value: new THREE.Vector2(...SUN) }, A: { value: 2.33 }, zap: U.zap },
    vertexShader: 'uniform vec4 V; varying vec2 u; void main() { u = uv * V.xy + V.zw; gl_Position = vec4(position.xy * 2., 1., 1.); }',
    fragmentShader: `uniform sampler2D M; uniform float T, A, zap; uniform vec2 sun; varying vec2 u;
      void main() {
        float h = smoothstep(.30, .55, u.y);
        vec2 q = u + h * vec2(.0045 * sin(.11 * T + u.y * 9.) + .003 * sin(.23 * T + u.x * 23. + u.y * 17.), .0035 * sin(.17 * T + u.x * 14.));
        q.y += .20 * max(0., q.y - .36);   // (the clouds lie flatter: the sun stands lower and whole on the screen)
        vec3 c = texture2D(M, clamp(q, .002, .998)).rgb;
        vec2 s = (u - sun) * vec2(A, 1.); float d = length(s), a = atan(s.x, -s.y);
        // one light only: the painted sun; the beams start from it. The second bright gap under it is closed with cloud (owner: "iki tane ay var").
        vec2 g2 = (u - vec2(.4025, .589)) * vec2(A, 1.) / vec2(.050, .021), g3 = (u - vec2(.3850, .652)) * vec2(A, 1.) / vec2(.030, .016);
        float shut = max(exp(-dot(g2, g2)), exp(-dot(g3, g3)) * .9); c = mix(c, c * vec3(.52, .46, .41), shut * smoothstep(.45, .95, dot(c, vec3(.33))));
        float b1 = .5 + .5 * sin(a * 11. + T * .10), b2 = .5 + .5 * sin(a * 23. - T * .07 + 1.7), b3 = .5 + .5 * sin(a * 5. + T * .05 + .6);
        float rays = smoothstep(.25, .95, b1 * .55 + b2 * .25 + b3 * .30) * smoothstep(1.35, .35, abs(a)) * smoothstep(.02, .10, d);
        c = c * .90 + vec3(1., .78, .46) * (.11 + .02 * sin(T * .31)) * exp(-6. * d) + vec3(1., .90, .70) * .50 * exp(-30. * d) + vec3(1., .86, .62) * rays * .17 * exp(-3.1 * d);
        { vec2 z = (u - vec2(.78, .42)) * vec2(A, 1.); c += zap * vec3(.62, .74, 1.) * (.10 + .9 * exp(-dot(z, z) * 9.)) * (.35 + 1.3 * dot(c, vec3(.33))); }   // far lightning inside the rain cloud
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }` });
  const skyMesh = add(new THREE.PlaneGeometry(1, 1), skyMat); skyMesh.frustumCulled = false; skyMesh.renderOrder = -10;

  // The low sun behind the clouds: a warm rim from ahead, cool light from the whole sky, a little of it from behind us.
  const rim = new THREE.DirectionalLight(0xffd6a0, 2.7); rim.position.set(-60, 90, -120); rim.target.position.set(4, 4, -46); S.add(rim, rim.target); rim.castShadow = true; { const c = rim.shadow.camera; c.left = -62; c.right = 62; c.top = 62; c.bottom = -62; c.near = 1; c.far = 330; rim.shadow.mapSize.set(8192, 8192); rim.shadow.bias = -.0006; rim.shadow.normalBias = .05; }
  const near = new THREE.DirectionalLight(0xffd6a0, 0);
  const key = new THREE.DirectionalLight(0xdfe9f2, .92); key.position.set(5, 7, 9); S.add(key);
  S.add(new THREE.HemisphereLight(0xb4c8da, 0x6f6a48, 1.12));

  // ---------- the ground and the grass on it
  const gg = new THREE.PlaneGeometry(1, 1, 60, 70); { const p = gg.attributes.position; for (let i = 0; i < p.count; i++) { const v = .5 - p.getY(i), z = -1.2 - 150 * v ** 1.9, x = p.getX(i) * (26 + 2.4 * -z); p.setXYZ(i, x, land(x, z), z); } }
  // The wind: long crests that roll over the plain, the same in the blades, in the far meadow and in the light on both.
  const WIND = `
    float wh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float wn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(wh(i),wh(i+vec2(1,0)),f.x),mix(wh(i+vec2(0,1)),wh(i+1.),f.x),f.y);}
    float gust(vec2 w,float t){
      vec2 q=w+vec2(5.6,-1.5)*t;                                   // they come from the right and run to the left
      float bow=wn(q*vec2(.05,.11)+7.)*5.;
      float crest=pow(.5+.5*sin(q.x*.62+q.y*.17+bow),2.6);          // steep front, long back
      return clamp(crest*(.42+.95*wn(q*vec2(.11,.16)))+.22*wn(q*.9),0.,1.);
    }`;
  const GROUND = `
    vec3 haze(vec3 c,float d,vec3 fog){return mix(c,fog,1.-exp(-d*d*.00007-d*.0016));}
    float trail(vec2 p){
      float track=p.x-.30*sin(p.y*.38)-.18*sin(p.y*.69);
      return 1.-smoothstep(.35,1.48,abs(track));
    }`;
  const groundMat = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: U, vertexShader: 'varying vec3 w; void main() { w = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 fog,rider; uniform float go,T,wind; varying vec3 w; ${GROUND} ${WIND}
      float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      void main(){
        vec2 p=vec2(w.x+.87+.164*(w.z+13.2),w.z-go);
        float big=noise(p*.17), n=.40*noise(p*.44)+.24*noise(p*2.9)+.20*noise(p*vec2(15.,5.))+.16*noise(p*vec2(52.,17.));
        // soil under the grass, moss green to straw in wide patches, fine stalks close by
        vec3 c=mix(vec3(.020,.028,.010),mix(vec3(.125,.150,.050),vec3(.225,.200,.090),smoothstep(.35,.75,big)),n);
        float road=trail(p+vec2((n-.5)*1.4,0.))*(1.-smoothstep(23.,63.,-w.z));
        float g=gust(vec2(w.x+.164*w.z,w.z-go),T)*wind; c=mix(c,c*1.18+vec3(.040,.042,.018),g*.7*smoothstep(5.,24.,-w.z)*(1.-road)); c*=1.-.18*(1.-g)*smoothstep(10.,30.,-w.z)*(1.-road);
        float peb=noise(p*vec2(31.,27.)), rut=.5+.5*sin((p.x-.30*sin(p.y*.38)-.18*sin(p.y*.69))*9.);
        vec3 soil=vec3(.150,.104,.058)*(.40+1.05*n)*(.86+.22*rut); soil*=.82+.42*smoothstep(.62,.9,peb);
        c=mix(c,soil,road*.9);
        // cloud shadows pass over the plain
        c*=.45+.60*smoothstep(.34,.66,wn(vec2(w.x*.050-T*.05,(w.z-go)*.040)));
        vec2 r=(w.xz-rider.xz-vec2(.32,.25))/vec2(.78,1.63);
        c*=1.-.66*exp(-dot(r,r));
        gl_FragColor=vec4(haze(c,-w.z,fog),1.);
        #include <colorspace_fragment>
      }` });
  add(gg, groundMat).frustumCulled = false;

  // ---------- the grass: clumps of fine drawn blades (cimen.webp) make the meadow, single bent blades stand out of it near us
  const place = (n, seed, belts) => { const a = new Float32Array(n * 4), b = new Float32Array(n * 3); for (let i = 0; i < n; i++) { let q = rnd(), k = 0; while (k < belts.length - 1 && q > belts[k][0]) k++; const [, start, span, width] = belts[k]; a.set([rnd(), rnd(), start, span], i * 4); b.set([rnd(), rnd(), width], i * 3); } return [new THREE.InstancedBufferAttribute(a, 4), new THREE.InstancedBufferAttribute(b, 3)]; };
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const TURF = `attribute vec4 A; attribute vec3 B; uniform float T, go, wind; uniform vec4 P; uniform vec3 rider, ST[9]; varying vec4 c; varying float d; varying vec3 u; ${GLSL_LAND} ${WIND}
      float fade, verge, gst, big; vec2 root;
      void stand() {   // where this tuft is now; the belts keep one speed over the ground
        float local = fract(A.y - go / A.w) * A.w; d = A.z + local;
        fade = smoothstep(0., A.w * .10, local) * (1. - smoothstep(A.w * .82, A.w, local));
        float z = -d, x = (fract(A.x - .164 * go / B.z) - .5) * B.z, center = x + .87 + .164 * (z + 13.2) - .30 * sin((z - go) * .38) - .18 * sin((z - go) * .69);
        verge = smoothstep(.55, 1.75, abs(center)); root = vec2(x, z); vec2 w = vec2(x + .87 + .164 * (z + 13.2), z - go); big = wn(w * .17); gst = gust(vec2(x + .164 * z, z - go), T) * wind;
      }
      float stone() { float k = 1.; for (int i = 0; i < 9; i++) { vec2 q = (root - ST[i].xy - vec2(0., ST[i].z * .55)) / (ST[i].z * vec2(.80, 1.25)); k = min(k, 1. - .90 * exp(-dot(q, q) * dot(q, q))); } return k; }   // trodden short before a stone, so its word can be read
      vec3 tone(float dry) { vec3 a = mix(vec3(.100, .150, .036), vec3(.170, .190, .062), B.y); float sh = wn(vec2(root.x * .050 - T * .05, (root.y - go) * .040)), sun = smoothstep(.34, .66, sh); a = mix(a, a.grb * vec3(.62, .80, .9), .25 * (1. - B.y)); vec3 g9 = mix(a * vec3(.92, .84, .9), mix(vec3(.300, .225, .105), vec3(.40, .305, .150), B.x), clamp(dry * .85 + smoothstep(.38, .80, big) * .75, 0., 1.)); return g9 * mix(vec3(.40, .46, .56), vec3(1.0, .96, .90), sun); }   // the light runs over the plain between the clouds
      vec2 push(float far) { vec2 q = root - P.xz; float e = exp(-dot(q, q) / (.55 * far)) * P.w; return normalize(q + 1e-4) * e; }`;
  const leaf = `uniform vec3 fog; varying vec4 c; varying float d; varying vec3 u; ${GROUND}`;
  const NT = 7200 * X, tg = new THREE.InstancedBufferGeometry(), card = new THREE.PlaneGeometry(1, 1, 1, 3); tg.setAttribute('position', card.attributes.position); tg.setIndex(card.index);
  { const [a, b] = place(NT, 7, [[.50, 2.6, 16, 25], [.84, 15, 24, 56], [1, 34, 44, 100]]); tg.setAttribute('A', a); tg.setAttribute('B', b); tg.instanceCount = NT; }
  const turfMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, alphaToCoverage: !low, uniforms: { ...U, M: { value: blades } }, vertexShader: `${TURF}
      void main() {
        stand(); float k = position.y + .5, far = pow(d / 9., .55), r1 = fract(B.x * 7.3), cell = floor(B.y * 3.999), a = (B.x - .5) * 1.7;
        float h = mix(.42, .80, r1) * far * fade * mix(.10, 1., verge) * mix(.78, 1.12, big), w = mix(.62, 1.02, fract(B.y * 9.1)) * far;
        vec2 rr = (root - rider.xz) / vec2(.7, 1.6); float under = exp(-dot(rr, rr)); h *= (1. - .5 * under) * stone();
        vec2 pu = push(far), lean = vec2(-.62 * gst - .06 - (.035 + .075 * gst) * sin(T * (4.4 + 2. * r1) + root.x * 2.4 + root.y), .05 + .12 * gst) + pu * .9; h *= 1. - .30 * length(pu);
        vec3 p = vec3(root.x + position.x * w * cos(a), land(root.x, root.y) - .015, root.y + position.x * w * sin(a)); p.xz += lean * h * k * k; p.y += h * k * (1. - .42 * k * dot(lean, lean));
        float m = position.x > 0. != (B.x > .5) ? 1. : 0.; u = vec3((cell + mix(.012, .988, m)) * .25, k, gst);
        c = vec4(tone(0.) * (1. - .5 * under), clamp(d / 40., 0., 1.)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `uniform sampler2D M; ${leaf}
      void main() {
        vec4 m = texture2D(M, u.xy); float a = m.a * (1. + 1.6 * c.a); ${low ? 'if (a < .42) discard;' : 'a = clamp((a - .45) / max(fwidth(a), .06) + .5, 0., 1.); if (a < .04) discard;'}
        vec3 g = mix(c.rgb, vec3(.40, .325, .170), m.g * .72), sun = vec3(1.35, 1.02, .62); float tip = m.b;
        g *= m.r * (.34 + .98 * tip); g += g * sun * tip * tip * (.55 + .95 * u.z);   // the low sun shines through the upper half; a gust turns up the pale side
        gl_FragColor = vec4(haze(g, d, fog), ${low ? '1.' : 'a'});
        #include <colorspace_fragment>
      }` });
  add(tg, turfMat).frustumCulled = false; dead.push(blades);
  const NB = 2300 * X, BL = 8, SEG = 4, gp = [], gi = [];   // one tuft: BL bent blades; the attribute: x sideways, height 0..1, which blade
  for (let b = 0; b < BL; b++) { const o = gp.length / 3; for (let s = 0; s <= SEG; s++) { if (s === SEG) gp.push(0, 1, b); else gp.push(-1, s / SEG, b, 1, s / SEG, b); }
    for (let s = 0; s < SEG - 1; s++) { const a = o + s * 2; gi.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } const a = o + (SEG - 1) * 2; gi.push(a, a + 1, a + 2); }
  const bg = new THREE.InstancedBufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); bg.setIndex(gi);
  { const [a, b] = place(NB, 9, [[1, 2.8, 15, 21]]); bg.setAttribute('A', a); bg.setAttribute('B', b); bg.instanceCount = NB; }
  const bladeMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, vertexShader: `${TURF}
      void main() {
        stand(); float b = position.z, k = position.y, r1 = fract(B.x * 7.3 + b * .37), r2 = fract(B.y * 5.1 + b * .61), far = pow(d / 9., .55), a = r2 * 6.283, dry = step(.80, fract(r1 * 3.7 + B.y));
        float h = mix(.20, .66, r1 * r1) * far * fade * mix(.06, 1., verge), w = mix(.0042, .0090, r2) * far;
        root += vec2(cos(a), sin(a)) * .30 * far * sqrt(fract(r1 * 5.3));
        vec2 lean = vec2(cos(a), sin(a)) * mix(.12, .52, fract(r2 * 7.1)) + vec2(-.92 * gst - .08 - (.05 + .12 * gst) * sin(T * (5. + 3. * r1) + a * 3. + root.x * 2.), .06 + .14 * gst) + push(far) * 1.15;
        vec2 rr = (root - rider.xz) / vec2(.7, 1.6); float under = exp(-dot(rr, rr)); h *= (1. - .45 * under) * stone();
        vec3 p = vec3(root.x, land(root.x, root.y), root.y); p.xz += lean * h * k * k; p.y += h * k * (1. - .30 * k * dot(lean, lean)); p.x += position.x * w * (1. - k * k);
        u = vec3(position.x, k, gst); c = vec4(tone(dry) * (1. - .5 * under), 1.); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `${leaf}
      void main() {
        float rib = 1. - .42 * smoothstep(-.1, .95, u.x) + .16 * exp(-u.x * u.x * 14.); vec3 g = c.rgb * rib * (.20 + 1.05 * u.y);
        g += g * vec3(1.6, 1.25, .74) * u.y * u.y * (.6 + 1.1 * u.z);
        gl_FragColor = vec4(haze(g, d, fog), 1.);
        #include <colorspace_fragment>
      }` });
  add(bg, bladeMat).frustumCulled = false;

  // ---------- the giant
  const lit = (f, o = {}) => { const m = new THREE.MeshStandardMaterial({ map: f.map, normalMap: f.nor, roughness: .82, metalness: 0, ...o }); dead.push(m, f.map, f.nor, f.parts.body.geo); return m; };
  const gm = lit(giant), G = rig(giant, gm), gRoot = new THREE.Group(); gRoot.add(G.mesh); G.mesh.castShadow = G.mesh.receiveShadow = true; S.add(gRoot);
  const eyeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.25, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })(); dead.push(eyeTex);
  const glow = (color, op, parent) => { const m = new THREE.SpriteMaterial({ map: eyeTex, color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), s = new THREE.Sprite(m); dead.push(m); parent.add(s); return s; };
  // his one eye (owner 2026-12-24: "titanın gözündeki ışık çok yapay, gözü belli değil"): a wet ball with an amber iris that
  // follows the mouse, heavy lids that blink and one angry brow; no light of its own but what lives in the iris
  const eyeG = new THREE.Group(), EP = me.cfg.eye, look = { value: new THREE.Vector2() }, open = { value: 1 }, rage = { value: 0 }; eyeG.position.set(EP[0], EP[1], EP[2]).sub(me.cfg.headAt); eyeG.rotation.x = .34; G.b.head.add(eyeG);
  const half = new THREE.SphereGeometry(1, 44, 30, 0, PI); dead.push(half);
  const ballM = new THREE.ShaderMaterial({ uniforms: { T: U.T, fog: U.fog, look, open, rage }, vertexShader: `varying vec3 q, n; varying float d; void main() { q = position * vec3(1.2, 1., 1.); n = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.); d = -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform vec3 fog; uniform vec2 look; uniform float open, rage, T; varying vec3 q, n; varying float d; ${GROUND}
      float hs(float x) { return fract(sin(x * 127.1) * 43758.5); } float n1(float x) { float i = floor(x), f = fract(x); return mix(hs(i), hs(i + 1.), f * f * (3. - 2. * f)); }
      void main() { vec2 e = q.xy - look; float r = length(e), a = atan(e.y, e.x), R = .47;
        vec3 c = mix(vec3(.42, .33, .23), vec3(.34, .10, .06), smoothstep(.45, 1.12, length(q.xy)));                                       // the white, tired and yellow, red at its corners
        float v = n1(a * 9. + 4. * n1(r * 7. + 3.)); c = mix(c, vec3(.46, .07, .04), smoothstep(.83, .97, v) * smoothstep(R, R + .22, r) * .8);   // veins
        float f = n1(a * 26. + 40.) * .6 + n1(a * 61.) * .4, k = r / R; vec3 ir = mix(vec3(.80, .42, .07), vec3(.40, .12, .015), smoothstep(.35, .95, k)) * (.55 + .75 * f); ir = mix(ir, vec3(.05, .02, .01), smoothstep(.80, 1., k));
        float pu = .19 - .04 * rage + .008 * sin(T * 1.9); ir = mix(vec3(.008), ir, smoothstep(pu, pu + .05, length(e * vec2(1.25, .92)))); c = mix(ir * (1.15 + 1.5 * rage), c, smoothstep(R - .03, R + .03, r));
        float up = open * .52 * (1. - pow(min(1., abs(q.x) / 1.04), 3.)); c *= .30 + .70 * smoothstep(up + .06, up - .42, q.y);                 // the shade of the lid
        float li = .50 + .50 * max(0., dot(n, normalize(vec3(-.35, .55, .76)))); c *= li * .92;
        c += vec3(1., .93, .80) * (smoothstep(.115, .06, length(q.xy - look * .6 - vec2(-.20, .19))) * .7 + smoothstep(.06, .02, length(q.xy - look * .6 - vec2(.20, -.20))) * .35);   // the sky in it
        gl_FragColor = vec4(mix(c, fog, 1. - exp(-d * d * .0000185)), 1.);   // (the same air as his body: FogExp2 .0043)
        #include <colorspace_fragment>
      }` }); dead.push(ballM);
  const ball = new THREE.Mesh(half, ballM); ball.scale.set(1.2, 1, 1).multiplyScalar(EP[3]); eyeG.add(ball);
  const lidM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .74 }); dead.push(lidM);
  lidM.onBeforeCompile = (s) => { s.uniforms.open = open; s.uniforms.rage = rage; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 q; uniform float open;').replace('#include <begin_vertex>', `q = position;
      vec3 transformed = position; { float e = open * (.44 + .22 * smoothstep(0., .55, abs(q.x))) * (1. - pow(min(1., abs(q.x) / .84), 3.)), l = -open * .62 * (1. - pow(min(1., abs(q.x) / .84), 2.)); transformed *= 1. + .10 * exp(-pow((q.y - e - .10) / .10, 2.)) + .07 * exp(-pow((q.y - l + .09) / .08, 2.)) + .05 * exp(-pow((q.y - e - .38) / .09, 2.)); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 q; uniform float open, rage;').replace('#include <map_fragment>', `
      { float w = abs(q.x) / .84, up = open * (.44 + .22 * smoothstep(0., .46, w * .84)) * (1. - pow(min(1., w), 3.)), lo = -open * .62 * (1. - pow(min(1., w), 2.)); if (q.y < up && q.y > lo) discard;
        float g = min(abs(q.y - up), abs(q.y - lo)), fold = exp(-pow((q.y - up - .24) / .035, 2.)) + .7 * exp(-pow((q.y - lo + .20) / .03, 2.)) + .5 * exp(-pow((q.y - lo + .34) / .03, 2.));
        vec3 k = mix(vec3(.25, .098, .062), vec3(.165, .058, .038), smoothstep(.2, 1., abs(q.x))); k = mix(k, vec3(.33, .085, .055), smoothstep(.07, .0, g)); k *= 1. - .62 * fold; k *= .8 + .2 * smoothstep(.95, .5, length(q.xy)); diffuseColor.rgb = k; }`); };
  const lids = new THREE.Mesh(half, lidM); lids.scale.set(1.36, 1.16, 1.06).multiplyScalar(EP[3]); eyeG.add(lids);
  const browM = new THREE.MeshStandardMaterial({ color: 0x1b1310, roughness: .95 }); dead.push(browM);
  { const pts = []; for (let i = 0; i <= 12; i++) { const x = i / 6 - 1; pts.push(new V3(x * 1.7, .52 + .80 * Math.pow(Math.abs(x), 1.15) - .52 * Math.pow(Math.abs(x), 3.5), 1.10 - .66 * x * x)); }
    const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .2, 7), P = tg.attributes.position, V = tg.attributes.uv; dead.push(tg);
    const C = new THREE.CatmullRomCurve3(pts), q = new V3(); for (let i = 0; i < P.count; i++) { const u = V.getX(i); C.getPointAt(u, q); const w = (1 - .72 * Math.pow(Math.abs(u * 2 - 1), 2.4)) * (.78 + .22 * Math.sin(u * 61) + .16 * Math.sin(u * 137 + V.getY(i) * 6)); P.setXYZ(i, q.x + (P.getX(i) - q.x) * w, q.y + (P.getY(i) - q.y) * w, q.z + (P.getZ(i) - q.z) * w * .9); } tg.computeVertexNormals();
    var brow = new THREE.Mesh(tg, browM); brow.scale.setScalar(EP[3]); eyeG.add(brow); }

  // ---------- the rider and his banner
  // long hair as locks that stream and fall: tail, mane, tuğ
  const NH = 420, hg = new THREE.InstancedBufferGeometry(), hc = new THREE.PlaneGeometry(1, 1, 1, 9), hA = new Float32Array(NH * 4).map(rnd); hg.setAttribute('position', hc.attributes.position); hg.setIndex(hc.index); hg.setAttribute('A', new THREE.InstancedBufferAttribute(hA, 4)); hg.instanceCount = NH; dead.push(hc);
  const hairMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, alphaToCoverage: !low, uniforms: { T: U.T, fog: U.fog, wind: U.wind, g: { value: 0 }, dash: { value: 0 } }, vertexShader: `attribute vec4 A; uniform float T, g, wind, dash; varying vec3 u; varying float d; varying vec4 s;
      vec3 lock(float k) {   // out over the croup, then down, each lock a little later than the one inside it
        float L = mix(.52, .84, A.x) * (1. + .10 * dash), a = A.y * 6.283, r = sqrt(A.z), lag = k * 1.5 + A.w * .5;
        float up = .09 + .10 * sin(g - lag) + .05 * dash, side = .10 * sin(T * 1.7 - lag * 1.4) + .06 * sin(g - lag * 1.3 + 1.) - .10 * wind * k;
        vec3 p = vec3(cos(a) * r * .036, sin(a) * r * .036, 0.), w = vec3(cos(a), sin(a), 0.) * r;
        p.z -= L * (.98 * k - .42 * k * k + .05 * dash * k); p.y += L * (up * k * 2.2 - (.92 - .20 * dash) * k * k);
        p.x += side * k * k * 1.3 + w.x * (.05 + .17 * k) * k + .022 * sin(k * 9. + A.x * 40. - T * 3.) * k; p.y += w.y * .10 * k + .016 * sin(k * 8. + A.w * 50. - T * 3.4) * k; return p; }
      void main() { float k = position.y + .5; vec3 p = lock(k), q = lock(k + .04) - p; vec4 m = modelViewMatrix * vec4(p, 1.); vec3 tn = normalize((modelViewMatrix * vec4(q, 0.)).xyz), sd = normalize(cross(tn, normalize(-m.xyz)));
        m.xyz += sd * position.x * mix(.028, .058, A.w) * (.55 + 1.1 * k * (1.25 - k)); u = vec3(position.x + .5, k, A.x); s = vec4(tn, A.z); d = -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform vec3 fog; varying vec3 u; varying float d; varying vec4 s; ${GROUND}
      float h1(float x) { return fract(sin(x * 91.7 + u.z * 57.3) * 4375.5); }
      void main() { float x = u.x * 9. + .8 * sin(u.y * 5. + u.z * 30.), i = floor(x), f = fract(x), far = smoothstep(.35, 1.1, fwidth(u.x) * 9.), one = mix(h1(i), h1(3.), far), len = mix(.55 + .47 * h1(i + 7.), 1.1, far), a = mix(smoothstep(0., .22, f) * smoothstep(1., .78, f), smoothstep(1., .55, abs(u.x - .5) * 2. / max(.02, 1. - pow(u.y / (.62 + .38 * u.z), 2.2))), far) * smoothstep(len, len - .10, u.y) * smoothstep(0., .10, u.x) * smoothstep(1., .90, u.x);
        a = max(a, smoothstep(.22, 0., u.y) * step(.12, u.x) * step(u.x, .88)); a = clamp((a - .34) / max(fwidth(a), .08) + .5, 0., 1.); if (a < .05) discard;
        vec3 L = normalize(vec3(-.35, .62, -.70)); float tl = dot(s.xyz, L), sp = pow(sqrt(max(0., 1. - tl * tl)), 26.);
        vec3 c = mix(vec3(.135, .125, .115), vec3(.52, .495, .455), one * .65 + .35 * s.w) * (.36 + .62 * u.y) + vec3(.42, .33, .22) * sp * (.25 + .75 * one) * (.3 + .7 * s.w);
        gl_FragColor = vec4(haze(c, d, fog), a);
        #include <colorspace_fragment>
      }` });
  // the horse and the man: atli.js
  const env = (() => { const pm = new THREE.PMREMGenerator(R); sky.mapping = THREE.EquirectangularReflectionMapping; const e = pm.fromEquirectangular(sky).texture; sky.mapping = THREE.UVMapping; sky.needsUpdate = true; return e; })();
  const RI = rider(me, { horse, man, env, rig, lit, hairMat, add }), rRoot = RI.root; rRoot.rotation.y = PI - .163; S.add(rRoot);
  // the banner is real cloth (kumas.js). The low sun stands behind it: its light comes through the wool, less where the cloth is steep
  // to it or lies double; the weave, the stitches and the sewn braid are in the pictures (tools/make-welcome-art.py)
  const KU = kumas(me.KL, me.film.dash), fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(KU.N * 3), 3)); fg.setAttribute('uv', new THREE.BufferAttribute(KU.uv, 2)); fg.setIndex(KU.faces);
  for (const t of [cloth, clothN]) { t.anisotropy = 16; dead.push(t); }
  const flagMat = new THREE.MeshStandardMaterial({ map: cloth, normalMap: clothN, normalScale: new THREE.Vector2(.9, .9), roughness: .94, metalness: 0, side: THREE.DoubleSide, alphaTest: .5 });
  flagMat.onBeforeCompile = (h) => { h.fragmentShader = h.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 Ls = normalize((viewMatrix * vec4(-.40, .54, -.74, 0.)).xyz); float th = max(0., dot(-normal, Ls)), wv = .82 + .18 * sin(vMapUv.x * 900.) * sin(vMapUv.y * 380.);
        reflectedLight.directDiffuse += diffuseColor.rgb * sqrt(diffuseColor.rgb + .02) * vec3(2.5, 2.05, 1.40) * pow(th, 1.6) * wv; }`); };
  const flag = add(fg, flagMat, RI.lance); flag.position.set(0, .74, 0); flag.scale.setScalar(1.30); flag.castShadow = flag.receiveShadow = true; flag.rotation.set(0, PI - .53, 0); flag.frustumCulled = false;   // A crosswind carries the free edge to the rider’s right.

  // ---------- the balbals: one stone, each with its own carved word
  const BN = 5, GAP = 69 / 5, B = [];   // (one round is as long as the camp's, so none ever stands in a tent)
  // big ones and small ones (owner 2026-12-24: "irili ufaklı"): size, how far out of the row, 1: on the left of the track
  const ROW = [[1.46, 1.0], [.98, .95, 1], [.62, .1], [1.20, 2.2], [.54, .5, 1]];
  for (let i = 0; i < BN; i++) {
    const m = lit(stone, { roughness: .95 }), un = { W: { value: new THREE.Vector2() }, glow: { value: 0 } }; const C = me.cfg.carve;
    m.onBeforeCompile = (s) => { s.uniforms.RU = { value: runes }; s.uniforms.RW = un.W; s.uniforms.RG = un.glow;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 rp; varying float rf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nrp = position; rf = normal.z;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D RU; uniform vec2 RW; uniform float RG; varying vec3 rp; varying float rf; float rcut = 0.;
        float rune(vec2 q) { vec2 t = (q - vec2(${C.x0}, ${C.y0})) / vec2(${C.w}, ${C.h}); if (t.x < 0. || t.x > 1. || t.y < 0. || t.y > 1.) return 0.; return texture2D(RU, RW + t * vec2(.5, .25)).r; }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ float f = smoothstep(.25, .55, rf); rcut = rune(rp.xy) * f; float e = ${(C.w / 170).toFixed(5)}; vec2 g = vec2(rune(rp.xy + vec2(e, 0.)) - rune(rp.xy - vec2(e, 0.)), rune(rp.xy + vec2(0., e)) - rune(rp.xy - vec2(0., e))) * f; normal = normalize(normal + vec3(g, 0.) * 1.9); }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb * (1. - .80 * rcut), vec3(.030, .085, .095), rcut * .55 * step(.45, fract(sin(floor(rp.x * 90.) * 12.9 + floor(rp.y * 90.) * 78.2) * 437.5))); totalEmissiveRadiance += vec3(.05, .42, .46) * rcut * RG * .34;   // cut deep, a trace of the old blue left in it'); };
    m.color.setHSL(.09 + .03 * (i % 3), .10 + .05 * (i % 2), .60 + .07 * ((i * 5) % 4)); const o = new THREE.Mesh(stone.parts.body.geo, m); o.castShadow = o.receiveShadow = true; S.add(o); const halo = glow(0x35d8e8, 0, S); B.push({ o, un, halo, i, x0: i * GAP, word: i, lit: 0, hold: 0 });
  }
  dead.push(runes); const setWord = (b, w) => { b.word = w; b.un.W.value.set(w % 2 * .5, .75 - (w >> 1) * .25); }; B.forEach((b) => setWord(b, b.i));
  // Soft contact under the stones and tents without another shadow render pass.
  const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-PI/2),
    new THREE.MeshBasicMaterial({map:eyeTex,color:0x0e0f08,transparent:true,opacity:.72,depthWrite:false}),BN+6);
  const shadow = new THREE.Object3D();
  const darken = (index, obj, radius) => {
    const {x,z}=obj.position;
    shadow.position.set(x+radius*.09,land(x,z)+.031,z+radius*.09);
    shadow.rotation.x = -Math.atan((land(x,z+.4)-land(x,z-.4))/.8);
    shadow.scale.set(radius,1,radius*.91); shadow.updateMatrix(); shade.setMatrixAt(index,shadow.matrix);
  };
  shade.frustumCulled=false;S.add(shade);dead.push(shade,shade.geometry,shade.material,...RI.skeletons,G.mesh.skeleton);

  // ---------- the camp far off: felt tents with a lit door, smoke above them
  // Reuse the game's felt yurts. A missing optional house must not stop the ride.
  const tents = [], houses = [1,2].map(i => camp?.scene.getObjectByName('ev4_'+i)).filter(Boolean);
  camp?.scene.traverse(o => { if(o.isMesh) dead.push(o.geometry, o.material, o.material.map); });
  const smokeMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { T: U.T }, vertexShader: 'uniform float T; varying vec2 u; void main() { u = uv; vec3 p = position; float k = uv.y; p.x = p.x * (.25 + k * 1.3) + k * k * .9 + .18 * sin(k * 7. - T * .8) * k; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }', fragmentShader: 'uniform float T; varying vec2 u; void main() { float k = u.y, w = 1. - abs(u.x - .5) * 2.; float a = w * w * smoothstep(0., .08, k) * pow(1. - k, 1.4) * (.7 + .3 * sin(k * 19. - T * 1.6 + u.x * 4.)); gl_FragColor = vec4(.62, .72, .84, a * .15); }' });
  const smokeGeo = new THREE.PlaneGeometry(1, 1, 1, 14).translate(0, .5, 0); dead.push(smokeMat, smokeGeo);
  [1.02, 1.12, .96, 1.06, 1.1, 1].forEach((s, i) => { const g = new THREE.Group(), t = tent(17 + i * 7, i), sm = new THREE.Mesh(smokeGeo, smokeMat); sm.scale.set(2.4, 6.5, 1); sm.position.y = 3; g.add(t, sm);
    const w = glow(0xffad55, .08, g); w.position.set(0, .9, 2.8); w.scale.setScalar(2.2); S.add(g); tents.push({ g, w, sm, s, boost: 0 }); });
  // a birch here and there (owner 2026-12-24: "ovaya tek tük birkaç ağaç"); one round is two rounds of the camp
  const trees = birches(5, U, GROUND); trees.forEach((t) => S.add(t));
  shade.count=BN+tents.length;

  // ---------- mist between the rows, seeds in the air, dust under the hoofs, birds
  const mistMat = (a, v) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { T: U.T, C: { value: new THREE.Color(.50, .545, .555) }, a: { value: a }, v: { value: v } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float T, a, v; uniform vec3 C; varying vec2 u; float h(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
      void main() { vec2 q = vec2(u.x * 9. + T * v, u.y * 2.6); float m = .55 * n(q) + .3 * n(q * 2.1 + 3.) + .15 * n(q * 4.3 + 9.); gl_FragColor = vec4(C, a * smoothstep(.30, .85, m) * smoothstep(0., .35, u.y) * (1.-smoothstep(.4,1.,u.y))); }` });
  for (const [z, w, h, a, v, y] of [[-30, 60, 3.2, .30, .035, -1.0], [-46, 90, 5, .42, .022, -.3], [-74, 130, 7, .5, .014, 2.2]]) { const m = add(new THREE.PlaneGeometry(w, h), mistMat(a, v)); m.position.set(0, y + h * .35, z); m.renderOrder = 3; }
  const pts = (n, vs, uni, fsCol) => { const g = new THREE.BufferGeometry(), s = new Float32Array(n * 3).map(rnd); g.setAttribute('position', new THREE.BufferAttribute(s, 3)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { T: U.T, go: U.go, px: { value: 1 }, rider: U.rider, ...uni }, vertexShader: `uniform float T, go, px; uniform vec3 rider; varying float a; ${vs}`, fragmentShader: `varying float a; void main() { float k = (1.-smoothstep(.0,.5,length(gl_PointCoord-.5))); gl_FragColor = vec4(${fsCol}, k * a); }` }); const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 4; S.add(o); dead.push(g, m); return m; };
  const seeds = pts(240, 'void main() { vec3 s = position; float z = -3. - mod(29.*s.z-go,29.); vec3 p = vec3((fract(s.x - (go * .164 + T * .35) / 34.) - .5) * 34., .2 + 3.6 * fract(s.y + T * .02) + .25 * sin(T * .7 + s.x * 40.), z); a = .36 * smoothstep(3.,7.,-z) * (1.-smoothstep(23.,32.,-z)) * (.5 + .5 * sin(T * (1. + s.y) + s.x * 60.)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_PointSize = px * .035 / gl_Position.w; }', {}, 'vec3(1., .93, .72)');
  // What the hoofs throw up. Every strike leaves a puff; as the hoof digs in and pushes off, clods of earth and torn grass fly back.
  // Rings of instances: each remembers where and when it started, the shader does the flight, one bounce and the rest on the passing ground.
  const NC = 420, NP = 130, ring = (n) => new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(-99), 4).setUsage(THREE.DynamicDrawUsage);
  const cg = new THREE.InstancedBufferGeometry(), ch = new THREE.IcosahedronGeometry(1, 2); { const p = ch.attributes.position, v = new V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + .22 * sin(v.x * 5 + 1) * sin(v.y * 4.3 + 2) + .16 * sin(v.z * 9 + v.x * 7); p.setXYZ(i, v.x * k, v.y * k, v.z * k); } ch.computeVertexNormals(); } cg.setAttribute('position', ch.attributes.position); cg.setAttribute('normal', ch.attributes.normal); cg.instanceCount = NC;
  const cA = ring(NC), cB = ring(NC), pA = ring(NP), pB = ring(NP); cg.setAttribute('A', cA); cg.setAttribute('B', cB);   // A: place, start; B: throw, seed (from 1 on: a blade of grass)
  const clodMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, sp: { value: SPEED } }, vertexShader: `attribute vec4 A, B; uniform float T, sp; varying vec3 k; varying float d; ${GLSL_LAND}
      void main() { float t = T - A.w, s = fract(B.w), grassy = step(1., B.w), G = mix(9.8, 5.2, grassy), tl = (B.y + sqrt(B.y * B.y + 2. * G * .05)) / G, u = max(0., t - tl), t2 = .5 * B.y / G, air = min(t, tl) + min(u, t2) * .5;
        vec3 o = A.xyz + vec3(B.x * air, 0., B.z * air + sp * t); float up = t < tl ? B.y * t - .5 * G * t * t : max(0., .25 * B.y * u - .5 * G * u * u); o.y = land(o.x, o.z) + .03 + up;
        float a = (min(t, tl) + min(u, t2)) * (7. + 11. * s) * (s > .5 ? 1. : -1.), e = s * 40.; vec3 size = mix(vec3(1., .72, .86) * (.010 + .034 * s * s), vec3(.009, .055 + .075 * s, .006), grassy) * smoothstep(0., .03, t) * (1. - smoothstep(1.3, 1.9, t));
        mat2 r1 = mat2(cos(a), sin(a), -sin(a), cos(a)), r2 = mat2(cos(e + a * .6), sin(e + a * .6), -sin(e + a * .6), cos(e + a * .6)); vec3 q = position * size, n = normalize(normal / vec3(1., .72, .86)); q.xy = r1 * q.xy; q.yz = r2 * q.yz; n.xy = r1 * n.xy; n.yz = r2 * n.yz;
        vec3 w = o + q; float lit = .30 + .50 * max(0., dot(n, normalize(vec3(-.6, .65, -.45)))) + .30 * max(0., dot(n, normalize(vec3(.4, .5, .75))));
        k = mix(mix(vec3(.115, .070, .034), vec3(.27, .175, .085), s), mix(vec3(.17, .175, .05), vec3(.44, .40, .15), s), grassy) * lit; d = -w.z; gl_Position = t < 0. || t > 1.9 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: `uniform vec3 fog; varying vec3 k; varying float d; ${GROUND}
      void main() { gl_FragColor = vec4(haze(k, d, fog), 1.);
        #include <colorspace_fragment>
      }` });
  add(cg, clodMat).frustumCulled = false; dead.push(ch);
  const pg = new THREE.InstancedBufferGeometry(), pq = new THREE.PlaneGeometry(1, 1); pg.setIndex(pq.index); pg.setAttribute('position', pq.attributes.position); pg.setAttribute('A', pA); pg.setAttribute('B', pB); pg.instanceCount = NP;
  const puffMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: clodMat.uniforms, vertexShader: `attribute vec4 A, B; uniform float T, sp, wind; varying vec2 u; varying float a, s; ${GLSL_LAND}
      void main() { float t = T - A.w, life = .9 + .7 * fract(B.w * 3.7), k = t / life, slow = (1. - exp(-3. * t)) / 3.; s = B.w; u = position.xy; float R = (.26 + 1.25 * sqrt(max(k, 0.))) * (.65 + .6 * s);
        vec3 o = A.xyz + vec3(B.x * slow - .55 * wind * t * k, 0., B.z * slow + sp * t); o.y = land(o.x, o.z) + .05 + R * .30 + B.y * slow; a = k > 1. || k < 0. ? 0. : smoothstep(0., .07, k) * pow(1. - k, 1.7);
        vec4 m = viewMatrix * vec4(o, 1.); m.xy += position.xy * R * vec2(1.25, .85); gl_Position = a > 0. ? projectionMatrix * m : vec4(2., 2., 2., 1.); }`,
    fragmentShader: `varying vec2 u; varying float a, s; uniform float T; ${WIND}
      void main() { float r = length(u) * 2., n = .6 * wn(u * 4.5 + s * 37. + T * .35) + .4 * wn(u * 10. + s * 91.), m = smoothstep(1., .15, r + (n - .5) * 1.1); vec3 c = mix(vec3(.36, .29, .20), vec3(.72, .63, .49), clamp(.45 + u.y * 1.1 + (n - .5) * .9, 0., 1.)); gl_FragColor = vec4(c, m * a * .80);
      }` });
  { const m = add(pg, puffMat); m.frustumCulled = false; m.renderOrder = 4; dead.push(pq); }
  let nc = 0, np = 0; const range = (a, b) => a + (b - a) * rnd();
  const fling = (at, n, blades, force) => { for (let i = 0; i < n; i++) { const g = i < blades ? 1 : 0, f = force * (rnd() > .86 ? 1.35 : 1); cA.setXYZW(nc, at.x + range(-.10, .10), 0, at.z + range(-.05, .22), st.t + range(0, .035)); cB.setXYZW(nc, range(-.95, .95) * f, range(1.5, 3.3) * f * (g ? .8 : 1), range(.4, 2.7) * f, g + rnd() * .999); nc = (nc + 1) % NC; } cA.needsUpdate = cB.needsUpdate = true; };
  const puff = (at, n, force) => { for (let i = 0; i < n; i++) { pA.setXYZW(np, at.x + range(-.12, .12), 0, at.z + range(-.1, .25), st.t + i * .03); pB.setXYZW(np, range(-.8, .8) * force, range(.25, .85) * force, range(.2, 1.5) * force, rnd()); np = (np + 1) % NP; } pA.needsUpdate = pB.needsUpdate = true; };
  const FEET = RI.feet.map((b, i) => ({ b, y: 9, low: 9, down: false, off: -1, at: new V3(), hind: i > 1 }));
  function hoofs(dash) {   // the lowest moment of a hoof is its strike; a little later it pushes off
    for (const f of FEET) { tmp.setFromMatrixPosition(f.b.matrixWorld); const y = tmp.y - land(tmp.x, tmp.z);
      f.low = min(f.low, y); if (y > f.low + .10) f.armed = true;   // (it has been up in the air since)
      if (f.armed && f.down && y >= f.y && y < me.cfg.hoof) { f.armed = false; f.low = y; f.at.copy(tmp); f.off = st.t + .10; (me.strikes ||= [0, 0, 0, 0])[FEET.indexOf(f)]++; puff(f.at, 5, .8 + .5 * dash); fling(f.at, 7, 2, .62); }
      f.down = y < f.y - 1e-4; f.y = y;
      if (f.off > 0 && st.t >= f.off) { f.off = -1; f.at.z += .3; fling(f.at, (f.hind ? 20 : 13) + (dash > .3 ? 8 : 0), 6, (f.hind ? 1.12 : .92) + .25 * dash); puff(f.at, 3, 1.2 + .5 * dash); } }
  }
  const birds = (() => { const n = 7, g = new THREE.BufferGeometry(), p = [], k = [];   // eagles: long bent wings, a body and a fanned tail; a few slow beats, then they glide
    const W1 = [[.05, -.14], [.05, .16], [.50, -.24], [.50, .10], [.86, -.12], [.86, .10], [1.18, .06]], tri = [[0, 1, 2], [2, 1, 3], [2, 3, 4], [4, 3, 5], [4, 5, 6]], body = [[0, -.40], [-.075, -.12], [.075, -.12], [-.06, .20], [.06, .20], [-.16, .52], [.16, .52]], bt = [[0, 1, 2], [1, 3, 2], [2, 3, 4], [3, 5, 4], [4, 5, 6]];
    for (let i = 0; i < n; i++) { const K = [rnd(), rnd(), rnd()], put = (x, z, w) => { p.push(x, w, z); k.push(...K); }; for (const sd of [-1, 1]) for (const t of tri) for (const v of t) put(W1[v][0] * sd, W1[v][1], 1); for (const t of bt) for (const v of t) put(body[v][0], body[v][1], 0); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('K', new THREE.Float32BufferAttribute(k, 3));
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { T: U.T, t0: { value: -99 }, at: { value: new V3() } }, vertexShader: `attribute vec3 K; uniform float T, t0; uniform vec3 at; varying float li;
      void main() { float t = T - t0 - K.x * 1.6, r = T * (5.2 + 1.6 * K.y) + K.z * 9., go = smoothstep(-.2, .5, sin(T * .9 + K.x * 6.) + step(t, 2.) * 1.2), x = abs(position.x), fl = go * sin(r), tip = go * sin(r - 1.1);
        vec3 q = vec3(position.x * (1. - .10 * x * abs(fl)), position.y * ((.16 + .62 * fl) * x + .55 * tip * max(0., x - .5) * max(0., x - .5) * 2.), position.z + .10 * x * x);
        vec3 v = normalize(vec3(-3. - 5. * K.y, 1.5 + 1.2 * K.z, 2.2)), rt = normalize(cross(v, vec3(.25 * sin(T * .5 + K.y * 6.), 1., 0.))), up = cross(rt, v); li = .5 + .5 * fl;
        vec3 c = at + vec3((K.x - .5) * 26., (K.z - .5) * 11., (K.y - .5) * 10.) + v * t * 5.6; gl_Position = t < 0. || t > 13. ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(c + (rt * q.x + up * q.y - v * q.z) * (1.25 + .35 * K.z), 1.); }`,
      fragmentShader: 'varying float li; void main() { gl_FragColor = vec4(mix(vec3(.10, .115, .13), vec3(.21, .20, .185), li), 1.); }' });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; S.add(o); dead.push(g, m); return m; })();

  // ---------- it runs by itself like a film behind the menu: nothing in it answers the pointer (owner 2026-12-24: "gif gibi")
  const st = me.st = { shake: 0, travel: 0, gait: 0, t: 0, wind: 1, eyeX: 0, eyeY: 0 };
  const v = new V3(), W = [1, 1], spot = (p, r) => { v.copy(p).project(cam); return [(v.x + 1) / 2 * W[0], (1 - v.y) / 2 * W[1], r * W[1] / (2 * TAN * max(1, cam.position.z - p.z))]; };
  const tmp = new V3();
  // ---------- one moment of the scene
  const Q = new V3(), pose = (b, x = 0, y = 0, z = 0) => b && b.rotation.set(x, y, z), rest = (b, y = 0, z = 0) => b && b.position.copy(b.userData.p).add(Q.set(0, y, z));
  function moment(dt) {
    const T = st.t, asp = W[0] / W[1], wide = ss(1.15, 1.6, asp), f = me.film, dT = T - f.t0 - f.dash, dash = .8 * ss(0, 1., dT) * ss(4.8, 2.8, dT), roar = T - f.t0 - f.roar, pull = ss(0, .35, roar) * ss(3.9, 2.2, roar);
    U.zap.value = f.zap(T - f.t0);   // now and then the horse stretches out, and the giant heaves at his chains
    const calm = max(0, sin(T * .47)) ** 24 * .55, tug = max(pull, calm);   // now and then he tries his chains by himself
    st.travel += dt * SPEED * (1 + .55 * dash); st.gait += dt * SPEED / PER_ROUND * (1 + .55 * dash); st.wind += (1 + .5 * dash + .5 * pull - st.wind) * min(1, dt * 2);
    U.T.value = T; U.go.value = st.travel; U.wind.value = st.wind;
    // The camera floats just behind the saddle. The rider and giant stay clear of the left menu.
    st.shake = max(0, st.shake + (pull*.8-st.shake)*min(1,dt*6));
    const q=st.shake*.027, lift=.12*(1-ss(0,3.5,T));
    { const c = f.cam(T - f.t0); cam.position.set(c.x + .05 * sin(T * .37) + q * sin(T * 47), c.y + .02 * sin(T * .63) + q * sin(T * 53 + 1), c.z + .05 * sin(T * .43)); cam.rotation.set(c.pitch, c.yaw, c.roll + q * .10 * sin(T * 41), 'YXZ'); if (cam.fov !== c.fov) { cam.fov = c.fov; cam.updateProjectionMatrix(); } }
    if(me.bak?.eye){G.b.head.getWorldPosition(Q);const k=me.bak;cam.position.set(Q.x+k.x,Q.y+k.y,Q.z+k.d);cam.lookAt(Q.x,Q.y+(k.up||0),Q.z);}
    else if(me.bak){const k=me.bak,R0=rRoot.position;cam.position.set(R0.x+sin(k.yaw)*k.d,k.h,R0.z+cos(k.yaw)*k.d);cam.lookAt(R0.x,1.35,R0.z);}   // (a closer look, for checking the figure)
    cam.updateMatrixWorld();
    const A=sky.image.width/sky.image.height, sy=asp>1?1.06:1.0, sx=asp/A*sy;
    const V=skyMat.uniforms.V.value;
    { const c = f.cam(T - f.t0), h = 2 * Math.tan(c.fov * PI / 360), kx = sx / (h * asp) * f.pan, ky = sy / h, z = c.fov / FOV; V.set(sx * z, sy * z, clamp(SUN[0] - f.sunX * sx * z - c.yaw * kx, 0, 1 - sx * z), min(HOR - sy * z * .5 + (.045 * sy) + (c.pitch - .036) * ky, 1.02 - sy * z)); me.sunAt = [(SUN[0] - V.z) / V.x, (SUN[1] - V.w) / V.y]; }
    skyMat.uniforms.A.value=A;
    // the giant: heavy breath, he looks from the rider to us; when he pulls, the chains and the pillars shake
    const gx = min(19, mix(asp <= 1 ? .045 : .21,.225,wide) * -GIANT_Z * TAN * asp), gh = me.gH = f.giant; gRoot.position.set(gx, land(gx, GIANT_Z) - 1.1, GIANT_Z); gRoot.scale.setScalar(gh / 2); gRoot.rotation.y = me.cfg.giantTurn;
    { const w = sin(T * .23) + .4 * sin(T * .61); st.eyeX = -.42 + .34 * w; st.eyeY = .22 - .10 * w; }
    me.cfg.giant(G.b, { T, br: .5 - .5 * cos(T * 1.35), tug, pull, x: st.eyeX, y: st.eyeY, pose, rest });
    { const bl = T % 5.3, wink = min(ss(0, .09, bl), 1) * (1 - ss(.09, .24, bl)), m = min(1, pull); rage.value += (m - rage.value) * min(1, dt * 6); open.value = (.70 + .04 * sin(T * .7) + .34 * rage.value) * (1 - .97 * wink * (1 - min(1, pull * 2))); look.value.set(st.eyeX * .34, -st.eyeY * .16 - .02); brow.position.y = (.07 * rage.value - .05 * wink) * EP[3]; }

    // the rider: the leap, the legs, the rein hand, the lance
    const rx = mix(asp <= 1 ? -.42 : -1.0, -1.30, wide) + .13 * sin(T * .61) + dash * .23, p = st.gait * 2 * PI; rRoot.position.set(rx, land(rx, RZ) + RI.lift(p), RZ-dash*1.12); U.rider.value.copy(rRoot.position).setY(land(rx, RZ));
    hoofs(dash); clodMat.uniforms.sp.value = SPEED * (1 + .55 * dash); RI.move({ T, p, dash }); hairMat.uniforms.g.value = p; hairMat.uniforms.dash.value = dash; { const q = fg.attributes.position; KU.put(T - f.t0, q.array); q.needsUpdate = true; fg.computeVertexNormals(); }

    // the balbals pass; a word lights up when the rider comes by
    const span = BN*GAP;
    for (const b of B) {
      const d = .5+wrap(b.x0+13.5-st.travel,span), z=-d;
      if (d>(b.lastD??d)+5) { setWord(b,(b.word+BN)%WORDS.length); }
      b.lastD=d;
      const [big,out,left]=ROW[b.i], x=.164*(d+RZ)+(left?-3.9-out:2.75+big*.42+out);
      const s=me.cfg.stoneS*big*ss(.5,1.15,d)*ss(68,55,d);
      b.o.visible=s>.01; b.o.position.set(x,land(x,z)-.1*big,z); b.o.scale.setScalar(s);
      b.o.rotation.set(-.05+.045*(b.i%3),(left?.5:-.43)+.16*cos(b.i*2),.055*sin(3*b.i+1));
      U.ST.value[b.i].set(x,z,max(.05,s)); darken(b.i,b.o,s*2.6);
      
      const want=(.88*exp(-(((z-RZ)/2.5)**2)));
      b.lit+=(want-b.lit)*min(1,dt*3); b.un.glow.value=b.lit*(1+.12*sin(T*3+b.i));
      b.halo.position.set(x-.22,b.o.position.y+s*me.cfg.carve.mid,z+.5);
      b.halo.scale.setScalar(2.1*s); b.halo.material.opacity=.06*b.lit;
    }
    tents.forEach((t,i)=>{
      const d=1+wrap(22+i*11-st.travel,69), z=-d;
      const x=.164*(d+RZ)+[-12.5,-23,-17,14.5,-31,22][i];
      const scale=t.s*ss(70,53,d);
      t.g.visible=scale>.01; t.g.scale.setScalar(scale);
      t.g.position.set(x,land(x,z)-.065,z);
      t.g.rotation.x=-Math.atan((land(x,z+.4)-land(x,z-.4))/.8); t.g.rotation.y=x<0?.59:-.68;
      t.boost=max(0,t.boost-dt*.4); t.sm.rotation.y=-t.g.rotation.y;
      
      darken(BN+i,t.g,scale*8.4);
    });
    trees.forEach((t, i) => { const d = 1 + wrap([18, 47, 76, 101, 124][i] - st.travel, 138), z = -d, x = .164 * (d + RZ) + [12, -16, 17.5, -11, 25][i], k = ss(128, 104, d); t.visible = k > .02; t.scale.setScalar(k * [1, 1.15, .92, 1.05, 1.2][i]); t.position.set(x, land(x, z) - .05, z); t.rotation.y = i * 1.9; });
    shade.instanceMatrix.needsUpdate=true;
    birds.uniforms.at.value.set(gx - gh * .3, land(gx, GIANT_Z) + gh * .25, GIANT_Z + 14);
    if (T > (st.fly || f.t0 + 4)) { st.fly = T + 15; birds.uniforms.t0.value = T; }
  }

  // ---------- its size, its quality
  // Sharpness comes first (owner 2026-12-24: "net bir ekran"): a slow computer gets less grass, then every second picture (a film
  // behind a menu is fine with 30), and only at the very end fewer pixels.
  function size() { const w = me.film.w, h = me.film.h; if (W[0] === w && W[1] === h) return; W[0] = w; W[1] = h; R.setPixelRatio(1); R.setSize(w, h, false); cam.aspect = w / h; if (me.film.kay) cam.setViewOffset(w, h, -me.film.kay * w, 0, w, h); /* the picture moves to the right, clear of the menu */ cam.updateProjectionMatrix(); seeds.uniforms.px.value = h / (2 * TAN); }
  let failed = '';
  me.draw = (dt) => { size(); st.t += dt; moment(dt); R.setRenderTarget(null); R.clear(); R.render(S, cam); if (failed) throw new Error('shader: ' + failed); };
  me.rig = { RI, G, rRoot, gRoot, S, tents, B };
  me.move = (dt) => { size(); st.t += dt; moment(dt); };
  me.R = R; me.THREE = THREE; me.cam = cam; me.U = U;
  R.debug.onShaderError = (gl, p, v, f) => { failed = gl.getShaderInfoLog(v) + gl.getShaderInfoLog(f); };
}
