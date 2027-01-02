"""Original 2D character shot. Grease Pencil vectors and independently animated
parts, no external artwork, audio, fonts or network. Blender 4.3+."""
import bpy, math, sys
from pathlib import Path
from mathutils import Vector
out=Path(sys.argv[sys.argv.index("--")+1])
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene
scene.render.engine='BLENDER_EEVEE_NEXT'
scene.render.resolution_x=640;scene.render.resolution_y=640;scene.render.resolution_percentage=100
scene.render.fps=24;scene.frame_start=1;scene.frame_end=72
scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA'
scene.render.film_transparent=False;scene.view_settings.view_transform='Standard'
scene.world.color=(0.01,0.02,0.03)
def color(h):
 h=h.strip('#');v=[int(h[i:i+2],16)/255 for i in (0,2,4)]
 return tuple(x/12.92 if x<=0.04045 else ((x+0.055)/1.055)**2.4 for x in v)+(1,)
C={'ink':'17263A','navy':'14263D','blue':'245BCE','cyan':'6BE0D5','cream':'F5EBDD','sand':'F8C36B','peach':'E78C61','white':'FFFFFF','soft':'CBD2D9','deep':'0B1424','slate':'45607A','rust':'AE4B38','gold':'FFC95E'}
mats={}
def material(fill=None,stroke=None):
 key=(fill,stroke)
 if key not in mats:
  m=bpy.data.materials.new((fill or 'no fill')+' / '+(stroke or 'no line'));bpy.data.materials.create_gpencil_data(m)
  gp=m.grease_pencil;gp.show_fill=fill is not None;gp.show_stroke=stroke is not None
  if fill:gp.fill_color=color(C.get(fill,fill))
  if stroke:gp.color=color(C.get(stroke,stroke))
  mats[key]=m
 return mats[key]
def arc(cx,cy,rx,ry,a,b,n=12):
 return [(cx+rx*math.cos(math.radians(a+(b-a)*i/n)),cy+ry*math.sin(math.radians(a+(b-a)*i/n))) for i in range(n+1)]
def ellipse(cx,cy,rx,ry,n=64):return [(cx+rx*math.cos(i*2*math.pi/n),cy+ry*math.sin(i*2*math.pi/n)) for i in range(n)]
def rr(x1,y1,x2,y2,r):
 return arc(x2-r,y2-r,r,r,0,90)+arc(x1+r,y2-r,r,r,90,180)+arc(x1+r,y1+r,r,r,180,270)+arc(x2-r,y1+r,r,r,270,360)
def star(cx,cy,r,inner=None,n=4):
 inner=inner or r*.28
 return [(cx+(r if i%2==0 else inner)*math.cos(math.pi/2+i*math.pi/n),cy+(r if i%2==0 else inner)*math.sin(math.pi/2+i*math.pi/n)) for i in range(n*2)]
def shape(points,fill,stroke='ink',rad=.034):return (points,fill,stroke,rad,True)
def line(points,stroke='ink',rad=.027):return (points,None,stroke,rad,False)
def gp_obj(name,shapes,z,loc=(0,0),parent=None):
 collection=getattr(bpy.data,"grease_pencils_v3",bpy.data.grease_pencils)
 gp=collection.new(name);ob=bpy.data.objects.new(name,gp);scene.collection.objects.link(ob)
 ob.location=(loc[0],loc[1],z)
 if parent:ob.parent=parent
 lay=gp.layers.new(name,set_active=True);lay.use_lights=False
 d=lay.frames.new(1).drawing
 # Draw each vector path as one editable stroke.
 d.add_strokes([len(p) for p,*_ in shapes])
 for i,(points,fill,stroke,radius,cyclic) in enumerate(shapes):
  mat=material(fill,stroke);idx=next((i for i,m in enumerate(gp.materials) if m==mat),None)
  if idx is None:gp.materials.append(mat);idx=len(gp.materials)-1
  s=d.strokes[i];s.material_index=idx;s.cyclic=cyclic;s.fill_opacity=1.0
  for pt,(x,y) in zip(s.points,points):pt.position=(x,y,0);pt.radius=radius;pt.opacity=1
 d.tag_positions_changed()
 return ob
def empty(name,loc=(0,0,0)):
 o=bpy.data.objects.new(name,None);scene.collection.objects.link(o);o.location=loc;o.empty_display_type='PLAIN_AXES';return o
# A complete restrained illustrated stage with a soft circular halo and ground.
bg=gp_obj('01 / backdrop', [shape([(-7,-7),(7,-7),(7,7),(-7,7)],'navy',None),shape(ellipse(0,.35,3.35,3.35),'sand',None),shape(ellipse(0,-2.62,2.78,.44),'slate',None),line([(-3.8,-2.95),(3.8,-2.95)],'slate',.018), line(arc(0,.35,3.53,3.53,25,106,35),'cyan',.014),line(arc(0,.35,3.53,3.53,170,233,30),'cream',.016)],-1)
root=empty('SCOUT / animated character root')
# Feet and boots.
gp_obj('02 / boots', [shape(rr(-1.15,-2.57,-.14,-1.66,.35),'cream'),shape(rr(.14,-2.57,1.15,-1.66,.35),'cream'),line([(-1.04,-2.28),(-.26,-2.28)],'ink'),line([(.26,-2.28),(1.04,-2.28)],'ink'),shape(rr(-.9,-2.02,-.38,-1.85,.08),'blue',None),shape(rr(.38,-2.02,.9,-1.85,.08),'blue',None)],.01,parent=root)
# Far arm fixed, small glove.
gp_obj('03 / far arm', [shape(rr(-1.73,-1.03,-.84,.36,.32),'cream'),shape(rr(-1.8,-1.25,-1.26,-.66,.22),'peach'),line([(-1.62,-1.01),(-1.48,-1.03)],'ink',.018)],.02,parent=root)
# Torso and chest detail. 
gp_obj('04 / torso', [shape(rr(-1.03,-1.85,1.03,.46,.48),'blue'),shape(rr(-.82,-1.54,.82,-.36,.3),'cream'),shape(rr(-.56,-1.23,.56,-.62,.20),'deep',None),shape(ellipse(-.28,-.93,.095,.095),'cyan',None),shape(ellipse(0,-.93,.095,.095),'sand',None),shape(ellipse(.28,-.93,.095,.095),'peach',None),line([(-.58,-1.68),(.58,-1.68)],'cream',.025)],.05,parent=root)
# Neck and large helmet.
gp_obj('05 / helmet', [shape(rr(-.44,.27,.44,.86,.2),'slate'),shape(rr(-1.58,.64,1.58,2.68,.68),'cream'),shape(rr(-1.31,.94,1.31,2.42,.52),'deep'),shape(rr(-1.13,1.09,1.13,2.24,.42),'blue',None),line(arc(0,1.63,1.05,.54,120,181,20),'cyan',.022),shape(rr(-1.78,1.18,-1.48,1.9,.13),'peach'),shape(rr(1.48,1.18,1.78,1.9,.13),'peach'),shape(rr(-.45,2.63,.45,2.83,.08),'blue')],.10,parent=root)
# Eyebrows/eye object pivots, independently animated blink.
eyeL=gp_obj('06 / eye L', [shape(rr(-.17,-.27,.17,.27,.16),'cream',None),shape(ellipse(.035,.075,.047,.075),'white',None)],.14,(-.55,1.72),root)
eyeR=gp_obj('07 / eye R', [shape(rr(-.17,-.27,.17,.27,.16),'cream',None),shape(ellipse(.035,.075,.047,.075),'white',None)],.14,(.55,1.72),root)
gp_obj('08 / smile', [line(arc(0,1.54,.35,.28,215,325,18),'cyan',.040)],.145,parent=root)
# The hand/forearm group is separate, pivoted at shoulder, genuinely keyframed.
arm=gp_obj('09 / wave arm', [shape([(0,-.19),(.52,-.25),(.87,-.1),(1.15,.31),(.97,.51),(.66,.42),(.38,.20),(0,.20)],'cream'),shape(rr(.73,.23,1.25,.82,.20),'peach'),shape(rr(.86,.67,1.08,1.05,.095),'peach'),shape(rr(1.06,.66,1.27,.98,.09),'peach'),line([(.91,.70),(.91,.47)],'ink',.017),line([(1.10,.68),(1.10,.47)],'ink',.017),shape(ellipse(.045,.005,.25,.25),'blue')],.16,(.93,-.13),root)
# Whimsical but restrained graphic sparks.
spark=gp_obj('10 / spark', [shape(star(0,0,.36,.10),'cyan',None),shape(star(.53,-.35,.19,.06),'cream',None)],.18,(2.95,1.9))
gp_obj('11 / accent stars',[shape(star(-2.85,2.25,.25,.07),'cream',None),shape(star(-3.20,1.80,.105,.032),'cyan',None),shape(ellipse(3.0,-1.55,.07,.07),'cream',None)],-.20)
# Camera looks directly onto the illustration.
camData=bpy.data.cameras.new('2D camera');cam=bpy.data.objects.new('2D camera',camData);scene.collection.objects.link(cam)
cam.location=(0,0,12);cam.rotation_euler=(0,0,0);camData.type='ORTHO';camData.ortho_scale=10;scene.camera=cam
def key(o,attr,frame,value):
 setattr(o,attr,value);o.keyframe_insert(data_path=attr,frame=frame)
for f,y in [(1,0),(10,-.10),(20,.12),(32,.03),(42,.14),(55,-.04),(72,0)]:key(root,'location',f,(0,y,0))
for f,angle in [(1,-16),(9,-18),(21,48),(29,28),(39,50),(48,30),(60,10),(72,-16)]:key(arm,'rotation_euler',f,(0,0,math.radians(angle)))
for e in (eyeL,eyeR):
 for f,s in [(1,1),(13,1),(15,.10),(17,1),(43,1),(45,.10),(47,1),(72,1)]:key(e,'scale',f,(1,s,1))
for f,s in [(1,0),(18,0),(24,1.10),(30,.88),(38,1.05),(51,.8),(63,0),(72,0)]:key(spark,'scale',f,(s,s,s))
for f,a in [(1,0),(18,0),(31,.35),(46,-.23),(65,.4),(72,.4)]:key(spark,'rotation_euler',f,(0,0,a))
for o in (root,arm,eyeL,eyeR,spark):
 action=o.animation_data.action
 for fc in getattr(action,"fcurves",[]):
  for k in fc.keyframe_points:k.interpolation='BEZIER';k.handle_left_type='AUTO_CLAMPED';k.handle_right_type='AUTO_CLAMPED'
scene['ROVOR proof']='Original hand-drawn vector character; 11 editable Grease Pencil parts, independent motion controls; no external assets or audio.'
if out.is_symlink():raise SystemExit('Use a fresh output directory')
out.mkdir(parents=True,exist_ok=True)
if (out/'ROVOR-Studio-Scout-2D.blend').exists() or (out/'scout-poster.png').exists() or (out/'ROVOR-Studio-Scout-2D.blend').is_symlink() or (out/'scout-poster.png').is_symlink():raise SystemExit('Use a fresh output directory')
scene.frame_set(1);scene.render.filepath='//frames/scout_'
bpy.ops.wm.save_as_mainfile(filepath=str(out/'ROVOR-Studio-Scout-2D.blend'))
scene.frame_set(32);scene.render.filepath=str(out/'scout-poster.png');bpy.ops.render.render(write_still=True)
print('SCOUT_POSTER_COMPLETE')
