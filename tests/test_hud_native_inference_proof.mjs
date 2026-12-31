import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyWorkforce,scopedHeaderPatchProjection,scopedDrawerPatchProjection,scopedFootnotePatchProjection,scopedNativeReadabilityPatchProjection,reviewFormat} from '../integrations/hud-cloud/verify-cloud-workforce.mjs';

const now=1796461800000,model='gemini-3.5-flash-lite',token='r'.repeat(48);
const job={id:'gc-native-test',state:'needs_review',human_review:'not_recorded',
 provider:'google-gemini-cloud',requested_model:model,actual_model:model,
 output_sha256:'a'.repeat(64),tokens_input:12,tokens_output:20,
 started_at:now-900,finished_at:now-800};
const tick={scheduled_at:now-1100,started_at:now-1000,finished_at:now-700,
 result_state:'needs_review',http_status:200,dispatch_reported:1,job_id:job.id,inference_completed:1};
const base={source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,
 enabled:true,configured_model:model,site_review_ledger_synced:false,
 recurring_execution_authorized:true,items:[job],
 native_schedule:{source:'cloudflare_scheduled_event',last_tick:tick,recent_ticks:[tick]},
 admission:{source:'read_only_private_D1',observed_at:now,
 provider_admission_verified_by_this_read:false,queued_jobs:0,running_or_uncertain:0,
 pending_reviews:1,rolling_day_attempts:1,rolling_day_limit:3,pending_review_limit:3,
 fresh_unattempted_discoveries:0,earliest_rolling_slot_at:null,
 observed_constraints:['no_queued_job','no_fresh_unattempted_discovery']}};
const verify=body=>verifyWorkforce({now,token,send:async(_url,init)=>
 init.method==='POST'||!init.headers.Authorization?new Response(null,{status:401}):Response.json(body)});
const withTick=t=>({...base,native_schedule:{...base.native_schedule,last_tick:t,recent_ticks:[t]}});

test('native completion requires an exact persisted successful job receipt',async()=>{
 const proof=await verify(base);
 assert.equal(proof.last_native_inference_reported,true);
 assert.equal(proof.last_native_inference_completed,true);
 assert.equal(proof.native_inference_receipts_matched,1);
 assert.equal(proof.exact_job_token_receipts,1);
 for(const items of [[],[{...job,state:'failed'}],[{...job,actual_model:'wrong'}],
                     [{...job,finished_at:now-1100}],[{...job,output_sha256:null}]]){
  const bad=await verify({...base,items});
  assert.equal(bad.last_native_inference_reported,true);
  assert.equal(bad.last_native_inference_completed,false);
  assert.equal(bad.native_inference_receipts_matched,0);
  assert.equal(bad.exact_job_token_receipts,0);
 }
});

test('valid historical receipt outside tick window does not prove that tick',async()=>{
 const proof=await verify({...base,items:[{...job,started_at:now-3000,finished_at:now-2000}]});
 assert.equal(proof.exact_job_token_receipts,1);
 assert.equal(proof.native_inference_receipts_matched,0);
 assert.equal(proof.last_native_inference_completed,false);
});

test('contradictory or invalid tick metadata is rejected before reporting proof',async()=>{
 await assert.rejects(()=>verify({...base,native_schedule:{...base.native_schedule,
  last_tick:{...tick,job_id:'gc-unrelated'}}}),/native_schedule_receipt_invalid/);
 await assert.rejects(()=>verify({...base,native_schedule:{...base.native_schedule,
  recent_ticks:[]}}),/native_schedule_receipt_invalid/);
 await assert.rejects(()=>verify(withTick({...tick,started_at:tick.scheduled_at-1})),/native_schedule_receipt_invalid/);
 await assert.rejects(()=>verify(withTick({...tick,finished_at:now+120001})),/native_schedule_receipt_invalid/);
 const denied=await verify(withTick({...tick,http_status:503}));
 assert.equal(denied.last_native_inference_reported,true);
 assert.equal(denied.last_native_inference_completed,false);
});


test('hosted contact is current private readback and never new inference proof',async()=>{
 const h={source:'authenticated_private_hosted_policy',last_contact_at:now-1000,contact_fresh:true,
 last_route_verified_at:now-400000,route_proof_fresh:false,route:'openrouter/google/gemma-4-31b-it:free',inference_proven:false};
 const body={...base,execution_transport:'hosted_omniroute',hosted_presence:h};
 const r=await verify(body);
 assert.equal(r.hosted_contact_fresh,true);assert.equal(r.hosted_route_proof_fresh,false);
 assert.equal(r.inference_proven_by_this_read,false);
 assert.equal(r.hosted_last_contact_at,new Date(now-1000).toISOString());
 await assert.rejects(()=>verify({...body,hosted_presence:{...h,last_contact_at:now-130000}}),/hosted_contact_readback_invalid/);
 await assert.rejects(()=>verify({...body,hosted_presence:{...h,inference_proven:true}}),/hosted_contact_readback_invalid/);
 const cf={...h,route:'cloudflare-ai/@cf/zai-org/glm-4.7-flash',last_route_verified_at:now-1000,route_proof_fresh:true};
 assert.equal((await verify({...body,hosted_presence:cf})).hosted_route_proof_fresh,true);
 const stale={...cf,last_route_verified_at:now-91000,route_proof_fresh:false};
 assert.equal((await verify({...body,hosted_presence:stale})).hosted_route_proof_fresh,false);
 await assert.rejects(()=>verify({...body,hosted_presence:{...stale,route_proof_fresh:true}}),/hosted_contact_readback_invalid/);
 await assert.rejects(()=>verify({...body,hosted_presence:{...cf,route:'cloudflare-ai/auto'}}),/hosted_contact_readback_invalid/);
});

test('protected verifier reports only renderable activity count, no job details',async()=>{
 const valid={...job,title:'A scoped test job',employee:'Mike',created_at:now-2000};
 const proof=await verify({...base,items:[valid]});
 assert.equal(proof.native_activity_readback_verified,true);
 assert.equal(proof.native_activity_rows,1);
 assert.ok(!JSON.stringify(proof).includes(valid.title));
 assert.ok(!JSON.stringify(proof).includes(valid.id));
 const invalid=await verify(base);
 assert.equal(invalid.native_activity_readback_verified,false);
 assert.equal(invalid.native_activity_rows,null);
});

test('protected verifier checks anonymous denial and exact saved file bytes without logging output',async()=>{
 const output='Exact owner report — text only\n';
 const bytes=new TextEncoder().encode(output);
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 const item={...job,output_sha256:digest,title:'Private test result',employee:'Mike',created_at:now-2000};
 const answer=({tamper=false,expose=false,exposeIndex=false,invalidIndex=false,python=false,recovered=false,archive=false}={})=>verifyWorkforce({now,token,verifyArtifact:true,send:async(url,init)=>{
   const isArtifact=url.includes('/artifact/')||url.includes('/python-file/')||url.includes('/recovered-file/')||url.includes('/terminal-file/'),isIndex=url.endsWith('/artifacts');
   const id=recovered||archive?'a'.repeat(32):python?'gc-native-python-'+'a'.repeat(32):item.id;
   if(init.method==='POST'||!init.headers.Authorization){
    if(isIndex&&exposeIndex)return Response.json({});
    if(isArtifact&&expose)return new Response(output,{status:200});
    return new Response(null,{status:401});
   }
   if(isIndex)return Response.json({source:'private_d1_artifact_index',observed_at:now,query:'',next:null,items:[{id,title:item.title,employee:item.employee,finished_at:item.finished_at,human_review:item.human_review,output_sha256:digest,bytes:bytes.length,...(recovered?{artifact_type:'recovered_csv'}:archive?{artifact_type:'terminal_archive'}:python?{artifact_type:'csv'}:{}),...(invalidIndex?{prompt:'not allowed'}:{})}]});
   if(isArtifact)return new Response(tamper?output+'tampered':output,{headers:{
    'Content-Type':archive?'application/zip':python||recovered?'text/csv; charset=utf-8':'text/plain; charset=utf-8','Content-Disposition':archive?'attachment; filename="rovor-brand_motion_clip.zip"':recovered?'attachment; filename="rovor-recovered-aaaaaaaa.csv"':python?'attachment; filename="rovor-python-aaaaaaaa.csv"':'attachment; filename="rovor-'+item.id+'.txt"',
    [python||archive||recovered?'X-ROVOR-Artifact-SHA256':'X-ROVOR-Output-SHA256']:digest,'Cache-Control':'private, no-store'}});
   return Response.json({...base,items:[item]});
 }});
 const proof=await answer();
 for(const kind of [{recovered:true},{archive:true}]){
  assert.equal((await answer(kind)).private_saved_artifact_verified,true);
  await assert.rejects(()=>answer({...kind,tamper:true}),/saved_artifact_readback_digest_mismatch/);
  await assert.rejects(()=>answer({...kind,expose:true}),/anonymous_artifact_exposed/);
 }
 assert.equal((await answer({python:true})).private_saved_artifact_verified,true);
 await assert.rejects(()=>answer({python:true,tamper:true}),/saved_artifact_readback_digest_mismatch/);
 assert.equal(proof.private_saved_artifact_verified,true);
 assert.equal(proof.private_artifact_index_verified,true);assert.equal(proof.private_artifact_index_page_count,1);
 assert.ok(!JSON.stringify(proof).includes(output));
 assert.ok(!JSON.stringify(proof).includes(item.id));
 await assert.rejects(()=>answer({tamper:true}),/saved_artifact_readback_digest_mismatch/);
 await assert.rejects(()=>answer({expose:true}),/anonymous_artifact_exposed/);
 await assert.rejects(()=>answer({exposeIndex:true}),/anonymous_artifact_index_exposed/);
 await assert.rejects(()=>answer({invalidIndex:true}),/private_artifact_index_invalid/);
});

test('protected project index exposes no private plan and rejects reader mutation',async()=>{
 const id='abcde123-1234-4123-8123-123456789abc',title='Private fixture project';
 const reply=({anon=false,write=false,content=false}={})=>verifyWorkforce({now,token,verifyProjects:true,send:async(url,init)=>{
  if(url.includes('/api/hud/owner/document')||url.includes('/api/hud/projects/documents')||url.includes('/api/hud/projects/revision')||url.endsWith('/api/hud/owner/canonical-assignments'))return new Response(null,{status:init.headers.Authorization?403:401});
  if(url.includes('/api/hud/projects/reports')){
   if(!init.headers.Authorization)return new Response(null,{status:401});
   if(init.method==='POST')return new Response(null,{status:403});
   return Response.json({source:'private_d1_project_reports',project_id:id,project_revision:1,links:[]});
  }
  if(url.endsWith('/api/hud/projects/assignment'))return new Response(null,{status:init.headers.Authorization?403:401});
  if(url.endsWith('/api/hud/projects/knowledge'))return new Response(null,{status:init.headers.Authorization?403:401});
  if(url.endsWith('/api/hud/projects/handoff'))return new Response(null,{status:401});

  if(url.endsWith('/api/hud/projects')){
   if(!init.headers.Authorization)return new Response(null,{status:anon?200:401});
   if(init.method==='POST')return new Response(null,{status:write?200:403});
   return Response.json({source:'private_d1_project_library',observed_at:now,capacity:100,items:[{id,title,priority:'normal',stage:'draft',revision:1,updated_at:now,milestones_total:0,milestones_done:0,...(content?{objective:'private body'}:{})}]});
  }
  if(init.method==='POST'||!init.headers.Authorization)return new Response(null,{status:401});
  return Response.json(base);
 }});
 const value=await reply();assert.equal(value.private_project_library_verified,true);assert.equal(value.private_owner_canonical_assignment_boundary_verified,true);assert.equal(value.private_project_count,1);
 assert(!JSON.stringify(value).includes(title));assert(!JSON.stringify(value).includes(id));
 await assert.rejects(()=>reply({anon:true}),/anonymous_project_library_exposed/);
 await assert.rejects(()=>reply({write:true}),/reader_project_write_not_denied/);
 await assert.rejects(()=>reply({content:true}),/private_project_library_invalid/);
});

test('protected concept library verifies anonymous and reader generation denial without an inference',async()=>{
 const answer=({anon=false,write=false,invalid=false}={})=>verifyWorkforce({now,token,verifyConcepts:true,send:async(url,init)=>{
   if(url.endsWith('/api/hud/tools/concept-images')){
    if(!init.headers.Authorization)return new Response(null,{status:anon?200:401});
    return Response.json({source:'private_d1_concept_images',observed_at:now,items:[],next:null,saved_count:0,saved_limit:100,attempts_rolling_day:0,attempt_limit:12,hold_until:0,stop_open:true,...(invalid?{saved_count:101}:{})});
   }
   if(url.endsWith('/api/hud/owner/concept-image'))return new Response(null,{status:write?200:403});
   if(init.method==='POST'||!init.headers.Authorization)return new Response(null,{status:401});
   return Response.json(base);
 }});
 const value=await answer();assert.equal(value.private_concept_library_verified,true);assert.equal(value.private_concept_saved_count,0);
 await assert.rejects(()=>answer({anon:true}),/anonymous_concept_library_exposed/);
 await assert.rejects(()=>answer({write:true}),/reader_concept_generation_not_denied/);
 await assert.rejects(()=>answer({invalid:true}),/private_concept_library_invalid/);
});

test('protected universal search is private and returns bounded metadata, not prompts',async()=>{
 const empty={items:[],more:false};
 let searchReads=0;
 const answer=({anon=false,invalid=false,mixed=false}={})=>verifyWorkforce({now,token,verifySearch:true,send:async(url,init)=>{
   if(url.includes('/api/hud/search?')){
    if(!init.headers.Authorization)return new Response(null,{status:anon?200:401});
    return Response.json({source:'private_d1_workspace_search',observed_at:now,query:'ROVOR',projects:empty,...(mixed&&++searchReads===1?{}:{knowledge:empty}),jobs:invalid?{items:[{id:'gc-x',title:'Private fixture',employee:'Mike',state:'queued',human_review:'not_recorded',at:now,file_sha:null,file_bytes:null,prompt:'SECRET'}],more:false}:empty,employees:empty,images:empty,models:empty,model_observed_at:null});
   }
   if(init.method==='POST'||!init.headers.Authorization)return new Response(null,{status:401});
   return Response.json(base);
 }});
 const value=await answer();assert.equal(value.private_workspace_search_verified,true);assert.equal(value.workspace_search_known_job_found,null);
 await assert.rejects(()=>answer({anon:true}),/anonymous_workspace_search_exposed/);
 await assert.rejects(()=>answer({invalid:true}),/private_workspace_search_invalid_jobs/);
 const recovered=await answer({mixed:true});assert.equal(recovered.private_workspace_search_verified,true);assert.equal(searchReads,2);
});

test('protected verifier distinguishes exact hosted employee receipts from native ticks and provider contact',async()=>{
 const header={...job,id:'gc-header-fixture',employee:'Mike',title:'Make mobile panel close control notch-safe',created_at:now-2000,
  transport:'hosted_omniroute',provider:'groq',actual_model:'openai/gpt-oss-20b',requested_model:'groq/openai/gpt-oss-20b'};
 const result=await verify({...base,items:[header],execution_transport:'hosted_omniroute'});
 assert.equal(result.native_inference_receipts_matched,0);
 assert.equal(result.hosted_visible_job_receipts_verified,1);
 assert.equal(result.hosted_visible_applied_sources,0);
 assert.equal(result.scoped_mobile_header_task_state,'needs_review');
 assert.equal(result.scoped_mobile_header_receipt_verified,true);
 assert(!JSON.stringify(result).includes(header.id));
 assert(!JSON.stringify(result).includes(header.title));
 const bad=await verify({...base,items:[{...header,requested_model:'groq/other'}],execution_transport:'hosted_omniroute'});
 assert.equal(bad.hosted_visible_job_receipts_verified,0);
 assert.equal(bad.scoped_mobile_header_receipt_verified,false);
 const applied=await verify({...base,items:[{...header,applied_commit:'b'.repeat(40),applied_at:now-100}],execution_transport:'hosted_omniroute'});
 assert.equal(applied.hosted_visible_applied_sources,1);
});


test('native readability artifact projection reports exact provider rule without exposing model prose',()=>{
 const source='a'.repeat(40),path='dashboard/command-center/native-v8-9/operator-workspace.css',before='.rw .ma-row-allowance{grid-column:1/-1;color:#b8cbd4;font-size:11px}';
 const proposal={version:1,base_commit:source,title:'DO NOT EMIT WORKER TITLE',summary:'DO NOT EMIT WORKER SUMMARY',change:{path,blob_sha:'b'.repeat(40),before,after:before.replace('11px','13px')}};
 const projection=scopedNativeReadabilityPatchProjection(JSON.stringify(proposal),source);
 assert.deepEqual(projection,{state:'exact_native_readability_replacement',area:'provider_allowance',source_commit:source,blob_sha:'b'.repeat(40)});
 assert(!JSON.stringify(projection).includes('DO NOT EMIT'));
 const wrong={...proposal,change:{...proposal.change,after:before.replace('11px','9px')}};
 assert.equal(scopedNativeReadabilityPatchProjection(JSON.stringify(wrong),source).state,'not_exact_native_readability_replacement');
 assert.equal(scopedNativeReadabilityPatchProjection('private unrelated model prose',source).state,'schema_or_source_mismatch');
});
test('protected header artifact projection exposes only exact public-safe declaration, never arbitrary model text',()=>{
 const source='a'.repeat(40),path='dashboard/command-center/native-v8-9/hud-mobile.css';
 const before='padding:calc(10px + env(safe-area-inset-top,0px)) 16px 11px!important;';
 const after='padding:calc(10px + env(safe-area-inset-top,0px)) max(16px,env(safe-area-inset-right,0px)) 11px max(16px,env(safe-area-inset-left,0px))!important;';
 const proposal={version:1,base_commit:source,title:'DO NOT EMIT MODEL TITLE',summary:'DO NOT EMIT MODEL SUMMARY',change:{path,blob_sha:'b'.repeat(40),before,after}};
 const body=JSON.stringify(proposal);
 const valid=scopedHeaderPatchProjection(body,source);
 assert.deepEqual(valid,{state:'exact_public_header_declaration',format:'json',variant:'strict',source_commit:source,blob_sha:'b'.repeat(40),before,after});
 assert(!JSON.stringify(valid).includes('DO NOT EMIT'));
 const fenced=scopedHeaderPatchProjection('```json\n'+body+'\n```',source);
 assert.equal(fenced.format,'fenced_json');assert.equal(fenced.state,valid.state);
 const invalid=scopedHeaderPatchProjection('private arbitrary response that must never be printed',source);
 assert.deepEqual(invalid,{state:'invalid_json_or_extra_text',format:'json'});
 const wrong=scopedHeaderPatchProjection(JSON.stringify({...proposal,change:{...proposal.change,after:'padding:0!important;'}}),source);
 assert.deepEqual(wrong,{state:'not_exact_safe_declaration',format:'json'});
 const full=scopedHeaderPatchProjection(JSON.stringify({...proposal,change:{...proposal.change,before:'#screen .drawer header{\n'+before+'\n}',after:'#screen .drawer header{\n'+after+'\n}'}}),source);
 assert.equal(full.state,'exact_public_header_declaration');assert.equal(full.before,before);assert.equal(full.after,after);
 assert.match(full.before_rule_sha256,/^[a-f0-9]{64}$/);
 const multi=scopedHeaderPatchProjection(JSON.stringify({...proposal,change:{...proposal.change,before:'#screen .drawer header{\n'+before+'\ncolor:red;\n}',after:'#screen .drawer header{\n'+after+'\ncolor:blue;\n}'}}),source);
 assert.deepEqual(multi,{state:'complete_rule_not_safe',format:'json'});
 const escaped=scopedHeaderPatchProjection(JSON.stringify({...proposal,change:{...proposal.change,before:'#screen .drawer header{\\n'+before+'\\n}',after:'#screen .drawer header{\\n'+after+'\\n}'}}),source);
 assert.equal(escaped.state,'exact_public_header_declaration');assert.equal(escaped.before_rule_sha256,full.before_rule_sha256);
 assert.equal(scopedHeaderPatchProjection(JSON.stringify({...proposal,change:{...proposal.change,path:'.github/workflows/private.yml'}}),source).state,'schema_or_source_mismatch');
 const simple=scopedHeaderPatchProjection('```json\n'+JSON.stringify({before,after})+'\n```',source);
 assert.deepEqual(simple,{state:'exact_public_header_declaration',format:'fenced_json',variant:'bounded_before_after',source_commit:source,blob_sha:null,before,after});
 const nested=scopedHeaderPatchProjection(JSON.stringify({change:{before,after,path}}),source);
 assert.equal(nested.state,'exact_public_header_declaration');
 const unique=scopedHeaderPatchProjection(JSON.stringify({previous_padding:before,proposed_padding:after}),source);
 assert.equal(unique.state,'exact_public_header_declaration');assert.equal(unique.variant,'bounded_unique_literals');
 const conflict=scopedHeaderPatchProjection(JSON.stringify({previous_padding:before,proposed_padding:after,alternate:after.replace('max(16px,','calc(16px + ').replace('max(16px,','calc(16px + ')}),source);
 assert.notEqual(conflict.state,'exact_public_header_declaration');
 for(const malformed of [{before,after,path:'.github/workflows/private.yml'},{before,after,base_commit:'f'.repeat(40)},{before,after,change:{before,after}}])assert.equal(scopedHeaderPatchProjection(JSON.stringify(malformed),source).state,'schema_or_source_mismatch');
});

test('actual drawer artifact projection exposes only the exact approved public declaration',()=>{
 const source='a'.repeat(40),path='dashboard/command-center/native-v8-9/hud-mobile.css';
 const before='padding:16px 14px 32px!important;',after='padding:16px max(14px, env(safe-area-inset-right, 0px)) max(32px, env(safe-area-inset-bottom, 0px)) max(14px, env(safe-area-inset-left, 0px))!important;';
 const proposal={version:1,base_commit:source,title:'PRIVATE MODEL TITLE',summary:'PRIVATE MODEL SUMMARY',change:{path,blob_sha:'b'.repeat(40),before,after}};
 const result=scopedDrawerPatchProjection('```json\n'+JSON.stringify(proposal)+'\n```',source);
 assert.deepEqual(result,{state:'exact_public_drawer_declaration',source_commit:source,blob_sha:'b'.repeat(40),before,after});
 assert(!JSON.stringify(result).includes('PRIVATE MODEL'));
 assert.equal(scopedDrawerPatchProjection(JSON.stringify({...proposal,change:{...proposal.change,after:'padding:0!important;'}}),source).state,'not_exact_safe_declaration');
 assert.equal(scopedDrawerPatchProjection(JSON.stringify({...proposal,change:{...proposal.change,path:'.github/workflows/x.yml'}}),source).state,'schema_or_source_mismatch');
});

test('footer evidence permits only exact scoped public CSS and fixed Walter diagnostic',()=>{
 const source='a'.repeat(40),path='dashboard/command-center/native-v8-9/hud-mobile.css',before='padding:9px 14px calc(11px + env(safe-area-inset-bottom,0px))!important;',after='padding:9px max(14px, env(safe-area-inset-right,0px)) calc(11px + env(safe-area-inset-bottom,0px)) max(14px, env(safe-area-inset-left,0px))!important;';
 const raw=JSON.stringify({version:1,base_commit:source,title:'PRIVATE TITLE',summary:'PRIVATE SUMMARY',change:{path,blob_sha:'b'.repeat(40),before,after}});
 const result=scopedFootnotePatchProjection(raw,source);assert.deepEqual(result,{state:'exact_public_footnote_declaration',source_commit:source,blob_sha:'b'.repeat(40),before,after});
 assert(!JSON.stringify(result).includes('PRIVATE'));
 assert.equal(reviewFormat('ESCALATE\nConcrete reason that is not logged.'),'explicit_escalation');
 assert.equal(reviewFormat('ACCEPT\nReason text.\nAdditional line'),'accept_format_invalid');
 assert.equal(reviewFormat('ACCEPT\n\nConcrete reason.'),'accept_normalizable');
 assert.equal(reviewFormat('ACCEPT: Concrete reason.'),'accept_normalizable');
 assert.equal(reviewFormat('ACCEPT with reservations: concrete reason.'),'accept_format_invalid');
 assert.equal(reviewFormat('ACCEPT\nESCALATE due to unsafe change.'),'accept_format_invalid');
 assert.equal(reviewFormat('other private content'),'noncanonical');
});

test('protected saved file verifier checks the exact playable portfolio HTML and anonymous denial',async()=>{
 const id='motion-edition-'+'a'.repeat(32),output='<html><body>'+('original fixture '.repeat(100))+'</body></html>',bytes=new TextEncoder().encode(output);
 const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 const path='/api/hud/projects/website-preview/a8c81b20-2dd6-4cf6-a839-881339d22901/'+id+'/'+sha;
 const reply=({exposed=false,tamper=false}={})=>verifyWorkforce({now,token,verifyArtifact:true,send:async(url,init)=>{
  const file=url.endsWith(path+'?download=1'),index=url.endsWith('/artifacts');
  if(!init.headers.Authorization||init.method==='POST')return new Response(file&&exposed?output:null,{status:file&&exposed?200:401});
  if(index)return Response.json({source:'private_d1_artifact_index',observed_at:now,query:'',next:null,items:[{id,title:'ROVOR motion portfolio · original studio edition',employee:'ROVOR Studio',artifact_type:'portfolio_html',portfolio_preview:path,finished_at:now-1,human_review:'not_recorded',output_sha256:sha,bytes:bytes.length}]});
  if(file)return new Response(tamper?output+'bad':output,{headers:{'Content-Type':'text/html; charset=utf-8','Content-Disposition':'attachment; filename="rovor-studio-motion-portfolio.html"','X-ROVOR-Artifact-SHA256':sha,'Cache-Control':'private, no-store'}});
  return Response.json(base);
 }});
 assert.equal((await reply()).private_saved_artifact_verified,true);
 await assert.rejects(()=>reply({exposed:true}),/anonymous_artifact_exposed/);
 await assert.rejects(()=>reply({tamper:true}),/saved_artifact_readback_digest_mismatch/);
});

test('artifact coaching names exactly what the sandbox accepts and only for the requested format',async()=>{
 const {spawnSync}=await import('node:child_process');
 const t=await import('../integrations/hud-cloud/native-python-tools.mjs');
 const route={provider:'groq',route:'groq/openai/gpt-oss-20b',actual_model:'openai/gpt-oss-20b'},id='gc-native-python-'+'a'.repeat(32);
 const prep=(kind,brief)=>t.prepareNativePythonRequest({id,prompt:t.nativePythonPrompt(kind,brief)},route);
 const sys=(kind,brief='Create a simple launch overview.')=>{const r=prep(kind,brief);assert.equal(r.request.messages[1].content,t.nativePythonPrompt(kind,brief));return r.request.messages[0].content;};
 const csv=sys('csv'),html=sys('html'),svg=sys('svg');
 assert.match(csv,/csv\.writer/);assert.doesNotMatch(csv,/viewBox|flex-wrap/);
 assert.match(html,/flex-wrap/);assert.doesNotMatch(html,/viewBox|csv\.writer/);
 assert.match(svg,/stroke-dasharray/);assert.doesNotMatch(svg,/flex-wrap|csv\.writer/);
 for(const s of [csv,html,svg]){assert.match(s,/exactly once, with no accompanying message/);assert.match(s,/starting with _/);assert(s.length<2400,String(s.length));}
 assert.match(sys('html','Walter: create a distinct HTML companion for Creative Production. A simple overview.'),/HTML comments/);
 assert.match(sys('svg','Walter: create a distinct SVG companion for Creative Production. Original editorial artwork.'),/stroke-dasharray/);
 assert.match(sys('csv','Create a blank budget template and calculate the total amount.\nTransport: verified_csv_source_v1'),/starting with _/);
 assert.match(sys('csv','Create an editable handoff crosswalk worksheet with column names role, verification, approved_by. Leave approval blank until verified.\nTransport: verified_csv_source_v1'),/plain number like -12\.5/);
 const lists={SAFE_HTML:t.SANDBOX_HTML_TAGS,HTML_ATTRS:t.SANDBOX_HTML_ATTRS.replace(/ style$/,''),SVG_TAGS:t.SANDBOX_SVG_TAGS,SVG_ATTRS:t.SANDBOX_SVG_ATTRS};
 const check=`import importlib.util,json,sys
s=importlib.util.spec_from_file_location("runner","integrations/hud-cloud/vps-sandbox/runner.py");m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
for k,v in json.load(sys.stdin).items(): assert set(v.split())==set(getattr(m,k)),k
for n in "append extend join split strip replace format items keys values get upper lower title zfill startswith endswith".split(): assert n in m.SAFE_ATTRIBUTES,n
for n in "partition removeprefix most_common days hour".split(): assert n not in m.SAFE_ATTRIBUTES,n
for n in "type input help object open dir vars exit eval exec compile getattr super".split(): assert n in m.DENIED,n
assert m.source_valid('import csv, io; buffer = io.StringIO(); writer = csv.writer(buffer); writer.writerow(["column1","column2"]); print(buffer.getvalue(), end="")')
assert m.output_valid(b'a,b\\n-12.5,N/A\\n','csv') and not m.output_valid(b'a,b\\n-,x\\n','csv')
assert m.output_valid(b'<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>t</title></head><body><p>x</p></body></html>','html')
assert m.output_valid(b'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 10 10"><defs><linearGradient id="id"/></defs><rect fill="url(#id)"/><text>a &amp; b</text></svg>','svg')`;
 const r=spawnSync('python3',['-B','-c',check],{input:JSON.stringify(lists),encoding:'utf8',cwd:new URL('..',import.meta.url)});
 assert.equal(r.status,0,r.stderr);
});
