// Walter's next commercial deliverable is derived from an actual public
// service offered by ROVOR, not a new owner instruction or another checklist.
// No arbitrary website text, customer details or source code reaches a model.
import {nativePythonPrompt} from './native-python-tools.mjs';
const PROJECT='a8c81b20-2dd6-4cf6-a839-881339d22901',FRESH=24*3600000;
const HEAD=/^[a-f0-9]{40}$/;
const esc=s=>"'"+s.replaceAll("'","''")+"'";
const prefix='service-coverage-';
const SERVICES=[
 ['branding','Branding','Create a polished client-facing brand identity service page: identity discovery, a visual direction phase, editable deliverables, application across business touchpoints, revision process and a clear inquiry invitation.'],
 ['advertising','Advertising & local presence','Create a polished client-facing local presence service page: audit the current presence, select appropriate channels, build coherent campaign assets and landing experience, define measurement and a clear inquiry invitation.'],
 ['experience','Customer experience','Create a polished client-facing customer experience service page: map the inquiry-to-delivery journey, simplify contact and follow-up, prototype connected touchpoints, explain acceptance criteria and invite an inquiry.'],
 ['renovation','Complete digital renovation','Create a polished client-facing complete digital renovation service page: diagnose an existing digital presence, prioritize identity, website, content and inquiry flow, show a phased project process and invite an inquiry.']
];
export const serviceCoverageLabels=Object.freeze(SERVICES.map(([key,label])=>({key,label})));
const SERVICE_KEYS=new Set(SERVICES.map(([key])=>key));
const receiptType="json_extract(CASE WHEN json_valid(r.report) THEN r.report ELSE '{}' END,'$.tool')='website.inspect_home'";
const parsed='CASE WHEN json_valid(r.report) THEN r.report ELSE \'{}\' END';
const latestHome=`r.id=(SELECT h.id FROM hud_website_tool_receipts h WHERE h.finished_at IS NOT NULL AND json_extract(CASE WHEN json_valid(h.report) THEN h.report ELSE '{}' END,'$.tool')='website.inspect_home' ORDER BY h.started_at DESC,h.id DESC LIMIT 1)`;
const safeReceipt=(key,now)=>`EXISTS(SELECT 1 FROM hud_website_tool_receipts r WHERE ${receiptType} AND ${latestHome}
 AND r.actor IN ('worker','owner') AND r.started_at<=r.finished_at AND r.finished_at BETWEEN ${now-FRESH} AND ${now}
 AND json_extract(${parsed},'$.source')='rovor_public_website_tool'
 AND json_extract(${parsed},'$.service_inventory_version')=1 AND json_extract(${parsed},'$.state')='inspected'
 AND json_extract(${parsed},'$.http_status')=200 AND json_extract(${parsed},'$.requested_url')='https://rovordigital.com/'
 AND json_extract(${parsed},'$.final_url') IN ('https://rovordigital.com/','https://www.rovordigital.com/')
 AND json_type(${parsed},'$.sha256')='text' AND length(json_extract(${parsed},'$.sha256'))=64 AND json_extract(${parsed},'$.sha256') NOT GLOB '*[^a-f0-9]*'
 AND json_extract(${parsed},'$.observed_at') BETWEEN r.started_at AND r.finished_at
 AND json_type(${parsed},'$.service_categories')='array'
 AND EXISTS(SELECT 1 FROM json_each(${parsed},'$.service_categories') cat WHERE cat.type='text' AND cat.value=${key}))`;
const specOf=key=>SERVICES.find(s=>s[0]===key);
const titleOf=key=>'ROVOR private service page · '+specOf(key)[1];
const taskOf=key=>prefix+key+'-v1';
function promptOf(key){
 const [,label,contract]=specOf(key);
 return nativePythonPrompt('html','Walter: create a distinct HTML companion for ROVOR business operations. The current public ROVOR inquiry menu includes '+label+'. '+contract+' Deliver a complete premium responsive editable static page, customer-facing copy, clear visual hierarchy, useful concrete sections and no external assets or scripts. Leave client identities, prices, results, capacity, deadlines and approvals unspecified. This is a private working asset, not a published page. Do not repeat generic intake forms or mention internal systems.');
}
const ids=Object.freeze({"branding":"gc-native-python-5bea62c22c18bd8145e3cad3a3537b41","advertising":"gc-native-python-7c7e737bb8eb8f23a7e4482e626d8b11","experience":"gc-native-python-0cd293985f1796b4bb2f990ea6a50886","renovation":"gc-native-python-5a23cae2d23a12e0000cc7a76be453d4"});
const idFor=key=>ids[key];
export const isServiceCoverage=task=>typeof task==='string'&&SERVICES.some(([key])=>task===taskOf(key));
const choose=(a,value)=>"(CASE "+a+".task_id "+SERVICES.map(([key])=>"WHEN "+esc(taskOf(key))+" THEN "+esc(value(key))).join(" ")+" ELSE NULL END)";
export const serviceCoverageAdmissionSql=(a,now)=>`(${a}.task_id NOT LIKE '${prefix}%' OR (${a}.project_id='${PROJECT}' AND ${a}.objective='win-qualified-clients' AND ${a}.task_revision='v2' AND ${a}.canonical_job_id=${a}.job_id AND ${a}.job_id=${choose(a,idFor)}
 AND ${safeReceipt(choose(a,key=>key),now)}
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs sj WHERE sj.id=${a}.job_id AND sj.task_id=${a}.task_id AND sj.kind='plan' AND sj.employee='Mike' AND sj.title=${choose(a,titleOf)} AND sj.prompt=${choose(a,promptOf)})))`;
export const serviceCoverageChangedSql=`EXISTS(SELECT 1 FROM hud_website_tool_receipts r WHERE r.finished_at>=? AND ${receiptType} AND json_extract(${parsed},'$.service_inventory_version')=1)`;
const categoryWords={branding:'%brand%',advertising:'%advertis%',experience:'%customer experience%',renovation:'%digital renovation%'};
const equivalent="(j.task_id=? OR lower(j.title)=lower(?) OR (lower(j.title) LIKE ? AND (lower(j.title) LIKE '%landing%page%' OR lower(j.title) LIKE '%service%page%' OR lower(j.title) LIKE '%page%service%')))";
const existing=(db,key)=>db.prepare(`SELECT 1 FROM hud_project_assignment_links l JOIN hud_cloud_workforce_jobs j ON j.id=l.job_id WHERE l.project_id=? AND ${equivalent} LIMIT 1`).bind(PROJECT,taskOf(key),titleOf(key),categoryWords[key]).first();
export async function serviceCoverageCandidate(env,projects,series,commit,now){
 const p=projects.get(PROJECT);if(!p||p.links.n>=11||p.p.stage!=='active'||p.p.open_milestone!==1||!HEAD.test(commit)||series.expires_at<=now)return null;
 const db=env.DB;
 for(const [key] of SERVICES){
  if(await existing(db,key)||!await db.prepare('SELECT 1 WHERE '+safeReceipt(esc(key),now)).first())continue;
  const id=await idFor(key),prompt=promptOf(key);if(!prompt)continue;
  return {job:{id,task_id:taskOf(key),employee:'Mike',kind:'plan',title:titleOf(key),prompt,source_commit:commit},project:PROJECT,revision:'v2',canonical_job_id:id,objective:'win-qualified-clients',artifact_type:'html',serviceCoverage:key};
 }
 return null;
}
export function serviceCoverageQueueGuard(c,project,now){
 const key=c.serviceCoverage;if(project!==PROJECT||!SERVICE_KEYS.has(key)||c.job.task_id!==taskOf(key)||c.job.prompt!==promptOf(key))throw Error('service_scope_invalid');
 return {sql:`${safeReceipt(esc(key),now)} AND NOT EXISTS(SELECT 1 FROM hud_project_assignment_links l JOIN hud_cloud_workforce_jobs j ON j.id=l.job_id WHERE l.project_id=? AND ${equivalent})`,args:[PROJECT,taskOf(key),titleOf(key),categoryWords[key]]};
}
export async function revalidateServiceCoverage(db,pending,now){
 const key=SERVICES.find(([k])=>pending.task_id===taskOf(k))?.[0];if(!key||pending.job_id!==await idFor(key))return false;
 return !!await db.prepare('SELECT 1 FROM hud_project_objective_assignments a WHERE a.job_id=? AND '+serviceCoverageAdmissionSql('a',now)).bind(pending.job_id).first();
}
