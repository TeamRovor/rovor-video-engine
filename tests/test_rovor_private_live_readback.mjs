import {BUSINESS_LANDING_ID,BUSINESS_LANDING_JOB,BUSINESS_LANDING_PROJECT} from '../integrations/hud-cloud/native-python-tools.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {artifactDocx} from '../integrations/hud-cloud/artifact-docx.mjs';
import {observePrivateHud,privateReadbackDiagnostic} from '../tools/rovor-private-live-readback.mjs';
const now=Date.parse('2026-12-24T14:05:00Z'),token='private-reader-'+ 'x'.repeat(40),release='a'.repeat(40),image=Buffer.from('private original image bytes'),digest=createHash('sha256').update(image).digest('hex');
const privateId='11111111-1111-4111-8111-111111111111',href='/api/hud/tools/concept-image/'+privateId+'/'+digest;
const providers=['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface'];
function fixture({expose='',tamper=false}={}){
 const calls=[],work={source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,enabled:true,execution_transport:'hosted_omniroute',recurring_execution_authorized:true,
  admission:{source:'read_only_private_D1',observed_at:now,queued_jobs:0,running_or_uncertain:0,pending_reviews:0,rolling_day_attempts:4,rolling_day_limit:48,background_attempt_limit:24,priority_attempt_limit:48,priority_queued_jobs:0,background_queued_jobs:0,priority_reserve_active:false,earliest_background_slot_at:null,source_requests_waiting:0,oldest_source_request_at:null,pending_review_limit:3,fresh_unattempted_discoveries:1},
  hosted_presence:{source:'authenticated_private_hosted_policy',last_contact_at:now-1000,contact_fresh:true,inference_proven:false},
  native_writer_budget:{source:'read_only_native_writer',observed_at:now,starts:1,writes:1,start_limit:4,write_limit:3,queued:0,pending_opened:0,next_at:null},
  items:[{id:'private-real-job',employee:'Mike',title:'Make provider model metadata easier to read',transport:'hosted_omniroute',provider:'groq',actual_model:'openai/gpt-oss-20b',requested_model:'groq/openai/gpt-oss-20b',output_sha256:createHash('sha256').update('Saved fixture result').digest('hex'),tokens_input:2,tokens_output:3,state:'needs_review',human_review:'not_recorded',created_at:now-3000,started_at:now-2000,finished_at:now-1000,walter_verdict:'walter_accepted',source_write_state:'queued',source_continuation_state:'retained',source_write_at:now-900,source_continuation_at:now-500,source_continuation_blob:'d'.repeat(40)}]};
 const route={source:'private_hosted_route_admission',mac_required:false,stop_open:true,observed_at:now,catalog_observed_at:null,providers:providers.map(provider=>({provider,verified_policy_routes:provider==='groq'?1:0,held_routes:0,selectable_routes:null,cooldown_retry_at:null,owner_paused_at:null,output_count_30d:provider==='groq'?1:0,last_output_at:provider==='groq'?now-1000:null,state:provider==='groq'?'awaiting_live_check':'no_current_free_policy'}))};
 const art={source:'private_d1_brand_artwork',observed_at:now,artwork_count:1,shortlisted_count:0,review_attempt_count:2,review_format_failures:2,review_recovered_count:1,latest_review_recovered_at:now-1000,reserved_neuron_estimate_today:370,provider_usage_verified:false,last_tick:{observed_at:now-1000,state:'review_recovered'},items:[{id:privateId,state:'saved',href,image_sha256:digest,size:image.length,image_mime:'image/png',generator:'@cf/black-forest-labs/flux-2-klein-4b',review_model:'@cf/moondream/moondream3.1-9B-A2B',source_blob:'b'.repeat(40),reference_sha256:'a'.repeat(64),review_sha256:'c'.repeat(64),review_state:'rejected',score:42,reason:'Private reviewer criticism.',recommendation:'none',feedback_category:null}]};
 const web={source:'rovor_website_link_receipts',in_progress:false,receipt:{actor:'worker',id:'private-website-id',result:{source:'rovor_public_website_tool',tool:'website.check_link',path:'/private-evidence-fixture',requested_url:'https://rovordigital.com/private-evidence-fixture',observed_at:now-1000,state:'http_error',http_status:404}}};
 const discovery={source:'rovor_search_discovery_receipts',in_progress:false,receipt:{id:'private-discovery-id',actor:'worker',started_at:now-2000,finished_at:now-1000,result:{source:'rovor_public_search_discovery',actor:'worker',observed_at:now-1500,files:[{kind:'robots',url:'https://www.rovordigital.com/robots.txt',state:'observed_robots',http_status:200,bytes:74,sha256:'a'.repeat(64),wildcard_agent:true,root_disallow_directive:false,declares_site_sitemap:true,sitemap_directives:1},{kind:'sitemap',url:'https://www.rovordigital.com/sitemap.xml',state:'observed_sitemap',http_status:200,bytes:172,sha256:'b'.repeat(64),document_type:'urlset',location_elements:1,homepage_listed:true} ]}}};
 const usage={source:'hosted_omniroute_saved_usage',window:'retained_current_connections',connection_checks_excluded:true,observed_at:now-1000,detail_mode:'summary',model_details:[],
  providers:[{provider:'groq',calls:0,ok:0,tokens:0,limits:[{key:'requests_per_day',used:113,total:789, left:676,reset:null,currency:null}]}],
  connection_inventory:providers.map(provider=>({provider,connection_count:1,enabled_count:1}))};
 const payloads={'/api/hud/tools/terminal-summary':{source:'private_terminal_summary',items:[]},'/api/hud/projects':{source:'private_d1_project_library',items:[]},'/api/hud/release':{source:'private_hud_release',release_sha:release},'/api/hud/workforce/status':work,'/api/hud/omniroute/route-admission':route,'/api/hud/workforce/github-patch':{source:'rovor_independent_github_patch',mac_required:false,merges_allowed:false,functional_writer_window:{state:'independent_functional_slot',ready:true},native_releases:[{pr_number:815,state:'merged',merge_sha:'f'.repeat(40),deployed_at:now-100, deployment_run_id:123,job_id:'private-release-id'}]},'/api/hud/tools/artwork':art,'/api/hud/tools/website-link':web,'/api/hud/tools/search-discovery':discovery,'/api/hud/omniroute/hosted-usage':usage,'/api/hud/provider-catalogs':{source:'cloudflare_site_catalog_bridge',mac_required:false,gemini_project_limits:{source:'google_service_usage_bound_project_limits',state:'verified_limits',observed_at:now-500,limits:[{model:'gemini-3.5-flash-lite',unit:'requests',window:'minute',location:null,location_dimension:null,limit:34567}]}}};
 const send=async(url,init)=>{
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.body,undefined);
  const path=new URL(url).pathname;assert.equal(new URL(url).origin,'https://rovor-hud-telemetry.rovordigital.workers.dev');
  calls.push(path);if(!init.headers.Authorization)return new Response(null,{status:expose===path?200:401});
  assert.equal(init.headers.Authorization,'Bearer '+token);
  if(path===href)return new Response(tamper?Buffer.from('corrupt'):image);
  if(path.endsWith('/docx'))return artifactDocx({...work.items[0],output:'Saved fixture result'},work.items[0].id,work.items[0].output_sha256);
  assert(Object.hasOwn(payloads,path));return Response.json(payloads[path]);
 };
 return {send,calls,work,art,web,discovery,usage};
}
test('only GETs, actual D1 receipts and exact original artwork verified, no private material or model calls in output',async()=>{
 const f=fixture(),result=await observePrivateHud({token,send:f.send,clock:()=>now});
 assert.equal(f.calls.length,26);
 assert.deepEqual(result.provider_usage,{observed_at:now-1000,age_ms:1000,fresh:true,reported_providers:1,configured_providers:9,enabled_providers:9,unknown_enabled_providers:0,saved_allowance_count:1,current_exact_allowance_count:1,refresh:null});
 assert(!JSON.stringify(result.provider_usage).includes('676'));
 assert.deepEqual(result.gemini_project_limits,{state:'verified_limits',observed_at:now-500,exact_ceiling_count:1});assert(!JSON.stringify(result).includes('34567'));
 assert.equal(result.search_discovery.actor,'worker');assert.equal(result.search_discovery.files[0].declares_site_sitemap,true);assert.equal(result.search_discovery.files[1].homepage_listed,true);
 assert.deepEqual(result.website_link,{in_progress:false,actor:"worker",state:"http_error",http_status:404,observed_at:now-1000});
 assert.equal(result.workforce.outputs_30d,1);assert.equal(result.workforce.fresh_unattempted_discoveries,1);assert.deepEqual(result.functional_writer_window,{state:'independent_functional_slot',ready:true});assert.equal(result.workforce.visible_receipts,1);
 assert.deepEqual(result.artwork.recent_rejection_categories,{logo_fidelity:0,unwanted_text:0,composition:1,contrast:0,sharpness:0});assert.deepEqual(result.artwork.recent_image_formats,{png:1,jpeg:0});
 assert.equal(result.artwork.recent_reviewed,1);assert.equal(result.artwork.recovered_count,1);assert.equal(result.artwork.original_sample_verified,true);
 assert.equal(result.native_readability_repairs[0].source_continuation,'retained');assert.equal(result.provider_admission.selectable_provider_count,null);
 assert.equal(result.inference_sent,false);assert.equal(result.repository_written,false);
 const json=JSON.stringify(result);for(const secret of [token,privateId,digest,'private-real-job','private-release-id','private-website-id','private-discovery-id','/private-evidence-fixture','Private reviewer criticism','private original image bytes',href])assert(!json.includes(secret));
});
test('protected readback distinguishes fresh source discovery and release states from unknown or stale evidence',async()=>{
 const f=fixture();
 const withLanes=(discovery,release)=>async(url,init)=>{
  if(new URL(url).pathname==='/api/hud/workforce/github-patch'&&init.headers.Authorization){
   const r=await f.send(url,init),p=await r.json();
   return Response.json({...p,standing_product_discovery:discovery,native_release_observation:release});
  }
  return f.send(url,init);
 };
 const projected=await observePrivateHud({token,send:withLanes(
  {state:'earlier_source_request',observed_at:now-5000,job_id:'private-pinned-job'},
  {state:'source_repin_queued',observed_at:now-361000,prompt:'private-lane-prompt'}),clock:()=>now});
 assert.deepEqual(projected.standing_product_discovery,{state:'earlier_source_request',observed_at:now-5000,fresh:true});
 assert.deepEqual(projected.native_release_observation,{state:'source_repin_queued',observed_at:now-361000,fresh:false});
 assert(!JSON.stringify(projected).includes('private-pinned-job'));assert(!JSON.stringify(projected).includes('private-lane-prompt'));
 const trusted=await observePrivateHud({token,send:withLanes({state:'trusted_source_prerequisite_required',observed_at:now-1000,private_code:'never expose'},null),clock:()=>now});
 assert.deepEqual(trusted.standing_product_discovery,{state:'trusted_source_prerequisite_required',observed_at:now-1000,fresh:true});
 assert(!JSON.stringify(trusted).includes('never expose'));
 const unknown=await observePrivateHud({token,send:withLanes(
  {state:'arbitrary private error',observed_at:now},{state:'source_repin_queued',observed_at:now+6000}),clock:()=>now});
 assert.equal(unknown.standing_product_discovery,null);assert.equal(unknown.native_release_observation,null);
 assert(!JSON.stringify(unknown).includes('arbitrary private error'));
 const absent=await observePrivateHud({token,send:f.send,clock:()=>now});
 assert.equal(absent.standing_product_discovery,null);assert.equal(absent.native_release_observation,null);
 const fence={file_blocked:3,author_blocked:1,outstanding:2,active:0,current_review:1,prior_or_expired_review:0,other_review:1};
 const diagnosed=await observePrivateHud({token,send:withLanes({state:'source_author_fenced',observed_at:now,source_author_fence:{...fence,private_job:'never export'}},null),clock:()=>now});
 assert.deepEqual(diagnosed.standing_product_discovery.source_author_fence,fence);
 assert(!JSON.stringify(diagnosed).includes('never export'));
 const detail={path:'dashboard/command-center/native-v8-9/chat-read-intents.mjs',patch_state:'opened',patch_expired:true,pr_number:1520,patch_error:null,release_state:null,has_events:true};
 const exact=await observePrivateHud({token,send:withLanes({state:'source_author_fenced',observed_at:now,source_author_fence:{...fence,file_details:[{...detail,job_id:'never export'}, {...detail,path:'private-data/secret.txt'}]}},null),clock:()=>now});
 assert.deepEqual(exact.standing_product_discovery.source_author_fence.file_details,[detail]);
 assert(!JSON.stringify(exact).includes('never export'));assert(!JSON.stringify(exact).includes('private-data/secret.txt'));

});
test('stale VPS allowance and current inventory evidence remain separate from live free route admission',async()=>{
 const f=fixture();f.usage.observed_at=now-25*60000;
 const result=await observePrivateHud({token,send:f.send,clock:()=>now});
 assert.equal(result.provider_usage.fresh,false);assert.equal(result.provider_usage.enabled_providers,9);
 assert.equal(result.provider_usage.saved_allowance_count,1);assert.equal(result.provider_usage.current_exact_allowance_count,0);
 assert.equal(result.provider_admission.selectable_provider_count,null);
 const failed=fixture();failed.usage.refresh={source:'registered_vps_usage_refresh_lease',state:'refresh_unconfirmed_backoff',last_attempt_at:now-600000,next_eligible_at:now+600000};
 assert.deepEqual((await observePrivateHud({token,send:failed.send,clock:()=>now})).provider_usage.refresh,{state:'refresh_unconfirmed_backoff',last_attempt_at:now-600000,next_eligible_at:now+600000});
 failed.usage.refresh_diagnostic={attempted_at:now-600000,state:'unconfirmed',stage:'native_login',http_status:503};
 assert.deepEqual((await observePrivateHud({token,send:failed.send,clock:()=>now})).provider_usage.refresh_diagnostic,failed.usage.refresh_diagnostic);
 failed.usage.aggregate_ingress={observed_at:now-1000,state:'stored'};
 assert.deepEqual((await observePrivateHud({token,send:failed.send,clock:()=>now})).provider_usage.aggregate_ingress,failed.usage.aggregate_ingress);
 failed.usage.aggregate_ingress={...failed.usage.aggregate_ingress,private_response:'never export'};
 failed.usage.refresh_diagnostic={...failed.usage.refresh_diagnostic,private_response:'never export'};
 const privateFailure=await observePrivateHud({token,send:failed.send,clock:()=>now});
 assert.equal(privateFailure.provider_usage.aggregate_ingress,undefined); assert.equal(privateFailure.provider_usage.refresh_diagnostic,undefined);assert(!JSON.stringify(privateFailure).includes('never export'));
 const malformed=fixture();malformed.usage.connection_inventory[0].enabled_count=2;
 await assert.rejects(()=>observePrivateHud({token,send:malformed.send,clock:()=>now}),/private_hosted_usage_evidence_invalid/);
});
test('anonymous exposure, wrong original bytes and invalid private ledger fail closed',async()=>{
 for(const expose of ['/api/hud/workforce/status','/api/hud/omniroute/hosted-usage',href])await assert.rejects(()=>observePrivateHud({token,send:fixture({expose}).send,clock:()=>now}),/anonymous/);
 await assert.rejects(()=>observePrivateHud({token,send:fixture({tamper:true}).send,clock:()=>now}),/art_original_invalid/);
 const bad=fixture();bad.web.receipt.result.requested_url='https://outside.example/';await assert.rejects(()=>observePrivateHud({token,send:bad.send,clock:()=>now}),/website_evidence_invalid/);
 const f=fixture();f.work.items[0].prompt='private prompt';await assert.rejects(()=>observePrivateHud({token,send:f.send,clock:()=>now}),/private_evidence_invalid/);
});
test('protected release observer retries only a valid older marker and never labels it the expected current release',async()=>{
 const f=fixture(),old='b'.repeat(40);let attempts=0,pauses=0;
 const send=async(url,init)=>{
  if(new URL(url).pathname==='/api/hud/release'&&init.headers.Authorization&&attempts++===0)return Response.json({source:'private_hud_release',release_sha:old});
  return f.send(url,init);
 };
 const result=await observePrivateHud({token,send,clock:()=>now,expectedRelease:release,pause:async()=>{pauses++;}});
 assert.equal(result.live_release_sha,release);assert.equal(pauses,1);assert.deepEqual(f.calls.slice(0,2),['/api/hud/release','/api/hud/release']);
 const stale=fixture();let denied=0;
 const onlyOld=async(url,init)=>new URL(url).pathname==='/api/hud/release'&&init.headers.Authorization?Response.json({source:'private_hud_release',release_sha:old}):(denied++,stale.send(url,init));
 await assert.rejects(()=>observePrivateHud({token,send:onlyOld,clock:()=>now,expectedRelease:release,pause:async()=>{}}),/expected_release_not_observed/);
 assert(denied>=9);
});
test('scheduled protected observer has no mutation credential or inference job and PR checks receive no secrets',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/hank-cloud-watchdog.yml',import.meta.url),'utf8');
 assert.match(workflow,/environment: rovor-hud-production/);assert.match(workflow,/github.ref == 'refs\/heads\/main'/);
 assert.match(workflow,/cron: "17,47 \* \* \* \*"/);assert.match(workflow,/ROVOR_HUD_READER_TOKEN/);
 assert.doesNotMatch(workflow,/WRITER_TOKEN|OWNER_TOKEN|CLOUDFLARE_API_TOKEN|wrangler deploy|permissions:\s*\n\s*contents: write/);
 assert.doesNotMatch(workflow.split('  observe:')[0],/secrets\./);
});

test('production release observation precedes browser demand and uses the exact deployed SHA',()=>{
 const deploy=readFileSync(new URL('../.github/workflows/deploy-private-hud-cloudflare.yml',import.meta.url),'utf8');
 const publish=deploy.indexOf('Publish original HUD and existing private secrets as one Worker version');
 const observe=deploy.indexOf('Read latest private production receipts without inference or writes');
 const browser=deploy.indexOf('Verify anonymous denial, authenticated original HUD, quota script, and D1 status');
 assert(publish>=0&&observe>publish&&browser>observe);
 assert.equal(deploy.match(/run: node \.\.\/\.\.\/tools\/rovor-private-live-readback\.mjs/g)?.length,1);
 assert.match(deploy.slice(observe,browser),/ROVOR_EXPECTED_RELEASE_SHA: \$\{\{ github\.sha \}\}/);
});

test('fixed functional repair shows actual queue or positive receipt without exposing a private job identity',async()=>{
 const f=fixture(),old=f.work.items[0];
 f.work.items.push({...old,id:'private-functional-queue',title:'Refresh the real workforce queue immediately after autonomous assignment',state:'queued',created_at:now-500,started_at:null,finished_at:null,output_sha256:null,tokens_input:null,tokens_output:null,provider:null,actual_model:null,requested_model:null,walter_verdict:null,source_write_state:null,source_write_pr:null});
 const queued=await observePrivateHud({token,send:f.send,clock:()=>now});
 assert.equal(queued.functional_repair.state,'queued');assert.equal(queued.functional_repair.positive_zero_cost_receipt,false);
 assert(!JSON.stringify(queued).includes('private-functional-queue'));
 f.work.items[1]={...old,id:'private-functional-receipt',title:'Refresh the real workforce queue immediately after autonomous assignment'};
 const done=await observePrivateHud({token,send:f.send,clock:()=>now});
 assert.equal(done.functional_repair.state,'needs_review');assert.equal(done.functional_repair.positive_zero_cost_receipt,true);assert.equal(done.functional_repair.independent_review,'walter_accepted');
 assert(!JSON.stringify(done).includes('private-functional-receipt'));
});
test('read-only observer refuses to combine status across a release change',async()=>{
 const f=fixture();let markers=0;
 const send=async(url,init)=>new URL(url).pathname==='/api/hud/release'&&init.headers.Authorization&&++markers===2?Response.json({source:'private_hud_release',release_sha:'b'.repeat(40)}):f.send(url,init);
 await assert.rejects(()=>observePrivateHud({token,send,clock:()=>now}),/release_changed_during_observation/);
});

test('native agent observer exposes only allowlisted proposal and independent review scalars',async()=>{
 const f=fixture(),native={worker_contract_current:true,native_tool_call_verified:true,source_read_verified:true,tool_result_inference_verified:true,deployment_verified:false,initial_state:'needs_review',continuation_state:'needs_review',proposal_projection:'exact_functional_replacement',proposal_rejection:'unsupported_proposal',walter_state:'needs_review',walter_result:'walter_accepted',private_source:'never-log-source',job_id:'never-log-job'};
 const send=async(url,init)=>{
  if(new URL(url).pathname==='/api/hud/workforce/github-patch'&&init.headers.Authorization){
   const response=await f.send(url,init);return Response.json({...await response.json(),native_code_agent:native});
  }
  return f.send(url,init);
 };
 const result=(await observePrivateHud({token,send,clock:()=>now})).native_code_agent;
 assert.equal(result.proposal_projection,'exact_functional_replacement');assert.equal(result.proposal_rejection,'unsupported_proposal');assert.equal(result.walter_state,'needs_review');assert.equal(result.walter_result,'walter_accepted');
 assert(!JSON.stringify(result).includes('never-log'));
 for(const field of ['proposal_projection','proposal_rejection','walter_state','walter_result'])native[field]='never-log-unrecognized';
 const denied=(await observePrivateHud({token,send,clock:()=>now})).native_code_agent;
 for(const field of ['proposal_projection','proposal_rejection','walter_state','walter_result'])assert.equal(denied[field],null);
});

test('authenticated read failures report only fixed route, status and a validated request reference',async()=>{
 const f=fixture(),send=async(url,init)=>{
  if(new URL(url).pathname==='/api/hud/workforce/status'&&init.headers.Authorization)
   return new Response('private payload '+token,{status:503,headers:{'cf-ray':'abcd0123abcd0123-ORD'}});
  return f.send(url,init);
 };
 await assert.rejects(()=>observePrivateHud({token,send,clock:()=>now}),error=>{
  assert.deepEqual(error.diagnostic,{code:'private_read_unavailable',route:'workforce_status',status:503,request_id:'abcd0123abcd0123-ORD'});
  assert(!JSON.stringify(error).includes(token));return true;
 });
 const transport=async(url,init)=>{
  if(new URL(url).pathname==='/api/hud/release'&&init.headers.Authorization)throw Error('private '+token);
  return f.send(url,init);
 };
 await assert.rejects(()=>observePrivateHud({token,send:transport,clock:()=>now}),error=>{
  assert.deepEqual(error.diagnostic,{code:'private_transport_unavailable',route:'release',status:null,request_id:null});
  assert(!JSON.stringify(error).includes(token));return true;
 });
});


test('readback verifies only the exact autonomous public-service draft bytes, reports bounded proof and never exposes private markup',async()=>{
 const f=fixture(),bytes=Buffer.from('<html><body><main><h1>ROVOR Social &amp; content</h1><p>Private draft example</p></main></body></html>'),sha=createHash('sha256').update(bytes).digest('hex');
 const preview='/api/hud/tools/python-preview/'+BUSINESS_LANDING_ID+'/'+sha,receiptPath='/api/hud/tools/python/'+BUSINESS_LANDING_ID;
 const proof={source:'private_python_artifact',task_id:BUSINESS_LANDING_ID,job_id:BUSINESS_LANDING_JOB,artifact_type:'html',external_publication:false,inference_used:true,state:'complete',provider:'groq',cost_usd:0,tokens_input:120,tokens_output:250,tool_call_sha256:'a'.repeat(64),artifact_sha256:sha,artifact_bytes:bytes.length,preview_url:preview};
 const send=async(url,init)=>{
  const path=new URL(url).pathname;if(!init.headers.Authorization)return f.send(url,init);
  if(path==='/api/hud/projects'&&!new URL(url).search)return Response.json({source:'private_d1_project_library',items:[{id:BUSINESS_LANDING_PROJECT}]});
  if(path==='/api/hud/projects')return Response.json({source:'private_d1_project_library',project:{id:BUSINESS_LANDING_PROJECT,revision:1},assignments:[{id:BUSINESS_LANDING_JOB,state:'needs_review'}],python_files:[{id:BUSINESS_LANDING_ID,artifact_type:'html',artifact_sha256:sha,bytes:bytes.length}]});
  if(path===receiptPath)return Response.json(proof);
  if(path===preview)return new Response(bytes,{headers:{'Content-Type':'text/html; charset=utf-8','Content-Disposition':'inline','Content-Security-Policy':"default-src 'none'; form-action 'none'; sandbox",'X-ROVOR-Artifact-SHA256':sha}});
  return f.send(url,init);
 };
 const r=await observePrivateHud({token,send,clock:()=>now});
 assert.deepEqual(r.landing_draft,{state:'complete',positive_zero_cost_receipt:true,preview_verified:true,packet_verified:false,provider:'groq',tokens_input:120,tokens_output:250,category_terms_present:true,bytes:bytes.length});
 assert(!JSON.stringify(r).includes('Private draft example'));assert(!JSON.stringify(r).includes(sha));
 const bad=async(url,init)=>new URL(url).pathname===preview&&init.headers.Authorization?new Response('wrong'):send(url,init);
 await assert.rejects(()=>observePrivateHud({token,send:bad,clock:()=>now}),/landing_preview_unverified/);
});

test('public discovery evidence distinguishes the exact new queue and actual receipt without exposing private data',async()=>{
 const f=fixture(),original=f.work.items[0],id='gc-rec-'+'a'.repeat(48);
 f.work.items.push({...original,id,task_id:'cloud-discovery-issue-939',title:'Investigate verified GitHub discovery issue-939'});
 f.work.items.push({...original,id:'gc-rec-'+'b'.repeat(48),task_id:'cloud-discovery-issue-938',title:'Investigate verified GitHub discovery issue-938',state:'queued',started_at:null,finished_at:null,tokens_input:null,tokens_output:null,output_sha256:null});
 f.work.items.push({...original,id:'gc-rec-'+'c'.repeat(48),task_id:'cloud-discovery-issue-937',title:'Unrelated private task'});
 const r=await observePrivateHud({token,send:f.send,clock:()=>now});
 assert.equal(r.public_discoveries.length,2);
 const done=r.public_discoveries.find(x=>x.key==='issue-939'),queued=r.public_discoveries.find(x=>x.key==='issue-938');
 assert.equal(done.positive_zero_cost_receipt,true);assert.equal(done.provider,'groq');assert.equal(done.deliverable_kind,'written_investigation_plan');
 assert.equal(queued.state,'queued');assert.equal(queued.positive_zero_cost_receipt,false);assert.equal(queued.provider,undefined);
 assert(!JSON.stringify(r.public_discoveries).includes(id));assert(!JSON.stringify(r.public_discoveries).includes(original.output_sha256));
});

test('failed exact landing draft reports only allowlisted job transition evidence',async()=>{
 const f=fixture(),job={id:BUSINESS_LANDING_JOB,employee:'Mike',title:'Exact authorized landing draft',state:'failed',created_at:now-3000,started_at:null,finished_at:now-1000,claim_authorized_at:null,human_review:'not_recorded',error_code:'background_yielded_to_owner'};
 f.work.items.push(job);
 const send=async(url,init)=>{
  const path=new URL(url).pathname;if(!init.headers.Authorization)return f.send(url,init);
  if(path==='/api/hud/projects'&&!new URL(url).search)return Response.json({source:'private_d1_project_library',items:[{id:BUSINESS_LANDING_PROJECT}]});
  if(path==='/api/hud/projects')return Response.json({source:'private_d1_project_library',project:{id:BUSINESS_LANDING_PROJECT,revision:1},assignments:[{id:BUSINESS_LANDING_JOB,state:'failed'}],python_files:[]});
  if(path==='/api/hud/tools/python/'+BUSINESS_LANDING_ID)return Response.json({source:'private_python_artifact',task_id:BUSINESS_LANDING_ID,job_id:BUSINESS_LANDING_JOB,artifact_type:'html',external_publication:false,inference_used:false,state:'failed'});
  return f.send(url,init);
 };
 const read=()=>observePrivateHud({token,send,clock:()=>now});
 let r=await read();
 assert.deepEqual(r.landing_draft.failure,{job_state:'failed',job_started:false,claim_authorized:false,reason:'background_yielded_to_owner'});
 assert.equal(r.landing_draft.positive_zero_cost_receipt,false);
 job.error_code='private unknown diagnostic';job.started_at=now-2000;job.claim_authorized_at=now-1900;
 r=await read();assert.deepEqual(r.landing_draft.failure,{job_state:'failed',job_started:true,claim_authorized:true,reason:null});
 assert(!JSON.stringify(r.landing_draft).includes('private unknown diagnostic'));assert(!JSON.stringify(r.landing_draft).includes(BUSINESS_LANDING_JOB));
});

test('protected readback exports bounded procfs and local gateway heartbeat evidence only',async()=>{
 const f=fixture();
 f.work.hosted_runtime={source:'registered_railway_worker_process',observed_at:now-1000,
  kernel_pressure:{scope:'container_procfs',swappiness:60,interval_ms:60000,steal_basis_points:14,swap_in_pages:0,swap_out_pages:3,mem_available_kib:12345,swap_total_kib:20000,swap_free_kib:18000},
  gateway_heartbeat:{observed_at:now-2000,endpoint:'models',http_status:200,latency_ms:15},
  gateway_process:{observed_at:now-100000,rss_bytes:500000000,heap_used_bytes:180000000,heap_total_bytes:300000000,external_bytes:20000000,uptime_seconds:432,event_loop_stalls:3,max_stall_ms:100}};
 const result=await observePrivateHud({token,send:f.send,clock:()=>now});
 assert.equal(result.registered_worker_procfs.swappiness,60);assert.equal(result.registered_worker_procfs.steal_basis_points,14);
 assert.deepEqual(result.omniroute_idle_heartbeat,{observed_at:now-2000,endpoint:'models',http_status:200,latency_ms:15,fresh:true});
 assert.equal(result.omniroute_process.heap_used_bytes,180000000);assert.equal(result.omniroute_process.event_loop_stalls,3);assert.equal(result.omniroute_process.fresh,true);
 f.work.hosted_runtime.gateway_heartbeat.key='private secret';
 assert.equal((await observePrivateHud({token,send:f.send,clock:()=>now})).omniroute_idle_heartbeat,null);
});

test('readback distinguishes exact recent public source writer holds without IDs or private paths',async()=>{
 const f=fixture(),path='dashboard/command-center/native-v8-9/chat-private-read-tools.mjs';
 const rows=[{path,job_id:'never-export-secret',branch:'never-export-branch',state:'uncertain',error_code:'patch_execution_unconfirmed',authorized_at:now-60000,started_at:now-50000,finished_at:now-45000,expires_at:now+60000,commit_sha:'f'.repeat(40),pr_number:null},{path:'private-path.txt',state:'queued',error_code:'private-error',authorized_at:now-20000,expires_at:now+10000},{path, state:'failed',error_code:'untrusted-raw-error',authorized_at:now-120000,expires_at:now-1000,commit_sha:null}];
 const send=async(url,init)=>{
  const r=await f.send(url,init);
  if(new URL(url).pathname!=='/api/hud/workforce/github-patch'||!init.headers.Authorization)return r;
  return Response.json({...await r.json(),items:rows});
 };
 const result=await observePrivateHud({token,send,clock:()=>now});
 const evidence=result.recent_writer_evidence;
 assert.deepEqual(evidence,{window:'recent_30_not_total',visible_rows:3,queued:1,running:0,uncertain:1,registered_paths:[
 {path,state:'uncertain',error:'patch_execution_unconfirmed',authorized_at:now-60000,started_at:now-50000,finished_at:now-45000,expired:false,has_commit:true,pr_number:null},
 {path,state:'failed',error:null,authorized_at:now-120000,started_at:null,finished_at:null,expired:true,has_commit:false,pr_number:null}
 ]});
 for(const value of ['never-export-secret','never-export-branch','private-path.txt','private-error','untrusted-raw-error'])assert(!JSON.stringify(evidence).includes(value));
});

test('orphan reconciliation exposes only a fixed recent proof stage, not private evidence',async()=>{
 const f=fixture(),make=state=>async(url,init)=>{
  const r=await f.send(url,init);
  if(new URL(url).pathname!=='/api/hud/workforce/github-patch'||!init.headers.Authorization)return r;
  return Response.json({...await r.json(),orphaned_writer_reconciliation:{state,observed_at:now-1000,job_id:'private-orphan-id',raw_error:'never export',receipt_evidence:{commit_valid:true,deterministic_branch:true,writer_times_valid:true,event_count:2,tree_valid:true,commit_matches:true,branch_recorded:false,branch_matches:false,pr_recorded:false,event_times_valid:true,reference:'private-orphan-event'}}});
 };
 const reading=await observePrivateHud({token,send:make('current_source'),clock:()=>now});
 assert.deepEqual(reading.orphaned_writer_reconciliation,{state:'current_source',observed_at:now-1000,fresh:true,receipt_evidence:{commit_valid:true,deterministic_branch:true,writer_times_valid:true,event_count:2,tree_valid:true,commit_matches:true,branch_recorded:false,branch_matches:false,pr_recorded:false,event_times_valid:true}});
 assert(!JSON.stringify(reading).includes('private-orphan-event'));
 assert(!JSON.stringify(reading).includes('private-orphan-id'));assert(!JSON.stringify(reading).includes('never export'));
 const unknown=await observePrivateHud({token,send:make('private arbitrary failure'),clock:()=>now});
 assert.equal(unknown.orphaned_writer_reconciliation,null);
});

test('protected observation exports only registered public finding disposition, never source text or identifiers',async()=>{
 const f=fixture(),check='voice-refresh-inflight-submit-fence-v1';
 const row={check,state:'blocked',error_code:'patch_source_scope_invalid',failed_attempts:0,has_job:false,job_state:null,release_state:null,request_id:'private finding request',source_excerpt:'never emit source text'};
 const send=async(url,init)=>{
  if(new URL(url).pathname==='/api/hud/workforce/github-patch'&&init.headers.Authorization){const r=await f.send(url,init),p=await r.json();return Response.json({...p,standing_finding_outcomes:[row]});}
  return f.send(url,init);
 };
 const result=await observePrivateHud({token,send,clock:()=>now});
 assert.deepEqual(result.standing_finding_outcomes,[{check,state:'blocked',error_code:'patch_source_scope_invalid',failed_attempts:0,has_job:false,job_state:null,release_state:null}]);
 assert(!JSON.stringify(result).includes('private finding request'));assert(!JSON.stringify(result).includes('never emit source text'));
 const retry=async(url,init)=>{
  if(new URL(url).pathname==='/api/hud/workforce/github-patch'&&init.headers.Authorization){const r=await f.send(url,init),p=await r.json();return Response.json({...p,standing_finding_outcomes:[{...row,state:'queued',error_code:null,failed_attempts:1,has_job:true,job_state:'running',last_attempt:{reason:'worker_attempt_failed',error_code:'invalid_receipt',provider:'groq',private_id:'never emit attempt id'}}]});}
  return f.send(url,init);
 };
 const retried=await observePrivateHud({token,send:retry,clock:()=>now});
 assert.deepEqual(retried.standing_finding_outcomes,[{check,state:'queued',error_code:null,failed_attempts:1,has_job:true,job_state:'running',release_state:null,last_attempt:{reason:'worker_attempt_failed',error_code:'invalid_receipt',provider:'groq'}}]);
 assert(!JSON.stringify(retried).includes('never emit attempt id'));
 const bad=async(url,init)=>{
  if(new URL(url).pathname==='/api/hud/workforce/github-patch'&&init.headers.Authorization){const r=await f.send(url,init),p=await r.json();return Response.json({...p,standing_finding_outcomes:[{...row,check:'arbitrary private identifier'}]});}
  return f.send(url,init);
 };
 const unknown=await observePrivateHud({token,send:bad,clock:()=>now});assert.equal(unknown.standing_finding_outcomes,null);assert(!JSON.stringify(unknown).includes('arbitrary private identifier'));
});

test('protected readback projects only bounded one-shot draft recovery status',async()=>{
 const f=fixture();
 const send=async(url,init)=>{
  if(new URL(url).pathname==='/api/hud/workforce/github-patch'&&init.headers.Authorization){const r=await f.send(url,init),p=await r.json();return Response.json({...p,first_draft_continuation:{claimed_at:now-500,state:'opened',pr_number:1577,private_id:'never emit',branch:'never emit branch'}});}
  return f.send(url,init);
 };
 const result=await observePrivateHud({token,send,clock:()=>now});
 assert.deepEqual(result.first_draft_continuation,{claimed_at:now-500,state:'opened',pr_number:1577});
 assert(!JSON.stringify(result).includes('never emit'));
});

test('runtime-only watchdog keeps exact status while avoiding redundant private artifact reads',async()=>{
 const f=fixture();
 const send=async(url,init)=>{
  if(new URL(url).pathname===href)throw Error('optional artifact endpoint temporarily unavailable');
  return f.send(url,init);
 };
 const result=await observePrivateHud({token,send,clock:()=>now,runtimeOnly:true});
 assert.equal(result.observation_scope,'runtime_status');assert.equal(result.artifact_samples_checked,false);
 assert.equal(result.live_release_sha,release);assert.equal(result.workforce.outputs_30d,1);
 assert.equal(result.provider_usage.current_exact_allowance_count,1);
 assert.equal(result.native_public_release_prs[0].pr_number,815);
 assert.equal(result.artwork.original_sample_verified,null);
 assert.equal(result.document_export_sample_verified,null);assert.equal(result.terminal.archive_sample_verified,null);
 assert.equal(result.projects.initial_link_verified,null);assert.equal(f.calls.length,24);
 assert.equal(f.calls.includes(href),false);assert.equal(f.calls.filter(x=>x==='/api/hud/release').length,4);
 await assert.rejects(()=>observePrivateHud({token,send,clock:()=>now}),error=>{
  assert.deepEqual(privateReadbackDiagnostic(error),{code:'unexpected_readback_failure',stage:'artwork_sample',kind:'other'});return true;
 },'full observation still requires exact media bytes');
 await assert.rejects(()=>observePrivateHud({token,send,clock:()=>now,runtimeOnly:true,expectedRelease:release}),/readback_scope_invalid/);
 const denied=fixture({expose:'/api/hud/workforce/status'});
 await assert.rejects(()=>observePrivateHud({token,send:denied.send,clock:()=>now,runtimeOnly:true}),/anonymous_access_not_denied/);
});

test('protected readback reports exact publication count independently from running inference',async()=>{
 const f=fixture();f.work.admission.source_publications_pending=2;const result=await observePrivateHud({token,send:f.send,clock:()=>now});assert.equal(result.workforce.publication_pending,2);assert.equal(result.workforce.running_or_uncertain,0);
 f.work.admission.source_publications_pending=1001;assert.equal((await observePrivateHud({token,send:f.send,clock:()=>now})).workforce.publication_pending,null);
});


test('unclassified full-readback failures retain a fixed stage but never raw private exception data',async()=>{
 const f=fixture(),secret='Bearer '+token+' '+href+' private payload';
 let sampleReads=0;
 const send=async(url,init)=>{
  if(new URL(url).pathname===href&&init.headers.Authorization){
   sampleReads++;
   throw new TypeError(secret);
  }
  return f.send(url,init);
 };
 await assert.rejects(()=>observePrivateHud({token,send,clock:()=>now}),error=>{
  assert.deepEqual(privateReadbackDiagnostic(error),{code:'unexpected_readback_failure',stage:'artwork_sample',kind:'type_error'});
  assert(!String(error.stack).includes(secret));
  assert(!JSON.stringify(error).includes(secret));
  return true;
 });
 assert.equal(sampleReads,1);
 const checked=await observePrivateHud({token,send,clock:()=>now,runtimeOnly:true});
 assert.equal(checked.artwork.original_sample_verified,null);
 assert.equal(sampleReads,1);
});

test('unknown malformed status fails with bounded diagnostic; known rejections retain their code',async()=>{
 const f=fixture(),send=async(url,init)=>{
  if(new URL(url).pathname==='/api/hud/tools/terminal-summary'&&init.headers.Authorization){
   return Response.json({source:'private_terminal_summary',items:[null]});
  }
  return f.send(url,init);
 };
 await assert.rejects(()=>observePrivateHud({token,send,clock:()=>now,runtimeOnly:true}),error=>{
  assert.deepEqual(privateReadbackDiagnostic(error),{code:'unexpected_readback_failure',stage:'terminal_summary',kind:'type_error'});
  return true;
 });
 await assert.rejects(()=>observePrivateHud({token:'short',send,clock:()=>now}),error=>{
  assert.deepEqual(privateReadbackDiagnostic(error),{code:'reader_missing'});
  return true;
 });
 assert.deepEqual(privateReadbackDiagnostic(Error('terminal_preview_invalid')),{code:'terminal_preview_invalid'});
 assert.deepEqual(privateReadbackDiagnostic(new Error(token)),{code:'unexpected_readback_failure',stage:'output_serialization',kind:'other'});
});
