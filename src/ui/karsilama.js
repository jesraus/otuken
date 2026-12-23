// Ötüken - the welcome screen behind the menus: a 3D scene (src/ui/karsilama-sahne.js; owner 2026-12-23: "çok güzel, etkileşimli,
// hatasız"). This part only opens and closes it, follows the pointer and keeps a still picture for browsers without WebGL.
// The scene is loaded on demand, so nothing here needs three.js. While it shows, the village behind the menu is neither
// simulated nor drawn (src/main.js); in a match its canvas, pictures and models are let go.
let S = null;   // the open scene
export const welcomeOn = () => !!S;
// the player's hand is on the scene itself and not on a button, a list or a window of the menu
const BUSY = 'button, a, input, select, textarea, label, .m3-stage, .m3-topbar, .yan, .altlik, .sarki, .gate-card, .m3-sub, [role="dialog"]';
const sceneOnly = () => !!document.querySelector('#ui .m3-otk-lay, #ui .gate-night');

// resolves when the scene can be drawn
export function welcomeShow(ui) {
  if (S || typeof document === 'undefined') { if (S && ui) S.ui = ui; return S ? S.ready : Promise.resolve(); }
  const el = document.createElement('div'); el.id = 'karsilama';
  const cv = document.createElement('canvas'); el.append(cv);
  const root = document.getElementById('ui'); root ? root.before(el) : document.body.append(el);
  document.documentElement.classList.add('karsilama-on');
  const w = window, me = S = { el, cv, ui, raf: 0, tx: 0, ty: 0, mx: w.innerWidth * .55, my: w.innerHeight * .5, inside: false, free: false, ready: null };
  me.move = (e) => { me.mx = e.clientX; me.my = e.clientY; me.tx = e.clientX / w.innerWidth - .5; me.ty = e.clientY / w.innerHeight - .5; me.inside = true; me.free = !(e.target.closest && e.target.closest(BUSY)) && sceneOnly(); };
  me.out = () => { me.inside = me.free = false; me.tx = me.ty = 0; };
  me.click = (e) => { if (!me.act || e.button || !sceneOnly() || document.getElementById('boot-splash') || (e.target.closest && e.target.closest(BUSY))) return; me.move(e); me.act(e.clientX, e.clientY); };
  w.addEventListener('pointermove', me.move, { passive: true }); w.addEventListener('click', me.click); document.documentElement.addEventListener('pointerleave', me.out);
  const plain = (err) => { console.warn('[karsilama]', err); if (S !== me || me.still) return;
    me.still = true; w.cancelAnimationFrame(me.raf); me.act = null;
    cv.remove(); el.classList.add('duz'); me.free3?.();
   };
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (S === me && !me.still) plain('context lost'); });
  me.ready = import('./karsilama-sahne.js').then((m) => m.buildScene(me)).then(() => {
    if (S !== me || me.still) { me.free3?.(); return; }
    const go = (now) => { if (S !== me) return; me.raf = w.requestAnimationFrame(go); if (document.hidden) { me.last = 0; return; } try { me.tick(now); } catch (err) { plain(err); } };
    me.draw(0); me.raf = w.requestAnimationFrame(go);
  }).catch(plain);
  return me.ready;
}
export function welcomeHide() {
  const me = S; if (!me) return; S = null;
  const w = window; w.cancelAnimationFrame(me.raf); w.removeEventListener('pointermove', me.move); w.removeEventListener('click', me.click); document.documentElement.removeEventListener('pointerleave', me.out); me.el.remove();
  document.documentElement.classList.remove('karsilama-on', 'ks-el');
  try { me.free3?.(); } catch { /* gone with the canvas */ }
}
// for tools and tests: the open scene
export const welcomeScene = () => S;
