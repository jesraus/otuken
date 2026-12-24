import bpy, json, sys, math
from mathutils import Vector
W = 0; out = sys.argv[sys.argv.index('--') + 1]; res = int(sys.argv[sys.argv.index('--') + 2]); smp = int(sys.argv[sys.argv.index('--') + 3])
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
S = .01
def mat(name, col, metal, rough, bump=.25, scale=9, dark=.45, emit=0, ham=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links; b = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); b.inputs['Metallic'].default_value = metal
    tc = N.new('ShaderNodeTexCoord')
    def noise(sc, det, ro):
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = sc; n.inputs['Detail'].default_value = det; n.inputs['Roughness'].default_value = ro; L.new(tc.outputs['Object'], n.inputs['Vector']); return n.outputs['Fac']
    def ramp(f, a, b_, c0, c1):
        r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = a; r.color_ramp.elements[0].color = (*c0, 1); r.color_ramp.elements[1].position = b_; r.color_ramp.elements[1].color = (*c1, 1); L.new(f, r.inputs['Fac']); return r.outputs['Color']
    fine = noise(scale * 5, 6, .7); big = noise(scale * .35, 3, .5)
    c = ramp(fine, .30, .56, [x * dark for x in col], col); g = ramp(big, .35, .7, (.72, .74, .78), (1, 1, 1))
    def mul(a, b_, f):
        x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = f; L.new(a, x.inputs[6]); L.new(b_, x.inputs[7]); return x.outputs[2]
    ao = N.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .14; L.new(mul(mul(c, g, 1), ao.outputs['Color'], .85), b.inputs['Base Color'])
    rr = N.new('ShaderNodeMapRange'); rr.inputs[3].default_value = rough + .2; rr.inputs[4].default_value = rough - .1; L.new(fine, rr.inputs[0]); L.new(rr.outputs[0], b.inputs['Roughness'])
    v = N.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = scale * .62; v.feature = 'SMOOTH_F1'; v.inputs['Smoothness'].default_value = .35; L.new(tc.outputs['Object'], v.inputs['Vector'])   # hammer marks
    b1 = N.new('ShaderNodeBump'); b1.inputs['Strength'].default_value = ham; b1.inputs['Distance'].default_value = .09; L.new(v.outputs['Distance'], b1.inputs['Height'])
    b2 = N.new('ShaderNodeBump'); b2.inputs['Strength'].default_value = bump; b2.inputs['Distance'].default_value = .012; L.new(fine, b2.inputs['Height']); L.new(b1.outputs[0], b2.inputs['Normal']); L.new(b2.outputs[0], b.inputs['Normal'])
    if emit: b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = emit
    return m
steel = mat('steel', (.70, .655, .57), .92, .36, .5, 7, .38, 0, .55); edge = mat('edge', (.92, .87, .76), .92, .28, .25, 7, .7)
iron = mat('iron', (.17, .19, .215), .92, .4, .5, 6, .4, 0, .6); iedge = mat('iedge', (.62, .64, .65), .9, .3, .25, 6, .55)
stone = mat('stone', (.20, .195, .185), 0, .88, 1, 9, .45, 0, .25); sedge = mat('sedge', (.36, .35, .33), 0, .8, .8, 9, .5)
enam = mat('enam', (.02, .36, .44), 0, .25, .1, 10, .75, .9)
def shape(name, rings, z, depth, bev, m, me, off=0):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = depth; cu.bevel_depth = bev; cu.bevel_resolution = 0; cu.offset = -bev
    for r in rings:
        s = cu.splines.new('POLY'); s.points.add(len(r) - 1); s.use_cyclic_u = True
        for p, (x, y) in zip(s.points, r): p.co = (x * S, -y * S, 0, 1)
    o = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(o); o.location.z = z; bpy.context.view_layer.update()
    me_ = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); q = bpy.data.objects.new(name + 'm', me_); q.location.z = z; bpy.context.collection.objects.link(q); bpy.data.objects.remove(o)
    me_.materials.clear(); me_.materials.append(m); me_.materials.append(me)
    for p in me_.polygons: p.material_index = 1 if .2 < abs(p.normal.z) < .97 else 0; p.use_smooth = False
    return q

def SUN(d, e, col):
    l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.color = col; l.angle = .25; o = bpy.data.objects.new('s', l); o.rotation_euler = Vector(d).to_track_quat('Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
bright = mat('bright', (.62, .62, .60), .92, .33, .35, 7, .6, 0, .3); bedge = mat('bedge', (.95, .93, .88), .9, .28, .2, 7, .8)
turk = mat('turk', (.03, .42, .50), 0, .28, .15, 10, .8, .55)

sys.path.insert(0, '.'); from sekil import IC
KEYS = list(IC); COL = 8; CELL = 128; rows = -(-len(KEYS) // COL); PW, PH = COL * CELL, rows * CELL
gold = mat('gold', (.62, .43, .17), .9, .36, .4, 7, .5, 0, .4); gedge = mat('gedge', (.92, .74, .42), .9, .3, .2, 7, .8)
red = mat('red', (.50, .05, .045), 0, .3, .2, 10, .7, .25); green = mat('green', (.06, .28, .13), 0, .4, .3, 9, .6, .25); grn2 = mat('grn2', (.16, .46, .22), 0, .35, .2, 9, .7, .2)
bone = mat('bone', (.66, .60, .47), 0, .6, .5, 9, .62, 0, .2); bone2 = mat('bone2', (.86, .82, .70), 0, .5, .3, 9, .8)
MT = {'S': (bright, bedge), 'I': (iron, iedge), 'T': (turk, turk), 'G': (gold, gedge), 'R': (red, red), 'Y': (green, grn2), 'W': (bone, bone2)}
def area(P): return sum(P[i - 1][0] * P[i][1] - P[i][0] * P[i - 1][1] for i in range(len(P)))
for i, k in enumerate(KEYS):
    ox, oy = (i % COL) * CELL + 14, (i // COL) * CELL + 14
    for j, (m, z, rings) in enumerate(IC[k]):
        rs = []
        for q, r in enumerate(rings):
            if (area(r) > 0) != (q == 0): r = r[::-1]
            rs.append([(ox + x, oy + y) for x, y in r])
        shape(k + str(j), rs, z, .05, .032 if m not in 'T' else .02, *MT[m])
def light(loc, size, e, col, tgt=(0, 0, 0)):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = size; l.color = col; o = bpy.data.objects.new('l', l); o.location = loc; o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
SUN((-.35, .85, .75), 3.4, (1, .95, .86)); SUN((.8, -.3, .5), 1.0, (.55, .78, 1))
# what the metal mirrors: a dark sky with a few bright bands
w = bpy.data.worlds.new('w'); w.use_nodes = True; N = w.node_tree.nodes; L = w.node_tree.links; bg = next(n for n in N if n.type == 'BACKGROUND'); sc = bpy.context.scene; sc.world = w
tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, .7); wv = N.new('ShaderNodeTexWave'); wv.inputs['Scale'].default_value = .55; wv.inputs['Distortion'].default_value = 2.2; wv.inputs['Detail'].default_value = 1; L.new(tc.outputs['Generated'], mp.inputs['Vector']); L.new(mp.outputs[0], wv.inputs['Vector'])
r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .25; r.color_ramp.elements[0].color = (.03, .045, .07, 1); r.color_ramp.elements[1].position = .85; r.color_ramp.elements[1].color = (.95, .93, .88, 1); L.new(wv.outputs['Color'], r.inputs['Fac']); L.new(r.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .75
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = PW * S; cam.location = (PW / 2 * S, -PH / 2 * S, 12); bpy.context.collection.objects.link(cam); sc.camera = cam
sc.render.resolution_x = PW * res // 100; sc.render.resolution_y = PH * res // 100; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = smp; sc.cycles.use_denoising = True; sc.render.film_transparent = True; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = out
bpy.ops.render.render(write_still=True)
