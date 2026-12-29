import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {maintainSupervisorReviews} from '../integrations/hud-cloud/supervisor.mjs';

const now=1_798_570_000_000,commit='b'.repeat(40),project='a8c81b20-2dd6-4cf6-a839-881339d22901';
const digest=value=>createHash('sha256').update(value).digest('hex');
function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 db.prepare('UPDATE hud_cloud_workforce_control SET enabled=1').run();
 db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run(commit,now-120000,now+120000);
 db.prepare('INSERT INTO hud_hosted_worker_contact VALUES(1,?)').run(now);
 db.prepare("INSERT INTO hud_hosted_chat_presence VALUES(1,?,?,?)").run(now+60000,now,JSON.stringify(['groq/model','openrouter/model']));
 db.prepare("INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,updated_at) VALUES(?,1,'request','Business','Delivery','Next','high','active','[]',?)").run(project,now-1000);
 let failNativeRead=false,beforeReserve=null;
 const adapter={prepare(sql){let args=[];const stmt={bind(...a){args=a;return stmt;},async first(){
   if(failNativeRead&&sql.startsWith('SELECT n.*,j.state AS job_state'))throw Error('isolated native receipt read failure');
   return db.prepare(sql).get(...args)||null;
 },async all(){return {results:db.prepare(sql).all(...args)};},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}};}};return stmt;},
 async batch(stmts){if(beforeReserve){beforeReserve();beforeReserve=null;}db.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}}};
 function parent(i,{valid=true,native=false}={}){
  const n=i.toString(16).padStart(32,'0'),id=native?'gc-native-python-'+n:'gc-objective-'+i.toString(16).padStart(40,'0'),task='task-'+i;
  const content='Complete service delivery resource '+i,sha=valid?digest(content):'a'.repeat(64),finished=now-60000+i;
  db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256) VALUES(?,?, 'Mike','plan',?,'Create an editable public service resource',?,'v2',?,?,?,'needs_review','model',?,?)").run(id,task,content,commit,finished-2000,finished-1000,finished,content,sha);
  db.prepare("INSERT INTO hud_hosted_workforce_usage VALUES(?,?,'groq','groq/model','model',1,1,?,?,0)").run(id,sha,finished,'req-'+i);
  db.prepare("INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,'groq/model','groq','model','conn',?)").run(id,'c'.repeat(64),finished+100,finished-1000);
  db.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(project,id,finished);
  db.prepare("INSERT INTO hud_project_objective_assignments VALUES(?,?,1,?,'deliver-promised-work',?,'v2',?,?,?,?)").run(id,project,now-120000,task,commit,id,commit,finished-2000);
  if(native){
   db.prepare("INSERT INTO hud_native_python_requests VALUES(?,?,'csv','Mike',?,?,?, ?,1)").run(n,id,finished-2000,now-120000,now+100000,project);
   db.prepare("INSERT INTO hud_native_python_attempts(id,code_sha256,lease_sha256,image,state,authorized_at,expires_at,finished_at,bytes,artifact_sha256,content_b64) VALUES(?,?,?,'fixture','complete',?,?,?,?,?,?)").run(n,'a'.repeat(64),'b'.repeat(64),finished-1000,finished+100,finished,1,'d'.repeat(64),'YQ==');
  }
  return id;
 }
 return {db,parent,env:{DB:adapter},failNative:()=>{failNativeRead=true;},race:fn=>{beforeReserve=fn;},reviews:()=>db.prepare('SELECT parent_job_id FROM hud_supervisor_reviews ORDER BY parent_job_id').all().map(x=>x.parent_job_id)};
}
test('older eligible review progresses beyond a whole unusable page',async()=>{
 const f=fixture(),old=f.parent(1);
 for(let i=2;i<=18;i++)f.parent(i,{valid:false});
 assert.deepEqual(await maintainSupervisorReviews(f.env,now),{state:'walter_review_queued',queued:true});
 assert.deepEqual(f.reviews(),[old]);f.db.close();
});
test('independent route held, paused or rejected does not reserve the queue; expiry allows the exact review',async()=>{
 for(const mode of ['hold','pause','rejection']){
  const f=fixture(),parent=f.parent(1);
  if(mode==='hold')f.db.prepare("INSERT INTO hud_hosted_chat_holds VALUES('other','openrouter/model','openrouter',?)").run(now+1000);
  if(mode==='pause')f.db.prepare("INSERT INTO hud_hosted_provider_pauses VALUES('openrouter',?)").run(now-1000);
  if(mode==='rejection')f.db.prepare("INSERT INTO hud_hosted_workforce_rejections(job_id,route,provider,connection_id,rejected_at,cooldown_until) VALUES(?,'openrouter/model','openrouter','other',?,?)").run(parent,now-1000,now+1000);
  assert.equal((await maintainSupervisorReviews(f.env,now)).state,'no_new_supervisor_work',mode);
  assert.deepEqual(f.reviews(),[],mode);
  if(mode==='pause')f.db.prepare("DELETE FROM hud_hosted_provider_pauses WHERE provider='openrouter'").run();
  assert.equal((await maintainSupervisorReviews(f.env,now+1001)).state,'walter_review_queued',mode);
  assert.deepEqual(f.reviews(),[parent],mode);f.db.close();
 }
});
test('a new provider hold at reservation time cannot admit a reviewer',async()=>{
 const f=fixture();f.parent(1);
 f.race(()=>f.db.prepare("INSERT INTO hud_hosted_chat_holds VALUES('other','openrouter/model','openrouter',?)").run(now+1000));
 assert.equal((await maintainSupervisorReviews(f.env,now)).state,'no_new_supervisor_work');
 assert.deepEqual(f.reviews(),[]);f.db.close();
});
test('isolated native receipt lookup failure cannot starve another exact review',async()=>{
 const f=fixture(),old=f.parent(1);f.parent(2,{native:true});f.failNative();
 assert.equal((await maintainSupervisorReviews(f.env,now)).state,'walter_review_queued');
 assert.deepEqual(f.reviews(),[old]);f.db.close();
});
test('isolated read failure without a usable alternative is not reported as exhausted',async()=>{
 const f=fixture();f.parent(2,{native:true});f.failNative();
 await assert.rejects(maintainSupervisorReviews(f.env,now),/supervisor_artifact_read_unconfirmed/);
 assert.deepEqual(f.reviews(),[]);f.db.close();
});
test('global STOP still prevents review reservation',async()=>{
 const f=fixture();f.parent(1);f.db.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
 assert.equal((await maintainSupervisorReviews(f.env,now)).state,'stopped');
 assert.deepEqual(f.reviews(),[]);f.db.close();
});
