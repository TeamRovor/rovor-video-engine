import {test} from 'node:test';
import assert from 'node:assert/strict';
import {currentDiscoveryCandidates} from '../integrations/hud-cloud/discovery-candidates.mjs';
const SCAN=5*60000;
const NOW=SCAN*Math.floor(Date.UTC(2026,11,31,18)/SCAN/3)*3;
function failed(id,workflow,age=60000,event='push'){
 return {id,workflow_id:workflow,head_branch:'main',conclusion:'failure',event,
   created_at:new Date(NOW-age).toISOString(),name:'CI '+workflow};
}
test('unchanged stale push failures cannot permanently starve a later real failure',async()=>{
 const data={runs:Array.from({length:7},(_,i)=>failed(101+i,201+i)),successes:[],issues:[],pulls:[]};
 const checked=new Set(),found=new Set();
 for(let i=0;i<3;i++){
  let calls=0;
  const result=await currentDiscoveryCandidates(data,NOW+i*SCAN,new Set(),async key=>{
   calls++;checked.add(key);return {state:key==='run-107'?'check_failed':'superseded'};
  });
  assert.ok(calls<=3);
  result.forEach(x=>found.add(x.key));
 }
 assert.equal(checked.size,7);
 assert.deepEqual([...found],['run-107']);
});
test('a seen latest failure never reopens an older failure; manual dispatch remains independent',async()=>{
 const data={runs:[failed(101,201,120000),failed(102,201),
   failed(103,201,60000,'workflow_dispatch'),failed(104,202)],successes:[],issues:[],pulls:[]};
 const checked=[];
 const out=await currentDiscoveryCandidates(data,NOW,new Set(['run-102']),async key=>{
  checked.push(key);return {state:'check_failed'};
 });
 assert.deepEqual(checked,['run-104']);
 assert.deepEqual(out.map(x=>x.key),['run-103','run-104']);
});
test('known comparable success and a failed evidence read never enqueue a stale failure',async()=>{
 const data={runs:[failed(101,201),failed(102,202)],
   successes:[{...failed(109,201,10000),conclusion:'success'}],issues:[],pulls:[]};
 let checked=[];
 const out=await currentDiscoveryCandidates(data,NOW,new Set(),async key=>{
  checked.push(key);throw Error('unavailable');
 });
 assert.deepEqual(checked,['run-102']);assert.deepEqual(out,[]);
});
