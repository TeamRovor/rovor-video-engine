import {HOSTED_PRIORITY_DAILY} from './attempt-budget.mjs';
import {HOSTED_BACKGROUND_DAILY} from './attempt-budget.mjs';
// One reusable, useful local website launch asset after the actual private
// employee website draft exists. This invokes the real existing public
// research tool; a model is never asked to pretend it browsed.
import {projectWebsitePreviewReference,WEBSITE_PREVIEW_PROJECT as PROJECT} from './project-website-preview.mjs';
import {collectPublicResearch,publicResearchPrompt} from './public-research.mjs';
import {queueBusinessLandingDraft} from './native-python.mjs';
import {BUSINESS_LANDING_JOB} from './native-python-tools.mjs';
import {SOCIAL_CONTENT_COPY_JOB,SOCIAL_CONTENT_COPY_TASK,WEBSITE_COPY_DISCLAIMER} from './project-website-preview.mjs';
const ID='gc-biz-local-website-seo-kit-v1',DAY=86400000;
export async function queueBusinessResearchNext(env,now=Date.now(),send=fetch){
 const db=env.DB;if(!Number.isSafeInteger(now)||now<=0)return false;
 if(await db.prepare('SELECT 1 FROM hud_cloud_workforce_jobs WHERE id=?').bind(ID).first()){
  await db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=?,error_code='business_project_closed' WHERE id=? AND state='queued' AND NOT EXISTS(SELECT 1 FROM hud_project_revisions p WHERE p.id=? AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id) AND p.stage<>'closed')`).bind(now,ID,PROJECT).run();return queueInquiryResponseKit(env,now);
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
  AND ((SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE started_at>=?)+(SELECT COUNT(*) FROM (SELECT rejected_at FROM hud_hosted_workforce_rejections WHERE rerouted=1 UNION ALL SELECT rejected_at FROM hud_hosted_retry_history) WHERE rejected_at>=?))<${HOSTED_PRIORITY_DAILY}`)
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
 AND ((SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE started_at>=?)+(SELECT COUNT(*) FROM (SELECT rejected_at FROM hud_hosted_workforce_rejections WHERE rerouted=1 UNION ALL SELECT rejected_at FROM hud_hosted_retry_history) WHERE rejected_at>=?))<${HOSTED_PRIORITY_DAILY}`)
 .bind(ID,'rovor-local-website-seo-kit-v1',prompt,series.source_commit,'v2',at,series.approved_at,series.source_commit,at,PROJECT,p.revision,PROJECT,at-120000,at,PROJECT,at-DAY,at-DAY);
 const r=await db.batch([insert,db.prepare('INSERT INTO hud_project_assignment_links(project_id,job_id,linked_at) SELECT ?,?,? WHERE changes()=1').bind(PROJECT,ID,at)]);
 if(r[0]?.meta?.changes!==1)return false;if(r[1]?.meta?.changes!==1)throw Error('business_research_link_unconfirmed');return true;
}

// The website and SEO delivery kits do not handle replying to new inbound
// inquiries. Create one distinct private editable sales asset, never outreach.
// The real prior receipt and linked project gate it; no previous output,
// private project content, prospect details or credentials are sent.
export const INQUIRY_KIT_ID='gc-biz-inquiry-response-kit-v1';
const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,'0')).join('');
export async function queueInquiryResponseKit(env,now=Date.now()){
 const db=env.DB;if(!Number.isSafeInteger(now)||now<=0)return false;
 if(await db.prepare('SELECT 1 FROM hud_cloud_workforce_jobs WHERE id=?').bind(INQUIRY_KIT_ID).first()){
  await db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=?,error_code='business_project_closed' WHERE id=? AND state='queued' AND NOT EXISTS(SELECT 1 FROM hud_project_revisions p WHERE p.id=? AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id) AND p.stage<>'closed')`).bind(now,INQUIRY_KIT_ID,PROJECT).run();if(await queueBusinessLandingDraft(env,now))return true;return queueSocialContentCopy(env,now);
 }
 const row=await db.prepare(`SELECT j.output,j.output_sha256,p.revision,z.source_commit,z.approved_at FROM hud_cloud_workforce_jobs j
 JOIN hud_project_assignment_links l ON l.job_id=j.id AND l.project_id=?
 JOIN hud_project_revisions p ON p.id=l.project_id AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id) AND p.stage<>'closed'
 JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND length(u.request_id)>0
 JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at>0 AND c.authorized_at<=u.recorded_at
 JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at<=? AND z.expires_at>?
 WHERE j.id=? AND j.state='needs_review' AND j.human_review<>'failed' AND EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)`).bind(PROJECT,now,now,ID).first();
 if(!row||typeof row.output!=='string'||!row.output.trim()||row.output.length>12000||! /^[a-f0-9]{64}$/.test(row.output_sha256||'')||await hash(row.output)!==row.output_sha256)return false;
 const prompt='Create a directly usable ROVOR Digital inbound inquiry response kit, for the real public inquiry categories observed on https://www.rovordigital.com/ on 2026-12-26 UTC: Website, Branding, Social & content, Advertising & local presence, Customer experience, Complete digital renovation, Not sure yet. This fills the pre-quote gap before the existing client intake and delivery templates, not a generic strategy report. Return seven short copy-ready first response messages, each for its exact category, with one or two relevant qualification questions per message, a short common follow-up template and a compact lead tracking table with blank editable fields. Use clear headings and natural language; keep each message ready to personalize with placeholders. No invented customers, contact records, prices, deadlines, guarantees, results, client facts or outreach. Nothing is sent or published. No private project text or previous employee output is supplied.';
 const sql=db.prepare(`INSERT OR IGNORE INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
 SELECT ?,?,'Saul','plan','Create the ROVOR client inquiry response kit',?,?,?,?,'queued','not_recorded'
 WHERE EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at=? AND source_commit=? AND expires_at>?)
 AND EXISTS(SELECT 1 FROM hud_project_revisions WHERE id=? AND revision=? AND stage<>'closed' AND revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=?))
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs j JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND length(u.request_id)>0 WHERE j.id=? AND j.output_sha256=? AND j.state='needs_review' AND j.human_review<>'failed')
 AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)
 AND NOT EXISTS(SELECT 1 FROM hud_pending_typed_work WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_direct_source_requests WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
 AND (SELECT COUNT(*) FROM hud_project_assignment_links WHERE project_id=?)<12
 AND ((SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE started_at>=?)+(SELECT COUNT(*) FROM (SELECT rejected_at FROM hud_hosted_workforce_rejections WHERE rerouted=1 UNION ALL SELECT rejected_at FROM hud_hosted_retry_history) WHERE rejected_at>=?))<${HOSTED_BACKGROUND_DAILY}`)
 .bind(INQUIRY_KIT_ID,'rovor-inquiry-response-kit-v1',prompt,row.source_commit,row.output_sha256,now,row.approved_at,row.source_commit,now,PROJECT,row.revision,PROJECT,ID,row.output_sha256,now-120000,now,PROJECT,now-DAY,now-DAY);
 const r=await db.batch([sql,db.prepare('INSERT INTO hud_project_assignment_links(project_id,job_id,linked_at) SELECT ?,?,? WHERE changes()=1').bind(PROJECT,INQUIRY_KIT_ID,now)]);
 if(r[0]?.meta?.changes!==1)return false;if(r[1]?.meta?.changes!==1)throw Error('inquiry_kit_link_unconfirmed');return true;
}

// A different, bounded copy-writing task after the native HTML tool call
// definitively returned an invalid receipt. Never replay or alter that attempt.
// Rendering is deterministic; no generated Python is needed for this artifact.
export async function queueSocialContentCopy(env,now=Date.now()){
 const db=env.DB;if(!Number.isSafeInteger(now)||now<=0)return false;
 const existing=await db.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').bind(SOCIAL_CONTENT_COPY_JOB).first();
 if(existing){
  await db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=?,error_code='business_project_closed' WHERE id=? AND state='queued' AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_claims c WHERE c.job_id=hud_cloud_workforce_jobs.id) AND NOT EXISTS(SELECT 1 FROM hud_project_revisions p WHERE p.id=? AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id) AND p.stage<>'closed')`).bind(now,SOCIAL_CONTENT_COPY_JOB,PROJECT).run();
  return false;
 }
 const prior=await db.prepare(`SELECT j.output,j.output_sha256,p.revision,z.source_commit,z.approved_at
 FROM hud_cloud_workforce_jobs j
 JOIN hud_project_assignment_links l ON l.job_id=j.id AND l.project_id=?
 JOIN hud_project_revisions p ON p.id=l.project_id AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id) AND p.stage<>'closed'
 JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND length(u.request_id)>0
 JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at>0 AND c.authorized_at<=u.recorded_at
 JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at<=? AND z.expires_at>?
 WHERE j.id=? AND j.state='needs_review' AND j.human_review<>'failed' AND EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs f JOIN hud_project_assignment_links fl ON fl.job_id=f.id AND fl.project_id=?
 JOIN hud_hosted_workforce_claims fc ON fc.job_id=f.id AND fc.authorized_at>0 AND fc.authorized_at<=f.finished_at
 WHERE f.id=? AND f.state='failed' AND f.error_code='invalid_receipt' AND f.output IS NULL AND f.output_sha256 IS NULL AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage fu WHERE fu.job_id=f.id))`).bind(PROJECT,now,now,INQUIRY_KIT_ID,PROJECT,BUSINESS_LANDING_JOB).first();
 if(!prior||typeof prior.output!=='string'||!prior.output.trim()||prior.output.length>12000||! /^[a-f0-9]{64}$/.test(prior.output_sha256||'')||await hash(prior.output)!==prior.output_sha256)return false;
 const prompt='Write complete copy for a private ROVOR Digital Social & content service landing page, NOT code and not a strategy report. Public business context: ROVOR helps businesses with websites, branding, social content and customer systems. Give a clear value-focused headline explicitly using Social & content, a concise subheadline, three distinct service/process sections with descriptions, and a short invitation to discuss a project. Do not invent clients, results, guarantees, numbers, deadlines, prices, offers, or services beyond these facts. No links or contact details, no publication. RETURN ONLY a JSON object with exactly these keys: version (number 1), headline (max 100 characters), subheadline (max 220), services (array of three objects with title max 60 and description max 240), cta (max 52), disclaimer (exactly '+JSON.stringify(WEBSITE_COPY_DISCLAIMER)+'). No Markdown. Each service object must have exactly title and description. This copy will be deterministically rendered as a responsive editable HTML draft, never published.';
 const insert=db.prepare(`INSERT OR IGNORE INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
 SELECT ?,?,'Jane','plan','Create a Social & content service landing-page copy package',?,?,?,?,'queued','not_recorded'
 WHERE EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at=? AND source_commit=? AND expires_at>?)
 AND EXISTS(SELECT 1 FROM hud_project_revisions WHERE id=? AND revision=? AND stage<>'closed' AND revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=?))
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs j JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 WHERE j.id=? AND j.output_sha256=? AND j.state='needs_review' AND j.human_review<>'failed')
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs f JOIN hud_project_assignment_links fl ON fl.job_id=f.id AND fl.project_id=? JOIN hud_hosted_workforce_claims fc ON fc.job_id=f.id AND fc.authorized_at>0 AND fc.authorized_at<=f.finished_at WHERE f.id=? AND f.state='failed' AND f.error_code='invalid_receipt' AND f.output IS NULL AND f.output_sha256 IS NULL AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage fu WHERE fu.job_id=f.id))
 AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)
 AND NOT EXISTS(SELECT 1 FROM hud_pending_typed_work WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_direct_source_requests WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
 AND (SELECT COUNT(*) FROM hud_project_assignment_links WHERE project_id=?)<11
 AND ((SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE started_at>=?)+(SELECT COUNT(*) FROM (SELECT rejected_at FROM hud_hosted_workforce_rejections WHERE rerouted=1 UNION ALL SELECT rejected_at FROM hud_hosted_retry_history) WHERE rejected_at>=?))<${HOSTED_BACKGROUND_DAILY}`)
 .bind(SOCIAL_CONTENT_COPY_JOB,SOCIAL_CONTENT_COPY_TASK,prompt,prior.source_commit,'v2',now,prior.approved_at,prior.source_commit,now,PROJECT,prior.revision,PROJECT,INQUIRY_KIT_ID,prior.output_sha256,PROJECT,BUSINESS_LANDING_JOB,now-120000,now,PROJECT,now-DAY,now-DAY);
 const results=await db.batch([insert,db.prepare('INSERT INTO hud_project_assignment_links(project_id,job_id,linked_at) SELECT ?,?,? WHERE changes()=1').bind(PROJECT,SOCIAL_CONTENT_COPY_JOB,now)]);
 if(results[0]?.meta?.changes!==1)return false;if(results[1]?.meta?.changes!==1)throw Error('social_content_copy_link_unconfirmed');return true;
}
