// Ötüken - the small map of the "Yeni Oyun" screen painted like a photograph from high above (owner 2026-12-24: "bir tık daha
// gerçekçi ... çok çizgi gibi duruyor"): the tiles of the real map are turned into soft masks, and one full-screen shader pass
// paints winding shores, deep and shallow water, single tree crowns with their shadows, rock faces and grass out of them. One
// pass per picture on a canvas of its own, which gives its context back when nothing was painted for a while.
const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
const FRAG = `precision highp float;
uniform sampler2D A, B, C; uniform float N, R;                    // A: water, rock, wood, light · B: depth of the water, rock height, bare earth, dark grass
uniform vec3 g1, g2, g3, sand, shal, deep, earth, rock, leafA, leafB, pine; uniform float snow;
float h1(vec2 p) { p = fract(p * vec2(.1031, .11369)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 17.17); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5; } return s; }
float rid(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * (1. - abs(2. * vn(p) - 1.)); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= .5; } return s; }
vec4 ta(vec2 t) { return texture2D(A, t / N); }
vec4 tb(vec2 t) { return texture2D(B, t / N); }
vec4 tc(vec2 t) { return texture2D(C, t / N); }                // C: how far inside the rock, how far out at sea
vec2 wrp(vec2 t) { return t + (vec2(fb(t * .55), fb(t * .55 + 31.7)) - .48) * 2.6; }
// a wood seen from above: round crowns of three sizes. -> height of the crown, its random number, how near its middle
vec3 wood(vec2 t) {
  vec3 o = vec3(0.); vec2 q = t * 1.15, i = floor(q);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = i + vec2(x, y); float r = h1(c + 5.2); vec2 m = c + .5 + (vec2(h1(c + 1.7), h1(c + 9.1)) - .5) * .8;
    float d = ta(wrp(m / 1.15)).b; if (d < .22 + .3 * r) continue;
    float s = .52 + .34 * h1(c + 3.3), k = length(q - m) / s; if (k > 1.) continue;
    float z = sqrt(1. - k * k) * (.75 + .5 * r); if (z > o.x) o = vec3(z, r, 1. - k);
  }
  return o;
}
// the lie of the land (tiles high): rolling hills, mountains with a crest and spurs that run down into the plain, the sea bed
float mnt(vec2 w, vec4 a, vec4 c) { float in_ = smoothstep(.22, .95, c.r); return smoothstep(.10, .62, a.g * .55 + c.r * .6) * (.3 + 3.6 * in_ * in_ * (.30 + 1.0 * rid(w * .15 + 2.)) + .9 * in_ * (rid(w * .42) - .45)); }
float hgt(vec2 t) { vec2 w = wrp(t); vec4 a = ta(w), c = tc(w); return mnt(w, a, c) + (1. - a.r) * (1.5 * fb(t * .085 + 40.) + .35 * fb(t * .5)) - a.r * .5; }
void main() {
  vec2 t = vec2(gl_FragCoord.x, R - gl_FragCoord.y) / R * N, w = wrp(t); vec4 a = ta(w), b = tb(w), cw = tc(w);
  float fine = fb(t * 2.3), big = fb(t * .075 + 4.), pat = fb(t * .34 + 11.), grain = fb(t * 7. + 3.);
  float e = .3, H = hgt(t); vec3 n = normalize(vec3(H - hgt(t + vec2(e, 0.)), 0., H - hgt(t + vec2(0., e))) / e + vec3(0., 1., 0.));
  vec3 L = normalize(vec3(-.62, .60, -.50)), sun = vec3(1.10, 1.02, .86), sky = vec3(.46, .56, .70);
  // ground: rich low meadows, dry high ones, flowers and worn earth
  vec3 lush = g1 * vec3(.80, .90, .74), dry = mix(g2, earth, .34) * vec3(1.16, 1.10, .92);
  vec3 c = mix(lush, g2, smoothstep(.34, .60, big)); c = mix(c, dry, smoothstep(.52, .74, big + (pat - .5) * .35) * .75); c = mix(c, g3, smoothstep(.50, .68, pat) * .55); c = mix(c, mix(g1, pine, .45), b.a * .5);
  c = mix(c, lush * .92, smoothstep(.02, .5, cw.g) * (1. - a.r) * .55);                             // greener towards the water
  c = mix(c, earth, clamp(smoothstep(.60, .80, fb(t * .27 + 21.)) * .34 + b.b * .85, 0., .88)); c *= .72 + .36 * fine + .22 * grain;
  float fl = h1(floor(t * 5.)); if (fl > .985 && pat > .52 && b.b < .2 && snow < .5) c = mix(c, fl > .993 ? vec3(.95, .88, .55) : vec3(.93, .90, .92), .5);
  // the mountains: brown at the foot, grey bands above, grass on the ledges, snow only near the crest (all over in a cold country)
  float rk = smoothstep(.26, .56, a.g * .6 + cw.r * .55 + (fine - .5) * .34), top = (H - 1.) / 4.9, st = fb(t * vec2(.8, 1.3) + vec2(0., H * 1.6));
  vec3 rc = mix(mix(earth, rock, .35) * .74, rock * vec3(.88, .84, .78), smoothstep(.05, .60, top)) * (.52 + .78 * st) * (.84 + .32 * fine);
  rc = mix(rc, c * .9, smoothstep(.80, .95, n.y + (fine - .5) * .2) * (1. - smoothstep(.3, .6, top)) * .75);
  rc = mix(rc, vec3(.93, .95, .99), smoothstep(.80, .90, top + (fine - .5) * .30 + (n.y - .7) * .12 + snow * .5) * .9); c = mix(c, rc, rk);
  // light: a warm low sun, long soft shadows, blue sky in the shade, slow clouds
  float dif = clamp(dot(n, L), 0., 1.), sh = 1., ao = clamp(1. - (cw.r - a.g * .6) * .35 * (1. - rk), .7, 1.);
  for (int i = 1; i <= 9; i++) { float d = float(i) * .75; sh = min(sh, 1. - clamp((hgt(t + normalize(L.xz) * d) - H - d * .78) * 1.1, 0., 1.)); }
  float cl = 1. - .22 * smoothstep(.54, .70, fb(t * .045 + 60.));
  vec3 li = sky * .62 * ao + sun * 1.24 * dif * mix(.18, 1., sh) * cl; c *= li * (1. + (a.a - .5) * .5);
  // woods: the shadow falls to the south-east, then the crowns themselves
  float wet = a.r + (fine - .5) * .13 * smoothstep(.45, .9, cw.g + .25); vec3 sd = wood(t + L.xz * .7), sd2 = wood(t + L.xz * .35), tr = wood(t);
  if (tr.x < .05) c *= 1. - .55 * smoothstep(.05, .4, max(sd.x, sd2.x));
  if (tr.x > .05) {
    vec2 g = vec2(wood(t + vec2(.12, 0.)).x - wood(t - vec2(.12, 0.)).x, wood(t + vec2(0., .12)).x - wood(t - vec2(0., .12)).x);
    vec3 m = normalize(vec3(-g.x * 1.5, 1., -g.y * 1.5)), lf = tr.y < .42 ? pine * 1.08 : mix(leafA, leafB, fract(tr.y * 7.));
    lf = mix(lf, vec3(.92, .95, .97), snow * .55 * tr.z); c = lf * (sky * .42 + sun * 1.08 * clamp(dot(m, L), 0., 1.) * cl) * (.62 + .72 * fb(t * 6.5)) * (.72 + .38 * tr.z);
  }
  // the shore: dry sand, wet sand, two lines of foam; the water grows deep slowly, with a shelf, streaks of current and a glitter
  float be = smoothstep(.10, .36, wet + smoothstep(.2, .5, cw.g) * .05); c = mix(c, sand * (.80 + .30 * fine + .14 * grain) * mix(1.08, .72, smoothstep(.34, .5, wet)), be * (1. - rk * .55));
  if (wet > .46) {
    float far = clamp((cw.g - .42) * 1.75, 0., 1.), dp = clamp(b.r * .62 + far * .55 + (fb(t * .16 + 3.) - .5) * .42, 0., 1.), wv = fb(t * vec2(1.4, 2.9) + 8.), sw = rid(t * vec2(.10, .16) + vec2(fb(t * .12) * 1.6, 0.));
    vec3 tq = shal * vec3(.95, 1.06, 1.02), wa = mix(mix(sand, tq, .62), tq, smoothstep(.0, .14, dp)); wa = mix(wa, mix(tq, deep, .55), smoothstep(.12, .42, dp)); wa = mix(wa, deep * vec3(1.05, 1.18, 1.10), smoothstep(.40, .92, dp));
    wa *= .80 + .26 * wv + .18 * sw; wa += vec3(.55, .70, .74) * smoothstep(.62, .80, wv) * .10 + vec3(1., .96, .84) * step(.9955, h1(floor(t * 6.))) * .28 * far; wa *= mix(1., cl, .8);
    float r1 = smoothstep(.49, .52, wet) * (1. - smoothstep(.54, .61, wet)) * smoothstep(.36, .56, fine), r2 = smoothstep(.70, .73, wet) * (1. - smoothstep(.75, .80, wet)) * smoothstep(.52, .66, fb(t * 1.2 + 5.));
    c = mix(c, wa, smoothstep(.46, .54, wet)); c = mix(c, vec3(.96, .98, .97), clamp(r1 * .72 + r2 * .30, 0., 1.));
  }
  vec2 u = t / N - .5; c *= 1.10 - .62 * dot(u, u); c = max(c, 0.); c = c / (1. + c * .16) * 1.10;                // (soft shoulder, then a little more colour)
  float gy = dot(c, vec3(.3, .58, .12)); c = mix(vec3(gy), c, .97); c = clamp(c, 0., 1.); c = mix(c, c * c * (3. - 2. * c), .45); gl_FragColor = vec4(c, 1.);
}`;
let S = null, idle = 0;
function start(R) {
  const cv = document.createElement('canvas'); cv.width = cv.height = R;
  const gl = cv.getContext('webgl', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true, powerPreference: 'low-power' }); if (!gl) return null;
  const pr = gl.createProgram();
  for (const [k, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('[map preview]', gl.getShaderInfoLog(s)); return null; } gl.attachShader(pr, s); }
  gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null; gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  return { cv, gl, pr, R };
}
const drop = () => { S?.gl.getExtension('WEBGL_lose_context')?.loseContext(); S = null; };
// one soft pass of a mask, along x and then along z
function soft(m, N, r) {
  const o = new Float32Array(N * N), q = new Float32Array(N * N), k = 1 / (2 * r + 1), cl = (v) => (v < 0 ? 0 : v >= N ? N - 1 : v);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { let s = 0; for (let i = -r; i <= r; i++) s += m[z * N + cl(x + i)]; q[z * N + x] = s * k; }
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { let s = 0; for (let i = -r; i <= r; i++) s += q[cl(z + i) * N + x]; o[z * N + x] = s * k; }
  return o;
}
const vec = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
// D: { N, bytes } in the format of map-preview-data.js; C: the climate (CLIMATES in renderer.js) -> a canvas of R x R
export function paintRelief(D, C, R = 768) {
  clearTimeout(idle); if (S && S.gl.isContextLost()) S = null; if (!S) S = start(R); if (!S) return null;
  const { gl, pr, cv } = S, N = D.N, n = N * N, f = () => new Float32Array(n), wa = f(), ro = f(), wo = f(), li = f(), dp = f(), rh = f(), ea = f(), dk = f();
  for (let i = 0; i < n; i++) {
    const b = D.bytes[i]; if (b >= 128) { wo[i] = 1; li[i] = .5; continue; }
    const t = b >> 4, lv = (b & 15) / 15; li[i] = t === 5 || t === 3 || t === 4 ? .5 : lv;
    if (t === 3 || t === 4) { wa[i] = 1; dp[i] = t === 4 ? 1 : .22; } else if (t === 5) { ro[i] = 1; rh[i] = lv; } else if (t === 1) ea[i] = 1; else if (t === 6) dk[i] = 1; else if (t === 2) ea[i] = .35;
  }
  const W = soft(wa, N, 1).map((v, i) => Math.max(v, wa[i] * .74)), K = soft(ro, N, 1), T = soft(wo, N, 1), I = soft(li, N, 1), P = soft(soft(dp, N, 3), N, 2), H = soft(rh, N, 2), G = soft(ea, N, 1), O = soft(dk, N, 2);
  const tex = (u, name, a) => {
    const d = new Uint8Array(n * 4); for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) d[i * 4 + j] = Math.max(0, Math.min(255, a[j][i] * 255 + .5));
    gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, S['t' + u] || (S['t' + u] = gl.createTexture())); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.uniform1i(gl.getUniformLocation(pr, name), u);
  };
  tex(0, 'A', [W, K, T, I]); tex(1, 'B', [P, H, G, O]); tex(2, 'C', [soft(soft(ro, N, 2), N, 2), soft(soft(wa, N, 3), N, 3), O, O]);
  const u3 = (k, v, d = 1) => gl.uniform3f(gl.getUniformLocation(pr, k), v[0] * d, v[1] * d, v[2] * d), u1 = (k, v) => gl.uniform1f(gl.getUniformLocation(pr, k), v), lf = C.leaf || [0x6aa83c], pn = C.pine || [0x2f6b3a];
  u1('N', N); u1('R', cv.width); u1('snow', C.snowy ? 1 : 0);
  u3('g1', vec(C.grass), .92); u3('g2', vec(C.grass2 ?? C.grass), .92); u3('g3', vec(C.grass3 ?? C.grass), .92); u3('sand', vec(C.sand || 0xc9b283)); u3('shal', vec(C.shallow), .95); u3('deep', vec(C.deep), .85);
  u3('earth', vec(C.earth || 0x7a6850)); { const k = vec(C.rock || 0x8b8680), g = Math.min(1, .50 / Math.max(...k)); u3('rock', k, g); } u3('leafA', vec(lf[0])); u3('leafB', vec(lf[1] ?? lf[0])); u3('pine', vec(pn[0]));
  gl.viewport(0, 0, cv.width, cv.height); gl.drawArrays(gl.TRIANGLES, 0, 3); if (gl.getError()) return null;
  const out = document.createElement('canvas'); out.width = out.height = cv.width; out.getContext('2d').drawImage(cv, 0, 0); idle = setTimeout(drop, 20000); return out;
}
