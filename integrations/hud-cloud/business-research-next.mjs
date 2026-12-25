// One reusable, useful local website launch asset after the actual private
// employee website draft exists. This invokes the real existing public
// research tool; a model is never asked to pretend it browsed.
import {projectWebsitePreviewReference,WEBSITE_PREVIEW_PROJECT as PROJECT} from './project-website-preview.mjs';
import {collectPublicResearch,publicResearchPrompt} from './public-research.mjs';
const ID='gc-biz-local-website-seo-kit-v1',DAY=86400000;
export async function queueBusinessResearchNext(env,now=Date.now(),send=fetch){
 const db=env.DB;if(!Number.isSafeInteger(now)||now<=0)return false;
 if(await db.prepare('SELECT 1 FROM hud_cloud_workforce_jobs WHERE id=?').bind(ID).first()){
  await db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=?,error_code='business_project_closed' WHERE id=? AND state='queued' AND NOT EXISTS(SELECT 1 FROM hud_project_revisions p WHERE p.id=? AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id) AND p.stage<>'closed')`).bind(now,ID,PROJECT).run();return false;
 }
 const p=await db.prepare('SELECT revision,stage FROM hud_project_revisions WHERE id=? ORDER BY revision DESC LIMIT 1').bind(PROJECT).first();
 const series=await db.prepare('SELECT approved_at,source_commit FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at<=? AND expires_at>?').bind(now,now).first();
 if(!p||p.stage==='closed'||!series)return false;
 const allowed=async at=>!!await db.prepare(`SELECT 1 WHERE
  EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
  AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at=? AND source_commit=? AND expires_at>?)
  AND EXISTS(SELECT 1 FROM hud_project_revisions WHERE id=? AND revision=? AND stage<>'closed' AND revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=?))
  AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)
  AND NOT EXISTS(SELECT 1 FROM hud_pending_typed_work WHERE state='waiting')
  AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
  AND (SELECT COUNT(*) FROM hud_project_assignment_links WHERE project_id=?)<12
  AND ((SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE started_at>=?)+(SELECT COUNT(*) FROM (SELECT rejected_at FROM hud_hosted_workforce_rejections WHERE rerouted=1 UNION ALL SELECT rejected_at FROM hud_hosted_retry_history) WHERE rejected_at>=?))<48`)
  .bind(series.approved_at,series.source_commit,at,PROJECT,p.revision,PROJECT,at-120000,at,PROJECT,at-DAY,at-DAY).first();
 if(!await allowed(now)||!await projectWebsitePreviewReference(db,PROJECT,now))return false;
 const start=Date.now(),clock=()=>now+Math.max(0,Date.now()-start);
 const receipt=await collectPublicResearch(db,'local-seo',{now,clock,allowed:()=>allowed(clock()),send});
 const evidence=publicResearchPrompt(receipt);
 if(!evidence||!await allowed(clock()))return false;
 const at=clock(),prompt='Create a reusable local-business website SEO launch kit ROVOR can actually hand to a delivery team. Use the attached verified public Google source. Provide an editable LocalBusiness JSON-LD template with clearly marked unknown business fields, a checklist of verified content/launch inputs, a validation workflow, and what the client must approve. Do not invent business details, opening hours, reviews, ranking gains, customers, prices, or claims of completed testing. No outreach, deployment or external links other than the verified source. Return the complete usable template and checklist, not advice to make them later.'+evidence;
 if(prompt.length>4000)return false;
 const insert=db.prepare(`INSERT OR IGNORE INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
 SELECT ?,?,'Hank','research','Create a source-verified local website SEO delivery kit',?,?,?,?,'queued','not_recorded'
 WHERE EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at=? AND source_commit=? AND expires_at>?)
 AND EXISTS(SELECT 1 FROM hud_project_revisions WHERE id=? AND revision=? AND stage<>'closed' AND revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=?))
 AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)
 AND NOT EXISTS(SELECT 1 FROM hud_pending_typed_work WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
 AND (SELECT COUNT(*) FROM hud_project_assignment_links WHERE project_id=?)<12
 AND ((SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE started_at>=?)+(SELECT COUNT(*) FROM (SELECT rejected_at FROM hud_hosted_workforce_rejections WHERE rerouted=1 UNION ALL SELECT rejected_at FROM hud_hosted_retry_history) WHERE rejected_at>=?))<48`)
 .bind(ID,'rovor-local-website-seo-kit-v1',prompt,series.source_commit,'v2',at,series.approved_at,series.source_commit,at,PROJECT,p.revision,PROJECT,at-120000,at,PROJECT,at-DAY,at-DAY);
 const r=await db.batch([insert,db.prepare('INSERT INTO hud_project_assignment_links(project_id,job_id,linked_at) SELECT ?,?,? WHERE changes()=1').bind(PROJECT,ID,at)]);
 if(r[0]?.meta?.changes!==1)return false;if(r[1]?.meta?.changes!==1)throw Error('business_research_link_unconfirmed');return true;
}
