import {serviceCatalogReference} from './project-service-catalog.mjs';
import {clientMediaWorkbookReference} from './client-media-workbook.mjs';
import {projectPortfolioPreviewReference,projectMotionEdition} from './project-portfolio-preview.mjs';
import {profileSql,publicProfile} from './blender-profiles.mjs';
import {readProjectActions} from './project-actions.mjs';
import {archivedObjectiveLinkSql,settledObjectiveLinkSql,projectCapacityLinksSql} from './project-link-capacity.mjs';
import {websiteQualityReference} from './website-copy-quality.mjs';
import {projectPythonFiles} from './native-python.mjs';
import {projectRecoveredTemplates} from './recovered-templates.mjs';
import {projectWebsitePreviewReference,projectSocialContentPreviewReference} from './project-website-preview.mjs';
import {businessQualityStatus} from './business-quality.mjs';
import {projectReviewedBusinessFiles} from './supervisor.mjs';
import {projectCreativeWorksheets} from './creative-worksheets.mjs';
export {creativeWorksheetFile} from './creative-worksheets.mjs';
import {clientQuoteTemplateReference,CLIENT_QUOTE_PROJECT} from './client-quote-workbook.mjs';
// Private owner-managed project plans. Revisions are append-only. No job,
// model, sharing, publishing, or provider calls occur on this path.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const ID=/^[a-z0-9][a-z0-9-]{0,149}$/,HASH=/^[a-f0-9]{64}$/;
const STAGES=['draft','active','quality','review','closed'],PRIORITIES=['normal','high','low'];
const LIMIT=100,ret=(status,body)=>({status,body});
const keys=(obj,wanted)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).sort().join(',')===wanted;
const string=(v,min,max)=>typeof v==='string'&&v===v.trim()&&v.length>=min&&v.length<=max&&!/[\x00-\x08\x0b-\x1f\x7f]/.test(v);
const validDueDate=value=>typeof value==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(Date.parse(value+'T00:00:00Z')).toISOString().slice(0,10)===value;
const validMilestone=m=>(keys(m,'done,title')||keys(m,'done,due_date,title')&&validDueDate(m.due_date))&&typeof m.done==='boolean'&&string(m.title,1,180);
const summary=r=>{const milestones=JSON.parse(r.milestones);return {id:r.id,revision:r.revision,title:r.title,priority:r.priority,stage:r.stage,updated_at:r.updated_at,milestones_total:milestones.length,milestones_done:milestones.filter(m=>m.done===true).length};};
// A bounded owner-only agenda from the same latest saved revisions as the
// project list. Completed, undated and closed-project milestones never appear.
function deadlineAgenda(rows){
 const dates=rows.flatMap(r=>r.stage==='closed'?[]:JSON.parse(r.milestones).flatMap((m,index)=>
  validMilestone(m)&&m.done===false&&validDueDate(m.due_date)?[{project_id:r.id,revision:r.revision,index,title:m.title,due_date:m.due_date}]:[]));
 dates.sort((a,b)=>a.due_date.localeCompare(b.due_date)||a.project_id.localeCompare(b.project_id)||a.index-b.index);
 return {total:dates.length,items:dates.slice(0,8)};
}
const details=r=>({...summary(r),objective:r.objective,next_action:r.next_action,milestones:JSON.parse(r.milestones),artifact:r.artifact_id?{id:r.artifact_id,sha256:r.artifact_sha256}:null});
const source='private_d1_project_library';
const latestQuery=(db,id)=>db.prepare('SELECT * FROM hud_project_revisions WHERE id=? ORDER BY revision DESC LIMIT 1').bind(id);
const latest=(db,id)=>latestQuery(db,id).first();
const ASSIGNMENT_LIMIT=12;
const assignmentQuery=(db,id)=>db.prepare(`SELECT j.id,j.title,j.employee,j.state,j.human_review,j.error_code,
  j.output_sha256,l.linked_at FROM hud_project_assignment_links l
  JOIN hud_cloud_workforce_jobs j ON j.id=l.job_id WHERE l.project_id=?
  ORDER BY CASE WHEN ${archivedObjectiveLinkSql()} THEN 2 WHEN ${settledObjectiveLinkSql()} THEN 1 ELSE 0 END,l.linked_at DESC,j.id LIMIT ${ASSIGNMENT_LIMIT}`).bind(id);
async function linkedAssignments(db,id){return (await assignmentQuery(db,id).all()).results;}
const KNOWLEDGE_LIMIT=24,KNOWLEDGE_KINDS=['decision','requirement','context','risk'];
const knowledgeSource='private_d1_project_knowledge';
const knowledgeQuery=(db,id)=>db.prepare(`SELECT id,revision,kind,title,body,updated_at FROM hud_project_knowledge
 WHERE project_id=? AND deleted_at IS NULL ORDER BY updated_at DESC,id LIMIT ${KNOWLEDGE_LIMIT}`).bind(id);
async function knowledgeRows(db,id){return (await knowledgeQuery(db,id).all()).results;}
export async function changeProjectKnowledge(db,b,now=Date.now()){
 const removing=b?.action==='delete';
 if(!keys(b,removing?'action,base_revision,id,project_id,project_revision':'action,base_revision,body,id,kind,project_id,project_revision,title')||
   !['save','delete'].includes(b.action)||typeof b.project_id!=='string'||!UUID.test(b.project_id)||
   typeof b.id!=='string'||!UUID.test(b.id)||!Number.isSafeInteger(b.project_revision)||b.project_revision<1||
   !Number.isSafeInteger(b.base_revision)||b.base_revision<0||b.base_revision>=10000||
   (removing?b.base_revision<1:!KNOWLEDGE_KINDS.includes(b.kind)||!string(b.title,1,100)||!string(b.body,1,1200)))
  return ret(400,{error:'invalid_project_knowledge'});
 const project=await latest(db,b.project_id);
 if(!project||project.revision!==b.project_revision)return ret(409,{error:'project_revision_conflict'});
 const current=()=>db.prepare('SELECT id,revision,kind,title,body,updated_at,deleted_at FROM hud_project_knowledge WHERE project_id=? AND id=?').bind(b.project_id,b.id).first();
 const old=await current(),same=r=>r&&r.deleted_at===null&&r.revision===b.base_revision+1&&r.kind===b.kind&&r.title===b.title&&r.body===b.body;
 if(!removing&&same(old))return ret(200,{source:knowledgeSource,project_id:b.project_id,project_revision:b.project_revision,notes:await knowledgeRows(db,b.project_id),observed_at:now,duplicate:true});
 if(removing){
  // Retain only a tombstone; delayed browser retries cannot recreate removed content.
  await db.prepare(`UPDATE hud_project_knowledge SET revision=revision+1,title='',body='',deleted_at=?,updated_at=?
    WHERE project_id=? AND id=? AND revision=? AND deleted_at IS NULL
    AND (SELECT MAX(revision) FROM hud_project_revisions WHERE id=?)=?`).bind(now,now,b.project_id,b.id,b.base_revision,b.project_id,b.project_revision).run();
 }else if(b.base_revision===0){
  await db.prepare(`INSERT INTO hud_project_knowledge(project_id,id,revision,kind,title,body,updated_at)
   SELECT ?,?,1,?,?,?,? WHERE (SELECT MAX(revision) FROM hud_project_revisions WHERE id=?)=?
   AND (SELECT COUNT(*) FROM hud_project_knowledge WHERE project_id=? AND deleted_at IS NULL)<?
   AND (SELECT COUNT(*) FROM hud_project_knowledge WHERE project_id=?)<256
   ON CONFLICT DO NOTHING`).bind(b.project_id,b.id,b.kind,b.title,b.body,now,b.project_id,b.project_revision,b.project_id,KNOWLEDGE_LIMIT,b.project_id).run();
 }else{
  await db.prepare(`UPDATE hud_project_knowledge SET revision=revision+1,kind=?,title=?,body=?,updated_at=?
   WHERE project_id=? AND id=? AND revision=? AND deleted_at IS NULL AND (SELECT MAX(revision) FROM hud_project_revisions WHERE id=?)=?`)
   .bind(b.kind,b.title,b.body,now,b.project_id,b.id,b.base_revision,b.project_id,b.project_revision).run();
 }
 const saved=await current(),check=await latest(db,b.project_id);
 if(!check||check.revision!==b.project_revision)return ret(409,{error:'project_revision_conflict'});
 if(removing?!(saved?.deleted_at!==null&&saved?.revision===b.base_revision+1&&!saved.title&&!saved.body):!same(saved))return ret(409,{error:'knowledge_revision_conflict_or_capacity'});
 return ret(200,{source:knowledgeSource,project_id:b.project_id,project_revision:b.project_revision,notes:await knowledgeRows(db,b.project_id),observed_at:now});
}
export const projectReportQuery=(db,id)=>db.prepare(`SELECT kind,report_id,sha256,finished_at,linked_at FROM hud_project_report_links
 WHERE project_id=? ORDER BY linked_at DESC,kind,report_id LIMIT 12`).bind(id);
export async function projectHandoff(db,params,now=Date.now()){
 if([...params.keys()].length!==1||!UUID.test(params.get('id')||''))return ret(400,{error:'invalid_project_query'});
 const id=params.get('id');
 // One transactional read avoids mixing a revised plan with older link state.
 const [p,n,a,f]=await db.batch([latestQuery(db,id),knowledgeQuery(db,id),assignmentQuery(db,id),projectReportQuery(db,id)]);
 const r=p.results?.[0];
 if(!r)return ret(404,{error:'project_not_found'});
 const project=details(r),notes=n.results,assignments=a.results;
 return ret(200,{schema:'rovor.private_project_handoff.v1',observed_at:now,
  usage:'Private owner-entered context and recorded job states only. These notes are not authorization to execute or share. No private information should be sent to providers without explicit approval.',
  project,notes,assignments,tool_reports:f.results});
}
export async function changeProjectAssignment(db,b,now=Date.now()){
 if(!keys(b,'action,base_revision,job_id,project_id')||typeof b.project_id!=='string'||!UUID.test(b.project_id)||
    typeof b.job_id!=='string'||!ID.test(b.job_id)||!Number.isSafeInteger(b.base_revision)||b.base_revision<1||
    !['link','unlink'].includes(b.action))return ret(400,{error:'invalid_assignment_link'});
 const current=await latest(db,b.project_id);
 if(!current||current.revision!==b.base_revision)return ret(409,{error:'project_revision_conflict'});
 if(b.action==='link'){
  // Conditional write prevents capacity races and linking a non-existent job.
  await db.prepare(`INSERT INTO hud_project_assignment_links(project_id,job_id,linked_at)
   SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE id=?)
   AND (SELECT MAX(revision) FROM hud_project_revisions WHERE id=?)=?
   AND (${projectCapacityLinksSql})<?
   ON CONFLICT DO NOTHING`).bind(b.project_id,b.job_id,now,b.job_id,b.project_id,b.base_revision,b.project_id,ASSIGNMENT_LIMIT).run();
 }else{
  await db.prepare(`DELETE FROM hud_project_assignment_links WHERE project_id=? AND job_id=?
   AND (SELECT MAX(revision) FROM hud_project_revisions WHERE id=?)=?`).bind(b.project_id,b.job_id,b.project_id,b.base_revision).run();
 }
 const check=await latest(db,b.project_id);
 if(!check||check.revision!==b.base_revision)return ret(409,{error:'project_revision_conflict'});
 const assignments=await linkedAssignments(db,b.project_id);
 const linked=await db.prepare('SELECT 1 FROM hud_project_assignment_links WHERE project_id=? AND job_id=?').bind(b.project_id,b.job_id).first();
 if(Boolean(linked)!==(b.action==='link'))return ret(409,{error:'assignment_unavailable_or_capacity'});
 return ret(200,{source,project_id:b.project_id,assignments,observed_at:now});
}
// The system-created ROVOR operating project owns its generated public
// brand/site/motion packages. Read the exact existing private archive ledger;
// this is an association, not a second file store or inference call.
async function projectTerminalFiles(db,id){
 const {results}=await db.prepare(`SELECT t.id,t.operation,a.sha256,a.bytes,a.saved_at,${profileSql('t')} AS scene_profile
 FROM hud_public_terminal_tasks_v4 t JOIN hud_public_terminal_archives_v4 a ON a.task_id=t.id AND a.artifact_id=t.artifact_id AND a.sha256=substr(t.artifact_digest,8) AND a.state='saved'
 WHERE t.state='complete' AND ((?='a8c81b20-2dd6-4cf6-a839-881339d22901' AND t.created_at>=(SELECT updated_at FROM hud_project_revisions WHERE id=? AND revision=1))
 OR EXISTS(SELECT 1 FROM hud_project_terminal_links_v4 l WHERE l.project_id=? AND l.task_id=t.id AND l.sha256=a.sha256))
 ORDER BY a.saved_at DESC LIMIT 8`).bind(id,id,id).all();
 return (results||[]).filter(t=>/^[a-f0-9]{32}$/.test(t.id||'')&&HASH.test(t.sha256||'')&&['website_starter_kit','brand_asset_kit','brand_motion_clip','brand_raster_kit','blender_studio_scene'].includes(t.operation)&&Number.isSafeInteger(t.bytes)&&t.bytes>=22&&t.bytes<=(t.operation==='blender_studio_scene'?2097152:131072))
 .map(t=>({id:t.id,operation:t.operation,...(publicProfile(t.scene_profile)?{profile:t.scene_profile}:{}),sha256:t.sha256,bytes:t.bytes,saved_at:t.saved_at,href:'/api/hud/tools/terminal-file/'+t.id+'/'+t.sha256,preview:'/api/hud/tools/terminal-preview/'+t.id+'/'+t.sha256}));
}
export async function readProjects(db,params,now=Date.now(),includeAgenda=false){
 const p=[...params.keys()],id=params.get('id');
 if(p.length>(id?1:0)||p.some(k=>k!=='id')||(id!==null&&!UUID.test(id)))return ret(400,{error:'invalid_project_query'});
 if(id){
  const r=await latest(db,id);if(!r)return ret(404,{error:'project_not_found'});
  const history=(await db.prepare('SELECT revision,stage,updated_at FROM hud_project_revisions WHERE id=? ORDER BY revision DESC LIMIT 12').bind(id).all()).results;
  return ret(200,{source,observed_at:now,project:details(r),history,actions:await readProjectActions(db,id,r.revision).catch(()=>null),assignments:await linkedAssignments(db,id),knowledge:await knowledgeRows(db,id),python_files:await projectPythonFiles(db,id),recovered_files:await projectRecoveredTemplates(db,id),terminal_files:await projectTerminalFiles(db,id),reviewed_business_files:await projectReviewedBusinessFiles(db,id,r.revision).catch(()=>[]),creative_worksheets:await projectCreativeWorksheets(db,id,r.revision,now).catch(()=>[]),...(id===CLIENT_QUOTE_PROJECT?{quote:await clientQuoteTemplateReference(db,id,r.revision).catch(()=>null),media_workbook:await clientMediaWorkbookReference(db,id,r.revision,now).catch(()=>null)}:{}),...(id==='a8c81b20-2dd6-4cf6-a839-881339d22901'?{business_quality:await businessQualityStatus(db),website_preview:await websiteQualityReference(db,await projectWebsitePreviewReference(db,id,now),now),social_content_preview:await websiteQualityReference(db,await projectSocialContentPreviewReference(db,id,now),now),portfolio_preview:await projectPortfolioPreviewReference(db,id,now),motion_portfolio:await projectMotionEdition(db,id),service_catalog:await serviceCatalogReference(db,id,r.revision,now)}:{})});
 }
 const {results}=await db.prepare(`SELECT r.id,r.revision,r.title,r.priority,r.stage,r.updated_at,r.milestones
   FROM hud_project_revisions r JOIN (SELECT id,MAX(revision) revision FROM hud_project_revisions GROUP BY id) h
   ON r.id=h.id AND r.revision=h.revision ORDER BY r.updated_at DESC,r.id DESC LIMIT ${LIMIT}`).all();
 const creative=results.find(r=>r.id==='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1');
 const progress=creative?await readProjectActions(db,creative.id,creative.revision).catch(()=>[]):[];
 const creative_progress=creative&&Array.isArray(progress)&&progress.length===3&&progress.every(x=>['creative-templates','creative-animation','creative-commercial'].includes(x.action)&&Number.isSafeInteger(x.checked_at)&&x.checked_at>0&&x.checked_at<=now&&now-x.checked_at<=900000)?{project_id:creative.id,revision:creative.revision,actions:progress.map(x=>({action:x.action,state:x.state}))}:null;
 const business=results.find(r=>r.id==='a8c81b20-2dd6-4cf6-a839-881339d22901'&&r.stage==='active');
 const businessActions=business?await readProjectActions(db,business.id,business.revision).catch(()=>[]):[];
 const toolchain=businessActions.find(a=>a.action==='business-toolchain'&&a.state==='verified'&&HASH.test(a.artifact_sha256||'')&&Number.isSafeInteger(a.checked_at)&&a.checked_at>0&&a.checked_at<=now&&now-a.checked_at<=900000);
 const business_progress=business&&toolchain?{project_id:business.id,revision:business.revision,toolchain_verified:true,checked_at:toolchain.checked_at}:null;
 const client=results.find(r=>r.id==='1cefd927-4346-4b7e-8fe0-0c84b77a51a1'&&r.stage==='active');
 const clientActions=client?await readProjectActions(db,client.id,client.revision).catch(()=>[]):[];
 const handoff=clientActions.find(a=>a.action==='media-handoff'&&a.state==='verified'&&HASH.test(a.artifact_sha256||'')&&Number.isSafeInteger(a.checked_at)&&a.checked_at>0&&a.checked_at<=now&&now-a.checked_at<=900000);
 const client_progress=client&&handoff?{project_id:client.id,revision:client.revision,media_handoff_verified:true,checked_at:handoff.checked_at}:null;
 return ret(200,{source,observed_at:now,items:results.map(summary),capacity:LIMIT,...(client_progress?{client_progress}:{}),...(creative_progress?{creative_progress}:{}),...(business_progress?{business_progress}:{}),...(results.some(r=>r.id==='a8c81b20-2dd6-4cf6-a839-881339d22901')?{business_quality:await businessQualityStatus(db)}:{}),...(includeAgenda?{deadline_agenda:deadlineAgenda(results)}:{})});
}
// Historical plans require the existing signed-in browser on the native route. No historical file,
 // knowledge, assignment or report contents/links are returned or restored.
export async function readProjectRevision(db,params){
 const names=[...params.keys()].sort().join(','),id=params.get('id'),rev=params.get('revision'),current=params.get('current_revision');
 if(names!=='current_revision,id,revision'||!UUID.test(id||'')||!/^\d{1,5}$/.test(rev||'')||!/^\d{1,5}$/.test(current||'')||
    +rev<1||+current>10000||+rev>=+current)return ret(400,{error:'invalid_project_revision_query'});
 const [p,h]=await db.batch([latestQuery(db,id),db.prepare('SELECT * FROM hud_project_revisions WHERE id=? AND revision=?').bind(id,+rev)]);
 if(p.results?.[0]?.revision!==+current)return ret(409,{error:'project_revision_conflict'});
 const r=h.results?.[0];if(!r)return ret(404,{error:'project_revision_not_found'});
 const {title,objective,next_action,priority,stage,milestones}=details(r);
 return ret(200,{source:'private_d1_project_revision',id,revision:+rev,current_revision:+current,updated_at:r.updated_at,plan:{title,objective,next_action,priority,stage,milestones}});
}
async function verifiedArtifact(db,artifact){
 if(artifact===null)return true;
 if(!keys(artifact,'id,sha256')||!ID.test(artifact.id)||!HASH.test(artifact.sha256))return false;
 const r=await db.prepare("SELECT output,output_sha256 FROM hud_cloud_workforce_jobs WHERE id=? AND state='needs_review'").bind(artifact.id).first();
 if(r?.output_sha256!==artifact.sha256||typeof r.output!=='string'||!r.output.trim()||r.output.length>30000)return false;
 const bytes=new TextEncoder().encode(r.output);
 if(bytes.length>120000)return false;
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 return digest===artifact.sha256;
}
export async function saveProject(db,b,now=Date.now()){
 if(!keys(b,'artifact,base_revision,id,milestones,next_action,objective,priority,request_id,stage,title')||
    typeof b.id!=='string'||typeof b.request_id!=='string'||!UUID.test(b.id)||!UUID.test(b.request_id)||!Number.isSafeInteger(b.base_revision)||b.base_revision<0||b.base_revision>=10000||
    !string(b.title,1,120)||!string(b.objective,1,1200)||!string(b.next_action,0,400)||
    !STAGES.includes(b.stage)||!PRIORITIES.includes(b.priority)||!Array.isArray(b.milestones)||b.milestones.length>8||
    b.milestones.some(x=>!validMilestone(x))||
    (b.base_revision===0&&b.stage!=='draft')||
    (b.artifact!==null&&(!keys(b.artifact,'id,sha256')||typeof b.artifact.id!=='string'||typeof b.artifact.sha256!=='string'||!ID.test(b.artifact.id)||!HASH.test(b.artifact.sha256))))
  return ret(400,{error:'invalid_project'});
 const milestones=JSON.stringify(b.milestones.map(m=>({title:m.title,done:m.done,...(m.due_date?{due_date:m.due_date}:{})})));
 const same=r=>r.revision===b.base_revision+1&&r.title===b.title&&r.objective===b.objective&&r.next_action===b.next_action&&
   r.priority===b.priority&&r.stage===b.stage&&r.milestones===milestones&&r.artifact_id===(b.artifact?.id??null)&&r.artifact_sha256===(b.artifact?.sha256??null);
 const existing=()=>db.prepare('SELECT * FROM hud_project_revisions WHERE id=? AND request_id=?').bind(b.id,b.request_id).first();
 const replay=await existing();
 if(replay)return same(replay)?ret(200,{source,project:details(replay),assignments:await linkedAssignments(db,b.id),knowledge:await knowledgeRows(db,b.id),duplicate:true}):ret(409,{error:'request_id_conflict'});
 if(!await verifiedArtifact(db,b.artifact))return ret(409,{error:'artifact_unverified'});
 // A single atomic conditional insert serializes concurrent edits and enforces
 // the initial project capacity. No UPDATE or DELETE of previous revisions.
 const result=await db.prepare(`INSERT INTO hud_project_revisions
  (id,revision,request_id,title,objective,next_action,priority,stage,milestones,artifact_id,artifact_sha256,updated_at)
  SELECT ?,?,?,?,?,?,?,?,?,?,?,?
  WHERE COALESCE((SELECT MAX(revision) FROM hud_project_revisions WHERE id=?),0)=?
  AND (? > 0 OR (SELECT COUNT(*) FROM hud_project_revisions WHERE revision=1) < ?)
  ON CONFLICT DO NOTHING`).bind(b.id,b.base_revision+1,b.request_id,b.title,b.objective,b.next_action,b.priority,b.stage,milestones,
   b.artifact?.id??null,b.artifact?.sha256??null,now,b.id,b.base_revision,b.base_revision,LIMIT).run();
 const saved=await existing();
 if(saved&&same(saved))return ret(result.meta.changes?201:200,{source,project:details(saved),assignments:await linkedAssignments(db,b.id),knowledge:await knowledgeRows(db,b.id),duplicate:!result.meta.changes});
 if(saved)return ret(409,{error:'request_id_conflict'});
 const current=await latest(db,b.id);
 return ret(409,{error:current||b.base_revision>0?'project_revision_conflict':'project_capacity_reached'});
}

// The owner's ROVOR operating-system directive describes a real active
// project, not a placeholder. When the private library is empty, retain
// one independently deployed employee result as its first actual artifact.
// Never replace an owner-created project, auto-revise a saved plan, queue
// inference, or treat this project record as a completed deliverable.
export async function ensureRovorProjectFromVerifiedWork(db,now=Date.now()){
 if(!Number.isSafeInteger(now)||now<=0)return {state:'invalid_time'};
 if(await db.prepare('SELECT 1 FROM hud_project_revisions LIMIT 1').first())return {state:'existing_project'};
 const active=await db.prepare(`SELECT z.approved_at FROM hud_cloud_workforce_control c JOIN hud_cloud_workforce_series z ON z.id=1
  WHERE c.id=1 AND c.enabled=1 AND z.active=1 AND z.expires_at>?`).bind(now).first();
 if(!Number.isSafeInteger(active?.approved_at)||active.approved_at>now)return {state:'stopped_or_inactive'};
 const candidateSql=`SELECT j.id,j.output_sha256
  FROM hud_github_native_releases r
  JOIN hud_cloud_workforce_jobs j ON j.id=r.job_id AND j.state='needs_review' AND j.human_review<>'failed'
  JOIN hud_github_patch_applied_sources p ON p.job_id=j.id AND p.output_sha256=j.output_sha256 AND p.commit_sha=r.merge_sha
  JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
  JOIN hud_cloud_workforce_jobs w ON w.id='wr-'||j.id AND w.revision=j.output_sha256 AND w.error_code='walter_accepted' AND w.state='needs_review' AND w.human_review<>'failed'
  JOIN hud_hosted_workforce_usage v ON v.job_id=w.id AND v.output_sha256=w.output_sha256 AND v.recorded_at=w.finished_at AND v.cost_usd=0 AND v.tokens_input>0 AND v.tokens_output>0
  WHERE r.state='merged' AND r.deployed_at BETWEEN ? AND ? AND r.deployment_run_id>0
    AND j.created_at>=? AND j.created_at<=?`;
 const candidate=await db.prepare(candidateSql+' ORDER BY r.deployed_at DESC,j.id LIMIT 1').bind(active.approved_at,now,active.approved_at,now).first();
 const artifact=candidate?{id:candidate.id,sha256:candidate.output_sha256}:null;
 if(!artifact||!ID.test(artifact.id)||!HASH.test(artifact.sha256)||!await verifiedArtifact(db,artifact))return {state:'no_verified_work'};
 const id='a8c81b20-2dd6-4cf6-a839-881339d22901',request='a8c81b20-2dd6-4cf6-a839-881339d22902';
 const milestones=JSON.stringify([{title:'First independently reviewed live employee source change',done:true},{title:'Verify free routing and useful account readings across existing providers',done:false},{title:'Verify employee terminal, research, document and project capabilities',done:false},{title:'Complete a client-ready business deliverable through the VPS workforce',done:false}]);
 const add=db.prepare(`INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,artifact_id,artifact_sha256,updated_at)
  SELECT ?,1,?,'ROVOR Digital Operating System','Develop an independently operating ROVOR digital company with the existing VPS, free-only providers, employee tools, private projects, and verifiable business deliverables. Preserve STOP and existing authorized access.',
  'Use actual project-linked tasks to deliver client-ready work and extend verified employee capabilities.','high','draft',?,?,?,?
  WHERE NOT EXISTS(SELECT 1 FROM hud_project_revisions)
   AND EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
   AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at=? AND expires_at>?)
   AND EXISTS(${candidateSql} AND j.id=? AND j.output_sha256=?)
  ON CONFLICT DO NOTHING`).bind(id,request,milestones,artifact.id,artifact.sha256,now,active.approved_at,now,active.approved_at,now,active.approved_at,now,artifact.id,artifact.sha256);
 const link=db.prepare('INSERT INTO hud_project_assignment_links(project_id,job_id,linked_at) SELECT ?,?,? WHERE changes()=1').bind(id,artifact.id,now);
 const result=await db.batch([add,link]);
 if(result[0]?.meta?.changes!==1)return {state:'not_created'};
 if(result[1]?.meta?.changes!==1)throw Error('initial_project_link_unconfirmed');
 return {state:'created'};
}

// Promote the first actual client-onboarding deliverable into an active
// private operations project. This derives from verified completed work,
// not a blank project, user approval fiction, or a new model request.
export const CLIENT_OPERATIONS_PROJECT='1cefd927-4346-4b7e-8fe0-0c84b77a51a1';
// Fixed production diagnostics; do not return SQL errors, IDs, output or hashes.
export const CLIENT_OPERATIONS_ERRORS=Object.freeze(['client_operations_authorization_unconfirmed','client_operations_lookup_unconfirmed','client_operations_candidate_unconfirmed','client_operations_artifact_read_unconfirmed','client_operations_artifact_digest_unconfirmed','client_operations_prepare_unconfirmed','client_operations_batch_unconfirmed','client_operations_readback_unconfirmed','client_operations_link_unconfirmed']);
export async function ensureClientOperationsFromVerifiedWork(db,now=Date.now()){
 if(!Number.isSafeInteger(now)||now<=0)return {state:'invalid_time'};
 const id=CLIENT_OPERATIONS_PROJECT,request='1cefd927-4346-4b7e-8fe0-0c84b77a51a2';
 let phase='authorization';
 try{
 const active=await db.prepare(`SELECT z.approved_at FROM hud_cloud_workforce_control c JOIN hud_cloud_workforce_series z ON z.id=1
  WHERE c.id=1 AND c.enabled=1 AND z.active=1 AND z.approved_at<=? AND z.expires_at>?`).bind(now,now).first();
 if(!active)return {state:'stopped_or_inactive'};
 phase='lookup';const existing=await latest(db,id);if(existing)return {state:'existing_project'};
 // Select only small metadata; read the exact candidate text separately.
 // Never return or bind the full generated output back into a write query.
 const candidateFrom=`FROM hud_cloud_workforce_jobs j
  JOIN hud_pending_typed_work p ON p.job_id=j.id AND p.employee=j.employee AND p.kind=j.kind AND p.source_commit=j.source_commit AND p.state='queued'
  JOIN hud_chat_work_assignments a ON a.job_id=j.id AND a.request_sha256=p.id AND a.session_sha256=p.session_sha256 AND a.approved_at=p.created_at
  JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model
  WHERE j.id LIKE 'gc-chat-task-%' AND j.employee='Jane' AND j.kind='plan' AND j.state='needs_review' AND j.human_review<>'failed'
  AND lower(j.title) LIKE 'prepare a client onboarding checklist for rovor website and video editing services%'
  AND p.series_approved_at<=p.created_at AND j.created_at BETWEEN p.created_at AND p.expires_at AND j.created_at<=? AND j.finished_at BETWEEN j.created_at AND ?
  AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND length(u.request_id)>0 AND u.requested_model=u.provider||'/'||u.actual_model`;
 phase='candidate';const candidates=await db.prepare('SELECT j.id,j.output_sha256 '+candidateFrom+' AND NOT EXISTS(SELECT 1 FROM hud_project_assignment_links l WHERE l.job_id=j.id) ORDER BY j.finished_at DESC,j.id LIMIT 8').bind(now,now).all();
 if(!Array.isArray(candidates.results))throw Error();
 let artifact=null,output=null;
 for(const row of candidates.results){
  if(!ID.test(row.id)||!HASH.test(row.output_sha256))continue;
  phase='artifact_read';const r=await db.prepare("SELECT output,output_sha256 FROM hud_cloud_workforce_jobs WHERE id=? AND output_sha256=? AND state='needs_review' AND human_review<>'failed'").bind(row.id,row.output_sha256).first();
  if(!r||r.output_sha256!==row.output_sha256||typeof r.output!=='string'||!r.output.trim()||r.output.length>30000)continue;
  const bytes=new TextEncoder().encode(r.output);if(bytes.length>120000)continue;
  phase='artifact_digest';const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(digest!==r.output_sha256)continue;
  artifact={id:row.id,sha256:r.output_sha256};output=r.output;break;
 }
 if(!artifact)return {state:candidates.results.length?'artifact_unverified':'no_verified_work'};
 const quality=[/scope|requirements/i,/assets?|materials|files/i,/rights|licen[cs]|permission/i,/revisions?|feedback|changes/i,/deliver|handoff|acceptance/i].every(pattern=>pattern.test(output));
 const milestones=JSON.stringify([{title:quality?'Reusable website and video client onboarding checklist delivered':'Onboarding draft received; completeness still needs work',done:true},{title:'Produce the reusable quote and asset-intake form',done:false},{title:'Build the client delivery and acceptance packet',done:false},{title:'Connect authorized private project assets and handoff workflow',done:false}]);
 const next=quality?'Use Jane’s completed checklist to create the reusable intake form and delivery packet. Keep client work private until separately authorized.':'Complete the missing onboarding sections from Jane’s saved draft, then build the reusable intake form and delivery packet. Keep client work private.';
 phase='prepare';
 const add=db.prepare(`INSERT OR IGNORE INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,artifact_id,artifact_sha256,updated_at)
  SELECT ?,1,?,'Client Delivery Operations','Turn ROVOR website and video services into a repeatable client onboarding and delivery workflow using real private assets, without inventing prices, clients or commitments.',?, 'high','active',?,?,?,?
  ${candidateFrom} AND j.id=? AND j.output_sha256=?
  AND NOT EXISTS(SELECT 1 FROM hud_project_assignment_links l WHERE l.job_id=j.id)
  AND NOT EXISTS(SELECT 1 FROM hud_project_revisions WHERE id=? OR lower(title)='client delivery operations')
  AND (SELECT COUNT(*) FROM hud_project_revisions WHERE revision=1)<?
  AND EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
  AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at=? AND expires_at>?)`)
 .bind(id,request,next,milestones,artifact.id,artifact.sha256,now,now,now,artifact.id,artifact.sha256,id,LIMIT,active.approved_at,now);
 const link=db.prepare(`INSERT OR IGNORE INTO hud_project_assignment_links(project_id,job_id,linked_at)
  SELECT p.id,p.artifact_id,p.updated_at FROM hud_project_revisions p WHERE p.id=? AND p.revision=1 AND p.request_id=? AND p.artifact_id=? AND p.artifact_sha256=? AND p.updated_at=?
  AND EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
  AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at=? AND expires_at>?)`).bind(id,request,artifact.id,artifact.sha256,now,active.approved_at,now);
 phase='batch';const results=await db.batch([add,link]);
 phase='readback';const saved=await latest(db,id),linked=await db.prepare('SELECT 1 FROM hud_project_assignment_links WHERE project_id=? AND job_id=?').bind(id,artifact.id).first();
 if(!saved)return {state:'not_created'};
 if(saved.request_id===request&&saved.artifact_id===artifact.id&&saved.artifact_sha256===artifact.sha256&&!linked){phase='link';throw Error();}
 return {state:results[0]?.meta?.changes===1?'created':'existing_project',project_id:id,checklist_coverage:quality?'complete':'needs_work'};
 }catch{const error='client_operations_'+phase+'_unconfirmed';return {state:'unconfirmed',stage_error:CLIENT_OPERATIONS_ERRORS.includes(error)?error:'client_operations_batch_unconfirmed'};}
}
