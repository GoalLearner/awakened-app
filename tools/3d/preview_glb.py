"""Render a still of a GLB at a frame of one of its animations (a check that the stand-in reads).
blender --background --factory-startup --python tools/3d/preview_glb.py -- <in.glb> <out.png> [action] [frame]
"""
import math
import sys

import bpy

args = sys.argv[sys.argv.index('--') + 1:]
src, out = args[0], args[1]
action = args[2] if len(args) > 2 else None
frame = int(args[3]) if len(args) > 3 else 1
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
arm = next((o for o in bpy.context.scene.objects if o.type == 'ARMATURE'), None)
names = [a.name for a in bpy.data.actions]
print('[preview] actions', names)
if arm and action:
    act = next((a for a in bpy.data.actions if a.name.startswith(action)), None)
    arm.animation_data_create()
    for t in arm.animation_data.nla_tracks:
        t.mute = True
    arm.animation_data.action = act
    if act is not None and hasattr(act, 'slots') and len(act.slots):
        arm.animation_data.action_slot = act.slots[0]
bpy.context.scene.frame_set(frame)
sc = bpy.context.scene
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
sc.collection.objects.link(cam)
cam.location = (2.2, -6.5, 2.0)
cam.rotation_euler = (math.radians(82), 0, math.radians(18))
sc.camera = cam
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 3.5
sun.rotation_euler = (math.radians(50), math.radians(10), math.radians(30))
sc.collection.objects.link(sun)
sc.world = bpy.data.worlds.new('w')
sc.world.color = (0.05, 0.05, 0.09)
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'STUDIO'
sc.display.shading.color_type = 'MATERIAL'
sc.render.resolution_x = 480
sc.render.resolution_y = 480
sc.render.filepath = out
bpy.ops.render.render(write_still=True)
print('[preview] wrote', out)
