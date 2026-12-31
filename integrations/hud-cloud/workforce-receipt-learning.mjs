// Read-only learning from actual hosted workforce receipts. This is not
// inference, training a provider's weights, quota, eligibility or authority.
import {supervisorReviewProofSql,supervisorQualityFindingSql} from './supervisor-receipt-proof.mjs';
const DAY=86400000, WINDOW=30*DAY, LIMIT=512, MIN_REVIEWED=5;
const EMPLOYEES=new Set(['Walter','Mike','Jane','Jesse','Gale','Gus','Saul','Hank']);
const KINDS=new Set(['checklist','plan','code_review','research']);
const FORMATS=new Set(['text','csv','html','svg']);
const PROVIDERS=new Set(['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface','bazaarlink','kilo','requesty','clodfree','orcafree']);
const identifier=/^[a-z0-9][a-z0-9-]{0,149}$/;
const model=/^[A-Za-z0-9@][A-Za-z0-9._:/+@-]{0,199}$/;
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const cohort=r=>JSON.stringify([r.employee,r.kind,r.format]);

// Select only matching output/usage/claim receipts, then read the review
// evidence on that exact output. Native jobs must have the exact saved file
// for independent review; tool/patch/reviewer jobs are deliberately excluded.
// The query never returns prompt, output, credential or connection contents.
const receiptQuery=`WITH recent AS (
 SELECT j.id,j.employee,j.kind,j.human_review,j.reviewed_at,j.output_sha256,
   u.provider,u.requested_model AS route,u.actual_model,u.tokens_input,u.tokens_output,u.recorded_at,
   u.recorded_at-c.authorized_at AS lease_ms,
   CASE WHEN j.id LIKE 'gc-native-python-%' THEN 1 ELSE 0 END AS native
 FROM hud_cloud_workforce_jobs j
 JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256
   AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at
 JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.provider=u.provider
   AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
 WHERE j.state='needs_review' AND j.finished_at BETWEEN ? AND ?
   AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND length(u.request_id)>0
   AND length(j.output_sha256)=64 AND j.output_sha256 NOT GLOB '*[^a-f0-9]*'
   AND j.output IS NOT NULL AND length(trim(j.output))>0
   AND u.requested_model=u.provider||'/'||u.actual_model
   AND j.id NOT LIKE 'wr-%' AND j.id NOT LIKE 'gc-patch-src-%'
   AND j.id<>'gc-agent-code-tool-v1' AND (j.id NOT LIKE 'gc-native-%' OR j.id LIKE 'gc-native-python-%')
 ORDER BY j.finished_at DESC,j.id DESC LIMIT ${LIMIT+1}
)
SELECT p.id,p.employee,p.kind,p.provider,p.route,p.actual_model,p.tokens_input,p.tokens_output,p.recorded_at,p.lease_ms,
 CASE WHEN p.native=0 THEN 'text' ELSE n.artifact_type END AS format,
 CASE WHEN p.native=0 AND p.human_review IN ('passed','failed') AND p.reviewed_at BETWEEN p.recorded_at AND ?
   THEN p.human_review ELSE NULL END AS owner_verdict,
 CASE WHEN sr.reviewer_id IS NOT NULL AND sr.queued_at>=p.recorded_at
   AND w.finished_at BETWEEN sr.queued_at AND ?
   AND ((p.native=0 AND sr.artifact_sha256 IS NULL) OR
     (p.native=1 AND n.employee=p.employee AND x.state='complete' AND x.finished_at BETWEEN p.recorded_at AND sr.queued_at
       AND n.project_id=sr.project_id AND n.project_revision=sr.project_revision AND n.series_approved_at=sr.series_approved_at
       AND length(x.artifact_sha256)=64 AND x.artifact_sha256 NOT GLOB '*[^a-f0-9]*' AND sr.artifact_sha256=x.artifact_sha256))
   AND ${supervisorReviewProofSql('sr')}
 THEN CASE WHEN w.error_code='walter_escalated' OR ${supervisorQualityFindingSql('sr')} THEN 'failed' ELSE 'passed' END
 ELSE NULL END AS independent_verdict
FROM recent p
LEFT JOIN hud_native_python_requests n ON p.native=1 AND n.job_id=p.id
LEFT JOIN hud_native_python_effective_attempts x ON x.id=n.id
LEFT JOIN hud_supervisor_reviews sr ON sr.parent_job_id=p.id AND sr.parent_output_sha256=p.output_sha256 AND sr.parent_provider=p.provider
LEFT JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id
ORDER BY p.recorded_at DESC,p.id DESC`;

function validRow(r,now){
 return r&&identifier.test(r.id||'')&&EMPLOYEES.has(r.employee)&&KINDS.has(r.kind)&&FORMATS.has(r.format)&&
  PROVIDERS.has(r.provider)&&model.test(r.route||'')&&typeof r.actual_model==='string'&&r.route===r.provider+'/'+r.actual_model&&
  integer(r.recorded_at,Math.max(1,now-WINDOW),now)&&integer(r.tokens_input,1,10000000)&&integer(r.tokens_output,1,10000000)&&
  integer(r.lease_ms,0,WINDOW)&&[null,'passed','failed'].includes(r.owner_verdict)&&[null,'passed','failed'].includes(r.independent_verdict);
}
const outcome=r=>r.owner_verdict&&r.independent_verdict&&r.owner_verdict!==r.independent_verdict?'conflict':(r.owner_verdict||r.independent_verdict||'pending');
// Use exact rational comparisons, not rounded display values. Higher
// historical acceptance is primary. Only then compare reviewed token/lease
// expenditure per accepted result (including rejected reviewed results).
function compare(a,b){
 return b.accepted*a.reviewed-a.accepted*b.reviewed||
  a.reviewed_tokens*b.accepted-b.reviewed_tokens*a.accepted||
  a.reviewed_lease_ms*b.accepted-b.reviewed_lease_ms*a.accepted;
}
const mean=(n,d)=>d?Math.round(n/d):null;

export function summarizeWorkforceLearning(rows,now){
 if(!integer(now,1,Number.MAX_SAFE_INTEGER)||!Array.isArray(rows)||rows.length>LIMIT+1)return null;
 const groups=new Map(),seen=new Set();
 // Duplicate job identities are ambiguous evidence; neither copy scores.
 const counts=new Map();
 for(const r of rows)counts.set(r?.id,(counts.get(r?.id)||0)+1);
 for(const r of rows.slice(0,LIMIT)){
  if(!validRow(r,now)||counts.get(r.id)!==1||seen.has(r.id))continue;
  seen.add(r.id);
  const key=cohort(r);if(!groups.has(key))groups.set(key,new Map());
  const routes=groups.get(key);
  if(!routes.has(r.route))routes.set(r.route,{route:r.route,provider:r.provider,actual_model:r.actual_model,receipts:0,accepted:0,rejected:0,pending:0,
   conflicts:0,owner_reviewed:0,independent_reviewed:0,reviewed:0,reviewed_tokens:0,reviewed_lease_ms:0});
  const s=routes.get(r.route),verdict=outcome(r);s.receipts++;
  if(verdict==='pending'||verdict==='conflict'){s[verdict==='pending'?'pending':'conflicts']++;continue;}
  s.reviewed++;s[verdict==='passed'?'accepted':'rejected']++;
  s.owner_reviewed+=Number(r.owner_verdict!==null);s.independent_reviewed+=Number(r.independent_verdict!==null);
  s.reviewed_tokens+=r.tokens_input+r.tokens_output;s.reviewed_lease_ms+=r.lease_ms;
 }
 const cohorts=[];
 for(const [key,routes] of groups){
  const [employee,kind,format]=JSON.parse(key),scores=[...routes.values()];
  // No recommendation from a single historically observed route, a tiny
  // sample, or tied results. This is an advisory *historical* comparison.
  const comparable=scores.filter(s=>s.reviewed>=MIN_REVIEWED).sort(compare);
  const preferred=comparable.length>=2&&comparable[0].accepted>0&&compare(comparable[0],comparable[1])<0?comparable[0].route:null;
  const models=scores.sort((a,b)=>a.route.localeCompare(b.route)).map(s=>({...s,
   acceptance_rate:s.reviewed?Number((s.accepted/s.reviewed).toFixed(3)):null,
   tokens_per_accepted:mean(s.reviewed_tokens,s.accepted),lease_ms_per_accepted:mean(s.reviewed_lease_ms,s.accepted)}));
  cohorts.push({employee,kind,format,comparable_routes:comparable.length,recommended_historical_route:preferred,models});
 }
 return {source:'private_workforce_receipt_learning',observed_at:now,window_started_at:Math.max(1,now-WINDOW),
  sample_limit:LIMIT,sample_limited:rows.length>LIMIT,valid_receipts:seen.size,minimum_reviewed_per_route:MIN_REVIEWED,
  route_admission:false,cohorts:cohorts.sort((a,b)=>cohort(a).localeCompare(cohort(b)))};
}
export async function readWorkforceLearning(db,now=Date.now()){
 if(!integer(now,1,Number.MAX_SAFE_INTEGER))return null;
 try{
  const {results}=await db.prepare(receiptQuery).bind(Math.max(1,now-WINDOW),now,now,now).all();
  return summarizeWorkforceLearning(results,now);
 }catch{return null;}
}

// Adapter for the current dispatcher: supply only its already-admitted,
// equally capable, unheld candidates after all independence, tool, source and
// fairness rules. It must be invoked again only from trusted server evidence;
// never call it for a manual/pinned selection or a mandatory independent review.
export function preferReceiptLearnedRoute({report,employee,kind,format,candidates,current,now}={}){
 if(!current||!Array.isArray(candidates)||!candidates.includes(current)||candidates.length<2||candidates.length>100||
  report?.source!=='private_workforce_receipt_learning'||report.route_admission!==false||!integer(now,1,Number.MAX_SAFE_INTEGER)||
  !integer(report.observed_at,Math.max(1,now-300000),now)||!Array.isArray(report.cohorts))return current;
 const group=report.cohorts.find(c=>c.employee===employee&&c.kind===kind&&c.format===format);
 if(!Array.isArray(group?.models))return current;
 const score=r=>group.models.find(s=>s.route===r.route&&s.provider===r.provider&&s.actual_model===r.actual_model&&s.reviewed>=MIN_REVIEWED);
 let preferred=current,best=score(current);
 if(!best)return current;
 for(const route of candidates){
  const s=score(route);
  if(s?.accepted>0&&compare(s,best)<0){preferred=route;best=s;}
 }
 return preferred;
}

// Source-edit proposals are excluded from ordinary receipt learning because
// their useful outcome is an opened or merged PR, not a reviewed text draft.
// This read-only summary never admits a route or changes a receipt.
const SOURCE_WINDOW=7*DAY, SOURCE_LIMIT=256;
const sourceEditQuery=`SELECT c.route,c.provider,c.actual_model,c.connection_id,j.id,j.state,j.error_code,j.finished_at,
 CASE WHEN u.job_id IS NOT NULL THEN 1 ELSE 0 END AS completed,
 CASE WHEN p.pr_number IS NOT NULL AND p.pr_number>0 THEN 1 ELSE 0 END AS opened,
 CASE WHEN a.job_id IS NOT NULL THEN 1 ELSE 0 END AS merged
 FROM hud_hosted_workforce_claims c
 JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id
 LEFT JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256
  AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at AND u.cost_usd=0
  AND u.tokens_input>0 AND u.tokens_output>0
 LEFT JOIN hud_github_patch_jobs p ON p.job_id=j.id
 LEFT JOIN hud_github_patch_applied_sources a ON a.job_id=j.id AND a.output_sha256=j.output_sha256
 WHERE j.id LIKE 'gc-patch-src-%' AND c.authorized_at>0 AND c.authorized_at<=j.finished_at
  AND j.finished_at BETWEEN ? AND ?
 ORDER BY j.finished_at DESC,j.id DESC LIMIT ${SOURCE_LIMIT}`;

export function summarizeSourceEditLearning(rows,now){
 if(!integer(now,1,Number.MAX_SAFE_INTEGER)||!Array.isArray(rows)||rows.length>SOURCE_LIMIT)return null;
 const models=new Map();
 for(const r of rows){
  if(!r||!model.test(r.route||'')||!PROVIDERS.has(r.provider)||r.route!==r.provider+'/'+r.actual_model||
   !integer(r.finished_at,Math.max(1,now-SOURCE_WINDOW),now))continue;
  const s=models.get(r.route)||{route:r.route,provider:r.provider,actual_model:r.actual_model,claims:0,completions:0,opened:0,merged:0,invalid_receipts:0};
  s.claims++;
  s.completions+=r.completed===1?1:0;
  s.opened+=r.opened===1?1:0;
  s.merged+=r.merged===1?1:0;
  if(r.state==='failed'&&r.error_code==='invalid_receipt')s.invalid_receipts++;
  models.set(r.route,s);
 }
 return {source:'private_source_edit_receipt_learning',observed_at:now,window_started_at:Math.max(1,now-SOURCE_WINDOW),
  route_admission:false,models:[...models.values()].sort((a,b)=>a.route.localeCompare(b.route))};
}
export async function readSourceEditLearning(db,now=Date.now()){
 if(!integer(now,1,Number.MAX_SAFE_INTEGER))return null;
 try{
  const {results}=await db.prepare(sourceEditQuery).bind(Math.max(1,now-SOURCE_WINDOW),now).all();
  return summarizeSourceEditLearning(results,now);
 }catch{return null;}
}
const yieldRate=(n,d)=>d?n/d:0;
export function preferSourceEditLearnedRoutes(routes,report){
 if(!Array.isArray(routes)||routes.length<2||report?.source!=='private_source_edit_receipt_learning'||
  report.route_admission!==false||!Array.isArray(report.models))return routes;
 const score=r=>report.models.find(s=>s.route===r.route&&s.provider===r.provider&&s.actual_model===r.actual_model);
 const proven=routes.filter(r=>(score(r)?.completions||0)>0);
 let pool=routes;
 const withCompletions=pool.filter(r=>{const s=score(r);return !(s&&s.claims>=2&&s.completions===0);});
 if(withCompletions.length&&proven.length)pool=withCompletions;
 const healthy=pool.filter(r=>{const s=score(r);return !(s&&s.invalid_receipts>=3&&s.invalid_receipts>=Math.max(1,s.completions));});
 if(healthy.length)pool=healthy;
 const ranked=[...pool].sort((a,b)=>{
  const A=score(a)||{},B=score(b)||{};
  return (B.merged||0)-(A.merged||0)||(B.opened||0)-(A.opened||0)||
   yieldRate(B.merged,B.claims)-yieldRate(A.merged,A.claims)||
   yieldRate(B.opened,B.claims)-yieldRate(A.opened,A.claims)||
   (B.completions||0)-(A.completions||0);
 });
 const best=ranked[0],bestScore=score(best)||{};
 const kept=ranked.filter(r=>{
  if(!String(r.actual_model||r.route||'').endsWith('gpt-oss-120b'))return true;
  const s=score(r);if(!s||s.claims<3)return true;
  return !((bestScore.merged||0)>(s.merged||0)||(bestScore.opened||0)>(s.opened||0)||
   ((bestScore.completions||0)>(s.completions||0)&&s.claims>=3));
 });
 const next=kept.length?kept:ranked;
 return next.length===routes.length&&next.every((r,i)=>r===routes[i])?routes:next;
}
