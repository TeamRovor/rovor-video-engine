import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const entry=fileURLToPath(new URL('../integrations/hud-cloud/vps-sandbox/media-ffmpeg-job.mjs',import.meta.url));
const fixtureTools=process.platform==='linux'&&existsSync('/usr/bin/ffmpeg')&&existsSync('/usr/bin/ffprobe');
function tool(cmd,args){
 const r=spawnSync(cmd,args,{encoding:'utf8',timeout:30000});
 assert.equal(r.status,0,r.stderr||String(r.error||''));return r.stdout;
}

test('fixed media entry point applies low CPU priority and streams its verified output', {skip:!fixtureTools},()=>{
 const root=mkdtempSync(join(tmpdir(),'rovor-mux-test-'));
 try{
  const video=join(root,'video.mp4'),audio=join(root,'audio.wav'),result=join(root,'result.mp4');
  // Disposable local synthetic visual frames and silent PCM; no inference.
  tool('/usr/bin/ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','testsrc2=s=480x480:r=24:d=2.5','-an','-c:v','libx264','-preset','ultrafast','-threads','1','-pix_fmt','yuv420p',video]);
  tool('/usr/bin/ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','anullsrc=r=44100:cl=stereo','-t','2.5','-c:a','pcm_s16le',audio]);

  // Production must keep the exact fixed paths. In this standalone test the
  // trusted preload maps only those path literals to disposable fixture files.
  // It also checks the real process priority before every FFmpeg/ffprobe call
  // and rejects whole-output reads. No mock codec or probe data.
  const preload=join(root,'fixture-preload.mjs');
  writeFileSync(preload,`
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import {syncBuiltinESMExports} from 'node:module';
const mapping=new Map([['/video.mp4',${JSON.stringify(video)}],['/audio.wav',${JSON.stringify(audio)}],['/tmp/result.mp4',${JSON.stringify(result)}]]);
const map=p=>mapping.get(p)||p;
const spawn=cp.spawnSync,stat=fs.statSync,stream=fs.createReadStream,read=fs.readFileSync;
cp.spawnSync=(cmd,args,opts)=>{if(os.getPriority(0)<15)throw Error('unprotected media priority');return spawn(cmd,args.map(map),opts);};
fs.statSync=(path,...args)=>stat(map(path),...args);
fs.readFileSync=(path,...args)=>{if(path==='/tmp/result.mp4')throw Error('unbounded media read');return read(map(path),...args);};
fs.createReadStream=(path,opts)=>{if(path==='/tmp/result.mp4'&&!(opts?.highWaterMark>0&&opts.highWaterMark<=65536))throw Error('unbounded media stream');return stream(map(path),opts);};
syncBuiltinESMExports();
`);
  const r=spawnSync(process.execPath,['--import',pathToFileURL(preload).href,entry],{encoding:null,timeout:45000,maxBuffer:2*1024*1024});
  assert.equal(r.status,0,r.stderr?.toString()||String(r.error||''));
  assert.deepEqual(r.stdout,readFileSync(result),'stdout must be the exact independently verified MP4');
  assert.ok(r.stdout.length>=4096&&r.stdout.length<=1572864);
  const probe=JSON.parse(tool('/usr/bin/ffprobe',['-v','error','-show_streams','-show_format','-of','json',result]));
  assert.equal(probe.streams.length,2);
  assert.equal(probe.streams.find(s=>s.codec_type==='video')?.codec_name,'h264');
  assert.equal(probe.streams.find(s=>s.codec_type==='audio')?.codec_name,'aac');
  assert.equal(Number(probe.streams.find(s=>s.codec_type==='video')?.nb_frames),60);
  assert.ok(Math.abs(Number(probe.format.duration)-2.5)<=.12);
 }finally{rmSync(root,{recursive:true,force:true});}
});
