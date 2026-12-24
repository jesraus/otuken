# Ötüken - the picture of a building for the command card, taken from its own model in assets/models/yapi (so that card and map
# show the same thing). Blender 5: blender -b --python tools/make-house-icons.py -- <out dir> <id> ...   writes <out>/b-<id>.png, 256, clear background
import bpy, sys, math, os, json, struct, tempfile
import numpy as np
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]; OUT = argv[0]; HERE = os.path.dirname(os.path.abspath(__file__))
def load(path):   # (the game's own small files: one buffer, one picture; Blender's importer stops at their extra vertex numbers)
    d = open(path, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); B = d[28 + n:]
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        o = v.get('byteOffset', 0) + a.get('byteOffset', 0); w = np.dtype(t).itemsize * k; st = v.get('byteStride', w); r = np.ndarray((a['count'], k), t, B, o, (st, np.dtype(t).itemsize)).astype(np.float64)
        return r / {'i1': 127., 'u1': 255., '<i2': 32767., '<u2': 65535.}.get(t, 1.) if a.get('normalized') else r
    im = j['images'][0]; v = j['bufferViews'][im['bufferView']]; f = os.path.join(tempfile.mkdtemp(), 'p.webp'); open(f, 'wb').write(B[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])
    m = bpy.data.materials.new('m'); m.use_nodes = True; N = m.node_tree.nodes; b = next(x for x in N if x.type == 'BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value = .85; t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f); m.node_tree.links.new(t.outputs[0], b.inputs['Base Color'])
    for nd in j['nodes']:
        if 'mesh' not in nd: continue
        T = np.array(nd.get('translation', (0, 0, 0))); S = np.array(nd.get('scale', (1, 1, 1)))
        for q in j['meshes'][nd['mesh']]['primitives']:
            p = acc(q['attributes']['POSITION']) * S + T; uv = acc(q['attributes']['TEXCOORD_0']); I = acc(q['indices']).astype(int).reshape(-1, 3)
            me = bpy.data.meshes.new('h'); me.from_pydata([(x, -z, y) for x, y, z in p.tolist()], [], I.tolist()); L = me.uv_layers.new(); idx = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', idx)
            u = uv[idx].copy(); u[:, 1] = 1 - u[:, 1]; L.data.foreach_set('uv', u.astype(np.float32).ravel()); me.materials.append(m); n = np.empty(len(me.vertices) * 3, np.float32); c = n.copy(); me.vertices.foreach_get('normal', n); me.vertices.foreach_get('co', c); me.vertices.foreach_set('co', c + n * .004)   # (hides are two faces back to back: a hair apart, else they are black)
            bpy.context.scene.collection.objects.link(bpy.data.objects.new('h', me))

for id in argv[1:]:
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    load(os.path.join(HERE, '..', 'assets', 'models', 'yapi', id + '.glb')); bpy.context.view_layer.update()
    P = [o.matrix_world @ v.co for o in bpy.data.objects if o.type == 'MESH' for v in o.data.vertices]
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'
    cam.rotation_euler = (math.radians(62), 0, math.radians(28)); bpy.context.view_layer.update(); R = cam.matrix_world.to_3x3(); I = R.transposed()
    Q = [I @ p for p in P]; lo = [min(q[i] for q in Q) for i in range(3)]; hi = [max(q[i] for q in Q) for i in range(3)]
    cam.location = R @ Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, hi[2] + 5)); cam.data.ortho_scale = max(hi[0] - lo[0], hi[1] - lo[1]) * 1.07; cam.data.clip_end = 100
    for rot, e, c, a in (((50, 0, -25), 4.2, (1, .93, .8), .06), ((60, 0, 120), 1.6, (.55, .75, 1), .5)):
        l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'SUN')); l.data.energy = e; l.data.color = c; l.data.angle = a; l.rotation_euler = [math.radians(x) for x in rot]; sc.collection.objects.link(l)
    w = sc.world = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .62, .7, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 32; sc.cycles.use_denoising = False; sc.view_settings.view_transform = 'Standard'
    sc.render.resolution_x = sc.render.resolution_y = 384; sc.render.film_transparent = True; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.render.filepath = os.path.join(OUT, 'b-' + id + '.png'); bpy.ops.render.render(write_still=True); print('ICON', id)
