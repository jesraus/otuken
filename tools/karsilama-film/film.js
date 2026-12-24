// Ötüken - the welcome film: the scene of sahne.js drawn slowly and beautifully, frame by frame, for assets/ui/karsilama/film-*.mp4|webm.
// (owner 2026-12-24: the scene lagged on his computer as live 3D; as a film it costs nothing and can look much better)
// tools/karsilama-film/cek.mjs opens this page and saves the frames. film.kare(k) draws frame k and gives its pixels.
import { buildScene } from './sahne.js';
const q = new URLSearchParams(location.search), W = +(q.get('w') || 1920), H = +(q.get('h') || 1080), SS = +(q.get('ss') || 2), SUB = +(q.get('sub') || 4), FPS = +(q.get('fps') || 60);
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * t * (t * (t * 6 - 15) + 10); }, lerp = (a, b, t) => a + (b - a) * t;
const tall = H > W;
export const LEN = 1857 / 60, T0 = 40;
// one take: behind the saddle, down beside the flying hoofs, up over the plain while the giant heaves at his chains, and back
const KEYS = tall ? [[0, 0, 2.06, 0, .036, 0, 40], [LEN, 0, 2.06, 0, .036, 0, 40]]
  : [[0, 0, 2.06, 0, .016, 0, 35.4], [6, 0, 2.02, -.3, .018, 0, 35], [12.5, .60, 1.05, -1.3, .060, .050, 36.4], [16, .66, 1.12, -1.2, .062, .045, 36.4], [22.5, .30, 3.05, 1.7, -.016, .012, 37], [25.4, .15, 2.90, 1.5, -.010, .008, 36.6], [LEN, 0, 2.06, 0, .016, 0, 35.4]];
const cam = (t) => { t = ((t % LEN) + LEN) % LEN; let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= t) i++; const a = KEYS[i], b = KEYS[i + 1], k = ss(a[0], b[0], t), g = (n) => lerp(a[n], b[n], k); return { x: g(1), y: g(2), z: g(3), pitch: g(4), yaw: g(5), fov: g(6), roll: 0 }; };
const zap = (t) => { let z = 0; for (const s of [9.2, 9.36, 20.4, 20.52, 20.9, 28.1]) { const d = t - s; if (d > 0) z += Math.exp(-d * 11) * (s % 1 > .45 ? .6 : 1); } return Math.min(1, z); };
const me = window.film = { cv: document.getElementById('c'), film: { w: W * SS, h: H * SS, dense: +(q.get('dense') || 4), t0: T0, dash: 12, roar: 21.2, giant: tall ? 21 : 27, kay: tall ? 0 : .105, sunX: tall ? .5 : .47, pan: 1, cam, zap }, LEN, KL: +(q.get('kl') || LEN), FPS, W, H };
me.cv.style.width = W + 'px'; me.cv.style.height = H + 'px';
await buildScene(me);
const { R, THREE, U } = me, gl = R.getContext(), F = THREE.HalfFloatType;
const rt = (w, h, type = F) => new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
const shot = new THREE.FramebufferTexture(W * SS, H * SS); shot.minFilter = shot.magFilter = THREE.LinearFilter;
const acc = rt(W, H, THREE.FloatType), b1 = rt(W >> 2, H >> 2), b2 = rt(W >> 2, H >> 2), ray = rt(W >> 1, H >> 1), out = rt(W, H, THREE.UnsignedByteType);
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), QS = new THREE.Scene().add(quad), QC = new THREE.Camera(); quad.frustumCulled = false;
const VS = 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const mat = (fs, uni, o = {}) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: uni, vertexShader: VS, fragmentShader: 'varying vec2 u; ' + fs, ...o });
const pass = (m, to) => { quad.material = m; R.setRenderTarget(to); R.render(QS, QC); };
const mAdd = mat(`uniform sampler2D A; uniform float k; uniform vec2 px; void main() { vec3 c = vec3(0.); for (int y = 0; y < ${SS}; y++) for (int x = 0; x < ${SS}; x++) c += pow(texture2D(A, u + (vec2(x, y) - ${((SS - 1) / 2).toFixed(1)}) * px).rgb, vec3(2.2)); gl_FragColor = vec4(c / ${(SS * SS).toFixed(1)} * k, 1.); }`, { A: { value: shot }, k: { value: 1 / SUB }, px: { value: new THREE.Vector2(1 / (W * SS), 1 / (H * SS)) } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
const mBright = mat('uniform sampler2D A; uniform vec2 px; void main() { vec3 c = vec3(0.); for (int y = -1; y < 3; y++) for (int x = -1; x < 3; x++) c += texture2D(A, u + (vec2(x, y) - .5) * px).rgb; c /= 16.; float l = dot(c, vec3(.3, .6, .1)); gl_FragColor = vec4(c * smoothstep(.42, .95, l), 1.); }', { A: { value: acc.texture }, px: { value: new THREE.Vector2(1 / W, 1 / H) } });
const mBlur = mat('uniform sampler2D A; uniform vec2 d; void main() { vec3 c = vec3(0.); float s = 0.; for (int i = -24; i <= 24; i++) { float w = exp(-float(i * i) / 190.); c += texture2D(A, u + d * float(i)).rgb * w; s += w; } gl_FragColor = vec4(c / s, 1.); }', { A: { value: null }, d: { value: new THREE.Vector2() } });
// beams: what is bright in the sky, pulled away from the sun, so the giant, the rider and the banner cut them
const mRay = mat('uniform sampler2D A; uniform vec2 sun; uniform float asp; float h(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); } void main() { vec2 d = (sun - u) * .72 / 96., q = u + d * h(gl_FragCoord.xy); float s = 0., w = 1.; for (int i = 0; i < 96; i++) { vec3 c = texture2D(A, clamp(q, .001, .999)).rgb; float r = length((q - sun) * vec2(asp, 1.)); s += smoothstep(.30, .80, dot(c, vec3(.3, .6, .1))) * w * smoothstep(.55, .05, r); w *= .982; q += d; } gl_FragColor = vec4(vec3(s / 46.), 1.); }', { A: { value: acc.texture }, sun: { value: new THREE.Vector2() }, asp: { value: W / H } });
const mGrade = mat(`uniform sampler2D A, B, C; uniform vec2 px; uniform float expo; float h(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); }
  vec3 film(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
  void main() { vec3 a = texture2D(A, u).rgb, n = (texture2D(A, u + vec2(px.x, 0.)).rgb + texture2D(A, u - vec2(px.x, 0.)).rgb + texture2D(A, u + vec2(0., px.y)).rgb + texture2D(A, u - vec2(0., px.y)).rgb) * .25; a = max(vec3(0.), a + (a - n) * .26);
    vec3 c = a + texture2D(B, u).rgb * vec3(.42, .34, .24) + texture2D(C, u).r * vec3(.34, .235, .115);
    float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, 1.16); { float gr = clamp((c.g - max(c.r * .82, c.b)) * 4., 0., 1.); c = mix(c, vec3(c.r * 1.02, c.g * .86, c.b * 1.12), gr); }   // olive and straw, never lime
    c *= mix(vec3(.90, .99, 1.10), vec3(1.09, 1., .87), smoothstep(.03, .45, l));   // cool shade, warm light
    c = film(c * expo); vec2 v = (u - .5) * vec2(1.05, 1.); c *= 1. - .42 * smoothstep(.30, .82, length(v)); c = pow(c, vec3(1. / 2.2)); c += (h(gl_FragCoord.xy) - .5) / 255.; gl_FragColor = vec4(c, 1.); }`, { A: { value: acc.texture }, B: { value: b1.texture }, C: { value: ray.texture }, px: { value: new THREE.Vector2(1 / W, 1 / H) }, expo: { value: +(q.get('expo') || .86) } });
const mShow = mat('uniform sampler2D A; void main() { gl_FragColor = texture2D(A, u); }', { A: { value: out.texture } });
const buf = new Uint8Array(W * H * 4); let at = -1;
// the shutter is open for 45% of a frame
me.kare = (k, warm = 0) => {
  if (at < 0) { me.move(T0 - 3); for (let i = -180; i < k; i++) { for (let j = 0; j < SUB; j++) me.move(.45 / FPS / SUB); me.move(.55 / FPS); } at = k; }
  const step = .45 / FPS / SUB; R.autoClear = false; R.setRenderTarget(acc); R.setClearColor(0, 1); R.clear();
  for (let i = 0; i < SUB; i++) { R.setRenderTarget(null); me.draw(step); R.copyFramebufferToTexture(new THREE.Vector2(0, 0), shot); pass(mAdd, acc); }
  me.move(.55 / FPS); at++;
  pass(mBright, b1); for (let i = 1; i < 3; i++) { mBlur.uniforms.A.value = b1.texture; mBlur.uniforms.d.value.set(i / (W >> 2), 0); pass(mBlur, b2); mBlur.uniforms.A.value = b2.texture; mBlur.uniforms.d.value.set(0, i / (H >> 2)); pass(mBlur, b1); }
  mRay.uniforms.sun.value.set(...me.sunAt); pass(mRay, ray); pass(mGrade, out);
  R.readRenderTargetPixels(out, 0, 0, W, H, buf); return buf;
};
me.gpu = () => { const e = gl.getExtension('WEBGL_debug_renderer_info'); return gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER); };
me.jpg = async (k, q = .92) => { const b = me.kare(k), c = new OffscreenCanvas(W, H), g = c.getContext('2d'), d = g.createImageData(W, H); for (let y = 0; y < H; y++) d.data.set(b.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); g.putImageData(d, 0, 0); const bl = await c.convertToBlob({ type: 'image/jpeg', quality: q }); return btoa([...new Uint8Array(await bl.arrayBuffer())].map((x) => String.fromCharCode(x)).join('')); };
me.go = (t, bak) => { me.bak = bak; return me.git(t); };
me.git = (t) => { at = -1; me.st.t = 0; me.st.travel = 0; me.st.gait = 0; return me.jpg(Math.round(t * FPS)); };
// how many frames make one round (the stones, tents and birches stand where they stood)
me.tur = () => { me.st.t = me.st.travel = me.st.gait = 0; at = -1; me.move(T0 - 3); let a, k = -180; for (; k < 3000; k++) { if (k === 0) a = [me.st.travel, me.st.gait]; me.move(1 / FPS); if (a && me.st.travel - a[0] >= 138) break; } return [k + 1, me.st.travel - a[0], me.st.gait - a[1]]; };
me.gonder = async (a, b) => { for (let k = a; k < b; k++) { const r = await fetch('/kare', { method: 'POST', body: me.kare(k) }); if (!r.ok) throw new Error('kare ' + k); } return b; };
me.hazir = true;
