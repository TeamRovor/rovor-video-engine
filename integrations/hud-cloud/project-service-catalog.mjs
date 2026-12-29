import {serviceHtmlQualityRule} from './supervisor-quality.mjs';
// Derived commercial deliverable: the four independently accepted service
// pages are assembled, not regenerated. Read-only over the existing files;
// no new queue, persistent state, publication, provider call or user data.
import {serviceCoverageLabels} from './service-coverage-opportunities.mjs';
import {publicServiceLabel,reflowPublicServiceHtml} from './service-page-renderer.mjs';
import {nativePythonFile} from './native-python.mjs';
import {recoveredServiceReview,failedArtifactRecoveryFile} from './failed-artifact-recovery.mjs';
import {servicePageRecoveryRecipe} from './service-page-recovery.mjs';
import {supervisorReviewProofSql,supervisorQualityFindingSql} from './supervisor-policy.mjs';
import {walterVerdict,walterReviewFormat} from './walter-review-format.mjs';
export const SERVICE_CATALOG_PROJECT='a8c81b20-2dd6-4cf6-a839-881339d22901';
const VERSION='service-catalog-v1',HASH=/^[a-f0-9]{64}$/,ID=/^[a-f0-9]{32}$/;
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const enc=new TextEncoder(),digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
// Keep the reference's exact visible content but strip all authored attributes
// and presentation with the same trusted service-page sanitization already
// used by native recovery. Never embed the original document or execute it.
export function catalogServiceBody(html,key){
 const safe=reflowPublicServiceHtml(html,'service-coverage-'+key+'-v1');if(!safe)return null;
 const body=/<body><main><p class="mark">ROVOR DIGITAL<\/p><p class="service">[^<]*<\/p>([\s\S]+)<footer>Private working page\. Terms and approvals remain subject to the project brief\.<\/footer><\/main><\/body><\/html>$/.exec(safe)?.[1];
 if(typeof body!=='string'||/<(?:script|iframe|object|embed|form|style|link|svg|img|video|audio|input|button)\b|<[^>]+\s(?:href|src|on\w+)\s*=/i.test(body))return null;
 // A trusted page can already contain its own masthead/footer. Retain all
 // substantive sections and copy; remove only the exact repeated chrome.
 return body.replace(/<p>ROVOR DIGITAL<\/p>/g,'').replace(/<p>(?:Branding|Advertising &amp; local presence|Customer experience|Complete digital renovation) · Private working page<\/p>/g,'').replace(/<footer>Private working page\. Terms and approvals remain subject to the project brief\.<\/footer>/g,'').replace(/<\/?main>/g,'');
}
export function renderServiceCatalog(entries){
 if(!Array.isArray(entries)||entries.length!==serviceCoverageLabels.length)return null;
 const sections=entries.map((e,i)=>{const spec=serviceCoverageLabels[i];if(e?.key!==spec.key||!HASH.test(e.sha256||''))return null;const body=catalogServiceBody(e.html,spec.key);return body?{...spec,body}:null;});
 if(sections.some(s=>!s))return null;
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ROVOR Digital | Service catalog</title><style>*{box-sizing:border-box}html{background:#111821;color:#f0f4f8;font:16px system-ui,sans-serif;scroll-behavior:smooth}body{margin:0}main{max-width:1020px;margin:auto;padding:clamp(20px,5vw,64px)}.mast{padding:40px 0 32px;border-bottom:1px solid #365264}.mark{color:#a8dcff;letter-spacing:.17em;font-size:12px;font-weight:700}.mast h1{font-size:clamp(44px,8vw,84px);margin:16px 0;letter-spacing:-.06em;line-height:1.04}.mast p{max-width:660px;font-size:18px}.nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:10px;margin:24px 0 40px}.nav a{padding:18px;min-height:58px;background:#1b2a39;border:1px solid #37546a;border-radius:12px;color:#d7ebfb;text-decoration:none;font-weight:650}.nav a:focus-visible{outline:3px solid #a8dcff}.service{margin:20px 0 32px;padding:clamp(20px,4vw,40px);border:1px solid #385165;border-radius:20px;background:#17232f;scroll-margin-top:12px}.service>h2{margin:0 0 18px;color:#a8dcff;font-size:clamp(24px,4vw,36px);letter-spacing:-.04em}.service h1{font-size:clamp(26px,4vw,44px);letter-spacing:-.04em;line-height:1.13;margin:22px 0 12px}.service h2:not(:first-child),.service h3{font-size:19px;color:#e3f1fc;margin:24px 0 8px}p,li{color:#c6d5df;line-height:1.68}table{width:100%;border-collapse:collapse}th,td{border:1px solid #41566a;padding:8px;text-align:left}footer{border-top:1px solid #365264;color:#a5b7c8;padding:22px 0;font-size:13px}@media print{html{background:#fff;color:#142132}.service{background:#fff;border:1px solid #c5d1db;break-inside:avoid}.service h1,.service h2,.service h3,p,li,footer,.mark{color:#142132}.nav a{background:#fff;color:#142132}}@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}</style></head><body><main><header class="mast"><div class="mark">ROVOR DIGITAL</div><h1>Explore our services.</h1><p>Four service offerings in one editable presentation, compiled from independently reviewed private project pages.</p></header><nav class="nav" aria-label="Services">'+sections.map(s=>'<a href="#'+s.key+'">'+esc(s.label)+'</a>').join('')+'</nav>'+sections.map(s=>'<article class="service" id="'+s.key+'"><h2>'+esc(s.label)+'</h2>'+s.body+'</article>').join('')+'<footer>Private working catalog. Scope, terms, availability and publication remain separate decisions.</footer></main></body></html>';
}
async function nativeSource(db,project,revision,task,now){
 const row=await db.prepare(`SELECT n.id,x.artifact_sha256 sha256,j.prompt,w.output review_output,w.output_sha256 review_sha256
 FROM hud_project_objective_assignments a JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id AND j.task_id=a.task_id AND j.source_commit=a.source_commit AND j.revision=a.task_revision
 JOIN hud_project_assignment_links l ON l.job_id=j.id AND l.project_id=a.project_id
 JOIN hud_native_python_requests n ON n.job_id=j.id AND n.project_id=a.project_id AND n.project_revision=a.project_revision AND n.series_approved_at=a.series_approved_at AND n.artifact_type='html'
 JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='complete'
 JOIN hud_supervisor_reviews sr ON sr.parent_job_id=j.id AND sr.parent_output_sha256=j.output_sha256 AND sr.artifact_sha256=x.artifact_sha256 AND sr.project_id=a.project_id AND sr.project_revision=a.project_revision AND sr.series_approved_at=a.series_approved_at
 JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id AND w.error_code='walter_accepted'
 JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND u.provider=sr.parent_provider
 JOIN hud_hosted_workforce_claims cl ON cl.job_id=j.id AND cl.provider=u.provider AND cl.route=u.requested_model AND cl.actual_model=u.actual_model AND cl.authorized_at BETWEEN 1 AND u.recorded_at
 WHERE a.project_id=? AND a.project_revision=? AND a.task_id=? AND a.task_revision='v2' AND a.canonical_job_id=j.id AND a.objective='win-qualified-clients' AND j.state='needs_review' AND j.human_review<>'failed' AND w.finished_at<=? AND ${supervisorReviewProofSql('sr')} AND NOT ${supervisorQualityFindingSql('sr')}`).bind(project,revision,task,now).first();
 if(!row||!ID.test(row.id||'')||!HASH.test(row.sha256||'')||!HASH.test(row.review_sha256||'')||typeof row.review_output!=='string'||await digest(row.review_output)!==row.review_sha256||walterVerdict(row.review_output)!=='walter_accepted'||!['exact_accept','accept_normalizable'].includes(walterReviewFormat(row.review_output)))return null;
 let brief;try{brief=JSON.parse(row.prompt).brief;}catch{return null;}
 const spec=serviceCoverageLabels.find(s=>'service-coverage-'+s.key+'-v1'===task);if(!spec||publicServiceLabel(brief)!==spec.label)return null;
 const file=await nativePythonFile(db,row.id,row.sha256,true,now);if(!file)return null;
 const html=await file.text();return await digest(html)===row.sha256&&!serviceHtmlQualityRule(task,brief,html)?{key:spec.key,sha256:row.sha256,html}:null;
}
export async function serviceCatalog(db,project,revision,now=Date.now()){
 if(project!==SERVICE_CATALOG_PROJECT||!Number.isSafeInteger(revision)||revision<1||!Number.isSafeInteger(now)||now<=0)return null;
 try{
  const active=await db.prepare('SELECT 1 ok FROM hud_project_revisions p WHERE p.id=? AND p.revision=? AND p.stage=\'active\' AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id)').bind(project,revision).first();if(!active)return null;
  const sources=[];
  for(const spec of serviceCoverageLabels){
   const task='service-coverage-'+spec.key+'-v1';let source=await nativeSource(db,project,revision,task,now);
   if(!source){const row=await db.prepare("SELECT id,sha256,task_id,recipe_version FROM hud_project_failed_artifact_recoveries WHERE task_id=? AND task_revision='v2' AND artifact_type='html' AND project_id=? AND project_revision=? AND saved_at<=?").bind(task,project,revision,now).first();
    const recipe=row&&servicePageRecoveryRecipe(row.task_id,row.recipe_version);if(!recipe||!ID.test(row.id||'')||!HASH.test(row.sha256||''))return null;
    const reviewed=await recoveredServiceReview(db,row,recipe);if(!reviewed?.verified||reviewed.verdict!=='walter_accepted')return null;
    const file=await failedArtifactRecoveryFile(db,row.id,row.sha256,true);if(!file)return null;const html=await file.text();if(await digest(html)!==row.sha256)return null;source={key:spec.key,sha256:row.sha256,html};}
   sources.push(source);
  }
  const html=renderServiceCatalog(sources),bytes=html?enc.encode(html):null;if(!bytes||bytes.length<1000||bytes.length>40000)return null;
  const sha256=await digest(html),id=VERSION+'-'+sha256.slice(0,32),href='/api/hud/projects/website-preview/'+project+'/'+id+'/'+sha256;
  return {ref:{id,sha256,bytes:bytes.length,href,source_count:sources.length,source_refs:sources.map(({key,sha256})=>({key,sha256})),revision},bytes};
 }catch{return null;}
}
export async function serviceCatalogReference(db,project,revision,now){return (await serviceCatalog(db,project,revision,now))?.ref??null;}
export async function serviceCatalogFile(db,project,id,sha,now,download=false){
 if(project!==SERVICE_CATALOG_PROJECT||typeof id!=='string'||!/^service-catalog-v1-[a-f0-9]{32}$/.test(id)||!HASH.test(sha||''))return null;
 const p=await db.prepare('SELECT revision FROM hud_project_revisions WHERE id=? ORDER BY revision DESC LIMIT 1').bind(project).first(),catalog=p&&await serviceCatalog(db,project,p.revision,now);
 if(!catalog||catalog.ref.id!==id||catalog.ref.sha256!==sha)return null;
 return new Response(catalog.bytes,{headers:{'Content-Type':'text/html; charset=utf-8','Content-Disposition':(download?'attachment':'inline')+'; filename="rovor-service-catalog.html"','X-ROVOR-Artifact-SHA256':sha,'Cache-Control':'private, no-store','Vary':'Authorization, Cookie','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'; sandbox",'X-Frame-Options':'DENY','Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive'}});
}
