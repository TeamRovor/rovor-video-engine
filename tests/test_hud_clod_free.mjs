import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {CLOD_PROVIDER,CLOD_ROUTE,CLOD_MODEL,exactClodPolicy,clodBoundConnection,clodPublicJob,clodPublicJobSql,clodRequestAllowed,clodRequest} from '../integrations/hud-cloud/hosted-clod-free.mjs';
import {routePolicies,verifiedHostedChatRoutes,hostedRouteAdmissionSummary} from '../integrations/hud-cloud/hosted-workforce.mjs';
import {completionReceiptProblem} from '../integrations/hud-cloud/railway-worker.mjs';
const mask='abcdefgh****wxyz',marker=createHash('sha256').update(mask).digest('hex'),native='openai-compatible-chat-11111111-1111-1111-1111-111111111111',NOW=Date.now();
const rule={provider:CLOD_PROVIDER,route:CLOD_ROUTE,actual_model:CLOD_MODEL,native_provider:native,connection_id:'clod-test',connection_key_marker_sha256:marker,workforce_only:true,provider_key_zero_budget:true,hard_zero_cost:true,production_terms_verified:true,restricted_connection:true,no_fallback:true};
const row={id:'clod-test',provider:native,apiKey:mask,authType:'apikey',isActive:true,providerSpecificData:{baseUrl:'https://api.clod.io/v1',validationModelId:CLOD_MODEL}};
test('exact CLōD public account requires zero-budget attestation, direct proxy and native connection marker',async()=>{
 assert.ok(exactClodPolicy(rule));for(const r of [{...rule,provider_key_zero_budget:false},{...rule,workforce_only:false},{...rule,actual_model:'paid'},{...rule,native_provider:'openai'},{...rule,no_fallback:false}])assert.equal(exactClodPolicy(r),false);
 assert.equal(routePolicies({ROVOR_HOSTED_WORKFORCE:'1',ROVOR_HOSTED_ROUTE_POLICY:JSON.stringify([rule])})[0].native_provider,native);
 assert.ok(await clodBoundConnection([row],rule,{level:'direct',proxy:null}));
 assert.equal(await clodBoundConnection([row,row],rule),false);
 assert.equal(await clodBoundConnection([{...row,providerSpecificData:{...row.providerSpecificData,baseUrl:'https://api.openai.com/v1'}}],rule),false);
 assert.equal(await clodBoundConnection([row],rule,{level:'forward',proxy:'other'}),false);
 assert.equal(await clodBoundConnection([{...row,apiKey:'abcdefgh****zzzz'}],rule),false);
});
test('only approved source/public business job shapes and bounded text requests can use CLōD',()=>{
 const db=new DatabaseSync(':memory:');const q=db.prepare('WITH j(id) AS (VALUES(?)) SELECT 1 FROM j WHERE '+clodPublicJobSql('j.id'));
 for(const id of ['gc-objective-'+'a'.repeat(40),'gc-patch-src-'+'b'.repeat(40),'wr-gc-patch-src-'+'c'.repeat(40)]){assert.ok(clodPublicJob(id));assert.ok(q.get(id));}
 for(const id of ['gc-native-src-'+'a'.repeat(40),'gc-chat-user','gc-patch-src-short','wr-private']){assert.equal(clodPublicJob(id),false);assert.equal(q.get(id),undefined);}
 const req={messages:[{role:'user',content:'Write a public business asset.'}],max_tokens:4096};
 assert.ok(clodRequestAllowed(req,null,false));assert.equal(clodRequest(req).max_tokens,2000);
 assert.equal(clodRequestAllowed(req,null,true),false);assert.equal(clodRequestAllowed(req,'native_read',false),false);assert.equal(clodRequestAllowed({...req,tools:[{}]},null,false),false);assert.equal(clodRequestAllowed({...req,messages:[{role:'user',content:'x'.repeat(8001)}]},null,false),false);db.close();
});
test('actual CLōD model, positive token receipt, zero costs, no fallback required',()=>{
 const h=new Headers({'X-OmniRoute-Provider':native,'X-OmniRoute-Model':CLOD_MODEL,'X-OmniRoute-Tokens-In':'40','X-OmniRoute-Tokens-Out':'80','X-OmniRoute-Response-Cost':'0.0000000000','X-OmniRoute-Request-Id':'receipt-clod-1'});
 const doc={model:CLOD_MODEL,usage:{prompt_tokens:40,completion_tokens:80,cost:0},choices:[{finish_reason:'stop',message:{content:'Actual public work'}}]};
 assert.equal(completionReceiptProblem(doc,h,rule),null);
 assert.equal(completionReceiptProblem({...doc,usage:{...doc.usage,cost:0.02}},h,rule),'zero_cost_not_attested');
 const fallback=new Headers(h);fallback.set('x-clod-fallback','different-model');assert.equal(completionReceiptProblem(doc,fallback,rule),'zero_cost_not_attested');
 assert.equal(completionReceiptProblem({...doc,model:'other'},h,rule),'body_model_mismatch');
});

test('fresh worker attestation is recorded while CLōD is excluded from the owner chat catalog',async()=>{
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 const DB={prepare(q){const stmt=sqlite.prepare(q);let args=[];const o={bind(...a){args=a;return o},async first(){return stmt.get(...args)??null},async all(){return{results:stmt.all(...args)}},async run(){return{meta:{changes:Number(stmt.run(...args).changes)}}}};return o}};
 sqlite.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('prior','a'.repeat(64),NOW,NOW,'prior-key');
 sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1');
 const env={DB,ROVOR_HOSTED_WORKFORCE:'1',ROVOR_HOSTED_ROUTE_POLICY:JSON.stringify([rule])};
 const proof={route:CLOD_ROUTE,connection_id:rule.connection_id,connection_key_marker_sha256:marker,observed_at:NOW};
 assert.deepEqual(await verifiedHostedChatRoutes(env,[proof],NOW),[]);
 assert.equal(sqlite.prepare('SELECT observed_at FROM hud_hosted_clod_readiness WHERE id=1').get().observed_at,NOW);
 assert.deepEqual(await verifiedHostedChatRoutes(env,[{...proof,connection_key_marker_sha256:'f'.repeat(64),observed_at:NOW+1000}],NOW+1000),[]);
 assert.equal(sqlite.prepare('SELECT observed_at FROM hud_hosted_clod_readiness WHERE id=1').get().observed_at,NOW);
 const summary=await hostedRouteAdmissionSummary(env,NOW);
 assert.equal(summary.status,200);const c=summary.body.providers.find(r=>r.provider===CLOD_PROVIDER);assert.ok(c.workforce_only);assert.equal(c.verified_policy_routes,1);
 sqlite.close();
});
