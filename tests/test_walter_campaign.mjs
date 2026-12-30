import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {campaignOpportunities,campaignRoleOpportunities,campaignEmployeeSql,campaignItem,campaignAdmissionSql,campaignRepairAdmissionSql,nextCampaignRepair,campaignReceiptHold} from '../integrations/hud-cloud/service-campaign-opportunities.mjs';
import {campaignKind,renderCampaignResource} from '../integrations/hud-cloud/service-campaign-renderer.mjs';
import {prepareNativePythonRequest,nativePythonTextReceipt,nativePythonReceiptRouteAllowed,parseNativePythonPrompt,nativePythonPrompt,isCampaignNativePythonJob,campaignNativeJobSql,nativePythonRouteSql,nativeStaticAlternativeRouteSql,nativePythonCsvCellsReceipt,isRoleWorksheetNativeJob,roleWorksheetNativeJobSql,nativeBazaarJobSql} from '../integrations/hud-cloud/native-python-tools.mjs';
import {serviceHtmlQualityRule} from '../integrations/hud-cloud/supervisor-quality.mjs';
const route={provider:'groq',route:'groq/openai/gpt-oss-20b',actual_model:'openai/gpt-oss-20b'};
const raw=JSON.stringify(['Build an identity shoppers recognize',[
 'Connect the visual identity to the decisions customers make at the storefront.',
 'Confirm the products and the customer journey before selecting visual elements.',
 'Make information legible and consistent wherever customers encounter the shop.',
 'Agree which pieces of identity guidance are needed before beginning the work.'
 ],'Discuss the existing identity and identify the assets that need the most attention.']);
test('72 private service-resource opportunities use unique exact scope, identity and trusted output',()=>{
 const items=campaignOpportunities();
 assert.equal(items.length,72);
 for(const field of ['id','task','title','prompt'])assert.equal(new Set(items.map(x=>x[field])).size,72);
 const db=new DatabaseSync(':memory:');
 const check=db.prepare('WITH j(task_id,id,title,prompt) AS (VALUES(?,?,?,?)) SELECT 1 FROM j WHERE '+campaignAdmissionSql);
 for(const item of items){
  assert.deepEqual(campaignItem(item.task),item);
  const ok=x=>!!check.get(x.task,x.id,x.title,x.prompt);
  assert.ok(ok(item));
  for(const field of ['task','id','title','prompt'])assert.equal(ok({...item,[field]:item[field]+'x'}),false);
  const brief=parseNativePythonPrompt(item.prompt).brief;
  const kind=campaignKind(brief);
  const prepared=prepareNativePythonRequest(item,route);
  assert.equal(prepared.mode.service_content,kind);
  assert.match(prepared.request.messages.at(-1).content,/^Write actual ROVOR client-facing/);
  assert.doesNotMatch(prepared.request.messages.at(-1).content,/create a distinct HTML companion/);
  const html=renderCampaignResource(raw,kind);
  assert.match(html,/<\/html>$/);
  const [headline,sections,next_action]=JSON.parse(raw);
  const object=JSON.stringify({headline,sections,next_action});
  assert.equal(renderCampaignResource(object,kind),html);
  assert.equal(renderCampaignResource(JSON.stringify([headline,...sections,next_action]),kind),html);
  assert.equal(renderCampaignResource(JSON.stringify({headline:' '+headline+' ',sections:sections.map((paragraph,i)=>({heading:'Section '+i,paragraph})),next_action}),kind),html);
  const longer=JSON.stringify({headline,sections:sections.map(p=>p+' '+p+' '+p+' '+p),next_action});
  assert.match(renderCampaignResource(longer,kind),/<\/html>$/);
  assert.equal(renderCampaignResource(JSON.stringify({headline,sections,next_action,extra:'unexpected'}),kind),null);
  assert.equal(serviceHtmlQualityRule(item.task,brief,html),null);
  assert.equal(serviceHtmlQualityRule(item.task,brief,html.replace('Connect the visual identity','Prepare the HTML file structure with semantic tags and connect the visual identity')),'template_structure');
  assert.equal(serviceHtmlQualityRule(item.task,brief,html.replace('Agree which pieces','We include two rounds of revisions. Agree which pieces')),'template_structure');
  assert.equal(renderCampaignResource(raw.replace('Connect the','<script>Connect the'),kind),null);
  const receipt=nativePythonTextReceipt({choices:[{finish_reason:'stop',message:{role:'assistant',content:raw}}]},'html','request-123',kind);
  assert.ok(receipt);
  assert.ok(nativePythonReceiptRouteAllowed(item.prompt,receipt,route.provider,route.route,route.actual_model,'request-123'));
 }
 assert.equal(campaignItem('service-catalog-campaign-arbitrary__retail__landing-v1'),null);
 db.close();
});

test('only the exact first-release definitive no-output failures can receive one distinct corrected job',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE hud_cloud_workforce_jobs(id,task_id,title,prompt,source_commit,state,error_code,output,output_sha256,created_at,finished_at);
 CREATE TABLE hud_hosted_workforce_claims(job_id,provider,route,actual_model,authorized_at);
 CREATE TABLE hud_hosted_workforce_usage(job_id);`);
 const original=campaignOpportunities()[0], repair=campaignItem(original.task.replace(/-v1$/,'-repair-v2'));
 const query=db.prepare('WITH j(task_id,id,title,prompt) AS (VALUES(?,?,?,?)) SELECT 1 FROM j WHERE '+campaignRepairAdmissionSql);
 const allowed=x=>!!query.get(x.task,x.id,x.title,x.prompt);
 const next=()=>nextCampaignRepair({prepare:sql=>({all:()=>({results:db.prepare(sql).all()})})});
 assert.equal(await next(),null);assert.equal(allowed(repair),false);
 const insert=db.prepare('INSERT INTO hud_cloud_workforce_jobs(id,task_id,title,prompt,source_commit,state,error_code,output,output_sha256,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)');
 insert.run(original.id,original.task,original.title,original.prompt,'619753354877b5bbae04cd94a2e65b8f5deb42c1','failed','invalid_receipt',null,null,1);
 assert.deepEqual(await next(),repair);assert.ok(allowed(repair));
 for(const key of ['id','task','title','prompt'])assert.equal(allowed({...repair,[key]:repair[key]+'bad'}),false);
 db.prepare("UPDATE hud_cloud_workforce_jobs SET state='uncertain'").run();
 assert.equal(await next(),null);assert.equal(allowed(repair),false);
 db.prepare("UPDATE hud_cloud_workforce_jobs SET state='failed',output_sha256='saved'").run();
 assert.equal(await next(),null);assert.equal(allowed(repair),false);
 db.prepare("UPDATE hud_cloud_workforce_jobs SET output_sha256=NULL,source_commit='other'").run();
 assert.equal(await next(),null);assert.equal(allowed(repair),false);
 db.prepare("UPDATE hud_cloud_workforce_jobs SET source_commit='619753354877b5bbae04cd94a2e65b8f5deb42c1'").run();
 insert.run(repair.id,repair.task,repair.title,repair.prompt,'next','queued',null,null,null,2);
 assert.equal(await next(),null);assert.ok(allowed(repair));
 db.close();
});

test('receipt-contract breaker holds only campaign generation on the release that failed repeatedly',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec('CREATE TABLE hud_cloud_workforce_jobs(task_id,source_commit,state,error_code,created_at)');
 const adapter={prepare:sql=>({bind:(...args)=>({all:()=>({results:db.prepare(sql).all(...args)})})})};
 for(let i=0;i<3;i++)db.prepare("INSERT INTO hud_cloud_workforce_jobs VALUES(?,?,'failed','invalid_receipt',?)").run('service-catalog-campaign-'+i,'badrelease',i);
 assert.ok(await campaignReceiptHold(adapter,'badrelease'));
 assert.equal(await campaignReceiptHold(adapter,'newrelease'),false);
 db.prepare("INSERT INTO hud_cloud_workforce_jobs VALUES(?,?,'needs_review','native_tool_call_recorded',4)").run('service-catalog-campaign-4','badrelease');
 assert.equal(await campaignReceiptHold(adapter,'badrelease'),false);
 db.close();
});

test('existing BazaarLink zero-cost route accepts only exact public campaign static output',()=>{
 const bazaar={provider:'bazaarlink',route:'bazaarlink/qwen/qwen3.7-flash:free',actual_model:'qwen/qwen3.7-flash:free'};
 const db=new DatabaseSync(':memory:');
 const sql=db.prepare('WITH j(id,prompt) AS (VALUES(?,?)), u(provider,requested_model,actual_model) AS (VALUES(?,?,?)) SELECT 1 FROM j,u WHERE '+nativePythonRouteSql('j','u'));
 const eligible=db.prepare('WITH j(id,prompt) AS (VALUES(?,?)) SELECT 1 FROM j WHERE '+campaignNativeJobSql('j'));
 const admit=db.prepare('WITH j(id,prompt) AS (VALUES(?,?)) SELECT 1 FROM j WHERE '+nativeStaticAlternativeRouteSql("'bazaarlink/qwen/qwen3.7-flash:free'",campaignNativeJobSql('j')));
 for(const item of campaignOpportunities()){
  const repaired=campaignItem(item.task.replace(/-v1$/,'-repair-v2'));
  for(const job of [item,repaired]){
   assert.ok(isCampaignNativePythonJob(job));assert.ok(eligible.get(job.id,job.prompt));assert.ok(admit.get(job.id,job.prompt));
   assert.ok(sql.get(job.id,job.prompt,bazaar.provider,bazaar.route,bazaar.actual_model));
   const req=prepareNativePythonRequest(job,bazaar);assert.ok(req);
   const receipt=nativePythonTextReceipt({choices:[{finish_reason:'stop',message:{role:'assistant',content:raw}}]},'html','request-123',req.mode.service_content);
   assert.ok(nativePythonReceiptRouteAllowed(job.prompt,receipt,bazaar.provider,bazaar.route,bazaar.actual_model,'request-123'));
   assert.equal(prepareNativePythonRequest(job,{...bazaar,actual_model:'other'}),null);
   const arbitrary={...job,id:'gc-native-python-'+'a'.repeat(32)};
   assert.equal(prepareNativePythonRequest(arbitrary,bazaar),null);
   assert.equal(sql.get(arbitrary.id,arbitrary.prompt,bazaar.provider,bazaar.route,bazaar.actual_model),undefined);
   assert.equal(admit.get(arbitrary.id,arbitrary.prompt),undefined);
   assert.equal(prepareNativePythonRequest({...job,prompt:nativePythonPrompt('html','Create a private editable HTML file.')},bazaar),null);
  }
 }
 db.close();
});

test('actual approved creative roster packets now select editable output for Jane, Jesse and Gale',async()=>{
 const {readFileSync}=await import('node:fs');
 const {objectiveCandidates}=await import('../integrations/hud-cloud/objective-work.mjs');
 const tasks=JSON.parse(readFileSync(new URL('../coordination/tasks.json',import.meta.url),'utf8'));
 const routing=JSON.parse(readFileSync(new URL('../coordination/work-routing.json',import.meta.url),'utf8'));
 const now=Math.max(Date.now(),...tasks.tasks.map(t=>Date.parse(t.updated_at)||0));
 const all=await objectiveCandidates(tasks,routing,'a'.repeat(40),now-1000,now,new Map(),253402214399999);
 for(const [id,employee] of [['rovor-jane-social-cut-variant-map-20261230','Jane'],['rovor-jesse-mouth-shape-coverage-matrix-20261230','Jesse'],['rovor-gale-product-scene-layout-matrix-20261230','Gale']]){
  const job=all.find(c=>c.job.task_id===id);
  assert.ok(job,id);assert.equal(job.job.employee,employee);assert.equal(job.artifact_type,'csv');assert.equal(job.revision,'v2');assert.ok(prepareNativePythonRequest(job.job,route));
  const exact=job.job;
  assert.ok(isRoleWorksheetNativeJob(exact));
  const db=new DatabaseSync(':memory:');
  const admit=db.prepare('WITH j(id,prompt) AS (VALUES(?,?)) SELECT 1 FROM j WHERE '+roleWorksheetNativeJobSql('j'));
  const receiptSQL=db.prepare('WITH j(id,prompt) AS (VALUES(?,?)), u(provider,requested_model,actual_model) AS (VALUES(?,?,?)) SELECT 1 FROM j,u WHERE '+nativePythonRouteSql('j','u'));
  for(const alt of [{provider:'bazaarlink',route:'bazaarlink/qwen/qwen3.7-flash:free',actual_model:'qwen/qwen3.7-flash:free'},{provider:'cloudflare-ai',route:'cloudflare-ai/@cf/zai-org/glm-4.7-flash',actual_model:'@cf/zai-org/glm-4.7-flash'}]){
   assert.ok(admit.get(exact.id,exact.prompt));
   assert.ok(receiptSQL.get(exact.id,exact.prompt,alt.provider,alt.route,alt.actual_model));
   const prepared=prepareNativePythonRequest(exact,alt);assert.ok(prepared);
   const receipt=nativePythonCsvCellsReceipt({choices:[{finish_reason:'stop',message:{role:'assistant',content:JSON.stringify([['variant','status'],['hero','pending']])}}]},'request-123');
   assert.ok(receipt);
   assert.ok(nativePythonReceiptRouteAllowed(exact.prompt,receipt,alt.provider,alt.route,alt.actual_model,'request-123'));
   assert.equal(prepareNativePythonRequest({...exact,id:'gc-native-python-'+'a'.repeat(32)},alt),null);
   assert.equal(prepareNativePythonRequest({...exact,prompt:nativePythonPrompt('csv','Private arbitrary worksheet')},alt),null);
   assert.equal(prepareNativePythonRequest(exact,{...alt,actual_model:'other'}),null);
   assert.equal(receiptSQL.get('gc-native-python-'+'a'.repeat(32),exact.prompt,alt.provider,alt.route,alt.actual_model),undefined);
  }
  db.close();

 }
});

test('ongoing campaign discovery gives every production role distinct, exact public deliverables without relabeling historical receipts',()=>{
 const roles=campaignRoleOpportunities();
 assert.equal(roles.length,60);
 assert.equal(new Set(roles.map(x=>x.id)).size,60);
 assert.deepEqual(roles.slice(20,28).map(x=>x.task),[
  "service-catalog-campaign-branding__retail__website-v1","service-catalog-campaign-branding__specialty__quality-v1",
  "service-catalog-campaign-advertising__home-service__website-v1","service-catalog-campaign-advertising__retail__quality-v1",
  "service-catalog-campaign-experience__appointment__website-v1","service-catalog-campaign-experience__appointment__quality-v1",
  "service-catalog-campaign-renovation__professional__website-v1","service-catalog-campaign-renovation__hospitality__quality-v1"
 ]);
 for(const service of ['branding','advertising','experience','renovation'])for(const audience of ['retail','home-service','appointment','professional','hospitality','specialty'])for(const format of ['website','quality']){
  const task=`service-catalog-campaign-${service}__${audience}__${format}-v1`;
  assert.ok(roles.some(x=>x.task===task),task);
  assert.deepEqual(campaignItem(task),roles.find(x=>x.task===task));
 }
 assert.equal(campaignItem("service-catalog-campaign-branding__home-service__edit-v1"),null,"do not admit arbitrary unproven creative coverage");
 assert.deepEqual(new Set(roles.slice(0,5).map(x=>x.employee)),new Set(['Jane','Jesse','Gale','Mike','Hank']));
 const db=new DatabaseSync(':memory:');
 const check=db.prepare('WITH j(task_id,id,title,prompt,employee) AS (VALUES(?,?,?,?,?)) SELECT 1 FROM j WHERE '+campaignAdmissionSql+' AND '+campaignEmployeeSql('j'));
 const ok=(x,e)=>!!check.get(x.task,x.id,x.title,x.prompt,e);
 for(const item of [...roles,...campaignOpportunities()]){
  assert.ok(ok(item,item.employee));
  const kind=campaignKind(parseNativePythonPrompt(item.prompt).brief);
  assert.ok(prepareNativePythonRequest(item,route));
  assert.match(renderCampaignResource(raw,kind),/<\/html>$/);
  if(roles.includes(item)){
   assert.equal(ok(item,'Saul'),false);
   const repair=campaignItem(item.task.replace(/-v1$/,'-repair-v2'));
   assert.equal(!!repair,item.task==='service-catalog-campaign-renovation__hospitality__quality-v1');
   for(const key of ['task','id','title','prompt'])assert.equal(ok({...item,[key]:item[key]+'x'},item.employee),false);
  }
  else assert.ok(ok(item,'Saul'),'legacy exact Saul receipt remains admissible');
  assert.equal(ok(item,'Walter'),false,'independent reviewer is not a producer role');
 }
 assert.equal(new Set(campaignOpportunities().map(x=>x.employee)).size,2);
 db.close();
});
