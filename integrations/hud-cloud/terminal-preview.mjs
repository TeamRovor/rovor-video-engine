// Exact private D1 terminal artifact preview. The caller authenticates the
// ordinary HUD browser. No network, writes, supplied paths, or model calls.
// Only previously verified fixed recipe outputs are decoded; no arbitrary
// archive content is ever published or executed.
import {terminalArchiveFile} from './terminal-archive.mjs';
const ID=/^[a-f0-9]{32}$/,HASH=/^[a-f0-9]{64}$/,COMMIT=/^[a-f0-9]{40}$/;
const MAX_ARCHIVE=131072,MAX_EXPANDED=196608,MANIFEST='manifest.json';
import {validBlenderProfile,profileSql,publicProfile,COMPOSITE_PROFILE,MOTION_PROFILE,PORTRAIT_PROFILE,CHARACTER_PROFILE,isMotionProfile} from './blender-profiles.mjs';
const BLENDER='blender_studio_scene',BLENDER_ARCHIVE=2097152,BLENDER_EXPANDED=3145728;
const LOGO_PATH='dashboard/command-center/rovor-mark.svg';
const LOGO_SHA='b216cfcf97912ee299b0a034e5411085ceffc42038f36da46de76d117f4851ce';
const SITE_HASH='1c88fd4f9a9d78c35287b1b2051ad85edacd57b8fa1baf1e4ecf73a8503c2ce5';
const CSS_HASH='650869e7378ebb31ece8e92426fe8f168169459c22883cbe38c54e4b2e579ce2';
const MOTION='rovor-brand-motion-silent.mp4',PRODUCT_MOTION='rovor-product-motion-silent.mp4';
const rasterProfile=Object.freeze([
 {name:'apple-touch-icon.png',width:180,height:180,transparent:false},
 {name:'favicon-32.png',width:32,height:32,transparent:false},
 {name:'rovor-mark-transparent-1024.png',width:1024,height:1024,transparent:true},
 {name:'rovor-mark-transparent-256.png',width:256,height:256,transparent:true},
 {name:'rovor-mark-transparent-512.png',width:512,height:512,transparent:true}
]);

const filesFor=Object.freeze({
 website_starter_kit:{'index.html':16384,'styles.css':16384,'preview.js':4096,'README.md':8192},
 brand_asset_kit:{'rovor-mark.svg':16384,'preview.html':16384,'README.md':8192},
 brand_motion_clip:{[MOTION]:MAX_ARCHIVE,'preview.jpg':32768,'rovor-mark.svg':16384,'README.md':8192},
 brand_raster_kit:{...Object.fromEntries(rasterProfile.map(x=>[x.name,65536])),'rovor-mark.svg':16384,'README.md':8192},
 blender_studio_scene:{'rovor-orbital-studio.blend':2097152,'rovor-orbital-preview.png':1048576}
});
const fatal=new TextDecoder('utf-8',{fatal:true});
const invalid=()=>{throw Error('terminal_preview_invalid');};
const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
const keys=(obj,expect)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).sort().join('|')===[...expect].sort().join('|');
const eq=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b);
const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let n=0;n<8;n++)i=i&1?0xedb88320^(i>>>1):i>>>1;return i>>>0;});
function crc32(bytes){let crc=0xffffffff;for(const x of bytes)crc=crcTable[(crc^x)&255]^(crc>>>8);return (crc^0xffffffff)>>>0;}
function extraSafe(view,at,n){
 const end=at+n;
 while(at<end){if(at+4>end)invalid();const tag=view.getUint16(at,true),len=view.getUint16(at+2,true);at+=4;
  // Only innocuous timestamp/UID metadata; reject ZIP64, path overrides,
  // links and all unknown extra records. No extraction to filesystem.
  if(![0x5455,0x7875,0x000a].includes(tag)||at+len>end)invalid();at+=len;}
}
async function inflateExact(bytes,size,method){
 if(method===0){if(bytes.length!==size)invalid();return bytes;}
 if(method!==8)invalid();
 const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
 const out=new Uint8Array(size);let at=0;
 try{for(;;){const r=await reader.read();if(r.done)break;if(at+r.value.length>size)invalid();out.set(r.value,at);at+=r.value.length;}}
 finally{await reader.cancel().catch(()=>{});}
 if(at!==size)invalid();return out;
}

// ZIP central directory and every local header must agree. No ZIP64,
// multi-disk, comments, directories, symlinks, encryption, gaps or overlap.
// Streaming decompression is bounded by independently validated declared size.
export async function readTerminalZip(bytes,limits,blender=false){
 const maxArchive=blender===true?BLENDER_ARCHIVE:MAX_ARCHIVE,maxExpanded=blender===true?BLENDER_EXPANDED:MAX_EXPANDED;
 if(!(bytes instanceof Uint8Array)||bytes.length<22||bytes.length>maxArchive||!limits||typeof limits!=='object')invalid();
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=a=>view.getUint16(a,true),u32=a=>view.getUint32(a,true);
 const e=bytes.length-22,count=u16(e+10),central=u32(e+16),centralSize=u32(e+12);
 const expected=Object.keys(limits);
 if(u32(e)!==0x06054b50||u16(e+4)!==0||u16(e+6)!==0||u16(e+8)!==count||u16(e+20)!==0||
  count!==expected.length||count<1||count>(blender&&expected.length===9?9:8)||central<30||central+centralSize!==e)invalid();
 let at=central,total=0;const entries=[],seen=new Set();
 for(let i=0;i<count;i++){
  if(at+46>e||u32(at)!==0x02014b50)invalid();
  const flags=u16(at+8),method=u16(at+10),crc=u32(at+16),compressed=u32(at+20),size=u32(at+24),
   nl=u16(at+28),xl=u16(at+30),cl=u16(at+32),external=u32(at+38),offset=u32(at+42);
  if(u16(at+6)>20||u16(at+34)!==0||cl!==0||nl<1||nl>64||xl>512||at+46+nl+xl>e||
   (flags&~0x080e)!==0||![0,8].includes(method)||compressed<1||size<1||compressed>maxArchive||size>maxExpanded||
   size>compressed*300||offset>=central||(external&0x10)!==0)invalid();
  const mode=(external>>>16)&0xf000;if(mode!==0&&mode!==0x8000)invalid();
  const name=fatal.decode(bytes.subarray(at+46,at+46+nl));
  if(!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/.test(name)||!Object.hasOwn(limits,name)||seen.has(name)||size>limits[name])invalid();
  extraSafe(view,at+46+nl,xl);seen.add(name);total+=size;if(total>maxExpanded)invalid();
  entries.push({name,flags,method,crc,compressed,size,offset});at+=46+nl+xl;
 }
 if(at!==e||seen.size!==expected.length)invalid();
 entries.sort((a,b)=>a.offset-b.offset);let next=0;const result=new Map();
 for(const item of entries){
  const a=item.offset,descriptor=(item.flags&8)!==0;
  if(a!==next||a+30>central||u32(a)!==0x04034b50||u16(a+4)>20||u16(a+6)!==item.flags||u16(a+8)!==item.method)invalid();
  const nl=u16(a+26),xl=u16(a+28),start=a+30+nl+xl,end=start+item.compressed;
  if(nl<1||nl>64||xl>512||end>central||fatal.decode(bytes.subarray(a+30,a+30+nl))!==item.name)invalid();
  const local=[u32(a+14),u32(a+18),u32(a+22)],values=[item.crc,item.compressed,item.size];
  if(local.some((v,i)=>v!==values[i]&&!(descriptor&&v===0)))invalid();
  extraSafe(view,a+30+nl,xl);next=end;
  if(descriptor){
   if(next+12>central)invalid();if(u32(next)===0x08074b50)next+=4;
   if(next+12>central||u32(next)!==item.crc||u32(next+4)!==item.compressed||u32(next+8)!==item.size)invalid();next+=12;
  }
  const data=await inflateExact(bytes.subarray(start,end),item.size,item.method);
  if(crc32(data)!==item.crc)invalid();result.set(item.name,data);
 }
 if(next!==central)invalid();return result;
}
const json=bytes=>JSON.parse(fatal.decode(bytes));
const profile={audio_streams:0,codec:'h264',duration_seconds:4,fps:60,frames:240,height:1080,pixel_format:'yuv420p',video_streams:1,width:1080};
const equalProfile=p=>keys(p,Object.keys(profile))&&Object.entries(profile).every(([k,v])=>p[k]===v);
function mp4Silent(bytes,width=1080,height=1080,max=MAX_ARCHIVE,frames=null,fps=null){
 // Ensure the measured media receipt is also consistent with a real local
 // MP4 container: exactly one video track, no audio/other tracks or box
 // lengths outside the byte array. Browser receives only these exact bytes.
 if(bytes.length<1024||bytes.length>max)return false;
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const boxes=(start,end)=>{const rows=[];for(let p=start;p<end;){if(p+8>end||rows.length>100)invalid();
   const n=view.getUint32(p),type=String.fromCharCode(...bytes.subarray(p+4,p+8));
   if(n<8||p+n>end)invalid();rows.push({type,start:p+8,end:p+n});p+=n;}return rows;};
 const one=(rows,type)=>{const v=rows.filter(x=>x.type===type);if(v.length!==1)invalid();return v[0];};
 const nested=x=>boxes(x.start,x.end);
 try{const root=boxes(0,bytes.length);if(root[0]?.type!=='ftyp')return false;
  one(root,'mdat');const moov=one(root,'moov'),track=one(nested(moov),'trak'),media=one(nested(track),'mdia'),handler=one(nested(media),'hdlr');
  if(handler.start+12>handler.end||String.fromCharCode(...bytes.subarray(handler.start+8,handler.start+12))!=='vide')return false;
  const stbl=nested(one(nested(one(nested(media),'minf')),'stbl')),stsd=one(stbl,'stsd');
  if(frames!==null){
   const mdhd=one(nested(media),'mdhd'),version=view.getUint8(mdhd.start);
   if(![0,1].includes(version)||mdhd.start+(version===0?20:32)>mdhd.end)return false;
   const scale=view.getUint32(mdhd.start+(version===0?12:20));
   const duration=version===0?view.getUint32(mdhd.start+16):Number(view.getBigUint64(mdhd.start+24));
   if(!Number.isSafeInteger(duration)||scale<1||scale>1e9||duration*fps!==scale*frames)return false;
   const stts=one(stbl,'stts'),stsz=one(stbl,'stsz');
   if(stts.start+8>stts.end||stsz.start+12>stsz.end||view.getUint32(stsz.start+8)!==frames)return false;
   const count=view.getUint32(stts.start+4);if(count<1||count>frames||stts.start+8+count*8!==stts.end)return false;
   let samples=0;for(let i=0;i<count;i++){const at=stts.start+8+i*8,n=view.getUint32(at),ticks=view.getUint32(at+4);if(n<1||ticks*fps!==scale)return false;samples+=n;}
   if(samples!==frames)return false;
  }
  if(stsd.start+16>stsd.end||view.getUint32(stsd.start+4)!==1)return false;
  const sample=boxes(stsd.start+8,stsd.end);
  return sample.length===1&&sample[0].type==='avc1'&&sample[0].start+28<=sample[0].end&&
   view.getUint16(sample[0].start+24)===width&&view.getUint16(sample[0].start+26)===height;
 }catch{return false;}
}

function verifiedRaster(profile,inner){
 if(!Array.isArray(profile)||profile.length!==rasterProfile.length)return false;
 for(let i=0;i<profile.length;i++){
  const got=profile[i],expect=rasterProfile[i],bytes=inner.get(expect.name);
  if(!keys(got,Object.keys(expect))||!Object.entries(expect).every(([k,v])=>got[k]===v)||
   !bytes||bytes.length<33||bytes.length>65536)return false;
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(v.getUint32(0)!==0x89504e47||v.getUint32(4)!==0x0d0a1a0a||v.getUint32(8)!==13||
   v.getUint32(12)!==0x49484452||v.getUint32(16)!==expect.width||v.getUint32(20)!==expect.height||
   bytes[24]!==8||bytes[25]!== (expect.transparent?6:2)||bytes[26]!==0||bytes[27]!==0||bytes[28]!==0||
   v.getUint32(bytes.length-12)!==0||v.getUint32(bytes.length-8)!==0x49454e44)return false;
 }
 return true;
}
// The Blender build is already one flat GitHub ZIP. It contains only an
// editable scene, a real PNG, and the fixed signed-run-bound manifest. Do
// not execute the scene, render untrusted content, or expose an arbitrary URL.

// The fixed compositing build contains separately rendered PNG assets, not
// a second .blend. Inspect actual foreground alpha after bounded zlib decode.
const compositeFrames=['pedestal_fg_0001.png','pedestal_fg_0002.png','pedestal_fg_0003.png'];
const compositeImages={'pedestal_backdrop.png':[640,640],...Object.fromEntries(compositeFrames.map(x=>[x,[640,640]])),
 'pedestal_contact_sheet.png':[960,640],'pedestal_composite_preview.png':[640,640]};
const compositeLimits={...Object.fromEntries(Object.keys(compositeImages).map(x=>[x,1048576])),'README.txt':8192,'verification.json':8192};
async function pngAlphaStats(bytes,w,h,foreground=false){
 if(!bytes||bytes.length<33||bytes.length>1048576)invalid();
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(v.getUint32(0)!==0x89504e47||v.getUint32(4)!==0x0d0a1a0a||
  v.getUint32(8)!==13||v.getUint32(12)!==0x49484452||v.getUint32(16)!==w||v.getUint32(20)!==h||
  bytes[24]!==8||!(foreground?[6]:[2,6]).includes(bytes[25])||bytes[26]!==0||bytes[27]!==0||bytes[28]!==0||
  v.getUint32(bytes.length-12)!==0||v.getUint32(bytes.length-8)!==0x49454e44)invalid();
 // Foreground verification checks the actual decoded alpha plane, not IHDR.
 if(!foreground)return null;
 let p=8,parts=[],seenEnd=false;
 while(p<bytes.length){
  if(p+12>bytes.length||parts.length>128)invalid();
  const n=v.getUint32(p),type=v.getUint32(p+4),end=p+8+n;
  if(n>1048576||end+4>bytes.length||crc32(bytes.subarray(p+4,end))!==v.getUint32(end))invalid();
  if(type===0x49444154)parts.push(bytes.subarray(p+8,end)); // IDAT
  if(type===0x49454e44){if(n!==0||end+4!==bytes.length)invalid();seenEnd=true;}
  p=end+4;
 }
 if(!seenEnd||!parts.length)invalid();
 const stride=w*4,expected=(stride+1)*h,out=new Uint8Array(expected);
 const reader=new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
 let at=0;
 try{for(;;){const r=await reader.read();if(r.done)break;if(at+r.value.length>expected)invalid();out.set(r.value,at);at+=r.value.length;}}
 finally{await reader.cancel().catch(()=>{});}
 if(at!==expected)invalid();
 let prev=new Uint8Array(stride),row=new Uint8Array(stride),opaque=0,transparent=0,edges=0;
 const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;};
 for(let y=0;y<h;y++){
  const base=y*(stride+1),filter=out[base];if(filter>4)invalid();
  for(let x=0;x<stride;x++){
   const a=x>=4?row[x-4]:0,b=prev[x],c=x>=4?prev[x-4]:0;
   row[x]=(out[base+1+x]+(filter===0?0:filter===1?a:filter===2?b:filter===3?Math.floor((a+b)/2):paeth(a,b,c)))&255;
   if(x%4===3){if(row[x]>=243)opaque++;else if(row[x]<=2)transparent++;else edges++;}
  }
  [prev,row]=[row,prev];
 }
 if(opaque<=1200||transparent<=w*h*.6||edges<=20)invalid();
 return opaque;
}
async function verifyCompositePreview(outer,{id,commit,sha}){
 const inner=await readTerminalZip(outer,{...compositeLimits,[MANIFEST]:8192},true),m=json(inner.get(MANIFEST));
 if(!keys(m,['format','blender','source_commit','profile','request_id','inference_used','website_publication','public_repo_build','moho_import_verified','files'])||
  m.format!=='rovor-blender-composite-build-v1'||m.blender!=='4.5.14'||m.source_commit!==commit||m.profile!==COMPOSITE_PROFILE||m.request_id!==id||
  m.inference_used!==false||m.website_publication!==false||m.public_repo_build!==true||m.moho_import_verified!==false||
  !Array.isArray(m.files)||m.files.length!==Object.keys(compositeLimits).length)invalid();
 const seen=new Set();
 for(const f of m.files){
  if(!keys(f,['name','bytes','sha256'])||!Object.hasOwn(compositeLimits,f.name)||seen.has(f.name)||
   !Number.isSafeInteger(f.bytes)||f.bytes!==inner.get(f.name)?.length||!HASH.test(f.sha256||'')||await hash(inner.get(f.name))!==f.sha256)invalid();
  seen.add(f.name);
 }
 const v=json(inner.get('verification.json'));
 if(!keys(v,['format','frame_count','width','height','opaque_foreground_pixels','foreground_centroids','source_recipe_sha256','blender_render_verified','moho_import_verified'])||
   v.format!=='rovor-product-composite-handoff-v1'||v.frame_count!==3||v.width!==640||v.height!==640||v.blender_render_verified!==true||v.moho_import_verified!==false||
   !HASH.test(v.source_recipe_sha256||'')||!Array.isArray(v.opaque_foreground_pixels)||v.opaque_foreground_pixels.length!==3||
   v.opaque_foreground_pixels.some(x=>!Number.isSafeInteger(x)||x<=1200||x>=640*640)||
   !Array.isArray(v.foreground_centroids)||v.foreground_centroids.length!==3||v.foreground_centroids.some(x=>!Array.isArray(x)||x.length!==2||x.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<0||n>=640))||
   !(v.opaque_foreground_pixels[0]<v.opaque_foreground_pixels[1]&&v.opaque_foreground_pixels[1]<v.opaque_foreground_pixels[2])||
   v.foreground_centroids[2][1]<=v.foreground_centroids[0][1]+10)invalid();
 const counts=[];
 for(const [name,[w,h]] of Object.entries(compositeImages)){
  const count=await pngAlphaStats(inner.get(name),w,h,compositeFrames.includes(name));
  if(count!==null)counts.push(count);
 }
 if(!(counts[0]<counts[1]&&counts[1]<counts[2]))invalid();
 return {operation:BLENDER,profile:COMPOSITE_PROFILE,inner,archive:outer,archive_sha256:sha,pngName:'pedestal_contact_sheet.png'};
}
const motionLimits={'rovor-product-motion.blend':2097152,'rovor-product-motion-preview.png':1048576,[PRODUCT_MOTION]:1048576};
async function verifyProductMotion(outer,{id,commit,sha,profile}){
 const [width,height]=profile===PORTRAIT_PROFILE?[432,768]:[480,480];
 const inner=await readTerminalZip(outer,{...motionLimits,[MANIFEST]:8192},true),m=json(inner.get(MANIFEST));
 if(!keys(m,['format','blender','source_commit','profile','request_id','inference_used','website_publication','public_repo_build','media','first_frame_sha256','last_frame_sha256','files'])||
  m.format!=='rovor-blender-product-motion-v1'||m.blender!=='4.5.14'||m.source_commit!==commit||m.profile!==profile||m.request_id!==id||
  m.inference_used!==false||m.website_publication!==false||m.public_repo_build!==true||
  !keys(m.media,['width','height','fps','frames','duration_ms','codec','audio'])||m.media.width!==width||m.media.height!==height||m.media.fps!==24||m.media.frames!==60||m.media.duration_ms!==2500||m.media.codec!=='h264'||m.media.audio!==false||
  !HASH.test(m.first_frame_sha256||'')||!HASH.test(m.last_frame_sha256||'')||m.first_frame_sha256===m.last_frame_sha256||!Array.isArray(m.files)||m.files.length!==3)invalid();
 const seen=new Set();
 for(const f of m.files){
  if(!keys(f,['name','bytes','sha256'])||!Object.hasOwn(motionLimits,f.name)||seen.has(f.name)||!Number.isSafeInteger(f.bytes)||f.bytes!==inner.get(f.name)?.length||!HASH.test(f.sha256||'')||await hash(inner.get(f.name))!==f.sha256)invalid();
  seen.add(f.name);
 }
 const blend=inner.get('rovor-product-motion.blend'),png=inner.get('rovor-product-motion-preview.png'),video=inner.get(PRODUCT_MOTION);
 if(blend.length<10000||fatal.decode(blend.subarray(0,7))!=='BLENDER'||png.length<4096||!mp4Silent(video,width,height,1048576,60,24))invalid();
 const v=new DataView(png.buffer,png.byteOffset,png.byteLength);
 if(v.getUint32(0)!==0x89504e47||v.getUint32(4)!==0x0d0a1a0a||v.getUint32(8)!==13||v.getUint32(12)!==0x49484452||v.getUint32(16)!==width||v.getUint32(20)!==height||
  png[24]!==8||![2,6].includes(png[25])||v.getUint32(png.length-12)!==0||v.getUint32(png.length-8)!==0x49454e44)invalid();
 return {operation:BLENDER,profile,inner,archive:outer,archive_sha256:sha,pngName:'rovor-product-motion-preview.png'};
}
async function verifyBlenderPreview(outer,{id,commit,sha,profile=null}){
 if(isMotionProfile(profile))return verifyProductMotion(outer,{id,commit,sha,profile});
 if(profile===COMPOSITE_PROFILE)return verifyCompositePreview(outer,{id,commit,sha});
 if(profile!==null&&!validBlenderProfile(profile))invalid();
 const prefix=profile?'rovor-'+profile.replaceAll('_','-'):'rovor-orbital';
 const blendName=profile?prefix+'.blend':prefix+'-studio.blend',pngName=prefix+'-preview.png';
 const allowed={[blendName]:2097152,[pngName]:1048576,...(profile===CHARACTER_PROFILE?{'rovor-character.glb':1048576}:{})};
 const inner=await readTerminalZip(outer,{...allowed,[MANIFEST]:8192},true);
 const m=json(inner.get(MANIFEST));
 if(!keys(m,['format','blender','source_commit','request_id','inference_used','website_publication','public_repo_build','width','height','files',...(profile?['profile']:[])])||
   m.format!==(profile?'rovor-blender-build-v2':'rovor-blender-build-v1')||profile&&m.profile!==profile||m.blender!=='4.5.14'||m.request_id!==id||m.source_commit!==commit||
   m.inference_used!==false||m.website_publication!==false||m.public_repo_build!==true||m.width!==640||m.height!==640||
   !Array.isArray(m.files)||m.files.length!==Object.keys(allowed).length)invalid();
 const seen=new Set();
 for(const f of m.files){
  if(!keys(f,['name','bytes','sha256'])||!Object.hasOwn(allowed,f.name)||seen.has(f.name)||
    !Number.isSafeInteger(f.bytes)||f.bytes!==inner.get(f.name)?.length||!HASH.test(f.sha256||'')||await hash(inner.get(f.name))!==f.sha256)invalid();
  seen.add(f.name);
 }
 const blend=inner.get(blendName),png=inner.get(pngName);
 if(blend.length<10000||fatal.decode(blend.subarray(0,7))!=='BLENDER'||png.length<10000)invalid();
 const v=new DataView(png.buffer,png.byteOffset,png.byteLength);
 if(v.getUint32(0)!==0x89504e47||v.getUint32(4)!==0x0d0a1a0a||v.getUint32(8)!==13||
    v.getUint32(12)!==0x49484452||v.getUint32(16)!==640||v.getUint32(20)!==640||
    png[24]!==8||![2,6].includes(png[25])||v.getUint32(png.length-12)!==0||v.getUint32(png.length-8)!==0x49454e44)invalid();
 if(profile===CHARACTER_PROFILE){
  const glb=inner.get('rovor-character.glb');
  if(glb.length<24)invalid();
  const d=new DataView(glb.buffer,glb.byteOffset,glb.byteLength);
  if(d.getUint32(0,true)!==0x46546c67||d.getUint32(4,true)!==2||d.getUint32(8,true)!==glb.length)invalid();
  const chunk=d.getUint32(12,true),end=20+chunk;
  if(d.getUint32(16,true)!==0x4e4f534a||chunk%4||end+8>glb.length||d.getUint32(end+4,true)!==0x004e4942||
     end+8+d.getUint32(end,true)!==glb.length)invalid();
  const model=json(glb.subarray(20,end));
  if(model.asset?.version!=='2.0'||!Array.isArray(model.meshes)||!model.meshes.length||
    !Array.isArray(model.buffers)||model.buffers.length!==1||Object.hasOwn(model.buffers[0],'uri')||
    !Number.isSafeInteger(model.buffers[0].byteLength)||model.buffers[0].byteLength<1||
    model.buffers[0].byteLength>d.getUint32(end,true)||
    (model.images??[]).some(image=>Object.hasOwn(image,'uri')))invalid();
 }
 return {operation:BLENDER,...(profile===CHARACTER_PROFILE?{profile}:{}),inner,archive:outer,archive_sha256:sha,pngName};
}
export async function verifyTerminalPreview(outer,identity){
 const {id,operation,commit,sha,profile=null}=identity||{};
 if(!ID.test(id||'')||!COMMIT.test(commit||'')||!HASH.test(sha||'')||!Object.hasOwn(filesFor,operation)||
  !(outer instanceof Uint8Array)||outer.length>(operation===BLENDER?BLENDER_ARCHIVE:MAX_ARCHIVE)||await hash(outer)!==sha)invalid();
 if(operation===BLENDER)return verifyBlenderPreview(outer,{id,commit,sha,profile});
 const nestedName=operation+'.zip',outerFiles=await readTerminalZip(outer,{[nestedName]:MAX_ARCHIVE,'receipt.json':8192});
 const receipt=json(outerFiles.get('receipt.json')),archive=outerFiles.get(nestedName),motion=operation==='brand_motion_clip',raster=operation==='brand_raster_kit';
 const fields=['format','operation','request_id','source_commit','inference_used','external_publication','source_assets','files',...(motion?['media']:[]),...(raster?['raster']:[])];
 if(!keys(receipt,[...fields,'archive_sha256'])||receipt.format!=='rovor-public-terminal-receipt-v1'||receipt.operation!==operation||
  receipt.request_id!==id||receipt.source_commit!==commit||receipt.inference_used!==false||receipt.external_publication!==false||
  !HASH.test(receipt.archive_sha256||'')||await hash(archive)!==receipt.archive_sha256)invalid();
 const allowed=filesFor[operation],inner=await readTerminalZip(archive,{...allowed,[MANIFEST]:8192}),manifest=json(inner.get(MANIFEST));
 const {archive_sha256,...expectedManifest}=receipt;
 if(!keys(manifest,fields)||!eq(manifest,expectedManifest)||!Array.isArray(receipt.files)||receipt.files.length!==Object.keys(allowed).length)invalid();
 const seen=new Set();
 for(const file of receipt.files){
  if(!keys(file,['name','bytes','sha256'])||!Object.hasOwn(allowed,file.name)||seen.has(file.name)||
   !Number.isSafeInteger(file.bytes)||file.bytes!==inner.get(file.name)?.length||!HASH.test(file.sha256||'')||
   await hash(inner.get(file.name))!==file.sha256)invalid();
  seen.add(file.name);
 }
 if(!Array.isArray(receipt.source_assets))invalid();
 if(operation==='website_starter_kit'){if(receipt.source_assets.length)invalid();}
 else if(receipt.source_assets.length!==1||!keys(receipt.source_assets[0],['path','sha256'])||
  receipt.source_assets[0].path!==LOGO_PATH||receipt.source_assets[0].sha256!==LOGO_SHA||await hash(inner.get('rovor-mark.svg'))!==LOGO_SHA)invalid();
 if(motion&&(!equalProfile(receipt.media)||!mp4Silent(inner.get(MOTION))))invalid();
 if(raster&&!verifiedRaster(receipt.raster,inner))invalid();
 return {operation,inner,archive,archive_sha256};
}
const headers=(type,sha)=>new Headers({'Content-Type':type,'X-ROVOR-Artifact-SHA256':sha,'Cache-Control':'private, no-store',
 'Vary':'Authorization, Cookie','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; img-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; sandbox",
 'Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive','X-Frame-Options':'SAMEORIGIN'});
async function sitePreview(inner){
 const html=inner.get('index.html'),css=inner.get('styles.css');
 // Serve only this reviewed, fixed template, never arbitrary repository HTML
 // or CSS. Exact source hash pins the deterministic sanitizer vocabulary.
 if(await hash(html)!==SITE_HASH||await hash(css)!==CSS_HASH)invalid();
 const content=fatal.decode(html).replace('<link rel="stylesheet" href="styles.css">','<style>'+fatal.decode(css).replace('.quote form{','.quote .preview-form{')+'</style>')
  .replace('OFFLINE DEMO','PRIVATE PREVIEW').replace('<form id="demo-form" autocomplete="off" action="#quote">','<div class="preview-form" role="group" aria-label="Example inquiry layout">')
  .replace('</form>','</div>').replace(/<(input|select|textarea|button)(?=\s)/g,'<$1 disabled')
  .replace('<script src="preview.js"></script>','');
 if(/<(?:script|form|iframe|object|embed|link|img)\b/i.test(content))invalid();
 return content;
}
const brandPreview=inner=>'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ROVOR brand preview</title><style>body{margin:0;background:#0b1320;color:#fff;font:16px/1.6 system-ui,sans-serif;display:grid;min-height:100vh;place-items:center}main{width:min(84vw,560px);text-align:center;padding:24px}figure{margin:20px 0;padding:32px;background:#17283d;border-radius:16px}svg{width:min(64vw,320px);height:auto}p{color:#b9cad9}</style><main><h1>ROVOR brand asset</h1><figure>'+fatal.decode(inner.get('rovor-mark.svg'))+'</figure><p>Exact original logo from your saved brand kit. No public deployment.</p><p>Download the ZIP in your HUD for the reusable SVG and source receipt.</p></main></html>';
const b64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);};
export function rasterPreviewResponse(inner,sha){
 // Generate fixed HTML only from exact, already validated PNG entries.
 // Data URLs are image/png only (not arbitrary archive HTML or SVG). No
 // requests leave the current page, and individual PNG downloads are fixed.
 if(!verifiedRaster(rasterProfile,inner)||!HASH.test(sha||''))invalid();
 const cards=rasterProfile.map(p=>{
  const uri='data:image/png;base64,'+b64(inner.get(p.name));
  return '<article><figure><img src="'+uri+'" alt="ROVOR mark '+p.width+' by '+p.height+' pixels"></figure><h2>'+p.width+' × '+p.height+'</h2><p>'+(p.transparent?'Transparent PNG':'Dark-background PNG')+'</p><a download="'+p.name+'" href="'+uri+'">Save PNG</a></article>';
 }).join('');
 const h=headers('text/html; charset=utf-8',sha);
 h.set('Content-Security-Policy',"default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; img-src data:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; sandbox allow-downloads");
 return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ROVOR raster assets</title><style>body{margin:0;background:#0b1320;color:#fff;font:16px/1.5 system-ui,sans-serif}main{max-width:800px;width:calc(100% - 32px);margin:32px auto}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:12px}article{background:#17283d;border:1px solid #354c63;border-radius:14px;padding:14px;text-align:center}figure{margin:0;height:128px;display:grid;place-items:center;background:#0b1320;border-radius:10px}img{max-width:100%;max-height:110px;object-fit:contain}h2{font-size:16px;margin:10px 0 4px}p{color:#b9cad9}a{display:block;background:#245470;color:#fff;border-radius:8px;padding:11px;text-decoration:none;font-weight:700}</style><main><p>PRIVATE ROVOR BRAND DELIVERY</p><h1>Five verified PNG assets</h1><p>Exact original logo, transparent exports and ready-to-use dark-background icons. No website was deployed.</p><section>'+cards+'</section><p>Download the complete ZIP for the original SVG, README and verified manifest.</p></main></html>',{headers:h});
}
function videoResponse(bytes,range,h,name=MOTION){
 const n=bytes.length;h.set('Accept-Ranges','bytes');h.set('Content-Disposition','inline; filename="'+name+'"');
 if(range===null||range===undefined){h.set('Content-Length',String(n));return new Response(bytes,{headers:h});}
 const match=/^bytes=(\d{0,9})-(\d{0,9})$/.exec(range);let a,b;
 if(match&&match[1]){a=Number(match[1]);b=match[2]?Math.min(Number(match[2]),n-1):n-1;}
 else if(match&&match[2]&&Number(match[2])>0){a=Math.max(0,n-Number(match[2]));b=n-1;}
 if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<0||a>=n||b<a){h.set('Content-Range','bytes */'+n);return new Response(null,{status:416,headers:h});}
 h.set('Content-Range','bytes '+a+'-'+b+'/'+n);h.set('Content-Length',String(b-a+1));return new Response(bytes.subarray(a,b+1),{status:206,headers:h});
}

// Normal browser route must enforce current same-origin auth before calling.
// The only inputs are existing task ID, exact outer digest, and optional
// standard byte range for the direct video player (including iPhone Safari).
async function verifiedSavedTerminal(db,id,sha){
 if(!ID.test(id||'')||!HASH.test(sha||''))return null;
 const row=await db.prepare("SELECT operation,commit_sha,"+profileSql('t')+" AS scene_profile FROM hud_public_terminal_tasks_v4 t WHERE id=? AND state='complete' AND artifact_digest='sha256:'||?").bind(id,sha).first();
 if(!row||!Object.hasOwn(filesFor,row.operation)||!COMMIT.test(row.commit_sha||''))return null;
 const saved=await terminalArchiveFile(db,id,sha);
 if(!saved||saved.headers.get('X-ROVOR-Artifact-SHA256')!==sha)return null;
 return verifyTerminalPreview(new Uint8Array(await saved.arrayBuffer()),{id,sha,operation:row.operation,commit:row.commit_sha,profile:publicProfile(row.scene_profile)});
}
// Return the inner, already validated recipe ZIP, not the Actions wrapper.
// The original outer archive remains immutable and independently accessible.
export async function terminalPackageFile(db,id,sha){
 try{
  const verified=await verifiedSavedTerminal(db,id,sha);if(!verified)return null;
  const h=headers('application/zip',verified.archive_sha256);
  h.set('X-ROVOR-Outer-Artifact-SHA256',sha);
  h.set('Content-Disposition','attachment; filename="rovor-'+(verified.profile===CHARACTER_PROFILE?'character':verified.profile===PORTRAIT_PROFILE?'product-motion-portrait':verified.profile===MOTION_PROFILE?'product-motion':verified.profile===COMPOSITE_PROFILE?'product-compositing-handoff':verified.operation)+'.zip"');
  return new Response(verified.archive,{headers:h});
 }catch{return null;}
}
export async function terminalPreviewFile(db,id,sha,range=null,poster=false){
 try{
  const verified=await verifiedSavedTerminal(db,id,sha);if(!verified)return null;
  const {operation,inner}=verified;
  if(poster){
   if(range!==null)return null;
   if(isMotionProfile(verified.profile))return new Response(inner.get('rovor-product-motion-preview.png'),{headers:headers('image/png',sha)});
   if(operation==='brand_motion_clip')return new Response(inner.get('preview.jpg'),{headers:headers('image/jpeg',sha)});
   return null;
  }
  if(operation==='brand_motion_clip'||isMotionProfile(verified.profile)){
   // A direct binary media document needs its own same-origin byte range
   // playback; no HTML, inline script or sandbox-opaque media origin.
   const h=headers('video/mp4',sha);
   h.set('Content-Security-Policy',"default-src 'none'; media-src 'self'; script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'");
   const name=isMotionProfile(verified.profile)?PRODUCT_MOTION:MOTION;
   return videoResponse(inner.get(name),range,h,verified.profile===PORTRAIT_PROFILE?"rovor-product-motion-portrait.mp4":name);
  }
  if(range!==null)return null;
  if(operation==='brand_raster_kit')return rasterPreviewResponse(inner,sha);
  if(operation===BLENDER)return new Response(inner.get(verified.pngName),{headers:headers('image/png',sha)});
  return new Response(operation==='website_starter_kit'?await sitePreview(inner):brandPreview(inner),{headers:headers('text/html; charset=utf-8',sha)});
 }catch{return null;}
}
