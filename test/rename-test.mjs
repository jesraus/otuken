// Nothing of the open-source game this one grew out of may be left by name, neither in plain text nor hidden in base64, in any file or
// file name (owner 2026-12-25: "hiç bir şey kalmamalı"). The name itself is not written here either: only its hash.
// One line is let through: the credit the licence of the building models asks for (assets/LICENSE.md, CC BY-NC-SA 4.0); no player sees it.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const HASH = '45da159b1cb09711397b625b12df21b1cf42d7a5cfc5b93af4a8248002242294', N = 5, seen = new Map();
const is = (w) => { let r = seen.get(w); if (r === undefined) seen.set(w, r = crypto.createHash('sha256').update(w).digest('hex') === HASH); return r; };
const has = (text) => { for (const w of new Set(text.toLowerCase().match(/[a-z]{5,40}/g) || [])) for (let i = 0; i + N <= w.length; i++) if (is(w.slice(i, i + N))) return true; return false; };
const hidden = (text) => { for (const m of new Set(text.match(/['"`][A-Za-z0-9+/]{6,24}={0,2}['"`]/g) || [])) if (has(Buffer.from(m.slice(1, -1), 'base64').toString('latin1'))) return true; return false; };
const found = [];
(function walk(d) {
  for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) {
    const p = d ? d + '/' + e.name : e.name;
    if (has(e.name)) found.push(p);
    if (e.isDirectory()) { if (!['.git', 'node_modules', 'map-previews'].includes(e.name)) walk(p); continue; }
    if (/\.(js|mjs|css|html|md|json|yaml|bat|svg|txt|webmanifest|py|sh)$/.test(e.name)) { let s = fs.readFileSync(path.join(root, p), 'utf8'); if (p === 'assets/LICENSE.md') s = s.split('\n').filter((l) => !(l.startsWith('| `assets/models/0/` to') && l.includes('CC BY-NC-SA'))).join('\n'); if (has(s) || hidden(s)) found.push(p); }
  }
})('');
const good = has('x' + Buffer.from('6165', 'hex').toString() + Buffer.from('76756d', 'hex') + 'x');
console.log(found.length ? 'FAIL the old name is in: ' + found.join(', ') : 'ok   the old name is nowhere');
console.log(good ? 'ok   the search finds it when it is there' : 'FAIL the search does not work');
process.exit(found.length || !good ? 1 : 0);
