import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {readWorkforceLearning,summarizeWorkforceLearning,preferReceiptLearnedRoute} from '../integrations/hud-cloud/workforce-receipt-learning.mjs';
import {readWorkerContinuity} from '../integrations/hud-cloud/hosted-runtime-evidence.mjs';
import {preferLearnedOrdinaryTextRoute,chooseHostedTaskRoute} from '../integrations/hud-cloud/hosted-workforce.mjs';
const NOW=1798650000000,AT=NOW-60000;
const hash=s=>createHash('sha256').update(s).digest('hex');
const schema=readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8');
function fixture(){
 const sql=new DatabaseSync(':memory:');sql.exec(schema);
 const db={prepare:query=>{const command=(args=[])=>({all:async()=>({results:sql.prepare(query).all(...args)}),first:async()=>sql.prepare(query).get(...args)||null});return {...command(),bind:(...args)=>command(args)};}};
 sql.prepare("INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,updated_at) VALUES('p',1,'req','Project','objective','next','normal','active','[]',?)").run(AT-1000);
 function job(id,{employee='Gus',kind='plan',provider='groq',model='openai/gpt-oss-20b',owner='not_recorded',error=null,task=id,revision='v1',time=AT,input=100,output=50,lease=1000,claim=true,usage=true,usageModel=model,usageDigest,reviewedAt=time+1}={}){
  const content='Private result '+id,h=hash(content),route=provider+'/'+model;
  sql.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,error_code,human_review,reviewed_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,'needs_review',?,?,?,?,?,?)`).run(id,task,employee,kind,'private title','private prompt',hash('commit').slice(0,40),revision,time-2000,time-lease,time,model,content,h,error,owner,owner==='not_recorded'?null:reviewedAt);
  if(claim)sql.prepare('INSERT INTO hud_hosted_workforce_claims(job_id,lease_digest,expires_at,route,provider,actual_model,connection_id,authorized_at) VALUES(?,?,?,?,?,?,?,?)').run(id,hash('lease'+id),time+1000,route,provider,model,'private-connection',time-lease);
  if(usage)sql.prepare('INSERT INTO hud_hosted_workforce_usage(job_id,output_sha256,provider,requested_model,actual_model,tokens_input,tokens_output,recorded_at,request_id,cost_usd) VALUES(?,?,?,?,?,?,?,?,?,0)').run(id,usageDigest||h,provider,route,usageModel,input,output,time,'receipt-'+id);
  return {id,h,provider,time};
 }
 function review(p,{provider=p.provider==='groq'?'gemini':'groq',verdict='walter_accepted',artifact=null,veto=false,stale=false,parentDigest=p.h}={}){
  const w=job('wr-'+p.id,{employee:'Walter',provider,model:'review-model',task:p.id,revision:p.h,time:p.time+3000,error:verdict});
  sql.prepare('INSERT INTO hud_supervisor_reviews(reviewer_id,parent_job_id,parent_output_sha256,artifact_sha256,parent_provider,project_id,project_revision,series_approved_at,queued_at) VALUES(?,?,?,?,?,\'p\',1,?,?)').run(w.id,p.id,parentDigest,artifact,p.provider,AT-10000,stale?p.time-1:p.time+2000);
  if(veto)sql.prepare("INSERT INTO hud_supervisor_quality_findings(reviewer_id,artifact_sha256,rule,observed_at) VALUES(?,?,'template_structure',?)").run(w.id,artifact||hash('unmatched'),w.time);
 }
 function native(id,p,artifact,completed=true){
  const request=hash(id).slice(0,32);
  sql.prepare("INSERT INTO hud_native_python_requests(id,job_id,artifact_type,employee,created_at,series_approved_at,expires_at,project_id,project_revision) VALUES(?,?,'csv','Gus',?,?,?,'p',1)").run(request,p.id,p.time-1000,AT-10000,NOW+1000);
  sql.prepare('INSERT INTO hud_native_python_attempts(id,code_sha256,lease_sha256,image,state,authorized_at,expires_at,finished_at,bytes,artifact_sha256,content_b64,error_code) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(request,hash('code'+id),hash('sandbox'+id),'private-image',completed?'complete':'failed',p.time+1,NOW,p.time+1000,completed?10:null,completed?artifact:null,completed?'YQ==':null,completed?null:'sandbox_artifact_invalid');
 }
 return {sql,db,job,review,native};
}
const route=(m,p='groq')=>p+'/'+m;
const scores=(r,format='text')=>r.cohorts.find(c=>c.employee==='Gus'&&c.kind==='plan'&&c.format===format);
test('actual existing schema: exact owner results learn quality first, then reviewed tokens and lease time',async()=>{
 const f=fixture();
 for(let i=0;i<5;i++){
  f.job('efficient-'+i,{model:'fast-model',owner:'passed',input:40,output:20,lease:500});
  f.job('costly-'+i,{model:'slow-model',owner:'passed',input:400,output:100,lease:4000});
  f.job('low-quality-'+i,{model:'weak-model',owner:i===0?'passed':'failed',input:5,output:5});
 }
 // Pending model outputs, even tiny ones, are not accepted deliverables.
 for(let i=0;i<5;i++)f.job('pending-'+i,{model:'unrated-model',input:1,output:1});
 f.job('bad-digest',{model:'fast-model',owner:'passed',usageDigest:hash('wrong')});
 f.job('no-claim',{model:'fast-model',owner:'passed',claim:false});
 f.job('drift',{model:'fast-model',owner:'passed',usageModel:'other'});
 const r=await readWorkforceLearning(f.db,NOW),c=scores(r);
 assert.equal(r.valid_receipts,20);
 assert.equal(c.recommended_historical_route,route('fast-model'));
 assert.equal(c.models.find(m=>m.route===route('fast-model')).tokens_per_accepted,60);
 assert.equal(c.models.find(m=>m.route===route('weak-model')).tokens_per_accepted,50);
 assert.equal(c.models.find(m=>m.route===route('unrated-model')).acceptance_rate,null);
 assert.equal(r.route_admission,false);
 const serialized=JSON.stringify(r);for(const text of ['private prompt','private result','private-connection','receipt-efficient','efficient-0'])assert(!serialized.includes(text));
});
test('independent validation is exact and vetoes native artifact acceptance; review conflicts are not training signals',async()=>{
 const f=fixture(),a=hash('csv');
 let p=f.job('independent');f.review(p);
 p=f.job('same-provider');f.review(p,{provider:p.provider});
 p=f.job('stale-review');f.review(p,{stale:true});
 p=f.job('wrong-parent');f.review(p,{parentDigest:hash('wrong')});
 p=f.job('conflict',{owner:'passed'});f.review(p,{verdict:'walter_escalated'});
 p=f.job('gc-native-python-good');f.native('good',p,a);f.review(p,{artifact:a});
 p=f.job('gc-native-python-veto');f.native('veto',p,a);f.review(p,{artifact:a,veto:true});
 p=f.job('gc-native-python-failed');f.native('failed',p,a,false);f.review(p,{artifact:a});
 p=f.job('gc-native-python-wrong');f.native('wrong',p,a);f.review(p,{artifact:hash('wrong-file')});
 const r=await readWorkforceLearning(f.db,NOW);
 const text=scores(r).models[0],csv=scores(r,'csv').models[0];
 assert.deepEqual([text.accepted,text.rejected,text.pending,text.conflicts],[1,0,3,1]);
 assert.deepEqual([csv.accepted,csv.rejected,csv.pending,csv.conflicts],[1,1,2,0]);
 assert.equal(text.independent_reviewed,1);assert.equal(csv.independent_reviewed,2);
 assert.equal(scores(r).recommended_historical_route,null);
});
test('duplicate, invalid and insufficient evidence never becomes a preference; query failure is unknown',async()=>{
 const row={id:'sample',employee:'Gus',kind:'plan',format:'text',provider:'groq',route:route('m'),actual_model:'m',tokens_input:1,tokens_output:1,recorded_at:AT,lease_ms:100,owner_verdict:'passed',independent_verdict:null};
 const r=summarizeWorkforceLearning([row,row,{...row,id:'bad',tokens_input:0}],NOW);
 assert.equal(r.valid_receipts,0);assert.deepEqual(r.cohorts,[]);
 assert.equal(summarizeWorkforceLearning(Array(514).fill(row),NOW),null);
 assert.equal(await readWorkforceLearning({prepare(){throw Error('unavailable')}},NOW),null);
 const sample=Array.from({length:513},(_,i)=>({...row,id:'sample-'+i}));
 const bounded=summarizeWorkforceLearning(sample,NOW);
 assert.equal(bounded.sample_limited,true);assert.equal(bounded.valid_receipts,512);
 assert.equal(scores(bounded).recommended_historical_route,null);
});

test('existing continuity read returns private learning without a new endpoint and remains available on learning failure',async()=>{
 const f=fixture();f.sql.prepare('INSERT INTO hud_hosted_worker_heartbeat_minutes(minute,observed_at) VALUES(?,?)').run(Math.floor(AT/60000),AT);
 f.sql.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 f.job('sample',{owner:'passed'});
 const r=await readWorkerContinuity(f.db,NOW);assert.equal(r.status,200);assert.equal(r.body.model_learning.valid_receipts,1);assert.equal(r.body.free_receipts,1);
 const broken={prepare:q=>{if(q.includes('WITH recent AS'))throw Error('learning query unavailable');return f.db.prepare(q)}};
 const fallback=await readWorkerContinuity(broken,NOW);assert.equal(fallback.status,200);assert.equal(fallback.body.model_learning,null);assert.equal(fallback.body.free_receipts,1);
});

test('historical model comparison requires two sufficient comparable samples and does not guess on ties',()=>{
 const row={employee:'Gus',kind:'plan',format:'text',provider:'groq',tokens_input:100,tokens_output:50,recorded_at:AT,lease_ms:100,owner_verdict:'passed',independent_verdict:null};
 const batch=(m,n,fields={})=>Array.from({length:n},(_,i)=>({...row,id:m+'-'+i,route:route(m),actual_model:m,...fields}));
 const compare=rows=>scores(summarizeWorkforceLearning(rows,NOW));
 assert.equal(compare([...batch('a',5),...batch('b',4,{tokens_input:1})]).recommended_historical_route,null);
 assert.equal(compare([...batch('a',5),...batch('b',5)]).recommended_historical_route,null);
 assert.equal(compare([...batch('a',5),...batch('b',5,{owner_verdict:'failed'})]).recommended_historical_route,route('a'));
 assert.equal(compare([...batch('a',5),...batch('b',5,{format:'csv',tokens_input:1})]).recommended_historical_route,null);
});

test('routing adapter only prefers an already eligible exact comparable candidate; never admits a historical route',()=>{
 const identity=m=>({route:route(m),provider:'groq',actual_model:m});
 const current=identity('current'),better=identity('better'),blocked=identity('blocked');
 const row={employee:'Gus',kind:'plan',format:'text',provider:'groq',tokens_input:100,tokens_output:50,recorded_at:AT,lease_ms:100,owner_verdict:'passed',independent_verdict:null};
 const batch=(m,token)=>Array.from({length:5},(_,i)=>({...row,id:m+'-'+i,route:route(m),actual_model:m,tokens_input:token}));
 const report=summarizeWorkforceLearning([...batch('current',500),...batch('better',100),...batch('blocked',1)],NOW);
 const data={report,employee:'Gus',kind:'plan',format:'text',candidates:[current,better],current,now:NOW};
 assert.equal(scores(report).recommended_historical_route,blocked.route);
 assert.equal(preferReceiptLearnedRoute(data),better);
 assert.equal(preferReceiptLearnedRoute({...data,candidates:[current]}),current);
 assert.equal(preferReceiptLearnedRoute({...data,candidates:[current,{...better,actual_model:'mismatch'}]}),current);
 assert.equal(preferReceiptLearnedRoute({...data,now:NOW+300001}),current);
 assert.equal(preferReceiptLearnedRoute({...data,employee:'Jane'}),current);
});


test('automatic dispatch consumes real receipt learning only for eligible tied siblings',async()=>{
 const f=fixture(),a='openai/gpt-oss-20b',b='openai/gpt-oss-120b';
 for(let i=0;i<5;i++){
  f.job('slow-'+i,{model:a,owner:'passed',input:400,output:100,lease:4000});
  f.job('fast-'+i,{model:b,owner:'passed',input:40,output:20,lease:500});
 }
 const current={route:route(a),provider:'groq',actual_model:a},better={route:route(b),provider:'groq',actual_model:b};
 const job={id:'gc-objective-real',employee:'Gus',kind:'plan',prompt:'Create a useful plan'};
 const counts=new Map([[current.route,5],[better.route,5],['groq',10]]);
 const admitted=[current,better],invalid=new Set();
 assert.equal(chooseHostedTaskRoute(job,admitted,null,null,null,counts,invalid),current);
 assert.equal(await preferLearnedOrdinaryTextRoute(f.db,job,admitted,current,counts,invalid,NOW),better);
 let queried=0;const noQuery={prepare(){queried++;throw Error('must not query when ineligible or not tied');}};
 for(const [j,r,c,h] of [
  [{...job,id:'gc-chat-task-manual'},admitted,counts,invalid],
  [{...job,id:'gc-native-python-abc'},admitted,counts,invalid],
  [{...job,id:'wr-gc-biz-review',employee:'Walter'},admitted,counts,invalid],
  [{...job,employee:'Mike',kind:'code_review'},admitted,counts,invalid],
  [job,[current],counts,invalid],
  [job,admitted,new Map([[current.route,5],[better.route,6]]),invalid],
  [job,admitted,counts,new Set([better.route])],
  [job,admitted,counts,new Set([current.route])],
  [job,[current,{...better,provider:'openrouter'}],counts,invalid],
  [{...job,kind:'research'},admitted,counts,invalid]
 ])assert.equal(await preferLearnedOrdinaryTextRoute(noQuery,j,r,current,c,h,NOW),current);
 assert.equal(queried,0);
 assert.equal(await preferLearnedOrdinaryTextRoute({prepare(){throw Error('unavailable')}},job,admitted,current,counts,invalid,NOW),current);
});

test('source-edit learning ranks measured PR yield and skips empty or receipt-failing models',async()=>{
 const {summarizeSourceEditLearning,preferSourceEditLearnedRoutes,readSourceEditLearning}=await import('../integrations/hud-cloud/workforce-receipt-learning.mjs');
 const now=NOW,qwen={route:'cloudflare-ai/@cf/qwen/qwen3.8-27b',provider:'cloudflare-ai',actual_model:'@cf/qwen/qwen3.8-27b'};
 const slow={route:'groq/openai/gpt-oss-120b',provider:'groq',actual_model:'openai/gpt-oss-120b'};
 const empty={route:'gemini/gemini-3.8-flash',provider:'gemini',actual_model:'gemini-3.8-flash'};
 const bad={route:'groq/openai/gpt-oss-20b',provider:'groq',actual_model:'openai/gpt-oss-20b'};
 const rows=[];
 for(let i=0;i<4;i++)rows.push({...qwen,finished_at:now-1000-i,completed:1,opened:1,merged:i<2?1:0,state:'needs_review',error_code:null});
 for(let i=0;i<6;i++)rows.push({...slow,finished_at:now-2000-i,completed:1,opened:i===0?1:0,merged:0,state:'needs_review',error_code:null});
 for(let i=0;i<3;i++)rows.push({...empty,finished_at:now-3000-i,completed:0,opened:0,merged:0,state:'failed',error_code:'chat_upstream_failed'});
 for(let i=0;i<4;i++)rows.push({...bad,finished_at:now-4000-i,completed:0,opened:0,merged:0,state:'failed',error_code:'invalid_receipt'});
 const report=summarizeSourceEditLearning(rows,now);
 assert.equal(report.route_admission,false);
 const ranked=preferSourceEditLearnedRoutes([slow,empty,bad,qwen],report);
 assert.equal(ranked[0],qwen);
 assert.equal(ranked.includes(empty),false);
 assert.equal(ranked.includes(bad),false);
 assert.equal(ranked.includes(slow),false,'a lower smoothed merge rate is narrowed out of the pool');
 assert.deepEqual(preferSourceEditLearnedRoutes([slow],report),[slow],'the last admitted route stays available');
 const unknown={route:'gemini/gemini-helium',provider:'gemini',actual_model:'gemini-helium'};
 assert.equal(preferSourceEditLearnedRoutes([slow,unknown],report).includes(slow),true,'an unmeasured sibling is not banned by a model-name rule');
 assert.equal(await readSourceEditLearning({prepare(){throw Error('down');}},now),null);
});

test('source-edit learning preserves exact receipts but does not reward a terminally failed draft as a successful opening',async()=>{
 const {readSourceEditLearning}=await import('../integrations/hud-cloud/workforce-receipt-learning.mjs');
 const f=fixture(),base=hash('commit').slice(0,40),commit='c'.repeat(40),blob='b'.repeat(40);
 for(const [suffix,model,pr,state] of [['failed','failed-model',101,'failed'],['merged','merged-model',102,'merged'],['open','open-model',103,null]]){
  const id='gc-patch-src-'+hash(suffix).slice(0,40),j=f.job(id,{employee:'Mike',kind:'code_review',model});
  f.sql.prepare("INSERT INTO hud_github_patch_jobs(job_id,output_sha256,base_commit,path,branch,authorized_at,expires_at,state,commit_sha,pr_number) VALUES(?,?,?,?,?,?,?,'opened',?,?)").run(id,j.h,base,'public.mjs','branch-'+suffix,AT+100,NOW+1000,commit,pr);
  if(state)f.sql.prepare("INSERT INTO hud_github_native_releases(job_id,head_sha,pr_number,started_at,state,finished_at,merge_sha,error_code) VALUES(?,?,?,?,?,?,?,?)").run(id,commit,pr,AT+200,state,AT+300,state==='merged'?commit:null,state==='failed'?'source_pr_closed_unmerged':null);
  if(state==='merged')f.sql.prepare('INSERT INTO hud_github_patch_applied_sources VALUES(?,?,?,?,?)').run(id,j.h,commit,blob,AT+400);
 }
 const report=await readSourceEditLearning(f.db,NOW),get=model=>report.models.find(x=>x.actual_model===model);
 assert.equal(get('failed-model').completions,1,'retain the actual $0 model completion');
 assert.equal(get('failed-model').opened,0,'a failed release is not productive opening credit');
 assert.equal(get('failed-model').merged,0);
 assert.equal(get('merged-model').opened,1);assert.equal(get('merged-model').merged,1);
 assert.equal(get('open-model').opened,1);assert.equal(get('open-model').merged,0);
 assert.equal(report.route_admission,false);
 f.sql.close();
});

test('continuity reports real output gaps and independently deployed source receipts, never just a merge',async()=>{
 const f=fixture(),start=NOW-20*60000;
 f.sql.prepare('INSERT INTO hud_hosted_worker_heartbeat_minutes VALUES(?,?)').run(Math.floor(start/60000),start);
 f.sql.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 const a=f.job('gc-patch-src-'+'a'.repeat(40),{employee:'Mike',kind:'code_review',time:start+5*60000});
 const b=f.job('gc-patch-src-'+'b'.repeat(40),{employee:'Jane',kind:'code_review',time:start+12*60000});
 const head='c'.repeat(40),merge='d'.repeat(40);
 for(const [j,pr,verified] of [[a,100,true],[b,101,false]]){
  f.sql.prepare("INSERT INTO hud_github_patch_jobs(job_id,output_sha256,base_commit,path,branch,authorized_at,expires_at,state,commit_sha,pr_number) VALUES(?,?,?,?,?,?,?,'opened',?,?)").run(j.id,j.h,'a'.repeat(40),'public.mjs','fixture-'+pr,j.time+1,NOW+1000,head,pr);
  f.sql.prepare("INSERT INTO hud_github_native_releases(job_id,head_sha,pr_number,started_at,state,finished_at,merge_sha,deployed_at,deployment_run_id) VALUES(?,?,?,?,'merged',?,?,?,?)").run(j.id,head,pr,j.time+2,j.time+3,merge,verified?start+15*60000:null,verified?123:null);
 }
 const x=(await readWorkerContinuity(f.db,NOW)).body;
 assert.equal(x.free_receipts,2);assert.equal(x.largest_free_result_gap_ms,8*60000);
 assert.equal(x.verified_source_deployments,1);assert.equal(x.last_source_deployed_at,start+15*60000);assert.equal(x.largest_source_deployment_gap_ms,15*60000);
 f.sql.prepare('UPDATE hud_github_native_releases SET deployment_run_id=NULL WHERE job_id=?').run(a.id);
 const zero=(await readWorkerContinuity(f.db,NOW)).body;assert.equal(zero.verified_source_deployments,0,'a merge or unverified deployment is not live output evidence');assert.equal(zero.largest_source_deployment_gap_ms,20*60000);
});

test('source-edit learning never credits a different route or stale patch as an exact free result',async()=>{
 const {readSourceEditLearning}=await import('../integrations/hud-cloud/workforce-receipt-learning.mjs');
 const f=fixture(),base='a'.repeat(40),commit='c'.repeat(40),blob='b'.repeat(40);
 const cases=[
  ['exact',null,null],['wrong-provider',"UPDATE hud_hosted_workforce_usage SET provider='gemini' WHERE job_id=?",null],
  ['wrong-route',"UPDATE hud_hosted_workforce_usage SET requested_model='groq/other-model' WHERE job_id=?",null],
  ['blank-receipt',"UPDATE hud_hosted_workforce_usage SET request_id=' ' WHERE job_id=?",null],
  ['no-receipt','DELETE FROM hud_hosted_workforce_usage WHERE job_id=?',null],
  ['stale-patch',null,hash('old output')]
 ];
 for(const [i,[suffix,alter,oldDigest]] of cases.entries()){
  const id='gc-patch-src-'+hash(suffix).slice(0,40),j=f.job(id,{employee:'Mike',kind:'code_review',model:suffix});
  if(alter)f.sql.prepare(alter).run(id);
  f.sql.prepare("INSERT INTO hud_github_patch_jobs(job_id,output_sha256,base_commit,path,branch,authorized_at,expires_at,state,commit_sha,pr_number) VALUES(?,?,?,?,?,?,?,'opened',?,?)").run(id,oldDigest||j.h,base,'public.mjs','branch-'+suffix,AT+100,NOW+1000,commit,200+i);
  f.sql.prepare('INSERT INTO hud_github_patch_applied_sources VALUES(?,?,?,?,?)').run(id,oldDigest||j.h,commit,blob,AT+400);
 }
 const report=await readSourceEditLearning(f.db,NOW),get=model=>report.models.find(x=>x.actual_model===model);
 const counts=model=>{const s=get(model);return [s.claims,s.completions,s.opened,s.merged];};
 assert.deepEqual(counts('exact'),[1,1,1,1]);
 for(const name of ['wrong-provider','wrong-route','blank-receipt','no-receipt'])assert.deepEqual(counts(name),[1,0,0,0],name);
 assert.deepEqual(counts('stale-patch'),[1,1,0,0]);
 assert.equal(report.route_admission,false);
 f.sql.close();
});
