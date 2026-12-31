"""Original editable stylized rover character; fixed network-free Blender build.

No uploaded meshes, arbitrary prompts, model calls, credentials or publications.
The output contains editable Blender geometry, a portable GLB, and a real still.
"""
import sys
from pathlib import Path
import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if len(args) != 1:
    raise SystemExit("One fixed output directory required")
out = Path(args[0]).resolve()
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = "ROVOR Studio · Original character"
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 24
scene.cycles.use_denoising = True
scene.render.resolution_x = scene.render.resolution_y = 640
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.film_transparent = False
scene.view_settings.view_transform = "AgX"
scene.world = bpy.data.worlds.new("Blue studio atmosphere")
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes.get("Background")
bg.inputs["Color"].default_value = (.06, .10, .16, 1)
bg.inputs["Strength"].default_value = .35

def material(name, rgb, metallic=0, roughness=.3, emission=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    node = mat.node_tree.nodes.get("Principled BSDF")
    node.inputs["Base Color"].default_value = (*rgb, 1)
    node.inputs["Metallic"].default_value = metallic
    node.inputs["Roughness"].default_value = roughness
    if emission:
        node.inputs["Emission Color"].default_value = (*rgb, 1)
        node.inputs["Emission Strength"].default_value = emission
    return mat

shell = material("Warm ceramic", (.83,.71,.54), .2, .24)
ink = material("Deep graphite", (.018,.035,.048), .5, .32)
accent = material("Cyan enamel", (.02,.47,.57), .4, .23)
light = material("Soft turquoise light", (.05,.8,.82), .1, .3, 2)
metal = material("Satin aluminum", (.29,.37,.42), .72, .3)
stage = material("Seamless floor", (.035,.055,.08), .1, .58)

parts = []
root = bpy.data.objects.new("Character · editable parent", None)
scene.collection.objects.link(root)

def shape(name, mat, loc, dimensions, sphere=False, bevel=.06, character=True):
    if sphere:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=1, location=loc)
    else:
        bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if not sphere and bevel:
        mod = obj.modifiers.new("Rounded shell", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        normal = obj.modifiers.new("Weighted surface normals", "WEIGHTED_NORMAL")
    for face in obj.data.polygons:
        face.use_smooth = True
    if character:
        obj.parent = root
        parts.append(obj)
    return obj

# Distinct original mascot: asymmetric signal antenna and warm ceramic over teal.
shape("Torso shell", shell, (0,0,1.40), (1.12,.72,1.22), bevel=.20)
shape("Chest inset", ink, (0,-.363,1.48), (.55,.10,.39), bevel=.09)
shape("Chest signal", accent, (0,-.427,1.48), (.33,.03,.055), bevel=.01)
shape("Neck", metal, (0,0,2.05), (.40,.36,.24), sphere=True)
shape("Head shell", shell, (0,0,2.53), (1.42,.94,.99), bevel=.25)
shape("Face visor", ink, (0,-.465,2.55), (1.10,.15,.55), bevel=.17)
for side, sign in (("Left",-1),("Right",1)):
    shape(side+" eye", light, (sign*.26,-.546,2.59), (.19,.065,.22), sphere=True)
    shape(side+" cheek detail", accent, (sign*.42,-.505,2.43), (.08,.035,.05), bevel=.01)
    shape(side+" shoulder joint", metal, (sign*.66,0,1.79), (.37,.36,.39), sphere=True)
    arm = shape(side+" upper arm", shell, (sign*.77,0,1.51), (.30,.35,.60), bevel=.11)
    arm.rotation_euler.y = sign*.18
    shape(side+" elbow", ink, (sign*.85,0,1.19), (.28,.28,.27), sphere=True)
    shape(side+" mitten", accent, (sign*.88,-.025,1.00), (.34,.36,.35), bevel=.11)
    shape(side+" hip joint", metal, (sign*.28,0,.85), (.34,.36,.36), sphere=True)
    shape(side+" leg", shell, (sign*.28,0,.54), (.31,.38,.55), bevel=.12)
    shape(side+" boot", ink, (sign*.28,-.095,.17), (.43,.64,.31), bevel=.10)
shape("Signal antenna base", metal, (.38,0,3.065), (.14,.16,.30), bevel=.04)
shape("Signal antenna tip", light, (.38,0,3.24), (.19,.19,.19), sphere=True)
shape("Mouth light", metal, (0,-.548,2.40), (.20,.03,.035), bevel=.01)

# Export only the character meshes and their editable parent; no stage, camera
# or network-bound assets. glTF materials are physically-based and self-contained.
bpy.ops.object.select_all(action="DESELECT")
root.select_set(True)
for obj in parts:
    obj.select_set(True)
bpy.context.view_layer.objects.active = root
bpy.ops.export_scene.gltf(filepath=str(out/"rovor-character.glb"), export_format="GLB", use_selection=True)

shape("Studio floor", stage, (0,0,-.065), (200,200,.10), bevel=0, character=False)
def point_at(obj, target):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()
def softbox(name, loc, energy, size, color):
    data = bpy.data.lights.new(name,"AREA")
    data.energy, data.size, data.color = energy, size, color
    obj = bpy.data.objects.new(name,data)
    scene.collection.objects.link(obj)
    obj.location = loc
    point_at(obj,(0,0,1.7))
softbox("Warm key",(-3,-5,6),850,4,(1,.83,.65))
softbox("Cyan rim",(3,2,5),1100,3,(.3,.8,1))
softbox("Soft fill",(3,-5,3),450,4,(.85,.91,1))
bpy.ops.object.camera_add(location=(5,-9,4.5))
camera = bpy.context.object
camera.data.type = "ORTHO"
camera.data.ortho_scale = 4.1
point_at(camera,(0,0,1.62))
scene.camera = camera
scene["public_scene_profile"] = "character"
scene["purpose"] = "Original stylized robotic character. Editable geometry, portable GLB, no external assets."
scene.render.filepath = "//rovor-character-preview.png"
bpy.ops.wm.save_as_mainfile(filepath=str(out/"rovor-character.blend"), compress=False)
scene.render.filepath = str(out/"rovor-character-preview.png")
bpy.ops.render.render(write_still=True)
print("ROVOR_CHARACTER_BUILD_COMPLETE")
