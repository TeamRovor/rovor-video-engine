import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as reader from '../integrations/hud-cloud/github-app.mjs';
const {readGithubReviewEvidence}=reader;
const NOW=1800000000000,TOKEN='fixture-read-only-token-123456',REPO='TeamRovor/rovor-video-engine',API='https://api.github.com/repos/'+REPO;
const SHA='a'.repeat(40),HANK=394770180,PATH='.github/workflows/hank-cloud-watchdog.yml';
const OBS='Read fixed authenticated production routes, without inference, writes or deployment';
const time=n=>new Date(NOW+n).toISOString();
const HANK_TARGET={workflow_id:HANK,workflow_path:PATH,event:'workflow_run',job_name:'observe',step_name:OBS};
function run(id,{event='workflow_run',workflow_id=HANK,workflow_path=PATH,head_sha=SHA,age=-60000,attempt=1,conclusion='failure'}={}){
 return {id,workflow_id,path:workflow_path,event,run_attempt:attempt,head_sha,head_branch:'main',
  repository:{full_name:REPO},head_repository:{full_name:REPO},status:'completed',conclusion,
  name:'Hank — unattended GitHub QA',created_at:time(age),updated_at:time(age+2000)};
}
function jobs(r,outcome,target=HANK_TARGET){
 const job={id:r.id*10+3,run_id:r.id,run_attempt:r.run_attempt,head_sha:r.head_sha,
  name:target.job_name,status:'completed',conclusion:outcome,check_run_url:API+'/check-runs/'+(r.id*10+4),
  started_at:time(Date.parse(r.created_at)-NOW+100),completed_at:time(Date.parse(r.updated_at)-NOW-100),
  steps:outcome==='skipped'||outcome==='cancelled'?[]:[{name:target.step_name,number:4,status:'completed',conclusion:outcome,
   started_at:time(Date.parse(r.created_at)-NOW+200),completed_at:time(Date.parse(r.updated_at)-NOW-200)}]};
 return {total_count:1,jobs:[job]};
}
function fixture({original=run(100),newer=[],originalOutcome='failure',newerOutcomes=[],
 list=null,jobOverrides={},mainSha=SHA,target=HANK_TARGET}={}){
 const calls=[];
 const send=async(url,init)=>{
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');
  assert.equal(init.headers.Authorization,'Bearer '+TOKEN);assert(url.startsWith(API+'/'));
  const path=url.slice(API.length);calls.push(path);
  if(path==='/actions/runs/'+original.id)return Response.json(original);
  const listPath='/actions/workflows/'+original.workflow_id+'/runs?branch=main&event='+original.event+'&status=completed&per_page=8';
  if(path===listPath||path===listPath+'&head_sha='+original.head_sha)
   return Response.json(list??{total_count:newer.length+1,workflow_runs:[...newer,original]});
  if(path==='/git/ref/heads/main')return Response.json({ref:'refs/heads/main',object:{type:'commit',sha:mainSha}});
  const m=path.match(/^\/actions\/runs\/(\d+)\/attempts\/(\d+)\/jobs\?per_page=8$/);
  if(m){
   const r=[original,...newer].find(v=>v.id===Number(m[1])&&v.run_attempt===Number(m[2]));assert(r,'exact run attempt');
   if(jobOverrides[r.id])return Response.json(jobOverrides[r.id]);
   const outcome=r===original?originalOutcome:newerOutcomes[newer.indexOf(r)];
   return Response.json(jobs(r,outcome,target));
  }
  throw Error('unexpected fixed reader path '+path);
 };
 return {send,calls,original};
}
async function evidence(f){return readGithubReviewEvidence(TOKEN,'run-'+f.original.id,f.send,NOW);}
test('known main Hank failure survives a newer upstream-gated skipped-only success',async()=>{
 const newer=run(101,{age:-30000,conclusion:'success'}),f=fixture({newer:[newer],newerOutcomes:['skipped']});
 assert.deepEqual(await evidence(f),{state:'check_failed',title:'Hank — unattended GitHub QA',related_id:null});
 assert(f.calls.includes('/actions/runs/101/attempts/1/jobs?per_page=8'));
 assert.equal(f.calls.filter(x=>x==='/actions/runs/100/attempts/1/jobs?per_page=8').length,1,'do not reread original observation');
});
test('same recurring workflow/event actual newer completed observation supersedes the prior failure',async()=>{
 for(const outcome of ['success','failure']){
  const next=run(101,{age:-30000,conclusion:outcome}),f=fixture({newer:[next],newerOutcomes:[outcome]});
  assert.equal((await evidence(f)).state,outcome==='success'?'newer_check_passed':'newer_check_failed');
  assert.equal((await evidence(f)).related_id,101);
 }
});
test('a newer cancelled observation does not suppress and an earlier actual executed result still wins',async()=>{
 const a=run(102,{age:-10000,conclusion:'cancelled'}),b=run(101,{age:-30000,conclusion:'success'});
 const f=fixture({newer:[a,b],newerOutcomes:['cancelled','success']});
 assert.equal((await evidence(f)).related_id,101);
});
test('maintained workflow, repo/head, main branch, exact event/attempt and freshness fail closed',async()=>{
 for(const patch of [
  {workflow_id:99},{path:'.github/workflows/random.yml'},{event:'pull_request'},{head_branch:'feature'},
  {repository:{full_name:'other/repo'}},{head_repository:{full_name:'other/repo'}},{run_attempt:0},
  {head_sha:'invalid'},{created_at:time(1)},{created_at:time(-36*3600000-1)},{updated_at:time(1)}
 ]){
  const f=fixture({original:{...run(100),...patch}});await assert.rejects(evidence(f),/github_evidence_invalid/);
 }
 const scheduled=fixture({original:run(100,{event:'schedule'}),target:{...HANK_TARGET,event:'schedule'}});
 assert.equal((await evidence(scheduled)).state,'check_failed');
});
test('unknown, truncated, absent or changed latest-attempt evidence does not certify a current failure',async()=>{
 const original=run(100),next=run(101,{age:-30000,conclusion:'success'});
 const variants=[
  fixture({original,list:{total_count:9,workflow_runs:[original]}}),
  fixture({original,list:{total_count:1,workflow_runs:[next]}}),
  fixture({original,list:{total_count:1,workflow_runs:[{...original,run_attempt:2}]}}),
  fixture({original,newer:[next],newerOutcomes:['success'],jobOverrides:{101:{total_count:2,jobs:jobs(next,'success').jobs}}}),
  fixture({original,newer:[next],newerOutcomes:['success'],jobOverrides:{101:{total_count:1,jobs:[{...jobs(next,'success').jobs[0],run_attempt:2}]}}}),
  fixture({original,newer:[next],newerOutcomes:['success'],jobOverrides:{101:{total_count:1,jobs:[{...jobs(next,'success').jobs[0],steps:[]}]}}}),
  fixture({original,jobOverrides:{100:{total_count:1,jobs:[{...jobs(original,'failure').jobs[0],head_sha:'b'.repeat(40)}]}}})
 ];
 for(const f of variants)await assert.rejects(evidence(f),/github_evidence_invalid/);
});
test('skipped original recurring observation is not falsely reported passed or failed',async()=>{
 const f=fixture({original:run(100,{conclusion:'success'}),originalOutcome:'skipped'});
 assert.equal((await evidence(f)).state,'check_other_outcome');
});
test('legacy push/manual review behavior remains unchanged',async()=>{
 for(const event of ['push','workflow_dispatch']){
  const original={id:100,workflow_id:44,head_branch:'main',event,status:'completed',conclusion:'failure',created_at:time(-60000),name:'Legacy CI'};
  const f=fixture({original,list:{workflow_runs:[]}});
  assert.equal((await evidence(f)).state,'check_failed');
  assert.equal(f.calls.length,event==='push'?2:1);
 }
});
const REG={kind:'verified_main_check_registration_v1',repository:REPO,workflow_id:42,workflow_path:'.github/workflows/precise-regression.yml',
 event:'push',job_name:'exact-test',step_name:'Verify specifically registered acceptance criterion',job_key:'exact-test',
 check_key:'specific-check',failure_key:'exact-regression-v1',rule_check:'registered-source-rule',rule_session_sha256:'b'.repeat(64)};
function proofFixture(opts={}){return fixture({original:run(100,{event:REG.event,workflow_id:REG.workflow_id,workflow_path:REG.workflow_path}),target:REG,...opts});}
test('registered exact actual failing check emits current main typed proof without raw logs or source',async()=>{
 const f=proofFixture();
 const p=await reader.readTrustedMainCheckFailure(TOKEN,'run-100',REG,f.send,NOW);
 assert.deepEqual(p,{kind:'verified_main_check_failure_v1',repository:REPO,branch:'main',head_repository:REPO,
  workflow_id:42,workflow_path:REG.workflow_path,event:'push',run_id:100,run_attempt:1,job_id:1003,check_run_id:1004,
  job_key:REG.job_key,check_key:REG.check_key,failure_key:REG.failure_key,head_sha:SHA,current_main_sha:SHA,
  status:'completed',conclusion:'failure',check_conclusion:'failure',latest_comparable_run_id:100,latest_comparable_run_attempt:1,
  latest_comparable_status:'completed',latest_comparable_conclusion:'failure',observed_at:NOW,
  completed_at:Date.parse(f.original.updated_at)-200});
 assert(!JSON.stringify(p).includes(REG.step_name));
});
test('source proof refuses unregistered/generic Hank, stale main, ambiguous check, and actual newer completed result',async()=>{
 for(const registration of [null,{...REG,rule_session_sha256:'invalid'},{...REG,kind:'untrusted'},{...REG,workflow_id:77},
  {...REG,event:'workflow_dispatch'},{...REG,workflow_id:HANK,workflow_path:PATH,event:'workflow_run',job_name:'observe',step_name:OBS}]){
   const f=registration?.workflow_id===HANK?fixture():proofFixture();
   assert.equal(await reader.readTrustedMainCheckFailure(TOKEN,'run-100',registration,f.send,NOW),null);
 }
 const stale=proofFixture({mainSha:'c'.repeat(40)});assert.equal(await reader.readTrustedMainCheckFailure(TOKEN,'run-100',REG,stale.send,NOW),null);
 const original=proofFixture().original,next=run(101,{event:REG.event,workflow_id:REG.workflow_id,workflow_path:REG.workflow_path,age:-20000,conclusion:'success'});
 const newer=proofFixture({newer:[next],newerOutcomes:['success']});assert.equal(await reader.readTrustedMainCheckFailure(TOKEN,'run-100',REG,newer.send,NOW),null);
 const bad=jobs(original,'failure',REG);bad.jobs[0].steps.push({...bad.jobs[0].steps[0],number:5});
 const ambiguous=proofFixture({jobOverrides:{100:bad}});assert.equal(await reader.readTrustedMainCheckFailure(TOKEN,'run-100',REG,ambiguous.send,NOW),null);
});

test('attempt-specific route remains authoritative if documented job payload omits redundant attempt, but not if mismatched',async()=>{
 const original=run(100),j=jobs(original,'failure');
 delete j.jobs[0].run_attempt;
 j.jobs[0].run_url=API+'/actions/runs/100';j.jobs[0].head_branch='main';
 const f=fixture({original,jobOverrides:{100:j}});
 assert.equal((await evidence(f)).state,'check_failed');
 assert(f.calls.includes('/actions/runs/100/attempts/1/jobs?per_page=8'));
 j.jobs[0].run_attempt=2;
 await assert.rejects(evidence(fixture({original,jobOverrides:{100:j}})),/github_evidence_invalid/);
});

test('latest actual completed observation handles an older-created rerun and refuses equal-time ambiguity',async()=>{
 const original=run(100);
 const rerun={...run(99,{age:-120000,attempt:2,conclusion:'success'}),updated_at:time(-10000)};
 const f=fixture({original,list:{total_count:2,workflow_runs:[original,rerun]},newer:[rerun],newerOutcomes:['success']});
 const result=await evidence(f);assert.equal(result.state,'newer_check_passed');assert.equal(result.related_id,99);
 const tied={...rerun,updated_at:original.updated_at};
 const tie=fixture({original,list:{total_count:2,workflow_runs:[original,tied]},newer:[tied],newerOutcomes:['success']});
 await assert.rejects(evidence(tie),/github_evidence_invalid/);
});

test('executable proof rejects a full first page with an omitted older-created rerun; review-only remains bounded',async()=>{
 const original=proofFixture().original;
 const older=Array.from({length:7},(_,i)=>run(99-i,{event:REG.event,workflow_id:REG.workflow_id,workflow_path:REG.workflow_path,age:-120000-i*1000,conclusion:'success'}));
 const f=proofFixture({newer:older,newerOutcomes:older.map(()=> 'success'),list:{total_count:9,workflow_runs:[original,...older]}});
 assert.equal(await reader.readTrustedMainCheckFailure(TOKEN,'run-100',REG,f.send,NOW),null);
 assert(f.calls.includes('/actions/workflows/42/runs?branch=main&event=push&status=completed&per_page=8&head_sha='+SHA));
 assert.equal(f.calls.filter(x=>x.includes('/jobs?')).length,0,'overflow fails before job reads');
 const h=run(100),historic=Array.from({length:7},(_,i)=>run(99-i,{age:-120000-i*1000,conclusion:'success'}));
 const review=fixture({original:h,newer:historic,newerOutcomes:historic.map(()=> 'success'),list:{total_count:9,workflow_runs:[h,...historic]}});
 assert.equal((await evidence(review)).state,'check_failed','historical review-only comparison stays bounded');
});
test('executable complete comparison verifies exact head on every returned row and reads current ref last',async()=>{
 const original=proofFixture().original,older=run(99,{event:REG.event,workflow_id:REG.workflow_id,workflow_path:REG.workflow_path,age:-120000,conclusion:'success'});
 const complete=proofFixture({newer:[older],newerOutcomes:['success'],list:{total_count:2,workflow_runs:[original,older]}});
 assert(await reader.readTrustedMainCheckFailure(TOKEN,'run-100',REG,complete.send,NOW));
 assert(complete.calls.includes('/actions/workflows/42/runs?branch=main&event=push&status=completed&per_page=8&head_sha='+SHA));
 assert.equal(complete.calls.at(-1),'/git/ref/heads/main');
 const crossHead={...older,head_sha:'c'.repeat(40)};
 const mixed=proofFixture({newer:[crossHead],newerOutcomes:['success'],list:{total_count:2,workflow_runs:[original,crossHead]}});
 assert.equal(await reader.readTrustedMainCheckFailure(TOKEN,'run-100',REG,mixed.send,NOW),null);
});
