#!/usr/bin/env python3
"""ROVOR local narration using the verified Kokoro ONNX model and built-in voices.
Requires kokoro-onnx==0.7.0 and soundfile==0.13.1; never downloads assets or calls a network API.
"""
import argparse,hashlib,json,os,pathlib,resource,shutil,subprocess,tempfile,time
os.environ['OMP_NUM_THREADS']='1';os.environ['OPENBLAS_NUM_THREADS']='1'
MODEL_SHA='ae315a79b623f244700e4afb9246c46a26066782e049ba174bf3ba433970ee9c'
VOICES_SHA='bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d'
VOICE_STYLES={'warm':'af_heart','conversational':'am_michael','bright':'af_bella','energetic':'am_fenrir'}
def digest(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('script',type=pathlib.Path);p.add_argument('output',type=pathlib.Path);p.add_argument('--assets',type=pathlib.Path,required=True);p.add_argument('--voice',choices=VOICE_STYLES,default='conversational');p.add_argument('--speed',type=float,default=.96);p.add_argument('--mp3',action='store_true');a=p.parse_args()
    if not a.script.is_file() or not 1<=a.script.stat().st_size<=4000:p.error('script must be a UTF-8 text file, <=4000 bytes')
    line=a.script.read_text(encoding='utf8').strip()
    if not 1<=len(line)<=500 or not .8<=a.speed<=1.2:p.error('script must have 1-500 characters and speed 0.8-1.2')
    if a.output.exists():p.error('output already exists')
    model=a.assets/'kokoro-v1.0.int8.onnx';voices=a.assets/'voices-v1.0.bin'
    if not model.is_file() or not voices.is_file() or digest(model)!=MODEL_SHA or digest(voices)!=VOICES_SHA:p.error('missing or unverified pinned model files')
    ffmpeg=shutil.which('ffmpeg') if a.mp3 else None
    if a.mp3 and not ffmpeg:p.error('MP3 requested but FFmpeg is not installed')
    import onnxruntime as ort,numpy as np,soundfile as sf
    from kokoro_onnx import Kokoro
    ort.disable_telemetry_events();opts=ort.SessionOptions();opts.intra_op_num_threads=1;opts.inter_op_num_threads=1;opts.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL
    start=time.monotonic();session=ort.InferenceSession(str(model),sess_options=opts,providers=['CPUExecutionProvider']);engine=Kokoro.from_session(session,str(voices));voice=VOICE_STYLES[a.voice]
    samples,sr=engine.create(line,voice=voice,speed=a.speed,lang='en-us',sentence_pause=.17,clause_pause=.1);samples=np.asarray(samples,dtype=np.float32).reshape(-1)
    if sr!=24000 or not 2400<=samples.size<=24000*90 or not np.isfinite(samples).all():raise ValueError('invalid voice output')
    peak=float(np.max(np.abs(samples)))
    if peak<.0001:raise ValueError('silent output')
    samples=samples*(.88/max(peak,.88));samples=np.pad(samples,(int(sr*.12),int(sr*.18)))
    a.output.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='.rovor-voice-',dir=a.output.parent) as tmp:
        root=pathlib.Path(tmp);sf.write(root/'speech.wav',samples,sr,subtype='PCM_16');files=['speech.wav']
        if a.mp3:
            subprocess.run([ffmpeg,'-nostdin','-v','error','-i',str(root/'speech.wav'),'-af','loudnorm=I=-16:TP=-1.5:LRA=7','-ar','24000','-ac','1','-c:a','libmp3lame','-b:a','96k',str(root/'speech.mp3')],check=True,timeout=40);files.append('speech.mp3')
        receipt={'model':'Kokoro v1.0 int8 (Apache-2.0 model and built-in voices)','model_sha256':MODEL_SHA,'voices_sha256':VOICES_SHA,'script_sha256':digest(a.script),'voice_style':a.voice,'voice_id':voice,'speed':a.speed,'sample_rate':sr,'duration_seconds':round(samples.size/sr,3),'cpu_threads':1,'runtime_seconds':round(time.monotonic()-start,3),'peak_rss_kib':resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,'files':{name:digest(root/name) for name in files}}
        (root/'receipt.json').write_text(json.dumps(receipt,indent=2)+'\n');root.rename(a.output)
    print(json.dumps(receipt,indent=2))
if __name__=='__main__':main()
