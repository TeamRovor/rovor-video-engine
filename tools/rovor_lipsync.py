#!/usr/bin/env python3
"""Offline speech-to-mouth-cue adapter for ROVOR's 2D production pipeline.
Requires explicitly installed FFmpeg and Rhubarb 1.13.0. Never downloads or uploads media.
"""
import argparse, hashlib, io, json, math, pathlib, shutil, subprocess, tempfile, wave
try:
    from tools.rovor_lipsync_integrity import (SOURCE_LIMIT, DIALOGUE_LIMIT, FILE_LIMITS, copy_input, verify_input, bounded_digest, bounded_read, publish_directory)
except ModuleNotFoundError as e:
    if e.name not in ('tools', 'tools.rovor_lipsync_integrity'): raise
    from rovor_lipsync_integrity import (SOURCE_LIMIT, DIALOGUE_LIMIT, FILE_LIMITS, copy_input, verify_input, bounded_digest, bounded_read, publish_directory)

def run(argv, timeout=120):
    return subprocess.run(argv, check=True, timeout=timeout, capture_output=True, text=True)

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('audio',type=pathlib.Path);p.add_argument('output',type=pathlib.Path);p.add_argument('--rhubarb',required=True,type=pathlib.Path);p.add_argument('--dialogue',type=pathlib.Path);p.add_argument('--fps',type=int,choices=(12,24,25,30,60),default=24);p.add_argument('--max-seconds',type=int,choices=range(1,121),default=60);a=p.parse_args()
    source=a.audio.absolute(); rhubarb=a.rhubarb.resolve(strict=True); ffmpeg=shutil.which('ffmpeg')
    if not ffmpeg: p.error('FFmpeg not installed')
    if 'version 1.13.0' not in run([str(rhubarb),'--version'],10).stdout: p.error('Rhubarb must be the verified 1.13.0 executable')
    if a.output.is_symlink() or a.output.exists(): p.error('output directory must not already exist')
    a.output.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='.rovor-lipsync-',dir=a.output.parent) as tmp:
        root=pathlib.Path(tmp);wav=root/'speech.wav'; cues=root/'mouth-cues.json'; dat=root/'moho-switch.dat'
        inputs=root/'private-inputs';inputs.mkdir()
        private_source=inputs/('source'+source.suffix[:32])
        source_proof=copy_input(source,private_source,SOURCE_LIMIT)
        dialogue=[];dialogue_proof=None
        if a.dialogue:
            d=a.dialogue.absolute();private_dialogue=inputs/'dialogue.txt'
            dialogue_proof=copy_input(d,private_dialogue,DIALOGUE_LIMIT)
            if not private_dialogue.read_text(encoding='utf8').strip(): p.error('invalid UTF-8 dialogue text')
            dialogue=['-d',str(private_dialogue)]
        # A copied playlist/manifest is not an authenticated speech file:
        # prohibit indirect demuxers and network protocols before probing.
        run([ffmpeg,'-nostdin','-v','error','-protocol_whitelist','file','-format_whitelist','wav,mp3,flac,ogg,aac','-i',str(private_source),'-map','0:a:0','-t',str(a.max_seconds+1),'-ac','1','-ar','16000','-c:a','pcm_s16le',str(wav)],45)
        speech=bounded_read(wav,FILE_LIMITS['speech.wav'])
        speech_sha=hashlib.sha256(speech).hexdigest()
        with wave.open(io.BytesIO(speech),'rb') as f:
            frames,rate=f.getnframes(),f.getframerate()
            if (f.getnchannels(),f.getsampwidth(),rate,f.getcomptype())!=(1,2,16000,'NONE') or len(f.readframes(frames))!=frames*2: p.error('invalid decoded speech waveform')
            duration=frames/rate
        if bounded_digest(private_source,SOURCE_LIMIT)!=source_proof[0]: raise ValueError('private speech snapshot changed')
        if not 0.1<=duration<=a.max_seconds: p.error('speech duration exceeds requested bound or is empty')
        run([str(rhubarb),'--threads','1','-q','-f','json','-o',str(cues),*dialogue,str(wav)])
        if bounded_digest(wav,FILE_LIMITS['speech.wav'])!=speech_sha: raise ValueError('decoded speech changed during recognition')
        data=json.loads(bounded_read(cues,FILE_LIMITS['mouth-cues.json']).decode('utf-8')); items=data.get('mouthCues',[])
        if not items or not isinstance(items,list) or len(items)>math.ceil(duration*100)+1: raise ValueError('missing or excessive mouth cues')
        end=0
        for c in items:
            if c['value'] not in 'ABCDEFGHX' or len(c['value'])!=1 or not (0<=c['start']<c['end']<=duration+.02) or abs(c['start']-end)>.011: raise ValueError('invalid mouth-cue timing')
            end=c['end']
        if abs(end-duration)>.02: raise ValueError('incomplete mouth-cue coverage')
        last_playable=math.ceil(duration*a.fps)
        f_map={}
        for c in items:
            if c['start']>=duration: continue
            f=min(last_playable,1+(round(c['start']*100)*a.fps)//100)
            if f not in f_map: f_map[f]=c['value']
        f_map[last_playable+1]='X'
        frames=sorted(f_map.items())
        dat.write_text('MohoSwitch1\n' + '\n'.join(f'{k} {v}' for k,v in frames))
        if not frames or frames[0][0]!=1 or any(s not in 'ABCDEFGHX' or len(s)!=1 or not 1<=k<=math.ceil(duration*a.fps)+1 for k,s in frames) or any(b[0]<=a[0] for a,b in zip(frames,frames[1:])): raise ValueError('invalid Moho switch frames')
        data['metadata']['soundFile']='speech.wav';data['metadata']['duration']=duration;cues.write_text(json.dumps(data,indent=2)+'\n')
        receipt={'generator':'Rhubarb Lip Sync 1.13.0 / FFmpeg offline','source_sha256':source_proof[0],'duration_seconds':duration,'fps':a.fps,'mouth_cues':len(items),'switch_frames':len(frames),'files':{f.name:bounded_digest(f,FILE_LIMITS[f.name]) for f in (wav,cues,dat)},'network_used':False}
        if receipt['files']['speech.wav']!=speech_sha:raise ValueError('decoded speech changed before receipt')
        (root/'receipt.json').write_text(json.dumps(receipt,indent=2)+'\n')
        verify_input(source,SOURCE_LIMIT,source_proof)
        if dialogue_proof is not None:
            if bounded_digest(private_dialogue,DIALOGUE_LIMIT)!=dialogue_proof[0]:raise ValueError('private dialogue snapshot changed')
            verify_input(d,DIALOGUE_LIMIT,dialogue_proof)
        shutil.rmtree(inputs)
        publish_directory(root,a.output)
    print(json.dumps(receipt,indent=2))
if __name__=='__main__':main()
