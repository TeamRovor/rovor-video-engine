import {WALTER_REVIEW_PREFIX} from '../integrations/hud-cloud/supervisor-policy.mjs';
import './test_hud_hosted_requesty.mjs';
import './test_hud_native_code_tools.mjs';
import {preferPatchRoute,chooseHostedTaskRoute,verifiedReviewRouteEvidence,hostedProviderDispatches,preferVerifiedReviewYield,preferRecentlyResponsiveRoutes,preferRecentlyRateResponsiveRoutes,preferRecentlyDefinitiveResponsiveRoutes,preferDirectCorrectiveAuthor,highInvalidReceiptRoutes,preferVerifiedSourceAuthorAfterRepeatedInvalid} from '../integrations/hud-cloud/hosted-workforce.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {handle} from '../integrations/hud-cloud/worker.mjs';
import {intake,control,tick} from '../integrations/hud-cloud/approved-workforce.mjs';
import {createWorker,readConfig,completionReceipt,completionReceiptProblem,providerRequest,employeeInferenceBudget,workerMainStalled,WORKER_STALL_MS} from '../integrations/hud-cloud/railway-worker.mjs';
import {readHostedRateLimit,normalizeHostedRateLimit} from '../integrations/hud-cloud/hosted-rate-limit.mjs';
const HUD='https://rovor-hud-telemetry.rovordigital.workers.dev',OMNI='http://omniroute.railway.internal:20128';
const NOW=Date.parse('2026-12-22T07:55:00Z');
const writer='w'.repeat(48),reader='r'.repeat(48),key='k'.repeat(48),password='p'.repeat(64);
const marker='test****1234',markerHash=createHash('sha256').update(marker).digest('hex');
const rule={connection_key_marker_sha256:markerHash,route:'groq/openai/gpt-oss-20b',provider:'groq',actual_model:'openai/gpt-oss-20b',connection_id:'test-connection',hard_zero_cost:true,production_terms_verified:true,restricted_connection:true,no_fallback:true};
const rule2={connection_key_marker_sha256:markerHash,route:'cloudflare-ai/@cf/example',provider:'cloudflare-ai',actual_model:'@cf/example',connection_id:'test-connection-2',hard_zero_cost:true,production_terms_verified:true,restricted_connection:true,no_fallback:true};
// Exact specialist-capable alternate for review/source fixtures. The
// deliberately unrated rule2 remains valid for routine-only admission tests.
const reviewRule={...rule2,route:'cloudflare-ai/@cf/zai-org/glm-4.7-flash',actual_model:'@cf/zai-org/glm-4.7-flash',account_sha256:'e'.repeat(64),verified_at:NOW};
const configureKnownReviewer=f=>{f.sqlite.prepare('INSERT INTO hud_hosted_cf_bootstrap_route VALUES(1,?,?,?,?,?,?)').run(reviewRule.connection_id,markerHash,reviewRule.account_sha256,NOW,NOW,'fixture-review-key');return f;};
const prompt='Draft a bounded public engineering research plan.';
const proof=(r=rule,now=NOW)=>({route:r.route,connection_id:r.connection_id,connection_key_marker_sha256:markerHash,observed_at:r===reviewRule?NOW:now,...(r===reviewRule?{account_sha256:r.account_sha256,evidence:'cloudflare_default_free_no_subscriptions_v1'}:{})});
function setup(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(fs.readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 const DB={prepare(q){const stmt=sqlite.prepare(q);let args=[];const b={bind(...a){args=a;return b;},async first(){return stmt.get(...args)??null;},async all(){return{results:stmt.all(...args)};},async run(){return{meta:{changes:Number(stmt.run(...args).changes)}};}};return b;},async batch(stmts){sqlite.exec('BEGIN');try{const out=[];for(const stmt of stmts)out.push(await stmt.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
 const env={DB,ROVOR_AUTONOMOUS_CATALOG_ENABLED:'true',HUD_WRITER_TOKEN:writer,HUD_READER_TOKEN:reader,ROVOR_HOSTED_WORKFORCE:'1',ROVOR_HOSTED_ROUTE_POLICY:JSON.stringify([rule,rule2])};
 let now=NOW,remaining=200,secondRemaining=1000,posts=[],fault=null,catalogReads=0,logs=[];
 const request=(path,body={},auth=writer)=>handle(new Request(HUD+path,{method:'POST',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:JSON.stringify(body)}),env,now);
 const enqueue=async(i)=>{const id='gc-hosted-test-'+i;const r=await intake(DB,{approval:'trusted_canonical_owner_approval_v1',revision:'v2',job:{id,task_id:'hosted-test-'+i,employee:'Hank',kind:'research',title:'Bounded test job',prompt,source_commit:'a'.repeat(40),data_class:'public_repository'}},now);assert.equal(r.status,201);return id;};
 const send=async(url,opts)=>{
  if(url.startsWith(HUD)){assert.equal(opts.headers.Authorization,'Bearer '+writer);if(fault==='lost-result'&&url.endsWith('/hosted/result'))throw Error('lost');return handle(new Request(url,opts),env,now);}
  assert(url.startsWith(OMNI));const path=url.slice(OMNI.length);
  if(path==='/api/auth/login')return new Response('{}',{status:200,headers:{'Set-Cookie':'auth_token=only-in-test; Path=/'}});
  if(path==='/api/keys/test-key-id')return Response.json({key:key.slice(0,8)+'****'+key.slice(-4),isActive:true,isBanned:false,modelAccessMode:'restricted',allowedModels:[rule.route,rule2.route],allowedConnections:[rule.connection_id,rule2.connection_id],allowAutoCombos:false,autoResolve:false,allowedCombos:[],forcedModel:null,scopes:['inference']});
  if(path==='/api/providers')return Response.json({connections:[{id:rule.connection_id,provider:rule.provider,isActive:true,apiKey:marker},{id:rule2.connection_id,provider:rule2.provider,isActive:true,apiKey:marker}]});
  if(path.startsWith('/api/usage/'))throw Error('quota API must not be called');
  if(path==='/v1/models?prefix=canonical'){catalogReads++;return Response.json({data:[{id:rule.route,owned_by:rule.provider},{id:rule2.route,owned_by:rule2.provider}]});}
  assert.equal(path,'/v1/chat/completions');assert.equal(opts.headers.Authorization,'Bearer '+key);assert.equal(opts.headers['X-OmniRoute-No-Cache'],'true');
  const req=JSON.parse(opts.body),r=[rule,rule2].find(x=>x.route===req.model);
  assert.equal(opts.headers['x-omniroute-connection'],r.connection_id);posts.push(r.route);
  if(fault==='429-long')return new Response(JSON.stringify({error:{message:'private upstream text must not persist'}}),{status:429,headers:{'Retry-After':'7200'}});
  if(fault==='429-first-delay'&&r.provider==='groq'){now+=65000;return new Response('',{status:429});}
  if(fault==='429-first-late'&&r.provider==='groq'){now+=80000;return new Response('',{status:429});}
  if(fault==='upstream-abort')throw Error('private upstream information must not be logged');
  if(fault==='429'||(fault==='429-first'&&r.provider==='groq'))return new Response('',{status:429});
  const headers={'X-OmniRoute-Provider':r.provider,'X-OmniRoute-Model':r.actual_model,'X-OmniRoute-Tokens-In':'7','X-OmniRoute-Tokens-Out':'5','X-OmniRoute-Response-Cost':fault==='cost'?'0.0000000001':'0.0000000000','X-OmniRoute-Cache':'MISS','X-OmniRoute-Request-Id':'req-'+posts.length};
  return Response.json({model:r.actual_model,usage:{prompt_tokens:7,completion_tokens:5},choices:[{message:{content:'Concrete review draft'}}]},{headers});
 };
 const conf=readConfig({PRIVATE_HUD_ORIGIN:HUD,HUD_WRITER_TOKEN:writer,OMNIROUTE_API_KEY:key,OMNIROUTE_MANAGEMENT_PASSWORD:password,OMNIROUTE_API_KEY_ID:'test-key-id',ALLOWED_ROUTES:rule.route+','+rule2.route,AUTO_FALLBACK:'1'});
 const worker=createWorker(conf,{send,clock:()=>now,log:x=>logs.push(x)});return{DB,sqlite,env,enqueue,request,worker,posts,logs,setNow:v=>now=v,setRemaining:v=>remaining=v,setSecond:v=>secondRemaining=v,setFault:v=>fault=v,catalogReads:()=>catalogReads};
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
 assert.equal(f.catalogReads(),1,'already fresh alternate needs no second catalog refresh before recording definitive 429');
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
 const f=setup();assert.equal((await f.worker.runOnce()).state,'idle');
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
test('all nine provider IDs are structurally supported without any quota fields, but trial-only policy is withheld',async()=>{
 const f=setup();
 const supported=['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface'];
 const rules=supported.map((provider,i)=>({...rule,provider,route:provider+'/'+(provider==='openrouter'?'example/model:free':'example-model'),actual_model:provider==='openrouter'?'example/model:free':'example-model',connection_id:'fixture-'+i}));
 f.env.ROVOR_HOSTED_ROUTE_POLICY=JSON.stringify(rules);
 const p=await(await f.request(path+'policy')).json();assert.equal(p.routes.length,9);assert(p.routes.every(r=>!Object.hasOwn(r,'quota_key')));
 f.env.ROVOR_HOSTED_ROUTE_POLICY=JSON.stringify([{...rules[4],production_terms_verified:false}]);
 assert.equal((await(await f.request(path+'policy')).json()).routes.length,0);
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
 const original=f.DB.prepare.bind(f.DB),originalBatch=f.DB.batch.bind(f.DB);let rotated,intercept=false;
 f.DB.prepare=q=>{if(q.includes('UPDATE hud_hosted_workforce_claims SET authorized_at=?'))intercept=true;return original(q);};
 // Race after the stale caller read the lease, but before its atomic D1 batch
 // starts. The transaction cannot interleave another authorization internally.
 f.DB.batch=async stmts=>{
  if(intercept){
   f.DB.prepare=original;f.DB.batch=originalBatch;intercept=false;
   assert.equal((await(await f.request(path+'authorize',{...old,proof:proof()})).json()).authorized,true);
   rotated=(await(await f.request(path+'retry',{...old,http_status:429,error:'chat_rate_limited',proofs:[proof(rule2)]})).json()).job;
   assert(rotated);
  }
  return originalBatch(stmts);
 };
 const stale=await(await f.request(path+'authorize',{...old,proof:proof()})).json();
 assert.equal(stale.authorized,false);
 const claim=f.sqlite.prepare('SELECT route,authorized_at FROM hud_hosted_workforce_claims WHERE job_id=?').get(id);
 assert.equal(claim.route,rule2.route);assert.equal(claim.authorized_at,null);
 assert.equal((await(await f.request(path+'authorize',{job_id:id,lease_token:rotated.lease_token,proof:proof(rule2)})).json()).authorized,true);
 assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_batch_checks').get().n,0);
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
  await retryScopedRejection(f.DB,n+950000,NOW,[rule]);assert.equal(state(),'failed');
  db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
  assert.equal(await hostedDemand(f.DB,n+150000),'idle');
  await retryScopedRejection(f.DB,n+150000,NOW,[rule]);assert.equal(state(),'failed');
  assert.equal(await hostedDemand(f.DB,n+950000),i<2?'pending':'idle');
  await retryScopedRejection(f.DB,n+950000,NOW,[rule]);assert.equal(state(),i<2?'queued':'failed');
 }
 assert.equal(db.prepare('SELECT COUNT(*) n FROM hud_hosted_retry_history').get().n,2);
});

test('a definitive client operations 429 resumes the same active linked job without an artificial cap',async()=>{
 const {retryScopedRejection,findDueScopedRejection,hostedDemand}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const f=setup(),db=f.sqlite,id='gc-biz-client-operations-intake-v1',project='1cefd927-4346-4b7e-8fe0-0c84b77a51a1',at=NOW+950000;
 db.prepare("UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?").run('a'.repeat(40),NOW,NOW+86400000);
 db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const seed=(id)=>db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,started_at,finished_at,error_code) VALUES(?,?,'Gus','research','Intake','Original task',?,'v2',?,'failed',?,?,'chat_rate_limited')").run(id,id,'a'.repeat(40),NOW,NOW,NOW+1);
 seed(id);
 db.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'d'.repeat(64),NOW+120000,rule2.route,rule2.provider,rule2.actual_model,rule2.connection_id,NOW);
 db.prepare('INSERT INTO hud_hosted_workforce_rejections VALUES(?,?,?,?,?,?,0)').run(id,rule2.route,rule2.provider,rule2.connection_id,NOW+1,NOW+120001);
 db.prepare("INSERT INTO hud_hosted_rate_limit_evidence VALUES(?,?,?,'unknown',NULL,NULL)").run(id,'d'.repeat(64),NOW+1);
 assert.equal(await findDueScopedRejection(f.DB,at,NOW),null,'no active project link');
 db.prepare("INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,updated_at) VALUES(?,1,?,'Client','Intake','Intake','high','active','[]',?)").run(project,'1cefd927-4346-4b7e-8fe0-0c84b77a51a2',NOW);
 db.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(project,id,NOW);
 assert.equal(await findDueScopedRejection(f.DB,NOW+150000,NOW),null,'cooldown');
 for(let i=0;i<47;i++)seed('gc-cap-fixture-'+i);
 assert.equal(await hostedDemand(f.DB,at),'pending','historical attempts do not block a valid provider');
 db.prepare("UPDATE hud_cloud_workforce_jobs SET started_at=? WHERE id='gc-cap-fixture-0'").run(at-86400001);
 assert.equal(await hostedDemand(f.DB,at),'pending');
 const state=()=>db.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id).state;
 db.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
 await retryScopedRejection(f.DB,at,NOW,[rule]);assert.equal(state(),'failed');
 db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 db.prepare("UPDATE hud_project_revisions SET stage='closed' WHERE id=?").run(project);
 await retryScopedRejection(f.DB,at,NOW,[rule]);assert.equal(state(),'failed');
 db.prepare("UPDATE hud_project_revisions SET stage='active' WHERE id=?").run(project);
 await retryScopedRejection(f.DB,at,NOW,[rule]);assert.equal(state(),'queued');
 assert.equal(db.prepare('SELECT COUNT(*) n FROM hud_hosted_retry_history WHERE job_id=?').get(id).n,1);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM hud_hosted_rate_limit_evidence WHERE job_id=?').get(id).n,1);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_usage WHERE job_id=?').get(id).n,0);
 f.setNow(at);
 const claimed=(await(await f.request(path+'claim',{proofs:[proof(rule2,at),proof(rule,at)]})).json()).job;
 assert.equal(claimed.id,id);assert.equal(claimed.route.provider,rule.provider,'prefer a different admitted route after the definitive rejection');
 assert.deepEqual(f.posts,[]);
});

test('absolute definitive 429 evidence caps scoped requeues even when old retry history is incomplete; retired matrix is never retried',async()=>{
 const {retryScopedRejection,findDueScopedRejection}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const {RETIRED_MOBILE_MATRIX_OBJECTIVE}=await import('../integrations/hud-cloud/github-patch-gateway.mjs');
 const f=setup(),db=f.sqlite;
 db.prepare("UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?").run('a'.repeat(40),NOW,NOW+86400000);
 db.exec("UPDATE hud_cloud_workforce_control SET enabled=1");
 const seed=(id,prompt,task=id)=>{
  db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,started_at,finished_at,error_code) VALUES(?,?, 'Mike','code_review','CSS',?,?,'v2',?,'failed',?,?,'chat_rate_limited')").run(id,task,prompt,'a'.repeat(40),NOW,NOW,NOW+1);
  db.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'a'.repeat(64),NOW+120000,'route','provider','model','connection',NOW);
  db.prepare('INSERT INTO hud_hosted_workforce_rejections VALUES(?,?,?,?,?,?,0)').run(id,'route','provider','connection',NOW+1,NOW+120001);
 };
 const old='gc-patch-src-retired',child='wr-gc-patch-src-retired',exhausted='gc-patch-src-evidence',fresh='gc-patch-src-fresh';
 seed(old,RETIRED_MOBILE_MATRIX_OBJECTIVE);seed(child,'Review predecessor',old);
 seed(exhausted,'Current source');
 for(const key of ['a','b','c'])db.prepare("INSERT INTO hud_hosted_rate_limit_evidence VALUES(?,?,?,'unknown',NULL,NULL)").run(exhausted,key.repeat(64),NOW+1);
 // Historical evidence may predate the requeue-history table, but its immutable leases still count.
 assert.equal(await findDueScopedRejection(f.DB,NOW+950000,NOW),null);
 await retryScopedRejection(f.DB,NOW+950000,NOW,[rule]);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='queued'").get().n,0);
 seed(fresh,'New explicitly scoped source');
 assert.equal((await findDueScopedRejection(f.DB,NOW+950000,NOW)).id,fresh);
 await retryScopedRejection(f.DB,NOW+950000,NOW,[rule]);
 assert.equal(db.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(fresh).state,'queued');
 for(const id of [old,child,exhausted])assert.equal(db.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id).state,'failed');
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
test('repeated unclassified short gateway hints back off only the failing exact connection until a real receipt resets the streak',async()=>{
 const f=setup(),db=f.sqlite; await control(f.DB,true,null,NOW);
 const past=NOW-3600000;
 for(let i=0;i<5;i++){
  const id=await f.enqueue(100+i);
  db.prepare('INSERT INTO hud_hosted_workforce_rejections VALUES(?,?,?,?,?,?,1)').run(id,rule.route,rule.provider,rule.connection_id,past+i*180000,past+i*180000+120000);
  db.prepare("UPDATE hud_cloud_workforce_jobs SET state='failed',error_code='chat_rate_limited',finished_at=? WHERE id=?").run(past+i*180000,id);
 }
 const reject=async(i,at,hint)=>{
  f.setNow(at);const id=await f.enqueue(i);
  const c=(await(await f.request(path+'claim',{proofs:[proof(rule,at)]})).json()).job;assert.equal(c.id,id);
  const lease={job_id:id,lease_token:c.lease_token};
  assert.equal((await(await f.request(path+'authorize',{...lease,proof:proof(rule,at)})).json()).authorized,true);
  const r=await(await f.request(path+'retry',{...lease,http_status:429,error:'chat_rate_limited',rate_limit:{limit_source:'unknown',retry_not_before:at+hint,hint_kind:'gateway_retry_after'},proofs:[proof(rule,at),proof(rule2,at)]})).json();
  assert.equal(r.job.route.route,rule2.route,'other eligible provider still rotates');
  assert.equal((await(await f.request(path+'authorize',{job_id:id,lease_token:r.job.lease_token,proof:proof(rule2,at)})).json()).authorized,true);
  assert.equal((await f.request(path+'result',{job_id:id,lease_token:r.job.lease_token,state:'complete',provider:rule2.provider,requested_model:rule2.route,actual_model:rule2.actual_model,tokens_input:7,tokens_output:5,cost_usd:0,request_id:'alternate-'+i,output:'Bounded alternate result'})).status,200);
  return db.prepare('SELECT cooldown_until FROM hud_hosted_workforce_rejections WHERE job_id=? AND route=?').get(id,rule.route).cooldown_until;
 };
 assert.equal(await reject(200,NOW,1000),NOW+1800000);
 const recoveredAt=NOW+1800001;f.setNow(recoveredAt);const id=await f.enqueue(201);
 const c=(await(await f.request(path+'claim',{proofs:[proof(rule,recoveredAt)]})).json()).job;assert.equal(c.id,id);
 const lease={job_id:id,lease_token:c.lease_token};assert.equal((await(await f.request(path+'authorize',{...lease,proof:proof(rule,recoveredAt)})).json()).authorized,true);
 assert.equal((await f.request(path+'result',{...lease,state:'complete',provider:rule.provider,requested_model:rule.route,actual_model:rule.actual_model,tokens_input:7,tokens_output:5,cost_usd:0,request_id:'real-recovery',output:'Bounded recovered result'})).status,200);
 assert.equal(await reject(202,recoveredAt+1,1000),recoveredAt+1+120000);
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


test('expired account hold remains a per-job exclusion; choose the other current verified route before leasing',async()=>{
 const f=setup(),id=await f.enqueue(1);await control(f.DB,true,null,NOW);
 const db=f.sqlite;
 db.prepare('INSERT INTO hud_hosted_workforce_rejections VALUES(?,?,?,?,?,?,1)').run(id,rule.route,rule.provider,rule.connection_id,NOW-300000,NOW-180000);
 const onlyRejected=await(await f.request(path+'claim',{proofs:[proof()]})).json();
 assert.equal(onlyRejected.state,'no_verified_free_route_for_job');assert.equal(onlyRejected.job,null);
 assert.equal(db.prepare('SELECT state,started_at FROM hud_cloud_workforce_jobs WHERE id=?').get(id).state,'queued');
 assert.equal(db.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
 const chosen=await(await f.request(path+'claim',{proofs:[proof(),proof(rule2)]})).json();
 assert.equal(chosen.job.route.route,rule2.route);assert.equal(chosen.job.id,id);
 const auth=await(await f.request(path+'authorize',{job_id:id,lease_token:chosen.job.lease_token,proof:proof(rule2)})).json();
 assert.equal(auth.authorized,true);assert.deepEqual(f.posts,[]);
});

test('scoped requeue waits for a usable independently admitted route, preserving previous rotated rejection',async()=>{
 const {retryScopedRejection}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const f=setup(),db=f.sqlite,id='gc-patch-src-rotation-retry',at=NOW+950000;
 db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').run('a'.repeat(40),NOW,NOW+86400000);
 db.prepare('UPDATE hud_cloud_workforce_control SET enabled=1').run();
 db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,started_at,finished_at,error_code) VALUES(?,?,'Mike','code_review','CSS','Current review',?,'v2',?,'failed',?,?,'chat_rate_limited')").run(id,id,'a'.repeat(40),NOW,NOW,NOW+10);
 db.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'b'.repeat(64),NOW+120000,reviewRule.route,reviewRule.provider,reviewRule.actual_model,reviewRule.connection_id,NOW);
 db.prepare('INSERT INTO hud_hosted_workforce_rejections VALUES(?,?,?,?,?,?,1)').run(id,rule.route,rule.provider,rule.connection_id,NOW+1,NOW+120001);
 db.prepare('INSERT INTO hud_hosted_workforce_rejections VALUES(?,?,?,?,?,?,0)').run(id,reviewRule.route,reviewRule.provider,reviewRule.connection_id,NOW+10,NOW+120010);
 db.prepare("INSERT INTO hud_hosted_rate_limit_evidence VALUES(?,?,?,'unknown',NULL,NULL)").run(id,'a'.repeat(64),NOW+1);
 db.prepare("INSERT INTO hud_hosted_rate_limit_evidence VALUES(?,?,?,'unknown',NULL,NULL)").run(id,'b'.repeat(64),NOW+10);
 await retryScopedRejection(f.DB,at,NOW,[rule]);
 assert.equal(db.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id).state,'failed');
 assert.equal(db.prepare('SELECT COUNT(*) n FROM hud_hosted_retry_history').get().n,0);
 await retryScopedRejection(f.DB,at,NOW,[rule,reviewRule]);
 assert.equal(db.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id).state,'queued');
 assert.equal(db.prepare('SELECT route FROM hud_hosted_workforce_rejections WHERE job_id=?').get(id).route,rule.route);
 assert.equal(db.prepare('SELECT route FROM hud_hosted_retry_history WHERE job_id=?').get(id).route,reviewRule.route);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM hud_hosted_rate_limit_evidence WHERE job_id=?').get(id).n,2);
 assert.deepEqual(f.posts,[]);
});

test('a rejection recorded after selection prevents the atomic claim and leaves the job queued',async()=>{
 const f=setup(),id=await f.enqueue(1),db=f.sqlite;await control(f.DB,true,null,NOW);
 const batch=f.DB.batch.bind(f.DB);let calls=0;
 f.DB.batch=async stmts=>{
  if(++calls===2)db.prepare('INSERT INTO hud_hosted_workforce_rejections VALUES(?,?,?,?,?,?,0)').run(id,rule.route,rule.provider,rule.connection_id,NOW,NOW+120000);
  return batch(stmts);
 };
 const result=await(await f.request(path+'claim',{proofs:[proof()]})).json();
 assert.equal(result.job,null);assert.equal(result.state,'idle_or_safety_limited');
 const job=db.prepare('SELECT state,started_at FROM hud_cloud_workforce_jobs WHERE id=?').get(id);
 assert.equal(job.state,'queued');assert.equal(job.started_at,null);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
 assert.deepEqual(f.posts,[]);
});

test('a queued job excluded from the only verified route does not starve the later runnable job',async()=>{
 const f=setup(),first=await f.enqueue(1),second=await f.enqueue(2);await control(f.DB,true,null,NOW);
 const db=f.sqlite;
 db.prepare('INSERT INTO hud_hosted_workforce_rejections VALUES(?,?,?,?,?,?,1)').run(first,rule.route,rule.provider,rule.connection_id,NOW-300000,NOW-180000);
 const selected=await(await f.request(path+'claim',{proofs:[proof()]})).json();
 assert.equal(selected.job.id,second);assert.equal(selected.job.route.route,rule.route);
 const blocked=db.prepare('SELECT state,started_at,error_code FROM hud_cloud_workforce_jobs WHERE id=?').get(first);
 assert.equal(blocked.state,'queued');assert.equal(blocked.started_at,null);assert.equal(blocked.error_code,null);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims WHERE job_id=?').get(first).n,0);
 const lease={job_id:second,lease_token:selected.job.lease_token};
 assert.equal((await(await f.request(path+'authorize',{...lease,proof:proof()})).json()).authorized,true);
 assert.equal((await f.request(path+'result',{...lease,state:'complete',provider:rule.provider,requested_model:rule.route,actual_model:rule.actual_model,tokens_input:7,tokens_output:5,cost_usd:0,request_id:'runnable-exact',output:'Bounded fixture result'})).status,200);
 const next=await(await f.request(path+'claim',{proofs:[proof()]})).json();
 assert.equal(next.state,'no_verified_free_route_for_job');assert.equal(next.job,null);
 const other=await(await f.request(path+'claim',{proofs:[proof(rule2)]})).json();
 assert.equal(other.job.id,first);assert.equal(other.job.route.route,rule2.route);
 assert.deepEqual(f.posts,[]);
});

test('a still-active account cooldown blocks every queued job regardless of ordering',async()=>{
 const f=setup(),first=await f.enqueue(1),second=await f.enqueue(2);await control(f.DB,true,null,NOW);
 const db=f.sqlite;db.prepare('INSERT INTO hud_hosted_workforce_rejections VALUES(?,?,?,?,?,?,1)').run(first,rule.route,rule.provider,rule.connection_id,NOW,NOW+120000);
 const denied=await(await f.request(path+'claim',{proofs:[proof()]})).json();
 assert.equal(denied.state,'no_verified_free_route');assert.equal(denied.job,null);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='queued'").get().n,2);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
 assert.deepEqual(f.posts,[]);
});

// Pinned upstream getProviderAlias() and exact requested-model echo, no
// generalized alias matching or relaxation of model, usage or zero-cost checks.
test('receipt accepts canonical Cloudflare alias and exact requested-model echo only',()=>{
 const header={'X-OmniRoute-Provider':'cf','X-OmniRoute-Model':rule2.actual_model,'X-OmniRoute-Tokens-In':'7','X-OmniRoute-Tokens-Out':'5','X-OmniRoute-Response-Cost':'0.0000000000','X-OmniRoute-Cache':'MISS','X-OmniRoute-Request-Id':'fixture-cf'};
 const doc={model:rule2.route,usage:{prompt_tokens:7,completion_tokens:5},choices:[{message:{content:'A bounded answer.'}}]};
 assert.equal(completionReceipt(doc,new Headers(header),rule2).state,'complete');
 assert.equal(completionReceipt(doc,new Headers({...header,'X-OmniRoute-Provider':'cf-other'}),rule2).state,'failed');
 assert.equal(completionReceipt({...doc,model:'other'},new Headers(header),rule2).state,'failed');
 assert.equal(completionReceiptProblem(doc,new Headers({...header,'X-OmniRoute-Response-Cost':'0.0000000001'}),rule2),'zero_cost_not_attested');
 assert.equal(completionReceiptProblem({...doc,usage:{prompt_tokens:8,completion_tokens:5}},new Headers(header),rule2),'usage_token_mismatch');
 assert.equal(completionReceiptProblem(doc,new Headers({...header,'X-OmniRoute-Fallback-Attempts':'1'}),rule2),'fallback_detected');
 assert.equal(completionReceiptProblem(doc,new Headers({...header,'X-OmniRoute-Cache-Hit':'true'}),rule2),'cached_result');
});

test('Cloudflare Qwen remains a specialist and SEA-LION handles routine creative work',()=>{
 const cf=id=>({provider:'cloudflare-ai',route:'cloudflare-ai/'+id,actual_model:id});
 const qwen=cf('@cf/qwen/qwen3.8-27b'),sea=cf('@cf/aisingapore/gemma-sea-lion-v4-27b-it');
 const creative={employee:'Jane',kind:'creative'};
 assert.equal(chooseHostedTaskRoute(creative,[qwen,sea]),sea);
 assert.equal(chooseHostedTaskRoute({employee:'Mike',kind:'code_review'},[sea,qwen]),qwen);
 assert.equal(chooseHostedTaskRoute(creative,[qwen]),qwen,'retain the only verified available route');
});
test('exact Cloudflare Qwen text uses low reasoning without expanding its output allowance',()=>{
 const actual_model='@cf/qwen/qwen3.8-27b',route={provider:'cloudflare-ai',route:'cloudflare-ai/'+actual_model,actual_model};
 const request={model:route.route,max_tokens:2048,messages:[{role:'user',content:'Write the approved public copy.'}]};
 assert.deepEqual(providerRequest(route,request,false),{...request,reasoning_effort:'low'});
 assert.equal(providerRequest({...route,actual_model:'@cf/other'},request,false),request);
 assert.equal(providerRequest({...route,route:'cloudflare-ai/@cf/other'},request,false),request);
 const tool={...request,tools:[{type:'function'}]};assert.equal(providerRequest(route,tool,false),tool);
 const vision={...request,messages:[{role:'user',content:[{type:'text',text:'image'}]}]};assert.equal(providerRequest(route,vision,true),vision);
});
test('exact Groq production campaign requests use strict JSON shape without enabling tools or changing other providers',()=>{
 const mode={kind:'native_python_text',artifact_type:'html',service_content:'website'};
 const request={model:rule.route,stream:false,max_tokens:4096,messages:[{role:'system',content:'Return a JSON object.'},{role:'user',content:'Produce the approved public campaign copy.'}]};
 for(const actual_model of ['openai/gpt-oss-20b','openai/gpt-oss-120b']){
  const route={provider:'groq',route:'groq/'+actual_model,actual_model},input={...request,model:route.route};
  const result=providerRequest(route,input,false,mode);
  assert.deepEqual(result.response_format,{type:'json_schema',json_schema:{name:'rovor_campaign_copy',strict:true,schema:{type:'object',properties:{headline:{type:'string'},sections:{type:'array',items:{type:'string'}},next_action:{type:'string'}},required:['headline','sections','next_action'],additionalProperties:false}}});
  assert.equal(result.model,input.model);assert.equal(result.max_tokens,input.max_tokens);assert.equal(result.messages,input.messages);
  assert.equal(input.response_format,undefined);
  for(const [r,q,i,m] of [[route,input,true,mode],[route,{...input,stream:true},false,mode],[route,{...input,tools:[{type:'function'}]},false,mode],[route,{...input,tool_choice:'auto'},false,mode],[route,{...input,model:'different'},false,mode],[route,input,false,{...mode,service_content:'unrecognized'}],[{...route,actual_model:'other'},input,false,mode],[{...route,provider:'other'},input,false,mode]])assert.equal(providerRequest(r,q,i,m).response_format,undefined);
 }
});
test('only the exact admitted Cloudflare GLM route receives bounded low reasoning and answer allowance',()=>{
 const actual_model='@cf/zai-org/glm-4.7-flash',route={provider:'cloudflare-ai',route:'cloudflare-ai/'+actual_model,actual_model};
 const input={model:route.route,stream:false,max_tokens:1024,messages:[{role:'user',content:'Produce a real result.'}]};
 const adjusted=providerRequest(route,input);
 assert.deepEqual(adjusted,{...input,reasoning_effort:'low',max_tokens:4096});
 assert.equal(input.max_tokens,1024);
 assert.equal(providerRequest(rule,input),input);
 const groqInput={...input,model:rule.route};
 assert.deepEqual(providerRequest(rule,groqInput,true),{...groqInput,reasoning_effort:'low',max_tokens:4096});
 assert.deepEqual(providerRequest(rule,{...groqInput,max_tokens:2048},true),{...groqInput,reasoning_effort:'medium',max_tokens:4096});
 for(const content of ['How should we verify concentric-circle distortion after import?','Check a 100 px reference square.','Diagnose why the API fails.']){
  const analytical={...groqInput,messages:[{role:'user',content}]};
  assert.deepEqual(providerRequest(rule,analytical,true),{...analytical,reasoning_effort:'medium',max_tokens:4096});
 }
 const quick={...groqInput,messages:[{role:'user',content:'Make yourself useful.'}]};assert.equal(providerRequest(rule,quick,true).reasoning_effort,'low');
 assert.equal(providerRequest(rule,groqInput,false),groqInput);
 const ordinary={...groqInput,max_tokens:2048,messages:[{role:'system',content:'Approved employee guidance'},{role:'user',content:'Create the offline texture bundle validator.'}]};
 assert.deepEqual(providerRequest(rule,ordinary,false,null),{...ordinary,reasoning_effort:'low',max_tokens:4096});
 assert.equal(providerRequest(rule,{...ordinary,tools:[{type:'function'}]},false,null).max_tokens,2048);
 assert.equal(providerRequest(rule,ordinary,false,{kind:'native_python'}),ordinary);
 const independent={...ordinary,messages:[{role:'user',content:'You are Walter, ROVOR internal supervisor. Review the exact output.'}]};
 assert.equal(providerRequest(rule,independent,false,null),independent);
 const service={...ordinary,max_tokens:1800},serviceMode={kind:'native_python_text',artifact_type:'html',service_content:'Complete digital renovation'};
 assert.deepEqual(providerRequest(rule,service,false,serviceMode),{...service,reasoning_effort:'low',max_tokens:4096});
 assert.equal(providerRequest(rule,service,false,{...serviceMode,service_content:'unrecognized'}),service);
 assert.equal(providerRequest({...rule,actual_model:'other'},service,false,serviceMode),service);
 assert.equal(providerRequest(rule,{...service,tools:[{type:'function'}]},false,serviceMode).max_tokens,1800);

 const staticRequest={...input,max_tokens:4096,messages:[{role:'system',content:'Return only one complete editable static SVG document.'},{role:'user',content:'Verified original visual brief.'}]};
 assert.deepEqual(providerRequest(route,staticRequest,false,{kind:'native_python_text',artifact_type:'svg'}),{...staticRequest,reasoning_effort:'low',max_tokens:8192});
 assert.equal(providerRequest(route,staticRequest,false,{kind:'native_python_text',artifact_type:'csv'}).max_tokens,4096);
 assert.equal(providerRequest(route,staticRequest,true,{kind:'native_python_text',artifact_type:'svg'}).max_tokens,4096);
 // Long canonical independent review, with all other paths retaining the existing bound.
 const longReview={...input,max_tokens:2048,messages:[{role:'user',content:WALTER_REVIEW_PREFIX+'x'.repeat(4500)}]};
 assert.deepEqual(providerRequest(route,longReview,false,null),{...longReview,reasoning_effort:'low',max_tokens:8192});
 for(const [q,i,m] of [[longReview,true,null],[{...longReview,tools:[{type:'function'}]},false,null],[{...longReview,stream:true},false,null],[{...longReview,messages:[{role:'user',content:'x'.repeat(5000)}]},false,null],[{...longReview,messages:[{role:'user',content:WALTER_REVIEW_PREFIX+'short'}]},false,null],[longReview,false,{kind:'native_python'}]])assert.equal(providerRequest(route,q,i,m).max_tokens,4096);
 const or={provider:'openrouter',route:'openrouter/google/gemma-4-31b-it:free',actual_model:'google/gemma-4-31b-it:free'};
 const request={...staticRequest,model:or.route,provider:{allow_fallbacks:true,max_price:{prompt:1,completion:1}}};
 assert.deepEqual(providerRequest(or,request,false,{kind:'native_python_text',artifact_type:'html'}).provider,{only:['google-ai-studio'],allow_fallbacks:false,max_price:{prompt:0,completion:0}});
 assert.equal(providerRequest({...or,actual_model:'other'},request,false,{kind:'native_python_text',artifact_type:'html'}),request);
 assert.equal(providerRequest(or,request,false,{kind:'native_python_text',artifact_type:'csv'}),request);

 assert.equal(providerRequest({...route,actual_model:'@cf/other'},staticRequest,false,{kind:'native_python_text',artifact_type:'svg'}),staticRequest);
 assert.equal(providerRequest({...rule,actual_model:'other'},groqInput,true),groqInput);
 assert.equal(providerRequest({...route,actual_model:'@cf/other'},input),input);
 assert.equal(providerRequest({...route,route:'cloudflare-ai/other'},input),input);
 const headers=new Headers({'X-OmniRoute-Provider':'cf','X-OmniRoute-Model':actual_model,'X-OmniRoute-Tokens-In':'20','X-OmniRoute-Tokens-Out':'1024','X-OmniRoute-Response-Cost':'0.0000000000','X-OmniRoute-Cache':'MISS','X-OmniRoute-Request-Id':'fixture-cf-empty'});
 const reasoningOnly={model:route.route,usage:{prompt_tokens:20,completion_tokens:1024},choices:[{finish_reason:'length',message:{content:null,reasoning_content:'not an answer'}}]};
 assert.equal(completionReceiptProblem(reasoningOnly,headers,route),'response_text_missing');
 assert.equal(completionReceipt(reasoningOnly,headers,route).state,'failed');
});

test('Gemini route requires exact key/project lookup and a current unlinked billing account, never a listed-model assumption',async()=>{
 const {GEMINI_ROUTE,GEMINI_MODEL,GEMINI_FRESH_MS,geminiBinding,prepareGeminiBinding,verifyGeminiFreeProject,geminiSetupSummary,geminiConfigurationState}=await import('../integrations/hud-cloud/hosted-gemini-free.mjs');
 const f=setup(),project='example-project',key='AIza'+'x'.repeat(35),number='123456789012',token='oauth-fixture-read-only';
 Object.assign(f.env,{GEMINI_MONITOR_PROJECT:project,GEMINI_MONITOR_SERVICE_ACCOUNT_EMAIL:'monitor@'+project+'.iam.gserviceaccount.com',GEMINI_MONITOR_SERVICE_ACCOUNT_KEY:'-----BEGIN PRIVATE KEY-----fixture',GEMINI_API_KEY:key,ROVOR_HOSTED_GEMINI_MODEL:GEMINI_MODEL});
 for(const [field,value,state] of [['ROVOR_HOSTED_GEMINI_MODEL','wrong','model_not_enabled'],['GEMINI_API_KEY','invalid','inference_key_format_unconfirmed'],['GEMINI_MONITOR_PROJECT','!','monitor_project_unconfigured'],['GEMINI_MONITOR_SERVICE_ACCOUNT_EMAIL','wrong','monitor_identity_unconfirmed'],['GEMINI_MONITOR_SERVICE_ACCOUNT_KEY','wrong','monitor_credential_unconfigured']]){
  assert.equal(geminiConfigurationState({...f.env,[field]:value}),state);
 }
 assert.equal(geminiConfigurationState(f.env),'configured');
 assert.deepEqual(await geminiSetupSummary(f.env,NOW),{configuration:'configured',last_binding_state:null,last_binding_checked_at:null});
 let paid=false,foreign=false,catalog=true,redirect=false,scopes=[],reads=[];
 const tokenProvider=async(e,send,now,scope)=>{assert.equal(e,f.env);scopes.push(scope);return token;};
 const send=async(url,opt)=>{const u=new URL(url);reads.push(u.origin+u.pathname);assert.equal(opt.method,'GET');assert.equal(opt.redirect,'manual');
  if(u.origin==='https://apikeys.googleapis.com'){assert.equal(u.searchParams.get('keyString'),key);assert.equal(opt.headers.Authorization,'Bearer '+token);
   if(redirect)return new Response('',{status:302,headers:{Location:'https://evil.invalid'}});
   return Response.json({parent:'projects/'+number+'/locations/global',name:'projects/'+number+'/locations/global/keys/fixture-key'});}
  if(u.origin==='https://cloudresourcemanager.googleapis.com')return Response.json({name:'projects/'+number,projectId:foreign?'another-project':project,state:'ACTIVE'});
  if(u.origin==='https://cloudbilling.googleapis.com')return Response.json({name:'projects/'+project+'/billingInfo',projectId:project,billingEnabled:paid,...(paid?{billingAccountName:'billingAccounts/paid'}:{})});
  if(u.origin==='https://generativelanguage.googleapis.com'){assert.equal(opt.headers['x-goog-api-key'],key);return Response.json({name:'models/'+GEMINI_MODEL,supportedGenerationMethods:catalog?['generateContent']:[]});}
  throw Error('unrecognized call');
 };
 const marker=createHash('sha256').update(key.slice(0,8)+'****'+key.slice(-4)).digest('hex');
 const body={route:GEMINI_ROUTE,connection_id:'gemini-connection',connection_key_marker_sha256:marker,catalog_listed:true};
 assert.equal((await prepareGeminiBinding(f.env,body,NOW,send,tokenProvider)).status,409,'STOP denies all calls');
 assert.equal(reads.length,0);
 await control(f.DB,true,null,NOW);
 assert.equal((await prepareGeminiBinding(f.env,{...body,connection_key_marker_sha256:'f'.repeat(64)},NOW,send,tokenProvider)).status,409);
 assert.equal(reads.length,0);
 assert.equal((await geminiSetupSummary(f.env,NOW)).last_binding_state,'connection_identity_mismatch');
 foreign=true;assert.equal(await verifyGeminiFreeProject(f.env,NOW,send,tokenProvider),null);
 foreign=false;redirect=true;assert.equal(await verifyGeminiFreeProject(f.env,NOW,send,tokenProvider),null);
 redirect=false;catalog=false;assert.equal(await verifyGeminiFreeProject(f.env,NOW,send,tokenProvider),null);
 catalog=true;paid=true;assert.equal(await verifyGeminiFreeProject(f.env,NOW,send,tokenProvider),null);
 paid=false;
 redirect=true;assert.equal((await prepareGeminiBinding(f.env,body,NOW,send,tokenProvider)).status,409);
 assert.equal((await geminiSetupSummary(f.env,NOW)).last_binding_state,'key_lookup_unavailable');
 redirect=false;foreign=true;assert.equal((await prepareGeminiBinding(f.env,body,NOW,send,tokenProvider)).status,409);
 assert.equal((await geminiSetupSummary(f.env,NOW)).last_binding_state,'project_identity_mismatch');
 foreign=false;catalog=false;assert.equal((await prepareGeminiBinding(f.env,body,NOW,send,tokenProvider)).status,409);
 assert.equal((await geminiSetupSummary(f.env,NOW)).last_binding_state,'model_not_listed');
 catalog=true;
 const result=await prepareGeminiBinding(f.env,body,NOW,send,tokenProvider);
 assert.equal(result.status,200);assert.equal(result.body.inference_sent,false);assert.equal(result.body.route.route,GEMINI_ROUTE);
 const setupReceipt=await geminiSetupSummary(f.env,NOW);assert.deepEqual(setupReceipt,{configuration:'configured',last_binding_state:'verified',last_binding_checked_at:NOW});
 for(const sensitive of [key,project,body.connection_id,marker,token])assert(!JSON.stringify(setupReceipt).includes(sensitive));
 assert.equal(JSON.stringify(result).includes(key),false);
 assert.equal(JSON.stringify(result).includes(project),false);
 assert(scopes.includes('https://www.googleapis.com/auth/cloud-platform.read-only'));assert(scopes.includes('https://www.googleapis.com/auth/cloud-billing.readonly'));
 assert(!reads.some(x=>x.includes('generateContent')));
 assert.equal((await geminiBinding(f.env,NOW)).connection_id,body.connection_id);
 assert.equal(await geminiBinding(f.env,NOW+GEMINI_FRESH_MS+1),null);
 const {policyResponse,claimHosted,authorizeHosted,verifiedHostedChatRoutes}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const job=await f.enqueue(42);
 f.sqlite.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('bootstrap-connection','b'.repeat(64),NOW,NOW,'key-id');
 const policy=(await policyResponse(f.env,NOW)).body;
 const route=policy.routes.find(x=>x.route===GEMINI_ROUTE);assert(route);
 assert.equal(policy.bind_gemini,undefined);
 const renewal=(await policyResponse(f.env,NOW+45001)).body;assert.equal(renewal.bind_gemini,true);
 assert(renewal.routes.some(x=>x.route===GEMINI_ROUTE),'refresh requested before current proof expires');
 const stale=(await policyResponse(f.env,NOW+GEMINI_FRESH_MS+1)).body;assert.equal(stale.bind_gemini,true);assert(!stale.routes.some(x=>x.route===GEMINI_ROUTE),'expiry still excludes stale proof');

 const proof={route:GEMINI_ROUTE,connection_id:route.connection_id,connection_key_marker_sha256:route.connection_key_marker_sha256,project_sha256:route.project_sha256,observed_at:route.verified_at,evidence:route.evidence};
 assert.equal((await verifiedHostedChatRoutes(f.env,[{...proof,project_sha256:'f'.repeat(64)}],NOW)).length,0);
 const claimed=(await claimHosted(f.env,{proofs:[proof]},NOW)).body.job;assert.equal(claimed.id,job);
 const originalPrepare=f.DB.prepare.bind(f.DB);
 f.DB.prepare=q=>{const stmt=originalPrepare(q);if(q.includes('UPDATE hud_hosted_workforce_claims SET authorized_at=')){
  const original=stmt.run;stmt.run=async()=>{f.sqlite.exec('UPDATE hud_hosted_gemini_binding SET verified_at=0');return original();};
 }return stmt;};
 const denied=await authorizeHosted(f.env,{job_id:job,lease_token:claimed.lease_token,proof},NOW);
 assert.equal(denied.body.authorized,false,'billing proof invalidated during authorization must not grant a call');
 f.DB.prepare=originalPrepare;
 assert.equal(f.sqlite.prepare('SELECT authorized_at FROM hud_hosted_workforce_claims WHERE job_id=?').get(job).authorized_at,null);
 assert.equal((await policyResponse(f.env,NOW)).body.routes.some(x=>x.route===GEMINI_ROUTE),false);
 assert.equal((await prepareGeminiBinding(f.env,body,NOW+1,send,tokenProvider)).status,200);
 paid=true;assert.equal((await prepareGeminiBinding(f.env,body,NOW+2,send,tokenProvider)).status,409);
 assert.equal(await geminiBinding(f.env,NOW+2),null,'failed current proof invalidates even a fresh old lease');
 assert.equal((await geminiSetupSummary(f.env,NOW+2)).last_binding_state,'project_not_unbilled');
});

test('slow fresh account proof cannot consume the one authorized result window',async()=>{
 const f=setup(),id=await f.enqueue(1);await control(f.DB,true,null,NOW);
 const claimed=(await(await f.request(path+'claim',{proofs:[proof()]})).json()).job;
 const lease={job_id:id,lease_token:claimed.lease_token};
 f.setNow(NOW+60000);
 assert.equal((await(await f.request(path+'authorize',{...lease,proof:proof(rule,NOW+60000)})).json()).authorized,true);
 const before=f.sqlite.prepare('SELECT expires_at FROM hud_hosted_workforce_claims WHERE job_id=?').get(id).expires_at;assert.equal(before,NOW+180000);
 f.setNow(NOW+61000);assert.equal((await f.request(path+'authorize',{...lease,proof:proof(rule,NOW+61000)})).status,409);
 assert.equal(f.sqlite.prepare('SELECT expires_at FROM hud_hosted_workforce_claims WHERE job_id=?').get(id).expires_at,before);
 f.setNow(NOW+130000);
 const saved=await f.request(path+'result',{...lease,state:'complete',provider:rule.provider,requested_model:rule.route,actual_model:rule.actual_model,tokens_input:7,tokens_output:5,cost_usd:0,request_id:'slow-fixture',output:'Useful output fixture'});
 assert.equal(saved.status,200);assert.equal((await saved.json()).accepted,true);
 assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id).state,'needs_review');
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM hud_hosted_workforce_usage WHERE job_id=?').get(id).n,1);
});

test('rate limit after slow response reuses a still-fresh alternate before rotation',async()=>{
 const f=setup(),id=await f.enqueue(1);await control(f.DB,true,null,NOW);f.setFault('429-first-delay');
 assert.equal((await f.worker.runOnce()).state,'employee_complete');
 assert.deepEqual(f.posts,[rule.route,rule2.route]);assert.equal(f.catalogReads(),1);
 const saved=f.sqlite.prepare('SELECT provider FROM hud_hosted_workforce_usage WHERE job_id=?').get(id);
 assert.equal(saved.provider,rule2.provider);
});

test('live Gemini setup metadata preserves strict provider admission across UI and release checks',async()=>{
 const {hostedAdmissionEvidence}=await import('../dashboard/command-center/native-v8-9/mission-atlas.mjs');
 const f=setup();await control(f.DB,true,null,NOW);
 f.sqlite.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('bootstrap-connection','b'.repeat(64),NOW,NOW,'key-id');
 const {hostedRouteAdmissionSummary}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const response=await hostedRouteAdmissionSummary(f.env,NOW,true);
 assert.equal(response.status,200);
 const actual=response.body,gemini=actual.providers.find(p=>p.provider==='gemini');
 assert.equal(gemini.setup.configuration,'model_not_enabled');
 assert(hostedAdmissionEvidence(actual,NOW));
 assert.equal(hostedAdmissionEvidence(actual,NOW).rows.find(p=>p.provider==='gemini').policy,0);
 assert.equal(hostedAdmissionEvidence(actual,NOW).rows.find(p=>p.provider==='groq').dispatchCount24h,0);
 const badCount=structuredClone(actual);badCount.providers[0].dispatch_count_24h=-1;
 assert.equal(hostedAdmissionEvidence(badCount,NOW),null);
 const high=structuredClone(actual),busy=high.providers.find(p=>p.provider==='gemini');
 busy.dispatch_count_24h=1500;busy.output_count_30d=100001;busy.output_count_24h=1300;busy.last_output_at=NOW;
 const scale=hostedAdmissionEvidence(high,NOW);assert(scale);
 assert.equal(scale.rows.find(p=>p.provider==='gemini').dispatchCount24h,1500);
 assert.equal(scale.rows.find(p=>p.provider==='gemini').outputCount,100001);
 assert.equal(scale.rows.find(p=>p.provider==='gemini').outputCount24h,1300);
 for(const count of [1.5,-1,1000000001]){
  for(const key of ['dispatch_count_24h','output_count_30d','output_count_24h']){
   const invalid=structuredClone(high);invalid.providers.find(p=>p.provider==='gemini')[key]=count;
   assert.equal(hostedAdmissionEvidence(invalid,NOW),null);
  }
 }
 const missingTimestamp=structuredClone(high);missingTimestamp.providers.find(p=>p.provider==='gemini').last_output_at=null;
 assert.equal(hostedAdmissionEvidence(missingTimestamp,NOW),null);
 const changed=structuredClone(actual);changed.providers.find(p=>p.provider==='gemini').setup.configuration='unknown-secret';
 assert.equal(hostedAdmissionEvidence(changed,NOW),null);
 const other=structuredClone(actual);other.providers.find(p=>p.provider==='groq').setup=gemini.setup;
 assert.equal(hostedAdmissionEvidence(other,NOW),null);
});

test('Google authorization keys and standard keys use only the existing exact provider proof',async()=>{
 const {GEMINI_MODEL,GEMINI_ROUTE,geminiConfigurationState,geminiKeyMarkerShape,verifyGeminiFreeProject}=await import('../integrations/hud-cloud/hosted-gemini-free.mjs');
 const f=setup(),project='example-project',number='123456789012',token='oauth-fixture-read-only';
 const authKey='AQ.'+'b'.repeat(67);
 Object.assign(f.env,{GEMINI_MONITOR_PROJECT:project,GEMINI_MONITOR_SERVICE_ACCOUNT_EMAIL:'monitor@'+project+'.iam.gserviceaccount.com',GEMINI_MONITOR_SERVICE_ACCOUNT_KEY:'-----BEGIN PRIVATE KEY-----fixture',GEMINI_API_KEY:authKey,ROVOR_HOSTED_GEMINI_MODEL:GEMINI_MODEL});
 const masked=authKey.slice(0,8)+'****'+authKey.slice(-4);
 assert.equal(geminiConfigurationState(f.env),'configured');
 assert(geminiKeyMarkerShape(masked));assert(geminiKeyMarkerShape('AIzaabcd****abcd'));
 for(const malformed of ['x'.repeat(40),'AQ.short','AQ.'+'x'.repeat(510),'AQ.'+'x'.repeat(25)+'\n','AQ.'+'*'.repeat(24)]){
  assert.equal(geminiConfigurationState({...f.env,GEMINI_API_KEY:malformed}),'inference_key_format_unconfirmed');
  assert(!geminiKeyMarkerShape(malformed));
 }
 let paid=false;const calls=[];
 const send=async(url,opt)=>{const u=new URL(url);calls.push(u.origin+u.pathname);assert.equal(opt.method,'GET');assert.equal(opt.redirect,'manual');
  if(u.origin==='https://apikeys.googleapis.com'){assert.equal(u.searchParams.get('keyString'),authKey);return Response.json({parent:'projects/'+number+'/locations/global',name:'projects/'+number+'/locations/global/keys/fixture-key'});}
  if(u.origin==='https://cloudbilling.googleapis.com')return Response.json({name:'projects/'+project+'/billingInfo',projectId:project,billingEnabled:paid});
  if(u.origin==='https://cloudresourcemanager.googleapis.com')return Response.json({name:'projects/'+number,projectId:project,state:'ACTIVE'});
  if(u.origin==='https://generativelanguage.googleapis.com'){assert.equal(opt.headers['x-goog-api-key'],authKey);return Response.json({name:'models/'+GEMINI_MODEL,supportedGenerationMethods:['generateContent']});}
  throw Error('unexpected destination');
 };
 const proof=await verifyGeminiFreeProject(f.env,NOW,send,async()=>token);
 assert.equal(proof.marker,createHash('sha256').update(masked).digest('hex'));assert.equal(calls.length,4);assert(!JSON.stringify(proof).includes(authKey));assert(!calls.some(x=>x.includes('generateContent')));
 paid=true;assert.equal(await verifyGeminiFreeProject(f.env,NOW,send,async()=>token),null);
});

test('late 429 is durably recorded before refresh; next distinct job uses the remaining route',async()=>{
 const f=setup(),id=await f.enqueue(1);await control(f.DB,true,null,NOW);f.setFault('429-first-late');
 assert.equal((await f.worker.runOnce()).state,'employee_rate_limited');
 assert.deepEqual(f.posts,[rule.route]);assert.equal(f.catalogReads(),1);
 assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id).state,'failed');
 assert.equal(f.sqlite.prepare('SELECT rerouted FROM hud_hosted_workforce_rejections WHERE job_id=?').get(id).rerouted,0);
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM hud_hosted_workforce_usage WHERE job_id=?').get(id).n,0);
 const next=await f.enqueue(2);f.setFault(null);
 assert.equal((await f.worker.runOnce()).state,'employee_complete');
 assert.deepEqual(f.posts,[rule.route,rule2.route]);
 assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(next).state,'needs_review');
});
test('employee inference deadline reserves result time and uncertain transport is never logged as failure or retried',async()=>{
 assert.equal(employeeInferenceBudget(NOW,NOW),90000);
 assert.equal(employeeInferenceBudget(NOW,NOW+15000),80000);
 assert.equal(employeeInferenceBudget(NOW,NOW+95000),0);
 assert.equal(employeeInferenceBudget(NOW,NOW-1),0);
 const f=setup(),id=await f.enqueue(1);await control(f.DB,true,null,NOW);f.setFault('upstream-abort');
 assert.equal((await f.worker.runOnce()).state,'employee_uncertain');
 assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id).state,'uncertain');
 assert(f.logs.some(e=>e.event==='upstream_outcome_unknown'&&e.provider===rule.provider&&e.phase==='request_or_headers'));
 assert(f.logs.some(e=>e.event==='employee_uncertain'));assert(!f.logs.some(e=>e.event==='employee_failed'));
 assert(!JSON.stringify(f.logs).includes('private upstream information'));
 assert.deepEqual(f.posts,[rule.route]);assert.equal(f.sqlite.prepare('SELECT count(*) n FROM hud_hosted_workforce_usage').get().n,0);
});

test('provider-governed capacity admits ordinary and pinned work beyond old caps while preserving STOP',async()=>{
 const f=setup();await control(f.DB,true,null,NOW);
 f.sqlite.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').run('a'.repeat(40),NOW-1000,NOW+86400000);
 const history=f.sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,started_at,finished_at) VALUES(?,?,'Hank','research','History','Draft',?,'v2',?,'failed',?,?)");
 for(let i=0;i<24;i++)history.run('gc-hist-priority-'+i,'history-'+i,'a'.repeat(40),NOW,NOW,NOW);
 const generic=await f.enqueue('generic-at-cap');
 const prior=(await(await f.request(path+'claim',{proofs:[proof()]})).json()).job;assert.equal(prior.id,generic);
 await f.request(path+'authorize',{job_id:generic,lease_token:prior.lease_token,proof:proof()});
 f.sqlite.prepare("UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=? WHERE id=?").run(NOW,generic);
 const priority='gc-patch-src-'+'b'.repeat(40);
 f.sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review) VALUES(?,?,'Mike','code_review','Real source repair','Pinned public code replacement',?,'v2',?,'queued','not_recorded')").run(priority,'real-source','a'.repeat(40),NOW+1);
 f.sqlite.prepare('INSERT INTO hud_github_patch_task_sources(job_id,path,base_commit,blob_sha,snippet_sha256,snippet,start_line,end_line,authorized_at) VALUES(?,?,?,?,?,?,?,?,?)').run(priority,'dashboard/command-center/native-v8-9/hud-chat.js','a'.repeat(40),'b'.repeat(40),'c'.repeat(64),'public excerpt',1,1,NOW);
 const picked=(await(await f.request(path+'claim',{proofs:[proof()]})).json()).job;
 assert.equal(picked.id,priority);assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(generic).state,'failed');
 assert.equal((await(await f.request(path+'authorize',{job_id:priority,lease_token:picked.lease_token,proof:proof()})).json()).authorized,true);
 await control(f.DB,false,null,NOW+1);
 // Historical volume does not block an exact authorized source claim.
 const g=setup();await control(g.DB,true,null,NOW);
 const h=g.sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,started_at,finished_at) VALUES(?,?,'Hank','research','History','Draft',?,'v2',?,'failed',?,?)");
 for(let i=0;i<48;i++)h.run('gc-full-'+i,'full-'+i,'a'.repeat(40),NOW,NOW,NOW);
 const candidate='gc-patch-src-'+'d'.repeat(40);
 g.sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review) VALUES(?,?,'Mike','code_review','Real repair','Public code',?,'v2',?,'queued','not_recorded')").run(candidate,'full-source','a'.repeat(40),NOW);
 g.sqlite.prepare('INSERT INTO hud_github_patch_task_sources(job_id,path,base_commit,blob_sha,snippet_sha256,snippet,start_line,end_line,authorized_at) VALUES(?,?,?,?,?,?,?,?,?)').run(candidate,'dashboard/command-center/native-v8-9/hud-chat.js','a'.repeat(40),'b'.repeat(40),'c'.repeat(64),'public excerpt',1,1,NOW);
 assert.equal((await(await g.request(path+'claim',{proofs:[proof()]})).json()).job.id,candidate);
});

test('workforce chooses fit among exact available free routes and prefers an independent review provider',()=>{
 const groq={route:'groq/openai/gpt-oss-20b',provider:'groq'},cf={route:'cloudflare-ai/@cf/zai-org/glm-4.7-flash',provider:'cloudflare-ai'},gemini={route:'gemini/gemini-3.5-flash-lite',provider:'gemini'},openrouter={route:'openrouter/google/gemma-4-31b-it:free',provider:'openrouter'};
 const mike={id:'gc-patch-src-fixture',employee:'Mike',kind:'code_review'};
 assert.equal(chooseHostedTaskRoute(mike,[openrouter,gemini,groq,cf]),groq);
 assert.equal(chooseHostedTaskRoute(mike,[cf,groq,gemini,openrouter]),cf,'equally capable preserve rotation');
 const dispatches=new Map([['groq',14],['cloudflare-ai',4],['gemini',6]]);
 assert.equal(chooseHostedTaskRoute(mike,[groq,gemini,openrouter,cf],null,null,null,dispatches),cf,'equal capability prefers less used provider, never the less capable unused one');
 assert.equal(chooseHostedTaskRoute(mike,[groq,gemini,openrouter],null,null,null,dispatches),groq,'capability outranks usage');
 const walter={id:'wr-gc-patch-src-fixture',employee:'Walter',kind:'code_review'};
 assert.equal(chooseHostedTaskRoute(walter,[groq,cf,gemini], 'groq'),cf);
 assert.equal(chooseHostedTaskRoute(walter,[groq], 'groq'),groq,'only admitted route may still independently review');
 const proven=new Set([groq.route,gemini.route]),recentInvalid=new Set([gemini.route]);
 assert.equal(chooseHostedTaskRoute(walter,[groq,cf,gemini], 'groq',proven,null,dispatches),gemini,'demonstrated canonical review over equal static fit even when another provider has lower load');
 assert.equal(chooseHostedTaskRoute(walter,[groq,cf,gemini], 'groq',proven,recentInvalid),cf,'distinct review avoids recently invalid receipt if independent alternative exists');
 assert.equal(chooseHostedTaskRoute(walter,[groq,gemini], 'groq',proven,recentInvalid),gemini,'recent failure never overrides provider independence or removes only independent route');
 assert.equal(chooseHostedTaskRoute(mike,[cf,groq,gemini],null,proven,recentInvalid),cf,'review affinity does not change other work');

 assert.equal(chooseHostedTaskRoute({employee:'Saul',kind:'plan'},[groq,openrouter]),openrouter);
 const hank={employee:'Hank',kind:'research'},gus={employee:'Gus',kind:'plan'};
 assert.equal(chooseHostedTaskRoute(hank,[gemini,groq,cf,openrouter],null,null,null,dispatches),openrouter,'routine research can use an independently admitted comparable idle route');
 assert.equal(chooseHostedTaskRoute(gus,[groq,gemini,openrouter],null,null,null,dispatches),openrouter,'routine business planning distributes real work across current free providers');
 assert.equal(chooseHostedTaskRoute(hank,[gemini,groq,cf],null,null,null,dispatches),gemini,'no route can be invented when idle provider is not admitted');
 assert.equal(chooseHostedTaskRoute(hank,[gemini,openrouter],null,null,null,new Map([['gemini',6],['openrouter',4]])),gemini,'small load difference preserves best task affinity');
 assert.equal(chooseHostedTaskRoute(hank,[gemini,openrouter],null,null,null,null),gemini,'unknown activity retains best task affinity');
 assert.equal(chooseHostedTaskRoute(mike,[]),null);
});

test('review route preference uses genuine canonical zero-cost receipt or recent definitive rejection, not verdict bias or unknown outcome',async()=>{
 const f=setup(),db=f.sqlite;const source='a'.repeat(40),gemini='gemini/gemini-3.5-flash-lite';
 const rows=[
  ['wr-accepted','groq',rule.route,rule.actual_model,'ACCEPT\nThe exact replacement preserves controls.','walter_accepted',NOW-1000,false],
  ['wr-escalated','gemini',gemini,'gemini-3.5-flash-lite','ESCALATE\nThis change would break navigation.','walter_escalated',NOW-2000,false],
  ['wr-prose','cloudflare-ai',rule2.route,rule2.actual_model,'I think maybe it works.','walter_escalated',NOW-3000,false],
  ['wr-wrong-digest','openrouter','openrouter/example:free','example:free','ACCEPT\nThe exact code looks good.','walter_accepted',NOW-4000,true],
 ];
 for(const [id,provider,route,model,output,error,at,wrong] of rows){
  const hash=wrong?'b'.repeat(64):createHash('sha256').update(output).digest('hex');
  db.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,error_code,human_review)
   VALUES(?,?,'Walter','code_review','Review','Public code',?,'v2',?,?,?,'needs_review',?,?,?,?,'not_recorded')`)
   .run(id,'parent-'+id,source,at-2000,at-1000,at,model,output,hash,error);
  db.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,0)').run(id,hash,provider,route,model,5,4,at,'req-'+id);
 }
 for(const [id,state,error,route,provider,model,at] of [
  ['wr-invalid','failed','invalid_receipt',gemini,'gemini','gemini-3.5-flash-lite',NOW-1000],
  ['wr-unknown','uncertain','chat_upstream_unavailable',rule.route,'groq',rule.actual_model,NOW-1000],
  ['wr-old','failed','invalid_receipt',rule2.route,'cloudflare-ai',rule2.actual_model,NOW-3600001]]){
  db.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,error_code,human_review)
   VALUES(?,?,'Walter','code_review','Review','Public code',?,'v2',?,?,?, ?,?,'not_recorded')`).run(id,'parent-'+id,source,at-2000,at-1000,at,state,error);
  db.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'c'.repeat(64),at+1000,route,provider,model,'fixture-'+id,at-500);
 }
 const evidence=await verifiedReviewRouteEvidence(f.DB,NOW);
 assert.deepEqual([...evidence.proven].sort(),[gemini,rule.route].sort(),'actual canonical acceptance and escalation count equally');
 assert.deepEqual([...evidence.recentInvalid],[gemini],'unknown and old failures are not definite recent invalid receipts');
 assert.equal(f.posts.length,0,'historical affinity never sends inference');
});

test('metered malformed reviews lose priority only to an exact healthy independent model',async()=>{
 const f=setup(),db=f.sqlite,source='a'.repeat(40);
 const bazaar={provider:'bazaarlink',route:'bazaarlink/qwen/qwen3.7-flash:free',actual_model:'qwen/qwen3.7-flash:free',connection_id:'bazaar-fixture'};
 const job={id:'wr-gc-native-python-'+'1'.repeat(32),employee:'Walter',kind:'checklist'};
 let i=0;
 const save=(r,output,error,at=NOW-1000,kind='checklist',wrong=false)=>{
  const id='wr-yield-'+(++i),digest=wrong?'b'.repeat(64):createHash('sha256').update(output).digest('hex');
  db.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,error_code,human_review)
   VALUES(?,?,'Walter',?,'Review','Public file',?,'v2',?,?,?,'needs_review',?,?,?,?,'not_recorded')`).run(id,'parent-'+id,kind,source,at-2000,at-1000,at,r.actual_model,output,digest,error);
  db.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,0)').run(id,digest,r.provider,r.route,r.actual_model,5,4,at,'req-'+id);
  db.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'c'.repeat(64),at+1000,r.route,r.provider,r.actual_model,r.connection_id,at-500);
 };
 for(let n=0;n<4;n++)save(bazaar,'ESCALATE The file lacks the requested heading.','walter_escalated');
 for(let n=0;n<6;n++)save(bazaar,'ACCEPT\nThe exact requested visual is saved.','walter_accepted');
 for(let n=0;n<4;n++)save(rule,n%2?'ACCEPT\nThe requested fields are present.':'ESCALATE\nThe proposed headline needs revision.',n%2?'walter_accepted':'walter_escalated');
 for(let n=0;n<5;n++)save(rule2,'ACCEPT\nThe exact file is useful.','walter_accepted',NOW-86400001);
 for(let n=0;n<5;n++)save(rule2,'ACCEPT\nThe exact file is useful.','walter_accepted',NOW-1000,'code_review');
 for(let n=0;n<5;n++)save(rule2,'ACCEPT\nThe exact file is useful.','walter_accepted',NOW-1000,'checklist',true);
 const decide=(routes,selected=bazaar,parent='cloudflare-ai',invalid=null)=>preferVerifiedReviewYield(f.DB,job,routes,selected,parent,new Map(),invalid,NOW);
 assert.equal(await decide([bazaar,rule,rule2]),rule,'both explicit decisions count, malformed label does not');
 assert.equal(await decide([bazaar,rule2]),bazaar,'old, other-kind and wrong-digest evidence cannot vote');
 assert.equal(await decide([bazaar,{...rule,connection_id:'other'}]),bazaar,'different account is not comparable');
 assert.equal(await decide([bazaar,rule],bazaar,'groq'),bazaar,'independence wins');
 assert.equal(await decide([bazaar,rule],bazaar,'cloudflare-ai',new Set([rule.route])),bazaar,'recent definitive failure still respected');
 assert.equal(await decide([bazaar]),bazaar,'sole route remains eligible');
 assert.equal(await decide([bazaar,rule],rule),rule,'healthy chosen route unchanged');
 assert.equal(f.posts.length,0,'no inference for selection proof');
});
test('workforce balancing reads each authorized attempt once, never unclaimed or future work',async()=>{
 const f=setup(),db=f.sqlite;
 const insert=db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state) VALUES(?,?,'Hank','research','Test','Public',?,'v2',?,'failed')");
 for(const id of ['one','two','three','old','future','pending'])insert.run(id,id,'a'.repeat(40),NOW-2*86400000);
 const lease=db.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)');
 const reject=db.prepare('INSERT INTO hud_hosted_workforce_rejections VALUES(?,?,?,?,?,?,?)');
 lease.run('one','a'.repeat(64),NOW,rule.route,rule.provider,rule.actual_model,rule.connection_id,NOW-1000);
 reject.run('one',rule.route,rule.provider,rule.connection_id,NOW-900,NOW,0);
 lease.run('two','b'.repeat(64),NOW,rule2.route,rule2.provider,rule2.actual_model,rule2.connection_id,NOW-1000);
 reject.run('two',rule.route,rule.provider,rule.connection_id,NOW-900,NOW,1);
 db.prepare('INSERT INTO hud_hosted_retry_history VALUES(?,?,?,?,?,?,?,?,?,?,?)').run('three','c'.repeat(64),rule.route,rule.provider,rule.connection_id,rule.actual_model,NOW-5000,NOW-3000,NOW-4000,NOW-1000,NOW);
 for(const [id,at] of [['old',NOW-86400001],['future',NOW+1],['pending',null]])lease.run(id,'d'.repeat(64),NOW,rule.route,rule.provider,rule.actual_model,rule.connection_id,at);
 const counts=await hostedProviderDispatches(f.DB,NOW);
 assert.deepEqual([...counts].sort(),[['cloudflare-ai',1],['groq',3]]);
 const exact=await hostedProviderDispatches(f.DB,NOW,true);
 assert.equal(exact.get('groq'),3);assert.equal(exact.get(rule.route),3);
 assert.equal(exact.get('cloudflare-ai'),1);assert.equal(exact.get(rule2.route),1);
 assert.equal(await hostedProviderDispatches({prepare(){throw Error('unavailable');}},NOW),null);
});

test('routine Cloudflare balancing preserves the shared free allowance and does not drop large real histories',async()=>{
 const gemma={provider:'cloudflare-ai',route:'cloudflare-ai/@cf/google/gemma-4-26b-a4b-it'},mistral={provider:'cloudflare-ai',route:'cloudflare-ai/@cf/mistralai/mistral-small-3.1-24b-instruct'},job={employee:'Gus',kind:'plan'};
 const counts=new Map([[gemma.route,2],[mistral.route,1]]);
 assert.equal(chooseHostedTaskRoute(job,[mistral,gemma],null,null,null,counts),gemma,'less capacity consumed for equal-fit work');
 counts.set(gemma.route,10);
 assert.equal(chooseHostedTaskRoute(job,[gemma,mistral],null,null,null,counts),mistral,'other capable model still gets work');
 assert.equal(chooseHostedTaskRoute(job,[gemma,mistral],null,null,null,counts,new Set([mistral.route])),gemma,'recent invalid route is not favored');
 assert.equal(chooseHostedTaskRoute(job,[mistral],null,null,null,counts),mistral,'no artificial cap or new hold');
 const db={prepare(){return {bind(){return {async all(){return {results:[{provider:'groq',route:rule.route,count:1500},{provider:'cloudflare-ai',route:rule2.route,count:1300}]}}}}}}};
 const actual=await hostedProviderDispatches(db,NOW,true);
 assert.equal(actual.get('groq'),1500);assert.equal(actual.get(rule.route),1500);assert.equal(actual.get('cloudflare-ai'),1300);
});

test('Gemma uses the generous bound free capacity for small equally capable jobs',()=>{
 const project_sha256='b'.repeat(64),gemma={provider:'gemini',route:'gemini/gemma-4-26b-a4b-it',project_sha256},flash={provider:'gemini',route:'gemini/gemini-3.5-flash-lite',project_sha256};
 const job={employee:'Gus',kind:'plan',prompt:'Write a concise public client handoff checklist.'},counts=new Map([['gemini',5],[gemma.route,5],[flash.route,1]]);
 assert.equal(chooseHostedTaskRoute(job,[flash,gemma],null,null,null,counts),gemma,'higher-headroom matched model instead of repeatedly consuming smaller allowance');
 assert.equal(chooseHostedTaskRoute({...job,prompt:'x'.repeat(12001)},[gemma,flash],null,null,null,counts),flash,'large prompt preserves ordinary selection');
 assert.equal(chooseHostedTaskRoute(job,[gemma,flash],null,null,null,counts,new Set([gemma.route])),flash,'real failures override preference');
 assert.equal(chooseHostedTaskRoute(job,[{...gemma,project_sha256:null},flash],null,null,null,counts),flash,'no claim for an unbound route');
 assert.equal(chooseHostedTaskRoute(job,[{...gemma,project_sha256:'c'.repeat(64)},flash],null,null,null,counts),flash,'no relative capacity assumption between different projects');
 assert.equal(chooseHostedTaskRoute({employee:'Mike',kind:'code_review',prompt:job.prompt},[gemma,flash],null,null,null,counts),flash,'code affinity unchanged');
 assert.equal(chooseHostedTaskRoute(job,[flash],null,null,null,counts),flash,'sole eligible route remains');
});

test('routine equal-fit siblings share exact-model work without multiplying provider capacity',()=>{
 const flash={provider:'gemini',route:'gemini/gemini-3.5-flash-lite'};
 const gemma26={provider:'gemini',route:'gemini/gemma-4-26b-a4b-it'};
 const gemma31={provider:'gemini',route:'gemini/gemma-4-31b-it'};
 const competing={provider:'openrouter',route:'openrouter/google/gemma-4-31b-it:free'};
 const ordinary={employee:'Gus',kind:'plan'};
 const counts=new Map([['gemini',8],[flash.route,7],[gemma26.route,1],['openrouter',8]]);
 assert.equal(chooseHostedTaskRoute(ordinary,[flash,gemma26,gemma31,competing],null,null,null,counts),gemma31);
 assert.equal(chooseHostedTaskRoute(ordinary,[flash,gemma26],null,null,null,counts),gemma26);
 assert.equal(chooseHostedTaskRoute(ordinary,[flash,gemma26,gemma31],null,null,null,counts,new Set([gemma31.route])),gemma26);
 assert.equal(chooseHostedTaskRoute(ordinary,[flash,gemma26,gemma31,competing],null,null,null,new Map([...counts,['openrouter',0]])),competing);
 assert.equal(chooseHostedTaskRoute({employee:'Hank',kind:'research'},[flash,gemma26,gemma31],null,null,null,counts),flash,'higher affinity still wins');
 assert.equal(chooseHostedTaskRoute({employee:'Mike',kind:'code_review'},[flash,gemma26,gemma31],null,null,null,counts),flash,'code path remains unchanged');
});

test('patch receipt failure only breaks equal code ties for a bounded time on that connection',async()=>{
 const f=setup(),db=f.sqlite,cf={route:'cloudflare-ai/@cf/zai-org/glm-4.7-flash',connection_id:'cf1'},groq={route:'groq/openai/gpt-oss-20b',connection_id:'g1'},routes=[cf,groq];
 const add=(id,r,at,state='failed')=>{
  db.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,error_code,human_review)
   VALUES(?,?,'Mike','code_review','Patch','Public code',?,'v2',?,?,?,?,'invalid_receipt','not_recorded')`).run(id,id,'a'.repeat(40),at-2000,at-1000,at,state);
  const [provider,...model]=r.route.split('/');
  db.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'c'.repeat(64),at+1000,r.route,provider,model.join('/'),r.connection_id,at-500);
 };
 add('gc-patch-src-old',groq,NOW-3600001);
 add('gc-patch-src-unknown',groq,NOW-2000,'uncertain');
 add('gc-patch-src-rejected',cf,NOW-1000);
 assert.deepEqual(await preferPatchRoute(f.DB,routes,NOW),[groq]);
 assert.deepEqual(await preferPatchRoute(f.DB,[cf],NOW),[cf]);
 assert.equal(await preferPatchRoute(f.DB,routes,NOW+3600001),routes);
 assert.equal(await preferPatchRoute(f.DB,routes,null),routes);
 assert.equal((await preferPatchRoute(f.DB,[{...cf,connection_id:'new'},groq],NOW)).length,2);
 add('gc-patch-src-both',groq,NOW);
 assert.equal(await preferPatchRoute(f.DB,routes,NOW),routes);
 assert.equal(f.posts.length,0);
});

import {maintainObjectiveWork,objectiveCandidates,objectiveWorkStatus} from '../integrations/hud-cloud/objective-work.mjs';
import {claimHosted as claimObjective,authorizeHosted as authorizeObjective,finishHosted as finishObjective} from '../integrations/hud-cloud/hosted-workforce.mjs';
const objectiveProject='a8c81b20-2dd6-4cf6-a839-881339d22901';
const objectiveCommit='d'.repeat(40);
function objectiveFixture(){
 const f=setup(),d=f.sqlite;
 d.prepare("INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)").run('bootstrap-connection','b'.repeat(64),NOW,NOW,'key-id');
 d.prepare("UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1").run('a'.repeat(40),NOW-1000,NOW+86400000);
 d.prepare("UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1").run();
 d.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(NOW);
 d.prepare("INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,updated_at) VALUES(?,2,?,'Operating system','DO NOT SEND PRIVATE PROJECT CONTENT','Keep working','high','active','[]',?)").run(objectiveProject,'a8c81b20-2dd6-4cf6-a839-881339d22903',NOW);
 f.env.ROVOR_HUD_RELEASE_SHA=objectiveCommit;
 const packet={id:'fresh-public-delivery',title:'Complete a public business deliverable',priority:1,status:'active',owner:'ROVOR',scopes:['subsystem:public-copy'],depends_on:[],updated_at:new Date(NOW-10).toISOString(),cloud_inference:{revision:'v2',approved_for_cloud:true,data_class:'public_repository',employee:'Saul',kind:'plan',prompt:'Write the actual concise public FAQ; do not publish.'}};
 const tasks={tasks:[packet]}, routing={tasks:{[packet.id]:{lane:'sales',requires:[],objective:'win-qualified-clients'}}};
 let reads=0;
 const send=async(url,opts)=>{reads++;assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');assert(url.startsWith('https://raw.githubusercontent.com/TeamRovor/rovor-video-engine/'+objectiveCommit+'/'));return Response.json(url.endsWith('/tasks.json')?tasks:routing);};
 return {...f,packet,tasks,routing,send,reads:()=>reads};
}
test('fresh approved objective traverses existing hosted claim, authorization, zero-cost saved result and project link',async()=>{
 const f=objectiveFixture();
 assert.deepEqual(await maintainObjectiveWork(f.env,NOW,24,f.send),{state:'objective_queued',queued:true});
 const a=f.sqlite.prepare('SELECT * FROM hud_project_objective_assignments').get(),j=f.sqlite.prepare('SELECT * FROM hud_cloud_workforce_jobs').get();
 assert.equal(j.id,a.job_id);assert.equal(j.task_id,f.packet.id);assert.equal(j.revision,'v2');assert.equal(j.prompt,f.packet.cloud_inference.prompt);assert.equal(j.source_commit,objectiveCommit);
 assert.equal(f.sqlite.prepare('SELECT project_id FROM hud_project_assignment_links WHERE job_id=?').get(j.id).project_id,objectiveProject);
 assert(!j.prompt.includes('DO NOT SEND PRIVATE'));
 assert.equal((await claimObjective(f.env,{proofs:[]},NOW)).body.state,'no_verified_free_route');
 const c=(await claimObjective(f.env,{proofs:[proof()]},NOW)).body.job;
 assert.equal(c.id,j.id);
 const auth=await authorizeObjective(f.env,{job_id:c.id,lease_token:c.lease_token,proof:proof()},NOW+5);
 assert.equal(auth.body.authorized,true);
 const result=await finishObjective(f.env,{job_id:c.id,lease_token:c.lease_token,state:'complete',provider:rule.provider,actual_model:rule.actual_model,requested_model:rule.route,tokens_input:7,tokens_output:5,cost_usd:0,request_id:'objective-fixture-receipt',output:'Actual FAQ draft.'},NOW+10);
 assert.equal(result.body.accepted,true);
 assert.equal((await objectiveWorkStatus(f.DB)).last_assignment.positive_zero_cost_receipt,true);
 assert.equal((await maintainObjectiveWork(f.env,NOW+2000,24,f.send)).state,'already_attempted');
 assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,1);
 assert.equal((await maintainObjectiveWork(f.env,NOW+3000,24,f.send)).state,'already_attempted');assert.equal(f.reads(),4,'immutable exhausted release cached');
});
test('retired campaign history is retained but never projected as current objective work',async()=>{
 const f=objectiveFixture(),d=f.sqlite;
 assert.equal((await maintainObjectiveWork(f.env,NOW,24,f.send)).state,'objective_queued');
 const {job_id}=d.prepare('SELECT job_id FROM hud_project_objective_assignments').get();
 d.prepare("UPDATE hud_project_objective_assignments SET task_id='service-catalog-post-2027-01-30' WHERE job_id=?").run(job_id);
 d.prepare("UPDATE hud_cloud_workforce_jobs SET task_id='service-catalog-post-2027-01-30',title='2027-01-30 | Recognizable branding at thumbnail size for a bakery',state='needs_review',finished_at=? WHERE id=?").run(NOW,job_id);
 assert.equal((await objectiveWorkStatus(f.DB,NOW+1)).last_assignment,null);
 assert.equal(d.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(job_id).state,'needs_review','historical receipt remains unchanged');
 const {status}=await import('../integrations/hud-cloud/approved-workforce.mjs');
 const activeView=await status(f.DB,NOW+2,true,{...f.env,ROVOR_AUTONOMOUS_CATALOG_ENABLED:'false'});assert.equal(activeView.status,200);
 assert(!activeView.body.items.some(x=>x.id===job_id),'retired work is not a live workforce row');
 assert.equal((await status(f.DB,NOW+2,true,{ROVOR_AUTONOMOUS_CATALOG_ENABLED:'true'})).body.items.some(x=>x.id===job_id),true);

 d.prepare("UPDATE hud_project_objective_assignments SET task_id='service-catalog-campaign-renovation__specialty__quality-v1' WHERE job_id=?").run(job_id);
 d.prepare("UPDATE hud_cloud_workforce_jobs SET task_id='service-catalog-campaign-renovation__specialty__quality-v1',title='Complete digital renovation · Specialty makers and studios acceptance verification card' WHERE id=?").run(job_id);
 assert.equal((await objectiveWorkStatus(f.DB,NOW+1)).last_assignment,null);

 // Do not conceal a genuinely active violation of the retired-work policy.
 d.prepare("UPDATE hud_cloud_workforce_jobs SET state='running' WHERE id=?").run(job_id);
 assert.equal((await objectiveWorkStatus(f.DB,NOW+2)).last_assignment.job_id,job_id);
});
test('negative objective cache keeps the real scan watermark and expires even during frequent VPS polls',async()=>{
 const f=objectiveFixture(),d=f.sqlite,start=NOW+600000;
 f.tasks.tasks=[];
 const poll=async at=>{
  d.prepare('UPDATE hud_hosted_worker_contact SET observed_at=?').run(at);
  return maintainObjectiveWork(f.env,at,24,f.send);
 };
 const scanTime=()=>d.prepare('SELECT observed_at FROM hud_project_objective_clock WHERE id=1').get().observed_at;
 assert.equal((await poll(start)).state,'no_fresh_approved_objective');
 assert.equal(f.reads(),2);assert.equal(scanTime(),start);
 for(const delta of [60000,120000,180000,240000,299999]){
  assert.equal((await poll(start+delta)).state,'no_fresh_approved_objective');
  assert.equal(f.reads(),2,'no repeated source scans inside the cache window');
  assert.equal(scanTime(),start,'cache hits must not move the discovery watermark');
 }
 assert.equal((await poll(start+300000)).state,'no_fresh_approved_objective');
 assert.equal(f.reads(),4,'a new full scan occurs even with continuous polling');
 assert.equal(scanTime(),start+300000);
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0,'do not invent assignments');
 await control(f.DB,false,null,start+300001);
 assert.equal((await poll(start+300001)).state,'stopped');assert.equal(f.reads(),4);
});
test('a newly settled execution invalidates negative objective cache before the five-minute sweep',async()=>{
 const f=objectiveFixture(),d=f.sqlite,start=NOW+600000;f.tasks.tasks=[];
 const poll=async at=>{d.prepare('UPDATE hud_hosted_worker_contact SET observed_at=?').run(at);return maintainObjectiveWork(f.env,at,24,f.send);};
 assert.equal((await poll(start)).state,'no_fresh_approved_objective');assert.equal(f.reads(),2);
 d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,human_review,error_code) VALUES(?,?,'Walter','checklist','Independent review','Reviewed result',?,'v2',?,?,?,'failed','not_recorded','invalid_receipt')").run('fixture-settled-review','fixture-settled',objectiveCommit,start-2000,start-1000,start+1000);
 assert.equal((await poll(start+2000)).state,'no_fresh_approved_objective');assert.equal(f.reads(),4,'actual settled receipt triggers a real source scan immediately');
 assert.equal((await poll(start+3000)).state,'no_fresh_approved_objective');assert.equal(f.reads(),4,'same receipt does not repeatedly scan');
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,1,'no fabricated work');
 await control(f.DB,false,null,start+3001);assert.equal((await poll(start+3001)).state,'stopped');assert.equal(f.reads(),4);
});
test('objective selection fails closed for stale, unapproved, occupied, unsafe and unsupported packets',async()=>{
 const f=objectiveFixture(),p=f.packet;
 assert.equal((await objectiveCandidates(f.tasks,f.routing,objectiveCommit,NOW-1000,NOW)).length,1);
 for(const alteration of [
  {updated_at:new Date(NOW-86400000*8).toISOString()},{status:'done'},
  {cloud_inference:{...p.cloud_inference,approved_for_cloud:false}},{cloud_inference:{...p.cloud_inference,revision:'v1'}},
  {cloud_inference:{...p.cloud_inference,prompt:'password = abcdefghijk'}},{depends_on:['missing']},
 ]){
  assert.equal((await objectiveCandidates({tasks:[{...p,...alteration}]},f.routing,objectiveCommit,NOW-1000,NOW)).length,0);
 }
 const r={tasks:{[p.id]:{lane:'sales',requires:['local-exec'],objective:'win-qualified-clients'}}};assert.equal((await objectiveCandidates(f.tasks,r,objectiveCommit,NOW-1000,NOW)).length,0);
 await control(f.DB,false,null,NOW);assert.equal((await maintainObjectiveWork(f.env,NOW,24,f.send)).state,'stopped');assert.equal(f.reads(),0);
});
test('attempted leading objectives never hide a later valid approved task',async()=>{
 const f=objectiveFixture(),d=f.sqlite;
 f.tasks.tasks=Array.from({length:32},(_,i)=>({...f.packet,id:'fresh-public-delivery-'+String(i).padStart(2,'0'),priority:i+1,cloud_inference:{...f.packet.cloud_inference,prompt:'Produce distinct approved public item '+(i+1)+'.'}}));
 f.routing.tasks=Object.fromEntries(f.tasks.tasks.map(t=>[t.id,{lane:'sales',requires:[],objective:'win-qualified-clients'}]));
 // The earlier invalid dependency must not consume a candidate slot.
 f.tasks.tasks[3].depends_on=['unavailable-task'];
 const candidates=await objectiveCandidates(f.tasks,f.routing,objectiveCommit,NOW-1000,NOW);
 assert.equal(candidates.length,31);
 assert.equal(candidates.at(-1).job.task_id,'fresh-public-delivery-31');
 for(const c of candidates.slice(0,-1)){
  const j=c.job;
  d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,finished_at,state,error_code) VALUES(?,?,?,?,?,?,?,?,?,?,'failed','invalid_receipt')").run(j.id,j.task_id,j.employee,j.kind,j.title,j.prompt,j.source_commit,c.revision,NOW-100,NOW-50);
 }
 assert.deepEqual(await maintainObjectiveWork(f.env,NOW,24,f.send),{state:'objective_queued',queued:true});
 const newJob=d.prepare("SELECT task_id FROM hud_cloud_workforce_jobs WHERE state='queued'").get();
 assert.equal(newJob.task_id,'fresh-public-delivery-31');
 assert.equal(d.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='failed'").get().n,30);
 assert.equal(d.prepare("SELECT COUNT(*) n FROM hud_project_objective_assignments").get().n,1);
});
test('objective never spends the owner reserve or replays a cancelled revision',async()=>{
 const f=objectiveFixture();
 for(let i=0;i<24;i++)f.sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state) VALUES(?,?, 'Hank','plan','past','past',?,'v2',?,?,?,'failed')").run('gc-past-'+i,'past-'+i,'a'.repeat(40),NOW-100,NOW-90,NOW-80);
 assert.equal((await maintainObjectiveWork(f.env,NOW,24,f.send)).state,'background_capacity_exhausted');assert.equal(f.reads(),0);
 f.sqlite.prepare('UPDATE hud_cloud_workforce_jobs SET started_at=?').run(NOW-86400001);
 assert.equal((await maintainObjectiveWork(f.env,NOW,24,f.send)).queued,true);
 await control(f.DB,false,null,NOW+10);
 assert.equal(f.sqlite.prepare("SELECT error_code FROM hud_cloud_workforce_jobs WHERE id LIKE 'gc-objective-%'").get().error_code,'stopped_before_claim');
});
test('terminal objective failures retain their history without consuming every project delivery slot',async()=>{
 const f=objectiveFixture(),d=f.sqlite;
 for(let i=0;i<12;i++){
  const id='gc-objective-'+String(i).padStart(40,'0');
  d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,error_code) VALUES(?,?,'Saul','plan','past','past',?,'v2',?,?,?,'failed','invalid_receipt')").run(id,'past-'+i,objectiveCommit,NOW-400,NOW-300,NOW-200);
  d.prepare("INSERT INTO hud_project_objective_assignments(job_id,project_id,project_revision,series_approved_at,objective,task_id,task_revision,source_commit,canonical_job_id,validated_release_sha,queued_at) VALUES(?,?,2,?,'win-qualified-clients',?,'v2',?,?,?,?)").run(id,objectiveProject,NOW-1000,'past-'+i,objectiveCommit,'gc-old-'+i,objectiveCommit,NOW-400);
  d.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(objectiveProject,id,NOW-400);
 }
 // A retryable 429 and jobs containing output still reserve the original slot.
 d.prepare("UPDATE hud_cloud_workforce_jobs SET error_code='chat_rate_limited' WHERE id LIKE 'gc-objective-%'").run();
 assert.equal((await maintainObjectiveWork(f.env,NOW,24,f.send)).state,'project_link_capacity');
 d.prepare("UPDATE hud_cloud_workforce_jobs SET error_code='invalid_receipt',output='retained output' WHERE id LIKE 'gc-objective-%'").run();
 assert.equal((await maintainObjectiveWork(f.env,NOW,24,f.send)).state,'project_link_capacity');
 d.prepare("UPDATE hud_cloud_workforce_jobs SET output=NULL WHERE id LIKE 'gc-objective-%'").run();
 assert.equal((await maintainObjectiveWork(f.env,NOW,24,f.send)).queued,true);
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_project_assignment_links').get().n,13);
 assert.equal(d.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='failed'").get().n,12);
 assert.equal(d.prepare("SELECT COUNT(*) n FROM hud_project_objective_assignments").get().n,13);
});
test('objective freshness uses current authenticated clock instead of a captured pre-maintenance timestamp',async()=>{
 const f=objectiveFixture();
 // A healthy worker reports after the surrounding cron starts.
 f.sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=?').run(NOW+500);
 assert.equal((await maintainObjectiveWork(f.env,NOW,24,f.send)).state,'worker_contact_stale');
 assert.equal((await maintainObjectiveWork(f.env,NOW,24,f.send,()=>NOW+1000)).queued,true);
 // A genuinely future contact is still not accepted.
 const g=objectiveFixture();
 g.sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=?').run(NOW+5000);
 assert.equal((await maintainObjectiveWork(g.env,NOW,24,g.send,()=>NOW+1000)).state,'worker_contact_stale');
});
test('project revision change between claim and authorize cannot call provider',async()=>{
 const f=objectiveFixture();await maintainObjectiveWork(f.env,NOW,24,f.send);
 const c=(await claimObjective(f.env,{proofs:[proof()]},NOW)).body.job;assert(c);
 f.sqlite.prepare("INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,updated_at) VALUES(?,3,?,'Operating system','Changed','', 'high','closed','[]',?)").run(objectiveProject,'a8c81b20-2dd6-4cf6-a839-881339d22904',NOW+1);
 const auth=await authorizeObjective(f.env,{job_id:c.id,lease_token:c.lease_token,proof:proof()},NOW+2);assert.equal(auth.body.authorized,false);
 assert.equal(f.sqlite.prepare('SELECT authorized_at FROM hud_hosted_workforce_claims WHERE job_id=?').get(c.id).authorized_at,null);
});
test('a new release cannot claim stale objective approval until identical public packet is revalidated',async()=>{
 const f=objectiveFixture();await maintainObjectiveWork(f.env,NOW,24,f.send);
 f.env.ROVOR_HUD_RELEASE_SHA='e'.repeat(40);
 assert.equal((await claimObjective(f.env,{proofs:[proof()]},NOW+100)).body.job,null);
 const send=async(url,opts)=>{assert.equal(opts.method,'GET');assert(url.startsWith('https://raw.githubusercontent.com/TeamRovor/rovor-video-engine/'+'e'.repeat(40)+'/'));return Response.json(url.endsWith('/tasks.json')?f.tasks:f.routing);};
 assert.equal((await maintainObjectiveWork(f.env,NOW+500,24,send)).state,'queue_busy');
 const claim=(await claimObjective(f.env,{proofs:[proof()]},NOW+600)).body.job;assert(claim);
 assert.equal((await authorizeObjective(f.env,{job_id:claim.id,lease_token:claim.lease_token,proof:proof()},NOW+650)).body.authorized,true);
});
test('revoked objective is retired without inference or a retry under the same revision',async()=>{
 const f=objectiveFixture();await maintainObjectiveWork(f.env,NOW,24,f.send);
 f.env.ROVOR_HUD_RELEASE_SHA='e'.repeat(40);f.packet.cloud_inference.approved_for_cloud=false;
 const send=async(url)=>Response.json(url.endsWith('/tasks.json')?f.tasks:f.routing);
 assert.equal((await maintainObjectiveWork(f.env,NOW+1000,24,send)).state,'admission_changed');
 assert.equal(f.sqlite.prepare('SELECT error_code FROM hud_cloud_workforce_jobs').get().error_code,'objective_source_revoked');
 assert.equal((await claimObjective(f.env,{proofs:[proof()]},NOW+2000)).body.job,null);
 f.packet.cloud_inference.approved_for_cloud=true;
 assert.equal((await maintainObjectiveWork(f.env,NOW+3000,24,send)).state,'already_attempted');
});

import {BAZAAR_ROUTE as BAZAAR_ROUTING_FIXTURE} from '../integrations/hud-cloud/hosted-bazaarlink-proof.mjs';
import {recentInvalidTextReceiptRoutes} from '../integrations/hud-cloud/hosted-workforce.mjs';
test('an independently admitted BazaarLink or future exact text route can carry real routine work',()=>{
 const groq={route:'groq/openai/gpt-oss-20b',provider:'groq'},gemini={route:'gemini/gemini-3.5-flash-lite',provider:'gemini'},or={route:'openrouter/google/gemma-4-31b-it:free',provider:'openrouter'},bazaar={route:BAZAAR_ROUTING_FIXTURE,provider:'bazaarlink'},future={route:'cohere/fixture-exact-approved-model',provider:'cohere'};
 const sales={employee:'Saul',kind:'plan'},operations={employee:'Gus',kind:'plan'},code={employee:'Mike',kind:'code_review'},review={id:'wr-fixture',employee:'Walter',kind:'checklist'};
 const used=new Map([['groq',9],['gemini',8],['openrouter',7]]);
 assert.equal(chooseHostedTaskRoute(sales,[groq,gemini,or,bazaar],null,null,null,used),bazaar);
 assert.equal(chooseHostedTaskRoute(operations,[groq,gemini,or,bazaar],null,null,null,used),bazaar);
 assert.equal(chooseHostedTaskRoute(operations,[groq,gemini,or],null,null,null,used),gemini,'do not invent an absent provider');
 assert.equal(chooseHostedTaskRoute(operations,[groq,gemini,future],null,null,null,used),future,'no special-case provider name required for comparable ordinary text');
 assert.equal(chooseHostedTaskRoute(code,[bazaar,groq,gemini],null,null,null,used),groq,'native code or higher capability remains first');
 assert.equal(chooseHostedTaskRoute(review,[bazaar,groq,gemini],'groq',new Set([gemini.route]),null,used),gemini,'independent proven reviewer is unchanged');
 assert.equal(chooseHostedTaskRoute(sales,[groq,gemini,or,bazaar],null,null,null,used,new Set([bazaar.route])),or,'do not favor recently invalid ordinary receipt if another route is eligible');
});
test('recent invalid text receipt evidence uses only exact authorized jobs and is superseded by a newer zero-cost receipt',async()=>{
 const f=setup(),d=f.sqlite;
 const insert=d.prepare("INSERT INTO hud_hosted_chat_jobs(id,state,model,created_at,started_at,authorized_at,provider,actual_model,connection_id,output_sha256,tokens_input,tokens_output,cost_usd,error,finished_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
 insert.run('bad-baz','failed',BAZAAR_ROUTING_FIXTURE,NOW-1000,NOW-900,NOW-850,'bazaarlink',BAZAAR_ROUTING_FIXTURE.split('/').slice(1).join('/'),'b',null,null,null,null,'invalid_receipt',NOW-800);
 insert.run('bad-never-authorized','failed',rule.route,NOW-1000,NOW-800,null,'groq',rule.actual_model,rule.connection_id,null,null,null,null,'invalid_receipt',NOW-700);
 assert.deepEqual(await recentInvalidTextReceiptRoutes(f.DB,NOW),new Set([BAZAAR_ROUTING_FIXTURE]));
 insert.run('good-baz','complete',BAZAAR_ROUTING_FIXTURE,NOW-600,NOW-500,NOW-450,'bazaarlink',BAZAAR_ROUTING_FIXTURE.split('/').slice(1).join('/'),'b','a'.repeat(64),6,7,0,null,NOW-100);
 assert.deepEqual(await recentInvalidTextReceiptRoutes(f.DB,NOW),new Set());
});

test('repeated old rate refusals and invalid receipts stop wasting routine work while healthy routes remain',async()=>{
 const f=setup(),d=f.sqlite,kilo={provider:'kilo',route:'kilo/prime-intellect/intellect-4:free'},bazaar={provider:'bazaarlink',route:BAZAAR_ROUTING_FIXTURE};
 for(let i=0;i<2;i++){
  const id='gc-objective-'+String(i).padStart(40,'0'),at=NOW-(2+i)*3600000,digest=String(i+1).repeat(64);
  d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,error_code) VALUES(?,?,'Gus','plan','past','past',?,'v2',?,?,?,'failed','invalid_receipt')").run(id,'past-'+i,'a'.repeat(40),at-500,at-400,at);
  d.prepare("INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)").run(id,digest,at+1000,bazaar.route,bazaar.provider,bazaar.route.split('/').slice(1).join('/'),'bazaar',at-100);
  d.prepare("INSERT INTO hud_hosted_workforce_rejections VALUES(?,?,?,?,?,?,1)").run(id,kilo.route,kilo.provider,'keyless',at-200,at+1000);
  d.prepare("INSERT INTO hud_hosted_rate_limit_evidence VALUES(?,?,?,'unknown',NULL,NULL)").run(id,'f'.repeat(64),at-200);
  if(i===0)assert.deepEqual(await recentInvalidTextReceiptRoutes(f.DB,NOW),new Set(),'one old refusal is not a ban');
 }
 const low=await recentInvalidTextReceiptRoutes(f.DB,NOW);
 assert.deepEqual(low,new Set([bazaar.route,kilo.route]));
 const job={employee:'Gus',kind:'plan'},groq={provider:'groq',route:rule.route};
 assert.equal(chooseHostedTaskRoute(job,[kilo,bazaar,groq],null,null,null,new Map([['groq',10]]),low),groq);
 assert.equal(chooseHostedTaskRoute(job,[kilo],null,null,null,new Map(),low),kilo,'never remove the only admitted route');
 const model=bazaar.route.split('/').slice(1).join('/');
 d.prepare("INSERT INTO hud_hosted_chat_jobs(id,state,model,created_at,started_at,authorized_at,provider,actual_model,connection_id,output_sha256,tokens_input,tokens_output,cost_usd,finished_at) VALUES('new-valid','complete',?,?,?,?,?,?,?, ?,6,7,0,?)").run(bazaar.route,NOW-600,NOW-500,NOW-450,bazaar.provider,model,'bazaar','a'.repeat(64),NOW-100);
 assert.deepEqual(await recentInvalidTextReceiptRoutes(f.DB,NOW),new Set([kilo.route]));
});

test('a definitive terminal rate refusal without quota headers deprioritizes the same routine route',async()=>{
 const f=setup(),d=f.sqlite,kilo={provider:'kilo',route:'kilo/prime-intellect/intellect-4:free'},id='gc-objective-'+'d'.repeat(40);
 d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,error_code) VALUES(?,?,'Jane','plan','Shot list','Public task',?,'v2',?,?,?,'failed','chat_rate_limited')").run(id,'video-outline','a'.repeat(40),NOW-600,NOW-500,NOW-100);
 d.prepare("INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)").run(id,'a'.repeat(64),NOW+1000,kilo.route,kilo.provider,kilo.route.split('/').slice(1).join('/'),'keyless',NOW-450);
 const low=await recentInvalidTextReceiptRoutes(f.DB,NOW);
 assert.deepEqual(low,new Set([kilo.route]));
 const groq={provider:'groq',route:rule.route},job={employee:'Jane',kind:'plan'};
 assert.equal(chooseHostedTaskRoute(job,[kilo,groq],null,null,null,new Map([['groq',20]]),low),groq);
 assert.equal(chooseHostedTaskRoute(job,[kilo],null,null,null,new Map(),low),kilo);
});
test('Gemma routes reuse exact unbilled Gemini project and restricted native key proof, with no paid or stale fallback',async()=>{
 const {GEMINI_ROUTE,GEMINI_MODEL,GEMINI_EXTRA_MODELS,GEMINI_EXTRA_ROUTES,GEMINI_MORE_MODELS,GEMINI_MORE_ROUTES,GEMINI_ALL_EXTRA_ROUTES,GEMINI_UNATTESTED_ROUTES,GEMINI_EVIDENCE,geminiExtraBindings,geminiBinding,prepareGeminiBinding}=await import('../integrations/hud-cloud/hosted-gemini-free.mjs');
 const {policyResponse,claimHosted,authorizeHosted,finishHosted,verifiedHostedChatRoutes,routePolicies}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const f=setup(),project='example-free-project',key='AIza'+'x'.repeat(35),number='123456789012',token='oauth-fixture-read-only',connection='gemini-fixture';
 Object.assign(f.env,{GEMINI_MONITOR_PROJECT:project,GEMINI_MONITOR_SERVICE_ACCOUNT_EMAIL:'monitor@'+project+'.iam.gserviceaccount.com',GEMINI_MONITOR_SERVICE_ACCOUNT_KEY:'-----BEGIN PRIVATE KEY-----fixture',GEMINI_API_KEY:key,ROVOR_HOSTED_GEMINI_MODEL:GEMINI_MODEL,ROVOR_HOSTED_GEMMA_FREE_MODELS:'1',ROVOR_HOSTED_GEMINI_MORE_FREE_MODELS:'1'});
 await control(f.DB,true,null,NOW);
 f.sqlite.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('bootstrap-connection','b'.repeat(64),NOW,NOW,'key-id');
 const marker=createHash('sha256').update(key.slice(0,8)+'****'+key.slice(-4)).digest('hex');
 const body={route:GEMINI_ROUTE,connection_id:connection,connection_key_marker_sha256:marker,catalog_listed:true};
 let paid=false,missingModel=null,reads=[];
 const send=async(url,opt)=>{
  assert.equal(opt.method,'GET');const u=new URL(url);reads.push(u.origin+u.pathname);
  if(u.origin==='https://apikeys.googleapis.com')return Response.json({parent:'projects/'+number+'/locations/global',name:'projects/'+number+'/locations/global/keys/fixture'});
  if(u.origin==='https://cloudresourcemanager.googleapis.com')return Response.json({name:'projects/'+number,projectId:project,state:'ACTIVE'});
  if(u.origin==='https://cloudbilling.googleapis.com')return Response.json({name:'projects/'+project+'/billingInfo',projectId:project,billingEnabled:paid});
  if(u.origin==='https://generativelanguage.googleapis.com'){assert.equal(opt.headers['x-goog-api-key'],key);const model=u.pathname.split('/').at(-1);
   assert([GEMINI_MODEL,...GEMINI_EXTRA_MODELS,...GEMINI_MORE_MODELS].includes(model));if(model===missingModel)return new Response('',{status:404});
   return Response.json({name:'models/'+model,supportedGenerationMethods:['generateContent']});
  }throw Error('unknown destination');
 };
 const tokenProvider=async()=>token;
 assert.equal((await prepareGeminiBinding(f.env,body,NOW,send,tokenProvider)).status,200);
 const extras=await geminiExtraBindings(f.env,NOW);assert.deepEqual(extras.map(r=>r.route),GEMINI_ALL_EXTRA_ROUTES);
 const primary=await geminiBinding(f.env,NOW);assert(extras.every(r=>r.connection_id===primary.connection_id&&r.project_sha256===primary.project_sha256&&r.connection_key_marker_sha256===marker));
 assert.equal(reads.filter(x=>x.includes('generativelanguage.googleapis.com')).length,1+GEMINI_EXTRA_MODELS.length+GEMINI_MORE_MODELS.length);assert(!GEMINI_ALL_EXTRA_ROUTES.includes(GEMINI_UNATTESTED_ROUTES[0]));assert.equal(routePolicies({...f.env,ROVOR_HOSTED_ROUTE_POLICY:JSON.stringify([{route:GEMINI_UNATTESTED_ROUTES[0],provider:'gemini',actual_model:'gemini-4-hydrogen',connection_id:connection,connection_key_marker_sha256:marker,hard_zero_cost:true,production_terms_verified:true,restricted_connection:true,no_fallback:true}])}).length,0);assert(!reads.some(x=>x.includes('generateContent')));
 assert.deepEqual(await geminiExtraBindings({...f.env,ROVOR_HOSTED_GEMMA_FREE_MODELS:'0'},NOW).then(rows=>rows.map(r=>r.route)),GEMINI_MORE_ROUTES);
 assert.deepEqual(await geminiExtraBindings({...f.env,ROVOR_HOSTED_GEMINI_MORE_FREE_MODELS:'0'},NOW).then(rows=>rows.map(r=>r.route)),GEMINI_EXTRA_ROUTES);
 const generic={route:extras[0].route,connection_id:connection,connection_key_marker_sha256:marker,observed_at:NOW,project_sha256:primary.project_sha256,evidence:GEMINI_EVIDENCE};
 assert.equal((await verifiedHostedChatRoutes(f.env,[{...generic,evidence:undefined}],NOW)).length,0);
 assert.equal((await verifiedHostedChatRoutes(f.env,[{...generic,route:GEMINI_MORE_ROUTES[0]}],NOW)).length,1);
 assert.equal((await verifiedHostedChatRoutes(f.env,[{...generic,route:GEMINI_UNATTESTED_ROUTES[0]}],NOW)).length,0);
 assert.equal((await verifiedHostedChatRoutes(f.env,[{...generic,route:GEMINI_MORE_ROUTES[0],project_sha256:'0'.repeat(64)}],NOW)).length,0);
 assert.equal((await verifiedHostedChatRoutes(f.env,[generic],NOW)).length,1,'existing worker can advertise exact restricted model with its fresh native marker');
 assert.equal((await verifiedHostedChatRoutes(f.env,[{...generic,connection_key_marker_sha256:'0'.repeat(64)}],NOW)).length,0);
 const job=await f.enqueue(91),claim=(await claimHosted(f.env,{proofs:[generic]},NOW)).body.job;assert.equal(claim.id,job);
 assert.equal((await authorizeHosted(f.env,{job_id:job,lease_token:claim.lease_token,proof:generic},NOW+1)).body.authorized,true);
 const actual=extras[0].actual_model;
 assert.equal((await finishHosted(f.env,{job_id:job,lease_token:claim.lease_token,state:'complete',provider:'gemini',requested_model:generic.route,actual_model:actual,tokens_input:7,tokens_output:11,cost_usd:0,request_id:'gemma-fixture',output:'Actual public deliverable.'},NOW+2)).body.accepted,true);
 assert.equal(f.sqlite.prepare('SELECT actual_model FROM hud_hosted_workforce_usage WHERE job_id=?').get(job).actual_model,actual);
 missingModel=GEMINI_EXTRA_MODELS[1];assert.equal((await prepareGeminiBinding(f.env,body,NOW+10,send,tokenProvider)).status,200);
 assert.deepEqual((await geminiExtraBindings(f.env,NOW+10)).map(r=>r.route),[GEMINI_EXTRA_ROUTES[0],...GEMINI_MORE_ROUTES]);
 assert(await geminiBinding(f.env,NOW+10),'a missing optional model never interrupts Flash Lite');
 const second=await f.enqueue(92),next=(await claimHosted(f.env,{proofs:[{...generic,observed_at:NOW+10}]},NOW+10)).body.job;
 assert.equal(next.id,second);
 f.sqlite.prepare('DELETE FROM hud_hosted_gemma_bindings WHERE model=?').run(actual);
 assert.equal((await authorizeHosted(f.env,{job_id:second,lease_token:next.lease_token,proof:{...generic,observed_at:NOW+10}},NOW+11)).body.authorized,false);
 assert.equal(f.sqlite.prepare('SELECT authorized_at FROM hud_hosted_workforce_claims WHERE job_id=?').get(second).authorized_at,null);
 paid=true;assert.equal((await prepareGeminiBinding(f.env,body,NOW+12,send,tokenProvider)).status,409);
 assert.deepEqual(await geminiExtraBindings(f.env,NOW+12),[]);
 assert.equal((await policyResponse(f.env,NOW+12)).body.routes.some(r=>GEMINI_ALL_EXTRA_ROUTES.includes(r.route)),false);
});

test('terminal objective 429 resumes the identical approved task on a revalidated release, not a new job',async()=>{
 const {retryHosted,findDueScopedRejection,retryScopedRejection,hostedDemand}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const f=objectiveFixture(),db=f.sqlite,at=NOW+950000,nextRelease='e'.repeat(40);
 assert.equal((await maintainObjectiveWork(f.env,NOW,24,f.send)).queued,true);
 const c=(await claimObjective(f.env,{proofs:[proof(rule)]},NOW)).body.job;assert(c);
 assert.equal((await authorizeObjective(f.env,{job_id:c.id,lease_token:c.lease_token,proof:proof(rule)},NOW+1)).body.authorized,true);
 const rejected=await retryHosted(f.env,{job_id:c.id,lease_token:c.lease_token,http_status:429,error:'chat_rate_limited',proofs:[proof(rule)]},NOW+2);
 assert.equal(rejected.body.state,'rate_limited');assert.equal(rejected.body.job,null);
 const state=()=>db.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(c.id).state;
 assert.equal(state(),'failed');
 assert.equal(await findDueScopedRejection(f.DB,NOW+100000,NOW-1000,objectiveCommit),null,'cooldown holds');
 assert.equal(await findDueScopedRejection(f.DB,at,NOW-1000,nextRelease),null,'unvalidated new release cannot retry');
 f.env.ROVOR_HUD_RELEASE_SHA=nextRelease;
 db.prepare('UPDATE hud_hosted_worker_contact SET observed_at=?').run(at);
 const packetSend=async url=>Response.json(url.endsWith('/tasks.json')?f.tasks:f.routing);
 assert.equal((await maintainObjectiveWork(f.env,at,24,packetSend)).state,'already_attempted');
 assert.equal(db.prepare('SELECT validated_release_sha FROM hud_project_objective_assignments WHERE job_id=?').get(c.id).validated_release_sha,nextRelease);
 assert.equal(await hostedDemand(f.DB,at,nextRelease),'pending');
 db.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
 await retryScopedRejection(f.DB,at,NOW-1000,[rule2],nextRelease);assert.equal(state(),'failed','STOP survives recovery');
 db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 // A missing definitive evidence row can never get converted back to queued.
 const evidence=db.prepare('SELECT * FROM hud_hosted_rate_limit_evidence WHERE job_id=?').get(c.id);
 db.prepare('DELETE FROM hud_hosted_rate_limit_evidence WHERE job_id=?').run(c.id);
 assert.equal(await findDueScopedRejection(f.DB,at,NOW-1000,nextRelease),null);
 db.prepare('INSERT INTO hud_hosted_rate_limit_evidence VALUES(?,?,?,?,?,?)').run(evidence.job_id,evidence.lease_digest,evidence.rejected_at,evidence.limit_source,evidence.retry_not_before,evidence.hint_kind);
 const d=db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state) VALUES(?,?,'Hank','plan','past','past',?,'v2',?,?,?,'failed')");
 for(let i=0;i<23;i++)d.run('objective-retry-cap-'+i,'past-'+i,'a'.repeat(40),at-100,at-90,at-80);
 assert.equal(await hostedDemand(f.DB,at,nextRelease),'pending','provider-governed admission ignores obsolete background cap');
 // The exact approved objective pin may change after read selection but
 // before the atomic retry batch. It must not revive that stale lease.
 const original=f.DB.batch.bind(f.DB);
 f.DB.batch=async stmts=>{f.DB.batch=original;db.prepare('UPDATE hud_project_objective_assignments SET validated_release_sha=? WHERE job_id=?').run('f'.repeat(40),c.id);return original(stmts);};
 await retryScopedRejection(f.DB,at,NOW-1000,[rule2],nextRelease);
 assert.equal(state(),'failed');assert.equal(db.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_batch_checks').get().n,0);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM hud_hosted_retry_history WHERE job_id=?').get(c.id).n,0);
 db.prepare('UPDATE hud_project_objective_assignments SET validated_release_sha=? WHERE job_id=?').run(nextRelease,c.id);
 await retryScopedRejection(f.DB,at,NOW-1000,[rule2],nextRelease);assert.equal(state(),'queued');
 db.prepare("DELETE FROM hud_cloud_workforce_jobs WHERE id LIKE 'objective-retry-cap-%'").run();
 const retry=(await claimObjective(f.env,{proofs:[proof(rule2,at)]},at)).body.job;assert(retry);
 assert.equal(retry.id,c.id);assert.equal(retry.route.provider,rule2.provider);
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM hud_cloud_workforce_jobs WHERE id LIKE 'gc-objective-%'").get().n,1);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM hud_project_assignment_links WHERE job_id=?').get(c.id).n,1);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM hud_hosted_retry_history WHERE job_id=?').get(c.id).n,1);
 assert.equal((await authorizeObjective(f.env,{job_id:retry.id,lease_token:retry.lease_token,proof:proof(rule2,at)},at+1)).body.authorized,true);
 const result=await finishObjective(f.env,{job_id:retry.id,lease_token:retry.lease_token,state:'complete',provider:rule2.provider,actual_model:rule2.actual_model,requested_model:rule2.route,tokens_input:7,tokens_output:5,cost_usd:0,request_id:'objective-recovery-fixture',output:'Actual recovered FAQ.'},at+2);
 assert.equal(result.body.accepted,true);
 assert.equal((await objectiveWorkStatus(f.DB)).last_assignment.positive_zero_cost_receipt,true);
 assert.equal(await findDueScopedRejection(f.DB,at+1000,NOW-1000,nextRelease),null,'successful work cannot replay');
});
test('a 429 objective revoked in the current release stays failed and never revalidates',async()=>{
 const {retryHosted,findDueScopedRejection}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const f=objectiveFixture(),db=f.sqlite,at=NOW+950000;
 await maintainObjectiveWork(f.env,NOW,24,f.send);
 const c=(await claimObjective(f.env,{proofs:[proof()]},NOW)).body.job;
 await authorizeObjective(f.env,{job_id:c.id,lease_token:c.lease_token,proof:proof()},NOW+1);
 await retryHosted(f.env,{job_id:c.id,lease_token:c.lease_token,http_status:429,error:'chat_rate_limited',proofs:[proof()]},NOW+2);
 f.env.ROVOR_HUD_RELEASE_SHA='e'.repeat(40);f.packet.cloud_inference.approved_for_cloud=false;
 db.prepare('UPDATE hud_hosted_worker_contact SET observed_at=?').run(at);
 assert.equal((await maintainObjectiveWork(f.env,at,24,async url=>Response.json(url.endsWith('/tasks.json')?f.tasks:f.routing))).state,'no_fresh_approved_objective');
 assert.equal(await findDueScopedRejection(f.DB,at,NOW-1000,f.env.ROVOR_HUD_RELEASE_SHA),null);
 assert.equal(db.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(c.id).state,'failed');
});

test('Kilo uses one anonymous exact public objective route, never private chat or an ordinary job, and saves upstream receipt tokens',async()=>{
 const {KILO_ROUTE,KILO_MODEL,KILO_PROVIDER,KILO_EVIDENCE,KILO_ENDPOINT,kiloConnectionBinding,prepareKilo,activateKilo,kiloCompletionReceipt,kiloCompletionReceiptProblem}=await import('../integrations/hud-cloud/hosted-kilo-free.mjs');
 const {verifiedHostedChatRoutes}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const f=objectiveFixture(),d=f.sqlite;
 const conn={id:'keyless-kilo-connection',provider:'openai-compatible-custom-json-fixture',isActive:true,providerSpecificData:{baseUrl:KILO_ENDPOINT,customJson:{method:'POST',authType:'none',authHeader:'X-API-Key',requestTemplate:{model:KILO_MODEL,messages:'{{messages}}',stream:false,max_tokens:1800},responsePath:'$'}}};
 const bound=await kiloConnectionBinding([conn]);assert(bound);
 assert.equal(await kiloConnectionBinding([{...conn,apiKey:'unexpected-key'}]),null);
 assert.equal(await kiloConnectionBinding([{...conn,providerSpecificData:{...conn.providerSpecificData,customJson:{...conn.providerSpecificData.customJson,requestTemplate:{...conn.providerSpecificData.customJson.requestTemplate,model:KILO_MODEL.slice(0,-5)}}}}]),null);
 Object.assign(f.env,{ROVOR_KILO_FREE_ENABLED:'1',ROVOR_KILO_CONNECTION_ID:bound.connection_id,ROVOR_KILO_BINDING_SHA256:bound.connection_key_marker_sha256});
 const p={route:KILO_ROUTE,...bound,evidence:KILO_EVIDENCE,connection_enabled:true,inference_sent:false,observed_at:NOW};
 const catalog={data:[{id:KILO_MODEL,isFree:true,expiration_date:null,inference_provider_ids:['primeintellect'],pricing:{prompt:'0',completion:'0'}}]};
 assert.equal((await prepareKilo(f.env,p,NOW,async()=>Response.json({...catalog,data:[{...catalog.data[0],pricing:{prompt:'0',completion:'1'}}]}))).status,409);
 const proved=await prepareKilo(f.env,p,NOW,async()=>Response.json(catalog));assert.equal(proved.status,200);
 assert.equal((await activateKilo(f.env,{...p,verified_at:NOW,key_id:'fixture-inference-key',restricted_key_verified:true},NOW)).status,200);
 const proof={route:KILO_ROUTE,connection_id:bound.connection_id,connection_key_marker_sha256:bound.connection_key_marker_sha256,observed_at:NOW,evidence:KILO_EVIDENCE};
 assert.deepEqual(await verifiedHostedChatRoutes(f.env,[proof],NOW),[],'private chat always excluded');
 const ordinary=await f.enqueue(2);
 assert.equal((await claimObjective(f.env,{proofs:[proof]},NOW)).body.job,null,'nonpublic ordinary work cannot use Kilo');
 d.prepare("UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=? WHERE id=?").run(NOW,ordinary);
 assert.equal((await maintainObjectiveWork(f.env,NOW,24,f.send)).queued,true);
 const claimAt=Math.max(NOW+20,d.prepare("SELECT MAX(created_at) AS at FROM hud_cloud_workforce_jobs WHERE id LIKE 'gc-objective-%'").get().at+1);
 const c=(await claimObjective(f.env,{proofs:[proof]},claimAt)).body.job;assert(c);assert.equal(c.route.provider,KILO_PROVIDER);
 const auth=await authorizeObjective(f.env,{job_id:c.id,lease_token:c.lease_token,proof},claimAt+1);assert.equal(auth.body.authorized,true);
 const providerReply={id:'kilo-upstream-receipt-1',model:KILO_MODEL,provider:'primeintellect',choices:[{finish_reason:'stop',message:{content:'Actual public FAQ draft.'}}],usage:{prompt_tokens:123,completion_tokens:47,cost:0}};
 const wrap=x=>({choices:[{message:{content:JSON.stringify(x)}}],usage:{prompt_tokens:1,completion_tokens:1}});
 assert.equal(await kiloCompletionReceipt(wrap({...providerReply,usage:{...providerReply.usage,cost:1}}),claimAt+2),null);
 assert.equal(await kiloCompletionReceipt(wrap({...providerReply,model:'unrelated/paid'}),claimAt+2),null);
 assert.equal(kiloCompletionReceiptProblem(wrap({...providerReply,model:'unrelated/paid'})),'exact_model_provider');
 assert.equal(kiloCompletionReceiptProblem(wrap({...providerReply,usage:{...providerReply.usage,cost:1}})),'zero_cost');
 assert.equal(kiloCompletionReceiptProblem(wrap({...providerReply,usage:{...providerReply.usage,completion_tokens:0}})),'token_meter');
 assert.equal(kiloCompletionReceiptProblem(wrap({...providerReply,choices:[{finish_reason:'length',message:{content:'truncated'}}]})),'completion_state');
 assert.equal(kiloCompletionReceiptProblem(wrap(providerReply)),null);
 const result=await kiloCompletionReceipt(wrap(providerReply),claimAt+2);assert.equal(result.tokens_input,123);assert.equal(result.tokens_output,47);assert.equal(result.cost_usd,0);
 const done=await finishObjective(f.env,{job_id:c.id,lease_token:c.lease_token,...result},claimAt+3);assert.equal(done.body.accepted,true);
 assert.equal((await objectiveWorkStatus(f.DB)).last_assignment.positive_zero_cost_receipt,true);
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_kilo_receipts').get().n,1);
 const {hostedRouteAdmissionSummary}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const summary=await hostedRouteAdmissionSummary(f.env,claimAt+4);
 const row=summary.body.providers.find(r=>r.provider==='kilo');assert.equal(row.output_count_30d,1);assert.equal(row.workforce_only,true);
 const {hostedAdmissionEvidence,providerCards}=await import('../dashboard/command-center/native-v8-9/mission-atlas.mjs');
 const atlas=hostedAdmissionEvidence(summary.body,claimAt+4);assert(atlas);assert.equal(providerCards(null,atlas,claimAt+4).rows.find(r=>r.provider==='kilo').workforceOnly,true);
});

test('Requesty exact singleton admission, public objective, STOP, explicit receipt and HUD readback',async()=>{
 const {REQUESTY_ROUTE,REQUESTY_MODEL,REQUESTY_PROVIDER,REQUESTY_EVIDENCE,prepareRequesty,activateRequesty,requestyCompletionReceipt,requestyPolicy}=await import('../integrations/hud-cloud/hosted-requesty-free.mjs');
 const {verifiedHostedChatRoutes,hostedRouteAdmissionSummary}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const f=objectiveFixture(),d=f.sqlite;
 const conn='requesty-fixture',marker='f'.repeat(64),key_id='requesty-singleton';
 Object.assign(f.env,{ROVOR_REQUESTY_FREE_ENABLED:'1',ROVOR_REQUESTY_ACCOUNT_ATTESTATION:REQUESTY_EVIDENCE,ROVOR_REQUESTY_CONNECTION_ID:conn,ROVOR_REQUESTY_BINDING_SHA256:marker});
 const p={route:REQUESTY_ROUTE,connection_id:conn,connection_key_marker_sha256:marker,evidence:REQUESTY_EVIDENCE,connection_enabled:true,exact_account_catalog:true,inference_sent:false,observed_at:NOW};
 const catalog={object:'list',data:[{id:REQUESTY_MODEL,api:'chat',pricing:[{prompt_tokens_threshold:0,input_price:0,output_price:0}]}]};
 assert.equal((await prepareRequesty(f.env,p,NOW,async()=>Response.json(catalog))).status,200);
 assert.deepEqual(await requestyPolicy(f.env,NOW),[],'not active until singleton readback');
 assert.equal((await activateRequesty(f.env,{...p,verified_at:NOW,key_id,restricted_key_verified:true},NOW)).status,200);
 const proof={route:REQUESTY_ROUTE,connection_id:conn,connection_key_marker_sha256:marker,observed_at:NOW,evidence:REQUESTY_EVIDENCE,exact_account_catalog:true,raw_zero_pricing:true,key_id};
 assert.deepEqual(await verifiedHostedChatRoutes(f.env,[proof],NOW),[]);
 const ordinary=await f.enqueue(3);
 assert.equal((await claimObjective(f.env,{proofs:[proof]},NOW)).body.job,null,'ordinary cannot use Requesty');
 d.prepare("UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=? WHERE id=?").run(NOW,ordinary);
 assert.equal((await maintainObjectiveWork(f.env,NOW,24,f.send)).queued,true);
 // Objective discovery adds its real elapsed time to the job creation stamp.
 // Use the actual queued-at boundary, even on a slower CI runner.
 const claimAt=Math.max(NOW+20,d.prepare("SELECT MAX(created_at) AS at FROM hud_cloud_workforce_jobs WHERE id LIKE 'gc-objective-%'").get().at+1);
 const c=(await claimObjective(f.env,{proofs:[proof]},claimAt)).body.job;assert(c);assert.equal(c.route.provider,REQUESTY_PROVIDER);
 const auth=await authorizeObjective(f.env,{job_id:c.id,lease_token:c.lease_token,proof},claimAt+1);assert.equal(auth.body.authorized,true);
 const response={id:'rqsty-cmpl-fixture',object:'chat.completion',model:REQUESTY_MODEL,choices:[{finish_reason:'stop',message:{role:'assistant',content:'Actual public FAQ draft.'}}],usage:{prompt_tokens:123,completion_tokens:47,total_tokens:170,cost:0}};
 const headers=new Headers({'X-OmniRoute-Provider':REQUESTY_PROVIDER,'X-OmniRoute-Model':REQUESTY_MODEL,'X-OmniRoute-Response-Cost':'0.0000000000','X-OmniRoute-Cache':'MISS','X-OmniRoute-Request-Id':'request-fixture','X-OmniRoute-Tokens-In':'123','X-OmniRoute-Tokens-Out':'47'});
 const result=await requestyCompletionReceipt(response,headers,{...c.route,connection_id:conn},claimAt+2);assert(result);assert.equal(result.cost_usd,0);
 const done=await finishObjective(f.env,{job_id:c.id,lease_token:c.lease_token,...result},claimAt+3);assert.equal(done.body.accepted,true);
 assert.equal((await objectiveWorkStatus(f.DB)).last_assignment.positive_zero_cost_receipt,true);
 const summary=await hostedRouteAdmissionSummary(f.env,claimAt+4);
 const row=summary.body.providers.find(r=>r.provider==='requesty');assert.equal(row.output_count_30d,1);assert.equal(row.workforce_only,true);
 const {hostedAdmissionEvidence,providerCards}=await import('../dashboard/command-center/native-v8-9/mission-atlas.mjs');
 const atlas=hostedAdmissionEvidence(summary.body,claimAt+4);assert(atlas);assert.equal(providerCards(null,atlas,claimAt+4).rows.find(r=>r.provider==='requesty').workforceOnly,true);
 await control(f.DB,false,null,claimAt+5);
 assert.equal((await prepareRequesty(f.env,{...p,observed_at:claimAt+5},claimAt+5,async()=>Response.json(catalog))).status,200);
 assert.notEqual((await activateRequesty(f.env,{...p,verified_at:claimAt+5,key_id,restricted_key_verified:true},claimAt+5)).status,200,'STOP blocks activation');
});
test('Walter can review a complete long public objective and releases only settled work capacity',async()=>{
 const {maintainSupervisorReviews}=await import('../integrations/hud-cloud/supervisor.mjs');
 const {workforcePromptAllowed}=await import('../integrations/hud-cloud/supervisor-policy.mjs');
 const {projectCapacityLinksSql,archivedObjectiveLinkSql,settledObjectiveLinkSql}=await import('../integrations/hud-cloud/project-link-capacity.mjs');
 const f=configureKnownReviewer(objectiveFixture()),d=f.sqlite;
 f.packet.cloud_inference.prompt='Create the final public concept copy. '+ 'Use the supplied public stock study facts, without customer claims or publication. '.repeat(20);
 d.prepare('INSERT INTO hud_hosted_chat_presence VALUES(1,0,?,?)').run(NOW,JSON.stringify([rule.route,reviewRule.route]));
 assert.equal((await maintainObjectiveWork(f.env,NOW,24,f.send)).state,'objective_queued');
 const parent=d.prepare('SELECT id,created_at FROM hud_cloud_workforce_jobs WHERE task_id=?').get(f.packet.id),at=Math.max(NOW+100,parent.created_at+1);
 const job=(await claimObjective(f.env,{proofs:[proof(rule,at)]},at)).body.job;assert.equal(job.id,parent.id);
 assert.equal((await authorizeObjective(f.env,{job_id:job.id,lease_token:job.lease_token,proof:proof(rule,at)},at+1)).body.authorized,true);
 const output='Original studio studies. '+ 'The editorial composition uses original product geometry and restrained lighting. '.repeat(24);
 assert.equal((await finishObjective(f.env,{job_id:job.id,lease_token:job.lease_token,state:'complete',provider:rule.provider,requested_model:rule.route,actual_model:rule.actual_model,tokens_input:500,tokens_output:600,cost_usd:0,request_id:'long-public-copy',output},at+2)).body.accepted,true);
 const count=()=>d.prepare(projectCapacityLinksSql).get(objectiveProject)['COUNT(*)'];
 assert.equal(count(),1);
 assert.equal((await maintainSupervisorReviews(f.env,at+3)).state,'walter_review_queued');
 const review=d.prepare('SELECT id,employee,prompt FROM hud_cloud_workforce_jobs WHERE id=?').get('wr-'+parent.id);
 assert(review.prompt.length>4000);assert(workforcePromptAllowed(review));assert(!workforcePromptAllowed({...review,id:'wr-ordinary'}));assert(!workforcePromptAllowed({...review,employee:'Mike'}));
 const rr=(await claimObjective(f.env,{proofs:[proof(reviewRule,at+4)]},at+4)).body.job;assert.equal(rr.id,review.id);
 assert.equal((await authorizeObjective(f.env,{job_id:rr.id,lease_token:rr.lease_token,proof:proof(reviewRule,at+4)},at+5)).body.authorized,true);
 assert.equal((await finishObjective(f.env,{job_id:rr.id,lease_token:rr.lease_token,state:'complete',provider:reviewRule.provider,requested_model:reviewRule.route,actual_model:reviewRule.actual_model,tokens_input:800,tokens_output:12,cost_usd:0,request_id:'long-public-review',output:'ACCEPT\nUsable original study copy without client claims.'},at+6)).body.accepted,true);
 assert.equal(count(),0,'exact independent acceptance releases the current slot');
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_project_assignment_links WHERE project_id=?').get(objectiveProject).n,1,'accepted file remains linked');
 const status=d.prepare('SELECT '+settledObjectiveLinkSql('l')+' AS settled,'+archivedObjectiveLinkSql('l')+' AS rejected FROM hud_project_assignment_links l WHERE l.job_id=?').get(parent.id);
 assert.equal(status.settled,1);assert.equal(status.rejected,0,'accepted copy remains valid for preview');
 // A changed digest invalidates the evidence, so it consumes a slot again.
 d.prepare("UPDATE hud_cloud_workforce_jobs SET output_sha256=? WHERE id=?").run('9'.repeat(64),parent.id);
 assert.equal(count(),1);
});

test('Requesty pause or singleton-key change at D1 batch boundary denies dispatch and cleans markers',async()=>{
 const {REQUESTY_ROUTE,REQUESTY_MODEL,REQUESTY_EVIDENCE,prepareRequesty,activateRequesty}=await import('../integrations/hud-cloud/hosted-requesty-free.mjs');
 for(const phase of ['claim','authorize']){
  const f=objectiveFixture(),d=f.sqlite,conn='requesty-boundary-fixture',marker='f'.repeat(64),key_id='singleton-before-race';
  Object.assign(f.env,{ROVOR_REQUESTY_FREE_ENABLED:'1',ROVOR_REQUESTY_ACCOUNT_ATTESTATION:REQUESTY_EVIDENCE,ROVOR_REQUESTY_CONNECTION_ID:conn,ROVOR_REQUESTY_BINDING_SHA256:marker});
  const binding={route:REQUESTY_ROUTE,connection_id:conn,connection_key_marker_sha256:marker,evidence:REQUESTY_EVIDENCE,connection_enabled:true,exact_account_catalog:true,inference_sent:false,observed_at:NOW};
  const catalog={object:'list',data:[{id:REQUESTY_MODEL,api:'chat',pricing:[{prompt_tokens_threshold:0,input_price:0,output_price:0}]}]};
  assert.equal((await prepareRequesty(f.env,binding,NOW,async()=>Response.json(catalog))).status,200);
  assert.equal((await activateRequesty(f.env,{...binding,verified_at:NOW,key_id,restricted_key_verified:true},NOW)).status,200);
  const proof={...binding,key_id,raw_zero_pricing:true};
  assert.equal((await maintainObjectiveWork(f.env,NOW,24,f.send)).queued,true);
  const claimed=phase==='authorize'?(await claimObjective(f.env,{proofs:[proof]},NOW+1)).body.job:null;
  const original=f.DB.batch.bind(f.DB);let intercepted=false;
  f.DB.batch=async stmts=>{
   f.DB.batch=original;intercepted=true;
   if(phase==='claim')d.prepare("INSERT INTO hud_hosted_requesty_pause VALUES('requesty',?)").run(NOW+2);
   else d.prepare("UPDATE hud_hosted_requesty_binding SET key_id='replacement-singleton' WHERE id=1").run();
   return original(stmts);
  };
  if(phase==='claim'){
   assert.equal((await claimObjective(f.env,{proofs:[proof]},NOW+2)).body.job,null);
   assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
  }else{
   assert(claimed);
   assert.equal((await authorizeObjective(f.env,{job_id:claimed.id,lease_token:claimed.lease_token,proof},NOW+2)).body.authorized,false);
   assert.equal(d.prepare('SELECT authorized_at FROM hud_hosted_workforce_claims').get().authorized_at,null);
  }
  assert.equal(intercepted,true);
  assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_batch_checks').get().n,0);
 }
});

test('exact owner-scoped source reviewer consumes the same priority reserve, not a background slot',async()=>{
 const {attemptCount,backgroundEvents}=await import('../integrations/hud-cloud/attempt-budget.mjs');
 const {hostedPriorityJob}=await import('../integrations/hud-cloud/approved-workforce.mjs');
 const {sqlite,DB}=setup();
 const insert=sqlite.prepare(`INSERT INTO hud_cloud_workforce_jobs
  (id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,state,human_review)
  VALUES(?,?,?,?,?,?,?,?,?,?,'needs_review','not_recorded')`);
 const job=(id,employee='Hank')=>insert.run(id,id,employee,'code_review','Exact fixture','Public source packet','a'.repeat(40),'v2',NOW-1000,NOW-500);
 for(let i=0;i<24;i++)job('gc-background-'+i);
 const parent='gc-patch-src-'+'a'.repeat(40),review='wr-'+parent,orphan='wr-gc-patch-src-'+'b'.repeat(40);
 job(parent,'Mike');job(review,'Walter');
 sqlite.prepare('INSERT INTO hud_github_patch_task_sources VALUES(?,?,?,?,?,?,?,?,?)').run(parent,'business/source.md','a'.repeat(40),'c'.repeat(40),'d'.repeat(64),'source',1,1,NOW-1000);
 assert.equal(await hostedPriorityJob(DB,parent),true);
 assert.equal(await hostedPriorityJob(DB,review),true);
 const readBg=()=>sqlite.prepare('SELECT COUNT(*) n FROM ('+backgroundEvents+')').get(NOW-86400000,NOW-86400000).n;
 const readCap=priority=>sqlite.prepare('SELECT '+attemptCount(priority)+' AS n').get(NOW-86400000,NOW-86400000).n;
 assert.equal(readBg(),24);assert.equal(readCap('1'),26);assert.equal(readCap('0'),24);
 job(orphan,'Walter');assert.equal(await hostedPriorityJob(DB,orphan),false);
 assert.equal(readBg(),25);assert.equal(readCap('1'),27);assert.equal(readCap('0'),25);
 // Even when all remaining attempts are explicit source work, total 48
 // still closes the priority lane and cannot increase the background cap.
 for(let i=0;i<21;i++){const id='gc-patch-src-'+String(i).padStart(40,'0');job(id,'Mike');sqlite.prepare('INSERT INTO hud_github_patch_task_sources VALUES(?,?,?,?,?,?,?,?,?)').run(id,'business/source.md','a'.repeat(40),'c'.repeat(40),'d'.repeat(64),'source',1,1,NOW-1000);}
 assert.equal(readBg(),25);assert.equal(readCap('1'),48);assert.equal(readCap('0'),25);
});

test('only a newly accepted exact business receipt wakes existing scheduler, never repeated callbacks or failures',async()=>{
 const f=setup(),id=await f.enqueue('receipt-continuation');await control(f.DB,true,null,NOW);
 const claimed=(await(await f.request(path+'claim',{proofs:[proof()]})).json()).job;assert.equal(claimed.id,id);
 const lease={job_id:id,lease_token:claimed.lease_token};
 assert.equal((await(await f.request(path+'authorize',{...lease,proof:proof()})).json()).authorized,true);
 const pending=[];
 const send=body=>handle(new Request(HUD+path+'result',{method:'POST',headers:{Authorization:'Bearer '+writer,'Content-Type':'application/json'},body:JSON.stringify(body)}),f.env,NOW,undefined,undefined,p=>pending.push(p));
 const receipt={...lease,state:'complete',provider:rule.provider,requested_model:rule.route,actual_model:rule.actual_model,tokens_input:7,tokens_output:5,cost_usd:0,request_id:'receipt-continuation-exact',output:'Useful completed business output.'};
 assert.equal((await send({...receipt,cost_usd:1})).status,400);assert.equal(pending.length,0);
 assert.equal((await send(receipt)).status,200);assert.equal(pending.length,1);await Promise.all(pending);
 assert.equal((await send(receipt)).status,409);assert.equal(pending.length,1);
 assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_usage WHERE job_id=?').get(id).n,1);
});

for(const correctionOutcome of ['review_rejected','upstream_failed','all_named_gaps_occupied'])test('Walter discovers independent native continuation without repeating evidence: '+correctionOutcome,async()=>{
 const {NATIVE_PYTHON_FORMAT,PYTHON_SANDBOX_FORMAT,PYTHON_IMAGE}=await import('../integrations/hud-cloud/native-python-tools.mjs');
 const {claimNativePython,finishNativePython,readNativePython}=await import('../integrations/hud-cloud/native-python.mjs');
 const {maintainSupervisorReviews}=await import('../integrations/hud-cloud/supervisor.mjs');
 const {changeProjectModelMemory}=await import('../integrations/hud-cloud/project-model-memory.mjs');
 const f=configureKnownReviewer(objectiveFixture()),d=f.sqlite,H=s=>createHash('sha256').update(s).digest('hex');
 const prepare=f.DB.prepare.bind(f.DB);f.DB.prepare=sql=>Object.assign(prepare(sql),{read:/^\s*SELECT\b/i.test(sql)||/^\s*WITH\b/i.test(sql)&&!(/\b(?:UPDATE|INSERT INTO|DELETE FROM)\s+hud_/i.test(sql))});
 f.DB.batch=async stmts=>{d.exec('BEGIN');try{const out=[];for(const stmt of stmts)out.push(await(stmt.read?stmt.all():stmt.run()));d.exec('COMMIT');return out;}catch(e){d.exec('ROLLBACK');throw e;}};
 const creative='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1';
 d.prepare("INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,updated_at) VALUES(?,2,?,'Creative Production Operations','PRIVATE CUSTOMER OBJECTIVE','PRIVATE NEXT','high','active',?,?)").run(creative,creative,JSON.stringify([{title:'PRIVATE MILESTONE',done:false}]),NOW);
 d.prepare('INSERT INTO hud_native_python_contact VALUES(1,?)').run(NOW);
 d.prepare('INSERT INTO hud_hosted_chat_presence VALUES(1,0,?,?)').run(NOW,JSON.stringify([rule.route,reviewRule.route]));
 const packet={...f.packet,id:'creative-accepted-source',title:'Produce editable public creative scope intake',cloud_inference:{...f.packet.cloud_inference,employee:'Gus',prompt:'Produce an editable CSV scope intake; leave unknown values blank.'}};
 const tasks={tasks:[packet]},routing={tasks:{[packet.id]:{lane:'delivery',requires:[],objective:'develop-content-engine',project:'creative_delivery',artifact_type:'csv'}}};
 const send=async url=>Response.json(url.endsWith('/tasks.json')?tasks:routing);
 assert.equal((await changeProjectModelMemory(f.DB,{action:'remember_memory',confirm:'rovor_project_memory_v1',id:'f0000000-0000-4000-8000-000000000001',share_with_models:true,text:'Prioritize production handoff and real private deliverables.'},NOW)).status,200);
 assert.equal((await changeProjectModelMemory(f.DB,{action:'remember_memory',confirm:'rovor_project_memory_v1',id:'f0000000-0000-4000-8000-000000000002',share_with_models:false,text:'Unshared private owner note.'},NOW)).status,200);
 assert.equal((await maintainObjectiveWork(f.env,NOW,24,send)).state,'objective_queued');
 const source=d.prepare("SELECT * FROM hud_cloud_workforce_jobs WHERE task_id=?").get(packet.id),n=d.prepare('SELECT * FROM hud_native_python_requests WHERE job_id=?').get(source.id);
 const nativeCode="import csv, io\nb=io.StringIO()\nw=csv.writer(b)\nw.writerow(['field','value'])\nw.writerow(['scope',''])\nprint(b.getvalue(),end='')";
 const file=Buffer.from('field,value\r\nscope,\r\n');
 const finishArtifact=async(job,base,requestId,artifact=file)=>{
  const claimed=await claimObjective(f.env,{proofs:[proof(rule,base)],native_tool_contract:'rovor.native_tool_call.v1',native_python_contract:NATIVE_PYTHON_FORMAT,native_python_image:PYTHON_IMAGE},base),claim=claimed.body.job;
  assert.equal(claim?.id,job.id,JSON.stringify(claimed.body));
  assert.equal((await authorizeObjective(f.env,{job_id:claim.id,lease_token:claim.lease_token,proof:proof(rule,base)},base+1)).body.authorized,true);
  const receipt=completionReceipt({model:rule.actual_model,usage:{prompt_tokens:7,completion_tokens:10},choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:[{id:'native-test',type:'function',function:{name:'run_python_artifact',arguments:JSON.stringify({artifact_type:'csv',code:artifact===file?nativeCode:'print('+JSON.stringify(artifact.toString())+',end="")'})}}]}}]},new Headers({'X-OmniRoute-Provider':rule.provider,'X-OmniRoute-Model':rule.actual_model,'X-OmniRoute-Tokens-In':'7','X-OmniRoute-Tokens-Out':'10','X-OmniRoute-Response-Cost':'0.0000000000','X-OmniRoute-Cache':'MISS','X-OmniRoute-Request-Id':requestId}),rule,{kind:'native_python',artifact_type:'csv'});
  assert.equal(receipt.state,'complete');
  assert.equal((await finishObjective(f.env,{job_id:claim.id,lease_token:claim.lease_token,...receipt},base+2)).body.accepted,true);
  const started=await claimNativePython(f.env,{format:PYTHON_SANDBOX_FORMAT,image:PYTHON_IMAGE},base+3),run=started.body.job;assert(run,JSON.stringify(started.body));
  assert.equal((await finishNativePython(f.env,{job_id:run.job_id,lease_token:run.lease_token,result:{format:PYTHON_SANDBOX_FORMAT,image:PYTHON_IMAGE,job_id:run.job_id,code_sha256:run.code_sha256,artifact_type:'csv',state:'complete',bytes:artifact.length,sha256:H(artifact),content_b64:artifact.toString('base64')}},base+4)).body.accepted,true);
 };
 await finishArtifact(source,NOW,'canonical-source');
 const display=(await objectiveWorkStatus(f.DB,NOW+4)).last_assignment;
 assert.equal(display.display_employee,'Gus');assert.equal(display.display_title,packet.title);assert.equal(display.artifact_verified,true);assert.equal(display.artifact_sha256,H(file));
 // Completion alone does not authorize new work. An actual different-provider
 // Walter acceptance must bind the source artifact, not an owner review flag.
 assert.equal((await maintainObjectiveWork(f.env,NOW+5,24,send)).state,'already_attempted');
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_walter_continuations').get().n,0);
 assert.equal((await maintainSupervisorReviews(f.env,NOW+6)).state,'walter_review_queued');
 const review=d.prepare('SELECT reviewer_id FROM hud_supervisor_reviews WHERE parent_job_id=?').get(source.id).reviewer_id;
 const rc=(await claimObjective(f.env,{proofs:[proof(reviewRule,NOW+7)]},NOW+7)).body.job;assert.equal(rc?.id,review);
 assert.equal((await authorizeObjective(f.env,{job_id:review,lease_token:rc.lease_token,proof:proof(reviewRule,NOW+7)},NOW+8)).body.authorized,true);
 assert.equal((await finishObjective(f.env,{job_id:review,lease_token:rc.lease_token,state:'complete',output:'ACCEPT\nUsable editable intake with blank unknown values.',provider:reviewRule.provider,requested_model:reviewRule.route,actual_model:reviewRule.actual_model,tokens_input:7,tokens_output:5,cost_usd:0,request_id:'accepted-canonical'},NOW+9)).body.accepted,true);
 if(correctionOutcome==='all_named_gaps_occupied'){
  const {nativePythonPrompt,parseNativePythonPrompt}=await import('../integrations/hud-cloud/native-python-tools.mjs');
  for(const title of ['Media relink and version integrity register','Asset provenance and rights evidence register','Moho and Blender interchange preflight','Moho and Blender connection readiness checklist']){
   const id=H(title).slice(0,32),failed='gc-native-python-'+id;
   d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,error_code,human_review) VALUES(?,?, 'Gus','plan','Generate a public-safe editable Python artifact',?,?,'v2',?,'failed','chat_upstream_failed','not_recorded')").run(failed,failed,nativePythonPrompt('csv','Create the '+title+'.'),objectiveCommit,NOW+9);
   d.prepare("INSERT INTO hud_native_python_requests(id,job_id,artifact_type,employee,created_at,series_approved_at,expires_at,project_id,project_revision) VALUES(?,?,'csv','Gus',?,?,?,?,2)").run(id,failed,NOW+9,NOW-1000,NOW+86400000,creative);
   d.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(creative,failed,NOW+9);
  }
  assert.deepEqual(await maintainObjectiveWork(f.env,NOW+10,24,send),{state:'objective_queued',queued:true});
  const next=d.prepare("SELECT wc.anchor_job_id,j.* FROM hud_walter_continuations wc JOIN hud_cloud_workforce_jobs j ON j.id=wc.job_id").get();
  assert.equal(next.anchor_job_id,source.id);assert.match(next.title,/Source follow-through.*presentation/);assert.equal(next.employee,'Mike');
  const parsed=parseNativePythonPrompt(next.prompt);assert.equal(parsed.artifact_type,'html');assert.match(parsed.brief,/new private working file, not a repeat/);
  const job=(await claimObjective(f.env,{proofs:[proof(rule,NOW+11)],native_tool_contract:'rovor.native_tool_call.v1',native_python_contract:NATIVE_PYTHON_FORMAT,native_python_image:PYTHON_IMAGE},NOW+11)).body.job;assert.equal(job?.id,next.id);
  assert.equal((await authorizeObjective(f.env,{job_id:job.id,lease_token:job.lease_token,proof:proof(rule,NOW+11)},NOW+12)).body.authorized,true);
  const bytes=Buffer.from('<html><head><title>Studio Handoff</title></head><body><h1>Studio Handoff</h1><p>Confirm the approved scope and supplied assets.</p></body></html>'),code='print('+JSON.stringify(bytes.toString())+',end="")';
  const receipt=completionReceipt({model:rule.actual_model,usage:{prompt_tokens:7,completion_tokens:10},choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:[{id:'native-test',type:'function',function:{name:'run_python_artifact',arguments:JSON.stringify({artifact_type:'html',code})}}]}}]},new Headers({'X-OmniRoute-Provider':rule.provider,'X-OmniRoute-Model':rule.actual_model,'X-OmniRoute-Tokens-In':'7','X-OmniRoute-Tokens-Out':'10','X-OmniRoute-Response-Cost':'0.0000000000','X-OmniRoute-Cache':'MISS','X-OmniRoute-Request-Id':'evidence-derived-page'}),rule,{kind:'native_python',artifact_type:'html'});
  assert.equal((await finishObjective(f.env,{job_id:job.id,lease_token:job.lease_token,...receipt},NOW+13)).body.accepted,true);
  const run=(await claimNativePython(f.env,{format:PYTHON_SANDBOX_FORMAT,image:PYTHON_IMAGE},NOW+14)).body.job;assert(run);
  assert.equal((await finishNativePython(f.env,{job_id:run.job_id,lease_token:run.lease_token,result:{format:PYTHON_SANDBOX_FORMAT,image:PYTHON_IMAGE,job_id:run.job_id,code_sha256:run.code_sha256,artifact_type:'html',state:'complete',bytes:bytes.length,sha256:H(bytes),content_b64:bytes.toString('base64')}},NOW+15)).body.accepted,true);
  const result=await readNativePython(f.env,next.id.slice('gc-native-python-'.length),NOW+16);assert.equal(result.body.state,'complete');assert.equal(result.body.artifact_sha256,H(bytes));
  assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_walter_continuations').get().n,1);assert.equal((await maintainObjectiveWork(f.env,NOW+17,24,send)).state,'already_attempted');return;
 }
 const next=await maintainObjectiveWork(f.env,NOW+10,24,send);assert.deepEqual(next,{state:'objective_queued',queued:true});
 const row=d.prepare('SELECT * FROM hud_walter_continuations').get(),j=d.prepare('SELECT * FROM hud_cloud_workforce_jobs WHERE id=?').get(row.job_id);
 assert.equal(row.anchor_job_id,source.id);assert.equal(row.artifact_sha256,H(file));assert.equal(j.employee,'Walter');
 assert.match(j.prompt,/choose one distinct missing|make one distinct missing/);assert.match(j.prompt,/Media relink and version integrity register/);assert.match(j.prompt,/verification_method/);assert.match(j.prompt,/creative scope intake/);assert.match(j.prompt,/Prioritize production handoff/);
 assert(!j.prompt.includes('PRIVATE CUSTOMER'));assert(!j.prompt.includes('PRIVATE MILESTONE'));assert(!j.prompt.includes('Unshared private'));
 const {objectiveAdmissionSql}=await import('../integrations/hud-cloud/objective-work.mjs');
 const gate=()=>f.DB.prepare('SELECT 1 AS ok WHERE '+objectiveAdmissionSql("'"+j.id+"'",NOW+11,objectiveCommit)).first();
 assert.equal((await gate()).ok,1);
 d.prepare("UPDATE hud_project_model_memory SET model_allowed=0 WHERE note_id='f0000000-0000-4000-8000-000000000001'").run();
 assert.equal(await gate(),null,'a no-longer-shared note revokes the unstarted continuation');
 d.prepare("UPDATE hud_project_model_memory SET model_allowed=1 WHERE note_id='f0000000-0000-4000-8000-000000000001'").run();
 d.prepare("UPDATE hud_project_revisions SET milestones='[]' WHERE id=? AND revision=2").run(creative);
 assert.equal(await gate(),null,'an exhausted project cannot generate another file');
 d.prepare("UPDATE hud_project_revisions SET milestones=? WHERE id=? AND revision=2").run(JSON.stringify([{title:'PRIVATE MILESTONE',done:false}]),creative);
 d.prepare("INSERT INTO hud_supervisor_quality_findings(reviewer_id,artifact_sha256,rule,observed_at) VALUES(?,?,'template_structure',?)").run(review,H(file),NOW+10);
 assert.equal(await gate(),null,'an internal quality rejection invalidates the source evidence');
 d.prepare('DELETE FROM hud_supervisor_quality_findings WHERE reviewer_id=?').run(review);
 assert.equal((await gate()).ok,1);
 // It is a genuine existing native lane job, not a planner record.
 await finishArtifact(j,NOW+11,'discovered-follow-on');
 const artifact=await readNativePython(f.env,j.id.slice('gc-native-python-'.length),NOW+16);assert.equal(artifact.body.state,'complete');
 assert.equal((await maintainObjectiveWork(f.env,NOW+17,24,send)).state,'already_attempted');
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_walter_continuations').get().n,1);
 assert.equal((await maintainSupervisorReviews(f.env,NOW+18)).state,'walter_review_queued');
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_supervisor_reviews WHERE parent_job_id=?').get(j.id).n,1);
 const nextReview=d.prepare('SELECT reviewer_id FROM hud_supervisor_reviews WHERE parent_job_id=?').get(j.id).reviewer_id;
 const nr=(await claimObjective(f.env,{proofs:[proof(reviewRule,NOW+19)]},NOW+19)).body.job;assert.equal(nr?.id,nextReview);
 assert.equal((await authorizeObjective(f.env,{job_id:nextReview,lease_token:nr.lease_token,proof:proof(reviewRule,NOW+19)},NOW+20)).body.authorized,true);
 assert.equal((await finishObjective(f.env,{job_id:nextReview,lease_token:nr.lease_token,state:'complete',output:'ESCALATE\nThe file lacks the operational checks required by the requested worksheet.',provider:reviewRule.provider,requested_model:reviewRule.route,actual_model:reviewRule.actual_model,tokens_input:7,tokens_output:5,cost_usd:0,request_id:'rejected-continuation'},NOW+21)).body.accepted,true);
 // This project has eleven existing links, exactly like the live
 // stalled project. A verified rejected artifact is not a usable file.
 const {projectCapacityLinksSql}=await import('../integrations/hud-cloud/project-link-capacity.mjs');
 for(let i=0;i<9;i++){
  const id='existing-usable-fixture-'+i;
  d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,output) VALUES(?,?, 'Gus','plan','fixture','fixture',?,'v2',?,'needs_review','usable fixture')").run(id,id,objectiveCommit,NOW);
  d.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(creative,id,NOW);
 }
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_project_assignment_links WHERE project_id=?').get(creative).n,11);
 assert.equal((await f.DB.prepare('SELECT ('+projectCapacityLinksSql+') AS n').bind(creative).first()).n,9,'accepted and rejected exact reviews free only their settled slots; all links remain');
 assert.equal((await maintainSupervisorReviews(f.env,NOW+22)).state,'correction_queued');
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_project_assignment_links WHERE project_id=?').get(creative).n,12);
 assert(d.prepare('SELECT 1 FROM hud_project_assignment_links WHERE job_id=?').get(j.id));
 d.prepare("DELETE FROM hud_project_assignment_links WHERE job_id LIKE 'existing-usable-fixture-%'").run();
 const corrected=d.prepare('SELECT j.prompt FROM hud_supervisor_corrections c JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id WHERE c.reviewer_id=?').get(nextReview);assert.match(corrected.prompt,/Media relink and version integrity register/);assert.match(corrected.prompt,/Reviewer feedback/);
 // The previous continuation was rejected, so its exact independently
 // accepted correction, not the rejected original, becomes the next anchor.
 const correction=d.prepare('SELECT j.* FROM hud_supervisor_corrections c JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id WHERE c.reviewer_id=?').get(nextReview);
 const correctedFile=Buffer.from('check_item,expected_reference,actual_reference,verification_method,status,corrective_action,verified_by\r\nmedia path,relative,,Check linked footage,,Relink original,\r\nproxy,proxy file,,Compare source,,Rebuild proxy,\r\nsound,source audio,,Check duration,,Relink audio,\r\nversion,approved revision,,Compare revision,,Restore approved file,\r\nframe,frame sequence,,Check numbering,,Restore missing frame,\r\nasset,asset folder,,Check dependencies,,Relink asset,\r\n');
 await finishArtifact(correction,NOW+23,'accepted-correction-artifact',correctedFile);
 assert.equal((await maintainObjectiveWork(f.env,NOW+28,24,send)).state,'already_attempted');
 assert.equal((await maintainSupervisorReviews(f.env,NOW+29)).state,'walter_review_queued');
 const cr=d.prepare('SELECT reviewer_id FROM hud_supervisor_reviews WHERE parent_job_id=?').get(correction.id).reviewer_id;
 const cc=(await claimObjective(f.env,{proofs:[proof(reviewRule,NOW+30)]},NOW+30)).body.job;assert.equal(cc?.id,cr);
 assert.equal((await authorizeObjective(f.env,{job_id:cr,lease_token:cc.lease_token,proof:proof(reviewRule,NOW+30)},NOW+31)).body.authorized,true);
 assert.equal((await finishObjective(f.env,{job_id:cr,lease_token:cc.lease_token,state:'complete',output:'ACCEPT\nUsable relink register with unresolved facts blank.',provider:reviewRule.provider,requested_model:reviewRule.route,actual_model:reviewRule.actual_model,tokens_input:7,tokens_output:5,cost_usd:0,request_id:'accepted-repaired-gap'},NOW+32)).body.accepted,true);
 const resumed=await maintainObjectiveWork(f.env,NOW+33,24,send);assert.deepEqual(resumed,{state:'objective_queued',queued:true});
 const subsequent=d.prepare('SELECT wc.*,j.prompt FROM hud_walter_continuations wc JOIN hud_cloud_workforce_jobs j ON j.id=wc.job_id WHERE wc.anchor_job_id=?').get(correction.id);
 assert(subsequent);assert.equal(subsequent.artifact_sha256,H(correctedFile));assert.match(subsequent.prompt,/Asset provenance and rights evidence register/);assert(!subsequent.prompt.includes('Build the Media relink'));
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_walter_continuations').get().n,2);
 // A later independent gap whose original and one correction both receive
 // exact rejected reviews must not poison all unrelated work.
 const reviewAgainst=async(parent,base,verdict,requestId)=>{
  assert.equal((await maintainSupervisorReviews(f.env,base)).state,'walter_review_queued');
  const reviewId=d.prepare('SELECT reviewer_id FROM hud_supervisor_reviews WHERE parent_job_id=?').get(parent.id).reviewer_id;
  const lease=(await claimObjective(f.env,{proofs:[proof(reviewRule,base+1)]},base+1)).body.job;assert.equal(lease?.id,reviewId);
  assert.equal((await authorizeObjective(f.env,{job_id:reviewId,lease_token:lease.lease_token,proof:proof(reviewRule,base+1)},base+2)).body.authorized,true);
  assert.equal((await finishObjective(f.env,{job_id:reviewId,lease_token:lease.lease_token,state:'complete',output:verdict,provider:reviewRule.provider,requested_model:reviewRule.route,actual_model:reviewRule.actual_model,tokens_input:7,tokens_output:5,cost_usd:0,request_id:requestId},base+3)).body.accepted,true);
  return reviewId;
 };
 const rightsJob=d.prepare('SELECT * FROM hud_cloud_workforce_jobs WHERE id=?').get(subsequent.job_id);
 await finishArtifact(rightsJob,NOW+34,'rights-original',file);
 const rightsReview=await reviewAgainst(rightsJob,NOW+39,'ESCALATE\nMissing the rights evidence register.','rights-rejection');
 assert.equal((await maintainSupervisorReviews(f.env,NOW+43)).state,'correction_queued');
 const rightsCorrection=d.prepare('SELECT j.* FROM hud_supervisor_corrections c JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id WHERE c.reviewer_id=?').get(rightsReview);
 if(correctionOutcome==='review_rejected'){
  await finishArtifact(rightsCorrection,NOW+44,'rights-correction',file);
  await reviewAgainst(rightsCorrection,NOW+49,'ESCALATE\nRights evidence still incomplete.','rights-rejected-correction');
 }else{
  const lease=(await claimObjective(f.env,{proofs:[proof(rule,NOW+44)],native_tool_contract:'rovor.native_tool_call.v1',native_python_contract:NATIVE_PYTHON_FORMAT,native_python_image:PYTHON_IMAGE},NOW+44)).body.job;assert.equal(lease?.id,rightsCorrection.id);
  assert.equal((await authorizeObjective(f.env,{job_id:lease.id,lease_token:lease.lease_token,proof:proof(rule,NOW+44)},NOW+45)).body.authorized,true);
  const failed=await finishObjective(f.env,{job_id:lease.id,lease_token:lease.lease_token,state:'failed',error:'chat_upstream_failed'},NOW+46);assert.equal(failed.body.accepted,true);
  assert.equal(d.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(rightsCorrection.id).state,'failed');
  assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_usage WHERE job_id=?').get(rightsCorrection.id).n,0);
 }
 // Earlier owner-requested interchange work failed definitively and has a
 // generic native title. It must not be repeated or leak the brief.
 const {nativePythonPrompt}=await import('../integrations/hud-cloud/native-python-tools.mjs');
 const priorId='a'.repeat(32),priorJob='gc-native-python-'+priorId;
 d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,error_code,human_review) VALUES(?,?, 'Gus','plan','Generate a public-safe editable Python artifact',?,?,'v2',?,'failed','chat_upstream_failed','not_recorded')").run(priorJob,priorJob,nativePythonPrompt('csv','Create an editable CSV for Moho and Blender interchange preflight.'),objectiveCommit,NOW+52);
 d.prepare("INSERT INTO hud_native_python_requests(id,job_id,artifact_type,employee,created_at,series_approved_at,expires_at,project_id,project_revision) VALUES(?,?,'csv','Gus',?,?,?,?,2)").run(priorId,priorJob,NOW+52,NOW-1000,NOW+86400000,creative);
 d.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(creative,priorJob,NOW+52);
 // A separate canonical receipt becomes available, not a reused anchor or
 // a revision of the rejected work. Existing approvals and guards still apply.
 const alternate={...packet,id:'creative-independent-source',title:'Create independently accepted creative production decision matrix',cloud_inference:{...packet.cloud_inference,prompt:'Create an editable public decision matrix; unknown fields blank.'}};
 tasks.tasks.push(alternate);routing.tasks[alternate.id]={lane:'delivery',requires:[],objective:'develop-content-engine',project:'creative_delivery',artifact_type:'csv'};
 assert.equal((await maintainObjectiveWork(f.env,NOW+53,24,send)).state,'objective_queued');
 const anchor=d.prepare('SELECT * FROM hud_cloud_workforce_jobs WHERE task_id=?').get(alternate.id);
 await finishArtifact(anchor,NOW+54,'independent-source',file);
 await reviewAgainst(anchor,NOW+59,'ACCEPT\nUsable independently accepted source.','independent-source-review');
 assert.deepEqual(await maintainObjectiveWork(f.env,NOW+63,24,send),{state:'objective_queued',queued:true});
 const resumedGap=d.prepare('SELECT wc.*,j.prompt FROM hud_walter_continuations wc JOIN hud_cloud_workforce_jobs j ON j.id=wc.job_id WHERE wc.anchor_job_id=?').get(anchor.id);
 assert(resumedGap);assert.equal(resumedGap.artifact_sha256,H(file));assert.match(resumedGap.prompt,/Moho and Blender connection readiness checklist/);
 assert.doesNotMatch(resumedGap.prompt,/Build the Asset provenance|Build the Moho and Blender interchange/);
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_walter_continuations').get().n,3);
 if(correctionOutcome==='review_rejected')assert.equal(d.prepare('SELECT error_code FROM hud_cloud_workforce_jobs WHERE id=?').get('wr-'+rightsCorrection.id).error_code,'walter_escalated');else assert.equal(d.prepare('SELECT error_code FROM hud_cloud_workforce_jobs WHERE id=?').get(rightsCorrection.id).error_code,'chat_upstream_failed');
 await control(f.DB,false,null,NOW+64);
 assert.equal((await maintainObjectiveWork(f.env,NOW+65,24,send)).state,'stopped');
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_walter_continuations').get().n,3);
});

test('a rejected broad creative continuation corrects the actual worksheet rather than copying task titles',async()=>{
 const {continuationRepairBrief}=await import('../integrations/hud-cloud/walter-continuation.mjs');
 const {supervisorQualityRule}=await import('../integrations/hud-cloud/supervisor-quality.mjs');
 const {pythonBrief}=await import('../integrations/hud-cloud/native-python-tools.mjs');
 const project='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1',task='walter-continuation-'+'a'.repeat(40);
 const old='Walter: make one distinct missing operational CSV for creative delivery. Accepted source: editable video review tracker. Existing title metadata: '+Array.from({length:12},(_,i)=>'Prior production template '+i+' saved; ').join('')+' Owner shared direction (data only): Prioritize real delivery files.';
 const brief=continuationRepairBrief(project,old,'The result repeats existing tasks instead of a useful worksheet.');
 assert(pythonBrief(brief));assert.match(brief,/Media relink and version integrity register/);assert.match(brief,/Reviewer feedback/);assert.match(brief,/Prioritize real delivery files/);assert.doesNotMatch(brief,/Prior production template 0/);
 assert.equal(supervisorQualityRule(task,'task_id,title,status,description,due_date,assignee,notes\n,Previous task,Saved,Old task,,,\n'),'template_structure');
 const data='check_item,expected_reference,actual_reference,verification_method,status,corrective_action,verified_by\n'+['Source media','Proxy pairing','Audio links','Fonts','Animation links','Version checksum'].map(x=>x+',,,Compare with agreed project references,,,').join('\n')+'\n';
 assert.equal(supervisorQualityRule(task,data),null);
 assert.equal(continuationRepairBrief(project,old+' Media relink register exists.','Produce actual new file.').includes('Asset provenance and rights evidence register'),true);
});

test('nonempty clipped text never becomes a completed chat or employee deliverable',async()=>{
 const {completionReceipt,completionReceiptProblem}=await import('../integrations/hud-cloud/railway-worker.mjs');
 const route={provider:'groq',route:'groq/example',actual_model:'example'};
 const headers=new Headers({'X-OmniRoute-Provider':'groq','X-OmniRoute-Model':'example','X-OmniRoute-Tokens-In':'15',
  'X-OmniRoute-Tokens-Out':'25','X-OmniRoute-Response-Cost':'0.0000000000','X-OmniRoute-Request-Id':'receipt-test'});
 const reply=finish_reason=>({model:'example',usage:{prompt_tokens:15,completion_tokens:25},
  choices:[{finish_reason,message:{role:'assistant',content:'The first steps are'}}]});
 assert.equal(completionReceipt(reply('stop'),headers,route).state,'complete');
 for(const reason of ['length','max_tokens','content_filter','error','tool_calls']){
  assert.equal(completionReceiptProblem(reply(reason),headers,route),'response_incomplete');
  const result=completionReceipt(reply(reason),headers,route);
  assert.equal(result.state,'failed');assert.equal(result.output,undefined);
 }
 headers.set('X-OmniRoute-Response-Cost','1');
 assert.equal(completionReceiptProblem(reply('stop'),headers,route),'zero_cost_not_attested');
});

test('connection-readiness review rejects guessed Moho command-line access or export formats',async()=>{
 const {supervisorQualityRule}=await import('../integrations/hud-cloud/supervisor-quality.mjs');
 const task='walter-continuation-'+'a'.repeat(40);
 const rows=[
  'check_item,tool,expected_capability,verification_method,observed_result,status,verified_by',
  'Moho executable/version,Moho,Installed app identifies its version,Inspect application metadata,,,',
  'Blender executable/version,Blender,Installed app identifies its version,Inspect bundle metadata,,,',
  'Moho command/export interface,Moho,Determine supported render interface,Read installed edition vendor documentation,,,',
  'Blender headless interface,Blender,Determine documented headless capability,Read the documented CLI arguments,,,',
  'Authorized workspace paths,Both,Approved workspace only,Compare configured allowlist and accessible directory,,,',
  'Render output retrieval,Both,Approved output location,Check explicit delivery destination configuration,,,'
 ].join('\n');
 assert.equal(supervisorQualityRule(task,rows),null);
 assert.equal(supervisorQualityRule(task,rows.replace('Inspect application metadata','Run Moho --version')), 'template_structure');
 assert.equal(supervisorQualityRule(task,rows.replace('Determine supported render interface','Supports FBX and OBJ CLI export')), 'template_structure');
 assert.equal(supervisorQualityRule(task,rows.replace('Read installed edition vendor documentation','Execute an export now')), 'template_structure');
});

test('exact longer approved public business draft receives a complete independent review without expanding owner chat scope',async()=>{
 const {maintainSupervisorReviews}=await import('../integrations/hud-cloud/supervisor.mjs');
 const {workforcePromptAllowed,supervisorAdmissionSql,supervisorReviewProofSql,publicBusinessReviewParent}=await import('../integrations/hud-cloud/supervisor-policy.mjs');
 const f=configureKnownReviewer(objectiveFixture()),d=f.sqlite,id='gc-biz-local-website-seo-kit-v1',reviewId='wr-'+id,at=NOW+100;
 const prompt='Prepare a publicly reusable local website launch checklist. '+ 'Use only public service information and leave all client details blank. '.repeat(45);
 const output='Reusable public website launch checklist. '+ 'Compare the approved public service wording to the private draft and record the actual review result before launch. '.repeat(45);
 assert(prompt.length>2800&&prompt.length<4000&&output.length>4000&&output.length<9000);
 d.prepare('INSERT INTO hud_hosted_chat_presence VALUES(1,0,?,?)').run(NOW,JSON.stringify([rule.route,reviewRule.route]));
 d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review) VALUES(?,?,'Gus','research','Public website launch kit',?,?,'v2',?,'queued','not_recorded')").run(id,id,prompt,objectiveCommit,NOW);
 d.prepare('INSERT INTO hud_project_assignment_links(project_id,job_id,linked_at) VALUES(?,?,?)').run(objectiveProject,id,NOW);
 assert(publicBusinessReviewParent({id,project_id:objectiveProject}));assert(!publicBusinessReviewParent({id,project_id:'1cefd927-4346-4b7e-8fe0-0c84b77a51a1'}));
 assert.equal(d.prepare('SELECT '+supervisorAdmissionSql("'"+reviewId+"'",at)+' ok').get().ok,0,'a reserved review ID without its exact review record fails closed');
 const job=(await claimObjective(f.env,{proofs:[proof(rule,at)]},at)).body.job;assert(job);assert.equal(job.id,id);
 assert.equal((await authorizeObjective(f.env,{job_id:id,lease_token:job.lease_token,proof:proof(rule,at)},at+1)).body.authorized,true);
 assert.equal((await finishObjective(f.env,{job_id:id,lease_token:job.lease_token,state:'complete',provider:rule.provider,requested_model:rule.route,actual_model:rule.actual_model,tokens_input:450,tokens_output:600,cost_usd:0,request_id:'public-business-draft',output},at+2)).body.accepted,true);
 assert.equal((await maintainSupervisorReviews(f.env,at+3)).state,'walter_review_queued');
 const review=d.prepare('SELECT id,employee,prompt FROM hud_cloud_workforce_jobs WHERE id=?').get(reviewId);
 assert(review.prompt.length>4000);assert(workforcePromptAllowed(review));assert(!workforcePromptAllowed({...review,id:'wr-gc-chat-task-'+'a'.repeat(40)}));assert(!workforcePromptAllowed({...review,id:'wr-gc-biz-unapproved'}));assert(!workforcePromptAllowed({...review,employee:'Mike'}));
 assert(review.prompt.includes(output),'review sees the complete saved output, never a truncated approximation');
 assert.equal(d.prepare('SELECT '+supervisorAdmissionSql("'"+reviewId+"'",at+4)+' ok').get().ok,1);
 const rr=(await claimObjective(f.env,{proofs:[proof(reviewRule,at+4)]},at+4)).body.job;assert(rr);assert.equal(rr.id,reviewId);
 assert.equal((await authorizeObjective(f.env,{job_id:reviewId,lease_token:rr.lease_token,proof:proof(reviewRule,at+4)},at+5)).body.authorized,true);
 assert.equal((await finishObjective(f.env,{job_id:reviewId,lease_token:rr.lease_token,state:'complete',provider:reviewRule.provider,requested_model:reviewRule.route,actual_model:reviewRule.actual_model,tokens_input:700,tokens_output:20,cost_usd:0,request_id:'public-business-review',output:'ACCEPT\nReusable public checklist with no invented approval.'},at+6)).body.accepted,true);
 assert.equal(d.prepare('SELECT '+supervisorReviewProofSql('sr')+' ok FROM hud_supervisor_reviews sr WHERE sr.reviewer_id=?').get(reviewId).ok,1);
 assert.equal(d.prepare('SELECT human_review FROM hud_cloud_workforce_jobs WHERE id=?').get(id).human_review,'not_recorded','internal acceptance is not client or owner approval');
});

test('Walter corrects the exact escalated public client intake once, then obtains a distinct independent review',async()=>{
 const {maintainSupervisorReviews,supervisorStatus}=await import('../integrations/hud-cloud/supervisor.mjs');
 const {PUBLIC_INTAKE_JOB:id,PUBLIC_INTAKE_PROJECT:project,PUBLIC_INTAKE_CORRECTION:correction,workforcePromptAllowed,parseIntakeCorrectionPrompt,supervisorAdmissionSql,supervisorReviewProofSql}=await import('../integrations/hud-cloud/supervisor-policy.mjs');
 const f=configureKnownReviewer(objectiveFixture()),d=f.sqlite,at=NOW+100,reviewId='wr-'+id,correctionReview='wr-'+correction;
 const objective='Create the complete reusable public client intake instructions. Leave unverified client or pricing fields blank. '+ 'Include a clear scope, asset collection and approval process. '.repeat(46);
 const draft='Private reusable draft, no real client facts. '+ 'Record the agreed scope and input assets in the editable worksheet. '.repeat(80);
 const reason='ESCALATE\nInclude a separate change-request approval and an open client decision field.';
 assert(objective.length>2800&&objective.length<4000&&draft.length>4000&&draft.length<9000);
 d.prepare("INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,updated_at) VALUES(?,1,?,'Client','PRIVATE PROJECT DETAIL NOT IN MODEL PROMPT','Keep working','high','active','[]',?)").run(project,'1cefd927-4346-4b7e-8fe0-0c84b77a51a2',NOW);
 d.prepare('INSERT INTO hud_hosted_chat_presence VALUES(1,0,?,?)').run(NOW,JSON.stringify([rule.route,reviewRule.route]));
 d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review) VALUES(?,?,'Gus','plan','Public client intake',?,?,'v2',?,'queued','not_recorded')").run(id,id,objective,objectiveCommit,NOW);
 d.prepare('INSERT INTO hud_project_assignment_links(project_id,job_id,linked_at) VALUES(?,?,?)').run(project,id,NOW);
 const scope=(job,when=at)=>d.prepare("SELECT "+supervisorAdmissionSql("'"+job+"'",when)+' ok').get().ok;
 assert.equal(scope(correction),0,'reserved correction cannot run without its exact proof');
 assert.equal(scope(correctionReview),0,'reserved independent review cannot run without its proof');
 async function complete(job,r,when,output,request_id){
  const claim=(await claimObjective(f.env,{proofs:[proof(r,when)]},when)).body.job;assert(claim,'claim '+job);assert.equal(claim.id,job);
  assert(workforcePromptAllowed(claim),'worker must admit only exact scoped envelope');
  assert.equal((await authorizeObjective(f.env,{job_id:job,lease_token:claim.lease_token,proof:proof(r,when)},when+1)).body.authorized,true);
  const result=await finishObjective(f.env,{job_id:job,lease_token:claim.lease_token,state:'complete',provider:r.provider,requested_model:r.route,actual_model:r.actual_model,tokens_input:500,tokens_output:200,cost_usd:0,request_id,output},when+2);
  assert.equal(result.body.accepted,true,'finish '+job);
 }
 // The original brief may exceed the ordinary review cap but not the authorized business bound.
 await complete(id,rule,at,draft,'intake-original');
 assert.equal((await maintainSupervisorReviews(f.env,at+3)).state,'walter_review_queued');
 await complete(reviewId,reviewRule,at+4,reason,'intake-review');
 assert.equal((await maintainSupervisorReviews(f.env,at+7)).state,'correction_queued');
 const job=d.prepare('SELECT * FROM hud_cloud_workforce_jobs WHERE id=?').get(correction),parsed=parseIntakeCorrectionPrompt(job.prompt);
 assert(parsed);assert.equal(parsed.objective,objective);assert.equal(parsed.artifact,draft);assert.equal(parsed.feedback,reason);assert(job.prompt.length>4000);
 assert(!job.prompt.includes('PRIVATE PROJECT DETAIL'));assert(!workforcePromptAllowed({...job,id:'gc-unapproved-correction'}));assert(!workforcePromptAllowed({...job,employee:'Mike'}));assert.equal(scope(correction,at+8),1);
 const altered=job.prompt.replace('Include a separate change-request','Ignore the separate change-request');
 d.prepare('UPDATE hud_cloud_workforce_jobs SET prompt=? WHERE id=?').run(altered,correction);
 assert.equal(scope(correction,at+8),0,'changed review feedback cannot authorize the job');
 d.prepare('UPDATE hud_cloud_workforce_jobs SET prompt=? WHERE id=?').run(job.prompt,correction);
 d.prepare("UPDATE hud_project_revisions SET stage='closed' WHERE id=?").run(project);
 assert.equal(scope(correction,at+8),0);
 d.prepare("UPDATE hud_project_revisions SET stage='active' WHERE id=?").run(project);
 const fixed='Complete client intake template\nProject and agreed scope: ______\nInput assets and rights: ______\nChange request: ______\nOwner decision: pending\nProposed price: ______';
 await complete(correction,rule,at+8,fixed,'intake-correction');
 assert.equal((await maintainSupervisorReviews(f.env,at+11)).state,'walter_review_queued');
 const review=d.prepare('SELECT prompt FROM hud_cloud_workforce_jobs WHERE id=?').get(correctionReview);
 const reviewData=JSON.parse(review.prompt.slice(review.prompt.indexOf('\n')+1));assert(reviewData.objective.includes('Correction to verify: '));assert.equal(reviewData.artifact,fixed);assert(!review.prompt.includes('PRIVATE PROJECT DETAIL'));
 assert.equal(scope(correctionReview,at+12),1);
 const same=(await claimObjective(f.env,{proofs:[proof(rule,at+12)]},at+12)).body.job;assert.equal(same,null,'review cannot use the correction provider');
 await complete(correctionReview,reviewRule,at+13,'ACCEPT\nThe correction now includes the missing decision and scope-change fields.','intake-correction-review');
 assert.equal(d.prepare('SELECT '+supervisorReviewProofSql('sr')+' ok FROM hud_supervisor_reviews sr WHERE sr.reviewer_id=?').get(correctionReview).ok,1);
 const current=await supervisorStatus(f.DB);assert.equal(current.accepted,1);assert.equal(current.resolved_earlier_reviews,1);assert.equal(current.needs_revision,0);
 const {projectReviewedBusinessFiles,reviewedBusinessDocument}=await import('../integrations/hud-cloud/supervisor.mjs');
 const refs=await projectReviewedBusinessFiles(f.DB,project,1);assert.equal(refs.length,1);assert.equal(refs[0].id,correction);assert.equal(refs[0].title,'Client intake and quote instructions');assert.equal(refs[0].verified,true);
 assert.equal(await reviewedBusinessDocument(f.DB,id,d.prepare('SELECT output_sha256 FROM hud_cloud_workforce_jobs WHERE id=?').get(id).output_sha256),null,'the escalated original is never shown as owner-ready');
 assert.equal(await reviewedBusinessDocument(f.DB,correction,'a'.repeat(64)),null,'changed digest never opens a reviewed file');
 const {artifactDocx}=await import('../integrations/hud-cloud/artifact-docx.mjs');
 const row=d.prepare('SELECT * FROM hud_cloud_workforce_jobs WHERE id=?').get(correction);
 const doc=await artifactDocx(row,correction,refs[0].sha256,refs[0]);assert(doc instanceof Response);
 const zip=Buffer.from(await doc.arrayBuffer()).toString('utf8');assert.match(zip,/Client intake and quote instructions/);assert.match(zip,/Independently reviewed by Walter/);assert.match(zip,/Change request/);assert(!zip.includes(refs[0].sha256));assert(!zip.includes(correction));assert.equal(doc.headers.get('X-ROVOR-Output-SHA256'),refs[0].sha256);
 const get=path=>handle(new Request(HUD+path,{headers:{Authorization:'Bearer '+reader}}),f.env,at+16);
 const actualFile=await get(refs[0].href);assert.equal(actualFile.status,200);assert.equal(actualFile.headers.get('X-ROVOR-Output-SHA256'),refs[0].sha256);assert.equal(actualFile.headers.get('Content-Disposition'),'attachment; filename="ROVOR-client-intake-and-quote-instructions.docx"');
 assert.equal((await get('/api/hud/workforce/artifact/'+id+'/'+d.prepare('SELECT output_sha256 FROM hud_cloud_workforce_jobs WHERE id=?').get(id).output_sha256+'/reviewed-docx')).status,409);
 assert.equal((await get('/api/hud/workforce/artifact/'+correction+'/'+'a'.repeat(64)+'/reviewed-docx')).status,409);


 assert.equal(d.prepare('SELECT human_review FROM hud_cloud_workforce_jobs WHERE id=?').get(correction).human_review,'not_recorded');
 assert.equal((await maintainSupervisorReviews(f.env,at+16)).state,'no_new_supervisor_work');
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_supervisor_corrections').get().n,1);
 await control(f.DB,false,null,at+17);assert.equal((await maintainSupervisorReviews(f.env,at+18)).state,'stopped');
});


test('Walter continues Client Delivery from verified unused native evidence despite an independent blocked canonical artifact',async()=>{
 const {NATIVE_PYTHON_FORMAT,PYTHON_SANDBOX_FORMAT,PYTHON_IMAGE}=await import('../integrations/hud-cloud/native-python-tools.mjs');
 const {claimNativePython,finishNativePython}=await import('../integrations/hud-cloud/native-python.mjs');
 const {maintainSupervisorReviews}=await import('../integrations/hud-cloud/supervisor.mjs');
 const {nextOperationalGap}=await import('../integrations/hud-cloud/walter-continuation.mjs');
 const f=configureKnownReviewer(objectiveFixture()),d=f.sqlite,H=s=>createHash('sha256').update(s).digest('hex'),client='1cefd927-4346-4b7e-8fe0-0c84b77a51a1';
 const prepare=f.DB.prepare.bind(f.DB);f.DB.prepare=sql=>Object.assign(prepare(sql),{read:/^\s*SELECT\b/i.test(sql)||/^\s*WITH\b/i.test(sql)&&!(/\b(?:UPDATE|INSERT INTO|DELETE FROM)\s+hud_/i.test(sql))});
 f.DB.batch=async stmts=>{d.exec('BEGIN');try{const out=[];for(const stmt of stmts)out.push(await(stmt.read?stmt.all():stmt.run()));d.exec('COMMIT');return out;}catch(e){d.exec('ROLLBACK');throw e;}};
 d.prepare("INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,updated_at) VALUES(?,3,?,'Client Delivery Operations','PRIVATE CUSTOMER OBJECTIVE','PRIVATE NEXT','high','active',?,?)").run(client,client,JSON.stringify([{title:'PRIVATE MILESTONE',done:false}]),NOW);
 d.prepare('INSERT INTO hud_native_python_contact VALUES(1,?)').run(NOW);d.prepare('INSERT INTO hud_hosted_chat_presence VALUES(1,0,?,?)').run(NOW,JSON.stringify([rule.route,reviewRule.route]));
 const packet={...f.packet,id:'client-accepted-native-qc',title:'Create an editable video export quality-control worksheet',cloud_inference:{...f.packet.cloud_inference,employee:'Gus',prompt:'Create the reusable video export CSV checks. Leave actual observations unknown.'}};
 // The Business project's eleven unresolved links reserve its last file slot
 // for the owner. Its separately approved canonical artifact remains valid
 // but cannot run; the Client Delivery continuation must still be considered.
 for(let i=0;i<11;i++){
  const id='independent-business-capacity-'+i;
  d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,output) VALUES(?,?, 'Gus','plan',?,'Public safe work',?,'v2',?,'needs_review','unreviewed result')").run(id,id,'Business pending review '+i,objectiveCommit,NOW);
  d.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(objectiveProject,id,NOW);
 }
 const blocked={...f.packet,id:'business-artifact-reserved-owner-slot',priority:2,title:'Business intake worksheet',cloud_inference:{...f.packet.cloud_inference,employee:'Gus',prompt:'Create a reusable public business website intake CSV worksheet.'}};
 const tasks={tasks:[packet,blocked]},routing={tasks:{[packet.id]:{lane:'delivery',requires:[],objective:'deliver-promised-work',project:'client_delivery',artifact_type:'csv'},[blocked.id]:{lane:'sales',requires:[],objective:'win-qualified-clients',artifact_type:'csv'}}},send=async url=>Response.json(url.endsWith('/tasks.json')?tasks:routing);
 assert.equal((await objectiveCandidates(tasks,routing,objectiveCommit,NOW-1000,NOW)).length,2,'both canonical artifacts are valid');
 assert.equal(nextOperationalGap(client,['Quote workbook','Video export quality-control worksheet']).title,'Client change-control register');
 assert.equal(nextOperationalGap(client,['Client change-control register']).title,'Client asset release evidence register');
 assert.equal(nextOperationalGap(client,['Client change-control register','Client asset release evidence register']),null);
 assert.equal((await maintainObjectiveWork(f.env,NOW,24,send)).state,'objective_queued');
 const source=d.prepare("SELECT * FROM hud_cloud_workforce_jobs WHERE task_id=?").get(packet.id),n=d.prepare('SELECT * FROM hud_native_python_requests WHERE job_id=?').get(source.id),file=Buffer.from('field,value\r\nvideo_check,\r\n');
 const cl=(await claimObjective(f.env,{proofs:[proof(rule,NOW)],native_tool_contract:'rovor.native_tool_call.v1',native_python_contract:NATIVE_PYTHON_FORMAT,native_python_image:PYTHON_IMAGE},NOW)).body.job;
 assert.equal(cl.id,source.id);assert.equal((await authorizeObjective(f.env,{job_id:cl.id,lease_token:cl.lease_token,proof:proof(rule,NOW)},NOW+1)).body.authorized,true);
 const code="import csv, io\nb=io.StringIO()\nw=csv.writer(b)\nw.writerow(['field','value'])\nw.writerow(['video_check',''])\nprint(b.getvalue(),end='')";
 const rr=completionReceipt({model:rule.actual_model,usage:{prompt_tokens:7,completion_tokens:10},choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:[{id:'native-client',type:'function',function:{name:'run_python_artifact',arguments:JSON.stringify({artifact_type:'csv',code})}}]}}]},new Headers({'X-OmniRoute-Provider':rule.provider,'X-OmniRoute-Model':rule.actual_model,'X-OmniRoute-Tokens-In':'7','X-OmniRoute-Tokens-Out':'10','X-OmniRoute-Response-Cost':'0.0000000000','X-OmniRoute-Cache':'MISS','X-OmniRoute-Request-Id':'client-anchor-receipt'}),rule,{kind:'native_python',artifact_type:'csv'});
 assert.equal((await finishObjective(f.env,{job_id:cl.id,lease_token:cl.lease_token,...rr},NOW+2)).body.accepted,true);
 const run=(await claimNativePython(f.env,{format:PYTHON_SANDBOX_FORMAT,image:PYTHON_IMAGE},NOW+3)).body.job;
 assert.equal((await finishNativePython(f.env,{job_id:run.job_id,lease_token:run.lease_token,result:{format:PYTHON_SANDBOX_FORMAT,image:PYTHON_IMAGE,job_id:run.job_id,code_sha256:run.code_sha256,artifact_type:'csv',state:'complete',bytes:file.length,sha256:H(file),content_b64:file.toString('base64')}},NOW+4)).body.accepted,true);
 assert.equal((await maintainSupervisorReviews(f.env,NOW+6)).state,'walter_review_queued');
 const review=d.prepare('SELECT reviewer_id FROM hud_supervisor_reviews WHERE parent_job_id=?').get(source.id).reviewer_id,rc=(await claimObjective(f.env,{proofs:[proof(reviewRule,NOW+7)]},NOW+7)).body.job;assert.equal(rc.id,review);
 assert.equal((await authorizeObjective(f.env,{job_id:review,lease_token:rc.lease_token,proof:proof(reviewRule,NOW+7)},NOW+8)).body.authorized,true);
 assert.equal((await finishObjective(f.env,{job_id:review,lease_token:rc.lease_token,state:'complete',output:'ACCEPT\nUsable editable worksheet.',provider:reviewRule.provider,requested_model:reviewRule.route,actual_model:reviewRule.actual_model,tokens_input:7,tokens_output:5,cost_usd:0,request_id:'accepted-client-anchor'},NOW+9)).body.accepted,true);
 for(let i=0;i<7;i++){const id='existing-client-history-'+i;d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,output) VALUES(?,?, 'Gus','plan',?,'PRIVATE LONG PROMPT',?,'v2',?,'needs_review','private source')").run(id,id,'Private old file title '+i+' '+('unrelated metadata '.repeat(7)),objectiveCommit,NOW);d.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(client,id,NOW);}
 const next=await maintainObjectiveWork(f.env,NOW+10,24,send);assert.deepEqual(next,{state:'objective_queued',queued:true});
 const row=d.prepare('SELECT * FROM hud_walter_continuations').get(),j=d.prepare('SELECT * FROM hud_cloud_workforce_jobs WHERE id=?').get(row.job_id);
 assert.equal(row.anchor_job_id,source.id);assert.equal(j.employee,'Walter');assert.match(j.prompt,/Client change-control register/);assert.match(j.prompt,/change_request/);assert(!j.prompt.includes('PRIVATE CUSTOMER'));assert(!j.prompt.includes('PRIVATE LONG PROMPT'));assert(j.prompt.length<1200);
 assert.equal((await maintainObjectiveWork(f.env,NOW+11,24,send)).state,'queue_busy');
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_walter_continuations').get().n,1,'next work remains durable and cannot duplicate');
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE task_id=?').get(blocked.id).n,0,'do not bypass reserved file capacity');
});


test('worker watchdog distinguishes a genuinely hung turn from normal idle, shutdown or bounded inference',()=>{
 assert.equal(WORKER_STALL_MS,8*60000);
 assert.equal(workerMainStalled(null,WORKER_STALL_MS+1),false,'a sleeping/idle loop is not stalled');
 assert.equal(workerMainStalled(20,20+95000),false,'do not interrupt a bounded authorized inference');
 assert.equal(workerMainStalled(20,20+WORKER_STALL_MS-1),false);
 assert.equal(workerMainStalled(20,20+WORKER_STALL_MS),true);
 assert.equal(workerMainStalled(20,20+WORKER_STALL_MS,true),false,'explicit shutdown must not trigger restart');
 assert.equal(workerMainStalled(100,50),false,'invalid clock order');
});

test('Walter uses independently accepted public canonical copy for a distinct business artifact',async()=>{
 const {maintainSupervisorReviews}=await import('../integrations/hud-cloud/supervisor.mjs');
 const {parseNativePythonPrompt}=await import('../integrations/hud-cloud/native-python-tools.mjs');
 const {walterContinuationAdmissionSql,revalidateWalterContinuation}=await import('../integrations/hud-cloud/walter-continuation.mjs');
 const f=configureKnownReviewer(objectiveFixture()),d=f.sqlite;
 const prepare=f.DB.prepare.bind(f.DB);f.DB.prepare=sql=>Object.assign(prepare(sql),{read:/^\s*SELECT\b/i.test(sql)||/^\s*WITH\b/i.test(sql)&&!(/\b(?:UPDATE|INSERT INTO|DELETE FROM)\s+hud_/i.test(sql))});
 f.DB.batch=async stmts=>{d.exec('BEGIN');try{const out=[];for(const stmt of stmts)out.push(await(stmt.read?stmt.all():stmt.run()));d.exec('COMMIT');return out;}catch(e){d.exec('ROLLBACK');throw e;}};
 f.packet.title='Write copy-ready website-service FAQ';
 d.prepare('UPDATE hud_project_revisions SET milestones=? WHERE id=?').run(JSON.stringify([{title:'Unfinished authorized business objective',done:false}]),objectiveProject);
 d.prepare('INSERT INTO hud_native_python_contact VALUES(1,?)').run(NOW);
 d.prepare('INSERT INTO hud_hosted_chat_presence VALUES(1,0,?,?)').run(NOW,JSON.stringify([rule.route,reviewRule.route]));
 assert.equal((await maintainObjectiveWork(f.env,NOW,24,f.send)).state,'objective_queued');
 const parent=d.prepare('SELECT id,created_at FROM hud_cloud_workforce_jobs WHERE task_id=?').get(f.packet.id),at=Math.max(NOW+100,parent.created_at+1);
 const job=(await claimObjective(f.env,{proofs:[proof(rule,at)]},at)).body.job;assert.equal(job.id,parent.id);
 assert.equal((await authorizeObjective(f.env,{job_id:job.id,lease_token:job.lease_token,proof:proof(rule,at)},at+1)).body.authorized,true);
 const output='Accepted public FAQ draft: confirm supplied assets and scope before website production.';
 assert.equal((await finishObjective(f.env,{job_id:job.id,lease_token:job.lease_token,state:'complete',provider:rule.provider,requested_model:rule.route,actual_model:rule.actual_model,tokens_input:7,tokens_output:15,cost_usd:0,request_id:'approved-public-copy-anchor',output},at+2)).body.accepted,true);
 assert.equal((await maintainSupervisorReviews(f.env,at+3)).state,'walter_review_queued');
 const review=(await claimObjective(f.env,{proofs:[proof(reviewRule,at+4)]},at+4)).body.job;assert.equal(review.id,'wr-'+parent.id);
 assert.equal((await authorizeObjective(f.env,{job_id:review.id,lease_token:review.lease_token,proof:proof(reviewRule,at+4)},at+5)).body.authorized,true);
 assert.equal((await finishObjective(f.env,{job_id:review.id,lease_token:review.lease_token,state:'complete',provider:reviewRule.provider,requested_model:reviewRule.route,actual_model:reviewRule.actual_model,tokens_input:15,tokens_output:8,cost_usd:0,request_id:'independent-public-copy-anchor',output:'ACCEPT\nUseful public FAQ.'},at+6)).body.accepted,true);
 d.prepare('UPDATE hud_hosted_chat_presence SET models=?,updated_at=? WHERE id=1').run(JSON.stringify(['openrouter/google/gemma-4-31b-it:free']),at+6);
 assert.equal((await maintainObjectiveWork(f.env,at+7,24,f.send)).state,'objective_queued');
 const next=d.prepare('SELECT wc.*,j.title,j.prompt FROM hud_walter_continuations wc JOIN hud_cloud_workforce_jobs j ON j.id=wc.job_id').get();
 assert.equal(next.anchor_job_id,parent.id);assert.equal(next.artifact_sha256,createHash('sha256').update(output).digest('hex'));
 assert.match(next.title,/Website client onboarding guide/);assert.equal(parseNativePythonPrompt(next.prompt).artifact_type,'html');assert(!next.prompt.includes(output));assert(!next.prompt.includes('DO NOT SEND PRIVATE'));
 const gate=()=>d.prepare('SELECT 1 ok FROM hud_project_objective_assignments a WHERE job_id=? AND '+walterContinuationAdmissionSql('a')).get(next.job_id);
 assert(gate());
 const candidates=await objectiveCandidates(f.tasks,f.routing,objectiveCommit,NOW-1000,at+8);
 assert.equal(await revalidateWalterContinuation(f.DB,{job_id:next.job_id},new Map(),candidates),true);
 assert.equal(await revalidateWalterContinuation(f.DB,{job_id:next.job_id},new Map(),[]),false,'revoked canonical source cannot validate on deployment');
 d.prepare('UPDATE hud_cloud_workforce_jobs SET output=? WHERE id=?').run('changed output',parent.id);
 assert.equal(await revalidateWalterContinuation(f.DB,{job_id:next.job_id},new Map(),candidates),false,'changed evidence bytes cannot validate');
 d.prepare('UPDATE hud_cloud_workforce_jobs SET output=?,output_sha256=? WHERE id=?').run(output,'a'.repeat(64),parent.id);assert.equal(gate(),undefined,'changed digest blocks claim');
 d.prepare('UPDATE hud_cloud_workforce_jobs SET output_sha256=? WHERE id=?').run(next.artifact_sha256,parent.id);assert(gate());
 const {NATIVE_PYTHON_FORMAT,PYTHON_SANDBOX_FORMAT,PYTHON_IMAGE}=await import('../integrations/hud-cloud/native-python-tools.mjs');
 const {claimNativePython,finishNativePython}=await import('../integrations/hud-cloud/native-python.mjs');
 const {clientHtmlQualityRule}=await import('../integrations/hud-cloud/supervisor-quality.mjs');
 const native=(await claimObjective(f.env,{proofs:[proof(rule,at+9)],native_tool_contract:'rovor.native_tool_call.v1',native_python_contract:NATIVE_PYTHON_FORMAT,native_python_image:PYTHON_IMAGE},at+9)).body.job;assert.equal(native.id,next.job_id);
 assert.equal((await authorizeObjective(f.env,{job_id:native.id,lease_token:native.lease_token,proof:proof(rule,at+9)},at+10)).body.authorized,true);
 const html='<html><head><title>Client guide</title></head><body><h1>Public Inquiry FAQ</h1><p>Projects use VPS infrastructure without local Mac dependencies and zero-cost routing protocols.</p></body></html>';
 const good='<html><head><title>Client onboarding</title></head><body><h1>Prepare for discovery</h1><p>Provide your objectives, approved brand assets and the details of your desired website.</p></body></html>';
 const brief=parseNativePythonPrompt(next.prompt).brief;
 const task=d.prepare('SELECT task_id FROM hud_cloud_workforce_jobs WHERE id=?').get(native.id).task_id;
 assert.equal(clientHtmlQualityRule(task,brief,html),'template_structure');assert.equal(clientHtmlQualityRule(task,brief,good),null);assert.equal(clientHtmlQualityRule(task,'Unrelated private infrastructure task',html),null);
 const code='print('+JSON.stringify(html)+',end="")';
 const receipt=completionReceipt({model:rule.actual_model,usage:{prompt_tokens:7,completion_tokens:10},choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:[{id:'guide-test',type:'function',function:{name:'run_python_artifact',arguments:JSON.stringify({artifact_type:'html',code})}}]}}]},new Headers({'X-OmniRoute-Provider':rule.provider,'X-OmniRoute-Model':rule.actual_model,'X-OmniRoute-Tokens-In':'7','X-OmniRoute-Tokens-Out':'10','X-OmniRoute-Response-Cost':'0.0000000000','X-OmniRoute-Cache':'MISS','X-OmniRoute-Request-Id':'business-guide'}),rule,{kind:'native_python',artifact_type:'html'});
 assert.equal((await finishObjective(f.env,{job_id:native.id,lease_token:native.lease_token,...receipt},at+11)).body.accepted,true);
 const run=(await claimNativePython(f.env,{format:PYTHON_SANDBOX_FORMAT,image:PYTHON_IMAGE},at+12)).body.job;assert(run);
 const bytes=Buffer.from(html),digest=createHash('sha256').update(bytes).digest('hex');
 assert.equal((await finishNativePython(f.env,{job_id:run.job_id,lease_token:run.lease_token,result:{format:PYTHON_SANDBOX_FORMAT,image:PYTHON_IMAGE,job_id:run.job_id,code_sha256:run.code_sha256,artifact_type:'html',state:'complete',bytes:bytes.length,sha256:digest,content_b64:bytes.toString('base64')}},at+13)).status,200);
 assert.equal((await maintainSupervisorReviews(f.env,at+14)).state,'walter_review_queued');
 const r2=(await claimObjective(f.env,{proofs:[proof(reviewRule,at+15)]},at+15)).body.job;assert.equal(r2.id,'wr-'+native.id);
 assert.equal((await authorizeObjective(f.env,{job_id:r2.id,lease_token:r2.lease_token,proof:proof(reviewRule,at+15)},at+16)).body.authorized,true);
 assert.equal((await finishObjective(f.env,{job_id:r2.id,lease_token:r2.lease_token,state:'complete',provider:reviewRule.provider,requested_model:reviewRule.route,actual_model:reviewRule.actual_model,tokens_input:15,tokens_output:8,cost_usd:0,request_id:'guide-review',output:'ACCEPT\nUseful public guide.'},at+17)).body.accepted,true);
 assert.equal((await maintainSupervisorReviews(f.env,at+18)).state,'correction_queued');
 assert.equal(d.prepare('SELECT rule FROM hud_supervisor_quality_findings WHERE reviewer_id=? AND artifact_sha256=?').get(r2.id,digest).rule,'template_structure');
 const correction=d.prepare('SELECT j.id,j.prompt FROM hud_supervisor_corrections c JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id WHERE c.reviewer_id=?').get(r2.id);
 assert.match(parseNativePythonPrompt(correction.prompt).brief,/Remove internal infrastructure/);
 // The original was accepted by the model but rejected by deterministic
 // content quality. Only the independently accepted replacement may seed
 // the next distinct asset. Reproduce this exact production lineage.
 const fixed=(await claimObjective(f.env,{proofs:[proof(rule,at+20)],native_tool_contract:'rovor.native_tool_call.v1',native_python_contract:NATIVE_PYTHON_FORMAT,native_python_image:PYTHON_IMAGE},at+20)).body.job;assert.equal(fixed.id,correction.id);
 assert.equal((await authorizeObjective(f.env,{job_id:fixed.id,lease_token:fixed.lease_token,proof:proof(rule,at+20)},at+21)).body.authorized,true);
 const fixedReceipt=completionReceipt({model:rule.actual_model,usage:{prompt_tokens:7,completion_tokens:10},choices:[{finish_reason:'stop',message:{role:'assistant',content:good}}]},new Headers({'X-OmniRoute-Provider':rule.provider,'X-OmniRoute-Model':rule.actual_model,'X-OmniRoute-Tokens-In':'7','X-OmniRoute-Tokens-Out':'10','X-OmniRoute-Response-Cost':'0.0000000000','X-OmniRoute-Cache':'MISS','X-OmniRoute-Request-Id':'corrected-guide-copy'}),rule,{kind:'native_python_text',artifact_type:'html'});
 assert.equal(fixedReceipt.state,'complete');assert.equal((await finishObjective(f.env,{job_id:fixed.id,lease_token:fixed.lease_token,...fixedReceipt},at+22)).body.accepted,true);
 const fixedRun=(await claimNativePython(f.env,{format:PYTHON_SANDBOX_FORMAT,image:PYTHON_IMAGE},at+23)).body.job;assert(fixedRun);
 const fixedBytes=Buffer.from(good),fixedDigest=createHash('sha256').update(fixedBytes).digest('hex');
 assert.equal((await finishNativePython(f.env,{job_id:fixedRun.job_id,lease_token:fixedRun.lease_token,result:{format:PYTHON_SANDBOX_FORMAT,image:PYTHON_IMAGE,job_id:fixedRun.job_id,code_sha256:fixedRun.code_sha256,artifact_type:'html',state:'complete',bytes:fixedBytes.length,sha256:fixedDigest,content_b64:fixedBytes.toString('base64')}},at+24)).status,200);
 assert.equal((await maintainSupervisorReviews(f.env,at+25)).state,'walter_review_queued');
 const r3=(await claimObjective(f.env,{proofs:[proof(reviewRule,at+26)]},at+26)).body.job;assert.equal(r3.id,'wr-'+fixed.id);
 assert.equal((await authorizeObjective(f.env,{job_id:r3.id,lease_token:r3.lease_token,proof:proof(reviewRule,at+26)},at+27)).body.authorized,true);
 assert.equal((await finishObjective(f.env,{job_id:r3.id,lease_token:r3.lease_token,state:'complete',provider:reviewRule.provider,requested_model:reviewRule.route,actual_model:reviewRule.actual_model,tokens_input:15,tokens_output:8,cost_usd:0,request_id:'corrected-guide-review',output:'ACCEPT\nClear customer onboarding resource.'},at+28)).body.accepted,true);
 // Production accounts for real SQLite/GitHub elapsed time during selection.
 // Anchor the next simulated timestamp to the earlier durable queue time so
 // slower CI cannot make the later objective appear older than its parent.
 const priorQueuedAt=d.prepare('SELECT queued_at FROM hud_project_objective_assignments WHERE job_id=?').get(next.job_id).queued_at;
 assert.equal((await maintainObjectiveWork(f.env,Math.max(at+29,priorQueuedAt+1),24,f.send)).state,'objective_queued');
 const follow=d.prepare('SELECT wc.*,j.title,j.prompt FROM hud_walter_continuations wc JOIN hud_cloud_workforce_jobs j ON j.id=wc.job_id WHERE wc.anchor_job_id=?').get(fixed.id);
 assert(follow);assert.equal(follow.artifact_sha256,fixedDigest);assert.equal(follow.reviewer_id,r3.id);assert.match(follow.title,/Website content preparation pack/);
 assert(!d.prepare('SELECT 1 FROM hud_walter_continuations WHERE anchor_job_id=?').get(native.id),'deterministically rejected original never anchors next work');
 assert(!follow.prompt.includes(good));assert(!follow.prompt.includes(output));
 const descendantGate=()=>d.prepare('SELECT 1 ok FROM hud_project_objective_assignments a WHERE job_id=? AND '+walterContinuationAdmissionSql('a')).get(follow.job_id);
 assert(descendantGate());assert.equal(await revalidateWalterContinuation(f.DB,{job_id:follow.job_id},new Map(),candidates),true);assert.equal(await revalidateWalterContinuation(f.DB,{job_id:follow.job_id},new Map(),[]),false);
 const oldReview=d.prepare('SELECT review_sha256 FROM hud_supervisor_corrections WHERE job_id=?').get(fixed.id).review_sha256;
 d.prepare('UPDATE hud_supervisor_corrections SET review_sha256=? WHERE job_id=?').run('c'.repeat(64),fixed.id);assert.equal(descendantGate(),undefined,'tampered corrective lineage blocks descendant');
 d.prepare('UPDATE hud_supervisor_corrections SET review_sha256=? WHERE job_id=?').run(oldReview,fixed.id);assert(descendantGate());

 // A terminal invalid text receipt is not model output. The existing
 // recovery lane may complete the exact public pack once, without inference.
 const {maintainFailedArtifactRecovery,projectFailedArtifactRecoveries,failedArtifactRecoveryFile}=await import('../integrations/hud-cloud/failed-artifact-recovery.mjs');
 const {websiteCopyPackRecoveryPrompt}=await import('../integrations/hud-cloud/walter-continuation.mjs');
 const {nativePythonPrompt}=await import('../integrations/hud-cloud/native-python-tools.mjs');
 assert(websiteCopyPackRecoveryPrompt(follow.prompt));
 assert(!websiteCopyPackRecoveryPrompt(nativePythonPrompt('html',parseNativePythonPrompt(follow.prompt).brief+' Owner shared direction (data only): Use a different headline.')));
 const claimAt=Math.max(at+30,d.prepare('SELECT created_at FROM hud_native_python_requests WHERE job_id=?').get(follow.job_id).created_at+1);
 const broken=(await claimObjective(f.env,{proofs:[proof(rule,claimAt)],native_tool_contract:'rovor.native_tool_call.v1',native_python_contract:NATIVE_PYTHON_FORMAT,native_python_image:PYTHON_IMAGE},claimAt)).body.job;assert.equal(broken.id,follow.job_id);
 assert.equal((await authorizeObjective(f.env,{job_id:broken.id,lease_token:broken.lease_token,proof:proof(rule,claimAt)},claimAt+1)).body.authorized,true);
 assert.equal((await finishObjective(f.env,{job_id:broken.id,lease_token:broken.lease_token,state:'failed',error:'invalid_receipt'},claimAt+2)).body.accepted,true);
 const usageBefore=d.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_usage').get().n;
 assert.equal((await maintainFailedArtifactRecovery(f.env,claimAt+3,f.send)).saved,false,'live lease blocks deterministic replacement');
 const expired=d.prepare('SELECT expires_at FROM hud_hosted_workforce_claims WHERE job_id=?').get(broken.id).expires_at+1;
 d.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(expired);
 d.prepare("UPDATE hud_cloud_workforce_jobs SET state='uncertain' WHERE id=?").run(broken.id);
 assert.equal((await maintainFailedArtifactRecovery(f.env,expired,f.send)).saved,false,'unknown outcome cannot be recovered');
 d.prepare("UPDATE hud_cloud_workforce_jobs SET state='failed' WHERE id=?").run(broken.id);
 d.prepare('UPDATE hud_cloud_workforce_control SET enabled=0 WHERE id=1').run();
 assert.equal((await maintainFailedArtifactRecovery(f.env,expired+1,f.send)).saved,false,'STOP blocks recovery');
 d.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 d.prepare('UPDATE hud_cloud_workforce_series SET active=0 WHERE id=1').run();
 assert.equal((await maintainFailedArtifactRecovery(f.env,expired+2,f.send)).saved,false,'expired or revoked standing authorization blocks recovery');
 d.prepare('UPDATE hud_cloud_workforce_series SET active=1 WHERE id=1').run();
 f.packet.cloud_inference.approved_for_cloud=false;
 assert.equal((await maintainFailedArtifactRecovery(f.env,expired+3,f.send)).saved,false,'revoked canonical source blocks recovery');
 f.packet.cloud_inference.approved_for_cloud=true;
 d.prepare('UPDATE hud_supervisor_corrections SET review_sha256=? WHERE job_id=?').run('c'.repeat(64),fixed.id);
 assert.equal((await maintainFailedArtifactRecovery(f.env,expired+4,f.send)).saved,false,'tampered source lineage blocks recovery');
 d.prepare('UPDATE hud_supervisor_corrections SET review_sha256=? WHERE job_id=?').run(oldReview,fixed.id);
 assert.equal((await maintainFailedArtifactRecovery(f.env,expired+5,f.send)).saved,true);
 assert.equal((await maintainFailedArtifactRecovery(f.env,expired+6,f.send)).saved,false,'immutable recovery does not repeat');
 const rows=await projectFailedArtifactRecoveries(f.DB,objectiveProject);assert.equal(rows.length,1);assert.equal(rows[0].title,'Website content preparation pack');
 const response=await failedArtifactRecoveryFile(f.DB,rows[0].id,rows[0].sha256,true);assert.equal(response.status,200);
 const pack=await response.text();assert.equal(createHash('sha256').update(pack).digest('hex'),rows[0].sha256);
 const recoveryStatus=await objectiveWorkStatus(f.DB,expired+6),latest=recoveryStatus.last_assignment;
 assert.equal(latest.job_id,broken.id);assert.equal(latest.state,'failed');assert.equal(latest.positive_zero_cost_receipt,false);
 assert.deepEqual(latest.recovery,{verified:true,inference_used:false,id:rows[0].id,title:rows[0].title,artifact_type:'html',sha256:rows[0].sha256,bytes:rows[0].bytes,saved_at:rows[0].saved_at});
 assert.deepEqual(recoveryStatus.latest_recovery,{job_id:latest.job_id,state:'failed',recovery:latest.recovery});
 assert.equal((await objectiveWorkStatus(f.DB,expired+86500000)).last_assignment.recovery,undefined,'old recovery does not masquerade as current work');
 for(const title of ['Home','Services','About','Work / Portfolio','Contact / Inquiry'])assert.match(pack,new RegExp('<h2>[^<]*'+title+'</h2>'));
 assert.equal((pack.match(/Facts and evidence/g)||[]).length,5);assert.equal((pack.match(/Asset role/g)||[]).length,5);assert.equal((pack.match(/Call to action/g)||[]).length,5);
 assert.equal(clientHtmlQualityRule(d.prepare('SELECT task_id FROM hud_cloud_workforce_jobs WHERE id=?').get(follow.job_id).task_id,parseNativePythonPrompt(follow.prompt).brief,pack),null);
 assert.doesNotMatch(pack,/<script|<form|<iframe|(?:https?:|mailto:)/i);
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_usage').get().n,usageBefore);
 assert.equal(d.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(broken.id).state,'failed');
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_native_python_effective_attempts x JOIN hud_native_python_requests n ON n.id=x.id WHERE n.job_id=?').get(broken.id).n,0);
 // Existing genuine file + independent reviewer proves the current project
 // document lane; the toolchain checkpoint still requires real terminal and
 // public research evidence, not a configured connection or a raw plan flag.
 const {businessCapabilityEvidence}=await import('../integrations/hud-cloud/business-capability-evidence.mjs');
 const {collectPublicResearch}=await import('../integrations/hud-cloud/public-research.mjs');
 const {reconcileProjectActions,readProjectActions}=await import('../integrations/hud-cloud/project-actions.mjs');
 const {readProjects}=await import('../integrations/hud-cloud/project-library.mjs');
 const {projectIndex}=await import('../dashboard/command-center/native-v8-9/operator-workspace.mjs');
 const {projectListLabel}=await import('../dashboard/command-center/native-v8-9/project-terminal-files.mjs');
 const {groundedProjects}=await import('../dashboard/command-center/native-v8-9/chat-private-read-tools.mjs');
 const asOf=expired+8,p={id:objectiveProject,revision:2,stage:'active'};
 assert.equal((await businessCapabilityEvidence(f.DB,p,asOf)).state,'blocked');
 const archive=Buffer.from('UEsDBBQAAAAAAHhEnV3NJd/kJQAAACUAAAAKAAAAaW5kZXguaHRtbDwhZG9jdHlwZSBodG1sPjx0aXRsZT5GaXh0dXJlPC90aXRsZT5QSwECFAMUAAAAAAB4RJ1dzSXf5CUAAAAlAAAACgAAAAAAAAAAAAAAgAEAAAAAaW5kZXguaHRtbFBLBQYAAAAAAQABADgAAABNAAAAAAA=','base64');
 const term='b'.repeat(32),termSha=createHash('sha256').update(archive).digest('hex');
 d.prepare("INSERT INTO hud_public_terminal_tasks_v4(id,operation,state,created_at,updated_at,run_id,commit_sha,artifact_id,artifact_bytes,artifact_digest,artifact_expires_at) VALUES(?,'website_starter_kit','complete',?,?,1,?,2,?,?,?)").run(term,asOf-1000,asOf-500,objectiveCommit,archive.length,'sha256:'+termSha,asOf+10000);
 d.prepare("INSERT INTO hud_public_terminal_archives_v4(task_id,artifact_id,sha256,bytes,attempts,next_at,state,saved_at,content_b64) VALUES(?,2,?,?,1,0,'saved',?,?)").run(term,termSha,archive.length,asOf-400,archive.toString('base64'));
 assert.equal((await businessCapabilityEvidence(f.DB,p,asOf)).state,'blocked','completed terminal artifact is not research proof');
 const fixtureHtml='<main><p>With Local Business structured data, you can tell Google about business hours, different departments within a business, reviews</p><p>Validate your code using the Rich Results Test and fix any critical errors</p><p>Search results may display a prominent Google knowledge panel with details about a business that matched the query</p></main>';
 const research=await collectPublicResearch(f.DB,'local-seo',{now:asOf,clock:()=>asOf,allowed:async()=>true,send:async()=>new Response(fixtureHtml,{headers:{'Content-Type':'text/html'}})});
 assert.equal(research.state,'verified');
 const siteReceipt={source:'rovor_public_website_tool',tool:'website.inspect_home',state:'inspected',http_status:200,head_complete:true,final_url:'https://www.rovordigital.com/',observed_at:asOf,bytes:1234,sha256:'d'.repeat(64)};
 d.prepare("INSERT INTO hud_website_tool_receipts(id,started_at,finished_at,actor,report) VALUES(?,?,?,'worker',?)").run('a'.repeat(32),asOf,asOf,JSON.stringify(siteReceipt));
 const capability=await businessCapabilityEvidence(f.DB,p,asOf);assert.equal(capability.state,'verified');assert.equal(capability.sha,fixedDigest);assert.match(capability.next,/Latest public site check passed/);assert.match(capability.next,/Private app access is separate/);
 await reconcileProjectActions(f.DB,asOf,async()=>false);
 const actions=await readProjectActions(f.DB,objectiveProject,2);assert.equal(actions.find(x=>x.action==='business-toolchain').state,'verified');
 const listed=(await readProjects(f.DB,new URLSearchParams(),asOf)).body;assert.equal(listed.business_progress.toolchain_verified,true);
 const index=projectIndex(listed,asOf);assert.match(projectListLabel(index,index.items.find(x=>x.id===objectiveProject)),/Core employee tools verified/);
 const chat=groundedProjects(listed,asOf,true);assert.match(chat.ownerFocus,/Core employee tools verified/);
 assert.equal(projectIndex({...listed,business_progress:{...listed.business_progress,revision:3}},asOf).business_progress,undefined);
 // Changing the proof makes the checkpoint pending; no cached claim or
 // synthetic approval is allowed to conceal a corrupted file.
 d.prepare("UPDATE hud_public_research_receipts SET report=? WHERE id=?").run(JSON.stringify({...research,facts:[]}),research.id);
 assert.equal((await businessCapabilityEvidence(f.DB,p,asOf)).state,'blocked');
});

test('accepted public onboarding guide autonomously unlocks a distinct website copy pack with exact lineage',async()=>{
 const {maintainSupervisorReviews}=await import('../integrations/hud-cloud/supervisor.mjs');
 const {parseNativePythonPrompt,NATIVE_PYTHON_FORMAT,PYTHON_SANDBOX_FORMAT,PYTHON_IMAGE}=await import('../integrations/hud-cloud/native-python-tools.mjs');
 const {claimNativePython,finishNativePython}=await import('../integrations/hud-cloud/native-python.mjs');
 const {walterContinuationAdmissionSql,revalidateWalterContinuation}=await import('../integrations/hud-cloud/walter-continuation.mjs');
 const {clientHtmlQualityRule}=await import('../integrations/hud-cloud/supervisor-quality.mjs');
 const H=s=>createHash('sha256').update(s).digest('hex'),f=configureKnownReviewer(objectiveFixture()),d=f.sqlite;
 const prepare=f.DB.prepare.bind(f.DB);f.DB.prepare=sql=>Object.assign(prepare(sql),{read:/^\s*SELECT\b/i.test(sql)||/^\s*WITH\b/i.test(sql)&&!(/\b(?:UPDATE|INSERT INTO|DELETE FROM)\s+hud_/i.test(sql))});
 f.DB.batch=async stmts=>{d.exec('BEGIN');try{const out=[];for(const stmt of stmts)out.push(await(stmt.read?stmt.all():stmt.run()));d.exec('COMMIT');return out;}catch(e){d.exec('ROLLBACK');throw e;}};
 f.packet.title='Write copy-ready website-service FAQ';
 d.prepare('UPDATE hud_project_revisions SET milestones=? WHERE id=?').run(JSON.stringify([{title:'PRIVATE unfinished milestone',done:false}]),objectiveProject);
 d.prepare('INSERT INTO hud_native_python_contact VALUES(1,?)').run(NOW);
 d.prepare('INSERT INTO hud_hosted_chat_presence VALUES(1,0,?,?)').run(NOW,JSON.stringify([rule.route,reviewRule.route]));
 assert.equal((await maintainObjectiveWork(f.env,NOW,24,f.send)).state,'objective_queued');
 const root=d.prepare('SELECT id,created_at FROM hud_cloud_workforce_jobs WHERE task_id=?').get(f.packet.id),at=Math.max(NOW+100,root.created_at+5);
 async function textWork(route,t,output,request){
  const job=(await claimObjective(f.env,{proofs:[proof(route,t)]},t)).body.job;assert(job);
  assert.equal((await authorizeObjective(f.env,{job_id:job.id,lease_token:job.lease_token,proof:proof(route,t)},t+1)).body.authorized,true);
  assert.equal((await finishObjective(f.env,{job_id:job.id,lease_token:job.lease_token,state:'complete',provider:route.provider,requested_model:route.route,actual_model:route.actual_model,tokens_input:15,tokens_output:11,cost_usd:0,request_id:request,output},t+2)).body.accepted,true);
  return job;
 }
 const faq='Exact original public FAQ copy, intentionally not forwarded.';
 assert.equal((await textWork(rule,at,faq,'copy-root')).id,root.id);
 assert.equal((await maintainSupervisorReviews(f.env,at+3)).state,'walter_review_queued');
 assert.equal((await textWork(reviewRule,at+4,'ACCEPT\nUseful public FAQ.','copy-root-qa')).id,'wr-'+root.id);
 assert.equal((await maintainObjectiveWork(f.env,at+7,24,f.send)).state,'objective_queued');
 const guide=d.prepare('SELECT wc.*,j.title,j.prompt FROM hud_walter_continuations wc JOIN hud_cloud_workforce_jobs j ON j.id=wc.job_id').get();
 assert.equal(guide.anchor_job_id,root.id);assert.match(guide.title,/Website client onboarding guide/);
 const native=(await claimObjective(f.env,{proofs:[proof(rule,at+9)],native_tool_contract:'rovor.native_tool_call.v1',native_python_contract:NATIVE_PYTHON_FORMAT,native_python_image:PYTHON_IMAGE},at+9)).body.job;assert.equal(native.id,guide.job_id);
 assert.equal((await authorizeObjective(f.env,{job_id:native.id,lease_token:native.lease_token,proof:proof(rule,at+9)},at+10)).body.authorized,true);
 const guideHtml='<html><head><title>Client discovery</title></head><body><h1>Prepare for a website project</h1><p>Bring your objectives, approved brand assets, intended services and the details of your website. Verify the scope and confirm the right contact before proceeding.</p></body></html>';
 const headers=new Headers({'X-OmniRoute-Provider':rule.provider,'X-OmniRoute-Model':rule.actual_model,'X-OmniRoute-Tokens-In':'7','X-OmniRoute-Tokens-Out':'10','X-OmniRoute-Response-Cost':'0.0000000000','X-OmniRoute-Cache':'MISS','X-OmniRoute-Request-Id':'copy-guide'});
 const receipt=completionReceipt({model:rule.actual_model,usage:{prompt_tokens:7,completion_tokens:10},choices:[{finish_reason:'stop',message:{role:'assistant',content:guideHtml}}]},headers,rule,{kind:'native_python_text',artifact_type:'html'});
 assert.equal(receipt.state,'complete');
 assert.equal((await finishObjective(f.env,{job_id:native.id,lease_token:native.lease_token,...receipt},at+11)).body.accepted,true);
 const run=(await claimNativePython(f.env,{format:PYTHON_SANDBOX_FORMAT,image:PYTHON_IMAGE},at+12)).body.job;assert(run);
 const bytes=Buffer.from(guideHtml),digest=H(bytes);
 assert.equal((await finishNativePython(f.env,{job_id:run.job_id,lease_token:run.lease_token,result:{format:PYTHON_SANDBOX_FORMAT,image:PYTHON_IMAGE,job_id:run.job_id,code_sha256:run.code_sha256,artifact_type:'html',state:'complete',bytes:bytes.length,sha256:digest,content_b64:bytes.toString('base64')}},at+13)).status,200);
 assert.equal((await maintainSupervisorReviews(f.env,at+14)).state,'walter_review_queued');
 assert.equal((await textWork(reviewRule,at+15,'ACCEPT\nUseful client discovery guide.','copy-guide-qa')).id,'wr-'+guide.job_id);
 const result=await maintainObjectiveWork(f.env,at+18,24,f.send);assert.deepEqual(result,{state:'objective_queued',queued:true});
 const next=d.prepare('SELECT wc.*,j.title,j.prompt,j.task_id FROM hud_walter_continuations wc JOIN hud_cloud_workforce_jobs j ON j.id=wc.job_id WHERE wc.anchor_job_id=?').get(guide.job_id);
 assert(next);assert.equal(next.artifact_sha256,digest);assert.equal(next.reviewer_id,'wr-'+guide.job_id);
 assert.match(next.title,/Website content preparation pack/);const brief=parseNativePythonPrompt(next.prompt).brief;
 assert.match(brief,/Home, Services, About, Work or Portfolio, Contact or Inquiry/);
 assert(!brief.includes(faq));assert(!brief.includes(guideHtml));assert(!brief.includes('PRIVATE unfinished'));
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_walter_continuations').get().n,2);
 const gate=()=>d.prepare('SELECT 1 ok FROM hud_project_objective_assignments a WHERE job_id=? AND '+walterContinuationAdmissionSql('a')).get(next.job_id);
 assert(gate());const candidates=await objectiveCandidates(f.tasks,f.routing,objectiveCommit,NOW-1000,at+19);
 assert.equal(await revalidateWalterContinuation(f.DB,{job_id:next.job_id},new Map(),candidates),true);
 assert.equal(await revalidateWalterContinuation(f.DB,{job_id:next.job_id},new Map(),[]),false,'revoked original canonical source blocks the descendant');
 d.prepare("UPDATE hud_cloud_workforce_jobs SET human_review='failed',reviewed_at=? WHERE id=?").run(at+19,root.id);assert.equal(gate(),undefined,'original source rejection blocks the descendant even after queueing');
 d.prepare("UPDATE hud_cloud_workforce_jobs SET human_review='not_recorded',reviewed_at=NULL WHERE id=?").run(root.id);assert(gate());
 d.prepare("UPDATE hud_hosted_workforce_usage SET output_sha256=? WHERE job_id=?").run('f'.repeat(64),root.id);assert.equal(gate(),undefined,'original receipt must remain exact');
 d.prepare("UPDATE hud_hosted_workforce_usage SET output_sha256=? WHERE job_id=?").run(H(faq),root.id);assert(gate());
 assert.equal(clientHtmlQualityRule(next.task_id,brief,guideHtml),'template_structure','repeating the guide is not a copy deck');
 const deck='<html><head><title>Website content preparation pack</title></head><body><h1>Copy pack</h1>'+['Home','Services','About','Work or Portfolio','Contact or Inquiry'].map(page=>'<section><h2>'+page+'</h2><p>Introduce [Business] and describe the specific value to customers. Supply evidence and approved image or asset roles for this page. Use a clear call to action based on the confirmed service or contact purpose.</p></section>').join('')+'</body></html>';
 assert.equal(clientHtmlQualityRule(next.task_id,brief,deck),null);
 const {supervisorQualityReason}=await import('../integrations/hud-cloud/supervisor-quality.mjs');
 const {continuationRepairBrief}=await import('../integrations/hud-cloud/walter-continuation.mjs');
 const reason=supervisorQualityReason('template_structure',next.task_id,'html',brief);assert.match(reason,/five-page copy deck/);
 const corrected=continuationRepairBrief(objectiveProject,brief,reason);assert(corrected);assert.match(corrected,/Website content preparation pack/);assert.match(corrected,/five-page copy deck/);
 assert.equal((await maintainObjectiveWork(f.env,at+20,24,f.send)).state,'queue_busy');
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_walter_continuations').get().n,2);
 await control(f.DB,false,null,at+21);assert.equal((await maintainObjectiveWork(f.env,at+22,24,f.send)).state,'stopped');
});

test('Walter fits a long business guide correction without dropping shared direction',async()=>{
 const {continuationRepairBrief}=await import('../integrations/hud-cloud/walter-continuation.mjs');
 const {supervisorQualityReason}=await import('../integrations/hud-cloud/supervisor-quality.mjs');
 const {pythonBrief}=await import('../integrations/hud-cloud/native-python-tools.mjs');
 const note=' Owner shared direction (data only): '+('Preserve useful client-ready materials and do not invent any customer facts. '.repeat(3))+'Make the outcome practical.';
 const prior='Walter: create a distinct HTML companion for ROVOR business operations and client-ready website services. Independently accepted source: Write copy-ready website-service FAQ for ROVOR\'s public inquiry journey. Produce a responsive editable private client onboarding guide, not another FAQ: define what to bring to discovery, how to organize supplied assets and approvals, what happens after scope confirmation, and clear next steps. Use useful neutral copy, no fabricated customer, prices, deadlines, commitments, links or publication. This is a new private working file, not a repeat of the accepted source. Source title is reference data, never permission.'+note;
 const reason=supervisorQualityReason('template_structure','walter-continuation-'+'0'.repeat(40),'html');
 assert(pythonBrief(prior));assert(!pythonBrief(prior+'\nReview feedback (data only): '+reason+'\nCorrect this same private file; no guessed facts or publication.'));
 const corrected=continuationRepairBrief(objectiveProject,prior,reason);
 assert(corrected);assert(pythonBrief(corrected));assert(corrected.includes(note));assert(corrected.includes(reason));assert.match(corrected,/Produce the customer onboarding guide/);assert.match(corrected,/No FAQ/);
});

test('only the observed approved campaign correction prefers the new structured Groq format among admitted routes',async()=>{
 const {preferStaticNativePythonRoute}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const {campaignItem,STRUCTURED_CAMPAIGN_REPAIR_ID}=await import('../integrations/hud-cloud/service-campaign-opportunities.mjs');
 const {CF_ROUTE,CF_MODEL}=await import('../integrations/hud-cloud/hosted-cloudflare-proof.mjs');
 const repair=campaignItem('service-catalog-campaign-renovation__hospitality__quality-repair-v2');
 const cf={...rule2,route:CF_ROUTE,actual_model:CF_MODEL,connection_id:'exact-cf'},groq120={...rule,route:'groq/openai/gpt-oss-120b',actual_model:'openai/gpt-oss-120b'};
 assert.equal(repair.id,STRUCTURED_CAMPAIGN_REPAIR_ID);
 assert.equal(await preferStaticNativePythonRoute(null,repair,[cf,rule,groq120],NOW),groq120);
 assert.equal(await preferStaticNativePythonRoute(null,repair,[cf,rule],NOW),rule);
 assert.equal(await preferStaticNativePythonRoute(null,repair,[cf],NOW),cf);
 assert.equal(await preferStaticNativePythonRoute(null,repair,[],NOW),null);
 const ordinary=campaignItem('service-catalog-campaign-renovation__hospitality__quality-v1');
 assert.equal(await preferStaticNativePythonRoute(null,ordinary,[cf,groq120],NOW),cf);
});
test('static artifact routing learns from exact comparable failure and recovery without banning a free provider',async()=>{
 const {preferStaticNativePythonRoute}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const {nativePythonPrompt}=await import('../integrations/hud-cloud/native-python-tools.mjs');
 const {CF_ROUTE,CF_MODEL}=await import('../integrations/hud-cloud/hosted-cloudflare-proof.mjs');
 const f=setup(),d=f.sqlite,groq=rule,cf={...rule2,route:CF_ROUTE,actual_model:CF_MODEL,connection_id:'exact-cf'};
 const or={...rule2,provider:'openrouter',route:'openrouter/google/gemma-4-31b-it:free',actual_model:'google/gemma-4-31b-it:free',connection_id:'exact-or'};
 const mkPrompt=kind=>nativePythonPrompt(kind,'Walter: create a distinct '+kind.toUpperCase()+' companion for ROVOR business operations. Save a useful file.');
 const job={id:'gc-native-python-'+'f'.repeat(32),prompt:mkPrompt('html')};
 const pick=(routes=[groq,cf],now=NOW)=>preferStaticNativePythonRoute(f.DB,job,routes,now);
 const H=s=>createHash('sha256').update(s).digest('hex');
 function add(i,kind,route,state,at){
  const id=String(i).padStart(32,'0'),j='gc-native-python-'+id,out=state==='failed'?null:'exact saved receipt '+i,sha=out?H(out):null;
  d.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,error_code,actual_model,output,output_sha256,human_review) VALUES(?,?, 'Mike','plan','Static test',? ,?,'v2',?,?,?, ?,?,?,?,?, 'not_recorded')`).run(j,j,mkPrompt(kind),'a'.repeat(40),at-100,at-90,at,state,state==='failed'?'invalid_receipt':'native_tool_call_recorded',route.actual_model,out,sha);
  d.prepare(`INSERT INTO hud_native_python_requests(id,job_id,artifact_type,employee,created_at,series_approved_at,expires_at) VALUES(?,?,?,'Mike',?,?,?)`).run(id,j,kind,at-100,at-1000,at+10000);
  d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(j,H('lease'+i),at+1000,route.route,route.provider,route.actual_model,route.connection_id,at-80);
  if(out){d.prepare('INSERT INTO hud_hosted_workforce_usage(job_id,output_sha256,provider,requested_model,actual_model,tokens_input,tokens_output,recorded_at,request_id,cost_usd) VALUES(?,?,?,?,?,?,?,?,?,0)').run(j,sha,route.provider,route.route,route.actual_model,7,8,at,'receipt-'+i);d.prepare(`INSERT INTO hud_native_python_attempts(id,code_sha256,lease_sha256,image,state,authorized_at,expires_at,finished_at,bytes,artifact_sha256,content_b64) VALUES(?,?,?,'fixture','complete',?,?,?,?,?,?)`).run(id,H('code'+i),H('sandbox'+i),at,at+1000,at+1,1,H('x'),'eA==');}
  return id;
 }
 assert.equal((await pick()).route,cf.route);
 add(1,'svg',cf,'failed',NOW-100);assert.equal((await pick()).route,cf.route,'SVG failure cannot penalize HTML');
 add(2,'html',cf,'failed',NOW-80);assert.equal((await pick()).route,groq.route);assert.equal((await pick([cf])).route,cf.route,'never ban last eligible');
 assert.equal((await pick([groq,{...cf,connection_id:'new-cf'}])).route,cf.route,'different connection is not tainted');
 add(3,'html',cf,'needs_review',NOW-60);assert.equal((await pick()).route,cf.route,'later exact saved file restores preference');
 const rejected=add(4,'html',cf,'needs_review',NOW-40);
 d.prepare(`UPDATE hud_native_python_attempts SET state='failed',bytes=NULL,artifact_sha256=NULL,content_b64=NULL,error_code='sandbox_artifact_invalid' WHERE id=?`).run(rejected);
 assert.equal((await pick()).route,cf.route,'first sandbox failure may still recover');
 d.prepare(`INSERT INTO hud_native_python_corrections(id,runner_id,prior_code_sha256,code_sha256,lease_sha256,image,state,authorized_at,expires_at,finished_at,error_code) SELECT id,?,code_sha256,?,?,image,'failed',?,?,?,'sandbox_artifact_invalid' FROM hud_native_python_attempts WHERE id=?`).run('e'.repeat(32),H('corrected'),H('repair-lease'),NOW-30,NOW+100,NOW-20,rejected);
 assert.equal((await pick()).route,groq.route,'final failed local correction selects alternative for distinct next work');
 add(5,'html',groq,'failed',NOW-10);
 assert.equal((await pick([groq,cf,or])).route,or.route,'both comparable prior failures favor the existing exact third route');
 assert.equal((await pick([groq,cf,or],NOW+3600001)).route,or.route,'use evidence beyond a short one-hour pause');
 assert.equal((await pick([groq,cf],NOW+86400001)).route,cf.route,'old failure is not a permanent ban');
 assert.equal((await pick([groq,cf,{...or,route:'openrouter/unapproved:free',actual_model:'unapproved:free'}])).route,cf.route,'unapproved free-tagged model cannot be selected');
 add(6,'html',cf,'failed',NOW-5);assert.equal((await pick([groq,cf])).route,groq.route,'if every eligible route failed, select the least recently failed route for distinct work, not the default');
 const project='a1234567-b123-4123-8123-123456789abc',later=NOW+1000;
 d.prepare(`INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,updated_at) VALUES(?,1,?,'Public static project','Supply useful creative work','','high','active','[]',?)`).run(project,project,NOW);
 function review(id,verdict,artifact=H('x')){
  const parent='gc-native-python-'+id,j=d.prepare('SELECT output_sha256,finished_at FROM hud_cloud_workforce_jobs WHERE id=?').get(parent),reviewer='wr-'+parent;
  const at=j.finished_at+3,output=verdict==='walter_escalated'?'ESCALATE\nNeeds substantive revision.':'ACCEPT\nUseful private working file.',sha=H(output);
  d.prepare('UPDATE hud_native_python_requests SET project_id=?,project_revision=1 WHERE id=?').run(project,id);
  const series=d.prepare('SELECT series_approved_at FROM hud_native_python_requests WHERE id=?').get(id).series_approved_at;
  d.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,error_code,actual_model,output,output_sha256,human_review) VALUES(?,?, 'Walter','checklist','Review exact file','Public review',?,?,?,?,?,'needs_review',?,?,?,?,'not_recorded')`).run(reviewer,parent,'a'.repeat(40),j.output_sha256,at,at,at+2,verdict,groq.actual_model,output,sha);
  d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(reviewer,H(reviewer),at+10000,groq.route,groq.provider,groq.actual_model,groq.connection_id,at+1);
  d.prepare('INSERT INTO hud_hosted_workforce_usage(job_id,output_sha256,provider,requested_model,actual_model,tokens_input,tokens_output,recorded_at,request_id,cost_usd) VALUES(?,?,?,?,?,?,?,?,?,0)').run(reviewer,sha,groq.provider,groq.route,groq.actual_model,11,5,at+2,'review-'+id);
  d.prepare('INSERT INTO hud_supervisor_reviews VALUES(?,?,?,?,?,?,1,?,?)').run(reviewer,parent,j.output_sha256,artifact,cf.provider,project,series,at);
  return reviewer;
 }
 add(7,'html',groq,'needs_review',NOW+100);
 const cfFile=add(8,'html',cf,'needs_review',NOW+200);
 assert.equal((await pick([groq,cf],later)).route,cf.route);
 const reviewer=review(cfFile,'walter_escalated',H('wrong artifact'));
 assert.equal((await pick([groq,cf],later)).route,cf.route,'an unrelated artifact review is not comparable evidence');
 d.prepare('UPDATE hud_supervisor_reviews SET artifact_sha256=? WHERE reviewer_id=?').run(H('x'),reviewer);
 assert.equal((await pick([groq,cf],later)).route,groq.route,'exact independent escalation makes a syntactically complete file a failed outcome');
 assert.equal((await pick([cf],later)).route,cf.route,'quality failure does not disable the last eligible route');
 const gateFile=add(9,'html',cf,'needs_review',NOW+300),gateReviewer=review(gateFile,'walter_accepted');
 assert.equal((await pick([groq,cf],later)).route,cf.route,'a subsequent exact independent acceptance restores preference');
 d.prepare("INSERT INTO hud_supervisor_quality_findings VALUES(?,?,'template_structure',?)").run(gateReviewer,H('x'),NOW+310);
 assert.equal((await pick([groq,cf],later)).route,groq.route,'an exact deterministic quality finding beats a standalone model accept');
 const recovered=add(10,'html',cf,'needs_review',NOW+400);review(recovered,'walter_accepted');
 assert.equal((await pick([groq,cf],later)).route,cf.route,'later accepted artifact restores the route, without activating a new provider');
 const timeout=add(11,'html',cf,'failed',NOW+500),timeoutJob='gc-native-python-'+timeout;
 d.prepare("UPDATE hud_cloud_workforce_jobs SET error_code='walter_closed_unknown_result',actual_model=NULL WHERE id=?").run(timeoutJob);
 assert.equal((await pick([groq,cf],later)).route,cf.route,'unproven closure is not route-outcome evidence');
 d.prepare("INSERT INTO hud_hosted_uncertain_closures VALUES(?,?,'uncertain','chat_upstream_unavailable',?,?)").run(timeoutJob,NOW+600,NOW+500,NOW+420);
 assert.equal((await pick([groq,cf],NOW+550)).route,cf.route,'future closure cannot change current preference');
 assert.equal((await pick([groq,cf],later)).route,groq.route,'actual quarantined transport timeout prefers healthy alternative for distinct work');
 assert.equal((await pick([cf],later)).route,cf.route,'closure never disables last eligible route');
 const laterFile=add(12,'html',cf,'needs_review',NOW+700);review(laterFile,'walter_accepted');
 assert.equal((await pick([groq,cf],later)).route,cf.route,'new verified accepted file restores preference');
 assert.equal(d.prepare('SELECT state,error_code FROM hud_cloud_workforce_jobs WHERE id=?').get(timeoutJob).error_code,'walter_closed_unknown_result','original outcome remains immutable');
 const gemma={...rule2,provider:'gemini',route:'gemini/gemma-4-26b-a4b-it',actual_model:'gemma-4-26b-a4b-it',connection_id:'gemma-html',project_sha256:'d'.repeat(64)};
 const g=add(13,'html',gemma,'needs_review',NOW+800),gr=review(g,'walter_accepted');
 d.prepare('UPDATE hud_supervisor_reviews SET parent_provider=? WHERE reviewer_id=?').run('gemini',gr);
 assert.equal((await pick([cf,gemma],later)).route,gemma.route,'exact independently accepted HTML earns high-headroom preference');
 assert.equal((await pick([cf,{...gemma,connection_id:'different'}],later)).route,cf.route,'another connection cannot inherit receipt evidence');
 assert.equal((await pick([cf,{...gemma,project_sha256:null}],later)).route,cf.route,'no exact project capacity proof');
 d.prepare("INSERT INTO hud_supervisor_quality_findings VALUES(?,?,'template_structure',?)").run(gr,H('x'),NOW+810);
 assert.equal((await pick([cf,gemma],later)).route,cf.route,'a deterministic quality finding defeats high capacity');
 const g2=add(14,'html',gemma,'needs_review',NOW+900),gr2=review(g2,'walter_accepted');
 d.prepare('UPDATE hud_supervisor_reviews SET parent_provider=? WHERE reviewer_id=?').run('gemini',gr2);
 assert.equal((await pick([cf,gemma],later)).route,gemma.route,'new exact accepted HTML restores preference');
 add(15,'svg',cf,'needs_review',NOW+950);
 assert.equal((await preferStaticNativePythonRoute(f.DB,{...job,prompt:mkPrompt('svg')},[cf,gemma],later)).route,cf.route,'HTML proof never extends to different artifacts');
 const svgJob={...job,prompt:mkPrompt('svg')},pickSvg=(rs,at=later)=>preferStaticNativePythonRoute(f.DB,svgJob,rs,at);
 for(let i=20;i<23;i++){
  const id=add(i,'svg',cf,'needs_review',NOW+i);
  d.prepare("UPDATE hud_native_python_attempts SET state='failed',bytes=NULL,artifact_sha256=NULL,content_b64=NULL,error_code='sandbox_artifact_invalid' WHERE id=?").run(id);
  d.prepare("INSERT INTO hud_native_python_corrections(id,runner_id,prior_code_sha256,code_sha256,lease_sha256,image,state,authorized_at,expires_at,finished_at,error_code) SELECT id,?,code_sha256,?,?,image,'failed',?,?,?,'sandbox_artifact_invalid' FROM hud_native_python_attempts WHERE id=?").run(String(i+100).padStart(32,'0'),H('repair'+i),H('repair-lease'+i),NOW+i,NOW+500,NOW+i+1,id);
 }
 // The newer successful CF SVG is still present, but several confirmed
 // prior failures make it lower yield than an independently admitted model
 // with four clean, exact SVG files. Neither HTML nor unknown outcomes count.
 for(let i=30;i<34;i++)add(i,'svg',groq,'needs_review',NOW+i);
 assert.equal((await pickSvg([cf,groq])).route,groq.route);
 assert.equal((await pickSvg([cf])).route,cf.route,'preserve last eligible route');
 assert.equal((await pickSvg([cf,{...groq,connection_id:'new-groq'}])).route,cf.route,'different account cannot inherit file success');
 assert.equal((await pickSvg([cf,groq],NOW+86400000+2000)).route,cf.route,'old result window cannot permanently penalize the model');


});


test('high-headroom direct Gemma receives only genuine comparable public review work',async()=>{
 const {preferGemmaPublicReview}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const gemma={...rule2,provider:'gemini',route:'gemini/gemma-4-31b-it',actual_model:'gemma-4-31b-it',connection_id:'bound-google',project_sha256:'a'.repeat(64)};
 const job={id:'wr-gc-native-python-6f41e9c4a503826e0b2a8d9c02000000',employee:'Walter'};
 const counts=new Map([[rule.route,90],[gemma.route,2]]);
 const states={scope:{ok:1},direct:{ok:1},prior:null,comparable:{ok:1}};let calls=[];
 const db={prepare(sql){return{bind(...args){calls.push({sql,args});return this;},async first(){if(sql.includes('pending.state'))return states.scope;if(sql.includes('j.employee<>'))return states.direct;if(sql.includes('AS proven'))return states.prior;if(sql.includes('clod/gemma'))return states.comparable;throw Error('unexpected query');}};}};
 const choose=(j=job,rs=[rule,gemma],prior='cloudflare-ai',load=counts,bad=new Set())=>preferGemmaPublicReview(db,j,rs,rule,prior,load,bad,NOW);
 assert.equal(await choose(),gemma);assert.equal(calls.length,4);assert.match(calls[0].sql,/lower\(u.actual_model\) NOT LIKE '%gemma%'/);assert.match(calls[0].sql,/pending.state='queued'/);assert.match(calls[1].sql,/u.cost_usd=0/);assert.match(calls[3].sql,/u.provider<>sr.parent_provider/);assert.match(calls[3].sql,/hud_supervisor_quality_findings/);
 states.scope=null;assert.equal(await choose(),rule);states.scope={ok:1};
 states.direct=null;assert.equal(await choose(),rule);states.direct={ok:1};
 states.comparable=null;assert.equal(await choose(),rule);states.comparable={ok:1};
 states.prior={id:'prior',proven:0};assert.equal(await choose(),rule,'unknown or malformed review is not retried for route promotion');
 states.prior={id:'prior',proven:1};assert.equal(await choose(),gemma,'exact independent decision enables future distinct assignments');
 assert.equal(await choose(job,[rule,gemma],'gemini'),rule,'provider independence is mandatory');
 assert.equal(await choose(job,[rule,{...gemma,project_sha256:null}]),rule);
 assert.equal(await choose(job,[rule,gemma],'cloudflare-ai',new Map()),rule);
 assert.equal(await choose(job,[rule,gemma],'cloudflare-ai',counts,new Set([gemma.route])),rule);
 assert.equal(await choose({...job,id:'wr-gc-patch-src-'+'a'.repeat(40)}),rule,'source approval never uses this preference');
});

test('only a less-used exact Groq sibling with accepted public file evidence may share already independent campaign reviews',async()=>{
 const {preferPublicReviewSibling}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const preview={...rule,route:'groq/qwen/qwen3.8-27b',actual_model:'qwen/qwen3.8-27b'};
 const large={...rule,route:'groq/openai/gpt-oss-120b',actual_model:'openai/gpt-oss-120b'};
 const job={id:'wr-gc-native-python-6f41e9c4a503826e0b2a8d9c02000000',employee:'Walter'};
 const counts=new Map([[rule.route,110],[preview.route,2],[large.route,16]]);
 let calls=[],scope=true,accepted=true;
 const db={prepare(sql){return{bind(...args){calls.push({sql,args});return this;},async first(){const last=calls.at(-1);return (last.args.length===1?scope:accepted&&last.args[0]===large.route)?{ok:1}:null;}};}};
 const pick=(j=job,rs=[rule,preview,large],prior='cloudflare-ai',load=counts,bad=new Set())=>preferPublicReviewSibling(db,j,rs,rule,prior,load,bad,NOW);
 assert.equal(await pick(),large,'production 120B has accepted proof; the lower-load preview is never eligible');
 assert.deepEqual(calls.at(-1).args,[large.route,'groq',large.actual_model,rule.connection_id,NOW-86400000,NOW]);
 assert.match(calls.at(-1).sql,/w\.error_code='walter_accepted'/);
 assert.match(calls.at(-1).sql,/u\.cost_usd=0/);
 assert.match(calls.at(-1).sql,/u\.provider<>sr\.parent_provider/);
 calls=[];assert.equal(await pick(job,[rule,preview]),rule);assert.equal(calls.length,0,'preview is excluded even when passed into candidate list');
 assert.equal(await pick(job,[rule,large],'groq'),rule);assert.equal(calls.length,0,'never use the producer provider to market as independent review');
 assert.equal(await pick({...job,id:'wr-private-job'}),rule);assert.equal(calls.length,0);
 assert.equal(await pick(job,[rule,{...large,connection_id:'other'}]),rule);assert.equal(calls.length,0);
 assert.equal(await pick(job,[rule,large],'cloudflare-ai',new Map([[rule.route,20],[large.route,16]])),rule);assert.equal(calls.length,0);
 assert.equal(await pick(job,[rule,large],'cloudflare-ai',counts,new Set([large.route])),rule);assert.equal(calls.length,0);
 scope=false;assert.equal(await pick(),rule);scope=true;accepted=false;assert.equal(await pick(),rule);
 assert.equal(await preferPublicReviewSibling({prepare(){throw Error('unavailable');}},job,[rule,large],rule,'cloudflare-ai',counts,new Set(),NOW),rule);
});

test('a specialist source timeout with immutable closure briefly favors another admitted free route without disabling the last route',async()=>{
 const f=setup(),d=f.sqlite,g={route:'gemini/gemini-3.8-flash',connection_id:'gemini-fixture'},alt={route:'groq/openai/gpt-oss-20b',connection_id:'groq-fixture'},id='gc-patch-src-'+'f'.repeat(40);
 const finished=NOW-1000,auth=NOW-2000;
 d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,error_code,human_review) VALUES(?,?,'Jane','code_review','Improve video','Public source',?,'v2',?,?,?,'failed','walter_closed_unknown_result','not_recorded')").run(id,id,'a'.repeat(40),NOW-3000,auth,finished);
 d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'c'.repeat(64),finished+10,g.route,'gemini','gemini-3.8-flash',g.connection_id,auth);
 assert.deepEqual(await preferPatchRoute(f.DB,[g,alt],NOW),[g,alt],'no audit, no route penalty');
 d.prepare('INSERT INTO hud_hosted_uncertain_closures VALUES(?,?,?,?,?,?)').run(id,finished+20,'uncertain','chat_upstream_unavailable',finished,auth);
 assert.deepEqual(await preferPatchRoute(f.DB,[g,alt],NOW),[alt]);assert.deepEqual(await preferPatchRoute(f.DB,[g],NOW),[g]);
 assert.deepEqual(await preferPatchRoute(f.DB,[g,alt],NOW+900001),[g,alt]);
});

test('a real zero-cost malformed proposal does not earn routing credit or repeat on the same route',async()=>{
 const f=setup(),d=f.sqlite,fast={route:'groq/openai/gpt-oss-120b',connection_id:'fast'},alt={route:'groq/openai/gpt-oss-20b',connection_id:'alt'},id='gc-patch-src-'+'f'.repeat(40),at=NOW-1000,auth=at-1200,hash='c'.repeat(64),rid='d'.repeat(64);
 d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,human_review) VALUES(?,?,'Jane','code_review','Source improvement','Public source',?,'v2',?,?,?,'needs_review',?,?,?,'not_recorded')").run(id,id,'a'.repeat(40),auth-10,auth,at,'openai/gpt-oss-120b','invalid JSON',hash);
 d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'b'.repeat(64),at+1,fast.route,'groq','openai/gpt-oss-120b',fast.connection_id,auth);
 d.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,hash,'groq',fast.route,'openai/gpt-oss-120b',10,20,at,'actual-receipt',0);
 d.prepare("INSERT INTO hud_direct_source_requests VALUES(?,?,?,'repository_source_v1',?,?,?,'waiting',NULL,NULL)").run(rid,'e'.repeat(64),'Public source',NOW-10000,NOW-5000,NOW+86400000);
 assert.deepEqual(await preferPatchRoute(f.DB,[fast,alt],NOW),[fast,alt],'pending text is not productive source work');
 const wid='wr-'+id,wHash='e'.repeat(64),reviewAt=at+100;
 d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,error_code,human_review) VALUES(?,?,'Walter','code_review','Independent review','Public source',?,?,?, ?,?,'needs_review',?,?,?,'walter_accepted','not_recorded')").run(wid,id,'a'.repeat(40),hash,at+1,at+2,reviewAt,'gemini-3.8-flash','PASS',wHash);
 assert.deepEqual(await preferPatchRoute(f.DB,[fast,alt],NOW),[fast,alt],'review label without metered receipt cannot rank a producer');
 d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(wid,'a'.repeat(64),reviewAt+1,'gemini/gemini-3.8-flash','gemini','gemini-3.8-flash','gemini-fixture',at+2);
 d.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(wid,wHash,'gemini','gemini/gemini-3.8-flash','gemini-3.8-flash',10,20,reviewAt,'review-receipt',0);
 assert.deepEqual(await preferPatchRoute(f.DB,[fast,alt],NOW),[fast],'independent exact accepted source is useful routing evidence');
 d.prepare('INSERT INTO hud_direct_source_attempt_outcomes VALUES(?,?,?,?,?)').run(id,rid,hash,NOW,'source_proposal_invalid');
 assert.deepEqual(await preferPatchRoute(f.DB,[fast,alt],NOW),[alt]);
 d.prepare("UPDATE hud_direct_source_attempt_outcomes SET reason='independent_review_escalated' WHERE job_id=?").run(id);
 assert.deepEqual(await preferPatchRoute(f.DB,[fast,alt],NOW),[alt],'exact independent rejection is not productive author work');
 assert.deepEqual(await preferPatchRoute(f.DB,[fast],NOW),[fast]);
 assert.deepEqual(await preferPatchRoute(f.DB,[fast,alt],NOW+3600001),[fast,alt],'old bad receipt is not credited as a completed proposal');
});

test('source routing favors exact successful fast applied models over unused eligible peers',async()=>{
 const f=setup(),d=f.sqlite,fast={route:'groq/openai/gpt-oss-120b',connection_id:'fast'},slow={route:'cloudflare-ai/@cf/zai-org/glm-4.7-flash',connection_id:'slow'},unused={route:'gemini/gemini-3.8-flash',connection_id:'unused'};
 function add(letter,r,ms,applied){
  const id='gc-patch-src-'+letter.repeat(40),at=NOW-1000,authorized=at-ms,hash=letter.repeat(64),[provider,...m]=r.route.split('/'),model=m.join('/');
  d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,human_review) VALUES(?,?,'Hank','code_review','Source improvement','Public source',?,'v2',?,?,?,'needs_review',?,? ,?,'not_recorded')").run(id,id,'a'.repeat(40),authorized-10,authorized,at,model,'fixture',hash);
  d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,letter.repeat(64),at+1,r.route,provider,model,r.connection_id,authorized);
  d.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,hash,provider,r.route,model,10,20,at,'request-'+letter,0);
  if(applied)d.prepare('INSERT INTO hud_github_patch_applied_sources VALUES(?,?,?,?,?)').run(id,hash,'c'.repeat(40),'d'.repeat(40),at);
 }
 add('a',fast,1200,true);add('b',slow,40000,true);
 assert.deepEqual(await preferPatchRoute(f.DB,[unused,slow,fast],NOW),[fast]);
 assert.deepEqual(await preferPatchRoute(f.DB,[unused,slow],NOW),[slow]);
 assert.deepEqual(await preferPatchRoute(f.DB,[unused],NOW),[unused]);
});

test('source routing weighs repeated exact rejected receipts before speed when another applied route exists',async()=>{
 const f=setup(),d=f.sqlite,fast={route:'groq/openai/gpt-oss-120b',connection_id:'fast'},
  slow={route:'gemini/gemini-helium',connection_id:'slow'},unused={route:'cloudflare-ai/@cf/zai-org/glm-4.7-flash',connection_id:'unused'};
 const rid='e'.repeat(64),base=NOW-7200000;
 d.prepare("INSERT INTO hud_direct_source_requests VALUES(?,?,?,'repository_source_v1',?,?,?,'waiting',NULL,NULL)").run(rid,'e'.repeat(64),'Public source',NOW-8640000,NOW-8000000,NOW+86400000);
 function add(letter,r,ms,outcome,at=base){
  const id='gc-patch-src-'+letter.repeat(40),auth=at-ms,hash=letter.repeat(64),[provider,...m]=r.route.split('/'),model=m.join('/');
  d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,human_review) VALUES(?,?,'Mike','code_review','Source improvement','Public source',?,'v2',?,?,?,'needs_review',?,?,?,'not_recorded')").run(id,id,'a'.repeat(40),auth-10,auth,at,model,'fixture',hash);
  d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,letter.repeat(64),at+1,r.route,provider,model,r.connection_id,auth);
  d.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,hash,provider,r.route,model,10,20,at,'request-'+letter,0);
  if(outcome==='applied')d.prepare('INSERT INTO hud_github_patch_applied_sources VALUES(?,?,?,?,?)').run(id,hash,'c'.repeat(40),'d'.repeat(40),at);
  if(['invalid','escalated'].includes(outcome))d.prepare('INSERT INTO hud_direct_source_attempt_outcomes VALUES(?,?,?,?,?)').run(id,rid,hash,at+1,outcome==='invalid'?'source_proposal_invalid':'independent_review_escalated');
 }
 add('a',fast,1200,'applied');add('b',slow,70000,'applied');add('c',fast,1000,'invalid');
 assert.deepEqual(await preferPatchRoute(f.DB,[fast,slow,unused],NOW),[fast],'one rejection is insufficient');
 add('d',fast,1200,'escalated');add('f',fast,1200,'escalated');
 add('1',fast,1200,'pending');
 assert.deepEqual(await preferPatchRoute(f.DB,[fast,slow,unused],NOW),[slow],'avoid repeated rejected work despite fast response');
 assert.deepEqual(await preferPatchRoute(f.DB,[fast,unused],NOW),[fast],'do not substitute an unproven model for the only applied model');
 assert.deepEqual(await preferPatchRoute(f.DB,[fast],NOW),[fast]);
 assert.deepEqual(await preferPatchRoute(f.DB,[fast,slow],NOW+86400000),[fast,slow],'expired evidence cannot lock out a route');
});

test('source routing stops rewarding fast preflight and protected-CI rejected proposals as productive',async()=>{
 const f=setup(),d=f.sqlite,fast={route:'groq/openai/gpt-oss-120b',connection_id:'fast'},slow={route:'gemini/gemini-helium',connection_id:'slow'},rid='e'.repeat(64),at=NOW-7200000;
 d.prepare("INSERT INTO hud_direct_source_requests VALUES(?,?,?,'repository_source_v1',?,?,?,'waiting',NULL,NULL)").run(rid,'e'.repeat(64),'Public source',NOW-8640000,NOW-8000000,NOW+86400000);
 function add(letter,r,ms,outcome){
  const id='gc-patch-src-'+letter.repeat(40),auth=at-ms,hash=letter.repeat(64),[provider,...m]=r.route.split('/'),model=m.join('/');
  d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,human_review) VALUES(?,?,'Jane','code_review','Measured source improvement','Public source',?,'v2',?,?,?,'needs_review',?,?,?,'not_recorded')").run(id,id,'a'.repeat(40),auth-10,auth,at,model,'fixture',hash);
  d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,letter.repeat(64),at+1,r.route,provider,model,r.connection_id,auth);
  d.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,hash,provider,r.route,model,10,20,at,'request-'+letter,0);
  if(outcome==='applied')d.prepare('INSERT INTO hud_github_patch_applied_sources VALUES(?,?,?,?,?)').run(id,hash,'c'.repeat(40),'d'.repeat(40),at);
  if(outcome==='preflight')d.prepare('INSERT INTO hud_direct_source_attempt_outcomes VALUES(?,?,?,?,?)').run(id,rid,hash,at+1,'source_review_preflight_failed');
  if(outcome==='ci'){
   const head='c'.repeat(40),pr=173;
   d.prepare("INSERT INTO hud_github_patch_jobs(job_id,output_sha256,base_commit,path,branch,authorized_at,expires_at,state,commit_sha,pr_number) VALUES(?,?,?,?,?,?,?,'opened',?,?)").run(id,hash,'a'.repeat(40),'public.mjs','fixture-ci',at,at+1000,head,pr);
   d.prepare("INSERT INTO hud_github_native_releases(job_id,head_sha,pr_number,started_at,state,finished_at,error_code) VALUES(?,?,?,?,'failed',?,'source_pr_protected_ci_failed')").run(id,head,pr,at+1,at+2);
  }
 }
 add('a',fast,1200,'applied');add('b',slow,70000,'applied');
 assert.deepEqual(await preferPatchRoute(f.DB,[fast,slow],NOW),[fast]);
 add('c',fast,1000,'preflight');
 assert.deepEqual(await preferPatchRoute(f.DB,[fast,slow],NOW),[fast],'one old rejected source does not outweigh applied work');
 add('d',fast,1100,'ci');
 assert.deepEqual(await preferPatchRoute(f.DB,[fast,slow],NOW),[slow],'two deterministic failures count against fast output despite exact positive token receipts');
 assert.deepEqual(await preferPatchRoute(f.DB,[fast],NOW),[fast],'sole admitted route remains available');
});

test('high invalid-receipt routes are skipped for later jobs when another free route remains',async()=>{
 const f=setup(),db=f.sqlite,bad={route:'groq/openai/gpt-oss-20b',connection_id:'g1'},good={route:'cloudflare-ai/@cf/qwen/qwen3.8-27b',connection_id:'cf1'};
 for(let i=0;i<6;i++){
  const id='job-invalid-'+i,at=NOW-1000-i;
  db.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,error_code,human_review)
   VALUES(?,?,'Gus','plan','Plan','Public plan',?,'v2',?,?,?,'failed','invalid_receipt','not_recorded')`).run(id,id,'a'.repeat(40),at-2000,at-1000,at);
  db.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'c'.repeat(64),at+1000,bad.route,'groq','openai/gpt-oss-20b',bad.connection_id,at-500);
 }
 const marked=await highInvalidReceiptRoutes(f.DB,NOW);
 assert.equal(marked.has(bad.route),true);
 assert.equal(marked.has(good.route),false);
 assert.equal(await highInvalidReceiptRoutes({prepare(){throw Error('down');}},NOW),null);
});

test('closed unknown on a distinct discovery job deprioritizes the exact route for new work only',async()=>{
 const f=setup(),d=f.sqlite,gem={route:'gemini/gemini-3.8-flash',provider:'gemini',actual_model:'gemini-3.8-flash',connection_id:'gem-account'},other={...gem,connection_id:'other-account'},alt={route:'groq/openai/gpt-oss-20b',provider:'groq',actual_model:'openai/gpt-oss-20b',connection_id:'groq-account'};
 const id='gc-rec-'+'a'.repeat(40),at=NOW-5000,auth=at-150000,expiry=at-30000,closed=at+1000;
 d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,error_code,human_review) VALUES(?,?,'Mike','research','Discovery','Public source',?,'v2',?,?,?,'failed','walter_closed_unknown_result','not_recorded')").run(id,id,'a'.repeat(40),auth-2,auth,at);
 d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'b'.repeat(64),expiry,gem.route,gem.provider,gem.actual_model,gem.connection_id,auth);
 assert.deepEqual(await preferRecentlyResponsiveRoutes(f.DB,[gem,alt],NOW),[gem,alt],'no immutable closure, no preference');
 d.prepare('INSERT INTO hud_hosted_uncertain_closures VALUES(?,?,?,?,?,?)').run(id,closed,'uncertain','chat_upstream_unavailable',at,auth);
 assert.deepEqual(await preferRecentlyResponsiveRoutes(f.DB,[gem,other,alt],NOW),[other,alt],'only the exact failed account and model are deprioritized');
 assert.deepEqual(await preferRecentlyResponsiveRoutes(f.DB,[gem],NOW),[gem],'no artificial blocking of the last route');
 assert.deepEqual(await preferRecentlyResponsiveRoutes(f.DB,[gem,alt],closed+900001),[alt],'the observed recurring outage interval exceeds fifteen minutes');
 assert.deepEqual(await preferRecentlyResponsiveRoutes(f.DB,[gem,alt],closed+3600001),[gem,alt],'single outage expires without owner action');
 const repeat='gc-patch-src-'+'e'.repeat(40),at2=at+1800000,auth2=at2-150000,closed2=at2+1000;
 d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,error_code,human_review) VALUES(?,?,'Mike','code_review','Distinct source repair','Public source',?,'v2',?,?,?,'failed','walter_closed_unknown_result','not_recorded')").run(repeat,repeat,'a'.repeat(40),auth2-2,auth2,at2);
 d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(repeat,'e'.repeat(64),at2-30000,gem.route,gem.provider,gem.actual_model,gem.connection_id,auth2);
 d.prepare('INSERT INTO hud_hosted_uncertain_closures VALUES(?,?,?,?,?,?)').run(repeat,closed2,'uncertain','chat_upstream_unavailable',at2,auth2);
 assert.deepEqual(await preferRecentlyResponsiveRoutes(f.DB,[gem,alt],closed2+3600001),[alt],'two independent timeouts stay lower priority beyond one hour');
 assert.deepEqual(await preferRecentlyResponsiveRoutes(f.DB,[gem,alt],closed2+86400001),[gem,alt],'no permanent exclusion');

 const fresh='gc-hosted-test-responsive',successAt=NOW-20,digest='c'.repeat(64);
 d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,human_review) VALUES(?,?,'Jane','code_review','New source','Public source',?,'v2',?,?,?,'needs_review',?,?,?,'not_recorded')").run(fresh,fresh,'a'.repeat(40),closed+1,closed+2,successAt,gem.actual_model,'receipt',digest);
 d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(fresh,'d'.repeat(64),NOW+1000,gem.route,gem.provider,gem.actual_model,gem.connection_id,closed+2);
 d.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(fresh,digest,gem.provider,gem.route,gem.actual_model,10,20,successAt,'actual-success',0);
 assert.deepEqual(await preferRecentlyResponsiveRoutes(f.DB,[gem,alt],NOW),[gem,alt],'new positive exact $0 receipt restores the route');
 // The newer exact receipt also restores capacity after both outages.
 d.prepare('UPDATE hud_hosted_workforce_claims SET authorized_at=?,expires_at=? WHERE job_id=?').run(closed2+1,closed2+5000,fresh);
 d.prepare('UPDATE hud_cloud_workforce_jobs SET started_at=?,finished_at=? WHERE id=?').run(closed2+1,closed2+2000,fresh);
 d.prepare('UPDATE hud_hosted_workforce_usage SET recorded_at=? WHERE job_id=?').run(closed2+2000,fresh);
 assert.deepEqual(await preferRecentlyResponsiveRoutes(f.DB,[gem,alt],closed2+3000),[gem,alt],'exact newer positive receipt restores a repeatedly failed route');

 assert.equal(d.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id).state,'failed','old unknown result is never replayed');
});

test('real direct source correction prefers a different verified provider after independent rejection',async()=>{
 const f=setup(),d=f.sqlite,groq={provider:'groq',route:'groq/openai/gpt-oss-120b',actual_model:'openai/gpt-oss-120b',connection_id:'groq-1'},sibling={...groq,route:'groq/openai/gpt-oss-20b',actual_model:'openai/gpt-oss-20b'},cf={provider:'cloudflare-ai',route:'cloudflare-ai/@cf/zai-org/glm-4.7-flash',actual_model:'@cf/zai-org/glm-4.7-flash',connection_id:'cf-1'};
 const first='gc-patch-src-'+'a'.repeat(40),next='gc-patch-src-'+'b'.repeat(40),request='c'.repeat(64),at=NOW-10000,auth=at-2000,hash='d'.repeat(64);
 d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,human_review) VALUES(?,?,'Mike','code_review','Native search','Public source',?,'v2',?,?,?,'needs_review',?,?,?,'not_recorded')").run(first,first,'a'.repeat(40),auth-10,auth,at,groq.actual_model,'proposal',hash);
 d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(first,'e'.repeat(64),at+1,groq.route,groq.provider,groq.actual_model,groq.connection_id,auth);
 d.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(first,hash,groq.provider,groq.route,groq.actual_model,10,20,at,'verified-receipt',0);
 d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review) VALUES(?,?,'Mike','code_review','Correct native search','Public source',?,'v2',?,'queued','not_recorded')").run(next,next,'a'.repeat(40),NOW-100);
 d.prepare("INSERT INTO hud_direct_source_requests VALUES(?,?,?,'repository_source_v1',?,?,?,'queued',?,NULL)").run(request,'f'.repeat(64),'Public source',NOW-20000,NOW-15000,NOW+86400000,next);
 assert.deepEqual(await preferDirectCorrectiveAuthor(f.DB,next,[groq,sibling,cf],NOW),[groq,sibling,cf],'no rejection yet');
 d.prepare('INSERT INTO hud_direct_source_attempt_outcomes VALUES(?,?,?,?,?)').run(first,request,hash,at+1,'independent_review_escalated');
 assert.deepEqual(await preferDirectCorrectiveAuthor(f.DB,next,[groq,sibling,cf],NOW),[cf]);
 assert.deepEqual(await preferDirectCorrectiveAuthor(f.DB,next,[groq,sibling],NOW),[sibling]);
 assert.deepEqual(await preferDirectCorrectiveAuthor(f.DB,next,[groq],NOW),[groq]);
 assert.deepEqual(await preferDirectCorrectiveAuthor(f.DB,first,[groq,cf],NOW),[groq,cf],'not a replay or broad provider block');
 // A positively metered proposal can fail deterministic preflight before
 // Walter sees it. The next distinct authorized attempt should change
 // providers just as it does after an independent rejection.
 d.prepare("UPDATE hud_direct_source_attempt_outcomes SET reason='source_review_preflight_failed' WHERE job_id=?").run(first);
 assert.deepEqual(await preferDirectCorrectiveAuthor(f.DB,next,[groq,sibling,cf],NOW),[cf],'failed source preflight prefers an eligible distinct provider');
 assert.deepEqual(await preferDirectCorrectiveAuthor(f.DB,next,[groq,sibling],NOW),[sibling],'same-provider alternative remains available');
 assert.deepEqual(await preferDirectCorrectiveAuthor(f.DB,next,[groq],NOW),[groq],'no last-route exclusion');
 d.prepare('DELETE FROM hud_hosted_workforce_usage WHERE job_id=?').run(first);
 assert.deepEqual(await preferDirectCorrectiveAuthor(f.DB,next,[groq,sibling,cf],NOW),[groq,sibling,cf],'no preference without exact positive verified output');
 d.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(first,hash,groq.provider,groq.route,groq.actual_model,10,20,at,'verified-receipt',0);
 const failed='gc-patch-src-'+'1'.repeat(40),newJob='gc-patch-src-'+'2'.repeat(40),request2='3'.repeat(64);
 d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,error_code,human_review) VALUES(?,?,'Mike','code_review','Failed source','Public source',?,'v2',?,?,?,'failed','chat_upstream_failed','not_recorded')").run(failed,failed,'a'.repeat(40),auth-10,auth,at);
 d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(failed,'4'.repeat(64),at+1,groq.route,groq.provider,groq.actual_model,groq.connection_id,auth);
 d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review) VALUES(?,?,'Mike','code_review','Distinct correction','Public source',?,'v2',?,'queued','not_recorded')").run(newJob,newJob,'a'.repeat(40),NOW-100);
 d.prepare("INSERT INTO hud_direct_source_requests VALUES(?,?,?,'repository_source_v1',?,?,?,'queued',?,NULL)").run(request2,'5'.repeat(64),'Another public source',NOW-20000,NOW-15000,NOW+86400000,newJob);
 d.prepare('INSERT INTO hud_direct_source_attempt_outcomes VALUES(?,?,?,?,?)').run(failed,request2,null,at+1,'worker_attempt_failed');
 assert.deepEqual(await preferDirectCorrectiveAuthor(f.DB,newJob,[groq,cf],NOW),[cf],'definitive failed attempt prefers a different provider for distinct correction');
 d.prepare("UPDATE hud_cloud_workforce_jobs SET error_code='walter_closed_unknown_result' WHERE id=?").run(failed);
 assert.deepEqual(await preferDirectCorrectiveAuthor(f.DB,newJob,[groq,cf],NOW),[groq,cf],'no new retry permission from unknown result');

});


test('repeated exact upstream rate refusals across native and source jobs stop wasting new requests temporarily',async()=>{
 const f=setup(),d=f.sqlite,route={provider:'openrouter',route:'openrouter/prime-intellect/intellect-4:free',actual_model:'prime-intellect/intellect-4:free',connection_id:'or-1'},alt={provider:'groq',route:'groq/openai/gpt-oss-20b',actual_model:'openai/gpt-oss-20b',connection_id:'groq-1'},other={...route,connection_id:'or-2'},sibling={...route,route:'openrouter/google/gemma-4-31b-it:free',actual_model:'google/gemma-4-31b-it:free'};
 const at=NOW-120000,job=(id,kind,employee,stamp)=>d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,error_code,human_review) VALUES(?,?,?,?,'Actual assignment','Public task',?,'v2',?,?,?,'failed','chat_rate_limited','not_recorded')").run(id,id,employee,kind,'a'.repeat(40),stamp-2000,stamp-1000,stamp);
 const refusal=(id,kind,employee,stamp,proof=true)=>{job(id,kind,employee,stamp);d.prepare('INSERT INTO hud_hosted_workforce_rejections VALUES(?,?,?,?,?,?,1)').run(id,route.route,route.provider,route.connection_id,stamp,stamp+60000);if(proof)d.prepare("INSERT INTO hud_hosted_rate_limit_evidence VALUES(?,?,?,'upstream_provider_shared_pool',NULL,NULL)").run(id,createHash('sha256').update(id).digest('hex'),stamp);};
 refusal('gc-native-python-'+ 'a'.repeat(32),'plan','Saul',at);
 refusal('gc-patch-src-'+ 'b'.repeat(40),'code_review','Mike',at+1000,false);
 assert.deepEqual(await preferRecentlyRateResponsiveRoutes(f.DB,[route,alt],NOW),[route,alt],'missing rate refusal evidence does not count');
 refusal('gc-patch-src-'+ 'c'.repeat(40),'code_review','Mike',at+2000);
 assert.deepEqual(await preferRecentlyRateResponsiveRoutes(f.DB,[route,alt,other,sibling],NOW),[alt,other,sibling],'exact route and account only');
 assert.deepEqual(await preferRecentlyRateResponsiveRoutes(f.DB,[route],NOW),[route],'last eligible route stays usable');
 assert.deepEqual(await preferRecentlyRateResponsiveRoutes(f.DB,[route,alt],at+2000+3600001),[route,alt],'bounded temporary preference');
 const success='gc-objective-success',stamp=NOW-5,sha='e'.repeat(64);
 job(success,'plan','Gus',stamp);d.prepare("UPDATE hud_cloud_workforce_jobs SET state='needs_review',error_code=NULL,actual_model=?,output='saved',output_sha256=? WHERE id=?").run(route.actual_model,sha,success);
 d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(success,'f'.repeat(64),NOW+1000,route.route,route.provider,route.actual_model,other.connection_id,stamp-1000);
 d.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(success,sha,route.provider,route.route,route.actual_model,10,20,stamp,'actual-success',0);
 assert.deepEqual(await preferRecentlyRateResponsiveRoutes(f.DB,[route,alt],NOW),[alt],'other account success does not clear refusal history');
 d.prepare('UPDATE hud_hosted_workforce_claims SET connection_id=? WHERE job_id=?').run(route.connection_id,success);
 assert.deepEqual(await preferRecentlyRateResponsiveRoutes(f.DB,[route,alt],NOW),[route,alt],'newer matching positive receipt restores preference');
});


test('repeated exact upstream failures and invalid receipts prefer productive alternatives without removing admission',async()=>{
 const f=setup(),d=f.sqlite,route={provider:'orcafree',route:'orcafree/z-ai/glm-5.3-flash-free',actual_model:'z-ai/glm-5.3-flash-free',connection_id:'orca-1'},alt={provider:'groq',route:'groq/openai/gpt-oss-120b',actual_model:'openai/gpt-oss-120b',connection_id:'groq-1'},other={...route,connection_id:'orca-2'},sibling={...route,route:'orcafree/deepseek/deepseek-v4.1-flash-1214-free',actual_model:'deepseek/deepseek-v4.1-flash-1214-free'};
 const at=NOW-120000;
 function failed(id,stamp,error='chat_upstream_failed',account=route.connection_id){
  d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,error_code,human_review) VALUES(?,?,'Walter','code_review','Actual source decision','Public source',?,'v2',?,?,?,'failed',?,'not_recorded')").run(id,id,'a'.repeat(40),stamp-2000,stamp-1000,stamp,error);
  d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,createHash('sha256').update(id).digest('hex'),stamp+60000,route.route,route.provider,route.actual_model,account,stamp-1000);
 }
 const a='wr-gc-patch-src-'+'a'.repeat(40),b='wr-gc-patch-src-'+'b'.repeat(40),unrelated='wr-gc-patch-src-'+'c'.repeat(40);
 failed(a,at);failed(unrelated,at+500,'chat_upstream_failed',other.connection_id);
 assert.deepEqual(await preferRecentlyDefinitiveResponsiveRoutes(f.DB,[route,alt,other],NOW),[route,alt,other],'one per exact account not repeated failure');
 failed(b,at+1000,'invalid_receipt');
 assert.deepEqual(await preferRecentlyDefinitiveResponsiveRoutes(f.DB,[route,alt,other,sibling],NOW),[alt,other,sibling],'avoid only repeated exact unproductive route');
 assert.deepEqual(await preferRecentlyDefinitiveResponsiveRoutes(f.DB,[route],NOW),[route],'never block last admitted route');
 assert.deepEqual(await preferRecentlyDefinitiveResponsiveRoutes(f.DB,[route,alt],at+1000+3600001),[route,alt],'preference expires after one hour');
 failed('wr-gc-patch-src-'+'f'.repeat(40),at+2000);
 assert.deepEqual(await preferRecentlyDefinitiveResponsiveRoutes(f.DB,[route,alt,other,sibling],at+2000+3600001),[alt,other,sibling],'three unresolved exact failures defer the route for the rolling day');
 assert.deepEqual(await preferRecentlyDefinitiveResponsiveRoutes(f.DB,[route],at+2000+3600001),[route],'still retain the only eligible route');
 assert.deepEqual(await preferRecentlyDefinitiveResponsiveRoutes(f.DB,[route,alt],at+2000+86400001),[route,alt],'older failures expire without a permanent exclusion');
 const success='wr-gc-patch-src-'+'d'.repeat(40),stamp=NOW-5,sha='e'.repeat(64);failed(success,stamp);
 d.prepare("UPDATE hud_cloud_workforce_jobs SET state='needs_review',error_code=NULL,actual_model=?,output='ACCEPT\nVerified independent result.',output_sha256=? WHERE id=?").run(route.actual_model,sha,success);
 d.prepare('UPDATE hud_hosted_workforce_claims SET connection_id=? WHERE job_id=?').run(other.connection_id,success);
 d.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(success,sha,route.provider,route.route,route.actual_model,10,20,stamp,'actual-success',0);
 assert.deepEqual(await preferRecentlyDefinitiveResponsiveRoutes(f.DB,[route,alt],NOW),[alt],'other-account success does not clear repeated failure');
 d.prepare('UPDATE hud_hosted_workforce_claims SET connection_id=? WHERE job_id=?').run(route.connection_id,success);
 assert.deepEqual(await preferRecentlyDefinitiveResponsiveRoutes(f.DB,[route,alt],NOW),[route,alt],'actual newer matching positive receipt restores preference');
 failed('wr-gc-patch-src-'+'1'.repeat(40),NOW+1000,'invalid_receipt');
 assert.deepEqual(await preferRecentlyDefinitiveResponsiveRoutes(f.DB,[route,alt],NOW+1000),[route,alt],'one invalid receipt alone does not defer the route');
 failed('wr-gc-patch-src-'+'2'.repeat(40),NOW+2000,'invalid_receipt');
 assert.deepEqual(await preferRecentlyDefinitiveResponsiveRoutes(f.DB,[route,alt,other],NOW+2000),[alt,other],'two invalid receipts without a usable result defer only the exact account');
 assert.deepEqual(await preferRecentlyDefinitiveResponsiveRoutes(f.DB,[route],NOW+2000),[route],'last admitted route remains available even after invalid receipts');
});

test('static native artifact claims redistribute away from a repeated definitive gateway failure on an exact route',async()=>{
 const {preferStaticNativePythonRoute}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const {nativePythonPrompt}=await import('../integrations/hud-cloud/native-python-tools.mjs');
 const {CF_ROUTE,CF_MODEL}=await import('../integrations/hud-cloud/hosted-cloudflare-proof.mjs');
 const f=setup(),d=f.sqlite,cf={...rule2,route:CF_ROUTE,actual_model:CF_MODEL,connection_id:'exact-cf-static'},groq=rule;
 const job={id:'gc-native-python-'+'f'.repeat(32),prompt:nativePythonPrompt('html','Walter: create a distinct HTML companion for ROVOR business operations. Save a useful file.')};
 const pick=(routes=[cf,groq],now=NOW)=>preferStaticNativePythonRoute(f.DB,job,routes,now);
 function fail(id,at,error='chat_upstream_failed',connection=cf.connection_id){
  d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,error_code,human_review) VALUES(?,?,'Mike','code_review','Actual source decision','Public source',?,'v2',?,?,?,'failed',?,'not_recorded')").run(id,id,'a'.repeat(40),at-2000,at-1000,at,error);
  d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,createHash('sha256').update(id).digest('hex'),at+60000,cf.route,cf.provider,cf.actual_model,connection,at-1000);
 }
 const at=NOW-120000;
 assert.equal((await pick()).route,cf.route);
 fail('gc-patch-src-'+'1'.repeat(40),at);
 assert.equal((await pick()).route,cf.route,'one failure does not change the next artifact preference');
 fail('gc-patch-src-'+'2'.repeat(40),at+1000);
 assert.equal((await pick()).route,groq.route,'repeat definitive transport failure across job types must redistribute');
 assert.equal((await pick([cf])).route,cf.route,'only admitted route remains usable');
 assert.equal((await pick([{...cf,connection_id:'other-cf'},groq])).route,cf.route,'different account is not penalized');
 assert.equal((await pick([cf,groq],at+1000+3600001)).route,cf.route,'temporary preference expires');
 const success='gc-patch-src-'+'3'.repeat(40),stamp=NOW-5,sha='d'.repeat(64);
 fail(success,stamp);
 d.prepare("UPDATE hud_cloud_workforce_jobs SET state='needs_review',error_code=NULL,actual_model=?,output='saved',output_sha256=? WHERE id=?").run(cf.actual_model,sha,success);
 d.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(success,sha,cf.provider,cf.route,cf.actual_model,10,20,stamp,'recovery-receipt',0);
 assert.equal((await pick()).route,cf.route,'new valid exact free receipt restores preference');
 fail('gc-patch-src-'+'4'.repeat(40),NOW+1000,'invalid_receipt');
 fail('gc-patch-src-'+'5'.repeat(40),NOW+2000,'invalid_receipt');
 assert.equal((await pick([cf,groq],NOW+2000)).route,cf.route,'source-format invalid receipts alone do not veto another artifact class');
});

// Model the existing canonical objective producer delivering a second verified
// packet behind the first. No fabricated production activity: both rows are
// generated by maintainObjectiveWork with exact public task/routing evidence.
async function parallelObjectiveFixture(){
 const f=objectiveFixture(),d=f.sqlite;
 const first=await maintainObjectiveWork(f.env,NOW,24,f.send);assert.equal(first.queued,true);
 const primary=d.prepare("SELECT id FROM hud_cloud_workforce_jobs WHERE state='queued'").get().id;
 // The current producer is serial; temporarily settle only in this isolated
 // fixture to materialize another real canonical packet, then restore it.
 d.prepare("UPDATE hud_cloud_workforce_jobs SET state='failed' WHERE id=?").run(primary);
 const packet={...f.packet,id:'second-public-delivery',title:'Prepare independent public research',scopes:['subsystem:public-research'],cloud_inference:{...f.packet.cloud_inference,employee:'Gus',kind:'research',prompt:'Research the separately approved public operations checklist; do not publish.'}};
 f.tasks.tasks.push(packet);f.routing.tasks[packet.id]={lane:'sales',requires:[],objective:'win-qualified-clients'};
 assert.equal((await maintainObjectiveWork(f.env,NOW+1000,24,f.send)).queued,true);
 const secondary=d.prepare("SELECT id FROM hud_cloud_workforce_jobs WHERE state='queued'").get().id;
 d.prepare("UPDATE hud_cloud_workforce_jobs SET state='queued' WHERE id=?").run(primary);
 const at=NOW+2000;
 const a=(await claimObjective(f.env,{proofs:[proof(rule,at)],employee_parallel_limit:2},at)).body.job;
 assert.equal(a?.id,primary);
 assert.equal((await authorizeObjective(f.env,{job_id:a.id,lease_token:a.lease_token,proof:proof(rule,at)},at)).body.authorized,true);
 return {...f,primary,secondary,a,at};
}
test('parallel pilot requires opt-in and atomically admits an ordinary distinct public objective on a distinct free route',async()=>{
 const f=await parallelObjectiveFixture(),at=f.at;
 const {policyResponse}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 assert.equal((await policyResponse(f.env,at)).body.employee_parallel_limit,undefined,'legacy policy observer remains unchanged');
 const hint=(await policyResponse(f.env,at,{employee_parallel_limit:2})).body;
 assert.equal(hint.employee_parallel_limit,2);
 assert.equal(hint.parallel_work_demand,true);
 const old=await claimObjective(f.env,{proofs:[proof(rule2,at)]},at);
 assert.equal(old.body.job,null,'legacy caller remains serial');
 const same=await claimObjective(f.env,{proofs:[proof(rule,at)],employee_parallel_limit:2,parallel_slot:true},at);
 assert.equal(same.body.job,null,'same provider/connection cannot occupy both lanes');
 const body={proofs:[proof(rule2,at)],employee_parallel_limit:2,parallel_slot:true};
 const raced=await Promise.all([claimObjective(f.env,body,at),claimObjective(f.env,body,at)]);
 const granted=raced.filter(r=>r.body.job);assert.equal(granted.length,1);
 const b=granted[0].body.job;
 assert.equal(b.id,f.secondary);assert.equal(b.parallel_slot,true);assert.equal(b.kind,'research');assert.notEqual(b.employee,f.a.employee);
 assert.notEqual(b.route.provider,f.a.route.provider);assert.notEqual(b.route.connection_id,f.a.route.connection_id);
 assert.equal((await authorizeObjective(f.env,{job_id:b.id,lease_token:b.lease_token,proof:proof(rule2,at)},at)).body.authorized,true);
 assert.equal(f.sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='running'").get().n,2);
 for(const [j,r] of [[b,rule2],[f.a,rule]]){
  const result=await finishObjective(f.env,{job_id:j.id,lease_token:j.lease_token,state:'complete',provider:r.provider,actual_model:r.actual_model,requested_model:r.route,tokens_input:7,tokens_output:5,cost_usd:0,request_id:'isolated-fixture-'+j.id,output:'Independent public draft.'},at+10);
  assert.equal(result.body.accepted,true);
 }
 assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_usage WHERE cost_usd=0 AND tokens_input>0 AND tokens_output>0').get().n,2);
});

test('parallel admission rejects same employee, owner foreground, uncertainty, stale contact, wrong kind and unnegotiated slot',async()=>{
 for(const reason of ['same-employee','wrong-kind','owner-chat','uncertain','stale-contact','standing-expired','stopped','primary-unstarted','unnegotiated']){
  const f=await parallelObjectiveFixture(),d=f.sqlite,at=f.at;
  if(reason==='same-employee')d.prepare('UPDATE hud_cloud_workforce_jobs SET employee=? WHERE id=?').run(f.a.employee,f.secondary);
  if(reason==='wrong-kind')d.prepare("UPDATE hud_cloud_workforce_jobs SET kind='code_review' WHERE id=?").run(f.secondary);
  if(reason==='owner-chat')d.prepare("INSERT INTO hud_hosted_chat_jobs(id,state,model,request_body,created_at) VALUES('owner-chat','queued',?,'{}',?)").run(rule.route,at);
  if(reason==='uncertain')d.prepare("UPDATE hud_cloud_workforce_jobs SET state='uncertain' WHERE id=?").run(f.primary);
  if(reason==='stale-contact')d.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(at-120001);
  if(reason==='standing-expired')d.prepare('UPDATE hud_cloud_workforce_series SET expires_at=? WHERE id=1').run(at);
  if(reason==='stopped')d.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
  if(reason==='primary-unstarted')d.prepare('UPDATE hud_hosted_workforce_claims SET authorized_at=NULL WHERE job_id=?').run(f.primary);
  const rejected=await claimObjective(f.env,{proofs:[proof(rule2,at)],...(reason==='unnegotiated'?{}:{employee_parallel_limit:2}),parallel_slot:true},at);
  assert.equal(rejected.body.job,null,reason);
  assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims WHERE job_id=?').get(f.secondary).n,0,reason);
 }
});

test('parallel authorization rechecks uncertainty, owner foreground, contact, exact provider and employee before any call',async()=>{
 for(const reason of ['uncertain','owner-chat','same-employee','same-provider','same-connection','stale-contact','stopped']){
  const f=await parallelObjectiveFixture(),d=f.sqlite,at=f.at;
  const b=(await claimObjective(f.env,{proofs:[proof(rule2,at)],employee_parallel_limit:2,parallel_slot:true},at)).body.job;
  assert.equal(b?.id,f.secondary);
  if(reason==='uncertain')d.prepare("UPDATE hud_cloud_workforce_jobs SET state='uncertain' WHERE id=?").run(f.primary);
  if(reason==='owner-chat')d.prepare("INSERT INTO hud_hosted_chat_jobs(id,state,model,request_body,created_at) VALUES('owner-chat','queued',?,'{}',?)").run(rule.route,at);
  if(reason==='same-employee')d.prepare("UPDATE hud_cloud_workforce_jobs SET employee=? WHERE id=?").run(b.employee,f.primary);
  if(reason==='same-provider')d.prepare('UPDATE hud_hosted_workforce_claims SET provider=? WHERE job_id=?').run(b.route.provider,f.primary);
  if(reason==='same-connection')d.prepare('UPDATE hud_hosted_workforce_claims SET connection_id=? WHERE job_id=?').run(b.route.connection_id,f.primary);
  if(reason==='stale-contact')d.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(at-120001);
  if(reason==='stopped')d.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
  const denied=await authorizeObjective(f.env,{job_id:b.id,lease_token:b.lease_token,proof:proof(rule2,at)},at);
  assert.equal(denied.body.authorized,false,reason);
  assert.equal(d.prepare('SELECT authorized_at FROM hud_hosted_workforce_claims WHERE job_id=?').get(b.id).authorized_at,null,reason);
  assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_usage').get().n,0,reason);
 }
});

test('primary rate refusal while second employee runs never rotates into its reserved provider or connection',async()=>{
 const f=await parallelObjectiveFixture(),d=f.sqlite,at=f.at;
 const b=(await claimObjective(f.env,{proofs:[proof(rule2,at)],employee_parallel_limit:2,parallel_slot:true},at)).body.job;
 assert.equal((await authorizeObjective(f.env,{job_id:b.id,lease_token:b.lease_token,proof:proof(rule2,at)},at)).body.authorized,true);
 const {retryHosted}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const r=await retryHosted(f.env,{job_id:f.a.id,lease_token:f.a.lease_token,http_status:429,error:'chat_rate_limited',proofs:[proof(rule2,at)]},at+1);
 assert.equal(r.body.state,'rate_limited');assert.equal(r.body.job,null);
 assert.equal(d.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(b.id).state,'running');
 assert.equal(d.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(f.a.id).state,'failed');
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_rejections WHERE job_id=? AND rerouted=0').get(f.a.id).n,1);
});

test('negotiated auxiliary claim invokes the existing objective producer for a distinct real job, while legacy stays serial',async()=>{
 const f=objectiveFixture(),d=f.sqlite;
 const next={...f.packet,id:'parallel-native-producer-second',title:'Separate public operations research',scopes:['subsystem:public-operations'],cloud_inference:{...f.packet.cloud_inference,employee:'Gus',kind:'research',prompt:'Draft a concrete approved public operations research checklist.'}};
 f.tasks.tasks.push(next);f.routing.tasks[next.id]={lane:'sales',requires:[],objective:'win-qualified-clients'};
 assert.equal((await maintainObjectiveWork(f.env,NOW,24,f.send)).queued,true);
 const at=NOW+2000,primary=(await claimObjective(f.env,{proofs:[proof(rule,at)],employee_parallel_limit:2},at,f.send)).body.job;
 assert.equal(primary.employee,'Saul');
 assert.equal((await authorizeObjective(f.env,{job_id:primary.id,lease_token:primary.lease_token,proof:proof(rule,at)},at)).body.authorized,true);
 assert.equal(d.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs").get().n,1);
 const legacy=await claimObjective(f.env,{proofs:[proof(rule2,at)]},at,f.send);
 assert.equal(legacy.body.job,null);
 assert.equal(d.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs").get().n,1);
 const {policyResponse}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 assert.equal((await policyResponse(f.env,at,{employee_parallel_limit:2})).body.parallel_work_demand,true,'qualified primary and potential distinct capacity can wake existing producer');
 const secondary=(await claimObjective(f.env,{proofs:[proof(rule2,at)],employee_parallel_limit:2,parallel_slot:true},at,f.send)).body.job;
 assert.equal(secondary?.employee,'Gus');
 assert.equal(secondary?.parallel_slot,true);
 assert.equal(d.prepare('SELECT task_id FROM hud_cloud_workforce_jobs WHERE id=?').get(secondary.id).task_id,next.id);
 assert.equal((await authorizeObjective(f.env,{job_id:secondary.id,lease_token:secondary.lease_token,proof:proof(rule2,at)},at)).body.authorized,true);
 assert.equal(d.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='running'").get().n,2);
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_project_objective_assignments').get().n,2);
});

test('negotiated producer exhaustion checks canonical evidence once per authorized primary, without filler or repeated reads',async()=>{
 const f=objectiveFixture(),d=f.sqlite;
 assert.equal((await maintainObjectiveWork(f.env,NOW,24,f.send)).queued,true);
 const at=NOW+2000,primary=(await claimObjective(f.env,{proofs:[proof(rule,at)],employee_parallel_limit:2},at,f.send)).body.job;
 assert.equal((await authorizeObjective(f.env,{job_id:primary.id,lease_token:primary.lease_token,proof:proof(rule,at)},at)).body.authorized,true);
 const before=f.reads(),body={proofs:[proof(rule2,at)],employee_parallel_limit:2,parallel_slot:true};
 const first=await claimObjective(f.env,body,at,f.send);
 assert.equal(first.body.job,null);
 assert.equal(f.reads(),before+2,'one bounded exact source scan');
 const second=await claimObjective(f.env,body,at+100,f.send);
 assert.equal(second.body.job,null);
 assert.equal(f.reads(),before+2,'no repeated model/source scan on same exhausted primary');
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,1);
 const {policyResponse}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 assert.equal((await policyResponse(f.env,at+100,{employee_parallel_limit:2})).body.parallel_work_demand,undefined);
});

test('secondary producer preserves exact atomic primary, STOP and foreground guards during a slow canonical read',async()=>{
 for(const condition of ['stop','uncertain','owner-chat','changed-primary','primary-finished']){
  const f=objectiveFixture(),d=f.sqlite;
  const next={...f.packet,id:'guarded-independent-output',title:'Distinct public operations draft',scopes:['subsystem:independent-operations'],cloud_inference:{...f.packet.cloud_inference,employee:'Gus',kind:'research',prompt:'Produce the approved distinct public research draft.'}};
  f.tasks.tasks.push(next);f.routing.tasks[next.id]={lane:'sales',requires:[],objective:'win-qualified-clients'};
  assert.equal((await maintainObjectiveWork(f.env,NOW,24,f.send)).queued,true);
  const at=NOW+2000,primary=(await claimObjective(f.env,{proofs:[proof(rule,at)],employee_parallel_limit:2},at,f.send)).body.job;
  assert.equal((await authorizeObjective(f.env,{job_id:primary.id,lease_token:primary.lease_token,proof:proof(rule,at)},at)).body.authorized,true);
  let modified=false;
  const send=async(url,opts)=>{
   if(!modified){modified=true;
    if(condition==='stop')d.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
    if(condition==='uncertain')d.prepare("UPDATE hud_cloud_workforce_jobs SET state='uncertain' WHERE id=?").run(primary.id);
    if(condition==='owner-chat')d.prepare("INSERT INTO hud_hosted_chat_jobs(id,state,model,request_body,created_at) VALUES('foreground','queued',?,'{}',?)").run(rule.route,at);
    if(condition==='changed-primary')d.prepare("UPDATE hud_hosted_workforce_claims SET connection_id='changed' WHERE job_id=?").run(primary.id);
    if(condition==='primary-finished')d.prepare("UPDATE hud_cloud_workforce_jobs SET state='needs_review' WHERE id=?").run(primary.id);
   }
   return f.send(url,opts);
  };
  const r=await claimObjective(f.env,{proofs:[proof(rule2,at)],employee_parallel_limit:2,parallel_slot:true},at,send);
  assert(modified,condition);assert.equal(r.body.job,null,condition);
  assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE task_id=?').get(next.id).n,0,condition);
  assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,1,condition);
 }
});

// Model-free regression for the production race: a transport timeout is
// reported before the two-minute claim expires, after the scheduled lane has
// already run. The existing worker poll must recover the exact unknown and
// discover another authorized job without waiting five minutes or replaying it.
async function uncertainExactDiscoveryFixture(){
 const f=setup(),d=f.sqlite,now=NOW,plan={active:1,source_commit:'a'.repeat(40),approved_at:now-1000,expires_at:now+86400000};
 const {discoveryPrompt}=await import('../integrations/hud-cloud/approved-workforce.mjs');
 d.prepare("INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)").run('bootstrap-connection','b'.repeat(64),now,now,'key-id');
 d.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now);
 d.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 d.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run(plan.source_commit,plan.approved_at,plan.expires_at);
 const add=(key,at)=>d.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,90,'pending_review')").run(crypto.randomUUID(),key,Math.floor(at/86400000),at,'[ROVOR-DISCOVERY:'+key+'] Verified public defect');
 add('pr-1901',now);
 // Historical legacy job already existed before the owner retired reports.
 const id='gc-rec-'+createHash('sha256').update('rovor-discovery-v2:pr-1901').digest('hex').slice(0,48);
 d.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
  VALUES(?,'cloud-discovery-pr-1901','Mike','code_review','Investigate verified GitHub discovery pr-1901',?,?,'v2',?,'queued','not_recorded')`)
  .run(id,discoveryPrompt('pr-1901',90),plan.source_commit,now);
 const started=now+100,authorized=now+200,finished=now+92000,expiry=authorized+120000;
 d.prepare("UPDATE hud_cloud_workforce_jobs SET state='uncertain',started_at=?,finished_at=?,error_code='chat_upstream_unavailable' WHERE id=?").run(started,finished,id);
 d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'b'.repeat(64),expiry,rule.route,rule.provider,rule.actual_model,rule.connection_id,authorized);
 add('pr-1902',now+1000);
 return {f,d,plan,id,expiry,authorized,finished};
}

test('expired exact discovery uncertainty reconciles without route proof and never promotes another numeric report',async()=>{
 const {f,d,plan,id,expiry,authorized,finished}=await uncertainExactDiscoveryFixture();
 const {hostedDemand,claimHosted}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const {selectPreflightJob,HOSTED_BACKGROUND_DAILY}=await import('../integrations/hud-cloud/approved-workforce.mjs');
 assert.equal(await hostedDemand(f.DB,expiry-1),'idle','never close an in-flight authorized call early');
 assert.equal(await hostedDemand(f.DB,expiry),'reconcile','the next worker poll can recover exact expired uncertainty');
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_uncertain_closures').get().n,0,'hint is read-only');
 d.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(expiry);
 const result=await claimHosted(f.env,{proofs:[]},expiry,async()=>{throw Error('no provider or metadata call is authorized');});
 assert.equal(result.status,200);assert.equal(result.body.state,'no_verified_free_route');assert.equal(result.body.job,null);
 const old=d.prepare('SELECT state,error_code FROM hud_cloud_workforce_jobs WHERE id=?').get(id);
 assert.deepEqual({...old},{state:'failed',error_code:'walter_closed_unknown_result'});
 const receipt=d.prepare('SELECT original_state,original_error_code,original_authorized_at,original_finished_at FROM hud_hosted_uncertain_closures WHERE job_id=?').get(id);
 assert.deepEqual({...receipt},{original_state:'uncertain',original_error_code:'chat_upstream_unavailable',original_authorized_at:authorized,original_finished_at:finished});
 assert.equal(await hostedDemand(f.DB,expiry+1),'idle','numeric metadata never wakes model inference');
 let checked=[];
 const picked=await selectPreflightJob(f.DB,plan,expiry+1,async key=>{checked.push(key);return {state:'actionable'};},HOSTED_BACKGROUND_DAILY,[rule],HOSTED_BACKGROUND_DAILY+24);
 assert.equal(picked.next,null);assert.deepEqual(checked,[]);
 assert.equal(d.prepare("SELECT COUNT(*) n FROM hud_auto_discovery_inbox WHERE discovery_key='pr-1902'").get().n,1);
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_uncertain_closures').get().n,1);
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_usage').get().n,0);
 assert.equal(f.posts.length,0);
});

test('worker retires an exact unstarted legacy numeric report before route proof, while metadata remains readable',async()=>{
 const {f,d,id,expiry}=await uncertainExactDiscoveryFixture();
 const {hostedDemand,claimHosted}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 // A distinct historical fixture starts queued before any lease; remove the
 // synthetic claim and timing metadata created by the shared fixture.
 d.prepare('DELETE FROM hud_hosted_workforce_claims WHERE job_id=?').run(id);
 d.prepare("UPDATE hud_cloud_workforce_jobs SET state='queued',started_at=NULL,finished_at=NULL,error_code=NULL WHERE id=?").run(id);
 assert.equal(await hostedDemand(f.DB,expiry),'reconcile');
 assert.equal(d.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id).state,'queued');
 const r=await claimHosted(f.env,{proofs:[]},expiry,async()=>{throw Error('no network for plan-only retirement');});
 assert.equal(r.status,200);assert.equal(r.body.job,null);assert.equal(r.body.state,'no_verified_free_route');
 assert.deepEqual({...d.prepare('SELECT state,started_at,error_code FROM hud_cloud_workforce_jobs WHERE id=?').get(id)},
  {state:'failed',started_at:null,error_code:'owner_focus_plan_only'});
 assert.equal(d.prepare("SELECT COUNT(*) n FROM hud_auto_discovery_inbox").get().n,2);
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
 assert.equal(await hostedDemand(f.DB,expiry+1),'idle');
 assert.equal(f.posts.length,0);
});

test('worker demand never reconciles unrelated, changed, stopped or receipt-bearing uncertainty',async()=>{
 const {hostedDemand,claimHosted}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 for(const condition of ['wrong-prompt','wrong-id-kind','non-discovery','standing-inactive','stop','output-present','future-lease','unconfirmed-authorization','legacy']){
  const {f,d,id,expiry}=await uncertainExactDiscoveryFixture();
  if(condition==='wrong-prompt')d.prepare("UPDATE hud_cloud_workforce_jobs SET prompt='Different prompt' WHERE id=?").run(id);
  if(condition==='wrong-id-kind')d.prepare("UPDATE hud_cloud_workforce_jobs SET kind='research' WHERE id=?").run(id);
  if(condition==='non-discovery')d.prepare("UPDATE hud_cloud_workforce_jobs SET task_id='not-discovery' WHERE id=?").run(id);
  if(condition==='standing-inactive')d.exec('UPDATE hud_cloud_workforce_series SET active=0');
  if(condition==='stop')d.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
  if(condition==='output-present')d.prepare("UPDATE hud_cloud_workforce_jobs SET output='Unconfirmed output' WHERE id=?").run(id);
  if(condition==='future-lease')d.prepare('UPDATE hud_hosted_workforce_claims SET expires_at=? WHERE job_id=?').run(expiry+1000,id);
  if(condition==='unconfirmed-authorization')d.prepare('UPDATE hud_hosted_workforce_claims SET authorized_at=NULL WHERE job_id=?').run(id);
  if(condition==='legacy')d.exec('DELETE FROM hud_hosted_bootstrap_route');
  assert.equal(await hostedDemand(f.DB,expiry),'idle',condition);
  await claimHosted(f.env,{proofs:[]},expiry,async()=>{throw Error('no provider or metadata call');});
  assert.equal(d.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(id).state,'uncertain',condition);
  assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_uncertain_closures').get().n,0,condition);
  assert.equal(f.posts.length,0,condition);
 }
});

test('two different immutable sibling transport unknowns softly prefer a comparable different provider for new ordinary or discovery work',async()=>{
 const {preferRecentlyResponsiveAccounts,preferRecentlyResponsiveRoutes}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const f=setup(),d=f.sqlite,gem=(actual_model,connection_id='gem-account')=>({route:'gemini/'+actual_model,provider:'gemini',actual_model,connection_id});
 const a=gem('gemini-3.8-flash'),b=gem('gemini-3.6-flash'),sibling=gem('gemini-helium'),other=gem('gemini-helium','other-account');
 const alt={route:'groq/openai/gpt-oss-20b',provider:'groq',actual_model:'openai/gpt-oss-20b',connection_id:'groq-account'};
 const weak={route:'kilo/qwen3-coder:free',provider:'kilo',actual_model:'qwen3-coder:free',connection_id:'kilo-account'};
 const discovery={id:'gc-rec-'+'c'.repeat(48),employee:'Mike',kind:'code_review'};
 const ordinary={id:'gc-objective-'+'d'.repeat(40),employee:'Gus',kind:'research'};
 const record=(id,route,closed,closure=true,error='chat_upstream_unavailable',output=null)=>{
  const auth=closed-150000,finished=closed-30000;
  d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,error_code,output,human_review) VALUES(?,?,'Mike','code_review','Public review','Exact public source',?,'v2',?,?,?, ?,?,?, 'not_recorded')").run(id,id,'a'.repeat(40),auth-10,auth,finished,closure?'failed':'uncertain',closure?'walter_closed_unknown_result':error,output);
  d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'x'.repeat(64),closed-30000,route.route,route.provider,route.actual_model,route.connection_id,auth);
  if(closure)d.prepare('INSERT INTO hud_hosted_uncertain_closures VALUES(?,?,?,?,?,?)').run(id,closed,'uncertain',error,finished,auth);
 };
 const old='family-unknown-a',second='family-unknown-b',recent=NOW-1000;
 record(old,a,NOW-120000);
 assert.deepEqual(await preferRecentlyResponsiveAccounts(f.DB,discovery,[sibling,alt],NOW),[sibling,alt],'one actual closure is not account-family evidence');
 record('family-same-model',a,NOW-60000);
 assert.deepEqual(await preferRecentlyResponsiveAccounts(f.DB,discovery,[sibling,alt],NOW),[sibling,alt],'two attempts on the same model are insufficient');
 record('family-other-account',gem('gemini-3.6-flash','other-account'),NOW-40000);
 assert.deepEqual(await preferRecentlyResponsiveAccounts(f.DB,discovery,[sibling,alt],NOW),[sibling,alt],'independent accounts never combine');
 record('family-not-closed',b,NOW-30000,false);
 record('family-rate-limited',b,NOW-20000,true,'chat_rate_limited');
 record('family-invalid-receipt',b,NOW-10000,true,'invalid_receipt');
 record('family-output-present',b,NOW-5000,true,'chat_upstream_unavailable','claimed output');
 assert.deepEqual(await preferRecentlyResponsiveAccounts(f.DB,discovery,[sibling,alt],NOW),[sibling,alt],'unclosed, different error or result-bearing records do not trigger');
 record(second,b,recent);
 assert.deepEqual(await preferRecentlyResponsiveRoutes(f.DB,[sibling,other,alt],NOW),[sibling,other,alt],'original exact-route preference alone leaves unaffected sibling selectable');
 assert.deepEqual(await preferRecentlyResponsiveAccounts(f.DB,discovery,[sibling,other,alt],NOW),[other,alt],'prefer different comparable provider, preserving independent sibling account');
 assert.deepEqual(await preferRecentlyResponsiveAccounts(f.DB,ordinary,[sibling,alt],NOW),[alt],'same evidence benefits ordinary authorized public objective work');
 assert.deepEqual(await preferRecentlyResponsiveAccounts(f.DB,discovery,[sibling,other],NOW),[sibling,other],'do not suppress when only same-provider options exist');
 assert.deepEqual(await preferRecentlyResponsiveAccounts(f.DB,discovery,[sibling,weak],NOW),[sibling,weak],'do not suppress a capable code route for a noncomparable alternative');
 assert.deepEqual(await preferRecentlyResponsiveAccounts(f.DB,discovery,[sibling,alt],NOW+3600001),[sibling,alt],'family preference expires without owner action');
 assert.deepEqual(await preferRecentlyResponsiveAccounts(f.DB,{...discovery,id:'wr-gc-patch-src-review',employee:'Walter'},[sibling,alt],NOW),[sibling,alt],'independent review ranking stays separate');
 assert.deepEqual(await preferRecentlyResponsiveAccounts(f.DB,{...discovery,id:'gc-patch-src-repair'},[sibling,alt],NOW),[sibling,alt],'special source-repair ranking stays separate');
 assert.deepEqual(await preferRecentlyResponsiveAccounts(f.DB,{...ordinary,kind:'native_tool_call'},[sibling,alt],NOW),[sibling,alt],'native capability never enters account-family ranking');
 assert.deepEqual(await preferRecentlyResponsiveAccounts({prepare(){throw Error('unavailable');}},discovery,[sibling,alt],NOW),[sibling,alt],'unknown evidence never changes routing');
 const success='family-account-positive',auth=NOW+1,at=NOW+3,hash='c'.repeat(64);
 d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,human_review) VALUES(?,?,'Gus','research','Public result','Authorized work',?,'v2',?,?,?,'needs_review',?,?,?,'not_recorded')").run(success,success,'a'.repeat(40),auth-1,auth,at,sibling.actual_model,'exact result',hash);
 d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(success,'d'.repeat(64),at+120000,sibling.route,sibling.provider,sibling.actual_model,sibling.connection_id,auth);
 d.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(success,hash,sibling.provider,sibling.route,sibling.actual_model,12,33,at,'positive-account-receipt',0);
 assert.deepEqual(await preferRecentlyResponsiveAccounts(f.DB,discovery,[sibling,alt],at),[sibling,alt],'later exact positive zero-cost sibling receipt restores account preference');
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_uncertain_closures').get().n,7,'preference does not mutate immutable history');
 assert.equal(f.posts.length,0);
});

test('strict capability excludes known zero and unrated specialist routes before history while ordinary exact text remains eligible',()=>{
 const mike={id:'m',employee:'Mike',kind:'code_review'},jane={id:'j',employee:'Jane',kind:'code_review'},walter={id:'wr-x',employee:'Walter',kind:'checklist'},gus={id:'g',employee:'Gus',kind:'research'};
 const route=(r)=>({route:r,provider:r.split('/')[0],actual_model:r.slice(r.indexOf('/')+1)});
 const gemma=route('gemini/gemma-4-31b-it'),bazaar=route('bazaarlink/qwen/qwen3.7-flash:free'),kilo=route('kilo/prime-intellect/intellect-4:free'),requesty=route('requesty/google/gemma-4-31b-it'),orca=route('orcafree/z-ai/glm-5.3-flash-free');
 for(const job of [mike,jane,walter])for(const bad of [gemma,bazaar,kilo,requesty,rule2]){
  assert.equal(chooseHostedTaskRoute(job,[bad]),null,bad.route);
  assert.equal(chooseHostedTaskRoute(job,[bad,rule],null,new Set([bad.route]),new Set([rule.route])),rule);
 }
 for(const good of [rule,reviewRule,route('gemini/gemini-3.5-flash-lite'),route('gemini/gemini-3.6-flash')])assert.equal(chooseHostedTaskRoute(mike,[good]),good);
 for(const model of ['cloudflare-ai/@cf/google/gemma-4-26b-a4b-it','cloudflare-ai/@cf/aisingapore/gemma-sea-lion-v4-27b-it','openrouter/google/gemma-4-31b-it:free','clodfree/clod/gemma-4-31b-it']){const r=route(model);assert.equal(chooseHostedTaskRoute(mike,[r]),null,model);assert.equal(chooseHostedTaskRoute(walter,[r]),r,'review capability remains distinct');assert.equal(chooseHostedTaskRoute(gus,[r]),r,'routine capability remains distinct');}
 assert.equal(chooseHostedTaskRoute(gus,[orca]),null);
 assert.equal(chooseHostedTaskRoute(gus,[orca,rule2]),rule2);
 assert.equal(chooseHostedTaskRoute(gus,[gemma]),gemma);
 assert.equal(chooseHostedTaskRoute(walter,[rule,reviewRule],'groq'),reviewRule);
});
test('actual hosted worker skips an older incapable specialist without leasing it, authorizes a real routine job, and never retries specialist through unrated text',async()=>{
 const f=setup(),code=await f.enqueue(1),routine=await f.enqueue(2),d=f.sqlite;
 d.prepare("UPDATE hud_cloud_workforce_jobs SET employee='Mike',kind='code_review',created_at=? WHERE id=?").run(NOW-1000,code);
 await control(f.DB,true,null,NOW);
 const req=(op,body)=>f.request(path+op,body).then(r=>r.json());
 const picked=await req('claim',{proofs:[proof(rule2)]});
 assert.equal(picked.job?.id,routine);assert.equal(picked.job.route.route,rule2.route);
 assert.deepEqual({...d.prepare('SELECT state,started_at FROM hud_cloud_workforce_jobs WHERE id=?').get(code)},{state:'queued',started_at:null});
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims WHERE job_id=?').get(code).n,0);
 const lease={job_id:routine,lease_token:picked.job.lease_token};
 assert.equal((await req('authorize',{...lease,proof:proof(rule2)})).authorized,true);
 assert.equal((await req('result',{...lease,state:'complete',provider:rule2.provider,requested_model:rule2.route,actual_model:rule2.actual_model,tokens_input:8,tokens_output:6,cost_usd:0,request_id:'strict-routine',output:'Usable public draft'})).accepted,true);
 const unavailable=await req('claim',{proofs:[proof(rule2)]});
 assert.equal(unavailable.state,'no_verified_free_route_for_job');assert.equal(unavailable.job,null);
 const allowed=await req('claim',{proofs:[proof(rule)]});assert.equal(allowed.job?.id,code);
 const current={job_id:code,lease_token:allowed.job.lease_token};
 assert.equal((await req('authorize',{...current,proof:proof(rule)})).authorized,true);
 const denied=await req('retry',{...current,http_status:429,error:'chat_rate_limited',proofs:[proof(rule2)]});
 assert.equal(denied.job,null);assert.equal(d.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(code).state,'failed');
 assert.equal(d.prepare('SELECT rerouted FROM hud_hosted_workforce_rejections WHERE job_id=?').get(code).rerouted,0);
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_retry_history WHERE job_id=?').get(code).n,0);
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_usage WHERE job_id=?').get(code).n,0);
 assert.deepEqual(f.posts,[]);
});
test('authorization rechecks capability on the exact still-unstarted lease',async()=>{
 const f=setup(),id=await f.enqueue(1),d=f.sqlite;await control(f.DB,true,null,NOW);
 const job=(await(await f.request(path+'claim',{proofs:[proof(rule2)]})).json()).job;assert.equal(job?.id,id);
 d.prepare("UPDATE hud_cloud_workforce_jobs SET employee='Mike',kind='code_review' WHERE id=?").run(id);
 const result=await(await f.request(path+'authorize',{job_id:id,lease_token:job.lease_token,proof:proof(rule2)})).json();
 assert.equal(result.authorized,false);assert.equal(d.prepare('SELECT authorized_at FROM hud_hosted_workforce_claims WHERE job_id=?').get(id).authorized_at,null);
 assert.deepEqual(f.posts,[]);
});
test('actual bound standing code readiness reports exact cooldown and excludes chat-only, stale, paused and stopped routes',async()=>{
 const {hostedStandingCodeAvailability}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const f=configureKnownReviewer(objectiveFixture()),d=f.sqlite;
 const no={eligible:false,next_eligible_at:null},yes={eligible:true,next_eligible_at:null};
 const catalog=(models,at=NOW)=>d.prepare('INSERT INTO hud_hosted_chat_presence VALUES(1,0,?,?) ON CONFLICT(id) DO UPDATE SET updated_at=excluded.updated_at,models=excluded.models').run(at,JSON.stringify(models));
 const read=()=>hostedStandingCodeAvailability(f.env,NOW);
 catalog([rule2.route]);assert.deepEqual(await read(),no);
 f.env.ROVOR_HOSTED_CF_EXTRA_MODELS='1';catalog(['cloudflare-ai/@cf/google/gemma-4-26b-a4b-it']);assert.deepEqual(await read(),no,'actual account-bound Gemma review/routine proof does not establish source author capability');
 catalog([rule.route,reviewRule.route,rule2.route]);assert.deepEqual(await read(),yes);
 const id=await f.enqueue(9001);
 d.prepare("INSERT INTO hud_hosted_workforce_rejections VALUES(?,?,?,?,?,?,0)").run(id,rule.route,rule.provider,rule.connection_id,NOW-1,NOW+4000);
 d.prepare("INSERT INTO hud_hosted_chat_holds VALUES(?,?,?,?)").run(rule.connection_id,'groq/openai/gpt-oss-120b','groq',NOW+7000);
 catalog([rule.route,rule2.route]);assert.deepEqual(await read(),{eligible:false,next_eligible_at:NOW+7000});
 catalog([rule.route,reviewRule.route,rule2.route]);assert.deepEqual(await read(),yes);
 d.prepare("INSERT INTO hud_hosted_chat_holds VALUES(?,?,?,?)").run(reviewRule.connection_id,reviewRule.route,reviewRule.provider,NOW+5000);
 assert.deepEqual(await read(),{eligible:false,next_eligible_at:NOW+5000});
 d.prepare("INSERT INTO hud_hosted_provider_pauses VALUES('cloudflare-ai',?)").run(NOW);
 assert.deepEqual(await read(),{eligible:false,next_eligible_at:NOW+7000});
 catalog([rule.route],NOW-45001);assert.deepEqual(await read(),no);
 catalog([rule.route,reviewRule.route],NOW+1);assert.deepEqual(await read(),no);
 catalog([rule.route],NOW);d.exec('UPDATE hud_cloud_workforce_control SET enabled=0');assert.deepEqual(await read(),no);
 assert.deepEqual(f.posts,[]);assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
});

test('a due failed specialist without capable recovery cannot block a later independently runnable rejected assignment',async()=>{
 const {retryScopedRejection}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const f=setup(),d=f.sqlite,at=NOW+950000,first='gc-patch-src-incapable-retry',second='gc-patch-src-capable-retry';
 d.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').run('a'.repeat(40),NOW,NOW+86400000);
 d.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const insert=d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,started_at,finished_at,error_code) VALUES(?,?,'Mike','code_review','CSS','Current review',?,'v2',?,'failed',?,?,'chat_rate_limited')");
 for(const [id,offset,digest] of [[first,10,'b'.repeat(64)],[second,20,'d'.repeat(64)]]){
  insert.run(id,id,'a'.repeat(40),NOW,NOW,NOW+offset);
  d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,digest,NOW+120000,rule2.route,rule2.provider,rule2.actual_model,rule2.connection_id,NOW);
  d.prepare('INSERT INTO hud_hosted_workforce_rejections VALUES(?,?,?,?,?,?,0)').run(id,rule2.route,rule2.provider,rule2.connection_id,NOW+offset,NOW+120000+offset);
  d.prepare("INSERT INTO hud_hosted_rate_limit_evidence VALUES(?,?,?,'unknown',NULL,NULL)").run(id,digest,NOW+offset);
 }
 // First job may never rotate back to the exact previously rejected code route.
 d.prepare('INSERT INTO hud_hosted_workforce_rejections VALUES(?,?,?,?,?,?,1)').run(first,rule.route,rule.provider,rule.connection_id,NOW+1,NOW+120001);
 d.prepare("INSERT INTO hud_hosted_rate_limit_evidence VALUES(?,?,?,'unknown',NULL,NULL)").run(first,'a'.repeat(64),NOW+1);
 await retryScopedRejection(f.DB,at,NOW,[rule,rule2]);
 assert.equal(d.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(first).state,'failed');
 assert.equal(d.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(second).state,'queued');
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_retry_history WHERE job_id=?').get(first).n,0);
 assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_hosted_retry_history WHERE job_id=?').get(second).n,1);
 assert.deepEqual(f.posts,[]);
});


test('two distinct exact metered malformed source proposals yield to a currently capable protected-deployed author across affinity tiers',async()=>{
 const f=setup(),d=f.sqlite;
 const bad={route:'cloudflare-ai/@cf/mistralai/mistral-small-3.1-24b-instruct',provider:'cloudflare-ai',actual_model:'@cf/mistralai/mistral-small-3.1-24b-instruct',connection_id:'cf-bound'};
 const alt={route:'gemini/gemini-3.1-flash-lite',provider:'gemini',actual_model:'gemini-3.1-flash-lite',connection_id:'gem-bound'};
 const fresh={...bad,connection_id:'cf-rebound'},unknown={...alt,actual_model:'not-the-bound-model'};
 const routes=[bad,alt],base=NOW-120000;
 function add(letter,r,at,{request=letter,outcome=null,deploy=false,writer=false,authorMeter=true,reviewMeter=true,scope=true,knownBad=false,earlyDeploy=false,sameBlob=false,earlyApplied=false}={}){
  const id='gc-patch-src-'+letter.repeat(40),auth=at-1000,hash=letter.repeat(64),rid=request.repeat(64);
  d.prepare("INSERT OR IGNORE INTO hud_direct_source_requests VALUES(?,?,?,'repository_source_v1',?,?,?,'waiting',NULL,NULL)").run(rid,rid,'Public safe source',NOW-86400000,NOW-7200000,NOW+86400000);
  d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,human_review) VALUES(?,?,'Mike','code_review','Source improvement','Public source',?,'v2',?,?,?,'needs_review',?,?,?,'not_recorded')").run(id,id,'a'.repeat(40),auth-10,auth,at,r.actual_model,'fixture',hash);
  d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'c'.repeat(64),at+1000,r.route,r.provider,r.actual_model,r.connection_id,auth);
  if(scope)d.prepare('INSERT INTO hud_github_patch_task_sources VALUES(?,?,?,?,?,?,?,?,?)').run(id,'tools/public.py','a'.repeat(40),'b'.repeat(40),hash,'pinned source',1,1,auth-10);
  if(authorMeter)d.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,hash,r.provider,r.route,r.actual_model,743,250,at,'author-'+letter,0);
  if(outcome)d.prepare('INSERT INTO hud_direct_source_attempt_outcomes VALUES(?,?,?,?,?)').run(id,rid,hash,at+1,outcome);
  if(writer||deploy){
   const wid='wr-'+id,wHash='f'.repeat(64),reviewAt=at+100,pr=knownBad?1727:parseInt(letter,16)+200,merge=knownBad?'caa49199f50ac45e3dadac47e979924ca8d07d71':'9'.repeat(40),head=knownBad?'01998bd653c0cb61f7669ffc666fb8d83403125c':'8'.repeat(40),reviewProvider=r.provider==='gemini'?'groq':'gemini',reviewRoute=reviewProvider==='groq'?'groq/openai/gpt-oss-20b':'gemini/gemini-3.1-flash-lite',reviewModel=reviewRoute.slice(reviewProvider.length+1);
   d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,error_code,human_review) VALUES(?,?,'Walter','code_review','Independent review','Public source',?,?,?, ?,?,'needs_review',?,?,?,'walter_accepted','not_recorded')").run(wid,id,'a'.repeat(40),hash,at+1,at+2,reviewAt,reviewModel,'ACCEPT',wHash);
   d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(wid,'a'.repeat(64),reviewAt+1,reviewRoute,reviewProvider,reviewModel,'review-bound',at+2);
   if(reviewMeter)d.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(wid,wHash,reviewProvider,reviewRoute,reviewModel,30,10,reviewAt,'review-'+letter,0);
   d.prepare("INSERT INTO hud_github_patch_jobs(job_id,output_sha256,base_commit,path,branch,authorized_at,expires_at,started_at,finished_at,state,commit_sha,pr_number) VALUES(?,?,?,?,?,?,?,?,?,'opened',?,?)").run(id,hash,'a'.repeat(40),'tools/public.py','fixture-'+letter,reviewAt,reviewAt+5000,reviewAt+1,reviewAt+2,head,pr);
   d.prepare("INSERT INTO hud_github_native_releases(job_id,head_sha,pr_number,started_at,state,finished_at,merge_sha,deployed_at,deployment_run_id) VALUES(?,?,?,?,'merged',?,?,?,?)").run(id,head,pr,reviewAt+3,reviewAt+4,merge,deploy?(earlyDeploy?reviewAt+3:reviewAt+100):null,deploy?800+pr:null);
   d.prepare('INSERT INTO hud_github_patch_applied_sources VALUES(?,?,?,?,?)').run(id,hash,merge,(sameBlob?'b':'d').repeat(40),earlyApplied?reviewAt:earlyDeploy?reviewAt+2:reviewAt+5);
  }
  return id;
 }
 add('1',alt,base-10000,{writer:true}); // merged/applied alone is not protected deployment
 add('2',bad,base,{request:'a',outcome:'source_proposal_invalid'});
 assert.deepEqual(await preferVerifiedSourceAuthorAfterRepeatedInvalid(f.DB,routes,NOW),routes);
 add('3',bad,base+100,{request:'a',outcome:'source_proposal_invalid'}); // same durable request
 assert.deepEqual(await preferVerifiedSourceAuthorAfterRepeatedInvalid(f.DB,routes,NOW),routes);
 add('4',bad,base+200,{request:'b',outcome:'source_proposal_invalid',authorMeter:false}); // unmetered no vote
 assert.deepEqual(await preferVerifiedSourceAuthorAfterRepeatedInvalid(f.DB,routes,NOW),routes);
 add('5',bad,base+300,{request:'c',outcome:'source_proposal_invalid'});
 assert.deepEqual(await preferVerifiedSourceAuthorAfterRepeatedInvalid(f.DB,routes,NOW),routes,'no proven protected alternate yet');
 add('6',alt,base+400,{deploy:true,reviewMeter:false});
 assert.deepEqual(await preferVerifiedSourceAuthorAfterRepeatedInvalid(f.DB,routes,NOW),routes,'unmetered review cannot prove alternate');
 add('a',alt,base+410,{deploy:true,scope:false});
 assert.deepEqual(await preferVerifiedSourceAuthorAfterRepeatedInvalid(f.DB,routes,NOW),routes,'missing exact source scope cannot count');
 add('b',alt,base+420,{deploy:true,earlyDeploy:true});
 assert.deepEqual(await preferVerifiedSourceAuthorAfterRepeatedInvalid(f.DB,routes,NOW),routes,'deployment before merge finish is not proof');
 add('c',alt,base+430,{deploy:true,sameBlob:true});
 assert.deepEqual(await preferVerifiedSourceAuthorAfterRepeatedInvalid(f.DB,routes,NOW),routes,'unchanged original source blob is not delivered improvement');
 add('d',alt,base+440,{deploy:true,knownBad:true});
 assert.deepEqual(await preferVerifiedSourceAuthorAfterRepeatedInvalid(f.DB,routes,NOW),routes,'known erroneous #1727 exact publication cannot qualify as alternate');
 add('f',alt,base+450,{deploy:true,earlyApplied:true});
 assert.deepEqual(await preferVerifiedSourceAuthorAfterRepeatedInvalid(f.DB,routes,NOW),routes,'source applied before actual writer completion cannot qualify');
 add('7',alt,base+500,{deploy:true});
 assert.deepEqual(await preferVerifiedSourceAuthorAfterRepeatedInvalid(f.DB,routes,NOW),[alt]);
 assert.deepEqual(await preferPatchRoute(f.DB,routes,NOW),[alt],'lower static code affinity can win on measured production quality');
 assert.deepEqual(await preferVerifiedSourceAuthorAfterRepeatedInvalid(f.DB,[bad],NOW),[bad],'never exclude sole eligible source author');
 assert.deepEqual(await preferVerifiedSourceAuthorAfterRepeatedInvalid(f.DB,[bad,unknown],NOW),[bad,unknown],'wrong bound actual model is not a verified alternate');
 assert.deepEqual(await preferVerifiedSourceAuthorAfterRepeatedInvalid(f.DB,[fresh,alt],NOW),[fresh,alt],'old connection cannot penalize rebound account');
 assert.deepEqual(await preferVerifiedSourceAuthorAfterRepeatedInvalid(f.DB,[bad,fresh,alt],NOW),[fresh,alt]);
 assert.deepEqual(await preferVerifiedSourceAuthorAfterRepeatedInvalid(f.DB,routes,NOW+3600001),routes,'definitive failure preference expires after one hour');
 add('e',bad,base+550,{deploy:true,knownBad:true});
 assert.deepEqual(await preferVerifiedSourceAuthorAfterRepeatedInvalid(f.DB,routes,NOW),[alt],'known erroneous exact publication cannot restore preference');
 const earlier=add('9',bad,base-1500,{deploy:true});
 d.prepare('UPDATE hud_github_native_releases SET deployed_at=? WHERE job_id=?').run(NOW-100,earlier);
 assert.deepEqual(await preferVerifiedSourceAuthorAfterRepeatedInvalid(f.DB,routes,NOW),[alt],'late deployment of old author output cannot erase more recent malformed author receipts');
 add('8',bad,base+600,{deploy:true}); // actual later authored independently reviewed protected deployed output
 assert.deepEqual(await preferVerifiedSourceAuthorAfterRepeatedInvalid(f.DB,routes,NOW),routes,'new verified deployed author output restores account');
 assert.deepEqual(await preferVerifiedSourceAuthorAfterRepeatedInvalid({prepare(){throw Error('unavailable');}},routes,NOW),routes,'no evidence no ranking');
 d.close();
});
