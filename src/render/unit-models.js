// Ötüken - the people, beasts and titans made for the game (2026-12-22): every figure was drawn as a picture, turned into
// 3D and cut by tools/make-units.py into the rigid parts of the game's own rigs, about 1700 triangles and one 256 px
// picture each. entities.js puts them where its box-built figures stood, with the same pivots, so every animation, the
// instanced drawing and the shader pose stay as they were. Until a file has arrived (or with ?birim=eski) the box figure
// is drawn. The saturated blue of the pictures is the owner's colour: the shader repaints it (guUMat in entities.js).
import * as THREE from 'three';
import { assetUrls, cdnFailed, fetchAsset } from '../cdn.js';
import { BODY, isWoman } from './unit-bodies.js';
import { queueWarmTex } from './glb-models.js';

// the models there are (assets/models/units/<id>.bin + .webp)
const IDS = new Set(['abra', 'alpatli', 'archer', 'at', 'artillery', 'atesmizrak', 'bear', 'berserker', 'bizans-ayinci', 'bizans-evren', 'bizans-kumandan', 'bizans-tepegoz', 'bizans-tugrul', 'borulu', 'bozkurt', 'cannon', 'catapult', 'cin-ayinci', 'cin-evren', 'cin-kumandan', 'cin-tepegoz', 'cin-tugrul', 'deer', 'evren', 'fil', 'filsurucu', 'guardsman', 'healer', 'heavyinf', 'huskarl', 'karakam', 'katafrakt', 'keci', 'koc', 'koyun', 'kraken-govde', 'kraken-hazine', 'kraken-kol', 'kumandan', 'magara', 'magara2', 'olumsuz', 'ram', 'rifleman', 'rumatesi', 'sasani-ayinci', 'sasani-evren', 'sasani-kumandan', 'sasani-tepegoz', 'sasani-tugrul', 'seriarbalet', 'spearman', 'swordsman', 'tepegoz', 'tugrul', 'viking-evren', 'viking-kumandan', 'viking-tepegoz', 'viking-tugrul', 'villager', 'villagerk', 'wolf', 'yilan', 'yeniceri', 'yutpa', 'zirhliat']);
const ON = (() => { try { return typeof document !== 'undefined' && !/[?&]birim=eski\b/.test(location.search); } catch { return false; } })();
const GOT = new Map();   // id -> 'load' | model | null (failed)
let version = 0;
export const unitModelsVersion = () => version;   // goes up when a model arrives (the views then rebuild their units)
// the model a unit of this people is drawn with ('' = none): a people from outside has its own commander and titans
export function unitModelId(type, civ, eid = 0) {
  if (!ON) return '';
  if (isWoman(type, eid) && IDS.has('villagerk')) return 'villagerk';
  const own = civ ? civ + '-' + type : '';
  if (own && IDS.has(own)) return own;
  if (civ && civ !== 'turk' && (type === 'rifleman' || type === 'sharpshooter')) return IDS.has('archer') ? 'archer' : '';   // (the wolf's pelt is the Turks' alone)
  const id = IDS.has(type) ? type : BODY[own] || BODY[type] || type;
  return IDS.has(id) ? id : '';
}
// the loaded model, or null while it is on its way (the first call starts the download)
export function unitModel(id) {
  if (!id) return null;
  const m = GOT.get(id);
  if (m && m !== 'load') return m;
  if (m === undefined) load(id);
  return null;
}
// core early units + titans first so they warm during loading; rare/late units trickle gently after
const CORE_PRE = new Set(['villager', 'villagerk', 'spearman', 'archer', 'swordsman', 'at', 'deer', 'wolf', 'koyun', 'bozkurt', 'tepegoz', 'tugrul', 'evren']);
const PRE_Q = []; let preActive = 0;
function prePump() {
  while (preActive < 2 && PRE_Q.length) {
    const id = PRE_Q.shift();
    if (GOT.has(id)) continue;
    const delay = CORE_PRE.has(id) ? 35 : 450;   // (the rest one by one: each brings a picture the graphics card must take in)
    preActive++;
    load(id).finally(() => { preActive--; if (PRE_Q.length) setTimeout(prePump, delay); });
  }
}
export function preloadUnitModels(ids = [...IDS].filter(i => !i.includes('-'))) {
  if (!ON) return;
  const sorted = ids.slice().sort((a, b) => (CORE_PRE.has(b) ? 1 : 0) - (CORE_PRE.has(a) ? 1 : 0));
  for (const i of sorted) if (!GOT.has(i) && !PRE_Q.includes(i)) PRE_Q.push(i);
  if (PRE_Q.length && preActive === 0) setTimeout(prePump, 120);
}

let texLoader = null;
const TD = new TextDecoder();

async function load(id) {
  GOT.set(id, 'load');
  try {
    const rel = 'models/units/' + id;
    const [r, tex] = await Promise.all([fetchAsset(rel + '.bin'), picture(rel + '.webp')]);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const m = parse(await r.arrayBuffer()); m.id = id; m.tex = tex;
    queueWarmTex(tex);
    GOT.set(id, m); version++;
  } catch (err) { GOT.set(id, null); console.warn('[unit-models]', id, err); }
}
function picture(rel) {
  if (!texLoader) { texLoader = new THREE.TextureLoader(); texLoader.setCrossOrigin('anonymous'); }
  const urls = assetUrls(rel), L = texLoader;
  const one = (i) => new Promise((ok, no) => L.load(urls[i], ok, undefined, no));
  return one(0).catch((e) => { if (urls.length < 2) throw e; cdnFailed(); return one(1); }).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; });
}
// see write() in tools/make-units.py
export function parse(buf) {
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(TD.decode(new Uint8Array(buf, 4, n)));
  const parts = {}; let o = 4 + n, back = 0;
  const invS = 1 / head.s, inv127 = 1 / 127, inv65535 = 1 / 65535;
  for (const q of head.parts) {
    const P = (o & 1) ? new Int16Array(buf.slice(o, o + q.v * 6)) : new Int16Array(buf, o, q.v * 3); o += q.v * 6;
    const N = new Int8Array(buf, o, q.v * 3); o += q.v * 3; o += o & 1;
    const U = new Uint16Array(buf, o, q.v * 2); o += q.v * 4;
    const I = new Uint16Array(buf.slice(o, o += q.t * 6));
    const pos = new Float32Array(q.v * 3), nor = new Float32Array(q.v * 3), uv = new Float32Array(q.v * 2);
    for (let i = 0; i < pos.length; i++) { pos[i] = P[i] * invS; nor[i] = N[i] * inv127; }
    for (let i = 0; i < uv.length; i++) uv[i] = U[i] * inv65535;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (head.bones) {   // a flying titan (tools/make-flyers.py): one skin, four bones a point
      g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(buf.slice(o, o += q.v * 4)), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(buf.slice(o, o += q.v * 4)), 4, true));
    }
    g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingBox(); g.userData.gu = 1;
    if (q.n === 'torso') back = g.boundingBox.min.z;
    parts[q.n] = { geo: g, p: q.p };
  }
  return { parts, h: head.h, hand: head.hand || [0, -.3, 0], handL: head.handL || (head.hand ? [-head.hand[0], head.hand[1], head.hand[2]] : [0, -.3, 0]), back, nodes: head.nodes || null, bones: head.bones || null, kind: head.kind || '', r: head.r, seg: head.seg, club: !!head.club, fly: !!head.fly, teker: head.teker || null, uc: head.uc || null };   // (nodes: a beast of tools/make-beasts.py; teker: the wheels of an engine of tools/make-siege.py)
}
