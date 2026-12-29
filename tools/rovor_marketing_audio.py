"""Original procedural audio. No samples, models, recordings or existing songs.
Creates a quiet synth bed and separate character movement effects."""
import argparse, wave, numpy as np
from pathlib import Path
from scipy.signal import butter, sosfilt
args=argparse.ArgumentParser(description="Original sample-free audio generator")
args.add_argument("--output",type=Path,required=True)
args.add_argument("--seed",type=int,default=42)
args=args.parse_args()
if not 0<=args.seed<2**32:raise SystemExit("Seed must be an unsigned 32-bit integer")
root=args.output;root.mkdir(parents=True,exist_ok=True)
for name in ("ROVOR-Original-Backdrop.wav","ROVOR-Scout-SFX.wav","ROVOR-Scout-Original-Mix.wav"):
 if (root/name).exists():raise SystemExit("Refusing to overwrite existing output: "+name)
SR=48000; rng=np.random.default_rng(args.seed); transpose=[0,-2,2,-3,3,-5,5][args.seed%7]
def note(n):return 440*2**((n+transpose-69)/12)
def put(arr,x,start,pan=0,gain=1):
 i=int(start*SR);n=min(len(x),len(arr)-i)
 if n<=0:return
 arr[i:i+n,0]+=x[:n]*gain*np.sqrt((1-pan)*.5);arr[i:i+n,1]+=x[:n]*gain*np.sqrt((1+pan)*.5)
def env(t,a,d):
 return np.minimum(t/a,1)*np.exp(-t/d)
def tone(n,d=.5,a=.012,decay=.35,timbre='pluck'):
 t=np.arange(int(d*SR))/SR; f=note(n);ph=2*np.pi*f*t
 if timbre=='pad':
  e=np.minimum(t/.24,1)*np.minimum((d-t)/.35,1)
  x=(np.sin(ph)+.20*np.sin(2*ph)+.10*np.sin(3*ph)+.12*np.sin(ph*1.003))*e/1.42
 else:
  x=(np.sin(ph)+.26*np.sin(2*ph)*np.exp(-t/0.08)+.13*np.sin(3*ph)*np.exp(-t/.04))*env(t,a,decay)
 return x
def noise(d,low,high):
 x=rng.standard_normal(int(d*SR));s=butter(2,[low,high],btype='bandpass',fs=SR,output='sos')
 x=sosfilt(s,x);return x/max(np.max(np.abs(x)),.001)
def wave_write(name,a,peak=.85):
 x=a.copy();p=np.max(np.abs(x));x*=peak/max(p,1e-8)
 with wave.open(str(root/name),'wb') as w:w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes(np.int16(np.clip(x,-1,1)*32767).tobytes())
 return x
# 10 seconds of deliberately restrained original underscore. Four evolving
# chord colors, an asymmetrical pluck phrase and soft percussion.
D=10;music=np.zeros((int(D*SR),2));chords=[(50,57,61,64,69),(47,54,57,62,65),(52,59,62,66,69),(45,52,59,61,66)]
for bar,ch in enumerate(chords):
 start=bar*2.5
 for j,n in enumerate(ch):put(music,tone(n,2.5,timbre='pad'),start,[-.22,.18,-.4,.4,0][j],.032)
 put(music,tone(ch[0]-12,.8,.012,.48),start,-.05,.12)
 put(music,tone(ch[0]-12,.65,.012,.38),start+1.25,.04,.07)
 for k,off in enumerate((.12,.53,1.11,1.63,2.09)):
  n=ch[(k*2+bar)%len(ch)]+12
  put(music,tone(n,.54,.007,.18),start+off,[-.35,.25,-.1,.3,-.25][k],.055 if k!=2 else .075)
 for off in (.0,1.25):
  t=np.arange(int(.24*SR))/SR;freq=50+60*np.exp(-t/.034);kick=np.sin(2*np.pi*np.cumsum(freq)/SR)*np.exp(-t/.057)
  put(music,kick,start+off,0,.085)
 for off in (.62,1.87):
  x=noise(.09,6000,11000)*np.exp(-np.arange(int(.09*SR))/SR/.025)
  put(music,x,start+off,.24,.035)
# Stereo room-like short decays; no prerecorded reverb IR.
dry=music.copy()
for delay,gain in ((.17,.13),(.29,.08),(.43,.04)):
 k=int(delay*SR);music[k:]+=dry[:-k,::-1]*gain
fade=int(.14*SR);music[:fade]*=np.linspace(0,1,fade)[:,None];music[-fade:]*=np.linspace(1,0,fade)[:,None]
music=wave_write('ROVOR-Original-Backdrop.wav',music,.70)
# Separate synced character-motion sound effects, built from oscillators/noise.
sfx=np.zeros((int(3*SR),2))
def sweep(start,d,lo,hi,gain,pan=0):
 t=np.arange(int(d*SR))/SR;freq=lo+(hi-lo)*np.sin(np.pi/2*t/d);sig=np.sin(2*np.pi*np.cumsum(freq)/SR)
 put(sfx,(sig*.4+noise(d,700,3400)*.32)*np.sin(np.pi*t/d)**1.4,start,pan,gain)
sweep(.54,.40,180,750,.13,.3)
for off,n in [(1.00,81),(1.065,86),(1.16,90),(1.48,86)]:
 put(sfx,tone(n,.34,.004,.11),off,.25,.09)
sweep(1.65,.29,550,210,.07,-.1)
for off in (.62,1.87):put(sfx,noise(.035,2500,7000)*np.exp(-np.arange(int(.035*SR))/SR/.008),off,0,.035)
sfx=wave_write('ROVOR-Scout-SFX.wav',sfx,.54)
mix=music[:len(sfx)]*.72+sfx*.70
fade=int(.14*SR);mix[-fade:]*=np.linspace(1,0,fade)[:,None]
wave_write('ROVOR-Scout-Original-Mix.wav',mix)
