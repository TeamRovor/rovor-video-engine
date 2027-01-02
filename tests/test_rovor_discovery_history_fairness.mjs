import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {discoveryStatus, canRevalidateDiscovery} from '../integrations/hud-cloud/discovery-inbox.mjs';

const DAY=86400000, NOW=Date.parse('2027-01-02T05:00:00Z');
const WINDOW=500*5*60000;
function fixture(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 const db={prepare(source){return {bind(...params){return {
  first:async()=>sql.prepare(source).get(...params)??null,
  all:async()=>({results:sql.prepare(source).all(...params)})
 }}}}};
 const add=sql.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,95,'pending_review')");
 const attempted=sql.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review) VALUES(?,?,'Mike','code_review','Prior work','Already attempted',?,'v2',?,'failed','not_recorded')");
 const seed=(key,at,done=false)=>{
  add.run(key,key,Math.floor(at/DAY),at,'[ROVOR-DISCOVERY:'+key+'] Review evidence.');
  if(done)attempted.run('job-'+key,'cloud-discovery-'+key,'a'.repeat(40),at);
 };
 return {db,seed,close:()=>sql.close()};
}
test('old unattempted evidence survives 500 newer attempted receipts',async()=>{
 const f=fixture();
 try {
  f.seed('issue-1',NOW-10*DAY);
  f.seed('issue-2',NOW-10*DAY,true);
  for(let i=100;i<610;i++)f.seed('run-'+i,NOW-DAY,true);
  f.seed('issue-3',NOW-1000);
  const result=await discoveryStatus(f.db,NOW);
  assert.equal(result.status,200);
  assert.equal(result.body.recent_keys.length,500);
  assert(!result.body.recent_keys.includes('issue-1'));
  assert.deepEqual(result.body.expired_unattempted_keys,['issue-1']);
  assert.equal(result.body.fresh_unattempted,1);
  assert.equal(await canRevalidateDiscovery(f.db,'issue-1',NOW),true);
  assert.equal(await canRevalidateDiscovery(f.db,'issue-2',NOW),false);
 } finally { f.close(); }
});
test('bounded independent expired pages eventually expose every unattempted key',async()=>{
 const f=fixture();
 try {
  const keys=new Set();
  for(let i=1;i<=1001;i++){const k='issue-'+i;keys.add(k);f.seed(k,NOW-10*DAY);}
  const seen=new Set();
  const start=Math.floor(NOW/WINDOW)*WINDOW;
  for(let i=0;i<3;i++){
   const result=await discoveryStatus(f.db,start+i*WINDOW);
   assert.equal(result.status,200);
   assert(result.body.expired_unattempted_keys.length<=500);
   for(const k of result.body.expired_unattempted_keys)seen.add(k);
   assert.equal(result.body.fresh_unattempted,0);
  }
  assert.deepEqual(seen,keys);
 } finally { f.close(); }
});
