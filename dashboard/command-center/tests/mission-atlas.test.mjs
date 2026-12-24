import {directOpenRouterAllowance,lastReportedOpenRouterAllowance,lastReportedHostedLimits,providerPublicGuidance} from '../native-v8-9/mission-atlas.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveAtlas,deriveHostedAtlas,groupLiveProviderRoutes,measuredHostedLimits,edgeWidth,atlasProvider,PROVIDERS,nodePosition} from '../native-v8-9/mission-atlas.mjs';
const now=Date.parse('2026-12-22T06:00:00Z');
function fixture(coverage='complete'){return {observed_at:now-500,coverage,providers:PROVIDERS.map((p,i)=>({id:p.id,configured:true,attempts:i,successes:Math.floor(i/2)}))}}
test('complete log gives exact volume and valid share; zero is measured separately',()=>{const m=deriveAtlas(fixture(),now);assert.equal(m.attempts,36);assert.equal(m.active,8);assert.equal(m.rows[0].state,'zero');assert.equal(m.rows[0].share,0);assert.equal(m.rows[8].attempts,8);assert.equal(m.rows[8].share,8/36);assert.equal(m.rows[8].successes,4);assert.equal(m.fresh,true);assert(edgeWidth(m.rows[8],m)>edgeWidth(m.rows[0],m));});
test('partial coverage shows measured totals but suppresses denominator-dependent shares',()=>{const m=deriveAtlas(fixture('partial'),now);assert.equal(m.attempts,36);assert(m.rows.every(p=>p.share===null));assert.equal(m.coverage,'partial')});
test('missing, stale, future, duplicate, malformed and inconsistent reports stay unknown',()=>{
 const cases=[null,{...fixture(),observed_at:now-91000},{...fixture(),observed_at:now+9000},{...fixture(),providers:fixture().providers.slice(0,8)}];
 for(const transform of [x=>x.providers[0].attempts=-1,x=>x.providers[0].successes=99,x=>x.providers[1].id=x.providers[0].id,x=>x.providers[0].configured='true']){const x=fixture();transform(x);cases.push(x)}
 for(const x of cases){const m=deriveAtlas(x,now);assert.equal(m.fresh,false);assert.equal(m.attempts,null);assert.equal(m.rows.length,9);assert(m.rows.every(p=>p.attempts===null&&p.state==='unknown'&&p.share===null));}
});
test('provider identity and graph anchors are stable; no geographic or availability claim',()=>{const m=deriveAtlas(fixture(),now);assert.equal(atlasProvider(m,'groq').label,'Groq');assert.equal(atlasProvider(m,'missing').id,'gemini');const coords=PROVIDERS.map((_,i)=>nodePosition(i));assert.equal(new Set(coords.map(p=>p.x+','+p.y)).size,9);assert(coords.every(p=>p.x>0&&p.x<100&&p.y>0&&p.y<100));});

test('hosted source retains true zero, absent providers, and dated allowance without Mac data',()=>{
 const q={key:'requests_per_day',total:100,left:91,used:9,reset:now-1000,currency:null};
 const report={source:'hosted_omniroute_saved_usage',window:'retained_current_connections',
  connection_checks_excluded:true,observed_at:now-1200000,providers:[
   {provider:'groq',calls:9,ok:8,tokens:25,limits:[q]},
   {provider:'cloudflare-ai',calls:0,ok:0,tokens:0,limits:[]}]};
 const m=deriveHostedAtlas(report,now);
 assert.equal(m.fresh,false);assert.equal(m.reported,2);assert.equal(m.active,1);assert.equal(m.coverage,'partial');
 assert.equal(m.attempts,9);assert.equal(atlasProvider(m,'cloudflare').attempts,0);
 assert.equal(atlasProvider(m,'gemini').attempts,null);assert.equal(atlasProvider(m,'groq').limits[0].expired,true);
 assert.equal(atlasProvider(m,'groq').share,null);
 for(const bad of [{...report,source:'local_omniroute_read_only_bridge'},{...report,connection_checks_excluded:false},
  {...report,providers:[report.providers[0],report.providers[0]]},
  {...report,providers:[{...report.providers[0],limits:[{...q,left:101}]}]}]){
  assert.equal(deriveHostedAtlas(bad,now).attempts,null);
 }
});

test('hosted detail is attached only to matching provider observation, exact logs reconcile',()=>{
 const report={source:'hosted_omniroute_saved_usage',window:'retained_current_connections',connection_checks_excluded:true,observed_at:now,
  providers:[{provider:'groq',calls:2,ok:1,tokens:9,limits:[]}],
  model_details:[{provider:'groq',at:now,usage:{coverage:'complete',models:[{id:'actual',calls:2,ok:1,input_tokens:4,output_tokens:5}]},
   catalog:{reported:2,complete:true,models:[{id:'gr/actual',free_tag:true},{id:'gr/other',free_tag:false}]}}]};
 const row=atlasProvider(deriveHostedAtlas(report,now),'groq');
 assert.equal(row.modelUsage[0].id,'actual');assert.equal(row.catalog.models.length,2);
 assert.equal(atlasProvider(deriveHostedAtlas({...report,model_details:[{...report.model_details[0],at:now-1}]},now),'groq').catalog,null);
 const bad={...report.model_details[0],usage:{coverage:'complete',models:[]}};
 assert.equal(atlasProvider(deriveHostedAtlas({...report,model_details:[bad]},now),'groq').modelUsage,null);
});

test('exact allowances exclude stale, expired, inconsistent and estimated balances',()=>{
 const q={key:'requests_per_day',total:50,left:36,used:14,reset:null,currency:null};
 const report={source:'hosted_omniroute_saved_usage',window:'retained_current_connections',connection_checks_excluded:true,observed_at:now,
 providers:[{provider:'groq',calls:14,ok:0,tokens:0,limits:[q,{...q,key:'tokens_per_minute',left:37}]},{provider:'cloudflare-ai',calls:0,ok:0,tokens:0,limits:[{...q,key:'neurons'}]}]};
 const measured=measuredHostedLimits(deriveHostedAtlas(report,now),now);
 assert.equal(measured.length,1);assert.equal(measured[0].left,36);
 assert.equal(measuredHostedLimits(deriveHostedAtlas(report,now+900001),now+900001).length,0);
 const expired={...report,providers:[{...report.providers[0],limits:[{...q,reset:now}]}]};
 assert.equal(measuredHostedLimits(deriveHostedAtlas(expired,now),now).length,0);
});

test('registered connection inventory displays actual configured and enabled counts independently of usage',()=>{
 const inv=PROVIDERS.map((p,i)=>({provider:p.id==='cloudflare'?'cloudflare-ai':p.id,connection_count:i===0?2:i===1?1:0,enabled_count:i===0?1:i===1?null:0}));
 const report={source:'hosted_omniroute_saved_usage',window:'retained_current_connections',connection_checks_excluded:true,observed_at:now-600000,providers:[],connection_inventory:inv};
 const m=deriveHostedAtlas(report,now);
 assert.equal(m.attempts,null);assert.equal(m.reported,0);assert.equal(m.connectionInventory.configured,2);assert.equal(m.connectionInventory.enabled,1);assert.equal(m.connectionInventory.enabledUnknown,1);
 assert.equal(atlasProvider(m,'gemini').connectionCount,2);assert.equal(atlasProvider(m,'groq').enabledCount,null);assert.equal(atlasProvider(m,'nvidia').connectionCount,0);
 const invalid=deriveHostedAtlas({...report,connection_inventory:inv.slice(1)},now);assert.equal(invalid.connectionInventory,null);
});

test('live model counts are separate from configured accounts and disappear when stale or STOPped',()=>{
 const result={state:'selectable',models:['groq/a','cloudflare-ai/@cf/model','openrouter/model:free'],observedAt:now};
 const g=groupLiveProviderRoutes(result,now);
 assert.equal(g.providers,3);assert.deepEqual(g.groups.get('cloudflare'),['cloudflare-ai/@cf/model']);
 assert.deepEqual(g.groups.get('gemini'),[]);assert.deepEqual(g.groups.get('groq'),['groq/a']);
 for(const invalid of [{...result,state:'stopped'},{...result,observedAt:now-45001},{...result,models:['unknown/example']},{...result,models:['groq/a','groq/a']}])assert.equal(groupLiveProviderRoutes(invalid,now),null);
});

test('direct OpenRouter free counter is displayed only as a fresh exact provider-account reading',()=>{
 const at=Date.parse('2026-12-23T13:32:00Z'),reset=Date.parse('2026-12-24T00:00:00Z');
 const ids=['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface'];
 const direct={provider:'openrouter',catalog_source:'direct_provider',status:'catalog_received',freshness:'fresh',direct_setup_blocker:null,free_model_daily_requests:{source:'authenticated_openrouter_key_free_model_daily_requests',scope:'provider_account',used:12,limit:50,remaining:38,observed_at:at,resets_at:reset}};
 const snapshot={source:'cloudflare_site_catalog_bridge',mac_required:false,providers:ids.map(provider=>provider==='openrouter'?direct:{provider})};
 assert.deepEqual(directOpenRouterAllowance(snapshot,at),{used:12,total:50,left:38,observedAt:at,reset});
 assert.equal(directOpenRouterAllowance(snapshot,at+900001),null);
 assert.equal(directOpenRouterAllowance({...snapshot,providers:snapshot.providers.map(p=>p.provider==='openrouter'?{...p,direct_setup_blocker:'no_provider_key'}:p)},at),null);
 assert.equal(directOpenRouterAllowance({...snapshot,providers:snapshot.providers.map(p=>p.provider==='openrouter'?{...p,free_model_daily_requests:{...p.free_model_daily_requests,remaining:39}}:p)},at),null);
});

test('optional provider guidance uses fixed official sources and never asserts an account entitlement',()=>{
 for(const id of ['gemini','groq','openrouter','cloudflare','nvidia','mistral','cohere','sambanova','huggingface']){
  const g=providerPublicGuidance(id);assert(g.text&&g.url.startsWith('https://')&&g.reviewed==='2026-12-23');
 }
 assert.match(providerPublicGuidance('huggingface').text,/no included credits/);
 assert.equal(providerPublicGuidance('__proto__'),null);
});


test('independent account quota does not require successful model catalogue; stale balances are dated only',()=>{
 const at=Date.parse('2026-12-24T13:00:00Z'),reset=Date.parse('2026-12-25T00:00:00Z'),ids=['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface'];
 const counter={source:'authenticated_openrouter_key_free_model_daily_requests',scope:'provider_account',used:9,limit:50,remaining:41,observed_at:at,resets_at:reset};
 const doc={source:'cloudflare_site_catalog_bridge',mac_required:false,providers:ids.map(provider=>provider==='openrouter'?{provider,catalog_source:'direct_provider',status:'upstream_unavailable',freshness:'fresh',direct_setup_blocker:null}:{provider}),
 openrouter_account_quota:{source:'private_openrouter_account_quota',state:'ready',current:counter,last_observed:counter,checked_at:at,model_called:false}};
 assert.equal(directOpenRouterAllowance(doc,at).left,41);
 assert.equal(directOpenRouterAllowance(doc,at+900001),null);
 assert.equal(lastReportedOpenRouterAllowance(doc,at+900001).left,41);
 assert.equal(lastReportedOpenRouterAllowance(doc,reset),null);
 assert.equal(lastReportedOpenRouterAllowance({...doc,openrouter_account_quota:{...doc.openrouter_account_quota,state:'provider_auth_denied'}},at+900001),null);
 const failed={...doc,openrouter_account_quota:{...doc.openrouter_account_quota,state:'provider_rate_limited',current:null,checked_at:at+600000}};
 assert.equal(directOpenRouterAllowance(failed,at+600000),null);assert.equal(lastReportedOpenRouterAllowance(failed,at+600000).left,41);
});
test('historical daily allowance is explicitly separate and minute readings expire quickly',()=>{
 const at=Date.parse('2026-12-24T13:00:00Z'),daily={key:'requests_per_day',used:5,total:20,left:15,reset:at+3600000,currency:null},minute={key:'tokens_per_minute',used:10,total:100,left:90,reset:at+60000,currency:null};
 const report={source:'hosted_omniroute_saved_usage',window:'retained_current_connections',connection_checks_excluded:true,observed_at:at,providers:[{provider:'groq',calls:5,ok:5,tokens:10,limits:[daily,minute]}]};
 assert.equal(measuredHostedLimits(deriveHostedAtlas(report,at),at).length,2);
 assert.equal(measuredHostedLimits(deriveHostedAtlas(report,at+60001),at+60001).length,1);
 const stale=deriveHostedAtlas(report,at+900001);assert.equal(measuredHostedLimits(stale,at+900001).length,0);
 assert.equal(lastReportedHostedLimits(stale,at+900001).length,1);assert.equal(lastReportedHostedLimits(stale,at+900001)[0].left,15);
 assert.equal(lastReportedHostedLimits(deriveHostedAtlas(report,at+3600001),at+3600001).length,0);
});

import {hostedRefreshSummary} from '../native-v8-9/mission-atlas.mjs';
test('registered VPS refresh lease states distinguish verified read, STOP, due time and unconfirmed backoff',()=>{
 const a=now-1000,report={source:'hosted_omniroute_saved_usage',window:'retained_current_connections',connection_checks_excluded:true,refresh:{source:'registered_vps_usage_refresh_lease',state:'last_refresh_confirmed',last_attempt_at:a,next_eligible_at:a+600000}};
 const fmt=t=>String(t);
 assert.equal(hostedRefreshSummary(report,now,fmt),'Automatic VPS refresh confirmed at '+a+'. Next eligible after '+(a+600000)+'; actual scheduler timing may vary.');
 assert.match(hostedRefreshSummary(report,a+600001,fmt),/eligible now; completion is not confirmed/);
 assert.match(hostedRefreshSummary({...report,refresh:{...report.refresh,state:'stopped'}},now,fmt),/paused by STOP/);
 const backoff={...report,refresh:{...report.refresh,state:'refresh_unconfirmed_backoff',next_eligible_at:a+1200000}};
 assert.match(hostedRefreshSummary(backoff,now,fmt),/not yet confirmed/);
 assert.doesNotMatch(hostedRefreshSummary(backoff,now,fmt),/confirmed at/);
 for(const broken of [{...report,source:'legacy_site'},{...report,refresh:{...report.refresh,next_eligible_at:a+1200000}},{...report,refresh:{...report.refresh,last_attempt_at:now+60001}},{...report,refresh:{...report.refresh,state:'arbitrary message'}}])assert.equal(hostedRefreshSummary(broken,now,fmt),null);
});
