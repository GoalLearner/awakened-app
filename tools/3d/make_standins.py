"""Phase 4 stand-in fighters for the DEBUG_3D_BATTLE prototype.

Run:  blender --background --factory-startup --python tools/3d/make_standins.py -- <repo root>
Out:  assets/3d/juggernaut.glb, assets/3d/hunter.glb

Each model is built from primitives (rigid parts parented to bones, no skinning: small files, no weight
painting), coloured from the painted art (the Eternal Juggernaut's bronze, crimson and teal; the hunter's
steel and violet). Four actions per model, named for the battle's event contract:
  idle (loops), attack, hit, death.
Blender is Z-up and faces -Y; the glTF exporter turns that into Y-up facing +Z.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

ROOT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else os.getcwd()
OUT = os.path.join(ROOT, 'assets', '3d')
os.makedirs(OUT, exist_ok=True)
FPS = 30


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS


def mat(name, rgb, metal=0.0, rough=0.6, emit=None, strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*rgb, 1.0)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1.0)
        b.inputs['Emission Strength'].default_value = strength
    return m


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def part(kind, name, loc, scale, material, rot=(0, 0, 0)):
    if kind == 'cube':
        bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    elif kind == 'cyl':
        bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=0.5, depth=1, location=loc, rotation=rot)
    elif kind == 'sphere':
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.5, location=loc, rotation=rot)
    elif kind == 'cone':
        bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.5, radius2=0.0, depth=1, location=loc, rotation=rot)
    elif kind == 'torus':
        bpy.ops.mesh.primitive_torus_add(major_radius=0.5, minor_radius=0.14, major_segments=12, minor_segments=6, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if kind in ('sphere', 'cyl', 'torus'):
        bpy.ops.object.shade_smooth()
    o.data.materials.append(material)
    return o


def armature(name, bones):
    """bones: list of (name, head, tail, parent)."""
    bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 0))
    arm = bpy.context.active_object
    arm.name = name
    eb = arm.data.edit_bones
    eb.remove(eb[0])
    for bname, head, tail, parent in bones:
        b = eb.new(bname)
        b.head, b.tail = Vector(head), Vector(tail)
        if parent:
            b.parent = eb[parent]
            b.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    return arm


def bind(arm, obj, bone):
    bpy.context.view_layer.update()
    mw = obj.matrix_world.copy()
    obj.parent = arm
    obj.parent_type = 'BONE'
    obj.parent_bone = bone
    bpy.context.view_layer.update()
    obj.matrix_world = mw


# ── animation: keys on pose bones, one action per clip, each pushed to its own NLA track ──
def clip(arm, name, frames, keys, loop=False):
    """keys: {frame: {bone: {'rot': (x, y, z) degrees, 'loc': (x, y, z)}}}; bones not named rest."""
    arm.animation_data_create()
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm.animation_data.action = act
    pb = arm.pose.bones
    names = [b.name for b in pb]
    for f in sorted(keys):
        for bname in names:
            k = keys[f].get(bname, {})
            p = pb[bname]
            p.rotation_mode = 'XYZ'
            p.rotation_euler = tuple(math.radians(v) for v in k.get('rot', (0, 0, 0)))
            p.location = k.get('loc', (0, 0, 0))
            p.keyframe_insert('rotation_euler', frame=f)
            p.keyframe_insert('location', frame=f)
    arm.animation_data.action = None
    tr = arm.animation_data.nla_tracks.new()
    tr.name = name
    st = tr.strips.new(name, 1, act)
    st.extrapolation = 'NOTHING'
    tr.mute = True
    return act


def export(path):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True,
        export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True,
        export_frame_range=False, export_nla_strips=True, export_def_bones=False,
        export_apply=True, export_yup=True, export_texcoords=False, export_normals=True,
        export_materials='EXPORT', export_cameras=False, export_lights=False)
    print('[standin] wrote', path, os.path.getsize(path), 'bytes')


HUMAN = [
    ('root', (0, 0, 0), (0, 0, 0.25), None),
    ('hips', (0, 0, 1.0), (0, 0, 1.15), 'root'),
    ('spine', (0, 0, 1.15), (0, 0, 1.55), 'hips'),
    ('head', (0, 0, 1.62), (0, 0, 1.95), 'spine'),
    ('arm.L', (0.36, 0, 1.5), (0.62, 0, 1.18), 'spine'),
    ('fore.L', (0.62, 0, 1.18), (0.74, -0.05, 0.86), 'arm.L'),
    ('arm.R', (-0.36, 0, 1.5), (-0.62, 0, 1.18), 'spine'),
    ('fore.R', (-0.62, 0, 1.18), (-0.74, -0.05, 0.86), 'arm.R'),
    ('leg.L', (0.17, 0, 1.0), (0.19, 0, 0.52), 'hips'),
    ('shin.L', (0.19, 0, 0.52), (0.19, 0, 0.06), 'leg.L'),
    ('leg.R', (-0.17, 0, 1.0), (-0.19, 0, 0.52), 'hips'),
    ('shin.R', (-0.19, 0, 0.52), (-0.19, 0, 0.06), 'leg.R'),
]


def standard_clips(arm, heavy):
    s = 1.35 if heavy else 1.0   # the Juggernaut moves bigger and slower
    clip(arm, 'idle', 60, {
        1: {'spine': {'rot': (0, 0, 0)}, 'hips': {'loc': (0, 0, 0)}},
        31: {'spine': {'rot': (3 * s, 0, 0)}, 'hips': {'loc': (0, 0, -0.02 * s)}, 'arm.L': {'rot': (0, 4, 0)}, 'arm.R': {'rot': (0, -4, 0)}},
        61: {'spine': {'rot': (0, 0, 0)}, 'hips': {'loc': (0, 0, 0)}},
    }, loop=True)
    f = int(6 * s)
    clip(arm, 'attack', 30, {
        1: {},
        1 + f: {'spine': {'rot': (-14 * s, 0, 8)}, 'arm.R': {'rot': (-150, 0, -20)}, 'fore.R': {'rot': (-30, 0, 0)}, 'root': {'loc': (0, 0.12, 0)}},
        1 + f * 2: {'spine': {'rot': (22, 0, -10)}, 'arm.R': {'rot': (40, 0, 10)}, 'fore.R': {'rot': (-10, 0, 0)}, 'root': {'loc': (0, -0.55 * s, 0)},
                    'leg.L': {'rot': (-30, 0, 0)}, 'shin.L': {'rot': (25, 0, 0)}, 'leg.R': {'rot': (18, 0, 0)}},
        1 + f * 4: {},
    })
    clip(arm, 'hit', 18, {
        1: {},
        4: {'spine': {'rot': (-18, 0, 6)}, 'head': {'rot': (-14, 0, 0)}, 'root': {'loc': (0, 0.22, 0)}, 'arm.L': {'rot': (0, 20, 0)}, 'arm.R': {'rot': (0, -20, 0)}},
        18: {},
    })
    clip(arm, 'death', 48, {
        1: {},
        12: {'spine': {'rot': (-12, 0, 0)}, 'head': {'rot': (-20, 0, 0)}, 'leg.L': {'rot': (-20, 0, 0)}, 'shin.L': {'rot': (40, 0, 0)}},
        30: {'root': {'rot': (-82, 0, 0), 'loc': (0, 0.2, 0)}, 'spine': {'rot': (-10, 0, 0)}, 'arm.L': {'rot': (0, 60, 0)}, 'arm.R': {'rot': (0, -60, 0)}},
        48: {'root': {'rot': (-90, 0, 0), 'loc': (0, 0.25, 0)}, 'spine': {'rot': (-6, 0, 0)}, 'arm.L': {'rot': (0, 70, 0)}, 'arm.R': {'rot': (0, -70, 0)}},
    })


def juggernaut():
    reset()
    bronze = mat('bronze', srgb('#a0772f'), metal=0.85, rough=0.38)
    dark = mat('ironbrown', srgb('#3d2c21'), metal=0.4, rough=0.7)
    crimson = mat('crimson', srgb('#8b1e3f'), metal=0.2, rough=0.5)
    teal = mat('teal', srgb('#2a7f78'), metal=0.2, rough=0.45)
    skin = mat('skin', srgb('#7a5a32'), metal=0.6, rough=0.45)
    chain = mat('chain', srgb('#2b2a2e'), metal=0.9, rough=0.35)
    seal = mat('seal', srgb('#c9a75a'), rough=0.4, emit=srgb('#ffcf6b'), strength=2.5)
    eye = mat('eye', srgb('#ff3a1a'), emit=srgb('#ff3a1a'), strength=6)
    arm = armature('Juggernaut', [(n, tuple(c * 1.25 for c in h), tuple(c * 1.25 for c in t), p) for n, h, t, p in HUMAN])
    S = 1.25
    P = lambda *a, **k: part(*a, **k)
    # torso: a barrel chest with crimson + teal inlay and the three seals
    for o, b in [
        (P('cube', 'chest', (0, 0, 1.78), (0.92, 0.6, 0.62), bronze), 'spine'),
        (P('cube', 'inlay', (0, -0.31, 1.82), (0.6, 0.04, 0.22), crimson), 'spine'),
        (P('cube', 'inlay2', (0, -0.32, 1.66), (0.5, 0.03, 0.06), teal), 'spine'),
        (P('cube', 'seal1', (-0.2, -0.34, 1.62), (0.12, 0.03, 0.2), seal), 'spine'),
        (P('cube', 'seal2', (0, -0.34, 1.6), (0.12, 0.03, 0.2), seal), 'spine'),
        (P('cube', 'seal3', (0.2, -0.34, 1.62), (0.12, 0.03, 0.2), seal), 'spine'),
        (P('cube', 'belly', (0, 0, 1.4), (0.7, 0.48, 0.32), skin), 'hips'),
        (P('cube', 'belt', (0, 0, 1.25), (0.78, 0.52, 0.12), bronze), 'hips'),
        (P('cube', 'loin', (0, -0.22, 0.98), (0.42, 0.06, 0.48), dark), 'hips'),
        # head: a mask under a crown of rays
        (P('cube', 'mask', (0, -0.02, 2.2), (0.34, 0.34, 0.4), bronze), 'head'),
        (P('cube', 'eyes', (0, -0.2, 2.24), (0.22, 0.02, 0.04), eye), 'head'),
    ]:
        bind(arm, o, b)
    for i, a in enumerate([-50, -25, 0, 25, 50]):
        r = math.radians(a)
        o = P('cone', 'ray%d' % i, (math.sin(r) * 0.22, 0.05, 2.42 + math.cos(r) * 0.14), (0.09, 0.05, 0.42), bronze, rot=(0, r, 0))
        bind(arm, o, 'head')
    # pauldrons, arms, gauntlets
    for side, sx in (('L', 1), ('R', -1)):
        for o, b in [
            (P('sphere', 'pauldron.' + side, (0.56 * sx, 0, 1.92), (0.5, 0.5, 0.36), bronze), 'spine'),
            (P('torus', 'trim.' + side, (0.56 * sx, 0, 1.86), (0.52, 0.52, 0.5), crimson), 'spine'),
            (P('cyl', 'upper.' + side, (0.68 * sx, 0, 1.65), (0.3, 0.3, 0.46), skin, rot=(0, math.radians(-35 * sx), 0)), 'arm.' + side),
            (P('cyl', 'gaunt.' + side, (0.86 * sx, -0.05, 1.24), (0.32, 0.32, 0.42), bronze, rot=(0, math.radians(20 * sx), 0)), 'fore.' + side),
            (P('sphere', 'fist.' + side, (0.94 * sx, -0.07, 1.02), (0.3, 0.3, 0.3), skin), 'fore.' + side),
            (P('cyl', 'thigh.' + side, (0.23 * sx, 0, 0.98), (0.34, 0.34, 0.56), dark), 'leg.' + side),
            (P('cyl', 'greave.' + side, (0.24 * sx, -0.02, 0.38), (0.3, 0.3, 0.6), bronze), 'shin.' + side),
            (P('cube', 'boot.' + side, (0.24 * sx, -0.1, 0.06), (0.3, 0.46, 0.14), dark), 'shin.' + side),
        ]:
            bind(arm, o, b)
    # the chain off the right fist: six links that swing with the forearm
    for i in range(6):
        o = P('torus', 'link%d' % i, (-0.98, -0.1, 0.86 - i * 0.16), (0.16, 0.16, 0.2), chain, rot=(math.radians(90 if i % 2 else 0), 0, 0))
        bind(arm, o, 'fore.R')
    standard_clips(arm, heavy=True)
    export(os.path.join(OUT, 'juggernaut.glb'))


def hunter():
    reset()
    steel = mat('steel', srgb('#8f97a8'), metal=0.85, rough=0.3)
    coat = mat('coat', srgb('#1d1a2e'), metal=0.1, rough=0.75)
    violet = mat('violet', srgb('#7c5cff'), rough=0.4, emit=srgb('#a78bfa'), strength=1.2)
    skin = mat('skin', srgb('#c99a7a'), rough=0.6)
    hair = mat('hair', srgb('#1a1418'), rough=0.8)
    gold = mat('gold', srgb('#f5b842'), metal=0.9, rough=0.3)
    arm = armature('Hunter', HUMAN)
    P = part
    for o, b in [
        (P('cube', 'torso', (0, 0, 1.36), (0.5, 0.3, 0.52), coat), 'spine'),
        (P('cube', 'sash', (0, -0.16, 1.2), (0.52, 0.02, 0.07), violet), 'spine'),
        (P('cube', 'collar', (0, 0, 1.6), (0.36, 0.26, 0.1), steel), 'spine'),
        (P('cube', 'coattail', (0, 0.05, 0.86), (0.5, 0.26, 0.42), coat), 'hips'),
        (P('sphere', 'head', (0, 0, 1.78), (0.3, 0.3, 0.34), skin), 'head'),
        (P('sphere', 'hair', (0, 0.04, 1.86), (0.32, 0.32, 0.26), hair), 'head'),
    ]:
        bind(arm, o, b)
    for side, sx in (('L', 1), ('R', -1)):
        for o, b in [
            (P('sphere', 'shoulder.' + side, (0.33 * sx, 0, 1.5), (0.2, 0.2, 0.16), steel), 'spine'),
            (P('cyl', 'upper.' + side, (0.48 * sx, 0, 1.34), (0.13, 0.13, 0.38), coat, rot=(0, math.radians(-38 * sx), 0)), 'arm.' + side),
            (P('cyl', 'fore.' + side, (0.68 * sx, -0.03, 1.02), (0.12, 0.12, 0.34), steel, rot=(0, math.radians(20 * sx), 0)), 'fore.' + side),
            (P('sphere', 'hand.' + side, (0.75 * sx, -0.05, 0.84), (0.11, 0.11, 0.11), skin), 'fore.' + side),
            (P('cyl', 'thigh.' + side, (0.18 * sx, 0, 0.76), (0.16, 0.16, 0.46), coat), 'leg.' + side),
            (P('cyl', 'shin.' + side, (0.19 * sx, 0, 0.3), (0.14, 0.14, 0.46), steel), 'shin.' + side),
            (P('cube', 'boot.' + side, (0.19 * sx, -0.06, 0.05), (0.16, 0.3, 0.1), coat), 'shin.' + side),
        ]:
            bind(arm, o, b)
    # the blade in the right hand, pointing forward and up
    for o in [P('cube', 'blade', (-0.76, -0.45, 1.05), (0.05, 0.85, 0.12), steel, rot=(math.radians(-20), 0, 0)),
              P('cube', 'guard', (-0.76, -0.06, 0.88), (0.24, 0.06, 0.06), gold),
              P('cube', 'edge', (-0.76, -0.45, 1.12), (0.02, 0.82, 0.02), violet, rot=(math.radians(-20), 0, 0))]:
        bind(arm, o, 'fore.R')
    standard_clips(arm, heavy=False)
    export(os.path.join(OUT, 'hunter.glb'))


juggernaut()
hunter()
