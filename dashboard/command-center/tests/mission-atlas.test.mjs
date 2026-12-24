import {directOpenRouterAllowance,providerPublicGuidance} from '../native-v8-9/mission-atlas.mjs';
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

 
// Small DOM harness exercises the component's actual button handlers and
// selection state without network, provider credentials, or a browser clipboard.
import {mountAtlas} from '../native-v8-9/mission-atlas.mjs';
function atlasFixture(clipboard){
 const doc={defaultView:{navigator:{clipboard}},activeElement:null};
 class Node{
  constructor(tag){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.dataset={};this.style={setProperty(){}};this.attributes={};this.events={};this.textContent='';this.value='';}
  append(...nodes){for(const n of nodes){n.parentElement=this;this.children.push(n);}}
  replaceChildren(...nodes){this.children=[];this.append(...nodes);}
  setAttribute(k,v){this.attributes[k]=String(v);}
  addEventListener(k,f){this.events[k]=f;}
  querySelector(s){return this.all(n=>s[0]==='.'&&n.className?.split(' ').includes(s.slice(1)))[0]||null;}
  all(predicate){return this.children.flatMap(n=>[...(predicate(n)?[n]:[]),...n.all(predicate)]);}
  focus(){doc.activeElement=this;}
  scrollIntoView(){}
  async click(){return (this.onclick||this.events.click)?.();}
 }
 doc.createElement=tag=>new Node(tag);doc.createElementNS=(_,tag)=>new Node(tag);
 const root=doc.createElement('main'),inspector=doc.createElement('aside');
 let clock=now;const used=[];
 const atlas=mountAtlas(root,{inspector,hostedOnly:true,now:()=>clock,onUseModel:model=>used.push(model)});
 const report={source:'hosted_omniroute_saved_usage',window:'retained_current_connections',connection_checks_excluded:true,observed_at:now,
  providers:[{provider:'groq',calls:2,ok:1,tokens:9,limits:[]}],
  model_details:[{provider:'groq',at:now,usage:{coverage:'complete',models:[{id:'actual/Exact-ID',calls:2,ok:1,input_tokens:4,output_tokens:5}]},
    catalog:{reported:1,complete:true,models:[{id:'groq/actual/Exact-ID',free_tag:true}]}}]};
 atlas.update(report);
 return {doc,root,inspector,atlas,used,report,advance:ms=>clock+=ms};
}
test('direct View models selection opens model results and focuses its summary without opening the keyboard',()=>{
 const f=atlasFixture();f.atlas.select('groq');
 const list=f.inspector.querySelector('.ma-model-list'),details=f.inspector.querySelector('.ma-model-details');
 assert.equal(details.open,true);
 assert.equal(f.doc.activeElement,details.children[0]);
 assert.equal(list.children[0].children[0].textContent,'actual/Exact-ID');
 // A passive identical report retains visible rows and focus.
 const first=list.children[0];f.atlas.update(f.report);assert.equal(list.children[0],first);
});
test('Copy ID sends the exact logged or catalog ID and only confirms after clipboard resolves',async()=>{
 let pending,received=[];const f=atlasFixture({writeText:id=>{received.push(id);return new Promise(resolve=>pending=resolve);}});
 f.atlas.select('groq');const list=f.inspector.querySelector('.ma-model-list');
 let b=list.children[0].children[2],op=b.click();
 assert.deepEqual(received,['actual/Exact-ID']);assert.equal(b.textContent,'Copy ID');assert.equal(b.disabled,true);
 pending();await op;assert.equal(b.textContent,'Copied');assert.equal(b.disabled,false);
 f.atlas.openModels('','catalog');b=list.children[0].children[2];op=b.click();
 assert.equal(received[1],'groq/actual/Exact-ID');pending();await op;assert.equal(b.textContent,'Copied');
});
test('clipboard rejection or missing API leaves an accessible manual copy path',async()=>{
 for(const clipboard of [undefined,{writeText:async()=>{throw Error('denied');}}]){
  const f=atlasFixture(clipboard);f.atlas.select('groq');
  const row=f.inspector.querySelector('.ma-model-list').children[0],b=row.children[2];
  await b.click();assert.equal(b.textContent,'Copy ID');assert.equal(b.disabled,false);
  assert.match(row.children[3].textContent,/Select and copy the model ID above/);
  assert.equal(row.children[3].attributes.role,'status');assert.equal(row.children[0].style.userSelect,'text');
 }
});
test('an expired live model click explains the next step and never invokes onUseModel',async()=>{
 const f=atlasFixture();f.atlas.select('groq');f.atlas.setLiveRoutes({state:'selectable',models:['groq/exact'],observedAt:now});
 const b=f.inspector.all(n=>n.attributes['aria-label']==='Open groq/exact in Ask AI')[0];
 await b.click();assert.deepEqual(f.used,['groq/exact']);
 f.advance(45001);await b.click();assert.deepEqual(f.used,['groq/exact']);
 const notice=f.inspector.all(n=>n.textContent.includes('This live check expired'))[0];
 assert(notice);assert.equal(notice.hidden,false);assert.equal(notice.attributes.role,'status');
});
