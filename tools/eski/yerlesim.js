// Ötüken - the layout an old browser cannot do by itself (tools/eski/css.mjs says what is left for this): min() / max() / clamp() in the
// stylesheet, grids, aspect ratios, :has(). Works on what changed, at most a few times a second. CSS_TEXT, GRID, RATIO and HAS come from the build.
import { CSS_TEXT, GRID, RATIO, HAS } from 'eski:css';
const D = document, px = (v) => Math.round(v * 100) / 100 + 'px', cs = (e) => getComputedStyle(e), get = (s, n) => { const v = s.getPropertyValue(n).trim(); return v === 'none' ? '' : v; };
let sheet = null, last = '';
const known = (l) => l.split(',').filter((s) => { try { D.querySelector(s); return true; } catch (e) { return false; } }).join(','), GRIDS = known(GRID), RATIOS = known(RATIO);
// ---- numbers: + - * / ( ) px vw vh %, calc min max clamp, var(--x, fallback)
function num(text, full, vars) {
  let i = 0; const s = text;
  const ws = () => { while (s[i] === ' ' || s[i] === '\n' || s[i] === '\t') i++; };
  function atom() {
    ws(); if (s[i] === '(') { i++; const v = sum(); ws(); i++; return v; } if (s[i] === '-' && !/[\d.]/.test(s[i + 1])) { i++; return -atom(); }
    let m = /^[-+]?[\d.]+(px|vw|vh|vmin|vmax|rem|em|%)?/.exec(s.slice(i));
    if (m) { i += m[0].length; const v = parseFloat(m[0]), W = innerWidth, H = innerHeight; switch (m[1]) { case 'vw': return v * W / 100; case 'vh': return v * H / 100; case 'vmin': return v * Math.min(W, H) / 100; case 'vmax': return v * Math.max(W, H) / 100; case 'rem': case 'em': return v * 16; case '%': return v * (full || 0) / 100; } return v; }
    m = /^([a-z]+)\(/.exec(s.slice(i));
    if (m && m[1] === 'var') { i += 4; let d = 1, a = i; while (d) { d += s[i] === '(' ? 1 : s[i] === ')' ? -1 : 0; i++; } const b = s.slice(a, i - 1), c = b.indexOf(','), n = (c < 0 ? b : b.slice(0, c)).trim(), v = vars && vars(n); return v !== undefined && v !== '' && v !== null ? num(String(v), full, vars) : c < 0 ? NaN : num(b.slice(c + 1), full, vars); }
    if (m) { i += m[0].length; const L = [sum()]; ws(); while (s[i] === ',') { i++; L.push(sum()); ws(); } i++; const F = L.filter((x) => !isNaN(x)); return m[1] === 'min' ? Math.min(...F) : m[1] === 'max' ? Math.max(...F) : m[1] === 'clamp' ? Math.max(L[0], Math.min(L[1], L[2])) : L[0]; }
    i = s.length; return NaN;
  }
  function mul() { let v = atom(); for (ws(); s[i] === '*' || s[i] === '/'; ws()) { const o = s[i++], w = atom(); v = o === '*' ? v * w : v / w; } return v; }
  function sum() { let v = mul(); for (ws(); (s[i] === '+' || s[i] === '-') && s[i + 1] === ' '; ws()) { const o = s[i++], w = mul(); v = o === '+' ? v + w : v - w; } return v; }
  return sum();
}
// ---- the stylesheet with today's window in it
// (a number the game writes on one element - the chat box, the group row - is found there)
function vars(n) { const r = D.documentElement, u = D.getElementById('ui'), v = get(cs(u || r), n) || get(cs(r), n); if (v) return v; const h = D.querySelector('.hud'), w = h && get(cs(h), n); if (w) return w; const L = DECL[n] || (DECL[n] = owners(n)); for (const q of L) { try { const x = D.querySelector(q), y = x && get(cs(x), n); if (y) return y; } catch (z) { /* a selector this browser does not know */ } } const e = D.querySelector('[style*="' + n + ':"]'); return e ? get(e.style, n) : ''; }
const DECL = {}, owners = (n) => { const o = [], re = new RegExp('([^{}]+)\\{[^{}]*' + n + ':', 'g'); let m; while ((m = re.exec(CSS_TEXT))) o.push(...m[1].split(',').map((x) => x.trim())); return o.slice(0, 8); };
const LOCAL = (() => { const o = {}; CSS_TEXT.replace(/«([^»]+)»/g, (m, e) => { e.replace(/var\((--[\w-]+)/g, (q, n) => { o[n] = 1; }); }); return Object.keys(o); })();
export function writeCss() {
  const k = innerWidth + 'x' + innerHeight + LOCAL.map((n) => vars(n)).join(); if (k === last && sheet) return; last = k;
  const t = CSS_TEXT.replace(/«([^»]+)»/g, (m, e) => { const v = num(e, innerWidth / (num(vars('--zv') || '1', 0, vars) || 1), vars); return isNaN(v) ? 'auto' : px(v); });
  if (!sheet) { sheet = D.createElement('style'); sheet.id = 'eski-css'; const f = D.getElementById('eski-yer'); f ? f.parentNode.insertBefore(sheet, f) : D.head.appendChild(sheet); } sheet.textContent = t;
}
// ---- grids
const split = (s) => { const o = []; let d = 0, a = ''; for (const c of s) { if (c === '(') d++; if (c === ')') d--; if (!d && /\s/.test(c)) { if (a) o.push(a); a = ''; } else a += c; } if (a) o.push(a); return o; };
function tracks(text, W, gap, V) {   // -> [{ px } | { fr, min } | { auto }]
  const out = []; for (const w of split(text)) {
    let m = /^repeat\((.*)\)$/.exec(w);
    if (m) { const c = m[1].indexOf(','), R = tracks(m[1].slice(c + 1).trim(), W, gap, V), h = m[1].slice(0, c).trim(); let n = /auto-/.test(h) ? Math.max(1, Math.floor((W + gap) / (R.reduce((a, t) => a + (t.px || t.min || 0), 0) + gap * R.length) + .001)) : Math.max(1, Math.round(num(h, 0, V))); while (n--) out.push(...R.map((t) => ({ ...t }))); continue; }
    m = /^minmax\((.*)\)$/.exec(w); const t = m ? m[1].slice(m[1].lastIndexOf(',') + 1).trim() : w, lo = m ? num(m[1].slice(0, m[1].lastIndexOf(',')), W, V) || 0 : 0;
    if (/fr$/.test(t)) out.push({ fr: parseFloat(t), min: lo }); else if (/^(auto|max-content|min-content|fit-content.*)$/.test(t)) out.push({ auto: 1, min: lo }); else { const v = num(t, W, V); out.push(isNaN(v) ? { auto: 1 } : { px: v }); }
  } return out;
}
function share(T, W, gap) { let left = W - gap * (T.length - 1), fr = 0; for (const t of T) { if (t.fr) fr += t.fr; else { if (t.px === undefined) t.px = t.size || 0; left -= t.px; } } if (fr) { for (const t of T) if (t.fr) t.px = Math.max(t.min || 0, Math.max(0, left) * t.fr / fr); } else { const a = T.filter((t) => t.auto); if (a.length && left > 0) a.forEach((t) => { t.px += left / a.length; }); } }
const flexed = { start: 'flex-start', end: 'flex-end', normal: 'stretch', '': 'stretch' };
const SET = ['position', 'left', 'top', 'width', 'height', 'marginLeft', 'marginTop', 'marginRight', 'marginBottom', 'flex', 'alignSelf', 'boxSizing', 'maxWidth', 'minWidth'];
const keep = new WeakMap();
function put(e, o) { let k = keep.get(e); if (!k) keep.set(e, (k = {})); for (const n in o) { if (!(n in k)) k[n] = e.style[n]; if (e.style[n] !== o[n]) e.style.setProperty(n.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()), o[n], /^margin/.test(n) ? 'important' : ''); } }
function undo(e) { const k = keep.get(e); if (!k) return; for (const n in k) e.style[n] = k[n]; keep.delete(e); }
const at = (v, n) => { if (!v || v === 'auto' || v === 'none') return { a: 0, s: 1 }; const [a, b] = v.split('/').map((x) => x.trim()); if (/^span/.test(a)) return { a: 0, s: +a.slice(4) || 1 }; const p = +a || 1; if (!b) return { a: p < 0 ? n + 2 + p : p, s: 1 }; if (/^span/.test(b)) return { a: p, s: +b.slice(4) || 1 }; const q = +b; return { a: p, s: Math.max(1, (q < 0 ? n + 2 + q : q) - p) }; };
function grid(g) {
  const s = cs(g); if (s.display === 'none') return; const C = get(s, '--izc'), R = get(s, '--izr'), flow = get(s, '--izf');
  if (get(s, '--iz') !== '1' || (!C && !/column/.test(flow))) { if (g._iz) { g._iz = 0; undo(g); for (const k of g.children) undo(k); } return; }
  const V = (n) => get(s, n), kids = []; for (const k of g.children) { const q = cs(k); if (q.display === 'none' || ((q.position === 'absolute' || q.position === 'fixed') && !(keep.get(k) && keep.get(k).position !== undefined))) { undo(k); continue; } kids.push(k); }
  const pl = parseFloat(s.paddingLeft) || 0, pr = parseFloat(s.paddingRight) || 0, pt = parseFloat(s.paddingTop) || 0, pb = parseFloat(s.paddingBottom) || 0, W = g.clientWidth - pl - pr - .7; if (W <= 0) return;
  const cg = num(get(s, '--izcg') || '0', W, V) || 0, rg = num(get(s, '--izrg') || '0', W, V) || 0; g._iz = 1;
  if (!C) { put(g, { flexDirection: 'row', alignItems: 'stretch' }); const w = (W - cg * (kids.length - 1)) / Math.max(1, kids.length); kids.forEach((k, i) => put(k, { flex: '0 0 ' + px(w), width: px(w), minWidth: '0', boxSizing: 'border-box', marginLeft: i ? px(cg) : '0', marginTop: '0' })); return; }
  const T = tracks(C, W, cg, V), n = T.length, ai = get(s, '--izai'), ji = get(s, '--izji'), cell = [];
  let r = 1, c = 1; const used = {}, free = (r0, c0, a) => { for (let y = 0; y < a.r; y++) for (let x = 0; x < a.c; x++) if (used[(r0 + y) + ',' + (c0 + x)]) return false; return true; }; let rows = 0; const dense = /dense/.test(flow); let hard = !!R || dense;
  const P = kids.map((k) => { const q = cs(k), x = at(get(q, '--izgc'), n), y = at(get(q, '--izgr'), 1); if (y.a || y.s > 1) hard = true; return { k, x, y: y.s < 1 ? { a: 1, s: 1 } : y, r: y.s, c: Math.min(n, x.s), al: get(q, '--izas') || (q.alignSelf !== 'auto' && !(keep.get(k) && keep.get(k).alignSelf !== undefined) ? q.alignSelf : '') || ai, ju: get(q, '--izjs') || ji }; });
  for (const o of P.filter((o) => o.y.a && o.x.a).concat(P.filter((o) => !(o.y.a && o.x.a)))) {
    if (dense && !o.y.a) { r = 1; c = 1; }
    if (o.y.a && o.x.a) { o.R = o.y.a; o.C = o.x.a; } else if (o.y.a) { o.R = o.y.a; o.C = 1; while (o.C + o.c - 1 < n && !free(o.R, o.C, o)) o.C++; } else {
      if (o.x.a) { if (o.x.a < c) r++; c = o.x.a; while (!free(r, c, o)) r++; } else for (;;) { if (c + o.c - 1 > n) { c = 1; r++; } if (free(r, c, o)) break; c++; }
      o.R = r; o.C = c; c += o.c; }
    for (let y = 0; y < o.r; y++) for (let x = 0; x < o.c; x++) used[(o.R + y) + ',' + (o.C + x)] = 1; rows = Math.max(rows, o.R + o.r - 1);
  }
  if (T.some((t) => t.auto)) { P.forEach((o) => put(o.k, { position: hard ? 'absolute' : 'static', flex: 'none', width: 'auto', height: 'auto', marginLeft: '0' })); P.forEach((o) => { if (o.c === 1 && T[o.C - 1].auto) T[o.C - 1].size = Math.max(T[o.C - 1].size || 0, Math.min(W, o.k.getBoundingClientRect().width / (g.getBoundingClientRect().width / g.offsetWidth || 1) + 1)); }); const pack = /center|start|end|between/.test(s.justifyContent) && !T.some((t) => t.fr); if (pack) T.forEach((t) => { if (t.auto) t.px = t.size || 0; }); }
  if (T.every((t) => t.px !== undefined && !t.auto && !t.fr)) { const all = T.reduce((q, t) => q + t.px, cg * (n - 1)); if (W < all - 1) put(g, { minWidth: px(all + 1 + (s.boxSizing === 'border-box' ? pl + pr + g.offsetWidth - g.clientWidth : 0)) }); }   // (a grid of fixed columns is as wide as they are)
  share(T, W, cg); const X = [0]; T.forEach((t, i) => X.push(X[i] + t.px + cg)); const wide = (o) => X[o.C - 1 + o.c] - X[o.C - 1] - cg;
  if (!hard) {
    put(g, { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start', alignItems: flexed[ai] || ai, alignContent: 'flex-start' }); let row = 0, end = 0;
    P.forEach((o) => { if (o.R !== row) { row = o.R; end = 0; } const l = X[o.C - 1], stretch = !o.ju || /stretch|normal/.test(o.ju); put(o.k, { flex: '0 0 auto', boxSizing: 'border-box', width: stretch ? px(wide(o) - .01) : 'auto', maxWidth: px(wide(o)), minWidth: '0', marginLeft: px(l - end + (stretch ? 0 : 0)), marginTop: row > 1 ? px(rg) : '0', marginRight: '0', marginBottom: '0' }); let w = wide(o); if (!stretch) { const q = o.k.offsetWidth, f = o.ju === 'center' ? .5 : /end/.test(o.ju) ? 1 : 0; put(o.k, { marginLeft: px(l - end + (w - q) * f), marginRight: px((w - q) * (1 - f) - .02) }); } end = l + w; });
    return;
  }
  if (s.position === 'static') put(g, { position: 'relative' });
  P.forEach((o) => put(o.k, { position: 'absolute', boxSizing: 'border-box', left: px(pl + X[o.C - 1]), width: !o.ju || /stretch|normal/.test(o.ju) ? px(wide(o)) : 'auto', maxWidth: px(wide(o)), height: 'auto', marginLeft: '0', marginTop: '0', marginRight: '0', marginBottom: '0' }));
  put(g, { height: g._izh || '' }); const H0 = g.clientHeight - pt - pb, Y = R && R !== 'none' ? tracks(R, H0, rg, V) : []; while (Y.length < rows) Y.push({ auto: 1 });
  P.forEach((o) => { o.h = o.k.offsetHeight; if (o.r === 1 && Y[o.R - 1].px === undefined) Y[o.R - 1].size = Math.max(Y[o.R - 1].size || 0, o.h); });
  P.forEach((o) => { if (o.r < 2) return; const S = Y.slice(o.R - 1, o.R - 1 + o.r), A = S.filter((t) => t.px === undefined), d = o.h - S.reduce((q, t) => q + (t.px || t.size || 0), rg * (o.r - 1)); if (A.length && d > 0) A.forEach((t) => { t.size = (t.size || 0) + d / A.length; }); });   // (an item over several rows makes them higher)
  let need = rg * (Y.length - 1); Y.forEach((t) => { need += t.px !== undefined ? t.px : t.size || 0; }); let H = H0; if (H0 < need && !Y.some((t) => t.fr) || H0 <= (parseFloat(s.minHeight) || 0) + 1) { H = Math.max(H0, need); put(g, { height: px(need + (s.boxSizing === 'border-box' ? pt + pb + g.offsetHeight - g.clientHeight : 0)) }); if (Y.some((t) => t.fr)) H = Math.min(H, g.clientHeight - pt - pb); }
  share(Y, H, rg); const spare = H - Y.reduce((q, t) => q + t.px, rg * (Y.length - 1)), ac = get(s, '--izac'), Z = [spare > 0 ? (/center/.test(ac) ? spare / 2 : /end/.test(ac) ? spare : 0) : 0]; Y.forEach((t, i) => Z.push(Z[i] + t.px + rg));
  P.forEach((o) => { const h = Z[o.R - 1 + o.r] - Z[o.R - 1] - rg, w = wide(o), st = !o.al || /stretch|normal|auto/.test(o.al), f = /center/.test(o.al) ? .5 : /end/.test(o.al) ? 1 : 0, S = { top: px(pt + Z[o.R - 1] + (st ? 0 : (h - o.h) * f)) }; if (st) S.height = px(h); if (o.ju && !/stretch|normal/.test(o.ju)) S.left = px(pl + X[o.C - 1] + (w - o.k.offsetWidth) * (o.ju === 'center' ? .5 : /end/.test(o.ju) ? 1 : 0)); put(o.k, S); });
}
function ratio(e) { const s = cs(e), a = get(s, '--ar'); if (!a || a === 'none' || s.display === 'none') { return; } const m = a.split('/'), k = parseFloat(m[0]) / parseFloat(m[1] || 1); if (e.tagName === 'IMG' && s.objectFit !== 'cover') return; const w = e.offsetWidth; if (w && k) put(e, { height: px(w / k) }); }
// ---- a pass over the page
let due = 0, busy = false;
function pass() {
  due = 0; busy = true; const t0 = performance.now();
  try {
    writeCss();
    for (let i = 0; i < HAS.length; i++) { const c = 'hv-' + i, [a, b] = HAS[i]; let L; try { L = D.querySelectorAll(a); } catch (e) { continue; } for (const e of L) { let on = false; try { on = !!e.querySelector(b); } catch (x) { /* a selector this browser does not know */ } if (e.classList.contains(c) !== on) e.classList.toggle(c, on); } }
    for (const e of D.querySelectorAll(RATIOS)) ratio(e); const G = D.querySelectorAll(GRIDS); for (const e of G) grid(e); for (const e of D.querySelectorAll(RATIOS)) ratio(e);
  } catch (e) { console.warn('[eski]', e); }
  watch.takeRecords(); busy = false; cost = performance.now() - t0;
}
let cost = 0;
const ask = (ms) => { if (!due && !busy) due = setTimeout(pass, Math.max(ms, Math.min(600, cost * 6))); };
// what was just put into the page is laid out before it is painted; the rest of the page a little later
function quick(L) {
  const S = new Set(), take = (e) => { if (S.size < 60) S.add(e); };
  for (const m of L) { if (m.type !== 'childList') continue; let any = false; for (const n of m.addedNodes) if (n.nodeType === 1) { any = true; if (n.matches(GRIDS)) take(n); for (const e of n.querySelectorAll(GRIDS)) take(e); } if (any && m.target.nodeType === 1 && m.target.matches(GRIDS)) take(m.target); }
  if (!S.size) return; busy = true; try { for (const e of S) if (D.documentElement.contains(e)) grid(e); } catch (e) { console.warn('[eski]', e); } watch.takeRecords(); busy = false;
}
const watch = new MutationObserver((L) => { quick(L); for (const m of L) if (m.type === 'childList' ? m.addedNodes.length || m.removedNodes.length : m.target.nodeType === 1) { ask(m.type === 'childList' ? 30 : 90); return; } });
export function start() {
  D.documentElement.classList.add('eski'); writeCss(); pass(); watch.observe(D.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  addEventListener('resize', () => ask(60)); addEventListener('load', () => ask(10)); setInterval(() => ask(0), 1500);
}
window.__eskiYerlesim = { pass, get cost() { return cost; } };
