import test from 'node:test';
import assert from 'node:assert/strict';
import {groundedIntent} from '../dashboard/command-center/native-v8-9/chat-read-intents.mjs';
import {readGroundedWorkspace} from '../dashboard/command-center/native-v8-9/chat-private-read-tools.mjs';
import {installChatViewport} from '../dashboard/command-center/native-v8-9/chat-viewport.mjs';

const now=Date.UTC(2026,11,28,5,45);
function fixture(){
 const workforce={source:'existing_cloudflare_hud_gemini_workforce',enabled:true,mac_required:false,items:[],
  hosted_presence:{source:'authenticated_private_hosted_policy',last_contact_at:now-1000,contact_fresh:true},
  admission:{source:'read_only_private_D1',observed_at:now,queued_jobs:0,running_or_uncertain:0,pending_reviews:13,
   rolling_day_attempts:29,rolling_day_limit:48,background_attempts:24,background_attempt_limit:24,
   priority_reserve_active:true,priority_queued_jobs:0,earliest_background_slot_at:now+60000}};
 const projects={source:'private_d1_project_library',observed_at:now,items:[
  {title:'Archived work',stage:'closed',priority:'high'},{title:'New draft',priority:'normal',stage:'draft'},
  {title:'Prepare launch',priority:'high',stage:'active',milestones_done:1,milestones_total:3}]};
 const paths=[];
 const get=async(path,options)=>{
  assert.equal(options.method,'GET');assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');
  paths.push(path);
  if(path==='/api/hud/workforce/status')return Response.json(workforce);
  if(path==='/api/hud/projects')return Response.json(projects);
  if(path.endsWith('/route-admission'))return Response.json({source:'private_hosted_route_admission',observed_at:now,mac_required:false,providers:[{provider:'groq',selectable_routes:1}]});
  return new Response('',{status:503});
 };
 return {workforce,projects,paths,ask:q=>readGroundedWorkspace(groundedIntent(q),get,now)};
}
test('decision questions use two private reads, no catalog, model, or dispatch',async()=>{
 for(const q of ['What’s next?','What needs my attention?','Give me an executive briefing','What is blocking us?']){
  const {ask,paths}=fixture(),r=await ask(q);
  assert.deepEqual(paths,['/api/hud/workforce/status','/api/hud/projects']);
  assert.doesNotMatch(r.brief,/13 results await review|owner review|review queue/);assert.match(r.brief,/24 of 24/);
  assert.match(r.brief,/Next eligible/);assert.match(r.brief,/Prepare launch · 1\/3/);
  assert.doesNotMatch(r.brief,/Archived|New draft|will start/);assert.equal(r.links[0].href,'/#workspace=projects');
 }
 for(const q of ['Fix this','Assign every employee a job','What should I focus on when editing a video?','Do not show a briefing'])assert.equal(groundedIntent(q),null);
});
test('standard overview retains provider proof without loading unused inventory',async()=>{
 const {ask,paths}=fixture(),r=await ask('What we got rn?');
 assert.equal(paths.length,5);assert.ok(paths.includes('/api/hud/workforce/artifacts?view=ready'));assert.ok(!paths.some(p=>p.includes('hosted-usage')));
 assert.match(r.brief,/Prepare launch/);assert.match(r.text,/1 of 1 reported chat providers currently have selectable free routes/);
});
test('partial or stale data cannot masquerade as a new verified state or promised start',async()=>{
 const {ask,workforce,projects}=fixture();
 workforce.enabled=false;projects.observed_at=now-600000;
 const stopped=await ask('What needs my review?');
 assert.match(stopped.brief,/STOP/);assert.doesNotMatch(stopped.brief,/Next eligible|Prepare launch/);
 assert.equal(stopped.links.length,0);assert.equal(stopped.unavailable,false);
 workforce.enabled=true;workforce.admission.earliest_background_slot_at=now-1;
 assert.doesNotMatch((await ask("What's next?")).brief,/Next eligible/);
 workforce.admission.background_attempts=6;workforce.admission.priority_reserve_active=false;
 assert.doesNotMatch((await ask("What's next?")).brief,/Background work/);
 workforce.admission={...workforce.admission,provider_limited:true,rolling_day_attempts:960,rolling_day_limit:1000000,background_attempts:900,background_attempt_limit:1000000,priority_reserve_active:false};
 const providerOnly=await ask("What's next?");
 assert.doesNotMatch(providerOnly.brief,/Background work has used|Next eligible|reserve|960 of|1000000/);
 assert.doesNotMatch(providerOnly.text,/960 \/ 1000000|remain reserved/);
 workforce.admission.observed_at=now-600000;
 assert.equal((await ask("What's next?")).unavailable,true);
});
test('composer reflows at constant viewport height and leaves readers in place',()=>{
 const field=new EventTarget(),log=Object.assign(new EventTarget(),{scrollHeight:600,clientHeight:200,scrollTop:400});
 let writes=0,frame;const css=new Map(),style={setProperty:(k,v)=>{writes++;css.set(k,v);},removeProperty:k=>css.delete(k)};
 Object.assign(field,{style,value:'',clientWidth:310,scrollHeight:40});
 const root={style,dataset:{rwView:'ai'}},panel=Object.assign(new EventTarget(),{dataset:{workspace:'true',open:'true'},querySelector:q=>q==='form textarea'?field:q==='#rvc-log'?log:{}});
 const doc={activeElement:field,documentElement:{classList:{add(){},remove(){}}},addEventListener(){},removeEventListener(){}};
 const win=Object.assign(new EventTarget(),{innerHeight:800,innerWidth:375,visualViewport:Object.assign(new EventTarget(),{scale:1,height:800,offsetTop:0}),matchMedia:()=>({matches:true}),
  requestAnimationFrame:cb=>{frame=cb;return 1;},cancelAnimationFrame(){},MutationObserver:class{observe(){}disconnect(){}}});
 win.parent=win;
 const dispose=installChatViewport({querySelector:()=>root,ownerDocument:doc},panel,win);
 frame();const initial=writes;
 for(let i=0;i<20;i++){field.value+='x';field.dispatchEvent(new Event('input'));frame();}
 assert.equal(writes,initial);
 field.clientWidth=130;field.scrollHeight=100;win.dispatchEvent(new Event('resize'));frame();
 assert.equal(css.get('--rvc-composer-height'),'100px');
 log.scrollTop=100;log.dispatchEvent(new Event('scroll'));
 win.visualViewport.height=300;win.visualViewport.dispatchEvent(new Event('resize'));frame();
 assert.equal(css.get('--rvc-composer-height'),'84px');assert.equal(root.dataset.chatKeyboard,'true');assert.equal(log.scrollTop,100);
 dispose();assert.equal(css.size,0);assert.equal(root.dataset.chatViewport,undefined);
});
