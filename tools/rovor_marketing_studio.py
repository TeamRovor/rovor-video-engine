"""Public-safe ROVOR creative compiler. Editable SVG, native-resolution PNG,
a real motion export and a source manifest. No network, arbitrary code from
briefs, client facts, publication, model inference or paid resources."""
import argparse, hashlib, html, json, math, re, shutil, struct, subprocess, sys, tempfile
from pathlib import Path
from xml.etree import ElementTree as ET
ROOT=Path(__file__).resolve().parent
MARK_SHA='b216cfcf97912ee299b0a034e5411085ceffc42038f36da46de76d117f4851ce'
FORMATS={'square':(1080,1080),'story':(1080,1920),'landscape':(1920,1080)}
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def esc(v):return html.escape(v,quote=True)
def ease(v):v=max(0,min(1,v));return v*v*(3-2*v)
def load_brief(p):
 b=json.loads(Path(p).read_text())
 expected={'brand','campaign','eyebrow','headline','support','cta','url','caption','post_alt'}
 if set(b)!=expected or b['brand']!='ROVOR DIGITAL' or b['url']!='rovordigital.com':raise ValueError('fixed public-brand scope required')
 for k,maxlen in [('campaign',80),('eyebrow',40),('cta',48),('caption',650),('post_alt',280)]:
  if not isinstance(b[k],str) or not 1<=len(b[k])<=maxlen or re.search(r'[<>\x00-\x1f]',b[k]):raise ValueError('invalid '+k)
 for k,n in [('headline',30),('support',62)]:
  if not isinstance(b[k],list) or len(b[k])!=2 or not all(isinstance(x,str) and 1<=len(x)<=n and not re.search(r'[<>\x00-\x1f]',x) for x in b[k]):raise ValueError('two short lines required')
 return b
def mark_inner():
 p=ROOT/'rovor-mark.svg'
 if not p.is_file():p=ROOT.parent/'dashboard'/'command-center'/'rovor-mark.svg'
 if sha(p)!=MARK_SHA:raise ValueError('authentic ROVOR mark checksum does not match')
 t=p.read_text()
 if not t.startswith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 837 601">') or not t.rstrip().endswith('</svg>'):raise ValueError('unexpected mark structure')
 return t[t.index('>')+1:t.rindex('</svg>')]
MARK=mark_inner()
def txt(x,y,value,size=30,color='#e4edf5',weight=400,tracking=0,anchor='start'):
 return f'<text x="{x}" y="{y}" fill="{color}" font-family="DejaVu Sans" font-size="{size}" font-weight="{weight}" letter-spacing="{tracking}" text-anchor="{anchor}">{esc(value)}</text>'
def group(content,x=0,y=0,scale=1,opacity=1):
 return f'<g transform="translate({x:.2f} {y:.2f}) scale({scale:.3f})" opacity="{opacity:.4f}">{content}</g>'
def plate(x,y,w,h,opacity,front=False,angle=0):
 # Geometric layered assembly; no fake chart numbers or illegible claim text.
 q=f'<g transform="translate({x} {y}) matrix(1,-.165,.30,.89,0,0)" opacity="{opacity}">'
 q+=f'<rect x="5" y="13" width="{w}" height="{h}" rx="24" fill="#060c14" opacity=".65"/>'
 q+=f'<rect width="{w}" height="{h}" rx="24" fill="url(#{"front" if front else "glass"})" stroke="#{ "7dcee2" if front else "52677d" }" stroke-width="1.7"/>'
 q+=f'<path d="M24 1 H{w-24}" stroke="#e4f3ff" opacity=".62" stroke-width="1.5" stroke-linecap="round"/>'
 if not front:
  q+=f'<path d="M28 42 H{w-32} M28 64 H{w-78}" stroke="#8db9c9" opacity=".21" stroke-width="2"/>'
  q+=f'<rect x="{w-76}" y="{h-37}" width="45" height="4" rx="2" fill="#5ed5df" opacity=".5"/>'
 else:
  q+=f'<path d="M26 49 H{w-26}" stroke="#90b6c8" opacity=".35"/>'
  for i,c in enumerate(['#c4d4e0','#779aad','#65d4df']):q+=f'<circle cx="{28+i*14}" cy="25" r="3.1" fill="{c}"/>'
  q+=f'<rect x="{w-96}" y="21" width="68" height="8" rx="4" fill="#b1cad4" opacity=".35"/>'
  q+=f'<g transform="translate(0 6) rotate({angle:.2f} 224 195)">'
  # Distinct abstract signal: two intertwined arcs meeting at exact center;
  # the nodes represent the four touchpoints, not live statistics.
  q+='<circle cx="224" cy="195" r="106" fill="none" stroke="#4b819a" stroke-width="1.5" opacity=".45"/>'
  q+='<circle cx="224" cy="195" r="75" fill="none" stroke="#45697b" stroke-width="1" opacity=".8"/>'
  q+='<path d="M118 195 A106 106 0 0 1 224 89 A106 106 0 0 1 330 195" fill="none" stroke="#6ce0e7" stroke-width="9" stroke-linecap="round"/>'
  q+='<path d="M330 195 A106 106 0 0 1 224 301 A106 106 0 0 1 118 195" fill="none" stroke="#e4eef3" stroke-width="9" stroke-linecap="round" opacity=".94"/>'
  q+='<path d="M154 195 H294 M224 125 V265" stroke="#9bd9e8" opacity=".32" stroke-width="1.2"/>'
  for xx,yy in [(118,195),(330,195),(224,89),(224,301)]:q+=f'<circle cx="{xx}" cy="{yy}" r="8" fill="#101b2a" stroke="#c9f9fc" stroke-width="2"/>'
  q+='<circle cx="224" cy="195" r="23" fill="#baf7f5" opacity=".12"/><circle cx="224" cy="195" r="8" fill="#a6eff0"/>'
  q+='</g><path d="M30 331 H124 M30 342 H97 M324 331 H416 M353 342 H416" stroke="#93b6c6" opacity=".50" stroke-width="2" stroke-linecap="round"/>'
 return q+'</g>'
def motif(t):
 shift=math.sin(t*1.75)*8
 q='<ellipse cx="5" cy="195" rx="285" ry="54" fill="#02050b" opacity=".62"/>'
 q+='<ellipse cx="5" cy="-20" rx="365" ry="280" fill="url(#halo)" opacity=".65"/>'
 q+='<g fill="none" stroke="#39546a" stroke-width="1.2" opacity=".48"><ellipse cx="0" cy="25" rx="365" ry="216" transform="rotate(-17)"/><ellipse cx="0" cy="25" rx="330" ry="195" transform="rotate(-17)"/></g>'
 for x,y in [(-318,-79),(296,81),(-246,198),(260,-166)]:
  q+=f'<circle cx="{x}" cy="{y}" r="3" fill="#82cfdc" opacity=".78"/>'
 q+=plate(-292+shift*.45,-225,448,375,.58)+plate(-263+shift*.65,-238,448,375,.76)+plate(-228+shift,-251,448,375,.99,True,angle=math.sin(t*.68)*30)
 return q
def svg_for(b,fmt,t=3):
 w,h=FORMATS[fmt]
 if fmt=='story':
  x,y=80,96;hx,hy=80,304;ey=210;sz=87;support_y=493;fx,fy,fs=540,1090,1.30;cta_y=1663;footer=1820
 elif fmt=='square':
  x,y=66,54;hx,hy=66,238;ey=164;sz=74;support_y=390;fx,fy,fs=585,725,.87;cta_y=937;footer=1030
 else:
  x,y=94,74;hx,hy=94,365;ey=230;sz=92;support_y=575;fx,fy,fs=1410,570,1.06;cta_y=830;footer=1011
 motion=t<4.8; a=ease((t-.12)/.52);bvis=ease((t-.52)/.62);cvis=ease((t-1.10)/.65);off=(1-bvis)*22
 defs="""<defs>
 <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1" gradientUnits="objectBoundingBox"><stop offset="0" stop-color="#101926"/><stop offset="1" stop-color="#080d15"/></linearGradient>
 <radialGradient id="halo"><stop offset="0" stop-color="#35829a" stop-opacity=".40"/><stop offset=".60" stop-color="#21465b" stop-opacity=".18"/><stop offset="1" stop-color="#0b121b" stop-opacity="0"/></radialGradient>
 <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#30485d"/><stop offset=".65" stop-color="#202e3c"/><stop offset="1" stop-color="#141d2a"/></linearGradient>
 <linearGradient id="front" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#324b63"/><stop offset=".46" stop-color="#1a2b40"/><stop offset="1" stop-color="#142033"/></linearGradient></defs>"""
 base=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img" aria-label="{esc(b["post_alt"])}">{defs}<rect width="{w}" height="{h}" fill="url(#bg)"/>'
 base+=f'<rect x="{x-13}" y="{y-13}" width="{w-2*x+26}" height="{h-2*y+26}" rx="32" fill="none" stroke="#334555" stroke-width="1.5" opacity=".64"/>'
 base+=f'<svg x="{x}" y="{y}" width="66" height="48" viewBox="0 0 837 601">{MARK}</svg>'
 base+=txt(x+83,y+34,b['brand'],22,'#edf4f7',700,3)
 base+=f'<path d="M{x} {y+73} H{w-x}" stroke="#5b7890" opacity=".35"/>'
 eyecopy=txt(hx,ey,b['eyebrow'],18,'#91dae1',700,3)
 headline=txt(hx,hy,b['headline'][0],sz,'#f1f5f7',700,-2)+txt(hx,hy+sz*1.10,b['headline'][1],sz,'#f1f5f7',700,-2)
 body=txt(hx,support_y,b['support'][0],30,'#b9cbd6',400)+txt(hx,support_y+44,b['support'][1],30,'#b9cbd6',400)
 base+=group(eyecopy+headline+body,0,off,1,bvis)+group(motif(t),fx,fy+(1-a)*22,fs,a)
 ct=f'<rect x="{hx}" y="{cta_y-42}" width="5" height="42" rx="2" fill="#7de3e6"/>'+txt(hx+18,cta_y-12,b['cta'],30,'#ecf3f6',700)+txt(hx+18,cta_y+28,b['url'],23,'#97cedc')
 base+=group(ct,0,(1-cvis)*10,1,cvis)+f'<path d="M{x} {footer-42} H{w-x}" stroke="#344b60" stroke-width="1.2"/>'
 base+=txt(x,footer-12,'CREATIVE SYSTEMS  /  WEB  /  BRAND  /  CONTENT',14,'#84a0b1',400,2)+txt(w-x,footer-12,'ROVOR',14,'#84a0b1',400,2,'end')
 return base+'</svg>'
def export_svg(svg,path,width=None):
 path=Path(path);sp=path.with_suffix('.svg');sp.write_text(svg)
 cmd=['inkscape',str(sp),'--export-type=png','--export-filename='+str(path)]
 if width:cmd.append('--export-width='+str(width))
 subprocess.run(cmd,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
def doctor():
 # Local capability check only. Optional tools are reported honestly.
 commands=["blender","inkscape","ffmpeg","ffprobe","magick","synfig","rhubarb","csound","manim"]
 return {"source":"local_capability_check","available":{c:bool(shutil.which(c)) for c in commands},"inference_used":False,"publication":False}
def png_size(path):
 data=Path(path).read_bytes()
 if data[:8]!=b"\x89PNG\r\n\x1a\n" or data[12:16]!=b"IHDR":raise ValueError("invalid PNG export")
 return struct.unpack(">II",data[16:24])
def main():
 p=argparse.ArgumentParser(description="ROVOR offline marketing studio")
 p.add_argument("--brief",type=Path,default=ROOT/"rovor-marketing-brief.json")
 p.add_argument("--output",type=Path)
 p.add_argument("--motion",action="store_true")
 p.add_argument("--editable-only",action="store_true")
 p.add_argument("--audio-seed",type=int,default=42)
 p.add_argument("--audio-style",choices=["studio","ambient","cinematic","upbeat"],default="studio")
 p.add_argument("--doctor",action="store_true")
 args=p.parse_args()
 if args.doctor:
  print(json.dumps(doctor(),indent=2));return
 if args.output is None:raise SystemExit("Provide a fresh --output directory")
 if args.editable_only and args.motion:raise SystemExit("Motion requires the full renderer")
 required=([] if args.editable_only else ["inkscape"])+(["ffmpeg","ffprobe"] if args.motion else [])
 if any(not shutil.which(c) for c in required):raise SystemExit("Required creative tool missing: "+", ".join(c for c in required if not shutil.which(c)))
 b=load_brief(args.brief);out=args.output.resolve()
 if args.output.is_symlink() or (out.exists() and any(out.iterdir())):raise SystemExit("Refusing to overwrite a nonempty campaign directory")
 out.mkdir(parents=True,exist_ok=True)
 for fmt,size in FORMATS.items():
  if args.editable_only:
   (out/f"ROVOR-{fmt}.svg").write_text(svg_for(b,fmt));continue
  target=out/f"ROVOR-{fmt}.png";export_svg(svg_for(b,fmt),target)
  if png_size(target)!=size:raise ValueError("incorrect "+fmt+" export dimensions")
 (out/"campaign-copy.txt").write_text(b["campaign"]+"\n\nCaption\n"+b["caption"]+"\n\nAlt text\n"+b["post_alt"]+"\n\nCTA\n"+b["cta"]+" — "+b["url"]+"\n")
 media=None
 if args.motion:
  # This script is a fixed local recipe, not instructions from the brief.
  subprocess.run([sys.executable,str(ROOT/"rovor_marketing_audio.py"),"--output",str(out),"--seed",str(args.audio_seed),"--style",args.audio_style],check=True)
  audio=out/"ROVOR-Original-Backdrop.wav"
  subprocess.run(["ffmpeg","-v","error","-i",str(audio),"-c:a","libmp3lame","-b:a","192k",str(out/"ROVOR-Original-Backdrop.mp3")],check=True)
  with tempfile.TemporaryDirectory(prefix="rovor-frames-",dir=out) as temp:
   frames=Path(temp);fps=24;count=96
   for i in range(count):
    target=frames/f"frame_{i:04d}.png";export_svg(svg_for(b,"story",i/fps),target)
    target.with_suffix(".svg").unlink()
   mp4=out/"ROVOR-story-motion.mp4"
   subprocess.run(["ffmpeg","-v","error","-framerate","24","-i",str(frames/"frame_%04d.png"),"-i",str(audio),"-map","0:v","-map","1:a","-c:v","libx264","-crf","18","-pix_fmt","yuv420p","-c:a","aac","-b:a","192k","-af","afade=t=out:st=3.6:d=0.4","-t","4","-movflags","+faststart",str(mp4)],check=True)
  subprocess.run(["ffmpeg","-v","error","-i",str(mp4),"-f","null","-"],check=True)
  info=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_streams","-of","json",str(mp4)]))
  tracks=info["streams"]
  if len(tracks)!=2:raise ValueError("unexpected media streams")
  video=next(t for t in tracks if t["codec_type"]=="video");audio_track=next(t for t in tracks if t["codec_type"]=="audio")
  if not (video["codec_name"]=="h264" and (video["width"],video["height"])==FORMATS["story"] and video["r_frame_rate"]=="24/1" and int(video["nb_frames"])==96 and abs(float(video["duration"])-4)<.04 and audio_track["codec_name"]=="aac" and audio_track["channels"]==2):raise ValueError("media receipt mismatch")
  media={"width":1080,"height":1920,"frames":96,"fps":24,"duration_ms":4000,"audio":"original_synthesized_stereo","audio_style":args.audio_style,"audio_seed":args.audio_seed,"format":"h264+aac"}
 manifest={"campaign":b["campaign"],"mark_sha256":MARK_SHA,"inference_used":False,"publication":False,"source":"original vector geometry and authentic ROVOR mark; optional original oscillator/noise audio","formats":FORMATS,"motion":media,"editable_only":args.editable_only,"files":[{"filename":f.name,"bytes":f.stat().st_size,"sha256":sha(f)} for f in sorted(out.iterdir()) if f.is_file() and f.name!="manifest.json"]}
 (out/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
 print(json.dumps({"state":"complete","output":str(out),"files":len(manifest["files"]),"motion":media,"inference_used":False,"publication":False}))
if __name__=="__main__":main()
