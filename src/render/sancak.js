// The banner of a people (owner 2026-12-22: "uygarlıkların eski bayraklarını kullan"): every town centre, barracks,
// castle ... flies the historical standard of the civilization its owner chose, with a band in his colour at the pole. The
// flags are one sheet with transparent cut edges (assets/ui/bayrak.webp, 3 x 2 cells, order BAYRAK); the 3D cloth paints
// its texture once per colour and people, so a hundred banners are one instanced draw. The menus use the same sheet
// (civFlag in ui/kut-ui.js).
import * as THREE from 'three';
import { FX_ON, fxFlag, fxSal, FLAG_GEO } from './fx-shaders.js';
import { assetUrls } from '../cdn.js';
import { addCrest } from './glb-models.js';

export const BAYRAK = ['turk', 'bizans', 'cin', 'sasani', 'viking', 'random'];
const SHEET = 'ui/bayrak.webp', COLS = 3, ROWS = 2, W = 480, H = 320;
// type: [x, z in shares of the building's size (the front corner, clear of the door), height of the pole]. Few and of one size (owner
// 2026-12-28: "bayrakları dengele"): where a people is led, trains its men and prays; the other buildings show the owner by their blue cloth.
const SPOTS = { towncenter: [.47, .47, 2.1], castle: [.5, .5, 2.5], barracks: [.46, .46, 1.7], temple: [.46, .46, 1.7] };

// (owner 2026-12-23: "seçilen ülkeye göre kurt yerine ... direkt bayrağı gelsin hoş bir şekilde") the same standard also hangs flat on a
// building: type: [[x, y, z, width, lean back], ...] in shares of the building's size
const HANG = { otuken: [[0, .79, -.255, .19, -.04]] };

// the carved sign of the people over the town centre's door, per age: [height of its middle, how far to the front, its size] in tiles of its 9 x 9 plan
const SIGN = [[2.88, 2.8, 1.3], [2.6, 3.92, 1.2], [2.6, 3.92, 1.2], [2.65, 3.98, 1.2], [3.2, 2.15, 1.3]];

let sheet = null, sheetP = null;
const load = () => sheetP || (sheetP = new Promise((res) => {
  const im = new Image(); im.crossOrigin = 'anonymous';
  im.onload = () => { sheet = im; res(im); }; im.onerror = () => res(null); im.src = assetUrls(SHEET)[0];
}));

function paint(cv, hex, civ) {
  const g = cv.getContext('2d'), i = BAYRAK.indexOf(civ), base = '#' + (hex & 0xffffff).toString(16).padStart(6, '0');
  g.clearRect(0, 0, W, H);
  if (!sheet) { g.fillStyle = base; g.fillRect(10, 10, W - 20, H - 20); return; }
  const w = sheet.width / COLS, h = sheet.height / ROWS;
  g.drawImage(sheet, (i % COLS) * w, ((i / COLS) | 0) * h, w, h, 0, 0, W, H);
  // whose it is: his colour along the pole, the folds of the cloth still showing through it
  g.globalCompositeOperation = 'source-atop'; g.globalAlpha = .86; g.fillStyle = base; g.fillRect(0, 0, 62, H); g.globalAlpha = 1; g.fillStyle = '#e9c56b'; g.fillRect(62, 0, 6, H); g.fillStyle = 'rgba(60, 30, 8, .55)'; g.fillRect(68, 0, 3, H); g.globalCompositeOperation = 'source-over';
}
const MATS = new Map();
export function sancakMat(hex, civ, still) {   // (still: hung on a wall)
  const key = hex + '|' + civ + (still ? '|s' : ''); let m = MATS.get(key); if (m) return m;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; paint(cv, hex, civ);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  m = new THREE.MeshStandardMaterial({ map: tx, roughness: .85, metalness: 0, side: THREE.DoubleSide, alphaTest: .5 });
  if (still) fxSal(m); else if (FX_ON) fxFlag(m);
  if (!sheet) load().then((im) => { if (im) { paint(cv, hex, civ); tx.needsUpdate = true; } });
  MATS.set(key, m); return m;
}

const POLE = new THREE.CylinderGeometry(.5, .62, 1, 7).translate(0, .5, 0); POLE.clearGroups();   // (the static batches leave out a geometry with groups: the pole was never drawn)
const BAR = new THREE.CylinderGeometry(.5, .5, 1, 6).rotateZ(Math.PI / 2); BAR.clearGroups();
const KNOB = new THREE.SphereGeometry(.5, 8, 6);
// (hung from its upper edge: the lower it is, the more the wind moves it, in tiles)
const CLOTH = (() => { const g = new THREE.PlaneGeometry(1, 1, 5, 4), p = g.attributes.position, s = new Float32Array(p.count); for (let i = 0; i < p.count; i++) { const d = .5 - p.getY(i); s[i] = d * .05; p.setZ(i, d * .06); } g.setAttribute('sal', new THREE.BufferAttribute(s, 1)); return g; })();
const WOOD = new THREE.MeshStandardMaterial({ color: 0x5b3d22, roughness: .9 }), GOLD = new THREE.MeshStandardMaterial({ color: 0xc99c4a, roughness: .42, metalness: .45 });

// Role-identifying weathered hanging banners AND pitched awnings/brandas so every functional building is unmistakable
// from RTS camera height in EVERY age (owner 2026-12-28: "yapı birimlerinin ne olduğu hiç bir çağda çok belli değil ...
// çatı ya da branda ya da bayrak yapısı duruma göre yapıya göre eklemelisin").
// [bg hex, trim hex, pole height, banner width, x-share, z-share, awningStyle (0: none, 1: solid canopy, 2: striped canopy)]
const ROLE = {
  barracks:   ['#783630', '#dfd0ad', 2.25, .86, -.46, .46, 1],
  archery:    ['#3f5e41', '#dfd3ad', 2.20, .86, -.46, .46, 1],
  stable:     ['#825b37', '#e3d3b0', 2.20, .86, -.46, .46, 1],
  blacksmith: ['#3e3a37', '#d89b56', 2.15, .84, -.46, .46, 1],
  market:     ['#86493e', '#e2d2ae', 2.25, .88, -.46, .46, 2],
  temple:     ['#8e7c58', '#efe4c4', 2.30, .88, -.46, .46, 0],
  university: ['#3a5068', '#dfd0a8', 2.30, .88, -.46, .46, 0],
  academy:    ['#5c4056', '#dfd0ae', 2.25, .86, -.46, .46, 1],
  siege:      ['#664c35', '#dfd0ac', 2.20, .86, -.46, .46, 1],
  bank:       ['#7b673a', '#eddba8', 2.25, .86, -.46, .46, 2],
  storage:    ['#7a6949', '#e4d6b4', 1.88, .76, -.46, .46, 1],
  lumbercamp: ['#5c4732', '#ddd0ad', 1.85, .76, -.46, .46, 0],
  minecamp:   ['#4f565d', '#dbd6ca', 1.85, .76, -.46, .46, 0],
  pasture:    ['#616c4f', '#e5dcc2', 1.88, .76, -.46, .46, 0],
  dock:       ['#38586a', '#ded6c4', 2.10, .82, -.46, .46, 1],
};
// Sloped fabric canopy (branda) geometry: 1x1x1 unit, sloping forward-down with scalloped front valance
const AWNING = (() => {
  const g = new THREE.PlaneGeometry(1, 1, 2, 2);
  g.rotateX(-Math.PI / 2 + 0.32);
  return g;
})();
const AWNING_MATS = new Map();
function awningMat(type) {
  let m = AWNING_MATS.get(type); if (m) return m;
  const spec = ROLE[type], cv = document.createElement('canvas'); cv.width = 128; cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = spec[0]; g.fillRect(0, 0, 128, 128);
  if (spec[6] === 2) {
    g.fillStyle = '#cfc09e';
    for (let x = 16; x < 128; x += 32) g.fillRect(x, 0, 14, 128);
  } else {
    g.fillStyle = 'rgba(255,255,255,0.06)';
    for (let x = 0; x < 128; x += 24) g.fillRect(x, 0, 6, 128);
  }
  // trim hem along the front edge
  g.fillStyle = spec[1]; g.fillRect(0, 114, 128, 8);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 122, 128, 6);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  m = new THREE.MeshStandardMaterial({ map: tx, roughness: .92, metalness: 0, side: THREE.DoubleSide });
  AWNING_MATS.set(type, m); return m;
}
const ROLE_MATS = new Map();
function roleMat(type) {
  let m = ROLE_MATS.get(type); if (m) return m;
  const spec = ROLE[type], cv = document.createElement('canvas'); cv.width = 128; cv.height = 176;
  const g = cv.getContext('2d');
  // swallowtail pennant silhouette
  g.clearRect(0, 0, 128, 176);
  g.beginPath(); g.moveTo(8, 4); g.lineTo(120, 4); g.lineTo(120, 166); g.lineTo(64, 138); g.lineTo(8, 166); g.closePath();
  g.fillStyle = spec[0]; g.fill();
  // market: subtle woven stripes
  if (type === 'market') {
    g.save(); g.clip(); g.fillStyle = '#c8b38a';
    for (let x = 22; x < 120; x += 28) g.fillRect(x, 0, 11, 176);
    g.restore();
  }
  // subtle fabric shading + border
  g.save(); g.clip();
  const gr = g.createLinearGradient(0, 0, 0, 170);
  gr.addColorStop(0, 'rgba(0,0,0,0.22)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.06)'); gr.addColorStop(1, 'rgba(0,0,0,0.24)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 176);
  g.restore();
  g.strokeStyle = spec[1]; g.lineWidth = 4.5; g.stroke();
  // bold, readable role emblem in the centre
  g.strokeStyle = spec[1]; g.fillStyle = spec[1]; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 6.5;
  const cx = 64, cy = 72;
  if (type === 'barracks') {
    // crossed swords
    g.beginPath(); g.moveTo(cx - 26, cy + 28); g.lineTo(cx + 26, cy - 28); g.moveTo(cx + 26, cy + 28); g.lineTo(cx - 26, cy - 28); g.stroke();
    g.lineWidth = 5; g.beginPath(); g.moveTo(cx - 26, cy + 12); g.lineTo(cx - 10, cy + 28); g.moveTo(cx + 26, cy + 12); g.lineTo(cx + 10, cy + 28); g.stroke();
  } else if (type === 'archery') {
    // composite bow + arrow
    g.beginPath(); g.arc(cx - 8, cy, 28, -1.15, 1.15); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.moveTo(cx + 3, cy - 26); g.lineTo(cx + 3, cy + 26); g.stroke();
    g.lineWidth = 5.5; g.beginPath(); g.moveTo(cx - 26, cy); g.lineTo(cx + 28, cy); g.moveTo(cx + 18, cy - 9); g.lineTo(cx + 28, cy); g.lineTo(cx + 18, cy + 9); g.stroke();
  } else if (type === 'stable') {
    // horseshoe
    g.lineWidth = 9; g.beginPath(); g.arc(cx, cy + 2, 23, Math.PI * .78, Math.PI * 2.22); g.stroke();
    g.fillRect(cx - 23, cy + 14, 10, 10); g.fillRect(cx + 13, cy + 14, 10, 10);
  } else if (type === 'blacksmith') {
    // anvil silhouette
    g.beginPath(); g.moveTo(cx - 32, cy - 10); g.lineTo(cx + 26, cy - 10); g.lineTo(cx + 34, cy - 18); g.lineTo(cx + 26, cy + 4); g.lineTo(cx + 16, cy + 4); g.lineTo(cx + 22, cy + 24); g.lineTo(cx - 22, cy + 24); g.lineTo(cx - 16, cy + 4); g.lineTo(cx - 24, cy + 4); g.closePath(); g.fill();
  } else if (type === 'market') {
    // balance scales
    g.fillStyle = '#3b241c'; g.beginPath(); g.arc(cx, cy, 34, 0, Math.PI * 2); g.fill();
    g.strokeStyle = spec[1]; g.fillStyle = spec[1]; g.lineWidth = 4.5;
    g.beginPath(); g.moveTo(cx, cy - 22); g.lineTo(cx, cy + 22); g.moveTo(cx - 22, cy - 12); g.lineTo(cx + 22, cy - 12); g.moveTo(cx - 14, cy + 22); g.lineTo(cx + 14, cy + 22); g.stroke();
    g.beginPath(); g.arc(cx - 20, cy + 4, 8, 0, Math.PI); g.arc(cx + 20, cy + 4, 8, 0, Math.PI); g.fill();
  } else if (type === 'temple') {
    // ancient sun & rays (pre-Islamic steppe motif)
    g.beginPath(); g.arc(cx, cy, 13, 0, Math.PI * 2); g.fill();
    g.lineWidth = 5; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(cx + Math.cos(a) * 19, cy + Math.sin(a) * 19); g.lineTo(cx + Math.cos(a) * 30, cy + Math.sin(a) * 30); g.stroke(); }
  } else if (type === 'university') {
    // armillary rings
    g.lineWidth = 4.5; g.beginPath(); g.arc(cx, cy, 24, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.ellipse(cx, cy, 24, 9, 0.5, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.ellipse(cx, cy, 9, 24, 0.5, 0, Math.PI * 2); g.stroke();
  } else if (type === 'academy') {
    // kite shield + star
    g.beginPath(); g.moveTo(cx, cy - 28); g.lineTo(cx + 24, cy - 16); g.lineTo(cx + 19, cy + 10); g.lineTo(cx, cy + 30); g.lineTo(cx - 19, cy + 10); g.lineTo(cx - 24, cy - 16); g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(cx, cy - 16); g.lineTo(cx, cy + 16); g.moveTo(cx - 12, cy - 2); g.lineTo(cx + 12, cy - 2); g.stroke();
  } else if (type === 'siege') {
    // spoked siege wheel
    g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, 24, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 4; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(cx - Math.cos(a) * 23, cy - Math.sin(a) * 23); g.lineTo(cx + Math.cos(a) * 23, cy + Math.sin(a) * 23); g.stroke(); }
  } else if (type === 'bank') {
    // gold coin ring + diamond
    g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, 24, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(cx, cy - 13); g.lineTo(cx + 12, cy); g.lineTo(cx, cy + 13); g.lineTo(cx - 12, cy); g.closePath(); g.fill();
  } else if (type === 'storage') {
    // grain sheaf
    g.lineWidth = 5; g.beginPath(); g.moveTo(cx, cy + 28); g.lineTo(cx, cy - 24); g.stroke();
    for (let y = -16; y <= 10; y += 12) { g.beginPath(); g.ellipse(cx - 10, cy + y, 8, 4, -0.6, 0, Math.PI * 2); g.ellipse(cx + 10, cy + y, 8, 4, 0.6, 0, Math.PI * 2); g.fill(); }
  } else if (type === 'lumbercamp') {
    // woodcutter axe
    g.beginPath(); g.moveTo(cx - 18, cy + 28); g.lineTo(cx + 16, cy - 24); g.stroke();
    g.beginPath(); g.moveTo(cx - 2, cy - 20); g.lineTo(cx + 26, cy - 16); g.quadraticCurveTo(cx + 28, cy + 4, cx + 6, cy + 4); g.closePath(); g.fill();
  } else if (type === 'minecamp') {
    // pickaxe
    g.beginPath(); g.moveTo(cx - 20, cy + 28); g.lineTo(cx + 16, cy - 16); g.stroke();
    g.lineWidth = 7; g.beginPath(); g.arc(cx + 2, cy - 2, 26, -1.65, 0.15); g.stroke();
  } else if (type === 'pasture') {
    // ram horns
    g.lineWidth = 6; g.beginPath(); g.arc(cx - 13, cy + 2, 13, Math.PI * .2, Math.PI * 1.65); g.stroke();
    g.beginPath(); g.arc(cx + 13, cy + 2, 13, Math.PI * 1.35, Math.PI * 2.8); g.stroke();
    g.beginPath(); g.arc(cx, cy + 10, 7, 0, Math.PI * 2); g.fill();
  } else if (type === 'dock') {
    // anchor
    g.lineWidth = 5.5; g.beginPath(); g.arc(cx, cy - 20, 7, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(cx, cy - 13); g.lineTo(cx, cy + 24); g.moveTo(cx - 16, cy - 4); g.lineTo(cx + 16, cy - 4); g.stroke();
    g.beginPath(); g.arc(cx, cy + 4, 21, 0.25, Math.PI - 0.25); g.stroke();
  }
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  m = new THREE.MeshStandardMaterial({ map: tx, roughness: .9, metalness: 0, side: THREE.DoubleSide, alphaTest: .5 });
  if (FX_ON) fxSal(m);
  ROLE_MATS.set(type, m); return m;
}

// adds the standard (and role-identifying pennant where applicable) to a building's model
export function addSancak(parent, type, size, hex, civ, age = 0) {
  const s = SPOTS[type], role = ROLE[type];
  if (!(s || HANG[type] || role) || BAYRAK.indexOf(civ) < 0) return null;
  const add = (geo, mat, sx, sy, sz, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(px, py, pz); m.castShadow = true; m.userData.glb = true; parent.add(m); return m; };
  if (type === 'towncenter') { const q = SIGN[Math.max(0, Math.min(4, age | 0))], u = size / 9; addCrest(parent, civ, age | 0, 0, q[0] * u, q[1] * u, q[2] * u, .2); }
  for (const p of HANG[type] || []) add(CLOTH, sancakMat(hex, civ, true), size * p[3], size * p[3] / 1.5, 1, size * p[0], size * p[1], size * p[2]).rotation.x = p[4];
  let out = null;
  if (role) {
    const rh = role[2], rw = role[3], rht = rw * 1.32, rx = size * role[4], rz = size * role[5], rr = .028;
    add(POLE, WOOD, rr * 2, rh, rr * 2, rx, 0, rz);
    add(BAR, WOOD, rw * 1.12, rr * 2, rr * 2, rx, rh - .06, rz);
    add(KNOB, GOLD, rr * 3.8, rr * 4.4, rr * 3.8, rx, rh, rz);
    out = add(CLOTH, roleMat(type), rw, rht, 1, rx, rh - .06 - rht * .5, rz + rr * 1.2);
    // Distinct sloped fabric awning (branda) on craft, military and trade buildings so they read from far zoom
    if (role[6]) {
      const aw = Math.min(1.55, size * 0.44), ad = Math.min(0.88, size * 0.25), ah = 0.96;
      const ax = size * 0.14, az = size * 0.44;
      add(AWNING, awningMat(type), aw, 1, ad, ax, ah, az);
      add(POLE, WOOD, .042, ah - .12, .042, ax - aw * .44, 0, az + ad * .42);
      add(POLE, WOOD, .042, ah - .12, .042, ax + aw * .44, 0, az + ad * .42);
    }
  }
  if (!s) return out;
  const h = s[2], fh = .38 + h * .06, x = size * s[0], z = size * s[1], r = .026;
  add(POLE, WOOD, r * 2, h, r * 2, x, 0, z);
  add(KNOB, GOLD, r * 4.2, r * 5, r * 4.2, x, h, z);
  return add(FLAG_GEO, sancakMat(hex, civ), fh * 1.5, fh, 1, x + r, h - fh * .62, z);
}
