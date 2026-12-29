// Ötüken - the "working" state of a menu button (owner: "butona basınca bekliyorsun, basıldı mı
// anlaşılmıyor"). withBusy(btn, fn) marks the button on the click itself (class is-busy + a small CSS ring in the
// button's own text colour: style.css .btn-spin), ignores further clicks and clears it all when fn settles. The
// button keeps its size and its look; nothing else changes.
import { assetUrls } from '../cdn.js';
import { mapThumb } from './harita-secimi.js';

const busy = new WeakSet();
const quiet = (fn) => { try { return fn(); } catch (e) { return undefined; } };

export const isBusy = (btn) => !!btn && busy.has(btn);

// only the mark (for a button that is rebuilt while its work is still running: the new one gets the mark again)
export function showBusy(btn) {
  if (!btn || busy.has(btn)) return;
  busy.add(btn);
  quiet(() => {
    btn.classList.add('is-busy');
    btn.setAttribute('aria-busy', 'true');
    const sp = document.createElement('i');
    sp.className = 'btn-spin';
    btn.append(sp);
    btn._busySpin = sp;
  });
}
export function hideBusy(btn) {
  if (!btn || !busy.has(btn)) return;
  busy.delete(btn);
  quiet(() => {
    btn.classList.remove('is-busy');
    btn.removeAttribute('aria-busy');
    if (btn._busySpin) btn._busySpin.remove();
    btn._busySpin = null;
  });
}

// resolves once the browser has painted (two frames): work that freezes the page (building a match, opening a save)
// starts after the pressed button and its ring are on screen. A hidden tab has no frames: the timer covers it.
export function afterPaint() {
  return new Promise((res) => {
    let done = false;
    const go = () => { if (!done) { done = true; res(); } };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(go));
    setTimeout(go, typeof requestAnimationFrame === 'function' ? 250 : 0);
  });
}

// opts.paint: fn freezes the page, so wait for a paint first (and skip fn if the button left the screen meanwhile);
// opts.also: other buttons that are disabled while this one works.
// -> fn's result (undefined for a click on a button that is already working)
export async function withBusy(btn, fn, opts) {
  if (!btn) return fn();
  if (busy.has(btn)) return undefined;
  const also = ((opts && opts.also) || []).filter((x) => x && x !== btn && !x.disabled);
  showBusy(btn);
  for (const x of also) x.disabled = true;
  try {
    if (opts && opts.loading) { showLoading(opts.loading, opts.card && opts.card()); await new Promise((r) => setTimeout(r, 620)); }   // (the veil fades in first)
    if (opts && opts.paint) {
      await afterPaint();
      if (btn.isConnected === false) { if (opts.loading) hideLoading(); return undefined; }
    }
    return await fn();
  } finally {
    if (opts && opts.loading) hideLoading(opts.ready);
    hideBusy(btn);
    for (const x of also) x.disabled = false;
  }
}

// for a button factory: the handler's promise (if it returns one) puts the button in the working state
export function busyOn(btn, r) {
  if (r && typeof r.then === 'function') withBusy(btn, () => r).catch(() => {});
  return r;
}

export default { withBusy, afterPaint, showBusy, hideBusy, isBusy, busyOn };

// Match loading (owner 2026-12-24: "o ekran açılarak yüklensin"): the picked place itself fills the window - the same picture, name and
// small map as on the "Yeni Oyun" screen - with the players under it and a thin line that fills while the world is built behind it.
// Only transform/opacity animate (off the main thread), so it keeps moving while the match is made. Look: src/ui/karsilama.css .yk.
// card: { type, name, desc, facts: 'a: b · c', src: canvas of the small map, who: [{ flag, face, name }] }
let veil = null;
const mk = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
export function showLoading(text, card) {
  if (typeof document === 'undefined') return;
  card = card || {}; if (veil) veil.remove();
  veil = mk('div', 'yk'); veil.setAttribute('role', 'status');
  const type = card.type || 'random', pic = mk('div', 'yk-resim'), low = mk('i', 'az'), full = mk('i'), at = mapThumb(type).style.backgroundPosition;
  low.style.backgroundImage = `url(${assetUrls('ui/haritalar/seri.webp')[0]})`; low.style.backgroundPosition = at;
  const im = new Image(); im.onload = () => { full.style.backgroundImage = `url(${im.src})`; full.classList.add('gel'); }; im.src = assetUrls('ui/haritalar/' + type + '.webp')[0];
  pic.append(low, full);
  const box = mk('div', 'yk-yer'); if (card.name) box.append(mk('h1', '', card.name)); if (card.desc) box.append(mk('p', '', card.desc));
  if (card.who && card.who.length) { const w = mk('ul', 'yk-kim'); for (const p of card.who) { const li = mk('li'); li.innerHTML = (p.face || '') + (p.flag || ''); li.append(mk('b', '', p.name)); w.append(li); } box.append(w); }
  const line = mk('div', 'yk-cizgi'); line.append(mk('span', '', text || ''), mk('i')); box.append(line);
  veil.append(pic, box);
  if (card.src && card.src.width) { const t = mk('div', 'yk-harita'), k = mk('canvas'); k.width = k.height = 480; const x = k.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(card.src, 0, 0, 480, 480); t.append(k); veil.append(t); }
  document.body.classList.remove('otk-hudin'); document.body.classList.add('otk-intro'); document.body.appendChild(veil);
  veil._at = performance.now();
  void veil.offsetWidth; veil.classList.add('on');
}
// ready(): the match behind it has its models; the screen stays up until then (never longer than `most` ms, and at least 750 ms so it never flashes half-shown)
export function hideLoading(ready, most = 15000) {
  if (!veil || !veil.isConnected) return;
  const v = veil, t0 = performance.now(), shownAt = v._at || t0;
  const go = () => {
    const elapsed = performance.now() - t0;
    if (performance.now() - shownAt < 750 || (ready && elapsed < most && !quiet(ready))) { setTimeout(go, 80); return; }
    requestAnimationFrame(() => requestAnimationFrame(() => { v.classList.add('done');
      setTimeout(() => { const b = document.body; b.classList.add('otk-hudin'); b.classList.remove('otk-intro'); }, 350);   // (the game's bars fade in after the world)
      setTimeout(() => { v.remove(); document.body.classList.remove('otk-hudin'); }, 1300); }));
  };
  go();
}
