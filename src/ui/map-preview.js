// Ötüken - small pictures of the map types for the "Yeni Oyun" screen. Each one is a real map from the game's own
// generator (a small 112-tile map with a fixed seed: the same picture every time), drawn from above: land and
// water in the chosen climate's colours, light from the north-west on the hills, forests, gold and stone, and the
// players' start spots. Built one per frame and cached, so the screen opens at once.
import { Game } from '../sim/game.js';
import { PLAYER_COLORS } from '../data.js';
import { CLIMATES } from '../render/renderer.js';
import { assetUrls, fetchAsset } from '../cdn.js';
import { PREVIEW_TYPES } from './map-preview-data.js';

const SIZE = 192, SEED = 424242;   // (owner 2026-12-11: at 112 tiles the map scripts drew other shapes than in the game)
const cache = new Map();   // type|enemies|climate -> canvas
// (pictures of older versions were kept in localStorage: free that room, the shader paints one in some ms)
try { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && /MapPrev\d*\|/.test(k)) localStorage.removeItem(k); } } catch (e) { /* ignore */ }
const rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// (owner 2026-12-12: "minik ikon gibi bir şey olacak bunlar") the pictures come baked (assets/map-previews/<type>.json,
// tools/bake-map-previews.mjs): one small file per type, painted in a few ms; the map script runs only as a fallback
const baked = new Map();   // type -> Promise of { enemies: { N, px, mines, spots } } or null
function bakedType(type) {
  if (!PREVIEW_TYPES.includes(type) || typeof DecompressionStream === 'undefined') return Promise.resolve(null);
  if (!baked.has(type)) baked.set(type, fetchAsset('map-previews/' + type + '.json').then((r) => (r.ok ? r.json() : null)).catch(() => null));
  return baked.get(type);
}
async function unbake(B) {
  const bin = Uint8Array.from(atob(B.px), (ch) => ch.charCodeAt(0));
  const buf = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
  return { baked: true, N: B.N, bytes: new Uint8Array(buf), mines: B.mines, spots: B.spots };
}
// map data for a type: baked, else from the worker (off the main thread) when it can start, else built here
function data(type, enemies) {
  const few = !enemies;   // (a free game without an enemy: the picture for one, with the player's own place only)
  return bakedType(type).then((all) => (all && all[enemies || 1] ? unbake(all[enemies || 1]) : null)).then((D) => { if (D && few) D.spots = D.spots.slice(0, 1); return D; }).catch(() => null).then((D) => D || raw(type, enemies));
}
function raw(type, enemies) {
  return new Promise((resolve) => {
    const w = worker();
    if (!w) { resolve(build(type, enemies)); return; }
    const id = ++wid; wjobs.set(id, (m) => resolve(m.ok ? m : build(type, enemies)));
    w.postMessage({ id, type, enemies, size: SIZE, seed: SEED });
  });
}
let W = null, wid = 0, wdead = false;
const wjobs = new Map();
function worker() {
  if (W || wdead) return W;
  try {
    // a blob module that imports the real one: works when the code comes from the CDN (another origin) too
    const url = new URL('./map-preview-worker.js', import.meta.url).href;
    const blob = URL.createObjectURL(new Blob(['import ' + JSON.stringify(url) + ';'], { type: 'text/javascript' }));
    W = new Worker(blob, { type: 'module' });
    W.onmessage = (ev) => { const m = ev.data, cb = wjobs.get(m.id); if (cb) { wjobs.delete(m.id); cb(m); } };
    W.onerror = () => { wdead = true; W = null; const l = [...wjobs.values()]; wjobs.clear(); for (const cb of l) cb({ ok: false }); };
  } catch (e) { wdead = true; W = null; }
  return W;
}
function build(type, enemies) {
  const g = new Game({ mapSize: SIZE, enemies, difficulty: 'easy', startRes: 'normal', startAge: 0, sandbox: true, seed: SEED, mapType: type });
  const res = [];
  for (const e of g.entities.values()) {
    if (e.kind !== 'resource' || e.dead) continue;
    const k = e.type === 'tree' ? 1 : e.type === 'gold' ? 2 : e.type === 'stone' ? 3 : 0;
    if (k) res.push(e.x, e.z, k, e.id);
  }
  return { ok: true, N: g.map.size, tiles: g.map.tiles, heights: g.map.heights, res, spots: g.players.map((p) => [p.startX || 0, p.startZ || 0]) };
}

// the mines as small heaps, the start places as banners in the players' colours
function marks(o, S, mines, spots) {
  for (let j = 0; j < mines.length; j += 3) {
    const x = mines[j] / 2 * S, y = mines[j + 1] / 2 * S, gold = mines[j + 2] === 2, r = S * .62;
    o.fillStyle = 'rgba(10,14,10,.38)'; o.beginPath(); o.ellipse(x + r * .5, y + r * .45, r * 1.05, r * .6, 0, 0, 7); o.fill();
    for (const [a, b, k] of [[-.45, .1, .62], [.42, .16, .56], [0, -.28, .7]]) { o.fillStyle = gold ? '#8d6a1c' : '#6d7076'; o.beginPath(); o.arc(x + a * r, y + b * r, r * k, 0, 7); o.fill(); o.fillStyle = gold ? '#f0c64a' : '#c9ccd2'; o.beginPath(); o.arc(x + a * r - r * .13, y + b * r - r * .15, r * k * .62, 0, 7); o.fill(); }
  }
  spots.forEach(([sx, sz], k) => {
    const x = sx * S, y = sz * S, u = S * 1.5, c = '#' + (PLAYER_COLORS[k] ?? 0xffffff).toString(16).padStart(6, '0');
    o.fillStyle = 'rgba(8,12,10,.42)'; o.beginPath(); o.ellipse(x + u * .5, y + u * .2, u * 1.7, u * .7, 0, 0, 7); o.fill();
    o.strokeStyle = '#2a2018'; o.lineWidth = u * .34; o.lineCap = 'round'; o.beginPath(); o.moveTo(x, y); o.lineTo(x, y - u * 5.2); o.stroke();
    o.beginPath(); o.moveTo(x, y - u * 5.1); o.quadraticCurveTo(x + u * 1.6, y - u * 5.7, x + u * 3.9, y - u * 4.8); o.lineTo(x + u * 2.9, y - u * 3.75); o.lineTo(x + u * 3.9, y - u * 2.6); o.quadraticCurveTo(x + u * 1.6, y - u * 3.2, x, y - u * 2.5); o.closePath();
    o.fillStyle = c; o.fill(); o.strokeStyle = 'rgba(255,255,255,.9)'; o.lineWidth = u * .2; o.lineJoin = 'round'; o.stroke();
  });
}

// the land itself comes painted (tools/bake-map-pictures.mjs). (2026-12-25: the page painted it with a heavy shader, and building that
// stopped the browser for up to 15 s at the first map picked.) -> the picture, or null: then the plain one below is drawn
function picture(type, enemies, climate) {
  return new Promise((done) => {
    const im = new Image(), end = (v) => { clearTimeout(t); done(v); }, t = setTimeout(() => done(null), 8000);
    im.onerror = () => end(null); im.onload = () => (im.decode ? im.decode().then(() => end(im), () => end(im)) : end(im));
    im.src = assetUrls('map-previews/' + type + '-' + Math.max(1, Math.min(3, enemies)) + '-' + climate + '.webp').pop();   // (from 3 enemies on the land is the same)
  });
}
function paint(D, climate, im) {
  const C = CLIMATES[climate] || CLIMATES.temperate;
  if (im && D.baked) {
    const R = 480, c = document.createElement('canvas'); c.width = c.height = R; const x = c.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, R, R); marks(x, R / D.N, D.mines, D.spots); return c;
  }
  const N = D.N, V = N + 1, h = D.heights;
  const col = [C.mm[0], [126, 100, 66], rgb(C.sand || 0xd8c48a), rgb(C.shallow), rgb(C.deep), [128, 124, 118], C.mm[1]];
  const cv = document.createElement('canvas'); cv.width = N; cv.height = N;
  const cx = cv.getContext('2d'), img = cx.createImageData(N, N), d = img.data;
  const leaf = (C.leaf || [0x4c8f35]).map(rgb), pine = (C.pine || [0x2f6b3a]).map(rgb);
  if (D.baked) {
    const B = D.bytes;
    for (let i = 0; i < N * N; i++) {
      const b = B[i]; let c;
      if (b >= 128) { const p = b - 128; c = mix(p < 3 ? pine[p % pine.length] : leaf[p % leaf.length], [20, 30, 15], 0.18); }
      else { const t = b >> 4, lv = (b & 15) / 15; c = col[t] || col[0]; if (t === 5) c = mix(c, [236, 234, 228], lv * 0.7); else if (t !== 3 && t !== 4) c = c.map((v) => v * (1 + lv * 0.7 - 0.35)); }
      d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255;
    }
    D = { N, res: [], spots: D.spots, minesHalf: D.mines };
  } else {
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const i = z * N + x, t = D.tiles[i];
    let c = col[t] || col[0];
    const hc = h[z * V + x], dx = h[z * V + x + 1] - hc, dz = h[(z + 1) * V + x] - hc;
    const s = Math.max(-0.35, Math.min(0.35, -(dx + dz) * 0.35));
    if (t === 5) c = mix(c, [236, 234, 228], Math.max(0, Math.min(0.7, (hc - 2) / 6)));
    const k = t === 3 || t === 4 ? 1 : 1 + s;
    d[i * 4] = c[0] * k; d[i * 4 + 1] = c[1] * k; d[i * 4 + 2] = c[2] * k; d[i * 4 + 3] = 255;
  }
  for (let j = 0; j < D.res.length; j += 4) {
    const x = D.res[j], z = D.res[j + 1], kind = D.res[j + 2], id = D.res[j + 3];
    if (kind !== 1) continue;
    const i = (Math.min(N - 1, z | 0) * N + Math.min(N - 1, x | 0)) * 4, p = ((id * 2654435761) >>> 0) % 7;
    const c = mix(p < 3 ? pine[p % pine.length] : leaf[p % leaf.length], [20, 30, 15], 0.18);
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2];
  }
  }
  cx.putImageData(img, 0, 0);
  // (owner 2026-12-11: the pictures looked blocky) smooth upscale, then mines and start spots drawn crisp at full size
  const S = 2, out = document.createElement('canvas'); out.width = N * S; out.height = N * S;
  const o = out.getContext('2d');
  o.imageSmoothingEnabled = true; o.imageSmoothingQuality = 'high'; o.drawImage(cv, 0, 0, N * S, N * S);
  for (let j = 0; j < D.res.length; j += 4) {
    const kind = D.res[j + 2]; if (kind === 1) continue;
    o.beginPath(); o.arc(D.res[j] * S, D.res[j + 1] * S, 2.4, 0, Math.PI * 2);
    o.fillStyle = kind === 2 ? '#ecc446' : '#d4d4d8'; o.fill();
  }
  const MH = D.minesHalf || [];
  for (let j = 0; j < MH.length; j += 3) {
    o.beginPath(); o.arc(MH[j] / 2 * S, MH[j + 1] / 2 * S, 2.4, 0, Math.PI * 2);
    o.fillStyle = MH[j + 2] === 2 ? '#ecc446' : '#d4d4d8'; o.fill();
  }
  D.spots.forEach(([sx, sz], k) => {
    const c = PLAYER_COLORS[k] ?? 0xffffff;
    o.beginPath(); o.arc(sx * S, sz * S, 9, 0, Math.PI * 2); o.fillStyle = '#' + c.toString(16).padStart(6, '0'); o.fill();
    o.lineWidth = 3; o.strokeStyle = '#fff'; o.stroke();
  });
  return out;
}

// -> a canvas now if it is cached, else null and cb(canvas) when it is ready (maps are built in the worker, one at a time)
const queue = [];
const dataCache = new Map();   // type|enemies -> map data (a climate change repaints without a new map)
let busy = false;
function pump() {
  if (busy || !queue.length) return;
  busy = true;
  const job = queue.shift();
  const dk = job.type + '|' + job.enemies;
  const ready = PREVIEW_TYPES.includes(job.type) ? picture(job.type, job.enemies, job.climate) : null;
  Promise.all([dataCache.get(dk) || data(job.type, job.enemies), ready]).then(([D, im]) => {
    let c = cache.get(job.key);
    if (!c && D) { dataCache.set(dk, D); try { c = paint(D, job.climate, im); } catch (e) { console.warn('[map preview]', e); c = null; } if (c) { cache.set(job.key, c); } }
    for (const cb of job.cbs) { try { cb(c); } catch (e) { /* ignore */ } }
  }).catch((e) => console.warn('[map preview]', e)).finally(() => { busy = false; setTimeout(pump, 0); });
}
export function mapPreview(type, enemies, climate, cb) {
  const key = type + '|' + enemies + '|' + climate;
  if (cache.has(key)) return cache.get(key);
  const j = queue.find((q) => q.key === key);
  if (j) j.cbs.push(cb); else queue.push({ key, type, enemies, climate, cbs: [cb] });
  pump();
  return null;
}
// the climate a 'random' pick shows in the previews
export const previewClimate = (c) => (CLIMATES[c] ? c : 'temperate');
