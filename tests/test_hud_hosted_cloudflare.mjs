import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {CF_ROUTE,CF_MODEL,CF_EXTRA_ROUTES,CF_EVIDENCE,exactDefaultFreeResponse,checkCloudflareFree,cloudflareProof} from '../integrations/hud-cloud/hosted-cloudflare-proof.mjs';
import {prepareCloudflareBootstrap,activateCloudflareBootstrap,cloudflarePolicy,cloudflareAuthorizeArgs} from '../integrations/hud-cloud/hosted-cloudflare-bootstrap.mjs';
import {bootstrapMode,bootstrapPolicy,hostedPresence,BOOTSTRAP_ROUTE,prepareBootstrap,activateBootstrap} from '../integrations/hud-cloud/hosted-bootstrap.mjs';
import {createWorker,readConfig} from '../integrations/hud-cloud/railway-worker.mjs';
import {policyResponse,verifiedRoutes,claimHosted,authorizeHosted,finishHosted,retryHosted,verifiedHostedChatRoutes} from '../integrations/hud-cloud/hosted-workforce.mjs';
import {handle} from '../integrations/hud-cloud/worker.mjs';
import {publishHostedChat,enqueueHostedChat,claimHostedChat,authorizeHostedChat,statusHostedChat,HOSTED_CHAT_CONSENT} from '../integrations/hud-cloud/hosted-chat-relay.mjs';
const NOW=Date.parse('2026-12-23T08:40Z'),account='a'.repeat(32),token='c'.repeat(40),mask='12345678****abcd',key='k'.repeat(48),id='fixture-key',cid='cf-fixture',oid='or-fixture',omask='87654321****dcba',omodel='google/gemma-4-31b-it:free';
const empty={success:true,errors:[],messages:[],result:[],result_info:{page:1,per_page:50}};
const connection={id:cid,provider:'cloudflare-ai',isActive:true,authType:'apikey',apiKey:mask,proxyEnabled:true,perKeyProxyEnabled:false,providerSpecificData:{accountId:account}};
const catalog={catalog:{'cloudflare-ai':{models:[{id:CF_ROUTE,type:'chat'}]},openrouter:{models:[{id:omodel,type:'chat'}]}}};
const price=async()=>Response.json({data:{id:omodel,endpoints:[{model_id:omodel,provider_name:'Google AI Studio',tag:'google-ai-studio',status:0,pricing:{prompt:'0',completion:'0',discount:0}}]}});
function sendBill(doc=empty){return async (url,o)=>{assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+account+'/subscriptions?per_page=50&page=1');assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');assert.equal(o.headers.Authorization,'Bearer '+token);return Response.json(doc);};}
function manage(overrides={}){return async p=>{
 if(p==='/api/providers')return {connections:[overrides.connection??connection]};
 if(p.startsWith('/api/models/catalog'))return overrides.catalog??catalog;
 if(p.startsWith('/api/settings/proxy?resolve='))return overrides.proxy??{proxy:null,level:'direct',levelId:null};
 throw Error('unknown fixture read');
};}
const proof=()=>cloudflareProof({account,token,management:manage(),send:sendBill(),clock:()=>NOW});
function db(){const sqlite=new DatabaseSync(':memory:');sqlite.exec(fs.readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));const DB={prepare(q){const stmt=sqlite.prepare(q);let args=[];const b={bind(...a){args=a;return b;},first:async()=>stmt.get(...args)??null,all:async()=>({results:stmt.all(...args)}),run:async()=>({meta:{changes:stmt.run(...args).changes}})};return b;},async batch(stmts){sqlite.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};return {sqlite,DB,env:{DB,HUD_READER_TOKEN:'r'.repeat(48),HUD_WRITER_TOKEN:'w'.repeat(48)}};}
test('actual empty first-page response and only the exact default-free contract',async()=>{
 assert(exactDefaultFreeResponse(empty));assert(await checkCloudflareFree(account,token,sendBill()));
 for(const d of [{...empty,success:false},{...empty,errors:[{}]},{...empty,result:[{}]},{...empty,result:null},{...empty,result_info:{page:2,per_page:50}},{...empty,result_info:{page:1,per_page:50,total_count:1}},{...empty,result_info:{page:1,per_page:1}},{...empty,result_info:{page:1,per_page:50,total_pages:2}}])assert(!exactDefaultFreeResponse(d));
 assert(!await checkCloudflareFree(account,token,async()=>new Response('',{status:403})));
 assert(!await checkCloudflareFree(account,token,async()=>new Response('',{status:302,headers:{location:'https://example.invalid'}})));
 assert(!await checkCloudflareFree(account,token,async()=>new Response('x'.repeat(66000))));
});
test('same account, exact current model and effective direct provider are bound after billing',async()=>{
 const p=await proof();assert.equal(p.route,CF_ROUTE);assert.equal(p.evidence,CF_EVIDENCE);assert.equal(p.observed_at,NOW);
 assert.equal(p.connection_id,cid);assert(!JSON.stringify(p).includes(token));assert(!JSON.stringify(p).includes(account));assert(!JSON.stringify(p).includes(mask));
 for(const overrides of [{connection:{...connection,providerSpecificData:{accountId:'b'.repeat(32)}}},{connection:{...connection,proxyUrl:'https://example.invalid'}},{connection:{...connection,perKeyProxyEnabled:true}},{connection:{...connection,providerSpecificData:{accountId:account,authType:'global'}}},{connection:{...connection,providerSpecificData:{accountId:account,customHeaders:{X:'y'}}}},{connection:{...connection,providerSpecificData:{accountId:account,extraApiKeys:['extra']}}},{proxy:{proxy:{host:'example.invalid'},level:'provider',levelId:'cloudflare-ai'}},{proxy:{proxy:null,level:'unknown',levelId:null}},{catalog:{catalog:{'cloudflare-ai':{models:[{id:CF_MODEL,type:'chat'}]}}}}])
  assert.equal(await cloudflareProof({account,token,management:manage(overrides),send:sendBill(),clock:()=>NOW}),null);
 let reads=0;const management=async p=>p==='/api/providers'?{connections:[++reads===1?connection:{...connection,apiKey:'99999999****zzzz'}]}:manage()(p);
 assert.equal(await cloudflareProof({account,token,management,send:sendBill(),clock:()=>NOW}),null);
});
test('registered companion CF enrollment is exact, fresh and immutable; no STOP change',async()=>{
 const f=db(),p=await proof();
 assert.equal((await prepareCloudflareBootstrap(f.env,{...p,evidence:'unverified'},NOW)).status,400);
 assert.equal((await prepareCloudflareBootstrap(f.env,{...p,observed_at:NOW-91000},NOW)).status,400);
 assert.equal((await prepareCloudflareBootstrap(f.env,p,NOW)).status,200);
 assert.deepEqual(await cloudflarePolicy(f.DB,NOW),[]);
 assert.equal((await activateCloudflareBootstrap(f.env,{...p,key_id:id,restricted_key_verified:false},NOW)).status,400);
 assert.equal((await activateCloudflareBootstrap(f.env,{...p,key_id:id,restricted_key_verified:true},NOW)).status,200);
 assert.equal(await bootstrapMode(f.DB),true);assert.equal((await bootstrapPolicy(f.DB,NOW))[0].route,CF_ROUTE);
 assert.equal((await claimHosted(f.env,{proofs:[]},NOW)).body.state,'stopped_or_disabled');
 assert.equal((await prepareCloudflareBootstrap(f.env,{...p,account_sha256:'b'.repeat(64)},NOW)).status,409);
 assert.deepEqual(await cloudflarePolicy(f.DB,NOW+91000),[]);
 assert.equal((await hostedPresence(f.DB,NOW)).route,CF_ROUTE);
 const unauth=await handle(new Request('https://rovor-hud-telemetry.rovordigital.workers.dev/api/hud/hosted-worker/cf-bootstrap',{method:'POST',body:JSON.stringify(p)}),f.env,NOW);
 assert.equal(unauth.status,401);
});
test('exact extra Cloudflare models inherit only the same current free account proof, not a new quota or unverified static policy',async()=>{
 const f=db(),p=await proof();f.env.ROVOR_HOSTED_CF_EXTRA_MODELS='1';
 await prepareCloudflareBootstrap(f.env,p,NOW);assert.deepEqual(await bootstrapPolicy(f.DB,NOW,f.env),[]);
 await activateCloudflareBootstrap(f.env,{...p,key_id:id,restricted_key_verified:true},NOW);
 const routes=await bootstrapPolicy(f.DB,NOW,f.env);assert.deepEqual(routes.map(r=>r.route),[CF_ROUTE,...CF_EXTRA_ROUTES]);
 for(const route of ['cloudflare-ai/@cf/aisingapore/gemma-sea-lion-v4-27b-it','cloudflare-ai/@cf/qwen/qwen3.8-27b'])assert(routes.some(r=>r.route===route));
 for(const r of routes){
  assert.equal(r.connection_id,p.connection_id);assert.equal(r.account_sha256,p.account_sha256);
  assert.equal(cloudflareAuthorizeArgs(r,NOW)[0],1);
  assert.equal(verifiedRoutes(f.env,[{...p,route:r.route}],NOW,routes).length,1);
  assert.equal(verifiedRoutes(f.env,[{...p,route:r.route,account_sha256:'b'.repeat(64)}],NOW,routes).length,0);
 }
 assert.deepEqual(await bootstrapPolicy(f.DB,NOW+91000,f.env),[]);
 assert.deepEqual((await bootstrapPolicy(f.DB,NOW,{})).map(r=>r.route),[CF_ROUTE]);
});
test('real D1 integration: CF alone can bind exact restricted key; fresh proof is checked immediately before inference; no calls while STOP closed',async()=>{
 const f=db();let now=NOW,idleHint=false,paid=false,created=false,patched=false,billing=0,inferences=0,claims=0,logs=[];
 const cfg=readConfig({ROVOR_AUTO_BOOTSTRAP:'1',WORKER_CONSOLE_SECRET:'d'.repeat(64),WORKER_CONSOLE_ORIGIN:'https://fixture.up.railway.app',OMNIROUTE_MANAGEMENT_PASSWORD:'p'.repeat(64),ALLOWED_ROUTES:'policy',RAILWAY_SERVICE_ID:'fixture-service-123',ROVOR_CF_ACCOUNT_ID:account,ROVOR_CF_BILLING_READ_TOKEN:token});
 let allowedModels=[],allowedConnections=[];
 const send=async(url,o)=>{
  if(url.startsWith('https://api.cloudflare.com/')){billing++;return sendBill(paid?{...empty,result:[{}]}:empty)(url,o);}
  if(url.includes('/api/hud/hosted-worker/')){
   const op=url.split('/').at(-1),body=JSON.parse(o.body);let out;
   assert.equal(o.headers.Authorization,'Bearer '+cfg.writer);
   if(op==='cf-bootstrap')out=await prepareCloudflareBootstrap(f.env,body,now);
   else if(op==='cf-activate')out=await activateCloudflareBootstrap(f.env,body,now);
   else if(op==='policy'){out=await policyResponse(f.env,now);out.body.contact_recorded=true;if(idleHint){out.body.work_demand='idle';out.body.chat_demand=false;}}
   else if(op==='chat-bridge')out=await publishHostedChat(f.DB,await verifiedHostedChatRoutes(f.env,body.proofs,now),now);
   else if(op==='chat-claim')out=await claimHostedChat(f.DB,await verifiedHostedChatRoutes(f.env,body.proofs,now),now);
   else if(op==='claim'){claims++;out=await claimHosted(f.env,body,now);}
   else if(op==='authorize')out=await authorizeHosted(f.env,body,now);
   else if(op==='result')out=await finishHosted(f.env,body,now);
   else if(op==='retry')out=await retryHosted(f.env,body,now);
   else throw Error('unexpected companion op '+op);
   return Response.json(out.body,{status:out.status});
  }
  if(url.endsWith('/api/auth/login'))return new Response('{}',{status:200,headers:{'Set-Cookie':'auth_token=fixture; Path=/'}});
  if(url.endsWith('/api/providers'))return Response.json({connections:[connection]});
  if(url.includes('/api/models/catalog?'))return Response.json(catalog);
  if(url.includes('/api/settings/proxy?resolve='))return Response.json({proxy:null,level:'direct',levelId:null});
  if(url.endsWith('/api/keys')&&o.method==='POST'){const b=JSON.parse(o.body);allowedModels=b.allowedModels;allowedConnections=b.allowedConnections;assert.deepEqual(allowedModels,[CF_ROUTE]);assert.deepEqual(allowedConnections,[cid]);created=true;return Response.json({key,id},{status:201});}
  if(url.endsWith('/api/keys/'+id)&&o.method==='PATCH'){patched=true;return Response.json({});}
  if(url.endsWith('/api/keys/'+id)&&o.method==='GET')return Response.json({key:key.slice(0,8)+'****'+key.slice(-4),isActive:true,modelAccessMode:'restricted',allowedModels,allowedConnections,allowAutoCombos:false,autoResolve:false,allowedCombos:[],forcedModel:null,scopes:['inference']});
  if(url.endsWith('/v1/models?prefix=canonical'))return Response.json({data:[{id:CF_ROUTE,owned_by:'cloudflare-ai',type:'chat'}]});
  if(url.endsWith('/v1/chat/completions')){
   inferences++;assert.equal(paid,false);assert.equal(o.headers['x-omniroute-connection'],cid);assert.equal(JSON.parse(o.body).model,CF_ROUTE);
   return Response.json({model:CF_MODEL,usage:{prompt_tokens:7,completion_tokens:5},choices:[{message:{content:'Bounded fixture review'}}]},{headers:{'X-OmniRoute-Provider':'cf','X-OmniRoute-Model':CF_MODEL,'X-OmniRoute-Tokens-In':'7','X-OmniRoute-Tokens-Out':'5','X-OmniRoute-Response-Cost':'0.0000000000','X-OmniRoute-Cache':'MISS','X-OmniRoute-Request-Id':'fixture-cloudflare-receipt'}});
  }
  throw Error('unknown native path');
 };
 const w=createWorker(cfg,{send,clock:()=>now,log:x=>logs.push(x)});
 assert.equal((await w.runOnce()).state,'stopped_or_disabled');assert.equal(billing,0);assert.equal(claims,0);
 assert.deepEqual(await w.listEligible(),[CF_ROUTE]);assert(created&&patched);assert.equal(inferences,0);assert.equal(billing,1,'fresh bootstrapped account proof is reused for catalog only');
 assert(!JSON.stringify(logs).includes(token));assert(!JSON.stringify(logs).includes(mask));
 const job='gc-fixture-cloudflare';
 f.sqlite.prepare("UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1").run();
 f.sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review) VALUES(?,?,?,?,?,?,?,?,?,'queued','not_recorded')").run(job,'test','Hank','research','Fixture public review','Draft fixture.','a'.repeat(40),'v2',NOW);
 const before=billing;assert.equal((await w.runOnce()).state,'employee_complete');assert.equal(inferences,1);assert(billing>before);
 const receipt=f.sqlite.prepare('SELECT provider,actual_model,cost_usd,tokens_input,tokens_output FROM hud_hosted_workforce_usage WHERE job_id=?').get(job);
 assert.equal(receipt.provider,'cloudflare-ai');assert.equal(receipt.actual_model,CF_MODEL);assert.equal(receipt.cost_usd,0);assert.equal(receipt.tokens_input,7);assert.equal(receipt.tokens_output,5);
 paid=true;
 const blocked='gc-fixture-cloudflare-billing-changed';
 f.sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review) VALUES(?,?,?,?,?,?,?,?,?,'queued','not_recorded')").run(blocked,'test-2','Hank','research','Fixture public review','Draft fixture.','a'.repeat(40),'v2',NOW);
 const beforeChanged=billing;
 assert.equal((await w.runOnce()).state,'employee_not_authorized','recent catalog proof never substitutes for fresh billing before inference');
 assert(billing>beforeChanged);assert.equal(inferences,1);
 assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(blocked).state,'failed');
 now+=61000;
 assert.deepEqual(await w.listEligible(),[]);assert.equal(inferences,1);
 // A genuinely idle worker must renew the enrolled, short-lived free
 // account metadata without acquiring another key or calling a model.
 paid=false;idleHint=true;const idleStart=now,readyBilling=billing,readyClaims=claims;
 for(let i=1;i<=3;i++){
  now=idleStart+i*45000;
  assert.equal((await w.runOnce()).state,'idle_no_demand');
  assert.equal(billing,readyBilling+i);
  assert.deepEqual((await cloudflarePolicy(f.DB,now)).map(r=>r.route),[CF_ROUTE]);
  assert.equal(f.sqlite.prepare('SELECT verified_at FROM hud_hosted_cf_bootstrap_route WHERE id=1').get().verified_at,now);
  assert.equal(inferences,1);assert.equal(claims,readyClaims);
 }
 now+=1000;assert.equal((await w.runOnce()).state,'idle_no_demand');assert.equal(billing,readyBilling+3);
 const lastFree=idleStart+3*45000;
 paid=true;now=lastFree+45000;
 assert.equal((await w.runOnce()).state,'idle_no_demand');assert.equal(billing,readyBilling+4);
 assert.equal(f.sqlite.prepare('SELECT verified_at FROM hud_hosted_cf_bootstrap_route WHERE id=1').get().verified_at,lastFree);
 now=lastFree+90001;
 assert.equal((await w.runOnce()).state,'idle_no_demand');assert.equal(billing,readyBilling+5);
 assert.deepEqual(await cloudflarePolicy(f.DB,now),[],'failed paid/ambiguous check cannot extend old proof');
 f.sqlite.prepare('UPDATE hud_cloud_workforce_control SET enabled=0 WHERE id=1').run();
 now+=45000;assert.equal((await w.runOnce()).state,'stopped_or_disabled');assert.equal(billing,readyBilling+5);
 assert.equal(inferences,1);assert.equal(claims,readyClaims);


});

async function enrolledCF(){
 const f=db(),p=await proof();
 assert.equal((await prepareCloudflareBootstrap(f.env,p,NOW)).status,200);
 assert.equal((await activateCloudflareBootstrap(f.env,{...p,key_id:id,restricted_key_verified:true},NOW)).status,200);
 f.sqlite.prepare("UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1").run();
 return {f,p};
}
test('Cloudflare chat whose exact free proof changes after claim fails immediately and frees its slot',async()=>{
 const {f,p}=await enrolledCF(),routes=await verifiedHostedChatRoutes(f.env,[p],NOW),session='e'.repeat(64);
 assert.equal(routes.length,1);await publishHostedChat(f.DB,routes,NOW);
 const body={model:CF_ROUTE,context:false,messages:[{role:'user',content:'Public example question.'}],confirm_send:HOSTED_CHAT_CONSENT};
 const q=await enqueueHostedChat(f.DB,body,NOW,session);assert.equal(q.status,202);
 const j=(await claimHostedChat(f.DB,routes,NOW)).body.job;assert.equal(j.id,q.body.job_id);
 // The previous binding was selected, but changed before authorization's atomic write.
 f.sqlite.prepare('UPDATE hud_hosted_cf_bootstrap_route SET verified_at=0 WHERE id=1').run();
 const auth=await authorizeHostedChat(f.DB,{job_id:j.id,lease_token:j.lease_token},routes,NOW);
 assert.equal(auth.body.authorized,false);
 const saved=f.sqlite.prepare('SELECT state,authorized_at,request_body FROM hud_hosted_chat_jobs WHERE id=?').get(j.id);
 assert.equal(saved.state,'failed');assert.equal(saved.authorized_at,null);assert.equal(saved.request_body,null);
 assert.equal((await statusHostedChat(f.DB,j.id,NOW,session)).body.error,'model_not_available');
 assert.equal((await prepareCloudflareBootstrap(f.env,p,NOW)).status,200);
 const recovered=await verifiedHostedChatRoutes(f.env,[p],NOW);await publishHostedChat(f.DB,recovered,NOW);
 const q2=await enqueueHostedChat(f.DB,body,NOW,session);assert.equal(q2.status,202);
 const j2=(await claimHostedChat(f.DB,recovered,NOW)).body.job;
 assert.equal((await authorizeHostedChat(f.DB,{job_id:j2.id,lease_token:j2.lease_token},recovered,NOW)).body.authorized,true);
});
test('Cloudflare workforce proof changes during the final write: no authorized call and no stranded running job',async()=>{
 const {f,p}=await enrolledCF(),job='gc-fixture-cloudflare-proof-race';
 f.sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review) VALUES(?,?,?,?,?,?,?,?,?,'queued','not_recorded')").run(job,'cf-race','Hank','research','Fixture public review','Draft fixture.','a'.repeat(40),'v2',NOW);
 const claimed=(await claimHosted(f.env,{proofs:[p]},NOW)).body.job;
 assert.equal(claimed.id,job);
 const orig=f.DB.prepare.bind(f.DB);let changed=false;
 f.DB.prepare=q=>{
  if(!changed&&q.includes('UPDATE hud_hosted_workforce_claims SET authorized_at=')){
   changed=true;f.sqlite.prepare('UPDATE hud_hosted_cf_bootstrap_route SET verified_at=0 WHERE id=1').run();
  }
  return orig(q);
 };
 const result=await authorizeHosted(f.env,{job_id:job,lease_token:claimed.lease_token,proof:p},NOW);
 assert(changed);assert.equal(result.body.authorized,false);
 assert.equal(f.sqlite.prepare('SELECT authorized_at FROM hud_hosted_workforce_claims WHERE job_id=?').get(job).authorized_at,null);
 const state=f.sqlite.prepare('SELECT state,error_code FROM hud_cloud_workforce_jobs WHERE id=?').get(job);
 assert.equal(state.state,'failed');assert.equal(state.error_code,'stopped_or_admission_revoked');
});
