#!/usr/bin/env node
// Build a self-contained private Site without forking the original HUD source.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
export function bundleSitesWorker(core, adapter, html, quotaJS = '') {
  // Allow the Cloudflare worker to have a scheduled D1 cleanup handler without
  // leaking that worker-specific export into the legacy self-contained Site.
  // Exactly one default export is required; duplicated or unexpected shapes fail.
  const exportPositions = [...core.matchAll(/\nexport default \{/g)];
  const coreEnd = exportPositions.length === 1 ? core.slice(exportPositions[0].index) : '';
  if (!coreEnd.includes('fetch(request, env, ctx) { return handle(request, env, Date.now(), fetch, undefined, typeof ctx?.waitUntil===\'function\'?promise=>ctx.waitUntil(promise):null); }') ||
      !coreEnd.trimEnd().endsWith('};')) throw Error('Unexpected source module shape');
  const adapterImport = "import {handle} from './worker.mjs';";
  if (adapter.split(adapterImport).length !== 2) throw Error('Unexpected source module shape');
  if (!html.includes('window.ROVOR_START_OMNIROUTE') || !html.includes('</body>')) throw Error('Original HUD live adapter missing');
  const plain = code => code.replace(/^export (?=(?:(?:async )?function|(?:const|let|class))\b)/gm, '');
  // Legacy Site must not discover or schedule production service work.
  const serviceCoverageImport="import {serviceCoverageLabels} from './service-coverage-opportunities.mjs';";
  if(core.split(serviceCoverageImport).length!==2)throw Error('Unexpected service coverage import');
  core=core.replace(serviceCoverageImport,'const serviceCoverageLabels=Object.freeze([]);\n');
  // The legacy Site never participates in owner console ticket issuance or exchange.
  const canonicalAssignmentImport="import {listOwnerCanonicalAssignments,queueOwnerCanonicalAssignment} from './owner-canonical-assignment.mjs';";
  if(core.split(canonicalAssignmentImport).length!==2)throw Error('Unexpected native canonical assignment import');
  const canonicalAssignmentUnavailable="const listOwnerCanonicalAssignments=()=>({status:404,body:{error:'native_only'}}),queueOwnerCanonicalAssignment=listOwnerCanonicalAssignments;\n";
  const consoleImport="import {usageScreen,hostedUsageSnapshot,requestCounts,scheduledHostedUsage,launch as launchConsole,channel as consoleChannel,authenticateConsoleWorker} from './omniroute-access.mjs';";
  if(core.split(consoleImport).length!==2)throw Error('Unexpected private console import');
  const noConsole="const usageScreen=()=>new Response(null,{status:404}),hostedUsageSnapshot=()=>null,requestCounts=usageScreen,scheduledHostedUsage=()=>null,launchConsole=usageScreen,consoleChannel=usageScreen,authenticateConsoleWorker=()=>false;\n";
  const monitorImport = "import {readGoogleGeminiQuota} from './gemini-cloud-monitoring.mjs';";
  const catalogBridgeImport = "import {catalogBridgeStatus,refreshCatalogBridge,refreshOpenRouterAccountQuota} from './cloud-provider-catalog-bridge.mjs';";
  if(core.split(catalogBridgeImport).length!==2)throw Error('Unexpected cloud catalog bridge import');
  // The old Site has a distinct D1 and never gets Cloudflare-only catalog tables.
  const cloudCatalogUnavailable = "const catalogBridgeStatus=()=>({source:'cloudflare_only',provider_count:0,providers:[]}),refreshCatalogBridge=()=>({state:'cloudflare_only'}),refreshOpenRouterAccountQuota=()=>({state:'cloudflare_only'});\n";
  const cloudGeminiImport = "import {cloudGeminiModels,cloudGeminiChat,cloudGeminiUsage} from './cloud-gemini-chat.mjs';";
  const workforceImport = "import {intake as workforceIntake,control as workforceControl,status as workforceStatus,\n  draft as workforceDraft,review as workforceReview,tick as workforceTick,recordNativeTick,cancelQueuedWorkforce,queueNaturalWork,typedWorkRequestStatus,typedWorkRequestId,validOwnerAssignmentProject,queueInitialBusinessProject}\n  from './approved-workforce.mjs';";
  if(core.split(workforceImport).length!==2)throw Error('Unexpected Cloudflare workforce import');
  // The original legacy Site is a separate private D1 and has no Cloudflare
  // workforce tables. Fail its new routes CLOSED rather than bundling a
  // second execution/review ledger into the old Site by accident.
  const workforceUnavailable = [
    'const __cloudflareOnlyWorkforce=()=>({status:404,body:{error:"cloudflare_workforce_not_on_site"}});',
    'const workforceIntake=__cloudflareOnlyWorkforce, workforceControl=__cloudflareOnlyWorkforce;',
    'const workforceStatus=__cloudflareOnlyWorkforce, workforceDraft=__cloudflareOnlyWorkforce;',
    'const workforceReview=__cloudflareOnlyWorkforce, workforceTick=__cloudflareOnlyWorkforce, cancelQueuedWorkforce=__cloudflareOnlyWorkforce, queueNaturalWork=__cloudflareOnlyWorkforce, typedWorkRequestStatus=__cloudflareOnlyWorkforce,typedWorkRequestId=async()=>{throw Error("cloudflare_only")},validOwnerAssignmentProject=()=>false,queueInitialBusinessProject=__cloudflareOnlyWorkforce;'
  ].join('\n')+'\n';
  const bootstrapImport="import {prepareBootstrap,activateBootstrap,bootstrapMode,recordHostedContact} from './hosted-bootstrap.mjs';";
  if(core.split(bootstrapImport).length!==2)throw Error('Unexpected bootstrap import');
  const bootstrapUnavailable='const prepareBootstrap=__cloudflareOnlyWorkforce,activateBootstrap=__cloudflareOnlyWorkforce,bootstrapMode=()=>false,recordHostedContact=()=>false;\n';
  const cfBootstrapImport="import {prepareCloudflareBootstrap,activateCloudflareBootstrap} from './hosted-cloudflare-bootstrap.mjs';";
  if(core.split(cfBootstrapImport).length!==2)throw Error('Unexpected Cloudflare account bootstrap import');
  const cfBootstrapUnavailable='const prepareCloudflareBootstrap=__cloudflareOnlyWorkforce,activateCloudflareBootstrap=__cloudflareOnlyWorkforce;\n';
  const searchImport="import {findWorkspace} from './workspace-search.mjs';";
  if(core.split(searchImport).length!==2)throw Error('Unexpected workspace search import');
  const searchUnavailable='const findWorkspace=__cloudflareOnlyWorkforce;\n';
  const conceptImport="import {conceptIndex,generateConcept,conceptFile} from './concept-image.mjs';";
  const artworkImport="import {observeArtworkTick,artworkIndex,queueManualArtwork,manualArtworkStatus,continueManualArtwork} from './artwork-lane.mjs';";
  if(core.split(artworkImport).length!==2)throw Error('Unexpected artwork import');
  const artworkUnavailable='const observeArtworkTick=()=>({state:"cloudflare_only"}),artworkIndex=__cloudflareOnlyWorkforce,queueManualArtwork=__cloudflareOnlyWorkforce,manualArtworkStatus=__cloudflareOnlyWorkforce,continueManualArtwork=()=>{};\n';

  if(core.split(conceptImport).length!==2)throw Error('Unexpected concept image import');
  const conceptUnavailable='const conceptIndex=__cloudflareOnlyWorkforce,generateConcept=__cloudflareOnlyWorkforce,conceptFile=__cloudflareOnlyWorkforce;\n';
  const projectImport="import {readProjects,saveProject,changeProjectAssignment,changeProjectKnowledge,projectHandoff,projectReportQuery,readProjectRevision,ensureRovorProjectFromVerifiedWork,ensureClientOperationsFromVerifiedWork,creativeWorksheetFile} from './project-library.mjs';";
  if(core.split(projectImport).length!==2)throw Error('Unexpected project library import');
  const projectPacketImport="import {projectDeliveryPacket} from './project-delivery-packet.mjs';";
  if(core.split(projectPacketImport).length!==2)throw Error('Unexpected project packet import');
  const quoteTemplateImport="import {clientQuoteTemplateFile,CLIENT_QUOTE_PROJECT} from './client-quote-workbook.mjs';";
  if(core.split(quoteTemplateImport).length!==2)throw Error('Unexpected private client quote template import');
  const mediaWorkbookImport="import {clientMediaWorkbookFile} from './client-media-workbook.mjs';";
  if(core.split(mediaWorkbookImport).length!==2)throw Error('Unexpected private client media workbook import');
  const mediaWorkbookUnavailable='const clientMediaWorkbookFile=async()=>null;\n';
  const quoteTemplateUnavailable='const clientQuoteTemplateFile=async()=>null,CLIENT_QUOTE_PROJECT="1cefd927-4346-4b7e-8fe0-0c84b77a51a1";\n';
  const projectPacketUnavailable='const projectDeliveryPacket=__cloudflareOnlyWorkforce;\n';
  const projectUnavailable='const readProjects=__cloudflareOnlyWorkforce,saveProject=__cloudflareOnlyWorkforce,changeProjectAssignment=__cloudflareOnlyWorkforce,changeProjectKnowledge=__cloudflareOnlyWorkforce,projectHandoff=__cloudflareOnlyWorkforce,projectReportQuery=__cloudflareOnlyWorkforce,readProjectRevision=__cloudflareOnlyWorkforce,ensureRovorProjectFromVerifiedWork=__cloudflareOnlyWorkforce,ensureClientOperationsFromVerifiedWork=__cloudflareOnlyWorkforce,creativeWorksheetFile=__cloudflareOnlyWorkforce;\n';
  const nativeAppImport="import {saveNativeAppDescriptor,readNativeAppIndex,nativeAppDescriptorFile} from './native-app-preview.mjs';";
  if(core.split(nativeAppImport).length!==2)throw Error('Unexpected private app preview import');
  const nativeAppUnavailable='const saveNativeAppDescriptor=__cloudflareOnlyWorkforce,readNativeAppIndex=__cloudflareOnlyWorkforce,nativeAppDescriptorFile=async()=>null;\n';
  const documentsImport="import {ownerDocumentIndex,saveOwnerDocument,removeOwnerDocument,ownerDocumentFile,readProjectDocuments,changeProjectDocument} from './owner-documents.mjs';";
  if(core.split(documentsImport).length!==2)throw Error('Unexpected owner documents import');
  const documentsUnavailable='const ownerDocumentIndex=__cloudflareOnlyWorkforce,saveOwnerDocument=__cloudflareOnlyWorkforce,removeOwnerDocument=__cloudflareOnlyWorkforce,ownerDocumentFile=__cloudflareOnlyWorkforce,readProjectDocuments=__cloudflareOnlyWorkforce,changeProjectDocument=__cloudflareOnlyWorkforce;\n';
  const artifactImport="import {listArtifacts} from './artifact-library.mjs';";
  if(core.split(artifactImport).length!==2)throw Error('Unexpected artifact library import');
  const artifactUnavailable='const listArtifacts=__cloudflareOnlyWorkforce;\n';
  const businessAutonomyImport="import {requestBusinessWork,maintainBusinessLanes} from './business-autonomy.mjs';";
  if(core.split(businessAutonomyImport).length!==2)throw Error('Unexpected business autonomy import');
  const businessAutonomyUnavailable='const requestBusinessWork=__cloudflareOnlyWorkforce,maintainBusinessLanes=__cloudflareOnlyWorkforce;\n';
  const businessNextImport="import {queueNextBusinessProject} from './business-next.mjs';";
  if(core.split(businessNextImport).length!==2)throw Error('Unexpected business followup import');
  const businessNextUnavailable='const queueNextBusinessProject=__cloudflareOnlyWorkforce;\n';
  const businessQualityImport="import {advanceBusinessQuality} from './business-quality.mjs';";
  if(core.split(businessQualityImport).length!==2)throw Error('Unexpected business review import');
  const businessQualityUnavailable='const advanceBusinessQuality=__cloudflareOnlyWorkforce;\n';
  const businessResearchImport="import {queueBusinessResearchNext} from './business-research-next.mjs';";
  if(core.split(businessResearchImport).length!==2)throw Error('Unexpected business research import');
  const businessResearchUnavailable='const queueBusinessResearchNext=__cloudflareOnlyWorkforce;\n';
  const websiteRepairImport="import {queueWebsiteCopyRepair} from './website-copy-repair.mjs';";
  if(core.split(websiteRepairImport).length!==2)throw Error('Unexpected website repair import');
  const websiteRepairUnavailable='const queueWebsiteCopyRepair=__cloudflareOnlyWorkforce;\n';
  const websitePreviewImport="import {projectWebsitePreview} from './project-website-preview.mjs';";
  if(core.split(websitePreviewImport).length!==2)throw Error('Unexpected website preview import');
  const motionEditionImport="import {motionEditionFile} from './project-portfolio-preview.mjs';";
  if(core.split(motionEditionImport).length!==2)throw Error('Unexpected motion edition import');
  const serviceCatalogImport="import {serviceCatalogFile} from './project-service-catalog.mjs';";
  if(core.split(serviceCatalogImport).length!==2)throw Error('Unexpected service catalog import');
  const websitePreviewUnavailable='const projectWebsitePreview=__cloudflareOnlyWorkforce,motionEditionFile=__cloudflareOnlyWorkforce,serviceCatalogFile=async()=>null;\n';
  const terminalPreviewImport="import {terminalPreviewFile,terminalPackageFile} from './terminal-preview.mjs';";
  if(core.split(terminalPreviewImport).length!==2)throw Error('Unexpected terminal preview import');
  const terminalPreviewUnavailable='const terminalPreviewFile=__cloudflareOnlyWorkforce,terminalPackageFile=__cloudflareOnlyWorkforce;\n';
  const nativeMediaImport="import {MEDIA_FORMAT,MEDIA_IMAGE,MEDIA_MAX_BODY,GRAPHICS_FORMAT,GRAPHICS_IMAGE,GRAPHICS_MAX_BODY,nativeMediaDemand,claimNativeMedia,finishNativeMedia,nativeGraphicsDemand,claimNativeGraphics,finishNativeGraphics,nativeMediaFile,saveGraphicsRevision} from './native-media.mjs';";
  if(core.split(nativeMediaImport).length!==2)throw Error('Unexpected native media import');
  const nativeMediaUnavailable="const MEDIA_FORMAT='rovor.media_mux.v1',MEDIA_IMAGE='',MEDIA_MAX_BODY=2200000,GRAPHICS_FORMAT='rovor.graphics_motion.v1',GRAPHICS_IMAGE='',GRAPHICS_MAX_BODY=2600000,nativeGraphicsDemand=async()=>false,claimNativeGraphics=__cloudflareOnlyWorkforce,finishNativeGraphics=__cloudflareOnlyWorkforce,nativeMediaDemand=async()=>false,claimNativeMedia=__cloudflareOnlyWorkforce,finishNativeMedia=__cloudflareOnlyWorkforce,nativeMediaFile=async()=>null,saveGraphicsRevision=__cloudflareOnlyWorkforce;\n";
  const originalAudioImport="import {originalAudioFile} from './original-audio.mjs';";
  if(core.split(originalAudioImport).length!==2)throw Error('Unexpected original audio import');
  const originalAudioUnavailable='const originalAudioFile=async()=>null;\n';
  const backgroundMusicImport="import {queueBackgroundMusic,readBackgroundMusic,backgroundMusicFile} from './background-music.mjs';";
  if(core.split(backgroundMusicImport).length!==2)throw Error('Unexpected background music import');
  const backgroundMusicUnavailable='const queueBackgroundMusic=__cloudflareOnlyWorkforce,readBackgroundMusic=__cloudflareOnlyWorkforce,backgroundMusicFile=async()=>null;\n';
  const commercialImport="import {COMMERCIAL_RECIPE,recordCommercialCapability,queueCommercial,readCommercial} from './native-commercial.mjs';";
  if(core.split(commercialImport).length!==2)throw Error('Unexpected commercial import');
  const commercialUnavailable="const COMMERCIAL_RECIPE='rovor-connected-digital-commercial-v1',recordCommercialCapability=async()=>false,queueCommercial=__cloudflareOnlyWorkforce,readCommercial=__cloudflareOnlyWorkforce;\n";
  const nativeVoiceImport="import {VOICE_FORMAT,VOICE_MAX_BODY,readNativeVoice,queueNativeVoice,nativeVoiceDemand,claimNativeVoice,finishNativeVoice,nativeVoiceFile} from './native-voice.mjs';";
  if(core.split(nativeVoiceImport).length!==2)throw Error('Unexpected native voice import');
  const nativeVoiceUnavailable='const VOICE_FORMAT="rovor.voice.v1",VOICE_MAX_BODY=32768,readNativeVoice=__cloudflareOnlyWorkforce,queueNativeVoice=__cloudflareOnlyWorkforce,nativeVoiceDemand=async()=>false,claimNativeVoice=__cloudflareOnlyWorkforce,finishNativeVoice=__cloudflareOnlyWorkforce,nativeVoiceFile=async()=>null;\n';
  const terminalArchiveImport="import {archiveTerminalArtifact,terminalArchiveFile,deferCompletedBlenderArchive} from './terminal-archive.mjs';";
  if(core.split(terminalArchiveImport).length!==2)throw Error('Unexpected terminal archive import');
  const terminalArchiveUnavailable='const archiveTerminalArtifact=__cloudflareOnlyWorkforce,terminalArchiveFile=__cloudflareOnlyWorkforce,deferCompletedBlenderArchive=()=>false;\n';
  // The employee gateway is Cloudflare-only; the legacy Sites bundle must not proxy it.
  const employeeGatewayImport="import {EMPLOYEE_GATEWAY,employeeGateway} from './employee-portal-gateway.mjs';";
  if(core.split(employeeGatewayImport).length!==2)throw Error('Unexpected employee gateway import');
  const hostedPublicReferenceImport="import {withHostedPublicBusinessReference} from './hosted-chat-public-reference.mjs';";
  if(core.split(hostedPublicReferenceImport).length!==2)throw Error('Unexpected hosted public reference import');
  const modelMemoryImport="import {readProjectModelMemory,changeProjectModelMemory} from './project-model-memory.mjs';";
  if(core.split(modelMemoryImport).length!==2)throw Error('Unexpected private model memory import');
  const employeeGatewayUnavailable="const EMPLOYEE_GATEWAY='/_rovor-employee-v1/',employeeGateway=async()=>new Response(null,{status:404}),withHostedPublicBusinessReference=async(_env,_request,result)=>result,readProjectModelMemory=(...args)=>__cloudflareOnlyWorkforce(...args),changeProjectModelMemory=(...args)=>__cloudflareOnlyWorkforce(...args);\n";
  const recoveredTemplateImport="import {recoveredTemplateFile} from './recovered-templates.mjs';";
  if(core.split(recoveredTemplateImport).length!==2)throw Error('Unexpected recovered template import');
  const failedArtifactRecoveryImport="import {failedArtifactRecoveryFile} from './failed-artifact-recovery.mjs';";
  if(core.split(failedArtifactRecoveryImport).length!==2)throw Error('Unexpected failed artifact recovery import');
  const nativePythonImport="import {queueNativePython,readNativePython,claimNativePython,finishNativePython,pythonDemand,nativePythonFile} from './native-python.mjs';";
  if(core.split(nativePythonImport).length!==2)throw Error('Unexpected native Python import');
  const hostedArtifactImport="import {queueHostedArtifactDecision} from './hosted-artifact-decision.mjs';";
  if(core.split(hostedArtifactImport).length!==2)throw Error('Unexpected hosted artifact decision import');
  const nativePythonUnavailable='const queueHostedArtifactDecision=async()=>null,queueNativePython=__cloudflareOnlyWorkforce,readNativePython=__cloudflareOnlyWorkforce,claimNativePython=__cloudflareOnlyWorkforce,finishNativePython=__cloudflareOnlyWorkforce,pythonDemand=()=>false,nativePythonFile=()=>null,recoveredTemplateFile=()=>null,failedArtifactRecoveryFile=()=>null;\n';
  const nativeTerminalImport="import {queueNativeTerminal,readNativeTerminal,listNativeTerminal,maintainNativeTerminal} from './native-terminal.mjs';";
  if(core.split(nativeTerminalImport).length!==2)throw Error('Unexpected native terminal import');
  const nativeTerminalUnavailable='const queueNativeTerminal=__cloudflareOnlyWorkforce,readNativeTerminal=__cloudflareOnlyWorkforce,listNativeTerminal=()=>[],maintainNativeTerminal=__cloudflareOnlyWorkforce;\n';
  const terminalImport="import {startPublicTerminalTask,readPublicTerminalTask,listPublicTerminalTasks,maintainPublicTerminalTasks} from './public-terminal.mjs';";
  if(core.split(terminalImport).length!==2)throw Error('Unexpected terminal import');
  const terminalUnavailable='const startPublicTerminalTask=__cloudflareOnlyWorkforce,readPublicTerminalTask=__cloudflareOnlyWorkforce,listPublicTerminalTasks=__cloudflareOnlyWorkforce,maintainPublicTerminalTasks=__cloudflareOnlyWorkforce;\n';
  const docxImport="import {artifactDocx} from './artifact-docx.mjs';";
  if(core.split(docxImport).length!==2)throw Error('Unexpected DOCX export import');
  const reviewedBusinessImport="import {reviewedBusinessDocument,maintainSupervisorReviews,quarantineExpiredCatalogCorrection,quarantineExpiredPublicSource} from './supervisor.mjs';";
  if(core.split(reviewedBusinessImport).length!==2)throw Error('Unexpected reviewed business document import');
  const docxUnavailable='const artifactDocx=__cloudflareOnlyWorkforce,reviewedBusinessDocument=async()=>null,maintainSupervisorReviews=__cloudflareOnlyWorkforce,quarantineExpiredCatalogCorrection=async()=>false,quarantineExpiredPublicSource=async()=>false;\n';
  const runtimeImport="import {recordHostedRuntime,readWorkerContinuity} from './hosted-runtime-evidence.mjs';";
  if(core.split(runtimeImport).length!==2)throw Error('Unexpected hosted runtime import');
  const runtimeUnavailable='const recordHostedRuntime=()=>false,readWorkerContinuity=__cloudflareOnlyWorkforce;\n';
  const bazaarBootstrapImport="import {prepareBazaarBootstrap,activateBazaarBootstrap,revokeBazaarBootstrap} from './hosted-bazaarlink-bootstrap.mjs';";
  if(core.split(bazaarBootstrapImport).length!==2)throw Error('Unexpected BazaarLink bootstrap import');
  const bazaarBootstrapUnavailable='const prepareBazaarBootstrap=__cloudflareOnlyWorkforce,activateBazaarBootstrap=__cloudflareOnlyWorkforce,revokeBazaarBootstrap=__cloudflareOnlyWorkforce;\n';
  const requestyBootstrapImport="import {prepareRequesty,activateRequesty,revokeRequesty} from './hosted-requesty-free.mjs';";
  if(core.split(requestyBootstrapImport).length!==2)throw Error('Unexpected Requesty bootstrap import');
  const requestyBootstrapUnavailable='const prepareRequesty=__cloudflareOnlyWorkforce,activateRequesty=__cloudflareOnlyWorkforce,revokeRequesty=__cloudflareOnlyWorkforce;\n';
  const kiloBootstrapImport="import {prepareKilo,activateKilo,revokeKilo} from './hosted-kilo-free.mjs';";
  if(core.split(kiloBootstrapImport).length!==2)throw Error('Unexpected Kilo bootstrap import');
  const kiloBootstrapUnavailable='const prepareKilo=__cloudflareOnlyWorkforce,activateKilo=__cloudflareOnlyWorkforce,revokeKilo=__cloudflareOnlyWorkforce;\n';
  const hostedWorkerImport = "import {policyResponse,claimHosted,authorizeHosted,retryHosted,finishHosted,closeHostedUncertain,verifiedHostedChatRoutes,hostedRouteAdmissionSummary,readHostedProviderPause,changeHostedProviderPause} from './hosted-workforce.mjs';";
  if(core.split(hostedWorkerImport).length!==2)throw Error('Unexpected hosted workforce import');
  const hostedWorkerUnavailable = 'const policyResponse=__cloudflareOnlyWorkforce,claimHosted=__cloudflareOnlyWorkforce,authorizeHosted=__cloudflareOnlyWorkforce,retryHosted=__cloudflareOnlyWorkforce,finishHosted=__cloudflareOnlyWorkforce,closeHostedUncertain=__cloudflareOnlyWorkforce,verifiedHostedChatRoutes=()=>[],hostedRouteAdmissionSummary=__cloudflareOnlyWorkforce,readHostedProviderPause=__cloudflareOnlyWorkforce,changeHostedProviderPause=__cloudflareOnlyWorkforce;\n';
  const hostedActionImport="import {maintainHostedActions,hostedActionHealth} from './hosted-chat-actions.mjs';";
  if(core.split(hostedActionImport).length!==2)throw Error('Unexpected hosted action import');
  core=core.replace(hostedActionImport,'const maintainHostedActions=__cloudflareOnlyWorkforce,hostedActionHealth=async()=>null;\n');
  const visionImport="import {VISION_BODY_MAX} from './hosted-chat-vision.mjs';";
  if(core.split(visionImport).length!==2)throw Error('Unexpected hosted vision import');
  // This historical self-contained Site cannot submit hosted private images.
  // Its existing 32 KiB intake limit is retained.
  core=core.replace(visionImport,'const VISION_BODY_MAX=32768;\n');
  const directVisionImport="import {hostedVisionLease,directHostedVision,directVisionClaim} from './hosted-direct-vision.mjs';";
  if(core.split(directVisionImport).length!==2)throw Error('Unexpected direct hosted vision import');
  // The legacy Site owns no production vision binding or provider key.
  core=core.replace(directVisionImport,'const hostedVisionLease=async()=>false,directHostedVision=__cloudflareOnlyWorkforce,directVisionClaim=result=>result;\n');
  const hostedChatImport="import {hostedChatCatalog,readyHostedChat,publishHostedChat,enqueueHostedChat,claimHostedChat,authorizeHostedChat,finishHostedChat,statusHostedChat,acknowledgeHostedReply,cancelHostedChat,expireHostedChat,recordHostedChatTransition,hostedChatIntakeStage,pruneHostedChatTransitions,pruneHostedChatUsage} from './hosted-chat-relay.mjs';";
  if(core.split(hostedChatImport).length!==2)throw Error('Unexpected hosted chat import');
  const hostedChatUnavailable='const hostedChatCatalog=__cloudflareOnlyWorkforce,readyHostedChat=__cloudflareOnlyWorkforce,publishHostedChat=__cloudflareOnlyWorkforce,enqueueHostedChat=__cloudflareOnlyWorkforce,claimHostedChat=__cloudflareOnlyWorkforce,authorizeHostedChat=__cloudflareOnlyWorkforce,finishHostedChat=__cloudflareOnlyWorkforce,statusHostedChat=__cloudflareOnlyWorkforce,acknowledgeHostedReply=__cloudflareOnlyWorkforce,cancelHostedChat=__cloudflareOnlyWorkforce,expireHostedChat=()=>{},recordHostedChatTransition=()=>{},hostedChatIntakeStage=()=>\'submit_unconfirmed\',pruneHostedChatTransitions=()=>{},pruneHostedChatUsage=()=>{};\n';
  const groqImport = "import {GROQ_CLOUD_ROUTE,groqCloudReady,cloudGroqChat,cloudGroqStatus} from './groq-cloud-chat.mjs';";
  const groqProbeImport = "import {probeGroqCatalogue} from './groq-quota-monitor.mjs';";
  const groqCatalogImport = "import {groqCatalogEvidence,recordGroqCompletionQuota,groqCompletionQuotaEvidence} from './groq-quota-monitor.mjs';";
  const ideaImport = "import {submitIdea,listIdeas,listSavedIdeas,setIdeaArchive} from './idea-inbox.mjs';";
  const discoveryImport = "import {submitDiscovery,discoveryStatus} from './discovery-inbox.mjs';";
  const sourceImport = "import {getRepoSource} from './repo-source.mjs';";
  const nativeDiscoveryImport = "import {nativeDiscoveryTick,nativeDiscoveryStatus} from './native-github-discovery.mjs';";
  const scheduledLanesImport = "import {runCloudScheduledLanes,runGithubPatchLane} from './scheduled-lanes.mjs';";
  if(core.split(scheduledLanesImport).length!==2)throw Error('Unexpected native cloud cron import');
  const repoCatchupImport = "import {repoCatchupStatus,refreshRepoCatchup} from './repo-catchup.mjs';";
  if(core.split(repoCatchupImport).length!==2)throw Error('Unexpected repo catch-up import');
  const repoCatchupUnavailable = "const repoCatchupStatus=()=>({source:'cloudflare_only',state:'unavailable'}),refreshRepoCatchup=()=>({status:404,body:{error:'cloudflare_only'}});\n";
  const reviewEvidenceImport = "import {reviewEvidence} from './review-evidence.mjs';";
  if(core.split(reviewEvidenceImport).length!==2)throw Error('Unexpected review evidence import');
  const reviewEvidenceUnavailable = "const reviewEvidence=()=>({status:404,body:{error:'cloudflare_only'}});\n";
  const githubPatchImport = "import {queueGithubPatch,githubPatchStatus,githubPatchTick,previewGithubPatchSource,queueGithubPatchTask,queueMultiFilePatchTask,repoWorktreeDemand,claimRepoWorktree,finishRepoWorktree,queueDirectHudRepair,directHudBatchParts,recoverDirectHudBatch,directHudRequestStatus,requestAutonomousHudWork,continueNativeCodePilotAfterResult,maintainDirectHudRequests,queueOwnerPassedHostedPatch,hudChatEditOptions,previewHudChatEdit,queueHudChatEdit,hudChatEditStatus,hudChatEditHistory,browserPatchPath} from './github-patch-gateway.mjs';";
  if(core.split(githubPatchImport).length!==2)throw Error('Unexpected GitHub patch import');
  const githubPatchUnavailable = "const queueGithubPatch=()=>({status:404,body:{error:'cloudflare_only'}}),githubPatchStatus=()=>({source:'cloudflare_only',configured:false,items:[]}),previewGithubPatchSource=queueGithubPatch,queueGithubPatchTask=queueGithubPatch,queueMultiFilePatchTask=queueGithubPatch,repoWorktreeDemand=async()=>false,claimRepoWorktree=queueGithubPatch,finishRepoWorktree=queueGithubPatch,queueDirectHudRepair=queueGithubPatch,directHudBatchParts=()=>null,recoverDirectHudBatch=queueGithubPatch,directHudRequestStatus=queueGithubPatch,requestAutonomousHudWork=queueGithubPatch,continueNativeCodePilotAfterResult=async()=>null,maintainDirectHudRequests=async()=>null,queueOwnerPassedHostedPatch=()=>null,hudChatEditOptions=queueGithubPatch,previewHudChatEdit=queueGithubPatch,queueHudChatEdit=queueGithubPatch,hudChatEditStatus=queueGithubPatch,hudChatEditHistory=queueGithubPatch,browserPatchPath=()=>false;\n";
  if(core.split(nativeDiscoveryImport).length!==2)throw Error('Unexpected native discovery import');
  const nativeDiscoveryUnavailable = "const nativeDiscoveryStatus=()=>({source:'cloudflare_only',configured:false,enabled:false});\n";
  const discoveryValidatorImport = "import {validateIdea} from './idea-inbox.mjs';";
  const relayImport = "import {catalog as relayCatalog, publishCatalog, enqueue as enqueueChat, claim as claimChat, finish as finishChat, status as chatStatus, cancel as cancelChat, expire as expireChat} from './omniroute-chat-relay.mjs';";
  const chatParserImport = "import {parseChatRequest} from '../../tools/hud_chat.mjs';";
  if (core.split(relayImport).length !== 2) throw Error('Unexpected private chat relay import');
  const parserSource = fs.readFileSync(path.join(root, 'tools/hud_chat.mjs'), 'utf8');
  const relaySource = fs.readFileSync(path.join(here, 'omniroute-chat-relay.mjs'), 'utf8');
  if (relaySource.split(chatParserImport).length !== 2) throw Error('Unexpected chat request parser import');
  const relay = 'const {catalog:relayCatalog,publishCatalog,enqueue:enqueueChat,claim:claimChat,finish:finishChat,status:chatStatus,cancel:cancelChat,expire:expireChat} = (() => {\n' +
    'const {parseChatRequest} = (() => {\n' + plain(parserSource) + '\nreturn {parseChatRequest};})();\n' +
    plain(relaySource.replace(chatParserImport, '')) +
    '\nreturn {catalog,publishCatalog,enqueue,claim,finish,status,cancel,expire};})();\n';
  if (core.split(monitorImport).length !== 2) throw Error('Unexpected Gemini monitoring import');
  const monitor = fs.readFileSync(path.join(here, 'gemini-cloud-monitoring.mjs'), 'utf8');
  const dependency = 'const {readGoogleGeminiQuota} = (() => {\n' + plain(monitor) + '\nreturn {readGoogleGeminiQuota};})();\n';
  const geminiCloudSource = fs.readFileSync(path.join(here, 'cloud-gemini-chat.mjs'), 'utf8');
  if (core.split(cloudGeminiImport).length !== 2) throw Error('Unexpected cloud Gemini import');
  const geminiCloud = plain(geminiCloudSource) + '\n';
  // The original ChatGPT-hosted private Site uses a self-contained data URL.
  // Inline the new cloud-only Groq modules in dependency order, isolated in
  // closures to prevent collisions (e.g. ENDPOINT/MODEL) with Gemini.
  if (core.split(groqImport).length !== 2 || core.split(groqProbeImport).length !== 2)
    throw Error('Unexpected cloud Groq imports');
  const groqQuotaSource = fs.readFileSync(path.join(here, 'groq-quota-monitor.mjs'), 'utf8');
  const groqCloudSource = fs.readFileSync(path.join(here, 'groq-cloud-chat.mjs'), 'utf8');
  if (groqCloudSource.split(groqCatalogImport).length !== 2)
    throw Error('Unexpected Groq quota module import');
  const groqQuota = 'const {groqCatalogEvidence,probeGroqCatalogue,recordGroqCompletionQuota,groqCompletionQuotaEvidence} = (() => {\n' +
    plain(groqQuotaSource) + '\nreturn {groqCatalogEvidence,probeGroqCatalogue,recordGroqCompletionQuota,groqCompletionQuotaEvidence};})();\n';
  const groqCloud = 'const {GROQ_CLOUD_ROUTE,groqCloudReady,cloudGroqChat,cloudGroqStatus} = (() => {\n' +
    plain(groqCloudSource.replace(groqCatalogImport, '')) +
    '\nreturn {GROQ_CLOUD_ROUTE,groqCloudReady,cloudGroqChat,cloudGroqStatus};})();\n';
  // The legacy Site's self-contained worker must not retain ES module
  // imports from the cloud HUD. Inline the newer modules in dependency order,
  // with private lexical scopes so identical local constants cannot clash.
  if(core.split(ideaImport).length!==2 || core.split(discoveryImport).length!==2 ||
     core.split(sourceImport).length!==2)
    throw Error('Unexpected private cloud intake/source import');
  const ideaSrc = fs.readFileSync(path.join(here,'idea-inbox.mjs'),'utf8');
  const discoverySrc = fs.readFileSync(path.join(here,'discovery-inbox.mjs'),'utf8');
  const sourceSrc = fs.readFileSync(path.join(here,'repo-source.mjs'),'utf8');
  if(discoverySrc.split(discoveryValidatorImport).length!==2)
    throw Error('Unexpected discovery validation import');
  const idea = 'const {submitIdea,listIdeas,listSavedIdeas,setIdeaArchive,validateIdea} = (() => {\n'+
    plain(ideaSrc)+'\nreturn {submitIdea,listIdeas,listSavedIdeas,setIdeaArchive,validateIdea};})();\n';
  const discovery = 'const {submitDiscovery,discoveryStatus} = (() => {\n'+
    plain(discoverySrc.replace(discoveryValidatorImport,''))+
    '\nreturn {submitDiscovery,discoveryStatus};})();\n';
  const repoSource = 'const {getRepoSource} = (() => {\n'+
    plain(sourceSrc)+'\nreturn {getRepoSource};})();\n';
  return employeeGatewayUnavailable + dependency + relay + groqQuota + groqCloud + idea + discovery + repoSource + geminiCloud +
    canonicalAssignmentUnavailable + workforceUnavailable + bootstrapUnavailable + cfBootstrapUnavailable + bazaarBootstrapUnavailable + kiloBootstrapUnavailable + requestyBootstrapUnavailable + searchUnavailable + conceptUnavailable + artworkUnavailable + projectUnavailable + projectPacketUnavailable + quoteTemplateUnavailable + mediaWorkbookUnavailable + documentsUnavailable + nativeAppUnavailable + artifactUnavailable + nativePythonUnavailable + nativeTerminalUnavailable + terminalUnavailable + terminalArchiveUnavailable + terminalPreviewUnavailable + originalAudioUnavailable + backgroundMusicUnavailable + commercialUnavailable + nativeMediaUnavailable + nativeVoiceUnavailable + websitePreviewUnavailable + websiteRepairUnavailable + businessResearchUnavailable + businessQualityUnavailable + businessNextUnavailable + businessAutonomyUnavailable + docxUnavailable + runtimeUnavailable + hostedWorkerUnavailable + hostedChatUnavailable + nativeDiscoveryUnavailable + repoCatchupUnavailable + githubPatchUnavailable + reviewEvidenceUnavailable + cloudCatalogUnavailable +
    noConsole + plain(core.replace(employeeGatewayImport,'').replace(hostedPublicReferenceImport,'').replace(modelMemoryImport,'').replace(consoleImport,'').replace(canonicalAssignmentImport,'').replace(monitorImport, '').replace(relayImport, '').replace(cloudGeminiImport, '')
      .replace(groqImport, '').replace(groqProbeImport, '').replace(workforceImport, '').replace(hostedWorkerImport, '').replace(hostedChatImport, '').replace(bootstrapImport, '').replace(cfBootstrapImport, '').replace(bazaarBootstrapImport, '').replace(kiloBootstrapImport, '').replace(requestyBootstrapImport, '').replace(runtimeImport, '').replace(searchImport, '').replace(conceptImport, '').replace(artworkImport, '').replace(projectImport, '').replace(projectPacketImport, '').replace(quoteTemplateImport, '').replace(mediaWorkbookImport, '').replace(documentsImport, '').replace(nativeAppImport, '').replace(artifactImport, '').replace(nativePythonImport, '').replace(recoveredTemplateImport, '').replace(failedArtifactRecoveryImport, '').replace(hostedArtifactImport, '').replace(nativeTerminalImport, '').replace(terminalImport, '').replace(terminalArchiveImport, '').replace(terminalPreviewImport, '').replace(originalAudioImport, '').replace(backgroundMusicImport, '').replace(commercialImport, '').replace(nativeMediaImport, '').replace(nativeVoiceImport, '').replace(websitePreviewImport, '').replace(motionEditionImport, '').replace(serviceCatalogImport, '').replace(websiteRepairImport, '').replace(businessResearchImport, '').replace(businessQualityImport, '').replace(businessNextImport, '').replace(businessAutonomyImport, '').replace(docxImport, '').replace(reviewedBusinessImport, '').replace(catalogBridgeImport, '')
      .replace(ideaImport, '').replace(discoveryImport, '').replace(sourceImport, '').replace(nativeDiscoveryImport, '').replace(repoCatchupImport, '').replace(githubPatchImport, '').replace(reviewEvidenceImport, '').replace(scheduledLanesImport, 'const runGithubPatchLane=async()=>null;\n')
      .replace(coreEnd, '')) +
    '\n' + plain(adapter.replace(adapterImport, '')) +
    '\nconst siteFetch = createSitesHandler(' + JSON.stringify(html) + ', ' + JSON.stringify(quotaJS) + ');\nexport default {fetch: siteFetch};\n';
}

export function buildSite(destination) {
  const directory = path.resolve(destination);
  const manifestPath = path.join(directory, '.openai/hosting.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (typeof manifest.project_id !== 'string' || !manifest.project_id.startsWith('appgprj_')) throw Error('Registered Site identity required');
  if (manifest.static) throw Error('Refusing static hosting configuration');
  const html = fs.readFileSync(path.join(root, 'dashboard/command-center/native-v8-9/index.html'), 'utf8');
  const quotaJS = fs.readFileSync(path.join(root, 'dashboard/command-center/native-v8-9/live-quota-board.js'), 'utf8');
  const code = bundleSitesWorker(fs.readFileSync(path.join(here, 'worker.mjs'), 'utf8'),
    fs.readFileSync(path.join(here, 'sites-adapter.mjs'), 'utf8'), html, quotaJS);
  const nextManifest = {...manifest, d1: manifest.d1 || {binding: 'DB'}, r2: manifest.r2 || null,
    capabilities: [...new Set([...(manifest.capabilities || []), 'mcp'])]};
  // A first schema-only migration; never replace a previously applied migration.
  const migrationDir = path.join(directory, 'drizzle');
  const migration = fs.readFileSync(path.join(here, 'sites-schema.sql'), 'utf8').replace(/;\s*(?=CREATE)/g, ';\n--> statement-breakpoint\n');
  const migrationPath = path.join(migrationDir, '0000_hud_telemetry.sql');
  if (fs.existsSync(migrationPath) && fs.readFileSync(migrationPath, 'utf8') !== migration) throw Error('Existing migration differs; append a migration instead');
  const journal = {version: '7', dialect: 'sqlite', entries: [{idx: 0, version: '6', when: 1792838400000,
    tag: '0000_hud_telemetry', breakpoints: true}]};
  const journalPath = path.join(migrationDir, 'meta/_journal.json');
  if (fs.existsSync(journalPath) && JSON.stringify(JSON.parse(fs.readFileSync(journalPath, 'utf8'))) !== JSON.stringify(journal)) throw Error('Existing migration journal differs');
  fs.mkdirSync(path.join(directory, 'worker'), {recursive: true});
  fs.mkdirSync(path.join(directory, 'dist/server'), {recursive: true});
  fs.mkdirSync(path.join(directory, 'dist/.openai'), {recursive: true});
  fs.writeFileSync(path.join(directory, 'worker/index.js'), code);
  fs.writeFileSync(path.join(directory, 'dist/server/index.js'), code);
  fs.writeFileSync(manifestPath, JSON.stringify(nextManifest, null, 2) + '\n');
  fs.writeFileSync(path.join(directory, 'dist/.openai/hosting.json'), JSON.stringify(nextManifest, null, 2) + '\n');
  fs.mkdirSync(path.dirname(journalPath), {recursive: true});
  fs.writeFileSync(migrationPath, migration);
  fs.writeFileSync(journalPath, JSON.stringify(journal, null, 2) + '\n');
  return {project_id: manifest.project_id, worker_bytes: Buffer.byteLength(code), original_hud_bytes: Buffer.byteLength(html)};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw Error('Pass the existing registered Site checkout directory');
  console.log(JSON.stringify(buildSite(process.argv[2])));
}
