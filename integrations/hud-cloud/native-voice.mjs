// Local narration is a fixed creative job, never a model call or second scheduler.
export const VOICE_FORMAT='rovor.voice.v1',VOICE_MAX_BODY=800000,VOICE_NAMES=Object.freeze(['Bella','Jasper','Luna','Bruno','Rosie','Hugo','Kiki','Leo']);
const ID=/^[a-f0-9]{32}$/,SHA=/^[a-f0-9]{64}$/,PROJECT='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1',RECIPE='original-brand-narration-v1';
const ret=(status,body)=>({status,body}),fail=(status,error)=>ret(status,{error});
const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',typeof data==='string'?new TextEncoder().encode(data):data)),x=>x.toString(16).padStart(2,'0')).join('');
const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const textOK=t=>typeof t==='string'&&t===t.trim()&&t.length>=1&&t.length<=180&&new TextEncoder().encode(t).length<=720&&!/[\u0000-\u001f\u007f]/.test(t);
const speedOK=s=>typeof s==='number'&&Number.isFinite(s)&&s>=.8&&s<=1.2;
const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===k.split(',').sort().join(',');
const gate=`(SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1`;
const ready=`EXISTS(SELECT 1 FROM hud_native_voice_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)`;
const idle=`NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('running','uncertain')) AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs WHERE state IN ('queued','running','uncertain')) AND NOT EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 WHERE state IN ('dispatching','submitted','running','uncertain'))`;
const stateRow=(r)=>r?{id:r.id,state:r.state,voice:r.voice,speed:r.speed,source:r.source,created_at:r.created_at,...(r.state==='complete'?{sha256:r.sha256,bytes:r.bytes,preview:'/api/hud/tools/voice-preview/'+r.id+'/'+r.sha256,download:'/api/hud/tools/voice-file/'+r.id+'/'+r.sha256}:{}),...(r.state==='failed'?{error:r.error_code}: {})}:null;
const byId=(db,id)=>db.prepare('SELECT id,state,voice,speed,source,created_at,script_sha256,sha256,bytes,error_code FROM hud_native_voice_jobs WHERE id=?').bind(id).first();
export async function readNativeVoice(env,id,now){
 if(env?.ROVOR_VPS_PACKET_CAPACITY!==true)return fail(404,'voice_unavailable');
 const db=env.DB;if(id!==null&&!ID.test(id||''))return fail(400,'invalid_voice_reference');
 const contact=await db.prepare('SELECT observed_at FROM hud_native_voice_contact WHERE id=1 AND observed_at BETWEEN ? AND ?').bind(now-120000,now).first();
 const job=id?await byId(db,id):await db.prepare('SELECT id,state,voice,speed,source,created_at,sha256,bytes,error_code FROM hud_native_voice_jobs ORDER BY created_at DESC,id DESC LIMIT 1').first();
 return ret(200,{ready:!!contact,job:stateRow(job),voices:VOICE_NAMES,maximum_characters:180});
}
export async function queueNativeVoice(env,b,now){
 if(env?.ROVOR_VPS_PACKET_CAPACITY!==true)return fail(404,'voice_unavailable');
 if(!keys(b,'client_id,text,voice,speed')||!ID.test(b.client_id||'')||!textOK(b.text)||!VOICE_NAMES.includes(b.voice)||!speedOK(b.speed))return fail(400,'invalid_voice_request');
 const db=env.DB,sha=await digest(b.text),old=await byId(db,b.client_id);
 if(old)return old.script_sha256===sha&&old.voice===b.voice&&old.speed===b.speed?ret(200,{job:stateRow(old)}):fail(409,'voice_reference_conflict');
 const r=await db.prepare(`INSERT OR IGNORE INTO hud_native_voice_jobs(id,state,source,script_text,script_sha256,voice,speed,created_at) SELECT ?, 'queued','owner',?,?,?,?,? WHERE ${gate} AND ${ready} AND NOT EXISTS(SELECT 1 FROM hud_native_voice_jobs WHERE state IN ('queued','running'))`).bind(b.client_id,b.text,sha,b.voice,b.speed,now,now-120000,now).run();
 if(r.meta?.changes!==1)return fail(409,'voice_busy_or_unavailable');
 return ret(202,{job:stateRow(await byId(db,b.client_id))});
}
export async function nativeVoiceDemand(env,now){
 if(env?.ROVOR_VPS_PACKET_CAPACITY!==true)return false;
 const db=env.DB;
 // One actual branded deliverable following the already completed creative
 // portrait + soundtrack. No standing approval is inferred from a draft.
 const eligible=await db.prepare(`SELECT a.source_sha256 FROM hud_project_original_audio a JOIN hud_project_revisions p ON p.id=a.project_id AND p.revision=a.project_revision AND p.stage='active' JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at<=? AND z.expires_at>? WHERE a.project_id=? AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id) AND ${gate} AND ${idle} AND NOT EXISTS(SELECT 1 FROM hud_native_voice_jobs WHERE source=? OR state IN ('queued','running')) LIMIT 1`).bind(now,now,PROJECT,RECIPE).first();
 if(eligible&&SHA.test(eligible.source_sha256||'')){
  const text='Rovor Digital. Make your ideas move.',sha=await digest(text),id=(await digest(JSON.stringify([RECIPE,eligible.source_sha256]))).slice(0,32);
  await db.prepare(`INSERT OR IGNORE INTO hud_native_voice_jobs(id,state,source,script_text,script_sha256,voice,speed,created_at) SELECT ?,'queued',?,?,?,'Jasper',0.96,? WHERE ${gate} AND ${idle} AND NOT EXISTS(SELECT 1 FROM hud_native_voice_jobs WHERE source=? OR state IN ('queued','running'))`).bind(id,RECIPE,text,sha,now,RECIPE).run();
 }
 return !!await db.prepare(`SELECT 1 FROM hud_native_voice_jobs WHERE ((state='queued' AND COALESCE(not_before,0)<=?) OR (state='running' AND expires_at<=?)) AND ${gate} AND ${idle} LIMIT 1`).bind(now,now).first();
}
export async function claimNativeVoice(env,b,now){
 if(env?.ROVOR_VPS_PACKET_CAPACITY!==true||!keys(b,'format')||b.format!==VOICE_FORMAT)return fail(400,'voice_claim_invalid');
 const db=env.DB;if(!await nativeVoiceDemand(env,now))return ret(200,{job:null});
 const lease=nonce(),leaseHash=await digest(lease),expires=now+120000;
 // A lost response is reconciled against the same broker nonce, never replayed.
 const r=await db.prepare(`UPDATE hud_native_voice_jobs SET state='running',lease_sha256=?,expires_at=? WHERE id=(SELECT id FROM hud_native_voice_jobs WHERE ((state='queued' AND COALESCE(not_before,0)<=?) OR (state='running' AND expires_at<=?)) AND ${gate} AND ${idle} ORDER BY created_at LIMIT 1) RETURNING id,script_text,script_sha256,voice,speed`).bind(leaseHash,expires,now,now).first();
 return ret(200,{job:r?{job_id:r.id,text:r.script_text,text_sha256:r.script_sha256,voice:r.voice,speed:r.speed,lease_token:lease,expires_at:expires}:null});
}
function decodeWav(r){
 try{if(!Number.isSafeInteger(r.bytes)||r.bytes<4844||r.bytes>576044||!SHA.test(r.sha256||'')||typeof r.content_b64!=='string'||r.content_b64.length!==4*Math.ceil(r.bytes/3))return null;const v=Uint8Array.from(atob(r.content_b64),x=>x.charCodeAt(0)),d=new DataView(v.buffer),tag=(p,n)=>String.fromCharCode(...v.subarray(p,p+n));return v.length===r.bytes&&tag(0,4)==='RIFF'&&d.getUint32(4,true)===v.length-8&&tag(8,4)==='WAVE'&&tag(12,4)==='fmt '&&d.getUint32(16,true)===16&&d.getUint16(20,true)===1&&d.getUint16(22,true)===1&&d.getUint32(24,true)===24000&&d.getUint32(28,true)===48000&&d.getUint16(32,true)===2&&d.getUint16(34,true)===16&&tag(36,4)==='data'&&d.getUint32(40,true)===v.length-44&&v.length%2===0?v:null;}catch{return null;}
}
export async function finishNativeVoice(env,b,now){
 if(env?.ROVOR_VPS_PACKET_CAPACITY!==true||!keys(b,'job_id,lease_token,result')||!ID.test(b.job_id||'')||!SHA.test(b.lease_token||''))return fail(400,'voice_result_invalid');
 const db=env.DB,r=b.result,old=await db.prepare('SELECT state,script_sha256,voice,speed,lease_sha256,expires_at FROM hud_native_voice_jobs WHERE id=?').bind(b.job_id).first();
 const leaseHash=await digest(b.lease_token);
 if(!old||old.lease_sha256!==leaseHash)return fail(409,'voice_lease_mismatch');
 if(['complete','failed'].includes(old.state))return ret(200,{accepted:true,state:old.state});
 if(old.state!=='running'||old.expires_at<now||!r||r.format!==VOICE_FORMAT||r.job_id!==b.job_id||r.text_sha256!==old.script_sha256||r.voice!==old.voice||r.speed!==old.speed)return fail(409,'voice_receipt_mismatch');
 if(r.state==='failed'&&r.error==='voice_busy'&&keys(r,'format,job_id,text_sha256,voice,speed,state,error')){
  const wait=await db.prepare(`UPDATE hud_native_voice_jobs SET state='queued',lease_sha256=NULL,expires_at=NULL,not_before=? WHERE id=? AND state='running' AND lease_sha256=?`).bind(now+30000,b.job_id,leaseHash).run();return wait.meta?.changes===1?ret(200,{accepted:true,state:'queued'}):fail(409,'voice_result_unconfirmed');
 }
 let state='failed',error='voice_unconfirmed',sha=null,bytes=null,content=null;
 if(r.state==='complete'&&keys(r,'format,job_id,text_sha256,voice,speed,state,sha256,bytes,content_b64')){const wave=decodeWav(r);if(!wave||await digest(wave)!==r.sha256)return fail(400,'voice_wave_invalid');state='complete';error=null;sha=r.sha256;bytes=r.bytes;content=r.content_b64;}
 else if(r.state==='failed'&&keys(r,'format,job_id,text_sha256,voice,speed,state,error'))error=['voice_runtime_unavailable','voice_generation_failed','voice_storage_cap','voice_unconfirmed','voice_busy'].includes(r.error)?r.error:'voice_unconfirmed';else return fail(400,'voice_result_invalid');
 const saved=await db.prepare(`UPDATE hud_native_voice_jobs SET state=?,script_text=NULL,sha256=?,bytes=?,content_b64=?,error_code=?,finished_at=? WHERE id=? AND state='running' AND lease_sha256=?`).bind(state,sha,bytes,content,error,now,b.job_id,leaseHash).run();
 return saved.meta?.changes===1?ret(200,{accepted:true,state}):fail(409,'voice_result_unconfirmed');
}
export async function nativeVoiceFile(db,id,sha,preview){
 if(!ID.test(id||'')||!SHA.test(sha||''))return null;
 const r=await db.prepare(`SELECT bytes,sha256,content_b64 FROM hud_native_voice_jobs WHERE id=? AND sha256=? AND state='complete'`).bind(id,sha).first();if(!r)return null;const data=decodeWav(r);if(!data||await digest(data)!==sha)return null;
 return new Response(data,{headers:{'Content-Type':'audio/wav','Content-Length':String(data.length),'Content-Disposition':(preview?'inline':'attachment')+'; filename="rovor-narration.wav"','X-ROVOR-Artifact-SHA256':sha,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Vary':'Authorization, Cookie','Content-Security-Policy':"default-src 'none'; media-src 'self'; object-src 'none'; frame-ancestors 'self'",'X-Robots-Tag':'noindex, nofollow, noarchive'}});
}
