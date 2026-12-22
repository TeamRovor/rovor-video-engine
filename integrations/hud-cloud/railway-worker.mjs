/** ROVOR persistent private Railway worker. One replica. No public server.
 * bun integrations/hud-cloud/railway-worker.mjs
 * PRIVATE_HUD_ORIGIN, HUD_WRITER_TOKEN, OMNIROUTE_API_KEY (restricted),
 * OMNIROUTE_MANAGEMENT_PASSWORD, OMNIROUTE_API_KEY_ID, ALLOWED_ROUTES
 * (permanent exact comma list, or 'policy' to use all server-approved routes),
 * AUTO_FALLBACK=1 (rotate before claim, never replay an uncertain job),
 * POLL_INTERVAL_MS=10000.
 * Cloudflare stores the private, persistent hard-free account policy.
 * No quota API/header is required. Fresh connection/key binding and permanent
 * verified hard-free account/production terms are required. HTTP 429 cools
 * an account and rotates employee work through a new durable lease.
 */
import {pathToFileURL} from 'node:url';
const HUD='https://rovor-hud-telemetry.rovordigital.workers.dev';
const OMNI='http://omniroute.railway.internal:20128';
const PREFIX='/api/hud/workforce/hosted/';
const ID=/^[A-Za-z0-9][A-Za-z0-9._:/+@-]{0,199}$/;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JOB=/^[a-z0-9][a-z0-9-]{0,149}$/;
const CONNECTION=/^[A-Za-z0-9_-]{1,128}$/;
const TOKEN=/^[a-f0-9]{64}$/;
const PROVIDERS=new Set(['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface']);
const count=x=>Number.isSafeInteger(x)&&x>=0;
const secret=s=>typeof s==='string'&&s.length>=32&&s.length<=2048&&/^[!-~]+$/.test(s);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const failure=error=>({state:'failed',error});
const SYSTEM='You are Ask ROVOR, a conversational model without tools or background authority. Never claim to execute external actions, change GitHub, or know unavailable telemetry.';
export function readConfig(env) {
 const u=new URL(env.PRIVATE_HUD_ORIGIN||HUD);
 if(u.origin!==HUD||u.pathname!=='/'||u.search||u.hash||u.username||u.password)throw Error('invalid_hud_origin');
 if(!secret(env.HUD_WRITER_TOKEN)||!secret(env.OMNIROUTE_API_KEY)||!secret(env.OMNIROUTE_MANAGEMENT_PASSWORD)||new Set([env.HUD_WRITER_TOKEN,env.OMNIROUTE_API_KEY,env.OMNIROUTE_MANAGEMENT_PASSWORD]).size!==3)throw Error('distinct_private_tokens_required');
 const poll=Number(env.POLL_INTERVAL_MS||10000);
 if(!Number.isInteger(poll)||poll<10000||poll>30000)throw Error('invalid_poll_interval');
 if(!CONNECTION.test(env.OMNIROUTE_API_KEY_ID||''))throw Error('restricted_key_id_required');
 const usePolicy=env.ALLOWED_ROUTES==='policy';
 const routes=usePolicy?[]:(env.ALLOWED_ROUTES||'').split(',').map(s=>s.trim()).filter(Boolean);
 if(!usePolicy&&(!routes.length||routes.length>100||new Set(routes).size!==routes.length||routes.some(r=>!ID.test(r)||!PROVIDERS.has(r.split('/')[0])||!r.includes('/')||/(?:^|\/)auto(?:\/|$)/i.test(r))))throw Error('exact_allowed_routes_required');
 if(!['0','1',undefined].includes(env.AUTO_FALLBACK))throw Error('invalid_fallback_setting');
 return {hud:u.origin,writer:env.HUD_WRITER_TOKEN,key:env.OMNIROUTE_API_KEY,password:env.OMNIROUTE_MANAGEMENT_PASSWORD,keyId:env.OMNIROUTE_API_KEY_ID,poll,routes:new Set(routes),usePolicy,rotate:env.AUTO_FALLBACK!=='0'};
}
async function json(r,max=1024*1024){
 if(!r.body)throw Error('empty_response');
 const reader=r.body.getReader(),chunks=[];let size=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>max)throw Error('oversized_response');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(size);let pos=0;for(const c of chunks){bytes.set(c,pos);pos+=c.byteLength;}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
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
export function createWorker(config,{send=fetch,clock=Date.now,log=()=>{}}={}){
 let routes=new Map(),lastRefresh=0,cookie='',cookieAt=0,rotation=0,busy=false,heldUntil=0;
 const cooldown=new Map();
 const safeLog=(event,num)=>log({event,...(count(num)?{count:num}:{})});
 const hud=(path,body)=>send(config.hud+path,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+config.writer,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body)});
 async function rpc(path,body){const r=await hud(path,body);if(!r.ok){await r.body?.cancel();throw Error('hud_rejected');}return json(r,512*1024);}
 const native=(path,body,extra={},timeout=10000)=>send(OMNI+path,{method:body===undefined?'GET':'POST',redirect:'error',signal:AbortSignal.timeout(timeout),headers:{Authorization:'Bearer '+config.key,Accept:'application/json',...(body===undefined?{}:{'Content-Type':'application/json'}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});
 async function management(path){
  if(!cookie||clock()-cookieAt>600000){
   const login=await send(OMNI+'/api/auth/login',{method:'POST',redirect:'manual',signal:AbortSignal.timeout(15000),headers:{'Content-Type':'application/json',Origin:OMNI},body:JSON.stringify({password:config.password})});
   cookie=login.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');await login.body?.cancel();
   if(login.status!==200||!cookie.includes('auth_token=')){cookie='';throw Error('native_login_failed');}
   cookieAt=clock();
  }
  const r=await send(OMNI+path,{redirect:'error',signal:AbortSignal.timeout(12000),headers:{Cookie:cookie,Accept:'application/json'}});
  if(!r.ok){await r.body?.cancel();if(r.status===401||r.status===403)cookie='';throw Error('native_read_failed');}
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
 async function keyPolicy(policy){
  const k=await management('/api/keys/'+encodeURIComponent(config.keyId));
  const models=new Set(policy.map(r=>r.route)),connections=new Set(policy.map(r=>r.connection_id));
  return k?.key===config.key.slice(0,8)+'****'+config.key.slice(-4)&&k.isActive===true&&k.isBanned!==true&&
   k.modelAccessMode==='restricted'&&Array.isArray(k.allowedModels)&&k.allowedModels.length>0&&k.allowedModels.every(m=>models.has(m))&&
   Array.isArray(k.allowedConnections)&&k.allowedConnections.length>0&&k.allowedConnections.every(c=>connections.has(c))&&
   k.allowAutoCombos===false&&k.autoResolve===false&&Array.isArray(k.allowedCombos)&&!k.allowedCombos.length&&!k.forcedModel&&
   (!Array.isArray(k.scopes)||!k.scopes.some(x=>x==='manage'||x==='admin'))?k:null;
 }
 async function connectionProof(route,connections=null){
  if(!await boundConnection(route,connections))return null;
  return {route:route.route,connection_id:route.connection_id,connection_key_marker_sha256:route.connection_key_marker_sha256,observed_at:clock()};
 }
 async function publish(){const d=await rpc('/api/hud/chat/bridge',{models:[...routes.keys()]});if(d.accepted!==true||d.count!==routes.size)throw Error('bridge_unconfirmed');}
 async function refresh(advertise=true){
  const now=clock();routes=new Map();lastRefresh=now;
  try{
   const policy=await rpc(PREFIX+'policy',{});
   if(policy.enabled!==true||!Array.isArray(policy.routes)||!policy.routes.length){if(advertise)await publish();return;}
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
    if(listed.length!==1)continue;
    try{const proof=await connectionProof(r,connections);if(proof)routes.set(r.route,{...r,proof});}catch{}
   }
   if(advertise)await publish();safeLog('eligible_routes',routes.size);
  }catch{routes.clear();if(advertise)try{await publish();}catch{};safeLog('admission_unavailable');}
 }
 async function execute(route,request){
  let r;
  try{
   r=await native('/v1/chat/completions',request,{'x-omniroute-connection':route.connection_id,'X-OmniRoute-No-Cache':'true','x-omniroute-no-memory':'true','x-omniroute-no-log':'true'},75000);
   if(!r.ok){await r.body?.cancel();if(r.status===429){for(const [id,c] of routes)if(c.connection_id===route.connection_id){cooldown.set(id,clock()+120000);routes.delete(id);}return {...failure('chat_rate_limited'),http_status:429};}return failure('chat_upstream_failed');}
   return completionReceipt(await json(r,512*1024),r.headers,route);
  }catch{return {state:'uncertain',error:'chat_upstream_unavailable'};}
 }
 async function employee(){
  const options=[...routes.values()];
  if(!options.length)return 'idle';
  const start=config.rotate?rotation%options.length:0;
  const order=[...options.slice(start),...options.slice(0,start)];
  let result;
  try{result=await rpc(PREFIX+'claim',{proofs:order.map(r=>r.proof)});}catch{heldUntil=clock()+120000;return 'employee_claim_unconfirmed';}
  if(result?.job===null)return result.state;
  // Each 429 yields a fresh durable lease and is distinct from an uncertain
  // request. It never retries the same connection or bypasses STOP.
  for(let attempt=0;attempt<PROVIDERS.size;attempt++){
   const j=result?.job,r=routes.get(j?.route?.route);
   if(!JOB.test(j?.id||'')||!TOKEN.test(j?.lease_token||'')||!r||r.connection_id!==j.route.connection_id||typeof j.prompt!=='string'||!j.prompt.trim()||j.prompt.length>4000){heldUntil=clock()+120000;return 'employee_claim_unconfirmed';}
   const lease={job_id:j.id,lease_token:j.lease_token};
   let proof=null;try{proof=await connectionProof(r);}catch{}
   let auth;try{auth=await rpc(PREFIX+'authorize',{...lease,proof});}catch{heldUntil=clock()+120000;return 'employee_authorization_unconfirmed';}
   if(auth.authorized!==true)return 'employee_not_authorized';
   const request={model:r.route,stream:false,max_tokens:2048,messages:[{role:'system',content:'Produce the requested bounded employee deliverable as a draft for owner review. No tools, external actions, publication, fabricated execution or private data.'},{role:'user',content:j.prompt}]};
   const answer=await execute(r,request);rotation++;
   if(answer.http_status===429&&config.rotate){
    // The old route is already in local cooldown. Refresh exact connection/key
    // admission only; no balances, model quota headers, or usage probes.
    await refresh();
    try{result=await rpc(PREFIX+'retry',{...lease,http_status:429,error:'chat_rate_limited',proofs:[...routes.values()].map(p=>p.proof)});}
    catch{heldUntil=clock()+120000;return 'employee_rate_limit_unconfirmed';}
    safeLog('employee_rate_limited');
    if(result?.job===null)return 'employee_rate_limited';
    continue;
   }
   // AUTO_FALLBACK=0 still durably records a definitive 429 and cooldown.
   if(answer.http_status===429){
    try{await rpc(PREFIX+'retry',{...lease,http_status:429,error:'chat_rate_limited',proofs:[]});}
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
  if(!routes.size)return 'idle';
  let result;try{result=await rpc('/api/hud/chat/claim',{});}catch{heldUntil=clock()+120000;return 'chat_claim_unconfirmed';}
  if(result?.job===null)return 'idle';
  const j=result?.job;
  if(!UUID.test(j?.id||'')){heldUntil=clock()+120000;return 'chat_claim_unconfirmed';}
  const req=validatedRequest(j),r=routes.get(j.model);
  let answer;
  if(req?.error)answer=failure(req.error);
  else if(!req||!r)answer=failure('model_not_available');
  else {let proof=null;try{proof=await connectionProof(r);}catch{};answer=proof?await execute(r,req):failure('model_not_available');}
  const wire=answer.state==='complete'?{state:'complete',output:answer.output}:failure(answer.error==='invalid_receipt'?'chat_upstream_failed':answer.error);
  try{const done=await rpc('/api/hud/chat/result/'+j.id,wire);if(done.accepted!==true)throw Error('unconfirmed');}catch{heldUntil=clock()+120000;return 'chat_result_unconfirmed';}
  lastRefresh=0;safeLog(wire.state==='complete'?'chat_completed':'chat_failed');return 'chat_'+wire.state;
 }
 async function runOnce(){
  if(busy)return {state:'busy'};
  if(clock()<heldUntil)return {state:'reconciling_previous_claim'};
  busy=true;
  try{
   if(!lastRefresh||clock()-lastRefresh>=25000)await refresh();
   // Alternate priority to avoid starving either queue. Cloudflare STOP is
   // checked by claim + immediate authorization; chat is an explicit user request.
   if(rotation%2===0){const a=await employee();if(a.startsWith('employee_'))return {state:a};return {state:await chat()};}
   const a=await chat();if(a!=='idle'){rotation++;return {state:a};}return {state:await employee()};
  }finally{busy=false;}
 }
 return {runOnce,async listEligible(){await refresh(false);return [...routes.keys()];},async clear(){routes.clear();try{await publish();}catch{}}};
}
async function main(){
 const config=readConfig(process.env),worker=createWorker(config,{log:e=>console.log(JSON.stringify(e))});
 if(process.argv.includes('--print-routes')){console.log('ALLOWED_ROUTES='+(await worker.listEligible()).join(','));return;}
 let stopping=false;
 process.on('SIGTERM',()=>{stopping=true;});process.on('SIGINT',()=>{stopping=true;});
 while(!stopping){try{await worker.runOnce();}catch{console.log(JSON.stringify({event:'worker_transport_unavailable'}));}if(!stopping)await sleep(config.poll);}
 await worker.clear();
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)main().catch(()=>{console.error(JSON.stringify({event:'worker_configuration_invalid'}));process.exitCode=1;});
