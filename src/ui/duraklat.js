// Ötüken - the game's own menu, on Esc or the pause button (owner 2026-12-25: "duraklatıldı menüsü bazen hata veriyor, tasarımını
// komple değiştir"). Left what one can do, right the settings in three leaves, so nothing has to be scrolled for. It is put together
// aside and shown only when it is whole; a part that fails is left out and never leaves an empty dark screen behind.
import { tr } from '../i18n.js';
import { ico, demir } from '../icons.js';
import { ask } from './ask.js';

const el = (tag, cls = '', html = '') => { const n = document.createElement(tag); if (cls) n.className = cls; if (html) n.innerHTML = html; return n; };
const part = (name, fn) => { try { fn(); } catch (err) { console.warn('[duraklat] ' + name, err); } };
const LEAVES = [['ses', 'Ses'], ['goruntu', 'Görüntü'], ['oynanis', 'Oynanış']];
let leaf = 'ses';   // (the leaf that was open last)

export function buildPause(ui) {
  const app = ui.app, net = app.net, held = !!(net && net.paused), g = ui.game, over = !!(g && g.over), spec = !!g?.players?.[ui._me()]?.spectator;
  const box = el('div', 'modal panel t3-pause dr'); box.setAttribute('role', 'dialog');
  box.append(el('h2', 'dr-ad', `<span>${over ? tr('Maç Bitti') : !net ? tr('Duraklatıldı') : held ? tr('Oyun Duraklatıldı') : tr('Menü')}</span>`));
  const acts = el('div', 'dr-sol'), set = el('div', 'dr-sag');
  const btn = (icon, label, fn, cls = '') => {
    const b = el('button', 'mbtn ' + cls, `<i>${icon}</i><span>${label}</span>`); b.type = 'button';
    b.onclick = () => { b.blur(); ui._click(); part(label, fn); }; acts.append(b);
  };
  const back = () => { if (net) ui.toggleGameMenu(false); else app.setPaused(false); };
  part('note', () => {
    const t = over ? tr('Maç sona erdi.') : !net ? '' : held ? (net.pausedBy || tr('Bir oyuncu')) + tr(' oyunu herkes için duraklattı.') : spec ? tr('İzleme modu: maç sürüyor.') : tr('Çok oyunculu maç sürüyor; duraklatırsan herkes için durur.');
    if (t) { const n = el('p', 'dr-not'); n.textContent = t; acts.append(n); }
  });
  part('actions', () => {
    if (over) {
      btn(ico('x-speed'), tr('Oyuna Dön'), back, 'primary');
      btn(ico('x-stats'), tr('Sonuç Ekranı'), () => { ui.menuOpen = false; ui.pauseEl.classList.add('hidden'); ui.gameOverShown = false; ui.showGameOver(!!g.over.won); });
    } else if (!net) btn(ico('x-speed'), tr('Devam Et'), back, 'primary');
    else if (held && !spec) btn(ico('x-speed'), tr('Oyunu Devam Ettir (herkes için)'), () => net.requestPause(false), 'primary');
    else {
      btn(ico('x-speed'), tr('Oyuna Dön'), back, 'primary');
      if (!spec && !held) btn(ico('x-pause'), tr('Oyunu Duraklat (herkes için)'), () => net.requestPause(true));
    }
    if (!spec && !over) btn(ico('x-save'), tr('Kaydet'), () => ui._save());
    btn(ico('x-stats'), tr('İstatistik'), () => ui.showStats());
    btn(demir('scroll'), tr('Kontroller'), () => ui.showHowto());
    acts.append(el('div', 'dr-ara'));
    if (ui._canSurrender()) btn(ico('x-flare'), tr('Teslim Ol'), () => ui._askSurrender(), 'sessiz');
    if (over) btn(ico('m-home'), tr('Ana Menü'), () => {
      ui.menuOpen = false;
      if (app.net) app.leaveMultiplayer?.(); else { app.toMenu?.(); ui.showMenu(); }
    }, 'sessiz');
    else if (net) btn(ico('m-home'), tr('Maçtan Ayrıl'), async () => {
      if (!(await ask({ title: tr('Maçtan Ayrıl'), text: tr('Maçtan ayrılmak istediğine emin misin?\nMaç diğerleri için sürer.'), ok: tr('Ayrıl'), danger: true })) || app.net !== net) return;
      ui.menuOpen = false; app.leaveMultiplayer?.();
    }, 'sessiz');
    // (toMenu does not save: only the periodic autosave and Kaydet do)
    else btn(ico('m-home'), tr('Ana Menü'), async () => {
      if (!(await ask({ title: tr('Ana Menü'), text: tr('Ana menüye dönmek istediğine emin misin?\nKaydetmediğin ilerleme kaybolur.'), ok: tr('Ana Menü'), danger: true })) || app.game !== g || app.net) return;
      app.toMenu?.(); ui.showMenu();
    }, 'sessiz');
  });
  part('settings', () => {
    const tabs = el('div', 'dr-dil'), page = el('div', 'dr-sayfa t3-set'), all = el('div');
    ui._settingsBody(all, { noLang: true });   // (another language loads the page anew: that would throw the match away)
    const rows = [...all.children]; page.append(...rows);
    const show = (k) => { leaf = k; for (const r of rows) r.hidden = (r.dataset.k || 'oynanis') !== k; for (const b of tabs.children) { b.classList.toggle('on', b.dataset.k === k); b.setAttribute('aria-pressed', String(b.dataset.k === k)); } };
    for (const [k, name] of LEAVES) { const b = el('button', '', tr(name)); b.type = 'button'; b.dataset.k = k; b.onclick = () => { b.blur(); ui._click(); show(k); }; tabs.append(b); }
    show(leaf); set.append(tabs, page);
  });
  const foot = el('div', 'dr-alt'); ui.pauseInfoEl = el('span'); foot.append(ui.pauseInfoEl, el('span', '', tr('{0} ile oyuna dön', '<kbd>Esc</kbd>')));
  box.append(acts, set, foot);
  ui.pauseEl.replaceChildren(box);
}
