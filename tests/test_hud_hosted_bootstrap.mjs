import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {recordHostedContact,hostedPresence} from '../integrations/hud-cloud/hosted-bootstrap.mjs';
import {status} from '../integrations/hud-cloud/approved-workforce.mjs';
import {policyResponse,claimHosted,authorizeHosted,retryHosted,finishHosted,hostedDemand} from '../integrations/hud-cloud/hosted-workforce.mjs';
import {createWorker,readConfig} from '../integrations/hud-cloud/railway-worker.mjs';
import {handle} from '../integrations/hud-cloud/worker.mjs';
const NOW=Date.parse('2026-12-22T08:26Z'),MODEL='google/gemma-4-31b-it:free',connection='fixture-connection',mask='sk-or-v1****1234';
const marker=createHash('sha256').update(mask).digest('hex'),id='fixture-key-id',key='k'.repeat(48);
function setup(){const sqlite=new DatabaseSync(':memory:');sqlite.exec(fs.readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));const DB={prepare(q){const stmt=sqlite.prepare(q);let args=[];const b={bind(...a){args=a;return b;},first:async()=>stmt.get(...args)??null,all:async()=>({results:stmt.all(...args)}),run:async()=>({meta:{changes:stmt.run(...args).changes}})};return b;},async batch(stmts){sqlite.exec('BEGIN');try{const out=[];for(const stmt of stmts)out.push(await stmt.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};return {sqlite,DB,env:{DB,HUD_READER_TOKEN:'r'.repeat(48),HUD_WRITER_TOKEN:'w'.repeat(48)}};}
test('hosted policy contact is throttled, expires separately, and never claims an inference',async()=>{
 const f=setup();
 assert.equal((await hostedPresence(f.DB,NOW)).last_contact_at,null);
 await recordHostedContact(f.DB,NOW);
 await recordHostedContact(f.DB,NOW+10000);
 let h=await hostedPresence(f.DB,NOW+10000);
 assert.equal(h.last_contact_at,NOW);assert.equal(h.contact_fresh,true);
 assert.equal(h.last_route_verified_at,null);assert.equal(h.inference_proven,false);
 assert(!JSON.stringify(h).includes(id));assert(!JSON.stringify(h).includes(marker));
 await recordHostedContact(f.DB,NOW+61000);
 assert.equal((await hostedPresence(f.DB,NOW+61000)).last_contact_at,NOW+61000);
 assert.equal((await hostedPresence(f.DB,NOW+182000)).contact_fresh,false);
 await recordHostedContact(f.DB,NOW+360000);
 const state=(await status(f.DB,NOW+360000,true)).body;
 assert.equal(state.execution_transport,'hosted_omniroute');assert.equal(state.hosted_presence.contact_fresh,true);
 assert.equal(state.hosted_presence.route_proof_fresh,false);assert.equal(state.hosted_presence.inference_proven,false);
 assert.equal(state.enabled,false);assert.equal(state.items.length,0);
 assert.equal((await status(f.DB,NOW+360000,false)).body.hosted_presence,null);
});
test('registered worker runtime samples are exact, bounded, throttled and read back during STOP',async()=>{
 const {makeRuntimeSampler}=await import('../integrations/hud-cloud/hosted-runtime-sample.mjs');
 const {recordHostedRuntime,readHostedRuntime,validHostedRuntime}=await import('../integrations/hud-cloud/hosted-runtime-evidence.mjs');
 const f=setup(),bytes=1048576;let clock=NOW,mono=0,cpu=0;
 const sampleRuntime=makeRuntimeSampler({proc:{memoryUsage:()=>({rss:40*bytes,heapUsed:12*bytes}),uptime:()=>Math.floor(mono/1000),cpuUsage:()=>({user:cpu,system:0})},
  monotonic:()=>mono,cgroupRoot:()=>true,read:path=>path.endsWith('memory.current')?60*bytes:256*bytes});
 const conf=readConfig({ROVOR_SCOPED_WRITER:'1',WORKER_CONSOLE_SECRET:'c'.repeat(64),WORKER_CONSOLE_ORIGIN:'https://fixture.up.railway.app',OMNIROUTE_MANAGEMENT_PASSWORD:'p'.repeat(64),OMNIROUTE_API_KEY:'k'.repeat(48),OMNIROUTE_API_KEY_ID:'fixture-key',ALLOWED_ROUTES:'policy'});
 let logs=[],calls=0,samples=0;
 const worker=createWorker(conf,{clock:()=>clock,log:x=>logs.push(x),sampleRuntime,send:async(url,opt)=>{
  calls++;assert(url.endsWith('/api/hud/hosted-worker/policy'));const body=JSON.parse(opt.body);
  if(body.runtime)samples++;
  return Response.json({enabled:false,stop_open:false,contact_recorded:await recordHostedContact(f.DB,clock),
    runtime_recorded:body.runtime?await recordHostedRuntime(f.DB,body.runtime,clock):false});
 }});
 assert.equal((await worker.runOnce()).state,'stopped_or_disabled');
 let sample=await readHostedRuntime(f.DB,clock);assert.equal(sample.rss_bytes,40*bytes);assert.equal(sample.cpu_millicores,null);
 clock+=10000;mono+=10000;cpu+=100000;
 assert.equal((await worker.runOnce()).state,'stopped_or_disabled');assert.equal(samples,1);
 clock+=50000;mono+=50000;cpu+=1100000;
 assert.equal((await worker.runOnce()).state,'stopped_or_disabled');assert.equal(samples,2);
 sample=await readHostedRuntime(f.DB,clock);assert.equal(sample.cpu_millicores,20);assert.equal(sample.cpu_interval_ms,60000);
 assert.equal(sample.cgroup_memory_bytes,60*bytes);assert.equal(sample.cgroup_limit_bytes,256*bytes);
 assert.equal(logs.filter(x=>x.event==='worker_runtime_receipt_verified').length,2);
 assert.equal((await status(f.DB,clock,true)).body.hosted_runtime.rss_bytes,40*bytes);
 assert.equal((await status(f.DB,clock,false)).body.hosted_runtime,null);
 assert.equal(await readHostedRuntime(f.DB,clock+180001),null);
 assert.equal(validHostedRuntime({...sample,secret:'must not persist'}),null);
 const clean=sampleRuntime();assert.equal(await recordHostedRuntime(f.DB,{...clean,rss_bytes:-1},clock+61000),false);
 assert.equal(await recordHostedRuntime(f.DB,{...clean,cgroup_limit_bytes:0},clock+61000),false);
 assert.equal(await recordHostedRuntime(f.DB,{...clean,extra:'not allowed'},clock+61000),false);
 assert.equal(await recordHostedRuntime(f.DB,clean,clock+1000),false);
 const anon=await handle(new Request('https://rovor-hud-telemetry.rovordigital.workers.dev/api/hud/hosted-worker/policy',{method:'POST',body:JSON.stringify({runtime:clean})}),f.env,clock+61000);
 assert.equal(anon.status,401);
 const generic=await handle(new Request('https://rovor-hud-telemetry.rovordigital.workers.dev/api/hud/hosted-worker/policy',{method:'POST',headers:{Authorization:'Bearer '+f.env.HUD_WRITER_TOKEN},body:JSON.stringify({runtime:clean})}),f.env,clock+61000);
 assert.equal(generic.status,401);
 assert.equal((await readHostedRuntime(f.DB,clock+61000)).observed_at,clock);
 assert.equal(f.sqlite.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').get().enabled,0);
 assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);assert.equal(calls,3);
});

test('idle demand is read-only, wakes for fresh discovery or queued work, reconciles expired leases independently',async()=>{
 const f=setup(),db=f.sqlite;
 f.env.ROVOR_HOSTED_WORKFORCE='1';
 db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 assert.equal((await policyResponse(f.env,NOW)).body.work_demand,'idle');
 db.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority) VALUES('old','issue-1',1,?,'{}',1),('new','issue-2',1,?,'{}',1)").run(NOW-37*3600000,NOW);
 assert.equal(await hostedDemand(f.DB,NOW),'idle');
 db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run('a'.repeat(40),NOW-1000,NOW+3600000);
 assert.equal(await hostedDemand(f.DB,NOW),'pending');
 assert.equal(db.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
 db.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state) VALUES('gc-hint-test','cloud-discovery-issue-2','Hank','research','Public test','Draft',?,'v2',?,'queued')").run('a'.repeat(40),NOW);
 assert.equal(await hostedDemand(f.DB,NOW),'pending');
 db.exec("UPDATE hud_cloud_workforce_jobs SET state='running'");
 db.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run('gc-hint-test','a'.repeat(64),NOW+1000,'openrouter/'+MODEL,'openrouter',MODEL,connection,NOW);
 assert.equal(await hostedDemand(f.DB,NOW),'idle');
 assert.equal(await hostedDemand(f.DB,NOW+1001),'reconcile');
 assert.equal((await claimHosted(f.env,{proofs:[]},NOW+1001)).body.job,null);
 assert.equal(db.prepare('SELECT state FROM hud_cloud_workforce_jobs').get().state,'uncertain');
 assert.equal(await hostedDemand(f.DB,NOW+1001),'idle');
 assert.equal(await hostedDemand(f.DB,NOW+3600001),'reconcile');
 assert.equal((await claimHosted(f.env,{proofs:[]},NOW+3600001)).body.state,'standing_approval_expired');
 assert.equal(db.prepare('SELECT enabled FROM hud_cloud_workforce_control').get().enabled,0);
 assert.equal(await hostedDemand({prepare(){throw Error('unavailable');}},NOW),null);
});


test('static scoped worker skips native traffic when idle and reconciles standing expiry with empty proofs',async()=>{
 const f=setup(),db=f.sqlite;
 f.env.ROVOR_HOSTED_WORKFORCE='1';
 db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const cfg=readConfig({ROVOR_SCOPED_WRITER:'1',WORKER_CONSOLE_SECRET:'c'.repeat(64),WORKER_CONSOLE_ORIGIN:'https://fixture.up.railway.app',OMNIROUTE_MANAGEMENT_PASSWORD:'p'.repeat(64),OMNIROUTE_API_KEY:'k'.repeat(48),OMNIROUTE_API_KEY_ID:'fixture-key',ALLOWED_ROUTES:'policy'});
 const calls=[],worker=createWorker(cfg,{clock:()=>NOW,send:async(url,opt)=>{
  assert(url.includes('/api/hud/hosted-worker/'));
  const op=url.split('/').at(-1),body=JSON.parse(opt.body);calls.push(op);
  if(op==='policy')return Response.json((await policyResponse(f.env,NOW)).body);
  assert.equal(op,'claim');assert.deepEqual(body,{proofs:[]});
  const result=await claimHosted(f.env,body,NOW);return Response.json(result.body,{status:result.status});
 }});
 assert.equal((await worker.runOnce()).state,'idle_no_demand');
 db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run('a'.repeat(40),NOW-10000,NOW-1);
 assert.equal((await worker.runOnce()).state,'standing_approval_expired');
 assert.equal((await worker.runOnce()).state,'stopped_or_disabled');
 assert.deepEqual(calls,['policy','policy','claim','policy']);
});
