// Ötüken - the small map of the "Yeni Oyun" screen painted like a photograph from high above (owner 2026-12-24: "bir tık daha
// gerçekçi ... çok çizgi gibi duruyor"): the tiles of the real map are turned into soft masks, and one full-screen shader pass
// paints winding shores, deep and shallow water, single tree crowns with their shadows, rock faces and grass out of them. One
// pass per picture on a canvas of its own, which gives its context back when nothing was painted for a while.
const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
const FRAG = `precision highp float;
uniform sampler2D A, B; uniform float N, R;                    // A: water, rock, wood, light · B: depth of the water, rock height, bare earth, dark grass
uniform vec3 g1, g2, g3, sand, shal, deep, earth, rock, leafA, leafB, pine; uniform float snow;
float h1(vec2 p) { p = fract(p * vec2(.1031, .11369)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 17.17); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5; } return s; }
float rid(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * (1. - abs(2. * vn(p) - 1.)); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= .5; } return s; }
vec4 ta(vec2 t) { return texture2D(A, t / N); }
vec4 tb(vec2 t) { return texture2D(B, t / N); }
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
float hgt(vec2 t) {                                              // the lie of the land: hills and rock (tiles high)
  vec2 w = wrp(t); vec4 a = ta(w), b = tb(w); float k = smoothstep(.3, .75, a.g);
  return k * (1.1 + 3.4 * b.g) * (.45 + .9 * rid(t * .22)) + (1. - a.r) * .7 * fb(t * .16) - a.r * .5;
}
void main() {
  vec2 t = vec2(gl_FragCoord.x, R - gl_FragCoord.y) / R * N, w = wrp(t); vec4 a = ta(w), b = tb(w);
  float fine = fb(t * 2.3), big = fb(t * .11 + 4.), pat = fb(t * .5 + 11.);
  float e = .35, H = hgt(t); vec3 n = normalize(vec3(H - hgt(t + vec2(e, 0.)), 0., H - hgt(t + vec2(0., e))) / e + vec3(0., 1., 0.));
  vec3 L = normalize(vec3(-.62, .62, -.48));
  // ground: three greens in large and small patches, bare earth between them
  vec3 c = mix(g1, g2, smoothstep(.36, .62, big)); c = mix(c, g3, smoothstep(.46, .66, pat) * .7); c = mix(c, mix(g1, pine, .35), b.a * .5);
  c = mix(c, earth, clamp(smoothstep(.55, .75, fb(t * .33 + 21.)) * .38 + b.b * .8, 0., .85)); c *= .80 + .42 * fine;
  // the rock: layered, dark in its clefts, light on the edges, snow on the heights of a cold country
  float rk = smoothstep(.34, .62, a.g + (fine - .5) * .3), st = rid(t * .75 + vec2(0., H * .6));
  vec3 rc = rock * (.52 + .85 * st) * (.85 + .3 * fine); rc = mix(rc, vec3(.93, .95, .98), smoothstep(.35, .75, b.g + (fine - .5) * .5 + snow * .5) * smoothstep(.55, .9, n.y) * (.45 + .55 * snow));
  c = mix(c, rc, rk);
  float dif = clamp(dot(n, L), 0., 1.), sh = 1.;
  for (int i = 1; i <= 7; i++) { float d = float(i) * .8; sh = min(sh, 1. - clamp((hgt(t + normalize(L.xz) * d) - H - d * .85) * 1.6, 0., 1.)); }
  c *= (.42 + .95 * dif * mix(.45, 1., sh)) * (1. + (a.a - .5) * .7);
  // woods: the shadow falls to the south-east, then the crowns themselves
  float wet = a.r + (fine - .5) * .16; vec3 sd = wood(t + L.xz * .55), tr = wood(t);
  if (sd.x > .1 && tr.x < .05) c *= .48;
  if (tr.x > .05) {
    vec2 g = vec2(wood(t + vec2(.12, 0.)).x - wood(t - vec2(.12, 0.)).x, wood(t + vec2(0., .12)).x - wood(t - vec2(0., .12)).x);
    vec3 m = normalize(vec3(-g.x * 1.6, 1., -g.y * 1.6)), lf = tr.y < .45 ? pine : mix(leafA, leafB, fract(tr.y * 7.));
    lf = mix(lf, vec3(.92, .95, .97), snow * .55 * tr.z); c = lf * (.34 + .8 * clamp(dot(m, L), 0., 1.)) * (.72 + .5 * fb(t * 6.));
  }
  // the shore: wet sand, a line of foam, then water that grows deep
  float be = smoothstep(.16, .40, wet); c = mix(c, sand * (.78 + .34 * fine) * (1. - .28 * smoothstep(.36, .5, wet)), be * (1. - rk * .6));
  if (wet > .48) {
    float dp = clamp(b.r * 1.15 + (fb(t * .25 + 3.) - .5) * .35, 0., 1.), wv = fb(t * vec2(1.7, 2.6) + 8.);
    vec3 wa = mix(mix(sand, shal, .78), shal, smoothstep(.0, .16, dp)); wa = mix(wa, deep, smoothstep(.10, .85, dp)); wa *= .86 + .28 * wv; wa += smoothstep(.66, .80, wv) * .07;
    float fo = smoothstep(.50, .53, wet) * (1. - smoothstep(.55, .63, wet)) * smoothstep(.38, .6, fine);
    c = mix(c, wa, smoothstep(.48, .56, wet)); c = mix(c, vec3(.95, .97, .97), fo * .55);
  }
  vec2 u = t / N - .5; c = mix(c, vec3(.62, .72, .80), .05); c *= 1.06 - .45 * dot(u, u);
  c = c * c * (3. - 2. * c) * .35 + c * .65; gl_FragColor = vec4(c, 1.);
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
  const W = soft(wa, N, 1), K = soft(ro, N, 1), T = soft(wo, N, 1), I = soft(li, N, 1), P = soft(soft(dp, N, 3), N, 2), H = soft(rh, N, 2), G = soft(ea, N, 1), O = soft(dk, N, 2);
  const tex = (u, name, a) => {
    const d = new Uint8Array(n * 4); for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) d[i * 4 + j] = Math.max(0, Math.min(255, a[j][i] * 255 + .5));
    gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, S['t' + u] || (S['t' + u] = gl.createTexture())); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.uniform1i(gl.getUniformLocation(pr, name), u);
  };
  tex(0, 'A', [W, K, T, I]); tex(1, 'B', [P, H, G, O]);
  const u3 = (k, v, d = 1) => gl.uniform3f(gl.getUniformLocation(pr, k), v[0] * d, v[1] * d, v[2] * d), u1 = (k, v) => gl.uniform1f(gl.getUniformLocation(pr, k), v), lf = C.leaf || [0x6aa83c], pn = C.pine || [0x2f6b3a];
  u1('N', N); u1('R', cv.width); u1('snow', C.snowy ? 1 : 0);
  u3('g1', vec(C.grass), .92); u3('g2', vec(C.grass2 ?? C.grass), .92); u3('g3', vec(C.grass3 ?? C.grass), .92); u3('sand', vec(C.sand || 0xc9b283)); u3('shal', vec(C.shallow), .95); u3('deep', vec(C.deep), .85);
  u3('earth', vec(C.earth || 0x7a6850)); u3('rock', vec(C.rock || 0x8b8680)); u3('leafA', vec(lf[0])); u3('leafB', vec(lf[1] ?? lf[0])); u3('pine', vec(pn[0]));
  gl.viewport(0, 0, cv.width, cv.height); gl.drawArrays(gl.TRIANGLES, 0, 3); if (gl.getError()) return null;
  const out = document.createElement('canvas'); out.width = out.height = cv.width; out.getContext('2d').drawImage(cv, 0, 0); idle = setTimeout(drop, 20000); return out;
}
