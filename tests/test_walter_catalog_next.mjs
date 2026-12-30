import {campaignOpportunities,campaignRoleOpportunities} from '../integrations/hud-cloud/service-campaign-opportunities.mjs';
import {editorialWindow} from '../integrations/hud-cloud/walter-editorial.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {nextCatalogAssignment,serviceCatalogFollowthroughChangedSql as wake,serviceCatalogFollowthroughQueueGuard as guard} from '../integrations/hud-cloud/service-catalog-followthrough.mjs';
import {catalogAssignments,catalogBusinessAssignments,serviceCatalogFollowthroughAdmissionSql as admit} from '../integrations/hud-cloud/service-catalog-followthrough-policy.mjs';
import {isStaticNativePythonJob} from '../integrations/hud-cloud/native-python-tools.mjs';

const project='a8c81b20-2dd6-4cf6-a839-881339d22901';
function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE hud_cloud_workforce_jobs(id,task_id,title,employee,kind,prompt,error_code,finished_at,created_at,source_commit,output,output_sha256,state);
 CREATE TABLE hud_project_assignment_links(job_id,project_id);
 CREATE TABLE hud_project_objective_dependency_receipts(job_id,evidence);
 CREATE TABLE hud_hosted_worker_contact(id,observed_at);`);
 return db;
}
test('Walter skips failed and equivalent work, binds each exact sibling and exhausts once',async()=>{
 const db=fixture();
 const next=()=>nextCatalogAssignment({prepare:sql=>({bind:(...args)=>({all:()=>({results:db.prepare(sql).all(...args)})})})});
 const allowed=db.prepare(`WITH a(task_id,job_id,canonical_job_id,project_id,task_revision,objective) AS
 (VALUES(?,?,?,?,'v2','win-qualified-clients')) SELECT 1 FROM a WHERE `+admit('a'));
 const sha='a'.repeat(64);
 const evidence=['branding','experience','advertising','renovation'].map(k=>({task_id:'service-coverage-'+k+'-v1',catalog_sha:sha,kind:'reviewed_service'}));
 assert.equal(catalogAssignments.length,5);
 assert.equal(catalogBusinessAssignments.length,11);
 for(const item of [...catalogAssignments,...catalogBusinessAssignments,...campaignRoleOpportunities(),...campaignOpportunities()]){
  assert.deepEqual(await next(),item);
  const {task,id,title,prompt}=item;
  assert.ok(isStaticNativePythonJob({id,prompt}));
  const c={job:{id,task_id:task,title,prompt,employee:item.employee||'Saul'},serviceCatalogFollowthrough:sha,artifact_type:item.kind||'html'};
  guard(c,project,1,{approved_at:1});
  assert.throws(()=>guard({...c,job:{...c.job,prompt:'changed'}},project,1,{approved_at:1}));
  db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,title,employee,kind,prompt,error_code,finished_at,created_at) VALUES(?,?,?,?,'plan',?,'invalid_receipt',42,1)").run(id,task,title,item.employee||'Saul',prompt);
  const check=()=>allowed.get(task,id,id,project);
  assert.equal(check(),undefined);
  db.prepare('INSERT INTO hud_project_objective_dependency_receipts VALUES(?,?)').run(id,JSON.stringify(evidence));
  assert.ok(check());
  db.prepare("UPDATE hud_cloud_workforce_jobs SET prompt='changed' WHERE id=?").run(id);
  assert.equal(check(),undefined);
 }
 assert.equal(await next(),null);
 db.exec("DELETE FROM hud_cloud_workforce_jobs; INSERT INTO hud_cloud_workforce_jobs(id,task_id,title,employee,kind,prompt,error_code,finished_at,created_at) VALUES('other','other','Service comparison guide','Mike','plan','',null,null,1)");
 db.prepare("INSERT INTO hud_project_assignment_links VALUES('other',?)").run(project);
 assert.equal((await next()).task,catalogAssignments[1].task);
});
test('the exhausted 138-item catalog opens only eight new high-value role deliverables, never repeats old failures',async()=>{
 const db=fixture(),now=Date.parse('2026-12-30T12:50:00Z'),roles=campaignRoleOpportunities();
 const next=()=>nextCatalogAssignment({prepare:sql=>({bind:(...args)=>({all:()=>({results:db.prepare(sql).all(...args)})})})},now);
 const save=item=>db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,title,employee,kind,prompt,error_code,finished_at,created_at,state) VALUES(?,?,?,?,'plan',?,'invalid_receipt',42,1,'failed')").run(item.id,item.task,item.title,item.employee||'Saul',item.prompt);
 const exhausted=[...catalogAssignments,...catalogBusinessAssignments,...roles.slice(0,20),...campaignOpportunities(),...editorialWindow(now)];
 assert.equal(exhausted.length,138);
 exhausted.forEach(save);
 for(const item of roles.slice(20)){assert.deepEqual(await next(),item);save(item);}
 assert.equal(await next(),null);
 db.close();
});
test('cached exhaustion is revisited across a heartbeat boundary or on fresh recovery',()=>{
 const db=fixture(),changed=db.prepare('SELECT 1 WHERE '+wake);
 db.exec('INSERT INTO hud_hosted_worker_contact VALUES(1,1800010)');
 assert.ok(changed.get(1799999));
 assert.equal(changed.get(1800000),undefined);
 db.exec("INSERT INTO hud_cloud_workforce_jobs(id,task_id,title,employee,kind,prompt,error_code,finished_at,created_at) VALUES('wr-service-recovery-a','','','','','','walter_accepted',1800002,1)");
 assert.ok(changed.get(1800001));
 assert.equal(changed.get(1800003),undefined);
});
