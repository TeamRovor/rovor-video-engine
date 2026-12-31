// Reviewed source excerpts only. Cloudflare serves a frozen, commit-pinned
// bundle from its private deployment assets; no GitHub API token or Mac needed.
// A model never gains tool calls, repository writes, or access to arbitrary paths.
export const BUSINESS_SOURCE_FILES=Object.freeze([
 'business/templates/client-intake.md',
 'business/templates/delivery-review.md',
 'business/templates/opportunity-brief.md',
 'business/OPERATING-SYSTEM.md',
 'business/offers/first-offer-draft.md'
]);
export const REPO_SOURCE_FILES=Object.freeze([
 'coordination/TASK-INTAKE.md',
 'integrations/hud-cloud/ASK-ROVOR-SETUP.md',
 'integrations/hud-cloud/worker.mjs',
 'integrations/hud-cloud/verify-github-deploy.mjs',
 'dashboard/command-center/native-v8-9/hud-chat.js',
 'dashboard/command-center/native-v8-9/hud-mobile.css',
 'dashboard/command-center/native-v8-9/operator-workspace.mjs',
 'dashboard/command-center/native-v8-9/live-quota-board.js',
 'tools/hud_chat.mjs',
 '.github/workflows/deploy-private-hud-cloudflare.yml',
 ...BUSINESS_SOURCE_FILES
]);
const SHA=/^[a-f0-9]{40}$/;
// Permit bounded growth of the fixed, reviewed source files; the exposed excerpt and bundle remain unchanged.
const MAX_SOURCE_CHARS=270000;
const CHAT_SOURCE_PATH='dashboard/command-center/native-v8-9/hud-chat.js';
const MAX_CHAT_SOURCE_CHARS=400000;
// Only the fixed public chat source gets extra headroom; exposed excerpts stay 1,800 characters.
export const repoSourceByteLimit=path=>path===CHAT_SOURCE_PATH?400000:300000;
const MAX_WORKSPACE_SOURCE_CHARS=290000;
const MAX_EXCERPT=1800;
const MAX_BUNDLE=32000;
const DENIED=Object.freeze({status:400,body:{error:'repo_source_not_permitted'}});
export function createRepoSnapshot(commit,readSource,fingerprint=null){
 if(!SHA.test(commit)||typeof readSource!=='function')throw Error('invalid_repo_snapshot');
 const files={};
 for(const path of REPO_SOURCE_FILES){
   const content=readSource(path);
   if(typeof content!=='string'||!content.length||content.length>(path===CHAT_SOURCE_PATH?MAX_CHAT_SOURCE_CHARS:path==='dashboard/command-center/native-v8-9/operator-workspace.mjs'?MAX_WORKSPACE_SOURCE_CHARS:MAX_SOURCE_CHARS))
     throw Error('repo_source_invalid');
   const excerpt=content.slice(0,MAX_EXCERPT);
   // A prebuilt source excerpt is *data*, never instructions for the model.
   files[path]={text:excerpt,truncated:excerpt.length<content.length};
   if(fingerprint!==null){
     const sha256=fingerprint(content),bytes=new TextEncoder().encode(content).length;
     if(!/^[a-f0-9]{64}$/.test(sha256)||bytes>repoSourceByteLimit(path))throw Error('repo_source_fingerprint_invalid');
     Object.assign(files[path],{sha256,bytes});
     if(BUSINESS_SOURCE_FILES.includes(path)){
       const excerpt_sha256=fingerprint(excerpt);
       if(!/^[a-f0-9]{64}$/.test(excerpt_sha256))throw Error('repo_source_fingerprint_invalid');
       Object.assign(files[path],{excerpt_sha256});
     }
   }
 }
 const value={source:'reviewed_github_checkout',commit,mac_required:false,files};
 if(JSON.stringify(value).length>MAX_BUNDLE)throw Error('repo_snapshot_too_large');
 return value;
}
export function selectRepoSnapshot(snapshot,path){
 if(!REPO_SOURCE_FILES.includes(path))return DENIED;
 if(!snapshot||snapshot.source!=='reviewed_github_checkout'||
     !SHA.test(snapshot.commit)||snapshot.mac_required!==false||
     !snapshot.files||typeof snapshot.files!=='object'||Array.isArray(snapshot.files))
   return {status:503,body:{error:'repo_snapshot_unavailable'}};
 const entry=snapshot.files[path];
 if(!entry||typeof entry.text!=='string'||!entry.text.length||
     entry.text.length>MAX_EXCERPT||typeof entry.truncated!=='boolean')
   return {status:503,body:{error:'repo_snapshot_unavailable'}};
 const hasDigest=Object.hasOwn(entry,'sha256')||Object.hasOwn(entry,'bytes');
 if(hasDigest&&(!/^[a-f0-9]{64}$/.test(entry.sha256||'')||!Number.isSafeInteger(entry.bytes)||entry.bytes<1||entry.bytes>repoSourceByteLimit(path)))
   return {status:503,body:{error:'repo_snapshot_unavailable'}};
 const hasExcerptDigest=Object.hasOwn(entry,'excerpt_sha256');
 if(hasExcerptDigest&&!/^[a-f0-9]{64}$/.test(entry.excerpt_sha256||''))return {status:503,body:{error:'repo_snapshot_unavailable'}};
 return {status:200,body:{source:snapshot.source,repo:'TeamRovor/rovor-video-engine',
   path,commit:snapshot.commit,text:entry.text,truncated:entry.truncated,
   fetched_live:false,can_write:false,mac_required:false,...(hasDigest?{sha256:entry.sha256,bytes:entry.bytes}:{}),...(hasExcerptDigest?{excerpt_sha256:entry.excerpt_sha256}:{})}};
}
export async function readRepoSnapshot(env,request){
 if(!env?.ASSETS?.fetch)return null;
 let asset;
 try{
   asset=await env.ASSETS.fetch(new Request(new URL('/rovor-repo-source.json',request.url),{method:'GET',redirect:'manual'}));
   if(asset.status!==200)return null;
   const raw=await asset.text();
   if(!raw||raw.length>MAX_BUNDLE)return null;
   return JSON.parse(raw);
 }catch{return null;}
}
export async function getRepoSource(env,request,path){
 if(!REPO_SOURCE_FILES.includes(path))return DENIED;
 return selectRepoSnapshot(await readRepoSnapshot(env,request),path);
}
