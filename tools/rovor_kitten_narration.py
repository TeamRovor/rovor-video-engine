#!/usr/bin/env python3
"""Low-memory, offline ROVOR speech adapter for KittenTTS 0.8 (Apache-2.0).
Uses an exact, SHA-verified official wheel and model, extracts only local inference
source, and disables the unused Misaki import that otherwise loads Torch/spaCy.
The upstream license remains intact. No remote services or voice cloning.
"""
import argparse,hashlib,json,os,pathlib,resource,shutil,subprocess,sys,tempfile,time,zipfile
os.environ['OMP_NUM_THREADS']='1';os.environ['OPENBLAS_NUM_THREADS']='1';os.environ['HF_HUB_OFFLINE']='1'
FILES={'kittentts-0.8.0-py3-none-any.whl':'cba97464da2ec56384b9fc03004449dadbe6d9abd16aa89e98953027854fd7d9','kitten-model/kitten_tts_mini_v0_8.onnx':'0f5bbae4fc4800c98dbc544a87ecfa79510de2fb8222db30d12e5bfe9177df91','kitten-model/voices.npz':'40ad2638952b77b7b2f30127e2608e169fc69dd256b53bd8aaa3409a33193c42','kitten-model/config.json':'6b160bc9b19e24ecb21e84bc14f8a7da21fdf47ec72d42450bc5cf514b61804a'}
VOICES=('Bella','Jasper','Luna','Bruno','Rosie','Hugo','Kiki','Leo')
def digest(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('script',type=pathlib.Path);p.add_argument('output',type=pathlib.Path);p.add_argument('--assets',type=pathlib.Path,required=True);p.add_argument('--voice',choices=VOICES,default='Jasper');p.add_argument('--speed',type=float,default=.96);p.add_argument('--mp3',action='store_true');a=p.parse_args()
    if not a.script.is_file() or not 1<=a.script.stat().st_size<=4000:p.error('script must be a UTF-8 text file <=4000 bytes')
    text=a.script.read_text(encoding='utf8').strip()
    if not 1<=len(text)<=500 or not .8<=a.speed<=1.2:p.error('script must have 1-500 characters and speed 0.8-1.2')
    if a.output.exists():p.error('output already exists')
    for name,sha in FILES.items():
        f=a.assets/name
        if not f.is_file() or digest(f)!=sha:p.error('missing or mismatched verified asset: '+name)
    ffmpeg=shutil.which('ffmpeg') if a.mp3 else None
    if a.mp3 and not ffmpeg:p.error('MP3 requires FFmpeg')
    import espeakng_loader
    os.environ['PHONEMIZER_ESPEAK_LIBRARY']=espeakng_loader.get_library_path();os.environ['ESPEAK_DATA_PATH']=espeakng_loader.get_data_path()
    import onnxruntime as ort,numpy as np,soundfile as sf
    ort.disable_telemetry_events();opts=ort.SessionOptions();opts.intra_op_num_threads=1;opts.inter_op_num_threads=1;opts.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL
    a.output.parent.mkdir(parents=True,exist_ok=True);start=time.monotonic()
    with tempfile.TemporaryDirectory(prefix='.rovor-kitten-code-') as code, tempfile.TemporaryDirectory(prefix='.rovor-kitten-output-',dir=a.output.parent) as tmp:
        base=pathlib.Path(code);package=base/'kittentts';package.mkdir();root=pathlib.Path(tmp)
        with zipfile.ZipFile(a.assets/'kittentts-0.8.0-py3-none-any.whl') as z:
            module=z.read('kittentts/onnx_model.py').decode('utf8');needle='from misaki import en, espeak\n'
            if module.count(needle)!=1:raise ValueError('unexpected pinned upstream source')
            module=module.replace(needle,'# ROVOR: removed unused import to avoid loading Torch/spaCy. Upstream KittenTTS 0.8, Apache-2.0.\n')
            (package/'onnx_model.py').write_text(module,encoding='utf8');(package/'preprocess.py').write_bytes(z.read('kittentts/preprocess.py'));(package/'__init__.py').write_text('# Local-only inference subset; no model-download wrapper.\n');(base/'LICENSE').write_bytes(z.read('kittentts-0.1.0.dist-info/licenses/LICENSE'))
        sys.path.insert(0,str(base));from kittentts.onnx_model import KittenTTS_1_Onnx
        native_session=ort.InferenceSession;ort.InferenceSession=lambda model,*a,**kw:native_session(model,sess_options=opts,providers=['CPUExecutionProvider'])
        try:
            model_path=a.assets/'kitten-model';cfg=json.loads((model_path/'config.json').read_text());engine=KittenTTS_1_Onnx(model_path=str(model_path/cfg['model_file']),voices_path=str(model_path/cfg['voices']),speed_priors=cfg['speed_priors'],voice_aliases=cfg['voice_aliases'])
        finally:ort.InferenceSession=native_session
        sr=24000;samples=np.asarray(engine.generate(text,voice=a.voice,speed=a.speed),dtype=np.float32).reshape(-1)
        if not 2400<=samples.size<=sr*90 or not np.isfinite(samples).all():raise ValueError('invalid speech')
        peak=float(np.max(np.abs(samples)))
        if peak<.0001:raise ValueError('silent output')
        samples=np.pad(samples*(.88/max(peak,.88)),(int(sr*.12),int(sr*.18)));sf.write(root/'speech.wav',samples,sr,subtype='PCM_16');files=['speech.wav']
        if a.mp3:
            subprocess.run([ffmpeg,'-nostdin','-v','error','-i',str(root/'speech.wav'),'-af','loudnorm=I=-16:TP=-1.5:LRA=7','-ar','24000','-ac','1','-c:a','libmp3lame','-b:a','96k',str(root/'speech.mp3')],timeout=40,check=True);files.append('speech.mp3')
        receipt={'model':'KittenTTS mini 0.8','model_license':'Apache-2.0','asset_sha256':FILES,'script_sha256':digest(a.script),'voice':a.voice,'speed':a.speed,'cpu_threads':1,'sample_rate':sr,'duration_seconds':round(samples.size/sr,3),'runtime_seconds':round(time.monotonic()-start,3),'peak_rss_kib':resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,'files':{f:digest(root/f) for f in files}}
        (root/'receipt.json').write_text(json.dumps(receipt,indent=2)+'\n');root.rename(a.output)
    print(json.dumps(receipt,indent=2))
if __name__=='__main__':main()
