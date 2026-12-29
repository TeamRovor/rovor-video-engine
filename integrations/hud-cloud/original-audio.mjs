// One genuine original soundtrack derived from the accepted creative terminal
// work. No imported sounds, model call, provider spend, external publication,
// arbitrary source or second scheduler. The bounded synthesis runs only on
// the existing VPS authority.
import {terminalPreviewFile} from './terminal-preview.mjs';
export const ORIGINAL_AUDIO_PROJECT='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1';
export const ORIGINAL_AUDIO_TITLE='Original soundtrack for Blender product motion';
const RECIPE='original-product-motion-score-v1',ID=/^[a-f0-9]{32}$/,SHA=/^[a-f0-9]{64}$/,COMMIT=/^[a-f0-9]{40}$/;
const RATE=44100,FRAMES=110250,CHANNELS=2,DATA=FRAMES*CHANNELS*2;
export const ORIGINAL_AUDIO_BYTES=44+DATA;
const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',typeof data==='string'?new TextEncoder().encode(data):data)),x=>x.toString(16).padStart(2,'0')).join('');
const ascii=(bytes,pos,str)=>{for(let i=0;i<str.length;i++)bytes[pos+i]=str.charCodeAt(i);};
const base64=bytes=>{let raw='';for(let at=0;at<bytes.length;at+=8192)raw+=String.fromCharCode(...bytes.subarray(at,at+8192));return btoa(raw);};
const eligible=now=>`FROM hud_public_terminal_tasks_v4 t
 JOIN hud_blender_motion_profiles m ON m.id=t.id
 JOIN hud_public_terminal_archives_v4 a ON a.task_id=t.id AND a.artifact_id=t.artifact_id AND a.bytes=t.artifact_bytes AND a.sha256=substr(t.artifact_digest,8) AND a.state='saved'
 JOIN hud_project_terminal_links_v4 l ON l.task_id=t.id AND l.sha256=a.sha256 AND l.project_id='${ORIGINAL_AUDIO_PROJECT}'
 JOIN hud_project_revisions p ON p.id=l.project_id AND p.revision=l.project_revision AND p.stage='active'
 JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at<=${now} AND z.expires_at>${now}
 WHERE t.operation='blender_studio_scene' AND t.state='complete' AND t.run_id>0 AND t.artifact_id>0 AND t.artifact_bytes BETWEEN 10001 AND 2097152
 AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id)
 AND a.saved_at BETWEEN 1 AND ${now}
 AND (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
 AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ${now-120000} AND ${now})
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 WHERE state IN ('dispatching','submitted','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_pending_typed_work WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_direct_source_requests WHERE state='waiting')`;
const sameSource=" AND t.id=? AND a.sha256=? AND p.revision=? AND z.approved_at=?";
const note=n=>440*2**((n-69)/12),tau=2*Math.PI;
// Entirely original, short synth underscore plus a single motion accent.
// Fixed oscillator/envelope recipe; digest-derived key only distinguishes
// verified source editions, never transcribes or fetches existing music.
export function renderOriginalAudio(sourceSha){
 if(!SHA.test(sourceSha||''))return null;
 const bytes=new Uint8Array(ORIGINAL_AUDIO_BYTES),v=new DataView(bytes.buffer);
 ascii(bytes,0,'RIFF');v.setUint32(4,bytes.length-8,true);ascii(bytes,8,'WAVE');ascii(bytes,12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,CHANNELS,true);v.setUint32(24,RATE,true);v.setUint32(28,RATE*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);ascii(bytes,36,'data');v.setUint32(40,DATA,true);
 const transpose=[0,2,-2,3,-3][parseInt(sourceSha.slice(0,4),16)%5];
 const chords=[[50,57,61,64],[47,54,57,62]].map(row=>row.map(n=>note(n+transpose)));
 const melody=[69,66,74,71,76,73].map(n=>note(n+transpose));
 let phase=0;
 for(let i=0;i<FRAMES;i++){
  const t=i/RATE,b=t<1.25?0:1,u=t-b*1.25,fade=Math.min(t/.12,1,Math.max(0,2.5-t)/.19),edge=Math.min(u/.20,1,Math.max(0,1.25-u)/.24);
  let base=0,wide=0;for(const f of chords[b]){base+=Math.sin(tau*f*t);wide+=Math.sin(tau*f*1.002*t);}
  const step=Math.min(5,Math.floor(t/.42)),q=t-step*.42,f=melody[step],e=Math.min(q/.009,1)*Math.exp(-q/.19);
  const pluck=(Math.sin(tau*f*q)+.20*Math.sin(tau*2*f*q)*Math.exp(-q/.07))*e*.105;
  const bass=Math.sin(tau*chords[b][0]*.5*t)*Math.exp(-u/.55)*.09;
  phase+=tau*(180+300*Math.min(t,1.1)/1.1)/RATE;
  const whoosh=t>.28&&t<1.1?Math.sin(phase)*.026*Math.sin(Math.PI*(t-.28)/.82):0;
  const left=(base*.034*edge+wide*.011*edge+pluck*(step%2?.78:1.15)+bass+whoosh)*fade;
  const right=(base*.034*edge-wide*.011*edge+pluck*(step%2?1.15:.78)+bass+whoosh*.85)*fade;
  v.setInt16(44+i*4,Math.round(Math.max(-.9,Math.min(.9,left))*32767),true);v.setInt16(46+i*4,Math.round(Math.max(-.9,Math.min(.9,right))*32767),true);
 }
 return bytes;
}
function validWave(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length!==ORIGINAL_AUDIO_BYTES)return false;
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),a=(i,n)=>String.fromCharCode(...bytes.subarray(i,i+n));
 return a(0,4)==='RIFF'&&v.getUint32(4,true)===bytes.length-8&&a(8,4)==='WAVE'&&a(12,4)==='fmt '&&v.getUint32(16,true)===16&&v.getUint16(20,true)===1&&v.getUint16(22,true)===2&&v.getUint32(24,true)===RATE&&v.getUint32(28,true)===RATE*4&&v.getUint16(32,true)===4&&v.getUint16(34,true)===16&&a(36,4)==='data'&&v.getUint32(40,true)===DATA;
}
export async function maintainOriginalAudio(env,now=Date.now()){
 const db=env?.DB;if(!db||env.ROVOR_VPS_PACKET_CAPACITY!==true||!Number.isSafeInteger(now)||now<=0||!COMMIT.test(env.ROVOR_HUD_RELEASE_SHA||''))return {state:'unavailable',saved:false};
 // No new inference, and no repeated generation. Only the known completed
 // original silent animation in this active creative project qualifies.
 const row=await db.prepare(`SELECT t.id,t.commit_sha,a.sha256,p.revision,z.approved_at ${eligible(now)}
 AND NOT EXISTS(SELECT 1 FROM hud_project_original_audio o WHERE o.recipe_version=? AND o.source_id=t.id AND o.source_sha256=a.sha256) LIMIT 1`).bind(RECIPE).first();
 if(!row||!ID.test(row.id||'')||!SHA.test(row.sha256||'')||!COMMIT.test(row.commit_sha||''))return {state:'waiting',saved:false};
 const video=await terminalPreviewFile(db,row.id,row.sha256);if(!video||video.headers.get('Content-Type')!=='video/mp4'||video.headers.get('X-ROVOR-Artifact-SHA256')!==row.sha256)return {state:'source_unverified',saved:false};
 await video.body?.cancel().catch(()=>{});
 const bytes=renderOriginalAudio(row.sha256);if(!validWave(bytes))return {state:'render_unconfirmed',saved:false};
 const sha=await digest(bytes),id=(await digest(JSON.stringify([RECIPE,row.id,row.sha256]))).slice(0,32);
 const saved=await db.prepare(`INSERT OR IGNORE INTO hud_project_original_audio(id,project_id,project_revision,series_approved_at,source_id,source_sha256,recipe_version,source_commit,title,content_b64,sha256,bytes,saved_at)
 SELECT ?,p.id,p.revision,z.approved_at,t.id,a.sha256,?,?,?,?,?,?,? ${eligible(now)} ${sameSource}`)
 .bind(id,RECIPE,env.ROVOR_HUD_RELEASE_SHA,ORIGINAL_AUDIO_TITLE,base64(bytes),sha,bytes.length,now,row.id,row.sha256,row.revision,row.approved_at).run();
 return {state:saved.meta?.changes===1?'saved':'unchanged',saved:saved.meta?.changes===1};
}
export async function originalAudioFile(db,id,sha,preview=false){
 try{
  if(!ID.test(id||'')||!SHA.test(sha||''))return null;
  const row=await db.prepare('SELECT source_id,source_sha256,recipe_version,content_b64,bytes,sha256 FROM hud_project_original_audio WHERE id=? AND sha256=?').bind(id,sha).first();
  if(!row||row.recipe_version!==RECIPE||row.bytes!==ORIGINAL_AUDIO_BYTES||!ID.test(row.source_id||'')||!SHA.test(row.source_sha256||'')||typeof row.content_b64!=='string'||row.content_b64.length!==4*Math.ceil(ORIGINAL_AUDIO_BYTES/3))return null;
  if((await digest(JSON.stringify([RECIPE,row.source_id,row.source_sha256]))).slice(0,32)!==id)return null;
  const bytes=Uint8Array.from(atob(row.content_b64),x=>x.charCodeAt(0));if(!validWave(bytes)||await digest(bytes)!==sha)return null;
  return new Response(bytes,{headers:{'Content-Type':'audio/wav','Content-Length':String(bytes.length),'Content-Disposition':(preview?'inline':'attachment')+'; filename="rovor-original-product-soundtrack.wav"','X-ROVOR-Artifact-SHA256':sha,'Cache-Control':'private, no-store','Vary':'Authorization, Cookie','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; media-src 'self'; script-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'",'Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive'}});
 }catch{return null;}
}
