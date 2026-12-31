import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {generateKeyPairSync,createHash} from 'node:crypto';
import {archiveTerminalArtifact,terminalArchiveFile,safeArtifactLocation,deferCompletedBlenderArchive} from '../integrations/hud-cloud/terminal-archive.mjs';
import {handle} from '../integrations/hud-cloud/worker.mjs';
import {createSitesHandler} from '../integrations/hud-cloud/sites-adapter.mjs';
import {startPublicTerminalTask,readPublicTerminalTask,listPublicTerminalTasks,validTerminalRun,validTerminalArtifact,maintainPublicTerminalTasks} from '../integrations/hud-cloud/public-terminal.mjs';

const time=Date.parse('2026-12-25T00:00:00.000Z'),repo='TeamRovor/rovor-video-engine',head='a'.repeat(40);
const privateKey=generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs8',format:'pem'});
function fixture(enabled=1){
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 db.prepare('UPDATE hud_cloud_workforce_control SET enabled=? WHERE id=1').run(enabled);
 const DB={prepare(sql){const stmt=db.prepare(sql);let args=[];const handle={bind(...values){args=values;return handle;},
  async first(){return stmt.get(...args)||null;},async all(){return {results:stmt.all(...args)};},async run(){return {meta:{changes:Number(stmt.run(...args).changes)}};}};return handle;},async batch(stmts){db.exec('BEGIN');try{const out=[];for(const stmt of stmts)out.push(await stmt.run());db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}}};
 return {db,env:{DB,ROVOR_GITHUB_PATCH_ENABLED:'true',ROVOR_GITHUB_APP_ID:'123',ROVOR_GITHUB_INSTALLATION_ID:'456',
  ROVOR_GITHUB_APP_PRIVATE_KEY:privateKey}};
}
function run(row,overrides={}){
 return {id:123,run_attempt:1,event:'repository_dispatch',head_branch:'main',path:'.github/workflows/business-ops.yml',display_title:'ROVOR terminal / '+row.operation+' / '+row.id,
  repository:{full_name:repo,private:false},head_repository:{full_name:repo},actor:{login:'rovor-cloud-workforce[bot]'},head_sha:head,
  created_at:new Date(row.created_at).toISOString(),status:'completed',conclusion:'success',...overrides};
}
function artifact(row,overrides={}){
 return {id:432,name:'rovor-terminal-'+row.operation+'-'+row.id,expired:false,size_in_bytes:10000,digest:'sha256:'+'b'.repeat(64),
  expires_at:new Date(time+7*86400000).toISOString(),workflow_run:{id:123,head_branch:'main',head_sha:head},...overrides};
}
function github(s,options={}){
 const calls=[],dispatches=[],permissions=[];
 const send=async (url,req)=>{
  assert.equal(req.redirect,'manual');assert.match(url,/^https:\/\/api\.github\.com\//);calls.push([url,req.method]);
  if(url.endsWith('/app/installations/456/access_tokens')){
   const p=JSON.parse(req.body);permissions.push(p.permissions);
   assert.deepEqual(p.repositories,['rovor-video-engine']);
   if(options.stopOnMint)s.db.prepare('UPDATE hud_cloud_workforce_control SET enabled=0').run();
   return Response.json({token:'t'.repeat(40),expires_at:new Date((s.db.prepare('SELECT MAX(updated_at) AS stamp FROM hud_public_terminal_tasks_v4').get().stamp||time)+3600000).toISOString(),permissions:{...p.permissions,metadata:'read'}},{status:201});
  }
  assert.equal(req.headers.Authorization,'Bearer '+'t'.repeat(40));
  if(url.endsWith('/repos/'+repo))return Response.json({full_name:repo,private:options.privateRepo??false,default_branch:'main',disabled:false,archived:false});
  if(url.endsWith('/dispatches')){
   const p=JSON.parse(req.body);dispatches.push(p);assert.equal(p.event_type,'rovor-public-terminal-v1');
   assert.deepEqual(Object.keys(p.client_payload).sort(),p.client_payload.profile?['operation','profile','request_id']:['operation','request_id']);if(p.client_payload.profile)assert(['product_pedestal','editorial_tunnel','product_composite_handoff','product_motion','product_motion_portrait','character'].includes(p.client_payload.profile));assert.match(p.client_payload.request_id,/^[a-f0-9]{32}$/);
   if(options.uncertain)throw Error('lost network response');
   return new Response(null,{status:204});
  }
  const row=s.db.prepare('SELECT * FROM hud_public_terminal_tasks_v4 ORDER BY created_at DESC LIMIT 1').get();
  if(url.includes('/actions/workflows/business-ops.yml/runs?'))return Response.json({workflow_runs:options.noRun?[]:[run(row,options.run)]});
  if(url.endsWith('/actions/runs/123'))return Response.json(run(row,options.run));
  if(url.includes('/actions/runs/123/artifacts?'))return Response.json({artifacts:options.noArtifact?[]:[artifact(row,options.artifact)]});
  throw Error('unknown path '+url);
 };
 return {send,calls,dispatches,permissions};
}

test('normal fixed recipe dispatch accepts opaque ID only, then verifies exact real artifact metadata',async()=>{
 const s=fixture(),gh=github(s);
 assert.equal((await startPublicTerminalTask(s.env,{operation:'website_starter_kit',prompt:'private'},time,gh.send)).status,400);
 const result=await startPublicTerminalTask(s.env,{operation:'website_starter_kit'},time,gh.send);
 assert.equal(result.status,202);assert.equal(result.body.state,'submitted');assert.equal(result.body.artifact_url,undefined);
 assert.deepEqual(gh.permissions,[{contents:'write'}]);assert.equal(gh.dispatches.length,1);
 assert.equal((await readPublicTerminalTask(s.env,result.body.task_id,time+9999,gh.send)).body.state,'submitted');
 const finished=await readPublicTerminalTask(s.env,result.body.task_id,time+15000,gh.send);
 assert.equal(finished.body.state,'complete');assert.equal(finished.body.artifact_url,'https://github.com/'+repo+'/actions/runs/123/artifacts/432');
 assert.equal(finished.body.source_commit,head);assert.equal(finished.body.artifact_sha256,'b'.repeat(64));
 assert.deepEqual(gh.permissions,[{contents:'write'},{actions:'read'}]);assert.equal(finished.body.inference_used,false);assert.equal(finished.body.external_publication,false);
 assert.equal((await listPublicTerminalTasks(s.env,time+16000)).body.items[0].state,'complete');
 assert.equal((await readPublicTerminalTask(s.env,result.body.task_id,time+8*86400000,gh.send)).body.state,'expired');
});

test('STOP, private repo, and unconfigured scope fail before request dispatch',async()=>{
 for(const options of [{enabled:0},{stopOnMint:true},{privateRepo:true},{noConfig:true}]){
  const s=fixture(options.enabled??1),gh=github(s,options);
  if(options.noConfig)delete s.env.ROVOR_GITHUB_PATCH_ENABLED;
  const result=await startPublicTerminalTask(s.env,{operation:'brand_asset_kit'},time,gh.send);
  assert.notEqual(result.status,202);
  assert.equal(gh.dispatches.length,0);
 }
});

test('atomic reservation prevents duplicates and simultaneous recipes; lost dispatch is never replayed',async()=>{
 const s=fixture(),gh=github(s,{uncertain:true});
 const first=await startPublicTerminalTask(s.env,{operation:'brand_asset_kit'},time,gh.send);
 assert.equal(first.body.state,'uncertain');
 const same=await startPublicTerminalTask(s.env,{operation:'brand_asset_kit'},time+1,gh.send);
 assert.equal(same.body.task_id,first.body.task_id);assert.equal(gh.dispatches.length,1);
 assert.equal((await startPublicTerminalTask(s.env,{operation:'website_starter_kit'},time+2,gh.send)).status,409);
 // Readback may recover an accepted request despite the missing 204 receipt.
 assert.equal((await readPublicTerminalTask(s.env,first.body.task_id,time+15000,gh.send)).body.state,'complete');
});

test('completed run without exact artifact is never reported delivered',async()=>{
 for(const options of [{noArtifact:true},{artifact:{digest:null}},{artifact:{expired:true}},
  {artifact:{workflow_run:{id:999,head_branch:'main',head_sha:head}}},{run:{actor:{login:'other-bot'}}},{run:{run_attempt:2}}]){
  const s=fixture(),gh=github(s,options);
  const first=await startPublicTerminalTask(s.env,{operation:'website_starter_kit'},time,gh.send);
  const checked=await readPublicTerminalTask(s.env,first.body.task_id,time+15000,gh.send);
  assert.notEqual(checked.body.state,'complete');assert.equal(checked.body.artifact_url,undefined);
 }
});

test('STOP does not prevent read-only verification of an already submitted bounded terminal run',async()=>{
 const s=fixture(),gh=github(s);
 const first=await startPublicTerminalTask(s.env,{operation:'brand_asset_kit'},time,gh.send);
 s.db.prepare('UPDATE hud_cloud_workforce_control SET enabled=0').run();
 assert.equal((await readPublicTerminalTask(s.env,first.body.task_id,time+15000,gh.send)).body.state,'complete');
 assert.equal(gh.dispatches.length,1);
 assert.equal((await startPublicTerminalTask(s.env,{operation:'website_starter_kit'},time+16000,gh.send)).status,409);
});

test('terminal native browser route accepts existing access cookie, requires exact Origin and rejects raw bearer and legacy Site',async()=>{
 const s=fixture(),gh=github(s),host='https://rovor-hud-telemetry.rovordigital.workers.dev',path='/api/hud/tools/terminal',reader='r'.repeat(40);
 Object.assign(s.env,{HUD_READER_TOKEN:reader,HUD_WRITER_TOKEN:'w'.repeat(40)});
 const req=(route,method,headers={},body=null,now=time)=>handle(new Request(host+route,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...headers},body:body?JSON.stringify(body):undefined}),s.env,now,gh.send);
 const cookie={'Cookie':'rovor_hud_reader='+reader};
 assert.equal((await req(path,'GET')).status,401);
 assert.equal((await req(path,'GET',{Authorization:'Bearer '+reader})).status,403);
 assert.equal((await req(path,'POST',{...cookie,Origin:'https://foreign.invalid'},{operation:'website_starter_kit'})).status,403);
 assert.equal((await req(path,'POST',{...cookie,Origin:host},{operation:'website_starter_kit',private_text:'never'})).status,400);
 const response=await req(path,'POST',{...cookie,Origin:host},{operation:'website_starter_kit'});
 assert.equal(response.status,202);const submitted=await response.json();
 assert.equal((await req(path,'GET',cookie)).status,200);
 const read=await req(path+'/'+submitted.task_id,'GET',cookie,null,time+15000);assert.equal(read.status,200);assert.equal((await read.json()).state,'complete');
 const legacy=createSitesHandler('');
 const denied=await legacy(new Request('https://legacy.invalid'+path,{headers:{'oai-authenticated-user-id':'authenticated'}}),{});
 assert.equal(denied.status,404);assert.equal(gh.dispatches.length,1);
});

test('autonomous brand, motion and raster packages each run once and reconcile without browser or inference',async()=>{
 const s=fixture(),gh=github(s);
 s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').run(head,time-1000,time+86400000*3);
 await maintainPublicTerminalTasks(s.env,time,gh.send);assert.equal(gh.dispatches.length,0);
 s.db.prepare("INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,updated_at) VALUES(?,1,?,'ROVOR','Business work','','high','draft','[]',?)").run('a8c81b20-2dd6-4cf6-a839-881339d22901','a8c81b20-2dd6-4cf6-a839-881339d22902',time);
 await maintainPublicTerminalTasks(s.env,time,gh.send);assert.equal(gh.dispatches.length,1);
 await maintainPublicTerminalTasks(s.env,time+15000,gh.send);
 assert.equal((await listPublicTerminalTasks(s.env,time+15001)).body.items[0].state,'complete');
 await maintainPublicTerminalTasks(s.env,time+16000,gh.send);assert.equal(gh.dispatches.length,2);
 assert.equal(gh.dispatches[1].client_payload.operation,'brand_motion_clip');
 await maintainPublicTerminalTasks(s.env,time+32000,gh.send);
 assert.equal((await listPublicTerminalTasks(s.env,time+33000)).body.items.filter(x=>x.state==='complete').length,2);
 await maintainPublicTerminalTasks(s.env,time+86400000+1,gh.send);assert.equal(gh.dispatches.length,2); // no durable motion archive yet
 const motion=s.db.prepare("SELECT * FROM hud_public_terminal_tasks_v4 WHERE operation='brand_motion_clip'").get();
 s.db.prepare("INSERT INTO hud_public_terminal_archives_v4 VALUES(?,?,?,?,1,?,'saved',?,?)").run(motion.id,motion.artifact_id,motion.artifact_digest.slice(7),motion.artifact_bytes,time+33000,time+33000,'fixture');
 await maintainPublicTerminalTasks(s.env,time+34000,gh.send);assert.equal(gh.dispatches.length,2); // shared cap
 s.db.prepare('UPDATE hud_cloud_workforce_control SET enabled=0').run();
 await maintainPublicTerminalTasks(s.env,time+86400000+2,gh.send);assert.equal(gh.dispatches.length,2);
 s.db.prepare('UPDATE hud_cloud_workforce_control SET enabled=1').run();
 await maintainPublicTerminalTasks(s.env,time+86400000+3,gh.send);assert.equal(gh.dispatches.length,3);
 assert.equal(gh.dispatches[2].client_payload.operation,'brand_raster_kit');
 await maintainPublicTerminalTasks(s.env,time+86400000+15003,gh.send);
 assert.equal((await listPublicTerminalTasks(s.env,time+86400000+15004)).body.items.filter(x=>x.state==='complete').length,3);
 await maintainPublicTerminalTasks(s.env,time+86400000*2+50000,gh.send);assert.equal(gh.dispatches.length,3);
});

test('exact terminal ZIP is archived privately and survives remote expiration without forwarding the App token or retrying a dispatch',async()=>{
 const s=fixture(),gh=github(s);
 const first=await startPublicTerminalTask(s.env,{operation:'brand_asset_kit'},time,gh.send);
 const done=await readPublicTerminalTask(s.env,first.body.task_id,time+15000,gh.send);
 assert.equal(done.body.state,'complete');
 const bytes=Buffer.concat([Buffer.from([0x50,0x4b,3,4]),Buffer.alloc(36,7)]),sha=createHash('sha256').update(bytes).digest('hex');
 s.db.prepare('UPDATE hud_public_terminal_tasks_v4 SET artifact_bytes=?,artifact_digest=? WHERE id=?').run(bytes.length,'sha256:'+sha,first.body.task_id);
 const signed='https://productionresultssa1.blob.core.windows.net/container/zip?sig=private';
 const send=async(url,req)=>{
  if(url===signed){assert(!Object.hasOwn(req.headers,'Authorization'));assert.equal(req.redirect,'manual');return new Response(bytes);}
  if(url.endsWith('/actions/artifacts/432/zip')){assert.match(req.headers.Authorization,/^Bearer /);return new Response(null,{status:302,headers:{Location:signed}});}
  return gh.send(url,req);
 };
 assert.equal(await archiveTerminalArtifact(s.env,time+20000,send),true);
 const archived=await readPublicTerminalTask(s.env,first.body.task_id,time+8*86400000,gh.send);
 assert.equal(archived.body.state,'complete');assert(!archived.body.artifact_url);assert.equal(archived.body.archive_url,'/api/hud/tools/terminal-file/'+first.body.task_id+'/'+sha);
 const listed=await listPublicTerminalTasks(s.env,time+8*86400000);assert.equal(listed.body.items[0].state,'complete');assert.equal(listed.body.items[0].archive_url,archived.body.archive_url);assert.equal(listed.body.items[0].preview_url,archived.body.preview_url);assert.equal(listed.body.items[0].archive_attempts,1);assert.equal(listed.body.items[0].archive_state,'saved');
 const file=await terminalArchiveFile(s.env.DB,first.body.task_id,sha);
 assert.equal(file.headers.get('X-ROVOR-Artifact-SHA256'),sha);assert.deepEqual(Buffer.from(await file.arrayBuffer()),bytes);
 assert.equal(await archiveTerminalArtifact(s.env,time+21000,send),false);
 assert.equal(gh.dispatches.length,1);
 s.db.prepare('UPDATE hud_public_terminal_archives_v4 SET content_b64=?').run(Buffer.from('tampered').toString('base64'));
 assert.equal(await terminalArchiveFile(s.env.DB,first.body.task_id,sha),null);
 for(const bad of ['http://productionresultssa1.blob.core.windows.net/x','https://productionresultssa1.blob.core.windows.net.attacker.test/x','https://169.254.169.254/x','https://user@productionresultssa1.blob.core.windows.net/x'])assert.equal(safeArtifactLocation(bad),null);
});

test('forward-only terminal migration preserves prior results and late legacy updates, while one shared cap applies to motion',async()=>{
 const s=fixture(),gh=github(s),old='1'.repeat(32);
 // Old deployed isolate may still start a fixed task before the new release.
 s.db.prepare("INSERT INTO hud_public_terminal_tasks(id,operation,state,created_at,updated_at) VALUES(?,'brand_asset_kit','dispatching',?,?)").run(old,time,time);
 assert.equal(s.db.prepare("SELECT state FROM hud_public_terminal_tasks_v4 WHERE id=?").get(old).state,'dispatching');
 assert.equal((await startPublicTerminalTask(s.env,{operation:'brand_motion_clip'},time+1,gh.send)).status,409);
 s.db.prepare("UPDATE hud_public_terminal_tasks SET state='complete',run_id=123,commit_sha=?,artifact_id=432,artifact_bytes=4000,artifact_digest=?,artifact_expires_at=?,updated_at=? WHERE id=?").run(head,'sha256:'+'d'.repeat(64),time+86400000,time+2,old);
 assert.equal(s.db.prepare("SELECT state FROM hud_public_terminal_tasks_v4 WHERE id=?").get(old).state,'complete');
 const motion=await startPublicTerminalTask(s.env,{operation:'brand_motion_clip'},time+3,gh.send);assert.equal(motion.status,202);
 assert.equal((await startPublicTerminalTask(s.env,{operation:'website_starter_kit'},time+4,gh.send)).status,409);
 assert.throws(()=>s.db.prepare("INSERT INTO hud_public_terminal_tasks(id,operation,state,created_at,updated_at) VALUES(?,'website_starter_kit','dispatching',?,?)").run('2'.repeat(32),time+5,time+5));
 s.db.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 assert.equal(s.db.prepare("SELECT COUNT(*) n FROM hud_public_terminal_tasks_v4").get().n,2);
 assert.equal(s.db.prepare("SELECT COUNT(*) n FROM hud_public_terminal_tasks").get().n,1);
 assert.equal(gh.dispatches.length,1);
});

test('v3 migration preserves saved old bytes and late old updates; old isolate cannot bypass shared cap or reserve duplicate retries',async()=>{
 const s=fixture(),gh=github(s),id='5'.repeat(32),id2='6'.repeat(32);
 const bytes=Buffer.from('504b0304'+'00'.repeat(22),'hex'),sha=createHash('sha256').update(bytes).digest('hex');
 s.db.prepare("INSERT INTO hud_public_terminal_tasks_current(id,operation,state,created_at,updated_at) VALUES(?,'brand_motion_clip','dispatching',?,?)").run(id,time,time);
 s.db.prepare("UPDATE hud_public_terminal_tasks_current SET state='complete',run_id=123,commit_sha=?,artifact_id=432,artifact_bytes=?,artifact_digest=?,artifact_expires_at=?,updated_at=? WHERE id=?").run(head,bytes.length,'sha256:'+sha,time+86400000,time+1,id);
 s.db.prepare("INSERT INTO hud_public_terminal_archives VALUES(?,432,?,?,0,?,'pending',NULL,NULL)").run(id,sha,bytes.length,time);
 s.db.prepare("UPDATE hud_public_terminal_archives_v4 SET attempts=1,next_at=? WHERE task_id=?").run(time+300000,id);
 assert.throws(()=>s.db.prepare("UPDATE hud_public_terminal_archives SET attempts=attempts+1,next_at=? WHERE task_id=?").run(time+300000,id));
 s.db.prepare("UPDATE hud_public_terminal_archives SET state='saved',saved_at=?,content_b64=? WHERE task_id=?").run(time+20000,bytes.toString('base64'),id);
 assert.deepEqual(Buffer.from(await (await terminalArchiveFile(s.env.DB,id,sha)).arrayBuffer()),bytes);
 // Late old mutable reconciliation cannot revert an already terminal v3 result.
 s.db.prepare("UPDATE hud_public_terminal_tasks_current SET state='running',updated_at=? WHERE id=?").run(time+30000,id);
 assert.equal(s.db.prepare('SELECT state FROM hud_public_terminal_tasks_v4 WHERE id=?').get(id).state,'complete');
 assert.equal((await startPublicTerminalTask(s.env,{operation:'brand_raster_kit'},time+31000,gh.send)).status,202);
 assert.throws(()=>s.db.prepare("INSERT INTO hud_public_terminal_tasks_current(id,operation,state,created_at,updated_at) VALUES(?,'website_starter_kit','dispatching',?,?)").run(id2,time+31001,time+31001));
 s.db.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 assert.deepEqual(Buffer.from(await (await terminalArchiveFile(s.env.DB,id,sha)).arrayBuffer()),bytes);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_public_terminal_tasks_current').get().n,1);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_public_terminal_tasks_v4').get().n,2);
});

test('existing pre-v3 database is upgraded without altering old archived bytes or receipts',async()=>{
 const db=new DatabaseSync(':memory:');
 const schema=readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8');
 db.exec(schema.split('-- Append-only v3 terminal lane.')[0]);
 const id='7'.repeat(32),bytes=Buffer.from('504b0304'+'11'.repeat(20),'hex'),sha=createHash('sha256').update(bytes).digest('hex');
 db.prepare("INSERT INTO hud_public_terminal_tasks_current(id,operation,state,created_at,updated_at,run_id,commit_sha,artifact_id,artifact_bytes,artifact_digest,artifact_expires_at) VALUES(?,'brand_motion_clip','complete',?,?,123,?,432,?,?,?)").run(id,time,time,head,bytes.length,'sha256:'+sha,time+86400000);
 db.prepare("INSERT INTO hud_public_terminal_archives VALUES(?,432,?,?,1,?,'saved',?,?)").run(id,sha,bytes.length,time,time,bytes.toString('base64'));
 db.prepare("INSERT INTO hud_public_terminal_archive_diagnostics VALUES(?,'saved',?)").run(id,time);
 db.exec(schema);db.exec(schema);
 assert.deepEqual(db.prepare("SELECT * FROM hud_public_terminal_tasks_v4 WHERE id=?").get(id),db.prepare("SELECT * FROM hud_public_terminal_tasks_current WHERE id=?").get(id));
 assert.deepEqual(db.prepare("SELECT * FROM hud_public_terminal_archives_v4 WHERE task_id=?").get(id),db.prepare("SELECT * FROM hud_public_terminal_archives WHERE task_id=?").get(id));
 assert.deepEqual(db.prepare("SELECT * FROM hud_public_terminal_archive_diagnostics_v4 WHERE task_id=?").get(id),db.prepare("SELECT * FROM hud_public_terminal_archive_diagnostics WHERE task_id=?").get(id));
});

import {queueNativeTerminal,readNativeTerminal,maintainNativeTerminal} from '../integrations/hud-cloud/native-terminal.mjs';
import {finishHosted} from '../integrations/hud-cloud/hosted-workforce.mjs';
import {selectPreflightJob} from '../integrations/hud-cloud/approved-workforce.mjs';
import {runPublicTerminal} from '../dashboard/command-center/native-v8-9/chat-private-read-tools.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const h=x=>createHash('sha256').update(x).digest('hex');
function enableNative(s){s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').run(head,time-1000,time+86400000*3);s.db.prepare('INSERT INTO hud_native_terminal_contact VALUES(1,?)').run(time);}
async function actualToolReceipt(s,job,operation){
 const token='a'.repeat(64);
 s.db.prepare("UPDATE hud_cloud_workforce_jobs SET state='running',started_at=? WHERE id=?").run(time+1,job);
 s.db.prepare("INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,'groq/openai/gpt-oss-20b','groq','openai/gpt-oss-20b','test-connection',?)").run(job,h(token),time+90000,time+2);
 const output=JSON.stringify({format:'rovor.native_terminal.v1',id:'call-terminal',name:'run_public_terminal_recipe',arguments:{operation}});
 const base={job_id:job,lease_token:token,state:'complete',provider:'groq',requested_model:'groq/openai/gpt-oss-20b',actual_model:'openai/gpt-oss-20b',tokens_input:10,tokens_output:8,cost_usd:0,request_id:'req-terminal'};
 assert.notEqual((await finishHosted(s.env,{...base,output:'fake tool output'},time+3)).status,200);
 assert.equal((await finishHosted(s.env,{...base,output},time+4)).status,200);
 return output;
}
test('normal employee request links one exact native receipt to one actual sandbox artifact, no blind replay or second inference',async()=>{
 const s=fixture(),gh=github(s);enableNative(s);
 const q=await queueNativeTerminal(s.env,{operation:'brand_asset_kit',employee:'Mike'},time,gh.send);
 assert.equal(q.status,202);assert.equal(q.body.employee,'Mike');assert.equal(q.body.inference_used,false);assert.equal(gh.dispatches.length,0);
 const plan={active:0},routes=[{route:'groq/openai/gpt-oss-20b',provider:'groq',connection_id:'test-connection'}];
 assert.equal((await selectPreflightJob(s.env.DB,plan,time,()=>true,24,routes,48,true,true,false)).next,null);
 assert.equal((await selectPreflightJob(s.env.DB,plan,time,()=>true,24,routes,48,true,true,true)).next.id,q.body.job_id);
 assert.equal((await queueNativeTerminal(s.env,{operation:'brand_asset_kit',employee:'Mike'},time+1,gh.send)).body.task_id,q.body.task_id);
 const output=await actualToolReceipt(s,q.body.job_id,'brand_asset_kit');
 const dispatched=await maintainNativeTerminal(s.env,time+5,gh.send);assert.equal(dispatched.status,202);
 await maintainNativeTerminal(s.env,time+6,gh.send);assert.equal(gh.dispatches.length,1);
 assert.deepEqual(gh.dispatches[0],{event_type:'rovor-public-terminal-v1',client_payload:{operation:'brand_asset_kit',request_id:q.body.task_id}});
 await readPublicTerminalTask(s.env,q.body.task_id,time+15005,gh.send);
 assert.equal((await readNativeTerminal(s.env,q.body.task_id,time+15006,gh.send)).body.state,'running'); // metadata alone isn't a deliverable
 const dir=mkdtempSync(join(tmpdir(),'native-terminal-artifact-'));
 try{
  const r=spawnSync('python3',['tools/employee_public_terminal.py','--operation','brand_asset_kit','--request-id',q.body.task_id,'--revision',head,'--logo','dashboard/command-center/rovor-mark.svg','--output',dir],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);
  const wrap=spawnSync('python3',['-c','import zipfile,sys,pathlib; p=pathlib.Path(sys.argv[1]); z=zipfile.ZipFile(p/"outer.zip","w",zipfile.ZIP_DEFLATED); z.write(p/"brand_asset_kit.zip","brand_asset_kit.zip"); z.write(p/"receipt.json","receipt.json"); z.close()',dir],{encoding:'utf8'});assert.equal(wrap.status,0,wrap.stderr);
  const bytes=readFileSync(join(dir,'outer.zip')),sha=h(bytes);
  s.db.prepare("UPDATE hud_public_terminal_tasks_v4 SET artifact_bytes=?,artifact_digest=? WHERE id=?").run(bytes.length,'sha256:'+sha,q.body.task_id);
  s.db.prepare("INSERT INTO hud_public_terminal_archives_v4 VALUES(?,432,?,?,1,?,'saved',?,?)").run(q.body.task_id,sha,bytes.length,time+16000,time+16000,bytes.toString('base64'));
  const result=await readNativeTerminal(s.env,q.body.task_id,time+16001,gh.send);assert.equal(result.body.state,'complete');assert.equal(result.body.archive_url,'/api/hud/tools/terminal-file/'+q.body.task_id+'/'+sha);assert.equal(result.body.cost_usd,0);
  const user=await runPublicTerminal({operation:'brand_asset_kit',employee:'Mike'},async()=>Response.json(result.body));assert.match(user.text,/Mike.*actual Groq tool call cost \$0/);assert.equal(user.terminal,true);
  assert.equal(s.db.prepare('SELECT output FROM hud_cloud_workforce_jobs WHERE id=?').get(q.body.job_id).output,output);
  assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_usage').get().n,1);
  s.db.prepare("UPDATE hud_public_terminal_archives_v4 SET content_b64='dGFtcGVyZWQ=' WHERE task_id=?").run(q.body.task_id);
  assert.equal((await readNativeTerminal(s.env,q.body.task_id,time+16002,gh.send)).body.state,'uncertain');
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('STOP, expired standing window or unavailable native worker never authorize new employee terminal dispatch',async()=>{
 const s=fixture(),gh=github(s);
 assert.equal((await queueNativeTerminal(s.env,{operation:'brand_asset_kit',employee:'Mike'},time,gh.send)).status,409);
 enableNative(s);
 const q=await queueNativeTerminal(s.env,{operation:'brand_asset_kit',employee:'Mike'},time,gh.send);assert.equal(q.status,202);
 await actualToolReceipt(s,q.body.job_id,'brand_asset_kit');
 s.db.prepare('UPDATE hud_cloud_workforce_control SET enabled=0').run();
 assert.equal(await maintainNativeTerminal(s.env,time+5,gh.send),null);
 s.db.prepare('UPDATE hud_cloud_workforce_control SET enabled=1').run();s.db.prepare('UPDATE hud_cloud_workforce_series SET approved_at=? WHERE id=1').run(time+6);
 assert.equal(await maintainNativeTerminal(s.env,time+7,gh.send),null);assert.equal(gh.dispatches.length,0);
});

test('one explicitly requested native employee artifact may use the reserved public runner slot after two regular attempts',async()=>{
 const s=fixture(),gh=github(s);enableNative(s);
 const old=s.db.prepare("INSERT INTO hud_public_terminal_tasks_v4(id,operation,state,created_at,updated_at) VALUES(?,?,'complete',?,?)");
 old.run('1'.repeat(32),'website_starter_kit',time-100,time-100);
 old.run('2'.repeat(32),'brand_motion_clip',time-50,time-50);
 assert.equal((await startPublicTerminalTask(s.env,{operation:'brand_raster_kit'},time,gh.send)).status,409,'regular work cannot take reserved employee slot');
 const q=await queueNativeTerminal(s.env,{operation:'brand_asset_kit',employee:'Mike'},time,gh.send);
 assert.equal(q.status,202);await actualToolReceipt(s,q.body.job_id,'brand_asset_kit');
 assert.equal((await maintainNativeTerminal(s.env,time+5,gh.send)).status,202);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_public_terminal_tasks_v4').get().n,3);
 assert.equal(gh.dispatches.length,1);
 assert.equal((await queueNativeTerminal(s.env,{operation:'brand_raster_kit',employee:'Gus'},time+6,gh.send)).status,409,'no fourth attempt or second reserve');
});

test('missing reusable website source is selected after independent copy receipt, once, without a model or live client',async()=>{
 const project='a8c81b20-2dd6-4cf6-a839-881339d22901',parent='gc-biz-social-content-copy-v1',review='wr-'+parent;
 const setup=()=>{
  const s=fixture(),gh=github(s);
  s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').run(head,time-1000,time+86400000*3);
  s.db.prepare("INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,updated_at) VALUES(?,1,?,'ROVOR','Business work','','high','active','[]',?)").run(project,'a8c81b20-2dd6-4cf6-a839-881339d22902',time-3000);
  const insert=s.db.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,error_code) VALUES(?,?,?,?,'Draft','Public source',?,?,?,?,?,'needs_review','free-model',?,?,?)`);
  const a='Public service copy',b='ACCEPT\nThe draft offers clear, scoped services.',aSha=createHash('sha256').update(a).digest('hex'),bSha=createHash('sha256').update(b).digest('hex');
  insert.run(parent,'rovor-social-content-copy-v1','Jane','plan',head,'v2',time-900,time-800,time-700,a,aSha,null);
  insert.run(review,parent,'Walter','checklist',head,aSha,time-600,time-500,time-400,b,bSha,'walter_accepted');
  s.db.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(project,parent,time-900);
  const usage=s.db.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)'),claim=s.db.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)');
  usage.run(parent,aSha,'openrouter','openrouter/free-model','free-model',20,30,time-700,'source-receipt',0);
  claim.run(parent,'a'.repeat(64),time+1000,'openrouter/free-model','openrouter','free-model','source-connection',time-800);
  usage.run(review,bSha,'gemini','gemini/free-model','free-model',20,30,time-400,'review-receipt',0);
  claim.run(review,'b'.repeat(64),time+1000,'gemini/free-model','gemini','free-model','review-connection',time-500);
  for(const [i,operation] of ['brand_asset_kit','brand_motion_clip','brand_raster_kit'].entries())s.db.prepare("INSERT INTO hud_public_terminal_tasks_v4(id,operation,state,created_at,updated_at) VALUES(?,?,'failed',?,?)").run(String(i+1).repeat(32),operation,time-86400000-1000,time-86400000-1000);
  return {s,gh};
 };
 for(const sql of [
  "UPDATE hud_cloud_workforce_control SET enabled=0",
  "UPDATE hud_project_revisions SET stage='closed'",
  "DELETE FROM hud_hosted_workforce_claims WHERE job_id LIKE 'wr-%'",
  "UPDATE hud_cloud_workforce_jobs SET error_code='walter_escalated' WHERE id LIKE 'wr-%'",
  "UPDATE hud_cloud_workforce_jobs SET revision='different' WHERE id LIKE 'wr-%'",
  "UPDATE hud_cloud_workforce_jobs SET human_review='failed',reviewed_at=1 WHERE id LIKE 'wr-%'",
 ]){
  const {s,gh}=setup();s.db.exec(sql);await maintainPublicTerminalTasks(s.env,time,gh.send);assert.equal(gh.dispatches.length,0,sql);
 }
 const {s,gh}=setup();
 await maintainPublicTerminalTasks(s.env,time,gh.send);
 assert.equal(gh.dispatches.length,1);assert.equal(gh.dispatches[0].client_payload.operation,'website_starter_kit');
 await maintainPublicTerminalTasks(s.env,time+15000,gh.send);
 const receipt=(await listPublicTerminalTasks(s.env,time+15001)).body.items[0];
 assert.equal(receipt.operation,'website_starter_kit');assert.equal(receipt.state,'complete');assert.equal(receipt.inference_used,false);assert.equal(receipt.external_publication,false);
 await maintainPublicTerminalTasks(s.env,time+86400000+1,gh.send);assert.equal(gh.dispatches.length,1,'no replay after durable recipe receipt');
 assert.equal(s.db.prepare('SELECT COUNT(*) AS n FROM hud_hosted_workforce_usage').get().n,2);
});

test('verified reusable site archive joins client delivery operations once without completing a client milestone',async()=>{
 const {attachClientWebsiteStarter}=await import('../integrations/hud-cloud/client-operations-next.mjs');
 const {spawnSync}=await import('node:child_process'),{mkdtempSync,rmSync,readFileSync}=await import('node:fs'),{tmpdir}=await import('node:os'),{join}=await import('node:path');
 const s=fixture(),dir=mkdtempSync(join(tmpdir(),'rovor-client-starter-'));
 try{
  const task='c'.repeat(32),id='1cefd927-4346-4b7e-8fe0-0c84b77a51a1',request='1cefd927-4346-4b7e-8fe0-0c84b77a51a4',job='gc-biz-client-operations-delivery-v1',out='Verified client delivery draft',digest=createHash('sha256').update(out).digest('hex');
  const built=spawnSync('python3',['tools/employee_public_terminal.py','--operation','website_starter_kit','--request-id',task,'--revision',head,'--logo','dashboard/command-center/rovor-mark.svg','--output',dir],{encoding:'utf8'});assert.equal(built.status,0,built.stderr);
  const wrap=spawnSync('python3',['-c','import zipfile,sys,pathlib; p=pathlib.Path(sys.argv[1]); z=zipfile.ZipFile(p/"outer.zip","w",zipfile.ZIP_DEFLATED); z.write(p/"website_starter_kit.zip","website_starter_kit.zip"); z.write(p/"receipt.json","receipt.json"); z.close()',dir],{encoding:'utf8'});assert.equal(wrap.status,0,wrap.stderr);
  const bytes=readFileSync(join(dir,'outer.zip')),sha=createHash('sha256').update(bytes).digest('hex');
  s.db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').run(head,time-1000,time+86400000);
  const insert=s.db.prepare(`INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,artifact_id,artifact_sha256,updated_at) VALUES(?,?,?,'Project','Private scoped work','','high','active',?,?,?,?)`);
  insert.run('a8c81b20-2dd6-4cf6-a839-881339d22901',1,'a8c81b20-2dd6-4cf6-a839-881339d22902','[]',null,null,time-4000);
  s.db.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256) VALUES(?,?,'Jane','plan','Delivery','Draft',?,'v2',?,?,?,'needs_review','free-model',?,?)`).run(job,'rovor-'+job,head,time-900,time-800,time-700,out,digest);
  insert.run(id,3,request,'[{"title":"Connect real authorized client assets","done":false}]',job,digest,time-600);
  s.db.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(id,job,time-600);
  s.db.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(job,digest,'gemini','gemini/free-model','free-model',20,30,time-700,'delivery-receipt',0);
  s.db.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(job,'a'.repeat(64),time+1000,'gemini/free-model','gemini','free-model','connection',time-800);
  s.db.prepare("INSERT INTO hud_public_terminal_tasks_v4(id,operation,state,created_at,updated_at,run_id,commit_sha,artifact_id,artifact_bytes,artifact_digest,artifact_expires_at) VALUES(?,'website_starter_kit','complete',?,?,123,?,432,?,?,?)").run(task,time-500,time-400,head,bytes.length,'sha256:'+sha,time+86400000);
  s.db.prepare("INSERT INTO hud_public_terminal_archives_v4 VALUES(?,?,?,?,1,?,'saved',?,?)").run(task,432,sha,bytes.length,time-400,time-400,bytes.toString('base64'));
  const project=s.db.prepare('SELECT * FROM hud_project_revisions WHERE id=?').get(id),series={approved_at:time-1000};
  s.db.prepare('UPDATE hud_cloud_workforce_control SET enabled=0').run();assert.equal((await attachClientWebsiteStarter(s.env.DB,project,series,time)).state,'stopped');
  s.db.prepare('UPDATE hud_cloud_workforce_control SET enabled=1').run();
  assert.equal((await attachClientWebsiteStarter(s.env.DB,project,series,time)).state,'reusable_starter_linked');
  assert.equal((await attachClientWebsiteStarter(s.env.DB,project,series,time+1)).state,'reusable_starter_linked');
  const linked=s.db.prepare('SELECT * FROM hud_project_terminal_links_v4').all();
  assert.equal(linked.length,1);assert.equal(linked[0].project_id,id);assert.equal(linked[0].task_id,task);assert.equal(linked[0].sha256,sha);
  assert.equal(JSON.parse(s.db.prepare('SELECT milestones FROM hud_project_revisions WHERE id=?').get(id).milestones)[0].done,false);
  assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_public_terminal_archives_v4').get().n,1);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('fixed Blender request shares terminal STOP, dispatch and ledger and waits for archived proof',async()=>{
 const s=fixture(),gh=github(s,{artifact:{size_in_bytes:923500}});enableNative(s);
 assert.equal((await queueNativeTerminal(s.env,{operation:'brand_asset_kit',employee:'Gale'},time,gh.send)).status,400);
 const q=await queueNativeTerminal(s.env,{operation:'blender_studio_scene',employee:'Gale'},time,gh.send);
 assert.equal(q.status,202);assert.equal(q.body.employee,'Gale');
 await actualToolReceipt(s,q.body.job_id,'blender_studio_scene');
 const d=await maintainNativeTerminal(s.env,time+5,gh.send);assert.equal(d.status,202);
 assert.deepEqual(gh.dispatches[0],{event_type:'rovor-public-terminal-v1',client_payload:{operation:'blender_studio_scene',request_id:q.body.task_id}});
 const run=await readPublicTerminalTask(s.env,q.body.task_id,time+15005,gh.send);
 assert.equal(run.body.state,'running');assert.equal(run.body.artifact_url,undefined);
 assert.equal((await readNativeTerminal(s.env,q.body.task_id,time+15006,gh.send)).body.state,'running');
 assert.equal((await queueNativeTerminal(s.env,{operation:'blender_studio_scene',employee:'Gale'},time+15007,gh.send)).body.task_id,q.body.task_id);
 assert.equal(gh.dispatches.length,1);
 assert.equal((await startPublicTerminalTask(s.env,{operation:'blender_studio_scene'},time+15008,gh.send)).body.task_id,q.body.task_id);
 assert.equal(gh.dispatches.length,1);
});

test('v4 schema preserves actual v3 rows and does not restore deliberately unlinked project files',()=>{
 const db=new DatabaseSync(':memory:');
 const schema=readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8');
 db.exec(schema.split('-- Forward-only terminal lane expansion for the fixed public Blender build.')[0]);
 const id='e'.repeat(32),blender='f'.repeat(32),sha='a'.repeat(64);
 db.prepare("INSERT INTO hud_public_terminal_tasks_v3(id,operation,state,created_at,updated_at) VALUES(?,'brand_asset_kit','complete',?,?)").run(id,time,time);
 db.prepare("INSERT INTO hud_public_terminal_archives_v3 VALUES(?,432,?,99,1,?,'saved',?,'fixture')").run(id,sha,time,time);
 db.prepare("INSERT INTO hud_project_terminal_links VALUES('creative',?,?,1,?)").run(id,sha,time);
 db.exec(schema);
 assert.deepEqual(db.prepare('SELECT * FROM hud_public_terminal_tasks_v4 WHERE id=?').get(id),db.prepare('SELECT * FROM hud_public_terminal_tasks_v3 WHERE id=?').get(id));
 assert.deepEqual(db.prepare('SELECT * FROM hud_public_terminal_archives_v4 WHERE task_id=?').get(id),db.prepare('SELECT * FROM hud_public_terminal_archives_v3 WHERE task_id=?').get(id));
 db.prepare("INSERT INTO hud_public_terminal_tasks_v4(id,operation,state,created_at,updated_at) VALUES(?,'blender_studio_scene','complete',?,?)").run(blender,time,time);
 db.prepare("INSERT INTO hud_public_terminal_archives_v4 VALUES(?,433,?,900000,1,?,'saved',?,'fixture')").run(blender,sha,time,time);
 assert.throws(()=>db.prepare("INSERT INTO hud_public_terminal_archives_v4 VALUES(?,434,?,900000,1,?,'saved',?,'fixture')").run('0'.repeat(32),sha,time,time));
 db.prepare('DELETE FROM hud_project_terminal_links_v4 WHERE task_id=?').run(id);
 db.exec(schema);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM hud_public_terminal_tasks_v4').get().n,2);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM hud_project_terminal_links_v4').get().n,0);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM hud_project_terminal_links').get().n,1);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 db.close();
});

test('preset dispatches only closed public options and preserves prior orbital identity',async()=>{
 const s=fixture(),gh=github(s);
 const orbital='d'.repeat(32);
 s.db.prepare("INSERT INTO hud_public_terminal_tasks_v4(id,operation,state,created_at,updated_at) VALUES(?,'blender_studio_scene','complete',?,?)").run(orbital,time-1000,time-1000);
 assert.throws(()=>s.db.prepare("INSERT INTO hud_blender_scene_profiles VALUES(?,?)").run(orbital,'product_pedestal'));
 assert.equal((await startPublicTerminalTask(s.env,{operation:'blender_studio_scene',profile:'private asset'},time,gh.send)).status,400);
 assert.equal((await startPublicTerminalTask(s.env,{operation:'brand_asset_kit',profile:'product_pedestal'},time,gh.send)).status,400);
 const first=await startPublicTerminalTask(s.env,{operation:'blender_studio_scene',profile:'product_pedestal'},time,gh.send);
 assert.equal(first.status,202);assert.notEqual(first.body.task_id,orbital);assert.equal(first.body.profile,'product_pedestal');
 assert.deepEqual(gh.dispatches[0].client_payload,{operation:'blender_studio_scene',request_id:first.body.task_id,profile:'product_pedestal'});
 assert.equal((await startPublicTerminalTask(s.env,{operation:'blender_studio_scene',profile:'product_pedestal'},time+10,gh.send)).body.task_id,first.body.task_id);
 assert.equal((await startPublicTerminalTask(s.env,{operation:'blender_studio_scene',profile:'editorial_tunnel'},time+10,gh.send)).status,409);
 assert.throws(()=>s.db.prepare("UPDATE hud_blender_scene_profiles SET profile='editorial_tunnel' WHERE id=?").run(first.body.task_id));
 assert.equal((await startPublicTerminalTask(s.env,{operation:'blender_studio_scene'},time+10,gh.send)).body.task_id,orbital);
 assert.equal(gh.dispatches.length,1);
});
test('Gale can choose a distinct authorized preset and dispatch only its immutable request profile',async()=>{
 const s=fixture(),gh=github(s);enableNative(s);
 const old='d'.repeat(32);s.db.prepare("INSERT INTO hud_public_terminal_tasks_v4(id,operation,state,created_at,updated_at) VALUES(?,'blender_studio_scene','complete',?,?)").run(old,time-1000,time-1000);
 const q=await queueNativeTerminal(s.env,{operation:'blender_studio_scene',profile:'editorial_tunnel',employee:'Gale'},time,gh.send);
 assert.equal(q.status,202);assert.equal(q.body.profile,'editorial_tunnel');
 assert.equal((await queueNativeTerminal(s.env,{operation:'blender_studio_scene',profile:'editorial_tunnel',employee:'Gale'},time+1,gh.send)).body.task_id,q.body.task_id);
 await actualToolReceipt(s,q.body.job_id,'blender_studio_scene');
 const d=await maintainNativeTerminal(s.env,time+5,gh.send);assert.equal(d.status,202);
 assert.deepEqual(gh.dispatches[0].client_payload,{operation:'blender_studio_scene',request_id:q.body.task_id,profile:'editorial_tunnel'});
 assert.equal((await readNativeTerminal(s.env,q.body.task_id,time+6,gh.send)).body.profile,'editorial_tunnel');
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_blender_scene_profiles').get().n,1);
});

test('finished Blender readback starts one exact archive immediately and leaves older work alone',async()=>{
 const s=fixture(),gh=github(s),id='3'.repeat(32),older='4'.repeat(32),dir=mkdtempSync(join(tmpdir(),'rovor-blender-archive-'));
 try{
  const r=spawnSync('python3',['-c',`import hashlib,json,pathlib,struct,sys,zipfile,zlib,random
p=pathlib.Path(sys.argv[1]); rid,rev=sys.argv[2:4]
def chunk(t,b): return struct.pack(">I",len(b))+t+b+struct.pack(">I",zlib.crc32(t+b)&0xffffffff)
raw=b"".join(b"\\0"+random.Random(y).randbytes(640*3) if y<100 else b"\\0"+b"\\0"*(640*3) for y in range(640))
png=b"\\x89PNG\\r\\n\\x1a\\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",640,640,8,2,0,0,0))+chunk(b"IDAT",zlib.compress(raw))+chunk(b"IEND",b"")
files={"rovor-orbital-studio.blend":b"BLENDER"+random.Random(123).randbytes(16000),"rovor-orbital-preview.png":png}
m={"format":"rovor-blender-build-v1","blender":"4.5.14","source_commit":rev,"request_id":rid,"inference_used":False,"website_publication":False,"public_repo_build":True,"width":640,"height":640,"files":[{"name":n,"bytes":len(b),"sha256":hashlib.sha256(b).hexdigest()} for n,b in files.items()]}
with zipfile.ZipFile(p/"fixture.zip","w",zipfile.ZIP_DEFLATED) as z:
 for n,b in files.items():z.writestr(n,b)
 z.writestr("manifest.json",json.dumps(m))
`,dir,id,head],{encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);
  const bytes=readFileSync(join(dir,'fixture.zip')),sha=createHash('sha256').update(bytes).digest('hex');
  const insert=s.db.prepare("INSERT INTO hud_public_terminal_tasks_v4(id,operation,state,created_at,updated_at,run_id,commit_sha,artifact_id,artifact_bytes,artifact_digest,artifact_expires_at) VALUES(?,?,'complete',?,?,123,?,?,?,?,?)");
  insert.run(older,'brand_asset_kit',time-500,time-400,head,432,30,'sha256:'+'a'.repeat(64),time+86400000);
  insert.run(id,'blender_studio_scene',time-300,time-200,head,433,bytes.length,'sha256:'+sha,time+86400000);
  const read=await readPublicTerminalTask(s.env,id,time,gh.send),signed='https://productionresultssa1.blob.core.windows.net/container/zip?sig=private';
  let downloads=0;const send=async(url,req)=>{
   if(url===signed){downloads++;assert(!Object.hasOwn(req.headers,'Authorization'));return new Response(bytes);}
   if(url.endsWith('/actions/artifacts/433/zip'))return new Response(null,{status:302,headers:{Location:signed}});
   assert(!url.endsWith('/actions/artifacts/432/zip'));
   return gh.send(url,req);
  };
  const pending=[],defer=promise=>pending.push(promise);
  assert.equal(deferCompletedBlenderArchive(s.env,read,time,send,defer),true);
  assert.equal(deferCompletedBlenderArchive(s.env,read,time,send,defer),false);
  assert.equal(await pending[0],true);assert.equal(downloads,1);assert.equal(pending.length,1);
  assert.equal(s.db.prepare('SELECT COUNT(*) AS n FROM hud_public_terminal_archives_v4').get().n,1);
  const complete=await readPublicTerminalTask(s.env,id,time+1,gh.send);
  assert.equal(complete.body.state,'complete');assert.equal(complete.body.artifact_sha256,sha);
  assert.equal(deferCompletedBlenderArchive(s.env,complete,time+1,send,defer),false);
  assert.equal(gh.dispatches.length,0);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('creative project automatically fills one distinct scene gap from two exact linked archives without inference or replay',async()=>{
 const setup=(withEditorial=false,withComposite=false,withMotion=false)=>{
  const s=fixture(),gh=github(s);enableNative(s);s.db.prepare('UPDATE hud_cloud_workforce_series SET expires_at=? WHERE id=1').run(time+3*86400000);
  const project='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1',old='a'.repeat(32),product='b'.repeat(32),sha='9'.repeat(64);
  s.db.prepare(`INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,updated_at)
     VALUES(?,1,'a8c81b20-2dd6-4cf6-a839-881339d22902','Creative production','Editable scenes','','high','active','[]',?)`).run(project,time-1000);
  const insert=s.db.prepare("INSERT INTO hud_public_terminal_tasks_v4(id,operation,state,created_at,updated_at,run_id,commit_sha,artifact_id,artifact_bytes,artifact_digest,artifact_expires_at) VALUES(?,'blender_studio_scene',?,?,?,123,?,?,20000,?,?)");
  insert.run(old,'complete',time-800,time-750,head,432,'sha256:'+sha,time+86400000);
  insert.run(product,'dispatching',time-600,time-550,head,433,'sha256:'+sha,time+86400000);
  s.db.prepare("INSERT INTO hud_blender_scene_profiles VALUES(?,'product_pedestal')").run(product);
  s.db.prepare("UPDATE hud_public_terminal_tasks_v4 SET state='complete' WHERE id=?").run(product);
  for(const [id,artifact] of [[old,432],[product,433]]){
   s.db.prepare("INSERT INTO hud_public_terminal_archives_v4 VALUES(?,?,?,?,1,?,'saved',?,'fixture')").run(id,artifact,sha,20000,time-300,time-300);
   s.db.prepare("INSERT INTO hud_project_terminal_links_v4 VALUES(?,?,?,1,?)").run(project,id,sha,time-300);
  }
  if(withEditorial){
   const third='c'.repeat(32);insert.run(third,'dispatching',time-500,time-450,head,434,'sha256:'+sha,time+86400000);
   s.db.prepare("INSERT INTO hud_blender_scene_profiles VALUES(?,'editorial_tunnel')").run(third);
   s.db.prepare("UPDATE hud_public_terminal_tasks_v4 SET state='complete' WHERE id=?").run(third);
   s.db.prepare("INSERT INTO hud_public_terminal_archives_v4 VALUES(?,?,?,?,1,?,'saved',?,'fixture')").run(third,434,sha,20000,time-200,time-200);
   s.db.prepare("INSERT INTO hud_project_terminal_links_v4 VALUES(?,?,?,1,?)").run(project,third,sha,time-200);
  }
  if(withComposite){
   const fourth='d'.repeat(32);insert.run(fourth,'dispatching',time-400,time-350,head,435,'sha256:'+sha,time+86400000);
   s.db.prepare('INSERT INTO hud_blender_composite_profiles VALUES(?)').run(fourth);
   s.db.prepare("UPDATE hud_public_terminal_tasks_v4 SET state='complete' WHERE id=?").run(fourth);
   s.db.prepare("INSERT INTO hud_public_terminal_archives_v4 VALUES(?,?,?,?,1,?,'saved',?,'fixture')").run(fourth,435,sha,20000,time-100,time-100);
   s.db.prepare("INSERT INTO hud_project_terminal_links_v4 VALUES(?,?,?,1,?)").run(project,fourth,sha,time-100);
  }
  if(withMotion){
   const fifth='e'.repeat(32);insert.run(fifth,'dispatching',time-200,time-150,head,436,'sha256:'+sha,time+86400000);
   s.db.prepare('INSERT INTO hud_blender_motion_profiles VALUES(?)').run(fifth);
   s.db.prepare("UPDATE hud_public_terminal_tasks_v4 SET state='complete' WHERE id=?").run(fifth);
   s.db.prepare("INSERT INTO hud_public_terminal_archives_v4 VALUES(?,?,?,?,1,?,'saved',?,'fixture')").run(fifth,436,sha,20000,time-100,time-100);
   s.db.prepare("INSERT INTO hud_project_terminal_links_v4 VALUES(?,?,?,1,?)").run(project,fifth,sha,time-100);
  }
  return {s,gh,product};
 };
 for(const sql of [
  "UPDATE hud_cloud_workforce_control SET enabled=0",
  "UPDATE hud_project_revisions SET stage='closed'",
  "DELETE FROM hud_project_terminal_links_v4 WHERE task_id='"+'b'.repeat(32)+"'",
  "UPDATE hud_public_terminal_archives_v4 SET state='pending',saved_at=NULL,content_b64=NULL WHERE task_id='"+'b'.repeat(32)+"'",
 ]){
  const {s,gh}=setup();s.db.exec(sql);await maintainPublicTerminalTasks(s.env,time,gh.send);assert.equal(gh.dispatches.length,0,sql);
 }
 const {s,gh}=setup();assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_public_terminal_tasks_v4').get().n,2);
 await maintainPublicTerminalTasks(s.env,time,gh.send);
 assert.equal(gh.dispatches.length,1);
 assert.equal(gh.dispatches[0].client_payload.profile,'editorial_tunnel');
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_usage').get().n,0);
 const id=gh.dispatches[0].client_payload.request_id;
 s.db.prepare("UPDATE hud_public_terminal_tasks_v4 SET state='failed' WHERE id=?").run(id);
 await maintainPublicTerminalTasks(s.env,time+86400000+1,gh.send);
 assert.equal(gh.dispatches.length,1);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_blender_scene_profiles').get().n,2);
 for(const sql of ["UPDATE hud_cloud_workforce_control SET enabled=0","DELETE FROM hud_project_terminal_links_v4 WHERE task_id='"+'c'.repeat(32)+"'"]){
  const q=setup(true);q.s.db.exec(sql);await maintainPublicTerminalTasks(q.s.env,time,q.gh.send);assert.equal(q.gh.dispatches.length,0);
 }
 const q=setup(true);
 assert.equal((await startPublicTerminalTask(q.s.env,{operation:'blender_studio_scene',profile:'product_composite_handoff'},time,q.gh.send)).status,400);
 await maintainPublicTerminalTasks(q.s.env,time,q.gh.send);
 assert.equal(q.gh.dispatches.length,1);assert.equal(q.gh.dispatches[0].client_payload.profile,'product_composite_handoff');
 const savedId=q.gh.dispatches[0].client_payload.request_id;
 assert.equal(q.s.db.prepare('SELECT id FROM hud_blender_composite_profiles').get().id,savedId);
 assert.equal(q.s.db.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_usage').get().n,0);
 q.s.db.prepare("UPDATE hud_public_terminal_tasks_v4 SET state='failed' WHERE id=?").run(savedId);
 await maintainPublicTerminalTasks(q.s.env,time+86400000+1,q.gh.send);assert.equal(q.gh.dispatches.length,1);
 for(const sql of ["UPDATE hud_cloud_workforce_control SET enabled=0","DELETE FROM hud_project_terminal_links_v4 WHERE task_id='"+'d'.repeat(32)+"'"]){
  const q=setup(true,true);q.s.db.exec(sql);await maintainPublicTerminalTasks(q.s.env,time,q.gh.send);assert.equal(q.gh.dispatches.length,0);
 }
 const m=setup(true,true);
 assert.equal((await startPublicTerminalTask(m.s.env,{operation:'blender_studio_scene',profile:'product_motion'},time,m.gh.send)).status,400);
 await maintainPublicTerminalTasks(m.s.env,time,m.gh.send);
 assert.equal(m.gh.dispatches.length,1);assert.equal(m.gh.dispatches[0].client_payload.profile,'product_motion');
 const motionId=m.gh.dispatches[0].client_payload.request_id;
 assert.equal(m.s.db.prepare('SELECT id FROM hud_blender_motion_profiles').get().id,motionId);
 assert.equal(m.s.db.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_usage').get().n,0);
 m.s.db.prepare("UPDATE hud_public_terminal_tasks_v4 SET state='failed' WHERE id=?").run(motionId);
 await maintainPublicTerminalTasks(m.s.env,time+86400000+1,m.gh.send);assert.equal(m.gh.dispatches.length,1);
 for(const sql of ["UPDATE hud_cloud_workforce_control SET enabled=0","DELETE FROM hud_project_terminal_links_v4 WHERE task_id='"+'e'.repeat(32)+"'","UPDATE hud_cloud_workforce_series SET active=0"]){
  const blocked=setup(true,true,true);blocked.s.db.exec(sql);await maintainPublicTerminalTasks(blocked.s.env,time,blocked.gh.send);assert.equal(blocked.gh.dispatches.length,0,sql);
 }
 const portrait=setup(true,true,true);
 assert.equal((await startPublicTerminalTask(portrait.s.env,{operation:'blender_studio_scene',profile:'product_motion_portrait'},time,portrait.gh.send)).status,400);
 await maintainPublicTerminalTasks(portrait.s.env,time,portrait.gh.send);
 assert.equal(portrait.gh.dispatches.length,1);assert.equal(portrait.gh.dispatches[0].client_payload.profile,'product_motion_portrait');
 const portraitId=portrait.gh.dispatches[0].client_payload.request_id;
 assert.equal(portrait.s.db.prepare('SELECT id FROM hud_blender_portrait_profiles').get().id,portraitId);
 assert.equal(portrait.s.db.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_usage').get().n,0);
 portrait.s.db.prepare("UPDATE hud_public_terminal_tasks_v4 SET state='failed' WHERE id=?").run(portraitId);
 await maintainPublicTerminalTasks(portrait.s.env,time+86400000+1,portrait.gh.send);assert.equal(portrait.gh.dispatches.length,1);
});


test('original character uses the same bounded fixed public Blender lane and immutable profile',async()=>{
 const s=fixture(),gh=github(s);
 try{
  assert.equal((await startPublicTerminalTask(s.env,{operation:'brand_asset_kit',profile:'character'},time,gh.send)).status,400);
  const first=await startPublicTerminalTask(s.env,{operation:'blender_studio_scene',profile:'character'},time,gh.send);
  assert.equal(first.status,202);assert.equal(first.body.profile,'character');
  assert.deepEqual(gh.dispatches[0].client_payload,{operation:'blender_studio_scene',profile:'character',request_id:first.body.task_id});
  assert.equal((await startPublicTerminalTask(s.env,{operation:'blender_studio_scene',profile:'character'},time+10,gh.send)).body.task_id,first.body.task_id);
  assert.equal(gh.dispatches.length,1);
  assert.throws(()=>s.db.prepare('DELETE FROM hud_blender_character_profiles WHERE id=?').run(first.body.task_id));
  assert.throws(()=>s.db.prepare("INSERT INTO hud_blender_scene_profiles VALUES(?,'product_pedestal')").run(first.body.task_id));
 }finally{s.db.close();}
});

test('finished logo request expedites its exact archive before browser playback',async()=>{
 const s=fixture(),gh=github(s),id='6'.repeat(32);
 const bytes=Buffer.concat([Buffer.from([0x50,0x4b,3,4]),Buffer.alloc(36,7)]),sha=createHash('sha256').update(bytes).digest('hex');
 s.db.prepare("INSERT INTO hud_public_terminal_tasks_v4(id,operation,state,created_at,updated_at,run_id,commit_sha,artifact_id,artifact_bytes,artifact_digest,artifact_expires_at) VALUES(?,'brand_motion_clip','complete',?,?,123,?,?,?,?,?)").run(id,time-200,time-100,head,432,bytes.length,'sha256:'+sha,time+86400000);
 const read=await readPublicTerminalTask(s.env,id,time,gh.send),signed='https://productionresultssa1.blob.core.windows.net/container/zip?sig=private';
 let downloads=0;const send=async(url,req)=>{
  if(url===signed){downloads++;assert(!Object.hasOwn(req.headers,'Authorization'));return new Response(bytes);}
  if(url.endsWith('/actions/artifacts/432/zip'))return new Response(null,{status:302,headers:{Location:signed}});
  return gh.send(url,req);
 };
 const pending=[],defer=promise=>pending.push(promise);
 assert.equal(deferCompletedBlenderArchive(s.env,read,time,send,defer),true);
 assert.equal(deferCompletedBlenderArchive(s.env,read,time,send,defer),false);
 assert.equal(await pending[0],true);assert.equal(downloads,1);
 const final=await readPublicTerminalTask(s.env,id,time+1,gh.send);
 assert.equal(final.body.archive_url,'/api/hud/tools/terminal-file/'+id+'/'+sha);assert.equal(gh.dispatches.length,0);
});
