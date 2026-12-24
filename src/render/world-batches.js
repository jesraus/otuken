import * as THREE from 'three';

// Trees and decor use identity world transforms. Keep the editable chunks as
// the source of truth, but issue one instanced draw per geometry in each pass.
// In particular, the sun and camera often see quite different sets of chunks.
class Draw {
  constructor(parent, shadow, depths) {
    this.parent = parent;
    this.shadow = shadow;
    this.depths = depths;
    this.sources = [];
    this.versions = [];
    this.n = this.used = 0;
    this.mesh = null;
  }
  add(src) {
    const i = this.used++, v = this.versions;
    const matrix = src.instanceMatrix.version, color = this.shadow ? 0 : src.instanceColor?.version;
    if (this.sources[i] !== src || v[3*i] !== matrix || v[3*i+1] !== color || v[3*i+2] !== src.count) {
      this.sources[i] = src;
      v[3*i] = matrix; v[3*i+1] = color; v[3*i+2] = src.count;
      this.dirty = true;
    }
    this.n += src.count;
  }
  flush() {
    const n = this.n, list = this.sources;
    if (this.used !== list.length) { list.length = this.used; this.dirty = true; }
    this.n = this.used = 0;
    let m = this.mesh;
    if (!n) { if (m) m.visible = false; return; }
    const first = list[0];
    if (!m || m.instanceMatrix.count < n) {
      if (m) { this.parent.remove(m); m.dispose(); }
      const cap = 2 ** Math.ceil(Math.log2(n));
      this.mesh = m = new THREE.InstancedMesh(first.geometry, first.material, cap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (!this.shadow && first.instanceColor) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
      m.matrixAutoUpdate = m.matrixWorldAutoUpdate = m.frustumCulled = false;
      m.boundingSphere = new THREE.Sphere();
      m.castShadow = this.shadow;
      m.receiveShadow = !this.shadow && first.receiveShadow;
      if (this.shadow) {
        // Depth-only pass never reads instanceColor; keep one stable depth program.
        m.customDepthMaterial = this.depths[0];
        m.onBeforeRender = () => { m.count = 0; };
        m.onAfterRender = () => { m.count = this.count; };
      }
      this.parent.add(m);
      this.dirty = true;
    }
    m.visible = true;
    if (!this.dirty) return;
    this.dirty = false;
    let offset = 0;
    for (const src of list) {
      m.instanceMatrix.array.set(src.instanceMatrix.array.subarray(0, src.count * 16), offset * 16);
      if (m.instanceColor) m.instanceColor.array.set(src.instanceColor.array.subarray(0, src.count * 3), offset * 3);
      offset += src.count;
    }
    this.count = m.count = n;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
}

function frontToBack(a, b) { return a.depth - b.depth || a.id - b.id; }

export class WorldBatches {
  constructor(world) {
    this.group = new THREE.Group();
    world.add(this.group);
    this.draws = new Map();
    this.depths = [0, 1].map(() => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
    this.visible = [];
    this.point = new THREE.Vector3();
    this.scenery = [];
    this.projection = new THREE.Matrix4();
    this.sun = new THREE.Frustum();
    this.dirty = true;
  }
  update(macros, cam, sun, projection) {
    // Only reuse exact frusta. Wind, lighting and fog still run in the shaders.
    const moved = !this.projection.equals(projection);
    if (moved) {
      this.projection.copy(projection);
      for (const obj of this.scenery) obj.update(cam);
    }
    if (!moved && !this.dirty && this.shadows === !!sun &&
        (!sun || sun.planes.every((p, i) => p.equals(this.sun.planes[i])))) return;
    this.shadows = !!sun;
    if (sun) this.sun.copy(sun);
    this.dirty = false;
    const list = this.visible;
    list.length = 0;
    for (const wc of macros.values()) {
      const main = cam.intersectsSphere(wc.sphere);
      const shadow = sun && sun.intersectsSphere(wc.sphere);
      if (!main && !shadow) continue;
      for (const src of wc.group.children) {
        if (!src.visible || !src.count) continue;
        const sphere = src.boundingSphere;
        // Each world geometry has one material and one instance layout.
        let pair = this.draws.get(src.geometry);
        if (!pair) {
          pair = { main: new Draw(this.group, false), shadow: new Draw(this.group, true, this.depths) };
          this.draws.set(src.geometry, pair);
        }
        if (main && cam.intersectsSphere(sphere)) {
          src.depth = this.point.copy(sphere.center).applyMatrix4(projection).z;
          list.push(src);
        }
        if (shadow && src.castShadow && sun.intersectsSphere(sphere)) pair.shadow.add(src);
      }
    }
    list.sort(frontToBack);
    for (const src of list) this.draws.get(src.geometry).main.add(src);
    for (const pair of this.draws.values()) { pair.main.flush(); pair.shadow.flush(); }
  }
  dispose() {
    for (const mesh of this.group.children) mesh.dispose();
    for (const depth of this.depths) depth.dispose();
  }
}

// Morton (Z-order) key for 2D spatial clustering so BVH leaves stay compact instead of spanning both sides of the map.
function morton2D(x, z) {
  let a = (x + 2048) & 0xfff, b = (z + 2048) & 0xfff;
  a = (a | (a << 8)) & 0x00ff00ff; a = (a | (a << 4)) & 0x0f0f0f0f; a = (a | (a << 2)) & 0x33333333; a = (a | (a << 1)) & 0x55555555;
  b = (b | (b << 8)) & 0x00ff00ff; b = (b | (b << 4)) & 0x0f0f0f0f; b = (b | (b << 2)) & 0x33333333; b = (b | (b << 1)) & 0x55555555;
  return (a | (b << 1)) >>> 0;
}

// Fixed scenery outside the map never casts shadows. Instances and triangles
// are spatially sorted once (stable Morton order) so each BVH leaf stays tight
// and off-screen border woods/hills cull cleanly.
export class Scenery {
  constructor(mesh) {
    this.mesh = mesh;
    const g = mesh.geometry, inst = mesh.isInstancedMesh;
    const n = inst ? mesh.count : g.index.count;
    const fields = inst ? [mesh.instanceMatrix, mesh.instanceColor].filter(Boolean) : [g.index];
    this.buffers = fields.map(attr => ({ attr, source: attr.array.slice() }));
    const p = g.attributes.position, point = new THREE.Vector3();
    const matrix = new THREE.Matrix4(), bounds = new THREE.Box3();
    if (inst) {
      g.computeBoundingBox();
      if (n > 32) {
        const matArr = this.buffers[0].source;
        const keys = new Uint32Array(n), order = new Uint32Array(n);
        for (let i = 0; i < n; i++) {
          keys[i] = morton2D(Math.floor(matArr[i * 16 + 12] / 8), Math.floor(matArr[i * 16 + 14] / 8));
          order[i] = i;
        }
        order.sort((a, b) => keys[a] - keys[b] || a - b);
        for (const buf of this.buffers) {
          const src = buf.source, sz = buf.attr.itemSize, dst = new src.constructor(src.length);
          for (let i = 0; i < n; i++) dst.set(src.subarray(order[i] * sz, order[i] * sz + sz), i * sz);
          buf.source = dst;
        }
      }
    } else if (n > 384) {
      const idx = this.buffers[0].source, nt = (n / 3) | 0, pa = p.array;
      const keys = new Uint32Array(nt), order = new Uint32Array(nt);
      for (let t = 0; t < nt; t++) {
        const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
        const cx = (pa[a] + pa[b] + pa[c]) * 0.33333334, cz = (pa[a + 2] + pa[b + 2] + pa[c + 2]) * 0.33333334;
        keys[t] = morton2D(Math.floor(cx / 8), Math.floor(cz / 8));
        order[t] = t;
      }
      order.sort((a, b) => keys[a] - keys[b] || a - b);
      const dst = new idx.constructor(idx.length);
      for (let t = 0; t < nt; t++) {
        const s = order[t] * 3, d = t * 3;
        dst[d] = idx[s]; dst[d + 1] = idx[s + 1]; dst[d + 2] = idx[s + 2];
      }
      this.buffers[0].source = dst;
    }
    const matSrc = inst ? this.buffers[0].source : null;
    const idxSrc = inst ? null : this.buffers[0].source;
    const build = (lo, hi) => {
      const box = new THREE.Box3();
      if (hi - lo > (inst ? 32 : 384)) {
        const mid = lo + (inst ? (hi - lo) >> 1 : 3 * Math.floor((hi - lo) / 6));
        const left = build(lo, mid), right = build(mid, hi);
        return { box: box.union(left.box).union(right.box), left, right, lo, hi };
      }
      for (let i = lo; i < hi; i++) {
        if (inst) {
          matrix.fromArray(matSrc, i * 16);
          box.union(bounds.copy(g.boundingBox).applyMatrix4(matrix));
        } else box.expandByPoint(point.fromBufferAttribute(p, idxSrc[i]));
      }
      return { box: box.expandByScalar(0.1), lo, hi };
    };
    this.root = build(0, n);
    this.last = [];
    this.ranges = [];
  }
  collect(node, planes, mask) {
    const { min, max } = node.box;
    // Test the same support corner as Frustum.intersectsBox. Once the
    // opposite corner is inside, descendants needn't test that plane.
    for (let i = 0; i < 6; i++) {
      const bit = 1 << i;
      if (!(mask & bit)) continue;
      const p = planes[i], { x, y, z } = p.normal;
      if (x * (x > 0 ? max.x : min.x) + y * (y > 0 ? max.y : min.y) +
          z * (z > 0 ? max.z : min.z) + p.constant < 0) return;
      if (node.left && x * (x > 0 ? min.x : max.x) + y * (y > 0 ? min.y : max.y) +
          z * (z > 0 ? min.z : max.z) + p.constant >= 0) mask &= ~bit;
    }
    if (mask && node.left) {
      this.collect(node.left, planes, mask);
      this.collect(node.right, planes, mask);
    } else this.ranges.push(node);
  }
  update(fr) {
    const list = this.ranges, prev = this.last;
    list.length = 0;
    this.collect(this.root, fr.planes, 63);
    this.mesh.visible = list.length !== 0;
    let first = 0, prefix = 0;
    while (first < list.length && list[first] === prev[first]) {
      prefix += list[first].hi - list[first].lo;
      first++;
    }
    if (first === list.length && first === prev.length) return;
    this.last = list;
    this.ranges = prev;
    let n = 0;
    for (const { attr, source } of this.buffers) {
      n = prefix;
      const size = attr.itemSize;
      for (let i = first; i < list.length; i++) {
        const { lo, hi } = list[i];
        attr.array.set(source.subarray(lo * size, hi * size), n * size);
        n += hi - lo;
      }
      if (n > prefix) {
        // A culled mesh may still have a pending upload from a previous frame.
        const start = attr.updateRanges.length ? 0 : prefix;
        attr.clearUpdateRanges();
        attr.addUpdateRange(start * size, (n - start) * size);
        attr.needsUpdate = true;
      }
    }
    if (this.mesh.isInstancedMesh) this.mesh.count = n;
    else this.mesh.geometry.setDrawRange(0, n);
  }
}
