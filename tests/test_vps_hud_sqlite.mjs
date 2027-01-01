import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openHudDatabase} from '../integrations/hud-cloud/vps-runtime/sqlite-d1.mjs';
const schema=readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8');
function fixture(t){const dir=mkdtempSync(join(tmpdir(),'hud-authority-'));const file=join(dir,'hud.sqlite');const db=openHudDatabase(file,{initialize:true});db.exec(schema);t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});return {db,file};}
test('production-shaped schema starts STOP closed, with D1-compatible first/all',async t=>{
 const {db}=fixture(t);assert.equal(await db.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').first('enabled'),0);
 assert.equal(await db.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=?').bind(8).first(),null);
 const list=await db.prepare('SELECT enabled FROM hud_cloud_workforce_control').all();assert.equal(list.success,true);assert.equal(list.results.length,1);
});
test('independent statements yield so a concurrent callback can run before a query burst finishes',async t=>{
 const {db}=fixture(t);db.exec('CREATE TABLE burst (id INTEGER PRIMARY KEY, n INTEGER);');
 let yielded=false,finished=false;
 const marker=new Promise(resolve=>setImmediate(()=>{yielded=!finished;resolve();}));
 for(let i=0;i<40;i++)await db.prepare('INSERT INTO burst(n) VALUES (?)').bind(i).run();
 finished=true;await marker;
 assert.equal(yielded,true);
 assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM burst').first('n'),40);
});
test('batch preserves atomic changes() lease predicates and rolls back on failure',async t=>{
 const {db}=fixture(t);db.exec('CREATE TABLE lease (id INTEGER PRIMARY KEY, state TEXT); INSERT INTO lease VALUES (1,\'queued\'); CREATE TABLE receipt (id INTEGER PRIMARY KEY REFERENCES lease(id));');
 const writes=()=>[db.prepare("UPDATE lease SET state='running' WHERE id=1 AND state='queued'"),db.prepare('INSERT INTO receipt SELECT id FROM lease WHERE changes()=1 AND id=1')];
 const first=await db.batch(writes());assert.deepEqual(first.map(x=>x.meta.changes),[1,1]);
 const duplicate=await db.batch(writes());assert.deepEqual(duplicate.map(x=>x.meta.changes),[0,0]);
 await assert.rejects(db.batch([db.prepare("UPDATE lease SET state='failed' WHERE id=1"),db.prepare('INSERT INTO receipt VALUES (2)')]));
 assert.equal(await db.prepare('SELECT state FROM lease WHERE id=1').first('state'),'running');
 assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM receipt').first('n'),1);
});
test('missing or uninitialized database fails closed; exact bytes survive reopen',async t=>{
 const {db,file}=fixture(t);assert.throws(()=>openHudDatabase(file+'.missing'),/hud_database_missing/);
 db.exec('CREATE TABLE local_blobs (id INTEGER PRIMARY KEY, data BLOB)');const bytes=Uint8Array.from([0,2,255]);await db.prepare('INSERT INTO local_blobs VALUES (?,?)').bind(1,bytes).run();
 const reopened=openHudDatabase(file);try{assert.deepEqual(await reopened.prepare('SELECT data FROM local_blobs WHERE id=1').first('data'),bytes);assert.equal(await reopened.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').first('enabled'),0);}finally{reopened.close();}
});

test('protected schema update grants existing public artifact capability to creative employees without losing receipts',async t=>{
 const {DatabaseSync}=await import('node:sqlite');
 const {schemaUpdate}=await import('../integrations/hud-cloud/vps-runtime/release-tools.mjs');
 const dir=mkdtempSync(join(tmpdir(),'hud-creative-roles-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=join(dir,'hud.sqlite'),path=new URL('../integrations/hud-cloud/schema.sql',import.meta.url);
 const old=schema.replace(/CREATE TABLE IF NOT EXISTS hud_native_python_requests \([\s\S]*?\n\);/,m=>m.replace(",'Jane','Jesse','Gale'",""));
 let db=new DatabaseSync(file);db.exec(old);db.exec('PRAGMA foreign_keys=ON');
 const id='a'.repeat(32),job='gc-native-python-'+id,source='b'.repeat(40);
 const insertJob=(j,e)=>db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state) VALUES(?,?,?,'plan','Creative resource','Public copy',?,'v2',1,'queued')").run(j,j,e,source);
 const insertRequest=(i,j,e)=>db.prepare("INSERT INTO hud_native_python_requests(id,job_id,artifact_type,employee,created_at,series_approved_at,expires_at) VALUES(?,?,'csv',?,1,1,999)").run(i,j,e);
 insertJob(job,'Gus');insertRequest(id,job,'Gus');
 db.prepare("INSERT INTO hud_native_python_claim_diagnostics VALUES(?,'candidate','database_busy',1)").run(id);
 db.prepare("INSERT INTO hud_native_python_attempts(id,code_sha256,lease_sha256,image,state,authorized_at,expires_at,finished_at,bytes,artifact_sha256,content_b64) VALUES(?,?,?,'image','complete',1,999,2,3,?,'YWJj')").run(id,'c'.repeat(64),'d'.repeat(64),'e'.repeat(64));
 insertJob('gc-native-python-'+'b'.repeat(32),'Jane');
 assert.throws(()=>insertRequest('b'.repeat(32),'gc-native-python-'+'b'.repeat(32),'Jane'));
 const expected=db.prepare('SELECT * FROM hud_native_python_attempts').all();db.close();
 schemaUpdate(file,path);schemaUpdate(file,path);
 db=new DatabaseSync(file);db.exec('PRAGMA foreign_keys=ON');
 assert.deepEqual(db.prepare('SELECT * FROM hud_native_python_attempts').all(),expected);
 assert.equal(db.prepare('SELECT code FROM hud_native_python_claim_diagnostics WHERE id=?').get(id).code,'database_busy');
 for(const [c,e] of [['b','Jane'],['c','Jesse'],['d','Gale']]){
  const i=c.repeat(32),j='gc-native-python-'+i;if(c!=='b')insertJob(j,e);insertRequest(i,j,e);
  assert.equal(db.prepare('SELECT employee FROM hud_native_python_requests WHERE id=?').get(i).employee,e);
 }
 assert.equal(db.prepare('PRAGMA foreign_key_check').get(),undefined);db.close();
});

test('protected migration keeps both old SVG receipts and counts new deterministic recovery leases during deployment',async t=>{
 const {DatabaseSync}=await import('node:sqlite'),{schemaUpdate,activeCount}=await import('../integrations/hud-cloud/vps-runtime/release-tools.mjs');
 const dir=mkdtempSync(join(tmpdir(),'hud-hatch-schema-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=join(dir,'hud.sqlite'),path=new URL('../integrations/hud-cloud/schema.sql',import.meta.url);
 const start=schema.indexOf('-- One distinct deterministic static hatch recovery'),end=schema.indexOf('-- Repair capability is independently attested',start);
 assert(start>0&&end>start);
 const oldView="CREATE VIEW IF NOT EXISTS hud_native_python_effective_attempts AS SELECT a.id,a.id AS runner_id,0 AS corrected,NULL AS prior_code_sha256,a.code_sha256,a.lease_sha256,a.image,a.state,a.authorized_at,a.expires_at,a.finished_at,a.bytes,a.artifact_sha256,a.content_b64,a.error_code FROM hud_native_python_attempts a WHERE NOT EXISTS(SELECT 1 FROM hud_native_python_corrections c WHERE c.id=a.id) UNION ALL SELECT c.id,c.runner_id,1,c.prior_code_sha256,c.code_sha256,c.lease_sha256,c.image,c.state,c.authorized_at,c.expires_at,c.finished_at,c.bytes,c.artifact_sha256,c.content_b64,c.error_code FROM hud_native_python_corrections c;\n";
 let db=new DatabaseSync(file);db.exec(schema.slice(0,start)+oldView+schema.slice(end));db.exec('PRAGMA foreign_keys=ON');
 const id='a'.repeat(32),job='gc-native-python-'+id,original='b'.repeat(64),prior='c'.repeat(64),next='d'.repeat(64);
 db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state) VALUES(?,?,'Saul','plan','Creative study','Public brief',?,'v2',1,'needs_review')").run(job,job,'a'.repeat(40));
 db.prepare("INSERT INTO hud_native_python_requests(id,job_id,artifact_type,employee,created_at,series_approved_at,expires_at) VALUES(?,?,'svg','Saul',1,1,99999)").run(id,job);
 db.prepare("INSERT INTO hud_native_python_attempts(id,code_sha256,lease_sha256,image,state,authorized_at,expires_at,finished_at,error_code) VALUES(?,?,?,'image','failed',1,999,2,'sandbox_artifact_invalid')").run(id,original,'e'.repeat(64));
 db.prepare("INSERT INTO hud_native_python_corrections(id,runner_id,prior_code_sha256,code_sha256,lease_sha256,image,state,authorized_at,expires_at,finished_at,error_code) VALUES(?,?,?,?,?,'image','failed',3,999,4,'sandbox_artifact_invalid')").run(id,'b'.repeat(32),original,prior,'e'.repeat(64));
 const oldAttempt=db.prepare('SELECT * FROM hud_native_python_attempts').get(),oldCorrection=db.prepare('SELECT * FROM hud_native_python_corrections').get();db.close();
 schemaUpdate(file,path);schemaUpdate(file,path);db=new DatabaseSync(file);db.exec('PRAGMA foreign_keys=ON');
 assert.deepEqual(db.prepare('SELECT * FROM hud_native_python_attempts').get(),oldAttempt);assert.deepEqual(db.prepare('SELECT * FROM hud_native_python_corrections').get(),oldCorrection);
 assert.equal(db.prepare('SELECT corrected FROM hud_native_python_effective_attempts').get().corrected,1);
 db.prepare("INSERT INTO hud_native_python_hatch_repairs(id,runner_id,prior_code_sha256,prior_attempt_code_sha256,code_sha256,lease_sha256,image,state,authorized_at,expires_at) VALUES(?,?,?,?,?,?,'image','running',5,999)").run(id,'c'.repeat(32),original,prior,next,'e'.repeat(64));db.close();
 assert.equal(activeCount(file),1,'protected deployment must not interrupt a recovery lease');
 schemaUpdate(file,path);db=new DatabaseSync(file);assert.equal(db.prepare('SELECT corrected FROM hud_native_python_effective_attempts').get().corrected,2);assert.equal(db.prepare('PRAGMA foreign_key_check').get(),undefined);db.close();
});

test('protected deployment waits for an active real commercial lease but not an expired one',async t=>{
 const {DatabaseSync}=await import('node:sqlite'),{activeCount}=await import('../integrations/hud-cloud/vps-runtime/release-tools.mjs');
 const dir=mkdtempSync(join(tmpdir(),'hud-commercial-active-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=join(dir,'hud.sqlite'),db=new DatabaseSync(file);db.exec(schema);
 const now=Date.now();
 db.prepare("INSERT INTO hud_commercial_requests(id,recipe_version,series_approved_at,state,created_at,expires_at) VALUES(?,'rovor-connected-digital-commercial-v1',?,'running',?,?)").run('a'.repeat(32),now,now,now+60000);
 assert.equal(activeCount(file),1);
 db.prepare("UPDATE hud_commercial_requests SET expires_at=? WHERE id=?").run(now-1000,'a'.repeat(32));
 assert.equal(activeCount(file),0);
 db.close();
});

test('protected migration preserves existing independent reviewer recovery receipts and permits only definitive upstream failures',async t=>{
 const {DatabaseSync}=await import('node:sqlite'),{schemaUpdate}=await import('../integrations/hud-cloud/vps-runtime/release-tools.mjs');
 const dir=mkdtempSync(join(tmpdir(),'hud-review-recovery-schema-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=join(dir,'hud.sqlite'),path=new URL('../integrations/hud-cloud/schema.sql',import.meta.url);
 const old=schema.replace("CHECK(prior_error_code IN ('invalid_receipt','chat_upstream_failed'))","CHECK(prior_error_code='invalid_receipt')");
 assert.notEqual(old,schema);
 let db=new DatabaseSync(file);db.exec(old);db.exec('PRAGMA foreign_keys=ON');
 const parent='gc-patch-src-'+'a'.repeat(40),reviewer='wr-'+parent,p2='gc-patch-src-'+'b'.repeat(40),r2='wr-'+p2,hash='c'.repeat(64),lease='d'.repeat(64);
 for(const [id,task,employee] of [[parent,parent,'Mike'],[reviewer,parent,'Walter'],[p2,p2,'Jane'],[r2,p2,'Walter']]){
  db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state) VALUES(?,?,?,'code_review','Public source','Public brief',?,'v2',1,'failed')").run(id,task,employee,'a'.repeat(40));
 }
 const insert=(id,p,reason)=>db.prepare('INSERT INTO hud_source_review_recoveries VALUES(?,?,?,?,?,?,?)').run(id,p,hash,lease,2,reason,3);
 insert(reviewer,parent,'invalid_receipt');
 assert.throws(()=>insert(r2,p2,'chat_upstream_failed'));
 const receipt=db.prepare('SELECT * FROM hud_source_review_recoveries').get();db.close();
 schemaUpdate(file,path);schemaUpdate(file,path);db=new DatabaseSync(file);db.exec('PRAGMA foreign_keys=ON');
 assert.deepEqual(db.prepare('SELECT * FROM hud_source_review_recoveries').get(),receipt);
 assert.throws(()=>insert(r2,p2,'chat_upstream_unavailable'),'uncertain outcomes never qualify');
 insert(r2,p2,'chat_upstream_failed');assert.equal(db.prepare('SELECT prior_error_code FROM hud_source_review_recoveries WHERE reviewer_id=?').get(r2).prior_error_code,'chat_upstream_failed');
 assert.equal(db.prepare('PRAGMA foreign_key_check').get(),undefined);db.close();
});
