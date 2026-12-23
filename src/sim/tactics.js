// Ötüken - battle tactics (owner 2026-12-22: "askerlere stratejik taktikler verilebilir olsun, her stratejik taktik için
// araştırma yapmak gereksin ve bazı şartlar aransın, hilal taktiği için en az 50 atlı 50 okçu 50 asker"). Each tactic is
// researched once (TECHS.t_<id>, at the Askeri Okul), needs a real army of the right soldiers among the selected ones,
// holds for a while and then has to rest. The effects are nudges, each with its price; the shape of the army is most of
// it. Pure simulation: no DOM, no three, deterministic.
import { dhypot } from './dmath.js';
import { UNITS } from '../data.js';

// need: how many of which soldiers (see KINDS) must be in the order; use: which soldiers it holds for
// dur / rest: seconds it lasts / before the same tactic can be ordered again
// atk, rate, speed, guard: attack, rate of fire, walking speed and damage taken, per kind of soldier or for 'all'
// (guard: { from: who the blow must come from, k }); foe: extra damage against these classes
export const TACTICS = {
  kalkan: { id: 'kalkan', name: 'Kalkan Duvarı', age: 2, need: { inf: 30 }, use: ['inf'], shape: 'shield', dur: 40, rest: 90,
    speed: { all: 0.8 }, guard: { from: 'shot', k: 0.85 },
    desc: 'Yaya askerler sıkışıp kalkanlarını birleştirir: oklardan %15 az hasar alırlar ama %20 yavaş yürürler.' },
  mizrak: { id: 'mizrak', name: 'Mızrak Duvarı', age: 2, need: { spear: 30 }, use: ['spear'], shape: 'shield', dur: 40, rest: 90,
    speed: { all: 0.75 }, guard: { from: 'cavalry', k: 0.88 }, foe: { cavalry: 1.12, titan: 1.12 },
    desc: 'Mızrakçılar uçlarını öne uzatır: atlılara ve titanlara %12 fazla vurur, atlılardan %12 az hasar alır ama %25 yavaş yürürler.' },
  kama: { id: 'kama', name: 'Atlı Kama Hücumu', age: 2, need: { cav: 30 }, use: ['cav'], shape: 'wedge', dur: 15, rest: 90,
    atk: { all: 1.12 }, speed: { all: 1.1 }, guard: { from: 'all', k: 1.06 },
    desc: 'Atlılar ok ucu gibi dizilip saflara dalar: 15 saniye %12 güçlü vurur, %10 hızlı koşar ama %6 fazla hasar alırlar.' },
  ok: { id: 'ok', name: 'Ok Yağmuru', age: 2, need: { arch: 40 }, use: ['arch'], shape: 'line', dur: 20, rest: 90,
    rate: { all: 1.12 }, speed: { all: 0.5 },
    desc: 'Okçular yerlerini sabitleyip aralıksız atar: 20 saniye %12 hızlı ok atarlar ama yarı hızda yürürler.' },
  vurkac: { id: 'vurkac', name: 'Vur-Kaç', age: 3, need: { harch: 30 }, use: ['harch'], shape: 'loose', dur: 30, rest: 90,
    speed: { all: 1.06 }, moveFire: 0.5,
    desc: 'Atlı okçular dağılıp at sırtında geri dönerek ateş eder: 30 saniye boyunca yürürken de yarı güçle ok atarlar.' },
  hilal: { id: 'hilal', name: 'Hilal Taktiği', age: 3, need: { cav: 50, arch: 50, inf: 50 }, use: ['cav', 'arch', 'inf'], shape: 'crescent', dur: 45, rest: 180,
    atk: { all: 1.08 }, speed: { cav: 1.1, harch: 1.1 },
    desc: 'Yayalar ortada durur, okçular arkadan atar, atlılar iki kanattan sarar: 45 saniye herkes %8 güçlü vurur, atlılar %10 hızlı koşar.' },
  kusatma: { id: 'kusatma', name: 'Kuşatma Düzeni', age: 3, need: { siege: 5, inf: 30 }, use: ['siege', 'inf'], shape: 'siege', dur: 60, rest: 150,
    speed: { siege: 1.1 }, foe: { building: 1.1 }, guard: { from: 'building', k: 0.88 },
    desc: 'Yaya askerler mancınıklara siper olur: 60 saniye binalara %10 fazla vurur, kule ve kalelerden %12 az hasar alırlar.' },
  hucum: { id: 'hucum', name: 'Büyük Hücum', age: 4, need: { hero: 1, all: 120 }, use: ['all', 'hero'], shape: 'line', dur: 25, rest: 240,
    atk: { all: 1.06 }, speed: { all: 1.08 },
    desc: 'Kumandan bütün orduyu öne sürer: 25 saniye herkes %6 güçlü vurur ve %8 hızlı koşar. Kumandanın orada olması gerekir.' },
};
export const TACTIC_IDS = Object.keys(TACTICS);
export const tacTech = (id) => 't_' + id;
// the kinds a tactic counts, as the screen names them
export const KINDS = { inf: 'yaya asker', spear: 'mızrakçı', cav: 'atlı', arch: 'okçu', harch: 'atlı okçu', siege: 'kuşatma silahı', hero: 'kumandan', all: 'asker' };
const SPEARS = { spearman: 1, bayonet: 1 };
const REACH = 26;   // tiles from the army's middle: farther soldiers do not count

export function kindOf(type, k) {
  const d = UNITS[type];
  if (!d || d.titan || d.naval || !(d.atk > 0) || d.cls === 'civil') return false;
  const hero = type === 'kumandan';
  switch (k) {
    case 'hero': return hero;
    case 'all': return !hero;
    case 'inf': return !hero && d.cls === 'infantry';
    case 'spear': return !!SPEARS[type];
    case 'cav': return d.cls === 'cavalry' && type !== 'bozkurt';
    case 'harch': return type === 'atliokcu';
    case 'arch': return d.cls === 'ranged' && !d.naval;
    case 'siege': return d.cls === 'siege';
    default: return false;
  }
}
const live = (u) => u && u.kind === 'unit' && !u.dead && !u.aboard && !u.garrisoned;

// the tactic a unit is in now, or null
export const tacOf = (g, u) => (u.tac && g.time < u.tacT && TACTICS[u.tac]) || null;
const pick = (m, u) => { if (!m) return 1; if (m.all != null) return m.all; for (const k in m) if (kindOf(u.type, k)) return m[k]; return 1; };
export const tacAtk = (g, u, target) => {
  const t = tacOf(g, u); if (!t) return 1;
  let k = pick(t.atk, u);
  if (t.foe && target) { const d = target.kind === 'unit' ? UNITS[target.type] : null, c = target.kind === 'building' ? 'building' : d ? (d.titan ? 'titan' : d.cls) : ''; if (t.foe[c]) k *= t.foe[c]; }
  return k;
};
export const tacRate = (g, u) => { const t = tacOf(g, u); return t ? pick(t.rate, u) : 1; };
export const tacSpeed = (g, u) => { const t = tacOf(g, u); return t ? pick(t.speed, u) : 1; };
// how much of a blow reaches a soldier in a tactic (by: who struck, proj: with what)
export function tacGuard(g, u, by, proj) {
  const t = tacOf(g, u); if (!t || !t.guard) return 1;
  const f = t.guard.from;
  if (f === 'all') return t.guard.k;
  if (f === 'building') return by && by.kind === 'building' ? t.guard.k : 1;
  if (f === 'shot') return proj === 'arrow' ? t.guard.k : 1;
  return by && by.kind === 'unit' && UNITS[by.type] && UNITS[by.type].cls === f ? t.guard.k : 1;
}

// what a selection still lacks for a tactic: { ok, why, have: { kind: [have, need] }, wait }
// why: 'tech' (not researched), 'wait' (still resting), 'men' (too few of them), 'on' (already in it)
export function tacCheck(g, pid, id, units) {
  const T = TACTICS[id], p = g.players[pid], us = units.filter((u) => live(u) && u.owner === pid), have = {};
  let cx = 0, cz = 0; for (const u of us) { cx += u.x; cz += u.z; } if (us.length) { cx /= us.length; cz /= us.length; }
  const near = us.filter((u) => dhypot(u.x - cx, u.z - cz) <= REACH);
  let men = true;
  for (const k in T.need) { let n = 0; for (const u of near) if (kindOf(u.type, k)) n++; have[k] = [n, T.need[k]]; if (n < T.need[k]) men = false; }
  const wait = Math.max(0, ((p.tacT && p.tacT[id]) || 0) - g.time);
  const why = !p.techs.has(tacTech(id)) ? 'tech' : wait > 0 ? 'wait' : !men ? 'men' : '';
  return { ok: !why, why, have, wait, cx, cz, near };
}
// order the tactic for these soldiers: they take its shape where they stand if no fight is near, else go on fighting in it
export function castTactic(g, pid, id, units) {
  if (!Object.prototype.hasOwnProperty.call(TACTICS, id)) return false;
  const T = TACTICS[id], c = tacCheck(g, pid, id, units); if (!c.ok) return false;
  const p = g.players[pid], men = c.near.filter((u) => T.use.some((k) => kindOf(u.type, k)));
  p.tacT = Object.assign({}, p.tacT); p.tacT[id] = g.time + T.dur + T.rest;
  for (const u of men) { u.tac = id; u.tacT = g.time + T.dur; }
  let foe = null, bd = 28 * 28;
  if (!g.isPeace()) for (const e of g.units) { if (!live(e) || !g.isEnemy(pid, e.owner)) continue; const d = (e.x - c.cx) * (e.x - c.cx) + (e.z - c.cz) * (e.z - c.cz); if (d < bd) { bd = d; foe = e; } }
  if (!foe || bd > 15 * 15) {
    const h = men.find((u) => u.order && u.order.type === 'move'), aim = foe || (h && h.order) || { x: c.cx, z: c.cz + 1 };
    if (!h) g.cmdMove(men.map((u) => u.id), c.cx, c.cz, false, foe ? 'am' : null, [aim.x - c.cx, aim.z - c.cz]);
  }
  g.events.emit('tactic', { id, owner: pid, x: c.cx, z: c.cz, n: men.length });
  return true;
}
// the shape most of a moving group is in ('' = none)
export function tacShape(g, us) {
  const n = {}; for (const u of us) { const t = tacOf(g, u); if (t) n[t.shape] = (n[t.shape] || 0) + 1; }
  for (const k in n) if (n[k] * 2 > us.length) return k;
  return '';
}
// the spots of a shape round (0, 0), in tiles: [unit, right, back]
export function tacSpots(shape, us) {
  const out = [], is = (u, k) => kindOf(u.type, k);
  const block = (l, cols, sp, back0) => { let r = 0; for (let i = 0; i < l.length; r++) { const row = l.slice(i, i + cols); i += cols; row.forEach((u, j) => out.push([u, (j - (row.length - 1) / 2) * sp, back0 + r * sp])); } return back0 + r * sp; };
  if (shape === 'shield') { block(us, Math.max(4, Math.ceil(us.length / 3)), 0.95, 0); return out; }   // three deep, shoulder to shoulder
  if (shape === 'loose') { const cols = Math.max(3, Math.ceil(Math.sqrt(us.length * 1.6))); us.forEach((u, i) => { const r = (i / cols) | 0; out.push([u, ((i % cols) - (cols - 1) / 2) * 2.4 + (r % 2 ? 1.2 : 0), r * 2]); }); return out; }
  if (shape === 'siege') {
    const eng = us.filter((u) => is(u, 'siege')), men = us.filter((u) => !is(u, 'siege')), b = block(men, Math.max(6, Math.ceil(men.length / 2)), 1.15, 0);
    block(eng, Math.max(2, Math.min(6, eng.length)), 2.6, b + 1.6); return out;
  }
  if (shape === 'crescent') {
    // foot in the middle, archers behind them, the riders on two horns bent forward round the foe
    const cav = us.filter((u) => is(u, 'cav')), arch = us.filter((u) => is(u, 'arch')), foot = us.filter((u) => !is(u, 'cav') && !is(u, 'arch'));
    const cols = Math.max(6, Math.ceil(foot.length / 3)), W = cols * 1.15 / 2, b = block(foot, cols, 1.15, 0);
    block(arch, Math.max(6, Math.ceil(arch.length / 3)), 1.15, b + 0.8);
    const ranks = cav.length > 80 ? 3 : 2;
    cav.forEach((u, i) => {
      const s = i % 2 ? 1 : -1, j = (i / 2) | 0, f = (j / ranks) | 0, w = j % ranks, a = Math.min(1.45, f * 0.13), R = 11 + w * 1.3;
      // (a quarter circle from the foot's flank forward; sine and cosine by short series: the same on every machine)
      const a2 = a * a, sn = a * (1 - a2 / 6 * (1 - a2 / 20 * (1 - a2 / 42))), cs = 1 - a2 / 2 * (1 - a2 / 12 * (1 - a2 / 30));
      out.push([u, s * (W + 1.5 + R * sn), R * cs - 11 - (a >= 1.45 ? (f - 11) * 1.4 : 0)]);
    });
    return out;
  }
  return null;
}
// horse archers of a Vur-Kaç shoot at half strength while they ride (called from the walking unit's turn)
export function tacMoveFire(g, u) {
  const t = tacOf(g, u); if (!t || !t.moveFire || u.cd > 0 || g.isPeace()) return;
  const d = UNITS[u.type]; if (!(d.range > 0)) return;
  const e = g._acquire(u, g._wRange(u), true);
  if (!e || e.dead) { u.cd = 0.4; return; }
  const m = g.players[u.owner].mods;
  u.cd = d.rof; u.attackT = g.time;
  const dmg = Math.max(1, Math.round(g._dmg(d.atk + (m.atk[d.cls] || 0), d.bonus, false, e) * (1 + (m.atkMul[d.cls] || 0)) * t.moveFire));
  g.events.emit('attack', { attacker: u, target: e, ranged: true });
  g._fire(u, e, dmg, d.proj);
}
// once every few seconds: an AI orders the best tactic it knows for its army in a fight
export function aiTactics(g) {
  for (const p of g.players) {
    if (!p.isAI || p.defeated || !TACTIC_IDS.some((id) => p.techs.has(tacTech(id)))) continue;
    const h = g.units.find((u) => u.owner === p.id && live(u) && u.order && u.order.type === 'attack' && kindOf(u.type, 'all'));
    if (!h) continue;
    const us = g.units.filter((u) => u.owner === p.id && live(u) && dhypot(u.x - h.x, u.z - h.z) < 18);
    if (us.some((u) => tacOf(g, u))) continue;
    for (const id of ['hilal', 'hucum', 'kusatma', 'kama', 'ok', 'mizrak', 'kalkan', 'vurkac']) if (castTactic(g, p.id, id, us)) break;
  }
}
