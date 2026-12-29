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
 CREATE TABLE hud_public_terminal_archives_v4(task_id TEXT,artifact_id INTEGER,sha256 TEXT,bytes INTEGER,state TEXT,content_b64 TEXT);`);
 sqlite.prepare("INSERT INTO hud_public_terminal_tasks_v4 VALUES(?,?,?,'complete',123,?)").run(id,operation,commit,'sha256:'+sha);
 sqlite.prepare("INSERT INTO hud_public_terminal_archives_v4 VALUES(?,123,?,?,'saved',?)").run(id,sha,outer.length,outer.toString('base64'));
 if(profile==='product_composite_handoff')sqlite.prepare('INSERT INTO hud_blender_composite_profiles VALUES(?)').run(id);
 else if(profile==='product_motion')sqlite.prepare('INSERT INTO hud_blender_motion_profiles VALUES(?)').run(id);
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

test('product motion validates exact original editable scene, real silent MP4, and byte-range playback',{skip:!ffmpeg},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'rovor-motion-fixture-'));
 try{
  const target=join(dir,'clip.mp4'),r=spawnSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','testsrc2=size=480x480:rate=24','-frames:v','60','-an','-c:v','libx264','-crf','25','-pix_fmt','yuv420p','-movflags','+faststart','-threads','2',target],{encoding:'utf8',timeout:30000});assert.equal(r.status,0,r.stderr);
  const video=readFileSync(target),chunk=(kind,b)=>{const h=Buffer.alloc(8);h.writeUInt32BE(b.length);h.write(kind,4);const end=Buffer.alloc(4);end.writeUInt32BE(crc32(Buffer.concat([h.subarray(4),b])));return Buffer.concat([h,b,end]);};
  const hdr=Buffer.alloc(13);hdr.writeUInt32BE(480,0);hdr.writeUInt32BE(480,4);hdr[8]=8;hdr[9]=2;
  const raw=Buffer.alloc(480*(1+480*3));for(let y=0;y<120;y++)randomBytes(480*3).copy(raw,y*(1+480*3)+1);
  const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
  const blend=Buffer.concat([Buffer.from('BLENDER'),randomBytes(15000)]),files=[['rovor-product-motion.blend',blend],['rovor-product-motion-preview.png',png],['rovor-product-motion-silent.mp4',video]];
  const manifest={format:'rovor-blender-product-motion-v1',blender:'4.5.14',source_commit:REV,profile:'product_motion',request_id:ID,inference_used:false,website_publication:false,public_repo_build:true,media:{width:480,height:480,fps:24,frames:60,duration_ms:2500,codec:'h264',audio:false},first_frame_sha256:'a'.repeat(64),last_frame_sha256:'b'.repeat(64),files:files.map(([name,b])=>({name,bytes:b.length,sha256:hash(b)}))};
  const outer=zip([...files,['manifest.json',JSON.stringify(manifest)]]),f=fixture('blender_studio_scene',outer,{profile:'product_motion'});
  try{
   const preview=await terminalPreviewFile(f.db,ID,f.sha,'bytes=0-127');assert.equal(preview.status,206);assert.equal(preview.headers.get('Content-Type'),'video/mp4');assert.deepEqual(Buffer.from(await preview.arrayBuffer()),video.subarray(0,128));
   const packageFile=await terminalPackageFile(f.db,ID,f.sha);assert.match(packageFile.headers.get('Content-Disposition'),/product-motion/);assert.deepEqual(Buffer.from(await packageFile.arrayBuffer()),outer);
   const bad=zip([...files,['manifest.json',JSON.stringify({...manifest,media:{...manifest.media,audio:true}})]]);await assert.rejects(verifyTerminalPreview(bad,{id:ID,operation:'blender_studio_scene',commit:REV,sha:hash(bad),profile:'product_motion'}));
   await assert.rejects(verifyTerminalPreview(outer,{id:ID,operation:'blender_studio_scene',commit:REV,sha:f.sha,profile:'product_pedestal'}));
  }finally{f.sqlite.close();}
 }finally{rmSync(dir,{recursive:true,force:true});}
});
