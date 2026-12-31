// User-facing receipt for the fixed private commercial renderer. Never
// describe text, a queued task, or an unverified response as a rendered video.
const recipe='rovor-connected-digital-commercial-v1',title='ROVOR Digital connected presence commercial';
const ID=/^[a-f0-9]{32}$/,SHA=/^[a-f0-9]{64}$/;
export const isCommercialTask=id=>/^ad-[a-f0-9]{32}$/.test(id||'');
function receipt(data,id){
 const r=data?.job;
 if(!r||r.id!==id||r.recipe!==recipe||r.title!==title||!['queued','running','complete','failed','expired'].includes(r.state))throw Error('commercial_receipt_invalid');
 let links=[];
 if(r.state==='complete'){
  const suffix=id+'/'+r.sha256;
  if(!SHA.test(r.sha256||'')||!Number.isSafeInteger(r.bytes)||r.bytes<4096||r.bytes>1572864||r.duration_ms!==8000||r.inference_used!==false||r.publication!==false||
    r.preview!=='/api/hud/tools/media-preview/'+suffix||r.download!=='/api/hud/tools/media-file/'+suffix||r.poster!=='/api/hud/tools/media-preview/'+suffix+'?poster=1')throw Error('commercial_file_invalid');
  links=[{label:'Play ROVOR commercial',href:r.preview},{label:'Download MP4',href:r.download}];
 }
 const done=r.state==='complete',failed=r.state==='failed'||r.state==='expired';
 return {task_id:'ad-'+id,phase:r.state,artifact_type:'media_mp4',terminal:done||failed,unavailable:failed,links,
 text:title+': '+(done?'Your verified 8-second commercial with original sound effects is saved privately. Play it or download the MP4. No inference was used and nothing was published.':failed?'The renderer did not confirm a finished video. No automatic retry was sent.':r.state==='running'?'Rendering the actual commercial with the authentic ROVOR logo and original graphics.':'The commercial is queued on the existing cloud renderer. You can close the HUD; the finished video will appear in Files.')};
}
export async function requestCommercial(operation,fetcher=fetch){
 if(operation?.commercial!==true)throw Error('commercial_operation_invalid');
 const id=crypto.randomUUID().replaceAll('-','');
 let r;try{r=await fetcher('/api/hud/tools/commercial',{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(25000),headers:{'Content-Type':'application/json'},body:JSON.stringify({client_id:id,recipe})});}catch{return {task_id:'ad-'+id,text:'The original commercial request is unconfirmed. Checking only that request; no second render was sent.',phase:'uncertain',terminal:false,unavailable:true,links:[]};}
 if(!r.ok){return {task_id:'ad-'+id,text:'The commercial renderer could not accept this request. No video or new inference is confirmed.',terminal:true,unavailable:true,links:[]};}
 return receipt(await r.json(),id);
}
export async function readCommercial(task,fetcher=fetch){
 if(!isCommercialTask(task))throw Error('commercial_task_invalid');
 const id=task.slice(3);if(!ID.test(id))throw Error('commercial_task_invalid');
 const r=await fetcher('/api/hud/tools/commercial/'+id,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(25000)});
 if(!r.ok)throw Error('commercial_receipt_unavailable');
 return receipt(await r.json(),id);
}
