import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {catalogBridgeStatus,refreshCatalogBridge,CATALOG_PROVIDERS,refreshOpenRouterAccountQuota,openRouterAccountQuotaStatus}
 from '../integrations/hud-cloud/cloud-provider-catalog-bridge.mjs';
import {handle} from '../integrations/hud-cloud/worker.mjs';
import {verifyCatalogBridge} from '../integrations/hud-cloud/verify-cloud-provider-catalog-bridge.mjs';
import {buildHudSecretPayload} from '../integrations/hud-cloud/private-worker-secret-payload.mjs';
import {directProviderCatalog,directCatalogSetupBlocker} from '../integrations/hud-cloud/direct-provider-catalog.mjs';

const R='r'.repeat(40),W='w'.repeat(40),S='s'.repeat(48);
const T=Date.parse('2026-11-11T20:00:00.000Z');
const SITE='https://rovor-private-hud.mm98z652cq.chatgpt.site/api/ghost/service';
function setup(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 const DB={prepare(statement){
  const stmt=sql.prepare(statement);let args=[];
  const bound={bind(...xs){args=xs;return bound;},
   async first(){return stmt.get(...args)||null;},
   async all(){return {results:stmt.all(...args)};},
   async run(){return {meta:{changes:Number(stmt.run(...args).changes)}};}};
  return bound;
 }};
 return {sql,DB,env:{DB,HUD_READER_TOKEN:R,HUD_WRITER_TOKEN:W,GHOST_SITE_SERVICE_TOKEN:S}};
}
function reply(sendAt,{receipt=true,statusOk=true,code=200,invalid=false}={}){
 const calls=[];
 const send=async(url,opts)=>{
  assert.equal(url,SITE);assert.equal(opts.method,'POST');
  assert.equal(opts.redirect,'manual');assert.equal(opts.headers.Authorization,'Bearer '+S);
  assert.equal(opts.headers['Content-Type'],'application/json');
  const body=JSON.parse(opts.body);
  assert.deepEqual(Object.keys(body).sort(),
   body.operation==='inventory'?['operation','provider']:['operation']);
  assert(['inventory','status'].includes(body.operation));
  calls.push(body);
  if(code!==200)return new Response('denied',{status:code});
  if(body.operation==='inventory')
   return Response.json({provider:body.provider,status:'catalog_received',
    observed_at:sendAt,
    models:invalid?[{id:'../../secret'}]:[{id:'vendor/model-v1'}],
    ...(receipt?{d1_persisted:true,d1_observed_at:sendAt}:{})});
  if(body.operation==='status')return Response.json({execution_source:'cloud_provider',
   providers:CATALOG_PROVIDERS.map(provider=>({provider,
    last_check:statusOk?{provider,status:'catalog_received',observed_at:sendAt}:
     {provider,status:'catalog_received',observed_at:sendAt-50000}}))});
  throw Error('unexpected_call');
 };
 return {send,calls};
}
test('nine exact providers rotate on independent clock and require both Site and Worker D1 readbacks',async()=>{
 const s=setup();const modelList=[];
 for(let i=0;i<9;i++){
  const at=T+i*300001;
  const q=reply(at);
  const done=await refreshCatalogBridge(s.env,at,q.send);
  assert.equal(done.provider,CATALOG_PROVIDERS[i]);
  assert.equal(done.status,'catalog_received');
  assert.equal(done.site_d1_verified,true);
  assert.equal(done.worker_d1_verified,true);
  assert.equal(done.inference_online_verified,false);
  assert.equal(q.calls.length,2,'one catalog request plus exact D1 status readback');
  assert.equal((await refreshCatalogBridge(s.env,at+1000,q.send)).state,'interval_not_due');
  assert.equal(q.calls.length,2,'same five-minute window never calls Site twice');
  modelList.push(done.provider);
 }
 assert.equal(new Set(modelList).size,9);
 const status=await catalogBridgeStatus(s.env,T+8*300001);
 assert.equal(status.source,'cloudflare_site_catalog_bridge');
 assert.equal(status.provider_count,9);
 assert.equal(status.site_d1_verified_count,9);
 assert.equal(status.inference_online_verified_count,0);
 assert(status.providers.every(x=>x.status==='catalog_received'&&
   x.site_d1_verified&&x.models.length===1&&x.inference_online_verified===false&&
   x.free_billing_verified===false&&x.quota_verified===false));
 const body=JSON.stringify(status);
 assert(!body.includes(S),'service token must never reach browser');
 assert(!body.includes(R));
});
test('registered VPS retires obsolete Site fallback without deleting its historical receipts or calling inference',async()=>{
 const s=setup(),first=reply(T);
 await refreshCatalogBridge(s.env,T,first.send);assert.equal(first.calls.length,2);
 const before=s.sql.prepare("SELECT * FROM hud_site_catalog_rows WHERE provider='gemini'").get();
 s.sql.prepare('INSERT INTO hud_omni_console(id,origin,registered_at) VALUES(1,?,?)').run('https://omni.rovordigital.com',T);
 const next=T+300000;let network=0;
 const result=await refreshCatalogBridge(s.env,next,async()=>{network++;throw Error('obsolete Site request');});
 assert.equal(result.state,'hosted_vps_authoritative');assert.equal(result.provider,'groq');assert.equal(network,0);
 assert.deepEqual(s.sql.prepare("SELECT * FROM hud_site_catalog_rows WHERE provider='gemini'").get(),before);
 const status=await catalogBridgeStatus(s.env,next);const historic=status.providers.find(p=>p.provider==='gemini');
 assert.equal(historic.freshness,'stale_or_unavailable');assert.equal(historic.site_d1_verified,false);assert.deepEqual(historic.models,[]);
 assert.equal(historic.checked_at,new Date(T).toISOString());assert.equal(status.site_d1_verified_count,0);
 assert.equal(status.inference_online_verified_count,0);assert.equal(status.provider_count,9);
});
test('adjacent native five-minute slots advance despite cron jitter, without same-window duplicates',async()=>{
 const s=setup();
 const first=T+10000; // cron at 20:00:10
 const firstReply=reply(first);
 const initial=await refreshCatalogBridge(s.env,first,firstReply.send);
 assert.equal(initial.provider,CATALOG_PROVIDERS[0]);
 assert.equal(initial.site_d1_verified,true);
 assert.equal((await refreshCatalogBridge(s.env,first+1000,firstReply.send)).state,'interval_not_due');
 assert.equal(firstReply.calls.length,2);
 const next=T+300000+2000; // next cron at 20:05:02; only 4m52s elapsed
 const nextReply=reply(next);
 const progressed=await refreshCatalogBridge(s.env,next,nextReply.send);
 assert.equal(progressed.provider,CATALOG_PROVIDERS[1],
  'short normal cron jitter must not delay the next provider by another five minutes');
 assert.equal(progressed.site_d1_verified,true);
 assert.equal(nextReply.calls.length,2);
 assert.equal((await refreshCatalogBridge(s.env,next+1000,nextReply.send)).state,'interval_not_due');
 assert.equal(nextReply.calls.length,2,'no second request within the same clock window');
});

test('missing/shared service credentials fail without network or pretending online',async()=>{
 for(const key of [null,R,W,'short']){
  const s=setup();if(key===null)delete s.env.GHOST_SITE_SERVICE_TOKEN;
  else s.env.GHOST_SITE_SERVICE_TOKEN=key;
  const done=await refreshCatalogBridge(s.env,T,()=>{throw Error('never_call');});
  assert.equal(done.status,'bridge_unconfigured');
  assert.equal(done.model_count,0);
  assert.equal(done.site_d1_verified,false);
  const snapshot=await catalogBridgeStatus(s.env,T);
  assert.equal(snapshot.provider_count,9);
  assert.equal(snapshot.inference_online_verified_count,0);
  assert.equal(snapshot.providers[0].status,'bridge_unconfigured');
  assert.equal(snapshot.providers[0].direct_setup_blocker,'no_provider_key');
 }
});
test('service denial, missing Site D1 receipt, mismatched timestamp and unsafe model names are fail-closed',async()=>{
 for(const [params,expected,requests] of [
  [{code:403},'site_auth_denied',1],
  [{receipt:false},'site_receipt_missing',1],
  [{statusOk:false},'site_readback_mismatch',2],
  [{invalid:true},'invalid_contract',1]
 ]){
  const s=setup(),q=reply(T,params);
  const receipt=await refreshCatalogBridge(s.env,T,q.send);
  assert.equal(receipt.status,expected);assert.equal(q.calls.length,requests);
  assert.equal(receipt.site_d1_verified,false);
  const snapshot=await catalogBridgeStatus(s.env,T);
  assert.equal(snapshot.site_d1_verified_count,0);
  assert.equal(snapshot.providers[0].direct_setup_blocker,'no_provider_key');
  assert.equal(snapshot.providers[0].inference_online_verified,false);
 }
});
test('viewer-only catalog GET and optional secret transfer never expose keys or authorize paid models',async()=>{
 const s=setup();
 const anonymous=await handle(new Request('https://hud.test/api/hud/provider-catalogs'),s.env,T);
 assert.equal(anonymous.status,401);
 const viewer=await handle(new Request('https://hud.test/api/hud/provider-catalogs',{
  headers:{Authorization:'Bearer '+R}}),s.env,T);
 assert.equal(viewer.status,200);
 const data=await viewer.json();
 assert.equal(data.providers.length,9);
 assert.equal(data.inference_online_verified_count,0);
 const payload=buildHudSecretPayload({ROVOR_HUD_READER_TOKEN:R,
  ROVOR_HUD_WRITER_TOKEN:W,ROVOR_GHOST_SERVICE_TOKEN:S});
 assert.equal(payload.GHOST_SITE_SERVICE_TOKEN,S);
 assert(!Object.hasOwn(payload,'ROVOR_GHOST_SERVICE_TOKEN'));
 assert.throws(()=>buildHudSecretPayload({ROVOR_HUD_READER_TOKEN:R,
  ROVOR_HUD_WRITER_TOKEN:W,ROVOR_GHOST_SERVICE_TOKEN:R}));
});


test('release reports per-provider blockers without exposing secrets or model names',async()=>{
 const s=setup();
 delete s.env.GHOST_SITE_SERVICE_TOKEN;
 await refreshCatalogBridge(s.env,T,()=>{throw Error('no network');});
 const status=await catalogBridgeStatus(s.env,T);
 const send=async(url,init)=>{
  assert.equal(url,'https://rovor-hud-telemetry.rovordigital.workers.dev/api/hud/provider-catalogs');
  return init.headers.Authorization?Response.json(status):new Response('',{status:401});
 };
 const report=await verifyCatalogBridge(R,send,{attempts:1});
 assert.equal(report.checked_provider_slots,1);
 assert.equal(report.fresh_provider_slots,1);
 assert.equal(report.recent_site_d1_catalog_receipts,0);
 assert.equal(report.catalog_check_states.gemini,'bridge_unconfigured');
 assert.equal(report.direct_setup_blockers.gemini,'no_provider_key');
 assert.equal(report.catalog_check_states.groq,'never_checked');
 assert.equal(report.verified_online_inference_providers,0);
 assert(!JSON.stringify(report).includes(S));
 assert(!Object.hasOwn(report,'models'));
 const ui=readFileSync(new URL('../dashboard/command-center/native-v8-9/workforce-review.js',import.meta.url),'utf8');
 assert.match(ui,/Separate Worker-local key absent/);
 assert.match(ui,/hostedCatalogEvidence/);
});


test('native Cloudflare direct Gemini/Groq catalogs authenticate with fixed GET and bypass denied Site',async()=>{
 const s=setup(),calls=[];
 s.env.GEMINI_API_KEY='g'.repeat(40);
 s.env.GROQ_HUD_API_KEY='q'.repeat(40);
 const send=async(url,opts)=>{
  calls.push({url,method:opts.method,redirect:opts.redirect,
   auth:opts.headers.Authorization,google:opts.headers['x-goog-api-key']});
  if(url==='https://generativelanguage.googleapis.com/v1beta/models')
   return Response.json({models:[{name:'models/gemini-2.5-flash'},{name:'models/gemini-2.5-flash'}]});
  if(url==='https://api.groq.com/openai/v1/models')
   return Response.json({data:[{id:'openai/gpt-oss-20b'}]});
  throw Error('unexpected Site request');
 };
 const first=await refreshCatalogBridge(s.env,T,send);
 const second=await refreshCatalogBridge(s.env,T+300001,send);
 assert.equal(first.provider,'gemini');assert.equal(second.provider,'groq');
 assert.equal(first.catalog_source,'direct_provider');
 assert.equal(first.site_d1_verified,false);
 assert.equal(first.worker_d1_verified,true);
 assert.equal(second.status,'catalog_received');
 assert.equal(calls.length,2);
 assert.equal(calls[0].method,'GET');assert.equal(calls[0].redirect,'manual');
 assert.equal(calls[0].google,s.env.GEMINI_API_KEY);
 assert.equal(calls[0].auth,undefined);
 assert.equal(calls[1].auth,'Bearer '+s.env.GROQ_HUD_API_KEY);
 const status=await catalogBridgeStatus(s.env,T+300001);
 assert.equal(status.direct_catalog_received_count,2);
 assert.equal(status.site_d1_verified_count,0);
 assert.equal(status.inference_online_verified_count,0);
 assert.equal(status.providers[0].catalog_source,'direct_provider');
 assert.deepEqual(status.providers[0].models,['gemini-2.5-flash']);
 assert.deepEqual(status.providers[1].models,['openai/gpt-oss-20b']);
 assert(status.providers.every(x=>x.free_billing_verified===false&&x.quota_verified===false));
 const proof=await verifyCatalogBridge(R,async(url,opts)=>opts.headers.Authorization?
  Response.json(status):new Response('',{status:401}),{attempts:1});
 assert.equal(proof.direct_provider_catalog_receipts,2);
 assert.equal(proof.catalog_sources.gemini,'direct_provider');
 assert.equal(proof.verified_online_inference_providers,0);
 assert(!JSON.stringify(proof).includes(s.env.GROQ_HUD_API_KEY));
});

test('native direct provider catalog failures are recorded without Site fallback or Free admission',async()=>{
 const cases=[
  [401,'provider_auth_denied'],
  [429,'provider_rate_limited'],
  [500,'provider_http_unavailable']
 ];
 for(const [code,category] of cases){
  const s=setup();s.env.GEMINI_API_KEY='g'.repeat(40);
  let calls=0;
  const result=await refreshCatalogBridge(s.env,T,async(url,opts)=>{
   calls++;assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models');
   return new Response('denied',{status:code});
  });
  assert.equal(calls,1,'configured direct key never silently routes to Site');
  assert.equal(result.status,'upstream_unavailable');
  const read=await catalogBridgeStatus(s.env,T);
  assert.equal(read.providers[0].catalog_source,'direct_provider');
  assert.equal(read.providers[0].direct_error_category,category);
  assert.equal(read.direct_catalog_received_count,0);
  assert.equal(read.providers[0].inference_online_verified,false);
 }
});
test('OpenRouter public zero-price names and Cloudflare model name use exact catalog IDs only',async()=>{
 const env={OPENROUTER_API_KEY:'o'.repeat(40),CLOUDFLARE_AI_API_KEY:'c'.repeat(40),
  CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32)};
 const openCalls=[];
 const open=await directProviderCatalog(env,'openrouter',async(url,opts)=>{
  openCalls.push(url);
  assert.equal(opts.method,'GET');
  assert.equal(opts.headers.Authorization,'Bearer '+env.OPENROUTER_API_KEY);
  if(url==='https://openrouter.ai/api/v1/key')
   return Response.json({data:{is_free_tier:true}});
  assert.equal(url,'https://openrouter.ai/api/v1/models');
  return Response.json({data:[
   {id:'vendor/preview:free',pricing:{prompt:'0',completion:'0'}},
   {id:'vendor/paid',pricing:{prompt:'0.1',completion:'0'}},
   {id:'vendor/not-actually-free:free',pricing:{prompt:'0',completion:'0.03'}}
  ]});
 });
 assert.deepEqual(openCalls,['https://openrouter.ai/api/v1/key',
  'https://openrouter.ai/api/v1/models']);
 assert.deepEqual(open.models,['vendor/preview:free']);
 const cf=await directProviderCatalog(env,'cloudflare-ai',async(url,opts)=>{
  assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+'a'.repeat(32)+'/ai/models/search');
  return Response.json({result:[{id:'deadbeef-uuid',name:'@cf/meta/llama-3.1-8b-instruct'},
   {id:'not-model',name:'javascript:bad'}]});
 });
 assert.deepEqual(cf.models,['@cf/meta/llama-3.1-8b-instruct']);
 assert.equal(cf.status,'catalog_received');
});
test('optional provider catalog secrets remain server-only and never use Cloudflare deployment token',()=>{
 const env={ROVOR_HUD_READER_TOKEN:R,ROVOR_HUD_WRITER_TOKEN:W,
  ROVOR_CLOUD_MISTRAL_API_KEY:'m'.repeat(40),
  ROVOR_CLOUD_OPENROUTER_API_KEY:'o'.repeat(40),
  CLOUDFLARE_API_TOKEN:'deployment-is-not-ai'};
 const payload=buildHudSecretPayload(env);
 assert.equal(payload.MISTRAL_API_KEY,env.ROVOR_CLOUD_MISTRAL_API_KEY);
 assert.equal(payload.OPENROUTER_API_KEY,env.ROVOR_CLOUD_OPENROUTER_API_KEY);
 assert(!Object.hasOwn(payload,'CLOUDFLARE_API_TOKEN'));
 assert(!Object.hasOwn(payload,'CLOUDFLARE_AI_API_KEY'));
 assert.throws(()=>buildHudSecretPayload({...env,ROVOR_CLOUD_MISTRAL_API_KEY:R}));
});

test('OpenRouter public model catalog cannot falsely authenticate a rejected key',async()=>{
 const env={OPENROUTER_API_KEY:'o'.repeat(40)};
 const calls=[];
 const denied=await directProviderCatalog(env,'openrouter',async(url,opts)=>{
  calls.push(url);
  assert.equal(opts.headers.Authorization,'Bearer '+env.OPENROUTER_API_KEY);
  if(url==='https://openrouter.ai/api/v1/key')
   return new Response('denied',{status:401});
  throw Error('unauthenticated model catalog must not be queried');
 });
 assert.equal(denied.status,'unavailable');
 assert.equal(denied.error_category,'provider_auth_denied');
 assert.deepEqual(denied.models,[]);
 assert.deepEqual(calls,['https://openrouter.ai/api/v1/key']);
 const malformed=await directProviderCatalog(env,'openrouter',async(url)=>{
  assert.equal(url,'https://openrouter.ai/api/v1/key');
  return Response.json({data:[]});
 });
 assert.equal(malformed.status,'invalid');
 assert.equal(malformed.error_category,'invalid_catalog_shape');
});


test('live secret presence updates readback immediately without forging D1 catalog checks',async()=>{
 const s=setup();
 await refreshCatalogBridge(s.env,T,reply(T,{code:403}).send);
 const before=await catalogBridgeStatus(s.env,T);
 assert.equal(before.providers[0].status,'site_auth_denied');
 assert.equal(before.providers[0].direct_setup_blocker,'no_provider_key');
 const key='a'.repeat(40);
 s.env.GEMINI_API_KEY=key;
 const installed=await catalogBridgeStatus(s.env,T);
 assert.equal(installed.providers[0].direct_setup_blocker,null);
 assert.equal(installed.providers[0].status,'site_auth_denied');
 assert.equal(installed.providers[0].catalog_source,'original_site');
 assert.equal(installed.inference_online_verified_count,0);
 assert(!JSON.stringify(installed).includes(key));
 delete s.env.GEMINI_API_KEY;
 const removed=await catalogBridgeStatus(s.env,T);
 assert.equal(removed.providers[0].direct_setup_blocker,'no_provider_key');
 assert.equal(removed.providers[0].status,'site_auth_denied');
 assert.equal(directCatalogSetupBlocker({...s.env,CLOUDFLARE_AI_API_KEY:'c'.repeat(40)},'cloudflare-ai'),'missing_account');
 assert.equal(directCatalogSetupBlocker({...s.env,CLOUDFLARE_AI_API_KEY:'c'.repeat(40),CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32)},'cloudflare-ai'),null);
});

test('authenticated OpenRouter daily free requests persist through existing private D1 and expire',async()=>{
 const s=setup(),key='o'.repeat(40);
 s.env.OPENROUTER_API_KEY=key;
 // The native provider rotation moves from index 6 to OpenRouter index 7.
 s.sql.prepare('INSERT OR REPLACE INTO hud_site_catalog_clock(id,next_index,last_started_at) VALUES(1,6,?)').run(T-300001);
 const calls=[];
 const at=T+1200;
 const done=await refreshCatalogBridge(s.env,at,async(url,opts)=>{
  calls.push(url);
  assert.equal(opts.method,'GET');
  assert.equal(opts.redirect,'manual');
  assert.equal(opts.headers.Authorization,'Bearer '+key);
  if(url==='https://openrouter.ai/api/v1/key')return Response.json({
   data:{is_free_tier:false,free_model_daily_requests:{used:7,limit:50,remaining:43},
    private_key_label:'MUST_NOT_BE_PERSISTED'}});
  assert.equal(url,'https://openrouter.ai/api/v1/models');
  return Response.json({data:[
   {id:'cohere/north-mini-code:free',pricing:{prompt:'0',completion:'0'}}
  ]});
 });
 assert.deepEqual(calls,['https://openrouter.ai/api/v1/key',
  'https://openrouter.ai/api/v1/models']);
 assert.equal(done.provider,'openrouter');
 assert.equal(done.worker_d1_verified,true);
 assert.equal(done.site_d1_verified,false);
 assert.equal(done.openrouter_free_requests_persisted,true);
 assert.equal(done.inference_online_verified,false);
 const row=s.sql.prepare('SELECT models_json FROM hud_site_catalog_rows WHERE provider=?')
  .get('openrouter');
 assert(row.models_json.includes('"remaining":43'));
 assert(!row.models_json.includes(key));
 assert(!row.models_json.includes('MUST_NOT_BE_PERSISTED'));
 assert(!row.models_json.includes('is_free_tier'));
 const status=await catalogBridgeStatus(s.env,at+1000);
 const p=status.providers.find(x=>x.provider==='openrouter');
 assert.equal(p.status,'catalog_received');
 assert.equal(p.free_model_daily_requests.used,7);
 assert.equal(p.free_model_daily_requests.limit,50);
 assert.equal(p.free_model_daily_requests.remaining,43);
 assert.equal(p.free_model_daily_requests.observed_at,at);
 assert.equal(p.free_model_daily_requests.scope,'provider_account');
 assert.equal(p.free_billing_verified,false);
 assert.equal(p.quota_verified,false,'account request counter must not grant fleet quota admission');
 assert.equal(p.inference_online_verified,false);
 // A cached account allowance must not survive removal of the live credential.
 delete s.env.OPENROUTER_API_KEY;
 const removed=(await catalogBridgeStatus(s.env,at+2000))
  .providers.find(x=>x.provider==='openrouter');
 assert.equal(removed.direct_setup_blocker,'no_provider_key');
 assert.equal(removed.free_model_daily_requests,null);
 assert.equal(removed.quota_verified,false);
 assert.equal(removed.inference_online_verified,false);
 s.env.OPENROUTER_API_KEY=key;
 assert.ok((await catalogBridgeStatus(s.env,at+45*60000))
  .providers.find(x=>x.provider==='openrouter').free_model_daily_requests);
 assert.equal((await catalogBridgeStatus(s.env,at+60*60000+1))
  .providers.find(x=>x.provider==='openrouter').free_model_daily_requests,null);
 const midnight=(Math.floor(at/86400000)+1)*86400000;
 assert.equal((await catalogBridgeStatus(s.env,midnight))
  .providers.find(x=>x.provider==='openrouter').free_model_daily_requests,null);
});

test('missing or impossible OpenRouter free request counts are not promoted to capacity',async()=>{
 for(const counter of [null,{used:11,limit:10,remaining:-1},
  {used:1,limit:5,remaining:5},{used:'1',limit:5,remaining:4},
  {used:1,limit:5,remaining:4,secret:'injected'}]){
  const s=setup();s.env.OPENROUTER_API_KEY='o'.repeat(40);
  s.sql.prepare('INSERT OR REPLACE INTO hud_site_catalog_clock(id,next_index,last_started_at) VALUES(1,6,?)').run(T-300001);
  const done=await refreshCatalogBridge(s.env,T,async url=>{
   if(url==='https://openrouter.ai/api/v1/key')
    return Response.json({data:{free_model_daily_requests:counter}});
   if(url==='https://openrouter.ai/api/v1/models')
    return Response.json({data:[{id:'vendor/preview:free',
     pricing:{prompt:'0',completion:'0'}}]});
   throw Error('unapproved_external_host');
  });
  assert.equal(done.status,'catalog_received');
  const p=(await catalogBridgeStatus(s.env,T+1000))
   .providers.find(x=>x.provider==='openrouter');
  // Extra fields are dropped by the trusted parser rather than persisted.
  if(counter?.secret){
   assert.equal(p.free_model_daily_requests.remaining,4);
   const row=s.sql.prepare('SELECT models_json FROM hud_site_catalog_rows WHERE provider=?').get('openrouter');
   assert(!row.models_json.includes('injected'));
  }else assert.equal(p.free_model_daily_requests,null);
  assert.equal(p.inference_online_verified,false);
 }
});

test('OpenRouter quota follows the key that authenticated the counter',async()=>{
 const {sql,env}=setup();
 const keyA='a'.repeat(40),keyB='b'.repeat(40);
 async function refresh(key,remaining,now){
  env.OPENROUTER_API_KEY=key;
  sql.prepare('INSERT OR REPLACE INTO hud_site_catalog_clock(id,next_index,last_started_at) VALUES(1,6,?)').run(now-300001);
  await refreshCatalogBridge(env,now,async(url,opts)=>{
   assert.equal(opts.headers.Authorization,'Bearer '+key);
   if(url.endsWith('/key'))return Response.json({data:{
    free_model_daily_requests:{used:50-remaining,limit:50,remaining}}});
   return Response.json({data:[{id:'model:free',pricing:{prompt:'0',completion:'0'}}]});
  });
 }
 async function quota(now){
  const status=await catalogBridgeStatus(env,now);
  assert(!JSON.stringify(status).includes('quota_credential_tag'));
  return status.providers.find(row=>row.provider==='openrouter').free_model_daily_requests;
 }
 await refresh(keyA,40,T);
 assert.equal((await quota(T)).remaining,40);
 for(const credential of [undefined,env.HUD_READER_TOKEN,keyB]){
  env.OPENROUTER_API_KEY=credential;
  assert.equal(await quota(T+1),null);
 }
 await refresh(keyB,3,T+300001);
 assert.equal((await quota(T+300001)).remaining,3);
 sql.exec("UPDATE hud_site_catalog_rows SET models_json=json_remove(models_json,'$.quota_credential_tag') WHERE provider='openrouter'");
 assert.equal(await quota(T+300002),null);
});


test('independent account counter uses only the existing authorized OpenRouter metadata GET, durable lease, STOP and same-key binding',async()=>{
 const s=setup(),key='o'.repeat(40),calls=[];
 const send=async(url,opts)=>{
  calls.push(url);assert.equal(url,'https://openrouter.ai/api/v1/key');assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');assert.equal(opts.headers.Authorization,'Bearer '+key);
  return Response.json({data:{free_model_daily_requests:{used:9,limit:50,remaining:41},private_label:'never persist'}});
 };
 assert.equal((await refreshOpenRouterAccountQuota(s.env,T,send,()=>T)).state,'unconfigured');
 s.env.OPENROUTER_API_KEY=key;
 assert.equal((await refreshOpenRouterAccountQuota(s.env,T,send,()=>T)).state,'not_due_or_stopped');assert.equal(calls.length,0);
 s.sql.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const pair=await Promise.all([refreshOpenRouterAccountQuota(s.env,T,send,()=>T),refreshOpenRouterAccountQuota(s.env,T,send,()=>T)]);
 assert.equal(pair.filter(x=>x.state==='ready').length,1);assert.equal(calls.length,1);
 const status=await catalogBridgeStatus(s.env,T+1000),q=status.openrouter_account_quota;
 assert.equal(q.current.remaining,41);assert.equal(q.current.observed_at,T);assert.equal(q.current.scope,'provider_account');assert.equal(q.model_called,false);
 assert.equal(status.providers.find(p=>p.provider==='openrouter').status,'never_checked','account-only read does not fabricate a catalogue');
 assert.equal(status.inference_online_verified_count,0);
 const raw=JSON.stringify(status);assert(!raw.includes(key));assert(!raw.includes('never persist'));assert(!raw.includes('key_tag'));
 assert.equal(s.sql.prepare('SELECT COUNT(*) n FROM hud_site_catalog_rows').get().n,0);
 assert.equal((await refreshOpenRouterAccountQuota(s.env,T+9*60000,send,()=>T+9*60000)).network_calls,0);
 const at=T+10*60000;
 const limited=await refreshOpenRouterAccountQuota(s.env,at,async(url,opts)=>{calls.push(url);assert.equal(opts.method,'GET');return new Response('private provider error',{status:429});},()=>at);
 assert.equal(limited.state,'provider_rate_limited');
 const after=await openRouterAccountQuotaStatus(s.env,at);
 assert.equal(after.current,null);assert.equal(after.last_observed.remaining,41);assert.equal(after.last_observed.observed_at,T);
 assert.equal((await refreshOpenRouterAccountQuota(s.env,at+19*60000,send,()=>at+19*60000)).network_calls,0);
 s.env.OPENROUTER_API_KEY='p'.repeat(40);
 assert.equal((await openRouterAccountQuotaStatus(s.env,at+1)).last_observed,null);
 s.env.OPENROUTER_API_KEY=key;s.env.OPENROUTER_CATALOG_QUARANTINED='true';
 assert.equal((await refreshOpenRouterAccountQuota(s.env,at+21*60000,send,()=>at+21*60000)).network_calls,0);
 assert.equal((await openRouterAccountQuotaStatus(s.env,at+21*60000)).state,'unconfigured');
});

test('independent quota expiry, auth denial, unknown account counter and UTC boundary never become current allowance',async()=>{
 const s=setup();s.env.OPENROUTER_API_KEY='o'.repeat(40);s.sql.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const good=async()=>Response.json({data:{free_model_daily_requests:{used:1,limit:50,remaining:49}}});
 await refreshOpenRouterAccountQuota(s.env,T,good,()=>T);
 assert.equal((await openRouterAccountQuotaStatus(s.env,T+15*60000+1)).current,null);
 assert.equal((await openRouterAccountQuotaStatus(s.env,T+15*60000+1)).last_observed.remaining,49);
 assert.equal((await openRouterAccountQuotaStatus(s.env,T+60*60000+1)).last_observed,null);
 const at=T+10*60000;
 await refreshOpenRouterAccountQuota(s.env,at,async()=>new Response(null,{status:401}),()=>at);
 const denied=await openRouterAccountQuotaStatus(s.env,at);assert.equal(denied.state,'provider_auth_denied');assert.equal(denied.current,null);assert.equal(denied.last_observed,null);
 const next=at+60*60000;
 await refreshOpenRouterAccountQuota(s.env,next,async()=>Response.json({data:{free_model_daily_requests:{used:7,limit:50,remaining:9}}}),()=>next);
 assert.equal((await openRouterAccountQuotaStatus(s.env,next)).state,'counter_unavailable');
 const beforeMidnight=(Math.floor(T/86400000)+1)*86400000-1000;
 const cross=await refreshOpenRouterAccountQuota(s.env,beforeMidnight,good,()=>beforeMidnight+2000);
 assert.equal(cross.state,'day_changed_during_read');assert.equal((await openRouterAccountQuotaStatus(s.env,beforeMidnight+2000)).current,null);
});

test('independent quota reuses an exact recent authenticated catalogue counter without a duplicate GET',async()=>{
 const s=setup();s.env.OPENROUTER_API_KEY='o'.repeat(40);s.sql.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 s.sql.prepare('INSERT OR REPLACE INTO hud_site_catalog_clock(id,next_index,last_started_at) VALUES(1,6,?)').run(T-300001);
 await refreshCatalogBridge(s.env,T,async(url)=>url.endsWith('/key')?Response.json({data:{free_model_daily_requests:{used:2,limit:50,remaining:48}}}):Response.json({data:[{id:'model:free',pricing:{prompt:'0',completion:'0'}}]}));
 const at=T+1000,done=await refreshOpenRouterAccountQuota(s.env,at,async()=>{throw Error('duplicate key read');},()=>at);
 assert.equal(done.state,'ready');assert.equal(done.network_calls,0);
 const q=await openRouterAccountQuotaStatus(s.env,at);assert.equal(q.current.remaining,48);assert.equal(q.current.observed_at,T);
});
