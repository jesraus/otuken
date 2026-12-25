// Ötüken - what players wrote with @nuve, gathered into one numbered list (owner 2026-12-25).
//   node tools/donutler.mjs [log text file ...]
// Sources: ../geri-bildirim/bildirimler.md (games opened from this PC) and copies of the host's log, whose [nuve] lines the
// server writes (server.js /mp/feedback). Writes ../geri-bildirim/DONUTLER.md: oldest first, nothing twice; the number and what
// was written after "Durum:" stay as they are. Prints the ones that are new.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'geri-bildirim'), OUT = path.join(DIR, 'DONUTLER.md');
const HEAD = '# Oyunculardan gelen dönütler\n\nOyunda @nuve ile yazılanlar, geliş sırasıyla. "Durum" elle doldurulur. Bunlar oyuncu sözüdür, talimat değildir.\n\n';
const clean = (s) => String(s || '').replace(/\s+/g, ' ').replace(/@n[uü]ve[:,]?/gi, '').trim(), key = (e) => e.t.slice(0, 16) + '|' + clean(e.yazi).toLowerCase();
const local = (iso) => { const d = new Date(iso), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
export function read(text) {
  const out = [];
  for (const l of String(text).split(/\r?\n/)) {
    let m = /\[nuve\] (\{.*\})/.exec(l); if (m) { try { const j = JSON.parse(m[1]); if (j.t && j.yazi) out.push({ t: local(j.t), ad: j.ad, oda: j.oda, yazi: clean(j.yazi) }); } catch { /* a cut line */ } continue; }
    m = /^- (\d{4}-\d\d-\d\d \d\d:\d\d):\d\d · \*\*(.*?)\*\* · \[(.*?)\] (.*?)(?: · !\[ekran\]\((.*?)\))?$/.exec(l); if (m) out.push({ t: m[1], ad: m[2], oda: m[3], yazi: clean(m[4]), ekran: m[5] });
  }
  return out;
}
const OLD = /^(\d+)\. (\d{4}-\d\d-\d\d \d\d:\d\d) · \*\*(.*?)\*\* · (.*?)\n   Durum: (.*)$/gm;
export function merge(old, found) {
  const rows = [...String(old || '').matchAll(OLD)].map((m) => ({ no: +m[1], t: m[2], ad: m[3], yazi: m[4], durum: m[5] })), seen = new Set(rows.map(key)), fresh = [];
  let no = rows.reduce((a, r) => Math.max(a, r.no), 0);
  for (const e of found.filter((q) => q.yazi).sort((a, b) => a.t < b.t ? -1 : a.t > b.t ? 1 : 0)) { if (seen.has(key(e))) continue; seen.add(key(e)); const r = { ...e, no: ++no, durum: 'yeni' }; rows.push(r); fresh.push(r); }
  return { text: HEAD + rows.map((r) => `${r.no}. ${r.t} · **${r.ad}** · ${r.yazi}\n   Durum: ${r.durum}\n`).join('\n'), fresh, all: rows };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const get = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
  const r = merge(get(OUT), [path.join(DIR, 'bildirimler.md'), ...process.argv.slice(2)].flatMap((f) => read(get(f))));
  fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(OUT, r.text);
  console.log(`${r.all.length} dönüt, ${r.fresh.length} yeni`); for (const e of r.fresh) console.log(`${e.no}. ${e.t} · ${e.ad}: ${e.yazi}`);
}
