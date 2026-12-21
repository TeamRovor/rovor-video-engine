import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {PROVIDERS,tick} from '../integrations/ghost-cloud/runtime.mjs';
import {preflight,runCanary} from '../integrations/ghost-cloud/canary-preflight.mjs';

const NOW=Date.now();
const hash='a'.repeat(64);
const config=(provider='groq',more={})=>({
 enabled:true,model:provider==='openrouter'?'vendor/model:free':provider==='huggingface'?'vendor/model:pinned':provider==='cloudflare-ai'?'@cf/meta/llama-3.1-8b-instruct':'vendor-model-1',
 pool:'pool-'+provider,zero_cost:true,commercial_use:true,evidence_sha256:hash,
 verified_at:NOW-1000,valid_until:NOW+3600000,requests_per_day:9,tokens_per_day:10000,
 min_interval_ms:1000,max_input_bytes:500,max_output_tokens:64,roles:['Walter'],kinds:['checklist'],...more
});
const approval=(provider='groq',cfg=config(provider),more={})=>({
 execute_once:true,zero_spend_verified:true,commercial_terms_verified:true,quota_verified:true,
 provider,model:cfg.model,evidence_sha256:cfg.evidence_sha256,
 canary_id:'canary-'+provider+'-test',task_id:'walter-cloud-canary-preflight-20261025',
 source_commit:'c'.repeat(40),approved_at:NOW-1000,expires_at:NOW+60000,
 remaining_requests:9,remaining_tokens:10000,...more
});
function setup(enabled=true){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(readFileSync(new URL('../integrations/ghost-cloud/schema.sql',import.meta.url),'utf8'));
 if(enabled)sqlite.exec('UPDATE ghost_cloud_control SET enabled=1');
 const db={prepare(sql){const stmt=sqlite.prepare(sql);let args=[];
   const out={bind(...a){args=a;return out;},async first(){return stmt.get(...args)||null;},
    async run(){const x=stmt.run(...args);return {meta:{changes:Number(x.changes)}};},
    async all(){return {results:stmt.all(...args)};}};return out;}};
 const env={DB:db,CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32)};
 for(const [,key] of Object.values(PROVIDERS))env[key]='private-test-key-not-for-real-use';
 return {sqlite,env};
}
const success=(marker,model)=>Response.json({
 model,choices:[{message:{content:marker},finish_reason:'stop'}],
 usage:{prompt_tokens:17,completion_tokens:9}
});
const marker=a=>'ROVOR-CANARY-'+a.canary_id;

test('nine exact provider routes can each produce a bounded, private, quota-counted canary',async()=>{
 for(const provider of Object.keys(PROVIDERS)){
  const {sqlite,env}=setup(),cfg=config(provider),a=approval(provider,cfg);
  let called=0;
  const result=await runCanary({provider,cfg,env,approval:a,now:NOW,
   fetcher:async(url,opts)=>{
    called++;assert.match(url,/^https:\/\//);assert.equal(opts.redirect,'manual');
    assert.equal(JSON.parse(opts.body).model,cfg.model);
    assert.equal(JSON.parse(opts.body).max_tokens,64);
    assert.equal(JSON.parse(opts.body).messages[0].content,'Return exactly '+marker(a)+' and nothing else.');
    return success(marker(a),cfg.model);
   }});
  assert.equal(called,1,provider);assert.equal(result.status,'needs_review',provider);
  assert.equal(result.actual_model,cfg.model);assert.equal(result.tokens_input,17);
  assert.match(result.canary_sha256,/^[a-f0-9]{64}$/);assert.equal(result.human_review,'not_recorded');
  assert.equal(sqlite.prepare('SELECT count(*) n FROM ghost_cloud_attempts').get().n,1);
  const row=sqlite.prepare('SELECT status,output,model,actual_model,reserved_tokens FROM ghost_cloud_attempts').get();
  assert.equal(row.status,'needs_review');assert.equal(row.output,null);
  assert.equal(row.model,cfg.model);assert.equal(row.actual_model,cfg.model);assert.ok(row.reserved_tokens>0);
  assert.equal(JSON.stringify(result).includes(env[PROVIDERS[provider][1]]),false);
 }
});

test('no call without persistent enabled control or exact explicit private approval',async()=>{
 for(const [enabled,alter,expected] of [
  [false,{},'stopped'],[true,{execute_once:false},'operator_approval_missing'],
  [true,{zero_spend_verified:false},'operator_approval_missing'],
  [true,{quota_verified:false},'operator_approval_missing'],
  [true,{model:'different'},'operator_approval_missing'],
  [true,{evidence_sha256:'b'.repeat(64)},'operator_approval_missing'],
  [true,{expires_at:NOW-1},'operator_approval_missing'],
  [true,{remaining_requests:0},'quota_unverified'],
  [true,{remaining_tokens:10},'quota_unverified']
 ]){
  const {env,sqlite}=setup(enabled),cfg=config(),a=approval('groq',cfg,alter);
  const result=await runCanary({provider:'groq',cfg,env,approval:a,now:NOW,
    fetcher:async()=>{throw Error('should not call');}});
  assert.equal(result.reason,expected,JSON.stringify(alter));
  assert.equal(sqlite.prepare('SELECT count(*) n FROM ghost_cloud_attempts').get().n,0);
 }
});

test('paid, unpinned, expired, unsupported upstream and missing secrets fail closed',()=>{
 const {env}=setup();
 for(const [provider,cfg,expected] of [
  ['groq',config('groq',{zero_cost:false}),'eligibility_unverified'],
  ['groq',config('groq',{valid_until:NOW}),'eligibility_expired'],
  ['groq',config('groq',{model:'auto'}),'unpinned_model'],
  ['openrouter',config('openrouter',{model:'vendor/model'}),'paid_route_denied'],
  ['huggingface',config('huggingface',{model:'vendor/model'}),'unpinned_upstream'],
  ['groq',config('groq',{max_output_tokens:2401}),'invalid_limits'],
 ]){
  const a=approval(provider,cfg);
  assert.equal(preflight(provider,cfg,env,a,NOW),expected);
 }
 assert.equal(preflight('groq',config(),{...env,GROQ_API_KEY:''},approval(),NOW),'not_configured');
});

test('canary IDs are immutable and never replay even after success',async()=>{
 const {env,sqlite}=setup(),cfg=config(),a=approval();let calls=0;
 const options={provider:'groq',cfg,env,approval:a,now:NOW,
  fetcher:async()=>{calls++;return success(marker(a),cfg.model);}};
 assert.equal((await runCanary(options)).status,'needs_review');
 assert.equal((await runCanary(options)).reason,'canary_id_used');
 assert.equal(calls,1);
 assert.equal(sqlite.prepare('SELECT count(*) n FROM ghost_cloud_attempts').get().n,1);
});

test('overlapping same-account probes cannot both dispatch',async()=>{
 const {env,sqlite}=setup();
 const c1=config('groq',{pool:'same'}),c2=config('mistral',{pool:'same'});
 const a1=approval('groq',c1),a2=approval('mistral',c2);
 let release;const waiting=new Promise(resolve=>{release=resolve;});
 let started;const start=new Promise(resolve=>{started=resolve;});
 const one=runCanary({provider:'groq',cfg:c1,env,approval:a1,now:NOW,
  fetcher:async()=>{started();await waiting;return success(marker(a1),c1.model);}});
 await start;
 const two=await runCanary({provider:'mistral',cfg:c2,env,approval:a2,now:NOW,
  fetcher:async()=>{throw Error('shared pool overlap');}});
 assert.equal(two.reason,'shared_pool_or_stop_admission');
 release();assert.equal((await one).status,'needs_review');
 assert.equal(sqlite.prepare('SELECT count(*) n FROM ghost_cloud_attempts').get().n,1);
});

test('quota exhaustion blocks a new canary without a model request',async()=>{
 const {env,sqlite}=setup();
 const cfg=config('groq',{requests_per_day:1});
 const a=approval('groq',cfg);
 assert.equal((await runCanary({provider:'groq',cfg,env,approval:a,now:NOW,
  fetcher:async()=>success(marker(a),cfg.model)})).status,'needs_review');
 const b=approval('groq',cfg,{canary_id:'canary-groq-other'});
 const result=await runCanary({provider:'groq',cfg,env,approval:b,now:NOW+2000,
  fetcher:async()=>{throw Error('quota bypass');}});
 assert.equal(result.reason,'shared_pool_or_stop_admission');
 assert.equal(sqlite.prepare('SELECT count(*) n FROM ghost_cloud_attempts').get().n,1);
});

test('HTTP429, model mismatch and malformed responses are never canary-verified',async()=>{
 for(const [reply,expected] of [
  [new Response('secret response',{status:429}),'rate_limited'],
  [success(marker(approval()),'other-model'),'model_mismatch'],
  [Response.json({model:config().model,choices:[{message:{content:'almost'},finish_reason:'stop'}]}),'canary_mismatch'],
  [new Response('{bad'),'transport_or_response_failure'],
  [new Response('x'.repeat(33000)),'transport_or_response_failure']
 ]){
  const {env,sqlite}=setup(),cfg=config(),a=approval();
  const out=await runCanary({provider:'groq',cfg,env,approval:a,now:NOW,fetcher:async()=>reply});
  assert.notEqual(out.status,'needs_review');assert.equal(out.reason,expected);
  assert.equal(out.canary_sha256,null);
  assert.equal(sqlite.prepare('SELECT output FROM ghost_cloud_attempts').get().output,null);
 }
});

test('canary cannot turn a disabled fleet on or approve a model output',async()=>{
 const {env,sqlite}=setup(),cfg=config(),a=approval();
 const out=await runCanary({provider:'groq',cfg,env,approval:a,now:NOW,
  fetcher:async()=>success(marker(a),cfg.model)});
 assert.equal(out.status,'needs_review');
 assert.equal(sqlite.prepare('SELECT enabled FROM ghost_cloud_control WHERE id=1').get().enabled,1);
 assert.equal(sqlite.prepare('SELECT human_review FROM ghost_cloud_attempts').get().human_review,'not_recorded');
});

test('denied canary cannot become ordinary work after its one-time approval expires',async()=>{
 const {env,sqlite}=setup(),cfg=config(),first=approval();
 assert.equal((await runCanary({provider:'groq',cfg,env,approval:first,now:NOW,
  fetcher:async()=>success(marker(first),cfg.model)})).status,'needs_review');
 const deniedApproval=approval('groq',cfg,{canary_id:'canary-groq-denied-later'});
 const denied=await runCanary({provider:'groq',cfg,env,approval:deniedApproval,now:NOW+1,
  fetcher:async()=>{throw Error('pool spacing must deny probe');}});
 assert.equal(denied.reason,'shared_pool_or_stop_admission');
 assert.equal(sqlite.prepare('SELECT kind FROM ghost_cloud_jobs WHERE id=?').get(deniedApproval.canary_id).kind,'canary');
 env.GHOST_FLEET_CONFIG=JSON.stringify({groq:{...cfg,canary_at:NOW,canary_sha256:'b'.repeat(64)}});
 let calls=0;
 const result=await tick(env,async()=>{calls++;return success(marker(deniedApproval),cfg.model);},NOW+120000);
 assert.equal(result.dispatched,0);assert.equal(calls,0);
 assert.equal(sqlite.prepare('SELECT count(*) n FROM ghost_cloud_attempts WHERE job_id=?').get(deniedApproval.canary_id).n,0);
});

test('invalid Gemini REST and Cloudflare catalog IDs are denied before canary reservation or HTTPS',async()=>{
 for(const [provider,model] of [
  ['gemini','models/gemini-2.5-flash'],
  ['cloudflare-ai','fe8904cf-e20e-4884-b829-ed7cec0a01cb'],
  ['cloudflare-ai','@cf/'],
 ]) {
  const {env,sqlite}=setup(),cfg=config(provider,{model}),a=approval(provider,cfg);
  assert.equal(preflight(provider,cfg,env,a,NOW),'provider_model_id_mismatch');
  let sent=0;
  const result=await runCanary({provider,cfg,env,approval:a,now:NOW,
   fetcher:async()=>{sent++;throw Error('must not reach provider');}});
  assert.equal(result.status,'denied');
  assert.equal(result.reason,'provider_model_id_mismatch');
  assert.equal(sent,0);
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM ghost_cloud_jobs').get().n,0);
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM ghost_cloud_attempts').get().n,0);
 }
});

test('exact marker without positive provider usage is not verified, and canary ID remains consumed',async()=>{
 for(const usage of [
  undefined,{prompt_tokens:17},{completion_tokens:9},
  {prompt_tokens:0,completion_tokens:9},{prompt_tokens:17,completion_tokens:0},
  {prompt_tokens:-1,completion_tokens:9},{prompt_tokens:17,completion_tokens:'9'},
  {prompt_tokens:1.5,completion_tokens:9}
 ]) {
  const {sqlite,env}=setup(),cfg=config('groq'),a=approval('groq',cfg);
  let sent=0;
  const reply=()=>Response.json({model:cfg.model,
   choices:[{message:{content:marker(a)},finish_reason:'stop'}],...(usage?{usage}:{})});
  const first=await runCanary({provider:'groq',cfg,env,approval:a,now:NOW,
   fetcher:async()=>{sent++;return reply();}});
  assert.equal(first.status,'failed');
  assert.equal(first.reason,'usage_unverified');
  assert.equal(first.canary_sha256,null);
  assert.equal(first.canary_at,null);
  assert.equal(first.human_review,'not_recorded');
  const row=sqlite.prepare('SELECT status,error_code,output FROM ghost_cloud_attempts').get();
  assert.equal(row.status,'failed');assert.equal(row.error_code,'usage_unverified');
  assert.equal(row.output,null);
  const repeat=await runCanary({provider:'groq',cfg,env,approval:a,now:NOW+1,
   fetcher:async()=>{sent++;throw Error('must never repeat unverified canary');}});
  assert.equal(repeat.status,'denied');
  assert.equal(repeat.reason,'canary_id_used');
  assert.equal(sent,1);
 }
});

test('canary accepts an exact whitespace-padded marker only with positive usage',async()=>{
 const {env,sqlite}=setup(),cfg=config('openrouter'),a=approval('openrouter',cfg);
 const out=await runCanary({provider:'openrouter',cfg,env,approval:a,now:NOW,
  fetcher:async()=>success(' \n  '+marker(a)+'  \r\n',cfg.model)});
 assert.equal(out.status,'needs_review');
 assert.equal(out.actual_model,cfg.model);
 assert.equal(out.tokens_input,17);
 assert.equal(out.tokens_output,9);
 assert.match(out.canary_sha256,/^[a-f0-9]{64}$/);
 assert.equal(out.human_review,'not_recorded');
 assert.equal(sqlite.prepare('SELECT output FROM ghost_cloud_attempts').get().output,null);
});

test('whitespace tolerance rejects prose, markup, wrong markers and non-string content',async()=>{
 for(const transform of [m=>'Here is '+m,m=>'\x60'+m+'\x60',m=>m+' extra',m=>m.replace('CANARY','CANARX'),()=>null,()=>42]){
  const {env,sqlite}=setup(),cfg=config(),a=approval();
  const out=await runCanary({provider:'groq',cfg,env,approval:a,now:NOW,
   fetcher:async()=>success(transform(marker(a)),cfg.model)});
  assert.equal(out.status,'failed');
  assert.equal(out.reason,'canary_mismatch');
  assert.equal(out.canary_sha256,null);
  assert.equal(sqlite.prepare('SELECT output FROM ghost_cloud_attempts').get().output,null);
 }
});

test('whitespace-padded exact marker cannot bypass absent or zero token usage',async()=>{
 for(const usage of [undefined,{prompt_tokens:0,completion_tokens:9},{prompt_tokens:17,completion_tokens:0}]){
  const {env,sqlite}=setup(),cfg=config('openrouter'),a=approval('openrouter',cfg);
  const out=await runCanary({provider:'openrouter',cfg,env,approval:a,now:NOW,
   fetcher:async()=>Response.json({model:cfg.model,choices:[{message:{content:' '+marker(a)+'\n'},finish_reason:'stop'}],...(usage?{usage}:{})})});
  assert.equal(out.status,'failed');
  assert.equal(out.reason,'usage_unverified');
  assert.equal(out.canary_sha256,null);
  assert.equal(out.canary_at,null);
  assert.equal(out.human_review,'not_recorded');
  const row=sqlite.prepare('SELECT status,error_code,output FROM ghost_cloud_attempts').get();
  assert.equal(row.status,'failed');
  assert.equal(row.error_code,'usage_unverified');
  assert.equal(row.output,null);
 }
});

test('unconfirmed final D1 write cannot authorize a canary or replay its consumed ID',async()=>{
 for(const failure of ['IGNORE','ABORT']){
  const {env,sqlite}=setup(),cfg=config(),a=approval();
  const action=failure==='IGNORE'?'RAISE(IGNORE)':"RAISE(ABORT,'test write failure')";
  sqlite.exec(`CREATE TRIGGER block_terminal_receipt BEFORE UPDATE ON ghost_cloud_attempts
   WHEN OLD.status='running' BEGIN SELECT ${action}; END;`);
  let calls=0;
  const options={provider:'groq',cfg,env,approval:a,now:NOW,clock:()=>NOW,
   fetcher:async()=>{calls++;return success(marker(a),cfg.model);}};
  const first=await runCanary(options);
  assert.equal(first.status,'uncertain',failure);
  assert.equal(first.reason,'canary_receipt_unconfirmed');
  assert.equal(first.canary_sha256,null);
  assert.equal(first.canary_at,null);
  assert.equal(first.human_review,'not_recorded');
  assert.equal(sqlite.prepare('SELECT status FROM ghost_cloud_attempts').get().status,'running');
  const retry=await runCanary(options);
  assert.equal(retry.reason,'canary_id_used');
  assert.equal(calls,1);
 }
});

const dayMs=86400000;
async function limited(retryAfter,{received=NOW+3500,serverDate,body=null}={}){
 const {env,sqlite}=setup(),cfg=config('openrouter'),a=approval('openrouter',cfg);
 const headers=new Headers();
 if(retryAfter!==null)headers.set('Retry-After',retryAfter);
 if(serverDate!==undefined)headers.set('Date',serverDate);
 let sent=0;
 const result=await runCanary({provider:'openrouter',cfg,env,approval:a,now:NOW,clock:()=>received,
  fetcher:async()=>{sent++;return new Response(body,{status:429,headers});}});
 assert.equal(sent,1);
 assert.equal(result.status,'failed');
 assert.equal(result.reason,'rate_limited');
 assert.equal(result.canary_sha256,null);
 assert.equal(result.canary_at,null);
 const row=sqlite.prepare('SELECT retry_after,output FROM ghost_cloud_attempts WHERE job_id=?').get(a.canary_id);
 assert.equal(row.output,null);
 assert.equal(row.retry_after,result.pool_retry_after);
 return {env,sqlite,cfg,a,received,result};
}

test('429 delays start at observation, last beyond a day and cannot replay the original approval',async()=>{
 const {env,sqlite,cfg,a,received,result}=await limited('90000');
 const end=received+90000000;
 assert.equal(result.provider_retry_after,end);
 assert.equal(result.pool_retry_after,end);
 let calls=0;
 async function probe(at,canary_id,provider='openrouter'){
  const fresh=config(provider,{pool:cfg.pool,verified_at:at-1,valid_until:at+60000});
  const permit=approval(provider,fresh,{canary_id,approved_at:at-1,expires_at:at+60000});
  return runCanary({provider,cfg:fresh,env,approval:permit,now:at,clock:()=>at,
   fetcher:async()=>{calls++;return success(marker(permit),fresh.model);}});
 }
 const denied=await probe(end-1,'canary-groq-held','groq');
 assert.equal(denied.reason,'shared_pool_or_stop_admission');
 assert.equal(denied.pool_retry_after,end);
 assert.equal((await probe(end,a.canary_id)).reason,'canary_id_used');
 assert.equal(calls,0);
 sqlite.exec('UPDATE ghost_cloud_control SET enabled=0');
 assert.equal((await probe(end,'canary-openrouter-stopped')).reason,'stopped');
 sqlite.exec('UPDATE ghost_cloud_control SET enabled=1');
 assert.equal((await probe(end,'canary-openrouter-fresh')).status,'needs_review');
 assert.equal(calls,1);
 assert.equal(sqlite.prepare('SELECT retry_after FROM ghost_cloud_attempts WHERE job_id=?').get(a.canary_id).retry_after,end);
});

test('429 keeps the provider deadline separate from expiry of all prior eligibility',async()=>{
 const {received,result}=await limited('60');
 assert.equal(result.provider_retry_after,received+60000);
 assert.equal(result.pool_retry_after,received+dayMs);
 const httpDate=new Date(NOW+2*dayMs).toUTCString();
 const byDate=await limited(httpDate);
 assert.equal(byDate.result.pool_retry_after,Date.parse(httpDate));
 const serverDate=new Date(NOW-300000).toUTCString();
 const skew=await limited(httpDate,{serverDate});
 assert.equal(skew.result.pool_retry_after,skew.received+Date.parse(httpDate)-Date.parse(serverDate));
});

test('ambiguous 429s keep an indefinite operator hold, including after fresh quota evidence',async()=>{
 for(const raw of [null,'','0','-8','+2','7.5','1e5','0x12','90000, 100000','99999999999999999999',
   new Date(NOW-10000).toUTCString(),'Mon, 31 Feb 2099 00:00:00 GMT','2099-02-05']){
  const {env,cfg,result}=await limited(raw);
  assert.equal(result.provider_retry_after,null,String(raw));
  assert.equal(result.pool_retry_after,Number.MAX_SAFE_INTEGER);
  assert.equal(result.operator_review_required,true);
  const later=NOW+10*dayMs;
  const fresh={...cfg,verified_at:later,valid_until:later+60000};
  const permit=approval('openrouter',fresh,{canary_id:'canary-openrouter-another',approved_at:later,expires_at:later+60000});
  let calls=0;
  const held=await runCanary({provider:'openrouter',cfg:fresh,env,approval:permit,now:later,clock:()=>later,
   fetcher:async()=>{calls++;throw Error('pool should remain held');}});
  assert.equal(held.reason,'shared_pool_or_stop_admission');
  assert.equal(held.operator_review_required,true);
  assert.equal(held.pool_retry_after,Number.MAX_SAFE_INTEGER);
  assert.equal(calls,0);
 }
});

test('body cleanup cannot discard an observed 429 or substitute a shorter wait',async()=>{
 const body=new ReadableStream({cancel(){throw Error('cleanup failure');}});
 const {received,result}=await limited('100000',{body});
 assert.equal(result.pool_retry_after,received+100000000);
});

test('429 without a confirmed D1 update returns no deadline and leaves the claim blocked',async()=>{
 const {env,sqlite}=setup(),cfg=config(),a=approval();
 sqlite.exec("CREATE TRIGGER lost BEFORE UPDATE ON ghost_cloud_attempts BEGIN SELECT RAISE(IGNORE); END;");
 let sent=0;
 const opts={provider:'groq',cfg,env,approval:a,now:NOW,clock:()=>NOW,
  fetcher:async()=>{sent++;return new Response(null,{status:429,headers:{'Retry-After':'90000'}});}};
 const out=await runCanary(opts);
 assert.equal(out.reason,'canary_receipt_unconfirmed');
 assert.equal(out.pool_retry_after,undefined);
 assert.equal(out.provider_retry_after,undefined);
 assert.equal((await runCanary(opts)).reason,'canary_id_used');
 assert.equal(sqlite.prepare('SELECT status FROM ghost_cloud_attempts').get().status,'running');
 assert.equal(sent,1);
});

test('a failed hold readback cannot convert the atomic refusal to an attempt',async()=>{
 const {env,cfg,received}=await limited(null);
 const original=env.DB.prepare;
 env.DB.prepare=sql=>{
  if(sql.startsWith('SELECT MAX(retry_after)'))throw Error('readback unavailable');
  return original(sql);
 };
 let sent=0;
 const a=approval('openrouter',cfg,{canary_id:'canary-openrouter-new'});
 const out=await runCanary({provider:'openrouter',cfg,env,approval:a,now:received,clock:()=>received,
  fetcher:async()=>{sent++;throw Error('held');}});
 assert.deepEqual(out,{status:'denied',reason:'shared_pool_or_stop_admission',provider:'openrouter'});
 assert.equal(sent,0);
});
