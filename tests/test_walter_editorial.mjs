import {campaignOpportunities,campaignRoleOpportunities} from '../integrations/hud-cloud/service-campaign-opportunities.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {editorialWindow,editorialItem,editorialAdmissionSql,editorialHorizon} from '../integrations/hud-cloud/walter-editorial.mjs';
import {nextCatalogAssignment,serviceCatalogFollowthroughQueueGuard as guard} from '../integrations/hud-cloud/service-catalog-followthrough.mjs';
import {catalogAssignments,catalogBusinessAssignments,isServiceCatalogFollowthrough} from '../integrations/hud-cloud/service-catalog-followthrough-policy.mjs';
import {isStaticNativePythonJob,parseNativePythonPrompt} from '../integrations/hud-cloud/native-python-tools.mjs';
const now=Date.UTC(2026,11,30,23,58),DAY=86400000;
test('an exhausted catalog renews across year boundaries without requeuing a single date',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec('CREATE TABLE hud_cloud_workforce_jobs(id PRIMARY KEY,task_id UNIQUE,title);CREATE TABLE hud_project_assignment_links(job_id,project_id)');
 const next=at=>nextCatalogAssignment({prepare:sql=>({bind:(...args)=>({all:()=>({results:db.prepare(sql).all(...args)})})})},at);
 const save=item=>db.prepare('INSERT INTO hud_cloud_workforce_jobs VALUES(?,?,?)').run(item.id,item.task,item.title);
 for(const item of [...catalogAssignments,...catalogBusinessAssignments,...campaignRoleOpportunities(),...campaignOpportunities()])save(item);
 const week=editorialWindow(now);
 assert.equal(week.length,30);
 save(week[2]);
 for(const item of week.filter((_,i)=>i!==2)){assert.deepEqual(await next(now),item);save(item);}
 assert.equal(await next(now),null);
 for(let i=1;i<=370;i++){
  const at=now+i*DAY,item=await next(at);
  assert.deepEqual(item,editorialWindow(at).at(-1));
  save(item);
  assert.equal(await next(at),null);
 }
});
test('dispatch binds intended window, immutable identity, art direction and exact static SVG prompt',()=>{
 const db=new DatabaseSync(':memory:');
 const check=db.prepare('WITH j(task_id,id,title,prompt,created_at) AS (VALUES(?,?,?,?,?)) SELECT 1 FROM j WHERE '+editorialAdmissionSql);
 const ok=({task,id,title,prompt},at)=>!!check.get(task,id,title,prompt,at);
 const prompts=new Set();
 for(let i=0;i<365*3;i++){
  const at=now+i*DAY,item=editorialWindow(at)[0];
  assert.ok(ok(item,at));
  assert.ok(isServiceCatalogFollowthrough(item.task));
  assert.ok(isStaticNativePythonJob(item));
  assert.equal(parseNativePythonPrompt(item.prompt).artifact_type,'svg');
  assert.ok(!prompts.has(item.prompt));prompts.add(item.prompt);
 }
 const item=editorialWindow(now)[0];
 assert.ok(ok(item,now-6*DAY),'previously admitted seven-day packet remains valid');
 assert.ok(ok(item,now-(editorialHorizon-1)*DAY));
 assert.ok(!ok(item,now-editorialHorizon*DAY));
 assert.ok(!ok(item,now+DAY));
 for(const field of ['id','task','title','prompt'])assert.ok(!ok({...item,[field]:item[field]+'x'},now));
 assert.equal(editorialItem('service-catalog-post-2027-02-29'),null);
 const candidate={job:{...item,task_id:item.task},serviceCatalogFollowthrough:'f'.repeat(64),artifact_type:'svg'};
 const args=['a8c81b20-2dd6-4cf6-a839-881339d22901',1,{approved_at:1}];
 guard(candidate,...args);
 assert.throws(()=>guard({...candidate,artifact_type:'html'},...args));
});

test('the existing exhausted seven-day production backlog opens 23 new distinct campaign issues',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec('CREATE TABLE hud_cloud_workforce_jobs(id PRIMARY KEY,task_id UNIQUE,title);CREATE TABLE hud_project_assignment_links(job_id,project_id)');
 const at=Date.UTC(2026,11,30,2,33);
 const next=()=>nextCatalogAssignment({prepare:sql=>({bind:(...args)=>({all:()=>({results:db.prepare(sql).all(...args)})})})},at);
 const save=item=>db.prepare('INSERT INTO hud_cloud_workforce_jobs VALUES(?,?,?)').run(item.id,item.task,item.title);
 for(const item of [...catalogAssignments,...catalogBusinessAssignments,...campaignRoleOpportunities(),...campaignOpportunities()])save(item);
 for(let day=1;day<=7;day++){
  const date=new Date(at+day*DAY).toISOString().slice(0,10);
  save(editorialItem('service-catalog-post-'+date));
 }
 const ids=new Set(),prompts=new Set();
 for(let i=0;i<23;i++){
  const item=await next();
  assert.ok(item,'additional campaign opportunity exists');
  assert.ok(!ids.has(item.id)&&!prompts.has(item.prompt));
  if(i===0)assert.equal(item.task,'service-catalog-post-2027-01-07');
  ids.add(item.id);prompts.add(item.prompt);save(item);
 }
 assert.equal(await next(),null,'no duplicate or out-of-window jobs');
 db.close();
});

test('new editorial selection pauses when recent editorial reviews are mostly unaccepted',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE hud_cloud_workforce_jobs(id PRIMARY KEY,task_id UNIQUE,title,employee,kind,state,error_code,finished_at);
 CREATE TABLE hud_project_assignment_links(job_id,project_id);
 CREATE TABLE hud_supervisor_reviews(reviewer_id PRIMARY KEY,parent_job_id UNIQUE);`);
 const at=Date.UTC(2026,11,30,2,33);
 const next=()=>nextCatalogAssignment({prepare:sql=>({bind:(...args)=>({all:()=>({results:db.prepare(sql).all(...args)}),first:()=>db.prepare(sql).get(...args)??null})})},at);
 const save=item=>db.prepare('INSERT INTO hud_cloud_workforce_jobs(id,task_id,title) VALUES(?,?,?)').run(item.id,item.task,item.title);
 for(const item of [...catalogAssignments,...catalogBusinessAssignments,...campaignRoleOpportunities(),...campaignOpportunities()])save(item);
 for(let i=0;i<5;i++){
  const parent='gc-native-python-'+String(i).padStart(32,'0'),review='wr-'+parent;
  db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,title,employee,kind,state,error_code,finished_at) VALUES(?,?,?,'Saul','plan','needs_review',NULL,?)").run(parent,'service-catalog-post-2026-12-2'+i,'editorial '+i,at-1000);
  db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,title,employee,kind,state,error_code,finished_at) VALUES(?,?,?,'Walter','checklist','needs_review',?,?)").run(review,parent,'review '+i,i===0?'walter_accepted':'walter_escalated',at-500);
  db.prepare('INSERT INTO hud_supervisor_reviews VALUES(?,?)').run(review,parent);
 }
 const item=await next();
 assert.equal(item,null,'low editorial acceptance skips new editorial identities without rewriting queued briefs');
 db.close();
});
