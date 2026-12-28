// Ötüken audio manager. Web Audio API: recorded samples (see assets/sfx/LICENSES.md) and, for the Turkish-myth / steppe
// sounds (kös and davul, kopuz, tüngür, throat singing, Bozkurt, the titans) and both music tracks, files synthesized
// from scratch by tools/gen-myth-audio.mjs (no samples).
// Never throws: missing files / missing AudioContext simply result in silence.

import { openingKnob } from './ui/ses-ui.js';
import { fetchAsset } from './cdn.js';
import { tr, LANG } from './i18n.js';
import { VO_CAST, VO_COUNTS } from './voice-lines.js';
import { isWorker } from './data.js';

const BASE = 'sfx/';   // (under assets/: from jsDelivr on the live site, src/cdn.js)

// Logical sound -> { files, vol, cat, minGap (s), pitch (+- fraction), range (world tiles, 0 = non positional) }
const SOUNDS = {
  // gathering
  // (chop2 / chop3 were dropped: hissy recordings, most of their energy above 4 kHz - the owner's "gırç gırç")
  chop:      { files: ['chop1'], vol: 0.34, minGap: 0.3, range: 34, pitch: 0.1 },
  pick:      { files: ['thud1', 'thud2', 'thud3'], vol: 0.2, minGap: 0.5, range: 30, rate: 0.85 },
  rustle:    { files: ['rustle1', 'rustle2', 'rustle3'], vol: 0.3, minGap: 0.3, range: 28 },
  deposit:   { files: ['coins1', 'coins2'], vol: 0.05, minGap: 1.5, range: 26 },
  // building
  // (solid wooden knocks; hammer1-3 were creaky door-close recordings, the owner's "gırç" while building)
  hammer:    { files: ['tool_hit1', 'arrow_wood1', 'arrow_wood2', 'bld_hit2'], vol: 0.66, minGap: 0.12, range: 36, pitch: 0.08 },
  buildDone: { files: ['hammer4', 'bld_hit2'], vol: 0.72, minGap: 0.3, range: 60 },   // (latch: a hissy metal latch, dropped)
  treeFall:  { files: ['creak1', 'creak2'], vol: 0.6, minGap: 0.3, range: 40 },
  // combat (real recordings, see LICENSES.md). combat: 1 = shares the MAX_COMBAT voice cap, 2 = big one-shot (counted, never dropped by the cap)
  // melee contact, picked by attacker / target in attach()
  swordClash:  { files: ['sword_clash1', 'sword_clash2', 'sword_clash3', 'sword_clash4', 'sword_clash5', 'sword_clash6'], vol: 0.6, minGap: 0.09, range: 40, pitch: 0.05, combat: 1 },
  heavyClang:  { files: ['heavy_clang1', 'heavy_clang2', 'heavy_clang3'], vol: 0.62, minGap: 0.09, range: 42, pitch: 0.05, combat: 1 },
  spearHit:    { files: ['spear_hit1', 'spear_hit2', 'spear_hit3'], vol: 0.58, minGap: 0.09, range: 40, pitch: 0.05, combat: 1 },
  armorHit:    { files: ['armor_hit1', 'armor_hit2', 'armor_hit3'], vol: 0.45, minGap: 0.09, range: 40, pitch: 0.05, combat: 1 },
  fleshHit:    { files: ['flesh_hit1', 'flesh_hit2', 'flesh_hit3'], vol: 0.55, minGap: 0.09, range: 38, pitch: 0.05, combat: 1 },
  cavHit:      { files: ['cav_hit1', 'cav_hit2'], vol: 0.6, minGap: 0.09, range: 42, pitch: 0.05, combat: 1 },
  toolHit:     { files: ['tool_hit1', 'tool_hit2', 'tool_hit3'], vol: 0.5, minGap: 0.09, range: 36, pitch: 0.05, combat: 1 },
  bldHit:      { files: ['bld_hit1', 'bld_hit2'], vol: 0.5, minGap: 0.09, range: 40, pitch: 0.05, combat: 1 },
  ram:         { files: ['ram_hit1', 'ram_hit2'], vol: 0.75, minGap: 0.15, range: 48, pitch: 0.05, rate: 0.92, combat: 1 },
  // ranged release
  bow:         { files: ['arrow_volley_px'], vol: 0.55,   // (owner: archers firing = his pick, 'Many Arrows Flying By' from Pixabay, one at a time)
                minGap: 3.2, range: 38, pitch: 0.05, combat: 1 },
  crossbow:    { files: ['xbow_shot1'], vol: 0.45, minGap: 0.06, range: 40, pitch: 0.05, combat: 1 },
  // (Turkish myth: no gunpowder - musket / rifle / cannon / explosion dropped, nothing fires them any more)
  catapult:    { files: ['catapult1', 'catapult2'], vol: 0.6, minGap: 0.15, range: 50, pitch: 0.05, combat: 1 },
  // projectile impacts
  arrowWood:   { files: ['arrow_wood1', 'arrow_wood2'], vol: 0.45,   // (owner: arrow impact from Pixabay)
               minGap: 0.06, range: 34, pitch: 0.05, combat: 1 },
  arrowFlesh:  { files: ['arrow_flesh1', 'arrow_flesh2'], vol: 0.45, minGap: 0.06, range: 34, pitch: 0.05, combat: 1 },
  stoneCrash:  { files: ['stone_crash1', 'stone_crash2'], vol: 0.65, minGap: 0.12, range: 60, pitch: 0.05, combat: 2 },
  // deaths
  death:       { files: ['death_grunt1', 'death_grunt2', 'death_grunt3', 'death_grunt4'], vol: 0.45, minGap: 0.15, range: 36, pitch: 0.05, combat: 1 },
  shipSink:    { files: ['ship_sink1', 'ship_sink2'], vol: 0.7, minGap: 0.5, range: 70, pitch: 0.05, combat: 2 },
  collapseSmall: { files: ['collapse_small'], vol: 0.7, minGap: 0.3, range: 65, pitch: 0.05, combat: 2 },
  collapseLarge: { files: ['collapse_large'], vol: 0.8, minGap: 0.4, range: 75, pitch: 0.05, combat: 2 },
  fire:      { files: ['fire1'], vol: 0.4, minGap: 1.0, range: 40 },
  // Turkish myth creatures (synthesized, tools/gen-myth-audio.mjs): Bozkurt the grey wolf, the titans Tepegöz, Tuğrul, Evren; the serpents of the caves
  wolfSnarl:   { files: ['wolf_snarl1', 'wolf_snarl2', 'wolf_snarl3'], vol: 0.5, minGap: 0.3, range: 38, pitch: 0.08, combat: 1 },
  wolfYelp:    { files: ['wolf_yelp1', 'wolf_yelp2'], vol: 0.45, minGap: 0.3, range: 36, pitch: 0.08, combat: 1 },
  wolfHowl:    { files: ['wolf_howl1', 'wolf_howl2'], vol: 0.5, minGap: 3, range: 60, pitch: 0.04 },
  wolfFar:     { files: ['wolf_howl1', 'wolf_howl2'], vol: 0.1, minGap: 90, range: 0, rate: 0.94, pitch: 0.04 },   // rare, far off, over the woods (see _startAmbient)
  tepegozRoar: { files: ['tepegoz_roar1', 'tepegoz_roar2'], vol: 0.6, minGap: 4, range: 70, pitch: 0.05 },
  evrenRoar:   { files: ['evren_roar1'], vol: 0.65, minGap: 4, range: 75, pitch: 0.05 },
  evrenFire:   { files: ['evren_fire1', 'evren_fire2'], vol: 0.55, minGap: 0.8, range: 55, pitch: 0.06, combat: 1 },
  tugrulCry:   { files: ['tugrul_cry1', 'tugrul_cry2'], vol: 0.6, minGap: 4, range: 75, pitch: 0.04 },
  tugrulBolt:  { files: ['tugrul_bolt1', 'tugrul_bolt2'], vol: 0.55, minGap: 0.5, range: 60, pitch: 0.06, combat: 1 },
  serpentHiss: { files: ['serpent_hiss1', 'serpent_hiss2'], vol: 0.6, minGap: 3, range: 45, pitch: 0.04 },
  serpentDeath:{ files: ['serpent_death1'], vol: 0.7, minGap: 1, range: 75, pitch: 0, combat: 2 },
  // the Kraken (src/sim/kraken.js): the giant's roar far slower, a ship's sinking as its arms break the water
  krakenRoar:  { files: ['tepegoz_roar1', 'tepegoz_roar2'], vol: 0.75, minGap: 7, range: 85, rate: 0.55, pitch: 0.05, combat: 2 },
  krakenRise:  { files: ['ship_sink2'], vol: 0.5, minGap: 1, range: 75, rate: 1.25, pitch: 0.06, combat: 2 },
  krakenHit:   { files: ['collapse_small', 'ship_sink1'], vol: 0.85, minGap: 0.6, range: 80, rate: 0.8, pitch: 0.06, combat: 2 },
  krakenDeath: { files: ['evren_roar1'], vol: 0.8, minGap: 3, range: 95, rate: 0.5, pitch: 0, combat: 2 },
  titanFall:   { files: ['titan_fall1'], vol: 0.8, minGap: 1, range: 75, pitch: 0.04, combat: 2 },
  // the same calls when you select / order them (the 'voice' volume, like the soldiers' lines; see voice())
  vo_wolf:     { files: ['wolf_call1'], vol: 0.5, minGap: 2.5, range: 0, cat: 'voice', pitch: 0.05 },
  vo_wolfAtk:  { files: ['wolf_snarl1', 'wolf_snarl2', 'wolf_snarl3'], vol: 0.6, minGap: 1.2, range: 0, cat: 'voice', pitch: 0.06 },
  // titans do not talk (owner 2026-12-23): a giant growls very deep, a dragon roars, an eagle shrieks in anger (tools/gen-titan-sounds.sh).
  // Only Tepegöz has a sentence, "Emrin olsun" (vo/tg_tr_select1, tools/cut-voices.py; until that file is there he just growls)
  vo_dev:      { files: ['dev_hirilti1', 'dev_hirilti2', 'dev_hirilti3'], vol: 0.8, minGap: 1.8, range: 0, cat: 'voice', pitch: 0.04 },
  vo_devAtk:   { files: ['dev_ofke1', 'dev_ofke2'], vol: 0.8, minGap: 1.6, range: 0, cat: 'voice', pitch: 0.05 },
  vo_emrin:    { files: VO_COUNTS.tg_tr_select ? ['vo/tg_tr_select1'] : [], vol: 0.9, minGap: 2.5, range: 0, cat: 'voice', pitch: 0 },
  vo_evren:    { files: ['ejder_kukre1', 'ejder_kukre2'], vol: 0.7, minGap: 2.5, range: 0, cat: 'voice', pitch: 0.05 },
  vo_tugrul:   { files: ['kartal_ofke1', 'kartal_ofke2'], vol: 0.6, minGap: 1.8, range: 0, cat: 'voice', pitch: 0.04 },
  vo_kimera:   { files: ['kimera_kukre1'], vol: 0.7, minGap: 2, range: 0, cat: 'voice', pitch: 0.06 },
  vo_tilki:    { files: ['tilki_hirla1'], vol: 0.7, minGap: 1.8, range: 0, cat: 'voice', pitch: 0.06 },
  // (the order to fight has its own gap: it answers right after the click too)
  vo_evrenAtk: { files: ['ejder_kukre2', 'ejder_kukre1'], vol: 0.75, minGap: 2.2, range: 0, cat: 'voice', rate: 1.08, pitch: 0.05 },
  vo_tugrulAtk:{ files: ['kartal_ofke2', 'kartal_ofke1'], vol: 0.65, minGap: 1.6, range: 0, cat: 'voice', rate: 1.08, pitch: 0.04 },
  vo_kimeraAtk:{ files: ['kimera_kukre1'], vol: 0.75, minGap: 1.8, range: 0, cat: 'voice', rate: 1.1, pitch: 0.06 },
  vo_tilkiAtk: { files: ['tilki_hirla1'], vol: 0.75, minGap: 1.6, range: 0, cat: 'voice', rate: 1.12, pitch: 0.06 },
  kimeraCall:  { files: ['kimera_kukre1'], vol: 0.6, minGap: 4, range: 75, pitch: 0.05 },
  tilkiCall:   { files: ['tilki_hirla1'], vol: 0.6, minGap: 4, range: 70, pitch: 0.05 },
  // Şifacı heals: the shaman's frame drum (tüngür) and its iron pendants, at most every few seconds
  kamDrum:     { files: ['tungur1', 'tungur2'], vol: 0.35, minGap: 4, range: 40, pitch: 0.04 },
  // production / progress
  trained:   { files: ['equip1', 'equip2'], vol: 0.45, minGap: 0.3, range: 50 },
  // (Turkish myth) research and quests: kopuz (the steppe lute) instead of the bell and the cash register
  researched:{ files: ['kopuz_up'], vol: 0.5, minGap: 0.5, range: 0 },
  quest:     { files: ['kopuz_quest'], vol: 0.55, minGap: 0.5, range: 0 },
  questBell: { files: ['kopuz_up'], vol: 0.35, minGap: 0.5, range: 0 },   // (an ally reached a new age)
  // age up: a kös roll under throat singing, the boru (horn), then the kös struck twice
  ageHorn:   { files: ['horn_age'], vol: 0.9, minGap: 2, range: 0, pitch: 0 },
  ageRiser:  { files: ['kos_roll'], vol: 0.5, minGap: 2, range: 0, pitch: 0 },
  ageBoom:   { files: ['kos_age'], vol: 0.8, minGap: 2, range: 0, pitch: 0 },
  enemyAge:  { files: ['horn_alarm'], vol: 0.3, minGap: 5, range: 0, rate: 0.85 },
  enemyAgeDrum: { files: ['kos1', 'kos2'], vol: 0.3, minGap: 5, range: 0, rate: 0.9 },   // a war drum far away
  // under attack (owner: not noticed): the boru (low horn) at full level over the war davul
  alarm:     { files: ['horn_alarm'], vol: 1.0, minGap: 8, range: 0, pitch: 0 },
  alarm2:    { files: ['horn_alarm'], vol: 0.85, minGap: 8, range: 0, pitch: 0, rate: 0.94 },
  alarmDrum: { files: ['davul_alarm'], vol: 0.6, minGap: 8, range: 0, pitch: 0 },
  // the peace time is over / the town bell is rung: boru and the kös-davul call to war
  warHorn:   { files: ['horn_alarm'], vol: 0.8, minGap: 8, range: 0, pitch: 0, rate: 0.9 },
  warDrum:   { files: ['kos_cenk'], vol: 0.6, minGap: 8, range: 0, pitch: 0 },
  defeatDrum:{ files: ['kos1', 'kos2'], vol: 0.4, minGap: 3, range: 0, rate: 0.85 },   // a player is beaten
  gameWon:   { files: ['horn_end'], vol: 0.9, minGap: 5, range: 0, pitch: 0 },
  gameLost:  { files: ['horn_end'], vol: 0.9, minGap: 5, range: 0, pitch: 0, rate: 0.8 },
  winDrum:   { files: ['kos_zafer'], vol: 0.7, minGap: 5, range: 0, pitch: 0 },   // kös beat and a kopuz cadence under the horn
  loseDrum:  { files: ['kos_yenilgi'], vol: 0.7, minGap: 5, range: 0, pitch: 0 },   // three slow muffled kös and a low drone
  notify:    { files: ['k_hud'], vol: 0.3, minGap: 0.6, range: 0 },
  invite:    { files: ['bells'], vol: 0.8, minGap: 3, range: 0, pitch: 0 },   // a friend's invite while the tab is hidden
  trade:     { files: ['k_coin', 'coins1'], vol: 0.5, minGap: 0.15, range: 0 },
  birds:     { files: ['birds_takeoff'], vol: 0.25, minGap: 8, range: 0 },
  step:      { files: ['step1', 'step2', 'step3'], vol: 0.2, minGap: 0.12, range: 22 },
  // ships / railway (existing files only, quiet and rate limited)
  board:     { files: ['step1', 'step2', 'step3'], vol: 0.14, minGap: 0.35, range: 24 },
  // interface
  ui_click:  { files: ['click_a', 'click_b'], vol: 0.5, minGap: 0.04, range: 0, cat: 'ui', rotate: true, pitch: 0.02 },
  ui_select: { files: ['k_tick'], vol: 0.2, minGap: 0.15, range: 0, cat: 'ui' },
  ui_command:{ files: ['click_a', 'click_b'], vol: 0.2, minGap: 0.05, rotate: true, pitch: 0.02, range: 0, cat: 'ui' },
  ui_order:  { files: ['click_a', 'click_b'], lead: { click_a: 0.036, click_b: 0.072 }, vol: 0.2, minGap: 0.05, rotate: true, pitch: 0.02, range: 0, cat: 'ui' },   // (right-click orders: the same clicks with the quiet head skipped, crisper; menus keep ui_command)
  ui_error:  { files: ['mclick'], vol: 0.6, minGap: 0.15, range: 0, cat: 'ui', rate: 0.75 },
  // laying a foundation (owner: "güzel bir ses"): a deep thud, then earth and gravel settling (see ui())
  ui_place:  { files: ['k_hit'], vol: 0.62, minGap: 0.1, range: 0, cat: 'ui', pitch: 0.04 },
  ui_placeGravel: { files: ['stone_crash2'], vol: 0.3, minGap: 0.1, range: 0, cat: 'ui', rate: 0.82, pitch: 0.05 },
  ui_chat:   { files: ['dclick7'], vol: 0.8, minGap: 0.25, range: 0, cat: 'ui', rate: 1.12 },   // incoming chat line
};

// What is loaded when (the page fetched and decoded all 99 effect files and then 123 voice lines at boot,
// 222 requests next to the modules and models the menu was waiting for):
// - at boot only MENU_SOUNDS, the few sounds the menu itself plays;
// - the rest (every other effect, the ambient beds, then the voice lines) a few at a time once the menu has been up
//   for a moment (loadRest), or at once when a match starts before that (attach);
// - a sound that is asked for before its file is there starts that file's download and is skipped that one time.
const MENU_SOUNDS = ['ui_click', 'ui_select', 'ui_command', 'ui_order', 'ui_error', 'ui_chat', 'invite', 'notify'];
const REST_AFTER_MS = 18000;          // wait until the opening and menu film settle before background audio loading
const REST_PAR = 2, REST_PAR_NOW = 12;   // files at a time: in the background / when a match needs them

// (wind removed: the owner did not want the constant wind bed - its crackle was the "gırç" too)
// (owner: "oyunu daha canlı hissettir", very quiet, like soft white noise) the world's beds: they follow what
// the camera looks at: woods, your own village, open grass, water. AMB_MAX: each bed's top level under the ambient volume.
const AMBIENT = { water: 'amb_water', forest: 'amb_forest', village: 'amb_village', meadow: 'amb_meadow' };
// (owner: the meadow's wind got tiring after a while) meadow halved
const AMB_MAX = { forest: 0.16, village: 0.13, meadow: 0.05 };
const CATS = ['master', 'sfx', 'voice', 'ambient', 'ui', 'music'];
const DEFAULT_VOL = { master: 0.8, sfx: 0.9, voice: 0.9, ambient: 0.5, ui: 0.7, music: 0.7 };
// battle music (owner): starts when an enemy attacks you, stays under the game, fades out a while after the
// fighting stops. MUSIC_LEVEL is the track's own level under the 'music' volume; the file streams (no 60 MB decode).
// (Turkish myth) both tracks are synthesized by tools/gen-myth-audio.mjs: "Kös Cengi" (kös and davul in
// aksak 9/8, kopuz, boru calls) and "Bozkır" (6/8 kopuz over throat singing); levelled like the tracks they replace
// (owner 2026-12-22: dombra, throat singing and heavy war drums, our own tunes) MENU_TRACKS on the welcome screen and in the
// lobby, "Ötüken Akını" softly under a peaceful game, "Ötüken Cenk" in battle; the older two stay in assets/music
const BATTLE_TRACK = 'music/otuken-cenk.m4a';
const MUSIC_LEVEL = 0.28, MUSIC_IN = 2.0, MUSIC_OUT = 3.5, MUSIC_HOLD = 25;
// main menu music (owner): plays while the menu (its background battle) is up, fades out when a game starts
// (owner 2026-12-23) the songs to choose from at the bottom of the menu (src/ui/muzik-ui.js): who made it and where to find them;
// from: where in the file it starts and loops back to (s); on: false = not in the game yet. "Bir at gördüm": the owner
// spoke with its maker and had it put in (2026-12-23); its row is in assets/music/LICENSE.md
export const MENU_TRACKS = [
  { id: 'bir-at-gordum', file: 'music/bir-at-gordum.m4a', from: 17, title: 'Bir at gördüm', by: 'Angelo Tardanico', more: 'Doğukan, Orhun', link: 'https://www.youtube.com/@AngeloTardanicoMusicYT', on: true },
  { id: 'bozkirin-sesi', file: 'music/bozkirin-sesi.m4a', from: 0, title: 'Bozkırın Sesi', by: 'Ötüken', link: '', on: true },
].filter((t) => t.on);
const MENU_LEVEL = 0.32, LS_SONG = 'otuken.sarki';
// (owner 2026-12-25: "oyunun sesi bir yerden sonra çok baş ağrıtıyor") the ear gets rests: a peaceful tune is played once and then
// there are minutes without music; a long battle's track sinks after a while; what is heard over and over gets quieter (HEAT); the
// sea is a breath, not a steady hiss; and the sharp top of the music, the beds and the blows is taken off (TONE)
const CALM_TRACKS = ['music/otuken-akini.m4a', 'music/ata-ruhu.m4a'], CALM_LEVEL = 0.11, CALM_WAIT = 25, CALM_REST = 200;   // (seconds: quiet before the first, silence between two)
const FIGHT_FULL = 75, FIGHT_LOW = 0.4;   // (a battle track at full level this long, then this part of it)
const HEAT = { cool: 18, free: 5, k: 0.09, min: 0.4 };
const TONE = { sfx: [5200, -5], ambient: [3000, -9], music: [3600, -4] };   // a high shelf per channel: [Hz, dB]
const LS_KEY = 'otuken.volume';
const MAX_VOICES = 14;
const MAX_COMBAT = 6;   // simultaneous small combat voices (combat: 1); a big fight reads as a battle, not noise

// (Turkish myth: no gunpowder; the Arrade, Ejder Mancınığı and the big ships throw stones)
const STONE_UNITS = { catapult: 1, artillery: 1, galleon: 1, ironclad: 1 };   // (2026-12-14: the Dev Yay (cannon) shoots bolts)
const CAV_UNITS = { lightcav: 1, knight: 1, cuirassier: 1, atliokcu: 1, atliyeniceri: 1 };
const SIEGE_UNITS = { ram: 1, catapult: 1, cannon: 1, artillery: 1, train: 1 };
// unarmoured / lightly armoured targets: melee on them sounds like a body hit, not steel on steel
const SOFT_UNITS = { villager: 1, archer: 1, crossbow: 1, musketeer: 1, rifleman: 1, sharpshooter: 1, longbow: 1, healer: 1, karakam: 1, baksi: 1, bozkurt: 1, atliokcu: 1 };
// creatures: their own calls instead of the soldiers' voice lines (voice()), when trained, and when they die
const CREATURE = {
  bozkurt:  { vo: 'vo_wolf', voAtk: 'vo_wolfAtk', call: 'wolfHowl', death: 'wolfYelp' },
  // civ: another people's giant of the same role (TITANS in sim/kut.js), rate = deeper / higher
  tepegoz:  { vo: 'vo_dev', voAtk: 'vo_devAtk', say: 'vo_emrin', call: 'tepegozRoar', death: 'titanFall',
    civ: { bizans: { say: '', rate: 0.93 }, cin: { say: '', rate: 1.08 }, sasani: { say: '', rate: 0.98 }, viking: { say: '', rate: 0.86 } } },
  evren:    { vo: 'vo_evren', voAtk: 'vo_evrenAtk', call: 'evrenRoar', death: 'titanFall', civ: { bizans: { rate: 1.12 }, cin: { rate: 1.06 }, sasani: { rate: 0.94 }, viking: { rate: 0.88 } } },
  tugrul:   { vo: 'vo_tugrul', voAtk: 'vo_tugrulAtk', call: 'tugrulCry', death: 'titanFall', civ: { bizans: { vo: 'vo_kimera', voAtk: 'vo_kimeraAtk', call: 'kimeraCall' }, cin: { vo: 'vo_tilki', voAtk: 'vo_tilkiAtk', call: 'tilkiCall' }, sasani: { rate: 1.08 }, viking: { rate: 0.9 } } },
};
// who speaks with whose voice (VO_CAST in voice-lines.js); not named here: 'yaya', the foot soldier
const ROLE = {};
for (const [r, t] of Object.entries({
  agir: 'heavyinf yeniceri bayonet guardsman borulu olumsuz berserker huskarl',
  okcu: 'archer crossbow musketeer rifleman longbow sharpshooter seriarbalet atesmizrak rumatesi',
  atli: 'lightcav knight cuirassier atliokcu atliyeniceri alpatli katafrakt savasfili',
  kusatma: 'ram catapult cannon artillery', saman: 'karakam baksi ayinci', sifaci: 'healer', yilan: 'yilan',
})) for (const k of t.split(' ')) ROLE[k] = r;
// the only sounds played while the tab is hidden (the game keeps running there): alerts, not the battle itself
const BACKGROUND_SOUNDS = { invite: 1, alarm: 1, alarm2: 1, alarmDrum: 1, notify: 1, gameWon: 1, gameLost: 1, winDrum: 1, loseDrum: 1, warHorn: 1, warDrum: 1 };

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.buffers = new Map();
    this.gains = {};
    this.volumes = Object.assign({}, DEFAULT_VOL);
    this.listener = { x: 0, z: 0, dist: 40 };
    this.lastPlay = {}; this._heat = {};
    this.rot = {};
    this.voices = 0;
    this.cVoices = 0;
    this.lastFile = {};
    this.game = null;
    this._subs = [];
    this._amb = {};
    this._ambStarted = false;
    this._ambTimer = null;
    this._ready = false;
    this._req = new Map();   // file -> the promise of its one load (kept: a file is never asked for twice)
    this._restQ = null; this._restRun = 0; this._restPar = 0;
    this.background = false;
    try {
      const raw = (typeof localStorage !== 'undefined') && localStorage.getItem(LS_KEY);
      if (raw) {
        const o = JSON.parse(raw);
        for (const c of CATS) if (typeof o[c] === 'number') this.volumes[c] = Math.min(1, Math.max(0, o[c]));
      }
    } catch (e) { /* ignore */ }
  }

  async init() {
    try {
      if (!this.ctx) {
        const AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
        if (!AC) return;
        this.ctx = new AC();
        const ctx = this.ctx;
        this.gains.master = ctx.createGain();
        // Gentle limiter so big moments (age up, explosions) do not clip.
        let out = ctx.destination;
        try {
          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -10; comp.knee.value = 12; comp.ratio.value = 6;
          comp.attack.value = 0.003; comp.release.value = 0.2;
          comp.connect(ctx.destination);
          out = comp;
        } catch (e) { /* ignore */ }
        this.gains.master.connect(out);
        for (const c of ['sfx', 'voice', 'ambient', 'ui', 'music']) {
          this.gains[c] = ctx.createGain(); let end = this.gains[c];
          if (TONE[c] && ctx.createBiquadFilter) { const f = ctx.createBiquadFilter(); f.type = 'highshelf'; f.frequency.value = TONE[c][0]; f.gain.value = TONE[c][1]; end.connect(f); end = f; }
          end.connect(this.gains.master);
        }
        for (const c of CATS) this.gains[c].gain.value = this.volumes[c];
      }
      if (this._initStarted) return;
      this._initStarted = true;

      // only the menu's own sounds now; everything else after the menu had its head start (see MENU_SOUNDS)
      const names = new Set();
      for (const k of MENU_SOUNDS) for (const f of SOUNDS[k].files) names.add(f);
      if (typeof setTimeout === 'function') setTimeout(() => this._idle(() => this.loadRest(false)), REST_AFTER_MS);
      await Promise.all([...names].map((n) => this._load(n)));
    } catch (e) {
      // never throw
    }
  }

  _idle(fn) {
    try {
      if (typeof requestIdleCallback === 'function') requestIdleCallback(() => fn(), { timeout: 4000 }); else setTimeout(fn, 1);
    } catch (e) { /* ignore */ }
  }

  // load every sound that is not here yet: the effects in SOUNDS' order, the ambient beds, then the voice lines.
  // now: a match is starting (many at a time); else in the background (a few at a time, the menu stays fluid)
  loadRest(now) {
    try {
      if (!this.ctx || this._ready) return;
      this._restPar = Math.max(this._restPar, now ? REST_PAR_NOW : REST_PAR);
      if (!this._restQ) {
        const q = [], seen = new Set();
        const add = (f) => { if (!seen.has(f)) { seen.add(f); q.push(f); } };
        for (const k in SOUNDS) for (const f of SOUNDS[k].files) add(f);
        for (const k in AMBIENT) add(AMBIENT[k]);
        this._restQ = q;
      }
      this._restPump();
    } catch (e) { /* never throw */ }
  }
  _restPump() {
    const q = this._restQ;
    while (this._restRun < this._restPar && q.length) {
      const n = q.shift();
      if (this.buffers.has(n)) continue;
      this._restRun++;
      const done = () => {
        this._restRun--;
        if (this._restPar <= REST_PAR && typeof requestIdleCallback === 'function') requestIdleCallback(() => this._restPump(), { timeout: 250 });
        else this._restPump();
      };
      this._load(n).then(done, done);
    }
    if (!q.length && !this._restRun && !this._ready) {
      this._ready = true;
      this._voPreload();
      if (this._wantAmbient) this._startAmbient();
    }
  }
  // a sound was asked for and its file is not here: fetch it (once), for the next time
  _want(name) { if (this.ctx && !this._req.has(name)) this._load(name); }

  // one file, once: the same promise for everyone who asks (never rejects)
  _load(name) {
    let p = this._req.get(name);
    if (!p) { p = this._fetch(name); this._req.set(name, p); }
    return p;
  }
  async _fetch(name) {
    try {
      const res = await fetchAsset(BASE + name + '.mp3');
      if (!res.ok) return;
      const arr = await res.arrayBuffer();
      const buf = await new Promise((ok, fail) => {
        try {
          const p = this.ctx.decodeAudioData(arr, ok, fail);
          if (p && p.then) p.then(ok, fail);
        } catch (e) { fail(e); }
      });
      if (buf) this.buffers.set(name, buf);
    } catch (e) { /* missing file: silent */ }
  }

  _syncAudioSession() {
    if (typeof navigator === 'undefined' || !navigator.audioSession) return;
    const v = this.volumes;
    const want = (v.master > 0 && (v.sfx > 0 || v.voice > 0 || v.music > 0 || v.ambient > 0)) ? 'playback' : 'ambient';
    if (navigator.audioSession.type !== want) {
      try { navigator.audioSession.type = want; } catch (e) { /* ignore */ }
    }
  }

  resume() {
    try {
      this._syncAudioSession();
      if (!this.ctx) { Promise.resolve(this.init()).catch(() => {}); }
      const ctx = this.ctx;
      if (!ctx) return;
      if (!this._unlocked && ctx.createBuffer && ctx.createBufferSource) {
        try {
          const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
          s.buffer = b; s.connect(ctx.destination); s.start(0);
          this._unlocked = true;
        } catch (e) { /* ignore */ }
      }
      this._wantAmbient = true;
      const after = () => {
        if (this._ready) this._startAmbient();
        this._menuApply();
      };
      // iOS Safari / standalone home-screen web apps use 'interrupted' as well as 'suspended'
      if (ctx.state !== 'running' && typeof ctx.resume === 'function') {
        const p = ctx.resume();
        if (p && p.then) p.then(after, () => {});
      }
      after();   // (the browser lets music start only after the first click, tap or key)
    } catch (e) { /* ignore */ }
  }

  setVolume(cat, v) {
    try {
      if (!CATS.includes(cat)) return;
      v = Math.min(1, Math.max(0, +v || 0));
      this.volumes[cat] = v;
      if (this.gains[cat] && this.ctx) this.gains[cat].gain.setTargetAtTime(v, this.ctx.currentTime, 0.03);
      this._syncAudioSession();
      if ((cat === 'music' || cat === 'master') && v > 0 && this._menuWanted) this._menuApply();
      try { localStorage.setItem(LS_KEY, JSON.stringify(this.volumes)); } catch (e) { /* ignore */ }
    } catch (e) { /* ignore */ }
  }

  getVolume(cat) { return CATS.includes(cat) ? this.volumes[cat] : 0; }

  setListener(x, z, dist) {
    this.listener.x = +x || 0;
    this.listener.z = +z || 0;
    if (dist > 0) this.listener.dist = dist;
    this._updateAmbient();
    this._updateMusic();
  }

  // ---------- battle & menu music (Web Audio BufferSource: avoids OS / Android media notification cards) ----------
  _webTrack(rel, from = 0, once = false) {
    const g = this.ctx.createGain(); g.gain.value = 0;
    g.connect(this.gains.music);
    return { rel, g, buf: null, loading: false, src: null, on: false, stopT: 0, wantLevel: 0, wantTau: 1, from, once };
  }
  _trackPlayBuf(m) {
    if (!m || !m.buf || !m.on || !this.ctx || this.ctx.state !== 'running') return;
    if (!m.src) {
      const src = this.ctx.createBufferSource();
      src.buffer = m.buf; src.loop = !m.once; if (m.from) { src.loopStart = m.from; src.loopEnd = m.buf.duration; }
      src.connect(m.g);
      src.onended = () => { if (m.src === src) { m.src = null; if (m.once && m.on) { m.on = false; m.done = true; } } try { src.disconnect(); } catch (e) { /* */ } };
      src.start(0, m.from || 0);
      m.src = src;
      m.onStarted?.(); m.onStarted = null;
    }
    const now = this.ctx.currentTime;
    m.g.gain.cancelScheduledValues(now);
    m.g.gain.setTargetAtTime(m.wantLevel, now, m.wantTau);
  }
  _trackStart(m, level, tau) {
    if (!m || !this.ctx) return;
    m.on = true; m.stopT = 0; m.wantLevel = level; m.wantTau = tau;
    if (m.buf) { this._trackPlayBuf(m); return; }
    if (m.loading) return;
    m.loading = true;
    (async () => {
      try {
        const res = await fetchAsset(m.rel);
        if (!res.ok) return;
        const arr = await res.arrayBuffer();
        const buf = await new Promise((ok, fail) => {
          try {
            const p = this.ctx.decodeAudioData(arr, ok, fail);
            if (p && p.then) p.then(ok, fail);
          } catch (e) { fail(e); }
        });
        if (buf) { m.buf = buf; this._trackPlayBuf(m); }
      } catch (e) { /* missing file: silent */ } finally { m.loading = false; }
    })();
  }
  _trackStop(m, tau, delay) {
    if (!m || !this.ctx) return;
    const now = this.ctx.currentTime;
    m.on = false; m.stopT = now + delay;
    m.g.gain.cancelScheduledValues(now);
    m.g.gain.setTargetAtTime(0, now, tau);
  }
  _trackHalt(m) {
    if (!m) return;
    m.stopT = 0;
    if (m.src) { const s = m.src; m.src = null; try { s.stop(); s.disconnect(); } catch (e) { /* */ } }
  }
  // the menu track on (the menu is up) or off (a game started); waits for the audio to be allowed
  setMenuMusic(on) { this._menuWanted = !!on; if (!on) this.menuVoice(null); this._menuApply(); }
  // the "Yeni Oyun" screen: the sound of the picked place or people (assets/sfx/menu, made by tools/make-menu-sounds.py). One at a
  // time: the last one fades as the next comes, clicking through quickly plays only the one that is stopped at; the song steps back.
  menuVoice(name) {
    try {
      clearTimeout(this._mvT); const old = this._mv, ctx = this.ctx; this._mv = null; this._mvName = name;
      if (old && ctx) { const t = ctx.currentTime; old.g.gain.cancelScheduledValues(t); old.g.gain.setTargetAtTime(0, t, .12); try { old.s.stop(t + .8); } catch (e) { /* over already */ } }
      const back = () => { const m = this._menuMus; if (m && m.on) this._trackStart(m, MENU_LEVEL, 1.2); };
      if (!name || !ctx) { if (old) back(); return; }
      const file = 'menu/' + name, ready = this.buffers.has(file) ? Promise.resolve() : this._load(file);
      this._mvT = setTimeout(async () => {
        await ready; const buf = this.buffers.get(file); if (this._mvName !== name || !buf || ctx.state !== 'running' || this.background) return;
        const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; g.gain.value = .85; s.connect(g); g.connect(this.gains.sfx); s.start(); const me = this._mv = { s, g };
        if (this._menuMus && this._menuMus.on) this._trackStart(this._menuMus, MENU_LEVEL * .35, .3);
        s.onended = () => { try { g.disconnect(); } catch (e) { /* */ } if (this._mv === me) { this._mv = null; back(); } };
      }, 140);
    } catch (e) { /* never break the menu for a sound */ }
  }
  // the song of the menu: the player's own choice, kept for the next visit
  menuSong() {
    if (!this._song) { let id = null; try { id = localStorage.getItem(LS_SONG); } catch (e) { /* ignore */ } this._song = MENU_TRACKS.find((t) => t.id === id) || MENU_TRACKS[0]; }
    return this._song;
  }
  nextMenuSong(step = 1) {
    const n = MENU_TRACKS.length, i = MENU_TRACKS.indexOf(this.menuSong()), old = this._menuMus;
    this._song = MENU_TRACKS[(i + step + n) % n];
    try { localStorage.setItem(LS_SONG, this._song.id); } catch (e) { /* ignore */ }
    if (old && n > 1) { this._trackStop(old, 0.25, 1.2); setTimeout(() => { if (old !== this._menuMus) this._trackHalt(old); }, 1500); this._menuMus = null; this._menuApply(); }
    return this._song;
  }
  _menuApply() {
    try {
      // Decode while suspended too. _trackPlayBuf still waits for a running context.
      if (!this.ctx) return;
      if (!this._menuMus) {
        if (!this._menuWanted || this.volumes.music <= 0 || this.volumes.master <= 0) return;
        const s = this.menuSong(); this._menuMus = this._webTrack(s.file, s.from);
      }
      const m = this._menuMus;
      if (this._menuWanted) this._trackStart(m, MENU_LEVEL, 1.2);   // (swells up; owner 2026-12-25: the opening was too loud)
      else if (m.on) this._trackStop(m, 1.0, 6);
    } catch (e) { /* never break the game for music */ }
  }
  _musicEnsure() {
    if (this._mus || !this.ctx) return this._mus || null;
    if (this.volumes.music <= 0 || this.volumes.master <= 0) return null;
    try { this._mus = this._webTrack(BATTLE_TRACK); } catch (e) { this._mus = null; }
    return this._mus;
  }
  // a fight between you (or an ally) and an enemy player: start the music if this is the start of one, keep it going
  _fight(start) {
    try {
      if (!this.ctx || !this.game || this.game.over) return;
      this._lastFight = this.ctx.currentTime;
      if (!start) return;
      const m = this._musicEnsure(); if (!m) return;
      if (!m.on) this._fightT = this.ctx.currentTime;
      this._trackStart(m, MUSIC_LEVEL * (this.ctx.currentTime - (this._fightT || 0) > FIGHT_FULL ? FIGHT_LOW : 1), MUSIC_IN / 3);
    } catch (e) { /* never break the game for music */ }
  }
  // the quiet tune of a peaceful game: out while a battle track plays, back a while after it
  _calmApply() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime, c = this._calmMus;
    if (c && !c.on && c.stopT && now > c.stopT) this._trackHalt(c);
    const quiet = this.game && !this.game.over && !this._menuWanted && !(this._mus && this._mus.on) && this.volumes.music > 0 && this.volumes.master > 0;
    if (c && c.done) { c.done = false; this._calmMus = null; this._calmNext = now + CALM_REST; return; }   // (played once: a long rest, then the other one)
    if (!quiet) { this._calmT = now; if (c && c.on) this._trackStop(c, 1.2, 6); return; }
    if ((c && c.on) || now < (this._calmNext || 0) || now - (this._calmT || (this._calmT = now)) < CALM_WAIT) return;
    if (!c) { this._calmI = ((this._calmI ?? -1) + 1) % CALM_TRACKS.length; this._calmMus = this._webTrack(CALM_TRACKS[this._calmI], 0, true); }
    this._trackStart(this._calmMus, CALM_LEVEL, 3);
  }
  _musicStop(fast) {
    this._trackStop(this._mus, fast ? 0.4 : MUSIC_OUT, fast ? 1.5 : MUSIC_OUT * 3);
  }
  _updateMusic() {
    try {
      const mm = this._menuMus;
      if (mm && !mm.on && mm.stopT && this.ctx && this.ctx.currentTime > mm.stopT) this._trackHalt(mm);
      this._calmApply();
      const m = this._mus; if (!m || !this.ctx) return;
      const now = this.ctx.currentTime;
      if (m.on && m.wantLevel === MUSIC_LEVEL && now - (this._fightT || 0) > FIGHT_FULL) { m.wantLevel *= FIGHT_LOW; m.g.gain.setTargetAtTime(m.wantLevel, now, 6); }
      if (m.on && (!this.game || this.game.over || now - (this._lastFight || 0) > MUSIC_HOLD)) this._musicStop(!this.game || this.game.over);
      if (!m.on && m.stopT && now > m.stopT) this._trackHalt(m);
    } catch (e) { /* ignore */ }
  }


  ui(name) {
    this.play('ui_' + name);
    if (name === 'place') setTimeout(() => this.play('ui_placeGravel'), 70);   // (the gravel layer of the foundation sound)
  }

  // tab hidden: only BACKGROUND_SOUNDS play (a battle running in a background tab must not spam the speakers)
  setBackground(b) { this.background = !!b; }

  // play(name, {x, z, vol, rate}) ; positional when x/z given and the sound has a range.
  play(name, opts) {
    try {
      const ctx = this.ctx;
      if (!ctx || ctx.state !== 'running') return false;
      const def = SOUNDS[name];
      if (!def) return false;
      if (this.background && !BACKGROUND_SOUNDS[name]) return false;
      const now = ctx.currentTime;
      if (name === 'bow') this._bowAsk = now;   // (owner: the long volley stops soon after the archers stop shooting)
      const last = this.lastPlay[name];
      if (last !== undefined && now - last < (def.minGap || 0.08)) return false;

      let vol = def.vol * (opts && opts.vol !== undefined ? opts.vol : 1);
      let pan = 0;
      const cat = def.cat || 'sfx';
      const positional = def.range > 0 && opts && typeof opts.x === 'number' && typeof opts.z === 'number';
      if (positional) {
        const L = this.listener;
        const dx = opts.x - L.x, dz = opts.z - L.z;
        const d = Math.sqrt(dx * dx + dz * dz);
        // Zoomed out -> the audible radius grows a little but everything gets quieter.
        const range = def.range + L.dist * 0.5;
        if (d > range) return false;
        const fall = 1 - d / range;
        const zoom = Math.min(1.15, Math.max(0.3, 34 / (L.dist + 10)));
        vol *= fall * fall * zoom;
        pan = Math.max(-0.85, Math.min(0.85, dx / Math.max(12, L.dist * 0.9)));
        if (vol < 0.012) return false;
      }
      if (cat === 'sfx') {   // the same sound again and again: a little quieter each time, back to full when it has been silent
        const h = this._heat[name] || (this._heat[name] = { n: 0, t: now }); h.n = h.n * Math.exp((h.t - now) / HEAT.cool) + 1; h.t = now;
        if (h.n > HEAT.free) vol *= Math.max(HEAT.min, 1 / (1 + HEAT.k * (h.n - HEAT.free)));
      }
      if (cat === 'sfx' && this.voices >= MAX_VOICES && vol < 0.5) return false;
      if (def.combat === 1 && this.cVoices >= MAX_COMBAT) return false;

      let file;
      if (def.rotate) {
        const i = this.rot[name] || 0;
        file = def.files[i % def.files.length];
        this.rot[name] = i + 1;
      } else {
        // random pick among the loaded variants (combat: never the same variant twice in a row)
        let avail = def.files.filter((f) => this.buffers.has(f));
        if (avail.length < def.files.length) for (const f of def.files) this._want(f);   // (not loaded yet: for the next time)
        if (!avail.length) return false;
        if ((def.combat || cat === 'voice') && avail.length > 1) avail = avail.filter((f) => f !== this.lastFile[name]);
        file = avail[(Math.random() * avail.length) | 0];
        this.lastFile[name] = file;
      }
      const buf = this.buffers.get(file);
      if (!buf) { this._want(file); return false; }

      const src = ctx.createBufferSource();
      src.buffer = buf;
      const p = def.pitch !== undefined ? def.pitch : 0.06;
      src.playbackRate.value = (def.rate || 1) * (opts && opts.rate ? opts.rate : 1) * (1 + (Math.random() * 2 - 1) * p);
      const g = ctx.createGain();
      g.gain.value = vol;
      src.connect(g);
      let tail = g;
      if (pan !== 0 && ctx.createStereoPanner) {
        const pn = ctx.createStereoPanner();
        pn.pan.value = pan;
        g.connect(pn);
        tail = pn;
      }
      tail.connect(this.gains[cat]);
      this.voices++;
      const cv = !!def.combat;
      if (cv) this.cVoices++;
      src.onended = () => { this.voices = Math.max(0, this.voices - 1); if (cv) this.cVoices = Math.max(0, this.cVoices - 1); try { tail.disconnect(); } catch (e) { /* */ } };
      src.start(opts && opts.delay ? now + opts.delay : now, (def.lead && def.lead[file]) || 0);   // (lead: silence at the head of a file, skipped so it answers at once)
      this.lastPlay[name] = now;
      if (name === 'bow') {
        clearInterval(this._bowTimer);
        this._bowTimer = setInterval(() => {
          if (ctx.currentTime - (this._bowAsk || 0) < 2.2) return;
          clearInterval(this._bowTimer);
          const t = ctx.currentTime;
          try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.35); src.stop(t + 0.4); } catch (e) { /* already ended */ }
        }, 250);
      }
      return true;
    } catch (e) { return false; }
  }

  // ---------- unit voices (owner: "Emrin olur", "Saldırın!") ----------
  // assets/sfx/vo/<voice>_<lang>_<kind><n>.mp3, cut by tools/cut-voices.py. One voice talks at a time; a new order cuts the
  // last line, a re-select never does; a line is not repeated until the others of its set were heard.
  // (owner 2026-12-22 / 23: "her karakterin sesi değişmeli, köylünün dahi", "her komutanın farklı sesi olsun") who speaks with
  // which voice: VO_CAST of voice-lines.js. Loaded only when needed: the villagers' and the own commander's lines after the
  // game's own sounds, those of a kind of soldier when the first of them is there (_voNeed).
  _voPreload() {
    this._voNeed('erkek'); this._voNeed('kadin');
    if (!this.game || this.demo) return;
    this._voNeed(this._voHero(this._me()));
    for (const e of this.game.units || []) if (this._isMine(e.owner) && !CREATURE[e.type]) this._voNeed(this._voRole(e));
  }
  _civ(o) { const p = this.game && this.game.players && this.game.players[o]; return (p && p.civ) || 'turk'; }
  _voHero(o) { const r = 'ku' + this._civ(o); return VO_CAST.tr[r] ? r : 'kuturk'; }
  _voNeed(role) {
    const lang = LANG === 'en' ? 'en' : 'tr', got = this._voGot || (this._voGot = new Set());
    if (!role || !this._ready || got.has(role)) return;
    got.add(role);
    const q = this._voQ || (this._voQ = []);
    for (const v of VO_CAST[lang][role] || []) for (const k in VO_COUNTS) if (k.startsWith(v.split('@')[0] + '_' + lang + '_')) for (let i = 1; i <= VO_COUNTS[k]; i++) q.push('vo/' + k + i);
    // (a few at a time, so the start is not slowed down)
    const next = () => { if (q.length) this._load(q.shift()).then(next, next); else this._voRun--; };
    while ((this._voRun = this._voRun || 0) < 4 && q.length) { this._voRun++; next(); }
  }
  _voRole(u) { return isWorker(u.type) ? (u.id & 1 ? 'kadin' : 'erkek') : u.type === 'kumandan' ? this._voHero(u.owner) : u.naval ? 'gemi' : u.type === 'ayinci' && this._civ(u.owner) === 'viking' ? 'sifaci' : ROLE[u.type] || 'yaya'; }   // (odd = a woman: isWoman in render/unit-bodies.js; the Völva is one too)
  // a creature's sounds: its kind, changed by its people's own giant (Talos, Kimera, Simurg ...)
  _creature(u) { const c = CREATURE[u.type]; return c && Object.assign({}, c, (c.civ || {})[this._civ(u.owner)]); }
  _call(e, vol, at) {
    const c = this._creature(e), p = at || e;
    if (!c || !this._audible(p.x, p.z, p)) return;
    // Shared per-creature cooldown so select/order/combat calls never layer on top of each other (e.g. Nine-Tailed Fox)
    const now = this.ctx ? this.ctx.currentTime : 0, key = c.call || e.type;
    const prev = (this._crGate && this._crGate[key]) || 0;
    if (now && now - prev < 2.6) return;
    (this._crGate || (this._crGate = {}))[key] = now;
    this.play(c.call, { x: p.x, z: p.z, vol, rate: c.rate });
  }
  _voFor(u) {
    const list = VO_CAST[LANG === 'en' ? 'en' : 'tr'][this._voRole(u)];
    if (!list || !list.length) return null;
    return list[((u.id >> 1) * 7919 >>> 0) % list.length];
  }
  // ids: the selection; kind: select | move | attack | build | gather:<res>
  voice(ids, kind) {
    try {
      const ctx = this.ctx, g = this.game;
      if (!ctx || ctx.state !== 'running' || this.background || this.demo || !g || !ids || !ids.length) return;
      if (this.volumes.voice <= 0 || this.volumes.master <= 0) return;
      let u = null;
      for (const id of ids) { const e = g.getEntity(id); if (e && e.kind === 'unit' && !e.dead && this._isMine(e.owner)) { u = e; break; } }
      if (!u) return;
      // a wolf or a titan does not talk: its own call (rate-limited by the sound's minGap)
      const cr = this._creature(u);
      if (cr) {
        const now = ctx.currentTime, key = cr.call || u.type;
        const gate = this._crGate || (this._crGate = {});
        if (now - (gate[key] || 0) < 2.2) return;
        gate[key] = now;
        // Tepegöz growls when first clicked and when sent to fight; clicked again or sent off he says his only sentence
        const say = cr.say && LANG !== 'en' && kind !== 'attack' && (kind !== 'select' || this._crLast === u.id);
        this._crLast = u.id;
        if (!(say && this.play(cr.say))) this.play((kind === 'attack' ? cr.voAtk : '') || cr.vo, { rate: cr.rate });
        return;
      }
      const [vid, rate] = (this._voFor(u) || '').split('@');   // ("sd2@0.93": the same voice, a little lower)
      if (!vid) return;
      let k = kind || 'move';
      const vil = isWorker(u.type);
      if (k.startsWith('gather:')) k = vil ? k.slice(7) : 'move';
      // berries, deer and fish: only "Yiyecek toplarım" (line 1); "Tarlaya gidiyorum" (line 2) is for farms (feedback f3853d30)
      let only = 0;
      if (k === 'wildfood') { k = 'food'; only = 1; }
      if (k === 'build' && !vil) k = 'move';
      const now = ctx.currentTime, sel = k === 'select';
      const v = this._vo || (this._vo = { end: 0, src: null, at: 0, hist: {} });
      if (sel ? now < v.end || now - v.at < 1.2 : now - v.at < 0.6) return;
      const lang = LANG === 'en' ? 'en' : 'tr';
      if (!VO_COUNTS[vid + '_' + lang + '_' + k]) k = 'move';   // (villagers and healers have no battle cry)
      const set = vid + '_' + lang + '_' + k;
      const n = VO_COUNTS[set];
      if (!n) return;
      this._voNeed(this._voRole(u));
      const h = v.hist[set] || (v.hist[set] = []);
      for (let i = 1; i <= n; i++) this._want('vo/' + set + i);   // (a set that is not loaded yet: for the next order)
      let pool = [];
      for (let i = 1; i <= n; i++) if ((!only || i === only) && !h.includes(i) && this.buffers.has('vo/' + set + i)) pool.push(i);
      if (!pool.length) { if (!only) h.length = 0; for (let i = 1; i <= n; i++) if ((!only || i === only) && this.buffers.has('vo/' + set + i)) pool.push(i); }
      if (!pool.length) return;
      const pick = pool[(Math.random() * pool.length) | 0];
      h.push(pick); if (h.length >= n) h.splice(0, h.length - 1);
      const buf = this.buffers.get('vo/' + set + pick);
      if (v.src) { try { v.src.stop(); } catch (e) { /* */ } }
      const src = ctx.createBufferSource(), gn = ctx.createGain();
      // (owner) the answer comes from the unit out on the field, not from next to the ear: quieter and duller
      // the farther the camera is from it, and from its side of the screen (playback only - the files are untouched)
      const L = this.listener || { x: u.x, z: u.z, dist: 30 };
      const dx = u.x - L.x, dz = u.z - L.z, far = Math.sqrt(dx * dx + dz * dz) * 0.6 + (L.dist || 30);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.max(1800, Math.min(6500, 9000 - far * 70)); lp.Q.value = 0.5;
      const pn = ctx.createStereoPanner ? ctx.createStereoPanner() : null; if (pn) pn.pan.value = Math.max(-0.6, Math.min(0.6, dx / Math.max(12, (L.dist || 30) * 0.9)));
      src.buffer = buf; if (rate) src.playbackRate.value = +rate; gn.gain.value = 0.85 * Math.max(0.32, Math.min(0.75, 26 / (far + 6)));
      src.connect(lp); lp.connect(gn); if (pn) { gn.connect(pn); pn.connect(this.gains.voice || this.gains.sfx); } else gn.connect(this.gains.voice || this.gains.sfx);
      src.onended = () => { try { gn.disconnect(); lp.disconnect(); if (pn) pn.disconnect(); } catch (e) { /* */ } if (v.src === src) v.src = null; };
      src.start(now);
      v.src = src; v.at = now; v.end = now + buf.duration / (+rate || 1);
    } catch (e) { /* never throw */ }
  }

  // ---------- ambient bed ----------
  _startAmbient() {
    try {
      if (this._ambStarted || !this.ctx) return;
      this._ambStarted = true;
      const mk = (key, vol) => {
        const buf = this.buffers.get(AMBIENT[key]);
        if (!buf) return;
        const g = this.ctx.createGain();
        g.gain.value = 0;
        g.gain.setTargetAtTime(vol, this.ctx.currentTime, 1.5);
        g.connect(this.gains.ambient);
        const bed = { g, vol, buf, next: 0, off: -99 };
        this._amb[key] = bed;
        this._bedFill(bed);
      };
      // (no wind bed: owner decision)
      mk('water', 0); mk('forest', 0); mk('village', 0); mk('meadow', 0);
      // occasional real bird recording
      const birdLoop = () => {
        try {
          if (this.game && !this.game.over && this._waterFrac < 0.6) this.play('birds', { vol: 0.6 + Math.random() * 0.4 });
          // now and then a grey wolf howls far off over the woods (wolfFar: quiet, at most every 90 s)
          if (this.game && !this.game.over && !this.demo && this._forestFrac > 0.4 && Math.random() < 0.2) this.play('wolfFar', { delay: 1 + Math.random() * 3 });
        } catch (e) { /* */ }
        this._ambTimer = setTimeout(birdLoop, 14000 + Math.random() * 22000);
      };
      this._ambTimer = setTimeout(birdLoop, 6000);
    } catch (e) { /* ignore */ }
  }

  // (owner: "a short loop, you can tell it repeats") a bed is not looped as one file: it is played as
  // overlapping chunks of 7-13 s from random places in it, each slightly faster or slower, with equal-power
  // crossfades, so the 17 s recording never comes round in the same order. Scheduled ~4 s ahead.
  _bedFill(bed) {
    const ctx = this.ctx, d = bed.buf.duration, X = 1.6;
    if (!this._xIn) {
      const n = 64; this._xIn = new Float32Array(n); this._xOut = new Float32Array(n);
      for (let i = 0; i < n; i++) { const p = i / (n - 1); this._xIn[i] = Math.sin(p * Math.PI / 2); this._xOut[i] = Math.cos(p * Math.PI / 2); }
    }
    let guard = 0;
    while (bed.next < ctx.currentTime + 4 && guard++ < 4) {
      const len = Math.min(d - 0.05, 7 + Math.random() * 6);
      let off = Math.random() * Math.max(0, d - len);
      if (Math.abs(off - bed.off) < 3 && d - len > 6) off = (off + (d - len) / 2) % (d - len);   // not the same stretch twice in a row
      bed.off = off;
      const rate = 0.95 + Math.random() * 0.1, dur = len / rate;
      const t0 = Math.max(bed.next, ctx.currentTime + 0.02);
      const s = ctx.createBufferSource(); s.buffer = bed.buf; s.playbackRate.value = rate;
      const cg = ctx.createGain(); cg.gain.value = 0;
      cg.gain.setValueCurveAtTime(this._xIn, t0, X);
      cg.gain.setValueCurveAtTime(this._xOut, t0 + dur - X, X);
      s.connect(cg); cg.connect(bed.g);
      s.start(t0, off, len);
      s.onended = () => { try { s.disconnect(); cg.disconnect(); } catch (e) { /* */ } };
      bed.next = t0 + dur - X;
    }
  }

  _updateAmbient() {
    try {
      if (!this.ctx || !this._ambStarted) return;
      for (const k in this._amb) { const b = this._amb[k]; if (b && b.buf) this._bedFill(b); }
      const now = this.ctx.currentTime;
      if (this._ambT !== undefined && now - this._ambT < 0.4) return;
      this._ambT = now;
      let frac = 0;
      const map = this.game && this.game.map;
      if (map && map.tiles) {
        const N = map.size, L = this.listener;
        let n = 0, w = 0;
        const r = 8;
        for (let dz = -r; dz <= r; dz += 2) for (let dx = -r; dx <= r; dx += 2) {
          const tx = Math.floor(L.x) + dx, tz = Math.floor(L.z) + dz;
          if (tx < 0 || tz < 0 || tx >= N || tz >= N) continue;
          n++;
          const t = map.tiles[tz * N + tx];
          if (t === 3 || t === 4) w++;
        }
        frac = n ? w / n : 0;
      }
      this._waterFrac = frac;
      const zoom = Math.min(1, Math.max(0.25, 40 / (this.listener.dist + 10)));
      const wa = this._amb.water, wi = this._amb.wind;
      // the beds rise and fall over half a minute and rest almost silent for a while every few minutes
      const breath = 0.68 + 0.32 * Math.sin(now * 0.21) * Math.sin(now * 0.083 + 1), rest = now % 210 > 140 ? 0.3 : 1;
      if (wa) wa.g.gain.setTargetAtTime(Math.min(0.34, frac * 0.7) * zoom * breath * rest, now, 1.6);
      // woods / own village / open grass around the camera (trees and buildings within ~12 tiles)
      const g = this.game, L2 = this.listener;
      let trees = 0, homes = 0;
      if (g && !this.demo) {
        // trees: a coarse 8-tile density grid, rebuilt every 15 s (the trees are thousands of entities); own buildings: a direct count
        const N = g.map && g.map.size;
        if (N && (!this._treeG || this._treeG.g !== g || now - this._treeG.t > 15)) {
          const C = Math.ceil(N / 8), a = new Uint16Array(C * C);
          if (g.entities) for (const e of g.entities.values()) if (e && e.type === 'tree' && !e.dead) { const i = ((e.z / 8) | 0) * C + ((e.x / 8) | 0); if (i >= 0 && i < a.length) a[i]++; }
          this._treeG = { g, t: now, C, a };
        }
        const T = this._treeG;
        if (T) { const cx = (L2.x / 8) | 0, cz = (L2.z / 8) | 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const x = cx + dx, z = cz + dz; if (x >= 0 && z >= 0 && x < T.C && z < T.C) trees += T.a[z * T.C + x]; } }
        const me = this._me();
        for (const b of g.buildings || []) if (b && !b.dead && b.owner === me && (b.x - L2.x) ** 2 + (b.z - L2.z) ** 2 < 144) homes++;
      }
      const fo = Math.min(1, trees / 40), vi = Math.min(1, homes / 5), me2 = Math.max(0, 1 - fo - frac) * (1 - vi * 0.5);
      this._forestFrac = fo;   // (the far wolf howl, see _startAmbient)
      const near = Math.min(1, Math.max(0.35, 30 / (L2.dist + 6)));   // (a little quieter when zoomed far out)
      const set = (k, v) => { const b = this._amb[k]; if (b) b.g.gain.setTargetAtTime(v * near * breath * rest, now, 1.6); };
      set('forest', fo * AMB_MAX.forest); set('village', vi * AMB_MAX.village); set('meadow', (this.demo ? 0 : me2) * AMB_MAX.meadow);
      // more wind when zoomed far out
      if (wi) wi.g.gain.setTargetAtTime(0.3 + 0.4 * (1 - zoom), now, 0.8);
    } catch (e) { /* ignore */ }
  }

  // ---------- game binding ----------
  _audible(x, z, e) {
    try {
      const g = this.game;
      if (!g) return false;
      if (e && this._isAllyOwner(e.owner)) return true;
      if (e && e.kind === 'unit' && typeof g.isEntityVisible === 'function') return !!g.isEntityVisible(e);
      const map = g.map, fog = g.fog;
      if (!map || !fog) return true;
      const N = map.size;
      const tx = Math.floor(x), tz = Math.floor(z);
      if (tx < 0 || tz < 0 || tx >= N || tz >= N) return false;
      return fog[tz * N + tx] >= 1;
    } catch (err) { return true; }
  }

  // local player id (multiplayer: game.me; single-player: 0)
  _me() { const g = this.game; return g && g.me != null ? g.me : 0; }
  _isMine(owner) { return owner === this._me(); }
  // own or allied (same team) owner; falls back to own-only when the game has no team API
  _isAllyOwner(owner) {
    const g = this.game, me = this._me();
    if (owner === me) return true;
    if (owner == null || owner < 0) return false;
    try { if (g && typeof g.isAlly === 'function') return !!g.isAlly(me, owner); } catch (err) { /* */ }
    return false;
  }

  _at(name, e, vol) {
    if (!e || typeof e.x !== 'number') return;
    if (!this._audible(e.x, e.z, e)) return;
    this.play(name, { x: e.x, z: e.z, vol: vol === undefined ? 1 : vol });
  }

  // melee contact sound group for attacker -> target
  _meleeGroup(attacker, target) {
    const at = attacker.type;
    if (target && target.kind === 'building') return 'bldHit';
    const soft = !target || SOFT_UNITS[target.type];
    const r = Math.random();
    if (at === 'yilan') return r < 0.3 ? 'serpentHiss' : soft ? 'fleshHit' : r < 0.6 ? 'armorHit' : 'cavHit';   // the snake soldier: claws and teeth, no blade
    if (at === 'bozkurt') return r < 0.5 ? 'wolfSnarl' : soft ? 'fleshHit' : 'cavHit';   // the grey wolf bites
    if (CAV_UNITS[at]) {
      if (soft || r < 0.45) return 'cavHit';
      return at === 'lightcav' ? 'swordClash' : 'heavyClang';
    }
    if (soft && r < 0.7) return 'fleshHit';
    if (!soft && r < 0.2) return 'armorHit';   // shield / armour block
    if (at === 'spearman') return 'spearHit';
    if (at === 'heavyinf' || at === 'tepegoz' || at === 'evren') return 'heavyClang';
    return 'swordClash';
  }

  attach(game) {
    try {
      // unsubscribe from the previous game
      if (this.game && this.game.events && this.game.events.off) {
        for (const [n, fn] of this._subs) { try { this.game.events.off(n, fn); } catch (e) { /* */ } }
      }
      this._subs = [];
      if (this._mus && this._mus.on) this._musicStop(true);
      this.game = game;
      if (game && !this.demo && this._ready) this._voPreload();
      if (game && !this.demo) this.loadRest(true);   // a match: its sounds now, if the background loading has not got to them
      if (!game || !game.events || !game.events.on) return;
      const on = (name, fn) => {
        const safe = (p) => { try { fn(p || {}); } catch (e) { /* never break the sim */ } };
        game.events.on(name, safe);
        this._subs.push([name, safe]);
      };

      on('gatherTick', ({ unit, res }) => {
        if (res === 'fish' || unit?.type === 'fishboat' || unit?.naval) return; // no short water sound in assets/sfx
        // food (farms, berries, hunting) is silent: the 'rustle' cloth swish on every farmer's tick was the endless "gırç gırç" 
        if (res !== 'wood' && res !== 'stone' && res !== 'gold') return;
        const n = res === 'wood' ? 'chop' : 'pick';
        this._at(n, unit);
      });
      on('deposit', ({ unit, owner, res }) => {
        if (!this._isMine(owner)) return;
        this._at('deposit', unit, res === 'gold' ? 1.3 : 1);
      });
      on('board', ({ unit, transport }) => { this._at('board', unit || transport); });
      on('unload', ({ transport }) => { if (transport) this._at('board', transport, 0.9); });
      on('buildStart', ({ e }) => { this._at('hammer', e, 1.2); });
      on('buildTick', ({ unit }) => { this._at('hammer', unit); }); // every second per working builder (construction and repair)
      on('buildComplete', ({ e }) => { this._at('buildDone', e); });
      on('treeFelled', ({ e }) => { this._at('treeFall', e); });
      // (farm harvest: silent too, see gatherTick)

      on('attack', ({ attacker, target, ranged }) => {
        if (!attacker) return;
        // battle music: an enemy player attacking you or an ally starts it; your side fighting back keeps it going
        if (target && !this.game?.cfg?.tutorial && !this.demo) {
          const pl = this.game?.players || [], a = attacker.owner, b = target.owner;
          const side = (o) => (o == null || !pl[o] ? 0 : this._isMine(o) || this._isAllyOwner(o) ? 1 : 2);
          const sa = side(a), sb = side(b);
          if (sa === 2 && sb === 1) this._fight(true); else if (sa === 1 && sb === 2) this._fight(false);
        }
        if (attacker.kind === 'unit' && attacker.anim === 'build') { this._at('hammer', attacker); return; }
        const t = attacker.type;
        // the titans: Evren breathes fire, Tuğrul throws lightning (both 'ranged' in the sim: not the arrow volley),
        // Tepegöz's club is a heavy clang (below); now and then a titan roars as it fights
        if (attacker.kind === 'unit' && CREATURE[t] && t !== 'bozkurt') {
          if (Math.random() < 0.3) this._call(attacker, 0.8);
          if (t === 'evren') { this._at('evrenFire', target || attacker); return; }
          if (t === 'tugrul') {
            const civ = this._civ(attacker.owner);
            // Nine-Tailed Fox (cin) and Chimera (bizans) breathe fire instead of eagle lightning shriek
            this._at(civ === 'cin' || civ === 'bizans' ? 'evrenFire' : 'tugrulBolt', target || attacker);
            return;
          }
        }
        if (t === 'genckraken') { this._at('krakenHit', target || attacker, 0.8); return; }
        if (ranged) {
          let n = 'bow';
          if (attacker.kind === 'building') n = t === 'castle' ? 'crossbow' : 'bow';   // castles shoot bolts, towers arrows (every age)
          else if (t === 'alevkusu') n = 'evrenFire';
          else if (STONE_UNITS[t]) n = 'catapult';
          else if (t === 'crossbow') n = 'crossbow';
          this._at(n, attacker);
        } else if (t === 'ram') {
          this._at('ram', target || attacker);
        } else if (isWorker(t)) {
          this._at('toolHit', target || attacker, 0.85);
        } else {
          // melee weapon contact: the sim applies the damage right after this event, so play it here (attacker type is known)
          this._at(this._meleeGroup(attacker, target), target || attacker);
        }
      });
      on('hit', ({ target, x, z, proj }) => {
        if (!proj) return;   // melee contact already played on 'attack'
        const px = typeof x === 'number' ? x : target && target.x;
        const pz = typeof z === 'number' ? z : target && target.z;
        if (typeof px !== 'number' || typeof pz !== 'number') return;
        if (!this._audible(px, pz, target && target.kind === 'unit' ? target : null)) return;
        const unitHit = target && target.kind === 'unit' && !target.naval;
        let n, vol = 1;
        if (proj === 'arrow') { if (!unitHit) return; n = 'arrowFlesh'; }   // (owner: no ground-hit sound for arrows)
        else if (proj === 'bullet') { n = unitHit ? 'arrowFlesh' : 'arrowWood'; vol = 0.6; }
        else if (proj === 'stone') n = 'stoneCrash';
        else if (proj === 'alevkusu') { n = 'stoneCrash'; vol = 1.2; }
        else if (proj === 'cannonball') n = 'stoneCrash';   // (no gunpowder in this world: a big stone)
        else return;
        this.play(n, { x: px, z: pz, vol });
      });
      on('death', ({ e }) => {
        if (!e) return;
        if (e.kind === 'building') { this._at((e.size || 2) >= 3 ? 'collapseLarge' : 'collapseSmall', e); return; }
        if (e.kind === 'unit') {
          if (e.naval) this._at('shipSink', e);
          else if (SIEGE_UNITS[e.type]) this._at('collapseSmall', e, 0.7);
          else if (CREATURE[e.type]) this._at(CREATURE[e.type].death, e);   // a wolf's yelp, a titan falling
          else this._at('death', e);   // no CC0 horse recording: cavalry riders use the human grunts
        }
      });

      on('serpent', ({ e }) => this._at('serpentHiss', e));   // the guard of a cave strikes, falls (src/sim/lair.js)
      on('serpentFall', ({ e }) => this._at(e.type === 'kraken' ? 'krakenDeath' : 'serpentDeath', e));
      on('yilan', ({ e }) => this._at('serpentHiss', e));   // (a villager became a snake soldier)
      on('lairTry', ({ e }) => this._at(e.type === 'kraken' ? 'board' : 'serpentHiss', e, 0.6));
      on('krakenRise', ({ e }) => { this._at('krakenRise', e); this._at('krakenRoar', e); });
      on('krakenUp', ({ e }) => { this._at('krakenRise', e); this._at('krakenRoar', e); });
      on('krakenOurs', ({ e }) => { this._at('krakenRise', e); this._at('krakenRoar', e); });
      on('krakenDown', ({ e }) => this._at('krakenRise', e));
      on('krakenHit', ({ e }) => this._at('krakenHit', e));
      on('lair', ({ owner }) => { if (owner >= 0) this.play(this._isMine(owner) || this._isAllyOwner(owner) ? 'questBell' : 'enemyAge'); });

      // a new unit: the armourer's clank; a wolf howls, a titan roars / hisses, Şifacı beats her drum
      on('trained', ({ e, building }) => {
        if (!e || !this._isMine(e.owner)) return;
        this._voNeed(CREATURE[e.type] ? '' : this._voRole(e));
        if (CREATURE[e.type]) this._call(e, 1, building);
        else if (e.type === 'healer') this._at('kamDrum', building || e, 1.4);
        else this._at('trained', building || e);
      });
      // Şifacı healing (once a second per healer in the sim; kamDrum's minGap keeps it to one drum every few seconds)
      on('heal', ({ e, targets }) => { if (e && targets && targets.length && this._isAllyOwner(e.owner)) this._at('kamDrum', e); });
      on('researched', ({ owner }) => { if (this._isMine(owner)) this.play('researched'); });
      on('ageUpStart', ({ owner }) => { if (this._isMine(owner)) this.play('ageRiser', { vol: 0.7 }); });
      on('ageUp', ({ owner, dev }) => {
        if (this._isMine(owner) && !dev) {
          this.play('ageRiser');
          this.play('ageHorn', { delay: 0.5 });
          this.play('ageBoom', { delay: 1.9 });
        } else if (this._isAllyOwner(owner)) {
          // ally aged up: soft positive cue (two kopuz notes, quiet)
          this.play('questBell', { vol: 0.5 });
        } else {
          this.play('enemyAge');
          this.play('enemyAgeDrum', { delay: 0.15 });
        }
      });
      on('questDone', () => { this.play('quest'); });
      // (one horn: the three-part alarm was too much) the boru with the war davul struck under it at the same
      // time , so the alarm is no longer than before
      on('underAttack', () => { this.play('alarm'); this.play('alarmDrum'); });
      on('notify', ({ type, text }) => { if (type === 'warn' && text !== 'Saldırı altındasın!' && text !== tr('Saldırı altındasın!')) this.play('notify'); });   // (the attack has its own alarm)
      on('gameOver', ({ won }) => { this._musicStop(true); this.play(won ? 'gameWon' : 'gameLost'); this.play(won ? 'winDrum' : 'loseDrum', { delay: 0.3 }); });
      // the peace time is over: boru and the call to war on the kös
      on('peaceEnded', () => { if (!this.demo) { this.play('warHorn'); this.play('warDrum', { delay: 0.25 }); } });
      // you rang the town bell: the davul calls the villagers in
      on('townBell', ({ owner, active }) => { if (active && this._isMine(owner) && !this.demo) this.play('warDrum', { vol: 0.8 }); });
      // a player is beaten (not the end of the game: gameOver has its own): one kös far away
      on('playerDefeated', ({ id }) => { if (!this.demo && !this.game?.over && id !== this._me()) this.play('defeatDrum'); });
    } catch (e) { /* never throw */ }
  }
}

// Both the small splash import and main.js take the same player, even after a CDN fallback.
export function openingAudio() {
  if (window.__otukenAudio) return window.__otukenAudio;
  const audio = window.__otukenAudio = new AudioManager();
  audio.demo = true;
  audio._song = MENU_TRACKS.find(t => t.id === 'bir-at-gordum') || MENU_TRACKS[0];
  audio.init();
  audio.setMenuMusic(true);
  const ctx = audio.ctx, button = document.getElementById('bs-sound');
  const reveal = () => document.getElementById('boot-splash')?.dispatchEvent(new Event('otuken-ready'));
  if (ctx) { try { openingKnob(audio); } catch (e) { /* the settings have it too */ } }
  if (!ctx || !button || !audio._menuMus) { reveal(); return audio; }
  audio._menuMus.onStarted = reveal;
  const events = ['pointerdown', 'touchend', 'keydown', 'click'];
  const unlock = () => audio.resume();
  const stop = () => {
    button.hidden = true;
    for (const ev of events) window.removeEventListener(ev, unlock, true);
    ctx.removeEventListener('statechange', check);
  };
  const check = () => {
    if (ctx.state === 'running') { stop(); audio._menuApply(); }
    else if (button.isConnected) { button.hidden = false; reveal(); }
  };
  for (const ev of events) window.addEventListener(ev, unlock, { capture: true, passive: true });
  ctx.addEventListener('statechange', check);
  check();
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  setTimeout(stop, 12500);
  return audio;
}
