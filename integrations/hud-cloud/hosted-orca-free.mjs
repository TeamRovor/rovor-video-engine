// Exact owner-approved OrcaRouter free aliases. Provider free membership rotates;
// neither model name nor a native gateway's computed cost is sufficient proof.
// https://docs.orcarouter.ai/routing/free-models
// https://docs.orcarouter.ai/operations/per-request-cost
export const ORCA_PROVIDER='orcafree',ORCA_BASE='https://api.orcarouter.ai/v1';
export const ORCA_MODELS=Object.freeze(['z-ai/glm-5.3-flash-free','deepseek/deepseek-v4.1-flash-1214-free']);
export const ORCA_ROUTES=Object.freeze(ORCA_MODELS.map(m=>ORCA_PROVIDER+'/'+m));
export const ORCA_EVIDENCE='orca_exact_public_zero_price_v1';
const NATIVE=/^openai-compatible-chat-[a-f0-9-]{36}$/;
const ID=/^[A-Za-z0-9_-]{1,128}$/,HASH=/^[a-f0-9]{64}$/,MASK=/^[^*]{8}\*{4}[^*]{4}$/;
const empty=v=>v===undefined||v===null||v===''||(Array.isArray(v)&&!v.length)||(typeof v==='object'&&!Object.keys(v).length);
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const positive=v=>Number.isSafeInteger(v)&&v>0;
export const orcaRoute=r=>ORCA_ROUTES.includes(r);
// Limit the first release to actual pinned public-source improvements and
// their independent reviews; no private conversations or general file inputs.
export const orcaPublicJob=id=>typeof id==='string'&&/^(?:gc-patch-src-|wr-gc-patch-src-)[a-f0-9]{40}$/.test(id);
export const orcaPublicJobSql=id=>`((${id} LIKE 'gc-patch-src-%' AND length(${id})=53) OR (${id} LIKE 'wr-gc-patch-src-%' AND length(${id})=56))`;
// Only exact source packets with a durable public source pin, never a native
// continuation, raw owner file, generic job, or tool payload.
export const orcaPinnedSourceJobSql=id=>`(${orcaPublicJobSql(id)} AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs o JOIN hud_github_patch_task_sources pin ON pin.job_id=o.id WHERE o.id=CASE WHEN substr(${id},1,3)='wr-' THEN substr(${id},4) ELSE ${id} END AND instr(o.prompt,'"repository_source_v1":true')>0 AND instr(o.prompt,'"native_tool_call":')=0))`;
export const exactOrcaPolicy=p=>ORCA_MODELS.includes(p?.actual_model)&&p.route===ORCA_PROVIDER+'/'+p.actual_model&&p.provider===ORCA_PROVIDER&&
 NATIVE.test(p.native_provider||'')&&ID.test(p.connection_id||'')&&HASH.test(p.connection_key_marker_sha256||'')&&p.workforce_only===true&&p.provider_key_exact_free_models===true&&p.hard_zero_cost===true&&p.production_terms_verified===true&&p.restricted_connection===true&&p.no_fallback===true;
// Both public endpoints must agree: exactly one package member and exactly
// one current chat catalog model with zero per-request price, no paid fields.
export function orcaPublicPriceProof(pkg,catalog,model){
 if(!ORCA_MODELS.includes(model)||pkg?.success!==true||pkg.data?.active!==true||!Array.isArray(pkg.data.models)||!Array.isArray(catalog?.data))return false;
 const claims=pkg.data.models.filter(m=>m?.free_alias===model),models=catalog.data.filter(m=>m?.id===model);
 if(claims.length!==1||models.length!==1||claims[0].is_free_tier!==true||claims[0].base_model!==model.slice(0,-5))return false;
 const m=models[0],price=m.pricing;
 return m.object==='model'&&Array.isArray(m.endpoint_capabilities)&&m.endpoint_capabilities.includes('chat_completions')&&plain(price)&&Object.keys(price).length===1&&price.request==='0.000000';
}
export const orcaReadinessProof=(policy,proof,now)=>exactOrcaPolicy({...policy,hard_zero_cost:true,production_terms_verified:true,restricted_connection:true,no_fallback:true})&&proof?.evidence===ORCA_EVIDENCE&&proof.raw_zero_pricing===true&&proof.route===policy.route&&proof.connection_id===policy.connection_id&&proof.connection_key_marker_sha256===policy.connection_key_marker_sha256&&Number.isSafeInteger(proof.observed_at)&&proof.observed_at<=now&&now-proof.observed_at<=90000;
// The provider-side key is restricted to the two approved aliases and VPS IP.
// Only opt-in provider-metered cost header is permitted; no credential, model
// rewrite, tool defaults, custom JSON or outbound proxy overrides.
export async function orcaBoundConnection(rows,r,proxy){
 if(!Array.isArray(rows)||!NATIVE.test(r?.native_provider||'')||!orcaRoute(r.route)||r.route!==ORCA_PROVIDER+'/'+r.actual_model||proxy?.level!=='direct'||proxy.proxy!==null)return false;
 const candidates=rows.filter(c=>c?.provider===r.native_provider),c=candidates[0],p=c?.providerSpecificData;
 if(candidates.length!==1||c.id!==r.connection_id||c.isActive!==true||c.authType!=='apikey'||!MASK.test(c.apiKey||'')||p?.baseUrl!==ORCA_BASE||!ORCA_MODELS.includes(p.validationModelId)||
  c.perKeyProxyEnabled===true||p.perKeyProxyEnabled===true||[c.baseUrl,c.proxyUrl,c.customHeaders,c.extraApiKeys,c.accessToken,c.refreshToken,p.proxyUrl,p.extraApiKeys,p.customJson,p.requestDefaults,p.customUserAgent].some(v=>!empty(v)))return false;
 const headers=p.customHeaders;
 if(!plain(headers)||Object.keys(headers).length!==1||headers['X-OrcaRouter-Include-Cost']!=='true')return false;
 const marker=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(c.apiKey))),v=>v.toString(16).padStart(2,'0')).join('');
 return marker===r.connection_key_marker_sha256;
}
// A fresh, provider-bound request is plain text only. Completely rebuild the
// wire payload rather than allowing arbitrary paid tool or fallback fields.
export function orcaRequest(request,route,mode,interactive){
 if(!orcaRoute(route?.route)||interactive||mode!==null||request?.model!==route.route||!Array.isArray(request.messages)||!request.messages.length||
  !request.messages.every(m=>plain(m)&&['system','user','assistant'].includes(m.role)&&typeof m.content==='string'&&Object.keys(m).every(k=>k==='role'||k==='content'))||
  new TextEncoder().encode(JSON.stringify(request.messages)).length>6000||Object.keys(request).some(k=>!['model','messages','max_tokens','temperature','stream'].includes(k))||request.stream===true||
  request.max_tokens!==undefined&&!positive(request.max_tokens)||request.temperature!==undefined&&(!Number.isFinite(request.temperature)||request.temperature<0||request.temperature>2))return null;
 return {model:route.route,messages:request.messages,max_tokens:Math.min(2000,request.max_tokens||2000),...(request.temperature===undefined?{}:{temperature:request.temperature}),stream:false};
}
// OrcaRouter's inline cost is opt-in, computed by the provider using its
// settlement formula. Absent MUST NOT be treated as zero. The normalized
// OmniRoute exact model/token/no-fallback receipt is separately required.
export function orcaInlineReceiptCompatible(doc,headers){
 return ['cost_usd','cost','total_cost','cost_microdollars'].every(k=>doc?.usage?.[k]===undefined||doc.usage[k]===0)&&positive(doc.usage.prompt_tokens)&&positive(doc.usage.completion_tokens)&&
  !headers.has('X-Orca-Fallback-Model')&&(!headers.has('X-Orca-Fallback-Level')||headers.get('X-Orca-Fallback-Level')==='0')&&
  !headers.has('X-Orca-Router')&&!headers.has('X-Orca-Resolved-Model')&&!headers.has('X-Orca-Session-Tier');
}
export const orcaInlineReceiptValid=(doc,headers)=>doc?.usage?.cost_usd===0&&orcaInlineReceiptCompatible(doc,headers);
// Settled receipt can be obtained once the upstream request id survives the
// gateway, using the same IP-scoped key; never infer settlement from a 404.
export function orcaSettledReceiptValid(doc,{requestId,model,input,output,startedAt,now}={}){
 const p=doc?.data;
 return ORCA_MODELS.includes(model)&&typeof requestId==='string'&&/^[A-Za-z0-9._:-]{1,160}$/.test(requestId)&&positive(input)&&positive(output)&&Number.isSafeInteger(startedAt)&&Number.isSafeInteger(now)&&startedAt<=now&&
  p?.id===requestId&&p.model===model&&p.tokens_prompt===input&&p.tokens_completion===output&&p.tokens_total===input+output&&p.total_cost===0&&p.quota===0&&p.cost_currency==='USD'&&p.streamed===false&&positive(p.created_at)&&p.created_at*1000>=startedAt-1000&&p.created_at*1000<=now;
}

export async function recordOrcaReadiness(db,routes,now,proofs){
 for(const r of routes.filter(p=>orcaRoute(p.route))){
  const p=proofs?.find(p=>p.route===r.route&&p.connection_id===r.connection_id&&p.connection_key_marker_sha256===r.connection_key_marker_sha256&&orcaReadinessProof(r,p,now));if(!p)continue;
  await db.prepare('INSERT INTO hud_hosted_orca_readiness(route,connection_id,marker,observed_at) VALUES(?,?,?,?) ON CONFLICT(route) DO UPDATE SET connection_id=excluded.connection_id,marker=excluded.marker,observed_at=excluded.observed_at WHERE excluded.observed_at>=hud_hosted_orca_readiness.observed_at').bind(r.route,r.connection_id,r.connection_key_marker_sha256,p.observed_at).run();
 }
}
export const orcaReady=(rows,r,now)=>orcaRoute(r.route)&&rows.some(x=>x.route===r.route&&x.connection_id===r.connection_id&&x.marker===r.connection_key_marker_sha256&&Number.isSafeInteger(x.observed_at)&&x.observed_at<=now&&now-x.observed_at<=90000);

export function validOrcaResult(body,jobId,connection,authorizedAt,now){
 if(body?.provider!==ORCA_PROVIDER)return body!=null&&!Object.hasOwn(body,'orca_receipt');
 const r=body.orca_receipt;
 return orcaPublicJob(jobId)&&ID.test(connection||'')&&ORCA_MODELS.includes(body.actual_model)&&body.requested_model===ORCA_PROVIDER+'/'+body.actual_model&&
  plain(r)&&Object.keys(r).sort().join(',')==='connection_id,cost_usd,observed_at,receipt_sha256,tokens_input,tokens_output'&&r.connection_id===connection&&
  HASH.test(r.receipt_sha256||'')&&body.request_id==='orca-'+r.receipt_sha256&&r.cost_usd===0&&body.cost_usd===0&&positive(r.tokens_input)&&positive(r.tokens_output)&&r.tokens_input===body.tokens_input&&r.tokens_output===body.tokens_output&&
  positive(authorizedAt)&&positive(now)&&positive(r.observed_at)&&r.observed_at>=authorizedAt&&r.observed_at<=now+5000&&now-r.observed_at<=90000;
}
export const orcaReceiptUnusedSql='AND (?=0 OR NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage WHERE request_id=?))';
export const orcaReceiptUnusedArgs=b=>[b.provider===ORCA_PROVIDER?1:0,b.request_id||''];
