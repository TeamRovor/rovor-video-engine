'use strict';
// Regression protection for the existing ROVOR native UI and the compact
// provider experience. This fixture does NOT call inference or use credentials.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const boardSource=fs.readFileSync(path.join(__dirname,'../dashboard/command-center/native-v8-9/live-quota-board.js'),'utf8');
const workload=fs.readFileSync(path.join(__dirname,'../dashboard/command-center/native-v8-9/workload-popup.css'),'utf8');
const providers=['groq','gemini','cloudflare-ai','mistral','nvidia','openrouter','sambanova','cohere','huggingface'];
function render(data,live,cloud=null,providerCatalog=null) {
 const window={}, document={getElementById:()=>({})};
 vm.runInNewContext(boardSource,{window,document,Date,Math,Number,String,Array,Map,Set});
 return window.ROVOR_QUOTA_BOARD.render(data,live,cloud,null,null,null,null,providerCatalog);
}
function nine() {
 return providers.map(provider=>({provider,name:provider,connection_count:1,enabled_count:1}));
}

test('compact nine-provider rings remain readable at desktop, tablet and phone widths',()=>{
 assert.match(boardSource,/\.rvq-overview\{display:grid;grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
 assert.match(boardSource,/@media\(max-width:1150px\)\{#rovor-workload-popup \.rvq-overview\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)\}\}/);
 assert.match(boardSource,/@media\(max-width:650px\)\{[\s\S]*?\.rvq-overview\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(boardSource,/\.rvq-overview \.rvq-ring\{width:68px;height:68px\}/);
 assert.match(boardSource,/\.rvq-overview-name\{[^\n]*font:700 12px/);
 assert.match(boardSource,/\.rvq-overview-tile:hover,.*\.rvq-overview-tile:focus-visible/);
});

test('cloud Workload paints nine unknown-safe provider tiles immediately before async refresh',()=>{
 const source=boardSource.slice(boardSource.indexOf(' async function sync(){'));
 const immediate=source.indexOf('updateBoard(original,render(null,false,null),slot)');
 const network=source.indexOf("read('/api/hud/omniroute?period=24h'");
 assert(immediate>=0,'must paint placeholder using the same read-only nine-provider renderer');
 assert(network>immediate,'unknown-safe UI must appear before waiting for network reads');
 const html=render(null,false,null);
 assert.equal((html.match(/class="rvq-overview-tile"/g)||[]).length,9);
 assert.match(html,/NO FRESH REPORT · IDENTITIES ONLY/);
 assert.doesNotMatch(html,/FRESH OMNIROUTE INVENTORY/);
});

test('all nine original provider reports stay present and accessible in collapsible sections',()=>{
 const cloud={execution_source:'cloud_provider',observed_at:Date.now(),
  providers:providers.map(provider=>({provider,credentials_configured:true,admission:'disabled_pending_verification',online_verified:false}))};
 const html=render(null,false,cloud);
 assert.equal((html.match(/class="rvq-overview-tile"/g)||[]).length,9);
 assert.equal((html.match(/class="rvq-provider"/g)||[]).length,9);
 assert.equal((html.match(/class="rvq-provider-details"/g)||[]).length,9);
 assert.equal((html.match(/data-rvq-open-slot="/g)||[]).length,9);
 assert.equal((html.match(/role="img" aria-label="Provider quota unknown"/g)||[]).length,18);
 assert.match(html,/id="rvq-connections"/);
 assert.match(html,/id="rvq-review"/);
 assert.match(html,/id="rvq-team"/);
 assert.match(html,/id="rvq-reports"/);
 assert.match(html,/OWNER PASS \/ FAIL REVIEWS/);
 assert.match(html,/DATA SOURCES & VERIFICATION RULES/);
 assert.match(html,/NO FRESH REPORT|CLOUD LEDGER ONLY/);
});

test('Cloudflare HUD renders nine monitored provider identities without inventing cloud or Mac connections',()=>{
 const html=render(null,false,null);
 assert.equal((html.match(/class="rvq-overview-tile"/g)||[]).length,9);
 assert.equal((html.match(/class="rvq-provider"/g)||[]).length,9);
 for(const provider of providers)assert.match(html,new RegExp('data-rvq-slot="'+provider+':1"'));
 assert.match(html,/NO FRESH REPORT · IDENTITIES ONLY/);
 assert.match(html,/nine provider identities shown as UNVERIFIED placeholders/);
 assert.match(html,/REPORTED CONNECTION SLOTS<\/span><strong class="rvq-stat-value">—<\/strong>/);
 assert.match(html,/NOT verified connections, credentials, online models/);
 assert.equal((html.match(/role="img" aria-label="Provider quota unknown"/g)||[]).length,18);
 assert.doesNotMatch(html,/SETUP \/ REVIEW 9/);
 assert.doesNotMatch(html,/CLOUD LEDGER ONLY|FRESH OMNIROUTE INVENTORY/);
});
test('cloud-only usage keeps all nine instruments when only two provider keys are configured',()=>{
 const now=Date.now();
 const cloud={execution_source:'cloud_provider',observed_at:now,
  providers:[
   {provider:'openrouter',credentials_configured:true,recorded_24h:{requests:4},
    admission:'disabled_pending_verification'},
   {provider:'gemini',credentials_configured:true,recorded_24h:{requests:0}},
   {provider:'groq',credentials_configured:false,recorded_24h:null}
  ]};
 const html=render(null,false,cloud);
 assert.equal((html.match(/class="rvq-overview-tile"/g)||[]).length,9);
 assert.equal((html.match(/class="rvq-provider"/g)||[]).length,9);
 for(const provider of providers)assert.match(html,new RegExp('data-rvq-slot="'+provider+':1"'));
 assert.match(html,/4 recorded cloud requests \/ 24h/);
 assert.match(html,/0 recorded cloud requests \/ 24h/);
 assert.match(html,/Cloud usage not reported/);
 assert.match(html,/CLOUD LEDGER ONLY/);
 assert.match(html,/REPORTED CONNECTION SLOTS<\/span><strong class="rvq-stat-value">—<\/strong>/);
 assert.doesNotMatch(html,/REPORTED CONNECTION SLOTS<\/span><strong class="rvq-stat-value">9<\/strong>/);
});

test('cloud status with no configured credentials retains nine unknown-safe meters',()=>{
 const cloud={execution_source:'cloud_provider',observed_at:Date.now(),providers:[]};
 const html=render(null,false,cloud);
 assert.equal((html.match(/class="rvq-overview-tile"/g)||[]).length,9);
 assert.match(html,/Cloud usage not reported/);
 assert.match(html,/QUOTA UNKNOWN/);
 assert.doesNotMatch(html,/0 recorded cloud requests/);
});

test('authenticated OpenRouter free-model daily requests appear in nine-provider HUD without Mac',()=>{
 const now=Date.now(),reset=(Math.floor(now/86400000)+1)*86400000;
 const catalog={source:'cloudflare_site_catalog_bridge',mac_required:false,
  providers:providers.map(provider=>provider==='openrouter'?{
   provider,catalog_source:'direct_provider',status:'catalog_received',
   direct_setup_blocker:null,free_model_daily_requests:{
    used:12,limit:50,remaining:38,observed_at:now,resets_at:reset,
    source:'authenticated_openrouter_key_free_model_daily_requests',
    scope:'provider_account'}
  }:{provider,free_model_daily_requests:null})};
 const html=render(null,false,null,catalog);
 assert.equal((html.match(/class="rvq-overview-tile"/g)||[]).length,9);
 assert.match(html,/--rvq-angle:24.0%/);
 assert.match(html,/38 requests left/);
 assert.match(html,/CLOUD ACCOUNT LIMIT/);
 assert.equal((html.match(/role="progressbar"/g)||[]).length,2);
 const bogus={...catalog,providers:catalog.providers.map(p=>p.provider==='openrouter'?{
   ...p,free_model_daily_requests:{...p.free_model_daily_requests,remaining:39}}:p)};
 assert.doesNotMatch(render(null,false,null,bogus),/--rvq-angle:24.0%/);
 const missingReset={...catalog,providers:catalog.providers.map(p=>p.provider==='openrouter'?{
   ...p,free_model_daily_requests:{...p.free_model_daily_requests,resets_at:null}}:p)};
 assert.match(render(null,false,null,missingReset),/38 requests left/);
 const stale={...catalog,providers:catalog.providers.map(p=>p.provider==='openrouter'?{
   ...p,free_model_daily_requests:{...p.free_model_daily_requests,observed_at:now-61*60000}}:p)};
 assert.doesNotMatch(render(null,false,null,stale),/--rvq-angle:24.0%/);
});

test('fresh observed empty Mac connections never turn into fake live connection slots',()=>{
 const now=new Date().toISOString();
 const html=render({snapshot_at:now,connections:[],quota:{records:[]}},true,null);
 assert.equal((html.match(/class="rvq-provider"/g)||[]).length,0);
 assert.doesNotMatch(html,/IDENTITIES ONLY/);
});

test('one provider with actual Mac limit receipts is not nine verified providers',()=>{
 const now=new Date();
 const data={
  source:'local_omniroute_read_only_bridge',period:'24h',snapshot_at:now.toISOString(),
  connections:nine(),connection_slots:providers.map(provider=>({provider,account_slot:1,enabled:true})),
  quota:{records:[{provider:'openrouter',account_slot:1,model_id:'free_daily',used:10,total:50,
     used_percent:20,unit:'requests',fetched_at:now.toISOString(),
     reset_at:new Date(now.getTime()+3600000).toISOString()}]},models:[]
 };
 const html=render(data,true);
 assert.match(html,/CONNECTION SLOTS WITH MAC LIMIT DATA/);
 assert.match(html,/1 \/ 9/);
 assert.match(html,/Limit records: 1/);
 assert.match(html,/--rvq-angle:20.0%/);
 assert.match(html,/aria-label="Provider quota unknown"/);
 assert.doesNotMatch(html,/GATEWAY ENABLED · ACTIVE MODEL/);
});

test('stale telemetry is not described as proof a provider is offline',()=>{
 const html=render({connections:nine(),quota:{records:[]}},false);
 assert.match(html,/MAC REPORT STALE/);
 assert.match(html,/TELEMETRY STALE/);
 assert.doesNotMatch(boardSource,/!live\?'DISCONNECTED'/);
});

test('workload preview buttons and rows stay finger-sized without losing the design',()=>{
 assert.match(workload,/#workloadPanel \.wl-compact-tabs button\{[^\n]*min-height:44px/);
 assert.match(workload,/#workloadPanel \.wl-compact-row\{[^\n]*min-height:44px/);
 assert.match(workload,/#workloadPanel \.wl-compact-status\{font-size:11px/);
 assert.match(workload,/#workloadPanel \.wl-compact-name\{white-space:normal;[^\n]*font-size:12px/);
 assert.match(workload,/#rovor-workload-popup \.wl-period \.wl-button\{min-height:44px/);
});

test('traffic and allowance instruments use different visual hierarchy',()=>{
 const now=new Date().toISOString();
 const data={source:'local_omniroute_read_only_bridge',period:'24h',
  snapshot_at:now,request_count:1,usage_coverage:'complete_aggregate',
  connections:nine(),models:[{provider:'groq',name:'test',requests:1,tokens:12}],
  quota:{records:[]}};
 const html=render(data,true);
 assert.match(html,/MAC TRAFFIC/);
 assert.match(html,/QUOTA USED/);
 assert.match(html,/class="rvq-ring rvq-ring-traffic"/);
 assert.match(html,/Provider quota unknown/);
 assert.match(boardSource,/\.rvq-overview \.rvq-ring-traffic\{width:48px;height:48px/);
});

test('authenticated catalog receipt is shown separately from cloud model permission',()=>{
 const now=Date.now(), cloud={execution_source:'cloud_provider',observed_at:now,
  providers:providers.map(provider=>({provider,credentials_configured:true,
   admission:'disabled_pending_verification',
   catalog_connection:{state:provider==='groq'?'authenticated':'stale',observed_at:now}}))};
 const html=render(null,false,cloud);
 assert.match(html,/API CATALOG AUTHENTICATED · inference separate/);
 assert.match(html,/LAST CATALOG CHECK STALE/);
 assert.match(html,/CLOUD VERIFICATION PENDING/);
 assert.equal((html.match(/class="rvq-overview-source">API CATALOG AUTHENTICATED · inference separate/g)||[]).length,1);
 assert.equal((html.match(/class="rvq-overview-source">LAST CATALOG CHECK STALE/g)||[]).length,8);
 const missing=render(null,false,{...cloud,observed_at:now-3600000});
 assert.doesNotMatch(missing,/API CATALOG AUTHENTICATED · inference separate/);
});

test('attention filter covers fresh actionable gates without treating idle or stale as blocked',()=>{
 const now=Date.now();
 const cloud={execution_source:'cloud_provider',observed_at:now,providers:providers.map(provider=>({
  provider,credentials_configured:true,dispatch_gate:{reason:provider==='groq'?'missing_secret':provider==='openrouter'?'paid_route_denied':'no_matching_unattempted_job'}
 }))};
 const html=render(null,false,cloud);
 assert.match(html,/SETUP \/ REVIEW 1/);
 assert.match(html,/data-rvq-filter="attention"/);
 assert.equal((html.match(/data-rvq-attention="true"/g)||[]).length,1);
 assert.equal((html.match(/data-rvq-attention="false"/g)||[]).length,8);
 assert.match(boardSource,/\.rvq-overview-controls button\{min-height:44px/);
 const old=render(null,false,{...cloud,observed_at:now-3600000});
 assert.doesNotMatch(old,/SETUP \/ REVIEW 1/);
 assert.doesNotMatch(old,/data-rvq-attention="true"/);
});

test('home Workload preview uses authenticated same-origin nine-provider call receipts, not archived model samples',()=>{
 const js=fs.readFileSync(path.join(__dirname,'../dashboard/command-center/native-v8-9/workload-popup.js'),'utf8');
 assert.match(js,/fetch\('\/api\/hud\/omniroute\/hosted-usage\?view=summary'/);
 assert.match(js,/credentials:'same-origin',cache:'no-store'/);
 assert.match(js,/data-wl-compact-provider/);
 assert.match(js,/LOGGED SUCCESSES/);
 assert.match(js,/REQUEST LOG ≠ QUOTA OR VERIFIED MODEL ADMISSION/);
 assert.match(js,/NOT ZERO/);
 assert.match(js,/Owner-published Mac observation, not a live connection or inference proof/);
 assert.match(js,/NO VERIFIED LIVE MODEL TELEMETRY/);
 assert.match(workload,/#workloadPanel \.wl-home-provider-grid\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(workload,/#workloadPanel \.wl-home-provider\{[^\n]*min-height:55px/);
});

const homeSource=fs.readFileSync(path.join(__dirname,'../dashboard/command-center/native-v8-9/workload-popup.js'),'utf8');
function readHome(doc,now){
 const window={};
 vm.runInNewContext(homeSource,{window,Date,Math,Number,Array,Set,Map});
 return window.ROVOR_WORKLOAD.readHomeUsage(doc,now);
}
function homeFixture(now){
 return {source:'hosted_omniroute_saved_usage',window:'retained_current_connections',connection_checks_excluded:true,
  observed_at:now,providers:['gemini','groq','mistral','nvidia','cloudflare-ai','openrouter','cohere','sambanova','huggingface']
   .map((provider,i)=>({provider,calls:i<2?i+2:0,ok:i<2?i+1:0,tokens:0,limits:provider==='groq'?
    [{key:'requests_per_day',total:20,left:17,used:3,reset:now+60000,currency:null}]:[]}))};
}
test('home provider snapshot derives only actual hosted calls and distinct allowance',()=>{
 const now=Date.now(),output=readHome(homeFixture(now),now);
 assert.equal(output.providers.length,9);
 assert.equal(output.active,2);
 assert.equal(output.attempts,5);
 assert.equal(output.successes,3);
 assert.equal(output.providers.find(p=>p.id==='cloudflare').attempts,0);
 assert.equal(output.providers.find(p=>p.id==='groq').limits[0].left,17);
 assert.equal(output.coverage,'complete');
});
test('home hosted read marks partial/dates rather than inventing missing provider data; rejects invalid records',()=>{
 const now=Date.now(),base=homeFixture(now);
 const partial=readHome({...base,providers:base.providers.slice(0,1)},now);
 assert.equal(partial.coverage,'partial');assert.equal(partial.providers.length,1);assert.equal(partial.attempts,2);
 assert.equal(readHome({...base,observed_at:now-3600000},now).observed_at,now-3600000);
 const cases=[
  {...base,source:'local_omniroute_read_only_bridge'},
  {...base,connection_checks_excluded:false},
  {...base,window:'pacific_day'},
  {...base,providers:[]},
  {...base,providers:[...base.providers.slice(0,8),base.providers[0]]},
  {...base,providers:base.providers.map((p,i)=>i===0?{...p,ok:40}:p)},
  {...base,observed_at:now+90000},
  {...base,providers:base.providers.map((p,i)=>i===1?{...p,limits:[{...p.limits[0],key:'invented'}]}:p)},
  {...base,providers:base.providers.map((p,i)=>i===1?{...p,limits:[{...p.limits[0],left:21}]}:p)},
 ];
 for(const x of cases)assert.equal(readHome(x,now),null);
});

test('different model allowances are never conflated into one provider-wide ring',()=>{
 const now=Date.now(),stamp=new Date(now).toISOString();
 const a={provider:'groq',account_slot:1,model_id:'model-a',used:5,total:20,used_percent:25,
   unit:'requests',fetched_at:stamp,reset_at:new Date(now+3600000).toISOString()};
 const data={connections:[{provider:'groq',name:'groq',connection_count:1,enabled_count:1}],
   quota:{records:[a,{...a,model_id:'model-b',used:2,total:10,used_percent:20}]}};
 const html=render(data,true);
 const tile=html.slice(html.indexOf('class="rvq-overview-tile"'),html.indexOf('id="rvq-review"'));
 assert.match(tile,/MULTIPLE MODEL LIMITS/);
 assert.match(tile,/2 separate limits/);
 assert.doesNotMatch(tile,/role="progressbar"/);
 assert.match(html,/model-a/);
 assert.match(html,/model-b/);
 const one=render({...data,quota:{records:[a]}},true);
 assert.match(one,/MAC MODEL LIMIT/);
 assert.match(one,/MODEL · model-a/);
 assert.match(html,/25\.0%/);
 assert.match(html,/20\.0%/);
});

test('fresh private review receipts give a truthful sample, not a claimed queue total',()=>{
 const now=Date.now();
 const cloud={execution_source:'cloud_provider',observed_at:now,
  providers:providers.map(provider=>({provider,credentials_configured:true})),
  attempts:[
   {id:'r1',provider:'groq',status:'needs_review',human_review:'not_recorded',started_at:now-1000,employee:'Mike',title:'Audit draft'},
   {id:'r1',provider:'groq',status:'needs_review',human_review:'not_recorded',started_at:now-1000,employee:'Mike',title:'Duplicated draft'},
   {id:'r2',provider:'groq',status:'needs_review',human_review:'passed',started_at:now-2000,title:'Approved draft'},
   {id:'r3',provider:'groq',status:'needs_review',human_review:'not_recorded',started_at:now-3000,job_id:'canary-test',title:'Canary draft'}
  ]};
 const html=render(null,false,cloud);
 const review=html.slice(html.indexOf('id="rvq-review"'),html.indexOf('id="rvq-team"'));
 assert.match(html,/REVIEW · 1\+/);
 assert.match(review,/1 returned cloud receipt awaiting PASS \/ FAIL/);
 assert.match(review,/Audit draft/);
 assert.doesNotMatch(review,/Duplicated draft|Canary draft|Approved draft/);
 assert.match(review,/not the complete private owner queue/);
 assert.match(review,/https:\/\/rovor-hud-telemetry\.rovordigital\.workers\.dev\/workforce-review\.html/);
 assert.doesNotMatch(review,/chatgpt\.site|owner-private Site/);
 const stale=render(null,false,{...cloud,observed_at:now-600000});
 assert.match(stale,/No fresh private cloud review sample/);
 const incomplete=render(null,false,{...cloud,attempts:undefined});
 assert.match(incomplete,/No fresh private cloud review sample/);
 assert.doesNotMatch(stale,/REVIEW · 1/);
});

test('cloud verification gates stay distinct from Mac and paid-route safety',()=>{
 const cloud={execution_source:'cloud_provider',observed_at:Date.now(),
  providers:[
   {provider:'groq',credentials_configured:true,admission:'eligibility_expired'},
   {provider:'openrouter',credentials_configured:true,admission:'disabled_pending_verification'},
   {provider:'gemini',credentials_configured:true,admission:'eligible',dispatch_gate:{reason:'paid_route_denied'}}
  ]};
 const html=render(null,false,cloud);
 assert.match(html,/CLOUD ELIGIBILITY EXPIRED/);
 assert.match(html,/CLOUD VERIFICATION PENDING/);
 assert.match(html,/SETUP \/ REVIEW 2/);
 assert.equal((html.match(/data-rvq-attention="true"/g)||[]).length,2);
 // Six additional monitored provider tiles have no fabricated usage or setup gate.
 assert.equal((html.match(/data-rvq-attention="false"/g)||[]).length,7);
});

test('Mac report age is explicit and stale inventory never implies live quota',()=>{
 const data={connections:nine(),quota:{records:[]},
  snapshot_at:new Date(Date.now()-3*3600000-5*60000).toISOString()};
 const stale=render(data,false);
 assert.match(stale,/Mac last report · 3h 5m ago/);
 assert.match(stale,/cached inventory only; do not infer current traffic or quota/);
 assert.match(stale,/MAC REPORT STALE/);
 const fresh=render({...data,snapshot_at:new Date().toISOString()},true);
 assert.match(fresh,/Mac last report · under 1 minute ago/);
 assert.match(fresh,/Mac telemetry accepted/);
 const missing=render({connections:nine()},false);
 assert.match(missing,/Mac last-report time unknown/);
 const future=render({...data,snapshot_at:new Date(Date.now()+120000).toISOString()},false);
 assert.match(future,/Mac reporter clock is ahead · freshness uncertain/);
});

test('quota coverage counts observed connection slots, not provider names or stray records',()=>{
 const now=new Date(), base={provider:'groq',account_slot:1,model_id:'model-a',
  used:1,total:2,used_percent:50,unit:'requests',fetched_at:now.toISOString(),
  reset_at:new Date(now.getTime()+3600000).toISOString()};
 const data={connections:[
   {provider:'groq',name:'Groq',connection_count:2,enabled_count:2},
   {provider:'openrouter',name:'OpenRouter',connection_count:1,enabled_count:1}],
   quota:{records:[base,{...base,model_id:'model-b'},
     {...base,provider:'ghost-provider',account_slot:17}]}};
 const html=render(data,true);
 assert.match(html,/CONNECTION SLOTS WITH MAC LIMIT DATA/);
 assert.match(html,/1 \/ 3/);
 assert.match(html,/Limit records: 2/);
 assert.doesNotMatch(html,/3 \/ 3/);
});

function modelUsageFixture(){
 const now=Date.now();
 const data={source:'local_omniroute_read_only_bridge',period:'24h',snapshot_at:new Date(now).toISOString(),
  transport:{connection:'fresh'},request_usage:{source:'omniroute_durable_call_logs',freshness:'fresh',coverage:'complete',
    observed_at:new Date(now).toISOString(),providers:['gemini','groq','mistral','nvidia','cloudflare','openrouter','cohere','sambanova','huggingface']
    .map((provider,i)=>({provider,configured:true,attempts_pacific_day:i<2?i+2:0,successes_pacific_day:i<2?i+1:0}))}};
 const u=data.request_usage;
 u.pacific_day_start=new Date(now-3600000).toISOString();
 u.pacific_day_reset=new Date(now+3600000).toISOString();
 for(const p of u.providers)p.models=[];
 const m={model_id:'sample/model:free',attempts_pacific_day:2,successes_pacific_day:1,failures_pacific_day:1,
   input_tokens_recorded_pacific_day:17,input_tokens_coverage_pacific_day:'partial',
   output_tokens_recorded_pacific_day:null,output_tokens_coverage_pacific_day:'unknown'};
 u.providers.find(p=>p.provider==='cloudflare').models=[m];
 u.providers.find(p=>p.provider==='cloudflare').attempts_pacific_day=2;
 const catalog={source:'cloudflare_site_catalog_bridge',mac_required:false,providers:providers.map(provider=>({
   provider,status:'catalog_received',freshness:'fresh',checked_at:new Date(now).toISOString(),
   models:provider==='cloudflare-ai'||provider==='groq'?[m.model_id]:[]
 }))};
 const panel=()=>render(data,true,null,catalog).split('id="rvq-models"')[1].split('</details>')[0];
 return {data,u,m,catalog,panel};
}
test('model search pairs exact provider and ID, preserves missing tokens and never promotes a catalog entry',()=>{
 const {panel,u,m}=modelUsageFixture();
 const html=panel();
 assert.match(html,/1–2 of 2 models/);
 assert.match(html,/Cloudflare Workers AI · Catalog.*2 attempts · 1 succeeded · 1 failed/);
 assert.match(html,/Tokens in 17 \(partial\) · out —/);
 assert.match(html,/Groq · Catalog.*Usage not reported/);
 assert.doesNotMatch(html,/quota used|requests left|online verified/i);
 m.successes_pacific_day=0;m.failures_pacific_day=0;m.attempts_pacific_day=0;
 m.input_tokens_recorded_pacific_day=0;m.input_tokens_coverage_pacific_day='complete';
 assert.match(panel(),/0 attempts · 0 succeeded · 0 failed.*Tokens in 0/);
 m.failures_pacific_day=1;
 assert.doesNotMatch(panel(),/0 attempts/);
 u.providers[0]=u.providers[1];
 assert.match(panel(),/Daily call log unavailable/);
});
test('model search discards stale totals, expired days, bad rows and unsafe identifiers',()=>{
 for(const mutate of [
   ({data})=>data.transport.connection='stale',
   ({u})=>u.pacific_day_reset=new Date(Date.now()-1).toISOString(),
   ({u})=>u.observed_at=new Date(Date.now()-3600000).toISOString(),
   ({m})=>m.failures_pacific_day=9,
   ({m})=>m.model_id='connection-test',
   ({m})=>m.model_id='<script>alert(0)</script>'
 ]){
   const f=modelUsageFixture();mutate(f);
   assert.doesNotMatch(f.panel(),/2 attempts|<script>|connection-test/);
 }
});
test('in-memory history supports search, pagination, validation and removal without a network call',async()=>{
 const listeners={},window={},box={innerHTML:'',querySelectorAll:()=>[]},panel={innerHTML:''};
 const document={getElementById:()=>null,createElement:()=>({}),head:{append(){}},
   addEventListener:(name,cb)=>(listeners[name]??=[]).push(cb),querySelector:()=>panel};
 vm.runInNewContext(boardSource,{window,document,Date,Math,Number,String,Array,Map,Set});
 window.ROVOR_QUOTA_BOARD.render(null,false);
 const root={querySelector:()=>box};
 const field=selector=>({closest:()=>root,matches:s=>s===selector});
 const file=field('[data-model-file]');
 const usage={attempts:3,succeeded:2,failed:1,input_tokens:10,output_tokens:15,tokens:25};
 const doc={schema:'rovor.omniroute.usage-snapshot.v1',mode:'read_only_snapshot',generated_at:new Date().toISOString(),
   counts:{ids_in_report:9},totals:{provider_models:{attempts:27,succeeded:18,failed:9,input_tokens:90,output_tokens:135}},
   models:providers.map((provider,i)=>({provider,model:'test-'+i,usage,private_field:'NEVER_RENDER'}))};
 const load=async value=>{
   file.files=[{size:1000,text:async()=>JSON.stringify(value)}];
   await listeners.change[0]({target:file});
 };
 await load({...doc,models:[...doc.models.slice(1),doc.models[1]]});
 assert.match(panel.innerHTML,/role="alert"/);
 await load({...doc,totals:{}});
 assert.match(panel.innerHTML,/role="alert"/);
 await load(doc);
 assert.match(panel.innerHTML,/History only.*27 attempts.*1–8 of 9 models/);
 assert.doesNotMatch(panel.innerHTML,/NEVER_RENDER/);
 const press=(modelAct,offset)=>{
   const button={closest:()=>root,dataset:{modelAct,offset}};
   for(const handler of listeners.click)handler({target:{closest:s=>s==='[data-model-act]'?button:null}});
 };
 press('next',8);
 assert.match(box.innerHTML,/9–9 of 9 models/);
 listeners.input[0]({target:{...field('[data-model-query]'),value:'TEST-5'}});
 assert.match(box.innerHTML,/1–1 of 1 models.*OpenRouter.*test-5/);
 assert.doesNotMatch(box.innerHTML,/test-4/);
 press('clear');
 assert.doesNotMatch(panel.innerHTML,/History only|test-5/);
});

function accountFixture(){
 const now=Date.now(),stamp=new Date(now).toISOString(),reset=(Math.floor(now/86400000)+1)*86400000;
 const rec={provider:'openrouter',account_slot:1,model_id:'free_daily',used:0,total:50,remaining:50,
   unit:'provider units',fetched_at:stamp,reset_at:new Date(reset).toISOString(),evidence:'recent_authenticated_local_provider_cache'};
 const records=[rec,{...rec,model_id:'free_rpm',total:20,remaining:20,reset_at:null},
   {...rec,model_id:'credits',used:4,total:8,remaining:4,reset_at:null},
   {...rec,provider:'cloudflare-ai',model_id:'neurons',used:230,total:10000,remaining:9770}];
 const data={snapshot_at:stamp,connections:nine(),quota:{records}};
 const daily={source:'authenticated_openrouter_key_free_model_daily_requests',scope:'provider_account',
   observed_at:now,resets_at:reset,limit:50,used:7,remaining:43};
 const catalog={source:'cloudflare_site_catalog_bridge',mac_required:false,providers:providers.map(provider=>({
   provider,catalog_source:'direct_provider',status:'catalog_received',
   free_model_daily_requests:provider==='openrouter'?daily:null
 }))};
 return {data,daily,catalog,records};
}
test('gateway windows retain actual units and cannot fill a verified balance or credit meter',()=>{
 const {data}=accountFixture(),html=render(data,true);
 assert.match(html,/0 \/ 50 free requests today/);
 assert.match(html,/0 \/ 20 free requests this minute/);
 assert.match(html,/230 \/ 10,000 neurons used/);
 assert.match(html,/Estimated 9,770 neurons left/);
 assert.match(html,/Account balance unknown/);
 assert.doesNotMatch(html,/MODEL · (free_daily|free_rpm|credits|neurons)|role="progressbar"|50 requests left|AVAILABLE · VERIFIED METERS/);
});
test('authenticated account balance takes priority over conflicting local data',()=>{
 const {data,catalog}=accountFixture(),html=render(data,true,null,catalog);
 assert.match(html,/43 of 50 free requests left/);
 assert.doesNotMatch(html,/0 \/ 50 free requests today|50 requests left/);
 assert.match(html,/0 \/ 20 free requests this minute/);
 assert.match(html,/--rvq-angle:14.0%/);
});
test('account panel rejects stale minute readings, ambiguous slots and inconsistent totals',()=>{
 const {data,records,catalog}=accountFixture();
 records[1].fetched_at=new Date(Date.now()-61000).toISOString();
 records[3].remaining=4;
 records.push({...records[0]});
 catalog.providers.find(p=>p.provider==='openrouter').status='site_auth_denied';
 const html=render(data,true,null,catalog);
 assert.match(html,/Legacy Site check denied \(not the hosted gateway\)<\/strong> · OpenRouter/);
 assert.match(html,/<details><summary>Separate direct-check diagnostics<\/summary>/);
 assert.doesNotMatch(html,/free requests (this minute|today)|neurons used|43 of 50/);
 assert.doesNotMatch(render(data,false),/free requests this|neurons used/);
});
test('Groq reported headers retain independent reset windows and unknown is never zero',()=>{
 const q={unit:'requests',window:'day',limit:100,used:12,remaining:88,reset_at:null};
 const groq={source:'cloud_direct_groq',mac_required:false,observed_at:new Date().toISOString(),catalog:{
   source:'groq_api_models_catalog',state:'catalog_received',observed_at:new Date().toISOString(),requests_per_day:q,
   tokens_per_minute:{unit:'tokens',window:'minute',used:200,limit:1000,remaining:800,reset_at:null}}};
 const window={},document={getElementById:()=>({})};
 vm.runInNewContext(boardSource,{window,document,Date,Math,Number,String,Array,Map,Set});
 const view=()=>window.ROVOR_QUOTA_BOARD.render(null,false,null,null,null,null,groq);
 assert.match(view(),/88 of 100 requests left/);
 assert.match(view(),/800 of 1,000 tokens left/);
 groq.catalog.observed_at=new Date(Date.now()-65000).toISOString();
 assert.doesNotMatch(view(),/800 of 1,000 tokens left/);
 assert.match(view(),/88 of 100 requests left/);
 q.used=null;
 assert.doesNotMatch(view(),/88 of 100 requests left/);
});

test('stale execution cannot hide a separately verified current OpenRouter counter or revive old usage',()=>{
 const now=Date.now(), quota={status:'verified',scope:'account_free_daily_requests',unit:'requests',
  used:14,limit:50,remaining:36,observed_at:now,resets_at:null};
 const cloud={execution_source:'cloud_provider',observed_at:now-7200000,providers:[{provider:'openrouter',quota}]};
 assert.match(render(null,false,cloud),/36 of 50 free requests left/);
 quota.observed_at=now-3601000;
 assert.doesNotMatch(render(null,false,cloud),/36 of 50 free requests left/);
});
