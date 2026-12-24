import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../dashboard/command-center/native-v8-9/live-quota-board.js',import.meta.url),'utf8');
function board(document={getElementById:()=>({})}) {
 const window={};
 vm.runInNewContext(source,{window,document,Date,Math,Number,String,Array,Map});
 return window.ROVOR_QUOTA_BOARD;
}

function refreshFixture(kind='tile'){
 let writes=0,current;
 const document={getElementById:()=>({}),activeElement:null};
 const make=()=>{
  const link={focused:false,matches:s=>s===(kind==='tile'?'a[data-rvq-open-slot]':'.rvq-jump-nav a'),
   getAttribute:k=>k==='data-rvq-open-slot'?'groq:1':k==='href'?'#rvq-reports':null,
   closest:()=>null,focus(options){assert.equal(options.preventScroll,true);this.focused=true;}};
  return {link,classList:{contains:()=>true},contains:n=>n===link,
   querySelectorAll:s=>s===(kind==='tile'?'a[data-rvq-open-slot]':'.rvq-jump-nav a')?[link]:[],
   set outerHTML(value){writes++;current=make();}};
 };
 current=make();document.activeElement=current.link;
 return {api:board(document),document,get root(){return current;},get writes(){return writes;},find:()=>current,make};
}
test('identical refresh retains the existing board; changed evidence still replaces it',()=>{
 const s=refreshFixture();
 assert.equal(s.api.updateBoard(s.root,'first',s.find),true);
 const stable=s.root;
 assert.equal(s.api.updateBoard(s.root,'first',s.find),false);
 assert.equal(s.root,stable);assert.equal(s.writes,1);
 assert.equal(s.api.updateBoard(s.root,'changed',s.find),true);assert.equal(s.writes,2);
});
test('a new drawer mount renders even when its markup matches a previous board',()=>{
 const s=refreshFixture();s.api.updateBoard(s.root,'first',s.find);
 assert.equal(s.api.updateBoard(s.make(),'first',s.find),true);assert.equal(s.writes,2);
});
test('changed telemetry restores provider tile and section shortcut focus without scrolling',()=>{
 for(const kind of ['tile','jump']){
  const s=refreshFixture(kind);
  s.api.updateBoard(s.root,'changed',s.find);
  assert.equal(s.root.link.focused,true,kind);
 }
});
const providers=['groq','gemini','cloudflare-ai','mistral','nvidia','openrouter','sambanova','cohere','huggingface'];
function cloud(){
 return {execution_source:'cloud_provider',observed_at:Date.now(),
  providers:providers.map(provider=>({provider,credentials_configured:true,
    admission:provider==='groq'?'eligible':'disabled_pending_verification',online_verified:false}))};
}
test('nine disconnected slots show unknown rings instead of zero quota',()=>{
 const html=board().render(null,false,cloud());
 assert.equal((html.match(/class="rvq-provider"/g)||[]).length,9);
 assert.equal((html.match(/role="img" aria-label="Provider quota unknown"/g)||[]).length,18);
 assert.equal((html.match(/class="rvq-overview-tile"/g)||[]).length,9);
 assert.equal((html.match(/role="progressbar" aria-label="Reported quota used"/g)||[]).length,0);
 assert.match(html,/Unknown/);
 assert.doesNotMatch(html,/0.0%/);
});
test('verified local quota shows circular 25 percent plus 75 remaining',()=>{
 const html=board().render({
  connections:[{provider:'groq',name:'Groq',connection_count:1,enabled_count:1}],
  connection_slots:[{provider:'groq',account_slot:1,enabled:true}],
  quota:{records:[{provider:'groq',account_slot:1,model_id:'model-a',used:25,total:100,
   used_percent:25,unit:'requests',fetched_at:new Date().toISOString(),
   reset_at:new Date(Date.now()+3600000).toISOString()}]}},true);
 assert.match(html,/aria-label="Reported quota used"/);
 assert.equal((html.match(/class="rvq-overview-tile"/g)||[]).length,1);
 assert.match(html,/aria-valuetext="25.0 percent of verified allowance used"/);
 assert.match(html,/--rvq-angle:25.0%/);
 assert.match(html,/75 \/ 100 requests/);
 assert.match(html,/RESET WINDOW/);
});
test('contradictory cache percentage is unverified',()=>{
 const html=board().render({
  connections:[{provider:'groq',name:'Groq',connection_count:1,enabled_count:1}],
  connection_slots:[{provider:'groq',account_slot:1,enabled:true}],
  quota:{records:[{provider:'groq',account_slot:1,model_id:'model-b',used:50,total:100,
   used_percent:0,unit:'requests',fetched_at:new Date().toISOString(),
   reset_at:new Date(Date.now()+3600000).toISOString()}]}},true);
 assert.match(html,/UNVERIFIED/);
 assert.doesNotMatch(html,/50.0%/);
});
test('verified cloud quota displays separate usage ring; expired evidence does not',()=>{
 const data=cloud();const p=data.providers.find(x=>x.provider==='openrouter');
 p.quota={status:'verified',observed_at:Date.now(),used:6,limit:50,unit:'requests',resets_at:Date.now()+3600000};
 const html=board().render(null,false,data);
 assert.match(html,/Verified cloud limit/);
 assert.match(html,/--rvq-angle:12.0%/);
 assert.match(html,/Independent cloud account limit/);
 p.quota.resets_at=Date.now()-5000;
 const expired=board().render(null,false,data);
 assert.doesNotMatch(expired,/--rvq-angle:12.0%/);
 assert.match(expired,/Cloud quota and reset: unknown/);
});
test('all nine configured providers show measured Mac requests separately from quota',()=>{
 const rows=[{provider:'openrouter',name:'OpenRouter',connection_count:1,enabled_count:1},
   {provider:'mistral',name:'Mistral',connection_count:1,enabled_count:1},
   ...providers.filter(p=>!['openrouter','mistral'].includes(p)).map(provider=>({
     provider,name:provider,connection_count:1,enabled_count:1}))];
 const data={source:'local_omniroute_read_only_bridge',period:'24h',
   snapshot_at:new Date().toISOString(),usage_coverage:'complete_aggregate',
   request_count:4,connections:rows,
   connection_slots:rows.map(g=>({provider:g.provider,account_slot:1,enabled:true})),
   models:[{provider:'openrouter',requests:3,tokens:120},
           {provider:'mistral',requests:1,tokens:10}],quota:{records:[]}};
 const html=board().render(data,true,cloud());
 assert.equal((html.match(/class="rvq-overview-tile"/g)||[]).length,9);
 assert.equal((html.match(/percent of recorded Mac requests/g)||[]).length,9);
 // The visible first meter is actual traffic, not an alarming UNKNOWN quota ring.
 const ringHead=html.slice(html.indexOf('class="rvq-overview-tile"'),
   html.indexOf('class="rvq-overview-tile"')+1500);
 assert(ringHead.indexOf('percent of recorded Mac requests')>=0);
 assert(ringHead.indexOf('Provider quota unknown')>=0);
 assert(ringHead.indexOf('percent of recorded Mac requests')<ringHead.indexOf('Provider quota unknown'));
 assert.match(html,/--rvq-angle:75\.0%/);
 assert.match(html,/--rvq-angle:25\.0%/);
 assert.match(html,/--rvq-angle:0\.0%/);
 assert.match(html,/3 Mac requests \/ 24h/);
 assert.match(html,/0 Mac requests \/ 24h/);
 assert.match(html,/120 reported tokens/);
 assert.match(html,/Per-provider aggregate; not an account-slot counter or remaining quota/);
 assert.equal((html.match(/role="img" aria-label="Provider quota unknown"/g)||[]).length,18);
});
test('no fabricated zero requests when 24-hour completeness is absent',()=>{
 const snapshot={period:'24h',request_count:8,usage_coverage:'partial',
   connections:[{provider:'openrouter',name:'OpenRouter',connection_count:1,enabled_count:1}],
   models:[{provider:'openrouter',requests:7,tokens:15}],quota:{records:[]}};
 let html=board().render(snapshot,true);
 assert.match(html,/Mac requests unverified/);
 assert.doesNotMatch(html,/7 Mac requests \/ 24h/);
 snapshot.usage_coverage='complete_aggregate'; // still inconsistent aggregate
 html=board().render(snapshot,true);
 assert.match(html,/Mac requests unverified/);
 assert.doesNotMatch(html,/percent of recorded Mac requests/);
});

test('all nine enabled providers show real gateway traffic and observed routed models',()=>{
 const rows=providers.map(provider=>({provider,name:provider,connection_count:1,enabled_count:1}));
 const models=[
   {provider:'openrouter',name:'cohere/north-mini-code:free',requests:41,tokens:140957},
   {provider:'openrouter',name:'nvidia/nemotron-3.5-super-vl:free',requests:7,tokens:20812},
   {provider:'mistral',name:'devstral-latest',requests:1,tokens:0},
   {provider:'groq',name:'openai/gpt-oss-120b',requests:1,tokens:108},
   {provider:'cloudflare-ai',name:'qwen2.5-coder-32b-instruct',requests:1,tokens:36}
 ];
 const data={source:'local_omniroute_read_only_bridge',period:'24h',
   snapshot_at:new Date().toISOString(),usage_coverage:'complete_aggregate',
   request_count:51,connections:rows,
   connection_slots:rows.map(({provider})=>({provider,account_slot:1,enabled:true})),
   models,quota:{records:[]}};
 const html=board().render(data,true);
 assert.equal((html.match(/class="rvq-provider"/g)||[]).length,9);
 assert.equal((html.match(/class="rvq-overview-tile"/g)||[]).length,9);
 assert.equal((html.match(/class="rvq-observed-model"/g)||[]).length,5);
 assert.match(html,/cohere\/north-mini-code:free/);
 assert.match(html,/nvidia\/nemotron-3\.5-super-vl:free/);
 assert.match(html,/41 requests/);
 assert.match(html,/140,957 reported tokens/);
 assert.match(html,/85\.4% of this gateway provider's requests/);
 assert.match(html,/No recorded model requests through Cohere/);
 assert.match(html,/No recorded model requests through NVIDIA NIM/);
 assert.equal((html.match(/aria-label="Provider quota unknown"/g)||[]).length,18);
 // OpenRouter-routed upstream Cohere/NVIDIA models are not direct Cohere/NVIDIA key usage.
 assert.match(html,/upstream names do not establish direct account usage/);
});

test('incomplete model analytics show neither made-up per-model activity nor false zero',()=>{
 const data={source:'local_omniroute_read_only_bridge',period:'24h',
   request_count:20,usage_coverage:'partial_top_50_or_unattributed',
   connections:[{provider:'groq',name:'groq',connection_count:1,enabled_count:1}],
   models:[{provider:'groq',name:'gpt-oss-120b',requests:3,tokens:10}],
   quota:{records:[]}};
 const html=board().render(data,true);
 assert.match(html,/MODEL REQUESTS · gateway aggregate unverified/);
 assert.equal((html.match(/class="rvq-observed-model"/g)||[]).length,0);
 assert.doesNotMatch(html,/3 requests/);
});

test('recorded model names are escaped and percent is never fabricated as quota',()=>{
 const data={source:'local_omniroute_read_only_bridge',period:'24h',
   request_count:2,usage_coverage:'complete_aggregate',
   connections:[{provider:'openrouter',name:'openrouter',connection_count:1,enabled_count:1}],
   models:[{provider:'openrouter',name:'<img src=x onerror=alert(1)>',requests:2,tokens:20}],
   quota:{records:[]}};
 const html=board().render(data,true);
 assert.doesNotMatch(html,/<img src=x/);
 assert.match(html,/&lt;img src=x onerror=alert\(1\)&gt;/);
 assert.match(html,/percent of OpenRouter recorded requests/);
 assert.match(html,/QUOTA UNKNOWN/);
});


test('nine gateway connections show independent 24h and 1h measured totals',()=>{
 const rows=providers.map(provider=>({provider,name:provider,connection_count:1,enabled_count:1}));
 const daily={source:'local_omniroute_read_only_bridge',period:'24h',
   snapshot_at:new Date().toISOString(),request_count:6,usage_coverage:'complete_aggregate',
   connections:rows,connection_slots:rows.map(x=>({provider:x.provider,account_slot:1,enabled:true})),
   models:[{provider:'openrouter',name:'cohere/north-mini-code:free',requests:5,tokens:100},
     {provider:'groq',name:'openai/gpt-oss-120b',requests:1,tokens:10}],
   quota:{records:[]}};
 const hourly={source:'local_omniroute_read_only_bridge',period:'1h',
   snapshot_at:new Date().toISOString(),request_count:2,usage_coverage:'complete_aggregate',
   models:[{provider:'openrouter',name:'cohere/north-mini-code:free',requests:2,tokens:33}]};
 const html=board().render(daily,true,null,hourly);
 assert.equal((html.match(/class="rvq-overview-tile"/g)||[]).length,9);
 assert.match(html,/5 Mac requests \/ 24h/);
 assert.match(html,/2 \/ 1h/);
 assert.match(html,/LAST HOUR · <strong>2 requests<\/strong> · 33 reported tokens/);
 assert.match(html,/LAST HOUR · <strong>0 requests<\/strong> · 0 reported tokens/);
 assert.match(html,/LAST HOUR · 2 requests · 33 reported tokens/);
 assert.match(html,/LAST HOUR · 0 requests · 0 reported tokens/);
 assert.match(html,/1h.*quota percentage/i);
 // The 1h counter never fills any previously unknown quota ring.
 assert.equal((html.match(/aria-label="Provider quota unknown"/g)||[]).length,18);
});
test('missing and inconsistent 1h reports never become false zero usage',()=>{
 const rows=[{provider:'groq',name:'groq',connection_count:1,enabled_count:1}];
 const daily={period:'24h',request_count:1,usage_coverage:'complete_aggregate',
   connections:rows,connection_slots:[{provider:'groq',account_slot:1,enabled:true}],
   models:[{provider:'groq',name:'openai/gpt-oss-120b',requests:1,tokens:10}],
   quota:{records:[]}};
 const partial={period:'1h',request_count:2,usage_coverage:'partial_top_50_or_unattributed',
   models:[{provider:'groq',name:'openai/gpt-oss-120b',requests:1,tokens:5}]};
 let html=board().render(daily,true,null,partial);
 assert.match(html,/1h unverified/);
 assert.match(html,/LAST HOUR · independently verified data unavailable/);
 assert.doesNotMatch(html,/LAST HOUR · 0 requests/);
 partial.usage_coverage='complete_aggregate';
 html=board().render(daily,true,null,partial); // total mismatch still must fail closed
 assert.match(html,/1h unverified/);
 partial.request_count=1;
 partial.period='24h'; // wrong period
 html=board().render(daily,true,null,partial);
 assert.match(html,/1h unverified/);
 html=board().render(daily,false,null,{...partial,period:'1h'});
 assert.match(html,/1h unverified/);
});
test('one-hour model names are escaped and never mistaken for direct upstream API-key traffic',()=>{
 const daily={period:'24h',request_count:1,usage_coverage:'complete_aggregate',
   connections:[{provider:'openrouter',name:'openrouter',connection_count:1,enabled_count:1}],
   models:[{provider:'openrouter',name:'<unsafe>',requests:1,tokens:5}],quota:{records:[]}};
 const hourly={period:'1h',request_count:1,usage_coverage:'complete_aggregate',
   models:[{provider:'openrouter',name:'<unsafe>',requests:1,tokens:3}]};
 const html=board().render(daily,true,null,hourly);
 assert.match(html,/&lt;unsafe&gt;/);
 assert.doesNotMatch(html,/<unsafe>/);
 assert.match(html,/LAST HOUR · 1 request · 3 reported tokens/);
 assert.match(html,/not an account-slot counter or remaining quota/);
});

test('Mistral owner limits appear as dated capacity references, not as measured quotas',()=>{
 const rows=[{provider:'mistral',name:'mistral',connection_count:1,enabled_count:1},
  {provider:'openrouter',name:'openrouter',connection_count:1,enabled_count:1}];
 const data={period:'24h',usage_coverage:'complete_aggregate',request_count:1,
  connections:rows,connection_slots:rows.map(r=>({provider:r.provider,account_slot:1,enabled:true})),
  models:[{name:'devstral-latest',provider:'mistral',requests:1,tokens:0}],quota:{records:[]}};
 const html=board().render(data,true);
 assert.equal((html.match(/class="rvq-mistral-reference"/g)||[]).length,1);
 assert.match(html,/MISTRAL ORGANIZATION LIMITS · OWNER SNAPSHOT/);
 assert.match(html,/Observed October 27, 2026 · Global/);
 assert.match(html,/codestral-2508<\/td><td>625,000<\/td><td>2.08/);
 assert.match(html,/mistral-medium-latest<\/td><td>20,000<\/td><td>1.00/);
 assert.match(html,/devstral-latest/);
 assert.match(html,/Recorded model without a supplied matching limit/);
 assert.match(html,/Organization-wide used\/remaining still requires verified API telemetry/);
 assert.equal((html.match(/aria-label="Provider quota unknown"/g)||[]).length,4);
 assert.doesNotMatch(html,/625,000[^<]*remaining/i);
 assert.equal((html.match(/class="rvq-overview-tile"/g)||[]).length,2);
});
test('Mistral model reference never leaks into another provider or invents a percent',()=>{
 const data={period:'24h',usage_coverage:'complete_aggregate',request_count:1,
  connections:[{provider:'openrouter',name:'openrouter',connection_count:1,enabled_count:1}],
  models:[{name:'mistral-medium-latest',provider:'openrouter',requests:1,tokens:12}],
  quota:{records:[]}};
 const html=board().render(data,true);
 assert.doesNotMatch(html,/MISTRAL ORGANIZATION LIMITS/);
 assert.doesNotMatch(html,/625,000/);
 assert.match(html,/QUOTA UNKNOWN/);
 const noReport=board().render({...data,request_count:2},true);
 assert.match(noReport,/Mac requests unverified/);
 assert.doesNotMatch(noReport,/MISTRAL ORGANIZATION LIMITS/);
});

test('Mistral last-minute traffic is measured, not an assumed quota percentage',()=>{
 const daily={period:'24h',request_count:3,usage_coverage:'complete_aggregate',
  connections:[{provider:'mistral',name:'mistral',connection_count:1,enabled_count:1}],
  connection_slots:[{provider:'mistral',account_slot:1,enabled:true}],
  models:[{provider:'mistral',name:'devstral-latest',requests:3,tokens:60}],quota:{records:[]}};
 const hour={period:'1h',request_count:2,usage_coverage:'complete_aggregate',
  models:[{provider:'mistral',name:'devstral-latest',requests:2,tokens:30}]};
 const minute={period:'1m',request_count:1,usage_coverage:'complete_aggregate',
  models:[{provider:'mistral',name:'devstral-latest',requests:1,tokens:15}]};
 const html=board().render(daily,true,null,hour,minute);
 assert.match(html,/LIVE LAST MINUTE · <strong>1 request<\/strong> · 15 reported tokens/);
 assert.match(html,/LAST MINUTE · 1 request · 15 reported tokens/);
 assert.match(html,/1 \/ 1m/);
 assert.match(html,/Rolling 60-second OmniRoute sample/);
 assert.match(html,/not Mistral organization-wide usage or remaining quota/);
 assert.match(html,/QUOTA UNKNOWN/);
 assert.equal((html.match(/aria-label="Provider quota unknown"/g)||[]).length,2);
});
test('invalid rolling-minute data cannot display a made-up zero',()=>{
 const daily={period:'24h',request_count:1,usage_coverage:'complete_aggregate',
  connections:[{provider:'mistral',name:'mistral',connection_count:1,enabled_count:1}],
  models:[{provider:'mistral',name:'devstral-latest',requests:1,tokens:15}],quota:{records:[]}};
 const partial={period:'1m',request_count:2,usage_coverage:'partial_top_50_or_unattributed',
  models:[{provider:'mistral',name:'devstral-latest',requests:1,tokens:15}]};
 const html=board().render(daily,true,null,null,partial);
 assert.match(html,/1m unverified/);
 assert.match(html,/LIVE LAST MINUTE · independently verified data unavailable/);
 assert.doesNotMatch(html,/LIVE LAST MINUTE · <strong>0 requests/);
 const complete={period:'1m',request_count:0,usage_coverage:'complete_aggregate',models:[]};
 const zero=board().render(daily,true,null,null,complete);
 assert.match(zero,/LIVE LAST MINUTE · <strong>0 requests<\/strong> · 0 reported tokens/);
});
test('small-screen rings have responsive widths',()=>{
 assert.match(source,/max-width:380px/);
 assert.match(source,/grid-template-columns:80px minmax\(0,1fr\)/);
});

test('Mistral cloud minute headers render accurate rings without falsifying account quota',()=>{
 const daily={period:'24h',request_count:0,usage_coverage:'complete_aggregate',
  connections:[{provider:'mistral',name:'mistral',connection_count:1,enabled_count:1}],
  models:[],quota:{records:[]}};
 const cloud={execution_source:'cloud_provider',observed_at:Date.now(),attempts:[],providers:[{
  provider:'mistral',admission:'disabled_pending_verification',
  minute_rate_limits:[{model:'codestral-2508',unit:'tokens',status:'verified',
   observed_at:Date.now()-1000,used:30,limit:625000,remaining:624970,
   source:'authenticated_mistral_inference_minute_headers',scope:'model_on_provider_account'}]
 }]};
 const html=board().render(daily,true,cloud);
 assert.match(html,/codestral-2508 · tokens per minute: 30 \/ 625,000 used/);
 assert.match(html,/Verified Mistral model minute tokens used/);
 assert.match(html,/reset not reported · never billing proof/);
 assert.match(html,/Cloud quota and reset: unknown/);
 assert.equal((html.match(/aria-label="Provider quota unknown"/g)||[]).length,2);
 cloud.providers[0].minute_rate_limits[0].observed_at=Date.now()-120000;
 const expired=board().render(daily,true,cloud);
 assert.match(expired,/Mistral authenticated minute limits: unverified or expired/);
 assert.doesNotMatch(expired,/Verified Mistral model minute tokens used/);
});


test('Cloudflare workload explicitly links PASS/FAIL to the current private review desk without pretending to save reviews',()=>{
 const html=board().render(null,false,cloud());
 assert.match(html,/OWNER PASS \/ FAIL REVIEWS/);
 assert.match(html,/read-only and cannot save owner decisions/);
 assert.match(html,/https:\/\/rovor-hud-telemetry\.rovordigital\.workers\.dev\/workforce-review\.html/);assert.doesNotMatch(html,/chatgpt\.site/);
 assert.match(html,/rel="noopener noreferrer"/);
 assert.doesNotMatch(html,/<button[^>]*>PASS<\/button>/);
});
test('Groq organization base limits appear as owner reference, not authenticated quota or filled ring',()=>{
 const data={source:'local_omniroute_read_only_bridge',period:'24h',
  snapshot_at:new Date().toISOString(),usage_coverage:'complete_aggregate',
  request_count:0,connections:[{provider:'groq',name:'groq',connection_count:1,enabled_count:1}],
  connection_slots:[{provider:'groq',account_slot:1,enabled:true}],
  models:[],quota:{records:[]}};
 const html=board().render(data,true);
 assert.match(html,/GROQ · ORGANIZATION BASE LIMITS/);
 assert.match(html,/openai\/gpt-oss-20b/);
 assert.match(html,/<td>30<\/td><td>1,000<\/td><td>8,000<\/td><td>200,000<\/td>/);
 assert.match(html,/Per-project overrides may differ/);
 assert.match(html,/capacity ceilings, not live consumed\/remaining/);
 assert.match(html,/Provider quota unknown/);
 assert.doesNotMatch(html,/verified allowance used/);
});


test('Gemini owner Free tier project rate limits are visible without inventing remaining balance',()=>{
 const data={source:'local_omniroute_read_only_bridge',period:'24h',
  snapshot_at:new Date().toISOString(),usage_coverage:'complete_aggregate',
  request_count:0,connections:[{provider:'gemini',name:'gemini',connection_count:1,enabled_count:1}],
  connection_slots:[{provider:'gemini',account_slot:1,enabled:true}],
  models:[],quota:{records:[]}};
 const html=board().render(data,true);
 assert.match(html,/GEMINI · FREE TIER PROJECT LIMITS/);
 assert.match(html,/Default Gemini Project/);
 assert.match(html,/Gemini 3.8 Flash/);
 assert.match(html,/<td>Gemini 3.1 Flash Lite<\/td><td>15<\/td><td>250,000<\/td><td>500<\/td>/);
 assert.match(html,/<td>Gemini 3.5 Flash Lite<\/td><td>15<\/td><td>250,000<\/td><td>500<\/td>/);
 assert.match(html,/Gemma 4 26B/);
 assert.match(html,/28-day peak for Gemini 3.8 Flash: 3 \/ 5 RPM/);
 assert.match(html,/NOT current remaining quota/);
 assert.match(html,/Project-wide consumption outside OmniRoute/);
 assert.match(html,/Provider quota unknown/);
 assert.doesNotMatch(html,/aria-valuetext="[0-9.]+ percent of verified allowance used"/);
});
test('Gemini reference leaves nine-provider quota coverage at 0 when cache has no authenticated limits',()=>{
 const data={source:'local_omniroute_read_only_bridge',period:'24h',
  snapshot_at:new Date().toISOString(),usage_coverage:'complete_aggregate',
  request_count:0,connections:providers.map(provider=>({
   provider,name:provider,connection_count:1,enabled_count:1
  })),connection_slots:providers.map(provider=>({provider,account_slot:1,enabled:true})),
  models:[],quota:{records:[]}};
 const html=board().render(data,true);
  // Coverage reflects authenticated per-provider Mac limit records, not Gemini static references.
  assert.match(html,/CONNECTION SLOTS WITH MAC LIMIT DATA<\/span><strong class="rvq-stat-value">0 \/ 9<\/strong>/);
  assert.match(html,/Limit records: 0/);
 assert.equal((html.match(/role="img" aria-label="Provider quota unknown"/g)||[]).length,18);
 assert.match(html,/GEMINI · FREE TIER PROJECT LIMITS/);
});


test('authenticated Gemini project monitoring displays fresh Google samples but never a fictitious remaining meter',()=>{
 const data={source:'local_omniroute_read_only_bridge',period:'24h',
  snapshot_at:new Date().toISOString(),usage_coverage:'complete_aggregate',
  request_count:0,connections:[{provider:'gemini',name:'gemini',connection_count:1,enabled_count:1}],
  connection_slots:[{provider:'gemini',account_slot:1,enabled:true}],
  models:[],quota:{records:[]}};
 const now=Date.now();
 const doc={source:'google_cloud_monitoring',status:'sampled_project_quota',observed_at:now,
  models:[{model:'gemini-3.1-flash-lite',limit_name:'GenerateRequestsPerMinute-FreeTier',
   unit:'requests',limit:15,sampled_usage:3,
   sample_started_at:now-70000,sample_ended_at:now-10000,limit_observed_at:now-10000,
   reset_at:null,source:'google_cloud_monitoring_free_tier_project_metrics',scope:'google_project_sample'}]};
 const html=board().render(data,true,null,null,null,doc);
 assert.match(html,/AUTHENTICATED GOOGLE MONITORING/);
 assert.match(html,/gemini-3.1-flash-lite/);
 assert.match(html,/GenerateRequestsPerMinute-FreeTier/);
 assert.match(html,/sampled use<\/th>/);
 assert.match(html,/NOT the current remaining balance/);
 assert.doesNotMatch(html,/aria-label="Reported quota used"/);
 assert.match(html,/Provider quota unknown/);
 doc.observed_at=now-3600000;
 const old=board().render(data,true,null,null,null,doc);
 assert.doesNotMatch(old,/GenerateRequestsPerMinute-FreeTier/);
 assert.match(old,/not an authenticated live remaining-quota reading yet/);
});

test('multi-key cloud quota requires exact slot attribution',()=>{
 const now=Date.now(),q={status:'verified',observed_at:now,limit:100,used:40,
  unit:'requests',resets_at:now+3600000,scope:'provider_account'};
 const inventory={connections:[{provider:'groq',name:'Groq',connection_count:2,enabled_count:2}]};
 const cloud={execution_source:'cloud_provider',observed_at:now,
  providers:[{provider:'groq',credentials_configured:true,quota:q}]};
 const rendered=board().render(inventory,false,cloud);
 assert.equal((rendered.match(/aria-label="CLOUD ACCOUNT LIMIT for Groq"/g)||[]).length,0);
 assert.doesNotMatch(rendered,/Verified cloud ledger quota used/);
 cloud.providers[0].quota={...q,scope:'account_slot',account_slot:2};
 const scoped=board().render(inventory,false,cloud);
 assert.equal((scoped.match(/aria-label="CLOUD ACCOUNT LIMIT for Groq"/g)||[]).length,1);
 assert.equal((scoped.match(/Verified cloud ledger quota used/g)||[]).length,1);
});


test('stale Mac reporting gives one useful recovery path without inventing a live quota',()=>{
 const oldData={snapshot_at:'2026-10-28T00:38:25.577Z',
   connections:providers.map(provider=>({provider,name:provider,connection_count:1,enabled_count:1})),
   quota:{records:[]}};
 const stale=board().render(oldData,false,cloud());
 assert.match(stale,/Optional local OmniRoute telemetry is stale · cloud Groq works separately/);
 assert.match(stale,/bash tools\/manage_hud_telemetry_agent\.sh status/);
 assert.match(stale,/data-rvq-copy-cmd="status"/);
 assert.match(stale,/cached inventory only; do not infer current traffic or quota/);
 const freshData={...oldData,snapshot_at:new Date().toISOString()};
 const live=board().render(freshData,true,cloud());
 assert.doesNotMatch(live,/Optional local OmniRoute telemetry is stale · cloud Groq works separately/);
 assert.match(live,/Mac telemetry accepted/);
});

test('Mac-off Workload Distribution keeps independently verified cloud Groq receipts visible',()=>{
 const groq={source:'cloud_direct_groq',model:'groq/openai/gpt-oss-20b',
   mac_required:false,ready:true,observed_at:new Date().toISOString(),
   locally_admitted_today:2,last_cloud_completion_at:new Date().toISOString(),
   last_completion_model:'openai/gpt-oss-20b',last_prompt_tokens:77,last_completion_tokens:47};
 const html=board().render(null,false,null,null,null,null,groq);
 assert.match(html,/CLOUD GROQ · DIRECT · NO MAC REQUIRED/);
 assert.match(html,/Last cloud completion:/);
 assert.match(html,/input\/output tokens 77 \/ 47/);
 assert.match(html,/Mac requests unverified|NO FRESH REPORT/);
 assert.doesNotMatch(html,/75\.0 percent of verified allowance/);
 groq.mac_required=true;
 const rejected=board().render(null,false,null,null,null,null,groq);
 assert.match(rejected,/Independent cloud Groq status unavailable/);
 assert.doesNotMatch(rejected,/input\/output tokens 77 \/ 47/);
});

test('Cloud Groq quota panel shows only fresh provider RPD/TPM headers without Mac or false billing claims',()=>{
 const at=new Date().toISOString();
 const data={source:'cloud_direct_groq',mac_required:false,model:'groq/openai/gpt-oss-20b',
   observed_at:at,ready:false,locally_admitted_today:0,
   catalog:{source:'groq_api_models_catalog',state:'catalog_received',
     model_present:true,observed_at:at,
     requests_per_day:{unit:'requests',window:'day',limit:1000,remaining:975,used:25,reset_at:null},
     tokens_per_minute:{unit:'tokens',window:'minute',limit:8000,remaining:7470,used:530,reset_at:null}}};
 const html=board().render(null,false,null,null,null,null,data);
 assert.match(html,/CLOUD GROQ · DIRECT · NO MAC REQUIRED/);
 assert.match(html,/GROQ API · model IN CATALOG/);
 assert.match(html,/Daily requests \(RPD\): 975 \/ 1,000 remaining/);
 assert.match(html,/tokens\/min \(TPM\): 7,470 \/ 8,000 remaining/);
 assert.match(html,/billing status NOT VERIFIED by headers/);
 assert.match(html,/INFERENCE NOT APPROVED/);
 assert.doesNotMatch(html,/role="progressbar" aria-label="Reported quota used"/);
 data.catalog.state='stale';
 const stale=board().render(null,false,null,null,null,null,data);
 assert.match(stale,/Daily requests \(RPD\): UNKNOWN/);
 assert.match(stale,/tokens\/min \(TPM\): UNKNOWN/);
 assert.doesNotMatch(stale,/975 \/ 1,000 remaining/);
});

test('Groq catalogue does not invent an allowance when provider omits rate limit headers',()=>{
 const datum={source:'cloud_direct_groq',mac_required:false,model:'groq/openai/gpt-oss-20b',
   observed_at:new Date().toISOString(),ready:false,locally_admitted_today:0,
   catalog:{source:'groq_api_models_catalog',state:'catalog_received',
      model_present:true,requests_per_day:null,tokens_per_minute:null}};
 const html=board().render(null,false,null,null,null,null,datum);
 assert.match(html,/Groq model lookup succeeded/);
 assert.match(html,/Remaining allowance cannot be calculated/);
 assert.match(html,/UNKNOWN does not mean zero or a Mac disconnection/);
 assert.match(html,/Daily requests \(RPD\): UNKNOWN/);
 assert.match(html,/INFERENCE NOT APPROVED/);
 assert.doesNotMatch(html,/Daily requests \(RPD\): 0/);
});

test('Groq completion headers supersede older catalogue observations without inventing missing limits',()=>{
 const at=new Date().toISOString(),old=new Date(Date.now()-5000).toISOString();
 const data={source:'cloud_direct_groq',mac_required:false,observed_at:at,ready:true,
 catalog:{source:'groq_api_models_catalog',state:'catalog_received',observed_at:old,model_present:true,
 requests_per_day:{limit:1000,remaining:975},tokens_per_minute:{limit:8000,remaining:7470}},
 completion_quota:{source:'groq_api_completion_headers',state:'response_received',observed_at:at,
 response_status:429,requests_per_day:{limit:1000,remaining:0},tokens_per_minute:null}};
 const html=board().render(null,false,null,null,null,null,data);
 assert.match(html,/authenticated completion response 429/);
 assert.match(html,/Daily requests \(RPD\): 0 \/ 1,000 remaining/);
 assert.match(html,/tokens\/min \(TPM\): UNKNOWN/);
 assert.doesNotMatch(html,/975 \/ 1,000 remaining/);
 data.completion_quota.requests_per_day=null;
 assert.match(board().render(null,false,null,null,null,null,data),/Daily requests \(RPD\): UNKNOWN/);
});

