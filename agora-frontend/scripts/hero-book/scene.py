"""Cena do livro Ágora. Uso:
blender -b -P scene.py -- <pasta_assets> <saida> [preview|full] [frames...]
"""
import bpy, math, random, sys, os
from mathutils import Vector, Euler

argv = sys.argv[sys.argv.index('--') + 1:]
ASSETS, OUT, MODE = argv[0], argv[1], argv[2]
ONLY = [int(x) for x in argv[3:]]

FPS, END = 30, 300
random.seed(11)

# ── limpa ─────────────────────────────────────────────────────────────
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
scn.frame_start, scn.frame_end = 1, END
scn.render.fps = FPS

def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)

def ease(f, a, b):
    return smooth((f - a) / (b - a))

# ── materiais ─────────────────────────────────────────────────────────
def mat_basic(name, color, rough=0.5, metal=0.0, emit=None, emit_s=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = emit_s
    return m

def mat_cloth():
    m = mat_basic('cloth', (0.026, 0.075, 0.048), rough=0.72)
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 900
    noise.inputs['Detail'].default_value = 2
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.08
    nt.links.new(noise.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    b.inputs['Sheen Weight'].default_value = 0.3
    return m

def mat_image(name, path, alpha=False, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(path)
    tex.interpolation = 'Cubic'
    nt.links.new(tex.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.55
    if emit:
        nt.links.new(tex.outputs['Color'], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = emit
    if alpha:
        nt.links.new(tex.outputs['Alpha'], b.inputs['Alpha'])
        try:
            m.surface_render_method = 'BLENDED'
        except Exception:
            pass
    return m

def mat_pages(path):
    """Topo com a textura de página; laterais com listras finas (borda das folhas)."""
    m = bpy.data.materials.new('pages')
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = 0.8
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(path)
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(geo.outputs['Normal'], sep.inputs['Vector'])
    # normal em coordenadas de objeto: usa Texture Coordinate -> Object não dá normal; usa vetor transformado
    vt = nt.nodes.new('ShaderNodeVectorTransform')
    vt.vector_type = 'NORMAL'
    vt.convert_from = 'WORLD'
    vt.convert_to = 'OBJECT'
    nt.links.new(geo.outputs['Normal'], vt.inputs['Vector'])
    nt.links.new(vt.outputs['Vector'], sep.inputs['Vector'])
    absn = nt.nodes.new('ShaderNodeMath'); absn.operation = 'ABSOLUTE'
    nt.links.new(sep.outputs['Z'], absn.inputs[0])
    gt = nt.nodes.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'
    gt.inputs[1].default_value = 0.5
    nt.links.new(absn.outputs[0], gt.inputs[0])
    tc = nt.nodes.new('ShaderNodeTexCoord')
    wave = nt.nodes.new('ShaderNodeTexWave')
    wave.wave_type = 'BANDS'
    wave.bands_direction = 'Z'
    wave.inputs['Scale'].default_value = 220
    wave.inputs['Distortion'].default_value = 2
    wave.inputs['Detail'].default_value = 1
    nt.links.new(tc.outputs['Object'], wave.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (0.62, 0.55, 0.43, 1)
    ramp.color_ramp.elements[1].color = (0.86, 0.80, 0.68, 1)
    nt.links.new(wave.outputs['Fac'], ramp.inputs['Fac'])
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    nt.links.new(gt.outputs[0], mix.inputs['Factor'])
    nt.links.new(ramp.outputs['Color'], mix.inputs['A'])
    nt.links.new(tex.outputs['Color'], mix.inputs['B'])
    nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    return m

M_CLOTH = mat_cloth()
M_GOLD = mat_basic('gold', (0.80, 0.60, 0.30), rough=0.32, metal=1.0)
M_PAGES = mat_pages(os.path.join(ASSETS, 'page.png'))
M_PAGE_SHEET = mat_image('sheet', os.path.join(ASSETS, 'page.png'))
M_BACKDROP = mat_basic('backdrop', (0.30, 0.285, 0.26), rough=0.9)

# ── helpers de malha ──────────────────────────────────────────────────
def box(name, size, loc, mat, parent=None, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(mat)
    if bevel:
        mod = o.modifiers.new('bevel', 'BEVEL'); mod.width = bevel; mod.segments = 3
    if parent:
        o.parent = parent
    return o

def empty(name, loc=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None)
    scn.collection.objects.link(o)
    o.location = loc
    if parent:
        o.parent = parent
    return o

# ── livro ─────────────────────────────────────────────────────────────
BW, BD = 1.40, 1.90        # largura (x) e altura (y) de cada metade
BOARD, BLOCK = 0.022, 0.115  # espessura da capa e do bloco de folhas

root = empty('book')
hingeR = empty('hingeR', parent=root)
hingeL = empty('hingeL', parent=root)
spineP = empty('spineP', parent=root)

# metade direita (fica): capa embaixo, folhas em cima, até z=-0.004
box('boardR', (BW, BD, BOARD), (BW / 2, 0, -0.004 - BLOCK - BOARD / 2), M_CLOTH, hingeR, 0.006)
box('blockR', (BW - 0.05, BD - 0.06, BLOCK), (BW / 2 - 0.005, 0, -0.004 - BLOCK / 2), M_PAGES, hingeR, 0.004)
# metade esquerda (abre): espelhada acima
box('blockL', (BW - 0.05, BD - 0.06, BLOCK), (BW / 2 - 0.005, 0, 0.004 + BLOCK / 2), M_PAGES, hingeL, 0.004)
boardL = box('boardL', (BW, BD, BOARD), (BW / 2, 0, 0.004 + BLOCK + BOARD / 2), M_CLOTH, hingeL, 0.006)

def top_sheet(name, z, parent, flip):
    bpy.ops.mesh.primitive_plane_add(size=1, location=(BW / 2 - 0.005, 0, z))
    o = bpy.context.object
    o.name = name
    o.scale = (BW - 0.06, BD - 0.07, 1)
    if flip:
        o.rotation_euler = (0, math.radians(180), 0)
    o.data.materials.append(M_PAGE_SHEET)
    o.parent = parent
    return o

top_sheet('topR', -0.0035, hingeR, False)
top_sheet('topL', 0.0035, hingeL, True)

# lombada: meio cilindro que gira metade do ângulo da capa
R_SP = BLOCK + BOARD + 0.004
bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=R_SP, depth=BD, location=(0, 0, 0),
                                    rotation=(math.radians(90), 0, 0))
sp = bpy.context.object
sp.name = 'spine'
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='DESELECT')
bpy.ops.object.mode_set(mode='OBJECT')
for v in sp.data.vertices:
    v.select = v.co.x > 0.001
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.delete(type='VERT')
bpy.ops.object.mode_set(mode='OBJECT')
sol = sp.modifiers.new('sol', 'SOLIDIFY'); sol.thickness = BOARD
sp.data.materials.append(M_CLOTH)
sp.parent = spineP

# título na capa
bpy.ops.object.text_add(location=(BW * 0.52, 0.18, 0.004 + BLOCK + BOARD + 0.0005))
t = bpy.context.object
t.data.body = 'projetos'
t.data.font = bpy.data.fonts.load('C:/Windows/Fonts/georgia.ttf')
t.data.size = 0.24
t.data.align_x = 'CENTER'
t.data.extrude = 0.0015
t.data.materials.append(M_GOLD)
t.parent = hingeL
# filete dourado
for i, (w, h) in enumerate([(BW - 0.22, BD - 0.22)]):
    z = 0.004 + BLOCK + BOARD + 0.0006
    for (cx, cy, sx, sy) in [(BW / 2, h / 2, w, 0.008), (BW / 2, -h / 2, w, 0.008),
                             (BW / 2 - w / 2, 0, 0.008, h), (BW / 2 + w / 2, 0, 0.008, h)]:
        box('frame', (sx, sy, 0.001), (cx, cy, z), M_GOLD, hingeL)

# folhas soltas que viram
sheets = []
for k in range(7):
    bpy.ops.mesh.primitive_plane_add(size=1, location=(BW / 2 - 0.02, 0, 0))
    s = bpy.context.object
    s.name = f'sheet{k}'
    s.scale = (BW - 0.07, BD - 0.08, 1)
    bpy.ops.object.transform_apply(scale=True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.subdivide(number_cuts=24)
    bpy.ops.object.mode_set(mode='OBJECT')
    s.data.materials.append(M_PAGE_SHEET)
    pivot = empty(f'sheetP{k}', parent=root)
    pivot.location = (0, 0, -0.003 - k * 0.0004)
    s.parent = pivot
    bend = s.modifiers.new('bend', 'SIMPLE_DEFORM')
    bend.deform_method = 'BEND'
    bend.deform_axis = 'Y'
    origin = empty(f'sheetO{k}', parent=pivot)
    bend.origin = origin
    sheets.append((pivot, bend))

# ── cards ─────────────────────────────────────────────────────────────
cards = []
CW, CH = 1.12, 1.12 * 1010 / 900
for i in range(3):
    bpy.ops.mesh.primitive_plane_add(size=1)
    c = bpy.context.object
    c.name = f'card{i}'
    c.scale = (CW, CH, 1)
    bpy.ops.object.transform_apply(scale=True)
    c.data.materials.append(mat_image(f'cardm{i}', os.path.join(ASSETS, f'card{i + 1}.png'), alpha=True, emit=0.18))
    c.parent = root
    cards.append(c)

# ── brilhos ───────────────────────────────────────────────────────────
M_SPARK_W = mat_basic('sparkw', (1, 0.85, 0.5), emit=(1.0, 0.82, 0.45), emit_s=30)
M_SPARK_G = mat_basic('sparkg', (0.6, 1, 0.8), emit=(0.55, 1.0, 0.72), emit_s=22)
sparks = []
for i in range(70):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1)
    p = bpy.context.object
    p.data.materials.append(M_SPARK_W if i % 3 else M_SPARK_G)
    p.parent = root
    sparks.append(dict(obj=p,
                       birth=random.uniform(110, 290),
                       life=random.uniform(50, 110),
                       x0=random.uniform(-0.5, 0.5), y0=random.uniform(-0.6, 0.6),
                       dx=random.uniform(-0.9, 0.9), dy=random.uniform(-0.4, 0.4),
                       rise=random.uniform(1.2, 2.6),
                       size=random.uniform(0.006, 0.016),
                       ph=random.uniform(0, 6.28)))

# ── cenário e luz ─────────────────────────────────────────────────────
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0))
bd = bpy.context.object
bd.scale = (40, 40, 1)
bpy.ops.object.transform_apply(scale=True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.subdivide(number_cuts=60)
bpy.ops.object.mode_set(mode='OBJECT')
for v in bd.data.vertices:  # curva o fundo (chão -> parede) atrás do livro
    y = v.co.y
    if y > 3:
        v.co.z = (y - 3) ** 1.6 * 0.6
bd.data.materials.append(M_BACKDROP)
bd.location = (0, 0, -0.35)
for poly in bd.data.polygons:
    poly.use_smooth = True

def area(name, loc, energy, size, color=(1, 1, 1), target=(0, 0, 0.3)):
    l = bpy.data.lights.new(name, 'AREA')
    l.energy, l.size, l.color = energy, size, color
    o = bpy.data.objects.new(name, l)
    scn.collection.objects.link(o)
    o.location = loc
    d = Vector(target) - Vector(loc)
    o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return o

area('key', (-4.5, -3.5, 5.5), 750, 7.0, (1.0, 0.95, 0.88))
area('fill', (5.0, -4.0, 2.0), 90, 5.0, (0.9, 0.95, 1.0))
area('rim', (2.0, 5.0, 4.0), 500, 2.5, (1.0, 0.88, 0.72))
glow_l = bpy.data.lights.new('glow', 'POINT')
glow_l.color = (1.0, 0.78, 0.42)
glow_l.shadow_soft_size = 0.4
glow = bpy.data.objects.new('glow', glow_l)
scn.collection.objects.link(glow)
glow.parent = root

world = bpy.data.worlds.new('w')
scn.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.16, 0.155, 0.145, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0

# ── câmera ────────────────────────────────────────────────────────────
cam_d = bpy.data.cameras.new('cam')
cam_d.lens = 42
cam = bpy.data.objects.new('cam', cam_d)
scn.collection.objects.link(cam)
scn.camera = cam
focus = empty('focus')
cam_d.dof.use_dof = True
cam_d.dof.focus_object = focus
cam_d.dof.aperture_fstop = 3.2

# ── animação (valores calculados por quadro) ──────────────────────────
OPEN_A, OPEN_B = 40, 150
POSE_CLOSED = Euler((math.radians(58), math.radians(-14), math.radians(-28)))
POSE_OPEN = Euler((math.radians(22), 0, 0))

def lerp(a, b, t):
    return a + (b - a) * t

def apply(f):
    # livro: pose e flutuação
    tp = ease(f, 10, 170)
    root.rotation_euler = Euler([lerp(a, b, tp) for a, b in zip(POSE_CLOSED, POSE_OPEN)])
    root.location = (lerp(0.55, 0.62, tp), lerp(0.0, 0.25, tp), 1.2 + 0.035 * math.sin(f / FPS * 1.6))
    # capa abre (eixo Y, para a esquerda) e a metade direita inclina um pouco (V)
    to = ease(f, OPEN_A, OPEN_B)
    hingeL.rotation_euler = (0, math.radians(-172 * to), 0)
    hingeR.rotation_euler = (0, math.radians(6 * ease(f, 110, 160)), 0)
    spineP.rotation_euler = (0, math.radians(-172 * to / 2 + 3 * ease(f, 110, 160)), 0)
    # folhas viram em sequência, curvando durante o voo
    for k, (pivot, bend) in enumerate(sheets):
        a, b = 92 + k * 13, 150 + k * 13
        ts = ease(f, a, b)
        target = 169 - k * 1.0
        rest_r = 6 * ease(f, 110, 160)
        ang = lerp(rest_r, -target + 0 * k, ts) if ts > 0 else rest_r
        pivot.rotation_euler = (0, math.radians(-target * ts + rest_r * (1 - ts)), 0)
        bend.angle = math.radians(-55 * math.sin(math.pi * ts))
        pivot.hide_render = ts <= 0
    # brilho interno
    glow_l.energy = 70 * ease(f, 95, 175) * (0.92 + 0.08 * math.sin(f * 0.35))
    glow.location = (0, 0, 0.35)
    # cards: saem da lombada e sobem em leque
    finals = [((0.05, -0.12, 1.36), (50, 0, -4)),
              ((-1.02, 0.05, 0.98), (48, 0, 9)),
              ((1.12, 0.15, 1.12), (46, 0, -11))]
    for i, c in enumerate(cards):
        a = 150 + i * 16
        tc = ease(f, a, a + 85)
        (fx, fy, fz), (rx, ry, rz) = finals[i]
        loc = Vector((lerp(0, fx, tc), lerp(0, fy, tc), lerp(0.05, fz, tc)))
        loc.z += 0.025 * math.sin(f / FPS * 1.4 + i) * tc
        c.location = loc
        c.rotation_euler = (math.radians(lerp(10, rx, tc)), math.radians(ry),
                            math.radians(lerp(0, rz, tc)))
        s = lerp(0.05, 1.0, tc)
        c.scale = (s, s, s)
        c.hide_render = tc <= 0.001
    # brilhos
    for sp_ in sparks:
        age = (f - sp_['birth']) / sp_['life']
        o = sp_['obj']
        if age < 0 or age > 1:
            o.hide_render = True
            continue
        o.hide_render = False
        rise = sp_['rise'] * age
        o.location = (sp_['x0'] + sp_['dx'] * age + 0.05 * math.sin(f * 0.1 + sp_['ph']),
                      sp_['y0'] + sp_['dy'] * age,
                      0.15 + rise)
        tw = 0.6 + 0.4 * math.sin(f * 0.45 + sp_['ph'])
        r = sp_['size'] * math.sin(math.pi * age) * tw
        o.scale = (r, r, r)
    # câmera: leve aproximação
    tcam = ease(f, 0, 300)
    cam.location = (lerp(-0.45, -0.35, tcam), lerp(-6.0, -7.7, tcam), lerp(2.5, 3.9, tcam))
    tgt = Vector((lerp(-0.15, -0.25, tcam), 0.3, lerp(1.2, 1.9, tcam)))
    cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
    focus.location = (0.6, 0.2, 1.3)

# ── render ────────────────────────────────────────────────────────────
for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try:
        scn.render.engine = eng
        break
    except TypeError:
        pass
ee = scn.eevee
ee.taa_render_samples = 16 if MODE == 'preview' else 48
for attr, val in (('use_shadows', True), ('use_raytracing', True), ('use_gtao', True)):
    try:
        setattr(ee, attr, val)
    except Exception:
        pass
scn.view_settings.view_transform = 'AgX'
scn.view_settings.look = 'AgX - Medium High Contrast'
scn.render.resolution_x, scn.render.resolution_y = (960, 540) if MODE == 'preview' else (1920, 1080)
scn.render.resolution_percentage = 100
scn.render.image_settings.file_format = 'PNG'
scn.render.film_transparent = False

# grava tudo em keyframes: o Blender avalia cada quadro do zero, sem estado velho
moving = [root, hingeL, hingeR, spineP, glow, cam, focus] + cards + [p for p, _ in sheets]
moving += [sp_['obj'] for sp_ in sparks]
bake_from = min(ONLY) if ONLY else 1
for f in range(1, END + 1):
    apply(f)
    for o in moving:
        o.keyframe_insert('location', frame=f)
        o.keyframe_insert('rotation_euler', frame=f)
        o.keyframe_insert('scale', frame=f)
        o.keyframe_insert('hide_render', frame=f)
    for k, (p, bend) in enumerate(sheets):
        p.children[0].keyframe_insert('modifiers["bend"].angle', frame=f)
    glow_l.keyframe_insert('energy', frame=f)
print('baked')

frames = ONLY or list(range(1, END + 1))
os.makedirs(OUT, exist_ok=True)
for f in frames:
    scn.frame_set(f)
    scn.render.filepath = os.path.join(OUT, f'f{f:04d}.png')
    bpy.ops.render.render(write_still=True)
print('DONE')
