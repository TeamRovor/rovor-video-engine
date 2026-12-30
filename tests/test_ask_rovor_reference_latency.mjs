import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {withHostedPublicBusinessReference} from '../integrations/hud-cloud/hosted-chat-public-reference.mjs';
import {OWNER_CHAT_PREFERENCE,actionGuidance,actionTicket} from '../integrations/hud-cloud/hosted-chat-actions.mjs';
import {createPublicProjectMemory} from '../integrations/hud-cloud/public-project-memory.mjs';

const RELEASE='a'.repeat(40),JOB='11111111-2222-4333-8444-555555555555';
const safeNote='ROVOR client delivery should use the approved checklist.';
const privateNote='Private memory must not be forwarded.';
const digest=s=>createHash('sha256').update(s).digest('hex');
const catalog=createPublicProjectMemory(JSON.stringify({tasks:[{
 id:'rovor-delivery',title:'ROVOR delivery checklist',status:'done',
 updated_at:'2026-12-30T00:00:00Z',cloud_inference:{approved_for_cloud:true,data_class:'public_repository'}
}]}),RELEASE,digest);
const gate=()=>{let open;const promise=new Promise(resolve=>{open=resolve;});return {promise,open};};
async function claim(prompt='Summarize ROVOR project progress.'){
 const contract=OWNER_CHAT_PREFERENCE+actionGuidance(await actionTicket(JOB));
 return {status:200,body:{job:{id:JOB,request:{model:'gemini/fixture-free',context:false,
  messages:[{role:'user',content:contract},{role:'user',content:prompt}]}}}};
}
function fixture({assetWait=Promise.resolve(),memoryWait=Promise.resolve(),memoryFails=false}={}){
 const started=gate(),calls={assets:0,project:0,notes:0};
 const env={ROVOR_HUD_RELEASE_SHA:RELEASE,ASSETS:{async fetch(req){
  assert.equal(new URL(req.url).pathname,'/rovor-public-project-memory.json');
  calls.assets++;started.open();await assetWait;return Response.json(catalog);
 }},DB:{prepare(query){return {bind(){return {
  async first(){assert.match(query,/hud_project_revisions/);calls.project++;await memoryWait;
   if(memoryFails)throw Error('unavailable');return {revision:1,stage:'active'};},
  async all(){assert.match(query,/m\.model_allowed=1/);calls.notes++;
   return {results:[
    {id:'22222222-2222-4222-8222-222222222222',revision:1,body:safeNote,model_allowed:1},
    // Unexpected non-shared rows must still be ignored at attachment.
    {id:'33333333-3333-4333-8333-333333333333',revision:1,body:privateNote,model_allowed:0}
   ]};}
 };}};}}};
 return {env,calls,started:started.promise};
}
const request=new Request('https://hud.test/api/hud/chat/claim');
test('public reference and permission-filtered memory reads overlap on the claim path',{timeout:2000},async()=>{
 const asset=gate(),memory=gate();
 const {env,calls,started}=fixture({assetWait:asset.promise,memoryWait:memory.promise});
 const input=await claim(),snapshot=structuredClone(input);
 const pending=withHostedPublicBusinessReference(env,request,input);
 try{
  await started;
  // The public asset is deliberately unresolved. The D1 read must have
  // started already, rather than manufacturing a latency benchmark.
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.assets,1);assert.equal(calls.project,1);
 }finally{asset.open();memory.open();}
 const result=await pending;
 assert.equal(calls.notes,1);
 const messages=result.body.job.request.messages;
 assert.equal(messages.length,3);
 assert.equal(messages[0].content,snapshot.body.job.request.messages[0].content);
 assert.equal(messages.at(-1).content,snapshot.body.job.request.messages[1].content);
 assert.match(messages[1].content,/ROVOR delivery checklist/);
 assert.match(messages[1].content,/explicitly approved by the owner for model use/);
 assert(messages[1].content.includes(safeNote));assert(!messages[1].content.includes(privateNote));
 assert.deepEqual(input,snapshot);
 assert.equal(result.body.job.request.model,input.body.job.request.model);
});
test('explicit project-context opt-out does not touch either reference source',async()=>{
 const {env,calls}=fixture();
 const input=await claim('Summarize ROVOR progress without project context.');
 assert.equal(await withHostedPublicBusinessReference(env,request,input),input);
 assert.deepEqual(calls,{assets:0,project:0,notes:0});
});
test('optional D1 failure does not discard verified public context',async()=>{
 const {env,calls}=fixture({memoryFails:true});
 const result=await withHostedPublicBusinessReference(env,request,await claim());
 const text=result.body.job.request.messages[1].content;
 assert.match(text,/ROVOR delivery checklist/);
 assert(!text.includes(safeNote));assert(!text.includes(privateNote));
 assert.deepEqual(calls,{assets:1,project:1,notes:0});
});
test('unrelated chats receive no private memory lookup',async()=>{
 const {env,calls}=fixture();
 const result=await withHostedPublicBusinessReference(env,request,await claim('What is a good way to learn piano?'));
 assert.equal(calls.assets,1);assert.equal(calls.project,0);assert.equal(calls.notes,0);
 const text=result.body.job.request.messages[1].content;
 assert.match(text,/ROVOR public project catalogue/);assert(!text.includes(safeNote));assert(!text.includes(privateNote));
});
