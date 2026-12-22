import test from 'node:test';
import assert from 'node:assert/strict';
import {probeCloudflareFreeAccount,classifyWorkersPlan,publicAccountProbeSummary,CLOUDFLARE_FREE_CANDIDATE} from '../integrations/hud-cloud/verify-cloudflare-free-account.mjs';
const account='a'.repeat(32),ai='ai-fixture-key-not-real-12345',deploy='deploy-fixture-key-not-real-12345';
const env={CLOUDFLARE_ACCOUNT_ID:account,ROVOR_CLOUD_CLOUDFLARE_AI_API_KEY:ai,CLOUDFLARE_API_TOKEN:deploy};
const free={state:'Provisioned',price:0,rate_plan:{id:'WORKERS_FREE',public_name:'Workers Free',scope:'account',externally_managed:false,is_contract:false}};
const paid={state:'Paid',price:5,rate_plan:{id:'WORKERS_PAID',public_name:'Workers Paid',scope:'account',externally_managed:false,is_contract:false}};
const page=(rows)=>Response.json({success:true,result:rows,result_info:{page:1,count:rows.length,total_count:rows.length}});
function fixture(rows,mode='direct'){
 const calls=[];
 const send=async(url,opt)=>{
  calls.push({url,opt});assert(url.startsWith('https://api.cloudflare.com/client/v4/accounts/'+account+'/'));assert.equal(opt.method,'GET');assert.equal(opt.redirect,'manual');
  if(url.includes('/ai/models/search')){
   assert.equal(opt.headers.Authorization,'Bearer '+ai);
   return Response.json({success:true,result:[{name:CLOUDFLARE_FREE_CANDIDATE}]});
  }
  assert(url.includes('/subscriptions?'));
  if(mode==='fallback'&&opt.headers.Authorization==='Bearer '+ai)return new Response('',{status:403});
  if(mode==='denied')return new Response('',{status:403});
  if(mode==='redirect')return new Response(null,{status:302,headers:{Location:'https://example.invalid/'}});
  if(mode==='incomplete')return Response.json({success:true,result:rows});
  return page(rows);
 };
 return {send,calls};
}
test('only explicit active Workers Free account and same configured AI credential are candidates',async()=>{
 const f=fixture([free]);const r=await probeCloudflareFreeAccount(env,f.send);
 assert.equal(r.account_plan_evidence,'explicit_workers_free');assert.equal(r.model_listed,true);
 assert.equal(r.candidate_for_native_binding,true);assert.equal(r.route_admitted,false);assert.equal(r.inference_sent,false);
 assert(!JSON.stringify(r).includes(account));assert(!JSON.stringify(r).includes(ai));assert(!JSON.stringify(r).includes(deploy));
 assert.equal(f.calls.length,2);
});
test('paid, trial, default absence or unknown plan is never hard-zero proof',async()=>{
 for(const rows of [[paid],[{...free,state:'Trial'}],[],[{...free,price:1}],[{...free,rate_plan:{...free.rate_plan,is_contract:true}}]]){
  const r=await probeCloudflareFreeAccount(env,fixture(rows).send);assert.equal(r.candidate_for_native_binding,false);assert.equal(r.inference_sent,false);
 }
 assert.equal(classifyWorkersPlan([]),'no_workers_subscription_observed');assert.equal(classifyWorkersPlan([free,paid]),'paid_or_trial_present');
});
test('deployment token fallback is billing-only, not an inference or durable model eligibility',async()=>{
 const f=fixture([free],'fallback');const r=await probeCloudflareFreeAccount(env,f.send);
 assert.equal(r.account_plan_evidence,'explicit_workers_free');assert.equal(r.billing_read,'deployment_credential');assert.equal(r.candidate_for_native_binding,false);
 assert.equal(f.calls.length,3);assert(f.calls.filter(x=>x.opt.headers.Authorization==='Bearer '+deploy).every(x=>x.url.includes('/subscriptions?')));
});
test('unavailable permission, redirect, incomplete listing and missing credentials fail closed',async()=>{
 for(const mode of ['denied','redirect','incomplete']){
  const f=fixture([free],mode),r=await probeCloudflareFreeAccount(env,f.send);
  assert.equal(r.candidate_for_native_binding,false);assert.equal(r.route_admitted,false);
 }
 assert.equal((await probeCloudflareFreeAccount({},()=>{throw Error('no provider request expected');})).account_plan_evidence,'missing_account_or_ai_credential');
});

test('public production log excludes private plan classifications and billing details',async()=>{
 const r=publicAccountProbeSummary(await probeCloudflareFreeAccount(env,fixture([paid]).send));
 assert.equal(r.billing_read_available,true);assert.equal(r.account_free_entitlement_proven,false);
 assert(!Object.hasOwn(r,'account_plan_evidence'));assert(!JSON.stringify(r).includes('paid_or_trial_present'));
});

test('when the AI key is absent, existing deployment credential reads only account billing',async()=>{
 const f=fixture([free]),r=await probeCloudflareFreeAccount({CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:deploy},f.send);
 assert.equal(r.account_plan_evidence,'explicit_workers_free');assert.equal(r.billing_read,'deployment_credential');assert.equal(r.model_listed,false);assert.equal(r.candidate_for_native_binding,false);assert.equal(r.route_admitted,false);assert.equal(r.inference_sent,false);
 assert.equal(f.calls.length,1);assert(f.calls.every(x=>x.url.includes('/subscriptions?')&&x.opt.headers.Authorization==='Bearer '+deploy));
});
