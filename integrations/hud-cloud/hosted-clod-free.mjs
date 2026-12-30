// Owner-approved CLōD zero-budget API key: no paid allowance or private chat.
// The exact account is separately constrained by a $0 daily/monthly budget,
// one allowed model, server IP, no card/top-up, and the private OmniRoute key.
// https://app.clod.io/docs/free-usage and https://app.clod.io/docs/keys-and-usage
export const CLOD_PROVIDER='clodfree',CLOD_MODEL='clod/gemma-4-31b-it',CLOD_ROUTE=CLOD_PROVIDER+'/'+CLOD_MODEL;
export const CLOD_BASE='https://api.clod.io/v1';
const NATIVE=/^openai-compatible-chat-[a-f0-9-]{36}$/;
const ID=/^[A-Za-z0-9_-]{1,128}$/,HASH=/^[a-f0-9]{64}$/;
const MASK=/^[^*]{8}\*{4}[^*]{4}$/;
const empty=v=>v===undefined||v===null||v===''||(Array.isArray(v)&&!v.length)||(typeof v==='object'&&!Object.keys(v).length);
export const clodPublicJob=id=>typeof id==='string'&&/^(?:gc-objective-|gc-patch-src-|wr-gc-patch-src-)[a-f0-9]{40}$/.test(id);
export const clodPublicJobSql=id=>`((${id} LIKE 'gc-objective-%' AND length(${id})=53) OR (${id} LIKE 'gc-patch-src-%' AND length(${id})=53) OR (${id} LIKE 'wr-gc-patch-src-%' AND length(${id})=56))`;
export const exactClodPolicy=p=>p?.route===CLOD_ROUTE&&p.provider===CLOD_PROVIDER&&p.actual_model===CLOD_MODEL&&
 NATIVE.test(p.native_provider||'')&&ID.test(p.connection_id||'')&&HASH.test(p.connection_key_marker_sha256||'')&&p.workforce_only===true&&p.provider_key_zero_budget===true&&p.hard_zero_cost===true&&p.production_terms_verified===true&&p.restricted_connection===true&&p.no_fallback===true;
export async function clodBoundConnection(rows,r,proxy=null){
 if(!Array.isArray(rows)||!NATIVE.test(r?.native_provider||'')||r.route!==CLOD_ROUTE||r.actual_model!==CLOD_MODEL)return false;
 const candidates=rows.filter(c=>c?.provider===r.native_provider),c=candidates[0],p=c?.providerSpecificData;
 if(candidates.length!==1||c.id!==r.connection_id||c.isActive!==true||c.authType!=='apikey'||!MASK.test(c.apiKey||'')||p?.baseUrl!==CLOD_BASE||p.validationModelId!==CLOD_MODEL||
  c.perKeyProxyEnabled===true||p.perKeyProxyEnabled===true||[c.proxyUrl,c.customHeaders,c.extraApiKeys,p.proxyUrl,p.customHeaders,p.extraApiKeys,p.customJson].some(v=>!empty(v)))return false;
 if(proxy&&(proxy.level!=='direct'||proxy.proxy!==null))return false;
 const marker=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(c.apiKey))),v=>v.toString(16).padStart(2,'0')).join('');
 return marker===r.connection_key_marker_sha256;
}
export const clodRequestAllowed=(request,mode,interactive)=>!interactive&&mode===null&&Array.isArray(request?.messages)&&request.messages.length>0&&
 request.messages.every(m=>['system','user','assistant'].includes(m.role)&&typeof m.content==='string')&&!request.tools&&!request.tool_choice&&new TextEncoder().encode(JSON.stringify(request.messages)).length<=8000;
export const clodRequest=request=>({...request,max_tokens:Math.min(2000,request.max_tokens||2000),stream:false});

export async function recordClodReadiness(db,routes,now){const c=routes.find(r=>r.route===CLOD_ROUTE);if(!c)return;await db.prepare('INSERT INTO hud_hosted_clod_readiness(id,connection_id,marker,observed_at) VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET connection_id=excluded.connection_id,marker=excluded.marker,observed_at=excluded.observed_at WHERE excluded.observed_at>=hud_hosted_clod_readiness.observed_at').bind(c.connection_id,c.connection_key_marker_sha256,now).run();}
