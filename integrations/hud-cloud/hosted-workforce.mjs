import {catalogFocusAdmissionSql,retireQueuedCatalogWork} from './service-catalog-followthrough-policy.mjs';
import {ORCA_PROVIDER,ORCA_ROUTES,orcaRoute,orcaPublicJob,orcaPinnedSourceJobSql,exactOrcaPolicy,orcaReadinessProof,recordOrcaReadiness,orcaReady,validOrcaResult,orcaReceiptUnusedSql,orcaReceiptUnusedArgs} from './hosted-orca-free.mjs';
import {STRUCTURED_CAMPAIGN_REPAIR_ID} from './service-campaign-opportunities.mjs';
import {CLOD_PROVIDER,CLOD_ROUTE,clodPublicJob,exactClodPolicy,recordClodReadiness} from './hosted-clod-free.mjs';
import {publicCampaignReviewId,publicCampaignReviewScopeSql,supervisorAdmissionSql,supervisorDispatchSql,supervisorIndependentSql,supervisorReviewJobSql,supervisorReviewProofSql,supervisorRequiresCorrectionSql} from './supervisor-policy.mjs';
import {attemptCount} from './attempt-budget.mjs';
import {objectiveAdmissionSql,objectiveDispatchSql,maintainObjectiveWork,parallelObjectiveSql,parallelPrimary,parallelChatFreeSql,parallelUnknownFreeSql,directParallelHint,materializeDirectAuthority,directAuthorAttestation,directAuthorityBatchChecks,directAuthorityFresh} from './objective-work.mjs';
import {WEBSITE_QUALITY_REVIEW_IDS,websiteQualityReviewIdsSql,websiteQualityIndependentSql} from './website-copy-quality.mjs';
import {NATIVE_PYTHON_JOB,NATIVE_PYTHON_FORMAT,PYTHON_IMAGE,parseNativePythonPrompt,parseNativePythonReceipt,nativePythonAdmissionSql,pythonExecutionIdleSql,isStaticNativePythonJob,isCampaignNativePythonJob,isPublicCampaignNativeJobId,nativeStaticJobSql,nativeBazaarJobSql,nativePythonRouteAllowed,nativePythonReceiptRouteAllowed} from './native-python-tools.mjs';
import {NATIVE_TERMINAL_JOB,NATIVE_TERMINAL_FORMAT,parseNativeTerminalPrompt,parseNativeTerminalReceipt,nativeTerminalAdmissionSql} from './native-terminal-tools.mjs';
import {DIRECT_NATIVE_JOB,parseNativeDirectInitial,parseNativeDirectReceipt} from './native-direct-source.mjs';
import {NATIVE_TOOL_JOB_ID,parseNativeToolCall} from './native-code-tools.mjs';
import {artworkProofDemand} from './artwork-lane.mjs';
import {walterVerdict,walterReviewFormat} from './walter-review-format.mjs';
import {GEMINI_ROUTE,GEMINI_EVIDENCE,GEMINI_EXTRA_ROUTES,GEMINI_ALL_EXTRA_ROUTES,GEMINI_UNATTESTED_ROUTES,geminiExtrasEnabled,geminiExtraBindings,geminiConfigured,geminiBinding,geminiSetupSummary,geminiAuthorizeSql,geminiAuthorizeArgs} from './hosted-gemini-free.mjs';
import {normalizeHostedRateLimit} from './hosted-rate-limit.mjs';
// Same private D1 workforce ledger; a separate transport, not a second queue.
import {control,selectPreflightJob,hasQueuedDiscoveryPlan,retireQueuedDiscoveryPlans,hasExpiredDiscoveryReport,quarantineExpiredDiscoveryReport,HOSTED_BACKGROUND_DAILY,HOSTED_PRIORITY_DAILY,hostedPriorityJobSql,hostedPriorityJob,initialBusinessProjectSql,clientOperationsDispatchSql} from './approved-workforce.mjs';
import {prepareWalterReview,patchResolvedSql,RETIRED_MOBILE_MATRIX_OBJECTIVE,verifyParallelStandingSources} from './github-patch-gateway.mjs';
import {groqConfigured,groqBinding,groqExtraBindings,GROQ_EXTRA_ROUTES,GROQ_PREVIEW_ONLY_ROUTES,bootstrapPolicy,bootstrapMode,BOOTSTRAP_ROUTE,OPENROUTER_GLM_ROUTE,OPENROUTER_TRIAL_ONLY_ROUTES,isOpenRouterExtraRoute,openRouterExtraReadiness,recordOpenRouterExtraReadiness,openRouterReady} from './hosted-bootstrap.mjs';
import {CF_ROUTE,CF_EVIDENCE,CF_EXTRA_ROUTES,cfAccountRoute} from './hosted-cloudflare-proof.mjs';
import {cloudflareAuthorizeSql,cloudflareAuthorizeArgs} from './hosted-cloudflare-bootstrap.mjs';
import {BAZAAR_ROUTE,BAZAAR_PROVIDER} from './hosted-bazaarlink-proof.mjs';
import {KILO_PROVIDER,KILO_ROUTE,KILO_EVIDENCE,kiloConfigured,kiloPolicy,kiloPublicJob,kiloAuthorizeSql,kiloAuthorizeArgs,validKiloResult,kiloReceiptUnusedSql,kiloReceiptUnusedArgs} from './hosted-kilo-free.mjs';
import {REQUESTY_PROVIDER,REQUESTY_ROUTE,REQUESTY_EVIDENCE,requestyConfigured,requestyCandidate,requestyPolicy,requestyPublicJob,requestyProofMatches,requestyAuthorizeSql,requestyAuthorizeSqlFor,requestyAuthorizeArgs,validRequestyResult,requestyReceiptUnusedSql,requestyReceiptUnusedArgs} from './hosted-requesty-free.mjs';
import {BAZAAR_EVIDENCE,bazaarConfigured,bazaarPolicy,bazaarAuthorizeSql,bazaarAuthorizeArgs,validBazaarResult,bazaarReceiptUnusedSql,bazaarReceiptUnusedArgs} from './hosted-bazaarlink-bootstrap.mjs';
import {hostedChatCatalog,hostedChatUsageSummary} from './hosted-chat-relay.mjs';
import {verifyDiscoveryJobFreshness} from './discovery-preflight.mjs';
import {readWorkforceLearning,preferReceiptLearnedRoute,readSourceEditLearning,preferSourceEditLearnedRoutes} from './workforce-receipt-learning.mjs';
const ID=/^[a-z0-9][a-z0-9-]{0,149}$/;
const MODEL=/^[A-Za-z0-9][A-Za-z0-9._:/+@-]{0,199}$/;
const CONNECTION=/^[a-zA-Z0-9_-]{1,128}$/;
const TOKEN=/^[a-f0-9]{64}$/;
const DAY=86400000, MAX_DAILY=HOSTED_BACKGROUND_DAILY, PRIORITY_DAILY=HOSTED_PRIORITY_DAILY, LEASE=120000;
// Permanent hard-free account policy, not a quota API. A catalog or 429
// alone cannot attest a free account or production terms.
const ORIGINAL_PROVIDERS=['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface'];
const PROVIDERS=new Set([...ORIGINAL_PROVIDERS,BAZAAR_PROVIDER,KILO_PROVIDER,REQUESTY_PROVIDER,CLOD_PROVIDER,ORCA_PROVIDER]);
const COOLDOWN_MS=120000;
async function pausedProviders(db){
 const rows=(await db.prepare('SELECT provider,paused_at FROM hud_hosted_provider_pause_state UNION ALL SELECT provider,paused_at FROM hud_hosted_kilo_pause UNION ALL SELECT provider,paused_at FROM hud_hosted_requesty_pause').all()).results||[];
 if(rows.length>PROVIDERS.size||rows.some(r=>!PROVIDERS.has(r.provider)||!Number.isSafeInteger(r.paused_at)||r.paused_at<1))throw Error('provider_pause_invalid');
 return new Map(rows.map(r=>[r.provider,r.paused_at]));
}
// The normal-key control reads exactly one durable pause row; no provider
// catalog, allowance, usage history, or inference is needed.
export async function readHostedProviderPause(env,provider,now=Date.now()){
 if(!PROVIDERS.has(provider)||!Number.isSafeInteger(now)||now<1)return value(400,{error:'invalid_provider_reference'});
 try{
  const db=env.DB;
  if(!await bootstrapMode(db))return value(404,{error:'hosted_admission_unavailable'});
  const row=await db.prepare(provider===KILO_PROVIDER?'SELECT provider,paused_at FROM hud_hosted_kilo_pause WHERE provider=?':provider===REQUESTY_PROVIDER?'SELECT provider,paused_at FROM hud_hosted_requesty_pause WHERE provider=?':'SELECT provider,paused_at FROM hud_hosted_provider_pause_state WHERE provider=?').bind(provider).first();
  if(row&&(row.provider!==provider||!Number.isSafeInteger(row.paused_at)||row.paused_at<1||row.paused_at>now+5000))return value(503,{error:'provider_state_unconfirmed'});
  if((provider===BAZAAR_PROVIDER&&!bazaarConfigured(env)||provider===KILO_PROVIDER&&!kiloConfigured(env)||provider===REQUESTY_PROVIDER&&!requestyConfigured(env))&&!row)return value(404,{error:'hosted_admission_unavailable'});
  return value(200,{source:'private_hosted_provider_pause_state',provider,paused_at:row?.paused_at??null,observed_at:now});
 }catch{return value(503,{error:'provider_state_unconfirmed'});}
}
// This owner action only excludes one provider from future hosted jobs.
// An existing exact queued chat, running or uncertain claim blocks a pause.
// The atomic claim/intake predicates ensure a simultaneous dispatch cannot
// slip between this check and the durable hold. Resume never overrides STOP,
// price proof, account binding, route cooldown or human authorization.
export async function changeHostedProviderPause(env,body,now=Date.now()){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).sort().join(',')!=='action,confirm,expected_paused_at,provider'||
  !PROVIDERS.has(body.provider)||!Number.isSafeInteger(now)||now<1||
  !((body.action==='pause'&&body.confirm==='pause_one_hosted_provider'&&body.expected_paused_at===null)||
    (body.action==='resume'&&body.confirm==='resume_one_hosted_provider'&&Number.isSafeInteger(body.expected_paused_at)&&body.expected_paused_at>0)))
  return value(400,{error:'explicit_provider_pause_required'});
 try{
  const db=env.DB;if(!await bootstrapMode(db))return value(404,{error:'hosted_admission_unavailable'});
  if(body.provider===BAZAAR_PROVIDER&&!bazaarConfigured(env)&&!(await db.prepare('SELECT provider FROM hud_hosted_bazaarlink_pause WHERE provider=?').bind(BAZAAR_PROVIDER).first()))return value(404,{error:'hosted_admission_unavailable'});
  const pauseTable=body.provider===KILO_PROVIDER?'hud_hosted_kilo_pause':body.provider===REQUESTY_PROVIDER?'hud_hosted_requesty_pause':body.provider===BAZAAR_PROVIDER?'hud_hosted_bazaarlink_pause':body.provider===CLOD_PROVIDER?'hud_hosted_clod_pause':body.provider===ORCA_PROVIDER?'hud_hosted_orca_pause':'hud_hosted_provider_pauses';
  if(body.provider===KILO_PROVIDER&&!kiloConfigured(env)&&!(await db.prepare('SELECT provider FROM hud_hosted_kilo_pause WHERE provider=?').bind(KILO_PROVIDER).first()))return value(404,{error:'hosted_admission_unavailable'});
  if(body.provider===REQUESTY_PROVIDER&&!requestyConfigured(env)&&!(await db.prepare('SELECT provider FROM hud_hosted_requesty_pause WHERE provider=?').bind(REQUESTY_PROVIDER).first()))return value(404,{error:'hosted_admission_unavailable'});
  let r;
  if(body.action==='pause'){
   r=await db.prepare(`INSERT INTO ${pauseTable}(provider,paused_at)
    SELECT ?,? WHERE NOT EXISTS(SELECT 1 FROM hud_hosted_provider_pause_state WHERE provider=?)
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_claims c JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id
      WHERE c.provider=? AND j.state IN ('running','uncertain'))
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs WHERE state IN ('queued','running')
      AND (provider=? OR substr(model,1,instr(model,'/')-1)=?)) ON CONFLICT DO NOTHING`)
    .bind(body.provider,now,body.provider,body.provider,body.provider,body.provider).run();
  }else r=await db.prepare(`DELETE FROM ${pauseTable} WHERE provider=? AND paused_at=?`)
   .bind(body.provider,body.expected_paused_at).run();
  if(r.meta?.changes!==1)return value(409,{error:'provider_busy_or_state_changed'});
  const current=(await pausedProviders(db)).get(body.provider)??null;
  if(current!==(body.action==='pause'?now:null))return value(409,{error:'provider_state_unconfirmed'});
  return value(200,{source:'private_hosted_provider_pause',provider:body.provider,paused_at:current,
   model_call_started:false,global_stop_changed:false,connection_changed:false});
 }catch{return value(503,{error:'provider_state_unconfirmed'});}
}

const value=(status,body)=>({status,body});
const n=x=>Number.isSafeInteger(x)&&x>=0;
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,'0')).join('');
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
// The existing lease digest also commits to the negotiated direct-secondary
// class. Domain separation preserves the entire random token and requires
// no new table, schema, or caller-controlled authorization bit.
const directSecondaryLeaseDigest=leaseToken=>hash('parallel_direct_author_v1:'+leaseToken);
export function routePolicies(env){
 if(env.ROVOR_HOSTED_WORKFORCE!=='1')return [];
 let rows;try{rows=JSON.parse(env.ROVOR_HOSTED_ROUTE_POLICY||'[]');}catch{return [];}
 if(!Array.isArray(rows)||rows.length>100)return [];
 const out=[],seen=new Set();
 for(const r of rows){
  // Exact Gemma models can only be admitted by the live project proof.
  if(GEMINI_UNATTESTED_ROUTES.includes(r?.route)||GEMINI_ALL_EXTRA_ROUTES.includes(r?.route)||GROQ_EXTRA_ROUTES.includes(r?.route)||GROQ_PREVIEW_ONLY_ROUTES.includes(r?.route)||OPENROUTER_TRIAL_ONLY_ROUTES.includes(r?.route))continue;
  if(!r||!MODEL.test(r.route||'')||typeof r.provider!=='string'||!r.route.startsWith(r.provider+'/')||
    /(?:^|\/)auto(?:\/|$)/i.test(r.route)||!/^[A-Za-z0-9@][A-Za-z0-9._:/+@-]{0,199}$/.test(r.actual_model||'')||!CONNECTION.test(r.connection_id||'')||!TOKEN.test(r.connection_key_marker_sha256||'')||
    !PROVIDERS.has(r.provider)||[BAZAAR_PROVIDER,KILO_PROVIDER,REQUESTY_PROVIDER].includes(r.provider)||r.route!==r.provider+'/'+r.actual_model||(r.provider==='openrouter'&&!r.route.endsWith(':free'))||
    r.hard_zero_cost!==true||r.production_terms_verified!==true||r.restricted_connection!==true||r.no_fallback!==true||seen.has(r.route)||r.provider===CLOD_PROVIDER&&!exactClodPolicy(r)||r.provider===ORCA_PROVIDER&&!exactOrcaPolicy(r))return [];
  seen.add(r.route);out.push({route:r.route,provider:r.provider,actual_model:r.actual_model,
   connection_id:r.connection_id,connection_key_marker_sha256:r.connection_key_marker_sha256,...(r.provider===CLOD_PROVIDER?{native_provider:r.native_provider,workforce_only:true,provider_key_zero_budget:true}:r.provider===ORCA_PROVIDER?{native_provider:r.native_provider,workforce_only:true,provider_key_exact_free_models:true}:{})});
 }
 return out;
}
function proofRoute(p,proof,now){
 return p&&proof&&proof.route===p.route&&proof.connection_id===p.connection_id&&proof.connection_key_marker_sha256===p.connection_key_marker_sha256&&
  n(proof.observed_at)&&proof.observed_at<=now+5000&&now-proof.observed_at<=90000&&
  (p.route!==GEMINI_ROUTE||!p.project_sha256||(proof.evidence===GEMINI_EVIDENCE&&proof.project_sha256===p.project_sha256&&proof.observed_at===p.verified_at))&&
  (!GEMINI_ALL_EXTRA_ROUTES.includes(p.route)||(p.evidence===GEMINI_EVIDENCE&&proof.evidence===GEMINI_EVIDENCE&&proof.project_sha256===p.project_sha256&&proof.observed_at===p.verified_at&&TOKEN.test(p.project_sha256||'')&&n(p.verified_at)&&p.verified_at<=now&&now-p.verified_at<=90000))&&
  (p.route!==CF_ROUTE||!p.account_sha256||(proof.evidence===CF_EVIDENCE&&proof.account_sha256===p.account_sha256&&proof.observed_at===p.verified_at))&&
  (!CF_EXTRA_ROUTES.includes(p.route)||(TOKEN.test(p.account_sha256||'')&&proof.evidence===CF_EVIDENCE&&proof.account_sha256===p.account_sha256&&proof.observed_at===p.verified_at))&&
  (p.route!==BAZAAR_ROUTE||(p.evidence===BAZAAR_EVIDENCE&&proof.evidence===BAZAAR_EVIDENCE&&proof.observed_at===p.verified_at))&&
  (p.route!==KILO_ROUTE||(p.evidence===KILO_EVIDENCE&&proof.evidence===KILO_EVIDENCE&&proof.observed_at===p.verified_at))&&
  (p.provider!==ORCA_PROVIDER||orcaReadinessProof(p,proof,now))&&
  (p.route!==REQUESTY_ROUTE||(p.evidence===REQUESTY_EVIDENCE&&proof.observed_at===p.verified_at&&requestyProofMatches(p,proof,now)));
}
export function verifiedRoutes(env,proofs,now,rules=routePolicies(env)){
 if(!Array.isArray(proofs)||proofs.length>100)return [];
 return proofs.flatMap(p=>{const r=rules.find(r=>r.route===p?.route);return proofRoute(r,p,now)?[r]:[];});
}
// Keep the dynamically verified route alongside independently admitted static
// accounts, never letting a static row override its exact live price proof.
async function effectivePolicies(env,now){
 const [dynamic,active]=await Promise.all([bootstrapPolicy(env.DB,now,env),bootstrapMode(env.DB)]);
 const other=routePolicies(env).filter(r=>!(active&&(r.route===BOOTSTRAP_ROUTE||isOpenRouterExtraRoute(r.route)||cfAccountRoute(r.route)||r.route===GEMINI_ROUTE))&&!dynamic.some(x=>x.route===r.route));
 const [groq,gemini,bazaar,gemma,kilo,requesty]=await Promise.all([active&&!other.some(r=>r.provider==='groq')?groqBinding(env):null,active?geminiBinding(env,now):null,active?bazaarPolicy(env,now):[],active?geminiExtraBindings(env,now):[],active?kiloPolicy(env,now):[],active?requestyPolicy(env,now):[]]);
 return [...(groq?[groq,...groqExtraBindings(env,groq)]:[]),...(gemini?[gemini]:[]),...gemma,...dynamic,...bazaar,...kilo,...requesty,...other];
}
// Exact, already verified route capabilities match the native Smart selector.
// Gemma authoring is not proven by an independent review or routine text
// receipt. Keep exact code=0 for unproven Gemma author models while positive
// review/routine capability and scoped native artifact transport remain.
// Prefer the least recently authorized provider among equally capable routes.
// With no reliable history or equal counts, retain the worker's rotated order.
// Local activity is not a provider quota or a new admission proof.
const WORK_AFFINITY=Object.freeze({
 'groq/openai/gpt-oss-20b':{code:3,review:2,research:2,creative:2,plan:3},
 'groq/openai/gpt-oss-120b':{code:3,review:3,research:3,creative:3,plan:3},
 [GEMINI_ROUTE]:{code:2,review:3,research:3,creative:2,plan:3},
 [CF_ROUTE]:{code:3,review:3,research:2,creative:2,plan:2},
 'cloudflare-ai/@cf/google/gemma-4-26b-a4b-it':{code:0,review:3,research:3,creative:3,plan:3},
 'cloudflare-ai/@cf/qwen/qwen2.5-coder-32b-instruct':{code:3,review:2,research:1,creative:1,plan:1},
 'cloudflare-ai/@cf/meta/llama-3.3-70b-instruct-fp8-fast':{code:1,review:2,research:2,creative:2,plan:2},
 'cloudflare-ai/@cf/mistralai/mistral-small-3.1-24b-instruct':{code:2,review:2,research:2,creative:3,plan:3},
 'cloudflare-ai/@cf/openai/gpt-oss-20b':{code:3,review:2,research:2,creative:2,plan:3},
 'cloudflare-ai/@cf/openai/gpt-oss-120b':{code:3,review:3,research:3,creative:3,plan:3},
 'cloudflare-ai/@cf/ibm-granite/granite-4.0-h-micro':{code:0,review:1,research:1,creative:1,plan:2},
 'cloudflare-ai/@cf/meta/llama-4-scout-17b-16e-instruct':{code:1,review:2,research:2,creative:3,plan:2},
 'cloudflare-ai/@cf/aisingapore/gemma-sea-lion-v4-27b-it':{code:0,review:2,research:2,creative:3,plan:2},
 // Qwen costs substantially more shared Cloudflare output neurons; keep
 // it competitive for specialist work, below economical routine routes.
 'cloudflare-ai/@cf/qwen/qwen3.8-27b':{code:3,review:3,research:1,creative:1,plan:1},

 [BOOTSTRAP_ROUTE]:{code:0,review:2,research:2,creative:3,plan:2},
 [OPENROUTER_GLM_ROUTE]:{code:3,review:3,research:3,creative:2,plan:3},
 'openrouter/prime-intellect/intellect-4:free':{code:3,review:2,research:3,creative:2,plan:3},
 // The already account-bound, exact zero-cost Bazaar route is a legitimate
 // ordinary writing/planning candidate; it is not a benchmarked code or
 // independent-review route. Previously its absent affinity scored zero.
 [BAZAAR_ROUTE]:{code:0,review:0,research:2,creative:3,plan:3},
 [KILO_ROUTE]:{code:0,review:0,research:3,creative:3,plan:3},
 [REQUESTY_ROUTE]:{code:0,review:0,research:3,creative:3,plan:3},
 [CLOD_ROUTE]:{code:0,review:3,research:3,creative:3,plan:3},
 ...Object.fromEntries(ORCA_ROUTES.map(r=>[r,{code:3,review:3,research:0,creative:0,plan:0}])),
 'gemini/gemma-4-26b-a4b-it':{code:0,review:0,research:2,creative:3,plan:3},
 'gemini/gemma-4-31b-it':{code:0,review:0,research:2,creative:3,plan:3},
 'gemini/gemini-3.1-flash-lite':{code:1,review:2,research:3,creative:3,plan:3},
 'gemini/gemini-3.6-flash':{code:3,review:3,research:2,creative:2,plan:2},
 'gemini/gemini-3.8-flash':{code:3,review:3,research:2,creative:2,plan:2},
 'gemini/gemini-helium':{code:3,review:3,research:2,creative:2,plan:2},
 'gemini/gemini-3-flash-preview':{code:2,review:2,research:2,creative:2,plan:2},
 'gemini/gemini-2.5-flash-lite':{code:1,review:1,research:2,creative:2,plan:2}
});
// Relative consumption for comparable routine text, not a quota or price
// attestation. Cloudflare Workers Free has ONE shared 10,000-neuron daily
// allowance. Use the published Dec 23 input+output rates as a workload
// weight; actual per-request token mix varies. Never change admission.
// https://developers.cloudflare.com/workers-ai/platform/pricing/
const CF_ROUTINE_NEURON_WEIGHT=Object.freeze({
 'cloudflare-ai/@cf/zai-org/glm-4.7-flash':5500+36400,
 'cloudflare-ai/@cf/google/gemma-4-26b-a4b-it':9091+27273,
 'cloudflare-ai/@cf/qwen/qwen2.5-coder-32b-instruct':60000+90909,
 'cloudflare-ai/@cf/meta/llama-3.3-70b-instruct-fp8-fast':26668+204805,
 'cloudflare-ai/@cf/mistralai/mistral-small-3.1-24b-instruct':31876+50488,
 'cloudflare-ai/@cf/openai/gpt-oss-20b':18182+27273,
 'cloudflare-ai/@cf/openai/gpt-oss-120b':31818+68182,
 'cloudflare-ai/@cf/ibm-granite/granite-4.0-h-micro':1542+10158,
 'cloudflare-ai/@cf/meta/llama-4-scout-17b-16e-instruct':24545+77273,
 'cloudflare-ai/@cf/aisingapore/gemma-sea-lion-v4-27b-it':31876+50488,
 'cloudflare-ai/@cf/qwen/qwen3.8-27b':40909+290909
});
// Capacity preference, not admission or a quota guarantee. The owner's
// observed active Free project showed substantially more daily allowance
// for Gemma than Flash-Lite, and far less for the specialist Flash routes.
// Conservative relative scores keep some ordinary work on capable siblings.
// Only the bound free project, small ordinary prompts, and equal task fit
// qualify. Large contexts need the higher input-throughput specialist.
const GEMINI_ROUTINE_HEADROOM=Object.freeze({
 'gemini/gemma-4-26b-a4b-it':16,'gemini/gemma-4-31b-it':16,
 'gemini/gemini-3.5-flash-lite':4,'gemini/gemini-3.1-flash-lite':4,
 'gemini/gemini-3.6-flash':1,'gemini/gemini-3.8-flash':1,
 'gemini/gemini-helium':1,'gemini/gemini-3-flash-preview':1,
 'gemini/gemini-2.5-flash-lite':1
});
function geminiRoutineHeadroom(route,job){
 return route.provider==='gemini'&&TOKEN.test(route.project_sha256||'')&&typeof job?.prompt==='string'&&
   new TextEncoder().encode(job.prompt).length<=12000?GEMINI_ROUTINE_HEADROOM[route.route]??null:null;
}
// Capability is a dispatch prerequisite, not a ranking score. An exact
// verified but unrated text route is eligible only for routine text.
function hostedTaskKind(job){
 return job?.employee==='Walter'&&job?.id?.startsWith('wr-')?'review':
  job?.kind==='code_review'||job?.employee==='Mike'?'code':
  ['Jane','Jesse','Gale','Saul'].includes(job?.employee)?'creative':
  job?.kind==='research'?'research':'plan';
}
const routineHostedKind=kind=>['research','creative','plan'].includes(kind);
const hostedFit=(route,kind)=>WORK_AFFINITY[route]?.[kind]??(routineHostedKind(kind)?2:0);
const capabilityTaggedRoutes=routes=>routes.map(r=>({...r,capability_kinds:['code','review','research','creative','plan'].filter(kind=>hostedFit(r.route,kind)>0)}));
export function hostedTaskRouteCapability(job,route){
 return !!job&&typeof route?.route==='string'&&hostedFit(route.route,hostedTaskKind(job))>0;
}
export function chooseHostedTaskRoute(job,routes,priorProvider=null,verifiedReviewRoutes=null,recentInvalidReviewRoutes=null,dispatches=null,recentInvalidTextRoutes=null){
 if(!Array.isArray(routes)||!routes.length)return null;
 routes=routes.filter(r=>hostedTaskRouteCapability(job,r));
 if(!routes.length)return null;
 const reviewer=hostedTaskKind(job)==='review';
 // A real independent reviewer should prefer a different admitted provider
 // when possible; if none is available, retain the only valid free route.
 const independent=reviewer&&priorProvider?routes.filter(r=>r.provider!==priorProvider):[];
 if(WEBSITE_QUALITY_REVIEW_IDS.includes(job?.id)&&(!priorProvider||!independent.length))return null;
 const independentOrAll=independent.length?independent:routes;
 // A recent definitive invalid receipt makes a route a less useful choice
 // for a distinct future review. This is affinity, never a new ban, cooldown
 // or retry; keep every eligible route if no alternative is available.
 const clean=reviewer&&recentInvalidReviewRoutes instanceof Set?independentOrAll.filter(r=>!recentInvalidReviewRoutes.has(r.route)):[];
 const available=clean.length?clean:independentOrAll;
 // Prefer routes which have actually produced a valid independent review
 // (ACCEPT or ESCALATE), not a guessed capability or agreement with Mike.
 // Never remove the last eligible route or sacrifice provider independence.
 const proven=reviewer&&verifiedReviewRoutes instanceof Set?available.filter(r=>verifiedReviewRoutes.has(r.route)):[];
 const kind=hostedTaskKind(job),routine=routineHostedKind(kind);
 const first=proven.length?proven:available;
 const healthy=routine&&recentInvalidTextRoutes instanceof Set?first.filter(r=>!recentInvalidTextRoutes.has(r.route)):[];
 const candidates=healthy.length?healthy:first;
 const affinity=r=>hostedFit(r.route,kind);
 let best=candidates[0],score=affinity(best);
 for(const r of candidates.slice(1)){
  const next=affinity(r);
  const lessLoaded=dispatches instanceof Map&&next>0&&next===score&&
   (dispatches.get(r.provider)??0)<(dispatches.get(best.provider)??0);
  if(next>score||lessLoaded){best=r;score=next;}
 }
 // Routine business writing/research can use a comparable exact free route
 // when the preferred route has already carried materially more work. This
 // only ranks currently admitted, unheld routes; code and independent review
 // retain strict capability and proven-review precedence. Attempt counts are
 // not quota and do not override account, route or STOP verification.
 if(!reviewer&&['research','creative','plan'].includes(kind)&&dispatches instanceof Map&&score>=2){
  const preferredCount=dispatches.get(best.provider)??0;
  const comparable=candidates.filter(r=>r!==best&&affinity(r)>=Math.max(2,score-1)&&preferredCount-(dispatches.get(r.provider)??0)>=4);
  for(const r of comparable){const count=dispatches.get(r.provider)??0,bestCount=dispatches.get(best.provider)??0;
   if(count<bestCount||count===bestCount&&affinity(r)>affinity(best))best=r;
  }
 }
 // Keep provider-level balancing and task fit intact. Within the selected
 // provider, equal-fit routine models use their own exact attempt counts.
 // An otherwise eligible model must not starve behind its sibling's
 // position in the policy/catalog. This is not independent quota capacity.
 if(!reviewer&&dispatches instanceof Map){
  const fit=affinity(best);
  for(const r of candidates){
   if(r.provider!==best.provider||affinity(r)!==fit)continue;
   const a=dispatches.get(r.route)??0,b=dispatches.get(best.route)??0;
   const wa=routine?CF_ROUTINE_NEURON_WEIGHT[r.route]:null,wb=routine?CF_ROUTINE_NEURON_WEIGHT[best.route]:null;
   // Project the next attempt's relative capacity cost. More economical
   // equal-fit siblings get more real work, but costly siblings remain
   // eligible; a sole healthy route, independent review and code are intact.
   const ga=routine?geminiRoutineHeadroom(r,job):null,gb=routine?geminiRoutineHeadroom(best,job):null;
   if(wa&&wb?(a+1)*wa<(b+1)*wb:ga&&gb&&r.project_sha256===best.project_sha256?(a+1)*gb<(b+1)*ga:a<b)best=r;
  }
 }
 return best;
}
// Private read-only history of exact review receipts. Both canonical
// verdicts count equally; malformed or missing metering never qualify.
export async function verifiedReviewRouteEvidence(db,now){
 const proven=new Set(),recentInvalid=new Set();
 try{
  const rows=(await db.prepare(`SELECT u.requested_model,u.provider,u.actual_model,j.output,j.output_sha256,j.error_code
   FROM hud_hosted_workforce_usage u JOIN hud_cloud_workforce_jobs j ON j.id=u.job_id
    AND j.output_sha256=u.output_sha256 AND j.actual_model=u.actual_model
   WHERE j.employee='Walter' AND j.id LIKE 'wr-%' AND j.state='needs_review'
    AND j.error_code IN ('walter_accepted','walter_escalated') AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
    AND u.requested_model=u.provider||'/'||u.actual_model
    AND j.finished_at BETWEEN ? AND ? AND u.recorded_at=j.finished_at
    AND length(j.output)<=1200 AND length(j.output_sha256)=64
   ORDER BY j.finished_at DESC LIMIT 24`).bind(now-30*DAY,now).all()).results||[];
  for(const r of rows){
   if(!PROVIDERS.has(r.provider)||!MODEL.test(r.requested_model||'')||r.requested_model!==r.provider+'/'+r.actual_model||
      !TOKEN.test(r.output_sha256||'')||typeof r.output!=='string'||await hash(r.output)!==r.output_sha256)continue;
   const format=walterReviewFormat(r.output);
   if((['exact_accept','accept_normalizable'].includes(format)&&r.error_code==='walter_accepted')||
      (format==='explicit_escalation'&&r.error_code==='walter_escalated'))proven.add(r.requested_model);
  }
  const failures=(await db.prepare(`SELECT DISTINCT c.route,c.provider,c.actual_model FROM hud_hosted_workforce_claims c
   JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id
   WHERE j.employee='Walter' AND j.id LIKE 'wr-%' AND j.state='failed' AND j.error_code='invalid_receipt'
    AND c.authorized_at IS NOT NULL AND c.authorized_at<=j.finished_at AND j.finished_at BETWEEN ? AND ?
    AND j.output IS NULL AND j.output_sha256 IS NULL
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id)
   LIMIT 24`).bind(now-3600000,now).all()).results||[];
  for(const r of failures)if(PROVIDERS.has(r.provider)&&MODEL.test(r.route||'')&&r.route===r.provider+'/'+r.actual_model)recentInvalid.add(r.route);
 }catch{/* Historical preference must never block a currently eligible route. */}
 return {proven,recentInvalid};
}
// Current authorized leases, prior immediately rotated attempts, and bounded
// delayed requeues occupy disjoint ledger rows. A current terminal 429 is
// counted by its lease only. An immediate rotation retains its rejection
// time (the original authorization time is no longer available).
export async function hostedProviderDispatches(db,now,includeRoutes=false){
 try{
  // One bounded query supplies both provider totals and (when needed)
  // exact-model activity. The status projection retains provider-only keys.
  const rows=(await db.prepare(`SELECT provider${includeRoutes?',route':''},COUNT(*) AS count FROM (
    SELECT provider,route FROM hud_hosted_workforce_claims WHERE authorized_at BETWEEN ? AND ?
    UNION ALL SELECT provider,route FROM hud_hosted_workforce_rejections WHERE rerouted=1 AND rejected_at BETWEEN ? AND ?
    UNION ALL SELECT provider,route FROM hud_hosted_retry_history WHERE authorized_at BETWEEN ? AND ?
   ) GROUP BY provider${includeRoutes?',route':''}`).bind(now-DAY,now,now-DAY,now,now-DAY,now).all()).results;
  if(!Array.isArray(rows)||rows.length>(includeRoutes?100:PROVIDERS.size)||rows.some(r=>!PROVIDERS.has(r.provider)||!n(r.count)||r.count<1||
   includeRoutes&&(!MODEL.test(r.route||'')||!r.route.startsWith(r.provider+'/'))))return null;
  const counts=new Map();
  for(const r of rows){
   const total=(counts.get(r.provider)??0)+r.count;
   if(!Number.isSafeInteger(total))return null;
   counts.set(r.provider,total);
   if(includeRoutes)counts.set(r.route,r.count);
  }
  return counts;
 }catch{return null;}
}
// Repeated definitive malformed source proposals are implementation failures,
// not provider/transport failures. Only exact current bound account/model
// receipts can defer an author, and only while another exact code-capable
// account has demonstrated a protected, independently reviewed deployment.
// No new job, hold, probe, replay, provider ban or change to review/routine work.
export async function preferVerifiedSourceAuthorAfterRepeatedInvalid(db,routes,now){
 if(!Array.isArray(routes)||routes.length<2||!Number.isSafeInteger(now)||now<1)return routes;
 const current=routes.filter(r=>r&&hostedFit(r.route,'code')>0&&PROVIDERS.has(r.provider)&&
  MODEL.test(r.route||'')&&r.route.startsWith(r.provider+'/')&&typeof r.actual_model==='string'&&
  r.actual_model.length>0&&r.actual_model.length<=180&&CONNECTION.test(r.connection_id||''));
 if(current.length<2||current.length>100)return routes;
 try{
  const {results=[]}=await db.prepare(`WITH current AS (
   SELECT json_extract(value,'$.route') AS route,json_extract(value,'$.provider') AS provider,
    json_extract(value,'$.actual_model') AS model,json_extract(value,'$.connection_id') AS connection_id FROM json_each(?)
  ), receipt AS (
   SELECT j.id,c.route,c.provider,c.actual_model,c.connection_id,u.output_sha256,u.recorded_at,z.path,z.base_commit,z.blob_sha AS original_blob
   FROM current k JOIN hud_hosted_workforce_claims c ON c.route=k.route AND c.provider=k.provider AND c.actual_model=k.model AND c.connection_id=k.connection_id
   JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id AND j.kind='code_review' AND j.state='needs_review' AND j.employee IN ('Mike','Jane','Saul','Gus','Hank','Gale','Jesse')
   JOIN hud_github_patch_task_sources z ON z.job_id=j.id AND z.base_commit=j.source_commit AND length(z.base_commit)=40 AND z.base_commit NOT GLOB '*[^a-f0-9]*'
    AND length(z.blob_sha)=40 AND z.blob_sha NOT GLOB '*[^a-f0-9]*' AND length(z.snippet_sha256)=64 AND z.snippet_sha256 NOT GLOB '*[^a-f0-9]*'
    AND length(z.path) BETWEEN 1 AND 180 AND length(z.snippet)>0 AND z.start_line>=1 AND z.end_line>=z.start_line AND z.authorized_at BETWEEN 1 AND j.started_at
   JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.provider=c.provider AND u.requested_model=c.route AND u.actual_model=c.actual_model
    AND u.actual_model=j.actual_model AND u.output_sha256=j.output_sha256 AND u.recorded_at=j.finished_at
    AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND length(u.request_id)>0
   WHERE j.id LIKE 'gc-patch-src-%' AND length(j.id)=53 AND substr(j.id,14) NOT GLOB '*[^a-f0-9]*'
    AND j.created_at BETWEEN 1 AND j.started_at AND c.authorized_at BETWEEN j.started_at AND u.recorded_at AND u.recorded_at BETWEEN ? AND ?
  ), deployed AS (
   SELECT t.route,t.provider,t.actual_model,t.connection_id,MAX(t.recorded_at) AS last_verified_author_at
   FROM receipt t JOIN hud_github_patch_jobs p ON p.job_id=t.id AND p.output_sha256=t.output_sha256 AND p.state='opened'
    AND p.path=t.path AND p.base_commit=t.base_commit AND p.authorized_at>=t.recorded_at
    AND p.started_at>=p.authorized_at AND p.finished_at>=p.started_at AND p.pr_number>0
    AND length(p.commit_sha)=40 AND p.commit_sha NOT GLOB '*[^a-f0-9]*'
   JOIN hud_github_native_releases f ON f.job_id=p.job_id AND f.head_sha=p.commit_sha AND f.pr_number=p.pr_number AND f.state='merged'
    AND f.started_at>=p.finished_at AND f.finished_at>=f.started_at AND f.deployed_at BETWEEN f.finished_at AND ? AND f.deployment_run_id>0
    AND length(f.merge_sha)=40 AND f.merge_sha NOT GLOB '*[^a-f0-9]*'
   JOIN hud_github_patch_applied_sources a ON a.job_id=t.id AND a.output_sha256=t.output_sha256 AND a.commit_sha=f.merge_sha
    AND a.blob_sha<>t.original_blob AND length(a.blob_sha)=40 AND a.blob_sha NOT GLOB '*[^a-f0-9]*'
    AND a.observed_at BETWEEN p.finished_at AND ? AND a.observed_at<=f.deployed_at
   -- Exact independently disproved studio #1727 publication was erroneously
   -- accepted and deployed before the corrective gate. It is not positive
   -- evidence; this one immutable identity is excluded, not the model/account.
   WHERE NOT (f.pr_number=1727 AND f.head_sha='01998bd653c0cb61f7669ffc666fb8d83403125c' AND f.merge_sha='caa49199f50ac45e3dadac47e979924ca8d07d71')
    AND NOT EXISTS(SELECT 1 FROM hud_direct_source_attempt_outcomes o WHERE o.job_id=t.id)
    AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs w
      JOIN hud_hosted_workforce_usage v ON v.job_id=w.id AND v.output_sha256=w.output_sha256 AND v.actual_model=w.actual_model AND v.recorded_at=w.finished_at
       AND v.provider<>t.provider AND v.cost_usd=0 AND v.tokens_input>0 AND v.tokens_output>0 AND length(v.request_id)>0
      JOIN hud_hosted_workforce_claims q ON q.job_id=w.id AND q.provider=v.provider AND q.route=v.requested_model AND q.actual_model=v.actual_model AND q.authorized_at BETWEEN w.started_at AND v.recorded_at
      WHERE w.created_at BETWEEN t.recorded_at AND w.started_at AND w.started_at<=v.recorded_at AND w.id='wr-'||t.id AND w.employee='Walter' AND w.task_id=t.id AND w.revision=t.output_sha256 AND w.state='needs_review' AND w.error_code='walter_accepted' AND v.recorded_at BETWEEN t.recorded_at AND p.authorized_at)
   GROUP BY t.route,t.provider,t.actual_model,t.connection_id
  ), invalid AS (
   SELECT t.route,t.provider,t.actual_model,t.connection_id,COUNT(DISTINCT o.request_id) AS failures
   FROM receipt t JOIN hud_direct_source_attempt_outcomes o ON o.job_id=t.id AND o.output_sha256=t.output_sha256
   JOIN hud_direct_source_requests a ON a.id=o.request_id AND a.target='repository_source_v1'
   LEFT JOIN deployed d ON d.route=t.route AND d.provider=t.provider AND d.actual_model=t.actual_model AND d.connection_id=t.connection_id
   WHERE o.reason='source_proposal_invalid' AND o.observed_at BETWEEN ? AND ? AND o.observed_at>=t.recorded_at
    AND o.observed_at>COALESCE(d.last_verified_author_at,0)
   GROUP BY t.route,t.provider,t.actual_model,t.connection_id HAVING COUNT(DISTINCT o.request_id)>=2
  )
  SELECT k.route,k.provider,k.model AS actual_model,k.connection_id,d.last_verified_author_at,i.failures
  FROM current k LEFT JOIN deployed d ON d.route=k.route AND d.provider=k.provider AND d.actual_model=k.model AND d.connection_id=k.connection_id
  LEFT JOIN invalid i ON i.route=k.route AND i.provider=k.provider AND i.actual_model=k.model AND i.connection_id=k.connection_id`)
   .bind(JSON.stringify(current.map(({route,provider,actual_model,connection_id})=>({route,provider,actual_model,connection_id}))),now-DAY,now,now,now,now-3600000,now).all();
  const exact=(x,r)=>x.route===r.route&&x.provider===r.provider&&x.actual_model===r.actual_model&&x.connection_id===r.connection_id;
  const bad=r=>results.some(x=>exact(x,r)&&Number.isSafeInteger(x.failures)&&x.failures>=2);
  const clean=routes.filter(r=>!bad(r));
  const proven=clean.some(r=>results.some(x=>exact(x,r)&&Number.isSafeInteger(x.last_verified_author_at)&&x.last_verified_author_at>0&&x.last_verified_author_at<=now));
  return proven&&clean.length<routes.length?clean:routes;
 }catch{return routes;}
}
// A rejected patch is evidence about that exact account and model only.
// Break equal code-affinity ties for future jobs, never replay a failed job.
export async function preferPatchRoute(db,routes,now){
 if(routes.length<2||!Number.isSafeInteger(now))return routes;
 const score=r=>WORK_AFFINITY[r.route]?.code??0;
 try{
  const rows=(await db.prepare(`SELECT c.route,c.connection_id,j.state,j.error_code,j.finished_at,COALESCE(o.reason,f.error_code) AS source_outcome
   FROM hud_hosted_workforce_claims c JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id
   LEFT JOIN hud_direct_source_attempt_outcomes o ON o.job_id=j.id AND o.output_sha256=j.output_sha256 AND o.observed_at<=?
   LEFT JOIN hud_github_patch_jobs p ON p.job_id=j.id AND p.output_sha256=j.output_sha256
   LEFT JOIN hud_github_native_releases f ON f.job_id=j.id AND f.head_sha=p.commit_sha AND f.pr_number=p.pr_number
    AND f.state='failed' AND f.error_code='source_pr_protected_ci_failed' AND f.finished_at<=?
   WHERE j.employee IN ('Mike','Jane','Saul','Gus','Hank','Gale','Jesse') AND j.id LIKE 'gc-patch-src-%'
    AND c.authorized_at>0 AND c.authorized_at<=j.finished_at AND j.finished_at BETWEEN ? AND ?
    AND (j.state='needs_review' OR (j.state='failed' AND (j.error_code='invalid_receipt' OR j.error_code='walter_closed_unknown_result' AND EXISTS(SELECT 1 FROM hud_hosted_uncertain_closures q WHERE q.job_id=j.id AND q.original_state='uncertain' AND q.original_error_code='chat_upstream_unavailable' AND q.original_finished_at=j.finished_at AND q.original_authorized_at=c.authorized_at AND q.closed_at<=?))
     AND j.output IS NULL AND j.output_sha256 IS NULL
     AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id)))
   ORDER BY j.finished_at DESC,j.id DESC LIMIT 48`).bind(now,now,now-3600000,now,now).all()).results;
  // A closed unknown timeout is not a charged or failed inference receipt.
  // Prefer a different admitted account/model for a distinct new change,
  // for 15 minutes only, and never remove the last usable free route.
  const fresh=routes.filter(r=>{const last=rows.find(x=>x.route===r.route&&x.connection_id===r.connection_id);return !(last?.error_code==='walter_closed_unknown_result'&&last.finished_at>=now-900000);});
  if(fresh.length&&fresh.length<routes.length)routes=fresh;
  routes=await preferVerifiedSourceAuthorAfterRepeatedInvalid(db,routes,now);
  const learning=await readSourceEditLearning(db,now);
  routes=preferSourceEditLearnedRoutes(routes,learning);
  if(routes.length<2)return routes;
  const best=Math.max(...routes.map(score)),peers=routes.filter(r=>score(r)===best);
  if(!best||peers.length<2)return routes;
  const clean=peers.filter(r=>{const last=rows.find(x=>x.route===r.route&&x.connection_id===r.connection_id);return !['source_proposal_invalid','source_review_preflight_failed','independent_review_escalated','source_pr_protected_ci_failed'].includes(last?.source_outcome)&&(last?.state!=='failed'||last.error_code!=='invalid_receipt');});
  const preferred=clean.length&&clean.length<peers.length?clean:peers;
  // For specialized source changes, prioritize actual zero-cost completed
  // source proposals independently accepted or whose exact changes reached main.
  // Catalog affinity and historical dispatch load alone can otherwise favor
  // a model that has never successfully produced a source change.
  // An unreviewed text receipt is not a successful change. Credit an
  // exact applied source or an independently accepted, positive $0 review.
  const useful=`bad.job_id IS NULL AND failed.job_id IS NULL AND (a.job_id IS NOT NULL OR EXISTS(
    SELECT 1 FROM hud_cloud_workforce_jobs w
    JOIN hud_hosted_workforce_usage v ON v.job_id=w.id AND v.output_sha256=w.output_sha256
     AND v.actual_model=w.actual_model AND v.recorded_at=w.finished_at AND v.provider<>u.provider
     AND v.cost_usd=0 AND v.tokens_input>0 AND v.tokens_output>0
    JOIN hud_hosted_workforce_claims q ON q.job_id=w.id AND q.provider=v.provider AND q.route=v.requested_model
     AND q.actual_model=v.actual_model AND q.authorized_at BETWEEN 1 AND v.recorded_at
    WHERE w.id='wr-'||j.id AND w.employee='Walter' AND w.task_id=j.id AND w.revision=j.output_sha256
     AND w.state='needs_review' AND w.error_code='walter_accepted' AND v.recorded_at<=?))`;
  const evidence=(await db.prepare(`SELECT c.route,c.connection_id,
    COUNT(CASE WHEN ${useful} THEN 1 END) AS valid_results,
    COUNT(CASE WHEN bad.job_id IS NULL AND failed.job_id IS NULL THEN a.job_id END) AS applied_results,
    COUNT(CASE WHEN bad.job_id IS NOT NULL OR failed.job_id IS NOT NULL THEN 1 END) AS invalid_results,
    AVG(CASE WHEN ${useful} THEN j.finished_at-c.authorized_at END) AS avg_ms
    FROM hud_hosted_workforce_claims c JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id
    JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.provider=c.provider AND u.requested_model=c.route
     AND u.actual_model=c.actual_model AND u.actual_model=j.actual_model
     AND u.output_sha256=j.output_sha256 AND u.recorded_at=j.finished_at AND u.cost_usd=0
     AND u.tokens_input>0 AND u.tokens_output>0
    LEFT JOIN hud_github_patch_applied_sources a ON a.job_id=j.id AND a.output_sha256=j.output_sha256 AND a.observed_at<=?
    LEFT JOIN hud_direct_source_attempt_outcomes bad ON bad.job_id=j.id AND bad.output_sha256=j.output_sha256
      AND bad.reason IN ('source_proposal_invalid','source_review_preflight_failed','independent_review_escalated') AND bad.observed_at<=?
    LEFT JOIN hud_github_patch_jobs p ON p.job_id=j.id AND p.output_sha256=j.output_sha256
    LEFT JOIN hud_github_native_releases failed ON failed.job_id=j.id AND failed.head_sha=p.commit_sha AND failed.pr_number=p.pr_number
      AND failed.state='failed' AND failed.error_code='source_pr_protected_ci_failed' AND failed.finished_at<=?
    WHERE j.id LIKE 'gc-patch-src-%' AND j.state='needs_review' AND c.authorized_at>0
      AND j.finished_at>=c.authorized_at AND j.finished_at BETWEEN ? AND ?
    GROUP BY c.route,c.connection_id`).bind(now,now,now,now,now,now-DAY,now).all()).results;
  const proven=preferred.map(r=>({r,e:evidence.find(x=>x.route===r.route&&x.connection_id===r.connection_id)})).filter(x=>x.e?.valid_results>0&&Number.isFinite(x.e.avg_ms)&&x.e.avg_ms>=0);
  if(proven.length){
   const applied=proven.filter(x=>x.e.applied_results>0);
   // Fast replies are not useful if the exact source proposal repeatedly
   // fails validation. Count only immutable rejected receipts and actually
   // applied results; unreviewed proposals and unknown timeouts do not vote.
   // For equal-fit applied peers, prefer a route without repeated majority
   // rejection during this rolling day. Never exclude the sole option.
   const repeatedRejection=x=>x.e.invalid_results>=2&&
    x.e.invalid_results+x.e.applied_results>=3&&x.e.invalid_results>=x.e.applied_results;
   const reliable=applied.filter(x=>!repeatedRejection(x));
   const pool=reliable.length?reliable:applied.length?applied:proven;
   // Keep comparably fast proven routes, permitting the existing load
   // balancer to rotate them. Do not impose an inference or daily budget.
   const fastest=Math.min(...pool.map(x=>x.e.avg_ms));
   const speedy=pool.filter(x=>x.e.avg_ms<=Math.max(fastest*3,fastest+5000)).map(x=>x.r);
   return preferSourceEditLearnedRoutes(speedy,learning);
  }
  const fallback=clean.length&&clean.length<peers.length?clean:routes;
  return preferSourceEditLearnedRoutes(fallback,learning);
 }catch{return routes;}
}
// A selectable route can still reject receipt metering. Do not repeatedly
// choose it for distinct ordinary jobs while an equivalent admitted route
// is available. Repeated definitive failures across a rolling day are also
// lower priority until a newer exact positive receipt; never remove a route.
export async function recentInvalidTextReceiptRoutes(db,now){
 try{
  const rows=(await db.prepare(`SELECT route,failed,finished_at FROM (
   SELECT c.route AS route,CASE WHEN j.state='failed' AND j.error_code='chat_rate_limited' THEN 2 WHEN j.state='failed' THEN 1 ELSE 0 END AS failed,j.finished_at
   FROM hud_cloud_workforce_jobs j JOIN hud_hosted_workforce_claims c ON c.job_id=j.id
   WHERE j.started_at BETWEEN ? AND ? AND j.finished_at BETWEEN ? AND ?
    AND j.kind IN ('research','plan','checklist') AND j.employee<>'Mike' AND j.id NOT LIKE 'wr-%' AND j.id NOT LIKE 'gc-native-%' AND j.id NOT LIKE 'gc-patch-src-%' AND j.id<>'gc-agent-code-tool-v1'
    AND c.authorized_at>0 AND c.authorized_at<=j.finished_at
    AND ((j.state='failed' AND j.output_sha256 IS NULL AND (j.error_code='invalid_receipt' OR (j.error_code='chat_rate_limited'
      AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_rejections r JOIN hud_hosted_rate_limit_evidence e ON e.job_id=r.job_id AND e.rejected_at=r.rejected_at
       WHERE r.job_id=j.id AND r.route=c.route AND r.rejected_at BETWEEN j.started_at AND j.finished_at))))
      OR (j.state='needs_review' AND EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u
       WHERE u.job_id=j.id AND u.requested_model=c.route AND u.provider=c.provider AND u.actual_model=c.actual_model AND u.actual_model=j.actual_model
       AND length(u.request_id)>0 AND u.output_sha256=j.output_sha256 AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0)))
   UNION ALL SELECT model AS route,CASE WHEN state='failed' THEN 1 ELSE 0 END AS failed,finished_at
   FROM hud_hosted_chat_jobs WHERE started_at BETWEEN ? AND ? AND finished_at BETWEEN ? AND ?
    AND authorized_at>0 AND authorized_at<=finished_at AND model=provider||'/'||actual_model
    AND ((state='failed' AND error='invalid_receipt' AND output_sha256 IS NULL)
      OR (state='complete' AND cost_usd=0 AND tokens_input>0 AND tokens_output>0 AND length(output_sha256)=64))
   UNION ALL SELECT r.route,2 AS failed,r.rejected_at AS finished_at
   FROM hud_hosted_workforce_rejections r JOIN hud_cloud_workforce_jobs j ON j.id=r.job_id
   WHERE r.rejected_at BETWEEN ? AND ? AND j.kind IN ('research','plan','checklist') AND j.employee<>'Mike'
    AND j.id NOT LIKE 'wr-%' AND j.id NOT LIKE 'gc-native-%' AND j.id NOT LIKE 'gc-patch-src-%' AND j.id<>'gc-agent-code-tool-v1'
    AND EXISTS(SELECT 1 FROM hud_hosted_rate_limit_evidence e WHERE e.job_id=r.job_id AND e.rejected_at=r.rejected_at)
   ) ORDER BY finished_at DESC,failed DESC LIMIT 512`).bind(now-DAY,now,now-DAY,now,now-DAY,now,now-DAY,now,now-DAY,now).all()).results;
  if(!Array.isArray(rows))return null;
  const laterSuccess=new Set(),failures=new Map(),invalid=new Set();
  for(const r of rows){
   if(!MODEL.test(r?.route||'')||!PROVIDERS.has(r.route.split('/')[0])||![0,1,2].includes(r.failed)||laterSuccess.has(r.route)||!n(r.finished_at))continue;
   if(r.failed===0){laterSuccess.add(r.route);continue;}
   const count=(failures.get(r.route)||0)+1;failures.set(r.route,count);
   if(count>=2||r.failed!==0&&r.finished_at>=now-3600000)invalid.add(r.route);
  }
  return invalid;
 }catch{return null;}
}
// Workforce-wide invalid receipts are a routing signal only. A route that
// recently failed most of its authorized calls is skipped when another
// admitted free route remains. Receipt validation itself is unchanged.
export async function highInvalidReceiptRoutes(db,now){
 try{
  const rows=(await db.prepare(`SELECT c.route AS route,COUNT(*) AS claims,
    SUM(CASE WHEN j.state='failed' AND j.error_code='invalid_receipt' THEN 1 ELSE 0 END) AS invalids
   FROM hud_hosted_workforce_claims c JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id
   WHERE c.authorized_at BETWEEN ? AND ? AND j.finished_at BETWEEN ? AND ?
    AND c.authorized_at<=j.finished_at
   GROUP BY c.route`).bind(now-DAY,now,now-DAY,now).all()).results;
  if(!Array.isArray(rows))return null;
  const bad=new Set();
  for(const r of rows){
   if(!MODEL.test(r?.route||'')||!PROVIDERS.has(r.route.split('/')[0])||!n(r.claims)||r.claims<6||!n(r.invalids))continue;
   if(r.invalids>=4&&r.invalids*2>=r.claims)bad.add(r.route);
  }
  return bad;
 }catch{return null;}
}
// A static HTML/SVG route should earn its preference from actual file
// outcomes, not merely an enabled catalog. Keep the existing Cloudflare
// default, but choose the other independently admitted exact route when the
// default's latest comparable receipt, final sandbox correction, or exact
// independently reviewed deliverable failed, or an authorized transport
// timeout was durably quarantined without a receipt. A valid file can still need
// revision; a verified Walter decision is evidence, not an extra model call.
// Keep the last comparable outcome for one rolling day; a newer exact
// file restores preference, and the last eligible route is never excluded.
// No replay, cooldown, hard ban, provider activation or inference here.
export async function preferStaticNativePythonRoute(db,job,routes,now){
 let eligible=routes.filter(r=>nativePythonRouteAllowed(job,r)).sort((a,b)=>Number(b.route===CF_ROUTE)-Number(a.route===CF_ROUTE));
 // That one approved correction has a new strict structured-output path
 // on exact GPT-OSS models. Prefer it only when already admitted and unheld;
 // no re-enablement, new credential, or second inference attempt.
 if(job?.id===STRUCTURED_CAMPAIGN_REPAIR_ID&&isCampaignNativePythonJob(job)){
  const structured=eligible.find(r=>r.provider==='groq'&&r.route==='groq/openai/gpt-oss-120b'&&r.actual_model==='openai/gpt-oss-120b')||eligible.find(r=>r.provider==='groq'&&r.route==='groq/openai/gpt-oss-20b'&&r.actual_model==='openai/gpt-oss-20b');
  if(structured)return structured;
 }
 // The static path returns before the shared job-route selector. Apply
 // the same bounded exact-account transport recovery here. A source-format
 // invalid receipt alone is not evidence against a different artifact.
 eligible=await preferRecentlyResponsiveRoutes(db,eligible,now);
 eligible=await preferRecentlyRateResponsiveRoutes(db,eligible,now);
 eligible=await preferRecentlyDefinitiveResponsiveRoutes(db,eligible,now,{transportOnly:true});
 if(eligible.length<2||!Number.isSafeInteger(now))return eligible[0]??null;
 const kind=parseNativePythonPrompt(job.prompt)?.artifact_type;if(!['html','svg'].includes(kind))return eligible[0];
 try{
  const {results=[]}=await db.prepare(`SELECT c.route,c.provider,c.actual_model,c.connection_id,COALESCE(x.finished_at,j.finished_at) at,
   CASE WHEN u.job_id IS NOT NULL AND x.state IN ('complete','failed') THEN 1 ELSE 0 END definitive_file,
   CASE WHEN j.state='failed' OR x.state='failed' OR (x.state='complete' AND EXISTS(
    SELECT 1 FROM hud_supervisor_reviews sr JOIN hud_cloud_workforce_jobs qa ON qa.id=sr.reviewer_id
    WHERE sr.parent_job_id=j.id AND sr.parent_output_sha256=j.output_sha256 AND sr.artifact_sha256=x.artifact_sha256
    AND sr.parent_provider=c.provider AND sr.project_id=n.project_id AND sr.project_revision=n.project_revision
    AND sr.series_approved_at=n.series_approved_at AND sr.queued_at>=x.finished_at AND qa.finished_at BETWEEN sr.queued_at AND ?
    AND ${supervisorReviewProofSql('sr')} AND ${supervisorRequiresCorrectionSql('sr','qa')})) THEN 1 ELSE 0 END failed,
   CASE WHEN c.provider='gemini' AND x.state='complete' AND EXISTS(
    SELECT 1 FROM hud_supervisor_reviews sr JOIN hud_cloud_workforce_jobs qa ON qa.id=sr.reviewer_id AND qa.error_code='walter_accepted'
    WHERE sr.parent_job_id=j.id AND sr.parent_output_sha256=j.output_sha256 AND sr.artifact_sha256=x.artifact_sha256
    AND sr.parent_provider=c.provider AND sr.project_id=n.project_id AND sr.project_revision=n.project_revision
    AND sr.series_approved_at=n.series_approved_at AND sr.queued_at>=x.finished_at AND qa.finished_at BETWEEN sr.queued_at AND ?
    AND ${supervisorReviewProofSql('sr')} AND NOT ${supervisorRequiresCorrectionSql('sr','qa')}) THEN 1 ELSE 0 END accepted
   FROM hud_native_python_requests n JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id AND ${nativeStaticJobSql('j')}
   JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.authorized_at>0 AND c.authorized_at<=j.finished_at
   LEFT JOIN hud_native_python_effective_attempts x ON x.id=n.id
   LEFT JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at AND u.requested_model=c.route AND u.provider=c.provider AND u.actual_model=c.actual_model AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
   WHERE n.artifact_type=? AND COALESCE(x.finished_at,j.finished_at) BETWEEN ? AND ?
   AND ((j.state='failed' AND (j.error_code='invalid_receipt' OR (j.error_code='walter_closed_unknown_result' AND j.actual_model IS NULL AND EXISTS(SELECT 1 FROM hud_hosted_uncertain_closures q WHERE q.job_id=j.id AND q.original_state='uncertain' AND q.original_error_code='chat_upstream_unavailable' AND q.original_finished_at=j.finished_at AND q.original_authorized_at=c.authorized_at AND q.closed_at BETWEEN j.finished_at AND ?))) AND j.output IS NULL AND j.output_sha256 IS NULL AND x.id IS NULL AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage existing WHERE existing.job_id=j.id))
    OR (j.state='needs_review' AND u.job_id IS NOT NULL AND (x.state='complete' OR x.state='failed' AND x.corrected IN (1,2) AND x.error_code IN ('sandbox_artifact_invalid','sandbox_source_rejected','sandbox_process_failed','sandbox_output_cap'))))
   ORDER BY at DESC,failed DESC LIMIT 96`).bind(now,now,kind,now-DAY,now,now).all();
  const recent=r=>results.find(x=>x.route===r.route&&x.provider===r.provider&&x.actual_model===r.actual_model&&x.connection_id===r.connection_id);
  const healthyRoutes=eligible.filter(r=>recent(r)?.failed!==1),healthy=healthyRoutes[0];
  // A new SVG claim should not immediately return to a model whose recent
  // valid file followed repeated terminal artifact/quality failures. Compare
  // only exact positive $0 file outcomes from the same model/account/kind;
  // pending, unknown transport and invalid unmetered calls do not vote.
  // If another currently eligible healthy peer has repeatedly delivered
  // suitable files, prefer it for this distinct SVG job. Never ban the
  // last route or promote a route outside existing admission.
  if(kind==='svg'){
   const stats=r=>{
    const rows=results.filter(x=>x.definitive_file===1&&x.route===r.route&&x.provider===r.provider&&x.actual_model===r.actual_model&&x.connection_id===r.connection_id);
    const bad=rows.filter(x=>x.failed===1).length;
    return {bad,good:rows.length-bad,total:rows.length};
   };
   const unreliable=r=>{const x=stats(r);return x.bad>=3&&x.bad*3>=x.total;};
   const reliable=healthyRoutes.filter(r=>{const x=stats(r);return x.good>=4&&x.bad*5<=x.total;});
   if(eligible.some(unreliable)&&reliable.length){
    const counts=await hostedProviderDispatches(db,now,true);
    return counts instanceof Map?reliable.reduce((best,r)=>(counts.get(r.provider)??0)<(counts.get(best.provider)??0)?r:best):reliable[0];
   }
  }
  // The direct high-headroom Gemma routes have produced independently
  // accepted HTML, not merely catalog listings. Favor exact comparable
  // successful models for SMALL new HTML briefs when rolling activity
  // warrants it, while preserving current account proof, recent failures,
  // campaign scope, stronger structured corrections and the sole route.
  const spacious=kind==='html'?healthyRoutes.filter(r=>['gemini/gemma-4-26b-a4b-it','gemini/gemma-4-31b-it'].includes(r.route)&&r.route==='gemini/'+r.actual_model&&geminiRoutineHeadroom(r,job)===16&&recent(r)?.accepted===1):[];
  if(healthy&&(spacious.length||isCampaignNativePythonJob(job))&&healthyRoutes.length>1){
   const counts=await hostedProviderDispatches(db,now,true);
   if(counts instanceof Map){
    let best=isCampaignNativePythonJob(job)?healthyRoutes.reduce((best,r)=>((counts.get(r.provider)??0)<(counts.get(best.provider)??0)||(counts.get(r.provider)??0)===(counts.get(best.provider)??0)&&(counts.get(r.route)??0)<(counts.get(best.route)??0))?r:best):healthy;
    const pressure=r=>spacious.includes(r)?((counts.get(r.route)??0)+1)/16:(counts.get(r.provider)??0)+1;
    for(const r of spacious)if(pressure(r)<pressure(best))best=r;
    return best;
   }
  }
  if(healthy)return healthy;
  // Every admitted route has a comparable recent failure. Prefer the least
  // recently failed one for NEW work rather than repeatedly selecting the
  // same default. An unknown or newer successful exact route wins above.
  return eligible.reduce((older,r)=>recent(r).at<recent(older).at?r:older);
 }catch{return eligible[0];}
}
// Keep native repo/tools and all independent review validation unchanged.
// A lightly used exact Groq sibling can earn a *real* public campaign
// review from its own previously accepted campaign file, rather than
// spending nearly all of the separate model allowances on GPT-OSS 20B.
export async function preferPublicReviewSibling(db,job,routes,selected,priorProvider,counts,recentInvalid,now){
 if(selected?.route!=='groq/openai/gpt-oss-20b'||selected.provider!=='groq'||!priorProvider||priorProvider==='groq'||
  job?.employee!=='Walter'||!publicCampaignReviewId(job.id)||!(counts instanceof Map)||!n(now))return selected;
 const alternatives=routes.filter(r=>GROQ_EXTRA_ROUTES.includes(r.route)&&r.provider==='groq'&&r.connection_id===selected.connection_id&&
  r.route==='groq/'+r.actual_model&&!(recentInvalid instanceof Set&&recentInvalid.has(r.route))&&
  (counts.get(selected.route)??0)-(counts.get(r.route)??0)>=8).sort((a,b)=>(counts.get(a.route)??0)-(counts.get(b.route)??0));
 if(!alternatives.length)return selected;
 try{
  if(!await db.prepare('SELECT 1 WHERE '+publicCampaignReviewScopeSql('?')).bind(job.id).first())return selected;
  for(const r of alternatives){
   const accepted=await db.prepare(`SELECT 1 FROM hud_hosted_workforce_usage u
    JOIN hud_cloud_workforce_jobs p ON p.id=u.job_id AND p.output_sha256=u.output_sha256 AND p.actual_model=u.actual_model AND p.finished_at=u.recorded_at
    JOIN hud_hosted_workforce_claims c ON c.job_id=p.id AND c.route=u.requested_model AND c.provider=u.provider AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
    JOIN hud_supervisor_reviews sr ON sr.parent_job_id=p.id AND sr.parent_output_sha256=p.output_sha256 AND sr.parent_provider=u.provider
    JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id AND w.error_code='walter_accepted'
    WHERE u.requested_model=? AND u.provider=? AND u.actual_model=? AND c.connection_id=?
     AND u.recorded_at BETWEEN ? AND ? AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
     AND p.state='needs_review' AND p.human_review<>'failed' AND ${publicCampaignReviewScopeSql('sr.reviewer_id')}
     AND ${supervisorReviewProofSql('sr')} AND NOT ${supervisorRequiresCorrectionSql('sr','w')} LIMIT 1`)
    .bind(r.route,r.provider,r.actual_model,r.connection_id,now-DAY,now).first();
   if(accepted)return r;
  }
 }catch{/* Retain the already eligible reviewer if any history is unavailable. */}
 return selected;
}
// Preserve scarce specialist capacity when a high-headroom same-model
// alternative has real evidence. A first direct Gemma review is only for a
// distinct, already-approved public campaign file, with exact direct $0
// output and independent acceptance by the same model through CLōD. A prior
// failed/unknown direct review is not replayed or treated as capability proof.
const publicGemmaRoute=r=>r?.provider==='gemini'&&r.route==='gemini/gemma-4-31b-it'&&r.actual_model==='gemma-4-31b-it'&&TOKEN.test(r.project_sha256||'');
async function publicGemmaReviewProof(db,job,route,priorProvider,now,lease=null){
 if(!publicGemmaRoute(route)||!priorProvider||priorProvider==='gemini'||job?.employee!=='Walter'||!publicCampaignReviewId(job.id)||!n(now))return false;
 try{
  // Do not substitute a Gemma reviewer for a Gemma-authored file even if
  // the two providers are distinct. Existing exact scope/independence gates
  // remain mandatory; this only ranks routes supplied by current admission.
  const scope=await db.prepare(`SELECT 1 FROM hud_supervisor_reviews sr JOIN hud_hosted_workforce_usage u ON u.job_id=sr.parent_job_id AND u.output_sha256=sr.parent_output_sha256 AND u.provider=sr.parent_provider
   WHERE sr.reviewer_id=? AND u.provider=? AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs pending WHERE pending.id=sr.reviewer_id AND ${lease?"pending.state='running' AND EXISTS(SELECT 1 FROM hud_hosted_workforce_claims h WHERE h.job_id=pending.id AND h.lease_digest=? AND h.route=? AND h.connection_id=? AND h.authorized_at IS NULL AND h.expires_at>?)":"pending.state='queued'"}) AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND lower(u.actual_model) NOT LIKE '%gemma%' AND ${publicCampaignReviewScopeSql('sr.reviewer_id')} LIMIT 1`).bind(job.id,priorProvider,...(lease?[lease.lease_digest,route.route,route.connection_id,now]:[])).first();
  if(!scope)return false;
  const direct=await db.prepare(`SELECT 1 FROM hud_hosted_workforce_usage u JOIN hud_cloud_workforce_jobs j ON j.id=u.job_id AND j.output_sha256=u.output_sha256 AND j.actual_model=u.actual_model AND j.finished_at=u.recorded_at
   JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.route=u.requested_model AND c.provider=u.provider AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
   WHERE u.provider='gemini' AND u.requested_model=? AND u.actual_model=? AND c.connection_id=? AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND j.state='needs_review' AND j.employee<>'Walter' AND u.recorded_at BETWEEN ? AND ? LIMIT 1`).bind(route.route,route.actual_model,route.connection_id,now-30*DAY,now).first();
  if(!direct)return false;
  const prior=await db.prepare(`SELECT j.id,CASE WHEN EXISTS(SELECT 1 FROM hud_supervisor_reviews sr WHERE sr.reviewer_id=j.id AND ${publicCampaignReviewScopeSql('sr.reviewer_id')} AND ${supervisorReviewProofSql('sr')} AND (j.error_code='walter_escalated' OR NOT ${supervisorRequiresCorrectionSql('sr','j')})) THEN 1 ELSE 0 END AS proven
   FROM hud_hosted_workforce_claims c JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id
   WHERE c.route=? AND c.provider='gemini' AND c.actual_model=? AND c.connection_id=? AND c.authorized_at BETWEEN 1 AND ? AND j.employee='Walter' AND j.id LIKE 'wr-%' ORDER BY c.authorized_at DESC LIMIT 1`).bind(route.route,route.actual_model,route.connection_id,now).first();
  if(prior)return prior.proven===1;
  const comparable=await db.prepare(`SELECT 1 FROM hud_supervisor_reviews sr JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id AND w.error_code='walter_accepted'
   JOIN hud_hosted_workforce_usage u ON u.job_id=w.id AND u.output_sha256=w.output_sha256 AND u.actual_model=w.actual_model AND u.recorded_at=w.finished_at
   WHERE u.requested_model=? AND u.provider=? AND u.actual_model='clod/gemma-4-31b-it' AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND u.recorded_at BETWEEN ? AND ?
   AND ${publicCampaignReviewScopeSql('sr.reviewer_id')} AND ${supervisorReviewProofSql('sr')} AND NOT ${supervisorRequiresCorrectionSql('sr','w')} LIMIT 1`).bind(CLOD_ROUTE,CLOD_PROVIDER,now-30*DAY,now).first();
  if(comparable)return true;
 }catch{/* Evidence unavailable: retain the proven admitted reviewer. */}
 return false;
}

export async function preferGemmaPublicReview(db,job,routes,selected,priorProvider,counts,recentInvalid,now){
 if(!selected||selected.provider!=='groq'||!priorProvider||priorProvider==='gemini'||job?.employee!=='Walter'||!publicCampaignReviewId(job.id)||!(counts instanceof Map)||!n(now))return selected;
 const route=routes.find(r=>publicGemmaRoute(r)&&!(recentInvalid instanceof Set&&recentInvalid.has(r.route)));
 if(!route||(counts.get(selected.route)??0)-(counts.get(route.route)??0)<8)return selected;
 return await publicGemmaReviewProof(db,job,route,priorProvider,now)?route:selected;
}
// Reviews can carry a positive zero-cost receipt yet be unusable because
// the model ignored the required two-line verdict. Use the actual digest
// and verdict format, not the disposition label alone. Prefer a demonstrated
// healthy independent peer for distinct work; never replay a review, change
// admission or exclude the only eligible route.
export async function preferVerifiedReviewYield(db,job,routes,selected,priorProvider,dispatches,recentInvalid,now){
 if(job?.employee!=='Walter'||!job.id?.startsWith('wr-')||!selected||routes.length<2||!n(now))return selected;
 try{
  const {results=[]}=await db.prepare(`SELECT u.requested_model,u.provider,u.actual_model,c.connection_id,j.output,j.output_sha256,j.error_code
   FROM hud_hosted_workforce_usage u JOIN hud_cloud_workforce_jobs j ON j.id=u.job_id
    AND j.output_sha256=u.output_sha256 AND j.actual_model=u.actual_model AND j.finished_at=u.recorded_at
   JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.route=u.requested_model AND c.provider=u.provider AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
   WHERE j.employee='Walter' AND j.kind=? AND j.id LIKE 'wr-%' AND j.state='needs_review'
    AND j.error_code IN ('walter_accepted','walter_escalated') AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
    AND u.requested_model=u.provider||'/'||u.actual_model AND u.recorded_at BETWEEN ? AND ?
    AND length(j.output)<=1200 AND length(j.output_sha256)=64
   ORDER BY u.recorded_at DESC LIMIT 512`).bind(job.kind,now-DAY,now).all();
  const key=(route,provider,model,connection)=>JSON.stringify([route,provider,model,connection]);
  const stats=new Map();
  for(const r of results){
   if(!PROVIDERS.has(r.provider)||!MODEL.test(r.requested_model||'')||r.requested_model!==r.provider+'/'+r.actual_model||typeof r.connection_id!=='string'||!TOKEN.test(r.output_sha256||'')||typeof r.output!=='string'||await hash(r.output)!==r.output_sha256)continue;
   const k=key(r.requested_model,r.provider,r.actual_model,r.connection_id),counts=stats.get(k)||{good:0,bad:0};
   const format=walterReviewFormat(r.output);
   if((['exact_accept','accept_normalizable'].includes(format)&&r.error_code==='walter_accepted')||(format==='explicit_escalation'&&r.error_code==='walter_escalated'))counts.good++;else counts.bad++;
   stats.set(k,counts);
  }
  const forRoute=r=>stats.get(key(r.route,r.provider,r.actual_model,r.connection_id))||{good:0,bad:0},current=forRoute(selected);
  if(current.bad<3||current.bad*3<current.good+current.bad)return selected;
  const independent=priorProvider?routes.filter(r=>r.provider!==priorProvider):[],eligible=independent.length?independent:routes;
  const healthy=eligible.filter(r=>{
   if(recentInvalid instanceof Set&&recentInvalid.has(r.route))return false;
   const x=forRoute(r);return x.good>=4&&x.bad*5<=x.good+x.bad;
  });
  return healthy.length?(chooseHostedTaskRoute(job,healthy,priorProvider,null,recentInvalid,dispatches)??selected):selected;
 }catch{return selected;}
}
// A closed unknown transport outcome is route health evidence even when a
// different employee/job type encountered it. It is not a usage receipt,
// evidence of billing, a retry authorization, or a provider-wide exclusion.
// Keep the only admitted route and recover automatically on a newer receipt
// or after one hour (a day for repeated unresolved failures). Exact connection
// identity isolates sibling keys; never impose an account or provider-wide cap.
export async function preferRecentlyResponsiveRoutes(db,routes,now){
 if(routes.length<2||!n(now))return routes;
 try{
  const {results=[]}=await db.prepare(`SELECT c.route,c.connection_id,c.provider,c.actual_model,MAX(q.closed_at) AS closed_at,COUNT(*) AS failures
   FROM hud_hosted_uncertain_closures q JOIN hud_cloud_workforce_jobs j ON j.id=q.job_id
   JOIN hud_hosted_workforce_claims c ON c.job_id=j.id
   WHERE q.original_state='uncertain' AND q.original_error_code='chat_upstream_unavailable'
    AND q.original_finished_at=j.finished_at AND q.original_authorized_at=c.authorized_at
    AND c.authorized_at>0 AND c.authorized_at<=j.finished_at AND c.expires_at<=q.closed_at
    AND j.state='failed' AND j.error_code='walter_closed_unknown_result'
    AND j.actual_model IS NULL AND j.output IS NULL AND j.output_sha256 IS NULL
    AND q.closed_at BETWEEN ? AND ? AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id)
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u JOIN hud_hosted_workforce_claims next ON next.job_id=u.job_id
     JOIN hud_cloud_workforce_jobs completed ON completed.id=u.job_id AND completed.output_sha256=u.output_sha256 AND completed.actual_model=u.actual_model AND completed.finished_at=u.recorded_at
     WHERE next.route=c.route AND next.connection_id=c.connection_id AND next.provider=c.provider AND next.actual_model=c.actual_model
      AND u.provider=c.provider AND u.requested_model=c.route AND u.actual_model=c.actual_model
      AND next.authorized_at BETWEEN q.closed_at AND u.recorded_at AND u.recorded_at<=?
      AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND length(u.request_id)>0)
   GROUP BY c.route,c.connection_id,c.provider,c.actual_model LIMIT 100`).bind(now-DAY,now,now).all();
  const healthy=routes.filter(r=>!results.some(x=>x.route===r.route&&x.connection_id===r.connection_id&&x.provider===r.provider&&x.actual_model===r.actual_model&&(x.failures>=2||x.closed_at>=now-3600000)));
  return healthy.length?healthy:routes;
 }catch{return routes;}
}
// Distinct sibling-model transport failures on the same exact account can
// indicate a shared upstream outage. Only ordinary public objectives and
// numeric discovery reviews use this temporary preference, after the existing
// route admission and exact-model recovery checks. Do not conflate an account
// failure with quota, retry the unknown, affect owner/tool/reviewer routes,
// or remove the last comparable eligible route.
export async function preferRecentlyResponsiveAccounts(db,job,routes,now){
 const discovery=job?.employee==='Mike'&&job.kind==='code_review'&&/^gc-rec-[a-f0-9]{48}$/.test(job.id||'');
 const ordinary=/^gc-objective-[a-f0-9]{40}$/.test(job?.id||'')&&['Jane','Jesse','Gale','Gus','Saul','Hank'].includes(job.employee)&&['research','plan','checklist'].includes(job.kind);
 if((!discovery&&!ordinary)||!Array.isArray(routes)||routes.length<2||!n(now)||new Set(routes.map(r=>r.provider)).size<2)return routes;
 try{
  const {results=[]}=await db.prepare(`SELECT c.provider,c.connection_id
   FROM hud_hosted_uncertain_closures q JOIN hud_cloud_workforce_jobs j ON j.id=q.job_id
   JOIN hud_hosted_workforce_claims c ON c.job_id=j.id
   WHERE q.original_state='uncertain' AND q.original_error_code='chat_upstream_unavailable'
    AND q.original_finished_at=j.finished_at AND q.original_authorized_at=c.authorized_at
    AND c.authorized_at>0 AND c.authorized_at BETWEEN j.started_at AND j.finished_at
    AND c.expires_at<=q.closed_at AND j.finished_at<=q.closed_at AND c.route=c.provider||'/'||c.actual_model
    AND j.state='failed' AND j.error_code='walter_closed_unknown_result'
    AND j.actual_model IS NULL AND j.output IS NULL AND j.output_sha256 IS NULL
    AND q.closed_at BETWEEN ? AND ?
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id)
    AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_usage u WHERE u.job_id=j.id)
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u JOIN hud_hosted_workforce_claims next ON next.job_id=u.job_id
     JOIN hud_cloud_workforce_jobs completed ON completed.id=u.job_id AND completed.output_sha256=u.output_sha256
      AND completed.actual_model=u.actual_model AND completed.finished_at=u.recorded_at
      AND completed.output IS NOT NULL AND length(u.output_sha256)=64
     WHERE next.connection_id=c.connection_id AND next.provider=c.provider
      AND next.route=next.provider||'/'||next.actual_model AND u.provider=next.provider
      AND u.requested_model=next.route AND u.actual_model=next.actual_model
      AND next.authorized_at BETWEEN q.closed_at AND u.recorded_at AND u.recorded_at>q.closed_at AND u.recorded_at<=?
      AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND length(u.request_id)>0)
   GROUP BY c.provider,c.connection_id HAVING COUNT(DISTINCT j.id)>=2 AND COUNT(DISTINCT c.route)>=2 LIMIT 100`).bind(now-3600000,now,now).all();
  const affected=r=>results.some(x=>x.provider===r.provider&&x.connection_id===r.connection_id);
  const alternatives=routes.filter(r=>!affected(r));
  const kind=discovery?'code':job.employee==='Jane'||job.employee==='Jesse'||job.employee==='Gale'||job.employee==='Saul'?'creative':job.kind==='research'?'research':'plan';
  const affinity=r=>WORK_AFFINITY[r.route]?.[kind]??(ordinary?2:0);
  // An independently eligible but materially lower-affinity provider does
  // not justify suppressing the capable account. Keep the same provider's
  // other connections, and retain the complete set if no comparable option.
  const preferred=routes.filter(r=>!affected(r)||!alternatives.some(a=>a.provider!==r.provider&&affinity(a)>=Math.max(2,affinity(r)-1)));
  return preferred.length?preferred:routes;
 }catch{return routes;}
}
// Repeated definitive upstream 429s can affect native files and source
// work as well as text. Respect the existing provider hold, then prefer a
// different exact eligible route for an hour after the last refusal when
// at least two distinct jobs were refused in the last day. A newer real
// free receipt restores that account/model. This is never a quota claim,
// a permanent exclusion, a replay, or a change to the admission policy.
export async function preferRecentlyRateResponsiveRoutes(db,routes,now){
 if(routes.length<2||!n(now))return routes;
 try{
  const {results=[]}=await db.prepare(`SELECT r.route,r.provider,r.connection_id,MAX(r.rejected_at) AS last_refusal,COUNT(DISTINCT r.job_id) AS failures
   FROM hud_hosted_workforce_rejections r
   WHERE r.rejected_at BETWEEN ? AND ? AND r.cooldown_until>=r.rejected_at
    AND EXISTS(SELECT 1 FROM hud_hosted_rate_limit_evidence e WHERE e.job_id=r.job_id AND e.rejected_at=r.rejected_at)
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u JOIN hud_hosted_workforce_claims c ON c.job_id=u.job_id
     JOIN hud_cloud_workforce_jobs j ON j.id=u.job_id AND j.state='needs_review' AND j.output_sha256=u.output_sha256 AND j.finished_at=u.recorded_at AND j.actual_model=u.actual_model
     WHERE c.route=r.route AND c.provider=r.provider AND c.connection_id=r.connection_id
      AND c.actual_model=u.actual_model AND u.requested_model=r.route AND u.provider=r.provider
      AND c.authorized_at BETWEEN r.rejected_at AND u.recorded_at AND u.recorded_at>r.rejected_at AND u.recorded_at<=?
      AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND length(u.request_id)>0)
   GROUP BY r.route,r.provider,r.connection_id HAVING COUNT(DISTINCT r.job_id)>=2 AND MAX(r.rejected_at)>=? LIMIT 100`).bind(now-DAY,now,now,now-3600000).all();
  const healthy=routes.filter(r=>!results.some(x=>x.route===r.route&&x.provider===r.provider&&x.connection_id===r.connection_id));
  return healthy.length?healthy:routes;
 }catch{return routes;}
}
// A definitive upstream failure or invalid receipt with no usable result
// differs from a model's bad output, a quota refusal, or an uncertain
// execution. Prefer another already
// admitted route for one hour after two distinct exact failures, or for
// the rolling day after three unresolved exact failures. A newer exact
// positive free receipt restores preference. Do not alter admission,
// replay the failed request, or exclude the last eligible route.
export async function preferRecentlyDefinitiveResponsiveRoutes(db,routes,now,{transportOnly=false}={}){
 if(routes.length<2||!n(now))return routes;
 try{
  const {results=[]}=await db.prepare(`SELECT c.route,c.provider,c.connection_id,c.actual_model,COUNT(DISTINCT j.id) AS failures,MAX(j.finished_at) AS last_failure
   FROM hud_hosted_workforce_claims c JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id
   WHERE j.state='failed' AND ${transportOnly===true?"j.error_code='chat_upstream_failed'":"j.error_code IN ('chat_upstream_failed','invalid_receipt')"} AND j.output IS NULL AND j.output_sha256 IS NULL AND j.actual_model IS NULL
    AND j.finished_at BETWEEN ? AND ? AND c.authorized_at BETWEEN j.started_at AND j.finished_at AND c.authorized_at>0
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_uncertain_closures q WHERE q.job_id=j.id)
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id)
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u JOIN hud_hosted_workforce_claims next ON next.job_id=u.job_id
     JOIN hud_cloud_workforce_jobs done ON done.id=u.job_id AND done.state='needs_review' AND done.output_sha256=u.output_sha256 AND done.actual_model=u.actual_model AND done.finished_at=u.recorded_at
     WHERE next.route=c.route AND next.provider=c.provider AND next.connection_id=c.connection_id AND next.actual_model=c.actual_model
      AND u.requested_model=c.route AND u.provider=c.provider AND u.actual_model=c.actual_model AND next.authorized_at BETWEEN j.finished_at AND u.recorded_at
      AND u.recorded_at>j.finished_at AND u.recorded_at<=? AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND length(u.request_id)>0)
   GROUP BY c.route,c.provider,c.connection_id,c.actual_model HAVING COUNT(DISTINCT j.id)>=2 AND (COUNT(DISTINCT j.id)>=3 OR MAX(j.finished_at)>=?) LIMIT 100`).bind(now-DAY,now,now,now-3600000).all();
  const healthy=routes.filter(r=>!results.some(x=>x.route===r.route&&x.provider===r.provider&&x.connection_id===r.connection_id&&x.actual_model===r.actual_model));
  return healthy.length?healthy:routes;
 }catch{return routes;}
}
// An independently rejected, positively metered source proposal is a
// different signal from a transport outage. Prefer a different eligible
// provider for its already-authorized correction; do not create retries.
export async function preferDirectCorrectiveAuthor(db,id,routes,now){
 if(routes.length<2||!/^gc-patch-src-[a-f0-9]{40}$/.test(id)||!n(now))return routes;
 try{
  const {results=[]}=await db.prepare(`SELECT DISTINCT u.provider,c.route,c.connection_id
   FROM hud_direct_source_requests a JOIN hud_direct_source_attempt_outcomes o ON o.request_id=a.id AND o.job_id<>a.job_id
   JOIN hud_cloud_workforce_jobs j ON j.id=o.job_id AND j.state='needs_review' AND j.output_sha256=o.output_sha256
   JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at
   JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
   WHERE a.job_id=? AND a.state='queued' AND a.expires_at>? AND o.observed_at<=?
    AND o.reason IN ('source_proposal_invalid','source_review_preflight_failed','independent_review_escalated') AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND length(u.request_id)>0
   UNION SELECT c.provider,c.route,c.connection_id
   FROM hud_direct_source_requests a JOIN hud_direct_source_attempt_outcomes o ON o.request_id=a.id AND o.job_id<>a.job_id
   JOIN hud_cloud_workforce_jobs j ON j.id=o.job_id AND j.state='failed' AND j.error_code IN ('chat_upstream_failed','invalid_receipt')
   JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.authorized_at BETWEEN 1 AND j.finished_at
   WHERE a.job_id=? AND a.state='queued' AND a.expires_at>? AND o.observed_at<=? AND o.reason='worker_attempt_failed'
    AND o.output_sha256 IS NULL AND j.output_sha256 IS NULL AND j.output IS NULL AND j.actual_model IS NULL
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id)
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_uncertain_closures q WHERE q.job_id=j.id)`).bind(id,now,now,id,now,now).all();
  if(!results.length)return routes;
  const distinct=routes.filter(r=>!results.some(x=>x.provider===r.provider));
  const sibling=routes.filter(r=>!results.some(x=>x.provider===r.provider&&x.route===r.route&&x.connection_id===r.connection_id));
  return distinct.length?distinct:sibling.length?sibling:routes;
 }catch{return routes;}
}
// A source reviewer with a preserved invalid-receipt recovery must prefer
// another independent account/provider, not repeat the failed model.
export async function preferRecoveredSourceReviewer(db,job,routes){
 if(!routes.length||job?.employee!=='Walter'||!/^wr-gc-patch-src-[a-f0-9]{40}$/.test(job.id||''))return routes;
 try{
  const prior=await db.prepare(`SELECT h.provider,h.route,h.connection_id,e.prior_error_code
   FROM hud_source_review_recoveries e LEFT JOIN hud_hosted_retry_history h ON h.job_id=e.reviewer_id AND h.lease_digest=e.prior_lease_digest
   WHERE e.reviewer_id=? AND e.parent_job_id=?`).bind(job.id,job.task_id).first();
  if(!prior)return routes;
  if(!PROVIDERS.has(prior.provider)||!MODEL.test(prior.route||'')||!CONNECTION.test(prior.connection_id||''))return [];
  const different=routes.filter(r=>r.provider!==prior.provider);
  // A recovered definitive upstream refusal is a distinct review on a
  // different provider, not another attempt at the same failing service.
  // If the verified alternate disappears, keep the review queued.
  if(prior.prior_error_code==='chat_upstream_failed')return different;
  const sibling=routes.filter(r=>r.route!==prior.route||r.connection_id!==prior.connection_id);
  return different.length?different:sibling.length?sibling:routes;
 }catch{return [];} // Unknown recovery history cannot authorize a repeat.
}
// Learn only between otherwise tied siblings for ordinary automatic work.
// Admission, provider-level fairness, exact model pressure and relative
// shared-quota capacity stay authoritative. No extra query without a tie.
export async function preferLearnedOrdinaryTextRoute(db,job,routes,current,dispatches,recentInvalid,now){
 if(!current||!Array.isArray(routes)||!routes.includes(current)||!(dispatches instanceof Map)||
  !/^gc-(?:objective|biz)-/.test(job?.id||'')||job.employee==='Mike'||
  !['research','plan','checklist'].includes(job.kind)||recentInvalid?.has?.(current.route))return current;
 const kind=['Jane','Jesse','Gale','Saul'].includes(job.employee)?'creative':job.kind==='research'?'research':'plan';
 const affinity=r=>WORK_AFFINITY[r.route]?.[kind]??2;
 const candidates=routes.filter(r=>r.provider===current.provider&&affinity(r)===affinity(current)&&
  (dispatches.get(r.route)??0)===(dispatches.get(current.route)??0)&&
  !recentInvalid?.has?.(r.route)&&CF_ROUTINE_NEURON_WEIGHT[r.route]===CF_ROUTINE_NEURON_WEIGHT[current.route]&&
  geminiRoutineHeadroom(r,job)===geminiRoutineHeadroom(current,job)&&r.project_sha256===current.project_sha256&&r.account_sha256===current.account_sha256);
 if(candidates.length<2)return current;
 const report=await readWorkforceLearning(db,now);
 return preferReceiptLearnedRoute({report,employee:job.employee,kind:job.kind,format:'text',candidates,current,now});
}
// An independently admitted but never-used exact Orca route gets its first
// opportunity only on a genuine small pinned source job, not a test request.
// Once any authorized attempt exists, normal evidence-based ranking resumes.
// The caller already enforced current provider/account proof, scope, holds,
// independence and recovered-review restrictions. No extra inference occurs.
export async function preferUnusedOrcaPublicSource(db,job,routes,now){
 if(!n(now)||!job||job.kind!=='code_review'||!orcaPublicJob(job.id)||!Array.isArray(routes)||routes.length<2||
  typeof job.prompt!=='string'||new TextEncoder().encode(job.prompt).length>2800||job.prompt.includes('"native_tool_call":')||
  (!job.id.startsWith('wr-')&&(!job.prompt.includes('"repository_source_v1":true')||job.prompt.includes('"corrective_attempt":1'))))return null;
 const candidates=ORCA_ROUTES.flatMap(route=>routes.filter(r=>r.provider===ORCA_PROVIDER&&r.route===route&&r.route===r.provider+'/'+r.actual_model&&r.workforce_only===true&&CONNECTION.test(r.connection_id||'')));
 if(!candidates.length)return null;
 try{
  for(const r of candidates){
   const prior=await db.prepare(`SELECT 1 FROM (
    SELECT 1 FROM hud_hosted_workforce_claims WHERE provider=? AND route=? AND connection_id=? AND authorized_at>0
    UNION ALL SELECT 1 FROM hud_hosted_retry_history WHERE provider=? AND route=? AND connection_id=? AND authorized_at>0
    UNION ALL SELECT 1 FROM hud_hosted_workforce_rejections WHERE provider=? AND route=? AND connection_id=?
   ) LIMIT 1`).bind(r.provider,r.route,r.connection_id,r.provider,r.route,r.connection_id,r.provider,r.route,r.connection_id).first();
   if(!prior)return r;
  }
 }catch{/* Unknown history is not absence of prior use. Preserve existing ranking. */}
 return null;
}
const nativeCapabilityJob=job=>NATIVE_PYTHON_JOB.test(job?.id||'')||NATIVE_TERMINAL_JOB.test(job?.id||'')||DIRECT_NATIVE_JOB.test(job?.id||'')||job?.id===NATIVE_TOOL_JOB_ID||job?.id?.startsWith('gc-patch-src-')&&job.prompt?.includes('"native_tool_call":');
function baseRouteCapability(job,route){
 if(!job||!route)return false;
 if(isStaticNativePythonJob(job))return nativePythonRouteAllowed(job,route);
 if(nativeCapabilityJob(job))return route.route==='groq/openai/gpt-oss-20b';
 return hostedTaskRouteCapability(job,route);
}
const loadRouteJob=(db,id)=>db.prepare('SELECT id,employee,kind,task_id,prompt FROM hud_cloud_workforce_jobs WHERE id=?').bind(id).first();
async function priorReviewProvider(db,job){
 if(job?.employee!=='Walter'||!job.id?.startsWith('wr-'))return null;
 const parent=await db.prepare(`SELECT u.provider FROM hud_hosted_workforce_usage u JOIN hud_cloud_workforce_jobs j ON j.id=u.job_id
   WHERE j.id=? AND j.output_sha256=u.output_sha256 AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0`).bind(job.task_id).first();
 return PROVIDERS.has(parent?.provider)?parent.provider:null;
}
async function strictIndependentReviewer(db,job){
 return !!(job?.employee==='Walter'&&job.id?.startsWith('wr-')&&(job.id.startsWith('wr-gc-patch-src-')||await db.prepare('SELECT 1 WHERE '+supervisorReviewJobSql('?')).bind(job.id).first()||await db.prepare('SELECT 1 FROM hud_repo_worktrees WHERE job_id=?').bind(job.task_id).first()));
}
async function exactJobRouteCapability(db,job,route,now,lease=null){
 if(!job||!route)return false;
 const strict=await strictIndependentReviewer(db,job);
 const prior=strict||publicGemmaRoute(route)?await priorReviewProvider(db,job):null;
 if(strict&&(!prior||route.provider===prior))return false;
 if(baseRouteCapability(job,route))return true;
 if(!publicGemmaRoute(route)||!publicCampaignReviewId(job.id))return false;
 return publicGemmaReviewProof(db,job,route,prior,now,lease);
}
async function chooseVerifiedJobRoute(db,id,routes,now){
 const job=await loadRouteJob(db,id);
 if(!job)return null;
 if(isStaticNativePythonJob(job))return preferStaticNativePythonRoute(db,job,routes,now);
 if(nativeCapabilityJob(job))return routes.find(r=>baseRouteCapability(job,r))??null;
 const priorProvider=await priorReviewProvider(db,job);
 if(await strictIndependentReviewer(db,job)){
  if(!priorProvider)return null;
  routes=routes.filter(r=>r.provider!==priorProvider);if(!routes.length)return null;
 }
 const scopedGemma=publicCampaignReviewId(job.id)&&priorProvider&&priorProvider!=='gemini'?routes.filter(publicGemmaRoute):[];
 routes=routes.filter(r=>baseRouteCapability(job,r));
 if(!routes.length)return null;
 // Keep the generic capable set independent of the optional scoped review
 // exception; a chat-only sibling must never remove the last capable route.
 routes=await preferRecentlyResponsiveRoutes(db,routes,now);
 routes=await preferRecentlyRateResponsiveRoutes(db,routes,now);
 routes=await preferRecentlyDefinitiveResponsiveRoutes(db,routes,now);
 const highInvalid=await highInvalidReceiptRoutes(db,now);
 if(highInvalid instanceof Set&&highInvalid.size){
  const kept=routes.filter(r=>!highInvalid.has(r.route));
  if(kept.length)routes=kept;
 }
 routes=await preferRecoveredSourceReviewer(db,job,routes);
 const unusedOrca=await preferUnusedOrcaPublicSource(db,job,routes,now);if(unusedOrca)return unusedOrca;
 if(job?.kind==='code_review'&&id.startsWith('gc-patch-src-')){
  routes=await preferDirectCorrectiveAuthor(db,id,routes,now);
  routes=await preferPatchRoute(db,routes,now);
 }
 const evidence=job?.employee==='Walter'&&job.id.startsWith('wr-')&&(routes.length+scopedGemma.length)>1?await verifiedReviewRouteEvidence(db,now):null;
 if(routes.length>1&&['gc-biz-client-operations-intake-v1','gc-biz-client-operations-delivery-v1'].includes(id)){
  const previous=(await db.prepare('SELECT DISTINCT provider FROM hud_hosted_retry_history WHERE job_id=?').bind(id).all()).results||[];
  const alternatives=routes.filter(r=>!previous.some(p=>p.provider===r.provider));
  if(alternatives.length)routes=alternatives;
 }
 const ordinary=job?.kind!=='code_review'&&job?.employee!=='Mike'&&!(job?.employee==='Walter'&&id.startsWith('wr-'));
 routes=await preferRecentlyResponsiveAccounts(db,job,routes,now);
 const [dispatches,invalidText]=routes.length+scopedGemma.length>1?await Promise.all([hostedProviderDispatches(db,now,true),ordinary?recentInvalidTextReceiptRoutes(db,now):null]):[null,null];
 const selected=chooseHostedTaskRoute(job,routes,priorProvider,evidence?.proven,evidence?.recentInvalid,dispatches,invalidText);
 const efficient=await preferGemmaPublicReview(db,job,[...routes,...scopedGemma.filter(r=>!highInvalid?.has(r.route))],selected,priorProvider,dispatches,evidence?.recentInvalid,now);
 const sibling=await preferPublicReviewSibling(db,job,routes,efficient,priorProvider,dispatches,evidence?.recentInvalid,now);
 const final=await preferVerifiedReviewYield(db,job,routes,sibling,priorProvider,dispatches,evidence?.recentInvalid,now);
 const chosen=await preferLearnedOrdinaryTextRoute(db,job,routes,final,dispatches,invalidText,now);
 return await exactJobRouteCapability(db,job,chosen,now)?chosen:null;
}
async function availableRoutes(db,env,proofs,now,jobId=null){
 // Read independent current evidence together; every actual claim and
 // authorization still rechecks control, holds and exact proof atomically.
 const [paused,policies,held]=await Promise.all([pausedProviders(db),effectivePolicies(env,now),db.prepare(`SELECT connection_id,route,job_id,provider FROM hud_hosted_workforce_rejections WHERE cooldown_until>? OR job_id=? UNION ALL SELECT connection_id,route,'' AS job_id,provider FROM hud_hosted_chat_holds WHERE cooldown_until>?`).bind(now,jobId||'',now).all()]);
 const publicReview=publicCampaignReviewId(jobId)&&!!await db.prepare('SELECT 1 WHERE '+publicCampaignReviewScopeSql('?')).bind(jobId).first();
 const current=verifiedRoutes(env,proofs,now,policies);
 const orcaEligible=jobId===null||current.some(p=>p.provider===ORCA_PROVIDER)&&orcaPublicJob(jobId)&&!!await db.prepare('SELECT 1 FROM hud_cloud_workforce_jobs j WHERE j.id=? AND '+orcaPinnedSourceJobSql('j.id')).bind(jobId).first();
 const eligible=current.filter(p=>!paused.has(p.provider)&&(p.route!==OPENROUTER_GLM_ROUTE||jobId===null||publicReview)&&(p.provider!==KILO_PROVIDER||jobId===null||kiloPublicJob(jobId))&&(p.provider!==REQUESTY_PROVIDER||jobId===null||requestyPublicJob(jobId))&&(p.provider!==ORCA_PROVIDER||orcaEligible)&&(p.provider!==CLOD_PROVIDER&&!isOpenRouterExtraRoute(p.route)||jobId===null||clodPublicJob(jobId)||isPublicCampaignNativeJobId(jobId)||publicReview)),rows=held.results||[];
 return eligible.filter(p=>!rows.some(r=>r.connection_id===p.connection_id||r.route===p.route||(r.job_id===jobId&&r.provider===p.provider)));
}
// Native source admission is a transport capability, not merely worker contact.
 // Use only the already verified catalog and current exact policy/holds;
 // actual execution still revalidates the live worker proof before a claim.
export async function hostedSourceModes(env,now){
 try{
  const db=env.DB;
  if(!await bootstrapMode(db)||!await gate(db))return {native:false,ordinary:false,alternative:false};
  const [catalog,policies,paused,held]=await Promise.all([hostedChatCatalog(db,now),effectivePolicies(env,now),pausedProviders(db),db.prepare(`SELECT connection_id,route FROM hud_hosted_workforce_rejections WHERE cooldown_until>? UNION ALL SELECT connection_id,route FROM hud_hosted_chat_holds WHERE cooldown_until>?`).bind(now,now).all()]);
  const catalogFresh=catalog.online&&n(catalog.last_seen_at)&&catalog.last_seen_at<=now&&now-catalog.last_seen_at<=45000;
  const clodLive=await db.prepare('SELECT connection_id,marker,observed_at FROM hud_hosted_clod_readiness WHERE id=1').first();
  const orcaLive=(await db.prepare('SELECT route,connection_id,marker,observed_at FROM hud_hosted_orca_readiness').all()).results||[];
  const unheld=p=>!paused.has(p.provider)&&!(held.results||[]).some(r=>r.connection_id===p.connection_id||r.route===p.route);
  const extraReady=await openRouterExtraReadiness(db,now);
  const publicReady=policies.some(p=>unheld(p)&&(openRouterReady(extraReady,p)||orcaReady(orcaLive,p,now)||p.route===CLOD_ROUTE&&p.connection_id===clodLive?.connection_id&&p.connection_key_marker_sha256===clodLive?.marker&&n(clodLive?.observed_at)&&clodLive.observed_at<=now&&now-clodLive.observed_at<=90000));
  if(!catalogFresh)return {native:false,ordinary:publicReady,alternative:publicReady};
  const routes=policies.filter(p=>p.provider!==REQUESTY_PROVIDER&&p.provider!==CLOD_PROVIDER&&p.provider!==ORCA_PROVIDER&&!isOpenRouterExtraRoute(p.route)&&catalog.models.includes(p.route)&&!paused.has(p.provider)&&!(held.results||[]).some(r=>r.connection_id===p.connection_id||r.route===p.route));
  return {native:routes.some(p=>p.route==='groq/openai/gpt-oss-20b'),ordinary:publicReady||routes.length>0,alternative:publicReady||routes.some(p=>p.route!=='groq/openai/gpt-oss-20b')};
 }catch{return {native:false,ordinary:false,alternative:false};}
}
// Read-only, conservative readiness for an ordinary registered public source
// author. Native tools and pinned-only Orca require job-specific proof and
// are deliberately not generic standing capacity.
export async function hostedStandingCodeAvailability(env,now){
 const unavailable={eligible:false,next_eligible_at:null};
 if(!Number.isSafeInteger(now)||now<1)return unavailable;
 try{
  const db=env.DB;
  if(!await bootstrapMode(db)||!await gate(db))return unavailable;
  const [raw,policies,paused,held,clodLive,extraReady]=await Promise.all([
   db.prepare('SELECT updated_at,models FROM hud_hosted_chat_presence WHERE id=1').first(),
   effectivePolicies(env,now),pausedProviders(db),
   db.prepare(`SELECT connection_id,route,cooldown_until FROM hud_hosted_workforce_rejections WHERE cooldown_until>?
    UNION ALL SELECT connection_id,route,cooldown_until FROM hud_hosted_chat_holds WHERE cooldown_until>?`).bind(now,now).all(),
   db.prepare('SELECT connection_id,marker,observed_at FROM hud_hosted_clod_readiness WHERE id=1').first(),
   openRouterExtraReadiness(db,now)
  ]);
  let models=[];
  if(raw&&Number.isSafeInteger(raw.updated_at)&&raw.updated_at<=now&&now-raw.updated_at<=45000){
   const v=JSON.parse(raw.models);
   if(!Array.isArray(v)||v.length>100||v.some(m=>typeof m!=='string'||!MODEL.test(m)))return unavailable;
   models=v;
  }
  if(!Array.isArray(held?.results)||held.results.some(r=>!Number.isSafeInteger(r.cooldown_until)||r.cooldown_until<=now||!MODEL.test(r.route||'')||!CONNECTION.test(r.connection_id||'')))return unavailable;
  let next=null,ready=false;
  const job={employee:'Mike',kind:'code_review'};
  for(const p of policies){
   if(!hostedTaskRouteCapability(job,p)||paused.has(p.provider)||p.provider===ORCA_PROVIDER||p.provider===KILO_PROVIDER||p.provider===REQUESTY_PROVIDER||p.route===OPENROUTER_GLM_ROUTE)continue;
   // Workforce-only routes are intentionally absent from chat presence;
   // only independently verified, fresh exact readiness can substitute.
   const observed=p.provider===CLOD_PROVIDER?p.route===CLOD_ROUTE&&p.connection_id===clodLive?.connection_id&&p.connection_key_marker_sha256===clodLive?.marker&&n(clodLive?.observed_at)&&clodLive.observed_at<=now&&now-clodLive.observed_at<=90000:
    isOpenRouterExtraRoute(p.route)?openRouterReady(extraReady,p):models.includes(p.route);
   if(!observed)continue;
   const until=held.results.reduce((at,r)=>r.connection_id===p.connection_id||r.route===p.route?Math.max(at,r.cooldown_until):at,now);
   if(until===now){ready=true;break;}
   next=next===null?until:Math.min(next,until);
  }
  if(!await gate(db))return unavailable;
  return ready?{eligible:true,next_eligible_at:null}:{eligible:false,next_eligible_at:next};
 }catch{return unavailable;}
}
// The wake is permitted only if the current catalog and exact zero-cost
// policy show another independent, unheld ordinary route. Actual admission
// still requires the same live worker proof and independent provider checks.
export async function hasSourceReviewAlternate(env,now,authorProvider,failedProvider){
 try{
  const db=env.DB;if(!PROVIDERS.has(authorProvider)||!PROVIDERS.has(failedProvider)||authorProvider===failedProvider||!await bootstrapMode(db)||!await gate(db))return false;
  const [catalog,policies,paused,held]=await Promise.all([hostedChatCatalog(db,now),effectivePolicies(env,now),pausedProviders(db),db.prepare(`SELECT connection_id,route FROM hud_hosted_workforce_rejections WHERE cooldown_until>? UNION ALL SELECT connection_id,route FROM hud_hosted_chat_holds WHERE cooldown_until>?`).bind(now,now).all()]);
  if(!catalog.online||!n(catalog.last_seen_at)||catalog.last_seen_at>now||now-catalog.last_seen_at>45000)return false;
  return policies.some(p=>hostedFit(p.route,'review')>0&&p.provider!==authorProvider&&p.provider!==failedProvider&&p.provider!==KILO_PROVIDER&&p.provider!==REQUESTY_PROVIDER&&p.provider!==CLOD_PROVIDER&&p.provider!==ORCA_PROVIDER&&p.route!==OPENROUTER_GLM_ROUTE&&!isOpenRouterExtraRoute(p.route)&&catalog.models.includes(p.route)&&!paused.has(p.provider)&&!(held.results||[]).some(r=>r.connection_id===p.connection_id||r.route===p.route));
 }catch{return false;}
}
export async function verifiedHostedChatRoutes(env,proofs,now){
 if(!await bootstrapMode(env.DB)||!await gate(env.DB))return [];
 const routes=await availableRoutes(env.DB,env,proofs,now);await recordClodReadiness(env.DB,routes,now);await recordOrcaReadiness(env.DB,routes,now,proofs);await recordOpenRouterExtraReadiness(env.DB,routes,now);return routes.filter(p=>p.provider!==KILO_PROVIDER&&p.provider!==REQUESTY_PROVIDER&&p.provider!==CLOD_PROVIDER&&p.provider!==ORCA_PROVIDER&&!isOpenRouterExtraRoute(p.route));
}
// This hint is a read-only optimization, never proof of admission. Check the
// canonical queue and the exact scoped retry/discovery selectors on each poll.
// A lease cleanup must run even when every route is unavailable. The idle
// decision never depends on provider pricing, key freshness or the catalog.
async function hostedAttemptBudget(db,now,priority){
 return db.prepare(`SELECT ${attemptCount(priority?'1':'0')} AS n`).bind(now-DAY,now-DAY).first();
}
export async function hostedDemand(db,now,release=null){
 try{
  const plan=await db.prepare('SELECT active,source_commit,approved_at,expires_at FROM hud_cloud_workforce_series WHERE id=1').first();
  if(plan?.active===1&&plan.expires_at<=now)return 'reconcile';
  const expired=await db.prepare(`SELECT 1 AS found FROM hud_hosted_workforce_claims c
    JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id WHERE j.state='running' AND c.expires_at<=? LIMIT 1`).bind(now).first();
  if(expired)return 'reconcile';
  const blocked=await db.prepare("SELECT state FROM hud_cloud_workforce_jobs WHERE state IN ('running','uncertain') ORDER BY CASE WHEN state='uncertain' THEN 0 ELSE 1 END LIMIT 1").first();
  if(blocked)return blocked.state==='uncertain'&&await bootstrapMode(db)&&await hasExpiredDiscoveryReport(db,now)?'reconcile':'idle';
  if(await hasQueuedDiscoveryPlan(db,now))return 'reconcile';
  let pending=!!await db.prepare("SELECT 1 AS found FROM hud_cloud_workforce_jobs WHERE state='queued' AND id NOT LIKE 'gc-rec-%' LIMIT 1").first();
  let priority=!!await db.prepare(`SELECT j.id FROM hud_cloud_workforce_jobs j WHERE j.state='queued' AND ${hostedPriorityJobSql('j.id')} LIMIT 1`).first();
  if(!pending&&plan?.active===1&&plan.expires_at>now){
   const retry=await findDueScopedRejection(db,now,plan.approved_at,release);
   pending=!!retry;
   if(retry)priority=await hostedPriorityJob(db,retry.id);
  }
  if(!pending)return 'idle';
  // The existing background budget remains unchanged; genuine reviewed
  // source work and user requests may use the higher bounded reserve only.
  const budget=await hostedAttemptBudget(db,now,priority);
  return Number.isSafeInteger(budget?.n)&&budget.n>=0?budget.n<(priority?PRIORITY_DAILY:MAX_DAILY)?'pending':'idle':null;
 }catch{return null;}
}
// No new lease table: the existing exact running job and authorized
// provider/account claim are the reservation. The hint never grants authority.
const parallelCoreRoute=r=>r?.workforce_only!==true&&ORIGINAL_PROVIDERS.includes(r?.provider)&&!isOpenRouterExtraRoute(r?.route)&&r?.route!==OPENROUTER_GLM_ROUTE;
const distinctParallelRoutes=(routes,primary)=>primary?routes.filter(r=>parallelCoreRoute(r)&&r.provider!==primary.provider&&r.connection_id!==primary.connection_id):[];
async function directPrimaryCoreStillCurrent(env,primary,now){
 if(!parallelCoreRoute(primary))return null;
 return (await effectivePolicies(env,now)).find(r=>parallelCoreRoute(r)&&r.route===primary.route&&r.provider===primary.provider&&r.connection_id===primary.connection_id&&r.actual_model===primary.actual_model)??null;
}
// Materialize current trusted dynamic account/activation proof for each
// independently authorized route; no raw credentials, no provider call.
// The snapshot is then rechecked in the same batch as the source claim.
async function captureDirectCoreRoute(env,r,now){
 if(!r||!parallelCoreRoute(r))return null;
 const db=env.DB;
 if(r.provider==='groq'){
  // effectivePolicies admits the configured binding only when no static
  // Groq policy exists. Static routes are independent of this mutable row.
  const staticGroq=routePolicies(env).filter(p=>p.provider==='groq');
  if(staticGroq.length)return staticGroq.some(p=>p.route===r.route&&p.actual_model===r.actual_model&&p.connection_id===r.connection_id&&p.connection_key_marker_sha256===r.connection_key_marker_sha256)?{route:r}:null;
  if(!groqConfigured(env)||!(r.route==='groq/openai/gpt-oss-20b'||env.ROVOR_HOSTED_GROQ_EXTRA_MODELS==='1'&&GROQ_EXTRA_ROUTES.includes(r.route))||!TOKEN.test(r.connection_key_marker_sha256||''))return null;
  const bound=await db.prepare('SELECT bound_at FROM hud_hosted_groq_binding WHERE id=1 AND connection_id=? AND marker=?')
   .bind(r.connection_id,r.connection_key_marker_sha256).first();
  if(!Number.isSafeInteger(bound?.bound_at)||bound.bound_at<=0||bound.bound_at>now)return null;
  return {route:r,groq_bound_at:bound.bound_at};
 }
 if(cfAccountRoute(r.route)){
  if(!TOKEN.test(r.account_sha256||'')||!TOKEN.test(r.connection_key_marker_sha256||'')||!Number.isSafeInteger(r.verified_at)||r.verified_at<=0||r.verified_at>now)return null;
  const row=await db.prepare(`SELECT activated_at FROM hud_hosted_cf_bootstrap_route WHERE id=1 AND connection_id=? AND marker=? AND account_sha256=? AND verified_at=?`)
   .bind(r.connection_id,r.connection_key_marker_sha256,r.account_sha256,r.verified_at).first();
  if(!Number.isSafeInteger(row?.activated_at)||row.activated_at<=0)return null;
  return {route:r,activated_at:row.activated_at};
 }
 if(r.route===GEMINI_ROUTE||GEMINI_ALL_EXTRA_ROUTES.includes(r.route)){
  if(!TOKEN.test(r.project_sha256||'')||!TOKEN.test(r.connection_key_marker_sha256||'')||!Number.isSafeInteger(r.verified_at)||r.verified_at<=0||r.verified_at>now)return null;
  return {route:r};
 }
 if(r.route===BOOTSTRAP_ROUTE){
  const row=await db.prepare(`SELECT activated_at,verified_at FROM hud_hosted_bootstrap_route WHERE id=1 AND connection_id=? AND marker=?`)
   .bind(r.connection_id,r.connection_key_marker_sha256).first();
  // Existing bootstrapPolicy uses this exact 300s free-price window.
  if(!Number.isSafeInteger(row?.activated_at)||row.activated_at<=0||!Number.isSafeInteger(row.verified_at)||row.verified_at<=0||row.verified_at>now||now-row.verified_at>300000)return null;
  return {route:r,activated_at:row.activated_at,verified_at:row.verified_at};
 }
 return {route:r};
}
function directCoreRouteBatchGate(snapshot,now){
 const r=snapshot.route;
 const pause='NOT EXISTS(SELECT 1 FROM hud_hosted_provider_pause_state p WHERE p.provider=?)';
 if(snapshot.groq_bound_at!==undefined)return {sql:pause+
  ' AND EXISTS(SELECT 1 FROM hud_hosted_groq_binding g WHERE g.id=1 AND g.connection_id=? AND g.marker=? AND g.bound_at=? AND g.bound_at BETWEEN 1 AND ?)',
  args:[r.provider,r.connection_id,r.connection_key_marker_sha256,snapshot.groq_bound_at,now]};
 if(cfAccountRoute(r.route))return {sql:pause+cloudflareAuthorizeSql+
  ' AND EXISTS(SELECT 1 FROM hud_hosted_cf_bootstrap_route cf WHERE cf.id=1 AND cf.activated_at=?)',
  args:[r.provider,...cloudflareAuthorizeArgs(r,now),snapshot.activated_at]};
 if(r.route===GEMINI_ROUTE||GEMINI_ALL_EXTRA_ROUTES.includes(r.route))return {sql:pause+geminiAuthorizeSql,args:[r.provider,...geminiAuthorizeArgs(r,now)]};
 if(r.route===BOOTSTRAP_ROUTE)return {sql:pause+
  ' AND EXISTS(SELECT 1 FROM hud_hosted_bootstrap_route b WHERE b.id=1 AND b.activated_at=? AND b.connection_id=? AND b.marker=? AND b.verified_at=? AND b.verified_at BETWEEN ? AND ?)',
  args:[r.provider,snapshot.activated_at,r.connection_id,r.connection_key_marker_sha256,snapshot.verified_at,now-300000,now]};
 return {sql:pause,args:[r.provider]};
}
async function materializeDirectCoreRoutes(env,secondary,primary,route,now){
 try{
  const primaryPolicy=secondary?await directPrimaryCoreStillCurrent(env,primary,now):null;
  if(secondary&&!primaryPolicy)return null;
  const snapshots=await Promise.all([route,...(secondary?[primaryPolicy]:[])].map(r=>captureDirectCoreRoute(env,r,now)));
  return snapshots.every(Boolean)?snapshots:null;
 }catch{return null;}
}
// An opt-in claim may wake one bounded read-only scan behind a real primary.
// Coalesce repeated auxiliary polls per primary in the existing process;
// the durable D1 insert still fences duplicate callers and restarts.
const parallelProducerAttempts=new WeakMap();
const producerDue=(db,primary,now)=>{
 const last=parallelProducerAttempts.get(db);
 return !last||last.id!==primary.id||now>=last.retryAt;
};
async function parallelDemand(env,now,routes){
 try{
  const db=env.DB,primary=await parallelPrimary(db,now),eligible=distinctParallelRoutes(routes,primary);
  if(!eligible.length)return false;
  const plan=await db.prepare('SELECT active,source_commit,approved_at,expires_at FROM hud_cloud_workforce_series WHERE id=1').first();
  const queued=await db.prepare("SELECT 1 FROM hud_cloud_workforce_jobs WHERE state='queued' LIMIT 1").first();
  if(!queued){
   // A hint permits only the existing producer to check the exact approved
   // canonical feed. It neither promises an assignment nor authorizes inference.
   const budget=await hostedAttemptBudget(db,now,false);
   return Number.isSafeInteger(budget?.n)&&budget.n<MAX_DAILY&&producerDue(db,primary,now)&&
     !!await db.prepare("SELECT 1 WHERE "+objectiveDispatchSql("'gc-objective-pilot'",now)).first()&&
     /^[a-f0-9]{40}$/.test(env.ROVOR_HUD_RELEASE_SHA||'');
  }
  const picked=await selectPreflightJob(db,plan,now,async()=>({state:'unavailable'}),MAX_DAILY,capabilityTaggedRoutes(eligible),PRIORITY_DAILY,false,false,false,false,env.ROVOR_HUD_RELEASE_SHA||'',true);
  return !!picked.next&&!picked.blocked;
 }catch{return false;}
}
async function directParallelDemand(env,now,routes){
 try{
  const db=env.DB,hint=await directParallelHint(db,now),eligible=distinctParallelRoutes(routes,hint);
  if(!eligible.length)return false;
  const plan=await db.prepare('SELECT active,source_commit,approved_at,expires_at FROM hud_cloud_workforce_series WHERE id=1').first();
  const picked=await selectPreflightJob(db,plan,now,async()=>({state:'unavailable'}),MAX_DAILY,capabilityTaggedRoutes(eligible),PRIORITY_DAILY,false,false,false,false,env.ROVOR_HUD_RELEASE_SHA||'',true,hint);
  return picked.next?.id===hint.candidateId&&!picked.blocked;
 }catch{return false;}
}
async function readDirectAuthority(env,phase,primaryJobId,candidateJobId,now,send,clock){
 try{
  const proof=await verifyParallelStandingSources(env,{primaryJobId,candidateJobId,phase,now},send,clock);
  if(!proof||proof.candidate?.job_id!==candidateJobId||(proof.primary?.job_id??null)!==primaryJobId)return null;
  const secondary=phase==='claim'||phase==='authorize',claim=phase==='claim'||phase==='primary_claim';
  if(secondary!==!!proof.primary||proof.candidate.job_state!==(claim?'queued':'running')||proof.candidate.authorized_at!==null||
    secondary&&(proof.primary.job_state!=='running'||!Number.isSafeInteger(proof.primary.authorized_at)||proof.primary.authorized_at<=0))return null;
  return await materializeDirectAuthority(env.DB,proof,clock());
 }catch{return null;}
}
export async function policyResponse(env,now=Date.now(),capability={}){
 // Keep the exact verified key-policy pool stable. Railway validates all
 // allowed key routes against this inventory and may rotate credentials if
 // entries disappear. Owner dispatch holds are enforced by availableRoutes
 // and the atomic claim/authorization gates, not by changing key inventory.
 const [paused,routes,active,open]=await Promise.all([pausedProviders(env.DB),effectivePolicies(env,now),bootstrapMode(env.DB),gate(env.DB)]);
 const enabled=env.ROVOR_HOSTED_WORKFORCE==='1'||active;
 const [holds,textWork]=await Promise.all([routes.length?env.DB.prepare('SELECT DISTINCT connection_id FROM hud_hosted_workforce_rejections WHERE cooldown_until>? UNION SELECT connection_id FROM hud_hosted_chat_holds WHERE cooldown_until>?').bind(now,now).all():null,active&&enabled&&open?hostedDemand(env.DB,now,env.ROVOR_HUD_RELEASE_SHA||null):null]);
 const blocked=holds?.results||[];
 // The VPS exists to keep exact free-route readiness available without an
 // open browser. The old browser heartbeat expired after 100 seconds and
 // let the companion clear its catalogue even while the service was healthy.
 // Keep the existing read-only proof/catalog loop active whenever STOP is
 // open; the existing actual queued-job lease is still required for inference.
 const chat=active&&enabled&&open&&textWork!=='reconcile';
 // Existing VPS understands pending work. Artwork needs its live billing
 // proof even when there is no text claim; never override a reconciliation.
 const art=active&&enabled&&open&&textWork==='idle'&&await artworkProofDemand(env,now);
 // When a genuine new interactive message arrives after quiet chat, let
 // the registered VPS take that one claim before starting another employee
 // job. After a chat has been claimed in the last minute the existing
 // worker's alternating policy resumes. A browser heartbeat alone never
 // delays autonomous work; STOP, cooldown, reconciliation and normal
 // authorization still independently gate the actual claim.
 let interactiveFirst=false,chatWaiting=null,chatVisible=false,chatWaitingModel=null;
 if(chat){
  const ready=routes.filter(r=>r.provider!==KILO_PROVIDER&&r.provider!==REQUESTY_PROVIDER&&r.provider!==CLOD_PROVIDER&&r.provider!==ORCA_PROVIDER&&!isOpenRouterExtraRoute(r.route)&&!paused.has(r.provider)&&!blocked.some(b=>b.connection_id===r.connection_id)).map(r=>r.route);
  try{
   const hint=await env.DB.prepare(`SELECT
    (SELECT j.model FROM hud_hosted_chat_jobs j WHERE j.state='queued' AND j.created_at BETWEEN ? AND ? AND j.model IN(SELECT value FROM json_each(?)) ORDER BY j.created_at,j.id LIMIT 1) AS waiting_model,
    EXISTS(SELECT 1 FROM hud_hosted_chat_presence WHERE id=1 AND demand_until>=? AND demand_until<=?) AS visible,
    NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs recent WHERE recent.started_at BETWEEN ? AND ?) AS quiet`)
    .bind(now-90000,now,JSON.stringify(ready),now,now+100000,now-60000,now).first();
   if(hint&&Object.hasOwn(hint,'waiting_model')){chatWaitingModel=typeof hint.waiting_model==='string'&&ready.includes(hint.waiting_model)?hint.waiting_model:null;chatWaiting=chatWaitingModel!==null;}
   chatVisible=hint?.visible===1;
   interactiveFirst=textWork==='pending'&&chatWaiting===true&&hint?.quiet===1;
  }catch{/* Unknown activity retains the ordinary claim and fair scheduling path. */}
 }
 const work=interactiveFirst?'idle':art?'pending':textWork;
 // Old workers ignore the optional hint; only an explicit negotiated claim
 // can use it. No extra preflight when there is no active authorized lane.
 const parallel=capability?.employee_parallel_limit===2&&active&&enabled&&open&&textWork==='idle'&&chatWaiting===false&&!art&&
   await parallelDemand(env,now,routes.filter(r=>!paused.has(r.provider)&&!blocked.some(b=>b.connection_id===r.connection_id)));
 const directCap=capability?.employee_parallel_limit===2&&capability?.parallel_direct_author_v1===true&&active&&enabled&&open;
 const directDemand=directCap&&textWork==='idle'&&chatWaiting===false&&!art&&!parallel&&
   await directParallelDemand(env,now,routes.filter(r=>!paused.has(r.provider)&&!blocked.some(b=>b.connection_id===r.connection_id)));
 // Existing VPS binds at most once per 60 seconds. Request the next
 // read-only Gemini refresh before its 90-second proof expires, rather
 // than waiting for a user-visible gap. Authorization freshness is unchanged.
 const geminiRoute=routes.find(r=>r.route===GEMINI_ROUTE);
 const geminiRefreshDue=!geminiRoute||!Number.isSafeInteger(geminiRoute.verified_at)||now-geminiRoute.verified_at>=45000;

 return value(200,{enabled,routes,kilo_candidate:kiloConfigured(env)&&open&&!paused.has(KILO_PROVIDER),requesty_candidate:open&&!paused.has(REQUESTY_PROVIDER)?requestyCandidate(env):null,stop_open:open,paused_providers:[...paused.keys()],
  ...(active&&open&&groqConfigured(env)&&!routes.some(r=>r.provider==='groq')?{bind_groq:true}:{}),blocked_connections:blocked.map(r=>r.connection_id),
  ...(active&&open&&!paused.has('gemini')&&geminiConfigured(env)&&geminiRefreshDue&&(work==='pending'||chat)?{bind_gemini:true}:{}),
  ...(parallel?{employee_parallel_limit:2,parallel_work_demand:true}:{}),
  ...(directCap?{employee_parallel_limit:2,parallel_direct_author_v1:true,...(directDemand?{parallel_direct_author_demand:true}:{})}:{}),
  ...(active&&enabled&&open?{work_demand:work,chat_demand:chat,chat_waiting:chatWaiting,chat_waiting_model:chatWaitingModel,chat_visible:chatVisible,...(art?{artwork_proof_demand:true}:{})}:{chat_demand:false,chat_waiting:false,chat_visible:false})});
}
// Owner workspace read-only aggregate. Never return a connection ID, key
// marker, raw policy or account credential; no model/API/refresh request.
export async function hostedRouteAdmissionSummary(env,now=Date.now(),ownerModelUsage=false,browserChatUsage=false){
 try{
  if(!await bootstrapMode(env.DB))return value(404,{error:'hosted_admission_unavailable'});
  const [gateOpen,routes,paused,catalog]=await Promise.all([gate(env.DB),effectivePolicies(env,now),pausedProviders(env.DB),hostedChatCatalog(env.DB,now)]);
  const open=gateOpen&&catalog.stopped!==true;
  if(!Array.isArray(routes)||routes.length>100)return value(503,{error:'hosted_admission_unavailable'});
  const catalogAt=open&&n(catalog.last_seen_at)&&catalog.last_seen_at<=now&&now-catalog.last_seen_at<=45000?catalog.last_seen_at:null;
  const advertised=new Set(catalogAt===null?[]:catalog.models);
  const holds=env.DB.prepare(`SELECT connection_id,route,MAX(cooldown_until) AS cooldown_until
    FROM (SELECT connection_id,route,cooldown_until FROM hud_hosted_workforce_rejections WHERE cooldown_until>?
      UNION ALL SELECT connection_id,route,cooldown_until FROM hud_hosted_chat_holds WHERE cooldown_until>?)
    GROUP BY connection_id,route`).bind(now,now).all();
  // Durable successful employee receipts stay useful even when idle
  // route proof expires. Count exact recorded outputs, not catalog entries,
  // history imported from another gateway, or human acceptance.
  const history=env.DB.prepare(`SELECT u.provider,${ownerModelUsage?"u.actual_model,":""}COUNT(*) AS outputs,SUM(CASE WHEN j.finished_at>=? THEN 1 ELSE 0 END) AS outputs_24h,MAX(j.finished_at) AS last_output_at,SUM(u.tokens_input) AS input_tokens,SUM(u.tokens_output) AS output_tokens
    FROM hud_hosted_workforce_usage u JOIN hud_cloud_workforce_jobs j ON j.id=u.job_id
      AND j.output_sha256=u.output_sha256 AND j.actual_model=u.actual_model
    WHERE j.state='needs_review' AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
      AND u.requested_model=u.provider||'/'||u.actual_model
      AND j.created_at>0 AND j.started_at>=j.created_at AND j.finished_at>=j.started_at
      AND length(j.output_sha256)=64 AND j.output_sha256 NOT GLOB '*[^0-9a-f]*' AND length(u.actual_model)>0
      AND j.finished_at BETWEEN ? AND ? AND u.recorded_at=j.finished_at
    GROUP BY u.provider${ownerModelUsage?",u.actual_model":""}`).bind(now-86400000,now-30*86400000,now).all();
  const [holdRows,outputRows,geminiSetup,exactDispatches]=await Promise.all([holds,history,geminiSetupSummary(env,now),hostedProviderDispatches(env.DB,now,ownerModelUsage)]);
  // Authenticated workspace model breakdown shares the same dispatch query and window. If its
  // bounded detail cannot be read, preserve provider-only counts.
  const dispatches=exactDispatches??(ownerModelUsage?await hostedProviderDispatches(env.DB,now):null);
  const rows=holdRows.results||[],completed=outputRows.results||[];
  // Historical proof is informational only. Idle expiry must not turn a
  // previously verified provider into an apparently never-connected one.
  // Never promote these timestamps into effectivePolicies or route admission.
  const previous=(row)=>n(row?.activated_at)&&row.activated_at>0&&n(row?.verified_at)&&row.verified_at>0&&row.verified_at<=now?row.verified_at:null;
  const [orHistory,cfHistory,presence,pendingChat,chatUsage]=await Promise.all([
   env.DB.prepare('SELECT activated_at,verified_at FROM hud_hosted_bootstrap_route WHERE id=1').first(),
   env.DB.prepare('SELECT activated_at,verified_at FROM hud_hosted_cf_bootstrap_route WHERE id=1').first(),
   env.DB.prepare('SELECT demand_until FROM hud_hosted_chat_presence WHERE id=1').first(),
   env.DB.prepare("SELECT 1 pending FROM hud_hosted_chat_jobs WHERE state IN ('queued','running') LIMIT 1").first(),
   browserChatUsage?hostedChatUsageSummary(env.DB,now):null
  ]);
  const historicalChecks={
   gemini:geminiSetup.last_binding_state==='verified'?geminiSetup.last_binding_checked_at:null,
   openrouter:previous(orHistory),'cloudflare-ai':previous(cfHistory)
  };
  const clodLive=await env.DB.prepare('SELECT connection_id,marker,observed_at FROM hud_hosted_clod_readiness WHERE id=1').first();
  const orcaLive=(await env.DB.prepare('SELECT route,connection_id,marker,observed_at FROM hud_hosted_orca_readiness').all()).results||[];
  const extraReady=await openRouterExtraReadiness(env.DB,now);
  const providerList=[...ORIGINAL_PROVIDERS,...(bazaarConfigured(env)||paused.has(BAZAAR_PROVIDER)||completed.some(r=>r.provider===BAZAAR_PROVIDER)?[BAZAAR_PROVIDER]:[]),...(kiloConfigured(env)||paused.has(KILO_PROVIDER)||completed.some(r=>r.provider===KILO_PROVIDER)?[KILO_PROVIDER]:[]),...(requestyConfigured(env)||paused.has(REQUESTY_PROVIDER)||completed.some(r=>r.provider===REQUESTY_PROVIDER)?[REQUESTY_PROVIDER]:[]),...(routes.some(r=>r.provider===CLOD_PROVIDER)||paused.has(CLOD_PROVIDER)||completed.some(r=>r.provider===CLOD_PROVIDER)?[CLOD_PROVIDER]:[]),...(routes.some(r=>r.provider===ORCA_PROVIDER)||paused.has(ORCA_PROVIDER)||completed.some(r=>r.provider===ORCA_PROVIDER)?[ORCA_PROVIDER]:[])];
  const providers=providerList.map(provider=>{
   const history=completed.filter(x=>x.provider===provider).reduce((a,r)=>({
    outputs:(a?.outputs??0)+r.outputs,outputs_24h:(a?.outputs_24h??0)+r.outputs_24h,last_output_at:Math.max(a?.last_output_at??0,r.last_output_at),
    input_tokens:(a?.input_tokens??0)+r.input_tokens,output_tokens:(a?.output_tokens??0)+r.output_tokens
   }),null);
   const policies=routes.filter(p=>p.provider===provider);
   const matched=policies.map(p=>({route:p.route,until:rows.filter(r=>r.connection_id===p.connection_id||r.route===p.route)
    .reduce((latest,r)=>n(r.cooldown_until)?Math.max(latest,r.cooldown_until):latest,0)}));
   const held=matched.filter(p=>p.until>now),available=matched.filter(p=>p.until<=now);
   const pausedAt=paused.get(provider)??null,selectable=catalogAt===null?null:pausedAt!==null?0:available.filter(p=>routes.some(r=>r.route===p.route&&(openRouterReady(extraReady,r)||orcaReady(orcaLive,r,now)))||advertised.has(p.route)||provider===KILO_PROVIDER&&p.route===KILO_ROUTE||provider===REQUESTY_PROVIDER&&p.route===REQUESTY_ROUTE||provider===CLOD_PROVIDER&&p.route===CLOD_ROUTE&&routes.some(r=>r.route===CLOD_ROUTE&&r.connection_id===clodLive?.connection_id&&r.connection_key_marker_sha256===clodLive?.marker&&n(clodLive?.observed_at)&&clodLive.observed_at<=now&&now-clodLive.observed_at<=90000)).length;
   const retry=held.length?Math.min(...held.map(p=>p.until)):null;
   const state=!open?'stopped':pausedAt!==null?'owner_paused':!policies.length?'no_current_free_policy':available.length===0?'cooldown':
    selectable>0?'selectable':catalogAt===null?'awaiting_live_check':'not_advertised';
   const usage=history&&n(history.input_tokens)&&history.input_tokens>0&&history.input_tokens<=1e9&&n(history.output_tokens)&&history.output_tokens>0&&history.output_tokens<=1e9;
   return {provider,...([KILO_PROVIDER,REQUESTY_PROVIDER,CLOD_PROVIDER,ORCA_PROVIDER].includes(provider)?{workforce_only:true}:{}),verified_policy_routes:policies.length,held_routes:held.length,selectable_routes:selectable,
    cooldown_retry_at:retry,state,owner_paused_at:pausedAt,...(dispatches?{dispatch_count_24h:dispatches.get(provider)??0}:{}),...(historicalChecks[provider]!=null?{last_free_check_at:historicalChecks[provider]}:{}),...(provider==='gemini'?{setup:geminiSetup}:{}),output_count_30d:history?.outputs??0,output_count_24h:history?.outputs_24h??0,last_output_at:history?.last_output_at??null,tokens_input_30d:usage?history.input_tokens:null,tokens_output_30d:usage?history.output_tokens:null};
  });
  const modelDispatches=ownerModelUsage&&exactDispatches?Array.from(exactDispatches.entries()).filter(([key])=>key.includes('/')&&providerList.includes(key.slice(0,key.indexOf('/')))).map(([route,attempts])=>({provider:route.slice(0,route.indexOf('/')),model:route.slice(route.indexOf('/')+1),attempts})):null;
  // Model rows are available only to the authenticated private workspace and only
  // when the exact same receipt query produced a bounded valid breakdown.
  const modelReceipts=ownerModelUsage&&completed.length<=100&&completed.every(r=>
   PROVIDERS.has(r.provider)&&/^[A-Za-z0-9@][A-Za-z0-9._:/+@-]{0,199}$/.test(r.actual_model||'')&&
   [r.outputs,r.input_tokens,r.output_tokens].every(x=>n(x)&&x>0&&x<=1e9)&&n(r.outputs_24h)&&r.outputs_24h>=0&&r.outputs_24h<=r.outputs&&n(r.last_output_at)&&r.last_output_at>=now-30*86400000&&r.last_output_at<=now)
   ?completed.map(r=>({provider:r.provider,model:r.actual_model,outputs:r.outputs,outputs_24h:r.outputs_24h,input_tokens:r.input_tokens,output_tokens:r.output_tokens,last_output_at:r.last_output_at})):null;
  // An observation after the last interactive lease expired demonstrates
  // that the registered VPS refreshed independently, not a browser probe.
  const interactive=!!pendingChat;
  const independent=open&&catalogAt!==null&&providers.some(r=>r.selectable_routes>0)&&!interactive&&
   Number.isSafeInteger(presence?.demand_until)&&presence.demand_until<catalogAt;
  return value(200,{source:'private_hosted_route_admission',observed_at:now,stop_open:open,catalog_observed_at:catalogAt,providers,mac_required:false,
   catalog_readiness:{service_maintained:true,independent_current:independent},
   ...(geminiExtrasEnabled(env)?{gemini_extra_models:GEMINI_EXTRA_ROUTES.map(route=>({route,policy_verified:routes.some(r=>r.route===route),selectable:catalogAt===null?null:open&&!paused.has('gemini')&&advertised.has(route)&&routes.some(p=>p.route===route&&!rows.some(h=>h.connection_id===p.connection_id||h.route===route))}))}:{}),
   ...(chatUsage?{chat_recorded_usage:chatUsage}:{}),
   ...(modelReceipts!==null?{model_receipts_30d:modelReceipts}:{}),
   ...(modelDispatches!==null?{model_dispatches_24h:modelDispatches}:{})});
 }catch{return value(503,{error:'hosted_admission_unavailable'});}
}
async function gate(db){return (await db.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').first())?.enabled===1;}
export async function claimHosted(env,body,now=Date.now(),send=fetch){
 const db=env.DB;let phase='control';
 const secondary=body?.parallel_slot===true&&body?.employee_parallel_limit===2;
 const directSupport=body?.employee_parallel_limit===2&&body?.parallel_direct_author_v1===true;
 const directSecondary=secondary&&directSupport;
 if(body?.parallel_slot===true&&!secondary)return value(200,{job:null,state:'idle_or_safety_limited'});
 try{
  if((env.ROVOR_HOSTED_WORKFORCE!=='1'&&!await bootstrapMode(db))||!await gate(db))return value(200,{job:null,state:'stopped_or_disabled'});
  phase='reconcile';
  // Rotate only pre-inference leases on the hosted bootstrap transport.
  if(await bootstrapMode(db))await db.batch([
   db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='queued',started_at=NULL
    WHERE state='running' AND (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
    AND id IN (SELECT job_id FROM hud_hosted_workforce_claims WHERE expires_at<=? AND authorized_at IS NULL)
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=hud_cloud_workforce_jobs.id)`).bind(now),
   db.prepare(`DELETE FROM hud_hosted_workforce_claims WHERE expires_at<=? AND authorized_at IS NULL
    AND job_id IN (SELECT id FROM hud_cloud_workforce_jobs WHERE state='queued')`).bind(now)
  ]);
  // Never replay a lost claim. If the durable lease was never authorized,
  // there was no possible provider call; consume only that job and let the
  // queue progress. An authorized expired lease remains uncertain and blocks.
  await db.batch([
   db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=?,error_code='hosted_claim_expired_before_authorization'
    WHERE state='running' AND id IN (SELECT job_id FROM hud_hosted_workforce_claims WHERE expires_at<=? AND authorized_at IS NULL)`).bind(now,now),
   db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='uncertain',finished_at=?,error_code='hosted_claim_expired'
    WHERE state='running' AND id IN (SELECT job_id FROM hud_hosted_workforce_claims WHERE expires_at<=? AND authorized_at IS NOT NULL)`).bind(now,now)
  ]);
  await retireQueuedCatalogWork(env,now);
  phase='standing';
  const plan=await db.prepare('SELECT active,source_commit,approved_at,expires_at FROM hud_cloud_workforce_series WHERE id=1').first();
  if(plan?.active===1&&plan.expires_at<=now){await control(db,false,null,now);return value(200,{job:null,state:'standing_approval_expired'});}
  // A previous provider request can become uncertain before its lease
  // expires. The existing worker reconcile path may now settle precisely
  // eligible expired discovery evidence without waiting for the scheduled
  // business lane or requiring any live route proof. No replay or retry.
  phase='discovery_recovery';
  if(!secondary){
   if(await bootstrapMode(db))await quarantineExpiredDiscoveryReport(db,now);
   await retireQueuedDiscoveryPlans(db,now);
  }
  phase='route_proof';
  let eligible=await availableRoutes(db,env,body?.proofs,now);await recordClodReadiness(db,eligible,now);await recordOrcaReadiness(db,eligible,now,body?.proofs);
  const directHint=directSecondary&&await bootstrapMode(db)?await directParallelHint(db,now):null;
  let primary=directSecondary?directHint:secondary&&await bootstrapMode(db)?await parallelPrimary(db,now):null;
  if(secondary)eligible=distinctParallelRoutes(eligible,primary);
  if(!eligible.length)return value(200,{job:null,state:'no_verified_free_route'});
  phase='review_cleanup';
  await db.prepare(`UPDATE hud_cloud_workforce_jobs AS w SET state='failed',finished_at=?,error_code='owner_review_recorded'
    WHERE state='queued' AND id LIKE 'wr-%' AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs j
    WHERE j.id=w.task_id AND j.human_review!='not_recorded')`).bind(now).run();
  phase='retry_replenishment';
  // Retries cannot enqueue into an occupied queue. Avoid the historical
  // admission query ahead of a real already-queued assignment.
  if(!secondary&&plan?.active===1&&await bootstrapMode(db)&&!await db.prepare("SELECT id FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain') LIMIT 1").first())
   await retryScopedRejection(db,now,plan.approved_at,eligible,env.ROVOR_HUD_RELEASE_SHA||null);
  await retireQueuedCatalogWork(env,now);
  phase='select';
  if(secondary&&!directSecondary&&!await db.prepare("SELECT 1 FROM hud_cloud_workforce_jobs WHERE state='queued' LIMIT 1").first()&&producerDue(db,primary,now)){
   // Bound the existing GitHub metadata read below the worker claim deadline.
   // An unconfirmed read leaves no new inference lease or replay.
   const before=Date.now(),start=now,clock=()=>start+Math.max(0,Date.now()-before);
   const marker={id:primary.id,retryAt:now+300000};parallelProducerAttempts.set(db,marker);
   const boundedSend=(url,init)=>send(url,{...init,signal:AbortSignal.any([init.signal,AbortSignal.timeout(5000)])});
   try{
    const produced=await maintainObjectiveWork(env,now,MAX_DAILY,boundedSend,clock,primary);
    if(produced?.state==='source_unavailable'&&parallelProducerAttempts.get(db)===marker)marker.retryAt=clock()+30000;
   }catch{if(parallelProducerAttempts.get(db)===marker)marker.retryAt=clock()+30000;}
   now=clock();
   primary=await parallelPrimary(db,now);
   eligible=distinctParallelRoutes(await availableRoutes(db,env,body?.proofs,now),primary);
   if(!eligible.length)return value(200,{job:null,state:'no_verified_free_route'});
  }
  const picked=await selectPreflightJob(db,plan,now,taskId=>verifyDiscoveryJobFreshness(env,taskId,now,send),MAX_DAILY,capabilityTaggedRoutes(eligible),PRIORITY_DAILY,body?.native_tool_contract==='rovor.native_tool_call.v1',body?.native_direct_contract==='rovor.native_direct_source.v2',body?.native_terminal_contract===NATIVE_TERMINAL_FORMAT,body?.native_python_contract===NATIVE_PYTHON_FORMAT&&body?.native_python_image===PYTHON_IMAGE,env.ROVOR_HUD_RELEASE_SHA||'',secondary,directHint);
  if(picked.blocked)return value(200,{job:null,state:picked.blocked.state});
  phase='job_route';
  const id=picked.next.id,jobDaily=await hostedPriorityJob(db,id)?PRIORITY_DAILY:MAX_DAILY;
  // The global policy can include a previously rejected route after its
  // account cooldown expires. Select for THIS job before creating a lease,
  // rather than consuming a job that authorizeHosted will reject.
  const allJobRoutes=await availableRoutes(db,env,body?.proofs,now,id);
  const p=await chooseVerifiedJobRoute(db,id,secondary?distinctParallelRoutes(allJobRoutes,primary):allJobRoutes,now);
  const capJob=await loadRouteJob(db,id);
  if(!p||!await exactJobRouteCapability(db,capJob,p,now))return value(200,{job:null,state:'no_verified_free_route_for_job'});
  phase='prepare_claim';
  let directAuthority=null,directCoreSnapshots=null,directRouteChecks=[];
  if(directSupport&&(directSecondary||/^gc-patch-src-[a-f0-9]{40}$/.test(id))){
   const start=now,wall=Date.now(),clock=()=>start+Math.max(0,Date.now()-wall);
   directAuthority=await readDirectAuthority(env,directSecondary?'claim':'primary_claim',directSecondary?directHint.primaryId:null,id,now,send,clock);
   now=clock();
   if(directAuthority&&!directAuthorityFresh(directAuthority,now))directAuthority=null;
   if(directSecondary&&(!directAuthority||directAuthority.primary.provider===p.provider||directAuthority.primary.connection_id===p.connection_id))return value(200,{job:null,state:'idle_or_safety_limited'});
   const routeCheckWall=Date.now();
   const stillVerified=(await availableRoutes(db,env,body?.proofs,now,id)).find(r=>r.route===p.route&&r.provider===p.provider&&r.connection_id===p.connection_id&&r.actual_model===p.actual_model);
   if(!stillVerified||!await exactJobRouteCapability(db,capJob,stillVerified,now))return value(200,{job:null,state:'no_verified_free_route_for_job'});
   if(directAuthority){directCoreSnapshots=await materializeDirectCoreRoutes(env,directSecondary,directAuthority.primary,stillVerified,now);if(!directCoreSnapshots)directAuthority=null;}
   now+=Math.max(0,Date.now()-routeCheckWall);
   if(directAuthority&&!directAuthorityFresh(directAuthority,now))directAuthority=null;
   if(directAuthority)directRouteChecks=directCoreSnapshots.map(r=>directCoreRouteBatchGate(r,now));
   if(directSecondary&&!directAuthority)return value(200,{job:null,state:'idle_or_safety_limited'});
  }
  const leaseToken=token(),digest=await (directSecondary?directSecondaryLeaseDigest(leaseToken):hash(leaseToken)),expires=now+LEASE;
  // D1 rejects the full SQL expression (including a CTE rewrite) in
  // production. Execute each exact admission guard independently inside
  // the existing D1 transactional batch. Only all gate receipts in THAT
  // batch permit the final compare-and-swap. Receipts are deleted before
  // commit; no durable preflight or second transaction conveys authority.
  const predicates=[
   ...((p.provider===CLOD_PROVIDER||isOpenRouterExtraRoute(p.route))&&publicCampaignReviewId(id)?[publicCampaignReviewScopeSql('candidate_job.id')]:[]),
   catalogFocusAdmissionSql(env,'candidate_job.id'),
   nativeTerminalAdmissionSql('candidate_job.id',now),
   nativePythonAdmissionSql('candidate_job.id',now),
   pythonExecutionIdleSql(now),
   initialBusinessProjectSql('candidate_job.id'),
   clientOperationsDispatchSql('candidate_job.id',now),
   objectiveAdmissionSql('candidate_job.id',now,env.ROVOR_HUD_RELEASE_SHA||''),
   objectiveDispatchSql('candidate_job.id',now),
   supervisorAdmissionSql('candidate_job.id',now),
   supervisorDispatchSql('candidate_job.id',now)
  ];
  const checks=predicates.map((condition,index)=>db.prepare(`INSERT INTO hud_hosted_workforce_batch_checks(batch_id,gate_no)
   SELECT ?,? FROM hud_cloud_workforce_jobs candidate_job WHERE candidate_job.id=? AND (${condition})`).bind(digest,index,id));
  checks.push(db.prepare(`INSERT INTO hud_hosted_workforce_batch_checks(batch_id,gate_no)
   SELECT ?,? FROM hud_cloud_workforce_jobs candidate_job WHERE candidate_job.id=? AND candidate_job.employee=? AND candidate_job.kind=? AND candidate_job.task_id=? AND candidate_job.prompt=?`)
   .bind(digest,checks.length,id,capJob.employee,capJob.kind,capJob.task_id,capJob.prompt));
  if(p.provider===REQUESTY_PROVIDER)checks.push(db.prepare(`INSERT INTO hud_hosted_workforce_batch_checks(batch_id,gate_no)
   SELECT ?,? FROM hud_cloud_workforce_jobs candidate_job WHERE candidate_job.id=? ${requestyAuthorizeSqlFor('candidate_job.id')}`)
   .bind(digest,checks.length,id,...requestyAuthorizeArgs(p,now)));
  if(directSecondary)checks.push(...directAuthorityBatchChecks(db,digest,checks.length,directAuthority,now,{secondary:true,phase:'claim',routeChecks:directRouteChecks}));
  if(secondary&&!directSecondary)checks.push(db.prepare(`INSERT INTO hud_hosted_workforce_batch_checks(batch_id,gate_no)
   SELECT ?,? FROM hud_cloud_workforce_jobs candidate_job WHERE candidate_job.id=? AND ${parallelObjectiveSql('candidate_job')}
   AND ${parallelUnknownFreeSql} AND ${parallelChatFreeSql}
   AND (SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE state='running')=1
   AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs primary_job JOIN hud_hosted_workforce_claims primary_claim ON primary_claim.job_id=primary_job.id
     WHERE primary_job.id=? AND primary_job.state='running' AND primary_job.employee<>candidate_job.employee
     AND primary_claim.authorized_at>0 AND primary_claim.expires_at>? AND primary_claim.provider<>? AND primary_claim.connection_id<>?
     AND ${parallelObjectiveSql('primary_job')})
   AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)
   AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at<=? AND expires_at>?)`)
   .bind(digest,checks.length,id,primary.id,now,p.provider,p.connection_id,now-120000,now,now,now));
  const a=db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='running',started_at=?
    WHERE id=? AND state='queued' AND id NOT LIKE 'gc-rec-%'
     AND (SELECT COUNT(*) FROM hud_hosted_workforce_batch_checks WHERE batch_id=?)=?
     AND (id NOT LIKE 'gc-patch-src-%' OR EXISTS(SELECT 1 FROM hud_github_patch_task_sources s WHERE s.job_id=hud_cloud_workforce_jobs.id))
     AND (NOT (id LIKE 'gc-native-src-%' OR (id LIKE 'gc-patch-src-%' AND instr(prompt,'\"native_direct_source_v2\":true')>0)) OR EXISTS(SELECT 1 FROM hud_native_direct_source_stages n JOIN hud_direct_source_requests a ON a.id=n.request_id AND a.job_id=hud_cloud_workforce_jobs.id AND a.state='queued' JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=a.series_approved_at WHERE (n.stage_job_id=hud_cloud_workforce_jobs.id OR n.continuation_job_id=hud_cloud_workforce_jobs.id) AND a.expires_at>? AND z.expires_at>?))
     AND ((id NOT LIKE 'gc-rec-%' AND id NOT LIKE 'gc-chat-task-%' AND id<>'gc-biz-client-website-package-v1' AND id<>'gc-biz-client-website-copy-v1' AND id<>'gc-biz-client-website-copy-schema-v1' AND id<>'gc-biz-local-website-seo-kit-v1' AND id<>'gc-biz-inquiry-response-kit-v1' AND id<>'gc-biz-social-content-copy-v1' AND id NOT IN ('gc-biz-client-operations-intake-v1','gc-biz-client-operations-delivery-v1') AND id<>'gc-agent-code-tool-v1' AND id NOT GLOB 'wr-gc-biz-client-website-package-v1-part-0[1-4]' AND id NOT IN ${websiteQualityReviewIdsSql}) OR EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND expires_at>?))
     AND (id NOT LIKE 'gc-chat-task-%' OR EXISTS(SELECT 1 FROM hud_chat_work_assignments a WHERE a.job_id=hud_cloud_workforce_jobs.id))
     AND (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
     ${secondary?'AND (SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE state=\'running\')=1 AND '+parallelUnknownFreeSql:"AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('running','uncertain'))"}
     AND ${attemptCount(jobDaily===PRIORITY_DAILY?'1':'0')}<?
     AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_claims WHERE job_id=?)
     AND NOT EXISTS(SELECT 1 FROM hud_hosted_provider_pause_state WHERE provider=?)
     AND NOT EXISTS(SELECT 1 FROM hud_hosted_kilo_pause WHERE provider=?)
     AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs c WHERE c.state='running' AND (c.provider=? OR c.connection_id=?))
     AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_holds WHERE connection_id=? AND cooldown_until>?)
     AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_rejections r WHERE (r.cooldown_until>? OR r.job_id=?)
       AND (r.connection_id=? OR r.route=? OR (r.job_id=? AND r.provider=?)))`)
     .bind(now,id,digest,checks.length,now,now,now,now-DAY,now-DAY,jobDaily,id,p.provider,p.provider,p.provider,p.connection_id,p.connection_id,now,now,id,p.connection_id,p.route,id,p.provider);
  const b=db.prepare(`INSERT INTO hud_hosted_workforce_claims(job_id,lease_digest,expires_at,route,provider,actual_model,connection_id)
   SELECT id,?,?,?,?,?,? FROM hud_cloud_workforce_jobs
   WHERE id=? AND state='running' AND started_at=? AND changes()=1 AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_claims WHERE job_id=?)`)
   .bind(digest,expires,p.route,p.provider,p.actual_model,p.connection_id,id,now,id);
  phase='claim_write';
  const optionalDirect=directAuthority&&!directSecondary?directAuthorityBatchChecks(db,digest,checks.length,directAuthority,now,{routeChecks:directRouteChecks,expected:{job_state:'running',job_started_at:now,lease_digest:digest,lease_expires_at:expires,authorized_at:null,route:p.route,provider:p.provider,connection_id:p.connection_id,actual_model:p.actual_model}}):[];
  const results=await db.batch([...checks,a,b,...optionalDirect,db.prepare('DELETE FROM hud_hosted_workforce_batch_checks WHERE batch_id=?').bind(digest)]);
  const directAttested=directSecondary||optionalDirect.length>0&&optionalDirect.every((_,i)=>results[checks.length+2+i]?.meta?.changes===1);
  if(results[checks.length].meta?.changes!==1||results[checks.length+1].meta?.changes!==1)return value(200,{job:null,state:'idle_or_safety_limited'});
  const claimed=await db.prepare('SELECT prompt,employee,kind FROM hud_cloud_workforce_jobs WHERE id=? AND state=\'running\'').bind(id).first();
  if(!claimed)return value(503,{error:'claim_unconfirmed'});
  return value(200,{job:{id,employee:claimed.employee,...(secondary?{parallel_slot:true}:{}),...(secondary||directAttested?{kind:claimed.kind}:{}),...(directAttested?{parallel_direct_author_v1:directAuthorAttestation(directAuthority.candidate)}:{}),prompt:claimed.prompt,lease_token:leaseToken,route:p,expires_at:expires},state:'claimed'});
 }catch(e){
  // Before the atomic claim write no new lease exists. Do not hold the
  // unrelated foreground chat for 120 seconds on a definitive preclaim error.
  // Only fixed phases and coarse failure classes cross the private boundary.
  if(phase==='claim_write')return value(503,{error:'hosted_claim_unconfirmed'});
  const msg=typeof e?.message==='string'?e.message:'';
  const reason=/parser stack|expression tree/i.test(msg)?'sql_complexity':/no such (?:table|column)|schema/i.test(msg)?'schema':/timeout|deadline|CPU time|query execution/i.test(msg)?'query_timeout':/bind|parameter|too many SQL variables/i.test(msg)?'query_binding':'unavailable';
  return value(200,{job:null,state:'employee_preclaim_unavailable',phase,reason});
 }
}
async function findLease(db,body,now){
 if(!ID.test(body?.job_id||'')||!TOKEN.test(body?.lease_token||''))return null;
 const [ordinary,direct]=await Promise.all([hash(body.lease_token),directSecondaryLeaseDigest(body.lease_token)]);
 const c=await db.prepare(`SELECT c.*,j.state FROM hud_hosted_workforce_claims c JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id
   WHERE c.job_id=? AND c.lease_digest IN (?,?) AND c.expires_at>? AND j.state='running'`).bind(body.job_id,ordinary,direct,now).first();
 return c?{...c,parallel_direct_lease:c.lease_digest===direct}:null;
}
async function denyDirectUnstarted(db,c,now){
 await db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=?,error_code='stopped_or_admission_revoked'
    WHERE id=? AND state='running' AND EXISTS(SELECT 1 FROM hud_hosted_workforce_claims WHERE job_id=? AND lease_digest=? AND authorized_at IS NULL)`).bind(now,c.job_id,c.job_id,c.lease_digest).run();
 return value(200,{authorized:false,state:'parallel_direct_author_unverified'});
}
export async function authorizeHosted(env,body,now=Date.now(),send=fetch){
 try{
  const db=env.DB,c=await findLease(db,body,now);
  if(!c||c.authorized_at!==null)return value(409,{authorized:false,error:'lease_expired_or_authorized'});
  const p=(await availableRoutes(db,env,[body.proof],now,c.job_id)).find(p=>p.route===c.route&&p.connection_id===c.connection_id);
  const capJob=await loadRouteJob(db,c.job_id);
  if((env.ROVOR_HOSTED_WORKFORCE!=='1'&&!await bootstrapMode(db))||!await gate(db)||!p||!await exactJobRouteCapability(db,capJob,p,now,c)){
   await db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=?,error_code='stopped_or_admission_revoked'
    WHERE id=? AND state='running' AND EXISTS(SELECT 1 FROM hud_hosted_workforce_claims
     WHERE job_id=? AND lease_digest=? AND authorized_at IS NULL)`).bind(now,c.job_id,c.job_id,c.lease_digest).run();
   return value(200,{authorized:false,state:'stopped_or_admission_revoked'});
  }
  // Account verification happens after the initial claim. Give this exact
  // authorized attempt one full bounded result window from authorization,
  // not from the earlier proof collection. The same lease cannot renew again.
  // The same atomic-batch admission pattern protects authorization too.
  // Every gate is evaluated for this exact still-unstarted lease, not a
  // mutable route lookup from an earlier query. Final CAS retains its lease
  // digest, expiry, provider, STOP and exact per-provider proof conditions.
  const directSupport=body?.parallel_direct_author_v1===true;
  const directSecondary=directSupport&&body?.parallel_slot===true;
  if(c.parallel_direct_lease!==directSecondary)return denyDirectUnstarted(db,c,now);
  let directAuthority=null,directCoreSnapshots=null,directRouteChecks=[];
  if(directSupport&&/^gc-patch-src-[a-f0-9]{40}$/.test(c.job_id)){
   const hint=directSecondary?await directParallelHint(db,now,'authorize',c.job_id):null;
   if(!directSecondary||hint){
    const start=now,wall=Date.now(),clock=()=>start+Math.max(0,Date.now()-wall);
    directAuthority=await readDirectAuthority(env,directSecondary?'authorize':'primary_authorize',directSecondary?hint.primaryId:null,c.job_id,now,send,clock);
    now=clock();
    if(directAuthority&&(!directAuthorityFresh(directAuthority,now)||directAuthority.candidate.lease_digest!==c.lease_digest||directAuthority.candidate.route!==p.route||directAuthority.candidate.connection_id!==p.connection_id))directAuthority=null;
   }
   const routeCheckWall=Date.now();
   const stillVerified=(await availableRoutes(db,env,[body.proof],now,c.job_id)).find(r=>r.route===p.route&&r.provider===p.provider&&r.connection_id===p.connection_id&&r.actual_model===p.actual_model);
   if(!stillVerified||!await exactJobRouteCapability(db,capJob,stillVerified,now,c))return denyDirectUnstarted(db,c,now);
   if(directAuthority){directCoreSnapshots=await materializeDirectCoreRoutes(env,directSecondary,directAuthority.primary,stillVerified,now);if(!directCoreSnapshots)directAuthority=null;}
   now+=Math.max(0,Date.now()-routeCheckWall);
   if(directAuthority&&!directAuthorityFresh(directAuthority,now))directAuthority=null;
   if(directAuthority)directRouteChecks=directCoreSnapshots.map(r=>directCoreRouteBatchGate(r,now));
  }
  if(directSecondary&&(!directAuthority||!directAuthorityFresh(directAuthority,now)||directAuthority.primary.provider===p.provider||directAuthority.primary.connection_id===p.connection_id))return denyDirectUnstarted(db,c,now);
  const batchId=await hash(token());
  const predicates=[
   ...((p.provider===CLOD_PROVIDER||isOpenRouterExtraRoute(p.route))&&publicCampaignReviewId(c.job_id)?[publicCampaignReviewScopeSql('candidate_claim.job_id')]:[]),
   catalogFocusAdmissionSql(env,'candidate_claim.job_id'),
   initialBusinessProjectSql('candidate_claim.job_id'),
   objectiveAdmissionSql('candidate_claim.job_id',now,env.ROVOR_HUD_RELEASE_SHA||''),
   objectiveDispatchSql('candidate_claim.job_id',now),
   supervisorAdmissionSql('candidate_claim.job_id',now),
   supervisorDispatchSql('candidate_claim.job_id',now),
   supervisorIndependentSql('candidate_claim.job_id','candidate_claim.provider'),
   websiteQualityIndependentSql('candidate_claim.job_id','candidate_claim.provider'),
   nativeTerminalAdmissionSql('candidate_claim.job_id',now),
   nativePythonAdmissionSql('candidate_claim.job_id',now),
   pythonExecutionIdleSql(now)
  ];
  const checks=predicates.map((condition,index)=>db.prepare(`INSERT INTO hud_hosted_workforce_batch_checks(batch_id,gate_no)
   SELECT ?,? FROM hud_hosted_workforce_claims candidate_claim
   WHERE candidate_claim.job_id=? AND candidate_claim.lease_digest=? AND candidate_claim.authorized_at IS NULL
   AND candidate_claim.expires_at>? AND (${condition})`).bind(batchId,index,c.job_id,c.lease_digest,now));
  checks.push(db.prepare(`INSERT INTO hud_hosted_workforce_batch_checks(batch_id,gate_no)
   SELECT ?,? FROM hud_hosted_workforce_claims candidate_claim JOIN hud_cloud_workforce_jobs candidate_job ON candidate_job.id=candidate_claim.job_id
   WHERE candidate_claim.job_id=? AND candidate_claim.lease_digest=? AND candidate_claim.authorized_at IS NULL AND candidate_claim.expires_at>?
   AND candidate_job.employee=? AND candidate_job.kind=? AND candidate_job.task_id=? AND candidate_job.prompt=?`)
   .bind(batchId,checks.length,c.job_id,c.lease_digest,now,capJob.employee,capJob.kind,capJob.task_id,capJob.prompt));
  if(p.provider===REQUESTY_PROVIDER)checks.push(db.prepare(`INSERT INTO hud_hosted_workforce_batch_checks(batch_id,gate_no)
   SELECT ?,? FROM hud_hosted_workforce_claims candidate_claim WHERE candidate_claim.job_id=? AND candidate_claim.lease_digest=?
   AND candidate_claim.authorized_at IS NULL AND candidate_claim.expires_at>? ${requestyAuthorizeSql}`)
   .bind(batchId,checks.length,c.job_id,c.lease_digest,now,...requestyAuthorizeArgs(p,now)));
  if(directSecondary)checks.push(...directAuthorityBatchChecks(db,batchId,checks.length,directAuthority,now,{secondary:true,phase:'authorize',routeChecks:directRouteChecks}));
  else checks.push(db.prepare(`INSERT INTO hud_hosted_workforce_batch_checks(batch_id,gate_no)
   SELECT ?,? FROM hud_hosted_workforce_claims candidate_claim JOIN hud_cloud_workforce_jobs candidate_job ON candidate_job.id=candidate_claim.job_id
   WHERE candidate_claim.job_id=? AND candidate_claim.lease_digest=? AND candidate_claim.authorized_at IS NULL AND candidate_claim.expires_at>?
   AND ${parallelUnknownFreeSql}
   AND (NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs other WHERE other.state='running' AND other.id<>candidate_job.id)
    OR (${parallelObjectiveSql('candidate_job')} AND ${parallelChatFreeSql}
     AND (SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE state='running')=2
     AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs other JOIN hud_hosted_workforce_claims other_claim ON other_claim.job_id=other.id
      WHERE other.state='running' AND other.id<>candidate_job.id AND other.employee<>candidate_job.employee
      AND other_claim.authorized_at>0 AND other_claim.expires_at>? AND other_claim.provider<>candidate_claim.provider AND other_claim.connection_id<>candidate_claim.connection_id
      AND ${parallelObjectiveSql('other')})
     AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)))`)
   .bind(batchId,checks.length,c.job_id,c.lease_digest,now,now,now-120000,now));
  const authorize=db.prepare(`UPDATE hud_hosted_workforce_claims SET authorized_at=?,expires_at=?
    WHERE job_id=? AND provider=? AND lease_digest=? AND authorized_at IS NULL AND expires_at>? AND job_id NOT LIKE 'gc-rec-%'
    AND (SELECT COUNT(*) FROM hud_hosted_workforce_batch_checks WHERE batch_id=?)=?
    AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE id=? AND state='running')
    AND (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_provider_pause_state p WHERE p.provider=hud_hosted_workforce_claims.provider)
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs c WHERE c.state='running' AND (c.provider=hud_hosted_workforce_claims.provider OR c.connection_id=hud_hosted_workforce_claims.connection_id))
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_holds WHERE connection_id=? AND cooldown_until>?)
    AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND expires_at<=?)
    AND (NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs j WHERE j.id=job_id AND (j.id LIKE 'gc-native-src-%' OR (j.id LIKE 'gc-patch-src-%' AND instr(j.prompt,'\"native_direct_source_v2\":true')>0))) OR EXISTS(SELECT 1 FROM hud_native_direct_source_stages n JOIN hud_direct_source_requests a ON a.id=n.request_id AND a.job_id=hud_hosted_workforce_claims.job_id AND a.state='queued' JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=a.series_approved_at WHERE (n.stage_job_id=hud_hosted_workforce_claims.job_id OR n.continuation_job_id=hud_hosted_workforce_claims.job_id) AND a.expires_at>? AND z.expires_at>?))
    AND ((job_id NOT LIKE 'gc-rec-%' AND job_id NOT LIKE 'gc-chat-task-%' AND job_id<>'gc-biz-client-website-package-v1' AND job_id<>'gc-biz-client-website-copy-v1' AND job_id<>'gc-biz-client-website-copy-schema-v1' AND job_id<>'gc-biz-local-website-seo-kit-v1' AND job_id<>'gc-biz-inquiry-response-kit-v1' AND job_id<>'gc-biz-social-content-copy-v1' AND job_id NOT IN ('gc-biz-client-operations-intake-v1','gc-biz-client-operations-delivery-v1') AND job_id<>'gc-agent-code-tool-v1' AND job_id NOT GLOB 'wr-gc-biz-client-website-package-v1-part-0[1-4]' AND job_id NOT IN ${websiteQualityReviewIdsSql}) OR EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND expires_at>?))
    AND (job_id NOT LIKE 'gc-chat-task-%' OR EXISTS(SELECT 1 FROM hud_chat_work_assignments a WHERE a.job_id=hud_hosted_workforce_claims.job_id))
    ${geminiAuthorizeSql}
    ${cloudflareAuthorizeSql}
    ${bazaarAuthorizeSql}
    ${kiloAuthorizeSql}`)
    .bind(now,now+LEASE,c.job_id,c.provider,c.lease_digest,now,batchId,checks.length,c.job_id,c.connection_id,now,now,now,now,now,...geminiAuthorizeArgs(p,now),...cloudflareAuthorizeArgs(p,now),...bazaarAuthorizeArgs(p,now),...kiloAuthorizeArgs(p,now));
  const optionalDirect=directAuthority&&!directSecondary?directAuthorityBatchChecks(db,batchId,checks.length,directAuthority,now,{routeChecks:directRouteChecks,expected:{authorized_at:now,lease_expires_at:now+LEASE}}):[];
  const result=await db.batch([...checks,authorize,...optionalDirect,db.prepare('DELETE FROM hud_hosted_workforce_batch_checks WHERE batch_id=?').bind(batchId)]);
  const directAttested=directSecondary||optionalDirect.length>0&&optionalDirect.every((_,i)=>result[checks.length+1+i]?.meta?.changes===1);
  if(result[checks.length].meta?.changes===1)return value(200,{authorized:true,...(directAttested?{parallel_direct_author_v1:true,parallel_direct_author_proof:directAuthorAttestation(directAuthority.candidate)}:{})});
  // An expired standing window must fail an unstarted claim without making
  // it look like an uncertain provider call. Never touch a newer lease.
  await db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=?,error_code='standing_approval_expired'
    WHERE id=? AND state='running' AND EXISTS(SELECT 1 FROM hud_hosted_workforce_claims
     WHERE job_id=? AND lease_digest=? AND authorized_at IS NULL)
    AND (EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND expires_at<=?)
      OR ((id LIKE 'gc-rec-%' OR id LIKE 'gc-chat-task-%' OR id='gc-biz-client-website-package-v1' OR id='gc-biz-client-website-copy-v1' OR id='gc-biz-client-website-copy-schema-v1' OR id='gc-biz-local-website-seo-kit-v1' OR id='gc-biz-inquiry-response-kit-v1' OR id='gc-biz-social-content-copy-v1' OR id IN ('gc-biz-client-operations-intake-v1','gc-biz-client-operations-delivery-v1') OR id='gc-agent-code-tool-v1' OR id GLOB 'wr-gc-biz-client-website-package-v1-part-0[1-4]' OR id IN ${websiteQualityReviewIdsSql}) AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND expires_at>?)))`)
    .bind(now,c.job_id,c.job_id,c.lease_digest,now,now).run();
  // No authorization was recorded. Release this exact unstarted claim now
  // if its final gate changed, rather than holding all employees until expiry.
  await db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=?,error_code='stopped_or_admission_revoked'
   WHERE id=? AND state='running' AND EXISTS(SELECT 1 FROM hud_hosted_workforce_claims
    WHERE job_id=? AND lease_digest=? AND authorized_at IS NULL)`).bind(now,c.job_id,c.job_id,c.lease_digest).run();
  return value(200,{authorized:false});
 }catch{return value(503,{authorized:false,error:'authorization_unconfirmed'});}
}
// Only a definitive HTTP 429 from the already-authorized attempt may rotate
// that same job. Persist the rejected route/connection before issuing a new
// lease; an unknown transport error or partial reply is NEVER retried.
export async function retryHosted(env,body,now=Date.now()){
 const db=env.DB;
 try{
  const c=await findLease(db,body,now);
  if(!c||!n(c.authorized_at)||!c.authorized_at||body.http_status!==429||body.error!=='chat_rate_limited')
   return value(409,{error:'definitive_rate_limit_receipt_required'});
  const occupied=(await db.prepare(`SELECT cl.provider,cl.connection_id FROM hud_hosted_workforce_claims cl JOIN hud_cloud_workforce_jobs j ON j.id=cl.job_id WHERE j.state='running' AND j.id<>?`).bind(c.job_id).all()).results||[];
  const eligible=(await availableRoutes(db,env,body.proofs,now,c.job_id)).filter(p=>p.provider!==c.provider&&p.connection_id!==c.connection_id&&!occupied.some(o=>o.provider===p.provider||o.connection_id===p.connection_id));
  const plan=await db.prepare('SELECT active,expires_at FROM hud_cloud_workforce_series WHERE id=1').first();
  const jobDaily=await hostedPriorityJob(db,c.job_id)?PRIORITY_DAILY:MAX_DAILY,budget=await hostedAttemptBudget(db,now,jobDaily===PRIORITY_DAILY);
  const next=!c.parallel_direct_lease&&(env.ROVOR_HOSTED_WORKFORCE==='1'||await bootstrapMode(db))&&await gate(db)&&!(plan?.active===1&&plan.expires_at<=now)&&budget?.n<jobDaily?await chooseVerifiedJobRoute(db,c.job_id,eligible,now):null;
  const nextToken=next?token():null,nextDigest=nextToken?await hash(nextToken):null,expires=now+LEASE;
  const oldDigest=c.lease_digest;
  const evidence=normalizeHostedRateLimit(body.rate_limit,c.provider,now);
  // Actual refusal, not a guessed provider quota. Honor explicit reset;
  // repeated headerless refusals back off this exact connection instead
  // of consuming every new business job while other free routes remain.
  const recent=await db.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_rejections WHERE provider=? AND connection_id=? AND rejected_at BETWEEN ? AND ?').bind(c.provider,c.connection_id,now-6*3600000,now).first();
  const consecutive=Number.isSafeInteger(recent?.n)&&recent.n>=0?Math.min(recent.n,4):0;
  const fallback=[COOLDOWN_MS,10*60000,30*60000,60*60000,120*60000][consecutive];
  let minimum=evidence.retry_not_before?COOLDOWN_MS:fallback;
  // The gateway can repeat a very short, unclassified Retry-After even
  // when the same account has refused many distinct jobs without producing
  // a single valid receipt. Only lengthen that ambiguous short hint after
  // repeated genuine refusals since the latest successful exact connection.
  // Never override a longer or documented provider reset; no new attempt
  // ceiling, route ban, model fallback, or replay is introduced.
  if(evidence.limit_source==='unknown'&&evidence.hint_kind==='gateway_retry_after'&&evidence.retry_not_before<=now+COOLDOWN_MS&&consecutive>=3){
   const streak=await db.prepare(`SELECT COUNT(*) n FROM hud_hosted_workforce_rejections r
    WHERE r.provider=? AND r.connection_id=? AND r.rejected_at BETWEEN ? AND ?
      AND r.rejected_at>COALESCE((SELECT MAX(u.recorded_at) FROM hud_hosted_workforce_usage u
       JOIN hud_hosted_workforce_claims prior ON prior.job_id=u.job_id
       WHERE u.provider=? AND prior.connection_id=? AND u.recorded_at<=?),0)`)
    .bind(c.provider,c.connection_id,now-6*3600000,now,c.provider,c.connection_id,now).first();
   if(Number.isSafeInteger(streak?.n)&&streak.n>=3)minimum=streak.n>=5?30*60000:10*60000;
  }
  const cooldownUntil=Math.max(now+minimum,evidence.retry_not_before||0);
  const reject=db.prepare(`INSERT INTO hud_hosted_workforce_rejections(job_id,route,provider,connection_id,rejected_at,cooldown_until,rerouted)
    SELECT job_id,route,provider,connection_id,?,?,0 FROM hud_hosted_workforce_claims
    WHERE job_id=? AND lease_digest=? AND authorized_at IS NOT NULL AND expires_at>?
    AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE id=? AND state='running')`).bind(now,cooldownUntil,c.job_id,oldDigest,now,c.job_id);
  const change=next?db.prepare(`UPDATE hud_hosted_workforce_claims SET lease_digest=?,expires_at=?,route=?,provider=?,actual_model=?,connection_id=?,authorized_at=NULL
    WHERE job_id=? AND lease_digest=? AND authorized_at IS NOT NULL AND changes()=1
    AND (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
    AND ${attemptCount(jobDaily===PRIORITY_DAILY?'1':'0')}<?
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_provider_pause_state WHERE provider=?)
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_kilo_pause WHERE provider=?)
     AND NOT EXISTS(SELECT 1 FROM hud_hosted_requesty_pause WHERE provider=?)
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs c WHERE c.state='running' AND (c.provider=? OR c.connection_id=?))
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_holds WHERE connection_id=? AND cooldown_until>?)
    AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE id=? AND state='running')
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_claims other JOIN hud_cloud_workforce_jobs j ON j.id=other.job_id
      WHERE j.state='running' AND other.job_id<>hud_hosted_workforce_claims.job_id AND (other.provider=? OR other.connection_id=?))`)
    .bind(nextDigest,expires,next.route,next.provider,next.actual_model,next.connection_id,c.job_id,oldDigest,now-DAY,now-DAY,jobDaily,next.provider,next.provider,next.provider,next.provider,next.connection_id,next.connection_id,now,c.job_id,next.provider,next.connection_id):null;
  const mark=next?db.prepare(`UPDATE hud_hosted_workforce_rejections SET rerouted=1 WHERE job_id=? AND route=? AND changes()=1`).bind(c.job_id,c.route):null;
  const finish=db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=?,error_code='chat_rate_limited'
    WHERE id=? AND state='running' AND EXISTS(SELECT 1 FROM hud_hosted_workforce_claims WHERE job_id=? AND lease_digest=?)
    AND EXISTS(SELECT 1 FROM hud_hosted_workforce_rejections WHERE job_id=? AND route=?)`).bind(now,c.job_id,c.job_id,oldDigest,c.job_id,c.route);
  // Immutable metadata keyed by the attempt, so a scoped requeue cannot erase it.
  const evidenceWrite=db.prepare(`INSERT OR IGNORE INTO hud_hosted_rate_limit_evidence(job_id,lease_digest,rejected_at,limit_source,retry_not_before,hint_kind)
   SELECT job_id,?,rejected_at,?,?,? FROM hud_hosted_workforce_rejections
   WHERE job_id=? AND route=? AND rejected_at=?`).bind(oldDigest,evidence.limit_source,evidence.retry_not_before,evidence.hint_kind,c.job_id,c.route,now);
  const batch=await db.batch(next?[reject,change,mark,finish,evidenceWrite]:[reject,finish,evidenceWrite]);
  if(batch[0].meta?.changes!==1)return value(409,{error:'rate_limit_already_recorded'});
  if(!next||batch[1].meta?.changes!==1)return value(200,{job:null,state:'rate_limited'});
  const j=await db.prepare("SELECT prompt,employee FROM hud_cloud_workforce_jobs WHERE id=? AND state='running'").bind(c.job_id).first();
  if(!j)return value(503,{error:'retry_claim_unconfirmed'});
  return value(200,{state:'rotated',job:{id:c.job_id,employee:j.employee,prompt:j.prompt,lease_token:nextToken,route:next,expires_at:expires}});
 }catch{return value(503,{error:'rate_limit_receipt_unconfirmed'});}
}
export async function finishHosted(env,body,now=Date.now()){
 const db=env.DB;
 try{
  const c=await findLease(db,body,now);
  if(!c||!n(c.authorized_at)||!c.authorized_at)return value(409,{error:'lease_expired_or_unauthorized'});
  if(body.state!=='complete'){
   if(!['failed','uncertain'].includes(body.state)||!['chat_upstream_failed','chat_upstream_unavailable','chat_rate_limited','response_too_large','invalid_receipt'].includes(body.error))return value(400,{error:'invalid_result'});
   const r=await db.prepare(`UPDATE hud_cloud_workforce_jobs SET state=?,finished_at=?,error_code=?
    WHERE id=? AND state='running' AND EXISTS(SELECT 1 FROM hud_hosted_workforce_claims
      WHERE job_id=? AND lease_digest=? AND authorized_at=? AND expires_at>?)`)
    .bind(body.state,now,body.error,c.job_id,c.job_id,c.lease_digest,c.authorized_at,now).run();
   return value(r.meta?.changes===1?200:409,{accepted:r.meta?.changes===1});
  }
  if(body.provider!==c.provider||body.actual_model!==c.actual_model||body.requested_model!==c.route||
    !n(body.tokens_input)||body.tokens_input<1||!n(body.tokens_output)||body.tokens_output<1||
    body.cost_usd!==0||typeof body.request_id!=='string'||! /^[a-zA-Z0-9._:-]{1,160}$/.test(body.request_id)||
    typeof body.output!=='string'||!body.output.trim()||body.output.length>12000||!validBazaarResult(body,c.authorized_at,now)||!validKiloResult(body,c.job_id,c.authorized_at,now)||!validRequestyResult(body,c.job_id,c.connection_id,c.authorized_at,now)||!validOrcaResult(body,c.job_id,c.connection_id,c.authorized_at,now))return value(400,{error:'invalid_exact_receipt'});
  const digest=await hash(body.output);
  if(c.job_id===NATIVE_TOOL_JOB_ID&&(c.route!=='groq/openai/gpt-oss-20b'||!parseNativeToolCall(body.output)))return value(400,{error:'invalid_exact_receipt'});
  if(DIRECT_NATIVE_JOB.test(c.job_id)){const stage=await db.prepare('SELECT j.prompt FROM hud_cloud_workforce_jobs j JOIN hud_native_direct_source_stages n ON n.stage_job_id=j.id WHERE j.id=?').bind(c.job_id).first();const pin=parseNativeDirectInitial(stage?.prompt);if(c.route!=='groq/openai/gpt-oss-20b'||!pin||!parseNativeDirectReceipt(body.output,pin.path))return value(400,{error:'invalid_exact_receipt'});}
  if(NATIVE_TERMINAL_JOB.test(c.job_id)){const stage=await db.prepare('SELECT j.prompt,n.operation FROM hud_cloud_workforce_jobs j JOIN hud_native_terminal_requests_v2 n ON n.job_id=j.id WHERE j.id=?').bind(c.job_id).first();if(c.route!=='groq/openai/gpt-oss-20b'||parseNativeTerminalPrompt(stage?.prompt)!==stage?.operation||!parseNativeTerminalReceipt(body.output,stage?.operation))return value(400,{error:'invalid_exact_receipt'});}
  if(NATIVE_PYTHON_JOB.test(c.job_id)){const n=await db.prepare('SELECT j.prompt,n.artifact_type FROM hud_cloud_workforce_jobs j JOIN hud_native_python_requests n ON n.job_id=j.id WHERE j.id=?').bind(c.job_id).first();const call=parseNativePythonReceipt(body.output,n?.artifact_type);if(parseNativePythonPrompt(n?.prompt)?.artifact_type!==n?.artifact_type||!call||!nativePythonReceiptRouteAllowed(n?.prompt,call,c.provider,c.route,c.actual_model,body.request_id))return value(400,{error:'invalid_exact_receipt'});}
  const error=(NATIVE_PYTHON_JOB.test(c.job_id)||NATIVE_TERMINAL_JOB.test(c.job_id)||DIRECT_NATIVE_JOB.test(c.job_id)||c.job_id===NATIVE_TOOL_JOB_ID)?'native_tool_call_recorded':c.job_id.startsWith('wr-')?walterVerdict(body.output):null;
  // The lease may rotate while the output is being hashed or reviewed.
  // Tie the actual state change and receipt to the exact authorized attempt,
  // not merely to a still-running job with the same ID.
  const a=db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='needs_review',finished_at=?,actual_model=?,output=?,output_sha256=?,error_code=?
    WHERE id=? AND state='running' AND EXISTS(SELECT 1 FROM hud_hosted_workforce_claims
     WHERE job_id=? AND lease_digest=? AND authorized_at=? AND expires_at>?)
    ${bazaarReceiptUnusedSql}
    ${kiloReceiptUnusedSql}
    ${requestyReceiptUnusedSql}
    ${orcaReceiptUnusedSql}`)
    .bind(now,c.actual_model,body.output,digest,error,c.job_id,c.job_id,c.lease_digest,c.authorized_at,now,...bazaarReceiptUnusedArgs(body),...kiloReceiptUnusedArgs(body),...requestyReceiptUnusedArgs(body),...orcaReceiptUnusedArgs(body));
  const b=db.prepare(`INSERT INTO hud_hosted_workforce_usage(job_id,output_sha256,provider,requested_model,actual_model,tokens_input,tokens_output,recorded_at,request_id,cost_usd)
   SELECT id,output_sha256,?,?,?,?,?,?,?,0 FROM hud_cloud_workforce_jobs WHERE id=? AND state='needs_review' AND output_sha256=? AND finished_at=? AND changes()=1`)
   .bind(c.provider,c.route,c.actual_model,body.tokens_input,body.tokens_output,now,body.request_id,c.job_id,digest,now);
  const bazaarWrite=c.provider===BAZAAR_PROVIDER?db.prepare(`INSERT INTO hud_hosted_bazaarlink_receipts(receipt_sha256,kind,job_id,output_sha256,tokens_input,tokens_output,cost_usd,observed_at,recorded_at)
   SELECT ?,'employee',job_id,output_sha256,tokens_input,tokens_output,0,?,? FROM hud_hosted_workforce_usage
    WHERE job_id=? AND output_sha256=? AND recorded_at=? AND changes()=1`)
    .bind(body.bazaar_receipt.receipt_sha256,body.bazaar_receipt.observed_at,now,c.job_id,digest,now):null;
  let review=null;try{review=await prepareWalterReview(env,c.job_id,body.output,digest,now);}catch{}
  const kiloWrite=c.provider===KILO_PROVIDER?db.prepare(`INSERT INTO hud_hosted_kilo_receipts(receipt_sha256,job_id,output_sha256,tokens_input,tokens_output,cost_usd,observed_at,recorded_at)
   SELECT ?,job_id,output_sha256,tokens_input,tokens_output,0,?,? FROM hud_hosted_workforce_usage WHERE job_id=? AND output_sha256=? AND recorded_at=? AND changes()=1`)
   .bind(body.kilo_receipt.receipt_sha256,body.kilo_receipt.observed_at,now,c.job_id,digest,now):null;
  const writes=[a,b,...(bazaarWrite?[bazaarWrite]:[]),...(kiloWrite?[kiloWrite]:[])],r=await db.batch([...writes,...(review?[review]:[])]);
  if(r[0].meta?.changes===0)return value(409,{accepted:false,error:'lease_changed_before_result'});
  const accepted=r.slice(0,writes.length).every(x=>x.meta?.changes===1);
  // A saved source author result without an independent review row needs
  // the existing patch lane to verify/recover it now, not at the next cron.
  const sourceRepairPending=accepted&&/^gc-patch-src-[a-f0-9]{40}$/.test(c.job_id)&&(!review||r[writes.length]?.meta?.changes!==1);
  return value(accepted?200:503,{accepted,...(sourceRepairPending?{source_repair_pending:true}:{})});
 }catch{return value(503,{error:'result_unconfirmed'});}
}


// Owner route only, after explicit acknowledgment of the unknown result.
// This is NOT a model result, human PASS, retry, refund, or STOP override.
export async function closeHostedUncertain(db,id,now=Date.now()){
 if(!ID.test(id||'')||!n(now)||!now)return value(400,{error:'invalid_uncertain_job'});
 try{
  const a=db.prepare(`INSERT INTO hud_hosted_uncertain_closures
    (job_id,closed_at,original_state,original_error_code,original_finished_at,original_authorized_at)
    SELECT j.id,?,j.state,j.error_code,j.finished_at,c.authorized_at
    FROM hud_cloud_workforce_jobs j JOIN hud_hosted_workforce_claims c ON c.job_id=j.id
    WHERE j.id=? AND j.state IN ('running','uncertain') AND j.human_review='not_recorded'
      AND j.output IS NULL AND j.output_sha256 IS NULL AND j.actual_model IS NULL
      AND c.authorized_at>0 AND (j.finished_at IS NULL OR j.finished_at>=c.authorized_at) AND c.expires_at<=?
      AND (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=0
      AND (SELECT active FROM hud_cloud_workforce_series WHERE id=1)=0
      AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id)
      AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_usage u WHERE u.job_id=j.id)
      AND NOT EXISTS(SELECT 1 FROM hud_hosted_uncertain_closures r WHERE r.job_id=j.id)`).bind(now,id,now);
  const b=db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=COALESCE(finished_at,?),error_code='owner_closed_unknown_result'
    WHERE id=? AND state IN ('running','uncertain') AND changes()=1
      AND EXISTS(SELECT 1 FROM hud_hosted_uncertain_closures WHERE job_id=? AND closed_at=?)`).bind(now,id,id,now);
  const result=await db.batch([a,b]);
  if(result[0].meta?.changes!==1||result[1].meta?.changes!==1)return value(409,{error:'stopped_expired_uncertain_hosted_job_required'});
  return value(200,{job_id:id,state:'failed',inference_outcome:'unknown',closed_at:now,replayed:false,stop_preserved:true});
 }catch{return value(503,{error:'uncertain_closure_unconfirmed'});}
}

// Exact automatic public campaign parents and their own independent reviews
// have the same definitive 429 proof requirements as canonical objectives.
const campaignRetrySql=j=>`(${nativeBazaarJobSql(j)} OR EXISTS(SELECT 1 FROM hud_supervisor_reviews sr JOIN hud_cloud_workforce_jobs p ON p.id=sr.parent_job_id WHERE sr.reviewer_id=${j}.id AND ${j}.id='wr-'||p.id AND ${nativeBazaarJobSql('p')}))`;
const scopedRetryPredicates=(now,release)=>[
 initialBusinessProjectSql('j.id'),clientOperationsDispatchSql('j.id',now),
 objectiveAdmissionSql('j.id',now,release||''),objectiveDispatchSql('j.id',now),
 `(NOT ${campaignRetrySql('j')} OR (${supervisorAdmissionSql('j.id',now)} AND ${supervisorDispatchSql('j.id',now)}))`
];
export async function findDueScopedRejection(db,now,approvedAt,release=null,canUse=null){
 if(!Number.isSafeInteger(approvedAt))return null;
 const candidates=(await db.prepare(`SELECT j.id,j.prompt,j.employee,j.kind,j.task_id,c.lease_digest,c.route,c.provider,c.connection_id,(SELECT parent_provider FROM hud_supervisor_reviews sr WHERE sr.reviewer_id=j.id) AS parent_provider FROM hud_cloud_workforce_jobs j
 JOIN hud_hosted_workforce_claims c ON c.job_id=j.id
 JOIN hud_hosted_workforce_rejections r ON r.job_id=j.id AND r.route=c.route
 WHERE (j.id LIKE 'gc-patch-src-%' OR j.id LIKE 'wr-gc-patch-src-%' OR (j.id LIKE 'gc-native-src-%' AND EXISTS(SELECT 1 FROM hud_native_direct_source_stages n JOIN hud_direct_source_requests a ON a.id=n.request_id AND a.job_id=j.id AND a.state='queued' WHERE n.stage_job_id=j.id AND n.continuation_job_id IS NULL AND a.expires_at>?)) OR j.id IN ('gc-biz-client-operations-intake-v1','gc-biz-client-operations-delivery-v1') OR ((j.id LIKE 'gc-objective-%' OR ${campaignRetrySql('j')})
 AND EXISTS(SELECT 1 FROM hud_hosted_rate_limit_evidence e WHERE e.job_id=j.id AND e.lease_digest=c.lease_digest AND e.rejected_at=r.rejected_at))) AND j.created_at>=? AND j.state='failed'
 AND j.error_code='chat_rate_limited' AND j.output IS NULL AND j.human_review='not_recorded'
 AND c.authorized_at IS NOT NULL AND r.rerouted=0 AND r.cooldown_until<=?
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id)
 AND NOT EXISTS(SELECT 1 FROM hud_direct_source_attempt_outcomes o WHERE o.job_id=j.id)
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
 AND instr(j.prompt,?)=0
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs parent WHERE parent.id=j.task_id
   AND parent.id<>j.id AND instr(parent.prompt,?)>0)
 AND (SELECT COUNT(*) FROM (
   SELECT lease_digest FROM hud_hosted_retry_history WHERE job_id=j.id
   UNION SELECT lease_digest FROM hud_hosted_rate_limit_evidence WHERE job_id=j.id
   UNION SELECT c.lease_digest
 ))<3
 AND (SELECT COUNT(*) FROM hud_hosted_retry_history WHERE job_id=j.id)<2
 AND r.rejected_at + CASE WHEN EXISTS(SELECT 1 FROM hud_hosted_retry_history WHERE job_id=j.id)
 THEN 900000 ELSE 300000 END<=?
 ORDER BY r.rejected_at,j.id`).bind(now,approvedAt,now,RETIRED_MOBILE_MATRIX_OBJECTIVE,RETIRED_MOBILE_MATRIX_OBJECTIVE,now).all()).results||[];
 // D1's parser has a smaller expression limit than local SQLite. Select
 // definitive rejected candidates first, then evaluate each scope predicate
 // independently. This is only read selection; the write repeats all checks.
 for(const candidate of candidates){
  let allowed=true;
  for(const predicate of scopedRetryPredicates(now,release)){
   if(!await db.prepare('SELECT 1 FROM hud_cloud_workforce_jobs j WHERE j.id=? AND ('+predicate+')').bind(candidate.id).first()){allowed=false;break;}
  }
  if(allowed&&(!canUse||await canUse(candidate)))return candidate;
 }
 return null;
}
export async function retryScopedRejection(db,now,approvedAt,eligible,release=null){
 // Requeue only if an independently admitted, ready route would be usable
 // after removing this specific expired terminal rejection. Keep all earlier
 // rotated rejections and other active account holds. No new provider proof.
 if(!Array.isArray(eligible)||!eligible.length)return;
 // A cooling/incapable first historical assignment must not prevent a
 // later independently runnable exact rejected job from recovering.
 let ready=null;
 const prior=await findDueScopedRejection(db,now,approvedAt,release,async prior=>{
  const id=prior.id;
  const rows=(await db.prepare(`SELECT job_id,route,provider,connection_id FROM hud_hosted_workforce_rejections
  WHERE (cooldown_until>? OR job_id=?) AND NOT (job_id=? AND route=? AND rerouted=0 AND cooldown_until<=?)
  UNION ALL SELECT '' AS job_id,route,provider,connection_id FROM hud_hosted_chat_holds WHERE cooldown_until>?`)
  .bind(now,id,id,prior.route,now,now).all()).results||[];
 const nativeDirect=NATIVE_PYTHON_JOB.test(id)||NATIVE_TERMINAL_JOB.test(id)||DIRECT_NATIVE_JOB.test(id)||id.startsWith('gc-patch-src-')&&prior.prompt.includes('\"native_direct_source_v2\":true');
 const publicReview=publicCampaignReviewId(id)&&!!await db.prepare('SELECT 1 WHERE '+publicCampaignReviewScopeSql('?')).bind(id).first();
 const orcaEligible=eligible.some(p=>p.provider===ORCA_PROVIDER)&&orcaPublicJob(id)&&!!await db.prepare('SELECT 1 FROM hud_cloud_workforce_jobs j WHERE j.id=? AND '+orcaPinnedSourceJobSql('j.id')).bind(id).first();
 const strict=await strictIndependentReviewer(db,prior),parentProvider=strict?await priorReviewProvider(db,prior):prior.parent_provider;
 if(strict&&!parentProvider)return false;
 ready=eligible.find(p=>baseRouteCapability(prior,p)&&(p.route!==OPENROUTER_GLM_ROUTE||publicReview)&&(!parentProvider||p.provider!==parentProvider)&&(p.provider!==KILO_PROVIDER||kiloPublicJob(id))&&(p.provider!==REQUESTY_PROVIDER||requestyPublicJob(id))&&(p.provider!==ORCA_PROVIDER||orcaEligible)&&(p.provider!==CLOD_PROVIDER&&!isOpenRouterExtraRoute(p.route)||clodPublicJob(id)||isPublicCampaignNativeJobId(id)||publicReview)&&(!nativeDirect||p.route==='groq/openai/gpt-oss-20b'||isStaticNativePythonJob({id,prompt:prior.prompt})&&nativePythonRouteAllowed({id,prompt:prior.prompt},p))&&!rows.some(r=>r.connection_id===p.connection_id||r.route===p.route||(r.job_id===id&&r.provider===p.provider)));

  return !!ready;
 });
 if(!prior||!ready)return;
 const {id,lease_digest:key}=prior;
 const batchId=token(),predicates=scopedRetryPredicates(now,release);
 const gates=predicates.map((condition,index)=>db.prepare(`INSERT INTO hud_hosted_workforce_batch_checks(batch_id,gate_no)
  SELECT ?,? FROM hud_cloud_workforce_jobs j JOIN hud_hosted_workforce_claims c ON c.job_id=j.id
  WHERE j.id=? AND c.lease_digest=? AND j.state='failed' AND (${condition})`).bind(batchId,index,id,key));
 await db.batch([...gates,
  db.prepare(`INSERT OR IGNORE INTO hud_hosted_retry_history
   SELECT c.job_id,c.lease_digest,c.route,c.provider,c.connection_id,c.actual_model,c.authorized_at,
    c.expires_at,r.rejected_at,r.cooldown_until,?
   FROM hud_hosted_workforce_claims c JOIN hud_hosted_workforce_rejections r ON c.job_id=r.job_id AND r.route=c.route
   JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id
   WHERE c.job_id=? AND c.lease_digest=? AND j.state='failed' AND j.error_code='chat_rate_limited'
    AND (SELECT COUNT(*) FROM hud_hosted_workforce_batch_checks WHERE batch_id=?)=?
    AND ((j.id NOT LIKE 'gc-objective-%' AND NOT ${campaignRetrySql('j')}) OR (
      EXISTS(SELECT 1 FROM hud_hosted_rate_limit_evidence e WHERE e.job_id=j.id AND e.lease_digest=c.lease_digest AND e.rejected_at=r.rejected_at)
      AND ${attemptCount()}<${MAX_DAILY}))
    AND instr(j.prompt,?)=0 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs parent
      WHERE parent.id=j.task_id AND parent.id<>j.id AND instr(parent.prompt,?)>0)
    AND (SELECT COUNT(*) FROM (
      SELECT lease_digest FROM hud_hosted_retry_history WHERE job_id=j.id
      UNION SELECT lease_digest FROM hud_hosted_rate_limit_evidence WHERE job_id=j.id
      UNION SELECT c.lease_digest
    ))<3
    AND (SELECT COUNT(*) FROM hud_hosted_retry_history WHERE job_id=j.id)<2
    AND EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
    AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at=? AND expires_at>?)
    AND r.rerouted=0 AND r.cooldown_until<=?
    AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage WHERE job_id=j.id)
    AND NOT EXISTS(SELECT 1 FROM hud_direct_source_attempt_outcomes o WHERE o.job_id=j.id)
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_rejections other
      WHERE (other.cooldown_until>? OR other.job_id=?)
      AND NOT (other.job_id=? AND other.route=? AND other.rerouted=0 AND other.cooldown_until<=?)
      AND (other.connection_id=? OR other.route=? OR (other.job_id=? AND other.provider=?)))`)
    .bind(now,id,key,batchId,gates.length,now-DAY,now-DAY,RETIRED_MOBILE_MATRIX_OBJECTIVE,RETIRED_MOBILE_MATRIX_OBJECTIVE,approvedAt,now,now,
      now,id,id,prior.route,now,ready.connection_id,ready.route,id,ready.provider),
  db.prepare(`DELETE FROM hud_hosted_workforce_rejections WHERE job_id=? AND rerouted=0 AND changes()=1
   AND route=(SELECT route FROM hud_hosted_workforce_claims WHERE job_id=?)`).bind(id,id),
  db.prepare('DELETE FROM hud_hosted_workforce_claims WHERE job_id=? AND lease_digest=? AND changes()=1').bind(id,key),
  db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='queued',started_at=NULL,finished_at=NULL,error_code=NULL
   WHERE id=? AND changes()=1`).bind(id),
  db.prepare('DELETE FROM hud_hosted_workforce_batch_checks WHERE batch_id=?').bind(batchId)
 ]);
}
