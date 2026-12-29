import {CLIENT_QUOTE_PROJECT,CLIENT_QUOTE_JOB,CLIENT_QUOTE_PATH,CLIENT_QUOTE_SHA256,CLIENT_QUOTE_BYTES,clientQuoteWorkbookBytes,clientQuoteTemplateReference,clientQuoteTemplateFile} from '../integrations/hud-cloud/client-quote-workbook.mjs';
import {SOCIAL_CONTENT_COPY_JOB,SOCIAL_CONTENT_COPY_TASK,WEBSITE_COPY_DISCLAIMER,renderWebsitePreview} from '../integrations/hud-cloud/project-website-preview.mjs';
import {verifyProjectPacket} from '../tools/rovor-private-live-readback.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {projectCapacityLinksSql,archivedObjectiveLinkSql} from '../integrations/hud-cloud/project-link-capacity.mjs';
import {projectDeliveryPacket} from '../integrations/hud-cloud/project-delivery-packet.mjs';
import {renderProjectPacketIndex} from '../integrations/hud-cloud/project-packet-index.mjs';
import {prepareProjectZip} from '../dashboard/command-center/native-v8-9/chat-autonomy.mjs';
const project='a8c81b20-2dd6-4cf6-a839-881339d22901',other='a8c81b20-2dd6-4cf6-a839-881339d22911';
const doc='a8c81b20-2dd6-4cf6-a839-881339d22921',otherDoc='a8c81b20-2dd6-4cf6-a839-881339d22922';
const now=1798161000000,hash=b=>createHash('sha256').update(b).digest('hex');
const output=Buffer.from('Actual saved employee handoff — keep the scope factual.\n');
const document=Buffer.from('Exact linked private text\n');
const terminal='b'.repeat(32);
// Exact small existing ZIP fixture with one plain text member.
const archive=Buffer.from('UEsDBBQAAAAAAAAAIQCCidH3BQAAAAUAAAAIAAAAZGVtby50eHRIZWxsb1BLAQIUAxQAAAAAAAAAIQCCidH3BQAAAAUAAAAIAAAAAAAAAAAAAACAAQAAAABkZW1vLnR4dFBLBQYAAAAAAQABADYAAAArAAAAAAA=','base64');
function fixture(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 const p=sqlite.prepare(`INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,artifact_id,artifact_sha256,updated_at)
 VALUES(?,1,?,'ROVOR delivery project','Deliver a private website package','Review saved outputs','high','active','[{"title":"Intake","done":true}]',?,?,?)`);
 p.run(project,'project-fixture','gc-delivery',hash(output),now-3000);p.run(other,'private-unrelated',null,null,now-4000);
 const job=sqlite.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,human_review,reviewed_at)
 VALUES(?,?,'Jane','plan','A project output','SENSITIVE PROMPT',?,'v2',?,?,?,'needs_review','free-model',?,?,?,?)`);
 const receipt=sqlite.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)');
 const link=sqlite.prepare('INSERT INTO hud_project_assignment_links(project_id,job_id,linked_at) VALUES(?,?,?)');
 for(const [id,body,state,linked,usage] of [
  ['gc-delivery',output,'passed',true,true],['gc-draft',Buffer.from('Draft result'),'not_recorded',true,true],
  ['gc-unverified',Buffer.from('UNVERIFIED PRIVATE RESULT'),'not_recorded',true,false],
  ['gc-rejected',Buffer.from('REJECTED PRIVATE RESULT'),'failed',true,true],
  ['gc-unrelated',Buffer.from('UNRELATED PRIVATE RESULT'),'passed',false,true]
 ]){
  const sha=hash(body);job.run(id,id,'a'.repeat(40),now-3000,now-2000,now-1000,body.toString(),sha,state,state==='not_recorded'?null:now);
  if(usage)receipt.run(id,sha,'groq','groq/free-model','free-model',20,45,now-1000,'req-'+id,0);
  if(linked)link.run(project,id,now-3000);
 }
 const docs=sqlite.prepare('INSERT INTO hud_owner_documents(id,name,bytes,sha256,content_b64,created_at) VALUES(?,?,?,?,?,?)');
 docs.run(doc,'client-intake.md',document.length,hash(document),document.toString('base64'),now-2000);
 const unlinked=Buffer.from('UNRELATED PRIVATE DOCUMENT');docs.run(otherDoc,'other.txt',unlinked.length,hash(unlinked),unlinked.toString('base64'),now-2000);
 sqlite.prepare('INSERT INTO hud_project_document_links VALUES(?,?,?,?)').run(project,doc,hash(document),now-1000);
 sqlite.prepare(`INSERT INTO hud_public_terminal_tasks_v4(id,operation,state,created_at,updated_at,artifact_id,artifact_bytes,artifact_digest)
 VALUES(?,'website_starter_kit','complete',?,?,?,?,?)`).run(terminal,now-2000,now-1000,1,archive.length,'sha256:'+hash(archive));
 sqlite.prepare(`INSERT INTO hud_public_terminal_archives_v4(task_id,artifact_id,sha256,bytes,attempts,next_at,state,saved_at,content_b64)
 VALUES(?,?,?,?,1,?,'saved',?,?)`).run(terminal,1,hash(archive),archive.length,now-1000,now-1000,archive.toString('base64'));
 const db={prepare(sql){assert.match(sql,/^(?:SELECT|WITH) /);const stmt=sqlite.prepare(sql);return {bind(...args){return {all:()=>({results:stmt.all(...args)})}}};},
  async batch(q){sqlite.exec('BEGIN');try{const r=q.map(x=>x.all());sqlite.exec('COMMIT');return r;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
 return {sqlite,db};
}
function members(b){
 const out=new Map();let off=0;
 while(b.readUInt32LE(off)===0x04034b50){
  assert.equal(b.readUInt16LE(off+8),0);
  const n=b.readUInt16LE(off+26),x=b.readUInt16LE(off+28),size=b.readUInt32LE(off+18),name=b.subarray(off+30,off+30+n).toString(),start=off+30+n+x;
  out.set(name,b.subarray(start,start+size));off=start+size;
 }
 assert.equal(b.readUInt32LE(off),0x02014b50);return out;
}
test('actual current project snapshot packages exact linked files and hosted results plus manifest, without mutating D1',async()=>{
 const f=fixture(),r=await projectDeliveryPacket(f.db,project,1,now,true);
 assert(r instanceof Response);assert.equal(r.status,200);assert.equal(r.headers.get('Content-Type'),'application/zip');
 const b=Buffer.from(await r.arrayBuffer());assert.equal(r.headers.get('X-ROVOR-Packet-SHA256'),hash(b));
 const m=members(b),manifest=JSON.parse(m.get('MANIFEST.json').toString());
 const index=m.get('START-HERE.html').toString();
 assert.match(index,/Your project files/);assert.match(index,/Website starter kit/);assert.match(index,/Saved employee drafts/);
 assert.doesNotMatch(index,/<script|https?:\/\/|SENSITIVE PROMPT|UNRELATED PRIVATE/);
 for(const match of index.matchAll(/href="([^"]+)"/g))assert(m.has(match[1]),'offline index links only packaged files');
 assert.equal([...index.matchAll(/href="([^"]+)"/g)].length,manifest.entries.length-1,'every packaged project member gets a human-readable link');
 assert.equal(manifest.entries.find(e=>e.kind==='project_file_index').sha256,hash(m.get('START-HERE.html')));
 assert.deepEqual(m.get('employee/gc-delivery.txt'),output);assert.deepEqual(m.get('documents/'+doc+'.md'),document);
 assert.deepEqual(m.get('terminal/'+terminal+'.zip'),archive);
 assert(m.get('PROJECT-BRIEF.txt').toString().includes('Deliver a private website package'));
 assert.equal(manifest.verified_employee_results,2);
 assert.equal(manifest.entries.filter(x=>x.job_id==='gc-delivery').length,1);
 assert.equal(manifest.entries.find(x=>x.job_id==='gc-draft').review,'unreviewed_draft');
 assert.equal(manifest.entries.find(x=>x.job_id==='gc-delivery').hosted_receipt.cost_usd,0);
 for(const e of manifest.entries){assert.equal(hash(m.get(e.path)),e.sha256);assert.equal(m.get(e.path).length,e.bytes);}
 assert.deepEqual(manifest.omitted.map(x=>x.id).sort(),['gc-rejected','gc-unverified']);
 for(const forbidden of ['SENSITIVE PROMPT','UNVERIFIED PRIVATE RESULT','REJECTED PRIVATE RESULT','UNRELATED PRIVATE RESULT','UNRELATED PRIVATE DOCUMENT'])
  assert(!b.includes(Buffer.from(forbidden)));
 assert.deepEqual(b,Buffer.from(await (await projectDeliveryPacket(f.db,project,1,now,true)).arrayBuffer()));
 assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,5);
});
test('archived failed objective links do not crowd out existing verified project files',async()=>{
 const f=fixture(),d=f.sqlite;
 for(let i=0;i<15;i++){
  const id='gc-objective-'+String(i).padStart(40,'0');
  d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,error_code) VALUES(?,?,'Saul','plan','past','past',?,'v2',?,?,?,'failed','invalid_receipt')").run(id,'past-'+i,'a'.repeat(40),now-3000,now-2000,now-1000);
  d.prepare("INSERT INTO hud_project_objective_assignments(job_id,project_id,project_revision,series_approved_at,objective,task_id,task_revision,source_commit,canonical_job_id,validated_release_sha,queued_at) VALUES(?,?,1,?,'win-qualified-clients',?,'v2',?,?,?,?)").run(id,project,now-4000,'past-'+i,'a'.repeat(40),'gc-old-'+i,'a'.repeat(40),now-3000);
  d.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(project,id,now-3000);
 }
 const r=await projectDeliveryPacket(f.db,project,1,now,true);assert.equal(r.status,200);
 const m=members(Buffer.from(await r.arrayBuffer()));assert.deepEqual(m.get('employee/gc-delivery.txt'),output);
 assert(m.has('employee/gc-draft.txt'));assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_project_assignment_links').get().n,19);
});
test('Walter does not exhaust project capacity on definitively failed supervisor and other noncanonical assignments',async()=>{
 const f=fixture(),d=f.sqlite,count=()=>Object.values(d.prepare(projectCapacityLinksSql).get(project))[0],initial=count();
 const put=d.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,error_code) VALUES(?,?,'Saul','plan','past','past',?,'v2',?,?,?,?,?)");
 for(let i=0;i<15;i++){
  const id='gc-correction-fixture-'+i,reason=['invalid_receipt','chat_upstream_failed'][i%2];
  put.run(id,'correction-fixture-'+i,'a'.repeat(40),now-3000,now-2000,now-1000,'failed',reason);
  d.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(project,id,now-3000);
 }
 assert.equal(count(),initial,'settled noncanonical failures never consume live slots');
 const add=(id,state,reason)=>{put.run(id,id,'a'.repeat(40),now-3000,now-2000,now-1000,state,reason);d.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(project,id,now-3000);};
 add('gc-unknown-fixture','failed','unclassified_failure');
 add('gc-rate-limited-fixture','failed','chat_rate_limited');
 add('gc-uncertain-fixture','uncertain','sandbox_attempt_unconfirmed');
 add('gc-receipted-fixture','failed','invalid_receipt');
 d.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,0)').run('gc-receipted-fixture','e'.repeat(64),'groq','groq/free-model','free-model',20,45,now-1000,'receipt-fixture');
 assert.equal(count(),initial+4,'retryable, uncertain, unclassified or receipted failed work stays reserved');
 const archived=d.prepare('SELECT COUNT(*) n FROM hud_project_assignment_links l WHERE l.project_id=? AND '+archivedObjectiveLinkSql('l')).get(project).n;
 assert(archived>=15);assert.equal(d.prepare('SELECT COUNT(*) n FROM hud_project_assignment_links').get().n,23,'retain every historical project link');
 const packet=await projectDeliveryPacket(f.db,project,1,now,true);assert.equal(packet.status,200);
 assert.deepEqual(members(Buffer.from(await packet.arrayBuffer())).get('employee/gc-delivery.txt'),output);
});
test('unrelated project cannot collect ROVOR outputs, archives or owner documents and stale revision is rejected',async()=>{
 const f=fixture(),r=await projectDeliveryPacket(f.db,other,1,now),m=members(Buffer.from(await r.arrayBuffer()));
 assert.deepEqual([...m.keys()],['START-HERE.html','README.txt','MANIFEST.json','PROJECT-BRIEF.txt']);
 assert.equal((await projectDeliveryPacket(f.db,project,2,now)).status,409);
 assert.equal((await projectDeliveryPacket(f.db,'invalid',1,now)).status,400);
});
test('a mutated output, document or archive independently fails closed rather than packaging changed bytes',async()=>{
 for(const sql of ["UPDATE hud_cloud_workforce_jobs SET output=output||' ' WHERE id='gc-delivery'",
  "UPDATE hud_owner_documents SET content_b64='dGFtcGVyZWQ=' WHERE id='"+doc+"'",
  "UPDATE hud_public_terminal_archives_v4 SET content_b64='dGFtcGVyZWQ='"]){
  const f=fixture();f.sqlite.exec(sql);const r=await projectDeliveryPacket(f.db,project,1,now,true);assert.equal(r.status,409,sql);
 }
});
test('removed owner document is not included; unavailable linkage is explicitly counted',async()=>{
 const f=fixture();f.sqlite.prepare("UPDATE hud_owner_documents SET deleted_at=?,name='',content_b64='',bytes=0 WHERE id=?").run(now,doc);
 const r=await projectDeliveryPacket(f.db,project,1,now,true),m=members(Buffer.from(await r.arrayBuffer()));
 assert(!m.has('documents/'+doc+'.md'));assert.equal(JSON.parse(m.get('MANIFEST.json')).unavailable_document_links,1);
});

 test('ordinary project access creates usable packet without reading owner-only document table',async()=>{
 const f=fixture(),prepare=f.db.prepare;f.db.prepare=sql=>{assert.doesNotMatch(sql,/hud_owner_documents|hud_project_document_links/);return prepare(sql);};
 const r=await projectDeliveryPacket(f.db,project,1,now);assert.equal(r.status,200);const m=members(Buffer.from(await r.arrayBuffer()));assert(m.has('employee/gc-delivery.txt'));assert(m.has('terminal/'+terminal+'.zip'));assert(!m.has('documents/'+doc+'.md'));assert.equal(JSON.parse(m.get('MANIFEST.json').toString()).owner_document_access,false);
 const bytes=Buffer.from(await (await projectDeliveryPacket(f.db,project,1,now)).arrayBuffer()),detail={project:{id:project,revision:1,artifact:{id:'gc-delivery',sha256:hash(output)}},assignments:[{id:'gc-delivery',output_sha256:hash(output),state:'needs_review'},{id:'gc-draft',output_sha256:hash(Buffer.from('Draft result')),state:'needs_review'}],terminal_files:[{id:terminal,sha256:hash(archive),bytes:archive.length}]};
 const proof=verifyProjectPacket(bytes,detail);assert.deepEqual(proof,{verified:true,employee_files:2,terminal_files:1,bytes:bytes.length});
 const tamper=Buffer.from(bytes);tamper[tamper.indexOf(output)]^=1;assert.throws(()=>verifyProjectPacket(tamper,detail),/private_project_packet_unverified/);
});

test('raster kit exact private archive is included in the linked project delivery packet',async()=>{
 const f=fixture();
 f.sqlite.prepare("UPDATE hud_public_terminal_tasks_v4 SET operation='brand_raster_kit' WHERE id=?").run(terminal);
 const r=await projectDeliveryPacket(f.db,project,1,now,true),m=members(Buffer.from(await r.arrayBuffer()));
 assert.deepEqual(m.get('terminal/'+terminal+'.zip'),archive);
 assert.equal(JSON.parse(m.get('MANIFEST.json')).entries.find(x=>x.path==='terminal/'+terminal+'.zip').operation,'brand_raster_kit');
});

test('inquiry response kit counts only actual digest-verified project packet bytes and all public categories',async()=>{
 const id='gc-biz-inquiry-response-kit-v1';
 for(const complete of [true,false]){
  const f=fixture(),body=Buffer.from(complete?'Website\nBranding\nSocial & content\nAdvertising & local presence\nCustomer experience\nComplete digital renovation\nNot sure yet':'Website only'),sha=hash(body);
  f.sqlite.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,human_review)
   VALUES(?,?,'Saul','plan','Inquiry response kit','Public task',?,'v2',?,?,?,'needs_review','free-model',?,?,'not_recorded')`).run(id,id,'a'.repeat(40),now-3000,now-2000,now-1000,body.toString(),sha);
  f.sqlite.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,0)').run(id,sha,'groq','groq/free-model','free-model',20,45,now-1000,'actual-kit-fixture');
  f.sqlite.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(project,id,now-3000);
  const bytes=Buffer.from(await (await projectDeliveryPacket(f.db,project,1,now)).arrayBuffer());
  const detail={project:{id:project,revision:1,artifact:{id:'gc-delivery',sha256:hash(output)}},assignments:[{id:'gc-delivery',output_sha256:hash(output),state:'needs_review'},{id:'gc-draft',output_sha256:hash(Buffer.from('Draft result')),state:'needs_review'},{id,output_sha256:sha,state:'needs_review'}],terminal_files:[{id:terminal,sha256:hash(archive),bytes:archive.length}]};
  assert.deepEqual(verifyProjectPacket(bytes,detail).inquiry_kit,{verified:true,complete_categories:complete});
 }
});

test('private packet turns exact authorized Social & content copy into separately verified editable HTML',async()=>{
 const f=fixture(),id=SOCIAL_CONTENT_COPY_JOB,model='free-model',commit='a'.repeat(40);
 const copy={version:1,headline:'Social & content that communicates clearly',subheadline:'Plan creative content around your business goals.',services:[{title:'Content planning',description:'Clarify priorities and formats.'},{title:'Creative delivery',description:'Prepare cohesive assets for review.'},{title:'Refinement',description:'Discuss feedback before the next step.'}],cta:'Discuss your project',disclaimer:WEBSITE_COPY_DISCLAIMER};
 const outputBytes=Buffer.from(JSON.stringify(copy)),sha=hash(outputBytes);
 f.sqlite.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,human_review)
 VALUES(?,?,'Jane','plan','Social copy','Public task',?,'v2',?,?,?,'needs_review',?,?,?,'not_recorded')`).run(id,SOCIAL_CONTENT_COPY_TASK,commit,now-3000,now-2000,now-1000,model,outputBytes.toString(),sha);
 f.sqlite.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,0)').run(id,sha,'groq','groq/'+model,model,20,45,now-1000,'exact-social-receipt');
 f.sqlite.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(project,id,now-3000);
 const read=async()=>Buffer.from(await (await projectDeliveryPacket(f.db,project,1,now)).arrayBuffer());
 assert(!members(await read()).has('website/social-content.html'),'receipt without authorized claim cannot render');
 f.sqlite.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'e'.repeat(64),now+1000,'groq/'+model,'groq',model,'fixture',now-2000);
 const packet=await read(),m=members(packet),html=m.get('website/social-content.html');
 assert.deepEqual(html,Buffer.from(renderWebsitePreview(copy,{job_id:id,output_sha256:sha,source_commit:commit})));
 assert.match(html.toString(),/Social &amp; content/);assert.doesNotMatch(html.toString(),/<script|<form|<iframe/i);
 const detail={project:{id:project,revision:1,artifact:{id:'gc-delivery',sha256:hash(output)}},assignments:[{id:'gc-delivery',output_sha256:hash(output),state:'needs_review'},{id:'gc-draft',output_sha256:hash(Buffer.from('Draft result')),state:'needs_review'},{id,output_sha256:sha,state:'needs_review'}],terminal_files:[{id:terminal,sha256:hash(archive),bytes:archive.length}]};
 assert.equal(verifyProjectPacket(packet,detail).social_content_page_verified,true);
 const bad=Buffer.from(packet);bad[bad.indexOf(html)]^=1;assert.throws(()=>verifyProjectPacket(bad,detail),/private_project_packet_unverified/);
});

test('explicit reusable terminal archive link adds exact bytes to another private project, not every project',async()=>{
 const f=fixture();
 f.sqlite.prepare('INSERT INTO hud_project_terminal_links_v4 VALUES(?,?,?,?,?)').run(other,terminal,hash(archive),1,now-500);
 const packet=await projectDeliveryPacket(f.db,other,1,now),m=members(Buffer.from(await packet.arrayBuffer()));
 assert.deepEqual(m.get('terminal/'+terminal+'.zip'),archive);
 assert(!m.has('employee/gc-delivery.txt'));assert(!m.has('documents/'+doc+'.md'));
 assert.equal(JSON.parse(m.get('MANIFEST.json').toString()).entries.find(e=>e.task_id===terminal).archive_sha256,hash(archive));
 f.sqlite.prepare('UPDATE hud_project_terminal_links_v4 SET sha256=?').run('f'.repeat(64));
 const wrong=members(Buffer.from(await (await projectDeliveryPacket(f.db,other,1,now)).arrayBuffer()));
 assert(!wrong.has('terminal/'+terminal+'.zip'));
});

test('blank Excel quote and intake workbook is included only with exact authorized Gus result in the private client project',async()=>{
 const f=fixture(),id=CLIENT_QUOTE_JOB,model='free-model',commit='a'.repeat(40);
 const output=Buffer.from('## Client and project details\nActual reusable intake form.\n## Scope and quote\nBlank pricing and quantity fields.\n## Asset intake\nApproved assets and versions.\n## Rights and permissions\nUse scoped invitations.\n## Approval and revisions\nClient review required.'),sha=hash(output);
 f.sqlite.prepare(`INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,artifact_id,artifact_sha256,updated_at)
 VALUES(?,3,'client-fixture','Client Delivery Operations','Reusable client handoff','Review files','high','active','[]',?,?,?)`).run(CLIENT_QUOTE_PROJECT,id,sha,now-2000);
 f.sqlite.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,human_review)
 VALUES(?,?,'Gus','plan','Client quote and intake','Public task',?,'v2',?,?,?,'needs_review',?,?,?,'not_recorded')`).run(id,'rovor-'+id,commit,now-3000,now-2000,now-1000,model,output.toString(),sha);
 f.sqlite.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,0)').run(id,sha,'groq','groq/'+model,model,20,45,now-1000,'exact-client-receipt');
 f.sqlite.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(CLIENT_QUOTE_PROJECT,id,now-2000);
 const read=async()=>Buffer.from(await (await projectDeliveryPacket(f.db,CLIENT_QUOTE_PROJECT,3,now)).arrayBuffer());
 assert(!members(await read()).has(CLIENT_QUOTE_PATH),'no authorized claim');
 assert.equal(await clientQuoteTemplateReference(f.db,CLIENT_QUOTE_PROJECT,3),null,'standalone template also requires the exact authorized receipt');
 f.sqlite.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'e'.repeat(64),now+1000,'groq/'+model,'groq',model,'fixture',now-2000);
 const packet=await read(),m=members(packet),workbook=m.get(CLIENT_QUOTE_PATH),manifest=JSON.parse(m.get('MANIFEST.json'));
 assert.deepEqual(workbook,Buffer.from(clientQuoteWorkbookBytes()));
 assert.equal(workbook.length,CLIENT_QUOTE_BYTES);assert.equal(hash(workbook),CLIENT_QUOTE_SHA256);
 assert.equal(workbook.readUInt32LE(0),0x04034b50);
 const ref=await clientQuoteTemplateReference(f.db,CLIENT_QUOTE_PROJECT,3);assert.equal(ref.kind,'blank_client_quote_template');assert.equal(ref.sha256,CLIENT_QUOTE_SHA256);assert.equal(ref.revision,3);
 assert.equal(await clientQuoteTemplateReference(f.db,other,3),null);assert.equal(await clientQuoteTemplateReference(f.db,CLIENT_QUOTE_PROJECT,2),null);
 const blank=await clientQuoteTemplateFile(f.db,CLIENT_QUOTE_PROJECT,3);assert.equal(blank.headers.get('Content-Type'),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');assert.deepEqual(Buffer.from(await blank.arrayBuffer()),workbook);
 assert.deepEqual(m.get('employee/'+id+'.txt'),output);
 assert.equal(manifest.entries.find(e=>e.path===CLIENT_QUOTE_PATH).output_sha256,sha);
 assert(!members(Buffer.from(await (await projectDeliveryPacket(f.db,project,1,now)).arrayBuffer())).has(CLIENT_QUOTE_PATH));
 const detail={project:{id:CLIENT_QUOTE_PROJECT,revision:3,artifact:{id,sha256:sha}},assignments:[{id,output_sha256:sha,state:'needs_review'}],terminal_files:[]};
 assert.equal(verifyProjectPacket(packet,detail).client_quote_workbook_verified,true);
 const tamper=Buffer.from(packet);tamper[tamper.indexOf(workbook)+20]^=1;
 assert.throws(()=>verifyProjectPacket(tamper,detail),/private_project_packet_unverified/);
 const reviewer='wr-'+id,feedback='ESCALATE\nRevise the public intake instructions before using them.',feedbackSha=hash(Buffer.from(feedback));
 f.sqlite.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,human_review,error_code) VALUES(?,?,'Walter','plan','Review intake','Public review',?,?,?, ?,?,'needs_review',?,?,?,'not_recorded','walter_escalated')`).run(reviewer,id,commit,sha,now-900,now-800,now-500,'other-free-model',feedback,feedbackSha);
 f.sqlite.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,0)').run(reviewer,feedbackSha,'cloudflare-ai','cloudflare-ai/other-free-model','other-free-model',20,45,now-500,'exact-review-fixture');
 f.sqlite.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(reviewer,'f'.repeat(64),now+1000,'cloudflare-ai/other-free-model','cloudflare-ai','other-free-model','fixture',now-800);
 f.sqlite.prepare('INSERT INTO hud_supervisor_reviews(reviewer_id,parent_job_id,parent_output_sha256,artifact_sha256,parent_provider,project_id,project_revision,series_approved_at,queued_at) VALUES(?,?,?,NULL,?,?,?,?,?)').run(reviewer,id,sha,'groq',CLIENT_QUOTE_PROJECT,3,now-4000,now-900);
 const rejected=await read(),safeMembers=members(rejected),safeManifest=JSON.parse(safeMembers.get('MANIFEST.json'));
 assert(!safeMembers.has('employee/'+id+'.txt'),'exact independently rejected prose never appears in the owner packet');
 assert.deepEqual(safeMembers.get(CLIENT_QUOTE_PATH),workbook,'the independent blank template remains useful');
 assert.equal(safeManifest.entries.find(e=>e.path===CLIENT_QUOTE_PATH).kind,'blank_client_quote_template');
 assert.equal(verifyProjectPacket(rejected,{...detail,quote:ref}).client_quote_template_only,true);
 assert.throws(()=>verifyProjectPacket(rejected,detail),/private_project_packet_unverified/);
 // Once the current project points to a later delivery, the archived intake
 // never appears in the employee rows. Its independently safe workbook still does.
 f.sqlite.prepare('UPDATE hud_project_revisions SET artifact_id=NULL,artifact_sha256=NULL WHERE id=? AND revision=3').run(CLIENT_QUOTE_PROJECT);
 const mature=members(await read()),matureManifest=JSON.parse(mature.get('MANIFEST.json'));
 assert(!mature.has('employee/'+id+'.txt'));assert.deepEqual(mature.get(CLIENT_QUOTE_PATH),workbook);
 assert.equal(matureManifest.entries.find(e=>e.path===CLIENT_QUOTE_PATH).kind,'blank_client_quote_template');
 // Walter verifies the usable blank file, never the rejected intake prose.
 f.sqlite.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 f.sqlite.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').run(commit,now-4000,now+10000);
 const actionDb={prepare(sql){const stmt=f.sqlite.prepare(sql);let args=[];const x={read:/^\s*(?:SELECT|WITH)\b/i.test(sql),bind(...a){args=a;return x;},async first(){return stmt.get(...args)??null;},async all(){return {results:stmt.all(...args)};},async run(){return {meta:{changes:Number(stmt.run(...args).changes)}};}};return x;},
  async batch(stmts){f.sqlite.exec('BEGIN');try{const rows=[];for(const st of stmts)rows.push(await (st.read?st.all():st.run()));f.sqlite.exec('COMMIT');return rows;}catch(e){f.sqlite.exec('ROLLBACK');throw e;}}};
 const {reconcileProjectActions,readProjectActions}=await import('../integrations/hud-cloud/project-actions.mjs');
 await reconcileProjectActions(actionDb,now,async()=>false);
 let actions=await readProjectActions(actionDb,CLIENT_QUOTE_PROJECT,3),quote=actions.find(x=>x.action==='quote');
 assert.equal(quote.state,'verified');assert.equal(quote.artifact_sha256,CLIENT_QUOTE_SHA256);
 assert.match(quote.next_action,/No client quote or approval is recorded/);
 assert.equal(actions.find(x=>x.action==='handoff').state,'blocked','no fabricated handoff proof');
 f.sqlite.prepare("UPDATE hud_cloud_workforce_jobs SET human_review='failed',reviewed_at=? WHERE id=?").run(now,id);
 await reconcileProjectActions(actionDb,now+1,async()=>false);
 actions=await readProjectActions(actionDb,CLIENT_QUOTE_PROJECT,3);
 assert.equal(actions.find(x=>x.action==='quote').state,'blocked','explicit rejection removes the workbook proof');
 assert(!members(await read()).has(CLIENT_QUOTE_PATH),'rejected source does not expose new workbook');
 assert.equal(await clientQuoteTemplateFile(f.db,CLIENT_QUOTE_PROJECT,3),null,'explicit human rejection withholds the template');
});

test('older website preview reference can be independently verified by exact linked packet bytes even outside the bounded workforce summary',async()=>{
 const f=fixture(),id='gc-biz-client-website-copy-schema-v1',model='free-model',commit='a'.repeat(40),text='Exact independently saved website copy.',sha=hash(Buffer.from(text));
 f.sqlite.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,human_review)
  VALUES(?,?,'Jane','plan','Website copy','Public task',?,'v2',?,?,?,'needs_review',?,?,?,'not_recorded')`).run(id,id,commit,now-3000,now-2000,now-1000,model,text,sha);
 f.sqlite.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,0)').run(id,sha,'groq','groq/'+model,model,20,45,now-1000,'exact-copy-fixture');
 f.sqlite.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(project,id,now-3000);
 const bytes=Buffer.from(await (await projectDeliveryPacket(f.db,project,1,now)).arrayBuffer());
 const detail={project:{id:project,revision:1,artifact:{id:'gc-delivery',sha256:hash(output)}},assignments:[{id:'gc-delivery',output_sha256:hash(output),state:'needs_review'},{id:'gc-draft',output_sha256:hash(Buffer.from('Draft result')),state:'needs_review'},{id,output_sha256:sha,state:'needs_review'}],terminal_files:[{id:terminal,sha256:hash(archive),bytes:archive.length}],website_preview:{job_id:id,sha256:sha}};
 assert.equal(verifyProjectPacket(bytes,detail).website_copy_reference_verified,true);
 assert.equal(verifyProjectPacket(bytes,{...detail,website_preview:{job_id:id,sha256:'0'.repeat(64)}}).website_copy_reference_verified,undefined);
 assert.equal(verifyProjectPacket(bytes,{...detail,website_preview:{job_id:'gc-other',sha256:sha}}).website_copy_reference_verified,undefined);
});

// Valid synthetic STORE ZIP, large enough to reproduce real multi-archive omission.
function largeArchive(payloadSize,fill){
 const data=Buffer.alloc(payloadSize,fill),name=Buffer.from('fixture.bin');let crc=0xffffffff;
 for(const byte of data){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}crc=(crc^0xffffffff)>>>0;
 const l=Buffer.alloc(30),c=Buffer.alloc(46),end=Buffer.alloc(22);l.writeUInt32LE(0x04034b50);l.writeUInt16LE(20,4);l.writeUInt32LE(crc,14);l.writeUInt32LE(data.length,18);l.writeUInt32LE(data.length,22);l.writeUInt16LE(name.length,26);
 c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt32LE(crc,16);c.writeUInt32LE(data.length,20);c.writeUInt32LE(data.length,24);c.writeUInt16LE(name.length,28);
 end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);end.writeUInt32LE(c.length+name.length,12);end.writeUInt32LE(l.length+name.length+data.length,16);
 return Buffer.concat([l,name,data,c,name,end]);
}
test('VPS-only packet preserves every exact linked creative archive above the old limit, remains bounded and private',async()=>{
 const f=fixture(),items=[];const ordinary={id:terminal,sha256:hash(archive),bytes:archive.length};
 for(let i=0;i<7;i++){
  const id=(i+1).toString(16).repeat(32),bytes=largeArchive(600000+i,i+30),sha=hash(bytes),artifact=2+i;items.push({id,sha256:sha,bytes:bytes.length,content:bytes});
  f.sqlite.prepare("INSERT INTO hud_public_terminal_tasks_v4(id,operation,state,created_at,updated_at,artifact_id,artifact_bytes,artifact_digest) VALUES(?,'blender_studio_scene','complete',?,?,?,?,?)").run(id,now-2000,now-1000,artifact,bytes.length,'sha256:'+sha);
  f.sqlite.prepare("INSERT INTO hud_public_terminal_archives_v4(task_id,artifact_id,sha256,bytes,attempts,next_at,state,saved_at,content_b64) VALUES(?,?,?,?,1,?,'saved',?,?)").run(id,artifact,sha,bytes.length,now-1000,now-1000,bytes.toString('base64'));
 }
 const small=await projectDeliveryPacket(f.db,project,1,now,false);assert.equal(small.status,200);const smallBytes=Buffer.from(await small.arrayBuffer());assert(smallBytes.length<=2*1024*1024);assert(JSON.parse(members(smallBytes).get('MANIFEST.json')).omitted.some(x=>x.kind==='terminal'&&x.reason==='packet_byte_limit'));
 const large=await projectDeliveryPacket(f.db,project,1,now,false,true);assert.equal(large.status,200);const bytes=Buffer.from(await large.arrayBuffer());assert(bytes.length>2*1024*1024&&bytes.length<=20*1024*1024);assert.equal(large.headers.get('Content-Length'),String(bytes.length));assert.equal(large.headers.get('X-ROVOR-Packet-SHA256'),hash(bytes));
 const m=members(bytes),manifest=JSON.parse(m.get('MANIFEST.json'));assert.equal(manifest.entries.filter(x=>x.kind==='project_terminal_archive').length,8);assert(!manifest.omitted.some(x=>x.kind==='terminal'));assert(!m.has('documents/'+doc+'.md'));
 for(const x of items)assert.deepEqual(m.get('terminal/'+x.id+'.zip'),x.content);assert.deepEqual(m.get('terminal/'+terminal+'.zip'),archive);
 const detail={project:{id:project,revision:1,artifact:{id:'gc-delivery',sha256:hash(output)}},assignments:[{id:'gc-delivery',output_sha256:hash(output),state:'needs_review'},{id:'gc-draft',output_sha256:hash(Buffer.from('Draft result')),state:'needs_review'}],terminal_files:[ordinary,...items]};assert.equal(verifyProjectPacket(bytes,detail).terminal_files,8);
 const fetchVerified=async url=>url.startsWith('/api/hud/projects?')?Response.json({source:'private_d1_project_library',project:{id:project,revision:1}}):new Response(bytes,{headers:{'Content-Type':'application/zip','Content-Length':String(bytes.length),'X-ROVOR-Packet-SHA256':hash(bytes)}});
 const prepared=await prepareProjectZip('website',null,fetchVerified);assert.equal(prepared.receipt.sha,hash(bytes));assert.deepEqual(Buffer.from(prepared.bytes),bytes);
 await assert.rejects(()=>prepareProjectZip('website',null,async url=>url.startsWith('/api/hud/projects?')?Response.json({source:'private_d1_project_library',project:{id:project,revision:1}}):new Response(archive,{headers:{'Content-Type':'application/zip','Content-Length':String(21*1024*1024),'X-ROVOR-Packet-SHA256':hash(archive)}})),/packet_invalid/);
 const unrelated=members(Buffer.from(await (await projectDeliveryPacket(f.db,other,1,now,false,true)).arrayBuffer()));assert(![...unrelated.keys()].some(x=>x.startsWith('terminal/')));
 const [first,second]=await Promise.all([projectDeliveryPacket(f.db,project,1,now,false,true),projectDeliveryPacket(f.db,project,1,now,false,true)]);assert.equal(first.status,200);assert.equal(second.status,429);assert.equal((await projectDeliveryPacket(f.db,project,1,now,false,true)).status,200);
});

test('project start page shows friendly actual file labels, never treats metadata as markup or links outside the packet',()=>{
 const valid={kind:'verified_employee_result',path:'employee/gc-fixture.txt',title:'<img src=x onerror=alert(1)> draft',review:'not_recorded'};
 const html=renderProjectPacketIndex([valid,{...valid,path:'javascript:alert(1)',title:'Bad link'},{...valid,path:'../private.txt',title:'Traversal'}]);
 assert.match(html,/&lt;img src=x onerror=alert\(1\)&gt; draft/);
 assert.doesNotMatch(html,/<img|href="javascript:|href="\.\.\/|Bad link|Traversal/);
 assert.match(html,/href="employee\/gc-fixture.txt"/);
 assert.match(html,/<details><summary>Saved employee drafts<\/summary>/);
});

test('project checkpoints recognize existing independent reviews without implying publication or client sign-off',async()=>{
 const f=fixture(),d=f.sqlite,source='a'.repeat(40),series=now-4000;
 const {reconcileProjectActions,readProjectActions}=await import('../integrations/hud-cloud/project-actions.mjs');
 const {validateClientFile}=await import('../integrations/hud-cloud/client-operations-next.mjs');
 const {WEBSITE_PREVIEW_JOB,WEBSITE_PREVIEW_TASK,WEBSITE_PREVIEW_REPAIR_JOB,WEBSITE_PREVIEW_REPAIR_TASK}=await import('../integrations/hud-cloud/project-website-preview.mjs');
 const actionDb={prepare(sql){const stmt=d.prepare(sql);let args=[];const x={read:/^\s*(?:SELECT|WITH)\b/i.test(sql),bind(...a){args=a;return x;},async first(){return stmt.get(...args)??null;},async all(){return {results:stmt.all(...args)};},async run(){return {meta:{changes:Number(stmt.run(...args).changes)}};}};return x;},
  async batch(stmts){d.exec('BEGIN');try{const rows=[];for(const st of stmts)rows.push(await (st.read?st.all():st.run()));d.exec('COMMIT');return rows;}catch(e){d.exec('ROLLBACK');throw e;}}};
 d.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 d.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').run(source,series,now+100000);
 const client=CLIENT_QUOTE_PROJECT,delivery='gc-biz-client-operations-delivery-v1',quote=CLIENT_QUOTE_JOB,web=WEBSITE_PREVIEW_REPAIR_JOB;
 const form=headings=>headings.map(h=>'## '+h+'\n[Editable details] Confirm the relevant project requirements, supplied assets and agreed review before recording actual information. Keep real approvals blank.').join('\n\n');
 const quoteText=form(['Client and project details','Scope and quote','Asset intake','Rights and permissions','Approval and revisions']);
 const deliveryText=form(['Delivery checklist','File handoff','Acceptance and revisions','Rights and retention','Client sign-off']);
 const webText=JSON.stringify({version:1,headline:'A clearer digital presence for your business',subheadline:'Bring your services and inquiries together in a focused website.',services:[{title:'Website pages',description:'Create an easy to read page around a clear customer action.'},{title:'Brand and content',description:'Organize approved copy and visual identity into a cohesive presentation.'},{title:'Customer inquiries',description:'Plan a straightforward contact and quote request flow around agreed scope.'}],cta:'Discuss your website',disclaimer:WEBSITE_COPY_DISCLAIMER});
 const put=(id,task,employee,kind,projectId,text,provider,revision='v2',at=now-1000,error=null)=>{
  const digest=hash(Buffer.from(text)),model='free-model';
  d.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,human_review,error_code)
   VALUES(?,?,?,?,?,'Public task',?,?,?,?,?,'needs_review',?,?,?,'not_recorded',?)`).run(id,task,employee,kind,id,source,revision,at-1000,at-500,at,model,text,digest,error);
  d.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,0)').run(id,digest,provider,provider+'/'+model,model,20,45,at,'receipt-'+id);
  d.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'e'.repeat(64),now+1000,provider+'/'+model,provider,model,'fixture',at-500);
  if(projectId)d.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(projectId,id,at-1000);
  return digest;
 };
 const qsha=put(quote,'rovor-'+quote,'Gus','plan',client,quoteText,'groq');
 const hsha=put(delivery,'rovor-'+delivery,'Jane','plan',client,deliveryText,'cloudflare-ai');
 const originalSha=put(WEBSITE_PREVIEW_JOB,WEBSITE_PREVIEW_TASK,'Jane','plan',project,'Existing original public service copy, not structured JSON.','cloudflare-ai');
 const wsha=put(web,WEBSITE_PREVIEW_REPAIR_TASK,'Jane','plan',project,webText,'cloudflare-ai',originalSha);
 d.prepare(`INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,artifact_id,artifact_sha256,updated_at)
  VALUES(?,3,'client-action-fixture','Client Delivery Operations','Reusable client handoff','Private files','high','active','[]',?,?,?)`).run(client,delivery,hsha,now-1000);
 const check=async at=>{
  await reconcileProjectActions(actionDb,at,validateClientFile);
  const [siteActions,clientActions]=await Promise.all([readProjectActions(actionDb,project,1),readProjectActions(actionDb,client,3)]);
  return {site:siteActions.find(x=>x.action==='copy-review'),handoff:clientActions.find(x=>x.action==='handoff')};
 };
 assert.equal(await validateClientFile(actionDb,0,qsha,now),true);
 assert.equal(await validateClientFile(actionDb,1,hsha,now),true);
 let a=await check(now);assert.equal(a.site.state,'ready');assert.equal(a.handoff.state,'waiting_for_review');assert.match(a.handoff.next_action,/Walter’s independent review is still pending/);
 const review='ACCEPT\nThe exact private reusable file is clear and usable.';
 const wreview=put('wr-'+web,web,'Walter','checklist',null,review,'gemini',wsha,now-100,'walter_accepted');
 const hreview=put('wr-'+delivery,delivery,'Walter','plan',null,review,'groq',hsha,now-100,'walter_accepted');
 d.prepare('INSERT INTO hud_supervisor_reviews(reviewer_id,parent_job_id,parent_output_sha256,artifact_sha256,parent_provider,project_id,project_revision,series_approved_at,queued_at) VALUES(?,?,?,NULL,?,?,?,?,?)').run('wr-'+delivery,delivery,hsha,'cloudflare-ai',client,3,series,now-200);
 a=await check(now+1);assert.equal(a.site.state,'verified');assert.match(a.site.next_action,/Publication remains separate/);
 assert.equal(a.handoff.state,'verified');assert.match(a.handoff.next_action,/No client sharing or sign-off/);
 assert.equal(d.prepare('SELECT human_review FROM hud_cloud_workforce_jobs WHERE id=?').get(web).human_review,'not_recorded');
 assert.equal(d.prepare('SELECT human_review FROM hud_cloud_workforce_jobs WHERE id=?').get(delivery).human_review,'not_recorded');
 assert.equal(d.prepare('SELECT COUNT(*) AS n FROM hud_cloud_workforce_jobs WHERE output_sha256 IN (?,?) AND employee=?').get(wreview,hreview,'Walter').n,2);
 assert.equal(d.prepare('SELECT stage FROM hud_project_revisions WHERE id=? AND revision=3').get(client).stage,'active');
 // An explicit rejection of Walter's review also removes the internal
 // checkmark; no owner rejection becomes a publication or delivery result.
 d.prepare("UPDATE hud_cloud_workforce_jobs SET human_review='failed',reviewed_at=? WHERE id=?").run(now+2,'wr-'+web);
 a=await check(now+2);assert.notEqual(a.site.state,'verified');assert.equal(a.handoff.state,'verified');
 d.prepare("UPDATE hud_cloud_workforce_jobs SET human_review='not_recorded',reviewed_at=NULL WHERE id=?").run('wr-'+web);
 // Same-provider or missing claim cannot satisfy these checkpoints.
 d.prepare('UPDATE hud_hosted_workforce_usage SET provider=?,requested_model=? WHERE job_id=?').run('cloudflare-ai','cloudflare-ai/free-model','wr-'+web);
 d.prepare('UPDATE hud_hosted_workforce_claims SET provider=?,route=? WHERE job_id=?').run('cloudflare-ai','cloudflare-ai/free-model','wr-'+web);
 d.prepare('DELETE FROM hud_hosted_workforce_claims WHERE job_id=?').run('wr-'+delivery);
 a=await check(now+3);assert.notEqual(a.site.state,'verified');assert.equal(a.handoff.state,'waiting_for_review');
});
