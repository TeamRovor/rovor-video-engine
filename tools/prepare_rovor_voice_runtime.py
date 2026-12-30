"""Prepare the exact public Linux KittenTTS runtime verified on ROVOR VPS.
Run only on Linux x86_64 Python 3.11, into a new approved local directory.
All packages and model data are release/digest locked. Never execute code during preparation.
"""
import argparse, concurrent.futures, hashlib, json, os, pathlib, stat, urllib.request, zipfile, sys, tempfile
if sys.platform != 'linux' or sys.version_info[:2] != (3,11) or os.uname().machine != 'x86_64': raise SystemExit('This exact wheel lock is for Linux x86_64 / Python 3.11 only.')
p=argparse.ArgumentParser(description='Prepare hash-pinned local KittenTTS runtime data; no voice execution, service creation or system package install.')
p.add_argument('output',type=pathlib.Path);a=p.parse_args();final=a.output.resolve()
if final.exists():raise SystemExit('Use a fresh, nonexisting output directory.')
final.parent.mkdir(parents=True,exist_ok=True)
def require(ok,message):
 if not ok:raise ValueError(message)
lock=pathlib.Path(__file__).resolve().with_name('rovor-voice-wheel-manifest.json')
raw=lock.read_bytes()
if hashlib.sha256(raw).hexdigest()!='50b50c43feb5a6e4d543caba4758c35288f764d8fc6ae225efe89a50ec0ca3ea':raise SystemExit('Wheel-lock digest mismatch.')
manifest=json.loads(raw);require(len(manifest)==15,"Unexpected wheel count.")
with tempfile.TemporaryDirectory(prefix='.rovor-voice-stage-',dir=final.parent) as tmp:
 root=pathlib.Path(tmp)
 wheels=root/'wheels';site=root/'site';assets=root/'assets';(assets/'kitten-model').mkdir(parents=True);wheels.mkdir();site.mkdir()
 BASE='https://huggingface.co/KittenML/kitten-tts-mini-0.8/resolve/c02725660cea441db4c383af69f1f26f5cd00947/'
 model=[('kittentts-0.8.0-py3-none-any.whl','https://github.com/KittenML/KittenTTS/releases/download/0.8/kittentts-0.8.0-py3-none-any.whl','cba97464da2ec56384b9fc03004449dadbe6d9abd16aa89e98953027854fd7d9',21601),('kitten-model/kitten_tts_mini_v0_8.onnx',BASE+'kitten_tts_mini_v0_8.onnx','0f5bbae4fc4800c98dbc544a87ecfa79510de2fb8222db30d12e5bfe9177df91',78268016),('kitten-model/voices.npz',BASE+'voices.npz','40ad2638952b77b7b2f30127e2608e169fc69dd256b53bd8aaa3409a33193c42',3278902),('kitten-model/config.json',BASE+'config.json','6b160bc9b19e24ecb21e84bc14f8a7da21fdf47ec72d42450bc5cf514b61804a',470)]
 def fetch(target,url,sha,size):
  require(url.startswith(('https://files.pythonhosted.org/','https://github.com/KittenML/KittenTTS/releases/download/0.8/','https://huggingface.co/KittenML/kitten-tts-mini-0.8/resolve/')) and 0<size<100_000_000,'Unapproved asset source or size.')
  with urllib.request.urlopen(url,timeout=35) as r,target.open('wb') as f:
   h=hashlib.sha256();count=0
   while True:
    b=r.read(1024*1024)
    if not b:break
    count+=len(b);require(count<=size,"Asset exceeds locked size.");h.update(b);f.write(b)
  require(count==size and h.hexdigest()==sha,"Asset digest/size mismatch: "+target.name)
  return target
 jobs=[(wheels/x['name'],x['url'],x['sha256'],x['size']) for x in manifest]+[(assets/n,u,h,s) for n,u,h,s in model]
 with concurrent.futures.ThreadPoolExecutor(3) as ex:list(ex.map(lambda j:fetch(*j),jobs))
 for x in manifest:
  p=wheels/x['name']
  with zipfile.ZipFile(p) as z:
   for i in z.infolist():
    sub=pathlib.PurePosixPath(i.filename);mode=i.external_attr>>16
    require(bool(sub.parts) and not sub.is_absolute() and '..' not in sub.parts and not stat.S_ISLNK(mode) and '.data' not in sub.parts[0] and i.file_size<=100_000_000,'Unsafe wheel entry.')
    target=site/i.filename
    if i.is_dir():target.mkdir(parents=True,exist_ok=True);continue
    target.parent.mkdir(parents=True,exist_ok=True);require(not target.exists(),"Duplicate wheel entry.");target.write_bytes(z.read(i));target.chmod(0o644)
 print(json.dumps({'verified_wheels':len(manifest),'verified_model_assets':len(model),'isolated_site_bytes':sum(f.stat().st_size for f in site.rglob('*') if f.is_file())}))
 require(not final.exists(),'Output appeared during preparation.')
 root.rename(final)
