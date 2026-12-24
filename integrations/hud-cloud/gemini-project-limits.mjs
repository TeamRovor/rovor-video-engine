// The existing no-billing Gemini binding scopes quota metadata to the same
// project and connection used by the VPS. Effective ceilings are not usage,
// remaining quota, or independent permission to run another model.
import {googleServiceToken,readGoogleGeminiQuota} from './gemini-cloud-monitoring.mjs';
import {geminiConfigured,GEMINI_MODEL} from './hosted-gemini-free.mjs';
const SOURCE='google_service_usage_bound_project_limits';
const metrics=new Map([
 ['generativelanguage.googleapis.com/generate_content_free_tier_requests','requests'],
 ['generativelanguage.googleapis.com/generate_content_free_tier_input_token_count','input_tokens']
]);
const safeLocation=/^[A-Za-z0-9_-]{1,80}$/;
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const status=(state,observed_at=null,limits=[])=>({source:SOURCE,state,observed_at,limits});
const STATES=new Set(['verified_limits','no_exact_limits','binding_unverified','permission_denied','metadata_unavailable','project_mismatch','response_unavailable','stopped','not_checked']);
const validInteger=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e9;
const STAGES=new Set(['binding','metadata_token','key_lookup','project_identity','service_usage','postcheck']);
const MONITOR_STATES=new Set(['sampled_project_quota','no_paired_current_samples','permission_denied','authentication_failed','not_configured','oversized_response','metric_page_incomplete','invalid_metric_response','unavailable']);
function monitoringRows(rows,model,now){
 if(!Array.isArray(rows)||rows.length>40)return [];
 const found=new Map();
 for(const q of rows){
  if(q?.model!==model||q.source!=='google_cloud_monitoring_free_tier_project_metrics'||q.scope!=='google_project_sample'||q.reset_at!==null||
   !['requests','input_tokens'].includes(q.unit)||typeof q.limit_name!=='string'||!/^[A-Za-z0-9._:/-]{1,150}$/.test(q.limit_name)||
   typeof q.location!=='string'||!safeLocation.test(q.location)||!validInteger(q.limit)||!q.limit||!validInteger(q.sampled_usage)||q.sampled_usage>q.limit||
   ![q.sample_started_at,q.sample_ended_at,q.limit_observed_at].every(t=>Number.isSafeInteger(t)&&t>0&&t<=now+10000)||
   q.sample_started_at>=q.sample_ended_at||q.sample_ended_at-q.sample_started_at>3600000||now-q.sample_ended_at>900000||now-q.limit_observed_at>900000)continue;
  const key=JSON.stringify([q.unit,q.limit_name,q.location]);if(found.has(key)){found.set(key,null);continue;}
  const {unit,limit_name,location,limit,sampled_usage,sample_started_at,sample_ended_at,limit_observed_at,source,scope,reset_at}=q;
  found.set(key,{model,unit,limit_name,location,limit,sampled_usage,sample_started_at,sample_ended_at,limit_observed_at,source,scope,reset_at});
 }
 return [...found.values()].filter(Boolean).slice(0,12);
}
function monitorSummary(m,model,now){
 if(!m||!MONITOR_STATES.has(m.state))return null;
 const rows=m.state==='sampled_project_quota'?monitoringRows(m.rows,model,now):[];
 return {source:'google_cloud_monitoring_free_tier_project_metrics',state:m.state==='sampled_project_quota'&&!rows.length?'no_paired_current_samples':m.state,rows};
}
function windowFor(unit){
 if(typeof unit!=='string')return null;
 const [one,period,...scope]=unit.split('/');
 if(one!=='1'||!['min','d','day'].includes(period)||scope.length<2||scope.length>3||new Set(scope).size!==scope.length||
    !scope.includes('{project}')||!scope.includes('{model}')||scope.some(x=>!['{project}','{model}','{location}','{region}'].includes(x)))return null;
 const geo=scope.includes('{location}')?'location':scope.includes('{region}')?'region':null;
 return {window:period==='min'?'minute':'day',geo};
}
// Only model-dimension buckets for the exact bound model. Never inherit a
// default, unlimited bucket, a different model, or aggregate across regions.
export function boundGeminiLimitRows(documents,model){
 if(!Array.isArray(documents)||documents.length>2||typeof model!=='string')return [];
 const found=new Map();
 for(const doc of documents){
  const kind=metrics.get(doc?.metric);
  if(!kind||!Array.isArray(doc.consumerQuotaLimits)||doc.consumerQuotaLimits.length>40)continue;
  for(const l of doc.consumerQuotaLimits){
   const w=windowFor(l?.unit);
   if(!w||l.metric!==doc.metric||!Array.isArray(l.quotaBuckets)||l.quotaBuckets.length>200)continue;
   for(const b of l.quotaBuckets){
    const d=b?.dimensions;
    if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).sort().join(',')!==(w.geo?[w.geo,'model'].sort().join(','):'model')||
       typeof d.model!=='string'||d.model.replace(/^models\//,'')!==model||w.geo&&(typeof d[w.geo]!=='string'||!safeLocation.test(d[w.geo]))||
       typeof b.effectiveLimit!=='string'||!/^(0|[1-9][0-9]{0,9})$/.test(b.effectiveLimit)||!validInteger(Number(b.effectiveLimit)))continue;
    const location=w.geo?d[w.geo]:null,key=JSON.stringify([kind,w.window,w.geo,location]);
    if(found.has(key)){found.set(key,null);continue;}
    found.set(key,{model,unit:kind,window:w.window,location,location_dimension:w.geo,limit:Number(b.effectiveLimit)});
   }
  }
 }
 return [...found.values()].filter(Boolean).slice(0,12);
}
async function read(send,url,token){
 const r=await send(url,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+token,Accept:'application/json'}});
 if(r.status!==200||r.redirected===true){await r.body?.cancel();throw Error(r.status===401||r.status===403?'permission_denied':'response_unavailable');}
 const length=Number(r.headers.get('content-length'));if(Number.isFinite(length)&&length>262144){await r.body?.cancel();throw Error('response_unavailable');}
 const raw=await r.text();if(raw.length>262144)throw Error('response_unavailable');return JSON.parse(raw);
}
// This is metadata-only, not the 90-second inference admission. During
// idle, re-verify the exact Google key's project via LookupKey instead of
// arming a workforce demand lease or extending its inference proof.
async function quotaIdentity(env,now){
 if(!geminiConfigured(env))return null;
 try{
  const row=await env.DB.prepare('SELECT connection_id,marker,project_sha256,verified_at FROM hud_hosted_gemini_binding WHERE id=1').first();
  if(!row||!/^[A-Za-z0-9_-]{1,128}$/.test(row.connection_id)||!/^[a-f0-9]{64}$/.test(row.project_sha256)||row.marker!==await sha(env.GEMINI_API_KEY.slice(0,8)+'****'+env.GEMINI_API_KEY.slice(-4))||
   !Number.isSafeInteger(row.verified_at)||row.verified_at<=0||row.verified_at>now)return null;
  return {actual_model:GEMINI_MODEL,connection_id:row.connection_id,connection_key_marker_sha256:row.marker,project_sha256:row.project_sha256};
 }catch{return null;}
}
export async function readBoundGeminiLimits(env,now=Date.now(),send=fetch,tokenProvider=googleServiceToken,clock=Date.now){
 const gate=await env.DB.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').first();
 if(gate?.enabled!==1)return status('stopped',now);
 const bound=await quotaIdentity(env,now);
 if(!bound)return status('binding_unverified',now);
 const project=env.GEMINI_MONITOR_PROJECT;let stage='metadata_token';
 try{
  let token;try{token=await tokenProvider(env,send,now,'https://www.googleapis.com/auth/cloud-platform.read-only');}catch{return {...status('metadata_unavailable',now),stage};}
  if(typeof token!=='string'||token.length<20)return {...status('metadata_unavailable',now),stage};
  stage='key_lookup';
  const lookup=await read(send,'https://apikeys.googleapis.com/v2/keys:lookupKey?'+new URLSearchParams({keyString:env.GEMINI_API_KEY}),token);
  const number=/^projects\/([1-9][0-9]{4,19})\/locations\/global$/.exec(lookup?.parent||'')?.[1];
  if(!number||typeof lookup?.name!=='string'||!lookup.name.startsWith(lookup.parent+'/keys/')||!/^[A-Za-z0-9_-]{1,128}$/.test(lookup.name.slice((lookup.parent+'/keys/').length)))return {...status('project_mismatch',now),stage};
  stage='project_identity';
  const identity=await read(send,'https://cloudresourcemanager.googleapis.com/v3/projects/'+number,token);
  if(identity?.name!=='projects/'+number||identity.projectId!==project||identity.state!=='ACTIVE'||await sha(project+'\n'+number)!==bound.project_sha256)return {...status('project_mismatch',now),stage};
  if((await env.DB.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').first())?.enabled!==1)return status('stopped',now);
  stage='service_usage';
  const root='https://serviceusage.googleapis.com/v1beta1/projects/'+number+'/services/generativelanguage.googleapis.com/consumerQuotaMetrics/';
  const reads=await Promise.allSettled([...metrics.keys()].map(metric=>read(send,root+encodeURIComponent(metric)+'?view=FULL',token).then(doc=>{
   if(doc?.metric!==metric)throw Error('response_unavailable');return doc;
  })));
  const docs=reads.filter(r=>r.status==='fulfilled').map(r=>r.value);
  const limits=boundGeminiLimitRows(docs,bound.actual_model);
  const denied=reads.some(r=>r.status==='rejected'&&r.reason?.message==='permission_denied');
  const state=limits.length?'verified_limits':denied?'permission_denied':docs.length?'no_exact_limits':'response_unavailable';
  let monitoring=null;
  // When the effective-limit service refuses quota reads, the already
  // authorized Monitoring scope is an independent sample-only source. Do
  // not attempt it when the key/project binding itself is unverified.
  if(!limits.length&&denied){
   if((await env.DB.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').first())?.enabled!==1)return status('stopped',now);
   const observed=await readGoogleGeminiQuota(env,{now,fetcher:send,tokenProvider:(e,f,t)=>tokenProvider(e,f,t,'https://www.googleapis.com/auth/monitoring.read')});
   const rows=observed.project===project?monitoringRows(observed.models,bound.actual_model,now):[];
   const ms=MONITOR_STATES.has(observed.status)?observed.status:'unavailable';
   monitoring=monitorSummary({state:ms,rows},bound.actual_model,now);
  }
  const after=await quotaIdentity(env,clock());
  const open=await env.DB.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').first();
  if(open?.enabled!==1)return status('stopped',now);
  if(!after||after.project_sha256!==bound.project_sha256||after.connection_id!==bound.connection_id||after.connection_key_marker_sha256!==bound.connection_key_marker_sha256)return status('binding_unverified',now);
  return {...status(state,now,limits),...(state!=='verified_limits'?{stage}:{}),...(monitoring?{monitoring}:{}),project_sha256:bound.project_sha256,connection_id:bound.connection_id,connection_key_marker_sha256:bound.connection_key_marker_sha256};
 }catch(e){return {...status(STATES.has(e?.message)?e.message:'response_unavailable',now),stage};}
}
export async function publicBoundGeminiLimits(env,stored,now=Date.now()){
 if(!stored||stored.source!==SOURCE||!STATES.has(stored.state)||!Number.isSafeInteger(stored.observed_at)||stored.observed_at<=0||stored.observed_at>now||now-stored.observed_at>3600000)return status('not_checked');
 if(stored.state!=='verified_limits'&&!stored.monitoring)return {...status(stored.state,stored.observed_at),...(STAGES.has(stored.stage)?{stage:stored.stage}:{})};
 const bound=await quotaIdentity(env,now);
 if(!bound||stored.project_sha256!==bound.project_sha256||stored.connection_id!==bound.connection_id||stored.connection_key_marker_sha256!==bound.connection_key_marker_sha256)return status('binding_unverified',stored.observed_at);
 if(stored.state!=='verified_limits')return {...status(stored.state,stored.observed_at),...(STAGES.has(stored.stage)?{stage:stored.stage}:{}),monitoring:monitorSummary(stored.monitoring,bound.actual_model,now)};
 if(!Array.isArray(stored.limits)||stored.limits.length<1||stored.limits.length>12||stored.limits.some(q=>q?.model!==bound.actual_model||!['requests','input_tokens'].includes(q.unit)||!['minute','day'].includes(q.window)||
  !validInteger(q.limit)||!(q.location===null&&q.location_dimension===null||typeof q.location==='string'&&safeLocation.test(q.location)&&['location','region'].includes(q.location_dimension))))return status('response_unavailable',stored.observed_at);
 if(new Set(stored.limits.map(q=>JSON.stringify([q.unit,q.window,q.location_dimension,q.location]))).size!==stored.limits.length)return status('response_unavailable',stored.observed_at);
 return status('verified_limits',stored.observed_at,stored.limits.map(({model,unit,window,location,location_dimension,limit})=>({model,unit,window,location,location_dimension,limit})));
}
