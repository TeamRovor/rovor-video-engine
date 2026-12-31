// Explicit private ROVOR commercial requests use the existing isolated graphics
// broker and worker loop. The fixed, original campaign is not a client ad,
// arbitrary code, external media, an inference call or an ident relabel.
export const COMMERCIAL_RECIPE='rovor-connected-digital-commercial-v1';
export const COMMERCIAL_TITLE='ROVOR Digital connected presence commercial';
const ID=/^[a-f0-9]{32}$/,SHA=/^[a-f0-9]{64}$/;
const ret=(status,body)=>({status,body}),fail=(status,error)=>ret(status,{error});
const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===k.split(',').sort().join(',');
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',typeof s==='string'?new TextEncoder().encode(s):s)),x=>x.toString(16).padStart(2,'0')).join('');
const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const gate=now=>`EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series z WHERE z.id=1 AND z.active=1 AND z.approved_at<=${now} AND z.expires_at>${now})`;
const claimGate=now=>`${gate(now)}
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series z WHERE z.id=1 AND z.approved_at=c.series_approved_at)
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_native_voice_jobs WHERE state='running')
 AND NOT EXISTS(SELECT 1 FROM hud_project_muxed_media WHERE state='running' AND expires_at>${now})
 AND NOT EXISTS(SELECT 1 FROM hud_native_python_effective_attempts WHERE state='running')
 AND NOT EXISTS(SELECT 1 FROM hud_project_graphics_media WHERE state='running' AND expires_at>${now})
 AND NOT EXISTS(SELECT 1 FROM hud_commercial_requests WHERE state='running' AND expires_at>${now})`;
const byId=(db,id)=>db.prepare('SELECT id,state,recipe_version,created_at,expires_at,finished_at,sha256,bytes,poster_sha256,error_code FROM hud_commercial_requests WHERE id=?').bind(id).first();
function publicJob(r,now){
 if(!r)return null;
 const state=['queued','running'].includes(r.state)&&r.expires_at<=now?'expired':r.state;
 return {id:r.id,state,title:COMMERCIAL_TITLE,recipe:r.recipe_version,created_at:r.created_at,
 ...(state==='complete'?{sha256:r.sha256,bytes:r.bytes,preview:'/api/hud/tools/media-preview/'+r.id+'/'+r.sha256,download:'/api/hud/tools/media-file/'+r.id+'/'+r.sha256,poster:'/api/hud/tools/media-preview/'+r.id+'/'+r.sha256+'?poster=1',duration_ms:8000,inference_used:false,publication:false}:{}),
 ...(state==='failed'?{error:r.error_code}:{})};
}
export async function readCommercial(env,id,now){
 if(env?.ROVOR_VPS_PACKET_CAPACITY!==true)return fail(404,'commercial_unavailable');
 if(!ID.test(id||''))return fail(400,'commercial_request_invalid');
 const row=await byId(env.DB,id);
 return row?ret(200,{job:publicJob(row,now)}):fail(404,'commercial_request_not_found');
}
export async function recordCommercialCapability(env,now){
 if(env?.ROVOR_VPS_PACKET_CAPACITY===true)await env.DB.prepare('INSERT INTO hud_commercial_contact(id,observed_at) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET observed_at=excluded.observed_at WHERE observed_at<excluded.observed_at-30000').bind(now).run();
}
export async function queueCommercial(env,b,now){
 if(env?.ROVOR_VPS_PACKET_CAPACITY!==true)return fail(404,'commercial_unavailable');
 if(!keys(b,'client_id,recipe')||!ID.test(b.client_id||'')||b.recipe!==COMMERCIAL_RECIPE)return fail(400,'commercial_request_invalid');
 const db=env.DB,prior=await byId(db,b.client_id);
 if(prior)return prior.recipe_version===b.recipe?ret(200,{job:publicJob(prior,now)}):fail(409,'commercial_request_conflict');
 // Only explicit requests generate a commercial. Capacity controls bound
 // actual renderer occupancy, rather than fabricating tasks to consume credits.
 const put=await db.prepare(`INSERT OR IGNORE INTO hud_commercial_requests(id,recipe_version,series_approved_at,state,created_at,expires_at)
 SELECT ?,?,z.approved_at,'queued',?,? FROM hud_cloud_workforce_series z WHERE z.id=1 AND ${gate(now)}
 AND EXISTS(SELECT 1 FROM hud_commercial_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)
 AND NOT EXISTS(SELECT 1 FROM hud_commercial_requests WHERE state IN ('queued','running') AND expires_at>?)
 AND (SELECT COUNT(*) FROM hud_commercial_requests WHERE created_at>?)<12`).bind(b.client_id,b.recipe,now,now+600000,now-120000,now,now,now-86400000).run();
 const row=await byId(db,b.client_id);
 if(!row)return fail(409,'commercial_renderer_not_ready_or_busy');
 return ret(put.meta?.changes===1?202:200,{job:publicJob(row,now)});
}
const available=now=>`SELECT c.id FROM hud_commercial_requests c WHERE c.state='queued' AND c.expires_at>${now} AND ${claimGate(now)} ORDER BY c.created_at LIMIT 1`;
export async function commercialDemand(env,now){
 return env?.ROVOR_VPS_PACKET_CAPACITY===true&&!!await env.DB.prepare(available(now)).first();
}
export async function claimCommercial(env,now,brand){
 if(env?.ROVOR_VPS_PACKET_CAPACITY!==true)return null;
 const db=env.DB,r=await db.prepare(available(now)).first();
 if(!r)return null;
 const lease=nonce(),expires=now+180000,put=await db.prepare(`UPDATE hud_commercial_requests AS c SET state='running',lease_sha256=?,expires_at=?
 WHERE id=? AND state='queued' AND expires_at>? AND ${claimGate(now)}`).bind(await digest(lease),expires,r.id,now).run();
 return put.meta?.changes===1?{job_id:r.id,lease_token:lease,expires_at:expires,recipe:COMMERCIAL_RECIPE,brand_sha256:brand}:null;
}
export async function finishCommercial(env,b,now,{format,image,brand,decode,posterBytes}){
 if(env?.ROVOR_VPS_PACKET_CAPACITY!==true||!keys(b,'job_id,lease_token,result')||!ID.test(b.job_id||'')||!SHA.test(b.lease_token||''))return fail(400,'commercial_result_invalid');
 const db=env.DB,r=b.result,old=await db.prepare('SELECT state,lease_sha256,expires_at FROM hud_commercial_requests WHERE id=?').bind(b.job_id).first();
 if(!old||old.lease_sha256!==await digest(b.lease_token))return fail(409,'commercial_lease_mismatch');
 if(['complete','failed'].includes(old.state))return ret(200,{accepted:true,state:old.state});
 if(old.state!=='running'||old.expires_at<now||r?.format!==format||r.job_id!==b.job_id||r.image!==image||r.recipe!==COMMERCIAL_RECIPE||r.brand_sha256!==brand)return fail(409,'commercial_receipt_mismatch');
 let state='failed',error='graphics_unconfirmed',sha=null,bytes=null,content=null,psha=null,pbytes=null,poster=null;
 if(r.state==='complete'&&keys(r,'format,job_id,recipe,brand_sha256,image,state,sha256,bytes,content_b64,poster_sha256,poster_bytes,poster_b64')){
  const data=decode(r),p=posterBytes(r);if(!data||!p||await digest(data)!==r.sha256||await digest(p)!==r.poster_sha256)return fail(400,'commercial_output_invalid');
  state='complete';error=null;sha=r.sha256;bytes=r.bytes;content=r.content_b64;psha=r.poster_sha256;pbytes=r.poster_bytes;poster=r.poster_b64;
 }else if(r.state==='failed'&&keys(r,'format,job_id,recipe,brand_sha256,image,state,error'))error=['graphics_failed','graphics_unconfirmed','graphics_storage_cap','graphics_unavailable','nonce_conflict'].includes(r.error)?r.error:'graphics_unconfirmed';
 else return fail(400,'commercial_result_invalid');
 const saved=await db.prepare("UPDATE hud_commercial_requests SET state=?,sha256=?,bytes=?,content_b64=?,poster_sha256=?,poster_bytes=?,poster_b64=?,error_code=?,finished_at=? WHERE id=? AND state='running' AND lease_sha256=?").bind(state,sha,bytes,content,psha,pbytes,poster,error,now,b.job_id,old.lease_sha256).run();
 return saved.meta?.changes===1?ret(200,{accepted:true,state}):fail(409,'commercial_result_unconfirmed');
}
export async function commercialMediaRow(db,id,sha){
 return db.prepare("SELECT bytes,sha256,content_b64,poster_bytes,poster_sha256,poster_b64 FROM hud_commercial_requests WHERE id=? AND sha256=? AND state='complete'").bind(id,sha).first();
}
