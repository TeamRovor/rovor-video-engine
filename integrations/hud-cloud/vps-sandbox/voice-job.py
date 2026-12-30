#!/usr/bin/python3
"""Fixed non-networked local narration entry point; no arbitrary execution."""
import base64,hashlib,json,pathlib,subprocess,sys,tempfile,wave
ROOT=pathlib.Path(__file__).resolve().parent
VOICES={'Bella','Jasper','Luna','Bruno','Rosie','Hugo','Kiki','Leo'}

def main():
    raw=sys.stdin.buffer.read(4097)
    if len(raw)>4096:raise ValueError('request cap')
    p=json.loads(raw);text=p.get('text');voice=p.get('voice');speed=p.get('speed')
    if set(p)!={'text','voice','speed'} or not isinstance(text,str) or not 1<=len(text)<=180 or len(text.encode())>720 or voice not in VOICES or type(speed) not in (float,int) or not .8<=speed<=1.2:raise ValueError('invalid narration')
    with tempfile.TemporaryDirectory(prefix='voice-job-') as tmp:
        path=pathlib.Path(tmp);script=path/'script.txt';script.write_text(text,encoding='utf8');out=path/'result'
        r=subprocess.run(['/usr/bin/python3','-B','-s',str(ROOT/'rovor_kitten_narration.py'),str(script),str(out),'--assets',str(ROOT/'assets'),'--voice',voice,'--speed',str(speed)],stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=57)
        if r.returncode:raise ValueError('voice generation failed')
        wav=out/'speech.wav';data=wav.read_bytes()
        if len(data)>576044:raise ValueError('voice duration cap')
        with wave.open(str(wav),'rb') as w:
            if (w.getnchannels(),w.getsampwidth(),w.getframerate())!=(1,2,24000) or not 2400<=w.getnframes()<=288000 or len(data)!=44+2*w.getnframes():raise ValueError('invalid generated wave')
        print(json.dumps({'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest(),'content_b64':base64.b64encode(data).decode('ascii')},separators=(',',':')))
if __name__=='__main__':
    try:main()
    except Exception:sys.exit(1)
