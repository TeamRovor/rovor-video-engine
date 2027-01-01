"""Original three-dimensional treatment of the exact authentic ROVOR vector mark."""
import bpy, math, sys, re, hashlib
from pathlib import Path
from xml.etree import ElementTree as ET
from mathutils import Vector
out=Path(sys.argv[sys.argv.index('--')+1]); mark=out/'mark.svg'; assert hashlib.sha256(mark.read_bytes()).hexdigest()=='b216cfcf97912ee299b0a034e5411085ceffc42038f36da46de76d117f4851ce'
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
s=bpy.context.scene;s.render.engine='BLENDER_EEVEE_NEXT';s.render.resolution_x=540;s.render.resolution_y=960;s.render.resolution_percentage=100;s.render.fps=24;s.frame_start=1;s.frame_end=60;s.eevee.taa_render_samples=12;s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGB';s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast';s.world.use_nodes=True;s.world.node_tree.nodes['Background'].inputs[0].default_value=(.015,.024,.039,1);s.world.node_tree.nodes['Background'].inputs[1].default_value=.25

def mat(name,c,metal,rough):
 m=bpy.data.materials.new(name);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*c,1);p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=rough;return m
steel=mat('ROVOR | brushed platinum',(.42,.48,.57),.82,.23);nodes=steel.node_tree.nodes;links=steel.node_tree.links;noise=nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=145;noise.inputs['Detail'].default_value=2;noise.inputs['Roughness'].default_value=.35;bump=nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.022;bump.inputs['Distance'].default_value=.008;links.new(noise.outputs['Fac'],bump.inputs['Height']);links.new(bump.outputs['Normal'],nodes.get('Principled BSDF').inputs['Normal'])
root=bpy.data.objects.new('ROVOR authentic mark / animation control',None);s.collection.objects.link(root);root.location=(0,0,2.15)
for i,el in enumerate([x for x in ET.parse(mark).iter() if 'd' in x.attrib],1):
 nums=[float(x) for x in re.findall(r'-?\d+(?:\.\d+)?',el.attrib['d'])];assert len(nums)%2==0
 curve=bpy.data.curves.new('Original vector path '+str(i),type='CURVE');curve.dimensions='2D';curve.fill_mode='BOTH';curve.extrude=.105;curve.bevel_depth=.027;curve.bevel_resolution=4;curve.resolution_u=2
 poly=curve.splines.new('POLY');poly.points.add(len(nums)//2-1)
 for j,(x,y) in enumerate(zip(nums[::2],nums[1::2])):poly.points[j].co=((x-418.5)*.0061,(300.5-y)*.0061,0,1)
 poly.use_cyclic_u=True;obj=bpy.data.objects.new('Authentic ROVOR mark path '+str(i),curve);s.collection.objects.link(obj);obj.parent=root;obj.rotation_euler=(math.pi/2,0,0);curve.materials.append(steel)
# Infinite dark floor; one controlled reflection and a restrained colored edge.
profile=[(-25,0),(2.8,0)]+[(2.8+4*math.sin(t*math.pi/2/32),4-4*math.cos(t*math.pi/2/32)) for t in range(1,33)]+[(6.8,15)]
verts=[(x,y,z) for y,z in profile for x in (-30,30)];faces=[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(profile)-1)];mesh=bpy.data.meshes.new('Seamless cyc');mesh.from_pydata(verts,[],faces);mesh.update();floor=bpy.data.objects.new('Seamless graphite cyclorama',mesh);s.collection.objects.link(floor);floor.data.materials.append(mat('Graphite floor and seamless backdrop',(.012,.018,.026),.18,.34));
for face in mesh.polygons:face.use_smooth=True
def area(name,loc,target,power,col,size,shape='DISK',size_y=None):
 d=bpy.data.lights.new(name,'AREA');o=bpy.data.objects.new(name,d);s.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler();d.energy=power;d.color=col;d.shape=shape;d.size=size
 if size_y is not None:d.size_y=size_y
 return o
area('Key / soft white strip',(-4.6,-5.5,6.4),(0,0,2.1),1700,(.92,.96,1),5.5,'RECTANGLE',2.6)
area('Fill / blue white',(4.3,-4.5,3.8),(0,0,2.2),950,(.65,.82,1),4.2,'RECTANGLE',5)
area('Edge / cyan',(-4.1,1.3,3.9),(0,0,2),790,(.30,.68,.83),3.4,'RECTANGLE',2.0)
area('Top white ribbon',(0,0,7.0),(0,0,2),1400,(.88,.95,1),4.5,'RECTANGLE',1.25)
area('Floor bounce',(2,2.8,4),(0,0,0),175,(.33,.48,.68),5)
camd=bpy.data.cameras.new('Premium portrait camera');cam=bpy.data.objects.new('Premium portrait camera',camd);s.collection.objects.link(cam);s.camera=cam;camd.lens=58;camd.sensor_fit='HORIZONTAL';camd.clip_end=250
for f,pos,heading in [(1,(-3.8,-9.6,3.0),-13),(18,(-1.8,-10.4,2.9),-4),(40,(.9,-10.3,2.8),6),(60,(0,-10.0,2.72),0)]:
 cam.location=pos;cam.rotation_euler=(Vector((0,0,2.22))-cam.location).to_track_quat('-Z','Y').to_euler();cam.keyframe_insert('location',frame=f);cam.keyframe_insert('rotation_euler',frame=f);root.rotation_euler.z=math.radians(heading);root.keyframe_insert('rotation_euler',frame=f)
for obj in (cam,root):
 for fc in obj.animation_data.action.fcurves:
  for k in fc.keyframe_points:k.interpolation='BEZIER';k.handle_left_type='AUTO_CLAMPED';k.handle_right_type='AUTO_CLAMPED'
s['brand_source_sha256']=hashlib.sha256(mark.read_bytes()).hexdigest();s['art_direction']='Premium full-bleed authentic ROVOR logo: original mesh curves, brushed platinum, controlled cinematic area lighting, editable camera motion.'
(out/'frames').mkdir(exist_ok=True);s.render.filepath=str(out/'frames'/'logo_');s.frame_set(1);bpy.ops.wm.save_as_mainfile(filepath=str(out/'ROVOR-Cinematic-Logo.blend'));print('Authentic three-dimensional logo motion prepared.',flush=True)
