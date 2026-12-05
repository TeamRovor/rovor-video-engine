#!/usr/bin/env node
// Post-deploy private review desk verification. Zero model calls, STOP
// changes, review decisions or client-data disclosure to the GitHub log.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const REQUIRED_ORIGIN='https://rovor-hud-telemetry.rovordigital.workers.dev';
// Require a single, unambiguous policy. A prefix match is not proof:
// script-src 'self' https: and a script-src-elem override both weaken it.
function restrictiveScriptPolicy(policy){
 if(typeof policy!=='string'||policy.includes(','))return false;
 const directives=new Map();
 for(const raw of policy.split(';')){
  const [name,...sources]=raw.trim().split(/\s+/);
  if(!name)continue;
  const key=name.toLowerCase();
  if(directives.has(key))return false;
  directives.set(key,sources);
 }
 const selfOnly=key=>directives.get(key)?.join(' ')==="'self'";
 return selfOnly('script-src')&&
  (!directives.has('script-src-elem')||selfOnly('script-src-elem'))&&
  (!directives.has('script-src-attr')||directives.get('script-src-attr').join(' ')==="'none'");
}
// Compare the stream directly against trusted checkout bytes. Never buffer an
// unbounded remote asset or wait for a hostile stream's cancellation promise.
async function requireExactAsset(response,expected,errorCode){
 if(typeof expected!=='string'||!response.body)throw Error(errorCode);
 const bytes=new TextEncoder().encode(expected),reader=response.body.getReader();
 let offset=0,complete=false;
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done){
    if(offset!==bytes.length)throw Error(errorCode);
    complete=true;return;
   }
   if(!(value instanceof Uint8Array)||value.length>bytes.length-offset)
    throw Error(errorCode);
   for(let i=0;i<value.length;i++)if(value[i]!==bytes[offset+i])throw Error(errorCode);
   offset+=value.length;
  }
 }finally{
  if(!complete)void reader.cancel().catch(()=>{});
  reader.releaseLock();
 }
}
export async function verifyPrivateReviewPage({
 origin=REQUIRED_ORIGIN,readerToken,send=fetch,
 expectedHtml,expectedScript
}={}){
 if(origin!==REQUIRED_ORIGIN||typeof readerToken!=='string'||
    readerToken.length<32||readerToken.length>500||/[\r\n]/.test(readerToken))
  throw Error('private_review_deploy_credentials_invalid');
 const get=(pathname,authenticated)=>send(origin+pathname,{
  method:'GET',redirect:'manual',cache:'no-store',
  headers:authenticated?{Authorization:'Bearer '+readerToken}:{},
  signal:AbortSignal.timeout(12000)
 });
 const anonPage=await get('/workforce-review.html',false);
 if(anonPage.status!==303||
    anonPage.headers.get('location')!==origin+'/login?next=%2Fworkforce-review.html')
  throw Error('anonymous_review_redirect_missing');
 const anonScript=await get('/workforce-review.js',false);
 if(anonScript.status!==401)throw Error('anonymous_review_script_exposed');
 const page=await get('/workforce-review.html',true);
 if(page.status!==200)throw Error('review_page_live_http_'+page.status);
 if(page.headers.get('cache-control')!=='no-store')
  throw Error('review_page_no_store_header_missing');
 if(!restrictiveScriptPolicy(page.headers.get('content-security-policy')))
  throw Error('review_page_csp_missing');
 if(typeof expectedHtml!=='string'||expectedHtml.includes('window.ROVOR_START_OMNIROUTE'))
  throw Error('review_page_source_mismatch');
 await requireExactAsset(page,expectedHtml,'review_page_source_mismatch');
 const script=await get('/workforce-review.js',true);
 if(script.status!==200)throw Error('review_script_private_unavailable');
 await requireExactAsset(script,expectedScript,'review_script_source_mismatch');
 return {private_auth_verified:true,anonymous_review_denied:true,
  deployed_html_matches_checkout:true,deployed_review_logic_matches_checkout:true,
  model_calls:0,review_decisions:0};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 verifyPrivateReviewPage({
  readerToken:process.env.ROVOR_HUD_READER_TOKEN,
  expectedHtml:readFileSync(new URL('../../dashboard/command-center/native-v8-9/workforce-review.html',import.meta.url),'utf8'),
  expectedScript:readFileSync(new URL('../../dashboard/command-center/native-v8-9/workforce-review.js',import.meta.url),'utf8')
 }).then(result=>console.log(JSON.stringify(result))).catch(error=>{
  const message=String(error?.message||'private_review_verification_failed');
  console.error('Private review page verification FAILED: '+
    (/^[a-z0-9_]{5,120}$/.test(message)?message:'private_review_verification_failed'));
  process.exitCode=1;
 });
}
