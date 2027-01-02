"""Original offline marketing compositor: reuse an already-authorized, exact
video in a new branded portrait advertisement. No new generation, network,
publishing, stock content, or model-selected shell commands."""
import argparse, hashlib, html, json, re, shutil, subprocess
from pathlib import Path
from rovor_marketing_studio import MARK, MARK_SHA, txt, sha
SHA=re.compile(r"^[0-9a-f]{64}$")
def ffprobe(path):
 return json.loads(subprocess.check_output(["ffprobe","-v","error","-show_streams","-show_format","-of","json",str(path)]))
def headline_size(headline):
 # Both lines use one size. Measure the actual rendered typeface when the
 # existing optional imaging package is available; keep a safe conservative
 # fallback for dependency-free editable SVGs and non-Latin fallback fonts.
 longest=max(1,*(len(line) for line in headline))
 fallback=min(87,max(1,int(800/(1.2*longest))))
 try:
  from PIL import ImageFont
  face=ImageFont.truetype("DejaVuSans-Bold.ttf",87)
  widths=[max(face.getlength(line),face.getbbox(line)[2]-min(0,face.getbbox(line)[0])) for line in headline]
  size=min(87,max(1,int(87*820/max(1,*widths))))
  return min(size,fallback) if any(ord(c)>127 for line in headline for c in line) else size
 except (ImportError,OSError,AttributeError,ValueError):
  return fallback
def layout(headline):
 a,b=headline
 size=headline_size(headline)
 # The warm editorial framing is intentionally distinct from the digital
 # signal campaign, and uses the authentic original wheeled mark.
 return f'''<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
 <defs><linearGradient id="paper" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#16283e"/><stop offset="1" stop-color="#0e192b"/></linearGradient></defs>
 <rect width="1080" height="1920" fill="url(#paper)"/>
 <path d="M0 0H1080V17H0Z" fill="#f8c36b"/>
 <rect x="64" y="64" width="952" height="1792" rx="40" fill="none" stroke="#536676" stroke-width="2"/>
 <svg x="95" y="124" width="88" height="63" viewBox="0 0 837 601">{MARK}</svg>
 {txt(207,171,"ROVOR DIGITAL",30,"#f5ebdd",700,3)}
 <path d="M96 231H984" stroke="#536676" stroke-width="2"/>
 {txt(96,309,"ORIGINAL 2D + 3D CREATIVE",24,"#f8c36b",700,3)}
 {txt(96,413,a,size,"#f5ebdd",700,-2)}
 {txt(96,510,b,size,"#f5ebdd",700,-2)}
 <rect x="87" y="557" width="906" height="906" rx="22" fill="#f8c36b" opacity=".95"/>
 <rect x="100" y="570" width="880" height="880" rx="12" fill="#14263d"/>
 {txt(100,1516,"Editable characters. Original sound. Real motion.",32,"#cbd2d9",400)}
 <rect x="100" y="1600" width="880" height="119" rx="20" fill="#f8c36b"/>
 {txt(137,1673,"Explore ROVOR Digital",37,"#14263d",700)}
 {txt(100,1785,"rovordigital.com",28,"#f5ebdd",400)}
 <path d="M100 1814H980" stroke="#536676"/>
 {txt(100,1844,"CREATIVE PRODUCTION STUDIO",17,"#a4b2c3",400,2)}
 </svg>'''
def main():
 p=argparse.ArgumentParser(description="Create a branded portrait video from authorized exact media")
 p.add_argument("--video",type=Path,required=True);p.add_argument("--sha256",required=True)
 p.add_argument("--headline",nargs=2,default=["Make your","ideas move."]);p.add_argument("--output",type=Path,required=True)
 a=p.parse_args();video=a.video.resolve();out=a.output.resolve()
 if any(not shutil.which(c) for c in ["inkscape","ffmpeg","ffprobe"]):raise SystemExit("Inkscape and FFmpeg/ffprobe required")
 if not SHA.fullmatch(a.sha256) or video.suffix.lower()!='.mp4' or not video.is_file() or not 1000<video.stat().st_size<=20*1024*1024 or sha(video)!=a.sha256:raise SystemExit("Verified bounded local video required")
 if any(not 1<=len(t)<=20 or re.search(r"[<>\x00-\x1f]",t) for t in a.headline):raise SystemExit("Two brief plain-text headline lines required")
 if out.exists() and any(out.iterdir()):raise SystemExit("Use a fresh output directory")
 info=ffprobe(video);tracks=info["streams"];v=[t for t in tracks if t["codec_type"]=="video"];aud=[t for t in tracks if t["codec_type"]=="audio"]
 if len(v)!=1 or len(aud)>1 or len(v)+len(aud)!=len(tracks) or v[0]["codec_name"]!='h264':raise SystemExit("Unsupported video tracks")
 duration=float(info["format"]["duration"])
 if not 1<=duration<=15 or not 1<=v[0]["width"]<=1920 or not 1<=v[0]["height"]<=1920:raise SystemExit("Unsupported dimensions or duration")
 out.mkdir(parents=True,exist_ok=True)
 source=out/"ROVOR-motion-ad-layout.svg";source.write_text(layout(a.headline));bg=out/"frame.png"
 subprocess.run(["inkscape",str(source),"--export-type=png","--export-filename="+str(bg)],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 target=out/"ROVOR-motion-ad.mp4"
 filters="[1:v]scale=880:880:force_original_aspect_ratio=decrease,pad=880:880:(ow-iw)/2:(oh-ih)/2:color=0x14263d,setsar=1,format=yuv420p[clip];[0:v][clip]overlay=100:570:shortest=1[out]"
 subprocess.run(["ffmpeg","-v","error","-loop","1","-framerate","24","-i",str(bg),"-i",str(video),"-filter_complex",filters,"-map","[out]","-map","1:a:0?","-c:v","libx264","-crf","18","-pix_fmt","yuv420p","-c:a","aac","-b:a","192k","-r","24","-t",str(duration),"-movflags","+faststart",str(target)],check=True)
 subprocess.run(["ffmpeg","-v","error","-i",str(target),"-f","null","-"],check=True)
 result=ffprobe(target);t=next(q for q in result["streams"] if q["codec_type"]=="video")
 if sorted(q["codec_type"] for q in result["streams"])!=["audio"]*len(aud)+["video"] or t["width"]!=1080 or t["height"]!=1920 or abs(float(result["format"]["duration"])-duration)>.08:raise ValueError("output media mismatch")
 poster=out/"ROVOR-motion-ad-poster.png"
 subprocess.run(["ffmpeg","-v","error","-ss",str(duration/2),"-i",str(target),"-frames:v","1",str(poster)],check=True)
 bg.unlink()
 manifest={"source_video_sha256":a.sha256,"source_bytes":video.stat().st_size,"authentic_mark_sha256":MARK_SHA,"inference_used":False,"publication":False,"preserved_source_audio":bool(aud),"width":1080,"height":1920,"duration_seconds":duration,"files":[{"name":f.name,"bytes":f.stat().st_size,"sha256":sha(f)} for f in sorted(out.iterdir()) if f.is_file()]}
 (out/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n");print(json.dumps({"state":"complete","video":str(target),"duration":duration}))
if __name__=="__main__":main()
