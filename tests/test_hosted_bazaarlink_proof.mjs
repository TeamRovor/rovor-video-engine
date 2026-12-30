import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BAZAAR_MODEL,BAZAAR_ROUTE,bazaarReceiptBudget,bazaarReadOnlyProof,bazaarReceiptEvidence,bazaarReceiptProof,exactBazaarAccount,exactBazaarNativeBinding,exactBazaarPublicPrice} from '../integrations/hud-cloud/hosted-bazaarlink-proof.mjs';
const key='sk-bl-'+ 'test'.repeat(8),now=1798124100000;
function fixture(){
 const credits={data:{total_credits:0,total_usage:0}},info={data:{label:'fixture-standard-free',is_free_tier:true,is_management_key:false,is_provisioning_key:false,limit:0.01,limit_remaining:0.01,limit_reset:'monthly',usage:0,usage_daily:0,usage_weekly:0,usage_monthly:0,requests_daily:1}};
 const catalog={data:[{id:BAZAAR_MODEL,pricing:{prompt:'0',completion:'0'},architecture:{output_modalities:['text']}}]};
 const connections=[{id:'native-connection',provider:'bazaarlink',authType:'apikey',isActive:false,apiKey:key.slice(0,8)+'****'+key.slice(-4),providerSpecificData:{customHeaders:{'X-Free-Fallback':'false'}}}];
 const models={models:[{id:BAZAAR_MODEL,isFree:true,isHidden:false,upstreamHeaders:{'X-Free-Fallback':'false'}}],modelCompatOverrides:[]};
 const calls=[],send=async(url,opts)=>{calls.push(url);assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');assert.equal(opts.body,undefined);const endpoint=new URL(url).pathname;assert.equal(new URL(url).origin,'https://api.bazaarlink.ai');if(endpoint==='/v1/models'){assert.equal(opts.headers.Authorization,undefined);return Response.json(catalog);}assert.equal(opts.headers.Authorization,'Bearer '+key);return Response.json(endpoint==='/v1/credits'?credits:info);};
 return {credits,info,catalog,connections,models,calls,send,expectedLabel:'fixture-standard-free'};
}
test('verified candidate binds exact disabled native key, dual no-fallback headers, zero account and exact free catalog; only GETs',async()=>{
 const f=fixture();const r=await bazaarReadOnlyProof({...f,key,clock:()=>now});
 assert.equal(r.state,'candidate_proof_verified');assert.equal(r.route,BAZAAR_ROUTE);assert.equal(r.inference_sent,false);assert.equal(r.connection_enabled,false);
 assert.equal(f.calls.length,3);assert(!JSON.stringify(r).includes(key));assert(/^[a-f0-9]{64}$/.test(r.connection_key_marker_sha256));
});
test('no fuzzy/free-tier-only or funded proof, no paid aliases, no conflicting headers or ambiguous key',async()=>{
 const f=fixture();assert(exactBazaarAccount(f.credits,f.info,f.expectedLabel));assert(exactBazaarPublicPrice(f.catalog));assert(exactBazaarNativeBinding({...f,key}));
 for(const c of [0.01,1,-1])assert(!exactBazaarAccount({data:{total_credits:c,total_usage:0}},f.info,f.expectedLabel));
 assert(!exactBazaarAccount(f.credits,{data:{...f.info.data,limit:null}},f.expectedLabel));assert(!exactBazaarAccount(f.credits,{data:{...f.info.data,usage_daily:0.00001}},f.expectedLabel));
 assert(!exactBazaarPublicPrice({data:[{...f.catalog.data[0],pricing:{prompt:'0',completion:'0.001'}}]}));
 assert(!exactBazaarPublicPrice({data:[{...f.catalog.data[0],id:'auto:free'}]}));
 f.models.models[0].compatByProtocol={openai:{upstreamHeaders:{'x-free-fallback':'true'}}};assert(!exactBazaarNativeBinding({...f,key}));
 assert.equal((await bazaarReadOnlyProof({...f,key,clock:()=>now})).state,'native_binding_unconfirmed');assert.equal(f.calls.length,0);
});
test('redirect and malformed account response fail closed, never retry or call inference',async()=>{
 const f=fixture();const r=await bazaarReadOnlyProof({...f,key,send:async()=>new Response(null,{status:302,headers:{Location:'https://example.com/'}}),clock:()=>now});assert.equal(r.state,'read_only_proof_unavailable');assert.equal(r.inference_sent,false);
});

test('actual BazaarLink generation receipt must match exact opaque ID, model, positive tokens and settled zero dollars',async()=>{
 const id='fixture-generation-123',data={id,provider:'bazaarlink',model:BAZAAR_MODEL,status:200,created_at:new Date(now).toISOString(),usage:{prompt_tokens:7,completion_tokens:9,cost:0},cost_breakdown:{total:0}};
 let calls=0;const args={key,receiptId:id,input:7,output:9,startedAt:now,clock:()=>now+1000,wait:async()=>{},send:async(url,opts)=>{calls++;assert.equal(url,'https://api.bazaarlink.ai/v1/generation?id='+id);assert.equal(opts.method,'GET');assert.equal(opts.headers.Authorization,'Bearer '+key);return calls===1?new Response(null,{status:404}):Response.json({data});}};
 assert.equal(await bazaarReceiptProof(args),true);assert.equal(calls,2);
 for(const bad of [{...data,id:'wrong-id'},{...data,model:'other'},{...data,provider:'unknown'},{...data,usage:{...data.usage,cost:0.0001}},{...data,usage:{...data.usage,completion_tokens:8}},{...data,cost_breakdown:{total:0.001}},{...data,created_at:new Date(now-60000).toISOString()}])
  assert.equal(await bazaarReceiptProof({...args,send:async()=>Response.json({data:bad})}),false);
});


test('settlement lag polls only the same opaque ID for a few seconds; no inference or new identifier',async()=>{
 const id='85e6f35c71a31f19-SJC',data={id,provider:'bazaarlink',model:BAZAAR_MODEL,status:200,created_at:new Date(now).toISOString(),usage:{prompt_tokens:390,completion_tokens:105,cost:0},cost_breakdown:{total:0}};
 let elapsed=0;const calls=[],reasons=[];const args={key,receiptId:id,input:390,output:105,startedAt:now,clock:()=>now+elapsed,monotonic:()=>elapsed,wait:async ms=>{elapsed+=ms;},diagnostic:r=>reasons.push(r),send:async(url,opts)=>{assert.equal(url,'https://api.bazaarlink.ai/v1/generation?id='+id);assert.equal(opts.method,'GET');assert.equal(opts.body,undefined);assert.equal(opts.redirect,'manual');calls.push(url);return calls.length<4?new Response(null,{status:404}):Response.json({data});}};
 const proof=await bazaarReceiptEvidence(args);assert.equal(calls.length,4);assert.equal(elapsed,4100);assert.equal(proof?.cost_usd,0);assert.equal(proof?.tokens_output,105);assert.deepEqual(reasons,[]);assert(!JSON.stringify(proof).includes(id));
 calls.length=0;elapsed=0;const missing=await bazaarReceiptEvidence({...args,send:async()=>{calls.push('GET');return new Response(null,{status:404});}});assert.equal(missing,null);assert.equal(calls.length,7);assert.equal(elapsed,20100);assert.deepEqual(reasons,['bazaar_generation_http_404']);
 reasons.length=0;elapsed=0;let attempted=0;const late=await bazaarReceiptEvidence({...args,send:async()=>{attempted++;elapsed+=23800;return new Response(null,{status:404});}});assert.equal(late,null);assert.equal(attempted,1);assert.deepEqual(reasons,['bazaar_generation_http_404']);
});

test('settled actual upstream label and delayed exact free receipt remain account-bound',async()=>{
 const id='fixture-generation-vps',data={id,provider:'Alibaba Cloud (United States)',model:BAZAAR_MODEL,status:200,created_at:new Date(now).toISOString(),usage:{prompt_tokens:178,completion_tokens:294,cost:0},cost_breakdown:{total:0}};
 let elapsed=0,calls=0;
 const args={key,receiptId:id,input:178,output:294,startedAt:now,clock:()=>now+elapsed,monotonic:()=>elapsed,wait:async ms=>{elapsed+=ms;},send:async(url,opts)=>{
  assert.equal(url,'https://api.bazaarlink.ai/v1/generation?id='+id);assert.equal(opts.method,'GET');assert.equal(opts.headers.Authorization,'Bearer '+key);assert.equal(opts.body,undefined);
  calls++;return elapsed<9000?new Response(null,{status:404}):Response.json({data});}};
 const receipt=await bazaarReceiptEvidence(args);assert.equal(receipt?.cost_usd,0);assert.equal(receipt?.tokens_input,178);assert.equal(receipt?.tokens_output,294);assert(elapsed>=9000&&elapsed<24000);assert.equal(calls,6);
 for(const bad of [{...data,provider:'Alibaba Cloud (other region)'},{...data,usage:{...data.usage,cost:0.00001}},{...data,id:'wrong-generation'},{...data,model:'qwen/qwen3.7-flash-paid'},{...data,usage:{...data.usage,completion_tokens:293}}]){
  assert.equal(await bazaarReceiptEvidence({...args,send:async()=>Response.json({data:bad})}),null);
 }
});

test('receipt rejection reports only one fixed mismatch code; never retries 200 mismatch',async()=>{
 const id='opaque-id-123',data={id,provider:'bazaarlink',model:BAZAAR_MODEL,status:200,created_at:new Date(now).toISOString(),usage:{prompt_tokens:7,completion_tokens:9,cost:0},cost_breakdown:{total:0}};
 const cases=[[{...data,id:'different-id'},'bazaar_generation_id_mismatch'],[{...data,provider:'upstream-unknown'},'bazaar_generation_provider_mismatch'],[{...data,model:'paid-model'},'bazaar_generation_model_mismatch'],[{...data,status:429},'bazaar_generation_status_invalid'],[{...data,usage:{...data.usage,prompt_tokens:8}},'bazaar_generation_token_mismatch'],[{...data,usage:{...data.usage,cost:0.01}},'bazaar_generation_cost_unconfirmed'],[{...data,created_at:new Date(now-60000).toISOString()},'bazaar_generation_timestamp_invalid']];
 for(const [candidate,reason] of cases){let calls=0,reasons=[];const r=await bazaarReceiptEvidence({key,receiptId:id,input:7,output:9,startedAt:now,clock:()=>now,diagnostic:x=>reasons.push(x),send:async()=>{calls++;return Response.json({data:candidate});}});assert.equal(r,null);assert.equal(calls,1);assert.deepEqual(reasons,[reason]);}
});

test('unused existing execution time permits later settlement for actual Europe route without a second inference',async()=>{
 const id='fixture-europe-generation',data={id,provider:'Alibaba Cloud (Europe)',model:BAZAAR_MODEL,status:200,created_at:new Date(now).toISOString(),usage:{prompt_tokens:258,completion_tokens:1326,cost:0},cost_breakdown:{total:0}};
 assert.equal(bazaarReceiptBudget(75000,12400),60000);
 assert.equal(bazaarReceiptBudget(75000,25400),49600);
 assert.equal(bazaarReceiptBudget(75000,51000),24000);
 assert.equal(bazaarReceiptBudget(75000,75001),0);
 assert.equal(bazaarReceiptBudget(75000,-1),0);
 let elapsed=0,calls=0;const args={key,receiptId:id,input:258,output:1326,startedAt:now,clock:()=>now+12400+elapsed,monotonic:()=>elapsed,wait:async ms=>{elapsed+=ms;},send:async(url,opts)=>{
  assert.equal(url,'https://api.bazaarlink.ai/v1/generation?id='+id);assert.equal(opts.method,'GET');assert.equal(opts.body,undefined);calls++;
  return elapsed<35000?new Response(null,{status:404}):Response.json({data});}};
 assert.equal(await bazaarReceiptEvidence(args),null);assert(elapsed<24000);
 elapsed=0;calls=0;const receipt=await bazaarReceiptEvidence({...args,lookupMs:bazaarReceiptBudget(75000,12400)});
 assert.equal(receipt?.tokens_output,1326);assert.equal(receipt?.cost_usd,0);assert(elapsed>=35000&&elapsed<60000);assert(calls<15);
 elapsed=0;calls=0;assert.equal(await bazaarReceiptEvidence({...args,lookupMs:0}),null);assert.equal(calls,0);
 elapsed=0;calls=0;assert.equal(await bazaarReceiptEvidence({...args,lookupMs:100000,send:async()=>{calls++;return new Response(null,{status:404});}}),null);assert(elapsed<60000);assert(calls<=14);
 for(const bad of [{...data,provider:'Alibaba Cloud (unknown)'},{...data,usage:{...data.usage,cost:0.0001}},{...data,id:'wrong-exact-generation'}])
  assert.equal(await bazaarReceiptEvidence({...args,lookupMs:60000,send:async()=>Response.json({data:bad})}),null);
});


test('independently settled APAC hosts accept only exact free Qwen receipts',async()=>{
 for(const [provider,input,output] of [['Alibaba Cloud (Hong Kong)',319,182],['Alibaba Cloud (Singapore)',1521,43]]){
  const id='fixture-apac-generation',data={id,provider,model:BAZAAR_MODEL,status:200,created_at:new Date(now).toISOString(),usage:{prompt_tokens:input,completion_tokens:output,cost:0},cost_breakdown:{total:0}};
  const args={key,receiptId:id,input,output,startedAt:now,clock:()=>now,send:async()=>Response.json({data})};
  const receipt=await bazaarReceiptEvidence(args);assert.equal(receipt?.cost_usd,0);assert.equal(receipt?.tokens_input,input);assert.equal(receipt?.tokens_output,output);
  for(const bad of [{...data,provider:'Alibaba Cloud (unverified)'},{...data,provider:provider+' unknown'},{...data,model:'paid-alternate'},{...data,usage:{...data.usage,cost:0.01}},{...data,cost_breakdown:{total:0.01}},{...data,id:'different-id'},{...data,usage:{...data.usage,completion_tokens:output+1}}]){
   assert.equal(await bazaarReceiptEvidence({...args,send:async()=>Response.json({data:bad})}),null);
  }
 }
});
