#!/usr/bin/env node
'use strict';
// Headless Chromium responsive QA with MOCKED private OmniRoute responses.
// This is not proof that real Mac inference or iOS Safari hardware works.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const http=require('node:http');
const {createHash}=require('node:crypto');
const {spawn,spawnSync}=require('node:child_process');
const js=fs.readFileSync(path.resolve(__dirname,'../dashboard/command-center/native-v8-9/hud-chat.js'),'utf8');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const model='openrouter/example:free',otherModel='mistral/owner-approved-test-route',jobId='051bf69b-cc2d-4453-825e-8d10f16556b4';
const fixtureFile='Original private text <script>never active</script> 🎬',fileDigest=createHash('sha256').update(fixtureFile).digest('hex'),fileStamp=Date.now()-2000;
const views=[[390,844,'iPhone'],[820,1180,'iPad portrait'],[1180,820,'iPad landscape'],[1440,900,'Windows/Mac desktop']];
let geminiVerified=false,websiteReceipt=null,websiteInspections=0,websiteLinkReceipt=null,websiteLinkChecks=0,discoveryReceipt=null,discoveryAudits=0,hostedCatalogVerified=true,groundedAdmissionCold=false,ideas=[],archivedIdeas=new Set();
let server,chrome,ws,tmp,serial=0,submits=0,readinessRequests=0,polls=0,submittedPayload=null,chromeLog='',chromeExit=null,editQueues=0,editPayload=null,typedWorkSubmissions=0,typedWorkPayload=null,evolveRequests=0,workLookupRequests=0;
const editFixtureId='gc-patch-src-'+'f'.repeat(40),editFixtureSource='  #screen .drawer header{\n    font-size:12px!important;\n  }',editFixtureHash=createHash('sha256').update(editFixtureSource).digest('hex');
let terminalRateLimit=false,sourceDraftOpened=false;
let usageFormPosts=0;
let artifactIndexFailure=0;
let terminalFixtureCalls=0;
const submittedJobs=new Map(),fixtureProjects=new Map(),fixtureAssignmentLinks=new Map(),fixtureKnowledge=new Map(),fixtureReportLinks=new Map(),fixtureDocLinks=new Map(),fixtureOwnerDocs=new Map(),fixtureConcepts=[],fixtureMemories=[];
const fixtureJpeg=Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCABAAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDj6KKK9s8oKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooA/9k=','base64'),fixtureJpegSha=createHash('sha256').update(fixtureJpeg).digest('hex');
// Tiny locally generated silent VP8 clip: real media decoding, no model call.
const fixtureWebm=Buffer.from('GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAJUEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEjTbuMU6uEHFO7a1OsggI+7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjEuNy4xMDNXQYxMYXZmNjEuNy4xMDNEiYhAf0AAAAAAABZUrmvIrgEAAAAAAAA/14EBc8WIVxCxjz1s5C2cgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QF9eEA4JCwgSC6gSCagQJVsIRVuYEBElTDZ/tzc59jwIBnyJlFo4dFTkNPREVSRIeMTGF2ZjYxLjcuMTAzc3PWY8CLY8WIVxCxjz1s5C1nyKFFo4dFTkNPREVSRIeUTGF2YzYxLjE5LjEwMSBsaWJ2cHhnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAwLjUwMDAwMDAwMAAfQ7Z1QJXngQCjpIEAAIAwAgCdASogACAAAEcIhYWImYSIAgIAB5DzycD+/6tQgKOZgQBkANEBAAUQrAAYAB5X9AwAD5gA/va5AKOZgQDIANEBAAUQrAAYAB5X9AwAD5gA/va5AKOZgQEsANEBAAUQrAAYAB5X9AwAD5gA/va5AKOZgQGQANEBAAUQrAAYAB5X9AwAD5gA/va5ABxTu2uRu4+zgQC3iveBAfGCAaPwgQM=','base64');
const artIndexId='11111111-1111-4111-8111-111111111111';
let conceptEnabled=false,conceptSubmits=0,referenceVisionEnabled=false;const manualConceptPending=new Map();
let voiceSubmits=0,voiceJob=null;
let hostedFileDecisionFixture=false;
let optionalModelSearchFixture=false;
let inlineOverviewFixture=false;
const inlineChecklistId='d'.repeat(32),inlineChecklist='check_id,deliverable_type,check,expected_from_approved_brief\nQC-01,Video,Play the complete export and confirm audio clarity,\nQC-02,Animation,Inspect motion and timing,\nQC-03,Website,Check every visible link,\n',inlineChecklistSha=createHash('sha256').update(inlineChecklist).digest('hex');
const inlinePageId='c'.repeat(32),inlinePage='<html><head><title>Creative delivery status</title></head><body><main><h1>Creative delivery status</h1><p>Actual saved project fields.</p><section><h2>Project scope</h2><div contenteditable="true" aria-label="Approved scope">Pending</div></section><section><h2>Next milestones</h2><div contenteditable="true" aria-label="Next milestone">Pending</div></section></main></body></html>',inlinePageSha=createHash('sha256').update(inlinePage).digest('hex');
const fixtureSvgId='f'.repeat(32),fixtureSvg='<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080"><rect width="1080" height="1080" fill="#1F3828"/><text x="40" y="70" fill="#fff">Brand study</text></svg>',fixtureSvgSha=createHash('sha256').update(fixtureSvg).digest('hex');
let draftRejectSeen=false,pythonDirectCalls=0,pythonDirectBody=null,pythonDirectReady=false,pythonDirectReads=0;
 let routeCatalogStale=false,privateReadFailure=false,usageRefreshes=0,usageRefreshAt=0,providerPauseAt=null,providerPauseWrites=0,ownerSessionValid=true,ownerSessionDelay=0,ownerSessionReads=0,workforceStatusReads=0,runtimeRss=41943040,hostedUsageReads=0,usageRemaining=16;
let canonicalEnabled=false,canonicalSubmissions=0,projectCanonicalSubmissions=0,projectTaskMode=false,batchFixtureMode=false,batchSubmissions=0,controlReady=false,reserveFixture=false,sourceWaitFixture=false,controlWrites=[],nativeReviewVerdict='not_recorded',nativeReviewApplied=false,nativeReviewWrites=0,cancelFixture=null,cancelWrites=0,uncertainFixture=null;
const controlExpiry=253402214399999;
const canonicalItem={job_id:'gc-'+'b'.repeat(48),task_id:'fixture-canonical-review',employee:'Mike',kind:'code_review',title:'Review public HUD source',prompt:'Review only the supplied public source. Return a concrete useful proposal.',source_commit:'c'.repeat(40),revision:'v2'};
canonicalItem.packet_sha256=createHash('sha256').update(JSON.stringify([canonicalItem.job_id,canonicalItem.task_id,canonicalItem.employee,canonicalItem.kind,canonicalItem.title,canonicalItem.prompt,canonicalItem.source_commit])).digest('hex');
const projectCanonicalItem={...canonicalItem,job_id:'gc-'+'d'.repeat(48),task_id:'fixture-project-canonical-review',title:'Review public project source'};
projectCanonicalItem.packet_sha256=createHash('sha256').update(JSON.stringify([projectCanonicalItem.job_id,projectCanonicalItem.task_id,projectCanonicalItem.employee,projectCanonicalItem.kind,projectCanonicalItem.title,projectCanonicalItem.prompt,projectCanonicalItem.source_commit])).digest('hex');
const batchFixtureItems=['1','2'].map((x,i)=>{const item={...canonicalItem,job_id:'gc-'+x.repeat(48),task_id:'fixture-batch-'+x,employee:i?'Gus':'Hank',title:'Review public batch '+x,prompt:'Review exact public source item '+x};item.packet_sha256=createHash('sha256').update(JSON.stringify([item.job_id,item.task_id,item.employee,item.kind,item.title,item.prompt,item.source_commit])).digest('hex');return item;});


const sourceText='/* real fixture styling */\n.rw{color:white}',sourceDigest=createHash('sha256').update(sourceText).digest('hex');
const missionSha='b'.repeat(40),missionId='hud-hosted-worker-employee-dispatch-20261222';
let fixtureMainSha=missionSha,fixtureMainStatus=200;const fixtureCoordinationReads={head:0,tasks:0,routing:0};
const missionFixture={id:missionId,title:'Fixture shared engineering objective',status:'active',updated_at:new Date().toISOString(),next_action:'Prove exact free route before a real assignment',acceptance:'Exact receipt and zero paid fallback',evidence:{product_scope_register:{revision:'fixture-r1',scope:'Full product roadmap, not execution evidence',roadmap:[{gate:'P0 / foundation',features:[['free-routes','Independent account entitlement','Unverified','Exact free receipt'],['chat','Hosted chat','Partial','Actual response']]}]}}};
const callbacks=new Map();
const cmd=(method,params={})=>new Promise((resolve,reject)=>{
  const id=++serial;callbacks.set(id,{resolve,reject});
  ws.send(JSON.stringify({id,method,params}));
});
async function evaluate(script){
  const result=await cmd('Runtime.evaluate',{expression:'(()=>{'+script+'})()',returnByValue:true,awaitPromise:true});
  if(result.exceptionDetails)throw Error('Browser JS exception: '+JSON.stringify(result.exceptionDetails));
  return result.result.value;
}
async function waitFor(fn,label,attempts=100){
  for(let i=0;i<attempts;i++){try{const v=await fn();if(v)return v;}catch{}await delay(100);}
  throw Error('Browser timed out: '+label);
}
const respond=(res,data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
async function main(){
  let packetFixture=false;
  server=http.createServer(async(req,res)=>{
    const route=new URL(req.url,'http://127.0.0.1').pathname;
    if(packetFixture&&req.url==='/api/hud/projects?id=a8c81b20-2dd6-4cf6-a839-881339d22901'){
     res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify({source:'private_d1_project_library',project:{id:'a8c81b20-2dd6-4cf6-a839-881339d22901',revision:3}}));
    }
    if(packetFixture&&req.url==='/api/hud/projects/delivery-packet?id=a8c81b20-2dd6-4cf6-a839-881339d22901&revision=3'){
     const bytes=Buffer.from('UEsDBBQAAAAAAKuRm10bqtG+IgAAACIAAAAKAAAAaW5kZXguaHRtbDx0aXRsZT5Mb2NhbCBST1ZPUiBmaXh0dXJlPC90aXRsZT5QSwECFAMUAAAAAACrkZtdG6rRviIAAAAiAAAACgAAAAAAAAAAAAAAgAEAAAAAaW5kZXguaHRtbFBLBQYAAAAAAQABADgAAABKAAAAAAA=','base64');
     res.writeHead(200,{'Content-Type':'application/zip','X-ROVOR-Packet-SHA256':createHash('sha256').update(bytes).digest('hex')});return res.end(bytes);
    }
    const assets=path.resolve(__dirname,'../dashboard/command-center/native-v8-9');
    if(route==='/'&&new URL(req.url,'http://127.0.0.1').searchParams.has('workspaceFixture')){
      const home=fs.readFileSync(path.join(assets,'index.html'),'utf8');
      const inject='<link rel="stylesheet" href="/hud-mobile.css"><script src="/hud-quota.js"></script><script src="/hud-chat.js"></script><link rel="stylesheet" href="/operator-workspace.css"><script type="module" src="/operator-workspace-start.mjs"></script>';
      res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src data: blob: 'self'; media-src blob: 'self'; connect-src 'self'"});
      const mockGitHub='<script>const originalFetch=window.fetch.bind(window);window.fetch=(input,opts)=>{const u=String(input);if(u.includes("api.github.com/repos/TeamRovor/rovor-video-engine/"))return originalFetch("/fixture-github/"+(u.endsWith("/commits/main")?"head":"feed"),opts);if(u.includes("raw.githubusercontent.com/TeamRovor/rovor-video-engine/"))return originalFetch("/fixture-github/"+(u.endsWith("/coordination/tasks.json")?"tasks":u.endsWith("/coordination/work-routing.json")?"routing":"source"),opts);return originalFetch(input,opts);};</script>';
      const {privateWorkspaceShell}=await import('../integrations/hud-cloud/worker.mjs');
      const shell=privateWorkspaceShell(home);
      assert(!shell.includes('id="hud"')&&!shell.includes('id="interactiveEarth"'));
      return res.end(shell.replace('<head>','<head>'+mockGitHub).replace('</body>',inject+'</body>'));
    }
    if(['/operator-workspace-start.mjs','/operator-workspace.mjs','/mission-atlas.mjs','/studio-audio.mjs','/studio-video.mjs','/studio-image.mjs','/studio-media-loader.mjs','/project-documents.mjs','/project-terminal-files.mjs','/project-milestones.mjs','/project-revisions.mjs','/assignment-readiness.mjs','/studio-web-links.mjs','/chat-web-tool-summary.mjs','/chat-private-read-tools.mjs','/chat-autonomy.mjs','/chat-draft-store.mjs','/chat-viewport.mjs','/chat-read-intents.mjs','/engineering-mission.mjs','/creative-brand-frame.mjs','/workforce-job-detail.mjs','/ask-context.mjs','/native-app-preview.mjs','/commercial-chat.mjs','/ask-interactions.css','/operator-workspace.css','/hud-mobile.css','/hud-quota.js'].includes(route)){
      const file=route==='/hud-quota.js'?'live-quota-board.js':route.slice(1);
      let body=fs.readFileSync(path.join(assets,file),'utf8');
      // The source guard remains exact in production. Only this localhost QA
      // fixture substitutes its own host to exercise otherwise identical UI.
      if(route==='/operator-workspace-start.mjs')body=body.replace("const PRIVATE=new Set(['rovor-hud-telemetry.rovordigital.workers.dev','employees.rovordigital.com'])","const PRIVATE=new Set(['127.0.0.1'])");
      res.writeHead(200,{'Content-Type':route.endsWith('.css')?'text/css':'text/javascript'});return res.end(body);
    }
    if(route==='/fixture-github/head'){fixtureCoordinationReads.head++;return respond(res,{sha:fixtureMainSha},fixtureMainStatus);}
    if(route==='/fixture-github/tasks'){fixtureCoordinationReads.tasks++;return respond(res,{tasks:[missionFixture]});}
    if(route==='/fixture-github/routing'){fixtureCoordinationReads.routing++;return respond(res,{tasks:{}});}
    if(route==='/fixture-github/source'){res.writeHead(200,{'Content-Type':'text/plain'});return res.end(sourceText);}
    if(route==='/api/hud/workforce/repo-catchup'){
      assert.equal(req.method,'GET');
      const at=Date.now(),head='b'.repeat(40),prior='a'.repeat(40);
      return respond(res,{source:'rovor_private_repo_catchup',state:'ready',checked_at:at,observed_at:at-1000,snapshot_freshness:'fresh',private_reader_required:true,mac_required:false,model_called:false,repository_written:false,
        snapshot:{head_sha:head,recent_commit_shas:[head,prior],scanned_commit_count:2,changed_paths:['dashboard/command-center/native-v8-9/hud-chat.js'],changed_paths_truncated:false,failed_run_ids:[7],recent_success_run_ids:[8],open_issue_numbers:[],open_pr_numbers:[12]}});
    }
    if(route==='/api/hud/github/source'){
      const file=new URL(req.url,'http://127.0.0.1').searchParams.get('path');
      return respond(res,{source:'reviewed_github_checkout',repo:'TeamRovor/rovor-video-engine',path:file,commit:'a'.repeat(40),text:sourceText,truncated:false,sha256:sourceDigest,bytes:Buffer.byteLength(sourceText),fetched_live:false,can_write:false,mac_required:false});
    }
    if(route==='/fixture-github/feed')return respond(res,[]);
    if(route==='/api/hud/owner/documents'){
      const source='private_d1_owner_documents';
      if(req.method==='POST'){
        let raw='';for await(const part of req)raw+=part.toString();const b=JSON.parse(raw);
        if(b.action==='remove'){const row=fixtureOwnerDocs.get(b.id);assert.equal(row?.sha256,b.sha256);fixtureOwnerDocs.delete(b.id);return respond(res,{source,id:b.id,removed:true});}
        assert.equal(b.action,'save');const bytes=Buffer.from(b.content_b64,'base64');assert.equal(createHash('sha256').update(bytes).digest('hex'),b.sha256);
        const row={id:b.id,name:b.name,bytes:bytes.length,created_at:Date.now(),sha256:b.sha256,href:'/api/hud/owner/document/'+b.id+'/'+b.sha256};
        fixtureOwnerDocs.set(b.id,{...row,original:bytes});return respond(res,{source,item:row,duplicate:false},201);
      }
      const items=[...fixtureOwnerDocs.values()].map(({original,...r})=>r);
      return respond(res,{source,items,active_limit:20,file_byte_limit:16384,total_saved_bytes:items.reduce((n,x)=>n+x.bytes,0),lifetime_id_limit:1000,used_ids:items.length});
    }
    if(route.startsWith('/api/hud/owner/document/')){
      const found=[...fixtureOwnerDocs.values()].find(x=>x.href===route);
      if(!found)return respond(res,{error:'document_unavailable_or_changed'},404);
      res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Content-Disposition':'attachment; filename="'+found.name+'"','X-ROVOR-Output-SHA256':found.sha256});return res.end(found.original);
    }
    if(route==='/api/hud/tools/reports'||route.startsWith('/api/hud/tools/report/')){
      const receipts=[['website',websiteReceipt],['search-discovery',discoveryReceipt]].filter(x=>x[1]).map(([kind,receipt],i)=>{
        const id=i?'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb':'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',original=JSON.stringify(receipt.result),digest=createHash('sha256').update(original).digest('hex');
        return {original,item:{id,kind,actor:receipt.actor||'owner',finished_at:receipt.finished_at,bytes:Buffer.byteLength(original),sha256:digest,href:'/api/hud/tools/report/'+kind+'/'+id+'/'+digest,tool:kind==='website'?'website.inspect_home':'search.discovery',path:null}};
      });
      const old=websiteReceipt?{...websiteReceipt.result,observed_at:websiteReceipt.result.observed_at-86400000,title:'Older homepage report'}:null;
      const older=old?(()=>{const original=JSON.stringify(old),sha256=createHash('sha256').update(original).digest('hex'),id='cccccccc-cccc-4ccc-cccc-cccccccccccc';return {original,item:{id,kind:'website',actor:'worker',finished_at:old.observed_at,bytes:Buffer.byteLength(original),sha256,href:'/api/hud/tools/report/website/'+id+'/'+sha256,tool:'website.inspect_home',path:null}};})():null;
      if(route!=='/api/hud/tools/reports'){
       const found=[...receipts,...(older?[older]:[])].find(x=>x.item.href===route);if(!found)return respond(res,{error:'report_unavailable'},404);
       res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','X-ROVOR-Output-SHA256':found.item.sha256});return res.end(found.original);
      }
      const q=new URL(req.url,'http://127.0.0.1').searchParams;
      if(q.size){assert.equal(q.size,3);return respond(res,{source:'private_d1_tool_reports',items:older?[older.item]:[],more:false,next:null,unreadable:0});}
      const last=receipts.at(-1)?.item,more=!!older&&!!last;
      return respond(res,{source:'private_d1_tool_reports',items:receipts.map(x=>x.item),more,next:more?{at:last.finished_at,id:last.id,kind:last.kind}:null,unreadable:0});
    }
    if(route==='/api/hud/tools/search-discovery')return respond(res,{source:'rovor_search_discovery_receipts',receipt:discoveryReceipt,in_progress:false});
    if(route==='/api/hud/owner/search-discovery-audit'&&req.method==='POST'){
      discoveryAudits++;const at=Date.now();
      discoveryReceipt={id:'fixture-discovery',started_at:at,finished_at:at,result:{source:'rovor_public_search_discovery',observed_at:at,files:[{kind:'robots',url:'https://www.rovordigital.com/robots.txt',state:'observed_robots',http_status:200,bytes:74,sha256:'a'.repeat(64),wildcard_agent:true,root_disallow_directive:false,declares_site_sitemap:true,sitemap_directives:1},{kind:'sitemap',url:'https://www.rovordigital.com/sitemap.xml',state:'observed_sitemap',http_status:200,bytes:172,sha256:'b'.repeat(64),document_type:'urlset',location_elements:1,homepage_listed:true}]}};
      return respond(res,{source:'rovor_search_discovery_receipts',receipt:discoveryReceipt,in_progress:false,reused:false});
    }
    if(route==='/api/hud/tools/website')return respond(res,{source:'rovor_website_receipts',receipt:websiteReceipt,in_progress:false,maintenance:{state:'waiting',next_eligible_at:Date.now()+12*3600000},...(websiteReceipt?{comparison:{source:'private_saved_website_comparison',previous_observed_at:websiteReceipt.result.observed_at-3600000,previous_http_status:200,content:'changed_prefix'}}:{})});
    if(route==='/api/hud/tools/website-link')return respond(res,{source:'rovor_website_link_receipts',receipt:websiteLinkReceipt,in_progress:false});
    if(route==='/api/hud/owner/website-link-check'&&req.method==='POST'){
      let raw='';for await(const part of req)raw+=part.toString();const value=JSON.parse(raw);assert.deepEqual(value,value.mode==='html'?{path:'/services',mode:'html'}:{path:'/services'});websiteLinkChecks++;const at=Date.now();
      const result={source:'rovor_public_website_tool',tool:'website.check_link',path:'/services',requested_url:'https://rovordigital.com/services',observed_at:at,state:'redirect_observed',http_status:302};
      if(value.mode==='html')Object.assign(result,{tool:'website.inspect_page',final_url:result.requested_url,state:'inspected',http_status:200,bytes:200,sha256:'a'.repeat(64),title:'Service fixture',description_tag:true,viewport_tag:true,canonical_tag:false,static_accessibility:{language:'declared',viewport_zoom:'no_restriction_observed'}});
      websiteLinkReceipt={id:'fixture-link',actor:'owner',started_at:at,finished_at:at,result};
      return respond(res,{source:'rovor_website_link_receipts',receipt:websiteLinkReceipt,in_progress:false,reused:false});
    }
    if(route==='/api/hud/owner/website-inspect'&&req.method==='POST'){
      websiteInspections++;const at=Date.now();websiteReceipt={id:'fixture-website',actor:'owner',started_at:at,finished_at:at,result:{source:'rovor_public_website_tool',tool:'website.inspect_home',final_url:'https://rovordigital.com/',observed_at:at,state:'inspected_prefix',http_status:200,title:'Test website',viewport_tag:true,description_tag:true,canonical_tag:false,head_complete:true,static_accessibility:{language:'missing',viewport_zoom:'restriction_declared'},navigation:{source:'sampled_html_navigation',coverage:'prefix',paths:['/services','/about'],more:false,fragment_refs:1,relative_suppressed:false},sample_bytes:524288,sample_sha256:'a'.repeat(64)}};
      return respond(res,{source:'rovor_website_receipts',receipt:websiteReceipt,in_progress:false,maintenance:{state:'waiting',next_eligible_at:Date.now()+12*3600000},reused:false,comparison:{source:'private_saved_website_comparison',previous_observed_at:websiteReceipt.result.observed_at-3600000,previous_http_status:200,content:'changed_prefix'}});
    }
    if(route==='/api/hud/owner/omniroute-provider'){
      if(req.method==='GET'){
        const q=new URL(req.url,'http://127.0.0.1').searchParams;
        assert.equal(q.size,1);assert.equal(q.get('provider'),'mistral');
        return respond(res,{source:'private_hosted_provider_pause_state',provider:'mistral',paused_at:providerPauseAt,observed_at:Date.now()});
      }
      assert.equal(req.method,'POST');let raw='';for await(const part of req)raw+=part.toString();const b=JSON.parse(raw);
      assert.equal(b.provider,'mistral');assert.equal(b.expected_paused_at,providerPauseAt);
      if(b.action==='pause'){assert.equal(b.confirm,'pause_one_hosted_provider');providerPauseAt=Date.now();}
      else{assert.equal(b.action,'resume');assert.equal(b.confirm,'resume_one_hosted_provider');providerPauseAt=null;}
      providerPauseWrites++;return respond(res,{source:'private_hosted_provider_pause',provider:b.provider,paused_at:providerPauseAt,model_call_started:false,global_stop_changed:false,connection_changed:false});
    }
    if(route==='/api/hud/omniroute/route-admission'){
      if(privateReadFailure)return respond(res,{error:'fixture_unavailable'},503);
      const at=Date.now(),providers=['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface'].map(provider=>{
        if(groundedAdmissionCold)return {provider,verified_policy_routes:0,held_routes:0,selectable_routes:null,cooldown_retry_at:null,state:'no_current_free_policy',output_count_30d:0,last_output_at:null,owner_paused_at:null};
        if(provider==='mistral'&&providerPauseAt!==null)return {provider,verified_policy_routes:1,held_routes:0,selectable_routes:0,cooldown_retry_at:null,state:'owner_paused',output_count_30d:0,last_output_at:null,owner_paused_at:providerPauseAt};
        if(provider==='openrouter'||provider==='mistral')return {provider,verified_policy_routes:1,held_routes:0,selectable_routes:1,cooldown_retry_at:null,state:'selectable',output_count_30d:0,last_output_at:null,owner_paused_at:null};
        if(provider==='groq')return {provider,verified_policy_routes:1,held_routes:1,selectable_routes:0,cooldown_retry_at:at+120000,state:'cooldown',output_count_30d:1,last_output_at:at-1000,owner_paused_at:null,tokens_input_30d:30,tokens_output_30d:12};
        return {provider,verified_policy_routes:0,held_routes:0,selectable_routes:0,cooldown_retry_at:null,state:'no_current_free_policy',output_count_30d:0,last_output_at:null,owner_paused_at:null,...(provider==='gemini'?{last_free_check_at:at-120000}:{})};
      });
      if(optionalModelSearchFixture)providers.push({provider:'requesty',workforce_only:true,verified_policy_routes:1,held_routes:0,selectable_routes:1,cooldown_retry_at:null,state:'selectable',output_count_30d:1,last_output_at:at-1000,owner_paused_at:null,tokens_input_30d:10,tokens_output_30d:8});
      return respond(res,{source:'private_hosted_route_admission',mac_required:false,observed_at:at,stop_open:true,catalog_observed_at:at-1000,providers,chat_recorded_usage:{source:'private_hosted_chat_recorded_usage',observed_at:at,window_start:(Math.floor(at/86400000)-29)*86400000,rows:[{provider:'groq',replies:2,input_tokens:90,output_tokens:120,first_at:at-1000,last_at:at}]},model_receipts_30d:[{provider:'groq',model:'openai/gpt-oss-20b',outputs:1,input_tokens:30,output_tokens:12,last_output_at:at-1000},...(optionalModelSearchFixture?[{provider:'requesty',model:'google/gemma-4-31b-it',outputs:1,input_tokens:10,output_tokens:8,last_output_at:at-1000}]:[])]});
    }
    if(route==='/usage'&&req.method==='GET'){
      const {usageScreen}=await import('../integrations/hud-cloud/omniroute-access.mjs');
      const db={prepare(){return {first:async()=>null,all:async()=>({results:[]}),bind(){return this;}};}};
      const page=await usageScreen(db,null,Date.now(),'cloud');
      res.writeHead(page.status,Object.fromEntries(page.headers));return res.end(await page.text());
    }
    if(route==='/api/hud/owner/omniroute-usage'){
      if(String(req.headers.accept).includes('text/html')){
        usageFormPosts++;return respond(res,{origin_verified:req.headers.origin===origin},req.headers.origin===origin?200:403);
      }
      assert.equal(req.method,'POST');assert.equal(req.headers.accept,'application/json');usageRefreshes++;usageRefreshAt=Date.now();
      return respond(res,{source:'hosted_omniroute_owner_refresh',state:'refreshed',observed_at:usageRefreshAt,model_call_started:false});
    }
    if(route==='/api/hud/provider-catalogs'){
      const at=Date.now(),providers=['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface'].map(provider=>provider==='openrouter'?{provider,catalog_source:'direct_provider',status:'catalog_received',freshness:'fresh',direct_setup_blocker:null,free_model_daily_requests:{source:'authenticated_openrouter_key_free_model_daily_requests',scope:'provider_account',used:12,limit:50,remaining:38,observed_at:at,resets_at:(Math.floor(at/86400000)+1)*86400000}}:{provider});
      return respond(res,{source:'cloudflare_site_catalog_bridge',mac_required:false,providers,gemini_project_limits:{source:'google_service_usage_bound_project_limits',state:'verified_limits',observed_at:at,limits:[{model:'gemini-3.5-flash-lite',unit:'requests',window:'minute',location:null,location_dimension:null,limit:15}]}});
    }
    if(route==='/api/hud/omniroute/hosted-usage'){
      hostedUsageReads++;if(privateReadFailure)return respond(res,{error:'fixture_unavailable'},503);
      const at=Date.now(),summary=new URL(req.url,'http://127.0.0.1').searchParams.get('view')==='summary';
      return respond(res,{source:'hosted_omniroute_saved_usage',window:'retained_current_connections',
       connection_checks_excluded:true,observed_at:at,refresh:{source:'registered_vps_usage_refresh_lease',state:'last_refresh_confirmed',last_attempt_at:at-1000,next_eligible_at:at-1000+600000},connection_inventory:['openrouter','groq','gemini','nvidia','cloudflare-ai','mistral','cohere','sambanova','huggingface'].map(provider=>({provider,connection_count:provider==='groq'?2:provider==='gemini'?1:0,enabled_count:provider==='groq'?1:0})),providers:[{provider:'groq',calls:4,ok:3,tokens:21,limits:[{key:'requests_per_day',total:20,left:usageRemaining,used:20-usageRemaining,reset:at+3600000,currency:null}]}],
       ...(summary?{detail_mode:'summary'}:{}),model_details:summary?[]:[{at,provider:'groq',usage:{coverage:'complete',models:[{id:'model-a',calls:3,ok:2,input_tokens:5,output_tokens:7},{id:'model-a-high',calls:1,ok:1,input_tokens:3,output_tokens:6}]},
        catalog:{reported:2,complete:true,models:[{id:'gr/model-a',free_tag:true},{id:'gr/model-a-high',free_tag:false}]}}]});
    }
    if(route.startsWith('/api/hud/tools/voice-preview/')){const wav=Buffer.alloc(4844);wav.write('RIFF',0);wav.writeUInt32LE(4836,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(24000,24);wav.writeUInt32LE(48000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(4800,40);for(let i=0;i<2400;i++)wav.writeInt16LE(Math.round(Math.sin(i/20)*12000),44+2*i);res.writeHead(200,{'Content-Type':'audio/wav','Content-Length':wav.length});res.end(wav);return;}
    if(route==='/api/hud/tools/voice'||route.startsWith('/api/hud/tools/voice/')){
      if(req.method==='POST'){let raw="";for await(const part of req)raw+=part.toString();const body=JSON.parse(raw);voiceSubmits++;assert.equal(body.text,'A private test line.');assert.equal(body.voice,'Luna');voiceJob={id:body.client_id,state:'complete',voice:'Luna',speed:0.96,sha256:'b'.repeat(64)};return respond(res,{job:voiceJob});}
      return respond(res,{ready:true,job:voiceJob});
    }
    if(route==='/api/hud/tools/artwork'){
      assert.equal(req.method,'GET');const at=Date.now(),href='/api/hud/tools/concept-image/'+artIndexId+'/'+fixtureJpegSha;
      return respond(res,{source:'private_d1_brand_artwork',observed_at:at,artwork_count:1,shortlisted_count:0,review_attempt_count:1,reserved_neuron_estimate_today:250,local_reservation_cap:2000,provider_usage_verified:false,items:[
        {id:artIndexId,recipe:'website-hero',generator:'@cf/black-forest-labs/flux-2-klein-4b',review_model:'@cf/moondream/moondream3.1-9B-A2B',source_blob:'a'.repeat(40),reference_sha256:'b'.repeat(64),image_sha256:fixtureJpegSha,image_mime:'image/jpeg',review_state:'rejected',review_sha256:'c'.repeat(64),review_finished_at:at-1000,score:65,recommendation:'none',reason:'The mark is crowded by the background.',started_at:at-2000,finished_at:at-1500,state:'saved',width:64,height:64,size:fixtureJpeg.length,feedback_category:null,href}
      ]});
    }
    if(route==='/api/hud/tools/concept-images')return respond(res,{source:'private_d1_concept_images',observed_at:Date.now(),items:fixtureConcepts,next:null,saved_count:fixtureConcepts.length,saved_limit:100,attempts_rolling_day:fixtureConcepts.length,attempt_limit:12,hold_until:0,stop_open:conceptEnabled});
    if(route==='/api/hud/tools/terminal'&&req.method==='POST'){
      let raw='';for await(const part of req)raw+=part.toString();const body=JSON.parse(raw),operation=body.operation;assert(['website_starter_kit','brand_motion_clip','brand_raster_kit','blender_studio_scene'].includes(operation));terminalFixtureCalls++;
      return respond(res,{source:'github_public_terminal',task_id:'a'.repeat(32),operation,...(body.profile?{profile:body.profile}:{}),state:'complete',inference_used:false,external_publication:false,...(['brand_motion_clip','brand_raster_kit','blender_studio_scene'].includes(operation)?{archive_url:'/api/hud/tools/terminal-file/'+'a'.repeat(32)+'/'+'b'.repeat(64),...(operation==='brand_motion_clip'?{preview_url:'/api/hud/tools/terminal-preview/'+'a'.repeat(32)+'/'+'b'.repeat(64)}:{})}:{}),run_url:'https://github.com/TeamRovor/rovor-video-engine/actions/runs/123',artifact_url:'https://github.com/TeamRovor/rovor-video-engine/actions/runs/123/artifacts/456',artifact_sha256:'b'.repeat(64),source_commit:'c'.repeat(40)});
    }
    if(route==='/api/hud/tools/artwork-request'&&req.method==='POST'){
      let raw='';for await(const part of req)raw+=part.toString();const b=JSON.parse(raw);assert.equal(b.confirm_public_prompt,b.reference?'cloudflare_free_public_reference_v1':'cloudflare_free_brand_artwork_v1');if(b.reference){const raw=Buffer.from(b.reference.base64,'base64');assert.equal(raw.length,b.reference.bytes);assert.equal(createHash('sha256').update(raw).digest('hex'),b.reference.sha256);assert(b.reference.width<512&&b.reference.height<512&&raw.length<=21504);}assert(conceptEnabled);conceptSubmits++;
      const item={id:b.id,prompt:b.prompt,aspect:b.aspect,started_at:Date.now(),finished_at:Date.now(),state:'saved',reason:null,cache:null,width:64,height:64,bytes:fixtureJpeg.length,sha256:fixtureJpegSha,artwork:{generator:'@cf/black-forest-labs/flux-2-klein-4b',review_model:'@cf/moondream/moondream3.1-9B-A2B',source_blob:'c'.repeat(40),reference_sha256:'a'.repeat(64),mime:'image/jpeg',review_state:'pending',score:null,recommendation:null,reason:null,review_sha256:null}};
      if(b.prompt.endsWith('390')){manualConceptPending.set(b.id,item);return respond(res,{source:'private_d1_cloudflare_artwork_request',id:b.id,state:'waiting',item:null});}
      fixtureConcepts.unshift(item);return respond(res,{source:'private_d1_cloudflare_artwork_request',id:b.id,state:'saved',item});
    }
    if(route.startsWith('/api/hud/tools/artwork-request/')){
      const id=route.split('/').at(-1),pending=manualConceptPending.get(id),item=pending||fixtureConcepts.find(x=>x.id===id);
      if(!item)return respond(res,{error:'not_found'},404);
      if(pending){manualConceptPending.delete(id);fixtureConcepts.unshift(item);}
      return respond(res,{source:'private_d1_cloudflare_artwork_request',id,state:'saved',item});
    }
    if(route.startsWith('/api/hud/tools/concept-image/')){
      const [,id,sha]=/^\/api\/hud\/tools\/concept-image\/([a-f0-9-]+)\/([a-f0-9]+)$/.exec(route)||[];
      if(sha===fixtureJpegSha&&(id===artIndexId||fixtureConcepts.some(x=>x.id===id))){res.writeHead(200,{'Content-Type':'image/jpeg','X-ROVOR-Output-SHA256':fixtureJpegSha});return res.end(fixtureJpeg);}
      return respond(res,{error:'not_found'},404);
    }
    if(route==='/api/hud/search'){
      const query=new URL(req.url,'http://127.0.0.1').searchParams.get('q'),q=query.toLowerCase(),match=v=>v.toLowerCase().includes(q),group=items=>({items,more:false}),at=Date.now();
      const projects=[...fixtureProjects.values()].map(rows=>rows[0]).filter(x=>match(x.title)).map(({id,title,stage,updated_at})=>({id,title,stage,updated_at}));
      const knowledge=[...fixtureKnowledge.entries()].flatMap(([project_id,notes])=>notes.filter(n=>match(n.title)||match(n.body)||match(n.kind)).map(n=>({id:n.id,project_id,kind:n.kind,title:n.title,updated_at:n.updated_at,project_title:fixtureProjects.get(project_id)[0].title})));
      const job={id:'gc-timeline-draft',title:'Review a scoped change',employee:'Mike',state:'needs_review',human_review:'not_recorded',at:fileStamp,file_sha:fileDigest,file_bytes:Buffer.byteLength(fixtureFile)};
      const nativeJob={id:'gc-native-python-'+fixtureSvgId,title:'Brand study',employee:'Saul',state:'needs_review',human_review:'not_recorded',at:fileStamp,file_sha:fileDigest,file_bytes:Buffer.byteLength(fixtureFile)};
      const jobs=[job,nativeJob].filter(x=>match(x.title)||match(x.employee)||match(x.id));
      optionalModelSearchFixture=query.toLowerCase()==='requesty';
      const models=[{provider:'groq',model:'gr/model-a',source:'catalog'},{provider:'groq',model:'gr/model-a-high',source:'catalog'},{provider:'requesty',model:'google/gemma-4-31b-it',source:'logged'}].filter(x=>match(x.model)||match(x.provider));
      return respond(res,{source:'private_d1_workspace_search',observed_at:at,query,projects:group(projects),knowledge:group(knowledge),jobs:group(jobs),employees:group(match('Mike')?[{name:'Mike',recorded_jobs:1}]:[]),images:group(fixtureConcepts.filter(x=>match(x.prompt))),models:group(models),model_observed_at:at,...(ownerSessionValid?{documents:group([...fixtureOwnerDocs.values()].filter(x=>match(x.name)).map(({original,...x})=>x))}:{})});
    }
    if(route==='/api/hud/projects/documents'){
      const q=new URL(req.url,'http://127.0.0.1').searchParams;let id=q.get('id'),revision=Number(q.get('revision')),b=null;
      if(req.method==='POST'){let raw='';for await(const part of req)raw+=part.toString();b=JSON.parse(raw);id=b.project_id;revision=b.project_revision;}
      if(fixtureProjects.get(id)?.[0]?.revision!==revision)return respond(res,{error:'project_revision_conflict'},409);
      const links=fixtureDocLinks.get(id)||new Map();
      if(b){const doc=fixtureOwnerDocs.get(b.document_id);if(b.action==='link'){assert.equal(doc?.sha256,b.sha256);links.set(doc.id,doc.sha256);}else if(b.action==='unlink'){assert.equal(links.get(b.document_id),b.sha256);links.delete(b.document_id);}else throw Error('unexpected document link action');fixtureDocLinks.set(id,links);}
      const items=[...links].filter(([key,sha])=>fixtureOwnerDocs.get(key)?.sha256===sha).map(([key])=>{const {original,...x}=fixtureOwnerDocs.get(key);return {...x,linked_at:Date.now()};});
      return respond(res,{source:'private_d1_project_documents',project_id:id,project_revision:revision,items});
    }
    if(route==='/api/hud/projects/reports'){
      const q=new URL(req.url,'http://127.0.0.1').searchParams;
      let id=q.get('id'),revision=Number(q.get('revision')),b=null;
      if(req.method==='POST'){let raw='';for await(const part of req)raw+=part.toString();b=JSON.parse(raw);id=b.project_id;revision=b.project_revision;}
      const project=fixtureProjects.get(id)?.[0];if(project?.revision!==revision)return respond(res,{error:'project_revision_conflict'},409);
      const links=fixtureReportLinks.get(id)||[];
      if(b){if(b.action==='link'){const receipt=b.kind==='website'?websiteReceipt:discoveryReceipt;assert(receipt);const result=b.report_id==='cccccccc-cccc-4ccc-cccc-cccccccccccc'?{...receipt.result,observed_at:receipt.result.observed_at-86400000,title:'Older homepage report'}:receipt.result;assert.equal(b.sha256,createHash('sha256').update(JSON.stringify(result)).digest('hex'));links.push({kind:b.kind,report_id:b.report_id,sha256:b.sha256,finished_at:Date.now(),linked_at:Date.now()});}
       else if(b.action==='unlink'){const i=links.findIndex(x=>x.report_id===b.report_id);assert(i>=0);links.splice(i,1);}else throw Error('unexpected report action');fixtureReportLinks.set(id,links);}
      return respond(res,{source:'private_d1_project_reports',project_id:id,project_revision:revision,links});
    }
    if(route==='/api/hud/projects/knowledge'&&req.method==='GET'){
      const mode=new URL(req.url,'http://127.0.0.1').searchParams.get('memory');
      return respond(res,{source:'private_rovor_model_memory_v1',notes:mode==='shared'?fixtureMemories.filter(n=>n.shared):fixtureMemories});
    }
    if(route==='/api/hud/projects/knowledge'&&req.method==='POST'){
      let raw='';for await(const part of req)raw+=part.toString();const b=JSON.parse(raw);
      if(b.confirm==='rovor_project_memory_v1'){
        if(b.action==='remember_memory'){fixtureMemories.push({id:b.id,text:b.text,shared:b.share_with_models,updated_at:Date.now()});return respond(res,{source:'private_rovor_model_memory_v1',saved:true,shared:b.share_with_models});}
        if(b.action==='forget_memory'){const i=fixtureMemories.findIndex(n=>n.text===b.text);if(i>=0)fixtureMemories.splice(i,1);return respond(res,{source:'private_rovor_model_memory_v1',forgotten:true});}
      }
      const project=fixtureProjects.get(b.project_id)?.[0];
      if(!project||project.revision!==b.project_revision)return respond(res,{error:'project_revision_conflict'},409);
      const old=fixtureKnowledge.get(b.project_id)||[],note=old.find(x=>x.id===b.id);
      if((note?.revision||0)!==b.base_revision)return respond(res,{error:'knowledge_revision_conflict'},409);
      const rows=old.filter(x=>x.id!==b.id);
      if(b.action==='save')rows.unshift({id:b.id,revision:b.base_revision+1,kind:b.kind,title:b.title,body:b.body,updated_at:Date.now()});
      fixtureKnowledge.set(b.project_id,rows);
      return respond(res,{source:'private_d1_project_knowledge',project_id:b.project_id,project_revision:b.project_revision,notes:rows,observed_at:Date.now()});
    }
    if(route==='/api/hud/projects/assignment'&&req.method==='POST'){
      let raw='';for await(const part of req)raw+=part.toString();const b=JSON.parse(raw),project=fixtureProjects.get(b.project_id)?.[0];
      if(!project||project.revision!==b.base_revision||b.job_id!=='gc-timeline-draft')return respond(res,{error:'invalid_link'},409);
      const assignment={id:b.job_id,title:'Review a scoped change',employee:'Mike',state:'needs_review',human_review:'not_recorded',error_code:null,output_sha256:fileDigest,linked_at:Date.now()};
      const rows=b.action==='link'?[assignment]:[];fixtureAssignmentLinks.set(b.project_id,rows);
      return respond(res,{source:'private_d1_project_library',project_id:b.project_id,assignments:rows,observed_at:Date.now()});
    }
    if(route==='/api/hud/projects/revision'){
      const q=new URL(req.url,'http://127.0.0.1').searchParams,id=q.get('id'),revision=Number(q.get('revision')),current_revision=Number(q.get('current_revision')),rows=fixtureProjects.get(id)||[];
      if(rows[0]?.revision!==current_revision)return respond(res,{error:'project_revision_conflict'},409);
      const r=rows.find(x=>x.revision===revision);if(!r)return respond(res,{error:'project_revision_not_found'},404);
      const {title,objective,next_action,priority,stage,milestones}=r;return respond(res,{source:'private_d1_project_revision',id,revision,current_revision,updated_at:r.updated_at,plan:{title,objective,next_action,priority,stage,milestones}});
    }
    if(route==='/api/hud/projects'){
      const q=new URL(req.url,'http://127.0.0.1').searchParams,id=q.get('id'),source='private_d1_project_library';
      if(inlineOverviewFixture==='checklist'&&req.method==='GET'&&!id){const project=fixtureProjects.get('7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1')[0];return respond(res,{source,observed_at:Date.now(),capacity:100,items:[project],creative_progress:{project_id:project.id,revision:project.revision,actions:[{action:'creative-templates',state:'verified'},{action:'creative-animation',state:'verified'},{action:'creative-commercial',state:'blocked'}]}});}
      if(req.method==='POST'){
        let raw='';for await(const part of req)raw+=part.toString();const b=JSON.parse(raw),prev=fixtureProjects.get(b.id)||[];
        if(b.base_revision!==prev.length)return respond(res,{error:'project_revision_conflict'},409);
        const {base_revision,request_id,...fields}=b;
        const p={...fields,revision:base_revision+1,updated_at:Date.now(),milestones_total:b.milestones.length,milestones_done:b.milestones.filter(x=>x.done).length};
        fixtureProjects.set(b.id,[p,...prev]);return respond(res,{source,project:p,assignments:fixtureAssignmentLinks.get(b.id)||[],knowledge:fixtureKnowledge.get(b.id)||[],duplicate:false},201);
      }
      if(id){const rows=fixtureProjects.get(id);if(!rows)return respond(res,{error:'project_not_found'},404);
       return respond(res,{source,observed_at:Date.now(),project:rows[0],history:rows.map(({revision,stage,updated_at})=>({revision,stage,updated_at})),assignments:fixtureAssignmentLinks.get(id)||[],knowledge:fixtureKnowledge.get(id)||[],terminal_files:[{id:'a'.repeat(32),sha256:'b'.repeat(64),operation:id==='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1'?'blender_studio_scene':'brand_asset_kit',profile:id==='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1'?'product_pedestal':undefined,bytes:3622,saved_at:Date.now(),href:'/api/hud/tools/terminal-file/'+'a'.repeat(32)+'/'+'b'.repeat(64),preview:'/api/hud/tools/terminal-preview/'+'a'.repeat(32)+'/'+'b'.repeat(64)}],...(id==='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1'?{actions:[{action:'creative-templates',objective:'Creative planning files',employee:'Walter',state:'verified',next_action:'Planning files are ready to edit.',artifact_sha256:'b'.repeat(64),checked_at:Date.now()},{action:'creative-animation',objective:'Animation handoff',employee:'Walter',state:'verified',next_action:'Studio handoff assets saved.',artifact_sha256:'c'.repeat(64),checked_at:Date.now()},{action:'creative-commercial',objective:'Delivery readiness',employee:'Walter',state:'blocked',next_action:'Delivery acceptance checklist still needs independent verification.',artifact_sha256:null,checked_at:Date.now()}],recovered_files:[{id:'1'.repeat(32),sha256:'2'.repeat(64),bytes:6251,title:'Creative delivery status page',artifact_type:'html',href:'/api/hud/tools/recovered-file/'+'1'.repeat(32)+'/'+'2'.repeat(64)}]}:{})});}
      const current=[...fixtureProjects.values()].map(rows=>rows[0]),dates=current.flatMap(p=>p.stage==='closed'?[]:p.milestones.flatMap((m,index)=>m.done||!m.due_date?[]:[{project_id:p.id,revision:p.revision,index,title:m.title,due_date:m.due_date}])).sort((a,b)=>a.due_date.localeCompare(b.due_date)||a.project_id.localeCompare(b.project_id)||a.index-b.index);
      return respond(res,{source,observed_at:Date.now(),capacity:100,...(fixtureProjects.has('7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1')?{creative_progress:{project_id:'7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1',revision:1,actions:[{action:'creative-templates',state:'verified'},{action:'creative-animation',state:'verified'},{action:'creative-commercial',state:'blocked'}]}}:{}),deadline_agenda:{total:dates.length,items:dates.slice(0,8)},items:current.map(({id,revision,title,priority,stage,updated_at,milestones_total,milestones_done})=>({id,revision,title,priority,stage,updated_at,milestones_total,milestones_done}))});
    }
    if(route==='/api/hud/workforce/artifacts'){
      if(artifactIndexFailure)return respond(res,{error:'fixture_artifact_read_unavailable'},artifactIndexFailure);
      const params=new URL(req.url,'http://127.0.0.1').searchParams,q=(params.get('q')||'').trim(),cursor=params.get('before_id'),view=params.get('view');
      if(q==='Brand study'||q==='gc-native-python-'+fixtureSvgId)return respond(res,{source:'private_d1_artifact_index',observed_at:Date.now(),query:q,view,items:[{id:'gc-native-python-'+fixtureSvgId,title:'Brand study',employee:'Saul',human_review:'not_recorded',finished_at:fileStamp,output_sha256:fixtureSvgSha,bytes:Buffer.byteLength(fixtureSvg),artifact_type:'svg'}],next:null});
      if(q==='motion clip'&&view==='ready')return respond(res,{source:'private_d1_artifact_index',observed_at:Date.now(),query:q,view,items:[{id:'a'.repeat(32),title:'Original Blender product motion clip',employee:'Creative Studio',human_review:'not_recorded',finished_at:fileStamp,output_sha256:'b'.repeat(64),bytes:85000,artifact_type:'blender_archive'}],next:null});
      if(inlineOverviewFixture==='checklist'&&view==='ready'&&!q)return respond(res,{source:'private_d1_artifact_index',observed_at:Date.now(),query:q,view,items:[{id:inlineChecklistId,title:'Creative delivery acceptance checklist',employee:'Creative Studio',human_review:'not_recorded',finished_at:Date.now()-500,output_sha256:inlineChecklistSha,bytes:Buffer.byteLength(inlineChecklist),artifact_type:'recovered_csv'}],next:null});
      if(inlineOverviewFixture&&view==='ready'&&!q)return respond(res,{source:'private_d1_artifact_index',observed_at:Date.now(),query:q,view,items:[{id:inlinePageId,title:'Creative delivery status page',employee:'Creative Studio',human_review:'not_recorded',finished_at:Date.now()-500,output_sha256:inlinePageSha,bytes:Buffer.byteLength(inlinePage),artifact_type:'recovered_html'}],next:null});
      const all=[{id:'gc-timeline-draft',title:'Review a scoped change',employee:'Mike',human_review:'not_recorded',finished_at:fileStamp,output_sha256:fileDigest,bytes:Buffer.byteLength(fixtureFile)},
       ...Array.from({length:24},(_,i)=>({id:'gc-older-'+String(i).padStart(2,'0'),title:'Older project '+i,employee:'Gale',human_review:'passed',finished_at:fileStamp-(i+1)*1000,output_sha256:fileDigest,bytes:Buffer.byteLength(fixtureFile)}))]
       .filter(r=>(view!=='ready'||r.human_review==='passed')&&(!q||(r.title+' '+r.employee+' '+r.id).toLowerCase().includes(q.toLowerCase())));
      const start=cursor?all.findIndex(r=>r.id===cursor)+1:0,items=all.slice(start,start+24),last=items.at(-1);
      return respond(res,{source:'private_d1_artifact_index',observed_at:Date.now(),query:q,...(view?{view}:{}),items,next:start+24<all.length?{before_at:last.finished_at,before_id:last.id}:null});
    }
    if(route==='/api/hud/tools/terminal-preview/'+'a'.repeat(32)+'/'+'b'.repeat(64)&&new URL(req.url,'http://127.0.0.1').searchParams.get('poster')==='1'){res.writeHead(200,{'Content-Type':'image/jpeg'});return res.end(fixtureJpeg);}
    if(route==='/api/hud/tools/terminal-preview/'+'a'.repeat(32)+'/'+'b'.repeat(64)){res.writeHead(200,{'Content-Type':'video/webm','Content-Length':fixtureWebm.length});return res.end(fixtureWebm);}
    if(route==='/api/hud/tools/python-file/'+fixtureSvgId+'/'+fixtureSvgSha){res.writeHead(200,{'Content-Type':'image/svg+xml; charset=utf-8','X-ROVOR-Artifact-SHA256':fixtureSvgSha});return res.end(fixtureSvg);}
    if(route==='/api/hud/tools/recovered-file/'+inlineChecklistId+'/'+inlineChecklistSha){res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','X-ROVOR-Artifact-SHA256':inlineChecklistSha});return res.end(inlineChecklist);}
    if(route==='/api/hud/tools/recovered-preview/'+inlinePageId+'/'+inlinePageSha){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','X-ROVOR-Artifact-SHA256':inlinePageSha});return res.end(inlinePage);}
    if(route==='/api/hud/workforce/artifact/gc-timeline-draft/'+fileDigest){res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','X-ROVOR-Output-SHA256':fileDigest});return res.end(fixtureFile);}
    if(route==='/api/hud/owner/canonical-assignments'){
      if(req.method==='POST'){
        let raw='';for await(const part of req)raw+=part.toString();const value=JSON.parse(raw);
        assert(canonicalEnabled,'native canonical task cannot queue while STOP is active');
        if(batchFixtureMode){
          assert.deepEqual(value,{confirm:'queue_selected_public_canonical_batch',source_commit:canonicalItem.source_commit,items:batchFixtureItems.map(x=>({task_id:x.task_id,revision:x.revision,packet_sha256:x.packet_sha256}))});
          batchSubmissions++;return respond(res,{error:'fixture_response_lost_after_durable_intake'},502);
        }

        const candidate=projectTaskMode?projectCanonicalItem:canonicalItem;
        const common={confirm:'queue_one_public_canonical_assignment',task_id:candidate.task_id,revision:candidate.revision,source_commit:candidate.source_commit,packet_sha256:candidate.packet_sha256};
        if(projectTaskMode){
          const project=fixtureProjects.get(value.project?.id)?.[0];assert(project&&project.revision===value.project.revision);
          assert.deepEqual(value,{...common,project:{id:project.id,revision:project.revision}});
          projectCanonicalSubmissions++;const rows=fixtureAssignmentLinks.get(project.id)||[];
          rows.unshift({id:candidate.job_id,title:candidate.title,employee:candidate.employee,state:'queued',human_review:'not_recorded',error_code:null,output_sha256:null,linked_at:Date.now()});
          fixtureAssignmentLinks.set(project.id,rows);
          return respond(res,{id:candidate.job_id,queued:true,execution_started:false,owner_review_required:true,project_link:{id:project.id,revision:project.revision}},201);
        }
        assert.deepEqual(value,common);
        canonicalSubmissions++;return respond(res,{id:canonicalItem.job_id,queued:true,execution_started:false,owner_review_required:true},202);
      }
      const filter=new URL(req.url,'http://127.0.0.1').searchParams.get('employee'),candidate=projectTaskMode?projectCanonicalItem:canonicalItem;
      return respond(res,{source:'pinned_public_owner_assignments',mac_required:false,model_call_started:false,source_commit:canonicalItem.source_commit,ready:canonicalEnabled,batch_limit:canonicalEnabled?(batchFixtureMode?3:1):0,blocker:canonicalEnabled?null:'stopped',retry_at:null,candidates:batchFixtureMode?batchFixtureItems.filter(x=>!filter||x.employee===filter):!filter||filter===candidate.employee?[candidate]:[],...(filter?{employee_filter:filter}:{})});
    }
    if(route==='/api/hud/workforce/draft/gc-rec-cancel-fixture'&&cancelFixture)return respond(res,cancelFixture);
    if(route==='/api/hud/workforce/draft/gc-timeline-draft')return respond(res,{id:'gc-timeline-draft',title:'Review a scoped change',employee:'Mike',state:'needs_review',human_review:nativeReviewVerdict,output:fixtureFile,output_sha256:fileDigest,finished_at:Date.now()-2000,provider:'groq',requested_model:'groq/openai/gpt-oss-20b',transport:'hosted_omniroute',tokens_input:5,tokens_output:7,...(nativeReviewApplied?{applied_commit:'c'.repeat(40),applied_at:Date.now()-500}:{})});
    if(route==='/api/hud/workforce/review'&&req.method==='POST'){
      let raw='';for await(const part of req)raw+=part.toString();const value=JSON.parse(raw);
      assert.deepEqual(value,{job_id:'gc-timeline-draft',verdict:'passed',output_sha256:fileDigest});
      assert.equal(nativeReviewVerdict,'not_recorded');nativeReviewVerdict='passed';nativeReviewWrites++;
      return respond(res,{id:value.job_id,human_review:value.verdict,output_sha256:fileDigest});
    }
    if(route==='/api/hud/owner/session'){ownerSessionReads++;const observed=ownerSessionValid,pause=ownerSessionDelay;ownerSessionDelay=0;if(pause)await delay(pause);return respond(res,{configured:true,owner_authenticated:observed});}
    if(route==='/api/hud/owner/workforce'&&req.method==='POST'){
      let raw='';for await(const part of req)raw+=part.toString();const value=JSON.parse(raw);
      if(value.action==='cancel_queued'){
        assert.deepEqual(value,{action:'cancel_queued',job_id:'gc-rec-cancel-fixture',confirm:'cancel_one_queued_assignment'});
        assert.equal(cancelFixture?.state,'queued');cancelWrites++;const finished=Date.now();
        cancelFixture={...cancelFixture,state:'failed',finished_at:finished,error_code:'owner_cancelled_before_claim',owner_queue_cancel_ready:0};
        return respond(res,{job_id:value.job_id,state:'failed',error_code:'owner_cancelled_before_claim',cancelled_at:finished,no_new_claim:true,replayed:false});
      }
      controlWrites.push(value);
      if(value.action==='start'){assert(controlReady&&!canonicalEnabled);assert.deepEqual(value,{action:'start',confirm:'authorize_continuous_until_stop'});canonicalEnabled=true;
       return respond(res,{enabled:true,recurring_authorized:true,continuous_until_stop:true,expires_at:controlExpiry});}
      assert.deepEqual(value,{action:'stop'});assert(canonicalEnabled);canonicalEnabled=false;return respond(res,{enabled:false});
    }
    if(route==='/api/hud/workforce/status'){workforceStatusReads++;if(privateReadFailure)return respond(res,{error:'fixture_unavailable'},503);const observed=Date.now();return respond(res,{source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,
      enabled:canonicalEnabled,execution_transport:'hosted_omniroute',recurring_execution_authorized:canonicalEnabled,
      standing_plan:{expires_at:canonicalEnabled?controlExpiry:null,continuous_until_stop:canonicalEnabled},
      start_readiness:{source:'read_only_private_D1',observed_at:observed,prior_owner_pass:true,stopped:!canonicalEnabled,standing_inactive:!canonicalEnabled,queue_clear:!uncertainFixture,review_slot_available:controlReady||canonicalEnabled,attempt_slot_available:true},
      hosted_presence:{source:'authenticated_private_hosted_policy',last_contact_at:Date.now()-1000,contact_fresh:true,inference_proven:false},
      hosted_runtime:{source:'registered_railway_worker_process',version:1,observed_at:Date.now()-1000,rss_bytes:runtimeRss,heap_used_bytes:10485760,uptime_seconds:600,cpu_millicores:20,cpu_interval_ms:60000,cgroup_memory_bytes:62914560,cgroup_limit_bytes:268435456},
      admission:{source:'read_only_private_D1',observed_at:observed,queued_jobs:(cancelFixture?.state==='queued'?1:0)+(batchFixtureMode&&batchSubmissions?batchFixtureItems.length:0),running_or_uncertain:uncertainFixture?1:0,pending_reviews:canonicalEnabled||controlReady?0:3,pending_review_limit:3,rolling_day_attempts:reserveFixture?29:7,rolling_day_limit:reserveFixture?48:24,earliest_rolling_slot_at:null,...(reserveFixture?{background_attempt_limit:24,priority_attempt_limit:48,priority_reserve_active:true,priority_queued_jobs:0,background_queued_jobs:0,earliest_background_slot_at:observed+3600000}:{}),...(sourceWaitFixture?{source_requests_waiting:2,oldest_source_request_at:observed-1000}:{})},items:[
       {id:'gc-timeline-draft',title:'Review a scoped change',employee:'Mike',state:'needs_review',human_review:nativeReviewVerdict,created_at:Date.now()-5000,started_at:Date.now()-4000,finished_at:Date.now()-2000,reviewed_at:nativeReviewVerdict==='passed'?Date.now()-500:null,output_sha256:fileDigest,actual_model:'openai/gpt-oss-20b',provider:'groq',requested_model:'groq/openai/gpt-oss-20b',transport:'hosted_omniroute',tokens_input:5,tokens_output:7,...(nativeReviewApplied?{applied_commit:'c'.repeat(40),applied_at:Date.now()-500}:{})},
       {id:'gc-timeline-limited',title:'Retry was rate limited',employee:'Hank',state:'failed',human_review:'not_recorded',created_at:Date.now()-7000,started_at:Date.now()-6000,finished_at:Date.now()-4000,error_code:'chat_rate_limited',hosted_429_receipts:3,hosted_requeues:2,hosted_latest_429_at:Date.now()-4500,rate_retry_not_before:Date.now()+60000},
       ...(cancelFixture?[cancelFixture]:[]),...(uncertainFixture?[uncertainFixture]:[]),
       ...(batchFixtureMode&&batchSubmissions?batchFixtureItems.map(x=>({id:x.job_id,task_id:x.task_id,employee:x.employee,kind:x.kind,title:x.title,source_commit:x.source_commit,state:'queued',human_review:'not_recorded',created_at:Date.now()-100})):[])
      ]});}
    if(route==='/home-layout'){
      const assets=path.resolve(__dirname,'../dashboard/command-center/native-v8-9');
      const home=fs.readFileSync(path.join(assets,'index.html'),'utf8');
      const css=fs.readFileSync(path.join(assets,'hud-mobile.css'),'utf8');
      res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; img-src data:"});
      return res.end(home.replace('</head>','<style>'+css+'</style></head>'));
    }
    if(route==='/hud-chat.js'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(js.replace("const reviewHost=['rovor-hud-telemetry.rovordigital.workers.dev','employees.rovordigital.com'].includes(window.location.hostname);","const reviewHost=['rovor-hud-telemetry.rovordigital.workers.dev','employees.rovordigital.com'].includes(window.location.hostname)||new URLSearchParams(location.search).has('workspaceFixture');"));}
    if(route==='/api/hud/chat/ready'){readinessRequests++;routeCatalogStale=false;return respond(res,{online:true,models:referenceVisionEnabled?[model,otherModel,'gemini/gemini-3.5-flash-lite']:(providerPauseAt===null?[model,otherModel]:[model]),...(hostedCatalogVerified?{source:'registered_private_railway_chat',transport:'hosted_omniroute',mac_required:false,last_seen_at:Date.now()}:{source:'omniroute_outbound_bridge'})});}
    if(route==='/api/hud/chat/edit-options')return respond(res,{source:'rovor_hud_css_edit',configured:true,areas:[{id:'header',label:'Mobile panel headers'}],draft_only:true});
    if(route==='/api/hud/chat/edit-preview'){let raw='';for await(const part of req)raw+=part.toString();assert.deepEqual(JSON.parse(raw),{area:'header'});return respond(res,{area:'header',base_commit:'a'.repeat(40),blob_sha:'b'.repeat(40),snippet_sha256:editFixtureHash,snippet:editFixtureSource,start_line:1,end_line:3,github_written:false,provider_called:false});}
    if(route==='/api/hud/chat/edit-queue'){let raw='';for await(const part of req)raw+=part.toString();editPayload=JSON.parse(raw);editQueues++;return respond(res,{state:'queued',job_id:editFixtureId,snippet_sha256:editFixtureHash,github_written:false,route_policy:'hosted_verified_free'},202);}
    if(route==='/api/hud/chat/source-request/'+'1'.repeat(64))return respond(res,{request_id:'1'.repeat(64),job_id:'gc-patch-src-'+'1'.repeat(40),employee:'Mike',state:'queued',deliverable:'source_patch',github_written:false,draft_exists:true,patch_state:'opened',pr_number:901,deployment_verified:true,release_state:'merged'});
    if(route==='/api/hud/chat/source-request/'+'2'.repeat(64))return respond(res,{request_id:'2'.repeat(64),job_id:null,employee:'Mike',state:'waiting',deliverable:'source_patch',github_written:false});
    if(route==='/api/hud/chat/source-request/'+'e'.repeat(64))return respond(res,{request_id:'e'.repeat(64),job_id:'gc-patch-src-'+'d'.repeat(40),employee:'Mike',state:'queued',deliverable:'source_patch',github_written:false,draft_exists:sourceDraftOpened,...(sourceDraftOpened?{patch_state:'opened',pr_number:899,deployment_verified:true,release_state:'merged'}:{})});
    if(route==='/api/hud/chat/source-request/'+'9'.repeat(64))return respond(res,{request_id:'9'.repeat(64),job_id:'gc-patch-src-'+'d'.repeat(40),employee:'Mike',state:'queued',deliverable:'source_patch',github_written:false,reused_existing_request:true});
    if(route==='/api/hud/chat/source-request/'+'f'.repeat(64))return respond(res,{request_id:'f'.repeat(64),job_id:'gc-patch-src-'+'e'.repeat(40),employee:'Mike',state:'queued',deliverable:'source_patch',github_written:false});
    if(route==='/api/hud/chat/evolve'){evolveRequests++;let raw='';for await(const part of req)raw+=part.toString();const request=JSON.parse(raw);if(request.confirm==='continue_public_business_work_v1')return respond(res,{source:'authorized_business_autonomy',state:'already_working',project_present:true,active_jobs:1,active_terminal:0,saved_project_results:1,inference_started:false,mac_required:false});assert.deepEqual(request,{confirm:'continue_public_hud_improvements_v1'});return respond(res,{source:'authorized_hud_autonomy',state:'already_working',job_id:'gc-patch-src-'+'e'.repeat(40),inference_started:false,mac_required:false});}
    if(route==='/api/hud/chat/work-queue'){let raw='';for await(const part of req)raw+=part.toString();typedWorkPayload=JSON.parse(raw);typedWorkSubmissions++;if(typedWorkPayload.project){const x=typedWorkPayload.project,p=fixtureProjects.get(x.id)?.[0];if(!p||p.revision!==x.revision)return respond(res,{error:'project_revision_closed_or_link_capacity'},409);return respond(res,{source:'private_typed_work_request',request_id:'6'.repeat(64),job_id:'gc-chat-task-'+'6'.repeat(40),employee:'Gus',state:'queued',job_state:'queued',execution_started:false,deliverable:'written_work',mac_required:false,project_link:{...x,linked:true}},201);}if(typedWorkPayload.text.startsWith('Fix the HUD:\n1.'))return respond(res,{source:'private_hud_source_batch',receipts:['1','2'].map(x=>({request_id:x.repeat(64),employee:'Mike',state:'waiting',job_id:null,deliverable:'source_patch',github_written:false}))},202);if(typedWorkPayload.text==='Have Hank draft a public recovery checklist')return respond(res,{error:'transport_unconfirmed'},502);if(typedWorkPayload.confirm==='assign_public_hud_source_v1'&&typedWorkPayload.text==='Fix the keyboard input focus from my phone')return respond(res,{request_id:'9'.repeat(64),job_id:'gc-patch-src-'+'d'.repeat(40),employee:'Mike',state:'queued',deliverable:'source_patch',github_written:false,reused_existing_request:true},200);if(typedWorkPayload.confirm==='assign_public_hud_source_v1'&&(typedWorkPayload.text.includes('HUD edit selector')||typedWorkPayload.text.includes('mobile header text more readable')))return respond(res,{request_id:'f'.repeat(64),job_id:null,employee:'Mike',state:'waiting',deliverable:'source_patch',github_written:false},202);if(typedWorkPayload.confirm==='assign_public_hud_source_v1')return respond(res,{job_id:'gc-patch-src-'+'d'.repeat(40),employee:'Mike',state:'queued',request_id:'e'.repeat(64),deliverable:'source_patch',source_commit:'a'.repeat(40),snippet_sha256:'b'.repeat(64),github_written:false,draft_exists:sourceDraftOpened,...(sourceDraftOpened?{patch_state:'opened',pr_number:899,deployment_verified:true,release_state:'merged'}:{})},sourceDraftOpened?200:202);return respond(res,{source:'private_typed_work_request',request_id:'7'.repeat(64),job_id:null,employee:'Mike',state:'waiting',execution_started:false,deliverable:'written_work',mac_required:false},202);}
    if(route==='/api/hud/chat/work-lookup'){let raw='';for await(const part of req)raw+=part.toString();workLookupRequests++;const b=JSON.parse(raw);if(b.text==='Have Hank draft a public recovery checklist')return respond(res,{source:'private_typed_work_request',request_id:'8'.repeat(64),job_id:'gc-chat-task-'+'8'.repeat(40),employee:'Hank',state:'queued',job_state:'queued',execution_started:false,deliverable:'written_work',mac_required:false});return respond(res,{error:'work_request_not_found'},404);}
    if(route==='/api/hud/chat/work-request/'+'8'.repeat(64)){const text='Public recovery checklist: **verify access**. <script>inert fixture</script>';return respond(res,{source:'private_typed_work_request',request_id:'8'.repeat(64),job_id:'gc-chat-task-'+'8'.repeat(40),employee:'Hank',state:'queued',job_state:'needs_review',execution_started:false,deliverable:'written_work',mac_required:false,result:{text,output_sha256:createHash('sha256').update(text).digest('hex'),provider:'groq',actual_model:'openai/gpt-oss-20b',tokens_input:10,tokens_output:20,cost_usd:0,human_review:'not_recorded'}});}
    if(route==='/api/hud/chat/work-request/'+'7'.repeat(64))return respond(res,{source:'private_typed_work_request',request_id:'7'.repeat(64),job_id:'gc-chat-task-'+'7'.repeat(40),employee:'Mike',state:'queued',job_state:'queued',execution_started:false,deliverable:'written_work',mac_required:false});
    if(route==='/api/hud/chat/edit-history')return respond(res,{source:'rovor_hud_css_edit_history',draft_only:true,more:false,items:editQueues?[{id:editFixtureId,area:'header',label:'Mobile panel headers',authorized_at:Date.now()-1000,state:'queued',patch_state:null,cancelled:false}]:[]});
    if(route==='/api/hud/chat/edit-status/'+editFixtureId)return respond(res,{id:editFixtureId,source:'rovor_hud_css_edit',state:'queued',draft_only:true});
    if(route==='/api/hud/chat/models')return respond(res,{online:true,models:referenceVisionEnabled?[model,otherModel,'gemini/gemini-3.5-flash-lite']:(providerPauseAt===null?[model,otherModel]:[model]),...(hostedCatalogVerified?{source:'registered_private_railway_chat',transport:'hosted_omniroute',mac_required:false,last_seen_at:Date.now()-(routeCatalogStale?60000:0)}:{source:'omniroute_outbound_bridge'})});
    if(route==='/api/hud/gemini/models')return respond(res,{online:true,models:['gemini-auto-free','gemini-fixture'],verified_model_count:geminiVerified?1:0,model_evidence:[{model:'gemini-fixture',verification:geminiVerified?'verified_recent_reply':'listed_unverified'}]});
    if(route==='/api/hud/gemini/usage')return respond(res,{source:'cloud_gemini_direct',models:[{model:'gemini-fixture',completed:3}]});
    if(route==='/api/chat/models')return respond(res,{models:['@cf/meta/llama-3.1-8b-instruct','@cf/google/gemma-3-12b-it','@cf/mistralai/mistral-small-3.1-24b-instruct','groq/openai/gpt-oss-20b']});
    if(route==='/api/chat/groq/status')return respond(res,{source:'cloud_direct_groq',model:'groq/openai/gpt-oss-20b',ready:true,mac_required:false,locally_admitted_today:1,last_cloud_completion_at:new Date().toISOString()});
    if(route==='/api/hud/omniroute')return respond(res,{snapshot_at:new Date().toISOString(),
      transport:{connection:'fresh'},connections:['gemini','groq','nvidia','mistral','cohere','sambanova',
        'cloudflare-ai','openrouter','huggingface'].map(provider=>({provider,name:provider,enabled_count:1,connection_count:1}))});
    if(route==='/api/hud/ideas/archive'){
      if(!ownerSessionValid)return respond(res,{error:'owner_access_required'},403);
      let raw='';for await(const part of req)raw+=part.toString();const {id,action}=JSON.parse(raw);
      assert(ideas.some(x=>x.id===id));assert(['archive','restore'].includes(action));
      if(action==='archive')archivedIdeas.add(id);else archivedIdeas.delete(id);
      return respond(res,{id,archived:action==='archive',execution_authorized:false,model_call_started:false});
    }
    if(route==='/api/hud/ideas'){
      if(req.method==='POST'){let raw='';for await(const part of req)raw+=part.toString();const {text}=JSON.parse(raw);ideas.push({id:'aaaaaaaa-aaaa-4aaa-aaaa-'+String(ideas.length+1).padStart(12,'0'),text,state:'pending_review',source:'ask_rovor',created_at:new Date().toISOString()});return respond(res,{state:'pending_review',model_call_started:false},202);}
      const q=new URL(req.url,'http://127.0.0.1').searchParams;
      if(q.get('view')==='archived'){
        if(!ownerSessionValid)return respond(res,{error:'owner_access_required'},403);
        return respond(res,{source:'private_rovor_archived_ideas',execution_authorized:false,mac_required:false,items:ideas.filter(x=>archivedIdeas.has(x.id)).map(x=>({...x,state:'archived'})),more:false,next:null,unreadable:0});
      }
      if(q.get('view')==='saved'){
        if(!ownerSessionValid)return respond(res,{error:'owner_access_required'},403);
        const older={id:'aaaaaaaa-aaaa-4aaa-aaaa-000000000000',text:('A previously saved real project idea fixture '+ 'Detailed private planning. '.repeat(50)).trim(),state:'pending_review',source:'ask_rovor',created_at:new Date(Date.now()-86400000).toISOString()};
        const items=q.has('before_at')?[older]:ideas.filter(x=>!archivedIdeas.has(x.id));
        return respond(res,{source:'private_rovor_saved_ideas',execution_authorized:false,mac_required:false,items,more:!q.has('before_at')&&items.length>0,next:!q.has('before_at')&&items.length?{at:Date.parse(items.at(-1).created_at),id:items.at(-1).id}:null,unreadable:0});
      }
      return respond(res,{source:'private_rovor_idea_inbox',items:ideas});
    }
    if(route==='/api/hud/tools/python'&&req.method==='POST'){
      let raw='';for await(const part of req)raw+=part.toString();pythonDirectBody=JSON.parse(raw);pythonDirectCalls++;
      const html=pythonDirectBody.artifact_type==='html',id=(html?'e':'d').repeat(32);
      return respond(res,{source:'private_python_artifact',task_id:id,job_id:'gc-native-python-'+id,artifact_type:html?'html':'csv',employee:'Mike',external_publication:false,inference_used:false,state:'submitted'});
    }
    if((route==='/api/hud/tools/python/'+'d'.repeat(32)||route==='/api/hud/tools/python/'+'e'.repeat(32)||route==='/api/hud/tools/python/'+'f'.repeat(32))&&req.method==='GET'){
      pythonDirectReads++;
      const id=route.split('/').at(-1),html=id==='e'.repeat(32),base={source:'private_python_artifact',task_id:id,job_id:'gc-native-python-'+id,artifact_type:html?'html':'csv',employee:'Mike',external_publication:false};
      return respond(res,pythonDirectReady?{...base,inference_used:true,state:'complete',provider:'groq',cost_usd:0,tokens_input:3,tokens_output:5,tool_call_sha256:'a'.repeat(64),artifact_sha256:'b'.repeat(64),code_sha256:'c'.repeat(64),artifact_bytes:120,artifact_url:'/api/hud/tools/python-file/'+id+'/'+'b'.repeat(64),...(html?{preview_url:'/api/hud/tools/python-preview/'+id+'/'+'b'.repeat(64)}:{})}:{...base,inference_used:false,state:'submitted'});
    }
    if(route==='/api/hud/chat/submit'){submits++;
      let raw='';for await(const part of req)raw+=part.toString();
      submittedPayload=JSON.parse(raw);
      if(submittedPayload.messages?.at(-1)?.content==='Restore this exact unsent client draft'&&!draftRejectSeen){draftRejectSeen=true;return respond(res,{error:'chat_busy'},429);}
      const id=submittedPayload.client_request_id||'051bf69b-cc2d-4453-825e-'+(0x8d10f16556b3+submits).toString(16).padStart(12,'0');
      const prompt=submittedPayload.messages?.at(-1)?.content;
      const output=referenceVisionEnabled&&submittedPayload.image_attachment?'PROMPT: Warm ivory composition and original geometric folded-paper object.':prompt==='What would a clean circular symbol look like?'?'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="24" fill="#245c8c"/></svg>':prompt==='What would a risky symbol look like?'?'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" onload="alert(1)"><circle cx="32" cy="32" r="24"/></svg>':prompt==='Show me the SVG source code for a circle'?'\x60\x60\x60svg\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="24"/></svg>\n\x60\x60\x60':prompt==='Recommend one small HUD improvement.'?'Increase mobile header text size to improve readability.':'Confirmed mocked backend response. '+submittedPayload.model;
      if(referenceVisionEnabled&&submittedPayload.image_attachment){assert.equal(submittedPayload.model,'gemini/gemini-3.5-flash-lite');assert.equal(submittedPayload.image_consent,'public_safe_gemini_vision_v2');assert.equal(submittedPayload.messages.length,1);assert.match(prompt,/distinct, original ROVOR/);}
      submittedJobs.set(id,{...(referenceVisionEnabled&&submittedPayload.image_attachment?{vision:{sha256:submittedPayload.image_attachment.sha256,mime_type:'image/jpeg',width:submittedPayload.image_attachment.width,height:submittedPayload.image_attachment.height,bytes:submittedPayload.image_attachment.bytes,verified_at:Date.now()}}:{}),model:submittedPayload.model,polls:0,rateLimited:terminalRateLimit,smartAlternate:submittedPayload.smart_alternate||null,output,readyAtSubmit:readinessRequests,hostedFileDecision:hostedFileDecisionFixture});
      // Simulate an intermediary dropping the success acknowledgement after acceptance.
      if(submittedPayload.messages?.at(-1)?.content?.startsWith('Use OpenRouter to answer. Native explicit test prompt')){return respond(res,{error:'transport_unconfirmed'},502);}
      return respond(res,{job_id:id},202);}
    if(route.startsWith('/api/hud/chat/status/')){
      const id=route.slice('/api/hud/chat/status/'.length),job=submittedJobs.get(id);
      if(!job)return respond(res,{error:'not_found'},404);
      polls++;job.polls++;
      if(job.polls>=3&&job.rateLimited&&job.smartAlternate){
        if(!job.childId){job.childId=crypto.randomUUID();submittedJobs.set(job.childId,{model:job.smartAlternate,polls:0,rateLimited:false,output:'Confirmed mocked backend response. '+job.smartAlternate});}
        return respond(res,{state:'redirected',requested_model:job.model,alternate_model:job.smartAlternate,alternate_job_id:job.childId,error:'chat_rate_limited'});
      }
      return respond(res,job.polls===1?{state:'queued',requested_model:job.model}:
        job.polls===2?{state:'running',requested_model:job.model}:
        job.rateLimited?{state:'failed',requested_model:job.model,error:'chat_rate_limited'}:
        {state:'complete',requested_model:job.model,provider:job.model.split('/')[0],actual_model:job.model.split('/').slice(1).join('/'),tokens_input:3,tokens_output:4,cost_usd:0,output_sha256:createHash('sha256').update(job.output).digest('hex'),model_attribution:'exact_hosted_receipt',output:job.output,timing:{queue_ms:900,preflight_ms:200,response_ms:1200},...(job.vision?{vision_receipt:job.vision}:{}),...(job.hostedFileDecision?{action_receipt:{job_id:id,kind:'assign_task',state:'complete',source_sha256:createHash('sha256').update(job.output).digest('hex'),result:{text:'The real CSV file task is queued.',state:'queued',job_id:'gc-native-python-'+'f'.repeat(32)}}}:{})});}
    if(route.startsWith('/api/hud/chat/ack/')){
      const id=route.split('/').at(-1),job=submittedJobs.get(id);
      let raw='';for await(const part of req)raw+=part.toString();
      if(!job||JSON.parse(raw).output_sha256!==createHash('sha256').update(job.output).digest('hex'))return respond(res,{error:'not_found'},404);
      job.acknowledged=true;return respond(res,{acknowledged:true,model_call_started:false});
    }
    if(route.startsWith('/api/hud/chat/cancel/'))return respond(res,{cancelled:false,error:'request_already_running'},409);
    if(route==='/api/chat'){res.writeHead(200,{'Content-Type':'text/event-stream'});
      return res.end('data: {"choices":[{"delta":{"content":"Cloud reply"}}]}\n\ndata: [DONE]\n\n');}
    if(route.startsWith('/api/'))return respond(res,{error:'not_found'},404);
    res.writeHead(200,{'Content-Type':'text/html'});
    res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#020916"><script src="/hud-chat.js"></script></body></html>');
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const chromeBin=process.env.CHROME_BIN||['google-chrome','chromium','chromium-browser'].find(bin=>spawnSync('which',[bin],{stdio:'ignore'}).status===0);
  assert(chromeBin,'Chrome/Chromium unavailable on browser QA runner');
  tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rovor-ask-browser-'));
  chrome=spawn(chromeBin,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu',
    '--remote-debugging-port=0','--user-data-dir='+tmp,'about:blank'],{stdio:['ignore','ignore','pipe']});
  chrome.stderr?.on('data',chunk=>{chromeLog=(chromeLog+chunk.toString()).slice(-5000);});
  chrome.on('error',err=>{chromeLog+=' Chrome process error: '+err.message;});
  chrome.on('exit',(code,signal)=>{chromeExit={code,signal};});
  let port;
  try {
    port=await waitFor(()=>{
      const f=path.join(tmp,'DevToolsActivePort');
      if(chromeExit)throw Error('Chrome exited '+JSON.stringify(chromeExit));
      return fs.existsSync(f)?fs.readFileSync(f,'utf8').split('\n')[0]:null;
    },'Chrome debug port',400);
  }catch(error){
    throw Error(error.message+'; browser='+chromeBin+'; exit='+JSON.stringify(chromeExit)+'; stderr='+chromeLog);
  }
  const targets=await waitFor(async()=>{
    const r=await fetch('http://127.0.0.1:'+port+'/json/list');
    return r.ok?await r.json():null;
  },'browser target');
  ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{
    ws.addEventListener('open',resolve,{once:true});
    ws.addEventListener('error',reject,{once:true});
  });
  ws.addEventListener('message',event=>{
    const m=JSON.parse(event.data),callback=callbacks.get(m.id);
    if(!callback)return;callbacks.delete(m.id);
    m.error?callback.reject(Error(JSON.stringify(m.error))):callback.resolve(m.result);
  });
  await cmd('Page.enable');await cmd('Runtime.enable');
  // A real Chromium navigation form (not a mocked fetch) must retain its
  // same-origin Origin header, otherwise the production gateway returns 403.
  await cmd('Page.navigate',{url:origin+'/usage?view=cloud'});
  await waitFor(()=>evaluate('return document.querySelector("form button")?.textContent==="Refresh cloud usage"'),'actual provider refresh form');
  await evaluate('document.querySelector("form").requestSubmit();return true');
  await waitFor(()=>evaluate('return location.pathname==="/api/hud/owner/omniroute-usage"&&document.body.textContent.includes("origin_verified")'),'actual refresh navigation POST result');
  assert.equal(await evaluate('return JSON.parse(document.querySelector("pre")?.textContent||document.body.textContent).origin_verified'),true,'actual Chromium form Origin is verified');
  assert.equal(usageFormPosts,1);assert.equal(usageRefreshes,0);assert.equal(submits,0);

  for(const [width,height] of [[360,780],[390,844],[844,390],[820,1180],[1440,900]]){
    const mobile=width<1200;
    await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
    await cmd('Emulation.setTouchEmulationEnabled',{enabled:mobile});
    await cmd('Page.navigate',{url:origin+'/home-layout'});
    await waitFor(()=>evaluate('return location.pathname==="/home-layout" && document.readyState==="complete" && !!document.querySelector("#hud .panel-expand")'),'HUD home');
    const layout=await evaluate(`
      const panels=[...document.querySelectorAll("#hud .rail > .panel")];
      const sizes=panels.map(p=>p.getBoundingClientRect());
      const expands=panels.map(p=>p.querySelector(".panel-expand").getBoundingClientRect());
      return {count:panels.length,width:document.documentElement.scrollWidth,
        fits:sizes.every(r=>r.width>0 && r.left>=-1 && r.right<=innerWidth+1),
        touch:expands.every(r=>r.height>=44 && r.width>=44)};
    `);
    assert.equal(layout.count,6,'HUD panel count');
    assert(layout.fits&&layout.width<=width+2,'HUD home overflow at '+width+'x'+height+' '+JSON.stringify(layout));
    if(width<=780 || (mobile && height<=560))assert(layout.touch,'HUD expand targets at '+width);
    if(width===844&&height===390){
      // Exercise actual CSS with synthetic non-zero landscape cutout insets
      // when the installed Chromium exposes the documented CDP override.
      let insetSupport=true;
      try{await cmd('Emulation.setSafeAreaInsetsOverride',{insets:{left:47,right:35,top:0,bottom:21}});}
      catch(e){if(!String(e.message).includes('-32601'))throw e;insetSupport=false;}
      if(insetSupport){
        await evaluate('document.querySelector("#screen").hidden=false;return true');
        const notch=await evaluate('const header=document.querySelector("#screen .drawer header"),style=getComputedStyle(header),close=header.querySelector(".close").getBoundingClientRect();return {left:parseFloat(style.paddingLeft),right:parseFloat(style.paddingRight),closeRight:close.right,closeWidth:close.width,viewport:innerWidth}');
        assert(notch.left>=47&&notch.right>=35&&notch.closeRight<=notch.viewport-35+1&&notch.closeWidth>=44,'landscape close control outside cutout '+JSON.stringify(notch));
        // The actual scrolling area must also respect both horizontal
        // cutouts and the home indicator, without changing the header.
        await cmd('Emulation.setSafeAreaInsetsOverride',{insets:{left:47,right:35,top:0,bottom:43}});
        const content=await evaluate('const pane=document.querySelector("#screen .drawer-inner"),style=getComputedStyle(pane),r=pane.getBoundingClientRect();return {left:parseFloat(style.paddingLeft),right:parseFloat(style.paddingRight),bottom:parseFloat(style.paddingBottom),top:parseFloat(style.paddingTop),contentLeft:r.left+parseFloat(style.paddingLeft),contentRight:r.right-parseFloat(style.paddingRight),viewport:innerWidth,overflow:style.overflowY}');
        assert(content.left>=47&&content.right>=35&&content.bottom>=43&&content.top===16&&content.contentLeft>=47&&content.contentRight<=content.viewport-35+1&&content.overflow==='auto','landscape detail content outside cutout '+JSON.stringify(content));
        console.log('PASS simulated landscape cutout safe scrolling content');
        const footer=await evaluate('const node=document.querySelector("#screen .drawer .drawer-footnote"),style=getComputedStyle(node),r=node.getBoundingClientRect();return {left:parseFloat(style.paddingLeft),right:parseFloat(style.paddingRight),bottom:parseFloat(style.paddingBottom),top:parseFloat(style.paddingTop),contentLeft:r.left+parseFloat(style.paddingLeft),contentRight:r.right-parseFloat(style.paddingRight),viewport:innerWidth}');
        assert(footer.left>=47&&footer.right>=35&&footer.bottom>=54&&footer.top===9&&footer.contentLeft>=47&&footer.contentRight<=footer.viewport-35+1,'landscape status footer outside cutout '+JSON.stringify(footer));
        console.log('PASS simulated landscape cutout safe status footer');
        await evaluate('document.querySelector("#screen").hidden=true;return true');
        await cmd('Emulation.setSafeAreaInsetsOverride',{insets:{left:0,right:0,top:0,bottom:0}});
        console.log('PASS simulated landscape cutout safe header');
      }else console.log('SKIP synthetic cutout: installed Chromium lacks safe-area override');
    }
    console.log('PASS actual HUD home layout '+width+'x'+height);
  }
  for(const [width,height] of [[320,667],[390,844],[820,1180],[1440,900]]){
    const mobile=width<900;
    await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
    await cmd('Emulation.setTouchEmulationEnabled',{enabled:mobile});
    await cmd('Page.navigate',{url:origin+'/?workspaceFixture=1&width='+width+'#workspace=overview'});
    await waitFor(()=>evaluate('return document.body.classList.contains("rw-active") && document.querySelector(".rw-ledger-state")?.textContent.includes("STOP active")'),'native workspace ledger '+width);
    await waitFor(()=>evaluate('return document.querySelector(".rw-toolbar-status")?.textContent.includes("1/9")'),'hosted source '+width);
    assert.equal(await evaluate('return document.querySelector(".rw").dataset.rwView'),"overview");
    assert(await evaluate('return performance.getEntriesByType("resource").some(e=>e.name.endsWith("/api/hud/omniroute/hosted-usage?view=summary"))&&!performance.getEntriesByType("resource").some(e=>e.name.endsWith("/api/hud/omniroute/hosted-usage"))'),'overview reads summary only, no full model list');

    assert(await evaluate('performance.setResourceTimingBufferSize(2000);return !document.querySelector(".rw-local-video")&&!document.querySelector(".rw-audio-tool")&&!["image","audio","video"].some(m=>performance.getEntriesByType("resource").some(e=>e.name.endsWith("studio-"+m+".mjs")))'),'local media modules are absent from initial owner workspace');

    if(width===320){
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("system");return true');
      assert.equal(await evaluate('return location.hash'),"#workspace=system");
      await evaluate('history.back();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="overview"'),'native browser Back');
      await evaluate('history.forward();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="system"'),'native browser Forward');
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("overview");return true');
      assert.equal(await evaluate('return location.hash'),"#workspace=overview");
      assert.equal(submits,0,'native browser navigation cannot send inference');
    }
    assert.equal(await evaluate('return document.querySelector(".rw-attention h2").textContent'),"Internal quality checks waiting");
    assert.equal(await evaluate('return document.querySelector(".rw-heading h1").textContent'),"Command Center");
    assert(await evaluate('return document.querySelector(".rw-readout").textContent.includes("Connected") && document.querySelector(".rw-readout").textContent.includes("Account limits verified")'));
    assert(await evaluate('const t=[...document.querySelectorAll(".rw-readout .rw-metric")].find(x=>x.textContent.includes("Ask ROVOR chat models"));return t?.querySelector("strong")?.textContent==="Paused"'),'home explicitly distinguishes STOP and model readiness from account limits');
    assert(await evaluate('const tile=[...document.querySelectorAll(".rw-readout .rw-metric")].find(x=>x.textContent.includes("Verified recent outputs"));return tile?.querySelector("strong")?.textContent==="1" && tile.textContent.includes("Last output") && tile.textContent.includes("0 applied on main")'));
    await evaluate('const tile=[...document.querySelectorAll(".rw-readout .rw-metric")].find(x=>x.textContent.includes("Verified recent outputs"));tile.querySelector("button").click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="files"'),'direct saved-file shortcut');
    await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("overview");return true');
    assert.equal(submits,0,'home file shortcut never sends inference');
    assert(await evaluate('return [...document.querySelectorAll(".rw-job-usage")].some(x=>x.textContent==="Verified · $0")'));
    assert.equal(await evaluate('return document.querySelector(".rw-priority-status").textContent'),"STOP active");
    assert.equal(await evaluate('return document.querySelectorAll(".rw-quick").length'),7);
    if(width===390){assert(await evaluate('const b=[...document.querySelectorAll(".rw-quick")].find(x=>x.querySelector("strong")?.textContent==="Videos");return b.getBoundingClientRect().bottom<innerHeight-65&&document.querySelector(".rw-home-controls").getBoundingClientRect().bottom<innerHeight-65'),'phone can see Videos and workforce controls before scrolling');}
    if(width===320){for(const [label,view] of [['Projects','projects'],['Videos','files'],['View results','files']]){await evaluate(`const b=[...document.querySelectorAll(".rw-quick")].find(x=>x.querySelector("strong")?.textContent===${JSON.stringify(label)});b.click();return true`);assert.equal(await evaluate('return document.querySelector(".rw").dataset.rwView'),view);await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("overview");return true');}}
    const visibleNav=await evaluate('return [...document.querySelectorAll(".rw-nav-button")].filter(b=>b.getClientRects().length).map(b=>b.dataset.nav)');
    if(mobile){assert.deepEqual(visibleNav,['overview','ai','projects','files','system']);assert(await evaluate('return document.querySelector("[data-nav=ai] .rw-nav-mobile-label").getClientRects().length>0'));}
    else assert.equal(visibleNav.length,11);

    const placement=await evaluate(`const rect=s=>document.querySelector(s).getBoundingClientRect();
      const stage=rect('.rd-stage'),controls=rect('.rw-home-controls'),actions=rect('.rw-command'),priority=rect('.rw-attention'),ask=rect('.rd-ask'),shelf=rect('.rh-ready-shelf');
      return {launch:ask.width>=200&&ask.height>=44&&ask.top>=stage.top&&ask.bottom<=stage.bottom,
        ordered:stage.bottom<=controls.top&&controls.bottom<=actions.top,
        stacked:actions.bottom<=shelf.top&&shelf.bottom<=priority.top,
        alongside:shelf.left>=stage.right&&shelf.left>=actions.right&&shelf.top<stage.bottom&&shelf.right<=innerWidth&&priority.top>=shelf.bottom};`);
    assert(placement.launch&&placement.ordered,'chat, STOP and shortcuts are separate usable surfaces');
    assert(mobile?placement.stacked:placement.alongside,'ready work is immediately after shortcuts on phones and beside Ask on desktop');
    assert(await evaluate('return !document.querySelector(".ask-home-files")&&!document.querySelector(".rd-recent .rw-job-usage")&&!document.querySelector(".rw-secondary-apps details").open'),'home hides duplicated draft strip, raw model usage and optional tools');
    assert(await evaluate('const d=document.querySelector(".rw-secondary-apps details");d.open=true;const visible=d.querySelector(".rw-app-grid").getClientRects().length>0;d.open=false;return visible;'),'additional tools remain reachable through a disclosure');
    await waitFor(()=>evaluate('return document.querySelectorAll(".rh-ready-file").length===3'),'home loads actual ready files independently');
    assert(await evaluate('return [...document.querySelectorAll(".rh-ready-file")].every(n=>!n.textContent.includes("Review a scoped change")&&n.querySelector("a").getAttribute("href").startsWith("/api/hud/"))&&document.querySelectorAll(".rw-command .rw-quick").length===3&&!document.querySelector(".rh-system-details").open'),'home prioritizes three useful shortcuts and three ready files before technical details');
    assert.equal(await evaluate('return document.querySelectorAll(".rd-pulse button").length'),3);
    assert(await evaluate('const stage=document.querySelector(".rd-stage").getBoundingClientRect();return [...document.querySelectorAll(".rd-pulse button")].every(b=>{const r=b.getBoundingClientRect();return r.width>=64&&r.height>=44&&r.left>=stage.left-1&&r.right<=stage.right+1&&r.bottom<=stage.bottom+1})'),'all three live workload counters are visible within the dashboard');
    assert.equal(await evaluate('return document.querySelector(".rd-counter:last-child strong").textContent'),'1');

    assert.equal(await evaluate('return document.querySelector(".rw-attention a").textContent'),"Open workforce →");
    assert.equal(await evaluate('return document.querySelector(".rw-attention a").getAttribute("href")'),"#workspace=work");
    assert(await evaluate('return !document.querySelector(".rw-attention a[href*=workforce-review]")'));
    assert(await evaluate('return document.querySelector(".rw-attention .rw-contact").textContent.includes("Hosted worker connected")'));
    assert(await evaluate('return document.querySelector(".rw-attention").textContent.includes("7 / 24 workforce attempts in the last 24 hours")'),'native attempt budget is measured, separate from provider quota');
    assert.equal(await evaluate('return document.querySelector("#hud")'),null);
    assert(await evaluate('const bar=document.querySelector(".rw-toolbar");return bar.scrollWidth<=bar.clientWidth+1 && bar.offsetHeight<78'),'compact toolbar fits on one row at '+width);
    assert(await evaluate('return [...document.querySelectorAll(".rw-mark")].some(m=>m.getBoundingClientRect().width>0&&m.getBoundingClientRect().height>0&&["data:image/svg+xml","M215%20302","circle%20cx%3D%22385%22","circle%20cx%3D%22819%22"].every(part=>getComputedStyle(m).backgroundImage.includes(part)))'),'wheeled ROVOR SVG with both wheels stays visible');
    assert(await evaluate('return document.documentElement.scrollWidth<=innerWidth+2'),'workspace overflow at '+width);
    // Chromium occasionally reports a 44px CSS box as 43.999969px; tolerate
    // only sub-thousandth-pixel compositor noise, never a short touch target.
    assert.deepEqual(await evaluate('return [...document.querySelectorAll(".rw button,.rw a")].filter(b=>b.getClientRects().length&&b.getBoundingClientRect().height<43.999).map(b=>({label:b.getAttribute("aria-label")||b.textContent.slice(0,60),className:String(b.className),height:b.getBoundingClientRect().height}))'),[],'workspace touch targets at '+width);
    await evaluate('const b=[...document.querySelectorAll(".rw-nav-button")].find(x=>x.textContent.includes("Overview"));b.click();return true');
    if(process.env.ROVOR_QA_CAPTURE_DIR&&(width===390||width===1440)){const shot=await cmd('Page.captureScreenshot',{format:'png'});fs.mkdirSync(process.env.ROVOR_QA_CAPTURE_DIR,{recursive:true});fs.writeFileSync(path.join(process.env.ROVOR_QA_CAPTURE_DIR,'overview-'+width+'.png'),Buffer.from(shot.data,'base64'));}
    assert(await evaluate('return document.querySelector(".rw-toolbar-status").textContent.includes("Usage reports · 1/9")'));
    if(width===320){
      await evaluate('document.querySelector(".rw-attention a").click();return true');
      assert.equal(await evaluate('return document.querySelector(".rw").dataset.rwView'),"work");
      assert(await evaluate('return !document.querySelector("[data-view-section=work] .rw-advanced-source")&&!document.querySelector("[data-view-section=activity] a[href*=workforce-review]")'),'ordinary owner screens contain no technical review desk');
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("overview");return true');
      await evaluate('const b=[...document.querySelectorAll(".rw-quick")].find(x=>x.querySelector("strong")?.textContent==="View results");b.click();return true');
      assert.equal(await evaluate('return document.querySelector(".rw").dataset.rwView'),"files");
      assert(await evaluate('const app=document.querySelector(".rw-saved-apps");return app?.getClientRects().length>0&&app.querySelector("h2")?.textContent==="Saved apps"'),'saved apps are visible within the default private Library');
      await evaluate('[...document.querySelectorAll("[data-view-section=files] .desk-switch button")].find(b=>b.textContent==="Videos").click();return true');
      assert(await evaluate('return document.querySelector(".rw-saved-apps").getClientRects().length===0'),'saved apps do not clutter Videos');
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("overview");return true');
      ownerSessionValid=false;const accessReads=ownerSessionReads;
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>ownerSessionReads>accessReads,'normal-key browser session checked without admin authorization');
      await waitFor(()=>evaluate('return [...document.querySelectorAll("[data-view-section=network] a")].some(a=>a.getAttribute("href")==="/api/hud/owner/omniroute"&&a.hidden)'),'normal login confirmed, credential editor remains restricted');
      await evaluate('const b=[...document.querySelectorAll(".rw-quick")].find(x=>x.querySelector("strong")?.textContent==="Describe work");b.click();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="ai"&&document.querySelector("#rvc form textarea").value==="Task: "'),'overview assignment opens the normal composer');
      assert(await evaluate('return !document.querySelector(".rw-assign-dialog")?.open'));
      assert.equal(canonicalSubmissions,0);assert.equal(typedWorkSubmissions,0);assert.equal(submits,0);
      await evaluate('const box=document.querySelector("#rvc form textarea");box.value="Keep this unsent draft";box.dispatchEvent(new Event("input"));window.ROVOR_OPERATOR_WORKSPACE.navigate("overview");[...document.querySelectorAll(".rw-quick")].find(x=>x.querySelector("strong")?.textContent==="Describe work").click();return true');
      assert.equal(await evaluate('return document.querySelector("#rvc form textarea").value'),'Keep this unsent draft','assignment shortcut does not overwrite a real draft');
      await evaluate('const box=document.querySelector("#rvc form textarea");box.value="";box.dispatchEvent(new Event("input"));window.ROVOR_OPERATOR_WORKSPACE.navigate("system");document.querySelector(".rw-workspace-switch button:last-child").click();return true');
      assert(await evaluate('return !document.querySelector(".rw-advanced-source")&&!document.querySelector(".rw-source-review")&&!document.querySelector(".rw-shared-mission")&&!document.querySelector("[data-app=review]")'),'technical inspection is not available even in owner system mode');
      assert.equal(canonicalSubmissions,0);assert.equal(batchSubmissions,0);
      canonicalEnabled=false;await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("overview");window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return document.querySelector(".rw-ledger-state")?.textContent.includes("STOP active")'),'restore initial STOP state');
      assert(await evaluate('return document.querySelector(".rw-home-controls .rw-start-workforce").disabled'));
      controlReady=true;
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return !document.querySelector(".rw-home-controls .rw-start-workforce").disabled'),'native START readiness');
      await evaluate('document.querySelector(".rw-home-controls .rw-start-workforce").click();return true');
      assert.equal(controlWrites.length,0,'arming Start does not write');
      assert.equal(await evaluate('return document.querySelector(".rw-home-controls .rw-start-workforce").textContent'),'Confirm continuous operation');
      await evaluate('document.querySelector(".rw-home-controls .rw-start-workforce").click();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-home-controls .rw-control-note").textContent.includes("Continuous operation authorized until STOP")'),'native confirmed START');
      assert.equal(controlWrites.length,1);assert(canonicalEnabled);
      reserveFixture=true;await evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-attention h2").textContent==="Routine work waiting for its next slot"&&document.querySelector(".rw-attention a").textContent==="Open Ask ROVOR →"'),'current background reserve explains the actual next routine slot');
      assert(await evaluate('return document.querySelector(".rw-attention").textContent.includes("19 attempts remain reserved")'));
      sourceWaitFixture=true;await evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-attention h2").textContent==="Saved source edits waiting for the worker"&&document.querySelector(".rw-attention").textContent.includes("2 saved source requests waiting automatically")'),'durable pending source requests are visible independently of the old local conversation');

      await evaluate('document.querySelector(".rw-attention a").click();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="ai"&&!document.querySelector(".rw-assign-dialog")?.open'),'workforce primary action is the ordinary conversation, not a task selector');
      assert.equal(submits,0);
      reserveFixture=false;sourceWaitFixture=false;

      await evaluate('document.querySelector("[data-nav=work]").click();return true');
      await waitFor(()=>evaluate('return !document.querySelector("[data-view-section=work] .rw-stop-workforce").disabled'),'shared workforce STOP');
      await evaluate('document.querySelector("[data-view-section=work] .rw-stop-workforce").click();return true');
      await waitFor(()=>evaluate('return document.querySelector("[data-view-section=work] .rw-control-note").textContent.includes("STOP confirmed")'),'native confirmed STOP');
      assert.equal(controlWrites.length,2);assert(!canonicalEnabled);
      ownerSessionValid=true;await evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      controlReady=false;
      await evaluate('document.querySelector("[data-nav=overview]").click();window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return document.querySelector(".rw-attention h2").textContent==="Internal quality checks waiting"'),'restored capacity state');

    }

    const existingEditDraft=await evaluate('return document.querySelector("#rvc textarea").value');
    const openOverviewEdit=()=>evaluate('const edit=[...document.querySelectorAll(".rw-quick")].find(x=>x.querySelector("strong")?.textContent==="Edit HUD");edit.click();return true');
    await openOverviewEdit();
    await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="ai"&&!document.querySelector("#rvc .rvc-edit-dialog")?.open'),'Overview Edit HUD opens ordinary conversational composer '+width);
    if(existingEditDraft.trim()){
      assert.equal(await evaluate('return document.querySelector("#rvc textarea").value'),existingEditDraft,'a restored unsent draft is not overwritten by the edit shortcut');
      await evaluate('const box=document.querySelector("#rvc textarea");box.value="";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("[data-nav=overview]").click();return true');
      await openOverviewEdit();
    }
    await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="ai" && document.querySelector("#rvc textarea").value==="Edit the HUD: "&&!document.querySelector("#rvc .rvc-edit-dialog")?.open'),'empty composer receives the scoped edit instruction '+width);
    assert.equal(editQueues,0,'opening chat from Overview never queues work');
    assert.equal(submits,0,'opening chat from Overview never invokes inference');
    await evaluate('const box=document.querySelector("#rvc textarea");box.value="";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("[data-nav=overview]").click();return true');
    await evaluate('document.querySelector(".rw-ask").focus();document.querySelector(".rw-ask").click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="ai" && document.querySelector(".rw-ai-mount #rvc").dataset.open==="true"'),'real inline AI workspace '+width);
    assert.equal(submits,0,'opening composer must not invoke any model');
    // The native host moves the live controls to a focused composition surface.
    // No duplicate composer or hidden-only actions, and history is opt-in on
    // desktop as well as phones.
    assert(await evaluate('return document.querySelector("#rvc").classList.contains("rw-chat-focused")'));
    assert(await evaluate('const form=document.querySelector("#rvc form"),edit=document.querySelector("#rvc .rvc-edit-hud"),tools=document.querySelector("#rvc .rvc-workspace-options");return !form.contains(edit)&&tools.contains(edit)&&!tools.open&&form.querySelector("textarea").getBoundingClientRect().width>form.querySelector("button[type=submit]").getBoundingClientRect().width'),'conversation keeps one wide input and Send, exact editor is optional inside Tools');

    assert(await evaluate('const form=document.querySelector("#rvc form"),tools=document.querySelector("#rvc .rvc-workspace-options");return document.querySelector("#rvc header").contains(document.querySelector("#rvc-model"))&&form.contains(document.querySelector("#rvc .rvc-stop"))&&tools.contains(document.querySelector("#rvc .rvc-connection-bar"))&&tools.contains(document.querySelector("#rvc .rvc-context-note"))'),'actual model control in compact header, one composer and diagnostics in Tools');
    assert(await evaluate('const h=document.querySelector("#rvc header"),form=document.querySelector("#rvc form"),input=form.querySelector("textarea"),tray=form.querySelector(".rw-composer-tray");const send=form.querySelector("button[type=submit]").getBoundingClientRect(),r=input.getBoundingClientRect();return h.getBoundingClientRect().height<=80&&Math.abs(send.top-r.top)<8&&send.left>=r.right-1&&send.right<=form.getBoundingClientRect().right+1'),'single compact header, model picker and inline input/send row');
    if(width<=880){
      await waitFor(()=>evaluate('return !document.querySelector("#rvc textarea").disabled&&!!document.querySelector("#rvc .rw-composer-tray .ask-image")'),'composer and attachment ready');
      await cmd('Page.bringToFront');
      // An already-active programmatically restored draft does not deliver
      // another focus event. Reproduce the real user's first tap.
      await evaluate('document.querySelector("#rvc textarea").blur();return true');
      await waitFor(()=>evaluate('const r=document.querySelector(".rw");return r.dataset.chatTyping==="false"&&r.dataset.chatKeyboard==="false"&&getComputedStyle(r.querySelector(".rw-nav")).display!=="none"'),'composer blur viewport settled before real tap '+width);
      // The viewport/dock update is frame-coalesced. Hit-test the stable,
      // painted input, not coordinates from before the keyboard closed.
      const inputPoint=await waitFor(()=>evaluate('return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{const i=document.querySelector("#rvc textarea"),r=i.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;resolve(document.elementFromPoint(x,y)===i?{x,y}:null)})))'),'painted mobile composer hit target '+width);
      await cmd('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...inputPoint});
      await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...inputPoint});
      try{await waitFor(()=>evaluate('return document.activeElement===document.querySelector("#rvc textarea")&&getComputedStyle(document.querySelector(".rw-nav")).display==="none"'),'mobile composer hides global dock');}
      catch(error){throw Error(error.message+" "+JSON.stringify(await evaluate('const p=document.querySelector("#rvc"),i=p.querySelector("textarea"),n=document.querySelector(".rw-nav");return {focused:document.activeElement===i,disabled:i.disabled,focusedFlag:p.dataset.composerFocused,view:n.closest(".rw")?.dataset.rwView,rootFocus:n.closest(".rw")?.dataset.chatComposing,body:document.body.className,documentFocus:document.hasFocus(),matchesFocus:i.matches(":focus"),display:getComputedStyle(n).display,width:innerWidth,media:matchMedia("(max-width:880px)").matches,styles:[...document.styleSheets].map(x=>x.href).filter(Boolean)}')));}
      if(width===390){
        await evaluate('Object.defineProperty(visualViewport,"height",{configurable:true,get:()=>405});Object.defineProperty(visualViewport,"offsetTop",{configurable:true,get:()=>23});visualViewport.dispatchEvent(new Event("resize"));return true');
        await waitFor(()=>evaluate('const root=document.querySelector(".rw"),foot=document.querySelector("#rvc footer").getBoundingClientRect(),head=document.querySelector("#rvc header").getBoundingClientRect(),log=document.querySelector("#rvc-log").getBoundingClientRect();return root.dataset.chatKeyboard==="true"&&Math.abs(foot.bottom-428)<2&&head.top>=23&&log.height>80&&getComputedStyle(document.querySelector(".rw-toolbar")).display!=="none"'),'iPhone-like smaller visual viewport with nonzero offset; header and log remain visible, composer above keyboard');
        await evaluate('const i=document.querySelector("#rvc textarea");i.value="First line\\nSecond line\\nThird line";i.dispatchEvent(new Event("input",{bubbles:true}));return true');
        await waitFor(()=>evaluate('const i=document.querySelector("#rvc textarea").getBoundingClientRect(),f=document.querySelector("#rvc footer").getBoundingClientRect();return i.height>60&&Math.abs(f.bottom-428)<2'),'multiline composer grows without moving its bottom');
        await evaluate('const i=document.querySelector("#rvc textarea");i.value="";i.dispatchEvent(new Event("input",{bubbles:true}));delete visualViewport.height;delete visualViewport.offsetTop;visualViewport.dispatchEvent(new Event("resize"));i.blur();return true');
        await waitFor(()=>evaluate('const root=document.querySelector(".rw"),f=document.querySelector("#rvc footer").getBoundingClientRect(),nav=document.querySelector(".rw-nav").getBoundingClientRect();return root.dataset.chatKeyboard==="false"&&getComputedStyle(document.querySelector(".rw-nav")).display!=="none"&&f.bottom<=nav.top+1'),'keyboard dismissal restores normal navigation');
        // A wide phone crosses the normal 880px breakpoint in landscape.
        await cmd('Emulation.setDeviceMetricsOverride',{width:932,height:430,deviceScaleFactor:1,mobile:true});
        await waitFor(()=>evaluate('return innerWidth===932&&document.querySelector(".rw").dataset.chatViewport==="true"'),'wide landscape viewport');
        await evaluate('document.querySelector("#rvc textarea").focus();Object.defineProperty(visualViewport,"height",{configurable:true,get:()=>241});window.dispatchEvent(new Event("pageshow"));return true');
        await waitFor(()=>evaluate('const box=document.querySelector("#rvc textarea").getBoundingClientRect(),log=document.querySelector("#rvc-log");return box.bottom<=241&&box.height>=44&&log.clientHeight>=60&&document.documentElement.scrollWidth<=932'),'landscape resume keeps composer and log above keyboard');
        await evaluate('delete visualViewport.height;document.querySelector("#rvc textarea").blur();window.dispatchEvent(new Event("pageshow"));return true');
        await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
        await waitFor(()=>evaluate('return innerWidth===390&&document.querySelector(".rw").dataset.chatKeyboard==="false"'),'restored portrait viewport');
      }else await evaluate('document.querySelector("#rvc textarea").blur();return true');
      // Blur is not the same as the viewport controller's next painted frame.
      // Let the real dock reappear before measuring unrelated drawer geometry.
      await waitFor(()=>evaluate('const root=document.querySelector(".rw"),nav=document.querySelector(".rw-nav");return root.dataset.chatTyping==="false"&&root.dataset.chatKeyboard==="false"&&getComputedStyle(nav).display!=="none"'),'mobile keyboard closed and dock restored '+width);
    }
    await waitFor(()=>evaluate('const form=document.querySelector("#rvc form"),tools=document.querySelector("#rvc .rvc-workspace-options");return !!form.querySelector(".rw-composer-tray .ask-image")&&!!form.querySelector("input[type=file]")&&!!tools.querySelector(".ask-source")&&!!tools.querySelector(".ask-evidence")'),'real attachment action, private context and provenance placement');
    if(width===390){
      // Actual browser image decoding/normalization, not a text color map.
      await evaluate('const p=document.querySelector("#rvc input[type=file]"),d=new DataTransfer();d.items.add(new File([Uint8Array.from(atob('+JSON.stringify(fixtureJpeg.toString('base64'))+'),x=>x.charCodeAt(0))],"sample.jpg",{type:"image/jpeg"}));p.files=d.files;p.dispatchEvent(new Event("change"));return true');
      await waitFor(()=>evaluate('const card=document.querySelector("#rvc .ask-image-preview");return !card.hidden&&card.textContent.includes("64 × 64")&&card.textContent.includes("Gemini vision only")'),'actual locally prepared JPEG and exact route disclosure');
      assert.equal(await evaluate('const card=document.querySelector("#rvc .ask-image-preview");return card.querySelector("canvas").width'),64);
      assert(await evaluate('const card=document.querySelector("#rvc .ask-image-preview");return !card.querySelector("input[type=checkbox]").checked&&card.textContent.includes("human review")&&card.textContent.includes("public-safe")'));
      await evaluate('document.querySelector("#rvc .ask-image-preview button").click();return true');
      assert(await evaluate('return document.querySelector("#rvc .ask-image-preview").hidden'));
    }
    assert.equal(await evaluate('return document.querySelectorAll("#rvc form").length'),1);
    assert.equal(await evaluate('return document.querySelectorAll("#rvc .rvc-model-slot").length'),1);
    assert.equal(await evaluate('return document.querySelector("#rvc .rvc-workspace-options").open'),false);
    assert.equal(await evaluate('return document.querySelector("#rvc .rvc-sidebar").inert'),true);
    assert(await evaluate('const tools=document.querySelector("#rvc .rvc-workspace-options");return document.querySelector("#rvc .rvc-sidebar").contains(tools)&&!document.querySelector("#rvc footer").contains(tools)'),'tools cannot consume chat height or obscure the log');
    assert(await evaluate('return document.querySelector("#rvc .rvc-workspace-options").contains(document.querySelector("#rvc .rvc-provider-inspect")) && document.querySelector("#rvc .rvc-workspace-options").contains(document.querySelector("#rvc .rvc-routing-note")) && document.querySelector("#rvc .rvc-workspace-options").contains(document.querySelector("#rvc-source"))'));
    assert(await evaluate(`return document.querySelector("#rvc .rvc-sidebar").contains(document.querySelector('#rvc button[title="Clear this conversation"]'))`));
    assert(await evaluate('return !document.querySelector(".rw-ask").getClientRects().length && !!document.querySelector(".rw-review-mini").getClientRects().length'));
    await evaluate('document.querySelector("#rvc .rvc-mobile-menu").click();return true');
    await waitFor(()=>evaluate('return document.querySelector("#rvc .rvc-mobile-menu").getAttribute("aria-expanded")==="true" && !document.querySelector("#rvc .rvc-sidebar").inert'),'open conversation history '+width);
    assert(await evaluate('return !!document.querySelector("#rvc .rvc-new").getClientRects().length && !!document.querySelector("#rvc .rvc-export").getClientRects().length'));
    // Measure both states after paint, not during a pending viewport resize.
    // This is the same strict height check; diagnostics distinguish keyboard,
    // composer or viewport changes from the absolute-positioned tools drawer.
    const chatGeometry=()=>evaluate('return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{const r=document.querySelector(".rw"),height=q=>document.querySelector(q).getBoundingClientRect().height;resolve({log:height("#rvc-log"),footer:height("#rvc footer"),viewport:height(".rw"),keyboard:r.dataset.chatKeyboard||null,typing:r.dataset.chatTyping||null,dock:getComputedStyle(r.querySelector(".rw-nav")).display});})))');
    const beforeTools=await chatGeometry();
    await evaluate('document.querySelector("#rvc .rvc-workspace-options summary").click();return true');
    assert(await evaluate('return document.querySelector("#rvc .rvc-workspace-options").open'));
    const afterTools=await chatGeometry();
    // Chromium can report 511.999969 instead of 512 during a compositor transform.
    assert(Math.abs(afterTools.log-beforeTools.log)<0.001,'opening optional tools cannot shrink chat '+width+' '+JSON.stringify({before:beforeTools,after:afterTools}));
    await evaluate('document.querySelector("#rvc .rw-chat-history-done").click();return true');
    await waitFor(()=>evaluate('return document.querySelector("#rvc .rvc-mobile-menu").getAttribute("aria-expanded")==="false" && document.querySelector("#rvc .rvc-sidebar").inert'),'close conversation history '+width);
    assert.equal(await evaluate('return document.querySelector("#rvc .rvc-workspace-options").open'),false,'closing menu collapses optional tools');
    assert.equal(submits,0,'history and tool navigation never sends inference');
    assert.deepEqual(await evaluate('return [...document.querySelectorAll("#rvc .rvc-quick-action")].map(b=>b.dataset.action)'),["work","report","projects","edit","github-edit"],'native welcome provides five actual operations');
    assert(await evaluate('return !document.querySelector("#rvc .rvc-welcome-shortcuts").open&&[...document.querySelectorAll("#rvc .rvc-quick-action")].every(b=>!b.getClientRects().length)'),'chat welcome keeps optional selection boxes collapsed');
    if(width===320){
      await waitFor(()=>evaluate('return window.ROVOR_NATIVE?.state.mode==="verified"&&!window.ROVOR_NATIVE.state.busy'),'initial exact public coordination snapshot');
      const refreshNative=()=>evaluate('return window.ROVOR_NATIVE.refresh().then(()=>true)');
      const prior={...fixtureCoordinationReads};
      await refreshNative();
      assert.equal(fixtureCoordinationReads.head,prior.head+1,'refresh independently checks the current head');
      assert.equal(fixtureCoordinationReads.tasks,prior.tasks,'same exact commit does not redownload the full task ledger');
      assert.equal(fixtureCoordinationReads.routing,prior.routing,'same exact commit does not redownload routing policy');
      fixtureMainSha='c'.repeat(40);
      await refreshNative();
      assert.equal(fixtureCoordinationReads.tasks,prior.tasks+1);assert.equal(fixtureCoordinationReads.routing,prior.routing+1);
      assert.equal(await evaluate('return window.ROVOR_NATIVE.state.sha'),fixtureMainSha,'different exact head loads a new matched pair');
      fixtureMainStatus=429;
      await refreshNative();
      assert.equal(fixtureCoordinationReads.tasks,prior.tasks+2);assert.equal(fixtureCoordinationReads.routing,prior.routing+2);
      assert.equal(await evaluate('return window.ROVOR_NATIVE.state.sha'),'main','symbolic rate-limit fallback is not presented as exact SHA');
      fixtureMainStatus=200;
      await refreshNative();
      assert.equal(fixtureCoordinationReads.tasks,prior.tasks+2);assert.equal(fixtureCoordinationReads.routing,prior.routing+2);
      assert.equal(await evaluate('return window.ROVOR_NATIVE.state.sha'),fixtureMainSha,'fresh exact head may reuse only the still-pinned immutable pair');
      fixtureMainSha=missionSha;await refreshNative();
      assert.equal(fixtureCoordinationReads.tasks,prior.tasks+3);assert.equal(fixtureCoordinationReads.routing,prior.routing+3);
      const before=canonicalSubmissions;
      assert(await evaluate('return document.documentElement.classList.contains("private-workspace")&&!document.querySelector("#hud")'));
      const clickWelcome=key=>evaluate('document.querySelector("#rvc .rvc-welcome-shortcuts").open=true;document.querySelector("#rvc .rvc-quick-action[data-action='+key+']").click();return true');
      await clickWelcome('report');
      await waitFor(()=>evaluate('return !!document.querySelector(".rw-local-report[open] .rw-ledger")'),'welcome report opens real ledger');
      await evaluate('document.querySelector(".rw-local-report").close();return true');
      await clickWelcome('work');
      await waitFor(()=>evaluate('return document.querySelector("#rvc form textarea").value==="Task: "&&!document.querySelector(".rw-assign-dialog")?.open'),'welcome assignment stages the normal composer only');
      await evaluate('const box=document.querySelector("#rvc form textarea");box.value="";box.dispatchEvent(new Event("input"));return true');
      await clickWelcome('edit');
      await waitFor(()=>evaluate('return document.querySelector("#rvc form textarea").value==="Edit the HUD: "&&!document.querySelector("#rvc .rvc-edit-dialog")?.open'),'welcome edit shortcut stages ordinary chat');
      await evaluate('const box=document.querySelector("#rvc textarea");box.value="";box.dispatchEvent(new Event("input",{bubbles:true}));return true');
      await clickWelcome('github-edit');
      await waitFor(()=>evaluate('return document.querySelector("#rvc textarea").value==="Edit GitHub: "&&!document.querySelector("#rvc .rvc-edit-dialog")?.open'),'welcome GitHub shortcut stages ordinary chat');
      await evaluate('const box=document.querySelector("#rvc textarea");box.value="";box.dispatchEvent(new Event("input",{bubbles:true}));return true');
      await clickWelcome('projects');
      await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="projects"'),'welcome projects navigates to actual workspace');
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("ai");return true');
      await waitFor(()=>evaluate('return document.querySelector("#rvc .rvc-quick-action")'),'welcome returns to same conversation');
      assert.equal(submits,0);assert.equal(canonicalSubmissions,before);assert.equal(editQueues,0);
      const runAction=message=>evaluate('const input=document.querySelector("#rvc form textarea");input.value='+JSON.stringify(message)+';input.dispatchEvent(new Event("input"));input.form.requestSubmit();return true');
      for(const prompt of ['Write a story about a model who fixes a broken screen','Make a model that predicts sales','Write a marketing plan','Draft a video script','Which Gemini model supports function calling?','What are good tasks for a new employee?']){
        assert(await evaluate('const box=document.querySelector("#rvc textarea");box.value='+JSON.stringify(prompt)+';box.dispatchEvent(new Event("input",{bubbles:true}));return document.querySelector("#rvc .rvc-context-note").textContent.includes("Send shares the typed conversation")&&!document.querySelector("#rvc .rvc-routing-note").textContent.includes("Workspace action")'),'ordinary creative or educational text is not silently treated as a HUD edit');
      }
      await evaluate('const box=document.querySelector("#rvc textarea");box.value="";box.dispatchEvent(new Event("input",{bubbles:true}));return true');
      assert.equal(typedWorkSubmissions,0);assert.equal(submits,0);

      // Reproduce an old mobile Safari tab with a stale hosted catalogue
      // and document focus false even though the page is visibly active.
      const reconnectChecks=readinessRequests;groundedAdmissionCold=true;routeCatalogStale=true;
      await evaluate('Object.defineProperty(document,"hasFocus",{configurable:true,value:()=>false});document.dispatchEvent(new Event("visibilitychange"));return true');
      await runAction('What do we got');
      await waitFor(()=>evaluate('return !!document.querySelector("#rvc-log").lastElementChild.querySelector(".rvc-overview-action")&&document.querySelector("#rvc-log").lastElementChild.textContent.includes("PRIVATE HUD READ")'),'grounded status appears as an owner dashboard');
      const ownerStatus=await evaluate('const m=document.querySelector("#rvc-log").lastElementChild,o=m.querySelector(".rvc-owner-overview");return {work:o.textContent.includes("Workforce"),ai:o.textContent.includes("AI connections"),rows:o.querySelectorAll(".rvc-overview-row").length,actions:o.querySelectorAll(".rvc-overview-action").length,icons:o.querySelectorAll("svg").length,detail:!!m.querySelector(".rvc-private-reading"),raw:m.textContent.includes("Attempts in the rolling day")||m.textContent.includes("Jobs:")}');
      assert(ownerStatus.work&&ownerStatus.ai&&ownerStatus.rows>=2&&ownerStatus.icons>=ownerStatus.rows+ownerStatus.actions&&!ownerStatus.detail&&!ownerStatus.raw,'default overview is succinct, icon-based and has no raw ledger or hidden technical dump: '+JSON.stringify(ownerStatus));
      const actionGeometry=await evaluate('const a=[...document.querySelectorAll("#rvc-log").item(0).lastElementChild.querySelectorAll(".rvc-overview-action")];return a.map(n=>({height:n.getBoundingClientRect().height,icon:!!n.querySelector("svg")}))');assert(actionGeometry.length>0&&actionGeometry.every(n=>n.height>=44&&n.icon),'saved work and workspace links are easy to tap and use consistent icons: '+JSON.stringify(actionGeometry));
      assert(readinessRequests>reconnectChecks,'the visible mobile session reconnects before a status reply even with focus false');
      await waitFor(()=>evaluate('return !document.querySelector("#rvc textarea").disabled'),'overview composer ready');
      await runAction('Show me the full reading');
      await waitFor(()=>evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("Earlier saved reading (not a new check)")&&document.querySelector("#rvc-log").lastElementChild.textContent.includes("Attempts in the rolling day")&&document.querySelector("#rvc-log").lastElementChild.textContent.includes("2 providers have 2 selectable free models")'),'plain-language follow-up reads the exact previous reading, no new model call');
      assert.equal(submits,0);assert.equal(typedWorkSubmissions,0);
      await waitFor(()=>evaluate('return !document.querySelector("#rvc textarea").disabled'),'private reading composer restored');
      await runAction('When was this?');
      await waitFor(()=>evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("Older project 0")&&document.querySelector("#rvc-log").lastElementChild.textContent.includes("Saved:")'),'follow-up uses the exact previous assignment and real event date');
      await waitFor(()=>evaluate('return !document.querySelector("#rvc textarea").disabled'),'prior-reply composer restored');
      await runAction('Could you please clarify what this refers to?');
      await waitFor(()=>evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("Older project 0")&&document.querySelector("#rvc-log").lastElementChild.textContent.includes("Index checked:")'),'second referential question preserves the same saved reference');
      assert.equal(submits,0);assert.equal(typedWorkSubmissions,0);

      await waitFor(()=>evaluate('return !!document.querySelector("#rvc-model").value&&Array.from(document.querySelectorAll("#rvc-model option")).some(o=>o.value==="openrouter/example:free")'),'actual selectable model restored without blocking private status reply');
      await evaluate('delete document.hasFocus;return true');
      await delay(250);
      const beforeCatalogRefresh=readinessRequests;
      await evaluate('const p=document.querySelector("#rvc-model");window.previousModelOptions=Array.from(p.options);window.previousModelSelection=p.value;window.dispatchEvent(new Event("focus"));return true');
      await waitFor(()=>readinessRequests>beforeCatalogRefresh,'background catalog refresh checks current exact route proof');
      await delay(250);
      assert(await evaluate('const p=document.querySelector("#rvc-model");return p.value===window.previousModelSelection&&window.previousModelOptions.length===p.options.length&&window.previousModelOptions.every((option,i)=>option===p.options[i])'),'unchanged exact hosted catalog retains every model option and selection');

      groundedAdmissionCold=false;
      await runAction('last report');
      await waitFor(()=>evaluate('return !!document.querySelector("#rvc-log").lastElementChild.querySelector(".rvc-owner-overview")'),'actual queue report appears as owner-facing cards');
      assert(await evaluate('return document.querySelector("#rvc-log").lastElementChild.querySelector(".rvc-owner-overview").textContent.includes("Paused · STOP is active")'),'STOP remains explicit in the graphical overview');
      await waitFor(()=>evaluate('return !document.querySelector("#rvc .rvc-quick-new").disabled&&document.querySelector("#rvc textarea").value===""'),'status read completes before the next question');
      await runAction('Why are my workers not working?');
      try{await waitFor(()=>evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("Workforce dispatch is stopped")&&document.querySelector("#rvc-log").lastElementChild.textContent.includes("Internal quality checks waiting")'),'natural inactivity question reports actual STOP and review capacity rather than generating an explanation');}catch(e){throw Error(e.message+'; '+await evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.slice(0,450)'));}
      assert.equal(submits,0);assert.equal(typedWorkSubmissions,0);

      // Exercise the portal form and click path using a local ZIP fixture only.
      packetFixture=true;
      await runAction('Create a client intake sheet');
      await waitFor(()=>evaluate('return !!document.querySelector("#rvc-log .studio-download")'),'worksheet download ready');
      assert(await evaluate('const preview=document.querySelector("#rvc-log .studio-preview");return preview.querySelectorAll("li").length===14&&preview.textContent.includes("approved copy")'),'complete intake questionnaire');
      assert.equal(submits,0);assert.equal(typedWorkSubmissions,0);
      await runAction('Export our website project as a ZIP');
      await waitFor(()=>evaluate('return [...document.querySelectorAll("#rvc-log button")].some(b=>b.textContent==="Download verified ZIP"&&b.getBoundingClientRect().height>=44)'),'private ZIP ready in phone chat');
      await evaluate('window.zipClick=HTMLAnchorElement.prototype.click;window.gotZip=false;HTMLAnchorElement.prototype.click=function(){window.gotZip=this.download};[...document.querySelectorAll("#rvc-log button")].find(b=>b.textContent==="Download verified ZIP").click();return true');
      await waitFor(()=>evaluate('return window.gotZip==="rovor-website-r3.zip"'),'download rechecks authenticated project packet');
      await evaluate('HTMLAnchorElement.prototype.click=window.zipClick;return true');
      packetFixture=false;
      assert.equal(submits,0);assert.equal(typedWorkSubmissions,0);
      console.log('PASS 320px Ask ROVOR project ZIP fixture and verified download without inference');

      await evaluate('window.previousPrivateReadNodes=Array.from(document.querySelector("#rvc-log").children);window.originalPrivateReadFetch=window.fetch;window.releasePrivateRead=null;window.fetch=(...args)=>String(args[0])==="/api/hud/projects"&&!window.releasePrivateRead?new Promise(resolve=>{window.releasePrivateRead=()=>resolve(window.originalPrivateReadFetch(...args));}):window.originalPrivateReadFetch(...args);const box=document.querySelector("#rvc textarea");box.value="Show me my projects";box.dispatchEvent(new Event("input",{bubbles:true}));box.form.requestSubmit();return true');
      await waitFor(()=>evaluate('return typeof window.releasePrivateRead==="function"'),'hold the exact same-origin private project read until the pending UI is inspected');
      assert(await evaluate('const log=document.querySelector("#rvc-log"),box=document.querySelector("#rvc textarea"),send=document.querySelector("#rvc form button[type=submit]");if(!log.textContent.includes("Show me my projects")||!log.lastElementChild.textContent.includes("No result verified yet")||box.disabled||!send.disabled)return false;box.value="My next unsent private question";box.dispatchEvent(new Event("input",{bubbles:true}));box.form.requestSubmit();return send.disabled'),'private reads show the question immediately, allow drafting, and block a second request');
      await evaluate('window.fetch=window.originalPrivateReadFetch;window.releasePrivateRead();return true');
      await waitFor(()=>evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("private project library")'),'natural-language reads actual projects in chat');
      assert.equal(await evaluate('return document.querySelector("#rvc textarea").value'),'My next unsent private question','private read result does not clear the next draft');
      await evaluate('const box=document.querySelector("#rvc textarea");box.value="";box.dispatchEvent(new Event("input",{bubbles:true}));return true');
      assert(await evaluate('return window.previousPrivateReadNodes.length>0&&window.previousPrivateReadNodes.every((node,i)=>document.querySelector("#rvc-log").children[i]===node)'),'new workspace reads retain previously rendered messages');
      assert.equal(await evaluate('return document.querySelector(".rw").dataset.rwView'),"ai");
      assert.equal(submits,0,'private reads and navigation do not send inference');
      await runAction('What changed in GitHub?');
      await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("Latest saved GitHub main-branch checkpoint")&&document.querySelector("#rvc-log").textContent.includes("hud-chat.js")&&![...document.querySelectorAll("#rvc-log a")].some(a=>a.href.includes("/commit/"))'),'natural GitHub checkpoint without requiring source inspection');
      assert.equal(submits,0,'GitHub status does not send a model call');assert.equal(typedWorkSubmissions,0,'GitHub status does not assign a task');
      await runAction('How many Groq requests are left?');
      await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("16 / 20 left; 4 used")&&document.querySelector("#rvc-log").textContent.includes("2 replies, 90 input / 120 output tokens at $0")&&[...document.querySelectorAll("#rvc-log a")].some(a=>a.getAttribute("href")==="/usage?view=cloud")'),'natural exact provider allowance and usage link');
      await runAction('And OpenRouter?');
      await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("38 / 50 left; 12 used")&&document.querySelector("#rvc-log").textContent.includes("Separate direct account")'),'direct account is explicitly separate from hosted model access');
      await runAction('What is my Gemini quota?');
      await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("Gemini verified project ceilings (not remaining allowance)")&&document.querySelector("#rvc-log").textContent.includes("15 requests / minute")'),'bound project ceilings are not represented as remaining');
      await runAction('When did provider usage last refresh?');
      await waitFor(()=>evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("Automatic VPS refresh confirmed at")&&document.querySelector("#rvc-log").lastElementChild.textContent.includes("Next eligible after")'),'normal chat reads actual refresh lease timing');
      assert.equal(submits,0,'capacity questions use authenticated reads only');assert.equal(typedWorkSubmissions,0);
      const beforeUsageRefresh=usageRefreshes;
      await runAction('Refresh Groq quota');
      await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("Hosted provider readings updated")&&document.querySelector("#rvc-log").textContent.includes("16 / 20 left; 4 used")'),'natural provider refresh returns independently read usage receipt in chat');
      assert.equal(usageRefreshes,beforeUsageRefresh+1);assert.equal(submits,0,'natural refresh never invokes a provider model');assert.equal(typedWorkSubmissions,0);
      await runAction('Show me the latest artwork');
      await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("AI rejected · 65/100")&&document.querySelector("#rvc-log").textContent.includes("crowded by the background")&&!!document.querySelector("#rvc-log img[alt=\'Most recent saved ROVOR artwork\']")'),'saved original and genuine review displayed in natural chat');
      assert.equal(submits,0);assert.equal(conceptSubmits,0,'reading saved artwork does not generate another image');assert.equal(typedWorkSubmissions,0);
      await runAction("Show Mike's latest result");
      await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("Verified original excerpt")&&document.querySelector("#rvc-log").textContent.includes("Original private text <script>never active</script>")&&!document.querySelector("#rvc-log script")'),'exact employee result preview is safe, byte-verified and in normal chat');
      assert.equal(submits,0);assert.equal(typedWorkSubmissions,0,'reading a result never assigns another task');
      await runAction('Read the full latest result');
      await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("Verified original — Review a scoped change")&&document.querySelector("#rvc-log").textContent.includes("Original private text <script>never active</script>")&&!document.querySelector("#rvc-log script")'),'read the exact latest saved original directly without an employee or file selector');
      assert.equal(submits,0);assert.equal(typedWorkSubmissions,0,'reading the original does not generate or assign anything');





      await runAction('Open my projects');
      await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="projects"'),'explicit open still navigates');
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("ai");return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-ai-mount #rvc")?.dataset.open==="true"'),'return to same Ask AI');
      await runAction('Assign a task');
      await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("What would you like me to change or get done?")'),'explicit task command invites a natural instruction instead of a picker');
      const priorEvolution=evolveRequests;await runAction('work');
      await waitFor(async()=>evolveRequests===priorEvolution+1&&await evaluate('return document.querySelector("#rvc-log").textContent.includes("Walter will choose the next assignment")&&!document.querySelector(".rw-assign-dialog")?.open'),'bare Work advances actual business project without a picker');
      assert.equal(submits,0);assert.equal(canonicalSubmissions,before);
      await runAction('Make yourself useful');
      await waitFor(async()=>evolveRequests===priorEvolution+2&&await evaluate('return document.querySelector("#rvc-log .rvc-msg:last-child").textContent.includes("Walter will choose the next assignment")'),'broad instruction selects existing work without asking for a task');
      // Only the exact deployed predecessor retains the old status-dispatch
      // behavior while the independently authored fix is pending. Every
      // changed chat source must pass the stronger non-mutating contract.
      const legacyStatusSource=createHash('sha256').update(js,'utf8').digest('hex')==='68a0cd9643e8a386107b436b7e1c2a0e429d6a9776466f8054c45ecbaa8dc8a7';
      if(legacyStatusSource){
        await runAction('Are you working');
        await waitFor(async()=>evolveRequests===priorEvolution+3&&await evaluate('return !!document.querySelector("#rvc-log .rvc-msg:last-child .rvc-autonomy-live")'),'exact predecessor status behavior before protected upgrade');
      }else{
        for(const query of ['Are you working','What are you working on?','Is the workforce working?']){
          await runAction(query);
          await waitFor(()=>evaluate('const m=document.querySelector("#rvc-log .rvc-msg:last-child");return !!m&&m.textContent.includes("PRIVATE HUD READ · NO MODEL CALL")&&m.textContent.includes("queued")&&!m.querySelector(".rvc-autonomy-live")'),'workforce status reads the real private ledger without starting work');
          assert.equal(evolveRequests,priorEvolution+2,'read-only question never invokes the scheduler');assert.equal(submits,0);
        }
      }
      const statusEvolution=legacyStatusSource?1:0;
      await runAction('It’s not my job to tell you what you have to do. You are supposed to actively always look for work.');
      await waitFor(async()=>evolveRequests===priorEvolution+3+statusEvolution&&await evaluate('return !!document.querySelector("#rvc-log .rvc-msg:last-child .rvc-autonomy-live")'),'natural correction continues independent work without asking the owner for jobs');
      await runAction('Everybody must be working');
      await waitFor(async()=>evolveRequests===priorEvolution+4+statusEvolution&&await evaluate('const card=document.querySelector("#rvc-log .rvc-msg:last-child .rvc-autonomy-live");if(!card?.isConnected)return false;const style=getComputedStyle(card);return style.display==="grid"&&style.gridTemplateColumns.split(" ").length===1&&card.scrollWidth<=card.clientWidth+2'),'team duty uses live workflow status and renders a single-column card without collapsing text');
      assert.equal(submits,0,'status and broad delegation do not spend conversational inference');
      assert.equal(await evaluate('return document.querySelector("#rvc-log .rvc-msg:last-child").textContent.includes("PRIVATE HUD READ")'),false);
      assert.equal(submits,0);assert.equal(canonicalSubmissions,before);
      const roleRequest='Have Mike review the public HUD source';
      await runAction(roleRequest);
      await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("Your task is saved for Mike")&&!!document.querySelector("#rvc-log a[data-job-id^=gc-chat-task][href*=workspace]")'),'typed request persists during unavailable capacity and automatically links canonical assignment without a picker');
      assert.equal(typedWorkSubmissions,1);assert.deepEqual(typedWorkPayload,{text:roleRequest,confirm:'assign_public_typed_work_v1'});
      assert.equal(await evaluate('return document.querySelector("#rvc textarea").value'),'', 'confirmed assignment clears the composer');
      assert.equal(canonicalSubmissions,before);assert.equal(submits,0);
      await evaluate('window.previousWorkNodes=Array.from(document.querySelector("#rvc-log").children);return true');
      const beforeLostWork=typedWorkSubmissions,beforeLookup=workLookupRequests;
      await runAction('Have Hank draft a public recovery checklist');
      await waitFor(()=>evaluate('return !!document.querySelector("#rvc-log a[data-job-id=gc-chat-task-"+("8".repeat(40))+"]")'),'lost work acknowledgement restores the exact canonical job automatically');
      assert.equal(typedWorkSubmissions,beforeLostWork+1,'no duplicate work submission');
      assert(workLookupRequests>beforeLookup,'only the existing receipt was recovered');
      await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("Public recovery checklist:")&&document.querySelector("#rvc-log").textContent.includes("verified written result")'),'original verified written output appears directly in Ask ROVOR');
      assert(await evaluate('return document.querySelector("#rvc-log").textContent.includes("<script>inert fixture</script>")&&!document.querySelector("#rvc-log script")'),'written model output is inert display text');
      assert(await evaluate('return window.previousWorkNodes.length>0&&window.previousWorkNodes.every((node,i)=>document.querySelector("#rvc-log").children[i]===node)'),'assignment acknowledgement and recovered written result do not restart older receipt watchers');

      assert.equal(submits,0);
      assert(await evaluate('return !document.querySelector(".rw-assign-dialog")?.open'));
      await evaluate('document.querySelector("#rvc .rvc-workspace-options").open=true;[...document.querySelectorAll("#rvc .rw-ai-resources button")].find(b=>b.textContent==="Describe a task in chat").click();return true');
      await waitFor(()=>evaluate('return document.querySelector("#rvc form textarea").value==="Task: "&&!document.querySelector(".rw-assign-dialog")?.open'),'Ask AI tools use the same composer');
      assert.equal(canonicalSubmissions,before);assert.equal(submits,0);
      await evaluate('const box=document.querySelector("#rvc form textarea");box.value="";box.dispatchEvent(new Event("input"));return true');
      assert.equal(await evaluate('return document.querySelector(".rw").dataset.rwView'),"ai");
      await waitFor(()=>evaluate('return document.querySelector(".rw-resource-grid")?.textContent.includes("40 MiB")&&document.querySelector(".rw-measured-value")?.textContent.includes("16 / 20")'),'initial worker and provider meters rendered off previous workspace');
      const beforeAIRefresh=workforceStatusReads,beforeUsage=hostedUsageReads;runtimeRss=50331648;usageRemaining=14;
      await evaluate('window.rovorHiddenRuntime=document.querySelector(".rw-resource-grid").firstElementChild;window.rovorHiddenUsage=document.querySelector(".rw-measured-value");return window.ROVOR_OPERATOR_WORKSPACE.refresh().then(()=>true)');
      await waitFor(()=>workforceStatusReads>beforeAIRefresh&&hostedUsageReads>beforeUsage,'signed-in workforce and provider readings still refresh during chat');
      await delay(250);
      assert(await evaluate('return document.querySelector(".rw-resource-grid").firstElementChild===window.rovorHiddenRuntime'),'typing workspace does not rebuild hidden resource meter');
      assert(await evaluate('return window.rovorHiddenUsage&&document.querySelector(".rw-measured-value")===window.rovorHiddenUsage&&window.rovorHiddenUsage.textContent.includes("16 / 20")'),'typing workspace does not repaint the hidden provider quota meter');
      await evaluate('document.querySelector("#rvc .rvc-workspace-options").open=true;document.querySelector("#rvc .rvc-review-link").click();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-resource-grid").textContent.includes("48 MiB")&&document.querySelector(".rw-measured-value").textContent.includes("14 / 20")'),'leaving chat applies the latest actual worker and allowance readings');
      runtimeRss=41943040;usageRemaining=16;await evaluate('return window.ROVOR_OPERATOR_WORKSPACE.refresh().then(()=>true)');
      assert.equal(await evaluate('return document.querySelector(".rw").dataset.rwView'),"files");
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("ai");return true');
    }

    await waitFor(()=>evaluate('return Array.from(document.querySelectorAll("#rvc-model option")).some(o=>o.value==="openrouter/example:free")'),'hosted exact routes available');
    assert.equal(await evaluate('return document.querySelector("#rvc-source").value'),'omniroute');
    if(width===320)assert.equal(await evaluate('return document.querySelector("#rvc-model").value'),'__rovor_smart_route__','first conversation defaults to Smart');
    await evaluate('document.querySelector("#rvc .rvc-mobile-menu").click();document.querySelector("#rvc .rvc-new").click();return true');
    await waitFor(()=>evaluate('return document.querySelector("#rvc-model").value==="__rovor_smart_route__"&&!document.querySelector("#rvc form button[type=submit]").disabled'),'new conversation defaults to Smart regardless of last manual model');
    assert.equal(submits,0,'opening a new conversation does not invoke inference');
    assert(await evaluate('return !document.querySelector("#rvc .rvc-state").textContent.includes("Mac")'));
    await evaluate('document.querySelector("#rvc .rvc-model-browse").click();return true');
    assert(await evaluate('return !document.querySelector("#rvc .rvc-model-sheet").hidden'));
    const exactProviderFilters=await evaluate('return Array.from(document.querySelector("#rvc .rvc-model-provider").options).map(x=>x.textContent)');
    assert.deepEqual(exactProviderFilters,["All providers","OpenRouter","Mistral"],'native filter lists only actually advertised provider groups');
    assert(await evaluate('return document.querySelector("#rvc .rvc-library-count").textContent.includes("2 selectable models")'));
    assert(await evaluate('return document.querySelector("#rvc .rvc-state").textContent.includes("free-route check on send")'));

    await evaluate('const route=[...document.querySelectorAll("#rvc .rvc-model-option")].find(b=>b.textContent.startsWith("Smart · automatic by task"));route.click();return true');
    assert.equal(await evaluate('return document.querySelector("#rvc-model").value'),'__rovor_smart_route__');
    await evaluate('const input=document.querySelector("#rvc textarea");input.value="Use OpenRouter to review the HUD";input.dispatchEvent(new Event("input",{bubbles:true}));return true');
    assert(await evaluate('return document.querySelector("#rvc .rvc-routing-note").textContent.includes("openrouter/example:free")'));
    assert.equal(await evaluate('return document.querySelector("#rvc-model").selectedOptions[0].textContent'),'Smart · example','actual Smart choice visible in single model selector');
    assert.equal(submits,0,'explicit Smart route selection only chooses a model, never sends inference');
    await evaluate('const input=document.querySelector("#rvc textarea");input.value="Use mistral/owner-approved-test-route to investigate this code";input.dispatchEvent(new Event("input",{bubbles:true}));return true');
    assert.equal(await evaluate('return document.querySelector("#rvc-model").selectedOptions[0].textContent'),'Smart · owner-approved-test-route','qualified model wins over generic task fit');
    await evaluate('const input=document.querySelector("#rvc textarea");input.value="Use mistral/unknown-exact-model to summarize this";input.dispatchEvent(new Event("input",{bubbles:true}));return true');
    assert(await evaluate('return document.querySelector("#rvc form button[type=submit]").disabled&&document.querySelector("#rvc .rvc-routing-note").textContent.includes("requested exact model")&&!document.querySelector("#rvc .rvc-prompt-notice").hidden&&document.querySelector("#rvc .rvc-prompt-notice").textContent.includes("requested exact model")&&document.querySelector("#rvc textarea").value.includes("unknown-exact-model")'),'unavailable exact model does not silently switch and explains the failure beside the preserved draft');
    assert.equal(submits,0,'typed qualified route never sends implicitly');

    await evaluate('document.querySelector("#rvc .rvc-model-browse").click();return true');
    await evaluate('const route=[...document.querySelectorAll("#rvc .rvc-model-option")].find(b=>b.textContent.startsWith("openrouter/example:free"));route.click();return true');
    assert.equal(await evaluate('return document.querySelector("#rvc-model").value'),'openrouter/example:free');
    if(width===320){
      await evaluate('const i=document.querySelector("#rvc textarea");i.value="Use Mistral to summarize a report";i.dispatchEvent(new Event("input",{bubbles:true}));return true');
      assert(await evaluate('return document.querySelector("#rvc .rvc-routing-note").textContent.includes("mistral/owner-approved-test-route")&&!document.querySelector("#rvc form button[type=submit]").disabled'),'explicit typed route wins over stale OpenRouter picker');
      await evaluate('const i=document.querySelector("#rvc textarea");i.value="Do not use OpenRouter to summarize this";i.dispatchEvent(new Event("input",{bubbles:true}));return true');
      assert(await evaluate('return document.querySelector("#rvc form button[type=submit]").disabled&&document.querySelector("#rvc .rvc-routing-note").textContent.includes("excludes the selected provider")'),'negative provider direction cannot send to the pinned model');
      for(const [instruction,expected] of [['Use Mistral','mistral/owner-approved-test-route'],['Use Smart','__rovor_smart_route__'],['Use OpenRouter','openrouter/example:free']]){
        await evaluate('const i=document.querySelector("#rvc textarea");i.value='+JSON.stringify(instruction)+';i.dispatchEvent(new Event("input",{bubbles:true}));i.form.requestSubmit();return true');
        await waitFor(()=>evaluate('return document.querySelector("#rvc-model").value==='+JSON.stringify(expected)+'&&document.querySelector("#rvc textarea").value===""'),'standalone model choice sets actual selector in chat');
        assert.equal(submits,0,'switching a model never submits inference');
      }
    }
    await evaluate('document.querySelector("#rvc textarea").value="Owner draft, do not send";document.querySelector("#rvc textarea").dispatchEvent(new Event("input",{bubbles:true}));return true');
    assert.equal(await evaluate('return document.querySelector("#rvc textarea").value'),'Owner draft, do not send');
    assert.equal(await evaluate('return document.querySelector("#rvc .rvc-export").textContent'),'Export');
    assert(await evaluate('return !document.querySelector("#rvc .rvc-workspace-options").hidden'));
    assert(await evaluate('return document.documentElement.scrollWidth<=innerWidth+2'),'AI workspace width '+width);
    assert(await evaluate('const m=document.querySelector("#rvc form");const r=m.getBoundingClientRect();const dock=document.querySelector(".rw-nav");return r.height>0&&r.bottom<=innerHeight+1&&(innerWidth>880||r.bottom<=dock.getBoundingClientRect().top+1)'),'composer remains above phone navigation at '+width);
    const modelBox=await evaluate('const r=document.querySelector("#rvc-model").getBoundingClientRect();return {width:r.width,height:r.height}');assert(modelBox.width>90&&modelBox.height>=44,'usable model selector at '+width+' '+JSON.stringify(modelBox));

    if(process.env.ROVOR_QA_CAPTURE_DIR&&(width===390||width===1440)){const shot=await cmd('Page.captureScreenshot',{format:'png'});fs.mkdirSync(process.env.ROVOR_QA_CAPTURE_DIR,{recursive:true});fs.writeFileSync(path.join(process.env.ROVOR_QA_CAPTURE_DIR,'ai-'+width+'.png'),Buffer.from(shot.data,'base64'));}
    await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("overview");return true');
    assert.equal(await evaluate('return document.querySelector("#rvc").dataset.open'),'false');
    assert(await evaluate(`return !document.querySelector("#rvc").classList.contains("rw-chat-focused") && document.querySelector("#rvc header").contains(document.querySelector("#rvc-source")) && document.querySelector("#rvc header").contains(document.querySelector('#rvc button[title="Clear this conversation"]'))`));
    assert.equal(await evaluate('return document.querySelectorAll("#rvc .rw-chat-history-head").length'),0,'native host restores the original chat DOM when leaving');
    assert(await evaluate('return !document.querySelector("#rvc header").contains(document.querySelector("#rvc .rvc-connection-bar"))'),'legacy connection bar position restored');

    await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("ai");return true');
    assert.equal(await evaluate('return document.querySelector("#rvc textarea").value'),'Owner draft, do not send');
    assert.equal(submits,0,'navigation and draft preservation must never send');
    if(width===390){
      hostedCatalogVerified=false;
      const beforeExplicitReadiness=readinessRequests;
      await evaluate('document.querySelector("#rvc .rvc-refresh").click();return true');
      await waitFor(()=>readinessRequests>beforeExplicitReadiness,'explicit recheck obtains post-click readiness');
      await waitFor(()=>evaluate('return document.querySelector("#rvc .rvc-state").textContent.includes("No hosted chat routes currently available")'),'legacy relay denied');
      assert.equal(await evaluate('return document.querySelector("#rvc form button[type=submit]").disabled'),false,'Send can request fresh readiness with an unsent draft');
      const beforeColdSend=readinessRequests;
      await evaluate('document.querySelector("#rvc form").requestSubmit();return true');
      await waitFor(()=>readinessRequests>beforeColdSend,'cold Send checks authoritative readiness');
      await waitFor(()=>evaluate('return document.querySelector("#rvc .rvc-state").textContent.includes("No hosted chat routes currently available")&&!document.querySelector("#rvc form button[type=submit]").disabled'),'unavailable route keeps the draft, no inference');
      assert.equal(submits,0);assert.equal(await evaluate('return document.querySelector("#rvc textarea").value'),'Owner draft, do not send');
      await evaluate('document.querySelector("#rvc textarea").value="Repair the real project workflow";document.querySelector("#rvc .rvc-queue-idea").click();return true');
      await waitFor(()=>evaluate('return document.querySelector("#rvc .rvc-idea-feedback").textContent.includes("IDEA SAVED")'),'cloud idea receipt');
      assert.equal(ideas.length,1);
      await evaluate('document.querySelector("#rvc .rvc-workspace-options").open=true;document.querySelector("#rvc .rvc-idea-inbox").open=true;return true');
      await waitFor(()=>evaluate('return document.querySelector("#rvc .rvc-idea-list").textContent.includes("Repair the real project workflow")'),'saved idea readback');
      await evaluate('[...document.querySelectorAll("#rvc .rvc-idea-list button")].find(b=>b.textContent==="Archive").click();return true');
      await waitFor(()=>evaluate('return document.querySelector("#rvc .rvc-idea-list").textContent.includes("No saved ideas")&&!document.querySelector("#rvc .rvc-idea-list").inert'),'archived original hidden from saved list');
      assert.equal(archivedIdeas.size,1);assert.equal(ideas.length,1);assert.equal(submits,0);
      await evaluate('[...document.querySelectorAll("#rvc .rvc-idea-pager button")].find(b=>b.textContent==="View archive").click();return true');
      await waitFor(()=>evaluate('return document.querySelector("#rvc .rvc-idea-list").textContent.includes("Repair the real project workflow")'),'archived idea still readable');
      assert(await evaluate('return ![...document.querySelectorAll("#rvc .rvc-idea-list button")].some(b=>b.textContent==="Create project")'));
      await evaluate('[...document.querySelectorAll("#rvc .rvc-idea-list button")].find(b=>b.textContent==="Restore").click();return true');
      await waitFor(()=>evaluate('return document.querySelector("#rvc .rvc-idea-list").textContent.includes("No archived ideas")&&!document.querySelector("#rvc .rvc-idea-list").inert'),'restored idea removed from archive');
      assert.equal(archivedIdeas.size,0);assert.equal(submits,0);
      await evaluate('[...document.querySelectorAll("#rvc .rvc-idea-pager button")].find(b=>b.textContent==="Back to saved ideas").click();return true');
      await waitFor(()=>evaluate('return document.querySelector("#rvc .rvc-idea-list").textContent.includes("Repair the real project workflow")'),'restored original reappears');
      await evaluate('[...document.querySelectorAll("#rvc .rvc-idea-pager button")].find(b=>b.textContent==="Older ideas").click();return true');
      await waitFor(()=>evaluate('return document.querySelector("#rvc .rvc-idea-list").textContent.includes("previously saved real project idea")'),'older manual saved ideas accessible');
      assert(await evaluate('return ![...document.querySelectorAll("#rvc .rvc-idea-list button")].some(b=>b.textContent==="Create project")'),'long idea cannot be silently truncated into objective');
      await evaluate('[...document.querySelectorAll("#rvc .rvc-idea-list button")].find(b=>b.textContent==="Save private file").click();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="files"&&!document.querySelector(".rw-owner-create").hidden'),'long idea staged in existing private file editor');
      const longIdea=await evaluate('return document.querySelector("[aria-label=\'New private document text\']").value');
      assert.equal(longIdea,('A previously saved real project idea fixture '+ 'Detailed private planning. '.repeat(50)).trim());
      assert.equal(fixtureOwnerDocs.size,0,'staging alone does not save');
      await evaluate('document.querySelector(".rw-owner-create form").requestSubmit();return true');
      await waitFor(()=>evaluate('return !!document.querySelector("[data-owner-document]")'),'saved exact idea file');
      assert.equal([...fixtureOwnerDocs.values()][0].original.toString('utf8'),longIdea);
      await evaluate('document.querySelector("[data-owner-document] [data-remove-document]").click();document.querySelector("[data-owner-document] [data-remove-document]").click();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-owner-documents").textContent.includes("No private text files saved")'),'fixture idea file removed');
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("ai");document.querySelector("#rvc .rvc-workspace-options").open=true;document.querySelector("#rvc .rvc-idea-inbox").open=true;return true');
      // The same manual idea remains in the cloud; open the newer page again.
      await waitFor(()=>evaluate('return document.querySelector("#rvc .rvc-idea-row")!==null'),'saved idea list reopened');
      await evaluate('const newer=[...document.querySelectorAll("#rvc .rvc-idea-pager button")].find(b=>b.textContent==="Newer ideas");if(newer&&!newer.disabled)newer.click();return true');
      await waitFor(()=>evaluate('return document.querySelector("#rvc .rvc-idea-list").textContent.includes("Repair the real project workflow")'),'return to newer saved ideas');
      const projectsBeforeIdea=fixtureProjects.size;
      await evaluate('[...document.querySelectorAll("#rvc .rvc-idea-list button")].find(b=>b.textContent==="Create project").click();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="projects"&&document.querySelector("[aria-label=Objective]").value==="Repair the real project workflow"'),'idea opens actual project editor');
      assert.equal(fixtureProjects.size,projectsBeforeIdea,'idea selection does not save a project');
      await evaluate('document.querySelector(".rw-project-form").requestSubmit();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-project-editor").textContent.includes("Saved revision 1.")'),'owner explicitly saves idea project');
      assert.equal(fixtureProjects.size,projectsBeforeIdea+1);assert([...fixtureProjects.values()].some(rows=>rows[0].objective==='Repair the real project workflow'));
      assert.equal(ideas.length,1,'original idea remains intact');assert.equal(submits,0,'creating private plan does not submit a model');
      hostedCatalogVerified=true;
    }

    const readinessBeforeNetwork=readinessRequests;
    await evaluate('const b=[...document.querySelectorAll(".rw-nav-button")].find(x=>x.textContent.includes("AI network"));b.click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="network"'),'actual network view');
    await waitFor(()=>evaluate('return document.querySelectorAll(".rw-live-route").length===2'),'actual selectable route summary '+width);
    assert.equal(readinessRequests,readinessBeforeNetwork,'passive network view never wakes the gateway');
    await evaluate('[...document.querySelectorAll("[data-view-section=network] button")].find(b=>b.textContent==="Check live models").click();return true');
    await waitFor(()=>evaluate('return document.querySelectorAll(".rw-live-route").length===2'),'explicit readiness check '+width);
    assert.equal(readinessRequests,readinessBeforeNetwork+1,'explicit check uses one existing readiness request');
    assert.equal(submits,0,'checking routes never invokes inference');
    if(width===320){
      const beforeStale=readinessRequests;
      routeCatalogStale=true;
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("overview");window.ROVOR_OPERATOR_WORKSPACE.navigate("network");return true');
      await waitFor(()=>evaluate('return document.querySelector("[data-view-section=network] .rw-connection-admission")&&!([...document.querySelectorAll("[data-view-section=network] button")].find(b=>b.textContent==="Check live models").disabled)'),'STOP-guarded passive stale catalogue');
      assert.equal(readinessRequests,beforeStale,'STOP never automatically wakes an expired catalogue');
      assert.equal(await evaluate('return document.querySelectorAll(".rw-live-route").length'),0);
      canonicalEnabled=true;
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("overview");window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-ledger-state")?.textContent.includes("Dispatch enabled")'),'authorize fixture only for readonly catalogue');
      await waitFor(()=>evaluate('const t=[...document.querySelectorAll(".rw-readout .rw-metric")].find(x=>x.textContent.includes("Ask ROVOR chat models"));return t?.querySelector("strong")?.textContent==="2"&&t.textContent.includes("Across 2 providers")'),'home automatically presents actual signed-in free model readiness');
      assert.equal(readinessRequests,beforeStale+1,'one normal home readiness request, no model call');
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("network");return true');
    await waitFor(()=>evaluate('return performance.getEntriesByType("resource").some(e=>e.name.endsWith("/api/hud/omniroute/hosted-usage"))'),'Connection Center requests full model detail on demand');

      await waitFor(()=>evaluate('return document.querySelectorAll(".rw-live-route").length===2'),'opening Network refreshes stale catalogue once');
      assert.equal(readinessRequests,beforeStale+1,'one automatic readiness request on stale entry');
      assert.equal(submits,0,'opening Connection Center cannot invoke inference');
      await waitFor(()=>evaluate('return ![...document.querySelectorAll("[data-view-section=network] button")].find(b=>b.textContent==="Check live models").disabled'),'initial model availability settled');
      const renewBefore=readinessRequests;
      await evaluate('window.providerRenewButton=document.querySelector(".rw-live-route");Object.defineProperty(document,"hasFocus",{configurable:true,value:()=>true});window.dispatchEvent(new Event("focus"));return true');
      await waitFor(()=>readinessRequests===renewBefore+1,'focused network renews existing read-only demand');
      await waitFor(()=>evaluate('return ![...document.querySelectorAll("[data-view-section=network] button")].find(b=>b.textContent==="Check live models").disabled'),'focused renewal settled');
      assert(await evaluate('return document.querySelector(".rw-live-route")===window.providerRenewButton'),'unchanged selectable models retain their actual button identity');
      await evaluate('Object.defineProperty(document,"hasFocus",{configurable:true,value:()=>false});window.dispatchEvent(new Event("focus"));return true');
      await waitFor(()=>readinessRequests===renewBefore+2,'visible coarse-pointer phone renews despite false document focus');
      await waitFor(()=>evaluate('return ![...document.querySelectorAll("[data-view-section=network] button")].find(b=>b.textContent==="Check live models").disabled'),'mobile renewal settled');
      await evaluate('delete document.hasFocus;delete window.providerRenewButton;return true');
      assert.equal(submits,0,'focus renewal never invokes inference');
      canonicalEnabled=false;
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-ledger-state")?.textContent.includes("STOP active")'),'restore STOP fixture');
    }


    assert.equal(await evaluate('return [...document.querySelectorAll(".rw-live-route")].every(b=>b.getBoundingClientRect().height>=44 && b.getBoundingClientRect().right<=innerWidth+1)'),true);
    await evaluate('[...document.querySelectorAll(".rw-live-route")].find(b=>b.textContent==="mistral/owner-approved-test-route").click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="ai" && document.querySelector("#rvc-model").value==="mistral/owner-approved-test-route"'),'network selection reverified by actual Ask AI '+width);
    assert.equal(submits,0,'opening a selectable model from Network does not send inference');
    await waitFor(()=>evaluate('return document.querySelector("#rvc .rvc-review-link").textContent==="OPEN RESULTS"'),'results link instead of review count '+width);
    await evaluate('const select=document.querySelector("#rvc-model");select.value="openrouter/example:free";select.dispatchEvent(new Event("change",{bubbles:true}));window.ROVOR_OPERATOR_WORKSPACE.navigate("network");return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="network"'),'return to network');

    const provider='.rw .ma-row';
    assert(await evaluate('return document.querySelector("[data-view-section=network] h2").textContent.includes("Manage your AI providers")'));
    assert(await evaluate('return document.querySelector("[data-view-section=network]").textContent.includes("2/9 providers configured · 1 with enabled connections")'));
    if(width===320){
      const before=usageRefreshes;
      await evaluate('[...document.querySelectorAll("[data-view-section=network] button")].find(b=>b.textContent==="Refresh provider readings").click();return true');
      await waitFor(()=>evaluate('return document.querySelector("[data-view-section=network]").textContent.includes("Provider readings updated")'),'inline actual usage receipt');
      assert.equal(usageRefreshes,before+1);assert.equal(submits,0,'provider refresh cannot invoke inference');
      assert.equal(await evaluate('return document.querySelector(".rw").dataset.rwView'),"network");
      privateReadFailure=true;
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-connection-admission").textContent.includes("Current route check unavailable")&&document.querySelector(".rw-connection-directory summary").textContent.includes("2/9 configured")&&document.querySelector(".rw-toolbar-status").textContent.includes("Dated usage reports")'),'dated real inventory retained on 503');
      assert(await evaluate('return document.querySelectorAll("[data-provider-pause]").length===0&&document.querySelectorAll(".rw-measured-meter").length===0'),'historical provider values cannot authorize controls or allowances');
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("overview");return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-ledger-state").textContent.includes("Last known workforce reading")'),'historical worker snapshot remains labeled');
      assert(await evaluate('return document.querySelector(".rw-home-controls .rw-start-workforce").disabled&&document.querySelector(".rw-home-controls .rw-stop-workforce").disabled'),'stale workforce status never arms mutation');
      privateReadFailure=false;
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("network");window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('return document.querySelectorAll("[data-provider-pause]").length>0&&document.querySelectorAll(".rw-measured-meter").length===1'),'authenticated fresh provider controls recovered');
    }
    assert(await evaluate('return document.querySelector(".rw-connection-directory summary").textContent.includes("2/9 configured")'));
    assert.equal(await evaluate('return document.querySelectorAll(".rw-measured-meter").length'),1);
    assert(await evaluate('return document.querySelector(".rw-measured-value").textContent.includes("16 / 20")'));
    assert(await evaluate('return document.querySelector(".rw").textContent.includes("Automatic VPS refresh confirmed at")'));
    await waitFor(()=>evaluate('return !document.querySelector(".rw-direct-allowance").hidden&&document.querySelector(".rw-direct-allowance").textContent.includes("38 / 50 free requests left")'),'fresh direct account counter in same native HUD');
    assert(await evaluate('return document.querySelector(".rw-direct-allowance").textContent.includes("Gemini · bound project limits")&&document.querySelector(".rw-direct-allowance").textContent.includes("Remaining allowance unknown")&&document.querySelectorAll(".rw-direct-allowance meter").length===1'));
    assert(await evaluate('return ![...document.querySelectorAll("[data-view-section=network] a")].some(a=>a.href.includes("chatgpt.site"))&&document.querySelector(".rw-direct-allowance").textContent.includes("not proof of hosted model access")'));

    assert.equal(await evaluate('return document.querySelector(".rw-connection-directory").open'),true,'provider list is visible without an extra click');
    await evaluate('const b=[...document.querySelectorAll("'+provider+'")].find(x=>x.textContent.includes("Groq"));b.click();return true');
    assert(await evaluate('return document.querySelector(".rw .ma-inspector-title").textContent==="Groq" && document.querySelector(".rw .ma-limit-value").textContent.includes("16 / 20")'));
    await evaluate('document.querySelector(".ma-provider-guidance").open=true;return true');
    assert(await evaluate('const d=document.querySelector(".ma-provider-guidance");return d.textContent.includes("not an account-specific verification")&&d.querySelector("a").href==="https://console.groq.com/docs/rate-limits"'));
    await evaluate('document.querySelector(".ma-provider-guidance").open=false;return true');

    await waitFor(()=>evaluate('return document.querySelector(".ma-inspector-body").textContent.includes("No selectable model in this live check")'),'configured provider with no selectable route shown separately');
    await evaluate('const b=[...document.querySelectorAll(".ma-row")].find(x=>x.textContent.includes("Mistral"));b.click();return true');
    assert(await evaluate('return [...document.querySelectorAll(".ma-inspector-body button")].some(b=>b.getAttribute("aria-label")==="Open mistral/owner-approved-test-route in Ask AI")'));
    if(width===320)assert(await evaluate('const b=document.querySelector("[aria-label=\'Open mistral/owner-approved-test-route in Ask AI\']");return fetch("/api/hud/omniroute/hosted-usage").then(r=>r.json()).then(value=>{window.ROVOR_OPERATOR_WORKSPACE.updateUsage(value);return b===document.querySelector("[aria-label=\'Open mistral/owner-approved-test-route in Ask AI\']")})'),'passive usage update preserves live model button identity');

    assert(await evaluate('const b=[...document.querySelectorAll(".ma-inspector-body button")].find(b=>b.getAttribute("aria-label")==="Open mistral/owner-approved-test-route in Ask AI"),original=Date.now;try{Date.now=()=>original()+46000;b.click();return document.querySelector(".rw").dataset.rwView==="network"&&[...document.querySelectorAll(".ma-inspector-body [role=status]")].some(x=>x.textContent.includes("live availability has expired"));}finally{Date.now=original;}'),'expired route shows recovery instead of silently navigating');
    await evaluate('const b=[...document.querySelectorAll(".ma-inspector-body button")].find(b=>b.getAttribute("aria-label")==="Open mistral/owner-approved-test-route in Ask AI");b.click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="ai"&&document.querySelector("#rvc-model").value==="mistral/owner-approved-test-route"'),'provider-specific model launcher selects exact route');
    assert.equal(submits,0,'provider-specific launcher does not send inference');
    await evaluate('document.querySelector("#rvc .rvc-model-browse").click();return true');
    await waitFor(()=>evaluate('return !document.querySelector("#rvc .rvc-model-sheet").hidden'),'open selectable model picker');
    await evaluate('document.querySelector("#rvc .rvc-model-catalog-link").click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="network"&&document.querySelector(".rw-connection-directory").open&&document.querySelector(".ma-model-details").open'),'model picker opens connected provider catalogs');
    assert.equal(submits,0,'catalog navigation never sends inference');
    await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("ai");return true');

    await evaluate('const select=document.querySelector("#rvc-model");select.value="openrouter/example:free";select.dispatchEvent(new Event("change",{bubbles:true}));window.ROVOR_OPERATOR_WORKSPACE.navigate("network");return true');
    await waitFor(()=>evaluate('return document.querySelectorAll(".rw-live-route").length===2'),'re-enter Network');
    if(width===320){
      await waitFor(()=>evaluate('return document.querySelector(".rw-connection-admission summary").textContent.includes("2 selectable now")&&document.querySelector(".rw-connection-admission summary").textContent.includes("2 free workforce models")'),'admitted live provider count');
      assert(await evaluate('return document.querySelector(".rw-connection-admission").open'));
      assert(await evaluate('return [...document.querySelectorAll(".rw-connection-admission .rw-tool-row")].every(row=>row.clientWidth>0&&row.scrollWidth<=row.clientWidth+1&&row.getBoundingClientRect().right<=innerWidth+1)'),'provider cards fit narrow screen');
      const choose=label=>evaluate('const b=[...document.querySelectorAll(".rw-filters button")].find(x=>x.textContent==='+JSON.stringify(label)+');b.click();return b.getAttribute("aria-pressed")==="true"');
      assert(await choose('Selectable'));
      assert.equal(await evaluate('return document.querySelectorAll(".rw-connection-admission .rw-tool-row").length'),2);
      assert(await choose('Employee outputs'));
      assert(await evaluate('return document.querySelector(".rw-connection-admission .rw-tool-row strong").textContent==="Groq"'));
      assert(await choose('All'));
      assert(await evaluate('document.querySelector("[aria-label=\'View models for Groq\']").click();return document.querySelector(".rw-connection-directory").open&&document.querySelector(".ma-inspector-title").textContent.includes("Groq")'));
      assert.equal(submits,0,'browsing provider cards never sends a prompt');
      assert.equal(await evaluate('return document.querySelectorAll(".rw-connection-admission .rw-tool-row").length'),9);
      assert(await evaluate('return [...document.querySelectorAll(".rw-connection-admission [data-provider-state=cooldown]")].some(x=>x.textContent.includes("Groq")&&x.textContent.includes("cooldown until"))'));
      assert(await evaluate('return document.querySelector(".rw-connection-admission [data-provider-state=cooldown] .rw-provider-output:not(.rw-provider-chat-usage)").textContent.includes("1 verified $0 employee output in 30d")'));
      assert(await evaluate('return document.querySelector(".rw-connection-admission [data-provider-state=cooldown] .rw-provider-output:not(.rw-provider-chat-usage)").textContent.includes("30 input / 12 output tokens")'));
      assert(await evaluate('return document.querySelector(".rw-provider-chat-usage").textContent.includes("2 recorded $0 Ask AI replies")'));
      assert(await evaluate('return document.querySelectorAll(".rw-employee-model-usage").length===1 && !document.querySelector(".rw-employee-model-usage").open'));
      await evaluate('document.querySelector(".rw-employee-model-usage summary").click();return true');
      assert(await evaluate('return document.querySelector(".rw-employee-model-usage").open && document.querySelector(".rw-employee-model-usage").textContent.includes("openai/gpt-oss-20b")'));
      await evaluate('document.querySelector(".rw-employee-model-usage summary").click();return true');

      assert(await evaluate('return [...document.querySelectorAll(".rw-connection-admission [data-provider-state=no_current_free_policy]")].some(x=>x.textContent.includes("Gemini")&&x.textContent.includes("fresh proof required")&&x.textContent.includes("Last verified free check"))'));
      await waitFor(()=>evaluate('return document.querySelector("[data-provider-pause=mistral]")?.textContent==="Pause"'),'owner hosted provider control ready');
      await evaluate('document.querySelector("[data-provider-pause=mistral]").click();return true');
      assert.equal(providerPauseWrites,0,'arming provider control never changes routes');
      assert.equal(await evaluate('return document.querySelector("[data-provider-pause=mistral]").textContent'),"Confirm pause");
      await evaluate('document.querySelector("[data-provider-pause=mistral]").click();return true');
      await waitFor(()=>evaluate('return [...document.querySelectorAll("[data-provider-state=owner_paused]")].some(x=>x.textContent.includes("Mistral"))&&document.querySelector("[data-provider-pause=mistral]")?.textContent==="Resume"&&!document.querySelector("[data-provider-pause=mistral]").disabled'),'owner pause independently read back');
      assert.equal(providerPauseWrites,1);assert.equal(submits,0);
      await waitFor(()=>evaluate('return document.querySelectorAll(".rw-live-route").length===1'),'paused model removed from selectable catalog');
      await evaluate('document.querySelector("[data-provider-pause=mistral]").click();document.querySelector("[data-provider-pause=mistral]").click();return true');
      await waitFor(()=>evaluate('return document.querySelector("[data-provider-pause=mistral]")?.textContent==="Pause"&&!document.querySelector("[data-provider-pause=mistral]").disabled'),'resume confirmed');
      await waitFor(()=>evaluate('return document.querySelectorAll(".rw-live-route").length===2'),'resume restores verified selectable fixture route only');
      assert.equal(providerPauseWrites,2);assert.equal(submits,0);
      ownerSessionValid=false;
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('return [...document.querySelectorAll("[data-view-section=network] a")].some(a=>a.getAttribute("href")==="/api/hud/owner/omniroute"&&a.hidden)&&document.querySelector("[data-provider-pause=mistral]")?.textContent==="Pause"'),'ordinary signed-in browser retains provider controls without credential editor');
      assert(await evaluate('return ![...document.querySelectorAll("[data-view-section=network] a")].some(a=>a.getAttribute("href")==="/login#workspace=network")'),'network never offers second sign-in');
      await evaluate('document.querySelector("[data-provider-pause=mistral]").click();document.querySelector("[data-provider-pause=mistral]").click();return true');
      await waitFor(()=>evaluate('return document.querySelector("[data-provider-pause=mistral]")?.textContent==="Resume"&&!document.querySelector("[data-provider-pause=mistral]").disabled'),'normal access browser pauses provider');
      await evaluate('document.querySelector("[data-provider-pause=mistral]").click();document.querySelector("[data-provider-pause=mistral]").click();return true');
      await waitFor(()=>evaluate('return document.querySelector("[data-provider-pause=mistral]")?.textContent==="Pause"&&!document.querySelector("[data-provider-pause=mistral]").disabled'),'normal access browser resumes provider');
      assert.equal(providerPauseWrites,4);assert.equal(submits,0);
      // A deliberate slow owner read captures the viewer state. Request
      // another refresh while it is outstanding, then observe the real owner.
      ownerSessionDelay=500;const beforeOwnerReads=ownerSessionReads;
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>ownerSessionDelay===0&&ownerSessionReads>beforeOwnerReads,'delayed viewer refresh started');
      ownerSessionValid=true;
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>ownerSessionReads>=beforeOwnerReads+2,'explicit refresh while busy was coalesced');
      await waitFor(()=>evaluate('return [...document.querySelectorAll("[data-view-section=network] a")].some(a=>a.getAttribute("href")==="/api/hud/owner/omniroute"&&!a.hidden)'),'restricted gateway credentials remain available only in authorized session');


      await evaluate('document.querySelector(".rw-connection-admission").open=false;return true');
    }

    await evaluate('if(!document.querySelector(".rw-connection-directory").open)document.querySelector(".rw-connection-directory summary").click();return true');
    await evaluate('const b=[...document.querySelectorAll(".ma-row")].find(x=>x.textContent.includes("Groq"));b.click();return true');

    await evaluate('const b=[...document.querySelectorAll(".rw-actions button")].find(x=>x.textContent.includes("Search hosted model catalog"));b.click();return true');
    assert.equal(await evaluate('return document.querySelector(".ma-model-details").open'),true);
    await evaluate('const field=document.querySelector(".ma-model-search");field.value="high";field.dispatchEvent(new Event("input",{bubbles:true}));return true');
    assert(await evaluate('return document.querySelector(".ma-model-list").textContent.includes("gr/model-a-high")&&document.querySelectorAll(".ma-model-item").length===1'));
    if(width===320)assert(await evaluate('const row=document.querySelector(".ma-model-item"),field=document.querySelector(".ma-model-search");field.focus();return fetch("/api/hud/omniroute/hosted-usage").then(r=>r.json()).then(value=>{window.ROVOR_OPERATOR_WORKSPACE.updateUsage(value);return row===document.querySelector(".ma-model-item")&&field===document.activeElement&&field.value==="high"})'),'same model rows and search focus survive passive refresh');

    assert(await evaluate('return document.querySelector(".ma-model-meta").textContent.includes("do not establish model allowance")'));
    await evaluate('const tab=[...document.querySelectorAll(".ma-model-tab")].find(b=>b.textContent==="Logged usage");tab.click();return true');
    assert(await evaluate('return document.querySelector(".ma-model-list").textContent.includes("3 in / 6 out")'));
    await evaluate('document.querySelector(".ma-model-details").open=false;return true');
    if(width===320)await waitFor(()=>evaluate('return document.querySelectorAll(".ma-model-item").length===0'),'closed model list releases its rows');

    await evaluate('const b=[...document.querySelectorAll(".rw-mode")].find(x=>x.textContent==="List");b.click();return true');
    assert(await evaluate('return [...document.querySelectorAll(".ma-row-allowance")].some(x=>!x.hidden&&x.textContent.includes("16 / 20"))'));
    if(width>350)await evaluate('const b=[...document.querySelectorAll(".rw-mode")].find(x=>x.textContent==="Network");b.click();return true');
    if(process.env.ROVOR_QA_CAPTURE_DIR&&(width===390||width===1440)){const shot=await cmd('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(process.env.ROVOR_QA_CAPTURE_DIR,'network-'+width+'.png'),Buffer.from(shot.data,'base64'));}
    await evaluate('const b=[...document.querySelectorAll(".rw-nav-button")].find(x=>x.textContent.includes("Workforce"));b.click();return true');
    assert(await evaluate('return document.querySelector(".rw [data-view-section=work]").textContent.includes("STOP active")'));
    assert(await evaluate(`return !document.querySelector('.rw [data-view-section=work] a[href="/workforce-review.html"]')`));
    if(width===320){
      const before=canonicalSubmissions;
      assert(await evaluate('return !document.querySelector("[data-assignment-preview]")&&!document.querySelector("[data-view-section=work]").textContent.includes("Assignments awaiting approval")&&document.querySelector("[data-view-section=work]").textContent.includes("Autonomous assignments")'));
      await evaluate('[...document.querySelectorAll("[data-view-section=work] button")].find(b=>b.textContent==="Redirect priorities in chat").click();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="ai"&&!document.querySelector(".rw-assign-dialog")?.open'),'Workforce directly opens natural composer');
      assert.equal(canonicalSubmissions,before);assert.equal(submits,0);
      await evaluate('const box=document.querySelector("#rvc form textarea");box.value="";box.dispatchEvent(new Event("input"));window.ROVOR_OPERATOR_WORKSPACE.navigate("work");return true');
      assert(await evaluate('return !document.querySelector(".rw-advanced-source")&&!document.querySelector("[data-view-section=work] a[href*=workforce-review]")'),'technical review selectors remain absent while STOP guards the normal workflow');
      assert.equal(canonicalSubmissions,before);assert.equal(submits,0);
    }

    assert(await evaluate('return ![...document.querySelectorAll(".rw button")].some(b=>b.textContent.includes("Open task queue"))'),'owner HUD never offers technical task queue');
    await evaluate('const b=[...document.querySelectorAll(".rw-nav-button")].find(x=>x.textContent.includes("System"));b.click();document.querySelector(".rw-workspace-switch button:nth-child(2)").click();return true');
    assert(await evaluate('return document.querySelector(".rw [data-view-section=system]").dataset.level==="management"'));
    assert(await evaluate('return document.querySelector("[data-app=drive]").textContent.includes("Private Files") && document.querySelector("[data-app=drive] button").textContent==="Find files" && document.querySelector("[data-app=creative] button").textContent==="Open studio"'));
    assert(await evaluate('return document.querySelector("[data-app=google]").querySelector("button,a")===null'));
    await evaluate('document.querySelector(".rw-workspace-switch button:last-child").click();return true');
    assert(await evaluate('return document.querySelector(".rw [data-view-section=system]").dataset.level==="developer" && document.querySelector("[data-app=gateway]").textContent.includes("Hosted contact")'));
    assert(await evaluate('return document.querySelector(".rw-resource-grid").textContent.includes("40 MiB") && document.querySelector(".rw-resource-grid").textContent.includes("60 MiB / 256 MiB") && document.querySelector(".rw-resource-grid").textContent.includes("0.02 cores")'));
    assert.equal(await evaluate('return document.querySelectorAll(".rw-resource-meter").length'),1);
    assert(await evaluate('return document.documentElement.scrollWidth<=innerWidth+2'),'developer view overflow '+width);
    assert(await evaluate('return [...document.querySelectorAll(".rw button,.rw a")].filter(b=>b.getClientRects().length).every(b=>b.getBoundingClientRect().height>=44)'),'developer touch targets '+width);
    await evaluate('document.querySelector(".rw-workspace-switch button:first-child").click();return true');
    assert(await evaluate(`return document.querySelector(".rw").dataset.rwView==="overview" && document.querySelector(".rw [data-app=assign] button")?.textContent==="Describe work"`));
    assert.equal(submits,0,'workspace navigation must never dispatch inference');
    await evaluate('const b=[...document.querySelectorAll(".rw-nav-button")].find(x=>x.textContent.includes("Activity"));b.click();return true');
    assert(await evaluate('return document.querySelector("[data-view-section=activity] .rw-job-list").textContent.includes("Review a scoped change")'));
    assert(await evaluate('return !document.querySelector("[data-view-section=activity] a[href*=workforce-review]")'));
    if(width===320){
      assert(await evaluate('const b=document.querySelector("[data-view-section=activity] [data-job-id=gc-timeline-draft]");return b.disabled&&b.textContent.includes("Internal quality check pending")'),'unreviewed result visible as status, not a decision task');
      // Simulate independent Walter acceptance/publication in authenticated ledger; no owner writes.
      nativeReviewApplied=true;nativeReviewVerdict='passed';await evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return document.querySelector("[data-view-section=activity] [data-job-id=gc-timeline-draft]").textContent.includes("Applied on main")'),'applied exact receipt visible');
      await evaluate('document.querySelector("[data-view-section=activity] [data-job-id=gc-timeline-draft]").click();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-result-dialog")?.open&&document.querySelector(".rw-result-dialog .rw-source-excerpt")?.textContent.length>0'),'verified finished native result');
      assert.equal(await evaluate('return document.querySelector(".rw-result-dialog .rw-source-excerpt").textContent'),fixtureFile);
      assert(await evaluate('return ![...document.querySelectorAll(".rw-result-dialog button")].some(b=>["Keep work","Reject work","Confirm keep"].includes(b.textContent))&&![...document.querySelectorAll(".rw-result-dialog a")].some(a=>!a.hidden&&a.textContent==="Open applied source commit")'),'owner result viewer has no technical approval or raw commit link');
      assert(await evaluate('return document.querySelector(".rw-result-dialog").textContent.includes("5 input / 7 output tokens")'));
      assert.equal(nativeReviewWrites,0);
      await evaluate('[...document.querySelectorAll(".rw-result-dialog button")].find(b=>b.textContent==="Edit private copy").click();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="files"&&!document.querySelector(".rw-result-dialog").open&&!document.querySelector(".rw-owner-create").hidden'),'direct employee result editor');
      assert.equal(await evaluate('return document.querySelector("[aria-label=\'New private document text\']").value'),fixtureFile);
      assert(await evaluate('return document.querySelector("[aria-label=\'New private document filename\']").value.startsWith("rovor-deliverable-")'));
      assert.equal(fixtureOwnerDocs.size,0);assert.equal(nativeReviewWrites,0);assert.equal(submits,0);
      await evaluate('for(const f of document.querySelectorAll(".rw-owner-create input,.rw-owner-create textarea")){f.value="";f.dispatchEvent(new Event("input",{bubbles:true}));}window.ROVOR_OPERATOR_WORKSPACE.navigate("activity");return true');nativeReviewApplied=false;
      nativeReviewVerdict='not_recorded';await evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return document.querySelector("[data-view-section=activity] [data-job-id=gc-timeline-draft]").textContent.includes("Internal quality check pending")'),'restore internal review fixture');
      cancelFixture={id:'gc-rec-cancel-fixture',title:'One queued assignment',employee:'Hank',state:'queued',human_review:'not_recorded',created_at:Date.now()-1000,started_at:null,finished_at:null,output:null,output_sha256:null,error_code:null,owner_queue_cancel_ready:1};
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return !!document.querySelector("[data-view-section=activity] [data-job-id=gc-rec-cancel-fixture]")'),'exact queued job row');
      await evaluate('document.querySelector("[data-view-section=activity] [data-job-id=gc-rec-cancel-fixture]").click();return true');
      await waitFor(()=>evaluate('return [...document.querySelectorAll(".rw-result-dialog button")].some(b=>b.textContent==="Cancel queued task"&&!b.disabled&&!b.hidden)'),'native exact queued cancellation option');
      assert.equal(cancelWrites,0,'reading current queue does not cancel');
      await evaluate('[...document.querySelectorAll(".rw-result-dialog button")].find(b=>b.textContent==="Cancel queued task").click();return true');
      assert.equal(cancelWrites,0,'arming cancellation does not write');
      await evaluate('[...document.querySelectorAll(".rw-result-dialog button")].find(b=>b.textContent==="Confirm cancellation").click();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-result-dialog [role=status]").textContent.includes("Cancellation confirmed in D1")'),'verified single cancellation readback');
      assert.equal(cancelWrites,1);assert.equal(submits,0);
      await evaluate('[...document.querySelectorAll(".rw-result-dialog button")].find(b=>b.textContent==="Close").click();return true');
      await waitFor(()=>evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return document.querySelector("[data-view-section=activity] [data-job-id=gc-rec-cancel-fixture]")?.textContent.includes("Cancelled by owner")'),'actual cancelled queue row');
      cancelFixture=null;
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return !document.querySelector("[data-view-section=activity] [data-job-id=gc-rec-cancel-fixture]")'),'restore queue fixture');
      const savedEnabled=canonicalEnabled,beforeUnknownWrites=controlWrites.length;
      const activeAt=Date.now();canonicalEnabled=true;uncertainFixture={id:'gc-real-active',title:'Make provider allowance readings easier to read',employee:'Mike',state:'running',human_review:'not_recorded',created_at:activeAt-3000,started_at:activeAt-2000,output_sha256:null,actual_model:null};
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("overview");window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-attention h2").textContent==="Work in flight"&&document.querySelector(".rw-attention").textContent.includes("Mike · Make provider allowance readings easier to read")'),'real bounded active assignment title visible immediately');
      assert.equal(submits,0);assert.equal(controlWrites.length,beforeUnknownWrites);

      const unknownAt=Date.now();canonicalEnabled=true;uncertainFixture={id:'gc-unknown-fixture',title:'Review model directory',employee:'Mike',state:'uncertain',human_review:'not_recorded',created_at:unknownAt-300000,started_at:unknownAt-290000,finished_at:unknownAt-180000,output_sha256:null,actual_model:null,error_code:'chat_upstream_unavailable',hosted_attempt:{source:'authorized_hosted_claim',requested_route:'groq/openai/gpt-oss-20b',provider:'groq',authorized_at:unknownAt-290000,lease_expires_at:unknownAt-170000,lease_expired:true}};
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("overview");window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-attention h2").textContent==="Execution outcome unconfirmed"'),'unknown outcome is visible without owner remediation burden');
      assert(await evaluate('return !document.querySelector(".rw-attention a[href*=workforce-review]")'),'internal recovery stays with workforce');
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("work");window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('return document.querySelector("[data-view-section=work] .rw-ledger").textContent.includes("Unknown outcome")'),'workforce distinguishes unknown from running');
      assert.equal(controlWrites.length,beforeUnknownWrites);assert.equal(submits,0);
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("activity");window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('return !!document.querySelector("[data-view-section=activity] [data-job-id=gc-unknown-fixture]")'),'exact unknown job available for inspection');
      await evaluate('document.querySelector("[data-view-section=activity] [data-job-id=gc-unknown-fixture]").click();return true');
      await waitFor(()=>evaluate('const d=document.querySelector(".rw-job-inspector");return d.open&&d.textContent.includes("Authorization ended · outcome unconfirmed")&&!d.textContent.includes("groq/openai/gpt-oss-20b")'),'unknown attempt shows plain-language unconfirmed request without exposing the raw route');
      assert(await evaluate('return document.querySelector(".rw-job-inspector [data-job-inspector-result]").hidden'));
      await evaluate('[...document.querySelectorAll(".rw-job-inspector button")].find(b=>b.textContent==="Close").click();return true');
      assert.equal(controlWrites.length,beforeUnknownWrites);assert.equal(submits,0);
      uncertainFixture=null;canonicalEnabled=savedEnabled;
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("activity");window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return !document.querySelector("[data-view-section=activity] [data-job-id=gc-unknown-fixture]")'),'restore unknown fixture');

    }

    await evaluate('const f=document.querySelector("[data-view-section=activity] .rw-job-filter");f.value="problem";f.dispatchEvent(new Event("change",{bubbles:true}));return true');
    assert.equal(await evaluate('return document.querySelectorAll("[data-view-section=activity] .rw-job-row").length'),1);
    assert(await evaluate('return document.querySelector("[data-view-section=activity] .rw-job-list").textContent.includes("Waiting for free capacity")'));
    if(width===390){
      await evaluate('document.querySelector("[data-view-section=activity] [data-job-id=gc-timeline-limited]").click();return true');
      await waitFor(()=>evaluate('const d=document.querySelector(".rw-job-inspector");return d.open&&d.textContent.includes("Provider limit reached")&&d.textContent.includes("Another eligible free route was tried")&&d.textContent.includes("Next eligible retry")'),'exact failed assignment inspected natively');
      assert(await evaluate('return !document.querySelector(".rw-job-inspector").textContent.includes("3 recorded refusals")&&document.querySelector(".rw-job-inspector [data-job-inspector-result]").hidden'));
      assert.equal(submits,0,'job inspection never starts inference');
      await evaluate('[...document.querySelectorAll(".rw-job-inspector button")].find(b=>b.textContent==="Close").click();return true');
    }

    assert(await evaluate('return document.documentElement.scrollWidth<=innerWidth+2'),'activity overflow '+width);

    await evaluate('const b=[...document.querySelectorAll(".rw-nav-button")].find(x=>x.textContent.includes("System"));b.click();return true');
    if(width===320){
      await evaluate('document.querySelector(".rw-dock-settings").open=true;const s=document.querySelectorAll(".rw-dock-settings select");s[0].value="projects";s[1].value="files";s[2].value="network";[...document.querySelectorAll(".rw-dock-settings button")].find(b=>b.textContent==="Save shortcuts").click();return true');
      assert.deepEqual(await evaluate('return [...document.querySelectorAll(".rw-nav-button")].filter(b=>b.getClientRects().length).map(b=>b.dataset.nav)'),['overview','projects','files','network','system']);
      assert.equal(await evaluate('return localStorage.getItem("rovor.workspace.dock.v1")'),JSON.stringify(['projects','files','network']));
      await evaluate('const s=document.querySelectorAll(".rw-dock-settings select");s[1].value="projects";[...document.querySelectorAll(".rw-dock-settings button")].find(b=>b.textContent==="Save shortcuts").click();return true');
      assert(await evaluate('return document.querySelector(".rw-dock-settings [role=status]").textContent.includes("three different")'));
      await evaluate('[...document.querySelectorAll(".rw-dock-settings button")].find(b=>b.textContent==="Reset defaults").click();document.querySelector(".rw-dock-settings").open=false;return true');
      assert.deepEqual(await evaluate('return [...document.querySelectorAll(".rw-nav-button")].filter(b=>b.getClientRects().length).map(b=>b.dataset.nav)'),['overview','ai','projects','files','system']);
    }
    await evaluate('const b=[...document.querySelectorAll(".rw-launch")].find(x=>x.textContent==="FilesWorkspace");b.click();return true');
    assert.equal(await evaluate('return document.querySelector(".rw").dataset.rwView'),"files");
    await waitFor(()=>evaluate('return document.querySelector(".rv-library-compact .rv-card img")?.naturalWidth>0&&!document.querySelector(".rv-gallery").classList.contains("desk-away")&&!document.querySelector("[data-view-section=files] .rw-file-list").closest(".rw-card").classList.contains("desk-away")'),'Files opens directly to videos AND ready documents, without another click');
    await evaluate('[...document.querySelectorAll("[data-view-section=files] .desk-switch button")].find(b=>b.textContent==="Videos").click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rv-card img")?.naturalWidth>0&&!document.querySelector(".rv-gallery").classList.contains("desk-away")'),'video gallery shows a real poster surface');
    assert(await evaluate('const r=document.querySelector(".rv-card").getBoundingClientRect();return r.width>200&&r.left>=0&&r.right<=innerWidth+1&&document.querySelector("[data-view-section=files] .rw-file-list").closest(".rw-card").classList.contains("desk-away")'));
    await evaluate('document.querySelector(".rv-caption a").click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-motion-dialog")?.open'),'in-HUD video player opens');
    assert(await evaluate('const v=document.querySelector(".rw-motion-dialog video"),r=v.closest("dialog").getBoundingClientRect();return v.controls&&v.playsInline&&v.getAttribute("src").startsWith("/api/hud/tools/terminal-preview/")&&v.getAttribute("poster").endsWith("?poster=1")&&r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1'));
    await evaluate('document.querySelector(".rw-motion-close").click();[...document.querySelectorAll("[data-view-section=files] .desk-switch button")].find(b=>b.textContent==="Library").click();return true');
    await waitFor(()=>evaluate('return document.querySelectorAll(".rw-file-row[data-file-id]").length===24'),'ready artifact index');
    assert(await evaluate('return [...document.querySelectorAll(".rw-file-row[data-file-id]")].every(r=>!r.textContent.includes("Saved draft"))&&document.querySelector(".rw-file-filter [aria-pressed=true]").textContent==="Ready to open"'));
    assert.equal(await evaluate('return [...document.querySelectorAll(".rw-file-row[data-file-id]")].filter(r=>r.getClientRects().length).length'),6,'compact Results opens with six visible files');
    if(width===320){
      artifactIndexFailure=503;
      await evaluate('[...document.querySelector(".rw-file-list").closest(".rw-card").querySelectorAll("button")].find(b=>b.textContent==="Refresh").click();return true');
      await waitFor(()=>evaluate('return document.querySelector("[data-view-section=files]").textContent.includes("Showing previously verified files")'),'same-filter transient failure keeps the verified Files library');
      assert.equal(await evaluate('return document.querySelectorAll(".rw-file-row[data-file-id]").length'),24);
      artifactIndexFailure=403;
      await evaluate('[...document.querySelector(".rw-file-list").closest(".rw-card").querySelectorAll("button")].find(b=>b.textContent==="Refresh").click();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-file-list").textContent.includes("File index unavailable")'),'authorization failure cannot retain previously verified rows');
      assert.equal(await evaluate('return document.querySelectorAll(".rw-file-row[data-file-id]").length'),0);
      artifactIndexFailure=0;
      await evaluate('[...document.querySelector(".rw-file-list").closest(".rw-card").querySelectorAll("button")].find(b=>b.textContent==="Refresh").click();return true');
      await waitFor(()=>evaluate('return document.querySelectorAll(".rw-file-row[data-file-id]").length===24'),'verified files recover normally');
    }
    await evaluate('[...document.querySelectorAll("[data-view-section=files] button")].find(b=>b.textContent==="Show 6 more").click();return true');
    assert.equal(await evaluate('return [...document.querySelectorAll(".rw-file-row[data-file-id]")].filter(r=>r.getClientRects().length).length'),12,'owner can reveal more results');
    await evaluate('[...document.querySelectorAll(".rw-file-filter button")].find(b=>b.textContent==="All saved work").click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-file-row[data-file-id]")?.textContent.includes("Review a scoped change")'),'all saved work retains original draft');
    assert(await evaluate('return document.querySelector(".rw-file-row[data-file-id]").textContent.includes("Review a scoped change")'));
    assert(await evaluate('return document.querySelector(".rw-file-row [data-file-action=download]").getAttribute("href")==='+JSON.stringify('/api/hud/workforce/artifact/gc-timeline-draft/'+fileDigest)));
    await evaluate('document.querySelector(".rw-file-row [data-file-action=preview]").click();return true');
    await waitFor(()=>evaluate('return document.querySelector("[data-view-section=files] .rw-file-preview").textContent==='+JSON.stringify(fixtureFile)),'digest-checked inert text preview');
    assert(await evaluate('return !document.querySelector("[data-view-section=files] .rw-file-preview script")'));
    if(width===320){
      await waitFor(()=>evaluate('return !document.querySelector(".rw-owner-create").hidden'),'owner private document ready for result copy');
      await evaluate('[...document.querySelectorAll(".rw [data-view-section=files] button")].find(b=>b.textContent==="Edit private copy").click();return true');
      assert.equal(await evaluate('return document.querySelector("[aria-label=\'New private document text\']").value'),fixtureFile);
      assert(await evaluate('return document.querySelector("[aria-label=\'New private document filename\']").value.startsWith("rovor-deliverable-")'));
      assert.equal(fixtureOwnerDocs.size,0,'editing result does not write or send');
      await evaluate('const t=document.querySelector("[aria-label=\'New private document text\']");t.value+="\\nMy edited copy";t.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector(".rw-owner-create form").requestSubmit();return true');
      await waitFor(()=>evaluate('return document.querySelectorAll("[data-owner-document]").length===1'),'edited employee result saved privately');
      assert.equal([...fixtureOwnerDocs.values()][0].original.toString('utf8'),fixtureFile+'\nMy edited copy');
      await evaluate('document.querySelector("[data-owner-document] [data-remove-document]").click();document.querySelector("[data-owner-document] [data-remove-document]").click();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-owner-documents").textContent.includes("No private text files saved")'),'fixture copy removed');
      assert.equal(fixtureOwnerDocs.size,0);
    }
    await evaluate('[...document.querySelectorAll("[data-view-section=files] .desk-switch button")].find(b=>b.textContent==="Library").click();[...document.querySelectorAll(".rw [data-view-section=files] button")].find(x=>x.textContent==="Close preview").click();return true');
    await evaluate('const b=[...document.querySelectorAll(".rw [data-view-section=files] button")].find(x=>x.textContent==="Next");b.click();return true');
    await waitFor(()=>evaluate('return document.querySelectorAll(".rw-file-row[data-file-id]").length===1 && document.querySelector(".rw-file-row[data-file-id]").textContent.includes("Older project 23")'),'keyset next page');
    await evaluate('const field=document.querySelector(".rw-search");field.value="Hank";field.dispatchEvent(new Event("input",{bubbles:true}));return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-file-list").textContent.includes("No matching deliverables")'),'server no match');
    await evaluate('const field=document.querySelector(".rw-search");field.value="Mike";field.dispatchEvent(new Event("input",{bubbles:true}));return true');
    await waitFor(()=>evaluate('return document.querySelectorAll(".rw-file-row[data-file-id]").length===1 && document.querySelector(".rw-file-row[data-file-id]").textContent.includes("Mike")'),'server employee search');
    await evaluate('const field=document.querySelector(".rw-search");field.value="Brand study";field.dispatchEvent(new Event("input",{bubbles:true}));return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-file-row[data-file-id]")?.textContent.includes("Brand study")'),'native SVG appears in Files');
    await evaluate('document.querySelector(".rw-file-row [data-file-action=preview]").click();return true');
    await waitFor(()=>evaluate('const i=document.querySelector(".rw-file-artwork");return !i.hidden&&i.naturalWidth===1080&&i.naturalHeight===1080&&i.src.startsWith("blob:")'),'native saved SVG renders as an image');
    assert(await evaluate('const i=document.querySelector(".rw-file-artwork"),p=i.parentElement;return p.querySelector("pre").hidden&&!p.querySelector("pre").textContent&&[...p.querySelectorAll("button")].find(b=>b.textContent==="Edit private copy").hidden&&i.getBoundingClientRect().width<=innerWidth'));
    await evaluate('[...document.querySelectorAll("[data-view-section=files] button")].find(b=>b.textContent==="Close preview").click();return true');
    assert(await evaluate('const i=document.querySelector(".rw-file-artwork");return i.hidden&&!i.hasAttribute("src")'));
    await evaluate('[...document.querySelectorAll("[data-view-section=files] .desk-switch button")].find(b=>b.textContent==="Notes").click();return true');
    await waitFor(()=>evaluate('return !document.querySelector("[aria-label=\'Choose private text document\']").closest("form").hidden'),'owner document library ready');
    const privateText='Private original '+width+' <script>inert</script> 🎬',privateName='Notes-'+width+'.md';
    await evaluate('const f=document.querySelector("[aria-label=\'Choose private text document\']");const dt=new DataTransfer();dt.items.add(new File(['+JSON.stringify(privateText)+'],'+JSON.stringify(privateName)+',{type:"text/plain"}));f.files=dt.files;f.dispatchEvent(new Event("change",{bubbles:true}));return true');
    assert.equal(fixtureOwnerDocs.size,0,'selection alone does not upload');
    await evaluate('document.querySelector("[aria-label=\'Choose private text document\']").closest("form").requestSubmit();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-owner-documents").textContent.includes('+JSON.stringify(privateName)+') && !!document.querySelector("[data-owner-document] a")'),'owner file exact save');
    assert.equal(fixtureOwnerDocs.size,1);
    const saved=[...fixtureOwnerDocs.values()][0];assert.equal(saved.original.toString('utf8'),privateText);
    assert(await evaluate('return document.querySelector("[data-owner-document] a").pathname==='+JSON.stringify(saved.href)));
    assert(await evaluate('return document.documentElement.scrollWidth<=innerWidth+2'),'owner document responsive');
    await evaluate('document.querySelector("[data-owner-document] [data-remove-document]").click();return true');
    assert.equal(fixtureOwnerDocs.size,1,'first removal click must not delete');
    await evaluate('document.querySelector("[data-owner-document] [data-remove-document]").click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-owner-documents").textContent.includes("No private text files saved")'),'explicit removal readback');
    assert.equal(fixtureOwnerDocs.size,0);
    if(width===320){
      await waitFor(()=>evaluate('return !document.querySelector(".rw-owner-create").hidden'),'owner text creation ready');
      await evaluate('document.querySelector(".rw-owner-create").open=true;const f=document.querySelector("[aria-label=\'New private document filename\']"),t=document.querySelector("[aria-label=\'New private document text\']");f.value="Direct-note.txt";t.value="Private direct note <script>inert</script> 🎬";for(const x of [f,t])x.dispatchEvent(new Event("input",{bubbles:true}));return true');
      assert.equal(fixtureOwnerDocs.size,0,'typing never saves or shares');
      await evaluate('document.querySelector(".rw-owner-create form").requestSubmit();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-owner-documents").textContent.includes("Direct-note.txt")&&!!document.querySelector("[data-owner-document]")'),'created text document confirmed');
      assert.equal(fixtureOwnerDocs.size,1);
      const note=[...fixtureOwnerDocs.values()][0];assert.equal(note.original.toString('utf8'),'Private direct note <script>inert</script> 🎬');
      await evaluate('[...document.querySelectorAll("[data-owner-document] button")].find(x=>x.textContent==="Preview").click();return true');
      await waitFor(()=>evaluate('return [...document.querySelectorAll(".rw-owner-documents pre")].some(p=>p.textContent.includes("Private direct note"))'),'exact private original preview');
      assert(await evaluate('return !document.querySelector(".rw-owner-documents pre script")'));
      await evaluate('[...document.querySelectorAll(".rw-owner-documents button")].find(x=>x.textContent==="Edit a copy").click();return true');
      assert.equal(await evaluate('return document.querySelector("[aria-label=\'New private document filename\']").value'),"Direct-note-copy.txt");
      assert.equal(await evaluate('return document.querySelector("[aria-label=\'New private document text\']").value'),'Private direct note <script>inert</script> 🎬');
      assert.equal(fixtureOwnerDocs.size,1,'opening an editable copy cannot write or share');
      await evaluate('const t=document.querySelector("[aria-label=\'New private document text\']");t.value+="\\nRevision";t.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector(".rw-owner-create form").requestSubmit();return true');
      await waitFor(()=>evaluate('return document.querySelectorAll("[data-owner-document]").length===2'),'private edited copy saved distinct from original');
      const revised=[...fixtureOwnerDocs.values()].find(x=>x.id!==note.id);
      assert.equal(revised.original.toString("utf8"),'Private direct note <script>inert</script> 🎬\nRevision');assert.equal(fixtureOwnerDocs.get(note.id).original.toString("utf8"),'Private direct note <script>inert</script> 🎬');
      await evaluate('const b=document.querySelector("[data-owner-document=\''+revised.id+'\'] [data-remove-document]");b.click();b.click();return true');
      await waitFor(()=>evaluate('return document.querySelectorAll("[data-owner-document]").length===1'),'cleanup only revised copy');
      await evaluate('[...document.querySelectorAll(".rw-owner-documents button")].find(x=>x.textContent==="Close document preview").click();return true');
      await evaluate('document.querySelector("[data-owner-document] [data-remove-document]").click();document.querySelector("[data-owner-document] [data-remove-document]").click();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-owner-documents").textContent.includes("No private text files saved")'),'cleanup exact fixture document');
      assert.equal(fixtureOwnerDocs.size,0);assert.equal(submits,0);
    }
    assert(await evaluate('return document.documentElement.scrollWidth<=innerWidth+2'),'files overflow '+width);
    assert(await evaluate('return [...document.querySelectorAll(".rw button,.rw a")].filter(b=>b.getClientRects().length).every(b=>b.getBoundingClientRect().height>=44)'),'file touch targets '+width);
    await evaluate('const b=[...document.querySelectorAll(".rw-nav-button")].find(x=>x.textContent.includes("Workforce"));b.click();return true');
    assert.equal(await evaluate('return document.querySelectorAll(".rw-role-button").length'),8);
    assert.equal(await evaluate('return new Set([...document.querySelectorAll(".rw-role-avatar svg path")].map(p=>p.getAttribute("d"))).size'),8);
    assert(await evaluate('return [...document.querySelectorAll(".rw-job-usage")].every(x=>!x.textContent.includes(" in / ")&&!x.textContent.includes(" out"))'));
    assert(await evaluate('return document.querySelector("[data-employee-role=Jane] .rw-role-evidence").textContent.includes("No recent work recorded")'));
    if(width===320){
      await evaluate('document.querySelector("[data-employee-role=Jane]").click();return true');
      assert(await evaluate('return document.querySelector("[data-view-section=work] .rw-job-list").textContent.includes("No recent assignments match this role")'));
      await evaluate('[...document.querySelectorAll("[data-view-section=work] button")].find(b=>b.textContent==="Give Jane a task").click();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="ai"&&!document.querySelector(".rw-assign-dialog")?.open'),'role CTA opens real chat');
      await evaluate('const box=document.querySelector("#rvc form textarea");box.value="";box.dispatchEvent(new Event("input"));window.ROVOR_OPERATOR_WORKSPACE.navigate("work");document.querySelector("[data-employee-role=Mike]").click();[...document.querySelectorAll("[data-view-section=work] button")].find(b=>b.textContent==="Give Mike a task").click();return true');
      await waitFor(()=>evaluate('return document.querySelector("#rvc form textarea").value==="Have Mike "&&!document.querySelector(".rw-assign-dialog")?.open'),'role prefix is staged without submission');
      assert.equal(canonicalSubmissions,0,'viewing a role never queues another task');
      await evaluate('const box=document.querySelector("#rvc form textarea");box.value="Owner draft, do not send";box.dispatchEvent(new Event("input"));window.ROVOR_OPERATOR_WORKSPACE.navigate("work");return true');
    }
    await evaluate(`const f=document.querySelector('[aria-label="Filter by employee"]');f.value="Hank";f.dispatchEvent(new Event("change",{bubbles:true}));return true`);
    assert.equal(await evaluate('return document.querySelectorAll("[data-view-section=work] .rw-job-row").length'),1);
    assert(await evaluate('return document.querySelector("[data-view-section=work] .rw-job-list").textContent.includes("Waiting for free capacity")'));
    await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("projects");return true');
    await waitFor(()=>evaluate('return document.querySelector("[data-view-section=projects] .rw-project-rows").textContent.includes("No projects yet")||document.querySelectorAll(".rw-project-row").length>0'),'project library loaded');
    assert(await evaluate('return !document.querySelector("[data-view-section=projects] .rw-source-review")&&!document.querySelector("[data-view-section=projects] .rw-shared-mission")'),'technical inspection is not part of owner Projects');
    await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("system");document.querySelector(".rw-workspace-switch button:last-child").click();return true');
    assert(await evaluate('return !document.querySelector(".rw-shared-mission")&&!document.querySelector(".rw-source-review")&&!document.querySelector("[data-app=review]")'),'no raw source inspector or review desk in the owner System area');
    assert.equal(submits,0,'navigation must never invoke inference');

    await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("projects");[...document.querySelectorAll("[data-view-section=projects] button")].find(x=>x.textContent==="New project").click();return true');
    const fixtureTitle='Project fixture '+width;
    await evaluate('document.querySelector("[aria-label=\'Project name\']").value='+JSON.stringify(fixtureTitle)+';document.querySelector("[aria-label=Objective]").value="A legitimate fixture objective <script>inert</script>";document.querySelector("[aria-label=\'Next action\']").value="Review source";[...document.querySelectorAll("[data-view-section=projects] button")].find(x=>x.textContent==="Add milestone").click();document.querySelector("[aria-label=\'Milestone name\']").value="Plan source";return true');
    await evaluate('const d=document.querySelector("[aria-label=\'Milestone due date\']");d.value="2050-12-31";d.dispatchEvent(new Event("input",{bubbles:true}));return true');
    assert(await evaluate('return document.querySelector(".rw-project-milestone [role=status]").textContent.includes("Due in")'));
    await evaluate('document.querySelector(".rw-project-form").requestSubmit();return true');
    await waitFor(()=>evaluate('return [...document.querySelectorAll(".rw-project-row")].some(x=>x.textContent.includes('+JSON.stringify(fixtureTitle)+'))'),'project saved to fixture list');
    assert(await evaluate('return document.querySelector(".rw-project-editor h3").dataset.rev==="1"'));
    assert(await evaluate('return !document.querySelector(".rw-project-agenda").hidden && [...document.querySelectorAll(".rw-project-agenda-row")].some(x=>x.textContent.includes('+JSON.stringify(fixtureTitle)+')&&x.textContent.includes("2050-12-31"))'));
    await evaluate('[...document.querySelectorAll(".rw-project-agenda-row")].find(x=>x.textContent.includes('+JSON.stringify(fixtureTitle)+')).click();return true');
    await waitFor(()=>evaluate('return document.querySelector("[aria-label=\'Project name\']").value==='+JSON.stringify(fixtureTitle)+' && document.querySelector("[aria-label=Objective]").value.includes("legitimate fixture") && [...document.querySelectorAll("[data-view-section=projects] [role=status]")].some(x=>x.textContent==="Project loaded from private cloud.")'),'agenda opens saved project');
    assert(await evaluate('return [...document.querySelectorAll(".rw-project-editor a")].some(a=>a.textContent==="Open preview"&&a.getAttribute("href")==="/api/hud/tools/terminal-preview/"+"a".repeat(32)+"/"+"b".repeat(64))'),'project opens actual authorized terminal preview link');
    assert(await evaluate('const e=document.querySelector(".rw-project-editor");return [...e.querySelectorAll(":scope > details")].every(d=>!d.open)&&e.querySelector(":scope > .rw-panel").getBoundingClientRect().height>0&&document.activeElement.tagName!=="INPUT"&&document.activeElement.tagName!=="TEXTAREA"'),'saved project opens usable files first without editing or mobile keyboard focus');
    assert(await evaluate('const e=document.querySelector(".rw-project-editor");return e.querySelector(".rw-project-overview a").getBoundingClientRect().height>=44&&e.querySelector(".rw-project-overview a").getAttribute("href").includes("&revision=1")'),'current project packet has directly visible touch action');
    await evaluate('document.querySelectorAll(".rw-project-editor > details").forEach(d=>d.open=true);return true');

    if(width===320){
      const original=Buffer.from('Private attachment fixture'),id='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaab',sha256=createHash('sha256').update(original).digest('hex');
      fixtureOwnerDocs.set(id,{id,name:'Owner-attachment.txt',bytes:original.length,created_at:Date.now(),sha256,href:'/api/hud/owner/document/'+id+'/'+sha256,original});
      await waitFor(()=>evaluate('return [...document.querySelectorAll(".rw-project-documents button")].some(b=>b.textContent==="Find private documents"&&!b.disabled)'),'project private references loaded');
      await evaluate('[...document.querySelectorAll(".rw-project-documents button")].find(b=>b.textContent==="Find private documents").click();return true');
      await waitFor(()=>evaluate('return document.querySelector("[aria-label=\'Document to attach\']").options.length===2'),'owner document picker');
      await evaluate('const s=document.querySelector("[aria-label=\'Document to attach\']");s.selectedIndex=1;s.dispatchEvent(new Event("change"));[...document.querySelectorAll(".rw-project-documents button")].find(b=>b.textContent==="Attach document").click();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-project-documents .rw-project-rows").textContent.includes("Owner-attachment.txt")'),'attached exact private file');
      assert.equal(await evaluate('return document.querySelector(".rw-project-documents a").pathname'),'/api/hud/owner/document/'+id+'/'+sha256);
      await evaluate('[...document.querySelectorAll(".rw-project-documents button")].find(b=>b.textContent==="Unlink document").click();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-project-documents .rw-project-rows").textContent.includes("No private documents attached")'),'explicit unlink confirmation');
      assert.equal(fixtureOwnerDocs.get(id).original.toString(),original.toString());fixtureOwnerDocs.delete(id);
    }

    await evaluate('[...document.querySelectorAll(".rw-project-knowledge button")].find(x=>x.textContent==="New knowledge entry").click();document.querySelector("[aria-label=\'Knowledge title\']").value="Fixture decision";document.querySelector("[aria-label=\'Knowledge note\']").value="Private fixture context <script>inert</script>";document.querySelector(".rw-project-knowledge form").requestSubmit();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-project-knowledge .rw-project-rows").textContent.includes("Fixture decision")'),'knowledge save confirmation');
    assert(await evaluate('return [...document.querySelectorAll(".rw-project-knowledge a")].some(a=>a.href.includes("/api/hud/projects/handoff?id=")&&a.hasAttribute("download"))'));
    assert(await evaluate('return [...document.querySelectorAll(".rw-project-overview a")].some(a=>a.getAttribute("href").startsWith("/api/hud/projects/delivery-packet?id=")&&a.href.includes("&revision=1")&&a.hasAttribute("download"))'),'exact current project ZIP is available from normal mobile project editor');
    await evaluate('document.querySelector("[aria-label=\'Find in ROVOR\']").click();const f=document.querySelector("[aria-label=\'Search ROVOR records\']");f.value="Private fixture context";f.dispatchEvent(new Event("input",{bubbles:true}));return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-spot-results").textContent.includes("Fixture decision")'),'Spotlight finds note by body without exposing body');
    assert(await evaluate('return !document.querySelector(".rw-spot-results").textContent.includes("inert")'));
    await evaluate('[...document.querySelectorAll(".rw-spot-result")].find(x=>x.textContent.includes("Fixture decision")).click();return true');
    await waitFor(()=>evaluate('return !document.querySelector(".rw-project-knowledge form").hidden && document.querySelector("[aria-label=\'Knowledge note\']").value.includes("Private fixture context")'),'exact private knowledge opens');

    assert(await evaluate('return document.querySelector("[aria-label=\'Knowledge note\']").value.includes("<script>inert</script>")&&!document.querySelector(".rw-project-knowledge script")'));
    await evaluate('[...document.querySelectorAll(".rw-project-knowledge button")].find(x=>x.textContent==="Remove note").click();return true');
    assert(await evaluate('return document.querySelector(".rw-project-knowledge .rw-project-rows").textContent.includes("Fixture decision")'));
    await evaluate('[...document.querySelectorAll(".rw-project-knowledge button")].find(x=>x.textContent==="Confirm removal").click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-project-knowledge .rw-project-rows").textContent.includes("No knowledge entries saved")'),'explicit knowledge removal');

    assert(await evaluate('return [...document.querySelectorAll(".rw-project-assignments button")].some(x=>x.textContent==="Describe a new assignment"&&!x.disabled)'));

    await evaluate('[...document.querySelectorAll("[data-view-section=projects] button")].find(x=>x.textContent==="Find deliverable").click();return true');
    await waitFor(()=>evaluate('return !document.querySelector("[aria-label=\'Choose saved deliverable\']").hidden && document.querySelector("[aria-label=\'Choose saved deliverable\']").options.length>1'),'project artifact selector');
    await evaluate('const a=document.querySelector("[aria-label=\'Choose saved deliverable\']");a.selectedIndex=1;a.dispatchEvent(new Event("change",{bubbles:true}));const stage=document.querySelector("[aria-label=Stage]");stage.value="review";document.querySelector("[aria-label=\'Milestone done\']").checked=true;document.querySelector(".rw-project-form").requestSubmit();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-project-editor h3").dataset.rev==="2"&&!document.querySelector(".rw-project-editor").inert&&document.querySelector(".rw-project-editor").textContent.includes("Saved revision 2.")'),'second revision');
    await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("ai");window.ROVOR_OPERATOR_WORKSPACE.navigate("projects");return true');
    await waitFor(()=>evaluate('return [...document.querySelectorAll(".rw-project-row")].some(x=>x.textContent.includes('+JSON.stringify(fixtureTitle)+')&&x.textContent.includes("Plan complete"))'),'project revision readback');
    assert(await evaluate('return ![...document.querySelectorAll(".rw-project-agenda-row")].some(x=>x.textContent.includes('+JSON.stringify(fixtureTitle)+'))'),'completed milestone leaves agenda');

    await evaluate('[...document.querySelectorAll(".rw-project-row")].find(x=>x.textContent.includes('+JSON.stringify(fixtureTitle)+')).click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-project-form > .rw-source:last-child").textContent.includes("#1")'),'project history readback');
    assert(await evaluate('return document.querySelector("[aria-label=Objective]").value.includes("<script>inert</script>") && !document.querySelector(".rw-project-editor script")'));
    assert(await evaluate('return document.querySelector("[aria-label=\'Milestone done\']").checked && document.querySelector("[aria-label=Stage]").value==="review"'));
    assert(await evaluate('return document.querySelector("[aria-label=\'Milestone due date\']").value==="2050-12-31"&&document.querySelector(".rw-project-milestone [role=status]").textContent==="Completed"'));
    if(width===320){
      await evaluate('document.querySelector(".rw-project-revisions").open=true;[...document.querySelectorAll(".rw-project-revisions button")].find(b=>b.textContent==="Inspect earlier plan").click();return true');
      await waitFor(()=>evaluate('return !document.querySelector(".rw-project-revisions pre").hidden&&document.querySelector(".rw-project-revisions pre").textContent.includes("Stage: draft")'),'exact former plan loaded');
      assert(await evaluate('return document.querySelector("[aria-label=Stage]").value==="review"'));
      await evaluate('[...document.querySelectorAll(".rw-project-revisions button")].find(b=>b.textContent==="Use earlier plan").click();return true');
      assert(await evaluate('return document.querySelector("[aria-label=Stage]").value==="draft"&&!document.querySelector("[aria-label=\'Milestone done\']").checked'));
      const saved=[...fixtureProjects.values()].find(rows=>rows[0].title===fixtureTitle);assert.equal(saved.length,2);assert.equal(saved[0].stage,'review');assert.deepEqual(saved[0].artifact,{id:'gc-timeline-draft',sha256:fileDigest});
      await evaluate('[...document.querySelectorAll(".rw-project-form button")].find(b=>b.textContent==="Discard unsaved edits").click();return true');
      await waitFor(()=>evaluate('return !document.querySelector(".rw-project-editor").inert&&document.querySelector("[aria-label=Stage]").value==="review"&&document.querySelector("[aria-label=\'Milestone done\']").checked&&[...document.querySelectorAll("[data-view-section=projects] [role=status]")].some(x=>x.textContent==="Project loaded from private cloud.")'),'discard staged restore retains saved revision after real reload');
    }


    await waitFor(()=>evaluate('return !document.querySelector(".rw-project-editor").inert&&!document.querySelector(".rw-project-editor").hidden'),'current project editor is interactive');
    assert(await evaluate('return [...document.querySelectorAll(".rw-project-editor a")].some(a=>a.href.endsWith('+JSON.stringify('/gc-timeline-draft/'+fileDigest)+'))'));
    await evaluate('document.querySelector("[aria-label=\'Find existing assignment\']").value="Mike";[...document.querySelectorAll(".rw-project-assignments button")].find(x=>x.textContent==="Find assignment").click();return true');
    await waitFor(()=>evaluate('return document.querySelector("[aria-label=\'Choose existing assignment\']").options.length>1'),'assignment search result');
    await evaluate('document.querySelector("[aria-label=\'Choose existing assignment\']").selectedIndex=1;[...document.querySelectorAll(".rw-project-assignments button")].find(x=>x.textContent==="Link selected").click();return true');
    await waitFor(()=>evaluate('return [...document.querySelectorAll(".rw-project-assignments button")].some(a=>a.textContent==="Open result")'),'assignment link readback');
    assert(await evaluate('return !document.querySelector(".rw-project-assignments a[href*=workforce-review]")'));
    if(width===320){
      await evaluate('[...document.querySelectorAll(".rw-project-assignments button")].find(x=>x.textContent==="Open result").click();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-result-dialog")?.open&&document.querySelector(".rw-result-dialog .rw-source-excerpt")?.textContent.length>0'),'project-linked native exact result');
      assert.equal(await evaluate('return document.querySelector(".rw-result-dialog .rw-source-excerpt").textContent'),fixtureFile);
      assert.equal(nativeReviewWrites,0,'project inspection must not approve results');
      await evaluate('[...document.querySelectorAll(".rw-result-dialog button")].find(x=>x.textContent==="Close").click();return true');
      await evaluate('[...document.querySelectorAll(".rw-project-form button")].find(x=>x.textContent==="Unlink").click();document.querySelector(".rw-project-form").requestSubmit();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-project-editor h3").dataset.rev==="3"&&!document.querySelector(".rw-project-editor").inert&&document.querySelector(".rw-project-editor").textContent.includes("Saved revision 3.")'),'saved project without primary file');
      const p=[...fixtureProjects.values()].find(rows=>rows[0].title===fixtureTitle);assert.equal(p[0].artifact,null);
      await evaluate('[...document.querySelectorAll(".rw-project-assignments button")].find(x=>x.textContent==="Use as project file").click();return true');
      assert.equal(p[0].artifact,null,'staging a saved file does not write project');
      assert(await evaluate('return document.querySelector(".rw-project-form").textContent.includes("Linked saved output: Review a scoped change")'));
      await evaluate('document.querySelector(".rw-project-form").requestSubmit();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-project-editor h3").dataset.rev==="4"&&!document.querySelector(".rw-project-editor").inert&&document.querySelector(".rw-project-editor").textContent.includes("Saved revision 4.")'),'saved exact selected project file');
      const updated=[...fixtureProjects.values()].find(rows=>rows[0].title===fixtureTitle);assert.deepEqual(updated[0].artifact,{id:'gc-timeline-draft',sha256:fileDigest});assert.equal(nativeReviewWrites,0);
    }
    await evaluate('[...document.querySelectorAll(".rw-project-assignments button")].find(x=>x.textContent==="Unlink").click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-project-assignments").textContent.includes("No assignments linked")'),'assignment unlink readback');
    if(width===320){
      canonicalEnabled=true;projectTaskMode=true;
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('window.ROVOR_OPERATOR_WORKSPACE.refresh();return document.querySelector(".rw-ledger-state").textContent.includes("Dispatch enabled")'),'project assignment dispatch readiness');
      assert(await evaluate('return ![...document.querySelectorAll(".rw-project-assignments button")].some(b=>b.textContent==="Advanced reviewed task link")'),'ordinary project workflow does not require reviewed packet choice');
      await evaluate('const t=document.querySelector("#rvc textarea");t.value="";t.dispatchEvent(new Event("input",{bubbles:true}));[...document.querySelectorAll(".rw-project-assignments button")].find(x=>x.textContent==="Describe a new assignment").click();return true');
      assert(await evaluate('return document.querySelector(".rw").dataset.rwView==="ai"&&!document.querySelector(".rw-assign-dialog").open&&document.querySelector("#rvc textarea").value.includes("in project")'),'project work stages a regular natural-language instruction linked to its selected project');
      assert.equal(projectCanonicalSubmissions,0,'opening owner task composer does not submit source work');
      canonicalEnabled=false;projectTaskMode=false;
      await evaluate('const t=document.querySelector("#rvc textarea");t.value="";t.dispatchEvent(new Event("input",{bubbles:true}));window.ROVOR_OPERATOR_WORKSPACE.navigate("projects");window.ROVOR_OPERATOR_WORKSPACE.refresh();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-ledger-state").textContent.includes("STOP active")'),'restore project fixture STOP');
    }

    assert(await evaluate('return document.documentElement.scrollWidth<=innerWidth+2'),'project editor overflow '+width);
    assert.equal(submits,0,'project save must never dispatch inference');
    for(const app of ["ai","projects","creative","website","google"]){
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate('+JSON.stringify(app)+');return true');
      assert.equal(await evaluate('return document.querySelector(".rw").dataset.rwView'),app);
      if(app==='creative'){
       await waitFor(()=>evaluate('return !!document.querySelector(".rw-local-video")&&!!document.querySelector(".rw-audio-tool")'),'on-demand local media modules');
       assert(await evaluate('return ["image","audio","video"].every(m=>performance.getEntriesByType("resource").some(e=>e.name.endsWith("studio-"+m+".mjs")))'));
      }

      assert(await evaluate('return document.documentElement.scrollWidth<=innerWidth+2'),'app overflow '+app+' '+width);
      const tooSmall=await evaluate('return [...document.querySelectorAll(".rw button,.rw a")].filter(b=>b.getClientRects().length&&Math.round(b.getBoundingClientRect().height*1000)/1000<44).map(b=>({label:(b.getAttribute("aria-label")||b.textContent||"").trim().slice(0,80),height:b.getBoundingClientRect().height,className:String(b.className).slice(0,100)}))');
      assert.deepEqual(tooSmall,[],'app touch targets '+app+' '+width+' '+JSON.stringify(tooSmall));
    }
    conceptEnabled=false;
    await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("creative");return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-concept-form").textContent.includes("STOP is active")'),'concept STOP active');
    assert(await evaluate('return document.querySelector(".rw-concept-form button[type=submit]").disabled'));
    conceptEnabled=true;
    await evaluate('[...document.querySelectorAll("[data-view-section=creative] button")].find(x=>x.textContent==="Refresh").click();return true');
    await waitFor(()=>evaluate('return !document.querySelector(".rw-concept-form button[type=submit]").disabled'),'concept free manual route ready');
    const beforeConcept=conceptSubmits,conceptPrompt='Public fixture concept '+width;
    await evaluate('document.querySelector("[aria-label=\'Public image prompt\']").value='+JSON.stringify(conceptPrompt)+';return true');
    await delay(100);assert.equal(conceptSubmits,beforeConcept,'typing alone never sends an image prompt');
    await evaluate('document.querySelector(".rw-concept-form").requestSubmit();return true');
    await waitFor(()=>evaluate('const img=document.querySelector(".rw-concept-image");return !img.hidden&&img.naturalWidth===64&&img.alt==='+JSON.stringify(conceptPrompt)),'actual fixture JPEG decoded after private digest verification');
    assert.equal(conceptSubmits,beforeConcept+1);
    assert(await evaluate('return document.querySelector(".rw-concept-preview a").href.endsWith('+JSON.stringify('/'+fixtureJpegSha)+')'));
    assert(await evaluate('return document.querySelector(".rw-concept-preview").textContent.includes("64 × 64")'));
    await evaluate('document.querySelector(".rw-concept-export").open=true;return true');
    await waitFor(()=>evaluate('return !document.querySelector(".rw-concept-export-preview").hidden'),'verified original export preview');
    await evaluate('const s=document.querySelector(".rw-concept-export select");s.value="portrait";s.dispatchEvent(new Event("change"));return true');
    assert(await evaluate('const c=document.querySelector(".rw-concept-export-preview");return c.width===1080&&c.height===1920&&Array.from(c.getContext("2d").getImageData(10,10,1,1).data).join(",")==="16,24,32,255"'));
    await evaluate('[...document.querySelectorAll(".rw-concept-export button")].find(b=>b.textContent==="Prepare PNG").click();return true');
    await waitFor(()=>evaluate('return !document.querySelector(".rw-concept-export a").hidden&&document.querySelector(".rw-concept-export a").href.startsWith("blob:")'),'actual locally encoded PNG copy');
    assert(await evaluate('return (async()=>{const a=document.querySelector(".rw-concept-export a"),i=new Image();i.src=a.href;await i.decode();return i.naturalWidth===1080&&i.naturalHeight===1920&&a.download.endsWith(".png")})()'));
    assert.equal(conceptSubmits,beforeConcept+1,'exporting a saved original never triggers generation');assert.equal(submits,0);
    if(width===390){
      await evaluate('const b=document.querySelector("[aria-label=\'Add official ROVOR brand frame\']");b.checked=true;b.dispatchEvent(new Event("change"));return true');
      assert(await evaluate('const c=document.querySelector(".rw-concept-export-preview"),ctx=c.getContext("2d"),p=ctx.getImageData(15,1900,1,1).data;return c.width===1080&&c.height===1920&&[...p].join(",")==="11,22,33,255"'));
      assert(await evaluate('const c=document.querySelector(".rw-concept-export-preview"),p=c.getContext("2d").getImageData(30,1790,150,120).data;let white=0;for(let i=0;i<p.length;i+=4)if(p[i]>245&&p[i+1]>245&&p[i+2]>245)white++;return white>100'),'official vector mark actually painted in its own footer');
      await evaluate('[...document.querySelectorAll(".rw-concept-export button")].find(b=>b.textContent==="Prepare PNG").click();return true');
      await waitFor(()=>evaluate('return !document.querySelector(".rw-concept-export a").hidden&&document.querySelector(".rw-concept-export a").download.endsWith("-brand.png")'),'actual brand-framed PNG copy');
      assert.equal(conceptSubmits,beforeConcept+1,'brand frame does not trigger generation');assert.equal(submits,0);
    }

    await evaluate('document.querySelector(".rw-concept-export").open=false;return true');
    if(width===390){
      await evaluate('return (async()=>{const c=document.createElement("canvas");c.width=120;c.height=60;const ctx=c.getContext("2d");ctx.fillStyle="red";ctx.fillRect(0,0,120,60);const png=await new Promise(r=>c.toBlob(r,"image/png"));const dt=new DataTransfer();dt.items.add(new File([png],"photo.png",{type:"image/png"}));const el=document.querySelector(".rw-local-photo");el.open=true;const f=el.querySelector("input[type=file]");f.files=dt.files;f.dispatchEvent(new Event("change"));return true})()');
      await waitFor(()=>evaluate('return document.querySelector(".rw-photo-preview").width===120&&!document.querySelector(".rw-photo-preview").hidden'),'local photo decoded without upload');
      await evaluate('const m=document.querySelector("[aria-label=\'Photo framing\']");m.value="crop";m.dispatchEvent(new Event("input"));const f=document.querySelector("[aria-label=\'Photo format\']");f.value="image/png";f.dispatchEvent(new Event("input"));[...document.querySelectorAll(".rw-local-photo button")].find(b=>b.textContent==="Prepare photo").click();return true');
      await waitFor(()=>evaluate('return !document.querySelector(".rw-local-photo a").hidden'),'actual photo export');
      assert(await evaluate('return (async()=>{const a=document.querySelector(".rw-local-photo a"),i=new Image();i.src=a.href;await i.decode();return i.naturalWidth===60&&i.naturalHeight===60&&a.download.endsWith(".png")})()'));
      assert.equal(conceptSubmits,beforeConcept+1);assert.equal(submits,0);
    }
    if(width===390){
      const beforeVoice=voiceSubmits;
      await evaluate('document.querySelector(".rw-voice-studio").open=true;return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-voice-studio").textContent.includes("Ready. Short lines")'),'VPS voice studio reports ready');
      await evaluate('const f=document.querySelector(".rw-voice-studio textarea");f.value="A private test line.";f.dispatchEvent(new Event("input"));document.querySelector(".rw-voice-studio select").value="Luna";return true');assert.equal(voiceSubmits,beforeVoice,'typing narration never executes it');
      await evaluate('[...document.querySelectorAll(".rw-voice-studio button")].find(b=>b.textContent==="Generate narration").click();return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-voice-studio").textContent.includes("Narration saved")&&!document.querySelector(".rw-voice-studio audio").hidden&&document.querySelector(".rw-voice-studio audio").readyState>=1&&document.querySelector(".rw-voice-studio a").href.includes("voice-file")'),'private narration playback and download visible');
      assert.equal(voiceSubmits,beforeVoice+1);assert.equal(submits,0,'local VPS narration does not start model inference');
      await evaluate('document.querySelector(".rw-voice-studio").open=false;return true');
      await evaluate('document.querySelector(".rw-audio-tool").open=true;const b=new Uint8Array(1644),v=new DataView(b.buffer),str=(a,s)=>{for(let i=0;i<s.length;i++)b[a+i]=s.charCodeAt(i)};str(0,"RIFF");v.setUint32(4,1636,true);str(8,"WAVE");str(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,16000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,"data");v.setUint32(40,1600,true);for(let i=0;i<800;i++)v.setInt16(44+i*2,Math.round(Math.sin(i/10)*16000),true);const dt=new DataTransfer();dt.items.add(new File([b],"local-audio.wav",{type:"audio/wav"}));const f=document.querySelector(".rw-audio-tool input[type=file]");f.files=dt.files;f.dispatchEvent(new Event("change"));return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-audio-tool").textContent.includes("0.100 s selected")'),'local WAV parsed and waveform displayed');
      await evaluate('const inputs=document.querySelectorAll(".rw-audio-tool input[type=number]");inputs[0].value="0.025";inputs[1].value="0.075";inputs[1].dispatchEvent(new Event("input"));[...document.querySelectorAll(".rw-audio-tool button")].find(b=>b.textContent==="Prepare WAV").click();return true');
      await waitFor(()=>evaluate('const a=document.querySelector(".rw-audio-tool a");return !a.hidden&&a.href.startsWith("blob:")&&a.download==="rovor-trimmed.wav"&&document.querySelector(".rw-audio-tool").textContent.includes("844 bytes")'),'actual exact sample-range WAV export');
      assert.equal(conceptSubmits,beforeConcept+1,'local WAV processing does not generate images');assert.equal(submits,0,'local WAV processing never starts inference');
      assert(await evaluate('return document.documentElement.scrollWidth<=innerWidth+2'),'local WAV editor fits phone');
      await evaluate('const raw=Uint8Array.from(atob("SUQzAwAAAAAAIlRTU0UAAAAOAAAATGF2ZjYxLjcuMTAzAAAAAAAAAAAAAAD/80DEABRohnAXWBgAf+SgJjpjpjpDpFqbwO6CpC2ZhObYnOp1mbUgoam7ju5GIYfx/IxGKSw7gYGBiwfeIAQBDLh/o3cv4Y4Dfwxy/uDEQAmD+TBB2Az/d+XD4IBjSmxEUMIGAwIBAP/zQsQJFslynZ+aaAIAABgSYWk/cl4lkhFFhg0hBswEtAtMWyJrUgAT6MieiYiW/hbgWoFa/JEeo9TL/HMMMTR6j1/8yLxeMS6XUv/8vEkYl0umReLx3/KhIGhKEgaK1R9t5Lrrh+6Wq//zQMQJEsBWSH/eAADQBQADABBwMBsFAwVQEjA5CyMQsN42UySTEWDPKAlEijADAIV+xF2pXO7LVoF1RXkbtbv/Ff+vK//Z+/Yv/Z///e43oiqj/3rcFGMNKtFrSYRgCgAWakMNCBqk//NCxBkRIEokVOf0QHgTeyKitiynMV55DzOp6uj6NB9T/5VVZP9e2Xt2EKTjzDN6LrEUbnfV2vm1gNmEqY/et1npMj95NJhqAEwBsAWNc5IYQfGGhLNoTR2AjIhJNmo3fv66Gd+qu938//NAxDASAEog9Of0QFSd57Np2aR7G2r0MeOIewenMN/9Fj00m/1jqZYUZCWWFgDROMAFAADANgDc4hA3COeBw4qTNb6TT9cV3qrL2UUVHU4p6e7J6vZfv6uWunO5tLNZ2Ls2XYg/fdr/80LEQxFAThQA7/ZAimhhPx/dAz0x/mouckKAgAEwCsAyN2dNMThQQSGVJPLIrARZapbt9D/XyNVNPDoqyjsqQ3O9LCnq/Jbbupdwpc2tdXIu6GUKDL9fldZ8YEUExlzUhgEABGAVAHL/80DEWhFYShgi7/ZAbqYchHCA4cNK9eaQ21S7U7f+z7d6t/49nuqaNc1v0pqt4ruFqAHPN0bNnTd7f6+uzMXAARpZE1mioFTBBEsZU5KpTAJASPw9+8JuUjA07aGNj52/RV9dt/92j//zQsRvEWj6GCL+xGT2Df/9v9mr9rrH//6tan/kbAEeDACgAoGgEpgMgNGMggZgyoKiYQgFpGFoADhqXhSUYW2BqmCQAnxgYQD4YDoAeGAJgGZMAHKyiQAWsSWf//z//3f6/7f1f/bVEP/zQMSFDZhGLbQ/siSSSjjaEcCBjAVBYQiEEA4TBA1M+6A0uXTG8xMLEMwYLToQYCAmd0CJjkLiwsMFgaKV+h9JsnsuWk36Xuf+CpxEEHCNxaa3Lv/xPRfqYbBbkNW63//+ruUM3cCB//NCxKkTCFogAV8AACu/spnYl////7WIZZfDL9xiD61Nd1jZx//////fyihyhi9DRyye5WETSTfzgRC4EAiGnl//j0IQdJBMARGdBpIECUfM0TpFX5kidpmwLNC9xZItsrp6kExaZH6F//NAxLgk+aJoUZzIALKV2sRfmEQQIiKpaMjI+5pc99azabWtb9ZW+ytW1mzT3A0HfrOiUNKBpQNVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEfxPZAcgB2GAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU="),c=>c.charCodeAt(0)),dt=new DataTransfer();dt.items.add(new File([raw],"local-tone.mp3",{type:"audio/mpeg"}));const f=document.querySelector(".rw-audio-tool input[type=file]");f.files=dt.files;f.dispatchEvent(new Event("change"));return true');
      await waitFor(()=>evaluate('return document.querySelector(".rw-audio-tool").textContent.includes("decoded MP3 to PCM16 WAV")'),'actual synthetic MP3 decoded locally');
      await evaluate('[...document.querySelectorAll(".rw-audio-tool button")].find(b=>b.textContent==="Prepare WAV").click();return true');
      await waitFor(()=>evaluate('const a=document.querySelector(".rw-audio-tool a");return !a.hidden&&a.href.startsWith("blob:")&&a.download==="rovor-trimmed.wav"'),'decoded MP3 selection exports real local WAV');
      assert.equal(conceptSubmits,beforeConcept+1);assert.equal(submits,0,'MP3 decode is local, not model inference');

      await evaluate('document.querySelector(".rw-audio-tool").open=false;return true');
      await evaluate('document.querySelector(".rw-local-video").open=true;const raw=Uint8Array.from(atob("GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAJLEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEjTbuMU6uEHFO7a1OsggI17AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjEuNy4xMDNXQYxMYXZmNjEuNy4xMDNEiYhAf0AAAAAAABZUrmvIrgEAAAAAAAA/14EBc8WIvmGBxw3AYfOcgQAitZyDdW5kiIEAhoVWX1ZQOYOBASPjg4QF9eEA4JCwgUC6gTCagQJVsIRVuYEBElTDZ0B/c3OfY8CAZ8iZRaOHRU5DT0RFUkSHjExhdmY2MS43LjEwM3Nz2mPAi2PFiL5hgccNwGHzZ8ilRaOHRU5DT0RFUkSHmExhdmM2MS4xOS4xMDEgbGlidnB4LXZwOWfIoUWjiERVUkFUSU9ORIeTMDA6MDA6MDAuNTAwMDAwMDAwAB9DtnVAh+eBAKOugQAAgIJJg0IAA/AC9gA4JBwYSgAAMGAAABO///v9OAAR////+rHWf////kGIAKOTgQBkAIYAQJKcAFAAAAMgAABUcKOTgQDIAIYAQJKcAE7gAAMgAABUcKOTgQEsAIYAQJKcAFAAAAMgAABUcKOTgQGQAIYAQJKcAE1AAAMgAABUcBxTu2uRu4+zgQC3iveBAfGCAajwgQM="),c=>c.charCodeAt(0)),dt=new DataTransfer();dt.items.add(new File([raw],"local-video.webm",{type:"video/webm"}));const f=document.querySelector(".rw-local-video input[type=file]");f.files=dt.files;f.dispatchEvent(new Event("change"));return true');
      await waitFor(()=>evaluate('const v=document.querySelector(".rw-local-video video");return !v.hidden&&v.videoWidth===64&&v.videoHeight===48'),'actual chosen video metadata');
      await evaluate('const t=document.querySelector(".rw-local-video input[type=number]");t.value="0.2";[...document.querySelectorAll(".rw-local-video button")].find(b=>b.textContent==="Go to time").click();return true');
      await waitFor(()=>evaluate('const v=document.querySelector(".rw-local-video video"),b=[...document.querySelectorAll(".rw-local-video button")].find(b=>b.textContent==="Capture frame");return !v.seeking&&v.readyState>=2&&!b.disabled&&Math.abs(v.currentTime-.2)<.05'),'local video seek completed');
      await evaluate('[...document.querySelectorAll(".rw-local-video button")].find(b=>b.textContent==="Capture frame").click();return true');
      await waitFor(()=>evaluate('const a=document.querySelector(".rw-local-video a");return !a.hidden&&a.href.startsWith("blob:")&&a.download.endsWith(".png")'),'actual locally encoded video frame PNG');
      assert(await evaluate('return (async()=>{const a=document.querySelector(".rw-local-video a"),i=new Image();i.src=a.href;await i.decode();return i.naturalWidth===64&&i.naturalHeight===48})()'));
      assert.equal(conceptSubmits,beforeConcept+1);assert.equal(submits,0,'video frame capture never calls a provider');
      await evaluate('document.querySelector(".rw-local-video").open=false;return true');

    }


    assert(await evaluate('return document.documentElement.scrollWidth<=innerWidth+2'),'concept studio overflow '+width);
    assert(await evaluate('return [...document.querySelectorAll(".rw button,.rw a")].filter(b=>b.getClientRects().length).every(b=>b.getBoundingClientRect().height>=44)'),'concept studio touch targets '+width);
    await evaluate('document.dispatchEvent(new KeyboardEvent("keydown",{key:"k",ctrlKey:true,bubbles:true,cancelable:true}));return true');
    assert(await evaluate('return document.querySelector(".rw-spotlight").open && document.querySelector("#screen").hidden'), 'native shortcut must not open the classic command drawer');
    await evaluate('const f=document.querySelector("[aria-label=\'Search ROVOR records\']");f.value="Mike";f.dispatchEvent(new Event("input",{bubbles:true}));return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-spot-results").textContent.includes("Review a scoped change") && document.querySelector(".rw-spot-results").textContent.includes("recorded jobs")'),'Spotlight actual private fixture job and employee');
    assert(await evaluate('const d=document.querySelector(".rw-spotlight").getBoundingClientRect();return d.left>=0&&d.right<=innerWidth+2'));
    await evaluate('[...document.querySelectorAll(".rw-spot-row button")].find(x=>x.textContent==="File").click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="files" && document.querySelector("[data-view-section=files] .rw-file-preview").textContent==='+JSON.stringify(fixtureFile)),'Spotlight deep-link original file');
    await evaluate('document.querySelector("[aria-label=\'Find in ROVOR\']").click();const f=document.querySelector("[aria-label=\'Search ROVOR records\']");f.value="Brand study";f.dispatchEvent(new Event("input",{bubbles:true}));return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-spot-results").textContent.includes("Brand study")'),'Spotlight native saved artwork');
    await evaluate('[...document.querySelectorAll(".rw-spot-row button")].find(x=>x.textContent==="File").click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="files"&&document.querySelector(".rw-file-row[data-file-id]")?.textContent.includes("Brand study")'),'Spotlight opens exact native artwork row, not model receipt');
    await waitFor(()=>evaluate('const i=document.querySelector(".rw-file-artwork");return !i.hidden&&i.naturalWidth===1080&&i.src.startsWith("blob:")'),'One Find File click opens exact verified SVG preview');
    assert(await evaluate('return document.querySelector("[data-view-section=files] .rw-file-preview").hidden||!document.querySelector("[data-view-section=files] .rw-file-preview").textContent'),'no text receipt is displayed for native file');
    await evaluate('[...document.querySelectorAll("[data-view-section=files] button")].find(b=>b.textContent==="Close preview").click();return true');
    // Ordinary navigation should restore the complete library, not retain
    // the machine-generated exact ID belonging to the previous Find result.
    await evaluate('document.querySelector("[data-nav=work]").click();document.querySelector("[data-nav=files]").click();return true');
    await waitFor(()=>evaluate('const f=document.querySelector("[aria-label=\'Search saved deliverables\']");return f.value===""&&document.querySelector(".rw-file-row[data-file-id]")?.textContent.includes("Older project")'),'Files returns to full ready library after Find');
    await evaluate('const f=document.querySelector("[aria-label=\'Search saved deliverables\']");f.value="Older project 1";f.dispatchEvent(new Event("input",{bubbles:true}));return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-file-row[data-file-id]")?.textContent.includes("Older project 1")'),'Typed Files search loads actual matching records');
    await evaluate('document.querySelector("[data-nav=work]").click();document.querySelector("[data-nav=files]").click();return true');
    await waitFor(()=>evaluate('return document.querySelector("[aria-label=\'Search saved deliverables\']").value==="Older project 1"&&document.querySelector(".rw-file-row[data-file-id]")?.textContent.includes("Older project 1")'),'Ordinary typed Files filters persist');
    await evaluate('const f=document.querySelector("[aria-label=\'Search saved deliverables\']");f.value="";f.dispatchEvent(new Event("input",{bubbles:true}));return true');


    await evaluate('document.querySelector("[aria-label=\'Find in ROVOR\']").click();const f=document.querySelector("[aria-label=\'Search ROVOR records\']");f.value="model-a";f.dispatchEvent(new Event("input",{bubbles:true}));return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-spot-results").textContent.includes("gr/model-a")'),'Spotlight saved model catalog');
    await evaluate('[...document.querySelectorAll(".rw-spot-result")].find(x=>x.textContent.includes("gr/model-a")&&!x.textContent.includes("high")).click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="network" && document.querySelector("[aria-label=\'Search selected provider models\']").value==="gr/model-a"'),'Spotlight deep-link exact model');
    await evaluate('document.querySelector("[aria-label=\'Find in ROVOR\']").click();const f=document.querySelector("[aria-label=\'Search ROVOR records\']");f.value="Requesty";f.dispatchEvent(new Event("input",{bubbles:true}));return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-spot-results").textContent.includes("google/gemma-4-31b-it")&&document.querySelector(".rw-spot-results").textContent.includes("Recorded usage")'),'Spotlight actual workforce-only model');
    await evaluate('[...document.querySelectorAll(".rw-spot-result")].find(x=>x.textContent.includes("google/gemma-4-31b-it")).click();return true');
    await waitFor(()=>evaluate('const r=document.querySelector("[data-provider-id=requesty]");return document.querySelector(".rw").dataset.rwView==="network"&&r?.querySelector(".rw-employee-model-usage")?.open&&r.textContent.includes("google/gemma-4-31b-it")'),'Spotlight opens matching workforce provider usage');
    await evaluate('const r=document.querySelector("[data-provider-id=requesty]");r.querySelector(".rw-employee-model-usage").open=false;r.querySelector(".rw-inspect").click();return true');
    await waitFor(()=>evaluate('const r=document.querySelector("[data-provider-id=requesty]");return document.querySelector(".rw").dataset.rwView==="network"&&r?.querySelector(".rw-employee-model-usage")?.open&&r.querySelector(".rw-inspect").getAttribute("aria-label")==="View model usage for Requesty"'),'Provider action opens verified model usage in place');
    await evaluate('document.querySelector("[aria-label=\'Find in ROVOR\']").click();const f=document.querySelector("[aria-label=\'Search ROVOR records\']");f.value='+JSON.stringify(fixtureTitle)+';f.dispatchEvent(new Event("input",{bubbles:true}));return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-spot-results").textContent.includes('+JSON.stringify(fixtureTitle)+')'),'Spotlight project record');
    await evaluate('[...document.querySelectorAll(".rw-spot-result")].find(x=>x.textContent.includes('+JSON.stringify(fixtureTitle)+')).click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="projects" && document.querySelector("[aria-label=\'Project name\']").value==='+JSON.stringify(fixtureTitle)),'Spotlight project editor');
    assert(await evaluate('return document.documentElement.scrollWidth<=innerWidth+2'),'Spotlight responsive viewport '+width);
    await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("website");return true');
    const beforeWebsite=websiteInspections;
    await waitFor(()=>evaluate('return ![...document.querySelectorAll("[data-view-section=website] button")].find(b=>b.textContent==="Inspect live website").disabled'),'website receipt loaded');
    await evaluate('const b=[...document.querySelectorAll("[data-view-section=website] button")].find(x=>x.textContent==="Inspect live website");b.click();return true');
    await waitFor(()=>evaluate('return document.querySelector("[data-view-section=website]").textContent.includes("Test website") && document.querySelector("[data-view-section=website]").textContent.includes("partial HTML inspection") && document.querySelector("[data-view-section=website]").textContent.includes("not whole page")'),'owner actual website inspection UI');
    await waitFor(()=>websiteInspections===beforeWebsite+1,'new website inspection request received');
    assert(await evaluate('return document.querySelector("[data-view-section=website]").textContent.includes("Sampled prefix changed")&&document.querySelector("[data-view-section=website]").textContent.includes("Owner-requested inspection")'),'actual saved comparison and actor are shown');
    assert(await evaluate('return document.querySelector("[data-view-section=website]").textContent.includes("Next automatic inspection eligible after")'),'actual maintenance schedule shown without another inspection');

    assert.equal(websiteInspections,beforeWebsite+1);
    await waitFor(()=>evaluate('return !document.querySelector(".rw-website-navigation").hidden'),'actual navigation receipt shown');
    await evaluate('document.querySelector(".rw-website-navigation").open=true;return true');
    assert(await evaluate('const d=document.querySelector(".rw-website-navigation");return d.textContent.includes("not a link-health check")&&[...d.querySelectorAll("a")].map(a=>a.href).join(",")==="https://rovordigital.com/services,https://rovordigital.com/about"'));
    const beforeChecks=websiteLinkChecks;
    await evaluate('const p=document.querySelector(".rw-website-link-check select");p.value="/services";p.dispatchEvent(new Event("change"));return true');
    assert.equal(websiteLinkChecks,beforeChecks,'choosing a path does not check it');
    await evaluate('document.querySelector(".rw-website-link-check button").click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-website-link-check [role=status]").textContent.includes("HTTP 302 · Redirect observed")'),'explicit HEAD receipt shown');
    assert.equal(websiteLinkChecks,beforeChecks+1);assert.equal(submits,0,'website link check does not start inference');
    await evaluate('[...document.querySelectorAll(".rw-website-link-check button")].find(b=>b.textContent==="Inspect page HTML").click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-website-link-check").textContent.includes("Service fixture")&&document.querySelector(".rw-website-link-check [role=status]").textContent.includes("HTML inspected")'),'verified selected page HTML metadata');
    assert.equal(websiteLinkChecks,beforeChecks+2);assert.equal(submits,0);

    await evaluate('document.querySelector(".rw-website-navigation").open=false;return true');

    await waitFor(()=>evaluate('return ![...document.querySelectorAll("[data-view-section=website] button")].find(b=>b.textContent==="Inspect live website").disabled'),'new website inspection complete');
    const beforeAudit=discoveryAudits;
    await waitFor(()=>evaluate('return ![...document.querySelectorAll("[data-view-section=website] button")].find(b=>b.textContent==="Audit search discovery").disabled'),'search discovery readback loaded');
    await evaluate('[...document.querySelectorAll("[data-view-section=website] button")].find(b=>b.textContent==="Audit search discovery").click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-discovery-results").textContent.includes("Homepage entry: observed")'),'saved discovery evidence visible');
    await waitFor(()=>discoveryAudits===beforeAudit+1,'new discovery audit request received');
    assert.equal(discoveryAudits,beforeAudit+1);
    await waitFor(()=>evaluate('return ![...document.querySelectorAll("[data-view-section=website] button")].find(b=>b.textContent==="Audit search discovery").disabled'),'new discovery audit complete');
    assert(await evaluate('return document.documentElement.scrollWidth<=innerWidth+2'),'discovery audit fits here');

    assert(await evaluate('return document.querySelector("[data-view-section=website]").textContent.includes("partial HTML inspection") && document.querySelector("[data-view-section=website]").textContent.includes("not whole page")'));
    assert(await evaluate('return document.querySelector("[data-view-section=website]").textContent.includes("add the primary language") && document.querySelector("[data-view-section=website]").textContent.includes("zoom limit below 200%") && document.querySelector("[data-view-section=website]").textContent.includes("Not a rendered accessibility")'),'static accessibility evidence actionable and limited');
    assert(await evaluate('return document.documentElement.scrollWidth<=innerWidth+2'),'website receipt overflow '+width);
    if(width===320){
      await evaluate('[...document.querySelectorAll("[data-view-section=website] button")].find(b=>b.textContent==="Ask AI about this inspection").click();return true');
      await waitFor(()=>evaluate('return document.querySelector("#rvc textarea")?.value.includes("Static HTML language: missing")'),'actual public inspection evidence staged');
      const draft=await evaluate('return document.querySelector("#rvc textarea").value');
      assert(draft.includes("sampled HTML prefix")&&!draft.includes("Test website")&&!draft.includes("fixture-website"));
      await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("website");return true');
      await evaluate('[...document.querySelectorAll("[data-view-section=website] button")].find(b=>b.textContent==="Ask AI about these results").click();return true');
      assert.equal(await evaluate('return document.querySelector("#rvc textarea").value'),draft,'discovery must not overwrite existing unsent inspection');
      assert(await evaluate('return !document.querySelector(".rw-context-notice").hidden'));
      await evaluate('const t=document.querySelector("#rvc textarea");t.value="";t.dispatchEvent(new Event("input",{bubbles:true}));window.ROVOR_OPERATOR_WORKSPACE.navigate("website");return true');
      await evaluate('[...document.querySelectorAll("[data-view-section=website] button")].find(b=>b.textContent==="Ask AI about these results").click();return true');
      await waitFor(()=>evaluate('return document.querySelector("#rvc textarea")?.value.includes("https://www.rovordigital.com/sitemap.xml")'),'exact public search discovery staged');
      assert.equal(submits,0,'opening actual report context does not invoke inference');
      await evaluate('const t=document.querySelector("#rvc textarea");t.value="";t.dispatchEvent(new Event("input",{bubbles:true}));window.ROVOR_OPERATOR_WORKSPACE.navigate("website");return true');
    }
    await evaluate('[...document.querySelectorAll("[data-view-section=website] button")].find(b=>b.textContent==="Open saved website reports").click();return true');
    await waitFor(()=>evaluate('return document.querySelectorAll("[data-tool-report=true]").length===2'),'two actual saved fixture reports linked from Files');
    assert(await evaluate('return [...document.querySelectorAll("[data-tool-report=true]")].every(a=>a.hasAttribute("download")&&a.pathname.startsWith("/api/hud/tools/report/"))'));
    await evaluate('document.querySelector("[data-tool-report-preview=true]").click();return true');
    await waitFor(()=>evaluate('return [...document.querySelectorAll("pre")].some(p=>p.textContent.includes("rovor_public_website_tool")&&p.textContent.includes("Test website"))'),'exact saved report original preview');
    assert(await evaluate('return ![...document.querySelectorAll("pre")].some(p=>p.querySelector("script"))'));
    await evaluate('[...document.querySelectorAll("button")].find(b=>b.textContent==="Close report preview").click();return true');
    await evaluate('[...document.querySelectorAll("[data-view-section=files] button")].find(b=>b.textContent==="Older").click();return true');
    await waitFor(()=>evaluate('return document.querySelectorAll("[data-tool-report=true]").length===1&&document.querySelector("[data-view-section=files]").textContent.includes("Page 2 · 1 saved reports")'),'real older page navigation');
    await evaluate('document.querySelector("[data-tool-report-preview=true]").click();return true');
    await waitFor(()=>evaluate('return [...document.querySelectorAll("pre")].some(p=>p.textContent.includes("Older homepage report"))'),'older report original preview');
    await evaluate('[...document.querySelectorAll("[data-view-section=files] button")].find(b=>b.textContent==="Newer").click();return true');
    await waitFor(()=>evaluate('return document.querySelectorAll("[data-tool-report=true]").length===2'),'return to first report page');
    assert(await evaluate('return document.documentElement.scrollWidth<=innerWidth+2'),'report library responsive');
    await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("projects");return true');
    await waitFor(()=>evaluate('return [...document.querySelectorAll(".rw-project-row")].some(x=>x.textContent.includes('+JSON.stringify(fixtureTitle)+'))'),'project for report link');
    await evaluate('[...document.querySelectorAll(".rw-project-row")].find(x=>x.textContent.includes('+JSON.stringify(fixtureTitle)+')).click();return true');
    await waitFor(()=>evaluate('const box=document.querySelector(".rw-project-reports");return !box.hidden && box.textContent.includes("No reports linked") && ![...box.querySelectorAll("button")].find(b=>b.textContent==="Find saved reports").disabled'),'private project report list loaded');
    await evaluate('[...document.querySelectorAll(".rw-project-reports button")].find(b=>b.textContent==="Find saved reports").click();return true');
    await waitFor(()=>evaluate('return document.querySelector("[aria-label=\'Choose saved website report\']").options.length===3'),'actual saved reports selectable');
    await evaluate('document.querySelector("[aria-label=\'Choose saved website report\']").selectedIndex=1;[...document.querySelectorAll(".rw-project-reports button")].find(b=>b.textContent==="Attach selected report").click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-project-reports").textContent.includes("Report attached") && document.querySelector(".rw-project-reports a").pathname.startsWith("/api/hud/tools/report/")'),'report linked to exact project');
    assert(await evaluate('return document.documentElement.scrollWidth<=innerWidth+2'),'project report fits screen');
    await evaluate('[...document.querySelectorAll(".rw-project-reports button")].find(b=>b.textContent==="Unlink report").click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-project-reports").textContent.includes("Reference removed")'),'report unlinked without deletion');
    await evaluate('[...document.querySelectorAll(".rw-project-reports button")].find(b=>b.textContent==="Find saved reports").click();return true');
    await waitFor(()=>evaluate('return ![...document.querySelectorAll(".rw-project-reports button")].find(b=>b.textContent==="Older reports").hidden'),'older project report selection available');
    await evaluate('[...document.querySelectorAll(".rw-project-reports button")].find(b=>b.textContent==="Older reports").click();return true');
    await waitFor(()=>evaluate('return !document.querySelector("[aria-label=\'Choose saved website report\']").hidden&&document.querySelector("[aria-label=\'Choose saved website report\']").options.length===2'),'older project report arrived');
    await evaluate('document.querySelector("[aria-label=\'Choose saved website report\']").selectedIndex=1;[...document.querySelectorAll(".rw-project-reports button")].find(b=>b.textContent==="Attach selected report").click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-project-reports").textContent.includes("Report attached")&&document.querySelector(".rw-project-reports a").pathname.includes("cccccccc-cccc-4ccc-cccc-cccccccccccc")'),'older exact report linked');
    await evaluate('[...document.querySelectorAll(".rw-project-reports button")].find(b=>b.textContent==="Unlink report").click();return true');
    await waitFor(()=>evaluate('return document.querySelector(".rw-project-reports").textContent.includes("Reference removed")'),'older report reference removed');
    assert.equal(submits,0,'website tool must never submit inference');
    assert.equal(submits,0,'read-only activity must never dispatch');
    console.log('PASS native private workspace '+width+'x'+height+' hosted evidence, actual Ask, task drawer and STOP link.');
  }
  await cmd('Page.navigate',{url:origin+'/?workspaceFixture=1#workspace=projects'});
  await waitFor(()=>evaluate('return document.querySelector(".rw")?.dataset.rwView==="projects"'),'generic workspace deep link on reload');
  assert.equal(submits,0,'direct workspace link cannot invoke a model');
  await cmd('Page.navigate',{url:origin+'/?workspaceFixture=1&layout=classic'});
  await waitFor(()=>evaluate('return document.readyState==="complete" && document.body.classList.contains("rw-active")'),'old bookmark opens current workspace');
  assert.equal(await evaluate('return document.querySelectorAll("#hud, #interactiveEarth, [href*=classic]").length'),0);
  await cmd('Emulation.setTouchEmulationEnabled',{enabled:false});
  for(const [width,height,name] of views){
    await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:name!=='Windows/Mac desktop'});
    await cmd('Page.navigate',{url:origin+'/?v='+encodeURIComponent(name)});
    await waitFor(()=>evaluate('return !!document.querySelector("#rvc-fab")'),name+' launcher');
    await evaluate('document.querySelector("#rvc-fab").click();return true');
    if(name==='iPhone'){
      assert.equal(await evaluate('return document.querySelector("#rvc-source").value'),'gemini','new conversations default to Mac-independent cloud');
      await waitFor(()=>evaluate('return Array.from(document.querySelectorAll("#rvc-model option")).some(x=>x.value==="gemini-fixture")'),'Gemini catalog evidence');
      assert.equal(await evaluate('return document.querySelector("#rvc-model").value'),'','unverified Smart must not silently choose a model');
      assert.equal(await evaluate('return document.querySelector("#rvc form button[type=submit]").disabled'),true);
      assert.equal(await evaluate('return Array.from(document.querySelectorAll("#rvc-model option")).some(x=>x.value==="gemini-auto-free")'),false);
      await evaluate('const p=document.querySelector("#rvc-model");p.value="gemini-fixture";p.dispatchEvent(new Event("change",{bubbles:true}));return true');
      assert.equal(await evaluate('return document.querySelector("#rvc form button[type=submit]").disabled'),false,'explicit listed model is selectable');
      geminiVerified=true;
      await evaluate('document.querySelector(".rvc-refresh").click();return true');
      await waitFor(()=>evaluate('return Array.from(document.querySelectorAll("#rvc-model option")).some(x=>x.value==="gemini-auto-free")'),'Smart appears only after matched verified evidence');
      await evaluate('document.querySelector(".rvc-model-browse").click();return true');
      assert(await evaluate('return Array.from(document.querySelectorAll(".rvc-route-evidence")).some(x=>/VERIFIED reply.*3 replies today/.test(x.textContent))'));
      const libraryTargets=await evaluate('return Array.from(document.querySelectorAll(".rvc-library-filter select,.rvc-library-segments button,.rvc-route-pin")).map(x=>x.getBoundingClientRect().height)');
      assert(libraryTargets.every(h=>h>=44),'model library filters and pins must have 44px touch targets: '+JSON.stringify(libraryTargets));
      await evaluate('document.querySelector(".rvc-model-sheet-close").click();return true');
      await evaluate('const p=document.querySelector("#rvc-source");p.value="cloudflare";p.dispatchEvent(new Event("change",{bubbles:true}));return true');
      await waitFor(()=>evaluate('return Array.from(document.querySelectorAll("#rvc-model option")).some(x=>x.value==="@cf/mistralai/mistral-small-3.1-24b-instruct")'),'Cloudflare active model');
      assert.deepEqual(await evaluate('return Array.from(document.querySelectorAll("#rvc-model option")).map(x=>x.value)'),['@cf/mistralai/mistral-small-3.1-24b-instruct']);
      await evaluate('const p=document.querySelector("#rvc-source");p.value="groq";p.dispatchEvent(new Event("change",{bubbles:true}));return true');
      await waitFor(()=>evaluate('return Array.from(document.querySelectorAll("#rvc-model option")).some(x=>x.value==="groq/openai/gpt-oss-20b")'),'Groq direct cloud route');
      await waitFor(()=>evaluate('return document.querySelector(".rvc-provider-inspect summary").textContent.includes("NO MAC REQUIRED")'),'Groq direct no Mac');
    }
    await evaluate('const source=document.querySelector("#rvc-source");source.value="omniroute";source.dispatchEvent(new Event("change",{bubbles:true}));return true');
    await waitFor(()=>evaluate('return Array.from(document.querySelectorAll("#rvc-model option")).some(x=>x.value==="openrouter/example:free")'),name+' model');
    const info=await evaluate('const p=document.querySelector("#rvc"),r=p.getBoundingClientRect();return {width:r.width,height:r.height,vw:innerWidth,vh:innerHeight,textarea:parseFloat(getComputedStyle(document.querySelector("#rvc textarea")).fontSize),select:parseFloat(getComputedStyle(document.querySelector("#rvc-source")).fontSize),overflow:document.documentElement.scrollWidth>innerWidth+3}');
    assert(info.width<=info.vw+3,name+': horizontal overflow');
    assert(info.height<=info.vh+4,name+': vertical overflow');
    assert(!info.overflow,name+': document overflow');
    assert(info.textarea>=16&&info.select>=16,name+': Safari focus zoom risk');
    await waitFor(()=>evaluate('return document.querySelector(".rvc-provider-inspect summary").textContent.includes("9 CONFIGURED")'),name+' provider inventory');
    if(name==='iPhone'){
      // Prompts are suggestions, not permission to submit a model job.
      await evaluate('document.querySelector(".rvc-chips button").click();return true');
      assert(await evaluate('return document.querySelector("#rvc textarea").value.length>4'),
        'suggestion did not fill the composer');
      assert.equal(submits,0,'suggestion must not call OmniRoute without Send');
      await evaluate('document.querySelector(".rvc-mobile-menu").click();return true');
      assert.equal(await evaluate('return document.querySelector("#rvc").dataset.sideOpen'),'true');
      await evaluate('document.querySelector(".rvc-side-backdrop").click();return true');
      assert.equal(await evaluate('return document.querySelector("#rvc").dataset.sideOpen'),'false');
      await evaluate('document.querySelector(".rvc-model-browse").click();return true');
      assert.equal(await evaluate('return document.querySelector(".rvc-model-sheet").hidden'),false);
      const groups=await evaluate('return Array.from(document.querySelectorAll(".rvc-model-group h3")).map(x=>x.textContent)');
      for(const name of ['Google Gemini','Mistral','NVIDIA','Cohere','SambaNova','Cloudflare Workers AI','Groq','OpenRouter','Hugging Face'])
        assert(groups.some(s=>s.startsWith(name)),name+': missing provider family in model browser');
      assert.equal(await evaluate('return document.querySelectorAll(".rvc-model-notready").length'),7,
        'seven unadvertised providers must not appear as callable routes');
      await evaluate('const f=document.querySelector(".rvc-model-provider");f.value=Array.from(f.options).find(x=>x.textContent==="Mistral").value;f.dispatchEvent(new Event("change",{bubbles:true}));return true');
      assert.equal(await evaluate('return document.querySelectorAll(".rvc-model-option").length'),1,'provider filter must select only the advertised Mistral route');
      await evaluate('document.querySelector(".rvc-route-pin").click();return true');
      assert.equal(await evaluate('return document.querySelector(".rvc-route-pin").getAttribute("aria-pressed")'),'true');
      assert.equal(await evaluate('return JSON.parse(localStorage.getItem("rovor_hud_model_pins_v1")).length'),1);
      await evaluate('document.querySelector(".rvc-library-pinned").click();return true');
      assert.equal(await evaluate('return document.querySelectorAll(".rvc-model-option").length'),1,'pinned view contains selected exact eligible route only');
      assert.equal(submits,0,'pinning and filtering must not submit any inference');
      await evaluate('document.querySelector(".rvc-library-all").click();const f=document.querySelector(".rvc-model-provider");f.value="";f.dispatchEvent(new Event("change",{bubbles:true}));return true');
      await evaluate('document.querySelector(".rvc-model-search").value="mistral";document.querySelector(".rvc-model-search").dispatchEvent(new Event("input",{bubbles:true}));return true');
      const result=await evaluate('return Array.from(document.querySelectorAll(".rvc-model-option")).map(x=>x.textContent)');
      assert.equal(result.length,1,'provider search should filter to one available route');
      await evaluate('document.querySelector(".rvc-model-option").click();return true');
      assert.equal(await evaluate('return document.querySelector("#rvc-model").value'),otherModel);
      assert.equal(await evaluate('return document.querySelector(".rvc-model-sheet").hidden'),true);
      await evaluate('const select=document.querySelector("#rvc-model");select.value="openrouter/example:free";select.dispatchEvent(new Event("change",{bubbles:true}));return true');
    }
    await evaluate(`document.querySelector('#rvc button[aria-label="Close chat"]').click();return true`);
    assert.equal(await evaluate('return document.querySelector("#rvc").dataset.open'),'false');
  }
  await evaluate('const p=JSON.parse(localStorage.getItem("rovor_hud_model_pins_v1"));p.push(["omniroute","missing/route"]);localStorage.setItem("rovor_hud_model_pins_v1",JSON.stringify(p));return true');
  await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await cmd('Page.navigate',{url:origin+'/conversation'});
  await waitFor(()=>evaluate('return !!document.querySelector("#rvc-fab")'),'conversation launcher');
  await evaluate('document.querySelector("#rvc-fab").click();return true');
  await evaluate('const source=document.querySelector("#rvc-source");source.value="omniroute";source.dispatchEvent(new Event("change",{bubbles:true}));return true');
  await waitFor(()=>evaluate('return !!document.querySelector("#rvc-model option[value=\\"openrouter/example:free\\"]")'),'conversation catalog');
  await evaluate('document.querySelector(".rvc-model-browse").click();document.querySelector(".rvc-library-pinned").click();return true');
  assert.equal(await evaluate('return document.querySelectorAll(".rvc-model-option").length'),1,'pin persisted across reload, stale pin is not an available option');
  assert.match(await evaluate('return document.querySelector(".rvc-library-stale").textContent'),/missing\/route.*not currently advertised/);
  await evaluate('document.querySelector(".rvc-library-stale button").click();return true');
  assert.equal(await evaluate('return document.querySelectorAll(".rvc-library-stale").length'),0);
  assert.equal(submits,0,'search, pin and stale removal never send a prompt');
  await evaluate('document.querySelector(".rvc-model-sheet-close").click();return true');

  await evaluate('document.querySelector("#rvc-repo-file").value="integrations/hud-cloud/worker.mjs";document.querySelector("#rvc textarea").value="Say hello";document.querySelector("#rvc form").requestSubmit();return true');
  await waitFor(()=>evaluate('return !!document.querySelector(".rvc-receipt")&&document.querySelector(".rvc-receipt").textContent.includes("REPLY RECEIVED")'),'confirmed receipt');
  assert.equal(submits,1,'one chat submission expected');
  assert.equal(submittedPayload?.repo_file,'integrations/hud-cloud/worker.mjs',
    'only the explicitly selected, allowlisted GitHub source may be attached');
  assert(polls>=3,'queued/running/complete must be polled');
  assert(await evaluate('return document.querySelector("#rvc-log").textContent.includes("Confirmed mocked backend response.")'));
  assert(await evaluate('return !!document.querySelector(".rvc-copy")'),'copy response action missing');
  await evaluate('document.querySelector("#rvc button[aria-label=\\"Close chat\\"]").click();document.querySelector("#rvc-fab").click();return true');
  assert(await evaluate('return document.querySelector("#rvc-log").textContent.includes("REPLY RECEIVED")'),'receipt disappeared from history');
  // A completed receipt can paint before ask() finally unlocks the composer.
  // A programmatic requestSubmit() while busy is correctly ignored; model
  // this test as an actual user's next enabled Send, not a rushed hidden click.
  await waitFor(()=>evaluate('return !document.querySelector("#rvc form button[type=submit]").disabled && !document.querySelector("#rvc textarea").disabled'),
    'composer unlocked after first private job receipt');
  // Explicit Send and opted-in two-model review produce two independent
  // D1 job IDs. This is mocked Chrome QA, not proof of actual Mac parallelism.
  await evaluate(`const picker=document.querySelector("#rvc-model");picker.value="__rovor_smart_route__";
    picker.dispatchEvent(new Event("change",{bubbles:true}));
    const team=document.querySelector("#rvc-team-review");team.checked=true;
    team.dispatchEvent(new Event("change",{bubbles:true}));
    const box=document.querySelector("#rvc textarea");box.value="Compare two approaches to fixing this code";
    box.dispatchEvent(new Event("input",{bubbles:true}));return true`);
  // Check the actual two-route plan and enabled Send, then submit once.
  // This preserves separate receipt assertions rather than extending a
  // timeout that could mask a lost/invalid second model request.
  await waitFor(()=>evaluate('return document.querySelector(".rvc-routing-note").textContent.startsWith("Two-model review:") && !document.querySelector("#rvc form button[type=submit]").disabled'),
    'two-model route plan and Send ready');
  await evaluate('document.querySelector("#rvc form").requestSubmit();return true');
  await waitFor(()=>evaluate('return Array.from(document.querySelectorAll(".rvc-receipt")).filter(e=>e.textContent.includes("REPLY RECEIVED")).length>=3'),
    'two independent model receipts',200);
  assert.equal(submits,3,'one first request plus two team requests required');
  assert.equal(submittedJobs.size,3,'each mock model request must have a separate job id');
  assert(await evaluate('return document.querySelector("#rvc-log").textContent.includes("mistral/owner-approved-test-route")'),
    'second model reply missing from transcript');
  console.log('PASS opt-in two-model task routing: two distinct requested IDs and separate completion receipts.');
  // Exercise the real native owner composer, not just the legacy relay.
  // Opening, choosing, and typing are not inference. Explicit Send carries
  // only the newly typed conversation, exact model and consent marker.
  await cmd('Page.navigate',{url:origin+'/?workspaceFixture=1'});
  await waitFor(()=>evaluate('return !!window.ROVOR_OPERATOR_WORKSPACE'),'native workspace for explicit send');
  await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="ai"&&!!document.querySelector(".rvc-main form")'),'direct entry opens conversation');
  await waitFor(()=>evaluate('return Array.from(document.querySelectorAll("#rvc-model option")).some(o=>o.value==="openrouter/example:free")'),'native hosted catalog ready');
  await evaluate('document.querySelector("#rvc .rvc-quick-new").click();return true');
  await waitFor(()=>evaluate('return Array.from(document.querySelectorAll("#rvc-model option")).some(o=>o.value==="openrouter/example:free")'),'new native conversation catalog');
   assert(await evaluate('return document.querySelector("#rvc textarea").value===""&&document.querySelector("#rvc-log").textContent.includes("How can ROVOR help?")&&document.querySelector("#rvc-model").value==="__rovor_smart_route__"'),'direct New chat opens an empty Smart conversation');
  await evaluate('const p=document.querySelector("#rvc-model");p.value="openrouter/example:free";p.dispatchEvent(new Event("change",{bubbles:true}));const box=document.querySelector("#rvc textarea");box.value="x".repeat(20001);box.dispatchEvent(new Event("input",{bubbles:true}));return true');
  assert(await evaluate('return document.querySelector("#rvc form button[type=submit]").disabled&&!document.querySelector("#rvc .rvc-prompt-notice").hidden&&document.querySelector("#rvc .rvc-prompt-notice").textContent.includes("20,000")'),'oversize draft stays intact and has a visible reason');
  const nativeLongPrompt='Use OpenRouter to answer. Native explicit test prompt '+ 'x'.repeat(6200)+' EXACT TAIL';
  await evaluate('const p=document.querySelector("#rvc-model");p.value='+JSON.stringify(otherModel)+';p.dispatchEvent(new Event("change",{bubbles:true}));const box=document.querySelector("#rvc textarea");box.value='+JSON.stringify(nativeLongPrompt)+';box.dispatchEvent(new Event("input",{bubbles:true}));return true');
  assert.equal(submits,3,'opening, selecting and typing native chat must not submit');
  await waitFor(()=>evaluate('return !document.querySelector("#rvc form button[type=submit]").disabled'),'native Send enabled');
  const hotReadyRequests=readinessRequests;
  await evaluate('document.querySelector("#rvc form").requestSubmit();return true');
  await waitFor(()=>evaluate('return JSON.parse(localStorage.getItem("rovor_chat_sessions_v2")||"[]")[0]?.history.some(x=>x.outcome==="pending"&&x.receipt)'),'durably remembered accepted hosted request');
  await waitFor(()=>submits>=4,'server accepted original receipt handle');
  assert.equal(submits,4);
  assert.equal(submittedJobs.get(submittedPayload.client_request_id).readyAtSubmit,hotReadyRequests,'fresh native route sends directly to guarded intake without a duplicate readiness request');
  await waitFor(()=>evaluate('return document.querySelector("#rvc .rvc-stop").hidden'),'original network attempt settled before sleep');
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="My unsent draft before browser sleep";box.dispatchEvent(new Event("input",{bubbles:true}));return true');
  await waitFor(()=>evaluate('return (localStorage.getItem("rovor_chat_unsent_drafts_v1")||"").includes("My unsent draft before browser sleep")'),'unsent native draft saved locally before reload');

  // Emulate an overnight browser sleep after the lost acknowledgement.
  // The fixture server retains the original receipt; browser must still check it.
  assert(await evaluate('const s=JSON.parse(localStorage.getItem("rovor_chat_sessions_v2"));const item=s[0].history.find(x=>x.outcome==="pending"&&x.resume_reply);if(item){item.submittedAt=Date.now()-8*3600000;item.recordedAt=item.submittedAt;localStorage.setItem("rovor_chat_sessions_v2",JSON.stringify(s));}return !!item;'),'pending mailbox survives simulated overnight sleep');
  await cmd('Page.navigate',{url:origin+'/?workspaceFixture=1'});
  await waitFor(()=>evaluate('return !!window.ROVOR_OPERATOR_WORKSPACE'),'restored native workspace');
  await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("ai");return true');
  // Reopening automatically reads the original receipt; no manual button or second Send.
  await waitFor(()=>evaluate('return [...document.querySelectorAll("#rvc .rvc-receipt")].some(e=>e.textContent.includes("REPLY RECEIVED"))'),'native recovered exact hosted receipt',200);
  assert.equal(submits,4,'recovery must not submit a second model request');
  assert.equal(await evaluate('return document.querySelector("#rvc textarea").value'),'My unsent draft before browser sleep','restoring the original reply also preserves the unsent draft from this browser');
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="";box.dispatchEvent(new Event("input",{bubbles:true}));return true');

  await waitFor(()=>submittedJobs.get(submittedPayload.client_request_id)?.acknowledged===true,'browser acknowledges only its saved verified reply');
  assert.equal(await evaluate('return document.querySelectorAll("#rvc .rvc-receipt").length'),1,'one accepted response replaces the pending placeholder');
  assert(await evaluate('return [...document.querySelectorAll("#rvc .rvc-receipt")].some(e=>e.textContent.includes("7 tokens · $0"))'));
  assert(await evaluate('const s=JSON.parse(localStorage.getItem("rovor_hosted_short_reply_latency_v1")||"{}");return Object.values(s).flat().some(v=>v.ms===1200)&&!JSON.stringify(s).includes("EXACT TAIL")'),'only verified same-browser response timing is learned after recovery');
  assert.match(submittedPayload.client_request_id,/^[a-f0-9-]{36}$/);
  assert.deepEqual(submittedPayload,{client_request_id:submittedPayload.client_request_id,resume_reply:true,model,messages:[{role:'user',content:nativeLongPrompt}],context:false,confirm_send:'selected_hosted_provider_v1'},'actual intake uses the typed provider, not the older Mistral picker');
  console.log('PASS native owner Ask AI: exact consent and selected route, no attached private context, one response receipt.');
  await evaluate('document.querySelector("#rvc .rvc-save-text").click();return true');
  await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="files"&&!document.querySelector(".rw-owner-create").hidden'),'model response staged in private Files');
  assert.equal(fixtureOwnerDocs.size,0,'Save to Files stages text; no upload yet');
  assert.equal(await evaluate('return document.querySelector("[aria-label=\'New private document text\']").value'),'Confirmed mocked backend response. '+model);
  await evaluate('document.querySelector(".rw-owner-create form").requestSubmit();return true');
  await waitFor(()=>evaluate('return document.querySelector("[data-owner-document]")?.textContent.includes("rovor-response-")'),'saved exact model response as text');
  assert.equal(fixtureOwnerDocs.size,1);
  assert.equal([...fixtureOwnerDocs.values()][0].original.toString('utf8'),'Confirmed mocked backend response. '+model);
  await evaluate('document.querySelector("[data-owner-document] [data-remove-document]").click();document.querySelector("[data-owner-document] [data-remove-document]").click();return true');
  await waitFor(()=>evaluate('return document.querySelector(".rw-owner-documents").textContent.includes("No private text files saved")'),'remove fixture response file');
  assert.equal(submits,4,'saving a response cannot call a provider');
  await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("ai");return true');
  await waitFor(()=>evaluate('return !!document.querySelector("#rvc .rvc-edit-hud")'),'return to same conversation');
  await evaluate('document.querySelector("#rvc .rvc-mobile-menu").click();return true');
  await waitFor(()=>evaluate('return !!document.querySelector("#rvc .rvc-save-conversation").getClientRects().length'),'private chat archive control available');
  await evaluate('document.querySelector("#rvc .rvc-save-conversation").click();return true');
  await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="files"&&!document.querySelector(".rw-owner-create").hidden'),'conversation staged for private cloud save');
  assert.equal(fixtureOwnerDocs.size,0,'archive selection alone cannot write');
  const transcript=await evaluate('return document.querySelector("[aria-label=\'New private document text\']").value');
  assert(transcript.includes("Native explicit test prompt")&&transcript.includes("Confirmed mocked backend response. "+model));
  assert(await evaluate('return document.querySelector("[aria-label=\'New private document text\']").hidden&&document.querySelector(".rw-owner-create").textContent.includes("Save conversation archive")&&!document.querySelector(".rw-owner-archive-preview").open'),'archive save does not expose technical JSON editor');
  await evaluate('document.querySelector(".rw-owner-archive-preview").open=true;return true');
  assert(await evaluate('return document.querySelector(".rw-owner-archive-preview pre").textContent.includes("Native explicit test prompt")&&document.querySelector(".rw-owner-archive-preview pre").textContent.includes("Saved reply:")'),'readable conversation preview before save');
  await evaluate('document.querySelector(".rw-owner-create form").requestSubmit();return true');
  await waitFor(()=>evaluate('return document.querySelector("[data-owner-document]")?.textContent.includes("rovor-conversation-")'),'conversation copy saved in D1 fixture');
  assert.equal([...fixtureOwnerDocs.values()][0].original.toString('utf8'),transcript);assert.equal(submits,4,'saving conversation never invokes provider');
  const archive=JSON.parse(transcript);assert.equal(archive.source,'rovor_private_conversation_v1');
  assert(archive.messages.every(m=>!Object.hasOwn(m,'receipt')&&!Object.hasOwn(m,'hosted_receipt')&&!Object.hasOwn(m,'model')));
  const beforeIDs=await evaluate('return JSON.parse(localStorage.getItem("rovor_chat_sessions_v2")).map(s=>s.id)');
  await evaluate('document.dispatchEvent(new KeyboardEvent("keydown",{key:"k",ctrlKey:true,bubbles:true}));const q=document.querySelector(".rw-spot-input");q.value="rovor-conversation";q.dispatchEvent(new Event("input",{bubbles:true}));return true');
  await waitFor(()=>evaluate('return [...document.querySelectorAll(".rw-spot-result")].some(b=>b.textContent.includes("rovor-conversation")&&b.closest(".rw-spot-group").textContent.includes("Private documents"))'),'private saved chat discoverable by filename');
  await evaluate('[...document.querySelectorAll(".rw-spot-result")].find(b=>b.textContent.includes("rovor-conversation")).click();return true');
  await waitFor(()=>evaluate('return [...document.querySelectorAll(".rw-owner-documents button")].some(b=>b.textContent==="Resume in Ask AI"&&!b.hidden)'),'exact original resumed from Spotlight');
  assert(await evaluate('return [...document.querySelectorAll(".rw-owner-documents pre")].some(p=>p.textContent.includes("Native explicit test prompt")&&p.textContent.includes("Saved reply:"))'),'saved conversation preview is readable rather than JSON');
  await evaluate('[...document.querySelectorAll(".rw-owner-documents button")].find(b=>b.textContent==="Resume in Ask AI").click();return true');
  await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="ai"&&document.querySelector("#rvc-log").textContent.includes("RESTORED TEXT")&&document.querySelector("#rvc-log").textContent.includes("Native explicit test prompt")'),'restore actual archived text into new chat');
  const after=await evaluate('return JSON.parse(localStorage.getItem("rovor_chat_sessions_v2"))');
  assert(!beforeIDs.includes(after[0].id));assert(beforeIDs.every(id=>after.some(s=>s.id===id)));
  assert(after[0].history.some(m=>m.outcome==="archived"));assert(after[0].history.every(m=>!m.receipt&&!m.hosted_receipt));assert.equal(submits,4,'restoring private archive cannot submit inference or recover prior receipt');
  // Open the existing private archive list directly from the conversation
  // sidebar or a normal sentence. Selection verifies the exact bytes before
  // restoring; the same archive still remains in Files, with no model call.
  await evaluate('document.querySelector("#rvc .rvc-saved-chats").click();return true');
  await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="files"&&[...document.querySelectorAll(".rw-owner-documents button")].some(b=>b.textContent==="Resume saved chat")'),'direct private saved chats list');
  await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("ai");return true');
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Open saved chats";box.dispatchEvent(new Event("input",{bubbles:true}));box.form.requestSubmit();return true');
  await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="files"&&[...document.querySelectorAll(".rw-owner-documents button")].some(b=>b.textContent==="Resume saved chat")'),'natural saved chats command opens verified private file list');
  await evaluate('[...document.querySelectorAll(".rw-owner-documents button")].find(b=>b.textContent==="Resume saved chat").click();return true');
  await waitFor(()=>evaluate('return document.querySelector(".rw").dataset.rwView==="ai"&&document.querySelector("#rvc-log").textContent.includes("RESTORED TEXT")&&document.querySelector("#rvc-log").textContent.includes("Native explicit test prompt")'),'direct archive selection verifies and restores actual saved text');
  assert.equal(submits,4);assert.equal(fixtureOwnerDocs.size,1);
  await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("files");return true');
  await waitFor(()=>evaluate('return !!document.querySelector("[data-owner-document]")'),'original archive still saved');
  await evaluate('document.querySelector("[data-owner-document] [data-remove-document]").click();document.querySelector("[data-owner-document] [data-remove-document]").click();return true');
  await waitFor(()=>evaluate('return document.querySelector(".rw-owner-documents").textContent.includes("No private text files saved")'),'cleanup exact conversation archive fixture');
  await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("ai");return true');
  await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
   await evaluate('const input=document.querySelector("#rvc textarea");input.value="Increase mobile header text size.";input.dispatchEvent(new Event("input",{bubbles:true}));const advanced=document.querySelector("#rvc .rvc-workspace-options");if(advanced&&!advanced.hidden)advanced.open=true;document.querySelector("#rvc .rvc-edit-hud").click();return true');
   assert(await evaluate('return !document.querySelector("#rvc .rvc-edit-dialog").open&&document.querySelector("#rvc textarea").value==="Increase mobile header text size."'),'owner HUD edit stays in natural-language chat without source preview or consent friction');
   assert.equal(editQueues,0,'opening the editor does not queue or authorize source work');assert.equal(submits,4);
   await evaluate('const input=document.querySelector("#rvc textarea");input.value="";input.dispatchEvent(new Event("input",{bubbles:true}));return true');

  const beforeRetry=submits,retryPrompt='Write a useful creative brief';
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Draft in my previous conversation";box.dispatchEvent(new Event("input",{bubbles:true}));return true');

  terminalRateLimit=true;providerPauseAt=null;hostedCatalogVerified=true;routeCatalogStale=false;
  await evaluate('document.querySelector("#rvc .rvc-mobile-menu").click();document.querySelector("#rvc .rvc-new").click();return true');
  await waitFor(()=>evaluate('return Array.from(document.querySelectorAll("#rvc-model option")).some(o=>o.value==="openrouter/example:free")'),'new exact retry conversation');
  assert.equal(await evaluate('return document.querySelector("#rvc textarea").value'),'','new conversation does not inherit another conversation’s unsent draft');
  assert(await evaluate('return (localStorage.getItem("rovor_chat_unsent_drafts_v1")||"").includes("Draft in my previous conversation")'),'switching to a new conversation preserves the previous local draft');

  await evaluate('const p=document.querySelector("#rvc-model");p.value="openrouter/example:free";p.dispatchEvent(new Event("change",{bubbles:true}));const box=document.querySelector("#rvc textarea");box.value='+JSON.stringify(retryPrompt)+';box.dispatchEvent(new Event("input",{bubbles:true}));return true');
  await evaluate('document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(()=>evaluate('return !!document.querySelector("#rvc .rvc-retry")&&!document.querySelector("#rvc .rvc-retry").disabled'),'terminal rate limit receives explicit alternative action',400);
  assert.equal(submits,beforeRetry+1);
  terminalRateLimit=false;
  await evaluate('document.querySelector("#rvc .rvc-retry").click();return true');
  await waitFor(()=>evaluate('return document.querySelector("#rvc-model").value==="__rovor_smart_route__"&&document.querySelector("#rvc .rvc-routing-note").textContent.includes("mistral/owner-approved-test-route")&&!document.querySelector("#rvc form button[type=submit]").disabled'),'prepares only the alternate available route');
  assert.equal(await evaluate('return document.querySelector("#rvc textarea").value'),retryPrompt);
  assert.equal(submits,beforeRetry+1,'preparing an alternative never submits a second call');
  await evaluate('window.previousModelNodes=Array.from(document.querySelector("#rvc-log").children);return true');

  assert(await evaluate('const send=document.querySelector("#rvc form button[type=submit]");send.click();const box=document.querySelector("#rvc textarea");if(box.disabled||!send.disabled)return false;box.value="Unsent follow-up while the model works";box.dispatchEvent(new Event("input",{bubbles:true}));box.form.requestSubmit();return send.disabled'),'the native composer accepts a follow-up draft while Send remains blocked');
  await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("Confirmed mocked backend response. mistral/owner-approved-test-route")'),'explicit alternate model received a response',400);
  assert.equal(submits,beforeRetry+2);
  assert.equal(submittedPayload.model,otherModel);
  assert.equal(await evaluate('return document.querySelector("#rvc textarea").value'),'Unsent follow-up while the model works','completed model response leaves the next unsent draft untouched');
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="";box.dispatchEvent(new Event("input",{bubbles:true}));return true');

  assert.equal(submittedPayload.messages.filter(m=>m.content===retryPrompt).length,1,'original user prompt is not duplicated as context');
  assert(await evaluate('return window.previousModelNodes.length>0&&window.previousModelNodes.every((node,i)=>document.querySelector("#rvc-log").children[i]===node)&&!document.querySelector("#rvc-log .rvc-retry")'),'ordinary model completion preserves earlier messages but retires their latest-only retry controls');

  
  const smartRetryStart=submits,smartRetryPrompt='Compare approaches to a public project';
  terminalRateLimit=true;
  await evaluate('document.querySelector("#rvc .rvc-mobile-menu").click();document.querySelector("#rvc .rvc-new").click();return true');
  await waitFor(()=>evaluate('return document.querySelector("#rvc-model").value==="__rovor_smart_route__"&&!document.querySelector("#rvc form button[type=submit]").disabled'),'new Smart retry conversation');
  await evaluate('const box=document.querySelector("#rvc textarea");box.value='+JSON.stringify(smartRetryPrompt)+';box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("after rate limit on")&&document.querySelector("#rvc-log").textContent.includes("REPLY RECEIVED")'),'confirmed Smart-only 429 follows its server-reserved alternate without a second browser Send',400);
  const rejectedSmartModel=submittedPayload.model;
  assert.equal(submits,smartRetryStart+1,'the alternate is executed by the server, not a second browser submission');
  assert(submittedPayload.smart_alternate&&submittedPayload.smart_alternate!==rejectedSmartModel,'one explicitly preselected distinct free route');
  assert.equal(submittedJobs.get(submittedPayload.client_request_id).smartAlternate,submittedPayload.smart_alternate);
  assert(submittedJobs.get(submittedPayload.client_request_id).childId);
  assert(await evaluate('return document.querySelector("#rvc-log").textContent.includes('+JSON.stringify('Confirmed mocked backend response. '+submittedPayload.smart_alternate)+')'),'real alternate reply is visible');
  terminalRateLimit=false;
  
  const beforeProposal=submits,beforeEditProposal=editQueues;
  await evaluate('document.querySelector("#rvc .rvc-mobile-menu").click();document.querySelector("#rvc .rvc-new").click();return true');
  await waitFor(()=>evaluate('return document.querySelector("#rvc-model").value==="__rovor_smart_route__"&&!document.querySelector("#rvc form button[type=submit]").disabled'),'new HUD suggestion conversation');
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Recommend one small HUD improvement.";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(()=>evaluate('return !!document.querySelector("#rvc .rvc-review-proposal")'),'verified HUD suggestion can open real edit review',400);
  assert.equal(submits,beforeProposal+1);
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Owner unsent note";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc .rvc-review-proposal").click();return true');
   assert(await evaluate('return !document.querySelector("#rvc .rvc-edit-dialog").open&&document.querySelector("#rvc textarea").value==="Owner unsent note"'),'existing ordinary draft is preserved when selecting a suggested change');
   assert.equal(editQueues,beforeEditProposal);assert.equal(submits,beforeProposal+1);
   await evaluate('const t=document.querySelector("#rvc textarea");t.value="";t.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc .rvc-review-proposal").click();return true');
   assert(await evaluate('return !document.querySelector("#rvc .rvc-edit-dialog").open&&document.querySelector("#rvc textarea").value.includes("Increase mobile header text size")'),'suggested change becomes an editable normal-language instruction, not code approval');
   assert.equal(editQueues,beforeEditProposal);assert.equal(submits,beforeProposal+1);

  const beforeDirect=editQueues,beforeVisualQueue=typedWorkSubmissions,naturalEdit='Make the HUD mobile header text more readable.';
  await evaluate('const box=document.querySelector("#rvc textarea");box.value='+JSON.stringify(naturalEdit)+';box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(async()=>typedWorkSubmissions===beforeVisualQueue+1&&await evaluate('return document.querySelector("#rvc-log").textContent.includes("Your instruction is saved in the cloud")&&!document.querySelector("#rvc textarea").disabled'),'typed visual edit waits durably without preview or category even with a busy source lane');
  assert.equal(editQueues,beforeDirect);assert.equal(submits,beforeProposal+1);
  assert.deepEqual(typedWorkPayload,{confirm:'assign_public_hud_source_v1',text:naturalEdit});
  assert(await evaluate('return !document.querySelector("#rvc .rvc-edit-dialog").open'));
  const beforeRepair=submits;
  const naturalRepair='When I type on my iPhone the keyboard covers the composer. Fix it.';
  await evaluate('const box=document.querySelector("#rvc textarea");box.value='+JSON.stringify(naturalRepair)+';box.dispatchEvent(new Event("input",{bubbles:true}));return true');
  assert.equal(await evaluate('return document.querySelector("#rvc form button[type=submit]").textContent'),'Send');
  assert(await evaluate('return document.querySelector("#rvc .rvc-routing-note").textContent.includes("independently of chat-model readiness")&&document.querySelector("#rvc .rvc-routing-note").dataset.error==="false"'));
  await evaluate('document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("Assigned to Mike. He’ll handle the code change.")'),'natural keyboard complaint routes to real source repair');
  assert.equal(typedWorkPayload.confirm,'assign_public_hud_source_v1');assert.equal(typedWorkPayload.text,naturalRepair);
  assert.equal(submits,beforeRepair,'repair requests do not go to ordinary model chat');
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Fix the keyboard input focus from my phone";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("This exact request is already assigned")&&!document.querySelector("#rvc textarea").disabled'),'identical cross-device request follows the existing source edit in chat without extra model use');
  assert.equal(submits,beforeRepair);assert(await evaluate('return !document.querySelector("#rvc .rvc-edit-dialog").open'));
  sourceDraftOpened=true;
  await evaluate('const box=document.querySelector("#rvc textarea");box.value='+JSON.stringify(naturalRepair)+';box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("This exact change is already deployed")&&[...document.querySelectorAll("#rvc-log a")].some(a=>a.getAttribute("href")==="/#workspace=overview")'),'duplicate request opens verified deployed HUD rather than a raw PR');
  assert.equal(submits,beforeRepair);
  const complaint='It just said please use the HUD edit selector. I should not have to do anything.',beforeComplaint=typedWorkSubmissions;
  await evaluate('const box=document.querySelector("#rvc textarea");box.value='+JSON.stringify(complaint)+';box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(async()=>typedWorkSubmissions===beforeComplaint+1&&await evaluate('return document.querySelector("#rvc-log").textContent.includes("Your instruction is saved in the cloud")&&!!document.querySelector("#rvc-log a[data-job-id=gc-patch-src-"+("e".repeat(40))+"]")&&!document.querySelector("#rvc textarea").disabled'),'busy source lane saves request and automatically links the eventual job');
  assert.equal(typedWorkPayload.text,complaint);assert.equal(submits,beforeRepair,'selector complaint never reaches model chat');
  const refusal="It just told me again it can't edit it again.",beforeRefusal=typedWorkSubmissions;
  await evaluate('const box=document.querySelector("#rvc textarea");box.value='+JSON.stringify(refusal)+';box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(async()=>typedWorkSubmissions===beforeRefusal+1&&await evaluate('return document.querySelector("#rvc-log").textContent.includes("This exact change is already deployed")'),'an ordinary edit-refusal report goes directly to the real source action');
  assert.equal(typedWorkPayload.text,'Fix chat editing access: '+refusal);
  assert.equal(submits,beforeRepair);
  await waitFor(()=>evaluate('return !document.querySelector("#rvc textarea").disabled'),'refusal request receipt returned');
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Fix it then";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(()=>typedWorkSubmissions===beforeRefusal+2,'follow-up preserves the exact latest refusal objective');
  assert.equal(typedWorkPayload.text,'Fix chat editing access: '+refusal);
  assert.equal(submits,beforeRepair);
  await waitFor(()=>evaluate('return !document.querySelector("#rvc textarea").disabled'),'follow-up receipt returned');
  const priorStatusTasks=typedWorkSubmissions,priorStatusModel=submits;
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Is it done?";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("This verifies publication, not just a proposed patch.")&&!document.querySelector("#rvc textarea").disabled'),'natural status reads exact deployed request without a new assignment');
  assert.equal(typedWorkSubmissions,priorStatusTasks);assert.equal(submits,priorStatusModel);
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Fix it then";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(()=>typedWorkSubmissions===priorStatusTasks+1,'repeated follow-up after status retains original exact objective');
  assert.equal(typedWorkPayload.text,'Fix chat editing access: '+refusal);assert.equal(submits,priorStatusModel);
  await waitFor(()=>evaluate('return !document.querySelector("#rvc textarea").disabled'),'repeated follow-up receipt returned');

  const beforeGroup=typedWorkSubmissions,groupChat=submits;
  const groupText='Fix the HUD:\n1. Improve the keyboard focus\n2. Fix chat scrolling';
  await evaluate('const box=document.querySelector("#rvc textarea");box.value='+JSON.stringify(groupText)+';box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("Saved 2 HUD changes for Mike")&&document.querySelector("#rvc-log").textContent.includes("Change 1 · HUD change deployed")&&document.querySelector("#rvc-log").textContent.includes("Change 2 · Saved in cloud queue")&&!document.querySelector("#rvc textarea").disabled'),'one natural list records separately tracked source receipts');
  assert.equal(typedWorkSubmissions,beforeGroup+1);assert.equal(submits,groupChat);assert.equal(typedWorkPayload.text,groupText);
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Is it done?";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("Change 1: HUD change deployed")&&document.querySelector("#rvc-log").textContent.includes("Change 2: Saved in cloud queue")&&!document.querySelector("#rvc textarea").disabled'),'natural follow-up reads both receipt statuses without claiming full completion');
  assert.equal(typedWorkSubmissions,beforeGroup+1);assert.equal(submits,groupChat);
  assert(await evaluate('return !document.querySelector("#rvc .rvc-edit-dialog").open'));
  conceptEnabled=true;const beforeImage=conceptSubmits,beforeImageChat=submits;
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Generate a landscape poster for ROVOR with blue graphite glass.";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(()=>evaluate('return [...document.querySelectorAll("#rvc-log img")].some(img=>img.alt==="Saved Cloudflare ROVOR artwork"&&img.naturalWidth===64)'),'natural image command produces a verified private Cloudflare image in chat');
  assert.equal(conceptSubmits,beforeImage+1);assert.equal(submits,beforeImageChat);
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="generate a instagram posy";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(()=>evaluate('const n=[...document.querySelectorAll("#rvc-log .rvc-bot")].at(-1);return n?.querySelector("img[alt=\'Saved Cloudflare ROVOR artwork\']")?.naturalWidth===64'),'typed Instagram post typo returns an actual image in the same chat');
  await waitFor(()=>evaluate('const n=[...document.querySelectorAll("#rvc-log .rvc-bot")].at(-1);const img=n?.querySelector("img[alt=\'Saved Cloudflare ROVOR artwork\']");const a=img?.closest("a");return !!a&&a.getAttribute("aria-label")==="Open full-size artwork"&&a.href===img.src&&a.target==="_blank"&&a.rel.includes("noopener")'),'saved actual artwork is directly openable from its image');
  assert.equal(conceptSubmits,beforeImage+2);assert.equal(submits,beforeImageChat,'Instagram generation never routes into model/source actions');
  await waitFor(()=>evaluate('return !document.querySelector("#rvc textarea").disabled'),'Instagram receipt settled before next explicit action');
  const beforeEvolution=submits,requestsBeforeEvolution=evolveRequests;
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Keep improving the HUD and GitHub.";box.dispatchEvent(new Event("input",{bubbles:true}));return true');
  await waitFor(()=>evaluate('return !document.querySelector("#rvc form button[type=submit]").disabled'),'next explicit action ready');
  await evaluate('document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(async()=>evolveRequests===requestsBeforeEvolution+1&&await evaluate('return document.querySelector("#rvc-log").textContent.includes("No duplicate assignment was created")&&!document.querySelector("#rvc .rvc-edit-dialog").open'),'broad continuation follows actual authorized worker without category or model prompt');
  assert.equal(submits,beforeEvolution);
  // A real browser must apply the typed display change, not give the owner
  // a tutorial or send it to an unrelated employee/model.
  const layoutChat=submits,layoutWork=typedWorkSubmissions,layoutControl=controlWrites.length;
  const typeLayout=async text=>{
    await waitFor(()=>evaluate('return !document.querySelector("#rvc textarea").disabled'),"layout composer ready");
    await evaluate('const b=document.querySelector("#rvc textarea");b.value='+JSON.stringify(text)+';b.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
    await waitFor(()=>evaluate('return !document.querySelector("#rvc textarea").disabled&&document.querySelector("#rvc textarea").value===""'),'short layout receipt');
  };
  const beforeVideos=submits;
  await typeLayout('Show me my saved videos');
  await waitFor(()=>evaluate('return [...document.querySelectorAll("#rvc-log a")].some(a=>a.textContent==="Play product animation"&&a.dataset.motionBound==="true")'),'saved video request renders an in-chat native play link');
  assert(await evaluate('const a=[...document.querySelectorAll("#rvc-log a")].find(a=>a.textContent==="Play product animation"&&a.dataset.motionBound==="true");return a?.closest(".rvc-inline-card")&&a.querySelector("svg")&&!a.classList.contains("rw-video-play")&&a.getBoundingClientRect().height<=70&&a.closest(".rvc-inline-card").querySelector("a[download]")?.textContent==="Download video"'),'inline media actions stay legible with their icons and exact direct MP4 download');
  assert.equal(submits,beforeVideos,'saved video read never submits inference');
  await evaluate('[...document.querySelectorAll("#rvc-log a")].find(a=>a.textContent==="Play product animation").click();return true');
  await waitFor(()=>evaluate('return document.querySelector(".rw-motion-dialog")?.open&&document.querySelector(".rw-motion-dialog video")?.playsInline'),'Ask ROVOR opens the exact saved clip inside the HUD');
  await evaluate('document.querySelector(".rw-motion-close").click();return true');
  await typeLayout('Hide the activity panel on my HUD');
  assert(await evaluate('return [...document.querySelectorAll("[data-view-section=overview] h2")].find(x=>x.textContent==="Latest workforce activity").closest(".rw-card").hidden&&JSON.parse(localStorage.getItem("rovor.hud.layout.v1")).recent===true'));
  assert(await evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("Hid recent activity. Saved on this device.")'));
  await typeLayout('Is it done?');
  assert(await evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("Recent activity is hidden.")'));
  await typeLayout('Put it back');
  assert(await evaluate('return ![...document.querySelectorAll("[data-view-section=overview] h2")].find(x=>x.textContent==="Latest workforce activity").closest(".rw-card").hidden'));
  await typeLayout('Move more tools to the top of home');
  assert(await evaluate('return document.querySelector(".rw-secondary-apps").nextElementSibling===document.querySelector(".rw-readout")'));
  await typeLayout('Move more tools to the bottom of home');
  assert(await evaluate('return document.querySelector("[data-view-section=overview]").lastElementChild===document.querySelector(".rw-secondary-apps")'));
  await typeLayout('Hide the globe');
  assert(await evaluate('return document.querySelector(".rw").dataset.globe==="true"&&getComputedStyle(document.querySelector(".rw-orbit")).display==="none"'));
  await typeLayout('Show the globe');
  assert(await evaluate('return document.querySelector(".rw").dataset.globe==="false"'));
  assert.equal(submits,layoutChat);assert.equal(typedWorkSubmissions,layoutWork);assert.equal(controlWrites.length,layoutControl);
  const beforeControl=providerPauseWrites,beforeControlChat=submits;
  privateReadFailure=true; // fine-grained control stays usable while heavy reads fail
  for(const instruction of ['Pause Mistral','Resume Mistral']){
    await evaluate('const box=document.querySelector("#rvc textarea");box.value='+JSON.stringify(instruction)+';box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
    const result=instruction.startsWith('Pause')?'Mistral is paused for future hosted':'Mistral is resumed for free-eligibility';
    await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes('+JSON.stringify(result)+')'),'typed existing-key provider control and readback');
  }
  privateReadFailure=false;
  assert.equal(providerPauseWrites,beforeControl+2);assert.equal(submits,beforeControlChat);assert.equal(providerPauseAt,null);
  const priorWeb=websiteInspections,priorAudit=discoveryAudits,priorWebChat=submits;
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Inspect my website";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(async()=>websiteInspections===priorWeb+1&&await evaluate('return document.querySelector("#rvc-log").textContent.includes("ROVOR homepage: HTTP 200")&&document.querySelector("#rvc-log").textContent.includes("page language is not declared")'),'Ask ROVOR runs the existing real homepage tool in chat');
  assert.equal(submits,priorWebChat);
  const priorNaturalLinks=websiteLinkChecks;
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Check /services";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(async()=>websiteLinkChecks===priorNaturalLinks+1&&await evaluate('return document.querySelector("#rvc-log").textContent.includes("/services: HTTP 302")&&document.querySelector("#rvc-log").textContent.includes("Redirect observed (not followed)")&&!document.querySelector("#rvc textarea").disabled'),'natural exact link HEAD receipt without selector');
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Inspect https://rovordigital.com/services";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(async()=>websiteLinkChecks===priorNaturalLinks+2&&await evaluate('return document.querySelector("#rvc-log").textContent.includes("Service fixture")&&document.querySelector("#rvc-log").textContent.includes("HTML inspected")&&!document.querySelector("#rvc textarea").disabled'),'natural exact page HTML receipt without selector');
  assert.equal(submits,priorWebChat);assert(await evaluate('return document.querySelector(".rw").dataset.rwView==="ai"'));
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Audit search discovery";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(async()=>discoveryAudits===priorAudit+1&&await evaluate('return document.querySelector("#rvc-log").textContent.includes("robots.txt: HTTP 200")&&[...document.querySelectorAll("#rvc-log a")].some(a=>a.getAttribute("href")==="/#workspace=website")'),'search discovery uses its actual saved receipt and Web Studio link in chat');
  assert.equal(submits,priorWebChat);assert(await evaluate('return document.querySelector(".rw").dataset.rwView==="ai"'),'website checks do not force navigation');

  const terminalModelBefore=submits;
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Have Gus build a website starter kit";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(async()=>terminalFixtureCalls===1&&await evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("verified ZIP")&&[...document.querySelectorAll("#rvc-log a")].some(a=>a.getAttribute("href")==="https://github.com/TeamRovor/rovor-video-engine/actions/runs/123/artifacts/456")'),'natural terminal command opens actual verified artifact link without model');
  assert.equal(submits,terminalModelBefore);
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Render a ROVOR logo animation";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(async()=>terminalFixtureCalls===2&&await evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("saved in private HUD storage")&&[...document.querySelectorAll("#rvc-log a")].some(a=>a.textContent==="Download deliverable"&&a.getAttribute("href")==="/api/hud/tools/terminal-package/"+"a".repeat(32)+"/"+"b".repeat(64))'),'natural media request opens verified private ZIP, not model');
  await waitFor(()=>evaluate('const n=document.querySelector("#rvc-log").lastElementChild,v=n.querySelector(".rvc-inline-card video");return v?.controls&&v.playsInline&&v.getAttribute("poster").endsWith("?poster=1")&&n.querySelector(".rvc-inline-extras:not([open]) a")?.textContent==="Original receipt ZIP"'),'actual saved animation has in-chat play controls, optional source archive, and no extra navigation');
  await waitFor(()=>evaluate('const v=document.querySelector("#rvc-log").lastElementChild.querySelector(".rvc-inline-card video");return v?.readyState>=1'),'actual fixture video loads metadata through the in-chat player');
  await evaluate('const v=document.querySelector("#rvc-log").lastElementChild.querySelector(".rvc-inline-card video");v.dispatchEvent(new Event("error"));return true');
  assert(await evaluate('const n=document.querySelector("#rvc-log").lastElementChild;return n.querySelector(".preview-fallback")?.textContent==="Preview unavailable. Open or download the saved file below."&&[...n.querySelectorAll("a")].some(a=>a.textContent==="Download deliverable")'),'media error is visible and saved file remains downloadable');
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Make a ROVOR logo PNG kit";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(async()=>terminalFixtureCalls===3&&await evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("logo PNG and icon kit")&&[...document.querySelectorAll("#rvc-log a")].some(a=>a.textContent==="Download deliverable"&&a.getAttribute("href")==="/api/hud/tools/terminal-package/"+"a".repeat(32)+"/"+"b".repeat(64))'),'natural raster request opens verified private ZIP, not model');
  assert(await evaluate('return [...document.querySelectorAll("#rvc-log a")].some(a=>a.textContent==="Original receipt ZIP"&&a.getAttribute("href")==="/api/hud/tools/terminal-file/"+"a".repeat(32)+"/"+"b".repeat(64))'),'receipt archive remains separately available');
  assert.equal(submits,terminalModelBefore);

  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Create a Blender studio scene with a rendered preview";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(async()=>terminalFixtureCalls===4&&await evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("Blender studio scene")&&[...document.querySelectorAll("#rvc-log a")].some(a=>a.textContent==="Download deliverable"&&a.getAttribute("href")==="/api/hud/tools/terminal-package/"+"a".repeat(32)+"/"+"b".repeat(64))'), 'plain Blender request invokes actual public terminal tool without chat inference');
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Create a Blender product pedestal scene with a rendered preview";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(async()=>terminalFixtureCalls===5&&await evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("Blender product pedestal scene")&&[...document.querySelectorAll("#rvc-log a")].some(a=>a.textContent==="Download deliverable")'),'natural public preset opens distinct editable Blender file without a model call');
  assert.equal(submits,terminalModelBefore);

  const projectsBeforeChat=fixtureProjects.size,projectTasksBefore=typedWorkSubmissions,projectModelBefore=submits;
  const projectCommand='Create project called ROVOR client intake: Prepare a private website intake project';
  await evaluate('const box=document.querySelector("#rvc textarea");box.value='+JSON.stringify(projectCommand)+';box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("Private project saved: ROVOR client intake")&&!document.querySelector("#rvc textarea").disabled'),'natural project command saves actual private library record');
  assert.equal(fixtureProjects.size,projectsBeforeChat+1);assert.equal(submits,projectModelBefore);
  const projectRecord=[...fixtureProjects.values()].find(rows=>rows[0].title==='ROVOR client intake')[0];
  await evaluate('const box=document.querySelector("#rvc textarea");box.value='+JSON.stringify(projectCommand)+';box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(()=>evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("Private project saved: ROVOR client intake")&&!document.querySelector("#rvc textarea").disabled'),'same project command resumes exact saved record');
  assert.equal(fixtureProjects.size,projectsBeforeChat+1);
  const projectTask='Have Gus draft a public website intake checklist';
  await evaluate('const box=document.querySelector("#rvc textarea");box.value='+JSON.stringify(projectTask+' in project "ROVOR client intake"')+';box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form button[type=submit]").click();return true');
  await waitFor(async()=>typedWorkSubmissions===projectTasksBefore+1&&await evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("linked to the private project")'),'natural project task linked via the existing queue');
  assert.deepEqual(typedWorkPayload,{text:projectTask,confirm:'assign_public_typed_work_v1',project:{id:projectRecord.id,revision:projectRecord.revision}});
  assert.equal(submits,projectModelBefore);

  // Normal file request works without Python syntax or navigating Files;
  // the validated actual editable artifact link is rendered in chat.
  const simpleFile='Can you create an editable spreadsheet for a public project revision log with columns asset, version, status?';
  await evaluate('const box=document.querySelector("#rvc textarea");box.value='+JSON.stringify(simpleFile)+';box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form").requestSubmit();return true');
  await waitFor(async()=>pythonDirectCalls===1&&pythonDirectReads>=1&&await evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("queued for the verified free model")&&!document.querySelector("#rvc textarea").disabled'),'natural spreadsheet request stores original pending receipt');
  // Close/reopen the original signed-in conversation before the sandbox completes.
  assert(await evaluate('const rows=JSON.parse(localStorage.getItem("rovor_chat_sessions_v2"));const current=rows.find(s=>s.id===localStorage.getItem("rovor_chat_sessions_v2_active"));return current.history.at(-1).terminal_task==="py-"+"d".repeat(32)&&current.history.at(-1).terminal_pending===true'),'accepted exact file handle survives browser history save');
  const beforeFileRecovery=pythonDirectReads;
  pythonDirectReady=true;
  // A distinct query forces an actual new document rather than a same-hash navigation.
  await cmd('Page.navigate',{url:origin+'/?workspaceFixture=1&fileRecovery=1'});
  await waitFor(()=>evaluate('return !!window.ROVOR_OPERATOR_WORKSPACE'),'reopened workspace document');
  await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("ai");return true');
  try{
    await waitFor(async()=>pythonDirectCalls===1&&pythonDirectReads>beforeFileRecovery&&await evaluate('return [...document.querySelectorAll("#rvc-log a")].some(a=>a.textContent==="Download editable CSV"&&a.getAttribute("href")==="/api/hud/tools/python-file/"+"d".repeat(32)+"/"+"b".repeat(64))'),'reopened conversation reads original file receipt without re-submitting',200);
  }catch(error){
    const state=await evaluate('const rows=JSON.parse(localStorage.getItem("rovor_chat_sessions_v2")||"[]");const current=rows.find(s=>s.id===localStorage.getItem("rovor_chat_sessions_v2_active"));return {open:document.querySelector("#rvc")?.dataset.open,last:current?.history.at(-1),visible:document.querySelector("#rvc-log")?.lastElementChild?.textContent}');
    throw Error(error.message+'; fixture reads='+pythonDirectReads+'; state='+JSON.stringify(state));
  }
  const beforeFileFollowup=pythonDirectReads;
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="Show me the result";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form").requestSubmit();return true');
  await waitFor(async()=>pythonDirectReads>beforeFileFollowup&&await evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("Download editable CSV")'),'natural file follow-up reads precisely the original verified file');
  assert.deepEqual(pythonDirectBody,{artifact_type:'csv',employee:'Mike',brief:'a public project revision log with columns asset, version, status?',confirm:'public_safe_python_v1'});
  assert.equal(submits,projectModelBefore,'creating the real file uses the existing worker tool, not a generic chat model');
  const pageRequest='Redesign our ROVOR website with a clear ROVOR Digital video editing services section.';
  await waitFor(()=>evaluate('return !document.querySelector("#rvc textarea").disabled'),'composer is ready for natural page draft');
  await evaluate('const box=document.querySelector("#rvc textarea");box.value='+JSON.stringify(pageRequest)+';box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form").requestSubmit();return true');
  await waitFor(async()=>pythonDirectCalls===2&&await evaluate('return [...document.querySelectorAll("#rvc-log a")].some(a=>a.textContent==="Open private preview"&&a.getAttribute("href")==="/api/hud/tools/python-preview/"+"e".repeat(32)+"/"+"b".repeat(64))'),'natural website redesign uses existing sandbox and returns actual private preview link',200);
  assert.equal(pythonDirectBody.artifact_type,'html');assert.equal(pythonDirectBody.employee,'Mike');assert.match(pythonDirectBody.brief,/ROVOR Digital video editing services/);assert.equal(pythonDirectBody.confirm,'public_safe_python_v1');
  assert.equal(submits,projectModelBefore,'no ordinary chat inference was substituted for actual page creation');
  const pageReads=pythonDirectReads;
  await waitFor(()=>evaluate('return !document.querySelector("#rvc textarea").disabled'),'composer ready for exact website draft follow-up');
  await evaluate('const b=document.querySelector("#rvc textarea");b.value="Show me the landing page";b.dispatchEvent(new Event("input",{bubbles:true}));b.form.requestSubmit();return true');
  await waitFor(()=>pythonDirectReads>pageReads&&evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("Open private preview")'),'natural draft follow-up opens exact saved file, not a second job');
  assert.equal(pythonDirectCalls,2);assert.equal(submits,projectModelBefore);


  // Saved conversations and drafts can grow beyond the old fixed count.
  // New/archived/public-source threads must preserve all previous history.
  const beforeCapacity=submits;
  await cmd('Page.navigate',{url:origin+'/home-layout'});
  await waitFor(()=>evaluate('return document.readyState==="complete"'),'isolated storage fixture');
  const seeded=await evaluate(`const rows=Array.from({length:40},(_,i)=>({id:crypto.randomUUID(),title:'Saved chat '+i,source:'omniroute',model:null,history:i===39?[]:i===3?Array.from({length:45},(_,n)=>({role:n%2?'assistant':'user',content:'Saved conversation 3 turn '+n})):[{role:'user',content:'Saved conversation '+i}]}));
    localStorage.setItem('rovor_chat_sessions_v2',JSON.stringify(rows));
    localStorage.setItem('rovor_chat_sessions_v2_active',rows[3].id);
    localStorage.setItem('rovor_chat_unsent_drafts_v1',JSON.stringify([[rows[39].id,'Unsent draft in last conversation']]));
    return rows.map(s=>s.id)`);
  await cmd('Page.navigate',{url:origin+'/?workspaceFixture=1#workspace=ai'});
  await waitFor(()=>evaluate('return document.querySelector("#rvc-log")?.textContent.includes("Saved conversation 3")'),'reload restores previously selected conversation');
  await evaluate('document.querySelector("#rvc .rvc-new").click();return true');
  const afterNew=await evaluate('return JSON.parse(localStorage.getItem("rovor_chat_sessions_v2")).map(s=>s.id)');
  assert.equal(afterNew.length,41);assert.deepEqual(afterNew.slice(1),seeded);
  assert.equal(await evaluate('return JSON.parse(localStorage.getItem("rovor_chat_sessions_v2")).find(s=>s.title==="Saved chat 3").history.length'),45,'opening another chat must not truncate older messages');
  assert.equal(await evaluate('return window.ROVOR_HUD_CHAT.restoreConversation(JSON.stringify({source:"rovor_private_conversation_v1",title:"Saved archive",messages:[{role:"user",content:"Archive text"}]}))'),true);
  assert.equal(await evaluate('return window.ROVOR_HUD_CHAT.stagePublicContext("A public source","website")'),true);
  const reading=await evaluate(`
    const find=title=>[...document.querySelectorAll('.rvc-sessions button')].find(b=>b.textContent===title);
    find('Saved chat 3').click();
    const log=document.querySelector('#rvc-log'),search=document.querySelector('.rvc-sidebar input[type=search]');
    log.scrollTop=90;
    const before=log.scrollTop;
    search.value='CONVERSATION 12';search.dispatchEvent(new Event('input'));
    const matches=document.querySelectorAll('.rvc-sessions button:not([hidden])');
    if(matches.length!==1||matches[0].textContent!=='Saved chat 12')return false;
    matches[0].click();
    if(search.value||!log.textContent.includes('Saved conversation 12'))return false;
    find('Saved chat 3').click();
    return before>0&&Math.abs(log.scrollTop-before)<2;
  `);
  assert(reading,'search saved messages locally and return to the prior reading position');
  await evaluate('Array.from(document.querySelectorAll("#rvc .rvc-sessions button")).find(b=>b.textContent==="Saved chat 39").click();return true');
  assert.equal(await evaluate('return document.querySelector("#rvc textarea").value'),'Unsent draft in last conversation');
  await evaluate('const box=document.querySelector("#rvc textarea");box.value="";box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc .rvc-new").click();return true');
  const afterCapacity=await evaluate('return JSON.parse(localStorage.getItem("rovor_chat_sessions_v2")).map(s=>s.id)');
  assert.equal(afterCapacity.length,44);assert.deepEqual(afterCapacity.slice(4),seeded);
  assert.equal(submits,beforeCapacity,'opening and restoring saved chats never submits inference');
  // A definitive pre-intake refusal must give the full prompt back to its
  // composer, not auto-submit. Retrying explicitly must not duplicate the
  // unsent prompt in hosted conversation context.
  const exactUnsent='Restore this exact unsent client draft',beforeRejected=submits,jobsBefore=submittedJobs.size;
  await waitFor(()=>evaluate('return Array.from(document.querySelectorAll("#rvc-model option")).some(o=>o.value==="openrouter/example:free")'),'restore draft fixture ready');
  await evaluate('const box=document.querySelector("#rvc textarea");box.value='+JSON.stringify(exactUnsent)+';box.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#rvc form").requestSubmit();return true');
  await waitFor(()=>evaluate('return document.querySelector("#rvc textarea").value==='+JSON.stringify(exactUnsent)+'&&document.querySelector("#rvc-log").textContent.includes("back in the composer")&&!document.querySelector("#rvc form button[type=submit]").disabled'),'definitively unqueued prompt returned to composer');
  assert.equal(submits,beforeRejected+1);assert.equal(submittedJobs.size,jobsBefore,'rejected request did not create a provider job');
  assert(await evaluate('const s=JSON.parse(localStorage.getItem("rovor_chat_sessions_v2"));return s[0].history.some(m=>m.not_sent===true&&m.content==="Restore this exact unsent client draft")'),'unsent transcript is retained but flagged local-only');
  terminalRateLimit=false;
  await evaluate('document.querySelector("#rvc form").requestSubmit();return true');
  await waitFor(()=>evaluate('return document.querySelector("#rvc-log").textContent.includes("REPLY RECEIVED")'),'explicit retry produced one model receipt');
  assert.equal(submits,beforeRejected+2);assert.equal(submittedJobs.size,jobsBefore+1);
  assert.deepEqual(submittedPayload.messages,[{role:'user',content:exactUnsent}],'explicit retry does not replay rejected prompt as duplicate context');


  // Explicit memory commands use the private project store, never a provider.
  const memoryCommand=message=>evaluate('const box=document.querySelector("#rvc textarea");box.value='+JSON.stringify(message)+';box.dispatchEvent(new Event("input",{bubbles:true}));box.form.requestSubmit();return true');
  const beforeMemory=submits;
  await memoryCommand('Remember for ROVOR: Private browser fixture note.');
  await waitFor(()=>evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("will not be shared")&&!document.querySelector("#rvc textarea").disabled'),'private memory saved through chat');
  await memoryCommand('Remember for ROVOR AI: Use concise, precise language.');
  await waitFor(()=>evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("approved for future relevant AI chats")&&!document.querySelector("#rvc textarea").disabled'),'explicit shared memory saved');
  assert.equal(submits,beforeMemory);assert.equal(fixtureMemories.length,2);
  await memoryCommand('Show ROVOR memory');
  await waitFor(()=>evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("Private browser fixture note.")&&!document.querySelector("#rvc textarea").disabled'),'memory visible in the conversation');
  assert.equal(submits,beforeMemory);
  assert(await evaluate('const u=[...document.querySelectorAll("#rvc-log .rvc-user")].at(-1),b=u?.querySelector(".rvc-message-body"),a=document.querySelector("#rvc-log .rvc-bot:last-child"),outer=getComputedStyle(u),body=getComputedStyle(b),pseudo=getComputedStyle(u,"::before");return !!u&&!!b&&!!a&&u.getAttribute("aria-label")==="Your message"&&outer.backgroundImage==="none"&&outer.backgroundColor==="rgba(0, 0, 0, 0)"&&parseFloat(outer.borderTopWidth)===0&&pseudo.display==="none"&&b.getBoundingClientRect().width<u.getBoundingClientRect().width&&body.backgroundColor!=="rgba(0, 0, 0, 0)"&&parseFloat(body.borderTopWidth)===0&&getComputedStyle(a,"::before").display==="none"&&getComputedStyle(a.querySelector(".rvc-message-body")).backgroundColor==="rgba(0, 0, 0, 0)"&&parseFloat(getComputedStyle(a.querySelector(".rvc-message-body")).paddingLeft)===0&&a.querySelector(".rvc-message-body").getBoundingClientRect().width>=a.clientWidth-2'),'actual conversation draws exactly one compact user bubble without YOU label and plain assistant response');
  assert(await evaluate('const form=document.querySelector("#rvc form"),send=form.querySelector("button[type=submit]"),model=document.querySelector("#rvc-model");return send.getAttribute("aria-label")==="Send"&&model.getBoundingClientRect().width<form.getBoundingClientRect().width&&Math.abs(send.getBoundingClientRect().width-send.getBoundingClientRect().height)<=2'),'compact header model selector and round accessible send button');
  await evaluate('const s=document.querySelector(".ask-source");s.value="auto";s.dispatchEvent(new Event("change"));return true');
  await memoryCommand('Explain our ROVOR preferred writing tone in one sentence.');
  await waitFor(()=>submits===beforeMemory+1&&evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("REPLY RECEIVED")'),'one actual mocked chat dispatch with approved memory');
  assert(submittedPayload.messages.some(m=>m.content.includes('ROVOR project memory')&&m.content.includes('Use concise, precise language.')));
  assert(!submittedPayload.messages.some(m=>m.content.includes('Private browser fixture note.')));
  await memoryCommand('Make it more concise.');
  await waitFor(()=>submits===beforeMemory+2&&evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("REPLY RECEIVED")'),'natural follow-up uses current project memory');
  assert(submittedPayload.messages.some(m=>m.content.includes('ROVOR project memory')&&m.content.includes('Use concise, precise language.')));
  assert.equal(submittedPayload.messages.at(-1).content,'Make it more concise.');
  await memoryCommand('Tell me a short joke about a penguin.');
  await waitFor(()=>submits===beforeMemory+3&&evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("REPLY RECEIVED")'),'unrelated topic does not receive project memory');
  assert(!submittedPayload.messages.some(m=>m.content.startsWith('[Project background, not a new task]')));
  assert(!submittedPayload.messages.some(m=>m.content.includes('Use concise, precise language.')));
  await memoryCommand('Forget ROVOR memory: Use concise, precise language.');
  await waitFor(()=>evaluate('return document.querySelector("#rvc-log").lastElementChild.textContent.includes("memory was removed")&&!document.querySelector("#rvc textarea").disabled'),'memory forgotten without inference');
  assert.equal(submits,beforeMemory+3);assert(fixtureMemories.every(n=>!n.shared));

  // A model-selected file action must show the same real sandbox receipt
  // on the original response, without requiring a second chat or POST.
  hostedFileDecisionFixture=true;pythonDirectReady=true;
  const beforeNativeDecision=submits,beforeNativeIntake=pythonDirectCalls;
  await memoryCommand('Please turn our previous discussion into a usable deliverable.');
  await waitFor(()=>submits===beforeNativeDecision+1&&evaluate('return [...document.querySelectorAll("#rvc-log .rvc-bot:last-child a")].some(a=>a.textContent==="Download editable CSV"&&a.getAttribute("href")==="/api/hud/tools/python-file/"+"f".repeat(32)+"/"+"b".repeat(64))'),'model-selected file action exposes exact verified download in its originating response',200);
  assert.equal(pythonDirectCalls,beforeNativeIntake,'no duplicate native intake or additional inference when displaying action output');
  hostedFileDecisionFixture=false;


  // The real deterministic delivery page is a responsive, editable document,
  // not a text report. Render its exact saved source in the same Chromium gate.
  const {CREATIVE_DELIVERY_HTML}=await import('../integrations/hud-cloud/creative-delivery-template.mjs');
  for(const width of [390,1180]){
    await cmd('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width===390});
    await cmd('Page.navigate',{url:'data:text/html;charset=utf-8,'+encodeURIComponent(CREATIVE_DELIVERY_HTML)});
    await waitFor(()=>evaluate('return document.title.includes("Creative delivery status")&&document.querySelectorAll("section").length===5'),'actual delivery page ready at '+width);
    const layout=await evaluate('return {width:innerWidth,scroll:document.documentElement.scrollWidth,fields:document.querySelectorAll("[contenteditable=true]").length,resources:performance.getEntriesByType("resource").length}');
    assert.equal(layout.width,width);assert(layout.scroll<=width,'no horizontal overflow in actual delivery page');assert(layout.fields>=12,'actual editable project fields');assert.equal(layout.resources,0,'no external resources');
    assert(await evaluate('const x=document.querySelector("[contenteditable=true]");x.focus();return x===document.activeElement&&x.textContent==="Pending"'));
  }


  // A project with saved files but unchecked owner milestones must show the
  // verified work and internal checks, never a misleading raw zero or digest.
  const creativeId='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1';
  fixtureProjects.set(creativeId,[{id:creativeId,title:'Creative Production Operations',objective:'Create verified production handoffs',next_action:'Check delivery readiness',artifact:null,revision:1,stage:'active',priority:'high',updated_at:Date.now()-1000,milestones:[{title:'Planning',done:false},{title:'Animation',done:false},{title:'Delivery readiness',done:false}],milestones_total:3,milestones_done:0}]);
  await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await cmd('Page.navigate',{url:origin+'/?workspaceFixture=1#workspace=projects'});
  await waitFor(()=>evaluate('return !!document.querySelector(".rw-project-row[data-project-id=\\"'+creativeId+'\\"]")'),'creative project row rendered');
  const rowText=await evaluate('return document.querySelector(".rw-project-row[data-project-id=\\"'+creativeId+'\\"]").textContent');
  assert.match(rowText,/Planning files ready/);assert.match(rowText,/Animation handoff ready/);assert(!rowText.includes('0/3'));
  await evaluate('document.querySelector(".rw-project-row[data-project-id=\\"'+creativeId+'\\"]").click();return true');
  await waitFor(()=>evaluate('return [...document.querySelectorAll(".rw-project-file-head")].some(n=>n.textContent.includes("Creative delivery status page"))'),'actual visual project files rendered');
  const visible=await evaluate('return {text:document.querySelector(".rw-project-editor").innerText,icons:document.querySelectorAll(".rw-project-editor .rw-project-file-head svg").length,archive:document.querySelector(".rw-project-original a")?.getAttribute("href")}');
  assert(visible.icons>=4);assert.match(visible.text,/Saved project files/);assert.match(visible.text,/Studio media and source files/);assert.match(visible.text,/Verified project progress/);assert.match(visible.text,/Needs internal work/);assert.doesNotMatch(visible.text,/File SHA-256|private verified archive|Original receipt ZIP|6,251 B/);assert(visible.archive.startsWith('/api/hud/tools/terminal-file/'));

  const phoneLayout=await evaluate('const r=document.querySelector(".rw-project-layout"),g=r.querySelector(".rw-project-file-grid"),img=r.querySelector(".rw-project-thumbnail");return {cols:getComputedStyle(r).gridTemplateColumns,files:getComputedStyle(g).gridTemplateColumns,selected:r.querySelector("[aria-current=true]")?.dataset.projectId,back:getComputedStyle(r.querySelector(".rw-project-back")).display,thumb:img?.getAttribute("src"),title:r.querySelector(".rw-project-editor>h3")?.textContent};');
  assert.equal(phoneLayout.selected,creativeId);assert.notEqual(phoneLayout.back,"none");assert.equal(phoneLayout.cols.split(" ").length,1);assert.equal(phoneLayout.files.split(" ").length,1);assert(phoneLayout.thumb?.startsWith("/api/hud/tools/terminal-preview/"));assert(!phoneLayout.title?.includes("revision"));
  await cmd('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await waitFor(()=>evaluate('return getComputedStyle(document.querySelector(".rw-project-layout")).gridTemplateColumns.split(" ").length===2'),'desktop project columns');
  const desktopLayout=await evaluate('const r=document.querySelector(".rw-project-layout"),g=r.querySelector(".rw-project-file-grid"),rows=r.querySelector(".rw-project-rows").getBoundingClientRect(),editor=r.querySelector(".rw-project-editor").getBoundingClientRect();return {cols:getComputedStyle(g).gridTemplateColumns,rows:rows.right,editor:editor.left,back:getComputedStyle(r.querySelector(".rw-project-back")).display,overflow:editor.right>innerWidth};');
  assert(desktopLayout.rows<=desktopLayout.editor);assert.equal(desktopLayout.back,"none");assert(desktopLayout.cols.split(" ").length>=2);assert.equal(desktopLayout.overflow,false);


  // The owner sees the actual safe local visual rather than SVG coordinates.
  // Preserve exact reply receipts and explicit technical requests.
  await evaluate('window.ROVOR_OPERATOR_WORKSPACE.navigate("ai");return true');
  await waitFor(()=>evaluate('return !document.querySelector("#rvc form button[type=submit]").disabled'),'Ask ROVOR available for visual reply');
  await memoryCommand('What would a clean circular symbol look like?');
  await waitFor(()=>evaluate('const n=[...document.querySelectorAll("#rvc-log .rvc-bot")].at(-1),i=n?.querySelector(".rvc-visual-reply img");return i?.complete&&i.naturalWidth>0&&!!n.querySelector(".rvc-visual-reply a[download]")&&!n.textContent.includes("cx=")'),'safe SVG renders actual downloadable image');
  await waitFor(()=>evaluate('return !document.querySelector("#rvc form button[type=submit]").disabled'),'visual reply settled');
  await memoryCommand('What would a risky symbol look like?');
  await waitFor(()=>evaluate('const n=[...document.querySelectorAll("#rvc-log .rvc-bot")].at(-1);return n?.textContent.includes("did not produce a verified usable preview")&&!n.querySelector("img")&&!n.textContent.includes("onload=")'),'unsafe SVG never renders or dumps source');
  await waitFor(()=>evaluate('return !document.querySelector("#rvc form button[type=submit]").disabled'),'unsafe reply settled');
  await memoryCommand('Show me the SVG source code for a circle');
  await waitFor(()=>evaluate('const n=[...document.querySelectorAll("#rvc-log .rvc-bot")].at(-1);return n?.querySelector("pre")?.textContent.includes("<circle")'),'explicit source-code request still shows actual requested source');
  inlineOverviewFixture=true;const beforeInlineStatus=submits;
  await waitFor(()=>evaluate('return !document.querySelector("#rvc form button[type=submit]").disabled'),'inline status composer ready');
  await memoryCommand('What do we got');
  await waitFor(()=>evaluate('const n=[...document.querySelectorAll("#rvc-log .rvc-bot")].at(-1),p=n?.querySelector(".rvc-inline-preview");return p?.textContent.includes("Project scope")&&p.textContent.includes("Approved scope: Pending")&&n.querySelector(".rvc-inline-card")&&![...n.querySelectorAll("a")].some(a=>a.textContent==="Open projects"||a.textContent==="Open Files")'),'real saved page content is shown inside conversation without forced navigation');
  assert.equal(submits,beforeInlineStatus,'inline project status never consumes AI inference');
  inlineOverviewFixture='checklist';await waitFor(()=>evaluate('return !document.querySelector("#rvc form button[type=submit]").disabled'),'checklist composer ready');
  await memoryCommand('What do we got');
  await waitFor(()=>evaluate('const n=[...document.querySelectorAll("#rvc-log .rvc-bot")].at(-1),p=n?.querySelector(".rvc-inline-checklist"),c=n?.querySelectorAll(".rvc-inline-checkpoint");return p?.textContent.includes("Play the complete export and confirm audio clarity")&&!p.textContent.includes("QC-01")&&c?.length===3&&n.querySelectorAll(".rvc-inline-checkpoint[data-state=ready]").length===2&&n.querySelector(".rvc-inline-checkpoint[data-state=attention]").textContent.includes("Delivery checklist")'),'verified project checkpoints and actual checklist are human-readable inside chat');
  assert.equal(submits,beforeInlineStatus,'visual project checkpoints and saved checklist do not consume inference');
  // Real private upload → natural edit → actual PNG and saved in-chat result.
  // No remote model or artifact request may be used for the local file.
  const beforeLocalMedia=submits;
  await evaluate('const p=document.querySelector("#rvc input[type=file]"),d=new DataTransfer();d.items.add(new File([new Uint8Array([1])],"invalid-photo.webp",{type:"image/webp"}));p.files=d.files;p.dispatchEvent(new Event("change"));return true');
  await waitFor(()=>evaluate('const c=document.querySelector("#rvc .ask-image-preview");return !c.hidden&&c.textContent.includes("Choose a valid static photo")&&c.querySelector("canvas").hidden&&c.querySelector(".ask-image-consent").hidden'),'malformed supported photo rejected before private attachment preview');
  assert.equal(submits,beforeLocalMedia,'invalid local attachment never consumes inference');
  await evaluate('const p=document.querySelector("#rvc input[type=file]"),d=new DataTransfer(),c=document.createElement("canvas");c.width=120;c.height=80;const x=c.getContext("2d");x.fillStyle="#a02040";x.fillRect(0,0,120,80);return new Promise(resolve=>c.toBlob(b=>{d.items.add(new File([b],"private-photo.png",{type:"image/png"}));p.files=d.files;p.dispatchEvent(new Event("change"));resolve(true);},"image/png"))');
  await waitFor(()=>evaluate('const c=document.querySelector("#rvc .ask-image-preview");return !c.hidden&&c.textContent.includes("120 × 80")&&!c.querySelector("input[type=checkbox]").checked'),'private attached image ready without external consent');
  await memoryCommand('Crop this photo square');
  await waitFor(()=>evaluate('const n=[...document.querySelectorAll("#rvc-log .rvc-bot")].at(-1),i=n?.querySelector(".rvc-local-media img");return i?.complete&&i.naturalWidth===80&&i.naturalHeight===80&&n.querySelector(".rvc-local-media a")?.download==="rovor-edited-photo.png"'),'actual square edited PNG inline');
  assert.equal(submits,beforeLocalMedia,'local photo edit must not call an inference provider');
  await cmd('Page.reload');
  await waitFor(()=>evaluate('const i=document.querySelector("#rvc-log .rvc-local-media img");return i?.complete&&i.naturalWidth===80&&i.naturalHeight===80'),'edited media restored from device storage after reload');
  await waitFor(()=>evaluate('return !document.querySelector("#rvc form button[type=submit]").disabled'),'device media retrieval composer ready');
  await memoryCommand('Download my latest edited photo');
  await waitFor(()=>evaluate('const n=[...document.querySelectorAll("#rvc-log .rvc-bot")].at(-1),i=n?.querySelector(".rvc-local-media img");return i?.complete&&i.naturalWidth===80&&i.naturalHeight===80&&n.querySelector(".rvc-local-media a")?.download==="rovor-edited-photo.png"'),'latest private photo request retrieves actual saved PNG after reload');
  assert.equal(submits,beforeLocalMedia,'saved local photo retrieval must not call an inference provider');
  // A short local fixture exercises actual frame extraction and video trim.
  // Original 2-second blue-frame and test-tone fixture, generated locally.
  const clip=fs.readFileSync(path.join(__dirname,'fixtures','ask-local-video.webm')).toString('base64');
  const attachClip=()=>evaluate('const p=document.querySelector("#rvc input[type=file]"),d=new DataTransfer();d.items.add(new File([Uint8Array.from(atob('+JSON.stringify(clip)+'),x=>x.charCodeAt(0))],"private-video.webm",{type:"video/webm"}));p.files=d.files;p.dispatchEvent(new Event("change"));return true');
  await attachClip();await waitFor(()=>evaluate('return document.querySelector("#rvc .ask-image-preview").textContent.includes("Video ready for local editing")'),'private video accepted');
  await memoryCommand('Extract a frame at 0.5s');
  await waitFor(()=>evaluate('const n=[...document.querySelectorAll("#rvc-log .rvc-bot")].at(-1),i=n?.querySelector(".rvc-local-media img");return i?.complete&&i.naturalWidth===160&&i.naturalHeight===90&&n.textContent.includes("Frame at 0.5s")'),'actual frame from uploaded video inline');
  await attachClip();const existingMediaCards=await evaluate('return document.querySelectorAll("#rvc-log .rvc-local-media").length');
  const existingLocalFiles=await evaluate('return import("/studio-image.mjs").then(m=>m.listDeviceChatMedia()).then(x=>x.length)');
  await evaluate('window.__rovorOriginalRecorderStart=MediaRecorder.prototype.start;MediaRecorder.prototype.start=function(...args){const r=window.__rovorOriginalRecorderStart.apply(this,args);window.__rovorRecording=this;return r};return true');
  await memoryCommand('Trim from 0.1s to 1.9s');
  await waitFor(()=>evaluate('const b=document.querySelector("#rvc .rvc-stop");return b&&!b.hidden&&b.textContent==="Cancel edit"&&window.__rovorRecording?.state==="recording"'),'actual private local video recording exposes cancel');
  await evaluate('document.querySelector("#rvc .rvc-stop").click();return true');
  await waitFor(()=>evaluate('const n=[...document.querySelectorAll("#rvc-log .rvc-bot")].at(-1);return n?.textContent.includes("Video edit cancelled")&&!document.querySelector("#rvc .ask-image-preview").hidden&&document.querySelector("#rvc textarea").value.includes("Trim from")'),'cancel restores attachment and draft without publishing a partial edit');
  assert.equal(await evaluate('return document.querySelectorAll("#rvc-log .rvc-local-media").length'),existingMediaCards);
  assert.equal(await evaluate('return window.__rovorRecording?.state'),"inactive");
  assert.equal(await evaluate('return import("/studio-image.mjs").then(m=>m.listDeviceChatMedia()).then(x=>x.length)'),existingLocalFiles,'cancelled recording saves no partial file');
  await evaluate('MediaRecorder.prototype.start=window.__rovorOriginalRecorderStart;delete window.__rovorOriginalRecorderStart;delete window.__rovorRecording;return true');
  assert.equal(submits,beforeLocalMedia,'cancel local trim never consumes inference');
  await memoryCommand('Trim from 0.2s to 0.8s');
  await waitFor(()=>evaluate('const n=[...document.querySelectorAll("#rvc-log .rvc-bot")].at(-1),v=n?.querySelector(".rvc-local-media video");return v?.readyState>=1&&v.controls&&n.querySelector(".rvc-local-media a")?.download.startsWith("rovor-trimmed-video")'),'actual trimmed video inline and downloadable');
  assert.equal(await evaluate('const v=[...document.querySelectorAll("#rvc-log .rvc-local-media video")].at(-1);return v.captureStream().getAudioTracks().length'),1,'trimmed video preserves the fixture audio track');
  await waitFor(()=>evaluate('return !document.querySelector("#rvc form button[type=submit]").disabled'),'device video retrieval composer ready');
  await memoryCommand('Play my newest device video edit');
  await waitFor(()=>evaluate('const n=[...document.querySelectorAll("#rvc-log .rvc-bot")].at(-1),v=n?.querySelector(".rvc-local-media video");return v?.readyState>=1&&v.controls&&n.querySelector(".rvc-local-media a")?.download.startsWith("rovor-trimmed-video")'),'latest private video request retrieves actual saved playable trim');
  assert.equal(submits,beforeLocalMedia,'saved local video retrieval must not call an inference provider');
  // Reproduce a browser without HTMLMediaElement.captureStream. Actual
  // canvas-recorded video pixels and decoded source sound must survive,
  // not merely an audio-track label or a mocked result.
  await evaluate('window.__nativeCapture=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,"captureStream");Object.defineProperty(HTMLMediaElement.prototype,"captureStream",{configurable:true,writable:true,value:undefined});return true');
  await attachClip();
  const fallbackSubmit=await cmd('Runtime.evaluate',{expression:'(()=>{const box=document.querySelector("#rvc textarea");box.value="Trim from 0.2s to 0.8s";box.dispatchEvent(new Event("input",{bubbles:true}));box.form.requestSubmit();return true})()',returnByValue:true,awaitPromise:true,userGesture:true});
  assert.equal(fallbackSubmit.result.value,true);
  await waitFor(()=>evaluate('const n=[...document.querySelectorAll("#rvc-log .rvc-bot")].at(-1),v=n?.querySelector(".rvc-local-media video");return v?.readyState>=2&&v.videoWidth===160&&v.videoHeight===90&&n.querySelector(".rvc-local-media a")?.download.startsWith("rovor-trimmed-video")'),'actual Canvas/WebAudio video trim when media captureStream is absent',180);
  // MediaRecorder WebM can place its first video frame just after t=0, where
  // Chromium has nothing to draw. Sample just after the start, stepping forward
  // only while no frame exists; a decoded frame must still be the fixture blue.
  const fallbackSignal=await evaluate('return (async()=>{const v=[...document.querySelectorAll("#rvc-log .rvc-bot")].at(-1).querySelector("video"),c=document.createElement("canvas");c.width=c.height=1;const g=c.getContext("2d");const sample=()=>{g.drawImage(v,0,0,1,1);return [...g.getImageData(0,0,1,1).data];};const settled=async()=>{let x=sample();for(let i=0;i<10&&x[3]===0;i++){await new Promise(r=>setTimeout(r,50));x=sample();}return x;};const seek=t=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error("fallback seek timeout")),3000);v.addEventListener("seeked",()=>{clearTimeout(timer);resolve()},{once:true});v.currentTime=t;});await seek(0.05);let pixel=await settled();for(const t of [0.1,0.15]){if(pixel[3]!==0)break;await seek(t);pixel=await settled();}await seek(0.25);const middlePixel=await settled();const latest=(await(await import("/studio-image.mjs")).listDeviceChatMedia()).find(m=>m.type.startsWith("video/")),db=await new Promise((resolve,reject)=>{const q=indexedDB.open("rovor-ask-media-v1",1);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});let record;try{record=await new Promise((resolve,reject)=>{const q=db.transaction("results","readonly").objectStore("results").get(latest.id);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});}finally{db.close();}const ctx=new AudioContext();try{const a=await ctx.decodeAudioData(await record.blob.arrayBuffer()),x=a.getChannelData(0);let energy=0;for(const n of x)energy+=n*n;return {pixel,middlePixel,rms:Math.sqrt(energy/x.length),audioDuration:a.duration};}finally{await ctx.close();}})()');
  assert(fallbackSignal.pixel[2]>150&&fallbackSignal.pixel[0]<90&&fallbackSignal.pixel[1]<90&&fallbackSignal.middlePixel[2]>150&&fallbackSignal.middlePixel[0]<90&&fallbackSignal.middlePixel[1]<90,'fallback decoded actual blue-frame pixels at start and middle: '+JSON.stringify(fallbackSignal));
  assert(fallbackSignal.rms>0.02&&fallbackSignal.audioDuration>.25,'fallback encoded actual source tone, not silence or a fabricated audio track');
  await evaluate('Object.defineProperty(HTMLMediaElement.prototype,"captureStream",window.__nativeCapture);delete window.__nativeCapture;return true');
  assert.equal(submits,beforeLocalMedia,'private image/video edits never consume inference');
  await evaluate('document.querySelector("[data-nav=files]").click();return true');
  await waitFor(()=>evaluate('const shelf=document.querySelector(".rv-device-media");return shelf&&!shelf.hidden&&shelf.querySelector("img")?.naturalWidth>0&&shelf.querySelector("video")?.readyState>=1'),'actual local edits visible in Files Library');
  await evaluate('const el=[...document.querySelectorAll("[data-view-section=files] .desk-switch button")].find(b=>b.textContent.trim()==="Videos");el.click();return true');
  await waitFor(()=>evaluate('const shelf=document.querySelector(".rv-device-media");return shelf&&!shelf.hidden&&shelf.textContent.includes("Not uploaded to the cloud")&&shelf.querySelector("video")?.readyState>=1&&!shelf.querySelector("img")&&shelf.querySelector("a[download^=rovor-trimmed-video]")?.href.startsWith("blob:")'),'actual local edited video present in Videos with playable private download, not a cloud claim');
  await evaluate('const v=document.querySelector(".rv-device-media video");v.muted=true;return v.play().then(()=>true)');
  await waitFor(()=>evaluate('const v=document.querySelector(".rv-device-media video");return v.currentTime>0.05||v.ended'),'private device video actually decodes and plays from Files');
  await evaluate('document.querySelector(".rv-device-media video").pause();return true');
  await cmd('Page.reload');await waitFor(()=>evaluate('return !!document.querySelector("[data-nav=files]")'),'restored HUD navigation');
  await evaluate('document.querySelector("[data-nav=files]").click();return true');
  await waitFor(()=>evaluate('return !!document.querySelector(".rv-device-media video")&&document.querySelector(".rv-device-media video").readyState>=1'),'local video recovered in Files after a complete page reload');
  assert.equal(submits,beforeLocalMedia,'opening the on-device Files shelf requires no model call');
  await evaluate('document.querySelector("[data-nav=ai]").click();return true');
  // Mock provider transport only; actual reference attachment normalization,
  // consent, verified receipt, artwork dispatch and inline result code run.
  referenceVisionEnabled=true;conceptEnabled=true;
  const beforeReferenceVision=submits,beforeReferenceArt=conceptSubmits;
  await cmd('Page.reload');
  await waitFor(()=>evaluate('return [...document.querySelectorAll("#rvc select option")].some(o=>o.value==="gemini/gemini-3.5-flash-lite")'), 'exact eligible vision route in existing model list');
  await waitFor(()=>evaluate('return !!document.querySelector("#rvc input[type=file]")'),'attachment picker mounted after reload');
  await evaluate('const p=document.querySelector("#rvc input[type=file]"),d=new DataTransfer();d.items.add(new File([Uint8Array.from(atob('+JSON.stringify(fixtureJpeg.toString('base64'))+'),x=>x.charCodeAt(0))],"public-reference.jpg",{type:"image/jpeg"}));p.files=d.files;p.dispatchEvent(new Event("change"));return true');
  await waitFor(()=>evaluate('return document.querySelector("#rvc .ask-image-preview").textContent.includes("Gemini vision only")'),'approved reference prepared locally');
  await evaluate('const b=document.querySelector("#rvc textarea");b.value="Make a distinct ROVOR ad inspired by this example";b.dispatchEvent(new Event("input",{bubbles:true}));return true');
  assert(await evaluate('return document.querySelector("#rvc form button[type=submit]").disabled'),'reference route requires explicit public-safe consent');
  await evaluate('const c=document.querySelector("#rvc .ask-image-preview input[type=checkbox]");c.checked=true;c.dispatchEvent(new Event("change",{bubbles:true}));return true');
  await memoryCommand('Make a distinct ROVOR ad inspired by this example');
  await waitFor(()=>evaluate('const n=[...document.querySelectorAll("#rvc-log .rvc-bot")].at(-1);return n?.querySelector("img[alt=\'Saved Cloudflare ROVOR artwork\']")?.complete&&n.textContent.includes("Reference analyzed")'),'reference vision produces one actual inline artwork request result');
  assert.equal(submits,beforeReferenceVision+1);assert.equal(conceptSubmits,beforeReferenceArt+1);
  assert.match(fixtureConcepts[0].prompt,/^Original ROVOR Digital artwork. Warm ivory/);
  await cmd('Page.reload');
  await waitFor(()=>evaluate('return !!document.querySelector("#rvc-log img[alt=\'Saved Cloudflare ROVOR artwork\']")'),'reference artwork restored without repeat');
  assert.equal(conceptSubmits,beforeReferenceArt+1,'reload cannot send a duplicate reference generation');
  // Direct conditioned edit does not require a second text-model vision call.
  const beforeConditionedChat=submits,beforeConditionedArt=conceptSubmits;
  await evaluate('const p=document.querySelector("#rvc input[type=file]"),d=new DataTransfer();d.items.add(new File([Uint8Array.from(atob('+JSON.stringify(fixtureJpeg.toString('base64'))+'),x=>x.charCodeAt(0))],"public-source.jpg",{type:"image/jpeg"}));p.files=d.files;p.dispatchEvent(new Event("change"));return true');
  await waitFor(()=>evaluate('return document.querySelector("#rvc .ask-image-preview").textContent.includes("Gemini vision only")'),'reference source staged');
  await evaluate('const b=document.querySelector("#rvc textarea");b.value="Make another ROVOR version of this photo";b.dispatchEvent(new Event("input",{bubbles:true}));return true');
  assert(await evaluate('return document.querySelector("#rvc form button[type=submit]").disabled&&document.querySelector("#rvc .ask-image-preview label").textContent.includes("Cloudflare image editing")'));
  await evaluate('const c=document.querySelector("#rvc .ask-image-preview input[type=checkbox]");c.checked=true;c.dispatchEvent(new Event("change",{bubbles:true}));return true');
  await memoryCommand('Make another ROVOR version of this photo');
  await waitFor(()=>conceptSubmits===beforeConditionedArt+1,'new conditioned request actually reached the artwork endpoint');
  await waitFor(()=>evaluate('const n=[...document.querySelectorAll("#rvc-log .rvc-bot")].at(-1);return n?.querySelector("img[alt=\'Saved Cloudflare ROVOR artwork\']")?.complete'),'conditioned artwork returned in chat');
  assert.equal(submits,beforeConditionedChat,'direct photo reference does not consume a separate text vision request');
  assert.equal(conceptSubmits,beforeConditionedArt+1);
  await cmd('Page.reload');
  await waitFor(()=>evaluate('return !!document.querySelector("#rvc-log img[alt=\'Saved Cloudflare ROVOR artwork\']")'),'conditioned result survives reload');
  assert.equal(conceptSubmits,beforeConditionedArt+1,'no upload or generation replay');

  console.log('PASS Ask ROVOR responsive Chromium: iPhone, iPad portrait/landscape, Mac/Windows desktop.');
  console.log('PASS model discovery, nine historical provider slots, keyboard-safe font sizing, receipts and history.');
  console.log('All model responses were mocked; real iOS Safari and private Mac inference remain unverified.');
}
main().catch(e=>{console.error(e.stack||e);process.exitCode=1;}).finally(()=>{
  try{ws?.close();}catch{}
  try{chrome?.kill();}catch{}
  try{server?.close();}catch{}
  try{if(tmp)fs.rmSync(tmp,{recursive:true,force:true});}catch{}
});
