import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyCatalogBridge} from '../integrations/hud-cloud/verify-cloud-provider-catalog-bridge.mjs';
import {CATALOG_PROVIDERS} from '../integrations/hud-cloud/cloud-provider-catalog-bridge.mjs';

const NOW=Date.parse('2026-12-05T12:00:00.000Z');
const AT=NOW-1000;
const DAY=86400000;
function fixture(at=AT){
 return {source:'cloudflare_site_catalog_bridge',mac_required:false,
  provider_count:9,inference_online_verified_count:0,
  site_d1_verified_count:0,direct_catalog_received_count:1,
  providers:CATALOG_PROVIDERS.map(provider=>{
   const direct=provider==='openrouter';
   return {provider,status:direct?'catalog_received':'never_checked',
    freshness:direct?'fresh':'stale_or_unavailable',
    catalog_source:direct?'direct_provider':'original_site',
    direct_setup_blocker:direct?null:'no_provider_key',direct_error_category:null,
    site_d1_verified:false,free_billing_verified:false,quota_verified:false,
    canary_verified:false,inference_online_verified:false,models:[],model_count:0,
    checked_at:direct?new Date(at).toISOString():null,
    free_model_daily_requests:direct?{used:2,limit:50,remaining:48,
     observed_at:at,resets_at:(Math.floor(at/DAY)+1)*DAY,
     source:'authenticated_openrouter_key_free_model_daily_requests',
     scope:'provider_account'}:null};
  })};
}
const router=data=>data.providers.find(p=>p.provider==='openrouter');
const verify=data=>verifyCatalogBridge('r'.repeat(40),async(_url,init)=>
 init.headers.Authorization?Response.json(data):new Response(null,{status:401}),
 {attempts:1});

test('release proof verifies counter shape but exposes only availability, never account values or admission',async t=>{
 t.mock.method(Date,'now',()=>NOW);
 const data=fixture();
 for(const remaining of [48,0]){
  router(data).free_model_daily_requests.used=50-remaining;
  router(data).free_model_daily_requests.remaining=remaining;
  const proof=await verify(data);
  assert.equal(proof.openrouter_free_request_counter_available,true);
  assert.equal(proof.verified_online_inference_providers,0);
  assert.equal(proof.catalog_only,true);
  for(const field of ['remaining','resets_at','free_model_daily_requests','quota_credential_tag'])
   assert(!JSON.stringify(proof).includes(field));
 }
});

test('missing, expired, future and UTC-boundary counters never become current evidence',async t=>{
 t.mock.method(Date,'now',()=>NOW);
 for(const at of [NOW-15*60000-1,NOW+1,Math.floor(NOW/DAY)*DAY-1]){
  assert.equal((await verify(fixture(at))).openrouter_free_request_counter_available,false);
 }
 const absent=fixture();
 router(absent).free_model_daily_requests=null;
 assert.equal((await verify(absent)).openrouter_free_request_counter_available,false);
 delete router(absent).free_model_daily_requests;
 assert.equal((await verify(absent)).openrouter_free_request_counter_available,false);
});

test('release rejects malformed arithmetic, identity, provenance, timestamps and extra fields',async t=>{
 t.mock.method(Date,'now',()=>NOW);
 for(const patch of [{remaining:49},{remaining:-1},{limit:'50'},{limit:0},
  {source:'catalog'},{scope:'model'},{observed_at:AT-1},{resets_at:AT+1000},
  {unexpected:'not safe'}]){
  const data=fixture();
  Object.assign(router(data).free_model_daily_requests,patch);
  await assert.rejects(verify(data),/catalog_bridge_readback_invalid/);
 }
 const wrong=fixture();
 wrong.providers[0].free_model_daily_requests=router(wrong).free_model_daily_requests;
 await assert.rejects(verify(wrong),/catalog_bridge_readback_invalid/);
 const stale=fixture();
 router(stale).freshness='stale_or_unavailable';
 stale.direct_catalog_received_count=0;
 await assert.rejects(verify(stale),/catalog_bridge_readback_invalid/);
});

test('release proof verifies independent account counter without successful catalogue and never emits private values',async t=>{
 t.mock.method(Date,'now',()=>NOW);
 const data=fixture(),r=router(data),q=r.free_model_daily_requests;
 r.status='upstream_unavailable';r.free_model_daily_requests=null;data.direct_catalog_received_count=0;
 data.openrouter_account_quota={source:'private_openrouter_account_quota',state:'ready',current:q,last_observed:q,checked_at:AT,model_called:false};
 const proof=await verify(data);assert.equal(proof.openrouter_free_request_counter_available,true);assert.equal(proof.openrouter_independent_account_read_state,'ready');
 assert(!JSON.stringify(proof).includes('remaining'));assert(!JSON.stringify(proof).includes('resets_at'));
 data.openrouter_account_quota={...data.openrouter_account_quota,state:'provider_rate_limited',current:null,checked_at:NOW};
 assert.equal((await verify(data)).openrouter_free_request_counter_available,false);
 data.openrouter_account_quota.current=q;
 await assert.rejects(verify(data),/catalog_bridge_readback_invalid/);
});
