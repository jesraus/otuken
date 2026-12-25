// Ötüken - the welcome screen behind the menus: a film (assets/ui/karsilama/film-*), drawn beforehand from the 3D scene in
// tools/karsilama-film. (owner 2026-12-24: the scene drawn live made his computer lag; a film costs it nothing and may look far
// better.) It runs by itself, round and round, and does not answer the pointer. While it shows, the village behind the menu is
// neither simulated nor drawn (src/main.js); in a match the film is let go.
import { FILMS } from './film-parca.js';
import { fetchAsset } from '../cdn.js';
let S = null;   // the open film
const DIR = new URL('../../assets/ui/karsilama/', import.meta.url).href;
export const welcomeOn = () => !!S;
// ---------- which film ----------
// (owner 2026-12-25: "takılma yok denecek kadar akıcı olmalı") what made it stumble, and what is done about each:
// - a 144 Hz screen shows the pictures of a 60 a second film for 2 and 3 beats in turn: there is a film with 72, 2 beats each;
// - the browser goes back to the start of a looped film with a short stop: here the same film is laid behind itself without end (MediaSource);
// - a film that plays while it still comes down can run dry: it starts when the rest will surely be here in time;
// - a computer that cannot decode AV1 in its graphics chip gets H.264, which every chip since about 2010 can.
const KEY = 'otuken.film2';   // a computer that lost many pictures gets the lighter film at once for a day
const DAY = 864e5, calm = () => { try { return Date.now() - (+localStorage.getItem(KEY) || 0) < DAY; } catch { return false; } }, setCalm = () => { try { localStorage.setItem(KEY, Date.now()); } catch {} };
// the screen's pictures a second (the page is busy starting: most waits are too long, the short ones are true)
const screenHz = () => new Promise((done) => {
  const D = []; let l = 0, t = setTimeout(() => done(60), 1500);
  const f = (n) => { if (l && n > l) D.push(n - l); l = n; if (D.length < 45) requestAnimationFrame(f); else { clearTimeout(t); D.sort((a, b) => a - b); const q = D.slice(4, 14).reduce((a, b) => a + b, 0) / 10; done(q > 2 ? 1000 / q : 60); } };
  requestAnimationFrame(f);
});
// how well a film fits the screen's beat: [error, the speed at which every picture stands equally long]
export const beat = (hz, fps) => { const n = Math.max(1, Math.round(hz / fps)), k = hz / n / fps; return [Math.abs(k - 1), k]; };
async function good(f) {   // can the graphics chip decode it?
  if (typeof MediaSource === 'undefined' || !MediaSource.isTypeSupported(`video/mp4; codecs="${f.codec}"`)) return false;
  try { const r = await navigator.mediaCapabilities.decodingInfo({ type: 'media-source', video: { contentType: `video/mp4; codecs="${f.codec}"`, width: f.w, height: f.h, bitrate: Math.round(f.parts.reduce((a, b) => a + b, 0) * 8 / f.len), framerate: f.fps } }); return r.supported && r.smooth && r.powerEfficient; } catch { return true; }
}
// -> the films to try, the best first: a name of FILMS, or a file the browser plays by itself
async function films() {
  const c = navigator.connection || {}, px = devicePixelRatio || 1;
  if (innerHeight > innerWidth) return ['dik.mp4'];
  if (c.saveData || /(^|-)[23]g$/.test(c.effectiveType || '') || Math.min(innerWidth, innerHeight) * px < 560 || window.OTUKEN_ESKI) return ['kucuk.mp4'];
  if (calm()) return ['film.mp4', 'kucuk.mp4'];
  const [hz, av1, avc] = await Promise.all([screenHz(), good(FILMS.net60), good(FILMS['h264-60'])]), L = [];
  if (av1) { const b72 = beat(hz, 72), b60 = beat(hz, 60); L.push(b72[0] < b60[0] - .02 && await good(FILMS.net72) ? 'net72' : 'net60', 'hafif60'); } else if (avc) L.push('h264-60');
  me0.hz = hz; return [...L, 'film.mp4', 'kucuk.mp4'];
}
const me0 = { hz: 60 };
// ---------- the film without end ----------
// lays the parts of FILMS[name] one behind the other, round after round; ready(): enough is here to run through
function reel(v, name, ready, fail, slow) {
  const f = FILMS[name], all = f.parts.reduce((a, b) => a + b, 0), data = [], ms = new MediaSource(), url = URL.createObjectURL(ms); let sb = null, n = 0, off = false, here = 0, t0 = 0, told = false;
  const stop = () => { off = true; }, bad = (err) => { if (off) return; stop(); console.warn('[karsilama]', name, err && err.message); fail(); };
  const feed = () => {
    if (off || !sb || sb.updating || ms.readyState !== 'open') return;
    try {
      const b = sb.buffered, end = b.length ? b.end(b.length - 1) : 0, now = v.currentTime;
      if (b.length && now - b.start(0) > 16) { sb.remove(0, now - 6); return; }
      const k = n % f.parts.length; if (end - now > 13 && told || !data[k]) return;
      if (!k) sb.timestampOffset = n / f.parts.length * f.len; sb.appendBuffer(data[k]); n++;
    } catch (err) { if (err && err.name === 'QuotaExceededError') { try { sb.remove(0, Math.max(.1, v.currentTime - 3)); } catch (e) { bad(e); } } else bad(err); }
  };
  const tell = () => {   // (will the rest be here before it is needed?)
    if (told || off || !data[0]) return; const dt = (performance.now() - t0) / 1000, rate = here / Math.max(.05, dt), left = (all - here) / rate, have = here / all * f.len;
    if (here < all && dt > .5 && left - have > 16 && slow) { stop(); slow(); return; }
    if (here === all || have > 3 && left < have * .75) { if (sb && sb.buffered.length && sb.buffered.end(0) > 1.2) { told = true; if (sb.buffered.start(0) > v.currentTime) v.currentTime = sb.buffered.start(0) + .001; ready(); feed(); } }
  };
  ms.addEventListener('sourceopen', () => { URL.revokeObjectURL(url); if (off || sb) return; try { ms.duration = Infinity; sb = ms.addSourceBuffer(`video/mp4; codecs="${f.codec}"`); sb.addEventListener('updateend', () => { tell(); feed(); }); sb.addEventListener('error', () => bad(new Error('append'))); feed(); } catch (err) { bad(err); } });
  v.src = url;
  (async () => {
    t0 = performance.now();
    for (let i = 0; i < f.parts.length && !off; i++) {
      let b = null; for (let k = 0; k < 3 && !b && !off; k++) try { const r = await fetchAsset(`ui/karsilama/parca/${name}-${i}.mp4`); if (!r.ok) throw new Error(r.status); b = await r.arrayBuffer(); if (b.byteLength !== f.parts[i]) { b = null; throw new Error('size'); } } catch (err) { if (k === 2) return bad(err); await new Promise((r) => setTimeout(r, 400)); }
      if (off) return; data[i] = b; here += f.parts[i]; feed(); tell();
    }
  })();
  return { feed, stop };
}
// resolves when the film can run without stopping (or when it cannot be shown: the still picture stays)
export function welcomeShow(ui) {
  if (S || typeof document === 'undefined') { if (S && ui) S.ui = ui; return S ? S.ready : Promise.resolve(); }
  const el = document.createElement('div'); el.id = 'karsilama';
  const root = document.getElementById('ui'); root ? root.before(el) : document.body.append(el);
  document.documentElement.classList.add('karsilama-on');
  const me = S = { el, v: null, name: '', ui, ready: null, off: null }; let list = [], tape = null;
  const screen = () => {
    const v = document.createElement('video'); v.muted = v.defaultMuted = v.playsInline = true; v.preload = 'auto'; v.tabIndex = -1;
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true'); v.disablePictureInPicture = true; return v;
  };
  const drop = (v) => { if (!v) return; v.pause(); v.removeAttribute('src'); v.load(); v.remove(); };   // (frees the decoder)
  // (it plays with Windows' animation effects switched off too, as on the owner's computer: the film is the menu's picture)
  let done; me.ready = new Promise((r) => { done = r; });
  // the next film of the list gets ready unseen behind the one that runs (or the still picture) and takes over at the same place
  let coming = false;
  const start = () => {
    const name = list.shift(); if (!name) { coming = false; done(); return; }
    coming = true; const v = screen(), old = me.v, was = tape, L = old ? old.currentTime : 0; let took = false; v.style.visibility = 'hidden'; el.append(v); console.info('[karsilama]', name, Math.round(me0.hz) + ' Hz');
    const fail = () => { if (took || S !== me) return; took = true; mine && mine.stop(); drop(v); start(); };
    const go = () => { if (S === me && !took) v.play().catch(() => {}); };
    v.addEventListener('playing', () => {
      if (S !== me || took) return; took = true; coming = false; me.v = v; me.name = name; tape = mine; v.style.visibility = ''; el.classList.add('oynuyor'); seen = null; slow = 0; done();
      if (old) setTimeout(() => { was && was.stop(); drop(old); }, 60);
    }, { once: true });
    let mine = null;
    if (FILMS[name]) { const k = beat(me0.hz, FILMS[name].fps)[1]; if (Math.abs(k - 1) > .004 && Math.abs(k - 1) < .09) v.playbackRate = v.defaultPlaybackRate = k; mine = reel(v, name, go, fail, list.length ? fail : null); }
    else { v.loop = true; v.src = DIR + name; v.addEventListener('error', fail, { once: true }); v.addEventListener('canplaythrough', () => { if (old && !took) v.currentTime = L % (v.duration || 30); go(); }, { once: true }); v.load(); }
    me.coming = { stop() { took = true; mine && mine.stop(); drop(v); } };
  };
  films().then((l) => { if (S === me) { list = l; start(); } });
  // (owner 2026-12-24: "it must open on an old PC without a graphics card too") a computer that keeps losing pictures gets a lighter
  // film, at last the still picture. Only when the page itself runs well: a busy moment of the whole computer is not the film's fault
  // (looked at only after pictures were lost: nothing runs with every picture while the film is fine)
  let seen = null, slow = 0, asking = false;
  const awake = () => new Promise((yes) => { let n = 0; const t0 = performance.now(), step = () => { if (S !== me) yes(false); else if (++n > 16) yes(n / (performance.now() - t0) * 1000 > 45); else requestAnimationFrame(step); }; requestAnimationFrame(step); });
  const smooth = (rest) => {
    const v = me.v; if (rest || !v || v.paused || !v.isConnected || coming || asking || !v.getVideoPlaybackQuality || document.getElementById('boot-splash')) { seen = null; return; }
    const q = v.getVideoPlaybackQuality(), c = { all: q.totalVideoFrames, lost: q.droppedVideoFrames, t: performance.now() }; if (!seen) { seen = c; return; } if (c.t - seen.t < 3000) return;
    const all = c.all - seen.all, bad = all > 10 && (c.lost - seen.lost) / all > .25; seen = c; if (!bad) { slow = 0; return; }
    asking = true; awake().then((ok) => { asking = false; if (S !== me || !ok || me.v !== v || ++slow < 3) return; slow = 0; seen = null; lighter(v); });
  };
  const lighter = (v) => {
    if (me.name === 'kucuk.mp4' || me.name === 'dik.mp4') { tape && tape.stop(); drop(v); el.classList.remove('oynuyor'); console.info('[karsilama] still picture'); return; }
    setCalm(); list = me.name === 'film.mp4' ? ['kucuk.mp4'] : ['film.mp4', 'kucuk.mp4']; start();
  };
  // hidden tab or the map screen over it: the film rests
  const tick = () => { if (S !== me) return; const v = me.v, rest = document.hidden || !!document.querySelector?.('.sefer-ac'); if (v) { if (rest) { if (!v.paused) v.pause(); } else if (v.paused && v.isConnected) v.play().catch(() => {}); } tape && tape.feed(); smooth(rest); };
  const iv = setInterval(tick, 400); document.addEventListener?.('visibilitychange', tick);
  me.off = () => { clearInterval(iv); document.removeEventListener?.('visibilitychange', tick); tape && tape.stop(); if (coming && me.coming) me.coming.stop(); drop(me.v); done(); };
  return me.ready;
}
export function welcomeHide() {
  const me = S; if (!me) return; S = null; me.off();
  me.el.remove(); document.documentElement.classList.remove('karsilama-on');
}
// for tools and tests: the open film
export const welcomeScene = () => S;
