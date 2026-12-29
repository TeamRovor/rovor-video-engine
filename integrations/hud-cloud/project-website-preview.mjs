import {PORTFOLIO_JOB,projectPortfolioPreview} from './project-portfolio-preview.mjs';
// Private static presentation of one existing project-linked employee result.
// Never creates a public website, contacts anyone, runs inference, or mutates
// the source job. A valid schema proves structure, not the truth of the copy.
export const WEBSITE_PREVIEW_PROJECT='a8c81b20-2dd6-4cf6-a839-881339d22901';
export const WEBSITE_PREVIEW_JOB='gc-biz-client-website-copy-v1';
export const WEBSITE_PREVIEW_REPAIR_JOB='gc-biz-client-website-copy-schema-v1';
export const WEBSITE_PREVIEW_REPAIR_TASK='rovor-website-copy-schema-v1';
export const WEBSITE_PREVIEW_TASK='rovor-website-copy-package-v1';
export const SOCIAL_CONTENT_COPY_JOB='gc-biz-social-content-copy-v1';
export const SOCIAL_CONTENT_COPY_TASK='rovor-social-content-copy-v1';
export const WEBSITE_COPY_DISCLAIMER='Draft preview only. Scope, price and timeline are not agreed.';
const HASH=/^[a-f0-9]{64}$/,SOURCE=/^[a-f0-9]{40}$/;
const encoder=new TextEncoder();
const ret=(status,error)=>({status,body:{error}});
const exact=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===keys;
const safe=(s,max)=>typeof s==='string'&&s.length>=1&&s.length<=max&&s===s.trim()&&
 !/[\p{Cc}\p{Cf}\p{Nd}<>]/u.test(s)&&
 !/(?:https?:|www\.|mailto:|javascript:|data:|[\w.+-]+@[\w.-]+\.[a-z]{2,}|[$€£]|\b(?:guarantee(?:d|s)?|award.winning|certified|trusted by|testimonial|best.in.class|proven results|number one|ranked)\b)/i.test(s);
export function parseWebsiteCopy(output){
 if(typeof output!=='string'||output.length>8000||encoder.encode(output).length>12000)return null;
 let p;
 try{const fenced=/^\s*`{3}(?:json)?[ \t]*\r?\n([\s\S]+?)\r?\n`{3}\s*$/i.exec(output);p=JSON.parse(fenced?fenced[1]:output);}catch{return null;}
 if(!exact(p,'cta,disclaimer,headline,services,subheadline,version')||p.version!==1||
  !safe(p.headline,100)||!safe(p.subheadline,220)||!safe(p.cta,52)||p.disclaimer!==WEBSITE_COPY_DISCLAIMER||
  !Array.isArray(p.services)||p.services.length<2||p.services.length>4||
  !p.services.every(s=>exact(s,'description,title')&&safe(s.title,60)&&safe(s.description,240))||
  new Set(p.services.map(s=>s.title.toLowerCase())).size!==p.services.length)return null;
 return p;
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const css=`
:root{color-scheme:light;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#14253a;background:#e9eef4;font-size:16px}*{box-sizing:border-box}
body{margin:0;min-width:0;overflow-wrap:anywhere}.notice{background:#162b43;color:#fff;padding:.8rem 1.25rem;font-size:.875rem;line-height:1.55;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:.5rem}.notice strong{color:#a7e7ff}.site{max-width:1160px;margin:auto;background:#fcfdff;min-height:100vh}
.header{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:1.3rem clamp(1.25rem,6vw,4.8rem);border-bottom:1px solid #dce5ed}.wordmark{font-weight:850;letter-spacing:.17em;font-size:.9rem}.brandnote{font-size:.73rem;text-transform:uppercase;font-weight:650;letter-spacing:.12em;color:#47637c}
.hero{padding:clamp(3rem,10vw,7rem) clamp(1.25rem,6vw,4.8rem) clamp(2.5rem,8vw,5rem);background:radial-gradient(ellipse at 92% 12%,#c9e4ee 0,transparent 47%),linear-gradient(135deg,#f4faff 0%,#fff 85%)}
.hero>*{max-width:800px}.eyebrow{font-size:.8rem;letter-spacing:.19em;text-transform:uppercase;color:#086384;font-weight:750;margin:0 0 1.2rem}.hero h1{font-size:clamp(2.35rem,7vw,4.8rem);font-weight:760;line-height:1.04;letter-spacing:-.06em;margin:0 0 1.4rem}.lede{color:#3c536b;max-width:650px;font-size:clamp(1.1rem,2.7vw,1.35rem);line-height:1.7;margin:.8rem 0 2rem}.cta{display:inline-flex;max-width:100%;background:#102f49;color:#fff;border-radius:.5rem;padding:.95rem 1.35rem;font-weight:700;letter-spacing:.01em}.cta-note{font-size:.8rem;color:#546a7d;margin:.75rem 0 0}
.content{padding:clamp(2rem,6vw,4.5rem) clamp(1.25rem,6vw,4.8rem)}.content h2{font-size:clamp(1.65rem,4vw,2.5rem);letter-spacing:-.035em;margin:0 0 1.5rem}.services{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));gap:1rem}.card{border:1px solid #dce6ef;background:#fff;border-radius:.8rem;padding:1.4rem;min-width:0}.card h3{font-size:1.15rem;margin:0 0 .7rem;color:#163b56}.card p{font-size:.95rem;color:#43566a;line-height:1.65;margin:0}
.footer{padding:1.5rem clamp(1.25rem,6vw,4.8rem);background:#102f49;color:#e8f4fa;font-size:.86rem;line-height:1.6}.receipt{padding:1rem clamp(1.25rem,6vw,4.8rem);background:#f3f7fb;border-top:1px solid #dbe5ec;color:#3c536b;font-size:.75rem;overflow-wrap:anywhere}.receipt p{margin:.2rem 0}.receipt code{font-size:.73rem}
@media(max-width:480px){.brandnote{display:none}.notice{font-size:.8rem}.hero h1{letter-spacing:-.045em}.card{padding:1.1rem}}
`;
export function renderWebsitePreview(copy,receipt){
 if(!parseWebsiteCopy(JSON.stringify(copy)))throw Error('invalid_website_copy');
 if(![WEBSITE_PREVIEW_JOB,WEBSITE_PREVIEW_REPAIR_JOB,SOCIAL_CONTENT_COPY_JOB].includes(receipt?.job_id)||!HASH.test(receipt.output_sha256||'')||!SOURCE.test(receipt.source_commit||''))throw Error('invalid_website_receipt');
 const social=receipt.job_id===SOCIAL_CONTENT_COPY_JOB;
 if(social&&(!/\bsocial\b/i.test(copy.headline)||!/\bcontent\b/i.test(copy.headline)))throw Error('invalid_social_content_copy');
 const cards=copy.services.map(s=>'<article class="card"><h3>'+esc(s.title)+'</h3><p>'+esc(s.description)+'</p></article>').join('');
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><title>ROVOR Digital — '+(social?'Social &amp; content service':'private website preview')+'</title><style>'+css+(social?':root{color-scheme:dark;color:#f0f6ff;background:#0a101b}.site{background:#101b2b}.header{border-color:#2b405b}.brandnote,.cta-note{color:#afc4da}.hero{background:radial-gradient(ellipse at 92% 12%,#183e63,transparent 55%),linear-gradient(135deg,#1c2d47,#0d1726)}.eyebrow{color:#8ed8fc}.lede,.card p{color:#c3d7e9}.cta{background:#9bdaf4;color:#0b2335}.card{background:#172940;border-color:#39536d}.card h3{color:#e3f4ff}.footer{background:#07111e}.receipt{background:#0c1727;border-color:#263c55;color:#b2c6dc}':'')+'</style></head><body>'+
  '<aside class="notice" role="note"><strong>PRIVATE DRAFT PREVIEW</strong><span>Employee-generated copy · not approved or published</span></aside><main class="site">'+
  '<header class="header"><span class="wordmark">ROVOR DIGITAL</span><span class="brandnote">Website concept</span></header>'+
  '<section class="hero"><p class="eyebrow">'+(social?'Social &amp; content':'Digital services')+'</p><h1>'+esc(copy.headline)+'</h1><p class="lede">'+esc(copy.subheadline)+'</p><span class="cta">'+esc(copy.cta)+'</span><p class="cta-note">Visual only — no contact form or submission.</p></section>'+
  '<section class="content" aria-labelledby="services"><h2 id="services">How we can help</h2><div class="services">'+cards+'</div></section>'+
  '<footer class="footer"><strong>ROVOR DIGITAL</strong><br>'+esc(copy.disclaimer)+'</footer>'+
  '<section class="receipt" aria-label="Source verification"><p>Private source: '+esc(receipt.job_id)+' · employee Jane</p><p>Original output SHA-256: <code>'+esc(receipt.output_sha256)+'</code></p><p>Source commit: <code>'+esc(receipt.source_commit)+'</code></p><p>Source bytes verified; marketing assertions are not independently verified.</p></section></main></body></html>';
}
export async function projectWebsitePreview(db,projectId,jobId,sha,now=Date.now(),download=false){
 if(jobId===PORTFOLIO_JOB)return projectPortfolioPreview(db,projectId,sha,now,download);
 if(projectId!==WEBSITE_PREVIEW_PROJECT||![WEBSITE_PREVIEW_JOB,WEBSITE_PREVIEW_REPAIR_JOB,SOCIAL_CONTENT_COPY_JOB].includes(jobId)||!HASH.test(sha||'')||!Number.isSafeInteger(now)||now<=0)
  return ret(400,'invalid_website_preview_reference');
 try{
  const row=await db.prepare(`SELECT j.id,j.output,j.output_sha256,j.source_commit,j.finished_at
   FROM hud_cloud_workforce_jobs j
   JOIN hud_project_assignment_links l ON l.job_id=j.id AND l.project_id=?
   JOIN hud_project_revisions p ON p.id=l.project_id AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id)
   JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256
    AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
   JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at>0 AND c.authorized_at<=u.recorded_at
   WHERE j.id=? AND j.task_id=? AND j.employee='Jane' AND j.kind='plan'
    AND j.state='needs_review' AND j.human_review<>'failed' AND j.output_sha256=?
    AND j.finished_at BETWEEN 1 AND ? AND j.started_at BETWEEN 1 AND j.finished_at
    AND (?<>? OR EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs original JOIN hud_hosted_workforce_usage ou ON ou.job_id=original.id AND ou.output_sha256=original.output_sha256 AND ou.recorded_at=original.finished_at AND ou.cost_usd=0 AND ou.tokens_input>0 AND ou.tokens_output>0 WHERE original.id=? AND original.output_sha256=j.revision AND original.state='needs_review' AND original.human_review<>'failed'))
    AND length(u.provider)>0 AND length(u.request_id)>0 AND length(u.actual_model)>0`)
   .bind(projectId,jobId,jobId===WEBSITE_PREVIEW_JOB?WEBSITE_PREVIEW_TASK:jobId===SOCIAL_CONTENT_COPY_JOB?SOCIAL_CONTENT_COPY_TASK:WEBSITE_PREVIEW_REPAIR_TASK,sha,now,jobId,WEBSITE_PREVIEW_REPAIR_JOB,WEBSITE_PREVIEW_JOB).first();
  if(!row||row.id!==jobId||row.output_sha256!==sha||!SOURCE.test(row.source_commit||'')||typeof row.output!=='string'||row.output.length>8000)
   return ret(409,'verified_website_copy_unavailable');
  const bytes=encoder.encode(row.output);
  if(bytes.length>12000)return ret(409,'verified_website_copy_unavailable');
  const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(actual!==sha)return ret(409,'website_copy_digest_mismatch');
  const copy=parseWebsiteCopy(row.output);
  if(!copy||jobId===SOCIAL_CONTENT_COPY_JOB&&(!/\bsocial\b/i.test(copy.headline)||!/\bcontent\b/i.test(copy.headline)))return ret(409,'website_copy_schema_invalid');
  const html=renderWebsitePreview(copy,{job_id:jobId,output_sha256:actual,source_commit:row.source_commit});
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8',
   'Cache-Control':'private, no-store','Vary':'Authorization, Cookie','X-Content-Type-Options':'nosniff',
   'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; sandbox",
   'Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'SAMEORIGIN','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive',
   'X-ROVOR-Output-SHA256':actual}});
 }catch{return ret(503,'private_website_preview_unavailable');}
}

export async function projectWebsitePreviewReference(db,projectId,now=Date.now()){
 if(projectId!==WEBSITE_PREVIEW_PROJECT)return null;
 for(const job of [WEBSITE_PREVIEW_JOB,WEBSITE_PREVIEW_REPAIR_JOB]){
  const row=await db.prepare("SELECT output_sha256 FROM hud_cloud_workforce_jobs WHERE id=? AND state='needs_review'").bind(job).first();
  if(!HASH.test(row?.output_sha256||''))continue;
  const checked=await projectWebsitePreview(db,projectId,job,row.output_sha256,now);
  if(!(checked instanceof Response))continue;await checked.body?.cancel();
  return {job_id:job,sha256:row.output_sha256,href:'/api/hud/projects/website-preview/'+projectId+'/'+job+'/'+row.output_sha256};
 }
 return null;
}

export async function projectSocialContentPreviewReference(db,projectId,now=Date.now()){
 if(projectId!==WEBSITE_PREVIEW_PROJECT)return null;
 const row=await db.prepare("SELECT output_sha256 FROM hud_cloud_workforce_jobs WHERE id=? AND state='needs_review'").bind(SOCIAL_CONTENT_COPY_JOB).first();
 if(!HASH.test(row?.output_sha256||''))return null;
 const checked=await projectWebsitePreview(db,projectId,SOCIAL_CONTENT_COPY_JOB,row.output_sha256,now);
 if(!(checked instanceof Response))return null;
 await checked.body?.cancel();
 return {job_id:SOCIAL_CONTENT_COPY_JOB,sha256:row.output_sha256,href:'/api/hud/projects/website-preview/'+projectId+'/'+SOCIAL_CONTENT_COPY_JOB+'/'+row.output_sha256};
}
