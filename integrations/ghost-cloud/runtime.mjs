// Runtime secrets and eligibility evidence are trusted operator configuration, never job input.
export const PROVIDERS = Object.freeze({
 groq: ['https://api.groq.com/openai/v1/chat/completions', 'GROQ_API_KEY'],
 gemini: ['https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', 'GEMINI_API_KEY'],
 'cloudflare-ai': [null, 'CLOUDFLARE_AI_API_KEY'],
 mistral: ['https://api.mistral.ai/v1/chat/completions', 'MISTRAL_API_KEY'],
 nvidia: ['https://integrate.api.nvidia.com/v1/chat/completions', 'NVIDIA_API_KEY'],
 openrouter: ['https://openrouter.ai/api/v1/chat/completions', 'OPENROUTER_API_KEY'],
 sambanova: ['https://api.sambanova.ai/v1/chat/completions', 'SAMBANOVA_API_KEY'],
 cohere: ['https://api.cohere.ai/compatibility/v1/chat/completions', 'COHERE_API_KEY'],
 huggingface: ['https://router.huggingface.co/v1/chat/completions', 'HUGGINGFACE_API_KEY'],
});
const ROLES = new Set(['Walter','Mike','Jane','Jesse','Gale','Gus','Saul','Hank']);
const KINDS = new Set(['checklist','plan','code_review','research']);
// Defaults are task affinities, not claims about live model quality. A trusted
// operator can override priorities per pinned route. No round robin, random
// selection, paid fallback, or job-controlled provider/model ID.
const KIND_PROVIDER_PRIORITY=Object.freeze({
 plan:['gemini','mistral','openrouter','groq','nvidia','cohere','sambanova','cloudflare-ai','huggingface'],
 research:['gemini','mistral','cohere','openrouter','nvidia','groq','sambanova','huggingface','cloudflare-ai'],
 code_review:['mistral','groq','nvidia','openrouter','gemini','cloudflare-ai','sambanova','huggingface','cohere'],
 checklist:['cloudflare-ai','groq','gemini','sambanova','mistral','nvidia','cohere','openrouter','huggingface']
});
const DAY = 86400000;
const validId = s => typeof s === 'string' && /^[a-z0-9][a-z0-9-]{0,149}$/.test(s);
const bytes = s => new TextEncoder().encode(s).byteLength;
const positive = (n, max) => Number.isSafeInteger(n) && n > 0 && n <= max;
const run = (db, sql, ...args) => db.prepare(sql).bind(...args);

export function validateJob(j) {
 if (!j || Object.keys(j).some(k => !['id','employee','task_id','kind','title','prompt','source_commit','data_class'].includes(k)) ||
     !validId(j.id) || !validId(j.task_id) || !ROLES.has(j.employee) || !KINDS.has(j.kind) ||
     j.data_class !== 'public_repository' || !/^[a-f0-9]{40}$/.test(j.source_commit || '') ||
     typeof j.title !== 'string' || !j.title.trim() || j.title.length > 160 || /[\x00-\x1f]/.test(j.title) ||
     typeof j.prompt !== 'string' || !j.prompt.trim() || bytes(j.prompt) > 14500) throw Error('invalid_job');
 return j;
}

// Catalog identifiers are not necessarily executable chat model IDs.
// Reject known mismatches before either a normal job OR a one-time canary.
// This checks provider API shape only; it never verifies cost, quota or rights.
export function modelEndpointCompatibility(provider, model) {
 if (provider==='gemini' && model.startsWith('models/'))
  return 'provider_model_id_mismatch';
 if (provider==='cloudflare-ai' && !/^@cf\/[a-zA-Z0-9][a-zA-Z0-9_./-]{1,180}$/.test(model))
  return 'provider_model_id_mismatch';
 return null;
}

export function eligibility(provider, cfg, env, now) {
 if (!Object.hasOwn(PROVIDERS, provider)) return 'unknown_provider';
 if (!cfg || cfg.enabled !== true) return 'not_configured';
 if (typeof env[PROVIDERS[provider][1]] !== 'string' || env[PROVIDERS[provider][1]].length < 16) return 'missing_secret';
 if (typeof cfg.model !== 'string' || !/^[a-zA-Z0-9@][a-zA-Z0-9_./:@-]{0,199}$/.test(cfg.model) || /(^|[/:-])(auto|latest)([/:-]|$)/i.test(cfg.model)) return 'unpinned_model';
 const modelMismatch=modelEndpointCompatibility(provider,cfg.model);
 if(modelMismatch)return modelMismatch;
 if (cfg.zero_cost !== true || cfg.commercial_use !== true || !/^[a-f0-9]{64}$/.test(cfg.evidence_sha256 || '')) return 'eligibility_unverified';
 if (!Number.isSafeInteger(cfg.verified_at) || cfg.verified_at > now || now - cfg.verified_at > DAY ||
     !Number.isSafeInteger(cfg.valid_until) || cfg.valid_until <= now || cfg.valid_until > cfg.verified_at + DAY) return 'eligibility_expired';
 if (!Number.isSafeInteger(cfg.canary_at) || cfg.canary_at < cfg.verified_at || cfg.canary_at > now || !/^[a-f0-9]{64}$/.test(cfg.canary_sha256 || '')) return 'canary_unverified';
 if (!validId(cfg.pool) || !positive(cfg.requests_per_day,144) || !positive(cfg.tokens_per_day,10000000) ||
     !positive(cfg.min_interval_ms,DAY) || !positive(cfg.max_input_bytes,14500) || !positive(cfg.max_output_tokens,2400) ||
     !Array.isArray(cfg.roles) || !cfg.roles.length || cfg.roles.some(r => !ROLES.has(r)) ||
     !Array.isArray(cfg.kinds) || !cfg.kinds.length || cfg.kinds.some(k => !KINDS.has(k))) return 'invalid_limits';
 if (cfg.routing_priority!==undefined&&(!cfg.routing_priority||typeof cfg.routing_priority!=='object'||
     Array.isArray(cfg.routing_priority)||Object.entries(cfg.routing_priority).some(([kind,score])=>
       !KINDS.has(kind)||!Number.isInteger(score)||score<0||score>100))) return 'invalid_routing_priority';
 if (provider === 'cloudflare-ai' && !/^[a-f0-9]{32}$/.test(env.CLOUDFLARE_ACCOUNT_ID || '')) return 'missing_account';
 if (provider === 'openrouter' && !cfg.model.endsWith(':free')) return 'paid_route_denied';
 // Pin an HF upstream too: its default router can silently change provider.
 if (provider === 'huggingface' && !/:[a-z0-9-]+$/.test(cfg.model)) return 'unpinned_upstream';
 return null;
}

export function rankProvidersForJob(job,config,env,now,used=new Set()){
 if(!job||!ROLES.has(job.employee)||!KINDS.has(job.kind)||
    !Number.isSafeInteger(job.input_bytes)||job.input_bytes<1)return [];
 const preferences=KIND_PROVIDER_PRIORITY[job.kind];
 return Object.keys(PROVIDERS).filter(provider=>{
  const cfg=config[provider];
  return !used.has(provider)&&!eligibility(provider,cfg,env,now)&&
    cfg.roles.includes(job.employee)&&cfg.kinds.includes(job.kind)&&job.input_bytes<=cfg.max_input_bytes;
 }).sort((a,b)=>{
  const rank=provider=>config[provider].routing_priority?.[job.kind]??90-preferences.indexOf(provider)*10;
  return rank(b)-rank(a)||preferences.indexOf(a)-preferences.indexOf(b)||a.localeCompare(b);
 });
}

export function requestFor(provider, cfg, env, prompt) {
 const [url,key] = PROVIDERS[provider];
 const endpoint = url || `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/v1/chat/completions`;
 const body = {model:cfg.model, messages:[{role:'user',content:prompt}], max_tokens:cfg.max_output_tokens, stream:false};
 if (provider === 'openrouter') body.provider = {allow_fallbacks:false, require_parameters:true, max_price:{prompt:0,completion:0}};
 return [endpoint,{method:'POST',redirect:'manual',headers:{Authorization:`Bearer ${env[key]}`,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(45000)}];
}

async function boundedJson(response) {
 if (!response.body) throw Error('invalid_response');
 const reader=response.body.getReader(), chunks=[]; let total=0;
 try { for (;;) {const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>131072)throw Error('oversized_response');chunks.push(value);} }
 finally {await reader.cancel().catch(()=>{});}
 const all=new Uint8Array(total);let offset=0;for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.length;}
 return JSON.parse(new TextDecoder().decode(all));
}

// A provider-authenticated inference response may include the same account
// RPD headers as a catalog response. Never infer a quota from token usage,
// requested max_tokens, config limits, or an absent/malformed header.
function inferenceGroqRpd(headers, observedAt) {
 if(!headers || typeof headers.get!=='function' ||
    !Number.isSafeInteger(observedAt)||observedAt<=0)return null;
 const integer=name=>{
  const value=headers.get(name);
  return typeof value==='string' && /^(0|[1-9][0-9]{0,8})$/.test(value)?Number(value):null;
 };
 const limit=integer('x-ratelimit-limit-requests'),
       remaining=integer('x-ratelimit-remaining-requests'),
       reset=headers.get('x-ratelimit-reset-requests');
 if(limit===null||limit<1||remaining===null||remaining>limit||
    typeof reset!=='string'||reset.length>48)return null;
 const multiplier={d:86400000,h:3600000,m:60000,s:1000};
 const rank={d:4,h:3,m:2,s:1},matches=/(\d+(?:\.\d+)?)([dhms])/g;
 let match,end=0,lastRank=5,ms=0;
 while((match=matches.exec(reset))!==null){
  if(match.index!==end||rank[match[2]]>=lastRank)return null;
  ms+=Number(match[1])*multiplier[match[2]];
  end=matches.lastIndex;lastRank=rank[match[2]];
 }
 if(!end||end!==reset.length||ms<=0||ms>2*86400000||
    !Number.isFinite(ms)||!Number.isSafeInteger(observedAt+Math.ceil(ms)))return null;
 return {unit:'requests_per_day',used:limit-remaining,limit,remaining,
  resets_at:observedAt+Math.ceil(ms),observed_at:observedAt,
  source:'authenticated_groq_rpd_response_headers',scope:'provider_account'};
}

// Only paired Mistral minute-window headers from a model-specific inference.
// These do NOT establish billing, free-tier eligibility or any reset timestamp.
// The generic x-ratelimit-remaining header has ambiguous units and is ignored.
export function readMistralMinuteLimits(headers,model,observedAt) {
 if(!headers||typeof headers.get!=='function'||
    typeof model!=='string'||! /^[a-zA-Z0-9@][a-zA-Z0-9_./:@-]{0,199}$/.test(model)||
    !Number.isSafeInteger(observedAt)||observedAt<=0)return [];
 const integer=k=>{
  const v=headers.get(k);
  return typeof v==='string'&&/^(0|[1-9][0-9]{0,9})$/.test(v)?Number(v):null;
 };
 const pairs=[
  ['tokens','x-ratelimit-limit-tokens-minute','x-ratelimit-remaining-tokens-minute'],
  ['requests','x-ratelimit-limit-req-minute','x-ratelimit-remaining-req-minute']
 ];
 return pairs.flatMap(([unit,lim,rem])=>{
  const limit=integer(lim),remaining=integer(rem);
  if(limit===null||limit<=0||remaining===null||remaining>limit)return [];
  return [{model,unit,limit,used:limit-remaining,remaining,observed_at:observedAt,
   resets_at:null,source:'authenticated_mistral_inference_minute_headers',
   scope:'model_on_provider_account'}];
 });
}

export async function infer(provider,cfg,env,prompt,fetcher=(...args)=>globalThis.fetch(...args),now=Date.now()) {
 const denied=eligibility(provider,cfg,env,now);if(denied)throw Error(denied);
 if(bytes(prompt)>cfg.max_input_bytes)throw Error('input_too_large');
 try {
  const response=await fetcher(...requestFor(provider,cfg,env,prompt));
  const quota_observation=provider==='groq'&&(response.ok||response.status===429)?
   inferenceGroqRpd(response.headers,now):null;
  if(!response.ok){
   const raw=response.headers.get('Retry-After')?.trim();
   // Preserve a provider's full cooldown; numeric overflow is fail-closed.
   const delay=/^\d+$/.test(raw || '') ? Number(raw)*1000 : Date.parse(raw || '')-now;
   await response.body?.cancel();
   return {status:'failed',error_code:response.status===429?'rate_limited':response.status===401||response.status===403?'auth_rejected':'upstream_http',retry_after:response.status===429?Math.min(Number.MAX_SAFE_INTEGER,now+Math.max(60000,Number.isNaN(delay)?60000:delay)):null,...(quota_observation?{quota_observation}:{})};
  }
  const data=await boundedJson(response), choice=data.choices?.[0], text=choice?.message?.content;
  const usage=data.usage || {}, count=n=>Number.isSafeInteger(n)&&n>=0?n:null;
  const info={actual_model:typeof data.model==='string'&&data.model.length<=200?data.model:null,tokens_input:count(usage.prompt_tokens),tokens_output:count(usage.completion_tokens)};
  // Never attribute rate limits when the returned model differs from the pinned request.
  const rate_limit_observations=provider==='mistral'&&info.actual_model===cfg.model?
   readMistralMinuteLimits(response.headers,cfg.model,now):[];
  // HTTP 200 is not proof that a pinned free-only route was actually used.
  // A missing or different resolved model must never become a review-ready
  // draft, advance the successful-route receipt, or trigger a second request.
  if(info.actual_model!==cfg.model)return {...info,status:'failed',
   error_code:info.actual_model===null?'upstream_model_unverified':'upstream_model_mismatch',
   retry_after:null,...(quota_observation?{quota_observation}:{})};
  if(typeof text!=='string'||!text.trim()||bytes(text)>32768||choice.finish_reason!=='stop')return {...info,status:'failed',error_code:'incomplete_output',retry_after:null,
   ...(quota_observation?{quota_observation}:{}),...(rate_limit_observations.length?{rate_limit_observations}:{})};
  return {...info,status:'needs_review',error_code:null,output:text,retry_after:null,
   ...(quota_observation?{quota_observation}:{}),...(rate_limit_observations.length?{rate_limit_observations}:{})};
 } catch { return {status:'uncertain',error_code:'transport_or_response_failure',retry_after:null}; }
}

export async function claim(db,provider,cfg,now,jobId=null) {
 if(jobId!==null&&!validId(jobId))throw Error('invalid_claim_job_id');
 // One SQL write is the lock: UNIQUE(job_id) prevents replay; subqueries enforce
 // global, shared-account and provider admission even during overlapping ticks.
 const roles=JSON.stringify(cfg.roles), kinds=JSON.stringify(cfg.kinds), id=crypto.randomUUID();
 return await run(db,`INSERT INTO ghost_cloud_attempts(id,job_id,provider,model,pool,started_at,reserved_tokens,status)
 SELECT ?,j.id,?,?,?,?,j.input_bytes+?+256,'running' FROM ghost_cloud_jobs j
 WHERE (SELECT enabled FROM ghost_cloud_control WHERE id=1)=1
 AND j.employee IN (SELECT value FROM json_each(?)) AND j.kind IN (SELECT value FROM json_each(?)) AND j.input_bytes<=?
 AND (? IS NULL OR j.id=?)
 AND NOT EXISTS(SELECT 1 FROM ghost_cloud_attempts WHERE job_id=j.id)
 AND (SELECT count(*) FROM (SELECT started_at FROM ghost_cloud_attempts WHERE started_at>?
      UNION ALL SELECT started_at FROM ghost_cloud_owner_chat WHERE started_at>?))<144
 AND (SELECT count(*) FROM (SELECT started_at FROM ghost_cloud_attempts WHERE pool=? AND started_at>?
      UNION ALL SELECT started_at FROM ghost_cloud_owner_chat WHERE pool=? AND started_at>?))<?
 AND COALESCE((SELECT sum(reserved_tokens) FROM (
      SELECT reserved_tokens FROM ghost_cloud_attempts WHERE pool=? AND started_at>?
      UNION ALL SELECT reserved_tokens FROM ghost_cloud_owner_chat WHERE pool=? AND started_at>?)),0)+j.input_bytes+?+256<=?
 AND NOT EXISTS(SELECT 1 FROM ghost_cloud_attempts WHERE pool=? AND (status='running' OR started_at>? OR retry_after>?)
      UNION ALL SELECT 1 FROM ghost_cloud_owner_chat WHERE pool=? AND (status='running' OR started_at>? OR retry_after>?))
 AND (SELECT count(*) FROM ghost_cloud_attempts WHERE pool=? AND status IN ('failed','uncertain')
      AND started_at>COALESCE((SELECT max(started_at) FROM ghost_cloud_attempts WHERE pool=? AND status='needs_review'),0))<3
 AND (SELECT count(*) FROM ghost_cloud_owner_chat WHERE pool=? AND status IN ('failed','uncertain') AND started_at>?)<3
 ORDER BY j.created_at,j.id LIMIT 1 RETURNING *`,id,provider,cfg.model,cfg.pool,now,cfg.max_output_tokens,roles,kinds,cfg.max_input_bytes,jobId,jobId,
 now-DAY,now-DAY,cfg.pool,now-DAY,cfg.pool,now-DAY,cfg.requests_per_day,
 cfg.pool,now-DAY,cfg.pool,now-DAY,cfg.max_output_tokens,cfg.tokens_per_day,
 cfg.pool,now-cfg.min_interval_ms,now,cfg.pool,now-cfg.min_interval_ms,now,cfg.pool,cfg.pool,cfg.pool,now-3600000).first();
}

// Read only when an otherwise eligible route has no successful atomic claim.
// Reasons derive from the SAME durable constraints as claim(); they never
// license retries, reset a circuit, expose prompts, or relax provider limits.
async function diagnoseNoClaim(db,cfg,now) {
 const candidate=await run(db,`SELECT COUNT(*) n,MIN(j.input_bytes) min_bytes FROM ghost_cloud_jobs j
   WHERE j.employee IN (SELECT value FROM json_each(?))
     AND j.kind IN (SELECT value FROM json_each(?))
     AND j.input_bytes<=?
     AND NOT EXISTS(SELECT 1 FROM ghost_cloud_attempts a WHERE a.job_id=j.id)`,
   JSON.stringify(cfg.roles),JSON.stringify(cfg.kinds),cfg.max_input_bytes).first();
 if(!candidate?.n)return {reason:'no_matching_unattempted_job'};
 const globalCount=await run(db,'SELECT COUNT(*) n FROM (SELECT started_at FROM ghost_cloud_attempts WHERE started_at>? UNION ALL SELECT started_at FROM ghost_cloud_owner_chat WHERE started_at>?)',now-DAY,now-DAY).first();
 if(globalCount.n>=144)return {reason:'global_daily_safety_cap'};
 const pool=await run(db,`SELECT COUNT(*) n,COALESCE(SUM(reserved_tokens),0) reserved
   FROM (SELECT reserved_tokens FROM ghost_cloud_attempts WHERE pool=? AND started_at>?
   UNION ALL SELECT reserved_tokens FROM ghost_cloud_owner_chat WHERE pool=? AND started_at>?)`,
   cfg.pool,now-DAY,cfg.pool,now-DAY).first();
 if(pool.n>=cfg.requests_per_day)return {reason:'account_request_cap'};
 if(pool.reserved+candidate.min_bytes+cfg.max_output_tokens+256>cfg.tokens_per_day)
   return {reason:'account_reserved_token_cap'};
 const lock=await run(db,`SELECT
   COALESCE(SUM(CASE WHEN status='running' THEN 1 ELSE 0 END),0) running,
   MAX(CASE WHEN started_at>? THEN started_at ELSE NULL END) recent,
   MAX(CASE WHEN retry_after>? THEN retry_after ELSE NULL END) retry_until
   FROM (SELECT started_at,status,retry_after FROM ghost_cloud_attempts WHERE pool=?
   UNION ALL SELECT started_at,status,retry_after FROM ghost_cloud_owner_chat WHERE pool=?)`,
   now-cfg.min_interval_ms,now,cfg.pool,cfg.pool).first();
 if(lock.running>0)return {reason:'account_inflight_claim'};
 if(lock.recent!==null)return {reason:'account_minimum_interval',next_eligible_at:lock.recent+cfg.min_interval_ms};
 if(lock.retry_until!==null)return {reason:'account_retry_after',next_eligible_at:lock.retry_until};
 const circuit=await run(db,`SELECT COUNT(*) n FROM ghost_cloud_attempts
   WHERE pool=? AND status IN ('failed','uncertain')
   AND started_at>COALESCE((SELECT MAX(started_at) FROM ghost_cloud_attempts
     WHERE pool=? AND status='needs_review'),0)`,cfg.pool,cfg.pool).first();
 if(circuit.n>=3)return {reason:'failure_circuit_requires_review'};
 const manualCircuit=await run(db,"SELECT COUNT(*) n FROM ghost_cloud_owner_chat WHERE pool=? AND status IN ('failed','uncertain') AND started_at>?",cfg.pool,now-3600000).first();
 if(manualCircuit.n>=3)return {reason:'manual_failure_circuit'};
 return {reason:'claim_contention_or_unclassified_gate'};
}

// Read-only snapshot of provider admission and atomic claim gates.
// Evaluating a gate does not claim a job or prove live model availability.
export async function diagnosePending(env,now=Date.now()) {
 if(!env?.DB||!Number.isSafeInteger(now)||now<0)throw Error('diagnostics_unavailable');
 let config;
 try{config=JSON.parse(env.GHOST_FLEET_CONFIG||'{}');}
 catch{throw Error('invalid_fleet_config');}
 const control=await run(env.DB,'SELECT enabled FROM ghost_cloud_control WHERE id=1').first();
 const providers=[];
 for(const provider of Object.keys(PROVIDERS)){
  const cfg=config[provider],rejected=eligibility(provider,cfg,env,now);
  if(rejected){providers.push({provider,state:'ineligible',reason:rejected});continue;}
  if(control?.enabled!==1){providers.push({provider,state:'paused',reason:'global_stop'});continue;}
  const result=await diagnoseNoClaim(env.DB,cfg,now);
  const {reason,next_eligible_at}=result;
  // A read-only "open" SQL gate does not prove a claim will succeed under
  // contention or that inference would produce a complete response.
  providers.push({provider,
   state:reason==='claim_contention_or_unclassified_gate'?'claim_conditions_met_unverified':'blocked',
   reason:reason==='claim_contention_or_unclassified_gate'?'claim_conditions_met_unverified':reason,
   ...(Number.isSafeInteger(next_eligible_at)?{next_eligible_at}:{})
  });
 }
 return {source:'read_only_cloud_claim_gates',observed_at:now,providers};
}

export async function tick(env,fetcher=(...args)=>globalThis.fetch(...args),now=Date.now()) {
 const startedClock=Date.now();
 const db=env.DB; if(!db)throw Error('missing_database');
 // An interrupted request is uncertain, never returned to the ready queue.
 await run(db,"UPDATE ghost_cloud_attempts SET status='uncertain',error_code='interrupted_attempt',finished_at=? WHERE status='running' AND started_at<?",now,now-120000).run();
 if(!(await run(db,'SELECT enabled FROM ghost_cloud_control WHERE id=1').first())?.enabled)return {enabled:false,dispatched:0};
 let config;try{config=JSON.parse(env.GHOST_FLEET_CONFIG || '{}');}catch{throw Error('invalid_fleet_config');}
 // Every shared pool must use identical caps: a second connection cannot raise them.
 const pools=new Map(), denied={};
 for(const provider of Object.keys(PROVIDERS)){
  const cfg=config[provider],reason=eligibility(provider,cfg,env,now);if(reason){denied[provider]=reason;continue;}
  const limits=JSON.stringify([cfg.requests_per_day,cfg.tokens_per_day,cfg.min_interval_ms]);
  if(pools.has(cfg.pool)&&pools.get(cfg.pool)!==limits)throw Error('conflicting_pool_limits');pools.set(cfg.pool,limits);
 }
 let dispatched=0;
 const blocked={},used=new Set();
 const eligible=Object.keys(PROVIDERS).filter(p=>!denied[p]);
 // Filter out unrelated jobs in SQL before bounding the scan. This prevents
 // a backlog of incompatible roles from hiding actionable work.
 const candidates=eligible.length?(await run(db,`SELECT j.id,j.employee,j.kind,j.input_bytes
   FROM ghost_cloud_jobs j WHERE NOT EXISTS(SELECT 1 FROM ghost_cloud_attempts a WHERE a.job_id=j.id)
   AND EXISTS(SELECT 1 FROM json_each(?) r
     WHERE j.employee IN (SELECT value FROM json_each(r.value,'$.roles'))
       AND j.kind IN (SELECT value FROM json_each(r.value,'$.kinds'))
       AND j.input_bytes<=json_extract(r.value,'$.max_input_bytes'))
   ORDER BY j.created_at,j.id LIMIT 144`,
   JSON.stringify(eligible.map(p=>({roles:config[p].roles,kinds:config[p].kinds,max_input_bytes:config[p].max_input_bytes})))).all()).results:[];
 dispatchLoop: for(const candidate of candidates){
  if(used.size>=eligible.length)break;
  const ranked=rankProvidersForJob(candidate,config,env,now+(Date.now()-startedClock),used);
  for(const provider of ranked){
   const cfg=config[provider];
   // A blocked claim may select a different approved route BEFORE any model
   // call. Once a job has a durable claim, success or failure is final.
   const clock=now+(Date.now()-startedClock);
   if(eligibility(provider,cfg,env,clock))continue;
   if(!(await run(db,'SELECT enabled FROM ghost_cloud_control WHERE id=1').first())?.enabled)break dispatchLoop;
   const attempt=await claim(db,provider,cfg,clock,candidate.id);
   if(!attempt)continue;
   used.add(provider);
   const job=await run(db,'SELECT prompt FROM ghost_cloud_jobs WHERE id=?',attempt.job_id).first();
   // The prompt read can yield to STOP or let a free-only approval expire.
   // Recheck immediately before starting transport, with no intervening await.
   const control=await run(db,'SELECT enabled FROM ghost_cloud_control WHERE id=1').first();
   const requestClock=now+(Date.now()-startedClock);
   const preRequestError=control?.enabled!==1?'stopped_before_request':
    eligibility(provider,cfg,env,requestClock)||
    (typeof job?.prompt!=='string'||bytes(job.prompt)>cfg.max_input_bytes?'invalid_claimed_prompt':null);
   if(preRequestError){
    await run(db,"UPDATE ghost_cloud_attempts SET status='failed',error_code=?,finished_at=? WHERE id=? AND status='running'",preRequestError,requestClock,attempt.id).run();
    if(preRequestError==='stopped_before_request')break dispatchLoop;
    // A durable claim is terminal even when no provider request was sent.
    break;
   }
  const outcome=await infer(provider,cfg,env,job.prompt,fetcher,requestClock);dispatched++;
  await run(db,`UPDATE ghost_cloud_attempts SET status=?,error_code=?,actual_model=?,tokens_input=?,tokens_output=?,output=?,retry_after=?,finished_at=? WHERE id=? AND status='running'`,outcome.status,outcome.error_code,outcome.actual_model??null,outcome.tokens_input??null,outcome.tokens_output??null,outcome.output??null,outcome.retry_after??null,now+(Date.now()-startedClock),attempt.id).run();
  // Do not make an extra provider call: retain safely parsed account request
  // allowance from the inference response already used by this bounded job.
  // The optional existing Site quota migration may be absent; never let
  // telemetry failure erase the immutable private inference receipt.
  const q=provider==='groq'?outcome.quota_observation:null;
  if(q&&q.unit==='requests_per_day'&&q.source==='authenticated_groq_rpd_response_headers'){
   try {
    await run(db,`INSERT INTO ghost_cloud_provider_quota
     (provider,observed_at,unit,used,quota_limit,remaining,resets_at,source)
     VALUES(?,?,?,?,?,?,?,?)
     ON CONFLICT(provider) DO UPDATE SET
       observed_at=excluded.observed_at,unit=excluded.unit,
       used=excluded.used,quota_limit=excluded.quota_limit,
       remaining=excluded.remaining,resets_at=excluded.resets_at,
       source=excluded.source
     WHERE excluded.observed_at>=ghost_cloud_provider_quota.observed_at`,
     provider,q.observed_at,'requests',q.used,q.limit,q.remaining,q.resets_at,q.source).run();
   }catch{/* Missing optional private migration: leave quota unknown. */}
  }
  // Model-scoped minute rates are distinct from Groq's provider RPD table.
  // Never replay inference when the forward-only optional migration is absent.
  if(provider==='mistral'&&Array.isArray(outcome.rate_limit_observations)){
   for(const q of outcome.rate_limit_observations){
    if(q.model!==cfg.model||q.scope!=='model_on_provider_account'||
       q.source!=='authenticated_mistral_inference_minute_headers'||
       !['tokens','requests'].includes(q.unit)||
       !Number.isSafeInteger(q.observed_at)||q.observed_at<=0||
       !Number.isSafeInteger(q.limit)||q.limit<=0||
       !Number.isSafeInteger(q.remaining)||q.remaining<0||q.remaining>q.limit||
       q.used!==q.limit-q.remaining)continue;
    try{
     await run(db,`INSERT INTO ghost_cloud_mistral_minute_quota
      (model,unit,observed_at,used,quota_limit,remaining,source)
      VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(model,unit) DO UPDATE SET
      observed_at=excluded.observed_at,used=excluded.used,
      quota_limit=excluded.quota_limit,remaining=excluded.remaining,source=excluded.source
      WHERE excluded.observed_at>=ghost_cloud_mistral_minute_quota.observed_at`,
      q.model,q.unit,q.observed_at,q.used,q.limit,q.remaining,q.source).run();
    }catch{/* Optional forward migration unavailable: leave rate limits unknown. */}
   }
  }
   // Never retry this claimed job on another provider after an upstream call.
   break;
  }
 }
 const stopped=!(await run(db,'SELECT enabled FROM ghost_cloud_control WHERE id=1').first())?.enabled;
 for(const provider of eligible){
  if(!used.has(provider)&&!stopped)
   blocked[provider]=await diagnoseNoClaim(db,config[provider],now+(Date.now()-startedClock));
 }
 return {enabled:true,dispatched,denied,blocked};
}
