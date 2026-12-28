// Ötüken - the weight of a hit (view only; the game's rules never read any of this).
// Shake: the camera trembles for a moment when a building falls, a titan strikes or an engine's shot lands.
// DamageNumbers: how much a blow took, over the one it hit (owner 2026-12-18: "kaç hasar vuruyor ... anlaşılır değil").
// The decaying-trauma shake (summed sines under trauma squared) and the small / medium / large tiers are adapted from the
// game-feel skill of gamedev-skills/awesome-gamedev-agent-skills (Apache-2.0), after Squirrel Eiserloh's GDC 2016 talk.

// how strong each event is, 0..1
export const TIER = { shot: 0.28, titanHit: 0.34, titanFall: 0.85, wall: 0.2 };
export const fallTier = (size) => (size <= 1 ? TIER.wall : Math.min(0.7, 0.32 + size * 0.08));

export class Shake {
  constructor() { this.on = true; this.trauma = 0; this.t = 0; this.x = 0; this.y = 0; }
  // the strongest event of the moment counts (they do not add up: a long siege must not shake without end)
  // d: how far from what the camera looks at, dist: the camera's distance
  hit(amount, d = 0, dist = 30) {
    if (!this.on) return;
    const a = amount * Math.max(0, 1 - d / Math.max(12, dist * 1.1));
    if (a > this.trauma) this.trauma = Math.min(1, a);
  }
  update(dt) {
    if (!(this.trauma > 0)) { this.x = this.y = 0; return false; }
    this.trauma = Math.max(0, this.trauma - 1.5 * dt);
    this.t += dt * 26;
    const k = this.trauma * this.trauma;
    this.x = Math.sin(this.t * 1.7) * k; this.y = Math.sin(this.t * 2.3 + 1) * k;
    return k > 0;
  }
  // draws one frame with the camera moved, then puts it back: a click is always picked with the camera at rest
  draw(camera, dist, render) {
    if (!this.on || !(this.trauma > 0)) { render(); return; }
    const p = camera.position, e = camera.matrixWorld.elements, a = 0.016 * dist, sx = this.x * a, sy = this.y * a, x = p.x, y = p.y, z = p.z;
    p.set(x + e[0] * sx + e[4] * sy, y + e[1] * sx + e[5] * sy, z + e[2] * sx + e[6] * sy);
    try { render(); } finally { p.set(x, y, z); camera.updateMatrixWorld(); }
  }
  clear() { this.trauma = this.x = this.y = 0; }
}

const MAX = 20;        // numbers on screen at most: a great battle stays readable
const LIFE = 0.95;     // seconds a number lives
const MERGE = 0.45;    // blows on the same target within this time are one number
const FAR = 52;        // camera farther than this: no numbers, the units are too small to tell them apart

export class DamageNumbers {
  constructor(camera) { this.camera = camera; this.on = true; this.root = null; this.free = []; this.live = []; }
  _ensure() {
    if (this.root || typeof document === 'undefined') return !!this.root;
    this.root = document.createElement('div'); this.root.className = 'floaters';
    document.body.appendChild(this.root);
    for (let i = 0; i < MAX; i++) {
      const node = document.createElement('div'); this.root.appendChild(node);
      this.free.push({ node, id: 0, x: 0, y: 0, z: 0, t: 0, sum: 0, shown: false, side: 0, op: -1 });
    }
    return true;
  }
  // mine: the hit one is the viewer's own (red), else a foe (gold)
  add(id, x, y, z, dmg, mine, dist, vec) {
    if (!this.on || !(dmg > 0) || dist > FAR) return;
    for (const f of this.live) if (f.id === id && f.t < MERGE) { f.sum += dmg; f.node.textContent = this._txt(f.sum); return; }
    const v = vec.set(x, y, z).project(this.camera);
    if (v.z < -1 || v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1 || !this._ensure()) return;
    const f = this.free.pop(); if (!f) return;   // (all in use: this blow goes without one)
    f.id = id; f.x = x; f.y = y; f.z = z; f.t = 0; f.sum = dmg; f.side = this.live.length % 3 - 1; f.op = -1;
    f.node.className = 'dmgnum' + (mine ? ' mine' : ''); f.node.textContent = this._txt(dmg);
    this.live.push(f);
  }
  _txt(n) { return String(Math.max(1, Math.round(n))); }
  update(dt, vec) {
    if (!this.live.length) return;
    const w = window.innerWidth, h = window.innerHeight;
    const uzS = document.documentElement.style.getPropertyValue('--uiz');
    const uz = uzS === this._uzS ? this._uz : (this._uzS = uzS, this._uz = parseFloat(uzS) || 1);
    for (let i = this.live.length - 1; i >= 0; i--) {
      const f = this.live[i]; f.t += dt;
      const v = f.t < LIFE && this.on ? vec.set(f.x, f.y, f.z).project(this.camera) : null;
      if (!v) { this._hide(f); this.live.splice(i, 1); this.free.push(f); continue; }
      if (v.z < -1 || v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) { this._hide(f); continue; }
      const k = f.t / LIFE, o = 1 - (1 - k) * (1 - k), big = 1 + Math.min(0.6, f.sum / 250), s = (k < 0.15 ? 1.3 - 2 * k : 1) * big * uz;
      if (!f.shown) { f.shown = true; f.node.style.display = 'block'; }
      f.node.style.transform = `translate3d(${((v.x * 0.5 + 0.5) * w + f.side * 12 * o).toFixed(1)}px,${((-v.y * 0.5 + 0.5) * h - 30 * o).toFixed(1)}px,0) translate(-50%,-100%) scale(${s.toFixed(3)})`;
      const op = k > 0.6 ? Math.round((1 - (k - 0.6) / 0.4) * 100) : 100;
      if (op !== f.op) { f.op = op; f.node.style.opacity = (op * 0.01).toFixed(2); }
    }
  }
  _hide(f) { if (f.shown) { f.shown = false; f.node.style.display = 'none'; } }
  clear() { for (const f of this.live) { this._hide(f); this.free.push(f); } this.live.length = 0; }
}
