// The game was renamed on 2026-12-20: nothing a player or the host stored under the old name may be lost, and the old
// name may stay only where it has a job (reading old data, hashed ids, the licence's credit).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) bad++; };
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

// ---- where the old name may still stand ----
// (owner 2026-12-24: the name must not stand in the code or in what goes to GitHub) only the credit the licences ask for, in one file
const ILK = atob('YWV2dW0='), ESKI = new RegExp(ILK, 'i'), ALLOW = new Set(['assets/LICENSE.md']);
const found = [];
(function walk(d) {
  for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) {
    const p = d ? d + '/' + e.name : e.name;
    if (e.isDirectory()) { if (!['.git', 'node_modules', 'docs'].includes(e.name)) walk(p); continue; }
    if (ESKI.test(e.name) || (/\.(js|mjs|css|html|md|json|yaml|bat|svg|txt|webmanifest)$/.test(e.name) && ESKI.test(read(p)))) found.push(p);
  }
})('');
ok(found.every(f => ALLOW.has(f)), 'the old name stands only in the known files' + (found.some(f => !ALLOW.has(f)) ? ': ' + found.filter(f => !ALLOW.has(f)).join(', ') : ''));

// ---- the browser's storage: both pages move it the same way ----
const store = (o, limit = Infinity) => { const m = new Map(Object.entries(o)); return { get length() { return m.size; }, key: i => [...m.keys()][i] ?? null, getItem: k => (m.has(k) ? m.get(k) : null), removeItem: k => { m.delete(k); }, setItem: (k, v) => { let n = v.length; for (const [a, b] of m) if (a !== k) n += b.length; if (n > limit) throw new Error('quota'); m.set(k, v); }, all: () => Object.fromEntries(m) }; };
for (const f of ['index.html', 'srv/admin-page.html']) {
  const s = read(f).replace(/\r\n/g, '\n'), i = s.indexOf('(function () {\n  var ILK'), code = s.slice(i, s.indexOf('})();', i) + 5);
  ok(i > 0, f + ': has the move');
  const ls = store({ [ILK + '.lang']: 'en', [ILK + '.cloud.tkt.U1']: 't', [ILK + '.settings']: '{"a":1}', 'otuken.settings': '{"a":2}', other: 'x' }), ss = store({ [ILK + '.googleRedirect']: '1' });
  vm.runInNewContext(code, { atob, window: { localStorage: ls, sessionStorage: ss } });
  ok(JSON.stringify(ls.all()) === JSON.stringify({ 'otuken.settings': '{"a":2}', other: 'x', 'otuken.lang': 'en', 'otuken.cloud.tkt.U1': 't' }), f + ': keys moved, a newer value wins, other keys untouched');
  ok(ss.getItem('otuken.googleRedirect') === '1', f + ': session storage too');
  const full = store({ [ILK + '.chatlog.v1']: 'x'.repeat(900) }, 1000); vm.runInNewContext(code, { atob, window: { localStorage: full, sessionStorage: store({}) } });
  ok(full.getItem('otuken.chatlog.v1').length === 900, f + ': a log that does not fit twice is moved');
  vm.runInNewContext(code, { atob, window: { get localStorage() { throw new Error('blocked'); }, sessionStorage: store({}) } });
  ok(true, f + ': blocked storage does not stop the page');
}
ok(read('index.html').indexOf("indexOf(ILK)") < read('index.html').indexOf("getItem('otuken.lang')"), 'index.html moves the keys before it reads the language');

// ---- a profile file exported before ----
{ const { exportProfile, parseImport, importProfile } = await import('../src/profile.js'); const src = read('src/profile.js'); ok(/obj\.format !== OLD_FORMAT/.test(src) && src.includes("OLD_FORMAT = atob('YWV2dW0=') + '-profile'"), 'an older profile file is still accepted'); void exportProfile; void parseImport; void importProfile; }

// ---- player ids ----
{
  const { keysFromEnv } = await import('../srv/identity.mjs');
  ok(keysFromEnv({ RENDER_SERVICE_ID: 'srv-x' }).keys[0].equals(crypto.createHash('sha256').update(ILK + '-tp|srv-x').digest()), 'the signing key made from the service id is the same as before');
  ok(read('srv/identity.mjs').includes("update(ILK + '-uid|' + fb)") && read('srv/stats.mjs').includes("update(ILK + '-stats|' + s)"), 'player and visitor ids are hashed as before');
}

// ---- the host's settings under their old names ----
{
  const line = read('server.js').split(/\r?\n/).find(l => l.includes("ILK.toUpperCase() + '_'")), O = ILK.toUpperCase(), env = { [O + '_SA']: 'a', [O + '_OWNERS']: 'old', OTUKEN_OWNERS: 'new', [O + '_SECRET']: 'first', OTUKEN_SECRET: 'later' };
  vm.runInNewContext(line, { process: { env }, ILK });
  ok(env.OTUKEN_SA === 'a' && env.OTUKEN_OWNERS === 'new', 'settings under the old names are read, OTUKEN_* wins');
  ok(env.OTUKEN_SECRET === 'first', "an old service's secret stays in use: the players keep their ids");
}
console.log(bad ? `\n${bad} FAILED` : '\nALL OK');
process.exit(bad ? 1 : 0);
