// Protected, read-only production claim diagnosis. No credentials or records are printed.
// Simulate the exact current claim code against D1, using EXPLAIN for every mutation.
import {maintainSupervisorReviews} from './supervisor.mjs';
import {claimHosted} from './hosted-workforce.mjs';
import {NATIVE_PYTHON_FORMAT,PYTHON_IMAGE} from './native-python-tools.mjs';
import {NATIVE_TERMINAL_FORMAT} from './native-terminal-tools.mjs';
const {CLOUDFLARE_ACCOUNT_ID:account,ROVOR_HUD_D1_ID:database,CLOUDFLARE_API_TOKEN:token,GITHUB_SHA:release}=process.env;
if(process.env.GITHUB_REPOSITORY!=='TeamRovor/rovor-video-engine'||process.env.GITHUB_REF!=='refs/heads/main'||!(/^[a-f0-9]{32}$/i.test(account||'')&&/^[a-f0-9-]{36}$/i.test(database||'')&&token))throw Error('missing protected read access');
const target='https://api.cloudflare.com/client/v4/accounts/'+account+'/d1/database/'+database+'/query';
let counter=0;const started=Date.now();
const safeError=msg=>{const m=String(msg||'').match(/(?:no such (?:table|column)|ambiguous column name):\s*([A-Za-z0-9_.]{1,100})/i);return /(?:daily|free tier).*row read limit|row read limit.*(?:exceeded|maximum)/i.test(msg)?'daily_read_limit':/(?:daily|free tier).*row write limit|row write limit.*(?:exceeded|maximum)/i.test(msg)?'daily_write_limit':/too many resources consumed|rate limit/i.test(msg)?'database_rate_limit':m?m[0]:/parser stack|expression tree/i.test(msg)?'sql_complexity':/bind|parameter|too many SQL variables/i.test(msg)?'binding':/timeout|deadline|CPU time|query execution/i.test(msg)?'timeout':/not authorized|permission/i.test(msg)?'access_denied':'other_d1_failure';};
async function query(sql,params,mode){
 const i=++counter,t=Date.now();
 const read=/^SELECT\b/i.test(sql.trim());
 if(mode==='read'&&!read||mode==='explain'&&read)throw Error('unreviewed_sql_shape');
 const statement=read?sql:'EXPLAIN QUERY PLAN '+sql;
 try{
  const resp=await fetch(target,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({sql:statement,params}),signal:AbortSignal.timeout(20000)});
  const d=await resp.json(),r=d.result?.[0];
  if(!resp.ok||d.success!==true||r?.success!==true){const reason=safeError(d.errors?.[0]?.message||r?.error||'');console.log(JSON.stringify({step:i,mode,kind:sql.trim().split(/\s+/).slice(0,2).join(' '),reason,http_status:resp.status,api_error_code:Number.isSafeInteger(d.errors?.[0]?.code)?d.errors[0].code:null,elapsed_ms:Date.now()-t}));throw Error(reason);}
  if(r.meta?.changes>0)throw Error('unexpected_mutation');
  console.log(JSON.stringify({step:i,mode,kind:sql.trim().split(/\s+/).slice(0,2).join(' '),ok:true,elapsed_ms:Date.now()-t}));
  return r.results||[];
 }catch(e){console.log(JSON.stringify({step:i,mode,error:safeError(e.message)}));throw e;}
}
const DB={prepare(sql){let params=[];const s={bind(...p){params=p;return s},first:async()=>(await query(sql,params,'read'))[0]||null,all:async()=>({results:await query(sql,params,'read')}),run:async()=>{await query(sql,params,'explain');const claim=/^UPDATE hud_cloud_workforce_jobs SET state='running',started_at=\?\s+WHERE (.+)$/s.exec(sql);if(claim){const rows=await query('SELECT COUNT(*) AS eligible FROM hud_cloud_workforce_jobs WHERE '+claim[1],params.slice(1),'read');console.log(JSON.stringify({claim_predicate_matches:rows[0]?.eligible??null}));}return {meta:{changes:0}}}};return s;},async batch(stmts){const out=[];for(const s of stmts)out.push(await s.run());return out;}};
const b=await DB.prepare('SELECT connection_id,marker FROM hud_hosted_groq_binding WHERE id=1').first();
if(!b||!(/^[A-Za-z0-9_-]{1,128}$/.test(b.connection_id)&&/^[a-f0-9]{64}$/.test(b.marker)))throw Error('groq_binding_unavailable');
const now=Date.now(),route={route:'groq/openai/gpt-oss-20b',provider:'groq',actual_model:'openai/gpt-oss-20b',connection_id:b.connection_id,connection_key_marker_sha256:b.marker,hard_zero_cost:true,production_terms_verified:true,restricted_connection:true,no_fallback:true};
const env={DB,ROVOR_HOSTED_WORKFORCE:'1',ROVOR_HOSTED_ROUTE_POLICY:JSON.stringify([route]),ROVOR_HUD_RELEASE_SHA:release};
const res=await claimHosted(env,{proofs:[{...route,observed_at:now,catalog_listed:true}],native_tool_contract:'rovor.native_tool_call.v1',native_direct_contract:'rovor.native_direct_source.v2',native_terminal_contract:NATIVE_TERMINAL_FORMAT,native_python_contract:NATIVE_PYTHON_FORMAT,native_python_image:PYTHON_IMAGE},now,async()=>new Response('',{status:503}));
console.log(JSON.stringify({probe:'read_only_production_claim',status:res.status,state:res.body?.state||res.body?.error,phase:res.body?.phase||null,reason:res.body?.reason||null,total_elapsed_ms:Date.now()-started,steps:counter,lease_written:false,inference_sent:false}));

// The same protected read-only harness also verifies whether the next
// supervisor scan can parse all SQL for the existing completed artifact.
try{const next=await maintainSupervisorReviews(env,now);console.log(JSON.stringify({probe:'read_only_supervisor_maintenance',state:next.state,lease_written:false,inference_sent:false}));}
catch(e){console.log(JSON.stringify({probe:'read_only_supervisor_maintenance',state:'unconfirmed',reason:safeError(e.message),lease_written:false,inference_sent:false}));}
