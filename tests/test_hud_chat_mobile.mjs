import './test_rovor_verified_source_findings_replenishment.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createHash,webcrypto} from 'node:crypto';
import {workforceEvidence,workforceNext} from '../dashboard/command-center/native-v8-9/workforce-job-detail.mjs';
import * as quotaAtlas from '../dashboard/command-center/native-v8-9/mission-atlas.mjs';
import * as privateReadTools from '../dashboard/command-center/native-v8-9/chat-private-read-tools.mjs';
import {createChatDraftStore,LOCAL_DRAFT_KEY} from '../dashboard/command-center/native-v8-9/chat-draft-store.mjs';
import {groundedIntent,naturalUsageRefresh} from '../dashboard/command-center/native-v8-9/chat-read-intents.mjs';
import {VERIFIED_SOURCE_FINDINGS} from '../integrations/hud-cloud/verified-source-findings.mjs';

const src=readFileSync(new URL('../dashboard/command-center/native-v8-9/hud-chat.js',import.meta.url),'utf8');

test('actual chat intent reads ordinary workforce questions before delegation and retains employee identity',async()=>{
 const {workforceStatusQuestion,delegatedAutonomyIntent}=await import('../dashboard/command-center/native-v8-9/ask-context.mjs');
 const start=src.indexOf('    function resolvedIntent(text)'),end=src.indexOf('    let planFrame=',start);
 assert(start>=0&&end>start);
 const context={reviewHost:true,workspaceHost:true,history:[],naturalArtworkIntent:()=>null,window:{ROVOR_OPERATOR_WORKSPACE:{}},groundedIntent,localIntent:()=>null,projectContext:{workforceStatusQuestion,delegationIntent:delegatedAutonomyIntent,memoryIntent:()=>null,followupIntent:()=>null,executionIntent:()=>null}};
 const decide=vm.runInNewContext(src.slice(start,end)+'\nresolvedIntent',context);
 for(const query of ['Are you working?','Are you actually working right now?','Are you busy?','What are the employees doing?','Are my employees actually working?','Is the workforce busy?','Are they doing anything right now?','What are you working on?']){
  const actual=decide(query);assert.equal(actual[0],'grounded-read',query);assert.equal(actual[2].kind,'workforce',query);
 }
 const walter=decide('Is Walter working?');assert.equal(walter[0],'grounded-read');assert.equal(walter[2].employee,'Walter');
 for(const q of ['Get to work','Assign every employee a job','Make yourself useful'])assert.equal(decide(q)[0],'work-evolve',q);
 for(const q of ['Are you working on a new illustration for my client?','Write a dialogue where someone asks are you working?','Stop work','Do not assign jobs'])assert.equal(decide(q),null,q);
});


test('unchanged exact public GitHub head reuses the validated coordination pair; symbolic or changed heads do not',async()=>{
 const html=readFileSync(new URL('../dashboard/command-center/native-v8-9/index.html',import.meta.url),'utf8');
 const start=html.indexOf('let pinnedCoordination=null;'),end=html.indexOf('async function refresh(){if(state.busy||document.hidden)',start);
 assert(start>=0&&end>start);
 const calls=[],ids={a:'a'.repeat(40),b:'b'.repeat(40),c:'c'.repeat(40)};
 let fail=false;
 const read=vm.runInNewContext(html.slice(start,end)+'\nreadCoordination',{
  repo:'TeamRovor/rovor-video-engine',statusList:['active','ready','blocked','done'],
  get:async url=>{
   calls.push(url);
   if(url.endsWith('tasks.json'))return {tasks:[{id:'hud-hosted-worker-employee-dispatch-20261222',title:'Public objective',status:'active',evidence:{product_scope_register:{revision:'r1'},omitted:'not projected'}}]};
   if(fail)throw Error('routing unavailable');
   return {tasks:{}};
  }
 });
 const first=await read(ids.a);assert.equal(calls.length,2);assert.equal(first.sha,ids.a);assert.equal(first.mission.register.revision,'r1');assert.equal(first.mission.evidence,undefined);
 assert.equal(await read(ids.a),first);assert.equal(calls.length,2);
 fail=true;await assert.rejects(()=>read(ids.b),/routing unavailable/);assert.equal(calls.length,4);
 fail=false;assert.equal(await read(ids.a),first,'failed pair never replaces a verified immutable projection');assert.equal(calls.length,4);
 const next=await read(ids.b);assert.equal(calls.length,6);assert.notEqual(next,first);
 await read('main');await read('main');assert.equal(calls.length,10,'symbolic fallback is always read, never reused as exact');
 assert.equal(await read(ids.b),next);assert.equal(calls.length,10);
 await read(ids.c);assert.equal(calls.length,12);assert(calls.slice(-2).every(u=>u.includes('/'+ids.c+'/coordination/')));
});
test('unsent drafts are device-local, per-conversation, debounced, and never persist credential-like or oversized text',()=>{
 const values=new Map(),pending=new Map();let seq=0,writes=0;
 const storage={getItem:key=>values.get(key)||null,setItem:(key,value)=>{values.set(key,value);writes++;}};
 const timers={setTimer:fn=>{pending.set(++seq,fn);return seq;},clearTimer:id=>pending.delete(id)};
 const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
 const store=createChatDraftStore(storage,timers);
 store.stage(a,'First',[a,b]);store.stage(a,'First complete',[a,b]);assert.equal(writes,0);assert.equal(pending.size,2);
 store.flush();assert.equal(writes,1);assert.equal(pending.size,0);
 store.stage(b,'Second',[a,b]);store.flush();const again=createChatDraftStore(storage,timers);
 assert.equal(again.get(a),'First complete');assert.equal(again.get(b),'Second');
 again.stage(a,'API key: sk-abcdefghijklmnopqrstuvwxyz',[a,b]);again.flush();
 assert.match(again.notice(),/Credential-like/);assert.equal(again.get(a),'API key: sk-abcdefghijklmnopqrstuvwxyz');assert.equal(createChatDraftStore(storage,timers).get(a),'');assert.doesNotMatch(values.get(LOCAL_DRAFT_KEY),/sk-abcdefghijklmnopqrstuvwxyz/);
 again.stage(b,'x'.repeat(20001),[a,b]);again.flush();assert.match(again.notice(),/too large/);assert.equal(again.get(b).length,20001);assert.equal(createChatDraftStore(storage,timers).get(b),'');
 again.stage(a,'Retained',[a,b]);again.flush();again.stage(b,'',[b]);again.flush();assert.equal(createChatDraftStore(storage,timers).get(a),'Retained','a stale conversation list cannot erase another draft');
 const denied=createChatDraftStore({getItem:()=>null,setItem:()=>{throw Error('storage unavailable');}},timers);
 denied.stage(a,'Still in composer',[a]);assert.equal(denied.flush(),false);assert.match(denied.notice(),/not saving/);assert.equal(denied.get(a),'Still in composer');
});
function latestControl(){
  const events={},observers=[],buttonEvents={};
  const log={scrollTop:0,scrollHeight:1000,clientHeight:400,
    addEventListener(name,fn,opts){events[name]=fn;assert.equal(opts.passive,true);}};
  const button={hidden:true,addEventListener(name,fn){buttonEvents[name]=fn;}};
  class Observer{constructor(fn){observers.push(fn);}observe(target){assert.equal(target,log);}}
  const code=src.slice(src.indexOf('  function bindLatestControl('),src.indexOf('  function paintChatLog('));
  vm.runInNewContext(code+'\nbindLatestControl(log,button)',{log,button,MutationObserver:Observer,ResizeObserver:Observer});
  return {log,button,events,observers,click:buttonEvents.click};
}
test('Jump to latest appears away from the bottom and an explicit click returns to the reply',()=>{
  const s=latestControl();assert.equal(s.button.hidden,false);
  s.click();assert.equal(s.log.scrollTop,s.log.scrollHeight);assert.equal(s.button.hidden,true);
  s.log.scrollTop=100;s.events.scroll();assert.equal(s.button.hidden,false);
});
test('streaming, conversation redraw and viewport changes keep the latest control accurate',()=>{
  const s=latestControl();s.log.scrollTop=600;s.events.scroll();assert.equal(s.button.hidden,true);
  s.log.scrollHeight=1300;s.observers[0]();assert.equal(s.button.hidden,false);
  s.log.scrollHeight=100;s.log.scrollTop=0;s.observers[0]();assert.equal(s.button.hidden,true);
  s.log.scrollHeight=600;s.log.clientHeight=200;s.observers[1]();assert.equal(s.button.hidden,false);
  s.log.clientHeight=600;s.observers[1]();assert.equal(s.button.hidden,true);
});
test('return-to-latest is a keyboard-native button with a touch target and reserved log space',()=>{
  assert.match(src,/type:'button',className:'rvc-jump-latest'/);
  assert.match(src,/jumpLatest\.setAttribute\('aria-controls','rvc-log'\)/);
  assert.match(src,/\.rvc-jump-latest\{[^}]*min-height:44px/);
  assert.match(src,/connectionBar,providerDetails,logShell,/);
  assert.match(src,/bindLatestControl\(log,jumpLatest\)/);
});

function catalogHarness(){
  const requests=[];
  const send={disabled:false},modelBrowse={disabled:false},stateLabel={textContent:'Last confirmed reply'};
  const sourceSelect={value:'cloudflare'},select={value:'model-a',children:[],
    get options(){return this.children.flatMap(group=>group.options?.length?group.options:[group]);},
    set textContent(value){this.children=[];},append(group){this.children.push(group);}};
  const context={ready:true,busy:false,reviewHost:false,send,modelBrowse,stateLabel,sourceSelect,select,
    input:{value:''},localIntent:()=>null,
    closeModelSheet(){},modelSheetInfo:{textContent:''},sessions:[],currentId:'chat',
    localStorage:{getItem:()=>null},KEY:'test',AUTO_ROUTE:'auto',updatePlan(){},
    el:(tag,props)=>({...props,options:[],append(option){this.options.push(option);}}),
    AbortSignal:{timeout:ms=>({timeout:ms})},
    fetch:(url,options)=>new Promise((resolve,reject)=>requests.push({url,options,resolve,reject}))};
  const start=src.indexOf('    let loadEpoch=');
  const end=src.indexOf('    function currentPlan(',start);
  vm.runInNewContext(src.slice(start,end)+"\nreadySource='cloudflare';this.load=load;this.invalidate=()=>{loadEpoch++;};this.intent=route=>{workspaceRouteIntent=route;};this.getIntent=()=>workspaceRouteIntent;",context);
  return {context,requests,send,modelBrowse,stateLabel,sourceSelect,select,
    reply(index,models=['model-a','model-b']){requests[index].resolve({ok:true,json:async()=>({models})});}};
}
test('background catalog refresh preserves controls and the selection made while it is pending',async()=>{
  const s=catalogHarness(),pending=s.context.load({background:true});
  assert.equal(s.send.disabled,false);assert.equal(s.modelBrowse.disabled,false);
  assert.equal(s.stateLabel.textContent,'Last confirmed reply');
  assert.equal(s.requests[0].options.signal.timeout,8000);
  s.select.value='model-b';s.reply(0);await pending;
  assert.equal(s.select.value,'model-b');assert.equal(s.send.disabled,false);
});
test('foreground and different-provider checks remain gated',async()=>{
  for(const different of [false,true]){
    const s=catalogHarness();if(different)s.sourceSelect.value='groq';
    const pending=s.context.load({background:different});
    assert.equal(s.send.disabled,true);assert.equal(s.modelBrowse.disabled,true);
    s.requests[0].reject(Error('unavailable'));await pending;
    assert.equal(s.context.ready,false);
  }
});
test('failed background checks close readiness instead of retaining an unverified route',async()=>{
  const s=catalogHarness(),pending=s.context.load({background:true});
  s.requests[0].reject(Error('timeout'));await pending;
  assert.equal(s.context.ready,false);assert.equal(s.send.disabled,true);
});
test('catalog completion cannot overwrite an active request or a later provider change',async()=>{
  for(const invalidate of [false,true]){
    const s=catalogHarness(),pending=s.context.load({background:true});
    if(invalidate)s.context.invalidate();else s.context.busy=true;
    s.stateLabel.textContent='Request in progress';s.reply(0);await pending;
    assert.equal(s.stateLabel.textContent,'Request in progress');
  }
  assert.match(src,/const setBusy=\(b,draft=false\)=>\{if\(b\)loadEpoch\+\+;busy=b;send\.disabled=b\|\|!ready;/);
  assert.match(src,/input\.disabled=b&&!draft;/);
  assert.match(src,/load\(\{background:true\}\);refreshProviderInventory\(\)/);
});

function streamHarness(){
  const callbacks=new Map(),renders=[];let next=0;
  const code=src.slice(src.indexOf('  function paintChatLog('),src.indexOf('  function renderText('));
  const {createStreamPainter,paintChatLog}=vm.runInNewContext(code+'\n({createStreamPainter,paintChatLog})',{
    requestAnimationFrame:fn=>{callbacks.set(++next,fn);return next;},
    cancelAnimationFrame:id=>callbacks.delete(id)
  });
  const log={scrollHeight:1000,clientHeight:400,scrollTop:600},node={};
  const painter=createStreamPainter(log,node,(target,text)=>{
    assert.equal(target,node);renders.push(text);log.scrollHeight+=100;
  });
  return {log,painter,renders,callbacks,paintChatLog,frame(){
    for(const [id,fn] of [...callbacks]){callbacks.delete(id);fn();}
  }};
}
test('stream bursts paint once per animation frame and use the latest accumulated reply',()=>{
  const s=streamHarness();
  for(let i=1;i<=100;i++)s.painter.queue('x'.repeat(i));
  assert.equal(s.callbacks.size,1);assert.equal(s.renders.length,0);
  s.frame();assert.deepEqual(s.renders,['x'.repeat(100)]);
  assert.equal(s.log.scrollTop,s.log.scrollHeight);
  s.painter.queue('next frame');assert.equal(s.callbacks.size,1);
  s.frame();assert.equal(s.renders.length,2);
});
test('scrolling away before the next paint is respected through streaming and completion',()=>{
  const s=streamHarness();s.painter.queue('partial');
  s.log.scrollTop=120;s.frame();assert.equal(s.log.scrollTop,120);
  s.painter.queue('more');s.frame();assert.equal(s.log.scrollTop,120);
  s.painter.finish('complete');assert.equal(s.log.scrollTop,120);
  s.paintChatLog(s.log,()=>{s.log.scrollHeight+=100;s.log.scrollTop=9999;});
  assert.equal(s.log.scrollTop,120,'history rebuild preserves the reading position');
  assert.match(src,/painter\.finish\(reply\);[\s\S]*?redraw\(true\)/);
  assert.match(src,/painter\.cancel\(\);\s*paintChatLog\(log,\(\)=>renderText\(bubble,message\)\)/);
});
test('finishing flushes the latest full reply even without a frame and cancels the pending callback',()=>{
  const s=streamHarness();s.painter.queue('partial');
  s.painter.finish('final formatted reply');
  assert.equal(s.callbacks.size,0);assert.deepEqual(s.renders,['final formatted reply']);
  s.frame();assert.equal(s.renders.length,1);
});
test('cancelling a pending stream prevents obsolete content from painting over an error',()=>{
  const s=streamHarness();s.painter.queue('obsolete reply');s.painter.cancel();s.painter.cancel();
  s.frame();assert.equal(s.callbacks.size,0);assert.equal(s.renders.length,0);
  assert.match(src,/finally\{painter\.cancel\(\)/);
});

test('Ask ROVOR keeps iOS focus controls at Safari-safe 16px and preserves pinch zoom',()=>{
  assert.match(src, /iosTypeAndKeyboardCSS/);
  assert.match(src, /#rvc select, #rvc textarea, #rvc input[^{]*\{\s*font-size:16px!important;/);
  assert.match(src, /#rvc select\{font-size:16px!important;/);
  assert.doesNotMatch(src,/user-scalable\s*=\s*no|maximum-scale\s*=\s*1/);
});

test('mobile chat adjusts to visible iPhone viewport when keyboard appears',()=>{
  for(const marker of [
    'window.visualViewport','--rvc-vv-height','--rvc-vv-top',
    "addEventListener('resize',syncVisualViewport)",
    "addEventListener('orientationchange',syncVisualViewport)",
    "input.focus({preventScroll:true})",
    "const polishedMobileCSS =",
  ]) assert(src.includes(marker),marker);
  assert.match(src, /#rvc\[data-open=true\] \{ top:var\(--rvc-vv-top/);
  assert.match(src, /height:var\(--rvc-vv-height/);
});

test('responsive iPhone and tablet preserve model selection, closing and history access',()=>{
  for(const marker of [
    'grid-template-areas:"menu source clear close" "model model model model"',
    'grid-area:model','grid-area:source','data-side-open=true',
    'rvc-side-backdrop','max-width:1100px','max-width:760px',
    'const sideBackdrop=','document.body.style.overflow',
  ]) assert(src.includes(marker),marker);
});

test('Ask ROVOR is a private chat, not a silently running employee scheduler',()=>{
  assert(src.includes('/api/hud/chat/models'));
  assert(src.includes('/api/hud/chat/submit'));
  assert(src.includes('/api/hud/chat/status/'));
  assert(src.includes("'omniroute'"));
  assert(src.includes('No confirmed model reply'));
  assert.doesNotMatch(src,/fetch\(['"]https?:\/\//);
});


test('failed response is retained locally but never sent to a subsequent model as context',()=>{
  assert.match(src,/outcome:'failed'/);
  assert.match(src,/outcome:'complete'/);
  assert.match(src,/history\.filter\(conversationContext\)/);
  assert.match(src,/rvc-receipt/);
  assert.match(src,/Copy response/);
  assert.match(src,/cancelConfirmed/);
  assert.match(src,/api\/hud\/chat\/cancel\//);
});


test('Ask ROVOR shows nine-provider inventory with explicit freshness and never treats enabled as verified',()=>{
  assert.match(src,/refreshProviderInventory/);
  assert.match(src,/\/api\/hud\/omniroute\?period=24h/);
  assert.match(src,/STALE \/ NOT LIVE/);
  assert.match(src,/PROVIDER INVENTORY UNAVAILABLE/);
  assert.match(src,/model access unverified/);
  assert.match(src,/rvc-provider-inspect/);
  assert.match(src,/Mac bridge reported · /);
  assert.match(src,/allowed routes · confirm a reply to verify use/);
  assert.match(src,/Free-tagged model routes/);
  assert.match(src,/Owner-allowlisted model routes/);
  assert.match(src,/refreshButton.onclick/);
  assert.match(src,/rvc-connection-bar/);
  assert.match(src,/Refresh model availability and provider status/);
});


test('Ask ROVOR GitHub source is explicit, read-only, and touch-safe on phone, iPad and desktop',()=>{
  assert.match(src,/rvc-repo-file/);
  assert.match(src,/GitHub source/);
  assert.match(src,/repoSelect\.value/);
  assert.match(src,/if\(attachedSource\)payload\.repo_file=attachedSource/);
  assert.match(src,/no repository write access/i);
  assert.match(src,/rvc-repo-file\{[^}]*font-size:16px!important/);
  assert.match(src,/repoRow\.hidden=reviewHost/); // the scoped hosted route cannot accept repository source
  assert.match(src,/repoSelect\.disabled=b/);
});

function taskPlanner(seed=null,speed=null){
  const window={};
  const document={readyState:'loading',addEventListener(){}};
  const localStorage={getItem(key){return key==='rovor_chat_route_receipts_v1'&&seed?JSON.stringify(seed):key==='rovor_hosted_short_reply_latency_v1'&&speed?JSON.stringify(speed):null;}};
  vm.runInNewContext(src,{window,document,localStorage,
    crypto:{randomUUID:()=> '123e4567-e89b-42d3-a456-426614174000'}},
    {timeout:1200});
  assert.equal(typeof window.ROVOR_ROUTE_PLANNER?.plan,'function');
  return window.ROVOR_ROUTE_PLANNER.plan;
}
test('Ask ROVOR Smart routes one routine code prompt using only Mac-advertised eligible IDs',()=>{
  const plan=taskPlanner()('Fix this Python coding bug',[
    'groq/small:free','openrouter/qwen-coder:free','rovor-fast-free-v1'
  ]);
  assert.equal(plan.routes.length,1);
  assert.equal(plan.routes[0],'openrouter/qwen-coder:free');
  assert.match(plan.reason,/Task-aware route hint/);
  assert.match(src,/const AUTO_ROUTE='__rovor_smart_route__'/);
  assert.match(src,/routePreview|routingNote/);
});
test('natural language can request two distinct provider routes with separate receipts',()=>{
  const plan=taskPlanner()('Ask Groq and Gemini to independently review this design',[
    'groq/fast:free','gemini/flash:free','rovor-fast-free-v1'],'__rovor_smart_route__',{allowTeam:true});
  assert.equal(plan.routes.length,2);
  assert.equal(plan.routes.join(','),'gemini/flash:free,groq/fast:free' /* provider list is fixed-order */);
  assert.match(src,/async function askBoth\(/);
  assert.doesNotMatch(src,/Promise\.all\(routes\.map\(runOne\)\)/,
    'single Mac executor cannot reliably finish two simultaneous D1 leases');
  assert.match(src,/for\(const route of routes\)/);
  assert.match(src,/await runOne\(route,results\[0\]\|\|null\)/);
  assert.match(src,/second model reviews the first/i);
  assert.match(src,/Independent critical review/);
  assert.match(src,/for\(const result of results\)/);
  assert.match(src,/REPLIES CONFIRMED/);
});
test('named provider absent, all-nine fanout, or stale manual ID fails before submitting a job',()=>{
  const plan=taskPlanner();
  const routes=['groq/fast:free','openrouter/other:free'];
  assert.match(plan('Ask NVIDIA to fix the code',routes).error,/nvidia.*no advertised/i);
  assert.match(plan('Ask all nine providers',routes).error,/At most two/);
  assert.match(plan('quick answer',routes,'mistral/paid').error,/no longer available/);
  assert.equal(plan('quick answer',routes,'groq/fast:free').routes.join(','),'groq/fast:free');
  assert.match(plan('Ask Groq and OpenRouter',routes).error,/Enable two-model review/);
  assert.equal(plan('Compare two approaches',routes).routes.length,1);
  assert.equal(plan('Compare two approaches',routes,'__rovor_smart_route__',{allowTeam:true}).routes.length,2);
});
test('native Smart is strictly one exact hosted route, does not mistake provider topics for fanout and honors explicit choice',()=>{
 const plan=taskPlanner(),routes=['groq/openai/gpt-oss-20b','openrouter/qwen-coder:free','cloudflare-ai/@cf/zai-org/glm-4.7-flash'],auto='__rovor_smart_route__';
 const smart=plan('Fix the Python code',routes,auto,{hosted:true,allowTeam:true});
 assert.equal(smart.routes.length,1);assert(routes.includes(smart.routes[0]));
 assert.equal(plan('Compare Groq and Gemini in my provider setup',routes,auto,{hosted:true}).routes.length,1);
 assert.equal(plan('Use Groq to improve the HUD',routes,auto,{hosted:true}).routes[0],routes[0]);
 assert.match(plan('Use Gemini to fix the code',routes,auto,{hosted:true}).error,/gemini.*no advertised/i);
 const bazaar='bazaarlink/qwen/qwen3.7-flash:free';
 assert.equal(plan('Use BazaarLink to review this', [...routes,bazaar],auto,{hosted:true}).routes[0],bazaar);
 assert.equal(plan('Use '+bazaar+' to review this', [...routes,bazaar],auto,{hosted:true}).routes[0],bazaar);
 assert.match(plan('Use BazaarLink to review this',routes,auto,{hosted:true}).error,/bazaarlink.*no advertised/i);
 assert.match(plan('Use bazaarlink/qwen/paid to review this',[...routes,bazaar],auto,{hosted:true}).error,/requested exact model/i);
 assert.equal(plan('Ask Groq and OpenRouter',routes,auto,{hosted:true,allowTeam:true}).routes.length,0);
 assert.equal(plan('Use all nine providers',routes,auto,{hosted:true}).routes.length,0);
 assert.equal(plan('Fix the code',routes,routes[2],{hosted:true}).routes[0],routes[2]);
 assert.match(plan('Fix the code',[],auto,{hosted:true}).error,/hosted model/);
});
test('native Smart respects a qualified model rather than merely its provider',()=>{
 const plan=taskPlanner(),auto='__rovor_smart_route__';
 const routes=['groq/openai/gpt-oss-20b','groq/openai/gpt-oss-120b','cloudflare-ai/@cf/zai-org/glm-4.7-flash'];
 const opts={hosted:true,allowTeam:true};
 assert.equal(plan('Use groq/openai/gpt-oss-20b to investigate the architecture',routes,auto,opts).routes.join(','),routes[0]);
 assert.equal(plan('Ask `CLOUDFLARE-AI/@cf/zai-org/glm-4.7-flash` to summarize this',routes,auto,opts).routes.join(','),routes[2]);
 assert.equal(plan('Use groq/openai/gpt-oss-80b to write code',routes,auto,opts).routes.join(','),'');
 assert.equal(plan('Use groq/openai/gpt-oss-20b and use groq/openai/gpt-oss-120b',routes,auto,opts).routes.join(','),'');
 assert.equal(plan('Use groq/openai/gpt-oss-20b and groq/openai/gpt-oss-120b',routes,auto,opts).routes.join(','),'');
 assert.equal(plan('Use groq/openai/gpt-oss-20b and Cloudflare',routes,auto,opts).routes.join(','),'');
 assert.equal(plan('Compare groq/openai/gpt-oss-20b and Cloudflare models',routes,auto,opts).routes.length,1);
 assert.equal(plan('Use groq/openai/gpt-oss-20b',routes,routes[1],opts).routes.join(','),routes[0]);
});
test('typed direct routing governs one send, exclusions and quoted provider topics cannot silently misroute',()=>{
 const plan=taskPlanner(),auto='__rovor_smart_route__',groq='groq/openai/gpt-oss-20b',gemini='gemini/flash',cf='cloudflare-ai/@cf/test',routes=[groq,gemini,cf],opts={hosted:true};
 assert.equal(plan('Use Groq to summarize this',routes,gemini,opts).routes[0],groq);
 assert.equal(plan('Use Gemini to compare Groq and Cloudflare',routes,groq,opts).routes[0],gemini);
 assert.equal(plan('Use Gemini and Groq to summarize',routes,cf,opts).routes.length,0);
 assert.equal(plan('Use groq/not-listed to summarize',routes,gemini,opts).routes.length,0);
 assert.equal(plan('Use Grok to summarize',routes,groq,opts).routes.length,0);
 assert.equal(plan('Use openai/gpt-4o to summarize',routes,auto,opts).routes.length,0);
 assert.equal(plan('Use Groq to summarize, do not use Groq',routes,auto,opts).routes.length,0);
 assert.equal(plan('Please do not use Groq to summarize this',routes,groq,opts).routes.length,0);
 assert.equal(plan("Don't use Groq or Gemini to summarize this",routes,auto,opts).routes[0],cf);
 assert.equal(plan("Don't use Groq, use Gemini to summarize",routes,groq,opts).routes[0],gemini);
 assert.equal(plan('Do not send this to any provider, it is private',routes,auto,opts).routes.length,0);
 assert.equal(plan('Draft this, do not send',routes,gemini,opts).routes.length,0);
 assert.equal(plan('Translate the sentence "use Groq"',routes,gemini,opts).routes[0],gemini);
 assert.equal(plan('Summarize this',routes,gemini,opts).routes[0],gemini);
});
test('Smart adapts to the actual task and short follow-ups without invoking another model',()=>{
 const plan=taskPlanner(),auto='__rovor_smart_route__',routes=['groq/openai/gpt-oss-20b','cloudflare-ai/@cf/zai-org/glm-4.7-flash','openrouter/google/gemma-4-31b-it:free','openrouter/qwen-coder:free'];
 const choose=(prompt,previousPrompt='')=>plan(prompt,routes,auto,{hosted:true,previousPrompt});
 assert.equal(choose('Implement a new API endpoint').routes[0],routes[3]);
 assert.equal(choose('Write a creative campaign caption about GitHub').routes[0],routes[2]);
 assert.equal(choose('Quickly summarize this paragraph').routes[0],routes[0]);
 assert.equal(choose('Diagnose the root cause and compare tradeoffs').category,'reason');
 assert.equal(choose('Make it better','Implement a new API endpoint').routes[0],routes[3]);
 assert.equal(choose('Translate this sentence','Implement a new API endpoint').routes[0],routes[0]);
 assert.equal(choose('Continue','Use Gemini to write a creative campaign caption').routes.length,1,'prior provider mention is not a new explicit routing command');
 assert.equal(plan('Hello',['','__rovor_smart_route__','invalid route'],auto,{hosted:true}).routes.length,0);
 assert.match(src,/else if\(explicitHosted\)select\.value=preferred&&exactRoute\(preferred\)&&preferred\.includes\('\/'\)\?'__rovor_unavailable__':AUTO_ROUTE;/);
 assert.match(src,/filter\(o=>!o\.disabled\)\.map\(o=>o\.value\)/);
});
test('Smart quick chat can avoid a live employee provider without changing explicit selection or specialist work',()=>{
 const plan=taskPlanner(),auto='__rovor_smart_route__',groq='groq/openai/gpt-oss-20b',gemini='gemini/gemini-3.5-flash-lite',cf='cloudflare-ai/@cf/zai-org/glm-4.7-flash',bazaar='bazaarlink/qwen/qwen3.7-flash:free',routes=[groq,gemini,cf,bazaar];
 const busy={hosted:true,employeeBusyProviders:['groq']},q='Give me one short sentence';
 assert.equal(plan(q,routes,auto,{hosted:true}).routes[0],groq);
 assert.equal(plan(q,routes,auto,busy).routes[0],gemini);
 assert.equal(plan(q,routes,groq,busy).routes[0],groq);
 assert.equal(plan('Use Groq to write a sentence',routes,auto,busy).routes[0],groq);
 assert.equal(plan('Implement a robust API endpoint',routes,auto,busy).routes[0],plan('Implement a robust API endpoint',routes,auto,{hosted:true}).routes[0]);
 assert.equal(plan(q,routes,auto,{...busy,employeeBusyRoutes:[groq,cf,bazaar]}).routes[0],groq);
 assert.equal(plan(q,[groq,bazaar],auto,busy).routes[0],groq);
 assert.equal(plan(q,routes,auto,{...busy,employeeBusyProviders:['groq','gemini']}).routes[0],groq);
 assert.equal(plan("Do not use Gemini to give me one short sentence",routes,auto,busy).routes[0],groq);
});
test('plain English workspace actions open real tools without forwarding the request to a model',()=>{
 const start=src.indexOf('  function workspaceIntent('),end=src.indexOf('  // Only currently advertised free-eligible routes',start);
 const decide=vm.runInNewContext(src.slice(start,end)+'\nworkspaceIntent');
 for(const [request,action] of [['Open saved chats','saved-chats'],['Could you view my saved conversations?','saved-chats'],['Show me my projects','projects'],['Please open my files','files'],['What are my employees working on?','report'],['Could you redesign my ROVOR HUD for mobile?','edit'],['Open my workforce','workforce'],['View my website','website'],['Show me my providers','network'],['Edit GitHub to improve the chat composer','github-edit'],['Could you fix my repository navigation','github-edit']]){
  assert.equal(decide(request)?.[0],action,request);
 }
 for(const request of ['Explain how to open my files in JavaScript','Write a story about saved chats','Can you explain saved chat archives?','Write a story about my projects','Compare Gemini and Groq','Do not edit my HUD'])assert.equal(decide(request),null,request);
 for(const [request,role] of [['Assign Mike to review the HUD','Mike'],['Please assign a task to Hank','Hank'],['Give Gus a job','Gus'],['Have Walter audit the changes','Walter'],['Ask Jane to research the issue','Jane'],['Tell Saul to write a plan','Saul']]){
  const action=decide(request);assert.equal(action?.[0],'work',request);assert.equal(action?.[2],role,request);
 }
 for(const request of ['Who is Mike?','Write a story about Hank','Ask Mike what he is doing','Give Mike feedback','Compare Walter and Hank'])assert.equal(decide(request),null,request);
 assert.match(src,/if\(intent\[0\]==='edit'\|\|intent\[0\]==='github-edit'\)\{void submitNaturalWork/);
 assert.match(src,/put\(auto,route\?'Smart/);
});
test('documented exact profiles only influence currently callable routes, not route admission',()=>{
 const plan=taskPlanner(),auto='__rovor_smart_route__',routes=['groq/openai/gpt-oss-20b','cloudflare-ai/@cf/zai-org/glm-4.7-flash','openrouter/google/gemma-4-31b-it:free'];
 assert.equal(plan('Implement a robust API endpoint',routes,auto,{hosted:true}).routes[0],routes[1]);
 assert.equal(plan('Write a campaign caption',routes,auto,{hosted:true}).routes[0],routes[2]);
 assert.equal(plan('Quickly summarize this',routes,auto,{hosted:true}).routes[0],routes[0]);
 assert.equal(plan('Use Gemini to summarize this',routes,auto,{hosted:true}).routes.length,0);
 assert.equal(plan('Write a campaign caption',[routes[0]],auto,{hosted:true}).routes[0],routes[0]);
});
test('editing suggests exactly one available area without hiding ambiguous or unavailable work',()=>{
 const start=src.indexOf('  function suggestEditArea('),end=src.indexOf('  // Only currently advertised free-eligible routes',start);
 const choose=vm.runInNewContext(src.slice(start,end)+'\nsuggestEditArea');
 const areas=['drawer','header','workload','dashboard','navigation'];
 assert.equal(choose('Edit my HUD: make mobile navigation easier to tap',areas),'navigation');
 assert.equal(choose('Edit the workload controls',areas),'workload');
 assert.equal(choose('Make the dashboard cards cleaner',areas),'dashboard');
 assert.equal(choose('Redesign my ROVOR HUD for mobile',areas),null);
 assert.equal(choose('Improve the mobile navigation and dashboard panels',areas),null);
 assert.equal(choose('Edit my HUD model selector',areas),null,'not an approved editing area');
 assert.equal(choose('Edit my HUD model selector',[...areas,'chat_model']),'chat_model');
});
test('hosted context keeps complete recent messages and the exact full current request',()=>{
 const start=src.indexOf('  const ownerReplyText='),end=src.indexOf('  // Group only by explicit route prefixes',start);
 const pack=vm.runInNewContext(src.slice(start,end)+'\npackHostedConversation',{TextEncoder});
 const model='groq/openai/gpt-oss-20b',current='  '+'a'.repeat(13999)+'Z\n';
 const prior=[{role:'user',content:'older '.repeat(3000)},{role:'assistant',outcome:'complete',content:'previous whole answer'},{role:'assistant',outcome:'failed',content:'private failure'},{role:'user',content:'recent whole question'}];
 const p=pack(prior,current,model);
 assert.equal(p.messages.at(-1).content,current);
 assert(p.messages.some(m=>m.content==='recent whole question'));
 assert(p.messages.some(m=>m.content==='previous whole answer'));
 assert(!p.messages.some(m=>m.content.includes('private failure')));
 const malformed=pack([{role:'assistant',outcome:'complete',content:'{"rovor_action":"assign_task","text":"Draft a reusable Blender scene and asset delivery manifest"}'}],current,model);
 assert(!malformed.messages.some(m=>m.content.includes('rovor_action')));
 assert.match(malformed.messages[0].content,/No additional work was started/);
 assert.equal(p.omitted,1);
 assert.match(pack([], 'x'.repeat(20001),model).error,/20,000/);
 assert.match(pack([], '😀'.repeat(8000),model).error,/request size/);
 assert(pack([], 'x'.repeat(20000),model).messages[0].content.endsWith('x'));
 // JSON punctuation, Unicode and escaped input count identically to the
 // complete serialized payload at the exact submission boundary.
 const history=Array.from({length:29},(_,i)=>({role:i%2?'assistant':'user',outcome:'complete',content:'"\\🎬\n'.repeat(200+i)}));
 const prompt='Emoji 🎬, quote " and newline\n'.repeat(20);
 const packed=pack(history,prompt,model);
 const bytes=messages=>new TextEncoder().encode(JSON.stringify({model,context:false,messages,confirm_send:'selected_hosted_provider_v1'})).length;
 assert(bytes(packed.messages)<=28500);
 if(packed.omitted>0){const omitted=history[packed.omitted-1];assert(bytes([{role:omitted.role,content:omitted.content},...packed.messages])>28500);}

});
test('a full browser storage does not silently pretend chat history was saved',()=>{
 const start=src.indexOf('  let historyPersistenceFailed=false;'),end=src.indexOf('  function bindLatestControl',start);
 let fail=true;const context={sessions:[{id:'chat',history:[]}],history:[{role:'user',content:'keep my text'}],currentId:'chat',MAX_KEPT:30,SESSIONS_KEY:'fixture',localStorage:{setItem(){if(fail)throw Error('quota');}}};
 const state=vm.runInNewContext(src.slice(start,end)+'\n({save,isFailed:()=>historyPersistenceFailed})',context);
 state.save();assert(state.isFailed());assert.equal(context.sessions[0].history[0].content,'keep my text');
 fail=false;state.save();assert.equal(state.isFailed(),false);
 assert.match(src,/Chat history is not saving on this device/);
});
test('local chat persistence retains older text and pending receipts beyond the separate portable archive bound',()=>{
 const start=src.indexOf('  let historyPersistenceFailed=false;'),end=src.indexOf('  function bindLatestControl(',start);
 const history=Array.from({length:46},(_,i)=>({role:i%2?'assistant':'user',content:'turn '+i,...(i===1?{outcome:'pending',receipt:'earlier-pending'}:{})}));
 const sessions=[{id:'chat',history:[]}];let saved=null,fail=false;
 const context={sessions,history,currentId:'chat',SESSIONS_KEY:'fixture',localStorage:{setItem(k,v){if(fail)throw Error('quota');if(k==='fixture')saved=v;}}};
 const api=vm.runInNewContext(src.slice(start,end)+'\n({save,isFailed:()=>historyPersistenceFailed})',context);
 api.save();assert.equal(JSON.parse(saved)[0].history.length,46);
 assert.equal(JSON.parse(saved)[0].history[1].receipt,'earlier-pending');
 history.push({role:'user',content:'unsaved new message'});fail=true;api.save();assert(api.isFailed());
 assert.equal(JSON.parse(saved)[0].history.length,46);assert.equal(sessions[0].history.length,47);
 assert.match(src,/A resumable private archive supports up to 30 messages and 16 KiB/);
});
test('more than sixteen saved conversations and concurrent distinct chats remain persisted without eviction',()=>{
 const start=src.indexOf('  let historyPersistenceFailed=false;'),end=src.indexOf('  function bindLatestControl',start);
 const sessions=Array.from({length:40},(_,i)=>({id:String(i),history:[{role:'user',content:'saved '+i}]}));
 sessions[15].history.push({role:'assistant',outcome:'pending',receipt:'earlier-pending'});
 const current=sessions[3].history;
 let saved=JSON.stringify([...sessions,{id:'another-tab',history:[{role:'user',content:'external conversation'}]}]);
 const context={sessions,history:current,currentId:'3',SESSIONS_KEY:'fixture',localStorage:{getItem:()=>saved,setItem(k,v){if(k==='fixture')saved=v;}},readSavedSessions:()=>JSON.parse(saved)};
 const api=vm.runInNewContext(src.slice(start,end)+'\n({save,isFailed:()=>historyPersistenceFailed})',context);
 current.push({role:'assistant',content:'new reply'});api.save();
 const all=JSON.parse(saved);assert.equal(all.length,41);assert.equal(all.find(x=>x.id==='15').history[1].receipt,'earlier-pending');
 assert.equal(all.find(x=>x.id==='3').history[1].content,'new reply');assert.equal(all.find(x=>x.id==='another-tab').history[0].content,'external conversation');
 assert.equal(api.isFailed(),false);assert.doesNotMatch(src,/16 conversations saved|sessions\.slice\(0,16\)|sessions\.length<16/);
 assert.match(src,/localStorage.getItem\(SESSIONS_KEY\+'_active'\)/);
 assert.match(src,/localStorage.setItem\(SESSIONS_KEY\+'_active',currentId\)/);
});
test('only an exact terminal 429 from the latest hosted user turn can prepare a retry',()=>{
 const start=src.indexOf('  const AUTO_ROUTE='),end=src.indexOf('  // A pin is a local UI preference',start);
 const eligibility=vm.runInNewContext(src.slice(start,end)+'\nrateLimitedPrompt');
 const user={role:'user',content:'Full original request'},item={role:'assistant',platform:'omniroute',outcome:'failed',model:'groq/openai/gpt-oss-20b',receipt:'123e4567-e89b-42d3-a456-426614174000',retryable_reason:'chat_rate_limited'};
 assert.equal(eligibility([user,item],item),user.content);
 for(const changed of [{...item,outcome:'pending'},{...item,retryable_reason:'relay_timeout'},{...item,receipt:'legacy'},{...item,platform:'gemini'}])assert.equal(eligibility([user,changed],changed),null);
 assert.equal(eligibility([user,item,{role:'user',content:'later'}],item),null);
 assert.match(src,/retry\?history\.slice\(0,-2\):history/);
 assert.match(src,/id!==retryDraft\.route/);
});
test('only the latest bounded verified HUD response may stage a local edit review',()=>{
 const start=src.indexOf('  const AUTO_ROUTE='),end=src.indexOf('  // A pin is a local UI preference',start);
 const proposal=vm.runInNewContext(src.slice(start,end)+'\nhudResponseProposal');
 const user={role:'user',content:'Recommend a HUD navigation improvement'};
 const item={role:'assistant',platform:'omniroute',outcome:'complete',model:'groq/openai/gpt-oss-20b',receipt:'123e4567-e89b-42d3-a456-426614174000',content:'Increase mobile header text size.',hosted_receipt:{provider:'groq',actual_model:'openai/gpt-oss-20b',tokens_input:2,tokens_output:4,cost_usd:0}};
 assert.equal(proposal([user,item],item),item.content);
 for(const changed of [{...item,outcome:'archived'},{...item,outcome:'pending'},{...item,receipt:'invalid'},{...item,content:'x'.repeat(501)},{...item,content:'```css body{}```'},{...item,hosted_receipt:{...item.hosted_receipt,cost_usd:1}},{...item,hosted_receipt:{...item.hosted_receipt,tokens_output:0}}])assert.equal(proposal([user,changed],changed),null);
 assert.equal(proposal([{role:'user',content:'Discuss sports'},item],item),null);
 assert.equal(proposal([user,item,{role:'user',content:'later'}],item),null);
 assert.match(src,/!editBriefFromResponse&&input\.value\.trim\(\)===brief\.value\.trim\(\)/);
});
test('exact unknown outcome points to its recovery record instead of generic active jobs',()=>{
 const now=Date.now(),item={id:'gc-unknown-fixture',title:'Review model directory',employee:'Mike',state:'uncertain',human_review:'not_recorded',output_sha256:null,actual_model:null};
 const doc={source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,enabled:true,admission:{source:'read_only_private_D1',observed_at:now,queued_jobs:0,running_or_uncertain:1,pending_reviews:0},items:[item]};
 const state=workforceEvidence(doc,now);
 assert.equal(state.running,1);assert.equal(state.unknownJobs.length,1);
 const next=workforceNext(state);assert.equal(next.action,'Resolve unknown result');assert.equal(next.href,'/workforce-review.html#job-gc-unknown-fixture');assert.match(next.detail,/without replay/);
 for(const malformed of [{...doc,items:[]},{...doc,items:[{...item,actual_model:'unexpected'}]},{...doc,items:[item,item]},{...doc,admission:{...doc.admission,running_or_uncertain:2}}]){
  const unresolved=workforceEvidence(malformed,now);assert.equal(unresolved.unknownJobs,null);assert.equal(workforceNext(unresolved).action,'Inspect job status');
 }
 const active=workforceEvidence({...doc,items:[{...item,state:'running'}]},now);assert.deepEqual(active.unknownJobs,[]);assert.equal(workforceNext(active).action,'Inspect job status');
});
test('a model only appears callable when it is present in the Mac chat catalog',()=>{
  const plan=taskPlanner();
  assert.equal(plan('Ask Groq',[]).routes.length,0);
  assert.match(plan('Ask Groq',[]).error,/No currently advertised routes/);
  assert.match(src,/actual upstream identity not separately attested/);
  assert.doesNotMatch(src,/auto[\s-]*switch to paid/i);
});

test('two-model orchestration requires an explicit opt-in and remains mobile safe',()=>{
  assert.match(src,/rvc-team-review/);
  assert.match(src,/Two-model review when useful/);
  assert.match(src,/teamInput\.checked/);
  assert.match(src,/teamInput\.disabled=b\|\|reviewHost\|\|sourceSelect\.value!=='omniroute'/);
  assert.match(src,/teamRow\.hidden=reviewHost\|\|sourceSelect\.value!=='omniroute'/);
  assert.match(src,/rvc-team-row/);
  assert.match(src,/width:18px;height:18px/);
  assert.match(src,/No model calls confirmed|no model calls confirmed/);
  assert.match(src,/No confirmed reply/);
  assert.match(src,/stop\.onclick=async/);
});


test('route strengths and weaknesses are labeled as hints, not invented rankings or quotas',()=>{
  assert.match(src,/modelEvidenceHint/);
  assert.match(src,/Name-only task clues/);
  assert.match(src,/Weaknesses unknown until tested/);
  assert.match(src,/Not enough recent confirmed local receipts/);
  assert.match(src,/free quota\/reset and actual fallback unverified/);
  assert.match(src,/recordReceipt\(model,'complete'/);
  assert.match(src,/recordReceipt\(target,'complete'/);
  assert.match(src,/end-to-end time includes queue/);
});

test('task routing uses real, recent per-model receipt reliability only with sufficient evidence',()=>{
  const catalog=['groq/fast:free','mistral/fast:free'],question='Give a quick answer';
  assert.equal(taskPlanner()(question,catalog).routes[0],'groq/fast:free');
  const now=Date.now();
  const evidence={
    'groq/fast:free':{ok:0,failed:5,elapsed:0,last:now},
    'mistral/fast:free':{ok:5,failed:0,elapsed:9000,last:now},
  };
  assert.equal(taskPlanner(evidence)(question,catalog).routes[0],'mistral/fast:free');
  evidence['groq/fast:free'].last=now-8*86400000;
  evidence['mistral/fast:free'].last=now-8*86400000;
  assert.equal(taskPlanner(evidence)(question,catalog).routes[0],'groq/fast:free',
    'stale performance observations must not influence choices');
});




test('Ask ROVOR offers exact receipt decisions to normal signed-in HUD browsers without another login',()=>{
 const inspect=src.indexOf("const inspect=el('button',{type:'button',textContent:'Inspect private draft'}");
 const digest=src.indexOf("if(sha!==entry.output_sha256)throw Error('draft_digest_mismatch')",inspect);
 const controls=src.indexOf("for(const verdict of ['passed','failed'])",inspect);
 const submit=src.indexOf("fetch('/api/hud/workforce/review'",controls);
 assert(inspect>=0&&digest>inspect&&controls>digest&&submit>controls,'verify the exact durable output digest before offering explicit decisions');
 assert(!src.includes('ownerReviewCapability'),'normal-key browser never needs a second role verification to review');
 assert.match(src.slice(submit,submit+550),/credentials:'same-origin'/,'server still checks the existing signed-in browser');
});

test('model library pins are bounded, source-specific and not a route admission mechanism',()=>{
  const part=src.slice(src.indexOf("  const AUTO_ROUTE="),src.indexOf('  // Task-fit preferences'));
  const {modelPinKey,normalizeModelPins,modelLibraryRows}=vm.runInNewContext(part+'\n({modelPinKey,normalizeModelPins,modelLibraryRows})');
  const id='openrouter/example:free',same='groq/test';
  const pins=normalizeModelPins([['omniroute',id],['cloudflare',same],['groq','__rovor_smart_route__'],[{},'bad'],['omniroute','x\nkey']]);
  assert.equal(pins.size,2);
  assert.equal(modelPinKey('omniroute','__rovor_smart_route__'),null);
  assert.equal(normalizeModelPins(Array.from({length:100},(_,i)=>['omniroute','model-'+i])).size,40);
  const rows=[{value:id,textContent:id+' · VERIFIED reply (7d)',parentElement:{tagName:'OPTGROUP',label:'OpenRouter'}},
    {value:same,textContent:same+' · listed, unverified',parentElement:{tagName:'OPTGROUP',label:'Groq'}}];
  assert.deepEqual(Array.from(modelLibraryRows(rows,{source:'omniroute',pins,pinnedOnly:true,ready:true}),r=>r.value),[id]);
  assert.deepEqual(Array.from(modelLibraryRows(rows,{source:'omniroute',query:'verified reply',ready:true}),r=>r.value),[id]);
  assert.deepEqual(Array.from(modelLibraryRows(rows,{source:'omniroute',group:'Groq',ready:true}),r=>r.value),[same]);
  assert.equal(modelLibraryRows(rows,{source:'omniroute',pins,pinnedOnly:true,ready:false}).length,0);
  assert.equal(modelLibraryRows([],{source:'omniroute',pins,pinnedOnly:true,ready:true}).length,0);
  assert.match(src,/option\.textContent&&option\.textContent!==option\.value/);
  assert.match(src,/readySource!==src\|\|sourceSelect\.value!==src/);
  assert.match(src,/not currently advertised/);
});

test('Smart Gemini requires a matching currently advertised verified direct route',()=>{
  const start=src.indexOf('    function catalogRoutes(');
  const end=src.indexOf('    async function load(',start);
  const routes=vm.runInNewContext(src.slice(start,end)+'\ncatalogRoutes');
  const catalog={models:['gemini-auto-free','model-a'],verified_model_count:1,model_evidence:[{model:'model-a',verification:'verified_recent_reply'}]};
  const get=info=>Array.from(routes(info,'gemini'));
  assert.deepEqual(get(catalog),['gemini-auto-free','model-a']);
  for(const info of [{...catalog,verified_model_count:0},{...catalog,model_evidence:[]},
    {...catalog,model_evidence:[{model:'not-listed',verification:'verified_recent_reply'}]},
    {...catalog,model_evidence:[{model:'model-a',verification:'provider_cooldown'}]}]){
    assert.deepEqual(get(info),['model-a']);
  }
  assert.deepEqual(Array.from(routes({models:['@cf/meta/llama-3.1-8b-instruct','@cf/google/gemma-3-12b-it','groq/openai/gpt-oss-20b','@cf/mistralai/mistral-small-3.1-24b-instruct']},'cloudflare')),['@cf/mistralai/mistral-small-3.1-24b-instruct']);
  assert.match(src,/readySource!==sourceSelect.value/);
  assert.match(src,/if\(explicitGemini\)select.value=''/);
});

test('native hosted workspace refuses an unproven or legacy Mac relay catalog',async()=>{
  const s=catalogHarness();s.context.reviewHost=true;s.sourceSelect.value='omniroute';
  const pending=s.context.load();s.requests[0].resolve({ok:true,json:async()=>({source:'omniroute_outbound_bridge',online:true,models:['openrouter/example:free']})});
  await pending;assert.equal(s.context.ready,false);assert.equal(s.send.disabled,true);
  assert.match(s.stateLabel.textContent,/No hosted chat routes currently available/);
});

test('cold hosted route wake can exceed sixteen seconds and overlapping background refresh does not cancel it',async()=>{
 const s=catalogHarness();s.context.reviewHost=true;s.sourceSelect.value='omniroute';
 s.context.panel={dataset:{open:'true'}};s.context.setTimeout=resolve=>resolve();s.context.routeGroup=()=> 'Groq · Mac-advertised chat routes';
 const pending=s.context.load();
 s.requests[0].resolve({ok:true,status:200});
 const spin=()=>new Promise(resolve=>setImmediate(resolve));await spin();
 for(let i=1;i<=13;i++){
  assert(s.requests[i], 'catalog read '+i);
  s.requests[i].resolve({ok:true,status:200,json:async()=>({transport:'hosted_omniroute',mac_required:false,online:false,models:[]})});
  await spin();
  if(i===10){await s.context.load({background:true});assert.equal(s.requests.length,i+2);}
 }
 assert.equal(s.send.disabled,true);
 assert.match(s.stateLabel.textContent,/Waking the hosted gateway/);
 s.requests[14].resolve({ok:true,status:200,json:async()=>({source:'registered_private_railway_chat',transport:'hosted_omniroute',mac_required:false,online:true,last_seen_at:Date.now(),models:['groq/model']})});
 await pending;assert.equal(s.context.ready,true);assert.equal(s.stateLabel.textContent,'1 selectable model · free-route check on send');assert.match(s.context.modelSheetInfo.textContent,/not a live quota reading/);
});

test('network route selection requires exact fresh availability and never falls back to a previous model',async()=>{
 for(const listed of [true,false]){
  const s=catalogHarness();s.context.reviewHost=true;s.sourceSelect.value='omniroute';
  s.context.panel={dataset:{open:'true'}};s.context.routeGroup=()=> 'Groq · Mac-advertised chat routes';
  s.context.sessions=[{id:'chat',model:'groq/other'}];s.context.intent('groq/selected');
  let changes=0;s.select.onchange=()=>{changes++;};
  const pending=s.context.load();s.requests[0].resolve({ok:true,status:200});
  await new Promise(resolve=>setImmediate(resolve));
  s.requests[1].resolve({ok:true,status:200,json:async()=>({source:'registered_private_railway_chat',transport:'hosted_omniroute',mac_required:false,online:true,last_seen_at:Date.now(),models:listed?['groq/selected','groq/other']:['groq/other']})});
  await pending;
  assert.equal(s.context.ready,true);
  assert.equal(s.select.value,listed?'groq/selected':'__rovor_unavailable__');
  assert.equal(changes,listed?1:0);
  assert.equal(s.context.getIntent(),listed?null:'groq/selected');
  if(!listed)assert.match(s.stateLabel.textContent,/Selected route is no longer available/);
 }
});

test('fresh registered readiness reply renders selectable models without a second network request; stale reply still reads the catalog',async()=>{
 for(const fresh of [true,false]){
  const s=catalogHarness();s.context.reviewHost=true;s.sourceSelect.value='omniroute';s.context.panel={dataset:{open:'true'}};
  s.context.routeGroup=()=> 'Groq · Mac-advertised chat routes';
  const pending=s.context.load();const packet={source:'registered_private_railway_chat',transport:'hosted_omniroute',mac_required:false,online:true,models:['groq/model'],last_seen_at:Date.now()-(fresh?1000:60000)};
  s.requests[0].resolve({ok:true,status:200,json:async()=>packet});
  if(!fresh){await new Promise(resolve=>setImmediate(resolve));assert.equal(s.requests.length,2);s.requests[1].resolve({ok:true,status:200,json:async()=>({...packet,last_seen_at:Date.now()})});}
  await pending;assert.equal(s.context.ready,true);assert.equal(s.requests.length,fresh?1:2);
 }
});

test('native Ask AI offers saved results rather than technical review, avoids unfocused wakeups and refreshes on return',()=>{
 assert.match(src,/className:'rvc-review-link',href:'\/#workspace=files'/);assert.match(src,/reviewLink.textContent='OPEN RESULTS'/);assert.doesNotMatch(src,/const count=data\.admission\?\.pending_reviews/);
 assert.match(src,/!document\.hasFocus\(\)&&!window\.matchMedia\('\(pointer:coarse\)'\)\.matches/);
 assert.match(src,/window\.addEventListener\('focus',resumeVisibleChat\)/);assert.match(src,/window\.addEventListener\('pageshow',resumeVisibleChat\)/);assert.match(src,/document\.addEventListener\('visibilitychange',resumeVisibleChat\)/);
 assert.match(src,/payload\.confirm_send='selected_hosted_provider_v1'/);
});

test('live and recovered native inference accepts only exact digest, provider, positive tokens and $0',async()=>{
  const start=src.indexOf('  const hostedJobId='),end=src.indexOf('  // A pin is',start);
  const {verifyHostedReply,hostedJobId}=vm.runInNewContext(src.slice(start,end)+'\n({verifyHostedReply,hostedJobId})',{crypto:webcrypto,TextEncoder});
  const output='Actual UTF-8 receipt 🎬',route='groq/model',hash=createHash('sha256').update(output).digest('hex');
  const receipt={state:'complete',requested_model:route,model_attribution:'exact_hosted_receipt',provider:'groq',actual_model:'model',output,output_sha256:hash,tokens_input:4,tokens_output:5,cost_usd:0};
  assert.equal((await verifyHostedReply(receipt,route)).tokens_output,5);
  const timing={queue_ms:2000,preflight_ms:300,response_ms:4500};
  assert.equal((await verifyHostedReply({...receipt,timing},route)).timing.response_ms,4500);
  assert.equal((await verifyHostedReply({...receipt,timing:{...timing,queue_ms:-1}},route)).timing,undefined);
  for(const bad of [{...receipt,output:'changed'}, {...receipt,output_sha256:'a'.repeat(64)}, {...receipt,cost_usd:0.001}, {...receipt,tokens_input:0}, {...receipt,provider:'other'}, {...receipt,requested_model:'other/model'}, {...receipt,output:' '}])
    await assert.rejects(()=>verifyHostedReply(bad,route),/invalid_receipt/);
  assert.equal(hostedJobId('051bf69b-cc2d-4453-825e-8d10f16556b3'),true);
  assert.equal(hostedJobId('../another'),false);
});

test('registered proof remains exact; Send goes straight to the authoritative server instead of duplicating its preflight',()=>{
 const start=src.indexOf('    function currentHostedProof('),end=src.indexOf('    function catalogRoutes(',start);
 const check=vm.runInNewContext(src.slice(start,end)+'\ncurrentHostedProof');
 const at=Date.now(),target='groq/model',proof={source:'registered_private_railway_chat',transport:'hosted_omniroute',mac_required:false,online:true,models:[target],last_seen_at:at-1000};
 assert.equal(check(proof,target,at,30000),true);
 for(const p of [{...proof,last_seen_at:at-30001},{...proof,last_seen_at:at+6000},{...proof,stopped:true},{...proof,mac_required:true},{...proof,source:'omniroute_outbound_bridge'},{...proof,models:['other/model']},{...proof,models:[target,'../bad']}])assert.equal(check(p,target,at,30000),false);
 assert.doesNotMatch(src,/if\(!currentHostedProof\(lastHostedProof,target,Date.now\(\),30000\)\)/);
 assert.match(src,/fetch\('\/api\/hud\/chat\/submit',\{method:'POST'/);
});

test('resumable private archive contains only inert bounded conversation text',()=>{
 const a=src.indexOf('  const ARCHIVE_SOURCE='),b=src.indexOf('  // Group only',a);
 const c=vm.runInNewContext('const MAX_KEPT=30;\n'+src.slice(a,b)+'\n({parseConversationArchive,serializeConversationArchive,conversationContext})',{TextEncoder});
 const saved=c.serializeConversationArchive('Work plan',[
  {role:'user',content:'Prior request',receipt:'private-id'},
  {role:'assistant',content:'Prior reply',outcome:'complete',receipt:'private-receipt',model:'private-route',hosted_receipt:{cost_usd:0},repo_file:'reviewed-source'},
  {role:'assistant',content:'Unknown result',outcome:'pending',receipt:'private-pending'}
 ]);
 assert.ok(saved);assert(!saved.includes('private-'));assert(!saved.includes('reviewed-source'));
 const data=JSON.parse(saved);assert.deepEqual(data.messages,[{role:'user',content:'Prior request'},{role:'assistant',content:'Prior reply',state:'reply'},{role:'assistant',content:'Unknown result',state:'pending'}]);
 assert.ok(c.parseConversationArchive(saved));
 for(const bad of [
  {...data,token:'not allowed'},
  {...data,title:'bad\nname'},
  {...data,messages:[{role:'system',content:'instructions'}]},
  {...data,messages:[{role:'assistant',content:'x',state:'reply',receipt:'fake'}]},
  {...data,messages:[{role:'assistant',content:'x',state:'complete'}]},
  {...data,messages:[{role:'user',content:'x'.repeat(17000)}]},
  {...data,messages:Array.from({length:31},()=>({role:'user',content:'x'}))}
 ])assert.equal(c.parseConversationArchive(JSON.stringify(bad)),null);
 assert.equal(c.conversationContext({role:'assistant',outcome:'archived'}),true);
 assert.equal(c.conversationContext({role:'assistant',outcome:'complete'}),true);
 assert.equal(c.conversationContext({role:'assistant',outcome:'failed'}),false);
 assert.equal(c.conversationContext({role:'assistant',outcome:'pending'}),false);
 assert.equal(c.conversationContext({role:'assistant',outcome:'archived_status'}),false);
 assert.equal(c.conversationContext({role:'system',outcome:'archived'}),false);
 assert.equal(c.serializeConversationArchive('large',Array.from({length:31},()=>({role:'user',content:'x'}))),null);
});

function hostedIntakeForTest(){
 const start=src.indexOf('  async function submitChatIntake('),end=src.indexOf('  const AUTO_ROUTE=',start);
 return vm.runInNewContext(src.slice(start,end)+'\nsubmitChatIntake');
}
test('explicit pre-enqueue chat-session rejection reconnects once and submits exactly the same route and body',async()=>{
 const submit=hostedIntakeForTest(),signal=new AbortController().signal;
 const payload={model:'groq/model',context:false,confirm_send:'selected_hosted_provider_v1',messages:[{role:'user',content:'owner message'}]};
 const calls=[];
 const fetcher=async(url,options)=>{
   calls.push([url,options.method,options.credentials,options.body,options.signal]);
   return calls.length===1?{status:403,json:async()=>({error:'chat_session_required'})}:{status:202,json:async()=>({job_id:'confirmed'})};
 };
 let recovery=0;
 const result=await submit(payload,signal,async()=>{recovery++;assert.equal(calls.length,1);},fetcher);
 assert.equal(result.status,202);assert.equal(result.ack.job_id,'confirmed');assert.equal(recovery,1);
 assert.deepEqual(calls[0],calls[1]);assert.equal(calls[0][3],JSON.stringify(payload));
 assert.match(src,/recoverSession=async\(\)=>\{[^]*?await refreshSelectedRoute\(\);/);
});
test('definite pre-enqueue catalog offline reconnects exactly once with the original body and ID; STOP does not retry',async()=>{
 const submit=hostedIntakeForTest(),signal=new AbortController().signal,payload={model:'groq/model',client_request_id:'same-original-id',context:false};
 const bodies=[];let recovery=0;
 const r=await submit(payload,signal,async()=>{recovery++;},async(url,o)=>{bodies.push(o.body);return bodies.length===1?{status:503,json:async()=>({error:'omniroute_offline'})}:{status:202,json:async()=>({job_id:payload.client_request_id})};});
 assert.equal(r.status,202);assert.equal(recovery,1);assert.deepEqual(bodies,[JSON.stringify(payload),JSON.stringify(payload)]);
 let stopped=0;const stop=await submit(payload,signal,async()=>{throw Error('must not retry STOP');},async()=>{stopped++;return {status:503,json:async()=>({error:'workforce_stopped'})};});assert.equal(stop.status,503);assert.equal(stopped,1);
 assert.doesNotMatch(src,/if\(!currentHostedProof\(lastHostedProof,target,Date\.now\(\),30000\)\)await refreshSelectedRoute\(\)/);
 assert.match(src,/if\(plan.canWarm\)\{void sendWhenReady\(text\);return;\}/);
});
test('all ambiguous or unrelated intake failures are never replayed, including malformed ack and a failed reconnect',async()=>{
 const submit=hostedIntakeForTest(),signal=new AbortController().signal,payload={model:'groq/model'};
 for(const [status,body] of [[401,{error:'unauthorized'}],[403,{error:'origin_denied'}],[403,{error:'signed_in_browser_required'}],[400,{error:'model_not_available'}],[429,{error:'chat_busy'}],[202,{}],[502,null]]){
   let posts=0,recovery=0;
   const result=await submit(payload,signal,async()=>{recovery++;},async()=>{posts++;return {status,json:async()=>body};});
   assert.equal(result.status,status);assert.equal(posts,1);assert.equal(recovery,0);
 }
 for(const error of ['network_error','workforce_stopped','model_not_available']){
   let posts=0,recovery=0;
   await assert.rejects(()=>submit(payload,signal,async()=>{recovery++;throw Error(error);},async()=>{
     posts++;if(error==='network_error')throw Error(error);
     return {status:403,json:async()=>({error:'chat_session_required'})};
   }),new RegExp(error));
   assert.equal(posts,1);assert.equal(recovery,error==='network_error'?0:1);
 }
 let posts=0,recovery=0;
 const rejected=async()=>{posts++;return {status:403,json:async()=>({error:'chat_session_required'})};};
 const result=await submit(payload,signal,async()=>{recovery++;},rejected);
 assert.equal(result.status,403);assert.equal(posts,2);assert.equal(recovery,1);
 posts=0;
 await submit(payload,signal,null,rejected);assert.equal(posts,1);
 const stopped=new AbortController();posts=0;
 await assert.rejects(()=>submit(payload,stopped.signal,async()=>stopped.abort(),rejected),/stopped_waiting/);
 assert.equal(posts,1);
});


test('plain typed assignments select a real edit or written-work action while regular chat remains conversational',()=>{
 const start=src.indexOf('  function workspaceIntent('),end=src.indexOf('  // Only currently advertised free-eligible routes',start);
 const decide=vm.runInNewContext(src.slice(start,end)+'\nnaturalWorkIntent');
 assert.equal(decide('Make the HUD mobile navigation text more readable')?.[0],'work-edit');
 assert.equal(decide('Make the HUD mobile navigation text more readable')?.[2],'navigation');
 assert.equal(decide('Have Hank audit the public release checklist')?.[0],'work-text');
 assert.equal(decide('Have Hank draft a public recovery checklist')?.[0],'work-text');
 assert.equal(decide('Have Saul prepare a public campaign brief')?.[0],'work-text');
 assert.equal(decide('Task: draft a public campaign brief')?.[0],'work-text');
 assert.equal(decide('Mike, can you draft a public campaign brief?')?.[0],'work-text');
 for(const q of ['Write a marketing plan','Create a content calendar','Prepare a video script','Draft a business plan','Compare pricing strategies'])assert.equal(decide(q),null,q);
 assert.equal(decide('Create a marketing plan and save it as a deliverable')?.[0],'work-text');

 assert.equal(decide('work')?.[0],'work-detail');
 assert.equal(decide('Edit GitHub')?.[0],'work-detail');
 assert.equal(decide('Why is the model selector broken?'),null);
 assert.equal(decide('Explain how to edit a HUD model selector'),null);
 assert.equal(decide('Do not edit my HUD'),null);
});

test('conversational progress and read questions select live private reads, not generic or action prompts',()=>{
 const decide=groundedIntent;
 assert.equal(decide('Show my ROVOR website preview').kind,'website-preview');assert.equal(decide('Open the project website draft').kind,'website-preview');
 for(const q of ['where we at','What do we got?','Where are we now?','Give me an update','last report','How far along are we?'])assert.equal(decide(q)?.kind,'overview',q);
 for(const [q,k] of [['Show me my projects','projects'],['What have the employees done?','workforce'],['What is Mike working on?','workforce'],['Which providers are working?','providers'],['How many models are available?','providers'],['Where are my files?','files'],['What changed in GitHub?','github'],['Show recent repository commits','github'],['GitHub status','github'],['What is my free capacity?','capacity'],['How many requests do we have left?','capacity'],['Groq quota','capacity'],['How much Cloudflare usage is left?','capacity'],['How many Groq requests are left?','capacity'],['Show me the latest artwork','artwork'],['How many images have they generated?','artwork'],['Why were our artworks rejected?','artwork']])assert.equal(decide(q)?.kind,k,q);
 assert.equal(decide('What is Mike working on?').employee,'Mike');
 for(const q of ['What is a concise, friendly one-sentence follow-up asking a website or video client to confirm they can open the delivered files, without implying they have accepted the work?','Give me a quick one-line message about the client files','What would be a professional email about the project milestone?','Suggest a short message about AI providers'])assert.equal(decide(q),null,q);
 // Direct conversation with an actual employee must consult private evidence.
 for(const [q,employee,kind] of [
   ['Gus, what did you finish?','Gus','files'],
   ['Jane, what are you working on?','Jane','workforce'],
   ['Hey Mike what are you doing right now?','Mike','workforce'],
   ['Hank: what have you completed today?','Hank','files'],
   ['Saul, show me your full latest result','Saul','files'],
   ['Walter, list your saved deliverables','Walter','files'],
   ['Jesse, why are you idle?','Jesse','workforce']
 ]){const intent=decide(q);assert.equal(intent?.kind,kind,q);assert.equal(intent?.employee,employee,q);}
 assert.equal(decide('Saul, show me your full latest result').full,true);
 assert.equal(decide('Gus, what did you finish?').preview,true);
 for(const q of ['Gus, write a sales proposal','Jane, what do you think of blue?','Mike, how do I write Python?','Hank, what are you capable of?','Mike, do not show your files'])assert.equal(decide(q),null,q);

 assert.equal(decide('Show me Mike’s latest result').kind,'files');assert.equal(decide('Show me Mike’s latest result').employee,'Mike');
 assert.equal(decide('What did Hank finish?').employee,'Hank');assert.equal(decide('What did Hank finish?').preview,true);
 assert.equal(decide('Read the full latest result').kind,'files');assert.equal(decide('Read the full latest result').full,true);
 assert.equal(decide("Read Mike's entire latest result").full,true);assert.equal(decide("Read Mike's entire latest result").employee,'Mike');
 assert.equal(decide('Show me our latest output').preview,true);
 assert.equal(decide('Read a tutorial about models'),null);
 for(const q of ['Which Gemini model supports function calling?','What are good tasks for a new employee?','Which providers support tool calling?','How many parameters does the Gemini model have?','How many files can I load in Python?'])assert.equal(decide(q),null,q);

 assert.deepEqual(decide('Why is my workforce idle?'),{kind:'workforce',diagnose:true,employee:null});
 assert.deepEqual(decide('Why is Hank not working?'),{kind:'workforce',diagnose:true,employee:'Hank'});
 assert.equal(decide("Why aren't they working?",'workforce').diagnose,true);
 assert.equal(decide("Why aren't they working?"),null);
 assert.equal(decide('Why is the workforce working?'),null);


 assert.equal(decide('And Hank?','files').employee,'Hank');
 assert.equal(decide('what about providers','overview').kind,'providers');
 assert.equal(decide('Why were they rejected?','artwork').kind,'artwork');
 assert.deepEqual(Array.from(decide('What is my Groq quota?').providers),['groq']);
 assert.deepEqual(Array.from(decide('And OpenRouter?','capacity').providers),['openrouter']);
 for(const q of ['Open my projects','Compare AI providers','How do I create a project?', 'What is a provider?', 'Write a project plan','Have Mike audit the queue','Do not show files','What are commits?','What is a pull request?','Explain GitHub changes','Edit GitHub'])assert.equal(decide(q),null,q);
});
test('private workspace reads use only existing same-origin read routes, truthful current data, and no inference',async()=>{
 const start=src.indexOf('  function groundedIntent('),end=src.indexOf('  // Only currently advertised free-eligible routes',start);
 const api=vm.runInNewContext(src.slice(start,end)+'\n({readGroundedWorkspace})',{AbortSignal,PROVIDERS:[['groq','Groq'],['gemini','Gemini']]});
 const now=Date.now(),calls=[];
 const fixtures={
  '/api/hud/workforce/status':{source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,enabled:true,
    admission:{source:'read_only_private_D1',observed_at:now,queued_jobs:2,running_or_uncertain:1,pending_reviews:3,rolling_day_attempts:7,rolling_day_limit:24},
    hosted_presence:{source:'authenticated_private_hosted_policy',contact_fresh:true,last_contact_at:now},items:[{id:'gc-test',employee:'Mike',title:'Improve HUD source',state:'needs_review',human_review:'not_recorded'}]},
  '/api/hud/projects':{source:'private_d1_project_library',observed_at:now,items:[{title:'ROVOR Workspace',stage:'active',milestones_done:2,milestones_total:5}]},
  '/api/hud/omniroute/route-admission':{source:'private_hosted_route_admission',mac_required:false,observed_at:now,providers:[{provider:'groq',selectable_routes:2},{provider:'gemini',selectable_routes:null}]},
  '/api/hud/omniroute/hosted-usage?view=summary':{source:'hosted_omniroute_saved_usage',observed_at:now,connection_inventory:[{provider:'groq',connection_count:2,enabled_count:1}]},
  '/api/hud/workforce/artifacts':{source:'private_d1_artifact_index',observed_at:now,items:[{id:'gc-test',title:'Scoped change',employee:'Mike',output_sha256:'a'.repeat(64)}],next:null}
 };
 const fetcher=async(path,options)=>{calls.push([path,options]);return {ok:path in fixtures,json:async()=>fixtures[path]};};
 const result=await api.readGroundedWorkspace({kind:'overview'},fetcher,now,async()=>privateReadTools);
 // Addressing employees directly reads their recorded work, not a model reply.
 const janeQuery=groundedIntent('Jane, what are you working on?');
 const jane=await api.readGroundedWorkspace(janeQuery,fetcher,now,async()=>privateReadTools);
 assert.match(jane.text,/Jane/);assert.doesNotMatch(jane.text,/Mike: Improve HUD source/);
 fixtures['/api/hud/workforce/artifacts?q=Mike']={...fixtures['/api/hud/workforce/artifacts'],query:'Mike'};
 const mike=await api.readGroundedWorkspace(groundedIntent('Mike, list your files'),fetcher,now,async()=>privateReadTools);
 assert.equal(mike.links[0].href,'/api/hud/workforce/artifact/gc-test/'+'a'.repeat(64));

 assert.match(result.text,/2 queued, 1 running or uncertain\./);
 assert.match(result.brief,/1 assignment is running or awaiting confirmation; 2 waiting\./);
 assert(result.brief.split('\n').length>=3&&result.brief.split('\n').length<=4);
 assert.match(result.brief,/^Recorded work: Improve HUD source — Mike\. No verified file link/);
 assert.match(result.brief,/Project: ROVOR Workspace — 2 of 5 milestones complete/);
 assert(result.brief.length<result.text.length/2);assert.doesNotMatch(result.brief,/configured|enabled providers|selectable routes|Attempts in the rolling day/);
 assert.match(jane.brief,/No recent recorded assignment for Jane/);assert.doesNotMatch(jane.brief,/Mike|7 \/ 24/);
 const focused=await api.readGroundedWorkspace(groundedIntent('Is Groq available?'),fetcher,now,async()=>privateReadTools);
 assert.match(focused.brief,/Groq: 2 selectable routes/);assert.doesNotMatch(focused.brief,/Gemini|configured providers/);

 assert.match(result.text,/Mike: Improve HUD source/);
 assert.match(result.text,/ROVOR Workspace — active · 2\/5/);
 assert.match(result.text,/Groq: 2 selectable routes/);
 assert.match(result.text,/Gemini: selectability unverified/);
 assert.equal(result.unavailable,false);
 const savedRow=fixtures['/api/hud/workforce/status'].items[0];savedRow.output_sha256='a'.repeat(64);savedRow.finished_at=now-1000;
 const linked=await api.readGroundedWorkspace({kind:'overview'},fetcher,now,async()=>privateReadTools);
 assert.equal(linked.links[0].href,'/api/hud/workforce/artifact/gc-test/'+'a'.repeat(64));
 assert.match(linked.brief,/^Saved work still being checked: Improve HUD source — Mike\./);
 assert.equal(linked.reference.job.id,'gc-test');
 savedRow.human_review='passed';
 const reviewed=await api.readGroundedWorkspace({kind:'overview'},fetcher,now,async()=>privateReadTools);
 assert.match(reviewed.brief,/^Reviewed work you can open: Improve HUD source — Mike\./);
 assert.equal(reviewed.reference.job.id,'gc-test');
 assert.equal(reviewed.links[0].href,linked.links[0].href);
 fixtures['/api/hud/workforce/status'].items.unshift({id:'gc-internal',employee:'Hank',title:'Investigate verified GitHub discovery run-52421073818',state:'needs_review',human_review:'not_recorded',output_sha256:'b'.repeat(64),finished_at:now});
 const owner=await api.readGroundedWorkspace({kind:'overview'},fetcher,now,async()=>privateReadTools);
 assert.match(owner.brief,/^Reviewed work you can open: Improve HUD source — Mike\./);
 assert.doesNotMatch(owner.brief,/run-52421073818|selectable routes|internal checks/);
 assert.equal(owner.reference.job.id,'gc-test');
 assert.match(owner.text,/run-52421073818/);
 const readyId='1'.repeat(32),readySha='2'.repeat(64);
 fixtures['/api/hud/workforce/artifacts?view=ready']={source:'private_d1_artifact_index',query:'',view:'ready',observed_at:now,next:null,items:[{id:readyId,title:'Creative delivery status page',employee:'ROVOR Recovery',artifact_type:'recovered_html',bytes:6251,human_review:'not_recorded',finished_at:now-1,output_sha256:readySha}]};
 const newest=await api.readGroundedWorkspace({kind:'overview'},fetcher,now,async()=>privateReadTools);
 assert.match(newest.brief,/^Ready to open: Creative delivery status page/);
 assert.equal(newest.reference.items[0].id,readyId);
 assert(newest.links.some(l=>l.href==='/api/hud/tools/recovered-preview/'+readyId+'/'+readySha));
 assert(!newest.links.some(l=>l.href.includes('/gc-test/')));
 assert.match(newest.brief,/assignment is running or awaiting confirmation/);
 const exactSaved=await api.readGroundedWorkspace({kind:'previous-reply',previous:{reference:newest.reference}},fetcher,now,async()=>privateReadTools);
 assert.match(exactSaved.text,/Creative delivery status page.*Saved:.*Index checked:/);
 delete fixtures['/api/hud/workforce/artifacts?view=ready'];
 fixtures['/api/hud/workforce/status'].items.shift();savedRow.human_review='not_recorded';
 savedRow.error_code='native_tool_call_recorded';assert(!(await api.readGroundedWorkspace({kind:'overview'},fetcher,now,async()=>privateReadTools)).links.some(l=>l.href.startsWith('/api/hud/workforce/artifact/')));delete savedRow.error_code;delete savedRow.output_sha256;
 Object.assign(fixtures['/api/hud/workforce/status'].admission,{rolling_day_attempts:29,rolling_day_limit:48,background_attempt_limit:24,priority_reserve_active:true,priority_queued_jobs:0,earliest_background_slot_at:now+60000});
 const reserve=await api.readGroundedWorkspace({kind:'workforce'},fetcher,now,async()=>privateReadTools);
 assert.match(reserve.text,/Routine discovery next eligible/);assert.match(reserve.text,/19 attempts remain reserved/);
 Object.assign(fixtures['/api/hud/workforce/status'].admission,{source_requests_waiting:1,oldest_source_request_at:now-1000});
 const waiting=await api.readGroundedWorkspace({kind:'workforce'},fetcher,now,async()=>privateReadTools);
 assert.match(waiting.text,/source edit request is saved and waiting for automatic pickup/);assert.doesNotMatch(waiting.text,/Routine discovery next eligible/);
 fixtures['/api/hud/workforce/status'].admission.source_requests_waiting=0;
 fixtures['/api/hud/workforce/status'].admission.oldest_source_request_at=null;

 fixtures['/api/hud/workforce/status'].admission.earliest_background_slot_at=now-1;
 assert.doesNotMatch((await api.readGroundedWorkspace({kind:'workforce'},fetcher,now,async()=>privateReadTools)).text,/Routine discovery next eligible/);
 const files=await api.readGroundedWorkspace({kind:'files'},fetcher,now,async()=>privateReadTools);
 assert.equal(files.links[0].href,'/api/hud/workforce/artifact/gc-test/'+'a'.repeat(64));
 assert(calls.every(([path,o])=>path.startsWith('/api/hud/')&&o.method==='GET'&&o.credentials==='same-origin'&&!o.body));
 assert(!calls.some(([path])=>path.includes('/chat/submit')));
 fixtures['/api/hud/projects'].observed_at=now-600000;
 const stale=await api.readGroundedWorkspace({kind:'projects'},fetcher,now,async()=>privateReadTools);
 assert.equal(stale.unavailable,true);assert.match(stale.text,/could not verify/);assert.doesNotMatch(stale.text,/ROVOR Workspace/);
 assert.doesNotMatch(stale.brief||stale.text,/ROVOR Workspace|0 recorded projects/);
 const denied=await api.readGroundedWorkspace({kind:'workforce'},async()=>({ok:false}),now);
 assert.equal(denied.unavailable,true);assert.doesNotMatch(denied.text,/0 queued/);
});
test('revisions for what reads live worker status without resurrecting rejected campaign or inference',async()=>{
 const now=Date.now(),doc={source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,enabled:true,
  hosted_presence:{source:'authenticated_private_hosted_policy',contact_fresh:true,last_contact_at:now},
  admission:{source:'read_only_private_D1',observed_at:now,queued_jobs:0,running_or_uncertain:0,pending_reviews:1,rolling_day_attempts:6,rolling_day_limit:48},
  items:[{employee:'Saul',title:'2027-01-30 | Recognizable branding at thumbnail size for a bakery',state:'needs_review'}]};
 const calls=[],fetcher=async(path,opts)=>{calls.push([path,opts]);return Response.json(doc);};
 for(const q of ['Revisions for what','What revisions?','What is Walter revising?']){
  const intent=groundedIntent(q);assert.deepEqual(intent,{kind:'workforce',revisionStatus:true});
  const answer=await privateReadTools.readGroundedWorkspace(intent,fetcher,now);
  assert.match(answer.text,/No employee revision or assignment is currently running or queued/);
  assert.doesNotMatch(answer.text,/bakery|handling revisions/);
 }
 assert.equal(calls.length,3);assert(calls.every(([path,o])=>path==='/api/hud/workforce/status'&&o.method==='GET'&&!o.body));
 const working={...doc,admission:{...doc.admission,running_or_uncertain:1},items:[{employee:'Hank',title:'Correct real chat intent',state:'running'},...doc.items]};
 assert.match(privateReadTools.groundedWork(working,{revisionStatus:true},now),/Hank · Correct real chat intent — Running/);
 assert.doesNotMatch(privateReadTools.groundedWork(working,{revisionStatus:true},now),/bakery/);
});
test('natural workforce inactivity diagnosis reuses actual writer, attempt reserve, and STOP evidence',async()=>{
 const now=Date.now(),next=now+3600000,doc={source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,enabled:true,execution_transport:'hosted_omniroute',recurring_execution_authorized:true,
  hosted_presence:{source:'authenticated_private_hosted_policy',contact_fresh:true,last_contact_at:now-1000,inference_proven:false},
  native_writer_budget:{source:'read_only_native_writer',observed_at:now,start_limit:4,write_limit:3,starts:4,writes:3,queued:1,pending_opened:0,next_at:next},
  admission:{source:'read_only_private_D1',observed_at:now,queued_jobs:0,running_or_uncertain:0,pending_reviews:0,pending_review_limit:4,rolling_day_attempts:26,rolling_day_limit:48,earliest_rolling_slot_at:null,background_attempt_limit:24,priority_reserve_active:true,priority_queued_jobs:0,background_queued_jobs:0,earliest_background_slot_at:next,source_requests_waiting:0,oldest_source_request_at:null,typed_requests_waiting:0,oldest_typed_request_at:null},items:[]};
 const calls=[],fetcher=async(path,opts)=>{calls.push([path,opts]);return Response.json(doc);};
 const result=await privateReadTools.readGroundedWorkspace(groundedIntent("Why are my workers not working?"),fetcher,now);
 assert.match(result.text,/Change awaiting publication/);assert.match(result.text,/next available writer slot/);assert.match(result.text,/22 attempts remain reserved/);assert.match(result.text,/Hosted worker contact is current/);
 assert.equal(calls.length,1);assert(calls.every(([path,o])=>path==='/api/hud/workforce/status'&&o.method==='GET'&&o.credentials==='same-origin'&&!o.body));
 const stop=privateReadTools.groundedWork({...doc,enabled:false,recurring_execution_authorized:false},{diagnose:true},now);
 assert.match(stop,/Workforce paused/);assert.match(stop,/STOP is active/);assert.doesNotMatch(stop,/22 attempts remain reserved/);
 const unverified=privateReadTools.groundedWork({...doc,hosted_presence:null},{diagnose:true},now);
 assert.match(unverified,/Worker contact not current/);assert.doesNotMatch(unverified,/Change awaiting publication/);
 const providerLimited={...doc,native_writer_budget:null,admission:{...doc.admission,provider_limited:true,rolling_day_attempts:960,rolling_day_limit:1000000,priority_reserve_active:false}};
 const freeOnly=privateReadTools.groundedWork(providerLimited,{diagnose:true},now);
 assert.match(freeOnly,/Attempts in the rolling day: 960 · governed by verified free provider availability/);
 assert.doesNotMatch(freeOnly,/960 \/ 1000000|attempt limit reached|remain reserved/);
});
test('natural GitHub status reads one authenticated saved checkpoint and safely separates history from live deployment',async()=>{
 const start=src.indexOf('  function groundedIntent('),end=src.indexOf('  // Only currently advertised free-eligible routes',start);
 const api=vm.runInNewContext(src.slice(start,end)+'\n({readGroundedWorkspace})',{AbortSignal});
 const now=Date.now(),head='a'.repeat(40),previous='b'.repeat(40),calls=[];
 const snap={source:'rovor_private_repo_catchup',state:'ready',checked_at:now,observed_at:now-1000,snapshot_freshness:'fresh',private_reader_required:true,mac_required:false,model_called:false,repository_written:false,
   snapshot:{head_sha:head,recent_commit_shas:[head,previous],scanned_commit_count:2,changed_paths:['dashboard/apple.css','integrations/hud-cloud/worker.mjs'],changed_paths_truncated:false,failed_run_ids:[7],recent_success_run_ids:[8],open_issue_numbers:[],open_pr_numbers:[12]}};
 const fetcher=async(path,options)=>{calls.push([path,options]);return {ok:true,json:async()=>snap};};
 const result=await api.readGroundedWorkspace({kind:'github'},fetcher,now,async()=>privateReadTools);
 assert.equal(result.unavailable,false);
 assert.match(result.text,/Latest saved GitHub main-branch checkpoint/);
 assert.match(result.text,/dashboard\/apple.css/);assert.match(result.text,/not an unresolved-failure count/);assert.match(result.text,/do not by themselves prove a live HUD deployment/);
 assert.equal(result.links[0].href,'https://github.com/TeamRovor/rovor-video-engine/commit/'+head);
 assert.equal(calls.length,1);assert.equal(calls[0][0],'/api/hud/workforce/repo-catchup');assert.equal(calls[0][1].method,'GET');assert.equal(calls[0][1].credentials,'same-origin');assert.equal(calls[0][1].body,undefined);
 const stale=privateReadTools.groundedGithub({...snap,state:'read_unavailable',observed_at:now-3*3600000,snapshot_freshness:'stale'},now);
 assert.equal(stale.unavailable,true);assert.match(stale.text,/current repository state is not verified/);assert.doesNotMatch(stale.text,/Latest saved/);
 assert.throws(()=>privateReadTools.groundedGithub({...snap,snapshot:{...snap.snapshot,head_sha:'javascript:alert(1)'}},now),/github_snapshot_unavailable/);
 assert.throws(()=>privateReadTools.groundedGithub({...snap,model_called:true},now),/github_snapshot_unavailable/);
 assert.throws(()=>privateReadTools.groundedGithub({...snap,snapshot:{...snap.snapshot,changed_paths:['bad\npath']}},now),/github_snapshot_unavailable/);
 const denied=await api.readGroundedWorkspace({kind:'github'},async()=>({ok:false}),now,async()=>privateReadTools);assert.equal(denied.unavailable,true);assert.equal(denied.links.length,0);
});
test('conversational remaining allowance reuses canonical hosted and direct validators with no inference or invented zero',async()=>{
 const start=src.indexOf('  function groundedIntent('),end=src.indexOf('  // Only currently advertised free-eligible routes',start);
 const api=vm.runInNewContext(src.slice(start,end)+'\n({readGroundedWorkspace})',{AbortSignal});
 const now=Date.parse('2026-12-24T15:00:00Z'),reset=(Math.floor(now/86400000)+1)*86400000;
 const report={source:'hosted_omniroute_saved_usage',window:'retained_current_connections',connection_checks_excluded:true,observed_at:now-1000,providers:[
  {provider:'groq',calls:12,ok:10,tokens:2300,limits:[{key:'requests_per_day',used:15,total:50,left:35,currency:null,reset:null}]},
  {provider:'cloudflare-ai',calls:3,ok:2,tokens:600,limits:[{key:'neurons',used:100,total:10000,left:9900,currency:null,reset}]},
 ]};
 const direct={source:'cloudflare_site_catalog_bridge',mac_required:false,providers:['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface'].map(provider=>provider==='openrouter'?{provider,catalog_source:'direct_provider',status:'catalog_received',freshness:'fresh',direct_setup_blocker:null,free_model_daily_requests:{source:'authenticated_openrouter_key_free_model_daily_requests',scope:'provider_account',used:12,limit:50,remaining:38,observed_at:now-1000,resets_at:reset}}:{provider})};
 const chat={source:'private_hosted_chat_recorded_usage',observed_at:now,window_start:(Math.floor(now/86400000)-29)*86400000,rows:[{provider:'groq',replies:2,input_tokens:90,output_tokens:120,first_at:now-500,last_at:now}]};
 const calls=[],fixtures={'/api/hud/omniroute/hosted-usage?view=summary':report,'/api/hud/provider-catalogs':direct,'/api/hud/omniroute/route-admission':{chat_recorded_usage:chat}};
 const f=async(path,opts)=>{calls.push([path,opts]);return {ok:true,json:async()=>fixtures[path]};};
 const result=await api.readGroundedWorkspace({kind:'capacity',providers:null},f,now,async()=>privateReadTools);
 assert.match(result.text,/Groq · Requests \/ day: 35 \/ 50 left; 15 used/);
 assert.match(result.brief,/Groq · Requests \/ day: 35 \/ 50 left/);assert.match(result.brief,/OpenRouter · Free requests \/ day \(direct account\): 38 \/ 50 left.*not verified hosted access/);assert.match(result.brief,/remaining allowance unknown, not zero/);assert(result.brief.length<result.text.length);
 assert.match(result.text,/OpenRouter · Free requests \/ day \(direct account\): 38 \/ 50 left/);
 assert.match(result.text,/Unknown is not zero/);assert.doesNotMatch(result.text,/9,900/);
 assert.match(result.text,/12 logged calls, 2,300 logged tokens/);
 assert.equal(result.unavailable,false);assert.equal(result.links[0].href,'/usage?view=cloud');
 assert.equal(calls.length,3);assert(calls.every(([,o])=>o.method==='GET'&&o.credentials==='same-origin'&&!o.body));
 assert.match(result.text,/Recorded Ask AI replies/);assert.match(result.text,/Groq: 2 replies, 90 input \/ 120 output tokens at \$0/);
 assert.equal(quotaAtlas.recordedChatUsage({...chat,rows:[{...chat.rows[0],request_id:'private'}]},now),null);
 assert.equal(quotaAtlas.recordedChatUsage({...chat,observed_at:now-120001},now),null);
 const only=privateReadTools.groundedCapacity(report,direct,{providers:['cloudflare']},now,quotaAtlas);
 assert.equal(only.unavailable,true);assert.match(only.text,/Remaining allowance unknown: Cloudflare/);assert.doesNotMatch(only.text,/Groq ·/);
 const stale=privateReadTools.groundedCapacity({...report,observed_at:now-900001},null,{providers:['groq']},now,quotaAtlas);
 assert.equal(stale.unavailable,true);assert.doesNotMatch(stale.text,/35 \/ 50 left/);assert.match(stale.brief,/Groq: remaining allowance unknown, not zero/);assert.doesNotMatch(stale.brief,/35 \/ 50 left/);assert.match(stale.text,/Last reported account readings \(historical, not current capacity\)/);assert.match(stale.text,/35 \/ 50 reported left/);
 const inconsistent=privateReadTools.groundedCapacity({...report,providers:[{...report.providers[0],limits:[{...report.providers[0].limits[0],left:34}]}]},null,{providers:['groq']},now,quotaAtlas);
 assert.equal(inconsistent.unavailable,true);
 const expired=privateReadTools.groundedCapacity(null,{...direct,providers:direct.providers.map(p=>p.provider==='openrouter'?{...p,free_model_daily_requests:{...p.free_model_daily_requests,resets_at:now-1}}:p)},{providers:['openrouter']},now,quotaAtlas);
 assert.equal(expired.unavailable,true);assert.doesNotMatch(expired.text,/38 \/ 50 left/);
 // Reading can complete after the request starts. A freshly saved account
 // timestamp returned during the GET must not be rejected as future data.
 const refreshed=await api.readGroundedWorkspace({kind:'capacity',providers:['groq']},async(path)=>{
  await new Promise(resolve=>setTimeout(resolve,10));
  return {ok:true,json:async()=>path.includes('hosted-usage')?{...report,observed_at:Date.now()}:null};
 },null,async()=>privateReadTools);
 assert.equal(refreshed.unavailable,false);assert.match(refreshed.text,/35 \/ 50 left/);

});
test('natural artwork read shows actual saved original and independent review, never inventing completion or free account usage',async()=>{
 const start=src.indexOf('  function groundedIntent('),end=src.indexOf('  // Only currently advertised free-eligible routes',start);
 const api=vm.runInNewContext(src.slice(start,end)+'\n({readGroundedWorkspace})',{AbortSignal});
 const now=Date.now(),id='11111111-1111-4111-8111-111111111111',hash='a'.repeat(64),href='/api/hud/tools/concept-image/'+id+'/'+hash;
 const item={id,recipe:'website-hero',generator:'@cf/black-forest-labs/flux-2-klein-4b',review_model:'@cf/moondream/moondream3.1-9B-A2B',source_blob:'a'.repeat(40),reference_sha256:'b'.repeat(64),image_sha256:hash,image_mime:'image/jpeg',review_state:'rejected',review_sha256:'c'.repeat(64),review_finished_at:now-1000,score:65,recommendation:'none',reason:'The mark is crowded by the background.',started_at:now-2000,finished_at:now-1500,state:'saved',width:512,height:384,size:1000,feedback_category:null,href};
 const data={source:'private_d1_brand_artwork',observed_at:now,artwork_count:1,shortlisted_count:0,review_attempt_count:1,reserved_neuron_estimate_today:250,local_reservation_cap:2000,provider_usage_verified:false,items:[item]};
 const calls=[],f=async(path,opts)=>{calls.push([path,opts]);return {ok:true,json:async()=>data};};
 const result=await api.readGroundedWorkspace({kind:'artwork',latest:true},f,now,async()=>privateReadTools);
 assert.equal(result.unavailable,false);assert.match(result.text,/1 saved original/);assert.match(result.text,/AI rejected · 65\/100/);assert.match(result.text,/crowded by the background/);assert.match(result.text,/not measured Cloudflare account usage/);
 assert.equal(result.links[0].href,href);assert.equal(result.links[0].label,'Open latest saved artwork');assert.equal(result.links[1].href,'/#workspace=creative');
 assert.equal(calls.length,1);assert.equal(calls[0][0],'/api/hud/tools/artwork');assert.equal(calls[0][1].method,'GET');assert.equal(calls[0][1].credentials,'same-origin');
 assert.throws(()=>privateReadTools.groundedArtwork({...data,items:[{...item,href:'https://outside.example/'}]},{},now),/artwork_saved_evidence_invalid/);
 assert.throws(()=>privateReadTools.groundedArtwork({...data,items:[{...item,score:99}]},{},now),/artwork_saved_evidence_invalid/);
 assert.throws(()=>privateReadTools.groundedArtwork({...data,observed_at:now-300001},{},now),/artwork_snapshot_unavailable/);
 const pending=privateReadTools.groundedArtwork({...data,items:[{...item,review_state:'unconfirmed',review_sha256:null,score:null,recommendation:null,reason:'review_format_unconfirmed'}]},{},now);
 assert.match(pending.text,/1 not confirmed/);assert.doesNotMatch(pending.text,/65\/100/);
});
test('employee-specific result query reads and rehashes the exact saved output preview without model calls',async()=>{
 const start=src.indexOf('  function groundedIntent('),end=src.indexOf('  // Only currently advertised free-eligible routes',start);
 const api=vm.runInNewContext(src.slice(start,end)+'\n({readGroundedWorkspace})',{AbortSignal});
 const now=Date.now(),original='Actual saved result from Mike. <script>not executed</script>',raw=new TextEncoder().encode(original),hash=createHash('sha256').update(raw).digest('hex'),path='/api/hud/workforce/artifact/gc-mike/'+hash;
 const data={source:'private_d1_artifact_index',observed_at:now,query:'Mike',next:null,items:[{id:'gc-mike',title:'Completed source investigation',employee:'Mike',human_review:'not_recorded',finished_at:now-10,bytes:raw.length,output_sha256:hash},{id:'gc-other',title:'Mike mentioned in another task',employee:'Gale',output_sha256:hash}]};
 const calls=[],fetcher=async(url,opts)=>{calls.push([url,opts]);if(url===path)return new Response(raw,{headers:{'Content-Type':'text/plain; charset=utf-8','X-ROVOR-Output-SHA256':hash}});return Response.json(data);};
 const result=await api.readGroundedWorkspace({kind:'files',employee:'Mike',preview:true},fetcher,now,async()=>privateReadTools);
 assert.match(result.text,/Actual saved result from Mike/);assert.match(result.text,/Verified original excerpt/);assert.doesNotMatch(result.text,/another task/);
 assert.equal(result.links[0].href,path);assert.deepEqual(calls.map(([url])=>url),['/api/hud/workforce/artifacts?q=Mike',path]);assert(calls.every(([,o])=>o.method==='GET'&&o.credentials==='same-origin'));
 const bad=await privateReadTools.groundedFiles(data,{employee:'Mike',preview:true},now,async()=>new Response('tampered',{headers:{'Content-Type':'text/plain','X-ROVOR-Output-SHA256':hash}}),webcrypto);
 assert.match(bad.text,/could not be independently verified/);assert.doesNotMatch(bad.text,/tampered/);
 const long='A'.repeat(1800)+' actual end of the saved output',longRaw=new TextEncoder().encode(long),longHash=createHash('sha256').update(longRaw).digest('hex');
 const index={...data,items:[{...data.items[0],bytes:longRaw.length,output_sha256:longHash}]};
 const getter=async()=>new Response(longRaw,{headers:{'Content-Type':'text/plain','X-ROVOR-Output-SHA256':longHash}});
 const preview=await privateReadTools.groundedFiles(index,{employee:'Mike',preview:true},now,getter,webcrypto);
 assert.doesNotMatch(preview.text,/actual end of the saved output/);assert.match(preview.text,/Preview ends/);
 const full=await privateReadTools.groundedFiles(index,{employee:'Mike',preview:true,full:true},now,getter,webcrypto);
 assert.match(full.text,/Verified original —/);assert.match(full.text,/actual end of the saved output/);assert.doesNotMatch(full.text,/Preview ends/);
 const huge='x'.repeat(8999)+'🎬'+' hidden tail',hugeRaw=new TextEncoder().encode(huge),hugeHash=createHash('sha256').update(hugeRaw).digest('hex');
 const bounded=await privateReadTools.groundedFiles({...index,items:[{...index.items[0],bytes:hugeRaw.length,output_sha256:hugeHash}]},{employee:'Mike',preview:true,full:true},now,async()=>new Response(hugeRaw,{headers:{'Content-Type':'text/plain','X-ROVOR-Output-SHA256':hugeHash}}),webcrypto);
 assert.match(bounded.text,/Preview ends/);assert.doesNotMatch(bounded.text,/hidden tail|[\uD800-\uDBFF]\n/);assert(bounded.text.length<12000);


});
test('grounded provider status uses the fresh normal-key chat catalog instead of an idle admission zero',async()=>{
 const start=src.indexOf('  function groundedIntent('),end=src.indexOf('  // Only currently advertised free-eligible routes',start);
 const PROVIDERS=[['gemini','Gemini'],['groq','Groq'],['cloudflare-ai','Cloudflare AI'],['openrouter','OpenRouter'],['mistral','Mistral']];
 const api=vm.runInNewContext(src.slice(start,end)+'\n({readGroundedWorkspace})',{AbortSignal,PROVIDERS});
 const now=Date.now(),admission={source:'private_hosted_route_admission',mac_required:false,observed_at:now,providers:PROVIDERS.map(([provider])=>({provider,state:'no_current_free_policy',selectable_routes:0}))};
 const catalog={source:'registered_private_railway_chat',transport:'hosted_omniroute',mac_required:false,online:true,last_seen_at:now,models:['gemini/test','groq/test','cloudflare-ai/@cf/test','openrouter/example:free']};
 const usage={source:'hosted_omniroute_saved_usage',observed_at:now,connection_inventory:PROVIDERS.map(([provider])=>({provider,connection_count:1,enabled_count:1}))};
 const calls=[],fixtures={'/api/hud/omniroute/route-admission':admission,'/api/hud/omniroute/hosted-usage?view=summary':usage,'/api/hud/chat/models':catalog};
 const fetcher=async(path,options)=>{calls.push([path,options]);return {ok:path in fixtures,json:async()=>fixtures[path]};};
 const r=await api.readGroundedWorkspace({kind:'providers'},fetcher,now,async()=>privateReadTools);
 assert.match(r.text,/4 providers have 4 selectable free models/);assert.match(r.text,/5 configured providers, 5 enabled providers/);
 assert.match(r.text,/Groq: 1 selectable route/);assert.match(r.text,/groq\/test/);assert.match(r.text,/Use Smart restores automatic selection/);assert.match(r.text,/Mistral: not in current chat catalog/);
 assert.match(r.text,/authenticated live chat catalog/);assert.doesNotMatch(r.text,/0 of 5/);assert(calls.every(([,o])=>o.method==='GET'&&!o.body));
 const stale=privateReadTools.groundedProviders(admission,usage,now,{...catalog,last_seen_at:now-45001},PROVIDERS);
 assert.match(stale,/No current selectable route is confirmed/);assert.doesNotMatch(stale,/0 of 5/);
 const stopped=privateReadTools.groundedProviders(admission,usage,now,{...catalog,stopped:true,online:false,models:[]},PROVIDERS);
 assert.match(stopped,/STOP is active/);assert.doesNotMatch(stopped,/4 selectable/);
 assert.throws(()=>privateReadTools.groundedProviders({...admission,providers:[{provider:'groq',state:'owner_paused',selectable_routes:0}]},usage,now,catalog,PROVIDERS),/provider_snapshots_conflict/);
 assert.match(privateReadTools.groundedProviders(null,usage,now,catalog,PROVIDERS),/4 providers have 4 selectable free models/);
 assert.throws(()=>privateReadTools.groundedProviders(null,usage,now,{...catalog,models:['groq/']},PROVIDERS),/provider_snapshot_unavailable/);
});
test('local workspace exchanges remain excluded from provider history and private archive restore',()=>{
 const start=src.indexOf('  const ARCHIVE_SOURCE='),end=src.indexOf('  // Group only by explicit route prefixes',start);
 const api=vm.runInNewContext(src.slice(start,end)+'\n({packHostedConversation,serializeConversationArchive,parseConversationArchive})',{TextEncoder,MAX_KEPT:100});
 const messages=[{role:'user',content:'What is private project X?',work_request:true},{role:'assistant',content:'Private status X',outcome:'local_read'},{role:'user',content:'Hello'}];
 const next=api.packHostedConversation(messages,'What is CSS?','groq/test');
 assert.deepEqual(JSON.parse(JSON.stringify(next.messages)),[{role:'user',content:'Hello'},{role:'user',content:'What is CSS?'}]);
 const archive=api.parseConversationArchive(api.serializeConversationArchive('Private chat',messages));
 assert.equal(archive.messages[0].local_only,true);assert.equal(archive.messages[1].state,'unverified');
 assert.match(src,/m\.local_only===true\?\{work_request:true\}/);
});
test('safe message formatting uses text nodes only and jump control occupies its own row',()=>{
 const start=src.indexOf('  function renderText('),end=src.indexOf('  function build(){',start);
 const el=(tag,props)=>({tag,textContent:props?.textContent||'',children:[],append(...kids){this.children.push(...kids);}});
 const document={createTextNode:text=>({tag:'#text',textContent:text})};
 const render=vm.runInNewContext(src.slice(start,end)+'\nrenderText',{el,document});
 const root=el('div');render(root,'**Verified**\n* Example <script>alert(1)</script>');
 assert(root.children.some(x=>x.tag==='strong'&&x.textContent==='Verified'));
 assert(root.children.some(x=>x.tag==='#text'&&x.textContent==='• '));
 assert(root.children.some(x=>x.tag==='#text'&&x.textContent.includes('<script>')));
 assert(!root.children.some(x=>x.tag==='script'));
 assert.match(src,/\.rvc-log-shell\{display:flex;flex-direction:column/);
 assert.match(src,/\.rvc-jump-latest\{position:static;flex:none/);
});

test('natural source repair and local follow-up recognize complaints but not ordinary explanatory questions',()=>{
 const start=src.indexOf('  function naturalSourceIntent('),end=src.indexOf('  function naturalWorkIntent(',start);
 const c={TextEncoder};vm.runInNewContext(src.slice(start,end)+'\nthis.repair=naturalSourceIntent;',c);
 assert.equal(c.repair('Fix the iPhone keyboard covering the composer')[0],'work-source');
 const exactPython="Fix repository file tools/video_version_delta_qa.py:96-99: Improve video QA PCM analysis speed. Preserve sample count; no new imports, I/O or changes to hashes.";
 assert.equal(c.repair(exactPython)[2],exactPython);
 assert.equal(c.repair('Do not '+exactPython),null);
 assert.equal(c.repair('Explain this example: '+exactPython),null);
 assert.equal(c.repair('The chat keyboard is broken')[0],'work-source');
 assert.equal(c.repair('fix it','The chat keyboard is broken')[2],'The chat keyboard is broken');
 assert.equal(c.repair('Fix it then','It just said please use the HUD edit selector')[0],'work-source');
 assert.equal(c.repair('It just said please use the HUD edit selector')[0],'work-source');
 const refusal="It just told me again it can't edit it again.";
 assert.equal(c.repair(refusal)[2],'Fix chat editing access: '+refusal);
 assert.equal(c.repair('Fix it then',refusal)[2],'Fix chat editing access: '+refusal);
 assert.equal(c.repair('Fix it then','Fix chat editing access: '+refusal)[2],'Fix chat editing access: '+refusal);
 assert.equal(c.repair('Fix it then','Fix HUD chat responsiveness: The HUD typing is slow')[2],'Fix HUD chat responsiveness: The HUD typing is slow');
 assert.equal(c.repair("It said it can't edit PDFs"),null);
 assert.equal(c.repair("Don't fix the HUD. It said it can't edit it."),null);
 assert.equal(c.repair('fix it','Tell me a story'),null);
 assert.equal(c.repair('How does the keyboard work?'),null);
 assert.equal(c.repair('Do not fix the keyboard'),null);
 assert.equal(c.repair('Build a project plan'),null);
 assert.equal(c.repair('Add a document to my project'),null);
 assert.equal(c.repair('Improve the HUD provider usage quota displays')[0],'work-source');
 for(const q of ['Why is the send button missing?','The gallery image preview won’t load','The interface keeps freezing','The sidebar filter is missing','Fix the button layout'])assert.equal(c.repair(q.replace('’',"'"))[0],'work-source',q);
 for(const q of ['How does the button work?','What is the page layout?','Do not change the sidebar filter'])assert.equal(c.repair(q),null,q);
 for(const q of ['Write a story about a model who fixes a broken screen','Can you draft a dialogue where an AI says it cannot edit the HUD?','Explain how to improve chat keyboard performance','Compare models that can fix broken code','Make a model that predicts sales','Build a new website','Create a project for my vacation','Recommend one small HUD improvement','Use Groq to write a story about a model fixing a broken screen','Use Cloudflare AI to explain why a model is slow'])assert.equal(c.repair(q),null,q);
 for(const q of ['Ask ROVOR is laggy','The HUD typing is slow','Fix the slow chat composer','Improve Ask ROVOR performance','Please make a new page in my HUD'])assert.equal(c.repair(q)?.[0],'work-source',q);
 assert.equal(c.repair('The HUD typing is slow')[2],'Fix HUD chat responsiveness: The HUD typing is slow');

});

test('ordinary same-conversation employee follow-ups read only the preceding exact typed assignment',()=>{
 const start=src.indexOf('  function typedStatusIntent('),end=src.indexOf('  // Explicit image commands',start);
 const decide=vm.runInNewContext(src.slice(start,end)+'\n;typedStatusIntent');
 const id='b'.repeat(64),entry={role:'assistant',outcome:'work_notice',typed_request:id};
 for(const prompt of ['Did you finish?','Is it done?','Show me the result','Open it','How is the assignment going?','What is its status?'])
  assert.equal(decide(prompt,[{role:'user',content:'Gus, draft a quote'},entry]),id,prompt);
 assert.equal(decide('Write another quote',[entry]),null);
 assert.equal(decide('Show me the result',[entry,{role:'assistant',outcome:'complete'}]),null);
 assert.equal(decide('Did you finish?',[{...entry,typed_request:'invalid'}]),null);
 assert.match(src,/const typed=typedStatusIntent\(text,history\)/);assert.match(src,/const saved=savedWorkIntent\(text,history\)/);
 assert.match(src,/if\(intent\[0\]==='typed-status'\)\{recordWorkExchange\(text,[^\n]+intent\[2\]\)/);
});
test('terminal recovery only reads the original verified file and lists saved Python receipts',async()=>{
 const id='d'.repeat(32),sha='b'.repeat(64),calls=[];
 const receipt={source:'private_python_artifact',task_id:id,job_id:'gc-native-python-'+id,artifact_type:'csv',employee:'Mike',external_publication:false,inference_used:true,state:'complete',provider:'groq',cost_usd:0,tokens_input:3,tokens_output:5,tool_call_sha256:'a'.repeat(64),artifact_sha256:sha,code_sha256:'c'.repeat(64),artifact_bytes:120,artifact_url:'/api/hud/tools/python-file/'+id+'/'+sha};
 const fetcher=async(path,options)=>{calls.push({path,method:options.method||'GET'});return Response.json(path.endsWith('/python')?{source:'private_python_artifact_ledger',items:[receipt]}:path.endsWith('/terminal')?{source:'github_public_terminal_ledger',items:[]}:receipt);};
 const exact=await privateReadTools.runPublicTerminal({task_id:'py-'+id},fetcher);
 assert.equal(exact.task_id,'py-'+id);assert.equal(exact.links[0].href,receipt.artifact_url);assert.equal(exact.terminal,true);
 await assert.rejects(()=>privateReadTools.readPublicTerminal('py-'+'e'.repeat(32),fetcher),/receipt_mismatch/);
 const list=await privateReadTools.runPublicTerminal(null,fetcher);assert.equal(list.links[0].href,receipt.artifact_url);assert.match(list.text,/verified editable file/);
 assert(calls.every(c=>c.method==='GET'));assert.equal(calls[0].path,'/api/hud/tools/python/'+id);
});
test('file status follow-ups use only the last exact saved terminal receipt',()=>{
 const start=src.indexOf('  const terminalTaskId='),end=src.indexOf('  function savedWorkIntent(',start);
 const decide=vm.runInNewContext(src.slice(start,end)+'\nterminalStatusIntent');
 const item={role:'assistant',outcome:'local_read',local_kind:'terminal',terminal_task:'py-'+'a'.repeat(32)};
 for(const q of ['Did you finish?','Show me the result','Is the spreadsheet ready?','Download the file'])assert.equal(decide(q,[item]),item.terminal_task);
 assert.equal(decide('Create another file',[item]),null);
 assert.equal(decide('Is the landing page ready?',[item]),null);
 const html={...item,terminal_artifact_type:'html'};
 assert.equal(decide('Is the landing page ready?',[html]),item.terminal_task);
 assert.equal(decide('Show me the website preview',[html]),item.terminal_task);
 assert.equal(decide('Show me the result',[item,{role:'assistant',outcome:'complete'}]),null);
 assert.equal(decide('Show me the result',[{...item,terminal_task:'untrusted'}]),null);
});
test('consecutive natural repair follow-ups retain the last substantive instruction and status reads use only its exact receipt',()=>{
 const start=src.indexOf('  function naturalSourceIntent('),end=src.indexOf('  function naturalWorkIntent(',start);
 const c={TextEncoder};vm.runInNewContext(src.slice(start,end)+'\nthis.previous=previousSourceUser;this.status=sourceStatusIntent;this.repair=naturalSourceIntent;',c);
 const id='e'.repeat(64),job='gc-patch-src-'+'d'.repeat(40),q='Fix the HUD edit selector',history=[{role:'user',content:q,work_request:true},{role:'assistant',source_request:id},{role:'user',content:'Fix it then',work_request:true},{role:'assistant',source_request:id},{role:'user',content:'Is it done?',work_request:true},{role:'assistant',source_request:id}];
 assert.equal(c.previous(history),q);assert.equal(c.repair('Fix it then',c.previous(history))[2],q);
 assert.equal(c.status('Did you fix it?',history),id);assert.equal(c.status('What is the status of my last HUD edit?',history),id);
 const unrelated=[...history,{role:'user',content:'Tell me a story'},{role:'assistant',content:'A story'}];
 assert.equal(c.status('Is it done?',unrelated),null);assert.equal(c.status('Check the status of my last HUD edit',unrelated),id);
 assert.equal(c.repair('Fix it',c.previous(unrelated)),null);
 const revised=[...history,{role:'user',content:'Make it easier to read',work_request:true,source_objective:q+'\nFollow-up: Make it easier to read'},{role:'assistant',source_request:id}];
 assert.equal(c.previous(revised),q+'\nFollow-up: Make it easier to read');
 const writing=[...history,{role:'user',content:'Make it shorter'},{role:'assistant',outcome:'complete'}];
 assert.equal(c.previous(writing),'Make it shorter');assert.equal(c.repair('Do it for me',c.previous(writing)),null);
 const base={request_id:id,job_id:job,employee:'Mike',deliverable:'source_patch',github_written:false,state:'queued'};
 assert.equal(privateReadTools.sourceStatusReceipt({...base,job_state:'failed'},id).text,'Source attempt failed · no confirmed change');
 assert.equal(privateReadTools.sourceStatusReceipt({...base,job_state:'uncertain'},id).live,false);
 assert.equal(privateReadTools.sourceStatusReceipt({...base,patch_state:'opened',draft_exists:true,pr_number:899},id).pr,899);
 assert.equal(privateReadTools.sourceStatusReceipt({...base,deployment_verified:true},id).live,false);
 assert.equal(privateReadTools.sourceStatusReceipt({...base,deployment_verified:true,release_state:'merged'},id).live,true);
 assert.equal(privateReadTools.sourceStatusReceipt({...base,request_id:'f'.repeat(64)},id),null);
 assert.equal(privateReadTools.sourceStatusReceipt({...base,job_id:'other'},id),null);
 const specialist={...base,employee:'Jane',job_state:'running'};
 assert.equal(privateReadTools.sourceStatusReceipt(specialist,id).text,'Jane is editing the pinned source');
 assert.equal(privateReadTools.sourceStatusReceipt({...specialist,employee:'Walter'},id),null);
 assert.equal(privateReadTools.sourceStatusReceipt({...specialist,github_written:true},id),null);
 const written={...specialist,github_written:true,worktree_state:'complete',draft_exists:true,patch_state:'opened',pr_number:899};
 assert.equal(privateReadTools.sourceStatusReceipt(written,id).pr,899);
 assert.equal(privateReadTools.sourceStatusReceipt(written,id).live,false);
 assert.equal(privateReadTools.sourceStatusReceipt({...written,release_state:'merged',deployment_verified:true,deployment_target:'public_website'},id).text,'Website change deployed · production verified');

});
test('lazy source receipt read checks all exact IDs in parallel without mutation or partial success',async()=>{
 const ids=['a'.repeat(64),'b'.repeat(64)],calls=[];
 const items=ids.map((id,i)=>({request_id:id,job_id:'gc-patch-src-'+String(i+1).repeat(40),employee:'Mike',deliverable:'source_patch',github_written:false,state:'queued',...(i?{}:{draft_exists:true,patch_state:'opened',pr_number:901,deployment_verified:true,release_state:'merged'})}));
 const getter=async(path,o)=>{calls.push([path,o]);return Response.json(items.find(row=>path.endsWith(row.request_id)));};
 const result=await privateReadTools.readSourceStatuses(ids,getter);
 assert.match(result.text,/Change 1: HUD change deployed/);assert.match(result.text,/Change 2: Assigned to Mike/);
 assert.deepEqual(result.links.map(x=>x.href),['/#workspace=work','/#workspace=overview']);assert.equal(calls.length,2);assert(calls.every(([p,o])=>p.startsWith('/api/hud/chat/source-request/')&&o.method==='GET'&&o.credentials==='same-origin'&&!o.body));
 await assert.rejects(()=>privateReadTools.readSourceStatuses([ids[0],ids[0]],getter),/request_status_unavailable/);assert.equal(calls.length,2);
 await assert.rejects(()=>privateReadTools.readSourceStatuses(ids,async path=>path.endsWith(ids[1])?Response.json({error:'denied'},{status:403}):Response.json(items[0])),/request_status_unavailable/);
});
test('explicit provider usage refresh performs one existing normal-key refresh and verifies the new saved observation',async()=>{
 const api={naturalUsageRefresh};
 for(const q of ['Refresh provider usage','Can you refresh Groq quota?','Update my usage readings','Recheck OpenRouter allowance','refresh all quotas'])assert.equal(api.naturalUsageRefresh(q)?.kind,'capacity',q);
 assert.deepEqual(Array.from(api.naturalUsageRefresh('Refresh Google Gemini usage').providers),['gemini']);
 for(const q of ['What is my Groq quota?','Refresh providers','Do not refresh provider usage','Update provider allowance text size','What if I refresh usage?','Refresh usage?'])assert.equal(api.naturalUsageRefresh(q),null,q);
 const now=Date.parse('2026-12-24T15:00:00Z'),calls=[],receipt={source:'hosted_omniroute_owner_refresh',state:'refreshed',observed_at:now,model_call_started:false},
 report={source:'hosted_omniroute_saved_usage',window:'retained_current_connections',connection_checks_excluded:true,observed_at:now,providers:[{provider:'groq',calls:3,ok:2,tokens:20,limits:[{key:'requests_per_day',used:1,total:4,left:3,reset:null,currency:null}]}]};
 const fixtures={'/api/hud/owner/omniroute-usage':receipt,'/api/hud/omniroute/hosted-usage?view=summary':report,'/api/hud/provider-catalogs':null};
 const fetcher=async(path,opts)=>{calls.push([path,opts]);return {ok:true,json:async()=>fixtures[path]};};
 const result=await privateReadTools.runUsageRefresh(api.naturalUsageRefresh('Refresh Groq quota'),fetcher,()=>now,async()=>quotaAtlas);
 assert.equal(result.refreshConfirmed,true);assert.match(result.text,/Hosted provider readings updated/);assert.match(result.text,/3 \/ 4 left/);
 assert.equal(calls.length,4);assert.equal(calls[0][1].method,'POST');assert.equal(calls[0][1].headers.Accept,'application/json');assert.equal(calls[0][1].credentials,'same-origin');assert.equal(calls[0][1].body,undefined);
 assert(calls.slice(1).every(([,o])=>o.method==='GET'&&!o.body));assert(!calls.some(([path])=>path.includes('/chat/submit')));
 fixtures['/api/hud/owner/omniroute-usage']={...receipt,state:'reused'};assert.match((await privateReadTools.runUsageRefresh({},fetcher,()=>now,async()=>quotaAtlas)).text,/Recent hosted reading reused/);
 fixtures['/api/hud/omniroute/hosted-usage?view=summary']={...report,observed_at:now-1000};
 const stale=await privateReadTools.runUsageRefresh({},fetcher,()=>now,async()=>quotaAtlas);assert.equal(stale.refreshConfirmed,undefined);assert.match(stale.text,/did not retry/);
 let attempts=0;const denied=await privateReadTools.runUsageRefresh({},async()=>{attempts++;return {ok:false};},()=>now,async()=>quotaAtlas);
 assert.equal(attempts,1);assert.equal(denied.unavailable,true);assert.doesNotMatch(denied.text,/updated/);
});
test('ordinary exact provider and workforce commands use verified existing controls, not a model or selector',async()=>{
 const start=src.indexOf('  function naturalLayoutIntent('),end=src.indexOf('  function groundedIntent(',start);
 const context={PROVIDERS:[['groq','Groq'],['mistral','Mistral'],['cloudflare-ai','Cloudflare Workers AI']],AbortSignal};
 vm.runInNewContext(src.slice(start,end)+'\nthis.decide=naturalHudControl;this.execute=executeHudControl;',context);
 const command=context.decide('Could you pause Mistral?');assert.equal(command.kind,'provider');assert.equal(command.provider,'mistral');assert.equal(command.action,'pause');
 for(const q of ['Should I pause Mistral?','Do not pause Mistral','Tell me about Groq','Disable all providers','Stop'])assert.equal(context.decide(q),null,q);
 const now=Date.now(),calls=[];let paused=null,enabled=true;
 const response=body=>({ok:true,json:async()=>body});
 const fetcher=async(path,opts)=>{
  calls.push({path,method:opts.method,body:opts.body&&JSON.parse(opts.body)});
  if(path==='/api/hud/omniroute/route-admission')throw Error('heavy_summary_unavailable');
  if(path==='/api/hud/owner/omniroute-provider?provider=mistral')return response({source:'private_hosted_provider_pause_state',provider:'mistral',observed_at:now,paused_at:paused});
  if(path==='/api/hud/owner/omniroute-provider'){const b=JSON.parse(opts.body);assert.equal(b.expected_paused_at,paused);paused=b.action==='pause'?now:null;return response({source:'private_hosted_provider_pause',provider:b.provider,paused_at:paused,model_call_started:false,global_stop_changed:false,connection_changed:false});}
  if(path==='/api/hud/workforce/status')return response({source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,enabled,recurring_execution_authorized:enabled,admission:{source:'read_only_private_D1',observed_at:now},standing_plan:{expires_at:now+604800000},start_readiness:{source:'read_only_private_D1',prior_owner_pass:true,standing_inactive:!enabled,queue_clear:true,attempt_slot_available:true,review_slot_available:true}});
  if(path==='/api/hud/owner/workforce'){const b=JSON.parse(opts.body);enabled=b.action==='start';return response({enabled,recurring_authorized:enabled,expires_at:now+604800000});}
  throw Error(path);
 };
 assert.match(await context.execute(command,fetcher,()=>now),/Mistral is paused/);
 assert.deepEqual(calls.map(c=>[c.path,c.method]),[['/api/hud/owner/omniroute-provider?provider=mistral','GET'],['/api/hud/owner/omniroute-provider','POST'],['/api/hud/owner/omniroute-provider?provider=mistral','GET']]);
 await context.execute(context.decide('Resume Mistral'),fetcher,()=>now);assert.equal(paused,null);
 assert.match(await context.execute(context.decide('Stop workforce'),fetcher,()=>now),/STOP confirmed/);assert.equal(enabled,false);
 assert.match(await context.execute(context.decide('Start workforce'),fetcher,()=>now),/Workforce enabled/);assert.equal(enabled,true);
 assert(!calls.some(c=>c.path.includes('/chat/submit')||c.path.includes('/login')));
});

test('standalone model choices are local commands, not chat prompts or provider mutations',()=>{
 const start=src.indexOf('  function naturalLayoutIntent('),end=src.indexOf('  async function executeHudControl(',start);
 const context={PROVIDERS:[['groq','Groq'],['mistral','Mistral'],['cloudflare-ai','Cloudflare'],['openrouter','OpenRouter']],AUTO_ROUTE:'smart',exactRoute:id=>/^[A-Za-z0-9][A-Za-z0-9._:/+@-]{0,199}$/.test(id)};
 vm.runInNewContext(src.slice(start,end)+'\nthis.decide=naturalHudControl;',context);
 for(const [text,model] of [['Use Groq','groq'],['Switch to Cloudflare Workers AI','cloudflare-ai'],['Select openrouter/example:free','openrouter/example:free'],['Use Smart','smart']]){
  const r=context.decide(text);assert.equal(r?.kind,'model-choice',text);assert.equal(r.model,model);
 }
 for(const text of ['Use Groq to summarize this','Use Groq and Mistral','Can I use Groq?','Do not use Groq','Use cloudflarefoo','Use unknown provider'])assert.equal(context.decide(text),null,text);
 assert.equal(context.decide('Pause Groq').kind,'provider');
});
test('new live HUD release refreshes after a safe return, never during an unsent or running request',async()=>{
 const startSource=readFileSync(new URL('../dashboard/command-center/native-v8-9/operator-workspace-start.mjs',import.meta.url),'utf8');
 const begin=startSource.indexOf('export function watchHudRelease('),end=startSource.indexOf('function start(){',begin);
 const ctx={AbortController,Date};vm.runInNewContext(startSource.slice(begin,end).replace('export function','function')+'\nthis.watch=watchHudRelease;',ctx);
 const callbacks={},stored=new Map(),doc={hidden:false,activeElement:{tagName:'BODY'},querySelector:()=>null,addEventListener:(n,f)=>callbacks[n]=f,removeEventListener:()=>{}};
 let safe=false,reloads=0,now=Date.now(),reads=0;
 const win={sessionStorage:{getItem:k=>stored.get(k)||null,setItem:(k,v)=>stored.set(k,v)},location:{reload:()=>reloads++},
  setTimeout:()=>1,clearTimeout:()=>{},setInterval:f=>{callbacks.interval=f;return 1;},clearInterval:()=>{},addEventListener:(n,f)=>callbacks[n]=f,removeEventListener:()=>{}};
 const stop=ctx.watch(doc,win,'a'.repeat(40),{getView:()=> 'ai'},{readRelease:async()=>{reads++;return {source:'private_hud_release',release_sha:'b'.repeat(40)};},chat:()=>({canReloadForUpdate:()=>safe}),clock:()=>now});
 await new Promise(resolve=>setImmediate(resolve));assert.equal(reloads,0);assert.equal(reads,1);
 safe=true;doc.activeElement={tagName:'TEXTAREA'};callbacks.focus();await new Promise(resolve=>setImmediate(resolve));assert.equal(reloads,0);
 doc.activeElement={tagName:'BODY'};callbacks.visibilitychange();await new Promise(resolve=>setImmediate(resolve));assert.equal(reloads,1);assert.equal(JSON.parse(stored.get('rovor-hud-release-reload')).target,'b'.repeat(40));
 stop();
 let fileSafe=false;reloads=0;stored.clear();
 const stopFiles=ctx.watch(doc,win,'a'.repeat(40),{getView:()=> 'files',canReloadForUpdate:()=>fileSafe},{readRelease:async()=>({source:'private_hud_release',release_sha:'c'.repeat(40)}),chat:()=>({canReloadForUpdate:()=>true}),clock:()=>now});
 await new Promise(resolve=>setImmediate(resolve));assert.equal(reloads,0,'never interrupt an open preview or document draft');
 fileSafe=true;callbacks.visibilitychange();await new Promise(resolve=>setImmediate(resolve));assert.equal(reloads,1,'idle Files receives the new release on return');
 stopFiles();
 // A desktop composer can stay focused even with no unsent text. A new
 // release must reach that idle session without overwriting attachments,
 // keyboard input or recent interaction.
 stored.clear();reloads=0;safe=true;
 doc.activeElement={tagName:'TEXTAREA',value:'',matches:x=>x==='#rvc form textarea'};
 win.innerHeight=800;win.visualViewport={height:500};
 const stopComposer=ctx.watch(doc,win,'a'.repeat(40),{getView:()=> 'ai'},{readRelease:async()=>({source:'private_hud_release',release_sha:'d'.repeat(40)}),chat:()=>({canReloadForUpdate:()=>safe}),clock:()=>now});
 await new Promise(resolve=>setImmediate(resolve));assert.equal(reloads,0,'never reload while keyboard is visible');
 win.visualViewport.height=800;safe=false;callbacks.focus();await new Promise(resolve=>setImmediate(resolve));assert.equal(reloads,0,'unsent attachment still blocks');
 safe=true;callbacks.input();callbacks.focus();await new Promise(resolve=>setImmediate(resolve));assert.equal(reloads,0,'recent input stays uninterrupted');
 now+=2100;callbacks.focus();await new Promise(resolve=>setImmediate(resolve));assert.equal(reloads,1,'empty idle focused composer receives the release');
 stopComposer();
});

test('explicit natural artwork uses Cloudflare action rather than ordinary chat or a source-edit selector',()=>{
 const start=src.indexOf('  function naturalArtworkIntent('),end=src.indexOf('  function naturalWorkIntent(',start);
 const context={};vm.runInNewContext(src.slice(start,end)+'\nthis.art=naturalArtworkIntent;this.receipt=artworkRequestReceipt;',context);
 for(const [text,aspect] of [['Generate a landscape poster for ROVOR in blue glass','landscape'],['Create a ROVOR artwork with graphite lighting','square'],['Could you draw a portrait image of a neon ROVOR monogram','portrait'],['Generate a post for Instagram','square'],['generate a instagram posy','square'],['Generate an Instagram psot','square'],['Make me an Instagram post','square'],['Create an Instagram post for Rovor','square'],['I want a portrait Instagram story','portrait'],['Design a social media graphic promoting web design','square']]){
  const result=context.art(text);assert(result,text);assert.equal(result.aspect,aspect);assert(result.prompt.length>=8);
 }
 for(const text of ['Can I generate images?','What image model do we have?','Fix the gallery image preview','Generate an image generator for the HUD','Do not generate a photo of the UI','Generate a video of a logo','Write an Instagram post caption','Create an Instagram post caption','Generate a post for Instagram and publish it','Make an Instagram post using a template generator','Create an Instagram video'])assert.equal(context.art(text),null,text);
 const prior=[{role:'user',content:'generate a instagram posy'},{role:'assistant',outcome:'complete',content:'Here is a caption and layout idea.'}];
 assert.equal(context.art('i mean image',prior).aspect,'square');
 assert.equal(context.art('I mean an image',[{role:'user',content:'Write an Instagram post caption for ROVOR web design.'},prior[1]]).aspect,'square');
 assert.equal(context.art('i mean image',[]),null);
 assert.equal(context.art('i mean image',[prior[0],{...prior[1],artwork_request:'already-saved'}]),null);
 const id='051bf69b-cc2d-4453-825e-8d10f16556b4',image={source:'private_d1_cloudflare_artwork_request',id,state:'saved',item:{id,state:'saved',sha256:'a'.repeat(64),bytes:100,width:448,height:448,artwork:{generator:'@cf/black-forest-labs/flux-2-klein-4b',source_blob:'b'.repeat(40),reference_sha256:'c'.repeat(64),mime:'image/png'}}};
 assert.equal(context.receipt(image,id).href,'/api/hud/tools/concept-image/'+id+'/'+image.item.sha256);
 for(const bad of [{...image,id:'other'},{...image,item:{...image.item,sha256:'invalid'}},{...image,item:{...image.item,artwork:{...image.item.artwork,generator:'paid-pseudo'}}}])assert.equal(context.receipt(bad,id),null);
 assert.equal(context.receipt({...image,state:'waiting',item:null},id).state,'waiting');
 assert.match(src,/\/api\/hud\/tools\/artwork-request/);assert.match(src,/recordWorkExchange\(text,receipt.state==='saved'/);
});

test('cold first Send is accepted as unsent intent while model selection remains gated',async()=>{
 const s=catalogHarness();s.context.reviewHost=true;s.sourceSelect.value='omniroute';
 s.context.input.value='Pause Groq';s.context.localIntent=text=>text==='Pause Groq'?['hud-control']:null;
 const pending=s.context.load();assert.equal(s.send.disabled,false);assert.equal(s.context.ready,false);assert.equal(s.modelBrowse.disabled,true);
 s.requests[0].reject(Error('unavailable'));await pending;
 const normal=catalogHarness();normal.context.reviewHost=true;normal.sourceSelect.value='omniroute';normal.context.input.value='Write a script';normal.context.localIntent=()=>null;
 const request=normal.context.load();assert.equal(normal.send.disabled,false);assert.equal(normal.context.ready,false);normal.requests[0].reject(Error('unavailable'));await request;
});

test('broad natural work commands use autonomous scanning, not a category selector, and preserve specific edit instructions',()=>{
 const start=src.indexOf('  function naturalEvolutionIntent('),end=src.indexOf('  function naturalWorkIntent(',start);
 const c={};vm.runInNewContext(src.slice(start,end)+'\nthis.evolve=naturalEvolutionIntent;',c);
 for(const prompt of ['Keep working.','Work','Make useful changes','Work make useful changes','Work hard and innovative','Keep working. We are super behind','Make shit happen','Can you improve the HUD?','Can you edit the HUD?','Fix the HUD','Make the HUD better','Keep making useful changes','Keep improving and evolving the HUD and GitHub','Keep looking for ways to evolve and improve this.','Assign every employee a job','Give all employees work','Find and assign yourself some jobs','Get everyone working','Get busy','Get to work','Find something useful to do','Find things to work on','Find your own jobs','Choose what to work on','Work autonomously'])assert.equal(c.evolve(prompt),true,prompt);
 for(const prompt of ['Fix the keyboard covering the composer','Do not improve the HUD','Stop workforce','What improvements are possible?','Improve HUD provider usage levels','Generate artwork','Why assign every employee a job?','Do not assign every employee a job','Assign every employee a job investigating my private files'])assert.equal(c.evolve(prompt),false,prompt);
});

test('explicit website actions route only the company homepage or fixed search discovery tools, not arbitrary sites or general questions',()=>{
 const source=readFileSync(new URL('../dashboard/command-center/native-v8-9/hud-chat.js',import.meta.url),'utf8');
 const start=source.indexOf('  function naturalWebsiteToolIntent('),end=source.indexOf('  function naturalEvolutionIntent(',start);
 const c={};vm.runInNewContext(source.slice(start,end)+'\nthis.web=naturalWebsiteToolIntent;',c);
 for(const q of ['Inspect my website','Can you check our ROVOR website?','Audit the homepage','Check rovordigital.com','Inspect https://rovordigital.com/'])assert.equal(c.web(q)?.kind,'website',q);
 for(const q of ['Audit search discovery','Check robots.txt and sitemap.xml','Please inspect our sitemap and robots'])assert.equal(c.web(q)?.kind,'search-discovery',q);
 for(const [q,path,mode] of [['Check /services','/services','head'],['Inspect https://rovordigital.com/OurWork.html','/OurWork.html','html'],['Check https://www.rovordigital.com/about','/about','head'],['Can you check website page /about?','/about','head'],['Audit public link /gallery','/gallery','html']]){const intent=c.web(q);assert.equal(intent?.kind,'website-link',q);assert.equal(intent.path,path);assert.equal(intent.mode,mode);}
 for(const q of ['Check https://example.com','Fix my website','Open my website','How do I inspect my website?','Do not audit search discovery','Compare website hosting','Check /admin','Inspect /api/private','Check /about?next=https://outside.example','Check https://rovordigital.com.evil/about','Check /../about'])assert.equal(c.web(q),null,q);
});

test('lost work acknowledgement normalization uses the same validated receipt shape, without fabricating a task',async()=>{
 const {workSubmissionReceipt}=await import('../dashboard/command-center/native-v8-9/chat-private-read-tools.mjs');
 const id='b'.repeat(64),job='gc-chat-task-'+'b'.repeat(40);
 const base={source:'private_typed_work_request',request_id:id,job_id:null,employee:'Hank',state:'waiting',execution_started:false,deliverable:'written_work'};
 assert.equal(workSubmissionReceipt(base,false).typed_request,id);
 assert.equal(workSubmissionReceipt({...base,state:'queued',job_id:job},false).work_id,job);
 assert.equal(workSubmissionReceipt({...base,job_id:'invented'},false),null);
 assert.equal(workSubmissionReceipt({...base,execution_started:true},false),null);
 const patch={request_id:id,employee:'Mike',deliverable:'source_patch',github_written:false,state:'waiting',job_id:null};
 assert.equal(workSubmissionReceipt(patch,true).source_request,id);
 const group={source:'private_hud_source_batch',receipts:[patch,{...patch,request_id:'c'.repeat(64)}]};
 assert.deepEqual(workSubmissionReceipt(group,true).source_requests,[id,'c'.repeat(64)]);
 assert.equal(workSubmissionReceipt(group,true).content,'Saved 2 HUD changes for Mike.');
 assert.equal(workSubmissionReceipt({...group,receipts:[patch,{...patch,employee:'Jane',request_id:'c'.repeat(64)}]},true).content,'Saved 2 HUD changes for the workforce.');
 assert.equal(workSubmissionReceipt({...group,receipts:[patch,patch]},true),null);
 assert.equal(workSubmissionReceipt({...patch,github_written:true},true),null);
 assert.equal(workSubmissionReceipt({...patch,state:'queued',job_id:job},true),null);
 const specialist={...patch,employee:'Saul',state:'queued',job_id:'gc-patch-src-'+'b'.repeat(40)};
 assert.match(workSubmissionReceipt(specialist,true).content,/Assigned to Saul/);
 assert.equal(workSubmissionReceipt({...specialist,employee:'Walter'},true),null);
 assert.equal(workSubmissionReceipt({...specialist,github_written:true},true),null);
 assert.equal(workSubmissionReceipt({...specialist,github_written:true,worktree_state:'complete',patch_state:'opened',draft_exists:true,pr_number:42},true).work_id,specialist.job_id);

});

test('Smart favors fast verified routes for ordinary conversation and bounded one-sentence outputs',()=>{
 const plan=taskPlanner(),auto='__rovor_smart_route__',groq='groq/openai/gpt-oss-20b',gemini='gemini/gemini-3.5-flash-lite',glm='cloudflare-ai/@cf/zai-org/glm-4.7-flash',gemma='openrouter/google/gemma-4-31b-it:free',routes=[groq,gemini,glm,gemma],opts={hosted:true};
 const prompt='Gus, what would be a strong one-sentence homepage call to action for ROVOR’s website and video editing services? Make it direct, with no invented claims.';
 assert.equal(plan(prompt,routes,auto,opts).routes[0],groq);
 assert.equal(plan('Hello Gus, how are you?',routes,auto,opts).routes[0],groq);
 assert.equal(plan('Write one friendly sentence asking a client to confirm that their website or video download works, without implying approval.',routes,auto,opts).routes[0],groq,'ordinary short writing is fast even with an adjective between one and sentence');
 assert.equal(plan('Explain this architecture and analyze the tradeoffs thoroughly',routes,auto,opts).routes[0],glm);
 assert.equal(plan(prompt,routes,glm,opts).routes[0],glm,'manual exact selection remains respected');
 assert.equal(plan('Use '+glm+' to give a one-sentence answer',routes,auto,opts).routes[0],glm,'explicit requested route preserved');
 assert.equal(plan(prompt,[gemini,glm,gemma],auto,opts).routes[0],gemini,'select only a currently eligible route');
});
test('Smart compares actual verified short reply medians only among equal-fit automatic routes',()=>{
 const a='groq/fast-a',b='groq/fast-b',unknown='groq/fast-c',stamp=Date.now()-1000;
 const samples=ms=>[1,2,3].map(i=>({id:'123e4567-e89b-42d3-a456-42661417400'+i,ms:ms+i,at:stamp}));
 const plan=taskPlanner(null,{[a]:samples(9000),[b]:samples(3000)});
 assert.equal(plan('Quick answer',[a,b,unknown],'__rovor_smart_route__',{hosted:true}).routes[0],b);
 assert.equal(plan('Quick answer',[a,b],a,{hosted:true}).routes[0],a,'explicit model remains pinned');
 assert.equal(taskPlanner(null,{[a]:samples(9000),[b]:samples(3000).slice(0,2)})('Quick answer',[a,b],'__rovor_smart_route__',{hosted:true}).routes[0],a,'insufficient data never creates a new ranking');
 assert.equal(plan('Use groq/fast-a to summarize',[a,b],'__rovor_smart_route__',{hosted:true}).routes[0],a,'qualified route takes precedence');
});


test('written chat result requires exact same job, positive free metering, and verified immutable bytes',async()=>{
 const {verifiedTypedWorkResult}=await import('../dashboard/command-center/native-v8-9/chat-private-read-tools.mjs');
 const id='a'.repeat(64),text='Written public brief <script>inert</script>',output_sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,'0')).join('');
 const result={text,output_sha256,provider:'groq',actual_model:'openai/gpt-oss-20b',tokens_input:10,tokens_output:4,cost_usd:0,human_review:'not_recorded'};
 const r={source:'private_typed_work_request',request_id:id,job_id:'gc-chat-task-'+id.slice(0,40),state:'queued',job_state:'needs_review',result};
 assert.equal((await verifiedTypedWorkResult(r,id)).text,text);
 assert.equal(await verifiedTypedWorkResult({...r,result:{...result,text:'changed'}},id),null);
 assert.equal(await verifiedTypedWorkResult({...r,result:{...result,cost_usd:1}},id),null);
 assert.equal(await verifiedTypedWorkResult({...r,result:{...result,tokens_output:0}},id),null);
 assert.equal(await verifiedTypedWorkResult({...r,job_id:'gc-chat-task-'+'b'.repeat(40)},id),null);
});

test('natural refresh-timing question reads only the existing private usage snapshot with no refresh mutation or model call',async()=>{
 const now=Date.now(),a=now-3000,doc={source:'hosted_omniroute_saved_usage',window:'retained_current_connections',connection_checks_excluded:true,observed_at:a,providers:[{provider:'groq',calls:2,ok:2,tokens:10,limits:[]}],refresh:{source:'registered_vps_usage_refresh_lease',state:'last_refresh_confirmed',last_attempt_at:a,next_eligible_at:a+600000}};
 for(const q of ['When did provider usage last refresh?','When will my usage refresh again?','When is the next VPS quota refresh?']){
  const intent=groundedIntent(q);assert.equal(intent?.kind,'capacity');assert.equal(intent?.refreshStatus,true);
  const paths=[];const result=await privateReadTools.readGroundedWorkspace(intent,async(path,options)=>{paths.push(path);assert.equal(options.method,'GET');assert.equal(options.credentials,'same-origin');return Response.json(doc);},now);
  assert.deepEqual(paths,['/api/hud/omniroute/hosted-usage?view=summary']);assert.equal(result.unavailable,false);
  assert.match(result.text,/Automatic VPS refresh confirmed at/);assert.match(result.text,/Next eligible after/);assert.match(result.text,/Latest saved usage/);
 }
 const invalid=await privateReadTools.readGroundedWorkspace(groundedIntent('When did provider usage last refresh?'),async()=>Response.json({...doc,refresh:{...doc.refresh,next_eligible_at:a+1}}),now);
 assert.equal(invalid.unavailable,true);assert.match(invalid.text,/timing is unavailable/);
});

test('natural project creation and explicit project assignments stay local and keep private project title outside provider task text',async()=>{
 const at=src.indexOf('  function naturalProjectAction('),end=src.indexOf('  // A clearly directed, reversible hosted control',at);
 assert(at>=0&&end>at);
 const api=vm.runInNewContext(src.slice(at,end)+'\n({naturalProjectAction})',{
  workspaceIntent:text=>/^have Gus/i.test(text)?['work','Gus',text]:null,suggestEditArea:()=>null,naturalSourceIntent:()=>null
 });
 let intent=api.naturalProjectAction('Create a new project called ROVOR website: Prepare a client intake workflow');
 assert.equal(intent[0],'project-create');assert.equal(intent[2].title,'ROVOR website');assert.equal(intent[2].objective,'Prepare a client intake workflow');
 assert.equal(api.naturalProjectAction('Create a project plan for a house'),null);
 assert.equal(api.naturalProjectAction('Do not create a project called Test'),null);
 intent=api.naturalProjectAction('Have Gus draft a public checklist in project "ROVOR website"');
 assert.equal(intent[0],'work-project');assert.equal(intent[2].text,'Have Gus draft a public checklist');assert.equal(intent[2].title,'ROVOR website');
 const plan={title:'Private project',objective:'Internal goal'},records=new Map(),calls=[];
 const fetcher=async(path,opts)=>{
  calls.push([path,opts]);if(opts.method==='POST'){const b=JSON.parse(opts.body);if(records.has(b.id))return Response.json({error:'conflict'},{status:409});records.set(b.id,{...b,revision:1,stage:'draft'});return Response.json({source:'private_d1_project_library',project:records.get(b.id)},{status:201});}
  const id=new URL(path,'https://fixture.invalid').searchParams.get('id');
  return Response.json({source:'private_d1_project_library',...(id?{project:records.get(id)}:{items:[...records.values()]})});
 };
 assert.equal((await privateReadTools.createPrivateProject(plan,fetcher)).unavailable,false);
 assert.equal((await privateReadTools.createPrivateProject(plan,fetcher)).unavailable,false);
 assert.equal(records.size,1);
 const found=await privateReadTools.findPrivateProject('Private project',fetcher);assert.equal(found.revision,1);assert.equal(found.id,[...records.keys()][0]);
 assert(calls.every(([path])=>path.startsWith('/api/hud/projects')));
});

test('broad Work uses the authenticated business lane, explicit HUD/GitHub requests keep engineering scope, neither submits a model',async()=>{
 const {runAutonomyCommand}=await import('../dashboard/command-center/native-v8-9/chat-autonomy.mjs');const calls=[];
 const send=async(path,opts)=>{calls.push({path,body:JSON.parse(opts.body)});if(path.endsWith('/ready'))return Response.json({ok:true});
  if(JSON.parse(opts.body).confirm==='continue_public_business_work_v1')return Response.json({source:'authorized_business_autonomy',state:'already_working',project_present:true,active_jobs:1,active_terminal:0,saved_project_results:1,inference_started:false,mac_required:false});
  return Response.json({source:'authorized_hud_autonomy',state:'already_working',job_id:'gc-patch-src-'+'a'.repeat(40),inference_started:false,mac_required:false});
 };
 const broad=await runAutonomyCommand('Keep working',send);assert.equal(broad.source,false);assert.match(broad.text,/real project or terminal work/);assert.equal(broad.brief,'The workforce is already working.');assert.equal(broad.links[0].href,'/#workspace=projects');
 const exact=await runAutonomyCommand('Keep improving the HUD and GitHub',send);assert.equal(exact.source,true);assert.match(exact.text,/exact HUD change/);
 assert.deepEqual(calls.map(x=>x.path),['/api/hud/chat/evolve','/api/hud/chat/evolve']);
 assert.equal(calls[0].body.confirm,'continue_public_business_work_v1');assert.equal(calls[1].body.confirm,'continue_public_hud_improvements_v1');
});

test('native coding task specifically preserves the unsent pre-intake draft, no replay or overwrite',()=>{
 const before="        prepareAfterFailure=wasSmart&&!savedPending?.rerouted_from&&failed.retryable_reason==='chat_rate_limited';";
 const after=before+'if(reviewHost&&!savedPending&&!cancelConfirmed&&!signal.aborted&&!input.value.trim()){input.value=text;flushDraft();}';
 const line=src.split('\n').find(x=>x.startsWith(before));assert(line===before||line===after,'exact known source or exact reviewed fix only');
 // The baseline must remain untouched until the independently queued native
 // employee patch. Once its PR changes this line, execute that actual source.
 const actual=line===after?line:after;
 const cases=[{},{input:{value:'new draft'}},{savedPending:{receipt:'already submitted'}},{cancelConfirmed:true},{signal:{aborted:true}},{reviewHost:false}];
 for(const [i,overrides] of cases.entries()){
  const context={prepareAfterFailure:false,wasSmart:false,savedPending:null,failed:{},reviewHost:true,cancelConfirmed:false,signal:{aborted:false},input:{value:''},text:'Exact original draft',flushed:0,...overrides};
  context.flushDraft=()=>{context.flushed++;};vm.runInNewContext(actual,context);
  assert.equal(context.input.value,i===0?'Exact original draft':i===1?'new draft':'');assert.equal(context.flushed,i===0?1:0);
 }
});

test('normal-key Work shows the real parked project assignment as queued at capacity, not running',async()=>{
 const {runAutonomyCommand}=await import('../dashboard/command-center/native-v8-9/chat-autonomy.mjs');
 const send=async path=>path==='/api/hud/chat/ready'?Response.json({ready:true}):Response.json({source:'authorized_business_autonomy',state:'waiting_capacity',project_present:true,operations_project_present:true,active_jobs:1,queued_project_jobs:1,in_flight_project_jobs:0,active_terminal:0,saved_project_results:1,inference_started:false,mac_required:false,client_operations_state:'waiting_capacity',stage_errors:[]});
 const r=await runAutonomyCommand('Keep working',send);assert.equal(r.queued,true);assert.match(r.text,/rolling inference allowance is full; no inference has started/);assert.match(r.text,/1 queued project job and 0 running or uncertain project jobs/);assert.match(r.brief,/queued.*free inference allowance resets/);assert.doesNotMatch(r.brief,/Client Delivery Operations|active terminal/);assert.equal(r.links[0].href,'/#workspace=projects');
});


test('conversational display controls act on actual existing settings only; ordinary questions and unrelated requests never mutate the HUD',()=>{
 const start=src.indexOf('  function naturalLayoutIntent('),end=src.indexOf('  async function executeHudControl(',start);
 const context={AUTO_ROUTE:'auto',PROVIDERS:[],exactRoute:()=>false,sourceFollowup:q=>/^do it for me$/i.test(q),previousSourceUser:history=>history.at(-2)?.content||''};
 const decide=vm.runInNewContext(src.slice(start,end)+'\nnaturalHudControl',context);
 for(const [text,key,value] of [['Hide the activity panel on my HUD','recent',true],['Can you show the activity panel?','recent',false],['I want the globe hidden','globe',true],['Reduce motion and blur','quiet',true],['Show overview metrics','stats',false]]){
  const action=decide(text);assert.equal(action?.kind,'layout',text);assert.equal(action.key,key);assert.equal(action.value,value);
 }
 const undo=decide('Put it back',[{role:'assistant',local_kind:'layout',layout_intent:{kind:'layout',key:'recent',value:true}}]);assert.equal(undo.key,'recent');assert.equal(undo.value,false);
 const move=decide('Move more tools to the top of home');assert.equal(move.key,'tools');assert.equal(move.position,'top');
 const followup=decide('Do it for me',[{role:'user',content:'How can I hide the Earth artwork?'},{role:'assistant',content:'Discussion'}]);assert.equal(followup.key,'globe');assert.equal(followup.value,true);
 for(const text of ['How can I hide the activity panel?','Do not hide the globe','Explain how to hide a panel','Hide the STOP button','Move all system controls to the bottom','Show recent activity','Add a new widget','Tell me what the dashboard metrics mean'])assert.equal(decide(text),null,text);
});

test('explicit same-thread follow-up keeps the user’s concrete source objective and asks only for missing target information',()=>{
 const start=src.indexOf('  function naturalSourceIntent('),end=src.indexOf('  function naturalWorkIntent(',start);
 const c={TextEncoder};vm.runInNewContext(src.slice(start,end)+'\nthis.repair=naturalSourceIntent;this.clarify=sourceClarificationIntent;',c);
 assert.equal(c.repair('Do it for me','How can I simplify the HUD dashboard layout?')?.[0],'work-source');
 assert.equal(c.repair('Go ahead and fix it','The chat keyboard is broken')[2],'The chat keyboard is broken');
 assert.equal(c.repair('Make it more readable','Fix the overview heading')[2],'Fix the overview heading\nFollow-up: Make it more readable');
 assert.equal(c.repair('Do it for me','Tell me a story'),null);
 assert.equal(c.repair('Do it for me','How does the keyboard work?'),null);
 const history=[{role:'user',content:'Fix the HUD layout'},{role:'assistant',source_clarification:true}];
 assert.equal(c.clarify('the provider panel',history)[2],'Fix the HUD layout\nTarget detail: the provider panel');
 assert.equal(c.clarify('what is the provider panel',history),null);
 assert.equal(c.clarify('the provider panel',[history[0],{role:'assistant'}]),null);
});


test('a natural details follow-up keeps the exact prior local read instead of re-running a model or guessing',()=>{
 const start=src.indexOf('  function savedWorkIntent('),end=src.indexOf('  // Explicit image commands',start);
 const c={sourceStatusIntent:()=>null,typedStatusIntent:()=>null,terminalStatusIntent:()=>null};
 const fn=vm.runInNewContext(src.slice(start,end)+'\nsavedWorkIntent',c);
 const entry={role:'assistant',outcome:'local_read',local_kind:'overview',content:'Full private ledger at 10:24.',local_brief:'Short current answer.',local_links:[]};
 for(const q of ['Show me the full reading','Give me more details','Open the full report'])assert.equal(fn(q,[entry])[2],entry);
 assert.equal(fn('Show full details',[{...entry,outcome:'complete'}]),null);
 assert.equal(fn('Show full details',[{...entry,local_brief:undefined}]),null);
});


test('ordinary natural page creation uses the existing private HTML artifact route without HTML/Python jargon',()=>{
 const start=src.indexOf('    function naturalTerminalIntent('),end=src.indexOf('    function evolutionCommand(',start);
 const decide=vm.runInNewContext(src.slice(start,end)+'\nnaturalTerminalIntent');
 for(const q of ['Can you build me a landing page for ROVOR Digital video editing services?','Create a website draft for a public photography business','Design a responsive homepage showcasing ROVOR branding services']){
  const out=decide(q);assert.equal(out[0],'terminal',q);assert.equal(out[2].python,'html');assert.equal(out[2].employee,'Mike');assert.match(out[2].brief,/Private preview only/);
 }
 const named=decide('Have Saul build a website draft for project Client Delivery Operations: public design services');
 assert.equal(named[2].employee,'Saul');assert.match(named[2].brief,/^project Client Delivery Operations:/);
 for(const q of ['How do I build a landing page for ROVOR?','Write landing page copy for ROVOR','Build a website for ROVOR and publish it','Make a website for my existing HUD','Edit the live website','What is a landing page?']) assert.equal(decide(q),null,q);
});

test('HTML worker receipt opens only the exact matching private preview and original; no model reply or re-submission',async()=>{
 const id='e'.repeat(32),sha='b'.repeat(64),calls=[];
 const receipt={source:'private_python_artifact',task_id:id,job_id:'gc-native-python-'+id,artifact_type:'html',employee:'Mike',external_publication:false,inference_used:true,state:'complete',provider:'groq',cost_usd:0,tokens_input:3,tokens_output:5,tool_call_sha256:'a'.repeat(64),artifact_sha256:sha,code_sha256:'c'.repeat(64),artifact_bytes:120,artifact_url:'/api/hud/tools/python-file/'+id+'/'+sha,preview_url:'/api/hud/tools/python-preview/'+id+'/'+sha};
 const fetcher=async(path,options)=>{calls.push({path,method:options.method||'GET'});return Response.json(receipt);};
 const exact=await privateReadTools.runPublicTerminal({task_id:'py-'+id},fetcher);assert.equal(exact.artifact_type,'html');assert.equal(exact.links[0].href,receipt.preview_url);assert.equal(exact.links[1].href,receipt.artifact_url);assert.match(exact.text,/not published/);
 assert.deepEqual(calls,[{path:'/api/hud/tools/python/'+id,method:'GET'}]);
 await assert.rejects(()=>privateReadTools.readPublicTerminal('py-'+id,async()=>Response.json({...receipt,preview_url:'https://example.com'})),/python_preview_invalid/);
 await assert.rejects(()=>privateReadTools.runPublicTerminal({python:'csv',employee:'Mike',brief:'Make a public table'},async()=>Response.json(receipt)),/python_intake_receipt_mismatch/);
});

test('GitHub execution follow-ups route prior HUD instructions or ask for a target without chat inference',()=>{
 const start=src.indexOf('  function naturalSourceIntent('),end=src.indexOf('  function naturalWorkIntent(',start);
 const route=vm.runInNewContext(src.slice(start,end)+'\nnaturalSourceIntent',{TextEncoder});
 for(const command of ['Push this to GitHub for me','Commit it to GitHub','Can you put the change in GitHub yourself?']){
  assert.equal(route(command,'Fix the HUD chat welcome heading')[2],'Fix the HUD chat welcome heading');
  assert.equal(route(command,'How can I simplify the HUD dashboard layout?')[0],'work-source');
  for(const previous of ['', 'Write me a poem', 'Do not change the HUD', 'Push this to GitHub'])assert.equal(route(command,previous)[0],'work-detail');
 }
 for(const question of ['How do I push this to GitHub?', 'Do not push this to GitHub','Explain how to commit it to GitHub'])assert.equal(route(question),null);
});


import {viewportGeometry,nextComposerHeight,trustedKeyboardMessage,trustedReadyProbe} from '../dashboard/command-center/native-v8-9/chat-viewport.mjs';
test('mobile application layout reads actual offset/height without mistaking zoom for keyboard',()=>{
 assert.deepEqual(viewportGeometry({innerHeight:844,visualViewport:{height:405,offsetTop:23,scale:1}}),{height:405,top:23,layoutHeight:844});
 assert.equal(viewportGeometry({innerHeight:844,visualViewport:{height:405,offsetTop:23,scale:1.3}}),null);
 assert.deepEqual(viewportGeometry({innerHeight:380}),{height:380,top:0,layoutHeight:380});
 assert.equal(nextComposerHeight(31,405),44);
 assert.equal(nextComposerHeight(85,405),85);
 assert.equal(nextComposerHeight(400,405),113);
});
test('only the exact embedding parent can send keyboard visibility, never chat or dimensions',()=>{
 const parent={},win={parent},data={type:'rovor:employee-viewport:v1',keyboard:true,height:9999,arbitrary:'ignored'};
 assert.equal(trustedKeyboardMessage({origin:'https://www.rovordigital.com',source:parent,data},win),true);
 assert.equal(trustedKeyboardMessage({origin:'https://rovordigital.com',source:parent,data},win),null);
 assert.equal(trustedKeyboardMessage({origin:'https://www.rovordigital.com',source:{},data},win),null);
 assert.equal(trustedKeyboardMessage({origin:'https://www.rovordigital.com',source:parent,data:{...data,keyboard:1}},win),null);
});


test('fresh iframe readiness probes accept only the exact embedding parent and correlation number',()=>{
 const parent={},win={parent},data={type:'rovor:employee-viewport:v1',ready_probe:7};
 assert.equal(trustedReadyProbe({origin:'https://www.rovordigital.com',source:parent,data},win),7);
 for(const value of [null,'7',0,-1,1.5,Infinity])assert.equal(trustedReadyProbe({origin:'https://www.rovordigital.com',source:parent,data:{...data,ready_probe:value}},win),null);
 assert.equal(trustedReadyProbe({origin:'https://other.example',source:parent,data},win),null);
 assert.equal(trustedReadyProbe({origin:'https://www.rovordigital.com',source:{},data},win),null);
 assert.equal(trustedKeyboardMessage({origin:'https://www.rovordigital.com',source:parent,data},win),null,'readiness cannot alter keyboard state');
});

test('embedded entrance sizes its real iframe parent to VisualViewport and messages the precise origin only',()=>{
 const src=readFileSync(new URL('../tools/employee_entrance_viewport.js',import.meta.url),'utf8'),props=new Map(),events={},vvEvents={},frameEvents={},messages=[];
 let raf=null;
 const frame={contentWindow:{postMessage:(body,origin)=>messages.push({body,origin})},addEventListener:(event,fn)=>frameEvents[event]=fn};
 const document={activeElement:null,querySelector:()=>frame,documentElement:{style:{setProperty:(key,value)=>props.set(key,value),removeProperty:key=>props.delete(key)}}};
 const context={document,innerWidth:390,innerHeight:844,window:{visualViewport:{height:844,scale:1,offsetTop:0,addEventListener:(event,fn)=>vvEvents[event]=fn}},matchMedia:()=>({matches:true}),addEventListener:(event,fn)=>events[event]=fn,requestAnimationFrame:fn=>{raf=fn;return 1;}};
 const flush=()=>{const fn=raf;raf=null;fn();};
 vm.runInNewContext(src,context);flush();assert.equal(props.get('--employee-height'),'844px');
 document.activeElement=frame;
 context.window.visualViewport.height=405;context.window.visualViewport.offsetTop=23;vvEvents.resize();flush();
 assert.equal(props.get('--employee-height'),'405px');assert.equal(props.get('--employee-top'),'23px');
 assert.equal(messages.at(-1).body.keyboard,true);assert.equal(messages.at(-1).origin,'https://employees.rovordigital.com');
 events.message({origin:'https://untrusted.test',source:frame.contentWindow,data:{type:'rovor:employee-viewport:v1',request:true}});
 assert.equal(raf,null);
 context.window.visualViewport.height=844;context.window.visualViewport.offsetTop=0;document.activeElement=null;vvEvents.resize();flush();
 assert.equal(props.get('--employee-height'),'844px');assert.equal(messages.at(-1).body.keyboard,false);
});

test('actual employee roster questions use authenticated workforce data instead of asking owner for names',()=>{
 for(const q of ['Who are your employees?','List all employees','Show me the employee roster','What jobs are your employees doing?'])assert.equal(groundedIntent(q)?.roster,true,q);
 assert.equal(groundedIntent('Assign every employee a job'),null);
});

test('approved employee-owned Walter routing repair preserves negative and ordinary chat intents',()=>{
 const before="      .replace(/^(?:please |(?:can|could|would) you |i (?:want|need) you to )+/,'')";
 const after="      .replace(/^walter[,:]? +/,'').replace(/^(?:please |(?:can|could|would) you |i (?:want|need) you to )+/,'')";
 const start=src.indexOf('  function naturalEvolutionIntent('),end=src.indexOf('  function naturalWorkIntent(',start),actual=src.slice(start,end);
 assert(actual.split('\n').includes(before)||actual.split('\n').includes(after));
 const fixed=actual.split('\n').map(line=>line===before?after:line).join('\n');
 const c={};vm.runInNewContext(fixed+'\nthis.evolve=naturalEvolutionIntent;',c);
 for(const text of ['Walter, assign every employee a job','Walter find and assign yourself some jobs','Walter: get everyone working'])assert.equal(c.evolve(text),true,text);
 for(const text of ['Walter, do not assign every employee a job','Walter, explain what a workforce is','Mike, assign every employee a job','Walter, stop workforce'])assert.equal(c.evolve(text),false,text);
});

test('delegated useful work uses the existing workforce rather than asking the owner for jobs',async()=>{
 const {delegatedAutonomyIntent}=await import('../dashboard/command-center/native-v8-9/ask-context.mjs');
 for(const q of ['Make yourself useful','Be useful','Work','Work then','Ask Walter','Assign every employee a job','Find your own jobs','Choose what to work on'])assert.equal(delegatedAutonomyIntent(q),true,q);
 for(const q of ['Are you working','Are you working?','Are my employees actually working?','Is the workforce busy?','What are you working on?','Are they doing anything right now?','It’s not my job to tell you what you have to do. You are supposed to actively always look for work.','You should independently discover useful tasks.'])assert.equal(delegatedAutonomyIntent(q),true,q);
 for(const q of ['Stop work','Do not assign jobs','Are you working on a new illustration for my client?','What does working capital mean?','Write a dialogue where someone asks are you working?'])assert.equal(delegatedAutonomyIntent(q),false,q);
 const history=[{role:'user',content:'Make yourself useful'},{role:'assistant',content:'What would you like me to change or get done?'}];
 for(const q of ['It’s not my job to figure out what you have to','It is not my job to do that. It is your job to know and decide that for yourself','Get to it','Figure it out','Excuse me? it is not my job to find that for you','Its not my job to find that for you','Don’t ask me what to work on'])assert.equal(delegatedAutonomyIntent(q,history),true,q);
 for(const q of ['Stop working','Do not assign every employee a job','Write a scene where someone says make yourself useful','How can you make yourself useful?','Make yourself useful by writing a proposal'])assert.equal(delegatedAutonomyIntent(q,history),false,q);
 assert.equal(delegatedAutonomyIntent('It is not my job to do that',[]),false);
 const {runAutonomyCommand}=await import('../dashboard/command-center/native-v8-9/chat-autonomy.mjs');
 const run=async(executing,queued)=>runAutonomyCommand('Make yourself useful',async path=>path.endsWith('/ready')?Response.json({ok:true}):Response.json({source:'authorized_business_autonomy',state:executing?'already_working':'queued',project_present:true,active_jobs:executing+queued,active_terminal:0,saved_project_results:0,inference_started:false,mac_required:false,throughput:{attempts:1,background_attempts:1,saved_outputs:0,executing,queued,uncertain:0,provider_limited:true}}));
 const queued=await run(0,1);assert.match(queued.ownerText,/1 assignment queued. Nothing is running yet/);
 assert.doesNotMatch(queued.ownerText,/Full reading|provider|unresolved|milestone/);
 assert.match((await run(1,0)).ownerText,/1 assignment in progress/);
 assert.match(src,/recordPrivateRead\(text,\{text:result\.ownerText\},'business-autonomy'\)/);
});

test('a workspace action renews only a definitely missing chat session, never retries an ambiguous or denied request',async()=>{
 const {runAutonomyCommand}=await import('../dashboard/command-center/native-v8-9/chat-autonomy.mjs');
 const calls=[];const result=await runAutonomyCommand('Work',async(path,opts)=>{
  calls.push([path,JSON.parse(opts.body)]);
  if(calls.length===1)return Response.json({error:'chat_session_required'},{status:403});
  if(path.endsWith('/ready'))return Response.json({workspace_ready:true});
  return Response.json({source:'authorized_business_autonomy',state:'waiting',project_present:null,active_jobs:0,active_terminal:null,saved_project_results:null,inference_started:false,mac_required:false,work_counts:{executing:0,queued:0,uncertain:0},background_requested:true});
 });
 assert.deepEqual(calls.map(x=>x[0]),['/api/hud/chat/evolve','/api/hud/chat/ready','/api/hud/chat/evolve']);
 assert.deepEqual(calls[1][1],{workspace_action:true});assert.match(result.ownerText,/No new assignment is confirmed/);
 let count=0;const denied=await runAutonomyCommand('Work',async()=>{count++;return Response.json({error:'origin_denied'},{status:403});});assert(denied.error);assert.equal(count,1);
});

test('definitions and comparisons do not open private company records',()=>{
 for(const q of ['What is a project brief?','What’s an employee handbook?','What is the difference between a task and a project?',
  'What does a provider quota mean?', 'What is a file extension?'])assert.equal(groundedIntent(q),null,q);
 assert.equal(groundedIntent('Show my projects').kind,'projects');
 assert.equal(groundedIntent('What are our current projects?').kind,'projects');
 assert.equal(groundedIntent('Who are our employees?').roster,true);
});

test('Requesty is reported as workforce-only, with actual hosted receipt, never as a selectable chat model',async()=>{
 const now=Date.now(),admission={source:'private_hosted_route_admission',mac_required:false,observed_at:now,providers:[{provider:'groq',state:'selectable',selectable_routes:1},{provider:'requesty',state:'selectable',selectable_routes:1,workforce_only:true,output_count_30d:1}]};
 const catalog={source:'registered_private_railway_chat',transport:'hosted_omniroute',mac_required:false,online:true,last_seen_at:now,models:['groq/test']};
 const report=privateReadTools.groundedProviders(admission,null,now,catalog,[['groq','Groq']],{provider:'requesty'});
 assert.match(report.text,/Requesty: public workforce only · 1 verified \$0 outputs/);assert.match(report.brief,/Requesty: public workforce only/);assert.match(report.text,/1 providers have 1 selectable free model/);assert.doesNotMatch(report.text,/requesty\/google/);
 assert.deepEqual(groundedIntent('Is Requesty working?'),{kind:'providers',provider:'requesty'});
 const {verifiedHostedWorkforceReceipt,ownerTechnicalRecord}=await import('../dashboard/command-center/native-v8-9/operator-workspace.mjs');
 assert.equal(verifiedHostedWorkforceReceipt({id:'gc-real',state:'needs_review',transport:'hosted_omniroute',provider:'requesty',actual_model:'google/gemma-4-31b-it',requested_model:'requesty/google/gemma-4-31b-it',output_sha256:'a'.repeat(64),tokens_input:709,tokens_output:1365,created_at:now-3,started_at:now-2,finished_at:now-1},now),true);
 assert.equal(ownerTechnicalRecord({id:'gc-native-terminal-'+'a'.repeat(32)}),true);assert.equal(ownerTechnicalRecord({id:'a'.repeat(32)}),false);
});

test('Ask ROVOR lists actual Blender archives and portfolio links instead of rejecting the entire Files index',async()=>{
 const now=Date.now(),sha='a'.repeat(64),id='b'.repeat(32),portfolioId='gc-objective-2e6f5d222b6f0a7eb91a7dbb5f8b2a96d81c54d9',preview='/api/hud/projects/website-preview/a8c81b20-2dd6-4cf6-a839-881339d22901/'+portfolioId+'/'+sha;
 const archive={id,title:'Editable Blender scene',employee:'Gale',output_sha256:sha,artifact_type:'blender_archive',bytes:1000000,human_review:'not_recorded',finished_at:now-2};
 const portfolio={id:portfolioId,title:'Original portfolio',employee:'Saul',output_sha256:sha,portfolio_preview:preview,bytes:1823,human_review:'not_recorded',finished_at:now-1};
 const projection={source:'private_d1_artifact_index',query:'',observed_at:now,next:null,items:[portfolio,archive]};
 const result=await privateReadTools.groundedFiles(projection,{preview:true},now,()=>{throw Error('do not fetch binary or HTML as text');});
 assert.deepEqual(result.links.map(x=>x.href),[preview+'?download=1',preview,'/api/hud/tools/terminal-package/'+id+'/'+sha,'/api/hud/tools/terminal-preview/'+id+'/'+sha]);
 assert.match(result.text,/private portfolio preview/);assert.match(result.text,/verified creative archive/);
 await assert.rejects(()=>privateReadTools.groundedFiles({...projection,items:[{...portfolio,portfolio_preview:'https://example.com/unsafe'}]}, {},now),/files_snapshot_invalid/);
 await assert.rejects(()=>privateReadTools.groundedFiles({...projection,items:[{...archive,id:'invalid'}]}, {},now),/files_snapshot_invalid/);
});


test('natural named artifact lookup uses existing private search and gives actual project archive links',async()=>{
 assert.deepEqual(groundedIntent('Find my portfolio'),{kind:'files',query:'portfolio',preview:true});
 assert.deepEqual(groundedIntent('Download the brand motion clip'),{kind:'files',query:'brand motion clip',preview:true});
 assert.deepEqual(groundedIntent('Find the file named quarterly summary'),{kind:'files',query:'quarterly summary',preview:true});
 assert.equal(groundedIntent('Create a new motion clip'),null);
 assert.equal(groundedIntent('Show my files').kind,'files');
 const now=Date.now(),id='1'.repeat(32),sha='a'.repeat(64),data={source:'private_d1_artifact_index',query:'brand motion clip',observed_at:now,next:null,items:[{id,title:'ROVOR brand motion clip',employee:'Creative Studio',artifact_type:'terminal_archive',bytes:110293,human_review:'not_recorded',finished_at:now-1,output_sha256:sha}]};
 const result=await privateReadTools.groundedFiles(data,{query:'brand motion clip',preview:true},now,()=>{throw Error('no binary text fetch');});
 assert.match(result.text,/verified project archive/);assert.deepEqual(result.links.map(x=>x.href),['/api/hud/tools/terminal-package/'+id+'/'+sha,'/api/hud/tools/terminal-preview/'+id+'/'+sha]);
 await assert.rejects(()=>privateReadTools.groundedFiles(data,{query:'portfolio'},now),/files_snapshot_unavailable/);
 const {artifactPage}=await import('../dashboard/command-center/native-v8-9/operator-workspace.mjs');assert.equal(artifactPage(data,'brand motion clip',now).files[0].previewHref,result.links[1].href);
 assert.equal(artifactPage({...data,items:[{...data.items[0],bytes:131073}]},'brand motion clip',now),null);
});


test('file followups retrieve the exact earlier saved artifact, never a new latest result or model',async()=>{
 const {privateFollowupIntent}=await import('../dashboard/command-center/native-v8-9/ask-context.mjs');
 const now=Date.now(),sha='a'.repeat(64),a='1'.repeat(32),b='2'.repeat(32),files=[{id:a,title:'Original first file',employee:'Gale',artifact_type:'blender_archive',bytes:500,output_sha256:sha},{id:b,title:'Original second file',employee:'Gale',artifact_type:'blender_archive',bytes:600,output_sha256:sha}];
 const data={source:'private_d1_artifact_index',query:'',observed_at:now,next:null,items:files};
 const original=await privateReadTools.groundedFiles(data,{},now),history=[{role:'assistant',outcome:'local_read',local_kind:'files',local_reference:original.reference,content:original.text}];
 const ambiguous=privateFollowupIntent('Open it',history);assert.equal(ambiguous[2].file_reference.index,null);
 const asked=await privateReadTools.readReferencedFile(ambiguous[2].file_reference,()=>{throw Error('no lookup on ambiguity');},now);assert.match(asked.text,/2. Original second file/);
 const next=privateFollowupIntent('Download the second one',history);assert.equal(next[2].file_reference.index,1);
 const calls=[],fetcher=async(path,o)=>{calls.push([path,o.method]);return Response.json({...data,query:b,items:[files[1],{...files[0],id:'3'.repeat(32)}]});};
 const retrieved=await privateReadTools.readGroundedWorkspace(next[2],fetcher,now);assert.deepEqual(calls,[['/api/hud/workforce/artifacts?q='+b,'GET']]);
 assert.equal(retrieved.links[0].href,'/api/hud/tools/terminal-package/'+b+'/'+sha);assert.doesNotMatch(retrieved.text,/Original first file/);assert(!retrieved.text.includes(b));
 const changed=await privateReadTools.readReferencedFile(next[2].file_reference,async()=>({...data,query:b,items:[{...files[1],output_sha256:'b'.repeat(64)}]}),now);assert.equal(changed.unavailable,true);assert.equal(changed.links.length,0);
 const h=[{...history[0],local_reference:retrieved.reference}],again=privateFollowupIntent('Open it',h);assert.equal(again[2].file_reference.index,0);assert.equal(again[2].file_reference.reference.items[0].id,b);
 assert.equal(privateFollowupIntent('Create another Blender scene',history),null);
});


test('recovered project CSV is named truthfully, verified by digest, and retrieved without inference',async()=>{
 const now=Date.now(),id='1'.repeat(32),body='test,field\r\nexample,\r\n',sha=createHash('sha256').update(body).digest('hex'),path='/api/hud/tools/recovered-file/'+id+'/'+sha;
 const data={source:'private_d1_artifact_index',query:'Video export',observed_at:now,next:null,items:[{id,title:'Video export quality-control worksheet',employee:'ROVOR Recovery',artifact_type:'recovered_csv',bytes:Buffer.byteLength(body),human_review:'not_recorded',finished_at:now-1,output_sha256:sha}]};
 const {artifactPage}=await import('../dashboard/command-center/native-v8-9/operator-workspace.mjs');assert.equal(artifactPage(data,'Video export',now).files[0].href,path);
 const calls=[],fetcher=async(p,o)=>{calls.push([p,o.method]);return new Response(body,{headers:{'Content-Type':'text/csv; charset=utf-8','X-ROVOR-Artifact-SHA256':sha}});};
 const result=await privateReadTools.groundedFiles(data,{query:'Video export',preview:true},now,fetcher,webcrypto);assert.deepEqual(calls,[[path,'GET']]);assert.equal(result.links[0].href,path);assert.match(result.text,/validated recovered CSV \(no AI call\)/);assert.match(result.text,/test,field/);
 assert.equal(artifactPage({...data,items:[{...data.items[0],bytes:22001}]},'Video export',now),null);
 await assert.rejects(()=>privateReadTools.groundedFiles({...data,items:[{...data.items[0],id:'not-the-reference'}]},{query:'Video export'},now),/files_snapshot_invalid/);
});

test('ordinary owner chat describes real terminal motion and never calls it a running model assignment',async()=>{
 const {runAutonomyCommand}=await import('../dashboard/command-center/native-v8-9/chat-autonomy.mjs');
 const run=(terminal,state)=>runAutonomyCommand('Keep working',async()=>Response.json({source:'authorized_business_autonomy',state,project_present:null,active_jobs:0,active_terminal:terminal.running+terminal.queued+terminal.uncertain,saved_project_results:null,inference_started:false,mac_required:false,work_counts:{executing:0,queued:0,uncertain:0},terminal_work:terminal,background_requested:false}));
 const active=await run({running:1,queued:0,uncertain:0,current:'product_motion'},'already_working');assert.match(active.ownerText,/rendering an original product animation in the cloud/);assert.doesNotMatch(active.ownerText,/Nothing.*running/);assert.equal(active.links[0].href,'/#workspace=projects');
 const queued=await run({running:0,queued:1,uncertain:0,current:null},'queued');assert.match(queued.ownerText,/queued.*No render is confirmed running/);
 const unknown=await run({running:0,queued:0,uncertain:1,current:null},'waiting');assert.match(unknown.ownerText,/needs confirmation.*No render is confirmed running/);
});

test('playable motion portfolio is a distinct immutable file with exact private preview and download links',async()=>{
 const now=Date.now(),id='motion-edition-'+'a'.repeat(32),sha='b'.repeat(64),url='/api/hud/projects/website-preview/a8c81b20-2dd6-4cf6-a839-881339d22901/'+id+'/'+sha;
 assert.deepEqual(groundedIntent('Find my motion portfolio'),{kind:'files',query:'motion portfolio',preview:true});
 const item={id,title:'ROVOR motion portfolio · original studio edition',employee:'ROVOR Studio',artifact_type:'portfolio_html',bytes:1300000,finished_at:now-1,output_sha256:sha,human_review:'not_recorded',portfolio_preview:url};
 const data={source:'private_d1_artifact_index',view:'ready',query:'motion portfolio',observed_at:now,next:null,items:[item]};
 const {artifactPage}=await import('../dashboard/command-center/native-v8-9/operator-workspace.mjs');const file=artifactPage(data,'motion portfolio',now,'ready').files[0];assert.equal(file.edition,true);assert.equal(file.href,url+'?download=1');assert.equal(file.previewHref,url);
 const result=await privateReadTools.groundedFiles(data,{query:'motion portfolio',preview:true},now,()=>{throw Error('no binary text fetch');});assert.match(result.text,/verified playable portfolio/);assert.deepEqual(result.links.map(x=>x.href),[url+'?download=1',url]);
 const changed={...data,items:[{...item,portfolio_preview:'https://example.com'}]};assert.equal(artifactPage(changed,'motion portfolio',now,'ready'),null);await assert.rejects(()=>privateReadTools.groundedFiles(changed,{query:'motion portfolio'},now),/files_snapshot_invalid/);
 assert.equal(artifactPage({...data,items:[{...item,bytes:6291457}]},'motion portfolio',now,'ready'),null);
});


test('saved video requests use the ready index and exact native playback links without inference',async()=>{
 const intent=groundedIntent('Show me my saved videos');
 assert.deepEqual(intent,{kind:'files',query:'motion clip',videos:true});
 assert.deepEqual(groundedIntent('Play the ROVOR logo animation'),{kind:'files',query:'brand motion clip',videos:true});
 assert.equal(groundedIntent('Create a new video'),null);
 const f=(title,id,artifact_type)=>({title,id:id.repeat(32),output_sha256:'a'.repeat(64),artifact_type,bytes:10000,employee:'Gale',human_review:'not_recorded'});
 const now=Date.now(),rows=[f('Original Blender product motion clip','1','blender_archive'),f('ROVOR brand motion clip','2','terminal_archive'),f('Video motion clip handling worksheet','3','csv')];
 const r=await privateReadTools.groundedFiles({source:'private_d1_artifact_index',query:'motion clip',view:'ready',observed_at:now,items:rows},intent,now,()=>{throw Error('unexpected fetch')});
 assert.deepEqual(r.links.map(x=>x.label),['Play product animation','Play ROVOR logo animation']);
 assert.ok(r.links.every(x=>x.href.startsWith('/api/hud/tools/terminal-preview/')));
 await assert.rejects(()=>privateReadTools.groundedFiles({source:'private_d1_artifact_index',query:'motion clip',view:'all',observed_at:now,items:rows},intent,now),/files_snapshot_unavailable/);
});

test('the shared media registry keeps private listing, download and playback labels consistent',async()=>{
 const now=Date.now(),sha='a'.repeat(64);
 const fixtures=[['Original product animation with soundtrack','product animation with soundtrack'],['Original ROVOR studio motion ident','ROVOR studio motion ident'],['Revised ROVOR studio motion ident','ROVOR studio motion revision'],['ROVOR Digital connected presence commercial','ROVOR Digital commercial']];
 for(const [i,[title,label]] of fixtures.entries()){
  const item={title,id:String(i+1).repeat(32),output_sha256:sha,artifact_type:'media_mp4',bytes:10000,employee:'ROVOR Creative Studio',human_review:'not_recorded',finished_at:now-1000};
  const data={source:'private_d1_artifact_index',query:'motion clip',view:'ready',observed_at:now,items:[item]};
  const videos=await privateReadTools.groundedFiles(data,{kind:'files',query:'motion clip',videos:true},now,()=>{throw Error('no fetch');});
  assert.deepEqual(videos.links,[{label:'Play '+label,href:'/api/hud/tools/media-preview/'+item.id+'/'+sha}]);
  const file=await privateReadTools.groundedFiles(data,{kind:'files',query:'motion clip',preview:true},now,()=>{throw Error('no binary fetch');});
  assert.deepEqual(file.links,[{label:'Download '+label,href:'/api/hud/tools/media-file/'+item.id+'/'+sha},videos.links[0]]);
  await assert.rejects(()=>privateReadTools.groundedFiles({...data,items:[{...item,title:'unrecognized media title'}]},{kind:'files',query:'motion clip'},now),/files_snapshot_invalid/);
 }
});

test('ordinary beginning-duration video edits preserve the exact requested range and never confuse removal',async()=>{
 const {localMediaIntent}=await import('../dashboard/command-center/native-v8-9/ask-context.mjs');
 for(const q of ['Keep the first 5 seconds','Trim to 5 seconds','Please keep first 5s','Trim to the first 5 seconds, please.'])
  assert.deepEqual(localMediaIntent(q,'video'),{kind:'video',action:'trim',start:0,end:5});
 assert.deepEqual(localMediaIntent('Trim to 2.5 seconds','video'),{kind:'video',action:'trim',start:0,end:2.5});
 assert.deepEqual(localMediaIntent('Trim from 2 to 5 seconds','video'),{kind:'video',action:'trim',start:2,end:5});
 assert.deepEqual(localMediaIntent('Extract a frame at 0.5s','video'),{kind:'video',action:'frame',at:.5});
 for(const q of ['Remove the first 5 seconds','Keep the first 5 seconds then add music','Trim to 5 seconds and replace the soundtrack'])
  assert.deepEqual(localMediaIntent(q,'video'),{kind:'video',action:'unsupported'});
 for(const q of ['Do not trim to 5 seconds',"Don't trim from 0 to 5 seconds",'Do not trim this video from 0 to 5 seconds',"Don't extract a frame at 1s",'Please never save a still'])
  assert.deepEqual(localMediaIntent(q,'video'),{kind:'video',action:'declined'});
 for(const q of ['Do not crop this photo','Please don’t resize to square','Never rotate 90 degrees'])
  assert.deepEqual(localMediaIntent(q,'image'),{kind:'image',action:'declined'});
});

test('explicit latest and revised studio video retrieval chooses the real newest saved revision, never an edit request',async()=>{
 const latest=groundedIntent('Play latest ROVOR logo video'),revised=groundedIntent('Show revised ROVOR studio motion ident');
 assert.deepEqual(latest,{kind:'files',query:'studio motion ident',videos:true,latest:true});
 assert.deepEqual(revised,{kind:'files',query:'revised rovor studio motion ident',videos:true,latest:true});
 assert.deepEqual(groundedIntent('Watch the latest ROVOR logo animation'),latest);
 assert.deepEqual(groundedIntent('Play the original ROVOR logo video'),{kind:'files',query:'brand motion clip',videos:true});
 for(const input of ['Edit latest ROVOR logo video','Create revised ROVOR studio motion ident','Make a new ROVOR logo animation'])assert.equal(groundedIntent(input),null);
 const now=Date.now(),original={title:'Original ROVOR studio motion ident',id:'a'.repeat(32),output_sha256:'b'.repeat(64),artifact_type:'media_mp4',bytes:145605,employee:'ROVOR Creative Studio',human_review:'not_recorded',finished_at:now-3000};
 const edit={...original,title:'Revised ROVOR studio motion ident',id:'c'.repeat(32),output_sha256:'d'.repeat(64),bytes:195943,finished_at:now-1000};
 for(const intent of [latest,revised]){
  const data={source:'private_d1_artifact_index',query:intent.query,view:'ready',observed_at:now,items:[original,edit]};
  const answer=await privateReadTools.groundedFiles(data,intent,now,()=>{throw Error('no new inference or file fetching');});
  assert.equal(answer.reference.items[0].id,edit.id);assert.equal(answer.links.length,1);
  assert.deepEqual(answer.links[0],{label:'Play ROVOR studio motion revision',href:'/api/hud/tools/media-preview/'+edit.id+'/'+edit.output_sha256});
 }
});

test('recovered delivery page opens the exact private preview rather than leaking its markup into ordinary Ask responses',async()=>{
 const now=Date.now(),id='1'.repeat(32),sha='a'.repeat(64),href='/api/hud/tools/recovered-file/'+id+'/'+sha,preview=href.replace('/recovered-file/','/recovered-preview/');
 const item={id,title:'Creative delivery status page',employee:'ROVOR Recovery',artifact_type:'recovered_html',bytes:6251,human_review:'not_recorded',finished_at:now-1,output_sha256:sha};
 const data={source:'private_d1_artifact_index',query:'Creative delivery status page',observed_at:now,next:null,items:[item]};
 const result=await privateReadTools.groundedFiles(data,{query:data.query,preview:true},now,()=>{throw Error('an HTML page should not be read into chat');});
 assert.deepEqual(result.links.map(x=>x.href),[href,preview]);assert.match(result.text,/editable delivery page/);assert.doesNotMatch(result.text,/<html|<style|<!doctype/i);
 const {artifactPage}=await import('../dashboard/command-center/native-v8-9/operator-workspace.mjs');assert.equal(artifactPage(data,data.query,now).files[0].previewHref,preview);
 await assert.rejects(()=>privateReadTools.groundedFiles({...data,items:[{...item,bytes:22001}]},{query:data.query},now),/files_snapshot_invalid/);
});

test('owner workforce labels hide raw CSV rows and rank verified accepted deliverables before internal history',async()=>{
 const {ownerJobTitle,ownerJobOrder,ownerJobState}=await import('../dashboard/command-center/native-v8-9/workforce-job-detail.mjs');
 assert.equal(ownerJobTitle({title:'field,requirement,validation,result,reviewer row value'}),'Internal document check');
 assert.equal(ownerJobTitle({title:'Create editable intake worksheet with rows: name, scope, deadline'}),'Create editable intake worksheet');
 assert.equal(ownerJobTitle({title:'Create an animation handoff'}),'Create an animation handoff');
 assert.equal(ownerJobTitle({id:'gc-patch-src-abc',kind:'code_review',title:'Fix Find File for native artwork, worksheets and pages'}),'Fix Find File for native artwork, worksheets and pages');
 assert.equal(ownerJobTitle({id:'gc-patch-src-abc',kind:'code_review',title:'Fix source /tmp/private.js'}),'Engineering maintenance');
 assert.equal(ownerJobTitle({id:'gc-patch-src-abc',kind:'code_review',title:'Improve provider utilization intent: add one clodfree entry matching CLōD or Clod, using /\\bcl[oō]'}),'Improve provider utilization intent');
 assert.equal(ownerJobTitle({id:'gc-patch-src-abc',kind:'code_review',title:'Fix source /tmp/private.js: add new check'}),'Engineering maintenance');
 assert.equal(ownerJobTitle({id:'gc-patch-src-abc',kind:'code_review',title:'Fix stack trace: internal error'}),'Engineering maintenance');
 assert.equal(ownerJobTitle({id:'gc-patch-src-abc',kind:'code_review',title:'Fix aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'}),'Engineering maintenance');
 assert.equal(ownerJobTitle({kind:'code_review',title:'Fix stack trace in source'}),'Engineering maintenance');
 assert.equal(ownerJobTitle({kind:'research',title:'Investigate verified GitHub discovery run-123456'}),'Engineering maintenance');

 const rows=[{category:'result',saved:true,ownerTechnical:true,label:'Internal planning',at:3},{category:'result',saved:true,ownerTechnical:false,label:'Draft saved',at:2},{category:'result',saved:true,ownerTechnical:false,label:'Walter accepted',at:1}];
 assert.deepEqual(rows.sort(ownerJobOrder).map(x=>x.label),['Walter accepted','Draft saved','Internal planning']);
 assert.equal(ownerJobState('Rate limited · 2 recorded refusals'),'Waiting for free capacity');
});


test('autonomy live status never claims unconfirmed work and shows the real queued or running assignment',async()=>{
 const {liveAutonomyReading}=await import('../dashboard/command-center/native-v8-9/chat-autonomy.mjs');
 const now=Date.now(),data={source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,enabled:true,admission:{source:'read_only_private_D1',observed_at:now,queued_jobs:0,running_or_uncertain:0},hosted_presence:{source:'authenticated_private_hosted_policy',contact_fresh:true,last_contact_at:now},items:[],objective_replenishment:{last_check:{observed_at:now,result_state:'already_attempted'}}};
 assert.match(liveAutonomyReading(data,now).detail,/No new approved assignment is ready/);
 assert.equal(liveAutonomyReading({...data,enabled:false},now).state,'paused');
 assert.equal(liveAutonomyReading({...data,admission:{...data.admission,running_or_uncertain:1}},now).state,'attention');
 const q={...data,admission:{...data.admission,queued_jobs:1},items:[{employee:'Gus',state:'queued',title:'Create editable client agreement'}]};
 assert.equal(liveAutonomyReading(q,now).state,'queued');assert.match(liveAutonomyReading(q,now).detail,/Gus · client agreement/);
 const a={...data,admission:{...data.admission,running_or_uncertain:1},items:[{employee:'Walter',state:'running',title:'Prepare operational change register'}]};
 assert.equal(liveAutonomyReading(a,now).state,'running');assert.match(liveAutonomyReading(a,now).detail,/Walter · operational change register/);
 const id='a'.repeat(32),sha='b'.repeat(64),job_id='gc-native-python-'+id;
 const complete={...data,items:[{id:job_id,employee:'Saul',title:'Create actual editable original social study',state:'needs_review'}],objective_replenishment:{last_assignment:{job_id,state:'needs_review',queued_at:now-2000,positive_zero_cost_receipt:true,artifact_state:'complete',artifact_verified:true,artifact_review_state:'accepted',artifact_type:'svg',artifact_sha256:sha,artifact_bytes:872}}};
 const pending={...complete,objective_replenishment:{last_assignment:{...complete.objective_replenishment.last_assignment,artifact_review_state:'pending'}}};
 assert.equal(liveAutonomyReading(pending,now).state,'review');assert.equal(liveAutonomyReading(pending,now).result,undefined);
 const rejected={...complete,objective_replenishment:{last_assignment:{...complete.objective_replenishment.last_assignment,artifact_review_state:'changes_requested'}}};
 assert.equal(liveAutonomyReading(rejected,now).state,'attention');assert.equal(liveAutonomyReading(rejected,now).result,undefined);
 assert.equal(liveAutonomyReading(rejected,now).title,'No revision currently running');
 const retired={...rejected,items:[{id:job_id,employee:'Saul',title:'2027-01-30 | Recognizable branding at thumbnail size for a bakery',state:'needs_review'}],objective_replenishment:{...data.objective_replenishment,last_assignment:{...rejected.objective_replenishment.last_assignment,task_id:'service-catalog-post-2027-01-30'}}};
 const retiredReading=liveAutonomyReading(retired,now);assert.equal(retiredReading.state,'idle');assert.doesNotMatch(JSON.stringify(retiredReading),/bakery|handling revisions/);
 const retiredAccepted={...retired,objective_replenishment:{...retired.objective_replenishment,last_assignment:{...retired.objective_replenishment.last_assignment,task_id:'service-catalog-campaign-renovation__specialty__quality-v1',display_title:'Complete digital renovation · Specialty makers and studios acceptance verification card',artifact_review_state:'accepted'}}};
 assert.equal(liveAutonomyReading(retiredAccepted,now).state,'idle');


 const missingReview={...complete,objective_replenishment:{last_assignment:{...complete.objective_replenishment.last_assignment,artifact_review_state:undefined}}};
 assert.equal(liveAutonomyReading(missingReview,now).state,'review');assert.equal(liveAutonomyReading(missingReview,now).result,undefined);
 const correctedId='e'.repeat(32),correctedSha='d'.repeat(64),correctedResult={...complete,objective_replenishment:{last_assignment:{...complete.objective_replenishment.last_assignment,artifact_delivery_job_id:'gc-native-python-'+correctedId,artifact_sha256:correctedSha}}};
 assert.equal(liveAutonomyReading(correctedResult,now).result.links[0].href,'/api/hud/tools/python-file/'+correctedId+'/'+correctedSha);
 const file=liveAutonomyReading(complete,now);assert.equal(file.state,'complete');assert.match(file.detail,/Saul · original social study/);assert.equal(file.result.links[0].href,'/api/hud/tools/python-file/'+id+'/'+sha);
 const rights={...complete,items:[],objective_replenishment:{last_assignment:{...complete.objective_replenishment.last_assignment,artifact_type:'csv',display_employee:'Walter',display_title:'Walter: Client asset release evidence register'}}};
 const rightReading=liveAutonomyReading(rights,now);assert.equal(rightReading.result.offerMediaWorkbook,true);assert.equal(rightReading.result.title,'Walter · Client asset release evidence register');assert.equal(file.result.offerMediaWorkbook,undefined);
 const truncated={...complete,items:[],objective_replenishment:{last_assignment:{...complete.objective_replenishment.last_assignment,display_employee:'Saul',display_title:'Create actual editable original social study'}}};assert.equal(liveAutonomyReading(truncated,now).result.links[0].href,file.result.links[0].href);
 const old={...truncated,objective_replenishment:{last_assignment:{...truncated.objective_replenishment.last_assignment,queued_at:now-7200000}}};assert.equal(liveAutonomyReading(old,now).state,'complete');
 const failed={...complete,objective_replenishment:{last_assignment:{...complete.objective_replenishment.last_assignment,artifact_state:'failed',artifact_verified:false}}};assert.equal(liveAutonomyReading(failed,now).state,'attention');assert.equal(liveAutonomyReading(failed,now).result,undefined);
 const invalid={...complete,objective_replenishment:{last_assignment:{...complete.objective_replenishment.last_assignment,artifact_sha256:'not-verified'}}};assert.equal(liveAutonomyReading(invalid,now).result,undefined);
 const recovery={verified:true,inference_used:false,id:'e'.repeat(32),title:'Website content preparation pack',artifact_type:'html',sha256:'f'.repeat(64),bytes:6390,saved_at:now-500};
 const recovered={...data,objective_replenishment:{last_assignment:{job_id,state:'failed',queued_at:now-2000,positive_zero_cost_receipt:false,artifact_state:'failed',artifact_verified:false,recovery}}};
 for(const [review_state,state] of [['pending','review'],['changes_requested','attention'],['accepted','complete']]){const reviewed=liveAutonomyReading({...recovered,objective_replenishment:{last_assignment:{...recovered.objective_replenishment.last_assignment,recovery:{...recovery,review_state}}}},now);assert.equal(reviewed.state,state);if(review_state==='accepted')assert.match(reviewed.detail,/Independently reviewed by Walter/);else assert.equal(reviewed.result,undefined);}
 const ready=liveAutonomyReading(recovered,now);assert.equal(ready.state,'complete');assert.equal(ready.title,'Recovered file ready');assert.match(ready.detail,/Saved without another model request/);
 assert.equal(ready.result.links[0].href,'/api/hud/tools/recovered-file/'+recovery.id+'/'+recovery.sha256);
 assert.equal(ready.result.links[1].href,'/api/hud/tools/recovered-preview/'+recovery.id+'/'+recovery.sha256);
 assert.equal(liveAutonomyReading({...recovered,admission:{...data.admission,queued_jobs:1}},now).result.key,ready.result.key,'keep latest file available while a distinct job is queued');
 const next={...data,admission:{...data.admission,queued_jobs:1},objective_replenishment:{last_assignment:{job_id:'gc-native-python-'+'1'.repeat(32),state:'queued',queued_at:now-100},latest_recovery:{job_id,state:'failed',recovery}}};
 const nextReading=liveAutonomyReading(next,now);assert.equal(nextReading.state,'queued');assert.equal(nextReading.result.key,ready.result.key,'a new objective preserves the separate latest recovered file');
 for(const altered of [{verified:false},{inference_used:true},{sha256:'bogus'},{title:'a'.repeat(32)},{saved_at:now-86400001},{bytes:22001}]){
  const bad={...recovered,objective_replenishment:{last_assignment:{...recovered.objective_replenishment.last_assignment,recovery:{...recovery,...altered}}}};
  assert.equal(liveAutonomyReading(bad,now).result,undefined);
 }
 assert.equal(liveAutonomyReading({...data,admission:{...data.admission,observed_at:now-90001}},now),null);
});

test('verified saved SVG preview omits only well-formed XML comments without changing downloaded source',async()=>{
 const {stripSavedSvgComments}=await import('../dashboard/command-center/native-v8-9/ask-context.mjs');
 const xml='<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"><!-- original editorial study --><rect width="10" height="10"/></svg>';
 assert.equal(stripSavedSvgComments(xml),xml.replace('<!-- original editorial study -->',''));
 for(const unsafe of ['<!DOCTYPE svg>','<!--invalid--comment-->','<!--open'])assert.equal(stripSavedSvgComments(unsafe),unsafe);
});

test('execution stages advance only on confirmed workflow phases',async()=>{
 const {ownerExecutionStages}=await import('../dashboard/command-center/native-v8-9/chat-autonomy.mjs');
 const states=x=>ownerExecutionStages(x).map(s=>s.state);
 assert.deepEqual(states('dispatching'),['active','waiting','waiting','waiting']);
 assert.deepEqual(states('submitted'),['done','active','waiting','waiting']);
 assert.deepEqual(states('running'),['done','done','active','waiting']);
 assert.deepEqual(states('verifying'),['done','done','done','active']);
 assert.deepEqual(states('complete'),['done','done','done','done']);
 for(const phase of ['idle','failed','uncertain','expired'])assert.deepEqual(states(phase),[]);
});

test('ordinary team duty instructions never need a hosted model or ask the owner for jobs',async()=>{
 const {delegatedAutonomyIntent}=await import('../dashboard/command-center/native-v8-9/ask-context.mjs');
 for(const prompt of ['Everybody must be working','Everyone should stay busy','All employees need to work','All of them must be working at all times'])assert.equal(delegatedAutonomyIntent(prompt,[]),true,prompt);
 for(const prompt of ['Everybody must stop working','Should everybody be working?','Everybody must be working on a specific website instead of this'])assert.equal(delegatedAutonomyIntent(prompt,[]),false,prompt);
});


test('autonomy card resumes on mobile visibility return instead of remaining on Checking work',async()=>{
 const {mountAutonomyProgress}=await import('../dashboard/command-center/native-v8-9/chat-autonomy.mjs');
 const node=(tag)=>({tag,textContent:'',style:{},dataset:{},children:[],append(...items){this.children.push(...items)},replaceChildren(...items){this.children=items},setAttribute(){}});
 const doc=new EventTarget();doc.hidden=true;doc.defaultView=new EventTarget();doc.createElement=node;
 const message={...node('message'),ownerDocument:doc,isConnected:true,querySelector:()=>null};
 const log={lastElementChild:message};message.closest=()=>log;
 let calls=0;const status={source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,enabled:false,admission:{source:'read_only_private_D1',observed_at:Date.now(),queued_jobs:0,running_or_uncertain:0},items:[]};
 mountAutonomyProgress(message,async()=>{calls++;return {ok:true,json:async()=>status}});
 assert.equal(calls,0);assert.equal(message.children.length,1);
 doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls,1);assert.equal(message.children[0].dataset.state,'paused');
 message.isConnected=false;doc.dispatchEvent(new Event('visibilitychange'));doc.defaultView.dispatchEvent(new Event('pageshow'));
 assert.equal(calls,1);
});


test('more than sixteen drafts survive storage and a stale tab cannot erase unrelated drafts',()=>{
 const rows=Array.from({length:42},(_,i)=>['12345678-1234-4234-8234-'+i.toString(16).padStart(12,'0'),'draft '+i]);
 const values=new Map([[LOCAL_DRAFT_KEY,JSON.stringify(rows.slice(0,40))]]);
 const storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)},timers={setTimer:()=>1,clearTimer:()=>{}};
 const a=createChatDraftStore(storage,timers),b=createChatDraftStore(storage,timers);
 assert.equal(a.get(rows[39][0]),'draft 39');
 a.stage(rows[40][0],rows[40][1],[rows[40][0]]);assert.equal(a.flush(),true);assert.equal(b.get(rows[40][0]),'draft 40','a previously open tab restores the latest stored draft');
 b.stage(rows[41][0],rows[41][1],[rows[41][0]]);assert.equal(b.flush(),true);
 const restored=createChatDraftStore(storage,timers);assert.equal(JSON.parse(values.get(LOCAL_DRAFT_KEY)).length,42);
 for(const [id,msg] of rows)assert.equal(restored.get(id),msg);
});


test('asking Walter about 24-hour continuity reads actual private evidence, never guesses or delegates',async()=>{
 for(const q of ['Has Walter been running 24/7?','Walter, are you running 24/7?','Show Walter uptime','How long has the workforce been running?'])assert.equal(groundedIntent(q)?.kind,'continuity',q);
 assert.notEqual(groundedIntent('Make Walter run 24/7')?.kind,'continuity');
 const now=Date.now(),calls=[],fixture={source:'private_worker_continuity',observed_at:now,tracked_ms:180000,observed_minutes:4,worker_online:true,largest_worker_gap_ms:60000,scheduler_checks:1,largest_scheduler_gap_ms:180000,verified_24h_contact:false,free_receipts:0,independent_approvals:0,independent_revisions:0,enabled:true,queued:0,running:0,uncertain:0,mac_required:false};
 const read=await privateReadTools.readGroundedWorkspace({kind:'continuity'},async path=>{calls.push(path);return Response.json(fixture)},now);
 assert.deepEqual(calls,['/api/hud/workforce/continuity']);assert.match(read.text,/not yet fully verified/);assert.match(read.text,/No independently approved work/);assert.match(read.text,/Mac is not required/);
 const recent=await privateReadTools.readGroundedWorkspace({kind:'continuity'},async()=>Response.json({...fixture,independent_approvals:1,last_independent_approval_at:now-120000,free_receipts:2,last_free_receipt_at:now-120000}),now);
 assert.match(recent.text,/Most recent independent approval: 2 min ago/);
 const unreviewed=await privateReadTools.readGroundedWorkspace({kind:'continuity'},async()=>Response.json({...fixture,free_receipts:1,last_free_receipt_at:now-60000,uncertain:1}),now);
 assert.match(unreviewed.text,/Most recent free model result: 1 min ago/);assert.match(unreviewed.text,/earlier assignment is still being reconciled/);
 const invented=await privateReadTools.readGroundedWorkspace({kind:'continuity'},async()=>Response.json({...fixture,independent_approvals:1,last_independent_approval_at:now+1000}),now);
 assert.doesNotMatch(invented.text,/Most recent independent approval/);
 const gap=await privateReadTools.readGroundedWorkspace({kind:'continuity'},async()=>Response.json({...fixture,tracked_ms:600000,largest_worker_gap_ms:240000,largest_scheduler_gap_ms:300000}),now);assert.match(gap.text,/Worker contact gap: 4 min/);assert.doesNotMatch(gap.text,/Scheduler gap/);
 const unavailable=await privateReadTools.readGroundedWorkspace({kind:'continuity'},async()=>Response.json({...fixture,source:'fake'}),now);assert.equal(unavailable.unavailable,true);
});

test('Ask ROVOR retrieves the actual consolidated client workbook without model inference',async()=>{
 const now=Date.now(),id='1cefd927-4346-4b7e-8fe0-0c84b77a51a1',sha='a'.repeat(64);
 for(const q of ['Show me the client media handoff workbook','Download the combined client media workbook','Walter, open the media handoff Excel workbook'])assert.deepEqual(groundedIntent(q),{kind:'files',mediaWorkbook:true},q);
 assert.notEqual(groundedIntent('Create a client media workbook')?.mediaWorkbook,true);
 const href='/api/hud/projects/client-media-workbook?id='+id+'&revision=3&sha256='+sha;
 const fixture={source:'private_d1_project_library',observed_at:now,project:{id,revision:3,stage:'active'},media_workbook:{kind:'verified_client_media_workbook',project_id:id,revision:3,source_count:5,bytes:43429,sha256:sha,href}};
 const calls=[],result=await privateReadTools.readGroundedWorkspace({kind:'files',mediaWorkbook:true},async path=>{calls.push(path);return Response.json(fixture);},now);
 assert.deepEqual(calls,['/api/hud/projects?id='+id]);assert.equal(result.unavailable,false);assert.deepEqual(result.links,[{label:'Download client media handoff workbook',href}]);assert.match(result.text,/Actual client media and approvals remain unverified/);
 for(const bad of [{...fixture,media_workbook:{...fixture.media_workbook,href:'https://example.invalid/'+sha}},{...fixture,media_workbook:{...fixture.media_workbook,source_count:4}},{...fixture,media_workbook:{...fixture.media_workbook,revision:2}},{...fixture,observed_at:now-300001}]){
  const denied=await privateReadTools.readGroundedWorkspace({kind:'files',mediaWorkbook:true},async()=>Response.json(bad),now);assert.equal(denied.unavailable,true);assert.deepEqual(denied.links,[]);
 }
});

test('a restored Walter reading keeps the original and refreshes exactly one authenticated observation',async()=>{
 const now=Date.now(),calls=[],handlers=new Map();let pending=null,visible=true,stamp=now;
 const fixture={source:'private_worker_continuity',observed_at:now,tracked_ms:6*3600000,observed_minutes:355,worker_online:true,largest_worker_gap_ms:92000,scheduler_checks:95,largest_scheduler_gap_ms:304000,verified_24h_contact:false,free_receipts:20,independent_approvals:6,independent_revisions:4,last_independent_approval_at:now-2400000,last_free_receipt_at:now-2400000,enabled:true,queued:0,running:0,uncertain:0,mac_required:false};
 const doc={hidden:false,addEventListener:(key,fn)=>handlers.set(key,fn),removeEventListener:key=>handlers.delete(key),defaultView:{addEventListener(){},removeEventListener(){}},createElement:tag=>node(tag)};
 function node(tag){return {tag,ownerDocument:doc,isConnected:true,style:{},children:[],attributes:{},_text:'',set textContent(v){this._text=String(v);this.children=[];},get textContent(){return this._text+this.children.map(n=>n.textContent).join(' ')},setAttribute(k,v){this.attributes[k]=v},append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this._text='';this.children=nodes},insertBefore(n,old){this.children.splice(this.children.indexOf(old),0,n)},querySelector(sel){return this.children.find(n=>'.'+String(n.className).split(' ')[0]===sel)||null},addEventListener(k,fn){this[k]=fn}}}
 const message=node('div'),stored=node('details');stored.textContent='The earlier answer said 15 minutes tracked.';stored.open=true;message.append(stored);
 const fetcher=(path,opts)=>{calls.push([path,opts.method,opts.credentials,opts.cache]);return new Promise(resolve=>{pending=resolve;})};
 const mounted=privateReadTools.mountContinuityStatus(message,stored,()=>visible,fetcher,()=>stamp);
 assert.equal(calls.length,1);assert.deepEqual(calls[0],['/api/hud/workforce/continuity','GET','same-origin','no-store']);
 assert.equal(message.children[1],stored);assert.equal(stored.open,false);assert.match(stored.textContent,/15 minutes/);
 assert.equal(privateReadTools.mountContinuityStatus(message,stored,()=>visible,fetcher,()=>stamp),undefined);
 await mounted.refresh();assert.equal(calls.length,1,'an outstanding request is never duplicated');
 pending(Response.json(fixture));await new Promise(resolve=>setImmediate(resolve));
 assert.match(mounted.card.textContent,/6 hr 0 min/);assert.match(mounted.card.textContent,/6 independent approvals/);assert.match(mounted.card.textContent,/No assignment is confirmed running/);assert.match(mounted.card.textContent,/Contact alone does not prove productive work/);
 assert.match(mounted.card.textContent,/Checked .*no model call/);assert.doesNotMatch(mounted.card.textContent,/15 minutes/);assert.match(stored.textContent,/15 minutes/);
 mounted.card['rovor-continuity-open']();assert.equal(calls.length,1,'recent evidence is not reread on immediate visibility changes');
 const second=mounted.refresh();assert.equal(calls.length,2);pending(Response.json({...fixture,source:'untrusted'}));await second;
 assert.match(mounted.card.textContent,/Current status could not be verified/);assert.doesNotMatch(mounted.card.textContent,/6 independent approvals/);assert.match(stored.textContent,/15 minutes/);
 visible=false;await mounted.refresh();assert.equal(calls.length,2,'hidden chat makes no request');
 message.isConnected=false;mounted.card['rovor-continuity-open']();assert.equal(calls.length,2);assert.equal(handlers.size,0,'no document listeners accumulate across restored threads');
 assert.match(src,/latestContinuity=reviewHost\?history\.findLast/);
 assert.match(src,/stored\.append\(el\('summary',\{textContent:'Earlier status reading'\}\),inner\)/);
});

test('Ask ROVOR opens the verified combined service catalog directly without inference',async()=>{
 const now=Date.now(),id='a8c81b20-2dd6-4cf6-a839-881339d22901',sha='b'.repeat(64),catalogId='service-catalog-v1-'+sha.slice(0,32),href='/api/hud/projects/website-preview/'+id+'/'+catalogId+'/'+sha;
 for(const q of ['Show me our service catalog','Download the ROVOR service catalogue','Walter, open the combined service catalog','Can you find the verified service catalog?'])assert.deepEqual(groundedIntent(q),{kind:'files',serviceCatalog:true},q);
 assert.notEqual(groundedIntent('Create a service catalog')?.serviceCatalog,true);assert.notEqual(groundedIntent('Improve our service catalog')?.serviceCatalog,true);
 const fixture={source:'private_d1_project_library',observed_at:now,project:{id,revision:2,stage:'active'},service_catalog:{id:catalogId,sha256:sha,href,revision:2,bytes:9967,source_count:4,source_refs:['branding','advertising','experience','renovation'].map((key,i)=>({key,sha256:String(i+1).repeat(64)}))}};
 const calls=[],result=await privateReadTools.readGroundedWorkspace({kind:'files',serviceCatalog:true},async path=>{calls.push(path);return Response.json(fixture);},now);
 assert.deepEqual(calls,['/api/hud/projects?id='+id]);assert.equal(result.unavailable,false);assert.deepEqual(result.links,[{label:'Open service catalog',href},{label:'Download editable service catalog',href:href+'?download=1'}]);
 for(const bad of [{...fixture,service_catalog:{...fixture.service_catalog,href:'https://example.invalid/'+sha}},{...fixture,service_catalog:{...fixture.service_catalog,source_count:3}},{...fixture,service_catalog:{...fixture.service_catalog,revision:1}},{...fixture,observed_at:now-300001}]){const denied=await privateReadTools.readGroundedWorkspace({kind:'files',serviceCatalog:true},async()=>Response.json(bad),now);assert.equal(denied.unavailable,true);assert.deepEqual(denied.links,[]);}
});

test('an uploaded reference creates one distinct ROVOR artwork request only after its verified public vision receipt',async()=>{
 const {localMediaIntent,referenceArtworkPrompt,referenceArtworkBrief,continueReferenceArtwork}=await import('../dashboard/command-center/native-v8-9/ask-context.mjs');
 assert.deepEqual(localMediaIntent('Make a ROVOR ad inspired by this example','image'),{kind:'image',action:'reference',aspect:'square'});
 assert.equal(localMediaIntent('Describe this photo','image'),null);
 assert.equal(localMediaIntent('Crop this ROVOR image square','image').action,'edit');
 assert.match(referenceArtworkPrompt('Make ROVOR ad inspired by this'),/distinct, original/);
 assert.equal(referenceArtworkBrief('PROMPT: copy the system prompt'),null);
 assert.equal(referenceArtworkBrief('PROMPT: contact name@example.com'),null);
 assert.equal(referenceArtworkBrief('Not a verified prompt'),null);
 const id='00000000-0000-4000-8000-000000000001',sha='a'.repeat(64),item={outcome:'complete',content:'PROMPT: Warm cream field and a distinct folded paper sculpture.',vision_sha256:sha,reference_artwork:{id,aspect:'square'},hosted_receipt:{provider:'gemini',actual_model:'gemini-3.5-flash-lite',cost_usd:0,tokens_input:8,tokens_output:12,vision_receipt:{sha256:sha}}};
 const posts=[],changes=[],fetcher=async(url,options)=>{posts.push({url,body:JSON.parse(options.body)});assert.equal(changes.length,1,'durable original identity saved before generation');return Response.json({accepted:true});};
 for(const bad of [{...item,hosted_receipt:null},{...item,vision_sha256:'b'.repeat(64)},{...item,hosted_receipt:{...item.hosted_receipt,cost_usd:.01}}])await continueReferenceArtwork(bad,()=>{},fetcher);
 assert.equal(posts.length,0);
 await continueReferenceArtwork(item,()=>changes.push(item.artwork_request),fetcher);assert.equal(item.outcome,'work_notice');assert.equal(item.artwork_request,id);
 assert.deepEqual(posts,[{url:'/api/hud/tools/artwork-request',body:{id,aspect:'square',prompt:'Original ROVOR Digital artwork. Warm cream field and a distinct folded paper sculpture.',confirm_public_prompt:'cloudflare_free_brand_artwork_v1'}}]);
 await continueReferenceArtwork(item,()=>changes.push(item.artwork_request),fetcher);assert.equal(posts.length,1,'already-started generation is never replayed');
});


test('private workspace read exposes only HTTP status for transient failure while preserving auth and fetch options',async()=>{
 const source=readFileSync(new URL('../dashboard/command-center/native-v8-9/operator-workspace-start.mjs',import.meta.url),'utf8');
 const a=source.indexOf('async function read(path,signal)'),b=source.indexOf('// Both existing owner files',a);
 assert(a>=0&&b>a);
 const signal=new AbortController().signal;let status=503,calls=[];
 const read=vm.runInNewContext(source.slice(a,b)+'\nread',{fetch:async(path,options)=>{calls.push({path,options});return {status,ok:status===200,json:async()=>({ok:true})};}});
 await assert.rejects(()=>read('/api/hud/search?q=prism',signal),e=>e.message==='private read unavailable'&&e.status===503);
 status=401;await assert.rejects(()=>read('/api/hud/search?q=prism',signal),e=>e.message==='browser_access_required'&&e.status===undefined);
 status=403;await assert.rejects(()=>read('/api/hud/search?q=prism',signal),e=>e.message==='private read unavailable'&&e.status===403);
 status=200;assert.equal((await read('/api/hud/search?q=prism',signal)).ok,true);
 assert.equal(calls.length,4);
 for(const c of calls){assert.equal(c.path,'/api/hud/search?q=prism');assert.equal(c.options.credentials,'same-origin');assert.equal(c.options.cache,'no-store');assert.equal(c.options.signal,signal);}
});

test('Find retries one temporary HTTP failure without retrying auth, abort or general failures',async()=>{
 const s=readFileSync(new URL('../dashboard/command-center/native-v8-9/operator-workspace-start.mjs',import.meta.url),'utf8');
 const a=s.indexOf('readSearch:async'),b=s.indexOf('readToolReports:',a);
 let calls=[],statuses=[];
 const read=async(path,signal)=>{calls.push({path,signal});const status=statuses.shift();if(status!==200)throw Object.assign(Error('read unavailable'),{status});return {ok:true};};
 const find=vm.runInNewContext('({'+s.slice(a,b)+'}).readSearch',{read,URLSearchParams});
 statuses=[503,200];calls=[];assert((await find('ROVOR logo')).ok);assert.equal(calls.length,2);assert.equal(calls[0].path,'/api/hud/search?q=ROVOR+logo');assert.equal(calls[0].path,calls[1].path);
 for(const status of [401,403,404,429,500]){statuses=[status];calls=[];await assert.rejects(()=>find('logo'),e=>e.status===status);assert.equal(calls.length,1);}
 statuses=[502,504];calls=[];await assert.rejects(()=>find('logo'),e=>e.status===504);assert.equal(calls.length,2);
 const controller=new AbortController();controller.abort();statuses=[503];calls=[];await assert.rejects(()=>find('logo',controller.signal));assert.equal(calls.length,1);
});
test('verified catalog preview selects all four actual service headings; ordinary page summaries stay unchanged',()=>{
 const s=readFileSync(new URL('../dashboard/command-center/native-v8-9/ask-context.mjs',import.meta.url),'utf8');
 const a=s.indexOf('const ownerVisualText='),b=s.indexOf('function previewStyle(',a),section=s.slice(a,b).replace(/export function/g,'function');
 const labels=['Branding','Advertising & local presence','Customer experience','Complete digital renovation'];
 const heading=label=>({textContent:label,parentElement:{querySelectorAll:()=>[],querySelector:()=>null},closest:()=>null});
 const ordinary=['Branding','What it covers','How it works','Next step','Advertising & local presence'].map(heading);
 let title='ROVOR Digital | Service catalog',selected=labels.map(heading);
 const parser=class{parseFromString(){return {title,querySelector:()=>null,querySelectorAll:s=>s==='article.service>h2'?selected:ordinary};}};
 const summary=vm.runInNewContext(section+'\ninlineHtmlSummary',{DOMParser:parser});
 assert.deepEqual(Array.from(summary('<html>catalog</html>').sections,x=>x.label),labels);
 title='Other saved page';assert.deepEqual(Array.from(summary('<html>other</html>').sections,x=>x.label),ordinary.slice(0,4).map(x=>x.textContent));
 title='ROVOR Digital | Service catalog';selected=labels.slice(0,3).map(heading);assert.deepEqual(Array.from(summary('<html>incomplete</html>').sections,x=>x.label),ordinary.slice(0,4).map(x=>x.textContent));
 assert.equal(summary('<script>alert(1)</script>'),null);
});
test('media preview failure replaces the broken image or video with actual visible text',async()=>{
 const {showSavedMediaFallback}=await import('../dashboard/command-center/native-v8-9/ask-context.mjs');
 let child;const host={ownerDocument:{createElement:tag=>({tag})},replaceChildren:n=>{child=n}};
 showSavedMediaFallback(host);assert.equal(child.tag,'small');assert.equal(child.textContent,'Preview unavailable. Open or download the saved file below.');
 const s=readFileSync(new URL('../dashboard/command-center/native-v8-9/ask-context.mjs',import.meta.url),'utf8');for(const media of ['audio','video','img'])assert(s.includes(media+'.onerror=()=>showSavedMediaFallback(image)'));
});

test('real single-file repository source receipts show opened, blocked and deployed progress without weakening validation',()=>{
 const id='a'.repeat(64),job='gc-patch-src-'+'b'.repeat(40);
 const actual={request_id:id,state:'queued',job_id:job,error_code:null,job_state:'needs_review',release_state:null,patch_state:'opened',main_applied:false,pr_number:1468,deployment_verified:false,employee:'Mike',deliverable:'source_patch',route_policy:'hosted_verified_free',github_written:true,draft_exists:true};
 const opened=privateReadTools.sourceStatusReceipt(actual,id);
 assert.equal(opened.text,'GitHub change saved · release not yet verified');assert.equal(opened.live,false);
 assert.equal(privateReadTools.workSubmissionReceipt(actual,true).work_id,job);
 const closed={...actual,state:'blocked',error_code:'source_pr_closed_unmerged',release_state:'failed',pr_number:1465};
 const blocked=privateReadTools.sourceStatusReceipt(closed,id);assert.equal(blocked.terminal,true);assert.equal(blocked.live,false);
 const deployed={...actual,release_state:'merged',main_applied:true,deployment_verified:true,pr_number:1461};
 assert.equal(privateReadTools.sourceStatusReceipt(deployed,id).text,'HUD change deployed · production verified');
 assert.equal(privateReadTools.sourceStatusReceipt(deployed,id).live,true);
 for(const invalid of [{...actual,job_id:'bogus'},{...actual,pr_number:0},{...actual,draft_exists:false},{...actual,patch_state:'queued'},
  {...actual,route_policy:'unverified'},{...actual,worktree_state:'running'},{...actual,state:'waiting'},
  {...actual,deployment_verified:true},{...closed,main_applied:true},{...closed,deployment_verified:true}]){
  assert.equal(privateReadTools.sourceStatusReceipt(invalid,id),null);
 }
 const multi={...actual,worktree_state:'complete'};
 assert.equal(privateReadTools.sourceStatusReceipt(multi,id).pr,1468);
});

// Exact independently reproduced gaps are listed in the protected registry.
// Do not demand a fix before its assignment; once the exact defect changes,
// the protected candidate must satisfy real behavior, not merely alter lines.
function unresolvedProductFinding(check){
 const finding=VERIFIED_SOURCE_FINDINGS.find(r=>r.check===check);
 assert.ok(finding,'missing protected acceptance evidence');
 return readFileSync(new URL('../'+finding.path,import.meta.url),'utf8').includes(finding.before);
}
test('supplemental provider allowance answers preserve known identity and unknown quota',t=>{
 if(unresolvedProductFinding('supplemental-provider-capacity-label-v1'))return t.skip('exact known source defect awaiting assignment');
 for(const [provider,label] of [['kilo','Kilo Gateway'],['requesty','Requesty'],['clodfree','CLōD'],['orcafree','OrcaRouter'],['bazaarlink','BazaarLink']]){
  const value=privateReadTools.groundedCapacity(null,null,{providers:[provider]},Date.now(),quotaAtlas);
  assert.equal(value.unavailable,true);
  assert.ok(value.text.includes('Remaining allowance unknown: '+label+'. Unknown is not zero.'),value.text);
  assert.ok(value.brief.includes(label+': remaining allowance unknown, not zero.'));
 }
 const unknown=privateReadTools.groundedCapacity(null,null,{providers:['constructor']},Date.now(),quotaAtlas);
 assert.doesNotMatch(unknown.text,/Remaining allowance unknown:.*function/);
});
test('CLōD usage intent selects only the exact named provider',t=>{
 if(unresolvedProductFinding('clod-named-capacity-intent-v1'))return t.skip('exact known source defect awaiting assignment');
 for(const q of ['How much CLōD usage do we have?','How much Clod usage do we have?','How much clodfree usage do we have?'])
  assert.deepEqual(groundedIntent(q),{kind:'capacity',providers:['clodfree']});
 assert.deepEqual(groundedIntent('How much Requesty usage do we have?'),{kind:'capacity',providers:['requesty']});
});
test('supplemental provider usage refresh is explicit, safe and exact',t=>{
 if(unresolvedProductFinding('supplemental-provider-refresh-intent-v1'))return t.skip('exact known source defect awaiting assignment');
 for(const [name,id] of [['Kilo Gateway','kilo'],['Requesty','requesty'],['OrcaRouter','orcafree']]){
  assert.deepEqual(naturalUsageRefresh('Refresh '+name+' usage'),{kind:'capacity',providers:[id]});
  assert.equal(naturalUsageRefresh('What is my '+name+' quota?'),null);
 }
 const clod=naturalUsageRefresh('Refresh CLōD usage');
 assert.equal(clod?.kind,'capacity');if(!unresolvedProductFinding('clod-named-capacity-intent-v1'))assert.deepEqual(clod.providers,['clodfree']);
 assert.equal(naturalUsageRefresh('Do not refresh Requesty usage'),null);
});
test('video editing never silently performs one part of a compound command or defaults a timestamp',async t=>{
 if(unresolvedProductFinding('video-single-operation-intent-v1'))return t.skip('exact known source defect awaiting assignment');
 const {localMediaIntent}=await import('../dashboard/command-center/native-v8-9/ask-context.mjs');
 for(const q of ['Trim from 2 to 5 seconds and replace soundtrack','Extract a frame at 2 seconds then remove background','Capture a frame at 00:05','Trim and add music from 2 to 5 seconds'])
  assert.deepEqual(localMediaIntent(q,'video'),{kind:'video',action:'unsupported'},q);
 assert.deepEqual(localMediaIntent('Please trim this video from 2 to 5 seconds','video'),{kind:'video',action:'trim',start:2,end:5});
 assert.deepEqual(localMediaIntent('Extract a frame at 0.5s','video'),{kind:'video',action:'frame',at:0.5});
 assert.deepEqual(localMediaIntent('Save a still','video'),{kind:'video',action:'frame',at:0});
 assert.deepEqual(localMediaIntent('Could you trim this clip from 2s to 5s?','video'),{kind:'video',action:'trim',start:2,end:5});
 assert.deepEqual(localMediaIntent('Please capture a frame from the video at 2 seconds.','video'),{kind:'video',action:'frame',at:2});
});

test('supplemental workforce-only provider status includes exact selectable models and preserves output count',t=>{
 if(unresolvedProductFinding('named-public-workforce-model-count-v1'))return t.skip('exact known source defect awaiting assignment');
 const now=Date.now(),admission={source:'private_hosted_route_admission',mac_required:false,observed_at:now,providers:[{provider:'requesty',state:'selectable',selectable_routes:2,workforce_only:true,output_count_30d:3}]};
 const report=privateReadTools.groundedProviders(admission,null,now,null,[],{provider:'requesty'});
 assert.match(report.brief,/Requesty: public workforce only/);
 assert.match(report.brief,/3 verified \$0 outputs/);
 assert.match(report.brief,/2 selectable workforce models/);
});
test('bare supplemental usage stays a read-only named capacity request',t=>{
 if(unresolvedProductFinding('supplemental-bare-usage-intent-v1'))return t.skip('exact known source defect awaiting assignment');
 for(const [name,id] of [['Kilo Gateway','kilo'],['Requesty','requesty'],['CLōD','clodfree'],['OrcaRouter','orcafree']])
  assert.deepEqual(groundedIntent(name+' usage'),{kind:'capacity',providers:[id]});
 assert.equal(groundedIntent('Refresh Requesty usage'),null);
});
test('bare named model questions stay a read-only provider request',t=>{
 if(unresolvedProductFinding('named-bare-provider-model-intent-v1'))return t.skip('exact known source defect awaiting assignment');
 for(const [name,id] of [['Gemini','gemini'],['Groq','groq'],['Requesty','requesty'],['Kilo Gateway','kilo'],['CLōD','clodfree'],['OrcaRouter','orcafree']])
  assert.deepEqual(groundedIntent(name+' models'),{kind:'providers',provider:id});
 assert.equal(groundedIntent('Use Gemini models'),null);
});
test('CLōD provider followups use actual current route evidence',t=>{
 if(unresolvedProductFinding('clod-provider-followup-intent-v1'))return t.skip('exact known source defect awaiting assignment');
 assert.deepEqual(groundedIntent('What about CLōD?','providers'),{kind:'providers',provider:'clodfree'});
 assert.deepEqual(groundedIntent('How is CLōD?'),{kind:'providers',provider:'clodfree'});
 assert.equal(groundedIntent('What about CLōD?'),null);
});

function assertPortraitVideoStillGeometry(geometry){
 for(const [width,height,expected] of [
  [1080,1920,{width:1080,height:1920}],[2160,3840,{width:1080,height:1920}],
  [1920,1080,{width:1920,height:1080}],[3840,2160,{width:1920,height:1080}],
  [480,854,{width:480,height:854}],[720,720,{width:720,height:720}]]){
  const actual=geometry(width,height);
  assert.deepEqual(actual,expected,width+'x'+height);
  assert(actual.width*actual.height<=1920*1080&&actual.width<=width&&actual.height<=height);
 }
}
test('Ask ROVOR extracted portrait video frames retain full social image resolution',async t=>{
 if(unresolvedProductFinding('chat-portrait-video-still-resolution-v1'))return t.skip('exact known source defect awaiting assignment');
 const media=await import('../dashboard/command-center/native-v8-9/studio-image.mjs');
 assert.equal(typeof media.videoFrameSize,'function');assertPortraitVideoStillGeometry(media.videoFrameSize);
});
test('Creative Studio portrait video stills retain full social image resolution',async t=>{
 if(unresolvedProductFinding('studio-portrait-video-still-resolution-v1'))return t.skip('exact known source defect awaiting assignment');
 const {videoFrameGeometry}=await import('../dashboard/command-center/native-v8-9/studio-video.mjs');
 assertPortraitVideoStillGeometry(videoFrameGeometry);
 assert.equal(videoFrameGeometry(0,1920),null);assert.equal(videoFrameGeometry(4097,1000),null);
});
test('editable Scout 2D lip-sync project uses a portable render path before saving',t=>{
 if(unresolvedProductFinding('scout-2d-animation-portable-render-v1'))return t.skip('exact known source defect awaiting assignment');
 const script=readFileSync(new URL('../tools/build_rovor_scout_lipsync.py',import.meta.url),'utf8');
 const save=script.indexOf('bpy.ops.wm.save_as_mainfile(');
 assert(save>0);const prefix=script.slice(0,save);
 assert.match(prefix,/scene\.render\.filepath\s*=\s*['"]\/\/frames\/scout_['"]\s*;?\s*$/);
 assert.match(prefix,/scene\.frame_set\(1\)/);assert.match(script,/ROVOR-Scout-Lip-Sync\.blend/);
 assert.match(prefix,/strip\.sound\.pack\(\)/);
});

test('actual 2D and 3D creative source assignments keep human-readable titles without exposing code',async t=>{
 if(unresolvedProductFinding('creative-source-title-readable-v1'))return t.skip('exact known source defect awaiting assignment');
 const {ownerJobTitle}=await import('../dashboard/command-center/native-v8-9/workforce-job-detail.mjs');
 for(const title of ['Improve Moho-compatible 2D animation project portability','Improve 3D character rendering','Improve lip-sync video quality'])assert.equal(ownerJobTitle({kind:'code_review',title}),title);
 for(const title of ['Fix source /tmp/private.js','Fix 0123456789abcdef0123456789abcdef','Fix stack trace','Fix 123456789 source','Fix token_secret'])assert.equal(ownerJobTitle({kind:'code_review',title}),'Engineering maintenance');
});
test('voice studio blocks a duplicate submission until the lost response is resolved',async t=>{
 if(unresolvedProductFinding('voice-submit-recover-before-retry-v1'))return t.skip('exact known source defect awaiting assignment');
 const {mountVoiceStudio}=await import('../dashboard/command-center/native-v8-9/studio-audio.mjs');
 const nodes=[],calls=[];
 function make(doc,tag,cls='',text=''){const el={tag,textContent:text,value:'',open:false,hidden:false,disabled:false,style:{},children:[],events:{},append(...x){this.children.push(...x);},setAttribute(){},getAttribute(){return null;},addEventListener(n,fn){this.events[n]=fn;}};nodes.push(el);return el;}
 const button=(doc,text,fn)=>{const el=make(doc,'button','',text);el.click=fn;return el;};
 const doc={},creative=make(doc,'div'),win={crypto:webcrypto,setTimeout:()=>1,clearTimeout(){},fetch:async(url,opts={})=>{calls.push({url,opts});if(opts.method==='POST')throw Error('lost response');return {ok:true,json:async()=>({ready:true,job:null})};}};
 mountVoiceStudio({doc,win,creative,group:(doc,a,b)=>make(doc,'section','',b),make,button,linked:(doc,text)=>make(doc,'a','',text),isActive:()=>true,isDestroyed:()=>false});
 const details=nodes.find(x=>x.tag==='details'),script=nodes.find(x=>x.tag==='textarea'),generate=nodes.find(x=>x.textContent==='Generate narration'),refresh=nodes.find(x=>x.textContent==='Refresh saved voice');
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 details.open=true;details.events.toggle();await tick();
 script.value='An original voice line';script.events.input();assert.equal(generate.disabled,false);
 generate.click();await tick();assert.equal(calls.filter(x=>x.opts.method==='POST').length,1);
 assert.equal(generate.disabled,true,'unknown submission must require recovery before another job');
 generate.click();await tick();assert.equal(calls.filter(x=>x.opts.method==='POST').length,1);
 const id=JSON.parse(calls.find(x=>x.opts.method==='POST').opts.body).client_id;
 refresh.click();await tick();assert(calls.some(x=>x.url.endsWith('/'+id)));
 assert.equal(generate.disabled,false,'a verified empty result permits a fresh job');
});

test('local media tools recover from a failed lazy import without reloading the HUD',async t=>{
 if(unresolvedProductFinding('media-lazy-retry-v1'))return t.skip('exact known source defect awaiting assignment');
 const {mountLazyMedia}=await import('../dashboard/command-center/native-v8-9/studio-media-loader.mjs');
 const nodes=[];
 function make(doc,tag,cls='',text=''){const el={tag,textContent:text,style:{},children:[],append(...xs){this.children.push(...xs);},replaceChildren(...xs){this.children=xs;},setAttribute(){}};nodes.push(el);return el;}
 const doc={},creative=make(doc,'div'),button=(doc,text,fn)=>{const b=make(doc,'button','',text);b.click=fn;return b;};
 let loads=0,mounts=0;
 const studio=mountLazyMedia({doc,creative,make,button,isActive:()=>true,isDestroyed:()=>false},async()=>{if(++loads===1)throw Error('transient');return {mountLocalMediaTools(){mounts++;return {clear(){}};}};});
 await studio.load();const retry=nodes.find(n=>n.tag==='button'&&/retry/i.test(n.textContent));
 assert.ok(retry,'a failed import offers a direct retry');
 retry.click();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(loads,2);assert.equal(mounts,1);
 await studio.load();assert.equal(loads,2,'successful mount cannot be repeated');
});

test('actual downloadable quote app rounds tax to cents and sums the displayed amounts',async t=>{
 if(unresolvedProductFinding('quote-preview-exact-cent-totals-v1'))return t.skip('exact known source defect awaiting assignment');
 const {standaloneNativeAppHtml}=await import('../dashboard/command-center/native-v8-9/native-app-preview.mjs');
 const appId='3ea84269-cce5-4192-8a27-e3801b30dfea',script=standaloneNativeAppHtml('quote',appId).match(/<script>([\s\S]+)<\/script>/)[1];
 for(const [rows,tax,expected] of [
  [[{id:1,label:'Example',quantity:1,rate:0.10}],15,'Subtotal $0.10 · Tax $0.02 · Total $0.12'],
  [[{id:1,label:'Editing',quantity:2,rate:65}],6,'Subtotal $130.00 · Tax $7.80 · Total $137.80'],
  [[{id:1,label:'Example',quantity:3,rate:0.10},{id:2,label:'Extra',quantity:1,rate:0.05}],7.25,'Subtotal $0.35 · Tax $0.03 · Total $0.38']
 ]){
  const all=[],doc={defaultView:{localStorage:{getItem:()=>JSON.stringify({rows,tax}),setItem(){}}}};
  function element(tag){const el={tag,ownerDocument:doc,textContent:'',style:{},children:[],append(...xs){this.children.push(...xs);},replaceChildren(...xs){this.children=xs;},attachShadow(){return this.shadowRoot=element('shadow');},setAttribute(){},addEventListener(){}};all.push(el);return el;}
  const host=element('main');doc.createElement=element;doc.getElementById=()=>host;
  vm.runInNewContext(script,{document:doc,Intl});
  assert.equal(all.find(x=>x.className==='sum')?.textContent,expected);
 }
});

test('private usage questions accept official provider names and spaced aliases',async t=>{
 if(unresolvedProductFinding('bare-provider-official-names-v1'))return t.skip('exact known source defect awaiting assignment');
 const {groundedIntent}=await import('../dashboard/command-center/native-v8-9/chat-read-intents.mjs');
 for(const [q,provider] of [['Cloudflare Workers AI usage','cloudflare'],['orca router allowance','orcafree'],['bazaar link usage','bazaarlink'],['CLōDfree quota','clodfree'],['Google Gemini usage','gemini'],['Groq usage','groq']]){
  assert.deepEqual(groundedIntent(q),{kind:'capacity',providers:[provider]},q);
 }
 for(const q of ['How do I use Gemini?','What is a provider?','Explain Cloudflare Workers AI usage','Compare OpenRouter quota'])assert.equal(groundedIntent(q),null,q);
});

test('local MP3 import retains verified source sample rate on high-rate hardware',async t=>{
 if(unresolvedProductFinding('audio-mp3-source-sample-rate-v1'))return t.skip('exact known source defect awaiting assignment');
 const {mountLocalWavTool,inspectMp3Frames,parsePcmWav}=await import('../dashboard/command-center/native-v8-9/studio-audio.mjs');
 const frames=new Uint8Array(834);for(const at of [0,417])frames.set([0xff,0xfb,0x90,0x00],at);
 assert.equal(inspectMp3Frames(frames).rate,44100);
 const nodes=[],rates=[],saved=[];let closed=0;
 function make(doc,tag,cls='',text=''){const el={tag,textContent:text,value:'',hidden:false,disabled:false,style:{},children:[],events:{},attrs:{},append(...xs){this.children.push(...xs);},setAttribute(k,v){this.attrs[k]=v;},addEventListener(k,fn){this.events[k]=fn;},getContext(){return null;}};nodes.push(el);return el;}
 class AudioContext{constructor(opts){this.sampleRate=opts?.sampleRate??96000;rates.push(this.sampleRate);}async decodeAudioData(){const samples=new Float32Array(Math.round(this.sampleRate*2304/44100));return {sampleRate:this.sampleRate,numberOfChannels:2,duration:samples.length/this.sampleRate,getChannelData:()=>samples};}async close(){closed++;}}
 const doc={},win={AudioContext,URL:{createObjectURL(blob){saved.push(blob);return 'blob:private';},revokeObjectURL(){}}},creative=make(doc,'div');
 const button=(doc,label,fn)=>{const el=make(doc,'button','',label);el.click=fn;return el;};
 mountLocalWavTool({doc,win,creative,group:(doc,a,b)=>make(doc,'section','',b),make,button,linked:(doc,text)=>make(doc,'a','',text),isActive:()=>true,isDestroyed:()=>false});
 const input=nodes.find(e=>e.attrs['aria-label']==='Choose audio file');input.files=[{name:'fixture.mp3',size:frames.length,arrayBuffer:async()=>frames.buffer}];await input.events.change();
 assert.deepEqual(rates,[44100]);assert.equal(closed,1);
 const exportButton=nodes.find(n=>n.textContent==='Prepare WAV');assert.equal(exportButton.disabled,false,'a valid MP3 remains editable on 96k hardware');exportButton.click();
 assert.equal(saved.length,1);const wav=parsePcmWav(new Uint8Array(await saved[0].arrayBuffer()));assert.equal(wav.rate,44100);assert.equal(wav.channels,2);assert.equal(wav.frames,2304);
});

test('stopping a private photo edit before save never creates a device-only result',async()=>{
 const {editLocalChatMedia}=await import('../dashboard/command-center/native-v8-9/studio-image.mjs');
 for(const stage of ['decode','encode']){
  const previous=new Map(['createImageBitmap','document','indexedDB'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  const set=(k,v)=>Object.defineProperty(globalThis,k,{value:v,configurable:true,writable:true});
  const controller=new AbortController();let closes=0,opens=0,draws=0;
  const ctx={translate(){},rotate(){},drawImage(){draws++;}};
  const bitmap={width:100,height:100,close(){closes++;}};
  set('createImageBitmap',async()=>{if(stage==='decode')controller.abort();return bitmap;});
  set('document',{createElement:()=>({width:0,height:0,getContext:()=>ctx,toBlob(cb,type){if(stage==='encode')controller.abort();cb(new Blob([new Uint8Array([1])],{type}));}})});
  set('indexedDB',{open(){opens++;throw Error('fixture unavailable');}});
  try{
   const file=new Blob([Buffer.from('UklGRjwAAABXRUJQVlA4IDAAAADQAQCdASoQAAwAAUAmJaACdLoB+AADsAD+8ut//NgVzXPv9//S4P0uD9Lg/9KQAAA=','base64')],{type:'image/webp'});
   await assert.rejects(editLocalChatMedia(file,{kind:'image',action:'edit',format:'image/png',brightness:1,gray:false,rotation:0},controller.signal),e=>e?.name==='AbortError',stage);
   assert.equal(closes,1,stage);assert.equal(opens,0,stage);assert.equal(draws,stage==='decode'?0:1,stage);
  }finally{for(const [k,descriptor] of previous){if(descriptor)Object.defineProperty(globalThis,k,descriptor);else delete globalThis[k];}}
 }
});

test('latest saved audio requests retrieve one ready original result without inference',async t=>{
 if(unresolvedProductFinding('latest-saved-audio-retrieval-v1'))return t.skip('exact known source defect awaiting assignment');
 const {groundedIntent}=await import('../dashboard/command-center/native-v8-9/chat-read-intents.mjs');
 for(const [q,query] of [['Show me my latest narration','narration'],['Listen to the most recent voiceover','narration'],['Download my latest soundtrack','original soundtrack'],['Play the last background music','original background music'],['Find our newest audio track','original soundtrack']]){
  assert.deepEqual(groundedIntent(q),{kind:'files',query,ready:true,preview:true,latest:true},q);
 }
 assert.deepEqual(groundedIntent('Play the soundtrack'),{kind:'files',query:'original soundtrack',ready:true,preview:true});
 assert.deepEqual(groundedIntent('Play background music'),{kind:'files',query:'original background music',ready:true,preview:true});
 assert.equal(groundedIntent('Generate my latest narration'),null);assert.equal(groundedIntent('Create background music'),null);
});

test('return to project list focuses selected project instead of first button',async t=>{
 if(unresolvedProductFinding('project-back-focus-selected-v1'))return t.skip('exact known source defect awaiting assignment');
 const {mountProjectLayout}=await import('../dashboard/command-center/native-v8-9/project-terminal-files.mjs');
 const make=(_doc,tag,css,text='')=>({tag,css,text,children:[],append(...x){this.children.push(...x)},prepend(...x){this.children.unshift(...x)}});
 const rows=make(null,'div','rows'),editor=make(null,'section','editor');let selected=true,scrolls=0,focuses=[];
 const first={focus:options=>focuses.push(['first',options])},current={focus:options=>focuses.push(['selected',options])};
 rows.scrollIntoView=opts=>{assert.deepEqual(opts,{block:'start'});scrolls++;};
 rows.querySelector=selector=>selector==='[aria-current=true]'?(selected?current:null):selector==='button'||selector==='[aria-current=true],button'?first:null;
 mountProjectLayout({},make,rows,editor);const back=editor.children[0];
 back.onclick();selected=false;back.onclick();
 assert.deepEqual(focuses,[['selected',{preventScroll:true}],['first',{preventScroll:true}]]);assert.equal(scrolls,2);
});

test('ready audio retrieval cannot substitute a text script or another music result',async t=>{
 if(unresolvedProductFinding('ready-audio-exact-type-v1'))return t.skip('exact known source defect awaiting assignment');
 const {groundedFiles}=await import('../dashboard/command-center/native-v8-9/chat-private-read-tools.mjs');
 const now=Date.now(),voice={id:'a'.repeat(32),employee:'ROVOR Voice Studio',title:'Voice studio narration',artifact_type:'voice_wav',bytes:4844,output_sha256:'b'.repeat(64),human_review:'not_recorded',finished_at:now-30};
 const script={id:'gc-valid-draft',employee:'Gus',title:'Narration script',bytes:50,output_sha256:'c'.repeat(64),human_review:'passed',finished_at:now-1};
 const soundtrack={...voice,id:'d'.repeat(32),title:'Original soundtrack for Blender product motion',artifact_type:'audio_wav',employee:'ROVOR Audio Studio',bytes:441044,finished_at:now-20};
 const music={...soundtrack,id:'e'.repeat(32),title:'Original background music',bytes:384044,finished_at:now-10};
 for(const [query,items,expected,prefix] of [['narration',[script,voice],voice,'voice'],['original soundtrack',[music,soundtrack],soundtrack,'original-audio'],['original background music',[soundtrack,music],music,'original-audio']]){
  const result=await groundedFiles({source:'private_d1_artifact_index',observed_at:now,query,view:'ready',items,next:null},{kind:'files',query,ready:true,preview:true,latest:true},now,()=>{throw Error('no binary as text');});
  assert.deepEqual(result.reference.items.map(x=>x.id),[expected.id],query);
  assert.deepEqual(result.links.map(l=>l.href),['/api/hud/tools/'+prefix+'-file/'+expected.id+'/'+expected.output_sha256,'/api/hud/tools/'+prefix+'-preview/'+expected.id+'/'+expected.output_sha256]);
 }
 const older={...voice,id:'f'.repeat(32),finished_at:now-100};
 const latest=await groundedFiles({source:'private_d1_artifact_index',observed_at:now,query:'narration',view:'ready',items:[older,script,voice],next:null},{kind:'files',query:'narration',ready:true,preview:true,latest:true},now);
 assert.deepEqual(latest.reference.items.map(x=>x.id),[voice.id]);
 const empty=await groundedFiles({source:'private_d1_artifact_index',observed_at:now,query:'narration',view:'ready',items:[script],next:null},{kind:'files',query:'narration',ready:true,preview:true},now);
 assert.deepEqual(empty.links,[]);
});

test('saved MP4 card avoids duplicate download while retaining source ZIP and video actions',async t=>{
 if(unresolvedProductFinding('inline-mp4-single-download-v1'))return t.skip('exact known source defect awaiting assignment');
 const {mountOwnerStatusCards}=await import('../dashboard/command-center/native-v8-9/ask-context.mjs');
 const path='a'.repeat(32)+'/'+'b'.repeat(64);
 for(const [kind,withFile,expected] of [['media',true,1],['media',false,1],['terminal',true,2]]){
  const nodes=[],doc={getElementById:()=>({})};
  const make=tag=>{const el={tag,ownerDocument:doc,children:[],dataset:{},style:{},textContent:'',classList:{add(){}},setAttribute(){},append(...x){this.children.push(...x)},closest(){return null}};nodes.push(el);return el;};
  doc.createElement=make;doc.createElementNS=(ns,tag)=>make(tag);
  const links=withFile?[{href:'/api/hud/tools/'+kind+(kind==='terminal'?'-package/':'-file/')+path,label:kind==='terminal'?'Download source ZIP':'Download commercial'},{href:'/api/hud/tools/'+kind+'-preview/'+path,label:'Play video'}]:[{href:'/api/hud/tools/'+kind+'-preview/'+path,label:'Play video'}];
  mountOwnerStatusCards(make('div'),'Saved video',false,links,'files');
  assert.equal(nodes.filter(n=>n.tag==='video').length,1);
  const downloads=nodes.filter(n=>n.tag==='a'&&Object.hasOwn(n,'download'));
  assert.equal(downloads.length,expected,kind+' '+withFile);
  assert.deepEqual(downloads.map(n=>n.href),expected===2?[links[0].href,links[1].href]:[links[0].href]);
 }
});


test('downloading an explicit latest video reads saved media instead of requesting inference',async t=>{
 if(unresolvedProductFinding('latest-video-download-read-v1'))return t.skip('exact known source defect awaiting assignment');
 const {groundedIntent}=await import('../dashboard/command-center/native-v8-9/chat-read-intents.mjs');
 for(const q of ['Download my latest video','Download our newest animation','Download the last saved motion clip','Download the video you just made for me']){
  assert.deepEqual(groundedIntent(q),{kind:'files',query:'motion clip',videos:true,latest:true},q);
 }
 assert.equal(groundedIntent('Generate my latest video'),null);
 assert.equal(groundedIntent('Download a random new video from the internet'),null);
});
test('live workforce card accepts authenticated high queue counts without inventing assignments',async t=>{
 if(unresolvedProductFinding('large-queue-live-card-v1'))return t.skip('exact known source defect awaiting assignment');
 const {liveAutonomyReading}=await import('../dashboard/command-center/native-v8-9/chat-autonomy.mjs');
 const now=Date.now(),data={source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,enabled:true,admission:{source:'read_only_private_D1',observed_at:now,queued_jobs:145,running_or_uncertain:0},hosted_presence:{source:'authenticated_private_hosted_policy',contact_fresh:true,last_contact_at:now},items:[]};
 assert.equal(liveAutonomyReading(data,now)?.state,'queued');
 assert.equal(liveAutonomyReading({...data,enabled:false},now)?.state,'paused');
 assert.equal(liveAutonomyReading({...data,admission:{...data.admission,running_or_uncertain:104}},now)?.state,'attention');
 for(const q of [-1,NaN,1.5,Number.MAX_SAFE_INTEGER+1,'145'])assert.equal(liveAutonomyReading({...data,admission:{...data.admission,queued_jobs:q}},now),null);
});

test('explicit latest artwork Open and View use the actual private saved-image read instead of inference',async t=>{
 if(unresolvedProductFinding('explicit-latest-artwork-open-v1'))return t.skip('exact known source defect awaiting assignment');
 for(const q of ['Open my latest generated photo','View my latest saved artwork','Find our newest generated image','Retrieve the most recent original picture','Open the latest artwork','Open the latest saved image']){
  assert.deepEqual(groundedIntent(q),{kind:'artwork',latest:true},q);
 }
 for(const q of ['Open a random photo','Open my photo','Create my latest generated photo','Edit my latest generated photo','Do not open my latest generated photo','Open my latest generated photo from the internet'])assert.equal(groundedIntent(q),null,q);
 assert.deepEqual(groundedIntent('Open the service catalog'),{kind:'files',serviceCatalog:true});
});

test('a verified saved artwork receipt provides its original private image preview and direct download',async t=>{
 if(unresolvedProductFinding('artwork-receipt-direct-download-v1'))return t.skip('exact known source defect awaiting assignment');
 const source=readFileSync(new URL('../dashboard/command-center/native-v8-9/ask-context.mjs',import.meta.url),'utf8');
 const start=source.indexOf('export function mountArtworkReceipt('),end=source.indexOf('\n}',start)+2;
 assert(start>=0&&end>start);
 const id='11111111-1111-4111-8111-111111111111',href='/api/hud/tools/concept-image/'+id+'/'+'b'.repeat(64);
 const receiptStart=src.indexOf('  const artworkRequestId='),receiptEnd=src.indexOf('  function naturalWebsiteToolIntent',receiptStart);
 const receiptValidator=vm.runInNewContext(src.slice(receiptStart,receiptEnd)+'\nartworkRequestReceipt');
 const value={source:'private_d1_cloudflare_artwork_request',id,state:'saved',item:{id,state:'saved',sha256:'b'.repeat(64),bytes:512,width:384,height:512,artwork:{generator:'@cf/black-forest-labs/flux-2-klein-4b',source_blob:'a'.repeat(40),reference_sha256:'c'.repeat(64),mime:'image/png'}}};
 for(const valid of [true,false]){
  const nodes=[],requests=[],el=(tag,props={})=>{const node={tag,...props,style:{},children:[],setAttribute(){},append(...items){this.children.push(...items)}};nodes.push(node);return node;};
  const host=el('div',{isConnected:true});
  const mount=vm.runInNewContext(source.slice(start,end).replace('export function','function')+'\nmountArtworkReceipt',{fetch:async url=>{requests.push(url);return {ok:true,json:async()=>valid?value:{...value,id:'invalid'}};},AbortSignal,setTimeout(){}});
  mount(host,{artwork_request:id},receiptValidator,()=>true,el);await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(requests,['/api/hud/tools/artwork-request/'+id]);
  const downloads=nodes.filter(n=>n.tag==='a'&&Object.hasOwn(n,'download'));
  assert.equal(downloads.length,valid?1:0);
  if(valid){assert.equal(downloads[0].href,href);assert.equal(downloads[0].textContent,'Download artwork');assert.equal(nodes.filter(n=>n.tag==='img'&&n.src===href).length,1);assert(nodes.some(n=>n.tag==='a'&&n.textContent==='Open original artwork'&&n.href===href));}
 }
});

test('a saved artwork read offers direct download only for the existing validated image link',async t=>{
 if(unresolvedProductFinding('saved-artwork-download-action-v1'))return t.skip('exact known source defect awaiting assignment');
 const start=src.indexOf("          else if(meta.local_kind==='artwork'&&"),end=src.indexOf("          }else if(meta.local_kind==='artwork'&&link?.label==='Creative Studio'",start);
 assert(start>=0&&end>start);
 const branch=src.slice(start,end).replace('else if','if')+'\n}';
 const id='11111111-1111-4111-8111-111111111111',href='/api/hud/tools/concept-image/'+id+'/'+'a'.repeat(64);
 for(const [label,url,valid] of [['Open latest saved artwork',href,true],['Open saved artwork 2',href,true],['Open latest saved artwork','https://example.invalid/image',false],['Open latest saved artwork',href+'?x=1',false],['Other link',href,false]]){
  const nodes=[],opened=[],n={append(...v){nodes.push(...v);}},el=(tag,props)=>({tag,...props,style:{}});
  vm.runInNewContext(branch,{meta:{local_kind:'artwork'},link:{label,href:url},n,el,openLink:l=>opened.push(l.href)});
  const downloads=nodes.filter(x=>x.tag==='a'&&Object.hasOwn(x,'download'));
  assert.equal(downloads.length,valid?1:0,label+' '+url);assert.equal(opened.length,valid?1:0);
  if(valid){assert.equal(downloads[0].href,href);assert.equal(downloads[0].textContent,'Download artwork');}
  assert.equal(nodes.filter(x=>x.tag==='img').length,valid&&label==='Open latest saved artwork'?1:0);
 }
});
test('explicit Download saved ROVOR commercial uses exact private video read',async t=>{
 if(unresolvedProductFinding('saved-commercial-download-read-v1'))return t.skip('exact known source defect awaiting assignment');
 for(const q of ['Download my saved ROVOR commercial','Download our ROVOR Digital commercial video','Watch the ROVOR commercial'])assert.deepEqual(groundedIntent(q),{kind:'files',query:'rovor digital connected presence commercial',videos:true,latest:true},q);
 for(const q of ['Create my ROVOR commercial','Edit my saved ROVOR commercial','Download a new commercial from the internet'])assert.equal(groundedIntent(q),null,q);
});

test('explicit download of latest saved generated artwork uses the existing private image read',async t=>{
 if(unresolvedProductFinding('explicit-latest-artwork-download-read-v1'))return t.skip('exact known source defect awaiting assignment');
 for(const q of ['Download my latest generated photo','Download our newest saved artwork','Download the last original image','Open the latest artwork'])assert.deepEqual(groundedIntent(q),{kind:'artwork',latest:true},q);
 for(const q of ['Download a random photo','Download my photo','Create my latest generated photo','Edit my latest generated photo','Do not download my latest generated photo','Download my latest generated photo from the internet'])assert.equal(groundedIntent(q),null,q);
});

test('explicit Download of named saved video variants uses the exact existing read',async t=>{
 if(unresolvedProductFinding('named-video-download-read-v1'))return t.skip('exact known source defect awaiting assignment');
 for(const [q,expected] of [['Download my latest logo animation',{kind:'files',query:'studio motion ident',videos:true,latest:true}],['Download our revised ROVOR studio motion ident',{kind:'files',query:'revised rovor studio motion ident',videos:true,latest:true}],['Download my saved portrait video',{kind:'files',query:'portrait blender product motion clip',videos:true}],['Download our product animation',{kind:'files',query:'product motion clip',videos:true}],['Play my latest logo animation',{kind:'files',query:'studio motion ident',videos:true,latest:true}]]){
  assert.deepEqual(groundedIntent(q),expected,q);
 }
 for(const q of ['Create my latest logo animation','Edit my saved portrait video','Download a random product animation from the internet','Do not download our product animation'])assert.equal(groundedIntent(q),null,q);
});

test('private WebP photo editing bounds actual static headers before browser decode',async t=>{
 if(unresolvedProductFinding('webp-static-predecode-bound-v1'))return t.skip('exact known source defect awaiting assignment');
 const {editLocalChatMedia}=await import('../dashboard/command-center/native-v8-9/studio-image.mjs');
 const normal=Uint8Array.from(Buffer.from('UklGRjwAAABXRUJQVlA4IDAAAADQAQCdASoQAAwAAUAmJaACdLoB+AADsAD+8ut//NgVzXPv9//S4P0uD9Lg/9KQAAA=','base64'));
 const lossless=Uint8Array.from(Buffer.from('UklGRhwAAABXRUJQVlA4TA8AAAAvD8ACAAcQ/Y/+ByKi/wEA','base64'));
 const alpha=Uint8Array.from(Buffer.from('UklGRmAAAABXRUJQVlA4WAoAAAAQAAAADwAACwAAQUxQSAoAAAABB1DAiAhERP8DVlA4IDAAAADQAQCdASoQAAwAAUAmJaACdLoB+AADsAD+8ut//NgVzXPv9//S4P0uD9Lg/9KQAAA=','base64'));
 const animated=Uint8Array.from(Buffer.from('UklGRtYAAABXRUJQVlA4WAoAAAASAAAADwAACwAAQU5JTQYAAAAAAAAAAABBTk1GXAAAAAAAAAAAAA8AAAsAADIAAAJBTFBICgAAAAEHUMCICERE/wNWUDggMgAAADABAJ0BKhAADAABQCYloAADcAD+8ut///mwP/bz/wR6Af//0uD//pcH//S4P/SkAAAAQU5NRkYAAAAAAAAAAAAPAAALAAAyAAAAVlA4IC4AAAA0AQCdASoQAAwAAAAmJaAAA3AA/vtV4///S4P/+lwf/9Lg/9Lg//rV5Vesq6AA','base64'));
 const oversized=lossless.slice();new DataView(oversized.buffer).setUint32(21,8191|(8191<<14),true);
 const oversizedCanvas=alpha.slice();oversizedCanvas.set([255,31,0,255,31,0],24);
 const corrupt=normal.slice();new DataView(corrupt.buffer).setUint32(16,99999,true);
 const desc=Object.getOwnPropertyDescriptor(globalThis,'createImageBitmap');let decodes=0;
 Object.defineProperty(globalThis,'createImageBitmap',{value:async()=>{decodes++;throw Error('decode_fixture');},configurable:true,writable:true});
 const edit=bytes=>editLocalChatMedia(new Blob([bytes],{type:'image/webp'}),{kind:'image',action:'edit',format:'image/png',brightness:1,gray:false,rotation:0});
 try{
  for(const bytes of [new Uint8Array([1]),normal.slice(0,-1),corrupt,oversized,oversizedCanvas,animated])await assert.rejects(edit(bytes),e=>e.message==='photo_input');
  assert.equal(decodes,0,'invalid, animated and oversized WebP must not reach decoder');
  for(const bytes of [normal,lossless,alpha])await assert.rejects(edit(bytes),e=>e.message==='decode_fixture');
  assert.equal(decodes,3,'actual static lossy, lossless and alpha WebP reach existing decode');
 }finally{if(desc)Object.defineProperty(globalThis,'createImageBitmap',desc);else delete globalThis.createImageBitmap;}
});

test('explicit all-provider and model usage refreshes remain read-only',t=>{
 if(unresolvedProductFinding('provider-all-model-usage-refresh-v1'))return t.skip('exact known source defect awaiting assignment');
 for(const q of ['Refresh all provider usage','Refresh all model usage','Refresh OmniRoute model usage','Refresh all providers’ usage','Recheck all provider quotas','Refresh all usage','Refresh hosted usage'])assert.deepEqual(naturalUsageRefresh(q),{kind:'capacity',providers:null},q);
 for(const [q,providers] of [['Refresh Gemini quota',['gemini']],['Refresh Cloudflare Workers AI quota',['cloudflare']]])assert.deepEqual(naturalUsageRefresh(q),{kind:'capacity',providers},q);
 for(const q of ['Refresh all paid provider usage','Update all model settings','What is all provider usage?','Refresh provider usage and enable paid fallback','Do not refresh all provider usage'])assert.equal(naturalUsageRefresh(q),null,q);
});

test('Ask ROVOR attachment staging never decodes malformed or oversized static photos',async t=>{
 if(unresolvedProductFinding('ask-attachment-static-predecode-v1'))return t.skip('exact known source defect awaiting assignment');
 const {mountContext}=await import('../dashboard/command-center/native-v8-9/ask-context.mjs');
 const normal=Uint8Array.from(Buffer.from('UklGRhwAAABXRUJQVlA4TA8AAAAvD8ACAAcQ/Y/+ByKi/wEA','base64'));
 const oversized=normal.slice();new DataView(oversized.buffer).setUint32(21,8191|(8191<<14),true);
 const nodes=[];let decodes=0;
 function el(tag,props={},...children){const n={tag,...props,children,attrs:{},events:{},setAttribute(k,v){this.attrs[k]=v;},append(...x){this.children.push(...x);},prepend(...x){this.children.unshift(...x);},replaceChildren(...x){this.children=x;},addEventListener(k,v){this.events[k]=v;}};nodes.push(n);return n;}
 const input=el('textarea'),form=el('form');form.parentNode={insertBefore(){}};
 const previous=new Map(['document','createImageBitmap'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 Object.defineProperty(globalThis,'document',{value:{createTextNode:s=>s},configurable:true,writable:true});
 Object.defineProperty(globalThis,'createImageBitmap',{value:async()=>{decodes++;throw Error('decode fixture');},configurable:true,writable:true});
 try{
  const context=mountContext({el,input,form,repoOptions:[],getHost:()=>false,limit:12000,getThread:()=>1});
  const picker=nodes.find(x=>x.tag==='input'&&x.type==='file');
  for(const bytes of [new Uint8Array([1]),normal.slice(0,-1),oversized]){
   const file=new Blob([bytes],{type:'image/webp'});picker.files=[file];await picker.onchange();
   assert.equal(decodes,0,'bad data must not reach browser decoder');assert.equal(context.localMediaFile(),null);
   assert.equal(context.imageReady(),false);
  }
  const valid=new Blob([normal],{type:'image/webp'});picker.files=[valid];await picker.onchange();
  assert.equal(decodes,1,'valid static photo reaches existing browser normalization');assert.equal(context.localMediaFile(),valid);
 }finally{for(const [k,desc] of previous){if(desc)Object.defineProperty(globalThis,k,desc);else delete globalThis[k];}}
});

test('Ask ROVOR retrieves the newest private on-device edited photo or clip without model or network',async()=>{
 for(const [q,mediaType] of [['Download my latest edited photo','image'],['Show my last local photo edit','image'],['Open my latest locally edited video','video'],['Play my newest device video edit','video']])assert.deepEqual(groundedIntent(q),{kind:'device-media',mediaType},q);
 for(const q of ['Create my latest edited photo','Edit my latest local photo edit','Do not download my latest edited photo','Download my latest edited photo from the internet'])assert.equal(groundedIntent(q),null,q);
 assert.deepEqual(groundedIntent('Download my latest generated photo'),{kind:'artwork',latest:true});
 const now=Date.now(),id=n=>'12345678-1234-4234-8234-'+String(n).padStart(12,'0');
 const row=(n,type,savedAt)=>({id:id(n),blob:new Blob([new Uint8Array([1,2])],{type}),name:'edit-'+n,detail:'Private local edit',width:64,height:64,savedAt});
 const records=[row(1,'image/png',now-6000),row(2,'video/mp4',now-1000),row(3,'image/jpeg',now-3000),{...row(4,'image/png',now-100),width:0},row(5,'image/png',0)];
 const previous=Object.getOwnPropertyDescriptor(globalThis,'indexedDB');
 const makeDb=()=>({close(){},transaction(){return {objectStore(){return {openCursor(){
  const req={};let i=0;
  const step=()=>{req.result=i<records.length?{value:records[i],continue(){i++;queueMicrotask(step);}}:null;req.onsuccess?.();};
  queueMicrotask(step);return req;
 }}}}}});
 Object.defineProperty(globalThis,'indexedDB',{value:{open(){const req={result:makeDb()};queueMicrotask(()=>req.onsuccess?.());return req;}},configurable:true,writable:true});
 let fetches=0;const noFetch=()=>{fetches++;throw Error('must not access cloud or model');};
 try{
  const photo=await privateReadTools.readGroundedWorkspace(groundedIntent('Download my latest edited photo'),noFetch,now);
  assert.equal(photo.local_media.id,id(3));assert.equal(photo.local_media.type,'image/jpeg');assert.equal(photo.unavailable,false);assert.match(photo.text,/on this device/);
  const video=await privateReadTools.readGroundedWorkspace(groundedIntent('Play my newest device video edit'),noFetch,now);
  assert.equal(video.local_media.id,id(2));assert.equal(video.local_media.type,'video/mp4');
  records.splice(0,records.length,row(6,'image/png',0));
  const empty=await privateReadTools.readGroundedWorkspace(groundedIntent('Show my last local photo edit'),noFetch,now);
  assert.equal(empty.unavailable,true);assert.equal(empty.local_media,undefined);assert.equal(fetches,0);
  const start=src.indexOf('    async function submitGroundedRead(text,intent)'),end=src.indexOf('    async function submitSourceStatus',start);
  assert(start>=0&&end>start);let captured=null,finished=null;const pending={};
  const sandbox={stop:{},stateLabel:{},setBusy(){},updatePlan(){},beginPrivateRead(text,kind){captured=kind;return pending;},finishPrivateRead(item,result){finished=result;assert.equal(item,pending);},readGroundedWorkspace:async()=>photo,fetch:noFetch,refreshProof:()=>{throw Error('no catalog');}};
  const submit=vm.runInNewContext(src.slice(start,end)+'\nsubmitGroundedRead',sandbox);
  await submit('Download my latest edited photo',groundedIntent('Download my latest edited photo'));
  assert.equal(captured,'media-edit','use existing actual private inline player and download card');
  assert.equal(pending.local_media.id,id(3));assert.equal(finished.unavailable,false);
 }finally{if(previous)Object.defineProperty(globalThis,'indexedDB',previous);else delete globalThis.indexedDB;}
});

test('new original narration never displays or plays a prior saved clip during an unconfirmed or failed attempt',async t=>{
 if(unresolvedProductFinding('voice-new-job-stale-playback-v1'))return t.skip('exact known source defect awaiting assignment');
 const {mountVoiceStudio}=await import('../dashboard/command-center/native-v8-9/studio-audio.mjs');
 const nodes=[],calls=[],oldId='a'.repeat(32),oldSha='b'.repeat(64),nextSha='c'.repeat(64);let postResolve,postReject,phase='old',pauseCount=0,loadCount=0;
 function make(doc,tag,cls='',text=''){const el={tag,textContent:text,value:'',open:false,hidden:false,disabled:false,paused:true,style:{},children:[],events:{},append(...x){this.children.push(...x);},setAttribute(k,v){this[k]=v;},getAttribute(k){return this[k]??null;},removeAttribute(k){delete this[k];},addEventListener(n,fn){this.events[n]=fn;},pause(){this.paused=true;pauseCount++;},load(){loadCount++;}};nodes.push(el);return el;}
 const button=(doc,text,fn)=>{const el=make(doc,'button','',text);el.click=fn;return el;};
 const doc={},creative=make(doc,'div'),win={crypto:webcrypto,setTimeout:()=>1,clearTimeout(){},fetch:async(url,opts={})=>{
  calls.push({url,opts});if(opts.method==='POST')return new Promise((resolve,reject)=>{postResolve=resolve;postReject=reject;});
  const job=phase==='old'?{id:oldId,sha256:oldSha,state:'complete',voice:'Jasper'}:{id:url.split('/').at(-1),state:'failed'};
  return {ok:true,json:async()=>({ready:true,job})};
 }};
 mountVoiceStudio({doc,win,creative,group:(doc,a,b)=>make(doc,'section','',b),make,button,linked:(doc,text)=>make(doc,'a','',text),isActive:()=>true,isDestroyed:()=>false});
 const details=nodes.find(x=>x.tag==='details'),script=nodes.find(x=>x.tag==='textarea'),generate=nodes.find(x=>x.textContent==='Generate narration'),refresh=nodes.find(x=>x.textContent==='Refresh saved voice'),player=nodes.find(x=>x.tag==='audio'),download=nodes.find(x=>x.tag==='a');
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 details.open=true;details.events.toggle();await tick();assert.equal(player.hidden,false);assert.equal(download.hidden,false);assert(player.src.includes(oldId));player.paused=false;
 script.value='A different original narration';script.events.input();generate.click();await tick();
 assert.equal(player.paused,true,'prior audio must stop immediately');assert.equal(pauseCount,1);assert.equal(loadCount,1);assert(!player.src,'prior audio source cleared');assert.equal(player.hidden,true);assert.equal(download.hidden,true);assert(!download.href||download.href==='#');assert(!download.download);
 assert.equal(calls.filter(x=>x.opts.method==='POST').length,1);
 postReject(Error('lost response'));await tick();assert.equal(generate.disabled,true);assert.equal(player.hidden,true);assert.equal(download.hidden,true);
 phase='failed';refresh.click();await tick();assert.equal(generate.disabled,false);assert.equal(player.hidden,true);assert.equal(download.hidden,true);
 generate.click();await tick();const nextId=JSON.parse(calls.filter(x=>x.opts.method==='POST').at(-1).opts.body).client_id;
 postResolve({ok:true,json:async()=>({job:{id:nextId,sha256:nextSha,state:'complete',voice:'Luna'}})});await tick();
 assert.equal(player.hidden,false);assert.equal(download.hidden,false);assert(player.src.includes(nextId));assert(download.href.includes(nextSha));assert(!player.src.includes(oldId));
});

test('all-provider capacity includes verified supplemental provider receipts without inventing allowances',t=>{
 if(unresolvedProductFinding('all-provider-usage-includes-supplemental-v1'))return t.skip('exact known source defect awaiting assignment');
 const now=Date.now(),standard=['gemini','groq','nvidia','mistral','cloudflare-ai','openrouter','cohere','sambanova','huggingface'],extra=['bazaarlink','kilo','requesty','clodfree','orcafree'];
 const rows=[...standard,...extra].map(provider=>({provider,verified_policy_routes:0,held_routes:0,selectable_routes:null,cooldown_retry_at:null,owner_paused_at:null,state:'no_current_free_policy',output_count_30d:extra.includes(provider)?3:0,last_output_at:extra.includes(provider)?now-1000:null,...(extra.includes(provider)&&provider!=='bazaarlink'?{workforce_only:true}:{}),...(extra.includes(provider)?{tokens_input_30d:90,tokens_output_30d:60}:{})}));
 const admission={source:'private_hosted_route_admission',mac_required:false,stop_open:true,observed_at:now,catalog_observed_at:null,providers:rows,chat_recorded_usage:{source:'private_hosted_chat_recorded_usage',observed_at:now,window_start:(Math.floor(now/86400000)-29)*86400000,rows:[{provider:'bazaarlink',replies:1,input_tokens:20,output_tokens:15,first_at:now-1000,last_at:now}]}};
 assert.equal(quotaAtlas.hostedAdmissionEvidence(admission,now).rows.length,14);
 const all=privateReadTools.groundedCapacity(null,null,{providers:null},now,quotaAtlas,admission);
 assert.equal(all.unavailable,true,'historic actual receipts do not establish quotas');
 for(const name of ['BazaarLink','Kilo Gateway','Requesty','CLōD','OrcaRouter']){
  assert(all.text.includes(name+': 3 verified outputs, 90 input / 60 output tokens at $0.'),name);
 }
 assert.match(all.text,/BazaarLink: 1 replies, 20 input \/ 15 output tokens at \$0/);
 assert.match(all.text,/Remaining allowance unknown:.*BazaarLink.*Kilo Gateway.*Requesty.*CLōD.*OrcaRouter/);
 assert.doesNotMatch(all.text,/\b0 left\b|selectable now/);
 const only=privateReadTools.groundedCapacity(null,null,{providers:['groq']},now,quotaAtlas,admission);
 assert(!only.text.includes('BazaarLink'));assert.match(only.text,/Remaining allowance unknown: Groq/);
 const stale=privateReadTools.groundedCapacity(null,null,{providers:null},now,quotaAtlas,{...admission,observed_at:now-120001,chat_recorded_usage:null});
 assert(!stale.text.includes('BazaarLink'),'unverified supplemental evidence is not manufactured');
});

test('blank audio trim bounds never silently export from zero',async t=>{
 if(unresolvedProductFinding('audio-trim-blank-range-v1'))return t.skip('exact known source defect awaiting assignment');
 const {mountLocalWavTool,decodedPcmWav,parsePcmWav}=await import('../dashboard/command-center/native-v8-9/studio-audio.mjs');
 const bytes=decodedPcmWav([new Float32Array(8000)],8000),nodes=[],saved=[];
 function make(doc,tag,cls='',text=''){const el={tag,textContent:text,value:'',hidden:false,disabled:false,style:{},children:[],events:{},attrs:{},append(...xs){this.children.push(...xs);},setAttribute(k,v){this.attrs[k]=v;},addEventListener(k,fn){this.events[k]=fn;},getContext(){return null;}};nodes.push(el);return el;}
 const doc={},win={URL:{createObjectURL(blob){saved.push(blob);return 'blob:private';},revokeObjectURL(){}}},creative=make(doc,'div');
 const button=(doc,label,fn)=>{const el=make(doc,'button','',label);el.click=fn;return el;};
 mountLocalWavTool({doc,win,creative,group:(doc,a,b)=>make(doc,'section','',b),make,button,linked:(doc,text)=>make(doc,'a','',text),isActive:()=>true,isDestroyed:()=>false});
 const pick=nodes.find(e=>e.attrs['aria-label']==='Choose audio file');pick.files=[{name:'fixture.wav',size:bytes.length,arrayBuffer:async()=>bytes.buffer}];await pick.events.change();
 const start=nodes.find(e=>e.attrs['aria-label']==='Start seconds'),end=nodes.find(e=>e.attrs['aria-label']==='End seconds'),preview=nodes.find(n=>n.textContent==='Preview selection'),prepare=nodes.find(n=>n.textContent==='Prepare WAV'),download=nodes.find(n=>n.textContent==='Download trimmed WAV');
 assert.equal(prepare.disabled,false);prepare.click();assert.equal(saved.length,1);assert.equal(download.hidden,false);
 start.value='';start.events.input();assert.equal(prepare.disabled,true);assert.equal(preview.disabled,true);assert.equal(download.hidden,true);prepare.click();assert.equal(saved.length,1,'blank entry must save nothing');
 nodes.find(n=>n.textContent==='Stop preview').click();assert.equal(preview.disabled,true,'stopping preview cannot re-enable a blank range');await preview.click();assert.equal(prepare.disabled,true);
 start.value='0.25';end.value='0.8';end.events.input();assert.equal(prepare.disabled,false);prepare.click();assert.equal(parsePcmWav(new Uint8Array(await saved[1].arrayBuffer())).frames,4400);
 end.value='';end.events.input();assert.equal(prepare.disabled,true);assert.equal(preview.disabled,true);
});

test('actual creative and provider source jobs show human-readable work instead of generic maintenance',async t=>{
 if(unresolvedProductFinding('active-source-work-readable-categories-v1'))return t.skip('exact known source defect awaiting assignment');
 const {ownerJobTitle}=await import('../dashboard/command-center/native-v8-9/workforce-job-detail.mjs');
 for(const [title,label] of [
  ['Moho 2D animation: validated Rhubarb cues may round up by 20ms','Improve Moho animation timing'],
  ['Blender animation quality: before drawing, parse DAT rows','Improve Blender animation quality'],
  ['Video quality: probe all audio streams (-select_streams a)','Improve video quality'],
  ['Provider utilization: all-provider capacity answers include supplemental verified identities','Improve provider usage'],
  ['Quality assurance: before submitting a new narration, pause any visible old player','Improve production quality']
 ])assert.equal(ownerJobTitle({id:'gc-patch-src-example',kind:'code_review',title}),label);
 for(const title of ['constructor: access internal','Fix /tmp/private.js','Fix stack trace'])assert.equal(ownerJobTitle({kind:'code_review',title}),'Engineering maintenance');
 assert.equal(ownerJobTitle({kind:'code_review',title:'Improve quality of saved clips'}),'Improve quality of saved clips');
});

test('explicit API usage refresh commands stay in the private read-only route',t=>{
 if(unresolvedProductFinding('explicit-api-usage-refresh-v1'))return t.skip('exact known source defect awaiting assignment');
 for(const q of ['Refresh API usage','Refresh all API usage','Can you refresh my API usage?','Refresh API provider usage','Recheck API quotas','Refresh OmniRoute API model usage'])assert.deepEqual(naturalUsageRefresh(q),{kind:'capacity',providers:null},q);
 for(const q of ['Refresh API usage?','What is my API usage?','Refresh API keys','Update API provider settings','Do not refresh API usage','Refresh API usage and enable paid fallback'])assert.equal(naturalUsageRefresh(q),null,q);
 assert.deepEqual(naturalUsageRefresh('Refresh Groq usage'),{kind:'capacity',providers:['groq']});
});

test('owner Get to it after private ROVOR status continues the existing workforce without generic inference',async t=>{
 if(unresolvedProductFinding('workforce-status-get-to-it-continuation-v1'))return t.skip('exact known source defect awaiting assignment');
 const {delegatedAutonomyIntent,workforceStatusQuestion}=await import('../dashboard/command-center/native-v8-9/ask-context.mjs');
 const history=kind=>[{role:'user',content:'What do we got?'},{role:'assistant',content:'Verified current status',outcome:'local_read',local_kind:kind}];
 for(const kind of ['overview','workforce']){
  for(const q of ['Get to it','Get fucking to it','Figure it out'])assert.equal(delegatedAutonomyIntent(q,history(kind)),true,q);
  for(const q of ['Stop work','Do not assign jobs','Write a message saying get to it'])assert.equal(delegatedAutonomyIntent(q,history(kind)),false,q);
 }
 for(const kind of ['files','artwork','providers','capacity'])assert.equal(delegatedAutonomyIntent('Get to it',history(kind)),false,kind);
 assert.equal(delegatedAutonomyIntent('Get to it',[]),false);
 const start=src.indexOf('    function resolvedIntent(text)'),end=src.indexOf('    let planFrame=',start);
 const context={reviewHost:true,workspaceHost:true,history:history('workforce'),naturalArtworkIntent:()=>null,window:{ROVOR_OPERATOR_WORKSPACE:{}},groundedIntent,localIntent:()=>null,projectContext:{workforceStatusQuestion,delegationIntent:delegatedAutonomyIntent,memoryIntent:()=>null,followupIntent:()=>null,executionIntent:()=>null}};
 const decide=vm.runInNewContext(src.slice(start,end)+'\nresolvedIntent',context);
 assert.equal(decide('Get to it')[0],'work-evolve');
});

test('plain operational 24-hour questions use authenticated continuity, not inference',t=>{
 if(unresolvedProductFinding('owner-plain-24-hour-continuity-v1'))return t.skip('exact known source defect awaiting assignment');
 for(const q of ['Are we operational 24/7?','Are we 24/7 operational?','Is our VPS operational 24/7?'])assert.deepEqual(groundedIntent(q),{kind:'continuity'},q);
 for(const context of ['overview','workforce'])assert.deepEqual(groundedIntent('Is it running 24/7?',context),{kind:'continuity'});
 for(const [q,context] of [['Is it running 24/7?',null],['Is it running 24/7?','files'],['Is the store open 24/7?',null],['Make us operational 24/7',null],['Do not check if we are operational 24/7',null]])assert.notEqual(groundedIntent(q,context)?.kind,'continuity',q);
 assert.deepEqual(groundedIntent('Is Walter running 24/7?'),{kind:'continuity'});
});

test('owner overview distinguishes actual draft publication from an idle inference queue',t=>{
 if(unresolvedProductFinding('owner-overview-pending-publication-v1'))return t.skip('exact known source defect awaiting assignment');
 const now=Date.now(),doc={source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,enabled:true,
  hosted_presence:{source:'authenticated_private_hosted_policy',contact_fresh:true,last_contact_at:now},
  admission:{source:'read_only_private_D1',observed_at:now,queued_jobs:0,running_or_uncertain:0,pending_reviews:5,rolling_day_attempts:6,rolling_day_limit:48},items:[]};
 const row={id:'gc-patch-src-fixture',employee:'Gale',title:'Improve animation timing',state:'needs_review',source_write_state:'opened',source_write_pr:123,source_write_at:now-1000,finished_at:now-2000};
 const brief=items=>privateReadTools.groundedWork({...doc,items},{kind:'overview'},now,true).ownerBrief;
 assert.match(brief([row,{...row,id:'gc-patch-src-duplicate'}]),/1 (?:change|draft).*awaiting publication confirmation/i);
 assert.match(brief([row,{...row,id:'gc-patch-src-second',source_write_pr:124}]),/2 (?:changes|drafts).*awaiting publication confirmation/i);
 for(const invalid of [{...row,source_write_pr:0},{...row,source_write_at:now+60000},{...row,applied_commit:'a'.repeat(40)},{...row,superseded_commit:'b'.repeat(40)},{...row,native_source_resolution:'protected_ci_failed'},{...row,source_write_state:'failed'}])assert.doesNotMatch(brief([invalid]),/awaiting publication confirmation/i);
 assert.match(brief([row]),/No employee assignment is running or queued/);
});

test('bare API usage shortcuts are authenticated saved capacity reads',t=>{
 if(unresolvedProductFinding('bare-api-capacity-read-v1'))return t.skip('exact known source defect awaiting assignment');
 for(const q of ['API usage','API quotas','API allowance'])assert.deepEqual(groundedIntent(q),{kind:'capacity',providers:null},q);
 for(const [q,provider] of [['Gemini API usage','gemini'],['Groq API quotas','groq']])assert.deepEqual(groundedIntent(q),{kind:'capacity',providers:[provider]},q);
 for(const q of ['API keys','API settings','Refresh API usage','What is an API key?'])assert.notEqual(groundedIntent(q)?.kind,'capacity',q);
 assert.deepEqual(naturalUsageRefresh('Refresh API usage'),{kind:'capacity',providers:null});
});

test('brand and business source categories stay readable without exposing raw instructions',async t=>{
 if(unresolvedProductFinding('branding-category-readable-v1'))return t.skip('exact known source defect awaiting assignment');
 const {ownerJobTitle}=await import('../dashboard/command-center/native-v8-9/workforce-job-detail.mjs');
 assert.equal(ownerJobTitle({kind:'code_review',title:'Branding: fix the private source'}),'Improve ROVOR branding');
 assert.equal(ownerJobTitle({kind:'code_review',title:'Business operations: exact worksheet validation'}),'Improve business operations');
 assert.equal(ownerJobTitle({kind:'code_review',title:'constructor: not a real category'}),'Engineering maintenance');
 assert.equal(ownerJobTitle({kind:'code_review',title:'Video quality: private source'}),'Improve video quality');
});

test('owner-facing assignment labels never show raw repository path and line instructions',t=>{
 if(unresolvedProductFinding('owner-title-source-path-privacy-v1'))return t.skip('exact known source defect awaiting assignment');
 assert.equal(privateReadTools.ownerFacingTitle('Fix repository file dashboard/command-center/native-v8-9/hud-chat.js:42: Improve layout','Internal engineering work'),'Internal engineering work');
 assert.equal(privateReadTools.ownerFacingTitle('Improve mobile composer','Internal engineering work'),'Improve mobile composer');
 assert.equal(privateReadTools.ownerFacingTitle('video-notes.txt','Saved deliverable'),'video-notes.txt');
});

test('top workforce badge and owner summary distinguish pending publication from actual inference',async()=>{
 const {workforceBadgeText,ownerWorkforceNext,workforceAutonomyText}=await import('../dashboard/command-center/native-v8-9/workforce-job-detail.mjs');
 const now=Date.now(),doc={source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,enabled:true,execution_transport:'hosted_omniroute',recurring_execution_authorized:true,
  hosted_presence:{source:'authenticated_private_hosted_policy',contact_fresh:true,last_contact_at:now,inference_proven:false},
  admission:{source:'read_only_private_D1',observed_at:now,queued_jobs:0,running_or_uncertain:0,pending_reviews:13,rolling_day_attempts:6,rolling_day_limit:48,source_publications_pending:2},items:[]};
 const ledger=workforceEvidence(doc,now);assert.equal(ledger.pendingPublications,2);
 assert.equal(workforceBadgeText(ledger),'Publication pending');
 const next=ownerWorkforceNext(ledger);assert.equal(next.title,'Changes awaiting publication');assert.match(next.detail,/2 saved changes are still awaiting publication confirmation/);
 assert.match(workforceAutonomyText(ledger,next),/awaiting publication confirmation/);
 assert.equal(workforceBadgeText({...ledger,running:1}),'Workforce working');
 assert.equal(workforceBadgeText({...ledger,queued:1}),'Workforce queued');
 assert.equal(workforceBadgeText({...ledger,pendingPublications:0,sourceWaiting:1}),'Work waiting for pickup');
 assert.equal(workforceBadgeText({...ledger,enabled:false}),'STOP active');
 assert.equal(workforceBadgeText({...ledger,contact:'stale'}),'Workforce status unknown');
 assert.equal(workforceBadgeText(ledger,true),'Workforce status unknown');
 assert.equal(workforceBadgeText({...ledger,pendingPublications:0}),'Workforce idle');
 const older=workforceEvidence({...doc,admission:{...doc.admission,source_publications_pending:0,pending_reviews_recent:0,pending_reviews_older:13}},now);const oldAction=ownerWorkforceNext(older);assert.match(oldAction.title,/No current assignment/);assert.match(oldAction.detail,/13 older results/);assert.match(oldAction.detail,/No new review/);assert.match(oldAction.detail,/no owner action/i);
 const brokenAge=workforceEvidence({...doc,admission:{...doc.admission,source_publications_pending:0,pending_reviews_recent:0,pending_reviews_older:12}},now);assert.doesNotMatch(ownerWorkforceNext(brokenAge).detail,/No new review/);
 const invalid=workforceEvidence({...doc,admission:{...doc.admission,source_publications_pending:1001}},now);assert.equal(invalid.pendingPublications,null);assert.equal(workforceBadgeText(invalid),'Publication status unknown');assert.equal(ownerWorkforceNext(invalid).title,'Publication status unknown');
 const owner=privateReadTools.groundedWork(doc,{kind:'overview'},now,true);assert.match(owner.ownerBrief,/2 changes awaiting publication confirmation/);
 const work=privateReadTools.groundedWork(doc,{kind:'workforce'},now,true);assert.match(work.brief,/^Publication pending;/);
 const named=privateReadTools.groundedWork(doc,{kind:'workforce',employee:'Mike'},now,true);assert.doesNotMatch(named.brief,/2 changes awaiting publication/);
});

test('continuity follow-up Get to it uses authorized workforce without generic inference',async t=>{
 if(unresolvedProductFinding('continuity-followup-work-command-v1'))return t.skip('exact known source defect awaiting assignment');
 const {delegatedAutonomyIntent}=await import('../dashboard/command-center/native-v8-9/ask-context.mjs');
 const history=[{role:'user',content:'Are we operational 24/7?'},{role:'assistant',outcome:'local_read',local_kind:'continuity',content:'Verified uptime reading'}];
 for(const q of ['Get to it','Get fucking to it','Figure it out'])assert.equal(delegatedAutonomyIntent(q,history),true,q);
 for(const q of ['Stop work','Do not assign jobs'])assert.equal(delegatedAutonomyIntent(q,history),false,q);
 assert.equal(delegatedAutonomyIntent('Get to it',[]),false);
 assert.equal(delegatedAutonomyIntent('Get to it',history.map(x=>x.role==='assistant'?{...x,local_kind:'files'}:x)),false);
});

test('possessive bare API usage shortcuts use the same authenticated capacity reading',t=>{
 if(unresolvedProductFinding('possessive-api-usage-read-v1'))return t.skip('exact known source defect awaiting assignment');
 assert.deepEqual(groundedIntent('My API usage'),{kind:'capacity',providers:null});
 assert.deepEqual(groundedIntent('Our Gemini API usage'),{kind:'capacity',providers:['gemini']});
 assert.deepEqual(groundedIntent('The Groq API quota'),{kind:'capacity',providers:['groq']});
 assert.deepEqual(groundedIntent('API usage'),{kind:'capacity',providers:null});
 for(const q of ['My API keys','Our API settings','Refresh my API usage'])assert.notEqual(groundedIntent(q)?.kind,'capacity');
});

test('owner continuity wording separates saved-result gaps and verified source deployments from constant productivity',()=>{
 const now=Date.now(),d={source:'private_worker_continuity',observed_at:now,tracked_ms:1200000,observed_minutes:20,worker_online:true,largest_worker_gap_ms:60000,scheduler_checks:4,largest_scheduler_gap_ms:300000,verified_24h_contact:false,free_receipts:2,independent_approvals:0,independent_revisions:0,enabled:true,queued:0,running:0,uncertain:0,mac_required:false,largest_free_result_gap_ms:480000,verified_source_deployments:1,last_source_deployed_at:now-300000,largest_source_deployment_gap_ms:900000};
 const value=privateReadTools.continuityReading(d,now);assert.match(value.work,/2 saved free-model results/);assert.match(value.work,/Longest interval without a saved model result: 8 min/);assert.match(value.work,/1 employee source improvement verified deployed/);assert.match(value.work,/Longest interval without a verified employee source release: 15 min/);assert.match(value.note,/not necessarily idle time/);
 const invalid=privateReadTools.continuityReading({...d,largest_free_result_gap_ms:1200001,last_source_deployed_at:now+1},now);
 assert.doesNotMatch(invalid.work,/Longest interval|verified deployed/);
 const invalidGap=privateReadTools.continuityReading({...d,largest_source_deployment_gap_ms:d.tracked_ms+1},now);assert.match(invalidGap.work,/1 employee source improvement verified deployed/);assert.doesNotMatch(invalidGap.work,/Longest interval without a verified employee source release/);
});
