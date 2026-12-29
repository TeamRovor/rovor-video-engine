import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {walterContinuationChangedSql} from '../integrations/hud-cloud/walter-continuation.mjs';

const project='1cefd927-4346-4b7e-8fe0-0c84b77a51a1';
const sha='a'.repeat(64),commit='b'.repeat(40),before=100,after=200;
function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 const job=(id,state='needs_review',error=null,finished=before)=>db.prepare(
  'INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,finished_at,state,error_code) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)'
 ).run(id,id,'Walter','plan',id,'fixture',commit,'v2',1,finished,state,error);
 db.prepare("INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,updated_at) VALUES(?,1,'request','Client delivery','Delivery','Next','high','active','[]',1)").run(project);
 job('root');job('root-review');job('continuation');job('review','needs_review','walter_accepted');job('correction','failed','chat_upstream_failed',after);
 db.prepare("INSERT INTO hud_project_objective_assignments VALUES('continuation',?,1,1,'deliver-promised-work','gap','v2',?,'canonical',?,1)").run(project,commit,commit);
 db.prepare("INSERT INTO hud_walter_continuations VALUES('continuation',?,1,1,'root',?,'root-review',?,'[]',1,1)").run(project,sha,sha);
 db.prepare("INSERT INTO hud_supervisor_reviews VALUES('review','continuation',?,?,'groq',?,1,1,1)").run(sha,sha,project);
 db.prepare("INSERT INTO hud_native_python_requests VALUES(?,'continuation','csv','Walter',1,1,1000,?,1)").run('1'.repeat(32),project);
 const correction=()=>db.prepare("INSERT INTO hud_supervisor_corrections VALUES('correction','review',?,?,1,1,1)").run(sha,project);
 const wake=(at=150)=>!!db.prepare('SELECT 1 WHERE '+walterContinuationChangedSql).get(at,at,at);
 return {db,job,correction,wake};
}
test('new independent acceptance or rejection wakes cached objective discovery',()=>{
 const {db,wake}=fixture();
 assert.equal(wake(),false);
 for(const code of ['walter_accepted','walter_escalated']){
  db.prepare("UPDATE hud_cloud_workforce_jobs SET finished_at=?,error_code=? WHERE id='review'").run(after,code);
  assert.equal(wake(),true);
  assert.equal(wake(after+1),false);
 }
 db.close();
});
test('a late deterministic finding wakes discovery without changing the model verdict',()=>{
 const {db,wake}=fixture();
 assert.equal(wake(),false);
 db.prepare("INSERT INTO hud_supervisor_quality_findings VALUES('review',?,'template_structure',?)").run(sha,after);
 assert.equal(wake(),true);
 assert.equal(wake(after+1),false);
 db.close();
});
test('only a definitive linked failed correction wakes the exhausted gap',()=>{
 const {db,wake,correction}=fixture();
 assert.equal(wake(),false,'unlinked failure does not wake');
 correction();
 assert.equal(wake(),true,'terminal correction reopens discovery');
 assert.equal(wake(after+1),false,'event is not perpetual');
 for(const [state,code] of [['uncertain','chat_upstream_failed'],['running','chat_upstream_failed'],['failed','chat_rate_limited'],['failed','invalid_receipt']]){
  db.prepare("UPDATE hud_cloud_workforce_jobs SET state=?,error_code=? WHERE id='correction'").run(state,code);
  assert.equal(wake(),false);
 }
 db.close();
});
test('a correction with actual receipt or output is not classified as definitive empty failure',()=>{
 const {db,wake,correction}=fixture();correction();
 db.prepare("UPDATE hud_cloud_workforce_jobs SET output='saved',output_sha256=? WHERE id='correction'").run(sha);
 assert.equal(wake(),false);
 db.prepare("UPDATE hud_cloud_workforce_jobs SET output=NULL,output_sha256=NULL WHERE id='correction'").run();
 db.prepare("INSERT INTO hud_hosted_workforce_usage VALUES('correction',?,'groq','route','model',1,1,?,'request',0)").run(sha,after);
 assert.equal(wake(),false);
 db.close();
});
