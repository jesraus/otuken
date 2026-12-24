// Ötüken - the loudspeaker with its small slider (owner 2026-12-25: "oyun açılışında çok fazla ses var onu anlık kısma kapama ekle"):
// one click turns all sound off or on again, the slider makes it quieter. It stands on the loading screen from the first note on, and in
// the song strip of the menus (muzik-ui.js). The level is the "Ana Ses" of the settings, kept for the next visit.
// (no imports: it comes with the first small files of the page, before the game itself)
const LS = 'otuken.settings', EN = () => !!window.OTUKEN_EN;
const NS = 'http://www.w3.org/2000/svg';
function icon() {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  for (const [cls, d] of [['govde', 'M3 9.2v5.6h3.7L12 19.4V4.6L6.7 9.2z'], ['az', 'M14.8 9a4.3 4.3 0 0 1 0 6'], ['cok', 'M17.3 6.4a8 8 0 0 1 0 11.2'], ['yok', 'M15 9.2l5.6 5.6M20.6 9.2L15 14.8']]) { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', cls); p.setAttribute('d', d); s.appendChild(p); }
  return s;
}
let last = .8;   // the level that comes back when the sound is turned on again
function keep(audio, v) {
  audio.setVolume('master', v);
  const ui = window.app && window.app.ui;
  if (ui && ui.settings && ui.settings.vol) { ui.settings.vol.master = v; ui._saveSettings(); return; }
  try { const o = JSON.parse(localStorage.getItem(LS) || 'null') || {}; o.vol = Object.assign({}, o.vol, { master: v }); localStorage.setItem(LS, JSON.stringify(o)); } catch (e) { /* private window: for this visit only */ }
}
export function soundKnob(audio) {
  const el = document.createElement('span'); el.className = 'ses';
  const b = document.createElement('button'); b.type = 'button'; b.appendChild(icon());
  const r = document.createElement('input'); r.type = 'range'; r.min = 0; r.max = 100; r.step = 5; r.setAttribute('aria-label', EN() ? 'Volume' : 'Ses seviyesi');
  const draw = () => {
    const v = audio.getVolume('master'); if (v > 0) last = v;
    r.value = Math.round(v * 100); r.style.setProperty('--dolu', r.value + '%');
    el.className = 'ses' + (v > 0 ? v < .45 ? ' az' : '' : ' kapali');
    b.title = v > 0 ? (EN() ? 'Turn sound off' : 'Sesi kapat') : (EN() ? 'Turn sound on' : 'Sesi aç'); b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', v > 0 ? 'false' : 'true');
  };
  b.onclick = () => { keep(audio, audio.getVolume('master') > 0 ? 0 : last); draw(); };
  r.oninput = () => { keep(audio, r.value / 100); draw(); };
  el.append ? el.append(b, r) : (el.appendChild(b), el.appendChild(r)); draw(); return el;
}
// the one of the loading screen and the welcome window; it goes when the menu's own strip is there, or a match starts
export function openingKnob(audio) {
  if (document.getElementById('acilis-ses')) return;
  const el = soundKnob(audio); el.id = 'acilis-ses'; document.body.appendChild(el);
  const t = setInterval(() => {
    if (document.getElementById('boot-splash') || (!document.querySelector('.sarki') && document.documentElement.classList.contains('karsilama-on'))) return;
    clearInterval(t); el.remove();
  }, 300);
}
