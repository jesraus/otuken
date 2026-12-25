// Ötüken - theme 3 (the look of main menu v3 on every screen), behind ?menu3.
// This module is imported only when a menu draft flag is in the URL (ui.js: menuDraftReady), never on a normal start.
// index.html's first inline script does the early part: it sets window.OTUKEN_MENU, adds class "theme3" to <html> and
// writes the <link> tags below with the parser, so the first paint is already themed. ensureTheme() repeats that for
// a page that did not (an older cached index.html), and loadMenuDraft() fetches the menu draft's own module.
//
// The look is one stylesheet, src/ui/theme3.css (every rule scoped under ".theme3"): tokens and shared pieces first,
// then a section per area (menus, social, hud top, hud bottom, overlays). menu3.css holds only the main menu itself.

export const THEME3 = typeof document !== 'undefined' && document.documentElement.classList.contains('theme3');

// ---- THE GAME'S NAME: change it here (the main menus read it from these constants). ----
// Static copies that cannot import this and must be changed by hand with it: index.html (<title> and the loading
// screen's <b class="brand-name"> and its .bs-runes letters as &#x10C..; entities), manifest.webmanifest ("name", "short_name") and README.md (the title line).
// GAME_RUNES (owner 2026-12-22: "göktürkçe yazılarda türk yazsın"): "Türük" as the Orkhon inscriptions spell it, right to left: T-Ü-R-ÜK.
export const GAME_NAME = 'ÖTÜKEN';
export const GAME_RUNES = '\u{10C45}\u{10C07}\u{10C3C}\u{10C1C}';

const FONTS = 'https://fonts.googleapis.com/css2?family=Grenze:wght@500;600;700;800&family=Sofia+Sans+Semi+Condensed:wght@500;600;700;800&display=swap';

function link(id, href) {
  if (document.getElementById(id)) return;
  const l = document.createElement('link');
  l.id = id; l.rel = 'stylesheet'; l.href = href;
  document.head.appendChild(l);
}

export function ensureTheme() {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.add('theme3');
  link('otuken-menu3-font', FONTS);
  link('otuken-t3', new URL('./theme3.css', import.meta.url).href);
  link('otuken-menu3-css', new URL('./menu3.css', import.meta.url).href);
  link('brand-css', new URL('./brand.css', import.meta.url).href); link('oyma-css', new URL('./oyma.css', import.meta.url).href); link('altbar-css', new URL('./altbar.css', import.meta.url).href); link('cerceve-css', new URL('./cerceve.css', import.meta.url).href); link('istatistik-css', new URL('./istatistik.css', import.meta.url).href); link('profil-css', new URL('./profil.css', import.meta.url).href);   // (the Ötüken look; last, so it wins)
}

// the main menu draft's entry: (ui, note) => void
export function loadMenuDraft(kind) {
  if (kind === 'menu3') { ensureTheme(); return import('./menu3.js').then((m) => m.menu3Main); }
  return import('./menu2.js').then((m) => m.menu2Main);
}

export default { THEME3, GAME_NAME, GAME_RUNES, ensureTheme, loadMenuDraft };
