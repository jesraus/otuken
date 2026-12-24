# Ötüken - looks at the models of tools/make-beasts.py: puts the pieces on their skeleton and draws them from four sides.
#   blender -b --python tools/look-beasts.py -- <dir with <id>.bin + .webp> <out.png> <id> [id ...]
import bpy, sys, os, json, struct, math
import numpy as np
from mathutils import Vector, Matrix, Euler
D, OUT, *IDS = sys.argv[sys.argv.index('--') + 1:]
def read(id):
    b = open(os.path.join(D, id + '.bin'), 'rb').read(); n = struct.unpack('<I', b[:4])[0]; h = json.loads(b[4:4 + n]); o = 4 + n; g = {}
    for q in h['parts']:
        v = np.frombuffer(b, '<i2', q['v'] * 3, o).reshape(-1, 3) / h['s']; o += q['v'] * 6; o += q['v'] * 3; o += o % 2
        uv = np.frombuffer(b, '<u2', q['v'] * 2, o).reshape(-1, 2) / 65535; o += q['v'] * 4; t = np.frombuffer(b, '<u2', q['t'] * 3, o).reshape(-1, 3); o += q['t'] * 6; g[q['n']] = (v, uv, t)
    return h, g
rows = []
for id in IDS:
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; h, g = read(id); mt = bpy.data.materials.new('m'); mt.use_nodes = True; bs = mt.node_tree.nodes['Principled BSDF']; nd = mt.node_tree.nodes.new('ShaderNodeTexImage'); nd.image = bpy.data.images.load(os.path.join(D, id + '.webp')); mt.node_tree.links.new(nd.outputs[0], bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = .75; mt.node_tree.nodes.active = nd; mt.use_backface_culling = True
    me = {}; W = {}; lo = Vector((9, 9, 9)); hi = -lo
    for n, (v, uv, t) in g.items():
        m = bpy.data.meshes.new(n); m.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).tolist(), [], t.tolist()); l = m.uv_layers.new(name='u'); l.data.foreach_set('uv', uv[t].astype(np.float32).ravel()); m.materials.append(mt); m.shade_smooth(); me[n] = m
    Y = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))   # y up -> z up
    for q in h['nodes']:
        x, y, z = q['r']; R = Matrix.Rotation(x, 4, 'X') @ Matrix.Rotation(y, 4, 'Y') @ Matrix.Rotation(z, 4, 'Z'); W[q['n']] = (W[q['a']] if q['a'] else Matrix()) @ Matrix.Translation(q['p']) @ R @ Matrix.Scale(q['s'], 4)
        o = bpy.data.objects.new(q['n'], me[q['g']]); sc.collection.objects.link(o); o.matrix_world = Y @ W[q['n']] @ Y.inverted()
        for v in me[q['g']].vertices: p = o.matrix_world @ v.co; lo = Vector(map(min, lo, p)); hi = Vector(map(max, hi, p))
    c = (lo + hi) / 2; S = max(hi - lo); print('LOOK', id, 'size', [round(x, 2) for x in hi - lo], 'low', round(lo.z, 2))
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .56, .66, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
    s = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); s.data.energy = 3.4; s.rotation_euler = (.75, .15, .6); sc.collection.objects.link(s)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = S * 1.12; sc.collection.objects.link(cam); sc.camera = cam; sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 16; sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x = sc.render.resolution_y = 560; ims = []
    for d in ((.5, -1, .55), (0, -1, .15), (1, .05, .12), (-.5, -.35, 1.3)):
        d = Vector(d).normalized(); cam.location = c + d * 6; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); f = OUT + '.t.png'; sc.render.filepath = f; bpy.ops.render.render(write_still=True); i = bpy.data.images.load(f); a = np.empty(560 * 560 * 4, np.float32); i.pixels.foreach_get(a); ims.append(a.reshape(560, 560, 4)); bpy.data.images.remove(i)
    rows.append(np.concatenate(ims, 1))
a = np.concatenate(rows[::-1], 0); i = bpy.data.images.new('p', a.shape[1], a.shape[0]); i.pixels.foreach_set(a.ravel()); i.filepath_raw = OUT; i.file_format = 'PNG'; i.save(); os.remove(OUT + '.t.png')
