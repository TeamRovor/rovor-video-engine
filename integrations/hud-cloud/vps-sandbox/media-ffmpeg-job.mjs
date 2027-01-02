// Fixed media operation. No model code, paths, flags, network or shell.
import {spawnSync} from 'node:child_process';
import {createReadStream,statSync} from 'node:fs';
import {getPriority,setPriority} from 'node:os';
import {pipeline} from 'node:stream/promises';
function run(cmd,args){const r=spawnSync(cmd,args,{timeout:12000,maxBuffer:65536,encoding:'utf8',stdio:['ignore','pipe','pipe']});if(r.error||r.status!==0)throw Error('media_tool_failed');return r.stdout;}
const probe=p=>JSON.parse(run('/usr/bin/ffprobe',['-v','error','-show_streams','-show_format','-of','json',p]));
try{
 // All child probes and encoding inherit this low priority. Never raise an
 // already lower scheduling priority; fail closed if it cannot be applied.
 setPriority(0,Math.max(15,getPriority(0)));
 const input=probe('/video.mp4'),sound=probe('/audio.wav');
 const v=input.streams?.[0],a=sound.streams?.[0];
 if(input.streams?.length!==1||v.codec_type!=='video'||v.codec_name!=='h264'||![[480,480],[432,768]].some(([w,h])=>v.width===w&&v.height===h)||Number(v.nb_frames)!==60||v.r_frame_rate!=='24/1'||sound.streams?.length!==1||a.codec_type!=='audio'||a.codec_name!=='pcm_s16le'||a.sample_rate!=='44100'||a.channels!==2)throw Error('media_source_invalid');
 run('/usr/bin/ffmpeg',['-nostdin','-v','error','-threads','1','-i','/video.mp4','-i','/audio.wav','-map','0:v:0','-map','1:a:0','-map_metadata','-1','-map_chapters','-1','-c:v','copy','-c:a','aac','-b:a','128k','-threads','1','-shortest','-movflags','+faststart','/tmp/result.mp4']);
 const out=probe('/tmp/result.mp4'),video=out.streams?.find(s=>s.codec_type==='video'),audio=out.streams?.find(s=>s.codec_type==='audio'),size=statSync('/tmp/result.mp4').size;
 if(out.streams?.length!==2||video?.codec_name!=='h264'||video.width!==v.width||video.height!==v.height||Number(video.nb_frames)!==60||audio?.codec_name!=='aac'||audio.channels!==2||Math.abs(Number(out.format?.duration)-2.5)>.12||size<4096||size>1572864)throw Error('media_output_invalid');
 // Decode all streams independently so a corrupt container is never saved.
 run('/usr/bin/ffmpeg',['-nostdin','-v','error','-threads','1','-i','/tmp/result.mp4','-f','null','-']);
 // The broker receives the same bounded, validated MP4 bytes. Stream them
 // with backpressure instead of loading the entire finished file into Node.
 await pipeline(createReadStream('/tmp/result.mp4',{highWaterMark:65536}),process.stdout);
}catch{process.exitCode=1;}
