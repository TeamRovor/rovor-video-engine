import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {prepareProjectZip} from '../dashboard/command-center/native-v8-9/chat-autonomy.mjs';
import {mountProjectTerminalFiles,projectZipIntent as intent} from '../dashboard/command-center/native-v8-9/project-terminal-files.mjs';
const chat=readFileSync(new URL('../dashboard/command-center/native-v8-9/hud-chat.js',import.meta.url),'utf8');
test('only explicit packet requests dispatch',()=>{
 for(const s of ['Export our website project as a ZIP','Could you prepare the website packet?','Download my ROVOR website ZIP'])assert.equal(intent(s),'website');
 assert.equal(intent('Package our client delivery operations bundle'),'client');
 for(const s of ['Do not download our website ZIP','What is a website ZIP?','How can I export our website packet?','Export the website ZIP and publish it','Build a website','Show an example of a client packet'])assert.equal(intent(s),null);
 assert.match(chat,/projectZipIntent.*work-evolve/);
});
const bytes=Buffer.from('504b0304'+'00'.repeat(30),'hex'),sha=createHash('sha256').update(bytes).digest('hex');
function server({revision=2,hash=sha,status=200,wrong=false}={}){
 return async (url,opts)=>{
  assert.equal(opts.credentials,'same-origin');assert.equal(opts.redirect,'error');assert.equal(opts.cache,'no-store');
  const id='a8c81b20-2dd6-4cf6-a839-881339d22901';
  if(url==='/api/hud/projects?id='+id)return Response.json({source:'private_d1_project_library',project:{id:wrong?'other':id,revision}});
  assert.equal(url,'/api/hud/projects/delivery-packet?id='+id+'&revision='+revision);
  return new Response(bytes,{status,headers:{'Content-Type':'application/zip','X-ROVOR-Packet-SHA256':hash}});
 };
}
test('checks authenticated bytes on preparation and download',async()=>{
 const f=await prepareProjectZip('website',null,server());
 assert.deepEqual(f.receipt,{kind:'website',revision:2,sha});
 assert.equal((await prepareProjectZip('website',f.receipt,server())).filename,'rovor-website-r2.zip');
 for(const opts of [{wrong:true},{hash:'a'.repeat(64)},{status:401},{status:409},{revision:3}])await assert.rejects(prepareProjectZip('website',f.receipt,server(opts)));
 await assert.rejects(prepareProjectZip('website',{...f.receipt,sha:'0'.repeat(64)},server()),/changed/);
 await assert.rejects(prepareProjectZip('__proto__',null,server()),/unknown/);
});
test('review and technical checks differ, stale rows clear on project switch',()=>{
 const make=(_,tag,cl,text)=>({tag,text,style:{},children:[],addEventListener(){},append(...x){this.children.push(...x)},replaceChildren(){this.children=[]}});
 const ui=mountProjectTerminalFiles({make}),row={employee:'Jane',objective:'Prepare draft',checked_at:12345,next_action:'Review file',artifact_sha256:sha};
 ui.load([],null,[],null,['verified','waiting_for_review','blocked'].map(state=>({...row,state})),4);
 const text=JSON.stringify(ui.box);for(const s of ['Verified','Private draft ready','Needs internal work','Review file'])assert.ok(text.includes(s),s);
 assert.ok(!text.includes(sha),'owner cards do not show raw receipt digests');
 ui.clear();assert.equal(ui.box.hidden,true);assert.ok(!JSON.stringify(ui.box).includes('Review file'));
 ui.load([],null,[],null,[{...row,state:'verified',artifact_sha256:null}],5);assert.match(JSON.stringify(ui.box),/Still being verified/);assert.match(JSON.stringify(ui.box),/Internal verification is pending/);
 assert.ok(!JSON.stringify(ui.box).includes('Review file'),'no next step is offered without a receipt');
});
