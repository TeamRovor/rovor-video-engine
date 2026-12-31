"""Fixed original ROVOR service commercial. Actual motion, story and CTA;
only pinned authentic mark, local geometry, fonts, original sound effects.
No model code, network, imported recordings, clients or publication."""
import base64, hashlib, io, json, math, pathlib, subprocess, sys, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFont

SIZE=640; FPS=24; DURATION=8; FRAMES=FPS*DURATION; RATE=24000
ROOT=pathlib.Path('/tmp')
MARK_SHA='b010769ac489461f83e0f16f5db53fefe56c77e4bc0312644d1e0a846eea1314'
def sha(data): return hashlib.sha256(data).hexdigest()
def ease(t):
    t=max(0.,min(1.,t));return t*t*(3-2*t)
def font(n,bold=False):
    return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans'+('-Bold' if bold else '')+'.ttf',n)
def centered(draw,text,y,f,fill):
    w=draw.textlength(text,font=f);draw.text(((SIZE-w)/2,y),text,font=f,fill=fill)
def run_tool(cmd):
    return subprocess.run(cmd,capture_output=True,timeout=20,check=True).stdout

def authentic_mark():
    data=pathlib.Path('/mark.png').read_bytes()
    if sha(data)!=MARK_SHA:raise ValueError('brand')
    mark=Image.open(io.BytesIO(data)).convert('RGBA')
    if mark.size!=(2006,1520) or not mark.getbbox():raise ValueError('brand_dimensions')
    mark=mark.crop(mark.getbbox())
    mark.thumbnail((70,46),Image.Resampling.LANCZOS)
    return mark

def visuals(mark):
    """Four editorial scenes with distinct service demonstrations."""
    grey=(165,190,207);ink=(19,33,48);white=(235,243,246);accent=(108,218,223)
    title=font(48,True);body=font(18);small=font(12,True);micro=font(10)
    y,x=np.mgrid[:SIZE,:SIZE]
    g=15+17*np.exp(-(((x-390)/400)**2+((y-200)/420)**2))*1.2
    backdrop=np.stack([g*.74,g*.98,g*1.34],axis=-1).clip(0,255).astype(np.uint8)
    base=Image.fromarray(backdrop,'RGB').convert('RGBA')
    d=ImageDraw.Draw(base)
    d.rounded_rectangle((26,26,613,613),radius=22,outline=(49,73,91),width=1)
    d.rounded_rectangle((51,50,132,107),radius=11,fill=white)
    base.alpha_composite(mark,(51+(81-mark.width)//2,50+(57-mark.height)//2))
    d.text((146,67),'ROVOR DIGITAL',font=small,fill=white)
    d.line((51,126,589,126),fill=(61,90,108),width=1)
    d.line((51,553,589,553),fill=(61,90,108),width=1)
    d.text((51,575),'DIGITAL CREATIVE STUDIO',font=small,fill=grey)
    d.text((433,575),'rovordigital.com',font=small,fill=accent)
    def scene(index,headline,sub):
        im=base.copy();dr=ImageDraw.Draw(im)
        dr.text((51,150),f'0{index+1}  /  CONNECTED DIGITAL PRESENCE',font=small,fill=accent)
        dr.text((49,174),headline,font=title,fill=white)
        dr.text((53,241),sub,font=body,fill=grey)
        return im,dr
    # Website: a responsive interface, no false statistics, testimonials or fake clients.
    web,dw=scene(0,'Websites.','Clear digital experiences.')
    dw.rounded_rectangle((96,303,508,509),radius=16,fill=(25,44,63),outline=(88,147,168),width=2)
    dw.rounded_rectangle((108,315,496,498),radius=10,fill=(218,232,234))
    dw.rectangle((108,340,496,348),fill=(77,110,126))
    for i in range(3):dw.ellipse((120+i*12,326,126+i*12,332),fill=(49,79,92))
    dw.rounded_rectangle((125,359,288,426),radius=5,fill=(36,68,91))
    dw.rectangle((139,369,236,377),fill=white);dw.rectangle((139,385,254,390),fill=grey)
    dw.rounded_rectangle((139,403,192,415),radius=3,fill=accent)
    for j in range(3):dw.rounded_rectangle((305,360+j*22,470,373+j*22),radius=4,fill=(142,168,178))
    for i in range(3):dw.rounded_rectangle((125+i*116,440,231+i*116,481),radius=6,fill=(100,131,149))
    dw.rounded_rectangle((456,360,535,522),radius=11,fill=(15,28,42),outline=(117,175,191),width=2)
    dw.rounded_rectangle((462,370,529,512),radius=7,fill=(205,222,227))
    dw.rounded_rectangle((468,381,523,421),radius=4,fill=(42,74,92))
    for j in range(3):dw.rectangle((470,435+j*12,521,440+j*12),fill=(91,126,141))
    # Brand: a standalone system of visual shapes, palettes and editorial rhythm.
    branding,db=scene(1,'Branding.','One consistent visual identity.')
    db.rounded_rectangle((96,303,544,518),radius=17,fill=(224,234,235))
    db.ellipse((127,326,305,504),fill=(34,65,89))
    db.polygon([(216,341),(284,397),(225,483),(154,425)],fill=(111,211,215))
    db.rounded_rectangle((332,331,515,471),radius=11,fill=(31,47,61))
    db.text((349,348),'Aa',font=font(64,True),fill=white)
    for j,c in enumerate([(34,65,89),(108,218,223),(165,190,207)]):
        db.rounded_rectangle((332+j*61,486,382+j*61,504),radius=3,fill=c)
    # Content: original abstract timeline, preview and play icon; no fake client footage.
    content,dc=scene(2,'Content.','Ideas that move across channels.')
    dc.rounded_rectangle((98,305,541,515),radius=15,fill=(27,45,63),outline=(81,132,153),width=2)
    dc.rounded_rectangle((111,319,354,451),radius=9,fill=(35,66,87))
    dc.polygon([(115,441),(205,350),(291,436),(349,377),(349,446)],fill=(62,113,139))
    dc.ellipse((216,341,286,411),fill=(95,204,210))
    dc.polygon([(239,357),(239,394),(267,375)],fill=(23,43,58))
    for j in range(2):dc.rounded_rectangle((367,320+j*68,524,382+j*68),radius=6,fill=(57+j*21,86+j*22,109+j*23))
    dc.line((125,470,522,470),fill=(82,132,155),width=2)
    for i,w in enumerate([112,91,143]):dc.rounded_rectangle((124+sum([112,91,143][:i])+8*i,484,124+sum([112,91,143][:i])+8*i+w,501),radius=4,fill=(77+i*15,148+i*12,167+i*11))
    # CTA with brand signature: no logo wallpaper.
    cta=base.copy();dt=ImageDraw.Draw(cta)
    dt.text((51,155),'04  /  ONE CONNECTED DIGITAL PRESENCE',font=small,fill=accent)
    dt.text((49,188),'One connected',font=font(46,True),fill=white)
    dt.text((49,245),'digital presence.',font=font(46,True),fill=white)
    dt.text((52,323),'Websites  ·  Branding  ·  Content',font=body,fill=grey)
    dt.line((52,368,588,368),fill=(66,104,128),width=1)
    dt.rounded_rectangle((51,398,589,478),radius=13,fill=(207,237,235))
    centered(dt,'Explore ROVOR Digital',420,font(25,True),ink)
    centered(dt,'rovordigital.com',487,font(19),accent)
    return [web,branding,content,cta]

def audio():
    """Original brief transition sounds, never sampled music."""
    t=np.arange(RATE*DURATION,dtype=np.float64)/RATE
    rng=np.random.default_rng(54221)
    noise=rng.normal(0,1,t.size);low=np.convolve(noise,np.ones(13)/13,mode='same')
    sig=np.zeros(t.size)
    for start in (0.,2.,4.,6.):
        sig+=np.exp(-((t-(start+.13))/.08)**2)*low*.15
        q=np.maximum(0,t-(start+.23))
        sig+=np.where(t>=start+.23,np.sin(2*np.pi*(110*q+4*q*q))*np.exp(-q*12),0)*.075
    sig*=np.minimum(1,t/.025)*np.minimum(1,(DURATION-t)/.12)
    stereo=np.stack([sig,sig*.94],axis=1)
    with wave.open(str(ROOT/'sound.wav'),'wb') as w:
        w.setnchannels(2);w.setsampwidth(2);w.setframerate(RATE)
        w.writeframes((np.clip(stereo,-.75,.75)*32767).astype('<i2').tobytes())

def main():
    scenes=visuals(authentic_mark());audio()
    cmd=['/usr/bin/ffmpeg','-nostdin','-v','error','-f','rawvideo','-pix_fmt','rgb24','-s','640x640','-r','24','-i','pipe:0','-i',str(ROOT/'sound.wav'),'-map','0:v:0','-map','1:a:0','-map_metadata','-1','-map_chapters','-1','-c:v','libx264','-preset','ultrafast','-crf','24','-maxrate','1100k','-bufsize','2200k','-threads','2','-pix_fmt','yuv420p','-c:a','aac','-b:a','64k','-shortest','-movflags','+faststart',str(ROOT/'commercial.mp4')]
    p=subprocess.Popen(cmd,stdin=subprocess.PIPE,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
    try:
        for frame in range(FRAMES):
            index=frame//(2*FPS);sec=frame/FPS;u=sec-index*2
            image=scenes[index].copy()
            if index>0 and u<.20:image=Image.blend(scenes[index-1],image,ease(u/.20))
            d=ImageDraw.Draw(image)
            # Moving progress line and service-specific pulse ensure a true motion output.
            d.line((51,542,589,542),fill=(51,85,108),width=2)
            d.line((51,542,51+int(538*sec/DURATION),542),fill=(111,221,224),width=3)
            if index<3:
                xx=102+int(432*ease(u/1.75));d.ellipse((xx-4,534,xx+4,542),fill=(229,249,247))
            if frame==174:image.convert('RGB').resize((400,400),Image.Resampling.LANCZOS).quantize(colors=128).save(ROOT/'poster.png',optimize=True)
            p.stdin.write(image.convert('RGB').tobytes())
        p.stdin.close()
        if p.wait(timeout=25)!=0:raise RuntimeError('encode')
    finally:
        if p.poll() is None:p.kill();p.wait()
    output=(ROOT/'commercial.mp4').read_bytes();poster=(ROOT/'poster.png').read_bytes()
    info=json.loads(run_tool(['/usr/bin/ffprobe','-v','error','-show_streams','-show_format','-of','json',str(ROOT/'commercial.mp4')]))
    v=next((s for s in info['streams'] if s['codec_type']=='video'),{});a=next((s for s in info['streams'] if s['codec_type']=='audio'),{})
    if len(info['streams'])!=2 or v.get('codec_name')!='h264' or (v.get('width'),v.get('height'))!=(SIZE,SIZE) or int(v.get('nb_frames',0))!=FRAMES or a.get('codec_name')!='aac' or abs(float(info['format']['duration'])-DURATION)>.12 or not 4096<=len(output)<=1572864 or not 1024<=len(poster)<=250000:raise ValueError('output')
    run_tool(['/usr/bin/ffmpeg','-nostdin','-v','error','-threads','1','-i',str(ROOT/'commercial.mp4'),'-f','null','-'])
    print(json.dumps({'bytes':len(output),'sha256':sha(output),'content_b64':base64.b64encode(output).decode(),'poster_bytes':len(poster),'poster_sha256':sha(poster),'poster_b64':base64.b64encode(poster).decode()},separators=(',',':')))
if __name__=='__main__':
    try:main()
    except Exception:sys.exit(1)
