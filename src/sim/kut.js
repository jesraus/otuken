// Ötüken - civilizations, the blessings picked at every age-up and the gods' powers (owner 2026-12-22: "her çağ
// değişiminde ... özellikler seçebilmemiz için anlaşılabilir bir dilde seçimler, max 2 seçenek", "uygarlıklar ekle",
// "kumandan ... ölmesin"). Pure data and simulation helpers: no DOM, no three, deterministic.
import { dhypot } from './dmath.js';
import { AGES, UNITS } from '../data.js';

export const PICK_MAX = 2;
export const HERO = 'kumandan', HERO_REST = 120, HERO_AURA_R = 9, HERO_AURA = 0.05;

// fx: the same keys as TECHS[].fx (see Game._mods)
// (owner 2026-12-22: "özellik güçlendirmeleri aşırı güçlü olmamalı": every bonus here is a nudge of 3-8 %, never a win)
// (owner 2026-12-22: "türkleri çok fazla ayırma ... 4-5 medeniyet yeterli, tek farkları et altın taş kazma hızları ve titan
// tipleri, bir kaç da özel asker tipi") five peoples of the same centuries. They differ in three things only: how fast they
// gather (gather, always 8 points in all), the giants of their own myths (TITANS) and two soldiers nobody else can train
// (units: UNITS with .civ in data.js)
const C = (id, name, leader, gather, units) => { const fx = { gather: {} }; for (const r in gather) fx.gather[r] = gather[r] / 100; return { id, name, leader, gather, units, fx }; };
export const CIVS = {
  turk: C('turk', 'Türkler', 'Bilge Kağan', { food: 6, gold: 2 }, ['borulu', 'alpatli']),
  bizans: C('bizans', 'Bizanslılar', 'İustinianos', { stone: 6, gold: 2 }, ['katafrakt', 'rumatesi']),
  cin: C('cin', 'Çinliler', 'Tang Taizong', { gold: 6, food: 2 }, ['seriarbalet', 'atesmizrak']),
  sasani: C('sasani', 'Sasaniler', 'Hüsrev Anuşirvan', { gold: 4, stone: 4 }, ['olumsuz', 'savasfili']),
  viking: C('viking', 'Vikingler', 'Harald', { food: 4, stone: 4 }, ['berserker', 'huskarl']),
};
export const CIV_IDS = Object.keys(CIVS);
// The three titans are the same three roles for everyone (close fight, far fight, the greatest); a people from outside
// calls the giants of its own myths. The simulation only knows the roles, so nobody's giant is stronger than another's.
export const TITANS = {
  bizans: { ayinci: ['Rahip', 'Titan Kapısı’nda 1 dakika dua eder; ritüel bitince bir titan çağırabilirsin. Savaşmaz.'], tepegoz: ['Talos', 'Girit’i bekleyen tunç dev. Yakın dövüşte binaları ezer.'], tugrul: ['Kimera', 'Aslan, keçi ve ejder başlı canavar. Uzaktan alev fırlatır.'], evren: ['Hydra', 'Beş başlı ejder. En güçlü titan: ateş püskürür.'] },
  cin: { ayinci: ['Taocu Rahip', 'Titan Kapısı’nda 1 dakika tütsü ve tılsımla ritüel yapar; ritüel bitince bir titan çağırabilirsin. Savaşmaz.'], tepegoz: ['Xingtian', 'Başı kesilince yüzü göğsünde açılan dev. Yakın dövüşte binaları ezer.'], tugrul: ['Dokuz Kuyruklu Tilki', 'Bin yıllık büyülü tilki. Uzaktan ruh ateşi fırlatır.'], evren: ['Yinglong', 'Kanatlı imparator ejderi. En güçlü titan: ateş püskürür.'] },
  sasani: { ayinci: ['Mobed', 'Zerdüşt din adamı. Titan Kapısı’nda 1 dakika kutsal ateş ritüeli yapar; ritüel bitince bir titan çağırabilirsin. Savaşmaz.'], tepegoz: ['Ak Dev', 'Şehname’nin beyaz devi. Yakın dövüşte binaları ezer.'], tugrul: ['Simurg', 'Bilge dev kuş. Uzaktan büyülü tüy fırlatır.'], evren: ['Dahhak', 'Üç başlı ejderha. En güçlü titan: ateş püskürür.'] },
  viking: { ayinci: ['Völva', 'Asalı kâhin kadın. Titan Kapısı’nda 1 dakika büyü şarkısı söyler; ritüel bitince bir titan çağırabilirsin. Savaşmaz.'], tepegoz: ['Ymir', 'İlk buz devi. Yakın dövüşte binaları ezer.'], tugrul: ['Hraesvelg', 'Fırtınayı kanadıyla çıkaran dev kartal. Uzaktan ayaz fırlatır.'], evren: ['Nidhogg', 'Dünya ağacının köklerini kemiren ejder. En güçlü titan: ateş püskürür.'] },
};
// what a unit of this player is called: [name, description], or null for the names of data.js
export const titanOf = (civ, type) => (civ && Object.prototype.hasOwnProperty.call(TITANS, civ) && TITANS[civ][type]) || null;

// (owner 2026-12-24: "uçabilen titanlar engellere takılmamalı, binalar hariç") the giants with wings: over water, mountains and
// woods they go straight on, only buildings stand in their way. The Kimera, the Hydra and the fox have no wings.
export const fliesFor = (type, civ) => type === 'tugrul' ? civ !== 'bizans' && civ !== 'cin' : type === 'evren' ? civ !== 'bizans' : false;

// what an age-up offers: four blessings an age, at most PICK_MAX of them. units / res arrive at the town centre when the
// age lands; power: a one-time power of the gods the player aims himself (see POWERS)
const B = (id, age, name, who, desc, o) => Object.assign({ id, age, name, who, desc }, o);
export const BOONS = {
  bozkurt: B('bozkurt', 1, 'Bozkurt Sürüsü', 'Bozkurt', '2 Bozkurt hemen ordana katılır.', { units: { bozkurt: 2 }, turk: 1 }),
  oncu: B('oncu', 1, 'Öncü Atlılar', 'Öncüler', '2 Akıncı hemen ordana katılır.', { units: { lightcav: 2 }, turk: 0 }),
  umay: B('umay', 1, 'Umay’ın Şifası', 'Umay Ana', 'Köylü canı +%8. Bir kez kullanılır güç: seçtiğin yerdeki askerlerini biraz iyileştirir.', { fx: { vhp: 0.08 }, power: 'umay' }),
  yersu: B('yersu', 1, 'Yer-Su Bereketi', 'Yer-Su', 'Yiyecek ve odun %4 daha hızlı toplanır.', { fx: { gather: { food: 0.04, wood: 0.04 } } }),
  asena: B('asena', 1, 'Asena’nın Sütü', 'Asena', 'Yaya askerlerin canı +%4. Askerler %4 daha hızlı yetişir.', { fx: { hp: { infantry: 0.04 }, train: 0.04 }, turk: 1 }),
  ocak: B('ocak', 1, 'Savaşçı Ocağı', 'Eski Savaşçılar', 'Yaya askerlerin canı +%4. Askerler %4 daha hızlı yetişir.', { fx: { hp: { infantry: 0.04 }, train: 0.04 }, turk: 0 }),
  demirci: B('demirci', 2, 'Demir Dağın Ustaları', 'Ergenekon', 'Yaya ve atlı askerlerin vuruşu %5 daha güçlü.', { fx: { atkMul: { infantry: 0.05, cavalry: 0.05 } } }),
  kayin: B('kayin', 2, 'Kutsal Kayın', 'Kayın Ana', 'Hemen 300 yiyecek ve 300 odun gelir.', { res: { food: 300, wood: 300 } }),
  kervan: B('kervan', 2, 'İpek Yolu Kervanı', 'Kervan', 'Hemen 200 altın gelir. Altın %4 daha hızlı toplanır.', { res: { gold: 200 }, fx: { gather: { gold: 0.04 } } }),
  ulgen: B('ulgen', 2, 'Ülgen’in Yıldırımı', 'Bay Ülgen', 'Bir kez kullanılır güç: seçtiğin yere yıldırım düşer, düşman birlikleri yaralar.', { power: 'ulgen' }),
  oguz: B('oguz', 3, 'Altın Yay, Üç Ok', 'Oğuz Kağan', 'Okçuların vuruşu %6 daha güçlü.', { fx: { atkMul: { ranged: 0.06 } } }),
  otag: B('otag', 3, 'Büyük Otağ', 'Büyük Meclis', 'Binalar %6 daha dayanıklı. Kule ve kale saldırısı +1.', { fx: { bhp: 0.06, towerAtk: 1 } }),
  tulpar: B('tulpar', 3, 'Tulpar’ın Kanadı', 'Tulpar', 'Atlıların canı +%4, hızı +%4.', { fx: { hp: { cavalry: 0.04 }, speed: { cavalry: 0.04 } } }),
  erlik: B('erlik', 3, 'Erlik’in Ordusu', 'Erlik Han', 'Bir kez kullanılır güç: seçtiğin yerde yer altından 3 Baltacı çıkar.', { power: 'erlik' }),
  tengri: B('tengri', 4, 'Gök Tengri’nin Desteği', 'Gök Tengri', 'Bütün askerlerin canı +%4.', { fx: { hp: { infantry: 0.04, ranged: 0.04, cavalry: 0.04, siege: 0.04, support: 0.04, ship: 0.04 } } }),
  kayra: B('kayra', 4, 'Kayra Han’ın Bolluğu', 'Kayra Han', 'Bütün kaynaklar %5 daha hızlı toplanır.', { fx: { gather: { food: 0.05, wood: 0.05, stone: 0.05, gold: 0.05 } } }),
  ejder: B('ejder', 4, 'Evren’in Ateşi', 'Evren', 'Kuşatma silahlarının vuruşu %8 daha güçlü.', { fx: { atkMul: { siege: 0.08 } } }),
  kurgan: B('kurgan', 4, 'Yer Sarsıntısı', 'Büyük Kurgan', 'Bir kez kullanılır güç: seçtiğin yerdeki düşman binaları sarsılır, biraz hasar alır.', { power: 'kurgan' }),
};
// (turk: 1 only for the Turks - the grey wolf is theirs alone, owner 2026-12-24 -, 0 only for the others, unset: for all)
export const boonsOf = (age, civ = 'turk') => Object.values(BOONS).filter((b) => b.age === (age | 0) && (b.turk === undefined || !!b.turk === ((civ || 'turk') === 'turk')));
// what each people calls the five ages (the Turks: AGES in data.js)
export const ageName = (i) => (AGES[i] ? AGES[i].name : '');   // (owner 2026-12-24: the same five names for every people)

export const POWERS = {
  umay: { id: 'umay', name: 'Umay’ın Şifası', desc: 'Seçtiğin yerdeki kendi askerlerin ve müttefiklerin canlarının %25’ini geri alır.', r: 8, help: true },
  ulgen: { id: 'ulgen', name: 'Ülgen’in Yıldırımı', desc: 'Seçtiğin yere yıldırım düşer: düşman birliklere 45, binalara 80 hasar.', r: 4.5 },
  erlik: { id: 'erlik', name: 'Erlik’in Ordusu', desc: 'Seçtiğin yerde 3 Baltacı belirir. Nüfus sınırına takılmaz.', r: 3 },
  kurgan: { id: 'kurgan', name: 'Yer Sarsıntısı', desc: 'Seçtiğin yerdeki düşman binalar canlarının %10’unu kaybeder.', r: 7 },
};

// the picks a player may take into this age: known ids of the age, each once, at most PICK_MAX
export function cleanPicks(picks, age, civ = null) {
  const out = [];
  if (Array.isArray(picks)) for (const id of picks) if (typeof id === 'string' && Object.prototype.hasOwnProperty.call(BOONS, id) && BOONS[id].age === age && (!civ || BOONS[id].turk === undefined || !!BOONS[id].turk === (civ === 'turk')) && !out.includes(id) && out.length < PICK_MAX) out.push(id);
  return out;
}
// an AI's picks: fixed by the match's seed, so every client takes the same ones
export function aiPicks(seed, pid, age, civ = 'turk') {
  const l = boonsOf(age, civ), k = ((Math.imul((seed | 0) ^ 0x5bd1e995, 31 + pid * 17 + age * 7) >>> 8) % l.length), step = 1 + ((k + pid + age) % (l.length - 1));
  return [l[k].id, l[(k + step) % l.length].id];
}
// every fx a player has besides his techs
export function kutFx(p) {
  const out = [];
  if (p.civ && Object.prototype.hasOwnProperty.call(CIVS, p.civ)) out.push(CIVS[p.civ].fx);
  for (const id of p.boons || []) if (BOONS[id] && BOONS[id].fx) out.push(BOONS[id].fx);
  return out;
}

// the age landed: its blessings start to work
export function grantBoons(g, p, tc, picks) {
  const got = cleanPicks(picks, p.age).filter((id) => !(p.boons || []).includes(id));
  if (!got.length) return got;
  p.boons = (p.boons || []).concat(got);
  g._mods(p); g._rescaleBuildings(p); g._rescaleUnits(p);
  for (const id of got) {
    const b = BOONS[id];
    if (b.power) p.powers = (p.powers || []).concat(b.power);
    for (const r in b.res || {}) p.res[r] = (p.res[r] || 0) + b.res[r];
    for (const t in b.units || {}) for (let i = 0; i < b.units[t]; i++) { const f = g._freeNear(tc.x + (i - 1) * 1.4, tc.z + tc.size / 2 + 2, p.id); g._addUnit(t, p.id, f.x, f.z); }
  }
  return got;
}

// a one-time power at (x, z). Attacks need the spot in the player's sight and wait for the end of the peace time.
export function castPower(g, pid, id, x, z) {
  const p = g.players[pid], P = POWERS[id];
  if (!p || p.defeated || p.spectator || !P || !(p.powers || []).includes(id)) return false;
  const N = g.map.size;
  if (!(x >= 0 && z >= 0 && x < N && z < N)) return false;
  if (!P.help) {
    if (g.isPeace()) return false;
    const tv = g._tv && g._tv.get(g.teamOf(pid));
    if (tv && tv[(z | 0) * N + (x | 0)] !== 2) return false;
  }
  const by = { owner: pid }, near = (e, r) => dhypot(e.x - x, e.z - z) <= r;
  if (id === 'umay') {
    let n = 0;
    for (const u of g.units) if (!u.dead && !u.aboard && !u.garrisoned && g.isAlly(pid, u.owner) && u.hp < u.maxHp && near(u, P.r)) { u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.25)); n++; }
    if (!n) return false;   // (nobody to heal there: the power is kept)
  } else if (id === 'ulgen') {
    for (const u of g.units.slice()) if (!u.dead && !u.aboard && !u.garrisoned && g.isEnemy(pid, u.owner) && near(u, P.r)) g._applyDamage(u, 45, by);
    for (const b of g.buildings.slice()) if (!b.dead && g.isEnemy(pid, b.owner) && near(b, P.r + b.size / 2)) g._applyDamage(b, 80, by);
  } else if (id === 'erlik') {
    if (!g.map.isWalkable(x | 0, z | 0)) return false;
    for (let i = 0; i < 3; i++) { const f = g._freeNear(x + (i % 3) * 1.3 - 1.3, z + ((i / 3) | 0) * 1.3, pid); g._addUnit('heavyinf', pid, f.x, f.z); }
  } else if (id === 'kurgan') {
    let n = 0;
    for (const b of g.buildings.slice()) if (!b.dead && g.isEnemy(pid, b.owner) && near(b, P.r + b.size / 2)) { n++; g._applyDamage(b, Math.round(b.maxHp * 0.1), by); }
    if (!n) return false;
  }
  p.powers = p.powers.slice(); p.powers.splice(p.powers.indexOf(id), 1);
  g.events.emit('power', { id, owner: pid, x, z });
  return true;
}

// once every few seconds: an AI uses a power where its army is fighting
export function aiPowers(g) {
  for (const p of g.players) {
    if (!p.isAI || p.defeated || !(p.powers && p.powers.length)) continue;
    for (const u of g.units) {
      if (u.owner !== p.id || u.dead || u.garrisoned || u.aboard || !u.order || u.order.type !== 'attack' || UNITS[u.type].cls === 'civil') continue;
      const t = g.entities.get(u.order.targetId); if (!t || t.dead) continue;
      let foes = 0, hurt = 0;
      for (const e of g.units) { if (e.dead || e.garrisoned || e.aboard) continue; if (g.isEnemy(p.id, e.owner) && dhypot(e.x - t.x, e.z - t.z) < 5) foes++; else if (e.owner === p.id && e.hp < e.maxHp * 0.6 && dhypot(e.x - u.x, e.z - u.z) < 8) hurt++; }
      if (p.powers.includes('umay') && hurt >= 4 && castPower(g, p.id, 'umay', u.x, u.z)) break;
      if (p.powers.includes('ulgen') && foes >= 5 && castPower(g, p.id, 'ulgen', t.x, t.z)) break;
      if (p.powers.includes('erlik') && foes >= 4 && castPower(g, p.id, 'erlik', u.x, u.z)) break;
      if (p.powers.includes('kurgan') && t.kind === 'building' && castPower(g, p.id, 'kurgan', t.x, t.z)) break;
      break;   // (one look per AI and turn: its first fighting soldier)
    }
  }
}

// ---------- the commander: he never dies. (owner 2026-12-25: "kumandan bayılmalı, bayıldıktan sonra hasar almamalı, 2 dakika sonra ayağa
// kalkmalı") Beaten, he faints and lies where he fell for HERO_REST seconds, then gets up at full health. While he lies there he counts as
// garrisoned (HERO_LIES, no building has that id): every rule that skips a unit inside a building skips him too, so nobody can aim at him,
// hit him, heal him or order him about, and whoever was striking him looks for the next foe.
export const HERO_LIES = -1;
export const fainted = (u) => !!u && u.type === HERO && !u.dead && !!u.garrisoned && u.heroT != null;
export function heroFall(g, u) {
  const sea = !!u.aboard || g.map.blocked[(u.z | 0) * g.map.size + (u.x | 0)] === 1;
  u.order = null; u.queue.length = 0; u.path = null; u.pk = null; u.targetId = null; u.state = 'idle'; u.sheltered = 0;
  if (u.aboard) { const s = g.entities.get(u.aboard); if (s && s.cargo) { const i = s.cargo.indexOf(u.id); if (i >= 0) s.cargo.splice(i, 1); } delete u.aboard; }
  if (sea) {   // his ship went down: he is washed up beside the nearest town centre, or on the nearest free ground
    let tc = null, bd = 1e9;
    for (const b of g.buildings) if (b.owner === u.owner && b.type === 'towncenter' && b.done && !b.dead) { const d = dhypot(b.x - u.x, b.z - u.z); if (d < bd) { bd = d; tc = b; } }
    const f = tc ? g._freeNear(tc.x, tc.z + tc.size / 2 + 1.5, u.owner) : g._freeNear(u.x, u.z, u.owner); u.x = f.x; u.z = f.z;
  }
  u.hp = 1; u.garrisoned = HERO_LIES; u.heroT = g.time + HERO_REST; u.anim = 'die'; u.deathTime = g.time;
  g.events.emit('heroFall', { e: u });
}
export function heroTick(g) {
  for (const u of g.units) {
    if (!fainted(u)) continue;
    if (g.time < u.heroT) { u.hp = Math.max(u.hp, Math.min(u.maxHp, Math.round(u.maxHp * (1 - (u.heroT - g.time) / HERO_REST)))); continue; }
    const tc = g.entities.get(u.garrisoned), f = g._freeNear(u.x, u.z + (tc ? tc.size / 2 + 1.5 : 0), u.owner);   // (tc: a match saved before 2026-12-25, when he rested inside)
    u.x = f.x; u.z = f.z; delete u.garrisoned; delete u.heroT; delete u.deathTime; u.anim = 'idle'; u.hp = u.maxHp; u.immT = g.time + 3;
    g.events.emit('heroBack', { e: u });
  }
}
// +HERO_AURA attack for soldiers of the commander's owner around him
export function heroBoost(g, u) {
  if (g._heroAt !== g.time) { g._heroAt = g.time; g._heroes = g.units.filter((e) => e.type === HERO && !e.dead && !e.garrisoned && !e.aboard); }
  for (const h of g._heroes) if (h.owner === u.owner && h !== u && dhypot(h.x - u.x, h.z - u.z) <= HERO_AURA_R) return 1 + HERO_AURA;
  return 1;
}
