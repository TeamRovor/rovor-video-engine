import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {generateKeyPairSync} from 'node:crypto';
import {tick,standingSeriesMatches} from '../integrations/hud-cloud/approved-workforce.mjs';

const NOW=Date.parse('2026-12-05T09:00:00Z');
const MODEL='gemini-3.5-flash-lite', COMMIT='a'.repeat(40);
const JOB='gc-rec-standing-expiry-regression';
const pem=generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs1',format:'pem'});
function setup(mode){
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 db.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1')
  .run(COMMIT,NOW-1000,NOW+100);
 db.prepare('INSERT INTO hud_gemini_model_health(model,last_success_at,success_count) VALUES(?,?,1)').run(MODEL,NOW-1000);
 db.prepare(`INSERT INTO hud_cloud_workforce_jobs
  (id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
  VALUES(?,?,?,?,?,?,?,?,?,'queued','not_recorded')`).run(JOB,'cloud-discovery-issue-1234','Mike','code_review',
   'Check one issue','Inspect public metadata for review',mode==='mismatch'?'b'.repeat(40):COMMIT,'v2',NOW-10);
 let wall=1000, providerCalls=0;
 const DB={prepare(sql){
  const stmt=db.prepare(sql);let args=[];
  const handle={bind(...v){args=v;return handle;},async first(){
   const row=stmt.get(...args)||null;
   if(row&&sql.includes('RETURNING id,prompt')){
    if(mode==='after')wall=1100;
    if(mode==='replace')db.prepare('UPDATE hud_cloud_workforce_series SET source_commit=? WHERE id=1').run('c'.repeat(40));
   }
   return row;
  },async all(){return {results:stmt.all(...args)};},async run(){
   return {meta:{changes:Number(stmt.run(...args).changes)}};}};
  return handle;
 }};
 const env={DB,GEMINI_API_KEY:'g'.repeat(38),ROVOR_GEMINI_FREE_TIER_VERIFIED:'confirmed',
  ROVOR_GITHUB_APP_ID:'123',ROVOR_GITHUB_INSTALLATION_ID:'456',ROVOR_GITHUB_APP_PRIVATE_KEY:pem};
 const send=async(url,options)=>{
  if(url.startsWith('https://api.github.com/')){
   if(url.endsWith('/access_tokens'))return Response.json({token:'test-scoped-installation-token-123456789',
    permissions:{contents:'read',issues:'read',pull_requests:'read',actions:'read',metadata:'read'},
    repositories:[{full_name:'TeamRovor/rovor-video-engine'}],
    expires_at:new Date(NOW+1800000).toISOString()},{status:201});
   if(url.endsWith('/issues/1234')){
    if(mode==='before')wall=1100;
    return Response.json({number:1234,state:'open',labels:[{name:'bug'}],assignees:[],title:'Bounded issue'});
   }
   throw Error('unexpected GitHub request');
  }
  providerCalls++;
  if(options.method==='GET')return Response.json({models:[{name:'models/'+MODEL,supportedGenerationMethods:['generateContent']}]});
  return new Response('',{status:429});
 };
 return {db,env,send,clock:()=>wall,calls:()=>providerCalls,
  row:()=>db.prepare('SELECT state,started_at,finished_at,error_code FROM hud_cloud_workforce_jobs WHERE id=?').get(JOB)};
}
for(const [mode,expected,claimed] of [
 ['before','standing_approval_unavailable_before_claim',false],
 ['after','standing_approval_unavailable_after_claim',true],
 ['replace','standing_approval_unavailable_after_claim',true],
 ['mismatch','idle_or_safety_limited',false]
]){
 test('recurring job fails closed: '+mode,async()=>{
  const s=setup(mode);
  try{
   const result=await tick(s.env,NOW,s.send,s.clock);
   assert.equal(result.status,200);
   assert.equal(result.body.state,expected);
   assert.equal(result.body.dispatched,0);
   assert.equal(s.calls(),0);
   assert.equal(s.row().state,claimed?'failed':'queued');
   assert.equal(s.row().started_at,claimed?NOW:null);
   if(claimed)assert.equal(s.row().error_code,expected);
  }finally{s.db.close();}
 });
}
test('exact standing identity expires at its boundary, not after',()=>{
 const p={active:1,source_commit:COMMIT,approved_at:NOW-1000,expires_at:NOW+100};
 assert.equal(standingSeriesMatches(p,{...p},NOW+99),true);
 assert.equal(standingSeriesMatches(p,{...p},NOW+100),false);
 assert.equal(standingSeriesMatches(p,{...p,approved_at:NOW-999},NOW),false);
 assert.equal(standingSeriesMatches(p,{...p,active:0},NOW),false);
 assert.equal(standingSeriesMatches(p,{...p,expires_at:NOW+200},NOW),false);
});
