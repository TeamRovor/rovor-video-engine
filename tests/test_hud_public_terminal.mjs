import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {generateKeyPairSync} from 'node:crypto';
import {handle} from '../integrations/hud-cloud/worker.mjs';
import {createSitesHandler} from '../integrations/hud-cloud/sites-adapter.mjs';
import {startPublicTerminalTask,readPublicTerminalTask,listPublicTerminalTasks,validTerminalRun,validTerminalArtifact,maintainPublicTerminalTasks} from '../integrations/hud-cloud/public-terminal.mjs';

const time=Date.parse('2026-12-25T00:00:00.000Z'),repo='TeamRovor/rovor-video-engine',head='a'.repeat(40);
const privateKey=generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs8',format:'pem'});
function fixture(enabled=1){
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE hud_cloud_workforce_control(id INTEGER PRIMARY KEY,enabled INTEGER);
 INSERT INTO hud_cloud_workforce_control VALUES(1,${enabled});
 CREATE TABLE hud_public_terminal_tasks(id TEXT PRIMARY KEY,operation TEXT NOT NULL,state TEXT NOT NULL,created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,run_id INTEGER,commit_sha TEXT,artifact_id INTEGER,artifact_bytes INTEGER,artifact_digest TEXT,artifact_expires_at INTEGER,error_code TEXT);
 CREATE INDEX terminal_operation ON hud_public_terminal_tasks(operation,created_at);`);
 const DB={prepare(sql){const stmt=db.prepare(sql);let args=[];const handle={bind(...values){args=values;return handle;},
  async first(){return stmt.get(...args)||null;},async all(){return {results:stmt.all(...args)};},async run(){return {meta:{changes:Number(stmt.run(...args).changes)}};}};return handle;}};
 return {db,env:{DB,ROVOR_GITHUB_PATCH_ENABLED:'true',ROVOR_GITHUB_APP_ID:'123',ROVOR_GITHUB_INSTALLATION_ID:'456',
  ROVOR_GITHUB_APP_PRIVATE_KEY:privateKey}};
}
function run(row,overrides={}){
 return {id:123,run_attempt:1,event:'repository_dispatch',head_branch:'main',path:'.github/workflows/business-ops.yml',display_title:'ROVOR terminal / '+row.operation+' / '+row.id,
  repository:{full_name:repo,private:false},head_repository:{full_name:repo},actor:{login:'rovor-cloud-workforce[bot]'},head_sha:head,
  created_at:new Date(time).toISOString(),status:'completed',conclusion:'success',...overrides};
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
   return Response.json({token:'t'.repeat(40),expires_at:new Date(time+3600000).toISOString(),permissions:{...p.permissions,metadata:'read'}},{status:201});
  }
  assert.equal(req.headers.Authorization,'Bearer '+'t'.repeat(40));
  if(url.endsWith('/repos/'+repo))return Response.json({full_name:repo,private:options.privateRepo??false,default_branch:'main',disabled:false,archived:false});
  if(url.endsWith('/dispatches')){
   const p=JSON.parse(req.body);dispatches.push(p);assert.equal(p.event_type,'rovor-public-terminal-v1');
   assert.deepEqual(Object.keys(p.client_payload).sort(),['operation','request_id']);assert.match(p.client_payload.request_id,/^[a-f0-9]{32}$/);
   if(options.uncertain)throw Error('lost network response');
   return new Response(null,{status:204});
  }
  const row=s.db.prepare('SELECT * FROM hud_public_terminal_tasks ORDER BY created_at DESC LIMIT 1').get();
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

test('autonomous brand package runs once on the existing active project and reconciles without browser or inference',async()=>{
 const s=fixture(),gh=github(s);
 s.db.exec(`CREATE TABLE hud_cloud_workforce_series(id INTEGER PRIMARY KEY,active INTEGER,expires_at INTEGER);
 CREATE TABLE hud_project_revisions(id TEXT,revision INTEGER,stage TEXT);
 INSERT INTO hud_cloud_workforce_series VALUES(1,1,${time+86400000*3});`);
 await maintainPublicTerminalTasks(s.env,time,gh.send);assert.equal(gh.dispatches.length,0);
 s.db.prepare('INSERT INTO hud_project_revisions VALUES(?,1,?)').run('a8c81b20-2dd6-4cf6-a839-881339d22901','draft');
 await maintainPublicTerminalTasks(s.env,time,gh.send);assert.equal(gh.dispatches.length,1);
 await maintainPublicTerminalTasks(s.env,time+15000,gh.send);
 assert.equal((await listPublicTerminalTasks(s.env,time+15001)).body.items[0].state,'complete');
 await maintainPublicTerminalTasks(s.env,time+86400000+1,gh.send);assert.equal(gh.dispatches.length,1);
});
