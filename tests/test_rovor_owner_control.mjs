import './test_hud_google_business_access.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handle} from '../integrations/hud-cloud/worker.mjs';
import {buildHudSecretPayload} from '../integrations/hud-cloud/private-worker-secret-payload.mjs';
const now=Date.now(),origin='https://hud.test',R='r'.repeat(40),W='w'.repeat(40),O='o'.repeat(40),SHA='a'.repeat(40),DIGEST='d'.repeat(64);
function setup(){
 const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 const DB={prepare(q){const stmt=sql.prepare(q);let args=[];const handle={bind(...a){args=a;return handle;},
  async first(){return stmt.get(...args)||null;},async all(){return {results:stmt.all(...args)};},
  async run(){return {meta:{changes:Number(stmt.run(...args).changes)}};}};return handle;},
  async batch(stmts){sql.exec('BEGIN');try{const result=[];for(const s of stmts)result.push(await s.run());sql.exec('COMMIT');return result;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const env={DB,HUD_READER_TOKEN:R,HUD_WRITER_TOKEN:W,HUD_OWNER_TOKEN:O,
  ASSETS:{fetch:async request=>{
   assert.equal(new URL(request.url).pathname,'/rovor-repo-source.json');
   return Response.json({source:'reviewed_github_checkout',commit:SHA,mac_required:false,files:{'coordination/TASK-INTAKE.md':{text:'Reviewed source.',truncated:false}}});
  }}};
 const req=(path,{method='GET',cookie='',body=null,requestOrigin=origin,token=null}={})=>new Request(origin+path,{
  method,headers:{Origin:requestOrigin,...(cookie?{Cookie:cookie}:{}),...(token?{Authorization:'Bearer '+token}:{}),
    ...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 return {sql,env,req};
}
function passed(s){
 s.sql.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,actual_model,output,output_sha256,human_review,reviewed_at)
 VALUES('gc-owner-pilot','pilot','Gus','research','Pilot','public prompt',?,'v2',?,'needs_review','gemini-3.5-flash-lite','verified draft',?,'passed',?)`).run(SHA,now,DIGEST,now);
}
async function login(s,token=O){
 const r=await handle(s.req('/login',{method:'POST',body:{token}}),s.env,now);
 assert.equal(r.status,204);const parts=r.headers.getSetCookie();
 return {parts,cookie:parts.filter(x=>!x.includes('Max-Age=0')).map(x=>x.split(';')[0]).join('; ')};
}
test('owner login uses signed expiring HttpOnly cookie; viewer session has no owner authority',async()=>{
 const s=setup(),owner=await login(s);
 assert.equal(owner.parts.length,3);assert.match(owner.parts[2],/^__Host-rovor_chat=; Path=\/; Max-Age=0; Secure; HttpOnly; SameSite=Strict$/);assert(!owner.cookie.includes(O));assert(!owner.cookie.includes(W));
 assert.match(owner.parts[1],/Path=\/api\/hud\/; Max-Age=604800; Secure; HttpOnly; SameSite=Strict/);
 assert.equal((await (await handle(s.req('/api/hud/owner/session',{cookie:owner.cookie}),s.env,now)).json()).owner_authenticated,true);
 assert.equal((await (await handle(s.req('/api/hud/owner/session',{cookie:owner.cookie}),s.env,now+86400001)).json()).owner_authenticated,true);
 assert.equal((await (await handle(s.req('/api/hud/owner/session',{cookie:owner.cookie}),s.env,now+7*86400000+1)).json()).owner_authenticated,false);
 const tampered=owner.cookie.slice(0,-1)+(owner.cookie.endsWith('a')?'b':'a');
 assert.equal((await (await handle(s.req('/api/hud/owner/session',{cookie:tampered}),s.env,now)).json()).owner_authenticated,false);
 const viewer=await login(s,R);assert(viewer.parts.some(x=>x.includes('Max-Age=0')));
 assert.equal((await (await handle(s.req('/api/hud/owner/session',{cookie:viewer.cookie}),s.env,now)).json()).owner_authenticated,false);
});
test('normal HUD access key starts exact bounded work and STOP without separate owner sign-in',async()=>{
 const s=setup(),owner=await login(s,R);
 const act=(body,extra={})=>handle(s.req('/api/hud/owner/workforce',{method:'POST',cookie:owner.cookie,body,...extra}),s.env,now);
 const start={action:'start',confirm:'authorize_7_day_discovery'};
 assert.equal((await act(start)).status,409);
 passed(s);
 assert.equal((await act({action:'start'})).status,400);
 assert.equal((await act({...start,source_commit:'b'.repeat(40)})).status,400);
 assert.equal((await act(start,{requestOrigin:'https://evil.test'})).status,403);
 const r=await act(start);assert.equal(r.status,200);assert.equal((await r.json()).recurring_authorized,true);
 const series=s.sql.prepare('SELECT * FROM hud_cloud_workforce_series').get();assert.equal(series.source_commit,SHA);assert.equal(series.active,1);
 const stopped=await act({action:'stop'});assert.equal(stopped.status,200);
 assert.equal(s.sql.prepare('SELECT enabled FROM hud_cloud_workforce_control').get().enabled,0);
 assert.equal(s.sql.prepare('SELECT active FROM hud_cloud_workforce_series').get().active,0);
});
test('normal browser gets only workforce operations, service bearers and credentials remain protected',async()=>{
 const s=setup(),viewer=await login(s,R);passed(s);
 const body={action:'start',confirm:'authorize_7_day_discovery'};
 assert.equal((await handle(s.req('/api/hud/owner/workforce',{method:'POST',token:R,body}),s.env,now)).status,403);
 assert.equal((await handle(s.req('/api/hud/owner/workforce',{method:'POST',token:W,body}),s.env,now)).status,401);
 const review={job_id:'gc-owner-pilot',verdict:'passed',output_sha256:DIGEST};
 assert.equal((await handle(s.req('/api/hud/workforce/review',{method:'POST',token:R,body:review}),s.env,now)).status,403);
 assert.equal((await handle(s.req('/api/hud/owner/github-patch',{method:'POST',cookie:viewer.cookie,body:{confirm:'authorize_draft_pr',job_id:'gc-owner-pilot',output_sha256:DIGEST}}),s.env,now)).status,403);
 assert.throws(()=>buildHudSecretPayload({ROVOR_HUD_READER_TOKEN:R,ROVOR_HUD_WRITER_TOKEN:W,ROVOR_HUD_OWNER_TOKEN:R}));
 assert.equal(buildHudSecretPayload({ROVOR_HUD_READER_TOKEN:R,ROVOR_HUD_WRITER_TOKEN:W,ROVOR_HUD_OWNER_TOKEN:O}).HUD_OWNER_TOKEN,O);
});
test('normal HUD browser can review exact results without an owner key; no bearer or cross-site authority',async()=>{
 const s=setup();passed(s);
 s.sql.prepare("UPDATE hud_cloud_workforce_jobs SET human_review='not_recorded',reviewed_at=NULL WHERE id='gc-owner-pilot'").run();
 const review={job_id:'gc-owner-pilot',verdict:'passed',output_sha256:DIGEST};
 const decision=(cookie='',token=null,requestOrigin=origin)=>handle(s.req('/api/hud/workforce/review',{method:'POST',cookie,token,body:review,requestOrigin}),s.env,now);
 const state=()=>({...s.sql.prepare("SELECT human_review,reviewed_at FROM hud_cloud_workforce_jobs WHERE id='gc-owner-pilot'").get()});
 delete s.env.HUD_OWNER_TOKEN;const viewer=await login(s,R);
 assert.equal((await (await handle(s.req('/api/hud/owner/session',{cookie:viewer.cookie}),s.env,now)).json()).owner_authenticated,false);
 assert.equal((await decision('',R)).status,403);
 assert.equal((await decision(viewer.cookie,null,'https://evil.test')).status,403);
 assert.deepEqual(state(),{human_review:'not_recorded',reviewed_at:null});
 assert.equal((await decision(viewer.cookie)).status,200);
 assert.deepEqual(state(),{human_review:'passed',reviewed_at:now});
 assert.equal((await decision(viewer.cookie)).status,409,'review remains first-write-only');
});

test('owner can close an expired authorized hosted attempt as unknown without retry, PASS, or opening STOP',async()=>{
 const s=setup(),owner=await login(s),viewer=await login(s,R);
 const id='gc-unknown-hosted',old=now-180000,expiry=now-60000;
 s.sql.prepare(`INSERT INTO hud_cloud_workforce_jobs
 (id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,error_code)
 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id,'fixture','Hank','research','Unknown result','fixture',SHA,'v2',old,old,expiry,'uncertain','hosted_claim_expired');
 s.sql.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'a'.repeat(64),expiry,'groq/model','groq','model','fixture-connection',old+1000);
 const request=(cookie=owner.cookie,body={action:'close_uncertain',job_id:id,confirm:'close_unknown_without_replay'},extra={})=>
  handle(s.req('/api/hud/owner/workforce',{method:'POST',cookie,body,...extra}),s.env,now);
 const status=async()=>await(await handle(s.req('/api/hud/workforce/status',{cookie:owner.cookie}),s.env,now)).json();
 assert.equal((await status()).items.find(x=>x.id===id).hosted_uncertain_closable,1);
 assert.equal((await request('',undefined,{token:R})).status,403);
 assert.equal((await request(owner.cookie,{action:'close_uncertain',job_id:id})).status,400);
 assert.equal((await request(owner.cookie,undefined,{requestOrigin:'https://evil.test'})).status,403);
 s.sql.exec('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1');
 assert.equal((await request()).status,409);
 s.sql.exec('UPDATE hud_cloud_workforce_control SET enabled=0 WHERE id=1');
 s.sql.prepare('UPDATE hud_hosted_workforce_claims SET expires_at=? WHERE job_id=?').run(now+1,id);
 assert.equal((await request()).status,409);
 s.sql.prepare('UPDATE hud_hosted_workforce_claims SET expires_at=?,authorized_at=NULL WHERE job_id=?').run(expiry,id);
 assert.equal((await request()).status,409);
 s.sql.prepare('UPDATE hud_hosted_workforce_claims SET authorized_at=? WHERE job_id=?').run(old+1000,id);
 const response=await request(viewer.cookie);assert.equal(response.status,200);
 assert.deepEqual(await response.json(),{job_id:id,state:'failed',inference_outcome:'unknown',closed_at:now,replayed:false,stop_preserved:true});
 const audit=s.sql.prepare('SELECT * FROM hud_hosted_uncertain_closures WHERE job_id=?').get(id);
 assert.equal(audit.original_state,'uncertain');assert.equal(audit.original_error_code,'hosted_claim_expired');assert.equal(audit.original_finished_at,expiry);
 const check=await status();assert.equal(check.enabled,false);assert.equal(check.recurring_execution_authorized,false);
 assert.equal(check.admission.rolling_day_attempts,1);assert.equal(check.start_readiness.queue_clear,true);
 const saved=await(await handle(s.req('/api/hud/workforce/draft/'+id,{cookie:owner.cookie}),s.env,now)).json();
 assert.equal(saved.state,'failed');assert.equal(saved.human_review,'not_recorded');assert.equal(saved.unknown_closed_at,now);assert.equal(saved.output,null);
 assert.equal(s.sql.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_usage').get().n,0);
 assert.equal((await request()).status,409);
});

test('owner can close expired running Walter claim while stopped, but never another active attempt',async()=>{
 const s=setup(),owner=await login(s),id='wr-gc-fixture',old=now-180000;
 s.sql.prepare(`INSERT INTO hud_cloud_workforce_jobs
 (id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,state)
 VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(id,'gc-fixture','Walter','code_review','Review pending','fixture',SHA,'v2',old,old,'running');
 s.sql.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'b'.repeat(64),now-1,'groq/model','groq','model','fixture',old+1000);
 const read=await(await handle(s.req('/api/hud/workforce/status',{cookie:owner.cookie}),s.env,now)).json();
 assert.equal(read.items.find(x=>x.id===id).hosted_uncertain_closable,1);
 s.sql.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').run(SHA,old,now+60000);
 const body={action:'close_uncertain',job_id:id,confirm:'close_unknown_without_replay'};
 const act=()=>handle(s.req('/api/hud/owner/workforce',{method:'POST',cookie:owner.cookie,body}),s.env,now);
 assert.equal((await act()).status,409);
 s.sql.exec('UPDATE hud_cloud_workforce_series SET active=0 WHERE id=1');
 assert.equal((await act()).status,200);
 const audit=s.sql.prepare('SELECT * FROM hud_hosted_uncertain_closures WHERE job_id=?').get(id);
 assert.equal(audit.original_state,'running');assert.equal(audit.original_finished_at,null);
 assert.equal(s.sql.prepare('SELECT finished_at FROM hud_cloud_workforce_jobs WHERE id=?').get(id).finished_at,now);
});

test('owner cancels only a currently queued scoped job, preserves STOP and immutable attempt history',async()=>{
 const s=setup(),owner=await login(s),viewer=await login(s,R),old=now-180000;
 const add=(id,task=id,state='queued')=>s.sql.prepare(`INSERT INTO hud_cloud_workforce_jobs
   (id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state)
   VALUES(?,?,?,?,?,?,?,?,?,?)`).run(id,task,'Hank','research','Actual fixture work','public fixture',SHA,'v2',old,state);
 const source='gc-patch-src-fixture',canonical='gc-canonical-fixture',discovery='gc-rec-fixture',legacy='gc-legacy-fixture',walter='wr-gc-patch-src-fixture',active='gc-rec-active',claimed='gc-rec-claimed';
 add(source);add(canonical);add(discovery,'cloud-discovery-issue-12');add(legacy);add(walter);add(active,'cloud-discovery-issue-13','running');add(claimed,'cloud-discovery-issue-14');
 s.sql.prepare('INSERT INTO hud_owner_canonical_assignments VALUES(?,?,?)').run(canonical,DIGEST,old);
 s.sql.prepare('INSERT INTO hud_github_patch_task_sources VALUES(?,?,?,?,?,?,?,?,?)').run(source,'public.css',SHA,SHA,DIGEST,'public source',1,1,old);
 s.sql.prepare('INSERT INTO hud_github_patch_chat_edits VALUES(?,?,?,?,?,NULL)').run(source,'e'.repeat(64),'f'.repeat(64),'header',old);
 s.sql.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(claimed,'c'.repeat(64),now+60000,'groq/example','groq','example','fixture',null);
 s.sql.prepare('INSERT INTO hud_hosted_retry_history VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(source,'b'.repeat(64),'groq/example','groq','fixture','example',old-1000,old+1000,old,old+5000,old+10000);
 s.sql.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').run(SHA,old,now+86400000);
 s.sql.exec('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1');
 const act=(id=source,cookie=owner.cookie,extra={})=>handle(s.req('/api/hud/owner/workforce',{method:'POST',cookie,body:{action:'cancel_queued',job_id:id,confirm:'cancel_one_queued_assignment'},...extra}),s.env,now);
 const status=async()=>await(await handle(s.req('/api/hud/workforce/status',{cookie:owner.cookie}),s.env,now)).json();
 const before=await status(),byId=id=>before.items.find(x=>x.id===id);
 assert.equal(byId(source).owner_queue_cancel_ready,1);assert.equal(byId(canonical).owner_queue_cancel_ready,1);assert.equal(byId(discovery).owner_queue_cancel_ready,1);
 for(const id of [legacy,active,claimed])assert.equal(byId(id).owner_queue_cancel_ready,0);
 assert.equal((await act(source,'',{token:R})).status,403);
 assert.equal((await act(source,owner.cookie,{requestOrigin:'https://evil.test'})).status,403);
 assert.equal((await act(source,owner.cookie,{body:{action:'cancel_queued',job_id:source}})).status,400);
 for(const id of [legacy,walter,active,claimed,'gc-missing'])assert.equal((await act(id)).status,409);
 const r=await act(source,viewer.cookie);assert.equal(r.status,200);assert.deepEqual(await r.json(),{job_id:source,state:'failed',error_code:'owner_cancelled_before_claim',cancelled_at:now,no_new_claim:true,replayed:false});
 const check=await(await handle(s.req('/api/hud/workforce/draft/'+source,{cookie:owner.cookie}),s.env,now)).json();
 assert.equal(check.state,'failed');assert.equal(check.error_code,'owner_cancelled_before_claim');assert.equal(check.finished_at,now);assert.equal(check.owner_queue_cancel_ready,0);
 assert.equal(check.human_review,'not_recorded');assert.equal(check.output,null);
 assert.equal(s.sql.prepare('SELECT cancelled_at FROM hud_github_patch_chat_edits WHERE job_id=?').get(source).cancelled_at,now);
 assert.equal(s.sql.prepare('SELECT COUNT(*) n FROM hud_hosted_retry_history WHERE job_id=?').get(source).n,1);
 const after=await status();assert.equal(after.enabled,true);assert.equal(after.recurring_execution_authorized,true);assert.equal(after.admission.rolling_day_attempts,before.admission.rolling_day_attempts);
 assert.equal(after.items.find(x=>x.id===canonical).state,'queued');assert.equal(after.items.find(x=>x.id===discovery).state,'queued');assert.equal(after.items.find(x=>x.id===active).state,'running');
 assert.equal((await act()).status,409);assert.equal((await act(canonical)).status,200);
 // Cancelling a standing discovery also does not change its identity for refill.
 assert.equal((await act(discovery)).status,200);assert.equal(s.sql.prepare('SELECT task_id FROM hud_cloud_workforce_jobs WHERE id=?').get(discovery).task_id,'cloud-discovery-issue-12');
});

test('one-use access link restores a currently signed-in browser without another login',async()=>{
 const s=setup(),viewer=await login(s,R),origin='https://rovor-hud-telemetry.rovordigital.workers.dev';
 const token='a'.repeat(64),digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
 s.sql.prepare('INSERT INTO hud_owner_access_links(digest,issued_at,expires_at) VALUES(?,?,?)').run(digest,now,now+900000);
 const send=(cookie=viewer.cookie,value=token,headers={},at=now)=>handle(new Request(origin+'/api/hud/access/continue',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Sec-Fetch-Site':'same-origin',...headers},body:JSON.stringify({token:value})}),s.env,at);
 const page=await handle(new Request(origin+'/access/continue'),s.env,now);
 assert.equal(page.status,200);assert.match(await page.text(),/location.hash.slice/);assert.equal(page.headers.get('Cache-Control'),'no-store');
 assert.equal((await send('')).status,403);
 assert.equal((await send(viewer.cookie,token,{Origin:'https://evil.test'})).status,403);
 assert.equal((await send(viewer.cookie,token,{'Sec-Fetch-Site':'cross-site'})).status,403);
 assert.equal((await send(viewer.cookie,token,{Authorization:'Bearer '+R})).status,403);
 assert.equal((await send(viewer.cookie,'b'.repeat(64))).status,410);
 assert.equal((await send(viewer.cookie,[token])).status,400);
 assert.equal((await send(viewer.cookie,token,{},now+900000)).status,410);
 assert.equal(s.sql.prepare('SELECT consumed_at FROM hud_owner_access_links').get().consumed_at,null);
 const [a,b]=await Promise.all([send(),send()]);
 assert.deepEqual([a.status,b.status].sort(),[204,410]);
 const result=a.status===204?a:b;
 const fresh=result.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
 assert(!fresh.includes(token));assert(!fresh.includes(O));assert(!fresh.includes(W));
 const check=await handle(new Request(origin+'/api/hud/owner/session',{headers:{Cookie:fresh}}),s.env,now);
 assert.equal((await check.json()).owner_authenticated,true);
 assert.equal((await send()).status,410);
});

test('explicit continuous owner authorization extends current series in place; STOP still revokes',async()=>{
 const s=setup(),browser=await login(s,R);passed(s);
 const act=(body,at=now)=>handle(s.req('/api/hud/owner/workforce',{method:'POST',cookie:browser.cookie,body}),s.env,at);
 const finite={action:'start',confirm:'authorize_7_day_discovery'};
 const ongoing={action:'start',confirm:'authorize_continuous_until_stop'};
 assert.equal((await act(finite)).status,200);
 const before=s.sql.prepare('SELECT * FROM hud_cloud_workforce_series WHERE id=1').get();
 s.sql.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
  VALUES('gc-test-queued','test','Gus','research','Existing work','public scope',?,'v2',?,'queued','not_recorded')`).run(SHA,now);
 assert.equal((await act({action:'start',confirm:'auto_renew'})).status,400);
 const r=await act(ongoing,now+1000);assert.equal(r.status,200);const result=await r.json();
 assert.equal(result.continuous_until_stop,true);
 const after=s.sql.prepare('SELECT * FROM hud_cloud_workforce_series WHERE id=1').get();
 assert.equal(after.approved_at,before.approved_at);assert.equal(after.source_commit,before.source_commit);
 assert(after.expires_at>before.expires_at+365*86400000);
 assert.equal(s.sql.prepare("SELECT state FROM hud_cloud_workforce_jobs WHERE id='gc-test-queued'").get().state,'queued');
 assert.equal((await act({action:'stop'},now+2000)).status,200);
 assert.equal(s.sql.prepare('SELECT active FROM hud_cloud_workforce_series WHERE id=1').get().active,0);
 assert.equal(s.sql.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').get().enabled,0);
});
test('continuous owner grant requires an explicit recognized confirmation and exact prior PASS',async()=>{
 const s=setup(),browser=await login(s,R);
 const ongoing={action:'start',confirm:'authorize_continuous_until_stop'};
 const act=body=>handle(s.req('/api/hud/owner/workforce',{method:'POST',cookie:browser.cookie,body}),s.env,now);
 assert.equal((await act(ongoing)).status,409);
 passed(s);
 const r=await act(ongoing);assert.equal(r.status,200);assert.equal((await r.json()).continuous_until_stop,true);
});

test('Google Workspace business status is owner-browser-only, read-only and fails closed without credentials',async()=>{
 const s=setup(),owner=await login(s),viewer=await login(s,R);
 const path='/api/hud/owner/google-business/status';
 let calls=0;const fetcher=async()=>{calls++;throw Error('unexpected upstream request');};
 const get=(options={},target=path)=>handle(s.req(target,options),s.env,now,fetcher);
 assert.equal((await get({cookie:viewer.cookie})).status,403);
 assert.equal((await get({token:R})).status,403);
 assert.equal((await get({token:W})).status,401);
 assert.equal((await get()).status,401);
 const cross=s.req(path,{cookie:owner.cookie});cross.headers.set('Sec-Fetch-Site','cross-site');
 assert.equal((await handle(cross,s.env,now,fetcher)).status,403);
 const result=await get({cookie:owner.cookie});
 assert.equal(result.status,200);assert.equal(result.headers.get('Cache-Control'),'no-store');
 const body=await result.json();assert.equal(body.state,'authorization_required');assert.equal(body.account_verified,false);
 assert.equal(body.services.length,8);assert(body.services.every(x=>x.state==='authorization_required'));
 assert.equal((await get({cookie:owner.cookie},path+'?scope=full')).status,400);
 assert.equal(calls,0);
});
