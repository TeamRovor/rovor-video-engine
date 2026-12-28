import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {handoffTemplate,inspectHandoff,prepareHandoff} from '../dashboard/command-center/native-v8-9/creative-preflight.mjs';
import {groundedIntent} from '../dashboard/command-center/native-v8-9/chat-read-intents.mjs';
import {groundedFiles,readGroundedWorkspace} from '../dashboard/command-center/native-v8-9/chat-private-read-tools.mjs';
import {readFileSync} from 'node:fs';
const tasks=JSON.parse(readFileSync(new URL('../coordination/tasks.json',import.meta.url))).tasks;
for(const [kind,person,job] of [['moho','Jesse','moho-rig-handoff'],['blender','Gale','blender-scene-manifest']]){
 const task=tasks.find(t=>t.id==='rovor-creative-'+job+'-20261228');
 const template=handoffTemplate(kind);
 test(kind+' matches the employee specification and preserves unverified inputs',()=>{
  const report=inspectHandoff(template,kind);
  assert.ok(report.valid);assert.equal(report.rows,8);assert.equal(report.incomplete,8);
  assert.match(report.summary,/remain unverified/);
  for(const key of template.split('\r')[0].split(','))assert.ok(task.cloud_inference.prompt.includes(key));
  const quoted=template.replace(',,\r\n',',,"a, ""note""\r\ncontinued"\r\n');
  assert.ok(inspectHandoff('\uFEFF'+quoted,kind).valid);
  for(const bad of [template.replace('asset_role','unknown'),template.replace(',,',',=3+4,'),template.replace(',,',',"open,'),template.replace(',,',','),template.split('\n').slice(0,-2).join('\n'),'x'.repeat(120001)])assert.equal(inspectHandoff(bad,kind).valid,false);
  assert.equal(inspectHandoff(template,kind==='moho'?'blender':'moho').valid,false);
 });
 test(kind+' requested handoff checks the matched saved bytes and fails closed on mismatched content',async()=>{
  const intent=groundedIntent('Check '+person+'’s '+kind+' handoff');
  assert.equal(intent.employee,person);assert.equal(intent.handoff,true);
  const now=Date.now(),digest=createHash('sha256').update(template).digest('hex');
  const row={employee:person,title:task.title,id:'gc-test',output_sha256:digest,bytes:Buffer.byteLength(template)};
  const data={source:'private_d1_artifact_index',observed_at:now,query:person,items:[{...row,id:'gc-other',title:'Other draft'},row]};
  const send=body=>async(path,opts)=>{
   assert.equal(path,'/api/hud/workforce/artifact/gc-test/'+digest);assert.equal(opts.method,'GET');
   return new Response(body,{headers:{'Content-Type':'text/plain','X-ROVOR-Output-SHA256':digest}});
  };
  const result=await readGroundedWorkspace(intent,async(path,opts)=>path==='/api/hud/workforce/artifacts?q='+person?Response.json(data):send(template)(path,opts),now);
  assert.match(result.brief,/All required roles/);assert.equal(result.handoff.csv,template);
  assert.equal((await groundedFiles(data,intent,now,send(template.replace('asset','bogus')))).unavailable,true);
  data.items.pop();assert.equal((await groundedFiles(data,intent,now,send(template))).unavailable,true);
 });
}
test('reversed shot range is not validated, no unrelated command is intercepted',()=>{
 assert.equal(inspectHandoff(handoffTemplate('moho').replace('torso,,,,,,,,,','torso,,,,,,100-1,,,'),'moho').valid,false);
 for(const s of ['Create a Blender scene','Do not check the Moho handoff','Check the handoff','Check Jesse’s Blender manifest'])assert.equal(groundedIntent(s),null);
});

test('repair only unambiguous saved template defects, and recheck the output',()=>{
 const blender=handoffTemplate('blender').replace(/,{10}/g,',,,,');
 const out=prepareHandoff('\x60\x60\x60csv\n'+blender+'\n\x60\x60\x60','blender');
 assert.ok(out.valid);assert.equal(out.csv,handoffTemplate('blender'));assert.match(out.summary,/8 rows/);
 assert.equal(prepareHandoff(blender.replace('rig,,,,','rig,asset,,,'),'blender').csv,undefined);
 const moho=handoffTemplate('moho').replace('audio timing,,,,,,,,,','audio_timing,_,_,_,_,_,0-100%,Pending,Pending,Sync');
 const checked=prepareHandoff(moho,'moho');
 assert.ok(checked.valid);assert.match(checked.csv,/audio_timing,,,,,,,Pending,Pending,Sync/);
 assert.match(checked.summary,/exact frames/);assert.equal(checked.incomplete,8);
 assert.equal(prepareHandoff(moho.replace('Sync','=1+1'),'moho').csv,undefined);
 assert.equal(prepareHandoff(moho.replace('0-100%','40-1'),'moho').csv,undefined);
});
