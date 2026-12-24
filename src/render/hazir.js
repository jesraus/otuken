// Ötüken - no frozen frame when something is drawn for the first time (owner 2026-12-24: "oyunun en büyük problemi kasıyor"). A graphics
// program that is not built yet used to be built in the middle of the frame that needed it: 50-350 ms each on an integrated chip, for the
// first titan, the first fountain, the first burning roof. Now such a thing is left out of the picture, its program is built by the driver
// in the background, and it appears as soon as that is done. What a match starts with is ready before the loading screen opens.
const FLAGS = (o, m) => (o.isInstancedMesh ? 1 : 0) + (o.instanceColor ? 2 : 0) + (o.isSkinnedMesh ? 4 : 0) + m.side * 8 + (o.receiveShadow ? 32 : 0) + (m.isMeshDepthMaterial ? 64 : 0);
export class ReadyPrograms {
  constructor(r) {
    this.r = r; this.known = new WeakMap(); this.queue = []; this.wait = []; this.on = true; this.most = 2;
    this.on = !!(r.extensions && r.extensions.has('KHR_parallel_shader_compile'));
  }
  // may this be drawn now? (false: it is being made ready)
  ok(m, o) {
    if (!this.on || m.isMeshDepthMaterial || m.isMeshDistanceMaterial || m.userData.now) return true;
    let k = this.known.get(m); if (!k) this.known.set(m, k = {});
    const f = FLAGS(o, m), s = k[f];
    if (s === 2) return true;
    if (s === undefined) { k[f] = 1; this.queue.push({ m, o, k, f }); }
    return false;
  }
  get busy() { return this.queue.length + this.wait.length; }
  // after the picture is drawn: start new ones (paced in play), look which are done
  step(scene, camera, all) {
    const r = this.r;
    if (this.wait.length) {
      const now = performance.now();
      this.wait = this.wait.filter((q) => { const done = !q.p || now - q.t > 2000 || q.p.isReady(); if (done) q.k[q.f] = 2; return !done; });
    }
    const maxStart = all ? 1e9 : (this.queue.length > 6 ? 3 : this.most);
    for (let n = maxStart; n > 0 && this.queue.length; n--) {
      const q = this.queue.shift(), one = Object.create(q.o, { material: { value: q.m } });
      try { r.compile({ traverseVisible() {}, traverse(fn) { fn(one); } }, camera, scene); q.p = r.properties.get(q.m).currentProgram; } catch (err) { q.p = null; }
      q.o = null; q.t = performance.now(); this.wait.push(q);
    }
    this.calm = this.busy ? 0 : (this.calm | 0) + 1;      // (pictures drawn since the last thing was missing)
  }
  lost() { this.known = new WeakMap(); this.queue.length = this.wait.length = 0; }
}
