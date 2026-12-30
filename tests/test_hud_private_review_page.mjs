import './test_workforce_admission_guidance.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {handle} from '../integrations/hud-cloud/worker.mjs';
import {verifyPrivateReviewPage} from '../integrations/hud-cloud/verify-private-review-page.mjs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const html=read('dashboard/command-center/native-v8-9/workforce-review.html');
const pageJS=read('dashboard/command-center/native-v8-9/workforce-review.js');
const chat=read('dashboard/command-center/native-v8-9/hud-chat.js');
const origin='https://rovor-hud-telemetry.rovordigital.workers.dev';
const token='r'.repeat(40),writer='w'.repeat(40);
const req=(path,headers={})=>new Request(origin+path,{headers});
function mockEnv(){
 const requests=[];
 const env={DB:{},HUD_READER_TOKEN:token,HUD_WRITER_TOKEN:writer,
  ASSETS:{async fetch(request){
   requests.push(new URL(request.url).pathname);
   const path=new URL(request.url).pathname;
   if(path==='/workforce-review')
    return new Response(html,{status:200,headers:{'Content-Type':'text/html; charset=utf-8'}});
   if(path==='/workforce-review.js')
    return new Response(pageJS,{status:200,headers:{'Content-Type':'application/javascript'}});
   throw Error('unexpected_private_asset');
  }}
 };
 return {requests,env};
}

test('Gus review desk is private, anonymous deep links redirect to same-origin sign in',async()=>{
 const {env,requests}=mockEnv();
 const res=await handle(req('/workforce-review.html'),env);
 assert.equal(res.status,303);
 assert.equal(res.headers.get('location'),origin+'/login?next=%2Fworkforce-review.html');
 assert.deepEqual(requests,[],'anonymous request cannot fetch private asset');
 const script=await handle(req('/workforce-review.js'),env);
 assert.equal(script.status,401);
 assert.deepEqual(requests,[]);
 const login=await handle(req('/login?next=%2Fworkforce-review.html'),env);
 const markup=await login.text();
 assert.equal(login.status,200);
 assert.match(markup,/const allowed=\[[^\]]*'\/workforce-review\.html'/);
 assert.match(markup,/location\.replace\(allowed\.includes\(next\)\?next:/);
 assert.match(markup,/location\.replace\(allowed\.includes\(next\)\?next:'\/'\+workspace\)/);
});

test('Authenticated private reader cookie serves standalone review, with no injected chat code',async()=>{
 const {env,requests}=mockEnv();
 const fromCookie=await handle(req('/workforce-review.html',{
  Cookie:'rovor_hud_reader='+encodeURIComponent(token)}),env);
 assert.equal(fromCookie.status,200);
 assert.equal(fromCookie.headers.get('cache-control'),'no-store');
 assert.equal(fromCookie.headers.get('x-frame-options'),'DENY');
 assert.match(fromCookie.headers.get('content-security-policy'),/script-src 'self'/);
 const rendered=await fromCookie.text();
 assert.equal(rendered,html);
 assert.doesNotMatch(rendered,/ROVOR_START_OMNIROUTE|CLOUD_START|GEMINI_API_KEY|HUD_READER_TOKEN/);
 const authenticatedScript=await handle(req('/workforce-review.js',{
  Authorization:'Bearer '+token}),env);
 assert.equal(authenticatedScript.status,200);
 assert.equal(await authenticatedScript.text(),pageJS);
 assert.deepEqual(requests,['/workforce-review','/workforce-review.js']);
});

test('Private review JS verifies exact output SHA-256 before immutable user PASS or FAIL',()=>{
 assert.match(html,/<script type="module" src="\/workforce-review\.js"><\/script>/);
 assert.match(html,/name="robots" content="noindex,nofollow,noarchive"/);
 assert.match(pageJS,/crypto\.subtle\.digest\('SHA-256'/);
 assert.match(pageJS,/hash!==entry\.output_sha256/);
 assert.match(pageJS,/Confirm '\+human\+' decision'/);
 assert.match(pageJS,/body:\{job_id:entry\.id,verdict,output_sha256:hash\}/);
 assert.match(pageJS,/saved\.output_sha256!==hash/);
 assert.match(pageJS,/check\.human_review!==verdict\|\|check\.output_sha256!==hash/);
 assert.match(pageJS,/stop\.textContent=data\.enabled\?'ENABLED':'STOPPED'/);
 assert.doesNotMatch(pageJS,/\.innerHTML\s*=|\beval\(|\/api\/hud\/workforce\/(tick|intake|control)/);
});

test('Existing Ask ROVOR shows result navigation on the authenticated production host, no internal review obligation',()=>{
 assert.match(chat,/className:'rvc-review-link',href:'\/#workspace=files'/);
 assert.match(chat,/\['rovor-hud-telemetry\.rovordigital\.workers\.dev','employees\.rovordigital\.com'\]\.includes\(window\.location\.hostname\)/);
 assert.doesNotMatch(chat,/const count=data\.admission\?\.pending_reviews/);
 assert.match(chat,/reviewLink.textContent='OPEN RESULTS'/);
 assert.match(chat,/if\(open\)\{load\(\);refreshProviderInventory\(\);void refreshReviewShortcut\(\);/);
});

test('Post-deploy verifier refuses stale review assets and proves anonymous auth denial',async()=>{
 const headers={ContentType:'text/html'};
 const send=async(url,options)=>{
  const path=new URL(url).pathname;
  const auth=!!options.headers.Authorization;
  if(path==='/workforce-review.html'&&!auth)
   return new Response(null,{status:303,headers:{
    Location:origin+'/login?next=%2Fworkforce-review.html'}});
  if(path==='/workforce-review.js'&&!auth)
   return Response.json({error:'unauthorized'},{status:401});
  if(path==='/workforce-review.html')
   return new Response(html,{status:200,headers:{
    'Cache-Control':'no-store',
    'Content-Security-Policy':"default-src 'none'; script-src 'self'"
   }});
  if(path==='/workforce-review.js')
   return new Response(pageJS,{status:200,headers:{'Content-Type':'application/javascript'}});
  throw Error('unsupported_test_path');
 };
 const proof=await verifyPrivateReviewPage({origin,readerToken:token,
  send,expectedHtml:html,expectedScript:pageJS});
 assert.deepEqual(proof,{private_auth_verified:true,
  anonymous_review_denied:true,deployed_html_matches_checkout:true,
  deployed_review_logic_matches_checkout:true,model_calls:0,review_decisions:0});
 await assert.rejects(()=>verifyPrivateReviewPage({
  origin,readerToken:token,send,expectedHtml:html+' stale',expectedScript:pageJS,attempts:1}),
  /review_page_source_mismatch/);
 await assert.rejects(()=>verifyPrivateReviewPage({
  origin,readerToken:token,send,expectedHtml:html,expectedScript:pageJS+' stale',attempts:1}),
  /review_script_source_mismatch/);
 await assert.rejects(()=>verifyPrivateReviewPage({
  origin,readerToken:'wrong',send,expectedHtml:html,expectedScript:pageJS}),
  /private_review_deploy_credentials_invalid/);
});

test('review release retries only stale authenticated source and rechecks anonymous denial',async()=>{
 let tries=0,anonymous=0,waits=0,expose=false;
 const send=async(url,options)=>{
  const p=new URL(url).pathname,auth=!!options.headers.Authorization;
  if(!auth){anonymous++;if(p.endsWith('.html'))return new Response(null,{status:303,headers:{Location:origin+'/login?next=%2Fworkforce-review.html'}});
   return expose&&tries===1?new Response('unsafe',{status:200}):Response.json({error:'unauthorized'},{status:401});}
  if(p.endsWith('.html'))return new Response(html,{headers:{'Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'"}});
  if(p.endsWith('.js'))return new Response(++tries===1?pageJS+' stale':pageJS);
  throw Error('unexpected path');
 };
 const pause=async()=>{waits++;};
 const proof=await verifyPrivateReviewPage({origin,readerToken:token,send,expectedHtml:html,expectedScript:pageJS,pause,attempts:2});
 assert.equal(proof.deployed_review_logic_matches_checkout,true);assert.equal(anonymous,4);assert.equal(waits,1);
 tries=anonymous=waits=0;expose=true;
 await assert.rejects(()=>verifyPrivateReviewPage({origin,readerToken:token,send,expectedHtml:html,expectedScript:pageJS,pause,attempts:3}),/anonymous_review_script_exposed/);
 assert.equal(waits,1);assert.equal(tries,1);
});

test('review desk exposes native scheduler evidence and exact per-job usage without fabricating activity',()=>{
 assert.match(html,/id="native-clock"/);
 assert.match(html,/id="standing-state"/);
 assert.match(pageJS,/data\.native_schedule\?\.source==='cloudflare_scheduled_event'/);
 assert.match(pageJS,/NO RECEIPT/);
 assert.match(pageJS,/no completed inference/);
 assert.match(pageJS,/validTokens\(entry\.tokens_input\)&&validTokens\(entry\.tokens_output\)/);
 assert.match(pageJS,/Exact job token usage: not recorded/);
 assert.match(html,/start-cloud-workforce\.yml/);
 assert.doesNotMatch(pageJS,/\/api\/hud\/workforce\/(tick|intake|control)/);
});

test('review is decision-first, full exact drafts remain available and defer is not a verdict',()=>{
 assert.match(html,/Review inbox/);
 assert.match(html,/Keep this work/);
 assert.match(html,/Reject this work/);
 assert.match(html,/Past reviews/);
 assert.match(html,/Workforce status &amp; advanced controls/);
 assert(html.indexOf('id="jobs"')<html.indexOf('id="history"'));
 assert.match(pageJS,/loadExactDraft\(entry,entry\.human_review\)/);
 assert.match(pageJS,/pendingLoads\.slice\(0,3\)/);
 assert.match(pageJS,/No PASS or FAIL was recorded/);
 assert.match(pageJS,/No code, fix, independent test run, deployment or pull request was produced/);
 assert.match(pageJS,/Read the complete employee report/);
 assert.match(pageJS,/document\.createTextNode\(content\)/);
 assert.doesNotMatch(pageJS,/\.innerHTML\s*=|insertAdjacentHTML|document\.write\(/);
});

test('plain-language owner brief makes provenance, value, concerns and approval limits explicit',()=>{
 assert.match(pageJS,/What ROVOR investigated/);
 assert.match(pageJS,/What it actually produced/);
 assert.match(pageJS,/How it might benefit ROVOR/);
 assert.match(pageJS,/Concerns and missing proof/);
 assert.match(pageJS,/What your PASS will do/);
 assert.match(pageJS,/not the actual code, error logs, issue text or pull request diff/);
 assert.match(pageJS,/This benefit has not been demonstrated/);
 assert.match(pageJS,/potentially outdated|Potentially outdated/);
 assert.match(pageJS,/employee’s exact AI-generated report/);
 assert.match(html,/PASS never certifies a fix or deploys code/);
 assert.match(pageJS,/const group=\[current,earlier\]/);
 assert.match(read('integrations/hud-cloud/approved-workforce.mjs'),/## Concerns and uncertainties/);
});

test('owner review page includes truthful native GitHub write readiness without asserting live PR delivery',()=>{
 assert.match(html,/id="github-patch-readiness"/);
 assert.match(pageJS,/configuration_complete_write_scope_unverified/);
 assert.match(pageJS,/protected deployment proof is not available in the Worker/);
});

test('specific reported benefit, risks and next step are extracted as unverified employee claims',()=>{
 assert.match(pageJS,/FROM THE EMPLOYEE REPORT · NOT INDEPENDENTLY VERIFIED/);
 assert.match(pageJS,/Specific benefit claimed/);
 assert.match(pageJS,/Risks or unknowns reported/);
 assert.match(pageJS,/Employee suggests doing next/);
 assert.match(pageJS,/No specific benefit was provided/);
 assert.match(pageJS,/complete structured report/);
 assert.match(pageJS,/box\.append\(reportClaims\(sections\)\)/);
 assert.match(pageJS,/section\.append\(make\('h5','',label\),make\('p','',content\|\|missing\)\)/);
 assert.doesNotMatch(pageJS,/\.innerHTML\s*=|insertAdjacentHTML/);
});

test('superseded preflight jobs are explained without claiming inference, approval or changed code',()=>{
 assert.match(pageJS,/SKIPPED · OUTDATED/);
 assert.match(pageJS,/discovery_no_longer_actionable/);
 assert.match(pageJS,/No provider tokens were spent on this job/);
 assert.match(pageJS,/no owner decision is needed/);
 assert.match(pageJS,/A later START will not replay this item/);
 assert.match(pageJS,/entry\.started_at==null&&entry\.actual_model==null/);
});

test('first GitHub draft PR progress uses verified scope and real D1 PR, not configuration alone',()=>{
 assert.match(html,/First autonomous GitHub draft PR/);
 assert.match(html,/id="first-pr-state"/);
 assert.match(html,/No automatic merge or release/);
 assert.match(pageJS,/write_scope_verified_at_deployment/);
 assert.match(pageJS,/A previous GitHub write has an uncertain outcome/);
 assert.match(pageJS,/An engineering proposal awaits PASS or FAIL/);
 assert.match(pageJS,/An actual ROVOR draft PR was created/);assert.match(pageJS,/An actual workforce-created PR has merged and its exact source is verified on main/);
 assert.match(pageJS,/rolling_day_attempt_limit/);
 const first=html.indexOf('<section id="patch-preparation"');
 const advanced=html.indexOf('Workforce status &amp; advanced controls');
 assert(first>advanced);
 const endAdvanced=html.indexOf('</details>',advanced);
 assert(first>endAdvanced,'source builder must no longer be hidden in advanced controls');
 assert.doesNotMatch(pageJS,/\.innerHTML\s*=|insertAdjacentHTML/);
});


test('nine cloud catalog statuses are visible without claiming paid/free inference or delaying reviews',()=>{
 assert.match(html,/id="cloud-provider-catalog"/);
 assert.match(html,/id="cloud-provider-summary"/);
 assert.match(html,/id="cloud-provider-grid"/);
 assert.match(html,/@media\(max-width:420px\)\{\.catalog-grid\{grid-template-columns:1fr\}\}/);
 assert.match(pageJS,/privateRequest\('\/api\/hud\/provider-catalogs'\)/);
 assert.match(pageJS,/void refreshProviderCatalog\(generation\)/);
 assert.match(pageJS,/if\(generation!==refreshGeneration\)return/);
 assert.match(pageJS,/inference_online_verified_count!==0/);
 assert.match(pageJS,/Free inference and remaining provider quota: unverified/);
 assert.doesNotMatch(pageJS,/\.innerHTML\s*=|setInterval\(refreshProviderCatalog/);
 const start=pageJS.indexOf('function catalogReadable(');
 const end=pageJS.indexOf('async function refreshProviderCatalog(',start);
 assert(start>=0&&end>start);
 const context={};
 vm.runInNewContext(pageJS.slice(start,end)+'\nthis.label=catalogReadable;this.hosted=hostedCatalogEvidence;',context);
 const label=context.label;
 assert.equal(label({freshness:'fresh',status:'catalog_received',site_d1_verified:true}),
  'Catalog and Site D1 confirmed');
 assert.equal(label({freshness:'fresh',status:'site_receipt_missing',site_d1_verified:false}),
  'Catalog found; Site D1 proof missing');
 assert.equal(label({freshness:'stale_or_unavailable',status:'catalog_received',site_d1_verified:true}),
  'No recent catalog verification');
 assert.equal(label({freshness:'fresh',status:'bridge_unconfigured',site_d1_verified:false}),
  'Private service credential unavailable');
 assert.equal(label({direct_setup_blocker:'no_provider_key',status:'site_auth_denied'}),
  'Separate Worker-local key absent; legacy Site check denied');
 assert.match(pageJS,/privateRequest\('\/api\/hud\/omniroute\/hosted-usage'\)/);
 assert.match(pageJS,/Separate direct check/);
 const now=Date.now(),provider='openrouter',catalog={reported:1,complete:true,models:[{id:'example/free',free_tag:true}]};
 const source={source:'hosted_omniroute_saved_usage',window:'retained_current_connections',connection_checks_excluded:true,observed_at:now-1000,providers:[{provider}],model_details:[{provider,at:now-1000,catalog}]};
 assert.equal(context.hosted(source,now).get(provider).listed,1);
 assert.equal(context.hosted(source,now).get(provider).fresh,true);
 assert.equal(context.hosted(source,now+901000).get(provider).fresh,false);
 assert.equal(context.hosted({...source,model_details:[{...source.model_details[0],at:now}]},now).size,0);
 assert.equal(context.hosted({...source,model_details:[{...source.model_details[0],catalog:null}]},now).size,0);
 assert.equal(context.hosted({...source,model_details:[{...source.model_details[0],catalog:{...catalog,reported:0}}]},now).size,0);
});


test('workforce live contact, start and emergency STOP are visible above review list, with exact next action',()=>{
 const first=html.indexOf('<section class="execution-panel"'),end=html.indexOf('</section>',first),panel=html.slice(first,end);
 assert(first>=0&&end<html.indexOf('id="jobs"'));
 for(const id of ['native-clock','native-detail','owner-start','owner-stop','owner-sign-in','owner-action-status','quick-control-note','standing-state']){
  assert(panel.includes('id="'+id+'"'));assert.equal(html.split('id="'+id+'"').length,2);
 }
 assert.match(pageJS,/action==='start'&&ownerStart\.disabled/);
 assert.match(pageJS,/confirm:'authorize_continuous_until_stop'/);
 const a=pageJS.indexOf('function startGuidance('),b=pageJS.indexOf('function ownerButtons(',a),context={};
 vm.runInNewContext(pageJS.slice(a,b)+'\nthis.guide=startGuidance;',context);
 const now=1796461800000,r={source:'read_only_private_D1',observed_at:now,prior_owner_pass:true,stopped:true,standing_inactive:true,queue_clear:true,review_slot_available:true,attempt_slot_available:true};
 const data={enabled:false,start_readiness:r};
 assert.equal(context.guide(data,true,true,now).canStart,true);
 for(const [change,expected] of [[{review_slot_available:false},/Review one waiting draft/],[{prior_owner_pass:false},/prior owner PASS/],[{queue_clear:false},/Resolve the existing/],[{attempt_slot_available:false},/rolling-day limit/],[{observed_at:now-301000},/Refresh/]]){
  const g=context.guide({...data,start_readiness:{...r,...change}},true,true,now);
  assert.equal(g.canStart,false);assert.match(g.note,expected);
 }
 assert.match(context.guide(data,false,true,now).note,/Refresh the existing signed-in HUD/);
 assert.match(context.guide({enabled:true,start_readiness:{...r,stopped:false,standing_inactive:false,review_slot_available:false}},true,true,now).note,/waiting for a review slot/);
 assert.match(context.guide({enabled:true,execution_transport:'hosted_omniroute',start_readiness:{...r,stopped:false,standing_inactive:false,review_slot_available:false}},true,true,now).note,/New claims are authorized/);
 assert.match(context.guide({enabled:false,execution_transport:'hosted_omniroute',start_readiness:{...r,review_slot_available:false}},true,true,now).note,/Review one waiting draft/);
 assert.match(context.guide({enabled:true,start_readiness:{...r,stopped:false}},true,true,now).note,/recurring work is not authorized/);
});

// The current gateway may run on the original host or the approved VPS.
// Preserve the legacy transport value for wire compatibility, but never show it as host evidence.
test('private workforce and Ask ROVOR show cloud-worker wording, not stale Railway hosting claims',()=>{
 const operator=read('dashboard/command-center/native-v8-9/operator-workspace.mjs');
 const atlas=read('dashboard/command-center/native-v8-9/mission-atlas.mjs');
 assert.ok(pageJS.includes('CLOUD WORKER ONLINE')&&pageJS.includes('The cloud worker will check free routes'));
 assert.ok(html.includes('The cloud worker checks free routes and STOP'));
 assert.ok(chat.includes('OmniRoute · Cloud')&&chat.includes('Claimed by the cloud worker'));
 assert.ok(operator.includes('Cloud workforce runtime')&&operator.includes('Registered cloud worker · sampled'));
 for(const copy of [pageJS,html,chat,operator,atlas])assert.doesNotMatch(copy,/RAILWAY ONLINE|OmniRoute · Railway|Railway claimed this request|Railway workforce runtime|Registered Railway worker|Railway checks free routes/);
 assert.ok(chat.includes('registered_private_railway_chat')&&atlas.includes('registered_private_railway_chat')&&operator.includes('hostedRouteEvidence'));
});

test('Ask AI exposes the connected provider directory without enabling unverified model inference',()=>{
 const operator=read('dashboard/command-center/native-v8-9/operator-workspace.mjs');
 const atlas=read('dashboard/command-center/native-v8-9/mission-atlas.mjs');
 assert.ok(chat.includes('Browse connected provider catalogs'));
 assert.ok(chat.includes("new CustomEvent('rovor:open-model-directory')"));
 assert.ok(operator.includes("navigate('network');directory.open=true;atlas.openModels();void refresh();"));
 assert.ok(operator.includes("removeEventListener('rovor:open-model-directory',openModelDirectory)"));
 assert.ok(atlas.includes("liveStatus.setAttribute('role','status')"));
 assert.ok(atlas.includes('fresh?.groups.get(row.id).includes(model)&&onUseModel(model)!==false'));
 assert.ok(atlas.includes('Refresh provider readings or reopen Ask AI to select a current free route'));
});

test('Walter-accepted multiline HUD edits retain a manual draft decision only before a write',()=>{
 const path='dashboard/command-center/native-v8-9/hud-chat.js';
 const eligible=vm.runInNewContext(pageJS.slice(pageJS.indexOf('function manualPatchReview('),pageJS.indexOf('async function inspect(entry'))+'\nmanualPatchReview',{browserPaths:[path]});
 const row={id:'gc-patch-src-'+'a'.repeat(40),state:'needs_review',kind:'code_review',human_review:'not_recorded',walter_state:'needs_review',walter_verdict:'walter_accepted'};
 const output=JSON.stringify({version:1,change:{path,before:'one',after:'one\ntwo'}});
 assert.equal(eligible(row,output),true);
 for(const source_write_state of ['running','queued','opened','uncertain','failed'])assert.equal(eligible({...row,source_write_state},output),false);
 for(const field of ['source_write_at','source_write_pr','applied_commit','superseded_commit','native_source_resolution','functional_rejection','human_review','walter_state'])assert.equal(eligible({...row,[field]:'closed'},output),false);
 for(const bad of ['{}','invalid',output.replace('hud-chat.js','other.js'),output.replace('\\ntwo','')])assert.equal(eligible(row,bad),false);
});
