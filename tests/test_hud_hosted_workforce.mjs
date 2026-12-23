import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {handle} from '../integrations/hud-cloud/worker.mjs';
import {intake,control,tick} from '../integrations/hud-cloud/approved-workforce.mjs';
import {createWorker,readConfig,verifyOpenRouterEndpoint} from '../integrations/hud-cloud/railway-worker.mjs';
import {readHostedRateLimit,normalizeHostedRateLimit} from '../integrations/hud-cloud/hosted-rate-limit.mjs';
const HUD='https://rovor-hud-telemetry.rovordigital.workers.dev',OMNI='http://omniroute.railway.internal:20128';
const NOW=Date.parse('2026-12-22T07:55:00Z');
const writer='w'.repeat(48),reader='r'.repeat(48),key='k'.repeat(48),password='p'.repeat(64);
const marker='test****1234',markerHash=createHash('sha256').update(marker).digest('hex');
const rule={free_plan:true,private_chat_verified:true,connection_key_marker_sha256:markerHash,route:'groq/openai/gpt-oss-20b',provider:'groq',actual_model:'openai/gpt-oss-20b',connection_id:'test-connection',hard_zero_cost:true,production_terms_verified:true,restricted_connection:true,no_fallback:true};
const rule2={free_plan:true,neuron_hard_cap:10000,connection_key_marker_sha256:markerHash,route:'cloudflare-ai/@cf/example',provider:'cloudflare-ai',actual_model:'@cf/example',connection_id:'test-connection-2',hard_zero_cost:true,production_terms_verified:true,restricted_connection:true,no_fallback:true};
const prompt='Draft a bounded public engineering research plan.';
const proof=(r=rule,now=NOW)=>({route:r.route,connection_id:r.connection_id,connection_key_marker_sha256:markerHash,observed_at:now});
function setup(scoped=false){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(fs.readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 const DB={prepare(q){const stmt=sqlite.prepare(q);let args=[];const b={bind(...a){args=a;return b;},async first(){return stmt.get(...args)??null;},async all(){return{results:stmt.all(...args)};},async run(){return{meta:{changes:Number(stmt.run(...args).changes)}};}};return b;},async batch(stmts){sqlite.exec('BEGIN');try{const out=[];for(const stmt of stmts)out.push(await stmt.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
 const env={DB,HUD_WRITER_TOKEN:writer,HUD_READER_TOKEN:reader,ROVOR_HOSTED_WORKFORCE:'1',ROVOR_HOSTED_ROUTE_POLICY:JSON.stringify([rule,rule2])};
 let now=NOW,remaining=200,secondRemaining=1000,posts=[],fault=null;
 const companionSecret='a'.repeat(64),consoleOrigin='https://test-owner-console.up.railway.app',companionOps=[];
 const request=(path,body={},auth=writer)=>handle(new Request(HUD+path,{method:'POST',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:JSON.stringify(body)}),env,now);
 const enqueue=async(i)=>{const id='gc-hosted-test-'+i;const r=await intake(DB,{approval:'trusted_canonical_owner_approval_v1',revision:'v2',job:{id,task_id:'hosted-test-'+i,employee:'Hank',kind:'research',title:'Bounded test job',prompt,source_commit:'a'.repeat(40),data_class:'public_repository'}},now);assert.equal(r.status,201);return id;};
 const send=async(url,opts)=>{
  if(url.startsWith(HUD)){
   if(scoped){
    assert.equal(opts.headers.Authorization,'Bearer '+companionSecret);
    assert.equal(opts.headers['X-ROVOR-Console-Origin'],consoleOrigin);
    const prefix=HUD+'/api/hud/hosted-worker/';assert(url.startsWith(prefix));
    const op=url.slice(prefix.length);assert(['policy','claim','authorize','retry','result','heartbeat','sample','draft-pr'].includes(op));
    companionOps.push(op);
    // Emulate the authenticated Cloudflare adapter; its writer token remains server-side.
    return handle(new Request(HUD+'/api/hud/workforce/hosted/'+op,{...opts,headers:{Authorization:'Bearer '+writer,'Content-Type':'application/json'}}),env,now);
   }
   assert.equal(opts.headers.Authorization,'Bearer '+writer);if(fault==='lost-result'&&url.endsWith('/hosted/result'))throw Error('lost');return handle(new Request(url,opts),env,now);
  }
  assert(url.startsWith(OMNI));const path=url.slice(OMNI.length);
  if(path==='/api/auth/login')return new Response('{}',{status:200,headers:{'Set-Cookie':'auth_token=only-in-test; Path=/'}});
  if(path==='/api/keys/test-key-id')return Response.json({key:key.slice(0,8)+'****'+key.slice(-4),isActive:true,isBanned:false,modelAccessMode:'restricted',allowedModels:[rule.route,rule2.route],allowedConnections:[rule.connection_id,rule2.connection_id],allowAutoCombos:false,autoResolve:false,allowedCombos:['rovor-prod-free'],forcedModel:null,scopes:['inference']});
  if(path==='/api/combos'){
   // One stable combo throughout: rotation must never require rewriting it.
   return Response.json({combos:[{name:'rovor-prod-free',models:fault==='mixed'?[rule.route,'paid/other']:[{kind:'model',model:rule.route,providerId:rule.provider,connectionId:rule.connection_id,allowedConnectionIds:fault==='unsafe-account'?[rule.connection_id,'foreign-account']:[rule.connection_id]},{kind:'model',model:rule2.route,providerId:rule2.provider,connectionId:rule2.connection_id}]}]});
  }
  if(path==='/api/providers')return Response.json({connections:[{id:rule.connection_id,provider:rule.provider,isActive:true,apiKey:marker},{id:rule2.connection_id,provider:rule2.provider,isActive:true,apiKey:marker}]});
  if(path.startsWith('/api/usage/'))throw Error('quota API must not be called');
  if(path==='/v1/models?prefix=canonical')return Response.json({data:[{id:rule.route,owned_by:rule.provider},{id:rule2.route,owned_by:rule2.provider}]});
  assert.equal(path,'/v1/chat/completions');assert.equal(opts.headers.Authorization,'Bearer '+key);assert.equal(opts.headers['X-OmniRoute-No-Cache'],'true');
  const req=JSON.parse(opts.body),r=[rule,rule2].find(x=>x.connection_id===opts.headers['x-omniroute-connection']);
  assert.equal(req.model,r.route);
  assert.equal(opts.headers['x-omniroute-connection'],r.connection_id);posts.push(r.route);
  if(fault==='429-long')return new Response(JSON.stringify({error:{message:'private upstream text must not persist'}}),{status:429,headers:{'Retry-After':'7200'}});
  if(fault==='429'||(fault==='429-first'&&r.provider==='groq'))return new Response('',{status:429});
  const headers={'X-OmniRoute-Provider':r.provider,'X-OmniRoute-Model':r.actual_model,'X-OmniRoute-Tokens-In':'7','X-OmniRoute-Tokens-Out':'5','X-OmniRoute-Response-Cost':fault==='cost'?'0.0000000001':'0.0000000000','X-OmniRoute-Cache':'MISS','X-OmniRoute-Request-Id':'req-'+posts.length};
  return Response.json({model:r.actual_model,usage:{prompt_tokens:7,completion_tokens:5},choices:[{message:{content:'Concrete review draft'}}]},{headers});
 };
 const conf=readConfig({PRIVATE_HUD_ORIGIN:HUD,...(scoped?{ROVOR_SCOPED_WRITER:'1',WORKER_CONSOLE_SECRET:companionSecret,WORKER_CONSOLE_ORIGIN:consoleOrigin}:{HUD_WRITER_TOKEN:writer}),OMNIROUTE_API_KEY:key,OMNIROUTE_MANAGEMENT_PASSWORD:password,OMNIROUTE_API_KEY_ID:'test-key-id',ALLOWED_ROUTES:rule.route+','+rule2.route,AUTO_FALLBACK:'1'});
 const worker=createWorker(conf,{send,clock:()=>now});return{DB,sqlite,env,enqueue,request,worker,posts,companionOps,setNow:v=>now=v,setRemaining:v=>remaining=v,setSecond:v=>secondRemaining=v,setFault:v=>fault=v};
}
const path='/api/hud/workforce/hosted/';
test('persistent worker renews connection identity without quota or hourly config reset; both transports use actual D1',async()=>{
 const f=setup();const id=await f.enqueue(1);await control(f.DB,true,null,NOW);
 assert.equal((await tick(f.env,NOW,()=>{throw Error('no duplicate Gemini call')})).body.state,'hosted_worker_managed');
 assert.equal((await f.worker.runOnce()).state,'employee_complete');assert.deepEqual(f.posts,[rule.route]);
 const saved=f.sqlite.prepare('SELECT * FROM hud_workforce_all_usage WHERE job_id=?').get(id);assert.equal(saved.transport,'hosted_omniroute');assert.equal(saved.provider,'groq');assert.equal(saved.tokens_input,7);
 f.setNow(NOW+3600000+10000);const id2=await f.enqueue(2);
 assert.equal((await f.worker.runOnce()).state,'employee_complete');
 assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id2).state,'needs_review');
 assert.deepEqual(f.posts,[rule.route,rule2.route]);
});
test('STOP before claim or immediately after claim means no inference; writer only',async()=>{
 const f=setup();const id=await f.enqueue(1);
 assert.equal((await f.request(path+'claim',{proofs:[proof()]},reader)).status,401);
 assert.equal((await(await f.request(path+'claim',{proofs:[proof()]})).json()).state,'stopped_or_disabled');
 await control(f.DB,true,null,NOW);
 const j=(await(await f.request(path+'claim',{proofs:[proof()]})).json()).job;
 assert.equal(j.id,id);assert.equal((await(await f.request(path+'claim',{proofs:[proof()]})).json()).job,null);
 await control(f.DB,false,null,NOW);
 await control(f.DB,true,null,NOW); // A later START must not resurrect a stopped lease.
 const a=await(await f.request(path+'authorize',{job_id:id,lease_token:j.lease_token,proof:proof()})).json();
 assert.equal(a.authorized,false);assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id).state,'failed');assert.deepEqual(f.posts,[]);
});
test('no quota endpoints are available; HTTP 429 rotates same job through a new lease and persists cooldown',async()=>{
 const f=setup();const id=await f.enqueue(1);await control(f.DB,true,null,NOW);f.setFault('429-first');
 assert.equal((await f.worker.runOnce()).state,'employee_complete');assert.deepEqual(f.posts,[rule.route,rule2.route]);
 const receipt=f.sqlite.prepare('SELECT provider,requested_model FROM hud_workforce_all_usage WHERE job_id=?').get(id);assert.equal(receipt.provider,rule2.provider);
 const rejected=f.sqlite.prepare('SELECT route,rerouted,cooldown_until FROM hud_hosted_workforce_rejections WHERE job_id=?').get(id);
 assert.equal(rejected.route,rule.route);assert.equal(rejected.rerouted,1);assert.equal(rejected.cooldown_until,NOW+120000);
 const id2=await f.enqueue(2);f.setFault(null);assert.equal((await f.worker.runOnce()).state,'employee_complete');
 assert.deepEqual(f.posts,[rule.route,rule2.route,rule2.route]);assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id2).state,'needs_review');
});
test('both routes rate limited: preserve rejections, no replay and no output',async()=>{
 const f=setup(),id=await f.enqueue(1);await control(f.DB,true,null,NOW);f.setFault('429');
 assert.equal((await f.worker.runOnce()).state,'employee_rate_limited');assert.equal(f.posts.length,2);
 assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id).state,'failed');
 assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_rejections').get().n,2);
 assert.equal((await f.worker.runOnce()).state,'idle');assert.equal(f.posts.length,2);
});
test('invalid receipt or uncertain finish never become approved output',async()=>{
 const f=setup(),id=await f.enqueue(1);await control(f.DB,true,null,NOW);f.setFault('cost');
 assert.equal((await f.worker.runOnce()).state,'employee_failed');assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id).state,'failed');
 assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_usage').get().n,0);
 const id2=await f.enqueue(2);f.setFault('lost-result');assert.equal((await f.worker.runOnce()).state,'employee_result_unconfirmed');
 f.setNow(NOW+121000);f.setFault(null);await f.worker.runOnce();
 assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id2).state,'uncertain');assert.equal(f.posts.length,2);
});
test('hosted reader status includes the exact employee receipt, no prompt, lease or connection ID',async()=>{
 const f=setup();const id=await f.enqueue(1);await control(f.DB,true,null,NOW);await f.worker.runOnce();
 const res=await handle(new Request(HUD+'/api/hud/workforce/status',{headers:{Authorization:'Bearer '+reader}}),f.env,NOW);
 const j=await res.json();const row=j.items.find(x=>x.id===id);assert.equal(row.transport,'hosted_omniroute');assert.equal(row.provider,'groq');assert.equal(row.tokens_input,7);assert(!JSON.stringify(j).includes(prompt));assert(!JSON.stringify(j).includes(rule.connection_id));
});
test('manual chat stays available and is executed using the same private worker',async()=>{
 const f=setup();await control(f.DB,true,null,NOW);assert.equal((await f.worker.runOnce()).state,'idle');
 const req=new Request(HUD+'/api/hud/chat/submit',{method:'POST',headers:{Authorization:'Bearer '+reader,Origin:HUD,'Content-Type':'application/json'},body:JSON.stringify({model:rule.route,messages:[{role:'user',content:'hello'}],context:false})});
 const q=await handle(req,f.env,NOW);assert.equal(q.status,202);const id=(await q.json()).job_id;
 assert.equal((await f.worker.runOnce()).state,'chat_complete');assert.equal(f.sqlite.prepare('SELECT state FROM hud_chat_jobs WHERE id=?').get(id).state,'complete');assert.equal(f.posts.length,1);
});
test('unsafe keys and unreviewed account policies fail closed; no unrestricted combo',async()=>{
 const f=setup();await f.enqueue(1);await control(f.DB,true,null,NOW);
 f.env.ROVOR_HOSTED_ROUTE_POLICY=JSON.stringify([{...rule,hard_zero_cost:false}]);
 assert.equal((await f.worker.runOnce()).state,'idle');assert.deepEqual(f.posts,[]);
 const cfg={HUD_WRITER_TOKEN:writer,OMNIROUTE_API_KEY:key,OMNIROUTE_MANAGEMENT_PASSWORD:password,OMNIROUTE_API_KEY_ID:'test-key-id'};
 assert.throws(()=>readConfig({...cfg,ALLOWED_ROUTES:'rovor-fast-free-v1'}),/allowed_routes/);
 assert.throws(()=>readConfig({...cfg,ALLOWED_ROUTES:'openrouter/auto'}),/allowed_routes/);
 assert.equal(readConfig({...cfg,ALLOWED_ROUTES:'policy'}).usePolicy,true);
});
test('read-only account identity cannot be forged by stale or changed connection claims',async()=>{
 const f=setup();await f.enqueue(1);await control(f.DB,true,null,NOW);
 for(const p of [{...proof(),observed_at:NOW-91000},{...proof(),connection_key_marker_sha256:'b'.repeat(64)}]){
  assert.equal((await(await f.request(path+'claim',{proofs:[p]})).json()).state,'no_verified_free_route');
 }
 assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
});
test('unapproved plans, paid suffixes and cross-lane combo members are refused',async()=>{
 const f=setup();
 for(const [provider,actual_model] of [['groq','other'],['gemini','gemini-2.5-flash'],['openrouter','example/model'],['huggingface','test'],['nvidia','trial']]){
  f.env.ROVOR_HOSTED_ROUTE_POLICY=JSON.stringify([{...rule,provider,actual_model,route:provider+'/'+actual_model,free_plan:false}]);
  assert.deepEqual((await(await f.request(path+'policy')).json()).routes,[]);
 }
 const g=setup();await g.enqueue(1);await control(g.DB,true,null,NOW);g.setFault('mixed');
 await g.worker.runOnce();assert.deepEqual(g.posts,[]);
 const h=setup();await h.enqueue(1);await control(h.DB,true,null,NOW);h.setFault('unsafe-account');
 await h.worker.runOnce();assert.deepEqual(h.posts,[]);
 h.env.ROVOR_HOSTED_ROUTE_POLICY=JSON.stringify([rule,{...rule,route:'groq/other',actual_model:'other',connection_id:'foreign-account'}]);
 assert.deepEqual((await(await h.request(path+'policy')).json()).routes,[]);
});
test('static restricted employee worker can use existing scoped companion without a general writer token',async()=>{
 const f=setup(true),id=await f.enqueue(1);await control(f.DB,true,null,NOW);
 assert.equal((await f.worker.runOnce()).state,'employee_complete');
 assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id).state,'needs_review');
 assert(f.companionOps.includes('policy')&&f.companionOps.includes('claim')&&f.companionOps.includes('authorize')&&f.companionOps.includes('heartbeat')&&f.companionOps.includes('result'));
 assert.deepEqual(f.posts,[rule.route]);
 const noStatic={ROVOR_SCOPED_WRITER:'1',WORKER_CONSOLE_SECRET:'a'.repeat(64),WORKER_CONSOLE_ORIGIN:'https://test-owner-console.up.railway.app',OMNIROUTE_MANAGEMENT_PASSWORD:password,OMNIROUTE_API_KEY_ID:'test-key-id'};
 assert.throws(()=>readConfig(noStatic),/distinct_private_tokens_required/);
 assert.throws(()=>readConfig({...noStatic,OMNIROUTE_API_KEY:key,WORKER_CONSOLE_ORIGIN:'https://other.example'}),/private_console_reference_required/);
 // Bad companion authentication cannot reach heartbeat, sampling, draft PR, chat or STOP.
 for(const op of ['heartbeat','sample','draft-pr','chat','control']){
  const denied=await handle(new Request(HUD+'/api/hud/hosted-worker/'+op,{method:'POST',headers:{Authorization:'Bearer '+'a'.repeat(64),'X-ROVOR-Console-Origin':'https://test-owner-console.up.railway.app','Content-Type':'application/json'},body:'{}'}),f.env,NOW);
  assert.equal(denied.status,401);
 }
});

test('OpenRouter public price verification pins exact upstream and rejects other eligible variants',async()=>{
 const r={provider:'openrouter',route:'openrouter/prime-intellect/intellect-4:free',actual_model:'prime-intellect/intellect-4:free',openrouter_upstream_tag:'primeintellect/mxfp8'};
 const ep={model_id:r.actual_model,tag:r.openrouter_upstream_tag,status:0,pricing:{prompt:'0',completion:'0',discount:0}};
 let calls=0;const response=rows=>async(url,opts)=>{calls++;assert.equal(url,'https://openrouter.ai/api/v1/models/prime-intellect/intellect-4%3Afree/endpoints');assert.equal(opts.method,'GET');assert.equal(new Headers(opts.headers).has('Authorization'),false);return Response.json({data:{id:r.actual_model,endpoints:rows}});};
 assert.equal(await verifyOpenRouterEndpoint(r,response([ep])),true);
 assert.equal(await verifyOpenRouterEndpoint(r,response([{...ep,pricing:{...ep.pricing,request:'0.01'}}])),false);
 assert.equal(await verifyOpenRouterEndpoint(r,response([ep,{...ep,tag:ep.tag+'/region'}])),false);
 assert.equal(await verifyOpenRouterEndpoint(r,response([{...ep,tag:'other'}])),false);
 assert.equal(await verifyOpenRouterEndpoint({...r,openrouter_upstream_tag:undefined},response([ep])),false);
 assert.equal(calls,4);
});

test('unverified private chat does not expose a free account to arbitrary prompts',async()=>{
 const f=setup();await control(f.DB,true,null,NOW);
 f.env.ROVOR_HOSTED_ROUTE_POLICY=JSON.stringify([{...rule,private_chat_verified:false},rule2]);
 await f.worker.runOnce();
 const q=await handle(new Request(HUD+'/api/hud/chat/submit',{method:'POST',headers:{Authorization:'Bearer '+reader,Origin:HUD,'Content-Type':'application/json'},body:JSON.stringify({model:rule.route,messages:[{role:'user',content:'hello'}],context:false})}),f.env,NOW);
 assert.notEqual(q.status,202);assert.deepEqual(f.posts,[]);
});

test('STOP between definitive 429 and rotation prevents another provider claim',async()=>{
 const f=setup();const id=await f.enqueue(1);await control(f.DB,true,null,NOW);
 const j=(await(await f.request(path+'claim',{proofs:[proof(),proof(rule2)]})).json()).job;
 const lease={job_id:id,lease_token:j.lease_token};
 assert.equal((await(await f.request(path+'authorize',{...lease,proof:proof()})).json()).authorized,true);
 await control(f.DB,false,null,NOW);
 const r=await(await f.request(path+'retry',{...lease,http_status:429,error:'chat_rate_limited',proofs:[proof(rule2)]})).json();
 assert.equal(r.job,null);assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id).state,'failed');
 assert.equal(f.sqlite.prepare('SELECT rerouted FROM hud_hosted_workforce_rejections WHERE job_id=?').get(id).rerouted,0);
});
test('print mode reads exact approved route catalog, does not claim or infer',async()=>{
 const f=setup();const id=await f.enqueue(1);await control(f.DB,true,null,NOW);
 const ids=await f.worker.listEligible();assert.deepEqual(ids,[rule.route,rule2.route]);assert.equal(f.posts.length,0);
 assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id).state,'queued');
});

test('standing approval expiring between claim and authorization never starts a provider call',async()=>{
 const f=setup(),id=await f.enqueue(1);await control(f.DB,true,null,NOW);
 f.sqlite.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').run('a'.repeat(40),NOW-1000,NOW+1000);
 const job=(await(await f.request(path+'claim',{proofs:[proof()]})).json()).job;
 assert.equal(job.id,id);f.setNow(NOW+1001);
 const a=await(await f.request(path+'authorize',{job_id:id,lease_token:job.lease_token,proof:proof(rule,NOW+1001)})).json();
 assert.equal(a.authorized,false);
 assert.equal(f.sqlite.prepare('SELECT authorized_at FROM hud_hosted_workforce_claims WHERE job_id=?').get(id).authorized_at,null);
 const row=f.sqlite.prepare('SELECT state,error_code FROM hud_cloud_workforce_jobs WHERE id=?').get(id);
 assert.equal(row.state,'failed');assert.equal(row.error_code,'standing_approval_expired');assert.equal(f.posts.length,0);
});

test('concurrent rotation wins over a stale completed response; only the current exact receipt can finish',async()=>{
 const f=setup(),id=await f.enqueue(1);await control(f.DB,true,null,NOW);
 const first=(await(await f.request(path+'claim',{proofs:[proof(),proof(rule2)]})).json()).job;
 const old={job_id:id,lease_token:first.lease_token};
 assert.equal((await(await f.request(path+'authorize',{...old,proof:proof()})).json()).authorized,true);
 const result=(r,lease,request_id)=>({...lease,state:'complete',provider:r.provider,requested_model:r.route,actual_model:r.actual_model,
   tokens_input:7,tokens_output:5,cost_usd:0,request_id,output:'A reviewable draft'});
 const original=f.DB.batch.bind(f.DB);let rotated;
 f.DB.batch=async stmts=>{
  f.DB.batch=original;
  rotated=(await(await f.request(path+'retry',{...old,http_status:429,error:'chat_rate_limited',proofs:[proof(rule2)]})).json()).job;
  assert(rotated);
  return original(stmts);
 };
 const stale=await f.request(path+'result',result(rule,old,'old-req'));
 assert.equal(stale.status,409);
 assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id).state,'running');
 assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_usage').get().n,0);
 const current={job_id:id,lease_token:rotated.lease_token};
 assert.equal((await(await f.request(path+'authorize',{...current,proof:proof(rule2)})).json()).authorized,true);
 assert.equal((await f.request(path+'result',result(rule2,current,'new-req'))).status,200);
 const receipt=f.sqlite.prepare('SELECT provider,request_id FROM hud_hosted_workforce_usage WHERE job_id=?').get(id);
 assert.equal(receipt.provider,rule2.provider);assert.equal(receipt.request_id,'new-req');
});

test('a delayed failure cannot terminate a newly rotated lease',async()=>{
 const f=setup(),id=await f.enqueue(1);await control(f.DB,true,null,NOW);
 const first=(await(await f.request(path+'claim',{proofs:[proof(),proof(rule2)]})).json()).job;
 const old={job_id:id,lease_token:first.lease_token};
 assert.equal((await(await f.request(path+'authorize',{...old,proof:proof()})).json()).authorized,true);
 const original=f.DB.prepare.bind(f.DB);let rotated;
 f.DB.prepare=q=>{
  const stmt=original(q);
  if(q.startsWith('UPDATE hud_cloud_workforce_jobs SET state=?,finished_at=?,error_code=?')){
   const run=stmt.run.bind(stmt);
   stmt.run=async()=>{
    f.DB.prepare=original;
    rotated=(await(await f.request(path+'retry',{...old,http_status:429,error:'chat_rate_limited',proofs:[proof(rule2)]})).json()).job;
    assert(rotated);return run();
   };
  }
  return stmt;
 };
 const stale=await f.request(path+'result',{...old,state:'failed',error:'chat_upstream_failed'});
 assert.equal(stale.status,409);
 assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id).state,'running');
 assert.equal((await(await f.request(path+'authorize',{job_id:id,lease_token:rotated.lease_token,proof:proof(rule2)})).json()).authorized,true);
});

test('a stale authorization racing an authorized 429 rotation cannot open the newer lease',async()=>{
 const f=setup(),id=await f.enqueue(1);await control(f.DB,true,null,NOW);
 const first=(await(await f.request(path+'claim',{proofs:[proof(),proof(rule2)]})).json()).job;
 const old={job_id:id,lease_token:first.lease_token};
 const original=f.DB.prepare.bind(f.DB);let rotated;
 f.DB.prepare=q=>{
  const stmt=original(q);
  if(q.startsWith('UPDATE hud_hosted_workforce_claims SET authorized_at=?')){
   const run=stmt.run.bind(stmt);
   stmt.run=async()=>{
    f.DB.prepare=original;
    assert.equal((await(await f.request(path+'authorize',{...old,proof:proof()})).json()).authorized,true);
    rotated=(await(await f.request(path+'retry',{...old,http_status:429,error:'chat_rate_limited',proofs:[proof(rule2)]})).json()).job;
    assert(rotated);return run();
   };
  }
  return stmt;
 };
 const stale=await(await f.request(path+'authorize',{...old,proof:proof()})).json();
 assert.equal(stale.authorized,false);
 const claim=f.sqlite.prepare('SELECT route,authorized_at FROM hud_hosted_workforce_claims WHERE job_id=?').get(id);
 assert.equal(claim.route,rule2.route);assert.equal(claim.authorized_at,null);
 assert.equal((await(await f.request(path+'authorize',{job_id:id,lease_token:rotated.lease_token,proof:proof(rule2)})).json()).authorized,true);
});

test('an expired never-authorized claim is consumed without blocking the next job; authorized expiry remains uncertain',async()=>{
 const f=setup(),id=await f.enqueue(1),second=await f.enqueue(2);await control(f.DB,true,null,NOW);
 const first=(await(await f.request(path+'claim',{proofs:[proof()]})).json()).job;
 assert.equal(first.id,id);f.setNow(NOW+120001);
 const next=(await(await f.request(path+'claim',{proofs:[proof(rule,NOW+120001)]})).json()).job;
 assert.equal(next.id,second);
 const abandoned=f.sqlite.prepare('SELECT state,error_code FROM hud_cloud_workforce_jobs WHERE id=?').get(id);
 assert.equal(abandoned.state,'failed');assert.equal(abandoned.error_code,'hosted_claim_expired_before_authorization');
 assert.equal((await f.request(path+'authorize',{job_id:id,lease_token:first.lease_token,proof:proof(rule,NOW+120001)})).status,409);
 const a=await(await f.request(path+'authorize',{job_id:second,lease_token:next.lease_token,proof:proof(rule,NOW+120001)})).json();
 assert.equal(a.authorized,true);f.setNow(NOW+240002);await f.enqueue(3);
 const blocked=(await(await f.request(path+'claim',{proofs:[proof(rule,NOW+240002)]})).json());
 assert.equal(blocked.job,null);
 assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(second).state,'uncertain');
 assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_usage').get().n,0);
 assert.equal(f.posts.length,0);
});

test('scoped 429 retries honor STOP, cooldown, fresh leases and a two-retry ceiling',async()=>{
 const {retryScopedRejection,hostedDemand}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const f=setup(),db=f.sqlite,id='gc-patch-src-retry';
 db.prepare("UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?").run('a'.repeat(40),NOW,NOW+86400000);
 db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state) VALUES(?,?,'Mike','code_review','CSS','Edit',?,'v2',?,'queued')").run(id,id,'a'.repeat(40),NOW);
 const state=()=>db.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id).state;
 for(let i=0;i<3;i++){
  const n=NOW+i*1000000;
  db.prepare("UPDATE hud_cloud_workforce_jobs SET state='failed',error_code='chat_rate_limited',started_at=?,finished_at=? WHERE id=?").run(n,n+1,id);
  db.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,String(i).repeat(64),n+120000,'route','provider','model','connection',n);
  db.prepare('INSERT INTO hud_hosted_workforce_rejections VALUES(?,?,?,?,?,?,0)').run(id,'route','provider','connection',n+1,n+120001);
  db.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
  await retryScopedRejection(f.DB,n+950000,NOW);assert.equal(state(),'failed');
  db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
  assert.equal(await hostedDemand(f.DB,n+150000),'idle');
  await retryScopedRejection(f.DB,n+150000,NOW);assert.equal(state(),'failed');
  assert.equal(await hostedDemand(f.DB,n+950000),i<2?'pending':'idle');
  await retryScopedRejection(f.DB,n+950000,NOW);assert.equal(state(),i<2?'queued':'failed');
 }
 assert.equal(db.prepare('SELECT COUNT(*) n FROM hud_hosted_retry_history').get().n,2);
});

test('step receipts fence restarts, preserve completed output and refuse STOP',async()=>{
 const f=setup(),id=await f.enqueue(1);
 f.sqlite.prepare('INSERT INTO hud_job_plans(job_id,steps_json) VALUES(?,?)').run(id,JSON.stringify([{tool:'document'},{tool:'drive'}]));
 await control(f.DB,true,null,NOW);
 const post=async (op,body)=>(await f.request(path+op,body)).json();
 const j=(await post('claim',{proofs:[proof()]})).job;
 assert.equal(j.expires_at,NOW+60000);
 const lease={job_id:id,lease_token:j.lease_token};
 assert.equal((await post('authorize',{...lease,proof:proof()})).authorized,true);
 f.setNow(NOW+30000);
 assert.equal((await post('heartbeat',lease)).active,true);
 const answer={state:'complete',provider:rule.provider,requested_model:rule.route,actual_model:rule.actual_model,
  output:'One draft',request_id:'unit1',tokens_input:3,tokens_output:2,cost_usd:0};
 f.setNow(NOW+65000);
 const step=(step_index,checkpoint)=>post('heartbeat',{...lease,step_index,checkpoint});
 assert.equal((await step(0,answer)).active,true);
 assert.equal((await step(2)).active,false);
 assert.equal((await step(1)).active,true);
 assert.equal((await step(1)).active,false);
 assert.equal((await step(1,{key:'saved'})).active,true);
 assert.equal((await step(1,{key:'overwrite'})).active,false);
 f.setNow(NOW+90001);
 const resumed=(await post('claim',{proofs:[]})).job;
 assert.equal(resumed.completed,1);assert.deepEqual(resumed.answer,answer);
 assert.notEqual(resumed.lease_token,lease.lease_token);
 assert.equal((await post('heartbeat',lease)).active,false);
 const next={job_id:id,lease_token:resumed.lease_token};
 assert.equal((await post('result',{...next,...answer})).error,'unfinished_steps');
 await control(f.DB,false,null,NOW+90002);
 assert.equal((await post('heartbeat',{...next,step_index:2})).active,false);
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM hud_job_steps').get().n,2);
});
test('authenticated canonical state accepts measured values only and no stale allowance',async()=>{
 const f=setup();
 const get=async auth=>handle(new Request(HUD+'/api/hud/state',{headers:{Authorization:'Bearer '+auth}}),f.env,NOW);
 assert.equal((await get('wrong')).status,401);
 const report={at:NOW,rows:[{provider:'groq',calls:1,ok:1,tokens:12,limits:[
  {key:'requests_per_day',used:1,total:2,left:1,currency:null,reset:null}]}]};
 const reply=await f.request(path+'sample',{report,quota_at:NOW,analytics_requests:1,listed_models:1});
 assert.equal(reply.status,200);
 const data=await (await get(reader)).json();
 assert.equal(data.limits.length,1);assert.equal(data.limits[0].at,NOW);
 assert.equal(data.observed_at,new Date(NOW).toISOString());
 assert(!JSON.stringify(data).includes(markerHash));
 report.at-=900001;f.sqlite.prepare('UPDATE hud_omni_hosted SET report=?').run(JSON.stringify(report));
 assert.deepEqual((await (await get(reader)).json()).limits,[]);
});
test('atomic operator plan is immutable and rejects arbitrary executable tools',async()=>{
 const f=setup();
 const packet={approval:'trusted_canonical_owner_approval_v1',revision:'v2',job:{id:'gc-tool-test',task_id:'tool-test',employee:'Hank',kind:'research',title:'Review',prompt,source_commit:'a'.repeat(40),data_class:'public_repository'},
  plan:{lane:'prod',non_confidential:true,steps:[{tool:'shell'}]}};
 assert.equal((await intake(f.DB,packet,NOW)).status,400);
 packet.plan.steps=[{tool:'document'}];
 assert.equal((await intake(f.DB,packet,NOW)).status,201);
 assert.equal((await intake(f.DB,packet,NOW)).status,200);
 packet.plan.lane='rnd';
 assert.equal((await intake(f.DB,packet,NOW)).status,409);
});

test('long gateway 429 holds survive refresh and D1 readback without storing upstream text',async()=>{
 const f=setup(),id=await f.enqueue(1);await control(f.DB,true,null,NOW);f.setFault('429-long');
 assert.equal((await f.worker.runOnce()).state,'employee_rate_limited');
 const rows=f.sqlite.prepare('SELECT limit_source,retry_not_before,hint_kind FROM hud_hosted_rate_limit_evidence WHERE job_id=?').all(id);
 assert.equal(rows.length,2);
 for(const r of rows){assert.equal(r.limit_source,'unknown');assert.equal(r.retry_not_before,NOW+7200000);assert.equal(r.hint_kind,'gateway_retry_after');}
 const holds=f.sqlite.prepare('SELECT cooldown_until FROM hud_hosted_workforce_rejections WHERE job_id=?').all(id);
 assert(holds.every(row=>row.cooldown_until===NOW+7200000));
 const response=await handle(new Request(HUD+'/api/hud/workforce/status',{headers:{Authorization:'Bearer '+reader}}),f.env,NOW);
 const result=await response.json();const saved=result.items.find(x=>x.id===id);
 assert.equal(saved.rate_limit_source,'unknown');assert.equal(saved.rate_retry_not_before,NOW+7200000);
 assert(!JSON.stringify(result).includes('private upstream text'));
 assert(!JSON.stringify(result).includes('lease_digest'));
 f.setNow(NOW+3600000);f.setFault(null);await f.enqueue(2);
 await f.worker.runOnce();assert.equal(f.posts.length,2);
});
test('only explicit structured OpenRouter source and valid reset times survive projection',async()=>{
 const reset=NOW+300000;
 const body={error:{metadata:{limit_source:'openrouter_free_tier_per_minute',headers:{'X-RateLimit-Reset':String(reset)},raw:'sensitive!'}}};
 const got=await readHostedRateLimit(Response.json(body,{status:429,headers:{'Retry-After':'60'}}),'openrouter',NOW);
 assert.deepEqual(got,{limit_source:'openrouter_free_tier_per_minute',retry_not_before:reset,hint_kind:'openrouter_reset'});
 assert.deepEqual(normalizeHostedRateLimit(got,'openrouter',NOW),got);
 assert.deepEqual(normalizeHostedRateLimit(got,'groq',NOW),{limit_source:'unknown',retry_not_before:null,hint_kind:null});
 const wrapped={upstream_details:{error:{metadata:{limit_source:'upstream_provider_shared_pool'}}}};
 assert.deepEqual(await readHostedRateLimit(Response.json(wrapped,{status:429}),'openrouter',NOW),{limit_source:'upstream_provider_shared_pool',retry_not_before:null,hint_kind:null});
 for(const content of ['x'.repeat(20000),'{"error":{"message":"openrouter_free_tier_daily"}}','invalid json']){
  assert.deepEqual(await readHostedRateLimit(new Response(content,{status:429,headers:{'Retry-After':'999999'}}),'openrouter',NOW),{limit_source:'unknown',retry_not_before:null,hint_kind:null});
 }
 assert.deepEqual(await readHostedRateLimit(new Response('{}',{status:429,headers:{'Retry-After':new Date(reset).toUTCString()}}),'openrouter',NOW),{limit_source:'unknown',retry_not_before:reset,hint_kind:'gateway_retry_after'});
});
