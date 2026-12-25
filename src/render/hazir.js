// Ötüken - no frozen frame when something is drawn for the first time (owner 2026-12-24: "oyunun en büyük problemi kasıyor"). A graphics
// program that is not built yet used to be built in the middle of the frame that needed it: 50-350 ms each on an integrated chip, for the
// first titan, the first fountain, the first burning roof. Now such a thing is left out of the picture, its program is built by the driver
// in the background, and it appears as soon as that is done. What a match starts with is ready before the loading screen opens.
const FLAGS = (o, m) => (o.isInstancedMesh ? 1 : 0) + (o.instanceColor ? 2 : 0) + (o.isSkinnedMesh ? 4 : 0) + m.side * 8 + (o.receiveShadow ? 32 : 0) + (m.isMeshDepthMaterial ? 64 : 0);
// The recipe of a program: two materials with the same one share it, so only the first has to wait. (2026-12-25: every new building waited for
// its own materials, and until then only its shadow stood on the ground)
const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'lightMap', 'envMap', 'gradientMap', 'specularMap'];
const VALS = ['type', 'transparent', 'vertexColors', 'flatShading', 'fog', 'toneMapped', 'dithering', 'premultipliedAlpha', 'alphaToCoverage', 'alphaHash', 'wireframe', 'combine', 'normalMapType', 'depthPacking', 'sizeAttenuation', 'forceSinglePass', 'precision', 'blending'];
const recipe = (m, o, f) => {
  let s = f + '|' + (m.alphaTest > 0) + (m.clearcoat > 0) + (m.sheen > 0) + (m.transmission > 0);
  for (const k of VALS) s += '|' + m[k];
  for (const k of MAPS) { const t = m[k]; s += t ? '|' + t.channel + t.colorSpace + t.mapping : '|'; }
  const g = o.geometry; if (g) s += '|' + Object.keys(g.attributes).sort() + (g.attributes.color ? g.attributes.color.itemSize : '') + Object.keys(g.morphAttributes || {});
  if (m.defines) s += JSON.stringify(m.defines);
  return s + (m.isShaderMaterial ? m.vertexShader + m.fragmentShader : m.customProgramCacheKey());
};
export class ReadyPrograms {
  constructor(r) {
    this.r = r; this.known = new WeakMap(); this.queue = []; this.wait = []; this.made = new Set(); this.on = true; this.most = 2;
    this.on = !!(r.extensions && r.extensions.has('KHR_parallel_shader_compile'));
  }
  // may this be drawn now? (false: it is being made ready)
  ok(m, o) {
    if (!this.on || m.isMeshDepthMaterial || m.isMeshDistanceMaterial || m.userData.now) return true;
    let k = this.known.get(m); if (!k) this.known.set(m, k = {});
    const f = FLAGS(o, m), s = k[f];
    if (s === 2) return true;
    if (s === undefined) {
      const c = recipe(m, o, f); if (this.made.has(c)) { k[f] = 2; return true; }
      k[f] = 1; this.queue.push({ m, o, k, f, c });
    }
    return false;
  }
  get busy() { return this.queue.length + this.wait.length; }
  // after the picture is drawn: start new ones (paced in play), look which are done
  step(scene, camera, all) {
    const r = this.r;
    if (this.wait.length) {
      const now = performance.now();
      this.wait = this.wait.filter((q) => { const done = !q.p || now - q.t > 2000 || q.p.isReady(); if (done) { q.k[q.f] = 2; if (q.p) this.made.add(q.c); } return !done; });
    }
    const maxStart = all ? 1e9 : (this.queue.length > 6 ? 3 : this.most);
    for (let n = maxStart; n > 0 && this.queue.length; n--) {
      const q = this.queue.shift(), one = Object.create(q.o, { material: { value: q.m } });
      try { r.compile({ traverseVisible() {}, traverse(fn) { fn(one); } }, camera, scene); q.p = r.properties.get(q.m).currentProgram; } catch (err) { q.p = null; }
      q.o = null; q.t = performance.now(); this.wait.push(q);
    }
    this.calm = this.busy ? 0 : (this.calm | 0) + 1;      // (pictures drawn since the last thing was missing)
  }
  lost() { this.known = new WeakMap(); this.made.clear(); this.queue.length = this.wait.length = 0; }
}
