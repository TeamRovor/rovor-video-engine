import {COMMERCIAL_RECIPE,commercialDemand,claimCommercial,finishCommercial,commercialMediaRow} from './native-commercial.mjs';
// Fixed local FFmpeg operation: verified original Blender preview + its own
// original soundtrack. One durable nonce, exact private sources, no inference.
import {terminalPreviewFile} from './terminal-preview.mjs';
import {originalAudioFile,ORIGINAL_AUDIO_PROJECT} from './original-audio.mjs';
export const MEDIA_FORMAT='rovor.media_mux.v1';
export const MEDIA_IMAGE='sha256:6c998eab34ab094f2beec5da46c23dca5919cf01cd99deb5689c4803dc8193ed';
export const GRAPHICS_FORMAT='rovor.graphics_motion.v1',GRAPHICS_IMAGE='sha256:6e3fd06601c4ac6aeb56824c3532c93b78d19b86506a1cf3b8dfcb58d34bc8a4',GRAPHICS_RECIPE='rovor-studio-motion-v1',BRAND_SHA='b010769ac489461f83e0f16f5db53fefe56c77e4bc0312644d1e0a846eea1314',GRAPHICS_TITLE='Original ROVOR studio motion ident',GRAPHICS_MAX_BODY=2600000;
export const GRAPHICS_REVISION_TITLE='Revised ROVOR studio motion ident';
export const MEDIA_MAX_BODY=2200000,MEDIA_MAX_BYTES=1572864,MEDIA_TITLE='Original product animation with soundtrack';
const ID=/^[a-f0-9]{32}$/,SHA=/^[a-f0-9]{64}$/;
const enc=new TextEncoder(),hash=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',typeof x==='string'?enc.encode(x):x)),v=>v.toString(16).padStart(2,'0')).join('');
const b64=b=>{let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s);};
const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===k.split(',').sort().join(',');
const ret=(status,body)=>({status,body}),fail=(status,error)=>ret(status,{error});
const gate=now=>`EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series z WHERE z.id=1 AND z.active=1 AND z.approved_at=o.series_approved_at AND z.approved_at<=${now} AND z.expires_at>${now})
 AND EXISTS(SELECT 1 FROM hud_project_revisions p WHERE p.id=o.project_id AND p.revision=o.project_revision AND p.stage='active' AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id))
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_native_python_effective_attempts WHERE state='running')
 AND NOT EXISTS(SELECT 1 FROM hud_native_voice_jobs WHERE state='running')
 AND NOT EXISTS(SELECT 1 FROM hud_pending_typed_work WHERE state='waiting' AND expires_at>${now})
 AND NOT EXISTS(SELECT 1 FROM hud_direct_source_requests WHERE state='waiting' AND expires_at>${now})`;
const sourceSql=now=>`SELECT o.id audio_id,o.source_id,o.source_sha256,o.sha256 audio_sha,o.project_id,o.project_revision,o.series_approved_at,m.id media_id,m.state,m.expires_at
 FROM hud_project_original_audio o LEFT JOIN hud_project_muxed_media m ON m.audio_id=o.id
 WHERE o.project_id='${ORIGINAL_AUDIO_PROJECT}' AND ${gate(now)}
 AND (m.id IS NULL OR (m.state='running' AND m.expires_at<=${now})) ORDER BY o.saved_at DESC LIMIT 1`;
export async function nativeMediaDemand(env,now){return env?.ROVOR_VPS_PACKET_CAPACITY===true&&!!await env.DB.prepare(sourceSql(now)).first();}
export async function claimNativeMedia(env,b,now){
 if(env?.ROVOR_VPS_PACKET_CAPACITY!==true||!keys(b,'format,image')||b.format!==MEDIA_FORMAT||b.image!==MEDIA_IMAGE)return fail(400,'media_claim_invalid');
 const db=env.DB,o=await db.prepare(sourceSql(now)).first();if(!o)return ret(200,{job:null});
 const [v,a]=await Promise.all([terminalPreviewFile(db,o.source_id,o.source_sha256),originalAudioFile(db,o.audio_id,o.audio_sha)]);
 if(!v||!a||v.headers.get('Content-Type')!=='video/mp4'||a.headers.get('Content-Type')!=='audio/wav')return ret(200,{job:null});
 const video=new Uint8Array(await v.arrayBuffer()),audio=new Uint8Array(await a.arrayBuffer());
 if(video.length<4096||video.length>1048576||audio.length!==441044||await hash(audio)!==o.audio_sha)return fail(409,'media_source_invalid');
 const vs=await hash(video),id=(await hash(JSON.stringify([MEDIA_FORMAT,o.audio_id,o.source_id,o.source_sha256,vs,o.audio_sha]))).slice(0,32),lease=nonce(),leaseHash=await hash(lease),expires=now+120000;
 if(o.media_id&&o.media_id!==id)return fail(409,'media_source_changed');
 const inserted=await db.prepare(`INSERT OR IGNORE INTO hud_project_muxed_media(id,audio_id,project_id,project_revision,series_approved_at,video_sha256,audio_sha256,state,lease_sha256,expires_at,created_at)
 SELECT ?,o.id,o.project_id,o.project_revision,o.series_approved_at,?,o.sha256,'running',?,?,? FROM hud_project_original_audio o WHERE o.id=? AND o.sha256=? AND ${gate(now)}`).bind(id,vs,leaseHash,expires,now,o.audio_id,o.audio_sha).run();
 if(inserted.meta?.changes!==1){const retry=await db.prepare(`UPDATE hud_project_muxed_media SET lease_sha256=?,expires_at=? WHERE id=? AND state='running' AND expires_at<=? AND video_sha256=? AND audio_sha256=? AND EXISTS(SELECT 1 FROM hud_project_original_audio o WHERE o.id=hud_project_muxed_media.audio_id AND ${gate(now)})`).bind(leaseHash,expires,id,now,vs,o.audio_sha).run();if(retry.meta?.changes!==1)return ret(200,{job:null});}
 return ret(200,{job:{job_id:id,lease_token:lease,expires_at:expires,video_sha256:vs,audio_sha256:o.audio_sha,video_b64:b64(video),audio_b64:b64(audio)}});
}
// Independent container inspection on the exact saved bytes. Require a
// bounded ISO BMFF file with one video and one sound track and media payload.
export function validMuxedMP4(b){
 if(!(b instanceof Uint8Array)||b.length<4096||b.length>MEDIA_MAX_BYTES)return false;
 const d=new DataView(b.buffer,b.byteOffset,b.byteLength),tag=i=>String.fromCharCode(...b.subarray(i,i+4));
 function boxes(start,end){const out=[];for(let i=start;i<end;){if(i+8>end||out.length>=256)return null;const n=d.getUint32(i);if(n<8||i+n>end)return null;out.push({tag:tag(i+4),from:i+8,to:i+n});i+=n;}return out;}
 const root=boxes(0,b.length);if(!root||root[0]?.tag!=='ftyp'||root.filter(x=>x.tag==='moov').length!==1||!root.some(x=>x.tag==='mdat'))return false;
 const moov=root.find(x=>x.tag==='moov'),tracks=boxes(moov.from,moov.to)?.filter(x=>x.tag==='trak');if(tracks?.length!==2)return false;
 const types=[];for(const t of tracks){const mdia=boxes(t.from,t.to)?.find(x=>x.tag==='mdia');if(!mdia)return false;const h=boxes(mdia.from,mdia.to)?.find(x=>x.tag==='hdlr');if(!h||h.from+12>h.to)return false;types.push(tag(h.from+8));}
 return types.sort().join(',')==='soun,vide';
}
function decode(r){try{if(!Number.isSafeInteger(r.bytes)||r.bytes<4096||r.bytes>MEDIA_MAX_BYTES||!SHA.test(r.sha256||'')||typeof r.content_b64!=='string'||r.content_b64.length!==4*Math.ceil(r.bytes/3))return null;const data=Uint8Array.from(atob(r.content_b64),x=>x.charCodeAt(0));return data.length===r.bytes&&validMuxedMP4(data)?data:null;}catch{return null;}}
export async function finishNativeMedia(env,b,now){
 if(env?.ROVOR_VPS_PACKET_CAPACITY!==true||!keys(b,'job_id,lease_token,result')||!ID.test(b.job_id||'')||!SHA.test(b.lease_token||''))return fail(400,'media_result_invalid');
 const db=env.DB,r=b.result,old=await db.prepare('SELECT * FROM hud_project_muxed_media WHERE id=?').bind(b.job_id).first(),lease=await hash(b.lease_token);
 if(!old||old.lease_sha256!==lease)return fail(409,'media_lease_mismatch');
 if(['complete','failed'].includes(old.state))return ret(200,{accepted:true,state:old.state});
 if(old.state!=='running'||old.expires_at<now||r?.format!==MEDIA_FORMAT||r.job_id!==b.job_id||r.image!==MEDIA_IMAGE||r.video_sha256!==old.video_sha256||r.audio_sha256!==old.audio_sha256)return fail(409,'media_receipt_mismatch');
 let state='failed',error='media_unconfirmed',sha=null,bytes=null,content=null;
 if(r.state==='complete'&&keys(r,'format,job_id,video_sha256,audio_sha256,image,state,sha256,bytes,content_b64')){const data=decode(r);if(!data||await hash(data)!==r.sha256)return fail(400,'media_output_invalid');state='complete';error=null;sha=r.sha256;bytes=r.bytes;content=r.content_b64;}
 else if(r.state==='failed'&&keys(r,'format,job_id,video_sha256,audio_sha256,image,state,error'))error=['media_failed','media_unconfirmed','media_storage_cap','media_unavailable','nonce_conflict'].includes(r.error)?r.error:'media_unconfirmed';else return fail(400,'media_result_invalid');
 const saved=await db.prepare("UPDATE hud_project_muxed_media SET state=?,sha256=?,bytes=?,content_b64=?,error_code=?,finished_at=? WHERE id=? AND state='running' AND lease_sha256=?").bind(state,sha,bytes,content,error,now,b.job_id,lease).run();
 return saved.meta?.changes===1?ret(200,{accepted:true,state}):fail(409,'media_result_unconfirmed');
}
function posterBytes(r){
 try{if(!Number.isSafeInteger(r.poster_bytes)||r.poster_bytes<1024||r.poster_bytes>250000||!SHA.test(r.poster_sha256||'')||typeof r.poster_b64!=='string'||r.poster_b64.length!==4*Math.ceil(r.poster_bytes/3))return null;const p=Uint8Array.from(atob(r.poster_b64),x=>x.charCodeAt(0)),d=new DataView(p.buffer);return p.length===r.poster_bytes&&[137,80,78,71,13,10,26,10].every((x,i)=>p[i]===x)&&d.getUint32(16)===400&&d.getUint32(20)===400?p:null;}catch{return null;}
}
const graphicsSource=now=>`SELECT m.id source_id,m.sha256 source_sha,o.project_id,o.project_revision,o.series_approved_at,g.id graphics_id
 FROM hud_project_muxed_media m JOIN hud_project_original_audio o ON o.id=m.audio_id
 LEFT JOIN hud_project_graphics_media g ON g.source_id=m.id AND g.recipe_version='${GRAPHICS_RECIPE}'
 WHERE m.state='complete' AND m.bytes>=4096 AND o.project_id='${ORIGINAL_AUDIO_PROJECT}' AND ${gate(now)}
 AND (g.id IS NULL OR (g.state='running' AND g.expires_at<=${now})) ORDER BY m.finished_at DESC LIMIT 1`;
export async function nativeGraphicsDemand(env,now,commercialReady=false){return env?.ROVOR_VPS_PACKET_CAPACITY===true&&((commercialReady&&await commercialDemand(env,now))||!!await env.DB.prepare(graphicsSource(now)).first());}
export async function claimNativeGraphics(env,b,now){
 if(env?.ROVOR_VPS_PACKET_CAPACITY!==true||!(keys(b,'format,image')||keys(b,'format,image,commercial_recipe')&&b.commercial_recipe===COMMERCIAL_RECIPE)||b.format!==GRAPHICS_FORMAT||b.image!==GRAPHICS_IMAGE)return fail(400,'graphics_claim_invalid');
 const requested=b.commercial_recipe===COMMERCIAL_RECIPE?await claimCommercial(env,now,BRAND_SHA):null;if(requested)return ret(200,{job:requested});
 const db=env.DB,o=await db.prepare(graphicsSource(now)).first();if(!o)return ret(200,{job:null});
 const id=(await hash(JSON.stringify([GRAPHICS_RECIPE,o.source_id,o.source_sha,BRAND_SHA]))).slice(0,32),lease=nonce(),leaseHash=await hash(lease),expires=now+180000;
 if(o.graphics_id&&o.graphics_id!==id)return fail(409,'graphics_source_changed');
 const put=await db.prepare(`INSERT OR IGNORE INTO hud_project_graphics_media(id,source_id,project_id,project_revision,series_approved_at,recipe_version,brand_sha256,state,lease_sha256,expires_at,created_at)
 SELECT ?,m.id,o.project_id,o.project_revision,o.series_approved_at,?,?,'running',?,?,? FROM hud_project_muxed_media m JOIN hud_project_original_audio o ON o.id=m.audio_id
 WHERE m.id=? AND m.sha256=? AND m.state='complete' AND ${gate(now)}`).bind(id,GRAPHICS_RECIPE,BRAND_SHA,leaseHash,expires,now,o.source_id,o.source_sha).run();
 if(put.meta?.changes!==1){const retry=await db.prepare(`UPDATE hud_project_graphics_media SET lease_sha256=?,expires_at=? WHERE id=? AND state='running' AND expires_at<=? AND brand_sha256=?
 AND EXISTS(SELECT 1 FROM hud_project_muxed_media m JOIN hud_project_original_audio o ON o.id=m.audio_id WHERE m.id=hud_project_graphics_media.source_id AND m.state='complete' AND ${gate(now)})`).bind(leaseHash,expires,id,now,BRAND_SHA).run();if(retry.meta?.changes!==1)return ret(200,{job:null});}
 return ret(200,{job:{job_id:id,lease_token:lease,expires_at:expires,recipe:GRAPHICS_RECIPE,brand_sha256:BRAND_SHA}});
}
export async function finishNativeGraphics(env,b,now){
 if(env?.ROVOR_VPS_PACKET_CAPACITY!==true||!keys(b,'job_id,lease_token,result')||!ID.test(b.job_id||'')||!SHA.test(b.lease_token||''))return fail(400,'graphics_result_invalid');
 if(b.result?.recipe===COMMERCIAL_RECIPE)return finishCommercial(env,b,now,{format:GRAPHICS_FORMAT,image:GRAPHICS_IMAGE,brand:BRAND_SHA,decode,posterBytes});
 const db=env.DB,r=b.result,old=await db.prepare('SELECT state,lease_sha256,expires_at FROM hud_project_graphics_media WHERE id=?').bind(b.job_id).first(),lease=await hash(b.lease_token);
 if(!old||old.lease_sha256!==lease)return fail(409,'graphics_lease_mismatch');
 if(['complete','failed'].includes(old.state))return ret(200,{accepted:true,state:old.state});
 if(old.state!=='running'||old.expires_at<now||r?.format!==GRAPHICS_FORMAT||r.job_id!==b.job_id||r.image!==GRAPHICS_IMAGE||r.recipe!==GRAPHICS_RECIPE||r.brand_sha256!==BRAND_SHA)return fail(409,'graphics_receipt_mismatch');
 let state='failed',error='graphics_unconfirmed',sha=null,bytes=null,content=null,psha=null,pbytes=null,poster=null;
 if(r.state==='complete'&&keys(r,'format,job_id,recipe,brand_sha256,image,state,sha256,bytes,content_b64,poster_sha256,poster_bytes,poster_b64')){const data=decode(r),p=posterBytes(r);if(!data||!p||await hash(data)!==r.sha256||await hash(p)!==r.poster_sha256)return fail(400,'graphics_output_invalid');state='complete';error=null;sha=r.sha256;bytes=r.bytes;content=r.content_b64;psha=r.poster_sha256;pbytes=r.poster_bytes;poster=r.poster_b64;}
 else if(r.state==='failed'&&keys(r,'format,job_id,recipe,brand_sha256,image,state,error'))error=['graphics_failed','graphics_unconfirmed','graphics_storage_cap','graphics_unavailable','nonce_conflict'].includes(r.error)?r.error:'graphics_unconfirmed';else return fail(400,'graphics_result_invalid');
 const saved=await db.prepare("UPDATE hud_project_graphics_media SET state=?,sha256=?,bytes=?,content_b64=?,poster_sha256=?,poster_bytes=?,poster_b64=?,error_code=?,finished_at=? WHERE id=? AND state='running' AND lease_sha256=?").bind(state,sha,bytes,content,psha,pbytes,poster,error,now,b.job_id,lease).run();
 return saved.meta?.changes===1?ret(200,{accepted:true,state}):fail(409,'graphics_result_unconfirmed');
}
// Private trusted writer imports an actual edited version of an exact saved
// studio clip. No fabricated inference, worker lease or owner approval receipt.
export async function saveGraphicsRevision(env,b,now){
 if(env?.ROVOR_VPS_PACKET_CAPACITY!==true||!keys(b,'source_id,source_sha256,sha256,bytes,content_b64,poster_sha256,poster_bytes,poster_b64')||
  !ID.test(b.source_id||'')||!SHA.test(b.source_sha256||'')||b.sha256===b.source_sha256)return fail(400,'graphics_revision_invalid');
 const db=env.DB,data=decode(b),poster=posterBytes(b);
 if(!data||!poster||await hash(data)!==b.sha256||await hash(poster)!==b.poster_sha256)return fail(400,'graphics_revision_bytes_invalid');
 const source=await db.prepare("SELECT id,sha256,bytes,content_b64 FROM hud_project_graphics_media WHERE id=? AND sha256=? AND state='complete'").bind(b.source_id,b.source_sha256).first();
 const original=source&&decode(source);if(!original||await hash(original)!==b.source_sha256)return fail(404,'graphics_revision_source_unverified');
 const id=(await hash(JSON.stringify(['studio-graphics-revision-v1',b.source_id,b.source_sha256,b.sha256]))).slice(0,32);
 const saved=await db.prepare(`INSERT OR IGNORE INTO hud_project_graphics_revisions(id,source_id,source_sha256,sha256,bytes,content_b64,poster_sha256,poster_bytes,poster_b64,saved_at)
  SELECT ?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
  AND EXISTS(SELECT 1 FROM hud_project_graphics_media g JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=g.series_approved_at AND z.expires_at>? WHERE g.id=? AND g.sha256=? AND g.state='complete')
  AND (SELECT COUNT(*) FROM hud_project_graphics_revisions WHERE source_id=?)<8`)
  .bind(id,b.source_id,b.source_sha256,b.sha256,b.bytes,b.content_b64,b.poster_sha256,b.poster_bytes,b.poster_b64,now,now,b.source_id,b.source_sha256,b.source_id).run();
 const row=await db.prepare('SELECT source_id,source_sha256,sha256,bytes,poster_sha256 FROM hud_project_graphics_revisions WHERE id=?').bind(id).first();
 if(!row||row.source_id!==b.source_id||row.source_sha256!==b.source_sha256||row.sha256!==b.sha256||row.bytes!==b.bytes||row.poster_sha256!==b.poster_sha256)return fail(409,'graphics_revision_unconfirmed');
 return ret(saved.meta?.changes===1?201:200,{id,sha256:b.sha256,bytes:b.bytes,source_id:b.source_id,preview:'/api/hud/tools/media-preview/'+id+'/'+b.sha256,duplicate:saved.meta?.changes!==1});
}
export async function nativeMediaFile(db,id,sha,preview=false,range=null,poster=false){
 if(!ID.test(id||'')||!SHA.test(sha||''))return null;
 let r=await db.prepare("SELECT m.bytes,m.sha256,m.content_b64,o.source_id,o.source_sha256 FROM hud_project_muxed_media m JOIN hud_project_original_audio o ON o.id=m.audio_id WHERE m.id=? AND m.sha256=? AND m.state='complete'").bind(id,sha).first();const graphics=!r;if(graphics)r=await db.prepare("SELECT bytes,sha256,content_b64,poster_bytes,poster_sha256,poster_b64 FROM hud_project_graphics_media WHERE id=? AND sha256=? AND state='complete'").bind(id,sha).first();let revision=false;if(!r){r=await db.prepare('SELECT bytes,sha256,content_b64,poster_bytes,poster_sha256,poster_b64 FROM hud_project_graphics_revisions WHERE id=? AND sha256=?').bind(id,sha).first();revision=!!r;}let commercial=false;if(!r){r=await commercialMediaRow(db,id,sha);commercial=!!r;}if(!r)return null;const data=decode(r);if(!data||await hash(data)!==sha)return null;
 if(poster){if(range!==null||!preview)return null;if(!graphics)return terminalPreviewFile(db,r.source_id,r.source_sha256,null,true);const p=posterBytes(r);return p&&await hash(p)===r.poster_sha256?new Response(p,{headers:{'Content-Type':'image/png','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Vary':'Authorization, Cookie'}}):null;}
 const h={'Content-Type':'video/mp4','Content-Disposition':(preview?'inline':'attachment')+'; filename="'+(commercial?'rovor-digital-commercial.mp4':revision?'rovor-studio-motion-revision.mp4':graphics?'rovor-studio-motion-ident.mp4':'rovor-product-motion-with-sound.mp4')+'"','Cache-Control':'private, no-store','Vary':'Authorization, Cookie','Accept-Ranges':'bytes','X-ROVOR-Artifact-SHA256':sha,'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; media-src 'self'; frame-ancestors 'self'",'X-Robots-Tag':'noindex, nofollow, noarchive'};
 if(range){const m=/^bytes=(\d*)-(\d*)$/.exec(range);let start=m?.[1]?Number(m[1]):m?.[2]?Math.max(0,data.length-Number(m[2])):NaN,end=m?.[1]&&m?.[2]?Math.min(data.length-1,Number(m[2])):data.length-1;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<start||start>=data.length)return new Response(null,{status:416,headers:{...h,'Content-Range':'bytes */'+data.length}});
 return new Response(data.subarray(start,end+1),{status:206,headers:{...h,'Content-Length':String(end-start+1),'Content-Range':'bytes '+start+'-'+end+'/'+data.length}});}
 return new Response(data,{headers:{...h,'Content-Length':String(data.length)}});
}
