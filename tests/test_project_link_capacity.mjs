import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {projectCapacityLinksSql,archivedObjectiveLinkSql,settledObjectiveLinkSql} from '../integrations/hud-cloud/project-link-capacity.mjs';

const schema=readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8');
const H='a'.repeat(64), OTHER='b'.repeat(64);
function setup(){
 const db=new DatabaseSync(':memory:'); db.exec(schema);
 function add(id,{review='failed',reviewedAt=21,state='needs_review',receipt=true,claim=true,receiptHash=H,authorizedAt=10}={}){
  db.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,human_review,reviewed_at)
    VALUES(?,?,'Gus','plan','Deliverable','Brief','source','v2',1,10,20,?,'model','saved output',?,?,?)`).run(id,id,state,H,review,review==='not_recorded'?null:reviewedAt);
  db.prepare("INSERT INTO hud_project_assignment_links(project_id,job_id,linked_at) VALUES('p',?,1)").run(id);
  if(claim)db.prepare("INSERT INTO hud_hosted_workforce_claims(job_id,lease_digest,expires_at,route,provider,actual_model,connection_id,authorized_at) VALUES(?,?,100,'provider/model','provider','model','connection',?)").run(id,H,authorizedAt);
  if(receipt)db.prepare("INSERT INTO hud_hosted_workforce_usage(job_id,output_sha256,provider,requested_model,actual_model,tokens_input,tokens_output,recorded_at,request_id,cost_usd) VALUES(?,?,'provider','provider/model','model',10,10,20,?,0)").run(id,receiptHash,id);
 }
 const count=()=>Object.values(db.prepare(projectCapacityLinksSql).get('p'))[0];
 const flags=id=>db.prepare('SELECT '+archivedObjectiveLinkSql('l')+' archived,'+settledObjectiveLinkSql('l')+' accepted FROM hud_project_assignment_links l WHERE job_id=?').get(id);
 return {db,add,count,flags};
}
test('the existing 12-slot project can continue after twelve exactly receipted owner rejections',()=>{
 const s=setup();
 for(let i=0;i<12;i++)s.add('rejected-'+i);
 assert.equal(s.count(),0);
 assert.equal(s.flags('rejected-0').archived,1);
 assert.equal(s.flags('rejected-0').accepted,0);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_project_assignment_links').get().n,12);
 assert.equal(s.db.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE human_review='failed'").get().n,12);
 s.add('unresolved',{review:'not_recorded'});assert.equal(s.count(),1);
});
test('missing, mismatched or late authorization, premature rejection and uncertain jobs stay reserved',()=>{
 const s=setup();
 for(const [id,options] of Object.entries({
  'no-receipt':{receipt:false},'no-claim':{claim:false},'mismatch':{receiptHash:OTHER},
  'late-authorization':{authorizedAt:21},'premature-rejection':{reviewedAt:19},'uncertain':{state:'uncertain'},
  'pending':{review:'not_recorded'}
 }))s.add(id,options);
 assert.equal(s.count(),7);
 for(const id of ['no-receipt','no-claim','mismatch','late-authorization','premature-rejection','uncertain','pending'])assert.equal(s.flags(id).archived,0,id);
 s.add('approved',{review:'passed'});assert.equal(s.count(),7);assert.equal(s.flags('approved').accepted,1);
});

test('settled failed internal catalog review releases capacity but never approves or deletes its file',()=>{
 const s=setup(),d=s.db,parent='gc-native-python-'+'1'.repeat(32),review='wr-'+parent,sha='c'.repeat(64);
 d.prepare("INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,updated_at) VALUES('p',1,'p','Catalog','Create assets','','high','active','[]',1)").run();
 s.add(parent,{review:'not_recorded'});
 d.prepare("INSERT INTO hud_project_objective_assignments VALUES(?, 'p',1,1,'win-qualified-clients','service-catalog-post-2027-01-03','v2',?,?,?,1)").run(parent,'a'.repeat(40),parent,'a'.repeat(40));
 d.prepare("INSERT INTO hud_native_python_requests VALUES(?,?,'html','Mike',1,1,100,'p',1)").run('1'.repeat(32),parent);
 d.prepare("INSERT INTO hud_native_python_attempts(id,code_sha256,lease_sha256,image,state,authorized_at,expires_at,finished_at,bytes,artifact_sha256,content_b64) VALUES(?,?,?,?,'complete',10,100,20,10,?,'content')").run('1'.repeat(32),H,H,'fixture',sha);
 d.prepare("INSERT INTO hud_cloud_workforce_jobs (id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,error_code) VALUES(?,?,'Walter','checklist','Review','fixture','source','v2',21,22,25,'failed','invalid_receipt')").run(review,parent);
 d.prepare("INSERT INTO hud_supervisor_reviews VALUES(?,?,?,?,?,'p',1,1,21)").run(review,parent,H,sha,'provider');
 assert.equal(s.count(),0);assert.equal(s.flags(parent).accepted,0);assert.equal(s.flags(parent).archived,0);
 d.prepare("UPDATE hud_cloud_workforce_jobs SET state='uncertain' WHERE id=?").run(review);assert.equal(s.count(),1,'unknown reviewer is not terminal');
 d.prepare("UPDATE hud_cloud_workforce_jobs SET state='failed' WHERE id=?").run(review);
 d.exec("UPDATE hud_project_objective_assignments SET task_id='owner-direct-task'");assert.equal(s.count(),1,'owner assignments never silently released');
 d.exec("UPDATE hud_project_objective_assignments SET task_id='service-catalog-post-2027-01-03'");
 d.exec("UPDATE hud_supervisor_reviews SET artifact_sha256='wrong'");assert.equal(s.count(),1,'mismatched artifact proof');
 d.prepare("UPDATE hud_supervisor_reviews SET artifact_sha256=?").run(sha);assert.equal(s.count(),0);
 assert.equal(d.prepare("SELECT COUNT(*) n FROM hud_native_python_attempts WHERE state='complete'").get().n,1);
});
test('closed uncertain internal correction releases only a demonstrably audited no-output slot',()=>{
 const s=setup(),d=s.db,id='gc-correction-unknown';
 s.add(id,{review:'not_recorded',receipt:false,state:'failed'});
 d.prepare("UPDATE hud_cloud_workforce_jobs SET output=NULL,output_sha256=NULL,actual_model=NULL,error_code='walter_closed_unknown_result' WHERE id=?").run(id);
 assert.equal(s.count(),1,'unverified closure stays reserved');
 d.prepare("INSERT INTO hud_hosted_uncertain_closures VALUES(?,100,'uncertain','chat_upstream_unavailable',20,10)").run(id);
 assert.equal(s.count(),0);assert.equal(s.flags(id).accepted,0);assert.equal(s.flags(id).archived,1);
 assert.equal(d.prepare("SELECT COUNT(*) n FROM hud_hosted_workforce_claims").get().n,1);
});
