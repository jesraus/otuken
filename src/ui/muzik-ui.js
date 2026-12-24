// Ötüken - the menu's song, very small at the bottom of the welcome screen and of the multiplayer screens (owner 2026-12-23): its name, who made it (a link to
// their page) and, with more than one song in src/audio.js MENU_TRACKS, the arrows to change it. The note turns the music off / on.
import { tr } from '../i18n.js';
import { MENU_TRACKS } from '../audio.js';
import { soundKnob } from './ses-ui.js';

export function songStrip(ui, cls = '') {
  const el = document.createElement('div'); el.className = 'sarki' + (cls ? ' ' + cls : '');
  const audio = () => ui.app && ui.app.audio;
  const btn = (cls, txt, title, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = txt; b.title = title; b.setAttribute('aria-label', title); b.onclick = fn; return b; };
  const muted = () => !((ui.settings.vol.music ?? .7) > 0);
  const note = btn('sarki-n', '♪', '', () => {
    const v = muted() ? (ui._songVol || .7) : 0; if (!muted()) ui._songVol = ui.settings.vol.music ?? .7;
    ui.settings.vol.music = v; if (audio()) audio().setVolume('music', v); ui._saveSettings(); draw();
  });
  const say = document.createElement('span'); say.className = 'sarki-ad';
  const go = (d) => { if (audio()) audio().nextMenuSong(d); draw(); };
  function draw() {
    const s = audio() ? audio().menuSong() : MENU_TRACKS[0], off = muted(); say.textContent = '';
    const b = document.createElement('b'); b.textContent = s.title; say.append(b, ' · ');
    if (s.link) { const a = document.createElement('a'); a.href = s.link; a.target = '_blank'; a.rel = 'noopener'; a.textContent = s.by; a.title = tr('Şarkıyı yapanın kanalı') + (s.more ? ` (${s.more})` : ''); say.append(a); } else say.append(s.by);
    note.classList.toggle('kapali', off); note.title = off ? tr('Müziği aç') : tr('Müziği kapat'); note.setAttribute('aria-label', note.title);
  }
  if (audio()) el.append(soundKnob(audio()));
  el.append(note);
  if (MENU_TRACKS.length > 1) el.append(btn('sarki-o', '‹', tr('Önceki şarkı'), () => go(-1)), say, btn('sarki-o', '›', tr('Sonraki şarkı'), () => go(1))); else el.append(say);
  draw(); return el;
}
