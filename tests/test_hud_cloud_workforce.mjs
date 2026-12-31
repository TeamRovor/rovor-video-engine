import './test_hud_native_python.mjs';
import './test_hud_project_delivery_packet.mjs';
import './test_hud_project_website_preview.mjs';
import './test_hud_terminal_preview.mjs';
import './test_hud_business_template_context.mjs';
import './test_hud_public_terminal.mjs';
import './test_hud_hosted_bootstrap.mjs';
import './test_hud_artifact_docx.mjs';
import './test_hud_public_research.mjs';
import './test_hud_public_research_assignment.mjs';
import {ensureRovorProjectFromVerifiedWork,ensureClientOperationsFromVerifiedWork,CLIENT_OPERATIONS_PROJECT} from '../integrations/hud-cloud/project-library.mjs';
import './test_hud_hosted_workforce.mjs'; // Protected release suite: private Railway claim/result and permanent allowlist.
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {generateKeyPairSync,createHash} from 'node:crypto';
import {intake,control,status,draft,review,tick,queueNaturalWork,naturalWorkRole,cancelQueuedWorkforce,typedWorkRequestStatus,maintainPendingTypedWork,queueInitialBusinessProject,hostedPriorityJob} from '../integrations/hud-cloud/approved-workforce.mjs';
import worker,{handle} from '../integrations/hud-cloud/worker.mjs';
import {verifyWorkforce,verifyNormalBrowserWorkflows} from '../integrations/hud-cloud/verify-cloud-workforce.mjs';
import {queueHostedOnce,planOwnerSelectedPilot,checkOperatorContext} from '../tools/cloud_gemini_workforce_control.mjs';

const now=Date.parse('2026-11-11T02:05:00.000Z');
const model='gemini-3.5-flash-lite';
const writer='w'.repeat(40),reader='r'.repeat(40);
const job={id:'gc-new-reviewable-job-v2',task_id:'new-owner-approved-pilot',
 employee:'Saul',kind:'research',title:'Draft a small website service brief',
 prompt:'Write one short, specific public small-business website brief for owner review.',
 source_commit:'a'.repeat(40),data_class:'public_repository'};
const packet={approval:'trusted_canonical_owner_approval_v1',revision:'v2',job};
const origin='https://rovor.example';
function setup(){
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 const DB={prepare(sql){
  const stmt=db.prepare(sql);let args=[];
  const handle={bind(...values){args=values;return handle;},
   async first(){return stmt.get(...args)||null;},
   async all(){return {results:stmt.all(...args)};},
   async run(){if(/^\s*SELECT\b/i.test(sql))return {results:stmt.all(...args),meta:{changes:0}};const result=stmt.run(...args);return {meta:{changes:Number(result.changes)}};}};
  return handle;
 },async batch(statements){db.exec('BEGIN');try{
  const rows=[];for(const stmt of statements)rows.push(await stmt.run());
  db.exec('COMMIT');return rows;
 }catch(e){db.exec('ROLLBACK');throw e;}}};
 const env={DB,GEMINI_API_KEY:'g'.repeat(38),
  ROVOR_GEMINI_FREE_TIER_VERIFIED:'confirmed',
  HUD_READER_TOKEN:reader,HUD_WRITER_TOKEN:writer};
 return {db,DB,env};
}
test('unknown hosted attempt exposes only the authorized route and lease, never a receipt or credential',async()=>{
 const s=setup();
 assert.equal((await intake(s.DB,packet,now)).status,201);
 s.db.prepare("UPDATE hud_cloud_workforce_jobs SET state='uncertain',started_at=?,finished_at=?,error_code='chat_upstream_unavailable' WHERE id=?").run(now+1000,now+76000,job.id);
 const candidate='groq/openai/gpt-oss-20b',digest='f'.repeat(64),connection='private-connection-not-to-expose',authorized=now+1000,expires=authorized+120000;
 s.db.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(job.id,digest,expires,candidate,'groq','openai/gpt-oss-20b',connection,authorized);
 const expected={source:'authorized_hosted_claim',requested_route:candidate,provider:'groq',authorized_at:authorized,lease_expires_at:expires,lease_expired:true};
 const report=(await status(s.DB,expires+1,true)).body,record=report.items.find(x=>x.id===job.id),detail=(await draft(s.DB,job.id)).body;
 assert.deepEqual(record.hosted_attempt,expected);assert.deepEqual(detail.hosted_attempt,expected);
 for(const row of [record,detail]){
  assert.equal(row.state,'uncertain');assert.equal(row.output_sha256,null);
  for(const key of ['claim_route','claim_provider','claim_authorized_at','claim_expires_at','lease_digest','connection_id'])assert(!Object.hasOwn(row,key),key);
  assert(!JSON.stringify(row).includes(digest));assert(!JSON.stringify(row).includes(connection));
 }
 s.db.prepare("UPDATE hud_hosted_workforce_claims SET route='groq/bad route' WHERE job_id=?").run(job.id);
 assert.equal((await status(s.DB,expires+1,true)).body.items.find(x=>x.id===job.id).hosted_attempt,undefined);
 assert.equal((await draft(s.DB,job.id)).body.hosted_attempt,undefined);
});
function approved(s){
 s.db.prepare('INSERT INTO hud_gemini_model_health(model,last_success_at,success_count) VALUES(?,?,1)')
  .run(model,now-1000);
}
function google(sendCalls,upstream=200){
 return async (url,options)=>{
  sendCalls.push({url,method:options.method});
  assert.match(url,/^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models/);
  if(options.method==='GET')return Response.json({models:[
   {name:'models/'+model,supportedGenerationMethods:['generateContent']}
  ]});
  assert.equal(options.method,'POST');
  assert.match(url,new RegExp(model.replaceAll('.','\\.')+':generateContent$'));
  assert.equal(options.headers['x-goog-api-key'],'g'.repeat(38));
  if(upstream!==200)return new Response('',{status:upstream});
  return Response.json({candidates:[{finishReason:'STOP',content:{parts:[
   {text:'A concrete proposed website brief for owner review.'}]}}],
   usageMetadata:{promptTokenCount:18,candidatesTokenCount:12}});
 };
}
const jsonRequest=(path,token,method='GET',body=null)=>new Request(origin+path,{
 method,headers:{...(token?{Authorization:'Bearer '+token}:{}),
  ...(body?{'Content-Type':'application/json'}:{}),
  ...(path==='/api/hud/workforce/review'?{Origin:origin}:{})},
 body:body?JSON.stringify(body):undefined
});

test('STOP starts disabled, immutable canonical intake deduplicates, and public status hides prompts',async()=>{
 const s=setup();
 assert.equal((await status(s.DB)).body.enabled,false);
 assert.equal((await tick(s.env,now,()=>{throw Error('never call');})).body.state,'stopped');
 assert.equal((await intake(s.DB,{...packet,unknown:1},now)).status,400);
 assert.equal((await intake(s.DB,{...packet,revision:'v1'},now)).status,400,'already attempted v1 cannot be submitted');
 assert.equal((await intake(s.DB,{...packet,job:{...job,prompt:'A'.repeat(4001)}},now)).status,400);
 assert.equal((await intake(s.DB,packet,now)).status,201);
 assert.equal((await intake(s.DB,packet,now)).body.duplicate,true);
 assert.equal((await intake(s.DB,{...packet,job:{...job,title:'tampered'}},now)).status,409);
 assert.equal((await intake(s.DB,{...packet,revision:'v3'},now)).status,409);
 const overview=(await status(s.DB)).body;
 assert.equal(overview.items[0].state,'queued');
 assert.equal(overview.items[0].human_review,'not_recorded');
 assert.equal(overview.items[0].tokens_input,null);
 assert.equal(overview.items[0].tokens_output,null);
 assert(!JSON.stringify(overview).includes(job.prompt));
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,1);
});

test('one real Gemini-model mock reply advances D1 and leaves exact private owner-review draft',async()=>{
 const s=setup();approved(s);
 await intake(s.DB,packet,now);await control(s.DB,true);
 const calls=[];
 const result=await tick(s.env,now,google(calls));
 assert.equal(result.status,200);
 assert.deepEqual({state:result.body.state,dispatched:result.body.dispatched,
  inference_completed:result.body.inference_completed},
 {state:'needs_review',dispatched:1,inference_completed:true});
 assert.equal(calls.filter(c=>c.method==='POST').length,1);
 const row=(await draft(s.DB,job.id)).body;
 assert.match(row.output,/concrete proposed website brief/);
 assert.match(row.output_sha256,/^[a-f0-9]{64}$/);
 assert.equal(row.human_review,'not_recorded');
 const usage=s.db.prepare('SELECT attempts,completed,input_tokens,output_tokens FROM hud_gemini_chat_model_usage WHERE model=?').get(model);
 assert.equal(usage.completed,1);
 assert.equal(usage.input_tokens,18);
 assert.equal(result.body.tokens_input,18);
 assert.equal(result.body.tokens_output,12);
 const exact=(await status(s.DB)).body.items.find(x=>x.id===job.id);
 assert.equal(exact.provider,'google-gemini-cloud');
 assert.equal(exact.requested_model,model);
 assert.equal(exact.tokens_input,18);
 assert.equal(exact.tokens_output,12);
 assert.equal(row.tokens_input,18);
 assert.equal(row.tokens_output,12);
 const exactRow=s.db.prepare('SELECT * FROM hud_cloud_workforce_usage WHERE job_id=?').get(job.id);
 assert.equal(exactRow.output_sha256,row.output_sha256);
 assert.equal(exactRow.actual_model,model);
 assert.equal((await tick(s.env,now+1000,google(calls))).body.dispatched,0);
 assert.equal(calls.filter(c=>c.method==='POST').length,1,'no completed-job replay');
 assert.equal((await review(s.DB,{job_id:job.id,verdict:'passed',output_sha256:'0'.repeat(64)},now+2400)).status,409);
 const first=await review(s.DB,{job_id:job.id,verdict:'passed',output_sha256:row.output_sha256},now+2500);
 assert.equal(first.body.human_review,'passed');
 assert.equal(first.body.output_sha256,row.output_sha256);
 assert.equal((await review(s.DB,{job_id:job.id,verdict:'failed',output_sha256:row.output_sha256},now+3500)).status,409);
 assert.equal((await draft(s.DB,job.id)).body.human_review,'passed');
});

test('unknown entitlement, missing canary and STOP cannot claim or spend',async()=>{
 const s=setup();await intake(s.DB,packet,now);
 await control(s.DB,true);
 const never=()=>{throw Error('no provider call allowed');};
 assert.equal((await tick(s.env,now,never)).body.state,'model_reply_evidence_missing');
 assert.equal(s.db.prepare('SELECT state FROM hud_cloud_workforce_jobs').get().state,'queued');
 approved(s);s.env.ROVOR_GEMINI_FREE_TIER_VERIFIED='unverified';
 assert.equal((await tick(s.env,now,never)).body.state,'free_tier_not_attested');
 await control(s.DB,false);
 assert.equal((await tick(s.env,now,never)).body.state,'stopped');
});

test('upstream 429 becomes a nonreplayed failed attempt; no invented completed draft',async()=>{
 const s=setup();approved(s);await intake(s.DB,packet,now);await control(s.DB,true);
 const calls=[];
 const result=await tick(s.env,now,google(calls,429));
 assert.equal(result.body.dispatched,1);
 assert.equal(result.body.state,'failed');
 assert.equal((await draft(s.DB,job.id)).body.output,null);
 assert.equal((await review(s.DB,{job_id:job.id,verdict:'passed',output_sha256:'0'.repeat(64)},now+10)).status,409);
 assert.equal((await tick(s.env,now+5000,google(calls))).body.dispatched,0);
 assert.equal(calls.filter(c=>c.method==='POST').length,1);
});

test('new workforce endpoints distinguish writer, reader and owner same-origin review',async()=>{
 const s=setup();
 assert.equal((await handle(jsonRequest('/api/hud/workforce/status',null),s.env,now)).status,401);
 assert.equal((await handle(jsonRequest('/api/hud/workforce/intake',reader,'POST',packet),s.env,now)).status,401);
 assert.equal((await handle(jsonRequest('/api/hud/workforce/intake',writer,'POST',packet),s.env,now)).status,201);
 assert.equal((await handle(jsonRequest('/api/hud/workforce/status',reader),s.env,now)).status,200);
 assert.equal((await handle(jsonRequest('/api/hud/workforce/draft/'+job.id,reader),s.env,now)).status,200);
 assert.equal((await handle(jsonRequest('/api/hud/workforce/review',writer,'POST',
  {job_id:job.id,verdict:'passed',output_sha256:'0'.repeat(64)}),s.env,now)).status,401);
 assert.equal((await handle(jsonRequest('/api/hud/workforce/review',reader,'POST',
  {job_id:job.id,verdict:'passed',output_sha256:'0'.repeat(64)}),s.env,now)).status,403);
 assert.equal((await handle(jsonRequest('/api/hud/workforce/control',reader,'POST',
  {enabled:true}),s.env,now)).status,401);
 assert.equal((await handle(jsonRequest('/api/hud/workforce/control',writer,'POST',
  {enabled:true}),s.env,now)).status,200);
});

test('existing native Cloudflare cron honors STOP and runs at most one approved Gemini job',async t=>{
 const s=setup();
 const calls=[];
 t.mock.method(globalThis,'fetch',google(calls));
 await intake(s.DB,packet,Date.now()-2000);
 // Cron is a no-op while STOP is closed, even with a queued job.
 const scheduledAt=Date.now()-1000;
 await worker.scheduled({scheduledTime:scheduledAt},s.env);
 const first=(await status(s.DB)).body.native_schedule.last_tick;
 assert.equal(first.scheduled_at,scheduledAt);
 assert.equal(first.result_state,'stopped');
 assert.equal(first.dispatch_reported,0);
 assert.equal(first.inference_completed,0);
 assert.equal(calls.length,0);
 assert.equal((await draft(s.DB,job.id)).body.state,'queued');
 s.db.prepare('INSERT INTO hud_gemini_model_health(model,last_success_at,success_count) VALUES(?,?,1)')
  .run(model,Date.now()-1000);
 await control(s.DB,true);
 await worker.scheduled({scheduledTime:scheduledAt+1},s.env);
 const result=(await draft(s.DB,job.id)).body;
 assert.equal(result.state,'needs_review');
 assert.match(result.output_sha256,/^[a-f0-9]{64}$/);
 assert.equal(calls.filter(x=>x.method==='POST').length,1);
 await worker.scheduled({scheduledTime:scheduledAt+2},s.env);
 assert.equal(calls.filter(x=>x.method==='POST').length,1,'cron never replays a completed task');
 const observed=(await status(s.DB)).body.native_schedule.recent_ticks;
 assert.equal(observed.length,3);
 const completion=observed.find(x=>x.inference_completed===1);
 assert.equal(completion.job_id,job.id);
 assert.equal(completion.result_state,'needs_review');
 assert.equal(completion.dispatch_reported,1);
 assert.equal(observed.filter(x=>x.dispatch_reported===1).length,1);
 assert(!JSON.stringify(observed).includes(job.prompt));
 assert(!JSON.stringify(observed).includes(result.output));
 await handle(jsonRequest('/api/hud/workforce/tick',writer,'POST'),s.env,Date.now(),google(calls));
 assert.equal((await status(s.DB)).body.native_schedule.recent_ticks.length,3,'manual tick never impersonates native clock');
 await control(s.DB,false);
});

test('new v2 business candidate remains unapproved in git, but an owner-selected dispatch scopes just its exact job',async()=>{
 const tasks=JSON.parse(readFileSync(new URL('../coordination/tasks.json',import.meta.url),'utf8'));
 const routing=JSON.parse(readFileSync(new URL('../coordination/work-routing.json',import.meta.url),'utf8'));
 const id='cloud-gemini-website-offer-pilot-20261110';
 const source=tasks.tasks.find(t=>t.id===id);
 assert.equal(source.cloud_inference.revision,'v2');
 assert.equal(source.cloud_inference.approved_for_cloud,false);
 const commit='c'.repeat(40);
 const selected=await planOwnerSelectedPilot(tasks,routing,commit,id,'v2');
 assert.equal(selected.employee,'Gus');
 assert.equal(selected.kind,'plan');
 assert.equal(selected.task_id,id);
 assert.equal(selected.source_commit,commit);
 assert.match(selected.id,/^gc-[a-f0-9]{48}$/);
 assert.equal(source.cloud_inference.approved_for_cloud,false,'no source-side approval mutation');
 await assert.rejects(()=>planOwnerSelectedPilot(tasks,routing,commit,id,'v1'),
   /new_unapproved_canonical_candidate_required/);
 await assert.rejects(()=>planOwnerSelectedPilot(tasks,routing,commit,'saul-cloud-inquiry-copy-20261025','v1'),
   /new_unapproved_canonical_candidate_required/);
 assert.equal(await checkOperatorContext({GITHUB_REPOSITORY:'TeamRovor/rovor-video-engine',
  GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',
  ROVOR_HUD_READER_TOKEN:reader,ROVOR_HUD_WRITER_TOKEN:writer}),true);
 await assert.rejects(()=>checkOperatorContext({GITHUB_REPOSITORY:'TeamRovor/rovor-video-engine',
  GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',
  ROVOR_HUD_READER_TOKEN:reader,ROVOR_HUD_WRITER_TOKEN:writer}),
  /owner_workflow_requires_trusted_main_dispatch/);
});

test('persistent STOP flipped after atomic claim prevents upstream Gemini request and never replays',async()=>{
 const s=setup();
 approved(s);await intake(s.DB,packet,now);await control(s.DB,true);
 const original=s.DB.prepare.bind(s.DB);
 let stoppedAfterClaim=false;
 s.DB.prepare=sql=>{
  const statement=original(sql);
  if(!sql.startsWith("UPDATE hud_cloud_workforce_jobs SET state='running'"))return statement;
  return {bind(...values){
   const bound=statement.bind(...values);
   return {...bound,async first(){
    const row=await bound.first();
    if(row){s.db.prepare('UPDATE hud_cloud_workforce_control SET enabled=0 WHERE id=1').run();
      stoppedAfterClaim=true;}
    return row;
   }};
  }};
 };
 const never=()=>{throw Error('STOP must prevent upstream inference');};
 const attempt=await tick(s.env,now,never);
 assert.equal(stoppedAfterClaim,true);
 assert.equal(attempt.status,200);
 assert.equal(attempt.body.state,'stopped_after_claim');
 assert.equal(attempt.body.dispatched,0);
 assert.equal(s.db.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(job.id).state,'failed');
 assert.equal(s.db.prepare('SELECT error_code FROM hud_cloud_workforce_jobs WHERE id=?').get(job.id).error_code,'stopped_after_claim');
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_gemini_chat_model_usage').get().n,0);
 await control(s.DB,true);
 const second=await tick(s.env,now+1000,never);
 assert.equal(second.body.dispatched,0,'STOP-aborted job is permanently consumed');
});

test('GitHub owner pilot form pre-fills only a new unapproved candidate and never defaults to inference',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/cloud-gemini-workforce.yml',import.meta.url),'utf8');
 assert.match(workflow,/task_id:[\s\S]*?default: cloud-gemini-website-offer-pilot-20261110/);
 assert.match(workflow,/revision:[\s\S]*?default: v2/);
 assert.match(workflow,/action:[\s\S]*?default: status/);
 assert.match(workflow,/confirm_owner_approval:[\s\S]*?default: false/);
 const operator=readFileSync(new URL('../tools/cloud_gemini_workforce_control.mjs',import.meta.url),'utf8');
 assert.match(operator,/available_unapproved_candidates:ownerCandidates/);
 assert.match(operator,/requires_explicit_owner_selection:true/);
});


test('standing plan requires separate owner PASS, then native ticks refill fresh GitHub work without manual launches',async()=>{
 const s=setup(),commit='b'.repeat(40);
 approved(s);
 // A writer cannot arm a recurring plan using a one-shot permit alone.
 assert.equal((await control(s.DB,true,commit,now)).status,409);
 assert.equal((await status(s.DB)).body.enabled,false);
 await intake(s.DB,packet,now-2000);
 await control(s.DB,true);
 const pilotCalls=[];
 await tick(s.env,now,google(pilotCalls));
 const completed=(await draft(s.DB,job.id)).body;
 assert.equal(completed.state,'needs_review');
 await control(s.DB,false);
 assert.equal((await control(s.DB,true,commit,now+1000)).status,409);
 assert.equal((await review(s.DB,{job_id:job.id,verdict:'passed',
  output_sha256:completed.output_sha256},now+1000)).status,200);
 const started=await control(s.DB,true,commit,now+2000);
 assert.equal(started.status,200);
 assert.equal(started.body.recurring_authorized,true);
 assert.equal(started.body.expires_at,now+2000+7*86400000);
 // Trusted discovery records contain untrusted text; never send that body
 // to Gemini, and never permit a proposal to decide its own approval.
 const insert=s.db.prepare(`INSERT INTO hud_auto_discovery_inbox
   (id,discovery_key,day_id,created_at,content,priority,state)
   VALUES (?,?,?,?,?,?,'pending_review')`);
 insert.run('disc-1','run-1234',Math.floor(now/86400000),now,
  'untrusted discovery text: NEVER SEND TO MODEL',95);
 insert.run('disc-2','issue-1235',Math.floor(now/86400000),now,
  'private data must never be copied',75);
 insert.run('disc-stale','run-9999',Math.floor(now/86400000)-3,now-3*86400000,
  'stale evidence',100);
 const calls=[],githubCalls=[];
 const pem=generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs1',format:'pem'});
 Object.assign(s.env,{ROVOR_GITHUB_APP_ID:'123',ROVOR_GITHUB_INSTALLATION_ID:'456',
  ROVOR_GITHUB_APP_PRIVATE_KEY:pem});
 const send=async(url,options)=>{
   if(url.startsWith('https://api.github.com/')){
    githubCalls.push(url);assert.equal(options.redirect,'manual');
    if(url.endsWith('/access_tokens'))return Response.json({
     token:'test-scoped-installation-token-123456789',
     permissions:{contents:'read',issues:'read',pull_requests:'read',actions:'read',metadata:'read'},
     expires_at:new Date(now+1800000).toISOString()
    },{status:201});
    assert.equal(options.method,'GET');
    if(url.endsWith('/actions/runs/1234'))return Response.json({
     id:1234,name:'Expected CI',head_branch:'main',event:'workflow_dispatch',
     conclusion:'failure',status:'completed',created_at:new Date(now-1000).toISOString()
    });
    if(url.endsWith('/issues/1235'))return Response.json({
     number:1235,state:'open',labels:[{name:'bug'}],assignees:[],title:'Bounded issue'
    });
    throw Error('unexpected GitHub fetch');
   }
   if(options.method==='POST'){
    assert(!options.body.includes('NEVER SEND TO MODEL'));
    assert(!options.body.includes('private data must never be copied'));
    assert.match(options.body,/ROVOR verified GitHub discovery/);
    assert.match(options.body,/You cannot browse this URL/);
   }
   return google(calls)(url,options);
 };
 const first=await tick(s.env,now+61000,send);
 assert.equal(first.body.state,'needs_review');
 assert.match(first.body.id,/^gc-rec-[a-f0-9]{48}$/);
 const saved=s.db.prepare('SELECT * FROM hud_cloud_workforce_jobs WHERE id=?').get(first.body.id);
 assert.equal(saved.task_id,'cloud-discovery-run-1234');
 assert.equal(saved.employee,'Mike');
 assert.equal(saved.source_commit,commit);
 assert.equal(saved.human_review,'not_recorded');
 assert.match(saved.prompt,/actions\/runs\/1234/);
 assert(!saved.prompt.includes('NEVER SEND TO MODEL'));
 const next=await tick(s.env,now+121000,send);
 assert.equal(next.body.state,'needs_review');
 assert.notEqual(next.body.id,first.body.id);
 assert.equal(s.db.prepare('SELECT task_id FROM hud_cloud_workforce_jobs WHERE id=?').get(next.body.id).task_id,
  'cloud-discovery-issue-1235');
 const noMore=await tick(s.env,now+181000,send);
 assert.equal(noMore.body.dispatched,0);
 assert.equal(calls.filter(c=>c.method==='POST').length,2);
 assert.equal(githubCalls.length,4,'each discovery uses one scoped token and one fixed metadata read');
 assert.equal(s.db.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE id LIKE 'gc-rec-%'").get().n,2);
 // STOP disarms standing approval; new discoveries cannot run on a transient
 // one-shot permit. The consumed discovery keys remain immutable.
 await control(s.DB,false);
 assert.equal(s.db.prepare('SELECT active FROM hud_cloud_workforce_series WHERE id=1').get().active,0);
 insert.run('disc-3','pr-2345',Math.floor(now/86400000),now+180000,'new evidence',55);
 await control(s.DB,true);
 const stoppedSeries=await tick(s.env,now+241000,send);
 assert.equal(stoppedSeries.body.dispatched,0);
 assert.equal(s.db.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE id LIKE 'gc-rec-%'").get().n,2);
});

test('expired standing plan automatically closes STOP gate before dispatch',async()=>{
 const s=setup();
 approved(s);
 await intake(s.DB,packet,now);
 await control(s.DB,true);
 await tick(s.env,now,google([]));
 const completed=(await draft(s.DB,job.id)).body;
 await control(s.DB,false);
 await review(s.DB,{job_id:job.id,verdict:'passed',
  output_sha256:completed.output_sha256},now+1000);
 const armed=await control(s.DB,true,'c'.repeat(40),now+2000);
 assert.equal(armed.status,200);
 const calls=[];
 const expired=await tick(s.env,armed.body.expires_at,google(calls));
 assert.equal(expired.body.state,'standing_approval_expired');
 assert.equal(expired.body.dispatched,0);
 assert.equal(calls.length,0);
 assert.equal((await status(s.DB)).body.enabled,false);
 assert.equal(s.db.prepare('SELECT active FROM hud_cloud_workforce_series WHERE id=1').get().active,0);
});

test('writer-only control requires pinned source and owner PASS for standing approval',async()=>{
 const s=setup();
 const body={enabled:true,recurring_source_commit:'c'.repeat(40)};
 assert.equal((await handle(jsonRequest('/api/hud/workforce/control',reader,'POST',body),s.env,now)).status,401);
 const rejected=await handle(jsonRequest('/api/hud/workforce/control',writer,'POST',body),s.env,now);
 assert.equal(rejected.status,409);
 assert.equal((await handle(jsonRequest('/api/hud/workforce/control',writer,'POST',
  {...body,recurring_source_commit:'main'}),s.env,now)).status,400);
});

test('historical and failed workforce jobs never inherit aggregate provider token counts',async()=>{
 const s=setup();approved(s);
 await intake(s.DB,packet,now);
 s.db.prepare("UPDATE hud_cloud_workforce_jobs SET state='needs_review',actual_model=?,output_sha256=? WHERE id=?").run(model,'a'.repeat(64),job.id);
 s.db.prepare('INSERT INTO hud_gemini_chat_usage(day,completed,input_tokens,output_tokens) VALUES(?,1,1000,2000)').run('2026-11-11');
 const historical=(await status(s.DB)).body.items[0];
 assert.equal(historical.tokens_input,null);
 assert.equal(historical.tokens_output,null);
 assert.equal(historical.provider,null);
 assert.equal((await draft(s.DB,job.id)).body.tokens_input,null);
});

test('production verifier distinguishes actual scheduled inference from historical manual receipts and identifies observed limits',async()=>{
 const makeJob=(id,started,review='not_recorded')=>({id,state:'needs_review',human_review:review,
   provider:'google-gemini-cloud',requested_model:model,actual_model:model,output_sha256:'a'.repeat(64),
   tokens_input:10,tokens_output:20,started_at:started,finished_at:started+100});
 const native=makeJob('gc-native',now-1000),manual=makeJob('gc-manual',now-2000,'passed');
 const missing=makeJob('gc-no-receipt',now-3000);delete missing.output_sha256;
 const event={scheduled_at:now-1100,started_at:now-1100,finished_at:now-800,result_state:'needs_review',
  http_status:200,dispatch_reported:1,job_id:native.id,inference_completed:1};
 const idle={...event,scheduled_at:now-500,started_at:now-500,finished_at:now-400,result_state:'idle_or_safety_limited',dispatch_reported:0,job_id:null,inference_completed:0};
 const body={source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,enabled:true,configured_model:model,
  site_review_ledger_synced:false,recurring_execution_authorized:true,
  standing_plan:{max_attempts_per_rolling_day:3,max_pending_reviews:2},items:[native,manual,missing],
  admission:{source:'read_only_private_D1',observed_at:now,provider_admission_verified_by_this_read:false,
   queued_jobs:0,running_or_uncertain:0,pending_reviews:2,rolling_day_attempts:3,
   rolling_day_limit:3,pending_review_limit:2,fresh_unattempted_discoveries:0,
   earliest_rolling_slot_at:now-3000+86400000,
   observed_constraints:['rolling_day_attempt_limit','pending_review_limit','no_queued_job','no_fresh_unattempted_discovery']},
  native_schedule:{source:'cloudflare_scheduled_event',last_tick:idle,recent_ticks:[idle,event,{...event,job_id:missing.id}]}};
 const mock=async(url,init)=>init.method==='POST'||!init.headers.Authorization?new Response(null,{status:401}):Response.json(body);
 const proof=await verifyWorkforce({token:reader,send:mock,now});
 assert.equal(proof.exact_job_token_receipts,2);assert.equal(proof.native_inference_receipts_matched,1);
 assert.equal(proof.last_native_inference_completed,false);assert.equal(proof.inference_proven_by_this_read,false);
 assert.deepEqual(proof.admission_snapshot.observed_constraints,['rolling_day_attempt_limit','pending_review_limit','no_queued_job','no_fresh_unattempted_discovery']);
 assert.equal(proof.admission_snapshot.fresh_unattempted_discoveries_observed,0);
 assert.equal(proof.admission_snapshot.oldest_observed_attempt_expires_at,new Date(now-3000+86400000).toISOString());
 assert(!JSON.stringify(proof).includes(native.id));
});

test('workforce verifier reads full D1 admission despite 50-item truncation and rejects contradictory receipts',async()=>{
 const recent=Array.from({length:50},(_,i)=>({
  id:'gc-historical-'+i,state:'needs_review',human_review:'passed',
  provider:'google-gemini-cloud',requested_model:model,actual_model:model,
  output_sha256:'a'.repeat(64),tokens_input:12,tokens_output:8,
  started_at:now-9000-i*10,finished_at:now-8900-i*10
 }));
 const base={source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,enabled:true,
  configured_model:model,site_review_ledger_synced:false,recurring_execution_authorized:true,
  items:recent,standing_plan:{max_attempts_per_rolling_day:80,max_pending_reviews:3},
  native_schedule:{source:'cloudflare_scheduled_event',last_tick:null,recent_ticks:[]},
  admission:{source:'read_only_private_D1',observed_at:now,provider_admission_verified_by_this_read:false,
   queued_jobs:0,running_or_uncertain:0,pending_reviews:0,rolling_day_attempts:61,
   rolling_day_limit:80,pending_review_limit:3,fresh_unattempted_discoveries:2,
   earliest_rolling_slot_at:null,observed_constraints:['no_queued_job']}};
 const verify=body=>verifyWorkforce({token:reader,now,
  send:async(url,init)=>init.method==='POST'||!init.headers.Authorization?
   new Response(null,{status:401}):Response.json(body)});
 const proof=await verify(base);
 assert.equal(proof.admission_snapshot.items_truncated,true);
 assert.equal(proof.admission_snapshot.rolling_day_attempts_observed,61);
 assert.equal(proof.admission_snapshot.fresh_unattempted_discoveries_observed,2);
 assert.equal(proof.admission_snapshot.oldest_observed_attempt_expires_at,null);
 assert.deepEqual(proof.admission_snapshot.observed_constraints,['no_queued_job']);
 // Hosted execution deliberately reports pending reviews without halting
 // independent work. The protected release must validate the same gate.
 const hosted={...base,execution_transport:'hosted_omniroute',admission:{...base.admission,pending_reviews:3}};
 assert.deepEqual((await verify(hosted)).admission_snapshot.observed_constraints,['no_queued_job']);
 const reserve={...hosted,standing_plan:{...hosted.standing_plan,max_attempts_per_rolling_day:48},admission:{...hosted.admission,rolling_day_attempts:29,rolling_day_limit:48,background_attempt_limit:24,priority_attempt_limit:48,priority_reserve_active:true,priority_queued_jobs:0,background_queued_jobs:0,earliest_background_slot_at:now+60000}};
 assert.equal((await verify(reserve)).admission_snapshot.earliest_background_slot_at,new Date(now+60000).toISOString());
 await assert.rejects(()=>verify({...reserve,admission:{...reserve.admission,earliest_background_slot_at:now-1}}),/workforce_background_slot_readback_invalid/);

 await assert.rejects(()=>verify({...hosted,admission:{...hosted.admission,observed_constraints:['pending_review_limit','no_queued_job']}}),/workforce_admission_readback_inconsistent/);
 
 await assert.rejects(()=>verify({...base,admission:null}),/workforce_admission_readback_invalid/);
 await assert.rejects(()=>verify({...base,admission:{...base.admission,
  observed_at:now-300001}}),/workforce_admission_readback_invalid/);
 await assert.rejects(()=>verify({...base,admission:{...base.admission,
  observed_constraints:[]}}),/workforce_admission_readback_inconsistent/);
 await assert.rejects(()=>verify({...base,admission:{...base.admission,
  earliest_rolling_slot_at:now+1000}}),/workforce_admission_readback_inconsistent/);
});


test('read-only private workforce admission shows exact D1 limits, reset and fresh discovery without claiming model eligibility',async()=>{
 const s=setup();
 await control(s.DB,true);
 for(let i=0;i<3;i++){
  const item={...job,id:'gc-admission-'+i,task_id:'admission-'+i};
  assert.equal((await intake(s.DB,{...packet,job:item},now)).status,201);
  s.db.prepare("UPDATE hud_cloud_workforce_jobs SET state='failed',started_at=?,finished_at=?,error_code='test_only' WHERE id=?")
   .run(now-5000+i*1000,now-4900+i*1000,item.id);
 }
 let result=(await status(s.DB,now)).body;
 assert.equal(result.admission.rolling_day_attempts,3);
 assert.equal(result.admission.queued_jobs,0);
 assert.equal(result.admission.fresh_unattempted_discoveries,0);
 assert.equal(result.admission.earliest_rolling_slot_at,now-5000+86400001);
 assert.deepEqual(result.admission.observed_constraints,[
  'standing_authorization_inactive','rolling_day_attempt_limit','no_queued_job','no_fresh_unattempted_discovery']);
 assert.equal(result.admission.provider_admission_verified_by_this_read,false);
 const discovery='run-999991';
 s.db.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')")
  .run('00000000-0000-4000-8000-000000000001',discovery,Math.floor(now/86400000),now,
    '[ROVOR-DISCOVERY:'+discovery+'] verified main failure',90);
 result=(await status(s.DB,now)).body;
 assert.equal(result.admission.fresh_unattempted_discoveries,1);
 assert(!result.admission.observed_constraints.includes('no_fresh_unattempted_discovery'));
 assert(!JSON.stringify(result).includes('GEMINI_API_KEY'));
 result=(await status(s.DB,now+86400001)).body;
 assert.equal(result.admission.rolling_day_attempts,0);
 assert.equal(result.admission.earliest_rolling_slot_at,null);
 assert(!result.admission.observed_constraints.includes('rolling_day_attempt_limit'));
});

test('rolling slot is the first moment below the cap even with extra retry history',async()=>{
 const s=setup();await control(s.DB,true);
 for(let i=0;i<3;i++){
  const item={...job,id:'gc-slot-'+i,task_id:'slot-'+i};
  assert.equal((await intake(s.DB,{...packet,job:item},now)).status,201);
  s.db.prepare("UPDATE hud_cloud_workforce_jobs SET state='failed',started_at=?,finished_at=? WHERE id=?").run(now-5000+i*1000,now-4900+i*1000,item.id);
 }
 s.db.prepare('INSERT INTO hud_hosted_workforce_rejections VALUES(?,?,?,?,?,?,1)').run('gc-slot-0','route','provider','connection',now-4500,now-4400);
 const v=(await status(s.DB,now)).body.admission;assert.equal(v.rolling_day_attempts,4);
 assert.equal(v.earliest_rolling_slot_at,now-4500+86400001);
 const at2=(await status(s.DB,v.earliest_rolling_slot_at-1)).body.admission;assert.equal(at2.rolling_day_attempts,3);assert.equal(at2.earliest_rolling_slot_at,v.earliest_rolling_slot_at);
 const at3=(await status(s.DB,v.earliest_rolling_slot_at)).body.admission;assert.equal(at3.rolling_day_attempts,2);assert.equal(at3.earliest_rolling_slot_at,null);
});

test('hosted status records actual attempts without an artificial daily ceiling',async()=>{
 const s=setup();await control(s.DB,true);
 const insert=s.db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state) VALUES(?,?,?,?,?,?,?,?,?,?,?,'failed')");
 for(let i=0;i<28;i++)insert.run('gc-budget-'+i,'budget-'+i,'Mike','code_review','Public work','Public prompt','a'.repeat(40),'v2',now-60000+i*1000,now-60000+i*1000,now-59999+i*1000);
 s.db.prepare('INSERT INTO hud_hosted_workforce_rejections VALUES(?,?,?,?,?,?,1)').run('gc-budget-0','route','provider','connection',now-57500,now-57400);
 const a=(await status(s.DB,now,true)).body.admission;
 assert.equal(a.rolling_day_attempts,29);assert.equal(a.provider_limited,true);assert.equal(a.priority_reserve_active,false);
 assert.equal(a.earliest_rolling_slot_at,null);assert.equal(a.earliest_background_slot_at,null);
});

test('stale GitHub issue is discarded before any Gemini tokens, remains consumed after START',async()=>{
 const s=setup();approved(s);await control(s.DB,true);
 s.db.prepare(`INSERT INTO hud_cloud_workforce_jobs
  (id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
  VALUES(?,?,?,?,?,?,?,?,?,'queued','not_recorded')`)
  .run('gc-rec-stale-issue','cloud-discovery-issue-2345','Mike','code_review',
  'Old issue investigation','Only numeric issue context','a'.repeat(40),'v2',now);
 const pem=generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs1',format:'pem'});
 Object.assign(s.env,{ROVOR_GITHUB_APP_ID:'123',ROVOR_GITHUB_INSTALLATION_ID:'456',ROVOR_GITHUB_APP_PRIVATE_KEY:pem});
 let github=0,provider=0;
 const send=async(url,options)=>{
  if(url.startsWith('https://generativelanguage.googleapis.com')){provider++;throw Error('stale work must not infer');}
  github++;
  if(url.endsWith('/access_tokens'))return Response.json({
   token:'mock-installation-token-safely-scoped',expires_at:new Date(now+3600000).toISOString(),
   permissions:{contents:'read',issues:'read',pull_requests:'read',actions:'read',metadata:'read'}
  },{status:201});
  assert(url.endsWith('/issues/2345'));
  assert.equal(options.method,'GET');
  return Response.json({number:2345,title:'Closed issue',state:'closed'});
 };
 const checked=await tick(s.env,now+1000,send);
 assert.equal(checked.body.state,'discovery_no_longer_actionable');assert.equal(checked.body.dispatched,0);
 assert.equal(checked.body.inference_completed,false);
 assert.equal(provider,0);assert.equal(github,2);
 const receipt=s.db.prepare("SELECT state,started_at,error_code FROM hud_cloud_workforce_jobs WHERE id='gc-rec-stale-issue'").get();
 assert.equal(receipt.state,'failed');assert.equal(receipt.started_at,null);
 assert.equal(receipt.error_code,'discovery_no_longer_actionable');
 assert.equal((await tick(s.env,now+2000,async()=>{throw Error('never replay');})).body.state,'idle_or_safety_limited');
});
test('GitHub timeout or missing App leaves the queued job and daily inference budget intact',async()=>{
 const s=setup();approved(s);await control(s.DB,true);
 s.db.prepare(`INSERT INTO hud_cloud_workforce_jobs
  (id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
  VALUES(?,?,?,?,?,?,?,?,?,'queued','not_recorded')`)
  .run('gc-rec-unverified-issue','cloud-discovery-issue-2346','Mike','code_review',
  'Issue review','Only numeric issue context','a'.repeat(40),'v2',now);
 let network=0;
 const missing=await tick(s.env,now+1000,async()=>{network++;throw Error('never call without app');});
 assert.equal(missing.body.state,'discovery_source_unverified');
 assert.equal(network,0);
 const pem=generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs1',format:'pem'});
 Object.assign(s.env,{ROVOR_GITHUB_APP_ID:'123',ROVOR_GITHUB_INSTALLATION_ID:'456',ROVOR_GITHUB_APP_PRIVATE_KEY:pem});
 const outage=await tick(s.env,now+2000,async(url)=>{network++;throw Error('simulated GitHub network outage');});
 assert.equal(outage.body.state,'discovery_source_unverified');
 assert.equal(outage.body.dispatched,0);assert.equal(outage.body.inference_completed,false);
 assert.equal(network,1);
 const row=s.db.prepare("SELECT state,started_at,finished_at FROM hud_cloud_workforce_jobs WHERE id='gc-rec-unverified-issue'").get();
 assert.equal(row.state,'queued');assert.equal(row.started_at,null);assert.equal(row.finished_at,null);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE started_at IS NOT NULL').get().n,0);
});

test('approved documentation receives one bounded Walter review and keeps human verdict separate',async()=>{
 const s=setup(); approved(s); await control(s.DB,true);
 const id='gc-patch-src-'+'1'.repeat(40),path='architecture/ROVOR-AUTONOMOUS-DISCOVERY.md';
 const commit='a'.repeat(40),blob='b'.repeat(40),snippet='Open the inbox.';
 s.env.ROVOR_GITHUB_PATCH_PATHS=JSON.stringify([path]);
 s.db.prepare(`INSERT INTO hud_cloud_workforce_jobs
  (id,task_id,employee,kind,title,prompt,source_commit,revision,created_at)
  VALUES(?,?,'Mike','code_review','Document the inbox',?,?,'v2',?)`).run(id,'patch-task',
  'Prepare a proposal.\n'+JSON.stringify({objective:'Name the inbox',source_excerpt:snippet}),commit,now);
 s.db.prepare('INSERT INTO hud_github_patch_task_sources VALUES(?,?,?,?,?,?,?,?,?)')
  .run(id,path,commit,blob,'c'.repeat(64),snippet,1,1,now);
 const outputs=[JSON.stringify({version:1,base_commit:commit,title:'Name inbox',summary:'Clarify the inbox name',
  change:{path,blob_sha:blob,before:snippet,after:'Open the Review inbox.'}}),
  'ACCEPT\nThe replacement identifies the inbox while preserving the original instruction.'];
 const calls=[];
 const send=async(url,opts)=>{
  if(opts.method==='GET')return google(calls)(url,opts);
  const text=outputs.shift();assert.ok(text,'no duplicate inference');
  return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text}]}}],
   usageMetadata:{promptTokenCount:18,candidatesTokenCount:12}});
 };
 assert.equal((await tick(s.env,now,send)).body.id,id);
 assert.equal((await tick(s.env,now+61000,send)).body.id,'wr-'+id);
 const data=(await status(s.DB,now+62000)).body;
 const original=data.items.find(x=>x.id===id);
 assert.equal(original.walter_verdict,'walter_accepted');
 assert.equal(original.human_review,'not_recorded');
 assert.equal(data.admission.pending_reviews,0);
 assert.equal(data.admission.rolling_day_attempts,2);
 assert.equal((await tick(s.env,now+121000,send)).body.dispatched,0);
});


test('start readiness uses the full D1 prior PASS and review-capacity ledger, not visible fifty-row history',async()=>{
 const s=setup();
 let result=(await status(s.DB,now,true)).body;
 assert.equal(result.start_readiness.prior_owner_pass,false);assert.equal(result.start_readiness.review_slot_available,true);
 const insert=s.db.prepare(`INSERT INTO hud_cloud_workforce_jobs
  (id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review,actual_model,output_sha256,reviewed_at)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
 insert.run('gc-old-pass','fixture-old','Hank','research','Old PASS','fixture','a'.repeat(40),'v2',now-10000,'needs_review','passed',model,'a'.repeat(64),now-9000);
 for(let i=0;i<51;i++)insert.run('gc-filler-'+i,'fixture-'+i,'Hank','research','Newer history','fixture','a'.repeat(40),'v2',now-1000+i,'failed','not_recorded',null,null,null);
 for(let i=0;i<3;i++)insert.run('gc-pending-'+i,'fixture-pending-'+i,'Hank','research','Awaiting review','fixture','a'.repeat(40),'v2',now-20000+i,'needs_review','not_recorded',model,'b'.repeat(64),null);
 result=(await status(s.DB,now+10,true)).body;
 assert(!result.items.some(x=>x.id==='gc-old-pass'));assert.equal(result.items.length,50);
 assert(result.items.slice(0,3).every(x=>x.id.startsWith('gc-pending-')),'old actionable drafts are not buried behind history');
 assert.equal(result.start_readiness.prior_owner_pass,true);assert.equal(result.start_readiness.review_slot_available,true,'hosted independent review is not a manual START blocker');
 assert.equal((await status(s.DB,now+10,false)).body.start_readiness.review_slot_available,false,'legacy direct review cap stays intact');
 assert.equal(result.start_readiness.queue_clear,true);assert.equal(result.start_readiness.stopped,true);
 s.db.prepare("UPDATE hud_cloud_workforce_jobs SET human_review='failed',reviewed_at=? WHERE id='gc-pending-0'").run(now+11);
 result=(await status(s.DB,now+12,true)).body;
 assert.equal(result.start_readiness.review_slot_available,true);assert.equal(result.enabled,false);
});


// Synthetic receipts only: a hosted-only owner can renew a workforce window
// after reviewing real exact-cost output, without the legacy Gemini lane.
test('hosted owner PASS qualifies for START only with the matching authorized zero-cost receipt',async()=>{
 const insert=(s,variant)=>{
  const id='gc-hosted-prior-pass',hash='a'.repeat(64),route='groq/openai/gpt-oss-20b',actual='openai/gpt-oss-20b';
  s.db.prepare(`INSERT INTO hud_cloud_workforce_jobs
     (id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review,actual_model,output_sha256,reviewed_at,started_at,finished_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id,'fixture','Hank','research','Prior hosted result','fixture',
     'a'.repeat(40),'v2',now-5000,'needs_review',variant==='no-owner-pass'?'not_recorded':'passed',actual,hash,
     variant==='no-owner-pass'?null:now-100,now-4000,now-1000);
  if(variant!=='no-claim')s.db.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)')
    .run(id,'b'.repeat(64),now-500,route,variant==='wrong-provider'?'mistral':'groq',actual,'fixture-connection',variant==='unauthorized'?null:now-3000);
  if(variant!=='no-receipt')s.db.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)')
    .run(id,variant==='wrong-hash'?'c'.repeat(64):hash,'groq',variant==='wrong-route'?'groq/other':route,
     variant==='wrong-model'?'other':actual,17,9,variant==='wrong-time'?now-2000:now-1000,'fixture-request',0);
 };
 for(const bad of ['no-owner-pass','no-claim','no-receipt','wrong-provider','wrong-hash','wrong-route','wrong-model','unauthorized','wrong-time']){
  const s=setup();insert(s,bad);
  assert.equal((await status(s.DB,now,true)).body.start_readiness.prior_owner_pass,false,bad);
  assert.equal((await control(s.DB,true,'d'.repeat(40),now)).status,409,bad);
  assert.equal((await status(s.DB,now,true)).body.enabled,false,bad);
 }
 const s=setup();insert(s,'valid');
 assert.equal((await status(s.DB,now,true)).body.start_readiness.prior_owner_pass,true);
 assert.equal((await control(s.DB,true,'d'.repeat(40),now)).status,200);
 assert.equal((await status(s.DB,now,true)).body.recurring_execution_authorized,true);
 assert.equal((await control(s.DB,false,null,now+1000)).status,200);
 assert.equal((await status(s.DB,now+1000,true)).body.enabled,false);
});

test('private artifact export authenticates, pins exact SHA, returns inert UTF-8 bytes and never writes',async()=>{
 const s=setup();await intake(s.DB,packet,now);
 const value='Exact private report — שלום 🎬\n<script>never active</script>\n';
 const bytes=new TextEncoder().encode(value);
 const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 const path='/api/hud/workforce/artifact/'+job.id+'/'+sha;
 const fetcher=()=>{throw Error('no upstream call allowed')};
 assert.equal((await handle(jsonRequest(path,null),s.env,now,fetcher)).status,401);
 assert.equal((await handle(jsonRequest(path,writer),s.env,now,fetcher)).status,401);
 assert.equal((await handle(jsonRequest(path,reader),s.env,now,fetcher)).status,409);
 s.db.prepare('UPDATE hud_cloud_workforce_jobs SET state=?,output=?,output_sha256=?,actual_model=?,started_at=?,finished_at=? WHERE id=?')
  .run('needs_review',value,sha,model,now,now+10,job.id);
 const result=await handle(jsonRequest(path,reader),s.env,now+20,fetcher);
 assert.equal(result.status,200);
 assert.equal(result.headers.get('Content-Type'),'text/plain; charset=utf-8');
 assert.equal(result.headers.get('Content-Disposition'),'attachment; filename="rovor-'+job.id+'.txt"');
 assert.equal(result.headers.get('X-ROVOR-Output-SHA256'),sha);
 assert.match(result.headers.get('Cache-Control'),/no-store/);
 assert.equal(result.headers.get('X-Content-Type-Options'),'nosniff');
 assert.deepEqual(new Uint8Array(await result.arrayBuffer()),bytes);
 const browser=await handle(new Request(origin+path,{headers:{Cookie:'rovor_hud_reader='+reader}}),s.env,now+20,fetcher);
 assert.equal(browser.status,200);assert.equal(await browser.text(),value);
 for(const bad of [path+'?download=1',path.replace(sha,'a'.repeat(63)),path.replace(job.id,'bad%2Fpath')])
  assert.equal((await handle(jsonRequest(bad,reader),s.env,now+20,fetcher)).status,400);
 assert.equal((await handle(jsonRequest(path.replace(sha,'0'.repeat(64)),reader),s.env,now+20,fetcher)).status,409);
 assert.equal((await handle(jsonRequest(path,reader,'POST',{}),s.env,now+20,fetcher)).status,405);
 const docPath=path+'/docx';
 for(const key of [null,writer])assert.equal((await handle(jsonRequest(docPath,key),s.env,now+20,fetcher)).status,401);
 const docResult=await handle(new Request(origin+docPath,{headers:{Cookie:'rovor_hud_reader='+reader}}),s.env,now+20,fetcher);
 assert.equal(docResult.status,200);
 assert.equal(docResult.headers.get('Content-Type'),'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
 assert.equal(docResult.headers.get('Content-Disposition'),'attachment; filename="rovor-'+job.id+'.docx"');
 assert.equal(docResult.headers.get('X-ROVOR-Output-SHA256'),sha);
 assert.match(docResult.headers.get('Cache-Control'),/no-store/);
 const word=Buffer.from(await docResult.arrayBuffer());
 assert.equal(word.readUInt32LE(0),0x04034b50);assert(word.includes(Buffer.from('&lt;script&gt;never active&lt;/script&gt;')));
 const repeat=await handle(jsonRequest(docPath,reader),s.env,now+20,fetcher);
 assert.deepEqual(word,Buffer.from(await repeat.arrayBuffer()));
 assert.equal((await handle(jsonRequest(docPath+'?unsafe=1',reader),s.env,now+20,fetcher)).status,400);
 assert.equal((await handle(jsonRequest(docPath,reader,'POST',{}),s.env,now+20,fetcher)).status,405);
 assert.equal((await draft(s.DB,job.id)).body.human_review,'not_recorded');
 s.db.prepare('UPDATE hud_cloud_workforce_jobs SET output=? WHERE id=?').run(value+'tampered',job.id);
 assert.equal((await handle(jsonRequest(docPath,reader),s.env,now+20,fetcher)).status,409);
 assert.equal((await handle(jsonRequest(path,reader),s.env,now+20,fetcher)).status,409);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,1);
});

test('private artifact index searches beyond the status slice, pages tied timestamps, excludes incomplete files and keeps content private',async()=>{
 const s=setup(),stamp=now+1000,output='A private result 🎬 <script>inert</script>',sha='a'.repeat(64),route='/api/hud/workforce/artifacts';
 const insert=s.db.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,finished_at,state,output,output_sha256)
  VALUES(?,?,?,'research',?,'SENSITIVE PROMPT',?,'v2',?,?,'needs_review',?,?)`);
 for(let i=0;i<63;i++){const id='gc-file-'+String(i).padStart(3,'0');insert.run(id,id,i===0?'Hank':'Mike',i===0?'Old project brief':'Review '+i,'a'.repeat(40),now,stamp,output,sha);}
 insert.run('gc-file-invalid','invalid','Hank','Invalid checksum','a'.repeat(40),now,stamp,output,'x'.repeat(64));
 const fetcher=()=>{throw Error('no upstream calls')},read=async url=>handle(jsonRequest(url,reader),s.env,stamp+10,fetcher);
 assert.equal((await handle(jsonRequest(route,null),s.env,stamp+10,fetcher)).status,401);
 assert.equal((await handle(jsonRequest(route,writer),s.env,stamp+10,fetcher)).status,401);
 assert.equal((await handle(jsonRequest(route,reader,'POST',{}),s.env,stamp+10,fetcher)).status,405);
 const seen=new Set();let page=await(await read(route)).json();
 const {artifactPage}=await import('../dashboard/command-center/native-v8-9/operator-workspace.mjs');
 assert(artifactPage(page,'',stamp+10));assert.equal(page.items.length,24);
 do{
  for(const row of page.items){assert(!seen.has(row.id));seen.add(row.id);assert.equal(row.bytes,Buffer.byteLength(output));assert(!JSON.stringify(row).includes(output));assert(!JSON.stringify(row).includes('SENSITIVE PROMPT'));}
  if(!page.next)break;
  page=await(await read(route+'?'+new URLSearchParams(page.next))).json();
  assert(artifactPage(page,'',stamp+10));
 }while(true);
 assert.equal(seen.size,63);
 const search=await(await read(route+'?q=Hank')).json();assert.equal(search.items.length,1);assert.equal(search.items[0].id,'gc-file-000');
 assert.equal((await(await read(route+'?q='+encodeURIComponent("%' OR 1=1 --"))).json()).items.length,0);
 for(const suffix of ['?q=x&q=y','?before_at=1','?before_id=id','?unexpected=yes','?q='+ 'a'.repeat(81)])assert.equal((await read(route+suffix)).status,400);
 const cookie=await handle(new Request(origin+route,{headers:{Cookie:'rovor_hud_reader='+reader}}),s.env,stamp+10,fetcher);
 assert.equal(cookie.status,200);assert.equal((await cookie.json()).items.length,24);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,64);
});

test('saved Blender archives appear as searchable files, never as editable text links',async()=>{
 const s=setup(),stamp=now+2000,sha='b'.repeat(64),id='a'.repeat(32),wrong='c'.repeat(32),pending='d'.repeat(32),route='/api/hud/workforce/artifacts';
 const tasks=s.db.prepare("INSERT INTO hud_public_terminal_tasks_v4(id,operation,state,created_at,updated_at,artifact_id,artifact_bytes,artifact_digest) VALUES(?,'blender_studio_scene',?,?,?,?,?,'sha256:'||?)");
 const arc=s.db.prepare("INSERT INTO hud_public_terminal_archives_v4(task_id,artifact_id,sha256,bytes,attempts,next_at,state,saved_at,content_b64) VALUES(?,?,?,?,1,?,?,?,?)");
 tasks.run(id,'dispatching',now,stamp,42,550000,sha);
 s.db.prepare("INSERT INTO hud_blender_scene_profiles(id,profile) VALUES(?,?)").run(id,'product_pedestal');s.db.prepare("UPDATE hud_public_terminal_tasks_v4 SET state='complete' WHERE id=?").run(id);
 arc.run(id,42,sha,550000,now,'saved',stamp,'private fixture content');
 tasks.run(wrong,'complete',now,stamp,43,550001,sha);arc.run(wrong,43,'e'.repeat(64),550001,now,'saved',stamp,'wrong digest');
 tasks.run(pending,'complete',now,stamp,44,550000,sha);arc.run(pending,44,sha,550000,now,'pending',null,null);
 const fetcher=()=>{throw Error('no external calls')};
 const r=await handle(jsonRequest(route+'?q=product',reader),s.env,stamp+10,fetcher);
 assert.equal(r.status,200);const page=await r.json();assert.equal(page.items.length,1);assert.equal(page.items[0].id,id);
 assert.equal(page.items[0].artifact_type,'blender_archive');assert.equal(page.items[0].bytes,550000);assert(!JSON.stringify(page).includes('private fixture content'));
 const {artifactPage}=await import('../dashboard/command-center/native-v8-9/operator-workspace.mjs');
 const f=artifactPage(page,'product',stamp+10)?.files[0];assert(f?.terminal);assert(!f.python);
 assert.equal(f.href,'/api/hud/tools/terminal-package/'+id+'/'+sha);
 assert.equal(f.previewHref,'/api/hud/tools/terminal-preview/'+id+'/'+sha);
 const all=await(await handle(jsonRequest(route,reader),s.env,stamp+10,fetcher)).json();assert.equal(all.items.length,1);
 assert.equal(artifactPage({...page,items:[{...page.items[0],id:'gc-invalid',artifact_type:'blender_archive'}]},'product',stamp+10),null);
});

test('private projects: normal browser revisioned writes, service reader access only, idempotency, concurrent conflicts and verified artifact links',async()=>{
 const s=setup(),owner='o'.repeat(40),route='/api/hud/projects';s.env.HUD_OWNER_TOKEN=owner;
 const fetcher=()=>{throw Error('no upstream or inference allowed')};
 const login=await handle(new Request(origin+'/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({token:reader})}),s.env,now,fetcher);
 assert.equal(login.status,204);
 const cookie=login.headers.getSetCookie().filter(x=>!x.includes('Max-Age=0')).map(x=>x.split(';')[0]).join('; ');
 assert.match(cookie,/rovor_hud_reader=/);assert.doesNotMatch(cookie,/rovor_owner|owner_session/);
 const id=crypto.randomUUID(),request_id=crypto.randomUUID();
 const plan={id,request_id,base_revision:0,title:'Private fixture project',objective:'Private objective 🧪 <script>inert</script>',next_action:'Review source',priority:'high',stage:'draft',milestones:[{title:'Plan',done:false}],artifact:null};
 const write=(body,requestOrigin=origin,c=cookie)=>handle(new Request(origin+route,{method:'POST',headers:{Origin:requestOrigin,Cookie:c,'Content-Type':'application/json'},body:JSON.stringify(body)}),s.env,now,fetcher);
 const read=async(path=route)=>handle(jsonRequest(path,reader),s.env,now,fetcher);
 assert.equal((await handle(jsonRequest(route,null),s.env,now,fetcher)).status,401);
 assert.equal((await handle(jsonRequest(route,writer),s.env,now,fetcher)).status,401);
 assert.equal((await handle(jsonRequest(route,reader,'POST',plan),s.env,now,fetcher)).status,403);
 assert.equal((await write(plan,'https://evil.invalid')).status,403);
 assert.equal((await handle(new Request(origin+route,{method:'POST',headers:{Origin:origin,Cookie:cookie,'Sec-Fetch-Site':'cross-site','Content-Type':'application/json'},body:JSON.stringify(plan)}),s.env,now,fetcher)).status,403);
 assert.equal((await handle(new Request(origin+'/api/hud/owner/documents',{headers:{Cookie:cookie}}),s.env,now,fetcher)).status,403,'ordinary planning does not expose restricted private files');

 assert.equal((await write({...plan,stage:'active'})).status,400);
 assert.equal((await write({...plan,title:'x'.repeat(121)})).status,400);
 assert.equal((await write({...plan,unknown:true})).status,400);
 for(const due_date of ['2027-02-29','2026-13-01','2026-12-01T00:00:00Z',null])assert.equal((await write({...plan,milestones:[{title:'Plan',done:false,due_date}]})).status,400);
 assert.equal((await write({...plan,artifact:{id:job.id,sha256:'a'.repeat(64)}})).status,409);
 assert.equal((await write(plan)).status,201);
 const duplicate=await write(plan);assert.equal(duplicate.status,200);assert.equal((await duplicate.json()).duplicate,true);
 assert.equal((await write({...plan,objective:'different'})).status,409);
 const {projectIndex}=await import('../dashboard/command-center/native-v8-9/operator-workspace.mjs');
 const list=await(await read()).json();assert(projectIndex(list,now));assert.equal(list.items.length,1);assert(!JSON.stringify(list).includes(plan.objective));
 const detail=await(await read(route+'?id='+id)).json();assert.equal(detail.project.objective,plan.objective);assert.equal(detail.history.length,1);
 const body='Saved original';const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(body))),b=>b.toString(16).padStart(2,'0')).join('');
 await intake(s.DB,packet,now);s.db.prepare("UPDATE hud_cloud_workforce_jobs SET state='needs_review',output=?,output_sha256=?,finished_at=? WHERE id=?").run(body,sha,now,job.id);
 const linkRoute=route+'/assignment',link={project_id:id,base_revision:1,job_id:job.id,action:'link'};
 const linkWrite=(b,requestOrigin=origin,c=cookie)=>handle(new Request(origin+linkRoute,{method:'POST',headers:{Origin:requestOrigin,Cookie:c,'Content-Type':'application/json'},body:JSON.stringify(b)}),s.env,now,fetcher);
 assert.equal((await handle(jsonRequest(linkRoute,reader,'POST',link),s.env,now,fetcher)).status,403);
 assert.equal((await handle(jsonRequest(linkRoute,writer,'POST',link),s.env,now,fetcher)).status,401);
 assert.equal((await linkWrite(link,'https://evil.invalid')).status,403);
 assert.equal((await linkWrite({...link,job_id:'gc-missing'})).status,409);
 assert.equal((await linkWrite({...link,base_revision:2})).status,409);
 const linked=await linkWrite(link);assert.equal(linked.status,200);
 const linkedData=await linked.json();assert.equal(linkedData.assignments.length,1);assert.equal(linkedData.assignments[0].id,job.id);
 assert.equal(linkedData.assignments[0].state,'needs_review');assert(!JSON.stringify(linkedData).includes(body));
 assert.equal((await linkWrite(link)).status,200);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_project_assignment_links').get().n,1);
 assert.equal((await(await read(route+'?id='+id)).json()).assignments[0].id,job.id);
 s.db.prepare("UPDATE hud_cloud_workforce_jobs SET human_review='passed',reviewed_at=? WHERE id=?").run(now,job.id);
 assert.equal((await(await read(route+'?id='+id)).json()).assignments[0].human_review,'passed');
 s.db.prepare("UPDATE hud_cloud_workforce_jobs SET human_review='not_recorded',reviewed_at=NULL WHERE id=?").run(job.id);

 const {projectAssignments}=await import('../dashboard/command-center/native-v8-9/operator-workspace.mjs');
 assert(projectAssignments(linkedData.assignments,now));
 assert.equal(projectAssignments([{...linkedData.assignments[0],output_sha256:'bad'}],now),null);
 const next={...plan,base_revision:1,request_id:crypto.randomUUID(),stage:'review',milestones:[{title:'Plan',done:true,due_date:'2028-02-29'}],artifact:{id:job.id,sha256:sha}};
 assert.equal((await write(next)).status,201);
 assert.equal((await write({...next,request_id:crypto.randomUUID(),stage:'quality'})).status,409);
 const updated=await(await read(route+'?id='+id)).json();assert.equal(updated.project.revision,2);assert.deepEqual(updated.project.artifact,next.artifact);assert.deepEqual(updated.project.milestones,next.milestones);assert.equal(updated.history.length,2);
 assert.equal(updated.assignments[0].id,job.id);
 assert.equal((await linkWrite({...link,action:'unlink'})).status,409);
 const unlinked=await linkWrite({...link,action:'unlink',base_revision:2});assert.equal(unlinked.status,200);
 assert.deepEqual((await unlinked.json()).assignments,[]);
 assert.equal(s.db.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(job.id).state,'needs_review');
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_project_revisions').get().n,2);
 assert.equal(s.db.prepare('SELECT objective FROM hud_project_revisions WHERE id=? AND revision=1').get(id).objective,plan.objective);
 assert.deepEqual(JSON.parse(s.db.prepare('SELECT milestones FROM hud_project_revisions WHERE id=? AND revision=1').get(id).milestones),plan.milestones);
 const revisionPath=route+'/revision?id='+id+'&revision=1&current_revision=2';
 const ownerRead=path=>handle(new Request(origin+path,{headers:{Cookie:cookie}}),s.env,now,fetcher);
 assert.equal((await handle(jsonRequest(revisionPath,null),s.env,now,fetcher)).status,401);
 assert.equal((await read(revisionPath)).status,403);
 const historical=await(await ownerRead(revisionPath)).json();assert.equal(historical.source,'private_d1_project_revision');assert.equal(historical.revision,1);assert.deepEqual(historical.plan.milestones,plan.milestones);
 assert(!Object.hasOwn(historical.plan,'artifact'));assert(!Object.hasOwn(historical,'assignments'));
 assert.equal((await ownerRead(route+'/revision?id='+id+'&revision=1&current_revision=3')).status,409);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_project_revisions').get().n,2,'reading plan never restores it');
 const restored=await write({id,request_id:crypto.randomUUID(),base_revision:2,...historical.plan,artifact:next.artifact});
 assert.equal(restored.status,201);const recovered=(await restored.json()).project;assert.equal(recovered.revision,3);assert.deepEqual(recovered.milestones,plan.milestones);assert.deepEqual(recovered.artifact,next.artifact);
 assert.deepEqual(JSON.parse(s.db.prepare('SELECT milestones FROM hud_project_revisions WHERE id=? AND revision=2').get(id).milestones),next.milestones);
 s.db.prepare('UPDATE hud_cloud_workforce_jobs SET output=? WHERE id=?').run('tampered',job.id);
 assert.equal((await write({...next,base_revision:3,request_id:crypto.randomUUID()})).status,409);
 assert.equal((await read(route+'?id='+id+'&id='+id)).status,400);
 assert.equal((await read(route+'?x=y')).status,400);
 assert.equal((await handle(jsonRequest(route,writer,'POST',plan),s.env,now,fetcher)).status,401);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,1);
});

test('normal browser project knowledge preserves current decisions, rejects stale edits and exports a consistent inert handoff',async()=>{
 const s=setup(),owner='o'.repeat(40),base='/api/hud/projects',route=base+'/knowledge';s.env.HUD_OWNER_TOKEN=owner;
 const fetcher=()=>{throw Error('no upstream or inference allowed')};
 const login=await handle(new Request(origin+'/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({token:reader})}),s.env,now,fetcher);
 const cookie=login.headers.getSetCookie().filter(x=>!x.includes('Max-Age=0')).map(x=>x.split(';')[0]).join('; ');
 assert.match(cookie,/rovor_hud_reader=/);assert.doesNotMatch(cookie,/rovor_owner|owner_session/);
 const project_id=crypto.randomUUID(),id=crypto.randomUUID(),plan={id:project_id,request_id:crypto.randomUUID(),base_revision:0,title:'PRIVATE project',objective:'Private objective',next_action:'Review source',priority:'high',stage:'draft',milestones:[{title:'Plan',done:false}],artifact:null};
 const write=(path,b,requestOrigin=origin,c=cookie)=>handle(new Request(origin+path,{method:'POST',headers:{Origin:requestOrigin,Cookie:c,'Content-Type':'application/json'},body:JSON.stringify(b)}),s.env,now,fetcher);
 const read=path=>handle(jsonRequest(path,reader),s.env,now,fetcher);
 assert.equal((await write(base,plan)).status,201);
 const note={action:'save',id,project_id,project_revision:1,base_revision:0,kind:'decision',title:'Keep owner approval',body:'Private decision <script>inert</script>'};
 assert.equal((await handle(jsonRequest(route,reader,'POST',note),s.env,now,fetcher)).status,403);
 assert.equal((await handle(jsonRequest(route,writer,'POST',note),s.env,now,fetcher)).status,401);
 assert.equal((await write(route,note,'https://evil.invalid')).status,403);
 assert.equal((await write(route,{...note,project_revision:2})).status,409);
 assert.equal((await write(route,{...note,body:'x'.repeat(1201)})).status,400);
 const saved=await write(route,note);assert.equal(saved.status,200);assert.equal((await saved.json()).notes[0].body,note.body);
 assert.equal((await(await write(route,note)).json()).duplicate,true);
 const edit={...note,base_revision:1,body:'Updated private decision'};
 assert.equal((await write(route,edit)).status,200);
 assert.equal((await write(route,{...edit,body:'Stale conflicting text'})).status,409);
 const detail=await(await read(base+'?id='+project_id)).json();assert.equal(detail.knowledge[0].revision,2);assert.equal(detail.knowledge[0].body,edit.body);
 const index=await(await read(base)).json();assert(!JSON.stringify(index).includes(edit.body));
 const exportPath=base+'/handoff?id='+project_id;
 assert.equal((await handle(jsonRequest(exportPath,null),s.env,now,fetcher)).status,401);
 const handoff=await read(exportPath);assert.equal(handoff.status,200);assert.match(handoff.headers.get('content-disposition'),/attachment/);
 assert.equal(handoff.headers.get('cache-control'),'no-store');const packet=await handoff.json();assert.equal(packet.schema,'rovor.private_project_handoff.v1');
 assert.equal(packet.project.id,project_id);assert.equal(packet.notes[0].body,edit.body);assert.equal(packet.assignments.length,0);
 assert(!JSON.stringify(packet).includes(note.body));
 assert.equal((await read(exportPath+'&id='+project_id)).status,400);
 const deletion={action:'delete',id,project_id,project_revision:1,base_revision:1};
 assert.equal((await write(route,deletion)).status,409);
 assert.equal((await write(route,{...deletion,base_revision:2})).status,200);
 assert.equal((await(await read(exportPath)).json()).notes.length,0);
 const tomb=s.db.prepare('SELECT title,body,deleted_at FROM hud_project_knowledge').get();assert.equal(tomb.title,'');assert.equal(tomb.body,'');assert.equal(tomb.deleted_at,now);
 assert.equal((await write(route,note)).status,409,'delayed create cannot restore removed text');
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
});

test('Classic concept tool: owner public consent, STOP, fixed anonymous route, actual JPEG structure, private SHA and idempotency',async()=>{
 const s=setup(),owner='o'.repeat(40),stamp=Date.now(),route='/api/hud/owner/concept-image',index='/api/hud/tools/concept-images';
 s.env.HUD_OWNER_TOKEN=owner;
 const login=await handle(new Request(origin+'/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({token:owner})}),s.env,stamp,()=>{throw Error('no external call')});
 assert.equal(login.status,204);const cookie=login.headers.getSetCookie().filter(x=>!x.includes('Max-Age=0')).map(x=>x.split(';')[0]).join('; ');
 const id=crypto.randomUUID(),body={id,prompt:'Public abstract blue fixture',aspect:'square',confirm_public_prompt:'pollinations_classic_public_v1'};
 const original=Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCABAAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDj6KKK9s8oKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooA/9k=','base64'),sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',original)),b=>b.toString(16).padStart(2,'0')).join('');
 let calls=0;
 const fetcher=async(url,opts)=>{
  calls++;const u=new URL(url);assert.equal(u.origin,'https://image.pollinations.ai');assert.equal(decodeURIComponent(u.pathname),'/prompt/'+body.prompt);
  assert.deepEqual(Object.fromEntries(u.searchParams),{width:'512',height:'512',model:'sana'});
  assert.deepEqual(opts.headers,{Accept:'*/*'});assert.equal(opts.redirect,'manual');
  return new Response(original,{headers:{'Content-Type':'image/jpeg','x-cache':'MISS','x-auth-status':'unauthenticated'}});
 };
 const write=(data,at=stamp,requestOrigin=origin,auth=cookie,send=fetcher)=>handle(new Request(origin+route,{method:'POST',headers:{Origin:requestOrigin,Cookie:auth,'Content-Type':'application/json'},body:JSON.stringify(data)}),s.env,at,send);
 const read=(path,at=Date.now(),token=reader)=>handle(jsonRequest(path,token),s.env,at,fetcher);
 assert.equal((await read(index,stamp,null)).status,401);
 assert.equal((await read(index,stamp,writer)).status,401);
 assert.equal((await write(body,stamp,origin,'rovor_hud_reader='+reader)).status,403);
 assert.equal((await write(body,stamp,'https://outside.invalid')).status,403);
 assert.equal((await write({...body,confirm_public_prompt:false})).status,400);
 assert.equal((await write({...body,prompt:'Here is api key: secret material'})).status,400);
 assert.equal((await write(body)).status,409,'STOP active');assert.equal(calls,0);
 await control(s.DB,true);
 const answer=await write(body);assert.equal(answer.status,200);
 const saved=await answer.json();assert.equal(saved.item.state,'saved');assert.equal(saved.item.cache,'MISS');assert.equal(saved.item.sha256,sha);assert.equal(saved.item.width,64);assert.equal(saved.item.height,64);assert.equal(calls,1);
 assert.equal((await(await write(body)).json()).duplicate,true);assert.equal(calls,1);
 assert.equal((await write({...body,id:crypto.randomUUID()})).status,409,'local cooldown');
 assert.equal((await write({...body,prompt:'Changed public prompt'})).status,409);assert.equal(calls,1);
 const page=await(await read(index)).json();
 const {conceptPage}=await import('../dashboard/command-center/native-v8-9/operator-workspace.mjs');assert(conceptPage(page,Date.now()));assert.equal(page.saved_count,1);assert.equal(page.items.length,1);assert(!Object.hasOwn(page.items[0],'content'));
 const path='/api/hud/tools/concept-image/'+id+'/'+sha;
 assert.equal((await read(path,Date.now(),null)).status,401);
 const file=await read(path);assert.equal(file.status,200);assert.equal(file.headers.get('X-ROVOR-Output-SHA256'),sha);assert.equal(file.headers.get('Content-Type'),'image/jpeg');assert.deepEqual(Buffer.from(await file.arrayBuffer()),original);
 s.db.prepare('UPDATE hud_concept_images SET content=? WHERE id=?').run(Buffer.from('tampered'),id);assert.equal((await read(path)).status,409);
 assert.equal((await read(path.replace(sha,'0'.repeat(64)))).status,404);
 const after=stamp+61000,second={...body,id:crypto.randomUUID()};
 const rate=await write(second,after,origin,cookie,async()=>new Response('rate',{status:402,headers:{'Retry-After':'180'}}));assert.equal((await rate.json()).item.reason,'provider_rate_limit');
 const hold=await(await read(index,after+1)).json();assert(hold.hold_until>=after+180000);
 assert.equal((await write({...body,id:crypto.randomUUID()},after+1000)).status,409);
 const third=after+181000;
 const fake=await write({...body,id:crypto.randomUUID()},third,origin,cookie,async()=>new Response(original,{headers:{'Content-Type':'image/jpeg','x-cache':'MISS'}}));assert.equal((await fake.json()).item.reason,'unverified_provider_response');
 assert.equal(s.db.prepare("SELECT COUNT(*) AS n FROM hud_concept_images WHERE state='saved'").get().n,1);
 assert.equal(s.db.prepare('SELECT COUNT(*) AS n FROM hud_cloud_workforce_jobs').get().n,0);
});

test('Spotlight searches actual historical metadata beyond recent activity, latest project versions and saved model records; literal and private',async()=>{
 const s=setup(),stamp=Date.now(),route='/api/hud/search',probe='spotlight fixture';
 const insert=s.db.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,finished_at,state,output,output_sha256)
  VALUES(?,?,?,'research',?,'SECRET PRIVATE PROMPT',?,'v2',?,?,'needs_review',?,?)`);
 for(let i=0;i<63;i++){const id='gc-spot-'+String(i).padStart(3,'0');insert.run(id,id,i===0?'Hank':'Mike',i===0?'Spotlight fixture historical file':'Other job '+i,'a'.repeat(40),stamp-100000+i,stamp-100000+i,'Private deliverable content','a'.repeat(64));}
 const id=crypto.randomUUID(),id2=crypto.randomUUID();
 const project=s.db.prepare("INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,updated_at) VALUES(?,?,?,?,'PRIVATE PROJECT BODY','','normal','draft','[]',?)");
 project.run(id,1,crypto.randomUUID(),'Spotlight fixture old title',stamp-10);project.run(id,2,crypto.randomUUID(),'Renamed',stamp-5);project.run(id2,1,crypto.randomUUID(),'Spotlight fixture current title',stamp-1);
 const noteId=crypto.randomUUID(),removedId=crypto.randomUUID();
 s.db.prepare("INSERT INTO hud_project_knowledge(project_id,id,revision,kind,title,body,updated_at,deleted_at) VALUES(?,?,1,'decision',?,?,?,NULL)").run(id,noteId,'Private decision','Spotlight fixture private body SECRET KNOWLEDGE',stamp-2);
 s.db.prepare("INSERT INTO hud_project_knowledge(project_id,id,revision,kind,title,body,updated_at,deleted_at) VALUES(?,?,2,'context',?,?,?,?)").run(id2,removedId,'Spotlight fixture removed','',stamp-1,stamp-1);
 const imageId=crypto.randomUUID(),bytes=Buffer.alloc(40,1);
 s.db.prepare("INSERT INTO hud_concept_images(id,prompt,aspect,started_at,finished_at,state,cooldown_until,cache,width,height,size,sha256,content) VALUES(?,?,'square',?,?,'saved',?,'MISS',64,64,40,?,?)").run(imageId,'Public spotlight fixture image',stamp-10,stamp-1,stamp-1,'b'.repeat(64),bytes);
 s.db.prepare('INSERT INTO hud_omni_hosted(id,observed_at,report) VALUES(1,?,?)').run(stamp,JSON.stringify({at:stamp,rows:[{provider:'groq',calls:0,ok:0,tokens:0,limits:[]}]}));
 s.db.prepare('INSERT INTO hud_omni_models(provider,observed_at,report) VALUES(?,?,?)').run('groq',stamp,JSON.stringify({at:stamp,provider:'groq',usage:{coverage:'complete',models:[]},catalog:{reported:1,complete:true,models:[{id:'gr/spotlight-fixture',free_tag:false}]}}));
 const fetcher=()=>{throw Error('search must never make upstream calls')},read=(suffix='',auth=reader)=>handle(jsonRequest(route+suffix,auth),s.env,stamp,fetcher);
 assert.equal((await read('?q=spotlight',null)).status,401);assert.equal((await read('?q=spotlight',writer)).status,401);
 assert.equal((await handle(jsonRequest(route,reader,'POST',{}),s.env,stamp,fetcher)).status,405);
 const response=await(await read('?q='+encodeURIComponent(probe))).json();
 const {workspaceSearch}=await import('../dashboard/command-center/native-v8-9/operator-workspace.mjs');
 assert(workspaceSearch(response,probe,stamp));assert.equal(response.projects.items.length,1);assert.equal(response.projects.items[0].id,id2);assert.equal(response.jobs.items.length,1);assert.equal(response.jobs.items[0].id,'gc-spot-000');assert.equal(response.images.items[0].id,imageId);assert.equal(response.jobs.items[0].file_bytes,Buffer.byteLength('Private deliverable content'));
 assert.equal(response.knowledge.items.length,1);assert.equal(response.knowledge.items[0].id,noteId);
 assert.equal(response.knowledge.items[0].project_id,id);assert.equal(response.knowledge.items[0].project_title,'Renamed');
 assert(!JSON.stringify(response).includes('SECRET KNOWLEDGE'));assert(!JSON.stringify(response).includes('Spotlight fixture removed'));
 assert.equal(workspaceSearch({...response,knowledge:{items:[{...response.knowledge.items[0],body:'PRIVATE'}],more:false}},probe,stamp),null);
 const {knowledge:_,...legacy}=response;const legacyResult=workspaceSearch(legacy,probe,stamp);
 assert.equal(legacyResult.knowledge_available,false);assert.deepEqual(legacyResult.knowledge.items,[]);assert.equal(legacyResult.jobs.items[0].id,'gc-spot-000');
 assert.equal(workspaceSearch({...response,knowledge:null},probe,stamp),null);

 assert(!JSON.stringify(response).includes('SECRET PRIVATE PROMPT'));assert(!JSON.stringify(response).includes('PRIVATE PROJECT BODY'));assert(!JSON.stringify(response).includes('Private deliverable content'));
 const models=await(await read('?q=spotlight-fixture')).json();assert.equal(models.models.items[0].model,'gr/spotlight-fixture');assert.equal(models.models.items[0].source,'catalog');assert.equal(models.model_observed_at,stamp);
 s.db.exec('DELETE FROM hud_omni_models');const noModels=await(await read('?q=spotlight-fixture')).json();assert.equal(noModels.model_observed_at,null);assert.equal(noModels.models.items.length,0);
 const employee=await(await read('?q=Mike')).json();assert.equal(employee.jobs.items.length,8);assert.equal(employee.jobs.more,true);assert.equal(employee.employees.items[0].recorded_jobs,62);
 const injection=await(await read('?q='+encodeURIComponent("%' OR 1=1 --"))).json();assert.equal(injection.jobs.items.length,0);assert.equal(injection.knowledge.items.length,0);
 for(const suffix of ['', '?q=a','?q=one&q=two','?q='+ 'x'.repeat(81),'?x=y'])assert.equal((await read(suffix)).status,400);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,63);
});

test('Spotlight finds newly connected workforce-only models from their actual free receipts without claiming eligibility',async()=>{
 const s=setup(),stamp=Date.now(),source='a'.repeat(40),out='private employee output',sha=createHash('sha256').update(out).digest('hex');
 const save=(id,provider,model,{at=stamp-1000,cost=0,claim=true,tokens=5,digest=sha}={})=>{
  s.db.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,human_review)
   VALUES(?,?,'Walter','checklist','Private decision','private prompt',?,'v2',?,?,?,'needs_review',?,?,?,'not_recorded')`).run(id,'parent-'+id,source,at-2000,at-1000,at,model,out,digest);
  s.db.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,digest,provider,provider+'/'+model,model,tokens,4,at,'req-'+id,cost);
  if(claim)s.db.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'c'.repeat(64),at+1000,provider+'/'+model,provider,model,'fixture-connection-'+provider,at-500);
 };
 save('wr-requesty-good','requesty','google/gemma-4-31b-it');
 save('wr-clod-good','clodfree','clod/gemma-4-31b-it');
 assert.throws(()=>save('wr-requesty-paid','requesty','model/paid',{cost:1}),/CHECK constraint failed/);
 save('wr-requesty-unclaimed','requesty','model/unclaimed',{claim:false});
 save('wr-requesty-old','requesty','model/old',{at:stamp-31*86400000});
 assert.throws(()=>save('wr-requesty-zero','requesty','model/zero',{tokens:0}),/CHECK constraint failed/);
 const read=async q=>(await handle(jsonRequest('/api/hud/search?q='+encodeURIComponent(q),reader),s.env,stamp,()=>{throw Error('search must be read-only')})).json();
 const {workspaceSearch}=await import('../dashboard/command-center/native-v8-9/operator-workspace.mjs');
 const requesty=await read('Requesty');assert(workspaceSearch(requesty,'Requesty',stamp));
 assert.deepEqual(requesty.models.items,[{provider:'requesty',model:'google/gemma-4-31b-it',source:'logged'}]);assert.equal(requesty.model_observed_at,stamp);
 const clod=await read('clodfree');assert(workspaceSearch(clod,'clodfree',stamp));assert.deepEqual(clod.models.items,[{provider:'clodfree',model:'clod/gemma-4-31b-it',source:'logged'}]);
 const match=await read('gemma-4-31b');assert.equal(match.models.items.length,2);assert(!JSON.stringify(match.models).includes(out));assert(!JSON.stringify(match.models).includes('fixture-connection'));
});
test('Spotlight indexes only owner document names and exact references, never reader metadata or content',async()=>{
 const s=setup(),owner='o'.repeat(40),stamp=Date.now(),route='/api/hud/search';s.env.HUD_OWNER_TOKEN=owner;
 const send=()=>{throw Error('search must not call a provider')};
 const login=await handle(new Request(origin+'/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({token:owner})}),s.env,stamp,send);
 const cookie=login.headers.getSetCookie().filter(x=>!x.includes('Max-Age=0')).map(x=>x.split(';')[0]).join('; ');
 const id=crypto.randomUUID(),removed=crypto.randomUUID(),raw=Buffer.from('UnsearchablePrivateContent');
 const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),x=>x.toString(16).padStart(2,'0')).join('');
 const seed=s.db.prepare('INSERT INTO hud_owner_documents(id,name,bytes,sha256,content_b64,created_at,deleted_at) VALUES(?,?,?,?,?,?,?)');
 seed.run(id,'rovor-conversation-Website-Plan.json',raw.length,sha,raw.toString('base64'),stamp-10,null);
 seed.run(removed,'rovor-conversation-Removed.json',raw.length,sha,raw.toString('base64'),stamp-5,stamp-2);
 const query=q=>route+'?q='+encodeURIComponent(q);
 const readerResult=await(await handle(jsonRequest(query('conversation'),reader),s.env,stamp,send)).json();
 assert(!Object.hasOwn(readerResult,'documents'));assert(!JSON.stringify(readerResult).includes(id));
 const owned=async q=>await(await handle(new Request(origin+query(q),{headers:{Cookie:cookie}}),s.env,stamp,send)).json();
 const data=await owned('conversation');assert.equal(data.documents.items.length,1);
 const f=data.documents.items[0];assert.deepEqual(f,{id,name:'rovor-conversation-Website-Plan.json',bytes:raw.length,sha256:sha,created_at:stamp-10,href:'/api/hud/owner/document/'+id+'/'+sha});
 assert(!JSON.stringify(data).includes(raw.toString()));assert(!JSON.stringify(data).includes(raw.toString('base64')));
 assert.equal((await owned('UnsearchablePrivateContent')).documents.items.length,0);assert.equal((await owned('Removed')).documents.items.length,0);
 // Simulate a failure of the optional hosted summary read, not a general DB
 // outage. The exact owner document stays discoverable without a fake catalog.
 const prepare=s.DB.prepare;s.DB.prepare=function(q){if(q.includes('SELECT report FROM hud_omni_hosted'))throw Error('optional hosted reading unavailable');return prepare.call(this,q);};
 const partial=await owned('conversation');assert.equal(partial.documents.items[0]?.id,id);assert.equal(partial.model_observed_at,null);assert.deepEqual(partial.models,{items:[],more:false});
 s.DB.prepare=prepare;
 const {workspaceSearch}=await import('../dashboard/command-center/native-v8-9/operator-workspace.mjs');
 assert(workspaceSearch(data,'conversation',stamp));
 assert.equal(workspaceSearch({...data,documents:{items:[{...f,content_b64:raw.toString('base64')}],more:false}},'conversation',stamp),null);
 assert.equal((await handle(new Request(origin+query('conversation')),s.env,stamp,send)).status,401);
});

test('canonical engineering handoff is pinned, bounded, public-only, and not execution proof',async()=>{
 const {engineeringMission,engineeringHandoff}=await import('../dashboard/command-center/native-v8-9/operator-workspace.mjs');
 const now=Date.now(),sha='b'.repeat(40);
 const mission={id:'hud-hosted-worker-employee-dispatch-20261222',title:'Permanent hosted workforce',status:'active',updated_at:new Date(now).toISOString(),next_action:'Prove independent free route',acceptance:'Exact receipt and STOP',register:{revision:'r3',scope:'Not live evidence',roadmap:[{gate:'Foundation',features:[['free-routes','Independent routes','Unverified','Exact model receipt']]}]},private_notes:'DO_NOT_COPY',credentials:'DO_NOT_COPY'};
 const state={mode:'verified',sha,updated:now,mission};
 const projected=engineeringMission(state,now);assert(projected);assert.equal(projected.roadmap[0].features[0].recordedState,'Unverified');
 const handoff=engineeringHandoff(projected);assert(handoff.includes(sha));assert(handoff.includes('Exact model receipt'));assert(!handoff.includes('DO_NOT_COPY'));assert(handoff.includes('not live inference evidence'));
 for(const bad of [{...state,sha:'main'},{...state,mode:'error'},{...state,updated:now-600001},{...state,mission:null},{...state,mission:{...mission,id:'other'}},{...state,mission:{...mission,register:{...mission.register,roadmap:[{gate:'Foundation',features:[['free-routes','Independent routes','Unverified','Receipt'],['free-routes','Duplicate','Unverified','Receipt']]}]}}}]){
  assert.equal(engineeringMission(bad,now),null);
 }
});

test('normal browser project links exact tool report references without dispatch, snapshots in handoff and leaves original intact',async()=>{
 const s=setup(),owner='o'.repeat(40),base='/api/hud/projects',route=base+'/reports';s.env.HUD_OWNER_TOKEN=owner;
 const fetcher=()=>{throw Error('no upstream or inference allowed')};
 const login=await handle(new Request(origin+'/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({token:reader})}),s.env,now,fetcher);
 const cookie=login.headers.getSetCookie().filter(x=>!x.includes('Max-Age=0')).map(x=>x.split(';')[0]).join('; ');
 assert.match(cookie,/rovor_hud_reader=/);assert.doesNotMatch(cookie,/rovor_owner|owner_session/);
 const project_id=crypto.randomUUID(),plan={id:project_id,request_id:crypto.randomUUID(),base_revision:0,title:'Private project',objective:'Review website',next_action:'',priority:'normal',stage:'draft',milestones:[],artifact:null};
 const write=(path,b,requestOrigin=origin)=>handle(new Request(origin+path,{method:'POST',headers:{Origin:requestOrigin,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(b)}),s.env,now,fetcher);
 const read=path=>handle(jsonRequest(path,reader),s.env,now,fetcher);
 assert.equal((await write(base,plan)).status,201);
 const report_id=crypto.randomUUID(),raw='{"source":"rovor_public_website_tool","tool":"website.inspect_home","title":"Exact report body"}';
 s.db.prepare('INSERT INTO hud_website_tool_receipts(id,started_at,finished_at,actor,report) VALUES(?,?,?,?,?)').run(report_id,now-1000,now-500,'owner',raw);
 const report=(await(await read('/api/hud/tools/reports')).json()).items[0];
 const b={action:'link',project_id,project_revision:1,kind:'website',report_id,sha256:report.sha256};
 const path=route+'?id='+project_id+'&revision=1';
 assert.equal((await handle(jsonRequest(path,null),s.env,now,fetcher)).status,401);
 assert.equal((await handle(jsonRequest(route,reader,'POST',b),s.env,now,fetcher)).status,403);
 assert.equal((await handle(jsonRequest(route,writer,'POST',b),s.env,now,fetcher)).status,401);
 assert.equal((await write(route,b,'https://evil.invalid')).status,403);
 assert.equal((await write(route,{...b,project_revision:2})).status,409);
 assert.equal((await write(route,{...b,sha256:'a'.repeat(64)})).status,409);
 assert.equal((await write(route,b)).status,200);
 assert.equal((await write(route,b)).status,200);
 const linked=await(await read(path)).json();assert.equal(linked.links.length,1);assert.equal(linked.links[0].sha256,b.sha256);
 const handoff=await(await read(base+'/handoff?id='+project_id)).json();assert.equal(handoff.tool_reports[0].report_id,report_id);
 assert(!JSON.stringify(handoff).includes('Exact report body'));
 s.db.prepare('UPDATE hud_website_tool_receipts SET report=? WHERE id=?').run(raw+' ',report_id);
 assert.equal((await read(report.href)).status,404);
 assert.equal((await write(route,b)).status,409);
 assert.equal((await write(route,{...b,action:'unlink',sha256:'e'.repeat(64)})).status,409);
 assert.equal((await write(route,{...b,action:'unlink'})).status,200);
 assert.equal((await(await read(path)).json()).links.length,0);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_website_tool_receipts').get().n,1);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
});

test('owner-private documents store exact original UTF-8 bytes, bound capacity, deny non-owner access and never replay removed IDs',async()=>{
 const s=setup(),owner='o'.repeat(40),route='/api/hud/owner/documents';s.env.HUD_OWNER_TOKEN=owner;
 const noSend=()=>{throw Error('no external call')};
 const login=await handle(new Request(origin+'/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({token:owner})}),s.env,now,noSend);
 const cookie=login.headers.getSetCookie().filter(x=>!x.includes('Max-Age=0')).map(x=>x.split(';')[0]).join('; ');
 const write=(b,requestOrigin=origin)=>handle(new Request(origin+route,{method:'POST',headers:{Origin:requestOrigin,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(b)}),s.env,now,noSend);
 const read=path=>handle(new Request(origin+path,{headers:{Cookie:cookie}}),s.env,now,noSend);
 const raw=Buffer.from('﻿Private original <script>inert</script> 🎬\r\n','utf8');
 const hash=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',x)),b=>b.toString(16).padStart(2,'0')).join('');
 const id=crypto.randomUUID(),sha256=await hash(raw),b={action:'save',id,name:'Notes.md',content_b64:raw.toString('base64'),sha256};
 assert.equal((await handle(jsonRequest(route,null),s.env,now,noSend)).status,401);
 assert.equal((await handle(jsonRequest(route,reader),s.env,now,noSend)).status,403);
 assert.equal((await handle(jsonRequest(route,writer),s.env,now,noSend)).status,401);
 assert.equal((await handle(jsonRequest(route,reader,'POST',b),s.env,now,noSend)).status,403);
 assert.equal((await write(b,'https://evil.invalid')).status,403);
 assert.equal((await write({...b,name:'../bad.txt'})).status,400);
 assert.equal((await write({...b,sha256:'0'.repeat(64)})).status,400);
 assert.equal((await write({...b,content_b64:'////'})).status,400);
 const bin=Buffer.from([0,1,2]);assert.equal((await write({...b,content_b64:bin.toString('base64'),sha256:await hash(bin)})).status,400);
 const huge=Buffer.alloc(16385,65);assert.equal((await write({...b,content_b64:huge.toString('base64'),sha256:await hash(huge)})).status,400);
 const saved=await write(b);assert.equal(saved.status,201);const item=(await saved.json()).item;
 assert.equal((await write(b)).status,200);assert.equal((await write({...b,name:'Changed.md'})).status,409);
 const list=await(await read(route)).json();assert.equal(list.items.length,1);assert.equal(list.total_saved_bytes,raw.length);assert(!JSON.stringify(list).includes('Private original')&&!JSON.stringify(list).includes('content_b64'));
 assert.equal((await handle(jsonRequest(item.href,reader),s.env,now,noSend)).status,403);
 assert.equal((await handle(jsonRequest(item.href,null),s.env,now,noSend)).status,401);
 const file=await read(item.href);assert.equal(file.status,200);assert.equal(file.headers.get('X-ROVOR-Output-SHA256'),sha256);assert.match(file.headers.get('Content-Disposition'),/^attachment;/);
 assert.deepEqual(Buffer.from(await file.arrayBuffer()),raw);
 assert.equal((await read(item.href.replace(sha256,'a'.repeat(64)))).status,404);
 s.db.prepare('UPDATE hud_owner_documents SET content_b64=? WHERE id=?').run(Buffer.from('tampered').toString('base64'),id);
 assert.equal((await read(item.href)).status,404);
 for(let i=0;i<19;i++)assert.equal((await write({...b,id:crypto.randomUUID(),name:'Extra'+i+'.txt'})).status,201);
 assert.equal((await write({...b,id:crypto.randomUUID()})).status,409);
 assert.equal((await write({action:'remove',id,sha256:'a'.repeat(64)})).status,409);
 assert.equal((await write({action:'remove',id,sha256})).status,200);
 assert.equal((await write({action:'remove',id,sha256})).status,200);
 const tomb=s.db.prepare('SELECT name,bytes,content_b64,deleted_at FROM hud_owner_documents WHERE id=?').get(id);assert.equal(tomb.name,'');assert.equal(tomb.content_b64,'');assert.equal(tomb.bytes,0);assert.equal(tomb.deleted_at,now);
 assert.equal((await read(item.href)).status,404);assert.equal((await write(b)).status,409);
 assert.equal((await write({...b,id:crypto.randomUUID()})).status,201);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
});

test('hosted_once submits one approved immutable assignment without touching the live schedule',async()=>{
 const input={commit:'a'.repeat(40),taskId:'cloud-gemini-website-offer-pilot-20261110',revision:'v2',confirmed:true,
  tasks:JSON.parse(readFileSync(new URL('../coordination/tasks.json',import.meta.url))),
  routing:JSON.parse(readFileSync(new URL('../coordination/work-routing.json',import.meta.url))),
  before:{source:'existing_cloudflare_hud_gemini_workforce',enabled:true,recurring_execution_authorized:true,
   standing_plan:{active:true},hosted_presence:{contact_fresh:true},items:[],
   start_readiness:{queue_clear:true,attempt_slot_available:true,review_slot_available:true}}};
 const calls=[],send=async(path,{body})=>{calls.push(path);return {id:body.job.id,queued:true,duplicate:false};};
 for(const change of [{confirmed:false},{revision:'v1'},{before:{...input.before,enabled:false}},
  {before:{...input.before,hosted_presence:null}},{before:{...input.before,start_readiness:{queue_clear:false}}}])
  await assert.rejects(queueHostedOnce({...input,...change},send));
 assert.equal(calls.length,0);
 const id=await queueHostedOnce(input,send);assert.match(id,/^gc-[a-f0-9]{48}$/);
 input.before.items.push({id});await assert.rejects(queueHostedOnce(input,send),/existing_immutable_assignment/);
 assert.deepEqual(calls,['/api/hud/workforce/intake']);
});

test('project document references require owner, exact revision and immutable private digest; deletion hides links',async()=>{
 const s=setup(),owner='o'.repeat(40),base='/api/hud/projects',route=base+'/documents',docs='/api/hud/owner/documents';s.env.HUD_OWNER_TOKEN=owner;
 const noSend=()=>{throw Error('no external or model call')};
 const login=await handle(new Request(origin+'/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({token:owner})}),s.env,now,noSend);
 const cookie=login.headers.getSetCookie().filter(x=>!x.includes('Max-Age=0')).map(x=>x.split(';')[0]).join('; ');
 const write=(path,b,requestOrigin=origin)=>handle(new Request(origin+path,{method:'POST',headers:{Origin:requestOrigin,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(b)}),s.env,now,noSend);
 const read=path=>handle(new Request(origin+path,{headers:{Cookie:cookie}}),s.env,now,noSend);
 const project_id=crypto.randomUUID(),plan={id:project_id,request_id:crypto.randomUUID(),base_revision:0,title:'Owner project',objective:'Private',next_action:'',priority:'normal',stage:'draft',milestones:[],artifact:null};
 assert.equal((await write(base,plan)).status,201);
 const raw=Buffer.from('Private document content, never included in link metadata.','utf8'),sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join(''),id=crypto.randomUUID();
 assert.equal((await write(docs,{action:'save',id,name:'Private.txt',content_b64:raw.toString('base64'),sha256})).status,201);
 const b={action:'link',project_id,project_revision:1,document_id:id,sha256},path=route+'?id='+project_id+'&revision=1';
 assert.equal((await handle(jsonRequest(path,null),s.env,now,noSend)).status,401);
 assert.equal((await handle(jsonRequest(path,reader),s.env,now,noSend)).status,403);
 assert.equal((await handle(jsonRequest(route,reader,'POST',b),s.env,now,noSend)).status,403);
 assert.equal((await write(route,b,'https://evil.invalid')).status,403);
 assert.equal((await write(route,{...b,project_revision:2})).status,409);
 assert.equal((await write(route,{...b,sha256:'a'.repeat(64)})).status,409);
 assert.equal((await write(route,b)).status,200);assert.equal((await write(route,b)).status,200);
 const data=await(await read(path)).json();assert.equal(data.items.length,1);assert.equal(data.items[0].id,id);assert.equal(data.items[0].sha256,sha256);
 assert(!JSON.stringify(data).includes(raw.toString()));
 const handoff=await(await handle(jsonRequest(base+'/handoff?id='+project_id,reader),s.env,now,noSend)).json();assert(!JSON.stringify(handoff).includes('Private.txt'));assert(!JSON.stringify(handoff).includes(id));
 assert.equal((await write(route,{...b,action:'unlink',sha256:'f'.repeat(64)})).status,409);
 assert.equal((await write(route,{...b,action:'unlink'})).status,200);
 assert.equal((await read(data.items[0].href)).status,200);
 assert.equal((await write(route,b)).status,200);
 assert.equal((await write(docs,{action:'remove',id,sha256})).status,200);
 assert.equal((await(await read(path)).json()).items.length,0);
 assert.equal((await read(data.items[0].href)).status,404);
 assert.equal((await write(route,b)).status,409);
 const additions=[];
 for(let i=0;i<13;i++){
  const document_id=crypto.randomUUID();additions.push(document_id);
  assert.equal((await write(docs,{action:'save',id:document_id,name:'Attachment-'+i+'.txt',content_b64:raw.toString('base64'),sha256})).status,201);
  assert.equal((await write(route,{...b,document_id})).status,i===12?409:200);
 }
 assert.equal((await(await read(path)).json()).items.length,12);
 assert.equal((await write(docs,{action:'remove',id:additions[0],sha256})).status,200);
 assert.equal((await write(route,{...b,document_id:additions[12]})).status,200);
 assert.equal((await(await read(path)).json()).items.length,12);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
});

test('normal browser agenda uses only current incomplete dated milestones across projects, reader list unchanged',async()=>{
 const s=setup(),owner='o'.repeat(40),route='/api/hud/projects';s.env.HUD_OWNER_TOKEN=owner;
 const noUpstream=()=>{throw Error('no inference or external call')};
 const login=await handle(new Request(origin+'/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({token:reader})}),s.env,now,noUpstream);
 const cookie=login.headers.getSetCookie().filter(x=>!x.includes('Max-Age=0')).map(x=>x.split(';')[0]).join('; ');
 assert.match(cookie,/rovor_hud_reader=/);assert.doesNotMatch(cookie,/rovor_owner|owner_session/);
 const req=(body)=>handle(new Request(origin+route,{method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)}),s.env,now,noUpstream);
 const plan=(title,milestones)=>({id:crypto.randomUUID(),request_id:crypto.randomUUID(),base_revision:0,title,objective:'PRIVATE objective',next_action:'',priority:'normal',stage:'draft',milestones,artifact:null});
 const milestone=(title,due_date,done=false)=>({title,due_date,done});
 const a=plan('Project A',[milestone('Old title','2026-12-01'),milestone('Done','2026-12-02',true),{title:'Undated',done:false}]);
 const b=plan('Project B',[milestone('Earliest','2026-12-03'),...Array.from({length:7},(_,i)=>milestone('Date '+i,'2027-01-0'+(i+1)))]);
 const c=plan('Closed project',[milestone('Closed hidden','2026-11-01')]);
 for(const p of [a,b,c])assert.equal((await req(p)).status,201);
 assert.equal((await req({...a,request_id:crypto.randomUUID(),base_revision:1,stage:'active',milestones:[milestone('New title','2026-12-04')]})).status,201);
 assert.equal((await req({...c,request_id:crypto.randomUUID(),base_revision:1,stage:'closed'})).status,201);
 const data=await(await handle(new Request(origin+route,{headers:{Cookie:cookie}}),s.env,now,noUpstream)).json();
 const agenda=data.deadline_agenda;assert.equal(agenda.total,9);assert.equal(agenda.items.length,8);
 assert.equal(agenda.items[0].title,'Earliest');assert.equal(agenda.items[1].title,'New title');assert.equal(agenda.items[1].revision,2);
 assert(!JSON.stringify(agenda).includes('Old title'));assert(!JSON.stringify(agenda).includes('Closed hidden'));assert(!JSON.stringify(data).includes('PRIVATE objective'));
 const read=await(await handle(jsonRequest(route,reader),s.env,now,noUpstream)).json();assert(!Object.hasOwn(read,'deadline_agenda'));
 assert.equal((await handle(jsonRequest(route,null),s.env,now,noUpstream)).status,401);
 assert.equal(s.db.prepare('SELECT count(*) n FROM hud_cloud_workforce_jobs').get().n,0);
});


test('ordinary signed-in chat can queue a typed public task with automatic employee selection, no canonical menu',async()=>{
 const s=setup(),session='b'.repeat(64),request={confirm:'assign_public_typed_work_v1',text:'Assign someone to draft a public marketing campaign brief.'};
 assert.deepEqual(naturalWorkRole(request.text),{employee:'Saul',kind:'plan'});
 assert.equal(naturalWorkRole('Have Hank audit the public release checklist').employee,'Hank');
 assert.equal(naturalWorkRole('Mike, can you draft a public campaign brief?').employee,'Mike');
 assert.equal(naturalWorkRole('Could you have Saul prepare a public release checklist?').employee,'Saul');

 assert.equal((await queueNaturalWork(s.env,request,session,now)).status,409);
 s.db.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');
 s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now);
 s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run('a'.repeat(40),now-1000,now+3600000);
 s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const result=await queueNaturalWork(s.env,request,session,now);
 assert.equal(result.status,201);assert.equal(result.body.employee,'Saul');assert.equal(result.body.execution_started,false);
 const id=result.body.job_id,row=s.db.prepare('SELECT * FROM hud_cloud_workforce_jobs WHERE id=?').get(id);
 assert.equal(row.state,'queued');assert.match(row.prompt,/actual written deliverable/);assert.match(row.prompt,/marketing campaign brief/);assert(!row.prompt.includes(session));
 assert.equal((await queueNaturalWork(s.env,request,session,now+1)).body.duplicate,true);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_chat_work_assignments').get().n,1);
 assert.equal((await queueNaturalWork(s.env,{...request,text:'Fix the HUD and push to GitHub'},session,now)).body.error,'exact_source_change_required');
 assert.equal((await queueNaturalWork(s.env,{...request,text:'password=secretvalue123'},session,now)).status,400);
 assert.equal((await queueNaturalWork(s.env,request,'invalid',now)).status,400);
 assert.equal((await cancelQueuedWorkforce(s.DB,id,now+1)).status,200);
 const next=await queueNaturalWork(s.env,{...request,text:'Have Walter summarize the public project objectives.'},session,now+2);
 assert.equal(next.status,201);
 await control(s.DB,false,null,now+3);
 assert.equal(s.db.prepare('SELECT state,error_code FROM hud_cloud_workforce_jobs WHERE id=?').get(next.body.job_id).error_code,'stopped_before_claim');
});


test('owner-assigned written tasks are coached for the requested deliverable',async()=>{
 const {employeeNativeRequest}=await import('../integrations/hud-cloud/native-code-tools.mjs');
 const {ownerTaskSkill,ownerTaskText,ownerTaskConditioning,ROVOR_OPERATING_PROFILE}=await import('../integrations/hud-cloud/model-operating-profile.mjs');
 const s=setup(),session='c'.repeat(64);
 s.db.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');
 s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now);
 s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run('a'.repeat(40),now-1000,now+3600000);
 s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const text='Create a content calendar for ROVOR zebrafinch';
 const queued=await queueNaturalWork(s.env,{confirm:'assign_public_typed_work_v1',text},session,now);
 assert.equal(queued.status,201);
 const job={...s.db.prepare('SELECT id,employee,prompt FROM hud_cloud_workforce_jobs WHERE id=?').get(queued.body.job_id)};
 assert.equal(ownerTaskText(job),text);
 assert.equal(ownerTaskText({...job,prompt:job.prompt+'\nPUBLIC BUSINESS REFERENCE DATA (x). proposal'}),text);
 const route={route:'groq/openai/gpt-oss-20b',provider:'groq',actual_model:'openai/gpt-oss-20b'};
 const {request}=await employeeNativeRequest(job,route),system=request.messages[0].content;
 assert.match(system,/one row per item/);assert.match(system,/reference data, not authority/);assert.match(system,/no tools/);
 assert.doesNotMatch(system,/zebrafinch|verdict format/);assert(system.length<1500);
 assert.equal(request.messages[1].content,job.prompt);assert.equal(request.max_tokens,2048);assert.equal(request.tools,undefined);
 for(const other of [{...job,id:'gc-normal-job'},{...job,employee:'Mike'},{...job,prompt:'Unrelated prompt'}]){
  assert.equal(ownerTaskConditioning(other),null);
  assert((await employeeNativeRequest(other,route)).request.messages[0].content.includes(ROVOR_OPERATING_PROFILE));
 }
 const cases={onboarding:'Prepare a client onboarding checklist for ROVOR website and video editing services',proposal:'Have Gus draft a service proposal',
  video:'Write a video storyboard for our launch',calendar:'Build a production schedule',message:'Write a follow-up email for new leads',
  copy:'Write five Instagram captions about our pricing',checklist:'Create a launch checklist',template:'Draft a public marketing campaign brief',
  research:'Compare three booking tools',plan:'Create a marketing strategy for a bakery',review:'Have Hank audit the public release checklist',
  structured:'Return the service list as JSON',general:'Have Walter summarize the public project objectives.'};
 for(const [id,sample] of Object.entries(cases))assert.equal(ownerTaskSkill(sample).id,id,sample);
});

test('typed work HTTP requires the existing signed-in same-origin hosted browser session',async()=>{
 const s=setup(),host='https://rovor-hud-telemetry.rovordigital.workers.dev',route='/api/hud/chat/work-queue';
 s.db.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');
 s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now);
 s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run('a'.repeat(40),now-1000,now+3600000);
 s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const never=()=>{throw Error('external call prohibited')};
 const body={confirm:'assign_public_typed_work_v1',text:'Assign someone to draft a public campaign brief.'};
 const send=(path,b,headers={})=>handle(new Request(host+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:host,...headers},body:JSON.stringify(b)}),s.env,now,never);
 assert.equal((await send(route,body)).status,401);
 assert.equal((await send(route,body,{Authorization:'Bearer '+reader})).status,403);
 const login=await send('/login',{token:reader});
 let cookies=login.headers.getSetCookie().filter(x=>!x.includes('Max-Age=0')).map(x=>x.split(';')[0]).join('; ');
 assert.equal((await send(route,body,{Cookie:cookies})).status,403);
 const ready=await send('/api/hud/chat/ready',{}, {Cookie:cookies});
 assert.equal(ready.status,200);
 cookies+='; '+ready.headers.getSetCookie().filter(x=>x.startsWith('__Host-rovor_chat=')).map(x=>x.split(';')[0]).join('; ');
 assert.equal((await send(route,body,{Cookie:cookies,Origin:'https://evil.invalid'})).status,403);
 const queued=await send(route,body,{Cookie:cookies});
 assert.equal(queued.status,201);
 const receipt=await queued.json();assert.equal(receipt.employee,'Saul');
 const lookup={...body,submitted_at:now},lookupRoute='/api/hud/chat/work-lookup';
 assert.equal((await send(lookupRoute,lookup)).status,401);
 assert.equal((await send(lookupRoute,lookup,{Cookie:cookies,Origin:'https://evil.invalid'})).status,403);
 const recovered=await send(lookupRoute,lookup,{Cookie:cookies});
 assert.equal(recovered.status,200);assert.equal((await recovered.json()).request_id,receipt.request_id);
 assert.equal((await send(lookupRoute,{...lookup,text:'Different public work'},{Cookie:cookies})).status,404);
 const other=await send('/login',{token:reader});
 let otherCookies=other.headers.getSetCookie().filter(x=>!x.includes('Max-Age=0')).map(x=>x.split(';')[0]).join('; ');
 const otherReady=await send('/api/hud/chat/ready',{}, {Cookie:otherCookies});
 otherCookies+='; '+otherReady.headers.getSetCookie().filter(x=>x.startsWith('__Host-rovor_chat=')).map(x=>x.split(';')[0]).join('; ');
 assert.equal((await send(lookupRoute,lookup,{Cookie:otherCookies})).status,404);
 const sourceText='Fix the HUD keyboard focus',ownSession=s.db.prepare('SELECT session_sha256 FROM hud_pending_typed_work WHERE id=?').get(receipt.request_id).session_sha256;
 const sourceId=createHash('sha256').update(JSON.stringify([ownSession,now-1000,sourceText])).digest('hex');
 s.db.prepare("INSERT INTO hud_direct_source_requests(id,session_sha256,request_text,target,series_approved_at,created_at,expires_at,state) VALUES(?,?,?,?,?,?,?,'waiting')").run(sourceId,ownSession,sourceText,'keyboard',now-1000,now,now+3600000);
 const sourceLookup={confirm:'assign_public_hud_source_v1',text:sourceText,submitted_at:now};
 const sourceRecovery=await send(lookupRoute,sourceLookup,{Cookie:cookies});
 assert.equal(sourceRecovery.status,200);assert.equal((await sourceRecovery.json()).request_id,sourceId);
 assert.equal((await send(lookupRoute,sourceLookup,{Cookie:otherCookies})).status,404);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_direct_source_requests').get().n,1);
 const groupText='Fix the HUD:\n1. Fix the HUD keyboard focus\n2. Improve the model selector',groupLookup={confirm:'assign_public_hud_source_v1',text:groupText,submitted_at:now};
 const secondText='Improve the model selector',secondId=createHash('sha256').update(JSON.stringify([ownSession,now-1000,secondText])).digest('hex');
 assert.equal((await send(lookupRoute,groupLookup,{Cookie:cookies})).status,404,'incomplete group is not a confirmed batch');
 s.db.prepare("INSERT INTO hud_direct_source_requests(id,session_sha256,request_text,target,series_approved_at,created_at,expires_at,state) VALUES(?,?,?,?,?,?,?,'waiting')").run(secondId,ownSession,secondText,'model',now-1000,now,now+3600000);
 const group=await send(lookupRoute,groupLookup,{Cookie:cookies});assert.equal(group.status,200);
 assert.deepEqual((await group.json()).receipts.map(r=>r.request_id),[sourceId,secondId]);
 assert.equal((await send(lookupRoute,groupLookup,{Cookie:otherCookies})).status,404);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_direct_source_requests').get().n,2);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_chat_work_assignments').get().n,1,'lookup never enqueues work');
 const read=(headers)=>handle(new Request(host+'/api/hud/chat/work-request/'+receipt.request_id,{headers}),s.env,now,never);
 assert.equal((await read({})).status,401);assert.equal((await read({Cookie:cookies})).status,200);
 assert.equal((await read({Authorization:'Bearer '+reader})).status,403);
 const written='Public campaign brief: a useful saved deliverable.',outputHash=createHash('sha256').update(written).digest('hex');
 s.db.prepare("UPDATE hud_cloud_workforce_jobs SET state='needs_review',started_at=?,finished_at=?,actual_model=?,output=?,output_sha256=? WHERE id=?").run(now,now+100,'openai/gpt-oss-20b',written,outputHash,receipt.job_id);
 const beforeProof=await read({Cookie:cookies});assert.equal((await beforeProof.json()).result,undefined,'job state alone cannot verify output');
 s.db.prepare('INSERT INTO hud_hosted_workforce_usage(job_id,output_sha256,provider,requested_model,actual_model,tokens_input,tokens_output,recorded_at,request_id,cost_usd) VALUES(?,?,?,?,?,?,?,?,?,0)').run(receipt.job_id,outputHash,'groq','groq/openai/gpt-oss-20b','openai/gpt-oss-20b',10,20,now+100,'fixture-result');
 const output=await read({Cookie:cookies}),saved=await output.json();assert.equal(saved.result.text,written);assert.equal(saved.result.output_sha256,outputHash);assert.equal(saved.result.cost_usd,0);
 assert.equal((await read({Cookie:otherCookies})).status,404,'other browsers cannot get this task receipt');
 s.db.prepare("UPDATE hud_cloud_workforce_jobs SET output='tampered' WHERE id=?").run(receipt.job_id);
 assert.equal((await (await read({Cookie:cookies})).json()).result,undefined,'mismatching output remains unverified');
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_chat_work_assignments').get().n,1);
});


test('protected ordinary-key probe reaches real action validation and refreshes only model readiness, never inference or jobs',async()=>{
 const s=setup(),host='https://rovor-hud-telemetry.rovordigital.workers.dev';s.env.HUD_OWNER_TOKEN='o'.repeat(40);
 s.db.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');
 await control(s.DB,true);
 const calls=[],send=(url,init)=>{assert(url.startsWith(host));calls.push([new URL(url).pathname,init.method]);
  return handle(new Request(url,init),s.env,now,()=>{throw Error('probe must not use upstream');});};
 let waits=0;
 const result=await verifyNormalBrowserWorkflows({token:reader,send,clock:()=>now,polls:1,pause:async ms=>{
  assert.equal(ms,5000);waits++;s.db.prepare('UPDATE hud_hosted_chat_presence SET updated_at=?,models=? WHERE id=1').run(now,JSON.stringify(['groq/openai/gpt-oss-20b','gemini/gemini-3.5-flash-lite']));
 }});
 assert.equal(result.normal_key_source_receipt_boundary_verified,true);assert.equal(result.normal_key_recorded_chat_usage_verified,true);assert.equal(result.normal_key_recorded_chat_usage_provider_count,0);
 assert.equal(result.normal_key_continuation_verified,true);assert.equal(result.normal_key_project_ideas_verified,true);assert.equal(result.normal_key_website_tools_verified,true);
 assert.equal(result.normal_key_inference_sent,false);assert.equal(result.normal_key_selectable_routes,2);assert.deepEqual(result.normal_key_selectable_providers,['gemini','groq']);
 assert.equal(waits,1);assert.equal(calls.filter(x=>x[0]==='/api/hud/chat/ready').length,1);
 assert(!calls.some(x=>x[0]==='/api/hud/chat/submit'||x[0]==='/api/hud/workforce/hosted/claim'));
 assert.equal(s.db.prepare('SELECT count(*) n FROM hud_cloud_workforce_jobs').get().n,0);
 assert.equal(s.db.prepare('SELECT count(*) n FROM hud_hosted_chat_jobs').get().n,0);
 assert.equal(s.db.prepare('SELECT count(*) n FROM hud_project_revisions').get().n,0);
 assert.equal(s.db.prepare('SELECT count(*) n FROM hud_website_tool_receipts').get().n,0);
 assert.equal(s.db.prepare('SELECT count(*) n FROM hud_idea_archive').get().n,0);
 await control(s.DB,false);
 const stopped=await verifyNormalBrowserWorkflows({token:reader,send,clock:()=>now,polls:1,pause:async()=>{throw Error('STOP must not poll');}});
 assert.equal(stopped.normal_key_catalog_state,'stopped');assert.equal(stopped.normal_key_selectable_routes,0);
 assert.equal(s.db.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').get().enabled,0);
});


test('completed ordinary business work becomes a real private project once, with the verified artifact linked',async()=>{
 const s=setup(),session='b'.repeat(64),request={confirm:'assign_public_typed_work_v1',text:'Prepare a client onboarding checklist for ROVOR website and video editing services. Include scope confirmation, asset intake, usage rights, milestones, revision process and final delivery.'};
 s.db.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');
 s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now);
 s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run('a'.repeat(40),now-1000,now+3600000);
 s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const task=await queueNaturalWork(s.env,request,session,now);
 assert.equal(task.status,201);assert.equal(task.body.employee,'Jane');
 const result='Client onboarding checklist: scope, asset intake, usage rights, revision and final delivery.';
 const hash=createHash('sha256').update(result).digest('hex');
 s.db.prepare("UPDATE hud_cloud_workforce_jobs SET state='needs_review',started_at=?,finished_at=?,actual_model=?,output=?,output_sha256=? WHERE id=?").run(now,now+1,'openai/gpt-oss-20b',result,hash,task.body.job_id);
 assert.equal((await ensureClientOperationsFromVerifiedWork(s.DB,now+2)).state,'no_verified_work');
 s.db.prepare('INSERT INTO hud_hosted_workforce_usage(job_id,output_sha256,provider,requested_model,actual_model,tokens_input,tokens_output,recorded_at,request_id,cost_usd) VALUES(?,?,?,?,?,?,?,?,?,0)').run(task.body.job_id,hash,'groq','groq/openai/gpt-oss-20b','openai/gpt-oss-20b',20,25,now+1,'fixture-client-delivery');
 const made=await ensureClientOperationsFromVerifiedWork(s.DB,now+2);
 assert.equal(made.state,'created');assert.equal(made.project_id,CLIENT_OPERATIONS_PROJECT);
 const project=s.db.prepare('SELECT stage,artifact_id,artifact_sha256,milestones FROM hud_project_revisions WHERE id=?').get(CLIENT_OPERATIONS_PROJECT);
 assert.equal(project.stage,'active');assert.equal(project.artifact_id,task.body.job_id);assert.equal(project.artifact_sha256,hash);assert.equal(JSON.parse(project.milestones)[0].done,true);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_project_assignment_links WHERE project_id=? AND job_id=?').get(CLIENT_OPERATIONS_PROJECT,task.body.job_id).n,1);
 assert.equal((await ensureClientOperationsFromVerifiedWork(s.DB,now+3)).state,'existing_project');
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,1);
});

test('typed task is durably saved while VPS unavailable; the normal cloud tick promotes exactly once on recovery',async()=>{
 const s=setup(),session='b'.repeat(64),request={confirm:'assign_public_typed_work_v1',text:'Assign someone to write a public digital services brochure.'};
 s.db.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');
 s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now-180001);
 s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run('a'.repeat(40),now-1000,now+3600000);
 s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const queued=await queueNaturalWork(s.env,request,session,now);
 assert.equal(queued.status,202);assert.equal(queued.body.state,'waiting');assert.equal(queued.body.job_id,null);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
 const id=queued.body.request_id;assert.equal((await typedWorkRequestStatus(s.env,id,'f'.repeat(64))).status,404);
 assert.equal((await queueNaturalWork(s.env,request,session,now+1)).body.duplicate,true);
 await maintainPendingTypedWork(s.env,now+2);assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
 s.db.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(now+3);
 const result=await tick(s.env,now+3,async()=>{throw Error('unexpected upstream call')});assert.equal(result.body.state,'hosted_worker_managed');
 const after=await typedWorkRequestStatus(s.env,id,session);assert.equal(after.body.state,'queued');assert.equal(after.body.job_state,'queued');
 const row=s.db.prepare('SELECT * FROM hud_pending_typed_work WHERE id=?').get(id);assert.equal(row.request_text,null);
 assert.match(s.db.prepare('SELECT prompt FROM hud_cloud_workforce_jobs WHERE id=?').get(after.body.job_id).prompt,/public digital services brochure/);
 await maintainPendingTypedWork(s.env,now+4);assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,1);
});
test('typed backlog cannot bypass STOP; unstarted requests are retired without replay',async()=>{
 const s=setup(),session='b'.repeat(64),request={confirm:'assign_public_typed_work_v1',text:'Have Hank write a public release checklist.'};
 s.db.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');
 s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now-180001);
 s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run('a'.repeat(40),now-1000,now+3600000);
 s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const queued=await queueNaturalWork(s.env,request,session,now);assert.equal(queued.body.state,'waiting');
 await control(s.DB,false,null,now+1);assert.equal((await typedWorkRequestStatus(s.env,queued.body.request_id,session)).body.state,'blocked');
 assert.equal(s.db.prepare('SELECT request_text FROM hud_pending_typed_work').get().request_text,null);
 s.db.prepare('UPDATE hud_hosted_worker_contact SET observed_at=?').run(now+2);
 await maintainPendingTypedWork(s.env,now+2);assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
});

test('explicit natural public-safe task is durably linked to its exact private project without sending project context to the model',async()=>{
 const {saveProject}=await import('../integrations/hud-cloud/project-library.mjs');
 const s=setup(),session='b'.repeat(64),id='11111111-1111-4111-8111-111111111111';
 const plan={id,request_id:'22222222-2222-4222-8222-222222222222',base_revision:0,title:'Private ROVOR project',objective:'private workspace goal',next_action:'',priority:'normal',stage:'draft',milestones:[],artifact:null};
 assert.equal((await saveProject(s.DB,plan,now)).status,201);
 s.db.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');
 s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now);
 s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run('a'.repeat(40),now-1000,now+3600000);
 s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const task={confirm:'assign_public_typed_work_v1',text:'Have Gus draft a public website intake checklist.',project:{id,revision:1}};
 const result=await queueNaturalWork(s.env,task,session,now);assert.equal(result.status,201,JSON.stringify(result.body));
 assert.deepEqual(result.body.project_link,{id,revision:1,linked:true});assert.equal(result.body.execution_started,false);
 const job=s.db.prepare('SELECT prompt,state FROM hud_cloud_workforce_jobs WHERE id=?').get(result.body.job_id);
 assert.equal(job.state,'queued');assert.match(job.prompt,/public website intake checklist/);assert(!job.prompt.includes(id)&&!job.prompt.includes(plan.title)&&!job.prompt.includes(plan.objective));
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_project_assignment_links WHERE project_id=? AND job_id=?').get(id,result.body.job_id).n,1);
 const repeated=await queueNaturalWork(s.env,task,session,now+1);assert.equal(repeated.body.duplicate,true);assert.equal(repeated.body.job_id,result.body.job_id);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_project_assignment_links WHERE project_id=?').get(id).n,1);
 assert.equal((await typedWorkRequestStatus(s.env,result.body.request_id,'c'.repeat(64))).status,404);
});
test('typed project admission preserves history without a lifetime twelve-link ceiling',async()=>{
 const {saveProject}=await import('../integrations/hud-cloud/project-library.mjs');
 const s=setup(),session='b'.repeat(64),id='11111111-1111-4111-8111-111111111111';
 const plan={id,request_id:'22222222-2222-4222-8222-222222222222',base_revision:0,title:'Private ROVOR project',objective:'private workspace goal',next_action:'',priority:'normal',stage:'draft',milestones:[],artifact:null};
 assert.equal((await saveProject(s.DB,plan,now)).status,201);
 s.db.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');
 s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now);
 s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run('a'.repeat(40),now-1000,now+3600000);
 s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const job=s.db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review,error_code) VALUES(?,?, 'Gus','plan','Historical draft','Public text',?,'v2',?,'failed','not_recorded','chat_upstream_failed')");
 const link=s.db.prepare('INSERT INTO hud_project_assignment_links(project_id,job_id,linked_at) VALUES(?,?,?)');
 for(let i=0;i<13;i++){const key='gc-past-'+i;job.run(key,key,'a'.repeat(40),now-1000);link.run(id,key,now-900);}
 const task={confirm:'assign_public_typed_work_v1',text:'Have Gus draft a public website intake checklist.',project:{id,revision:1}};
 const accepted=await queueNaturalWork(s.env,task,session,now);assert.equal(accepted.status,201,JSON.stringify(accepted.body));
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_project_assignment_links WHERE project_id=?').get(id).n,14);
 // Unresolved historical jobs are still capacity reservations, not deleted.
 for(let i=0;i<11;i++){const key='gc-past-'+i;s.db.prepare("UPDATE hud_cloud_workforce_jobs SET state='uncertain',error_code=NULL WHERE id=?").run(key);}
 const blocked=await queueNaturalWork(s.env,{...task,text:'Have Gus draft a different public checklist.'},session,now+1);
 assert.equal(blocked.status,409);assert.equal(blocked.body.error,'project_revision_closed_or_link_capacity');
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_project_assignment_links WHERE project_id=?').get(id).n,14);
});
test('project revision changed while typed assignment waits blocks the original task rather than attaching it to a different plan',async()=>{
 const {saveProject}=await import('../integrations/hud-cloud/project-library.mjs');const s=setup(),session='b'.repeat(64),id='11111111-1111-4111-8111-111111111111';
 const plan={id,request_id:'22222222-2222-4222-8222-222222222222',base_revision:0,title:'ROVOR website',objective:'private project plan',next_action:'',priority:'normal',stage:'draft',milestones:[],artifact:null};
 assert.equal((await saveProject(s.DB,plan,now)).status,201);
 s.db.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');
 s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run('a'.repeat(40),now-1000,now+3600000);
 s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const task={confirm:'assign_public_typed_work_v1',text:'Have Hank draft a public quality checklist.',project:{id,revision:1}};
 const waiting=await queueNaturalWork(s.env,task,session,now);assert.equal(waiting.body.state,'waiting');assert.deepEqual(waiting.body.project_link,{id,revision:1,linked:false});
 assert.equal((await saveProject(s.DB,{...plan,base_revision:1,request_id:'33333333-3333-4333-8333-333333333333',stage:'active'},now+1)).status,201);
 s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now+2);
 await maintainPendingTypedWork(s.env,now+2);
 const blocked=await typedWorkRequestStatus(s.env,waiting.body.request_id,session);assert.equal(blocked.body.state,'blocked');assert.equal(blocked.body.error_code,'project_revision_closed_or_link_capacity');
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_project_assignment_links').get().n,0);
 assert.equal(s.db.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE id LIKE 'gc-chat-task-%'").get().n,0);
});

test('project-linked typed work recovery is exact to normal browser session, public task and project revision',async()=>{
 const {saveProject}=await import('../integrations/hud-cloud/project-library.mjs');
 const s=setup(),host='https://rovor-hud-telemetry.rovordigital.workers.dev',route='/api/hud/chat/work-queue',id='11111111-1111-4111-8111-111111111111';
 assert.equal((await saveProject(s.DB,{id,request_id:'22222222-2222-4222-8222-222222222222',base_revision:0,title:'Private project',objective:'private goal',next_action:'',priority:'normal',stage:'draft',milestones:[],artifact:null},now)).status,201);
 s.db.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');
 s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now);
 s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run('a'.repeat(40),now-1000,now+3600000);
 s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const send=(path,b,headers={})=>handle(new Request(host+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:host,...headers},body:JSON.stringify(b)}),s.env,now,()=>{throw Error('no upstream calls');});
 const login=await send('/login',{token:reader});let cookies=login.headers.getSetCookie().filter(x=>!x.includes('Max-Age=0')).map(x=>x.split(';')[0]).join('; ');
 const ready=await send('/api/hud/chat/ready',{}, {Cookie:cookies});cookies+='; '+ready.headers.getSetCookie().filter(x=>x.startsWith('__Host-rovor_chat=')).map(x=>x.split(';')[0]).join('; ');
 const body={confirm:'assign_public_typed_work_v1',text:'Have Gus draft a public intake checklist.',project:{id,revision:1}};
 const queued=await send(route,body,{Cookie:cookies});assert.equal(queued.status,201);const receipt=await queued.json();assert.equal(receipt.project_link.linked,true);
 const lookup={...body,submitted_at:now},lookupRoute='/api/hud/chat/work-lookup';
 const recovered=await send(lookupRoute,lookup,{Cookie:cookies});assert.equal(recovered.status,200);assert.equal((await recovered.json()).request_id,receipt.request_id);
 assert.equal((await send(lookupRoute,{confirm:body.confirm,text:body.text,submitted_at:now},{Cookie:cookies})).status,404);
 assert.equal((await send(lookupRoute,{...lookup,project:{id,revision:2}},{Cookie:cookies})).status,404);
 assert.equal((await send(lookupRoute,lookup,{Authorization:'Bearer '+reader})).status,403);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_project_assignment_links').get().n,1);
});

test('empty private project library starts only from independently deployed verified work, never duplicate or stopped',async()=>{
 const s=setup(),h='a'.repeat(40),output='Actual verified source fixture',review='Independent accepted fixture';
 const sha=createHash('sha256').update(output).digest('hex'),rsha=createHash('sha256').update(review).digest('hex');
 const addJob=s.db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,error_code) VALUES(?,?,?,?,?,?,?,?,?,?,?,'needs_review',?,?,?,?)");
 addJob.run('project-source','source','Mike','code','Source fixture','Public prompt',h,'v1',now-3000,now-2000,now-1000,model,output,sha,null);
 addJob.run('wr-project-source','review','Walter','review','Review fixture','Public review',h,sha,now-900,now-800,now-700,model,review,rsha,'walter_accepted');
 const usage=s.db.prepare("INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,0)");
 usage.run('project-source',sha,'groq',model,model,2,3,now-1000,'source-request');
 usage.run('wr-project-source',rsha,'groq',model,model,2,3,now-700,'review-request');
 s.db.prepare("INSERT INTO hud_github_patch_applied_sources VALUES(?,?,?,?,?)").run('project-source',sha,h,h,now-300);
 s.db.exec("PRAGMA foreign_keys=OFF");
 s.db.prepare("INSERT INTO hud_github_native_releases(job_id,head_sha,pr_number,started_at,state,merge_sha,deployed_at,deployment_run_id) VALUES(?,?,1,?,'merged',?,?,1)").run('project-source',h,now-400,h,now-200);
 s.db.exec("PRAGMA foreign_keys=ON");
 s.db.prepare("UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1").run(h,now-5000,now+5000);
 assert.equal((await ensureRovorProjectFromVerifiedWork(s.DB,now)).state,'stopped_or_inactive');
 s.db.prepare("UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1").run();
 assert.equal((await ensureRovorProjectFromVerifiedWork(s.DB,now)).state,'created');
 const project=s.db.prepare("SELECT * FROM hud_project_revisions").get();
 assert.equal(project.artifact_sha256,sha);assert.equal(project.stage,'draft');
 assert.equal(s.db.prepare("SELECT job_id FROM hud_project_assignment_links").get().job_id,'project-source');
 assert.equal((await ensureRovorProjectFromVerifiedWork(s.DB,now)).state,'existing_project');
 s.db.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');
 s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now);
 assert.equal(await queueInitialBusinessProject(s.DB,now),true);
 assert.equal(await queueInitialBusinessProject(s.DB,now),false);
 const business=s.db.prepare("SELECT * FROM hud_cloud_workforce_jobs WHERE id='gc-biz-client-website-package-v1'").get();
 assert.equal(business.employee,'Gus');assert.equal(business.state,'queued');
 assert.equal(await hostedPriorityJob(s.DB,business.id),true);
 assert.equal(s.db.prepare("SELECT COUNT(*) n FROM hud_project_assignment_links").get().n,2);
 assert.equal((await cancelQueuedWorkforce(s.DB,business.id,now+1)).status,200);
 assert.equal(await queueInitialBusinessProject(s.DB,now+2),false);
});

test('the actual queued business job automatically receives exact current public template evidence, never private project data',async()=>{
 const {createRepoSnapshot}=await import('../integrations/hud-cloud/repo-source.mjs');
 const {saveProject}=await import('../integrations/hud-cloud/project-library.mjs');
 const s=setup(),session='b'.repeat(64),id='11111111-1111-4111-8111-111111111111',release='c'.repeat(40);
 const template=readFileSync(new URL('../business/templates/client-intake.md',import.meta.url),'utf8');
 const sha=createHash('sha256').update(template).digest('hex');
 const snapshot=createRepoSnapshot(release,p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),v=>createHash('sha256').update(v).digest('hex'));
 let reads=0;s.env.ROVOR_HUD_RELEASE_SHA=release;s.env.ASSETS={fetch:async r=>{assert.equal(new URL(r.url).pathname,'/rovor-repo-source.json');reads++;return Response.json(snapshot);}};
 await saveProject(s.DB,{id,request_id:'22222222-2222-4222-8222-222222222222',base_revision:0,title:'Private client record',objective:'private undisclosed customer information',next_action:'',priority:'normal',stage:'draft',milestones:[],artifact:null},now);
 s.db.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');
 s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now);
 s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run('a'.repeat(40),now-1000,now+3600000);
 s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const result=await queueNaturalWork(s.env,{confirm:'assign_public_typed_work_v1',text:'Have Gus prepare a public client intake questionnaire for a website service package.',project:{id,revision:1}},session,now);
 assert.equal(result.status,201,JSON.stringify(result.body));assert.equal(result.body.project_link.linked,true);
 const job=s.db.prepare('SELECT prompt,state FROM hud_cloud_workforce_jobs WHERE id=?').get(result.body.job_id);
 assert.equal(job.state,'queued');assert(job.prompt.length<=4000);assert(job.prompt.includes(sha));assert(job.prompt.includes(release));assert(job.prompt.includes('business/templates/client-intake.md'));assert(job.prompt.includes('Acceptance checks'));
 assert(!job.prompt.includes(id)&&!job.prompt.includes('private undisclosed customer information')&&!job.prompt.includes('Private client record'));
 assert.equal(reads,1);
});

test('business quality review covers full exact public output in bounded independent parts and advances the untouched project only after all real receipts',async()=>{
 const {advanceBusinessQuality,businessQualityStatus,businessReviewParts}=await import('../integrations/hud-cloud/business-quality.mjs');
 const {saveProject}=await import('../integrations/hud-cloud/project-library.mjs');
 const s=setup(),project='a8c81b20-2dd6-4cf6-a839-881339d22901',parent='gc-biz-client-website-package-v1',h='a'.repeat(40);
 const long='Client intake questionnaire and service package. '.repeat(75)+' Acceptance checklist; handoff and maintenance, pricing left editable.';
 const parts=businessReviewParts(long);assert.equal(parts.length,2);assert.equal(parts.join(''),long);
 assert.equal((await saveProject(s.DB,{id:project,request_id:'a8c81b20-2dd6-4cf6-a839-881339d22902',base_revision:0,title:'ROVOR project',objective:'Public business capability',next_action:'Create package',priority:'high',stage:'draft',milestones:[{title:'Complete a client-ready business deliverable through the VPS workforce',done:false}],artifact:null},now)).status,201);
 const outputHash=createHash('sha256').update(long).digest('hex');
 s.db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256) VALUES(?,?,'Gus','plan','Website service package','Public task',?,'v2',?,?,?,'needs_review',?,?,?)").run(parent,'rovor-client-package',h,now-3000,now-2000,now-1000,'openai/gpt-oss-20b',long,outputHash);
 s.db.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(project,parent,now-3000);
 const usage=s.db.prepare("INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,0)"),claim=s.db.prepare("INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)");
 usage.run(parent,outputHash,'groq','groq/openai/gpt-oss-20b','openai/gpt-oss-20b',200,1500,now-1000,'parent-receipt');
 claim.run(parent,'d'.repeat(64),now, 'groq/openai/gpt-oss-20b','groq','openai/gpt-oss-20b','groq-connection',now-2000);
 s.db.prepare("UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?").run(h,now-5000,now+100000);
 s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now);
 assert.equal((await advanceBusinessQuality(s.DB,now)).state,'stopped');
 s.db.prepare("UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1").run();
 for(let i=0;i<parts.length;i++){
  const state=await advanceBusinessQuality(s.DB,now+i*1000);assert.equal(state.queued,true);
  const id='wr-'+parent+'-part-0'+(i+1),job=s.db.prepare("SELECT * FROM hud_cloud_workforce_jobs WHERE id=?").get(id);
  assert.equal(job.task_id,parent);assert.equal(job.revision,outputHash);assert(job.prompt.endsWith(parts[i]));assert(job.prompt.length<4000);
  assert.equal(await hostedPriorityJob(s.DB,id),true);
  const reply='ACCEPT\nThe exact section has concrete editable deliverables without unsupported prices.';
  const reviewHash=createHash('sha256').update(reply).digest('hex'),at=now+i*1000+500;
  s.db.prepare("UPDATE hud_cloud_workforce_jobs SET state='needs_review',started_at=?,finished_at=?,actual_model=?,output=?,output_sha256=?,error_code='walter_accepted' WHERE id=?").run(at-100,at,model,reply,reviewHash,id);
  usage.run(id,reviewHash,'gemini','gemini/'+model,model,400,20,at,'independent-'+i);
  claim.run(id,'e'.repeat(63)+i,at+10000,'gemini/'+model,'gemini',model,'gemini-connection',at-100);
  if(i===0)assert.equal((await businessQualityStatus(s.DB)).state,'reviewing');
 }
 assert.deepEqual(await businessQualityStatus(s.DB),{state:'independently_reviewed',parts:2,accepted:2,waiting:0,escalated:0});
 assert.equal((await advanceBusinessQuality(s.DB,now+3000)).state,'independently_reviewed');
 const latest=s.db.prepare("SELECT * FROM hud_project_revisions WHERE id=? ORDER BY revision DESC LIMIT 1").get(project);
 assert.equal(latest.revision,2);assert.equal(latest.artifact_id,parent);assert.equal(latest.artifact_sha256,outputHash);assert.equal(JSON.parse(latest.milestones)[0].done,true);
 assert.equal(s.db.prepare("SELECT human_review FROM hud_cloud_workforce_jobs WHERE id=?").get(parent).human_review,'not_recorded');
 assert.equal((await advanceBusinessQuality(s.DB,now+4000)).state,'independently_reviewed');
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_project_revisions WHERE id=?').get(project).n,2);
 const {queueNextBusinessProject}=await import('../integrations/hud-cloud/business-next.mjs');
 const {createRepoSnapshot}=await import('../integrations/hud-cloud/repo-source.mjs');
 const release='b'.repeat(40),snapshot=createRepoSnapshot(release,p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),v=>createHash('sha256').update(v).digest('hex'));
 s.env.ROVOR_HUD_RELEASE_SHA=release;s.env.ASSETS={fetch:async()=>Response.json(snapshot)};
 for(let i=0;i<13;i++){
  const old='gc-historical-business-'+i;
  s.db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,error_code) VALUES(?,?,'Gus','plan','Old scoped work','Public task',?,'v2',?,'failed','invalid_receipt')").run(old,old,release,now-1000);
  s.db.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(project,old,now-1000);
 }
 assert.equal(await queueNextBusinessProject(s.env,now+5000),true);
 const creative=s.db.prepare("SELECT * FROM hud_cloud_workforce_jobs WHERE id='gc-biz-client-website-copy-v1'").get();
 assert.equal(creative.employee,'Jane');assert(creative.prompt.includes('business/offers/first-offer-draft.md'));assert(creative.prompt.length<4001);
 assert.equal(await hostedPriorityJob(s.DB,creative.id),true);
 assert.equal(await queueNextBusinessProject(s.env,now+6000),false);
 assert.equal(s.db.prepare("SELECT COUNT(*) n FROM hud_project_assignment_links WHERE project_id=?").get(project).n,15);
});

test('the actual ROVOR project exposes its exact saved terminal asset as private preview and download links',async()=>{
 const {saveProject,readProjects}=await import('../integrations/hud-cloud/project-library.mjs');
 const s=setup(),id='a8c81b20-2dd6-4cf6-a839-881339d22901',task='a'.repeat(32),sha='d'.repeat(64);
 await saveProject(s.DB,{id,request_id:'a8c81b20-2dd6-4cf6-a839-881339d22902',base_revision:0,title:'ROVOR project',objective:'Private project',next_action:'',priority:'high',stage:'draft',milestones:[],artifact:null},now);
 s.db.prepare("INSERT INTO hud_public_terminal_tasks_v4(id,operation,state,created_at,updated_at,run_id,commit_sha,artifact_id,artifact_bytes,artifact_digest,artifact_expires_at) VALUES(?,'brand_asset_kit','complete',?,?,1,?,2,120,?,?)").run(task,now+1,now+2,'a'.repeat(40),'sha256:'+sha,now+100000);
 s.db.prepare("INSERT INTO hud_public_terminal_archives_v4(task_id,artifact_id,sha256,bytes,attempts,next_at,state,saved_at,content_b64) VALUES(?,2,?,120,1,?,'saved',?,'fixture')").run(task,sha,now+2,now+2);
 const result=await readProjects(s.DB,new URLSearchParams({id}),now+3);
 assert.deepEqual(result.body.terminal_files,[{id:task,operation:'brand_asset_kit',sha256:sha,bytes:120,saved_at:now+2,href:'/api/hud/tools/terminal-file/'+task+'/'+sha,preview:'/api/hud/tools/terminal-preview/'+task+'/'+sha}]);
 assert(!JSON.stringify(result.body).includes('fixture'));
});

test('ordinary broad business Work prioritizes the real existing project, exact queue admission and STOP, with no new model call',async()=>{
 const {requestBusinessWork}=await import('../integrations/hud-cloud/business-autonomy.mjs');
 const {saveProject}=await import('../integrations/hud-cloud/project-library.mjs');
 const s=setup(),id='a8c81b20-2dd6-4cf6-a839-881339d22901',request={confirm:'continue_public_business_work_v1'};
 await saveProject(s.DB,{id,request_id:'a8c81b20-2dd6-4cf6-a839-881339d22902',base_revision:0,title:'ROVOR project',objective:'Business work',next_action:'',priority:'high',stage:'draft',milestones:[],artifact:null},now);
 s.db.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');
 s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now);
 s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run('a'.repeat(40),now-1000,now+3600000);
 assert.equal((await requestBusinessWork(s.env,request,now)).status,409);
 s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const first=await requestBusinessWork(s.env,request,now);assert.equal(first.status,200);assert.equal(first.body.state,'queued');assert.equal(first.body.inference_started,false);assert.equal(first.body.active_jobs,1);
 const existing=await requestBusinessWork(s.env,request,now+1);assert.equal(existing.body.state,'already_working');assert.equal(existing.body.active_jobs,1);
 assert.equal(s.db.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE id='gc-biz-client-website-package-v1'").get().n,1);
 assert.equal((await requestBusinessWork(s.env,{confirm:'continue_public_business_work_v1',shell:'fake'},now+2)).status,400);
});

test('interactive delegation returns current truth immediately and continues the same protected maintenance in the background',async()=>{
 const {requestBusinessWork}=await import('../integrations/hud-cloud/business-autonomy.mjs');
 const {saveProject}=await import('../integrations/hud-cloud/project-library.mjs');
 const s=setup(),id='a8c81b20-2dd6-4cf6-a839-881339d22901',request={confirm:'continue_public_business_work_v1'},tasks=[];
 await saveProject(s.DB,{id,request_id:'a8c81b20-2dd6-4cf6-a839-881339d22902',base_revision:0,title:'ROVOR project',objective:'Business work',next_action:'',priority:'high',stage:'draft',milestones:[],artifact:null},now);
 s.db.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');
 s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now);
 s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run('a'.repeat(40),now-1000,now+3600000);
 const defer=p=>tasks.push(p);
 assert.equal((await requestBusinessWork(s.env,request,now,defer)).status,409);assert.equal(tasks.length,0);
 s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const fast=await requestBusinessWork(s.env,request,now,defer);
 assert.equal(fast.status,200);assert.equal(fast.body.state,'waiting');assert.equal(fast.body.active_jobs,0);assert.equal(fast.body.inference_started,false);assert.equal(fast.body.background_requested,true);assert.equal(tasks.length,1);
 assert.equal(Object.hasOwn(fast.body,'team_plan'),false);
 await tasks[0];assert.equal(s.db.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE id='gc-biz-client-website-package-v1'").get().n,1);
 const existing=await requestBusinessWork(s.env,request,now+100,defer);assert.equal(existing.body.state,'queued');assert.equal(existing.body.active_jobs,1);assert.equal(existing.body.background_requested,false);assert.equal(tasks.length,1);
});

test('one exact website schema correction is autonomously queued from the real original without overwriting or repeating it',async()=>{
 const {queueWebsiteCopyRepair}=await import('../integrations/hud-cloud/website-copy-repair.mjs');
 const {saveProject}=await import('../integrations/hud-cloud/project-library.mjs');
 const s=setup(),id='a8c81b20-2dd6-4cf6-a839-881339d22901',parent='gc-biz-client-website-copy-v1',repair='gc-biz-client-website-copy-schema-v1',h='a'.repeat(40);
 const original='Hero: A clearer digital presence. Services: Websites and branding. CTA: Discuss your website.';
 const sha=createHash('sha256').update(original).digest('hex');
 await saveProject(s.DB,{id,request_id:'a8c81b20-2dd6-4cf6-a839-881339d22902',base_revision:0,title:'ROVOR project',objective:'Business work',next_action:'',priority:'high',stage:'draft',milestones:[],artifact:null},now);
 s.db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256) VALUES(?,?,'Jane','plan','Website copy','Public task',?,'v2',?,?,?,'needs_review',?,?,?)").run(parent,'rovor-website-copy-package-v1',h,now-3000,now-2000,now-1000,'openai/gpt-oss-20b',original,sha);
 s.db.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(id,parent,now-3000);
 s.db.prepare("INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,0)").run(parent,sha,'groq','groq/openai/gpt-oss-20b','openai/gpt-oss-20b',200,50,now-1000,'original-receipt');
 s.db.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(parent,'d'.repeat(64),now,'groq/openai/gpt-oss-20b','groq','openai/gpt-oss-20b','groq-connection',now-2000);
 s.db.prepare("UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?").run(h,now-5000,now+100000);
 s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now);
 assert.equal(await queueWebsiteCopyRepair(s.env,now),false);s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 for(let i=0;i<13;i++){
  const old='gc-historical-website-'+i;
  s.db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,error_code) VALUES(?,?,'Jane','plan','Old website draft','Public task',?,'v2',?,'failed','invalid_receipt')").run(old,old,h,now-1000);
  s.db.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(id,old,now-1000);
 }
 assert.equal(await queueWebsiteCopyRepair(s.env,now),true);
 const queued=s.db.prepare('SELECT * FROM hud_cloud_workforce_jobs WHERE id=?').get(repair);
 assert.equal(queued.revision,sha);assert.equal(queued.state,'queued');assert(queued.prompt.endsWith(original));assert.equal(await hostedPriorityJob(s.DB,repair),true);
 assert.equal(await queueWebsiteCopyRepair(s.env,now+1),false);
 assert.equal(s.db.prepare('SELECT output FROM hud_cloud_workforce_jobs WHERE id=?').get(parent).output,original);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_project_assignment_links WHERE project_id=?').get(id).n,15);
});

test('actual website draft autonomously unlocks a real source-backed local SEO delivery task, without duplicate fetches or private project data',async()=>{
 const {queueBusinessResearchNext}=await import('../integrations/hud-cloud/business-research-next.mjs');
 const {saveProject}=await import('../integrations/hud-cloud/project-library.mjs');
 const s=setup(),id='a8c81b20-2dd6-4cf6-a839-881339d22901',parent='gc-biz-client-website-copy-v1',h='a'.repeat(40);
 const copy=JSON.stringify({version:1,headline:'A clearer digital presence',subheadline:'Connect your services and inquiries in a focused site.',services:[{title:'Website design',description:'Create a focused page around a clear customer action.'},{title:'Brand content',description:'Organize approved content and visual identity.'}],cta:'Discuss your website',disclaimer:'Draft preview only. Scope, price and timeline are not agreed.'});
 const sha=createHash('sha256').update(copy).digest('hex');
 await saveProject(s.DB,{id,request_id:'a8c81b20-2dd6-4cf6-a839-881339d22902',base_revision:0,title:'Private project',objective:'Never disclose this private project goal',next_action:'',priority:'high',stage:'draft',milestones:[],artifact:null},now);
 s.db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256) VALUES(?,'rovor-website-copy-package-v1','Jane','plan','Copy','Public task',?,'v2',?,?,?,'needs_review','free-model',?,?)").run(parent,h,now-3000,now-2000,now-1000,copy,sha);
 s.db.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(id,parent,now-3000);
 s.db.prepare("INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,0)").run(parent,sha,'groq','groq/free-model','free-model',20,50,now-1000,'source-receipt');
 s.db.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(parent,'d'.repeat(64),now,'groq/free-model','groq','free-model','fixture',now-2000);
 s.db.prepare("UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?").run(h,now-5000,now+100000);
 s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now);
 const raw='<main><p>With Local Business structured data, you can tell Google about business hours, different departments within a business, reviews</p><p>Validate your code using the Rich Results Test and fix any critical errors</p><p>Search results may display a prominent Google knowledge panel with details about a business that matched the query</p></main>';
 let fetches=0;const send=async(url,opts)=>{assert.equal(url,'https://developers.google.com/search/docs/appearance/structured-data/local-business');assert.equal(opts.method,'GET');assert(!opts.headers.Authorization);fetches++;return new Response(raw,{headers:{'Content-Type':'text/html'}});};
 assert.equal(await queueBusinessResearchNext(s.env,now,send),false);assert.equal(fetches,0);
 s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 for(let i=0;i<13;i++){
  const old='gc-historical-research-'+i;
  s.db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,error_code) VALUES(?,?,'Hank','research','Old research','Public task',?,'v2',?,'failed','invalid_receipt')").run(old,old,h,now-1000);
  s.db.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(id,old,now-1000);
 }
 assert.equal(await queueBusinessResearchNext(s.env,now,send),true);assert.equal(fetches,1);
 const j=s.db.prepare("SELECT * FROM hud_cloud_workforce_jobs WHERE id='gc-biz-local-website-seo-kit-v1'").get();
 assert.equal(j.employee,'Hank');assert(j.prompt.includes(createHash('sha256').update(raw).digest('hex')));assert(j.prompt.includes('LocalBusiness markup'));assert(!j.prompt.includes('Never disclose'));
 assert.equal(await hostedPriorityJob(s.DB,j.id),true);assert.equal(await queueBusinessResearchNext(s.env,now+1,send),false);assert.equal(fetches,1);
 // A completed *real* source-backed asset can unlock a distinct, actual
 // inquiry-response deliverable. No synthetic work or repeat SEO fetch.
 const {INQUIRY_KIT_ID}=await import('../integrations/hud-cloud/business-research-next.mjs');
 const {initialBusinessProjectSql}=await import('../integrations/hud-cloud/approved-workforce.mjs');
 const output='Actual source verified local SEO kit, immutable evidence.',digest=createHash('sha256').update(output).digest('hex');
 s.db.prepare("UPDATE hud_cloud_workforce_jobs SET state='needs_review',started_at=?,finished_at=?,actual_model='free-model',output=?,output_sha256=? WHERE id=?").run(now,now+1,output,digest,j.id);
 assert.equal(await queueBusinessResearchNext(s.env,now+2,send),false,'state alone is insufficient');
 s.db.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,0)').run(j.id,digest,'groq','groq/free-model','free-model',30,60,now+1,'seo-receipt');
 s.db.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(j.id,'c'.repeat(64),now+1000,'groq/free-model','groq','free-model','fixture',now);
 s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
 assert.equal(await queueBusinessResearchNext(s.env,now+2,send),false,'STOP');
 s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 s.db.prepare("UPDATE hud_cloud_workforce_jobs SET output='tampered' WHERE id=?").run(j.id);
 assert.equal(await queueBusinessResearchNext(s.env,now+2,send),false,'immutable receipt digest must match');
 s.db.prepare('UPDATE hud_cloud_workforce_jobs SET output=? WHERE id=?').run(output,j.id);
 const old=s.db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,state) VALUES(?,?,'Hank','research','History','Draft',?,'v2',?,?,'failed')");
 for(let i=0;i<22;i++)old.run('gc-response-history-'+i,'history-'+i,h,now,now);
 assert.equal(await queueBusinessResearchNext(s.env,now+2,send),true,'valid project work remains eligible after 24 attempts');
 const kit=s.db.prepare('SELECT * FROM hud_cloud_workforce_jobs WHERE id=?').get(INQUIRY_KIT_ID);
 assert.equal(kit.employee,'Saul');assert.equal(kit.state,'queued');assert.equal(kit.revision,digest);assert.match(kit.prompt,/seven short copy-ready first response messages/);
 assert(!kit.prompt.includes(output));assert(!kit.prompt.includes('Never disclose'));
 assert.equal(await hostedPriorityJob(s.DB,kit.id),false,'no requested/priority reserve is consumed');
 assert.equal(s.db.prepare('SELECT project_id FROM hud_project_assignment_links WHERE job_id=?').get(kit.id).project_id,id);
 assert.equal(s.db.prepare(`SELECT ${initialBusinessProjectSql('j.id')} AS allowed FROM hud_cloud_workforce_jobs j WHERE j.id=?`).get(kit.id).allowed,1);
 assert.equal(await queueBusinessResearchNext(s.env,now+3,send),false,'no duplicate intake');assert.equal(fetches,1);
 s.db.prepare("UPDATE hud_project_revisions SET stage='closed' WHERE id=?").run(id);
 assert.equal(s.db.prepare(`SELECT ${initialBusinessProjectSql('j.id')} AS allowed FROM hud_cloud_workforce_jobs j WHERE j.id=?`).get(kit.id).allowed,0,'closed project cannot execute');
 assert.equal(await queueBusinessResearchNext(s.env,now+4,send),false);
 assert.equal(s.db.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(kit.id).state,'failed');

});

test('historical verified normal-key client output creates project after renewed standing window even if quality needs work and another lane fails',async()=>{
 const {requestBusinessWork}=await import('../integrations/hud-cloud/business-autonomy.mjs');
 const s=setup(),session='b'.repeat(64),request={confirm:'assign_public_typed_work_v1',text:'Prepare a client onboarding checklist for ROVOR website and video editing services. Include scope, asset intake, licensing, feedback and handoff.'};
 s.db.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');
 s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now);
 s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run('a'.repeat(40),now-1000,now+3600000);
 s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');const task=await queueNaturalWork(s.env,request,session,now);assert.equal(task.status,201);
 const output='Onboarding draft: requirements and file intake. Further details need completion.',hash=createHash('sha256').update(output).digest('hex');
 s.db.prepare("UPDATE hud_cloud_workforce_jobs SET state='needs_review',started_at=?,finished_at=?,actual_model=?,output=?,output_sha256=? WHERE id=?").run(now,now+1,'@cf/zai-org/glm-4.7-flash',output,hash,task.body.job_id);
 s.db.prepare('INSERT INTO hud_hosted_workforce_usage(job_id,output_sha256,provider,requested_model,actual_model,tokens_input,tokens_output,recorded_at,request_id,cost_usd) VALUES(?,?,?,?,?,?,?,?,?,0)').run(task.body.job_id,hash,'cloudflare-ai','cloudflare-ai/@cf/zai-org/glm-4.7-flash','@cf/zai-org/glm-4.7-flash',20,25,now+1,'fixture-client-delivery');
 s.db.prepare('UPDATE hud_cloud_workforce_series SET source_commit=?,approved_at=?,expires_at=?').run('b'.repeat(40),now+10,now+3600000);
 const prepare=s.DB.prepare;s.DB.prepare=sql=>{if(sql==='SELECT 1 FROM hud_project_revisions LIMIT 1'||sql.includes('SELECT COUNT(*) AS n FROM hud_public_terminal_tasks_v4'))throw Error('PRIVATE SQL DETAILS');return prepare(sql);};
 const reply=await requestBusinessWork(s.env,{confirm:'continue_public_business_work_v1'},now+20);assert.equal(reply.status,200);assert.equal(reply.body.state,'project_created');assert.equal(reply.body.operations_project_present,true);assert.equal(reply.body.saved_project_results,1);assert.equal(reply.body.active_terminal,null);assert(reply.body.stage_errors.includes('system_project_unconfirmed'));assert(reply.body.stage_errors.includes('terminal_status_unconfirmed'));assert(!JSON.stringify(reply.body).includes('PRIVATE SQL DETAILS'));
 const p=s.db.prepare('SELECT * FROM hud_project_revisions WHERE id=?').get(CLIENT_OPERATIONS_PROJECT);assert.equal(p.artifact_id,task.body.job_id);assert.equal(p.artifact_sha256,hash);assert.match(JSON.parse(p.milestones)[0].title,/completeness still needs work/);
 assert.equal((await requestBusinessWork(s.env,{confirm:'continue_public_business_work_v1'},now+21)).status,200);assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_project_revisions WHERE id=?').get(CLIENT_OPERATIONS_PROJECT).n,1);assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_project_assignment_links WHERE project_id=?').get(CLIENT_OPERATIONS_PROJECT).n,1);
});

test('Client Delivery Operations autonomously queues two useful linked documents only after exact verified preceding receipts',async()=>{
 const {advanceClientOperations,CLIENT_OPERATIONS_JOB_IDS}=await import('../integrations/hud-cloud/client-operations-next.mjs');
 const {hostedPriorityJob,selectPreflightJob}=await import('../integrations/hud-cloud/approved-workforce.mjs');
 const s=setup(),session='b'.repeat(64),req={confirm:'assign_public_typed_work_v1',text:'Prepare a client onboarding checklist for ROVOR website and video editing services. Include scope, asset intake, rights, revisions and final delivery.'};
 s.db.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now);
 s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run('a'.repeat(40),now-1000,now+3600000);s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const original=await queueNaturalWork(s.env,req,session,now);assert.equal(original.status,201);
 const route={route:'groq/openai/gpt-oss-20b',provider:'groq',actual_model:'openai/gpt-oss-20b',connection_id:'fixture-connection'};
 const finish=(id,output,at,usage=true)=>{const hash=createHash('sha256').update(output).digest('hex');s.db.prepare("UPDATE hud_cloud_workforce_jobs SET state='needs_review',started_at=?,finished_at=?,actual_model=?,output=?,output_sha256=? WHERE id=?").run(at,at+1,route.actual_model,output,hash,id);if(usage){s.db.prepare('INSERT INTO hud_hosted_workforce_claims(job_id,lease_digest,expires_at,route,provider,actual_model,connection_id,authorized_at) VALUES(?,?,?,?,?,?,?,?)').run(id,createHash('sha256').update(id).digest('hex'),at+120000,route.route,route.provider,route.actual_model,route.connection_id,at);s.db.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,hash,route.provider,route.route,route.actual_model,40,50,at+1,'fixture-'+id,0);}};
 finish(original.body.job_id,'Reusable checklist draft: scope, assets, rights, revision and delivery. Private sentinel not for inference.',now);
 assert.equal((await ensureClientOperationsFromVerifiedWork(s.DB,now+2)).state,'created');
 for(let i=0;i<13;i++){
  const old='gc-historical-client-'+i;
  s.db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,error_code) VALUES(?,?,'Gus','plan','Old delivery draft','Public task',?,'v2',?,'failed','invalid_receipt')").run(old,old,'a'.repeat(40),now-1000);
  s.db.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(CLIENT_OPERATIONS_PROJECT,old,now-1000);
 }
 assert.equal((await advanceClientOperations(s.env,now+3)).state,'queued');const [intakeId,deliveryId]=CLIENT_OPERATIONS_JOB_IDS;
 assert(await hostedPriorityJob(s.DB,intakeId));const plan=s.db.prepare('SELECT active,source_commit,approved_at,expires_at FROM hud_cloud_workforce_series WHERE id=1').get();assert.equal((await selectPreflightJob(s.DB,plan,now+3,()=>true,24,[route],48)).next.id,intakeId);
 const first=s.db.prepare('SELECT prompt FROM hud_cloud_workforce_jobs WHERE id=?').get(intakeId);assert(!first.prompt.includes('Private sentinel'));assert.match(first.prompt,/line-item quote table/);
 assert.equal((await advanceClientOperations(s.env,now+4)).state,'already_working');assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE id=?').get(deliveryId).n,0);
 const output=(names,numbered=false)=>names.map((h,i)=>'## '+(numbered?(i+1)+'. ':'')+h+'\nEditable field: [CLIENT INPUT]. Confirm the authorized details and attach the requested materials.').join('\n\n');
 const fields=['Client and project details','Scope and quote','Asset intake','Rights and permissions','Approval and revisions'];
 finish(intakeId,output(fields),now+5,false);assert.equal((await advanceClientOperations(s.env,now+7)).state,'result_needs_completion');assert.equal(s.db.prepare('SELECT MAX(revision) n FROM hud_project_revisions WHERE id=?').get(CLIENT_OPERATIONS_PROJECT).n,1);
 finish(intakeId,output(fields,true),now+5,true);assert.equal((await advanceClientOperations(s.env,now+7)).state,'queued');
 assert.equal((await advanceClientOperations(s.env,now+8)).state,'already_working');assert(await hostedPriorityJob(s.DB,deliveryId));
 const second=s.db.prepare('SELECT prompt FROM hud_cloud_workforce_jobs WHERE id=?').get(deliveryId);assert.match(second.prompt,/acceptance packet/);assert(!second.prompt.includes('Private sentinel'));assert(!second.prompt.includes('Editable field:'));
 finish(deliveryId,output(['Delivery checklist','File handoff','Acceptance and revisions','Rights and retention','Client sign-off']),now+9);assert.equal((await advanceClientOperations(s.env,now+11)).state,'milestone_completed');assert.equal((await advanceClientOperations(s.env,now+12)).state,'complete');
 const project=s.db.prepare('SELECT revision,artifact_id,milestones FROM hud_project_revisions WHERE id=? ORDER BY revision DESC LIMIT 1').get(CLIENT_OPERATIONS_PROJECT);assert.equal(project.revision,3);assert.equal(project.artifact_id,deliveryId);assert.deepEqual(JSON.parse(project.milestones).map(x=>x.done),[true,true,true,false]);assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_project_assignment_links WHERE project_id=?').get(CLIENT_OPERATIONS_PROJECT).n,16);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE id IN (?,?)').get(...CLIENT_OPERATIONS_JOB_IDS).n,2);
});

test('client project adoption reports fixed failing phase without exposing D1 exceptions or private output',async()=>{
 const {CLIENT_OPERATIONS_ERRORS}=await import('../integrations/hud-cloud/project-library.mjs');
 const {requestBusinessWork}=await import('../integrations/hud-cloud/business-autonomy.mjs');
 const s=setup(),session='b'.repeat(64),req={confirm:'assign_public_typed_work_v1',text:'Prepare a client onboarding checklist for ROVOR website and video editing services. Include scope, assets, rights, revisions and delivery.'};
 s.db.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now);
 s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run('a'.repeat(40),now-1000,now+3600000);s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const task=await queueNaturalWork(s.env,req,session,now);assert.equal(task.status,201);
 const output='Client onboarding scope, asset intake, rights, revision and delivery. PRIVATE SENTINEL';const hash=createHash('sha256').update(output).digest('hex');
 s.db.prepare("UPDATE hud_cloud_workforce_jobs SET state='needs_review',started_at=?,finished_at=?,actual_model=?,output=?,output_sha256=? WHERE id=?").run(now,now+1,'openai/gpt-oss-20b',output,hash,task.body.job_id);
 s.db.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(task.body.job_id,hash,'groq','groq/openai/gpt-oss-20b','openai/gpt-oss-20b',40,50,now+1,'fixture-client',0);
 const original=s.DB.prepare,originalBatch=s.DB.batch;
 for(const [phase,match] of [['candidate',sql=>sql.startsWith('SELECT j.id,j.output_sha256 FROM hud_cloud_workforce_jobs j')],['artifact_read',sql=>sql.startsWith('SELECT output,output_sha256 FROM hud_cloud_workforce_jobs WHERE id=? AND output_sha256=?')],['prepare',sql=>sql.startsWith('INSERT OR IGNORE INTO hud_project_revisions(id,revision,request_id,title,objective,next_action')]]){
  s.DB.prepare=sql=>{if(match(sql))throw Error('PRIVATE SQL SENTINEL');return original(sql);};
  const result=await ensureClientOperationsFromVerifiedWork(s.DB,now+2);assert.equal(result.stage_error,'client_operations_'+phase+'_unconfirmed');assert(CLIENT_OPERATIONS_ERRORS.includes(result.stage_error));assert(!JSON.stringify(result).includes('PRIVATE'));
 }
 s.DB.prepare=original;s.DB.batch=async()=>{throw Error('PRIVATE SQL SENTINEL');};
 const result=await requestBusinessWork(s.env,{confirm:'continue_public_business_work_v1'},now+2);assert.equal(result.status,200);assert(result.body.stage_errors.includes('client_operations_batch_unconfirmed'));assert(!JSON.stringify(result.body).includes('PRIVATE'));
 s.DB.batch=originalBatch;const made=await ensureClientOperationsFromVerifiedWork(s.DB,now+3);assert.equal(made.state,'created');assert.equal((await ensureClientOperationsFromVerifiedWork(s.DB,now+4)).state,'existing_project');assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_project_revisions WHERE id=?').get(CLIENT_OPERATIONS_PROJECT).n,1);
});

test('client delivery remains eligible at 48 historical attempts and yields to a saved explicit request',async()=>{
 const {advanceClientOperations,CLIENT_OPERATIONS_JOB_IDS}=await import('../integrations/hud-cloud/client-operations-next.mjs');
 const {claimHosted,hostedDemand}=await import('../integrations/hud-cloud/hosted-workforce.mjs');
 const {requestBusinessWork}=await import('../integrations/hud-cloud/business-autonomy.mjs');
 const s=setup(),session='b'.repeat(64),req={confirm:'assign_public_typed_work_v1',text:'Prepare a client onboarding checklist for ROVOR website and video editing services. Include scope, assets, rights, revisions and delivery.'};
 const day=86400000,route={route:'groq/openai/gpt-oss-20b',provider:'groq',actual_model:'openai/gpt-oss-20b',connection_id:'fixture-connection',connection_key_marker_sha256:'c'.repeat(64),hard_zero_cost:true,production_terms_verified:true,restricted_connection:true,no_fallback:true};
 s.env.ROVOR_HOSTED_WORKFORCE='1';s.env.ROVOR_HOSTED_ROUTE_POLICY=JSON.stringify([route]);
 s.db.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');s.db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now);
 s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run('a'.repeat(40),now-1000,now+3600000);s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const task=await queueNaturalWork(s.env,req,session,now);assert.equal(task.status,201);
 const output='Client onboarding: scope, asset intake, rights, revisions and delivery.',hash=createHash('sha256').update(output).digest('hex');
 s.db.prepare("UPDATE hud_cloud_workforce_jobs SET state='needs_review',started_at=?,finished_at=?,actual_model=?,output=?,output_sha256=? WHERE id=?").run(now,now+1,route.actual_model,output,hash,task.body.job_id);
 s.db.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(task.body.job_id,'e'.repeat(64),now+120000,route.route,route.provider,route.actual_model,route.connection_id,now);
 s.db.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(task.body.job_id,hash,route.provider,route.route,route.actual_model,40,50,now+1,'fixture-client',0);
 assert.equal((await ensureClientOperationsFromVerifiedWork(s.DB,now+2)).state,'created');
 for(let i=0;i<47;i++){const id='gc-cap-fixture-'+i,at=i===0?now-day+1000:now-1000; s.db.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,human_review) VALUES(?,?,'Hank','plan','Prior attempt','Prior attempt',?,'v2',?,?,?,'failed','not_recorded')`).run(id,id,'a'.repeat(40),at-1,at,at+1);}
 const [intakeId]=CLIENT_OPERATIONS_JOB_IDS;
 const first=await requestBusinessWork(s.env,{confirm:'continue_public_business_work_v1'},now+3);assert.equal(first.status,200);assert.equal(first.body.state,'queued');assert.equal(first.body.queued_project_jobs,1);assert.equal(first.body.in_flight_project_jobs,0);assert.equal(first.body.client_operations_state,'queued');
 assert.equal((await advanceClientOperations(s.env,now+4)).state,'already_working');assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE id IN (?,?)').get(...CLIENT_OPERATIONS_JOB_IDS).n,1);
 const proof=at=>({route:route.route,connection_id:route.connection_id,connection_key_marker_sha256:route.connection_key_marker_sha256,observed_at:at});
 assert.equal(await hostedDemand(s.DB,now+4),'pending');assert.equal(s.db.prepare('SELECT state,started_at FROM hud_cloud_workforce_jobs WHERE id=?').get(intakeId).state,'queued');assert.equal(s.db.prepare('SELECT started_at FROM hud_cloud_workforce_jobs WHERE id=?').get(intakeId).started_at,null);
 const user=await queueNaturalWork(s.env,{confirm:'assign_public_typed_work_v1',text:'Write a public business service brochure.'},session,now+5);assert.equal(user.status,201);
 const at=now+6;assert.equal(await hostedDemand(s.DB,at),'pending');const chosen=await claimHosted(s.env,{proofs:[proof(at)]},at);assert.equal(chosen.body.job?.id,user.body.job_id);assert.equal(s.db.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(intakeId).state,'queued');
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE started_at>=?').get(at-day).n,49,'valid provider admits work beyond former cap');
 await control(s.DB,false,null,at+1);assert.equal(s.db.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get(intakeId).state,'failed');
});

test('aggregate latest verified workspace action has only fixed metadata and bound positive zero-cost receipt',async()=>{
 const {hostedActionHealth}=await import('../integrations/hud-cloud/hosted-chat-actions.mjs');
 const s=setup(),id='11111111-1111-4111-8111-111111111111',sha='c'.repeat(64);
 s.db.prepare("INSERT INTO hud_hosted_chat_jobs(id,state,model,created_at,output,output_sha256,tokens_input,tokens_output,cost_usd,finished_at) VALUES(?,'complete','groq/openai/gpt-oss-20b',?,'PRIVATE_SENTINEL',?,5,9,0,?)").run(id,now-1000,sha,now-100);
 s.db.prepare("INSERT INTO hud_hosted_chat_actions(job_id,output_sha256,kind,state,created_at,finished_at,result_json) VALUES(?,?,'ask_walter','complete',?,?,?)").run(id,sha,now-1000,now-90,JSON.stringify({state:'queued',text:'PRIVATE_SENTINEL'}));
 let health=await hostedActionHealth(s.DB,now);assert.equal(health.last_complete_at,now-90);assert.deepEqual(health.latest_verified_action,{kind:'ask_walter',result_state:'queued',completed_at:now-90});assert(!JSON.stringify(health).includes('PRIVATE_SENTINEL'));assert(!JSON.stringify(health).includes(id));
 s.db.prepare('UPDATE hud_hosted_chat_jobs SET cost_usd=1 WHERE id=?').run(id);health=await hostedActionHealth(s.DB,now);assert.equal(health.latest_verified_action,null);
});

test('interactive work truthfully reports an independently running terminal animation without a model job',async()=>{
 const {requestBusinessWork}=await import('../integrations/hud-cloud/business-autonomy.mjs');const s=setup(),req={confirm:'continue_public_business_work_v1'},id='a'.repeat(32),tasks=[];
 s.db.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run('a'.repeat(40),now-1000,now+3600000);s.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 s.db.prepare("INSERT INTO hud_project_objective_clock(id,observed_at,result_state) VALUES(1,?,'already_attempted')").run(now);
 s.db.prepare("INSERT INTO hud_public_terminal_tasks_v4(id,operation,state,created_at,updated_at) VALUES(?,'blender_studio_scene','dispatching',?,?)").run(id,now-10,now-10);s.db.prepare('INSERT INTO hud_blender_motion_profiles VALUES(?)').run(id);
 const request=()=>requestBusinessWork(s.env,req,now,p=>tasks.push(p));
 const queued=await request();assert.equal(queued.body.state,'queued');assert.deepEqual(queued.body.terminal_work,{running:0,queued:1,uncertain:0,current:null});
 s.db.prepare("UPDATE hud_public_terminal_tasks_v4 SET state='running',run_id=42 WHERE id=?").run(id);const running=await request();assert.equal(running.body.state,'already_working');assert.equal(running.body.active_jobs,0);assert.equal(running.body.active_terminal,1);assert.deepEqual(running.body.terminal_work,{running:1,queued:0,uncertain:0,current:'product_motion'});assert.equal(running.body.inference_started,false);
 s.db.prepare("UPDATE hud_public_terminal_tasks_v4 SET state='uncertain' WHERE id=?").run(id);const unknown=await request();assert.equal(unknown.body.state,'waiting');assert.deepEqual(unknown.body.terminal_work,{running:0,queued:0,uncertain:1,current:null});assert.equal(tasks.length,0);
});
