import {mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
const execute=promisify(execFile);
const cap=9_000_000_000;
function required(env,key){
 const value=env[key];
 if(!value)throw Error('missing_'+key);
 return value;
}
async function archive(env,key,body,type,guard){
 const account=required(env,'R2_ACCOUNT_ID');
 if(!/^[a-f0-9]{32}$/.test(account))throw Error('invalid_account');
 const {S3Client,ListObjectsV2Command,PutObjectCommand,HeadObjectCommand}=await import('@aws-sdk/client-s3');
 const client=new S3Client({region:'auto',endpoint:'https://'+account+'.r2.cloudflarestorage.com',
  maxAttempts:1,forcePathStyle:true,requestChecksumCalculation:'WHEN_REQUIRED',
  credentials:{accessKeyId:required(env,'R2_ACCESS_KEY_ID'),secretAccessKey:required(env,'R2_SECRET_ACCESS_KEY')}});
 const Bucket=required(env,'R2_BUCKET');
 // Dedicated single-writer bucket. List every page before allocating space.
 let total=body.length,ContinuationToken;
 do{
  await guard();
  const page=await client.send(new ListObjectsV2Command({Bucket,ContinuationToken}));
  for(const item of page.Contents||[])total+=item.Size;
  if(!Number.isSafeInteger(total)||total>cap)throw Error('r2_soft_cap');
  ContinuationToken=page.NextContinuationToken;
  if(page.IsTruncated&&!ContinuationToken)throw Error('r2_inventory_incomplete');
 }while(ContinuationToken);
 const sha256=createHash('sha256').update(body).digest('hex');
 const object={Bucket,Key:key};
 await guard();
 await client.send(new PutObjectCommand({...object,Body:body,ContentType:type,Metadata:{sha256},IfNoneMatch:'*'}));
 await guard();
 const saved=await client.send(new HeadObjectCommand(object));
 if(saved.ContentLength!==body.length||saved.Metadata?.sha256!==sha256)throw Error('artifact_unconfirmed');
 return {key,bytes:body.length,sha256};
}
async function google(env,tool,id,text,guard){
 const form=new URLSearchParams({grant_type:'refresh_token',client_id:required(env,'GOOGLE_CLIENT_ID'),
  client_secret:required(env,'GOOGLE_CLIENT_SECRET'),refresh_token:required(env,'GOOGLE_REFRESH_TOKEN')});
 async function post(url,body,headers){
  await guard();
  const r=await fetch(url,{redirect:'error',method:'POST',signal:AbortSignal.timeout(20000),body,headers});
  if(!r.ok)throw Error('google_'+r.status);
  return r.json();
 }
 const auth=await post('https://oauth2.googleapis.com/token',form,{});
 if(!auth.access_token)throw Error('google_auth_failed');
 const headers={Authorization:'Bearer '+auth.access_token};
 let result;
 if(tool==='gmail_draft'){
  // Intentionally no recipient and no send operation.
  const raw=Buffer.from('Subject: ROVOR '+id+'\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n'+text).toString('base64url');
  result=await post('https://gmail.googleapis.com/gmail/v1/users/me/drafts',JSON.stringify({message:{raw}}),{...headers,'Content-Type':'application/json'});
 }else{
  const boundary=crypto.randomUUID();
  const meta={name:id+'.txt',parents:[required(env,'GOOGLE_DRIVE_FOLDER_ID')]};
  const body=['--'+boundary,'Content-Type: application/json; charset=UTF-8','',JSON.stringify(meta),'--'+boundary,
    'Content-Type: text/plain; charset=UTF-8','',text,'--'+boundary+'--',''].join('\r\n');
  result=await post('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',body,
    {...headers,'Content-Type':'multipart/related; boundary='+boundary});
 }
 if(!result.id)throw Error('google_receipt_missing');
 return {tool,id:result.id};
}
async function research(raw,guard){
 const url=new URL(raw);
 if(!['https://en.wikipedia.org','https://developer.mozilla.org','https://developers.cloudflare.com'].includes(url.origin)
    ||url.username||url.password)throw Error('source_not_allowed');
 await guard();
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok||!r.headers.get('content-type')?.startsWith('text/html'))throw Error('source_unavailable');
 const parts=[];let size=0;
 for await(const chunk of r.body){
  if((size+=chunk.length)>3000000)throw Error('source_too_large');
  parts.push(chunk);
 }
 const text=Buffer.concat(parts).toString().replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
 if(!text)throw Error('no_source_text');
 return url.href+'\n'+new Date().toISOString()+'\n'+text.slice(0,60000);
}
async function sandbox(id,tool,text,guard){
 const dir='/tmp/workspace/'+id;
 await mkdir('/tmp/workspace',{recursive:true,mode:0o700});
 await mkdir(dir,{mode:0o700});
 try{
  await writeFile(dir+'/draft.txt',text,{flag:'wx'});
  const render=tool==='ffmpeg'||tool==='remotion';
  const command=tool==='remotion'?['/usr/bin/node','/app/render-brief.mjs']:render?['/usr/bin/ffmpeg','-nostdin','-loglevel','error','-f','lavfi','-i','color=0x081321:s=1920x1080:r=60:d=30',
    '-vf','drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:textfile=draft.txt:expansion=none:fontcolor=white:fontsize=36:x=80:y=80',
    '-threads','2','-c:v','libx264','-pix_fmt','yuv420p','out.mp4']:
    ['/bin/sh','-ec','wc -lw draft.txt && sha256sum draft.txt'];
  await guard();
  const {stdout}=await execute('/usr/bin/bwrap',['--unshare-all','--die-with-parent','--new-session','--clearenv',
    '--ro-bind','/usr','/usr','--symlink','usr/bin','/bin','--symlink','usr/lib','/lib','--symlink','usr/lib64','/lib64',
    '--ro-bind','/etc/fonts','/etc/fonts','--ro-bind','/app','/app','--setenv','HOME','/tmp',
    '--dev','/dev','--proc','/proc','--tmpfs','/tmp','--bind',dir,'/job','--chdir','/job','--setenv','PATH','/usr/bin',...command],
    {env:{},timeout:300000,maxBuffer:65536});
  return render?await readFile(dir+'/out.mp4'):Buffer.from(stdout);
 }finally{await rm(dir,{recursive:true,force:true});}
}
// The only instructions are operator-authored D1 steps. Model output is data.
export async function runTool(env,id,i,step,text,guard){
 if(!/^[a-z0-9][a-z0-9-]{0,149}$/.test(id)||!Number.isInteger(i)||i<1)throw Error('invalid_step');
 const tool=step?.tool;
 if(['gmail_draft','drive'].includes(tool))return google(env,tool,id,text,guard);
 let data;
 if(tool==='research')data=Buffer.from(await research(step.url,guard));
 else if(tool==='document')data=Buffer.from(text);
 else if(['shell_check','ffmpeg','remotion'].includes(tool))data=await sandbox(id,tool,text,guard);
 else throw Error('unsupported_tool');
 const video=tool==='ffmpeg'||tool==='remotion';
 return archive(env,id+'/'+i+(video?'.mp4':'.txt'),data,video?'video/mp4':'text/plain',guard);
}
