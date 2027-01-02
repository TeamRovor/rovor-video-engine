import {COMMERCIAL_RECIPE,recordCommercialCapability,queueCommercial,readCommercial} from './native-commercial.mjs';
import {queueBackgroundMusic,readBackgroundMusic,backgroundMusicFile} from './background-music.mjs';
import {MEDIA_FORMAT,MEDIA_IMAGE,MEDIA_MAX_BODY,GRAPHICS_FORMAT,GRAPHICS_IMAGE,GRAPHICS_MAX_BODY,nativeMediaDemand,claimNativeMedia,finishNativeMedia,nativeGraphicsDemand,claimNativeGraphics,finishNativeGraphics,nativeMediaFile,saveGraphicsRevision} from './native-media.mjs';
import {serviceCatalogFile} from './project-service-catalog.mjs';
import {serviceCoverageLabels} from './service-coverage-opportunities.mjs';
import {clientMediaWorkbookFile} from './client-media-workbook.mjs';
import {VISION_BODY_MAX} from './hosted-chat-vision.mjs';
import {EMPLOYEE_GATEWAY,employeeGateway} from './employee-portal-gateway.mjs';
import {readProjectModelMemory,changeProjectModelMemory} from './project-model-memory.mjs';
import {withHostedPublicBusinessReference} from './hosted-chat-public-reference.mjs';
import {queueNativePython,readNativePython,claimNativePython,finishNativePython,pythonDemand,nativePythonFile} from './native-python.mjs';
import {queueHostedArtifactDecision} from './hosted-artifact-decision.mjs';
import {queueNativeTerminal,readNativeTerminal,listNativeTerminal,maintainNativeTerminal} from './native-terminal.mjs';
import {startPublicTerminalTask,readPublicTerminalTask,listPublicTerminalTasks,maintainPublicTerminalTasks} from './public-terminal.mjs';
import {archiveTerminalArtifact,terminalArchiveFile,deferCompletedBlenderArchive} from './terminal-archive.mjs';
import {advanceBusinessQuality} from './business-quality.mjs';
import {queueNextBusinessProject} from './business-next.mjs';
import {terminalPreviewFile,terminalPackageFile} from './terminal-preview.mjs';
import {originalAudioFile} from './original-audio.mjs';
import {VOICE_FORMAT,VOICE_MAX_BODY,readNativeVoice,queueNativeVoice,nativeVoiceDemand,claimNativeVoice,finishNativeVoice,nativeVoiceFile} from './native-voice.mjs';
import {projectWebsitePreview} from './project-website-preview.mjs';
import {motionEditionFile} from './project-portfolio-preview.mjs';
import {requestBusinessWork,maintainBusinessLanes} from './business-autonomy.mjs';
import {queueWebsiteCopyRepair} from './website-copy-repair.mjs';
import {queueBusinessResearchNext} from './business-research-next.mjs';
import {findWorkspace} from './workspace-search.mjs';
import {conceptIndex,generateConcept,conceptFile} from './concept-image.mjs';
import {observeArtworkTick,artworkIndex,queueManualArtwork,manualArtworkStatus,continueManualArtwork} from './artwork-lane.mjs';
import {readProjects,saveProject,changeProjectAssignment,changeProjectKnowledge,projectHandoff,projectReportQuery,readProjectRevision,ensureRovorProjectFromVerifiedWork,ensureClientOperationsFromVerifiedWork,creativeWorksheetFile} from './project-library.mjs';
import {projectDeliveryPacket} from './project-delivery-packet.mjs';
import {clientQuoteTemplateFile,CLIENT_QUOTE_PROJECT} from './client-quote-workbook.mjs';
import {listArtifacts} from './artifact-library.mjs';
import {recoveredTemplateFile} from './recovered-templates.mjs';
import {failedArtifactRecoveryFile} from './failed-artifact-recovery.mjs';
import {artifactDocx} from './artifact-docx.mjs';
import {reviewedBusinessDocument,maintainSupervisorReviews,quarantineExpiredCatalogCorrection,quarantineExpiredPublicSource} from './supervisor.mjs';
import {ownerDocumentIndex,saveOwnerDocument,removeOwnerDocument,ownerDocumentFile,readProjectDocuments,changeProjectDocument} from './owner-documents.mjs';
import {saveNativeAppDescriptor,readNativeAppIndex,nativeAppDescriptorFile} from './native-app-preview.mjs';
import {recordHostedRuntime,readWorkerContinuity} from './hosted-runtime-evidence.mjs';
import {usageScreen,hostedUsageSnapshot,requestCounts,scheduledHostedUsage,launch as launchConsole,channel as consoleChannel,authenticateConsoleWorker} from './omniroute-access.mjs';
import {readGoogleGeminiQuota} from './gemini-cloud-monitoring.mjs';
import {catalogBridgeStatus,refreshCatalogBridge,refreshOpenRouterAccountQuota} from './cloud-provider-catalog-bridge.mjs';
import {GROQ_CLOUD_ROUTE,groqCloudReady,cloudGroqChat,cloudGroqStatus} from './groq-cloud-chat.mjs';
import {probeGroqCatalogue} from './groq-quota-monitor.mjs';
import {submitIdea,listIdeas,listSavedIdeas,setIdeaArchive} from './idea-inbox.mjs';
import {submitDiscovery,discoveryStatus} from './discovery-inbox.mjs';
import {getRepoSource} from './repo-source.mjs';
import {listOwnerCanonicalAssignments,queueOwnerCanonicalAssignment} from './owner-canonical-assignment.mjs';
import {nativeDiscoveryTick,nativeDiscoveryStatus} from './native-github-discovery.mjs';
import {runCloudScheduledLanes,runGithubPatchLane} from './scheduled-lanes.mjs';
import {repoCatchupStatus,refreshRepoCatchup} from './repo-catchup.mjs';
import {reviewEvidence} from './review-evidence.mjs';
import {queueGithubPatch,githubPatchStatus,githubPatchTick,previewGithubPatchSource,queueGithubPatchTask,queueMultiFilePatchTask,repoWorktreeDemand,claimRepoWorktree,finishRepoWorktree,queueDirectHudRepair,directHudBatchParts,recoverDirectHudBatch,directHudRequestStatus,requestAutonomousHudWork,continueNativeCodePilotAfterResult,maintainDirectHudRequests,queueOwnerPassedHostedPatch,hudChatEditOptions,previewHudChatEdit,queueHudChatEdit,hudChatEditStatus,hudChatEditHistory,browserPatchPath} from './github-patch-gateway.mjs';
import {cloudGeminiModels,cloudGeminiChat,cloudGeminiUsage} from './cloud-gemini-chat.mjs';
import {intake as workforceIntake,control as workforceControl,status as workforceStatus,
  draft as workforceDraft,review as workforceReview,tick as workforceTick,recordNativeTick,cancelQueuedWorkforce,queueNaturalWork,typedWorkRequestStatus,typedWorkRequestId,validOwnerAssignmentProject,queueInitialBusinessProject}
  from './approved-workforce.mjs';
import {prepareBootstrap,activateBootstrap,bootstrapMode,recordHostedContact} from './hosted-bootstrap.mjs';
import {prepareCloudflareBootstrap,activateCloudflareBootstrap} from './hosted-cloudflare-bootstrap.mjs';
import {prepareBazaarBootstrap,activateBazaarBootstrap,revokeBazaarBootstrap} from './hosted-bazaarlink-bootstrap.mjs';
import {prepareRequesty,activateRequesty,revokeRequesty} from './hosted-requesty-free.mjs';
import {prepareKilo,activateKilo,revokeKilo} from './hosted-kilo-free.mjs';
import {policyResponse,claimHosted,authorizeHosted,retryHosted,finishHosted,closeHostedUncertain,verifiedHostedChatRoutes,hostedRouteAdmissionSummary,readHostedProviderPause,changeHostedProviderPause} from './hosted-workforce.mjs';
import {hostedChatCatalog,readyHostedChat,publishHostedChat,enqueueHostedChat,claimHostedChat,authorizeHostedChat,finishHostedChat,statusHostedChat,acknowledgeHostedReply,cancelHostedChat,expireHostedChat,recordHostedChatTransition,hostedChatIntakeStage,pruneHostedChatTransitions,pruneHostedChatUsage} from './hosted-chat-relay.mjs';
import {maintainHostedActions,hostedActionHealth} from './hosted-chat-actions.mjs';
import {hostedVisionLease,directHostedVision,directVisionClaim} from './hosted-direct-vision.mjs';
import {catalog as relayCatalog, publishCatalog, enqueue as enqueueChat, claim as claimChat, finish as finishChat, status as chatStatus, cancel as cancelChat, expire as expireChat} from './omniroute-chat-relay.mjs';
// Private telemetry only: no inference, job dispatch, or Mac control.
const PERIODS = new Set(['1m', '1h', '24h', '7d']);
// Private read-only short cache: never store access tokens, raw Google responses or credentials.
let geminiQuotaCache=null,geminiQuotaPending=null;
async function cachedGeminiQuota(env,now=Date.now()){
 if(geminiQuotaCache&&now-geminiQuotaCache.at<60000)return geminiQuotaCache.value;
 if(geminiQuotaPending)return geminiQuotaPending;
 const pending=readGoogleGeminiQuota(env,{now}).then(value=>{
   // Unconfigured/permission error state retries sooner than healthy readings.
   geminiQuotaCache={at:now,value};return value;
 }).finally(()=>{geminiQuotaPending=null;});
 geminiQuotaPending=pending;return pending;
}

const ROLES = new Set(['walter', 'mike', 'jane', 'jesse', 'gale', 'gus', 'saul', 'hank']);
const LIMIT = 32768;
const LOGIN = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="color-scheme" content="dark"><title>ROVOR · Sign in</title>
<style>
:root{color-scheme:dark;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;color:#ecf6ff;background:#07101a}*{box-sizing:border-box}
body{margin:0;min-height:100svh;display:grid;place-items:center;padding:max(24px,env(safe-area-inset-top)) max(18px,env(safe-area-inset-right)) max(24px,env(safe-area-inset-bottom)) max(18px,env(safe-area-inset-left));background:radial-gradient(ellipse at 50% 0,#12394d 0,transparent 58%),#07101a}
main{width:min(100%,440px);padding:clamp(22px,6vw,40px);border:1px solid #395c72;border-radius:26px;background:linear-gradient(160deg,#162635,#101a27 75%);box-shadow:0 24px 85px #0006}
.brand{display:flex;align-items:center;gap:12px;margin-bottom:32px}.mark{display:grid;place-items:center;width:44px;height:44px;border-radius:13px;border:1px solid #74c7e0;background:linear-gradient(145deg,#245a75,#11283c);color:#d4f8ff;font-size:24px;font-weight:700}
.brand span:last-child{font-weight:700;letter-spacing:.12em;font-size:13px}.brand small{display:block;color:#a3b8ca;font-weight:450;letter-spacing:0;margin-top:3px}
h1{font-size:clamp(28px,6vw,38px);line-height:1.12;letter-spacing:-.045em;margin:0 0 9px}p{color:#b8cbda;line-height:1.5;margin:0 0 26px;font-size:14px}
label{display:block;font-size:14px;font-weight:650;margin-bottom:8px;color:#e4f2fa}input,button{width:100%;min-height:52px;border-radius:12px;font:inherit;font-size:16px}
input{padding:10px 14px;border:1px solid #476679;background:#0a1521;color:#f1f8ff;outline:none}input:focus{border-color:#96dfff;box-shadow:0 0 0 3px #96dfff25}
button{margin-top:15px;border:1px solid #afe7ff;background:#bcecff;color:#102b3b;font-weight:700;cursor:pointer}button:disabled{opacity:.65;cursor:wait}button:focus-visible{outline:2px solid #e2f8ff;outline-offset:4px}
#status{min-height:22px;color:#f2c994;margin:12px 0 0;overflow-wrap:anywhere}.footer{margin:18px 0 0;padding-top:14px;border-top:1px solid #304453;color:#8faabd;font-size:12px;line-height:1.5}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
body{background:radial-gradient(ellipse at 50% 25%,#103e65,transparent 62%),linear-gradient(135deg,#030916,#091726 60%,#020712)}
body:before{content:"";position:fixed;inset:0;pointer-events:none;background:linear-gradient(#88dfff0c 1px,transparent 1px),linear-gradient(90deg,#88dfff0c 1px,transparent 1px);background-size:46px 46px;mask-image:radial-gradient(ellipse,#000,transparent 85%)}
main{position:relative;background:linear-gradient(145deg,#23496699,#0a192cd9 48%,#071121e8);border:1px solid #a4ddff49;box-shadow:inset 0 1px #efffff38,0 30px 100px #0008;border-radius:32px;backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}
.brand{flex-direction:column;text-align:center;gap:20px;margin:8px 0 26px}
.brand span:last-child{letter-spacing:.24em;color:#bcefff;font-size:12px}
.brand small{display:none}
.mark{position:relative;isolation:isolate;width:84px;height:84px;border-radius:50%;background:radial-gradient(circle at 45% 38%,#185a87,#071a32 65%);border:1px solid #80e9ff;box-shadow:0 0 36px #21bfff61,inset 0 0 16px #34c9ff52;font:italic 800 38px system-ui;text-shadow:0 0 16px #79eeff}
.mark:before,.mark:after{display:none;content:"";position:absolute;inset:-8px;border-radius:50%;background:conic-gradient(#5de5ff 0 19%,transparent 19% 24%,#5992da 24% 49%,transparent 49% 54%,#bbfaff 54% 79%,transparent 79% 86%,#5de5ff 86%);mask:radial-gradient(closest-side,transparent 94%,black 95%);-webkit-mask:radial-gradient(closest-side,transparent 94%,black 95%)}
.mark:after{inset:-15px;background:repeating-conic-gradient(#9ceaffaa 0deg 1deg,transparent 1deg 6deg)}
h1,main>p{text-align:center}h1{font-size:32px}main>p{font-size:14px;margin-bottom:22px}
input{background:#020a1588;border-color:#9bdcff55;border-radius:16px}
button{border-radius:16px;background:linear-gradient(115deg,#acfbff,#63c4ff);box-shadow:inset 0 1px white,0 6px 26px #22acff25;color:#031931}
#status:empty{display:none}.footer{margin-top:20px;color:#a9c1d6}
@media(max-height:620px){body{padding-block:12px}main{padding-block:20px}.brand{flex-direction:row;margin:4px 0 16px;justify-content:center}.mark{width:40px;height:40px;font-size:22px}.mark:after{display:none}h1{font-size:25px}main>p{margin-bottom:12px}}
</style><link rel="icon" href="data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20100%20100%22%3E%3Crect%20width%3D%22100%22%20height%3D%22100%22%20rx%3D%2223%22%20fill%3D%22%23101318%22%2F%3E%3Csvg%20x%3D%2212%22%20y%3D%2212%22%20width%3D%2276%22%20height%3D%2276%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%22210%20296%20850%20625%22%20fill%3D%22%23f3ead8%22%3E%3Cpath%20d%3D%22M215%20302H806C1008%20302%201067%20590%20879%20678L1053%20903H898A90%2090%200%201%200%20736%20889H467A90%2090%200%201%200%20301%20884H265Q215%20884%20215%20839V623L245%20580H400Q438%20580%20458%20608L620%20820H695L513%20580H759C833%20580%20833%20454%20759%20454H215Z%22%2F%3E%3Ccircle%20cx%3D%22385%22%20cy%3D%22852%22%20r%3D%2263%22%2F%3E%3Ccircle%20cx%3D%22819%22%20cy%3D%22852%22%20r%3D%2263%22%2F%3E%3C%2Fsvg%3E%3C%2Fsvg%3E"></head><body><main>
<div class="brand"><div class="mark" style="border-radius:24%;background:linear-gradient(145deg,#383b40,#090a0c 60%);border-color:#afa695;box-shadow:0 4px 16px #0006" aria-hidden="true"><svg width="80%" height="80%" style="display:block" xmlns="http://www.w3.org/2000/svg" viewBox="210 296 850 625" fill="url(#m)"><defs><linearGradient id="m" x2="0" y2="1"><stop stop-color="#fff9eb"/><stop offset=".55" stop-color="#cbb695"/><stop offset=".75" stop-color="#fff9eb"/><stop offset="1" stop-color="#a28c6b"/></linearGradient></defs><path d="M215 302H806C1008 302 1067 590 879 678L1053 903H898A90 90 0 1 0 736 889H467A90 90 0 1 0 301 884H265Q215 884 215 839V623L245 580H400Q438 580 458 608L620 820H695L513 580H759C833 580 833 454 759 454H215Z"/><circle cx="385" cy="852" r="63"/><circle cx="819" cy="852" r="63"/></svg></div><span>ROVOR DIGITAL<small>Private cloud workspace</small></span></div>
<h1>Welcome back</h1><p>Use your existing ROVOR access key to open Ask ROVOR, provider controls and the workforce. No second sign-in is needed.</p>
<form id="login"><label for="key">Access key</label><input id="key" type="password" autocomplete="current-password" autocapitalize="none" spellcheck="false" required><button id="submit" type="submit">Sign in</button></form>
<p id="status" role="status" aria-live="polite"></p><p><a id="direct-login" href="/login" target="_blank" rel="noopener noreferrer" hidden>Open the same private workspace directly</a></p><p class="footer">Private access · Your key is sent only to this ROVOR workspace.</p></main>
<script>
document.getElementById('login').onsubmit=async e=>{
 e.preventDefault();const key=document.getElementById('key'),submit=document.getElementById('submit'),status=document.getElementById('status'),direct=document.getElementById('direct-login');
 if(submit.disabled)return;
 submit.disabled=true;submit.textContent='Signing in…';status.textContent='';direct.hidden=true;
 try{
  const cleaned=key.value.replace(/^[\\s\\u200B\\uFEFF]+|[\\s\\u200B\\uFEFF]+$/g,'');
  const token=/^[a-f0-9]{64}$/i.test(cleaned)?cleaned:key.value;
  const r=await fetch('/login',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});
  key.value='';
  if(r.ok){
   status.textContent='Access key accepted. Confirming this browser session…';
   const session=await fetch('/login/check',{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error'});
   if(session.status!==204){status.textContent='Your key was accepted, but this browser did not retain the private session. Open the same workspace directly or try again.';direct.hidden=false;}else{
   const next=new URLSearchParams(location.search).get('next');
   const allowed=['/usage','/usage?view=cloud','/usage?view=24h','/usage?view=history','/api/hud/owner/omniroute','/workforce-review.html','/owner-activate'];
   const workspace=/^#workspace=(overview|ai|projects|files|creative|website|google|network|work|activity|system)$/.test(location.hash)?location.hash:'';
   location.replace(allowed.includes(next)?next:'/'+workspace);return;
   }
  }else if(r.status===401)status.textContent='Sign-in failed: this key was not accepted. Paste the original access key and try again.';
  else if(r.status===403){status.textContent='The embedded browser rejected this sign-in request. Open the same workspace directly if retrying does not work.';direct.hidden=false;}
  else status.textContent='The private sign-in service did not respond successfully. Your key has not changed; try again.';
 }catch{key.value='';status.textContent='Connection unavailable. Try again or open the same private workspace directly.';direct.hidden=false;}
 submit.disabled=false;submit.textContent='Sign in';key.focus();
};
</script></body></html>`;
// A device recovery page is not another login or a public escalation
// endpoint. The current browser must already have a signed private session;
// the Worker administrator must configure the exact expiring challenge.
const OWNER_ACTIVATION_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>ROVOR · Activate owner access</title>
<style>:root{color-scheme:dark;font-family:-apple-system,BlinkMacSystemFont,system-ui;background:#040c18;color:#edf6ff}*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:24px}main{width:min(100%,460px);padding:32px;background:#0c1c30;border:1px solid #244560;border-radius:24px}small{letter-spacing:.14em;color:#8ebad9}h1{margin:15px 0 8px;font-size:32px;letter-spacing:-.04em}p{font-size:15px;line-height:1.6;color:#a8c1d6}button,a{display:block;width:100%;padding:14px;border-radius:12px;font:600 15px system-ui;text-align:center;margin-top:12px;border:1px solid #4b7a9d;background:#c5e8ff;color:#061726;text-decoration:none}button:disabled{opacity:.5}code{display:block;overflow-wrap:anywhere;padding:12px;background:#071222;border-radius:10px;color:#a9ddff;font-size:12px} [hidden]{display:none!important}</style></head><body><main><small>ROVOR DIGITAL · PRIVATE WORKSPACE</small><h1>Activate owner access</h1><p>Keep your current login. Your administrator approves this exact browser once; other viewer and service credentials remain read-only.</p><p id="state" role="status" aria-live="polite">Checking current access…</p><code id="challenge" hidden></code><button id="begin" type="button" disabled>Request owner activation</button><button id="finish" type="button" hidden>Finish owner activation</button><a id="open" href="/#workspace=overview" hidden>Open your HUD</a></main><script>
(()=>{const state=document.getElementById('state'),begin=document.getElementById('begin'),finish=document.getElementById('finish'),challenge=document.getElementById('challenge'),open=document.getElementById('open');let current=null;
const post=(path,body)=>fetch(path,{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
const active=()=>{state.textContent='Owner access is active for this browser.';begin.hidden=true;finish.hidden=true;challenge.hidden=true;open.hidden=false;};
fetch('/api/hud/owner/session',{credentials:'same-origin',cache:'no-store'}).then(async r=>{const v=await r.json();if(r.ok&&v.owner_authenticated===true)active();else if(r.ok&&v.configured===true){state.textContent='Request approval for this signed-in browser.';begin.disabled=false;}else state.textContent='Owner access is not configured.';}).catch(()=>{state.textContent='Unable to check your existing login.';});
begin.onclick=async()=>{begin.disabled=true;state.textContent='Preparing this browser…';try{const ready=await post('/api/hud/chat/ready',{});if(!ready.ok)throw Error();const r=await post('/api/hud/owner/activate/start',{});const v=await r.json();if(r.ok&&v.already_owner===true){active();return;}if(!r.ok||typeof v.challenge!=='string'||!Number.isSafeInteger(v.expires_at))throw Error();current=v.challenge;if(typeof v.grant_value!=='string'||!/^v1\\.[a-f0-9-]{36}\\.[0-9]{13}\\.[a-f0-9]{64}$/.test(v.grant_value))throw Error();challenge.textContent=v.grant_value;challenge.hidden=false;finish.hidden=false;state.textContent='Waiting for approval of this exact device. This request expires in five minutes.';}catch{state.textContent='Activation request unavailable. Keep your existing private login and try again.';}finally{begin.disabled=false;}};
finish.onclick=async()=>{if(!current)return;finish.disabled=true;try{const r=await post('/api/hud/owner/activate/finish',{challenge:current});if(!r.ok){state.textContent='Device not approved or request expired. Request activation again if needed.';return;}const check=await fetch('/api/hud/owner/session',{credentials:'same-origin',cache:'no-store'});const v=await check.json();if(!check.ok||v.owner_authenticated!==true)throw Error();active();}catch{state.textContent='Owner access could not be confirmed.';}finally{finish.disabled=false;}};
})();
</script></body></html>`;
// The access link contains a one-use credential only in the fragment. This
// public shell returns no private data; actual redemption requires the same
// existing signed-in reader browser and a protected administrator grant.
const ACCESS_CONTINUE_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ROVOR · Continue</title><style>body{font:17px system-ui;background:#07101a;color:#ecf6ff;display:grid;place-items:center;min-height:100dvh;margin:0}main{max-width:420px;padding:32px}a{color:#b4e8ff}</style></head><body><main><h1>Opening ROVOR</h1><p id="state" role="status">Connecting your existing session…</p><a href="/#workspace=ai">Open Ask ROVOR</a></main><script>
(async()=>{const state=document.getElementById('state'),token=location.hash.slice(1);history.replaceState(null,'',location.pathname);
if(!/^[a-f0-9]{64}$/.test(token)){state.textContent='This link is incomplete or has already been opened.';return;}
try{const r=await fetch('/api/hud/access/continue',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});
if(r.status===204){location.replace('/#workspace=overview');return;}
state.textContent=r.status===401||r.status===403?'Open this link in the browser where you already signed into ROVOR.':'This access link expired or was already used.';
}catch{state.textContent='Connection unavailable. Reopen the original link to try again.';}})();
</script></body></html>`;
// The private HUD's static responses are authenticated too. Never let an
// intermediary or browser reuse an old authenticated stylesheet or script.
function privateAsset(asset){
 const headers=new Headers(asset.headers);
 headers.set('Cache-Control','private, no-store');
 headers.append('Vary','Authorization, Cookie');
 headers.set('X-Content-Type-Options','nosniff');
 return new Response(asset.body,{status:asset.status,statusText:asset.statusText,headers});
}
// Keep the shared drawer and source readers. Never send the classic home tree
// to the private origin, even if the module fails or a legacy bookmark is used.
export function privateWorkspaceShell(html){
 const start=html.indexOf('<div class="hud" id="hud">');
 const end=html.indexOf('<div id="screen" class="screen" hidden>',start);
 if(start<0||end<=start||!html.includes('<html lang="en">')||!html.includes('<head>'))throw Error('private_shell_shape');
 const shell=html.slice(0,start)+'<div id="rovor-workspace-host" hidden></div>\n'+html.slice(end);
 return shell.replace('<html lang="en">','<html lang="en" class="private-workspace">')
  .replace('<head>','<head>'+WORKSPACE_BOOT);
}
const WORKSPACE_BOOT=`<script>
 for(const href of ['/operator-workspace-start.mjs','/operator-workspace.mjs','/mission-atlas.mjs']){
  const link=document.createElement('link');link.rel='modulepreload';link.href=href;document.head.append(link);
 }
 setTimeout(()=>{const retry=document.getElementById('workspace-reload');if(retry&&!document.body.classList.contains('rw-active'))retry.hidden=false;},9000);</script>`;
const CLOUD_START = `<link rel="stylesheet" href="/hud-mobile.css"><script src="/hud-quota.js"></script><script src="/hud-chat.js"></script><script>document.getElementById('connectOmniRoute')?.remove();window.ROVOR_OMNIROUTE_REQUEST=(resource,opts)=>fetch(resource,{...opts,credentials:'same-origin'});window.ROVOR_START_OMNIROUTE?.();window.ROVOR_QUOTA_BOARD?.start?.();</script><link rel="stylesheet" href="/operator-workspace.css"><script type="module" src="/operator-workspace-start.mjs"></script>`;
const response = (status, body) => Response.json(body, {status, headers: {
  'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
}});
const fail = () => { throw Error('invalid_snapshot'); };
const integer = x => Number.isSafeInteger(x) && x >= 0 ? x : fail();
const optional = x => x == null ? null : integer(x);
const label = (x, max = 200) => typeof x === 'string' && x.length <= max && !/[\u0000-\u001f]/.test(x) ? x : fail();
const nullableLabel = x => x == null ? null : label(x);
const flag = x => typeof x === 'boolean' ? x : fail();
const ratio = x => x == null ? null : typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 100 ? x : fail();


// A cached quota is provider evidence, not an inferred request-share limit.
// Keep only approved fields; never forward connection IDs, credentials or raw responses.
const QUOTA_ID = /^[A-Za-z0-9][A-Za-z0-9._:/+@-]{0,199}$/;
const QUOTA_UNITS = new Set(['requests', 'tokens', 'credits', 'units', 'percent', 'provider units']);
const quotaIdentifier = x => typeof x === 'string' && QUOTA_ID.test(x) ? x : fail();
const quotaAmount = x => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 1e15 ? x : fail();
const quotaDate = x => {
  const parsed = typeof x === 'string' ? Date.parse(x) : NaN;
  return Number.isFinite(parsed) && parsed > 0 && parsed < Date.UTC(2100, 0, 1) ? parsed : fail();
};
function sanitizeQuota(input, connections, now) {
  const configured = connections.reduce((n, c) => n + c.connection_count, 0);
  const empty = {source: 'omniroute_provider_limits_cache', freshness: 'unavailable',
    records: [], counts: {configured, with_limits: 0}, checked_at: new Date(now).toISOString()};
  if (input == null) return empty; // Older reporters have no quota support.
  if (input.source !== empty.source || !Array.isArray(input.records) || input.records.length > 100) fail();
  const available = new Map(connections.map(c => [c.provider, c.connection_count]));
  const seen = new Set(), records = [];
  for (const r of input.records) {
    const provider = quotaIdentifier(r?.provider), model_id = quotaIdentifier(r?.model_id);
    const account_slot = integer(r.account_slot);
    if (!account_slot || account_slot > (available.get(provider) || 0)) fail();
    const key = JSON.stringify([provider, account_slot, model_id]);
    if (seen.has(key)) fail();
    seen.add(key);
    if (r.evidence !== 'recent_authenticated_local_provider_cache' ||
        r.scope !== 'model_on_provider_account' || !QUOTA_UNITS.has(r.unit)) fail();
    const total = quotaAmount(r.total), used = quotaAmount(r.used);
    if (!total || used > total) fail();
    const fetched = quotaDate(r.fetched_at);
    if (fetched > now + 300000 || fetched < now - 5400000) continue;
    const reset = r.reset_at == null ? null : quotaDate(r.reset_at);
    // Never show a previous window's remaining allowance as current.
    if (reset !== null && (reset <= now || reset < fetched)) continue;
    records.push({provider, account_slot, model_id, used, total,
      remaining: total - used, used_percent: 100 * used / total,
      unit: r.unit, fetched_at: new Date(fetched).toISOString(),
      reset_at: reset === null ? null : new Date(reset).toISOString(),
      evidence: r.evidence, scope: r.scope});
  }
  return {source: empty.source,
    freshness: records.length ? 'recent_provider_cache' : 'no_fresh_supported_limits',
    records, counts: {configured, with_limits: new Set(records.map(r => r.provider + ':' + r.account_slot)).size},
    checked_at: new Date(now).toISOString()};
}
function expireQuota(snapshot, now) {
  if (!snapshot?.quota?.records) return snapshot;
  snapshot.quota.records = snapshot.quota.records.filter(r => !r.reset_at || Date.parse(r.reset_at) > now);
  snapshot.quota.counts.with_limits =
    new Set(snapshot.quota.records.map(r => r.provider + ':' + r.account_slot)).size;
  snapshot.quota.freshness = snapshot.quota.records.length ? 'recent_provider_cache' : 'no_fresh_supported_limits';
  return snapshot;
}

const USAGE_PROVIDERS = new Set(['gemini', 'groq', 'openrouter', 'mistral', 'cloudflare', 'cohere', 'nvidia', 'sambanova', 'huggingface']);
const USAGE_STATES = new Set(['fresh', 'stale', 'unavailable']);
const USAGE_COVERAGE = new Set(['complete', 'partial', 'stale', 'unavailable']);
const USAGE_PERIODS = ['rolling_minute', 'rolling_hour', 'pacific_day'];
function sanitizeRequestUsage(input, now) {
  const empty = {source: 'omniroute_durable_call_logs', freshness: 'unavailable', coverage: 'unavailable',
    observed_at: new Date(now).toISOString(), rolling_window_start: null, pacific_day_start: null, pacific_day_reset: null, providers: []};
  if (input == null) return empty;
  if (input.source !== empty.source || !USAGE_STATES.has(input.freshness) || !USAGE_COVERAGE.has(input.coverage) ||
      !Array.isArray(input.providers) || input.providers.length !== USAGE_PROVIDERS.size) fail();
  const date = value => {
    const time = Date.parse(value);
    if (!Number.isFinite(time) || time > now + 26 * 60 * 60 * 1000 || time < now - 26 * 60 * 60 * 1000) fail();
    return new Date(time).toISOString();
  };
  const count = value => value == null ? null : integer(value);
  const tokenCoverage = value => ['complete', 'partial', 'unknown'].includes(value) ? value : fail();
  const counters = value => Object.fromEntries(USAGE_PERIODS.flatMap(period => [
    ['attempts_' + period, integer(value['attempts_' + period])],
    ['successes_' + period, integer(value['successes_' + period])],
    ['failures_' + period, integer(value['failures_' + period])],
    ['rate_limit_errors_' + period, integer(value['rate_limit_errors_' + period])],
    ...['input', 'output'].flatMap(kind => [
      [kind + '_tokens_recorded_' + period, count(value[kind + '_tokens_recorded_' + period])],
      [kind + '_tokens_coverage_' + period, tokenCoverage(value[kind + '_tokens_coverage_' + period])]])
  ]));
  const seen = new Set();
  const providers = input.providers.map(p => {
    const provider = label(p?.provider);
    if (!USAGE_PROVIDERS.has(provider) || seen.has(provider)) fail();
    seen.add(provider);
    if (!Array.isArray(p.models) || p.models.length > 500) fail();
    const modelIDs = new Set();
    const models = p.models.map(m => {
      const model_id = label(m?.model_id);
      if (modelIDs.has(model_id)) fail();
      modelIDs.add(model_id);
      return {model_id, ...counters(m), last_rate_limit_at: m.last_rate_limit_at == null ? null : date(m.last_rate_limit_at),
        retry_after_at: m.retry_after_at == null ? null : date(m.retry_after_at)};
    });
    return {provider, configured: flag(p.configured), ...counters(p), last_rate_limit_at: p.last_rate_limit_at == null ? null : date(p.last_rate_limit_at),
      retry_after_at: p.retry_after_at == null ? null : date(p.retry_after_at), employee_attribution: p.employee_attribution === 'unknown' ? 'unknown' : fail(), models};
  });
  if (seen.size !== USAGE_PROVIDERS.size) fail();
  return {source: empty.source, freshness: input.freshness, coverage: input.coverage, observed_at: date(input.observed_at),
    rolling_window_start: date(input.rolling_window_start), pacific_day_start: date(input.pacific_day_start),
    pacific_day_reset: date(input.pacific_day_reset), providers};
}

// Bound and allowlist scheduler counters received from the Mac. This is
// diagnostic evidence only and does not authorize dispatch or infer success.
function sanitizeDispatch(input, now, recentHeartbeat) {
  if (!recentHeartbeat || input == null) return {status:'unavailable_or_stale'};
  if (typeof input !== 'object' || Array.isArray(input)) fail();
  if (input.status === 'unavailable_or_stale') return {status:'unavailable_or_stale'};
  if (input.status !== 'recent_scheduler_report') fail();
  const reasons = new Set(['paced_wait','rolling_quota','eligible',
    'no_queued_work','existing_work_running','stop_requested',
    'failure_circuit_requires_review',
    'independent_pool_capacity_checked_per_claim','unknown']);
  if (!reasons.has(input.reason)) fail();
  const numberOrNull = (value, max) => {
    if (value == null) return null;
    const n = integer(value);
    if (n > max) fail();
    return n;
  };
  const next = input.next_eligible_at;
  let next_eligible_at = null;
  if (next != null) {
    if (typeof next !== 'number' || !Number.isFinite(next) ||
        next < now / 1000 - 86400 || next > now / 1000 + 172800) fail();
    next_eligible_at = next;
  }
  return {status: 'recent_scheduler_report', reason: input.reason,
    claims_last_24h: numberOrNull(input.claims_last_24h,100000),
    max_claims_24h: numberOrNull(input.max_claims_24h,100000),
    queued: numberOrNull(input.queued,100000),
    running: numberOrNull(input.running,100000),
    needs_review: numberOrNull(input.needs_review,100000),
    last_tick_executed: numberOrNull(input.last_tick_executed,9),
    next_eligible_at};
}

export function sanitize(doc, now = Date.now()) {
  if (doc?.source !== 'local_omniroute_read_only_bridge' || !PERIODS.has(doc.period)) fail();
  const observed = Date.parse(doc.snapshot_at);
  if (!Number.isFinite(observed) || observed < now - 120000 || observed > now + 5000) fail();
  if (!Array.isArray(doc.models) || doc.models.length > 50 || !Array.isArray(doc.connections) || doc.connections.length > 100) fail();
  const models = doc.models.map(m => ({id: label(m.id), name: label(m.name), provider: nullableLabel(m.provider),
    requests: optional(m.requests), tokens: optional(m.tokens), request_share_percent: ratio(m.request_share_percent), quota_used_percent: null}));
  if (new Set(models.map(m => m.id)).size !== models.length) fail();
  const connections = doc.connections.map(c => ({provider: label(c.provider), name: label(c.name),
    connection_count: integer(c.connection_count), enabled_count: integer(c.enabled_count)}));
  if (new Set(connections.map(c => c.provider)).size !== connections.length || connections.some(c => c.enabled_count > c.connection_count)) fail();
  // New reporters expose one sanitized status per configured account, never IDs,
  // labels, API keys, or endpoint credentials. Older reporters omit this field.
  const connection_slots = doc.connection_slots == null ? null : (() => {
    if (!Array.isArray(doc.connection_slots) || doc.connection_slots.length > 100) fail();
    const seen = new Set(), counts = new Map(), enabled = new Map();
    const available = new Map(connections.map(c => [c.provider, c]));
    const slots = doc.connection_slots.map(s => {
      const provider = label(s?.provider), account_slot = integer(s?.account_slot), active = flag(s?.enabled);
      const group = available.get(provider);
      if (!group || account_slot < 1 || account_slot > group.connection_count) fail();
      const key = provider + ':' + account_slot;
      if (seen.has(key)) fail();
      seen.add(key);
      counts.set(provider, (counts.get(provider) || 0) + 1);
      if (active) enabled.set(provider, (enabled.get(provider) || 0) + 1);
      return {provider, account_slot, enabled: active};
    });
    if (slots.length !== connections.reduce((n,c)=>n+c.connection_count,0)) fail();
    for (const g of connections) {
      if ((counts.get(g.provider) || 0) !== g.connection_count || (enabled.get(g.provider) || 0) !== g.enabled_count) fail();
    }
    return slots;
  })();
  const workforce = doc.workforce;
  if (!workforce || !Array.isArray(workforce.employees) || workforce.employees.length > 8) fail();
  if (!['existing_worker_sqlite_read_only', 'worker_state_unavailable'].includes(workforce.source)) fail();
  const employees = workforce.employees.map(e => {
    if (!ROLES.has(e.id)) fail();
    const j = e.latest_job;
    return {id: e.id, name: e.id[0].toUpperCase() + e.id.slice(1), status: label(e.status),
      queued_jobs: integer(e.queued_jobs), running_jobs: integer(e.running_jobs),
      host_heartbeat: flag(e.host_heartbeat), online_verified: flag(e.online_verified),
      latest_job: j == null ? null : {state: label(j.state), task: label(j.task, 300),
        updated_at: typeof j.updated_at === 'number' && Number.isFinite(j.updated_at) && j.updated_at >= 0 ? j.updated_at : fail(),
        assigned_route: nullableLabel(j.assigned_route), configured_model: nullableLabel(j.configured_model),
        actual_model: nullableLabel(j.actual_model), model_attribution: label(j.model_attribution), current: flag(j.current)}};
  });
  if (new Set(employees.map(e => e.id)).size !== employees.length) fail();
  if (workforce.source === 'existing_worker_sqlite_read_only' && employees.length !== 8) fail();
  const h = workforce.heartbeat || {};
  const snapshot = {schema_version: 1, source: doc.source, snapshot_at: new Date(observed).toISOString(), period: doc.period,
    request_count: integer(doc.request_count), connection_count: integer(doc.connection_count), inventory_count: models.length,
    usage_coverage: ['complete_aggregate', 'partial_top_50_or_unattributed'].includes(doc.usage_coverage) ? doc.usage_coverage : fail(),
    quota_state: 'unknown_not_estimated', models, connections, connection_slots, quota: sanitizeQuota(doc.quota, connections, now),
    request_usage: sanitizeRequestUsage(doc.request_usage, now),
    workforce: {source: workforce.source, employees, unassigned_jobs: optional(workforce.unassigned_jobs),
      dispatch: sanitizeDispatch(workforce.dispatch, now, h.recent === true),
      heartbeat: {available: flag(h.available), recent: h.recent === true, age_seconds: optional(h.age_seconds),
        last_tick_dispatch: nullableLabel(h.last_tick_dispatch)}}};
  if (connections.reduce((n, c) => n + c.connection_count, 0) !== snapshot.connection_count) fail();
  if (models.reduce((n, m) => n + (m.requests || 0), 0) > snapshot.request_count) fail();
  if (new TextEncoder().encode(JSON.stringify(snapshot)).length > LIMIT) fail();
  return snapshot;
}

async function authorized(request, secret) {
  if (typeof secret !== 'string' || secret.length < 32) return false;
  const supplied = request.headers.get('Authorization') || '';
  if (supplied.length > 256) return false;
  const digest = async value => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
  const [a, b] = await Promise.all([digest(supplied), digest('Bearer ' + secret)]);
  let different = 0;
  for (let i = 0; i < a.length; i++) different |= a[i] ^ b[i];
  return different === 0;
}

// Owner sessions are distinct from viewer and server-writer credentials.
// The owner and existing browser reader login expire together. The reader
// credential remains distinct: it never confers owner authority on its own.
const OWNER_COOKIE='rovor_hud_owner',OWNER_SESSION_MS=7*86400000,OWNER_MAX_AGE=604800;
const OWNER_DEVICE_TTL=5*60000,OWNER_DEVICE_ID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
function ownerConfigured(env){
  const key=env?.HUD_OWNER_TOKEN;
  return typeof key==='string'&&/^[!-~]{32,200}$/.test(key)&&
    key!==env.HUD_READER_TOKEN&&key!==env.HUD_WRITER_TOKEN;
}
function cookieValue(request,name){
  const matches=String(request.headers.get('Cookie')||'').split(';').map(x=>x.trim())
    .filter(x=>x.startsWith(name+'='));
  if(matches.length!==1)return null;
  try{return decodeURIComponent(matches[0].slice(name.length+1));}catch{return null;}
}
async function privateSignature(secret,payload){
  const enc=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',enc.encode(secret),
    {name:'HMAC',hash:'SHA-256'},false,['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(payload))),
    b=>b.toString(16).padStart(2,'0')).join('');
}
async function newOwnerSession(env,now){
  const payload='v1.'+(now+OWNER_SESSION_MS)+'.'+crypto.randomUUID();
  return payload+'.'+await privateSignature(env.HUD_OWNER_TOKEN,payload);
}
async function ownerSession(request,env,now){
  if(!ownerConfigured(env))return false;
  const raw=cookieValue(request,OWNER_COOKIE);
  if(typeof raw!=='string'||raw.length>160)return false;
  const match=/^(v1\.([0-9]{13})\.[a-f0-9-]{36})\.([a-f0-9]{64})$/.exec(raw);
  if(!match||Number(match[2])<=now||Number(match[2])>now+OWNER_SESSION_MS)return false;
  const expected=await privateSignature(env.HUD_OWNER_TOKEN,match[1]);let difference=0;
  for(let i=0;i<64;i++)difference|=expected.charCodeAt(i)^match[3].charCodeAt(i);
  return difference===0;
}

// The existing browser login now permits explicit hosted chat, not any
// owner operation. Separate signed random cookies isolate each browser's
// short-lived job receipts even when both browsers know the reader login.
const CHAT_COOKIE='__Host-rovor_chat',CHAT_SESSION_MS=7*86400000;
async function chatSignature(env,payload){return privateSignature(env.HUD_WRITER_TOKEN,'hosted-chat:'+payload);}
async function chatSession(request,env,now){
  const raw=cookieValue(request,CHAT_COOKIE);
  if(typeof raw!=='string'||raw.length>160)return null;
  const match=/^(v1\.([0-9]{13})\.[a-f0-9-]{36})\.([a-f0-9]{64})$/.exec(raw);
  if(!match||Number(match[2])<=now||Number(match[2])>now+CHAT_SESSION_MS)return null;
  const expected=await chatSignature(env,match[1]);let difference=0;
  for(let i=0;i<64;i++)difference|=expected.charCodeAt(i)^match[3].charCodeAt(i);
  if(difference!==0)return null;
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),b=>b.toString(16).padStart(2,'0')).join('');
}
async function newChatSession(env,now){
  const payload='v1.'+(now+CHAT_SESSION_MS)+'.'+crypto.randomUUID();
  return CHAT_COOKIE+'='+payload+'.'+await chatSignature(env,payload)+'; Path=/; Max-Age=604800; Secure; HttpOnly; SameSite=Strict';
}
async function chatBrowser(request,env){
  if(request.headers.has('Authorization'))return false;
  const fetchSite=request.headers.get('Sec-Fetch-Site');
  if(fetchSite&&fetchSite!=='same-origin')return false;
  const raw=cookieValue(request,'rovor_hud_reader');
  return typeof raw==='string'&&await authorized({headers:new Headers({Authorization:'Bearer '+raw})},env.HUD_READER_TOKEN);
}

// Only the existing Worker administrator can provision the matching
// HUD_OWNER_DEVICE_GRANT secret. A D1 writer or a reader key alone cannot
// mint an owner cookie. The record binds the grant to one signed browser.
async function ownerDeviceActivation(request,env,now,operation){
 if(!ownerConfigured(env)||!await chatBrowser(request,env))return response(403,{error:'owner_device_access_required'});
 const origin=new URL(request.url).origin;
 if(request.method!=='POST'||request.headers.get('Origin')!==origin)return response(403,{error:'origin_denied'});
 const session=await chatSession(request,env,now);
 if(!session)return response(403,{error:'chat_session_required'});
 let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_owner_activation'});}
 if(!body||typeof body!=='object'||Array.isArray(body))return response(400,{error:'invalid_owner_activation'});
 if(operation==='start'){
  if(Object.keys(body).length!==0)return response(400,{error:'invalid_owner_activation'});
  if(await ownerSession(request,env,now))return response(200,{already_owner:true});
  const id=crypto.randomUUID(),expires=now+OWNER_DEVICE_TTL;
  await env.DB.batch([
   env.DB.prepare('DELETE FROM hud_owner_device_activation WHERE expires_at<=?').bind(now),
   env.DB.prepare(`INSERT INTO hud_owner_device_activation(id,session_sha256,created_at,expires_at)
    SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM hud_owner_device_activation)<32
    ON CONFLICT(session_sha256) DO NOTHING`).bind(id,session,now,expires)
  ]);
  const row=await env.DB.prepare('SELECT id,expires_at FROM hud_owner_device_activation WHERE session_sha256=? AND expires_at>? AND consumed_at IS NULL').bind(session,now).first();
  if(!row||!OWNER_DEVICE_ID.test(row.id)||!Number.isSafeInteger(row.expires_at)||row.expires_at>expires)return response(429,{error:'owner_activation_unavailable'});
  const signature=await privateSignature(env.HUD_OWNER_TOKEN,'owner-device:'+row.id+'.'+row.expires_at+'.'+session);
  return response(200,{challenge:row.id,expires_at:row.expires_at,grant_value:'v1.'+row.id+'.'+row.expires_at+'.'+signature});
 }
 if(Object.keys(body).join(',')!=='challenge'||!OWNER_DEVICE_ID.test(body.challenge||''))return response(400,{error:'invalid_owner_activation'});
 const grant=typeof env.HUD_OWNER_DEVICE_GRANT==='string'&&env.HUD_OWNER_DEVICE_GRANT.length<140?
   /^v1\.([a-f0-9-]{36})\.([0-9]{13})\.([a-f0-9]{64})$/.exec(env.HUD_OWNER_DEVICE_GRANT):null;
 if(!grant||grant[1]!==body.challenge||Number(grant[2])<=now||Number(grant[2])>now+OWNER_DEVICE_TTL)return response(403,{error:'owner_activation_not_approved'});
 // The administrator-provisioned grant also signs the exact session digest.
 // A database-only writer cannot alter the session binding of an approved
 // challenge and claim an owner cookie on a different browser.
 const expected=await privateSignature(env.HUD_OWNER_TOKEN,'owner-device:'+grant[1]+'.'+grant[2]+'.'+session);
 let difference=0;for(let i=0;i<64;i++)difference|=expected.charCodeAt(i)^grant[3].charCodeAt(i);
 if(difference!==0)return response(403,{error:'owner_activation_not_approved'});
 // Sign before consuming so a signer error cannot consume a valid request.
 const signed=await newOwnerSession(env,now);
 const consumed=await env.DB.prepare(`UPDATE hud_owner_device_activation SET consumed_at=?
  WHERE id=? AND session_sha256=? AND consumed_at IS NULL AND expires_at=? AND expires_at>? AND created_at<=?
  RETURNING id`).bind(now,body.challenge,session,Number(grant[2]),now,now).first();
 if(consumed?.id!==body.challenge)return response(403,{error:'owner_activation_not_approved'});
 const headers=new Headers({'Cache-Control':'no-store'});
 headers.append('Set-Cookie','rovor_hud_reader='+encodeURIComponent(env.HUD_READER_TOKEN)+'; Path=/; Max-Age='+OWNER_MAX_AGE+'; Secure; HttpOnly; SameSite=Strict');
 headers.append('Set-Cookie',OWNER_COOKIE+'='+encodeURIComponent(signed)+'; Path=/api/hud/; Max-Age='+OWNER_MAX_AGE+'; Secure; HttpOnly; SameSite=Strict');
 return new Response(null,{status:204,headers});
}

// Redemption can grant only the existing private owner session and requires
// both an existing reader login and a short-lived one-use operator-issued link.
async function continueAccess(request,env,now){
 const origin=new URL(request.url).origin;
 if(request.method!=='POST'||request.headers.get('Origin')!==origin||!ownerConfigured(env)||!await chatBrowser(request,env))
  return response(403,{error:'access_session_required'});
 let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_access_link'});}
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).join(',')!=='token'||typeof body.token!=='string'||!(/^[a-f0-9]{64}$/).test(body.token))
  return response(400,{error:'invalid_access_link'});
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(body.token))),b=>b.toString(16).padStart(2,'0')).join('');
 const signed=await newOwnerSession(env,now);
 const consumed=await env.DB.prepare(`UPDATE hud_owner_access_links SET consumed_at=? WHERE digest=? AND consumed_at IS NULL
  AND issued_at<=? AND expires_at>? AND expires_at-issued_at<=900000 RETURNING digest`).bind(now,digest,now,now).first();
 if(consumed?.digest!==digest)return response(410,{error:'access_link_unavailable'});
 const headers=new Headers({'Cache-Control':'no-store'});
 headers.append('Set-Cookie','rovor_hud_reader='+encodeURIComponent(env.HUD_READER_TOKEN)+'; Path=/; Max-Age='+OWNER_MAX_AGE+'; Secure; HttpOnly; SameSite=Strict');
 headers.append('Set-Cookie',OWNER_COOKIE+'='+encodeURIComponent(signed)+'; Path=/api/hud/; Max-Age='+OWNER_MAX_AGE+'; Secure; HttpOnly; SameSite=Strict');
 return new Response(null,{status:204,headers});
}

async function boundedJSON(request,max=LIMIT,accept=null) {
  if (Number(request.headers.get('Content-Length') || 0) > max) fail();
  if (!request.body) fail();
  const reader = request.body.getReader();
  const chunks = []; let size = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) { await reader.cancel(); fail(); }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    const value=JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes));
    if(accept&&!accept(value,size))fail();return value;
  } finally { reader.releaseLock(); }
}

export async function latest(db, period, now = Date.now()) {
  if (!PERIODS.has(period)) throw Error('period_invalid');
  const row = await db.prepare('SELECT * FROM hud_latest WHERE period = ?').bind(period).first();
  if (!row) return {source: 'cloud_hud_telemetry', connection: 'never_received', snapshot: null};
  const age = Math.max(0, now - row.observed_at);
  return {source: 'cloud_hud_telemetry', connection: age <= 15000 ? 'fresh' : 'stale',
    received_at: new Date(row.received_at).toISOString(), age_seconds: Math.floor(age / 1000),
    snapshot: expireQuota(JSON.parse(row.body), now)};
}

const CHAT_MODELS = ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/qwen/qwen2.5-coder-32b-instruct',
  '@cf/mistralai/mistral-small-3.1-24b-instruct', '@cf/google/gemma-3-12b-it', '@cf/meta/llama-3.1-8b-instruct'];
const CHAT_SYSTEM = 'You are ROVOR, the assistant inside the Rovor Digital HUD. You can answer questions only. You cannot launch employees, commit code, schedule jobs, or perform background tasks. Never claim an action is running or completed without a real tool receipt. Never promise to deliver work in an hour or later. Be concise, precise, and explicitly acknowledge limitations.';

async function chat(request, env, now, fetcher = fetch) {
  if (request.headers.get('Origin') !== new URL(request.url).origin) return response(403, {error: 'origin_denied'});
  let body; try { body = await boundedJSON(request); } catch { return response(400, {error: 'invalid_chat'}); }
  if(body?.model===GROQ_CLOUD_ROUTE)return cloudGroqChat(body,env,env.DB,now,fetcher);
  if (!env.AI) return response(503, {error: 'chat_not_configured'});
  if (!CHAT_MODELS.includes(body.model) || !Array.isArray(body.messages)) return response(400, {error: 'model_not_available'});
  const messages = body.messages.slice(-20)
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map(m => ({role: m.role, content: m.content.slice(0, 6000)}));
  if (!messages.length) return response(400, {error: 'invalid_chat'});
  let system = CHAT_SYSTEM;
  if (body.context === true) {
    try {
      const live = await latest(env.DB, '24h', now);
      system += ' Latest recorded HUD telemetry (may be stale; say so if connection is not fresh): ' + JSON.stringify(live).slice(0, 6000);
    } catch {}
  }
  let upstream;
  try { upstream = await env.AI.run(body.model, {messages: [{role: 'system', content: system}, ...messages], stream: true, max_tokens: 1024}); }
  catch { return response(502, {error: 'chat_upstream_failed'}); }
  // Workers AI streams {"response": "..."}; the HUD client reads OpenAI-style deltas.
  const dec = new TextDecoder(), enc = new TextEncoder(); let buf = '';
  const out = upstream.pipeThrough(new TransformStream({
    transform(chunk, ctl) {
      buf += dec.decode(chunk, {stream: true});
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') { ctl.enqueue(enc.encode('data: [DONE]\n\n')); continue; }
        try {
          const j = JSON.parse(data), piece = j.response ?? j.choices?.[0]?.delta?.content;
          if (typeof piece === 'string' && piece) ctl.enqueue(enc.encode('data: ' + JSON.stringify({choices: [{delta: {content: piece}}]}) + '\n\n'));
        } catch {}
      }
    }
  }));
  return new Response(out, {headers: {'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'}});
}

// A deliberately narrow, real web tool. No model call, browser credential,
// arbitrary URL, proxy, raw HTML export, script execution or external write.
// The first approved website is the user's existing public company home.
const WEBSITE_TOOL_URL='https://rovordigital.com/';
const WEBSITE_TOOL_HOSTS=new Set(['rovordigital.com','www.rovordigital.com']);
const WEBSITE_TOOL_INTERVAL=15*60000,WEBSITE_MAINTENANCE_INTERVAL=12*3600000,WEBSITE_TOOL_MAX_BYTES=512*1024;
const websiteTarget=u=>u.protocol==='https:'&&WEBSITE_TOOL_HOSTS.has(u.hostname)&&!u.port&&
 !u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash;
const textOne=(v,max=180)=>String(v||'').replace(/<[^>]*>/g,' ').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
// Static markup observations only, not a DOM, language-tag validation, ACT
// verdict, or proof of actual browser zoom. Suppress template/raw-text content
// and distinguish incomplete or ambiguous markup from a missing declaration.
function webAttributes(tag,name){
 if(tag.length>16384)return null;
 const attrs=new Map(),tail=tag.slice(name.length+1,-1),pattern=/\s+([^\s=/>"'<`]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>`]+)))?/gy;
 let offset=0;
 while(offset<tail.length){
  if(/^\s*\/?\s*$/.test(tail.slice(offset)))break;
  pattern.lastIndex=offset;const match=pattern.exec(tail);if(!match)return null;
  const key=match[1].toLowerCase();if(attrs.has(key)||attrs.size>=128)return null;
  attrs.set(key,match[2]??match[3]??match[4]??'');offset=pattern.lastIndex;
 }
 return attrs;
}
export function staticWebsiteAccessibility(markup){
 const source=markup.replace(/^\s*(?:<!doctype\s+[^>]*>\s*)?/i,'');
 const tagPattern=/<\/?([a-z][a-z0-9:-]*)(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>/gi;
 const root=tagPattern.exec(source),rootSeen=root?.index===0&&root[1].toLowerCase()==='html'&&!root[0].startsWith('</');
 let language='unobserved',offset=0;
 if(rootSeen){
  const attrs=webAttributes(root[0],root[1]);offset=tagPattern.lastIndex;
  if(attrs){const lang=attrs.get('lang');language=lang===undefined?'missing':!lang.trim()?'empty':lang.includes('&')?'ambiguous':'declared';}
  else language='ambiguous';
 }
 const rest=source.slice(offset).trimStart();tagPattern.lastIndex=0;
 const head=tagPattern.exec(rest);
 if(head?.index!==0||head[1].toLowerCase()!=='head'||head[0].startsWith('</'))return {language,viewport_zoom:'unobserved'};
 const viewports=[];let depth=0,closed=false,ambiguous=false;
 for(let tag; (tag=tagPattern.exec(rest));){
  const name=tag[1].toLowerCase(),closing=tag[0].startsWith('</');
  if(name==='template'){depth=closing?Math.max(0,depth-1):depth+1;continue;}
  if(!closing&&['title','textarea','noscript','iframe','xmp','script','style','noembed','noframes'].includes(name)){
   const end=new RegExp('</'+name+'\\s*>','ig');end.lastIndex=tagPattern.lastIndex;const match=end.exec(rest);
   if(!match)break;tagPattern.lastIndex=end.lastIndex;continue;
  }
  if(depth)continue;
  if(name==='head'&&closing){closed=true;break;}
  if(name==='body'&&!closing)break;
  if(name!=='meta'||closing)continue;
  const attrs=webAttributes(tag[0],tag[1]);
  if(!attrs){ambiguous=true;continue;}
  if(attrs.get('name')?.trim().toLowerCase()!=='viewport')continue;
  const content=attrs.get('content');
  if(typeof content!=='string'||!content.trim()||content.includes('&')){viewports.push('ambiguous');continue;}
  const directives=new Map();let invalid=false;
  for(const part of content.split(/[,;]/)){
   const entry=/^\s*([a-z-]+)\s*=\s*([^\s,;]+)\s*$/i.exec(part);
   if(!entry||directives.has(entry[1].toLowerCase())){invalid=true;break;}
   directives.set(entry[1].toLowerCase(),entry[2].toLowerCase());
  }
  const scaling=directives.get('user-scalable'),max=directives.get('maximum-scale');
  if(invalid||(scaling!==undefined&&!['yes','no','1','0'].includes(scaling))||(max!==undefined&&!/^\d+(?:\.\d+)?$/.test(max))){viewports.push('ambiguous');continue;}
  const maximum=max===undefined?null:Number(max);
  if(maximum!==null&&(!Number.isFinite(maximum)||maximum<=0)){viewports.push('ambiguous');continue;}
  viewports.push(scaling==='no'||scaling==='0'||(maximum!==null&&maximum<2)?'restriction_declared':'no_restriction_observed');
 }
 const viewport_zoom=viewports.length>1||ambiguous||viewports.includes('ambiguous')?'ambiguous':
   viewports[0]==='restriction_declared'?'restriction_declared':!closed?'unobserved':viewports[0]||'missing';
 return {language,viewport_zoom};
}
// Navigation inventory from the same sampled HTML, never a crawl or HTTP
// validation. Persist only uncomplicated company page paths; never raw hrefs,
// query strings, external destinations, credential/account paths or page text.
const safeWebsitePath=path=>typeof path==='string'&&path.length<=120&&/^\/(?:[a-z0-9_-]{1,32}\/)*(?:[a-z0-9_-]{1,32}(?:\.html)?\/?)?$/i.test(path)&&
 !path.split('/').some(p=>/^(?:api|admin|auth|oauth|account|login|logout|signin|signout|checkout|cart|reset|private|dashboard|billing|token|secret|password)$/i.test(p.replace(/\.html$/i,'')));
export function staticWebsiteNavigation(markup,url,complete){
 const tags=/<\/?([a-z][a-z0-9:-]*)(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>/gi;
 let depth=0,baseSeen=false,fragmentRefs=0;
 const paths=new Set(),relativePaths=new Set();

 for(let tag;(tag=tags.exec(markup));){
  const name=tag[1].toLowerCase(),closing=tag[0].startsWith('</');
  if(name==='template'){depth=closing?Math.max(0,depth-1):depth+1;continue;}
  if(!closing&&['title','textarea','noscript','iframe','xmp','script','style','noembed','noframes'].includes(name)){
   const end=new RegExp('</'+name+'\\s*>','ig');end.lastIndex=tags.lastIndex;const match=end.exec(markup);
   if(!match)break;tags.lastIndex=end.lastIndex;continue;
  }
  if(depth||closing)continue;
  if(name==='base'){baseSeen=true;continue;}
  if(name!=='a')continue;
  const href=webAttributes(tag[0],tag[1])?.get('href')?.trim();
  if(!href)continue;
  if(/^#[a-z0-9_-]{1,80}$/i.test(href)){fragmentRefs++;continue;}
  if(/[?#%&\\\s]/.test(href)||href.startsWith('//')||href.length>180)continue;
  const absolute=/^https:\/\//i.test(href);
  if(!absolute&&!/^\/?[a-z0-9/_\-.]+$/i.test(href))continue;
  if(href.split('/').some(p=>p==='.'||p==='..'))continue;
  let next;try{next=new URL(href,url);}catch{continue;}
  if(next.protocol!=='https:'||!WEBSITE_TOOL_HOSTS.has(next.hostname)||next.port||next.username||next.password||!safeWebsitePath(next.pathname))continue;
  const target=absolute?paths:relativePaths;
  if(target.size<13)target.add(next.pathname);
 }
 const combined=[...new Set([...paths,...(baseSeen?[]:relativePaths)])];
 return {source:'sampled_html_navigation',coverage:complete?'complete':'prefix',paths:combined.slice(0,12),more:combined.length>12,fragment_refs:fragmentRefs,relative_suppressed:baseSeen};
}

// Only the actual public inquiry select authorizes service discovery. Never
// persist raw option text/attributes, hidden templates, or truncated evidence.
export function staticServiceCategories(markup,complete){
 if(!complete)return [];
 const tags=/<\/?([a-z][a-z0-9:-]*)(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>/gi;
 const decode=x=>String(x||'').replace(/&(?:amp|#38|#x26);/gi,'&').trim();
 const keys=new Set();let depth=0,selected=false,seen=0,closed=false,option=null;
 for(let tag;(tag=tags.exec(markup));){
  const name=tag[1].toLowerCase(),closing=tag[0].startsWith('</');
  if(name==='template'){depth=closing?Math.max(0,depth-1):depth+1;continue;}
  if(!closing&&['title','textarea','noscript','iframe','xmp','script','style','noembed','noframes'].includes(name)){
   const end=new RegExp('</'+name+'\\s*>','ig');end.lastIndex=tags.lastIndex;const match=end.exec(markup);
   if(!match)break;tags.lastIndex=end.lastIndex;continue;
  }
  if(depth)continue;
  if(name==='select'){
   if(closing&&selected){if(option)return [];selected=false;closed=true;continue;}
   if(!closing){
    if(selected)return [];
    const a=webAttributes(tag[0],tag[1]);if(a?.get('id')==='interest'&&a.get('name')==='interest'){if(++seen!==1||a.has('disabled'))return [];selected=true;closed=false;}
   }
   continue;
  }
  if(!selected)continue;
  if(name==='optgroup')return []; // No ambiguous disabled-group semantics.
  if(name==='option'&&!closing){
   if(option)return [];const a=webAttributes(tag[0],tag[1]);if(!a)return [];
   option={start:tags.lastIndex,value:a.get('value'),disabled:a.has('disabled')};continue;
  }
  if(name==='option'&&closing){
   if(!option)return [];
   const text=markup.slice(option.start,tag.index);
   if(!option.disabled&&!/[<>]/.test(text)){
    const label=decode(text),value=option.value===undefined?label:decode(option.value);
    const service=serviceCoverageLabels.find(s=>s.label===label&&s.label===value);
    if(service){if(keys.has(service.key))return [];keys.add(service.key);}
   }
   option=null;
  }
 }
 return seen===1&&closed&&!selected?[...keys].sort():[];
}

/** Read the fixed public home, without transmitting company secrets or running HTML.
 *  Metadata is observable HTML evidence only, not a rendered-browser QA verdict. */
export async function inspectPublicWebsite(send=fetch,now=Date.now(),path=null,home=WEBSITE_TOOL_URL){
 if(path!==null&&(!safeWebsitePath(path)||!websiteTarget(new URL(home))))throw Error('invalid_website_path');
 const requested=path===null?WEBSITE_TOOL_URL:new URL(home).origin+path;
 let url=new URL(requested);
 const base={source:'rovor_public_website_tool',tool:path===null?'website.inspect_home':'website.inspect_page',requested_url:requested,
  ...(path===null?{service_inventory_version:1}:{path}),observed_at:now};
 const finish=(fields)=>({...base,final_url:url.href,...fields});
 try{
  for(let i=0;i<2;i++){
   const r=await send(url.href,{method:'GET',redirect:'manual',credentials:'omit',headers:{Accept:'text/html,application/xhtml+xml'},
    signal:AbortSignal.timeout(8000)});
   if(r.redirected){await r.body?.cancel().catch(()=>{});return finish({state:'redirect_rejected',http_status:r.status});}
   if([301,302,303,307,308].includes(r.status)){
    if(path!==null){await r.body?.cancel().catch(()=>{});return finish({state:'redirect_observed',http_status:r.status});}
    const target=r.headers.get('location');await r.body?.cancel().catch(()=>{});
    let next;try{next=new URL(target||'',url);}catch{}
    if(i===1||!next||!websiteTarget(next)||next.href===url.href)return finish({state:'redirect_rejected',http_status:r.status});
    url=next;continue;
   }
   if(!r.ok){await r.body?.cancel().catch(()=>{});return finish({state:'http_error',http_status:r.status});}
   const kind=(r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
   if(!['text/html','application/xhtml+xml'].includes(kind)){
    await r.body?.cancel().catch(()=>{});return finish({state:'not_html',http_status:r.status});}
   // Never reject a large HTML response before observing its bounded prefix.
   // Do not trust Content-Length (it may describe compressed bytes). Keep at
   // most 512 KiB, then cancel the remaining stream; a prefix is NOT a full page.
   const reader=r.body?.getReader();if(!reader)return finish({state:'unavailable',http_status:r.status});
   let size=0,chunks=[],complete=false;
   try{for(;;){const {done,value}=await reader.read();if(done){complete=true;break;}
    const remaining=WEBSITE_TOOL_MAX_BYTES-size;
    if(value.byteLength>remaining){
     if(remaining>0){chunks.push(value.slice(0,remaining));size+=remaining;}
     await reader.cancel().catch(()=>{});break;
    }
    chunks.push(value);size+=value.byteLength;
   }}finally{reader.releaseLock();}
   const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
   // Ignore HTML-looking strings inside comments, scripts and styles. A
   // truncated script/comment is discarded through the sampled boundary.
   const html=new TextDecoder().decode(bytes).replace(/<!--[^]*?(?:-->|$)/g,'')
    .replace(/<(script|style)(?:\s[^>]*)?>[^]*?(?:<\/\1\s*>|$)/gi,'');
   const head=/<head(?:\s[^>]*)?>([^]*?)(?:<\/head\s*>|$)/i.exec(html);
   const headComplete=!!head&&/<\/head\s*>/i.test(head[0]);
   const metaSource=head?.[1]??html;
   const title=textOne(/<title(?:\s[^>]*)?>([^<]{0,1000})<\/title\s*>/i.exec(metaSource)?.[1]);
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
   const observed=(found)=>found?true:(complete||headComplete?false:null);
   const meta=(name)=>observed(new RegExp('<meta\\b[^>]*\\bname\\s*=\\s*["\']?'+name+'(?:["\'\\s/>])','i').test(metaSource));
   const metadata={title:title||null,head_complete:headComplete,description_tag:meta('description'),viewport_tag:meta('viewport'),
    canonical_tag:observed(/<link\b[^>]*\brel\s*=\s*["']?canonical(?:["'\s/>])/i.test(metaSource)),
    static_accessibility:kind==='text/html'?staticWebsiteAccessibility(html):{language:'unobserved',viewport_zoom:'unobserved'},
    ...(kind==='text/html'&&path===null?{navigation:staticWebsiteNavigation(html,url.href,complete),service_categories:staticServiceCategories(html,complete)}:{})};
   if(!complete)return finish({state:'inspected_prefix',http_status:r.status,sample_bytes:size,sample_sha256:digest,...metadata});
   return finish({state:'inspected',http_status:r.status,bytes:size,sha256:digest,...metadata,
    anchor_elements:(html.match(/<a(?:\s|>)/gi)||[]).length});
  }
 }catch{return finish({state:'unavailable',http_status:null});}
 return finish({state:'unavailable',http_status:null});
}
const HOME_RECEIPT_FILTER="(report IS NULL OR CASE WHEN json_valid(report) THEN json_extract(report,'$.tool')='website.inspect_home' ELSE 0 END)";
const LINK_RECEIPT_FILTER="(CASE WHEN json_valid(report) THEN json_extract(report,'$.tool') IN ('website.check_link','website.inspect_page') ELSE 0 END)";
const LINK_CHECK_INTERVAL=15*60000,LINK_CHECK_LIMIT=4,LINK_HOME_FRESH=24*60*60000;
const WORKER_LINK_INTERVAL=3*3600000,WORKER_LINK_DAY=24*3600000,WORKER_LINK_LIMIT=4;
// Compare only consecutive immutable observations of the same company home.
 // A sampled prefix can never establish that the full site stayed unchanged.
export function compareWebsiteObservations(current,previous){
 const valid=r=>r?.source==='rovor_public_website_tool'&&r.tool==='website.inspect_home'&&Number.isSafeInteger(r.observed_at)&&r.observed_at>0;
 if(!valid(current)||!valid(previous)||previous.observed_at>=current.observed_at)return null;
 const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
 let content='uncomparable';
 if(current.final_url===previous.final_url&&['https://rovordigital.com/','https://www.rovordigital.com/'].includes(current.final_url)){
  if(current.state==='inspected'&&previous.state==='inspected'&&hash(current.sha256)&&hash(previous.sha256))content=current.sha256===previous.sha256?'same_full':'changed_full';
  else if(current.state==='inspected_prefix'&&previous.state==='inspected_prefix'&&Number.isSafeInteger(current.sample_bytes)&&current.sample_bytes>0&&current.sample_bytes===previous.sample_bytes&&hash(current.sample_sha256)&&hash(previous.sample_sha256))content=current.sample_sha256===previous.sample_sha256?'same_prefix':'changed_prefix';
 }
 const http=Number.isInteger(previous.http_status)&&previous.http_status>=100&&previous.http_status<=599?previous.http_status:null;
 return {source:'private_saved_website_comparison',previous_observed_at:previous.observed_at,previous_http_status:http,content};
}
async function latestWebsiteInspection(db,now){
 const row=await db.prepare(`SELECT id,started_at,finished_at,actor,report FROM hud_website_tool_receipts WHERE ${HOME_RECEIPT_FILTER} ORDER BY started_at DESC LIMIT 1`).first();
 if(!row)return {source:'rovor_website_receipts',receipt:null,in_progress:false};
 const busy=row.finished_at==null&&row.started_at>now-WEBSITE_TOOL_INTERVAL;
 const saved=row.finished_at==null?await db.prepare(`SELECT id,started_at,finished_at,actor,report FROM hud_website_tool_receipts WHERE finished_at IS NOT NULL AND ${HOME_RECEIPT_FILTER} ORDER BY started_at DESC LIMIT 1`).first():row;
 if(!saved)return {source:'rovor_website_receipts',receipt:null,in_progress:busy};
 const result=JSON.parse(saved.report);
 const prior=await db.prepare(`SELECT report FROM hud_website_tool_receipts WHERE finished_at IS NOT NULL AND started_at<? AND ${HOME_RECEIPT_FILTER} ORDER BY started_at DESC LIMIT 1`).bind(saved.started_at).first();
 let comparison=null;try{if(prior)comparison=compareWebsiteObservations(result,JSON.parse(prior.report));}catch{}
 return {source:'rovor_website_receipts',in_progress:busy,receipt:{id:saved.id,started_at:saved.started_at,finished_at:saved.finished_at,actor:saved.actor,result},...(comparison?{comparison}:{})};
}
async function websiteMaintenanceGate(db,now){
 const enabled=await db.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').first();
 const plan=await db.prepare('SELECT active,expires_at FROM hud_cloud_workforce_series WHERE id=1').first();
 if(enabled?.enabled!==1)return {state:'paused'};
 if(plan?.active!==1||!Number.isSafeInteger(plan.expires_at))return {state:'inactive'};
 if(plan.expires_at<=now)return {state:'expired'};
 return {state:'active',expires_at:plan.expires_at};
}
async function websiteWorkerAllowed(db,now){
 return (await websiteMaintenanceGate(db,now)).state==='active';
}
// The same lease time and authorization gate drive both cron and the private
// schedule readback. An eligible window is not a promised execution time.
async function websiteMaintenanceStatus(db,now){
 const gate=await websiteMaintenanceGate(db,now);
 if(gate.state!=='active')return {state:gate.state,next_eligible_at:null};
 const row=await db.prepare(`SELECT started_at,finished_at,report FROM hud_website_tool_receipts WHERE ${HOME_RECEIPT_FILTER} ORDER BY started_at DESC LIMIT 1`).first();
 let interval=WEBSITE_MAINTENANCE_INTERVAL;
 try{const previous=JSON.parse(row?.report||'null');if(row?.finished_at&&previous?.source==='rovor_public_website_tool'&&previous.state==='inspected'&&previous.service_inventory_version!==1)interval=WEBSITE_TOOL_INTERVAL;}catch{}
 const next=row?row.started_at+interval:now;
 if(!Number.isSafeInteger(next)||next<1)return {state:'unavailable',next_eligible_at:null};
 if(next>=gate.expires_at)return {state:'ends_before_next',next_eligible_at:null};
 return {state:next<=now?'due':'waiting',next_eligible_at:next,...(interval!==WEBSITE_MAINTENANCE_INTERVAL?{inventory_upgrade:true}:{})};
}
async function websiteInspectionWithSchedule(db,now,result=null){
 return {...(result??await latestWebsiteInspection(db,now)),maintenance:await websiteMaintenanceStatus(db,now)};
}
async function runWebsiteInspection(db,actor,now,send,interval=WEBSITE_TOOL_INTERVAL){
 const id=crypto.randomUUID(),wallStarted=Date.now(),clock=()=>now+Math.max(0,Date.now()-wallStarted);
 // Atomic lease. Repeated button clicks, retries, parallel requests and
 // redeploy verification reuse the last observation, even on HTTP failure.
 const claim=await db.prepare(`INSERT INTO hud_website_tool_receipts(id,started_at,actor)
  SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM hud_website_tool_receipts WHERE started_at>? AND ${HOME_RECEIPT_FILTER})`)
  .bind(id,now,actor,now-interval).run();
 if(claim.meta?.changes!==1)return {...await latestWebsiteInspection(db,now),reused:true};
 const report=actor==='worker'&&!await websiteWorkerAllowed(db,clock())?
  {source:'rovor_public_website_tool',tool:'website.inspect_home',requested_url:WEBSITE_TOOL_URL,final_url:WEBSITE_TOOL_URL,observed_at:clock(),state:'stopped_before_fetch',http_status:null}:
  await inspectPublicWebsite(send,clock());
 const save=await db.prepare(`UPDATE hud_website_tool_receipts SET finished_at=?,report=?
  WHERE id=? AND finished_at IS NULL`).bind(clock(),JSON.stringify(report),id).run();
 if(save.meta?.changes!==1)throw Error('website_tool_receipt_unconfirmed');
 const result=await latestWebsiteInspection(db,now);
 if(result.receipt?.id!==id)throw Error('website_tool_readback_unconfirmed');
 return {...result,reused:false};
}

// Use the existing five-minute cron and the existing public company-home
// tool grant. At most one automatic observation per 12h while the standing
// plan is active and STOP open. Owner-requested inspection remains separate.
export async function scheduledWebsiteInspection(env,now=Date.now(),send=fetch){
 if(!env.DB||!Number.isSafeInteger(now)||now<1)return {state:'not_authorized'};
 const maintenance=await websiteMaintenanceStatus(env.DB,now);
 if(['paused','inactive','expired','unavailable'].includes(maintenance.state))return {state:'not_authorized'};
 if(maintenance.state!=='due')return {state:'not_due'};
 const result=await runWebsiteInspection(env.DB,'worker',now,send,maintenance.inventory_upgrade?WEBSITE_TOOL_INTERVAL:WEBSITE_MAINTENANCE_INTERVAL);
 return {state:result.reused?'reused':'recorded',receipt:result.receipt??null};
}

// Reachability checks only for one path already observed in the latest
// private company-home receipt. Automatic worker checks are HEAD only. No crawl, arbitrary URL, redirect
// following, authentication forwarding, or model request. Home receipts stay
// immutable and retain their own throttle.
function websiteLinkReceipt(row){return row?{id:row.id,started_at:row.started_at,finished_at:row.finished_at,actor:row.actor,result:JSON.parse(row.report)}:null;}
async function latestWebsiteLinkCheck(db,now){
 const row=await db.prepare(`SELECT id,started_at,finished_at,actor,report FROM hud_website_tool_receipts WHERE ${LINK_RECEIPT_FILTER} ORDER BY started_at DESC LIMIT 1`).first();
 const busy=!!row&&row.finished_at==null&&row.started_at>now-30000;
 const saved=row&&row.finished_at==null?await db.prepare(`SELECT id,started_at,finished_at,actor,report FROM hud_website_tool_receipts WHERE ${LINK_RECEIPT_FILTER} AND finished_at IS NOT NULL ORDER BY started_at DESC LIMIT 1`).first():row;
 return {source:'rovor_website_link_receipts',in_progress:busy,receipt:websiteLinkReceipt(saved)};
}
export async function checkObservedWebsiteLink(db,path,now,send,mode='head',actor='owner'){
 if(!safeWebsitePath(path)||!['head','html'].includes(mode)||!['owner','worker'].includes(actor)||actor==='worker'&&(mode!=='head'||path==='/'))return {status:400,body:{error:'invalid_website_path'}};
 if(actor==='worker'&&!await websiteWorkerAllowed(db,now))return {status:409,body:{error:'website_worker_not_authorized'}};
 const home=await latestWebsiteInspection(db,now),r=home.receipt?.result;
 if(!r||!['inspected','inspected_prefix'].includes(r.state)||!Number.isSafeInteger(r.observed_at)||r.observed_at>now+5000||now-r.observed_at>LINK_HOME_FRESH||
    r.navigation?.source!=='sampled_html_navigation'||!Array.isArray(r.navigation.paths)||!r.navigation.paths.includes(path))
  return {status:409,body:{error:'fresh_observed_website_path_required'}};
 let canonical;try{canonical=new URL(r.final_url);}catch{}
 if(!canonical||!websiteTarget(canonical))return {status:409,body:{error:'fresh_observed_website_path_required'}};
 const tool=mode==='html'?'website.inspect_page':'website.check_link',url=canonical.origin+path;
 const existing=await db.prepare(`SELECT id,started_at,finished_at,actor,report FROM hud_website_tool_receipts WHERE ${LINK_RECEIPT_FILTER} AND finished_at IS NOT NULL
  AND json_extract(report,'$.path')=? AND json_extract(report,'$.tool')=? AND json_extract(report,'$.requested_url')=? AND started_at>? ORDER BY started_at DESC LIMIT 1`).bind(path,tool,url,now-60000).first();
 if(existing)return {status:200,body:{source:'rovor_website_link_receipts',in_progress:false,reused:true,receipt:websiteLinkReceipt(existing)}};
 const id=crypto.randomUUID(),wall=Date.now(),clock=()=>now+Math.max(0,Date.now()-wall);
 const base={source:'rovor_public_website_tool',tool,path,requested_url:url,observed_at:now,state:'checking',http_status:null};
 const claim=await db.prepare(`INSERT INTO hud_website_tool_receipts(id,started_at,actor,report)
  SELECT ?,?,?,? WHERE
  (SELECT COUNT(*) FROM hud_website_tool_receipts WHERE ${LINK_RECEIPT_FILTER} AND started_at>?)<?
  AND NOT EXISTS(SELECT 1 FROM hud_website_tool_receipts WHERE ${LINK_RECEIPT_FILTER} AND finished_at IS NULL AND started_at>?)
  AND (?='owner' OR (
    (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
    AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at<=? AND expires_at>?)
    AND (SELECT COUNT(*) FROM hud_website_tool_receipts WHERE actor='worker' AND ${LINK_RECEIPT_FILTER} AND started_at>?)<?
    AND NOT EXISTS(SELECT 1 FROM hud_website_tool_receipts WHERE actor='worker' AND ${LINK_RECEIPT_FILTER} AND started_at>?)
    AND NOT EXISTS(SELECT 1 FROM hud_website_tool_receipts WHERE ${LINK_RECEIPT_FILTER} AND json_extract(report,'$.tool')='website.check_link'
      AND json_extract(report,'$.path')=? AND started_at>?)))`)
  .bind(id,now,actor,JSON.stringify(base),now-LINK_CHECK_INTERVAL,LINK_CHECK_LIMIT,now-30000,
    actor,now,now,now-WORKER_LINK_DAY,WORKER_LINK_LIMIT,now-WORKER_LINK_INTERVAL,path,now-WORKER_LINK_DAY).run();
 if(claim.meta?.changes!==1)return {status:429,body:{error:'website_link_check_limit_or_busy'}};
 let report;
 if(actor==='worker'&&!await websiteWorkerAllowed(db,clock()))report={...base,observed_at:clock(),state:'stopped_before_fetch'};
 else if(mode==='html')report=await inspectPublicWebsite(send,clock(),path,canonical.href);
 else try{
  const result=await send(url,{method:'HEAD',redirect:'manual',credentials:'omit',headers:{Accept:'text/html,application/xhtml+xml'},signal:AbortSignal.timeout(8000)});
  await result.body?.cancel().catch(()=>{});
  const status=Number.isInteger(result.status)&&result.status>=100&&result.status<=599?result.status:null;
  report={...base,observed_at:clock(),http_status:status,state:status===null?'unavailable':result.redirected?'redirect_rejected':result.ok?'reachable':[301,302,303,307,308].includes(status)?'redirect_observed':'http_error'};
 }catch{report={...base,observed_at:clock(),state:'unavailable'};}
 const save=await db.prepare('UPDATE hud_website_tool_receipts SET finished_at=?,report=? WHERE id=? AND finished_at IS NULL').bind(clock(),JSON.stringify(report),id).run();
 if(save.meta?.changes!==1)throw Error('website_link_receipt_unconfirmed');
 const saved=await db.prepare('SELECT id,started_at,finished_at,actor,report FROM hud_website_tool_receipts WHERE id=? AND finished_at IS NOT NULL').bind(id).first();
 if(saved?.report!==JSON.stringify(report))throw Error('website_link_readback_unconfirmed');
 return {status:200,body:{source:'rovor_website_link_receipts',in_progress:false,reused:false,receipt:websiteLinkReceipt(saved)}};
}

// Independent, bounded real website maintenance on the existing native
// clock. Check at most one already-observed safe same-domain page every
// three hours and four per rolling day; never repeat a checked path for a
// day, crawl a new destination, call a model or write the public site.
export async function scheduledWebsiteLinkMaintenance(env,now=Date.now(),send=fetch){
 const db=env?.DB;
 if(!db||!Number.isSafeInteger(now)||now<1||!await websiteWorkerAllowed(db,now))return {state:'not_authorized'};
 const prior=await db.prepare(`SELECT COUNT(*) n,MAX(started_at) latest FROM hud_website_tool_receipts WHERE actor='worker' AND ${LINK_RECEIPT_FILTER} AND started_at>?`).bind(now-WORKER_LINK_DAY).first();
 if(!Number.isSafeInteger(prior?.n)||prior.n>=WORKER_LINK_LIMIT||prior.latest!==null&&now-prior.latest<WORKER_LINK_INTERVAL)return {state:'not_due'};
 const home=await latestWebsiteInspection(db,now),r=home.receipt?.result;
 if(!r||!['inspected','inspected_prefix'].includes(r.state)||!Number.isSafeInteger(r.observed_at)||r.observed_at>now+5000||now-r.observed_at>LINK_HOME_FRESH||
   r.navigation?.source!=='sampled_html_navigation'||!Array.isArray(r.navigation.paths)||r.navigation.paths.length>12)return {state:'no_recent_home_paths'};
 for(const path of new Set(r.navigation.paths.filter(x=>safeWebsitePath(x)&&x!=='/'))){
  if(await db.prepare(`SELECT id FROM hud_website_tool_receipts WHERE ${LINK_RECEIPT_FILTER} AND json_extract(report,'$.tool')='website.check_link' AND json_extract(report,'$.path')=? AND started_at>? LIMIT 1`).bind(path,now-WORKER_LINK_DAY).first())continue;
  const result=await checkObservedWebsiteLink(db,path,now,send,'head','worker');
  return {state:result.status===200?(result.body.reused?'reused':'recorded'):'not_due',receipt:result.status===200?result.body.receipt:null};
 }
 return {state:'nothing_unchecked'};
}

// Owner-initiated deterministic search-discovery audit. Fixed two public
// files only; never crawl arbitrary URLs or follow sitemap entries.
const DISCOVERY_FILES=Object.freeze([['robots','/robots.txt'],['sitemap','/sitemap.xml']]);
const DISCOVERY_LIMIT=64*1024;
const discoveryTarget=(u,path)=>u.protocol==='https:'&&WEBSITE_TOOL_HOSTS.has(u.hostname)&&
 !u.port&&!u.username&&!u.password&&u.pathname===path&&!u.search&&!u.hash;
async function readDiscoveryFile(kind,path,send){
 let url=new URL('https://www.rovordigital.com'+path);
 const finish=fields=>({kind,url:url.href,...fields});
 try{
  for(let i=0;i<2;i++){
   const r=await send(url.href,{method:'GET',redirect:'manual',credentials:'omit',
    headers:{Accept:kind==='robots'?'text/plain':'application/xml,text/xml'},signal:AbortSignal.timeout(7000)});
   if(r.redirected){await r.body?.cancel().catch(()=>{});return finish({state:'redirect_rejected',http_status:r.status});}
   if([301,302,303,307,308].includes(r.status)){
    const location=r.headers.get('location');await r.body?.cancel().catch(()=>{});let next;
    try{next=new URL(location||'',url);}catch{}
    if(i===1||!next||!discoveryTarget(next,path)||next.href===url.href)return finish({state:'redirect_rejected',http_status:r.status});
    url=next;continue;
   }
   if(!r.ok){await r.body?.cancel().catch(()=>{});return finish({state:'http_error',http_status:r.status});}
   const mime=(r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
   if(!(kind==='robots'?mime==='text/plain':['application/xml','text/xml'].includes(mime))){
    await r.body?.cancel().catch(()=>{});return finish({state:'unexpected_content_type',http_status:r.status});
   }
   const reader=r.body?.getReader();if(!reader)return finish({state:'unavailable',http_status:r.status});
   let size=0;const chunks=[];
   try{while(true){const {done,value}=await reader.read();if(done)break;
    if(size+value.byteLength>DISCOVERY_LIMIT){await reader.cancel().catch(()=>{});return finish({state:'size_limit',http_status:r.status});}
    size+=value.byteLength;chunks.push(value);
   }}finally{reader.releaseLock();}
   const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
   let body;try{body=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{return finish({state:'invalid_text',http_status:r.status});}
   const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
   const evidence={http_status:r.status,bytes:size,sha256};
   if(!body.trim())return finish({state:'empty',...evidence});
   if(kind==='robots'){
    if(/<\s*(?:!doctype\s+html|html|script|head)\b/i.test(body))return finish({state:'unexpected_document',...evidence});
    const directives=body.split(/\r?\n/).map(x=>x.replace(/#.*$/,'').trim()).filter(Boolean);
    const userAgents=directives.filter(x=>/^user-agent\s*:/i.test(x));
    const sitemap=directives.filter(x=>/^sitemap\s*:/i.test(x));
    const declared=sitemap.some(x=>/^sitemap\s*:\s*https:\/\/(?:www\.)?rovordigital\.com\/sitemap\.xml\s*$/i.test(x));
    if(!userAgents.length)return finish({state:'unrecognized_robots',...evidence});
    return finish({state:'observed_robots',...evidence,wildcard_agent:userAgents.some(x=>/^user-agent\s*:\s*\*\s*$/i.test(x)),
     root_disallow_directive:directives.some(x=>/^disallow\s*:\s*\/\s*$/i.test(x)),declares_site_sitemap:declared,sitemap_directives:sitemap.length});
   }
   const xml=body.replace(/<!--[\s\S]*?-->/g,'').trim().replace(/^<\?xml[^?]*\?>\s*/i,'');
   const root=/^<(urlset|sitemapindex)(?:\s[^>]*)?>[\s\S]*<\/\1\s*>$/i.exec(xml);
   if(!root||/<!DOCTYPE|<!ENTITY/i.test(xml))return finish({state:'unrecognized_sitemap',...evidence});
   const locations=Array.from(xml.matchAll(/<loc(?:\s[^>]*)?>\s*([^<]{1,2048})\s*<\/loc\s*>/gi),m=>m[1].trim());
   const home=locations.some(x=>/^https:\/\/(?:www\.)?rovordigital\.com\/$/i.test(x));
   return finish({state:'observed_sitemap',...evidence,document_type:root[1].toLowerCase(),location_elements:locations.length,
    homepage_listed:root[1].toLowerCase()==='urlset'?home:null});
  }
 }catch{return finish({state:'unavailable',http_status:null});}
 return finish({state:'unavailable',http_status:null});
}
export async function inspectSearchDiscovery(send=fetch,now=Date.now()){
 return {source:'rovor_public_search_discovery',observed_at:now,files:await Promise.all(DISCOVERY_FILES.map(([kind,path])=>readDiscoveryFile(kind,path,send)))};
}
const DISCOVERY_MAINTENANCE_INTERVAL=24*3600000;
// Actor is stored in the immutable report. Legacy manual reports remain
// owner-attributed, with no schema migration or rewriting of old bytes.
const DISCOVERY_ACTOR_SQL="CASE WHEN json_valid(report) THEN CASE WHEN json_extract(report,'$.actor')='worker' THEN 'worker' ELSE 'owner' END ELSE 'owner' END";
async function latestDiscoveryAudit(db,now){
 const latest=await db.prepare('SELECT id,started_at,finished_at,report FROM hud_search_discovery_audits ORDER BY started_at DESC LIMIT 1').first();
 const busy=!!latest&&latest.finished_at==null&&latest.started_at>now-WEBSITE_TOOL_INTERVAL;
 const saved=latest&&latest.finished_at==null?await db.prepare('SELECT id,started_at,finished_at,report FROM hud_search_discovery_audits WHERE finished_at IS NOT NULL ORDER BY started_at DESC LIMIT 1').first():latest;
 const report=saved?JSON.parse(saved.report):null;
 return {source:'rovor_search_discovery_receipts',in_progress:busy,receipt:saved?{id:saved.id,started_at:saved.started_at,finished_at:saved.finished_at,actor:report?.actor==='worker'?'worker':'owner',result:report}:null};
}
async function runDiscoveryAudit(db,now,send,actor='owner'){
 const id=crypto.randomUUID(),wall=Date.now(),clock=()=>now+Math.max(0,Date.now()-wall);
 const interval=actor==='worker'?DISCOVERY_MAINTENANCE_INTERVAL:WEBSITE_TOOL_INTERVAL;
 const claim=await db.prepare(`INSERT INTO hud_search_discovery_audits(id,started_at,report)
  SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM hud_search_discovery_audits WHERE started_at>?)
  AND (?='owner' OR ((SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
   AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at<=? AND expires_at>?)))`)
  .bind(id,now,actor==='worker'?JSON.stringify({actor:'worker'}):null,now-interval,actor,now,now).run();
 if(claim.meta?.changes!==1)return {...await latestDiscoveryAudit(db,now),reused:true};
 const guarded=actor==='worker'?async(url,opts)=>{
  if(!await websiteWorkerAllowed(db,clock()))throw Error('website_worker_not_authorized');
  return send(url,opts);
 }:send;
 const report=await inspectSearchDiscovery(guarded,clock());
 if(actor==='worker')report.actor='worker';
 const save=await db.prepare('UPDATE hud_search_discovery_audits SET finished_at=?,report=? WHERE id=? AND finished_at IS NULL').bind(clock(),JSON.stringify(report),id).run();
 if(save.meta?.changes!==1)throw Error('discovery_audit_unconfirmed');
 const result=await latestDiscoveryAudit(db,now);if(result.receipt?.id!==id)throw Error('discovery_audit_readback_unconfirmed');
 return {...result,reused:false};
}
// The company website may be one page. Check its two fixed discovery
// files daily even when the homepage exposes no additional link paths.
// Reuse existing cron, standing public-site permission and STOP.
export async function scheduledSearchDiscoveryAudit(env,now=Date.now(),send=fetch){
 const db=env?.DB;
 if(!db||!Number.isSafeInteger(now)||now<1||!await websiteWorkerAllowed(db,now))return {state:'not_authorized'};
 const latest=await db.prepare('SELECT started_at FROM hud_search_discovery_audits ORDER BY started_at DESC LIMIT 1').first();
 if(latest&&now-latest.started_at<DISCOVERY_MAINTENANCE_INTERVAL)return {state:'not_due'};
 const result=await runDiscoveryAudit(db,now,send,'worker');
 return {state:result.reused?'not_due':'recorded',receipt:result.receipt??null};
}

// Completed deterministic tool results are downloadable original JSON, not
// employee output or a newly executed tool. Listing hashes the saved bytes;
// the exact-ID download refuses to serve any subsequent differing bytes.
const TOOL_REPORT_ID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const TOOL_REPORT_MAX=8192;
async function toolReportRecord(row){
 if(!row||!TOOL_REPORT_ID.test(row.id)||!Number.isSafeInteger(row.finished_at)||
    !Number.isSafeInteger(row.started_at)||row.finished_at<row.started_at||
    typeof row.report!=='string'||!['owner','worker'].includes(row.actor))return null;
 const bytes=new TextEncoder().encode(row.report);
 if(!bytes.length||bytes.length>TOOL_REPORT_MAX)return null;
 let data;try{data=JSON.parse(row.report);}catch{return null;}
 if(row.kind==='website'?(data?.source!=='rovor_public_website_tool'||!(data.tool==='website.inspect_home'||((data.tool==='website.check_link'||data.tool==='website.inspect_page'&&row.actor==='owner')&&safeWebsitePath(data.path)))):
    row.kind!=='search-discovery'||data?.source!=='rovor_public_search_discovery')return null;
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 return {id:row.id,kind:row.kind,actor:row.actor,started_at:row.started_at,finished_at:row.finished_at,
  bytes:bytes.length,sha256:digest,href:'/api/hud/tools/report/'+row.kind+'/'+row.id+'/'+digest,
  tool:row.kind==='website'?data.tool:'search.discovery',path:row.kind==='website'&&data.tool!=='website.inspect_home'?data.path:null};
}
function toolReportCursor(q){
 if(!q.size)return null;
 if(q.size!==3||['before_at','before_id','before_kind'].some(k=>q.getAll(k).length!==1))return false;
 const at=q.get('before_at'),id=q.get('before_id'),kind=q.get('before_kind');
 if(!/^[1-9][0-9]{0,15}$/.test(at)||!Number.isSafeInteger(Number(at))||!TOOL_REPORT_ID.test(id)||!['website','search-discovery'].includes(kind))return false;
 return {at:Number(at),id,kind};
}
async function toolReportIndex(db,cursor=null){
 let sql=`SELECT * FROM (
  SELECT 'website' AS kind,id,actor,started_at,finished_at,report FROM hud_website_tool_receipts WHERE finished_at IS NOT NULL
  UNION ALL SELECT 'search-discovery' AS kind,id,${DISCOVERY_ACTOR_SQL} AS actor,started_at,finished_at,report FROM hud_search_discovery_audits WHERE finished_at IS NOT NULL
 )`;
 if(cursor)sql+=' WHERE (finished_at,id,kind)<(?,?,?)';
 sql+=' ORDER BY finished_at DESC,id DESC,kind DESC LIMIT 21';
 const query=db.prepare(sql);
 const {results}=await (cursor?query.bind(cursor.at,cursor.id,cursor.kind):query).all();
 const visible=results.slice(0,20),items=(await Promise.all(visible.map(toolReportRecord))).filter(Boolean);
 const more=results.length>20,last=visible.at(-1);
 const next=more&&last&&Number.isSafeInteger(last.finished_at)&&last.finished_at>0&&TOOL_REPORT_ID.test(last.id)?{at:last.finished_at,id:last.id,kind:last.kind}:null;
 return {source:'private_d1_tool_reports',items,more,next,unreadable:visible.length-items.length};
}
async function toolReportRow(db,kind,id){
 const row=kind==='website'?await db.prepare("SELECT 'website' AS kind,id,actor,started_at,finished_at,report FROM hud_website_tool_receipts WHERE id=? AND finished_at IS NOT NULL").bind(id).first():
  await db.prepare(`SELECT 'search-discovery' AS kind,id,${DISCOVERY_ACTOR_SQL} AS actor,started_at,finished_at,report FROM hud_search_discovery_audits WHERE id=? AND finished_at IS NOT NULL`).bind(id).first();
 return row;
}
async function toolReportDownload(db,kind,id,digest){
 const row=await toolReportRow(db,kind,id);
 const item=await toolReportRecord(row);
 if(!item||item.sha256!==digest)return response(404,{error:'report_unavailable_or_changed'});
 return new Response(row.report,{headers:{'Content-Type':'application/json; charset=utf-8','Content-Disposition':'attachment; filename="rovor-'+kind+'-'+id+'.json"',
  'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-ROVOR-Output-SHA256':digest}});
}

const PROJECT_REPORT_UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const REPORT_DIGEST=/^[a-f0-9]{64}$/;
const reportProjectRevision=async(db,id)=>(await db.prepare('SELECT MAX(revision) AS revision FROM hud_project_revisions WHERE id=?').bind(id).first())?.revision;
async function readProjectReports(db,id,revision){
 const [p,f]=await db.batch([db.prepare('SELECT MAX(revision) AS revision FROM hud_project_revisions WHERE id=?').bind(id),projectReportQuery(db,id)]);
 if(p.results?.[0]?.revision!==revision)return response(409,{error:'project_revision_conflict'});
 return response(200,{source:'private_d1_project_reports',project_id:id,project_revision:revision,links:f.results});
}
async function changeProjectReport(db,b,now){
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).sort().join(',')!=='action,kind,project_id,project_revision,report_id,sha256'||
    !PROJECT_REPORT_UUID.test(b.project_id)||!Number.isSafeInteger(b.project_revision)||b.project_revision<1||
    !['link','unlink'].includes(b.action)||!['website','search-discovery'].includes(b.kind)||!TOOL_REPORT_ID.test(b.report_id)||!REPORT_DIGEST.test(b.sha256))
  return response(400,{error:'invalid_report_link'});
 if(await reportProjectRevision(db,b.project_id)!==b.project_revision)return response(409,{error:'project_revision_conflict'});
 if(b.action==='link'){
  const row=await toolReportRow(db,b.kind,b.report_id),item=await toolReportRecord(row);
  if(!item||item.sha256!==b.sha256)return response(409,{error:'report_unavailable_or_changed'});
  // The exact checked bytes and project revision must still exist at commit.
  const table=b.kind==='website'?'hud_website_tool_receipts':'hud_search_discovery_audits';
  await db.prepare(`INSERT INTO hud_project_report_links(project_id,kind,report_id,sha256,finished_at,linked_at)
    SELECT ?,?,?,?,?,? WHERE (SELECT MAX(revision) FROM hud_project_revisions WHERE id=?)=?
    AND (SELECT COUNT(*) FROM hud_project_report_links WHERE project_id=?)<12
    AND EXISTS(SELECT 1 FROM ${table} WHERE id=? AND finished_at=? AND report=?)
    ON CONFLICT DO NOTHING`).bind(b.project_id,b.kind,b.report_id,b.sha256,item.finished_at,now,b.project_id,b.project_revision,
     b.project_id,b.report_id,item.finished_at,row.report).run();
 }else{
  await db.prepare(`DELETE FROM hud_project_report_links WHERE project_id=? AND kind=? AND report_id=? AND sha256=?
    AND (SELECT MAX(revision) FROM hud_project_revisions WHERE id=?)=?`).bind(b.project_id,b.kind,b.report_id,b.sha256,b.project_id,b.project_revision).run();
 }
 const result=await readProjectReports(db,b.project_id,b.project_revision);
 if(!result.ok)return result;
 const saved=await result.json(),linked=saved.links.find(x=>x.kind===b.kind&&x.report_id===b.report_id);
 if(b.action==='link'?linked?.sha256!==b.sha256:!!linked)return response(409,{error:'report_link_conflict_or_capacity'});
 return response(200,saved);
}


// Read the exact previously submitted source/written work receipt only.
// No queue insertion, GitHub request, model call or retry of work happens.
async function recoverWorkSubmission(env,b,session,now){
 const bad=(status,error)=>({status,body:{error}});
 const source=b?.confirm==='assign_public_hud_source_v1',typed=b?.confirm==='assign_public_typed_work_v1',batch=source?directHudBatchParts(b.text):null;
 const withProject=Object.hasOwn(b||{},'project'),project=withProject?b.project:null;
 if(!/^[a-f0-9]{64}$/.test(session||'')||!b||Object.keys(b).sort().join(',')!==(withProject?'confirm,project,submitted_at,text':'confirm,submitted_at,text')||(!source&&!typed)|| (withProject&&(!typed||!validOwnerAssignmentProject(project)))||
  typeof b.text!=='string'||!b.text.trim()||new TextEncoder().encode(b.text).length>(source?(batch?.length?1600:500):1800)||batch&&batch.length===0||
  !Number.isSafeInteger(b.submitted_at)||b.submitted_at>now+300000||b.submitted_at<now-86400000-300000)
  return bad(400,'invalid_work_lookup');
 try{
  const table=source?'hud_direct_source_requests':'hud_pending_typed_work';
  const rows=(await env.DB.prepare(`SELECT DISTINCT series_approved_at AS approved_at FROM ${table}
   WHERE session_sha256=? AND series_approved_at<=? AND expires_at>=?
   UNION SELECT approved_at FROM hud_cloud_workforce_series WHERE id=1 AND approved_at<=? AND expires_at>=?
   ORDER BY approved_at DESC LIMIT 5`).bind(session,b.submitted_at+300000,b.submitted_at-300000,b.submitted_at+300000,b.submitted_at-300000).all()).results||[];
  if(rows.length>4)return bad(409,'work_lookup_ambiguous');
  const found=[];
  for(const row of rows){
   if(!Number.isSafeInteger(row.approved_at)||row.approved_at<=0)continue;
   const id=typed?await typedWorkRequestId(session,row.approved_at,b.text.trim(),project):Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([session,row.approved_at,b.text.trim()])))),x=>x.toString(16).padStart(2,'0')).join('');
   const receipt=batch?.length?await recoverDirectHudBatch(env,b.text,session,row.approved_at):source?await directHudRequestStatus(env,id,session):await typedWorkRequestStatus(env,id,session);
   if(receipt.status===200)found.push(receipt);
   else if(receipt.status!==404)return bad(503,'work_lookup_unconfirmed');
   else if(typed){
    const previous=await env.DB.prepare(`SELECT j.id,j.employee,j.state FROM hud_chat_work_assignments a
     JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id WHERE a.session_sha256=? AND a.request_sha256=? AND j.id=?`).bind(session,id,'gc-chat-task-'+id.slice(0,40)).first();
    if(previous)found.push({status:200,body:{job_id:previous.id,employee:previous.employee,state:previous.state,duplicate:true,execution_started:false}});
   }
  }
  return found.length===1?found[0]:found.length?bad(409,'work_lookup_ambiguous'):bad(404,'work_request_not_found');
 }catch{return bad(503,'work_lookup_unconfirmed');}
}

// Private aggregate reporting shared by the owner-approved Site reader and MCP.
// No model calls, old Mac snapshots, private job content, or owner-only usage.
async function aggregateHostedStatus(env,now){
    const result=await hostedRouteAdmissionSummary(env,now,false,false);
    if(result.status!==200)return result;
    // Keep this credential on the exact same aggregate-only route. Never
    // return normal HUD job rows, prompts, files, source, or credentials.
    let workforce={status:'unavailable'};
    try{
     const read=await workforceStatus(env.DB,now,true,env),d=read.body,a=d?.admission,p=d?.hosted_presence,o=d?.objective_replenishment;
     if(read.status===200&&d?.source==='existing_cloudflare_hud_gemini_workforce'&&d.execution_transport==='hosted_omniroute'&&a?.source==='read_only_private_D1'){
      workforce={status:'live',observed_at:a.observed_at,dispatch_enabled:d.enabled,
       worker_contact:p?{fresh:p.contact_fresh,last_contact_at:p.last_contact_at}:null,
       queued:a.queued_jobs,running_or_uncertain:a.running_or_uncertain,pending_reviews:a.pending_reviews,
       rolling_attempts:a.rolling_day_attempts,provider_limited:a.provider_limited===true,rolling_limit:a.provider_limited===true?null:a.rolling_day_limit,background_attempts:a.background_attempts,background_limit:a.provider_limited===true?null:a.background_attempt_limit,
       fresh_unattempted_discoveries:a.fresh_unattempted_discoveries,
       objective_replenishment:o?{last_check:o.last_check?{observed_at:o.last_check.observed_at,result_state:o.last_check.result_state}:null,
        last_assignment:o.last_assignment?{job_id:o.last_assignment.job_id,task_id:o.last_assignment.task_id,queued_at:o.last_assignment.queued_at,state:o.last_assignment.state,positive_zero_cost_receipt:o.last_assignment.positive_zero_cost_receipt,...(o.last_assignment.recovery?.verified===true?{recovered_file_verified:true,recovered_file_saved_at:o.last_assignment.recovery.saved_at}:{})}:null,...(o.latest_recovery?.recovery?.verified===true?{latest_recovery:{verified:true,saved_at:o.latest_recovery.recovery.saved_at}}:{})}:null};
     }
    }catch{} // Independent provider status remains available on a queue read failure.
    return {status:result.status,body:{...result.body,workforce,chat_action_health:await hostedActionHealth(env.DB,now)}};
}
function productionMcpStatus(result,period,now){
 const body=result?.body;
 if(result?.status!==200||body?.source!=='private_hosted_route_admission'||!Array.isArray(body.providers))
  return {source:'production_hud',production_status:'unavailable',observed_at:now,requested_period:period,selectable_providers:null,selectable_routes:null,successful_output_providers_30d:null,verified_outputs_30d:null,providers:[],workforce:{status:'unavailable'},message:'Live production status unavailable; historical local telemetry is not current workforce evidence.'};
 const providers=body.providers.map(p=>({provider:p.provider,verified_policy_routes:p.verified_policy_routes,selectable_routes:p.selectable_routes,output_count_30d:p.output_count_30d,state:p.state,...(p.workforce_only?{workforce_only:true}:{})}));
 const current=Number.isSafeInteger(body.catalog_observed_at)&&providers.every(p=>Number.isSafeInteger(p.selectable_routes));
 const receiptCounts=providers.every(p=>Number.isSafeInteger(p.output_count_30d));
 return {source:'production_hud',production_status:'live',observed_at:body.observed_at,catalog_observed_at:body.catalog_observed_at,requested_period:period,stop_open:body.stop_open,mac_required:body.mac_required,
  selectable_providers:current?providers.filter(p=>p.selectable_routes>0).length:null,selectable_routes:current?providers.reduce((n,p)=>n+p.selectable_routes,0):null,
  successful_output_providers_30d:receiptCounts?providers.filter(p=>p.output_count_30d>0).length:null,verified_outputs_30d:receiptCounts?providers.reduce((n,p)=>n+p.output_count_30d,0):null,providers,workforce:body.workforce,chat_action_health:body.chat_action_health,
  message:'Current selectable routes and historical positive-token zero-cost receipts are separate. Unknown route availability is not zero. No inference sent.'};
}
// Every model-selected action reuses a previously authorized private tool.
async function dispatchHostedDecision(env,action,session,now,fetcher=fetch){
 const safeId=x=>typeof x==='string'&&/^[a-z0-9-]{1,150}$/i.test(x)?x:null;
 const failure=error=>({failed:true,text:error==='workforce_stopped'?'STOP is active; no work was started.':error==='standing_authorization_inactive'?'The current workforce authorization is inactive; no assignment was started.':error==='exact_source_change_required'?'This needs the existing scoped source-edit tool; no written task was substituted.':error==='hud_repair_target_unclear'?'The exact approved HUD source could not be identified; no code was changed.':'The authorized workspace tool could not accept this action.'});
 if(action.kind==='read_workforce'){
  const r=await aggregateHostedStatus(env,now),d=productionMcpStatus(r,'24h',now);
  if(d.production_status!=='live')return {failed:true,text:'Live production status is unavailable.'};
  const w=d.workforce,work=w?.status==='live'&&Number.isSafeInteger(w.running_or_uncertain)&&Number.isSafeInteger(w.queued)?w.running_or_uncertain+' running or unconfirmed, '+w.queued+' queued':'workforce status unavailable';
  return {text:work+'. '+(d.selectable_providers==null?'Current route availability is unknown':d.selectable_providers+' selectable providers / '+d.selectable_routes+' free routes')+'.',state:'read'};
 }
 if(action.kind==='continue_work'||action.kind==='ask_walter'){
  const r=await requestBusinessWork(env,{confirm:'continue_public_business_work_v1'},now),d=r.body;
  if(r.status!==200)return failure(d?.error);
  const prefix=action.kind==='ask_walter'?(Array.isArray(d.stage_errors)&&d.stage_errors.includes('supervisor_review_unconfirmed')?'Walter’s review queue could not be confirmed. ':'Walter checked the current projects, reviews and work opportunities. '):'';
  const q=d.work_counts?.queued??d.queued_project_jobs,executing=d.work_counts?.executing,uncertain=d.work_counts?.uncertain,active=d.in_flight_project_jobs;
  if(Number.isSafeInteger(executing)&&executing>0)return {text:prefix+'Existing authorized work is underway. '+executing+' running.',state:'active'};
  if(d.state==='queued'||Number.isSafeInteger(q)&&q>0)return {text:prefix+(d.state==='queued'?'The next authorized assignment was queued. ':'An authorized assignment is already queued. ')+(Number.isSafeInteger(q)&&q>0?q+' queued.':''),state:'queued'};
  if(executing===0&&q===0&&Number.isSafeInteger(uncertain)&&uncertain>0)return {text:prefix+'An earlier assignment is being reconciled. No current execution is confirmed.',state:'waiting'};
  if(d.state==='already_working'||Number.isSafeInteger(active)&&active>0)return {text:prefix+'Existing authorized work is awaiting or undergoing execution. '+(Number.isSafeInteger(active)&&active>0?active+' running or unconfirmed.':''),state:'active'};
  const t=d.throughput;
  if(t&&t.provider_limited!==true&&t.background_attempts>=t.background_limit&&Number.isSafeInteger(t.background_slot)&&t.background_slot>now)
   return {text:prefix+'The current autonomous work allowance is full. The next eligible slot is '+new Date(t.background_slot).toISOString().slice(11,16)+' UTC; no additional assignment was started.',state:'waiting',next_at:t.background_slot};
  return {text:prefix+(d.state==='partial'?'Could not confirm the next assignment.':d.state==='waiting_capacity'?'Waiting for the next authorized execution slot.':d.native_discovery_state==='github_read_unavailable'?'New repository work could not be verified just now. Walter will retry automatically.':d.native_discovery_state==='no_new_evidence_backed_work'?'No fresh verified work opportunity was found in the latest scan. Walter will check again automatically.':d.objective_replenishment_state==='already_attempted'?'No new verified assignment is confirmed yet. Walter continues checking active goals and new opportunities.':'No new assignment is confirmed yet.'),state:'waiting'};
 }
 let r;
 if(action.kind==='assign_task'){
  if(action.native_file_blocked)return {failed:true,text:'The requested file could not be admitted to the public-safe file tool. No text-only work was substituted.'};
  const file=await queueHostedArtifactDecision(env,action.native_file_brief||action.text,now);
  if(file)return file;
  r=await queueNaturalWork(env,{confirm:'assign_public_typed_work_v1',text:action.text},session,now);
 }
 else if(action.kind==='repair_hud')r=await queueDirectHudRepair(env,{confirm:'assign_public_hud_source_v1',text:action.text},session,now,fetcher);
 else return failure('unknown_action');
 const d=r.body||{};
 if(![200,201,202].includes(r.status)||d.state==='blocked')return failure(d.error||d.error_code);
 const job=safeId(d.job_id||d.id),employee=/^(Walter|Mike|Jane|Jesse|Gale|Gus|Saul|Hank)$/.test(d.employee||'')?d.employee:null,queued=d.state==='queued'||d.queued===true;
 const request=safeId(d.request_id);
 const scope=action.kind==='repair_hud'&&/^Fix the public website:/i.test(action.text||'')?'public website repair':d.files===2?'coordinated two-file HUD repair':'assignment';
 return {text:queued?(employee?employee+' has the '+scope+' queued.':'The authorized '+scope+' is queued.'):(employee?employee+' has the '+scope+' request.':'The authorized '+scope+' request is saved.')+' '+(d.state==='running'?'Execution is in progress.':'Waiting for the existing execution slot.'),state:queued?'queued':d.state==='running'?'running':'waiting',...(job?{job_id:job}:{}),...(request?{request_id:request}:{})};
}
// A persisted business result wakes the existing scheduler, not another worker.
// Native model text is not a finished deliverable; its separate verified sandbox
// callback owns this wake. Duplicate/failed callbacks never reach this helper.
// Cron remains the recovery fallback. Every lane retains its atomic STOP, series,
// free-route, project and existing-job admission predicates.
// A native artifact may finish after the previous independent-provider
// catalogue proof has aged out. The next authenticated catalogue publication
// can wake Walter's existing review queue immediately, rather than waiting
// for the next five-minute cron. No model call or new authority here.
export function wakeNativeSupervisorReview(env,now,defer){
 if(typeof defer!=='function')return;
 const started=Date.now();
 try{defer((async()=>{
  const at=now+Math.max(0,Date.now()-started);
  if(await env.DB.prepare("SELECT 1 FROM hud_cloud_workforce_jobs WHERE state='uncertain' LIMIT 1").first()&&await bootstrapMode(env.DB)&&(await quarantineExpiredCatalogCorrection(env.DB,at)||await quarantineExpiredPublicSource(env.DB,at))){await maintainBusinessLanes(env,at,()=>Math.max(at,Date.now()));return;}
  const candidate=await env.DB.prepare(`SELECT 1 pending FROM hud_native_python_requests n
   JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='complete'
   JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id AND j.state='needs_review' AND j.human_review='not_recorded'
   JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
   WHERE NOT EXISTS(SELECT 1 FROM hud_supervisor_reviews sr WHERE sr.parent_job_id=j.id)
   AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs busy WHERE busy.state IN ('queued','running','uncertain'))
   AND EXISTS(SELECT 1 FROM hud_hosted_chat_presence p,json_each(CASE WHEN json_valid(p.models) THEN p.models ELSE '[]' END) m
    WHERE p.id=1 AND p.updated_at BETWEEN ? AND ? AND instr(m.value,'/')>1 AND substr(m.value,1,instr(m.value,'/')-1)<>u.provider)
   LIMIT 1`).bind(at-45000,at+5000).first();
  if(candidate){const review=await maintainSupervisorReviews(env,at);if(review?.queued===true)return;}
  // A terminal receipt may arrive before fresh provider/tool admission.
  // A newer authenticated catalogue wakes an empty queue after that exact
  // transient obstruction. Reuse existing admission, correction and STOP.
  const recovered=await env.DB.prepare(`SELECT 1 pending FROM hud_project_objective_clock c
   JOIN hud_cloud_workforce_control g ON g.id=1 AND g.enabled=1
   JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at<=? AND z.expires_at>?
   JOIN hud_hosted_chat_presence p ON p.id=1 AND p.updated_at>c.observed_at AND p.updated_at BETWEEN ? AND ?
   JOIN hud_hosted_worker_contact w ON w.id=1 AND w.observed_at BETWEEN ? AND ?
   JOIN hud_native_python_contact n ON n.id=1 AND n.observed_at BETWEEN ? AND ?
   WHERE c.id=1 AND c.result_state='artifact_tool_unavailable' AND c.observed_at BETWEEN ? AND ?
   AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))`)
   .bind(at,at,at-45000,at+5000,at-120000,at,at-120000,at,at-300000,at-1000).first();
  if(recovered&&await bootstrapMode(env.DB))await maintainBusinessLanes(env,at,()=>Math.max(at,Date.now()));
 })().catch(()=>console.warn('native_supervisor_catalog_wake_unconfirmed')));}catch{}
}
function continueBusinessAfterReceipt(env,defer){
 if(typeof defer!=='function')return;
 try{defer((async()=>{
  if(!await bootstrapMode(env.DB))return;
  const gate=await env.DB.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').first();
  if(gate?.enabled!==1)return;
  // Wake the existing guarded discovery fallback only after a settled
  // receipt leaves project maintenance without an executable assignment.
  await maintainBusinessLanes(env,Date.now(),Date.now,true);
 })().catch(()=>console.warn('business_receipt_continuation_unconfirmed')));}catch{}
}
// A durably settled failure also advances the existing queue; waiting for the
// periodic sweep after a rejected artifact leaves Walter idle for five minutes.
// Uncertain receipts are not settled. Native correction demand and STOP remain
// enforced by the same authoritative business and objective lanes.
export function wakeBusinessAfterPythonReceipt(env,op,result,body,defer){
 if(op==='python-result'&&result.status===200&&result.body?.accepted===true&&['complete','failed'].includes(body.result?.state))continueBusinessAfterReceipt(env,defer);
}
export function wakeBusinessAfterHostedFailure(env,result,body,defer){
 if(result.status===200&&result.body?.accepted===true&&body.state==='failed')continueBusinessAfterReceipt(env,defer);
}
// A settled source decision can publish or requeue immediately rather than
// leaving useful work idle until the existing five-minute cron.
export function wakeGithubAfterHostedSourceReceipt(env,result,body,defer,send=fetch){
 if(typeof defer!=='function'||result.status!==200||result.body?.accepted!==true||
  !/^(?:wr-)?gc-patch-src-[a-f0-9]{40}$/.test(body?.job_id||'')||
  !(body.state==='failed'||body.state==='complete'&&(body.job_id.startsWith('wr-')||result.body.source_repair_pending===true)))return;
 try{defer(runGithubPatchLane(()=>githubPatchTick(env,Date.now(),send)).catch(()=>{}));}catch{}
}
export async function handle(request, env, now = Date.now(), fetcher = fetch, artworkWait = ms => new Promise(resolve => setTimeout(resolve,ms)), defer = null) {
  const url = new URL(request.url);
  if(url.pathname===EMPLOYEE_GATEWAY.slice(0,-1)||url.pathname.startsWith(EMPLOYEE_GATEWAY))return employeeGateway(request,inner=>handle(inner,env,now,fetcher,artworkWait,defer));
  if(url.hostname==='rovor-hud-telemetry.rovordigital.workers.dev'&&url.pathname==='/access/continue'&&request.method==='GET')
    return new Response(ACCESS_CONTINUE_PAGE,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'origin','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"}});
  if(url.hostname==='rovor-hud-telemetry.rovordigital.workers.dev'&&url.pathname==='/api/hud/access/continue'){
    if(url.search)return response(400,{error:'invalid_access_link'});
    try{return await continueAccess(request,env,now);}catch{return response(503,{error:'access_unavailable'});}
  }
  // Confirm the new browser cookie, not a bearer key, before redirecting the
  // login form. A blocked cookie must not create a silent sign-in loop.
  if (url.pathname === '/login/check') {
    if(request.method!=='GET'||url.search||request.headers.has('Authorization')||request.headers.get('Sec-Fetch-Site')==='cross-site')return response(403,{error:'login_check_denied'});
    const raw=cookieValue(request,'rovor_hud_reader');
    const ok=typeof raw==='string'&&await authorized({headers:new Headers({Authorization:'Bearer '+raw})},env.HUD_READER_TOKEN);
    return new Response(null,{status:ok?204:401,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  }
  if (url.pathname === '/login') {
    if (request.method === 'GET') return new Response(LOGIN, {headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"}});
    if (request.method !== 'POST') return response(405, {error: 'method_not_allowed'});
    if (request.headers.get('Origin') !== url.origin) return response(403, {error: 'origin_denied'});
    let token;
    try { token = (await boundedJSON(request)).token; } catch { return response(400, {error: 'invalid_login'}); }
    if(typeof token!=='string')return response(401,{error:'unauthorized'});
    const cleaned=token.replace(/^[\s\u200B\uFEFF]+|[\s\u200B\uFEFF]+$/g,'');
    if(/^[a-f0-9]{64}$/i.test(cleaned))token=cleaned;
    const presented={headers:new Headers({Authorization:'Bearer '+token})};
    const owner=ownerConfigured(env)&&await authorized(presented,env.HUD_OWNER_TOKEN);
    if(!owner&&!await authorized(presented,env.HUD_READER_TOKEN))return response(401,{error:'unauthorized'});
    if(env.HUD_WRITER_TOKEN===env.HUD_READER_TOKEN||typeof env.HUD_READER_TOKEN!=='string'||
       env.HUD_READER_TOKEN.length<32)return response(503,{error:'service_not_configured'});
    const headers=new Headers({'Cache-Control':'no-store'});
    headers.append('Set-Cookie','rovor_hud_reader='+encodeURIComponent(env.HUD_READER_TOKEN)+
      '; Path=/; Max-Age=604800; Secure; HttpOnly; SameSite=Strict');
    // A viewer login explicitly revokes the browser's prior owner session.
    // Only a signed, expiring owner session reaches the cookie, never the owner key.
    if(owner)headers.append('Set-Cookie',OWNER_COOKIE+'='+encodeURIComponent(await newOwnerSession(env,now))+
      '; Path=/api/hud/; Max-Age='+OWNER_MAX_AGE+'; Secure; HttpOnly; SameSite=Strict');
    else if(env.HUD_OWNER_TOKEN)headers.append('Set-Cookie',OWNER_COOKIE+
      '=; Path=/api/hud/; Max-Age=0; Secure; HttpOnly; SameSite=Strict');
    headers.append('Set-Cookie',CHAT_COOKIE+'=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict');
    return new Response(null,{status:204,headers});
  }
  if(url.pathname.startsWith('/api/hud/hosted-worker/')){
    // Companion can only perform the employee transport/bootstrap. The broad
    // writer token remains in Cloudflare, never in Railway or a browser.
    try{
      if(!await authenticateConsoleWorker(request,env.DB))return response(401,{error:'private_worker_unauthorized'});
      const op=url.pathname.slice('/api/hud/hosted-worker/'.length);
      let body;try{body=await boundedJSON(request,op==='graphics-result'?GRAPHICS_MAX_BODY:op==='media-result'?MEDIA_MAX_BODY:op==='voice-result'?VOICE_MAX_BODY:LIMIT);}catch{return response(400,{error:'invalid_hosted_worker_body'});}
      if(['requesty-bootstrap','requesty-activate','requesty-revoke'].includes(op)){
        if(!await bootstrapMode(env.DB))return response(409,{error:'bootstrap_not_active'});
        const result=op==='requesty-bootstrap'?await prepareRequesty(env,body,now,fetcher):op==='requesty-activate'?await activateRequesty(env,body,now):await revokeRequesty(env,body);
        return response(result.status,result.body);
      }
      if(['kilo-bootstrap','kilo-activate','kilo-revoke'].includes(op)){
        if(!await bootstrapMode(env.DB))return response(409,{error:'bootstrap_not_active'});
        const result=op==='kilo-bootstrap'?await prepareKilo(env,body,now,fetcher):op==='kilo-activate'?await activateKilo(env,body,now):await revokeKilo(env,body);
        return response(result.status,result.body);
      }
      if(['bazaar-bootstrap','bazaar-activate','bazaar-revoke'].includes(op)){
        if(!await bootstrapMode(env.DB))return response(409,{error:'bootstrap_not_active'});
        const result=op==='bazaar-bootstrap'?await prepareBazaarBootstrap(env,body,now,fetcher):op==='bazaar-activate'?await activateBazaarBootstrap(env,body,now):await revokeBazaarBootstrap(env,body);
        return response(result.status,result.body);
      }
      if(op==='cf-bootstrap'||op==='cf-activate'){
        const result=op==='cf-bootstrap'?await prepareCloudflareBootstrap(env,body,now):await activateCloudflareBootstrap(env,body,now);
        return response(result.status,result.body);
      }
      if(op==='bootstrap'||op==='activate'){
        const result=op==='bootstrap'?await prepareBootstrap(env,body,now,fetcher):await activateBootstrap(env,body,now);
        return response(result.status,result.body);
      }
      // Only explicitly sent browser chat messages under dedicated short-lived leases.
      // This does not grant arbitrary reader/writer access to private records.
      if(['chat-bridge','chat-claim','chat-authorize','chat-vision','chat-result'].includes(op)){
        if(!await bootstrapMode(env.DB))return response(409,{error:'hosted_chat_unavailable'});
        // An always-ready companion polls its private queue even when no
        // browser is open. Empty polls need no policy/proof or cleanup writes;
        // a real queued message still reaches the exact existing lease gate.
        if(op==='chat-claim'&&!await env.DB.prepare("SELECT 1 pending FROM hud_hosted_chat_jobs WHERE state='queued' LIMIT 1").first())
          return response(200,{job:null});
        const routes=op==='chat-result'?[]:await verifiedHostedChatRoutes(env,['chat-authorize','chat-vision'].includes(op)?[body?.proof]:body?.proofs,now);
        if(op==='chat-vision'){
          const result=await directHostedVision(env,body,routes,now,fetcher);
          return response(result.status,result.body);
        }
        if(op==='chat-authorize'&&await hostedVisionLease(env.DB,body,now)){
          const result=await authorizeHostedChat(env.DB,body,[],now);
          return response(result.status,result.body);
        }
        const result=op==='chat-bridge'?await publishHostedChat(env.DB,routes,now):
          op==='chat-claim'?directVisionClaim(await withHostedPublicBusinessReference(env,request,await claimHostedChat(env.DB,routes,now))):
          op==='chat-authorize'?await authorizeHostedChat(env.DB,body,routes,now):await finishHostedChat(env.DB,body,now);
        if(op==='chat-bridge'&&result.status===200&&result.body?.accepted===true&&result.body.count>0)wakeNativeSupervisorReview(env,now,defer);
        if(op==='chat-result'&&result.body?.action_pending===true){
         const run=maintainHostedActions(env.DB,now,(action,session,at)=>dispatchHostedDecision(env,action,session,at,fetcher),body.job_id).catch(()=>{console.warn('hosted_action_execution_unconfirmed');});
         if(typeof defer==='function')defer(run);else await run;
        }
        return response(result.status,result.body);
      }
      if(op==='tools/website-inspect'){
        const inner=new Request(url.origin+'/api/hud/workforce/tools/website-inspect',{method:'POST',headers:{Authorization:'Bearer '+env.HUD_WRITER_TOKEN,'Content-Type':'application/json'},body:JSON.stringify(body)});
        return await handle(inner,env,now,fetcher);
      }
      if(op==='repo-worktree-claim'||op==='repo-worktree-result'){
        if(request.headers.get('X-ROVOR-Console-Origin')!=='https://omni.rovordigital.com'||!await bootstrapMode(env.DB))return response(403,{error:'worktree_vps_only'});
        const result=op==='repo-worktree-claim'?await claimRepoWorktree(env,body,now,fetcher):await finishRepoWorktree(env,body,now);
        return response(result.status,result.body);
      }
      if(op==='graphics-claim'||op==='graphics-result'){
        if(request.headers.get('X-ROVOR-Console-Origin')!=='https://omni.rovordigital.com'||!await bootstrapMode(env.DB))return response(403,{error:'graphics_vps_only'});
        const result=op==='graphics-claim'?await claimNativeGraphics(env,body,now):await finishNativeGraphics(env,body,now);
        return response(result.status,result.body);
      }
      if(op==='media-claim'||op==='media-result'){
        if(request.headers.get('X-ROVOR-Console-Origin')!=='https://omni.rovordigital.com'||!await bootstrapMode(env.DB))return response(403,{error:'media_vps_only'});
        const result=op==='media-claim'?await claimNativeMedia(env,body,now):await finishNativeMedia(env,body,now);
        return response(result.status,result.body);
      }
      if(op==='voice-claim'||op==='voice-result'){
        if(request.headers.get('X-ROVOR-Console-Origin')!=='https://omni.rovordigital.com'||!await bootstrapMode(env.DB))return response(403,{error:'voice_vps_only'});
        const result=op==='voice-claim'?await claimNativeVoice(env,body,now):await finishNativeVoice(env,body,now);
        return response(result.status,result.body);
      }
      if(op==='python-claim'||op==='python-result'){
        if(request.headers.get('X-ROVOR-Console-Origin')!=='https://omni.rovordigital.com'||!await bootstrapMode(env.DB))return response(403,{error:'python_vps_only'});
        const result=op==='python-claim'?await claimNativePython(env,body,now):await finishNativePython(env,body,now);
        wakeBusinessAfterPythonReceipt(env,op,result,body,defer);
        return response(result.status,result.body);
      }
      const allowed=new Set(['policy','claim','authorize','retry','result']);
      if(!allowed.has(op))return response(404,{error:'unknown_private_worker_operation'});
      const inner=new Request(url.origin+'/api/hud/workforce/hosted/'+op,{method:'POST',
        headers:{Authorization:'Bearer '+env.HUD_WRITER_TOKEN,'Content-Type':'application/json'},body:JSON.stringify(body)});
      const result=await handle(inner,env,now,fetcher,artworkWait,defer);
      // A successful policy call from the registered scoped companion proves
      // contact with Cloudflare only. Never count it as a model/job receipt.
      if(op==='policy'&&result.ok){
        let recorded=false;try{recorded=await recordHostedContact(env.DB,now);}catch{}
        let runtimeRecorded=false;
        if(body?.runtime)try{runtimeRecorded=await recordHostedRuntime(env.DB,body.runtime,now);}catch{}
        if(body?.native_tool_contract==='rovor.native_tool_call.v1')try{await env.DB.prepare(`INSERT INTO hud_hosted_native_tool_contact(id,observed_at) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET observed_at=excluded.observed_at WHERE observed_at<=excluded.observed_at-30000`).bind(now).run();}catch{}
        if(body?.native_direct_contract==='rovor.native_direct_source.v2')try{await env.DB.prepare(`INSERT INTO hud_native_direct_source_contact(id,observed_at) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET observed_at=excluded.observed_at WHERE observed_at<=excluded.observed_at-30000`).bind(now).run();}catch{}
        if(body?.native_terminal_contract==='rovor.native_terminal.v1')try{await env.DB.prepare(`INSERT INTO hud_native_terminal_contact(id,observed_at) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET observed_at=excluded.observed_at WHERE observed_at<=excluded.observed_at-30000`).bind(now).run();}catch{}
        let sandboxDemand=false;
        if(body?.native_python_contract==='rovor.native_python.v1'&&body?.native_python_image==='sha256:8f4d8ec8d5b2dfa4e337d6d8daf296a1f71203635ba2a1986873e3f617ec8391'&&request.headers.get('X-ROVOR-Console-Origin')==='https://omni.rovordigital.com')try{
         await env.DB.prepare(`INSERT INTO hud_native_python_contact(id,observed_at) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET observed_at=excluded.observed_at WHERE observed_at<=excluded.observed_at-30000`).bind(now).run();
         const repair=body.native_python_correction==='csv_stdlib_v1';
         if(repair)await env.DB.prepare(`INSERT INTO hud_native_python_correction_contact(id,observed_at) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET observed_at=excluded.observed_at WHERE observed_at<=excluded.observed_at-30000`).bind(now).run();
         sandboxDemand=await pythonDemand(env.DB,now,repair);
        }catch{}
        let voiceDemand=false;
        if(body?.native_voice_contract===VOICE_FORMAT&&request.headers.get('X-ROVOR-Console-Origin')==='https://omni.rovordigital.com'&&env.ROVOR_VPS_PACKET_CAPACITY===true)try{
          await env.DB.prepare(`INSERT INTO hud_native_voice_contact(id,observed_at) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET observed_at=excluded.observed_at WHERE observed_at<=excluded.observed_at-30000`).bind(now).run();
          voiceDemand=await nativeVoiceDemand(env,now);
        }catch{}
        const mediaDemand=body?.native_media_contract===MEDIA_FORMAT&&body?.native_media_image===MEDIA_IMAGE&&request.headers.get('X-ROVOR-Console-Origin')==='https://omni.rovordigital.com'?await nativeMediaDemand(env,now):false;
        const graphicsReady=body?.native_graphics_contract===GRAPHICS_FORMAT&&body?.native_graphics_image===GRAPHICS_IMAGE&&request.headers.get('X-ROVOR-Console-Origin')==='https://omni.rovordigital.com';
        let commercialReady=graphicsReady&&body?.native_commercial_contract===COMMERCIAL_RECIPE;
        if(commercialReady)try{await recordCommercialCapability(env,now);}catch{commercialReady=false;}
        const graphicsDemand=graphicsReady?await nativeGraphicsDemand(env,now,commercialReady):false;
        const repoDemand=body?.repo_worktree_contract==='rovor.repo_worktree.v1'&&request.headers.get('X-ROVOR-Console-Origin')==='https://omni.rovordigital.com'?await repoWorktreeDemand(env.DB,now):false;
        return response(200,{...await result.json(),contact_recorded:recorded,runtime_recorded:runtimeRecorded,...(body?.native_python_contract?{sandbox_demand:sandboxDemand}:{}),...(body?.repo_worktree_contract?{repo_worktree_demand:repoDemand}:{}),...(body?.native_voice_contract?{voice_demand:voiceDemand}:{}),...(body?.native_media_contract?{media_demand:mediaDemand}:{}),...(body?.native_graphics_contract?{graphics_demand:graphicsDemand}:{})});
      }
      return result;
    }catch{return response(503,{error:'private_worker_unavailable'});}
  }
  if(url.pathname==='/api/hud/omniroute/console-channel'){
    try{return await consoleChannel(request,env.DB,now,boundedJSON);}
    catch{return response(503,{error:'console_unavailable'});}
  }
  // The owner-private ChatGPT connector has a distinct read credential,
  // scoped to the exact aggregate status path and canonical host.
  // Never treat it as a normal HUD login, owner, writer, or general reader.
  const siteStatusKey=env.ROVOR_SITE_STATUS_READER_TOKEN;
  if(request.method==='GET'&&url.hostname==='rovor-hud-telemetry.rovordigital.workers.dev'&&
     url.pathname==='/api/hud/omniroute/route-admission'&&!url.search&&
     env.ROVOR_SITE_STATUS_READER_ENABLED==='1'&&/^[a-f0-9]{96}$/.test(siteStatusKey||'')&&
     ![env.HUD_READER_TOKEN,env.HUD_WRITER_TOKEN,env.HUD_OWNER_TOKEN,env.GHOST_SITE_SERVICE_TOKEN].includes(siteStatusKey)&&
     await authorized(request,siteStatusKey)){
    if(!env.DB||env.HUD_WRITER_TOKEN===env.HUD_READER_TOKEN)return response(503,{error:'service_not_configured'});
    const result=await aggregateHostedStatus(env,now);
    return response(result.status,result.body);
  }
  const ingest = url.pathname === '/api/hud/ingest';
  const discoveryWriter = url.pathname === '/api/hud/discovery' || url.pathname === '/api/hud/discovery/status';
  // Only the existing distinct server-held writer token can enqueue/dispatch
  // immutable canonical jobs or change STOP. Browser readers cannot.
  const workforceWriter = request.method === 'POST' &&
    ['/api/hud/workforce/intake','/api/hud/workforce/tick','/api/hud/workforce/control','/api/hud/workforce/github-patch','/api/hud/workforce/repo-catchup/refresh','/api/hud/workforce/hosted/policy','/api/hud/workforce/hosted/claim','/api/hud/workforce/hosted/authorize','/api/hud/workforce/hosted/retry','/api/hud/workforce/hosted/result','/api/hud/workforce/tools/website-inspect','/api/hud/workforce/graphics-revision'].includes(url.pathname);
  // A separate writer-only channel allows the Mac to report its available
  // routes and execute explicitly submitted chat requests via outbound polling.
  const chatWriter = request.method === 'POST' &&
    (url.pathname === '/api/hud/chat/bridge' || url.pathname === '/api/hud/chat/claim' ||
      /^\/api\/hud\/chat\/result\/[a-f0-9-]{36}$/i.test(url.pathname));
  let authRequest = request;
  if (!ingest && !chatWriter && !discoveryWriter && (request.method === 'GET' || (request.method === 'POST' && (url.pathname === '/api/chat' || url.pathname === '/api/hud/ideas' || url.pathname === '/api/hud/ideas/archive' || url.pathname === '/api/hud/gemini/chat' || url.pathname === '/api/hud/workforce/review' || url.pathname === '/api/hud/owner/omniroute' || url.pathname === '/api/hud/owner/omniroute-usage' || url.pathname === '/api/hud/owner/omniroute-provider' || url.pathname === '/api/hud/owner/workforce' || url.pathname === '/api/hud/owner/github-patch' || url.pathname === '/api/hud/owner/patch-source' || url.pathname === '/api/hud/owner/patch-task' || url.pathname === '/api/hud/owner/canonical-assignments' || url.pathname === '/api/hud/owner/activate/start' || url.pathname === '/api/hud/owner/activate/finish' || url.pathname === '/api/hud/owner/website-inspect' || url.pathname === '/api/hud/owner/website-link-check' || url.pathname === '/api/hud/owner/search-discovery-audit' || url.pathname === '/api/hud/projects' || url.pathname === '/api/hud/projects/assignment' || url.pathname === '/api/hud/projects/knowledge' || url.pathname === '/api/hud/projects/reports' || url.pathname === '/api/hud/owner/concept-image' || url.pathname === '/api/hud/tools/artwork-request' || url.pathname === '/api/hud/tools/terminal' || url.pathname === '/api/hud/tools/background-music' || url.pathname === '/api/hud/tools/commercial' || url.pathname === '/api/hud/tools/app-preview' || url.pathname === '/api/hud/tools/python' || url.pathname === '/api/hud/owner/documents' || url.pathname === '/api/hud/projects/documents' || url.pathname === '/api/hud/chat/ready' || url.pathname === '/api/hud/chat/submit' || url.pathname === '/api/hud/chat/edit-preview' || url.pathname === '/api/hud/chat/edit-queue' || url.pathname === '/api/hud/chat/work-queue' || url.pathname === '/api/hud/chat/work-lookup' || url.pathname === '/api/hud/chat/evolve' || /^\/api\/hud\/chat\/(?:cancel|ack)\/[a-f0-9-]{36}$/i.test(url.pathname)))) && !request.headers.has('Authorization')) {
    try {
      const cookie = String(request.headers.get('Cookie') || '').split(';').map(c => c.trim()).find(c => c.startsWith('rovor_hud_reader='));
      if (cookie) authRequest = {headers: new Headers({Authorization: 'Bearer ' + decodeURIComponent(cookie.slice(17))})};
    } catch {}
  }
  if (!await authorized(authRequest, ingest || chatWriter || discoveryWriter || workforceWriter ? env.HUD_WRITER_TOKEN : env.HUD_READER_TOKEN)) {
    if(request.method==='GET'&&url.pathname==='/usage'){
      const v=url.searchParams.get('view');
      return Response.redirect(url.origin+'/login?next='+encodeURIComponent('/usage'+(['cloud','24h','history'].includes(v)?'?view='+v:'')),303);
    }
    if(request.method==='GET'&&url.pathname==='/api/hud/owner/omniroute')
      return Response.redirect(url.origin+'/login?next=%2Fapi%2Fhud%2Fowner%2Fomniroute',303);
    if(request.method==='GET'&&url.pathname==='/owner-activate'&&url.hostname==='rovor-hud-telemetry.rovordigital.workers.dev')
      return Response.redirect(url.origin+'/login?next=%2Fowner-activate',303);
    if (request.method === 'GET' && url.pathname === '/workforce-review.html')
      return Response.redirect(url.origin+'/login?next=%2Fworkforce-review.html',303);
    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) return Response.redirect(url.origin + '/login', 303);
    return response(401, {error: 'unauthorized'});
  }
  // Misconfiguration must not turn viewer credentials into writer credentials.
  if (env.HUD_WRITER_TOKEN === env.HUD_READER_TOKEN || !env.DB) return response(503, {error: 'service_not_configured'});
  try {
    if(url.pathname==='/api/hud/workforce/graphics-revision'){
      if(!workforceWriter||request.headers.has('Origin')||url.search||env.ROVOR_VPS_PACKET_CAPACITY!==true)return response(403,{error:'private_writer_only'});
      let body;try{body=await boundedJSON(request,GRAPHICS_MAX_BODY);}catch{return response(400,{error:'graphics_revision_invalid'});}
      const result=await saveGraphicsRevision(env,body,now);return response(result.status,result.body);
    }
    if(url.pathname==='/owner-activate'){
      if(url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev'||request.method!=='GET'||url.search||request.headers.has('Authorization'))return response(404,{error:'native_owner_activation_only'});
      return new Response(OWNER_ACTIVATION_PAGE,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"}});
    }
    if(['/api/hud/owner/activate/start','/api/hud/owner/activate/finish'].includes(url.pathname)){
      if(url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev'||url.search)return response(404,{error:'native_owner_activation_only'});
      return await ownerDeviceActivation(request,env,now,url.pathname.endsWith('/start')?'start':'finish');
    }
    if(url.pathname==='/api/hud/owner/documents'||url.pathname.startsWith('/api/hud/owner/document/')){
      if(!await ownerSession(request,env,now))return response(403,{error:'owner_access_required'});
      if(url.search)return response(400,{error:'invalid_document_reference'});
      if(url.pathname==='/api/hud/owner/documents'){
        if(request.method==='GET'){const result=await ownerDocumentIndex(env.DB);return response(result.status,result.body);}
        if(request.method!=='POST')return response(405,{error:'method_not_allowed'});
        if(request.headers.get('Origin')!==url.origin)return response(403,{error:'origin_denied'});
        let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_owner_document'});}
        const result=body?.action==='remove'?await removeOwnerDocument(env.DB,body,now):await saveOwnerDocument(env.DB,body,now);
        return response(result.status,result.body);
      }
      if(request.method!=='GET')return response(405,{error:'method_not_allowed'});
      const match=/^\/api\/hud\/owner\/document\/([a-f0-9-]{36})\/([a-f0-9]{64})$/.exec(url.pathname);
      if(!match)return response(400,{error:'invalid_document_reference'});
      const result=await ownerDocumentFile(env.DB,match[1],match[2]);return result instanceof Response?result:response(result.status,result.body);
    }
    if(url.pathname==='/api/hud/tools/reports'){
      if(request.method!=='GET')return response(405,{error:'method_not_allowed'});
      const cursor=toolReportCursor(url.searchParams);if(cursor===false)return response(400,{error:'invalid_report_cursor'});
      return response(200,await toolReportIndex(env.DB,cursor));
    }
    const toolReportMatch=/^\/api\/hud\/tools\/report\/(website|search-discovery)\/([a-f0-9-]{36})\/([a-f0-9]{64})$/.exec(url.pathname);
    if(toolReportMatch&&!url.search&&TOOL_REPORT_ID.test(toolReportMatch[2])){
      if(request.method!=='GET')return response(405,{error:'method_not_allowed'});
      return await toolReportDownload(env.DB,...toolReportMatch.slice(1));
    }
    if(url.pathname==='/api/hud/tools/search-discovery'&&!url.search){
      if(request.method!=='GET')return response(405,{error:'method_not_allowed'});
      return response(200,await latestDiscoveryAudit(env.DB,now));
    }
    if(url.pathname==='/api/hud/owner/search-discovery-audit'){
      if(request.method!=='POST'||url.search)return response(405,{error:'method_not_allowed'});
      if(request.headers.get('Origin')!==url.origin||!await chatBrowser(request,env))return response(403,{error:'browser_access_required'});
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_tool_request'});}
      if(!body||Array.isArray(body)||typeof body!=='object'||Object.keys(body).length!==0)return response(400,{error:'invalid_tool_request'});
      return response(200,await runDiscoveryAudit(env.DB,now,fetcher));
    }
    if(url.pathname==='/api/hud/tools/website-link'&&!url.search){
      if(request.method!=='GET')return response(405,{error:'method_not_allowed'});
      return response(200,await latestWebsiteLinkCheck(env.DB,now));
    }
    if(url.pathname==='/api/hud/owner/website-link-check'){
      if(request.method!=='POST'||url.search)return response(405,{error:'method_not_allowed'});
      if(request.headers.get('Origin')!==url.origin||!await chatBrowser(request,env))return response(403,{error:'browser_access_required'});
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_tool_request'});}
      if(!body||Array.isArray(body)||typeof body!=='object'||(!['path','mode,path'].includes(Object.keys(body).sort().join(','))||('mode' in body&&!['head','html'].includes(body.mode))))return response(400,{error:'invalid_tool_request'});
      const result=await checkObservedWebsiteLink(env.DB,body.path,now,fetcher,body.mode??'head');return response(result.status,result.body);
    }
    if(url.pathname==='/api/hud/tools/website'&&!url.search){
      if(request.method!=='GET')return response(405,{error:'method_not_allowed'});
      return response(200,await websiteInspectionWithSchedule(env.DB,now));
    }
    if(['/api/hud/owner/website-inspect','/api/hud/workforce/tools/website-inspect'].includes(url.pathname)){
      if(request.method!=='POST'||url.search)return response(405,{error:'method_not_allowed'});
      // 'owner' in the saved receipt identifies an interactive operator
      // request, not an additional role credential. The worker remains gated.
      const isOwner=url.pathname==='/api/hud/owner/website-inspect';
      if(isOwner){
        if(request.headers.get('Origin')!==url.origin||!await chatBrowser(request,env))return response(403,{error:'browser_access_required'});
      }else{
        if(request.headers.has('Origin'))return response(403,{error:'origin_denied'});
        if(!await websiteWorkerAllowed(env.DB,now))
          return response(409,{error:'stopped_or_standing_inactive'});
      }
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_tool_request'});}
      if(!body||Array.isArray(body)||typeof body!=='object'||Object.keys(body).length!==0)return response(400,{error:'invalid_tool_request'});
      return response(200,await websiteInspectionWithSchedule(env.DB,now,await runWebsiteInspection(env.DB,isOwner?'owner':'worker',now,fetcher)));
    }
    if(request.method==='GET'&&url.pathname==='/usage')return await usageScreen(env.DB,await latest(env.DB,'24h',now),now,url.searchParams.get('view'));
    if(request.method==='GET'&&url.pathname==='/api/hud/omniroute/route-admission'&&!url.search){
      if(url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')return response(404,{error:'cloudflare_only'});
      const browser=await chatBrowser(request,env);
      // Model utilization is read-only operational metadata in the existing
      // authenticated workspace. The normal signed browser can inspect it
      // without a second owner sign-in; bearer/raw reader access remains
      // aggregate, and no owner mutation permission changes.
      const modelDetail=await ownerSession(request,env,now)||browser&&!!await chatSession(request,env,now);
      const result=await hostedRouteAdmissionSummary(env,now,modelDetail,browser);return response(result.status,result.body);
    }
    if(request.method==='GET'&&url.pathname==='/api/hud/omniroute/hosted-usage'&&(!url.search||url.search==='?view=summary')){
      const hosted=await hostedUsageSnapshot(env.DB,now,!url.search);
      return hosted?response(200,hosted):response(404,{error:'cloudflare_only'});
    }
    if(url.pathname==='/api/hud/owner/omniroute-provider'){
      if(url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')return response(404,{error:'cloudflare_only'});
      if(request.method==='GET'){
        if(!await chatBrowser(request,env))return response(403,{error:'browser_session_required'});
        if([...url.searchParams.keys()].length!==1||!url.searchParams.has('provider'))return response(400,{error:'invalid_provider_reference'});
        const state=await readHostedProviderPause(env,url.searchParams.get('provider'),now);return response(state.status,state.body);
      }
      if(request.method!=='POST'||url.search)return response(404,{error:'cloudflare_only'});
      if(request.headers.get('Origin')!==url.origin||!await chatBrowser(request,env))return response(403,{error:'browser_session_required'});
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_owner_operation'});}
      const changed=await changeHostedProviderPause(env,body,now);return response(changed.status,changed.body);
    }
    if(url.pathname==='/api/hud/owner/omniroute-usage'){
      const ordinary=url.hostname==='rovor-hud-telemetry.rovordigital.workers.dev'&&await chatBrowser(request,env);
      const explicit=ordinary&&request.method==='POST'&&!url.search&&request.headers.get('Origin')===url.origin;
      // One explicit normal-key refresh may also pick up the separate direct
      // account counter if its existing read-only lease is due. Never retry
      // inference, change provider settings, or bypass STOP/quarantine.
      const [hosted]=await Promise.all([requestCounts(request,env.DB,ordinary,now),
        explicit?refreshOpenRouterAccountQuota(env,now,fetcher).catch(()=>null):Promise.resolve(null)]);
      return hosted;
    }
    if(url.pathname==='/api/hud/owner/omniroute')
      return await launchConsole(request,env.DB,await ownerSession(request,env,now),now);
    if (ingest && request.method === 'POST') {
      let doc;
      try { doc = sanitize(await boundedJSON(request), now); } catch { return response(400, {error: 'invalid_snapshot'}); }
      const observed = Date.parse(doc.snapshot_at), body = JSON.stringify(doc);
      const statements = [env.DB.prepare(`INSERT INTO hud_latest (period, observed_at, received_at, body) VALUES (?, ?, ?, ?)
        ON CONFLICT(period) DO UPDATE SET observed_at=excluded.observed_at, received_at=excluded.received_at, body=excluded.body
        WHERE excluded.observed_at > hud_latest.observed_at`).bind(doc.period, observed, now, body)];
      if (doc.period === '24h') {
        statements.push(env.DB.prepare(`INSERT INTO hud_history (minute, observed_at, received_at, body)
          SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM hud_latest WHERE period='24h' AND observed_at=?)
          ON CONFLICT(minute) DO NOTHING`).bind(Math.floor(observed / 60000), observed, now, body, observed));
        statements.push(env.DB.prepare('DELETE FROM hud_history WHERE minute < ?').bind(Math.floor((now - 86400000) / 60000)));
      }
      const results = await env.DB.batch(statements);
      return response(200, {accepted: results[0].meta.changes > 0, observed_at: doc.snapshot_at});
    }
    if (ingest) return response(405, {error: 'method_not_allowed'});
    // Standalone Cloudflare host: map the original Site quota URL to the
    // *tracked* GitHub asset. The owner-private ChatGPT Site adapter still
    // owns this same URL separately, so neither hosting path breaks.
    if(request.method==='GET'&&url.pathname==='/api/hud/release'){
      const sha=env.ROVOR_HUD_RELEASE_SHA;
      return /^[a-f0-9]{40}$/.test(sha||'')?response(200,{source:'private_hud_release',release_sha:sha}):response(503,{error:'release_marker_unavailable'});
    }
    if (request.method === 'GET' && url.pathname === '/hud-quota.js' && env.ASSETS) {
      return privateAsset(await env.ASSETS.fetch(new Request(new URL('/live-quota-board.js', url.origin), request)));
    }
    // The browser never receives gateway credentials. Writer requests require
    // a distinct token. All inference happens in the private Mac-side client.
    // Existing Mac bridge cannot see or claim native owner-hosted chat jobs.
    if(url.hostname==='rovor-hud-telemetry.rovordigital.workers.dev'&&url.pathname.startsWith('/api/hud/chat/')&&await bootstrapMode(env.DB)){
      if(chatWriter)return response(409,{error:'legacy_chat_bridge_disabled'});
      if(typeof env.HUD_WRITER_TOKEN!=='string'||env.HUD_WRITER_TOKEN.length<32)return response(503,{error:'service_not_configured'});
      if(!await chatBrowser(request,env))return response(403,{error:'signed_in_browser_required'});
      if(url.search)return response(400,{error:'invalid_chat_reference'});
      if(request.method==='POST'&&request.headers.get('Origin')!==url.origin)return response(403,{error:'origin_denied'});
      const session=await chatSession(request,env,now);
      if(url.pathname==='/api/hud/chat/ready'&&request.method==='POST'){
        const data=await boundedJSON(request).catch(()=>null);
        const workspace=data?.workspace_action===true&&Object.keys(data).length===1;
        const result=workspace?{status:200,body:{workspace_ready:true}}:await readyHostedChat(env.DB,now),reply=response(result.status,result.body);
        if(!session&&reply.ok)reply.headers.append('Set-Cookie',await newChatSession(env,now));
        return reply;
      }
      if(!session){
        if(url.pathname==='/api/hud/chat/submit'&&request.method==='POST')
          await recordHostedChatTransition(env.DB,now,'submit_session_missing');
        return response(403,{error:'chat_session_required'});
      }
      if(url.pathname==='/api/hud/chat/models'&&request.method==='GET')return response(200,await hostedChatCatalog(env.DB,now,{ownerHint:true}));
      // Explicit browser-directed visual drafts, no owner privileges or
      // arbitrary source access. The same worker, D1 and Github PR pipeline.
      if(url.pathname==='/api/hud/chat/edit-options'&&request.method==='GET')return response(200,hudChatEditOptions(env));
      if(url.pathname==='/api/hud/chat/edit-history'&&request.method==='GET'){
        const history=await hudChatEditHistory(env,session);return response(history.status,history.body);
      }
      if(url.pathname.startsWith('/api/hud/chat/edit-status/')&&request.method==='GET'){
        const edit=await hudChatEditStatus(env,url.pathname.slice('/api/hud/chat/edit-status/'.length),session);
        return response(edit.status,edit.body);
      }
      if(['/api/hud/chat/edit-preview','/api/hud/chat/edit-queue'].includes(url.pathname)&&request.method==='POST'){
        let data;try{data=await boundedJSON(request);}catch{return response(400,{error:'invalid_hud_edit'});}
        const edit=url.pathname.endsWith('edit-preview')?await previewHudChatEdit(env,data,now,fetcher):await queueHudChatEdit(env,data,now,fetcher,session);
        return response(edit.status,edit.body);
      }
      if(url.pathname.startsWith('/api/hud/chat/source-request/')&&request.method==='GET'){
        const receipt=await directHudRequestStatus(env,url.pathname.slice('/api/hud/chat/source-request/'.length),session);return response(receipt.status,receipt.body);
      }
      if(url.pathname.startsWith('/api/hud/chat/work-request/')&&request.method==='GET'){
        const result=await typedWorkRequestStatus(env,url.pathname.slice('/api/hud/chat/work-request/'.length),session);return response(result.status,result.body);
      }
      if(url.pathname==='/api/hud/chat/evolve'&&request.method==='POST'){
        let data;try{data=await boundedJSON(request);}catch{return response(400,{error:'invalid_autonomy_request'});}
        const work=data?.confirm==='continue_public_business_work_v1'?await requestBusinessWork(env,data,now,defer):await requestAutonomousHudWork(env,data,now,fetcher);return response(work.status,work.body);
      }
      if(url.pathname==='/api/hud/chat/work-lookup'&&request.method==='POST'){
        let data;try{data=await boundedJSON(request);}catch{return response(400,{error:'invalid_work_lookup'});}
        const found=await recoverWorkSubmission(env,data,session,now);return response(found.status,found.body);
      }
      if(url.pathname==='/api/hud/chat/work-queue'&&request.method==='POST'){
        let data;try{data=await boundedJSON(request);}catch{return response(400,{error:'invalid_typed_work'});}
        const source=data?.confirm==='assign_public_hud_source_v1',asynchronous=source&&typeof defer==='function';
        const work=source?await queueDirectHudRepair(env,data,session,now,fetcher,null,asynchronous):await queueNaturalWork(env,data,session,now);
        // Acknowledge only the durable queue receipt; wake the existing single-flight patch lane.
        if(asynchronous&&work.status===202&&work.body?.state==='waiting'&&work.body?.deliverable==='source_patch'&&/^[a-f0-9]{64}$/.test(work.body.request_id||'')){
          try{defer(runGithubPatchLane(()=>githubPatchTick(env,Date.now(),fetcher)).catch(()=>{}));}catch{}
        }
        return response(work.status,work.body);
      }
      let result;
      if(url.pathname==='/api/hud/chat/submit'&&request.method==='POST'){
        let data;try{data=await boundedJSON(request,VISION_BODY_MAX,(v,size)=>size<=LIMIT||v&&Object.hasOwn(v,'image_attachment'));}catch{
          await recordHostedChatTransition(env.DB,now,'submit_invalid');return response(400,{error:'invalid_chat'});
        }
        try{result=await enqueueHostedChat(env.DB,data,now,session);}
        catch(error){await recordHostedChatTransition(env.DB,now,'submit_unconfirmed');throw error;}
        await recordHostedChatTransition(env.DB,now,hostedChatIntakeStage(result));
      }else if(url.pathname.startsWith('/api/hud/chat/status/')&&request.method==='GET')result=await statusHostedChat(env.DB,url.pathname.slice('/api/hud/chat/status/'.length),now,session);
      else if(url.pathname.startsWith('/api/hud/chat/ack/')&&request.method==='POST'){
        let data;try{data=await boundedJSON(request);}catch{return response(400,{error:'invalid_reply_ack'});}
        result=await acknowledgeHostedReply(env.DB,url.pathname.slice('/api/hud/chat/ack/'.length),data,now,session);
      }else if(url.pathname.startsWith('/api/hud/chat/cancel/')&&request.method==='POST')result=await cancelHostedChat(env.DB,url.pathname.slice('/api/hud/chat/cancel/'.length),now,session);
      else return response(404,{error:'unknown_hosted_chat_operation'});
      return response(result.status,result.body);
    }
    if (request.method === 'GET' && url.pathname === '/api/hud/chat/models')
      return response(200, {source:'omniroute_outbound_bridge', ...await relayCatalog(env.DB, now)});
    if (request.method === 'POST' && url.pathname === '/api/hud/chat/bridge') {
      let data; try { data = await boundedJSON(request); } catch { return response(400, {error:'invalid_chat_catalog'}); }
      try { return response(200, await publishCatalog(env.DB, data, now)); }
      catch { return response(400, {error:'invalid_chat_catalog'}); }
    }
    if (request.method === 'POST' && url.pathname === '/api/hud/chat/claim')
      return response(200, await claimChat(env.DB, now));
    if (request.method === 'POST' && url.pathname.startsWith('/api/hud/chat/result/')) {
      let data; try { data = await boundedJSON(request); } catch { return response(400, {error:'invalid_chat_result'}); }
      const result = await finishChat(env.DB, url.pathname.slice('/api/hud/chat/result/'.length), data, now);
      return response(result.status, result);
    }
    if (request.method === 'POST' && url.pathname === '/api/hud/chat/submit') {
      if (request.headers.get('Origin') !== url.origin) return response(403, {error:'origin_denied'});
      let data; try { data = await boundedJSON(request); } catch { return response(400, {error:'invalid_chat'}); }
      const result = await enqueueChat(env.DB, data, now);
      return response(result.status, result.status === 202 ? result : {error:result.error});
    }
    if (request.method === 'POST' && url.pathname.startsWith('/api/hud/chat/cancel/')) {
      if (request.headers.get('Origin') !== url.origin) return response(403, {error:'origin_denied'});
      const result = await cancelChat(env.DB, url.pathname.slice('/api/hud/chat/cancel/'.length), now);
      return response(result.status, result);
    }
    if (request.method === 'GET' && url.pathname.startsWith('/api/hud/chat/status/')) {
      const result = await chatStatus(env.DB, url.pathname.slice('/api/hud/chat/status/'.length), now);
      return response(result.status, result.status === 200 ? result : {error:result.error});
    }
    if(url.pathname==='/api/hud/owner/canonical-assignments'){
      if(url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')
        return response(404,{error:'native_owner_assignment_only'});
      if(!await chatBrowser(request,env))return response(403,{error:'browser_session_required'});
      let selected;
      if(request.method==='GET'){
        const keys=[...url.searchParams.keys()];
        if(keys.length>1||keys.some(k=>k!=='employee'))return response(400,{error:'invalid_employee_filter'});
        selected=await listOwnerCanonicalAssignments(env,request,now,fetcher,url.searchParams.get('employee'));
      }else if(request.method==='POST'){
        if(url.search)return response(400,{error:'invalid_owner_operation'});
        if(request.headers.get('Origin')!==url.origin)return response(403,{error:'origin_denied'});
        let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_owner_operation'});}
        selected=await queueOwnerCanonicalAssignment(env,request,body,now,fetcher);
      }else return response(405,{error:'method_not_allowed'});
      return response(selected.status,selected.body);
    }
    if(request.method==='GET'&&url.pathname==='/api/hud/owner/session'){
      const authenticated=await ownerSession(request,env,now);
      const reply=response(200,{configured:ownerConfigured(env),owner_authenticated:authenticated});
      // A still-valid verified owner browser can renew both cookies together
      // near expiry. Never renew an expired cookie or a generic reader login.
      if(url.hostname==='rovor-hud-telemetry.rovordigital.workers.dev'&&authenticated&&await chatBrowser(request,env)){
        const expires=Number(cookieValue(request,OWNER_COOKIE)?.split('.')[1]);
        if(Number.isSafeInteger(expires)&&expires-now<=86400000){
          reply.headers.append('Set-Cookie','rovor_hud_reader='+encodeURIComponent(env.HUD_READER_TOKEN)+'; Path=/; Max-Age='+OWNER_MAX_AGE+'; Secure; HttpOnly; SameSite=Strict');
          reply.headers.append('Set-Cookie',OWNER_COOKIE+'='+encodeURIComponent(await newOwnerSession(env,now))+'; Path=/api/hud/; Max-Age='+OWNER_MAX_AGE+'; Secure; HttpOnly; SameSite=Strict');
        }
      }
      return reply;
    }
    if(request.method==='POST'&&['/api/hud/owner/workforce','/api/hud/owner/github-patch','/api/hud/owner/patch-source','/api/hud/owner/patch-task'].includes(url.pathname)){
      if(request.headers.get('Origin')!==url.origin)return response(403,{error:'origin_denied'});
      const browser=await chatBrowser(request,env),sourceAction=['/api/hud/owner/patch-source','/api/hud/owner/patch-task'].includes(url.pathname),draftAction=url.pathname==='/api/hud/owner/github-patch';
      // Normal signed-in HUD browsers may prepare only the explicitly
      // approved HUD source files, never arbitrary repository or project data.
      const owner=await ownerSession(request,env,now);
      if(!(url.pathname==='/api/hud/owner/workforce'?browser:owner||((sourceAction||draftAction)&&browser)))return response(403,{error:'browser_or_restricted_session_required'});
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_owner_operation'});}
      if(!body||typeof body!=='object'||Array.isArray(body))return response(400,{error:'invalid_owner_operation'});
      const browserMulti=url.pathname==='/api/hud/owner/patch-task'&&body.confirm==='authorize_public_safe_multi_patch_v2'&&Array.isArray(body.scopes)&&body.scopes.length===2&&body.scopes.every(s=>browserPatchPath(env,s?.path));
      if(sourceAction&&!owner&&(!(browserMulti||browserPatchPath(env,body.path))||Object.hasOwn(body,'project')))return response(403,{error:'reviewed_browser_source_scope_required'});
      if(url.pathname==='/api/hud/owner/patch-source'){
        const preview=await previewGithubPatchSource(env,body,now,fetcher);
        return response(preview.status,preview.body);
      }
      if(url.pathname==='/api/hud/owner/patch-task'){
        const queued=body?.confirm==='authorize_public_safe_multi_patch_v2'?await queueMultiFilePatchTask(env,body,now,fetcher):await queueGithubPatchTask(env,body,now,fetcher);
        return response(queued.status,queued.body);
      }
      if(url.pathname==='/api/hud/owner/github-patch'){
        if(Object.keys(body).sort().join(',')!=='confirm,job_id,output_sha256'||body.confirm!=='authorize_draft_pr')
          return response(400,{error:'explicit_patch_authorization_required'});
        const queued=owner?await queueGithubPatch(env,{job_id:body.job_id,output_sha256:body.output_sha256},now):
          await queueOwnerPassedHostedPatch(env,body.job_id,body.output_sha256,now,{browserOnly:true});
        return queued?response(queued.status,queued.body):response(403,{error:'reviewed_browser_source_scope_required'});
      }
      if(body.action==='cancel_queued'){
        if(Object.keys(body).sort().join(',')!=='action,confirm,job_id'||body.confirm!=='cancel_one_queued_assignment')
          return response(400,{error:'explicit_queued_cancel_required'});
        const out=await cancelQueuedWorkforce(env.DB,body.job_id,now);return response(out.status,out.body);
      }
      if(body.action==='close_uncertain'){
        if(Object.keys(body).sort().join(',')!=='action,confirm,job_id'||body.confirm!=='close_unknown_without_replay')
          return response(400,{error:'explicit_uncertain_closure_required'});
        const out=await closeHostedUncertain(env.DB,body.job_id,now);return response(out.status,out.body);
      }
      if(Object.keys(body).sort().join(',')==='action'&&body.action==='stop'){
        const out=await workforceControl(env.DB,false,null,now);return response(out.status,out.body);
      }
      if(Object.keys(body).sort().join(',')!=='action,confirm'||body.action!=='start'||
         !['authorize_7_day_discovery','authorize_continuous_until_stop'].includes(body.confirm))return response(400,{error:'explicit_standing_authorization_required'});
      // Derive the pinned commit from the reviewed deployed checkout, never
      // from a browser field or an AI response. Same D1 PASS/STOP/queue gate.
      const source=await getRepoSource(env,request,'coordination/TASK-INTAKE.md');
      if(source.status!==200||source.body?.source!=='reviewed_github_checkout'||
         !/^[a-f0-9]{40}$/.test(source.body?.commit||''))return response(503,{error:'reviewed_source_unavailable'});
      const out=await workforceControl(env.DB,true,source.body.commit,now,body.confirm==='authorize_continuous_until_stop');
      return response(out.status,out.body);
    }
    if(request.method==='GET'&&url.pathname==='/api/hud/workforce/github-patch')
      return response(200,await githubPatchStatus(env));
    if(request.method==='POST'&&url.pathname==='/api/hud/workforce/github-patch'){
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'patch_authorization_invalid'});}
      const result=await queueGithubPatch(env,body,now);return response(result.status,result.body);
    }
    if (request.method === 'GET' && url.pathname === '/api/hud/workforce/native-discovery')
      return response(200,await nativeDiscoveryStatus(env));
    if (request.method === 'GET' && url.pathname === '/api/hud/workforce/repo-catchup')
      return response(200,await repoCatchupStatus(env));
    if (request.method === 'POST' && url.pathname === '/api/hud/workforce/repo-catchup/refresh'){
      // An empty POST may still expose an empty stream in Workers, despite
      // the caller explicitly sending no payload. Reject actual bytes,
      // never infer request authorization or parameters from a body.
      const declared=request.headers.get('Content-Length');
      if(declared!==null&&declared!=='0')return response(400,{error:'body_not_allowed'});
      if(request.body){
        const reader=request.body.getReader();let hasBytes=false,ended=false;
        try{
          for(let i=0;i<4;i++){
            const packet=await reader.read();
            if(packet.done){ended=true;break;}
            if(packet.value?.byteLength>0){hasBytes=true;break;}
          }
        }catch{hasBytes=true;}
        finally{await reader.cancel().catch(()=>{});}
        if(hasBytes||!ended)return response(400,{error:'body_not_allowed'});
      }
      const result=await refreshRepoCatchup(env,now,fetcher);
      return response(result.status,result.body);
    }
    if (request.method === 'GET' && url.pathname.startsWith('/api/hud/workforce/evidence/')) {
      const result=await reviewEvidence(env,url.pathname.slice('/api/hud/workforce/evidence/'.length),now,fetcher);
      return response(result.status,result.body);
    }
    if (request.method === 'GET' && url.pathname === '/api/hud/workforce/continuity') {
      if(url.search||env.ROVOR_VPS_PACKET_CAPACITY!==true||!await bootstrapMode(env.DB))return response(503,{error:'continuity_unavailable'});
      const result=await readWorkerContinuity(env.DB,now);return response(result.status,result.body);
    }
    if (request.method === 'GET' && url.pathname === '/api/hud/workforce/status') {
      const result=await workforceStatus(env.DB,now,env.ROVOR_HOSTED_WORKFORCE==='1'||await bootstrapMode(env.DB),env);return response(result.status,result.body);
    }
    if(url.pathname==='/api/hud/search'){
      if(request.method!=='GET')return response(405,{error:'method_not_allowed'});
      const result=await findWorkspace(env.DB,url.searchParams,now,await ownerSession(request,env,now));return response(result.status,result.body);
    }
    if(url.pathname.startsWith('/api/hud/tools/voice-preview/')||url.pathname.startsWith('/api/hud/tools/voice-file/')){
      if(request.method!=='GET'||url.search||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev'||env.ROVOR_VPS_PACKET_CAPACITY!==true)return response(404,{error:'voice_unavailable'});
      const m=/^\/api\/hud\/tools\/voice-(file|preview)\/([a-f0-9]{32})\/([a-f0-9]{64})$/.exec(url.pathname);
      return m&&await nativeVoiceFile(env.DB,m[2],m[3],m[1]==='preview')||response(404,{error:'voice_unavailable'});
    }
    if(url.pathname==='/api/hud/tools/voice'||url.pathname.startsWith('/api/hud/tools/voice/')){
      if(url.search||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev'||env.ROVOR_VPS_PACKET_CAPACITY!==true)return response(404,{error:'voice_unavailable'});
      if(request.method==='GET'){const r=await readNativeVoice(env,url.pathname.endsWith('/voice')?null:url.pathname.slice('/api/hud/tools/voice/'.length),now);return response(r.status,r.body);}
      if(request.method!=='POST'||!url.pathname.endsWith('/voice'))return response(405,{error:'method_not_allowed'});
      if(request.headers.get('Origin')!==url.origin||!await chatBrowser(request,env))return response(403,{error:'browser_session_required'});
      let b;try{b=await boundedJSON(request);}catch{return response(400,{error:'voice_request_invalid'});}
      const r=await queueNativeVoice(env,b,now);return response(r.status,r.body);
    }
    if(url.pathname==='/api/hud/tools/background-music'||url.pathname.startsWith('/api/hud/tools/background-music/')){
      if(url.search||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev'||env.ROVOR_VPS_PACKET_CAPACITY!==true)return response(404,{error:'background_music_unavailable'});
      if(request.method==='GET'){const id=url.pathname.slice('/api/hud/tools/background-music/'.length);const r=await readBackgroundMusic(env,id);return response(r.status,r.body);}
      if(request.method!=='POST'||url.pathname!=='/api/hud/tools/background-music')return response(405,{error:'method_not_allowed'});
      if(request.headers.get('Origin')!==url.origin||!await chatBrowser(request,env))return response(403,{error:'browser_session_required'});
      let b;try{b=await boundedJSON(request);}catch{return response(400,{error:'invalid_background_music_request'});}
      const r=await queueBackgroundMusic(env,b,now);return response(r.status,r.body);
    }
    if(url.pathname==='/api/hud/tools/app-preview'||url.pathname.startsWith('/api/hud/tools/app-preview/')){
      if(url.search||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev'||env.ROVOR_VPS_PACKET_CAPACITY!==true)return response(404,{error:'app_preview_unavailable'});
      if(!await chatBrowser(request,env))return response(403,{error:'browser_session_required'});
      if(request.method==='GET'){
        if(url.pathname==='/api/hud/tools/app-preview'){const r=await readNativeAppIndex(env.DB);return response(r.status,r.body);}
        const m=/^\/api\/hud\/tools\/app-preview\/([a-f0-9-]{36})\/([a-f0-9]{64})$/.exec(url.pathname);
        return m&&await nativeAppDescriptorFile(env.DB,m[1],m[2])||response(404,{error:'app_preview_unavailable'});
      }
      if(request.method!=='POST'||url.pathname!=='/api/hud/tools/app-preview')return response(405,{error:'method_not_allowed'});
      if(request.headers.get('Origin')!==url.origin)return response(403,{error:'browser_session_required'});
      let b;try{b=await boundedJSON(request,1024);}catch{return response(400,{error:'invalid_app_descriptor'});}
      const r=await saveNativeAppDescriptor(env.DB,b,now);return response(r.status,r.body);
    }
    if(url.pathname==='/api/hud/tools/commercial'||url.pathname.startsWith('/api/hud/tools/commercial/')){
      if(url.search||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev'||env.ROVOR_VPS_PACKET_CAPACITY!==true)return response(404,{error:'commercial_unavailable'});
      if(request.method==='GET'){const r=await readCommercial(env,url.pathname.slice('/api/hud/tools/commercial/'.length),now);return response(r.status,r.body);}
      if(request.method!=='POST'||url.pathname!=='/api/hud/tools/commercial')return response(405,{error:'method_not_allowed'});
      if(request.headers.get('Origin')!==url.origin||!await chatBrowser(request,env))return response(403,{error:'browser_session_required'});
      let b;try{b=await boundedJSON(request);}catch{return response(400,{error:'commercial_request_invalid'});}
      const r=await queueCommercial(env,b,now);return response(r.status,r.body);
    }
    if(url.pathname.startsWith('/api/hud/tools/media-preview/')||url.pathname.startsWith('/api/hud/tools/media-file/')){
      if(request.method!=='GET'||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev'||env.ROVOR_VPS_PACKET_CAPACITY!==true||(url.search&&url.search!=='?poster=1'))return response(404,{error:'media_unavailable'});
      const m=/^\/api\/hud\/tools\/media-(file|preview)\/([a-f0-9]{32})\/([a-f0-9]{64})$/.exec(url.pathname);
      return m&&await nativeMediaFile(env.DB,m[2],m[3],m[1]==='preview',request.headers.get('Range'),url.search==='?poster=1')||response(404,{error:'media_unavailable'});
    }
    if(url.pathname.startsWith('/api/hud/tools/original-audio-preview/')||url.pathname.startsWith('/api/hud/tools/original-audio-file/')){
      if(request.method!=='GET'||url.search||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')return response(405,{error:'native_audio_file_only'});
      const m=/^\/api\/hud\/tools\/original-audio-(file|preview)\/([a-f0-9]{32})\/([a-f0-9]{64})$/.exec(url.pathname);
      return m&&(await originalAudioFile(env.DB,m[2],m[3],m[1]==='preview')||await backgroundMusicFile(env.DB,m[2],m[3],m[1]==='preview'))||response(404,{error:'original_audio_unavailable'});
    }
    if(url.pathname.startsWith('/api/hud/tools/recovered-preview/')){
      if(request.method!=='GET'||url.search||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')return response(405,{error:'native_recovered_preview_only'});
      const m=/^\/api\/hud\/tools\/recovered-preview\/([a-f0-9]{32})\/([a-f0-9]{64})$/.exec(url.pathname);
      return m&&await failedArtifactRecoveryFile(env.DB,m[1],m[2],true)||response(404,{error:'recovered_preview_unavailable'});
    }
    if(url.pathname.startsWith('/api/hud/tools/recovered-file/')){
      if(request.method!=='GET'||url.search||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')return response(405,{error:'native_recovered_file_only'});
      const m=/^\/api\/hud\/tools\/recovered-file\/([a-f0-9]{32})\/([a-f0-9]{64})$/.exec(url.pathname);
      return m&&await recoveredTemplateFile(env.DB,m[1],m[2])||response(404,{error:'recovered_file_unavailable'});
    }
    if(url.pathname.startsWith('/api/hud/tools/python-file/')||url.pathname.startsWith('/api/hud/tools/python-preview/')){
      if(request.method!=='GET'||url.search||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')return response(405,{error:'native_python_file_only'});
      const m=/^\/api\/hud\/tools\/python-(file|preview)\/([a-f0-9]{32})\/([a-f0-9]{64})$/.exec(url.pathname);
      return m&&await nativePythonFile(env.DB,m[2],m[3],m[1]==='preview',now)||response(404,{error:'python_file_unavailable'});
    }
    if(url.pathname==='/api/hud/tools/python'||url.pathname.startsWith('/api/hud/tools/python/')){
      if(url.search||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')return response(404,{error:'native_python_only'});
      if(request.method==='GET'){
       const r=await readNativePython(env,url.pathname.endsWith('/python')?null:url.pathname.slice('/api/hud/tools/python/'.length),now);
       return response(r.status,r.body);
      }
      if(request.method!=='POST'||!url.pathname.endsWith('/python'))return response(405,{error:'method_not_allowed'});
      if(request.headers.get('Origin')!==url.origin||!await chatBrowser(request,env))return response(403,{error:'browser_session_required'});
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'python_public_task_required'});}
      const r=await queueNativePython(env,body,now);return response(r.status,r.body);
    }
    if(url.pathname.startsWith('/api/hud/tools/terminal-package/')){
      if(request.method!=='GET'||url.search||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')return response(405,{error:'native_terminal_package_only'});
      const match=/^\/api\/hud\/tools\/terminal-package\/([a-f0-9]{32})\/([a-f0-9]{64})$/.exec(url.pathname);
      if(!match)return response(400,{error:'invalid_package_reference'});
      return await terminalPackageFile(env.DB,match[1],match[2])||response(404,{error:'terminal_package_unavailable'});
    }
    if(url.pathname.startsWith('/api/hud/tools/terminal-preview/')){
      if(request.method!=='GET'||(url.search&&url.search!=='?poster=1')||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')return response(405,{error:'native_terminal_preview_only'});
      const match=/^\/api\/hud\/tools\/terminal-preview\/([a-f0-9]{32})\/([a-f0-9]{64})$/.exec(url.pathname);
      if(!match)return response(400,{error:'invalid_preview_reference'});
      return await terminalPreviewFile(env.DB,match[1],match[2],request.headers.get('Range'),url.search==='?poster=1')||response(404,{error:'terminal_preview_unavailable'});
    }
    if(url.pathname.startsWith('/api/hud/tools/terminal-file/')){
      if(request.method!=='GET'||url.search||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')return response(405,{error:'native_terminal_file_only'});
      const match=/^\/api\/hud\/tools\/terminal-file\/([a-f0-9]{32})\/([a-f0-9]{64})$/.exec(url.pathname);
      if(!match)return response(400,{error:'invalid_archive_reference'});
      return await terminalArchiveFile(env.DB,match[1],match[2])||response(404,{error:'terminal_archive_unavailable'});
    }
    if(url.pathname==='/api/hud/tools/terminal-summary'){
      if(request.method!=='GET'||url.search||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')return response(405,{error:'native_terminal_summary_only'});
      const result=await listPublicTerminalTasks(env,now);
      if(result.status!==200)return response(result.status,result.body);
      const scan=await env.DB.prepare('SELECT observed_at,state FROM hud_public_terminal_archive_scan WHERE id=1').first();
      return response(200,{source:'private_terminal_summary',archive_scan:scan??null,items:result.body.items.map(t=>({operation:t.operation,state:t.state,run_url:t.run_url??null,artifact_url:t.artifact_url??null,artifact_bytes:t.artifact_bytes??null,archive_url:t.archive_url??null,preview_url:t.preview_url??null,archive_attempts:t.archive_attempts??null,archive_state:t.archive_state??null,archive_stage:t.archive_stage??null,expires_at:t.expires_at??null}))});
    }
    if(url.pathname==='/api/hud/tools/terminal'||url.pathname.startsWith('/api/hud/tools/terminal/')){
      if(url.search||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')return response(404,{error:'native_terminal_only'});
      if(!await chatBrowser(request,env))return response(403,{error:'browser_session_required'});
      if(request.method==='GET'){
        let result;
        if(url.pathname.endsWith('/terminal')){
         result=await listPublicTerminalTasks(env,now);
         if(result.status===200){const native=await listNativeTerminal(env,now,fetcher);const ids=new Set(native.map(x=>x.task_id));result.body.items=[...native,...result.body.items.filter(x=>!ids.has(x.task_id))].slice(0,12);}
        }else{const id=url.pathname.slice('/api/hud/tools/terminal/'.length);result=await readNativeTerminal(env,id,now,fetcher)||await readPublicTerminalTask(env,id,now,fetcher);deferCompletedBlenderArchive(env,result,now,fetcher,defer);}
        return response(result.status,result.body);
      }
      if(request.method!=='POST'||!url.pathname.endsWith('/terminal'))return response(405,{error:'method_not_allowed'});
      if(request.headers.get('Origin')!==url.origin)return response(403,{error:'browser_session_required'});
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'terminal_invalid_operation'});}
      const result=body&&Object.hasOwn(body,'employee')?await queueNativeTerminal(env,body,now,fetcher):await startPublicTerminalTask(env,body,now,fetcher);return response(result.status,result.body);
    }
    if(url.pathname==='/api/hud/tools/artwork'){
      if(request.method!=='GET'||url.search||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')return response(405,{error:'private_artwork_read_only'});
      const result=await artworkIndex(env.DB,now,env);return response(result.status,result.body);
    }
    if(url.pathname==='/api/hud/tools/concept-images'){
      if(request.method!=='GET')return response(405,{error:'method_not_allowed'});
      const result=await conceptIndex(env.DB,url.searchParams,now);return response(result.status,result.body);
    }
    if(url.pathname==='/api/hud/tools/artwork-request'){
      if(request.method!=='POST'||url.search||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')return response(405,{error:'method_not_allowed'});
      if(request.headers.get('Origin')!==url.origin||!await chatBrowser(request,env))return response(403,{error:'browser_session_required'});
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_public_prompt'});}
      const result=await queueManualArtwork(env,body,now,Date.now,artworkWait);if(result.status===200&&result.body?.state==='waiting')continueManualArtwork(env,result.body.id,defer);return response(result.status,result.body);
    }
    if(url.pathname.startsWith('/api/hud/tools/artwork-request/')){
      if(request.method!=='GET'||url.search||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')return response(405,{error:'method_not_allowed'});
      if(!await chatBrowser(request,env))return response(403,{error:'browser_session_required'});
      const result=await manualArtworkStatus(env,url.pathname.slice('/api/hud/tools/artwork-request/'.length),now);return response(result.status,result.body);
    }
    if(url.pathname==='/api/hud/owner/concept-image'){
      if(request.method!=='POST'||url.search)return response(405,{error:'method_not_allowed'});
      if(request.headers.get('Origin')!==url.origin||!await ownerSession(request,env,now))return response(403,{error:'owner_access_required'});
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_public_prompt'});}
      const result=await generateConcept(env.DB,body,now,fetcher);return response(result.status,result.body);
    }
    if(url.pathname.startsWith('/api/hud/tools/concept-image/')){
      if(request.method!=='GET'||url.search)return response(405,{error:'method_not_allowed'});
      const match=/^\/api\/hud\/tools\/concept-image\/([a-f0-9-]{36})\/([a-f0-9]{64})$/.exec(url.pathname);
      if(!match)return response(400,{error:'invalid_image_reference'});
      const result=await conceptFile(env.DB,match[1],match[2]);return result instanceof Response?result:response(result.status,result.body);
    }
    if(url.pathname==='/api/hud/projects/revision'){
      if(!await chatBrowser(request,env))return response(403,{error:'browser_access_required'});
      if(request.method!=='GET')return response(405,{error:'method_not_allowed'});
      const result=await readProjectRevision(env.DB,url.searchParams);return response(result.status,result.body);
    }
    if(url.pathname==='/api/hud/projects/documents'){
      if(!await ownerSession(request,env,now))return response(403,{error:'owner_access_required'});
      if(request.method==='GET'){
        const p=url.searchParams,id=p.get('id'),revision=p.get('revision');
        if([...p.keys()].length!==2||!/^\d{1,5}$/.test(revision||''))return response(400,{error:'invalid_project_query'});
        const result=await readProjectDocuments(env.DB,id,Number(revision));return response(result.status,result.body);
      }
      if(request.method!=='POST'||url.search)return response(405,{error:'method_not_allowed'});
      if(request.headers.get('Origin')!==url.origin)return response(403,{error:'origin_denied'});
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_project_document_link'});}
      const result=await changeProjectDocument(env.DB,body,now);return response(result.status,result.body);
    }
    if(url.pathname==='/api/hud/projects/reports'){
      if(request.method==='GET'){
        const p=url.searchParams,id=p.get('id'),revision=p.get('revision');
        if([...p.keys()].length!==2||!PROJECT_REPORT_UUID.test(id||'')||!/^\d{1,5}$/.test(revision||'')||Number(revision)<1)return response(400,{error:'invalid_project_query'});
        return await readProjectReports(env.DB,id,Number(revision));
      }
      if(request.method!=='POST'||url.search)return response(405,{error:'method_not_allowed'});
      if(request.headers.get('Origin')!==url.origin||!await chatBrowser(request,env))return response(403,{error:'browser_access_required'});
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_report_link'});}
      return await changeProjectReport(env.DB,body,now);
    }
    if(url.pathname==='/api/hud/projects/knowledge'){
      if(!await chatBrowser(request,env))return response(403,{error:'browser_access_required'});
      if(request.method==='GET'&&[...url.searchParams.keys()].length===1&&['all','shared'].includes(url.searchParams.get('memory'))){
        const result=await readProjectModelMemory(env.DB,url.searchParams.get('memory')==='shared');return response(result.status,result.body);
      }
      if(request.method!=='POST'||url.search)return response(405,{error:'method_not_allowed'});
      if(request.headers.get('Origin')!==url.origin)return response(403,{error:'browser_access_required'});
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_project_knowledge'});}
      const result=['remember_memory','forget_memory'].includes(body?.action)?await changeProjectModelMemory(env.DB,body,now):await changeProjectKnowledge(env.DB,body,now);return response(result.status,result.body);
    }
    if(url.pathname.startsWith('/api/hud/projects/creative-worksheet/')){
      if(request.method!=='GET'||url.search||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')return response(405,{error:'native_project_template_only'});
      const match=/^\/api\/hud\/projects\/creative-worksheet\/(gc-objective-[a-f0-9]{40})\/([a-f0-9]{64})$/.exec(url.pathname);
      if(!match)return response(400,{error:'invalid_project_template_reference'});
      return await creativeWorksheetFile(env.DB,match[1],match[2],now)||response(409,{error:'project_template_not_verified'});
    }
    if(url.pathname==='/api/hud/projects/client-media-workbook'){
      if(request.method!=='GET'||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')return response(405,{error:'native_project_template_only'});
      const p=url.searchParams,id=p.get('id'),revision=p.get('revision'),sha=p.get('sha256');
      if([...p.keys()].length!==3||id!==CLIENT_QUOTE_PROJECT||!/^\d{1,5}$/.test(revision||'')||!/^[a-f0-9]{64}$/.test(sha||''))return response(400,{error:'invalid_project_template_reference'});
      return await clientMediaWorkbookFile(env.DB,id,Number(revision),sha,now)||response(409,{error:'project_template_not_verified'});
    }
    if(url.pathname==='/api/hud/projects/client-quote-template'){
      if(request.method!=='GET'||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')return response(405,{error:'native_project_template_only'});
      const p=url.searchParams,id=p.get('id'),revision=p.get('revision');
      if([...p.keys()].length!==2||id!==CLIENT_QUOTE_PROJECT||!/^\d{1,5}$/.test(revision||''))return response(400,{error:'invalid_project_template_reference'});
      const file=await clientQuoteTemplateFile(env.DB,id,Number(revision));
      return file||response(409,{error:'project_template_not_verified'});
    }
    if(url.pathname==='/api/hud/projects/delivery-packet'){
      if(request.method!=='GET'||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')return response(405,{error:'native_project_packet_only'});
      const p=url.searchParams,id=p.get('id'),revision=p.get('revision');
      if([...p.keys()].length!==2||!/^\d{1,5}$/.test(revision||''))return response(400,{error:'invalid_project_packet_reference'});
      // All normal private readers retain existing project/artifact access.
      // Linked owner-only documents are included only with an already valid
      // owner browser session; no second sign-in is required for the packet.
      const includeOwnerDocuments=await chatBrowser(request,env)&&await ownerSession(request,env,now);
      const result=await projectDeliveryPacket(env.DB,id,Number(revision),now,includeOwnerDocuments,env.ROVOR_VPS_PACKET_CAPACITY===true);
      return result instanceof Response?result:response(result.status,result.body);
    }
    if(url.pathname==='/api/hud/projects/handoff'){
      if(request.method!=='GET')return response(405,{error:'method_not_allowed'});
      const result=await projectHandoff(env.DB,url.searchParams,now);
      if(result.status!==200)return response(result.status,result.body);
      return new Response(JSON.stringify(result.body,null,2)+'\n',{headers:{
        'Content-Type':'application/json; charset=utf-8','Content-Disposition':'attachment; filename="rovor-private-project-handoff.json"',
        'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
    }
    if(url.pathname==='/api/hud/projects/assignment'){
      if(request.method!=='POST'||url.search)return response(405,{error:'method_not_allowed'});
      if(request.headers.get('Origin')!==url.origin||!await chatBrowser(request,env))
        return response(403,{error:'browser_access_required'});
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_assignment_link'});}
      const result=await changeProjectAssignment(env.DB,body,now);return response(result.status,result.body);
    }
    if(url.pathname.startsWith('/api/hud/projects/website-preview/')){
      if(request.method!=='GET'||url.hostname!=='rovor-hud-telemetry.rovordigital.workers.dev')return response(405,{error:'native_project_website_preview_only'});
      const match=/^\/api\/hud\/projects\/website-preview\/([a-f0-9-]{36})\/([a-z0-9-]{1,150})\/([a-f0-9]{64})$/.exec(url.pathname);
      if(!match)return response(400,{error:'invalid_website_preview_reference'});
      const edition=/^motion-edition-[a-f0-9]{32}$/.test(match[2]),catalog=/^service-catalog-v1-[a-f0-9]{32}$/.test(match[2]);
      const download=url.search==='?download=1'&&(edition||catalog||match[2]==='gc-objective-2e6f5d222b6f0a7eb91a7dbb5f8b2a96d81c54d9');
      if(url.search&&!download)return response(405,{error:'native_project_website_preview_only'});
      if(catalog)return await serviceCatalogFile(env.DB,match[1],match[2],match[3],now,download)||response(404,{error:'service_catalog_not_verified'});
      const result=edition?await motionEditionFile(env.DB,match[1],match[2],match[3],download):await projectWebsitePreview(env.DB,match[1],match[2],match[3],now,download);return result instanceof Response?result:response(result.status,result.body);
    }
    if(url.pathname==='/api/hud/projects'){
      if(request.method==='GET'){
        const result=await readProjects(env.DB,url.searchParams,now,!url.search&&await chatBrowser(request,env));return response(result.status,result.body);
      }
      if(request.method!=='POST'||url.search)return response(405,{error:'method_not_allowed'});
      if(request.headers.get('Origin')!==url.origin||!await chatBrowser(request,env))
        return response(403,{error:'browser_access_required'});
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_project'});}
      const result=await saveProject(env.DB,body,now);return response(result.status,result.body);
    }
    if(url.pathname==='/api/hud/workforce/artifacts'){
      if(request.method!=='GET')return response(405,{error:'method_not_allowed'});
      const result=await listArtifacts(env.DB,url.searchParams,now);return response(result.status,result.body);
    }
    // A saved output is a real private file, not a new inference, verdict, or
    // public share. Require the exact immutable digest in the request and
    // independently rehash its stored UTF-8 bytes before allowing retrieval.
    if(url.pathname.startsWith('/api/hud/workforce/artifact/')){
      if(request.method!=='GET')return response(405,{error:'method_not_allowed'});
      const match=/^\/api\/hud\/workforce\/artifact\/([a-z0-9][a-z0-9-]{0,149})\/([a-f0-9]{64})(\/docx|\/reviewed-docx)?$/.exec(url.pathname);
      if(!match||url.search)return response(400,{error:'invalid_artifact_reference'});
      const [,id,expected,docx]=match,result=await workforceDraft(env.DB,id);
      if(result.status!==200)return response(result.status,result.body);
      if(docx){const presentation=await reviewedBusinessDocument(env.DB,id,expected);if(docx==='/reviewed-docx'&&!presentation)return response(409,{error:'internal_review_not_confirmed'});const file=await artifactDocx(result.body,id,expected,presentation);return file instanceof Response?file:response(file.status,file.body);}
      const row=result.body;
      if(row?.id!==id||row.state!=='needs_review'||row.output_sha256!==expected||
         typeof row.output!=='string'||!row.output.trim()||row.output.length>30000)
        return response(409,{error:'saved_artifact_unavailable_or_changed'});
      const raw=new TextEncoder().encode(row.output);
      if(raw.byteLength>120000)return response(409,{error:'saved_artifact_too_large'});
      const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join('');
      if(actual!==expected)return response(409,{error:'saved_artifact_digest_mismatch'});
      return new Response(raw,{status:200,headers:{
        'Content-Type':'text/plain; charset=utf-8','Content-Disposition':'attachment; filename="rovor-'+id+'.txt"',
        'X-ROVOR-Output-SHA256':actual,'Cache-Control':'private, no-store','Vary':'Authorization, Cookie',
        'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",
        'Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer',
        'X-Robots-Tag':'noindex, nofollow, noarchive'
      }});
    }
    if (request.method === 'GET' && url.pathname.startsWith('/api/hud/workforce/draft/')) {
      const result=await workforceDraft(env.DB,url.pathname.slice('/api/hud/workforce/draft/'.length));
      return response(result.status,result.body);
    }
    if (request.method === 'POST' && url.pathname === '/api/hud/workforce/intake') {
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_intake'});}
      const result=await workforceIntake(env.DB,body,now);return response(result.status,result.body);
    }
    if (request.method === 'POST' && url.pathname === '/api/hud/workforce/control') {
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_control'});}
      if(!body||!['enabled','enabled,recurring_source_commit','continuous_until_stop,enabled,recurring_source_commit'].includes(Object.keys(body).sort().join(',')))
        return response(400,{error:'invalid_control'});
      if(Object.hasOwn(body,'recurring_source_commit')&&
         (body.enabled!==true||typeof body.recurring_source_commit!=='string'||!/^[a-f0-9]{40}$/.test(body.recurring_source_commit)))
        return response(400,{error:'invalid_control'});
      if(Object.hasOwn(body,'continuous_until_stop')&&body.continuous_until_stop!==true)return response(400,{error:'explicit_continuous_authorization_required'});
      const result=await workforceControl(env.DB,body.enabled,body.recurring_source_commit??null,now,body.continuous_until_stop===true);
      return response(result.status,result.body);
    }
    if (request.method === 'POST' && url.pathname === '/api/hud/workforce/review') {
      if(request.headers.get('Origin')!==url.origin)return response(403,{error:'origin_denied'});
      // Existing signed-in HUD browsers may decide exact review receipts.
      // Raw service/reader bearers and cross-origin requests remain excluded.
      if(!await chatBrowser(request,env))
        return response(403,{error:'browser_session_required'});
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_review'});}
      const result=await workforceReview(env.DB,body,now);
      if(result.status===200&&body.verdict==='passed'){
        try{
          const patch=await queueOwnerPassedHostedPatch(env,body.job_id,body.output_sha256,now);
          if(patch)result.body.patch_queue={status:patch.status,...patch.body};
        }catch{result.body.patch_queue={status:503,error:'patch_queue_unconfirmed'};}
      }
      return response(result.status,result.body);
    }
    if(request.method==='POST'&&url.pathname.startsWith('/api/hud/workforce/hosted/')){
      if(request.headers.has('Origin')||url.search)return response(403,{error:'private_writer_only'});
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_hosted_operation'});}
      const operation=url.pathname.split('/').at(-1);
      let result;
      // The auxiliary hosted worker poll negotiates the bounded two-lane
      // capability. No general request-body fields grant scheduling authority.
      if(operation==='policy')result=await policyResponse(env,now,body?.employee_parallel_limit===2?{employee_parallel_limit:2,...(body.parallel_direct_author_v1===true?{parallel_direct_author_v1:true}:{})}:{},fetcher);
      else if(operation==='claim')result=await claimHosted(env,body,now,fetcher);
      else if(operation==='authorize')result=await authorizeHosted(env,body,now,fetcher);
      else if(operation==='retry')result=await retryHosted(env,body,now);
      else if(operation==='result'){
        result=await finishHosted(env,body,now);
        // A terminal model failure also releases the queue without replaying
        // the failed job or treating the failure as a positive usage receipt.
        wakeBusinessAfterHostedFailure(env,result,body,defer);
        wakeGithubAfterHostedSourceReceipt(env,result,body,defer,fetcher);
        if(typeof defer==='function'&&result.status===200&&result.body?.accepted===true&&body.state==='complete'){
          // Tool result accepted durably: let the same authoritative queue
          // read the pinned source now, rather than waiting for another cron.
          // It rechecks STOP, active request, the exact receipt and capacity.
          if(body?.job_id==='gc-agent-code-tool-v1'){
            try{defer(continueNativeCodePilotAfterResult(env,now,fetcher).catch(()=>{}));}catch{}
          }else if(/^gc-native-terminal-[a-f0-9]{32}$/.test(body?.job_id||'')){
            try{defer(maintainNativeTerminal(env,now,fetcher).catch(()=>{}));}catch{}
          }else if(/^gc-native-src-[a-f0-9]{40}$/.test(body?.job_id||'')){
            try{defer(maintainDirectHudRequests(env,now,fetcher).catch(()=>{}));}catch{}
          }else if(!/^gc-native-python-[a-f0-9]{32}$/.test(body?.job_id||'')){
            continueBusinessAfterReceipt(env,defer);
          }
        }
      }
      else return response(404,{error:'not_found'});
      return response(result.status,result.body);
    }
    if (request.method === 'POST' && url.pathname === '/api/hud/workforce/tick') {
      // No URL/body-driven prompt, model, provider or replay.
      if(request.headers.get('Content-Length')!=='0'&&request.headers.get('Content-Length')!==null)
        return response(400,{error:'tick_body_denied'});
      const result=await workforceTick(env,now,fetcher);return response(result.status,result.body);
    }
    if (request.method === 'GET' && url.pathname === '/api/hud/gemini/models') return response(200, await cloudGeminiModels(env));
    if (request.method === 'GET' && url.pathname === '/api/hud/gemini/usage') return cloudGeminiUsage(env,now);
    if (request.method === 'POST' && url.pathname === '/api/hud/gemini/chat') {
      if (request.headers.get('Origin') !== url.origin) return response(403,{error:'origin_denied'});
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_gemini_chat'});}
      return cloudGeminiChat(body,env,now);
    }
    // Writer-only, durable GitHub evidence intake. Unlike browser ideas,
    // it requires the existing private writer credential, not a reader cookie.
    // No inference, auto-approval, GitHub write or canonical job dispatch.
    if(url.pathname==='/api/hud/discovery/status'){
      if(request.method!=='GET')return response(405,{error:'method_not_allowed'});
      const result=await discoveryStatus(env.DB,now);
      return response(result.status,result.body);
    }
    if(url.pathname==='/api/hud/discovery'){
      if(request.method!=='POST')return response(405,{error:'method_not_allowed'});
      if(!request.headers.get('Content-Type')?.startsWith('application/json'))
        return response(415,{error:'json_required'});
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_discovery'});}
      const result=await submitDiscovery(env.DB,body,now);
      return response(result.status,result.body);
    }
    // Private browser ideas are saved for later use; they never dispatch
    // models, write GitHub, schedule jobs or bypass the canonical feed.
    if(url.pathname==='/api/hud/ideas/archive'){
      if(request.method!=='POST')return response(405,{error:'method_not_allowed'});
      if(request.headers.get('Origin')!==url.origin||!await chatBrowser(request,env))return response(403,{error:'browser_access_required'});
      if(url.search)return response(400,{error:'invalid_idea'});
      if(!request.headers.get('Content-Type')?.startsWith('application/json'))return response(415,{error:'json_required'});
      let body;try{body=await boundedJSON(request);}catch{return response(400,{error:'invalid_idea'});}
      const result=await setIdeaArchive(env.DB,body,now);return response(result.status,result.body);
    }
    if (url.pathname === '/api/hud/ideas') {
      if(request.method === 'GET'){
        if(url.search){
          if(!['saved','archived'].includes(url.searchParams.get('view')))return response(400,{error:'invalid_idea'});
          if(!await chatBrowser(request,env))return response(403,{error:'browser_access_required'});
          const result=await listSavedIdeas(env.DB,url.searchParams);return response(result.status,result.body);
        }
        const result=await listIdeas(env.DB);
        return response(result.status,result.body);
      }
      if(request.method === 'POST'){
        if(request.headers.get('Origin')!==url.origin)return response(403,{error:'origin_denied'});
        if(!request.headers.get('Content-Type')?.startsWith('application/json'))
          return response(415,{error:'json_required'});
        let body;try{body=await boundedJSON(request);}
        catch{return response(400,{error:'invalid_idea'});}
        const result=await submitIdea(env.DB,body,now);
        return response(result.status,result.body);
      }
      return response(405,{error:'method_not_allowed'});
    }
    // Source excerpt is pinned to this reviewed Cloudflare deployment's exact
    // Git SHA. There are no browser-supplied Git paths or GitHub credentials.
    if(request.method==='GET'&&url.pathname==='/api/hud/github/source'){
      const result=await getRepoSource(env,request,url.searchParams.get('path'));
      return response(result.status,result.body);
    }
    if (request.method === 'GET' && url.pathname === '/api/chat/models')
      return response(200,{models:[...(env.AI?CHAT_MODELS:[]),...(groqCloudReady(env,now)?[GROQ_CLOUD_ROUTE]:[])]});
    if (request.method === 'GET' && url.pathname === '/api/chat/groq/status') {
      // Explicit read-only refresh, D1-throttled once per minute across clients.
      // It reads the pinned model catalogue only; never triggers paid inference.
      if(url.searchParams.get('refresh')==='1'){
        try{await probeGroqCatalogue(env,env.DB,now,fetcher);}
        catch{/* A diagnostic failure must not take down the private HUD. */}
      }
      return response(200,await cloudGroqStatus(env,env.DB,now));
    }
    if (request.method === 'POST' && url.pathname === '/api/chat') return chat(request, env, now, fetcher);
    if (url.pathname === '/api/hud/gemini/project-quota') {
      if (request.method !== 'GET') return response(405, {error: 'method_not_allowed'});
      // Reader auth has already been validated; NEVER expose secrets or proxy arbitrary URLs.
      return response(200, await cachedGeminiQuota(env, now));
    }
    if (request.method === 'GET' && ['/api/hud/status', '/api/hud/omniroute'].includes(url.pathname)) {
      const period = url.searchParams.get('period') || '24h';
      if (!PERIODS.has(period)) return response(400, {error: 'period_invalid'});
      const result = await latest(env.DB, period, now);
      if (url.pathname.endsWith('/status')) return response(200, result);
      // Existing HUD keeps its original timestamp and refuses stale live meters.
      return result.snapshot ? response(200, {...result.snapshot, transport: {connection: result.connection, received_at: result.received_at}})
        : response(503, {error: 'no_report_received'});
    }
    if (request.method === 'GET' && url.pathname === '/api/hud/provider-catalogs') {
      return response(200,await catalogBridgeStatus(env,now));
    }
    if (request.method === 'GET' && url.pathname === '/api/hud/history') {
      const rows = await env.DB.prepare('SELECT observed_at, received_at, body FROM hud_history WHERE minute >= ? ORDER BY minute DESC LIMIT 120')
        .bind(Math.floor((now - 86400000) / 60000)).all();
      return response(200, {source: 'cloud_hud_telemetry', snapshots: rows.results.map(r => ({received_at: new Date(r.received_at).toISOString(), snapshot: JSON.parse(r.body)}))});
    }
    if (request.method === 'POST' && url.pathname === '/mcp') {
      let rpc; try { rpc = await boundedJSON(request); } catch { return response(400, {error: 'invalid_json'}); }
      const reply = result => response(200, {jsonrpc: '2.0', id: rpc.id ?? null, result});
      if (rpc.method === 'server/discover') return reply({supportedVersions: ['2026-07-28'], capabilities: {tools: {}}});
      if (rpc.method === 'initialize') return reply({protocolVersion: '2025-03-26', capabilities: {tools: {}}, serverInfo: {name: 'rovor-hud', version: '1.0.0'}});
      if (rpc.method === 'notifications/initialized') return new Response(null, {status: 204});
      if (rpc.method === 'tools/list') return reply({tools: [{name: 'rovor_workforce_status', description: 'Read the current production VPS route admission and recorded zero-cost workforce output; never substitute historical local telemetry.', inputSchema: {type: 'object', properties: {period: {type: 'string', enum: [...PERIODS]}}, additionalProperties: false}}]});
      if (rpc.method === 'tools/call' && rpc.params?.name === 'rovor_workforce_status') {
        const args = rpc.params.arguments || {}, period = args.period || '24h';
        if (!PERIODS.has(period) || Object.keys(args).some(k => k !== 'period')) return reply({isError: true, content: [{type: 'text', text: 'Invalid period'}]});
        return reply({content: [{type: 'text', text: JSON.stringify(productionMcpStatus(await aggregateHostedStatus(env,now),period,now))}]});
      }
      return response(200, {jsonrpc: '2.0', id: rpc.id ?? null, error: {code: -32601, message: 'Method not found'}});
    }
    if (request.method === 'GET' && env.ASSETS && !url.pathname.startsWith('/api/') && url.pathname !== '/mcp') {
      // Cloudflare Assets canonicalizes *.html to extensionless URLs and may
      // return a 307 redirect even after Worker reader authentication. Fetch
      // the canonical static asset internally, then serve its bytes at the
      // owner-private deep link with the strict review-page CSP below.
      const assetRequest=url.pathname==='/workforce-review.html'
        ?new Request(new URL('/workforce-review',url.origin),request)
        :url.pathname==='/index.html'?new Request(new URL('/',url.origin),request):request;
      const asset = await env.ASSETS.fetch(assetRequest);
      if ((asset.headers.get('Content-Type') || '').includes('text/html')) {
        const html = await asset.text();
        if (!html.includes('</body>')) return response(503, {error: 'hud_asset_invalid'});
        // A separate owner-only D1 review page is deliberately NOT injected with
        // the full HUD chat bootstrap. Both HTML and its companion JS still
        // pass this exact same private reader-cookie authentication above.
        if(url.pathname==='/workforce-review.html'){
          if(asset.status!==200)return response(404,{error:'not_found'});
          return new Response(html,{status:200,headers:{
            'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
            'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
            'X-Frame-Options':'DENY',
            'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
          }});
        }
        let shell=html;
        if(url.hostname==='rovor-hud-telemetry.rovordigital.workers.dev'){
          try{shell=privateWorkspaceShell(html);}catch{return response(503,{error:'private_shell_unavailable'});}
        }
        const start=/^[a-f0-9]{40}$/.test(env.ROVOR_HUD_RELEASE_SHA||'')?CLOUD_START.replace('src="/operator-workspace-start.mjs"','src="/operator-workspace-start.mjs" data-rovor-release="'+env.ROVOR_HUD_RELEASE_SHA+'"'):CLOUD_START;
        return new Response(shell.replace('</body>', start + '</body>'), {status: asset.status,
          headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer'}});
      }
      return privateAsset(asset);
    }
    return response(404, {error: 'not_found'});
  } catch { return response(503, {error: 'telemetry_store_unavailable'}); }
}

// Native discovery can miss an entire existing cron interval when the
// next scheduled wake is milliseconds before the previous completed lease's
// five-minute deadline. Keep the first exact call; only a confirmed narrow
// boundary gets one same-wake recheck. No clock advance or new scheduler.
export async function recheckEarlyScheduledDiscovery(env,scheduledAt,result,{
  clock=Date.now,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),discover=nativeDiscoveryTick
}={}){
  if(result?.state!=='interval_not_due'||!Number.isSafeInteger(scheduledAt)||scheduledAt<=0||!env?.DB)return result;
  let prior;
  try{prior=await env.DB.prepare('SELECT started_at,finished_at FROM hud_native_discovery_clock WHERE id=1').first();}catch{return result;}
  const started=prior?.started_at,finished=prior?.finished_at;
  if(!Number.isSafeInteger(started)||started<=0||!Number.isSafeInteger(finished)||finished<started||finished>scheduledAt)return result;
  const due=started+300000,early=due-scheduledAt;
  if(!Number.isSafeInteger(due)||early<1||early>250)return result;
  let now=clock();
  if(!Number.isSafeInteger(now)||now<scheduledAt||now>due+2000)return result;
  if(now<due){await wait(due-now);now=clock();}
  if(!Number.isSafeInteger(now)||now<due||now>due+2000)return result;
  // This is another attempt at the existing atomic discovery lease, not a
  // replay of a read or assignment. All native STOP, standing, contact,
  // capacity, cooldown and receipt fences are independently rechecked.
  return discover(env,now);
}
export default {
  fetch(request, env, ctx) { return handle(request, env, Date.now(), fetch, undefined, typeof ctx?.waitUntil==='function'?promise=>ctx.waitUntil(promise):null); },
  // Reuse the EXISTING Cloudflare 5-minute cron. Workforce STOP starts
  // disabled in D1, and only fresh independently verified Gemini replies
  // can admit one owner-approved job. No GitHub-to-private-Site HTTP needed.
  async scheduled(event, env) {
    if(!env.DB)return;
    // Existing five-minute Cloudflare cron: independent branches cannot
    // starve the GitHub draft-PR worker when Gemini or catalog checks stall.
    // Discovery still precedes the associated inference; STOP gates remain
    // inside each unchanged operator-approved task executor.
    return runCloudScheduledLanes({
      maintain:async()=>{
        const now=Date.now();try{await expireChat(env.DB,now);}catch{console.warn('scheduled_chat_expiry_unconfirmed');}
        if(await bootstrapMode(env.DB)){
          for(const [stage,run] of [['hosted_chat_expiry',expireHostedChat],['hosted_chat_transitions',pruneHostedChatTransitions],['hosted_chat_usage',pruneHostedChatUsage]])try{await run(env.DB,now);}catch{console.warn('scheduled_maintenance_unconfirmed:'+stage);}
          try{await maintainHostedActions(env.DB,Date.now(),(action,session,at)=>dispatchHostedDecision(env,action,session,at));}catch{console.warn('scheduled_hosted_action_unconfirmed');}
          await maintainBusinessLanes(env,Date.now(),Date.now);
        }
        try{await env.DB.prepare('DELETE FROM hud_owner_device_activation WHERE expires_at<=?').bind(now).run();}catch{}
      },
      discover:()=>nativeDiscoveryTick(env,Date.now()).then(result=>recheckEarlyScheduledDiscovery(env,event?.scheduledTime,result)),
      workforce:startedAt=>workforceTick(env,startedAt),
      record:(startedAt,finishedAt,result)=>
        Number.isSafeInteger(event?.scheduledTime)&&event.scheduledTime>0?
          recordNativeTick(env.DB,event.scheduledTime,startedAt,finishedAt,result):undefined,
      terminal:async()=>{
        // Retain requested native dispatch priority; reconcile the actual run
        // before attempting its single bounded private archive in this wake.
        for(const [stage,run] of [['native_dispatch',maintainNativeTerminal],['run_reconcile',maintainPublicTerminalTasks],['private_archive',archiveTerminalArtifact]])try{await run(env,Date.now());}catch{console.warn('terminal_maintenance_unconfirmed:'+stage);}
      },
      refreshCatalogs:async()=>{
        const gate=await env.DB.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').first();
        if(gate?.enabled===1)await Promise.allSettled([Promise.resolve(refreshCatalogBridge(env,Date.now())).finally(()=>refreshOpenRouterAccountQuota(env,Date.now())),scheduledHostedUsage(env.DB,Date.now()),scheduledWebsiteInspection(env,Date.now()).then(()=>scheduledWebsiteLinkMaintenance(env,Date.now())),scheduledSearchDiscoveryAudit(env,Date.now())]);
      },
      patch:()=>githubPatchTick(env,Date.now()),
      artwork:()=>observeArtworkTick(env,Date.now())
    });
  }
};
