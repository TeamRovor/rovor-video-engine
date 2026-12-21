import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {compileScheduledShift,composeScheduledShift} from '../integrations/ghost-cloud/compose-scheduled-shift.mjs';

const sourceDir=new URL('../integrations/ghost-cloud/',import.meta.url);
const shiftSource=fs.readFileSync(new URL('scheduled-shift.mjs',sourceDir),'utf8');
const feedSource=fs.readFileSync(new URL('approved-feed.mjs',sourceDir),'utf8');
const schema=fs.readFileSync(new URL('scheduled-shift.sql',sourceDir),'utf8');
const TAIL="export default {fetch:(request,env)=>__operations.fetch(request,env),scheduled(event,env,ctx){if(env.GHOST_CRON_OPT_IN==='owner-approved-ghost-cron-v1')return __cloud.worker.scheduled(event,env,ctx);}};";
const v2='// ROVOR_CLOUD_OPERATIONS_V1 testfixture\n'+
  "const __cloud = (() => { return {tick:async()=>({enabled:true,dispatched:0}),worker:{scheduled:()=>{throw Error('old_tick_called')}}};})();\n"+
  "const __operations = (() => {return {replenish:async()=>({queued:0,duplicates:0}),installApprovedFeeder:()=>{},installHostedShiftRunner:()=>{},fetch:async()=>new Response('<html><body>Original ROVOR HUD</body></html>',{headers:{'Content-Type':'text/html'}})};})();\n"+
  TAIL+'\n';
function mock() {
  const db=new DatabaseSync(':memory:');db.exec(schema);
  db.exec('CREATE TABLE ghost_cloud_control(id INTEGER PRIMARY KEY,enabled INTEGER NOT NULL)');
  db.exec('CREATE TABLE ghost_cloud_jobs(id TEXT PRIMARY KEY);CREATE TABLE ghost_cloud_attempts(job_id TEXT NOT NULL UNIQUE)');
  db.exec('INSERT INTO ghost_cloud_control(id,enabled) VALUES(1,1)');
  return {db,env:{GHOST_CRON_OPT_IN:'owner-approved-ghost-cron-v1',DB:{
    prepare(query){
      const statement=db.prepare(query);
      return {first:async()=>statement.get(),bind(...args){return{
        run:async()=>({meta:{changes:statement.run(...args).changes}}),
        first:async()=>statement.get(...args),
        all:async()=>({results:statement.all(...args)})
      }}};
    }
  }}};
}
async function worker() {
  const compiled=compileScheduledShift(v2,shiftSource);
  const imported=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'));
  return {compiled,handler:imported.default};
}
function req(path,{identity='owner',method='GET'}={}) {
  return new Request('https://private.chatgpt.site'+path,{method,headers:identity?{'oai-authenticated-user-id':identity}:{}});
}
function existing(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rovor-site-shift-'));
  t.after(()=>fs.rmSync(dir,{force:true,recursive:true}));
  fs.mkdirSync(path.join(dir,'worker'),{recursive:true});
  fs.mkdirSync(path.join(dir,'dist/server'),{recursive:true});
  fs.mkdirSync(path.join(dir,'.openai'),{recursive:true});
  fs.mkdirSync(path.join(dir,'drizzle/meta'),{recursive:true});
  fs.writeFileSync(path.join(dir,'.openai/hosting.json'),JSON.stringify({project_id:'appgprj_6add1e2cc8c08191839344b34d7dbf50',d1:'DB'}));
  fs.writeFileSync(path.join(dir,'worker/index.js'),v2);
  fs.writeFileSync(path.join(dir,'dist/server/index.js'),v2);
  const entries=[{idx:0,version:'6',tag:'0000_hud_telemetry',breakpoints:true},{idx:1,version:'6',tag:'0001_cloud_operations',breakpoints:true}];
  for(const e of entries)fs.writeFileSync(path.join(dir,'drizzle',e.tag+'.sql'),'CREATE TABLE x'+e.idx+'(id TEXT);');
  fs.writeFileSync(path.join(dir,'drizzle/meta/_journal.json'),JSON.stringify({version:'7',dialect:'sqlite',entries}));
  return dir;
}
test('compiler uses one exact v2 suffix, retains original HUD and no duplicate entrypoint',()=>{
  const compiled=compileScheduledShift(v2,shiftSource);
  assert.equal(compiled.slice(0,v2.indexOf(TAIL)),v2.slice(0,v2.indexOf(TAIL)));
  assert.match(compiled,/ROVOR_CLOUD_SCHEDULED_SHIFT_V1 [a-f0-9]{64}/);
  assert.match(compiled,/no_private_approved_packets/);
  assert.match(compiled,/no_current_approved_packet/);
  assert.match(compiled,/approved_packets_already_attempted/);
  assert.equal((compiled.match(/export default/g)||[]).length,1);
  assert.match(compiled,/__operations\.replenish/);assert.match(compiled,/__cloud\.tick/);
  assert.match(compiled,/__operations\.refreshCatalogs\(env\)/,'catalog refresh stays inside opted-in Site schedule');
  assert.match(compiled,/rovor_catalog_refresh_failed/,'failed D1/catalog checks are observable in private Site logs');
  assert.match(compiled,/checked:check\.checked,persisted:check\.persisted/,'logged refresh counts are based on persisted checks');
  assert.doesNotMatch(compiled,/refreshCatalogs\(env\)\.catch\(\(\)=>null\)/,'do not silently swallow monitoring failures');
  assert.throws(()=>compileScheduledShift(compiled,shiftSource),/unexpected_existing_site_bundle/);
});
test('compiler refuses wrong Site or unexpected module shape',()=>{
  assert.throws(()=>compileScheduledShift('export default {}',shiftSource),/unexpected_existing_site_bundle/);
  assert.throws(()=>compileScheduledShift(v2,'export const dangerous = true;'),/unexpected_shift_module/);
});
test('production bundle embeds pinned approved feed without dynamic module imports',()=>{
  const compiled=compileScheduledShift(v2,shiftSource,feedSource);
  assert.match(compiled,/const __feed = \(\(\) => \{/);
  assert.match(compiled,/GHOST_FEED_COMMIT/);
  assert.match(compiled,/replenishApprovedJobs/);
  assert.match(compiled,/__operations\.installApprovedFeeder\(__feed\)/);
  assert.match(compiled,/__operations\.installHostedShiftRunner/);
  assert.match(compiled,/__shift\.runScheduledShift\(env/);
  assert.doesNotMatch(compiled,/import\s*\(/);
  assert.doesNotMatch(compiled,/^import\s/m);
  assert.throws(()=>compileScheduledShift(v2,shiftSource,'export const hostile=1;'),/unexpected_approved_feed_source/);
});
test('canonical feed branch uses approved task allowlist instead of exhausted static packets',async()=>{
  const dangerous=v2.replace('replenish:async()=>({queued:0,duplicates:0})', "replenish:async()=>{throw Error('legacy_feed_called')}");
  const compiled=compileScheduledShift(dangerous,shiftSource,feedSource);
  const imported=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'));
  const s=mock(),promises=[];
  s.env.GHOST_FEED_COMMIT='a'.repeat(40);
  s.env.GHOST_APPROVED_TASKS='[]';
  imported.default.scheduled({},s.env,{waitUntil:p=>promises.push(p)});
  await Promise.all(promises);
  const result=await (await imported.default.fetch(req('/api/ghost/shifts'),s.env)).json();
  assert.equal(result.runs.length,1);
  assert.equal(result.runs[0].status,'idle','empty approved feed is safe and does not call legacy fixed packets');
  assert.equal(result.runs[0].dispatched,0);
  assert.equal(result.runs[0].reason,'no_private_approved_packets');
});
test('canonical feed misconfiguration fails closed instead of falling back to old packet intake',async()=>{
  const compiled=compileScheduledShift(v2,shiftSource,feedSource);
  const imported=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'));
  const s=mock(),promises=[];
  s.env.GHOST_FEED_COMMIT='a'.repeat(40);
  // Empty/missing approvals intentionally yield an idle shift. Malformed explicit
  // approval configuration must instead fail closed without legacy fallback.
  s.env.GHOST_APPROVED_TASKS='{invalid-json';
  imported.default.scheduled({},s.env,{waitUntil:p=>promises.push(p)});
  await Promise.all(promises);
  const result=await (await imported.default.fetch(req('/api/ghost/shifts'),s.env)).json();
  assert.equal(result.runs[0].status,'failed');
  assert.equal(result.runs[0].reason,'shift_operation_failed');
  assert.equal(result.runs[0].dispatched,0);
});
test('actual self-contained bundle exposes read-only identity-gated D1 schedule receipts',async()=>{
  const s=mock(),{handler}=await worker();
  assert.equal((await handler.fetch(req('/api/ghost/shifts',{identity:null}),s.env)).status,401);
  assert.equal((await handler.fetch(req('/api/ghost/shifts',{method:'POST'}),s.env)).status,405);
  let response=await handler.fetch(req('/api/ghost/shifts'),s.env);
  assert.equal(response.status,200);assert.deepEqual((await response.json()).runs,[]);
  const body=await handler.fetch(req('/'),s.env),html=await body.text();
  assert.equal(body.status,200);assert.match(html,/Original ROVOR HUD/);
  assert.match(html,/rovor-cloud-schedule-state/);
  assert.match(html,/CLOUD SCHEDULE OFFLINE/);assert.doesNotMatch(html,/private customer/i);
});
test('existing schedule hook now runs replenishment then one tick, not old tick',async()=>{
  const s=mock(),{handler}=await worker(),promises=[];
  handler.scheduled({},s.env,{waitUntil:p=>promises.push(p)});
  assert.equal(promises.length,1);
  await Promise.all(promises);
  const result=await (await handler.fetch(req('/api/ghost/shifts'),s.env)).json();
  assert.equal(result.runs.length,1);assert.equal(result.runs[0].status,'idle');
  assert.equal(result.runs[0].dispatched,0);
});
test('without opt-in the cloud schedule has no DB writes and no waitUntil',async()=>{
  const s=mock(),{handler}=await worker(),promises=[];
  delete s.env.GHOST_CRON_OPT_IN;
  handler.scheduled({},s.env,{waitUntil:p=>promises.push(p)});
  assert.equal(promises.length,0);
  assert.equal(s.db.prepare('SELECT count(*) n FROM ghost_cloud_shift_runs').get().n,0);
});
test('failed migration state is reported as unavailable, never healthy',async()=>{
  const s=mock(),{handler}=await worker();
  s.db.exec('DROP TABLE ghost_cloud_shift_runs');
  const response=await handler.fetch(req('/api/ghost/shifts'),s.env);
  assert.equal(response.status,503);assert.deepEqual(await response.json(),{error:'shift_ledger_unavailable'});
});
test('one-bundle composer dry-run leaves original staged v2 untouched',t=>{
  const dir=existing(t);
  const r=composeScheduledShift(dir);
  assert.equal(r.prepared,false);assert.equal(r.deployment_performed,false);
  assert.equal(r.cron_trigger_registered,false);assert.equal(r.models_enabled,false);
  assert.equal(fs.readFileSync(path.join(dir,'worker/index.js'),'utf8'),v2);
  assert.equal(fs.existsSync(path.join(dir,'drizzle/0002_cloud_review_one_decision.sql')),false);
  assert.equal(fs.existsSync(path.join(dir,'drizzle/0003_cloud_scheduled_shift.sql')),false);
  assert.deepEqual(r.migrations,['0002_cloud_review_one_decision.sql','0003_cloud_scheduled_shift.sql']);
  assert.equal(r.duplicate_review_preflight_required,true);
});
test('composer accepts existing private Site object-form D1 binding and still rejects wrong binding',t=>{
 const dir=existing(t),manifestPath=path.join(dir,'.openai/hosting.json');
 const original=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
 fs.writeFileSync(manifestPath,JSON.stringify({...original,d1:{binding:'DB'}}));
 const dry=composeScheduledShift(dir);
 assert.equal(dry.prepared,false);
 assert.equal(dry.project_id,original.project_id);
 const staged=composeScheduledShift(dir,{apply:true});
 assert.equal(staged.prepared,true);
 assert.equal(staged.deployment_performed,false);
 assert.equal(fs.readFileSync(manifestPath,'utf8'),JSON.stringify({...original,d1:{binding:'DB'}}));
 const wrong=existing(t),wrongPath=path.join(wrong,'.openai/hosting.json');
 fs.writeFileSync(wrongPath,JSON.stringify({...original,d1:{binding:'UNRELATED'}}));
 assert.throws(()=>composeScheduledShift(wrong),/wrong_site_or_database/);
});

test('composer appends review UNIQUE index before scheduler in the existing Site journal',t=>{
  const dir=existing(t);
  const r=composeScheduledShift(dir,{apply:true});
  assert.equal(r.prepared,true);assert.equal(r.migration,'0003_cloud_scheduled_shift.sql');
  assert.equal(r.review_migration,'0002_cloud_review_one_decision.sql');
  const out=fs.readFileSync(path.join(dir,'worker/index.js'),'utf8');
  assert.match(out,/ROVOR_CLOUD_SCHEDULED_SHIFT_V1/);
  assert.match(out,/const __feed = \(\(\) => \{/);
  assert.match(out,/GHOST_FEED_COMMIT/);
  assert.equal(out,fs.readFileSync(path.join(dir,'dist/server/index.js'),'utf8'));
  const manifest=JSON.parse(fs.readFileSync(path.join(dir,'.openai/hosting.json'),'utf8'));
  assert.equal(manifest.project_id,'appgprj_6add1e2cc8c08191839344b34d7dbf50');
  const journal=JSON.parse(fs.readFileSync(path.join(dir,'drizzle/meta/_journal.json'),'utf8'));
  assert.equal(journal.entries.length,4);
  assert.equal(journal.entries[2].tag,'0002_cloud_review_one_decision');
  assert.equal(journal.entries[3].tag,'0003_cloud_scheduled_shift');
  const reviewSql=fs.readFileSync(path.join(dir,'drizzle/0002_cloud_review_one_decision.sql'),'utf8');
  assert.match(reviewSql,/CREATE UNIQUE INDEX IF NOT EXISTS ghost_cloud_reviews_one_decision_per_attempt/);
  assert.match(reviewSql,/ON ghost_cloud_reviews\(attempt_id\)/);
  assert.match(fs.readFileSync(path.join(dir,'drizzle/0003_cloud_scheduled_shift.sql'),'utf8'),/statement-breakpoint/);
  assert.throws(()=>composeScheduledShift(dir,{apply:true}),/unexpected_existing_site_bundle/);
});
test('staged review migration enforces exactly one decision and stops on corrupt duplicates',t=>{
  const dir=existing(t);composeScheduledShift(dir,{apply:true});
  const sql=fs.readFileSync(path.join(dir,'drizzle/0002_cloud_review_one_decision.sql'),'utf8').replaceAll('--> statement-breakpoint','');
  const seed=db=>db.exec('CREATE TABLE ghost_cloud_attempts(id TEXT PRIMARY KEY);CREATE TABLE ghost_cloud_reviews(id TEXT PRIMARY KEY,attempt_id TEXT NOT NULL REFERENCES ghost_cloud_attempts(id),verdict TEXT NOT NULL)');
  const healthy=new DatabaseSync(':memory:');
  try{
    seed(healthy);healthy.exec("INSERT INTO ghost_cloud_attempts VALUES('a');INSERT INTO ghost_cloud_reviews VALUES('review-a','a','passed')");
    healthy.exec(sql);
    assert.throws(()=>healthy.exec("INSERT INTO ghost_cloud_reviews VALUES('review-b','a','failed')"),/UNIQUE constraint failed/);
    assert.equal(healthy.prepare('SELECT COUNT(*) n FROM ghost_cloud_reviews').get().n,1);
  }finally{healthy.close();}
  const corrupted=new DatabaseSync(':memory:');
  try{
    seed(corrupted);corrupted.exec("INSERT INTO ghost_cloud_attempts VALUES('a');INSERT INTO ghost_cloud_reviews VALUES('review-a','a','passed');INSERT INTO ghost_cloud_reviews VALUES('review-b','a','failed')");
    assert.throws(()=>corrupted.exec(sql),/UNIQUE constraint failed/);
    assert.equal(corrupted.prepare('SELECT COUNT(*) n FROM ghost_cloud_reviews').get().n,2);
  }finally{corrupted.close();}
});
test('existing journaled owner review index is not restaged or reordered',t=>{
  const dir=existing(t),jpath=path.join(dir,'drizzle/meta/_journal.json');
  const journal=JSON.parse(fs.readFileSync(jpath,'utf8'));
  const tag='0002_owner_review_one_decision';
  const reviewed=fs.readFileSync(new URL('migrations/owner-review-one-decision.sql',sourceDir),'utf8').replace(/;[ \t]*\n/g,';\n--> statement-breakpoint\n');
  fs.writeFileSync(path.join(dir,'drizzle',tag+'.sql'),reviewed);
  journal.entries.push({idx:2,version:'6',tag,breakpoints:true});
  fs.writeFileSync(jpath,JSON.stringify(journal));
  const r=composeScheduledShift(dir,{apply:true});
  assert.equal(r.review_migration,'already_journaled');
  assert.deepEqual(r.migrations,['0003_cloud_scheduled_shift.sql']);
  assert.equal(fs.existsSync(path.join(dir,'drizzle/0002_cloud_review_one_decision.sql')),false);
  assert.equal(JSON.parse(fs.readFileSync(jpath)).entries.length,4);
});
test('journaled review index must exactly match approved SQL before scheduler staging',t=>{
  const dir=existing(t),jpath=path.join(dir,'drizzle/meta/_journal.json');
  const journal=JSON.parse(fs.readFileSync(jpath,'utf8'));
  const tag='0002_owner_review_one_decision';
  const location=path.join(dir,'drizzle',tag+'.sql');
  fs.writeFileSync(location,'CREATE INDEX unrelated ON ghost_cloud_reviews(attempt_id);');
  journal.entries.push({idx:2,version:'6',tag,breakpoints:true});
  fs.writeFileSync(jpath,JSON.stringify(journal));
  assert.throws(()=>composeScheduledShift(dir,{apply:true}),/journaled_review_index_mismatch/);
  assert.equal(fs.readFileSync(path.join(dir,'worker/index.js'),'utf8'),v2);
  assert.equal(fs.existsSync(path.join(dir,'drizzle/0003_cloud_scheduled_shift.sql')),false);
});
test('mismatched existing dist bundle fails without modifying staged v2',t=>{
  const dir=existing(t);
  fs.writeFileSync(path.join(dir,'dist/server/index.js'),'Unreviewed');
  assert.throws(()=>composeScheduledShift(dir,{apply:true}),/site_bundle_mismatch/);
  assert.equal(fs.readFileSync(path.join(dir,'worker/index.js'),'utf8'),v2);
});
test('symlink redirection of migration folder is rejected without modifying original',t=>{
  const dir=existing(t),outside=fs.mkdtempSync(path.join(os.tmpdir(),'rovor-shift-outside-'));
  t.after(()=>fs.rmSync(outside,{force:true,recursive:true}));
  fs.renameSync(path.join(dir,'drizzle'),path.join(dir,'old-drizzle'));
  fs.symlinkSync(outside,path.join(dir,'drizzle'));
  assert.throws(()=>composeScheduledShift(dir,{apply:true}),/redirected_site/);
  assert.equal(fs.readdirSync(outside).length,0);
});

test('composer refuses a canonical feeder when original Site service lacks the registration hook',()=>{
 const old=v2.replace('installApprovedFeeder:()=>{},','');
 assert.throws(()=>compileScheduledShift(old,shiftSource,feedSource),/canonical_service_feeder_unavailable/);
});

test('composer fails closed without a hosted D1 shift registration hook',()=>{
 const unmounted=v2.replace('installHostedShiftRunner:()=>{},','');
 assert.throws(()=>compileScheduledShift(unmounted,shiftSource,feedSource),
  /hosted_shift_ledger_registration_unavailable/);
});

test('hosted service requests persist real scheduled-shift receipts in existing D1',async()=>{
 const replaceTarget="installHostedShiftRunner:()=>{},fetch:async()=>new Response('<html><body>Original ROVOR HUD</body></html>',{headers:{'Content-Type':'text/html'}})";
 assert.ok(v2.includes(replaceTarget));
 const fakeService="installHostedShiftRunner(run){this.hostedRunner=run;},async fetch(req,env){"+
  "if(new URL(req.url).pathname==='/api/ghost/service')return Response.json(await this.hostedRunner(env));"+
  "return new Response('<html><body>Original ROVOR HUD</body></html>',{headers:{'Content-Type':'text/html'}});}";
 const compiled=compileScheduledShift(v2.replace(replaceTarget,fakeService),shiftSource,feedSource);
 const imported=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'));
 const s=mock();
 const reply=await imported.default.fetch(req('/api/ghost/service',{method:'POST'}),s.env);
 assert.equal(reply.status,200);
 const data=await reply.json();
 assert.equal(data.result.enabled,true);
 assert.equal(data.result.dispatched,0);
 assert.equal(data.intake.queued,0);
 assert.equal(data.shift.status,'idle');
 assert.equal(data.shift.reason,'no_unattempted_jobs');
 const report=await (await imported.default.fetch(req('/api/ghost/shifts'),s.env)).json();
 assert.equal(report.runs.length,1);
 assert.equal(report.runs[0].id,data.shift.id);
 assert.equal(report.runs[0].status,'idle');
 assert.equal(report.runs[0].reason,'no_unattempted_jobs');
 assert.equal(s.db.prepare('SELECT count(*) n FROM ghost_cloud_shift_runs').get().n,1);
});


test('dangling planned migration links are rejected before any scheduled staging write',t=>{
  for(const tag of ['0002_cloud_review_one_decision','0003_cloud_scheduled_shift']){
    const dir=existing(t),journal=path.join(dir,'drizzle/meta/_journal.json');
    const before=fs.readFileSync(journal,'utf8');
    const target=path.join(dir,'outside-missing-'+tag+'.sql');
    const link=path.join(dir,'drizzle',tag+'.sql');
    fs.symlinkSync(target,link);
    assert.throws(()=>composeScheduledShift(dir),/redirected_site/);
    assert.throws(()=>composeScheduledShift(dir,{apply:true}),/redirected_site/);
    assert.equal(fs.readFileSync(journal,'utf8'),before);
    assert.equal(fs.readFileSync(path.join(dir,'worker/index.js'),'utf8'),v2);
    assert.equal(fs.readFileSync(path.join(dir,'dist/server/index.js'),'utf8'),v2);
    assert.equal(fs.readlinkSync(link),target);
    assert.equal(fs.existsSync(target),false);
    const other=tag.startsWith('0002')?'0003_cloud_scheduled_shift':'0002_cloud_review_one_decision';
    assert.equal(fs.existsSync(path.join(dir,'drizzle',other+'.sql')),false);
  }
});
