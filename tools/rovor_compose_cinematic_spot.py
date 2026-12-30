#!/usr/bin/env python3
"""Compose an original ROVOR vertical brand spot from approved logo scene, owned visual and voice assets."""
from pathlib import Path
import argparse
from PIL import Image,ImageDraw,ImageFont
import subprocess as sp
import sys
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--project',type=Path,default=Path(__file__).resolve().parent)
parser.add_argument('--product',type=Path)
parser.add_argument('--bed',type=Path)
parser.add_argument('--voice',type=Path)
parser.add_argument('--transition',type=Path,required=True)
parser.add_argument('--font',type=Path,default=Path('/usr/share/fonts/truetype/artifacts/inter/Inter_400Regular.ttf'))
parser.add_argument('--bold',type=Path,default=Path('/usr/share/fonts/truetype/artifacts/inter/Inter_700Bold.ttf'))
parser.add_argument('--overlay-only',action='store_true')
a=parser.parse_args()
P=a.project.resolve()
assert P.is_dir(), 'Project folder must exist'
assert a.font.is_file() and a.bold.is_file(), 'Supply licensed regular and bold fonts'
W,H=1080,1920
font=str(a.font)
bold=str(a.bold)
def overlay(name, lines):
 im=Image.new('RGBA',(W,H));d=ImageDraw.Draw(im)
 # Thin, precisely tracked type; no frames, cards or panel chrome.
 for text,y,size,tracking,color,f in lines:
  ft=ImageFont.truetype(f,size)
  glyphs=[d.textlength(c,font=ft) for c in text]; x=(W-sum(glyphs)-tracking*(len(text)-1))/2
  for c,g in zip(text,glyphs):
   d.text((x,y+ft.getmetrics()[0]),c,font=ft,fill=color,anchor='ls');x+=g+tracking
 im.save(P/name)
overlay('product-type.png',[('DESIGN THAT MOVES.',1570,44,4,(255,251,245,240),bold)])
overlay('logo-type.png',[('R O V O R   D I G I T A L',1470,38,1,(240,246,250,250),font),('rovordigital.com',1557,28,1.5,(198,214,224,235),font)])
if a.overlay_only:raise SystemExit
assets=P.parent/'rovor-premium-campaign/assets'
product=a.product or assets/'product.mp4'
bed=a.bed or assets/'bed.wav'
voice=a.voice or P/'narration/voice1/speech.wav'
assert all(x.is_file() for x in (product,bed,voice,a.transition)), 'Local product, music bed and narration files required'
frames=P/'frames';assert all((frames/f'logo_{i:04}.png').is_file() for i in range(1,61)), 'Render not complete'
cmd=['ffmpeg','-nostdin','-v','error','-y','-i',str(product),'-framerate','24','-i',str(frames/'logo_%04d.png'),'-loop','1','-framerate','24','-i',str(P/'product-type.png'),'-loop','1','-framerate','24','-i',str(P/'logo-type.png'),'-i',str(voice),'-i',str(bed),'-i',str(a.transition),'-filter_complex_threads','3','-filter_complex',
"[0:v]scale=1080:1920:flags=lanczos,fps=24,setsar=1,format=yuv420p,trim=end_frame=60,setpts=PTS-STARTPTS[p];[2:v]format=rgba,fade=t=in:st=0.45:d=0.3:alpha=1,fade=t=out:st=2.2:d=0.25:alpha=1,trim=end_frame=60[pt];[p][pt]overlay=shortest=1,fade=t=in:st=0:d=0.2,fade=t=out:st=2.25:d=0.25[a];[1:v]scale=1080:1920:flags=lanczos,fps=24,setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=1.5,trim=end_frame=96,setpts=PTS-STARTPTS[l];[3:v]format=rgba,fade=t=in:st=0.72:d=0.5:alpha=1,trim=end_frame=96[lt];[l][lt]overlay=shortest=1,fade=t=in:st=0:d=0.2,fade=t=out:st=3.6:d=0.4[b];[a][b]concat=n=2:v=1:a=0[v];[4:a]aresample=48000,adelay=450:all=1,apad=whole_dur=6.5,atrim=duration=6.5[voice];[5:a]aresample=48000,atrim=duration=6.5,volume=0.13,afade=t=in:d=0.45,afade=t=out:st=5.7:d=0.8[bed];[6:a]aresample=48000,adelay=2070:all=1,volume=0.65,apad=whole_dur=6.5,atrim=duration=6.5[transition];[voice][bed][transition]amix=inputs=3:duration=first:normalize=0,alimiter=limit=0.92[audio]",'-map','[v]','-map','[audio]','-t','6.5','-c:v','libx264','-crf','17','-preset','medium','-threads','3','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',str(P/'ROVOR-Cinematic-Spot.mp4')]
sp.run(cmd,check=True)
