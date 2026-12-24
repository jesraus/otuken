// Ötüken - who speaks with which voice (src/voice-lines.js, voice() in src/audio.js), the titans' calls and the menu's songs.
// Run: node test/voices-test.mjs
import fs from 'node:fs';
let bad = 0;
const ok = (c, t) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + t); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const missing = [], fetched = [];
globalThis.fetch = async (url) => { const f = String(url).split('?')[0].replace(/^.*?assets\//, 'assets/'); fetched.push(f); const there = fs.existsSync(f); if (!there) missing.push(f); return { ok: there, arrayBuffer: async () => Object.assign(new ArrayBuffer(8), { file: f }) }; };
const live = new Set();
const par = () => ({ value: 1, setTargetAtTime() {}, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} });
const node = () => ({ connect() {}, disconnect() {}, addEventListener() {}, gain: par(), pan: par(), playbackRate: par(), frequency: par(), Q: par(), threshold: par(), knee: par(), ratio: par(), attack: par(), release: par(),
  start() { live.add(this); last = this; }, stop() { live.delete(this); } });
let last = null;
class AC { constructor() { this.state = 'running'; this.currentTime = 100; this.destination = {}; }
  createGain() { return node(); } createDynamicsCompressor() { return node(); } createBufferSource() { return node(); } createStereoPanner() { return node(); } createBiquadFilter() { return node(); }
  decodeAudioData(arr, done) { const b = { duration: 1, file: arr.file }; if (done) done(b); return Promise.resolve(b); } resume() { return Promise.resolve(); } addEventListener() {} }
globalThis.window = { AudioContext: AC };
const { AudioManager, MENU_TRACKS } = await import('../src/audio.js');
const { VO_CAST, VO_COUNTS } = await import('../src/voice-lines.js');
const { UNITS } = await import('../src/data.js');
const { CIV_IDS } = await import('../src/sim/kut.js');

console.log('the list');
ok(Object.entries(VO_COUNTS).every(([k, n]) => Array.from({ length: n }, (_, i) => fs.existsSync(`assets/sfx/vo/${k}${i + 1}.mp3`)).every(Boolean)), 'every line in the list is a file');
for (const l of ['tr', 'en']) {
  const c = VO_CAST[l], heroes = CIV_IDS.map((v) => c['ku' + v] && c['ku' + v].join());
  ok(heroes.every(Boolean) && new Set(heroes).size === CIV_IDS.length, l + ': every people\'s commander sounds different: ' + heroes.join(' '));
  ok(!c.erkek.some((v) => c.kadin.includes(v)), l + ': village men and women differ');
  ok(new Set(['yaya', 'agir', 'okcu', 'atli', 'kusatma', 'saman', 'gemi'].map((r) => c[r].join())).size === 7, l + ': seven kinds of soldiers, seven voices');
  ok(Object.values(c).flat().every((v) => ['select', 'move'].every((k) => VO_COUNTS[`${v.split('@')[0]}_${l}_${k}`])), l + ': every voice has its answers');
}

const a = new AudioManager(); await a.init(); a.demo = false;
const units = new Map(), game = { me: 0, players: [{ civ: 'turk' }], units: [], events: { on() {}, off() {} }, getEntity: (id) => units.get(id) };
a.attach(game);
for (let i = 0; i < 900 && !a._ready; i++) await sleep(5);
await sleep(80);
const u = (id, type, naval) => { const e = { id, type, naval, kind: 'unit', owner: 0, x: 0, z: 0, dead: false }; units.set(id, e); return e; };
const said = async (e, kind) => { a.voice([e.id], kind); await sleep(25); last = null; a.ctx.currentTime += 20; a.voice([e.id], kind); return last && last.buffer ? last.buffer.file.split('/').pop().replace('.mp3', '') : ''; };

console.log('in a match');
ok(!fetched.some((f) => f.includes('/vo/' + VO_CAST.tr.gemi[0] + '_')), 'a ship\'s captain is not loaded before there is a ship');
let wrong = [], id = 100;
for (const civ of CIV_IDS) {
  game.players[0].civ = civ; a.attach(game);
  for (const r in VO_CAST.tr) a._voNeed(r);   // (in the game: when the first of a kind is trained)
  for (let i = 0; i < 400 && (a._voQ.length || a._voRun); i++) await sleep(5);
  for (const t of Object.keys(UNITS)) for (const kind of ['select', 'move', 'attack']) {
    if (['bozkurt', 'tepegoz', 'tugrul', 'evren'].includes(t)) continue;
    const e = u(id++, t, UNITS[t].naval), f = await said(e, kind), want = (a._voFor(e) || '').split('@')[0];
    if (!f.startsWith(want + '_tr_')) wrong.push([civ, t, kind, f].join(' '));
  }
}
ok(!wrong.length, 'every unit of every people answers with its own voice ' + wrong.slice(0, 5).join(' | '));
const seq = []; const s1 = u(9001, 'spearman'); for (let i = 0; i < 12; i++) seq.push(await said(s1, 'select'));
ok(seq.every((x, i) => !i || x !== seq[i - 1]), 'the same line never twice in a row');

console.log('titans');
wrong = [];
const kinds = { tepegoz: /^dev_/, evren: /^ejder_/, tugrul: /^kartal_/ };
for (const civ of CIV_IDS) {
  game.players[0].civ = civ; const got = [];
  for (const t in kinds) { const re = t === 'tugrul' && civ === 'bizans' ? /^kimera_/ : t === 'tugrul' && civ === 'cin' ? /^tilki_/ : kinds[t], e = u(id++, t);
    a.voice([1e6], 'select'); a._crLast = 0; a.ctx.currentTime += 20; last = null; a.voice([e.id], 'select'); const x = last?.buffer?.file.split('/').pop() || '';
    a.ctx.currentTime += 20; last = null; a.voice([e.id], 'attack'); const y = last?.buffer?.file.split('/').pop() || ''; got.push(x, y); if (!re.test(x) || !re.test(y)) wrong.push(civ + ' ' + t); }
  ok(!wrong.length, civ + ': ' + got.join(' ').replaceAll('.mp3', ''));
}
game.players[0].civ = 'turk';
const hasSay = !!VO_COUNTS.tg_tr_select;
console.log('  ' + (hasSay ? 'Tepegöz\'s sentence is there' : 'note: Tepegöz\'s "Emrin olsun" (vo/tg_tr_select1) is not made yet, he only growls'));
const tp = u(id++, 'tepegoz'); a._crLast = 0; a.ctx.currentTime += 20; a.voice([tp.id], 'select'); a.ctx.currentTime += 20; last = null; a.voice([tp.id], 'select');
ok((last?.buffer?.file || '').includes(hasSay ? 'tg_tr_select1' : 'dev_'), 'clicked again: ' + (hasSay ? 'the sentence' : 'a growl'));

console.log('the menu\'s songs');
live.clear(); a.attach(null); a.demo = true; a.setMenuMusic(true); await sleep(60);
const songs = () => [...live].filter((n) => n.buffer?.file?.includes('music/')).map((n) => n.buffer.file.split('/').pop());
const first = a.menuSong().id;
ok(MENU_TRACKS[0].id === 'bir-at-gordum' && MENU_TRACKS[0].from === 17, 'the artist\'s song is the first, from second 17');
ok(songs().length === 1, 'one song plays: ' + songs());
a.nextMenuSong(1); await sleep(1650);
ok(a.menuSong().id !== first && songs().length === 1 && songs()[0].includes(a.menuSong().id), 'the next one alone: ' + songs());
for (let i = 0; i < 6; i++) { a.nextMenuSong(i % 2 ? 1 : -1); await sleep(8); }
await sleep(1700);
ok(songs().length === 1 && songs()[0].includes(a.menuSong().id), 'six quick clicks: still one song: ' + songs());
a.nextMenuSong(1); a.setMenuMusic(false); a.demo = false; a.attach(game); await sleep(1650); a.ctx.currentTime += 8; a._updateMusic(); await sleep(20);
ok(!songs().some((f) => MENU_TRACKS.some((t) => t.file.endsWith(f))), 'none of them in a match');
ok(!missing.length, 'no missing file asked for ' + missing.slice(0, 5).join(' '));
console.log(bad ? 'FAILED ' + bad : 'ALL OK');
process.exit(bad ? 1 : 0);
