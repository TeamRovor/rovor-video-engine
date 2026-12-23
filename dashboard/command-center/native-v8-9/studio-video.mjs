// Owner-selected local video. No upload, external decoding, microphone,
// inference, cloud render, or automatic playback.
const MAX_VIDEO_BYTES=80*1024*1024,MAX_VIDEO_SECONDS=120;
export function videoFrameGeometry(width,height){
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<16||height<16||
    width>4096||height>4096||width*height>16777216)return null;
 const scale=Math.min(1,1920/width,1080/height);
 return {width:Math.max(1,Math.floor(width*scale)),height:Math.max(1,Math.floor(height*scale))};
}
export function mountLocalVideoTool({doc,win,creative,group,make,button,linked,isActive,isDestroyed}){
 const section=group(doc,'LOCAL MEDIA TOOL','Capture a video frame','Open a short MP4, MOV or WebM on this device, scrub to a moment and export a still image. Video remains local; cloud video editing is not connected.');
 const details=make(doc,'details','rw-local-video'),pick=make(doc,'input','rw-project-input');
 pick.type='file';pick.accept='.mp4,.mov,.webm,video/mp4,video/quicktime,video/webm';pick.setAttribute('aria-label','Choose local video');
 const info=make(doc,'p','rw-source','Maximum 120 seconds and 80 MiB. Browser codec support varies.');
 const video=make(doc,'video','rw-local-video-player');video.controls=true;video.playsInline=true;video.preload='auto';video.hidden=true;
 video.style.cssText='max-width:100%;max-height:300px;width:auto;height:auto';
 video.setAttribute('aria-label','Preview selected local video');
 const timeLabel=make(doc,'label','rw-project-field','Playback time (seconds)'),time=make(doc,'input','rw-project-input');
 time.type='number';time.min='0';time.step='0.01';time.setAttribute('aria-label','Video playback seconds');timeLabel.append(time);
 const timing=make(doc,'div','rw-actions'),go=button(doc,'Go to time',()=>seek(),'rw-button');timing.append(timeLabel,go);timing.hidden=true;
 const actions=make(doc,'div','rw-actions'),capture=button(doc,'Capture frame',()=>prepare(),'rw-button rw-primary');capture.disabled=true;
 const download=linked(doc,'Download PNG','#','rw-button');download.download='';download.hidden=true;actions.append(capture,download);
 const canvas=make(doc,'canvas','rw-video-frame');canvas.width=canvas.height=1;canvas.hidden=true;canvas.setAttribute('role','img');canvas.style.cssText='max-width:100%;max-height:260px;width:auto;height:auto;object-fit:contain';
 const status=make(doc,'p','rw-source');status.setAttribute('role','status');
 details.append(make(doc,'summary','','Open video frame tool'),pick,info,video,timing,actions,canvas,status);section.append(details);creative.append(section);
 let sourceUrl=null,outputUrl=null,epoch=0,geometry=null,busy=false,metadataTimer=null;
 const active=()=>!isDestroyed()&&isActive()&&sourceUrl!==null&&video.currentSrc===sourceUrl;
 function clearOutput(){epoch++;busy=false;if(outputUrl){win.URL.revokeObjectURL(outputUrl);outputUrl=null;}download.hidden=true;download.href='#';download.download='';canvas.hidden=true;canvas.width=canvas.height=1;}
 function controls(){capture.disabled=busy||!active()||!geometry||video.seeking||video.readyState<2;go.disabled=!active()||!geometry;}
 function clear(){
  clearOutput();win.clearTimeout(metadataTimer);metadataTimer=null;geometry=null;pick.value='';video.pause();video.removeAttribute('src');video.hidden=true;timing.hidden=true;
  if(sourceUrl){win.URL.revokeObjectURL(sourceUrl);sourceUrl=null;}video.load();capture.disabled=true;go.disabled=true;
  status.textContent='';info.textContent='Maximum 120 seconds and 80 MiB. Browser codec support varies.';
 }
 pick.addEventListener('change',()=>{
  const file=pick.files?.[0];clear();if(!file)return;
  if(!/\.(?:mp4|mov|webm)$/i.test(file.name)||file.size<16||file.size>MAX_VIDEO_BYTES){status.textContent='Choose a supported MP4, MOV or WebM under 80 MiB.';return;}
  try{sourceUrl=win.URL.createObjectURL(file);const url=sourceUrl;video.src=url;info.textContent='Reading '+file.name+' locally…';video.load();metadataTimer=win.setTimeout(()=>{if(sourceUrl===url&&!geometry){clear();status.textContent='Video metadata could not be read in this browser.';}},12000);}
  catch{clear();status.textContent='This browser could not open the selected video.';}
 });
 video.addEventListener('loadedmetadata',()=>{
  if(!active())return;
  win.clearTimeout(metadataTimer);metadataTimer=null;const g=videoFrameGeometry(video.videoWidth,video.videoHeight);
  if(!g||!Number.isFinite(video.duration)||video.duration<=0||video.duration>MAX_VIDEO_SECONDS){clear();status.textContent='Unsupported video. Choose a clip up to 120 seconds and 4096 pixels per side.';return;}
  geometry=g;video.hidden=timing.hidden=false;time.max=String(video.duration);time.value='0';
  info.textContent=video.videoWidth+' × '+video.videoHeight+' · '+video.duration.toFixed(2)+' s · private local source';
  status.textContent='Scrub the video, then capture the current decoded frame.';controls();
 });
 video.addEventListener('loadeddata',controls);
 video.addEventListener('seeking',()=>{if(active()){clearOutput();status.textContent='Moving to the selected moment…';controls();}});
 video.addEventListener('seeked',()=>{if(active()){status.textContent='Frame at '+video.currentTime.toFixed(3)+' s available.';controls();}});
 video.addEventListener('timeupdate',()=>{if(active()&&doc.activeElement!==time)time.value=video.currentTime.toFixed(3);});
 video.addEventListener('play',()=>{if(active()){clearOutput();controls();}});
 video.addEventListener('error',()=>{if(active()){clear();status.textContent='The video codec or file could not be decoded in this browser.';}});
 function seek(){
  if(go.disabled)return;
  const value=Number(time.value);
  if(!time.value.trim()||!Number.isFinite(value)||value<0||value>=video.duration){status.textContent='Choose a time inside the clip (before the final duration).';return;}
  video.pause();video.currentTime=value;
 }
 function prepare(){
  if(capture.disabled||!geometry||!active())return;
  video.pause();clearOutput();const current=epoch,url=sourceUrl,g=geometry,at=video.currentTime;
  busy=true;controls();status.textContent='Preparing a PNG from the decoded frame…';
  try{
   canvas.width=g.width;canvas.height=g.height;const ctx=canvas.getContext('2d');if(!ctx)throw Error('canvas');
   ctx.drawImage(video,0,0,g.width,g.height);canvas.setAttribute('aria-label','Video frame at '+at.toFixed(3)+' seconds');canvas.hidden=false;
   canvas.toBlob(blob=>{
    if(isDestroyed()||epoch!==current||sourceUrl!==url)return;
    busy=false;controls();
    if(!blob||blob.type!=='image/png'||!blob.size||blob.size>16*1024*1024){status.textContent='PNG conversion unavailable for this frame.';return;}
    outputUrl=win.URL.createObjectURL(blob);download.href=outputUrl;download.download='rovor-video-frame-'+Math.round(at*1000)+'ms.png';download.hidden=false;
    status.textContent='PNG ready · '+g.width+' × '+g.height+' · frame near '+at.toFixed(3)+' s. Original unchanged.';
   },'image/png');
  }catch{busy=false;controls();status.textContent='Could not capture the current frame in this browser.';}
 }
 return {clear};
}
