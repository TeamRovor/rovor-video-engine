import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {PROVIDERS,eligibility,requestFor,infer,claim,tick,validateJob,diagnosePending,readMistralMinuteLimits,rankProvidersForJob} from '../integrations/ghost-cloud/runtime.mjs';
import worker from '../integrations/ghost-cloud/worker.mjs';

const NOW=Date.now();
const cfg=(extra={})=>({enabled:true,model:'test-pinned-1',pool:'account-one',zero_cost:true,commercial_use:true,evidence_sha256:'a'.repeat(64),verified_at:NOW-1000,valid_until:NOW+3600000,canary_at:NOW-500,canary_sha256:'b'.repeat(64),requests_per_day:100,tokens_per_day:1000000,min_interval_ms:1,max_input_bytes:5000,max_output_tokens:512,roles:['Walter'],kinds:['research'],...extra});
const configFor=(p,extra={})=>cfg({pool:p,model:p==='openrouter'?'test/model:free':p==='huggingface'?'test/model:explicit-provider':p==='cloudflare-ai'?'@cf/meta/llama-3.1-8b-instruct':'test-pinned-1',...extra});
function database(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('../integrations/ghost-cloud/schema.sql',import.meta.url),'utf8'));
 const db={prepare(sql){let args=[];const stmt=sqlite.prepare(sql);const result={bind(...a){args=a;return result;},async first(){return stmt.get(...args)??null;},async all(){return {results:stmt.all(...args)};},async run(){const r=stmt.run(...args);return {meta:{changes:Number(r.changes)}};}};return result;}};
 return {db,sqlite};
}
function setup(config={groq:cfg()}){
 const {db,sqlite}=database();const env={DB:db,GHOST_FLEET_CONFIG:JSON.stringify(config),GHOST_READER_TOKEN:'r'.repeat(40),GHOST_WRITER_TOKEN:'w'.repeat(40),CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32)};
 for(const [,key] of Object.values(PROVIDERS))env[key]='secret-value-never-returned';
 return {env,db,sqlite};
}
const job=(id,extra={})=>({id,employee:'Walter',task_id:'canonical-task',kind:'research',title:'Review public implementation',prompt:'Compare these two public interfaces.',source_commit:'c'.repeat(40),data_class:'public_repository',...extra});
function enqueue(sqlite,j){validateJob(j);sqlite.prepare('INSERT INTO ghost_cloud_jobs VALUES(?,?,?,?,?,?,?,?,?)').run(j.id,j.employee,j.task_id,j.kind,j.title,j.prompt,Buffer.byteLength(j.prompt),j.source_commit,NOW);}
function enable(sqlite){sqlite.exec('UPDATE ghost_cloud_control SET enabled=1');}
const success=(model='test-pinned-1')=>new Response(JSON.stringify({model,choices:[{message:{content:'Concrete draft for independent human review.'},finish_reason:'stop'}],usage:{prompt_tokens:9,completion_tokens:8}}),{headers:{'Content-Type':'application/json'}});
const api=(env,path,method='GET',value,writer=false)=>worker.fetch(new Request('https://private.example'+path,{method,headers:{Authorization:'Bearer '+(writer?env.GHOST_WRITER_TOKEN:env.GHOST_READER_TOKEN),'Content-Type':'application/json'},body:value===undefined?undefined:JSON.stringify(value)}),env);

test('all nine configured providers get their own fixed HTTPS endpoint and secret',()=>{
 const {env}=setup();assert.equal(Object.keys(PROVIDERS).length,9);
 for(const p of Object.keys(PROVIDERS)){
  const c=configFor(p);assert.equal(eligibility(p,c,env,NOW),null);
  const [url,init]=requestFor(p,c,env,'public task');assert.ok(url.startsWith('https://'));assert.equal(init.redirect,'manual');assert.equal(init.method,'POST');
  const body=JSON.parse(init.body);assert.equal(body.model,c.model);assert.equal(body.max_tokens,512);assert.equal(body.stream,false);
  assert.equal(init.headers.Authorization,'Bearer '+env[PROVIDERS[p][1]]);
 }
 const body=JSON.parse(requestFor('openrouter',configFor('openrouter'),env,'public task')[1].body);
 assert.deepEqual(body.provider,{allow_fallbacks:false,require_parameters:true,max_price:{prompt:0,completion:0}});
});

test('eligibility rejects missing, expired, costly, unpinned or unverified routes',()=>{
 const {env}=setup();
 for(const change of [{enabled:false},{zero_cost:false},{commercial_use:false},{model:'auto'},{valid_until:NOW},{verified_at:NOW-86400001},{canary_at:null},{evidence_sha256:''},{requests_per_day:0},{max_output_tokens:2401},{roles:['Admin']},{kinds:['execute_command']}])assert.ok(eligibility('groq',cfg(change),env,NOW));
 assert.equal(eligibility('groq',cfg(),{...env,GROQ_API_KEY:''},NOW),'missing_secret');
 assert.equal(eligibility('cloudflare-ai',configFor('cloudflare-ai'),{...env,CLOUDFLARE_ACCOUNT_ID:'bad'},NOW),'missing_account');
 assert.equal(eligibility('openrouter',cfg(),env,NOW),'paid_route_denied');
 assert.equal(eligibility('huggingface',cfg(),env,NOW),'unpinned_upstream');
});

test('STOP defaults to disabled, so queued jobs cause zero inference',async()=>{
 const {env,sqlite}=setup();enqueue(sqlite,job('stop-default'));let called=0;
 assert.deepEqual(await tick(env,async()=>{called++;return success();},NOW),{enabled:false,dispatched:0});assert.equal(called,0);
});

test('STOP or expired eligibility during claimed prompt lookup prevents transport and retains claim',async(t)=>{
 let wall=NOW;
 t.mock.method(Date,'now',()=>wall);
 for(const mode of ['stop','expiry']){
  wall=NOW;
  const {env,sqlite,db}=setup({groq:cfg({valid_until:NOW+100})});
  enable(sqlite);enqueue(sqlite,job('late-'+mode));
  env.DB={prepare(sql){
   const stmt=db.prepare(sql);
   if(sql==='SELECT prompt FROM ghost_cloud_jobs WHERE id=?'){
    const first=stmt.first;
    stmt.first=async()=>{
     const row=await first();
     if(mode==='stop')sqlite.exec('UPDATE ghost_cloud_control SET enabled=0');
     else wall=NOW+100;
     return row;
    };
   }
   return stmt;
  }};
  let calls=0;
  const result=await tick(env,async()=>{calls++;return success();},NOW);
  assert.equal(calls,0,mode);
  assert.equal(result.dispatched,0,mode);
  const receipt=sqlite.prepare('SELECT status,error_code,finished_at FROM ghost_cloud_attempts').get();
  assert.equal(receipt.status,'failed');
  assert.equal(receipt.error_code,mode==='stop'?'stopped_before_request':'eligibility_expired');
  assert.equal(receipt.finished_at,wall);
  enable(sqlite);
  env.GHOST_FLEET_CONFIG=JSON.stringify({groq:cfg()});
  assert.equal((await tick(env,async()=>{calls++;return success();},NOW+101)).dispatched,0);
  assert.equal(calls,0);
  assert.equal(sqlite.prepare('SELECT count(*) n FROM ghost_cloud_attempts').get().n,1);
 }
});

test('all nine cloud routes invoke the mocked transport and retain distinct returned receipts',async()=>{
 const configs=Object.fromEntries(Object.keys(PROVIDERS).map(p=>[p,configFor(p)]));const {env,sqlite}=setup(configs);enable(sqlite);
 for(let i=0;i<9;i++)enqueue(sqlite,job('fleet-'+i));const seen=[];
 const result=await tick(env,async(url,init)=>{seen.push(url);return success(JSON.parse(init.body).model);},NOW);
 assert.equal(result.dispatched,9);assert.equal(new Set(seen).size,9);
 const rows=sqlite.prepare('SELECT * FROM ghost_cloud_attempts').all();assert.equal(rows.length,9);
 assert.equal(new Set(rows.map(r=>r.provider)).size,9);
 for(const r of rows){assert.equal(r.status,'needs_review');assert.equal(r.actual_model,configs[r.provider].model);assert.equal(r.tokens_input,9);assert.equal(r.human_review,'not_recorded');}
});

test('overlapping claims cannot execute one job twice or overlap a shared account',async()=>{
 const {db,sqlite}=setup();enable(sqlite);enqueue(sqlite,job('once'));enqueue(sqlite,job('later'));
 const rows=await Promise.all([claim(db,'groq',cfg(),NOW),claim(db,'mistral',cfg(),NOW)]);
 assert.equal(rows.filter(Boolean).length,1);assert.equal(sqlite.prepare('SELECT count(*) n FROM ghost_cloud_attempts').get().n,1);
});

test('rolling shared request and token reservations stop dispatch before limits',async()=>{
 for(const policy of [{requests_per_day:1},{tokens_per_day:1000}]){
  const c=cfg(policy),{env,sqlite}=setup({groq:c});enable(sqlite);enqueue(sqlite,job('budget-one'));enqueue(sqlite,job('budget-two'));
  const a=await tick(env,async()=>success(),NOW);assert.equal(a.dispatched,1);
  const b=await tick(env,async()=>{throw Error('must not call');},NOW+2);assert.equal(b.dispatched,0);
 }
});

test('model receives only a proportional eligible public task',async()=>{
 const {env,sqlite}=setup();enable(sqlite);enqueue(sqlite,job('wrong-role',{employee:'Jesse'}));enqueue(sqlite,job('large',{prompt:'x'.repeat(5001)}));enqueue(sqlite,job('correct'));
 assert.equal((await tick(env,async(_url,init)=>{assert.equal(JSON.parse(init.body).messages[0].content,job('correct').prompt);return success();},NOW)).dispatched,1);
 assert.equal(sqlite.prepare('SELECT job_id FROM ghost_cloud_attempts').get().job_id,'correct');
});

test('a genuine Groq inference response updates the existing D1 account quota meter',async()=>{
 const {env,sqlite}=setup();sqlite.exec(readFileSync(
  new URL('../integrations/ghost-cloud/quota-observations.sql',import.meta.url),'utf8'));
 enable(sqlite);enqueue(sqlite,job('groq-rpd-inference'));
 let calls=0;
 const result=await tick(env,async()=>{
  calls++;
  return new Response(JSON.stringify({
   model:'test-pinned-1',
   choices:[{message:{content:'Real private review-ready result.'},finish_reason:'stop'}],
   usage:{prompt_tokens:15,completion_tokens:22}
  }),{headers:{
   'x-ratelimit-limit-requests':'1000',
   'x-ratelimit-remaining-requests':'973',
   'x-ratelimit-reset-requests':'2m59.56s'
  }});
 },NOW);
 assert.equal(result.dispatched,1);
 assert.equal(calls,1,'quota observation must not generate a second model call');
 const receipt=sqlite.prepare("SELECT status,actual_model,tokens_input FROM ghost_cloud_attempts WHERE job_id='groq-rpd-inference'").get();
 assert.equal(receipt.status,'needs_review');assert.equal(receipt.actual_model,'test-pinned-1');assert.equal(receipt.tokens_input,15);
 const row=sqlite.prepare('SELECT * FROM ghost_cloud_provider_quota WHERE provider=?').get('groq');
 assert.equal(row.used,27);assert.equal(row.quota_limit,1000);
 assert.equal(row.remaining,973);assert.equal(row.unit,'requests');
 assert.equal(row.source,'authenticated_groq_rpd_response_headers');
 assert(row.resets_at>=NOW+179560);
});

test('malformed quota or missing optional migration never erases an actual inference receipt',async()=>{
 for(const withMigration of [false,true]){
  const {env,sqlite}=setup();if(withMigration)sqlite.exec(readFileSync(
   new URL('../integrations/ghost-cloud/quota-observations.sql',import.meta.url),'utf8'));
  enable(sqlite);enqueue(sqlite,job('missing-rpd-'+withMigration));
  const reply=new Response(JSON.stringify({
   model:'test-pinned-1',
   choices:[{message:{content:'Completed valid draft'},finish_reason:'stop'}],
   usage:{prompt_tokens:2,completion_tokens:3}
  }),{headers:{
   'x-ratelimit-limit-requests':'1000',
   'x-ratelimit-remaining-requests':withMigration?'1001':'973',
   'x-ratelimit-reset-requests':'2m'
  }});
  const out=await tick(env,async()=>reply,NOW);
  assert.equal(out.dispatched,1);
  assert.equal(sqlite.prepare('SELECT status FROM ghost_cloud_attempts').get().status,'needs_review');
  if(withMigration)assert.equal(sqlite.prepare('SELECT count(*) n FROM ghost_cloud_provider_quota').get().n,0);
 }
});

test('a Groq 429 with authenticated quota headers persists the safe reset evidence',async()=>{
 const {env,sqlite}=setup();sqlite.exec(readFileSync(
  new URL('../integrations/ghost-cloud/quota-observations.sql',import.meta.url),'utf8'));
 enable(sqlite);enqueue(sqlite,job('groq-429-with-rpd'));
 const out=await tick(env,async()=>new Response('',{status:429,headers:{
  'Retry-After':'120','x-ratelimit-limit-requests':'1000',
  'x-ratelimit-remaining-requests':'0','x-ratelimit-reset-requests':'1h'
 }}),NOW);
 assert.equal(out.dispatched,1);
 assert.equal(sqlite.prepare('SELECT error_code FROM ghost_cloud_attempts').get().error_code,'rate_limited');
 const q=sqlite.prepare("SELECT used,remaining,quota_limit FROM ghost_cloud_provider_quota WHERE provider='groq'").get();
 assert.equal(q.used,1000);assert.equal(q.remaining,0);assert.equal(q.quota_limit,1000);
});

test('429 respects retry-after across new jobs in a shared pool',async()=>{
 const {env,sqlite}=setup();enable(sqlite);enqueue(sqlite,job('limited'));enqueue(sqlite,job('replacement'));
 await tick(env,async()=>new Response('private vendor error',{status:429,headers:{'Retry-After':'120'}}),NOW);
 assert.equal((await tick(env,async()=>{throw Error('not due');},NOW+1000)).dispatched,0);
 assert.equal((await tick(env,async()=>success(),NOW+121000)).dispatched,1);
 assert.equal(sqlite.prepare("SELECT error_code FROM ghost_cloud_attempts WHERE job_id='limited'").get().error_code,'rate_limited');
});

test('long numeric and date Retry-After deadlines are preserved',async()=>{
 const {env}=setup();
 const future=Math.floor((NOW+90000000)/1000)*1000;
 for(const [header,expected] of [['90000',NOW+90000000],[new Date(future).toUTCString(),future]]){
  const out=await infer('groq',cfg(),env,'public',async()=>new Response('',{status:429,headers:{'Retry-After':header}}),NOW);
  assert.equal(out.retry_after,expected);
 }
 for(const header of ['9'.repeat(400),'9007199254740991']){
  const out=await infer('groq',cfg(),env,'public',async()=>new Response('',{status:429,headers:{'Retry-After':header}}),NOW);
  assert.equal(out.retry_after,Number.MAX_SAFE_INTEGER);
 }
 for(const header of ['', 'invalid', '-12', '0']){
  const out=await infer('groq',cfg(),env,'public',async()=>new Response('',{status:429,headers:{'Retry-After':header}}),NOW);
  assert.equal(out.retry_after,NOW+60000);
 }
});

test('renewing eligibility cannot bypass a long shared-account cooldown',async()=>{
 const {env,db,sqlite}=setup();enable(sqlite);enqueue(sqlite,job('a-long-limit'));enqueue(sqlite,job('z-after-reset'));
 await tick(env,async()=>new Response('',{status:429,headers:{'Retry-After':'90000'}}),NOW);
 // The runtime advances its injected clock by elapsed wall time before claim.
 const {retry_after:reset,started_at,finished_at}=sqlite.prepare("SELECT retry_after,started_at,finished_at FROM ghost_cloud_attempts WHERE job_id='a-long-limit'").get();
 assert(reset>=started_at+90000000 && reset<=finished_at+90000000);
 const refreshed=cfg({verified_at:NOW+86400000,canary_at:NOW+86400001,valid_until:NOW+172800000});
 env.GHOST_FLEET_CONFIG=JSON.stringify({groq:refreshed,mistral:refreshed});
 assert.equal(eligibility('groq',refreshed,env,reset-1),null);
 assert.equal(await claim(db,'groq',refreshed,reset-1),null);
 assert.equal(await claim(db,'mistral',refreshed,reset-1),null);
 let calls=0;
 assert.equal((await tick(env,async()=>{calls++;return success();},reset)).dispatched,1);
 assert.equal(calls,1);
 assert.equal(sqlite.prepare("SELECT status FROM ghost_cloud_attempts WHERE job_id='z-after-reset'").get().status,'needs_review');
 assert.equal(sqlite.prepare("SELECT count(*) n FROM ghost_cloud_attempts WHERE job_id='a-long-limit'").get().n,1);
});

test('network uncertainty and stale running claims never replay their jobs',async()=>{
 const {env,db,sqlite}=setup();enable(sqlite);enqueue(sqlite,job('uncertain'));
 await tick(env,async()=>{throw Error('secret-containing transport failure');},NOW);
 assert.equal((await tick(env,async()=>{throw Error('replayed');},NOW+200000)).dispatched,0);
 assert.equal(sqlite.prepare('SELECT status,error_code FROM ghost_cloud_attempts').get().status,'uncertain');
 enqueue(sqlite,job('interrupted'));await claim(db,'groq',cfg(),NOW+200001);
 await tick(env,async()=>{throw Error('replayed');},NOW+400002);
 assert.equal(sqlite.prepare("SELECT error_code FROM ghost_cloud_attempts WHERE job_id='interrupted'").get().error_code,'interrupted_attempt');
});

test('blank, truncated, tool-call, oversized or malformed responses never count as work',async()=>{
 const {env}=setup();
 const replies=[{choices:[{message:{content:''},finish_reason:'stop'}]},{choices:[{message:{content:'partial'},finish_reason:'length'}]},{choices:[{message:{tool_calls:[{}]},finish_reason:'tool_calls'}]}, {choices:[{message:{content:'x'.repeat(32769)},finish_reason:'stop'}]}];
 for(const r of replies){const out=await infer('groq',cfg(),env,'public',async()=>Response.json(r),NOW);assert.equal(out.status,'failed');assert.equal(out.output,undefined);}
 for(const body of ['{', 'x'.repeat(131073)]){const out=await infer('groq',cfg(),env,'public',async()=>new Response(body),NOW);assert.equal(out.status,'uncertain');}
});

test('missing upstream model is failed rather than counted as review-ready work',async()=>{
 const {env}=setup();const out=await infer('groq',cfg(),env,'public',async()=>Response.json({choices:[{message:{content:'A concrete output.'},finish_reason:'stop'}]}),NOW);
 assert.equal(out.status,'failed');assert.equal(out.error_code,'upstream_model_unverified');
 assert.equal(out.actual_model,null);assert.equal(out.tokens_input,null);assert.equal(out.tokens_output,null);
 assert.equal(out.output,undefined);
});

test('job boundary rejects private classification, arbitrary operations and additional fields',()=>{
 for(const change of [{data_class:'client_private'},{kind:'shell'},{id:'../private'},{prompt:'x'.repeat(14501)},{prompt:' '},{source_commit:'main'},{approved:true}])assert.throws(()=>validateJob(job('invalid',change)));
});

test('reader/writer separation, STOP control and immutable enqueue',async()=>{
 const {env,sqlite}=setup();assert.equal((await worker.fetch(new Request('https://private.example/api/ghost/status'),env)).status,401);
 assert.equal((await api(env,'/api/ghost/jobs','POST',job('new'))).status,401);
 assert.equal((await api(env,'/api/ghost/status','GET',undefined,true)).status,401);
 assert.equal((await api(env,'/api/ghost/jobs','POST',job('new'),true)).status,201);
 assert.equal((await api(env,'/api/ghost/jobs','POST',job('new'),true)).status,200);
 assert.equal((await api(env,'/api/ghost/jobs','POST',job('new',{prompt:'changed'}),true)).status,409);
 assert.equal((await api(env,'/api/ghost/control','POST',{enabled:true},true)).status,200);
 assert.equal(sqlite.prepare('SELECT enabled FROM ghost_cloud_control').get().enabled,1);
 assert.equal((await api({...env,GHOST_READER_TOKEN:env.GHOST_WRITER_TOKEN},'/api/ghost/status')).status,401);
});

test('HUD status exposes factual provider receipts without prompts, drafts or secrets',async()=>{
 const {env,sqlite}=setup();enable(sqlite);enqueue(sqlite,job('tracked'));await tick(env,async()=>success('test-pinned-1'),NOW);
 const response=await api(env,'/api/ghost/status'),text=await response.text(),data=JSON.parse(text);
 assert.equal(response.status,200);assert.equal(data.providers.length,9);assert.equal(data.attempts.length,1);assert.equal(data.attempts[0].tokens_input,9);
 assert.equal(data.providers.find(p=>p.provider==='groq').online_verified,true);
 assert.equal(data.providers.find(p=>p.provider==='groq').recent_inference_verified,true);
 assert(Number.isSafeInteger(data.providers.find(p=>p.provider==='groq').last_inference_at));
 for(const p of data.providers.filter(p=>p.provider!=='groq'))assert.equal(p.online_verified,false);
 for(const privateValue of [job('tracked').prompt,'Concrete draft for independent human review.','secret-value-never-returned',env.GHOST_READER_TOKEN])assert.ok(!text.includes(privateValue));
 assert.equal((await (await api(env,'/api/ghost/jobs/tracked')).json()).output,'Concrete draft for independent human review.');
});

test('all nine routes become recently verified only after successful durable replies',async()=>{
 const configs=Object.fromEntries(Object.keys(PROVIDERS).map(p=>[p,configFor(p)]));
 const {env,sqlite}=setup(configs);enable(sqlite);
 for(let i=0;i<9;i++)enqueue(sqlite,job('proof-'+i));
 const before=await (await api(env,'/api/ghost/status')).json();
 assert.equal(before.providers.filter(p=>p.online_verified).length,0);
 await tick(env,async(_url,init)=>success(JSON.parse(init.body).model),NOW);
 const after=await (await api(env,'/api/ghost/status')).json();
 assert.equal(after.providers.filter(p=>p.online_verified).length,9);
 assert.equal(after.providers.filter(p=>p.recent_inference_verified).length,9);
 assert.equal(after.providers.filter(p=>Number.isSafeInteger(p.last_inference_at)).length,9);
 sqlite.exec('UPDATE ghost_cloud_control SET enabled=0');
 const stopped=await (await api(env,'/api/ghost/status')).json();
 assert.equal(stopped.providers.filter(p=>p.online_verified).length,0);
 assert.equal(stopped.providers.filter(p=>p.recent_inference_verified).length,9,
  'STOP does not erase independently recorded successful replies');
});

test('failed, blank, stale or expired provider evidence never establishes route online',async()=>{
 const {env,sqlite}=setup();enable(sqlite);
 enqueue(sqlite,job('draft'));await tick(env,async()=>success('test-pinned-1'),NOW);
 const status=async()=>(await (await api(env,'/api/ghost/status')).json()).providers.find(p=>p.provider==='groq');
 assert.equal((await status()).online_verified,true);
 sqlite.prepare("UPDATE ghost_cloud_attempts SET finished_at=? WHERE job_id='draft'").run(Date.now()-3600001);
 assert.equal((await status()).online_verified,false);
 sqlite.prepare("UPDATE ghost_cloud_attempts SET finished_at=?,output='   ' WHERE job_id='draft'").run(Date.now());
 assert.equal((await status()).online_verified,false);
 sqlite.prepare("UPDATE ghost_cloud_attempts SET output='Valid earlier response.' WHERE job_id='draft'").run();
 env.GHOST_FLEET_CONFIG=JSON.stringify({groq:cfg({valid_until:NOW-1})});
 const expired=await status();
 assert.equal(expired.recent_inference_verified,true);
 assert.equal(expired.online_verified,false);
 assert.equal(expired.admission,'eligibility_expired');
});

test('owner-chat completion can prove a route without leaking prompts or drafts',async()=>{
 const {env,sqlite}=setup();enable(sqlite);
 sqlite.prepare(`INSERT INTO ghost_cloud_owner_chat
  (id,actor,provider,model,pool,started_at,finished_at,reserved_tokens,status,actual_model,output)
  VALUES ('proof-chat','owner','groq','test-pinned-1','account-one',?,?,50,'complete','test-pinned-1','Secret private answer')`)
  .run(NOW-1000,Date.now());
 sqlite.prepare('UPDATE ghost_cloud_owner_chat SET tokens_input=5,tokens_output=5 WHERE id=?').run('proof-chat');
 const res=await api(env,'/api/ghost/status'),raw=await res.text(),data=JSON.parse(raw);
 assert.equal(data.providers.find(p=>p.provider==='groq').online_verified,true);
 assert.equal(data.attempts.length,0);
 assert(!raw.includes('Secret private answer'));
 const missing=setup();enable(missing.sqlite);
 missing.sqlite.exec('DROP TABLE ghost_cloud_owner_chat');
 const snapshot=await (await api(missing.env,'/api/ghost/status')).json();
 assert.equal(snapshot.providers.length,9);
 assert.equal(snapshot.providers.filter(p=>p.online_verified).length,0);
});

test('wrong upstream response is permanently failed and never certifies or replays the route',async()=>{
 const {env,sqlite}=setup();enable(sqlite);enqueue(sqlite,job('wrong-upstream'));
 let calls=0;
 await tick(env,async()=>{calls++;return success('different-upstream-model');},NOW);
 const row=sqlite.prepare("SELECT status,error_code,actual_model,output FROM ghost_cloud_attempts WHERE job_id='wrong-upstream'").get();
 assert.equal(row.status,'failed');assert.equal(row.error_code,'upstream_model_mismatch');
 assert.equal(row.actual_model,'different-upstream-model');assert.equal(row.output,null);
 const status=async()=>(await (await api(env,'/api/ghost/status')).json()).providers.find(p=>p.provider==='groq');
 assert.equal((await status()).online_verified,false,'different upstream identity is not exact-model proof');
 assert.equal((await status()).last_inference_at,null);
 assert.equal((await tick(env,async()=>{calls++;throw Error('no replay');},NOW+2)).dispatched,0);
 assert.equal(calls,1);
 enqueue(sqlite,job('exact-upstream'));
 await tick(env,async()=>success('test-pinned-1'),NOW+4);
 assert.equal((await status()).online_verified,true,'a separate verified exact-model receipt can establish the route');
 env.GHOST_FLEET_CONFIG=JSON.stringify({groq:cfg({model:'newly-pinned-model'})});
 assert.equal((await status()).online_verified,false,'prior pinned model receipt cannot verify replacement');
});

test('missing token receipts and pre-attestation replies cannot verify a route',async()=>{
 const {env,sqlite}=setup();enable(sqlite);enqueue(sqlite,job('meter-missing'));
 await tick(env,async()=>success('test-pinned-1'),NOW);
 const status=async()=>(await (await api(env,'/api/ghost/status')).json()).providers.find(p=>p.provider==='groq');
 assert.equal((await status()).online_verified,true);
 sqlite.prepare('UPDATE ghost_cloud_attempts SET tokens_input=NULL WHERE job_id=?').run('meter-missing');
 assert.equal((await status()).online_verified,false);
 sqlite.prepare('UPDATE ghost_cloud_attempts SET tokens_input=9,finished_at=? WHERE job_id=?')
  .run(NOW-750,'meter-missing');
 env.GHOST_FLEET_CONFIG=JSON.stringify({groq:cfg({verified_at:NOW-500,canary_at:NOW-400})});
 assert.equal((await status()).admission,'eligible');
 assert.equal((await status()).recent_inference_verified,false,
  'a reply before current attestation may not certify a newer approval');
});

test('conflicting shared pool policy is rejected before inference',async()=>{
 const {env,sqlite}=setup({groq:cfg(),mistral:cfg({requests_per_day:2})});enable(sqlite);enqueue(sqlite,job('conflict'));
 await assert.rejects(tick(env,async()=>{throw Error('must not dispatch');},NOW),/conflicting_pool_limits/);
});

test('three failed attempts pause that pool while another provider takes fresh work',async()=>{
 const {env,sqlite}=setup({groq:cfg()});enable(sqlite);
 for(let i=0;i<5;i++)enqueue(sqlite,job('circuit-'+i));
 for(let i=0;i<3;i++)assert.equal((await tick(env,async()=>new Response('error',{status:503}),NOW+i*200)).dispatched,1);
 assert.equal((await tick(env,async()=>{throw Error('circuit not open');},NOW+1000)).dispatched,0);
 env.GHOST_FLEET_CONFIG=JSON.stringify({groq:cfg(),mistral:cfg({pool:'other-account'})});
 assert.equal((await tick(env,async()=>success(),NOW+1200)).dispatched,1);
 assert.equal(sqlite.prepare("SELECT count(*) n FROM ghost_cloud_attempts WHERE provider='groq'").get().n,3);
});

test('STOP during a fleet tick prevents subsequent provider calls',async()=>{
 const {env,sqlite}=setup({groq:cfg(),mistral:cfg({pool:'other-account'})});enable(sqlite);
 enqueue(sqlite,job('stop-first'));enqueue(sqlite,job('stop-second'));let requests=0;
 await tick(env,async()=>{requests++;sqlite.exec('UPDATE ghost_cloud_control SET enabled=0');return success();},NOW);
 assert.equal(requests,1);assert.equal(sqlite.prepare('SELECT count(*) n FROM ghost_cloud_attempts').get().n,1);
});

test('simultaneous scheduled ticks share the durable account lock',async()=>{
 const {env,sqlite}=setup();enable(sqlite);enqueue(sqlite,job('concurrent-first'));enqueue(sqlite,job('concurrent-second'));let requests=0;
 const fetcher=async()=>{requests++;await Promise.resolve();return success();};
 await Promise.all([tick(env,fetcher,NOW),tick(env,fetcher,NOW)]);assert.equal(requests,1);
});

test('global rolling-day emergency ceiling prevents a 145th claim',async()=>{
 const {db,sqlite}=setup();enable(sqlite);enqueue(sqlite,job('global-limit'));
 const insert=sqlite.prepare("INSERT INTO ghost_cloud_attempts(id,job_id,provider,model,pool,started_at,reserved_tokens,status) VALUES(?,?,?,?,?,?,?,'needs_review')");
 for(let i=0;i<144;i++){enqueue(sqlite,job('old-'+i));insert.run('id-'+i,'old-'+i,'other','other','other',NOW-1000,1);}
 assert.equal(await claim(db,'groq',cfg(),NOW),null);
});


test('reports exact read-only no-dispatch blockers without replay or private fields',async()=>{
 // A scheduled wakeup with no compatible job must not masquerade as work.
 const none=setup();enable(none.sqlite);
 const empty=await tick(none.env,async()=>{throw Error('unexpected inference');},NOW);
 assert.equal(empty.dispatched,0);
 assert.equal(empty.blocked.groq.reason,'no_matching_unattempted_job');

 const roles=setup();enable(roles.sqlite);
 enqueue(roles.sqlite,job('not-walter',{employee:'Saul'}));
 const mismatch=await tick(roles.env,async()=>{throw Error('unexpected inference');},NOW);
 assert.equal(mismatch.blocked.groq.reason,'no_matching_unattempted_job');
 assert.equal(roles.sqlite.prepare('SELECT COUNT(*) n FROM ghost_cloud_attempts').get().n,0);

 const wait=setup({groq:cfg({min_interval_ms:60000})});enable(wait.sqlite);
 enqueue(wait.sqlite,job('interval-first'));enqueue(wait.sqlite,job('interval-second'));
 assert.equal((await tick(wait.env,async()=>success(),NOW)).dispatched,1);
 const waiting=await tick(wait.env,async()=>{throw Error('cooldown must not infer');},NOW+1);
 const actualStarted=wait.sqlite.prepare("SELECT started_at FROM ghost_cloud_attempts WHERE job_id='interval-first'").get().started_at;
 assert.deepEqual(waiting.blocked.groq,{reason:'account_minimum_interval',next_eligible_at:actualStarted+60000});
 assert.equal(wait.sqlite.prepare('SELECT COUNT(*) n FROM ghost_cloud_attempts').get().n,1);

 const requests=setup({groq:cfg({requests_per_day:1})});enable(requests.sqlite);
 enqueue(requests.sqlite,job('request-first'));enqueue(requests.sqlite,job('request-second'));
 assert.equal((await tick(requests.env,async()=>success(),NOW)).dispatched,1);
 assert.equal((await tick(requests.env,async()=>{throw Error('request cap');},NOW+2)).blocked.groq.reason,'account_request_cap');

 const budget=setup({groq:cfg({tokens_per_day:1000})});enable(budget.sqlite);
 enqueue(budget.sqlite,job('tokens-first'));enqueue(budget.sqlite,job('tokens-second'));
 assert.equal((await tick(budget.env,async()=>success(),NOW)).dispatched,1);
 assert.equal((await tick(budget.env,async()=>{throw Error('token cap');},NOW+2)).blocked.groq.reason,'account_reserved_token_cap');

 const limited=setup();enable(limited.sqlite);
 enqueue(limited.sqlite,job('retry-first'));enqueue(limited.sqlite,job('retry-second'));
 assert.equal((await tick(limited.env,async()=>new Response('',{status:429,headers:{'Retry-After':'120'}}),NOW)).dispatched,1);
 const cooldown=await tick(limited.env,async()=>{throw Error('retry-after');},NOW+1000);
 assert.equal(cooldown.blocked.groq.reason,'account_retry_after');
 assert.ok(cooldown.blocked.groq.next_eligible_at>=NOW+120000);
 assert.ok(cooldown.blocked.groq.next_eligible_at<=NOW+121000);
 assert.ok(!JSON.stringify(cooldown.blocked).includes('secret-value-never-returned'));

 const circuit=setup();enable(circuit.sqlite);
 for(let i=0;i<4;i++)enqueue(circuit.sqlite,job('failure-'+i));
 for(let i=0;i<3;i++)assert.equal((await tick(circuit.env,async()=>new Response('fail',{status:503}),NOW+i*200)).dispatched,1);
 const tripped=await tick(circuit.env,async()=>{throw Error('circuit');},NOW+1000);
 assert.equal(tripped.blocked.groq.reason,'failure_circuit_requires_review');
 assert.equal(circuit.sqlite.prepare('SELECT COUNT(*) n FROM ghost_cloud_attempts').get().n,3);
});


test('read-only claim gate snapshot distinguishes STOP, eligible and accounted cap',async()=>{
 const {env,sqlite}=setup({groq:cfg({requests_per_day:1})});
 enqueue(sqlite,job('gate-job-one'));enqueue(sqlite,job('gate-job-two'));
 const paused=await diagnosePending(env,NOW);
 assert.equal(paused.source,'read_only_cloud_claim_gates');
 assert.equal(paused.providers.length,9);
 assert.deepEqual(paused.providers.find(x=>x.provider==='groq'),{provider:'groq',state:'paused',reason:'global_stop'});
 assert.equal(paused.providers.find(x=>x.provider==='gemini').reason,'not_configured');
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM ghost_cloud_attempts').get().n,0);
 enable(sqlite);
 const open=await diagnosePending(env,NOW);
 assert.deepEqual(open.providers.find(x=>x.provider==='groq'),
   {provider:'groq',state:'claim_conditions_met_unverified',reason:'claim_conditions_met_unverified'});
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM ghost_cloud_attempts').get().n,0);
 await tick(env,async()=>success(),NOW);
 const capped=await diagnosePending(env,NOW+1);
 assert.equal(capped.providers.find(x=>x.provider==='groq').reason,'account_request_cap');
 const copy=JSON.stringify(capped);
 assert.ok(!copy.includes('Compare these two public interfaces.'));
 assert.ok(!copy.includes('secret-value-never-returned'));
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM ghost_cloud_attempts').get().n,1);
});

test('Mistral paired minute response headers are exact, model-scoped and have no fabricated reset',()=>{
 const headers=new Headers({
  'x-ratelimit-limit-tokens-minute':'625000',
  'x-ratelimit-remaining-tokens-minute':'624550',
  'x-ratelimit-limit-req-minute':'120',
  'x-ratelimit-remaining-req-minute':'117',
  'x-ratelimit-remaining':'999999'
 });
 const out=readMistralMinuteLimits(headers,'codestral-2508',NOW);
 assert.deepEqual(out,[
  {model:'codestral-2508',unit:'tokens',limit:625000,used:450,remaining:624550,
   observed_at:NOW,resets_at:null,source:'authenticated_mistral_inference_minute_headers',scope:'model_on_provider_account'},
  {model:'codestral-2508',unit:'requests',limit:120,used:3,remaining:117,
   observed_at:NOW,resets_at:null,source:'authenticated_mistral_inference_minute_headers',scope:'model_on_provider_account'}
 ]);
 assert.equal(JSON.stringify(out).includes('999999'),false);
 assert.equal(readMistralMinuteLimits(headers,'devstral-latest',NaN).length,0);
 assert.equal(readMistralMinuteLimits(headers,'<script>',NOW).length,0);
});
test('Mistral malformed/partial headers never fabricate measured usage',()=>{
 const base={'x-ratelimit-limit-req-minute':'120','x-ratelimit-remaining-req-minute':'117'};
 for(const modified of [
  {'x-ratelimit-limit-req-minute':'n/a'},
  {'x-ratelimit-remaining-req-minute':'121'},
  {'x-ratelimit-limit-req-minute':'0'},
  {'x-ratelimit-remaining-req-minute':'-3'},
  {'x-ratelimit-remaining-req-minute':'1.5'},
  {'x-ratelimit-limit-req-minute':'99999999999999999'},
  {'x-ratelimit-remaining-req-minute':null}
 ]){
  const head=new Headers({...base,...modified});
  assert.deepEqual(readMistralMinuteLimits(head,'codestral-2508',NOW),[]);
 }
 assert.deepEqual(readMistralMinuteLimits(new Headers({'x-ratelimit-remaining':'95'}),'codestral-2508',NOW),[]);
});
test('only an eligible exact-model Mistral response yields minute allowance; no extra calls',async()=>{
 const {env}=setup({mistral:configFor('mistral',{model:'codestral-2508'})});
 let calls=0;
 const get=async(_url,opts)=>{
  calls++;assert.equal(JSON.parse(opts.body).model,'codestral-2508');
  return new Response(JSON.stringify({model:'codestral-2508',choices:[{message:{content:'Review-ready content'},finish_reason:'stop'}],usage:{prompt_tokens:12,completion_tokens:18}}),
   {headers:{'x-ratelimit-limit-tokens-minute':'625000','x-ratelimit-remaining-tokens-minute':'624950',
      'x-ratelimit-limit-req-minute':'125','x-ratelimit-remaining-req-minute':'124'}});
 };
 const result=await infer('mistral',configFor('mistral',{model:'codestral-2508'}),env,'public prompt',get,NOW);
 assert.equal(calls,1);
 assert.equal(result.status,'needs_review');
 assert.equal(result.rate_limit_observations.length,2);
 const mismatched=await infer('mistral',configFor('mistral',{model:'codestral-2508'}),env,'public prompt',
  async()=>new Response(JSON.stringify({model:'different-model',choices:[{message:{content:'Review-ready content'},finish_reason:'stop'}],usage:{prompt_tokens:10,completion_tokens:5}}),
   {headers:{'x-ratelimit-limit-req-minute':'125','x-ratelimit-remaining-req-minute':'124'}}),NOW);
 assert.equal(Object.hasOwn(mismatched,'rate_limit_observations'),false);
 const failed=await infer('mistral',configFor('mistral',{model:'codestral-2508'}),env,'public prompt',
  async()=>new Response('rate limit',{status:429,headers:{'x-ratelimit-limit-req-minute':'125','x-ratelimit-remaining-req-minute':'124'}}),NOW);
 assert.equal(Object.hasOwn(failed,'rate_limit_observations'),false);
});
test('Mistral inference persists only to its optional forward-only table and never replays',async()=>{
 const {env,sqlite}=setup({mistral:configFor('mistral',{model:'codestral-2508'})});
 sqlite.exec(readFileSync(new URL('../integrations/ghost-cloud/mistral-minute-quota.sql',import.meta.url),'utf8'));
 enable(sqlite);enqueue(sqlite,job('mistral-minute-record'));
 let calls=0;
 const result=await tick(env,async()=>{calls++;return new Response(JSON.stringify({
  model:'codestral-2508',choices:[{message:{content:'Private draft for review'},finish_reason:'stop'}],
  usage:{prompt_tokens:12,completion_tokens:18}
 }),{headers:{'x-ratelimit-limit-tokens-minute':'625000','x-ratelimit-remaining-tokens-minute':'624950',
             'x-ratelimit-limit-req-minute':'125','x-ratelimit-remaining-req-minute':'124'}});},NOW);
 assert.equal(result.dispatched,1);assert.equal(calls,1);
 const rows=sqlite.prepare('SELECT model,unit,used,quota_limit,remaining,source FROM ghost_cloud_mistral_minute_quota ORDER BY unit').all();
 assert.equal(rows.length,2);
 assert.deepEqual(rows.map(r=>r.unit),['requests','tokens']);
 assert.equal(rows.find(r=>r.unit==='tokens').used,50);
 assert.equal(rows.find(r=>r.unit==='requests').remaining,124);
 assert.equal(rows[0].model,'codestral-2508');
 const before=sqlite.prepare("SELECT status FROM ghost_cloud_attempts WHERE job_id='mistral-minute-record'").get();
 assert.equal(before.status,'needs_review');
 const again=await tick(env,async()=>{throw Error('must not retry');},NOW+3);
 assert.equal(again.dispatched,0);
});
test('missing optional Mistral rate table does not erase immutable private receipt',async()=>{
 const {env,sqlite}=setup({mistral:configFor('mistral',{model:'codestral-2508'})});
 enable(sqlite);enqueue(sqlite,job('mistral-no-schema'));
 const result=await tick(env,async()=>new Response(JSON.stringify({
  model:'codestral-2508',choices:[{message:{content:'Private draft for review'},finish_reason:'stop'}],
  usage:{prompt_tokens:12,completion_tokens:18}
 }),{headers:{'x-ratelimit-limit-req-minute':'125','x-ratelimit-remaining-req-minute':'124'}}),NOW);
 assert.equal(result.dispatched,1);
 assert.equal(sqlite.prepare("SELECT status FROM ghost_cloud_attempts WHERE job_id='mistral-no-schema'").get().status,'needs_review');
});

test('task-first provider affinity prefers Gemini planning and Mistral coding over fixed provider order',async()=>{
 const c={
  groq:configFor('groq',{kinds:['research','plan','code_review']}),
  gemini:configFor('gemini',{kinds:['research','plan','code_review']}),
  mistral:configFor('mistral',{kinds:['research','plan','code_review']})
 };
 const {env,sqlite}=setup(c);enable(sqlite);
 enqueue(sqlite,job('a-planning',{kind:'plan'}));
 enqueue(sqlite,job('b-coding',{kind:'code_review'}));
 const calls=[];
 const out=await tick(env,async(url)=>{calls.push(url);return success();},NOW);
 assert.equal(out.dispatched,2);
 const rows=sqlite.prepare('SELECT job_id,provider FROM ghost_cloud_attempts ORDER BY job_id').all();
 assert.deepEqual(rows.map(x=>[x.job_id,x.provider]),[['a-planning','gemini'],['b-coding','mistral']]);
 assert.match(calls[0],/generativelanguage\.googleapis\.com/);
 assert.match(calls[1],/api\.mistral\.ai/);
});
test('trusted per-model priority overrides defaults, but expiry and role constraints still dominate',()=>{
 const c={gemini:configFor('gemini',{routing_priority:{research:5}}),
  groq:configFor('groq',{routing_priority:{research:100}}),
  mistral:configFor('mistral',{routing_priority:{research:100},valid_until:NOW})};
 const {env}=setup(c);
 const candidate={employee:'Walter',kind:'research',input_bytes:100};
 assert.deepEqual(rankProvidersForJob(candidate,c,env,NOW),['groq','gemini']);
 assert.deepEqual(rankProvidersForJob({...candidate,employee:'Gus'},c,env,NOW),[]);
 assert.equal(eligibility('groq',cfg({routing_priority:{research:101}}),env,NOW),'invalid_routing_priority');
 assert.equal(eligibility('groq',cfg({routing_priority:{shell:100}}),env,NOW),'invalid_routing_priority');
});
test('pre-claim blocked preferred provider allows eligible fallback; a claimed failure never replays',async()=>{
 const c={gemini:configFor('gemini',{requests_per_day:1}),groq:configFor('groq')};
 const {env,sqlite}=setup(c);enable(sqlite);
 enqueue(sqlite,job('a-first'));
 const seen=[];
 await tick(env,async(url)=>{seen.push(url);return success();},NOW);
 enqueue(sqlite,job('b-next'));
 const result=await tick(env,async(url)=>{seen.push(url);return new Response('',{status:503});},NOW+200);
 assert.equal(result.dispatched,1);
 assert.match(seen[0],/generativelanguage\.googleapis\.com/);
 assert.match(seen[1],/api\.groq\.com/);
 assert.equal(sqlite.prepare("SELECT provider FROM ghost_cloud_attempts WHERE job_id='b-next'").get().provider,'groq');
 assert.equal((await tick(env,async()=>{throw Error('no replay');},NOW+400)).dispatched,0);
});

test('catalog-only Gemini REST IDs and Cloudflare UUIDs never enter the inference executor',async()=>{
 const {env,sqlite}=setup();
 for(const [provider,model] of [
  ['gemini','models/gemini-2.5-flash'],
  ['cloudflare-ai','fe8904cf-e20e-4884-b829-ed7cec0a01cb'],
  ['cloudflare-ai','@cf/'],
 ]) {
  const chosen=configFor(provider,{model});
  assert.equal(eligibility(provider,chosen,env,NOW),'provider_model_id_mismatch');
  const {env:live,sqlite:db}=setup({[provider]:chosen});enable(db);
  enqueue(db,job('invalid-catalog-'+provider.replace(/[^a-z]+/g,'')+'-'+(model.startsWith('@cf/')?'empty':'record')));
  let sent=0;
  const response=await tick(live,async()=>{sent++;throw Error('not_called');},NOW);
  assert.equal(response.dispatched,0);
  assert.equal(sent,0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM ghost_cloud_attempts').get().n,0);
 }
 const gemini=configFor('gemini',{model:'gemini-2.5-flash'});
 const cloudflare=configFor('cloudflare-ai');
 assert.equal(eligibility('gemini',gemini,env,NOW),null);
 assert.equal(eligibility('cloudflare-ai',cloudflare,env,NOW),null);
 assert.equal(JSON.parse(requestFor('gemini',gemini,env,'hello')[1].body).model,'gemini-2.5-flash');
 assert.equal(JSON.parse(requestFor('cloudflare-ai',cloudflare,env,'hello')[1].body).model,'@cf/meta/llama-3.1-8b-instruct');
});

test('nine configured providers reject wrong or missing upstream model without saving drafts',async()=>{
 for(const provider of Object.keys(PROVIDERS)){
  const chosen=configFor(provider),{env,sqlite}=setup({[provider]:chosen});
  enable(sqlite);enqueue(sqlite,job('mismatch-'+provider.replace(/[^a-z]/g,'')));
  let sent=0;
  const call=await tick(env,async(_url,init)=>{
   sent++;assert.equal(JSON.parse(init.body).model,chosen.model);
   return success('unexpected-upstream-model');
  },NOW);
  assert.equal(call.dispatched,1);
  assert.equal(sent,1);
  const record=sqlite.prepare('SELECT status,error_code,actual_model,output FROM ghost_cloud_attempts').get();
  assert.equal(record.status,'failed',provider);
  assert.equal(record.error_code,'upstream_model_mismatch',provider);
  assert.equal(record.actual_model,'unexpected-upstream-model');
  assert.equal(record.output,null);
  const data=await (await api(env,'/api/ghost/status')).json();
  assert.equal(data.providers.find(p=>p.provider===provider).online_verified,false);
 }
});
