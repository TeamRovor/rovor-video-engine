import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {omniTextOnly,hostedRpcTimeout} from '../integrations/hud-cloud/railway-worker.mjs';
import {directHostedVision,hostedVisionLease,directVisionClaim} from '../integrations/hud-cloud/hosted-direct-vision.mjs';
import {GEMINI_MODEL,GEMINI_ROUTE,geminiBinding} from '../integrations/hud-cloud/hosted-gemini-free.mjs';
import {publishHostedChat,enqueueHostedChat,claimHostedChat,statusHostedChat,HOSTED_CHAT_CONSENT} from '../integrations/hud-cloud/hosted-chat-relay.mjs';
import {handle} from '../integrations/hud-cloud/worker.mjs';
const NOW=Date.parse('2027-01-02T01:55:00Z'),session='e'.repeat(64),key='AIza'+'x'.repeat(35);
const hash=s=>createHash('sha256').update(s).digest('hex');
const jpeg=Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCABAAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDj6KKK9s8oKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooA/9k=','base64');
const image={mime_type:'image/jpeg',width:64,height:64,bytes:jpeg.length,sha256:hash(jpeg),base64:jpeg.toString('base64')};
const request={model:GEMINI_ROUTE,context:false,confirm_send:HOSTED_CHAT_CONSENT,messages:[{role:'user',content:'Describe typography and visual hierarchy without copying.'}],image_attachment:image,image_consent:'public_safe_gemini_vision_v2'};
const response=(extra={})=>Response.json({modelVersion:GEMINI_MODEL,responseId:'fixture-direct-vision',usageMetadata:{promptTokenCount:20,candidatesTokenCount:10},candidates:[{finishReason:'STOP',content:{role:'model',parts:[{text:'A compact visual hierarchy.'}]}}],...extra});
function dbFixture(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(fs.readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 const DB={prepare(q){const stmt=sqlite.prepare(q);let args=[];const b={bind(...a){args=a;return b;},first:async()=>stmt.get(...args)??null,all:async()=>({results:stmt.all(...args)}),run:async()=>({meta:{changes:stmt.run(...args).changes}})};return b;},async batch(stmts){sqlite.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
 const project='fixture-project',env={DB,GEMINI_API_KEY:key,ROVOR_HOSTED_GEMINI_MODEL:GEMINI_MODEL,GEMINI_MONITOR_PROJECT:project,GEMINI_MONITOR_SERVICE_ACCOUNT_EMAIL:'fixture@'+project+'.iam.gserviceaccount.com',GEMINI_MONITOR_SERVICE_ACCOUNT_KEY:'fixture BEGIN PRIVATE KEY only'};
 sqlite.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 sqlite.prepare('INSERT INTO hud_hosted_gemini_binding VALUES(1,?,?,?,?)').run('fixture-gemini',hash(key.slice(0,8)+'****'+key.slice(-4)),'a'.repeat(64),NOW);
 return {sqlite,DB,env};
}
async function queued(){
 const f=dbFixture(),route=await geminiBinding(f.env,NOW);
 assert(route);
 assert.equal((await publishHostedChat(f.DB,[route],NOW)).status,200);
 const enqueued=await enqueueHostedChat(f.DB,request,NOW,session);assert.equal(enqueued.status,202);
 const j=(await claimHostedChat(f.DB,[route],NOW)).body.job;assert(j);
 return {...f,route,lease:{job_id:j.id,lease_token:j.lease_token}};
}
test('gateway inference accepts text/tool JSON but fails closed on multimodal parts, data URIs, opaque binary and output modes',()=>{
 const plain={model:'groq/openai/gpt-oss-20b',messages:[{role:'user',content:'Write an original CSV.'}],stream:false,max_tokens:1024};
 assert(omniTextOnly(plain));
 assert(omniTextOnly({...plain,messages:[...plain.messages,{role:'assistant',content:null,tool_calls:[{id:'fixture',type:'function',function:{name:'read_source',arguments:'{"path":"tools/example.py"}'}}]},{role:'tool',tool_call_id:'fixture',content:'{"source":"print(1)"}'}]}));
 assert(omniTextOnly({...plain,tools:[{type:'function',function:{name:'test',parameters:{type:'object',properties:{text:{type:'string'}}}}}],response_format:{type:'json_schema',json_schema:{name:'fixture'}}}));
 assert(omniTextOnly({...plain,messages:[{role:'user',content:"A JavaScript source reference: 'data:image/jpeg;base64,'+bytes"}]}));
 for(const bad of [
  {...plain,image_attachment:image},
  {...plain,modalities:['text','audio']},
  {...plain,audio:{voice:'test'}},
  {...plain,messages:[{role:'user',content:[{type:'text',text:'image'},{type:'image_url',image_url:{url:'data:image/jpeg;base64,'+image.base64}}]}]},
  {...plain,messages:[{role:'user',content:'data:audio/wav;base64,'+'A'.repeat(100)}]},
  {...plain,messages:[{role:'user',content:image.base64}]},
  {...plain,messages:[{role:'user',content:Buffer.from('bytes')}]},
  {...plain,response_format:{type:'audio'}},
  {...plain,tools:[{type:'function',function:{name:'test',parameters:{payload:image.base64}}}]},
  {...plain,messages:[{role:'user',content:'A'.repeat(500)}]}
 ])assert.equal(omniTextOnly(bad),false);
 // Only the tool-result role can carry a tool_call_id; the assistant
 // invocation branch must not let an unchecked field hide raw media bytes.
 const assistant={role:'assistant',content:null,tool_calls:[{id:'fixture',type:'function',function:{name:'read_source',arguments:'{}'}}]};
 assert(omniTextOnly({...plain,messages:[...plain.messages,assistant]}));
 for(const tool_call_id of [{bytes:Array.from({length:64},(_,i)=>i)},Buffer.from('raw media'),image.base64,'fixture',null,undefined])
  assert.equal(omniTextOnly({...plain,messages:[...plain.messages,{...assistant,tool_call_id}]}),false);
 assert.equal(hostedRpcTimeout('/api/hud/hosted-worker/chat-vision'),45000);
});
test('real private image claim projection withholds image and prompt from companion',async()=>{
 const f=dbFixture(),route=await geminiBinding(f.env,NOW);
 await publishHostedChat(f.DB,[route],NOW);
 assert.equal((await enqueueHostedChat(f.DB,request,NOW,session)).status,202);
 const original=await claimHostedChat(f.DB,[route],NOW),j=original.body.job;
 const projected=directVisionClaim(original);
 assert.deepEqual(projected.body.job.request,{model:GEMINI_ROUTE,image_attachment:true});
 assert.equal(projected.body.job.lease_token,j.lease_token);
 assert(!JSON.stringify(projected).includes(image.base64));
 assert(!JSON.stringify(projected).includes(request.messages[0].content));
 assert(JSON.parse(f.sqlite.prepare('SELECT request_body FROM hud_hosted_chat_jobs WHERE id=?').get(j.id).request_body).image_attachment.base64===image.base64);
});
test('direct vision executes the existing authorized lease once against only exact Google endpoint and stores original-image receipt',async()=>{
 const f=await queued();let calls=0;
 assert(await hostedVisionLease(f.DB,f.lease,NOW));
 const sender=async(url,init)=>{
  calls++;assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/'+GEMINI_MODEL+':generateContent');
  assert.equal(init.redirect,'manual');assert.equal(init.headers['x-goog-api-key'],key);
  const b=JSON.parse(init.body);assert.equal(b.contents.length,1);
  assert.deepEqual(b.contents[0].parts[1],{inlineData:{mimeType:'image/jpeg',data:image.base64}});
  assert.equal(b.contents[0].parts[0].text,request.messages[0].content);
  assert.deepEqual(b.generationConfig.responseModalities,['TEXT']);
  assert.equal(f.sqlite.prepare('SELECT authorized_at FROM hud_hosted_chat_jobs WHERE id=?').get(f.lease.job_id).authorized_at!==null,true);
  return response();
 };
 const result=await directHostedVision(f.env,f.lease,[f.route],NOW,sender);
 assert.deepEqual(result,{status:200,body:{accepted:true,state:'complete'}});assert.equal(calls,1);
 assert(!JSON.stringify(result).includes(image.base64));assert(!JSON.stringify(result).includes(key));
 const saved=(await statusHostedChat(f.DB,f.lease.job_id,NOW+10000,session)).body;
 assert.equal(saved.state,'complete');assert.equal(saved.cost_usd,0);assert.equal(saved.vision_receipt.sha256,image.sha256);assert.equal(saved.tokens_input,20);
 assert.equal(f.sqlite.prepare('SELECT request_body FROM hud_hosted_chat_jobs WHERE id=?').get(f.lease.job_id).request_body,null);
 assert.equal((await directHostedVision(f.env,f.lease,[f.route],NOW+10000,sender)).status,409);assert.equal(calls,1);
});
test('direct vision denies STOP, stale/mismatched project or lease without sending',async()=>{
 for(const kind of ['stop','wrong-project','stale','wrong-lease','tampered-image']){
  const f=await queued();let calls=0,now=NOW,routes=[f.route],lease=f.lease;
  if(kind==='stop')f.sqlite.prepare('UPDATE hud_cloud_workforce_control SET enabled=0').run();
  if(kind==='wrong-project')routes=[{...f.route,project_sha256:'f'.repeat(64)}];
  if(kind==='stale')now+=91000;
  if(kind==='wrong-lease')lease={...lease,lease_token:'f'.repeat(64)};
  if(kind==='tampered-image'){const r=JSON.parse(f.sqlite.prepare('SELECT request_body FROM hud_hosted_chat_jobs WHERE id=?').get(lease.job_id).request_body);r.image_attachment.sha256='f'.repeat(64);f.sqlite.prepare('UPDATE hud_hosted_chat_jobs SET request_body=? WHERE id=?').run(JSON.stringify(r),lease.job_id);}
  const result=await directHostedVision(f.env,lease,routes,now,async()=>{calls++;return response();});
  assert.equal(result.body.accepted,false,kind);assert.equal(calls,0,kind);
 }
});
test('429 preserves existing exact cooldown; uncertain and invalid responses never replay or become model receipts',async()=>{
 for(const [kind,send] of [
  ['429',async()=>new Response('{}',{status:429,headers:{'Retry-After':'180'}})],
  ['unknown',async()=>{throw Error('connection reset');}],
  ['other-model',async()=>response({modelVersion:'unapproved-paid-model'})],
  ['no-usage',async()=>response({usageMetadata:{promptTokenCount:0,candidatesTokenCount:10}})],
  ['binary-output',async()=>response({candidates:[{finishReason:'STOP',content:{role:'model',parts:[{inlineData:{mimeType:'image/png',data:'AA=='}},{text:'not a valid text-only output'}]}}]})],
  ['redirect',async()=>new Response(null,{status:302,headers:{Location:'https://invalid.example/'}})]
 ]){
  const f=await queued();let calls=0;const sender=async(...args)=>{calls++;return send(...args);};
  const result=await directHostedVision(f.env,f.lease,[f.route],NOW,sender);
  assert.equal(result.body.state,'failed',kind);assert.equal(result.body.accepted,true,kind);assert.equal(calls,1,kind);
  const saved=f.sqlite.prepare('SELECT state,cost_usd,request_body FROM hud_hosted_chat_jobs WHERE id=?').get(f.lease.job_id);
  assert.equal(saved.state,'failed');assert.equal(saved.cost_usd,null);assert.equal(saved.request_body,null);
  if(kind==='429')assert(f.sqlite.prepare('SELECT cooldown_until FROM hud_hosted_chat_holds WHERE connection_id=?').get(f.route.connection_id).cooldown_until>=NOW+180000);
  assert.equal((await directHostedVision(f.env,f.lease,[f.route],NOW+10000,sender)).status,409);assert.equal(calls,1);
 }
});
test('private HUD vision endpoint rejects unauthorized public calls without touching a provider',async()=>{
 const f=dbFixture();let calls=0;
 const r=await handle(new Request('https://rovor-hud-telemetry.rovordigital.workers.dev/api/hud/hosted-worker/chat-vision',{method:'POST',body:'{}'}),f.env,NOW,async()=>{calls++;throw Error('unexpected provider call');});
 assert.equal(r.status,401);assert.equal(calls,0);
});
