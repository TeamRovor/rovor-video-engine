#!/usr/bin/env python3
"""Offline speech-to-mouth-cue adapter for ROVOR's 2D production pipeline.
Requires explicitly installed FFmpeg and Rhubarb 1.13.0. Never downloads or uploads media.
"""
import argparse, hashlib, json, math, pathlib, shutil, subprocess, tempfile, wave

def run(argv, timeout=120):
    return subprocess.run(argv, check=True, timeout=timeout, capture_output=True, text=True)

def digest(path):
    h=hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''):
            h.update(chunk)
    return h.hexdigest()

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('audio',type=pathlib.Path);p.add_argument('output',type=pathlib.Path);p.add_argument('--rhubarb',required=True,type=pathlib.Path);p.add_argument('--dialogue',type=pathlib.Path);p.add_argument('--fps',type=int,choices=(12,24,25,30,60),default=24);p.add_argument('--max-seconds',type=int,choices=range(1,121),default=60);a=p.parse_args()
    source=a.audio.resolve(strict=True); rhubarb=a.rhubarb.resolve(strict=True); ffmpeg=shutil.which('ffmpeg')
    if not source.is_file() or not 1<=source.stat().st_size<=50_000_000: p.error('speech source must be an existing file <=50 MB')
    if not ffmpeg: p.error('FFmpeg not installed')
    if 'version 1.13.0' not in run([str(rhubarb),'--version'],10).stdout: p.error('Rhubarb must be the verified 1.13.0 executable')
    if a.output.exists(): p.error('output directory must not already exist')
    dialogue=[]
    if a.dialogue:
        d=a.dialogue.resolve(strict=True)
        if not d.is_file() or d.stat().st_size>10000 or not d.read_text(encoding='utf8').strip(): p.error('invalid UTF-8 dialogue text')
        dialogue=['-d',str(d)]
    a.output.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='.rovor-lipsync-',dir=a.output.parent) as tmp:
        root=pathlib.Path(tmp);wav=root/'speech.wav'; cues=root/'mouth-cues.json'; dat=root/'moho-switch.dat'
        run([ffmpeg,'-nostdin','-v','error','-i',str(source),'-map','0:a:0','-t',str(a.max_seconds+1),'-ac','1','-ar','16000','-c:a','pcm_s16le',str(wav)],45)
        with wave.open(str(wav),'rb') as f: duration=f.getnframes()/f.getframerate()
        if not 0.1<=duration<=a.max_seconds: p.error('speech duration exceeds requested bound or is empty')
        run([str(rhubarb),'--threads','1','-q','-f','json','-o',str(cues),*dialogue,str(wav)])
        data=json.loads(cues.read_text()); items=data.get('mouthCues',[])
        if not items or not isinstance(items,list) or len(items)>math.ceil(duration*100)+1: raise ValueError('missing or excessive mouth cues')
        end=0
        for c in items:
            if c['value'] not in 'ABCDEFGHX' or len(c['value'])!=1 or not (0<=c['start']<c['end']<=duration+.02) or abs(c['start']-end)>.011: raise ValueError('invalid mouth-cue timing')
            end=c['end']
        if abs(end-duration)>.02: raise ValueError('incomplete mouth-cue coverage')
        import math
        last_playable = math.ceil(end * a.fps)
        f_map={}
        for c in items:
            if c['start'] < end:
                f=min(1+(round(c['start']*100)*a.fps)//100, last_playable)
                if f not in f_map: f_map[f]=c['value']
        f_map[last_playable + 1] = 'X'
        frames=sorted(f_map.items())
        dat.write_text('MohoSwitch1\n' + '\n'.join(f'{k} {v}' for k,v in frames))
        if not frames or frames[0][0]!=1 or any(s not in 'ABCDEFGHX' or len(s)!=1 or not 1<=k<=math.ceil(duration*a.fps)+1 for k,s in frames) or any(b[0]<=a[0] for a,b in zip(frames,frames[1:])): raise ValueError('invalid Moho switch frames')
        data['metadata']['soundFile']='speech.wav';data['metadata']['duration']=duration;cues.write_text(json.dumps(data,indent=2)+'\n')
        receipt={'generator':'Rhubarb Lip Sync 1.13.0 / FFmpeg offline','source_sha256':digest(source),'duration_seconds':duration,'fps':a.fps,'mouth_cues':len(items),'switch_frames':len(frames),'files':{f.name:digest(f) for f in (wav,cues,dat)},'network_used':False}
        (root/'receipt.json').write_text(json.dumps(receipt,indent=2)+'\n'); root.rename(a.output)
    print(json.dumps(receipt,indent=2))
if __name__=='__main__':main()
