# Ötüken - turns a generated building (GLB, ~300k triangles) into the game's light building model: about 5000 triangles
# and one small picture baked from the generated one, with a little painted-in shade.
#   blender -b --python tools/make-buildings.py -- <src dir with y-<id>.glb> <concept dir with y-<id>.png> <out dir> <preview dir> [id[:degrees] ...]
# Writes <out>/<id>.glb (one mesh, WebP picture, no normals: src/render/glb-models.js makes them) and <preview>/<id>.png.
import bpy, sys, os, math
import numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from skin import skin
argv = sys.argv[sys.argv.index('--') + 1:]
SRC, PIC, OUT, PRE = [os.path.abspath(p) for p in argv[:4]]; IDS = argv[4:]
SAT = dict(storage=.72, siege=.85); TRIS = dict(castle=6500, university=6000, market=6500, temple=6500, house=3200); VOX = {}; TEX = 768
os.makedirs(OUT, exist_ok=True); os.makedirs(PRE, exist_ok=True)

def pixels(im):
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(im.size[1], im.size[0], 4)

def gpu(sc):
    try:
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
        for d in p.devices: d.use = d.type == 'OPTIX'
        sc.cycles.device = 'GPU'
    except Exception as e: print('  cpu', e)

# the generated colours come out dark and dull: every channel's dark, middle and light tones are led to the concept picture's
def tone(rgb, got, name):
    i = bpy.data.images.load(os.path.join(PIC, 'y-' + name + '.png')); a = pixels(i)[..., :3]; bg = np.median(np.concatenate([a[-20:].reshape(-1, 3), a[:, :20].reshape(-1, 3)]), 0)
    fg = a[(np.abs(a - bg).max(2) > .12)]; q = [4, 20, 40, 60, 80, 96]; out = rgb.copy(); g = got & (rgb.max(2) > .02)
    la, lb = np.percentile(rgb[g].mean(1), q), np.percentile(fg.mean(1), q); L = rgb.mean(2); k = np.interp(L, np.r_[0, la, 1], np.r_[0, lb, 1]) / np.maximum(L, 1e-3)
    out = np.clip(rgb * np.clip(k, .8, 2.6)[..., None], 0, 1); m = out.mean(2, keepdims=True); print('  tone', la.round(2), lb.round(2)); return np.clip(m + (out - m) * SAT.get(name, 1.08), 0, 1)

def make(name, turn):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, 'y-' + name + '.glb'))
    hi = [o for o in bpy.data.objects if o.type == 'MESH']; bpy.ops.object.select_all(action='DESELECT')
    for o in hi: o.select_set(True)
    bpy.context.view_layer.objects.active = hi[0]
    if len(hi) > 1: bpy.ops.object.join()
    hi = bpy.context.view_layer.objects.active; hi.parent = None
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    hi.rotation_mode = 'XYZ'; hi.rotation_euler = (0, 0, math.radians(turn)); bpy.ops.object.transform_apply(rotation=True)
    co = np.empty(len(hi.data.vertices) * 3, np.float32); hi.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    lo, up = co.min(0), co.max(0); k = 10 / max(up[0] - lo[0], up[1] - lo[1]); co = (co - np.array([(lo[0] + up[0]) / 2, (lo[1] + up[1]) / 2, lo[2]])) * k   # (footprint 10: thinning works badly on tiny meshes)
    hi.data.vertices.foreach_set('co', co.ravel()); hi.data.update()
    # the low copy: one closed skin round the whole (the generated mesh has layers inside each other), thinned
    hi.data.calc_loop_triangles(); F = np.empty(len(hi.data.loop_triangles) * 3, np.int32); hi.data.loop_triangles.foreach_get('vertices', F)
    P, T = skin(co.astype(np.float64), F.reshape(-1, 3), VOX.get(name, .055))
    nz = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])[:, 2]; T = T[~((P[T][:, :, 2].max(1) < .16) & (nz < 0))]   # (nobody sees the underside)
    SC = 100; lowm = bpy.data.meshes.new('low'); lowm.from_pydata((P * SC).tolist(), [], T.tolist()); low = bpy.data.objects.new('low', lowm); sc.collection.objects.link(low)
    m = low.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, TRIS.get(name, 5000) / len(T))
    bpy.ops.object.select_all(action='DESELECT'); low.select_set(True); bpy.context.view_layer.objects.active = low
    bpy.ops.object.modifier_apply(modifier='d'); q = np.empty(len(lowm.vertices) * 3, np.float32); lowm.vertices.foreach_get('co', q); lowm.vertices.foreach_set('co', q / SC); lowm.update()
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.0025, area_weight=.3, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    # the picture: the generated one laid onto the low copy (as light), and how much sky each spot sees
    sc.render.engine = 'CYCLES'; gpu(sc); sc.cycles.samples = 8; sc.cycles.use_denoising = False
    for mt in hi.data.materials:
        nt = mt.node_tree; tx = next((nd for nd in nt.nodes if nd.type == 'TEX_IMAGE' and any(l.to_socket.name == 'Base Color' for s in nd.outputs for l in s.links)), None)
        em = nt.nodes.new('ShaderNodeEmission'); ou = next(nd for nd in nt.nodes if nd.type == 'OUTPUT_MATERIAL')
        if tx: nt.links.new(tx.outputs['Color'], em.inputs['Color']); nt.nodes.active = tx
        nt.links.new(em.outputs[0], ou.inputs['Surface'])
    mt = bpy.data.materials.new('b'); mt.use_nodes = True; lowm.materials.append(mt); nd = mt.node_tree.nodes.new('ShaderNodeTexImage'); mt.node_tree.nodes.active = nd
    im = bpy.data.images.new('c', TEX, TEX); nd.image = im; hi.select_set(True); low.select_set(True); bpy.context.view_layer.objects.active = low
    bk = sc.render.bake; bk.margin = 6
    bpy.ops.object.bake(type='EMIT', use_selected_to_active=True, cage_extrusion=.12, max_ray_distance=.4, margin=6)
    c = pixels(im).copy(); hi.select_set(False); hi.hide_render = True
    ao = bpy.data.images.new('a', TEX, TEX); nd.image = ao; sc.cycles.samples = 24; sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.light_settings.distance = 2.2
    bpy.ops.object.bake(type='AO', margin=6); a = pixels(ao)[..., :1]
    rgb = tone(np.clip(c[..., :3], 0, 1), c[..., :3].max(2) > .01, name); mx, mn = rgb.max(2), rgb.min(2); d = np.maximum(mx - mn, 1e-6); hue = ((rgb[..., 0] - rgb[..., 1]) / d + 4) * 60
    blue = (rgb[..., 2] >= mx - 1e-6) & ((mx - mn) / np.maximum(mx, 1e-6) > .42) & (hue > 200) & (hue < 278) & (mx > .2)
    out = np.clip(rgb, 0, 1) * (.66 + .34 * a)
    v = np.clip(mx[blue] * 1.15, .5, 1)[:, None]; out[blue] = v * np.array([.13, .34, 1.])   # (the banner blue the game repaints per player)
    im.pixels.foreach_set(np.concatenate([out, np.ones((TEX, TEX, 1))], 2).astype(np.float32).ravel()); im.update(); nd.image = im
    p = os.path.join(PRE, name + '.tex.png'); im.filepath_raw = p; im.file_format = 'PNG'; im.save()
    im = bpy.data.images.load(p); nd.image = im; bs = next(q for q in mt.node_tree.nodes if q.type == 'BSDF_PRINCIPLED'); mt.node_tree.links.new(nd.outputs['Color'], bs.inputs['Base Color'])
    look(sc, low, hi, name)
    bpy.data.objects.remove(hi); bpy.ops.object.select_all(action='DESELECT'); low.select_set(True)
    f = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=f, use_selection=True, export_normals=False, export_image_format='WEBP', export_image_quality=82, export_animations=False, export_yup=True)
    print('YAPI', name, 'ucgen', len(lowm.polygons), 'boy %.2f' % (max(q.co.z for q in lowm.vertices) / 10), 'mavi', int(blue.sum()), 'KB', os.path.getsize(f) // 1024); os.remove(p)

def look(sc, low, hi, name):
    sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'TEXTURE'; sh.show_shadows = True; sh.show_specular_highlight = False; sc.view_settings.view_transform = 'Standard'
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 14.5; sc.collection.objects.link(cam); sc.camera = cam
    N = 460; sc.render.resolution_x = sc.render.resolution_y = N; sc.render.resolution_percentage = 100; ims = []
    for d, big in (((.75, -1, .85), 1), ((.75, -1, .85), 0), ((0, -1, .15), 0), ((-1, .8, .85), 0)):   # the generated one; the light one: the game's angle, front, behind
        hi.hide_render = not big; low.hide_render = bool(big); d = Vector(d).normalized(); cam.location = Vector((0, 0, 4)) + d * 40; cam.data.clip_end = 200; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(PRE, name + '.r.png'); bpy.ops.render.render(write_still=True); i = bpy.data.images.load(sc.render.filepath); ims.append(pixels(i)); bpy.data.images.remove(i)
    os.remove(sc.render.filepath); a = np.concatenate(ims, 1); i = bpy.data.images.new('p', a.shape[1], N); i.pixels.foreach_set(a.ravel()); i.filepath_raw = os.path.join(PRE, name + '.png'); i.file_format = 'PNG'; i.save()

for s in IDS:
    n, _, t = s.partition(':'); make(n, float(t or 0))
