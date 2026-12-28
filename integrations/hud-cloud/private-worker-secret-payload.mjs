#!/usr/bin/env node
// Only used inside the existing authenticated ROVOR HUD GitHub production job.
// Secrets go only to the protected Wrangler input (runner-private temporary
// file or existing dedicated activation pipe); never logs, assets or artifacts.
// The owner-authorized Gemini activation runs once on a specially marked,
// trusted-main merge. No key is read on pull_request or another provider's job.
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {githubAppCredentialIssue} from './github-app.mjs';
import {routePolicies} from './hosted-workforce.mjs';

const validSecret=s=>typeof s==='string'&&s.length>=24&&s.length<=512&&!/[\s\x00-\x1f\x7f]/.test(s);
// Fixed configuration identifiers only; never credential values.
class PrivateSecretConfigurationError extends Error {
  constructor(field) {
    super('invalid_private_secret_configuration');
    this.field = field;
  }
}
export function privateSecretFailureField(error) {
  return error instanceof PrivateSecretConfigurationError ? error.field : null;
}
export function validateOneTimeGeminiActivation(env) {
  if(env.GEMINI_ACTIVATE_ONCE!=='true')return false;
  if(!validSecret(env.ROVOR_GEMINI_CLOUD_API_KEY))throw Error('owner_gemini_github_secret_missing_or_invalid');
  if(env.GITHUB_REPOSITORY!=='TeamRovor/rovor-video-engine' ||
     env.GITHUB_REF!=='refs/heads/main' ||
     env.GITHUB_EVENT_NAME!=='push')throw Error('gemini_activation_requires_trusted_main_push');
  return true;
}
export function buildHudSecretPayload(env) {
  // Existing private read/write credentials remain mandatory in prepare-github-deploy.mjs.
  const payload={
    HUD_WRITER_TOKEN:env.ROVOR_HUD_WRITER_TOKEN,
    HUD_READER_TOKEN:env.ROVOR_HUD_READER_TOKEN
  };
  for(const key of ['GROQ_HUD_API_KEY','GROQ_HUD_CHAT_ENABLED','GROQ_HUD_FREE_TIER_VERIFIED',
    'GROQ_HUD_EVIDENCE_SHA256','GROQ_HUD_VERIFIED_AT','GROQ_HUD_VALID_UNTIL','GROQ_HUD_DAILY_BUDGET']) {
    if(env[key])payload[key]=env[key];
  }
  // The owner-approved hosted GPT-OSS model is scoped to this protected
  // deployment. Revoke the binding on missing key or explicit disable.
  if(env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_REPOSITORY==='TeamRovor/rovor-video-engine'){
    if(/^[a-f0-9]{40}$/.test(env.GITHUB_SHA||''))payload.ROVOR_HUD_RELEASE_SHA=env.GITHUB_SHA;
    // Owner-private ChatGPT Site reads only the aggregate admission endpoint.
    // This dedicated credential never becomes a normal reader, owner or writer.
    // Absent input revokes the narrow channel without changing other credentials.
    const siteStatus=env.ROVOR_SITE_STATUS_READER_TOKEN;
    payload.ROVOR_SITE_STATUS_READER_ENABLED='0';
    if(siteStatus){
      if(!/^[a-f0-9]{96}$/.test(siteStatus)||[env.ROVOR_HUD_READER_TOKEN,env.ROVOR_HUD_WRITER_TOKEN,env.ROVOR_HUD_OWNER_TOKEN,env.ROVOR_GHOST_SERVICE_TOKEN].includes(siteStatus))
        throw new PrivateSecretConfigurationError('ROVOR_SITE_STATUS_READER_TOKEN');
      payload.ROVOR_SITE_STATUS_READER_TOKEN=siteStatus;
      payload.ROVOR_SITE_STATUS_READER_ENABLED='1';
    }
    // Explicit owner-approved exact free model extension. Original Gemini
    // binding and unbilled project still required at runtime.
    payload.ROVOR_HOSTED_GEMMA_FREE_MODELS='1';
    // The owner requested autonomous brand artwork. The AI binding's
    // deployment account must match the independent free-account proof.
    // Only a trusted main deploy can configure this hash; no new credential.
    payload.ROVOR_ARTWORK_ENABLED=env.ROVOR_ARTWORK_ENABLED!=='0'&&/^[a-f0-9]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID||'')?'1':'0';
    if(payload.ROVOR_ARTWORK_ENABLED==='1')payload.ROVOR_ARTWORK_ACCOUNT_SHA256=createHash('sha256').update('rovor-cf-account-v1:'+env.CLOUDFLARE_ACCOUNT_ID.toLowerCase()).digest('hex');
    payload.ROVOR_HOSTED_GROQ_MODEL=env.ROVOR_HOSTED_WORKFORCE!=='0'&&/^gsk_[A-Za-z0-9]{24,128}$/.test(env.GROQ_HUD_API_KEY||'')
      ?'openai/gpt-oss-20b':'disabled';
  }
  // Independent reviewed hard-free account policies are held only in
  // protected production config, not a model catalog or checked-in route list.
  // An explicit disable or bad optional policy removes static eligibility,
  // retaining the independent dynamic bootstrap; absent settings are unchanged.
  // The raw BazaarLink credential never leaves the private VPS. Exact
  // connection and masked-key marker must be explicitly configured before
  // the Cloudflare admission gate can open. Missing input stays disabled.
  payload.ROVOR_REQUESTY_FREE_ENABLED='0';
  if(env.ROVOR_REQUESTY_FREE_ENABLED==='1'&&env.ROVOR_REQUESTY_ACCOUNT_ATTESTATION==='requesty_one_exact_prepaid_zero_public_objective_v1'&&/^[A-Za-z0-9_-]{1,128}$/.test(env.ROVOR_REQUESTY_CONNECTION_ID||'')&&/^[a-f0-9]{64}$/.test(env.ROVOR_REQUESTY_BINDING_SHA256||'')){
    for(const name of ['FREE_ENABLED','ACCOUNT_ATTESTATION','CONNECTION_ID','BINDING_SHA256'])payload['ROVOR_REQUESTY_'+name]=env['ROVOR_REQUESTY_'+name];
  }
  payload.ROVOR_KILO_FREE_ENABLED='0';
  if(env.ROVOR_KILO_FREE_ENABLED==='1'&&/^[A-Za-z0-9_-]{1,128}$/.test(env.ROVOR_KILO_CONNECTION_ID||'')&&/^[a-f0-9]{64}$/.test(env.ROVOR_KILO_BINDING_SHA256||'')){
    payload.ROVOR_KILO_FREE_ENABLED='1';
    payload.ROVOR_KILO_CONNECTION_ID=env.ROVOR_KILO_CONNECTION_ID;
    payload.ROVOR_KILO_BINDING_SHA256=env.ROVOR_KILO_BINDING_SHA256;
  }
  payload.ROVOR_BAZAARLINK_FREE_ENABLED='0';
  if(env.ROVOR_BAZAARLINK_FREE_ENABLED==='1'&&/^[A-Za-z0-9_-]{1,128}$/.test(env.ROVOR_BAZAARLINK_CONNECTION_ID||'')&&/^[a-f0-9]{64}$/.test(env.ROVOR_BAZAARLINK_KEY_MARKER_SHA256||'')){
    payload.ROVOR_BAZAARLINK_FREE_ENABLED='1';
    payload.ROVOR_BAZAARLINK_CONNECTION_ID=env.ROVOR_BAZAARLINK_CONNECTION_ID;
    payload.ROVOR_BAZAARLINK_KEY_MARKER_SHA256=env.ROVOR_BAZAARLINK_KEY_MARKER_SHA256;
  }
  if(env.ROVOR_HOSTED_WORKFORCE){
    const rows=env.ROVOR_HOSTED_WORKFORCE==='1'&&typeof env.ROVOR_HOSTED_ROUTE_POLICY==='string'&&env.ROVOR_HOSTED_ROUTE_POLICY.length<=4500?routePolicies(env):[];
    const policy=JSON.stringify(rows.map(r=>({...r,hard_zero_cost:true,production_terms_verified:true,restricted_connection:true,no_fallback:true})));
    payload.ROVOR_HOSTED_WORKFORCE=rows.length&&policy.length<=4500?'1':'0';
    if(payload.ROVOR_HOSTED_WORKFORCE==='1')payload.ROVOR_HOSTED_ROUTE_POLICY=policy;
    else payload.ROVOR_HOSTED_ROUTE_POLICY='[]';
  }
  // Bridge credential is server-to-server, never exposed to the HUD browser.
  // An absent credential leaves existing Site state and Worker secrets alone.
  if(env.ROVOR_GHOST_SERVICE_TOKEN){
    const key=env.ROVOR_GHOST_SERVICE_TOKEN;
    if(typeof key!=='string'||!/^[!-~]{32,1024}$/.test(key)||
       key===env.ROVOR_HUD_READER_TOKEN||key===env.ROVOR_HUD_WRITER_TOKEN)
      throw new PrivateSecretConfigurationError('ROVOR_GHOST_SERVICE_TOKEN');
    payload.GHOST_SITE_SERVICE_TOKEN=key;
  }
  // Optional server-only direct catalog keys. Never reuse the Cloudflare
  // deployment API token as a model key, never print values, and do not write
  // blanks over existing Cloudflare secrets.
  const directKeys=[
   ['ROVOR_CLOUD_MISTRAL_API_KEY','MISTRAL_API_KEY'],
   ['ROVOR_CLOUD_NVIDIA_API_KEY','NVIDIA_API_KEY'],
   ['ROVOR_CLOUD_COHERE_API_KEY','COHERE_API_KEY'],
   ['ROVOR_CLOUD_SAMBANOVA_API_KEY','SAMBANOVA_API_KEY'],
   ['ROVOR_CLOUD_OPENROUTER_API_KEY','OPENROUTER_API_KEY'],
   ['ROVOR_CLOUD_HUGGINGFACE_API_KEY','HUGGINGFACE_API_KEY'],
   ['ROVOR_CLOUD_CLOUDFLARE_AI_API_KEY','CLOUDFLARE_AI_API_KEY']
  ];
  for(const [source,target] of directKeys){
   const value=env[source];
   if(!value)continue;
   const invalid=!validSecret(value)||value===env.ROVOR_HUD_READER_TOKEN||
      value===env.ROVOR_HUD_WRITER_TOKEN||value===env.ROVOR_GHOST_SERVICE_TOKEN;
   // OpenRouter is an optional GET-only catalog credential, not a release
   // prerequisite. Preserve any installed key, but quarantine its direct use.
   // A later syntactically valid replacement clears the marker; absence does not.
   if(source==='ROVOR_CLOUD_OPENROUTER_API_KEY'){
    payload.OPENROUTER_CATALOG_QUARANTINED=invalid?'true':'false';
    if(invalid)continue;
   }else if(invalid)throw new PrivateSecretConfigurationError(source);
   payload[target]=value;
  }
  if(payload.CLOUDFLARE_AI_API_KEY){
   if(typeof env.CLOUDFLARE_ACCOUNT_ID!=='string'||
      !/^[a-f0-9]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID))
    throw new PrivateSecretConfigurationError('CLOUDFLARE_ACCOUNT_ID');
   payload.CLOUDFLARE_ACCOUNT_ID=env.CLOUDFLARE_ACCOUNT_ID;
  }
  if(env.ROVOR_HUD_OWNER_TOKEN){
    const owner=env.ROVOR_HUD_OWNER_TOKEN;
    if(typeof owner!=='string'||!/^[!-~]{32,200}$/.test(owner)||owner===env.ROVOR_HUD_READER_TOKEN||owner===env.ROVOR_HUD_WRITER_TOKEN)
      throw new PrivateSecretConfigurationError('ROVOR_HUD_OWNER_TOKEN');
    payload.HUD_OWNER_TOKEN=owner;
  }
  // Optional independent GitHub App credentials. Do not overwrite existing
  // Worker secrets with missing values or partially configured credentials.
  const app=['ROVOR_GITHUB_APP_ID','ROVOR_GITHUB_INSTALLATION_ID','ROVOR_GITHUB_APP_PRIVATE_KEY'];
  if(app.some(k=>env[k])){
    if(githubAppCredentialIssue(env))throw new PrivateSecretConfigurationError('ROVOR_GITHUB_APP_CREDENTIALS');
    for(const k of app)payload[k]=env[k].trim();
  }
  if(['true','false'].includes(env.ROVOR_NATIVE_DISCOVERY_ENABLED))
    payload.ROVOR_NATIVE_DISCOVERY_ENABLED=env.ROVOR_NATIVE_DISCOVERY_ENABLED;
  if(['true','false'].includes(env.ROVOR_GITHUB_PATCH_ENABLED))payload.ROVOR_GITHUB_PATCH_ENABLED=env.ROVOR_GITHUB_PATCH_ENABLED;
  if(['true','false'].includes(env.ROVOR_GITHUB_PATCH_OWNER_REQUESTED))
    payload.ROVOR_GITHUB_PATCH_OWNER_REQUESTED=env.ROVOR_GITHUB_PATCH_OWNER_REQUESTED;
  // Persist the exact protected runner scope-check timestamp, including zero
  // when permission was denied, so no old proof can survive a failed rollout.
  if(env.ROVOR_GITHUB_PATCH_SCOPE_VERIFIED_AT!==undefined){
    const proof=env.ROVOR_GITHUB_PATCH_SCOPE_VERIFIED_AT;
    if(typeof proof!=='string'||!/^(0|[1-9][0-9]{12})$/.test(proof)||
      (env.ROVOR_GITHUB_PATCH_ENABLED==='true'&&proof==='0')||
      (env.ROVOR_GITHUB_PATCH_ENABLED!=='true'&&proof!=='0'))
      throw new PrivateSecretConfigurationError('ROVOR_GITHUB_PATCH_SCOPE_VERIFIED_AT');
    payload.ROVOR_GITHUB_PATCH_SCOPE_VERIFIED_AT=proof;
  }
  if(typeof env.ROVOR_GITHUB_PATCH_PATHS==='string'&&env.ROVOR_GITHUB_PATCH_PATHS.length<=3000&&env.ROVOR_GITHUB_PATCH_PATHS)
    payload.ROVOR_GITHUB_PATCH_PATHS=env.ROVOR_GITHUB_PATCH_PATHS;
  if(validateOneTimeGeminiActivation(env)){
    // Owner expressly said this is their free Gemini project and authorized
    // exactly one benign cloud canary. This is not an independent billing attestation.
    payload.GEMINI_API_KEY=env.ROVOR_GEMINI_CLOUD_API_KEY;
    payload.ROVOR_GEMINI_FREE_TIER_VERIFIED='confirmed';
  }
  return payload;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    if(process.argv[2]==='--preflight'){
      validateOneTimeGeminiActivation(process.env);
      console.log('Owner-requested cloud Gemini activation gate checked; key value not shown.');
    }else if(process.argv.length===2){
      process.stdout.write(JSON.stringify(buildHudSecretPayload(process.env)));
    }else throw Error('unexpected_secret_payload_operation');
  }catch(error){
    const allow=new Set(['owner_gemini_github_secret_missing_or_invalid',
      'gemini_activation_requires_trusted_main_push','unexpected_secret_payload_operation']);
    console.error('ROVOR HUD secret installation refused: '+
      (allow.has(error.message)?error.message:'invalid_private_secret_configuration'));
    process.exitCode=1;
  }
}
