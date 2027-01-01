#!/usr/bin/env python3
"""Premium offline voice candidate: exact Supertonic 3, its built-in presets only.
Requires locally staged model assets and official pinned helper, ONNX Runtime,
NumPy, SoundFile, FFmpeg. Never downloads or calls a voice-cloning service.
"""
import argparse,hashlib,importlib.util,json,os,pathlib,resource,shutil,subprocess,tempfile,time
P=pathlib.Path; LOCK='2a7229e5d1a7fba50b351b8ba6217764a2768523ebdd9fb7ca2f2ca5ab707323';VOICES=('M1','M3','F1','F3')
os.environ['OMP_NUM_THREADS']='1';os.environ['OPENBLAS_NUM_THREADS']='1'
def digest(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('output',type=P);p.add_argument('scripts',type=P,nargs='+');p.add_argument('--assets',type=P,required=True);p.add_argument('--voice',choices=VOICES,default='M1');p.add_argument('--speed',type=float,default=.96);p.add_argument('--steps',type=int,choices=(6,8,10,12),default=10);a=p.parse_args()
 if a.output.exists() or not 1<=len(a.scripts)<=3 or not .85<=a.speed<=1.18:p.error('fresh output, 1–3 short scripts and bounded speed required')
 texts=[]
 for script in a.scripts:
  if not script.is_file() or not 1<=script.stat().st_size<=4000:p.error('invalid local UTF-8 script')
  text=script.read_text(encoding='utf8').strip()
  if not 1<=len(text)<=400:p.error('script must be 1–400 characters')
  texts.append(text)
 lock=a.assets/'supertonic-model-lock.json'
 if not lock.is_file() or digest(lock)!=LOCK:p.error('exact model lock missing or altered')
 meta=json.loads(lock.read_text())
 for name,h in meta['files'].items():
  f=a.assets/name
  if not f.is_file() or digest(f)!=h:p.error('model asset hash mismatch: '+name)
 ffmpeg=shutil.which('ffmpeg');
 if not ffmpeg:p.error('local FFmpeg required for reusable 24kHz speech exports')
 import numpy as np,onnxruntime as ort,soundfile as sf
 ort.disable_telemetry_events();opts=ort.SessionOptions();opts.intra_op_num_threads=1;opts.inter_op_num_threads=1;opts.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL
 spec=importlib.util.spec_from_file_location('rovor_pinned_supertonic',a.assets/'helper.py');helper=importlib.util.module_from_spec(spec);spec.loader.exec_module(helper)
 model_dir=str(a.assets/'onnx');tts=helper.TextToSpeech(helper.load_cfgs(model_dir),helper.load_text_processor(model_dir),*helper.load_onnx_all(model_dir,opts,['CPUExecutionProvider']));style=helper.load_voice_style([str(a.assets/'voice_styles'/f'{a.voice}.json')]);a.output.parent.mkdir(parents=True,exist_ok=True)
 with tempfile.TemporaryDirectory(prefix='.rovor-expressive-',dir=a.output.parent) as tmp:
  root=P(tmp);rows=[]
  for i,(script,text) in enumerate(zip(a.scripts,texts),1):
   out=root/f'voice{i}';out.mkdir();start=time.monotonic();wav,duration=tts(text,'en',style,a.steps,a.speed);sample=np.asarray(wav[0,:int(tts.sample_rate*duration[0].item())],dtype=np.float32)
   if not np.isfinite(sample).all() or not .2<=len(sample)/tts.sample_rate<=30 or float(np.max(np.abs(sample)))<.001:raise ValueError('invalid speech')
   sample=np.pad(sample*(.88/max(.88,float(np.max(np.abs(sample))))),(int(tts.sample_rate*.12),int(tts.sample_rate*.18)));sf.write(out/'speech-original.wav',sample,tts.sample_rate,subtype='PCM_16')
   subprocess.run([ffmpeg,'-nostdin','-v','error','-i',str(out/'speech-original.wav'),'-af','loudnorm=I=-16:TP=-1.5:LRA=7','-ar','24000','-ac','1','-c:a','pcm_s16le',str(out/'speech.wav')],check=True,timeout=30)
   r={'model':'Supertonic 3','model_revision':meta['model_revision'],'voice':a.voice,'speed':a.speed,'steps':a.steps,'script_sha256':digest(script),'duration_seconds':round(len(sample)/tts.sample_rate,3),'runtime_seconds':round(time.monotonic()-start,3),'peak_rss_kib':resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,'files':{f.name:digest(f) for f in out.iterdir() if f.is_file()}};(out/'receipt.json').write_text(json.dumps(r,indent=2)+'\n');rows.append(r)
  (root/'receipt.json').write_text(json.dumps({'model_license':'OpenRAIL-M; use restrictions apply','model_revision':meta['model_revision'],'code_revision':meta['code_revision'],'voice':a.voice,'scenes':rows},indent=2)+'\n');root.rename(a.output)
 print(json.dumps({'state':'complete','scenes':len(rows),'voice':a.voice,'peak_rss_kib':resource.getrusage(resource.RUSAGE_SELF).ru_maxrss}))
if __name__=='__main__':main()
