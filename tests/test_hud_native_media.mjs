import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {MEDIA_FORMAT,MEDIA_IMAGE,MEDIA_TITLE,validMuxedMP4,nativeMediaDemand,finishNativeMedia,nativeMediaFile,GRAPHICS_FORMAT,GRAPHICS_IMAGE,GRAPHICS_RECIPE,GRAPHICS_TITLE,BRAND_SHA,nativeGraphicsDemand,claimNativeGraphics,finishNativeGraphics,saveGraphicsRevision,GRAPHICS_REVISION_TITLE} from '../integrations/hud-cloud/native-media.mjs';
import {handle} from '../integrations/hud-cloud/worker.mjs';
import {listArtifacts} from '../integrations/hud-cloud/artifact-library.mjs';
import {artifactPage} from '../dashboard/command-center/native-v8-9/operator-workspace.mjs';
const NOW=1798612300000,H=x=>createHash('sha256').update(x).digest('hex'),ID='1'.repeat(32),AUDIO='2'.repeat(32),SOURCE='3'.repeat(32),PROJECT='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1',VS='4'.repeat(64),AS='5'.repeat(64),LEASE='6'.repeat(64);
const box=(name,data)=>{const b=Buffer.alloc(8);b.writeUInt32BE(data.length+8);b.write(name,4);return Buffer.concat([b,data]);};
const track=name=>box('trak',box('mdia',box('hdlr',Buffer.concat([Buffer.alloc(8),Buffer.from(name),Buffer.alloc(12)]))));
const document=(sound=true)=>Buffer.concat([box('ftyp',Buffer.from('isom')),box('moov',Buffer.concat([track('vide'),...(sound?[track('soun')]:[])])),box('mdat',Buffer.alloc(5000))]);
function fixture(){const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));db.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();db.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').run('a'.repeat(40),NOW-1000,NOW+86400000);
 db.prepare("INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,updated_at) VALUES(?,1,?,'Creative','Original assets','','high','active','[]',?)").run(PROJECT,PROJECT,NOW);
 db.prepare("INSERT INTO hud_public_terminal_tasks_v4(id,operation,state,created_at,updated_at) VALUES(?,'blender_studio_scene','complete',?,?)").run(SOURCE,NOW,NOW);
 db.prepare("INSERT INTO hud_project_original_audio VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run(AUDIO,PROJECT,1,NOW-1000,SOURCE,'7'.repeat(64),'original-product-motion-score-v1','a'.repeat(40),'Original soundtrack for Blender product motion','A'.repeat(588060),AS,441044,NOW);
 db.prepare("INSERT INTO hud_project_muxed_media(id,audio_id,project_id,project_revision,series_approved_at,video_sha256,audio_sha256,state,lease_sha256,expires_at,created_at) VALUES(?,?,?,?,?,?,?,'running',?,?,?)").run(ID,AUDIO,PROJECT,1,NOW-1000,VS,AS,H(LEASE),NOW+120000,NOW);
 const DB={prepare(sql){let a=[];const stmt=db.prepare(sql),x={bind(...args){a=args;return x;},async first(){return stmt.get(...a)??null;},async all(){return {results:stmt.all(...a)};},async run(){return {meta:{changes:Number(stmt.run(...a).changes)}};}};return x;}};return {db,env:{DB,ROVOR_VPS_PACKET_CAPACITY:true}};
}
test('verified private MP4 requires audio and video, preserves exact receipt, and is playable in HUD',async()=>{
 const f=fixture(),data=document();assert.ok(validMuxedMP4(data));assert.equal(validMuxedMP4(document(false)),false);assert.equal(validMuxedMP4(data.subarray(0,100)),false);
 assert.equal(await nativeMediaDemand(f.env,NOW),false);
 const result={format:MEDIA_FORMAT,job_id:ID,image:MEDIA_IMAGE,video_sha256:VS,audio_sha256:AS,state:'complete',bytes:data.length,sha256:H(data),content_b64:data.toString('base64')};
 const body={job_id:ID,lease_token:LEASE,result};
 assert.equal((await finishNativeMedia(f.env,{...body,lease_token:'f'.repeat(64)},NOW+1)).status,409);
 assert.equal((await finishNativeMedia(f.env,{...body,result:{...result,image:'sha256:'+'f'.repeat(64)}},NOW+1)).status,409);
 assert.equal((await finishNativeMedia(f.env,{...body,result:{...result,sha256:'f'.repeat(64)}},NOW+1)).status,400);
 assert.equal((await finishNativeMedia(f.env,body,NOW+2)).body.state,'complete');
 assert.equal((await finishNativeMedia(f.env,body,NOW+3)).body.state,'complete');
 const file=await nativeMediaFile(f.env.DB,ID,H(data),true,'bytes=0-31');assert.equal(file.status,206);assert.equal(file.headers.get('Content-Type'),'video/mp4');assert.deepEqual(Buffer.from(await file.arrayBuffer()),data.subarray(0,32));
 const index=await listArtifacts(f.env.DB,new URLSearchParams({q:'with soundtrack',view:'ready'}),NOW+4);assert.equal(index.status,200);assert.equal(index.body.items[0].title,MEDIA_TITLE);assert.equal(index.body.items[0].artifact_type,'media_mp4');
 const model=artifactPage(index.body,'with soundtrack',NOW+4,'ready');assert.equal(model.files[0].previewHref,'/api/hud/tools/media-preview/'+ID+'/'+H(data));assert.equal(model.files[0].media,true);
 f.db.close();
});

test('next graphics recipe is gated on the real saved FFmpeg source and saves a verified poster and playable video once',async()=>{
 const f=fixture(),data=document();assert.equal(await nativeGraphicsDemand(f.env,NOW),false);
 const mux={format:MEDIA_FORMAT,job_id:ID,image:MEDIA_IMAGE,video_sha256:VS,audio_sha256:AS,state:'complete',bytes:data.length,sha256:H(data),content_b64:data.toString('base64')};
 assert.equal((await finishNativeMedia(f.env,{job_id:ID,lease_token:LEASE,result:mux},NOW+2)).body.state,'complete');
 assert.equal(await nativeGraphicsDemand(f.env,NOW+3),true);
 f.db.exec('UPDATE hud_cloud_workforce_control SET enabled=0');assert.equal(await nativeGraphicsDemand(f.env,NOW+3),false);
 f.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const claim=(await claimNativeGraphics(f.env,{format:GRAPHICS_FORMAT,image:GRAPHICS_IMAGE},NOW+4)).body.job;
 assert.equal(claim.recipe,GRAPHICS_RECIPE);assert.equal(claim.brand_sha256,BRAND_SHA);
 const poster=Buffer.alloc(2048);Buffer.from([137,80,78,71,13,10,26,10]).copy(poster);poster.writeUInt32BE(400,16);poster.writeUInt32BE(400,20);
 const result={format:GRAPHICS_FORMAT,job_id:claim.job_id,image:GRAPHICS_IMAGE,recipe:GRAPHICS_RECIPE,brand_sha256:BRAND_SHA,state:'complete',bytes:data.length,sha256:H(data),content_b64:data.toString('base64'),poster_bytes:poster.length,poster_sha256:H(poster),poster_b64:poster.toString('base64')};
 const body={job_id:claim.job_id,lease_token:claim.lease_token,result};
 assert.equal((await finishNativeGraphics(f.env,{...body,result:{...result,poster_sha256:'a'.repeat(64)}},NOW+5)).status,400);
 assert.equal((await finishNativeGraphics(f.env,body,NOW+6)).body.state,'complete');
 assert.equal(await nativeGraphicsDemand(f.env,NOW+7),false);
 const thumb=await nativeMediaFile(f.env.DB,claim.job_id,H(data),true,null,true);assert.equal(thumb.headers.get('Content-Type'),'image/png');assert.deepEqual(Buffer.from(await thumb.arrayBuffer()),poster);
 const index=await listArtifacts(f.env.DB,new URLSearchParams({q:'studio motion ident',view:'ready'}),NOW+7);assert.equal(index.status,200);assert.equal(index.body.items[0].title,GRAPHICS_TITLE);assert.ok(artifactPage(index.body,'studio motion ident',NOW+7,'ready').files[0].media);
 // Files → Videos and Ask "show my saved videos" use this exact shared
 // gallery search; neither verified MP4 happens to contain "motion clip".
 const gallery=await listArtifacts(f.env.DB,new URLSearchParams({q:'motion clip',view:'ready'}),NOW+7);
 assert.equal(gallery.status,200);
 const cards=artifactPage(gallery.body,'motion clip',NOW+7,'ready').files;
 assert.deepEqual(cards.map(x=>x.id),[claim.job_id,ID]);
 assert.ok(cards.every(x=>x.media&&x.previewHref.startsWith('/api/hud/tools/media-preview/')));
 const unrelated=await listArtifacts(f.env.DB,new URLSearchParams({q:'unrelated clip',view:'ready'}),NOW+7);
 assert.equal(unrelated.body.items.length,0);
 // A genuine new file keeps the original immutable and is independently discoverable.
 const edited=Buffer.from(data);edited[edited.length-1]=7;const revisedPoster=Buffer.from(poster);revisedPoster[revisedPoster.length-1]=2;
 const revision={source_id:claim.job_id,source_sha256:H(data),sha256:H(edited),bytes:edited.length,content_b64:edited.toString('base64'),poster_sha256:H(revisedPoster),poster_bytes:revisedPoster.length,poster_b64:revisedPoster.toString('base64')};
 assert.equal((await saveGraphicsRevision(f.env,{...revision,source_sha256:'a'.repeat(64)},NOW+8)).status,404);
 assert.equal((await saveGraphicsRevision(f.env,{...revision,sha256:'a'.repeat(64)},NOW+8)).status,400);
 assert.equal((await saveGraphicsRevision({...f.env,ROVOR_VPS_PACKET_CAPACITY:false},revision,NOW+8)).status,400);
 f.db.exec('UPDATE hud_cloud_workforce_control SET enabled=0');assert.equal((await saveGraphicsRevision(f.env,revision,NOW+8)).status,409);
 f.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const writer='w'.repeat(48),reader='r'.repeat(48),env={...f.env,HUD_WRITER_TOKEN:writer,HUD_READER_TOKEN:reader};
 const endpoint='https://hud.example/api/hud/workforce/graphics-revision';
 const submit=(token,headers={},url=endpoint)=>handle(new Request(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...headers},body:JSON.stringify(revision)}),env,NOW+9);
 assert.equal((await submit(reader)).status,401);assert.equal((await submit(writer,{Origin:'https://hud.example'})).status,403);assert.equal((await submit(writer,{},endpoint+'?x=1')).status,403);
 const imported=await submit(writer);assert.equal(imported.status,201);const saved={status:imported.status,body:await imported.json()};assert.equal(saved.body.duplicate,false);
 const replay=await saveGraphicsRevision(f.env,revision,NOW+10);assert.equal(replay.status,200);assert.equal(replay.body.id,saved.body.id);assert.equal(replay.body.duplicate,true);
 const originalRead=await nativeMediaFile(f.env.DB,claim.job_id,H(data),true);assert.deepEqual(Buffer.from(await originalRead.arrayBuffer()),data);
 const revisedRead=await nativeMediaFile(f.env.DB,saved.body.id,H(edited),true);assert.deepEqual(Buffer.from(await revisedRead.arrayBuffer()),edited);
 const range=await nativeMediaFile(f.env.DB,saved.body.id,H(edited),true,'bytes=0-31');assert.equal(range.status,206);assert.deepEqual(Buffer.from(await range.arrayBuffer()),edited.subarray(0,32));
 const revisedThumb=await nativeMediaFile(f.env.DB,saved.body.id,H(edited),true,null,true);assert.deepEqual(Buffer.from(await revisedThumb.arrayBuffer()),revisedPoster);
 const newer=await listArtifacts(f.env.DB,new URLSearchParams({q:'motion clip',view:'ready'}),NOW+11);assert.equal(newer.status,200);assert.equal(newer.body.items[0].title,GRAPHICS_REVISION_TITLE);
 const visible=artifactPage(newer.body,'motion clip',NOW+11,'ready').files;assert.deepEqual(visible.map(x=>x.id),[saved.body.id,claim.job_id,ID]);assert.ok(visible.every(x=>x.media&&x.previewHref.startsWith('/api/hud/tools/media-preview/')));
 assert.throws(()=>f.db.prepare('DELETE FROM hud_project_graphics_revisions WHERE id=?').run(saved.body.id),/graphics_revision_immutable/);


 f.db.close();
});

test('explicit commercial is not an ident, can be requested once and saved as playable private MP4',async()=>{
 const {COMMERCIAL_RECIPE,COMMERCIAL_TITLE,recordCommercialCapability,queueCommercial,readCommercial}=await import('../integrations/hud-cloud/native-commercial.mjs');
 const f=fixture(),id='d'.repeat(32),data=document();
 const request={client_id:id,recipe:COMMERCIAL_RECIPE};
 assert.equal((await queueCommercial(f.env,request,NOW)).status,409,'no fake capability');
 await recordCommercialCapability(f.env,NOW);
 f.db.exec('UPDATE hud_cloud_workforce_control SET enabled=0');assert.equal((await queueCommercial(f.env,request,NOW)).status,409);
 f.db.exec('UPDATE hud_cloud_workforce_control SET enabled=1');f.db.exec("UPDATE hud_project_muxed_media SET state='failed' WHERE state='running'");
 assert.equal((await queueCommercial(f.env,request,NOW)).status,202);
 assert.equal((await queueCommercial(f.env,request,NOW+1)).status,200);
 assert.equal((await queueCommercial(f.env,{client_id:'e'.repeat(32),recipe:COMMERCIAL_RECIPE},NOW+1)).status,409);
 assert.equal(await nativeGraphicsDemand(f.env,NOW+1),false,'old broker cannot request new recipe');
 assert.equal(await nativeGraphicsDemand(f.env,NOW+1,true),true);
 const old=(await claimNativeGraphics(f.env,{format:GRAPHICS_FORMAT,image:GRAPHICS_IMAGE},NOW+1)).body.job;
 assert.equal(old,null);
 const claim=(await claimNativeGraphics(f.env,{format:GRAPHICS_FORMAT,image:GRAPHICS_IMAGE,commercial_recipe:COMMERCIAL_RECIPE},NOW+2)).body.job;
 assert.equal(claim.job_id,id);assert.equal(claim.recipe,COMMERCIAL_RECIPE);
 assert.equal(await nativeGraphicsDemand(f.env,NOW+3,true),false);
 const poster=Buffer.alloc(2048);Buffer.from([137,80,78,71,13,10,26,10]).copy(poster);poster.writeUInt32BE(400,16);poster.writeUInt32BE(400,20);
 const result={format:GRAPHICS_FORMAT,job_id:id,image:GRAPHICS_IMAGE,recipe:COMMERCIAL_RECIPE,brand_sha256:BRAND_SHA,state:'complete',bytes:data.length,sha256:H(data),content_b64:data.toString('base64'),poster_bytes:poster.length,poster_sha256:H(poster),poster_b64:poster.toString('base64')};
 assert.equal((await finishNativeGraphics(f.env,{job_id:id,lease_token:claim.lease_token,result:{...result,sha256:'a'.repeat(64)}},NOW+3)).status,400);
 assert.equal((await finishNativeGraphics(f.env,{job_id:id,lease_token:claim.lease_token,result},NOW+4)).body.state,'complete');
 assert.equal((await finishNativeGraphics(f.env,{job_id:id,lease_token:claim.lease_token,result},NOW+5)).body.state,'complete');
 const r=(await readCommercial(f.env,id,NOW+5)).body.job;
 assert.equal(r.title,COMMERCIAL_TITLE);assert.equal(r.preview,'/api/hud/tools/media-preview/'+id+'/'+H(data));
 const {handle}=await import('../integrations/hud-cloud/worker.mjs'),origin='https://rovor-hud-telemetry.rovordigital.workers.dev',token='r'.repeat(40),authEnv={...f.env,HUD_READER_TOKEN:token};
 assert.equal((await handle(new Request(origin+r.preview),authEnv,NOW+5)).status,401);
 const authRead=await handle(new Request(origin+'/api/hud/tools/commercial/'+id,{headers:{Authorization:'Bearer '+token}}),authEnv,NOW+5);
 assert.equal(authRead.status,200);assert.equal((await authRead.json()).job.preview,r.preview);
 const resumed=await handle(new Request(origin+'/api/hud/tools/commercial',{method:'POST',headers:{Cookie:'rovor_hud_reader='+token,Origin:origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'},body:JSON.stringify(request)}),authEnv,NOW+5);
 assert.equal(resumed.status,200);assert.equal((await resumed.json()).job.sha256,r.sha256);

 const file=await nativeMediaFile(f.env.DB,id,H(data),true,'bytes=0-31');assert.equal(file.status,206);assert.equal(file.headers.get('Content-Type'),'video/mp4');assert.deepEqual(Buffer.from(await file.arrayBuffer()),data.subarray(0,32));
 const index=await listArtifacts(f.env.DB,new URLSearchParams({q:'commercial',view:'ready'}),NOW+6);assert.equal(index.status,200);assert.equal(index.body.items[0].title,COMMERCIAL_TITLE);
 assert.equal(artifactPage(index.body,'commercial',NOW+6,'ready').files[0].media,true);
 f.db.close();
});
