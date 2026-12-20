// Ötüken - the weight of a hit (src/render/feel.js): the camera always comes back to rest, a click is never picked with a
// shaken camera, the numbers add up and stay few. Run: node test/feel-test.mjs
import fs from 'node:fs';
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) bad++; };
const mkNode = () => ({ style: {}, className: '', textContent: '', kids: [], appendChild(n) { this.kids.push(n); } });
globalThis.window = { innerWidth: 1000, innerHeight: 600 };
globalThis.document = { createElement: mkNode, body: mkNode(), documentElement: { style: { getPropertyValue: () => '' } } };
const { Shake, DamageNumbers, TIER, fallTier } = await import('../src/render/feel.js');

const mkCam = () => ({ position: { x: 3, y: 20, z: 7, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }, matrixWorld: { elements: [1, 0, 0, 0, 0, .7, -.7, 0, 0, .7, .7, 0, 0, 0, 0, 1] }, n: 0, updateMatrixWorld() { this.n++; } });
{
  const s = new Shake(), cam = mkCam(); let drawn = 0, moved = 0, worst = 0;
  s.hit(1, 0, 30);
  for (let i = 0; i < 60; i++) {
    s.update(1 / 60);
    s.draw(cam, 30, () => { drawn++; const d = Math.hypot(cam.position.x - 3, cam.position.y - 20, cam.position.z - 7); if (d > 0) moved++; worst = Math.max(worst, d); });
    if (cam.position.x !== 3 || cam.position.y !== 20 || cam.position.z !== 7) { ok(false, 'the camera is at rest between frames'); break; }
  }
  ok(drawn === 60 && moved > 20, 'the strongest shake moves ' + moved + ' of 60 drawn frames, the camera is at rest after each');
  ok(worst < 0.75, 'it stays small: ' + worst.toFixed(2) + ' tiles at most from 30 away');
  ok(s.trauma === 0 && s.x === 0 && s.y === 0, 'over within a second');
  s.hit(1, 0, 30); s.update(.016); try { s.draw(cam, 30, () => { throw new Error('gl'); }); } catch { /* passed on */ }
  ok(cam.position.x === 3 && cam.position.y === 20, 'back at rest even when the drawing throws');
  s.clear(); for (let i = 0; i < 50; i++) s.hit(TIER.shot, 0, 30);
  ok(s.trauma <= TIER.shot, 'fifty shots at once shake like one');
  s.clear(); s.hit(1, 100, 30); ok(s.trauma === 0, 'far away: nothing');
  s.on = false; s.hit(1, 0, 30); ok(s.trauma === 0, 'switched off: nothing');
  ok(fallTier(1) < fallTier(3) && fallTier(3) < fallTier(5) && fallTier(9) < TIER.titanFall, 'a wall < a house < a castle < a titan');
}
{
  const d = new DamageNumbers({}), vec = { x: 0, y: 0, z: 0, set() { return this; }, project() { return this; } };
  d.add(5, 0, 0, 0, 4, false, 30, vec); d.add(5, 0, 0, 0, 6.4, false, 30, vec);
  ok(d.live.length === 1 && d.live[0].node.textContent === '10', 'two quick blows on one target: one number, 10');
  d.add(6, 0, 0, 0, 3, true, 30, vec); ok(/mine/.test(d.live[1].node.className), 'the own losses are marked');
  for (let i = 0; i < 300; i++) d.add(100 + i, 0, 0, 0, 5, false, 30, vec);
  ok(d.live.length === 20, 'a great battle: 20 numbers at most');
  for (let i = 0; i < 40; i++) d.update(1 / 30, vec);
  ok(d.live.length === 0 && d.free.length === 20, 'all gone after a second, all reused');
  d.add(1, 0, 0, 0, 5, false, 80, vec); ok(d.live.length === 0, 'zoomed far out: none');
  d.on = false; d.add(1, 0, 0, 0, 5, false, 30, vec); ok(d.live.length === 0, 'switched off: none');
}
ok(!/feel\.js/.test(fs.readFileSync(new URL('../src/sim/game.js', import.meta.url), 'utf8') + fs.readFileSync(new URL('../src/sim/ai.js', import.meta.url), 'utf8')), 'the simulation does not know of it');
console.log(bad ? '\nFAILED ' + bad : '\nALL OK'); process.exit(bad ? 1 : 0);
