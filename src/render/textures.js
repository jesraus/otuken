// Ötüken - painted detail textures for the procedural models (2026-12-14 trial, "kodla doku": felt, wood, hide, fur,
// kilim, earth). Each kind is a small tileable greyscale canvas painted once at start-up: R = fine detail, G = broad
// mottling. A material gets it through texturize(): the detail is projected from the three world axes (triplanar,
// since the procedural boxes / cylinders have no usable UVs) and MULTIPLIES the material's own colour (mean 0.5 ->
// x1), so the palette stays as it is; the same values also tilt the normal a little (bump) so the sun picks them out.
// On by default since 2026-12-14 (owner, after the A/B trial against a Blender-made model: "kodla yapmak kazandı");
// ?doku=0 turns it off. A look only: nothing here is read by the game.
import * as THREE from 'three';
import { assetUrls } from '../cdn.js';

export const TEX_ON = (() => { try { return !/[?&]doku=0\b/.test(location.search); } catch (e) { return false; } })();

const S = 256;   // texture size (px, tileable)

// ---------- hand-painted detail (owner 2026-12-14: "Yes, try them", after Gemini's search) ----------
// A few kinds take their detail (R) from a hand-painted tiling texture (CC BY 4.0, beefpuppy "Hand Painted Tiling
// Textures", assets/textures/painted/, LICENSE.txt there) instead of the canvas painted here: only its light and shade,
// normalised to the same mean, so the materials keep their own colours (and the team colour). The painted canvas is
// drawn first and stays if the file does not come. k: repeats per painted repeat; c: contrast. ?el=0 turns it off.
const HAND_ON = (() => { try { return !/[?&]el=0\b/.test(location.search); } catch (e) { return true; } })();
const HAND = { wood: { file: 'planks', k: .55, c: .42 }, bark: { file: 'bark', k: 1, c: .45 },
  earth: { file: 'dirt', k: .55, c: .26 }, flag: { file: 'flagstone', k: .6, c: .34 } };   // (bigger and softer: at 1.1 / .38 the yard read as speckle)
// (owner 2026-12-15: "başka texture pack arayışına girelim. oyun içinde yapmacık durmasın", then "Yes, download"; on
// by default since "New pack (right)", ?yeni2=0 brings back the previous look) CC0 stylized textures (stylizedtextures.com, assets/textures/stylized/, LICENSE.txt there) in the same way, light
// and shade only: the felt becomes patched sheets, the shelter roofs thatch, the cut stone stacked stone, the yards cobbles
export const YENI2 = (() => { try { return !/[?&]yeni2=0\b/.test(location.search); } catch (e) { return true; } })();
if (YENI2) Object.assign(HAND, { felt: { dir: 'stylized', file: 'patched', k: .5, c: .3 }, thatch: { dir: 'stylized', file: 'thatch', k: 1.1, c: .35 },
  ashlar: { dir: 'stylized', file: 'stonewall', k: .4, c: .5 }, flag: { dir: 'stylized', file: 'cobble', k: .5, c: .45 } });
// (2026-12-15) the bump comes from the screen-space change of the detail (dFdx / dFdy, per 2x2 pixel block): it is
// constant over each texel when the texture is magnified (every texel lit as its own little facet) and jumps from block
// to block when it is shrunk, so the surfaces crawl in pixel squares from the game camera: the "yapmacık", technical
// look. SOFT drops that bump (the light and shade of the detail stays, mip-mapped and smooth) and gives the çini, whose
// pattern was mostly bump, a little more colour detail. On with the new pack (off with ?yeni2=0).
const SOFT = YENI2;
const HAND_DONE = new Set(), HAND_U = new Map();   // kinds whose file is in; kind -> its materials' uniforms
function handDetail(kind, tex) {
  const P = HAND[kind];
  if (!HAND_ON || !P || typeof Image === 'undefined') return;
  const img = new Image(); img.crossOrigin = 'anonymous';
  img.onload = () => {
    try {
      const tmp = document.createElement('canvas'); tmp.width = tmp.height = S;
      const tx = tmp.getContext('2d', { willReadFrequently: true }); tx.drawImage(img, 0, 0, S, S);
      const src = tx.getImageData(0, 0, S, S).data, cx = tex.image.getContext('2d', { willReadFrequently: true });
      const im = cx.getImageData(0, 0, S, S), d = im.data, n = S * S, L = new Float32Array(n);
      let sum = 0, sq = 0;
      for (let i = 0; i < n; i++) { const l = .3 * src[i * 4] + .55 * src[i * 4 + 1] + .15 * src[i * 4 + 2]; L[i] = l; sum += l; sq += l * l; }
      const mean = sum / n, sd = Math.max(4, Math.sqrt(Math.max(0, sq / n - mean * mean)));
      for (let i = 0; i < n; i++) d[i * 4] = Math.max(0, Math.min(255, 128 + (L[i] - mean) / sd * 128 * P.c));
      cx.putImageData(im, 0, 0); tex.needsUpdate = true;
      HAND_DONE.add(kind);
      for (const U of HAND_U.get(kind) || []) U.uTpScale.value *= P.k;
    } catch (err) { console.warn('[doku] hand-painted detail failed', kind, err); }
  };
  // (on the live site the first address is the CDN pinned to an asset commit: a file newer than the pin comes from the host)
  const urls = assetUrls('textures/' + (P.dir || 'painted') + '/' + P.file + '.jpg');
  img.onerror = () => { if (urls.length > 1) img.src = urls.splice(0, 1) && urls[0]; else console.warn('[doku] hand-painted texture did not load', kind); };
  img.src = urls[0];
}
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
  // felt: (owner 2026-12-14: "çizdiğin modele doku ekle", the iskele's look) the cover is big overlapping felt sheets,
  // each its own shade, with a soft shadow under each sheet's lower edge, stitching along it and a few broad stains:
  // large enough to read from the game camera, no fine speckle (owner's rule)
  felt(cx, r) {
    const n = fbm(r, [[2, 1], [4, .5], [8, .2]]);
    field(cx, (u, v) => 128 + (n(u, v) - .5) * 46);
    const rows = 3, h = S / rows;
    for (let row = 0; row < rows; row++) {
      const y = row * h; let x = r() * 60;
      while (x < S + 60) {
        const w = 80 + r() * 70, t = (r() - .5) * 2, xx = x;
        cx.fillStyle = t > 0 ? 'rgba(255,255,255,' + (t * .16) + ')' : 'rgba(0,0,0,' + (-t * .16) + ')';
        wrapDraw(cx, (k) => k.fillRect(xx, y, w, h));
        cx.fillStyle = 'rgba(0,0,0,.2)'; wrapDraw(cx, (k) => k.fillRect(xx, y, 2, h));   // the sheet's side edge
        x += w;
      }
      wrapDraw(cx, (k) => {   // the shadow under the sheet above, and its lit rim
        const g = k.createLinearGradient(0, y, 0, y + 12); g.addColorStop(0, 'rgba(0,0,0,.34)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        k.fillStyle = g; k.fillRect(0, y, S, 12); k.fillStyle = 'rgba(255,255,255,.14)'; k.fillRect(0, y - 3, S, 2);
      });
      cx.strokeStyle = 'rgba(0,0,0,.12)'; cx.lineWidth = 1.4; cx.setLineDash([4, 4]);
      wrapDraw(cx, (k) => { k.beginPath(); k.moveTo(0, y - 7); k.lineTo(S, y - 7); k.stroke(); });
      cx.setLineDash([]);
    }
    for (let i = 0; i < 7; i++) {   // broad stains, darker near nothing in particular
      const x = r() * S, y = r() * S, rr = 18 + r() * 30, al = .08 + r() * .1;
      wrapDraw(cx, (k) => { const g = k.createRadialGradient(x, y, 0, x, y, rr); g.addColorStop(0, 'rgba(0,0,0,' + al + ')'); g.addColorStop(1, 'rgba(0,0,0,0)'); k.fillStyle = g; k.fillRect(x - rr, y - rr, rr * 2, rr * 2); });
    }
  },
  // wood: broad planks, each its own shade (light honey to dark brown, like the iskele's), dark seams, soft grain, knots
  wood(cx, r) {
    const n = fbm(r, [[4, 1], [16, .3]]), w = vnoise(8, r);
    field(cx, (u, v) => { const g = Math.sin((u * 20 + w(u * .5, v) * 3.2) * Math.PI); return 128 + g * 10 + (n(u, v) - .5) * 34; });
    const pw = 32;
    for (let x = 0; x < S; x += pw) {
      const t = (r() - .5) * 2;
      cx.fillStyle = t > 0 ? 'rgba(255,255,255,' + (t * .24) + ')' : 'rgba(0,0,0,' + (-t * .28) + ')';
      cx.fillRect(x, 0, pw, S);
      cx.fillStyle = 'rgba(0,0,0,.48)'; cx.fillRect(x, 0, 2.5, S);
      cx.fillStyle = 'rgba(255,255,255,.12)'; cx.fillRect(x + 2.5, 0, 1.5, S);
      const yj = r() * S; cx.fillStyle = 'rgba(0,0,0,.4)'; wrapDraw(cx, (k) => k.fillRect(x, yj, pw, 2));   // a butt joint
    }
    for (let i = 0; i < 6; i++) {
      const x = r() * S, y = r() * S;
      wrapDraw(cx, (k) => { const g = k.createRadialGradient(x, y, 0, x, y, 7); g.addColorStop(0, 'rgba(0,0,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); k.fillStyle = g; k.fillRect(x - 8, y - 12, 16, 24); });
    }
  },
  // bark: the painted fallback is the wood's (the hand-painted bark file replaces it, see HAND)
  bark(cx, r) { PAINT.wood(cx, r); },
  // thatch (?yeni2=1, the shelter roofs): the felt's painted canvas until the file comes
  thatch(cx, r) { PAINT.felt(cx, r); },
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
  // flagstones: irregular paving slabs with dark joints (the yards from the Iron Age on)
  flag(cx, r) {
    const n = fbm(r, [[6, 1], [24, .5]]);
    field(cx, (u, v) => 128 + (n(u, v) - .5) * 50);
    cx.strokeStyle = 'rgba(0,0,0,.34)'; cx.lineWidth = 2.5;   // (2026-12-14: .6 / 3 px joints crowded the yards from afar)
    for (let row = 0, y = 0; row < 5; row++, y += 51.2) {   // rows of slabs, each row its own joints
      wrapDraw(cx, (k) => { k.beginPath(); k.moveTo(0, y); k.lineTo(S, y + (row & 1 ? 2 : -2)); k.stroke(); });
      let x = r() * 40;
      while (x < S + 40) { const xx = x, dx = (r() - .5) * 8; wrapDraw(cx, (k) => { k.beginPath(); k.moveTo(xx, y); k.lineTo(xx + dx, y + 51.2); k.stroke(); }); x += 40 + r() * 50; }
    }
    for (let i = 0; i < 40; i++) { const x = r() * S, y = r() * S, lt = r() < .5, w = 10 + r() * 20, h = 6 + r() * 10; wrapDraw(cx, (k) => { k.fillStyle = lt ? 'rgba(255,255,255,.15)' : 'rgba(0,0,0,.15)'; k.fillRect(x, y, w, h); }); }
  },
  // ashlar: cut stone blocks in running bond (the Titan Age's stone walls)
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
        cx.fillStyle = 'rgba(0,0,0,.38)'; wrapDraw(cx, (k) => k.fillRect(x, row * bh, 3, bh));
      }
      cx.fillStyle = 'rgba(0,0,0,.38)'; cx.fillRect(0, row * bh, S, 3);
    }
  },
  // çini: glazed square tiles, each a little different, pale grout, a small star in every fourth (Gök Tengri domes)
  tile(cx, r) {
    // (owner 2026-12-14: from afar the blue ages "göz yoruyor, detaylar iç içe girmiş") twice the tile size, the tiles
    // closer in tone, a soft grout and glint, the star only on every fourth tile and faint: it still reads as çini
    field(cx, () => 140);
    const t = 64;
    for (let y = 0; y < S; y += t) for (let x = 0; x < S; x += t) {
      const v = 132 + r() * 28 | 0;
      cx.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; cx.fillRect(x + 2, y + 2, t - 4, t - 4);
      cx.fillStyle = 'rgba(255,255,255,.14)'; cx.fillRect(x + 7, y + 7, t - 24, 4);   // the glaze's glint
      if (((x + y) / t) % 4 === 0) { cx.fillStyle = 'rgba(255,255,255,.2)'; cx.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i & 1 ? 6 : 15; cx.lineTo(x + t / 2 + Math.cos(a) * rr, y + t / 2 + Math.sin(a) * rr); } cx.fill(); }
    }
    cx.fillStyle = 'rgba(255,255,255,.26)';
    for (let i = 0; i < S; i += t) { cx.fillRect(0, i, S, 2.5); cx.fillRect(i, 0, 2.5, S); }   // the grout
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
  // earth: (owner 2026-12-14) a trodden yard: broad light and dark patches, worn paths, scattered straw; big shapes only
  earth(cx, r) {
    const n = fbm(r, [[2, 1], [4, .7], [8, .3]]);
    field(cx, (u, v) => 128 + (n(u, v) - .5) * 80);
    for (let i = 0; i < 10; i++) {   // trodden, lighter patches
      const x = r() * S, y = r() * S, rx = 20 + r() * 36, ry = 12 + r() * 20, rot = r() * 3;
      wrapDraw(cx, (k) => { k.save(); k.translate(x, y); k.rotate(rot); k.scale(1, ry / rx); const g = k.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)'); k.fillStyle = g; k.fillRect(-rx, -rx, rx * 2, rx * 2); k.restore(); });
    }
    for (let i = 0; i < 10; i++) {   // stones: few, larger and softer than pebbles (26 small ones read as specks)
      const x = r() * S, y = r() * S, sz = 5 + r() * 4, rot = r() * 3;
      wrapDraw(cx, (k) => { k.fillStyle = 'rgba(0,0,0,.1)'; k.beginPath(); k.ellipse(x + 1, y + 1.5, sz, sz * .7, rot, 0, Math.PI * 2); k.fill(); k.fillStyle = 'rgba(255,255,255,.14)'; k.beginPath(); k.ellipse(x, y, sz, sz * .7, rot, 0, Math.PI * 2); k.fill(); });
    }
    cx.lineCap = 'round';
    for (let i = 0; i < 40; i++) {   // straw
      const x = r() * S, y = r() * S, a = r() * Math.PI, l = 6 + r() * 8;
      cx.strokeStyle = 'rgba(255,255,255,' + (.14 + r() * .1) + ')'; cx.lineWidth = 1.6;
      wrapDraw(cx, (k) => { k.beginPath(); k.moveTo(x, y); k.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); k.stroke(); });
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
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace;
  TEX.set(kind, t);
  handDetail(kind, t);
  return t;
}

// texturize(material, kind, { scale: texture repeats per world unit, str: detail strength 0..1, mot: broad mottling
// strength, bump: normal tilt, space: 'object' }). Chains any onBeforeCompile the material already has.
// flat: laid from above only (the ground), two texture reads in place of six.
// space 'object': projected in the mesh's own space (before its instance / model matrix), so the pattern rides along
// with something that moves (the people) instead of sliding over it as it walks through a world-space one.
export function texturize(mat, kind, o = {}) {
  if (!TEX_ON || !mat || mat.userData.tex) return mat;
  mat.userData.tex = kind;
  // far: how much of a regular pattern's detail fades out once it is only a few pixels on screen (0 = never; owner
  // 2026-12-14: tiles and paving joints "iç içe girmiş" from afar). The broad mottling stays.
  const U = { uTpTex: { value: makeTex(kind) }, uTpScale: { value: o.scale || 1.4 }, uTpStr: { value: o.str ?? .55 }, uTpMot: { value: o.mot ?? .3 }, uTpBump: { value: o.bump ?? .9 }, uTpFar: { value: o.far || 0 }, uTpTint: { value: new THREE.Vector3(...(o.tint || [1, 1, 1])) } };
  if (SOFT) { U.uTpBump.value = 0; if (kind === 'tile') U.uTpStr.value = Math.min(1, U.uTpStr.value * 1.8); }
  if (HAND_ON && HAND[kind]) { if (HAND_DONE.has(kind)) U.uTpScale.value *= HAND[kind].k; else { let a = HAND_U.get(kind); if (!a) HAND_U.set(kind, a = []); a.push(U); } }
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
    sh.fragmentShader = 'uniform sampler2D uTpTex;\nuniform float uTpScale;\nuniform float uTpStr;\nuniform float uTpMot;\nuniform float uTpBump;\nuniform float uTpFar;\nuniform vec3 uTpTint;\nvarying vec3 vTpP;\nvarying vec3 vTpN;\n' +
      sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 tpP = vTpP * uTpScale;
      ${o.flat ? `vec2 tpA = texture2D(uTpTex, tpP.xz).rg; float tpM = texture2D(uTpTex, tpP.xz / 6.0).g;` : `
      vec3 tpB = abs(normalize(vTpN)); tpB = pow(tpB, vec3(4.0)); tpB /= (tpB.x + tpB.y + tpB.z + 1e-5);
      vec2 tpA = texture2D(uTpTex, tpP.zy).rg * tpB.x + texture2D(uTpTex, tpP.xz).rg * tpB.y + texture2D(uTpTex, tpP.xy).rg * tpB.z;
      vec3 tpQ = tpP / 6.0;
      float tpM = texture2D(uTpTex, tpQ.zy).g * tpB.x + texture2D(uTpTex, tpQ.xz).g * tpB.y + texture2D(uTpTex, tpQ.xy).g * tpB.z;`}
      float tpD = tpA.r;
      // texture repeats per screen pixel: past ~1/50 a pattern's joints are a few pixels apart and start to crowd
      float tpFar = 1.0 - smoothstep(.02, .07, length(fwidth(tpP))) * uTpFar;
      diffuseColor.rgb *= mix(1.0, tpD * 2.0, uTpStr * tpFar) * mix(1.0, tpM * 2.0, uTpMot);
      diffuseColor.rgb *= mix(vec3(1.0), uTpTint, clamp(1.3 - tpM * 2.0 - (tpD - .5), 0.0, 1.0));`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float hx = dFdx(tpD), hy = dFdy(tpD);
        vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
        vec3 gr = sign(det) * (hx * r1 + hy * r2); normal = normalize(abs(det) * normal - uTpBump * tpFar * gr); }`);
  };
  // All texture kinds share the exact same triplanar GLSL (only uTpTex differs); omit kind from the cache key to avoid compiling 15 duplicate programs.
  mat.customProgramCacheKey = () => (prevKey || '') + '|tp' + (o.space === 'object' ? ':o' : '') + (o.flat ? ':f' : '');
  mat.needsUpdate = true;
  return mat;
}
