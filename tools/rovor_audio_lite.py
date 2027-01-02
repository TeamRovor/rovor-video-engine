"""ROVOR lightweight original sample-free audio. Pure Python standard library,
small bounded PCM blocks, no external software, network, inference or imports
of other recordings. Designed for constrained Linux workers."""
import argparse, array, hashlib, json, math, random, sys, wave
from pathlib import Path
SR=44100
STYLES={"studio":(96,.13,.08,.045),"ambient":(76,.16,.055,.0),"cinematic":(80,.15,.06,.085),"upbeat":(116,.11,.12,.085)}
def note(n):return 440*2**((n-69)/12)
def synth(t,f):return math.sin(math.tau*f*t)
def wav(path,seconds,generator):
 n=round(seconds*SR)
 with wave.open(str(path),"wb") as w:
  w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);buf=array.array("h")
  for i in range(n):
   left,right=generator(i/SR)
   for x in (left,right):buf.append(round(max(-.95,min(.95,x))*32767))
   if len(buf)>=8192:
    if sys.byteorder!="little":buf.byteswap()
    w.writeframesraw(buf.tobytes());buf=array.array("h")
  if buf:
   if sys.byteorder!="little":buf.byteswap()
   w.writeframesraw(buf.tobytes())
def score(style,seconds,seed):
 rng=random.Random(seed);bpm,pad_gain,pluck_gain,kick_gain=STYLES[style];beat=60/bpm;bar=beat*4
 tonic=50+rng.randrange(-3,4);scale=[0,2,4,5,7,9,11] if style in ("studio","upbeat") else [0,2,3,5,7,8,10]
 roots=[0,4,5,2] if style=="upbeat" else [0,5,2,4]
 def degree(d):return tonic+scale[d%7]+12*(d//7)
 bars=[]
 for i in range(math.ceil(seconds/bar)):
  root=roots[i%len(roots)]
  if i>=len(roots) and rng.random()<.3:root=(root+2)%7
  ch=[degree(root+j) for j in (0,2,4,6)]
  melody=[note(ch[rng.randrange(4)]+12) for _ in range(8)]
  bars.append(([note(k) for k in ch],melody,note(ch[0]-12)))
 def sample(t):
  bi=min(int(t/bar),len(bars)-1);s=t-bi*bar;ch,melody,bass=bars[bi]
  edge=min(s/.22,1,max(0,bar-s)/.25);end=min(t/.14,1,max(0,seconds-t)/.22)
  base=sum(synth(t,f)+.12*synth(t,2*f) for f in ch)*pad_gain*.25*edge
  det=sum(synth(t,f*1.002) for f in ch)*pad_gain*.10*edge
  u=s%(beat/2);i=min(7,int(s/(beat/2)));pluck=(synth(u,melody[i])+.16*synth(u,melody[i]*2))*min(u/.012,1)*math.exp(-u/(.40 if style=="ambient" else .18))*pluck_gain
  bassnote=synth(t,bass)*math.exp(-(s%(2*beat))/.46)*.075
  ktime=s%beat;kick=math.sin(math.tau*(48*ktime+4*(1-math.exp(-ktime/.045))))*math.exp(-ktime/.055)*kick_gain
  return (base+det+pluck*(.8 if i%2 else 1.2)+bassnote+kick)*end,(base-det+pluck*(1.2 if i%2 else .8)+bassnote+kick)*end
 return sample
def sfx(kind,seed):
 rng=random.Random(seed);duration={"whoosh":.75,"sparkle":1.0,"impact":.65,"click":.14,"rise":1.25}[kind]
 prev=0.
 def sample(t):
  nonlocal prev
  n=rng.uniform(-1,1);prev=.88*prev+.12*n
  if kind=="whoosh":
   x=(n*.16+prev*.18+synth(t,220+500*t/duration)*.10)*math.sin(math.pi*t/duration)**1.6
  elif kind=="sparkle":
   x=0
   for start,f in ((0,880),(.09,1175),(.18,1397),(.35,1047)):
    if t>=start:
     u=t-start;x+=(synth(u,f)+.14*synth(u,2*f))*math.exp(-u/.12)*min(u/.006,1)*.18
  elif kind=="impact":x=(math.sin(math.tau*(44*t+5*(1-math.exp(-t/.033))))*.46+n*.15)*math.exp(-t/.12)
  elif kind=="click":x=(synth(t,950)*.27+n*.13)*math.exp(-t/.018)
  else:x=(synth(t,230+700*t/duration)*.18+n*.10)*(t/duration)**2*min((duration-t)/.10,1)
  return x*.9,x*.81
 return duration,sample
def main():
 p=argparse.ArgumentParser(description="Standard-library original WAV generator")
 p.add_argument("--output",type=Path,required=True);p.add_argument("--style",choices=STYLES,default="studio");p.add_argument("--seconds",type=float,default=10);p.add_argument("--seed",type=int,default=42);a=p.parse_args()
 if not math.isfinite(a.seconds) or not 3<=a.seconds<=30 or not 0<=a.seed<2**32:raise SystemExit("Use 3–30 seconds and an unsigned 32-bit seed")
 out=a.output;out.mkdir(parents=True,exist_ok=True)
 names=["ROVOR-Original-Backdrop.wav"]+["ROVOR-SFX-"+k+".wav" for k in ("whoosh","sparkle","impact","click","rise")]+["audio-lite-manifest.json"]
 if any((out/n).is_symlink() or (out/n).exists() for n in names):raise SystemExit("Refusing to overwrite audio output")
 wav(out/names[0],a.seconds,score(a.style,a.seconds,a.seed))
 for i,k in enumerate(("whoosh","sparkle","impact","click","rise")):
  d,f=sfx(k,a.seed+i+17);wav(out/("ROVOR-SFX-"+k+".wav"),d,f)
 files=[{"filename":n,"bytes":(out/n).stat().st_size,"sha256":hashlib.sha256((out/n).read_bytes()).hexdigest()} for n in names[:-1]]
 manifest={"format":"rovor-audio-lite-v1","style":a.style,"seed":a.seed,"duration_seconds":a.seconds,"sample_rate":SR,"channels":2,"source":"original oscillator and noise synthesis","imported_recordings":False,"inference_used":False,"publication":False,"files":files}
 (out/names[-1]).write_text(json.dumps(manifest,indent=2)+"\n")
 print(json.dumps({"state":"complete","style":a.style,"files":len(files),"seconds":a.seconds}))
if __name__=="__main__":main()
