import {mountLocalWavTool,mountVoiceStudio} from './studio-audio.mjs';
import {mountLocalVideoTool} from './studio-video.mjs';
// Local user-selected photo conversion. No upload, model, remote fetch, or source write.
const MAX_BYTES=24*1024*1024;
const PRESETS={square:[1080,1080],story:[1080,1920],wide:[1920,1080]};
export function photoGeometry(w,h,preset,mode){
 if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w>8192||h>8192||w*h>24000000||
    !Object.hasOwn(PRESETS,preset)||!['fit','crop'].includes(mode))return null;
 const [width,height]=PRESETS[preset];
 if(mode==='fit'){
  const scale=Math.min(1,width/w,height/h);
  return {sx:0,sy:0,sw:w,sh:h,width:Math.max(1,Math.floor(w*scale)),height:Math.max(1,Math.floor(h*scale))};
 }
 const ratio=width/height,sw=Math.min(w,h*ratio),sh=sw/ratio,scale=Math.min(1,width/sw,height/sh);
 return {sx:(w-sw)/2,sy:(h-sh)/2,sw,sh,width:Math.max(1,Math.floor(sw*scale)),height:Math.max(1,Math.floor(sh*scale))};
}
// Accept only static PNG or common baseline/progressive JPEG, with dimensions
// checked before allocating the decoded image. APNG is rejected explicitly.
export function photoHeader(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<24||bytes.length>MAX_BYTES)return null;
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let w,h,type;
 if([137,80,78,71,13,10,26,10].every((x,i)=>bytes[i]===x)&&d.getUint32(8)===13&&d.getUint32(12)===0x49484452){
  w=d.getUint32(16);h=d.getUint32(20);type='image/png';
  let pos=8,ended=false;
  while(pos+12<=bytes.length){
   const n=d.getUint32(pos),tag=d.getUint32(pos+4);
   if(n>bytes.length-pos-12||tag===0x6163544c||tag===0x6663544c||tag===0x66644154)return null;
   pos+=n+12;
   if(tag===0x49454e44){ended=n===0&&pos===bytes.length;break;}
  }
  if(!ended)return null;
 }else if(bytes[0]===255&&bytes[1]===216){
  type='image/jpeg';
  let pos=2;
  while(pos+4<bytes.length){
   if(bytes[pos++]!==255)return null;
   while(bytes[pos]===255)pos++;
   const marker=bytes[pos++];
   if(marker===0xda||marker===0xd9)break;
   if(pos+2>bytes.length)return null;
   const len=d.getUint16(pos);
   if(len<2||pos+len>bytes.length)return null;
   if([0xc0,0xc1,0xc2].includes(marker)){
    if(len<8||w!==undefined)return null;
    h=d.getUint16(pos+3);w=d.getUint16(pos+5);
   }else if(marker>=0xc0&&marker<=0xcf&&![0xc4,0xc8,0xcc].includes(marker))return null;
   pos+=len;
  }
 }else return null;
 return photoGeometry(w,h,'square','fit')?{width:w,height:h,type}:null;
}
export function mountLocalPhotoTool({doc,win,creative,group,make,button,linked,isActive,isDestroyed}){
 const section=group(doc,'LOCAL MEDIA TOOL','Resize or crop a photo','Select a PNG or JPEG, choose the frame and export a new image. Your original stays on this device.');
 const detail=make(doc,'details','rw-local-photo'),file=make(doc,'input','rw-project-input');
 file.type='file';file.accept='.png,.jpg,.jpeg,image/png,image/jpeg';file.setAttribute('aria-label','Choose local photo');
 const controls=make(doc,'div','rw-project-fields'),fields=[];
 const select=(label,options)=>{
  const wrap=make(doc,'label','rw-project-field',label),el=make(doc,'select','rw-project-input');el.setAttribute('aria-label',label);
  for(const [value,title]of options){const o=make(doc,'option','',title);o.value=value;el.append(o);}
  wrap.append(el);controls.append(wrap);fields.push(el);return el;
 };
 const preset=select('Photo size',[['square','Square · up to 1080 × 1080'],['story','Story · up to 1080 × 1920'],['wide','Landscape · up to 1920 × 1080']]);
 const mode=select('Photo framing',[['fit','Keep entire image'],['crop','Center crop to frame']]);
 const format=select('Photo format',[['image/jpeg','JPEG · compact'],['image/png','PNG · lossless / transparent']]);
 const qualityLabel=make(doc,'label','rw-project-field','JPEG quality'),quality=make(doc,'input','rw-project-input');quality.type='range';quality.min='40';quality.max='95';quality.value='85';quality.setAttribute('aria-label','JPEG quality');qualityLabel.append(quality);controls.append(qualityLabel);fields.push(quality);
 const canvas=make(doc,'canvas','rw-photo-preview');canvas.width=canvas.height=1;canvas.hidden=true;canvas.setAttribute('role','img');canvas.style.cssText='max-width:100%;max-height:300px;width:auto;height:auto;object-fit:contain';
 const status=make(doc,'p','rw-source','Choose a static image up to 24 MiB and 24 megapixels.');status.setAttribute('role','status');
 const actions=make(doc,'div','rw-actions'),prepare=button(doc,'Prepare photo',()=>encode(),'rw-button rw-primary'),download=linked(doc,'Download photo','#','rw-button');
 prepare.disabled=true;download.hidden=true;download.download='';actions.append(prepare,download);
 detail.append(make(doc,'summary','','Open photo editor'),file,controls,canvas,actions,status);section.append(detail);creative.append(section);controls.hidden=true;
 let epoch=0,source=null,sourceUrl=null,outputUrl=null,busy=false;
 function discardOutput(){epoch++;busy=false;if(outputUrl){win.URL.revokeObjectURL(outputUrl);outputUrl=null;}download.hidden=true;download.href='#';download.download='';}
 function clear(){discardOutput();if(source)source.removeAttribute('src');source=null;if(sourceUrl){win.URL.revokeObjectURL(sourceUrl);sourceUrl=null;}file.value='';canvas.width=canvas.height=1;canvas.hidden=true;controls.hidden=true;prepare.disabled=true;status.textContent='Choose a static image up to 24 MiB and 24 megapixels.';}
 function render(){
  discardOutput();prepare.disabled=true;canvas.hidden=true;qualityLabel.hidden=format.value!=='image/jpeg';
  if(!source||!isActive()||isDestroyed())return;
  const g=photoGeometry(source.naturalWidth,source.naturalHeight,preset.value,mode.value);if(!g)return;
  try{
   canvas.width=g.width;canvas.height=g.height;const ctx=canvas.getContext('2d');if(!ctx)throw Error('canvas');
   if(format.value==='image/jpeg'){ctx.fillStyle='#ffffff';ctx.fillRect(0,0,g.width,g.height);}
   ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(source,g.sx,g.sy,g.sw,g.sh,0,0,g.width,g.height);
   canvas.hidden=false;canvas.setAttribute('aria-label','Photo preview '+g.width+' by '+g.height+' pixels');prepare.disabled=false;
   status.textContent=g.width+' × '+g.height+' · '+(mode.value==='crop'?'center crop':'entire image')+' · no upscaling.';
  }catch{status.textContent='Photo preview unavailable in this browser.';}
 }
 file.addEventListener('change',async()=>{
  const f=file.files?.[0];clear();if(!f)return;const token=epoch;
  if(!/\.(?:png|jpe?g)$/i.test(f.name)||!f.size||f.size>MAX_BYTES){status.textContent='Choose a PNG or JPEG under 24 MiB.';return;}
  status.textContent='Reading image locally…';
  try{
   const bytes=new Uint8Array(await f.arrayBuffer());if(token!==epoch||isDestroyed()||!isActive())return;
   const header=photoHeader(bytes);if(!header)throw Error('header');
   const image=make(doc,'img','');sourceUrl=win.URL.createObjectURL(new Blob([bytes],{type:header.type}));image.src=sourceUrl;
   await image.decode();if(token!==epoch||isDestroyed()||!isActive())return;
   if(!photoGeometry(image.naturalWidth,image.naturalHeight,'square','fit')||
      !((image.naturalWidth===header.width&&image.naturalHeight===header.height)||(header.type==='image/jpeg'&&image.naturalWidth===header.height&&image.naturalHeight===header.width)))throw Error('dimensions');
   source=image;controls.hidden=false;render();
  }catch{if(token===epoch){clear();status.textContent='Unsupported, oversized or damaged image. Choose a static PNG or JPEG.';}}
 });
 for(const input of fields)input.addEventListener('input',render);
 function encode(){
  if(busy||prepare.disabled||canvas.hidden||!isActive())return;
  discardOutput();const current=epoch,type=format.value;busy=true;prepare.disabled=true;status.textContent='Encoding locally…';
  try{canvas.toBlob(blob=>{
   if(current!==epoch||isDestroyed()||!isActive())return;busy=false;prepare.disabled=false;
   if(!blob||blob.type!==type||!blob.size||blob.size>16*1024*1024){status.textContent='Image export unavailable. Try a smaller frame or JPEG.';return;}
   outputUrl=win.URL.createObjectURL(blob);download.href=outputUrl;download.download='rovor-photo-'+preset.value+(type==='image/png'?'.png':'.jpg');download.hidden=false;
   status.textContent=canvas.width+' × '+canvas.height+' · '+blob.size.toLocaleString()+' bytes · original unchanged.';
  },type,Number(quality.value)/100);}catch{busy=false;prepare.disabled=false;status.textContent='Image export unavailable.';}
 }
 return {clear};
}

export function mountLocalMediaTools(options){
 const voice=mountVoiceStudio(options),audio=mountLocalWavTool(options),photo=mountLocalPhotoTool(options),video=mountLocalVideoTool(options);
 return {clear(){voice.clear();audio.clear();photo.clear();video.clear();}};
}
