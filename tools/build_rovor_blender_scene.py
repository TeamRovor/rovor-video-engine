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
if len(args) not in (1, 2):
    raise SystemExit("One build output directory and optional exact public preset are required")
profile = args[1] if len(args) == 2 else "orbital"
if profile not in ("orbital", "product_pedestal", "editorial_tunnel"):
    raise SystemExit("Unknown public studio preset")
slug = "orbital-studio" if profile == "orbital" else profile.replace("_", "-")
preview = "rovor-orbital-preview.png" if profile == "orbital" else f"rovor-{slug}-preview.png"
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

def box(name, location, dimensions, mat, bevel=.06):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, name, mat, bevel)

if profile == "orbital":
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

elif profile == "product_pedestal":
    scene.name = "ROVOR Studio · Editorial Product Pedestal"
    sandstone = material("Warm honed limestone", (.55, .40, .25), .05, .42)
    ivory = material("Soft ivory ceramic", (.82, .72, .58), .05, .29)
    bronze = material("Brushed champagne metal", (.44, .27, .11), .77, .26)
    matte = material("Graphite product proxy", (.065, .075, .075), .1, .36)
    background = material("Warm sand stage", (.29, .20, .13), .05, .62)
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.015))
    finish(bpy.context.object,"Seamless studio floor",background)
    cylinder("Pedestal · limestone base",1.8,.34,.17,sandstone,.06)
    cylinder("Pedestal · ivory raised plate",1.53,.72,.70,ivory,.07)
    cylinder("Pedestal · champagne trim",1.5,.035,1.078,bronze,.01)
    cylinder("Replaceable product · unbranded body",.55,1.16,1.68,matte,.09)
    cylinder("Replaceable product · lid",.56,.20,2.36,bronze,.045)
    cylinder("Replaceable product · foot",.54,.045,1.105,bronze,.02)
    box("Backdrop · left architectural slab",(-1.70,2.4,1.4),(1.3,.35,2.8),sandstone,.10)
    box("Backdrop · right architectural slab",(1.95,3.0,2.05),(1.8,.35,4.1),ivory,.12)
else:
    scene.name = "ROVOR Studio · Amber Editorial Tunnel"
    bluegray = material("Deep petrol architectural panels",(.033,.085,.09),.25,.29)
    copper = material("Copper edge trim",(.53,.20,.075),.70,.28)
    amber = material("Amber practical lighting",(.98,.32,.045),.1,.25,2.5)
    stage = material("Graphite floor",(.018,.025,.030),.24,.48)
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.015))
    finish(bpy.context.object,"Editorial stage floor",stage)
    # Repeated open frames remain editable, with an unobstructed title/product zone.
    for i in range(5):
        y = i * 1.42 - 1.3
        width = 4.25 - .12*i
        box(f"Frame {i+1} · left",(-width/2,y,1.72),(.34,.45,3.44),bluegray,.055)
        box(f"Frame {i+1} · right",(width/2,y,1.72),(.34,.45,3.44),bluegray,.055)
        box(f"Frame {i+1} · lintel",(0,y,3.43),(width+.34,.45,.34),bluegray,.055)
        box(f"Frame {i+1} · amber edge",(-width/2+.18,y-.24,1.65),(.025,.03,3.13),amber,.007)
        box(f"Frame {i+1} · copper edge",(width/2-.18,y-.24,1.65),(.028,.03,3.13),copper,.007)
    cylinder("Editable center stage",.83,.15,.075,copper,.035)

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

if profile == "orbital":
    area("Key · soft neutral",(-4,-5,7),1050,5,(.8,.9,1),(0,0,1.8))
    area("Rim · cold cyan",(4,2,5),1300,4,(.23,.65,1),(0,0,1.5))
    area("Fill · white",(2,-5,2.5),450,3,(1,.95,.9),(0,0,1.5))

    bpy.ops.object.camera_add(location=(6.2,-8.0,5.25))
    camera=bpy.context.object
    camera.name="Studio · orthographic product camera"
    camera.data.type="ORTHO"
    camera.data.ortho_scale=5.3
    point_at(camera,(0,0,1.68))
elif profile == "product_pedestal":
    area("Key · warm softbox",(-4,-4,6),1200,5,(1,.83,.60),(0,0,1.55))
    area("Rim · neutral",(4,2,5),1500,3.5,(1,.94,.86),(0,0,1.6))
    area("Fill · warm bounce",(3,-5,3),650,4,(1,.92,.8),(0,0,1.3))
    bpy.ops.object.camera_add(location=(6.2,-8.2,4.65))
    camera=bpy.context.object
    camera.name="Editable product framing"
    camera.data.type="ORTHO"
    camera.data.ortho_scale=5.55
    point_at(camera,(0,0,1.5))
else:
    area("Key · white editorial light",(0,-4.8,5.5),1050,4,(.67,.86,.92),(0,1,1.3))
    area("Rim · warm copper",(1.2,5,2.8),1400,2,(1,.39,.10),(0,0,1.2))
    area("Fill · indirect azure",(-1.1,2.1,2.9),550,2,(.25,.64,.77),(0,0,1.3))
    bpy.ops.object.camera_add(location=(.65,-6.25,2.13))
    camera=bpy.context.object
    camera.name="Editable tunnel camera"
    camera.data.type="PERSP"
    camera.data.lens=31
    point_at(camera,(0,2.1,1.65))
scene.camera=camera
scene.render.filepath="//"+preview
scene["purpose"]="Editable original product-motion stage. Unbranded; no customer files or external assets."
scene["render_policy"]="CPU, fixed scene, no audio, no external publication."
scene["public_scene_profile"]=profile
bpy.ops.wm.save_as_mainfile(filepath=str(out/f"rovor-{slug}.blend"),compress=False)
if globals().get("ROVOR_SKIP_STILL") is not True:
    scene.render.filepath=str(out/preview)
    bpy.ops.render.render(write_still=True)
print("ROVOR_BLENDER_SCENE_COMPLETE")
