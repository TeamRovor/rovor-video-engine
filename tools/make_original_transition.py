#!/usr/bin/env python3
"""Original procedural transition SFX; no samples, downloads or existing music."""
import numpy as np, wave
from scipy import signal
from pathlib import Path
sr=48000;n=round(.68*sr);t=np.arange(n)/sr;rng=np.random.default_rng(2841);white=rng.normal(size=n)
filtered=signal.sosfilt(signal.butter(3,[180,3200],btype='bandpass',fs=sr,output='sos'),white)
sweep=np.sin(2*np.pi*(60*t+80*t*t));env=np.sin(np.pi*np.minimum(1,t/.68))**2*np.exp(-1.5*t)
s=(.085*filtered+.09*sweep)*env;left=s*.95;right=np.roll(s,12)*.82;right[:12]=0
arr=np.clip(np.stack((left,right),axis=1),-.22,.22)
with wave.open(str(Path(__file__).resolve().parent/'original-transition.wav'),'wb') as f:
 f.setnchannels(2);f.setsampwidth(2);f.setframerate(sr);f.writeframes((arr*32767).astype('<i2').tobytes())
