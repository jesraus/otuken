// Ötüken - the meshopt model decoder in plain JavaScript: Chrome 49 (Windows XP) has no WebAssembly. Written from the format's description
// (https://github.com/zeux/meshoptimizer, vertex codec 0, index codec 1); tools/build-eski.mjs checks it against the WebAssembly one.
const zz = (v) => (v >>> 1) ^ -(v & 1);
function attributes(out, count, stride, src) {
  if (src[0] !== 0xa0) throw new Error('meshopt: vertex codec ' + src[0]);
  const max = Math.min((0x2000 / stride) & ~15, 256), last = src.slice(src.length - stride), D = new Uint8Array(16); let p = 1;
  for (let b0 = 0; b0 < count; b0 += max) {
    const n = Math.min(count - b0, max), groups = (n + 15) >> 4, head = (groups + 3) >> 2;
    for (let k = 0; k < stride; k++) {
      const h = p; p += head; let v = last[k];
      for (let g = 0; g < groups; g++) {
        const mode = (src[h + (g >> 2)] >> ((g & 3) << 1)) & 3;
        if (mode === 0) D.fill(0);
        else if (mode === 1) { const q = p; p += 4; for (let m = 0; m < 16; m++) { const d = (src[q + (m >> 2)] >> (6 - ((m & 3) << 1))) & 3; D[m] = d === 3 ? src[p++] : d; } }
        else if (mode === 2) { const q = p; p += 8; for (let m = 0; m < 16; m++) { const d = (src[q + (m >> 1)] >> (m & 1 ? 0 : 4)) & 15; D[m] = d === 15 ? src[p++] : d; } }
        else { for (let m = 0; m < 16; m++) D[m] = src[p++]; }
        for (let m = 0; m < 16; m++) { const i = (g << 4) + m; if (i >= n) break; v = (v + zz(D[m])) & 255; out[(b0 + i) * stride + k] = v; }
      }
      last[k] = v;
    }
  }
}
function triangles(out, count, size, src) {
  if ((src[0] & 0xf0) !== 0xe0) throw new Error('meshopt: index codec ' + src[0]);
  const T = size === 2 ? new Uint16Array(out.buffer, out.byteOffset, count) : new Uint32Array(out.buffer, out.byteOffset, count), far = (src[0] & 15) >= 1 ? 13 : 15, tris = count / 3, aux = src.length - 16;
  let code = 1, p = 1 + tris, next = 0, last = 0, eo = 0, vo = 0, o = 0; const E = new Uint32Array(32), V = new Uint32Array(16);
  const leb = () => { let r = 0, s = 0, b; do { b = src[p++]; r |= (b & 127) << s; s += 7; } while (b & 128); return r >>> 0; }, far1 = () => (last = (last + zz(leb())) >>> 0);
  const edge = (a, b) => { E[eo * 2] = a; E[eo * 2 + 1] = b; eo = (eo + 1) & 15; }, vert = (v) => { V[vo] = v; vo = (vo + 1) & 15; }, back = (k) => V[(vo - 1 - k) & 15];
  for (let t = 0; t < tris; t++) {
    const c = src[code++], hi = c >> 4, lo = c & 15; let a, b, d;
    if (hi < 15) {
      const e = ((eo - 1 - hi) & 15) * 2; a = E[e]; b = E[e + 1];
      if (lo === 0) { d = next++; vert(d); } else if (lo < far) d = back(lo); else { if (lo === 15) d = far1(); else d = last = (last + (lo === 13 ? -1 : 1)) >>> 0; vert(d); }
      edge(d, b); edge(a, d);
    } else {
      let z, w, x = 0; if (lo < 14) { x = src[aux + lo]; a = next++; } else { x = src[p++]; if (x === 0 && lo === 14) next = 0; a = lo === 14 ? next++ : null; }
      z = x >> 4; w = x & 15; if (a === null) a = far1();
      const b0 = lo < 14 ? 99 : 15;
      b = z === 0 ? next++ : z === b0 ? far1() : back(z - 1); d = w === 0 ? next++ : w === b0 ? far1() : back(w - 1);
      vert(a); if (z === 0 || z === b0) vert(b); if (w === 0 || w === b0) vert(d);
      edge(b, a); edge(d, b); edge(a, d);
    }
    T[o++] = a; T[o++] = b; T[o++] = d;
  }
}
function octahedral(out, count, stride) {
  const A = stride === 4 ? new Int8Array(out.buffer, out.byteOffset, count * 4) : new Int16Array(out.buffer, out.byteOffset, count * 4), max = stride === 4 ? 127 : 32767;
  for (let i = 0; i < count * 4; i += 4) { let x = A[i], y = A[i + 1]; const one = A[i + 2], z = one - Math.abs(x) - Math.abs(y), t = z < 0 ? z : 0; x += x >= 0 ? t : -t; y += y >= 0 ? t : -t; const l = max / Math.hypot(x, y, z), r = (v) => Math.trunc(v * l + (v >= 0 ? .5 : -.5)); A[i] = r(x); A[i + 1] = r(y); A[i + 2] = r(z); }
}
export const MeshoptDecoder = {
  supported: true, ready: Promise.resolve(),
  decodeGltfBuffer(out, count, size, src, mode, filter) {
    if (mode === 'ATTRIBUTES') attributes(out, count, size, src); else if (mode === 'TRIANGLES') triangles(out, count, size, src); else throw new Error('meshopt: ' + mode);
    if (filter === 'OCTAHEDRAL') octahedral(out, count, size); else if (filter && filter !== 'NONE') throw new Error('meshopt: ' + filter);
  },
};
