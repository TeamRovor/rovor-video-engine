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
 return {sx:(w-sw)/2,sy:(h-sh)/2,sw,sh,width:(sw>=width&&sh>=height)?width:Math.max(1,Math.floor(sw*scale)),height:(sw>=width&&sh>=height)?height:Math.max(1,Math.floor(sh*scale))};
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

// Owner-selected local chat edits reuse the studio geometry and browser codecs.
// Neither the original file nor the result is sent to a provider or server.
const CHAT_MEDIA_DB='rovor-ask-media-v1', CHAT_MEDIA_STORE='results';
const ephemeralMedia=new Map();
const mediaId=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const mediaTypes=new Set(['image/jpeg','image/png','video/webm','video/mp4']);
function mediaDatabase(){
 return new Promise((resolve,reject)=>{
  if(!globalThis.indexedDB){reject(Error('local_storage'));return;}
  const req=indexedDB.open(CHAT_MEDIA_DB,1);
  req.onupgradeneeded=()=>req.result.createObjectStore(CHAT_MEDIA_STORE,{keyPath:'id'});
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||Error('local_storage'));
 });
}
async function storeChatMedia(blob,name,width,height,detail,signal=null){
 signal?.throwIfAborted();
 if(!blob||!mediaTypes.has(blob.type)||!blob.size||blob.size>64*1024*1024)throw Error('media_export');
 const id=crypto.randomUUID(),savedAt=Date.now(),record={id,blob,name,width,height,detail,savedAt},meta={id,name,type:blob.type,width,height,detail,savedAt};
 try{
  const db=await mediaDatabase();
  try{await new Promise((resolve,reject)=>{
   const tx=db.transaction(CHAT_MEDIA_STORE,'readwrite');
   const abort=()=>{try{tx.abort();}catch{/* A committed result remains a real output. */}};
   const clean=()=>signal?.removeEventListener('abort',abort);
   tx.oncomplete=()=>{clean();resolve();};tx.onerror=()=>{clean();reject(tx.error);};tx.onabort=()=>{clean();reject(signal?.reason||tx.error||Error('local_storage'));};
   if(signal?.aborted){abort();return;}
   signal?.addEventListener('abort',abort,{once:true});tx.objectStore(CHAT_MEDIA_STORE).put(record);
  });}
  finally{db.close();}
 }catch(error){signal?.throwIfAborted();ephemeralMedia.set(id,record);meta.sessionOnly=true;}
 return meta;
}
async function loadChatMedia(id){
 if(!mediaId.test(id||''))return null;
 if(ephemeralMedia.has(id))return ephemeralMedia.get(id);
 const db=await mediaDatabase();
 try{return await new Promise((resolve,reject)=>{const q=db.transaction(CHAT_MEDIA_STORE,'readonly').objectStore(CHAT_MEDIA_STORE).get(id);q.onsuccess=()=>resolve(q.result||null);q.onerror=()=>reject(q.error);});}
 finally{db.close();}
}
// The library reuses the same original private device records as chat. No
// network read or upload, no new storage authority, no generated placeholders.
function chatMediaMetadata(record,sessionOnly=false){
 if(!mediaId.test(record?.id||'')||!mediaTypes.has(record.blob?.type)||!record.blob?.size||record.blob.size>64*1024*1024||
    !Number.isSafeInteger(record.width)||!Number.isSafeInteger(record.height)||record.width<1||record.height<1||typeof record.name!=='string'||typeof record.detail!=='string'||record.name.length>100||record.detail.length>250)return null;
 return {id:record.id,name:record.name,type:record.blob.type,width:record.width,height:record.height,detail:record.detail,
  savedAt:Number.isSafeInteger(record.savedAt)&&record.savedAt>0&&record.savedAt<=Date.now()+60000?record.savedAt:0,...(sessionOnly?{sessionOnly:true}:{})};
}
export async function listDeviceChatMedia(){
 const saved=new Map();
 try{
  const db=await mediaDatabase();
  try{
   await new Promise((resolve,reject)=>{
    const q=db.transaction(CHAT_MEDIA_STORE,'readonly').objectStore(CHAT_MEDIA_STORE).openCursor();
    q.onerror=()=>reject(q.error);q.onsuccess=()=>{const cursor=q.result;if(!cursor){resolve();return;}
     const meta=chatMediaMetadata(cursor.value);if(meta)saved.set(meta.id,meta);cursor.continue();};
   });
  }finally{db.close();}
 }catch{/* Existing temporary results on this device remain available. */}
 for(const record of ephemeralMedia.values()){const meta=chatMediaMetadata(record,true);if(meta&&!saved.has(meta.id))saved.set(meta.id,meta);}
 return [...saved.values()].sort((a,b)=>b.savedAt-a.savedAt||a.id.localeCompare(b.id));
}
// Return only verified local metadata for the newest saved edit of the
// requested kind. Unknown timestamps cannot be called the latest.
export async function latestDeviceChatMedia(kind){
 if(!['image','video'].includes(kind))return null;
 return (await listDeviceChatMedia()).find(m=>m.savedAt>0&&m.type.startsWith(kind+'/'))??null;
}
// A separate, plainly labeled local shelf inside the actual Files workspace.
// It never treats a browser-only result as a cloud artifact or loses a useful
// edit just because the user leaves the conversation.
export function mountDeviceMediaShelf(host){
 const doc=host.ownerDocument,win=doc.defaultView,root=doc.createElement('section'),heading=doc.createElement('h3'),note=doc.createElement('p'),cards=doc.createElement('div'),more=doc.createElement('button');
 root.className='rv-device-media';root.hidden=true;root.style.cssText='margin-top:18px;min-width:0';
 heading.textContent='Your private device edits';note.className='rw-muted';note.textContent='Saved by Ask ROVOR here on this device. Not uploaded to the cloud.';
 cards.className='rv-gallery-grid';more.className='rw-button';more.type='button';more.textContent='Show more edits';more.hidden=true;
 root.append(heading,note,cards,more);host.append(root);
 let epoch=0,visible=[],signature='',rendered=0;
 const date=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
 function addPage(){
  for(const meta of visible.slice(rendered,rendered+6)){
   const article=doc.createElement('article'),title=doc.createElement('strong');article.className='rw-card rv-device-card';
   article.style.cssText='min-width:0;padding:12px';title.textContent=meta.type.startsWith('video/')?'Edited video':'Edited photo or frame';
   article.append(title);if(meta.savedAt){const when=doc.createElement('small');when.style.cssText='display:block;margin-top:5px';when.textContent=date.format(meta.savedAt);article.append(when);}
   cards.append(article);void mountLocalChatMedia(article,meta).then(()=>{if(article.isConnected)for(const action of article.querySelectorAll('.rvc-copy'))action.classList.add('rw-button');});
  }
  rendered=Math.min(visible.length,rendered+6);more.hidden=rendered>=visible.length;
 }
 more.addEventListener('click',addPage);
 async function refresh(videosOnly=false){
  const token=++epoch;const all=await listDeviceChatMedia();if(token!==epoch||!root.isConnected)return;
  const next=all.filter(m=>!videosOnly||m.type.startsWith('video/')),key=JSON.stringify(next.map(m=>[m.id,m.type,m.savedAt,m.sessionOnly||false]));
  root.hidden=!next.length;
  if(key===signature)return;
  signature=key;visible=next;rendered=0;cards.replaceChildren();addPage();
 }
 return {root,refresh};
}
function canvasBlob(canvas,type){
 return new Promise((resolve,reject)=>{try{canvas.toBlob(blob=>blob&&blob.type===type&&blob.size?resolve(blob):reject(Error('media_export')),type,.9);}catch(e){reject(e);}});
}
function staticWebpHeader(bytes){
 if(bytes.length<26||bytes.length>MAX_BYTES)return false;
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),tag=at=>String.fromCharCode(...bytes.subarray(at,at+4)),u24=at=>bytes[at]+256*bytes[at+1]+65536*bytes[at+2];
 if(tag(0)!=='RIFF'||tag(8)!=='WEBP'||v.getUint32(4,true)+8!==bytes.length)return false;
 let at=12,frame=null,canvas=null,parts=0;
 while(at+8<=bytes.length&&parts++<256){
  const kind=tag(at),n=v.getUint32(at+4,true),s=at+8,end=s+n+(n&1);
  if(end>bytes.length||kind==='ANIM'||kind==='ANMF')return false;
  if(kind==='VP8X'){
   if(at!==12||n!==10||(bytes[s]&2))return false;
   canvas=[u24(s+4)+1,u24(s+7)+1];
   if(!photoGeometry(...canvas,'wide','fit'))return false;
  }else if(kind==='VP8L'||kind==='VP8 '){
   if(frame)return false;
   if(kind==='VP8L'){
    if(n<5||bytes[s]!==47)return false;
    const bits=v.getUint32(s+1,true);frame=[(bits&16383)+1,((bits>>>14)&16383)+1];
   }else{
    if(n<10||(bytes[s]&1)||bytes[s+3]!==157||bytes[s+4]!==1||bytes[s+5]!==42)return false;
    frame=[v.getUint16(s+6,true)&16383,v.getUint16(s+8,true)&16383];
   }
   if(!photoGeometry(...frame,'wide','fit'))return false;
  }
  at=end;
 }
 return at===bytes.length&&!!frame&&(!canvas||canvas.every((x,i)=>x===frame[i]));
}
// Share the exact bounded static-photo admission with the chat attachment
// normalizer, so no decoder runs before the same private header check.
export function photoPredecodeValid(bytes,type){
 return bytes instanceof Uint8Array&&(type==='image/webp'?staticWebpHeader(bytes):
  ['image/png','image/jpeg'].includes(type)&&photoHeader(bytes)?.type===type);
}
async function photoEdit(file,intent,signal){
 if(!file||file.size>MAX_BYTES||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('photo_input');
 // Header-check static formats before allocating decoded pixels.
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(!photoPredecodeValid(bytes,file.type))throw Error('photo_input');
 signal?.throwIfAborted();
 const bitmap=await createImageBitmap(file);
 try{
  signal?.throwIfAborted();
  const w=bitmap.width,h=bitmap.height;
  if(!photoGeometry(w,h,'wide','fit'))throw Error('photo_dimensions');
  const g=intent.preset?photoGeometry(w,h,intent.preset,intent.mode):{sx:0,sy:0,sw:w,sh:h,width:w,height:h};
  if(!g)throw Error('photo_dimensions');
  const rotated=intent.rotation===90||intent.rotation===270,canvas=document.createElement('canvas');
  canvas.width=rotated?g.height:g.width;canvas.height=rotated?g.width:g.height;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('media_export');
  if(intent.format==='image/jpeg'){ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);}
  ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate((intent.rotation||0)*Math.PI/180);
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  if(intent.gray||intent.brightness!==1){if(!('filter' in ctx))throw Error('media_filter_unsupported');ctx.filter=(intent.gray?'grayscale(1) ':'')+'brightness('+intent.brightness+')';}
  ctx.drawImage(bitmap,g.sx,g.sy,g.sw,g.sh,-g.width/2,-g.height/2,g.width,g.height);
  const out=await canvasBlob(canvas,intent.format),name='rovor-edited-photo.'+(out.type==='image/png'?'png':'jpg');
  return storeChatMedia(out,name,canvas.width,canvas.height,'Edited locally · original unchanged',signal);
 }finally{bitmap.close();}
}
function mediaEvent(media,event,timeout=12000,signal=null){
 return new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(signal.reason);return;}
  const done=()=>{clearTimeout(timer);media.removeEventListener(event,ok);media.removeEventListener('error',bad);signal?.removeEventListener('abort',abort);};
  const ok=()=>{done();resolve();},bad=()=>{done();reject(Error('video_input'));},abort=()=>{done();reject(signal.reason);},timer=setTimeout(bad,timeout);
  media.addEventListener(event,ok,{once:true});media.addEventListener('error',bad,{once:true});signal?.addEventListener('abort',abort,{once:true});
 });
}
async function seekVideo(video,seconds,signal){
 signal?.throwIfAborted();
 if(!Number.isFinite(seconds)||seconds<0||seconds>=video.duration)throw Error('video_range');
 if(Math.abs(video.currentTime-seconds)<.005&&video.readyState>=2)return;
 const ready=mediaEvent(video,'seeked',12000,signal);video.currentTime=seconds;await ready;
}
// Safari/WebKit can record a canvas plus a WebAudio stream even where
// HTMLMediaElement.captureStream is absent. Decode the actual local audio
// separately so muting video playback never silently mutes the export.
function abortableMedia(promise,signal,timeout,errorCode){
 return new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(signal.reason);return;}
  const clear=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);};
  const abort=()=>{clear();reject(signal.reason);},timer=setTimeout(()=>{clear();reject(Error(errorCode));},timeout);
  signal?.addEventListener('abort',abort,{once:true});
  Promise.resolve(promise).then(v=>{clear();resolve(v);},e=>{clear();reject(e);});
 });
}
async function localCanvasVideoStream(video,file,intent,w,h,signal,audioContext){
 if(document.hidden||video.duration>60||file.size>32*1024*1024)throw Error('video_canvas_limits');
 const canvas=document.createElement('canvas'),scale=Math.min(1,1920/Math.max(w,h),Math.sqrt(2073600/(w*h)));
 canvas.width=Math.max(2,Math.floor(w*scale/2)*2);canvas.height=Math.max(2,Math.floor(h*scale/2)*2);
 const ctx=canvas.getContext('2d');if(!ctx||typeof canvas.captureStream!=='function')throw Error('video_trim_unsupported');
 // Only a browser-confirmed audio-free source can use an audio-free export.
 // If the soundtrack cannot be decoded, fail without delivering silent video.
 const silent=video.audioTracks&&video.audioTracks.length===0;
 let audio=null,dest=null,source=null,stream=null,frame=0,visibility=null,started=false;
 function dispose(){
  cancelAnimationFrame(frame);if(visibility)document.removeEventListener('visibilitychange',visibility);
  if(source){try{if(started)source.stop();}catch{}source.disconnect();}
  if(dest)dest.stream.getTracks().forEach(t=>t.stop());if(stream)stream.getTracks().forEach(t=>t.stop());
  canvas.width=canvas.height=1;
 }
 try{
  if(audioContext){
   try{
    if(audioContext.state!=='running')await abortableMedia(audioContext.resume(),signal,3000,'video_audio_unsupported');
    if(audioContext.state!=='running')throw Error('video_audio_unsupported');
    const bytes=await abortableMedia(file.arrayBuffer(),signal,12000,'video_audio_unsupported');
    audio=await abortableMedia(audioContext.decodeAudioData(bytes),signal,15000,'video_audio_unsupported');
    signal?.throwIfAborted();
   }catch(error){signal?.throwIfAborted();if(!silent)throw Error('video_audio_unsupported');}
  }else if(!silent)throw Error('video_audio_unsupported');
  video.muted=true;ctx.drawImage(video,0,0,canvas.width,canvas.height);
  stream=canvas.captureStream(30);const videoTrack=stream.getVideoTracks()[0];if(!videoTrack)throw Error('video_trim_unsupported');
  const draw=()=>{ctx.drawImage(video,0,0,canvas.width,canvas.height);videoTrack.requestFrame?.();};
  if(audio){
   dest=audioContext.createMediaStreamDestination();source=audioContext.createBufferSource();source.buffer=audio;source.connect(dest);
   for(const track of dest.stream.getAudioTracks())stream.addTrack(track);
   if(!stream.getAudioTracks().length)throw Error('video_audio_unsupported');
  }
  return {stream,width:canvas.width,height:canvas.height,dispose,prime:draw,start(onFailure){
   if(document.hidden){onFailure(Error('video_canvas_limits'));return;}
   visibility=()=>{if(document.hidden)onFailure(Error('video_canvas_limits'));};document.addEventListener('visibilitychange',visibility);
   try{
    if(source&&intent.start<audio.duration){source.start(0,intent.start,Math.min(intent.end-intent.start,audio.duration-intent.start));started=true;}
   }catch{onFailure(Error('video_audio_unsupported'));return;}
   const paint=()=>{try{draw();frame=requestAnimationFrame(paint);}catch{onFailure(Error('video_trim_unsupported'));}};paint();
  }};
 }catch(error){dispose();throw error;}
}
async function videoEdit(file,intent,signal,audioContext){
 signal?.throwIfAborted();
 if(!file||file.size>64*1024*1024||!['video/mp4','video/webm','video/quicktime'].includes(file.type))throw Error('video_input');
 if(intent.action==='unsupported')throw Error('video_instruction');
 const video=document.createElement('video'),url=URL.createObjectURL(file);
 video.preload='auto';video.playsInline=true;video.volume=0;
 try{
  const loaded=mediaEvent(video,'loadeddata',12000,signal);video.src=url;await loaded;
  const w=video.videoWidth,h=video.videoHeight;
  if(!w||!h||w*h>8294400||!Number.isFinite(video.duration)||video.duration<=0)throw Error('video_input');
  if(intent.action==='frame'){
   await seekVideo(video,intent.at,signal);
   const g=videoFrameSize(w,h),canvas=document.createElement('canvas');
   canvas.width=g.width;canvas.height=g.height;const ctx=canvas.getContext('2d');if(!ctx)throw Error('media_export');
   ctx.drawImage(video,0,0,g.width,g.height);
   return storeChatMedia(await canvasBlob(canvas,'image/png'),'rovor-video-frame.png',g.width,g.height,'Frame at '+intent.at+'s · source unchanged',signal);
  }
  if(intent.action!=='trim'||!Number.isFinite(intent.start)||!Number.isFinite(intent.end)||intent.start<0||intent.end<=intent.start||intent.end>video.duration||intent.end-intent.start>30)throw Error('video_range');
  const capture=video.captureStream||video.mozCaptureStream;
  if(!globalThis.MediaRecorder)throw Error('video_trim_unsupported');
  await seekVideo(video,intent.start,signal);signal?.throwIfAborted();
  const alternative=capture?null:await localCanvasVideoStream(video,file,intent,w,h,signal,audioContext);
  const stream=alternative?.stream||capture.call(video);
  const release=()=>{alternative?.dispose();stream.getTracks().forEach(t=>t.stop());};
  if(!stream.getVideoTracks().length){release();throw Error('video_trim_unsupported');}
  const mime=['video/webm;codecs=vp8,opus','video/webm;codecs=vp9,opus','video/webm','video/mp4'];
  if(alternative)mime.splice(3,0,'video/mp4;codecs=avc1.42001E,mp4a.40.2');
  const type=mime.find(t=>MediaRecorder.isTypeSupported(t));
  if(!type){release();throw Error('video_trim_unsupported');}
  let recorder;try{recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:4000000});}catch(e){release();throw Error('video_trim_unsupported');}
  const chunks=[];
  try{
   const captured=new Promise((resolve,reject)=>{
    let timer,interval,settled=false;
    const clear=()=>{clearTimeout(timer);clearInterval(interval);video.removeEventListener('ended',stop);signal?.removeEventListener('abort',abort);};
    const fail=error=>{if(settled)return;settled=true;clear();video.pause();try{if(recorder.state!=='inactive')recorder.stop();}catch{}reject(error);};
    const bad=()=>fail(Error('video_trim_unsupported')),abort=()=>fail(signal.reason);
    const stop=()=>{if(settled||recorder.state==='inactive')return;video.pause();recorder.stop();};
    recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};
    recorder.onerror=bad;
    recorder.onstop=()=>{if(settled)return;settled=true;clear();if(!chunks.length){reject(Error('media_export'));return;}resolve(new Blob(chunks,{type:type.startsWith('video/mp4')?'video/mp4':'video/webm'}));};
    video.addEventListener('ended',stop,{once:true});
    timer=setTimeout(bad,(intent.end-intent.start+10)*1000);
    if(signal?.aborted){abort();return;}signal?.addEventListener('abort',abort,{once:true});
    try{recorder.start(250);alternative?.prime();Promise.resolve(video.play()).then(()=>{if(!settled&&!signal?.aborted)alternative?.start(fail);}).catch(bad);interval=setInterval(()=>{if(video.currentTime>=intent.end)stop();},25);}catch{bad();}
   });
   const blob=await captured;
   return storeChatMedia(blob,'rovor-trimmed-video.'+(blob.type==='video/mp4'?'mp4':'webm'),alternative?.width||w,alternative?.height||h,'Trimmed '+intent.start+'s–'+intent.end+'s · browser codec; approximate edit boundaries',signal);
  }finally{if(recorder?.state!=='inactive')try{recorder.stop();}catch{}release();}
 }finally{video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url);}
}
export function videoFrameSize(w,h){const scale=h>w?Math.min(1,1080/w,1920/h):Math.min(1,1920/w,1080/h);return {width:Math.max(1,Math.floor(w*scale)),height:Math.max(1,Math.floor(h*scale))};}
export async function editLocalChatMedia(file,intent,signal=null,audioContext=null){
 signal?.throwIfAborted();
 if(intent?.kind==='image'&&intent.action==='edit')return photoEdit(file,intent,signal);
 if(intent?.kind==='video')return videoEdit(file,intent,signal,audioContext);
 throw Error('media_instruction');
}
// One removal observer per document, rather than a full-document observer for
// every card. A cached back/forward page must retain its media URLs.
const chatMediaPreviews=new WeakMap();
function trackChatMediaPreview(doc,card,release){
 let state=chatMediaPreviews.get(doc);
 if(!state){
  const win=doc.defaultView,cards=new Map();
  function clear(){
   observer.disconnect();win.removeEventListener('pagehide',onHide);
   chatMediaPreviews.delete(doc);
  }
  function onHide(event){
   if(event.persisted)return;
   for(const cleanup of cards.values())cleanup();
   cards.clear();clear();
  }
  const observer=new win.MutationObserver(records=>{
   if(!records.some(record=>record.removedNodes.length))return;
   for(const [node,cleanup] of cards)if(!node.isConnected){cleanup();cards.delete(node);}
   if(!cards.size)clear();
  });
  observer.observe(doc.body,{childList:true,subtree:true});
  win.addEventListener('pagehide',onHide);
  state={cards};chatMediaPreviews.set(doc,state);
 }
 state.cards.set(card,release);
}
function mediaCardAction(doc,tag,label){
 const action=doc.createElement(tag);action.className='rvc-copy';action.textContent=label;
 action.style.cssText='min-height:44px;display:inline-flex;align-items:center;justify-content:center;padding:0 12px;text-decoration:none;max-width:100%';
 if(tag==='button')action.type='button';
 return action;
}
function imageViewer(doc,card,url,actions){
 const dialog=doc.createElement('dialog');
 // A regular new-tab link remains available on older browsers without dialog.
 const open=mediaCardAction(doc,'a','View full-size image');open.href=url;open.target='_blank';open.rel='noopener';
 actions.append(open);
 if(typeof dialog.showModal!=='function')return;
 dialog.setAttribute('aria-label','Full-size edited image');
 dialog.style.cssText='position:fixed;box-sizing:border-box;max-width:min(96vw,1200px);max-height:92vh;max-height:92dvh;width:max-content;padding:12px;border:1px solid #414b59;border-radius:16px;background:#090b0e;color:#f1f4f8;overflow:auto';
 const close=mediaCardAction(doc,'button','Close image'),picture=doc.createElement('img');
 close.style.marginBottom='12px';picture.alt='Full-size edited image';
 picture.style.cssText='display:block;max-width:100%;max-height:calc(92vh - 80px);max-height:calc(92dvh - 80px);width:auto;height:auto;object-fit:contain;border-radius:8px';
 close.addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{if(open.isConnected)open.focus({preventScroll:true});});
 open.addEventListener('click',event=>{
  try{picture.src=url;dialog.showModal();event.preventDefault();close.focus({preventScroll:true});}catch{/* Follow the real file link instead. */}
 });
 dialog.append(close,picture);card.append(dialog);
}
export async function mountLocalChatMedia(host,meta){
 if(!mediaId.test(meta?.id||'')||!mediaTypes.has(meta.type))return;
 const doc=host.ownerDocument,win=doc.defaultView;
 const card=doc.createElement('div');card.className='rvc-local-media';card.style.cssText='display:grid;gap:8px;margin-top:10px;max-width:100%';
 card.setAttribute('role','group');card.setAttribute('aria-label',meta.type.startsWith('video/')?'Edited video':'Edited image');
 host.append(card);
 let url;
 try{
  const record=await loadChatMedia(meta.id);
  if(!record||record.blob.type!==meta.type||!record.blob.size)throw Error('missing');
  if(!card.isConnected)return;
  url=win.URL.createObjectURL(record.blob);
  const isVideo=meta.type.startsWith('video/'),preview=doc.createElement(isVideo?'video':'img');
  preview.style.cssText='display:block;max-width:100%;max-height:420px;width:auto;height:auto;border-radius:12px;object-fit:contain;background:#000';
  // Reserve the exact saved media aspect ratio before decoding. This prevents
  // a restored chat's transcript from jumping as its lazy previews arrive.
  if(Number.isSafeInteger(record.width)&&Number.isSafeInteger(record.height)&&record.width>0&&record.height>0){
   const previewWidth=Math.min(record.width,Math.max(1,Math.round(420*record.width/record.height)));
   preview.width=record.width;preview.height=record.height;
   preview.style.width='min(100%,'+previewWidth+'px)';
   preview.style.aspectRatio=record.width+' / '+record.height;
  }
  if(isVideo){preview.controls=true;preview.playsInline=true;preview.preload='metadata';preview.setAttribute('aria-label','Play edited video');}
  else{preview.alt='Edited photo or video frame';preview.loading='lazy';preview.decoding='async';}
  preview.src=url;
  const description=doc.createElement('small');description.textContent=record.detail+(meta.sessionOnly?' · this session only':' · saved on this device');
  const actions=doc.createElement('div');actions.style.cssText='display:flex;flex-wrap:wrap;gap:8px;align-items:center';
  const download=mediaCardAction(doc,'a','Download '+(isVideo?'video':'image'));download.href=url;download.download=record.name;
  actions.append(download);card.append(preview,description,actions);
  if(!isVideo)imageViewer(doc,card,url,actions);
  // Native sharing is offered only if the browser actually permits this file;
  // downloading stays available in an embedded HUD or any unsupported browser.
  let file,canShare=false;
  try{
   if(typeof win.navigator.share==='function'&&typeof win.navigator.canShare==='function'){
    file=new win.File([record.blob],record.name,{type:record.blob.type});canShare=win.navigator.canShare({files:[file]});
   }
  }catch{/* No file sharing capability. */}
  if(canShare){
   const share=mediaCardAction(doc,'button','Share '+(isVideo?'video':'image')),status=doc.createElement('small');
   status.setAttribute('role','status');
   share.addEventListener('click',async()=>{
    share.disabled=true;status.textContent='';
    try{await win.navigator.share({files:[file]});}
    catch(error){if(error?.name!=='AbortError')status.textContent='Sharing unavailable. Download the file instead.';}
    finally{share.disabled=false;}
   });
   actions.append(share);card.append(status);
  }
  trackChatMediaPreview(doc,card,()=>win.URL.revokeObjectURL(url));
 }catch{
  if(url)win.URL.revokeObjectURL(url);
  card.textContent='The local media file is unavailable on this device. The original was not changed.';
 }
}

export const localMediaMessage=result=>result.type.startsWith('video/')?'Your edited video is ready to play and download.':'Your edited image is ready. Your original is unchanged.';
export function localMediaError(error){
 return error?.message==='video_audio_unsupported'?'The browser could not safely preserve this video’s soundtrack. The original is unchanged.':error?.message==='video_canvas_limits'?'Keep this HUD visible during export and choose a source under 32 MB and 60 seconds for this browser.':error?.message==='video_trim_unsupported'?'This browser could not export the trimmed video. You can still extract a frame.':error?.message==='video_range'?'Choose valid start and end times within the video, with a clip up to 30 seconds.':error?.message==='video_instruction'?'I can extract a video frame at a time or trim from one timestamp to another. Broader generative video editing is not connected yet.':error?.message==='media_instruction'?'Reference-based generative edits are not connected yet. I can crop, resize, rotate, convert or adjust this photo privately.':'The local edit could not be completed. Your original is unchanged.';
}
