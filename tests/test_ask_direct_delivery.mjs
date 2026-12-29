import test from 'node:test';
import assert from 'node:assert/strict';
import {groundedIntent} from '../dashboard/command-center/native-v8-9/chat-read-intents.mjs';
import {privateFollowupIntent} from '../dashboard/command-center/native-v8-9/ask-context.mjs';
import {readGroundedWorkspace,writtenExport,incompleteWrittenResult} from '../dashboard/command-center/native-v8-9/chat-private-read-tools.mjs';
const now=Date.now();
const product={id:'a'.repeat(32),title:'Original Blender product motion clip',artifact_type:'blender_archive',bytes:50000,human_review:'not_recorded',output_sha256:'d'.repeat(64),finished_at:now-2000,employee:'Gale'};
const brand={...product,id:'b'.repeat(32),title:'ROVOR brand motion clip',artifact_type:'terminal_archive',finished_at:now-100};
function read(intent,items,expected){
 const hits=[];
 return readGroundedWorkspace(intent,async(path,options)=>{
  hits.push([path,options.method]);
  const query=new URL(path,'https://example.org').searchParams.get('q')||'';
  return Response.json({source:'private_d1_artifact_index',view:'ready',next:null,query,items,observed_at:now});
 },now).then(result=>{assert.deepEqual(hits,[['/api/hud/workforce/artifacts?'+expected,'GET']]);return result;});
}
test('open the service-fit guide uses only the actual independently reviewed ready artifact',async()=>{
 const guide={id:'e'.repeat(32),title:'Service fit and project discovery guide',artifact_type:'recovered_html',employee:'ROVOR Recovery',bytes:3461,finished_at:now-20,human_review:'not_recorded',review_state:'accepted',output_sha256:'f'.repeat(64)};
 const intent=groundedIntent('Show me our service-fit guide');
 assert.deepEqual(intent,{kind:'files',query:'service fit and project discovery guide',ready:true,preview:true});
 const result=await read(intent,[guide],'q=service%20fit%20and%20project%20discovery%20guide&view=ready');
 assert(result.links.some(l=>l.href==='/api/hud/tools/recovered-preview/'+guide.id+'/'+guide.output_sha256));
 assert(result.links.some(l=>l.href==='/api/hud/tools/recovered-file/'+guide.id+'/'+guide.output_sha256));
 assert.equal(groundedIntent('Create a service-fit guide'),null);
});

test('ready view rejects drafts, preserves exact video followup, no model call',async()=>{
 const intent=groundedIntent('What is ready to download?');
 const result=await read(intent,[product,brand],'view=ready');
 assert.equal(result.reference.items.length,2);
 const follow=privateFollowupIntent('Open the second one',[{local_kind:'files',outcome:'local_read',local_reference:result.reference}])[2];
 const exact=await read(follow,[brand],'q='+brand.id);
 assert.equal(exact.links[1].label,'Play ROVOR logo animation');
 assert.ok(exact.links[1].href.endsWith(brand.id+'/'+brand.output_sha256));
 assert.ok((await read(follow,[product],'q='+brand.id)).unavailable);
 assert.ok((await read(intent,[{...brand,artifact_type:undefined}],'view=ready')).unavailable);
});
test('latest video checks timestamps and specific titles cannot substitute another clip',async()=>{
 const result=await read(groundedIntent('Play my latest video'),[product,brand],'q=motion%20clip&view=ready');
 assert.deepEqual(result.links.map(x=>x.label),['Play ROVOR logo animation']);
 assert.deepEqual((await read(groundedIntent('Play the product animation'),[brand],'q=product%20motion%20clip&view=ready')).links,[]);
 assert.equal(groundedIntent('Create a new video'),null);
});
test('spreadsheet export preserves quotes and refuses unsafe or partial tables',()=>{
 const table='| Name | Note |\n| --- | :---: |\n| Jane | "Yes, please" |';
 assert.equal(writtenExport(table),'"Name","Note"\r\n"Jane","""Yes, please"""\r\n');
 for(const t of [table+'\n| Short |',table.replace('Jane','=A1'),table.replace('Jane',' +1'),table+'\nMore'])assert.equal(writtenExport(t),null);
 assert.ok(incompleteWrittenResult('~~~js\nlet a='));
 assert.ok(!incompleteWrittenResult('~~~js\nlet a=1\n~~~'));
});

test('portrait video is separately playable and never substituted for the square source',async()=>{
 const portrait={...product,id:'c'.repeat(32),title:'Portrait Blender product motion clip',finished_at:now-20};
 const all=await read(groundedIntent('Show me my saved videos'),[product,brand,portrait],'q=motion%20clip&view=ready');assert(all.links.some(l=>l.label==='Play portrait product animation'&&l.href.endsWith(portrait.id+'/'+portrait.output_sha256)));
 const exact=await read(groundedIntent('Play the portrait product animation'),[product,portrait],'q=portrait%20blender%20product%20motion%20clip&view=ready');assert.equal(exact.links.length,1);assert.equal(exact.links[0].label,'Play portrait product animation');
 const square=await read(groundedIntent('Play the product animation'),[portrait,product],'q=product%20motion%20clip&view=ready');assert.equal(square.links.length,1);assert.equal(square.links[0].label,'Play product animation');
});
