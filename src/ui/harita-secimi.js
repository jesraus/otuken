// Ötüken - the "Yeni Oyun" screen (owner 2026-12-24: the old one still looked like the game it came from). The whole window is the
// picked place: its picture behind everything, its name and what it plays like on it, a strip of places below, the match on the right.
// src/ui/ui.js (_menuSetup) keeps the settings themselves and starts the match.
import { tr } from '../i18n.js';
import { assetUrls } from '../cdn.js';

const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
// the pictures: assets/ui/haritalar/<type>.webp, and all of them small in one file (4 x 3, in this order)
const ART = ['kraken', 'mountains', 'ergenekon', 'river', 'continent', 'highlands', 'plains', 'inlandsea', 'islands', 'nile', 'valley', 'random'];
const SES = { islands: 'deniz', inlandsea: 'deniz', continent: 'deniz' };   // (their sound in assets/sfx/menu; the others by their own name)
const at = (type) => { const i = Math.max(0, ART.indexOf(type)); return `${(i % 4) / 3 * 100}% ${((i / 4) | 0) / 2 * 100}%`; };
export function mapThumb(type) { const t = el('div', 'su-thumb sf-kucuk'); t.style.backgroundPosition = at(type); return t; }

// one setting: a name, the value, an arrow on each side
export function stepper(label, S, key, opts, click, after) {
  const r = el('div', 'sf-ayar'), g = el('div', 'sf-adim'), v = el('button', 'sf-deger'), txt = el('span'), dots = el('i', 'sf-nokta');
  const now = () => Math.max(0, opts.findIndex(([k]) => k === S[key]));
  const paint = () => { const i = now(); txt.textContent = opts[i][1]; [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i)); r.setAttribute('aria-valuetext', opts[i][1]); r.setAttribute('aria-valuenow', i); };
  const go = (d) => { click(); S[key] = opts[(now() + d + opts.length) % opts.length][0]; paint(); if (after) after(); };
  const arrow = (d, name) => { const b = el('button', 'sf-ok ' + (d < 0 ? 'geri' : 'ileri')); b.type = 'button'; b.tabIndex = -1; b.setAttribute('aria-label', label + ': ' + name); b.onclick = () => go(d); return b; };
  for (let i = 0; i < opts.length; i++) dots.append(el('b'));
  v.type = 'button'; v.tabIndex = -1; v.append(txt, dots); v.onclick = () => go(1);
  g.append(arrow(-1, tr('önceki')), v, arrow(1, tr('sonraki')));
  r.tabIndex = 0; r.setAttribute('role', 'spinbutton'); r.setAttribute('aria-label', label); r.setAttribute('aria-valuemin', 0); r.setAttribute('aria-valuemax', opts.length - 1);
  r.onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, ' ': 1, Enter: 1 }[e.key]; if (d) { e.preventDefault(); go(d); } };
  r.append(el('span', 'sf-ad', label), g); paint(); return r;
}

// the picture, the name and the strip. o: { S, types, names, desc, facts, click, voice(name): its sound, relief(type, holder): paints the small real map }
export function mapStage(box, o) {
  const back = el('div', 'sf-resim'), text = el('section', 'sf-yer'), name = el('h1'), desc = el('p', 'sf-soz'), facts = el('ul', 'sf-bilgi'), table = el('div', 'sf-masa'), relief = el('div', 'sf-harita');
  back.setAttribute('aria-hidden', 'true'); table.append(relief); text.append(name, desc, facts, table);
  const strip = el('div', 'sf-serit'); strip.setAttribute('role', 'radiogroup'); strip.setAttribute('aria-label', tr('Harita Türü'));
  let shown = '';
  const paint = () => {
    const t = o.S.mapType || 'random';
    if (t !== shown) {
      shown = t; const L = el('i'); L.style.backgroundImage = `url(${assetUrls('ui/haritalar/seri.webp')[0]})`; L.style.backgroundPosition = at(t); L.className = 'az'; back.append(L);
      const im = new Image(); im.onload = () => { if (!L.isConnected) return; const F = el('i'); F.style.backgroundImage = `url(${im.src})`; back.append(F); requestAnimationFrame(() => F.classList.add('gel')); setTimeout(() => { while (back.firstChild && back.firstChild !== F && back.contains(F)) back.firstChild.remove(); }, 900); };
      im.src = assetUrls('ui/haritalar/' + t + '.webp')[0]; requestAnimationFrame(() => L.classList.add('gel'));
      name.textContent = o.names[t] || t; desc.textContent = o.desc[t] || ''; facts.replaceChildren(...(o.facts[t] || '').split(' · ').filter(Boolean).map((s) => { const [k, v] = s.split(': '), li = el('li'); if (v) li.append(el('span', '', k), el('b', '', v)); else li.append(el('b', '', k)); return li; }));
      text.classList.remove('yeni'); void text.offsetWidth; text.classList.add('yeni');
      strip.querySelectorAll('.su-card').forEach((c) => { const on = c.dataset.t === t; c.classList.toggle('on', on); c.setAttribute('aria-checked', on); c.tabIndex = on ? 0 : -1; });
    }
    table.classList.toggle('bos', t === 'random'); if (t !== 'random') o.relief(t, relief);
    const c = strip.querySelector('.su-card.on .su-thumb'); if (c) c._src = relief._src || null;   // (for the loading card)
  };
  const pick = (t) => { o.click(); if (o.S.mapType !== t) o.voice(SES[t] || t); o.S.mapType = t; paint(); };
  for (const [t, nm] of o.types) { const b = el('button', 'su-card'); b.type = 'button'; b.dataset.t = t; b.title = o.desc[t] || ''; b.setAttribute('role', 'radio'); b.append(mapThumb(t), el('span', 'su-cname', nm)); b.onclick = () => pick(t); strip.append(b); }
  strip.onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (!d) return; e.preventDefault(); const L = [...strip.children], i = L.findIndex((b) => b.dataset.t === shown), b = L[(i + d + L.length) % L.length]; pick(b.dataset.t); b.focus(); };
  const own = el('div', 'sf-yerayar'); text.append(own);
  box.append(back, text, strip); return { paint, own };
}
