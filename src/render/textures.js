// Aevum - painted detail textures for the procedural models (2026-12-14 trial, "kodla doku": felt, wood, hide, fur,
// kilim, earth). Each kind is a small tileable greyscale canvas painted once at start-up: R = fine detail, G = broad
// mottling. A material gets it through texturize(): the detail is projected from the three world axes (triplanar,
// since the procedural boxes / cylinders have no usable UVs) and MULTIPLIES the material's own colour (mean 0.5 ->
// x1), so the palette stays as it is; the same values also tilt the normal a little (bump) so the sun picks them out.
// On by default since 2026-12-14 (owner, after the A/B trial against a Blender-made model: "kodla yapmak kazandı");
// ?doku=0 turns it off. A look only: nothing here is read by the game.
import * as THREE from 'three';

export const TEX_ON = (() => { try { return !/[?&]doku=0\b/.test(location.search); } catch (e) { return false; } })();

const S = 256;   // texture size (px, tileable)
// a seeded random so every start paints the same textures
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
// periodic value noise on an n x n lattice (tiles over the texture)
function vnoise(n, r) {
  const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = r();
  return (u, v) => {   // u, v in [0, 1)
    const x = u * n, y = v * n, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = g[(y0 % n) * n + (x0 % n)], b = g[(y0 % n) * n + ((x0 + 1) % n)], c = g[((y0 + 1) % n) * n + (x0 % n)], d = g[((y0 + 1) % n) * n + ((x0 + 1) % n)];
    return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
  };
}
function fbm(r, octs) {   // octs: [[lattice, weight], ...]
  const ns = octs.map(([n, w]) => [vnoise(n, r), w]), tot = octs.reduce((s, o) => s + o[1], 0);
  return (u, v) => { let s = 0; for (const [f, w] of ns) s += f(u, v) * w; return s / tot; };
}
// draw on a canvas with wrap-around (each shape also at the 8 neighbouring offsets, so the texture tiles)
function wrapDraw(cx, fn) { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { cx.save(); cx.translate(ox, oy); fn(cx); cx.restore(); } }

const PAINT = {
  // felt: matted fibres, a few soft stains, faint stitched quilting rows
  felt(cx, r) {
    const n = fbm(r, [[4, 1], [8, .6], [16, .4], [32, .3]]);
    field(cx, (u, v) => 108 + (n(u, v) - .5) * 70);
    for (let i = 0; i < 2600; i++) {
      const x = r() * S, y = r() * S, a = r() * Math.PI, l = 2 + r() * 5, c = r() < .5 ? 'rgba(0,0,0,' : 'rgba(255,255,255,';
      cx.strokeStyle = c + (.05 + r() * .09) + ')'; cx.lineWidth = .7;
      wrapDraw(cx, (k) => { k.beginPath(); k.moveTo(x, y); k.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); k.stroke(); });
    }
    cx.strokeStyle = 'rgba(0,0,0,.16)'; cx.lineWidth = 1; cx.setLineDash([3, 3]);
    for (let y = 32; y < S; y += 64) wrapDraw(cx, (k) => { k.beginPath(); k.moveTo(0, y + Math.sin(y) * 2); k.lineTo(S, y + Math.sin(y) * 2); k.stroke(); });
    cx.setLineDash([]);
  },
  // wood: grain running up the texture, plank seams, a few knots
  wood(cx, r) {
    const n = fbm(r, [[4, 1], [16, .35]]), w = vnoise(8, r);
    field(cx, (u, v) => { const g = Math.sin((u * 26 + w(u * .5, v) * 3.2) * Math.PI); return 116 + g * 16 + (n(u, v) - .5) * 50; });
    cx.fillStyle = 'rgba(0,0,0,.42)';
    for (let x = 0; x < S; x += 64) cx.fillRect(x, 0, 2, S);
    for (let i = 0; i < 5; i++) {
      const x = r() * S, y = r() * S;
      wrapDraw(cx, (k) => { const g = k.createRadialGradient(x, y, 0, x, y, 6); g.addColorStop(0, 'rgba(0,0,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); k.fillStyle = g; k.fillRect(x - 8, y - 12, 16, 24); });
    }
  },
  // hide / leather: mottled patches and fine creases
  hide(cx, r) {
    const n = fbm(r, [[3, 1], [6, .8], [12, .5], [24, .35]]);
    field(cx, (u, v) => 112 + (n(u, v) - .5) * 95);
    cx.strokeStyle = 'rgba(0,0,0,.14)'; cx.lineWidth = .8;
    for (let i = 0; i < 160; i++) {
      const x = r() * S, y = r() * S, a = r() * Math.PI * 2, l = 4 + r() * 12;
      wrapDraw(cx, (k) => { k.beginPath(); k.moveTo(x, y); k.quadraticCurveTo(x + Math.cos(a + .6) * l * .5, y + Math.sin(a + .6) * l * .5, x + Math.cos(a) * l, y + Math.sin(a) * l); k.stroke(); });
    }
  },
  // fur: dense short strands, mostly one way
  fur(cx, r) {
    const n = fbm(r, [[4, 1], [8, .5]]);
    field(cx, (u, v) => 100 + (n(u, v) - .5) * 60);
    for (let i = 0; i < 5000; i++) {
      const x = r() * S, y = r() * S, a = Math.PI / 2 + (r() - .5) * .7, l = 3 + r() * 6, c = r() < .55 ? 'rgba(0,0,0,' : 'rgba(255,255,255,';
      cx.strokeStyle = c + (.08 + r() * .12) + ')'; cx.lineWidth = .8;
      wrapDraw(cx, (k) => { k.beginPath(); k.moveTo(x, y); k.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); k.stroke(); });
    }
  },
  // kilim: woven rows of stepped diamonds
  rug(cx, r) {
    field(cx, () => 128);
    const c = 32;
    for (let j = 0; j < S / c; j++) for (let i = 0; i < S / c; i++) {
      const x = i * c + c / 2, y = j * c + c / 2;
      cx.fillStyle = (i + j) & 1 ? 'rgba(0,0,0,.34)' : 'rgba(255,255,255,.3)';
      cx.beginPath(); cx.moveTo(x, y - 12); cx.lineTo(x + 12, y); cx.lineTo(x, y + 12); cx.lineTo(x - 12, y); cx.closePath(); cx.fill();
      cx.fillStyle = 'rgba(0,0,0,.25)'; cx.fillRect(x - 3, y - 3, 6, 6);
    }
    cx.fillStyle = 'rgba(0,0,0,.12)'; for (let y = 0; y < S; y += 2) cx.fillRect(0, y, S, 1);   // the weft
  },
  // kerege: the yurt's wooden lattice wall, light willow slats crossing on the diagonal over dark gaps (Bozkurt Age:
  // the lower felt is rolled up and the lattice shows)
  lattice(cx, r) {
    const n = fbm(r, [[8, 1], [32, .4]]);
    field(cx, (u, v) => 46 + (n(u, v) - .5) * 20);
    cx.lineCap = 'round';
    for (const dir of [1, -1]) for (let i = -S; i < 2 * S; i += 32) {
      cx.strokeStyle = 'rgb(' + (176 + (i & 15)) + ',' + (176 + (i & 15)) + ',' + (176 + (i & 15)) + ')'; cx.lineWidth = 7;
      wrapDraw(cx, (k) => { k.beginPath(); k.moveTo(i, 0); k.lineTo(i + dir * S, S); k.stroke(); });
    }
    cx.fillStyle = 'rgba(0,0,0,.55)';   // the leather knots where the slats cross
    for (let y = 0; y < S; y += 16) for (let x = 0; x < S; x += 16) if ((x + y) % 32 === 0) wrapDraw(cx, (k) => k.fillRect(x - 3, y - 3, 6, 6));
  },
  // flagstones: irregular paving slabs with dark joints (the yards from the Ergenekon Age on)
  flag(cx, r) {
    const n = fbm(r, [[6, 1], [24, .5]]);
    field(cx, (u, v) => 128 + (n(u, v) - .5) * 50);
    cx.strokeStyle = 'rgba(0,0,0,.6)'; cx.lineWidth = 3;
    for (let row = 0, y = 0; row < 5; row++, y += 51.2) {   // rows of slabs, each row its own joints
      wrapDraw(cx, (k) => { k.beginPath(); k.moveTo(0, y); k.lineTo(S, y + (row & 1 ? 2 : -2)); k.stroke(); });
      let x = r() * 40;
      while (x < S + 40) { const xx = x, dx = (r() - .5) * 8; wrapDraw(cx, (k) => { k.beginPath(); k.moveTo(xx, y); k.lineTo(xx + dx, y + 51.2); k.stroke(); }); x += 40 + r() * 50; }
    }
    for (let i = 0; i < 40; i++) { const x = r() * S, y = r() * S, lt = r() < .5, w = 10 + r() * 20, h = 6 + r() * 10; wrapDraw(cx, (k) => { k.fillStyle = lt ? 'rgba(255,255,255,.15)' : 'rgba(0,0,0,.15)'; k.fillRect(x, y, w, h); }); }
  },
  // ashlar: cut stone blocks in running bond (the Gök Tengri Age's stone walls)
  ashlar(cx, r) {
    const n = fbm(r, [[8, 1], [32, .5]]);
    field(cx, (u, v) => 132 + (n(u, v) - .5) * 40);
    const bh = 32;
    for (let row = 0; row < S / bh; row++) {
      const off = row & 1 ? 32 : 0;
      for (let x = off - 64; x < S; x += 64) {
        const t = (r() - .5) * 40;
        cx.fillStyle = t > 0 ? 'rgba(255,255,255,' + (t / 160) + ')' : 'rgba(0,0,0,' + (-t / 160) + ')';
        wrapDraw(cx, (k) => k.fillRect(x + 2, row * bh + 2, 60, bh - 4));
        cx.fillStyle = 'rgba(0,0,0,.55)'; wrapDraw(cx, (k) => k.fillRect(x, row * bh, 3, bh));
      }
      cx.fillStyle = 'rgba(0,0,0,.55)'; cx.fillRect(0, row * bh, S, 3);
    }
  },
  // çini: glazed square tiles, each a little different, pale grout, a small star in every fourth (Gök Tengri domes)
  tile(cx, r) {
    field(cx, () => 150);
    const t = 32;
    for (let y = 0; y < S; y += t) for (let x = 0; x < S; x += t) {
      const v = 120 + r() * 60 | 0;
      cx.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; cx.fillRect(x + 2, y + 2, t - 4, t - 4);
      cx.fillStyle = 'rgba(255,255,255,.35)'; cx.fillRect(x + 4, y + 4, t - 14, 3);   // the glaze's glint
      if (((x + y) / t) % 4 === 0) { cx.fillStyle = 'rgba(255,255,255,.45)'; cx.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i & 1 ? 3 : 8; cx.lineTo(x + t / 2 + Math.cos(a) * rr, y + t / 2 + Math.sin(a) * rr); } cx.fill(); }
    }
    cx.fillStyle = 'rgba(255,255,255,.55)';
    for (let i = 0; i < S; i += t) { cx.fillRect(0, i, S, 2); cx.fillRect(i, 0, 2, S); }   // the grout
  },
  // rock: rough stone, cracks and lichen-dark speckles (stone heaps, boulders, balbals, rammed stone)
  rock(cx, r) {
    // (owner 2026-12-14: "fazlasıyla karışık" with 26 black cracks and 300 specks) now broad calm patches and a few
    // long, faint veins: it reads as stone from the game camera without scribbles
    const n = fbm(r, [[2, 1], [4, .7], [8, .35]]);
    field(cx, (u, v) => 124 + (n(u, v) - .5) * 70);
    cx.strokeStyle = 'rgba(0,0,0,.16)'; cx.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) {   // veins: a few long gentle curves
      let x = r() * S, y = r() * S, a = r() * Math.PI * 2; const pts = [[x, y]];
      for (let k = 0; k < 8; k++) { a += (r() - .5) * .5; x += Math.cos(a) * 14; y += Math.sin(a) * 14; pts.push([x, y]); }
      wrapDraw(cx, (k) => { k.beginPath(); k.moveTo(pts[0][0], pts[0][1]); for (const p of pts) k.lineTo(p[0], p[1]); k.stroke(); });
    }
  },
  // cloth: a fine plain weave under soft folds (the people: drawn in the body's own space, see texturize space)
  cloth(cx, r) {
    const n = fbm(r, [[4, 1], [8, .5]]);
    field(cx, (u, v) => 122 + (n(u, v) - .5) * 60);
    cx.fillStyle = 'rgba(0,0,0,.13)';
    for (let i = 0; i < S; i += 4) { cx.fillRect(0, i, S, 1.5); cx.fillRect(i, 0, 1.5, S); }
  },
  // grass: the ground seen from above, short blades in tufts over soft patches (no dots: owner 2026-12-11)
  grass(cx, r) {
    // (owner 2026-12-14: "abartı doku") soft, broad patches only; the few tufts are faint and light, never dark streaks
    const n = fbm(r, [[2, 1], [4, .6], [8, .25]]);
    field(cx, (u, v) => 124 + (n(u, v) - .5) * 40);
    for (let i = 0; i < 70; i++) {   // tufts
      const tx = r() * S, ty = r() * S, k = 4 + (r() * 4 | 0);
      for (let j = 0; j < k; j++) {
        const x = tx + (r() - .5) * 8, y = ty + (r() - .5) * 8, a = -Math.PI / 2 + (r() - .5) * 1.1, l = 3 + r() * 4;
        cx.strokeStyle = 'rgba(255,255,255,' + (.05 + r() * .06) + ')'; cx.lineWidth = 1.1;
        wrapDraw(cx, (q) => { q.beginPath(); q.moveTo(x, y); q.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); q.stroke(); });
      }
    }
  },
  // earth: soft lumps and scattered pebbles
  earth(cx, r) {
    // (owner 2026-12-14: the 220 dark pebbles read as noise) soft lumps and a few faint, larger stones
    const n = fbm(r, [[3, 1], [6, .6], [12, .3]]);
    field(cx, (u, v) => 118 + (n(u, v) - .5) * 60);
    for (let i = 0; i < 40; i++) {
      const x = r() * S, y = r() * S, s = 2 + r() * 3, lt = r() < .5, rot = r() * 3;
      wrapDraw(cx, (k) => { k.fillStyle = lt ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.12)'; k.beginPath(); k.ellipse(x, y, s, s * .7, rot, 0, Math.PI * 2); k.fill(); });
    }
  },
};
let _cx = null;
function field(cx, f) {   // fill R with f(u, v) (0..255); G (broad mottling) is filled by makeTex
  const im = cx.getImageData(0, 0, S, S), d = im.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = (y * S + x) * 4, val = Math.max(0, Math.min(255, f(x / S, y / S))); d[o] = d[o + 1] = d[o + 2] = val; d[o + 3] = 255; }
  cx.putImageData(im, 0, 0);
}
const TEX = new Map();
function makeTex(kind) {
  let t = TEX.get(kind);
  if (t) return t;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const cx = cv.getContext('2d', { willReadFrequently: true }); _cx = cx;
  const r = rng(0x9e3779b1 ^ kind.length * 7919 ^ kind.charCodeAt(0) * 131);
  PAINT[kind](cx, r);
  // G: broad mottling (sampled at a sixth of the detail's scale), B unused
  const m = fbm(r, [[3, 1], [6, .5]]), im = cx.getImageData(0, 0, S, S), d = im.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = (y * S + x) * 4; d[o + 1] = Math.max(0, Math.min(255, 128 + (m(x / S, y / S) - .5) * 150)); d[o + 2] = 128; }
  cx.putImageData(im, 0, 0);
  t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace;
  TEX.set(kind, t);
  return t;
}

// texturize(material, kind, { scale: texture repeats per world unit, str: detail strength 0..1, mot: broad mottling
// strength, bump: normal tilt, space: 'object' }). Chains any onBeforeCompile the material already has.
// space 'object': projected in the mesh's own space (before its instance / model matrix), so the pattern rides along
// with something that moves (the people) instead of sliding over it as it walks through a world-space one.
export function texturize(mat, kind, o = {}) {
  if (!TEX_ON || !mat || mat.userData.tex) return mat;
  mat.userData.tex = kind;
  const U = { uTpTex: { value: makeTex(kind) }, uTpScale: { value: o.scale || 1.4 }, uTpStr: { value: o.str ?? .55 }, uTpMot: { value: o.mot ?? .3 }, uTpBump: { value: o.bump ?? .9 } };
  mat.userData.tpU = U;   // (live tuning from the console: material.userData.tpU.uTpStr.value = ...)
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey && mat.customProgramCacheKey.call(mat);
  mat.onBeforeCompile = (sh, rr) => {
    if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev.call(mat, sh, rr);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vTpP;\nvarying vec3 vTpN;\n' + sh.vertexShader.replace('#include <project_vertex>', o.space === 'object'
      ? `#include <project_vertex>
      vTpP = transformed; vTpN = objectNormal;`
      : `#include <project_vertex>
      { vec4 tpW = vec4(transformed, 1.0); vec3 tpN = objectNormal;
        #ifdef USE_INSTANCING
        tpW = instanceMatrix * tpW; tpN = mat3(instanceMatrix) * tpN;
        #endif
        tpW = modelMatrix * tpW; vTpP = tpW.xyz; vTpN = mat3(modelMatrix) * tpN; }`);
    sh.fragmentShader = 'uniform sampler2D uTpTex;\nuniform float uTpScale;\nuniform float uTpStr;\nuniform float uTpMot;\nuniform float uTpBump;\nvarying vec3 vTpP;\nvarying vec3 vTpN;\n' +
      sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 tpB = abs(normalize(vTpN)); tpB = pow(tpB, vec3(4.0)); tpB /= (tpB.x + tpB.y + tpB.z + 1e-5);
      vec3 tpP = vTpP * uTpScale;
      vec2 tpA = texture2D(uTpTex, tpP.zy).rg * tpB.x + texture2D(uTpTex, tpP.xz).rg * tpB.y + texture2D(uTpTex, tpP.xy).rg * tpB.z;
      vec3 tpQ = tpP / 6.0;
      float tpM = texture2D(uTpTex, tpQ.zy).g * tpB.x + texture2D(uTpTex, tpQ.xz).g * tpB.y + texture2D(uTpTex, tpQ.xy).g * tpB.z;
      float tpD = tpA.r;
      diffuseColor.rgb *= mix(1.0, tpD * 2.0, uTpStr) * mix(1.0, tpM * 2.0, uTpMot);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float hx = dFdx(tpD), hy = dFdy(tpD);
        vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
        vec3 gr = sign(det) * (hx * r1 + hy * r2); normal = normalize(abs(det) * normal - uTpBump * gr); }`);
  };
  mat.customProgramCacheKey = () => (prevKey || '') + '|tp:' + kind + (o.space === 'object' ? ':o' : '');
  mat.needsUpdate = true;
  return mat;
}
