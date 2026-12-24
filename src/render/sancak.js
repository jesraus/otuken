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
// type: [x, z, pole height] in shares of the building's size (the front corner, clear of the door)
const SPOTS = { towncenter: [.47, .47, .62], barracks: [.46, .46, .75], castle: [.5, .5, .8], archery: [.46, .46, .75], stable: [.46, .46, .7], otuken: [.48, .48, .7], temple: [.46, .46, .75], university: [.46, .46, .7] };

// (owner 2026-12-23: "seçilen ülkeye göre kurt yerine ... direkt bayrağı gelsin hoş bir şekilde") the same standard also hangs flat on a
// building: type: [[x, y, z, width, lean back], ...] in shares of the building's size
const HANG = { castle: [[0, .478, .3795, .17, 0], [.3985, .298, .305, .058, -.078], [-.3985, .298, .305, .058, -.078]], otuken: [[0, .79, -.255, .19, -.04]] };

// the carved sign of the people over the town centre's door, per age: [height of its middle, how far to the front, its size] in tiles of its 9 x 9 plan
const SIGN = [[2.88, 2.8, 1.3], [3.24, 3.28, 1.35], [3.02, 4.42, 1.3], [3.12, 3.16, 1.3], [4.95, 1.5, 1.5]];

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
const KNOB = new THREE.SphereGeometry(.5, 8, 6);
// (hung from its upper edge: the lower it is, the more the wind moves it, in tiles)
const CLOTH = (() => { const g = new THREE.PlaneGeometry(1, 1, 5, 4), p = g.attributes.position, s = new Float32Array(p.count); for (let i = 0; i < p.count; i++) { const d = .5 - p.getY(i); s[i] = d * .05; p.setZ(i, d * .06); } g.setAttribute('sal', new THREE.BufferAttribute(s, 1)); return g; })();
const WOOD = new THREE.MeshStandardMaterial({ color: 0x5b3d22, roughness: .9 }), GOLD = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: .4, metalness: .5 });
// adds the standard to a building's model; k: the scale the building is drawn at (the banner keeps its own size)
export function addSancak(parent, type, size, hex, civ, age = 0) {
  const s = SPOTS[type]; if (!s || BAYRAK.indexOf(civ) < 0) return null;
  const h = size * s[2] * .82, fh = h * .27, x = size * s[0], z = size * s[1], r = h * .016;
  const add = (geo, mat, sx, sy, sz, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(px, py, pz); m.castShadow = true; m.userData.glb = true; parent.add(m); return m; };
  add(POLE, WOOD, r * 2, h, r * 2, x, 0, z);
  add(KNOB, GOLD, r * 4.4, r * 5.4, r * 4.4, x, h, z);
  if (type === 'towncenter') { const q = SIGN[Math.max(0, Math.min(4, age | 0))], u = size / 9; addCrest(parent, civ, age | 0, 0, q[0] * u, q[1] * u, q[2] * u, .2); }
  for (const p of HANG[type] || []) add(CLOTH, sancakMat(hex, civ, true), size * p[3], size * p[3] / 1.5, 1, size * p[0], size * p[1], size * p[2]).rotation.x = p[4];
  return add(FLAG_GEO, sancakMat(hex, civ), fh * 1.5, fh, 1, x + r, h - fh * .62, z);
}
