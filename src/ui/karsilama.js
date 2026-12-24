// Ötüken - the welcome screen behind the menus: a film (assets/ui/karsilama/film-*), drawn beforehand from the 3D scene in
// tools/karsilama-film. (owner 2026-12-24: the scene drawn live made his computer lag; a film costs it nothing and may look far
// better.) It runs by itself, round and round, and does not answer the pointer. While it shows, the village behind the menu is
// neither simulated nor drawn (src/main.js); in a match the film is let go.
let S = null;   // the open film
const DIR = new URL('../../assets/ui/karsilama/', import.meta.url).href;
export const welcomeOn = () => !!S;
// small screens, data savers and slow lines get the small film; upright screens their own
function films() {
  const c = navigator.connection || {}, small = c.saveData || /(^|-)[23]g$/.test(c.effectiveType || '') || Math.min(innerWidth, innerHeight) * (window.devicePixelRatio || 1) < 760 || window.OTUKEN_ESKI || (navigator.hardwareConcurrency || 4) < 4 || (navigator.deviceMemory || 4) < 4;
  return innerHeight > innerWidth ? ['dik.mp4'] : small ? ['kucuk.mp4'] : ['film.webm', 'film.mp4'];
}
// resolves when the film can run without stopping (or when it cannot be shown: the still picture stays)
export function welcomeShow(ui) {
  if (S || typeof document === 'undefined') { if (S && ui) S.ui = ui; return S ? S.ready : Promise.resolve(); }
  const el = document.createElement('div'); el.id = 'karsilama';
  const v = document.createElement('video'); v.muted = v.defaultMuted = v.loop = v.playsInline = true; v.autoplay = true; v.preload = 'auto'; v.tabIndex = -1;
  v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true'); v.disablePictureInPicture = true;
  el.append(v);
  const root = document.getElementById('ui'); root ? root.before(el) : document.body.append(el);
  document.documentElement.classList.add('karsilama-on');
  const me = S = { el, v, ui, ready: null, off: null };
  // (it plays with Windows' animation effects switched off too, as on the owner's computer: the film is the menu's picture)
  me.ready = new Promise((done) => {
    v.addEventListener('playing', () => { el.classList.add('oynuyor'); done(); }, { once: true });
    v.addEventListener('canplaythrough', done, { once: true });
    const L = films(); let left = L.length;
    for (const f of L) { const s = document.createElement('source'); s.src = DIR + f; s.type = f.endsWith('webm') ? 'video/webm; codecs="av01.0.09M.10"' : 'video/mp4'; s.addEventListener('error', () => { if (!--left) { v.remove(); done(); } }); v.append(s); }
    v.load();
  });
  // (owner 2026-12-24: "it must open on an old PC without a graphics card too") a computer that cannot keep up with the film - half of its
  // pictures dropped, twice in a row - gets the small one, and if that is too much as well the still picture
  let seen = null, slow = 0;
  const count = () => { const q = v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : { totalVideoFrames: (v.webkitDecodedFrameCount || 0), droppedVideoFrames: (v.webkitDroppedFrameCount || 0) }; return { all: q.totalVideoFrames, lost: q.droppedVideoFrames, t: performance.now() }; };
  const smooth = (rest) => {
    if (rest || v.paused || !v.isConnected || !el.classList.contains('oynuyor') || document.getElementById('boot-splash')) { seen = null; return; }
    const c = count(); if (!seen) { seen = c; return; } if (c.t - seen.t < 2500) return;
    const all = c.all - seen.all, bad = all > 10 && (c.lost - seen.lost) / all > .5; seen = c; slow = bad ? slow + 1 : 0; if (slow < 2) return; slow = 0; seen = null;
    if (/kucuk|dik/.test(v.currentSrc)) { v.pause(); v.remove(); el.classList.remove('oynuyor'); console.info('[karsilama] still picture'); return; }
    const t = v.currentTime; while (v.firstChild) v.firstChild.remove(); v.src = DIR + 'kucuk.mp4'; v.addEventListener('loadedmetadata', () => { v.currentTime = t; v.play().catch(() => {}); }, { once: true }); console.info('[karsilama] small film');
  };
  // hidden tab or the map screen over it: the film rests
  const tick = () => { if (S !== me) return; const rest = document.hidden || !!document.querySelector?.('.sefer-ac'); if (rest) { if (!v.paused) v.pause(); } else if (v.paused && v.isConnected) v.play().catch(() => {}); smooth(rest); };
  const iv = setInterval(tick, 400); document.addEventListener?.('visibilitychange', tick); tick();
  me.off = () => { clearInterval(iv); document.removeEventListener?.('visibilitychange', tick); };
  return me.ready;
}
export function welcomeHide() {
  const me = S; if (!me) return; S = null; me.off();
  me.v.pause(); me.v.replaceChildren(); me.v.removeAttribute('src'); me.v.load();   // (frees the decoder)
  me.el.remove(); document.documentElement.classList.remove('karsilama-on');
}
// for tools and tests: the open film
export const welcomeScene = () => S;
