// Owner-selected local video. No upload, external decoding, microphone,
// inference, cloud render, or automatic playback.
const MAX_VIDEO_BYTES=80*1024*1024,MAX_VIDEO_SECONDS=120;
const CAPTION_BYTES=1024*1024,MAX_CUES=5000;
function timestamp(value,vtt){
 const m=(vtt?/^(?:(\d{2,4}):)?([0-5]\d):([0-5]\d)\.(\d{3})$/:/^(\d{2,4}):([0-5]\d):([0-5]\d),(\d{3})$/).exec(value);
 return m?((Number(m[1]||0)*60+Number(m[2]))*60+Number(m[3]))*1000+Number(m[4]):null;
}
// Read-only mechanical preflight, not spelling, audio sync or editorial approval.
// Public pure function: results contain no caption text, client data or filenames.
export function inspectCaptionTiming(text,format,durationMs=null){
 const problems=[],warnings=[];
 const bad=message=>({valid:false,cues:0,problems:[message],warnings:[],durationChecked:false});
 if(!['srt','vtt'].includes(format)||typeof text!=='string'||!text.length||text.length>CAPTION_BYTES||/[\x00-\x08\x0b\x0c\x0e-\x1f\uFFFD]/.test(text))return bad('Choose a valid UTF-8 SRT or WebVTT file under 1 MiB.');
 if(durationMs!==null&&(!Number.isSafeInteger(durationMs)||durationMs<=0))return bad('The video duration is not available.');
 const vtt=format==='vtt',blocks=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd().split(/\n[ \t]*\n+/);
 if(vtt){const header=blocks.shift();if(header?.includes('-->')||!/^WEBVTT(?:[ \t][^\n]*)?(?:\n(?!.*-->).*)*$/u.test(header||''))return bad('WebVTT header is missing or invalid.');}
 let count=0,priorStart=-1,latestEnd=-1,lastEnd=0;const ids=new Set();
 for(const block of blocks){
  if(!block.trim())continue;
  if(vtt&&/^NOTE(?:[ \t]|\n|$)/.test(block))continue;
  if(vtt&&/^(?:STYLE|REGION)(?:\n|$)/.test(block)){if(count>0||block.includes('-->'))problems.push('Invalid WebVTT metadata block.');continue;}
  const lines=block.split('\n');let timing=lines.shift();let id=null;
  if(!timing.includes('-->')){id=timing;timing=lines.shift()||'';}
  if(++count>MAX_CUES)return bad('The caption file exceeds 5,000 cues.');
  const label='Cue '+count+': ';
  if(!vtt&&(!id||!/^\d{1,9}$/.test(id)))problems.push(label+'missing numeric SRT sequence.');
  if(id!==null){if(ids.has(id))warnings.push(label+'duplicate cue identifier.');ids.add(id);}
  const match=/^(\S+)[ \t]+-->[ \t]+(\S+)(.*)$/.exec(timing);
  const start=match?timestamp(match[1],vtt):null,end=match?timestamp(match[2],vtt):null;
  if(!match||start===null||end===null||(!vtt&&match[3].trim())||end<=start){problems.push(label+'invalid start or end time.');continue;}
  if(!lines.some(line=>line.trim()))problems.push(label+'caption text is empty.');
  else if(vtt&&lines.some(line=>line.includes('-->')))problems.push(label+'payload contains timing delimiter.');
  else if(!vtt&&lines.some((line,i)=>i>0&&/^\d{1,9}$/.test(lines[i-1])&&/^\d{2,4}:[0-5]\d:[0-5]\d,\d{3}[ \t]+-->[ \t]+\d{2,4}:[0-5]\d:[0-5]\d,\d{3}[ \t]*$/.test(line)))problems.push(label+'missing blank separator between SRT cues.');
  if(start<priorStart)problems.push(label+'starts out of sequence.');
  if(start<latestEnd)warnings.push(label+'overlaps an earlier cue; confirm if intentional.');
  if(durationMs!==null&&end>durationMs)problems.push(label+'ends beyond the selected video.');
  priorStart=start;latestEnd=Math.max(latestEnd,end);lastEnd=Math.max(lastEnd,end);
 }
 if(!count)return bad('No caption cues found.');
 return {valid:!problems.length,cues:count,problems,warnings,lastEndMs:lastEnd,durationChecked:durationMs!==null};
}
export function videoFrameGeometry(width,height){
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<16||height<16||
    width>4096||height>4096||width*height>16777216)return null;
 const scale=height>width?Math.min(1,1080/width,1920/height):Math.min(1,1920/width,1080/height);
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
export function mountLocalVideoTool({doc,win,creative,group,make,button,linked,isActive,isDestroyed}){
 const section=group(doc,'LOCAL MEDIA TOOL','Video frame and caption checks','Open a short video to capture a still or check caption timing. Files stay on this device.');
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
 const caption=make(doc,'input','rw-project-input');caption.type='file';caption.accept='.srt,.vtt,text/vtt';caption.setAttribute('aria-label','Choose SRT or WebVTT captions');
 const captionLabel=make(doc,'label','rw-project-field','Check caption timing');captionLabel.append(caption);
 const captionStatus=make(doc,'p','rw-source','Choose captions to check sequence, time ranges and overlaps. Select the matching clip first to also check its duration.');captionStatus.setAttribute('role','status');
 const captionIssues=make(doc,'ul','rw-source');captionIssues.hidden=true;
 let captionEpoch=0;
 function clearCaption(){captionEpoch++;caption.value='';captionIssues.replaceChildren();captionIssues.hidden=true;captionStatus.textContent='Choose captions to check sequence, time ranges and overlaps. Select the matching clip first to also check its duration.';}
 function displayCaption(report){captionIssues.replaceChildren();const total=report.problems.length+report.warnings.length;
  for(const issue of [...report.problems,...report.warnings].slice(0,12))captionIssues.append(make(doc,'li','',issue));
  if(total>12)captionIssues.append(make(doc,'li','',(total-12)+' more findings.'));captionIssues.hidden=!total;
  captionStatus.textContent=(report.valid?(report.warnings.length?'Timing checks passed with warnings.':'Timing checks passed.'):'Timing needs correction.')+' '+report.cues+' cues. '+(report.durationChecked?'Checked against selected video duration.':'Video duration not checked.')+' Spelling, audio sync and approval remain unverified.';
 }
 caption.addEventListener('change',async()=>{const file=caption.files?.[0];clearCaption();if(!file)return;const token=captionEpoch;
  const format=/\.(srt|vtt)$/i.exec(file.name)?.[1]?.toLowerCase();
  if(!format||!file.size||file.size>CAPTION_BYTES){captionStatus.textContent='Choose an SRT or WebVTT file under 1 MiB.';return;}
  try{const bytes=await file.arrayBuffer();if(token!==captionEpoch||!isActive()||isDestroyed())return;
   const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
   displayCaption(inspectCaptionTiming(text,format,geometry&&active()?Math.round(video.duration*1000):null));
  }catch{if(token===captionEpoch&&!isDestroyed())captionStatus.textContent='Unable to read this UTF-8 caption file.';}
 });
 details.append(make(doc,'summary','','Open video and caption tools'),pick,info,video,timing,actions,canvas,status,captionLabel,captionStatus,captionIssues);section.append(details);creative.append(section);
 let sourceUrl=null,outputUrl=null,epoch=0,geometry=null,busy=false,metadataTimer=null;
 const active=()=>!isDestroyed()&&isActive()&&sourceUrl!==null&&video.currentSrc===sourceUrl;
 function clearOutput(){epoch++;busy=false;if(outputUrl){win.URL.revokeObjectURL(outputUrl);outputUrl=null;}download.hidden=true;download.href='#';download.download='';canvas.hidden=true;canvas.width=canvas.height=1;}
 function controls(){capture.disabled=busy||!active()||!geometry||video.seeking||video.readyState<2;go.disabled=!active()||!geometry;}
 function clear(){
  clearCaption();clearOutput();win.clearTimeout(metadataTimer);metadataTimer=null;geometry=null;pick.value='';video.pause();video.removeAttribute('src');video.hidden=true;timing.hidden=true;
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
