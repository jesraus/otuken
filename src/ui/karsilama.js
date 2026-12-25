// Ötüken - the welcome screen behind the menus: a film (assets/ui/karsilama/film-*), drawn beforehand from the 3D scene in
// tools/karsilama-film. (owner 2026-12-24: the scene drawn live made his computer lag; a film costs it nothing and may look far
// better.) It runs by itself, round and round, and does not answer the pointer. While it shows, the village behind the menu is
// neither simulated nor drawn (src/main.js); in a match the film is let go.
let S = null;   // the open film
const DIR = new URL('../../assets/ui/karsilama/', import.meta.url).href;
export const welcomeOn = () => !!S;
// Mbit/s of what has come down so far (the browser's own guess, connection.downlink, says 1.5 on a fast line until it has seen enough)
const lineSpeed = () => {
  let n = 0, busy = 0, end = 0;
  for (const e of performance.getEntriesByType('resource').filter((e) => e.transferSize > 2e4 && e.responseEnd).sort((p, q) => p.startTime - q.startTime)) {
    const a = Math.max(end, e.requestStart || e.startTime); if (e.responseEnd > a) busy += e.responseEnd - a; end = Math.max(end, e.responseEnd); n += e.transferSize;
  }
  return n > 5e5 && busy > 0 ? n * 8e-3 / busy : 0;
};
// a computer that could not draw 60 pictures a second in this window gets the film with 30 at once the next time (looked at again after a week)
const KEY = 'otuken.film30', wide = () => Math.round(innerWidth * (window.devicePixelRatio || 1) / 200);
const calm = () => { try { const [w, t] = (localStorage.getItem(KEY) || '').split(','); return !!t && wide() >= +w && Date.now() - t < 6048e5; } catch { return false; } };
const setCalm = () => { try { localStorage.setItem(KEY, wide() + ',' + Date.now()); } catch {} };
// small screens, data savers and slow lines get the small film; upright screens their own; a quick computer on a quick line the sharp one
// (owner 2026-12-25: "netlik aşırı önemli, giriş ekranımız aşırı önemli": twice the data, every blade of grass to be seen)
function films() {
  const c = navigator.connection || {}, small = c.saveData || /(^|-)[23]g$/.test(c.effectiveType || '') || Math.min(innerWidth, innerHeight) * (window.devicePixelRatio || 1) < 760 || window.OTUKEN_ESKI || (navigator.hardwareConcurrency || 4) < 4 || (navigator.deviceMemory || 4) < 4;
  return innerHeight > innerWidth ? ['dik.mp4'] : small ? ['kucuk.mp4'] : calm() ? ['film30.webm', 'film.mp4'] : [...((navigator.hardwareConcurrency || 4) >= 8 && (navigator.deviceMemory || 8) >= 8 && (c.downlink >= 8 || lineSpeed() >= 14) && innerWidth * (window.devicePixelRatio || 1) >= 1300 ? ['film-net.webm'] : []), 'film.webm', 'film.mp4'];
}
// resolves when the film can run without stopping (or when it cannot be shown: the still picture stays)
export function welcomeShow(ui) {
  if (S || typeof document === 'undefined') { if (S && ui) S.ui = ui; return S ? S.ready : Promise.resolve(); }
  const el = document.createElement('div'); el.id = 'karsilama';
  const screen = () => {
    const v = document.createElement('video'); v.muted = v.defaultMuted = v.loop = v.playsInline = true; v.autoplay = true; v.preload = 'auto'; v.tabIndex = -1;
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true'); v.disablePictureInPicture = true; return v;
  };
  let v = screen();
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
  // (owner 2026-12-24: "it must open on an old PC without a graphics card too") a computer that cannot keep up with the film
  // twice in a row gets a lighter one: 60 pictures a second -> 30 (steady 30 looks calmer than a stumbling 60) -> the small one -> the still picture
  let seen = null, slow = 0;
  const count = () => { const q = v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : { totalVideoFrames: (v.webkitDecodedFrameCount || 0), droppedVideoFrames: (v.webkitDroppedFrameCount || 0) }; return { all: q.totalVideoFrames, lost: q.droppedVideoFrames, t: performance.now() }; };
  const smooth = (rest) => {
    if (rest || v.paused || !v.isConnected || !el.classList.contains('oynuyor') || document.getElementById('boot-splash')) { seen = null; return; }
    const c = count(); if (!seen) { seen = c; return; } if (c.t - seen.t < 2500) return;
    const all = c.all - seen.all, fast = /film(-net)?\.webm/.test(v.currentSrc), bad = all > 10 && (c.lost - seen.lost) / all > (fast ? .15 : .45); seen = c; slow = bad ? slow + 1 : 0; if (slow < 2) return; slow = 0; seen = null;
    if (/kucuk|dik/.test(v.currentSrc)) { v.pause(); v.remove(); el.classList.remove('oynuyor'); console.info('[karsilama] still picture'); return; }
    if (fast) setCalm(); change(fast ? 'film30.webm' : 'kucuk.mp4');
  };
  // the lighter film gets ready behind the one that runs and takes over at the same place, so nothing stands still
  let next = null;
  const change = (f) => {
    if (next) return; const n = next = screen(); n.style.visibility = 'hidden'; n.src = DIR + f; console.info('[karsilama] ' + f);
    n.addEventListener('loadedmetadata', () => { n.currentTime = (v.currentTime + 1) % (n.duration || 30); n.play().catch(() => {}); }, { once: true });
    n.addEventListener('playing', () => { if (S !== me) return; const old = v; n.style.visibility = ''; me.v = v = n; next = null; seen = null; slow = 0; setTimeout(() => { old.pause(); old.removeAttribute('src'); while (old.firstChild) old.firstChild.remove(); old.load(); old.remove(); }, 60); }, { once: true });
    n.addEventListener('error', () => { n.remove(); next = null; }, { once: true }); el.append(n);
  };
  let stops = 0; const dry = () => { const b = v.buffered, e = b.length ? b.end(b.length - 1) : 0; return e < v.duration - .5 && e - v.currentTime < .4; };   // (nothing left to show: the line is slower than it said)
  v.addEventListener('waiting', () => { if (!next && /net/.test(v.currentSrc) && el.classList.contains('oynuyor') && v.currentTime > .5 && dry() && ++stops === 2) change('film.webm'); });
  // hidden tab or the map screen over it: the film rests
  const tick = () => { if (S !== me) return; const rest = document.hidden || !!document.querySelector?.('.sefer-ac'); if (rest) { if (!v.paused) v.pause(); } else if (v.paused && v.isConnected) v.play().catch(() => {}); smooth(rest); };
  const iv = setInterval(tick, 400); document.addEventListener?.('visibilitychange', tick); tick();
  me.off = () => { clearInterval(iv); if (next) { next.pause(); next.removeAttribute('src'); next.load(); next = null; } document.removeEventListener?.('visibilitychange', tick); };
  return me.ready;
}
export function welcomeHide() {
  const me = S; if (!me) return; S = null; me.off();
  me.v.pause(); me.v.replaceChildren(); me.v.removeAttribute('src'); me.v.load();   // (frees the decoder)
  me.el.remove(); document.documentElement.classList.remove('karsilama-on');
}
// for tools and tests: the open film
export const welcomeScene = () => S;
