/**
 * ROVOR private Railway chat executor. Standalone Bun process (one replica).
 * Run from this repository: bun integrations/hud-cloud/railway-worker.mjs
 * Environment: PRIVATE_HUD_ORIGIN, HUD_WRITER_TOKEN, OMNIROUTE_API_KEY,
 * ROVOR_FREE_ADMISSION_JSON; optional POLL_INTERVAL_MS (10000–30000).
 *
 * The admission manifest is private, expires within an hour, and is produced
 * only after verifying the dedicated key's exact model/connection allowlist,
 * hard $0 entitlement, provider quota and NO paid/automatic fallback. Never
 * populate it from catalog labels. Shape: {observed_at,expires_at,routes:[
 * {route,provider,actual_model,remaining_requests,hard_zero_cost:true,
 *  restricted_connection:true,no_fallback:true}]}; times are UTC milliseconds.
 * The provider-side hard cap and restricted OmniRoute key are required; the
 * local counter only further narrows them and is not a durable quota ledger.
 *
 * The existing /api/hud/workforce/tick is NOT a job claim: it executes the
 * direct Gemini workforce in Cloudflare. Keep its existing scheduled lane and
 * STOP semantics. This file replaces the chat claim client, not the employee
 * ledger; it does not create another schedule or falsely attribute its jobs.
 * No public server, no secret output, no model testing, no arbitrary proxy.
 */
import {pathToFileURL} from 'node:url';
const HUD = 'https://rovor-hud-telemetry.rovordigital.workers.dev';
const OMNI = 'http://omniroute.railway.internal:20128';
const PROVIDERS = new Set(['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface']);
const ID = /^[A-Za-z0-9][A-Za-z0-9._:/+@-]{0,199}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const safeCount = n => Number.isSafeInteger(n) && n >= 0;
const secret = s => typeof s === 'string' && s.length >= 32 && s.length <= 2048 && /^[!-~]+$/.test(s);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const fail = error => ({state:'failed', error});
const SYSTEM = 'You are Ask ROVOR, a conversational model without tools or background authority. Never claim to execute jobs, change GitHub, access private records, or know live telemetry. Only answer the messages supplied; do not invent results.';

export function readConfig(env, now = Date.now()) {
 const origin = new URL(env.PRIVATE_HUD_ORIGIN || HUD);
 if (origin.origin !== HUD || origin.pathname !== '/' || origin.search || origin.hash || origin.username || origin.password) throw Error('invalid_hud_origin');
 if (!secret(env.HUD_WRITER_TOKEN) || !secret(env.OMNIROUTE_API_KEY) || env.HUD_WRITER_TOKEN === env.OMNIROUTE_API_KEY) throw Error('distinct_private_tokens_required');
 const poll = Number(env.POLL_INTERVAL_MS || 10000);
 if (!Number.isInteger(poll) || poll < 10000 || poll > 30000) throw Error('invalid_poll_interval');
 let admission;
 try { admission = JSON.parse(env.ROVOR_FREE_ADMISSION_JSON || 'null'); } catch { throw Error('invalid_admission'); }
 if (!admission || !safeCount(admission.observed_at) || !safeCount(admission.expires_at) ||
  admission.observed_at > now || admission.expires_at <= now || admission.expires_at - admission.observed_at > 3600000 ||
  !Array.isArray(admission.routes) || !admission.routes.length || admission.routes.length > 100) throw Error('current_free_admission_required');
 const routes = new Map();
 for (const row of admission.routes) {
  // Only canonical, explicit provider routes, never auto/*, aliases, or combos.
  if (!PROVIDERS.has(row?.provider) || !ID.test(row.route || '') || !row.route.startsWith(row.provider + '/') || /(?:^|\/)auto(?:\/|$)/i.test(row.route) ||
      !ID.test(row.actual_model || '') || row.hard_zero_cost !== true || row.restricted_connection !== true || row.no_fallback !== true ||
      !safeCount(row.remaining_requests) || row.remaining_requests < 1 || routes.has(row.route)) throw Error('invalid_free_route');
  // A separately restricted, hard-capped account/key is essential. An OpenRouter
  // name must be an exact :free variant, not a BYOK or paid alias.
  if (row.provider === 'openrouter' && !row.route.endsWith(':free')) throw Error('openrouter_free_variant_required');
  routes.set(row.route, {...row});
 }
 return {hud:origin.origin, writer:env.HUD_WRITER_TOKEN, apiKey:env.OMNIROUTE_API_KEY, poll, expires:admission.expires_at, routes};
}

async function readJSON(response, maxBytes = 1024 * 1024) {
 if (!response.body) throw Error('empty_response');
 const reader = response.body.getReader(); const chunks = []; let total = 0;
 try {
  for (;;) {
   const {value,done} = await reader.read(); if (done) break;
   total += value.byteLength; if (total > maxBytes) throw Error('response_too_large'); chunks.push(value);
  }
 } finally { await reader.cancel().catch(()=>{}); }
 const bytes = new Uint8Array(total); let offset=0;
 for (const chunk of chunks) { bytes.set(chunk,offset); offset+=chunk.byteLength; }
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}

export function validatedRequest(job) {
 if (!job || !UUID.test(job.id || '') || !ID.test(job.model || '') || job.request?.model !== job.model) return null;
 const req = job.request;
 // The old Mac can attach a local checkout or status context; never silently
 // substitute fake context. This independent worker has neither source.
 if (req.repo_file !== undefined || req.context === true) return {error:'repo_context_unavailable'};
 if (!Array.isArray(req.messages) || !req.messages.length || req.messages.length > 30 || req.messages.at(-1)?.role !== 'user') return null;
 let chars=0;
 const messages=[];
 for(const m of req.messages) {
  if (!['user','assistant'].includes(m?.role) || typeof m.content !== 'string' || !m.content.trim() || m.content.length>6000) return null;
  chars+=m.content.length; if(chars>40000)return null;
  messages.push({role:m.role,content:m.content});
 }
 return {model:job.model, messages:[{role:'system',content:SYSTEM},...messages], stream:false, max_tokens:1024};
}

export function completionResult(doc, route) {
 // A successful HTTP status is not sufficient. Require the exact provider
 // response model and actual positive token counters, and never replay errors.
 const msg = doc?.choices?.[0]?.message?.content;
 if (doc?.model !== route.actual_model || !safeCount(doc?.usage?.prompt_tokens) || doc.usage.prompt_tokens < 1 ||
  !safeCount(doc?.usage?.completion_tokens) || doc.usage.completion_tokens < 1 ||
  typeof msg !== 'string' || !msg.trim()) return fail('chat_upstream_failed');
 if (msg.length>16000) return fail('response_too_large');
 return {state:'complete',output:msg};
}

export function createWorker(config, {send=fetch, clock=Date.now, log=()=>{}} = {}) {
 let active = new Map(), catalogAt=0, busy=false, uncertain=false;
 const logSafe = (event, value) => log({event,...(Number.isSafeInteger(value)?{count:value}:{})});
 const hudPost = (path, body) => send(config.hud+path, {method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
  headers:{Authorization:'Bearer '+config.writer,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body)});
 const omni = (path, body, ms=10000) => send(OMNI+path,{method:body===undefined?'GET':'POST',redirect:'error',signal:AbortSignal.timeout(ms),
  headers:{Authorization:'Bearer '+config.apiKey,Accept:'application/json',...(body===undefined?{}:{'Content-Type':'application/json'})},
  ...(body===undefined?{}:{body:JSON.stringify(body)})});
 async function publish(models) {
  const r=await hudPost('/api/hud/chat/bridge',{models});
  if(!r.ok){await r.body?.cancel();throw Error('bridge_rejected');}
  const doc=await readJSON(r,4096);
  if(doc.accepted!==true||doc.count!==models.length)throw Error('bridge_receipt_invalid');
 }
 async function refresh() {
  const now=clock(); active=new Map();
  if(now>=config.expires){await publish([]);return false;}
  const r=await omni('/v1/models?prefix=canonical');
  if(!r.ok){await r.body?.cancel();await publish([]);return false;}
  const doc=await readJSON(r,8*1024*1024);
  if(!Array.isArray(doc.data)||doc.data.length>10000){await publish([]);return false;}
  for (const [id,route] of config.routes) {
   const found=doc.data.filter(m=>m?.id===id);
   if(found.length!==1||found[0].owned_by!==route.provider||found[0].type&&found[0].type!=='chat'||route.remaining_requests<1)continue;
   // The catalog price for a combo is only its first target. It is never used
   // as admission. For direct routes a stale/absent price cannot assert $0;
   // an exact hard-free account admission separately covers provider list price.
   const p=found[0].pricing;
   if(route.provider==='openrouter'&&(!p||p.prompt!=='0'||p.completion!=='0'))continue;
   active.set(id,route);
  }
  await publish([...active.keys()]);catalogAt=now;logSafe('eligible_routes',active.size);return active.size>0;
 }
 async function finish(id,result) {
  // POST once; if transport is ambiguous, leave the immutable running claim
  // to expire instead of retrying inference or overwriting another result.
  const done=await hudPost('/api/hud/chat/result/'+id,result);
  if(!done.ok){await done.body?.cancel();throw Error('result_unconfirmed');}
  const receipt=await readJSON(done,4096);
  if(receipt.accepted!==true)throw Error('result_unconfirmed');
 }
 async function runOnce() {
  if(busy||uncertain)return {state:'held'};
  busy=true;
  try {
   const now=clock();
   if(now>=config.expires){await publish([]);return {state:'admission_expired'};}
   // Publish at most every 25 seconds even with no jobs; the D1 relay
   // expires heartbeats after 45 sec. No inference is sent on heartbeat.
   if(!catalogAt||now-catalogAt>=25000){try{if(!await refresh())return {state:'no_eligible_routes'};}catch{active.clear();try{await publish([]);}catch{};return {state:'catalog_unavailable'};}}
   if(!active.size)return {state:'no_eligible_routes'};
   let claim;
   try{
    const r=await hudPost('/api/hud/chat/claim',{});
    if(!r.ok){await r.body?.cancel();return {state:'claim_rejected'};}
    claim=await readJSON(r,256*1024);
   }catch{uncertain=true;logSafe('claim_unconfirmed');return {state:'claim_unconfirmed'};}
   if(claim?.job===null)return {state:'idle'};
   const job=claim?.job;
   if(!UUID.test(job?.id||'')){uncertain=true;return {state:'claim_unconfirmed'};}
   const req=validatedRequest(job),route=active.get(job.model);
   let result;
   if(req?.error)result=fail(req.error);
   else if(!req||!route||clock()>=config.expires||route.remaining_requests<1)result=fail('model_not_available');
   else {
    // Atomic D1 claim was received; only one upstream POST, no retry/fallback.
    // A restart cannot rewind the upstream account's hard free quota/key limits.
    route.remaining_requests--;
    if(route.remaining_requests===0)active.delete(job.model);
    try {
     const upstream=await omni('/v1/chat/completions',req,75000);
     if(!upstream.ok){await upstream.body?.cancel();result=fail(upstream.status===429?'chat_rate_limited':'chat_upstream_failed');}
     else result=completionResult(await readJSON(upstream,512*1024),route);
    } catch {result=fail('chat_upstream_unavailable');}
   }
   try{await finish(job.id,result);}catch{uncertain=true;logSafe('result_unconfirmed');return {state:'result_unconfirmed'};}
   // Remaining active models are re-published if a limit was consumed.
   if(!active.has(job.model))await publish([...active.keys()]);
   logSafe(result.state==='complete'?'chat_completed':'chat_failed');
   return {state:result.state};
  }finally{busy=false;}
 }
 return {runOnce, async clear(){await publish([]);}, get held(){return uncertain;}};
}

async function main() {
 const config=readConfig(process.env); let stopping=false;
 process.on('SIGTERM',()=>{stopping=true;});process.on('SIGINT',()=>{stopping=true;});
 const worker=createWorker(config,{log:event=>console.log(JSON.stringify(event))});
 while(!stopping&&!worker.held){
  let result;
  try{result=await worker.runOnce();}catch{console.log(JSON.stringify({event:'worker_transport_unavailable'}));}
  if(result?.state==='admission_expired')break;
  if(!stopping&&!worker.held)await sleep(config.poll);
 }
 try{await worker.clear();}catch{}
 // Unknown claims must be reconciled/expire in D1; never replay on restart.
 if(worker.held)console.log(JSON.stringify({event:'worker_held_unconfirmed_claim_or_result'}));
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 main().catch(e=>{console.error(JSON.stringify({event:'worker_not_started',reason:['invalid_hud_origin','distinct_private_tokens_required','invalid_poll_interval','invalid_admission','current_free_admission_required','invalid_free_route','openrouter_free_variant_required'].includes(e.message)?e.message:'configuration_invalid'}));process.exitCode=1;});
}
