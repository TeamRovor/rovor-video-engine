// Lessons learned from earlier failed employee source edits.
// This is runtime coaching derived from immutable, positively metered
// receipts. It is not model-weight training, a new gate or new authority.
// Only the fixed lesson text below ever reaches a prompt; prior model output
// and reviewer prose are classified here and never forwarded.
import {walterVerdict,walterReviewReason} from './walter-review-format.mjs';

const DAY=86400000,WINDOW=14*DAY,SAMPLE=24,MAX_LESSONS=2;
// Keep optional coaching inside the tightest existing transport bounds:
// the 2800-byte first-use route preference and the 6000-byte request cap
// once the system instruction and JSON escaping are added.
const PREFERRED_BOUND=2800,WIRE_BOUND=4400;
const enc=new TextEncoder();
const bytes=s=>enc.encode(s).length;
const wire=s=>bytes(JSON.stringify(s));
const HASH=/^[a-f0-9]{64}$/;
const digest=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(v))),b=>b.toString(16).padStart(2,'0')).join('');
const verified=async(v,h)=>typeof v==='string'&&HASH.test(h||'')&&await digest(v)===h;
const obj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const keys=(v,k)=>obj(v)&&Object.keys(v).sort().join(',')===k;
const text=(v,max)=>typeof v==='string'&&v.length>0&&bytes(v)<=max&&!v.includes('\0');

export function sourceFamily(path){
 const ext=typeof path==='string'?path.slice(path.lastIndexOf('.')+1).toLowerCase():'';
 if(['mjs','cjs','js','jsx','ts','tsx'].includes(ext))return 'js';
 return ext==='py'?'py':ext==='css'?'css':'doc';
}
const CODE=['js','py'],ANY=['js','py','css','doc'];

// [applicable families, minimum sightings before reuse on another task, lesson]
const LESSONS={
 fenced:[ANY,1,'Return bare JSON that starts with { and ends with }; do not wrap it in a markdown code fence.'],
 wrapped:[ANY,1,'Return only the JSON object, with no sentence before or after it.'],
 malformed:[ANY,1,'Emit strictly valid JSON: escape quotes, backslashes and newlines inside strings, and close every brace.'],
 schema:[ANY,1,'Use exactly the keys version (number 1), base_commit, title, summary and change with path, blob_sha, before and after; add or omit nothing.'],
 title:[ANY,1,'Keep title on one short line of at most 80 plain characters.'],
 summary:[ANY,1,'Keep summary to one or two short sentences, well under 700 characters.'],
 identity:[ANY,1,'Copy base_commit, path and blob_sha character for character from the packet.'],
 noop:[ANY,1,'after must actually differ from before and implement the requested change.'],
 anchor_escape:[ANY,1,'Escape each backslash and newline exactly once in JSON so the decoded before matches source_excerpt byte for byte.'],
 anchor_space:[ANY,1,'Copy before from source_excerpt with its exact spacing and indentation; do not reformat it.'],
 anchor_quote:[CODE,1,'Copy before byte for byte. Retain the original single or double quote delimiters inside the JSON string; never switch quote style.'],
 anchor_missing:[ANY,1,'Choose a short before string copied verbatim from source_excerpt; never paraphrase or abbreviate it.'],
 anchor_ambiguous:[ANY,1,'Extend before with neighboring text from the same line until it occurs exactly once in source_excerpt.'],
 oversized:[ANY,1,'Replace the smallest unique fragment possible; long before and after strings exceed the review limit.'],
 python_indent:[['py'],1,'For a multiline Python replacement, start before at the beginning of the line including its indentation and keep that indentation in after.'],
 python_local_import:[['py'],1,'Do not add imports inside a Python function. They may shadow module bindings used earlier in the same function; reuse existing imported modules and helpers.'],
 map_own_key:[['js'],1,'When looking up an arbitrary title in a plain object, use Object.hasOwn before indexing or use a switch; inherited constructor and toString are not string labels.'],
 regex_optional_separator:[['js'],1,'For optional words in a regular expression, include their separating space inside the optional group. Keep independent optional words outside any optional provider or subject group so the bare phrase still matches.'],
 continuity_uncertain_count:[['js'],1,'When a status count may exceed one, render the actual number with plural wording. Preserve the singular message at one and report simultaneous nonzero states, rather than treating the count as a boolean.'],
 title_fallback_sentinel:[['js'],1,'Preserve an existing fallback sentinel compared by other callers; add a separate conditional for the new label rather than changing the generic fallback.'],
 review_age_field_contract:[['js'],1,'Use exact existing payload field names (pending_reviews_recent and pending_reviews_older for review ages), validate both and reconcile their sum; do not invent new field names.'],
 provider_limit_scope:[['js'],1,'Use the hosted flag AND provider_limited===true for hosted-only provider-limit wording. Preserve ordinary limit wording in every other mode.'],
 format_scope:[CODE,1,'When the objective applies to only one format or mode, guard the new behavior with the existing format or mode selector. Preserve explicitly allowed behavior for other formats.'],
 restricted_call:[CODE,1,'Add or remove no fetch, require, import, exec, spawn, open, readFile, writeFile or subprocess call; reuse existing helpers and use .test() for regex checks.'],
 undeclared:[CODE,2,'Declare every new variable before use and reference only names visible in source_excerpt.'],
 arity:[CODE,2,'Call each existing helper with the same number, order and units of arguments that source_excerpt shows.'],
 removed:[ANY,2,'Keep every unrelated statement, condition and alternative from before inside after.'],
 syntax:[ANY,2,'Mentally apply the replacement and confirm brackets, quotes and syntax are still valid.'],
 incomplete:[ANY,2,'Cover every requirement in the objective, including its stated edge cases, in this one replacement.'],
 cosmetic:[CODE,2,'Change the behavior that causes the defect; renaming or restyling alone is not a fix.'],
 comment_only:[CODE,1,'Implement the requested executable behavior in after. Merely adding a comment describing the missing behavior does not fix it.'],
 binary_metadata:[CODE,2,'For binary format validation, use the exact byte offsets, field lengths and complete required subtype signature from the objective. A partial identifier or an unrelated field is not equivalent.']
};
export const sourceLesson=id=>Object.hasOwn(LESSONS,id)?LESSONS[id][2]:null;

const squash=s=>s.replace(/\s+/g,'');
function unescape(s){return s.replace(/\\(\\|n|t|")/g,(_,c)=>c==='n'?'\n':c==='t'?'\t':c);}

// Classify why the existing parser or scope check refused a proposal.
// Returns null when the cause is unknown or the model declined in prose.
export function diagnoseInvalidProposal(raw,scope){
 if(typeof raw!=='string'||!obj(scope)||typeof scope.snippet!=='string')return null;
 const value=raw.trim();
 if(bytes(raw)>12000)return 'oversized';
 if(/^```/.test(value))return 'fenced';
 let p;
 try{p=JSON.parse(value);}catch{
  if(value.startsWith('{'))return 'malformed';
  return /"(?:change|before|base_commit)"\s*:/.test(value)?'wrapped':null;
 }
 if(!keys(p,'base_commit,change,summary,title,version')||p.version!==1||!keys(p.change,'after,before,blob_sha,path'))return 'schema';
 if(!text(p.title,90)||/[\r\n\x00-\x1f]/.test(p.title))return 'title';
 if(!text(p.summary,700))return 'summary';
 const c=p.change;
 if(p.base_commit!==scope.base_commit||c.path!==scope.path||c.blob_sha!==scope.blob_sha)return 'identity';
 if(typeof c.before!=='string'||typeof c.after!=='string'||!c.before||!c.after)return 'schema';
 if(!text(c.before,4000)||!text(c.after,4000))return 'oversized';
 if(c.before===c.after)return 'noop';
 const at=scope.snippet.indexOf(c.before);
 if(at<0){
  const once=unescape(c.before);
  if(once!==c.before&&once.trim()&&scope.snippet.includes(once))return 'anchor_escape';
  // Diagnostic only: an equivalent-looking quote conversion is still not
  // an exact source anchor. Never rewrite the model's before/after here.
  const quoteFlat=v=>v.replace(/['"]/g,"'");
  if(/['"]/.test(c.before)&&quoteFlat(scope.snippet).includes(quoteFlat(c.before)))return 'anchor_quote';
  const flat=squash(c.before);
  return flat&&squash(scope.snippet).includes(flat)?'anchor_space':'anchor_missing';
 }
 return scope.snippet.indexOf(c.before,at+1)!==-1?'anchor_ambiguous':null;
}

// Map a reviewer's escalation to one fixed lesson category.
export function classifyEscalation(raw){
 if(walterVerdict(raw)!=='walter_escalated')return null;
 const r=walterReviewReason(raw)||'';
 if(/\b(?:cbSize|subtype GUID)\b/i.test(r)&&/\boffset\b/i.test(r)&&/\b(?:omits?|incorrect)\b/i.test(r))return 'binary_metadata';
 if(/\b(?:only|merely) (?:adds?|inserts?) (?:a |an |some )?comments?\b/i.test(r))return 'comment_only';
 if(/\b(?:undeclared|undefined|not (?:defined|declared)|never (?:defined|declared)|ReferenceError|NameError|does(?: not|n't) exist)\b/i.test(r))return 'undeclared';
 if(/\b(?:arity|arguments?|parameters?|signature|units|milliseconds)\b/i.test(r))return 'arity';
 if(/\b(?:syntax|unbalanced|unclosed|unterminated|mismatched (?:braces?|brackets?|parenthes[ie]s|quotes?)|parse error|invalid (?:regex|json|javascript|python))\b/i.test(r))return 'syntax';
 if(/\b(?:cosmetic|superficial|merely renames?|only renames?)\b/i.test(r))return 'cosmetic';
 if(/\b(?:removes?|removed|drops?|dropped|deletes?|deleted|omits?|omitted|loses|lost)\b/i.test(r))return 'removed';
 if(/\b(?:incomplete|partial(?:ly)?|does(?: not|n't) (?:handle|cover|address|satisfy|meet)|fail(?:s|ed|ing)? to (?:handle|cover|address|implement)|missing)\b/i.test(r))return 'incomplete';
 return null;
}

const metered=(u,j)=>`JOIN hud_hosted_workforce_usage ${u} ON ${u}.job_id=${j}.id AND ${u}.output_sha256=${j}.output_sha256 AND ${u}.actual_model=${j}.actual_model AND ${u}.recorded_at=${j}.finished_at AND ${u}.cost_usd=0 AND ${u}.tokens_input>0 AND ${u}.tokens_output>0`;
const failures=`SELECT o.job_id,o.request_id,o.reason,o.observed_at,j.output,j.output_sha256,j.prompt,j.employee,
 s.path,s.base_commit,s.blob_sha,s.snippet,s.snippet_sha256,w.output AS review,w.output_sha256 AS review_sha256
 FROM (
  SELECT job_id,request_id,reason,observed_at,output_sha256 FROM hud_direct_source_attempt_outcomes
  WHERE reason IN ('source_proposal_invalid','source_review_preflight_failed','independent_review_escalated')
  UNION ALL
  SELECT p.job_id,a.id,'source_pr_protected_ci_failed',f.observed_at,p.output_sha256
  FROM hud_github_native_ci_failures f
  JOIN hud_github_native_releases r ON r.job_id=f.job_id AND r.state='failed' AND r.error_code='source_pr_protected_ci_failed' AND r.finished_at=f.observed_at
  JOIN hud_github_patch_jobs p ON p.job_id=r.job_id AND p.state='opened' AND p.commit_sha=r.head_sha AND p.pr_number=r.pr_number
  JOIN hud_direct_source_requests a ON a.job_id=p.job_id AND a.target='repository_source_v1' AND a.state='blocked' AND a.error_code='source_pr_protected_ci_failed'
  WHERE f.failed_at<=f.observed_at AND f.workflow_run_id>0 AND f.run_attempt>0 AND f.safety_job_id>0
 ) o
 JOIN hud_direct_source_requests a ON a.id=o.request_id AND a.target='repository_source_v1'
 JOIN hud_cloud_workforce_jobs j ON j.id=o.job_id AND j.output_sha256=o.output_sha256 AND j.state='needs_review'
 JOIN hud_github_patch_task_sources s ON s.job_id=j.id AND s.base_commit=j.source_commit
 ${metered('u','j')}
 LEFT JOIN hud_cloud_workforce_jobs w ON o.reason='independent_review_escalated' AND w.id='wr-'||j.id AND w.revision=j.output_sha256
  AND w.employee='Walter' AND w.state='needs_review' AND w.error_code='walter_escalated'
  AND EXISTS(SELECT 1 FROM hud_hosted_workforce_usage v WHERE v.job_id=w.id AND v.output_sha256=w.output_sha256 AND v.actual_model=w.actual_model AND v.recorded_at=w.finished_at AND v.cost_usd=0 AND v.tokens_input>0 AND v.tokens_output>0)
 WHERE o.reason IN ('source_proposal_invalid','source_review_preflight_failed','independent_review_escalated','source_pr_protected_ci_failed')`;

async function lessonOf(row,preflight,verifiedSyntax=null){
 if(!await verified(row.output,row.output_sha256)||!await verified(row.snippet,row.snippet_sha256))return null;
 if(row.reason==='source_proposal_invalid')return diagnoseInvalidProposal(row.output,row)??verifiedSyntax?.(row)??null;
 if(row.reason==='independent_review_escalated')return await verified(row.review,row.review_sha256)?classifyEscalation(row.review):null;
 try{
  const packet=JSON.parse(row.prompt.slice(row.prompt.indexOf('\n')+1));
  if(packet?.repository_source_v1!==true||packet.source_excerpt!==row.snippet)return null;
  const id=preflight(row,packet);
  return sourceLesson(id)?id:null;
 }catch{return null;}
}

// Exact cause of this request's failed first attempt, for its one correction.
export async function sourceCorrectionLesson(db,requestId,preflight,verifiedSyntax=null){
 try{
  const row=await db.prepare(failures+' AND o.request_id=? ORDER BY o.observed_at DESC LIMIT 1').bind(requestId).first();
  return row?sourceLesson(await lessonOf(row,preflight,verifiedSyntax)):null;
 }catch{return null;}
}

// Rank recent failure causes from other requests. Same file and same author
// count extra; ties go to the most recent.
export function rankSourceLessons(seen,{path,employee}){
 const family=sourceFamily(path),tally=new Map();
 for(const s of seen){
  if(!sourceLesson(s.id)||!LESSONS[s.id][0].includes(family))continue;
  const t=tally.get(s.id)||{id:s.id,n:0,score:0,at:0};
  t.n++;t.score+=1+(s.path===path?1:0)+(s.employee===employee?0.5:0);t.at=Math.max(t.at,s.at||0);
  tally.set(s.id,t);
 }
 return [...tally.values()].filter(t=>t.n>=LESSONS[t.id][1])
  .sort((a,b)=>b.score-a.score||b.at-a.at||a.id.localeCompare(b.id)).slice(0,MAX_LESSONS).map(t=>t.id);
}

export async function learnedSourceLessons(db,{requestId,path,employee,now},preflight){
 try{
  const {results}=await db.prepare(failures+` AND o.request_id<>? AND o.observed_at BETWEEN ? AND ? ORDER BY o.observed_at DESC,o.job_id LIMIT ${SAMPLE}`)
   .bind(requestId,now-WINDOW,now).all();
  const seen=[],requests=new Set(),jobs=new Set();
  for(const row of results||[]){
   if(typeof row.request_id!=='string'||!row.request_id||typeof row.job_id!=='string'||!row.job_id)continue;
   const id=await lessonOf(row,preflight);
   if(!id)continue;
   // One request (including its correction attempt) is one independent
   // observation per lesson. Duplicate joined receipts or retry rows must
   // not turn a single failure into a recurring cross-task weakness.
   const request=JSON.stringify([id,row.request_id]),job=JSON.stringify([id,row.job_id]);
   if(requests.has(request)||jobs.has(job))continue;
   requests.add(request);jobs.add(job);
   seen.push({id,path:row.path,employee:row.employee,at:row.observed_at});
  }
  return rankSourceLessons(seen,{path,employee});
 }catch{return [];}
}

const OPEN=' [Lessons from earlier rejected ROVOR edits: ',CLOSE=']';
const fits=(before,after)=>wire(after)<=WIRE_BOUND&&(bytes(before)>PREFERRED_BOUND||bytes(after)<=PREFERRED_BOUND);
// Insert as many lessons as fit at the end of the instruction header.
export function withSourceLessons(prompt,ids){
 const at=prompt.indexOf('\n');
 if(at<0||!ids?.length)return prompt;
 const chosen=[];
 const build=list=>prompt.slice(0,at)+OPEN+list.join(' ')+CLOSE+prompt.slice(at);
 for(const id of new Set(ids)){
  const lesson=sourceLesson(id);
  if(lesson&&fits(prompt,build([...chosen,lesson])))chosen.push(lesson);
  if(chosen.length===MAX_LESSONS)break;
 }
 return chosen.length?build(chosen):prompt;
}
const EXAMPLE_OPEN=' [Merged example: ',EXAMPLE_CLOSE=']';
export function withMergedSourceExample(prompt,example){
 const at=typeof prompt==='string'?prompt.indexOf('\n'):-1;
 if(at<0||typeof example!=='string'||!example)return prompt;
 const enriched=prompt.slice(0,at)+EXAMPLE_OPEN+example+EXAMPLE_CLOSE+prompt.slice(at);
 return fits(prompt,enriched)?enriched:prompt;
}
// Duplicate detection compares the task itself, not time-varying coaching.
export function withoutSourceLessons(prompt){
 if(typeof prompt!=='string')return prompt;
 const at=prompt.indexOf('\n');
 if(at<0)return prompt;
 let head=prompt.slice(0,at);
 const example=head.lastIndexOf(EXAMPLE_OPEN);
 if(example>=0&&head.endsWith(EXAMPLE_CLOSE))head=head.slice(0,example);
 const open=head.lastIndexOf(OPEN);
 if(open>=0&&head.endsWith(CLOSE))head=head.slice(0,open);
 return head+prompt.slice(at);
}
export const sourceCoachingFits=(before,after)=>wire(after)<=WIRE_BOUND;

// Reuse one recently merged, independently applied source title as a
// positive example. Prior model output is never copied into the prompt.
export async function learnedMergedSourceExample(db,{path,now}={}){
 try{
  if(typeof path!=='string'||!integerNow(now))return null;
  const family=sourceFamily(path);
  const row=await db.prepare(`SELECT j.title,s.path FROM hud_github_patch_applied_sources a
   JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id AND j.output_sha256=a.output_sha256
   JOIN hud_github_patch_task_sources s ON s.job_id=j.id
   WHERE a.observed_at BETWEEN ? AND ? AND j.title IS NOT NULL
   ORDER BY CASE WHEN s.path=? THEN 0 ELSE 1 END,a.observed_at DESC LIMIT 8`).bind(now-WINDOW,now,path).all();
  for(const item of row.results||[]){
   if(sourceFamily(item.path)!==family||typeof item.title!=='string')continue;
   const title=item.title.replace(/\s+/g,' ').trim().slice(0,80);
   if(title.length<8||/[\x00-\x1f]/.test(title))continue;
   return 'A recently merged edit succeeded with a complete scoped change titled: '+title+'. Match that completeness; do not submit a cosmetic rename or restyle.';
  }
  return null;
 }catch{return null;}
}
const integerNow=n=>Number.isSafeInteger(n)&&n>0;
