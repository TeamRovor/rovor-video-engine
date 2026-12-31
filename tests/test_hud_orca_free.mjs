import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {hostedAdmissionEvidence,providerCards} from '../dashboard/command-center/native-v8-9/mission-atlas.mjs';
import {routePolicies,verifiedRoutes,verifiedHostedChatRoutes,hostedRouteAdmissionSummary,preferUnusedOrcaPublicSource} from '../integrations/hud-cloud/hosted-workforce.mjs';
import {ORCA_PROVIDER,ORCA_MODELS,ORCA_ROUTES,ORCA_EVIDENCE,exactOrcaPolicy,orcaPublicPriceProof,orcaReadinessProof,orcaBoundConnection,orcaPublicJob,orcaPublicJobSql,orcaRequest,orcaInlineReceiptCompatible,orcaInlineReceiptValid,orcaSettledReceiptValid,validOrcaResult} from '../integrations/hud-cloud/hosted-orca-free.mjs';
const NOW=1798691700000,mask='abcdefgh****wxyz',marker=createHash('sha256').update(mask).digest('hex');
const native='openai-compatible-chat-11111111-1111-1111-1111-111111111111';
const rule={provider:ORCA_PROVIDER,route:ORCA_ROUTES[0],actual_model:ORCA_MODELS[0],native_provider:native,connection_id:'orca-test',connection_key_marker_sha256:marker,workforce_only:true,provider_key_exact_free_models:true,hard_zero_cost:true,production_terms_verified:true,restricted_connection:true,no_fallback:true};
const row={id:rule.connection_id,provider:native,apiKey:mask,authType:'apikey',isActive:true,providerSpecificData:{baseUrl:'https://api.orcarouter.ai/v1',validationModelId:rule.actual_model,customHeaders:{'X-OrcaRouter-Include-Cost':'true'}}};
const proxy={level:'direct',proxy:null};
const pkg={success:true,data:{active:true,models:ORCA_MODELS.map(m=>({free_alias:m,base_model:m.slice(0,-5),is_free_tier:true}))}};
const catalog={data:ORCA_MODELS.map(m=>({id:m,object:'model',endpoint_capabilities:['chat_completions'],pricing:{request:'0.000000'}}))};
test('Orca free catalog requires current exact membership, zero per request, and no paid fields',()=>{
 for(const m of ORCA_MODELS)assert.equal(orcaPublicPriceProof(pkg,catalog,m),true);
 for(const bad of [{...pkg,success:false},{...pkg,data:{...pkg.data,active:false}},{...pkg,data:{...pkg.data,models:[...pkg.data.models,pkg.data.models[0]]}},{...pkg,data:{...pkg.data,models:[]}}])assert.equal(orcaPublicPriceProof(bad,catalog,rule.actual_model),false);
 for(const pricing of [{request:'0.000001'},{request:'0.000000',prompt:'0.01'},{prompt:'0',completion:'0'},undefined])assert.equal(orcaPublicPriceProof(pkg,{data:[{...catalog.data[0],pricing}]},rule.actual_model),false);
 assert.equal(orcaPublicPriceProof(pkg,catalog,rule.actual_model.slice(0,-5)),false);
 assert.equal(orcaPublicPriceProof(pkg,catalog,'orcarouter/free'),false);
});
test('exact approved policy, native marker, direct proxy, and one safe provider-metering header',async()=>{
 assert.equal(exactOrcaPolicy(rule),true);
 assert.equal(exactOrcaPolicy({...rule,provider_key_exact_free_models:false}),false);
 assert.equal(exactOrcaPolicy({...rule,actual_model:rule.actual_model.slice(0,-5)}),false);
 assert.equal(exactOrcaPolicy({...rule,no_fallback:false}),false);
 assert.equal(await orcaBoundConnection([row],rule,proxy),true);
 for(const bad of [{...row,isActive:false},{...row,apiKey:'abcdefgh****zzzz'},{...row,providerSpecificData:{...row.providerSpecificData,baseUrl:'https://example.invalid/v1'}},{...row,providerSpecificData:{...row.providerSpecificData,customHeaders:{'X-OrcaRouter-Include-Cost':'true',Authorization:'bad'}}},{...row,providerSpecificData:{...row.providerSpecificData,requestDefaults:{models:['paid']}}}])assert.equal(await orcaBoundConnection([bad],rule,proxy),false);
 assert.equal(await orcaBoundConnection([row,row],rule,proxy),false);assert.equal(await orcaBoundConnection([row],rule,{level:'provider',proxy:{}}),false);
 const p={route:rule.route,connection_id:rule.connection_id,connection_key_marker_sha256:marker,evidence:ORCA_EVIDENCE,raw_zero_pricing:true,observed_at:NOW-1000};
 assert.equal(orcaReadinessProof(rule,p,NOW),true);assert.equal(orcaReadinessProof(rule,{...p,observed_at:NOW-90001},NOW),false);assert.equal(orcaReadinessProof(rule,{...p,raw_zero_pricing:false},NOW),false);
});
test('Orca can only receive a bounded automatic public code assignment or its independent review',()=>{
 const db=new DatabaseSync(':memory:');const sql=db.prepare('WITH j(id) AS (VALUES(?)) SELECT 1 FROM j WHERE '+orcaPublicJobSql('j.id'));
 for(const id of ['gc-patch-src-'+'a'.repeat(40),'wr-gc-patch-src-'+'b'.repeat(40)]){assert.ok(orcaPublicJob(id));assert.ok(sql.get(id));}
 for(const id of ['gc-objective-'+'a'.repeat(40),'gc-native-src-'+'a'.repeat(40),'gc-chat-task-owner','gc-patch-src-short']){assert.equal(orcaPublicJob(id),false);assert.equal(sql.get(id),undefined);}
 const req={model:rule.route,messages:[{role:'user',content:'Improve exact public source.'}],max_tokens:4096,stream:false};
 assert.equal(orcaRequest(req,rule,null,false).max_tokens,2000);
 for(const bad of [{...req,model:'orcarouter/free'},{...req,tools:[{}]},{...req,extra_body:{models:['paid']}},{...req,web_search_options:{}},{...req,messages:[{role:'user',content:'x'.repeat(6001)}]},{...req,max_tokens:0},{...req,stream:true}])assert.equal(orcaRequest(bad,rule,null,false),null);
 assert.equal(orcaRequest(req,rule,null,true),null);assert.equal(orcaRequest(req,rule,{kind:'native_direct'},false),null);db.close();
});
test('inline provider cost cannot be absent and settled receipt requires exact positive token, zero billing identity',()=>{
 const doc={usage:{prompt_tokens:10,completion_tokens:20,cost_usd:0}};const headers=new Headers();
 assert.ok(orcaInlineReceiptValid(doc,headers));assert.ok(orcaInlineReceiptCompatible({usage:{prompt_tokens:10,completion_tokens:20}},headers));assert.equal(orcaInlineReceiptValid({usage:{prompt_tokens:10,completion_tokens:20}},headers),false);
 assert.equal(orcaInlineReceiptValid({...doc,usage:{...doc.usage,cost_usd:0.0001}},headers),false);
 assert.equal(orcaInlineReceiptValid(doc,new Headers({'X-Orca-Fallback-Model':'paid'})),false);
 const receipt={data:{id:'fixture-receipt',model:rule.actual_model,tokens_prompt:10,tokens_completion:20,tokens_total:30,total_cost:0,quota:0,cost_currency:'USD',streamed:false,created_at:Math.floor(NOW/1000)}};
 const args={requestId:'fixture-receipt',model:rule.actual_model,input:10,output:20,startedAt:NOW-1000,now:NOW};
 assert.ok(orcaSettledReceiptValid(receipt,args));
 for(const bad of [{total_cost:0.0001},{quota:1},{model:rule.actual_model.slice(0,-5)},{tokens_completion:18},{id:'other'},{streamed:true}])assert.equal(orcaSettledReceiptValid({data:{...receipt.data,...bad}},args),false);
});

test('controller only accepts a settled exact upstream receipt for an authorized public job and rejects model replay identity',()=>{
 const r={connection_id:rule.connection_id,cost_usd:0,observed_at:NOW,receipt_sha256:'a'.repeat(64),tokens_input:10,tokens_output:20};
 const body={provider:ORCA_PROVIDER,requested_model:rule.route,actual_model:rule.actual_model,cost_usd:0,request_id:'orca-'+r.receipt_sha256,tokens_input:10,tokens_output:20,orca_receipt:r};
 assert.equal(validOrcaResult(body,'gc-patch-src-'+'b'.repeat(40),rule.connection_id,NOW-5000,NOW),true);
 assert.equal(validOrcaResult({...body,orca_receipt:undefined},'gc-patch-src-'+'b'.repeat(40),rule.connection_id,NOW-5000,NOW),false);
 assert.equal(validOrcaResult({...body,request_id:'gateway-only'},'gc-patch-src-'+'b'.repeat(40),rule.connection_id,NOW-5000,NOW),false);
 assert.equal(validOrcaResult(body,'gc-chat-task-owner',rule.connection_id,NOW-5000,NOW),false);
 assert.equal(validOrcaResult(body,'gc-patch-src-'+'b'.repeat(40),'other',NOW-5000,NOW),false);
});

test('Orca protected admission requires current price proof and can never enter the private Ask ROVOR catalog',async()=>{
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 const DB={prepare(q){const stmt=sqlite.prepare(q);let args=[];const o={bind(...a){args=a;return o},async first(){return stmt.get(...args)??null},async all(){return{results:stmt.all(...args)}},async run(){return{meta:{changes:Number(stmt.run(...args).changes)}}}};return o}};
 sqlite.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('prior','a'.repeat(64),NOW,NOW,'prior-key');
 sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1');
 const env={DB,ROVOR_HOSTED_WORKFORCE:'1',ROVOR_HOSTED_ROUTE_POLICY:JSON.stringify([rule])};
 const proof={route:rule.route,connection_id:rule.connection_id,connection_key_marker_sha256:marker,observed_at:NOW-1000,evidence:ORCA_EVIDENCE,raw_zero_pricing:true};
 assert.equal(routePolicies(env).length,1);
 assert.equal(verifiedRoutes(env,[proof],NOW).length,1);
 assert.equal(verifiedRoutes(env,[{...proof,evidence:'not-provider-price'}],NOW).length,0);
 assert.equal(verifiedRoutes(env,[{...proof,observed_at:NOW-91000}],NOW).length,0);
 assert.deepEqual(await verifiedHostedChatRoutes(env,[proof],NOW),[]);
 assert.equal(sqlite.prepare('SELECT observed_at FROM hud_hosted_orca_readiness WHERE route=?').get(rule.route).observed_at,NOW-1000);
 assert.deepEqual(await verifiedHostedChatRoutes(env,[{...proof,connection_key_marker_sha256:'a'.repeat(64)}],NOW+1000),[]);
 assert.equal(sqlite.prepare('SELECT observed_at FROM hud_hosted_orca_readiness WHERE route=?').get(rule.route).observed_at,NOW-1000);
 // The owner-facing admission summary projects cooldown rows without a
 // connection id. It must recover the exact admitted policy binding before
 // matching the workforce-only price proof, not mistake the projection for it.
 sqlite.prepare('INSERT INTO hud_hosted_chat_presence(id,demand_until,updated_at,models) VALUES(1,?,?,?)').run(NOW+30000,NOW,'[]');
 const summary=await hostedRouteAdmissionSummary(env,NOW);assert.equal(summary.status,200);const o=summary.body.providers.find(r=>r.provider===ORCA_PROVIDER);assert.equal(o.workforce_only,true);assert.equal(o.verified_policy_routes,1);assert.equal(o.selectable_routes,1);assert.equal(o.state,'selectable');
 // Real deployment now has nine original plus five optional providers.
 // The UI must accept all allowed provider identities without dropping
 // the entire dashboard, while still rejecting unknown or duplicate rows.
 const {workforce_only,...ordinary}=o;
 const full={...summary.body,providers:[...summary.body.providers,{...ordinary,provider:'bazaarlink'},...['kilo','requesty','clodfree'].map(provider=>({...o,provider}))]};
 assert.equal(full.providers.length,14);
 const atlas=hostedAdmissionEvidence(full,NOW);assert(atlas);
 const cards=providerCards(null,atlas,NOW);const card=cards.rows.find(r=>r.provider===ORCA_PROVIDER);
 assert.equal(card.workforceOnly,true);assert.equal(card.selectable,1);assert.equal(card.state,'selectable');
 assert.equal(hostedAdmissionEvidence({...full,providers:[...full.providers,{...o,provider:'unknown'}]},NOW),null);
 assert.equal(hostedAdmissionEvidence({...full,providers:full.providers.map(r=>r.provider==='kilo'?{...o}:r)},NOW),null);

 // A mismatched connection or stale proof is not current capacity.
 sqlite.prepare('UPDATE hud_hosted_orca_readiness SET marker=? WHERE route=?').run('f'.repeat(64),rule.route);
 assert.equal((await hostedRouteAdmissionSummary(env,NOW)).body.providers.find(r=>r.provider===ORCA_PROVIDER).selectable_routes,0);
 sqlite.prepare('UPDATE hud_hosted_orca_readiness SET marker=?,observed_at=? WHERE route=?').run(marker,NOW-91000,rule.route);
 assert.equal((await hostedRouteAdmissionSummary(env,NOW)).body.providers.find(r=>r.provider===ORCA_PROVIDER).selectable_routes,0);
 sqlite.prepare('UPDATE hud_hosted_orca_readiness SET observed_at=? WHERE route=?').run(NOW-1000,rule.route);
 sqlite.prepare('INSERT INTO hud_hosted_orca_pause(provider,paused_at) VALUES(?,?)').run(ORCA_PROVIDER,NOW);
 assert.equal((await hostedRouteAdmissionSummary(env,NOW)).body.providers.find(r=>r.provider===ORCA_PROVIDER).selectable_routes,0);
 sqlite.close();
});


test('only a real small pinned source task can route first work to a never-used exact free model',async()=>{
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 const db={prepare(q){const st=sqlite.prepare(q);return {bind(...args){return {async first(){return st.get(...args)??null}}}}}};
 const other={provider:'groq',route:'groq/openai/gpt-oss-20b',actual_model:'openai/gpt-oss-20b',connection_id:'other'};
 const sibling={...rule,route:ORCA_ROUTES[1],actual_model:ORCA_MODELS[1]};
 const job={id:'gc-patch-src-'+'a'.repeat(40),employee:'Mike',kind:'code_review',prompt:'Pinned public source objective.\n'+JSON.stringify({repository_source_v1:true})};
 assert.equal(await preferUnusedOrcaPublicSource(db,job,[other,rule,sibling],NOW),rule);
 assert.equal(await preferUnusedOrcaPublicSource(db,{...job,id:'gc-chat-task-owner'},[other,rule],NOW),null);
 assert.equal(await preferUnusedOrcaPublicSource(db,{...job,prompt:'x'.repeat(3000)},[other,rule],NOW),null);
 assert.equal(await preferUnusedOrcaPublicSource(db,{...job,prompt:'prior {"repository_source_v1":true,"corrective_attempt":1}'},[other,rule],NOW),null);
 assert.equal(await preferUnusedOrcaPublicSource(db,job,[other],NOW),null);
 const ID='gc-old-orca';sqlite.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,human_review) VALUES(?,?,'Mike','code_review','Existing real work','public source',?,'v1',?,?,?,'failed','not_recorded')`).run(ID,ID,'a'.repeat(40),NOW-20000,NOW-19000,NOW-10000);
 sqlite.prepare('INSERT INTO hud_hosted_workforce_claims(job_id,lease_digest,expires_at,route,provider,actual_model,connection_id,authorized_at) VALUES(?,?,?,?,?,?,?,?)').run(ID,'a'.repeat(64),NOW,rule.route,rule.provider,rule.actual_model,rule.connection_id,NOW-19000);
 assert.equal(await preferUnusedOrcaPublicSource(db,job,[other,rule,sibling],NOW),sibling);
 assert.equal(await preferUnusedOrcaPublicSource(db,job,[other,rule],NOW),null);
 assert.equal(await preferUnusedOrcaPublicSource({prepare(){throw Error('unknown')}},job,[other,sibling],NOW),null);
 sqlite.close();
});
