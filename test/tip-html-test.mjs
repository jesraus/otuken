// Ötüken - a tooltip's desc is plain text: _showTip escapes it, so markup put there is shown to the player as code
// (owner 2026-12-20: "<div class="scs tip"><span class="sc">" on the Bozkurt Okçusu's tip). Numbers and tables go in
// extraHtml. This reads the source: every desc given to a tip, up to the end of its expression, must carry no tags.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'ui');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
// the expression after "desc:", up to the comma or closing brace that ends it (strings, templates and brackets skipped)
export function exprAt(s, i) {
  const st = []; const i0 = i;
  for (; i < s.length; i++) {
    const c = s[i], top = st[st.length - 1];
    if (top === "'" || top === '"') { if (c === '\\') i++; else if (c === top) st.pop(); continue; }
    if (top === '`') { if (c === '\\') i++; else if (c === '`') st.pop(); else if (c === '$' && s[i + 1] === '{') { st.push('{'); i++; } continue; }
    if (c === "'" || c === '"' || c === '`') { st.push(c); continue; }
    if (c === '(' || c === '[' || c === '{') { st.push(c); continue; }
    if (c === ')' || c === ']' || c === '}') { if (!st.length) break; st.pop(); continue; }
    if (c === ',' && !st.length) break;
  }
  return s.slice(i0, i);
}
const TAG = /<\/?(div|span|b|i|em|small|br|p|table|tr|td|ul|li|kbd)\b[^>]*>/i, HTML_FN = /\b_\w*(Html|StatCells)\(/;
const bad = (e) => TAG.test(e) || HTML_FN.test(e);
ok(bad(exprAt("(tr(u.desc) || '') + `<div class=\"scs tip\">${this._unitStatCells(uid, 1)}</div>`, check: 1", 0)), 'the check finds the mistake it is for');
ok(!bad(exprAt("tr(u.desc) || '', extraHtml: this._unitTipHtml(uid, 1)", 0)), 'a plain desc beside an extraHtml table passes');
const ui = fs.readFileSync(path.join(dir, 'ui.js'), 'utf8');
ok(/\$\{keepIcons\(esc\(s\.desc\)\)\}/.test(ui), '_showTip still escapes desc (markup from names or chat never runs)');
let n = 0; const found = [];
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js'))) {
  const s = fs.readFileSync(path.join(dir, f), 'utf8');
  for (const m of s.matchAll(/\bdesc:\s*/g)) { n++; const e = exprAt(s, m.index + m[0].length); if (bad(e)) found.push(f + ':' + s.slice(0, m.index).split('\n').length + ' ' + e.slice(0, 80)); }
}
ok(n > 10 && !found.length, `no markup in any of the ${n} tip texts` + (found.length ? ': ' + found.join(' | ') : ''));
console.log(fails ? `\n${fails} FAILED` : '\nALL OK'); process.exit(fails ? 1 : 0);
