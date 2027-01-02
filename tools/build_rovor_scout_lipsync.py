"""Apply Rhubarb's actual Moho-compatible mouth cues to an original Grease Pencil rig."""
import bpy, sys, math, json, tempfile, importlib.util
from pathlib import Path
# Blender may run --python from any working directory; load the exact sibling.
spec=importlib.util.spec_from_file_location('_rovor_lipsync_integrity',Path(__file__).resolve().with_name('rovor_lipsync_integrity.py'))
integrity=importlib.util.module_from_spec(spec);spec.loader.exec_module(integrity)
VerifiedBundle=integrity.VerifiedBundle
target=Path(sys.argv[sys.argv.index('--')+1]);out=VerifiedBundle(target);scene=bpy.context.scene
controls={'A':(.25,.035),'B':(.31,.095),'C':(.29,.18),'D':(.32,.28),'E':(.18,.20),'F':(.12,.135),'G':(.29,.07),'H':(.27,.16),'X':(.19,.027)}
colors={'cyan':(0.15,.75,.66,1),'deep':(.006,.013,.029,1),'white':(.91,.86,.76,1),'rose':(.73,.25,.15,1)}
materials={};layer=None
def setup_mouth():
 global layer
 root=bpy.data.objects['SCOUT / animated character root'];old=bpy.data.objects['08 / smile'];bpy.data.objects.remove(old,do_unlink=True)
 for name,color in colors.items():
  m=bpy.data.materials.new('Scout phoneme / '+name);bpy.data.materials.create_gpencil_data(m);m.grease_pencil.show_fill=True;m.grease_pencil.show_stroke=False;m.grease_pencil.fill_color=color;materials[name]=m
 mouth=bpy.data.grease_pencils_v3.new('Scout | editable mouth drawings A-H, X');obj=bpy.data.objects.new('08 / automatic lip sync (editable shapes)',mouth);scene.collection.objects.link(obj);obj.parent=root;obj.location=(0,1.37,.15)
 for m in materials.values():mouth.materials.append(m)
 layer=mouth.layers.new('Rhubarb switch frames',set_active=True);layer.use_lights=False

def oval(cx,cy,rx,ry,n=40):return [(cx+rx*math.cos(i*2*math.pi/n),cy+ry*math.sin(i*2*math.pi/n)) for i in range(n)]
def draw(frame,shape):
 if layer is None:setup_mouth()
 rx,ry=controls[shape]; paths=[(oval(0,0,rx+.025,ry+.025),'cyan'),(oval(0,0,rx,ry),'deep')]
 if shape in 'BCDG':paths.append((oval(0,ry*.49,rx*.79,max(.025,ry*.18)),'white'))
 if shape in 'CDH':paths.append((oval(0,-ry*.50,rx*.56,ry*.26),'rose'))
 if shape=='H':paths.append((oval(0,-ry*.05,rx*.48,ry*.42),'rose'))
 d=layer.frames.new(frame).drawing;d.add_strokes([len(p) for p,_ in paths]);
 for st,(points,name) in zip(d.strokes,paths):
  st.material_index=list(materials).index(name);st.cyclic=True;st.fill_opacity=1
  for pt,(x,y) in zip(st.points,points):pt.position=(x,y,0);pt.radius=.01;pt.opacity=1
 d.tag_positions_changed()
lines=(out/'moho-switch.dat').read_text().splitlines()
if not lines or lines[0]!='MohoSwitch1':raise ValueError('invalid Moho switch header')
frames=[(int(k),shape) for k,shape in (line.split() for line in lines[1:] if line.strip())]
switch_receipt=json.loads((out/'receipt.json').read_text())
switch_fps=switch_receipt.get('fps');switch_duration=switch_receipt.get('duration_seconds');switch_count=switch_receipt.get('switch_frames')
if type(switch_fps) is not int or switch_fps not in (12,24,25,30,60) or not isinstance(switch_duration,(int,float)) or isinstance(switch_duration,bool) or not 0<switch_duration<=120:raise ValueError('invalid switch timing receipt')
if type(switch_count) is not int or not frames or len(frames)!=switch_count or frames[0][0]!=1 or frames[-1]!=(math.ceil(switch_duration*switch_fps)+1,'X') or any(shape not in controls or not 1<=frame<=math.ceil(switch_duration*switch_fps)+1 for frame,shape in frames) or any(b[0]<=a[0] for a,b in zip(frames,frames[1:])):raise ValueError('invalid Moho switch frames')
pairs=dict(frames)
data=json.loads((out/'mouth-cues.json').read_text());receipt=json.loads((out/'receipt.json').read_text())
fps=receipt.get('fps');duration=receipt.get('duration_seconds');cue_duration=data['metadata']['duration']
if type(fps) is not int or fps not in (12,24,25,30,60) or not isinstance(duration,(int,float)) or isinstance(duration,bool) or not 0<duration<=120 or not isinstance(cue_duration,(int,float)) or isinstance(cue_duration,bool) or not math.isfinite(cue_duration) or abs(cue_duration-duration)>1e-6:raise ValueError('invalid receipt timeline')
for frame,shape in sorted(pairs.items()):draw(frame,shape)
scene.frame_end=math.ceil(duration*fps);scene.frame_start=1;scene.render.fps=fps;scene.render.fps_base=1.0;scene.render.resolution_x=480;scene.render.resolution_y=480;scene.render.resolution_percentage=100
scene['Lip Sync']=f'Original Scout rig with Rhubarb 1.13.0 offline mouth cue timing and editable switch drawings. {fps} FPS.';scene['Mouth frames']=len(pairs)
# Keep exact voice waveform embedded in the editable project.
# Pack only the already authenticated speech bytes, never reopen live audio.
# Save privately, then exclusively publish into the captured original bundle.
with tempfile.TemporaryDirectory(prefix='.rovor-scout-stage-',dir=target.parent) as tmp:
 stage=Path(tmp);wav=stage/'speech.wav';wav.write_bytes(out.speech_bytes())
 sound=bpy.data.sounds.load(str(wav),check_existing=False);sound.pack()
 seq=scene.sequence_editor_create();strip=seq.sequences.new_sound(name='Scout original synthetic dialogue',filepath=str(wav),channel=1,frame_start=1);strip.sound.pack();scene.render.use_sequencer=False
 scene.frame_set(1);scene.render.filepath='//frames/scout_'
 project=stage/'ROVOR-Scout-Lip-Sync.blend';bpy.ops.wm.save_as_mainfile(filepath=str(project));out.publish_blend(project)
print('LIPSYNC_PROOF:',len(pairs),'editable mouth switch frames;',scene.frame_end,'video frames',flush=True)
