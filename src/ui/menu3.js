// Ötüken - Main Menu v3 draft (?menu3), after the owner's mockup : a top bar (logo left, a few tabs in a
// framed group, round icon buttons right), a left column (player card on a red banner, Duyurular, the big gold
// "Yeni Oyun", the play list as framed cards), the live village in the middle ringed by a dark forest vignette, the
// Genel Sohbet on the right and a slim tip bar at the bottom. Off without ?menu3; reuses newsBox / gchatPanel.
import { levelOf } from '../rank.js';
import { avatarEl, tpText, loginScreen, googleBlock, rankBadge, placementBadge, langSwitch } from './cloud-ui.js';
import { colorOf } from './banner.js';
import { interruptedEntry } from './notice-ui.js';
import { lastSaveText } from './mp-resume.js';
import { ico, demir } from '../icons.js';
import { tr } from '../i18n.js';
import {
  MENU3, safe, h, htmlEl, ensureCss, clickOf, frameDemoCamera, confirmLogout, canSignOut, buildMenuChat, warmMenuModules, SVG_TROPHY,
  SVG_GEAR, SVG_LOGOUT, SVG_BULB, SVG_MAIL, SVG_SEND,
} from './menu-shared.js';
import { withBusy } from './busy.js';
import { privacyLink } from './privacy-ui.js';
import { songStrip } from './muzik-ui.js';

// (owner) the donation page
import { assetUrls, cdnFailed } from '../cdn.js';
import { GAME_NAME } from './theme3.js';
export { MENU3 };

// the signs of the menu's buttons: the game's own forged icons (src/icons.js)
const SIGN = { play: 'swords', multi: 'users', sandbox: 'home', cont: 'play', saves: 'save', friends: 'ally', howto: 'book' };
const menuPic = (key) => demir(SIGN[key], 'm3-pic');

const CSS_ID = 'otuken-menu3-css';
const FONT_ID = 'otuken-menu3-font';

let mailDotNow = null, mailListening = false;   // the envelope's unread dot of the menu on screen (menu3Main)
let rankAskAt = 0;   // the last time the player card asked the server for the rank
let bannerDrawNow = null, bannerListening = false;   // the same for the player card's banner (one listener per session)

export function menu3Main(ui, note) {
  if (!ui._signedIn()) { loginScreen(ui); if (note) ui._menuNote(note); return; }
  ensureCss(FONT_ID, 'https://fonts.googleapis.com/css2?family=Grenze:wght@500;600;700;800&family=Sofia+Sans+Semi+Condensed:wght@500;600;700;800&display=swap');
  ensureCss(CSS_ID, new URL('./menu3.css', import.meta.url).href);
  ensureCss('brand-css', new URL('./brand.css', import.meta.url).href);   // (the game's own look, src/ui/brand.css; index.html links it already)
  frameDemoCamera(ui, { dist: 46, pitch: 1.0 });

  ui.menuEl.innerHTML = '';
  ui.menuEl.classList.remove('with-hud', 'm-left', 'm3-sub', 'sefer-ac');

  const cloud = ui.app.cloud;
  const prof = safe(() => ui.app.getProfile(), null);
  const root = h('div', 'm3-root m3-otk m3-otk-lay');
  root.addEventListener('error', (ev) => {
    const t = ev.target;
    if (!t || t.tagName !== 'IMG' || !t.dataset || !t.dataset.host) return;
    const host = t.dataset.host; delete t.dataset.host; cdnFailed(); t.src = host;
  }, true);
  const click = (fn) => clickOf(ui, fn);

  // the forest-dark ring around the village (under the panels, over the scene)
  root.append(h('div', 'm3-vignette'));   // (owner: no drawn trees, castle or flowers behind the menu)

  // ==================== TOP BAR ====================
  const topbar = h('header', 'm3-topbar');

  const brand = h('div', 'm3-brand');
  // the logo: ram horn, the wolf emblem, the name (theme3.js GAME_NAME) over its Old Turkic letters, ram horn (brand.css)
  brand.innerHTML = '<span class="brand-emblem" aria-hidden="true"></span><span class="m3-brand-txt"><span class="m3-logo brand-img" role="img"></span><span class="m3-tagline"></span></span>';
  brand.querySelector('.m3-logo').setAttribute('aria-label', GAME_NAME);
  brand.querySelector('.m3-tagline').textContent = tr('Obanı kur · Titanları uyandır');

  // (owner: "ortada logo olacak, üst ortadaki menüleri oradan alalım, kutucuklara koyalım") Arkadaşlar /
  // Güncellemeler / Nasıl Oynanır are a row of tiles under the play list now; the top bar keeps profile, logo and actions
  const tabs = h('nav', 'm3-tiles');
  tabs.setAttribute('aria-label', tr('Ana Menü'));
  const addTab = (iconHtml, label, fn, opts = {}) => {
    const b = h('button', 'm3-tile');
    b.type = 'button';
    b.innerHTML = `<span class="m3-tile-ico">${iconHtml}</span><span class="m3-tile-lbl"></span>`;
    b.querySelector('.m3-tile-lbl').textContent = label;
    if (opts.dot) b.append(h('span', 'm3-dot'));
    b.onclick = click(fn);
    return b;
  };
  const tabFriends = addTab(menuPic('friends'), tr('Arkadaşlar'), () => import('./friends-ui.js').then((m) => m.menuFriends(ui)));
  // (owner 2026-12-14: the Güncellemeler tile with the old change history taken out)
  const tabHow = addTab(menuPic('howto'), tr('Nasıl Oynanır'), () => ui._menuHowto());
  tabs.append(tabFriends, tabHow);
  // (owner: "bana özel istatistikler butonu olmasın, panel yaptık zaten") no owner-only Statistics tile: /admin has them

  const topActs = h('div', 'm3-top-actions');
  const roundBtn = (iconHtml, title, fn) => {
    const b = h('button', 'm3-rbtn');
    b.type = 'button'; b.title = title; b.setAttribute('aria-label', title);
    b.innerHTML = iconHtml;
    b.onclick = click(fn);
    return b;
  };
  // private messages (owner: "sağ üstteki ikonlara mesaj ikonu ekleyelim, oradan görebilsin mesajlarını"):
  // the envelope opens the messages window (dm-ui.js); its gold dot follows the unread count (otuken:dm-unread)
  const mailDot = h('span', 'm3-dot m3-rbtn-dot hidden');
  const mailBtn = roundBtn(SVG_MAIL, tr('Mesajlar'), () => import('./dm-ui.js').then((d) => d.openMessages(ui)).catch((e) => console.warn('[dm]', e)));
  mailBtn.append(mailDot);
  if (typeof window !== 'undefined') {
    // one listener for the whole session that updates the dot of the menu on screen (a listener per menu build kept
    // every old menu alive: review)
    mailDotNow = mailDot;
    if (!mailListening) {
      mailListening = true;
      window.addEventListener('otuken:dm-unread', (e) => { if (mailDotNow && mailDotNow.isConnected) mailDotNow.classList.toggle('hidden', !((e && e.detail && e.detail.n) > 0)); });
    }
    if (cloud && cloud.loggedIn) import('./dm-ui.js').then((d) => { mailDot.classList.toggle('hidden', !(d.dmUnread() > 0)); d.refreshDmUnread(ui); }).catch(() => {});
  }
  // (owner 2026-12-14: "... duyurular kısmı benim için geçerli değil") no donation
  // link and no announcements bell in Ötüken's top bar
  const gearBtn = roundBtn(SVG_GEAR, tr('Ayarlar'), () => ui._menuSettings());
  topActs.append(mailBtn, gearBtn);   // (+ Profil before the gear and Çıkış after it, added with the player card below)

  // (the player card is built below and goes first: profile top-left, logo in the middle, actions top-right)

  // ==================== BODY ====================
  const body = h('div', 'm3-body');
  const leftCol = h('aside', 'm3-left-col');
  const leftInner = h('div', 'm3-left-inner');

  if (note) { const nEl = h('div', 'm3-note', String(note)); nEl.setAttribute('role', 'status'); leftInner.append(nEl); }
  if (cloud && cloud.loggedIn && cloud.status === 'expired') {
    const exp = h('div', 'm3-frame m3-expired');
    exp.append(h('div', 'mperr', tr('Oturumun sona erdi: aynı Google hesabıyla tekrar giriş yap.')), googleBlock(ui, { small: true }));
    leftInner.append(exp);
  }

  // 1) who is playing (owner 2026-12-22: "profil bilgilerimizi yazan ekran da geliştirilip farklı bir tasarıma geçsin"): the
  //    portrait in a ring of the player's own colour with the level on it, the name, the rank and the way to the next level.
  //    The whole card opens the profile. src/ui/karsilama.css .kim
  const openProfile = click(() => import('./profile-ui.js').then((m) => m.openProfile(ui)));
  const pCard = h('div', 'kim');
  const face = h('span', 'kim-yuz'), lvEl = h('span', 'kim-sv');
  const pBody = h('div', 'kim-govde');
  const pTop = h('div', 'kim-ad'), pName = h('b', '', (prof && prof.name) || tr('Oyuncu'));
  pTop.append(pName);
  const pSub = h('div', 'kim-alt'), pRank = h('span'), tpNums = h('span', 'kim-tp');
  pSub.append(pRank, tpNums);
  const tpBar = h('div', 'kim-cubuk'), tpFill = document.createElement('i'); tpBar.append(tpFill);
  pBody.append(pTop, pSub, tpBar);
  pCard.append(face, lvEl, pBody);
  const drawBanner = () => {
    const cur = safe(() => ui.app.getProfile(), prof) || prof;
    pCard.style.setProperty('--renk', 'rgb(' + colorOf(cur && cur.uid).rgb + ')');
    face.textContent = '';
    face.append(avatarEl(cur ? cur.avatar : null, cur ? cur.uid : ''));
  };
  const outBtn = roundBtn(SVG_LOGOUT, tr('Çıkış'), () => confirmLogout(ui));
  if (canSignOut(ui)) topActs.append(outBtn);
  drawBanner();
  bannerDrawNow = () => { if (pCard.isConnected) drawBanner(); };
  if (!bannerListening) { bannerListening = true; addEventListener('otuken-banner', () => { if (bannerDrawNow) bannerDrawNow(); }); }
  pCard.title = tr('Profilini aç'); pCard.setAttribute('role', 'button'); pCard.tabIndex = 0; pCard.onclick = openProfile;
  pCard.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openProfile(); } };
  const drawPlayer = () => {
    const cur = safe(() => ui.app.getProfile(), prof);
    if (cur && cur.name) { pName.textContent = cur.name; pName.title = cur.name; }
    const L = levelOf(cloud && cloud.loggedIn && cloud.tp ? cloud.tp.tp : 0);
    pRank.textContent = L.rank;
    lvEl.textContent = String(L.level); lvEl.title = tr('Seviye {0}', L.level);
    for (const o of pTop.querySelectorAll('.kim-kademe')) o.remove();
    const rk = cloud && cloud.loggedIn ? cloud.rank : null;
    if (rk && rk.placed) { const tb = rankBadge(rk.tier, 'kim-kademe'); if (tb) pTop.append(tb); }
    // (owner: "buradaki rank yazısı nerede") the rank only rides on a fresh ticket; a game opened again reuses the
    // stored ticket, so ask the server once (at most every 60 s after a failure). myRank() emits, which redraws this card.
    else if (!rk && cloud && cloud.loggedIn && typeof cloud.myRank === 'function' && Date.now() - rankAskAt > 60000) {
      rankAskAt = Date.now();
      safe(() => cloud.myRank().catch((e) => console.warn('[rank]', e && e.message)));
    }
    tpFill.style.width = Math.round(L.frac * 100) + '%';
    tpNums.textContent = (L.tp | 0).toLocaleString(document.documentElement.lang || undefined) + ' / ' + tpText(L.next);
    tpNums.title = tr('Seviye {0} için {1} TP kaldı', L.level + 1, Math.max(0, L.next - L.tp));
  };
  drawPlayer();
  if (cloud && typeof cloud.onChange === 'function') {
    const off = cloud.onChange(() => { if (!topbar.isConnected) { off(); return; } drawPlayer(); });   // (the bar also rides on the other menu screens)
  }
  topbar.append(pCard, brand, topActs);

  // (2) the Duyurular box was taken out, owner 2026-12-14)

  // 3) the play list, "Yeni Oyun" first (owner: "diğerleriyle aynı olsun, ikon da onlarla aynı boyutta" - no big gold
  //    button any more, the same row as the others)
  const listEl = h('div', 'm3-list');
  const addItem = (iconHtml, title, sub, fn, cls = '', art = '') => {
    const b = h('button', 'm3-item' + (cls ? ' ' + cls : '') + (art ? ' m3-it-' + art : ''));
    b.type = 'button';
    b.innerHTML = `<span class="m3-item-ico">${iconHtml}</span><span class="m3-item-txt"><b class="m3-item-title"></b><small class="m3-item-sub"></small></span>`;
    b.querySelector('.m3-item-title').textContent = title;
    b.querySelector('.m3-item-sub').textContent = sub || '';
    b.onclick = click(fn);
    listEl.append(b);
    return b;
  };
  addItem(menuPic('play'), tr('Yeni Oyun'), tr('Harita ve ayarlar'), () => ui._menuSetup(), 'm3-item-new');
  if (ui.game && !ui.game.over && !ui.app.demo && !ui.app.net) {
    addItem(ico('x-speed'), tr('Oyuna Dön'), tr('kaldığın yer'), () => { ui.showHUD(); ui.app.setPaused?.(false); }, 'm3-item-resume', 'resume');
  }
  const multiCard = addItem(menuPic('multi'), tr('Çok Oyunculu'), tr('Davet et, birlikte oyna'), () => ui._menuMulti(), '', 'multi');
  safe(() => interruptedEntry(ui, listEl, multiCard));
  addItem(menuPic('sandbox'), tr('Serbest Oyun'), tr('Serbest kur'), () => ui._menuSetup(true), '', 'sandbox');
  // (opening the save freezes the page: the card shows its ring first, src/ui/busy.js)
  const contCard = addItem(menuPic('cont'), tr('Devam Et'), '…', () => withBusy(contCard, () => Promise.resolve(safe(() => ui.app.continueLast(), false)).then((ok) => {
    if (!ok && ui.app.lastLoadError && ui.mode === 'menu') ui._menuSaves(ui.app.lastLoadError);
  }).catch(() => {}), { paint: true }), '', 'cont');
  const savesCard = addItem(menuPic('saves'), tr('Kayıtlı Oyunlar'), '', () => ui._menuSaves(), '', 'saves');
  contCard.disabled = true;
  // (this PC's saves at once, the cloud's when they arrive: last = the list is complete. Until then no saves here
  //  is not yet "Kayıt yok": the sign stays "…")
  const fillSaves = (l, last) => {
    if (!listEl.isConnected) return;
    const n = (l && l.length) | 0;
    const ss = savesCard.querySelector('.m3-item-sub'); if (ss) ss.textContent = n ? n + tr(' kayıt') : last ? tr('Kayıt yok') : '';
  };
  // (the newest save of both kinds: a multiplayer match opens its room)
  if (ui.app.watchLast) safe(() => ui.app.watchLast((s, last) => {
    if (!listEl.isConnected) return;
    contCard.disabled = !s;
    const cs = contCard.querySelector('.m3-item-sub'); if (cs) cs.textContent = s ? lastSaveText(s) : last ? tr('Kayıt yok') : '…';
  }));
  if (ui.app.watchSaves) safe(() => ui.app.watchSaves(fillSaves));
  else Promise.resolve(safe(() => ui.app.listSaves(), [])).then((l) => fillSaves(l, true), () => fillSaves([], true));
  leftInner.append(listEl, tabs);
  leftCol.append(leftInner);
  // the bottom-left corner: the privacy link only (the old GitHub link taken out, owner 2026-12-14)
  const links = h('div', 'm3-flinks');
  links.append(privacyLink(ui, 'm3-flink m3-priv'));
  const foot = h('div', 'm3-foot');
  foot.append(links);
  leftCol.append(foot);

  // the middle: the live village and the tip bar at the bottom
  const stage = h('div', 'm3-stage');
  // the right: Genel Sohbet
  const chatCol = h('div', 'm3-chat-col');
  safe(() => {
    const gc = buildMenuChat(ui, { cls: 'm3-chat', titleWrapCls: 'm3-chat-titlewrap', icoCls: 'm3-card-ico', rulesIcoCls: 'm3-rules-ico', sendIcoCls: 'm3-send-ico', iconOnlySend: true });
    if (!gc) return;
    gc.classList.add('m3-frame');
    const plane = gc.querySelector('.m3-send-ico'); if (plane) plane.innerHTML = SVG_SEND;
    chatCol.append(gc);
    // (owner: "bitişik olmasın, biraz ayrı olsun") Haftanın Oyuncuları as its own card under the chat
    const ws = gc.querySelector('.gc-wsec');
    if (ws) {
      gc.classList.remove('gc-split');
      const wc = h('aside', 'gchat panel m3-chat m3-wcard m3-frame');
      const wt = ws.querySelector('.gc-wtitle');
      if (wt) wt.prepend(htmlEl('span', 'm3-card-ico', SVG_TROPHY));
      wc.append(ws);
      chatCol.append(wc);
    }
  });

  otkLayout({ ui, body, leftInner, listEl, tabs, stage, chatCol, foot });
  root.append(topbar, body);
  ui.menuEl.append(root);
  ui._m3Top = topbar;   // (owner: "üst bar kaybolmasın") UI._menuBox puts this same bar over every other menu screen
  ui._m3Redraw = () => { drawBanner(); drawPlayer(); };   // (UI._menuBox: the avatar / name may have changed meanwhile)
  warmMenuModules(ui);   // (once, in idle time: the modules behind the first clicks)
}

// (owner 2026-12-16: "genel yerleşimini de biraz değiştir eskisinden biraz uzaklaşalım") Ötüken's own arrangement of the
// same pieces: the name as a great crest over the field (like the loading screen), the play list as a row of cards
// along the bottom with Yeni Oyun in the middle, Arkadaşlar / Nasıl Oynanır under it, Genel Sohbet on the left,
// Haftanın Oyuncuları and the tip on the right. Every button and panel is the same element with the same click.
// The player card and the round buttons stay in the top bar (it rides on every other menu screen too).
function otkLayout({ ui, body, leftInner, listEl, tabs, stage, chatCol, foot }) {
  const crest = h('div', 'm3-crest');
  // the logo: the grey wolf over the name (owner 2026-12-22: "logomuz bozkurt üzerine olsun")
  crest.innerHTML = '<span class="oy-logo"><img alt="" draggable="false"></span><span class="m3-crest-tag"></span>';
  const logo = crest.querySelector('img'); logo.alt = GAME_NAME; logo.width = 1000; logo.height = 767; logo.decoding = 'sync'; logo.src = assetUrls('ui/logo.webp')[0];
  crest.querySelector('.m3-crest-tag').textContent = tr('Obanı kur · Titanları uyandır');
  const notes = [...leftInner.children].filter((el) => el !== listEl && el !== tabs);   // (the session note / expired sign-in)
  const play = h('div', 'm3-playrow');
  play.append(...notes, listEl, tabs);
  play.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const btns = [...play.querySelectorAll('button:not(:disabled)')];
    const idx = btns.indexOf(document.activeElement);
    if (idx < 0 || !btns.length) return;
    e.preventDefault();
    btns[(idx + (e.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length].focus();
  });
  stage.textContent = '';
  stage.append(crest, play);

  // the right side (owner 2026-12-22: "sağ kısımda canlı sohbet online sayısı bilgisi vs yazsın"): always in sight, two
  // pages behind plain words: the live chat and the players of the week / the ranking; how many are online beside them
  const side = h('aside', 'yan');
  const head = h('div', 'yan-bas'), chat = chatCol.querySelector('.m3-chat:not(.m3-wcard)'), week = chatCol.querySelector('.m3-wcard');
  const online = chat && chat.querySelector('.gc-online');
  const pages = [];
  const page = (label, el) => {
    if (!el) return;
    const b = h('button', 'yan-sekme', label); b.type = 'button';
    const show = () => { for (const [x, y] of pages) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); y.classList.toggle('hidden', y !== el); } };
    b.onclick = () => { safe(() => ui._click()); show(); };
    pages.push([b, el]); head.append(b); side.append(el); if (pages.length === 1) show(); else el.classList.add('hidden');
  };
  side.append(head);
  page(tr('Canlı Sohbet'), chat);
  page(tr('Sıralama'), week);
  if (online) head.append(online);
  chatCol.remove();
  body.append(stage, side);

  // the bottom right: a word to the makers, the privacy page
  const row = h('div', 'altlik'), song = songStrip(ui);
  const say = h('button', 'altlik-b', tr('Öneri yaz')); say.type = 'button'; say.onclick = () => { safe(() => ui._click()); ui._fbBox(); };
  row.append(langSwitch(ui), foot, say); body.append(row, song);
}

export default { MENU3, menu3Main };
