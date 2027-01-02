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
   if(fmt||size<16||v.getUint16(start+14,true)!==16)return null;
   const tag=v.getUint16(start,true),pcmGuid=[1,0,0,0,0,0,16,0,128,0,0,170,0,56,155,113];
   if(tag!==1&&!(tag===0xfffe&&size>=40&&v.getUint16(start+16,true)>=22&&v.getUint16(start+16,true)<=size-18&&v.getUint16(start+18,true)===16&&pcmGuid.every((x,i)=>bytes[start+24+i]===x)))return null;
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
// Bound compressed audio before browser decoding: walk valid MPEG Layer III
// frames, allow ID3 metadata at the edges, and refuse unknown/free-format or
// changing frame parameters. This is an admission check, not an audio decoder.
const MAX_MP3_BYTES=8*1024*1024;
export function inspectMp3Frames(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<24||bytes.length>MAX_MP3_BYTES)return null;
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),text=(at,n)=>String.fromCharCode(...bytes.subarray(at,at+n));
 let at=0;
 if(text(0,3)==='ID3'){
  if(bytes.length<10||![2,3,4].includes(bytes[3])||bytes.slice(6,10).some(x=>x>127))return null;
  const size=bytes[6]*2097152+bytes[7]*16384+bytes[8]*128+bytes[9];
  at=10+size+(bytes[3]===4&&(bytes[5]&16)?10:0);if(at+4>bytes.length)return null;
 }
 const rates=[44100,48000,32000],br1=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320],br2=[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160];
 let frames=0,samples=0,rate=null,channels=null;
 while(at<bytes.length){
  if(bytes.length-at===128&&text(at,3)==='TAG'){at=bytes.length;break;}
  if(at+4>bytes.length||frames>=20000)return null;
  const h=v.getUint32(at),version=(h>>>19)&3,layer=(h>>>17)&3,bi=(h>>>12)&15,si=(h>>>10)&3;
  if((h>>>21)!==2047||version===1||layer!==1||bi===0||bi===15||si===3)return null;
  const nextRate=rates[si]/(version===3?1:version===2?2:4),nextChannels=((h>>>6)&3)===3?1:2;
  if((rate!==null&&rate!==nextRate)||(channels!==null&&channels!==nextChannels))return null;
  rate=nextRate;channels=nextChannels;
  const bitrate=(version===3?br1:br2)[bi],size=Math.floor((version===3?144000:72000)*bitrate/rate)+((h>>>9)&1);
  if(size<4||at+size>bytes.length)return null;
  at+=size;frames++;samples+=version===3?1152:576;
  if(samples>rate*MAX_WAV_SECONDS)return null;
 }
 return frames>=2&&at===bytes.length?{frames,rate,channels,duration:samples/rate}:null;
}
function wavOutput(channels,rate,frames){
 const align=channels*2,length=frames*align;
 const out=new Uint8Array(44+length),v=new DataView(out.buffer),text=(at,str)=>{for(let i=0;i<str.length;i++)out[at+i]=str.charCodeAt(i);};
 text(0,'RIFF');v.setUint32(4,36+length,true);text(8,'WAVE');text(12,'fmt ');v.setUint32(16,16,true);
 v.setUint16(20,1,true);v.setUint16(22,channels,true);v.setUint32(24,rate,true);v.setUint32(28,rate*align,true);
 v.setUint16(32,align,true);v.setUint16(34,16,true);text(36,'data');v.setUint32(40,length,true);
 return out;
}
export function decodedPcmWav(channelData,rate){
 if(!Array.isArray(channelData)||![1,2].includes(channelData.length)||!Number.isSafeInteger(rate)||rate<8000||rate>48000||
    channelData.some(x=>!(x instanceof Float32Array)))return null;
 const frames=channelData[0].length;if(!frames||frames>rate*MAX_WAV_SECONDS||channelData.some(x=>x.length!==frames))return null;
 const out=wavOutput(channelData.length,rate,frames),v=new DataView(out.buffer);
 for(let i=0;i<frames;i++)for(let ch=0;ch<channelData.length;ch++){
  const sample=channelData[ch][i],x=Number.isFinite(sample)?Math.max(-1,Math.min(1,sample)):0;
  v.setInt16(44+(i*channelData.length+ch)*2,Math.round(x*(x<0?32768:32767)),true);
 }
 return out;
}
function wavRange(m,start,end){
 if(!m||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>m.duration+1e-9)return null;
 const first=Math.round(start*m.rate),last=Math.min(m.frames,Math.round(end*m.rate));
 return first<last?{first,last,frames:last-first}:null;
}
export function trimPcmWav(bytes,start,end){
 const m=parsePcmWav(bytes),range=wavRange(m,start,end);if(!range)return null;
 const out=wavOutput(m.channels,m.rate,range.frames);
 out.set(bytes.subarray(m.offset+range.first*m.align,m.offset+range.last*m.align),44);return out;
}

export function mountLocalWavTool({doc,win,creative,group,make,button,linked,isActive,isDestroyed}){
 const audioTool=group(doc,'LOCAL MEDIA TOOL','Trim audio','Choose WAV or MP3 from your device. Preview and export a selected WAV copy without uploading audio or calling a provider. Works on supported phone and desktop browsers.');
 const audioPick=make(doc,'input','rw-project-input');audioPick.type='file';audioPick.accept='.wav,.mp3,audio/wav,audio/x-wav,audio/mpeg';audioPick.setAttribute('aria-label','Choose audio file');
 const audioInfo=make(doc,'p','rw-source','Maximum 120 seconds. PCM16 WAV or supported MP3, output WAV. MP3 is decoded locally, not losslessly trimmed in its original format.');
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
 const selectedAudioRange=()=>audioStart.value.trim()&&audioEnd.value.trim()?wavRange(audioMeta,Number(audioStart.value),Number(audioEnd.value)):null;
 function clearAudioExport(){if(audioUrl){win.URL.revokeObjectURL(audioUrl);audioUrl=null;}audioDownload.hidden=true;audioDownload.href='#';audioDownload.download='';}
 function stopAudioPreview(){
  audioPlaying=false;audioStop.disabled=true;
  if(audioSource){const previous=audioSource;audioSource=null;try{previous.stop();}catch{}try{previous.disconnect();}catch{}}
  if(audioContext){const old=audioContext;audioContext=null;void old.close().catch(()=>{});}
  audioPreview.disabled=!selectedAudioRange();
 }
 function clearAudioTool(){audioEpoch++;stopAudioPreview();clearAudioExport();audioData=null;audioMeta=null;audioPick.value='';audioCanvas.hidden=true;audioControls.hidden=true;audioPreview.disabled=audioExport.disabled=true;audioStatus.textContent='';audioInfo.textContent='Maximum 120 seconds. PCM16 WAV or supported MP3, output WAV. MP3 is decoded locally, not losslessly trimmed in its original format.';}
 function drawAudioWaveform(){
  clearAudioExport();stopAudioPreview();
  const m=audioMeta,range=selectedAudioRange();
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
  const mp3=/\.mp3$/i.test(file.name),wav=/\.wav$/i.test(file.name);
  if((!mp3&&!wav)||file.size<24||file.size>(mp3?MAX_MP3_BYTES:MAX_WAV_BYTES)){audioStatus.textContent='Choose a WAV under 24 MiB or an MP3 under 8 MiB.';return;}
  audioStatus.textContent='Reading audio locally…';
  let context=null;
  try{
   let bytes=new Uint8Array(await file.arrayBuffer());
   if(isDestroyed()||epoch!==audioEpoch||!isActive())return;
   if(mp3){
    const metadata=inspectMp3Frames(bytes);if(!metadata)throw Error('unsupported_mp3');
    const AC=win.AudioContext||win.webkitAudioContext;if(!AC)throw Error('decoder_unavailable');
    audioStatus.textContent='Decoding verified bounded MP3 frames locally…';
    context=new AC({sampleRate:metadata.rate});const buffer=await context.decodeAudioData(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
    if(isDestroyed()||epoch!==audioEpoch||!isActive())return;
    if(![1,2].includes(buffer.numberOfChannels)||buffer.duration>MAX_WAV_SECONDS)throw Error('decoded_audio_limit');
    bytes=decodedPcmWav(Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i)),buffer.sampleRate);
   }
   const m=parsePcmWav(bytes);if(!m)throw Error('unsupported');
   audioData=bytes;audioMeta=m;audioControls.hidden=audioCanvas.hidden=false;audioStart.value='0';audioEnd.value=String(m.duration);
   audioStart.max=audioEnd.max=String(m.duration);audioInfo.textContent=file.name+' · '+m.duration.toFixed(3)+' s · '+m.rate.toLocaleString()+' Hz · '+(m.channels===1?'mono':'stereo')+(mp3?' · decoded MP3 to PCM16 WAV':' · original PCM WAV')+' · private local file';
   drawAudioWaveform();
  }catch{if(!isDestroyed()&&epoch===audioEpoch)audioStatus.textContent='Unsupported audio. Use a valid PCM16 WAV or supported MP3 no longer than 120 seconds.';}
  finally{if(context)await context.close().catch(()=>{});}
 });
 async function playAudioSelection(){
  const m=audioMeta,r=selectedAudioRange();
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
  if(!audioData||audioExport.disabled||!selectedAudioRange())return;clearAudioExport();
  try{
   const bytes=trimPcmWav(audioData,Number(audioStart.value),Number(audioEnd.value));if(!bytes)throw Error('range');
   audioUrl=win.URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));audioDownload.href=audioUrl;audioDownload.download='rovor-trimmed.wav';audioDownload.hidden=false;
   audioStatus.textContent='WAV ready · '+bytes.byteLength.toLocaleString()+' bytes. Original unchanged; no upload or provider request.';
  }catch{audioStatus.textContent='WAV export unavailable. Check the selected range.';}
 }
 return {clear:clearAudioTool};
}

// The existing worker executes a bounded, networkless speech job on the VPS.
// Text is never sent to a hosted AI provider. Only the owner-access browser
// may submit; the result is a verified private WAV, not browser synthesis.
export function mountVoiceStudio({doc,win,creative,group,make,button,linked,isActive,isDestroyed}){
 const panel=group(doc,'CREATIVE STUDIO','Voice studio','Generate original narration with locally hosted neural voices. Choose a voice, adjust pacing, and listen to the actual saved result. No paid AI inference.');
 const details=make(doc,'details','rw-voice-studio'),summary=make(doc,'summary','','Open voice studio'),field=make(doc,'label','rw-project-field','Script'),script=make(doc,'textarea','rw-project-input');script.rows=3;script.maxLength=180;script.placeholder='Write a short line to narrate (up to 12 seconds)…';script.setAttribute('aria-label','Narration script');field.append(script);
 const voice=make(doc,'select','rw-project-input');voice.setAttribute('aria-label','Narration voice');for(const v of ['Jasper','Luna','Bella','Bruno','Rosie','Hugo','Kiki','Leo']){const o=make(doc,'option','',v);o.value=v;voice.append(o);}
 const speed=make(doc,'select','rw-project-input');speed.setAttribute('aria-label','Narration speed');for(const [value,label] of [['0.85','Measured'],['0.96','Natural'],['1.08','Lively']]){const o=make(doc,'option','',label);o.value=value;speed.append(o);}speed.value='0.96';
 const controls=make(doc,'div','rw-actions'),status=make(doc,'p','rw-source');status.setAttribute('role','status');const player=make(doc,'audio','');player.controls=true;player.preload='metadata';player.hidden=true;player.style.width='100%';const download=linked(doc,'Download narration WAV','#','rw-button');download.hidden=true;
 let ready=false,busy=false,poll=null,epoch=0,selected=null;
 const gen=button(doc,'Generate narration',()=>void generate(),'rw-button rw-primary'),refresh=button(doc,'Refresh saved voice',()=>void load(),'rw-button');gen.disabled=true;
 controls.append(voice,speed,gen,refresh);details.append(summary,field,controls,status,player,download);panel.append(details);creative.append(panel);
 function update(){gen.disabled=!ready||busy||!script.value.trim();}
 script.addEventListener('input',update);
 function stop(){if(poll!==null){win.clearTimeout(poll);poll=null;}}
 function show(result){
  ready=result.ready===true;const j=result.job;busy=j?.state==='queued'||j?.state==='running';
  const verified=j?.state==='complete'&&typeof j.id==='string'&&typeof j.sha256==='string'&&/^[a-f0-9]{32}$/.test(j.id)&&/^[a-f0-9]{64}$/.test(j.sha256);
  if(!verified){if(player.getAttribute('src')){player.pause();player.removeAttribute('src');player.load();}player.hidden=true;download.hidden=true;download.href='#';download.download='';}
  if(verified){
   const p='/api/hud/tools/voice-preview/'+j.id+'/'+j.sha256,d='/api/hud/tools/voice-file/'+j.id+'/'+j.sha256;
   if(player.getAttribute('src')!==p)player.src=p;player.hidden=false;download.href=d;download.download='rovor-narration.wav';download.hidden=false;status.textContent='Narration saved · '+j.voice+' · $0 provider spend.';
  }else if(busy){player.hidden=true;download.hidden=true;status.textContent=j.state==='queued'?'Queued on the VPS; waits for the creative execution lane.':'Recording original narration on the VPS…';}
  else if(j?.state==='failed'){status.textContent='Narration could not finish. Try a shorter line or different voice.';}
  else status.textContent=ready?'Ready. Short lines produce the most natural pacing.':'Voice studio is waiting for a verified VPS worker.';
  update();stop();if(busy&&isActive()&&!isDestroyed())poll=win.setTimeout(()=>void load(),2000);
 }
 let submitting=false;
 async function load(){if(submitting)return;const e=++epoch;try{const r=await win.fetch('/api/hud/tools/voice'+(selected?'/'+selected:''),{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error('unavailable');const data=await r.json();if(e!==epoch||isDestroyed()||!isActive())return;show(data);}catch{if(e===epoch&&isActive()&&!isDestroyed()){ready=false;update();status.textContent='Voice status unavailable. Refresh to check the VPS.';}}}
 async function generate(){if(!ready||busy||!script.value.trim())return;if(!player.hidden){player.pause();player.removeAttribute('src');player.load();}player.hidden=true;download.hidden=true;download.href='#';download.download='';const e=++epoch;const id=Array.from(win.crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');selected=id;submitting=true;busy=true;update();status.textContent='Sending a private narration job…';try{const r=await win.fetch('/api/hud/tools/voice',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({client_id:id,text:script.value.trim().replace(/\s+/g,' '),voice:voice.value,speed:Number(speed.value)})});const data=await r.json();if(e!==epoch||isDestroyed()||!isActive())return;if(!r.ok||!data.job)throw Error('unavailable');selected=data.job.id;show({ready:true,job:data.job});}catch{if(e===epoch&&isActive()&&!isDestroyed()){ready=false;busy=false;selected=id;status.textContent='Submission not confirmed. Refresh to recover its status.';update();}}finally{submitting=false;if(e!==epoch&&isActive()&&!isDestroyed())void load();}}
 details.addEventListener('toggle',()=>{if(details.open)void load();});
 return {clear(){epoch++;stop();details.open=false;if(!player.paused)player.pause();}};
}
