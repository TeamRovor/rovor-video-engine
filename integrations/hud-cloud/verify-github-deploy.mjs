#!/usr/bin/env node
// Post-deploy checks use the deployed origin, never a GitHub source claim.
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {searchDiscoveryEvidence} from '../../dashboard/command-center/native-v8-9/operator-workspace.mjs';
import {deriveHostedAtlas,measuredHostedLimits,directOpenRouterAllowance} from '../../dashboard/command-center/native-v8-9/mission-atlas.mjs';
import {readFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {repoSourceByteLimit} from './repo-source.mjs';
import {groqCloudReady} from './groq-cloud-chat.mjs';
import {verifyDeployedRepoCatchup} from './verify-github-app.mjs';

export function verifiedOrigin(raw) {
  if (typeof raw !== 'string') throw Error('explicit_private_hud_origin_required');
  let url;
  try { url = new URL(raw); } catch { throw Error('invalid_private_hud_origin'); }
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password ||
      url.hash || url.search || (url.pathname !== '/' && url.pathname !== ''))
    throw Error('invalid_private_hud_origin');
  if (['localhost','127.0.0.1','0.0.0.0'].includes(url.hostname) ||
      url.hostname.endsWith('.localhost')) throw Error('public_https_origin_required');
  return url.origin;
}


export async function verifyAdvancingReports(readStatus, first, {attempts = 9, pause = delay, intervalMs = 3000} = {}) {
  if (!Number.isSafeInteger(attempts) || attempts < 1 || attempts > 20)
    throw Error('invalid_report_verification_attempts');
  const firstReceived = Date.parse(first?.received_at);
  const firstSnapshot = Date.parse(first?.snapshot?.snapshot_at);
  if (!Number.isFinite(firstReceived) || !Number.isFinite(firstSnapshot))
    throw Error('private_D1_report_timestamps_missing');
  for (let attempt = 1; attempt <= attempts; attempt++) {
    await pause(intervalMs);
    try {
      const next = await readStatus();
      const received = Date.parse(next?.received_at), snapshot = Date.parse(next?.snapshot?.snapshot_at);
      const usage = next?.snapshot?.request_usage, providers = usage?.providers;
      const completeUsage = usage?.source === 'omniroute_durable_call_logs' && usage.freshness === 'fresh' &&
        Array.isArray(providers) && providers.length === 9 &&
        new Set(providers.map(provider => provider?.provider)).size === 9;
      if (next?.connection === 'fresh' && completeUsage &&
          received > firstReceived && snapshot > firstSnapshot)
        return {first_received_at: first.received_at, second_received_at: next.received_at,
          first_snapshot_at: first.snapshot.snapshot_at, second_snapshot_at: next.snapshot.snapshot_at};
    } catch {}
  }
  throw Error('private_D1_reports_not_advancing');
}

export async function verifyAnonymousTelemetry(read, {attempts = 9, pause = delay, intervalMs = 3000} = {}) {
  if (!Number.isSafeInteger(attempts) || attempts < 1 || attempts > 20)
    throw Error('invalid_anonymous_verification_attempts');
  let last = 'unavailable';
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const result = await read('/api/hud/status', false);
      if (result.status === 401) return true;
      if (result.status === 200) throw Error('anonymous_telemetry_exposed_http_200');
      // Retry only the transient statuses expected during Workers routing.
      // 3xx and 403 fail immediately instead of claiming app-level auth.
      if (result.status !== 404 && result.status !== 429 && result.status < 500)
        throw Error('anonymous_telemetry_unexpected_http_' + result.status);
      last = 'http_' + result.status;
    } catch (error) {
      if (error.message?.startsWith('anonymous_telemetry_')) throw error;
      last = 'transport_unavailable';
    }
    if (attempt < attempts) await pause(intervalMs);
  }
  throw Error('anonymous_telemetry_not_verified_' + last);
}

// Verify the structural telemetry UI contract, not a copywriting sentence.
// Singular/plural labels, localization and explanatory wording can change
// without removing the nine connection meters or their model activity views.
export function hasNineProviderMeterAsset(js) {
  return typeof js === 'string' && [
    'window.ROVOR_QUOTA_BOARD=',
    'function overviewSlot(',
    'function usageRing(',
    'function macActivity(',
    'function modelActivity(',
    'rvq-overview-tile',
    'rvq-observed-model',
    'QUOTA UNKNOWN',
    'function render(data,live,cloud=null'
  ].every(marker => js.includes(marker));
}

export function verifyCloudGroqReadback(status,models){
  if(status?.source!=='cloud_direct_groq'||status?.mac_required!==false||
      status?.ready!==true||status.model!=='groq/openai/gpt-oss-20b'||
      !Array.isArray(models?.models)||!models.models.includes(status.model))
    throw Error('cloud_groq_mac_independent_readback_failed');
  return true;
}
// Only whitelisted non-secret status from a real authenticated cloud-to-Groq
// read-only catalogue probe is permitted into GitHub release logs.
export function summarizeGroqKeyCatalog(status){
  if(status?.source!=='cloud_direct_groq'||status?.mac_required!==false||
      status?.catalog?.source!=='groq_api_models_catalog')throw Error('groq_catalog_readback_invalid');
  const c=status.catalog;
  const states=new Set(['catalog_received','not_checked','checking','stale','auth_rejected','rate_limited','upstream_error','invalid_catalog','unavailable']);
  if(!states.has(c.state))throw Error('groq_catalog_readback_invalid');
  const metric=(v,window)=>{
    if(c.state!=='catalog_received'||v?.window!==window||
       !Number.isSafeInteger(v.limit)||v.limit<=0||
       !Number.isSafeInteger(v.remaining)||v.remaining<0||v.remaining>v.limit)return null;
    return {limit:v.limit,remaining:v.remaining,reset_at:typeof v.reset_at==='string'?v.reset_at:null};
  };
  return {mac_required:false,provider:'groq',credentials_configured:status.credentials_present===true,
    catalogue_status:c.state,model_in_catalog:c.state==='catalog_received'?c.model_present===true:null,
    requests_per_day:metric(c.requests_per_day,'day'),
    tokens_per_minute:metric(c.tokens_per_minute,'minute'),
    billing_verified:false, inference_verified:false};
}
// A secret-bulk update immediately following deploy can briefly route to a
// previous asset version. Retry only an otherwise valid older pinned commit.
// Auth failures, exposure, malformed responses and permanent mismatch never pass.
export async function verifyPinnedRepoSource(read,expectedRepoCommit,{attempts=9,pause=delay,intervalMs=3000,expectedFingerprints=null}={}){
 if(!/^[a-f0-9]{40}$/.test(expectedRepoCommit))throw Error('expected_repo_commit_invalid');
 if(!Number.isSafeInteger(attempts)||attempts<1||attempts>20)throw Error('invalid_repo_verification_attempts');
 const srcPath='/api/hud/github/source?path=coordination%2FTASK-INTAKE.md';
 sourceAttempt: for(let attempt=1;attempt<=attempts;attempt++){
  const anon=await read(srcPath,false);
  if(anon.status!==401)throw Error('anonymous_repo_source_exposed');
  const live=await read(srcPath,true);
  if(live.status!==200)throw Error('private_repo_source_unavailable');
  let repo;try{repo=await live.json();}catch{throw Error('private_repo_source_invalid');}
  if(repo?.source!=='reviewed_github_checkout'||repo.repo!=='TeamRovor/rovor-video-engine'||
   repo.path!=='coordination/TASK-INTAKE.md'||!(/^[a-f0-9]{40}$/.test(repo.commit||''))||
   repo.fetched_live!==false||repo.can_write!==false||repo.mac_required!==false||
   typeof repo.text!=='string'||!repo.text||repo.text.length>1800||typeof repo.truncated!=='boolean')
    throw Error('private_repo_source_invalid');
  if(repo.commit===expectedRepoCommit){
   if(expectedFingerprints){
    for(const [file,expected] of Object.entries(expectedFingerprints)){
     const path='/api/hud/github/source?path='+encodeURIComponent(file);
     const guest=await read(path,false);if(guest.status!==401)throw Error('anonymous_repo_fingerprint_exposed');
     const result=await read(path,true);if(result.status!==200)throw Error('private_repo_fingerprint_unavailable');
     const item=await result.json();
     if(item.source!=='reviewed_github_checkout'||item.repo!=='TeamRovor/rovor-video-engine'||item.path!==file||
      !/^[a-f0-9]{40}$/.test(item.commit||'')||!/^[a-f0-9]{64}$/.test(item.sha256||'')||!Number.isSafeInteger(item.bytes)||item.bytes<1||item.bytes>repoSourceByteLimit(file)||
      item.can_write!==false||item.fetched_live!==false||item.mac_required!==false)throw Error('private_repo_fingerprint_invalid');
     // Independent authenticated requests can briefly resolve to different
     // published Worker versions. Recheck the whole snapshot only when this
     // valid response identifies a different commit; never accept a stale hash.
     if(item.commit!==expectedRepoCommit){
      if(attempt===attempts)throw Error('private_repo_fingerprint_commit_mismatch');
      await pause(intervalMs);continue sourceAttempt;
     }
     if(item.sha256!==expected.sha256||item.bytes!==expected.bytes)throw Error('private_repo_fingerprint_mismatch');
    }
   }
   return true;
  }
  if(attempt<attempts)await pause(intervalMs);
 }
 throw Error('private_repo_source_invalid_commit_mismatch');
}
// A valid older private release marker can briefly survive Worker routing
// propagation even after exact source/assets are visible. Retry only a
// well-formed authenticated older SHA, prove anonymous denial every time,
// and never accept it as the current deployment.
export async function verifyPrivateReleaseMarker(read,expected,{attempts=9,pause=delay,intervalMs=3000}={}){
 if(!/^[a-f0-9]{40}$/.test(expected||'')||!Number.isSafeInteger(attempts)||attempts<1||attempts>20)throw Error('release_marker_invalid_expectation');
 for(let i=0;i<attempts;i++){
  if((await read('/api/hud/release',false)).status!==401)throw Error('anonymous_release_marker_exposed');
  const response=await read('/api/hud/release',true);
  if(response.status!==200)throw Error('release_marker_not_exact_deploy');
  const marker=await response.json().catch(()=>null);
  if(marker?.source!=='private_hud_release'||! /^[a-f0-9]{40}$/.test(marker.release_sha||''))throw Error('release_marker_not_exact_deploy');
  if(marker.release_sha===expected)return true;
  if(i+1<attempts)await pause(intervalMs);
 }
 throw Error('release_marker_not_exact_deploy');
}
// During Worker/asset version propagation, individual authenticated files
// can temporarily serve previously valid bytes after the repo source flips.
// Retry only correct-status and correct-MIME byte mismatches. Every attempt
// must still prove anonymous denial; do not accept stale or malformed assets.
export async function verifyPrivateWorkspaceAssets(read,expectedAssets,{attempts=9,pause=delay,intervalMs=3000}={}){
 if(!Number.isSafeInteger(attempts)||attempts<1||attempts>20)throw Error('invalid_workspace_verification_attempts');
 const known=new Set(['/operator-workspace-start.mjs','/operator-workspace.mjs','/operator-workspace.css','/mission-atlas.mjs','/studio-audio.mjs','/studio-web-links.mjs','/chat-web-tool-summary.mjs','/chat-private-read-tools.mjs','/chat-draft-store.mjs','/chat-viewport.mjs','/chat-read-intents.mjs','/ask-interactions.css','/engineering-mission.mjs','/creative-brand-frame.mjs','/workforce-job-detail.mjs','/studio-video.mjs','/studio-image.mjs','/studio-media-loader.mjs','/project-documents.mjs','/project-milestones.mjs','/project-revisions.mjs','/assignment-readiness.mjs']);
 for(const [resource,expected] of Object.entries(expectedAssets)){
  if(!known.has(resource)||typeof expected!=='string'||!expected.length)throw Error('invalid_workspace_verification_asset');
  let matched=false;
  for(let i=0;i<attempts;i++){
   if((await read(resource,false)).status!==401)throw Error('anonymous_native_workspace_asset_exposed');
   const actual=await read(resource,true);
   // A newly uploaded module may be briefly absent on the prior asset revision.
   if(actual.status===404&&i+1<attempts){await actual.body?.cancel().catch(()=>{});await pause(intervalMs);continue;}
   if(actual.status!==200)throw Error('native_workspace_asset_http_'+actual.status+'_'+resource.slice(1));
   if(!(actual.headers.get('Content-Type')||'').includes(resource.endsWith('.css')?'css':'javascript'))
    throw Error('native_workspace_asset_mime_mismatch_'+resource.slice(1));
   if(await actual.text()===expected){matched=true;break;}
   if(i+1<attempts)await pause(intervalMs);
  }
  if(!matched)throw Error('native_workspace_asset_readback_mismatch_'+resource.slice(1));
 }
 return true;
}
// Cloudflare may briefly serve the previous authenticated asset from a
// different deployed version. A protected release only passes on exact
// checkout bytes, and every retry independently confirms anonymous denial.
export async function verifyPrivateChatAsset(read,expectedChatAsset,{attempts=9,pause=delay,intervalMs=3000}={}){
 if(typeof expectedChatAsset!=='string'||!expectedChatAsset.includes('window.ROVOR_HUD_CHAT'))throw Error('expected_chat_asset_invalid');
 if(!Number.isSafeInteger(attempts)||attempts<1||attempts>20)throw Error('invalid_chat_asset_verification_attempts');
 for(let i=0;i<attempts;i++){
  const anonymous=await read('/hud-chat.js',false);
  if(anonymous.status!==401)throw Error('anonymous_chat_asset_was_not_denied');
  const chatScript=await read('/hud-chat.js',true);
  if(chatScript.status!==200)throw Error('authenticated_chat_asset_unavailable');
  const shippedChat=await chatScript.text();
  if(shippedChat===expectedChatAsset)return true;
  if(i+1<attempts)await pause(intervalMs);
 }
 throw Error('deployed_chat_asset_differs_from_checkout_run_deployment');
}
export async function verifyGithubHud({origin, readerToken, send = fetch, expectedQuotaAsset = null,
  expectedChatAsset = null, expectCloudGroq = false, expectGroqKeyCatalog = false,
  requireLiveTelemetry = true, expectedRepoCommit = null, expectedFingerprints = null, verifyHostedHome = false, expectedWorkspaceAssets = null, pause = delay}) {
  origin = verifiedOrigin(origin);
  if (typeof readerToken !== 'string' || readerToken.length < 32)
    throw Error('readback_credentials_missing');
  const read = (resource, authorized) => send(origin + resource, {
    method: 'GET', redirect: 'manual', cache: 'no-store',
    headers: authorized ? {Authorization: 'Bearer ' + readerToken} : {},
    signal: AbortSignal.timeout(12000)
  });

  // Cloudflare's initial route/secret rollout can briefly answer 404/5xx.
  // Never treat a 200 or redirect as private and never request any private
  // body in this probe. After retry exhaustion, report the actual HTTP code.
  await verifyAnonymousTelemetry(read);

  const anonymousScript = await read('/hud-quota.js', false);
  if (anonymousScript.status !== 401) throw Error('anonymous_quota_asset_was_not_denied');
  // Ask ROVOR is another protected asset. Its exact deployed bytes must match
  // the reviewed checkout; a successful upload of an old HUD must not pass.
  if (expectedChatAsset !== null) {
    const anonymousChat = await read('/hud-chat.js', false);
    if (anonymousChat.status !== 401) throw Error('anonymous_chat_asset_was_not_denied');
    const anonymousModels = await read('/api/hud/chat/models', false);
    if (anonymousModels.status !== 401) throw Error('anonymous_chat_model_catalog_was_not_denied');
  }
  // Private D1 idea inbox must not be accessible without reader identity.
  const anonymousIdeas=await read('/api/hud/ideas',false);
  if(anonymousIdeas.status!==401)throw Error('anonymous_idea_inbox_exposed');
  // Prove this release serves the *exact reviewed Git commit* through the
  // authenticated cloud-only GitHub excerpt endpoint. Never log source text.
  if(expectedRepoCommit!==null)await verifyPinnedRepoSource(read,expectedRepoCommit,{pause,expectedFingerprints});
  const anonymousRoot = await read('/', false);
  if (anonymousRoot.status !== 303 ||
      !new URL(anonymousRoot.headers.get('Location') || '/', origin).href.startsWith(origin + '/login'))
    throw Error('anonymous_private_root_not_redirected');
  const root = await read('/', true);
  if (root.status !== 200) throw Error('authenticated_original_hud_unavailable');
  const html = await root.text();
  if (!html.includes('ROVOR_START_OMNIROUTE') ||
      !html.includes('<script src="/hud-quota.js"></script>'))
    throw Error('original_hud_or_quota_bootstrap_missing');
  let verifiedWorkspace=false;
  if(expectedWorkspaceAssets!==null){
    if(!html.includes('src="/operator-workspace-start.mjs"')||!html.includes('href="/operator-workspace.css"'))
      throw Error('native_operator_workspace_bootstrap_missing');
    verifiedWorkspace=await verifyPrivateWorkspaceAssets(read,expectedWorkspaceAssets,{pause});
  }
  let hostedHome=null;
  if(verifyHostedHome){
    if(!html.includes("fetch('/api/hud/omniroute/hosted-usage?view=summary'")||
       !html.includes('href="/usage?view=cloud"'))
      throw Error('hosted_home_navigation_or_source_missing');
    const route='/api/hud/omniroute/hosted-usage';
    if((await read(route,false)).status!==401)throw Error('anonymous_hosted_usage_exposed');
    const cloud=await read(route,true);
    if(cloud.status!==200||!cloud.headers.get('Cache-Control')?.includes('no-store'))
      throw Error('private_hosted_usage_readback_unavailable');
    const doc=await cloud.json(),ids=new Set(['openrouter','groq','gemini','nvidia','cloudflare-ai','mistral','cohere','sambanova','huggingface']);
    const inventory=Object.hasOwn(doc,'connection_inventory')?doc.connection_inventory:null;
    if(inventory!==null&&(!Array.isArray(inventory)||inventory.length!==ids.size||
       new Set(inventory.map(r=>r.provider)).size!==ids.size||inventory.some(r=>!ids.has(r.provider)||
         Object.keys(r).sort().join(',')!=='connection_count,enabled_count,provider'||
         !Number.isSafeInteger(r.connection_count)||r.connection_count<0||r.connection_count>1000||
         (r.enabled_count!==null&&(!Number.isSafeInteger(r.enabled_count)||r.enabled_count<0||r.enabled_count>r.connection_count)))))
      throw Error('private_hosted_connection_inventory_invalid');
    if(doc.source!=='hosted_omniroute_saved_usage'||doc.window!=='retained_current_connections'||
       doc.connection_checks_excluded!==true||!Array.isArray(doc.providers)||doc.providers.length>9||
       new Set(doc.providers.map(p=>p.provider)).size!==doc.providers.length||
       ((doc.providers.length||inventory!==null)?(!Number.isSafeInteger(doc.observed_at)||doc.observed_at<1e12||doc.observed_at>Date.now()+60000):doc.observed_at!==null)||
       doc.providers.some(p=>!ids.has(p.provider)||Object.keys(p).sort().join(',')!=='calls,limits,ok,provider,tokens'||
         ![p.calls,p.ok,p.tokens].every(n=>Number.isSafeInteger(n)&&n>=0)||p.ok>p.calls||!Array.isArray(p.limits)||
         p.limits.some(q=>Object.keys(q).sort().join(',')!=='currency,key,left,reset,total,used')))
      throw Error('private_hosted_usage_readback_invalid');
    if(!Array.isArray(doc.model_details)||doc.model_details.length>doc.providers.length||
       new Set(doc.model_details.map(d=>d.provider)).size!==doc.model_details.length||
       doc.model_details.some(d=>d.at!==doc.observed_at||!doc.providers.some(p=>p.provider===d.provider)||
         Object.keys(d).sort().join(',')!=='at,catalog,provider,usage'||
         (d.usage!==null&&(d.usage?.coverage!=='complete'||!Array.isArray(d.usage.models)||
           d.usage.models.some(m=>Object.keys(m).sort().join(',')!=='calls,id,input_tokens,ok,output_tokens')))||
         (d.catalog!==null&&(!Array.isArray(d.catalog?.models)||!Number.isSafeInteger(d.catalog.reported)||
           d.catalog.reported<d.catalog.models.length||d.catalog.models.some(m=>Object.keys(m).sort().join(',')!=='free_tag,id')))))
      throw Error('private_hosted_model_detail_invalid');
    const summaryPath=route+'?view=summary';
    if((await read(summaryPath,false)).status!==401)throw Error('anonymous_hosted_usage_summary_exposed');
    const summaryResponse=await read(summaryPath,true);
    if(summaryResponse.status!==200||!summaryResponse.headers.get('Cache-Control')?.includes('no-store'))throw Error('private_hosted_usage_summary_unavailable');
    const summary=await summaryResponse.json();
    if(summary.source!==doc.source||summary.window!==doc.window||summary.connection_checks_excluded!==true||summary.detail_mode!=='summary'||
       !Array.isArray(summary.providers)||summary.providers.length>9||summary.providers.some(p=>!ids.has(p.provider)||Object.keys(p).sort().join(',')!=='calls,limits,ok,provider,tokens')||
       !Array.isArray(summary.model_details)||summary.model_details.length!==0||
       (summary.observed_at===doc.observed_at&&(JSON.stringify(summary.providers)!==JSON.stringify(doc.providers)||
          JSON.stringify(summary.connection_inventory??null)!==JSON.stringify(inventory))))
      throw Error('private_hosted_usage_summary_invalid');
    hostedHome={hosted_home_readback_verified:true,hosted_home_summary_verified:true,hosted_home_provider_count:doc.providers.length,
      hosted_home_observed_at:doc.observed_at,hosted_connection_inventory_verified:inventory!==null,
      hosted_configured_provider_count:inventory?.filter(r=>r.connection_count>0).length??null,
      hosted_enabled_provider_count:inventory?.filter(r=>r.enabled_count>0).length??null,
      hosted_unknown_enabled_provider_count:inventory?.filter(r=>r.enabled_count===null).length??null,
      hosted_home_allowance_count:doc.providers.reduce((n,p)=>n+p.limits.length,0),
      hosted_model_detail_count:doc.model_details.length,
      hosted_exact_model_usage_providers:doc.model_details.filter(d=>d.usage!==null).length,
      hosted_logged_model_count:doc.model_details.reduce((n,d)=>n+(d.usage?.models.length||0),0),
      hosted_catalog_provider_count:doc.model_details.filter(d=>d.catalog!==null).length,
      hosted_catalog_route_count:doc.model_details.reduce((n,d)=>n+(d.catalog?.models.length||0),0),
      hosted_catalog_complete_providers:doc.model_details.filter(d=>d.catalog?.complete===true).length};
  }

  const script = await read('/hud-quota.js', true);
  if (script.status !== 200) throw Error('authenticated_quota_asset_unavailable');
  const js = await script.text();
  if (!hasNineProviderMeterAsset(js))
    throw Error('nine_provider_meter_asset_missing');
  if (expectedQuotaAsset !== null && js !== expectedQuotaAsset)
    throw Error('deployed_quota_asset_differs_from_checkout_run_deployment');
  let chatBrowserGateVerified=null,chatCatalogReadbackVerified=null;
  if (expectedChatAsset !== null) {
    await verifyPrivateChatAsset(read,expectedChatAsset,{pause});
    // This checks that the new backend is deployed, authenticated and can
    // read the private D1 chat schema. Mac offline is a valid honest state.
    const modelsResponse = await read('/api/hud/chat/models', true);
    const native=origin==='https://rovor-hud-telemetry.rovordigital.workers.dev';
    if(native&&modelsResponse.status===403){
      // Native chat accepts a signed-in browser, not a raw reader API.
      // The release verifier must not impersonate a browser or send inference.
      let denied;try{denied=await modelsResponse.json();}catch{throw Error('private_chat_model_endpoint_invalid');}
      if(denied?.error!=='signed_in_browser_required'||Object.keys(denied).length!==1)
        throw Error('private_chat_model_endpoint_invalid');
      chatBrowserGateVerified=true;chatCatalogReadbackVerified=false;
    }else{
      if(modelsResponse.status !== 200) throw Error('private_chat_model_endpoint_unavailable');
      let modelsDocument;
      try { modelsDocument = await modelsResponse.json(); }
      catch { throw Error('private_chat_model_endpoint_invalid'); }
      if (modelsDocument?.source !== 'omniroute_outbound_bridge' ||
          typeof modelsDocument.online !== 'boolean' || !Array.isArray(modelsDocument.models) ||
          modelsDocument.models.length > 100 ||
          modelsDocument.models.some(model=>typeof model!=='string' || model.length>200) ||
          (!modelsDocument.online && modelsDocument.models.length!==0))
        throw Error('private_chat_model_endpoint_invalid');
      chatCatalogReadbackVerified=true;
    }
  }
  // A cloud Groq deployment is complete only when the deployed protected
  // Worker advertises the route and independently reports no Mac requirement.
  // Never send an inference request during deployment verification.
  if(expectCloudGroq){
    const [groqResponse,groqModelsResponse]=await Promise.all([
      read('/api/chat/groq/status',true),read('/api/chat/models',true)]);
    if(groqResponse.status!==200||groqModelsResponse.status!==200)
      throw Error('cloud_groq_readback_endpoint_unavailable');
    let groqStatus,groqModels;
    try{groqStatus=await groqResponse.json();groqModels=await groqModelsResponse.json();}
    catch{throw Error('cloud_groq_readback_json_invalid');}
    verifyCloudGroqReadback(groqStatus,groqModels);
  }
  let cloudGroqCatalog=null;
  if(expectGroqKeyCatalog){
    // Verify the deployed private Worker can really use its Groq secret to
    // read the provider catalogue. Never submit an inference prompt.
    const result=await read('/api/chat/groq/status?refresh=1',true);
    if(result.status!==200)throw Error('groq_catalog_probe_http_unavailable');
    let report;try{report=await result.json();}
    catch{throw Error('groq_catalog_probe_json_invalid');}
    cloudGroqCatalog=summarizeGroqKeyCatalog(report);
  }
  // Read only; never insert test ideas or dispatch models during release.
  const ideasReply=await read('/api/hud/ideas',true);
  if(ideasReply.status!==200)throw Error('private_idea_inbox_unavailable');
  let ideas;try{ideas=await ideasReply.json();}
  catch{throw Error('private_idea_inbox_invalid');}
  if(ideas?.source!=='private_rovor_idea_inbox'||ideas.execution_authorized!==false||
      ideas.mac_required!==false||!Array.isArray(ideas.items)||ideas.items.length>20||
      ideas.items.some(row=>row?.state!=='pending_review'||
        !/^[a-f0-9-]{36}$/i.test(row.id)||typeof row.text!=='string'||
        row.text.length<8||row.text.length>1600||
        !Number.isFinite(Date.parse(row.created_at||''))))
    throw Error('private_idea_inbox_invalid');
  if((await read('/api/hud/ideas?view=saved',false)).status!==401||(await read('/api/hud/ideas?view=saved',true)).status!==403)throw Error('owner_saved_idea_history_exposed');
  if((await read('/api/hud/ideas?view=archived',false)).status!==401||(await read('/api/hud/ideas?view=archived',true)).status!==403)throw Error('owner_archived_idea_history_exposed');
  const status = await read('/api/hud/status?period=24h', true);
  if (status.status !== 200) throw Error('private_D1_status_unavailable');
  const telemetry = await status.json();
  if (telemetry.source !== 'cloud_hud_telemetry' ||
      !['fresh','stale','never_received'].includes(telemetry.connection))
    throw Error('private_D1_contract_invalid');
  if (telemetry.connection !== 'fresh' && requireLiveTelemetry)
    throw Error('private_D1_telemetry_not_fresh');
  const snapshot = telemetry.snapshot;
  const connections = Array.isArray(snapshot?.connections) ? snapshot.connections : [];
  const requestUsage = snapshot?.request_usage;
  const usageProviders = requestUsage?.providers;
  const usageModels = Array.isArray(usageProviders)
    ? usageProviders.reduce((sum, provider) => sum + (Array.isArray(provider?.models) ? provider.models.length : 0), 0) : 0;
  const usageVerified = requestUsage?.source === 'omniroute_durable_call_logs' &&
    requestUsage.freshness === 'fresh' && Array.isArray(usageProviders) &&
    usageProviders.length === 9 && new Set(usageProviders.map(provider => provider?.provider)).size === 9 &&
    usageProviders.every(provider => Number.isSafeInteger(provider?.attempts_pacific_day) &&
      provider.attempts_pacific_day >= 0 && Array.isArray(provider.models));
  const trackedRequests = usageVerified
    ? usageProviders.reduce((sum, provider) => sum + provider.attempts_pacific_day, 0) : 0;
  const activeProviders = usageVerified
    ? usageProviders.filter(provider => provider.attempts_pacific_day > 0).length : 0;
  const modelRows = usageVerified
    ? usageProviders.flatMap(provider => provider.models.map(model => ({provider: provider.provider, ...model}))) : [];
  const inferenceRows = modelRows.filter(model => typeof model.model_id === 'string' &&
    !/^connection[-_ ]test$/i.test(model.model_id) && Number.isSafeInteger(model.attempts_pacific_day) &&
    model.attempts_pacific_day > 0);
  const inferenceProviders = new Set(inferenceRows.map(model => model.provider)).size;
  const freeTaggedProviders = new Set(inferenceRows.filter(model => model.model_id.endsWith(':free') &&
    Number.isSafeInteger(model.successes_pacific_day) && model.successes_pacific_day > 0)
    .map(model => model.provider)).size;
  if ((!usageVerified || connections.length !== 9) && requireLiveTelemetry)
    throw Error('private_D1_usage_readback_incomplete');
  const liveEligible = telemetry.connection === 'fresh' && usageVerified && connections.length === 9;
  let reportTimestamps = null;
  if (liveEligible) {
    try {
      reportTimestamps = await verifyAdvancingReports(async () => {
        const response = await read('/api/hud/status?period=24h', true);
        if (response.status !== 200) throw Error('private_D1_status_unavailable');
        return response.json();
      }, telemetry, {pause});
    } catch (error) {
      // Do not turn a real successful website release into a false failure
      // when the independently hosted Mac reporter stops sending data.
      if (requireLiveTelemetry) throw error;
    }
  }
  return {cloud_groq_mac_independent_verified: expectCloudGroq?true:null,
    cloud_groq_key_catalog:cloudGroqCatalog,
    private_auth_verified: true, original_hud_verified: true,
    private_idea_inbox_verified: true,
    reviewed_repo_source_verified: expectedRepoCommit===null?null:true,
    quota_board_verified: true, database_api_verified: true,
    quota_asset_matches_checkout: expectedQuotaAsset === null ? null : true,
    chat_asset_matches_checkout: expectedChatAsset === null ? null : true,
    chat_model_endpoint_verified: expectedChatAsset === null ? null : true,
    chat_browser_gate_verified:chatBrowserGateVerified,chat_catalog_readback_verified:chatCatalogReadbackVerified,
    telemetry_connection: telemetry.connection,
    providers_observed: connections.length,
    request_usage_freshness: liveEligible ? 'fresh' : 'unknown_not_verified',
    tracked_providers_observed: liveEligible ? usageProviders.length : null,
    active_usage_providers: liveEligible ? activeProviders : null,
    tracked_models: liveEligible ? usageModels : null,
    tracked_pacific_day_requests: liveEligible ? trackedRequests : null,
    inference_activity_providers: liveEligible ? inferenceProviders : null,
    free_tagged_successful_inference_providers: liveEligible ? freeTaggedProviders : null,
    successive_reports_verified: reportTimestamps !== null,
    report_timestamps: reportTimestamps,
    all_nine_usage_readback_verified: reportTimestamps !== null,
    deployment_verified: true, mac_telemetry_verified: reportTimestamps !== null,...(hostedHome||{}),...(expectedWorkspaceAssets!==null?{native_workspace_assets_verified:verifiedWorkspace}:{})};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  verifyGithubHud({origin: process.env.ROVOR_HUD_DEPLOY_ORIGIN,
    readerToken: process.env.ROVOR_HUD_READER_TOKEN,
    expectedQuotaAsset: readFileSync(new URL('../../dashboard/command-center/native-v8-9/live-quota-board.js', import.meta.url), 'utf8'),
    expectedChatAsset: readFileSync(new URL('../../dashboard/command-center/native-v8-9/hud-chat.js', import.meta.url), 'utf8'),
    requireLiveTelemetry: false,verifyHostedHome:true,
    expectedWorkspaceAssets:Object.fromEntries(['operator-workspace-start.mjs','operator-workspace.mjs','operator-workspace.css','mission-atlas.mjs','studio-audio.mjs','studio-web-links.mjs','chat-web-tool-summary.mjs','chat-private-read-tools.mjs','chat-draft-store.mjs','chat-viewport.mjs','chat-read-intents.mjs','ask-interactions.css','engineering-mission.mjs','creative-brand-frame.mjs','workforce-job-detail.mjs','studio-video.mjs','studio-image.mjs','studio-media-loader.mjs','project-documents.mjs','project-milestones.mjs','project-revisions.mjs','assignment-readiness.mjs'].map(file=>['/'+file,readFileSync(new URL('../../dashboard/command-center/native-v8-9/'+file, import.meta.url),'utf8')])),

    expectedRepoCommit: process.env.GITHUB_SHA,
    expectedFingerprints:Object.fromEntries(['dashboard/command-center/native-v8-9/hud-mobile.css','dashboard/command-center/native-v8-9/operator-workspace.mjs'].map(file=>{const bytes=readFileSync(new URL('../../'+file,import.meta.url));return [file,{sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length}];})),
    expectCloudGroq: groqCloudReady(process.env,Date.now()),
    expectGroqKeyCatalog:typeof process.env.GROQ_HUD_API_KEY==='string'&&process.env.GROQ_HUD_API_KEY.length>=16})
    .then(async result => {
      const entry=verifiedOrigin(process.env.ROVOR_HUD_DEPLOY_ORIGIN)+'/api/hud/owner/omniroute';
      const opts={redirect:'manual',cache:'no-store'};
      const guest=await fetch(entry,{...opts,signal:AbortSignal.timeout(10000)});
      const viewer=await fetch(entry,{...opts,signal:AbortSignal.timeout(10000),headers:{Authorization:'Bearer '+process.env.ROVOR_HUD_READER_TOKEN}});
      if(guest.status!==303||viewer.status!==403)throw Error('unsafe_omniroute_console_access');
      const usage=verifiedOrigin(process.env.ROVOR_HUD_DEPLOY_ORIGIN)+'/usage';
      const denied=await fetch(usage,{...opts,signal:AbortSignal.timeout(10000)});
      const counts=await fetch(usage,{...opts,signal:AbortSignal.timeout(10000),headers:{Authorization:'Bearer '+process.env.ROVOR_HUD_READER_TOKEN}});
      const html=await counts.text();
      if(denied.status!==303||counts.status!==200||html.split('<article>').length!==10||!html.includes('API usage'))throw Error('usage_page_readback_failed');
      const readPage=async view=>{
        const page=await fetch(usage+'?view='+view,{...opts,signal:AbortSignal.timeout(10000),headers:{Authorization:'Bearer '+process.env.ROVOR_HUD_READER_TOKEN}});
        if(page.status!==200)throw Error('usage_view_unavailable');
        return page.text();
      };
      const [history,hosted]=await Promise.all(['history','cloud'].map(readPage));
      if(!hosted.includes('Refresh cloud usage')||!history.includes('Saved connection history'))throw Error('usage_view_mismatch');
      const toolOrigin=verifiedOrigin(process.env.ROVOR_HUD_DEPLOY_ORIGIN),toolRead=toolOrigin+'/api/hud/tools/website';
      const toolHeaders={Authorization:'Bearer '+process.env.ROVOR_HUD_READER_TOKEN};
      // Exercise the ordinary browser reader cookie, not a separate owner
      // login or writer token. This read never refreshes or changes GitHub.
      const gitCheckpoint=await verifyDeployedRepoCatchup(process.env,(url,options)=>{
       const auth=options.headers?.Authorization;
       return fetch(url,{...options,headers:auth?{Cookie:'rovor_hud_reader='+encodeURIComponent(process.env.ROVOR_HUD_READER_TOKEN)}:{}});
      });
      console.log(JSON.stringify({github_checkpoint_normal_key_verified:gitCheckpoint.private_auth_verified,github_checkpoint_present:gitCheckpoint.checkpoint_present,
       github_checkpoint_state:gitCheckpoint.state,github_checkpoint_freshness:gitCheckpoint.snapshot_freshness,
       github_checkpoint_recent_commits:gitCheckpoint.recent_commit_count,github_checkpoint_changed_paths:gitCheckpoint.changed_path_count,
       github_checkpoint_inference_sent:false,github_checkpoint_repository_written:false}));
      // The normal HUD key can use the saved capacity surfaces; these are
      // GETs only. Verify source boundaries and count verified readings,
      // not balances, provider account details or secret material in logs.
      const quotaCookie={Cookie:'rovor_hud_reader='+encodeURIComponent(process.env.ROVOR_HUD_READER_TOKEN)};
      const capacityReads=await Promise.all(['/api/hud/omniroute/hosted-usage?view=summary','/api/hud/provider-catalogs'].map(async resource=>{
       const url=toolOrigin+resource;
       if((await fetch(url,{...opts,signal:AbortSignal.timeout(10000)})).status!==401)throw Error('anonymous_capacity_exposed');
       const r=await fetch(url,{...opts,headers:quotaCookie,signal:AbortSignal.timeout(10000)});
       if(!r.ok)throw Error('normal_key_capacity_unavailable');
       const raw=await r.text();if(raw.length>1000000)throw Error('capacity_read_too_large');
       return JSON.parse(raw);
      }));
      if(capacityReads[0]?.source!=='hosted_omniroute_saved_usage'||capacityReads[1]?.source!=='cloudflare_site_catalog_bridge')throw Error('capacity_source_invalid');
      const quotaNow=Date.now(),quotaModel=deriveHostedAtlas(capacityReads[0],quotaNow),
       quotaLimits=measuredHostedLimits(quotaModel,quotaNow),quotaDirect=directOpenRouterAllowance(capacityReads[1],quotaNow);
      console.log(JSON.stringify({normal_key_account_capacity_verified:true,hosted_measured_allowance_count:quotaLimits.length,
       direct_openrouter_account_allowance_verified:quotaDirect!==null,openrouter_independent_account_read_state:['ready','checking','not_checked','unconfigured','counter_unavailable','transport_unavailable','provider_auth_denied','provider_rate_limited','provider_http_unavailable','invalid_catalog_body','invalid_catalog_shape','key_unavailable','stopped_before_read','day_changed_during_read'].includes(capacityReads[1]?.openrouter_account_quota?.state)?capacityReads[1].openrouter_account_quota.state:null,logged_provider_reading_count:quotaModel.reported,
       capacity_inference_sent:false,capacity_repository_written:false}));


      if((await fetch(toolRead,{...opts,signal:AbortSignal.timeout(10000)})).status!==401)throw Error('website_tool_anonymous_access');
      const readTool=async()=>{const r=await fetch(toolRead,{...opts,headers:toolHeaders,signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('private_website_tool_readback');return r.json();};
      let tool=await readTool();
      if(tool.source!=='rovor_website_receipts')throw Error('website_tool_invalid_readback');
      const schedule=tool.maintenance;if(!schedule||!['paused','inactive','expired','ends_before_next','unavailable','waiting','due'].includes(schedule.state)||(['waiting','due'].includes(schedule.state)?!Number.isSafeInteger(schedule.next_eligible_at)||schedule.next_eligible_at<1:schedule.next_eligible_at!==null))throw Error('website_maintenance_readback_missing');
      // Exactly one real public read if the existing authorized worker permits it.
      // Already persisted observations are reused, no inference or production write.
      const oldSizeFailure=tool.receipt?.result?.state==='body_too_large'&&Number.isSafeInteger(tool.receipt.started_at)&&tool.receipt.started_at<=Date.now()-15*60000;
      if((!tool.receipt||oldSizeFailure)&&!tool.in_progress&&typeof process.env.ROVOR_HUD_WRITER_TOKEN==='string'&&process.env.ROVOR_HUD_WRITER_TOKEN.length>=32){
        const run=await fetch(toolOrigin+'/api/hud/workforce/tools/website-inspect',{method:'POST',...opts,
          headers:{Authorization:'Bearer '+process.env.ROVOR_HUD_WRITER_TOKEN,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(25000)});
        if(run.status===200){
          const claimed=await run.json();tool=await readTool();
          if(claimed.receipt?.id!==tool.receipt?.id)throw Error('website_tool_receipt_mismatch');
        }else if(run.status!==409)throw Error('website_tool_probe_unavailable');
      }
      const auditPath=toolOrigin+'/api/hud/tools/search-discovery';
      const anonymousAudit=await fetch(auditPath,{...opts,signal:AbortSignal.timeout(10000)});
      if(anonymousAudit.status!==401)throw Error('anonymous_search_discovery_exposed');
      const auditRead=await fetch(auditPath,{...opts,headers:toolHeaders,signal:AbortSignal.timeout(10000)});
      if(!auditRead.ok||!searchDiscoveryEvidence(await auditRead.json(),Date.now()))throw Error('search_discovery_readback_invalid');
      const reportsPath=toolOrigin+'/api/hud/tools/reports';
      if((await fetch(reportsPath,{...opts,signal:AbortSignal.timeout(10000)})).status!==401)throw Error('anonymous_report_index_exposed');
      const reportsRead=await fetch(reportsPath,{...opts,headers:toolHeaders,signal:AbortSignal.timeout(10000)});
      if(!reportsRead.ok)throw Error('tool_report_index_unavailable');
      const reports=await reportsRead.json();
      if(reports.source!=='private_d1_tool_reports'||!Array.isArray(reports.items)||reports.items.length>20)throw Error('tool_report_index_invalid');
      if(reports.items.length){
       const first=reports.items[0],pageURL=reportsPath+'?'+new URLSearchParams({before_at:String(first.finished_at),before_id:first.id,before_kind:first.kind});
       if((await fetch(pageURL,{...opts,signal:AbortSignal.timeout(10000)})).status!==401)throw Error('anonymous_report_cursor_exposed');
       const later=await fetch(pageURL,{...opts,headers:toolHeaders,signal:AbortSignal.timeout(10000)});
       if(!later.ok)throw Error('tool_report_cursor_unavailable');
       const page=await later.json();
       if(page.source!=='private_d1_tool_reports'||!Array.isArray(page.items)||page.items.some(x=>x.kind===first.kind&&x.id===first.id)||
          reports.items.slice(1).some((x,i)=>page.items[i]?.id!==x.id||page.items[i]?.kind!==x.kind||page.items[i]?.sha256!==x.sha256))throw Error('tool_report_cursor_mismatch');
      }

      const savedReport=reports.items.find(x=>x.kind==='website'&&x.id===tool.receipt?.id);
      if(tool.receipt&&!savedReport&&!reports.more)throw Error('saved_website_report_missing');
      if(savedReport){
       if(!/^\/api\/hud\/tools\/report\/website\/[a-f0-9-]{36}\/[a-f0-9]{64}$/.test(savedReport.href)||!savedReport.href.endsWith('/'+savedReport.sha256))throw Error('tool_report_link_invalid');
       const filePath=toolOrigin+savedReport.href;
       if((await fetch(filePath,{...opts,signal:AbortSignal.timeout(10000)})).status!==401)throw Error('anonymous_report_exposed');
       const file=await fetch(filePath,{...opts,headers:toolHeaders,signal:AbortSignal.timeout(10000)});
       const bytes=new Uint8Array(await file.arrayBuffer());
       const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
       if(!file.ok||file.headers.get('X-ROVOR-Output-SHA256')!==hash||hash!==savedReport.sha256||bytes.length!==savedReport.bytes||
          JSON.stringify(JSON.parse(new TextDecoder().decode(bytes)))!==JSON.stringify(tool.receipt.result))throw Error('tool_report_original_mismatch');
      }
      // No inference: prove the real private artwork index and one saved image
      // byte-for-byte when available. Publish only counts, never prompts/images.
      await verifyPrivateReleaseMarker((resource,authorized)=>fetch(toolOrigin+resource,{...opts,...(authorized?{headers:toolHeaders}:{}),signal:AbortSignal.timeout(10000)}),process.env.GITHUB_SHA);
      const artPath=toolOrigin+'/api/hud/tools/artwork';
      if((await fetch(artPath,{...opts,signal:AbortSignal.timeout(10000)})).status!==401)throw Error('anonymous_artwork_exposed');
      const artRead=await fetch(artPath,{...opts,headers:toolHeaders,signal:AbortSignal.timeout(10000)});
      if(!artRead.ok)throw Error('artwork_index_unavailable');
      const art=await artRead.json();
      if(art.source!=='private_d1_brand_artwork'||!Array.isArray(art.items)||!Number.isSafeInteger(art.artwork_count)||
         !Number.isSafeInteger(art.shortlisted_count)||art.shortlisted_count>art.artwork_count)throw Error('artwork_index_invalid');
      const sample=art.items.find(x=>x.state==='saved'&&/^\/api\/hud\/tools\/concept-image\/[a-f0-9-]{36}\/[a-f0-9]{64}$/.test(x.href||''));
      let verifiedArtwork=false;
      if(sample){
       if(!sample.href.endsWith('/'+sample.image_sha256))throw Error('artwork_digest_mismatch');
       const imagePath=toolOrigin+sample.href;
       if((await fetch(imagePath,{...opts,signal:AbortSignal.timeout(10000)})).status!==401)throw Error('anonymous_artwork_file_exposed');
       const image=await fetch(imagePath,{...opts,headers:toolHeaders,signal:AbortSignal.timeout(10000)}),bytes=await image.arrayBuffer();
       if(!image.ok||bytes.byteLength!==sample.size||createHash('sha256').update(Buffer.from(bytes)).digest('hex')!==sample.image_sha256)throw Error('artwork_original_mismatch');
       verifiedArtwork=true;
      }
      const pendingPath=toolOrigin+'/api/hud/chat/source-request/'+'0'.repeat(64);
      if((await fetch(pendingPath,{...opts,signal:AbortSignal.timeout(10000)})).status!==401)throw Error('anonymous_source_request_exposed');
      if((await fetch(pendingPath,{...opts,headers:toolHeaders,signal:AbortSignal.timeout(10000)})).status!==403)throw Error('source_request_session_boundary_missing');
      console.log(JSON.stringify({artwork_private_index_verified:true,artwork_count:art.artwork_count,artwork_saved_sample_verified:verifiedArtwork,
       artwork_recent_saved:art.items.filter(x=>x.state==='saved').length,artwork_recent_reviewed:art.items.filter(x=>['shortlisted','rejected'].includes(x.review_state)).length,
       artwork_shortlisted:art.shortlisted_count,artwork_review_attempt_count:Number.isSafeInteger(art.review_attempt_count)?art.review_attempt_count:null,artwork_review_format_failures:Number.isSafeInteger(art.review_format_failures)?art.review_format_failures:null,artwork_review_recovered_count:Number.isSafeInteger(art.review_recovered_count)?art.review_recovered_count:null,artwork_latest_review_recovered_at:Number.isSafeInteger(art.latest_review_recovered_at)?art.latest_review_recovered_at:null,artwork_last_format_shape:art.latest_format_failure_shape&&['missing_text','empty','json_like','three_labels','two_labels','one_label','unlabelled'].includes(art.latest_format_failure_shape.kind)?{kind:art.latest_format_failure_shape.kind,chars:Number.isSafeInteger(art.latest_format_failure_shape.chars)?art.latest_format_failure_shape.chars:null,lines:Number.isSafeInteger(art.latest_format_failure_shape.lines)?art.latest_format_failure_shape.lines:null}:null,artwork_unresolved_content_diagnosis:['accepted','missing_text','empty','review_too_long','label_line_count','duplicate_or_embedded_label','duplicate_label','embedded_label','unexpected_label_or_line','unexpected_intro','unlabeled_after_score_or_verdict','score_missing_or_invalid','reason_missing','verdict_conflict','positive_use_missing','review_schema','score_or_verdict_invalid','reason_length_or_type','use_length_or_type','text_control_characters','response_digest_unconfirmed'].includes(art.unresolved_content_review_diagnosis)?art.unresolved_content_review_diagnosis:null,artwork_latest_unconfirmed_reason:art.items.find(x=>x.review_state==='unconfirmed'&&['review_format_unconfirmed','review_result_unknown','review_preflight_failed','stopped_before_review','image_digest_mismatch'].includes(x.reason))?.reason??null,artwork_reservation_today:art.reserved_neuron_estimate_today,artwork_readiness:typeof art.readiness==='string'&&/^[a-z_]+$/.test(art.readiness)?art.readiness:null,artwork_last_tick_state:typeof art.last_tick?.state==='string'&&/^[a-z_]+$/.test(art.last_tick.state)?art.last_tick.state:null,artwork_last_tick_at:Number.isSafeInteger(art.last_tick?.observed_at)?art.last_tick.observed_at:null,source_request_session_boundary_verified:true}));
      const deniedAudit=await fetch(toolOrigin+'/api/hud/owner/search-discovery-audit',{...opts,method:'POST',headers:{...toolHeaders,Origin:toolOrigin,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)});
      if(deniedAudit.status!==403)throw Error('search_discovery_reader_mutation_not_denied');
      const websiteTool=tool.receipt?.result,verifiedWebsite=!!(tool.receipt&&websiteTool?.source==='rovor_public_website_tool'&&websiteTool.tool==='website.inspect_home');
      if(tool.receipt&&!verifiedWebsite)throw Error('website_tool_receipt_invalid');
      console.log(JSON.stringify({...result,omniroute_owner_boundary_verified:true,private_usage_page_verified:true,website_tool_receipt_verified:verifiedWebsite,website_maintenance_readback_verified:true,search_discovery_private_readback_verified:true,tool_report_index_verified:true,tool_report_cursor_verified:true,tool_report_original_verified:!!savedReport,
        website_tool_result:verifiedWebsite?websiteTool.state:null,website_tool_http_status:verifiedWebsite?websiteTool.http_status:null,website_tool_observed_at:verifiedWebsite&&Number.isSafeInteger(websiteTool.observed_at)?websiteTool.observed_at:null,website_tool_actor:verifiedWebsite&&['owner','worker'].includes(tool.receipt.actor)?tool.receipt.actor:null,website_tool_title_observed:verifiedWebsite&&typeof websiteTool.title==='string'&&websiteTool.title.length>0,website_tool_head_complete:verifiedWebsite&&websiteTool.head_complete===true,
        snapshot_received:history.includes('Snapshot ending'),cloud_usage_view:true,hosted_inventory_complete:hosted.includes('9 of 9 connections'),
        cloud_usage_labels:['requests per day','tokens per minute','daily neurons','API budget'].filter(label=>hosted.includes('class="allowance">'+label))}));
      if (!result.mac_telemetry_verified)
        console.warn('::warning::Optional local OmniRoute telemetry is stale or incomplete. Mac is NOT required for configured cloud Groq chat; no live inference is asserted without an actual cloud receipt.');
    })
    .catch(error => {console.error('Private HUD release readback failed: ' + error.message);
      process.exitCode = 1;});
}
