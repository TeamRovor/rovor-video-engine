/* The workload popup must keep refreshing after its first replacement. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

let clock=Math.floor(Date.now()/60000)*60000,isBoard=false,writes=0,reads=0,dayReads=0,hourReads=0,minuteReads=0,intervals=[],observer,requests=1;
const events=new Map(),delayed=[];
const slot={
 hidden:false,
 classList:{contains:label=>label==='rvq-board'&&isBoard},
 querySelector:key=>key==='h3'?{textContent:isBoard?'All configured AI connections':'YOUR OMNIROUTE CONNECTIONS'}:null,
 set outerHTML(value){
   assert.match(value,/All configured AI connections/);
   writes++;isBoard=true;
 },
 get outerHTML(){return '';}
};
class Clock extends Date{static now(){return clock;}}
class Observe{constructor(fn){observer=fn;}observe(){}}
const drawer={hidden:false};
const document={
 hidden:false,body:{},
 getElementById:id=>id==='screen'?drawer:({}),
 querySelectorAll:()=>[slot],
 addEventListener:(name,fn)=>events.set(name,[...(events.get(name)||[]),fn])
};
const fetch=async url=>{
 assert.equal(url,'/api/hud/state');
 reads++;minuteReads++;hourReads++;dayReads++;
 const windowReport=period=>({
   period,request_count:requests,usage_coverage:'complete_aggregate',
   models:[{provider:'groq',name:'openai/gpt-oss-120b',requests,tokens:10}],
   source:'local_omniroute_read_only_bridge',
   snapshot_at:new Date(clock).toISOString(),
   connections:[{provider:'groq',name:'groq',connection_count:1,enabled_count:1}],
   connection_slots:[{provider:'groq',account_slot:1,enabled:true}],
   quota:{records:[]},workforce:{employees:[]}
 });
 return {ok:true,json:async()=>({periods:Object.fromEntries(['1m','1h','24h'].map(p=>[p,windowReport(p)])),limits:[]})};
};
const context={window:{},document,fetch,MutationObserver:Observe,
 setInterval:(fn,ms)=>{assert.equal(ms,10000);intervals.push(fn);},
 setTimeout:(fn,ms)=>{assert.equal(ms,2100);delayed.push(fn);return delayed.length;},
 clearTimeout:()=>{},
 AbortSignal,Date:Clock};
const source=fs.readFileSync(path.join(__dirname,'../dashboard/command-center/native-v8-9/live-quota-board.js'),'utf8');
vm.runInNewContext(source,context);
const board=context.window.ROVOR_QUOTA_BOARD;
const flush=()=>new Promise(resolve=>setImmediate(resolve));

(async()=>{
 board.start();
 await flush();await flush();
 assert.equal(reads,1);assert.equal(dayReads,1);assert.equal(hourReads,1);assert.equal(minuteReads,1);assert.equal(writes,2,'one immediate unknown-safe paint, one settled report');
 assert.equal(isBoard,true);
 assert.equal(intervals.length,1);
 board.start();
 assert.equal(intervals.length,1,'repeated start must not install multiple timers');
 observer();
 await flush();
 assert.equal(writes,2,'rendering itself must not trigger an observer loop');
 clock+=11000;
 intervals[0]();
 await flush();await flush();
 assert.equal(reads,2,'rendered panel must refresh 24h, 1h and 1m');
 assert.equal(writes,2,'identical visible evidence must not replace the board');
 requests=2;clock+=11000;intervals[0]();await flush();await flush();
 assert.equal(reads,3,'skipping an unchanged paint must not stop future polling');
 assert.equal(writes,3,'changed measured requests must replace the rendered board');
 // A stale side-channel snapshot cannot override the canonical state.
 clock+=11000;
 context.window.ROVOR_LIVE_OMNIROUTE_SNAPSHOT=()=>({
   source:'local_omniroute_read_only_bridge',period:'24h',
   snapshot_at:new Date(clock).toISOString(),
   connections:[{provider:'groq',name:'groq',connection_count:1,enabled_count:1}],
   connection_slots:[{provider:'groq',account_slot:1,enabled:true}],
   quota:{records:[]}
 });
 intervals[0]();await flush();await flush();
 assert.equal(reads,4,'only a single state read is made per interval');
 assert.equal(dayReads,4);assert.equal(hourReads,4);assert.equal(minuteReads,4);
 assert.equal(writes,3,'local data cannot replace canonical evidence');
 document.hidden=true;clock+=11000;
 intervals[0]();await flush();
 assert.equal(reads,4,'hidden HUD must not poll');
 document.hidden=false;
 drawer.hidden=true;clock+=11000;
 intervals[0]();await flush();
 assert.equal(reads,4,'closed Workload drawer must not keep polling seven private endpoints');
 drawer.hidden=false;clock+=11000;
 board.refresh();board.refresh();
 await flush();await flush();
 assert.equal(reads,5,'reopen issues one state request');
 assert.equal(hourReads,5);assert.equal(minuteReads,5);
 assert.equal(dayReads,5,'reopen refreshes all windows together');
 // A touched provider must not get replaced mid-gesture, even as verified
 // counters move. The newest queued report paints once idle; hidden stays idle.
 context.window.ROVOR_LIVE_OMNIROUTE_SNAPSHOT=null;
 requests=3;clock+=11000;
 const touched={target:{closest:()=>({})}},beforeWrites=writes;
 events.get('pointerdown')[0](touched);
 intervals[0]();await flush();await flush();
 assert.equal(reads,6,'authenticated polling continues during pointer gesture');
 assert.equal(writes,beforeWrites,'DOM must not be replaced during a held touch');
 events.get('pointerup')[0](touched);
 clock+=2200;
 delayed.at(-1)();await flush();await flush();
 assert.equal(writes,beforeWrites+1,'latest buffered view paints once the touch ends');
 drawer.hidden=true;clock+=11000;
 intervals[0]();await flush();
 assert.equal(writes,beforeWrites+1,'closed drawer must stay undisturbed');
 console.log('HUD popup refresh, hidden-drawer suspension, immediate reopen and touch-safe paint: PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});

