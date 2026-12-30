// Exact Workers Free account enrollment for the registered private Railway companion.
// https://developers.cloudflare.com/workers/platform/pricing/ (Free is default)
// https://developers.cloudflare.com/workers-ai/platform/pricing/ (Free hard daily cap)
// https://developers.cloudflare.com/changelog/post/2026-07-28-models-require-workers-paid/
// MIT model license: https://huggingface.co/zai-org/GLM-4.7-Flash
// The operator enrolls only the same account whose dashboard explicitly shows Free.
// The Billing Read credential stays in Railway. Any paid subscription, ambiguous
// response, changed native account, proxy or override fails closed.
export const CF_MODEL='@cf/zai-org/glm-4.7-flash';
export const CF_ROUTE='cloudflare-ai/'+CF_MODEL;
// Catalogued exact models under the same verified Workers Free account.
// https://developers.cloudflare.com/changelog/post/2026-07-28-models-require-workers-paid/
// https://developers.cloudflare.com/workers-ai/platform/pricing/
// Gemma uses fewer output neurons; code and Llama are specialist diversity,
// not extra account allowance. Mistral Small 3.1 is Apache-2.0 and
// listed in the actual native Cloudflare catalog; its output uses 50,488
// neurons/M vs Llama70B 204,805. Keep shared provider cooldown intact.
// https://developers.cloudflare.com/workers-ai/models/mistral-small-3.1-24b-instruct/
// Current Cloudflare-hosted production models, manually imported as exact
// native catalog IDs: GPT-OSS 20B/120B and Granite Micro (Apache-2.0),
// Llama 4 Scout (community license). None requires Workers Paid.
// Granite uses 10,158 output neurons/M, useful for concise routine work.
// SEA-LION v4 (MIT + Gemma terms) and Qwen 3.8 (Apache-2.0) are
// current hosted text models with exact native catalog rows and ordinary
// Workers AI Free eligibility; neither grants additional account neurons.
// https://developers.cloudflare.com/workers-ai/models/gemma-sea-lion-v4-27b-it/
// https://developers.cloudflare.com/workers-ai/models/qwen3.8-27b/
export const CF_EXTRA_MODELS=Object.freeze(['@cf/google/gemma-4-26b-a4b-it','@cf/qwen/qwen2.5-coder-32b-instruct','@cf/meta/llama-3.3-70b-instruct-fp8-fast','@cf/mistralai/mistral-small-3.1-24b-instruct','@cf/openai/gpt-oss-20b','@cf/openai/gpt-oss-120b','@cf/ibm-granite/granite-4.0-h-micro','@cf/meta/llama-4-scout-17b-16e-instruct','@cf/aisingapore/gemma-sea-lion-v4-27b-it','@cf/qwen/qwen3.8-27b']);
export const CF_EXTRA_ROUTES=Object.freeze(CF_EXTRA_MODELS.map(m=>'cloudflare-ai/'+m));
export const cfAccountRoute=r=>r===CF_ROUTE||CF_EXTRA_ROUTES.includes(r);
export const CF_EVIDENCE='cloudflare_default_free_no_subscriptions_v1';
export const CF_FRESH_MS=90_000;
const ACCOUNT=/^[a-f0-9]{32}$/i, ID=/^[A-Za-z0-9_-]{1,128}$/, MASK=/^[^*\s]{8}\*{4}[^*\s]{4}$/;
const KEY=/^[A-Za-z0-9_-]{20,512}$/;
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const empty=x=>x===undefined||x===null||x===''||(Array.isArray(x)&&!x.length)||(obj(x)&&!Object.keys(x).length);
const sha=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,'0')).join('');
// Actual account API returns page and per_page only for the empty default-Free
// account. Accept only the first page, exact empty results, clean success and
// consistent pagination. Never infer Free from an unauthorized or absent reply.
export function exactDefaultFreeResponse(d){
 return obj(d)&&d.success===true&&Array.isArray(d.errors)&&d.errors.length===0&&
  Array.isArray(d.result)&&d.result.length===0&&obj(d.result_info)&&
  d.result_info.page===1&&d.result_info.per_page===50&&
  (d.result_info.count===undefined||d.result_info.count===0)&&
  (d.result_info.total_count===undefined||d.result_info.total_count===0)&&
  (d.result_info.total_pages===undefined||d.result_info.total_pages===0||d.result_info.total_pages===1);
}
export async function checkCloudflareFree(account,token,send=fetch){
 if(!ACCOUNT.test(account||'')||!KEY.test(token||''))return false;
 try{
  const r=await send('https://api.cloudflare.com/client/v4/accounts/'+account+'/subscriptions?per_page=50&page=1',
   {method:'GET',redirect:'manual',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(10000)});
  if(r.status!==200||r.redirected||!r.body){await r.body?.cancel();return false;}
  const reader=r.body.getReader(),parts=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536)return false;parts.push(value);}}
  finally{await reader.cancel().catch(()=>{});}
  const bytes=new Uint8Array(size);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.byteLength;}
  return exactDefaultFreeResponse(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
 }catch{return false;}
}
export async function cloudflareBinding(connections,account,connectionId=null){
 if(!ACCOUNT.test(account||'')||!Array.isArray(connections))return null;
 const candidates=connections.filter(c=>c?.provider==='cloudflare-ai'&&c.isActive===true);
 if(candidates.length!==1)return null;
 const c=candidates[0],p=c.providerSpecificData;
 if(!ID.test(c.id||'')||(connectionId!==null&&c.id!==connectionId)||c.authType!=='apikey'||!MASK.test(c.apiKey||'')||
  !obj(p)||p.accountId!==account||(c.accountId!==undefined&&c.accountId!==null&&c.accountId!==account)||
  (p.authType!==undefined&&p.authType!=='token')||c.perKeyProxyEnabled===true||p.perKeyProxyEnabled===true||
  !empty(p.extraApiKeys)||!empty(p.customHeaders)||
  [p.baseUrl,p.gatewayId,p.aiGatewayId,p.email,p.proxyUrl,c.baseUrl,c.proxyUrl,c.customHeaders,c.extraApiKeys].some(x=>!empty(x)))return null;
 return {route:CF_ROUTE,provider:'cloudflare-ai',actual_model:CF_MODEL,connection_id:c.id,
  connection_key_marker_sha256:await sha(c.apiKey),account_sha256:await sha('rovor-cf-account-v1:'+account.toLowerCase())};
}
export function cloudflareCatalogListed(catalog,route=CF_ROUTE){
 const rows=catalog?.catalog?.['cloudflare-ai']?.models;
 return Array.isArray(rows)&&rows.filter(m=>m?.id===route&&m.type==='chat').length===1;
}
export async function cloudflareProof({account,token,management,send=fetch,clock=Date.now,connectionId=null}){
 if(typeof management!=='function')return null;
 try{
  const first=await cloudflareBinding((await management('/api/providers')).connections,account,connectionId);
  if(!first)return null;
  if(!cloudflareCatalogListed(await management('/api/models/catalog?configuredOnly=1&prefix=canonical')))return null;
  if(!await checkCloudflareFree(account,token,send))return null;
  const observed=clock();
  // Re-read native account after billing and resolve actual proxy (enabled
  // is merely the default toggle; real resolution is the authoritative path).
  const final=await cloudflareBinding((await management('/api/providers')).connections,account,first.connection_id);
  if(!final||final.connection_key_marker_sha256!==first.connection_key_marker_sha256||final.account_sha256!==first.account_sha256)return null;
  const p=await management('/api/settings/proxy?resolve='+encodeURIComponent(final.connection_id));
  const now=clock();
  if(p?.level!=='direct'||p.proxy!==null||p.levelId!==null||!Number.isSafeInteger(observed)||observed<=0||now<observed||now-observed>CF_FRESH_MS)return null;
  return {...final,observed_at:observed,evidence:CF_EVIDENCE};
 }catch{return null;}
}
