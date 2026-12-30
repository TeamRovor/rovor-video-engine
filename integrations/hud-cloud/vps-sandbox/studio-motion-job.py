"""Bounded original ROVOR motion asset: Pillow frames, NumPy sound effect,
FFmpeg encode. No model code, network, external art or copyrighted music."""
import base64, hashlib, io, json, math, pathlib, subprocess, sys, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFont
SIZE=640; FPS=24; FRAMES=72; RATE=24000
ROOT=pathlib.Path('/tmp')
EXPECTED='b010769ac489461f83e0f16f5db53fefe56c77e4bc0312644d1e0a846eea1314'

def sha(b):return hashlib.sha256(b).hexdigest()
def smooth(x):
    x=max(0.,min(1.,x));return x*x*(3-2*x)
def font(n,bold=False):return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans'+('-Bold' if bold else '')+'.ttf',n)
def spaced(draw, text, y, f, spacing, color):
    widths=[draw.textlength(c,font=f) for c in text]
    x=(SIZE-sum(widths)-max(0,len(text)-1)*spacing)/2
    for c,w in zip(text,widths):draw.text((int(x),y),c,font=f,fill=color);x+=w+spacing
def run_tool(cmd):
    r=subprocess.run(cmd,capture_output=True,timeout=15,check=True)
    return r.stdout

def main():
    logo_bytes=pathlib.Path('/mark.png').read_bytes()
    if sha(logo_bytes)!=EXPECTED:raise ValueError('mark')
    mark=Image.open(io.BytesIO(logo_bytes)).convert('RGBA')
    if mark.size!=(2006,1520):raise ValueError('brand_dimensions')
    bounds=mark.getbbox()
    if not bounds:raise ValueError('brand_empty')
    mark=mark.crop(bounds);mark.thumbnail((212,138),Image.Resampling.LANCZOS)
    y,x=np.mgrid[0:SIZE,0:SIZE];xx=(x-SIZE/2)/(SIZE/2);yy=(y-SIZE/2)/(SIZE/2)
    rng=np.random.default_rng(9971)
    grain=rng.integers(-2,3,size=(SIZE,SIZE),dtype=np.int16)
    shade=18+14*np.exp(-((xx+.5)**2+(yy+.5)**2)*.9)+grain
    backdrop=np.stack([shade*.72,shade*.93,shade*1.25],axis=-1).clip(0,255).astype(np.uint8)
    f1,f2,f3=font(12,True),font(35,True),font(13)
    # Entirely original designed effects, not a song or sampled recording.
    t=np.arange(RATE*3,dtype=np.float64)/RATE
    noise=rng.normal(0,1,t.size)
    kernel=np.ones(21)/21;low=np.convolve(noise,kernel,mode='same')
    swoosh=np.exp(-((t-.55)/.17)**2)*low*.17
    hit=np.maximum(0,t-.73);accent=np.where(t>=.73,np.sin(2*np.pi*(92*hit+10*hit*hit))*np.exp(-hit*10),0)*.10
    end=np.sin(2*np.pi*340*np.maximum(0,t-1.8))*np.where(t>=1.8,np.exp(-(t-1.8)*14),0)*.018
    signal=(swoosh+accent+end)*np.minimum(1,t/.025)*np.minimum(1,(3-t)/.08)
    pcm=np.clip(signal,-.8,.8);stereo=np.stack([pcm,pcm*.92],axis=1)
    with wave.open(str(ROOT/'sound.wav'),'wb') as w:
        w.setnchannels(2);w.setsampwidth(2);w.setframerate(RATE)
        w.writeframes((stereo*32767).astype('<i2').tobytes())
    cmd=['/usr/bin/ffmpeg','-nostdin','-v','error','-f','rawvideo','-pix_fmt','rgb24','-s','640x640','-r','24','-i','pipe:0','-i',str(ROOT/'sound.wav'),'-map','0:v:0','-map','1:a:0','-map_metadata','-1','-map_chapters','-1','-c:v','libx264','-preset','ultrafast','-crf','26','-threads','2','-pix_fmt','yuv420p','-c:a','aac','-b:a','96k','-shortest','-movflags','+faststart',str(ROOT/'motion.mp4')]
    p=subprocess.Popen(cmd,stdin=subprocess.PIPE,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
    try:
        for frame in range(FRAMES):
            seconds=frame/FPS;u=smooth(seconds/.8);settle=smooth((seconds-.28)/.65)
            sweep=np.exp(-((xx+yy*.5-(-1.4+2.5*smooth(seconds/2)))**2)/.025)*7
            pixels=(backdrop.astype(np.float32)+sweep[:,:,None]*np.array([.55,.85,1.2])).clip(0,255).astype(np.uint8)
            image=Image.fromarray(pixels,'RGB').convert('RGBA');d=ImageDraw.Draw(image)
            d.rounded_rectangle((47,47,593,593),radius=25,outline=(58,80,100,255),width=1)
            d.line((80,90,202,90),fill=(116,193,219,255),width=2);d.line((438,90,560,90),fill=(69,92,113,255),width=1)
            d.text((80,65),'ROVOR / STUDIO',font=f1,fill=(174,200,214,255))
            d.text((484,65),'01  /  MOTION',font=f1,fill=(174,200,214,255))
            top=int(136+16*(1-u));card=Image.new('RGBA',(480,376),(0,0,0,0));c=ImageDraw.Draw(card)
            c.rounded_rectangle((0,0,479,375),radius=18,fill=(240,242,240,int(255*u)))
            c.rounded_rectangle((11,11,468,364),radius=12,outline=(212,219,221,int(255*u)),width=1)
            logo=mark.copy();logo.putalpha(logo.getchannel('A').point(lambda a:int(a*settle)))
            card.alpha_composite(logo,((480-logo.width)//2,66+(138-logo.height)//2))
            c.line((184,229,296,229),fill=(29,70,92,int(255*settle)),width=1)
            # Measured text placement, not guessed brand artwork.
            text='ROVOR DIGITAL';tw=c.textlength(text,font=f2);c.text(((480-tw)/2,246),text,font=f2,fill=(21,32,39,int(255*settle)))
            subtitle='DESIGN  •  MOTION  •  DIGITAL';tw=c.textlength(subtitle,font=f3);c.text(((480-tw)/2,299),subtitle,font=f3,fill=(71,87,92,int(255*settle)))
            image.alpha_composite(card,(80,top))
            d=ImageDraw.Draw(image);d.line((80,545,560,545),fill=(67,89,106,255),width=1)
            d.line((80,545,int(80+480*min(1,seconds/2.45)),545),fill=(126,205,232,255),width=2)
            spaced(d,'CREATIVE PRODUCTION',562,f1,2,(182,207,218,255))
            rgb=image.convert('RGB')
            if frame==56:
                poster=rgb.resize((400,400),Image.Resampling.LANCZOS).quantize(colors=128);poster.save(ROOT/'poster.png',optimize=True)
            p.stdin.write(rgb.tobytes())
        p.stdin.close()
        if p.wait(timeout=25)!=0:raise RuntimeError('encode')
    finally:
        if p.poll() is None:p.kill();p.wait()
    output=(ROOT/'motion.mp4').read_bytes();poster=(ROOT/'poster.png').read_bytes()
    result=json.loads(run_tool(['/usr/bin/ffprobe','-v','error','-show_streams','-show_format','-of','json',str(ROOT/'motion.mp4')]))
    v=next((s for s in result['streams'] if s['codec_type']=='video'),{});a=next((s for s in result['streams'] if s['codec_type']=='audio'),{})
    if len(result['streams'])!=2 or v.get('codec_name')!='h264' or (v.get('width'),v.get('height'))!=(SIZE,SIZE) or int(v.get('nb_frames',0))!=FRAMES or a.get('codec_name')!='aac' or abs(float(result['format']['duration'])-3)>.12 or not 4096<=len(output)<=1572864 or not 1024<=len(poster)<=250000:raise ValueError('output')
    run_tool(['/usr/bin/ffmpeg','-nostdin','-v','error','-threads','1','-i',str(ROOT/'motion.mp4'),'-f','null','-'])
    print(json.dumps({'bytes':len(output),'sha256':sha(output),'content_b64':base64.b64encode(output).decode(),'poster_bytes':len(poster),'poster_sha256':sha(poster),'poster_b64':base64.b64encode(poster).decode()},separators=(',',':')))
if __name__=='__main__':
    try:main()
    except Exception:sys.exit(1)
