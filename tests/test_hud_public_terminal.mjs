import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {generateKeyPairSync,createHash} from 'node:crypto';
import {archiveTerminalArtifact,terminalArchiveFile,safeArtifactLocation} from '../integrations/hud-cloud/terminal-archive.mjs';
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
  async first(){return stmt.get(...args)||null;},async all(){return {results:stmt.all(...args)};},async run(){return {meta:{changes:Number(stmt.run(...args).changes)}};}};return handle;}};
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
   return Response.json({token:'t'.repeat(40),expires_at:new Date((s.db.prepare('SELECT MAX(updated_at) AS stamp FROM hud_public_terminal_tasks_v3').get().stamp||time)+3600000).toISOString(),permissions:{...p.permissions,metadata:'read'}},{status:201});
  }
  assert.equal(req.headers.Authorization,'Bearer '+'t'.repeat(40));
  if(url.endsWith('/repos/'+repo))return Response.json({full_name:repo,private:options.privateRepo??false,default_branch:'main',disabled:false,archived:false});
  if(url.endsWith('/dispatches')){
   const p=JSON.parse(req.body);dispatches.push(p);assert.equal(p.event_type,'rovor-public-terminal-v1');
   assert.deepEqual(Object.keys(p.client_payload).sort(),['operation','request_id']);assert.match(p.client_payload.request_id,/^[a-f0-9]{32}$/);
   if(options.uncertain)throw Error('lost network response');
   return new Response(null,{status:204});
  }
  const row=s.db.prepare('SELECT * FROM hud_public_terminal_tasks_v3 ORDER BY created_at DESC LIMIT 1').get();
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
 const motion=s.db.prepare("SELECT * FROM hud_public_terminal_tasks_v3 WHERE operation='brand_motion_clip'").get();
 s.db.prepare("INSERT INTO hud_public_terminal_archives_v3 VALUES(?,?,?,?,1,?,'saved',?,?)").run(motion.id,motion.artifact_id,motion.artifact_digest.slice(7),motion.artifact_bytes,time+33000,time+33000,'fixture');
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
 s.db.prepare('UPDATE hud_public_terminal_tasks_v3 SET artifact_bytes=?,artifact_digest=? WHERE id=?').run(bytes.length,'sha256:'+sha,first.body.task_id);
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
 s.db.prepare('UPDATE hud_public_terminal_archives_v3 SET content_b64=?').run(Buffer.from('tampered').toString('base64'));
 assert.equal(await terminalArchiveFile(s.env.DB,first.body.task_id,sha),null);
 for(const bad of ['http://productionresultssa1.blob.core.windows.net/x','https://productionresultssa1.blob.core.windows.net.attacker.test/x','https://169.254.169.254/x','https://user@productionresultssa1.blob.core.windows.net/x'])assert.equal(safeArtifactLocation(bad),null);
});

test('forward-only terminal migration preserves prior results and late legacy updates, while one shared cap applies to motion',async()=>{
 const s=fixture(),gh=github(s),old='1'.repeat(32);
 // Old deployed isolate may still start a fixed task before the new release.
 s.db.prepare("INSERT INTO hud_public_terminal_tasks(id,operation,state,created_at,updated_at) VALUES(?,'brand_asset_kit','dispatching',?,?)").run(old,time,time);
 assert.equal(s.db.prepare("SELECT state FROM hud_public_terminal_tasks_v3 WHERE id=?").get(old).state,'dispatching');
 assert.equal((await startPublicTerminalTask(s.env,{operation:'brand_motion_clip'},time+1,gh.send)).status,409);
 s.db.prepare("UPDATE hud_public_terminal_tasks SET state='complete',run_id=123,commit_sha=?,artifact_id=432,artifact_bytes=4000,artifact_digest=?,artifact_expires_at=?,updated_at=? WHERE id=?").run(head,'sha256:'+'d'.repeat(64),time+86400000,time+2,old);
 assert.equal(s.db.prepare("SELECT state FROM hud_public_terminal_tasks_v3 WHERE id=?").get(old).state,'complete');
 const motion=await startPublicTerminalTask(s.env,{operation:'brand_motion_clip'},time+3,gh.send);assert.equal(motion.status,202);
 assert.equal((await startPublicTerminalTask(s.env,{operation:'website_starter_kit'},time+4,gh.send)).status,409);
 assert.throws(()=>s.db.prepare("INSERT INTO hud_public_terminal_tasks(id,operation,state,created_at,updated_at) VALUES(?,'website_starter_kit','dispatching',?,?)").run('2'.repeat(32),time+5,time+5));
 s.db.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 assert.equal(s.db.prepare("SELECT COUNT(*) n FROM hud_public_terminal_tasks_v3").get().n,2);
 assert.equal(s.db.prepare("SELECT COUNT(*) n FROM hud_public_terminal_tasks").get().n,1);
 assert.equal(gh.dispatches.length,1);
});

test('v3 migration preserves saved old bytes and late old updates; old isolate cannot bypass shared cap or reserve duplicate retries',async()=>{
 const s=fixture(),gh=github(s),id='5'.repeat(32),id2='6'.repeat(32);
 const bytes=Buffer.from('504b0304'+'00'.repeat(22),'hex'),sha=createHash('sha256').update(bytes).digest('hex');
 s.db.prepare("INSERT INTO hud_public_terminal_tasks_current(id,operation,state,created_at,updated_at) VALUES(?,'brand_motion_clip','dispatching',?,?)").run(id,time,time);
 s.db.prepare("UPDATE hud_public_terminal_tasks_current SET state='complete',run_id=123,commit_sha=?,artifact_id=432,artifact_bytes=?,artifact_digest=?,artifact_expires_at=?,updated_at=? WHERE id=?").run(head,bytes.length,'sha256:'+sha,time+86400000,time+1,id);
 s.db.prepare("INSERT INTO hud_public_terminal_archives VALUES(?,432,?,?,0,?,'pending',NULL,NULL)").run(id,sha,bytes.length,time);
 s.db.prepare("UPDATE hud_public_terminal_archives_v3 SET attempts=1,next_at=? WHERE task_id=?").run(time+300000,id);
 assert.throws(()=>s.db.prepare("UPDATE hud_public_terminal_archives SET attempts=attempts+1,next_at=? WHERE task_id=?").run(time+300000,id));
 s.db.prepare("UPDATE hud_public_terminal_archives SET state='saved',saved_at=?,content_b64=? WHERE task_id=?").run(time+20000,bytes.toString('base64'),id);
 assert.deepEqual(Buffer.from(await (await terminalArchiveFile(s.env.DB,id,sha)).arrayBuffer()),bytes);
 // Late old mutable reconciliation cannot revert an already terminal v3 result.
 s.db.prepare("UPDATE hud_public_terminal_tasks_current SET state='running',updated_at=? WHERE id=?").run(time+30000,id);
 assert.equal(s.db.prepare('SELECT state FROM hud_public_terminal_tasks_v3 WHERE id=?').get(id).state,'complete');
 assert.equal((await startPublicTerminalTask(s.env,{operation:'brand_raster_kit'},time+31000,gh.send)).status,202);
 assert.throws(()=>s.db.prepare("INSERT INTO hud_public_terminal_tasks_current(id,operation,state,created_at,updated_at) VALUES(?,'website_starter_kit','dispatching',?,?)").run(id2,time+31001,time+31001));
 s.db.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 assert.deepEqual(Buffer.from(await (await terminalArchiveFile(s.env.DB,id,sha)).arrayBuffer()),bytes);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_public_terminal_tasks_current').get().n,1);
 assert.equal(s.db.prepare('SELECT COUNT(*) n FROM hud_public_terminal_tasks_v3').get().n,2);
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
 assert.deepEqual(db.prepare("SELECT * FROM hud_public_terminal_tasks_v3 WHERE id=?").get(id),db.prepare("SELECT * FROM hud_public_terminal_tasks_current WHERE id=?").get(id));
 assert.deepEqual(db.prepare("SELECT * FROM hud_public_terminal_archives_v3 WHERE task_id=?").get(id),db.prepare("SELECT * FROM hud_public_terminal_archives WHERE task_id=?").get(id));
 assert.deepEqual(db.prepare("SELECT * FROM hud_public_terminal_archive_diagnostics_v3 WHERE task_id=?").get(id),db.prepare("SELECT * FROM hud_public_terminal_archive_diagnostics WHERE task_id=?").get(id));
});
