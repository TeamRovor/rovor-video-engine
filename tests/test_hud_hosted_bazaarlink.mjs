import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {BAZAAR_PROVIDER,BAZAAR_ROUTE,BAZAAR_MODEL} from '../integrations/hud-cloud/hosted-bazaarlink-proof.mjs';
import {BAZAAR_EVIDENCE,prepareBazaarBootstrap,activateBazaarBootstrap,bazaarPolicy,revokeBazaarBootstrap} from '../integrations/hud-cloud/hosted-bazaarlink-bootstrap.mjs';
import {routePolicies,verifiedHostedChatRoutes,claimHosted,authorizeHosted,changeHostedProviderPause,hostedRouteAdmissionSummary} from '../integrations/hud-cloud/hosted-workforce.mjs';
import {publishHostedChat,enqueueHostedChat,claimHostedChat,authorizeHostedChat,finishHostedChat,HOSTED_CHAT_CONSENT} from '../integrations/hud-cloud/hosted-chat-relay.mjs';
const NOW=1798124100000,cid='native-candidate',marker='a'.repeat(64),kid='restricted-test-key';
const proof={route:BAZAAR_ROUTE,provider:BAZAAR_PROVIDER,actual_model:BAZAAR_MODEL,connection_id:cid,connection_key_marker_sha256:marker,observed_at:NOW,evidence:BAZAAR_EVIDENCE,connection_enabled:true,inference_sent:false};
const send=async(url,o)=>{
 assert.equal(url,'https://api.bazaarlink.ai/v1/models');assert.equal(o.method,'GET');assert.equal(o.headers.Authorization,undefined);assert.equal(o.redirect,'manual');
 return Response.json({data:[{id:BAZAAR_MODEL,pricing:{prompt:'0',completion:'0'},architecture:{output_modalities:['text']}}]});
};
function setup(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(fs.readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 const DB={prepare(q){const stmt=sqlite.prepare(q);let args=[];const b={bind(...a){args=a;return b;},first:async()=>stmt.get(...args)??null,all:async()=>({results:stmt.all(...args)}),run:async()=>({meta:{changes:stmt.run(...args).changes}})};return b;},async batch(stmts){sqlite.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
 const env={DB,ROVOR_BAZAARLINK_FREE_ENABLED:'1',ROVOR_BAZAARLINK_CONNECTION_ID:cid,ROVOR_BAZAARLINK_KEY_MARKER_SHA256:marker};
 // Existing private bootstrap was established via another approved provider;
 // stale old proof does not become selectable.
 sqlite.prepare('INSERT INTO hud_hosted_cf_bootstrap_route(id,connection_id,marker,account_sha256,verified_at,activated_at,key_id) VALUES(1,?,?,?,?,?,?)').run('old-cf','b'.repeat(64),'c'.repeat(64),NOW-100000,NOW-100000,'old-key');
 return {sqlite,DB,env};
}
async function active(f){
 f.sqlite.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 assert.equal((await prepareBazaarBootstrap(f.env,proof,NOW,send)).status,200);
 assert.equal((await activateBazaarBootstrap(f.env,{...proof,verified_at:NOW,key_id:kid,restricted_key_verified:true},NOW)).status,200);
 f.sqlite.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
}
test('dynamic proof must be exact, enabled, independent public price and restricted key; cannot use static policy',async()=>{
 const f=setup();assert.deepEqual(await bazaarPolicy(f.env,NOW),[]);
 assert.equal((await prepareBazaarBootstrap({...f.env,ROVOR_BAZAARLINK_FREE_ENABLED:'0'},proof,NOW,send)).status,400);
 assert.equal((await prepareBazaarBootstrap(f.env,{...proof,connection_enabled:false},NOW,send)).status,400);
 assert.equal((await prepareBazaarBootstrap(f.env,{...proof,connection_key_marker_sha256:'d'.repeat(64)},NOW,send)).status,400);
 assert.equal((await prepareBazaarBootstrap(f.env,proof,NOW,send)).status,200);
 assert.deepEqual(await bazaarPolicy(f.env,NOW),[]);
 assert.equal((await activateBazaarBootstrap(f.env,{...proof,verified_at:NOW,key_id:kid,restricted_key_verified:false},NOW)).status,400);
 await active(f);assert.equal((await bazaarPolicy(f.env,NOW))[0].route,BAZAAR_ROUTE);
 assert.equal((await verifiedHostedChatRoutes(f.env,[proof],NOW)).length,1);
 assert.equal((await verifiedHostedChatRoutes(f.env,[{...proof,evidence:'unknown'}],NOW)).length,0);
 assert.deepEqual(await bazaarPolicy(f.env,NOW+90001),[]);
 assert.deepEqual(routePolicies({ROVOR_HOSTED_WORKFORCE:'1',ROVOR_HOSTED_ROUTE_POLICY:JSON.stringify([{...proof,hard_zero_cost:true,production_terms_verified:true,restricted_connection:true,no_fallback:true}])}),[]);
 assert.equal((await revokeBazaarBootstrap(f.env,proof)).status,200);assert.deepEqual(await bazaarPolicy(f.env,NOW),[]);
});
test('candidate provider pause is separate and old nine holds stay unchanged',async()=>{
 const f=setup();await active(f);
 f.sqlite.prepare("INSERT INTO hud_hosted_provider_pauses VALUES('mistral',?)").run(NOW-1);
 const result=await changeHostedProviderPause(f.env,{provider:'bazaarlink',action:'pause',confirm:'pause_one_hosted_provider',expected_paused_at:null},NOW);
 assert.equal(result.status,200);assert.equal((await verifiedHostedChatRoutes(f.env,[proof],NOW)).length,0);
 const rows=f.sqlite.prepare('SELECT provider FROM hud_hosted_provider_pause_state ORDER BY provider').all();assert.deepEqual(rows.map(x=>x.provider),['bazaarlink','mistral']);
 assert.equal((await hostedRouteAdmissionSummary(f.env,NOW)).body.providers.length,10);
 assert.equal((await changeHostedProviderPause(f.env,{provider:'bazaarlink',action:'resume',confirm:'resume_one_hosted_provider',expected_paused_at:NOW},NOW+1)).status,200);
 assert.deepEqual(f.sqlite.prepare('SELECT provider FROM hud_hosted_provider_pause_state').all().map(x=>x.provider),['mistral']);
});
test('candidate chat and employee authorization refuse revoked proof in final atomic write',async()=>{
 const f=setup();await active(f);const routes=await verifiedHostedChatRoutes(f.env,[proof],NOW),session='e'.repeat(64);
 await publishHostedChat(f.DB,routes,NOW);
 const q=await enqueueHostedChat(f.DB,{model:BAZAAR_ROUTE,context:false,messages:[{role:'user',content:'Fixture.'}],confirm_send:HOSTED_CHAT_CONSENT},NOW,session);
 assert.equal(q.status,202);const j=(await claimHostedChat(f.DB,routes,NOW)).body.job;
 await revokeBazaarBootstrap(f.env,proof);
 assert.equal((await authorizeHostedChat(f.DB,{job_id:j.id,lease_token:j.lease_token},routes,NOW)).body.authorized,false);
 await active(f);
 const job='gc-bazaar-proof-race';
 f.sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review) VALUES(?,?,?,?,?,?,?,?,?,'queued','not_recorded')").run(job,'bz-race','Hank','research','Fixture','Draft fixture.','a'.repeat(40),'v2',NOW);
 const claimed=(await claimHosted(f.env,{proofs:[proof]},NOW)).body.job;assert.equal(claimed.id,job);
 const orig=f.DB.prepare.bind(f.DB);let changed=false;
 f.DB.prepare=q=>{if(!changed&&q.includes('UPDATE hud_hosted_workforce_claims SET authorized_at=')){changed=true;f.sqlite.prepare('UPDATE hud_hosted_bazaarlink_binding SET verified_at=0 WHERE id=1').run();}return orig(q);};
 assert.equal((await authorizeHosted(f.env,{job_id:job,lease_token:claimed.lease_token,proof},NOW)).body.authorized,false);assert(changed);
 assert.equal(f.sqlite.prepare('SELECT authorized_at FROM hud_hosted_workforce_claims WHERE job_id=?').get(job).authorized_at,null);
 assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(job).state,'failed');
});

test('private VPS worker can prove, admit one exact candidate, then prove actual zero receipt; revoked billing blocks further inference',async()=>{
 const {readConfig,createWorker}=await import('../integrations/hud-cloud/railway-worker.mjs');
 const {policyResponse,finishHosted,retryHosted}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const raw='sk-bl-'+ 'privatefixture'.repeat(3),nativeMask=raw.slice(0,8)+'****'+raw.slice(-4),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(nativeMask))),x=>x.toString(16).padStart(2,'0')).join('');
 const f=setup();f.env.ROVOR_BAZAARLINK_KEY_MARKER_SHA256=hash;
 const cfg=readConfig({ROVOR_AUTO_BOOTSTRAP:'1',WORKER_CONSOLE_SECRET:'d'.repeat(64),WORKER_CONSOLE_ORIGIN:'https://omni.rovordigital.com',OMNIROUTE_MANAGEMENT_PASSWORD:'p'.repeat(64),ALLOWED_ROUTES:'policy',ROVOR_WORKER_INSTANCE_ID:'fixture-vps',ROVOR_BAZAARLINK_FREE_ENABLED:'1',ROVOR_BAZAARLINK_API_KEY:raw,ROVOR_BAZAARLINK_KEY_LABEL:'fixture-free',ROVOR_BAZAARLINK_CONNECTION_ID:cid,ROVOR_BAZAARLINK_KEY_MARKER_SHA256:hash});
 assert(cfg.bazaar);
 let now=NOW,funded=false,unexpectedUpstream=false,inferences=0,accountReads=0,actualReceipts=0,models=[],connections=[],logs=[];
 const key='k'.repeat(48),id='fixture-restricted-key';
 const nativeConn={id:cid,provider:BAZAAR_PROVIDER,authType:'apikey',isActive:true,apiKey:nativeMask,providerSpecificData:{customHeaders:{'X-Free-Fallback':'false'}}};
 const nativeModels={models:[{id:BAZAAR_MODEL,isFree:true,isHidden:false,upstreamHeaders:{'X-Free-Fallback':'false'}}],modelCompatOverrides:[]};
 const transport=async(url,o)=>{
  if(url.startsWith('https://api.bazaarlink.ai/v1/')){
   const path=new URL(url).pathname;assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');
   if(path.endsWith('/models'))return send(url,o);
   assert.equal(o.headers.Authorization,'Bearer '+raw);
   if(path.endsWith('/credits')){accountReads++;return Response.json({data:{total_credits:funded?1:0,total_usage:0}});}
   if(path.endsWith('/key'))return Response.json({data:{label:'fixture-free',is_free_tier:true,is_management_key:false,is_provisioning_key:false,limit:0.01,limit_remaining:0.01,limit_reset:'monthly',usage:0,usage_daily:0,usage_weekly:0,usage_monthly:0,requests_daily:0}});
   if(path.endsWith('/generation')){actualReceipts++;assert.equal(new URL(url).searchParams.get('id'),'fixture-generation');return Response.json({data:{id:'fixture-generation',provider:unexpectedUpstream?'Unverified upstream':BAZAAR_PROVIDER,model:BAZAAR_MODEL,created_at:new Date(now).toISOString(),status:200,usage:{prompt_tokens:7,completion_tokens:5,cost:0},cost_breakdown:{total:0}}});}
   throw Error('unknown provider path');
  }
  if(url.includes('/api/hud/hosted-worker/')){
   const op=url.split('/').at(-1),b=JSON.parse(o.body);let result;
   assert.equal(o.headers.Authorization,'Bearer '+cfg.writer);
   if(op==='policy'){result=await policyResponse(f.env,now);result.body.contact_recorded=true;}
   else if(op==='bazaar-bootstrap')result=await prepareBazaarBootstrap(f.env,b,now,send);
   else if(op==='bazaar-activate')result=await activateBazaarBootstrap(f.env,b,now);
   else if(op==='bazaar-revoke')result=await revokeBazaarBootstrap(f.env,b);
   else if(op==='chat-bridge')result=await publishHostedChat(f.DB,await verifiedHostedChatRoutes(f.env,b.proofs,now),now);
   else if(op==='chat-claim')result=await claimHostedChat(f.DB,await verifiedHostedChatRoutes(f.env,b.proofs,now),now);
   else if(op==='claim')result=await claimHosted(f.env,b,now);
   else if(op==='authorize')result=await authorizeHosted(f.env,b,now);
   else if(op==='result')result=await finishHosted(f.env,b,now);
   else if(op==='retry')result=await retryHosted(f.env,b,now);
   else throw Error('unknown hosted op '+op);
   return Response.json(result.body,{status:result.status});
  }
  if(url.endsWith('/api/auth/login'))return new Response('{}',{status:200,headers:{'Set-Cookie':'auth_token=fixture; Path=/'}});
  if(url.endsWith('/api/providers'))return Response.json({connections:[nativeConn]});
  if(url.includes('/api/provider-models?'))return Response.json(nativeModels);
  if(url.includes('/api/models/catalog?'))return Response.json({catalog:{bazaarlink:{models:[{id:BAZAAR_ROUTE,type:'chat'}]}}});
  if(url.includes('/api/settings/proxy?resolve='))return Response.json({proxy:null,level:'direct',levelId:null});
  if(url.endsWith('/api/keys')&&o.method==='POST'){const b=JSON.parse(o.body);models=b.allowedModels;connections=b.allowedConnections;assert.deepEqual(models,[BAZAAR_ROUTE]);assert.deepEqual(connections,[cid]);return Response.json({key,id},{status:201});}
  if(url.endsWith('/api/keys/'+id)&&o.method==='PATCH')return Response.json({});
  if(url.endsWith('/api/keys/'+id)&&o.method==='GET')return Response.json({key:key.slice(0,8)+'****'+key.slice(-4),isActive:true,modelAccessMode:'restricted',allowedModels:models,allowedConnections:connections,allowAutoCombos:false,autoResolve:false,allowedCombos:[],forcedModel:null,scopes:['inference']});
  if(url.endsWith('/v1/models?prefix=canonical'))return Response.json({data:[{id:BAZAAR_ROUTE,owned_by:BAZAAR_PROVIDER,type:'chat'}]});
  if(url.endsWith('/v1/chat/completions')){
   inferences++;assert.equal(funded,false);assert.equal(o.headers['x-omniroute-connection'],cid);assert.equal(JSON.parse(o.body).model,BAZAAR_ROUTE);
   return Response.json({id:'fixture-generation',model:BAZAAR_MODEL,usage:{prompt_tokens:7,completion_tokens:5},choices:[{message:{content:'A bounded public fixture deliverable.'}}]},{headers:{'X-OmniRoute-Provider':'bzl','X-OmniRoute-Model':BAZAAR_MODEL,'X-OmniRoute-Tokens-In':'7','X-OmniRoute-Tokens-Out':'5','X-OmniRoute-Response-Cost':'0.0000000000','X-OmniRoute-Cache':'MISS','X-OmniRoute-Request-Id':'fixture-native-receipt'}});
  }
  throw Error('unknown native path');
 };
 const w=createWorker(cfg,{send:transport,clock:()=>now,log:x=>logs.push(x)});
 assert.equal((await w.runOnce()).state,'stopped_or_disabled');assert.equal(accountReads,0);assert.equal(inferences,0);
 f.sqlite.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 const insert=job=>f.sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review) VALUES(?,?,?,?,?,?,?,?,?,'queued','not_recorded')").run(job,job,'Hank','research','Fixture review','Public fixture prompt.','a'.repeat(40),'v2',NOW);
 insert('gc-bazaar-first');
 assert.equal((await w.runOnce()).state,'employee_complete',JSON.stringify(logs));assert.equal(inferences,1);assert.equal(actualReceipts,1);assert(accountReads>=2);
 const receipt=f.sqlite.prepare('SELECT provider,actual_model,cost_usd,tokens_input,tokens_output FROM hud_hosted_workforce_usage WHERE job_id=?').get('gc-bazaar-first');
 assert.equal(receipt.provider,BAZAAR_PROVIDER);assert.equal(receipt.cost_usd,0);assert.equal(receipt.tokens_input,7);assert.equal(receipt.tokens_output,5);
 const direct=f.sqlite.prepare('SELECT * FROM hud_hosted_bazaarlink_receipts').get();assert.equal(direct.kind,'employee');assert.equal(direct.job_id,'gc-bazaar-first');assert.equal(direct.cost_usd,0);assert.equal(direct.tokens_output,5);assert.equal(direct.receipt_sha256.length,64);assert(!JSON.stringify(direct).includes('fixture-generation'));
 assert(!JSON.stringify(logs).includes(raw));assert(!JSON.stringify(logs).includes(nativeMask));
 unexpectedUpstream=true;now+=1000;insert('gc-bazaar-receipt-identity-changed');
 await w.runOnce();assert.equal(inferences,2);assert.equal(actualReceipts,2);
 assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get('gc-bazaar-receipt-identity-changed').state,'failed');
 assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_usage WHERE job_id=?').get('gc-bazaar-receipt-identity-changed').n,0);
 assert(logs.some(x=>x.event==='provider_receipt_cooldown'&&x.provider===BAZAAR_PROVIDER));
 insert('gc-bazaar-funding-changed');now+=60000;await w.runOnce();
 assert.equal(inferences,2,'mismatched upstream must not burn a further request during the safety cooldown');
 assert.equal(f.sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get('gc-bazaar-funding-changed').state,'queued');
 unexpectedUpstream=false;funded=true;now+=30*60000;const beforeFundedRead=accountReads;
 const outcome=await w.runOnce();assert(['idle','employee_not_authorized'].includes(outcome.state));assert.equal(inferences,2);assert(accountReads>beforeFundedRead,'account is rechecked before restoring route eligibility');
 assert.deepEqual(await bazaarPolicy(f.env,now),[]);
});

test('complete candidate chat requires an immutable unique direct zero receipt without retained chat identity',async()=>{
 const f=setup();await active(f);const routes=await verifiedHostedChatRoutes(f.env,[proof],NOW),session='e'.repeat(64);
 await publishHostedChat(f.DB,routes,NOW);
 const req={model:BAZAAR_ROUTE,context:false,messages:[{role:'user',content:'Fixture.'}],confirm_send:HOSTED_CHAT_CONSENT};
 const first=await enqueueHostedChat(f.DB,req,NOW,session);assert.equal(first.status,202);const j=(await claimHostedChat(f.DB,routes,NOW)).body.job;
 assert.equal((await authorizeHostedChat(f.DB,{job_id:j.id,lease_token:j.lease_token},routes,NOW)).body.authorized,true);
 const complete={job_id:j.id,lease_token:j.lease_token,state:'complete',provider:BAZAAR_PROVIDER,requested_model:BAZAAR_ROUTE,actual_model:BAZAAR_MODEL,tokens_input:7,tokens_output:5,cost_usd:0,request_id:'native-receipt',output:'Fixture answer'};
 assert.equal((await finishHostedChat(f.DB,complete,NOW)).status,400);
 assert.equal(f.sqlite.prepare('SELECT state FROM hud_hosted_chat_jobs WHERE id=?').get(j.id).state,'running');
 const actual={receipt_sha256:'e'.repeat(64),observed_at:NOW,tokens_input:7,tokens_output:5,cost_usd:0};
 assert.equal((await finishHostedChat(f.DB,{...complete,bazaar_receipt:{...actual,cost_usd:0.001}},NOW)).status,400);
 assert.equal((await finishHostedChat(f.DB,{...complete,bazaar_receipt:actual},NOW)).status,200);
 const saved=f.sqlite.prepare('SELECT * FROM hud_hosted_bazaarlink_receipts').get();
 assert.equal(saved.kind,'chat');assert.equal(saved.job_id,null);assert.equal(saved.output_sha256,null);assert.equal(saved.tokens_input,7);assert.equal(saved.cost_usd,0);
 const second=await enqueueHostedChat(f.DB,req,NOW+1,session);assert.equal(second.status,202);const k=(await claimHostedChat(f.DB,routes,NOW+1)).body.job;
 assert.equal((await authorizeHostedChat(f.DB,{job_id:k.id,lease_token:k.lease_token},routes,NOW+1)).body.authorized,true);
 assert.equal((await finishHostedChat(f.DB,{...complete,job_id:k.id,lease_token:k.lease_token,bazaar_receipt:actual},NOW+1)).status,409);
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM hud_hosted_bazaarlink_receipts').get().n,1);
});
