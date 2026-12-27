# Render a mythic relic GLB as a turning loop.
#   blender -b -P render_relic.py -- <cfg.json>
# cfg: glb, out, mode (still|anim|sil), size, frames,
#      project: {image, u0,u1,v0,v1}  (optional: model x/z bbox -> image uv rect, planar along Y)
#      cut_below: fraction of height to slice off the bottom (e.g. a stand), optional
#      emit: emission gain for bright saturated parts, rim: [r,g,b] rim light colour, tilt_deg
import bpy, bmesh, sys, json, math
from mathutils import Vector, Matrix

cfg = json.load(open(sys.argv[sys.argv.index("--") + 1]))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=cfg["glb"])
meshes = [o for o in sc.objects if o.type == "MESH"]

# join into one object, apply transforms
bpy.ops.object.select_all(action="DESELECT")
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1: bpy.ops.object.join()
ob = bpy.context.view_layer.objects.active
bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(sc.objects):
    if o is not ob: bpy.data.objects.remove(o, do_unlink=True)

def bbox(o):
    vs = [v.co for v in o.data.vertices]
    mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    return mn, mx

mn, mx = bbox(ob)
H0 = mx.z - mn.z
# planar projection uses the ORIGINAL bbox (before any cut) so it lines up with the painting
P_MN, P_MX = mn.copy(), mx.copy()

if cfg.get("cut_below"):
    zc = mn.z + H0 * cfg["cut_below"]
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < zc], context="VERTS")
    bm.to_mesh(ob.data); bm.free()
    # drop small loose pieces left by the cut
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="DESELECT")
    bpy.ops.object.mode_set(mode="OBJECT")

# ---------- material ----------
mat = ob.data.materials[0] if ob.data.materials else bpy.data.materials.new("m")
if not ob.data.materials: ob.data.materials.append(mat)
nt = mat.node_tree; n, l = nt.nodes, nt.links
bsdf = next(x for x in n if x.type == "BSDF_PRINCIPLED")
col_out = None
for lk in list(nt.links):
    if lk.to_node == bsdf and lk.to_socket.name == "Base Color":
        col_out = lk.from_socket
if cfg.get("project"):
    p = cfg["project"]
    img = bpy.data.images.load(p["image"])
    tc = n.new("ShaderNodeTexCoord")
    # u = (x - P_MN.x)/(P_MX.x-P_MN.x) mapped into [u0,u1]; v likewise from z
    mp = n.new("ShaderNodeMapping"); mp.vector_type = "POINT"
    PROJ_NODE = mp
    l.new(tc.outputs["Object"], mp.inputs["Vector"])
    sw = n.new("ShaderNodeSeparateXYZ"); l.new(mp.outputs["Vector"], sw.inputs[0])
    cmb = n.new("ShaderNodeCombineXYZ")
    l.new(sw.outputs["X"], cmb.inputs["X"]); l.new(sw.outputs["Z"], cmb.inputs["Y"])
    it = n.new("ShaderNodeTexImage"); it.image = img; it.extension = "EXTEND"
    l.new(cmb.outputs[0], it.inputs["Vector"])
    col_out = it.outputs["Color"]
    l.new(col_out, bsdf.inputs["Base Color"])
if col_out is not None and cfg.get("emit", 0) > 0:
    hsv = n.new("ShaderNodeSeparateColor"); hsv.mode = "HSV"
    l.new(col_out, hsv.inputs[0])
    m1 = n.new("ShaderNodeMath"); m1.operation = "MULTIPLY"
    l.new(hsv.outputs[1], m1.inputs[0]); l.new(hsv.outputs[2], m1.inputs[1])     # S*V
    m2 = n.new("ShaderNodeMapRange")
    m2.inputs["From Min"].default_value = cfg.get("emit_lo", 0.28)
    m2.inputs["From Max"].default_value = cfg.get("emit_hi", 0.7)
    m2.inputs["To Max"].default_value = cfg["emit"]
    l.new(m1.outputs[0], m2.inputs["Value"])
    l.new(col_out, bsdf.inputs["Emission Color"])
    l.new(m2.outputs["Result"], bsdf.inputs["Emission Strength"])
try:
    bsdf.inputs["Metallic"].default_value = cfg.get("metallic", 0.6)
    bsdf.inputs["Roughness"].default_value = cfg.get("rough", 0.35)
    for lk in list(nt.links):
        if lk.to_node == bsdf and lk.to_socket.name in ("Metallic", "Roughness"):
            nt.links.remove(lk)
except Exception:
    pass
for poly in ob.data.polygons: poly.use_smooth = True

# ---------- centre, normalise, spin ----------
mn, mx = bbox(ob)
ctr = (mn + mx) / 2
ob.data.transform(Matrix.Translation(-ctr))
s = 2.0 / max(mx - mn)
ob.data.transform(Matrix.Scale(s, 4))
if cfg.get("project"):
    p = cfg["project"]
    a, b = (P_MN - ctr) * s, (P_MX - ctr) * s       # the painting's rect in the new object coords
    sx = (p["u1"] - p["u0"]) / (b.x - a.x)
    sz = (p["v1"] - p["v0"]) / (b.z - a.z)
    PROJ_NODE.inputs["Scale"].default_value = (sx, 0.0, sz)
    PROJ_NODE.inputs["Location"].default_value = (p["u0"] - a.x * sx, 0.0, p["v0"] - a.z * sz)
root = bpy.data.objects.new("root", None); sc.collection.objects.link(root)
ob.parent = root
tilt = math.radians(cfg.get("tilt_deg", 0))
ob.rotation_euler = (tilt, 0, math.radians(cfg.get("spin0_deg", 0)))
F = cfg.get("frames", 72)
sc.frame_start, sc.frame_end = 1, F
root.rotation_euler = (0, 0, 0); root.keyframe_insert("rotation_euler", index=2, frame=1)
root.rotation_euler = (0, 0, 2 * math.pi); root.keyframe_insert("rotation_euler", index=2, frame=F + 1)
act = root.animation_data.action
def fcs():
    try:
        return list(act.fcurves)
    except Exception:
        out = []
        for layer in act.layers:
            for strip in layer.strips:
                for cb in strip.channelbags: out += list(cb.fcurves)
        return out
for fc in fcs():
    for kp in fc.keyframe_points: kp.interpolation = "LINEAR"

# framing radius over the whole turn (with tilt applied)
bpy.context.view_layer.update()
pts = [ob.matrix_world @ v.co for v in ob.data.vertices]
rxy = max(math.hypot(p.x, p.y) for p in pts)
hz = max(abs(p.z) for p in pts)

# ---------- camera ----------
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
cam.data.lens = 85
half = math.atan(18 / 85)                         # square frame: half-angle
need = max(rxy, hz) * cfg.get("margin", 1.12)
d = need / math.tan(half) + rxy
cam.location = (0, -d, 0); cam.rotation_euler = (math.radians(90), 0, 0)
cam.data.clip_end = d * 4
if cfg["mode"] == "sil":
    cam.data.type = "ORTHO"; cam.data.ortho_scale = cfg["ortho"]

# ---------- light ----------
def light(name, loc, energy, color, size):
    ld = bpy.data.lights.new(name, "AREA"); ld.energy = energy; ld.color = color; ld.size = size
    o = bpy.data.objects.new(name, ld); sc.collection.objects.link(o); o.location = loc
    tr = o.constraints.new("TRACK_TO"); tr.target = root
    return o
rim = tuple(cfg.get("rim", (0.7, 0.45, 1.0)))
k = cfg.get("light", 1.0)
light("key", (-3, -3.5, 2.0), 700 * k, (1.0, 0.93, 0.85), 2.0)
light("rimL", (-3.2, 2.8, 0.6), 650 * k, rim, 2.5)
light("rimR", (3.2, 2.8, 0.2), 650 * k, rim, 2.5)
light("top", (0, 0.5, 4.0), 300 * k, (0.9, 0.9, 1.0), 1.5)
light("fill", (2.8, -3.2, -1.5), 160 * k, rim, 2.5)
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0, 0, 0, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = 0.0

sc.render.engine = "BLENDER_EEVEE"
SZ = cfg.get("size", 1080)
sc.render.resolution_x = sc.render.resolution_y = SZ
sc.view_settings.view_transform = "Standard"
sc.render.image_settings.file_format = "PNG"
try: sc.eevee.taa_render_samples = 48
except Exception: pass

if cfg["mode"] == "anim":
    if cfg.get("range"): sc.frame_start, sc.frame_end = cfg["range"]   # a part of the turn, so parts can render side by side
    sc.render.filepath = cfg["out"] + "/f_"
    bpy.ops.render.render(animation=True)
else:
    sc.frame_set(cfg.get("frame", 1))
    sc.render.filepath = cfg["out"] + "/still.png"
    bpy.ops.render.render(write_still=True)
print("DONE rxy=%.3f hz=%.3f" % (rxy, hz))
