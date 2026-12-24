// Ötüken - Shared helpers for main menu v2 (?menu2) and v3 (?menu3) drafts.
// Neither flag is active on the live menu; without them the existing menu runs unchanged.
import { gchatPanel } from './gchat-ui.js';
import { demir } from '../icons.js';
import { ask } from './ask.js';
import { busyOn } from './busy.js';
import { tr } from '../i18n.js';
import { LOCAL_PROFILE } from '../testmode.js';
import { keepLastGuest } from '../profile.js';

function hasFlag(name) {
  try {
    const p = new URLSearchParams(location.search);
    return p.has(name) && p.get(name) !== '0';
  } catch { return false; }
}

const KIND = (typeof window !== 'undefined' && window.OTUKEN_MENU) || '';   // (index.html decides; menu3 by default since 2026-11-27)
export const MENU2 = KIND === 'menu2' || hasFlag('menu2');
export const MENU3 = KIND === 'menu3';
export const MENU_DRAFT = MENU2 || MENU3;

export const safe = (fn, fb) => { try { return fn(); } catch (e) { console.warn(e); return fb; } };
export const h = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = String(text);
  return e;
};
export const htmlEl = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};

export function ensureCss(id, href) {
  if (typeof document === 'undefined' || document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
}

// (a promise from fn puts the clicked button in the working state: src/ui/busy.js)
export function clickOf(ui, fn) {
  return function (ev) {
    safe(() => ui._click());
    safe(() => ui.app.audio?.resume());
    busyOn((ev && ev.currentTarget) || this, fn());
  };
}

// (owner 2026-12-01: the first click on Arkadaşlar / Profil / Kayıtlı Maça Devam Et waited for its module with nothing
// on screen) a few seconds after the main menu is shown, when the browser is idle, the small screen modules behind
// those clicks are fetched, so the first click opens at once. Only light UI modules: no renderer, no models.
let warmed = false;
export function warmMenuModules(ui) {
  if (warmed || typeof window === 'undefined') return;
  warmed = true;
  const idle = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 0));
  const get = (p) => p.catch(() => {});   // (a failed fetch: the click imports it again and reports as before)
  setTimeout(() => idle(() => {
    get(import('./friends-ui.js'));
    get(import('./profile-ui.js'));
    get(import('./online-ui.js'));
    get(import('./mp-resume.js'));
    // İstatistikler is the owner's tab only
    Promise.resolve(safe(() => ui.app.cloud && ui.app.cloud.isOwner(), false)).then((own) => { if (own) get(import('./stats-ui.js')); }).catch(() => {});
  }), 2500);
}

// Frame the live demo camera on player 0's Town Center (closer, higher pitch, 3/4 angle, slow yaw kept).
export function frameDemoCamera(ui, opts) {
  if (!ui.app.demo || !ui.app.renderer || !ui.app.renderer.cam) return;
  const g = ui.app.game;
  const tc = safe(() => g && g.buildingsOf && g.buildingsOf(0).find((b) => b.type === 'towncenter'), null);
  const p0 = g && g.players && g.players[0];
  const cam = ui.app.renderer.cam;
  // (2026-12-14) the titan battle the menu stages between the camps (main.js startDemoBattle) is framed first
  const bt = g && g.demoBattle;
  const tx = bt ? bt.x : tc ? tc.x : (p0 && p0.startX != null ? p0.startX : cam.tx);
  const tz = bt ? bt.z : tc ? tc.z : (p0 && p0.startZ != null ? p0.startZ : cam.tz);
  cam.tx = tx;
  cam.tz = tz;
  cam.dist = bt ? 19 : (opts && opts.dist) || 31;   // (close in on the titans)
  cam.pitch = bt ? 0.82 : (opts && opts.pitch) || 0.96;
  if (ui._menuDraftFramedGame !== g) {
    cam.yaw = (opts && opts.yaw != null) ? opts.yaw : 0.55;
    ui._menuDraftFramedGame = g;
  }
  if (ui.app.renderer._c) {
    ui.app.renderer._c.tx = cam.tx;
    ui.app.renderer._c.tz = cam.tz;
    ui.app.renderer._c.dist = cam.dist;
    ui.app.renderer._c.pitch = cam.pitch;
    ui.app.renderer._c.yaw = cam.yaw;
  }
}

// guests have no account: signing out puts their name away in this browser (profile.js), the first screen offers it again
export const canSignOut = (ui) => !!(LOCAL_PROFILE ? safe(() => ui.app.getProfile(), null) : ui.app.cloud && ui.app.cloud.loggedIn);
export async function confirmLogout(ui) {
  const cloud = ui.app.cloud;
  if (!canSignOut(ui)) return;
  if (LOCAL_PROFILE) {
    const p = ui.app.getProfile();
    if (!(await ask({
      title: tr('Hesaptan çık'),
      text: tr('{0} adından çıkılsın mı?\nAdın ve kayıtların bu tarayıcıda durur. Giriş ekranında aynı adla devam edebilir ya da yeni bir ad seçebilirsin.', p.name),
      ok: tr('Çıkış Yap'),
    }))) return;
    if (ui.app.game && !ui.app.demo) safe(() => ui.app.toMenu());
    safe(() => keepLastGuest(localStorage, p));
    ui.app.clearProfile(); ui._menuMain();
    return;
  }
  if (!(await ask({
    title: tr('Çıkış'),
    text: tr('Çıkış yapılsın mı?\nProfilin, maç geçmişin ve kayıtların hesabında kalır.'),
    ok: tr('Çıkış Yap'),
  }))) return;
  if (ui.app.game && !ui.app.demo) safe(() => ui.app.toMenu());
  cloud.logout();
  ui._menuMain(tr('Çıkış yapıldı.'));
}

// Shared inline SVG glyphs (matte, cozy, no external fonts or dependencies)
export const SVG_CREST = `<svg class="md-crest-svg" viewBox="0 0 44 26" aria-hidden="true">
  <path d="M22 2l2.2 6.5L22 24l-2.2-15.5z" fill="#e0be70"/>
  <path d="M18 10h8v2h-8z" fill="#b89448"/>
  <path d="M18 11C12 8 6 7 2 5c3 4 5 7 9 9-3 1-5 1-7 1 4 3 9 3 14 1z" fill="#cfa654"/>
  <path d="M26 11c6-3 12-4 16-6-3 4-5 7-9 9 3 1 5 1 7 1-4 3-9 3-14 1z" fill="#b89246"/>
</svg>`;

export const SVG_HOME = demir('home', 'md-ico');
export const SVG_PLUS = demir('plus', 'md-ico');
export const SVG_PLAY = demir('play', 'md-ico');
export const SVG_USER = demir('user', 'md-ico');
export const SVG_USERS = demir('users', 'md-ico');
export const SVG_STATS = demir('stats', 'md-ico');
export const SVG_GEAR = demir('gear', 'md-ico');
export const SVG_LOGOUT = demir('exit', 'md-ico');
export const SVG_NEWS = demir('horn', 'md-ico');
export const SVG_GIFT = demir('gift', 'md-ico');
export const SVG_CHAT = demir('chat', 'md-ico');
export const SVG_BOOK = demir('book', 'md-ico');
export const SVG_SEND = demir('send', 'md-ico');
export const SVG_BULB = demir('lamp', 'md-ico');
export const SVG_CAL = demir('cal', 'md-ico');
// an envelope (the private messages button in the top bar)
export const SVG_MAIL = demir('mail', 'md-ico');
export const SVG_BELL = demir('bell', 'md-ico');
export const SVG_HELP = demir('help', 'md-ico');
export const SVG_SWORDS = demir('swords', 'md-ico');
export const SVG_SCROLL = demir('scroll', 'md-ico');
export const SVG_GITHUB = `<svg class="md-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.56 9.56 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.69-4.57 4.94.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2z"/></svg>`;
export const SVG_TROPHY = demir('trophy', 'md-ico');

// Build & decorate the shared Genel Sohbet panel for menu2 / menu3.
// opts: { cls, titleWrapCls, icoCls, rulesIcoCls, sendIcoCls, iconOnlySend }
export function buildMenuChat(ui, opts = {}) {
  const gc = gchatPanel(ui, { colorNames: true, weekly: true });
  if (!gc) return null;
  if (opts.cls) gc.classList.add(opts.cls);
  const head = gc.querySelector('.gc-head');
  if (head) {
    const ttl = head.querySelector('.gc-title');
    if (ttl) {
      const wrap = h('span', opts.titleWrapCls || '');
      const on = head.querySelector('.gc-online');
      wrap.append(htmlEl('span', opts.icoCls || '', SVG_CHAT), ttl);
      if (on) wrap.append(on);
      head.prepend(wrap);
    }
    const wb = head.querySelector('.gc-wbtn');
    if (wb) wb.prepend(htmlEl('span', opts.rulesIcoCls || '', SVG_TROPHY));
    const rb = head.querySelector('.gc-rbtn');
    if (rb) rb.prepend(htmlEl('span', opts.rulesIcoCls || '', SVG_BOOK));
  }
  const go = gc.querySelector('.gc-go');
  if (go) {
    if (opts.iconOnlySend) {
      go.setAttribute('aria-label', tr('Gönder'));
      go.title = tr('Gönder');
      go.innerHTML = `<span class="${opts.sendIcoCls || ''}">${SVG_SEND}</span>`;
    } else {
      go.prepend(htmlEl('span', opts.sendIcoCls || '', SVG_SEND));
    }
  }
  return gc;
}
