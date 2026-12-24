// Ötüken - the stylesheets rewritten for browsers of 2016 (Chrome 49, the last one on Windows XP): no grid, no gap, no min() / max() /
// clamp(), no inset, no :is() / :has(). What can be said with old CSS is said here; the rest is left as custom properties (--iz*: a grid,
// --ar: an aspect ratio, .hN: a :has()) and marked numbers («...») for yerlesim.js, which works them out in the page.
export function oldCss(postcss, text, H, dir = '') {   // dir: the stylesheet's folder (the result stands in the page itself)
  const split = (s, sep = ',') => { const o = []; let d = 0, q = 0, a = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === q) q = 0; } else if (c === '"' || c === "'") q = c; else if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--; else if (!d && (sep === ' ' ? /\s/.test(c) : c === sep)) { o.push(s.slice(a, i)); a = i + 1; } } o.push(s.slice(a)); return o.map((x) => x.trim()).filter(Boolean); };
  const close = (s, i) => { let d = 1; while (d && i < s.length) { d += s[i] === '(' ? 1 : s[i] === ')' ? -1 : 0; i++; } return i; };
  // ---- selectors
  const has = (subject, inner) => { const k = subject + '|' + inner; let i = H.findIndex((h) => h.k === k); if (i < 0) { i = H.length; H.push({ k, a: subject, b: split(inner).map((x) => (/^[>+~]/.test(x) ? ':scope ' + x : x)).join(',') }); } return '.hv-' + i; };
  function sel(s) {
    let m = /:(is|where)\(/.exec(s);
    if (m) { const i = m.index + m[0].length, e = close(s, i); return split(s.slice(i, e - 1)).flatMap((x) => { const pre = s.slice(0, m.index); return sel((/[\w\])*-]$/.test(pre) && /^[a-z*]/i.test(x) ? pre + '\0' : pre + x) + s.slice(e)); }).filter((x) => !x.includes('\0')); }
    m = /:has\(/.exec(s);
    if (m) {
      const i = m.index + 5, e = close(s, i); let pre = s.slice(0, m.index), not = false; if (/:not\($/.test(pre)) { not = true; pre = pre.slice(0, -5); }
      const sub = pre.replace(/::?(hover|active|focus|before|after)\b/g, ''), c = has(sub, s.slice(i, e - 1)); return sel(pre + (not ? ':not(' + c + ')' : c) + s.slice(not ? e + 1 : e));
    }
    const r = /:not\(([^()]*,[^()]*)\)/.exec(s); if (r) return sel(s.slice(0, r.index) + split(r[1]).map((x) => ':not(' + x + ')').join('') + s.slice(r.index + r[0].length));
    if (/:focus-visible|:focus-within|::backdrop|:popover-open|::file-selector/.test(s)) return [];
    return [s.replace(/::placeholder/g, '::-webkit-input-placeholder')];
  }
  // ---- values
  const hex8 = (v) => v.replace(/#([0-9a-f]{8}|[0-9a-f]{4})\b/gi, (m, h) => { if (h.length === 4) h = h.replace(/./g, '$&$&'); const n = (i) => parseInt(h.slice(i, i + 2), 16); return `rgba(${n(0)},${n(2)},${n(4)},${(n(6) / 255).toFixed(3)})`; });
  function mark(v) {   // min( / max( / clamp( -> «...»
    let o = '', i = 0; const re = /(^|[^\w-])(min|max|clamp)\(/g; let m;
    while ((re.lastIndex = i, m = re.exec(v))) { const s = m.index + m[1].length, e = close(v, re.lastIndex); o += v.slice(i, s) + '«' + v.slice(s, e) + '»'; i = e; }
    return o + v.slice(i);
  }
  function mix(v) { let i; while ((i = v.indexOf('color-mix(')) >= 0) { const e = close(v, i + 10), p = split(v.slice(i + 10, e - 1)), a = p[1].replace(/\s+[\d.]+%$/, ''), b = p[2].replace(/\s+[\d.]+%$/, ''), k = parseFloat((/([\d.]+)%$/.exec(p[1]) || [0, 50])[1]); v = v.slice(0, i) + (k >= 35 || b === 'transparent' ? a : b) + v.slice(e); } return v; }
  const link = (v) => v.replace(/url\((['"]?)(?!data:|https?:|#|\/)([^'")]+)\1\)/g, (m, q, u) => `url(${new URL(u, 'http://x/' + dir).pathname.slice(1)})`);
  const value = (v) => link(mark(mix(hex8(v)).replace(/env\([^,()]*(?:,\s*([^()]*))?\)/g, (m, d) => d || '0px').replace(/(\d)(dvh|svh|lvh)\b/g, '$1vh')));
  const root = postcss.parse(text), D = (prop, val, imp) => postcss.decl({ prop, value: val, important: !!imp });
  root.walkComments((c) => { c.remove(); });
  root.walkAtRules((r) => {
    if (/keyframes$/.test(r.name)) return;
    if (r.name === 'container' || r.name === 'layer' || r.name === 'property') return void r.remove();
    if (r.name === 'supports') return void (/text-box|display:\s*grid|backdrop|:has|selector/.test(r.params) && !/^\s*not/.test(r.params) ? r.remove() : 0);
    if (r.name === 'media') r.params = r.params.replace(/\(\s*(width|height)\s*(<=|>=|<|>)\s*([\d.]+px)\s*\)/g, (m, a, o, n) => `(${o[0] === '<' ? 'max' : 'min'}-${a}: ${n})`);
  });
  const tail = (s) => s.split(/[\s>+~]+/).pop().replace(/:(hover|active|focus|disabled|checked)\b/g, ''), GT = (H.tails = H.tails || new Set());   // what was a grid somewhere, also in an earlier sheet
  const flex = new Map();   // selector -> its flex direction / wrap / grid, wherever it is said
  const note = (s, k, v) => { const o = flex.get(s) || {}; o[k] = v; flex.set(s, o); };
  root.walkRules((r) => { if (r.parent.type === 'atrule' && /keyframes/.test(r.parent.name)) return; const S = [...new Set(r.selectors.flatMap(sel))]; if (!S.length) return void r.remove(); r.selectors = S; r.walkDecls((d) => { for (const s of S) { if (d.prop === 'flex-direction') note(s, 'dir', d.value); if (d.prop === 'flex-wrap') note(s, 'wrap', d.value); if (d.prop === 'display') { note(s, 'grid', /grid/.test(d.value)); if (/grid/.test(d.value)) GT.add(tail(s)); } if (d.prop === 'grid-template-columns') note(s, 'cols', 1); } }); });
  root.walkDecls((d) => {
    const p = d.prop, v = (d.value = value(d.value)), imp = d.important, rep = (...a) => d.replaceWith(...a.map((x) => D(x[0], x[1], imp))), parts = () => split(v, ' '), r = d.parent, S = r.selectors || [], inf = flex.get(S[S.length - 1]) || {}, grid = inf.grid || S.some((s) => (flex.get(s) || {}).grid);
    const box = (n, f) => { const a = parts(), b = [a[0], a[1] ?? a[0], a[2] ?? a[0], a[3] ?? a[1] ?? a[0]]; rep(...['top', 'right', 'bottom', 'left'].map((q, i) => [f(q), b[i]])); };
    if (p === 'inset') return box(0, (q) => q);
    if (p === 'display') {
      if (/grid/.test(v)) return rep(['display', v === 'inline-grid' ? 'inline-flex' : 'flex'], ['flex-direction', 'column'], ['--iz', '1']);
      if (v === 'contents') return rep(['display', 'block']);
      if (v !== 'none' && S.some((s) => GT.has(tail(s)))) { if (/flex/.test(v) && !r.nodes.some((x) => x.prop === 'flex-direction')) d.after(D('flex-direction', 'row', imp)); d.after(D('--iz', '0', imp)); }
      return;
    }
    if (p === 'grid-template') { const [a, b] = split(v, '/'); return rep(['--izr', a], ...(b ? [['--izc', b]] : [])); }
    if (p === 'grid-template-columns') return rep(['--izc', v]);
    if (p === 'grid-template-rows') return rep(['--izr', v]);
    if (p === 'grid-auto-rows') return rep(['--izar', v]);
    if (p === 'grid-auto-columns') return rep(['--izac', v]);
    if (p === 'grid-auto-flow') return rep(['--izf', v]);
    if (p === 'grid-column') return rep(['--izgc', v]);
    if (p === 'grid-row') return rep(['--izgr', v]);
    if (p === 'grid-column-start' || p === 'grid-row-start') return rep([p === 'grid-row-start' ? '--izgr' : '--izgc', v]);
    if (p === 'place-items' || p === 'place-content') { const [a, b = a] = parts(); return rep(['--izai', a], ['--izji', b], ['justify-content', fx(a)], ['align-items', fx(b)]); }
    if (p === 'place-self') { const [a, b = a] = parts(); return rep(['--izas', a], ['--izjs', b], ['align-self', fx(b)]); }
    if (p === 'justify-items') return rep(['--izji', v], ['align-items', fx(v)]);
    if (p === 'justify-self') return rep(['--izjs', v], ['align-self', fx(v)]);
    if (grid && p === 'align-content') return rep(['--izac', v], ['align-content', fx(v)]);
    if (grid && p === 'align-items') return rep(['--izai', v], ['justify-content', fx(v)]);
    if (grid && p === 'align-content') return rep(['--izac2', v], ['justify-content', fx(v)]);
    if (/^(row-|column-)?gap$|^grid-gap$/.test(p)) {
      const a = parts(), rg = p === 'column-gap' ? null : a[0], cg = p === 'row-gap' ? null : a[1] ?? a[0], out = []; if (rg) out.push(['--izrg', rg]); if (cg) out.push(['--izcg', cg]);
      const col = S.some((s) => /column/.test((flex.get(s) || {}).dir || '')), wrap = S.some((s) => /^wrap/.test((flex.get(s) || {}).wrap || '')), rev = S.some((s) => /reverse/.test((flex.get(s) || {}).dir || ''));
      if (!grid && !S.some((s) => /::?(before|after)$/.test(s))) {
        const c = postcss.rule({ selectors: S.map((s) => (wrap ? s + ' > *' : s + ' > * + *')) });
        if (wrap) { if (cg) c.append(D('margin-right', cg, 1)); if (rg) c.append(D('margin-bottom', rg, 1)); } else if (col ? rg : cg) c.append(D(col ? (rev ? 'margin-bottom' : 'margin-top') : rev ? 'margin-right' : 'margin-left', col ? rg : cg, 1));
        if (c.nodes.length) r.after(c);
      }
      return rep(...out);
    }
    if (p === 'aspect-ratio') return rep(['--ar', v.replace(/auto/g, '').trim() || '1']);
    if ((p === 'width' || p === 'height') && /^«(min|max)\((.+)\)»$/.test(v)) { const m = /^«(min|max)\((.+)\)»$/.exec(v), a = split(m[2]), pc = a.find((x) => /^[\d.]+%$/.test(x)), o = a.find((x) => x !== pc); if (pc && a.length === 2) return m[1] === 'min' ? rep([p, o], ['max-' + p, pc]) : rep([p, pc], ['min-' + p, o]); }
    if ((p === 'margin-left' || p === 'margin-top') && v === 'auto') { d.important = true; return; }
    if (/^(mask|mask-.+|appearance|user-select|backface-visibility|clip-path|box-decoration-break)$/.test(p)) { if (p !== 'mask-composite') d.before(D('-webkit-' + p, v, imp)); return; }
    if (p === 'background-clip' && v === 'text') return void d.before(D('-webkit-background-clip', 'text', imp));
    if (/^(-webkit-)?backdrop-filter$|^(accent-color|text-wrap|text-box.*|overscroll-behavior.*|scrollbar-.*|content-visibility|contain|container.*|interpolate-size)$/.test(p)) return void d.remove();
    if (/^overflow/.test(p) && v === 'clip') d.value = 'hidden';
    if (p === 'rotate') return rep(['transform', `rotate(${v})`]); if (p === 'scale') return rep(['transform', `scale(${v})`]);
    if (/^(top|right|bottom|left)$/.test(p) === false && /^(margin|padding)-(inline|block)$/.test(p)) { const [q, w] = p.split('-'), a = parts(), L = w === 'inline' ? ['left', 'right'] : ['top', 'bottom']; return rep([q + '-' + L[0], a[0]], [q + '-' + L[1], a[1] ?? a[0]]); }
  });
  function fx(v) { return { start: 'flex-start', end: 'flex-end', normal: 'stretch', left: 'flex-start', right: 'flex-end' }[v] || v; }
  root.walkRules((r) => { if (!r.nodes.length) r.remove(); });
  return root.toString().replace(/\s*\n\s*/g, '\n').replace(/\n+/g, '\n');
}
// which elements yerlesim.js has to look at
export function targets(postcss, css) {
  const G = new Set(), A = new Set(); postcss.parse(css).walkRules((r) => { let g = 0, a = 0; r.walkDecls((d) => { if (d.prop === '--iz' && d.value === '1') g = 1; if (d.prop === '--ar') a = 1; }); for (const s of r.selectors) { const b = s.replace(/:(hover|active|focus|disabled|checked)\b/g, ''); if (/::?(before|after)/.test(b)) continue; const last = b.split(/[\s>+~]+/).pop(); if (g) G.add(last); if (a) A.add(last); } });
  return [[...G], [...A]];
}
