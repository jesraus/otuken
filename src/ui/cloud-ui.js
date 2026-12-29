// Ötüken - account UI: the sign-in window (Google is the only way in, and signing in is required to play), the
// account card of the main menu, avatars, the account part of the Profil screen, save badges and the delete-save
// question. All user-controlled text (e-mail, names, server messages) goes in via textContent only; avatar markup
// is constant SVG from src/avatars.js.
import { GUEST, LOCAL_PROFILE } from '../testmode.js';
import { ico, demir } from '../icons.js';
import { avatarById, avatarOf, defaultAvatar, isPhotoAvatar, AVATARS } from '../avatars.js';
import { TP_RULES } from '../cloud/sync.js';
import { levelOf, tierById, PLACEMENT_MATCHES } from '../rank.js';
import { checkName, guestName, lastGuest, NAME_MAX } from '../profile.js';
import { ask } from './ask.js';
import { tr, loc, LANG, setLang } from '../i18n.js';
import { GAME_NAME, GAME_RUNES } from './theme3.js';
import { assetUrls } from '../cdn.js';

const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e; };
const safe = (fn, fb) => { try { return fn(); } catch (e) { console.warn(e); return fb; } };
const STATUS_ICON = { synced: 'save', pending: 'hour', offline: 'lock', expired: 'lock', busy: 'hour' };
// the multicolour Google "G" (constant markup, no user data)
const G_SVG = '<svg class="gbtn-g" viewBox="0 0 48 48" width="18" height="18" aria-hidden="true" focusable="false">' +
  '<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>' +
  '<path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>' +
  '<path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>' +
  '<path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

// ---------- avatars ----------
let photoRelayBase = '';
export function setPhotoRelayBase(base) { photoRelayBase = String(base || '').replace(/\/+$/, ''); }
// a round avatar (id from the profile; photo 'ph-...' -> <img>, unknown / missing -> the automatic one of uid)
export function avatarEl(id, uid, cls = '') {
  const s = h('span', 'av' + (cls ? ' ' + cls : ''));
  const renderPreset = (presetId) => {
    const a = avatarById(presetId);
    s.textContent = '';
    if (a) { s.innerHTML = ico(a.pic); s.title = tr(a.name); }
  };
  if (isPhotoAvatar(id)) {
    const img = document.createElement('img');
    img.className = 'av-photo';
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = photoRelayBase + '/mp/photo/' + id.slice(3);
    img.onerror = () => renderPreset(defaultAvatar(uid));
    s.append(img);
    return s;
  }
  renderPreset(avatarOf(id, uid));
  return s;
}
// a grid of all avatars; onPick(id). current: the selected one
export function avatarPicker(current, onPick) {
  const g = h('div', 'av-grid');
  for (const a of AVATARS) {
    const b = h('button', 'av-pick' + (a.id === current ? ' on' : ''));
    b.type = 'button'; b.title = tr(a.name); b.setAttribute('aria-label', tr(a.name));
    b.innerHTML = ico(a.pic);
    b.onclick = () => onPick(a.id, b);
    g.append(b);
  }
  return g;
}
export const tpText = (n) => (n | 0).toLocaleString(loc()) + ' TP';
export const TP_RULE_TEXT = tr('Zafer +{0} TP · Yenilgi +{1} TP · Yarıda bırakılan ya da 5 dakikadan kısa maç {2} TP. Puanlar oyun sunucusunda doğrulanır.', TP_RULES.won, TP_RULES.lost, TP_RULES.abandoned);
// subtle skill-tier pill ('bronz'|'gumus'|'altin'|'elmas'|'efsane'|'unplaced') -> span | null
export function rankBadge(tierId, cls = '') {
  if (tierId === 'unplaced') {
    const s = h('span', 'rk-tier rk-unplaced' + (cls ? ' ' + cls : ''), tr('Yerleştirmede'));
    s.title = tr('Yerleştirme tamamlanınca kademe açılır');
    return s;
  }
  const t = tierById(tierId);
  if (!t) return null;
  const s = h('span', 'rk-tier rk-' + t.id + (cls ? ' ' + cls : ''), t.label);
  s.title = t.label;
  return s;
}

// (owner: "rank yoksa boş duruyor… ne uygun olur sen düşün") no tier yet: the placement progress as a goal, "Yerleştirme 3/10"
export function placementBadge(mp, need, cls = '') {
  need = (need | 0) || PLACEMENT_MATCHES;
  const cur = Math.max(0, Math.min(need, mp | 0));
  // ("yerleştirme de anlaşılmıyor") plain words: how many matches are left to get a rank
  const left = need - cur;
  const s = h('span', 'rk-tier rk-unplaced' + (cls ? ' ' + cls : ''), left > 0 ? tr('Rank için {0} maç', left) : tr('Rank yakında'));
  s.title = tr('{0} çok oyunculu maç oynayınca rank ligin (Bronz, Gümüş, Altın, Elmas, Efsane) belirlenir', need);
  return s;
}

// ---------- sign in ----------
const mergeQuestion = (n) => ask({ title: tr('Maç Geçmişi'), text: tr('Bu bilgisayarda giriş yapılmadan oynanmış {0} maç var.\nBu maçlar hesabına eklensin mi?', n), ok: tr('Hesabıma ekle'), cancel: tr('Ekleme') });
function loginNote(r, email) {
  if (r.newAccount) return tr('Hoş geldin! Hesabın hazır.');
  const parts = [tr('Giriş yapıldı: {0}.', email)];
  if (r.merged) parts.push(tr('{0} maç hesabına eklendi.', r.merged));
  return parts.join(' ');
}
// a game in progress (paused behind the menu) would be lost by a redirect: then a blocked popup is only reported
const gameRunning = (ui) => !!safe(() => ui.game && !ui.game.over && !ui.app.demo, false);

// the game page sits in a frame (nuveworks.com/otuken): Google refuses to be shown in a frame (error 403), so a blocked
// popup must never turn into a redirect there
const framed = () => { try { return window.self !== window.top; } catch (e) { return true; } };
let popupBlocked = 0;   // the first blocked popup only asks for another click (the SDK is loaded by then, so it opens at once)

let carriedError = '';   // an error to show on the screen that is rebuilt after a failed sign in
// the Google sign-in flow. opts: {back() (rebuild the screen the button was on), done(note), say(text, good)}
export async function googleLogin(ui, opts = {}) {
  const cloud = ui.app.cloud;
  const say = opts.say || (() => {});
  if (!cloud) { say(tr('Hesap sistemi bu tarayıcıda başlatılamadı.'), false); return null; }
  // (a new account gets a name from its e-mail first, so that it always has one; firstScreen then asks for the wanted one)
  const r = await cloud.loginGoogle({ allowRedirect: popupBlocked > 0 && !framed() && !gameRunning(ui), askMerge: (n) => mergeQuestion(n) });
  if (r && r.code === 'auth/popup-blocked') popupBlocked++;
  return finish(ui, r, opts);
}
function finish(ui, r, opts) {
  const cloud = ui.app.cloud, say = opts.say || (() => {});
  if (!r) return r;
  if (r.redirecting) { say(tr('Google sayfasına yönlendiriliyor...'), true); return r; }
  if (!r.ok) {
    if (!r.silent) safe(() => ui._error());
    say(r.code === 'auth/popup-blocked' ? tr('Tarayıcın Google penceresini engelledi. Düğmeye bir kez daha bas. Yine açılmazsa adres çubuğundan bu site için açılır pencerelere izin ver.') : r.error || '', false);
    return r;
  }
  const email = safe(() => cloud.user.email, '') || '';
  const go = () => (opts.done || ((note) => ui._menuMain(note)))(loginNote(r, email));
  if (r.newAccount) firstScreen(ui, go); else go();
  return r;
}
// back from signInWithRedirect (main.js boot): finish the sign in, then the main menu
export async function resumeGoogleRedirect(ui) {
  const cloud = ui.app.cloud;
  if (!cloud) return;
  const box = nightGate(ui);   // (the same night as the login screen it came from)
  const card = h('div', 'gate-card');
  card.append(h('div', 'mpnote', tr('Google ile giriş tamamlanıyor...')));
  box.append(card);
  const r = await cloud.finishGoogleRedirect({ askMerge: (n) => mergeQuestion(n) });
  if (!r) { ui._menuMain(); return; }
  if (!r.ok) { carriedError = r.silent ? '' : (r.error || ''); ui._menuMain(); return; }
  finish(ui, r, {});
}

// a "Google ile Giriş Yap" button + its message line. opts: {done, label, small, wide}
export function googleBlock(ui, opts = {}) {
  const cloud = ui.app.cloud;
  const wrap = h('div', 'acc-google');
  const btn = h('button', 'gbtn' + (opts.small ? ' small' : '') + (opts.wide ? ' wide' : ''));
  btn.type = 'button';
  btn.innerHTML = G_SVG;
  btn.append(h('span', 'gbtn-t', opts.label || tr('Google ile Giriş Yap')));
  btn.setAttribute('aria-label', opts.label || tr('Google ile Giriş Yap'));
  const msg = h('div', 'mperr hidden');
  msg.setAttribute('role', 'status');
  const say = (t, good) => { msg.textContent = t || ''; msg.className = t ? 'mperr' + (good ? ' prof-ok' : '') : 'mperr hidden'; };
  wrap.append(btn, msg);
  // in a frame: the way out when the popup stays blocked, the game in its own tab (a plain link is never blocked)
  const tab = h('a', 'gbtn-tab hidden', tr('Oyunu ayrı sekmede aç'));
  tab.href = location.origin + location.pathname; tab.target = '_blank'; tab.rel = 'noopener';
  if (framed()) wrap.append(tab);
  if (carriedError) { say(carriedError, false); carriedError = ''; }
  // the SDK starts loading when the pointer / focus reaches the button: the popup then opens right on the click
  const warm = () => safe(() => cloud && cloud.google && cloud.google.warm());
  btn.addEventListener('pointerenter', warm, { once: true });
  btn.addEventListener('pointerdown', warm, { once: true });
  btn.addEventListener('focus', warm, { once: true });
  let busy = false;
  btn.onclick = async () => {
    if (busy) return;
    safe(() => ui._click()); safe(() => ui.app.audio?.resume());
    if (!cloud) { say(tr('Hesap sistemi bu tarayıcıda başlatılamadı.'), false); return; }
    busy = true; btn.disabled = true; say(tr('Google penceresi açılıyor...'), true);
    try { const r = await googleLogin(ui, { done: opts.done, say }); tab.classList.toggle('hidden', !(r && r.code === 'auth/popup-blocked')); } catch (e) { console.warn('[cloud]', e); say(tr('Google ile giriş başarısız.'), false); } finally {
      busy = false; btn.disabled = false;
      if (msg.textContent === tr('Google penceresi açılıyor...')) say('', false);
    }
  };
  return wrap;
}

// the first window: nothing is playable before signing in with Google
// (owner 2026-12-14: "bu ekran çok güzel") the loading screen's night steppe goes on behind it - stars, the emblem,
// the name with its runes, smoke from the yurts - and one gold-framed card holds the sign in; what an account keeps
// folds under "Hesabın neyi saklar?". Look: src/ui/brand.css (.gate-night). A look only: the sign in is the same.
// the night steppe, the emblem and the name: a menu box on it (login screen, and "Google ile giriş tamamlanıyor")
function nightGate(ui) {
  const box = ui._menuBox('');
  box.classList.add('acc-gate', 'gate-night');
  const sky = h('div', 'gate-sky');   // (inside the menu layer: the next menu screen clears it)
  // (the two tents with a roof top in assets/brand/steppe.svg, viewBox 1600 x 260: x 324 / 1208, top y 156 / 147)
  for (const [x, y, d] of [[20.25, 6.5, 0], [20.25, 6.5, 3], [75.5, 7.06, 1.5], [75.5, 7.06, 4.5]]) {
    const s = h('span', 'gate-smoke'); s.style.setProperty('--x', x); s.style.setProperty('--y', y); s.style.animationDelay = d + 's'; sky.append(s);
  }
  ui.menuEl.prepend(sky);
  const brand = h('div', 'gate-brand');
  const logo = document.createElement('img'); logo.alt = GAME_NAME; logo.draggable = false; logo.src = assetUrls('ui/logo.webp')[0];
  const row = h('span', 'oy-logo'); row.append(logo);
  brand.append(row, h('div', 'gate-tag', tr('Obanı kur · Titanları uyandır')));
  box.append(brand);
  return box;
}
// Türkçe / English, side by side: in the main menu's bottom corner and on the first screen (owner 2026-12-29). The page
// loads again in the chosen language (i18n.js setLang)
export function langSwitch(ui) {
  const w = h('div', 'dilsec'); w.setAttribute('role', 'group'); w.setAttribute('aria-label', 'Dil / Language');
  for (const [v, t] of [['tr', 'Türkçe'], ['en', 'English']]) {
    const b = h('button', LANG === v ? 'on' : '', t); b.type = 'button'; b.lang = v; b.setAttribute('aria-pressed', LANG === v ? 'true' : 'false');
    b.onclick = () => { if (LANG === v) return; safe(() => ui._click()); setLang(v); };
    w.append(b);
  }
  return w;
}
// opts.online: asked for on the way to a game with others (then: what goes on afterwards); playing alone needs no account
export function loginScreen(ui, opts = {}) {
  const box = nightGate(ui);
  const card = h('div', 'gate-card');
  card.append(h('h2', '', opts.online ? tr('Çevrim içi oyna') : tr('Hoş Geldin, Komutan')));
  if (opts.online) card.append(h('p', 'gate-text', tr('Başkalarıyla oynamak için Google hesabınla giriş yap. Böylece herkesin tek hesabı olur, hile yapan engellenebilir.')));
  if (LOCAL_PROFILE) card.append(h('p', 'gate-text', GUEST ? tr('Üyelik gerekmez, adını biz veririz. Puanın ve kayıtların bu tarayıcıda kalır; odaya girersen adını odadakiler görür.') : tr('Bu tarayıcıda Google girişi çalışmıyor. Tek başına oynayabilirsin, kayıtların bu bilgisayarda kalır.')));
  else if (!ui.app.cloud) card.append(h('div', 'mperr', tr('Hesap sistemi bu tarayıcıda başlatılamadı (çerezler ya da site verileri engellenmiş olabilir). Tek başına oynayabilirsin.')));
  else card.append(googleBlock(ui, { wide: true, done: opts.then ? () => opts.then() : undefined }));
  // a guest is asked nothing: he goes on as before, or gets a random name (owner 2026-12-25); Google stays the big button
  const had = safe(() => ui.app.getProfile(), null), old = had ? null : safe(() => lastGuest(localStorage), null);
  const alone = h('button', 'mbtn ' + (LOCAL_PROFILE ? 'primary' : 'gate-tek'), opts.online ? tr('Geri dön') : old || had ? tr('{0} olarak devam et', (old || had).name) : LOCAL_PROFILE ? tr('Misafir olarak oyna') : tr('Misafir olarak tek başına oyna')); alone.type = 'button';
  alone.onclick = () => { safe(() => ui._click()); safe(() => ui.app.audio?.resume()); if (!safe(() => ui.app.getProfile(), null)) { if (old) ui.app.replaceProfile(old); else ui.app.createProfile(guestName()); } ui._menuMain(); };
  card.append(alone);
  if (LOCAL_PROFILE) { box.append(card, langSwitch(ui)); return; }
  // where the data lives, in three plain lines (owner 2026-12-23). It must stay true: src/ui/privacy-ui.js has the whole list
  const veri = h('ul', 'gate-veri');
  for (const s of [tr('Verilerin bizim sunucumuzda saklanmaz. Hesabın ve kayıtların Google altyapısında (Firebase), ayarların bu tarayıcıda durur.'), tr('Google parolanı görmeyiz. E-postanı oyunculara göstermeyiz.'), tr('Reklam ve izleme aracı yok, verilerini satmayız.')].slice(0, opts.online ? 1 : 3)) veri.append(h('li', '', s));
  card.append(veri);
  const more = h('details', 'gate-more');
  more.append(h('summary', '', tr('Hesabın neyi saklar?')),
    h('p', 'gate-text', tr('Tek başına oynamak için hesap gerekmez, kayıtların bu tarayıcıda kalır. Google ile girersen adın, avatarın, puanın, maç geçmişin ve kayıtların hesabına bağlanır ve her bilgisayarda seninle gelir.')),
    h('p', 'gate-small', tr('Kullanıcı adını ilk girişte seçersin, sonra Profil ekranından değiştirebilirsin.')));
  if (!opts.online) card.append(more);   // (short enough for a small screen)
  box.append(card);   // (owner: no 'Nasıl Oynanır' link before signing in)
  // (owner) the privacy policy, one small line under the sign-in
  const pl = h('p', 'gate-small gate-priv');
  const [pre, post] = tr('Giriş yaparak {0} metnini okumuş sayılırsın.').split('{0}');
  import('./privacy-ui.js').then((m) => { const a = m.privacyLink(ui, 'gate-plink'); a.textContent = tr('Gizlilik Politikası'); pl.append(pre || '', a, post || ''); }).catch(() => pl.remove());
  box.append(pl);
  if (!opts.online) box.append(langSwitch(ui));
}

// the only two questions after the first sign in (owner 2026-12-23): the user name, and man / woman / rather not say.
// The answer picks the first portrait and stays in this browser; it is not part of the account.
export const GENDER_KEY = 'otuken.cinsiyet';
const FIRST_FACE = { e: ['crown', 'helm', 'bow', 'swords', 'horse'], k: ['ship'] };
export function firstScreen(ui, done) {
  const cloud = ui.app.cloud, prof = safe(() => ui.app.getProfile(), null) || { name: '', uid: '' };
  const box = nightGate(ui), card = h('form', 'gate-card gate-ilk'); card.noValidate = true;
  card.append(h('h2', '', tr('Seni nasıl çağıralım?')));
  const lbl = h('label', 'gate-soru', tr('Kullanıcı adı'));
  const inp = h('input', 'mpinput'); inp.maxLength = NAME_MAX; inp.value = prof.name; inp.autocomplete = 'nickname'; inp.spellcheck = false;
  inp.onkeydown = (ev) => ev.stopPropagation();   // (Enter sends the form; the game's keys must not see the typing)
  lbl.append(inp);
  const set = h('div', 'gate-soru', tr('Cinsiyet')), seg = h('div', 'seg'); set.append(seg); seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', tr('Cinsiyet'));
  let g = null;
  for (const [id, text] of [['e', tr('Erkek')], ['k', tr('Kız')], ['', tr('Belirtmek istemiyorum')]]) {
    const b = h('button', '', text); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false');
    b.onclick = () => { safe(() => ui._click()); g = id; for (const x of seg.children) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); } say(''); };
    seg.append(b);
  }
  const msg = h('div', 'mperr hidden'); msg.setAttribute('role', 'status');
  const say = (t) => { msg.textContent = t; msg.className = t ? 'mperr' : 'mperr hidden'; };
  const ok = h('button', 'mbtn primary', tr('Tamam')); ok.type = 'submit';
  card.append(lbl, set, msg, ok, h('p', 'gate-small', tr('Cinsiyetin yalnızca ilk portreni seçer ve bu tarayıcıda kalır.')));
  card.onsubmit = async (ev) => {
    ev.preventDefault(); if (ok.disabled) return; safe(() => ui._click());
    const n = checkName(inp.value); if (!n.ok) { say(n.error); inp.focus(); return; }
    if (g === null) { say(tr('Bir cinsiyet seç ya da «Belirtmek istemiyorum» de.')); return; }
    ok.disabled = true;
    try {
      if (n.name !== prof.name) { const r = await cloud.rename(n.name); if (!r.ok) { say(r.error); inp.focus(); return; } }
      safe(() => localStorage.setItem(GENDER_KEY, g));
      const L = FIRST_FACE[g]; if (L) await Promise.resolve(safe(() => cloud.setAvatar(L[parseInt(String(prof.uid).slice(0, 6) || '0', 16) % L.length]))).catch(() => {});   // (only a picture: a failure must not stop the way in)
      done();
    } catch (e) { console.warn('[cloud]', e); say(tr('Kaydedilemedi. Tekrar dene.')); } finally { ok.disabled = false; }
  };
  box.append(card);
  setTimeout(() => { if (inp.isConnected) { inp.focus(); inp.select(); } }, 60);
}

// ---------- status ----------
// a small live "Senkronize / Bekliyor / Çevrimdışı" pill; updates itself while it is in the document
export function statusPill(cloud) {
  const s = h('span', 'acc-status');
  const draw = () => {
    const st = cloud.status;
    s.className = 'acc-status st-' + st;
    s.textContent = ' ' + cloud.statusText;
    if (STATUS_ICON[st]) s.insertAdjacentHTML('afterbegin', demir(STATUS_ICON[st]));
    s.title = cloud.lastError || '';
  };
  draw();
  const off = cloud.onChange(() => { if (!s.isConnected) { off(); return; } draw(); });
  return s;
}

// ---------- main menu ----------
// the online-game style frame around the main menu: a player plate top left (avatar, name, level + rank, TP bar),
// account chips top right (sync status, Profil). Lives in the menu layer (cleared with the next menu screen).
export function menuHud(ui) {
  const cloud = ui.app.cloud;
  const p = safe(() => ui.app.getProfile(), null);
  if (!cloud || !cloud.loggedIn || !p) return;
  const layer = ui.menuEl;
  layer.classList.add('with-hud');
  const plate = h('button', 'mh-plate');
  plate.type = 'button'; plate.title = tr('Profil');
  const avw = h('span', 'mh-avwrap');
  avw.append(avatarEl(p.avatar, p.uid, 'av-hud'));
  const lvBadge = h('span', 'mh-lv');
  avw.append(lvBadge);
  const txt = h('span', 'mh-txt');
  const name = h('span', 'mh-name', p.name);
  const rank = h('span', 'mh-rank');
  const bar = h('span', 'mh-bar'); const fill = h('i'); bar.append(fill);
  const nums = h('span', 'mh-nums');
  txt.append(name, rank, bar, nums);
  plate.append(avw, txt);
  const draw = () => {
    const L = levelOf(cloud.tp.tp);
    lvBadge.textContent = String(L.level);
    rank.textContent = tr('Seviye {0} · {1}', L.level, L.rank);
    fill.style.width = Math.round(L.frac * 100) + '%';
    nums.textContent = tpText(L.tp) + ' · ' + tr('sonraki seviye {0} TP', L.next);
  };
  draw();
  plate.onclick = () => { safe(() => ui._click()); import('./profile-ui.js').then((m) => m.openProfile(ui)); };
  const right = h('div', 'mh-right');
  right.append(statusPill(cloud));
  const pb = h('button', 'mh-chip', tr('Profil')); pb.type = 'button';
  pb.onclick = plate.onclick;
  const out = h('button', 'mh-chip', tr('Çıkış')); out.type = 'button'; out.title = tr('Çıkış yap');
  out.onclick = async () => {
    safe(() => ui._click());
    if (!(await ask({ title: tr('Çıkış'), text: tr('Çıkış yapılsın mı?\nProfilin, maç geçmişin ve kayıtların hesabında kalır.'), ok: tr('Çıkış Yap') }))) return;
    if (ui.app.game && !ui.app.demo) safe(() => ui.app.toMenu());
    cloud.logout(); ui._menuMain(tr('Çıkış yapıldı.'));
  };
  right.append(pb, out);
  const hud = h('div', 'menu-hud');
  hud.append(plate, right);
  layer.prepend(hud);
  const off = cloud.onChange(() => { if (!hud.isConnected) { off(); return; } draw(); });
  if (cloud.status === 'expired') {
    const box = layer.querySelector('.menu-box');
    const wrap = h('div', 'acc-expired');
    wrap.append(h('div', 'mperr', tr('Oturumun sona erdi: aynı Google hesabıyla tekrar giriş yap.')), googleBlock(ui, { small: true }));
    if (box) box.append(wrap);
  }
}
// (older layout: the account card under the menu buttons)
export function accountLine(ui, box) {
  const cloud = ui.app.cloud;
  const p = safe(() => ui.app.getProfile(), null);
  if (!cloud || !cloud.loggedIn || !p) return;
  const d = h('button', 'acc-card');
  d.type = 'button';
  d.title = tr('Profil');
  d.append(avatarEl(p.avatar, p.uid, 'av-md'));
  const txt = h('span', 'acc-card-txt');
  const top = h('span', 'acc-card-name', p.name);
  const sub = h('span', 'acc-card-sub');
  const tp = h('b', 'acc-tp', tpText(cloud.tp.tp));
  sub.append(tp, statusPill(cloud));
  txt.append(top, sub);
  d.append(txt, h('span', 'acc-card-go', tr('Profil ›')));
  d.onclick = () => { safe(() => ui._click()); import('./profile-ui.js').then((m) => m.openProfile(ui)); };
  const off = cloud.onChange(() => { if (!d.isConnected) { off(); return; } tp.textContent = tpText(cloud.tp.tp); });
  if (cloud.status === 'expired') {
    const wrap = h('div', 'acc-expired');
    wrap.append(h('div', 'mperr', tr('Oturumun sona erdi: aynı Google hesabıyla tekrar giriş yap.')), googleBlock(ui, { small: true }));
    box.append(d, wrap);
    return;
  }
  box.append(d);
}

// ---------- saves ----------
// marker for the save lists (markup): every save of a signed-in account can be in the cloud
export function saveBadge(s) {
  if (!s || !s.cloud || s.cloud === 'none') return '';
  if (s.cloud === 'newer') return demir('save') + ' ↓ ';
  return demir('save') + ' ';
}
export function saveBadgeTitle(s) {
  if (!s || !s.cloud) return '';
  return { only: tr('Yalnızca bulutta: açınca bu bilgisayara indirilir'), newer: tr('Buluttaki kopyası daha yeni: açınca indirilir'), synced: tr('Bu bilgisayarda ve bulutta (yedekli)'), none: tr('Yalnızca bu bilgisayarda (bulut yedeği bekliyor)') }[s.cloud] || '';
}
// -> Promise: null (cancelled) or {cloud: bool}
export async function confirmDeleteSave(s) {
  if (s && s.cloud === 'only') return (await ask({ title: tr('Kaydı Sil'), text: tr('Bu kayıt yalnızca bulutta. Buluttan silinsin mi? Geri alınamaz.'), ok: tr('Sil'), danger: true })) ? { cloud: true } : null;
  if (!(await ask({ title: tr('Kaydı Sil'), text: tr('Bu kayıt silinsin mi? Geri alınamaz.'), ok: tr('Sil'), danger: true }))) return null;
  // (the old confirm's Cancel here meant "this PC only": Esc / the cancel button keep that meaning)
  if (s && (s.cloud === 'synced' || s.cloud === 'newer')) return { cloud: await ask({ title: tr('Buluttaki Kopya'), text: tr('Bu kaydın buluttaki kopyası da silinsin mi?'), ok: tr('Buluttan da sil'), cancel: tr('Yalnızca bu bilgisayardan'), danger: true }) };
  return { cloud: false };
}
// bulk delete confirmation for several saves -> Promise: null (cancelled) or {cloud: bool}; the choice is for saves
// with a local copy: a cloud-only save is always deleted from the cloud (callers pass {cloud: true} for those)
export async function confirmDeleteSaves(items, all = false) {
  const n = items ? items.length : 0;
  if (!n) return null;
  const title = all ? tr('Tüm Kayıtları Sil') : tr('Seçili Kayıtları Sil');
  const text = all ? tr('{0} kaydın tamamı silinsin mi? Geri alınamaz.', n) : tr('Seçili {0} kayıt silinsin mi? Geri alınamaz.', n);
  if (!(await ask({ title, text, ok: tr('Sil'), danger: true }))) return null;
  const hasCloud = items.some((s) => s && (s.cloud === 'synced' || s.cloud === 'newer'));
  if (hasCloud) return { cloud: await ask({ title: tr('Buluttaki Kopyalar'), text: tr('Buluttaki kopyalar da silinsin mi?'), ok: tr('Buluttan da sil'), cancel: tr('Yalnızca bu bilgisayardan'), danger: true }) };
  return { cloud: false };
}

export default { googleBlock, googleLogin, resumeGoogleRedirect, loginScreen, accountLine, statusPill, saveBadge, saveBadgeTitle, confirmDeleteSave, confirmDeleteSaves, avatarEl, avatarPicker, tpText, rankBadge };
