import {makeRuntimeSampler} from './hosted-runtime-sample.mjs';
// One private Railway replica. Static restricted key only. Never mint or rotate credentials.
import {hostedCounts} from './omniroute-door.mjs';
import {runTool} from './storage-router.mjs';
const combo=r=>['nvidia','cohere','mistral','sambanova'].includes(r.provider)?'rovor-rnd-free':'rovor-prod-free';
import {pathToFileURL} from 'node:url';
import {readHostedRateLimit} from './hosted-rate-limit.mjs';
const HUD='https://rovor-hud-telemetry.rovordigital.workers.dev';
// Existing deployed service-specific private host; never fall back to a public gateway.
const OMNI='http://omniroute.railway.internal:20128';
const PREFIX='/api/hud/workforce/hosted/';
const SCOPED_PREFIX='/api/hud/hosted-worker/';
const SCOPED_OPS=new Set(['policy','claim','authorize','retry','result','heartbeat','sample','draft-pr']);
const ID=/^[A-Za-z0-9][A-Za-z0-9._:/+@-]{0,199}$/;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JOB=/^[a-z0-9][a-z0-9-]{0,149}$/;
const CONNECTION=/^[A-Za-z0-9_-]{1,128}$/;
const TOKEN=/^[a-f0-9]{64}$/;
const PROVIDERS=new Set(['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova']);
const count=x=>Number.isSafeInteger(x)&&x>=0;
const secret=s=>typeof s==='string'&&s.length>=32&&s.length<=2048&&/^[!-~]+$/.test(s);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const failure=error=>({state:'failed',error});
const SYSTEM='You are Ask ROVOR, a conversational model without tools or background authority. Never claim to execute external actions, change GitHub, or know unavailable telemetry.';
export function readConfig(env) {
 const u=new URL(env.PRIVATE_HUD_ORIGIN||HUD);
 if(u.origin!==HUD||u.pathname!=='/'||u.search||u.hash||u.username||u.password)throw Error('invalid_hud_origin');
 if(env.ROVOR_AUTO_BOOTSTRAP==='1')throw Error('static_restricted_key_required');
 if(!secret(env.OMNIROUTE_MANAGEMENT_PASSWORD))throw Error('native_management_reference_required');
 if(!['0','1',undefined].includes(env.ROVOR_SCOPED_WRITER))throw Error('invalid_scoped_writer_setting');
 const scoped=env.ROVOR_SCOPED_WRITER==='1',consoleOrigin=env.WORKER_CONSOLE_ORIGIN||'';
 // Existing registered companion authentication is narrower than the general
 // HUD writer. Static inference key is still required; this never mints keys.
 if(scoped&&(!TOKEN.test(env.WORKER_CONSOLE_SECRET||'')||
    !/^https:\/\/[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.up\.railway\.app$/.test(consoleOrigin)))throw Error('private_console_reference_required');
 const writer=scoped?env.WORKER_CONSOLE_SECRET:env.HUD_WRITER_TOKEN;
 if(!secret(writer)||!secret(env.OMNIROUTE_API_KEY)||new Set([writer,env.OMNIROUTE_API_KEY,env.OMNIROUTE_MANAGEMENT_PASSWORD]).size!==3)throw Error('distinct_private_tokens_required');
 const poll=Number(env.POLL_INTERVAL_MS||10000);
 if(!Number.isInteger(poll)||poll<10000||poll>30000)throw Error('invalid_poll_interval');
 if(!CONNECTION.test(env.OMNIROUTE_API_KEY_ID||''))throw Error('restricted_key_id_required');
 const usePolicy=!env.ALLOWED_ROUTES||env.ALLOWED_ROUTES==='policy';
 const routes=usePolicy?[]:(env.ALLOWED_ROUTES||'').split(',').map(s=>s.trim()).filter(Boolean);
 if(!usePolicy&&(!routes.length||routes.length>100||new Set(routes).size!==routes.length||routes.some(r=>!ID.test(r)||!PROVIDERS.has(r.split('/')[0])||!r.includes('/')||/(?:^|\/)auto(?:\/|$)/i.test(r))))throw Error('exact_allowed_routes_required');
 if(!['0','1',undefined].includes(env.AUTO_FALLBACK))throw Error('invalid_fallback_setting');
 return {hud:u.origin,writer,scoped,consoleOrigin,key:env.OMNIROUTE_API_KEY,password:env.OMNIROUTE_MANAGEMENT_PASSWORD,keyId:env.OMNIROUTE_API_KEY_ID,poll,routes:new Set(routes),usePolicy,rotate:env.AUTO_FALLBACK!=='0',env};
}
async function json(r,max=1024*1024){
 if(!r.body)throw Error('empty_response');
 const reader=r.body.getReader(),chunks=[];let size=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>max)throw Error('oversized_response');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(size);let pos=0;for(const c of chunks){bytes.set(c,pos);pos+=c.byteLength;}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
// The unauthenticated exact public pricing endpoint is metadata, not
// inference or a quota API. Base provider slugs can match additional variants;
// reject that ambiguity and any non-zero pricing field before dispatch.
export async function verifyOpenRouterEndpoint(route,send=fetch){
 const model=route?.actual_model,tag=route?.openrouter_upstream_tag;
 const match=/^([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+:free)$/.exec(model||'');
 if(route?.provider!=='openrouter'||!match||route.route!=='openrouter/'+model||
    !/^[a-z0-9-]+(?:\/[a-z0-9-]+){0,3}$/.test(tag||''))return false;
 try{
  const r=await send('https://openrouter.ai/api/v1/models/'+encodeURIComponent(match[1])+'/'+encodeURIComponent(match[2])+'/endpoints',
   {method:'GET',redirect:'manual',signal:AbortSignal.timeout(10000),headers:{Accept:'application/json'}});
  if(!r.ok||r.redirected){await r.body?.cancel();return false;}
  const d=(await json(r,100000))?.data;
  if(d?.id!==model||!Array.isArray(d.endpoints))return false;
  const matches=d.endpoints.filter(e=>typeof e?.tag==='string'&&(e.tag===tag||e.tag.startsWith(tag+'/')));
  if(matches.length!==1)return false;
  const e=matches[0],p=e.pricing;
  return e.tag===tag&&e.model_id===model&&e.status===0&&p&&p.prompt==='0'&&p.completion==='0'&&
   Object.entries(p).every(([k,v])=>k==='discount'?v===0:(typeof v==='string'||typeof v==='number')&&/^0(?:\.0+)?$/.test(String(v)));
 }catch{return false;}
}
export function validatedRequest(job){
 if(!job||!UUID.test(job.id||'')||!ID.test(job.model||'')||job.request?.model!==job.model)return null;
 const q=job.request;
 if(q.repo_file!==undefined||q.context===true)return {error:'repo_context_unavailable'};
 if(!Array.isArray(q.messages)||!q.messages.length||q.messages.length>30||q.messages.at(-1)?.role!=='user')return null;
 let chars=0;const messages=[];
 for(const m of q.messages){if(!['user','assistant'].includes(m?.role)||typeof m.content!=='string'||!m.content.trim()||m.content.length>6000)return null;chars+=m.content.length;if(chars>40000)return null;messages.push({role:m.role,content:m.content});}
 return {model:job.model,messages:[{role:'system',content:SYSTEM},...messages],stream:false,max_tokens:1024};
}
const numericHeader=(h,name)=>{const s=h.get(name);return /^[1-9][0-9]{0,10}$/.test(s||'')?Number(s):null;};
export function completionReceipt(doc,headers,route){
 const input=numericHeader(headers,'X-OmniRoute-Tokens-In'),output=numericHeader(headers,'X-OmniRoute-Tokens-Out');
 const text=doc?.choices?.[0]?.message?.content,requestId=headers.get('X-OmniRoute-Request-Id');
 if(headers.get('X-OmniRoute-Provider')!==route.provider||headers.get('X-OmniRoute-Model')!==route.actual_model||
  doc?.model!==route.actual_model||!input||!output||doc.usage?.prompt_tokens!==input||doc.usage?.completion_tokens!==output||
  headers.get('X-OmniRoute-Response-Cost')!=='0.0000000000'||headers.get('X-OmniRoute-Cache-Hit')==='true'||headers.get('X-OmniRoute-Cache')==='HIT'||
  Number(headers.get('X-OmniRoute-Fallback-Attempts')||'0')!==0||!requestId||! /^[A-Za-z0-9._:-]{1,160}$/.test(requestId)||
  typeof text!=='string'||!text.trim())return failure('invalid_receipt');
 if(text.length>12000)return failure('response_too_large');
 return {state:'complete',output:text,provider:route.provider,requested_model:route.route,actual_model:route.actual_model,tokens_input:input,tokens_output:output,cost_usd:0,request_id:requestId};
}
export function createWorker(config,{send=fetch,clock=Date.now,log=()=>{},sampleRuntime=makeRuntimeSampler()}={}){
 let routes=new Map(),lastRefresh=0,cookie='',cookieAt=0,rotation=0,busy=false,heldUntil=0,demandIdle=false;
 const cooldown=new Map();let runtimeRecordedAt=null;
 const safeLog=(event,num)=>log({event,...(count(num)?{count:num}:{})});
 const hud=(path,body)=>{
  let target=path;
  if(config.scoped){
   const op=path.startsWith(PREFIX)?path.slice(PREFIX.length):'';
   if(!SCOPED_OPS.has(op))throw Error('scoped_writer_operation_denied');
   target=SCOPED_PREFIX+op;
  }
  return send(config.hud+target,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+config.writer,
   'Content-Type':'application/json',...(config.scoped?{'X-ROVOR-Console-Origin':config.consoleOrigin}:{})},body:JSON.stringify(body)});
 };
 async function rpc(path,body){
  const response=await hud(path,body);
  if(!response.ok){await response.body?.cancel();throw Error('hud_'+response.status);}
  return json(response,512*1024);
 }
 const native=(path,body,extra={},timeout=10000)=>send(OMNI+path,{method:body===undefined?'GET':'POST',redirect:'error',signal:AbortSignal.timeout(timeout),headers:{Authorization:'Bearer '+config.key,Accept:'application/json',...(body===undefined?{}:{'Content-Type':'application/json'}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});
 async function management(path,method='GET',body){
  const origin=config.scoped?config.consoleOrigin:OMNI,forward=config.scoped?{'X-Forwarded-Proto':'https','X-Forwarded-Host':new URL(origin).host}:{};
  if(!cookie||clock()-cookieAt>600000){
   const login=await send(OMNI+'/api/auth/login',{method:'POST',redirect:'manual',signal:AbortSignal.timeout(15000),headers:{'Content-Type':'application/json',Origin:origin,...forward},body:JSON.stringify({password:config.password})});
   cookie=login.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');await login.body?.cancel();
   if(login.status!==200||!cookie.includes('auth_token=')){cookie='';throw Error('native_login_'+login.status);}
   cookieAt=clock();
  }
  const r=await send(OMNI+path,{method,redirect:'error',signal:AbortSignal.timeout(12000),headers:{Cookie:cookie,Accept:'application/json',...forward,...(method!=='GET'?{Origin:origin,'Content-Type':'application/json'}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(!r.ok){await r.body?.cancel();if(r.status===401||r.status===403)cookie='';const op=path.startsWith('/api/keys')?'keys':path.startsWith('/api/models/catalog')?'catalog':path==='/api/providers'?'providers':'read';throw Error('native_'+op+'_'+r.status);}
  return json(r,8*1024*1024);
 }
 const sha=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,'0')).join('');
 async function boundConnection(route,connections=null){
  const rows=connections??(await management('/api/providers')).connections;
  const c=rows?.find(c=>c.id===route.connection_id&&c.provider===route.provider&&c.isActive!==false);
  // Masked marker only, refuse raw credential disclosure. A changed key must be
  // re-admitted once; the quota refresh itself never requires manual edits.
  return typeof c?.apiKey==='string'&&c.apiKey.includes('****')&&await sha(c.apiKey)===route.connection_key_marker_sha256;
 }
 async function keyPolicy(policy,exact=false){
  const k=await management('/api/keys/'+encodeURIComponent(config.keyId));
  const models=new Set(policy.flatMap(r=>[r.route,combo(r)])),connections=new Set(policy.map(r=>r.connection_id));
  return k?.key===config.key.slice(0,8)+'****'+config.key.slice(-4)&&k.isActive===true&&k.isBanned!==true&&
   k.modelAccessMode==='restricted'&&Array.isArray(k.allowedModels)&&k.allowedModels.length>0&&k.allowedModels.every(m=>models.has(m))&&
   Array.isArray(k.allowedConnections)&&k.allowedConnections.length>0&&k.allowedConnections.every(c=>connections.has(c))&&
   (!exact||(new Set(k.allowedModels).size===models.size&&new Set(k.allowedConnections).size===connections.size))&&
   k.allowAutoCombos===false&&k.autoResolve===false&&Array.isArray(k.allowedCombos)&&k.allowedCombos.length>0&&k.allowedCombos.every(x=>policy.some(r=>combo(r)===x))&&!k.forcedModel&&
   (!Array.isArray(k.scopes)||!k.scopes.some(x=>x==='manage'||x==='admin'))?k:null;
 }
 async function connectionProof(route,connections=null){
  if(!await boundConnection(route,connections))return null;
  return {route:route.route,connection_id:route.connection_id,connection_key_marker_sha256:route.connection_key_marker_sha256,observed_at:clock()};
 }
 const priceProof=new Map();
 async function currentFreePrice(r){
  if(r.provider!=='openrouter')return true;
  const id=r.route+':'+r.openrouter_upstream_tag,prior=priceProof.get(id);
  if(Number.isSafeInteger(prior)&&prior<=clock()&&clock()-prior<300000)return true;
  if(!await verifyOpenRouterEndpoint(r,send))return false;
  priceProof.set(id,clock());return true;
 }
 async function admitted(r,policy){
  // A policy edit must not leave a cached route/price/privacy proof usable.
  const fields=['route','provider','actual_model','connection_id','connection_key_marker_sha256','free_plan','internal_trial_verified','unbilled_project','neuron_hard_cap','openrouter_upstream_tag','private_chat_verified'];
  if(!Array.isArray(policy)||!policy.some(p=>fields.every(f=>p[f]===r[f])))return false;
  const key=await keyPolicy(policy);
  const name=combo(r);
  if(!key?.allowedCombos.includes(name)||!key.allowedModels.includes(r.route)||!key.allowedConnections.includes(r.connection_id))return false;
  const {combos}=await management('/api/combos');
  const rows=combos.filter(c=>c.name===name),c=rows[0];
  // The named combo is a reviewed lane membership manifest. Never send a
  // combo name as a model: its independent routing could choose a different
  // connection from the D1 lease. Every member must be explicitly approved.
  if(rows.length!==1||c.isActive===false||!Array.isArray(c.models)||!c.models.length||
     c.models.length>100||c.routes?.length||c.config?.fallbackModel)return false;
  const members=new Set();
  for(const member of c.models){
   const model=typeof member==='string'?member:member?.model;
   if(!ID.test(model||'')||member?.combo||(member?.kind&&member.kind!=='model')||member?.schedule||member?.fallbackOnlyOnQuotaExhaustion===true||member?.prompt||members.has(model))return false;
   const matches=policy.filter(p=>p.route===model&&combo(p)===name&&
     (!member?.providerId||member.providerId===p.provider)&&(!member?.connectionId||member.connectionId===p.connection_id)&&
     (member?.allowedConnectionIds==null||(Array.isArray(member.allowedConnectionIds)&&member.allowedConnectionIds.every(id=>id===p.connection_id))));
   if(matches.length!==1)return false;
   members.add(model);
  }
  return members.has(r.route)&&await currentFreePrice(r);
 }
 async function publish(){
  if(config.scoped)return; // employee-only companion: no arbitrary chat bridge
  const models=[...routes.values()].filter(r=>combo(r)==='rovor-prod-free'&&r.provider!=='gemini'&&r.private_chat_verified===true).map(r=>r.route);
  const d=await rpc('/api/hud/chat/bridge',{models});
  if(!d.accepted||d.count!==models.length)throw Error('bridge_unconfirmed');
 }
 async function sample(){
  const [report,q,a,m]=await Promise.all([hostedCounts(management,clock),
   management('/api/usage/quota').catch(()=>null),management('/api/usage/analytics').catch(()=>null),
   native('/v1/models').then(r=>r.ok?json(r,8388608):null).catch(()=>null)]);
  // Aggregate quota percentages can be synthesized from queue depth in 3.8.55.
  // Read only its source timestamp. Provider balances come from /usage/:id.
  const at=Date.parse(q?.meta?.generatedAt),requests=a?.summary?.totalRequests;
  await rpc(PREFIX+'sample',{report,quota_at:count(at)?at:null,analytics_requests:count(requests)?requests:null,
    listed_models:Array.isArray(m?.data)?m.data.length:null});
 }
 async function refresh(advertise=true){
  const now=clock();routes=new Map();lastRefresh=now;
  try{

   const policy=await rpc(PREFIX+'policy',{});
   if(policy.enabled!==true||!policy.stop_open||!Array.isArray(policy.routes)||!policy.routes.length){if(advertise)await publish();return;}
   const restrictions=await keyPolicy(policy.routes);if(!restrictions){if(advertise)await publish();return;}
   const catalog=await native('/v1/models?prefix=canonical');
   if(!catalog.ok){await catalog.body?.cancel();throw Error('catalog_unavailable');}
   const {data}=await json(catalog,8*1024*1024),{connections}=await management('/api/providers');
   if(!Array.isArray(data)||!Array.isArray(connections)||data.length>10000)throw Error('invalid_inventory');
   for(const r of policy.routes){
    if((!config.usePolicy&&!config.routes.has(r?.route))||!PROVIDERS.has(r.provider)||!CONNECTION.test(r.connection_id||'')||!/^[A-Za-z0-9@][A-Za-z0-9._:/+@-]{0,199}$/.test(r.actual_model||'')||
      !r.route.startsWith(r.provider+'/')||(cooldown.get(r.route)||0)>now||policy.blocked_connections?.includes(r.connection_id))continue;
    if(!restrictions.allowedModels.includes(r.route)||!restrictions.allowedConnections.includes(r.connection_id)||!await boundConnection(r,connections))continue;
    const listed=data.filter(m=>m?.id===r.route&&m.owned_by===r.provider&&(!m.type||m.type==='chat'));
    if(listed.length!==1||!await admitted(r,policy.routes))continue;
    try{const proof=await connectionProof(r,connections);if(proof)routes.set(r.route,{...r,proof});}catch{}
   }
   if(advertise)await publish();safeLog('eligible_routes',routes.size);
  }catch(e){routes.clear();if(advertise)try{await publish();}catch{};
   safeLog('admission_unavailable');}
 }
 async function execute(route,request){
  let r;
  try{
   const payload={...request,model:route.route};
   if(route.provider==='openrouter')payload.provider={only:[route.openrouter_upstream_tag],allow_fallbacks:false,max_price:{prompt:0,completion:0,request:0}};
   r=await native('/v1/chat/completions',payload,{'x-omniroute-connection':route.connection_id,'X-OmniRoute-No-Cache':'true','x-omniroute-no-memory':'true','x-omniroute-no-log':'true'},75000);
   if(!r.ok){
    if(r.status===429){
     const rate_limit=await readHostedRateLimit(r,route.provider,clock());
     const until=Math.max(clock()+120000,rate_limit.retry_not_before||0);
     for(const [id,c] of routes)if(c.connection_id===route.connection_id){cooldown.set(id,until);routes.delete(id);}
     log({event:'provider_rate_limit_evidence',...rate_limit});
     return {...failure('chat_rate_limited'),http_status:429,rate_limit};
    }
    await r.body?.cancel();return failure('chat_upstream_failed');
   }
   return completionReceipt(await json(r,512*1024),r.headers,route);
  }catch{return {state:'uncertain',error:'chat_upstream_unavailable'};}
 }
 async function withLease(lease,fn){
  let lost=false;
  const beat=async(extra={})=>{
   if(lost||!(await rpc(PREFIX+'heartbeat',{...lease,...extra})).active)throw Error('lease_lost');
  };
  const timer=setInterval(()=>beat().catch(()=>{lost=true;}),30000);
  try{return await fn(beat);}finally{clearInterval(timer);}
 }
 async function perform(j,lease,beat,answer){
  if(!j.answer)await beat({step_index:0,checkpoint:answer});
  for(let i=j.completed||0;i<j.steps.length;i++){
   await beat({step_index:i+1});
   const checkpoint=await runTool(config.env,j.id,i+1,j.steps[i],answer.output,beat);
   await beat({step_index:i+1,checkpoint});
  }
  await beat();
  if(!(await rpc(PREFIX+'result',{...lease,...answer})).accepted)throw Error('receipt_missing');
  return 'employee_complete';
 }
 async function employee(){
  const options=[...routes.values()];

  const start=options.length&&config.rotate?rotation%options.length:0;
  const order=[...options.slice(start),...options.slice(0,start)];
  let result;
  try{result=await rpc(PREFIX+'claim',{proofs:order.map(r=>r.proof)});}catch{heldUntil=clock()+120000;return 'employee_claim_unconfirmed';}
  if(result?.job===null)return result.state;
  // Each 429 yields a fresh durable lease and is distinct from an uncertain
  // request. It never retries the same connection or bypasses STOP.
  for(let attempt=0;attempt<PROVIDERS.size;attempt++){
   const j=result?.job,r=routes.get(j?.route?.route);
   if(j?.answer&&JOB.test(j.id)&&TOKEN.test(j.lease_token)){
    const lease={job_id:j.id,lease_token:j.lease_token};
    return withLease(lease,beat=>perform(j,lease,beat,j.answer));
   }
   if(!JOB.test(j?.id||'')||!TOKEN.test(j?.lease_token||'')||!r||r.connection_id!==j.route.connection_id||typeof j.prompt!=='string'||!j.prompt.trim()||j.prompt.length>4000){heldUntil=clock()+120000;return 'employee_claim_unconfirmed';}
   const lease={job_id:j.id,lease_token:j.lease_token};
   const policy=await rpc(PREFIX+'policy',{});
   let proof=null;try{if(policy.stop_open&&await admitted(r,policy.routes))proof=await connectionProof(r);}catch{}
   let auth;try{auth=await rpc(PREFIX+'authorize',{...lease,proof});}catch{heldUntil=clock()+120000;return 'employee_authorization_unconfirmed';}
   if(auth.authorized!==true)return 'employee_not_authorized';
   const request={model:r.route,stream:false,max_tokens:2048,messages:[{role:'system',content:'Produce the requested bounded employee deliverable as a draft for owner review. No tools, external actions, publication, fabricated execution or private data.'},{role:'user',content:j.prompt}]};
   const answer=await withLease(lease,async beat=>{
    await beat();
    const output=await execute(r,request);
    if(output.state==='complete'&&j.steps?.length)return perform(j,lease,beat,output);
    return output;
   });rotation++;
   if(typeof answer==='string')return answer;
   if(answer.http_status===429&&config.rotate){
    // The old route is already in local cooldown. Refresh exact connection/key
    // admission only; no balances, model quota headers, or usage probes.
    await refresh();
    try{result=await rpc(PREFIX+'retry',{...lease,http_status:429,error:'chat_rate_limited',rate_limit:answer.rate_limit,proofs:[...routes.values()].map(p=>p.proof)});}
    catch{heldUntil=clock()+120000;return 'employee_rate_limit_unconfirmed';}
    safeLog('employee_rate_limited');
    if(result?.job===null)return 'employee_rate_limited';
    continue;
   }
   // AUTO_FALLBACK=0 still durably records a definitive 429 and cooldown.
   if(answer.http_status===429){
    try{await rpc(PREFIX+'retry',{...lease,http_status:429,error:'chat_rate_limited',rate_limit:answer.rate_limit,proofs:[]});}
    catch{heldUntil=clock()+120000;return 'employee_rate_limit_unconfirmed';}
    return 'employee_rate_limited';
   }
   try{const done=await rpc(PREFIX+'result',{...lease,...answer});if(done.accepted!==true)throw Error('unconfirmed');}catch{heldUntil=clock()+120000;return 'employee_result_unconfirmed';}
   lastRefresh=0;safeLog(answer.state==='complete'?'employee_completed':'employee_failed');
   return 'employee_'+answer.state;
  }
  heldUntil=clock()+120000;return 'employee_rotation_exhausted';
 }
 async function chat(){
  if(config.scoped||!routes.size)return 'idle';
  let result;try{result=await rpc('/api/hud/chat/claim',{});}catch{heldUntil=clock()+120000;return 'chat_claim_unconfirmed';}
  if(result?.job===null)return 'idle';
  const j=result?.job;
  if(!UUID.test(j?.id||'')){heldUntil=clock()+120000;return 'chat_claim_unconfirmed';}
  const req=validatedRequest(j),r=routes.get(j.model);
  let answer;
  if(req?.error)answer=failure(req.error);
  else if(!req||!r)answer=failure('model_not_available');
  else {let proof=null;try{
   const policy=await rpc(PREFIX+'policy',{});
   if(combo(r)==='rovor-prod-free'&&r.provider!=='gemini'&&r.private_chat_verified===true&&policy.routes.some(x=>x.route===r.route)&&await admitted(r,policy.routes))proof=await connectionProof(r);
   const latest=await rpc(PREFIX+'policy',{});
   if(!latest.enabled||!latest.stop_open||!latest.routes.some(p=>p.route===r.route&&p.private_chat_verified===true&&p.connection_id===r.connection_id&&p.connection_key_marker_sha256===r.connection_key_marker_sha256&&p.openrouter_upstream_tag===r.openrouter_upstream_tag)||latest.blocked_connections.includes(r.connection_id))proof=null;
  }catch{proof=null;}answer=proof?await execute(r,req):failure('model_not_available');}
  const wire=answer.state==='complete'?{state:'complete',output:answer.output}:failure(answer.error==='invalid_receipt'?'chat_upstream_failed':answer.error);
  try{const done=await rpc('/api/hud/chat/result/'+j.id,wire);if(done.accepted!==true)throw Error('unconfirmed');}catch{heldUntil=clock()+120000;return 'chat_result_unconfirmed';}
  lastRefresh=0;safeLog(wire.state==='complete'?'chat_completed':'chat_failed');return 'chat_'+wire.state;
 }
 async function runOnce(){
  if(busy)return {state:'busy'};
  if(clock()<heldUntil)return {state:'reconciling_previous_claim'};
  busy=true;
  try{
   const timestamp=clock(),runtime=config.scoped&&(runtimeRecordedAt===null||timestamp-runtimeRecordedAt>=60000)?sampleRuntime():null;
   const policy=await rpc(PREFIX+'policy',runtime?{runtime}:{});
   if(runtime&&policy.runtime_recorded===true){runtimeRecordedAt=timestamp;log({event:'worker_runtime_receipt_verified',rss_bytes:runtime.rss_bytes,uptime_seconds:runtime.uptime_seconds,cpu_millicores:runtime.cpu_millicores,cgroup_memory_bytes:runtime.cgroup_memory_bytes,cgroup_limit_bytes:runtime.cgroup_limit_bytes});}
   if(!policy.enabled||!policy.stop_open){routes.clear();lastRefresh=0;demandIdle=false;return {state:'stopped_or_disabled'};}
   // Scoped employee-only transport can skip idle refreshes. Direct chat
   // mode still needs its own queue. Reconciliation may return a checkpointed
   // tool job, so use the existing employee resume path with no route proofs.
   if(config.scoped&&policy.work_demand==='idle'){
    routes.clear();lastRefresh=0;
    if(!demandIdle)safeLog('worker_idle_no_demand');
    demandIdle=true;return {state:'idle_no_demand'};
   }
   if(config.scoped&&policy.work_demand==='reconcile'){
    routes.clear();lastRefresh=0;demandIdle=false;
    return {state:await employee()};
   }
   if(demandIdle)safeLog('worker_gateway_refresh_resumed');
   demandIdle=false;
   if(!lastRefresh||clock()-lastRefresh>=25000)await refresh();
   // Alternate priority to avoid starving either queue. Cloudflare STOP is
   // checked by claim + immediate authorization; chat is an explicit user request.
   if(rotation%2===0){const a=await employee();if(a.startsWith('employee_'))return {state:a};return {state:await chat()};}
   const a=await chat();if(a!=='idle'){rotation++;return {state:a};}return {state:await employee()};
  }finally{busy=false;}
 }
 async function draftPR(){
  const policy=await rpc(PREFIX+'policy',{});
  if(!policy.enabled||!policy.stop_open)return;
  // Never accept a path, branch, body or token from a model. The GitHub App
  // resolves only already-approved rows and checks STOP before each write.
  return rpc(PREFIX+'draft-pr',{});
 }
 return {runOnce,sample,draftPR,async listEligible(){await refresh(false);return [...routes.keys()];},async clear(){routes.clear();try{await publish();}catch{}}};
}
async function main(){
 const config=readConfig(process.env),worker=createWorker(config,{log:e=>console.log(JSON.stringify(e))});
 if(process.argv.includes('--print-routes')){console.log('ALLOWED_ROUTES='+(await worker.listEligible()).join(','));return;}
 const sample=()=>worker.sample().catch(()=>console.log(JSON.stringify({event:'native_sample_unavailable'})));
 void sample();
 const drafts=()=>worker.draftPR().catch(()=>console.log(JSON.stringify({event:'draft_gateway_unavailable'})));
 void drafts();
 const interval=setInterval(()=>{void sample();void drafts();},300000);
 let stopping=false;
 process.on('SIGTERM',()=>{stopping=true;});process.on('SIGINT',()=>{stopping=true;});
 while(!stopping){try{await worker.runOnce();}catch{console.log(JSON.stringify({event:'worker_transport_unavailable'}));}if(!stopping)await sleep(config.poll);}
 clearInterval(interval);await worker.clear();
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)main().catch(()=>{console.error(JSON.stringify({event:'worker_configuration_invalid'}));process.exitCode=1;});
