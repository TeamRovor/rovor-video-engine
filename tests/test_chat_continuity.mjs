import test from 'node:test';
import assert from 'node:assert/strict';
import {createChatDraftStore} from '../dashboard/command-center/native-v8-9/chat-draft-store.mjs';
import {installChatViewport} from '../dashboard/command-center/native-v8-9/chat-viewport.mjs';

test('stale tabs preserve unrelated edits and do not restore cleared text',()=>{
 let raw='[]';
 const open=()=>createChatDraftStore({getItem:()=>raw,setItem:(_,v)=>{raw=v;}});
 const a='a'.repeat(36),b='b'.repeat(36),ids=[a,b],first=open(),second=open();
 const save=(tab,key,value,allowed=ids)=>{tab.stage(key,value,allowed);assert.equal(tab.flush(),true);};
 save(first,a,'Proposal');save(second,b,'Estimate');
 assert.equal(open().get(a),'Proposal');
 const stale=open();
 save(first,a,'');save(stale,b,'Final estimate');
 assert.equal(open().get(a),'');
 save(first,a,'Updated');save(stale,b,'Revised',[b]);
 assert.equal(open().get(a),'Updated');
 assert.equal(open().get(b),'Revised');
 save(first,a,'password: abcdefghijklmnop');
 assert.equal(open().get(a),'');
 assert.equal(open().get(b),'Revised');
});

test('long typing avoids repeated height resets, still shrinks and resizes',()=>{
 let frame,reads=0,writes=0,measured=750;
 const win=Object.assign(new EventTarget(),{innerHeight:800,innerWidth:390,matchMedia:()=>({matches:true}),
  requestAnimationFrame:f=>{frame=f;return 1;},cancelAnimationFrame:()=>{},MutationObserver:class {observe(){}disconnect(){}}});
 win.parent=win;
 const doc=Object.assign(new EventTarget(),{defaultView:win,documentElement:{classList:{add(){},remove(){}}}});
 const style={setProperty(){},removeProperty(){}},root={dataset:{rwView:'ai'},style};
 const input=Object.assign(new EventTarget(),{value:'long draft',clientWidth:300,style:{...style,setProperty(){writes++;}}});
 Object.defineProperty(input,'scrollHeight',{get(){reads++;return measured;}});
 const log=Object.assign(new EventTarget(),{scrollTop:80,scrollHeight:1200,clientHeight:400});
 const panel=Object.assign(new EventTarget(),{dataset:{open:'true',workspace:'true'},querySelector:k=>k==='form textarea'?input:k==='#rvc-log'?log:{}});
 const close=installChatViewport({ownerDocument:doc,querySelector:()=>root},panel);
 frame();
 for(let i=0;i<60;i++){input.value+='x';input.dispatchEvent(new Event('input'));frame();}
 assert.deepEqual([reads,writes,log.scrollTop],[1,1,80]);
 win.innerHeight=360;win.dispatchEvent(new Event('resize'));frame();assert.equal(reads,2);
 measured=44;input.value='';input.dispatchEvent(new Event('input'));frame();
 assert.equal(reads,3);assert.equal(log.scrollTop,80);close();
});


test('continuous typing checkpoints drafts without waiting for a pause',()=>{
 let now=0,next=0,raw='[]',writes=0;
 const timers=new Map();
 const setTimer=(fn,delay)=>{const id=++next;timers.set(id,{fn,at:now+delay});return id;};
 const clearTimer=id=>timers.delete(id);
 function advance(ms){
  const end=now+ms;
  for(;;){
   const entry=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
   if(!entry||entry[1].at>end)break;
   now=entry[1].at;timers.delete(entry[0]);entry[1].fn();
  }
  now=end;
 }
 const store=createChatDraftStore({getItem:()=>raw,setItem:(_,v)=>{raw=v;writes++;}},{setTimer,clearTimer});
 const id='a'.repeat(36),ids=[id];
 for(let i=1;i<=20;i++){store.stage(id,'x'.repeat(i),ids);advance(100);}
 assert.equal(JSON.parse(raw)[0][1],'x'.repeat(20));
 assert.equal(writes,1);
 store.stage(id,'final',ids);advance(599);assert.equal(writes,1);
 advance(1);assert.equal(JSON.parse(raw)[0][1],'final');assert.equal(writes,2);
 advance(2000);assert.equal(writes,2);
 store.stage(id,'password: abcdefghijklmnop',ids);advance(600);
 assert.deepEqual(JSON.parse(raw),[]);assert.equal(store.get(id),'password: abcdefghijklmnop');
 assert.equal(timers.size,0);
});

test('manual draft flush cancels both scheduled checkpoints',()=>{
 const timers=new Map();let serial=0,writes=0,raw='[]';
 const store=createChatDraftStore({getItem:()=>raw,setItem:(_,v)=>{raw=v;writes++;}},{
  setTimer:fn=>{timers.set(++serial,fn);return serial;},clearTimer:id=>timers.delete(id)
 });
 const id='b'.repeat(36);store.stage(id,'first',[id]);assert.equal(timers.size,2);
 assert.equal(store.flush(),true);assert.equal(timers.size,0);assert.equal(writes,1);
 store.stage(id,'second',[id]);assert.equal(timers.size,2);
 store.flush();assert.equal(timers.size,0);assert.equal(JSON.parse(raw)[0][1],'second');
});
