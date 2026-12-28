#!/usr/bin/env python3
"""
Ötüken - standalone GLB geometry quantizer & EXT_meshopt_compression packer.

Quantizes positions and UVs, strips unused vertex normals (the game computes flat face
normals on load in src/render/glb-models.js), welds duplicate vertices, drops unused
vertices and degenerate triangles, optimizes vertex cache STRICTLY within each material
section (extras.doku = [stone, wood, cloth, gold], followed by extras.kurt and
extras.cati tails), optimizes vertex fetch order, and compresses buffers with
EXT_meshopt_compression using Blender 5.2's local meshoptimizer library.

Embedded textures (WebP/JPEG) are copied bit-for-bit untouched.

Every building also gets two rows of marks in its extras, a bit per triangle: `uzak` (what a camera can see: drawn from
afar) and `golge` (what the sun can see: its shadow), see tools/seen.py. Run it once, after tools/import-models.mjs.

Usage:
  python tools/pack-models.py [assets/models] [--pos-bits 12] [--uv-bits 11] [--dry-run] [--only 0 1 ...]
"""

import base64
import ctypes
import glob
import json
import os
import struct
import sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import seen

# Era 0 OWN0 buildings checked directly by test/first-age-models-test.mjs (expects world-unit float min/max).
ERA0_FLOAT_POS = {'towncenter', 'house', 'barracks', 'storage', 'lumbercamp', 'minecamp', 'temple'}

COMP_DTYPE = {
    5120: np.int8,
    5121: np.uint8,
    5122: np.int16,
    5123: np.uint16,
    5125: np.uint32,
    5126: np.float32,
}
COMP_SIZE = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
COMP_NORM = {5120: 127.0, 5121: 255.0, 5122: 32767.0, 5123: 65535.0}
TYPE_CNT = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

ENCODE_EXP_SHARED_VECTOR = 1


def load_meshopt():
    candidates = [
        r'C:\Program Files\Blender Foundation\Blender 5.2',
        r'C:\Program Files\Blender Foundation\Blender 5.1',
        r'C:\Program Files\Blender Foundation\Blender 5.0',
    ]
    blender_root = None
    for c in candidates:
        if os.path.isdir(c):
            blender_root = c
            break
    if not blender_root:
        raise RuntimeError('Blender installation with meshoptimizer DLL not found')

    dll_dir = os.path.join(blender_root, 'blender.shared')
    mopt_path = os.path.join(dll_dir, 'meshoptimizer.dll')
    bridge_matches = glob.glob(
        os.path.join(blender_root, '*', 'scripts', 'addons_core', 'io_scene_gltf2', 'bf_intern_meshopt_bridge.dll')
    )
    if not os.path.isfile(mopt_path) or not bridge_matches:
        raise RuntimeError(f'meshoptimizer DLLs not found under {blender_root}')

    os.add_dll_directory(dll_dir)
    mopt = ctypes.CDLL(mopt_path)
    bridge = ctypes.CDLL(bridge_matches[0])

    # Encoder bridge (matches Blender glTF exporter)
    bridge.encodeIndexVersion.argtypes = [ctypes.c_int]
    bridge.encodeVertexVersion.argtypes = [ctypes.c_int]
    bridge.encodeIndexVersion(1)
    bridge.encodeVertexVersion(0)  # EXT_meshopt_compression requires vertex codec version 0

    bridge.encodeVertexBufferBound.argtypes = [ctypes.c_size_t, ctypes.c_size_t]
    bridge.encodeVertexBufferBound.restype = ctypes.c_size_t
    bridge.encodeVertexBuffer.argtypes = [
        ctypes.c_void_p, ctypes.c_size_t, ctypes.c_void_p, ctypes.c_size_t, ctypes.c_size_t
    ]
    bridge.encodeVertexBuffer.restype = ctypes.c_size_t

    bridge.encodeIndexBufferBound.argtypes = [ctypes.c_size_t, ctypes.c_size_t]
    bridge.encodeIndexBufferBound.restype = ctypes.c_size_t
    bridge.encodeIndexBuffer.argtypes = [
        ctypes.c_void_p, ctypes.c_size_t, ctypes.c_void_p, ctypes.c_size_t
    ]
    bridge.encodeIndexBuffer.restype = ctypes.c_size_t

    bridge.encodeFilterExp.argtypes = [
        ctypes.c_void_p, ctypes.c_size_t, ctypes.c_size_t, ctypes.c_int, ctypes.c_void_p, ctypes.c_int
    ]

    # Meshoptimizer optimizers & decoders (for idempotent re-packing of already-compressed GLBs)
    mopt.meshopt_optimizeVertexCache.argtypes = [
        ctypes.c_void_p, ctypes.c_void_p, ctypes.c_size_t, ctypes.c_size_t
    ]
    mopt.meshopt_optimizeVertexFetchRemap.argtypes = [
        ctypes.c_void_p, ctypes.c_void_p, ctypes.c_size_t, ctypes.c_size_t
    ]
    mopt.meshopt_optimizeVertexFetchRemap.restype = ctypes.c_size_t

    mopt.meshopt_decodeVertexBuffer.argtypes = [
        ctypes.c_void_p, ctypes.c_size_t, ctypes.c_size_t, ctypes.c_void_p, ctypes.c_size_t
    ]
    mopt.meshopt_decodeVertexBuffer.restype = ctypes.c_int

    mopt.meshopt_decodeIndexBuffer.argtypes = [
        ctypes.c_void_p, ctypes.c_size_t, ctypes.c_size_t, ctypes.c_void_p, ctypes.c_size_t
    ]
    mopt.meshopt_decodeIndexBuffer.restype = ctypes.c_int

    mopt.meshopt_decodeFilterExp.argtypes = [ctypes.c_void_p, ctypes.c_size_t, ctypes.c_size_t]
    mopt.meshopt_decodeFilterOct.argtypes = [ctypes.c_void_p, ctypes.c_size_t, ctypes.c_size_t]
    mopt.meshopt_decodeFilterQuat.argtypes = [ctypes.c_void_p, ctypes.c_size_t, ctypes.c_size_t]


    return mopt, bridge


def read_glb(path):
    raw = open(path, 'rb').read()
    magic, ver, length = struct.unpack_from('<III', raw, 0)
    if magic != 0x46546C67:
        raise ValueError(f'Not a GLB file: {path}')
    jl, jt = struct.unpack_from('<II', raw, 12)
    J = json.loads(raw[20:20 + jl].decode('utf-8'))
    bl, bt = struct.unpack_from('<II', raw, 20 + jl)
    bin_data = raw[28 + jl:28 + jl + bl]
    return J, bin_data, len(raw)


def get_bv_bytes(J, bin_data, bv_idx, mopt):
    bv = J['bufferViews'][bv_idx]
    ext = (bv.get('extensions') or {}).get('EXT_meshopt_compression')
    if not ext:
        off = bv.get('byteOffset', 0)
        return bin_data[off:off + bv['byteLength']]

    off = ext.get('byteOffset', 0)
    comp = np.frombuffer(bin_data[off:off + ext['byteLength']], dtype=np.uint8)
    count = ext['count']
    stride = ext['byteStride']
    mode = ext['mode']
    out = np.empty(count * stride, dtype=np.uint8)

    if mode == 'ATTRIBUTES':
        rc = mopt.meshopt_decodeVertexBuffer(
            out.ctypes.data_as(ctypes.c_void_p), count, stride,
            comp.ctypes.data_as(ctypes.c_void_p), len(comp)
        )
        if rc != 0:
            raise RuntimeError(f'meshopt_decodeVertexBuffer failed: {rc}')
        flt = ext.get('filter', 'NONE')
        if flt == 'EXPONENTIAL':
            mopt.meshopt_decodeFilterExp(out.ctypes.data_as(ctypes.c_void_p), count, stride)
        elif flt == 'OCTAHEDRAL':
            mopt.meshopt_decodeFilterOct(out.ctypes.data_as(ctypes.c_void_p), count, stride)
        elif flt == 'QUATERNION':
            mopt.meshopt_decodeFilterQuat(out.ctypes.data_as(ctypes.c_void_p), count, stride)
    elif mode == 'TRIANGLES':
        rc = mopt.meshopt_decodeIndexBuffer(
            out.ctypes.data_as(ctypes.c_void_p), count, stride,
            comp.ctypes.data_as(ctypes.c_void_p), len(comp)
        )
        if rc != 0:
            raise RuntimeError(f'meshopt_decodeIndexBuffer failed: {rc}')
    else:
        raise RuntimeError(f'Unsupported meshopt mode: {mode}')

    return out.tobytes()


def read_accessor(J, bin_data, acc_idx, mopt):
    acc = J['accessors'][acc_idx]
    bv_idx = acc['bufferView']
    bv = J['bufferViews'][bv_idx]
    raw = get_bv_bytes(J, bin_data, bv_idx, mopt)
    ct = acc['componentType']
    dtype = COMP_DTYPE[ct]
    csize = COMP_SIZE[ct]
    cnt = TYPE_CNT[acc['type']]
    n = acc['count']
    stride = bv.get('byteStride', csize * cnt)
    off = acc.get('byteOffset', 0)

    if stride == csize * cnt:
        arr = np.frombuffer(raw, dtype=dtype, count=n * cnt, offset=off).reshape(n, cnt)
    else:
        buf = np.frombuffer(raw, dtype=np.uint8, count=n * stride, offset=off).reshape(n, stride)
        arr = np.ascontiguousarray(buf[:, :csize * cnt]).view(dtype).reshape(n, cnt)

    if acc.get('normalized'):
        out = np.maximum(arr.astype(np.float64) / COMP_NORM[ct], -1.0)
    else:
        out = arr.astype(np.float64)
    return out if cnt > 1 else out.ravel()


def encode_vertex_buf(bridge, arr):
    arr = np.ascontiguousarray(arr)
    vc, vs = len(arr), arr.strides[0]
    bnd = bridge.encodeVertexBufferBound(vc, vs)
    out = (ctypes.c_ubyte * bnd)()
    sz = bridge.encodeVertexBuffer(out, bnd, arr.ctypes.data_as(ctypes.c_void_p), vc, vs)
    if sz == 0:
        raise RuntimeError('encodeVertexBuffer returned 0')
    return bytes(out[:sz])


def encode_vertex_exp(bridge, arr_f32, bits):
    arr = np.ascontiguousarray(arr_f32, dtype='<f4')
    vc, vs = len(arr), arr.strides[0]
    filt = np.empty(vc * vs, dtype=np.uint8)
    bridge.encodeFilterExp(
        filt.ctypes.data_as(ctypes.c_void_p), vc, vs, bits,
        arr.ctypes.data_as(ctypes.c_void_p), ENCODE_EXP_SHARED_VECTOR
    )
    bnd = bridge.encodeVertexBufferBound(vc, vs)
    out = (ctypes.c_ubyte * bnd)()
    sz = bridge.encodeVertexBuffer(out, bnd, filt.ctypes.data_as(ctypes.c_void_p), vc, vs)
    if sz == 0:
        raise RuntimeError('encodeVertexBuffer(EXP) returned 0')
    return bytes(out[:sz])


def encode_index_buf(bridge, idx_u32, vc):
    arr = np.ascontiguousarray(idx_u32, dtype='<u4')
    bnd = bridge.encodeIndexBufferBound(len(arr), vc)
    out = (ctypes.c_ubyte * bnd)()
    sz = bridge.encodeIndexBuffer(out, bnd, arr.ctypes.data_as(ctypes.c_void_p), len(arr))
    if sz == 0:
        raise RuntimeError('encodeIndexBuffer returned 0')
    return bytes(out[:sz])


def pack_glb(path, mopt, bridge, pos_bits=12, uv_bits=11, keep_float_pos=False, with_lod=False):
    J, bin_data, orig_size = read_glb(path)
    if len(J.get('meshes', [])) != 1 or len(J['meshes'][0].get('primitives', [])) != 1:
        raise RuntimeError(f'Expected single-mesh single-primitive GLB: {path}')

    node_idx = next(i for i, n in enumerate(J['nodes']) if n.get('mesh') is not None)
    node = J['nodes'][node_idx]
    mesh = J['meshes'][node['mesh']]
    prim = mesh['primitives'][0]
    attrs = prim['attributes']
    if 'COLOR_0' in attrs:
        raise RuntimeError(f'Unexpected COLOR_0 attribute in {path}')

    # Decode positions and apply any existing node scale/translation into world-space mesh coords
    P = read_accessor(J, bin_data, attrs['POSITION'], mopt)
    sc = np.array(node.get('scale', [1.0, 1.0, 1.0]), dtype=np.float64)
    tr = np.array(node.get('translation', [0.0, 0.0, 0.0]), dtype=np.float64)
    P = P * sc + tr

    # Decode UVs and apply any existing KHR_texture_transform
    U = read_accessor(J, bin_data, attrs['TEXCOORD_0'], mopt)
    mat = J['materials'][prim['material']]
    bct = mat['pbrMetallicRoughness']['baseColorTexture']
    tt = (bct.get('extensions') or {}).get('KHR_texture_transform') or {}
    if 'scale' in tt:
        U = U * np.array(tt['scale'], dtype=np.float64)
    if 'offset' in tt:
        U = U + np.array(tt['offset'], dtype=np.float64)

    I = read_accessor(J, bin_data, prim['indices'], mopt).astype(np.uint32)
    orig_tris = len(I) // 3
    orig_verts = len(P)

    # Identify referenced vertices to compute tight bounds
    used_v = np.unique(I)
    p_lo = P[used_v].min(axis=0)
    p_hi = P[used_v].max(axis=0)
    p_mid = (p_lo + p_hi) * 0.5
    p_half = np.maximum((p_hi - p_lo) * 0.5, 1e-6)

    u_lo = U[used_v].min(axis=0)
    u_hi = U[used_v].max(axis=0)
    u_span = np.maximum(u_hi - u_lo, 1e-6)

    # Quantize UVs to [0, umax] with KHR_texture_transform (preserves wrapped UVs outside [0,1] too)
    umax = (1 << uv_bits) - 1
    if u_lo[0] >= -1e-5 and u_lo[1] >= -1e-5 and u_hi[0] <= 1.0 + 1e-5 and u_hi[1] <= 1.0 + 1e-5:
        uv_off = np.array([0.0, 0.0], dtype=np.float64)
        uv_sc = np.array([1.0 / umax, 1.0 / umax], dtype=np.float64)
        Uq = np.round(np.clip(U, 0.0, 1.0) * umax).astype('<u2')
    else:
        uv_off = u_lo
        uv_sc = u_span / umax
        Uq = np.round(np.clip((U - uv_off) / u_span, 0.0, 1.0) * umax).astype('<u2')

    # Quantize positions (either INT16 KHR_mesh_quantization or FLOAT32 EXP for Era 0 OWN0 test compatibility)
    if keep_float_pos:
        # Quantize floats gently onto 13-bit grid relative to bounds? No, encodeFilterExp(13) does optimal exponent-shared quantization;
        # weld identical (float32 pos, Uq) pairs directly!
        Pf = P.astype('<f4')
        p_key = Pf.view('<i4')
    else:
        qmax = (1 << (pos_bits - 1)) - 1
        Pq = np.round(np.clip((P - p_mid) / p_half, -1.0, 1.0) * qmax).astype('<i2')
        p_key = Pq.astype('<i4')

    # Weld identical (pos, uv) vertices across used indices
    comb = np.ascontiguousarray(np.hstack([p_key, Uq.astype('<i4')]))
    row_dt = np.dtype([('a', '<i4'), ('b', '<i4'), ('c', '<i4'), ('d', '<i4'), ('e', '<i4')])
    cv = comb.view(row_dt).ravel()
    uniq_vals, inv = np.unique(cv[used_v], return_inverse=True)
    vmap = np.zeros(len(P), dtype=np.uint32)
    vmap[used_v] = inv.astype(np.uint32)
    I_weld = vmap[I]
    first_orig = np.zeros(len(uniq_vals), dtype=np.uint32)
    first_orig[inv] = used_v
    nv = len(uniq_vals)

    # Split into exact material sections (extras.doku + kurt + cati) and drop degenerates while updating counts
    extras = dict(mesh.get('extras') or {})
    has_doku = 'doku' in extras
    doku = list(extras['doku']) if has_doku else []
    kurt = int(extras.get('kurt', 0))
    cati = int(extras.get('cati', 0))

    if has_doku and sum(doku) + kurt + cati == orig_tris:
        sec_lens = list(doku) + ([kurt] if kurt else []) + ([cati] if cati else [])
        sec_tags = [('doku', 0), ('doku', 1), ('doku', 2), ('doku', 3)]
        if kurt:
            sec_tags.append(('kurt', 0))
        if cati:
            sec_tags.append(('cati', 0))
    else:
        sec_lens = [orig_tris]
        sec_tags = [('all', 0)]

    new_doku = [0, 0, 0, 0]
    new_kurt = 0
    new_cati = 0
    opt_sections = []
    tri_off = 0

    for sl, (tag, qi) in zip(sec_lens, sec_tags):
        if sl <= 0:
            continue
        sub = I_weld[tri_off * 3:(tri_off + sl) * 3].reshape(sl, 3)
        tri_off += sl
        # Drop degenerate triangles (two equal welded vertex indices)
        good = (sub[:, 0] != sub[:, 1]) & (sub[:, 1] != sub[:, 2]) & (sub[:, 0] != sub[:, 2])
        sub = np.ascontiguousarray(sub[good].ravel(), dtype=np.uint32)
        kept = len(sub) // 3
        if tag == 'doku':
            new_doku[qi] = kept
        elif tag == 'kurt':
            new_kurt = kept
        elif tag == 'cati':
            new_cati = kept
        if kept > 0:
            dst = np.empty_like(sub)
            mopt.meshopt_optimizeVertexCache(
                dst.ctypes.data_as(ctypes.c_void_p),
                sub.ctypes.data_as(ctypes.c_void_p),
                len(sub),
                nv,
            )
            opt_sections.append(dst)

    I_opt = np.concatenate(opt_sections) if opt_sections else np.zeros(0, dtype=np.uint32)

    # Optimize vertex fetch order across the full index buffer (removes vertices only used by degenerate tris too)
    remap = np.empty(nv, dtype=np.uint32)
    nv2 = mopt.meshopt_optimizeVertexFetchRemap(
        remap.ctypes.data_as(ctypes.c_void_p),
        I_opt.ctypes.data_as(ctypes.c_void_p),
        len(I_opt),
        nv,
    )
    I_final = remap[I_opt]
    valid = remap != 0xFFFFFFFF
    orig_of_new = np.empty(nv2, dtype=np.uint32)
    orig_of_new[remap[valid]] = first_orig[valid]

    # Build final attribute arrays and compress with EXT_meshopt_compression
    Uq_final = np.ascontiguousarray(Uq[orig_of_new], dtype='<u2')
    uv_comp = encode_vertex_buf(bridge, Uq_final)

    if keep_float_pos:
        P_final = np.ascontiguousarray(P[orig_of_new], dtype='<f4')
        pos_comp = encode_vertex_exp(bridge, P_final, 13)
        pos_stride = 12
        pos_comp_type = 5126
        pos_filter = 'EXPONENTIAL'
        pos_min = [float(x) for x in P_final.min(axis=0)]
        pos_max = [float(x) for x in P_final.max(axis=0)]
        node_tr = None
        node_sc = None
    else:
        Pq_final = np.zeros((nv2, 4), dtype='<i2')
        Pq_final[:, :3] = Pq[orig_of_new]
        pos_comp = encode_vertex_buf(bridge, Pq_final)
        pos_stride = 8
        pos_comp_type = 5122
        pos_filter = None
        pos_min = [int(x) for x in Pq_final[:, :3].min(axis=0)]
        pos_max = [int(x) for x in Pq_final[:, :3].max(axis=0)]
        node_tr = [float(x) for x in p_mid]
        node_sc = [float(x / qmax) for x in p_half]

    # The far copy and the shadow: marks for the triangles that can be seen at all (tools/seen.py), a bit per triangle.
    # Nothing is moved or melted, so the building looks the same from afar.
    I_emit = I_final
    full_tris = len(I_final) // 3
    far_tris = sh_tris = 0
    marks = {}
    if with_lod and full_tris >= 300:
        tails = [new_kurt, new_cati]
        if new_kurt and new_cati:
            raise RuntimeError(f'wolf head and loose roof in one file: {path}')
        far_m, sh_m = seen.masks(np.ascontiguousarray(P[orig_of_new], dtype=np.float64), np.ascontiguousarray(I_final.reshape(-1, 3), dtype=np.int64), tails)
        far_tris, sh_tris = int(far_m.sum()), int(sh_m.sum())
        marks = {'uzak': base64.b64encode(np.packbits(far_m, bitorder='little').tobytes()).decode(), 'golge': base64.b64encode(np.packbits(sh_m, bitorder='little').tobytes()).decode()}

    idx_comp = encode_index_buf(bridge, I_emit, nv2)
    idx_is_u32 = nv2 > 65535
    idx_stride = 4 if idx_is_u32 else 2
    idx_comp_type = 5125 if idx_is_u32 else 5123

    # Extract embedded image bit-for-bit untouched
    img_bv = J['bufferViews'][J['images'][0]['bufferView']]
    img_off = img_bv.get('byteOffset', 0)
    img_bytes = bin_data[img_off:img_off + img_bv['byteLength']]

    # Pack BIN chunk: [image, idx_comp, pos_comp, uv_comp] each 4-byte aligned
    chunks = []
    at = 0

    def push(data):
        nonlocal at
        off = at
        chunks.append(data)
        at += len(data)
        pad = (4 - (at % 4)) % 4
        if pad:
            chunks.append(b'\x00' * pad)
            at += pad
        return off, len(data)

    img_at, img_len = push(img_bytes)
    idx_at, idx_len = push(idx_comp)
    pos_at, pos_len = push(pos_comp)
    uv_at, uv_len = push(uv_comp)
    bin_out = b''.join(chunks)

    # Virtual fallback buffer (buffer 1) offsets for EXT_meshopt_compression
    fb_idx_len = len(I_emit) * idx_stride
    fb_pos_off = (fb_idx_len + 3) & ~3
    fb_pos_len = nv2 * pos_stride
    fb_uv_off = (fb_pos_off + fb_pos_len + 3) & ~3
    fb_uv_len = nv2 * 4
    fb_total = fb_uv_off + fb_uv_len

    # Build clean glTF JSON
    exts_used = ['EXT_meshopt_compression', 'KHR_texture_transform']
    if not keep_float_pos:
        exts_used.append('KHR_mesh_quantization')
    if J['images'][0].get('mimeType') == 'image/webp' or 'EXT_texture_webp' in J.get('extensionsUsed', []):
        exts_used.append('EXT_texture_webp')
    exts_used = sorted(set(exts_used))

    new_extras = {}
    if has_doku and sec_tags[0][0] == 'doku':
        new_extras['doku'] = new_doku
        if new_kurt:
            new_extras['kurt'] = new_kurt
        if new_cati:
            new_extras['cati'] = new_cati
    elif extras:
        new_extras = {k: v for k, v in extras.items() if k not in ('uzak', 'golge')}
    new_extras.update(marks)

    new_node = {'mesh': 0}
    if node.get('name'):
        new_node['name'] = node['name']
    if node_tr is not None:
        new_node['translation'] = node_tr
        new_node['scale'] = node_sc

    new_mat = json.loads(json.dumps(mat))
    new_bct = new_mat['pbrMetallicRoughness']['baseColorTexture']
    new_bct_exts = dict(new_bct.get('extensions') or {})
    tt_out = {'scale': [float(uv_sc[0]), float(uv_sc[1])]}
    if abs(uv_off[0]) > 1e-9 or abs(uv_off[1]) > 1e-9:
        tt_out['offset'] = [float(uv_off[0]), float(uv_off[1])]
    new_bct_exts['KHR_texture_transform'] = tt_out
    new_bct['extensions'] = new_bct_exts

    pos_mopt_ext = {
        'buffer': 0,
        'byteOffset': pos_at,
        'byteLength': pos_len,
        'byteStride': pos_stride,
        'count': nv2,
        'mode': 'ATTRIBUTES',
    }
    if pos_filter:
        pos_mopt_ext['filter'] = pos_filter

    new_img = dict(J['images'][0])
    new_img['bufferView'] = 0

    new_mesh = {
        'primitives': [{
            'attributes': {'POSITION': 1, 'TEXCOORD_0': 2},
            'indices': 0,
            'material': 0,
            'mode': 4,
        }],
    }
    if mesh.get('name'):
        new_mesh['name'] = mesh['name']
    if new_extras:
        new_mesh['extras'] = new_extras

    J_out = {
        'asset': {'version': '2.0', 'generator': 'otuken pack-models.py'},
        'extensionsUsed': exts_used,
        'extensionsRequired': exts_used,
        'scene': 0,
        'scenes': [{'nodes': [0]}],
        'nodes': [new_node],
        'materials': [new_mat],
        'meshes': [new_mesh],
        'textures': J['textures'],
        'images': [new_img],
        'samplers': J.get('samplers', [{'magFilter': 9729, 'minFilter': 9987}]),
        'accessors': [
            {
                'bufferView': 1,
                'componentType': idx_comp_type,
                'count': len(I_emit),
                'type': 'SCALAR',
            },
            {
                'bufferView': 2,
                'componentType': pos_comp_type,
                'count': nv2,
                'type': 'VEC3',
                'min': pos_min,
                'max': pos_max,
            },
            {
                'bufferView': 3,
                'componentType': 5123,
                'count': nv2,
                'type': 'VEC2',
            },
        ],
        'bufferViews': [
            {
                'buffer': 0,
                'byteOffset': img_at,
                'byteLength': img_len,
            },
            {
                'buffer': 1,
                'byteOffset': 0,
                'byteLength': fb_idx_len,
                'target': 34963,
                'extensions': {
                    'EXT_meshopt_compression': {
                        'buffer': 0,
                        'byteOffset': idx_at,
                        'byteLength': idx_len,
                        'byteStride': idx_stride,
                        'count': len(I_emit),
                        'mode': 'TRIANGLES',
                    }
                },
            },
            {
                'buffer': 1,
                'byteOffset': fb_pos_off,
                'byteLength': fb_pos_len,
                'byteStride': pos_stride,
                'target': 34962,
                'extensions': {
                    'EXT_meshopt_compression': pos_mopt_ext,
                },
            },
            {
                'buffer': 1,
                'byteOffset': fb_uv_off,
                'byteLength': fb_uv_len,
                'byteStride': 4,
                'target': 34962,
                'extensions': {
                    'EXT_meshopt_compression': {
                        'buffer': 0,
                        'byteOffset': uv_at,
                        'byteLength': uv_len,
                        'byteStride': 4,
                        'count': nv2,
                        'mode': 'ATTRIBUTES',
                    }
                },
            },
        ],
        'buffers': [
            {'byteLength': len(bin_out)},
            {'byteLength': fb_total, 'extensions': {'EXT_meshopt_compression': {'fallback': True}}},
        ],
    }

    js_bytes = json.dumps(J_out, separators=(',', ':')).encode('utf-8')
    js_pad = (4 - (len(js_bytes) % 4)) % 4
    js_bytes += b' ' * js_pad
    total_len = 12 + 8 + len(js_bytes) + 8 + len(bin_out)
    glb = (
        struct.pack('<III', 0x46546C67, 2, total_len)
        + struct.pack('<II', len(js_bytes), 0x4E4F534A) + js_bytes
        + struct.pack('<II', len(bin_out), 0x004E4942) + bin_out
    )

    return glb, {
        'orig': orig_size,
        'packed': len(glb),
        'img': img_len,
        'geo_orig': orig_size - img_len,
        'geo_packed': len(glb) - img_len,
        'orig_v': orig_verts,
        'new_v': nv2,
        'orig_t': orig_tris,
        'new_t': full_tris,
        'far_t': far_tris,
        'sh_t': sh_tris,
    }


def main():
    args = sys.argv[1:]
    root = 'assets/models'
    pos_bits = 12
    uv_bits = 11
    dry_run = False
    with_lod = True
    only = []

    i = 0
    while i < len(args):
        a = args[i]
        if a == '--pos-bits':
            pos_bits = int(args[i + 1]); i += 2
        elif a == '--uv-bits':
            uv_bits = int(args[i + 1]); i += 2
        elif a == '--dry-run':
            dry_run = True; i += 1
        elif a == '--no-lod':
            with_lod = False; i += 1
        elif a == '--with-lod':
            with_lod = True; i += 1
        elif a == '--only':
            i += 1
            while i < len(args) and not args[i].startswith('--'):
                only.append(args[i]); i += 1
        elif not a.startswith('--'):
            root = a; i += 1
        else:
            raise ValueError(f'Unknown option: {a}')

    mopt, bridge = load_meshopt()
    eras = only if only else ['0', '1', '2', '3', '4']
    tot_orig = tot_packed = tot_img = tot_v0 = tot_v1 = tot_t0 = tot_t1 = tot_far = tot_sh = lod_cnt = count = 0

    for era in eras:
        era_dir = os.path.join(root, era)
        if not os.path.isdir(era_dir):
            continue
        for fname in sorted(os.listdir(era_dir)):
            if not fname.endswith('.glb'):
                continue
            fpath = os.path.join(era_dir, fname)
            stem = fname[:-4]
            keep_float = (era == '0' and stem in ERA0_FLOAT_POS)
            glb, st = pack_glb(
                fpath, mopt, bridge, pos_bits=pos_bits, uv_bits=uv_bits,
                keep_float_pos=keep_float, with_lod=with_lod
            )
            if not dry_run:
                with open(fpath, 'wb') as f:
                    f.write(glb)
            count += 1
            tot_orig += st['orig']
            tot_packed += st['packed']
            tot_img += st['img']
            tot_v0 += st['orig_v']
            tot_v1 += st['new_v']
            tot_t0 += st['orig_t']
            tot_t1 += st['new_t']
            if st['far_t'] > 0:
                tot_far += st['far_t']
                tot_sh += st['sh_t']
                lod_cnt += 1
            else:
                tot_far += st['new_t']
                tot_sh += st['new_t']

    geo0 = tot_orig - tot_img
    geo1 = tot_packed - tot_img
    print(
        f"{'DRY-RUN ' if dry_run else ''}Packed {count} files (pos={pos_bits}b, uv={uv_bits}b, lod={lod_cnt}): "
        f"{tot_orig/1048576:.2f} MB -> {tot_packed/1048576:.2f} MB "
        f"(img untouched: {tot_img/1048576:.2f} MB; geo+hdr: {geo0/1048576:.2f} MB -> {geo1/1048576:.2f} MB; "
        f"verts {tot_v0} -> {tot_v1}, tris {tot_t0} -> full {tot_t1} / far {tot_far} [{100*tot_far/max(1,tot_t1):.1f}%] / shadow {tot_sh} [{100*tot_sh/max(1,tot_t1):.1f}%])"
    )


if __name__ == '__main__':
    main()
