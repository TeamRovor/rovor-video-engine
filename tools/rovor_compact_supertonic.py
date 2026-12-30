#!/usr/bin/env python3
"""Rebuild the compact Supertonic candidate locally, using synthetic calibration only.
This is an offline engineering utility, not production admission or a runtime installer.
"""
import argparse,hashlib,importlib.util,json,os,pathlib,shutil,tempfile
P=pathlib.Path
LOCK='2a7229e5d1a7fba50b351b8ba6217764a2768523ebdd9fb7ca2f2ca5ab707323'
os.environ['OMP_NUM_THREADS']='1';os.environ['OPENBLAS_NUM_THREADS']='1'
def digest(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('assets',type=P);p.add_argument('output',type=P);a=p.parse_args();a.assets=a.assets.resolve();a.output=a.output.resolve()
 if a.output.exists() or not a.output.parent.is_dir():p.error('fresh output directory required')
 lock=a.assets/'supertonic-model-lock.json'
 if not lock.is_file() or digest(lock)!=LOCK:p.error('model lock mismatch')
 meta=json.loads(lock.read_text())
 for name,h in meta['files'].items():
  f=a.assets/name
  if not f.is_file() or digest(f)!=h:p.error('model asset mismatch: '+name)
 import numpy as np,onnxruntime as ort
 from onnxruntime.quantization import CalibrationDataReader,QuantFormat,QuantType,quantize_static
 ort.disable_telemetry_events();opts=ort.SessionOptions();opts.intra_op_num_threads=1;opts.inter_op_num_threads=1;opts.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL
 spec=importlib.util.spec_from_file_location('pinned_helper',a.assets/'helper.py');helper=importlib.util.module_from_spec(spec);spec.loader.exec_module(helper)
 samples=[];sessions=list(helper.load_onnx_all(str(a.assets/'onnx'),opts,['CPUExecutionProvider']))
 class Recorder:
  def __init__(self,s):self.s=s
  def run(self,output_names,input_feed):
   if int(input_feed['current_step'][0]) in (0,4,7):samples.append({k:np.array(v,copy=True) for k,v in input_feed.items()})
   return self.s.run(output_names,input_feed)
 sessions[2]=Recorder(sessions[2]);model=str(a.assets/'onnx');tts=helper.TextToSpeech(helper.load_cfgs(model),helper.load_text_processor(model),*sessions);np.random.seed(123)
 for voice,text in [('M1','A brand is more than a logo.'),('F3','Give it movement, personality, and a voice of its own.'),('M3','Good ideas have to be seen, heard, and remembered.'),('F1','Bring your ideas to life.')]:
  tts(text,'en',helper.load_voice_style([str(a.assets/'voice_styles'/f'{voice}.json')]),8,.96)
 del tts,sessions
 if len(samples)!=12:raise RuntimeError('expected twelve synthetic calibration inputs')
 class Reader(CalibrationDataReader):
  def __init__(self):self.it=iter(samples)
  def get_next(self):return next(self.it,None)
  def rewind(self):self.it=iter(samples)
 with tempfile.TemporaryDirectory(prefix='.compact-',dir=a.output.parent) as tmp:
  root=P(tmp)/'candidate';root.mkdir()
  for f in (a.assets/'onnx').iterdir():
   if f.name!='vector_estimator.onnx':shutil.copyfile(f,root/f.name)
  quantize_static(str(a.assets/'onnx/vector_estimator.onnx'),str(root/'vector_estimator.onnx'),Reader(),quant_format=QuantFormat.QDQ,activation_type=QuantType.QInt8,weight_type=QuantType.QInt8,per_channel=True,op_types_to_quantize=['Conv'])
  ort.InferenceSession(str(root/'vector_estimator.onnx'),sess_options=opts,providers=['CPUExecutionProvider'])
  receipt={'model_revision':meta['model_revision'],'model_license':'OpenRAIL-M; use restrictions apply','synthetic_samples':len(samples),'files':{f.name:{'bytes':f.stat().st_size,'sha256':digest(f)} for f in root.iterdir() if f.is_file()}};(root/'receipt.json').write_text(json.dumps(receipt,indent=2)+'\n');root.rename(a.output)
 print('Offline compact candidate generated; separate quality and VPS admission required.')
if __name__=='__main__':main()
