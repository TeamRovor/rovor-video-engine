import {WEBSITE_ROOT_PATH} from './website-source-tools.mjs';
import {repoSourceByteLimit} from './repo-source.mjs';
// Exact scoped multi-file worktree contract; no shell, token or model supplied path.
export const REPO_WORKTREE_FORMAT='rovor.repo_worktree.v1';
export const REPO_WORKTREE_BYTES=900000;
const encoder=new TextEncoder(),sha=/^[a-f0-9]{40}$/,hash=/^[a-f0-9]{64}$/;
const own=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===k;
const scopedCount=rows=>Array.isArray(rows)&&(rows.length===1?rows[0]?.path===WEBSITE_ROOT_PATH:rows.length===2&&rows.every(r=>r?.path!==WEBSITE_ROOT_PATH)&&new Set(rows.map(r=>r?.path)).size===2);
const text=(v,n)=>typeof v==='string'&&v.length>0&&encoder.encode(v).length<=n&&!v.includes('\0');
export const sha256=async(v)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(v))),b=>b.toString(16).padStart(2,'0')).join('');
export async function gitBlobSha(content){
 const bytes=encoder.encode(content),head=encoder.encode('blob '+bytes.length+'\0'),input=new Uint8Array(head.length+bytes.length);
 input.set(head);input.set(bytes,head.length);
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',input)),b=>b.toString(16).padStart(2,'0')).join('');
}
export function parseMultiPatch(raw,base,allowed,sensitive){
 if(!text(raw,10000)||!sha.test(base))throw Error('patch_proposal_invalid');
 // Providers may transport a correct object inside one complete JSON fence.
 // Keep the original stored output/digest unchanged and revalidate every field.
 const fenced=/^```json[ \t]*\r?\n([\s\S]+)\r?\n```$/i.exec(raw.trim());
 let p;try{p=JSON.parse(fenced?fenced[1]:raw);}catch{throw Error('patch_proposal_invalid');}
 if(!own(p,'base_commit,changes,summary,title,version')||p.version!==2||p.base_commit!==base||!text(p.title,90)||/[\r\n\x00-\x1f]/.test(p.title)||!text(p.summary,500)||sensitive(p.title)||sensitive(p.summary)||!scopedCount(p.changes))throw Error('patch_proposal_invalid');
 for(const c of p.changes)if(!own(c,'after,before,blob_sha,path')||!allowed.includes(c.path)||!sha.test(c.blob_sha)||!text(c.before,2000)||!text(c.after,2000)||c.before===c.after||sensitive(c.after))throw Error('patch_proposal_invalid');
 return p;
}
export function verifyMultiScopes(p,scopes){
 if(!scopedCount(scopes)||!scopedCount(p.changes)||p.changes.length!==scopes.length)throw Error('patch_source_scope_mismatch');
 for(const [i,c] of p.changes.entries()){
  const s=scopes[i];
  if(c.path!==s.path||p.base_commit!==s.base_commit||c.blob_sha!==s.blob_sha||typeof s.snippet!=='string'||s.snippet.split(c.before).length!==2)throw Error('patch_source_scope_mismatch');
 }
 return true;
}
export async function worktreeExpected(request){
 if(!own(request,'base_commit,files,format,job_id')||request.format!==REPO_WORKTREE_FORMAT||!sha.test(request.base_commit)||!hash.test(request.job_id)||!scopedCount(request.files)||encoder.encode(JSON.stringify(request)).length>REPO_WORKTREE_BYTES)throw Error('worktree_input_invalid');
 const changes=[];
 for(const f of request.files){
  // The existing gateway allows a larger exact chat source, not arbitrary
  // large files. Use the same bounded per-path byte policy for both sides.
  const cap=repoSourceByteLimit(f.path);
  if(!own(f,'after,before,blob_sha,content,path')||!text(f.content,cap)||!text(f.before,2000)||!text(f.after,2000)||f.before===f.after||await gitBlobSha(f.content)!==f.blob_sha||f.content.split(f.before).length!==2)throw Error('worktree_input_invalid');
  const next=f.content.replace(f.before,()=>f.after);
  if(!text(next,cap))throw Error('worktree_input_invalid');
  changes.push({path:f.path,blob_sha:f.blob_sha,new_blob_sha:await gitBlobSha(next),sha256:await sha256(next)});
 }
 return {format:REPO_WORKTREE_FORMAT,job_id:request.job_id,base_commit:request.base_commit,changes};
}
export function sameWorktreeReceipt(a,b){return JSON.stringify(a)===JSON.stringify(b);}
