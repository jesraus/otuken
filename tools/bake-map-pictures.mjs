// Ötüken - paints the small maps of the "Yeni Oyun" screen (tools/map-relief.js, a heavy shader) once, here, into
// assets/map-previews/<type>-<enemies>-<climate>.webp. (2026-12-25, owner: "kraken denizine tıklayınca kasmalar çok oluyor": the page
// used to paint them itself, and building that shader stopped the browser for up to 15 s at the first map that was picked.)
// Run after bake-map-previews.mjs, with the game's server running:  node tools/bake-map-pictures.mjs [http://localhost:5188] [chrome.exe]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PREVIEW_TYPES } from '../src/ui/map-preview-data.js';

const SIDE = 384, QUALITY = .8;
const base = process.argv[2] || 'http://localhost:5188', exe = process.argv[3] || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out = fileURLToPath(new URL('../assets/map-previews/', import.meta.url)), relief = fs.readFileSync(new URL('./map-relief.js', import.meta.url), 'utf8');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harita-')), port = 9800 + (process.pid % 150), sleep = (t) => new Promise((r) => setTimeout(r, t));
const ch = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + dir, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
let ws;
for (let i = 0; i < 60 && !ws; i++) { await sleep(250); try { ws = new WebSocket((await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page').webSocketDebuggerUrl); } catch { /* not yet */ } }
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const wait = new Map();
ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } });
const cmd = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const run = async (js) => { const r = (await cmd('Runtime.evaluate', { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
let n = 0, bytes = 0;
try {
  await cmd('Page.enable'); await cmd('Page.navigate', { url: base + '/?test&cdn=0' }); await sleep(4000);
  const climates = await run(`window.CL = (await import('/src/render/renderer.js')).CLIMATES; window.RL = await import(URL.createObjectURL(new Blob([${JSON.stringify(relief)}], { type: 'text/javascript' }))); return Object.keys(CL)`);
  for (const type of PREVIEW_TYPES) for (const e of [1, 2, 3]) {
    const pics = await run(`const B = (await (await fetch('/assets/map-previews/${type}.json')).json())[${e}];
      const bin = Uint8Array.from(atob(B.px), (c) => c.charCodeAt(0)), bytes = new Uint8Array(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()), o = {};
      for (const k in CL) { const c = RL.paintRelief({ N: B.N, bytes }, CL[k]), s = document.createElement('canvas'); s.width = s.height = ${SIDE}; const x = s.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, ${SIDE}, ${SIDE}); o[k] = s.toDataURL('image/webp', ${QUALITY}).split(',')[1]; }
      return o;`);
    for (const k of climates) { const b = Buffer.from(pics[k], 'base64'); fs.writeFileSync(`${out}${type}-${e}-${k}.webp`, b); n++; bytes += b.length; }
    process.stdout.write('.');
  }
  console.log(` ${n} pictures, ${(bytes / 1048576).toFixed(1)} MB`);
} finally { ws.close(); ch.kill(); await sleep(500); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* left to the system */ } }
