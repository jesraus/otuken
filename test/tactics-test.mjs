// Battle tactics (src/sim/tactics.js, owner 2026-12-22). node test/tactics-test.mjs
import { Game } from '../src/sim/game.js';
import { TECHS, BUILDINGS, UNITS } from '../src/data.js';
import { TACTICS, TACTIC_IDS, KINDS, tacTech, tacCheck, tacOf, tacAtk, tacRate, tacSpeed, tacGuard, tacSpots } from '../src/sim/tactics.js';
import { HERO } from '../src/sim/kut.js';

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? '  ok   ' : '  FAIL ') + m); return !!c; };
const make = (o = {}) => { const g = new Game({ mapSize: 160, enemies: 1, difficulty: 'easy', seed: 11, startRes: 'high', mapType: 'plains', ...o }); g.ais.length = 0; return g; };
const run = (g, s) => { for (let i = 0; i < s * 30; i++) g.update(1 / 30); };
const army = (g, o, x = 80, z = 80) => { const l = []; let i = 0; for (const t in o) for (let k = 0; k < o[t]; k++, i++) { const f = g._freeNear(x + (i % 14) - 7, z + ((i / 14) | 0) - 5, 0); l.push(g._addUnit(t, 0, f.x, f.z)); } return l; };

for (const id of TACTIC_IDS) {
  const T = TACTICS[id], t = TECHS[tacTech(id)];
  if (!t || t.age !== T.age || t.tactic !== id || t.name !== T.name || !JSON.stringify(BUILDINGS.academy).includes(`"${t.id}"`)) ok(false, id + ": its research");
  for (const k in T.need) if (!KINDS[k] || !t.desc.includes(String(T.need[k])) && T.need[k] > 1) ok(false, `${id}: the research text names ${T.need[k]} ${KINDS[k]}`);
  for (const m of [T.atk, T.rate, T.foe]) for (const k in m || {}) if (m[k] > 1.12) ok(false, id + ' is too strong');
}
ok(!fails.length && TACTIC_IDS.length === 8, 'eight tactics, each with its research and honest numbers, none over 12 percent');

const g = make(), p = g.players[0];
const men = army(g, { knight: 25, lightcav: 25, archer: 50, swordsman: 30, spearman: 19 }), ids = () => men.map(u => u.id);
ok(!g.cmdTactic(ids(), 'hilal') && tacCheck(g, 0, 'hilal', men).why === 'tech', 'Hilal: not before its research');
p.techs.add(tacTech('hilal'));
ok(!g.cmdTactic(ids(), 'hilal') && tacCheck(g, 0, 'hilal', men).why === 'men' && tacCheck(g, 0, 'hilal', men).have.inf[0] === 49, 'Hilal: 49 foot soldiers are not enough');
men.push(...army(g, { swordsman: 1 }, 80, 86));
ok(g.execCommand ? g.execCommand(0, 'cmdTactic', [ids(), 'hilal']) : g.cmdTactic(ids(), 'hilal'), 'Hilal: 50 riders, 50 archers, 50 foot');
ok(men.every(u => tacOf(g, u) === TACTICS.hilal), 'all of them are in it');
ok(tacAtk(g, men[0], null) === 1.08 && tacSpeed(g, men[0]) === 1.1 && tacSpeed(g, men[149]) === 1, 'they strike 8 percent harder, the riders are faster');
ok(!g.cmdTactic(ids(), 'hilal') && tacCheck(g, 0, 'hilal', men).why === 'wait', 'then it rests');
ok(!g.cmdTactic(ids(), 'constructor') && !g.cmdTactic(ids(), '__proto__') && !g.cmdTactic([], 'hilal'), 'junk is refused');
{
  const s = Game.deserialize(g.serialize()); s.ais.length = 0; ok(s.hash() === g.hash() && s.units.filter(u => u.tac === 'hilal').length === 150 && s.players[0].tacT.hilal === p.tacT.hilal, 'saved and loaded alike');
  const at = tacSpots('crescent', men), c = at.filter(a => UNITS[a[0].type].cls === 'cavalry'), f = at.filter(a => UNITS[a[0].type].cls === 'infantry'), r = at.filter(a => UNITS[a[0].type].cls === 'ranged');
  const mx = (l, k, w) => Math[w](...l.map(a => a[k]));
  ok(at.length === 150 && at.every(a => Number.isFinite(a[1]) && Number.isFinite(a[2])), 'a spot for everybody');
  ok(mx(c, 1, 'min') < mx(f, 1, 'min') && mx(c, 1, 'max') > mx(f, 1, 'max') && mx(r, 2, 'min') > mx(f, 2, 'max') && mx(c, 2, 'min') < -8, 'riders on both wings bent forward, archers behind the foot');
  let near = 0; for (let i = 0; i < at.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(at[i][1] - at[j][1], at[i][2] - at[j][2]) < 0.7) near++;
  ok(near === 0, 'nobody stands on another (' + near + ')');
}
run(g, 20);
{
  const cav = men.filter(u => UNITS[u.type].cls === 'cavalry'), foot = men.filter(u => UNITS[u.type].cls === 'infantry'), av = (l, k) => l.reduce((s, u) => s + u[k], 0) / l.length, w = (l) => Math.max(...l.map(u => u.x)) - Math.min(...l.map(u => u.x));
  ok(w(cav) > w(foot) + 8 && Math.abs(av(cav, 'x') - av(foot, 'x')) < 6, `the crescent stands on the field (${w(cav).toFixed(0)} against ${w(foot).toFixed(0)} tiles wide)`);
}
run(g, 27); ok(men.every(u => !tacOf(g, u)) && tacSpeed(g, men[0]) === 1, 'after 45 seconds it is over');
{ // the others
  const h = make(), q = h.players[0]; for (const id of TACTIC_IDS) q.techs.add(tacTech(id));
  const sp = army(h, { spearman: 30 }), foe = h._addUnit('knight', 1, 84, 84), arc = h._addUnit('archer', 1, 85, 84);
  ok(h.cmdTactic(sp.map(u => u.id), 'mizrak') && tacAtk(h, sp[0], foe) === 1.12 && tacAtk(h, sp[0], arc) === 1 && tacGuard(h, sp[0], foe, null) === 0.88 && tacGuard(h, sp[0], arc, 'arrow') === 1, 'Mızrak Duvarı: against riders only');
  ok(h.cmdTactic(sp.map(u => u.id), 'kalkan') && tacGuard(h, sp[0], arc, 'arrow') === 0.85 && tacGuard(h, sp[0], foe, null) === 1, 'Kalkan Duvarı: against arrows only');
  const a = army(h, { archer: 40 }, 60, 60); ok(h.cmdTactic(a.map(u => u.id), 'ok') && tacRate(h, a[0]) === 1.12 && tacSpeed(h, a[0]) === 0.5, 'Ok Yağmuru: faster arrows, slow feet');
  const k = army(h, { knight: 30 }, 50, 90); ok(h.cmdTactic(k.map(u => u.id), 'kama') && tacAtk(h, k[0], null) === 1.12, 'Atlı Kama Hücumu');
  const big = army(h, { swordsman: 120 }, 100, 60), hero = h.units.find(u => u.type === HERO && u.owner === 0);
  ok(!h.cmdTactic(big.map(u => u.id), 'hucum'), 'Büyük Hücum: not without the commander');
  hero.x = 100; hero.z = 62; ok(h.cmdTactic(big.map(u => u.id).concat(hero.id), 'hucum'), 'Büyük Hücum: with him');
  const s = army(h, { catapult: 5, swordsman: 30 }, 110, 110), b = h.buildings.find(x => x.owner === 1);
  ok(h.cmdTactic(s.map(u => u.id), 'kusatma') && Math.abs(tacAtk(h, s[0], b) - 1.1) < 1e-9 && tacGuard(h, s[9], b, 'arrow') === 0.88, 'Kuşatma Düzeni: against buildings');
}
{ // horse archers shoot while they ride
  const h = make(); h.players[0].techs.add('t_vurkac'); const r = army(h, { atliokcu: 30 }, 70, 70), t = h._addUnit('swordsman', 1, 80, 70); t.hp = t.maxHp = 1e5; t.stance = 3;
  let shots = 0; h.events.on('attack', e => { if (e.attacker.owner === 0 && e.attacker.type === 'atliokcu' && e.attacker.anim === 'walk') shots++; });
  ok(h.cmdTactic(r.map(u => u.id), 'vurkac'), 'Vur-Kaç'); h.cmdMove(r.map(u => u.id), 96, 74); run(h, 6); ok(shots > 5 && t.hp < t.maxHp, `they shoot while riding (${shots} arrows)`);
}
{ // two games given the same orders stay the same
  const two = [0, 1].map(() => { const h = make(); h.players[0].techs.add('t_kalkan'); const u = army(h, { swordsman: 36 }); h.cmdTactic(u.map(x => x.id), 'kalkan'); h.cmdMove(u.map(x => x.id), 70, 90); run(h, 8); return h.hash(); });
  ok(two[0] === two[1], 'the same orders: the same game');
}
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall ok'); process.exit(fails.length ? 1 : 0);
