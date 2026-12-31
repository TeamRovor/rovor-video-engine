import {serviceCatalog} from './project-service-catalog.mjs';
import {clientMediaWorkbook,CLIENT_MEDIA_WORKBOOK_PATH,CLIENT_MEDIA_WORKBOOK_KIND} from './client-media-workbook.mjs';
import {storedZip as zip} from './stored-zip.mjs';
import {archivedObjectiveLinkSql} from './project-link-capacity.mjs';
import {renderProjectPacketIndex} from './project-packet-index.mjs';
import {creativeWorksheetRecords} from './creative-worksheets.mjs';
import {profileSql} from './blender-profiles.mjs';
import {ownerArtifactRejectedSql,supervisorReviewProofSql,supervisorRequiresCorrectionSql} from './supervisor-policy.mjs';
import {recoveredTemplateFile,projectRecoveredTemplates} from './recovered-templates.mjs';
import {projectMotionEdition,motionEditionFile} from './project-portfolio-preview.mjs';
import {CLIENT_QUOTE_PROJECT,CLIENT_QUOTE_JOB,CLIENT_QUOTE_PATH,CLIENT_QUOTE_SHA256,CLIENT_QUOTE_BYTES,clientQuoteWorkbookBytes,clientQuoteTemplateReference} from './client-quote-workbook.mjs';
import {projectWebsitePreview,WEBSITE_PREVIEW_JOB,WEBSITE_PREVIEW_REPAIR_JOB,parseWebsiteCopy,renderWebsitePreview,SOCIAL_CONTENT_COPY_JOB} from './project-website-preview.mjs';
import {PYTHON_IMAGE,parseNativePythonReceipt,nativeExecutedCode,nativeCorrectionLabel,nativePythonReceiptRouteAllowed,nativeOwnerTitleSql} from './native-python-tools.mjs';
// Private owner download from one current transactional D1 snapshot. This is
// an offline working packet, not client publication/acceptance. No writes,
// inference, remote fetches, knowledge/prompt copying or arbitrary paths.
export const HANDOFF_JOB='gc-biz-client-operations-delivery-v1';
export const HANDOFF_PATH='client/delivery-and-acceptance.md';
// Keep editable fields independent of employee prose. Never interpolate untrusted
// Markdown, links, names, prices or signatures from the source document.
export const handoffForm=`# ROVOR Digital • Delivery and acceptance

Private working copy. Complete one copy per delivery. Leave decisions blank until reviewed.

Project ____________________   Client ____________________
Delivery date __________   Version __________   ROVOR contact ____________________
Approved scope reference ____________________   Review contact ____________________

## Delivered files

| Item | Version | Format and size | Location | Acceptance check | Result |
| --- | --- | --- | --- | --- | --- |
| Website | | | | Open the approved pages on phone and desktop | |
| Video | | | | Check playback, captions, audio and export settings | |
| Source files | | | | Open the editable files and check linked assets | |
| Other | | | | | |

## Handoff checks

- [ ] Compare each item with the approved scope and record exclusions below.
- [ ] Check links, keyboard navigation and image descriptions where applicable.
- [ ] Confirm the intended recipient can open the private files.
- [ ] Record the access transfer method separately. Keep passwords out of this document.
- [ ] Confirm the rights to supplied footage, fonts, music and images.

Exclusions and outstanding items __________________________________________
License references ____________________   Storage owner ____________________
Agreed retention or deletion date __________   Backup location _______________

## Revisions

| Item or timecode | Expected result | Requested correction | Responsible person | Due date | Retest result |
| --- | --- | --- | --- | --- | --- |
| | | | | | |
| | | | | | |

## Client decision

Select one after reviewing this version.

- [ ] Accepted as delivered
- [ ] Changes requested as recorded above
- [ ] Review pending

Client name and role ____________________   Date __________
Signature or written approval reference ____________________________________
ROVOR follow-up owner ____________________   Next review date __________

Publication, spending and additional work require separate authorization.
`;

const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[0-9a-f]{12}$/;
const ID=/^[a-z0-9][a-z0-9-]{0,149}$/,TID=/^[a-f0-9]{32}$/,HASH=/^[a-f0-9]{64}$/,COMMIT=/^[a-f0-9]{40}$/;
const ROVOR='a8c81b20-2dd6-4cf6-a839-881339d22901';
// The legacy Worker keeps its original 2 MiB budget. The authoritative VPS
// can package eight exact 2 MiB creative archives plus bounded other files.
export const VPS_PROJECT_PACKET_LIMIT=20*1024*1024;
const LEGACY_LIMIT=2*1024*1024,MAX_JOB=120000,MAX_DOC=16384,MAX_TERMINAL=131072;
let buildingVpsPacket=false;
const NAME=/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,79}\.(?:txt|md|json)$/i;
const enc=new TextEncoder(),positive=n=>Number.isSafeInteger(n)&&n>0;
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const ret=(status,error)=>({status,body:{error}});
const clean=(s,max,min=1)=>typeof s==='string'&&s.length>=min&&s.length<=max&&!/[\x00-\x08\x0b-\x1f\x7f]/.test(s);
function decode(raw,bytes,max){
 if(typeof raw!=='string'||!positive(bytes)||bytes>max||raw.length!==Math.ceil(bytes/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(raw))return null;
 try{const s=atob(raw);if(s.length!==bytes||btoa(s)!==raw)return null;const out=new Uint8Array(bytes);for(let i=0;i<bytes;i++)out[i]=s.charCodeAt(i);return out;}catch{return null;}
}
const projectQuery=(db,id)=>db.prepare('SELECT id,revision,title,objective,next_action,priority,stage,milestones,updated_at FROM hud_project_revisions WHERE id=? ORDER BY revision DESC LIMIT 1').bind(id);
const jobsQuery=(db,id,revision)=>db.prepare(`SELECT * FROM (WITH candidates AS (
 SELECT l.job_id AS id,NULL AS expected_sha,0 AS chosen FROM hud_project_assignment_links l WHERE l.project_id=? AND NOT ${archivedObjectiveLinkSql()}
 UNION ALL SELECT artifact_id,artifact_sha256,1 FROM hud_project_revisions WHERE id=? AND revision=? AND artifact_id IS NOT NULL
 ), refs AS (SELECT id,MAX(expected_sha) expected_sha,MAX(chosen) chosen FROM candidates WHERE id NOT LIKE 'gc-native-python-%' GROUP BY id)
 SELECT refs.id,refs.expected_sha,refs.chosen,j.id AS job_id,j.title,j.employee,j.state,j.human_review,j.source_commit,j.finished_at,j.output_sha256,
 CASE WHEN j.state='needs_review' AND j.human_review<>'failed' AND length(j.output)<=30000
  AND length(CAST(j.output AS BLOB))<=120000 THEN j.output END AS output,
 u.provider,u.actual_model,u.tokens_input,u.tokens_output,u.cost_usd,u.recorded_at,
 CASE WHEN EXISTS(SELECT 1 FROM hud_supervisor_reviews sr JOIN hud_cloud_workforce_jobs verdict ON verdict.id=sr.reviewer_id WHERE sr.parent_job_id=j.id AND sr.parent_output_sha256=j.output_sha256 AND sr.artifact_sha256 IS NULL AND ${supervisorReviewProofSql('sr')} AND ${supervisorRequiresCorrectionSql('sr','verdict')}) THEN 1 ELSE 0 END internal_revision_needed,
 CASE WHEN EXISTS(SELECT 1 FROM hud_hosted_workforce_claims c WHERE c.job_id=j.id AND c.route=u.requested_model AND c.provider=u.provider AND c.actual_model=u.actual_model AND c.authorized_at>0 AND c.authorized_at<=u.recorded_at) THEN 1 ELSE 0 END source_authorized
 FROM refs LEFT JOIN hud_cloud_workforce_jobs j ON j.id=refs.id
 LEFT JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256
  AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
  AND length(u.request_id)>0 AND j.started_at BETWEEN 1 AND j.finished_at
  AND u.requested_model=u.provider||'/'||u.actual_model
 ORDER BY refs.chosen DESC,refs.id LIMIT 14)`).bind(id,id,revision);
const docsQuery=(db,id)=>db.prepare(`SELECT l.document_id id,l.sha256,d.name,d.bytes,
 CASE WHEN d.bytes BETWEEN 1 AND 16384 AND length(d.content_b64)<=21848 THEN d.content_b64 END content_b64
 FROM hud_project_document_links l JOIN hud_owner_documents d ON d.id=l.document_id AND d.sha256=l.sha256 AND d.deleted_at IS NULL
 WHERE l.project_id=? ORDER BY l.linked_at DESC,l.document_id LIMIT 13`).bind(id);
const docLinkCount=(db,id)=>db.prepare(`SELECT COUNT(*) n FROM hud_project_document_links l LEFT JOIN hud_owner_documents d
 ON d.id=l.document_id AND d.sha256=l.sha256 AND d.deleted_at IS NULL WHERE l.project_id=? AND d.id IS NULL`).bind(id);
const terminalQuery=(db,id)=>db.prepare(`SELECT t.id,t.operation,${profileSql('t')} AS profile,a.sha256,a.bytes,a.saved_at,
 CASE WHEN a.bytes BETWEEN 22 AND CASE WHEN t.operation='blender_studio_scene' THEN 2097152 ELSE 131072 END AND length(a.content_b64)<=CASE WHEN t.operation='blender_studio_scene' THEN 2796204 ELSE 174764 END THEN a.content_b64 END content_b64
 FROM hud_public_terminal_tasks_v4 t JOIN hud_public_terminal_archives_v4 a ON a.task_id=t.id AND a.artifact_id=t.artifact_id
 AND t.artifact_digest='sha256:'||a.sha256 AND t.artifact_bytes=a.bytes AND a.state='saved'
 WHERE t.state='complete' AND ((?=? AND t.created_at>=(SELECT updated_at FROM hud_project_revisions WHERE id=? AND revision=1))
 OR EXISTS(SELECT 1 FROM hud_project_terminal_links_v4 l WHERE l.project_id=? AND l.task_id=t.id AND l.sha256=a.sha256))
 AND t.operation IN ('website_starter_kit','brand_asset_kit','brand_motion_clip','brand_raster_kit','blender_studio_scene')
 ORDER BY a.saved_at DESC,t.id LIMIT 9`).bind(id,ROVOR,id,id);
const pythonQuery=(db,id)=>db.prepare(`SELECT n.id,n.job_id,n.employee,n.artifact_type,${nativeOwnerTitleSql('j','n')} AS title,j.state job_state,j.error_code,j.task_id AS source_task_id,j.prompt,j.output,j.output_sha256,j.finished_at job_finished_at,
 a.state,a.bytes,a.corrected,a.prior_code_sha256,a.code_sha256,a.artifact_sha256,a.content_b64,a.image,a.finished_at,u.provider,u.requested_model,u.actual_model,u.tokens_input,u.tokens_output,u.cost_usd,u.recorded_at,u.request_id,
 CASE WHEN EXISTS(SELECT 1 FROM hud_hosted_workforce_claims c WHERE c.job_id=j.id AND c.route=u.requested_model AND c.provider=u.provider AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at) THEN 1 ELSE 0 END source_authorized
 FROM hud_native_python_requests n JOIN hud_project_assignment_links l ON l.job_id=n.job_id AND l.project_id=?
 JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id LEFT JOIN hud_native_python_effective_attempts a ON a.id=n.id
 LEFT JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model
 WHERE a.state='complete' AND j.state='needs_review' AND j.error_code='native_tool_call_recorded' AND j.human_review<>'failed' AND NOT ${ownerArtifactRejectedSql('j','a.artifact_sha256')}
 ORDER BY a.finished_at DESC,n.id LIMIT 12`).bind(id);
function brief(p){
 if(!p||!clean(p.title,120)||!clean(p.objective,1200)||!clean(p.next_action,400,0)||
  !['draft','active','quality','review','closed'].includes(p.stage)||!['low','normal','high'].includes(p.priority)||!positive(p.updated_at))return null;
 let m;try{m=JSON.parse(p.milestones);}catch{return null;}
 if(!Array.isArray(m)||m.length>8||m.some(x=>!x||!clean(x.title,180)||typeof x.done!=='boolean'||
  (x.due_date!==undefined&&!/^20\d\d-\d\d-\d\d$/.test(x.due_date))))return null;
 return enc.encode('ROVOR DIGITAL — PRIVATE PROJECT BRIEF\n\n'+p.title+'\nProject ID: '+p.id+'\nRevision: '+p.revision+
  '\nStage: '+p.stage+'\nPriority: '+p.priority+'\n\nOBJECTIVE\n'+p.objective+'\n\nNEXT ACTION\n'+(p.next_action||'Not recorded')+
  '\n\nMILESTONES\n'+(m.map(x=>'- ['+(x.done?'x':' ')+'] '+x.title+(x.due_date?' (due '+x.due_date+')':'')).join('\n')||'None recorded')+
  '\n\nThis is the exact current owner-entered plan, not a client agreement or acceptance receipt.\n');
}
export async function projectDeliveryPacket(db,id,revision,now=Date.now(),owner=false,vpsCapacity=false){
 // The server sets this boolean capability, never a query, cookie or client header.
 if(vpsCapacity!==true)return buildPacket(db,id,revision,now,owner,false,LEGACY_LIMIT);
 if(buildingVpsPacket)return ret(429,'project_packet_busy');
 buildingVpsPacket=true;
 try{return await buildPacket(db,id,revision,now,owner,false,VPS_PROJECT_PACKET_LIMIT);}
 finally{buildingVpsPacket=false;}
}
// Background inspection remains bounded by the original compatibility budget;
// never includes linked owner documents or returns file contents.
export const inspectProjectPacket=(db,id,revision,now)=>buildPacket(db,id,revision,now,false,true,LEGACY_LIMIT);
async function buildPacket(db,projectId,revision,now,includeOwnerDocuments,inspect,limit){
 if(!UUID.test(projectId||'')||!positive(revision)||revision>10000||!positive(now))return ret(400,'invalid_project_packet_reference');
 try{
  const [p,j,t,py,...owner]=await db.batch([projectQuery(db,projectId),jobsQuery(db,projectId,revision),terminalQuery(db,projectId),pythonQuery(db,projectId),...(includeOwnerDocuments===true?[docsQuery(db,projectId),docLinkCount(db,projectId)]:[])]);
  const project=p.results?.[0],jobs=j.results,terminals=t.results,python=py.results,docs=owner[0]?.results??[],missing=owner[1]?.results?.[0]?.n??0;
  if(!project)return ret(404,'project_not_found');
  if(project.id!==projectId||project.revision!==revision)return ret(409,'project_revision_conflict');
  const plan=brief(project);
  if(!plan||project.updated_at>now||!Array.isArray(jobs)||jobs.length>13||!Array.isArray(docs)||docs.length>12||
   !Array.isArray(terminals)||terminals.length>9||!Array.isArray(python)||python.length>12||!Number.isSafeInteger(missing)||missing<0)return ret(409,'project_packet_evidence_invalid');
  const files=[],entries=[],omitted=[];let total=0;
  const add=async(path,b,receipt)=>{
   if(total+b.length>limit-65536)return false;
   total+=b.length;files.push([path,b]);entries.push({path,bytes:b.length,sha256:await digest(b),...receipt});return true;
  };
  const omit=(kind,id,reason)=>omitted.push({kind,id,reason});
  await add('PROJECT-BRIEF.txt',plan,{kind:'owner_project_brief',revision});
  for(const r of jobs){
   if(!ID.test(r.id||''))return ret(409,'project_packet_evidence_invalid');
   if(r.job_id!==r.id||r.state!=='needs_review'||!['passed','not_recorded'].includes(r.human_review)){
    omit('employee',r.id,'unfinished_rejected_or_unavailable');continue;
   }
   if(!HASH.test(r.output_sha256||'')||(r.chosen===1&&r.expected_sha!==r.output_sha256)||!COMMIT.test(r.source_commit||'')||
    !positive(r.finished_at)||r.finished_at>now||r.recorded_at!==r.finished_at||r.cost_usd!==0||!positive(r.tokens_input)||!positive(r.tokens_output)||
    !clean(r.provider,80)||!clean(r.actual_model,180)||!clean(r.title,180)||!clean(r.employee,50)){
    omit('employee',r.id,'hosted_receipt_unconfirmed');continue;
   }
   if(r.internal_revision_needed===1){
    omit('employee',r.id,'internal_revision_needed');
    continue;
   }
   if(typeof r.output!=='string'||!r.output.trim()||r.output.length>30000)return ret(409,'project_packet_output_unavailable');
   const b=enc.encode(r.output);
   if(b.length>MAX_JOB||await digest(b)!==r.output_sha256)return ret(409,'project_packet_output_digest_mismatch');
   if(!await add('employee/'+r.id+'.txt',b,{kind:'verified_employee_result',job_id:r.id,title:r.title,employee:r.employee,
    review:r.human_review==='passed'?'kept':'unreviewed_draft',source_commit:r.source_commit,output_sha256:r.output_sha256,
    hosted_receipt:{provider:r.provider,model:r.actual_model,tokens_input:r.tokens_input,tokens_output:r.tokens_output,cost_usd:0,finished_at:r.finished_at}}))
    omit('employee',r.id,'packet_byte_limit');
   // A real, blank editable workbook turns the completed Gus intake into
   // a reusable calculation and asset-tracking tool. Only the exact existing
   // authorized source can expose it; no model content becomes a formula.
   if(projectId===CLIENT_QUOTE_PROJECT&&r.id===CLIENT_QUOTE_JOB&&r.employee==='Gus'&&r.source_authorized===1&&files.some(([name])=>name==='employee/'+r.id+'.txt')){
    const workbook=clientQuoteWorkbookBytes();
    if(workbook.length!==CLIENT_QUOTE_BYTES||await digest(workbook)!==CLIENT_QUOTE_SHA256)return ret(409,'project_quote_workbook_integrity_mismatch');
    if(!await add(CLIENT_QUOTE_PATH,workbook,{kind:'derived_client_quote_workbook',job_id:r.id,source_commit:r.source_commit,output_sha256:r.output_sha256,rendering:'blank_quote_workbook_v1'}))
     omit('client_workbook',r.id,'packet_byte_limit');
   }
   if(projectId===CLIENT_QUOTE_PROJECT&&r.id===HANDOFF_JOB&&r.employee==='Jane'&&r.source_authorized===1&&files.some(([name])=>name==='employee/'+r.id+'.txt')){
    if(!await add(HANDOFF_PATH,enc.encode(handoffForm),{kind:'derived_client_handoff',job_id:r.id,source_commit:r.source_commit,output_sha256:r.output_sha256,rendering:'blank_handoff_v1'}))
     omit('client_handoff',r.id,'packet_byte_limit');
   }
   if(projectId===ROVOR&&[WEBSITE_PREVIEW_JOB,WEBSITE_PREVIEW_REPAIR_JOB].includes(r.id)&&r.source_authorized===1&&files.some(([name])=>name==='employee/'+r.id+'.txt')){
    const preview=await projectWebsitePreview(db,projectId,r.id,r.output_sha256,now);
    if(preview instanceof Response){
     const path=r.id===WEBSITE_PREVIEW_JOB?'website/services.html':'website/services-repaired.html';
     const html=new Uint8Array(await preview.arrayBuffer());
     const copy=parseWebsiteCopy(r.output);
     if(!copy||await digest(html)!==await digest(enc.encode(renderWebsitePreview(copy,{job_id:r.id,output_sha256:r.output_sha256,source_commit:r.source_commit}))))return ret(409,'website_preview_changed');
     if(!await add(path,html,{kind:'rendered_employee_website',job_id:r.id,output_sha256:r.output_sha256,source_commit:r.source_commit,rendering:'deterministic_website_copy_v1'}))omit('website',r.id,'packet_byte_limit');
    }else omit('website',r.id,'verified_preview_unavailable');
   }
   // One private editable HTML derivation from this exact verified source.
   // The failed Python attempt stays failed; never represent this as execution
   // of its tool call. The renderer is deterministic and has no external I/O.
   if(projectId===ROVOR&&r.id===SOCIAL_CONTENT_COPY_JOB&&r.employee==='Jane'&&r.source_authorized===1&&files.some(([name])=>name==='employee/'+r.id+'.txt')){
    const copy=parseWebsiteCopy(r.output);
    if(copy&&/\bsocial\b/i.test(copy.headline)&&/\bcontent\b/i.test(copy.headline)){
     const html=enc.encode(renderWebsitePreview(copy,{job_id:r.id,output_sha256:r.output_sha256,source_commit:r.source_commit}));
     if(!await add('website/social-content.html',html,{kind:'rendered_employee_website',job_id:r.id,output_sha256:r.output_sha256,source_commit:r.source_commit,rendering:'deterministic_website_copy_v1'}))
      omit('website',r.id,'packet_byte_limit');
    }else omit('website',r.id,'website_copy_schema_invalid');
   }
  }
  // The separately verified blank template survives archived/rejected intake
  // prose, but never explicit human rejection or loss of its exact receipt.
  if(projectId===CLIENT_QUOTE_PROJECT&&!files.some(([name])=>name===CLIENT_QUOTE_PATH)&&await clientQuoteTemplateReference(db,projectId,revision)){
   const workbook=clientQuoteWorkbookBytes();
   if(!await add(CLIENT_QUOTE_PATH,workbook,{kind:'blank_client_quote_template',authorized_job_id:CLIENT_QUOTE_JOB,rendering:'blank_quote_workbook_v1'}))omit('client_workbook',CLIENT_QUOTE_JOB,'packet_byte_limit');
  }
  for(const r of docs){
   if(!UUID.test(r.id||'')||!HASH.test(r.sha256||'')||!NAME.test(r.name||''))return ret(409,'project_packet_document_invalid');
   const b=decode(r.content_b64,r.bytes,MAX_DOC);
   if(!b||await digest(b)!==r.sha256)return ret(409,'project_packet_document_digest_mismatch');
   try{new TextDecoder('utf-8',{fatal:true}).decode(b);}catch{return ret(409,'project_packet_document_invalid');}
   const ext=r.name.split('.').at(-1).toLowerCase();
   if(!await add('documents/'+r.id+'.'+ext,b,{kind:'linked_owner_document',document_id:r.id,original_name:r.name,document_sha256:r.sha256}))
    omit('document',r.id,'packet_byte_limit');
  }
  // Deterministic recovery is distinct from native model output; the source review remains immutable.
  for(const r of await projectRecoveredTemplates(db,projectId)){
   const f=await recoveredTemplateFile(db,r.id,r.sha256);if(!f)return ret(409,'project_packet_recovered_digest_mismatch');
   const bytes=new Uint8Array(await f.arrayBuffer());if(bytes.length!==r.bytes||await digest(bytes)!==r.sha256)return ret(409,'project_packet_recovered_digest_mismatch');
   if(!await add('recovered/'+r.id+'.'+(r.artifact_type==='html'?'html':'csv'),bytes,{kind:'project_recovered_template',title:r.title,task_id:r.task_id,recovery_id:r.id,recipe_version:r.recipe_version,artifact_sha256:r.sha256,saved_at:r.saved_at,inference_used:false}))omit('recovered',r.id,'packet_byte_limit');
  }
  for(const r of await creativeWorksheetRecords(db,projectId,revision,now)){
   const b=enc.encode(r.content);if(b.length!==r.bytes||await digest(b)!==r.sha256)return ret(409,'project_packet_creative_worksheet_digest_mismatch');
   if(!await add('creative/'+r.filename,b,{kind:'project_creative_worksheet',title:r.title,task_id:r.task_id,job_id:r.id,source_sha256:r.source_sha256,mode:r.mode,project_revision:r.project_revision,inference_used:false}))omit('creative_worksheet',r.id,'packet_byte_limit');
  }
  // The separately saved, playable portfolio is an immutable editable file,
  // not another employee inference result. Background inspection stays small.
  if(!inspect){
   const edition=await projectMotionEdition(db,projectId);
   if(edition){
    const f=await motionEditionFile(db,projectId,edition.id,edition.sha256,true);
    if(!(f instanceof Response)||!f.ok)return ret(409,'project_packet_motion_edition_unverified');
    const bytes=new Uint8Array(await f.arrayBuffer());if(bytes.length!==edition.bytes||await digest(bytes)!==edition.sha256)return ret(409,'project_packet_motion_edition_digest_mismatch');
    if(!await add('portfolio/'+edition.id+'.html',bytes,{kind:'project_motion_portfolio',edition_id:edition.id,artifact_sha256:edition.sha256,copy_sha256:edition.copy_sha256,review_sha256:edition.review_sha256,source_refs:edition.source_refs,saved_at:edition.saved_at,inference_used:false}))omit('portfolio',edition.id,'packet_byte_limit');
   }
  }
  // Same exact association as the project's terminal-file index. The canonical
  // project retains legacy archives; other projects require an explicit link.
  // Archives are exact nested ZIPs, never extracted or executed here.
  for(const r of terminals.slice(0,8)){
   if(!TID.test(r.id||'')||!HASH.test(r.sha256||'')||!positive(r.saved_at)||r.saved_at>now||
    !['website_starter_kit','brand_asset_kit','brand_motion_clip','brand_raster_kit','blender_studio_scene'].includes(r.operation))return ret(409,'project_packet_terminal_invalid');
   const b=decode(r.content_b64,r.bytes,r.operation==='blender_studio_scene'?2097152:MAX_TERMINAL);
   if(!b||b.length<22||b[0]!==80||b[1]!==75||b[2]!==3||b[3]!==4||await digest(b)!==r.sha256)return ret(409,'project_packet_terminal_digest_mismatch');
   if(!await add('terminal/'+r.id+'.zip',b,{kind:'project_terminal_archive',title:r.operation==='blender_studio_scene'?(({orbital:'Blender studio scene & preview',character:'Original 3D character and portable GLB',product_pedestal:'Blender product pedestal',editorial_tunnel:'Blender editorial tunnel',product_composite_handoff:'Blender-to-2D compositing handoff',product_motion:'Original Blender product motion clip',product_motion_portrait:'Portrait Blender product motion clip'})[r.profile]??null):null,task_id:r.id,operation:r.operation,archive_sha256:r.sha256,saved_at:r.saved_at}))
    omit('terminal',r.id,'packet_byte_limit');
  }
  // Model tool call is immutable execution evidence, not a deliverable.
  // Include only completed actual Python stdout with exact linked bytes.
  for(const r of python){
   if(!TID.test(r.id||'')||r.job_id!=='gc-native-python-'+r.id||!['csv','html','svg'].includes(r.artifact_type))return ret(409,'project_packet_python_invalid');
   if(r.state!=='complete'){omit('python',r.id,'sandbox_artifact_unavailable');continue;}
   const call=parseNativePythonReceipt(r.output,r.artifact_type),code=call&&nativeExecutedCode(call.arguments.code,r.artifact_type,r.source_task_id,r.corrected),b=decode(r.content_b64,r.bytes,22000);
   if(!call||!code||r.corrected>0&&await digest(enc.encode(call.arguments.code))!==r.prior_code_sha256||!b||r.job_state!=='needs_review'||r.error_code!=='native_tool_call_recorded'||r.image!==PYTHON_IMAGE||!positive(r.finished_at)||r.finished_at>now||
    !r.request_id||r.source_authorized!==1||!nativePythonReceiptRouteAllowed(r.prompt,call,r.provider,r.requested_model,r.actual_model,r.request_id)||r.cost_usd!==0||!positive(r.tokens_input)||!positive(r.tokens_output)||r.recorded_at!==r.job_finished_at||
    !HASH.test(r.output_sha256||'')||await digest(enc.encode(r.output))!==r.output_sha256||await digest(enc.encode(code))!==r.code_sha256||await digest(b)!==r.artifact_sha256)return ret(409,'project_packet_python_digest_mismatch');
   if(!await add('python/'+r.id+'.'+r.artifact_type,b,{kind:'project_python_artifact',title:r.title,task_id:r.id,job_id:r.job_id,artifact_type:r.artifact_type,
     artifact_sha256:r.artifact_sha256,code_sha256:r.code_sha256,...(r.corrected>0?{original_code_sha256:r.prior_code_sha256,correction:nativeCorrectionLabel(r.artifact_type,call.arguments.code,r.source_task_id,r.corrected)}:{}),tool_call_sha256:r.output_sha256,
     hosted_receipt:{provider:r.provider,model:r.actual_model,tokens_input:r.tokens_input,tokens_output:r.tokens_output,cost_usd:0,finished_at:r.job_finished_at}}))
    omit('python',r.id,'packet_byte_limit');
  }
  if(!inspect&&projectId===ROVOR){const catalog=await serviceCatalog(db,projectId,revision,now);
   if(catalog&&catalog.ref.source_refs.every(s=>entries.some(e=>e.sha256===s.sha256&&['project_python_artifact','project_recovered_template'].includes(e.kind)))&&!await add('website/service-catalog.html',catalog.bytes,{kind:'reviewed_service_catalog',source_count:catalog.ref.source_count,sources:catalog.ref.source_refs,rendering:'verified_service_catalog_v1'}))omit('website','service-catalog','packet_byte_limit');
  }
  // The workbook is included only when all five immutable source members
  // are actually present in this same packet. The plain source files remain.
  if(projectId===CLIENT_QUOTE_PROJECT){
   const w=await clientMediaWorkbook(db,projectId,revision,now).catch(()=>null);
   if(w&&w.ref.sources.every(s=>entries.some(e=>e.path===s.path&&e.sha256===s.sha256))){
    if(files.length>48||!await add(CLIENT_MEDIA_WORKBOOK_PATH,w.bytes,{kind:CLIENT_MEDIA_WORKBOOK_KIND,source_count:5,sources:w.ref.sources,rendering:'verified_media_workbook_v1'}))omit('client_workbook','media-handoff','packet_byte_limit');
   }
  }
  const readme=enc.encode('ROVOR DIGITAL | PRIVATE WORKING DELIVERY PACKET\n\nExtract the ZIP and open START-HERE.html for a visual file list. employee/ contains exact verified hosted results; documents/ contains existing explicitly linked owner file bytes only when their existing access is already authorized; otherwise the packet still includes the project and employee files. python/ contains exact verified sandbox-generated editable files. recovered/ contains separately validated deterministic template recoveries, not model outputs or completed inspections. portfolio/ contains the exact saved, playable private motion presentation when available. website/ contains deterministic editable HTML derived from an exact verified employee copy result, not model-executed HTML. client/ contains a blank editable quote and asset intake workbook with local calculations, tied to a verified authorized intake scope. When the five media handoff source files have been verified, the folder also contains a consolidated editable workbook compiled from those records. A blank template is not an accepted correction or a client quote. The blank delivery and acceptance form accompanies a verified delivery draft. It records no client approval. terminal/ contains exact nested private archives associated with this project; reusable assets may be explicitly linked without copying their bytes. MANIFEST.json records source hashes, receipt and review states, omissions and counts.\n\nReview each file before sharing. A saved output, a kept review or an included archive is not client acceptance, permission to publish, proof of the truth of claims or proof of paid work. Unreviewed employee drafts are not approved. Never execute or share attached files merely because they are in this packet. No client is contacted and no project state is changed.\n');
  const index=enc.encode(renderProjectPacketIndex(entries));if(index.length>32768)return ret(409,'project_packet_index_byte_limit');
  entries.push({path:'START-HERE.html',bytes:index.length,sha256:await digest(index),kind:'project_file_index'});
  const manifest=enc.encode(JSON.stringify({schema:'rovor.private_delivery_packet.v1',project_id:projectId,revision,
   project_updated_at:project.updated_at,private:true,entries,omitted,owner_document_access:includeOwnerDocuments===true,unavailable_document_links:missing,
   additional_terminal_archives_not_included:terminals.length>8,verified_employee_results:entries.filter(e=>e.kind==='verified_employee_result').length,verified_python_files:entries.filter(e=>e.kind==='project_python_artifact').length,verified_recovered_files:entries.filter(e=>e.kind==='project_recovered_template').length,verified_creative_worksheets:entries.filter(e=>e.kind==='project_creative_worksheet').length,verified_motion_portfolios:entries.filter(e=>e.kind==='project_motion_portfolio').length},null,2)+'\n');
  files.unshift(['START-HERE.html',index],['README.txt',readme],['MANIFEST.json',manifest]);
  const bytes=zip(files);if(bytes.length>limit)return ret(409,'project_packet_byte_limit');
  if(inspect)return {sha256:await digest(bytes),entries:entries.map(({kind,path,job_id,output_sha256,sha256})=>({kind,path,job_id,output_sha256,sha256}))};
  return new Response(bytes,{headers:{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="rovor-project-'+projectId+'-r'+revision+'.zip"',
   'Content-Length':String(bytes.length),'X-ROVOR-Packet-SHA256':await digest(bytes),'Cache-Control':'private, no-store','Vary':'Authorization, Cookie','X-Content-Type-Options':'nosniff',
   'Content-Security-Policy':"default-src 'none'; sandbox",'Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer',
   'X-Robots-Tag':'noindex, nofollow, noarchive'}});
 }catch{return ret(503,'private_project_packet_unavailable');}
}
