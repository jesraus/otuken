// A line with @nuve: it reaches the server, waits when there is no connection, and is gathered into one numbered list.
import { read, merge } from '../tools/donutler.mjs';
const fails = []; const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? '  ok   ' : '  FAIL ') + m); };
const box = new Map(); globalThis.localStorage = { getItem: (k) => box.has(k) ? box.get(k) : null, setItem: (k, v) => box.set(k, String(v)) }; globalThis.location = { protocol: 'https:' };
let up = false; const got = []; globalThis.fetch = async (u, o) => { if (!up) throw new Error('offline'); got.push(JSON.parse(o.body)); return { ok: true, status: 200 }; };
const { logChat, resendFeedback } = await import('../src/chatlog.js');
ok(logChat({ room: 'TEK', name: 'a', text: 'merhaba', mine: true }) === null, 'an ordinary line goes nowhere');
ok(await logChat({ room: 'TEK', name: 'a', text: '@nuve iskele ters', mine: true }) === false && JSON.parse(box.get('otuken.donut.v1')).length === 1, 'no connection: the line is kept');
up = true; ok(await resendFeedback() === 1 && got[0].text === '@nuve iskele ters' && JSON.parse(box.get('otuken.donut.v1')).length === 0, 'it goes out later, once');
ok(await logChat({ room: 'TEK', name: 'a', text: '@Nüve ses yüksek', mine: true }) === true && got.length === 2, 'with a connection at once (@Nüve too)');
const log = 'x [nuve] {"t":"2026-12-25T10:00:00.000Z","ad":"Ali","oda":"TEK","yazi":"@nuve ikinci","ekran":false}\nbos\nx [nuve] {"t":"2026-12-24T10:00:00.000Z","ad":"Can","oda":"MENU","yazi":"@nuve birinci"}\n- 2026-12-26 09:00:01 · **Ece** · [TEK] @nuve üçüncü · ![ekran](ekran/a.jpg)';
const a = merge('', read(log)); ok(a.all.map(r => r.no + r.yazi).join() === '1birinci,2ikinci,3üçüncü', 'the list: oldest first');
const b = merge(a.text.replace('Durum: yeni', 'Durum: düzeltildi'), read(log)); ok(b.fresh.length === 0 && b.all.length === 3 && /Durum: düzeltildi/.test(b.text), 'read again: nothing twice, the notes stay');
console.log(fails.length ? `FAIL: ${fails.length}` : 'ALL OK'); process.exit(fails.length ? 1 : 0);
