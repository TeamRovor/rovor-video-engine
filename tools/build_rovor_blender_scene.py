"""Build a reusable, original ROVOR creative studio scene using Blender's CPU renderer.

This is a fixed repository build recipe: it never loads user projects, executes
model code, uses credentials, connects to a network, or publishes a design.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if len(args) != 1:
    raise SystemExit("Exactly one build output directory is required")
out = Path(args[0]).resolve()
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = "ROVOR Studio · Orbital Forms"
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 32
scene.cycles.use_denoising = True
scene.render.resolution_x = 640
scene.render.resolution_y = 640
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.film_transparent = False
scene.view_settings.view_transform = "AgX"
scene.world = bpy.data.worlds.new("Midnight studio")
scene.world.use_nodes = True
scene.world.node_tree.nodes.get("Background").inputs["Color"].default_value = (0.045, 0.07, 0.12, 1)
scene.world.node_tree.nodes.get("Background").inputs["Strength"].default_value = 0.24

def material(name, color, metallic=0, roughness=.4, emission=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Metallic"].default_value = metallic
    p.inputs["Roughness"].default_value = roughness
    if emission:
        p.inputs["Emission Color"].default_value = (*color, 1)
        p.inputs["Emission Strength"].default_value = emission
    return m

ink = material("Obsidian satin", (.018, .027, .043), .45, .31)
steel = material("Brushed titanium", (.32, .43, .50), .87, .26)
cyan = material("Ice cyan enamel", (.035, .42, .55), .55, .24)
glow = material("Cyan edge light", (.025, .7, 1), .25, .24, 2.2)
porcelain = material("Porcelain", (.72, .8, .83), .22, .3)
floor = material("Midnight cyclorama", (.018, .024, .040), .05, .65)

def finish(obj, name, mat, bevel=0):
    obj.name = name
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("Machined edge", "BEVEL")
        mod.width = bevel
        mod.segments = 4
        mod = obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    for face in getattr(obj.data, "polygons", []):
        face.use_smooth = True
    return obj

def cylinder(name, radius, depth, z, mat, bevel):
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=radius, depth=depth, location=(0,0,z))
    return finish(bpy.context.object,name,mat,bevel)

cylinder("Plinth · base", 2.05, .28, .14, ink, .065)
cylinder("Plinth · cyan edge", 2.035, .025, .29, glow, .009)
cylinder("Plinth · top", 1.99, .10, .352, steel, .035)
bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.01))
finish(bpy.context.object,"Cyclorama",floor)

def ring(name, major, minor, rotation, mat, center=(0,0,2.01)):
    bpy.ops.mesh.primitive_torus_add(major_segments=112, minor_segments=24, major_radius=major,
                                    minor_radius=minor, location=center,
                                    rotation=tuple(math.radians(x) for x in rotation))
    return finish(bpy.context.object,name,mat)

ring("Orbital frame · titanium",1.44,.115,(61,18,15),steel)
ring("Orbital frame · cyan enamel",1.13,.105,(23,72,-24),cyan)
ring("Orbital frame · luminous accent",.87,.036,(72,-20,57),glow)

bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4,radius=.52,location=(0,0,2.01))
finish(bpy.context.object,"Core · porcelain faceted sphere",porcelain)

for i, angle in enumerate((18,65,106,158,205,252,303,346)):
    a=math.radians(angle)
    bpy.ops.mesh.primitive_cube_add(size=1,location=(1.82*math.cos(a),1.82*math.sin(a),.419))
    o=bpy.context.object
    o.rotation_euler.z=a
    o.scale=(.12,.025,.012)
    finish(o,"Plinth detail · %02d"%(i+1),glow)

def point_at(obj,target):
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()

def area(name,location,energy,size,color,target):
    data=bpy.data.lights.new(name,"AREA")
    data.energy=energy
    data.shape="DISK"
    data.size=size
    data.color=color
    ob=bpy.data.objects.new(name,data)
    scene.collection.objects.link(ob)
    ob.location=location
    point_at(ob,target)

area("Key · soft neutral",(-4,-5,7),1050,5,(.8,.9,1),(0,0,1.8))
area("Rim · cold cyan",(4,2,5),1300,4,(.23,.65,1),(0,0,1.5))
area("Fill · white",(2,-5,2.5),450,3,(1,.95,.9),(0,0,1.5))

bpy.ops.object.camera_add(location=(6.2,-8.0,5.25))
camera=bpy.context.object
camera.name="Studio · orthographic product camera"
camera.data.type="ORTHO"
camera.data.ortho_scale=5.3
point_at(camera,(0,0,1.68))
scene.camera=camera
scene.render.filepath="//rovor-orbital-preview.png"
scene["purpose"]="Editable original product-motion stage. Unbranded; no customer files or external assets."
scene["render_policy"]="CPU, fixed scene, no audio, no external publication."
bpy.ops.wm.save_as_mainfile(filepath=str(out/"rovor-orbital-studio.blend"),compress=False)
scene.render.filepath=str(out/"rovor-orbital-preview.png")
bpy.ops.render.render(write_still=True)
print("ROVOR_BLENDER_SCENE_COMPLETE")
