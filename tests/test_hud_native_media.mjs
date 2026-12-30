import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {MEDIA_FORMAT,MEDIA_IMAGE,MEDIA_TITLE,validMuxedMP4,nativeMediaDemand,finishNativeMedia,nativeMediaFile,GRAPHICS_FORMAT,GRAPHICS_IMAGE,GRAPHICS_RECIPE,GRAPHICS_TITLE,BRAND_SHA,nativeGraphicsDemand,claimNativeGraphics,finishNativeGraphics} from '../integrations/hud-cloud/native-media.mjs';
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

 f.db.close();
});
