# Sabotase Dapur — hero kitchen assets, built fresh in-session with Blender.
# Every asset is modelled from primitives here; nothing is copied from any
# other entry. Units are metres; each asset's origin sits at floor centre,
# front faces Blender +Y (which becomes three.js +Z after GLB export).
# Run: blender --background --python build_assets.py -- <outdir>
import bpy
import math
import os
import sys

argv = sys.argv[sys.argv.index('--') + 1:]
OUTDIR = argv[0]
os.makedirs(OUTDIR, exist_ok=True)

# ---------------------------------------------------------------- helpers
def mat(name, rgb, rough=0.85, metal=0.0, emit=None, emit_strength=0.0):
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1.0)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit is not None:
        b.inputs['Emission Color'].default_value = (*emit, 1.0)
        b.inputs['Emission Strength'].default_value = emit_strength
    return m

WOOD_DARK = mat('wood_dark', (0.42, 0.29, 0.18))
WOOD_MID = mat('wood_mid', (0.54, 0.37, 0.23))
WOOD_LIGHT = mat('wood_light', (0.72, 0.54, 0.35))
CREAM = mat('cream', (0.91, 0.86, 0.75))
IRON = mat('iron', (0.23, 0.23, 0.25), rough=0.55, metal=0.6)
IRON_DARK = mat('iron_dark', (0.16, 0.16, 0.18), rough=0.6, metal=0.5)
STEEL = mat('steel', (0.79, 0.81, 0.84), rough=0.3, metal=0.9)
TERRA = mat('terracotta', (0.66, 0.32, 0.16), rough=0.7)
GLOW = mat('oven_glow', (0.35, 0.10, 0.02), rough=0.4,
           emit=(1.0, 0.45, 0.12), emit_strength=3.0)
BRASS = mat('brass', (0.79, 0.64, 0.15), rough=0.35, metal=0.85)
STRAW = mat('straw', (0.85, 0.73, 0.42), rough=0.9)
SKIN = mat('skin', (0.88, 0.71, 0.56), rough=0.7)
SHIRT = mat('shirt', (0.29, 0.42, 0.54), rough=0.9)
OVERALL = mat('overalls', (0.24, 0.29, 0.42), rough=0.9)
BOOTS = mat('boots', (0.23, 0.16, 0.10), rough=0.8)
TURKEY_BODY = mat('turkey_body', (0.48, 0.29, 0.16), rough=0.9)
TURKEY_WING = mat('turkey_wing', (0.37, 0.23, 0.12), rough=0.9)
FEATHER_ORANGE = mat('feather_orange', (0.79, 0.48, 0.18), rough=0.85)
FEATHER_RED = mat('feather_red', (0.66, 0.24, 0.16), rough=0.85)
FEATHER_GOLD = mat('feather_gold', (0.85, 0.64, 0.25), rough=0.85)
TURKEY_HEAD = mat('turkey_head', (0.85, 0.79, 0.66), rough=0.8)
BEAK = mat('beak', (0.91, 0.63, 0.23), rough=0.6)
WATTLE = mat('wattle', (0.69, 0.19, 0.19), rough=0.7)
CORN_YELLOW = mat('corn_yellow', (0.91, 0.76, 0.23), rough=0.6)
HUSK = mat('husk', (0.35, 0.54, 0.23), rough=0.9)
LANTERN_GLASS = mat('lantern_glass', (0.9, 0.8, 0.4), rough=0.3,
                    emit=(1.0, 0.82, 0.25), emit_strength=2.5)
DARK = mat('dark', (0.08, 0.08, 0.09), rough=0.9)

def box(name, size, loc, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.dimensions = size
    o.data.materials.append(material)
    return o

def cyl(name, radius, depth, loc, material, rot=(0, 0, 0), vertices=16):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth,
                                        location=loc, rotation=rot, vertices=vertices)
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(material)
    return o

def sphere(name, radius, loc, material, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=loc,
                                         segments=20, ring_count=14)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(material)
    return o

def cone(name, r1, r2, depth, loc, material, rot=(0, 0, 0), vertices=16):
    bpy.ops.mesh.primitive_cone_add(radius1=r1, radius2=r2, depth=depth,
                                    location=loc, rotation=rot, vertices=vertices)
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(material)
    return o

def clear_scene():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()

def export_asset(name, objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    path = os.path.join(OUTDIR, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB',
                              use_selection=True, export_yup=True)
    print('EXPORTED', path, os.path.getsize(path), 'bytes')

def set_origin(obj, loc):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.context.scene.cursor.location = loc
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')

# ---------------------------------------------------------------- oven
def build_oven():
    o = []
    o.append(box('oven_body', (2.2, 1.5, 1.9), (0, 0, 0.95), IRON_DARK))
    o.append(box('oven_top', (2.3, 1.6, 0.12), (0, 0, 1.96), IRON))
    o.append(box('oven_door', (1.6, 0.10, 1.10), (0, 0.76, 1.00), IRON))
    o.append(box('oven_window', (1.20, 0.06, 0.70), (0, 0.82, 1.00), GLOW))
    o.append(box('oven_handle', (1.4, 0.08, 0.08), (0, 0.84, 1.62), STEEL))
    o.append(cyl('oven_chimney', 0.18, 1.0, (0.70, -0.30, 2.45), IRON_DARK))
    o.append(cyl('oven_chimney_cap', 0.26, 0.08, (0.70, -0.30, 2.98), IRON))
    for i, kx in enumerate((-0.5, 0.0, 0.5)):
        o.append(cyl('oven_knob_%d' % i, 0.07, 0.08, (kx, 0.80, 1.80), BRASS,
                     rot=(math.pi / 2, 0, 0)))
    for lx in (-0.95, 0.95):
        for ly in (-0.6, 0.6):
            o.append(box('oven_leg', (0.14, 0.14, 0.18), (lx, ly, 0.09), IRON_DARK))
    export_asset('oven', o)

# ---------------------------------------------------------------- big table
def build_table():
    o = []
    o.append(box('table_top', (4.4, 2.0, 0.12), (0, 0, 0.95), WOOD_MID))
    o.append(box('table_apron_long', (4.0, 0.10, 0.18), (0, 0.85, 0.80), WOOD_DARK))
    o.append(box('table_apron_long2', (4.0, 0.10, 0.18), (0, -0.85, 0.80), WOOD_DARK))
    for lx in (-2.0, 2.0):
        for ly in (-0.85, 0.85):
            o.append(box('table_leg', (0.20, 0.20, 0.90), (lx, ly, 0.45), WOOD_DARK))
    o.append(cyl('table_plate', 0.34, 0.05, (-1.3, 0.3, 1.04), CREAM))
    o.append(sphere('table_loaf', 0.28, (1.2, -0.4, 1.10), WOOD_LIGHT, scale=(1.4, 0.8, 0.55)))
    o.append(cyl('table_pot', 0.22, 0.30, (1.5, 0.5, 1.16), IRON))
    export_asset('table', o)

# ---------------------------------------------------------------- carving knife
def build_knife():
    o = []
    o.append(box('knife_blade', (0.14, 0.65, 0.03), (0, 0.20, 0.02), STEEL))
    o.append(cone('knife_tip', 0.07, 0.0, 0.18, (0, 0.60, 0.02), STEEL,
                  rot=(math.pi / 2, 0, 0)))
    o.append(box('knife_handle', (0.12, 0.30, 0.05), (0, -0.28, 0.02), WOOD_DARK))
    o.append(cyl('knife_rivet', 0.02, 0.06, (0, -0.20, 0.02), BRASS,
                 rot=(math.pi / 2, 0, 0)))
    export_asset('knife', o)

# ---------------------------------------------------------------- pantry
def build_pantry():
    o = []
    o.append(box('pantry_body', (2.4, 1.0, 2.6), (0, 0, 1.30), WOOD_DARK))
    o.append(box('pantry_top', (2.5, 1.1, 0.10), (0, 0, 2.65), WOOD_MID))
    o.append(box('pantry_door_l', (1.10, 0.06, 2.20), (-0.57, 0.52, 1.30), CREAM))
    o.append(box('pantry_door_r', (1.10, 0.06, 2.20), (0.57, 0.52, 1.30), CREAM))
    o.append(sphere('pantry_knob_l', 0.05, (-0.12, 0.58, 1.30), BRASS))
    o.append(sphere('pantry_knob_r', 0.05, (0.12, 0.58, 1.30), BRASS))
    o.append(box('pantry_shelf', (2.2, 0.06, 0.06), (0, 0.54, 2.0), WOOD_MID))
    export_asset('pantry', o)

# ---------------------------------------------------------------- cage (door origin at hinge)
def build_cage():
    o = []
    o.append(box('cage_base', (1.4, 1.4, 0.15), (0, 0, 0.075), WOOD_DARK))
    o.append(box('cage_top', (1.4, 1.4, 0.10), (0, 0, 1.15), WOOD_MID))
    for cx in (-0.65, 0.65):
        for cy in (-0.65, 0.65):
            o.append(cyl('cage_post', 0.05, 1.05, (cx, cy, 0.62), IRON))
    for i in range(4):
        x = -0.45 + i * 0.30
        o.append(cyl('cage_bar_back', 0.03, 1.0, (x, -0.65, 0.62), IRON, vertices=8))
        o.append(cyl('cage_bar_side_l', 0.03, 1.0, (-0.65, x, 0.62), IRON, vertices=8))
        o.append(cyl('cage_bar_side_r', 0.03, 1.0, (0.65, x, 0.62), IRON, vertices=8))
    # front door: frame + bars, origin moved to the left hinge edge
    door = box('cage_door', (0.70, 0.06, 1.0), (0.35, 0.68, 0.62), IRON_DARK)
    o.append(door)
    for i in range(3):
        o.append(cyl('cage_door_bar', 0.025, 0.95, (0.15 + i * 0.20, 0.68, 0.62),
                     IRON, vertices=8))
    o.append(sphere('cage_door_knob', 0.05, (0.62, 0.74, 0.62), BRASS))
    set_origin(door, (0.0, 0.68, 0.62))
    export_asset('cage', o)

# ---------------------------------------------------------------- crate
def build_crate():
    o = []
    o.append(box('crate_body', (0.9, 0.9, 0.9), (0, 0, 0.45), WOOD_MID))
    o.append(box('crate_slat_top', (0.96, 0.20, 0.06), (0, 0, 0.92), WOOD_DARK))
    o.append(box('crate_slat_top2', (0.20, 0.96, 0.06), (0, 0, 0.92), WOOD_DARK))
    o.append(box('crate_band', (0.96, 0.96, 0.08), (0, 0, 0.30), WOOD_DARK))
    export_asset('crate', o)

# ---------------------------------------------------------------- drawer / chest (stash point)
def build_drawer():
    o = []
    o.append(box('drawer_body', (1.8, 0.9, 1.0), (0, 0, 0.50), WOOD_DARK))
    o.append(box('drawer_top', (1.9, 1.0, 0.08), (0, 0, 1.04), WOOD_MID))
    o.append(box('drawer_front_top', (1.6, 0.06, 0.38), (0, 0.46, 0.72), WOOD_MID))
    o.append(box('drawer_front_bot', (1.6, 0.06, 0.38), (0, 0.46, 0.28), WOOD_MID))
    o.append(sphere('drawer_knob_top', 0.05, (0, 0.52, 0.72), BRASS))
    o.append(sphere('drawer_knob_bot', 0.05, (0, 0.52, 0.28), BRASS))
    export_asset('drawer', o)

# ---------------------------------------------------------------- back door (panel origin at hinge)
def build_door():
    o = []
    o.append(box('door_frame_l', (0.16, 0.2, 2.8), (-0.88, 0, 1.40), WOOD_DARK))
    o.append(box('door_frame_r', (0.16, 0.2, 2.8), (0.88, 0, 1.40), WOOD_DARK))
    o.append(box('door_lintel', (1.92, 0.2, 0.16), (0, 0, 2.80), WOOD_DARK))
    panel = box('door_panel', (1.60, 0.12, 2.60), (0.0, 0, 1.30), WOOD_MID)
    o.append(panel)
    o.append(box('door_panel_mid', (1.60, 0.04, 0.10), (0, 0.08, 1.30), WOOD_DARK))
    o.append(sphere('door_knob', 0.07, (0.62, 0.10, 1.25), BRASS))
    set_origin(panel, (-0.80, 0, 1.30))
    export_asset('door', o)

# ---------------------------------------------------------------- turkey (faces +Y)
def build_turkey():
    o = []
    o.append(sphere('turkey_body', 0.42, (0, 0, 0.48), TURKEY_BODY, scale=(0.85, 1.15, 0.95)))
    # tail fan: five flattened cones fanning at the back (-Y), tilted up
    tail_mats = [FEATHER_ORANGE, FEATHER_RED, FEATHER_GOLD, FEATHER_RED, FEATHER_ORANGE]
    for i, tm in enumerate(tail_mats):
        ang = (i - 2) * 0.38
        x = math.sin(ang) * 0.42
        y = -0.42 - math.cos(ang) * 0.10
        o.append(cone('turkey_tail_%d' % i, 0.16, 0.02, 0.55, (x, y, 0.72), tm,
                      rot=(math.radians(-115), 0, -ang), vertices=8))
    o.append(sphere('turkey_wing_l', 0.20, (-0.38, 0.05, 0.50), TURKEY_WING,
                    scale=(0.45, 1.0, 1.1)))
    o.append(sphere('turkey_wing_r', 0.20, (0.38, 0.05, 0.50), TURKEY_WING,
                    scale=(0.45, 1.0, 1.1)))
    o.append(sphere('turkey_head', 0.21, (0, 0.42, 0.82), TURKEY_HEAD))
    o.append(cone('turkey_beak', 0.07, 0.0, 0.18, (0, 0.60, 0.80), BEAK,
                  rot=(math.pi / 2, 0, 0)))
    o.append(sphere('turkey_wattle', 0.06, (0, 0.52, 0.68), WATTLE, scale=(0.7, 0.7, 1.3)))
    o.append(sphere('turkey_eye_l', 0.035, (-0.09, 0.52, 0.92), DARK))
    o.append(sphere('turkey_eye_r', 0.035, (0.09, 0.52, 0.92), DARK))
    for lx in (-0.14, 0.14):
        o.append(cyl('turkey_leg', 0.035, 0.22, (lx, 0, 0.11), BEAK, vertices=8))
        o.append(box('turkey_foot', (0.16, 0.20, 0.03), (lx, 0.03, 0.015), BEAK))
    export_asset('turkey', o)

# ---------------------------------------------------------------- Bram the farmer (faces +Y, lantern in right hand)
def build_bram():
    o = []
    for lx in (-0.16, 0.16):
        o.append(cyl('bram_leg', 0.09, 0.55, (lx, 0, 0.30), OVERALL, vertices=10))
        o.append(box('bram_boot', (0.16, 0.32, 0.12), (lx, 0.04, 0.06), BOOTS))
    o.append(box('bram_torso', (0.66, 0.38, 0.75), (0, 0, 1.02), SHIRT))
    o.append(box('bram_overalls', (0.60, 0.06, 0.55), (0, 0.20, 1.00), OVERALL))
    o.append(box('bram_belt', (0.68, 0.40, 0.08), (0, 0, 0.72), BOOTS))
    # left arm hanging, right arm bent forward holding the lantern
    o.append(cyl('bram_arm_l', 0.08, 0.55, (-0.40, 0, 1.05), SHIRT,
                 rot=(0, 0, 0.25), vertices=10))
    o.append(cyl('bram_arm_r', 0.08, 0.50, (0.40, 0.18, 1.10), SHIRT,
                 rot=(math.radians(50), 0, -0.35), vertices=10))
    o.append(sphere('bram_hand_l', 0.09, (-0.47, 0, 0.78), SKIN))
    o.append(sphere('bram_hand_r', 0.09, (0.44, 0.34, 1.02), SKIN))
    o.append(sphere('bram_head', 0.22, (0, 0, 1.62), SKIN))
    o.append(cone('bram_nose', 0.05, 0.0, 0.14, (0, 0.20, 1.60), SKIN,
                  rot=(math.pi / 2, 0, 0)))
    o.append(box('bram_beard', (0.26, 0.06, 0.14), (0, 0.16, 1.46), WOOD_LIGHT))
    o.append(sphere('bram_eye_l', 0.03, (-0.08, 0.18, 1.66), DARK))
    o.append(sphere('bram_eye_r', 0.03, (0.08, 0.18, 1.66), DARK))
    # straw hat: wide disc + dome
    o.append(cyl('bram_hat_brim', 0.42, 0.04, (0, 0, 1.80), STRAW, vertices=20))
    o.append(cone('bram_hat_top', 0.24, 0.10, 0.22, (0, 0, 1.92), STRAW, vertices=20))
    # lantern hanging from the right hand (origin at its top for swing)
    lan = box('bram_lantern_frame', (0.16, 0.16, 0.26), (0.44, 0.34, 0.78), IRON_DARK)
    o.append(lan)
    o.append(box('bram_lantern_glass', (0.11, 0.11, 0.18), (0.44, 0.34, 0.78), LANTERN_GLASS))
    o.append(cyl('bram_lantern_handle', 0.02, 0.10, (0.44, 0.34, 0.95), IRON_DARK,
                 rot=(0, math.pi / 2, 0), vertices=8))
    set_origin(lan, (0.44, 0.34, 0.93))
    export_asset('bram', o)

# ---------------------------------------------------------------- corn pickup
def build_corn():
    o = []
    o.append(cyl('corn_cob', 0.09, 0.45, (0, 0, 0.10), CORN_YELLOW,
                 rot=(math.pi / 2, 0, 0), vertices=12))
    o.append(cone('corn_tip', 0.09, 0.0, 0.12, (0, 0.28, 0.10), CORN_YELLOW,
                  rot=(math.pi / 2, 0, 0), vertices=12))
    o.append(cone('corn_husk_l', 0.10, 0.01, 0.30, (-0.08, -0.22, 0.10), HUSK,
                  rot=(math.radians(115), 0, 0.5), vertices=8))
    o.append(cone('corn_husk_r', 0.10, 0.01, 0.30, (0.08, -0.22, 0.10), HUSK,
                  rot=(math.radians(115), 0, -0.5), vertices=8))
    export_asset('corn', o)

# ---------------------------------------------------------------- run
clear_scene()
build_oven()
build_table()
build_knife()
build_pantry()
build_cage()
build_crate()
build_drawer()
build_door()
build_turkey()
build_bram()
build_corn()
print('ALL ASSETS DONE')
