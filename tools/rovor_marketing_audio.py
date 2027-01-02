"""ROVOR procedural audio studio: original instrumental beds and sound
effects generated entirely from oscillator/envelope/noise synthesis.
No samples, existing recordings, trained model, network or publishing."""
import argparse, hashlib, json, math, shutil, subprocess, wave
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt

SR=48000
STYLES={
 "studio":{"bpm":96,"pad":.036,"pluck":.065,"kick":.08,"tick":.032,"bass":.09,"decay":.26,"intervals":[0,2,4,6,7,9,11],"roots":[0,5,2,4]},
 "ambient":{"bpm":76,"pad":.066,"pluck":.034,"kick":.0,"tick":.0,"bass":.025,"decay":.58,"intervals":[0,2,3,5,7,8,10],"roots":[0,3,5,2]},
 "cinematic":{"bpm":82,"pad":.052,"pluck":.043,"kick":.055,"tick":.012,"bass":.12,"decay":.34,"intervals":[0,2,3,5,7,8,11],"roots":[0,5,3,4]},
 "upbeat":{"bpm":118,"pad":.026,"pluck":.069,"kick":.15,"tick":.054,"bass":.10,"decay":.16,"intervals":[0,2,4,5,7,9,11],"roots":[0,4,5,1]},
}
def tvec(d):return np.arange(round(d*SR),dtype=np.float64)/SR
def note(n):return 440*2**((n-69)/12)
def softenv(t,a,decay):return np.minimum(t/a,1)*np.exp(-t/decay)
def put(arr,x,start,pan=0,gain=1):
 i=round(start*SR);n=min(len(x),len(arr)-i)
 if n<=0:return
 arr[i:i+n,0]+=x[:n]*gain*np.sqrt((1-pan)*.5);arr[i:i+n,1]+=x[:n]*gain*np.sqrt((1+pan)*.5)
def tone(n,d,a=.012,decay=.35,timbre='pluck'):
 t=tvec(d); f=note(n);ph=2*np.pi*f*t
 if timbre=='pad':
  e=np.minimum(t/.30,1)*np.minimum(np.maximum(0,d-t)/.42,1)
  x=(np.sin(ph)+.19*np.sin(2*ph)+.07*np.sin(3*ph)+.13*np.sin(ph*1.003))*e/1.39
 else:
  x=(np.sin(ph)+.24*np.sin(2*ph)*np.exp(-t/.085)+.11*np.sin(3*ph)*np.exp(-t/.045))*softenv(t,a,decay)
 return x
def bandnoise(rng,d,low,high):
 x=rng.standard_normal(round(d*SR));s=butter(2,[low,high],btype="bandpass",fs=SR,output="sos")
 x=sosfilt(s,x);return x/max(np.max(np.abs(x)),.001)
def normal(a,peak):
 p=np.max(np.abs(a));return a*(peak/max(p,1e-10))
def wave_write(path,a,peak=.85):
 x=normal(a,peak)
 with wave.open(str(path),"wb") as w:w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes(np.int16(np.clip(x,-1,1)*32767).tobytes())
 return x
def delaywash(x,amount=.12):
 y=x.copy()
 for delay,gain in ((.173,amount),(.293,amount*.58),(.431,amount*.3)):
  k=round(delay*SR)
  if len(x)>k:y[k:]+=x[:-k,::-1]*gain
 return y
def build_bed(style,seconds,rng):
 spec=STYLES[style];beat=60/spec["bpm"];bar=4*beat;music=np.zeros((round(seconds*SR),2))
 intervals=spec["intervals"];tonic=50+int(rng.integers(-3,4))
 def degree(d):return tonic+intervals[d%7]+12*(d//7)
 roots=list(spec["roots"]);steps=math.ceil(seconds/bar)
 for b in range(steps):
  start=b*bar;root=roots[b%len(roots)]
  if b>=len(roots) and rng.random()<.34:root=(root+int(rng.integers(1,4)))%7
  chord=[degree(root+k) for k in (0,2,4,6,8)]
  for j,n in enumerate(chord):
   put(music,tone(n,bar+.15,timbre="pad"),start,[-.30,.20,-.45,.40,0][j],spec["pad"])
  for off,vol in [(0,1),(2,.60)]:
   put(music,tone(chord[0]-12,beat*1.25,.02,.45),start+off*beat,0,spec["bass"]*vol)
  if style=="ambient":positions=[.6,2.35]
  elif style=="upbeat":positions=[.10,.53,1.12,1.66,2.12,2.61,3.14,3.64]
  elif style=="cinematic":positions=[.20,1.65,2.58,3.35]
  else:positions=[.20,.92,1.73,2.48,3.34]
  for k,off in enumerate(positions):
   n=chord[(k*2+b+int(rng.integers(0,2)))%len(chord)]+12
   put(music,tone(n,min(beat*1.6,.72),.007,spec["decay"]),start+off*beat,[-.35,.23,-.1,.30][k%4],spec["pluck"]*(.82+.27*rng.random()))
  for off in ([0,1,2,3] if style=="upbeat" else [0,2]):
   if not spec["kick"]:continue
   t=tvec(.23);freq=50+65*np.exp(-t/.032)
   kick=np.sin(2*np.pi*np.cumsum(freq)/SR)*np.exp(-t/.055)
   put(music,kick,start+off*beat,0,spec["kick"])
  for off in (.5,1.5,2.5,3.5):
   if not spec["tick"]:continue
   t=tvec(.08);hat=bandnoise(rng,.08,5500,11000)*np.exp(-t/.024)
   put(music,hat,start+off*beat,.24,spec["tick"]*(.45+.52*rng.random()))
 music=delaywash(music,.16 if style=="ambient" else .10)
 fade=min(round(.28*SR),len(music)//4)
 music[:fade]*=np.linspace(0,1,fade)[:,None];music[-fade:]*=np.linspace(1,0,fade)[:,None]
 return music
def effect(rng,kind):
 d={"whoosh":.75,"sparkle":1.05,"impact":.75,"click":.14,"rise":1.4}[kind]
 a=np.zeros((round(d*SR),2));t=tvec(d)
 if kind=="whoosh":
  x=bandnoise(rng,d,320,4200)*np.sin(np.pi*t/d)**1.5
  f=180+780*np.sin(np.pi*t/(2*d));put(a,x*.70+np.sin(2*np.pi*np.cumsum(f)/SR)*.18*np.sin(np.pi*t/d),0,.12)
 elif kind=="sparkle":
  for off,n in [(0,81),(.09,86),(.18,90),(.35,84)]:
   put(a,tone(n,.65,.006,.14),off,-.35+.65*off/d,.7)
  a=delaywash(a,.14)
 elif kind=="impact":
  f=42+100*np.exp(-t/.035);x=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/.15)
  put(a,x,0,0,.75);put(a,bandnoise(rng,d,220,3600)*np.exp(-t/.095),0,.13,.24)
 elif kind=="click":
  f=660+400*np.exp(-t/.02);put(a,np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/.022),0,0,.70)
  put(a,bandnoise(rng,d,2400,7000)*np.exp(-t/.006),0,.1,.25)
 else:
  f=210*np.exp(np.log(950/210)*t/d);e=np.sin(np.pi*t/(2*d))**2;end=np.minimum((d-t)/.10,1)
  put(a,(np.sin(2*np.pi*np.cumsum(f)/SR)*.65+bandnoise(rng,d,1100,6500)*.35)*e*end,0,.15)
 return a
def main():
 p=argparse.ArgumentParser(description="ROVOR original sample-free music and effects")
 p.add_argument("--output",type=Path,required=True);p.add_argument("--seed",type=int,default=42)
 p.add_argument("--style",choices=STYLES,default="studio");p.add_argument("--seconds",type=float,default=10)
 p.add_argument("--mp3",action="store_true")
 a=p.parse_args()
 if not 0<=a.seed<2**32 or not math.isfinite(a.seconds) or not 3<=a.seconds<=60:raise SystemExit("Use a 32-bit unsigned seed and 3–60-second clip")
 out=a.output
 if out.is_symlink():raise SystemExit("Refusing to overwrite existing audio output")
 out.mkdir(parents=True,exist_ok=True)
 names=["ROVOR-Original-Backdrop.wav","ROVOR-Scout-SFX.wav","ROVOR-Scout-Original-Mix.wav","audio-manifest.json"]+["ROVOR-SFX-"+k+".wav" for k in ("whoosh","sparkle","impact","click","rise")]
 if a.mp3:names.append("ROVOR-Original-Backdrop.mp3")
 if any((out/n).exists() or (out/n).is_symlink() for n in names):raise SystemExit("Refusing to overwrite existing audio output")
 if a.mp3 and not shutil.which("ffmpeg"):raise SystemExit("MP3 export requires FFmpeg")
 rng=np.random.default_rng(a.seed)
 music=wave_write(out/names[0],build_bed(a.style,a.seconds,rng),.70)
 effects={k:wave_write(out/("ROVOR-SFX-"+k+".wav"),effect(rng,k),.58) for k in ("whoosh","sparkle","impact","click","rise")}
 sfx=np.zeros((3*SR,2))
 for k,start,gain in [("whoosh",.54,.48),("sparkle",1.0,.42),("click",.62,.25),("whoosh",1.70,.24)]:
  v=effects[k];i=round(start*SR);n=min(len(v),len(sfx)-i);sfx[i:i+n]+=v[:n]*gain
 sfx=wave_write(out/"ROVOR-Scout-SFX.wav",sfx,.54)
 mix=music[:len(sfx)]*.72+sfx*.70;fade=round(.14*SR);mix[-fade:]*=np.linspace(1,0,fade)[:,None]
 wave_write(out/"ROVOR-Scout-Original-Mix.wav",mix,.85)
 if a.mp3:subprocess.run(["ffmpeg","-v","error","-i",str(out/names[0]),"-c:a","libmp3lame","-b:a","192k",str(out/"ROVOR-Original-Backdrop.mp3")],check=True)
 def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
 manifest={"source":"original oscillator/noise synthesis", "generator_sha256":digest(Path(__file__)),"style":a.style,"seed":a.seed,"duration_seconds":a.seconds,"sample_rate":SR,"channels":2,"imported_recordings":False,"inference_used":False,"publication":False,"files":[{"name":n,"bytes":(out/n).stat().st_size,"sha256":digest(out/n)} for n in names if n!="audio-manifest.json"]}
 (out/"audio-manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
 print(json.dumps({"state":"complete","style":a.style,"seconds":a.seconds,"files":len(manifest["files"])}))
if __name__=="__main__":main()
