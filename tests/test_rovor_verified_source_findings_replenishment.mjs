import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {continuityReading} from '../dashboard/command-center/native-v8-9/chat-private-read-tools.mjs';
import {groundedIntent} from '../dashboard/command-center/native-v8-9/chat-read-intents.mjs';
import {liveAutonomyReading} from '../dashboard/command-center/native-v8-9/chat-autonomy.mjs';
import {VERIFIED_SOURCE_FINDINGS} from '../integrations/hud-cloud/verified-source-findings.mjs';

const loadModule=source=>import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const readFinding=async check=>{
 const rule=VERIFIED_SOURCE_FINDINGS.find(r=>r.check===check);
 assert.ok(rule,'verified standing work must exist');
 const source=await readFile(new URL('../'+rule.path,import.meta.url),'utf8');
 const matching=source.split(rule.before).length-1;
 assert.ok(matching<=1,'source evidence must be unique');
 assert.ok(rule.before.length<=1800&&rule.objective.length<=350);
 return {rule,source,matching};
};

test('explicit saved-video read is independently reproduced and bounded correction preserves action separation',async()=>{
 const {rule,source,matching}=await readFinding('explicit-saved-singular-video-read-v1');
 const phrases=['Play my saved video','Open our finished animation','Watch the completed video clip'];
 const original=await loadModule(source);
 if(matching)for(const phrase of phrases)assert.equal(original.groundedIntent(phrase),null);
 // Exercise the bounded solution in isolation, not the production source;
 // after the employee's change, verify the real source instead.
 const replacement=rule.before.replace('naturalVideo[2]))','naturalVideo[2]||/\\b(?:saved|finished|completed) (?:video|animation|clip|motion clip|video clip)\\b/.test(q)))');
 const corrected=await loadModule(matching?source.replace(rule.before,replacement):source);
 for(const phrase of phrases)assert.deepEqual(corrected.groundedIntent(phrase),{kind:'files',query:'motion clip',videos:true,latest:true});
 for(const phrase of ['Play video','Make a new video','Edit my saved video'])assert.equal(corrected.groundedIntent(phrase),null);
 assert.deepEqual(corrected.groundedIntent('Play my latest saved video'),{kind:'files',query:'motion clip',videos:true,latest:true});
});

async function voiceRace(mount,{reopen=false}={}){
 const nodes=[];
 class El{
  constructor(tag,text=''){this.tag=tag;this.textContent=text;this.children=[];this.style={};this.attrs={};this.events={};this.value='';this.disabled=false;this.paused=true;nodes.push(this);}
  append(...items){this.children.push(...items);}
  setAttribute(k,v){this.attrs[k]=v;}
  getAttribute(k){return this.attrs[k];}
  addEventListener(k,fn){this.events[k]=fn;}
  click(){if(!this.disabled)return this.events.click?.();}
 }
 const make=(_d,tag,_cls,text)=>new El(tag,text);
 const button=(_d,label,fn)=>{const e=new El('button',label);e.events.click=fn;return e;};
 let releasePost;const pending=new Promise(resolve=>releasePost=resolve);
 let posts=0,gets=0,saved=null,clientId=null,lastRead=null;
 const result=job=>({ok:true,json:async()=>({ready:true,job})});
 const win={crypto:globalThis.crypto,setTimeout,clearTimeout,fetch:async(_path,init)=>{
  if(init.method==='POST'){posts++;clientId=JSON.parse(init.body).client_id;return pending;}
  gets++;lastRead=_path;return result(saved);
 }};
 const studio=mount({doc:{},win,creative:new El('div'),group:()=>new El('section'),make,button,linked:()=>new El('a'),isActive:()=>true,isDestroyed:()=>false});
 const buttonNamed=label=>nodes.find(n=>n.textContent===label);
 const gen=buttonNamed('Generate narration'),refresh=buttonNamed('Refresh saved voice'),script=nodes.find(n=>n.tag==='textarea');
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 script.value='Original sample line';script.events.input();refresh.click();await tick();
 gen.click();await tick();assert.equal(posts,1);assert.equal(gen.disabled,true);
 if(reopen){studio.clear();const details=nodes.find(n=>n.tag==='details');details.open=true;details.events.toggle();}else refresh.click();await tick();const disabledDuringRefresh=gen.disabled;
 gen.click();await tick();const observed={posts,gets,disabledDuringRefresh};
 saved={id:'a'.repeat(32),sha256:'b'.repeat(64),state:'complete',voice:'Jasper'};releasePost(result(saved));await tick();await tick();
 return {...observed,completed:nodes.some(n=>n.textContent.startsWith('Narration saved')),...(reopen?{recoveredExactClient:lastRead==='/api/hud/tools/voice/'+clientId,finalGets:gets}:{})};
}

test('voice refresh cannot release a submission fence; bounded correction preserves the actual result',async()=>{
 const {rule,source,matching}=await readFinding('voice-refresh-inflight-submit-fence-v1');
 const original=await loadModule(source);
 if(matching){
  const observed=await voiceRace(original.mountVoiceStudio);
  assert.deepEqual({posts:observed.posts,gets:observed.gets,disabledDuringRefresh:observed.disabledDuringRefresh},{posts:2,gets:2,disabledDuringRefresh:false});
 }
 const correctedRange=' let submitting=false;\n'+rule.before
  .replace('async function load(){const e=', 'async function load(){if(submitting)return;const e=')
  .replace('busy=true;update();status.textContent=', 'selected=id;submitting=true;busy=true;update();status.textContent=')
  .replace("status.textContent='Submission not confirmed. Refresh to recover its status.';update();}}}", "status.textContent='Submission not confirmed. Refresh to recover its status.';update();}}finally{submitting=false;if(e!==epoch&&isActive()&&!isDestroyed())void load();}}");
 const corrected=await loadModule(matching?source.replace(rule.before,correctedRange):source);
 assert.deepEqual(await voiceRace(corrected.mountVoiceStudio),{posts:1,gets:1,disabledDuringRefresh:true,completed:true});
 assert.deepEqual(await voiceRace(corrected.mountVoiceStudio,{reopen:true}),{posts:1,gets:1,disabledDuringRefresh:true,completed:true,recoveredExactClient:true,finalGets:2});
});

test('continuity reports simultaneous running, queued and unresolved work instead of hiding it',async t=>{
 if((await readFinding('continuity-all-assignment-states-v1')).matching)return t.skip('exact known source defect awaiting assignment');
 const now=Date.now(),d={source:'private_worker_continuity',observed_at:now,tracked_ms:1200000,observed_minutes:20,worker_online:true,largest_worker_gap_ms:60000,scheduler_checks:4,largest_scheduler_gap_ms:300000,verified_24h_contact:false,free_receipts:2,independent_approvals:0,independent_revisions:0,enabled:true,queued:2,running:1,uncertain:1,mac_required:false};
 const state=continuityReading(d,now).state;
 assert.match(state,/1 assignment is running/);assert.match(state,/2 assignments are queued/);assert.match(state,/earlier assignment is still being reconciled/);
 const queued=continuityReading({...d,running:0,queued:1,uncertain:2},now).state;
 assert.match(queued,/1 assignment is queued/);assert.match(queued,/2 .*?(?:reconcil|awaiting confirmation)/i);assert.doesNotMatch(queued,/running\./);
 assert.match(continuityReading({...d,running:0,queued:0,uncertain:0},now).state,/No assignment is confirmed running/);
});

test('explicit workforce 24/7 directives use the existing authorized continuation instead of generic chat',async t=>{
 if((await readFinding('explicit-workforce-24-7-operation-command-v1')).matching)return t.skip('exact known source defect awaiting assignment');
 const {workforceStatusQuestion,delegatedAutonomyIntent}=await import('../dashboard/command-center/native-v8-9/ask-context.mjs');
 const src=await readFile(new URL('../dashboard/command-center/native-v8-9/hud-chat.js',import.meta.url),'utf8');
 const start=src.indexOf('    function resolvedIntent(text)'),end=src.indexOf('    let planFrame=',start);assert(start>=0&&end>start);
 const context={reviewHost:true,workspaceHost:true,history:[],naturalArtworkIntent:()=>null,window:{ROVOR_OPERATOR_WORKSPACE:{}},groundedIntent,localIntent:()=>null,projectContext:{workforceStatusQuestion,delegationIntent:delegatedAutonomyIntent,memoryIntent:()=>null,followupIntent:()=>null,executionIntent:()=>null}};
 const decide=vm.runInNewContext(src.slice(start,end)+'\nresolvedIntent',context);
 for(const q of ['Make the workforce operational 24/7','Keep the workforce operational 24/7','My workforce needs to be operational 24/7','Our workforce needs to be operational 24/7']){assert.equal(delegatedAutonomyIntent(q),true,q);assert.equal(decide(q)[0],'work-evolve',q);}
 for(const q of ['Is the workforce operational 24/7?','Do not make the workforce operational 24/7','Stop the workforce','Make the store operational 24/7','How can I make the workforce operational 24/7?','Write a dialogue about keeping the workforce operational 24/7','Make the workforce operational 24/7?'])assert.equal(delegatedAutonomyIntent(q),false,q);
});

test('live autonomous progress reports publication separately from running assignments or old files',async t=>{
 if((await readFinding('autonomy-live-pending-publication-v1')).matching)return t.skip('exact known source defect awaiting assignment');
 const now=Date.now(),data={source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,enabled:true,admission:{source:'read_only_private_D1',observed_at:now,queued_jobs:0,running_or_uncertain:0,source_publications_pending:2},hosted_presence:{source:'authenticated_private_hosted_policy',contact_fresh:true,last_contact_at:now},items:[]};
 const update=part=>liveAutonomyReading({...data,admission:{...data.admission,...part}},now);
 const pending=update({});assert.equal(pending.state,'review');assert.match(pending.detail,/2 .*?(?:awaiting|pending).*?publication/i);assert.doesNotMatch(pending.detail,/verified live|deployed/i);
 assert.equal(update({source_publications_pending:1001}).state,'attention');assert.match(update({source_publications_pending:1001}).title,/Publication status unknown/i);
 assert.equal(update({source_publications_pending:0}).state,'idle');assert.equal(update({queued_jobs:1}).state,'queued');assert.equal(update({running_or_uncertain:1}).state,'attention');
 assert.equal(liveAutonomyReading({...data,enabled:false},now).state,'paused');assert.equal(liveAutonomyReading({...data,hosted_presence:{...data.hosted_presence,contact_fresh:false}},now).state,'attention');
 const legacy={...data,admission:{...data.admission}};delete legacy.admission.source_publications_pending;assert.equal(liveAutonomyReading(legacy,now).state,'idle');
});

test('known native continuity plural omission is rejected before spending an independent review',async()=>{
 const {rule}=await readFinding('continuity-all-assignment-states-v1');
 const {directPresentationReleaseChange}=await import('../integrations/hud-cloud/github-patch-gateway.mjs');
 const {sourceLesson}=await import('../integrations/hud-cloud/source-skill-lessons.mjs');
 const before=rule.before,blob='a'.repeat(40),path=rule.path;
 // Exact PR 1618 failed the protected >1 unresolved acceptance case.
 const bad=`  const stateParts=[];
  if (d.running) {
    stateParts.push(d.running+' assignment'+(d.running===1?' is':'s are')+' running.');
  }
  if (d.queued) {
    stateParts.push(d.queued+' assignment'+(d.queued===1?' is':'s are')+' queued.');
  }
  if (d.uncertain) {
    stateParts.push('An earlier assignment is still being reconciled; no new result is confirmed.');
  }
  if (!stateParts.length) {
    stateParts.push('No assignment is confirmed running.');
  }
  const state=stateParts.join(' ');`;
 const fixed=bad.replace("stateParts.push('An earlier assignment is still being reconciled; no new result is confirmed.');","stateParts.push(d.uncertain===1?'An earlier assignment is still being reconciled; no new result is confirmed.':d.uncertain+' earlier assignments are still being reconciled; no new result is confirmed.');");
 const packet={repository_source_v1:true,objective:'Fix repository file '+path+':804: '+rule.objective,path,blob_sha:blob,source_excerpt:before};
 assert.equal(directPresentationReleaseChange({path,blob_sha:blob,before,after:bad},packet),false);
 assert.equal(directPresentationReleaseChange({path,blob_sha:blob,before,after:fixed},packet),true);
 assert.equal(directPresentationReleaseChange({path,blob_sha:blob,before,after:bad},{...packet,objective:'Fix repository file '+path+':804: Improve singular wording only.'}),true,'narrow lesson must not expand other scopes');
 assert.match(sourceLesson('continuity_uncertain_count'),/actual number with plural wording/);
});

test('API refresh timing questions read saved evidence rather than calling inference',async t=>{
 if((await readFinding('api-refresh-timing-read-v1')).matching)return t.skip('exact known source defect awaiting assignment');
 const {naturalUsageRefresh}=await import('../dashboard/command-center/native-v8-9/chat-read-intents.mjs');
 for(const q of ['When was my API usage last refreshed?','When is the next API quota refresh?','When did our OmniRoute API usage last refresh?','When did provider usage last refresh?','When is the next VPS quota refresh?'])assert.deepEqual(groundedIntent(q),{kind:'capacity',refreshStatus:true},q);
 assert.deepEqual(naturalUsageRefresh('Refresh API usage'),{kind:'capacity',providers:null});
 for(const q of ['Refresh API usage','When will the shop refresh its API usage?','How do I refresh API quotas?'])assert.notEqual(groundedIntent(q)?.refreshStatus,true,q);
});

test('live progress hides technical source paths while preserving real employee and artifact names',async t=>{
 if((await readFinding('live-autonomy-source-title-privacy-v1')).matching)return t.skip('exact known source defect awaiting assignment');
 const now=Date.now(),data={source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,enabled:true,admission:{source:'read_only_private_D1',observed_at:now,queued_jobs:0,running_or_uncertain:1},hosted_presence:{source:'authenticated_private_hosted_policy',contact_fresh:true,last_contact_at:now},items:[{employee:'Mike',state:'running',title:'Fix repository file dashboard/command-center/native-v8-9/chat-private-read-tools.mjs:804: Quality assurance: show all assignment counts'}]};
 const actual=liveAutonomyReading(data,now);assert.equal(actual.state,'running');assert.equal(actual.detail,'Mike · Repository improvement');
 const queued=liveAutonomyReading({...data,admission:{...data.admission,queued_jobs:1,running_or_uncertain:0},items:[{...data.items[0],state:'queued'}]},now);assert.equal(queued.state,'queued');assert.equal(queued.detail,'Mike · Repository improvement');
 const creative=liveAutonomyReading({...data,items:[{employee:'Jane',state:'running',title:'Create actual product motion clip'}]},now);assert.equal(creative.detail,'Jane · product motion clip');
});

test('known native title fallback regression cannot consume another independent review',async()=>{
 const {rule}=await readFinding('live-autonomy-source-title-privacy-v1');
 const {directPresentationReleaseChange}=await import('../integrations/hud-cloud/github-patch-gateway.mjs');
 const {sourceLesson}=await import('../integrations/hud-cloud/source-skill-lessons.mjs');
 const before=rule.before,path=rule.path,blob='a'.repeat(40);
 const bad=before.replace("'Project assignment'","'Repository improvement'");
 const fixed=before.replace('\n return t',"\n if(/^Fix repository file /i.test(t))return 'Repository improvement';\n return t");
 assert.notEqual(before,bad);assert.notEqual(before,fixed);
 const packet={repository_source_v1:true,objective:'Fix repository file '+path+':143-144: '+rule.objective,path,blob_sha:blob,source_excerpt:before};
 assert.equal(directPresentationReleaseChange({path,blob_sha:blob,before,after:bad},packet),false);
 assert.equal(directPresentationReleaseChange({path,blob_sha:blob,before,after:fixed},packet),true);
 assert.equal(directPresentationReleaseChange({path,blob_sha:blob,before,after:bad},{...packet,objective:'Fix repository file '+path+':143-144: Reword the fallback label.'}),true,'narrow lesson must not expand other scopes');
 assert.match(sourceLesson('title_fallback_sentinel'),/Preserve an existing fallback sentinel/);
});

test('saved workforce result recency reads receipts rather than guessing idle time',async t=>{
 if((await readFinding('saved-workforce-result-recency-read-v1')).matching)return t.skip('exact known source defect awaiting assignment');
 for(const q of ['When was the last saved workforce result?','How long since the last saved workforce result?','How long since the workforce last saved a result?','Has Walter been running 24/7?'])assert.deepEqual(groundedIntent(q),{kind:'continuity'},q);
 for(const q of ['When was the last saved result of the experiment?','Make the workforce save a result','Do not check the last saved workforce result'])assert.notEqual(groundedIntent(q)?.kind,'continuity',q);
 const now=Date.now(),d={source:'private_worker_continuity',observed_at:now,tracked_ms:3600000,observed_minutes:60,worker_online:true,largest_worker_gap_ms:60000,scheduler_checks:12,largest_scheduler_gap_ms:300000,verified_24h_contact:false,free_receipts:2,last_free_receipt_at:now-600000,largest_free_result_gap_ms:1200000,independent_approvals:0,independent_revisions:0,enabled:true,queued:0,running:0,uncertain:0,mac_required:false};
 const state=continuityReading(d,now);assert.match(state.work,/Most recent free model result: 10 min ago/);assert.match(state.note,/not necessarily idle time/);
});


test('employee deployment recency and gap questions read verified publication evidence',async t=>{
 const {rule,source,matching}=await readFinding('employee-deployment-recency-read-v1');
 const phrases=['When was the last employee source improvement deployed?','How long since employees last deployed an improvement?','What was the longest gap between employee deployments?'];
 if(matching)for(const q of phrases)assert.notEqual(groundedIntent(q)?.kind,'continuity',q);
 const bounded=rule.before.replace("\n  if(addressed)","\n  if(/^(?:when was the last employee source improvement deployed|how long since employees last deployed an improvement|what was the longest gap between employee deployments)$/.test(q))return {kind:'continuity'};\n  if(addressed)");
 const tested=matching?await loadModule(source.replace(rule.before,bounded)):await loadModule(source);
 for(const q of phrases)assert.deepEqual(tested.groundedIntent(q),{kind:'continuity'},q);
 for(const q of ['Deploy the last employee source improvement','When was the last store deployed?','Do not check the last employee source improvement','How do I deploy an improvement?'])assert.notEqual(tested.groundedIntent(q)?.kind,'continuity',q);
});


test('valid extensible PCM16 audio is a real supported-format compatibility finding',async()=>{
 const {rule,source,matching}=await readFinding('audio-extensible-pcm16-wav-v1');
 const make=(subtype=1,validBits=16,cbSize=22)=>{const b=new Uint8Array(76),v=new DataView(b.buffer),str=(i,s)=>{for(let j=0;j<s.length;j++)b[i+j]=s.charCodeAt(j);};str(0,'RIFF');v.setUint32(4,b.length-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,40,true);v.setUint16(20,0xfffe,true);v.setUint16(22,2,true);v.setUint32(24,16000,true);v.setUint32(28,64000,true);v.setUint16(32,4,true);v.setUint16(34,16,true);v.setUint16(36,cbSize,true);v.setUint16(38,validBits,true);v.setUint32(40,3,true);b.set([subtype,0,0,0,0,0,16,0,128,0,0,170,0,56,155,113],44);str(60,'data');v.setUint32(64,8,true);v.setInt16(68,1,true);v.setInt16(70,-2,true);v.setInt16(72,3,true);v.setInt16(74,-4,true);return b;};
 const current=await loadModule(source);if(matching)assert.equal(current.parsePcmWav(make()),null);
 const candidate=`   if(fmt||size<16||v.getUint16(start+14,true)!==16)return null;
   const tag=v.getUint16(start,true),pcmGuid=[1,0,0,0,0,0,16,0,128,0,0,170,0,56,155,113];
   if(tag!==1&&!(tag===0xfffe&&size>=40&&v.getUint16(start+16,true)>=22&&v.getUint16(start+16,true)<=size-18&&v.getUint16(start+18,true)===16&&pcmGuid.every((x,i)=>bytes[start+24+i]===x)))return null;`;
 const tested=matching?await loadModule(source.replace(rule.before,candidate)):current;
 assert.equal(tested.parsePcmWav(make())?.frames,2);assert.equal(tested.parsePcmWav(make(3)),null);assert.equal(tested.parsePcmWav(make(1,12)),null);assert.equal(tested.parsePcmWav(make(1,16,23)),null);
 const trim=tested.trimPcmWav(make(),0,1/16000);assert.equal(tested.parsePcmWav(trim)?.frames,1);assert.deepEqual([...trim.slice(44)],[1,0,254,255]);
});


test('pending publication questions use the real overview count',async()=>{
 const {rule,source,matching}=await readFinding('publication-pending-question-read-v1');const phrases=['How many changes are awaiting publication?','How many employee improvements are waiting to deploy?'];
 if(matching)for(const q of phrases)assert.notEqual(groundedIntent(q)?.kind,'overview',q);
 const bounded=rule.before.replace('status.test(q)',"/^how many (?:employee )?(?:changes|improvements) are (?:awaiting publication|waiting to deploy)$/.test(q)||status.test(q)");
 const tested=matching?await loadModule(source.replace(rule.before,bounded)):await loadModule(source);
 for(const q of phrases)assert.deepEqual(tested.groundedIntent(q),{kind:'overview'},q);
 for(const q of ['Deploy all pending improvements','How many changes are awaiting publication in a journal?','Do not check changes awaiting publication'])assert.notEqual(tested.groundedIntent(q)?.kind,'overview',q);
});

test('large story crops preserve the exact preset without upscaling small photos',async()=>{
 const {rule,source,matching}=await readFinding('photo-crop-exact-preset-dims-v1');
 // The geometry function is pure; avoid executing the unrelated relative imports in the isolated candidate.
 const geometry=s=>s.slice(s.indexOf('const PRESETS='),s.indexOf('// Accept only static PNG'));
 const original=await loadModule(geometry(source));if(matching)assert.equal(original.photoGeometry(1157,2063,'story','crop').height,1919);
 const bounded=rule.before.replace('width:Math.max','width:sw>=width&&sh>=height?width:Math.max').replace('height:Math.max','height:sw>=width&&sh>=height?height:Math.max');
 const tested=matching?await loadModule(geometry(source.replace(rule.before,bounded))):original;
 const g=tested.photoGeometry(1157,2063,'story','crop');assert.equal(g.width,1080);assert.equal(g.height,1920);assert.equal(g.sx,0);assert.equal(g.sw,1157);
 const small=tested.photoGeometry(100,100,'story','crop');assert(small.width<=100&&small.height<=100);assert.deepEqual(tested.photoGeometry(1157,2063,'story','fit'),original.photoGeometry(1157,2063,'story','fit'));
});

test('exact portrait ratios produce exact full-HD still dimensions',async()=>{
 const {rule,source,matching}=await readFinding('video-still-exact-pixel-dims-v1');const original=await loadModule(source);
 if(matching)assert.deepEqual(original.videoFrameGeometry(1341,2384),{width:1080,height:1919});
 const tested=matching?await loadModule(source.replace(rule.before,rule.before.replaceAll('Math.floor','Math.round'))):original;
 for(const k of [120,149,151,176,199,235,256])assert.deepEqual(tested.videoFrameGeometry(k*9,k*16),{width:1080,height:1920});
 assert.deepEqual(tested.videoFrameGeometry(640,360),{width:640,height:360});assert.equal(tested.videoFrameGeometry(4097,4096),null);
});


test('explicit selectable free-route questions read the verified provider directory',async()=>{
 const {rule,source,matching}=await readFinding('selectable-free-routes-read-v1');const qs=['How many free routes are selectable?','Which free routes are available?'];
 if(matching)for(const q of qs)assert.notEqual(groundedIntent(q)?.kind,'providers',q);
 const bounded=rule.before.replace("\n  // A named employee", "\n  if(/^(?:how many free routes are selectable|which free routes are available)$/.test(q))return {kind:'providers'};\n  // A named employee");const tested=matching?await loadModule(source.replace(rule.before,bounded)):await loadModule(source);
 for(const q of qs)assert.deepEqual(tested.groundedIntent(q),{kind:'providers'},q);for(const q of ['How do I select free routes?','Recommend free routes','Refresh API usage'])assert.notEqual(tested.groundedIntent(q)?.kind,'providers',q);
});

test('ledger distinguishes historical review count without changing totals',async()=>{
 const {rule,source,matching}=await readFinding('older-review-ledger-label-v1');const labels=s=>{const line=s.split('\n').find(x=>x.includes('for(const [key,label] of')&&x.includes('Internal checks'));assert(line);return vm.runInNewContext(line.trim().slice('for(const [key,label] of '.length,-2),{model:{reviewsRecent:0,reviewsOlder:13,unknownJobs:[],running:0},unknown:0});};
 if(matching)assert.equal(labels(source)[2][1],'Internal checks');const bounded=rule.before.replace("['reviews','Internal checks']","['reviews',model?.reviewsRecent===0&&model?.reviewsOlder>0?'Older internal checks':'Internal checks']");const tested=matching?source.replace(rule.before,bounded):source;
 assert.equal(labels(tested)[2][1],'Older internal checks');assert.equal(labels(tested)[2][0],'reviews');
});

test('developer review guidance distinguishes recent and older results only when totals reconcile',async()=>{
 const {rule,source,matching}=await readFinding('review-desk-age-breakdown-v1');const now=Date.now(),a={source:'read_only_private_D1',provider_admission_verified_by_this_read:false,observed_at:now,queued_jobs:0,running_or_uncertain:0,pending_reviews:13,pending_reviews_recent:0,pending_reviews_older:13,rolling_day_attempts:2,rolling_day_limit:3,pending_review_limit:3,fresh_unattempted_discoveries:0,observed_constraints:[]};
 const fn=s=>vm.runInNewContext(s.slice(s.indexOf('function admissionGuidance('),s.indexOf('\nconst githubDiscoveryState='))+'\nadmissionGuidance',{validTokens:n=>Number.isSafeInteger(n)&&n>=0,formatTime:n=>new Date(n).toISOString()});
 if(matching)assert.doesNotMatch(fn(source)(a,now,true),/13 older/);
 const bounded=rule.before.replace("admission.pending_reviews+' reviews waiting (review target '+admission.pending_review_limit+')'","admission.pending_reviews+' reviews waiting (review target '+admission.pending_review_limit+')'+(validTokens(admission.pending_reviews_recent)&&validTokens(admission.pending_reviews_older)&&admission.pending_reviews_recent+admission.pending_reviews_older===admission.pending_reviews?' · '+admission.pending_reviews_recent+' recent (24h), '+admission.pending_reviews_older+' older':'')");
 const tested=fn(matching?source.replace(rule.before,bounded):source);assert.match(tested(a,now,true),/0 recent \(24h\), 13 older/);assert.doesNotMatch(tested({...a,pending_reviews_older:12},now,true),/older/);assert.doesNotMatch(tested({...a,pending_reviews_recent:-1,pending_reviews_older:14},now,true),/older/);assert.doesNotMatch(tested({...a,pending_reviews_recent:null,pending_reviews_older:13},now,true),/older/);assert.doesNotMatch(tested(a,now,false),/older/);
});


test('visible linked Walter decisions prevent false no-work display without asserting complete activity',async()=>{
 const {workforceTimeline,roleWorkSummary}=await import('../dashboard/command-center/native-v8-9/operator-workspace.mjs');
 const now=Date.now(),id='gc-patch-src-'+'a'.repeat(40),other='gc-patch-src-'+'b'.repeat(40);
 const item={id,title:'Improve provider usage',employee:'Hank',state:'needs_review',human_review:'not_recorded',created_at:now-5000,started_at:now-4000,finished_at:now-3000,output_sha256:'c'.repeat(64),transport:'hosted_omniroute',provider:'gemini',actual_model:'gemma-4-31b-it',requested_model:'gemini/gemma-4-31b-it',tokens_input:800,tokens_output:50,walter_id:'wr-'+id,walter_state:'needs_review',walter_verdict:'walter_accepted',walter_model:'deepseek',walter_input:700,walter_output:30};
 const doc={source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,enabled:true,admission:{source:'read_only_private_D1',observed_at:now,queued_jobs:0,running_or_uncertain:0,pending_reviews:13},status_items_truncated:true};
 const model=workforceTimeline({...doc,items:[item,{...item,id:other,walter_id:'wr-'+other,walter_verdict:'walter_escalated'}]},now);
 assert.equal(model.linkedWalterChecks,2);assert.equal(roleWorkSummary(model,'Walter'),'2 checks linked to visible work');
 assert.equal(roleWorkSummary(model,'Mike'),'Not shown in current activity');
 const invalid=workforceTimeline({...doc,items:[{...item,walter_output:0},{...item,id:other,walter_id:'wr-'+id}]},now);
 assert.equal(invalid.linkedWalterChecks,0);assert.equal(roleWorkSummary(invalid,'Walter'),'No checks shown in this view');
 assert.equal(roleWorkSummary({...model,rows:[{employee:'Walter',category:'active'}]},'Walter'),'1 active or queued');
 assert.equal(roleWorkSummary({...model,truncated:false},'Mike'),'No recent work recorded');
});


test('provider-governed guidance reports actual attempts without an artificial allowance',async()=>{
 const {rule,source,matching}=await readFinding('provider-governed-attempt-guidance-v1');const now=Date.now(),a={source:'read_only_private_D1',provider_admission_verified_by_this_read:false,observed_at:now,queued_jobs:0,running_or_uncertain:0,pending_reviews:13,rolling_day_attempts:204,rolling_day_limit:2147483647,pending_review_limit:3,fresh_unattempted_discoveries:0,observed_constraints:[],provider_limited:true};
 const fn=s=>vm.runInNewContext(s.slice(s.indexOf('function admissionGuidance('),s.indexOf('\nconst githubDiscoveryState='))+'\nadmissionGuidance',{validTokens:n=>Number.isSafeInteger(n)&&n>=0,formatTime:n=>new Date(n).toISOString()});
 if(matching)assert.match(fn(source)(a,now,true),/of 2147483647 attempts/);
 const corrected=rule.before.replace('${admission.rolling_day_attempts} of ${admission.rolling_day_limit} attempts in the last 24 hours',"${hosted&&admission.provider_limited===true?admission.rolling_day_attempts+' attempts in the last 24 hours (provider limits apply)':admission.rolling_day_attempts+' of '+admission.rolling_day_limit+' attempts in the last 24 hours'}");
 const tested=fn(matching?source.replace(rule.before,corrected):source);assert.match(tested(a,now,true),/204 attempts in the last 24 hours \(provider limits apply\)/);assert.doesNotMatch(tested(a,now,true),/of 2147483647/);assert.match(tested({...a,provider_limited:false},now,true),/204 of 2147483647 attempts/);assert.match(tested(a,now,false),/204 of 2147483647 attempts/);assert.match(tested({...a,provider_limited:'true'},now,true),/204 of 2147483647 attempts/);
});

test('creative capability does not falsely assert cloud rendering is disconnected or guaranteed',async()=>{
 const {rule,source,matching}=await readFinding('creative-capability-cloud-availability-v1');
 const current=source=>vm.runInNewContext(source.slice(source.indexOf('export function workspaceCapabilities('),source.indexOf('\nconst capabilityLabels=')).replace('export function','function')+'\nworkspaceCapabilities',{numeric:n=>Number.isSafeInteger(n)&&n>=0});
 if(matching)assert.match(current(source)().find(x=>x.id==='creative').detail,/unconnected/);
 const corrected=rule.before.replace('Free concept images, local photo/audio/video tools; cloud media rendering unconnected.','Free concept images and local photo/audio/video tools; cloud rendering availability is checked for each request.');
 const item=current(matching?source.replace(rule.before,corrected):source)().find(x=>x.id==='creative');assert.match(item.detail,/cloud rendering availability is checked for each request/);assert.equal(item.state,'tool_installed');assert.equal(item.action,'creative');
});

test('exact CI-rejected review age and provider-limit proposals stop before another independent model review',async()=>{
 const {directPresentationReleaseChange}=await import('../integrations/hud-cloud/github-patch-gateway.mjs');
 const {sourceLesson,rankSourceLessons}=await import('../integrations/hud-cloud/source-skill-lessons.mjs');
 const age=(await readFinding('review-desk-age-breakdown-v1')).rule,cap=(await readFinding('provider-governed-attempt-guidance-v1')).rule,blob='a'.repeat(40);
 const check=(rule,after,objective=rule.objective)=>directPresentationReleaseChange({path:rule.path,blob_sha:blob,before:rule.before,after},{repository_source_v1:true,objective:'Fix repository file '+rule.path+':136: '+objective,path:rule.path,blob_sha:blob,source_excerpt:rule.before});
 const needle="admission.pending_reviews+' reviews waiting (review target '+admission.pending_review_limit+')'";
 const ageBad=age.before.replace(needle,"admission.pending_reviews+' reviews waiting'+(Number.isInteger(admission.recent_count)&&Number.isInteger(admission.older_count)&&admission.recent_count+admission.older_count===admission.pending_reviews?' ('+admission.recent_count+' recent (24h), '+admission.older_count+' older)':'')+' (review target '+admission.pending_review_limit+')'");
 const ageGood=age.before.replace(needle,needle+"+(validTokens(admission.pending_reviews_recent)&&validTokens(admission.pending_reviews_older)&&admission.pending_reviews_recent+admission.pending_reviews_older===admission.pending_reviews?' · '+admission.pending_reviews_recent+' recent (24h), '+admission.pending_reviews_older+' older':'')");
 assert.equal(check(age,ageBad),false);assert.equal(check(age,ageGood),true);assert.equal(check(age,ageBad,'Reword a different guidance string.'),true);
 const capBad=cap.before.replace('${admission.rolling_day_attempts} of ${admission.rolling_day_limit} attempts in the last 24 hours','${admission.rolling_day_attempts}${admission.provider_limited ? " attempts in the last 24 hours (provider limits apply)" : " of " + admission.rolling_day_limit + " attempts in the last 24 hours"}');
 const capGood=capBad.replace('admission.provider_limited ?','hosted&&admission.provider_limited===true ?');
 assert.equal(check(cap,capBad),false);assert.equal(check(cap,capBad.replace('admission.provider_limited ?','hosted&&admission.provider_limited ?')),false);assert.equal(check(cap,capBad.replace('admission.provider_limited ?','admission.provider_limited===true ?')),false);
 assert.equal(check(cap,capGood),true);assert.equal(check(cap,capBad,'Reword the text for all provider modes.'),true);
 assert.match(sourceLesson('review_age_field_contract'),/pending_reviews_recent and pending_reviews_older/);assert.match(sourceLesson('provider_limit_scope'),/hosted flag AND provider_limited===true/);
 assert.deepEqual(rankSourceLessons([{id:'provider_limit_scope',path:cap.path,employee:'Hank',at:2}],{path:cap.path,employee:'Hank'}),['provider_limit_scope']);
});


test('every remaining exact registered finding has an admissible complete source range',async()=>{
 const {reviewedProductRules,standingProductRange}=await import('../integrations/hud-cloud/github-patch-gateway.mjs');
 const rules=reviewedProductRules(VERIFIED_SOURCE_FINDINGS);assert.equal(rules.length,VERIFIED_SOURCE_FINDINGS.length);
 for(const rule of rules){const source=await readFile(new URL('../'+rule.path,import.meta.url),'utf8');if(source.split(rule.expectedBefore).length!==2)continue;assert.ok(standingProductRange(rule,source),rule.check+' evidence must pin an exact complete line range, not a substring');}
});
