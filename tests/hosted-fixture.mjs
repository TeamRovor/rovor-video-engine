// Exercise real D1 operations with an injected response, without network access.
import {claimHosted,authorizeHosted,finishHosted,retryHosted} from '../integrations/hud-cloud/hosted-workforce.mjs';
export async function hostedAttempt(env,now,send){
 const rule={provider:'groq',route:'groq/test-only',actual_model:'test-only',connection_id:'unit',
  connection_key_marker_sha256:'0'.repeat(64),free_plan:true,production_terms_verified:true,
  hard_zero_cost:true,restricted_connection:true,no_fallback:true};
 const config={...env,ROVOR_HOSTED_WORKFORCE:'1',ROVOR_HOSTED_ROUTE_POLICY:JSON.stringify([rule])};
 const proof={...rule,observed_at:now};
 const result=await claimHosted(config,{proofs:[proof]},now,send);
 const j=result.body.job;
 if(!j)return {status:result.status,body:{...result.body,dispatched:0,inference_completed:false}};
 const lease={job_id:j.id,lease_token:j.lease_token};
 const auth=await authorizeHosted(config,{...lease,proof},now);
 if(!auth.body.authorized)return {status:auth.status,body:{...auth.body,dispatched:0}};
 const response=await send('http://omniroute.railway.internal:20128/v1/chat/completions',{method:'POST',body:JSON.stringify({model:rule.route,messages:[{role:'user',content:j.prompt}]})});
 if(response.status===429){
  const retry=await retryHosted(config,{...lease,proofs:[],http_status:429,error:'chat_rate_limited'},now);
  if(retry.status!==200)throw Error('failed rejection');
 }else{
  const {text,input,output}=await response.json();
  const finished=await finishHosted(config,{...lease,state:'complete',provider:rule.provider,requested_model:rule.route,
   actual_model:rule.actual_model,cost_usd:0,request_id:j.id,tokens_input:input,tokens_output:output,output:text},now);
  if(!finished.body.accepted)throw Error('missing receipt');
 }
 const saved=await env.DB.prepare('SELECT j.state,j.id,u.tokens_input,u.tokens_output FROM hud_cloud_workforce_jobs j LEFT JOIN hud_hosted_workforce_usage u ON u.job_id=j.id WHERE j.id=?').bind(j.id).first();
 return {status:200,body:{...saved,dispatched:1,inference_completed:saved.state==='needs_review'}};
}
