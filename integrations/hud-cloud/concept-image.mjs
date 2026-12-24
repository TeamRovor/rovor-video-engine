// Only the official unauthenticated Classic image route. No credentials or
// paid endpoint, no employee access, no private context and no auto retry.
// https://github.com/pollinations/pollinations/blob/main/gen.pollinations.ai/src/docs/quick-start.md
const ORIGIN='https://image.pollinations.ai',MODEL='sana',SOURCE='private_d1_concept_images';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,HASH=/^[a-f0-9]{64}$/;
const MAX_BYTES=512000,MAX_SAVED=100,DAY=86400000,MAX_DAY=12,HOLD=60000,UNCERTAIN=120000;
const ASPECT={square:[512,512],landscape:[768,432],portrait:[432,768]};
const ret=(status,body)=>({status,body});
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
const open=async db=>(await db.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').first())?.enabled===1;
const record=(r,now)=>({id:r.id,prompt:r.prompt,aspect:r.aspect,started_at:r.started_at,finished_at:r.finished_at,
 state:r.state==='running'&&now-r.started_at>UNCERTAIN?'uncertain':r.state,reason:r.reason,cache:r.cache,width:r.width,height:r.height,bytes:r.size,sha256:r.sha256});
const fields='id,prompt,aspect,started_at,finished_at,state,reason,cache,width,height,size,sha256,cooldown_until';
const byId=(db,id)=>db.prepare('SELECT '+fields+' FROM hud_concept_images WHERE id=?').bind(id).first();
function retryAfter(value,now){
 if(typeof value!=='string'||!value||value.length>80)return now+HOLD;
 const millis=/^[0-9]{1,8}$/.test(value)?now+Number(value)*1000:Date.parse(value);
 return Number.isSafeInteger(millis)&&millis>now?Math.max(now+HOLD,millis):now+HOLD;
}
// Read only bounded JPEG structure. The browser additionally decodes the
// actual image; never accept HTML/SVG or a non-image rate-limit response.
export function jpegSize(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<32||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)return null;
 let i=2,width=0,height=0;
 while(i+4<bytes.length){
  if(bytes[i++]!==255)return null;
  while(bytes[i]===255)i++;
  const marker=bytes[i++];
  if(marker===218)return width>=32&&height>=32&&width<=768&&height<=768?{width,height}:null; // before entropy stream
  if(marker===217||marker===0||marker===216||marker>=208&&marker<=215)return null;
  const len=(bytes[i]<<8)|bytes[i+1];
  if(len<2||i+len>bytes.length)return null;
  if([192,193,194].includes(marker)){
   if(len<8)return null;
   height=(bytes[i+3]<<8)|bytes[i+4];width=(bytes[i+5]<<8)|bytes[i+6];
  }
  i+=len;
 }
 return null;
}
// Static PNGs are accepted only by the digest-checked saved-file path.
export function conceptImageHeader(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<32||bytes.length>MAX_BYTES)return null;
 const jpg=jpegSize(bytes);if(jpg)return {...jpg,mime:'image/jpeg'};
 if(![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return null;
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(d.getUint32(8)!==13||d.getUint32(12)!==0x49484452)return null;
 const width=d.getUint32(16),height=d.getUint32(20);
 if(width<32||height<32||width>768||height>768)return null;
 let p=8,first=true,idat=false,end=false;
 while(p+12<=bytes.length){
  const n=d.getUint32(p),tag=d.getUint32(p+4);if(n>bytes.length-p-12)return null;
  if(tag===0x49484452&&!first||tag===0x6163544c||tag===0x6663544c||tag===0x66644154)return null;
  first=false;if(tag===0x49444154)idat=true;
  p+=n+12;if(tag===0x49454e44){end=n===0&&p===bytes.length;break;}
 }
 return end&&idat?{width,height,mime:'image/png'}:null;
}
async function readJpeg(response){
 const declared=response.headers.get('Content-Length');
 if(declared!==null&&(!/^[0-9]+$/.test(declared)||Number(declared)>MAX_BYTES)){await response.body?.cancel();return null;}
 const reader=response.body?.getReader();if(!reader)return null;
 const chunks=[];let size=0;
 try{
  for(;;){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>MAX_BYTES)return null;chunks.push(next.value);}
 }finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
 const dimensions=jpegSize(bytes);return dimensions?{bytes,...dimensions}:null;
}
export async function enrichArtworkProvenance(db,items){
 // Separate artwork provenance is optional before the additive migration.
 // No BLOB, prompt or credentials from this companion table are returned.
 const artworkCandidates=items.filter(x=>x.cache===null&&x.sha256&&x.state==='saved');
 if(artworkCandidates.length){
  try {
   const {results:artwork}=await db.prepare('SELECT a.concept_id,a.generator,a.review_model,a.source_blob,a.reference_sha256,a.image_mime,a.image_sha256,a.review_state,a.score,a.recommendation,a.reason,a.review_sha256,f.category AS feedback_category FROM hud_artwork_runs a LEFT JOIN hud_artwork_feedback f ON f.concept_id=a.concept_id WHERE a.concept_id IN ('+artworkCandidates.map(()=>'?').join(',')+')').bind(...artworkCandidates.map(x=>x.id)).all();
   for(const item of artworkCandidates){
    const a=artwork.find(x=>x.concept_id===item.id&&x.image_sha256===item.sha256);
    if(a)item.artwork={generator:a.generator,review_model:a.review_model,source_blob:a.source_blob,reference_sha256:a.reference_sha256,mime:a.image_mime,review_state:a.review_state,score:a.score,recommendation:a.recommendation,reason:a.reason,review_sha256:a.review_sha256,...(a.feedback_category?{feedback_category:a.feedback_category}:{})};
   }
  }catch{/* additive artwork schema is not installed yet */}
 }
 return items;
}
export async function privateConceptRecord(db,id,now=Date.now()){
 if(!UUID.test(id||''))return null;
 const row=await byId(db,id);if(!row)return null;
 const items=[record(row,now)];await enrichArtworkProvenance(db,items);return items[0];
}
export async function conceptIndex(db,params,now=Date.now()){
 const keys=[...params.keys()],before=params.get('before_at'),id=params.get('before_id');
 if(keys.some(k=>!['before_at','before_id'].includes(k))||new Set(keys).size!==keys.length||
  (before===null)!==(id===null)||(before!==null&&(!/^[1-9][0-9]{0,15}$/.test(before)||!Number.isSafeInteger(+before)||+before>now||!UUID.test(id))))
  return ret(400,{error:'invalid_image_query'});
 const {results}=await db.prepare('SELECT '+fields+' FROM hud_concept_images WHERE (? IS NULL OR started_at<? OR (started_at=? AND id<?)) ORDER BY started_at DESC,id DESC LIMIT 25')
  .bind(before===null?null:+before,before===null?null:+before,before===null?null:+before,id).all();
 const items=results.slice(0,24).map(x=>record(x,now)),last=items.at(-1);
 await enrichArtworkProvenance(db,items);
 const counts=await db.prepare("SELECT COUNT(CASE WHEN state='saved' THEN 1 END) AS saved,COUNT(CASE WHEN started_at>=? THEN 1 END) AS attempts,MAX(cooldown_until) AS hold FROM hud_concept_images").bind(now-DAY).first();
 return ret(200,{source:SOURCE,observed_at:now,items,next:results.length>24?{before_at:last.started_at,before_id:last.id}:null,
  saved_count:counts.saved,saved_limit:MAX_SAVED,attempts_rolling_day:counts.attempts,attempt_limit:MAX_DAY,hold_until:Math.max(0,counts.hold||0),stop_open:await open(db)});
}
export async function generateConcept(db,b,now=Date.now(),send=fetch){
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).sort().join(',')!=='aspect,confirm_public_prompt,id,prompt'||
  typeof b.id!=='string'||!UUID.test(b.id)||!Object.hasOwn(ASPECT,b.aspect)||b.confirm_public_prompt!=='pollinations_classic_public_v1'||
  typeof b.prompt!=='string'||b.prompt!==b.prompt.trim()||b.prompt.length<8||b.prompt.length>480||/[\x00-\x1f\x7f]/.test(b.prompt)||
  /(?:\b(?:api.?key|password|bearer|secret|private key)\s*[:=]|\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b|\bsk-[A-Za-z0-9_-]{20,})/i.test(b.prompt))
  return ret(400,{error:'invalid_or_sensitive_public_prompt'});
 const existing=await byId(db,b.id);
 if(existing)return existing.prompt===b.prompt&&existing.aspect===b.aspect?ret(200,{source:SOURCE,item:record(existing,now),duplicate:true}):ret(409,{error:'request_id_conflict'});
 // Local bounded hold and STOP are checked atomically before making any
 // outbound request. An interrupted authorized attempt is never replayed.
 const claim=await db.prepare(`INSERT INTO hud_concept_images(id,prompt,aspect,started_at,state,cooldown_until)
  SELECT ?,?,?,?,'running',?
  WHERE (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
  AND NOT EXISTS(SELECT 1 FROM hud_concept_images WHERE cooldown_until>? OR (state='running' AND started_at>?))
  AND (SELECT COUNT(*) FROM hud_concept_images WHERE started_at>=?)<?
  AND (SELECT COUNT(*) FROM hud_concept_images WHERE state='saved')<?
  ON CONFLICT DO NOTHING`).bind(b.id,b.prompt,b.aspect,now,now+HOLD,now,now-UNCERTAIN,now-DAY,MAX_DAY,MAX_SAVED).run();
 if(claim.meta?.changes!==1){
  const r=await byId(db,b.id);
  if(r&&r.prompt===b.prompt&&r.aspect===b.aspect)return ret(200,{source:SOURCE,item:record(r,now),duplicate:true});
  return ret(409,{error:await open(db)?'concept_hold_or_limit':'stopped'});
 }
 let state='failed',reason='provider_unavailable',cache=null,image=null,sha=null,cooldown=now+HOLD;
 try{
  if(!await open(db)){reason='stopped_before_fetch';}
  else{
   const [width,height]=ASPECT[b.aspect],url=ORIGIN+'/prompt/'+encodeURIComponent(b.prompt)+'?'+new URLSearchParams({width:String(width),height:String(height),model:MODEL});
   const response=await send(url,{method:'GET',headers:{Accept:'*/*'},redirect:'manual',signal:AbortSignal.timeout(50000)});
   const status=response.status;
   if(status===402||status===429){reason='provider_rate_limit';cooldown=Math.max(cooldown,retryAfter(response.headers.get('Retry-After'),Math.max(now,Date.now())));await response.body?.cancel();}
   else if(status!==200||response.redirected||response.headers.has('x-error-type')||response.headers.get('x-auth-status')!=='unauthenticated'||
     !['MISS','HIT'].includes(response.headers.get('x-cache'))||response.headers.get('Content-Type')?.split(';')[0]!=='image/jpeg'){
    reason=status===403?'classic_route_unavailable':'unverified_provider_response';await response.body?.cancel();
   }else{
    cache=response.headers.get('x-cache');image=await readJpeg(response);
    if(image){sha=await digest(image.bytes);state='saved';reason=null;}
    else{reason='invalid_or_oversized_image';cache=null;}
   }
  }
 }catch{state='uncertain';reason='provider_result_unknown';image=null;sha=null;cache=null;}
 const finished=Math.max(now,Date.now());
 const result=await db.prepare(`UPDATE hud_concept_images SET state=?,reason=?,finished_at=?,cooldown_until=?,cache=?,width=?,height=?,size=?,sha256=?,content=?
 WHERE id=? AND state='running'`).bind(state,reason,finished,cooldown,cache,image?.width??null,image?.height??null,image?.bytes.length??null,sha,image?.bytes??null,b.id).run();
 if(result.meta?.changes!==1)return ret(503,{error:'concept_save_unconfirmed'});
 const saved=await byId(db,b.id);
 return ret(200,{source:SOURCE,item:record(saved,finished),duplicate:false});
}
export async function conceptFile(db,id,sha){
 if(!UUID.test(id)||!HASH.test(sha))return ret(400,{error:'invalid_image_reference'});
 const row=await db.prepare("SELECT content,sha256,size,width,height FROM hud_concept_images WHERE id=? AND state='saved'").bind(id).first();
 if(!row||row.sha256!==sha||!Number.isSafeInteger(row.size)||row.size<32||row.size>MAX_BYTES||!row.content)return ret(404,{error:'saved_image_unavailable'});
 const bytes=new Uint8Array(row.content);
 const dimensions=conceptImageHeader(bytes);
 if(bytes.length!==row.size||!dimensions||dimensions.width!==row.width||dimensions.height!==row.height||await digest(bytes)!==sha)return ret(409,{error:'image_digest_mismatch'});
 return new Response(bytes,{headers:{'Content-Type':dimensions.mime,'Content-Disposition':'inline; filename="rovor-concept-'+id+(dimensions.mime==='image/png'?'.png':'.jpg')+'"',
  'X-ROVOR-Output-SHA256':sha,'Cache-Control':'private, no-store','Vary':'Authorization, Cookie','X-Content-Type-Options':'nosniff',
  'Content-Security-Policy':"default-src 'none'; sandbox",'Cross-Origin-Resource-Policy':'same-origin','X-Robots-Tag':'noindex, nofollow, noarchive','Referrer-Policy':'no-referrer'}});
}
