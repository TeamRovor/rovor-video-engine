import {repoSourceByteLimit} from './repo-source.mjs';
// Pure adapter from trusted, current Actions metadata and protected registry
// to an existing reviewed-product session. The gateway must independently
// re-read source, standing scope, attempt history and authorize any request.
// No raw logs, issue text, user/model instruction, I/O or admission authority.
const REPO='TeamRovor/rovor-video-engine',MAIN='main';
const SHA=/^[a-f0-9]{40}$/,DIGEST=/^[a-f0-9]{64}$/,KEY=/^[a-z0-9-]{1,80}$/;
const EVENTS=new Set(['push','workflow_dispatch','workflow_run','schedule']);
const MAX_OBSERVATION_AGE=120000,MAX_FAILURE_AGE=36*3600000;
const MAX_RULES=256;
const encoder=new TextEncoder();
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const match=(v,re)=>typeof v==='string'&&re.test(v);
const integer=v=>Number.isSafeInteger(v)&&v>0;
const observed=(v,now)=>Number.isSafeInteger(v)&&v>=0&&v<=now&&now-v<=MAX_OBSERVATION_AGE;
const validPath=v=>typeof v==='string'&&v.length>0&&v.length<=200&&
  /^[a-zA-Z0-9._/-]+$/.test(v)&&v.split('/').every(p=>p&&p!=='.'&&p!=='..');
const workflowPath=v=>validPath(v)&&/^\.github\/workflows\/[a-zA-Z0-9._-]+\.ya?ml$/.test(v);
const fixedRepo=v=>v.repository===REPO&&v.branch===MAIN;
const hex=bytes=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
const hash=async(algorithm,bytes)=>hex(await crypto.subtle.digest(algorithm,bytes));
const sessionFor=rule=>hash('SHA-256',encoder.encode(rule.id));
async function blobFor(data){
 const header=encoder.encode('blob '+data.length+'\0'),bytes=new Uint8Array(header.length+data.length);
 bytes.set(header);bytes.set(data,header.length);return hash('SHA-1',bytes);
}
function verifiedFailure(o,now){
 return object(o)&&o.kind==='verified_main_check_failure_v1'&&fixedRepo(o)&&o.head_repository===REPO&&
  workflowPath(o.workflow_path)&&integer(o.workflow_id)&&EVENTS.has(o.event)&&
  integer(o.run_id)&&integer(o.run_attempt)&&integer(o.job_id)&&integer(o.check_run_id)&&
  match(o.job_key,KEY)&&match(o.check_key,KEY)&&match(o.failure_key,KEY)&&
  match(o.head_sha,SHA)&&o.current_main_sha===o.head_sha&&
  o.status==='completed'&&o.conclusion==='failure'&&o.check_conclusion==='failure'&&
  o.latest_comparable_run_id===o.run_id&&o.latest_comparable_run_attempt===o.run_attempt&&
  o.latest_comparable_status==='completed'&&o.latest_comparable_conclusion==='failure'&&observed(o.observed_at,now)&&
  Number.isSafeInteger(o.completed_at)&&o.completed_at>=0&&o.completed_at<=o.observed_at&&
  now-o.completed_at<=MAX_FAILURE_AGE;
}
function registeredFor(entry,o){
 return object(entry)&&entry.repository===REPO&&entry.workflow_id===o.workflow_id&&
  entry.workflow_path===o.workflow_path&&entry.event===o.event&&entry.job_key===o.job_key&&
  entry.check_key===o.check_key&&entry.failure_key===o.failure_key;
}
function validRule(rule){
 if(!object(rule)||!validPath(rule.path)||!match(rule.check,KEY)||
   typeof rule.expectedBefore!=='string'||!rule.expectedBefore.trim()||
   encoder.encode(rule.expectedBefore).length>1800||rule.expectedBefore.includes('\0')||
   rule.id!=='reviewed-product-finding-v1:'+JSON.stringify([rule.path,rule.expectedBefore]))return false;
 const lines=rule.expectedBefore.split('\n');
 return rule.find===lines[0]&&!!lines[0].trim()&&
  (lines.length===1?rule.endFind===undefined:rule.endFind===lines.at(-1)&&!!lines.at(-1).trim())&&
  (rule.resolvedFind===undefined||(typeof rule.resolvedFind==='string'&&!!rule.resolvedFind.trim()&&
    encoder.encode(rule.resolvedFind).length<=1800));
}
function exactOriginal(rule,source){
 if(rule.resolvedFind!==undefined&&source.includes(rule.resolvedFind))return false;
 if(source.split(rule.find).length!==2||
   (rule.endFind!==undefined&&source.split(rule.endFind).length!==2))return false;
 const lines=source.split('\n'),before=rule.expectedBefore.split('\n');
 const matching=[];
 for(let i=0;i<=lines.length-before.length;i++){
  if(lines[i]===before[0]&&before.every((line,k)=>lines[i+k]===line))matching.push(i);
  if(matching.length>1)return false;
 }
 return matching.length===1;
}
function validStanding(s,path,head,now){
 return object(s)&&fixedRepo(s)&&s.path===path&&s.current_main_sha===head&&
  s.standing_active===true&&s.stop_open===true&&s.public_source_authorized===true&&
  observed(s.observed_at,now)&&Number.isSafeInteger(s.approved_at)&&s.approved_at>=0&&
  s.approved_at<=s.observed_at&&Number.isSafeInteger(s.expires_at)&&s.expires_at>now;
}
function validAttempts(a,now){
 return object(a)&&a.kind==='reviewed_product_session_sha256'&&a.complete===true&&
  observed(a.observed_at,now)&&match(a.queried_session_sha256,DIGEST)&&
  typeof a.session_present==='boolean';
}
/**
 * registrations and rules must be fixed maintainer records, never external
 * input. The expected rule_session_sha256 pins the *registered anchor revision*
 * even if the stable check label is reused for a new maintainer finding.
 * attempts is the complete exact-session lookup against all immutable request
 * rows (including failed, uncertain, waiting and successful), not a bounded
 * latest-receipt list. Unconfirmed lookup or presence cannot admit.
 * The returned digest is the same SHA-256(rule.id) used by the existing
 * gateway's immutable session ledger. The raw rule.id embeds source bytes, so
 * return its digest and stable check label, not the literal ID or source text.
 */
export async function verifiedDiscoverySourceCandidate(input){
 if(!object(input))return null;
 const {observation:o,registrations,rules,source,standing,attempts,now}=input;
 if(!Number.isSafeInteger(now)||now<0||!verifiedFailure(o,now)||
   !Array.isArray(registrations)||registrations.length>MAX_RULES||
   !Array.isArray(rules)||rules.length>MAX_RULES||!validAttempts(attempts,now))return null;
 const mapped=registrations.filter(entry=>registeredFor(entry,o));
 if(mapped.length!==1||!match(mapped[0].rule_check,KEY)||!match(mapped[0].rule_session_sha256,DIGEST))return null;
 const [registration]=mapped,selected=rules.filter(rule=>object(rule)&&rule.check===registration.rule_check);
 if(selected.length!==1||!validRule(selected[0]))return null;
 const [rule]=selected,sourceLimit=repoSourceByteLimit(rule.path);
 if(rules.filter(r=>object(r)&&r.id===rule.id).length!==1||
   !validStanding(standing,rule.path,o.head_sha,now)||
   !object(source)||!fixedRepo(source)||source.commit_sha!==o.head_sha||source.path!==rule.path||
   !match(source.blob_sha,SHA)||typeof source.content!=='string'||source.content.length>sourceLimit)return null;
 const bytes=encoder.encode(source.content);
 if(bytes.length>sourceLimit||!exactOriginal(rule,source.content))return null;
 const identity=await sessionFor(rule);
 if(identity!==registration.rule_session_sha256||attempts.queried_session_sha256!==identity||attempts.session_present||
   await blobFor(bytes)!==source.blob_sha)return null;
 return Object.freeze({kind:'verified_discovery_source_candidate_v1',repository:REPO,branch:MAIN,
  rule_check:rule.check,session_sha256:identity,path:rule.path,commit_sha:source.commit_sha,blob_sha:source.blob_sha});
}
