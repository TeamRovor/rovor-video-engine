#!/usr/bin/env python3
"""Create a vertical branded narrated campaign from local, digest-verified assets.
Fixed layout and local FFmpeg/Inkscape only. No inference, network or publication.
Speech tracks may be made with ROVOR's separate offline narration adapters.
"""
import argparse,hashlib,html,json,math,os,pathlib,re,shutil,subprocess,tempfile,textwrap,wave
P=pathlib.Path; MARK_SHA='b216cfcf97912ee299b0a034e5411085ceffc42038f36da46de76d117f4851ce';FPS=24;RATE=24000;FRAME_SAMPLES=1000

def sha(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def run(args,timeout=180):return subprocess.run(args,check=True,capture_output=True,timeout=timeout)
def probe(p):return json.loads(run(['ffprobe','-v','error','-show_format','-show_streams','-of','json',str(p)],30).stdout)
def ref(base,x,maxsize):
 if not isinstance(x,dict) or set(x)!={'path','sha256'} or not re.fullmatch('[a-f0-9]{64}',str(x['sha256'])):raise ValueError('invalid asset reference')
 if P(x['path']).is_absolute():raise ValueError('use relative campaign asset paths')
 p=(base/x['path']).resolve(strict=True)
 if not p.is_relative_to(base) or not p.is_file() or not 1<=p.stat().st_size<=maxsize or sha(p)!=x['sha256']:raise ValueError('asset missing, out of scope, or digest mismatch')
 return p
def plain(s,n):
 if not isinstance(s,str) or not 1<=len(s)<=n or re.search(r'[<>\x00-\x1f]',s):raise ValueError('invalid text')
 return s
def txt(x,y,s,size,color,weight='400',extra=''):
 return f'<text x="{x}" y="{y}" font-family="DejaVu Sans,sans-serif" font-size="{size}" font-weight="{weight}" fill="{color}" {extra}>{html.escape(s)}</text>'
def layout(scene,mark,index,n):
 a=scene['accent'];h=scene['headline'];caption=textwrap.wrap(scene['caption'],width=36,break_long_words=False);assert len(caption)<=3
 # Spacious premium dark editorial design with an independent visual hierarchy.
 lines=''.join(txt(92,1598+50*i,l,39,'#E8EDF4','400') for i,l in enumerate(caption))
 ticks=''.join(f'<rect x="{92+i*298}" y="1828" width="278" height="8" rx="4" fill="{a if i==index else "#314051"}"/>' for i in range(n))
 return f'''<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0C1524"/><stop offset="1" stop-color="#172B41"/></linearGradient></defs><rect width="1080" height="1920" fill="url(#bg)"/><rect x="0" y="0" width="1080" height="12" fill="{a}"/><rect x="62" y="62" width="956" height="1796" rx="40" fill="none" stroke="#334358" stroke-width="2"/><svg x="92" y="112" width="90" height="64" viewBox="0 0 837 601">{mark}</svg>{txt(207,158,'ROVOR DIGITAL',30,'#F0F4F8','700','letter-spacing="3"')}{txt(92,264,scene['label'],25,a,'700','letter-spacing="4"')}<path d="M92 210H988" stroke="#34465B" stroke-width="2"/>{txt(88,374,h[0],94,'#F3F5F9','700','letter-spacing="-5"')}{txt(88,477,h[1],94,a,'700','letter-spacing="-5"')}<rect x="82" y="532" width="916" height="1016" rx="32" fill="{a}"/><rect x="92" y="542" width="896" height="996" rx="20" fill="#101C2D"/>{lines}<path d="M92 1754H988" stroke="#34465B" stroke-width="2"/>{txt(92,1805,'rovordigital.com',31,'#F0F4F8','700')}{txt(988,1805,f'0{index+1} / 0{n}',25,a,'700','text-anchor="end"')}{ticks}</svg>'''
def srt_time(fr):
 ms=round(fr*1000/FPS);h,ms=divmod(ms,3600000);m,ms=divmod(ms,60000);s,ms=divmod(ms,1000);return f'{h:02}:{m:02}:{s:02},{ms:03}'
def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('brief',type=P);p.add_argument('output',type=P);a=p.parse_args();base=a.brief.resolve().parent;out=a.output.resolve()
 if out.exists():p.error('use a new output directory')
 if a.brief.stat().st_size>20000:p.error('brief too large')
 if any(not shutil.which(t) for t in ('ffmpeg','ffprobe','inkscape')):p.error('FFmpeg, ffprobe and Inkscape required')
 b=json.loads(a.brief.read_text());sc=b.get('scenes')
 if set(b)!={'brand','url','mark','bed','scenes'} or b['brand']!='ROVOR DIGITAL' or b['url']!='rovordigital.com' or not isinstance(sc,list) or len(sc)!=3:p.error('three-scene ROVOR campaign required')
 mp=ref(base,b['mark'],10000)
 if sha(mp)!=MARK_SHA:p.error('authentic brand-mark digest mismatch')
 raw=mp.read_text();start='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 837 601">'
 if not raw.startswith(start) or not raw.rstrip().endswith('</svg>'):p.error('unknown mark structure')
 mark=raw.rstrip()[len(start):-6];bed=ref(base,b['bed'],20_000_000)
 valid=[]
 for i,s in enumerate(sc):
  if set(s)!={'label','headline','caption','video','narration','accent'} or not isinstance(s['headline'],list) or len(s['headline'])!=2 or not re.fullmatch('#[a-fA-F0-9]{6}',str(s['accent'])):raise ValueError('invalid scene')
  plain(s['label'],30);[plain(x,15) for x in s['headline']];plain(s['caption'],104)
  v=ref(base,s['video'],25_000_000);n=ref(base,s['narration'],6_000_000);info=probe(v);vv=[q for q in info['streams'] if q['codec_type']=='video'];d=float(info['format']['duration'])
  if len(vv)!=1 or vv[0]['codec_name']!='h264' or not 1<=d<=20 or not 1<=vv[0]['width']<=1920 or not 1<=vv[0]['height']<=1920:raise ValueError('unsupported media')
  with wave.open(str(n),'rb') as w:
   if (w.getnchannels(),w.getsampwidth(),w.getframerate())!=(1,2,RATE):raise ValueError('narration must be 24kHz mono PCM16 WAV')
   data=w.readframes(w.getnframes());count=w.getnframes()
  if not RATE*.5<=count<=RATE*15 or len(data)!=count*2:raise ValueError('invalid narration duration or incomplete PCM data')
  frames=math.ceil(count/FRAME_SAMPLES)+6;valid.append((s,v,data,frames))
 out.parent.mkdir(parents=True,exist_ok=True)
 with tempfile.TemporaryDirectory(prefix='.rovor-campaign-',dir=out.parent) as tmp:
  stage=P(tmp);work=stage/'_working';work.mkdir();frames_total=0;srt=[];clipfiles=[];speech=stage/'narration.wav'
  with wave.open(str(speech),'wb') as w:
   w.setnchannels(1);w.setsampwidth(2);w.setframerate(RATE)
   for i,(s,v,data,frames) in enumerate(valid):
    svg=stage/f'scene-{i+1:02}.svg';svg.write_text(layout(s,mark,i,len(valid)));png=work/f'layout-{i+1:02}.png';run(['inkscape',str(svg),'--export-type=png','--export-filename='+str(png)],45)
    clip=work/f'clip-{i+1:02}.mp4';clipfiles.append(clip);dur=frames/FPS
    vf='[1:v]fps=24,scale=896:996:force_original_aspect_ratio=decrease,pad=896:996:(ow-iw)/2:(oh-ih)/2:color=0x101c2d,setsar=1,tpad=stop_mode=clone:stop_duration=15,format=yuv420p[media];[0:v][media]overlay=92:542:shortest=1,format=yuv420p[out]'
    run(['ffmpeg','-nostdin','-v','error','-y','-loop','1','-framerate','24','-i',str(png),'-i',str(v),'-filter_complex_threads','2','-filter_complex',vf,'-map','[out]','-an','-c:v','libx264','-threads','2','-preset','fast','-crf','19','-r','24','-frames:v',str(frames),str(clip)],180)
    w.writeframes(data+b'\0'*(frames*FRAME_SAMPLES*2-len(data)));srt.append(f'{i+1}\n{srt_time(frames_total)} --> {srt_time(frames_total+frames)}\n{s["caption"]}\n');frames_total+=frames
  (stage/'captions.srt').write_text('\n'.join(srt));(stage/'campaign.json').write_text(json.dumps(b,indent=2)+'\n')
  concat=work/'clips.txt';concat.write_text(''.join(f"file '{c.name}'\n" for c in clipfiles));duration=frames_total/FPS;target=stage/'ROVOR-narrated-campaign.mp4';mix=f'[1:a]loudnorm=I=-16:TP=-1.5:LRA=7,aresample=48000,pan=stereo|c0=c0|c1=c0[voice];[2:a]aresample=48000,volume=0.08,afade=t=in:st=0:d=0.4,afade=t=out:st={max(.1,duration-.65):.4f}:d=0.65[bed];[voice][bed]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.92[out]'
  run(['ffmpeg','-nostdin','-v','error','-y','-f','concat','-safe','0','-i',str(concat),'-i',str(speech),'-stream_loop','-1','-i',str(bed),'-filter_complex',mix,'-map','0:v:0','-map','[out]','-c:v','copy','-c:a','aac','-b:a','160k','-t',str(duration),'-movflags','+faststart',str(target)],180)
  run(['ffmpeg','-v','error','-i',str(target),'-f','null','-'],120);verify=probe(target);v=next(q for q in verify['streams'] if q['codec_type']=='video');aud=next(q for q in verify['streams'] if q['codec_type']=='audio')
  if (v['width'],v['height'],int(v['nb_frames']))!=(1080,1920,frames_total) or abs(float(aud['duration'])-duration)>.1:raise ValueError('unverified output media')
  run(['ffmpeg','-v','error','-ss','1','-i',str(target),'-frames:v','1',str(stage/'poster.png')],30);shutil.rmtree(work)
  receipt={'brand':'ROVOR DIGITAL','authentic_mark_sha256':MARK_SHA,'source_refs':b,'fps':FPS,'frames':frames_total,'duration_seconds':duration,'video_size':[1080,1920],'audio_codec':aud['codec_name'],'publication':False,'files':{f.name:sha(f) for f in stage.iterdir() if f.is_file()}};(stage/'manifest.json').write_text(json.dumps(receipt,indent=2)+'\n');stage.rename(out)
 print(json.dumps({'state':'complete','frames':frames_total,'duration_seconds':duration,'file':str(out/target.name)},indent=2))
if __name__=='__main__':main()
