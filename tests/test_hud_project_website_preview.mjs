import {mountProjectTerminalFiles,mountProjectLayout,markProjectSelection,focusProjectHeading,projectFileTitle} from '../dashboard/command-center/native-v8-9/project-terminal-files.mjs';
import {SOCIAL_CONTENT_COPY_JOB,SOCIAL_CONTENT_COPY_TASK,projectSocialContentPreviewReference} from '../integrations/hud-cloud/project-website-preview.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parseWebsiteCopy,projectWebsitePreview,WEBSITE_PREVIEW_PROJECT as project,
 WEBSITE_PREVIEW_JOB as job,WEBSITE_PREVIEW_TASK as task,WEBSITE_COPY_DISCLAIMER as disclaimer
} from '../integrations/hud-cloud/project-website-preview.mjs';
const copy={version:1,headline:'A clearer digital presence for your business',
 subheadline:'Bring your services, branding and customer inquiries together in a focused website.',
 services:[{title:'Website & landing pages',description:'Create an easy-to-read mobile page around a clear customer action.'},
 {title:'Brand and content',description:'Organize approved copy, images and visual identity into a cohesive presentation.'},
 {title:'Customer inquiries',description:'Plan a straightforward contact and quote-request flow around your agreed scope.'}],
 cta:'Discuss your website',disclaimer};
const output=JSON.stringify(copy),sha=createHash('sha256').update(output).digest('hex'),source='a'.repeat(40),now=1798161000000;
function fixture(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 sqlite.prepare(`INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,updated_at)
 VALUES(?,1,?,'Private project name','Do not expose private objective','Private next action','high','active','[]',?)`).run(project,'fixture-project-request',now-3000);
 sqlite.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256)
 VALUES(?,?,'Jane','plan','Private title','PRIVATE PROMPT MUST NOT LEAK',?,'v2',?,?,?,'needs_review','free-model',?,?)`)
 .run(job,task,source,now-3000,now-2000,now-1000,output,sha);
 sqlite.prepare('INSERT INTO hud_project_assignment_links(project_id,job_id,linked_at) VALUES(?,?,?)').run(project,job,now-3000);
 sqlite.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(job,sha,'groq','groq/free-model','free-model',20,45,now-1000,'private-request',0);
 sqlite.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(job,'d'.repeat(64),now+1000,'groq/free-model','groq','free-model','fixture-connection',now-2000);
 const db={prepare(sql){assert.match(sql,/^SELECT /);const stmt=sqlite.prepare(sql);return {bind(...args){return {async first(){return stmt.get(...args)||null;}}}};}};
 return {sqlite,db};
}
test('actual D1 schema, fixed project link, positive hosted receipt and exact output render a private responsive website draft',async()=>{
 const f=fixture(),r=await projectWebsitePreview(f.db,project,job,sha,now);
 assert(r instanceof Response);assert.equal(r.status,200);
 assert.equal(r.headers.get('X-ROVOR-Output-SHA256'),sha);assert.match(r.headers.get('Cache-Control'),/no-store/);
 assert.match(r.headers.get('Content-Security-Policy'),/default-src 'none'/);assert.match(r.headers.get('Content-Security-Policy'),/form-action 'none'/);
 const html=await r.text();
 assert.match(html,/A clearer digital presence/);assert.match(html,/Website &amp; landing pages/);
 assert.match(html,/PRIVATE DRAFT PREVIEW/);assert.match(html,/Visual only/);assert(html.includes(sha));
 assert.match(html,/viewport/);assert.match(html,/repeat\(auto-fit,minmax/);assert.match(html,/clamp\(/);
 for(const x of [/<script/i,/<form/i,/<iframe/i,/<(?:a|img|link)\b/i,/https?:\/\//i,/PRIVATE PROMPT MUST NOT LEAK/,/Do not expose private objective/,/private-request/])assert(!x.test(html),x);
 assert.equal(f.sqlite.prepare('SELECT output FROM hud_cloud_workforce_jobs WHERE id=?').get(job).output,output);
});
test('changed original, missing hosted usage or project link, failed result and incorrect job identity all deny preview',async()=>{
 const read=f=>projectWebsitePreview(f.db,project,job,sha,now);
 for(const sql of [
  "DELETE FROM hud_project_assignment_links",
  "DELETE FROM hud_hosted_workforce_usage",
  "UPDATE hud_hosted_workforce_usage SET actual_model='other'",
  "UPDATE hud_hosted_workforce_usage SET recorded_at=1",
  "UPDATE hud_cloud_workforce_jobs SET human_review='failed',reviewed_at=1",
  "UPDATE hud_cloud_workforce_jobs SET employee='Mike'",
  "UPDATE hud_cloud_workforce_jobs SET output=output||' '",
  "UPDATE hud_cloud_workforce_jobs SET started_at=NULL",
 ]){
  const f=fixture();f.sqlite.exec(sql);assert.equal((await read(f)).status,409,sql);
 }
 const f=fixture();
 assert.equal((await projectWebsitePreview(f.db,'other',job,sha,now)).status,400);
 assert.equal((await projectWebsitePreview(f.db,project,'another-job',sha,now)).status,400);
 assert.equal((await projectWebsitePreview(f.db,project,job,'a'.repeat(64),now)).status,409);
});
test('strict schema rejects arbitrary HTML, unsupported claims, contact details, numbers, extra keys, or missing disclaimer',()=>{
 assert.deepEqual(parseWebsiteCopy(output),copy);
 const bad=[
  {...copy,headline:'<script>alert()</script>'},
  {...copy,headline:'Award-winning website provider'},
  {...copy,headline:'We guarantee results'},
  {...copy,subheadline:'Call 555-1234'},
  {...copy,cta:'https://example.test'},
  {...copy,cta:'Email hello@example.test'},
  {...copy,services:[copy.services[0]]},
  {...copy,services:[copy.services[0],copy.services[0]]},
  {...copy,external:'https://example.test'},
  {...copy,disclaimer:'Published and approved'},
  {...copy,services:[{...copy.services[0],url:'javascript:void()'},copy.services[1]]},
 ];
 for(const item of bad)assert.equal(parseWebsiteCopy(JSON.stringify(item)),null);
 assert.equal(parseWebsiteCopy('```json\n'+output+'\n```\nExtra prose'),null);
});
test('a matching immutable receipt for nonconforming JSON fails closed instead of fabricating a preview',async()=>{
 const f=fixture(),bad='A freeform written result',digest=createHash('sha256').update(bad).digest('hex');
 f.sqlite.prepare('UPDATE hud_cloud_workforce_jobs SET output=?,output_sha256=? WHERE id=?').run(bad,digest,job);
 f.sqlite.prepare('UPDATE hud_hosted_workforce_usage SET output_sha256=?').run(digest);
 const r=await projectWebsitePreview(f.db,project,job,digest,now);assert.equal(r.status,409);assert.equal(r.body.error,'website_copy_schema_invalid');
});
test('normal key opens the actual employee-built project preview and the natural chat read returns the exact private link',async()=>{
 const {handle}=await import('../integrations/hud-cloud/worker.mjs');
 const {projectWebsitePreviewReference}=await import('../integrations/hud-cloud/project-website-preview.mjs');
 const {readGroundedWorkspace}=await import('../dashboard/command-center/native-v8-9/chat-private-read-tools.mjs');
 const f=fixture(),ref=await projectWebsitePreviewReference(f.db,project,now);
 assert.equal(ref.href,'/api/hud/projects/website-preview/'+project+'/'+job+'/'+sha);
 const token='r'.repeat(40),env={DB:f.db,HUD_READER_TOKEN:token},url='https://rovor-hud-telemetry.rovordigital.workers.dev'+ref.href;
 assert.equal((await handle(new Request(url),env,now)).status,401);
 const response=await handle(new Request(url,{headers:{Authorization:'Bearer '+token}}),env,now);
 assert.equal(response.status,200);assert.match(await response.text(),/PRIVATE DRAFT PREVIEW/);
 const answer=await readGroundedWorkspace({kind:'website-preview'},async(path,opts)=>{assert.equal(path,'/api/hud/projects?id='+project);assert.equal(opts.method,'GET');return Response.json({source:'private_d1_project_library',project:{id:project},website_preview:ref});},now);
 assert.equal(answer.links[0].href,ref.href);assert.equal(answer.links[0].label,'Open website preview');
});
test('only an exact standalone JSON fence is normalized, never surrounding prose',()=>{assert.deepEqual(parseWebsiteCopy('\x60\x60\x60json\n'+output+'\n\x60\x60\x60'),copy);assert.equal(parseWebsiteCopy('Here is the result\n'+output),null);});

test('one actual corrected Jane result can render while the original prose receipt stays immutable',async()=>{
 const {projectWebsitePreviewReference,WEBSITE_PREVIEW_REPAIR_JOB,WEBSITE_PREVIEW_REPAIR_TASK}=await import('../integrations/hud-cloud/project-website-preview.mjs');
 const f=fixture(),original='Existing public site copy, not JSON.',originalHash=createHash('sha256').update(original).digest('hex');
 f.sqlite.prepare('UPDATE hud_cloud_workforce_jobs SET output=?,output_sha256=? WHERE id=?').run(original,originalHash,job);
 f.sqlite.prepare('UPDATE hud_hosted_workforce_usage SET output_sha256=? WHERE job_id=?').run(originalHash,job);
 f.sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256) VALUES(?,?,'Jane','plan','Correction','Public task',?,?,?,?,?,'needs_review','free-model',?,?)").run(WEBSITE_PREVIEW_REPAIR_JOB,WEBSITE_PREVIEW_REPAIR_TASK,source,originalHash,now-900,now-800,now-500,output,sha);
 f.sqlite.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(project,WEBSITE_PREVIEW_REPAIR_JOB,now-900);
 f.sqlite.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(WEBSITE_PREVIEW_REPAIR_JOB,sha,'groq','groq/free-model','free-model',20,30,now-500,'repair-receipt',0);
 f.sqlite.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(WEBSITE_PREVIEW_REPAIR_JOB,'e'.repeat(64),now+1000,'groq/free-model','groq','free-model','fixture-connection',now-800);
 const ref=await projectWebsitePreviewReference(f.db,project,now);assert.equal(ref.job_id,WEBSITE_PREVIEW_REPAIR_JOB);
 const p=await projectWebsitePreview(f.db,project,WEBSITE_PREVIEW_REPAIR_JOB,sha,now);assert(p instanceof Response);assert.match(await p.text(),/PRIVATE DRAFT PREVIEW/);
 assert.equal(f.sqlite.prepare('SELECT output FROM hud_cloud_workforce_jobs WHERE id=?').get(job).output,original);
 f.sqlite.prepare("UPDATE hud_cloud_workforce_jobs SET revision=? WHERE id=?").run('f'.repeat(64),WEBSITE_PREVIEW_REPAIR_JOB);
 assert.equal((await projectWebsitePreview(f.db,project,WEBSITE_PREVIEW_REPAIR_JOB,sha,now)).status,409);
});

test('distinct corrective service-page copy serves safe private responsive HTML without replaying the native tool',async()=>{
 const f=fixture(),id=SOCIAL_CONTENT_COPY_JOB,serviceCopy={...copy,headline:'Social & content for your business'},body=JSON.stringify(serviceCopy),digest=createHash('sha256').update(body).digest('hex');
 f.sqlite.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256)
 VALUES(?,?,'Jane','plan','Social content','Public task',?,'v2',?,?,?,'needs_review','free-model',?,?)`).run(id,SOCIAL_CONTENT_COPY_TASK,source,now-3000,now-2000,now-1000,body,digest);
 f.sqlite.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(project,id,now-3000);
 f.sqlite.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,digest,'groq','groq/free-model','free-model',20,45,now-1000,'exact-service-receipt',0);
 assert.equal((await projectWebsitePreview(f.db,project,id,digest,now)).status,409);
 assert.equal(await projectSocialContentPreviewReference(f.db,project,now),null);
 f.sqlite.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'f'.repeat(64),now+1000,'groq/free-model','groq','free-model','fixture',now-2000);
 const ref=await projectSocialContentPreviewReference(f.db,project,now);assert.deepEqual(ref,{job_id:id,sha256:digest,href:'/api/hud/projects/website-preview/'+project+'/'+id+'/'+digest});
 const r=await projectWebsitePreview(f.db,project,id,digest,now);assert.equal(r.status,200);assert.match(r.headers.get('Content-Security-Policy'),/form-action 'none'/);
 const html=await r.text();assert.match(html,/Social &amp; content/);assert.match(html,/color-scheme:dark/);assert.doesNotMatch(html,/<script|<form|<iframe/i);
 const {handle}=await import('../integrations/hud-cloud/worker.mjs'),token='r'.repeat(40),url='https://rovor-hud-telemetry.rovordigital.workers.dev/api/hud/projects/website-preview/'+project+'/'+id+'/'+digest;
 assert.equal((await handle(new Request(url),{DB:f.db,HUD_READER_TOKEN:token},now)).status,401);
 assert.equal((await handle(new Request(url,{headers:{Authorization:'Bearer '+token}}),{DB:f.db,HUD_READER_TOKEN:token},now)).status,200);
});

test('direct generated project file card opens verified Social & content HTML and downloads it individually',()=>{
 const make=(_doc,tag,css,text='')=>({tag,css,text,children:[],append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x}});
 const linked=(_doc,text,href,css)=>({...make(null,'a',css,text),href});
 const view=mountProjectTerminalFiles({doc:{},make,linked});
 const id=SOCIAL_CONTENT_COPY_JOB,digest='b'.repeat(64),href='/api/hud/projects/website-preview/'+project+'/'+id+'/'+digest;
 view.load([],null,[],{job_id:id,sha256:digest,href:'https://foreign.example'});
 assert.equal(view.box.hidden,true);
 view.load([],null,[],{job_id:id,sha256:digest,href});
 assert.equal(view.box.hidden,false);
 const card=view.box.children[1].children[0],actions=card.children.at(-1).children;
 assert.equal(card.children[0].children[1].children[0].text,'Social & content service page');assert.equal(actions[0].href,href);
 assert.equal(actions[0].target,'_blank');assert.equal(actions[1].href,href);assert.equal(actions[1].download,'rovor-social-content.html');
});

test('private project preview exposes exact completed independent hosted quality receipt, not a human approval',async()=>{
 const {websiteQualityReference}=await import('../integrations/hud-cloud/website-copy-quality.mjs');
 const {projectWebsitePreviewReference}=await import('../integrations/hud-cloud/project-website-preview.mjs');
 const f=fixture(),ref=await projectWebsitePreviewReference(f.db,project,now),id='wr-'+job;
 const body='ACCEPT\nThe offer and next step are clear without unsupported claims.',digest=createHash('sha256').update(body).digest('hex');
 f.sqlite.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,error_code)
 VALUES(?,?,'Walter','checklist','Independent review','Private review prompt',?,?,?,?,?,'needs_review','free-model',?,?,'walter_accepted')`).run(id,job,source,sha,now-900,now-800,now-500,body,digest);
 f.sqlite.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,digest,'gemini','gemini/free-model','free-model',31,12,now-500,'review-request',0);
 const read=()=>websiteQualityReference(f.db,ref,now);
 assert.equal((await read()).independent_review.verified,false);
 f.sqlite.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'e'.repeat(64),now+1000,'gemini/free-model','gemini','free-model','fixture',now-800);
 const result=await read(),r=result.independent_review;
 assert.deepEqual(r,{state:'needs_review',verified:true,verdict:'walter_accepted',provider:'gemini',tokens_input:31,tokens_output:12,format:'exact_accept',reason:'The offer and next step are clear without unsupported claims.'});
 assert.equal(f.sqlite.prepare('SELECT human_review FROM hud_cloud_workforce_jobs WHERE id=?').get(job).human_review,'not_recorded');
 f.sqlite.prepare('UPDATE hud_cloud_workforce_jobs SET output=output||? WHERE id=?').run(' ',id);
 assert.equal((await read()).independent_review.verified,false);
 f.sqlite.prepare('UPDATE hud_cloud_workforce_jobs SET output=? WHERE id=?').run(body,id);
 f.sqlite.prepare('UPDATE hud_hosted_workforce_usage SET provider=?,requested_model=? WHERE job_id=?').run('groq','groq/free-model',id);
 f.sqlite.prepare('UPDATE hud_hosted_workforce_claims SET provider=?,route=? WHERE job_id=?').run('groq','groq/free-model',id);
 assert.equal((await read()).independent_review.verified,false);
});
test('project card shows an actual review reason without treating it as publication authorization',()=>{
 const make=(_doc,tag,css,text='')=>({tag,css,text,children:[],append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x}});
 const linked=(_doc,text,href,css)=>({...make(null,'a',css,text),href});
 const view=mountProjectTerminalFiles({doc:{},make,linked}),id=SOCIAL_CONTENT_COPY_JOB,digest='b'.repeat(64),href='/api/hud/projects/website-preview/'+project+'/'+id+'/'+digest;
 const ref={job_id:id,sha256:digest,href,independent_review:{state:'needs_review',verified:true,verdict:'walter_accepted',provider:'gemini',tokens_input:31,tokens_output:12,reason:'The offer is clear.'}};
 view.load([],null,[],ref);
 let card=view.box.children[1].children[0];
 assert(card.children.some(x=>x.text==='Independent copy review: accepted (not publication approval)'));
 assert(!card.children.some(x=>x.text==='The offer is clear.'));const review=card.children.find(x=>x.tag==='details');assert.equal(review.children[0].text,'Internal review details');assert.equal(review.children[1].text,'The offer is clear.');
 ref.independent_review.verified=false;view.load([],null,[],ref);card=view.box.children[1].children[0];
 assert(card.children.some(x=>x.text==='Independent copy review not verified'));
 assert(!card.children.some(x=>x.text==='The offer is clear.'));assert(!card.children.some(x=>x.tag==='details'));
});

test('original portfolio accepts just the fixed four studies and renders inert image-only editable HTML',async()=>{
 const {parsePortfolioCopy,renderPortfolio,PORTFOLIO_JOB}=await import('../integrations/hud-cloud/project-portfolio-preview.mjs');
 const p={headline:'Original studio studies for creative production',intro:'Explore an original collection of product design, visual environments and layered compositing studies developed as internal creative production experiments, not client work.',closing:'Discuss a creative project',entries:[
  {id:'orbital',title:'Orbital forms',caption:'Brushed titanium and ice cyan shapes frame a porcelain core against a dark studio base.',alt:'Metal rings and a porcelain sphere above a dark circular stage.'},
  {id:'product_pedestal',title:'Warm product study',caption:'A limestone and ivory stage supports an unbranded product proxy with champagne metal accents.',alt:'Graphite cylinder on a warm architectural product pedestal.'},
  {id:'editorial_tunnel',title:'Editorial tunnel',caption:'Petrol architectural frames and subtle amber edges establish a quiet central product stage.',alt:'Repeated deep blue green frames with narrow warm lights.'},
  {id:'product_composite_handoff',title:'Compositing study',caption:'Three numbered transparent foreground poses demonstrate product motion against a fixed original stage; Moho import is not verified.',alt:'Three product positions shown on light and dark backgrounds.'}
 ]};
 assert.deepEqual(parsePortfolioCopy(JSON.stringify(p)),p);
 for(const bad of [{...p,headline:'<script>alert(1)</script>'},{...p,entries:p.entries.slice(0,3)},{...p,entries:p.entries.map((x,i)=>i===3?{...x,caption:'Moho rendering was successfully executed for client delivery.'}:x)},{...p,closing:'https://example.com'}])assert.equal(parsePortfolioCopy(JSON.stringify(bad)),null);
 const imgs=Array(4).fill('data:image/png;base64,iVBORw0KGgo=');
 const html=renderPortfolio(p,imgs);
 assert.equal((html.match(/<img /g)||[]).length,4);assert(html.includes('Original studio studies, not client work'));assert(html.includes('Moho import unverified'));
 assert(!/<script|<form|https?:\/\//i.test(html));assert.throws(()=>renderPortfolio(p,['https://example.com',...imgs.slice(1)]));
 const {artifactPage}=await import('../dashboard/command-center/native-v8-9/operator-workspace.mjs');
 const digest='a'.repeat(64),href='/api/hud/projects/website-preview/'+project+'/'+PORTFOLIO_JOB+'/'+digest;
 const data={source:'private_d1_artifact_index',query:'',observed_at:now,items:[{id:PORTFOLIO_JOB,title:'Portfolio copy',employee:'Saul',finished_at:now-1,bytes:1000,output_sha256:digest,human_review:'not_recorded',portfolio_preview:href}],next:null};
 const item=artifactPage(data,'',now)?.files[0];assert(item?.portfolio);assert.equal(item.previewHref,href);assert.equal(item.href,href+'?download=1');
 assert.equal(artifactPage({...data,items:[{...data.items[0],portfolio_preview:'https://example.com'}]},'',now),null);
});

test('project navigation preserves the real project editor and puts selected details into view on phones',()=>{
 const make=(_doc,tag,css,text='')=>({tag,css,text,children:[],append(...x){this.children.push(...x)},prepend(...x){this.children.unshift(...x)}});
 const projectA={dataset:{projectId:'a'},setAttribute(name,value){this[name]=value}},projectB={dataset:{projectId:'b'},setAttribute(name,value){this[name]=value}};
 const rows=make(null,'div','rows'),editor=make(null,'section','editor');
 rows.querySelectorAll=()=>[projectA,projectB];
 const original=make(null,'h3','','Creative Production');editor.append(original);
 const view=mountProjectLayout({},make,rows,editor);
 assert.equal(view.children[0],rows);assert.equal(view.children[1],editor);
 assert.equal(editor.children[0].text,'‹ All projects');assert.equal(editor.children[1],original);
 markProjectSelection(rows,'b');assert.equal(projectA['aria-current'],'false');assert.equal(projectB['aria-current'],'true');
 let scrolls=0,focuses=0;const heading={setAttribute(name,value){this[name]=value},focus(){focuses++},scrollIntoView(){scrolls++}};
 focusProjectHeading(heading,{innerWidth:390});assert.equal(scrolls,1);assert.equal(focuses,1);
 focusProjectHeading(heading,{innerWidth:1440});assert.equal(scrolls,1);assert.equal(focuses,2);
 assert.equal(projectFileTitle('Create the editable video revision tracker'),'Video revision tracker');
 assert.equal(projectFileTitle('Walter: next operational file after Create the tracker'),'Saved operational worksheet');
});
test('private project media uses a lazy local thumbnail only for exact verified source links',()=>{
 const make=(_doc,tag,css,text='')=>({tag,css,text,children:[],append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x}});
 const linked=(_doc,text,href,css)=>({...make(null,'a',css,text),href});
 const view=mountProjectTerminalFiles({doc:{},make,linked});
 const id='f'.repeat(32),sha='e'.repeat(64),href='/api/hud/tools/terminal-file/'+id+'/'+sha,preview='/api/hud/tools/terminal-preview/'+id+'/'+sha;
 view.load([{id,sha256:sha,href,preview:'https://foreign.example',operation:'blender_studio_scene',profile:'product_pedestal',bytes:100}]);
 assert.equal(view.box.hidden,true);
 view.load([{id,sha256:sha,href,preview,operation:'blender_studio_scene',profile:'product_pedestal',bytes:100}]);
 assert.equal(view.box.hidden,false);
 const media=view.box.children[3],card=media.children[0],img=card.children.find(x=>x.tag==='img');
 assert.equal(img.src,preview);assert.equal(img.loading,'lazy');assert.equal(img.alt,'');assert.equal(img.decoding,'async');
 img.onerror();assert.equal(img.hidden,true);assert.equal(card.children.find(x=>x.css==='rw-actions').children[0].href,preview);
});

test('reviewed business document card offers actual editable file and denies mismatched references',()=>{
 const make=(_doc,tag,css,text='')=>({tag,css,text,children:[],append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},addEventListener(){}});
 const linked=(_doc,text,href,css)=>({...make(null,'a',css,text),href});
 const view=mountProjectTerminalFiles({doc:{},make,linked});
 const id='gc-biz-client-operations-intake-correction-v1',sha256='a'.repeat(64),href='/api/hud/workforce/artifact/'+id+'/'+sha256+'/reviewed-docx';
 const file={id,sha256,href,title:'Client intake and quote instructions',verified:true};
 view.load([],null,[],null,[],1,null,[],null,[{...file,href:'https://foreign.example'}]);
 assert.equal(view.box.children[1].children.length,0);
 view.load([],null,[],null,[],1,null,[],null,[{...file,verified:false}]);assert.equal(view.box.children[1].children.length,0);
 view.load([],null,[],null,[],1,null,[],null,[file]);const card=view.box.children[1].children[0];
 assert.equal(card.children[0].children[1].children[0].text,file.title);assert.match(card.children[0].children[1].children[1].text,/Reviewed by Walter/);assert.equal(card.children[1].href,href);assert.equal(card.children[1].download,'');
});

test('creative worksheet cards link exact spreadsheet files and distinguish reviewed output from validated templates',()=>{
 const make=(_doc,tag,css,text='')=>({tag,css,text,children:[],append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},addEventListener(){}});
 const linked=(_doc,text,href,css)=>({...make(null,'a',css,text),href});
 const view=mountProjectTerminalFiles({doc:{},make,linked}),id='gc-objective-'+'b'.repeat(40),sha256='a'.repeat(64),href='/api/hud/projects/creative-worksheet/'+id+'/'+sha256;
 const file={id,task_id:'rovor-creative-moho-rig-handoff-20261228',title:'Moho rig & timing handoff',sha256,href,bytes:250,project_revision:2,mode:'reviewed_csv'};
 const load=files=>view.load([],null,[],null,[],2,null,[],null,[],null,files);
 for(const bad of [{...file,href:'https://foreign.example'},{...file,project_revision:1},{...file,title:'Untrusted title'}]){load([bad]);assert.equal(view.box.children[1].children.length,0);}
 load([file]);let card=view.box.children[1].children[0];
 assert.equal(card.children[0].children[1].children[0].text,file.title);assert.match(card.children[0].children[1].children[1].text,/Reviewed by Walter/);assert.equal(card.children[1].href,href);
 load([{...file,mode:'validated_blank_template'}]);card=view.box.children[1].children[0];assert.match(card.children[0].children[1].children[1].text,/Validated blank worksheet/);assert.doesNotMatch(card.children[0].children[1].children[1].text,/Reviewed by Walter/);
});
