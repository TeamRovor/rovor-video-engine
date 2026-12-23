// Local media tool: bounded PCM WAV parsing and exact sample-range export.
// No codec service, microphone, network, cloud job, or model is involved.
const MAX_WAV_BYTES=24*1024*1024,MAX_WAV_SECONDS=120;
export function parsePcmWav(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.byteLength<44||bytes.byteLength>MAX_WAV_BYTES)return null;
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),str=(at,n)=>String.fromCharCode(...bytes.subarray(at,at+n));
 if(str(0,4)!=='RIFF'||str(8,4)!=='WAVE'||v.getUint32(4,true)+8!==bytes.byteLength)return null;
 let at=12,fmt=null,data=null,parts=0;
 while(at+8<=bytes.byteLength&&parts++<256){
  const id=str(at,4),size=v.getUint32(at+4,true),start=at+8,end=start+size,next=end+(size&1);
  if(end>bytes.byteLength||next>bytes.byteLength)return null;
  if(id==='fmt '){
   if(fmt||size<16||v.getUint16(start,true)!==1||v.getUint16(start+14,true)!==16)return null;
   const channels=v.getUint16(start+2,true),rate=v.getUint32(start+4,true),align=v.getUint16(start+12,true);
   if(![1,2].includes(channels)||rate<8000||rate>48000||align!==channels*2||v.getUint32(start+8,true)!==rate*align)return null;
   fmt={channels,rate,align};
  }else if(id==='data'){if(data||!size)return null;data={offset:start,length:size};}
  at=next;
 }
 if(at!==bytes.byteLength||!fmt||!data||data.length%fmt.align)return null;
 const frames=data.length/fmt.align;
 if(frames<1||frames>fmt.rate*MAX_WAV_SECONDS)return null;
 return {...fmt,...data,frames,duration:frames/fmt.rate};
}
function wavRange(m,start,end){
 if(!m||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>m.duration+1e-9)return null;
 const first=Math.round(start*m.rate),last=Math.min(m.frames,Math.round(end*m.rate));
 return first<last?{first,last,frames:last-first}:null;
}
export function trimPcmWav(bytes,start,end){
 const m=parsePcmWav(bytes),range=wavRange(m,start,end);if(!range)return null;
 const length=range.frames*m.align,out=new Uint8Array(44+length),v=new DataView(out.buffer);
 const text=(at,str)=>{for(let i=0;i<str.length;i++)out[at+i]=str.charCodeAt(i);};
 text(0,'RIFF');v.setUint32(4,36+length,true);text(8,'WAVE');text(12,'fmt ');v.setUint32(16,16,true);
 v.setUint16(20,1,true);v.setUint16(22,m.channels,true);v.setUint32(24,m.rate,true);v.setUint32(28,m.rate*m.align,true);
 v.setUint16(32,m.align,true);v.setUint16(34,16,true);text(36,'data');v.setUint32(40,length,true);
 out.set(bytes.subarray(m.offset+range.first*m.align,m.offset+range.last*m.align),44);return out;
}

export function mountLocalWavTool({doc,win,creative,group,make,button,linked,isActive,isDestroyed}){
 const audioTool=group(doc,'LOCAL MEDIA TOOL','Trim WAV audio','Choose a PCM 16-bit WAV from your device. Preview and export an exact sample-range copy without uploading audio or calling a provider. Works on supported phone and desktop browsers.');
 const audioPick=make(doc,'input','rw-project-input');audioPick.type='file';audioPick.accept='.wav,audio/wav,audio/x-wav';audioPick.setAttribute('aria-label','Choose WAV audio');
 const audioInfo=make(doc,'p','rw-source','Maximum 120 seconds, mono/stereo, 8–48 kHz. MP3 and cloud audio rendering are not supported by this tool.');
 const audioControls=make(doc,'div','rw-actions');audioControls.hidden=true;
 const audioStart=make(doc,'input','rw-project-input'),audioEnd=make(doc,'input','rw-project-input');
 for(const [input,label] of [[audioStart,'Start seconds'],[audioEnd,'End seconds']]){input.type='number';input.min='0';input.step='any';input.setAttribute('aria-label',label);const wrap=make(doc,'label','rw-project-field',label);wrap.append(input);audioControls.append(wrap);}
 const audioCanvas=make(doc,'canvas','rw-audio-waveform');audioCanvas.width=480;audioCanvas.height=80;audioCanvas.hidden=true;audioCanvas.setAttribute('role','img');audioCanvas.style.cssText='width:100%;height:auto;max-width:100%';
 audioCanvas.setAttribute('aria-label','Audio waveform and selected range');
 const audioStatus=make(doc,'p','rw-source');audioStatus.setAttribute('role','status');
 const audioPreview=button(doc,'Preview selection',()=>void playAudioSelection(),'rw-button');audioPreview.disabled=true;
 const audioStop=button(doc,'Stop preview',()=>stopAudioPreview(),'rw-button');audioStop.disabled=true;
 const audioExport=button(doc,'Prepare WAV',()=>prepareAudioExport(),'rw-button rw-primary');audioExport.disabled=true;
 const audioDownload=linked(doc,'Download trimmed WAV','#','rw-button');audioDownload.hidden=true;audioDownload.download='';
 const audioActions=make(doc,'div','rw-actions');audioActions.append(audioPreview,audioStop,audioExport,audioDownload);
 const audioDetails=make(doc,'details','rw-audio-tool');audioDetails.append(make(doc,'summary','','Open audio trimmer'),audioPick,audioInfo,audioCanvas,audioControls,audioActions,audioStatus);audioTool.append(audioDetails);creative.append(audioTool);
 let audioData=null,audioMeta=null,audioEpoch=0,audioUrl=null,audioContext=null,audioSource=null,audioPlaying=false;
 function clearAudioExport(){if(audioUrl){win.URL.revokeObjectURL(audioUrl);audioUrl=null;}audioDownload.hidden=true;audioDownload.href='#';audioDownload.download='';}
 function stopAudioPreview(){
  audioPlaying=false;audioStop.disabled=true;
  if(audioSource){const previous=audioSource;audioSource=null;try{previous.stop();}catch{}try{previous.disconnect();}catch{}}
  if(audioContext){const old=audioContext;audioContext=null;void old.close().catch(()=>{});}
  audioPreview.disabled=!audioMeta||!wavRange(audioMeta,Number(audioStart.value),Number(audioEnd.value));
 }
 function clearAudioTool(){audioEpoch++;stopAudioPreview();clearAudioExport();audioData=null;audioMeta=null;audioPick.value='';audioCanvas.hidden=true;audioControls.hidden=true;audioPreview.disabled=audioExport.disabled=true;audioStatus.textContent='';audioInfo.textContent='Maximum 120 seconds, mono/stereo, 8–48 kHz. MP3 and cloud audio rendering are not supported by this tool.';}
 function drawAudioWaveform(){
  clearAudioExport();stopAudioPreview();
  const m=audioMeta,range=wavRange(m,Number(audioStart.value),Number(audioEnd.value));
  audioExport.disabled=audioPreview.disabled=!range;
  if(!m||!audioData)return;
  const ctx=audioCanvas.getContext('2d');if(ctx){
   const w=audioCanvas.width,h=audioCanvas.height,v=new DataView(audioData.buffer,audioData.byteOffset,audioData.byteLength);
   ctx.fillStyle='#101820';ctx.fillRect(0,0,w,h);
   if(range){ctx.fillStyle='#254456';ctx.fillRect(range.first/m.frames*w,0,range.frames/m.frames*w,h);}
   ctx.strokeStyle='#90d8eb';ctx.beginPath();
   for(let x=0;x<w;x++){
    const a=Math.floor(x*m.frames/w),b=Math.max(a+1,Math.floor((x+1)*m.frames/w)),step=Math.max(1,Math.floor((b-a)/64));let peak=0;
    for(let i=a;i<Math.min(b,m.frames);i+=step)for(let ch=0;ch<m.channels;ch++)peak=Math.max(peak,Math.abs(v.getInt16(m.offset+i*m.align+ch*2,true))/32768);
    const y=Math.max(1,peak*(h/2-4));ctx.moveTo(x,h/2-y);ctx.lineTo(x,h/2+y);
   }ctx.stroke();
  }
  audioStatus.textContent=range?(range.frames/m.rate).toFixed(3)+' s selected · exact PCM sample range.':'Set a valid start and end within the audio duration.';
 }
 audioStart.addEventListener('input',drawAudioWaveform);audioEnd.addEventListener('input',drawAudioWaveform);
 audioPick.addEventListener('change',async()=>{
  const file=audioPick.files?.[0];clearAudioTool();const epoch=audioEpoch;if(!file)return;
  if(!/\.wav$/i.test(file.name)||file.size<44||file.size>MAX_WAV_BYTES){audioStatus.textContent='Choose a WAV file under 24 MiB.';return;}
  audioStatus.textContent='Reading audio locally…';
  try{
   const bytes=new Uint8Array(await file.arrayBuffer()),m=parsePcmWav(bytes);
   if(isDestroyed()||epoch!==audioEpoch||!isActive())return;
   if(!m)throw Error('unsupported');
   audioData=bytes;audioMeta=m;audioControls.hidden=audioCanvas.hidden=false;audioStart.value='0';audioEnd.value=String(m.duration);
   audioStart.max=audioEnd.max=String(m.duration);audioInfo.textContent=file.name+' · '+m.duration.toFixed(3)+' s · '+m.rate.toLocaleString()+' Hz · '+(m.channels===1?'mono':'stereo')+' · private local file';
   drawAudioWaveform();
  }catch{if(!isDestroyed()&&epoch===audioEpoch)audioStatus.textContent='Unsupported WAV. Use 16-bit PCM mono or stereo, no longer than 120 seconds.';}
 });
 async function playAudioSelection(){
  const m=audioMeta,r=wavRange(m,Number(audioStart.value),Number(audioEnd.value));
  if(audioPlaying||!r||!audioData)return;const AC=win.AudioContext||win.webkitAudioContext;
  if(!AC){audioStatus.textContent='Audio playback is unavailable in this browser. WAV export still works.';return;}
  const epoch=audioEpoch;audioPlaying=true;audioPreview.disabled=true;audioStop.disabled=false;let context=null;
  try{
   context=new AC();audioContext=context;await context.resume();
   if(isDestroyed()||epoch!==audioEpoch||audioContext!==context||!audioPlaying)return;
   const buffer=context.createBuffer(m.channels,r.frames,m.rate),v=new DataView(audioData.buffer,audioData.byteOffset,audioData.byteLength);
   for(let ch=0;ch<m.channels;ch++){const dest=buffer.getChannelData(ch);for(let i=0;i<r.frames;i++)dest[i]=v.getInt16(m.offset+(r.first+i)*m.align+ch*2,true)/32768;}
   const source=context.createBufferSource();audioSource=source;source.buffer=buffer;source.connect(context.destination);
   source.onended=()=>{if(audioSource===source)stopAudioPreview();};source.start();audioStop.disabled=false;
  }catch{if(epoch===audioEpoch&&(!context||audioContext===context)){stopAudioPreview();audioStatus.textContent='Preview unavailable. WAV export still works.';}}
 }
 function prepareAudioExport(){
  if(!audioData||audioExport.disabled)return;clearAudioExport();
  try{
   const bytes=trimPcmWav(audioData,Number(audioStart.value),Number(audioEnd.value));if(!bytes)throw Error('range');
   audioUrl=win.URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));audioDownload.href=audioUrl;audioDownload.download='rovor-trimmed.wav';audioDownload.hidden=false;
   audioStatus.textContent='WAV ready · '+bytes.byteLength.toLocaleString()+' bytes. Original unchanged; no upload or provider request.';
  }catch{audioStatus.textContent='WAV export unavailable. Check the selected range.';}
 }
 return {clear:clearAudioTool};
}
