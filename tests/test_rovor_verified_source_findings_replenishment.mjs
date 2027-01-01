import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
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
