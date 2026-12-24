import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BAZAAR_MODEL,BAZAAR_ROUTE,bazaarReadOnlyProof,bazaarReceiptProof,exactBazaarAccount,exactBazaarNativeBinding,exactBazaarPublicPrice} from '../integrations/hud-cloud/hosted-bazaarlink-proof.mjs';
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
