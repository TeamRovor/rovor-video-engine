// Private portfolio concept composed from exact stored employee copy and
// the four independently rendered original stock studies. Nothing publishes,
// runs inference, sends client data, or executes model-supplied markup.
import {profileSql} from './blender-profiles.mjs';
import {terminalPreviewFile,verifyTerminalPreview} from './terminal-preview.mjs';
import {terminalArchiveFile} from './terminal-archive.mjs';
import {supervisorReviewProofSql,supervisorQualityFindingSql} from './supervisor-policy.mjs';
import {walterVerdict} from './walter-review-format.mjs';
import {archivedObjectiveLinkSql} from './project-link-capacity.mjs';
export const PORTFOLIO_PROJECT='a8c81b20-2dd6-4cf6-a839-881339d22901';
export const PORTFOLIO_JOB='gc-objective-2e6f5d222b6f0a7eb91a7dbb5f8b2a96d81c54d9';
export const PORTFOLIO_TASK='rovor-original-studio-portfolio-copy-20261228';
const CREATIVE_PROJECT='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1';
const IDS=Object.freeze(['orbital','product_pedestal','editorial_tunnel','product_composite_handoff']);
const LABELS=Object.freeze(['Orbital forms','Product visualization','Editorial environment','2D / 3D compositing']);
const HASH=/^[a-f0-9]{64}$/,SHA=/^[a-f0-9]{40}$/,ID=/^[a-f0-9]{32}$/;
const validTime=n=>Number.isSafeInteger(n)&&n>0;
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===keys;
const clean=(s,min,max)=>typeof s==='string'&&s.length>=min&&s.length<=max&&s.trim()===s&&
 !/[\p{Cc}\p{Cf}<>]/u.test(s)&&!/(?:https?:|www\.|mailto:|javascript:|data:|[\w.+-]+@[\w.-]+\.[a-z]{2,}|[$€£]|\b(?:guarantee(?:d|s)?|award.winning|certified|trusted by|testimonial|best.in.class|proven results|number one|ranked)\b)/i.test(s);
export function parsePortfolioCopy(output){
 if(typeof output!=='string'||output.length>7500||new TextEncoder().encode(output).length>10000)return null;
 let p;try{const f=/^\s*`{3}(?:json)?[ \t]*\r?\n([\s\S]+?)\r?\n`{3}\s*$/i.exec(output);p=JSON.parse(f?f[1]:output);}catch{return null;}
 if(!exact(p,'closing,entries,headline,intro')||!clean(p.headline,8,90)||!clean(p.intro,40,280)||!clean(p.closing,8,140)||
  !Array.isArray(p.entries)||p.entries.length!==4||
  p.entries.some((x,i)=>!exact(x,'alt,caption,id,title')||x.id!==IDS[i]||!clean(x.title,3,80)||!clean(x.caption,35,320)||!clean(x.alt,10,220))||
  new Set(p.entries.map(x=>x.title.toLowerCase())).size!==4)return null;
 // If the model mentions the unconnected application, require explicit
 // uncertainty rather than allowing a claim that it ran.
 const text=[p.headline,p.intro,p.closing,...p.entries.flatMap(x=>[x.title,x.caption,x.alt])].join(' ');
 if(/\bmoho\b/i.test(text)&&!/moho[^.!?]{0,40}(?:not (?:yet )?(?:verified|tested|connected)|unverified)/i.test(text))return null;
 return p;
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const css=`
:root{color-scheme:dark;color:#f3f2ee;background:#0b0d10;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;--muted:#acb2bb;--line:#292f37;--accent:#b9e2ee}
*{box-sizing:border-box}body{margin:0;min-width:0;overflow-wrap:anywhere}main{max-width:1260px;margin:auto;padding:0 clamp(1.2rem,5vw,4rem)}.notice{max-width:1260px;margin:auto;padding:.7rem clamp(1.2rem,5vw,4rem);font-size:.77rem;color:#a8b3bf;border-bottom:1px solid var(--line);letter-spacing:.025em}.notice b{color:#d2e7eb}.brand{display:flex;justify-content:space-between;align-items:center;padding:1.6rem 0;border-bottom:1px solid var(--line);gap:.6rem}.wordmark{font-size:.85rem;letter-spacing:.18em;font-weight:800}.edition{color:var(--muted);font-size:.73rem;letter-spacing:.14em;text-transform:uppercase}
.hero{padding:clamp(3rem,9vw,6rem) 0 clamp(2.4rem,5vw,4rem);max-width:900px}.eyebrow{font-size:.75rem;letter-spacing:.2em;color:var(--accent);text-transform:uppercase;font-weight:700}.hero h1{font-size:clamp(2.65rem,7vw,5.6rem);letter-spacing:-.065em;line-height:1.04;margin:.75rem 0 1.25rem;font-weight:680}.hero p:last-child{font-size:clamp(1rem,2vw,1.25rem);max-width:720px;line-height:1.7;color:var(--muted)}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(.9rem,3vw,2rem);padding-bottom:4rem}.card{min-width:0;border:1px solid var(--line);border-radius:1.1rem;overflow:hidden;background:#14171c}.card img{display:block;width:100%;aspect-ratio:1;object-fit:cover;background:#0f1116}.card:nth-child(4) img{object-fit:contain}.body{padding:clamp(1rem,3.5vw,2rem)}.tag{font-size:.7rem;font-weight:700;color:var(--accent);letter-spacing:.13em;text-transform:uppercase;margin:0}.body h2{font-size:clamp(1.3rem,3vw,2.1rem);letter-spacing:-.035em;margin:.75rem 0}.body p:last-child{font-size:.98rem;color:#b9c0c9;line-height:1.65;margin:0}
.closing{padding:clamp(2rem,6vw,4rem);background:linear-gradient(125deg,#19242a,#14171c);border:1px solid var(--line);border-radius:1.1rem;margin-bottom:3.5rem}.closing h2{font-size:clamp(1.8rem,4vw,3.1rem);letter-spacing:-.045em;margin:0 0 .65rem}.closing p{line-height:1.6;color:var(--muted);margin:0}.footer{display:flex;justify-content:space-between;flex-wrap:wrap;gap:1rem;border-top:1px solid var(--line);padding:1.4rem 0;color:var(--muted);font-size:.78rem}
@media(max-width:640px){.grid{grid-template-columns:1fr}.brand{padding:1.1rem 0}.notice{font-size:.72rem}.hero{padding-top:2.6rem}.edition{letter-spacing:.06em}}
`;
const base64=bytes=>{let str='';for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(str);};
export const MOTION_EDITION_LIMIT=6*1024*1024;
export const MOTION_EDITION_TITLE='ROVOR motion portfolio · original studio edition';
const EDITION=/^motion-edition-[a-f0-9]{32}$/;
const editionCss=' .motion-feature{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:clamp(1.2rem,4vw,3rem);align-items:center;padding:clamp(1rem,3vw,2rem);margin-bottom:clamp(2rem,6vw,4rem);border:1px solid var(--line);border-radius:1.2rem;background:linear-gradient(130deg,#171d22,#101318)}.motion-feature video{display:block;width:100%;aspect-ratio:1;object-fit:contain;border-radius:.8rem;background:#151312}.motion-feature h2{font-size:clamp(1.8rem,4vw,3.3rem);letter-spacing:-.05em;line-height:1.07;margin:.75rem 0}.motion-feature p:last-child{color:var(--muted);line-height:1.65;margin:0}.motion-feature .body{padding:0}.motion-feature .motion-note{font-size:.82rem;color:var(--accent);margin-top:.9rem!important}@media(max-width:640px){.motion-feature{grid-template-columns:1fr}}';
export function renderPortfolio(copy,images,motion=null){
 if(!parsePortfolioCopy(JSON.stringify(copy))||!Array.isArray(images)||images.length!==4||images.some(x=>typeof x!=='string'||x.length>1500000||!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(x)))throw Error('invalid_portfolio_preview');
 if(motion!==null&&(!exact(motion,'poster,video')||typeof motion.poster!=='string'||motion.poster.length>1500000||!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(motion.poster)||typeof motion.video!=='string'||motion.video.length>1400000||!/^data:video\/mp4;base64,[A-Za-z0-9+/]+={0,2}$/.test(motion.video)))throw Error('invalid_motion_edition');
 const film=motion?'<section class="motion-feature" aria-label="Product motion study"><video controls muted playsinline preload="metadata" poster="'+motion.poster+'" aria-label="Silent original product animation"><source src="'+motion.video+'" type="video/mp4">Your browser does not support embedded video.</video><div class="body"><p class="tag">05 / Product motion</p><h2>From still to motion.</h2><p>An original camera study exploring the form, lighting and material of an unbranded product. Built and rendered in Blender as a reusable, editable scene.</p><p class="motion-note">Silent concept film · 2.5 seconds · original studio study</p></div></section>':'';
 const cards=copy.entries.map((e,i)=>'<article class="card"><img width="640" height="640" src="'+images[i]+'" alt="'+esc(e.alt)+'"><div class="body"><p class="tag">0'+(i+1)+' / '+LABELS[i]+'</p><h2>'+esc(e.title)+'</h2><p>'+esc(e.caption)+'</p></div></article>').join('');
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><title>ROVOR Digital — Original studio studies</title><style>'+css+(motion?editionCss:'')+'</style></head><body><aside class="notice"><b>PRIVATE CONCEPT PREVIEW</b> · Original studio studies, not client work. Not published.</aside><main><header class="brand"><span class="wordmark">ROVOR DIGITAL</span><span class="edition">Creative production / studies</span></header><section class="hero"><p class="eyebrow">Selected experiments</p><h1>'+esc(copy.headline)+'</h1><p>'+esc(copy.intro)+'</p></section>'+film+'<section class="grid" aria-label="Original studio studies">'+cards+'</section><section class="closing"><h2>'+esc(copy.closing)+'</h2><p>Concept preview only. No inquiry is sent, and no publication or client delivery has been authorized.</p></section><footer class="footer"><span>ROVOR DIGITAL · Original studio studies</span><span>Blender renders verified · Moho import unverified</span></footer></main></body></html>';
}
const fail=(status,error)=>({status,body:{error}});
async function verifiedCopy(db,project,sha,now){
 if(project!==PORTFOLIO_PROJECT||!HASH.test(sha||'')||!validTime(now))return null;
 const row=await db.prepare(`SELECT j.id,j.output,j.output_sha256,j.source_commit
  FROM hud_cloud_workforce_jobs j JOIN hud_project_objective_assignments a ON a.job_id=j.id AND a.task_id=j.task_id AND a.task_revision=j.revision AND a.source_commit=j.source_commit AND a.project_id=?
  JOIN hud_project_assignment_links l ON l.job_id=j.id AND l.project_id=a.project_id
  JOIN hud_project_revisions p ON p.id=l.project_id AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id)
  JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
  JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
  WHERE j.id=? AND j.task_id=? AND j.employee='Saul' AND j.kind='research' AND j.revision='v2'
   AND j.state='needs_review' AND j.human_review<>'failed' AND j.output_sha256=? AND j.finished_at BETWEEN 1 AND ?
   AND j.started_at BETWEEN j.created_at AND j.finished_at AND length(u.request_id)>0 AND NOT ${archivedObjectiveLinkSql('l')}`).bind(project,PORTFOLIO_JOB,PORTFOLIO_TASK,sha,now).first();
 if(!row||row.id!==PORTFOLIO_JOB||row.output_sha256!==sha||!SHA.test(row.source_commit||'')||typeof row.output!=='string'||row.output.length>7500)return null;
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(row.output))),x=>x.toString(16).padStart(2,'0')).join('');
 return digest===sha?parsePortfolioCopy(row.output):null;
}
async function archiveRefs(db){
 const {results}=await db.prepare(`SELECT t.id,a.sha256,${profileSql('t')} AS profile
  FROM hud_public_terminal_tasks_v4 t JOIN hud_public_terminal_archives_v4 a ON a.task_id=t.id AND a.artifact_id=t.artifact_id AND a.bytes=t.artifact_bytes AND t.artifact_digest='sha256:'||a.sha256 AND a.state='saved'
  JOIN hud_project_terminal_links_v4 l ON l.task_id=t.id AND l.sha256=a.sha256 AND l.project_id=?
  WHERE t.operation='blender_studio_scene' AND t.state='complete' ORDER BY a.saved_at DESC LIMIT 16`).bind(CREATIVE_PROJECT).all();
 if(!Array.isArray(results)||results.length>16)return null;
 const ordered=IDS.map(profile=>results.find(r=>r.profile===profile));
 return ordered.every(r=>r&&ID.test(r.id||'')&&HASH.test(r.sha256||''))?ordered:null;
}
export async function projectPortfolioPreviewReference(db,project,now=Date.now()){
 if(project!==PORTFOLIO_PROJECT)return null;
 try{
  const r=await db.prepare("SELECT output_sha256 FROM hud_cloud_workforce_jobs WHERE id=? AND state='needs_review'").bind(PORTFOLIO_JOB).first();
  if(!HASH.test(r?.output_sha256||'')||!await verifiedCopy(db,project,r.output_sha256,now)||!await archiveRefs(db))return null;
  return {job_id:PORTFOLIO_JOB,sha256:r.output_sha256,href:'/api/hud/projects/website-preview/'+project+'/'+PORTFOLIO_JOB+'/'+r.output_sha256};
 }catch{return null;}
}
export async function projectPortfolioPreview(db,project,sha,now=Date.now(),download=false){
 try{
  const copy=await verifiedCopy(db,project,sha,now),refs=await archiveRefs(db);if(!copy||!refs)return fail(409,'verified_portfolio_unavailable');
  const images=[];let total=0;
  for(const r of refs){
   const response=await terminalPreviewFile(db,r.id,r.sha256);if(!response||response.headers.get('Content-Type')!=='image/png')return fail(409,'verified_portfolio_image_unavailable');
   const bytes=new Uint8Array(await response.arrayBuffer());total+=bytes.length;
   if(bytes.length<33||bytes.length>1048576||total>3145728)return fail(409,'portfolio_image_bounds');
   images.push('data:image/png;base64,'+base64(bytes));
  }
  return new Response(renderPortfolio(copy,images),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Vary':'Authorization, Cookie','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; sandbox",'Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'SAMEORIGIN','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive','X-ROVOR-Output-SHA256':sha,...(download===true?{'Content-Disposition':'attachment; filename="rovor-original-studio-portfolio.html"'}:{})}});
 }catch{return fail(503,'private_portfolio_preview_unavailable');}
}

const editionHash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
const EDITION_RECIPE='rovor-studio-motion-edition-v1';
const noPending=`NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 WHERE state IN ('dispatching','submitted','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_pending_typed_work WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_direct_source_requests WHERE state='waiting')`;
const activeProjects=`JOIN hud_project_revisions cp ON cp.id='${CREATIVE_PROJECT}' AND cp.stage='active' AND cp.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=cp.id)
 JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1
 WHERE p.id='${PORTFOLIO_PROJECT}' AND p.stage='active' AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id)`;
const approvedCopyReview=`SELECT j.output_sha256,w.id AS reviewer_id,w.output AS verdict,w.output_sha256 AS review_sha256
 FROM hud_cloud_workforce_jobs j JOIN hud_supervisor_reviews sr ON sr.parent_job_id=j.id AND sr.parent_output_sha256=j.output_sha256 AND sr.artifact_sha256 IS NULL
 JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id AND w.error_code='walter_accepted'
 WHERE j.id=? AND j.state='needs_review' AND j.human_review<>'failed' AND sr.project_id=? AND sr.project_revision=? AND sr.series_approved_at=?
 AND ${supervisorReviewProofSql('sr')} AND NOT ${supervisorQualityFindingSql('sr')}`;
async function motionArchiveReference(db){
 return db.prepare(`SELECT t.id,a.sha256,t.commit_sha,'product_motion' AS profile FROM hud_public_terminal_tasks_v4 t
 JOIN hud_blender_motion_profiles m ON m.id=t.id
 JOIN hud_public_terminal_archives_v4 a ON a.task_id=t.id AND a.artifact_id=t.artifact_id AND a.bytes=t.artifact_bytes AND t.artifact_digest='sha256:'||a.sha256 AND a.state='saved'
 JOIN hud_project_terminal_links_v4 l ON l.task_id=t.id AND l.sha256=a.sha256 AND l.project_id=?
 WHERE t.operation='blender_studio_scene' AND t.state='complete' LIMIT 1`).bind(CREATIVE_PROJECT).first();
}
const hrefFor=(id,sha)=>'/api/hud/projects/website-preview/'+PORTFOLIO_PROJECT+'/'+id+'/'+sha;
// The existing stills-only preview remains unchanged. The autonomous edition
// is a distinct immutable offline HTML file with exact five saved sources.
export async function maintainMotionPortfolioEdition(env,now=Date.now()){
 const db=env?.DB,commit=env?.ROVOR_HUD_RELEASE_SHA,started=Date.now();
 if(!db||!validTime(now)||!SHA.test(commit||''))return {state:'unavailable',saved:false};
 let stage='scope';
 try{
  if(await db.prepare('SELECT 1 FROM hud_project_motion_portfolio_editions WHERE recipe_version=?').bind(EDITION_RECIPE).first())return {state:'already_saved',saved:false};
  const scope=await db.prepare(`SELECT p.revision,cp.revision AS creative_revision,z.approved_at FROM hud_project_revisions p ${activeProjects}
   AND z.approved_at<=? AND z.expires_at>? AND EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1) AND ${noPending}`).bind(now,now).first();
  if(!scope)return {state:'waiting',saved:false};
  stage='motion_reference';const motion=await motionArchiveReference(db);if(!motion||!ID.test(motion.id||'')||!HASH.test(motion.sha256||'')||!SHA.test(motion.commit_sha||''))return {state:'waiting_for_motion',saved:false};
  stage='copy_review';const review=await db.prepare(approvedCopyReview).bind(PORTFOLIO_JOB,PORTFOLIO_PROJECT,scope.revision,scope.approved_at).first();
  if(!review||!HASH.test(review.output_sha256||'')||!HASH.test(review.review_sha256||'')||typeof review.verdict!=='string'||await editionHash(review.verdict)!==review.review_sha256||walterVerdict(review.verdict)!=='walter_accepted')return {state:'waiting_for_copy_review',saved:false};
  stage='source_references';const copy=await verifiedCopy(db,PORTFOLIO_PROJECT,review.output_sha256,now),refs=await archiveRefs(db);
  if(!copy||!refs)return {state:'source_unverified',saved:false};
  const sourceRefs=[...refs,motion].map(r=>({id:r.id,sha256:r.sha256,profile:r.profile}));
  const id='motion-edition-'+(await editionHash(JSON.stringify([EDITION_RECIPE,review.output_sha256,sourceRefs]))).slice(0,32);
  if(await db.prepare('SELECT 1 FROM hud_project_motion_portfolio_editions WHERE id=? OR recipe_version=?').bind(id,EDITION_RECIPE).first())return {state:'already_saved',saved:false};
  const images=[];let total=0;
  for(const r of refs){
   const response=await terminalPreviewFile(db,r.id,r.sha256);if(!response||response.headers.get('Content-Type')!=='image/png')return {state:'source_unverified',saved:false};
   const bytes=new Uint8Array(await response.arrayBuffer());total+=bytes.length;
   if(bytes.length<33||bytes.length>1048576||total>3145728)return {state:'source_unverified',saved:false};
   images.push('data:image/png;base64,'+base64(bytes));
  }
  stage='motion_bytes';const archive=await terminalArchiveFile(db,motion.id,motion.sha256);if(!archive)return {state:'source_unverified',saved:false};
  const verified=await verifyTerminalPreview(new Uint8Array(await archive.arrayBuffer()),{id:motion.id,operation:'blender_studio_scene',commit:motion.commit_sha,sha:motion.sha256,profile:'product_motion'});
  const poster=verified.inner.get('rovor-product-motion-preview.png'),video=verified.inner.get('rovor-product-motion-silent.mp4');
  if(!poster||!video||poster.length>1048576||video.length>1048576||poster.length<33||video.length<4096)return {state:'source_unverified',saved:false};
  stage='render';const html=renderPortfolio(copy,images,{poster:'data:image/png;base64,'+base64(poster),video:'data:video/mp4;base64,'+base64(video)});
  const bytes=new TextEncoder().encode(html).length,sha=await editionHash(html);if(bytes<1000||bytes>MOTION_EDITION_LIMIT)return {state:'file_bounds',saved:false};
  const savedAt=now+Math.max(0,Date.now()-started);if(!validTime(savedAt))return {state:'unavailable',saved:false};
  // Reconfirm the exact active owner scope, review and all five archive
  // receipts in the insertion. No model, mutable project plan or public site.
  stage='private_save';const result=await db.prepare(`INSERT OR IGNORE INTO hud_project_motion_portfolio_editions
   (id,project_id,project_revision,creative_revision,series_approved_at,recipe_version,source_commit,copy_sha256,reviewer_id,review_sha256,source_refs,title,html,sha256,bytes,saved_at)
   SELECT ?,p.id,p.revision,cp.revision,z.approved_at,?,?,?,?,?,?,?,?,?,?,?
   FROM hud_project_revisions p ${activeProjects}
   AND p.revision=? AND cp.revision=? AND z.approved_at=? AND z.expires_at>?
   AND EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1) AND ${noPending}
   AND EXISTS(SELECT 1 FROM (${approvedCopyReview}) checked WHERE checked.output_sha256=? AND checked.reviewer_id=? AND checked.review_sha256=?)
   AND NOT EXISTS(SELECT 1 FROM json_each(?) x WHERE NOT EXISTS(
    SELECT 1 FROM hud_public_terminal_tasks_v4 t JOIN hud_public_terminal_archives_v4 a ON a.task_id=t.id AND a.artifact_id=t.artifact_id AND a.bytes=t.artifact_bytes AND t.artifact_digest='sha256:'||a.sha256 AND a.state='saved'
    JOIN hud_project_terminal_links_v4 l ON l.task_id=t.id AND l.sha256=a.sha256 AND l.project_id=?
    WHERE t.state='complete' AND t.operation='blender_studio_scene' AND t.id=json_extract(x.value,'$.id') AND a.sha256=json_extract(x.value,'$.sha256') AND ${profileSql('t')}=json_extract(x.value,'$.profile')))`).bind(id,EDITION_RECIPE,commit,review.output_sha256,review.reviewer_id,review.review_sha256,JSON.stringify(sourceRefs),MOTION_EDITION_TITLE,html,sha,bytes,savedAt,scope.revision,scope.creative_revision,scope.approved_at,savedAt,PORTFOLIO_JOB,PORTFOLIO_PROJECT,scope.revision,scope.approved_at,review.output_sha256,review.reviewer_id,review.review_sha256,JSON.stringify(sourceRefs),CREATIVE_PROJECT).run();
  return {state:result.meta?.changes===1?'saved':'admission_changed',saved:result.meta?.changes===1};
 }catch{console.warn('motion_portfolio_unconfirmed:'+stage);return {state:'unconfirmed',saved:false};}
}
export async function projectMotionEdition(db,project){
 if(project!==PORTFOLIO_PROJECT)return null;
 const r=(await db.prepare('SELECT id,title,sha256,bytes,saved_at,copy_sha256,review_sha256,source_refs FROM hud_project_motion_portfolio_editions WHERE project_id=? AND recipe_version=? LIMIT 1').bind(project,EDITION_RECIPE).all()).results?.[0];
 if(!r||!EDITION.test(r.id||'')||r.title!==MOTION_EDITION_TITLE||!HASH.test(r.sha256||'')||!Number.isSafeInteger(r.bytes)||r.bytes<1000||r.bytes>MOTION_EDITION_LIMIT||!validTime(r.saved_at)||!HASH.test(r.copy_sha256||'')||!HASH.test(r.review_sha256||''))return null;
 let refs;try{refs=JSON.parse(r.source_refs);}catch{return null;}
 if(!Array.isArray(refs)||refs.length!==5||refs.some((x,i)=>!exact(x,'id,profile,sha256')||x.profile!==[...IDS,'product_motion'][i]||!ID.test(x.id||'')||!HASH.test(x.sha256||''))||new Set(refs.map(x=>x.id)).size!==5)return null;
 return {id:r.id,title:r.title,sha256:r.sha256,bytes:r.bytes,saved_at:r.saved_at,copy_sha256:r.copy_sha256,review_sha256:r.review_sha256,source_refs:refs,inference_used:false,href:hrefFor(r.id,r.sha256)};
}
export async function motionEditionFile(db,project,id,sha,download=false){
 if(project!==PORTFOLIO_PROJECT||!EDITION.test(id||'')||!HASH.test(sha||''))return fail(400,'invalid_motion_edition_reference');
 try{
  const meta=await projectMotionEdition(db,project);if(!meta||meta.id!==id||meta.sha256!==sha)return fail(404,'motion_edition_not_found');
  const row=await db.prepare('SELECT html FROM hud_project_motion_portfolio_editions WHERE id=? AND sha256=? AND project_id=?').bind(id,sha,project).first();
  if(typeof row?.html!=='string'||new TextEncoder().encode(row.html).length!==meta.bytes||await editionHash(row.html)!==sha)return fail(409,'motion_edition_digest_mismatch');
  return new Response(row.html,{headers:{'Content-Type':'text/html; charset=utf-8','Content-Length':String(meta.bytes),'X-ROVOR-Artifact-SHA256':sha,'Cache-Control':'private, no-store','Vary':'Authorization, Cookie','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; img-src data:; media-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; sandbox",'Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'SAMEORIGIN','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive',...(download===true?{'Content-Disposition':'attachment; filename="rovor-studio-motion-portfolio.html"'}:{})}});
 }catch{return fail(503,'private_motion_edition_unavailable');}
}
