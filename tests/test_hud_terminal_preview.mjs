import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash,randomBytes} from 'node:crypto';
import {deflateRawSync,deflateSync} from 'node:zlib';
import {mkdtempSync,readFileSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {terminalPreviewFile,terminalPackageFile,readTerminalZip,verifyTerminalPreview,rasterPreviewResponse} from '../integrations/hud-cloud/terminal-preview.mjs';
const ROOT=dirname(dirname(fileURLToPath(import.meta.url))),REV='f'.repeat(40),ID='a'.repeat(32);
const hash=b=>createHash('sha256').update(b).digest('hex');
function crc32(data){let c=0xffffffff;for(const x of data){c^=x;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
// Actual inner recipe ZIPs are produced by the repository Python compiler.
// Wrap them in the two ordinary Actions-style ZIP encodings (seekable and
// streaming data descriptor), not a fictitious PNG/MP4 or PK header fixture.
function zip(entries,{descriptor=false}={}){
 const locals=[],centrals=[];let offset=0;
 for(const [name,value,override={}] of entries){
  const data=Buffer.from(value),packed=deflateRawSync(data),label=Buffer.from(name),crc=crc32(data),flags=descriptor?8:0;
  const l=Buffer.alloc(30+label.length);l.writeUInt32LE(0x04034b50);l.writeUInt16LE(20,4);l.writeUInt16LE(flags,6);l.writeUInt16LE(8,8);
  if(!descriptor){l.writeUInt32LE(crc,14);l.writeUInt32LE(packed.length,18);l.writeUInt32LE(data.length,22);}
  l.writeUInt16LE(label.length,26);label.copy(l,30);
  const d=Buffer.alloc(descriptor?16:0);if(descriptor){d.writeUInt32LE(0x08074b50);d.writeUInt32LE(crc,4);d.writeUInt32LE(packed.length,8);d.writeUInt32LE(data.length,12);}
  const c=Buffer.alloc(46+label.length);c.writeUInt32LE(0x02014b50);c.writeUInt16LE(0x314,4);c.writeUInt16LE(20,6);c.writeUInt16LE(flags,8);c.writeUInt16LE(8,10);
  c.writeUInt32LE(crc,16);c.writeUInt32LE(packed.length,20);c.writeUInt32LE(data.length,24);c.writeUInt16LE(label.length,28);
  c.writeUInt32LE(override.external??0x81a40000,38);c.writeUInt32LE(override.offset??offset,42);label.copy(c,46);
  locals.push(l,packed,d);centrals.push(c);offset+=l.length+packed.length+d.length;
 }
 const central=Buffer.concat(centrals),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(central.length,12);end.writeUInt32LE(offset,16);
 return Buffer.concat([...locals,central,end]);
}
function recipe(operation){
 const output=mkdtempSync(join(tmpdir(),'rovor-preview-'));
 try{
  const r=spawnSync('python3',[join(ROOT,'tools/employee_public_terminal.py'),'--operation',operation,'--request-id',ID,'--revision',REV,
   '--logo',join(ROOT,'dashboard/command-center/rovor-mark.svg'),'--output',output],{encoding:'utf8',timeout:120000});
  assert.equal(r.status,0,r.stderr||r.error?.message);
  return {inner:readFileSync(join(output,operation+'.zip')),receipt:readFileSync(join(output,'receipt.json'))};
 }finally{rmSync(output,{recursive:true,force:true});}
}
function wrap(operation,kit,descriptor=true){
 return zip([[operation+'.zip',kit.inner],['receipt.json',kit.receipt]],{descriptor});
}
function fixture(operation,outer,{id=ID,commit=REV,sha=hash(outer),profile=null}={}){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(`CREATE TABLE hud_public_terminal_tasks_v4(id TEXT,operation TEXT,commit_sha TEXT,state TEXT,artifact_id INTEGER,artifact_digest TEXT);
 CREATE TABLE hud_blender_scene_profiles(id TEXT,profile TEXT);
 CREATE TABLE hud_blender_composite_profiles(id TEXT);
 CREATE TABLE hud_blender_motion_profiles(id TEXT);
 CREATE TABLE hud_blender_portrait_profiles(id TEXT);
 CREATE TABLE hud_blender_character_profiles(id TEXT);
 CREATE TABLE hud_public_terminal_archives_v4(task_id TEXT,artifact_id INTEGER,sha256 TEXT,bytes INTEGER,state TEXT,content_b64 TEXT);`);
 sqlite.prepare("INSERT INTO hud_public_terminal_tasks_v4 VALUES(?,?,?,'complete',123,?)").run(id,operation,commit,'sha256:'+sha);
 sqlite.prepare("INSERT INTO hud_public_terminal_archives_v4 VALUES(?,123,?,?,'saved',?)").run(id,sha,outer.length,outer.toString('base64'));
 if(profile==='product_composite_handoff')sqlite.prepare('INSERT INTO hud_blender_composite_profiles VALUES(?)').run(id);
 else if(profile==='product_motion')sqlite.prepare('INSERT INTO hud_blender_motion_profiles VALUES(?)').run(id);
 else if(profile==='product_motion_portrait')sqlite.prepare('INSERT INTO hud_blender_portrait_profiles VALUES(?)').run(id);
 else if(profile==='character')sqlite.prepare('INSERT INTO hud_blender_character_profiles VALUES(?)').run(id);
 else if(profile)sqlite.prepare('INSERT INTO hud_blender_scene_profiles VALUES(?,?)').run(id,profile);
 const db={prepare(sql){const stmt=sqlite.prepare(sql);return{bind(...args){return{async first(){return stmt.get(...args)||null;}};}};}};
 return {db,sha,sqlite,id};
}
const python=spawnSync('python3',['--version']).status===0;
const ffmpeg=spawnSync('ffmpeg',['-version']).status===0&&spawnSync('ffprobe',['-version']).status===0;
const raster=spawnSync('rsvg-convert',['--version']).status===0||/librsvg/.test(spawnSync('ffmpeg',['-decoders'],{encoding:'utf8'}).stdout||'');

test('actual website starter opens as an exact private inert inline responsive preview without scripts, form or network',{skip:!python},async()=>{
 const kit=recipe('website_starter_kit');
 for(const descriptor of [false,true]){
  const outer=wrap('website_starter_kit',kit,descriptor),s=fixture('website_starter_kit',outer);
  try{
   const preview=await terminalPreviewFile(s.db,s.id,s.sha);
   assert(preview);assert.equal(preview.status,200);assert.match(preview.headers.get('Content-Type'),/^text\/html/);
   assert.match(preview.headers.get('Content-Security-Policy'),/script-src 'none'.*connect-src 'none'.*form-action 'none'/);
   assert.match(preview.headers.get('Cache-Control'),/private, no-store/);
   const html=await preview.text();assert.match(html,/Get the right help/);assert.match(html,/PRIVATE PREVIEW/);
   assert.match(html,/<style>.*@media\(max-width:720px\)/s);assert.match(html,/<input disabled/);
   assert.doesNotMatch(html,/<(?:script|form|link|iframe|img)\b|https?:\/\//i);
   assert.equal(await terminalPreviewFile(s.db,s.id,'e'.repeat(64)),null);
  }finally{s.sqlite.close();}
 }
});

test('actual brand kit displays the byte-exact original SVG on a private dark preview',{skip:!python},async()=>{
 const kit=recipe('brand_asset_kit'),outer=wrap('brand_asset_kit',kit),s=fixture('brand_asset_kit',outer);
 try{const preview=await terminalPreviewFile(s.db,s.id,s.sha);assert(preview);const html=await preview.text();
  assert(html.includes(readFileSync(join(ROOT,'dashboard/command-center/rovor-mark.svg'),'utf8')));
  assert.match(html,/Exact original logo/);assert.doesNotMatch(html,/<script|<form/);
 }finally{s.sqlite.close();}
});

test('one-tap package delivers the byte-exact inner kit with original wrapper digest and no auth bypass',{skip:!python},async()=>{
 const {handle}=await import('../integrations/hud-cloud/worker.mjs');
 const kit=recipe('brand_asset_kit'),outer=wrap('brand_asset_kit',kit),s=fixture('brand_asset_kit',outer),token='r'.repeat(40);
 const path='https://rovor-hud-telemetry.rovordigital.workers.dev/api/hud/tools/terminal-package/'+s.id+'/'+s.sha;
 try{
  const response=await terminalPackageFile(s.db,s.id,s.sha);assert(response);
  assert.equal(response.headers.get('X-ROVOR-Artifact-SHA256'),hash(kit.inner));
  assert.equal(response.headers.get('X-ROVOR-Outer-Artifact-SHA256'),s.sha);
  assert.equal(response.headers.get('Content-Type'),'application/zip');assert.match(response.headers.get('Content-Disposition'),/^attachment;/);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),kit.inner);
  assert.equal((await handle(new Request(path),{DB:s.db,HUD_READER_TOKEN:token})).status,401);
  const authorized=await handle(new Request(path,{headers:{Authorization:'Bearer '+token}}),{DB:s.db,HUD_READER_TOKEN:token});
  assert.equal(authorized.status,200);assert.deepEqual(Buffer.from(await authorized.arrayBuffer()),kit.inner);
  assert.equal((await handle(new Request(path+'?extra=1',{headers:{Authorization:'Bearer '+token}}),{DB:s.db,HUD_READER_TOKEN:token})).status,405);
  assert.equal(await terminalPackageFile(s.db,s.id,'e'.repeat(64)),null);
  s.sqlite.prepare("UPDATE hud_public_terminal_tasks_v4 SET commit_sha=?").run('e'.repeat(40));
  assert.equal(await terminalPackageFile(s.db,s.id,s.sha),null);
 }finally{s.sqlite.close();}
});
test('actual rendered silent logo MP4 is returned byte-exact, including Safari single range and suffix requests',{skip:!(python&&ffmpeg&&raster)},async()=>{
 const kit=recipe('brand_motion_clip'),outer=wrap('brand_motion_clip',kit),s=fixture('brand_motion_clip',outer);
 try{
  assert(outer.length<=131072,'actual motion outer ZIP fits private archive cap');
  const verified=await verifyTerminalPreview(outer,{id:ID,operation:'brand_motion_clip',commit:REV,sha:s.sha});
  const bytes=verified.inner.get('rovor-brand-motion-silent.mp4');
  const full=await terminalPreviewFile(s.db,s.id,s.sha);assert(full);assert.equal(full.headers.get('Content-Type'),'video/mp4');assert.equal(full.headers.get('Accept-Ranges'),'bytes');
  assert.deepEqual(Buffer.from(await full.arrayBuffer()),Buffer.from(bytes));
  const poster=await terminalPreviewFile(s.db,s.id,s.sha,null,true);assert.equal(poster.headers.get('Content-Type'),'image/jpeg');assert.deepEqual(Buffer.from(await poster.arrayBuffer()),Buffer.from(verified.inner.get('preview.jpg')));assert.equal(await terminalPreviewFile(s.db,s.id,s.sha,'bytes=0-1',true),null);
  const range=await terminalPreviewFile(s.db,s.id,s.sha,'bytes=0-1');assert.equal(range.status,206);assert.equal(range.headers.get('Content-Range'),'bytes 0-1/'+bytes.length);assert.deepEqual(Buffer.from(await range.arrayBuffer()),Buffer.from(bytes.subarray(0,2)));
  const suffix=await terminalPreviewFile(s.db,s.id,s.sha,'bytes=-15');assert.equal(suffix.status,206);assert.deepEqual(Buffer.from(await suffix.arrayBuffer()),Buffer.from(bytes.subarray(-15)));
  assert.equal((await terminalPreviewFile(s.db,s.id,s.sha,'bytes=0-1,4-5')).status,416);
 }finally{s.sqlite.close();}
});

test('rejects duplicate or traversal names, symlink modes, overlap, extraneous files and inflated bounds',async()=>{
 const data=Buffer.from('safe content');
 for(const bad of [
  zip([['../secret',data]]),
  zip([['safe.txt',data,{external:0xa1ff0000}]]),
  zip([['safe.txt',data],['safe.txt',data]]),
  zip([['safe.txt',data,{offset:1}]]),
  zip([['safe.txt',data],['extra.txt',data]]),
  zip([['safe.txt',Buffer.alloc(10000,'x')]])
 ])await assert.rejects(()=>readTerminalZip(bad,{'safe.txt':512}));
 const legit=zip([['safe.txt',data]],{descriptor:true});assert.deepEqual(Buffer.from((await readTerminalZip(legit,{'safe.txt':512})).get('safe.txt')),data);
 const broken=Buffer.from(legit);broken[40]^=0xff;await assert.rejects(()=>readTerminalZip(broken,{'safe.txt':512}));
});

test('rejects stale or mismatched manifest identity even when outer digest is valid',{skip:!python},async()=>{
 const kit=recipe('website_starter_kit'),outer=wrap('website_starter_kit',kit),wrong=fixture('website_starter_kit',outer,{commit:'b'.repeat(40)});
 try{assert.equal(await terminalPreviewFile(wrong.db,wrong.id,wrong.sha),null);}finally{wrong.sqlite.close();}
 const receipt=JSON.parse(kit.receipt);receipt.archive_sha256='0'.repeat(64);
 const altered=wrap('website_starter_kit',{inner:kit.inner,receipt:Buffer.from(JSON.stringify(receipt))}),s=fixture('website_starter_kit',altered);
 try{assert.equal(await terminalPreviewFile(s.db,s.id,s.sha),null);}finally{s.sqlite.close();}
});

test('native preview endpoint denies anonymous reads and returns actual verified HTML with the existing reader key',{skip:!python},async()=>{
 const {handle}=await import('../integrations/hud-cloud/worker.mjs');
 const kit=recipe('website_starter_kit'),s=fixture('website_starter_kit',wrap('website_starter_kit',kit)),token='r'.repeat(40);
 const path='https://rovor-hud-telemetry.rovordigital.workers.dev/api/hud/tools/terminal-preview/'+s.id+'/'+s.sha;
 try{
  assert.equal((await handle(new Request(path),{DB:s.db,HUD_READER_TOKEN:token})).status,401);
  const response=await handle(new Request(path,{headers:{Authorization:'Bearer '+token}}),{DB:s.db,HUD_READER_TOKEN:token});
  assert.equal(response.status,200);assert.match(await response.text(),/PRIVATE PREVIEW/);
  assert.equal((await handle(new Request(path+'?poster=1'),{DB:s.db,HUD_READER_TOKEN:token})).status,401);
  assert.equal((await handle(new Request(path+'?poster=1',{headers:{Authorization:'Bearer '+token}}),{DB:s.db,HUD_READER_TOKEN:token})).status,404);
  assert.equal((await handle(new Request(path+'?unexpected=1',{headers:{Authorization:'Bearer '+token}}),{DB:s.db,HUD_READER_TOKEN:token})).status,405);
 }finally{s.sqlite.close();}
});

test('real raster kit fits private archive and previews only verified PNG data with individual save links',{skip:!(python&&ffmpeg&&raster)},async()=>{
 const kit=recipe('brand_raster_kit'),outer=wrap('brand_raster_kit',kit),sha=hash(outer);
 assert(outer.length<=131072);
 const verified=await verifyTerminalPreview(outer,{id:ID,operation:'brand_raster_kit',commit:REV,sha});
 const preview=rasterPreviewResponse(verified.inner,sha);
 const html=await preview.text(),policy=preview.headers.get('Content-Security-Policy');
 assert.match(policy,/img-src data:/);assert.match(policy,/connect-src 'none'/);
 assert.match(html,/Five verified PNG assets/);assert.doesNotMatch(html,/<(?:script|form|iframe)|https?:\/\//i);
 assert.equal([...html.matchAll(/download="[^"]+\.png"/g)].length,5);
 assert.equal([...html.matchAll(/src="data:image\/png;base64,/g)].length,5);
 for(const name of ['rovor-mark-transparent-1024.png','rovor-mark-transparent-512.png','rovor-mark-transparent-256.png','favicon-32.png','apple-touch-icon.png']){
  const data=verified.inner.get(name);assert(data);assert(html.includes(Buffer.from(data).toString('base64')));
 }
 const altered=new Map(verified.inner);altered.get('favicon-32.png')[25]=6;
 assert.throws(()=>rasterPreviewResponse(altered,sha));
});

test('Blender flat archive requires exact dispatch identity and file digests and serves a private PNG',async()=>{
 // A generated PNG and a header fixture exercise the verifier; the real
 // repo Blender workflow separately builds and measures the actual scene.
 const chunk=(kind,b)=>{const h=Buffer.alloc(8);h.writeUInt32BE(b.length);h.write(kind,4);const end=Buffer.alloc(4);end.writeUInt32BE(crc32(Buffer.concat([h.subarray(4),b])));return Buffer.concat([h,b,end]);};
 const hdr=Buffer.alloc(13);hdr.writeUInt32BE(640,0);hdr.writeUInt32BE(640,4);hdr[8]=8;hdr[9]=2;
 const raw=Buffer.alloc(640*(1+640*3));for(let y=0;y<320;y++)randomBytes(640*3).copy(raw,y*(1+640*3)+1);
 const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
 const blend=Buffer.concat([Buffer.from('BLENDER'),randomBytes(180000)]);
 const files=[['rovor-orbital-studio.blend',blend],['rovor-orbital-preview.png',png]];
 const manifest={format:'rovor-blender-build-v1',blender:'4.5.14',source_commit:REV,request_id:ID,inference_used:false,website_publication:false,public_repo_build:true,width:640,height:640,files:files.map(([name,b])=>({name,bytes:b.length,sha256:hash(b)}))};
 const outer=zip([...files,['manifest.json',JSON.stringify(manifest)]],{descriptor:true});
 assert(outer.length>131072&&outer.length<2097152);
 const s=fixture('blender_studio_scene',outer);
 try{
  const result=await terminalPreviewFile(s.db,ID,s.sha);assert(result);assert.equal(result.headers.get('Content-Type'),'image/png');assert.deepEqual(Buffer.from(await result.arrayBuffer()),png);
  const archive=await terminalPackageFile(s.db,ID,s.sha);assert(archive);assert.deepEqual(Buffer.from(await archive.arrayBuffer()),outer);
  await assert.rejects(verifyTerminalPreview(outer,{id:'b'.repeat(32),operation:'blender_studio_scene',commit:REV,sha:s.sha}));
  const preset='product_pedestal',files2=[['rovor-product-pedestal.blend',blend],['rovor-product-pedestal-preview.png',png]];
  const manifest2={...manifest,format:'rovor-blender-build-v2',profile:preset,files:files2.map(([name,b])=>({name,bytes:b.length,sha256:hash(b)}))};
  const outer2=zip([...files2,['manifest.json',JSON.stringify(manifest2)]],{descriptor:true});
  const testPreset=fixture('blender_studio_scene',outer2,{profile:preset});
  try{
   const pp=await terminalPreviewFile(testPreset.db,ID,testPreset.sha);assert(pp);assert.deepEqual(Buffer.from(await pp.arrayBuffer()),png);
   await assert.rejects(verifyTerminalPreview(outer2,{id:ID,operation:'blender_studio_scene',commit:REV,sha:testPreset.sha}));
   await assert.rejects(verifyTerminalPreview(outer2,{id:ID,operation:'blender_studio_scene',commit:REV,sha:testPreset.sha,profile:'editorial_tunnel'}));
   await assert.rejects(verifyTerminalPreview(outer,{id:ID,operation:'blender_studio_scene',commit:REV,sha:s.sha,profile:preset}));
  }finally{testPreset.sqlite.close();}
  const glbModel=Buffer.from(JSON.stringify({asset:{version:'2.0'},meshes:[{primitives:[]}],buffers:[{byteLength:4}]}));
  const padded=Buffer.concat([glbModel,Buffer.alloc((4-glbModel.length%4)%4,32)]);
  const glb=Buffer.alloc(20+padded.length+12);glb.write('glTF');glb.writeUInt32LE(2,4);
  glb.writeUInt32LE(glb.length,8);glb.writeUInt32LE(padded.length,12);glb.write('JSON',16);padded.copy(glb,20);
  const bin=20+padded.length;glb.writeUInt32LE(4,bin);glb.writeUInt32LE(0x004e4942,bin+4);
  const modelFiles=[['rovor-character.blend',blend],['rovor-character-preview.png',png],['rovor-character.glb',glb]];
  const packCharacter=rows=>zip([...rows,['manifest.json',JSON.stringify({...manifest,format:'rovor-blender-build-v2',profile:'character',files:rows.map(([name,b])=>({name,bytes:b.length,sha256:hash(b)}))})]]);
  const modelArchive=packCharacter(modelFiles),c=fixture('blender_studio_scene',modelArchive,{profile:'character'});
  try{
   const preview=await terminalPreviewFile(c.db,ID,c.sha);assert.equal(preview.headers.get('Content-Type'),'image/png');
   assert.deepEqual(Buffer.from(await preview.arrayBuffer()),png);
   const pkg=await terminalPackageFile(c.db,ID,c.sha);assert.match(pkg.headers.get('Content-Disposition'),/rovor-character.zip/);
   assert.deepEqual(Buffer.from(await pkg.arrayBuffer()),modelArchive);
   const invalidModel=Buffer.from(glb);invalidModel.writeUInt32LE(99,4);
   const damaged=packCharacter([modelFiles[0],modelFiles[1],['rovor-character.glb',invalidModel]]);
   await assert.rejects(verifyTerminalPreview(damaged,{id:ID,operation:'blender_studio_scene',commit:REV,sha:hash(damaged),profile:'character'}));
  }finally{c.sqlite.close();}
  await assert.rejects(readTerminalZip(outer,{'manifest.json':8192,'rovor-orbital-preview.png':2097152,'rovor-orbital-studio.blend':2097152}));
  const bad=zip([...files,['manifest.json',JSON.stringify({...manifest,files:[{...manifest.files[0],sha256:'0'.repeat(64)},manifest.files[1]]})]]);
  await assert.rejects(verifyTerminalPreview(bad,{id:ID,operation:'blender_studio_scene',commit:REV,sha:hash(bad)}));
 }finally{s.sqlite.close();}
});

test('compositing handoff verifies exact separate PNG sequence, including real alpha and receipt identity',async()=>{
 const chunk=(kind,b)=>{const h=Buffer.alloc(8);h.writeUInt32BE(b.length);h.write(kind,4);const end=Buffer.alloc(4);end.writeUInt32BE(crc32(Buffer.concat([h.subarray(4),b])));return Buffer.concat([h,b,end]);};
 const png=(w,h,height=null)=>{
  const hdr=Buffer.alloc(13);hdr.writeUInt32BE(w);hdr.writeUInt32BE(h,4);hdr[8]=8;hdr[9]=6;
  const raw=Buffer.alloc(h*(1+w*4));
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*(1+w*4)+1+x*4;raw[p]=96;raw[p+1]=80;raw[p+2]=64;
   raw[p+3]=height===null?255:x>150&&x<300&&y>150&&y<150+height?255:x===150&&y>150&&y<150+height?128:0;}
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
 };
 const plate=png(640,640),sheet=png(960,640),files=[['pedestal_backdrop.png',plate],['pedestal_contact_sheet.png',sheet],['pedestal_composite_preview.png',plate],
  ...[30,60,90].map((n,i)=>['pedestal_fg_000'+(i+1)+'.png',png(640,640,n)]),['README.txt',Buffer.from('Moho import unverified')],
  ['verification.json',Buffer.from(JSON.stringify({format:'rovor-product-composite-handoff-v1',frame_count:3,width:640,height:640,opaque_foreground_pixels:[4300,8800,13200],foreground_centroids:[[200,170],[210,190],[220,220]],source_recipe_sha256:'b'.repeat(64),blender_render_verified:true,moho_import_verified:false}))]];
 const pack=(rows,request_id=ID)=>zip([...rows,['manifest.json',JSON.stringify({format:'rovor-blender-composite-build-v1',blender:'4.5.14',source_commit:REV,profile:'product_composite_handoff',request_id,inference_used:false,website_publication:false,public_repo_build:true,moho_import_verified:false,files:rows.map(([name,b])=>({name,bytes:b.length,sha256:hash(b)}))})]],{descriptor:true});
 const outer=pack(files),f=fixture('blender_studio_scene',outer,{profile:'product_composite_handoff'});
 try{
  const preview=await terminalPreviewFile(f.db,ID,f.sha);assert(preview);assert.deepEqual(Buffer.from(await preview.arrayBuffer()),sheet);
  const download=await terminalPackageFile(f.db,ID,f.sha);assert(download);assert.deepEqual(Buffer.from(await download.arrayBuffer()),outer);
  assert.match(download.headers.get('Content-Disposition'),/product-compositing-handoff/);
  for(const bad of [pack(files,'c'.repeat(32)),pack(files.map(([n,b])=>[n,n==='pedestal_fg_0001.png'?plate:b])),pack(files.map(([n,b])=>[n,n==='pedestal_fg_0002.png'?files[3][1]:b]))])
   await assert.rejects(verifyTerminalPreview(bad,{id:ID,operation:'blender_studio_scene',commit:REV,sha:hash(bad),profile:'product_composite_handoff'}));
 }finally{f.sqlite.close();}
});

for(const [profile,width,height] of [['product_motion',480,480],['product_motion_portrait',432,768]])test(profile+' validates exact editable scene, silent MP4 and byte-range playback',{skip:!ffmpeg},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'rovor-motion-fixture-'));
 try{
  const target=join(dir,'clip.mp4'),r=spawnSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','testsrc2=size='+width+'x'+height+':rate=24','-frames:v','60','-an','-c:v','libx264','-crf','25','-pix_fmt','yuv420p','-r','24','-fps_mode','cfr','-video_track_timescale','24000','-x264-params','bframes=0:keyint=24:min-keyint=24:scenecut=0','-movflags','+faststart','-threads','2',target],{encoding:'utf8',timeout:30000});assert.equal(r.status,0,r.stderr);
  const video=readFileSync(target),chunk=(kind,b)=>{const h=Buffer.alloc(8);h.writeUInt32BE(b.length);h.write(kind,4);const end=Buffer.alloc(4);end.writeUInt32BE(crc32(Buffer.concat([h.subarray(4),b])));return Buffer.concat([h,b,end]);};
  const hdr=Buffer.alloc(13);hdr.writeUInt32BE(width,0);hdr.writeUInt32BE(height,4);hdr[8]=8;hdr[9]=2;
  const raw=Buffer.alloc(height*(1+width*3));for(let y=0;y<120;y++)randomBytes(width*3).copy(raw,y*(1+width*3)+1);
  const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
  const blend=Buffer.concat([Buffer.from('BLENDER'),randomBytes(15000)]),files=[['rovor-product-motion.blend',blend],['rovor-product-motion-preview.png',png],['rovor-product-motion-silent.mp4',video]];
  const manifest={format:'rovor-blender-product-motion-v1',blender:'4.5.14',source_commit:REV,profile,request_id:ID,inference_used:false,website_publication:false,public_repo_build:true,media:{width,height,fps:24,frames:60,duration_ms:2500,codec:'h264',audio:false},first_frame_sha256:'a'.repeat(64),last_frame_sha256:'b'.repeat(64),files:files.map(([name,b])=>({name,bytes:b.length,sha256:hash(b)}))};
  const outer=zip([...files,['manifest.json',JSON.stringify(manifest)]]),f=fixture('blender_studio_scene',outer,{profile});
  await verifyTerminalPreview(outer,{id:ID,operation:'blender_studio_scene',commit:REV,sha:f.sha,profile});
  try{
   const preview=await terminalPreviewFile(f.db,ID,f.sha,'bytes=0-127');assert.equal(preview.status,206);assert.equal(preview.headers.get('Content-Type'),'video/mp4');assert.deepEqual(Buffer.from(await preview.arrayBuffer()),video.subarray(0,128));
   const poster=await terminalPreviewFile(f.db,ID,f.sha,null,true);assert.equal(poster.headers.get('Content-Type'),'image/png');assert.deepEqual(Buffer.from(await poster.arrayBuffer()),png);
   const {handle}=await import('../integrations/hud-cloud/worker.mjs'),token='r'.repeat(40),path='https://rovor-hud-telemetry.rovordigital.workers.dev/api/hud/tools/terminal-preview/'+ID+'/'+f.sha+'?poster=1';
   assert.equal((await handle(new Request(path),{DB:f.db,HUD_READER_TOKEN:token})).status,401);const authorized=await handle(new Request(path,{headers:{Authorization:'Bearer '+token}}),{DB:f.db,HUD_READER_TOKEN:token});assert.equal(authorized.status,200);assert.deepEqual(Buffer.from(await authorized.arrayBuffer()),png);
   const packageFile=await terminalPackageFile(f.db,ID,f.sha);assert.match(packageFile.headers.get('Content-Disposition'),profile==='product_motion_portrait'?/product-motion-portrait/:/product-motion\.zip/);assert.deepEqual(Buffer.from(await packageFile.arrayBuffer()),outer);
   const bad=zip([...files,['manifest.json',JSON.stringify({...manifest,media:{...manifest.media,audio:true}})]]);await assert.rejects(verifyTerminalPreview(bad,{id:ID,operation:'blender_studio_scene',commit:REV,sha:hash(bad),profile}));
   await assert.rejects(verifyTerminalPreview(outer,{id:ID,operation:'blender_studio_scene',commit:REV,sha:f.sha,profile:'product_pedestal'}));
   await assert.rejects(verifyTerminalPreview(outer,{id:ID,operation:'blender_studio_scene',commit:REV,sha:f.sha,profile:profile==='product_motion'?'product_motion_portrait':'product_motion'}));
  }finally{f.sqlite.close();}
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('original audio recipe is deterministic, bounded PCM, and distinct across source digests',async()=>{
 const {renderOriginalAudio,ORIGINAL_AUDIO_BYTES}=await import('../integrations/hud-cloud/original-audio.mjs');
 const a=renderOriginalAudio('a'.repeat(64)),b=renderOriginalAudio('b'.repeat(64));
 assert.equal(a.length,ORIGINAL_AUDIO_BYTES);assert.equal(hash(a),hash(renderOriginalAudio('a'.repeat(64))));assert.notEqual(hash(a),hash(b));
 const h=new DataView(a.buffer);assert.equal(h.getUint32(24,true),44100);assert.equal(h.getUint16(22,true),2);assert.equal(h.getUint32(40,true),441000);
 assert.equal(renderOriginalAudio('invalid'),null);
});

test('idle cloud saves one distinct playable private portfolio from five exact linked renders and independently accepted copy',{skip:!ffmpeg},async()=>{
 const {maintainMotionPortfolioEdition,projectMotionEdition,motionEditionFile,projectPortfolioPreview,PORTFOLIO_PROJECT,PORTFOLIO_JOB,PORTFOLIO_TASK}=await import('../integrations/hud-cloud/project-portfolio-preview.mjs');
 const {listArtifacts}=await import('../integrations/hud-cloud/artifact-library.mjs');const {artifactPage}=await import('../dashboard/command-center/native-v8-9/operator-workspace.mjs');
 const {projectDeliveryPacket}=await import('../integrations/hud-cloud/project-delivery-packet.mjs');const {verifyProjectPacket}=await import('../tools/rovor-private-live-readback.mjs');const {handle}=await import('../integrations/hud-cloud/worker.mjs');
 const creative='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1',now=Date.now(),approved=now-10000,sqlite=new DatabaseSync(':memory:');
 sqlite.exec(readFileSync(join(ROOT,'integrations/hud-cloud/schema.sql'),'utf8'));
 const db={prepare(sql){const stmt=sqlite.prepare(sql);return{bind(...args){return{async first(){return stmt.get(...args)||null;},async all(){return {results:stmt.all(...args)};},async run(){return {meta:{changes:Number(stmt.run(...args).changes)}};}};}};},async batch(q){sqlite.exec('BEGIN');try{const v=await Promise.all(q.map(x=>x.all()));sqlite.exec('COMMIT');return v;}catch(err){sqlite.exec('ROLLBACK');throw err;}}};
 const env={DB:db,ROVOR_HUD_RELEASE_SHA:REV,HUD_READER_TOKEN:'r'.repeat(48)};
 const dir=mkdtempSync(join(tmpdir(),'rovor-edition-test-'));
 try{
  sqlite.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=? WHERE id=1').run(REV,approved,now+3600000);
  const project=sqlite.prepare("INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,updated_at) VALUES(?,1,?,'Private studio project','Create reusable original work','','high','active','[]',?)");
  project.run(PORTFOLIO_PROJECT,'portfolio-fixture',now-9000);project.run(creative,'creative-fixture',now-9000);
  const profiles=['orbital','product_pedestal','editorial_tunnel','product_composite_handoff','product_motion'];
  const copy={headline:'A collection of original studio studies',intro:'These original public-safe concepts explore three-dimensional forms, product presentation and editorial imagery.',closing:'Explore these original concept studies.',entries:profiles.slice(0,4).map((id,i)=>({id,title:'Original concept '+(i+1),caption:'An original designed study exploring material, lighting and spatial composition.',alt:'An original studio composition with abstract geometric forms'}))};
  const output=JSON.stringify(copy),copySha=hash(output),review='ACCEPT\nExact public-safe copy is useful.',reviewSha=hash(review),reviewer='wr-'+PORTFOLIO_JOB;
  const job=sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256,error_code,human_review) VALUES(?,?,?,?,?,'Public fixture',?,?,?,?,?,'needs_review',?,?,?,?,'not_recorded')");
  job.run(PORTFOLIO_JOB,PORTFOLIO_TASK,'Saul','research','Studio portfolio copy',REV,'v2',now-8000,now-7900,now-7800,'fixture-copy',output,copySha,null);
  job.run(reviewer,PORTFOLIO_JOB,'Walter','checklist','Independent copy review',REV,copySha,now-7700,now-7600,now-7500,'fixture-review',review,reviewSha,'walter_accepted');
  sqlite.prepare("INSERT INTO hud_project_objective_assignments(job_id,project_id,project_revision,series_approved_at,objective,task_id,task_revision,source_commit,canonical_job_id,validated_release_sha,queued_at) VALUES(?,?,1,?,'win-qualified-clients',?,'v2',?,?,?,?)").run(PORTFOLIO_JOB,PORTFOLIO_PROJECT,approved,PORTFOLIO_TASK,REV,'gc-fixture-canonical',REV,now-8000);
  sqlite.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(PORTFOLIO_PROJECT,PORTFOLIO_JOB,now-8000);
  for(const [id,provider,model,sha,at] of [[PORTFOLIO_JOB,'groq','fixture-copy',copySha,now-7800],[reviewer,'cloudflare-ai','fixture-review',reviewSha,now-7500]]){
   sqlite.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,hash(id),now+1000,provider+'/'+model,provider,model,'fixture',at-30);
   sqlite.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,sha,provider,provider+'/'+model,model,10,10,at,'receipt-'+id,0);
  }
  sqlite.prepare('INSERT INTO hud_supervisor_reviews VALUES(?,?,?,?,?,?,?,?,?)').run(reviewer,PORTFOLIO_JOB,copySha,null,'groq',PORTFOLIO_PROJECT,1,approved,now-7700);
  const chunk=(kind,b)=>{const h=Buffer.alloc(8);h.writeUInt32BE(b.length);h.write(kind,4);const end=Buffer.alloc(4);end.writeUInt32BE(crc32(Buffer.concat([h.subarray(4),b])));return Buffer.concat([h,b,end]);};
  function png(w,h,alphaHeight=null,noise=false){
   const hdr=Buffer.alloc(13);hdr.writeUInt32BE(w);hdr.writeUInt32BE(h,4);hdr[8]=8;hdr[9]=6;
   const raw=Buffer.alloc(h*(1+w*4));for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*(1+w*4)+1+x*4;raw[p]=96;raw[p+1]=80;raw[p+2]=64;raw[p+3]=alphaHeight===null?255:x>150&&x<300&&y>150&&y<150+alphaHeight?255:x===150&&y>150&&y<150+alphaHeight?128:0;}
   if(noise){for(let y=0;y<20;y++)randomBytes(w*4).copy(raw,y*(1+w*4)+1);}
   return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
  }
  const still=png(640,640,null,true),plate=png(640,640),sheet=png(960,640),blend=Buffer.concat([Buffer.from('BLENDER'),randomBytes(15000)]);
  const target=join(dir,'clip.mp4'),rr=spawnSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','testsrc2=size=480x480:rate=24','-frames:v','60','-an','-c:v','libx264','-crf','25','-pix_fmt','yuv420p','-movflags','+faststart','-threads','2',target],{encoding:'utf8',timeout:30000});assert.equal(rr.status,0,rr.stderr);const video=readFileSync(target),poster=png(480,480,null,true);
  const refs=[];
  for(let i=0;i<profiles.length;i++){
   const profile=profiles[i],id=(i+1).toString(16).repeat(32);let rows,manifest={blender:'4.5.14',source_commit:REV,request_id:id,inference_used:false,website_publication:false,public_repo_build:true};
   if(i<3){
    const prefix=['rovor-orbital','rovor-product-pedestal','rovor-editorial-tunnel'][i];rows=[[prefix+(i===0?'-studio':'')+'.blend',blend],[prefix+'-preview.png',still]];manifest={...manifest,format:i===0?'rovor-blender-build-v1':'rovor-blender-build-v2',...(i?{profile}:{}),width:640,height:640};
   }else if(i===3){
    rows=[['pedestal_backdrop.png',plate],['pedestal_contact_sheet.png',sheet],['pedestal_composite_preview.png',plate],...[30,60,90].map((v,j)=>['pedestal_fg_000'+(j+1)+'.png',png(640,640,v)]),['README.txt',Buffer.from('Moho import unverified')],['verification.json',Buffer.from(JSON.stringify({format:'rovor-product-composite-handoff-v1',frame_count:3,width:640,height:640,opaque_foreground_pixels:[4300,8800,13200],foreground_centroids:[[200,170],[210,190],[220,220]],source_recipe_sha256:'b'.repeat(64),blender_render_verified:true,moho_import_verified:false}))]];manifest={...manifest,format:'rovor-blender-composite-build-v1',profile,moho_import_verified:false};
   }else{
    rows=[['rovor-product-motion.blend',blend],['rovor-product-motion-preview.png',poster],['rovor-product-motion-silent.mp4',video]];
    manifest={...manifest,format:'rovor-blender-product-motion-v1',profile,media:{width:480,height:480,fps:24,frames:60,duration_ms:2500,codec:'h264',audio:false},first_frame_sha256:'a'.repeat(64),last_frame_sha256:'b'.repeat(64)};
   }
   manifest.files=rows.map(([name,b])=>({name,bytes:b.length,sha256:hash(b)}));const outer=zip([...rows,['manifest.json',JSON.stringify(manifest)]]),sha=hash(outer);
   sqlite.prepare("INSERT INTO hud_public_terminal_tasks_v4(id,operation,state,created_at,updated_at,run_id,commit_sha,artifact_id,artifact_bytes,artifact_digest,artifact_expires_at) VALUES(?,'blender_studio_scene','dispatching',?,?,?,?,?,?,?,?)").run(id,now-1000,now-500,100+i,REV,200+i,outer.length,'sha256:'+sha,now+1000000);
   if(i===1||i===2)sqlite.prepare('INSERT INTO hud_blender_scene_profiles VALUES(?,?)').run(id,profile);
   if(i===3)sqlite.prepare('INSERT INTO hud_blender_composite_profiles VALUES(?)').run(id);if(i===4)sqlite.prepare('INSERT INTO hud_blender_motion_profiles VALUES(?)').run(id);
   sqlite.prepare("UPDATE hud_public_terminal_tasks_v4 SET state='complete' WHERE id=?").run(id);
   sqlite.prepare("INSERT INTO hud_public_terminal_archives_v4(task_id,artifact_id,sha256,bytes,attempts,next_at,state,saved_at,content_b64) VALUES(?,?,?,?,1,?,'saved',?,?)").run(id,200+i,sha,outer.length,now-500,now-400,outer.toString('base64'));
   sqlite.prepare('INSERT INTO hud_project_terminal_links_v4 VALUES(?,?,?,?,?)').run(creative,id,sha,1,now-300);refs.push({id,sha256:sha,bytes:outer.length});
  }
  // STOP blocks creation. Even with exact sources, only already-approved
  // business scope may assemble the private file.
  sqlite.prepare('UPDATE hud_cloud_workforce_control SET enabled=0 WHERE id=1').run();assert.equal((await maintainMotionPortfolioEdition(env,now)).saved,false);
  sqlite.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
  const old=await projectPortfolioPreview(db,PORTFOLIO_PROJECT,copySha,now),stillHTML=await old.text();assert(!stillHTML.includes('data:video/mp4'));
  const result=await maintainMotionPortfolioEdition(env,now);assert.deepEqual(result,{state:'saved',saved:true});
  const meta=await projectMotionEdition(db,PORTFOLIO_PROJECT);assert(meta&&meta.inference_used===false);assert.equal(meta.source_refs.length,5);assert.equal(meta.copy_sha256,copySha);assert.equal(meta.review_sha256,reviewSha);
  assert.equal((await maintainMotionPortfolioEdition(env,now+1000)).state,'already_saved');assert.equal(sqlite.prepare('SELECT count(*) n FROM hud_hosted_workforce_usage').get().n,2);
  const page=await motionEditionFile(db,PORTFOLIO_PROJECT,meta.id,meta.sha256),html=await page.text();assert.equal(hash(html),meta.sha256);assert.match(page.headers.get('Content-Security-Policy'),/media-src data:/);assert.equal(Buffer.from(html.match(/data:video\/mp4;base64,([A-Za-z0-9+/]+=*)/)[1],'base64').compare(video),0);assert(!/<script|<form|https?:\/\//i.test(html));
  assert.equal(await (await projectPortfolioPreview(db,PORTFOLIO_PROJECT,copySha,now+1000)).text(),stillHTML,'old exact preview unchanged');
  const uri='https://rovor-hud-telemetry.rovordigital.workers.dev'+meta.href+'?download=1';assert.equal((await handle(new Request(uri),env,now+1000)).status,401);
  const downloaded=await handle(new Request(uri,{headers:{Cookie:'rovor_hud_reader='+'r'.repeat(48)}}),env,now+1000);assert.equal(downloaded.status,200);assert.equal(downloaded.headers.get('X-ROVOR-Artifact-SHA256'),meta.sha256);assert.match(downloaded.headers.get('Content-Disposition'),/motion-portfolio\.html/);assert.equal(await downloaded.text(),html);
  assert.equal((await motionEditionFile(db,creative,meta.id,meta.sha256)).status,400);
  const indexed=await listArtifacts(db,new URLSearchParams({q:'motion portfolio',view:'ready'}),now+1000);assert.equal(indexed.status,200);assert.equal(indexed.body.items.length,1);const projected=artifactPage(indexed.body,'motion portfolio',now+1000,'ready').files[0];assert.equal(projected.href,meta.href+'?download=1');
  const packet=await projectDeliveryPacket(db,PORTFOLIO_PROJECT,1,now+1000,false,true);assert.equal(packet.status,200);const packetBytes=Buffer.from(await packet.arrayBuffer());const detail={project:{id:PORTFOLIO_PROJECT,revision:1},assignments:[{id:PORTFOLIO_JOB,output_sha256:copySha,state:'needs_review'}],terminal_files:refs,motion_portfolio:meta};
  assert.equal(verifyProjectPacket(packetBytes,detail).motion_portfolio_verified,true);
  assert.throws(()=>sqlite.prepare("UPDATE hud_project_motion_portfolio_editions SET html='' WHERE id=?").run(meta.id),/motion_edition_immutable/);
  const {maintainOriginalAudio,originalAudioFile,ORIGINAL_AUDIO_BYTES}=await import('../integrations/hud-cloud/original-audio.mjs');
  const {groundedIntent}=await import('../dashboard/command-center/native-v8-9/chat-read-intents.mjs');
  const {groundedFiles}=await import('../dashboard/command-center/native-v8-9/chat-private-read-tools.mjs');
  const audioEnv={...env,ROVOR_VPS_PACKET_CAPACITY:true};
  sqlite.prepare('INSERT OR REPLACE INTO hud_hosted_worker_contact(id,observed_at) VALUES(1,?)').run(now);
  assert.equal((await maintainOriginalAudio(env,now)).saved,false,'not a free Cloudflare worker CPU job');
  sqlite.prepare('UPDATE hud_cloud_workforce_control SET enabled=0 WHERE id=1').run();assert.equal((await maintainOriginalAudio(audioEnv,now)).saved,false);
  sqlite.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
  assert.equal((await maintainOriginalAudio(audioEnv,now)).saved,true);
  const score=sqlite.prepare('SELECT * FROM hud_project_original_audio').get();assert.equal(score.bytes,ORIGINAL_AUDIO_BYTES);assert.equal(score.source_id,refs[4].id);assert.equal(score.source_sha256,refs[4].sha256);
  assert.equal((await maintainOriginalAudio(audioEnv,now+1)).saved,false,'no repeat');
  assert.equal(sqlite.prepare('SELECT count(*) n FROM hud_hosted_workforce_usage').get().n,2,'no inference');
  const scoreFile=await originalAudioFile(db,score.id,score.sha256);assert.equal(scoreFile.headers.get('Content-Type'),'audio/wav');assert.equal(hash(Buffer.from(await scoreFile.arrayBuffer())),score.sha256);
  const scorePath='/api/hud/tools/original-audio-preview/'+score.id+'/'+score.sha256,scoreUri='https://rovor-hud-telemetry.rovordigital.workers.dev'+scorePath;
  assert.equal((await handle(new Request(scoreUri),env,now+1)).status,401);const played=await handle(new Request(scoreUri,{headers:{Cookie:'rovor_hud_reader='+'r'.repeat(48)}}),env,now+1);assert.equal(played.status,200);assert.equal(played.headers.get('Content-Type'),'audio/wav');
  const index=await listArtifacts(db,new URLSearchParams({q:'original soundtrack',view:'ready'}),now+1);assert.equal(index.status,200);assert.equal(index.body.items.length,1);assert.equal(index.body.items[0].artifact_type,'audio_wav');
  assert.equal(artifactPage(index.body,'original soundtrack',now+1,'ready').files[0].previewHref,scorePath);
  const intent=groundedIntent('Play our original soundtrack');const links=await groundedFiles(index.body,intent,now+1);assert.equal(links.links[1].href,scorePath);
  assert.throws(()=>sqlite.prepare('UPDATE hud_project_original_audio SET content_b64=? WHERE id=?').run('changed',score.id),/original_audio_immutable/);

 }finally{sqlite.close();rmSync(dir,{recursive:true,force:true});}
});


test('original audio recipe on-demand background music saves actual playable PCM, respects STOP, and never resubmits',async()=>{
 const {queueBackgroundMusic,readBackgroundMusic,backgroundMusicFile,renderBackgroundMusic,validBackgroundMusic,BACKGROUND_MUSIC_BYTES}=await import('../integrations/hud-cloud/background-music.mjs');
 const {listArtifacts}=await import('../integrations/hud-cloud/artifact-library.mjs');
 const {artifactPage}=await import('../dashboard/command-center/native-v8-9/operator-workspace.mjs');
 const {requestBackgroundMusic}=await import('../dashboard/command-center/native-v8-9/chat-private-read-tools.mjs');
 const sqlite=new DatabaseSync(':memory:'),now=Date.parse('2026-12-31T08:00:00Z');
 sqlite.exec(readFileSync(join(ROOT,'integrations/hud-cloud/schema.sql'),'utf8'));
 const DB={prepare(sql){const stmt=sqlite.prepare(sql);let args=[];const h={bind(...v){args=v;return h;},first:async()=>stmt.get(...args)??null,all:async()=>({results:stmt.all(...args)}),run:async()=>({meta:{changes:Number(stmt.run(...args).changes)}})};return h;}};
 try{
 const env={DB,ROVOR_VPS_PACKET_CAPACITY:true,ROVOR_HUD_RELEASE_SHA:REV},body={client_id:'a'.repeat(31)+'1',style:'ambient',seconds:12};
 const denied=await queueBackgroundMusic(env,body,now);assert.equal(denied.status,409);assert.equal(denied.body.error,'workforce_stopped');
 sqlite.prepare('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1').run();
 assert.equal((await queueBackgroundMusic(env,{...body,seconds:120},now)).status,400);
 assert.equal((await queueBackgroundMusic({...env,ROVOR_VPS_PACKET_CAPACITY:false},body,now)).status,404);
 const result=await queueBackgroundMusic(env,body,now);assert.equal(result.status,201);assert.equal(result.body.inference_used,false);const j=result.body.job;
 assert.equal(j.bytes,BACKGROUND_MUSIC_BYTES[2]);assert.equal(j.bytes,1152044);assert.equal(j.state,'complete');assert.equal(j.title,'Original background music');
 assert.equal((await queueBackgroundMusic(env,body,now+1)).status,200);assert.equal((await queueBackgroundMusic(env,{...body,style:'upbeat'},now+1)).status,409);
 assert.equal((await readBackgroundMusic(env,body.client_id)).body.job.sha256,j.sha256);
 const {handle}=await import('../integrations/hud-cloud/worker.mjs'),token='r'.repeat(40),origin='https://rovor-hud-telemetry.rovordigital.workers.dev',authEnv={...env,HUD_READER_TOKEN:token};
 assert.equal((await handle(new Request(origin+j.preview),authEnv)).status,401);
 const actual=await handle(new Request(origin+j.preview,{headers:{Authorization:'Bearer '+token}}),authEnv);
 assert.equal(actual.status,200);assert.equal(actual.headers.get('Content-Type'),'audio/wav');assert.equal(hash(new Uint8Array(await actual.arrayBuffer())),j.sha256);
 const resumed=await handle(new Request(origin+'/api/hud/tools/background-music',{method:'POST',headers:{Cookie:'rovor_hud_reader='+token,Origin:origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'},body:JSON.stringify(body)}),authEnv);
 assert.equal(resumed.status,200);assert.equal((await resumed.json()).job.sha256,j.sha256);

 const served=await backgroundMusicFile(DB,j.id,j.sha256,true);assert.equal(served.headers.get('Content-Type'),'audio/wav');assert.equal(served.headers.get('X-ROVOR-Artifact-SHA256'),j.sha256);
 const wav=new Uint8Array(await served.arrayBuffer());assert(validBackgroundMusic(wav,12));assert.equal(hash(wav),j.sha256);
 const view=new DataView(wav.buffer,wav.byteOffset,wav.byteLength),levels=[];for(let i=44;i<wav.length;i+=4)levels.push(view.getInt16(i,true));
 assert(levels.some(x=>Math.abs(x)>2500));assert(levels.every(x=>Math.abs(x)<32767));
 assert.equal(hash(renderBackgroundMusic(j.id,'ambient',12)),j.sha256);
 assert.notEqual(hash(renderBackgroundMusic('a'.repeat(31)+'2','ambient',12)),j.sha256);
 assert.notEqual(hash(renderBackgroundMusic(j.id,'upbeat',12)),j.sha256);
 assert.equal(await backgroundMusicFile(DB,j.id,'f'.repeat(64),true),null);
 assert.throws(()=>sqlite.prepare("UPDATE hud_background_music SET style='upbeat' WHERE id=?").run(j.id),/background_music_immutable/);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_usage').get().n,0);
 const files=await listArtifacts(DB,new URLSearchParams({q:'background music',view:'ready'}),now+1);assert.equal(files.status,200);assert.equal(files.body.items.length,1);
 assert.equal(artifactPage(files.body,'background music',now+1,'ready').files[0].previewHref,j.preview);
 const calls=[];const received=await requestBackgroundMusic({style:'ambient',seconds:12},async(path,opts)=>{
  calls.push([path,opts.method||'GET']);if(opts.method==='POST')throw Error('lost transport response');
  return Response.json(result.body);
 },j.id);
 assert.deepEqual(calls,[['/api/hud/tools/background-music','POST'],['/api/hud/tools/background-music/'+j.id,'GET']]);assert.equal(received.links[1].href,j.preview);
 sqlite.prepare('UPDATE hud_cloud_workforce_control SET enabled=0 WHERE id=1').run();
 assert.equal((await queueBackgroundMusic(env,body,now+2)).status,200,'read-only repeat remains available');
 assert.equal((await queueBackgroundMusic(env,{...body,client_id:'b'.repeat(32)},now+2)).status,409);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_background_music').get().n,1);
 }finally{sqlite.close();}
});
