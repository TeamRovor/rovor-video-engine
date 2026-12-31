import test from 'node:test';
import assert from 'node:assert/strict';
import {ownerExecutionStages,renderOwnerExecutionStep,mountAutonomyProgress,autonomyRefreshDelay} from '../dashboard/command-center/native-v8-9/chat-autonomy.mjs';

function setup({withObserver=true,hidden=false}={}){
 const doc=new EventTarget(),win=new EventTarget();doc.defaultView=win;doc.hidden=hidden;let observer,mutation;
 if(withObserver)win.IntersectionObserver=class{
  constructor(cb){this.cb=cb;observer=this;}observe(target){this.target=target;}disconnect(){this.disconnected=true;}emit(isIntersecting){this.cb([{target:this.target,isIntersecting}]);}
 };
 win.MutationObserver=class{constructor(cb){this.cb=cb;mutation=this;}observe(){}disconnect(){this.disconnected=true;}};
 function node(tag){
  return {tag,ownerDocument:doc,style:{},dataset:{},attributes:{},children:[],open:false,hidden:false,isConnected:true,_text:'',
   set textContent(x){this._text=String(x);this.children=[];},get textContent(){return this._text+this.children.map(x=>x.textContent).join('');},
   append(...items){for(const x of items){x.parent=this;this.children.push(x);}},
   prepend(x){x.parent=this;this.children.unshift(x);},
   replaceChildren(...items){this._text='';this.children=[];this.append(...items);},
   remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);},
   setAttribute(k,v){this.attributes[k]=v;},
   querySelector(sel){const match=x=>sel.startsWith('.')?String(x.className||'').split(' ').includes(sel.slice(1)):x.tag===sel;for(const c of this.children){if(match(c))return c;const n=c.querySelector(sel);if(n)return n;}return null;},
   getClientRects(){return [{width:320,height:100}];}
  }
 }
 doc.createElement=node;doc.createElementNS=(ns,tag)=>Object.assign(node(tag),{namespaceURI:ns});
 const log=node('log'),message=node('message');log.lastElementChild=message;message.closest=()=>log;log.append(message);
 const timers=new Map(),calls=[];let serial=0,response;
 const setTimer=(fn,delay)=>{const id=++serial;timers.set(id,{fn,delay});return id;};
 const clearTimer=id=>timers.delete(id);
 const fetcher=async(path,opts)=>{calls.push([path,opts]);if(response instanceof Error)throw response;return typeof response==='function'?response():response;};
 const flush=()=>new Promise(r=>setImmediate(r));
 const mount=()=>mountAutonomyProgress(message,fetcher,{setTimer,clearTimer,loadCards:async()=>{throw Error('optional preview module unavailable');}});
 return {doc,win,node,log,message,timers,calls,mount,flush,
  setResponse:r=>{response=r;},observer:()=>observer,mutation:()=>mutation,
  async advance(){assert.equal(timers.size,1);const [id,t]=[...timers][0];timers.delete(id);t.fn();await flush();return t.delay;}
 };
}

function fixture(state){
 const now=Date.now(),admission={source:'read_only_private_D1',observed_at:now,queued_jobs:0,running_or_uncertain:0};
 const data={source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,enabled:true,admission,hosted_presence:{source:'authenticated_private_hosted_policy',contact_fresh:true,last_contact_at:now},items:[]};
 if(state==='queued'){admission.queued_jobs=1;data.items=[{employee:'Gus',state:'queued',title:'Create editable client agreement'}];}
 if(state==='running'){admission.running_or_uncertain=1;data.items=[{employee:'Walter',state:'running',title:'Prepare operational change register'}];}
 if(state==='complete'||state==='review'){
  const id='gc-native-python-'+'a'.repeat(32);
  data.items=[{id,employee:'Saul',title:'Create actual editable original social study',state:'needs_review'}];
  data.objective_replenishment={last_assignment:{job_id:id,state:'needs_review',queued_at:now-2000,positive_zero_cost_receipt:true,artifact_state:'complete',artifact_verified:true,artifact_review_state:state==='complete'?'accepted':'pending',artifact_type:'svg',artifact_sha256:'b'.repeat(64),artifact_bytes:872}};
 }
 if(state==='paused')data.enabled=false;
 return {ok:true,status:200,json:async()=>data};
}

test('execution progress uses a single collapsed native disclosure with real states',()=>{
 const h=setup(),msg=h.node('message');renderOwnerExecutionStep(msg,'verifying','svg');
 const step=msg.children[0],details=step.querySelector('details');
 assert.equal(step.dataset.phase,'verifying');assert.equal(details.open,false);assert.equal(details.hidden,false);
 assert.equal(details.children[0].tag,'summary');assert.equal(details.children[0].textContent,'Execution steps · 3 of 4 complete');
 assert.deepEqual(details.querySelector('ol').children.map(x=>x.dataset.state),['done','done','done','active']);
 assert.match(step.textContent,/Verifying artwork/);
 const unsure=h.node('message');renderOwnerExecutionStep(unsure,'uncertain','svg');
 assert.equal(unsure.querySelector('details'),null);assert.deepEqual(ownerExecutionStages('uncertain'),[]);
});

test('live milestones update without closing the owner’s expanded details, and adapt beyond one minute',async()=>{
 const h=setup();h.setResponse(fixture('queued'));h.mount();
 assert.equal(h.calls.length,0,'do not read until the card enters the visible conversation');
 h.observer().emit(true);await h.flush();
 const card=h.message.children[0],details=card.querySelector('details'),summary=details.children[0];
 assert.equal(card.dataset.state,'queued');assert.equal(details.open,false);
 const icon=card.querySelector('svg');assert.equal(icon.dataset.state,'queued');assert.equal(icon.style.color,'#b2d9f5');assert.equal(icon.attributes['aria-hidden'],'true');assert.equal(summary.textContent,'Execution steps · 1 of 4 complete');
 details.open=true;h.setResponse(fixture('running'));await h.advance();
 assert.equal(card.dataset.state,'running');assert.equal(details.open,true);assert.equal(details.children[0],summary);
 assert.equal(card.querySelector('svg'),icon);assert.equal(icon.dataset.state,'running');assert.equal(icon.style.color,'#b2d9f5');assert.equal(summary.textContent,'Execution steps · 2 of 4 complete');
 assert.deepEqual(details.querySelector('ol').children.map(n=>n.dataset.state),['done','done','active','waiting']);
 for(let i=0;i<18;i++){h.setResponse(fixture('running'));await h.advance();}
 assert.equal(h.calls.length,20);assert.equal([...h.timers.values()][0].delay,12000);
 h.setResponse(fixture('review'));await h.advance();assert.equal(details.open,true);assert.equal(card.dataset.phase,'verifying');assert.equal(icon.dataset.state,'review');assert.equal(summary.textContent,'Execution steps · 3 of 4 complete');
 h.setResponse(fixture('paused'));await h.advance();assert.equal(card.dataset.state,'paused');assert.equal(h.timers.size,0);assert.equal(icon.dataset.state,'paused');assert.equal(icon.style.color,'#ffb7b0');
 assert.equal(card.querySelector('button').hidden,false);assert.equal(details.hidden,true);
 assert.ok(h.calls.every(([path,o])=>path==='/api/hud/workforce/status'&&o.method==='GET'&&o.credentials==='same-origin'&&o.cache==='no-store'));
});

test('visible-only reads stop on hidden tabs, offscreen cards and replaced messages; no duplicate in-flight read',async()=>{
 const h=setup();let resolve;h.setResponse(()=>new Promise(r=>{resolve=r;}));const handle=h.mount();
 h.observer().emit(true);await h.flush();assert.equal(h.calls.length,1);
 handle.refresh();handle.refresh();assert.equal(h.calls.length,1);
 resolve(fixture('running'));await h.flush();assert.equal(h.timers.size,1);
 h.doc.hidden=true;h.doc.dispatchEvent(new Event('visibilitychange'));assert.equal(h.timers.size,0);
 h.observer().emit(false);h.doc.hidden=false;h.doc.dispatchEvent(new Event('visibilitychange'));assert.equal(h.calls.length,1);
 h.setResponse(fixture('queued'));h.observer().emit(true);await h.flush();assert.equal(h.calls.length,2);assert.equal(h.timers.size,1);
 h.log.lastElementChild=h.node('new-message');h.mutation().cb();assert.equal(h.timers.size,0);assert.equal(h.observer().disconnected,true);
 h.doc.dispatchEvent(new Event('visibilitychange'));assert.equal(h.calls.length,2);
});

test('network loss preserves the exact verified file; denied access removes it and offers recovery',async()=>{
 const h=setup({withObserver:false});h.setResponse(fixture('complete'));h.mount();await h.flush();
 const card=h.message.children[0],link=card.querySelector('a');
 assert.equal(link.href,'/api/hud/tools/python-file/'+'a'.repeat(32)+'/'+'b'.repeat(64));
 assert.equal(card.dataset.state,'complete');assert.equal(card.querySelector('svg').style.color,'#a1dfc5');assert.equal([...h.timers.values()][0].delay,30000);
 h.setResponse(new Error('offline'));await h.advance();
 assert.equal(card.dataset.state,'attention');assert.equal(card.querySelector('svg').style.color,'#edc28e');assert.match(card.textContent,/last verified file is still available/);assert.equal(card.querySelector('a'),link);
 assert.equal(card.querySelector('button').textContent,'Try again');assert.equal([...h.timers.values()][0].delay,4000);
 h.setResponse({ok:false,status:403});await h.advance();assert.equal(card.querySelector('a'),null);assert.match(card.textContent,/Access could not be confirmed/);
 h.setResponse(fixture('complete'));card.querySelector('button').onclick();await h.flush();assert.equal(card.dataset.state,'complete');assert.equal(card.querySelector('a').href,link.href);
});

test('adaptive polling backs off and never polls paused work',()=>{
 assert.equal(autonomyRefreshDelay('running',1),4000);assert.equal(autonomyRefreshDelay('running',20),12000);
 assert.equal(autonomyRefreshDelay('idle',20),30000);assert.equal(autonomyRefreshDelay('paused',20),null);
 assert.equal(autonomyRefreshDelay('attention',0,20),60000);
});

test('the text status remains usable when an embedded DOM cannot create inline SVG',async()=>{
 const h=setup({withObserver:false});delete h.doc.createElementNS;h.setResponse(fixture('paused'));
 h.mount();await h.flush();
 const card=h.message.children[0];assert.equal(card.dataset.state,'paused');assert.match(card.textContent,/STOP is active/);
 assert.equal(card.querySelector('svg'),null);assert.equal(card.querySelector('button').hidden,false);assert.equal(h.timers.size,0);
});
