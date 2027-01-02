import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {hostedRpcTimeout} from '../integrations/hud-cloud/railway-worker.mjs';
import {publicRepositoryPatchJobId,publicRepositoryPatchJobIdSql} from '../integrations/hud-cloud/public-campaign-scope.mjs';
import {KILO_ROUTE,kiloAuthorizeSqlFor,kiloAuthorizeArgs} from '../integrations/hud-cloud/hosted-kilo-free.mjs';
import {
 REQUESTY_ROUTE,REQUESTY_PROVIDER,REQUESTY_MODEL,REQUESTY_EVIDENCE,
 exactRequestyPriceCatalog,exactRequestyNativeDiscovery,requestyConnectionBinding,
 requestyProofMatches,requestyStaticPolicyAllowed,requestyCompletionReceipt,
 validRequestyResult,requestyPublicJob,requestyPublicPriceVerified,requestyPublicPriceEvidence,requestyAdmissionRecheckDelay,requestyAdmissionWindow,requestyReadOnlyRetry,requestyAuthorizeSqlFor,requestyAuthorizeArgs
} from '../integrations/hud-cloud/hosted-requesty-free.mjs';
test('exact Requesty controller zero-price proof has its own bounded deadline, not an inference retry',()=>{
 assert.equal(hostedRpcTimeout('/api/hud/private/requesty-bootstrap',{route:REQUESTY_ROUTE}),35000);
 assert.equal(hostedRpcTimeout('/api/hud/private/requesty-bootstrap',{route:'requesty/other'}),15000);
 assert.equal(hostedRpcTimeout('/api/hud/private/requesty-activate',{route:REQUESTY_ROUTE}),15000);
 assert.equal(hostedRpcTimeout('/api/hud/private/authorize',{route:REQUESTY_ROUTE}),15000);
 assert.equal(hostedRpcTimeout('/api/hud/private/result',{route:REQUESTY_ROUTE}),15000);
});
const ID='connection-a',NOW=1800000000000,JOB='gc-objective-'+'a'.repeat(40);
const marker='rqsty-AB****CDE=',sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),n=>n.toString(16).padStart(2,'0')).join('');
const price={id:REQUESTY_MODEL,api:'chat',input_price:0,output_price:0,pricing:[{prompt_tokens_threshold:0,input_price:0,cached_price:0,output_price:0}]};
const list=(...data)=>({object:'list',data});
const route={route:REQUESTY_ROUTE,provider:REQUESTY_PROVIDER,actual_model:REQUESTY_MODEL,connection_id:ID,workforce_only:true};
const policy={...route,hard_zero_cost:true,production_terms_verified:true,restricted_connection:true,no_fallback:true,account_prepaid_zero_no_payment_no_byok:true};
test('Requesty and Kilo source admission uses the pinned author index for exact author and independent review IDs',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  // The production source table has this exact job_id TEXT PRIMARY KEY.
  db.exec(`CREATE TABLE hud_github_patch_task_sources(job_id TEXT PRIMARY KEY);
   CREATE TABLE candidate_jobs(job_id TEXT PRIMARY KEY);
   CREATE TABLE hud_hosted_requesty_binding(id INTEGER PRIMARY KEY,connection_id TEXT,marker TEXT,verified_at INTEGER,activated_at INTEGER,key_id TEXT);
   CREATE TABLE hud_hosted_kilo_binding(id INTEGER PRIMARY KEY,connection_id TEXT,marker TEXT,verified_at INTEGER,activated_at INTEGER,key_id TEXT);
   CREATE TABLE hud_hosted_requesty_pause(provider TEXT PRIMARY KEY);
   CREATE TABLE hud_hosted_kilo_pause(provider TEXT PRIMARY KEY);`);
  const author='gc-patch-src-'+'a'.repeat(40),review='wr-'+author,missing='gc-patch-src-'+'b'.repeat(40),invalid=['GC-patch-src-'+'a'.repeat(40),'gc-patch-src-'+'A'.repeat(40),'gc-patch-src-'+'z'.repeat(40),author+'\0tail','gc-patch-src-'+'a'.repeat(39)+'é'];
  const pin=db.prepare('INSERT INTO hud_github_patch_task_sources(job_id) VALUES(?)'),candidate=db.prepare('INSERT INTO candidate_jobs(job_id) VALUES(?)');
  for(const id of [author,...invalid,'wr-'+missing])pin.run(id);
  // Keep a larger ledger than the single candidate set to expose a scan.
  db.exec('BEGIN');for(let i=0;i<2048;i++)pin.run('gc-patch-src-'+i.toString(16).padStart(40,'0'));db.exec('COMMIT');
  for(const id of [author,review,missing,'wr-'+missing,...invalid,...invalid.map(x=>'wr-'+x)])candidate.run(id);
  for(const expression of ['job_id','c.job_id']){
   const where=publicRepositoryPatchJobIdSql(expression);
   const rows=db.prepare('SELECT c.job_id FROM candidate_jobs c WHERE '+where+' ORDER BY c.job_id').all().map(r=>r.job_id);
   assert.deepEqual(rows,[author,review]);for(const id of rows)assert(publicRepositoryPatchJobId(id));
   const plan=db.prepare('EXPLAIN QUERY PLAN SELECT c.job_id FROM candidate_jobs c WHERE c.job_id=? AND '+where).all(review).map(r=>r.detail);
   assert(plan.some(s=>/sqlite_autoindex_hud_github_patch_task_sources_1.*FOR IN-OPERATOR/.test(s)),plan.join('\n'));
   assert(!plan.some(s=>/SCAN src|LIST SUBQUERY/.test(s)),plan.join('\n'));
   for(const provider of [{name:'requesty',route:REQUESTY_ROUTE,sql:requestyAuthorizeSqlFor,args:requestyAuthorizeArgs},{name:'kilo',route:KILO_ROUTE,sql:kiloAuthorizeSqlFor,args:kiloAuthorizeArgs}]){
    db.prepare('INSERT OR REPLACE INTO hud_hosted_'+provider.name+'_binding VALUES(1,?,?,?,?,?)').run(ID,'marker',NOW,NOW,'restricted-key');
    const p={route:provider.route,connection_id:ID,connection_key_marker_sha256:'marker',verified_at:NOW,key_id:'restricted-key'};
    const query=db.prepare('SELECT c.job_id FROM candidate_jobs c WHERE 1=1 '+provider.sql(expression)+' ORDER BY c.job_id');
    const bound=provider.args(p,NOW);assert.deepEqual(query.all(...bound).map(r=>r.job_id),[author,review]);
    const stale=provider.args(p,NOW+100000);assert.deepEqual(query.all(...stale),[]);
    db.prepare('INSERT INTO hud_hosted_'+provider.name+'_pause VALUES(?)').run(provider.name);assert.deepEqual(query.all(...bound),[]);
    db.prepare('DELETE FROM hud_hosted_'+provider.name+'_pause').run();
   }
  }
 }finally{db.close();}
});
const doc=()=>({id:'rqsty-cmpl-unique-a',object:'chat.completion',model:REQUESTY_MODEL,choices:[{message:{role:'assistant',content:'A completed public work product.'},finish_reason:'stop'}],usage:{prompt_tokens:20,completion_tokens:9,total_tokens:29,cost:0}});
const headers=()=>new Headers({'X-OmniRoute-Provider':REQUESTY_PROVIDER,'X-OmniRoute-Model':REQUESTY_MODEL,'X-OmniRoute-Response-Cost':'0.0000000000','X-OmniRoute-Cache':'MISS','X-OmniRoute-Cache-Hit':'false','X-OmniRoute-Fallback-Attempts':'0','X-OmniRoute-Request-Id':'request-a','X-OmniRoute-Tokens-In':'20','X-OmniRoute-Tokens-Out':'9'});
test('public raw catalog admits exactly one exact zero-priced row, restricted catalog has no other model',()=>{
 assert.equal(exactRequestyPriceCatalog(list(price,{id:'other-priced-model'})),true);
 assert.equal(exactRequestyPriceCatalog(list(price,{id:'other-priced-model'}),true),false);
 assert.equal(exactRequestyPriceCatalog(list(price),true),true);
 assert.equal(exactRequestyPriceCatalog(list(price,price)),false);
 for(const invalid of [{...price,output_price:0.000001},{...price,input_price:'0'},
   {...price,pricing:[{...price.pricing[0],cached_price:1e-9}]},
   {...price,pricing:[{...price.pricing[0]},{prompt_tokens_threshold:10000,input_price:0,output_price:1}]},
   {...price,pricing:[]},{...price,pricing:[{prompt_tokens_threshold:100,input_price:0,output_price:0}]},
   {...price,id:'gemma-4-31b-it'},{...price,free:false}])
  assert.equal(exactRequestyPriceCatalog(list(invalid)),false);
});
test('fresh exact native discovery is separate account scope, not cache or listed manual alias',()=>{
 const d={provider:REQUESTY_PROVIDER,connectionId:ID,source:'api',models:[{id:REQUESTY_MODEL}]};
 assert.equal(exactRequestyNativeDiscovery(d,ID),true);
 for(const bad of [{...d,source:'cache'},{...d,source:'local_catalog'},{...d,connectionId:'different'},
  {...d,models:[{id:REQUESTY_MODEL},{id:'other'}]},{...d,models:[{id:REQUESTY_MODEL,free:false}]},
  {...d,models:[{id:REQUESTY_MODEL,visibility:'hide'}]},{...d,degraded:true}])
  assert.equal(exactRequestyNativeDiscovery(bad,ID),false);
});
test('exact masked binding rejects plaintext, duplicate account, proxy and fallback overrides',async()=>{
 const expected={connection_id:ID,connection_key_marker_sha256:await sha(marker)};
 const c={id:ID,provider:REQUESTY_PROVIDER,isActive:true,authType:'apikey',apiKey:marker,
  providerSpecificData:{importFreeModelsOnly:true,validationModelId:REQUESTY_MODEL,extraApiKeys:[],customUserAgent:''}};
 const proxy={level:'direct',proxy:null};
 assert.deepEqual(await requestyConnectionBinding([c],expected,proxy),expected);
 for(const x of [{...c,apiKey:'a-private-secret-not-a-mask'},{...c,isActive:false},
  {...c,providerSpecificData:{...c.providerSpecificData,validationModelId:'other'}},
  {...c,providerSpecificData:{...c.providerSpecificData,customHeaders:{Authorization:'not-the-approved-key'}}}])
  assert.equal(await requestyConnectionBinding([x],expected,proxy),null);
 assert.equal(await requestyConnectionBinding([c,c],expected,proxy),null);
 assert.equal(await requestyConnectionBinding([c],expected,{level:'global',proxy:{}}),null);
});
test('static owner account attestation and fresh exact evidence cannot be replaced by route-name matching',()=>{
 assert.equal(requestyStaticPolicyAllowed(policy),true);
 assert.equal(requestyStaticPolicyAllowed({...policy,account_prepaid_zero_no_payment_no_byok:false}),false);
 assert.equal(requestyStaticPolicyAllowed({...policy,workforce_only:false}),false);
 const p={...policy,key_id:'singleton-key',connection_key_marker_sha256:'b'.repeat(64)};
 const proof={...route,connection_key_marker_sha256:p.connection_key_marker_sha256,observed_at:NOW,key_id:p.key_id,evidence:REQUESTY_EVIDENCE,raw_zero_pricing:true,exact_account_catalog:true};
 assert.equal(requestyProofMatches(p,proof,NOW),true);
 assert.equal(requestyProofMatches(p,{...proof,key_id:'other-key'},NOW),false);
 assert.equal(requestyProofMatches(p,{...proof,observed_at:NOW-91000},NOW),false);
 assert.equal(requestyProofMatches(p,{...proof,raw_zero_pricing:false},NOW),false);
 assert.equal(requestyProofMatches(p,{...proof,exact_account_catalog:false},NOW),false);
 assert.equal(requestyPublicJob(JOB),true);
 assert.equal(requestyPublicJob('gc-chat-task-123'),false);
 assert.equal(requestyPublicJob('wr-'+JOB),false);
});
test('explicit upstream cost, exact native receipt, positive tokens and deduplicable upstream ID required',async()=>{
 const r=await requestyCompletionReceipt(doc(),headers(),route,NOW);
 assert.equal(r?.provider,'requesty');assert.equal(r?.cost_usd,0);
 assert.equal(r?.request_id,'requesty-'+await sha(doc().id));
 assert.equal(validRequestyResult(r,JOB,ID,NOW-1000,NOW),true);
 assert.equal(validRequestyResult(r,'gc-chat-task-1',ID,NOW-1000,NOW),false);
 assert.equal(validRequestyResult(r,JOB,'other-connection',NOW-1000,NOW),false);
 const missing=doc();delete missing.usage.cost;
 for(const bad of [missing,{...doc(),model:'gemma-4-31b-it'},{...doc(),id:'synthetic-id'},
  {...doc(),usage:{...doc().usage,cost:0.0001}},{...doc(),usage:{...doc().usage,cost:'0'}},
  {...doc(),usage:{...doc().usage,prompt_tokens:0}},{...doc(),usage:{...doc().usage,total_tokens:0}},
  {...doc(),usage:{...doc().usage,estimated:true}},{...doc(),choices:[{...doc().choices[0],finish_reason:'length'}]}])
  assert.equal(await requestyCompletionReceipt(bad,headers(),route,NOW),null);
 for(const [k,v] of [['X-OmniRoute-Fallback-Attempts','1'],['X-OmniRoute-Cache','HIT'],
   ['X-OmniRoute-Provider','openrouter'],['X-OmniRoute-Model','gemma-4-31b-it'],['X-OmniRoute-Response-Cost','0.0010000000']]){
  const h=headers();h.set(k,v);assert.equal(await requestyCompletionReceipt(doc(),h,route,NOW),null);
 }
});
test('bounded price read is unauthenticated GET-only and fail closed',async()=>{
 let calls=0;
 const verified=await requestyPublicPriceVerified(async(url,options)=>{
  calls++;assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');
  assert.equal(options.headers.Authorization,undefined);assert.match(url,/^https:\/\/router\.requesty\.ai\/v1\/models$/);
  return new Response(JSON.stringify(list(price)));
 });
 assert.equal(verified,true);assert.equal(calls,1);
 assert.equal(await requestyPublicPriceVerified(async()=>new Response('',{status:429})),false);
});


test('optional Requesty admission uses the actual queue, not persistent catalog demand',()=>{
 const idle={enabled:true,stop_open:true,chat_demand:true,chat_waiting:false,work_demand:'idle'};
 assert.equal(requestyAdmissionWindow(idle),true);
 assert.equal(requestyAdmissionWindow({...idle,work_demand:'pending'}),true);
 for(const blocked of [{chat_waiting:true},{chat_waiting:null},{chat_waiting:undefined},{stop_open:false},{enabled:false},{work_demand:'reconcile'},{work_demand:undefined}])assert.equal(requestyAdmissionWindow({...idle,...blocked}),false);
});


test('Requesty read-only metadata retries one transport interruption but never retries a refusal or invalid response',async()=>{
 for(const error of [new DOMException('timeout','TimeoutError'),new DOMException('aborted','AbortError'),new TypeError('fetch failed')]){
  let reads=0;assert.deepEqual(await requestyReadOnlyRetry(async()=>{if(++reads===1)throw error;return {ok:true};}),{ok:true});assert.equal(reads,2);
  reads=0;await assert.rejects(requestyReadOnlyRetry(async()=>{reads++;throw error;}),e=>e===error);assert.equal(reads,2);
 }
 for(const error of [Error('native_read_429'),Error('native_read_403'),new SyntaxError('malformed'),new TypeError('not a transport error')]){
  let reads=0;await assert.rejects(requestyReadOnlyRetry(async()=>{reads++;throw error;}),e=>e===error);assert.equal(reads,1);
 }
 let reads=0; const denied=new Response('',{status:429});assert.equal(await requestyReadOnlyRetry(async()=>{reads++;return denied;}),denied);assert.equal(reads,1);
});

test('Requesty public exact-price proof recovers one read-only transport interruption without retrying refusal or pricing mismatch',async()=>{
 for(const failure of [new DOMException('timeout','TimeoutError'),new TypeError('fetch failed')]){
  let calls=0;
  const verified=await requestyPublicPriceVerified(async(url,options)=>{
   assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');
   if(++calls===1)throw failure;
   return Response.json(list(price));
  });
  assert.equal(verified,true);assert.equal(calls,2);
 }
 for(const response of [()=>new Response('',{status:429}),()=>new Response('bad JSON'),()=>Response.json(list({...price,output_price:1}))]){
  let calls=0;assert.equal(await requestyPublicPriceVerified(async()=>{calls++;return response();}),false);assert.equal(calls,1);
 }
 let calls=0;assert.equal(await requestyPublicPriceVerified(async()=>{calls++;throw new DOMException('timeout','TimeoutError');}),false);assert.equal(calls,2);
});

test('Requesty short recheck is only for independently classified metadata transport interruption',async()=>{
 for(const error of [new DOMException('timeout','TimeoutError'),new TypeError('fetch failed')]){
  assert.equal(await requestyPublicPriceEvidence(async()=>{throw error;}),'transport_unavailable');
  assert.equal(requestyAdmissionRecheckDelay('account_catalog',error),90000);
  assert.equal(requestyAdmissionRecheckDelay('key_create',error),300000);
  assert.equal(requestyAdmissionRecheckDelay('activation',error),300000);
 }
 assert.equal(requestyAdmissionRecheckDelay('controller_price_proof',Error('requesty_price_transport_unavailable')),90000);
 assert.equal(requestyAdmissionRecheckDelay('controller_price_proof',Error('hud_request_503')),300000);
 for(const response of [()=>new Response('',{status:429}),()=>new Response('',{status:401}),()=>new Response('bad JSON'),()=>Response.json(list({...price,output_price:1}))]){
  assert.equal(await requestyPublicPriceEvidence(async()=>response()),'unconfirmed');
 }
 assert.equal(requestyAdmissionRecheckDelay('public_price',Error('price')),300000);
 assert.equal(await requestyPublicPriceEvidence(async()=>Response.json(list(price))),'verified');
});
