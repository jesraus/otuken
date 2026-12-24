// The old browsers' bundle (eski/oyun.js, tools/build-eski.mjs) is made from today's sources, and speaks no newer JavaScript than Chrome 49
// (Windows XP's last one) understands. Run: node test/eski-test.mjs
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'); let bad = 0;
const ok = (c, t) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if (!c) bad++; };
const H = crypto.createHash('sha256'), rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).forEach((f) => { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else H.update(rel(p)).update(fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n')); });
walk(path.join(ROOT, 'src')); walk(path.join(ROOT, 'tools/eski')); H.update(fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8').replace(/\r\n/g, '\n'));
ok(fs.readFileSync(path.join(ROOT, 'eski/kaynak.txt'), 'utf8').trim() === H.digest('hex'), 'eski/oyun.js is built from the current sources (else: node tools/build-eski.mjs)');
for (const f of ['eski/oyun.js', 'eski/harita.js']) {
  const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
  ok(!/\basync\s+function|\basync\s*\(|\?\?=?|\?\.[a-zA-Z_$[(]/.test(s.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""').replace(/`(?:[^`\\]|\\.)*`/g, '``')), f + ': no async function, ?. or ??');
}
const page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
for (const [, s] of page.matchAll(/<script>([\s\S]*?)<\/script>/g)) ok(!/\bimport\s*\(|\basync\b|\?\?|\?\.[a-z]/.test(s), 'index.html: an inline script an old browser can read (' + s.trim().slice(0, 40).replace(/\s+/g, ' ') + '…)');
process.exit(bad ? 1 : 0);
