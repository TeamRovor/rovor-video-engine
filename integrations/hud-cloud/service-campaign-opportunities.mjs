// Real private agency sales/delivery collateral, not fictional client posts.
// Each exact service/customer-context/deliverable gap has one durable identity.
import {nativePythonPrompt} from './native-python-tools.mjs';
const services=[
 ['branding','Branding','inconsistent visual identity'],
 ['advertising','Advertising & local presence','visibility without a clear next step'],
 ['experience','Customer experience','friction between inquiry and booking'],
 ['renovation','Complete digital renovation','a confusing or outdated digital experience']
];
const audiences=[
 ['retail','Independent retail','finding products, hours and a reason to visit'],
 ['home-service','Home services','understanding scope and requesting a quote'],
 ['appointment','Appointment-based businesses','finding a suitable service and booking'],
 ['professional','Professional services','building confidence before a consultation'],
 ['hospitality','Local hospitality','discovering an offering and making an inquiry'],
 ['specialty','Specialty makers and studios','understanding the craft and commissioning work']
];
const formats=[
 ['landing','landing page copy','Write actual ready-to-adapt hero, supporting copy, customer problem and next-step invitation, with a clear service fit.','Saul'],
 ['discovery','client discovery guide','Write actual client-facing symptoms, questions to ask, evidence to request and next-step decision criteria.','Gus'],
 ['handoff','delivery preparation guide','Write actual project-preparation instructions, what scope to confirm, quality checks and handoff steps.','Gus'],
 ['edit','video edit assembly map','Write a ready-to-adapt concrete opening hook, story or demonstration sequence, edit continuity and closing action for this exact service concept. No existing footage or executed edit is claimed.','Jane'],
 ['rig','2d animation production board','Design a specific animated visual beat, pose and layer hierarchy, transition and timing intent, and rig handoff checks. Do not fabricate a rig file, audio alignment or claim Moho ran.','Jesse'],
 ['scene','3d studio scene board','Design a specific product or service visualization composition, object hierarchy, material direction, camera and light setup, and render handoff checks. Do not claim Blender ran or invent asset files.','Gale'],
 ['website','website implementation content deck','Create actual customer journey and copy hierarchy, interaction behavior and acceptance checks tailored to this service and customer need. No claim of code, deployment or actual client site.','Mike'],
 ['quality','acceptance verification card','Create concrete evidence to collect, observable acceptance criteria, failure and correction conditions, and handoff decision. Leave observed results and approvals unrecorded.','Hank']
];
// Website and acceptance resources have independently accepted production
// examples. Discover all missing exact service/customer pairs for just
// these two proven formats, not arbitrary briefs or other creative roles.
// Keep the eight previously prioritized tuples in their original order.
const coverageFormats=Object.freeze([6,7]);
const followthroughRoles=[[0,0,6],[0,5,7],[1,1,6],[1,0,7],[2,2,6],[2,2,7],[3,3,6],[3,4,7]];
const roleAudienceAllowed=(s,a,f)=>coverageFormats.includes(f)||a===(s+f-3)%audiences.length;
const PREFIX='service-catalog-campaign-',JOB='gc-native-python-6f41e9c4a503826e0b2a8d9c02';
const REPAIR_JOB=JOB.slice(0,-1)+'3',FAILED_RELEASE='619753354877b5bbae04cd94a2e65b8f5deb42c1';
// A single new, actually authorized Groq 120B campaign output failed
// service_content_shape at stop, with no receipt or file. The subsequent
// release requests documented strict JSON from both production GPT-OSS
// routes. Recover this exact missing approved resource once, not the
// broader legacy failure ledger or another arbitrary role/audience.
const STRUCTURED_FAILURE_TASK=PREFIX+'renovation__hospitality__quality-v1';
export const STRUCTURED_CAMPAIGN_REPAIR_ID=REPAIR_JOB+'030407';
const STRUCTURED_FAILURE_ID=JOB+'030407',STRUCTURED_FAILURE_RELEASE='15f1fdae1ff2fe63bab238a0fda5c6a527532867';
const id=(s,a,f,repair=false)=>(repair?REPAIR_JOB:JOB)+s.toString(16).padStart(2,'0')+a.toString(16).padStart(2,'0')+f.toString(16).padStart(2,'0');
const template='Walter: create a distinct HTML companion for ROVOR campaign coverage. Service: SERVICE. Problem: PROBLEM. Customer context: AUDIENCE; practical need: NEED. Deliverable: FORMAT. DETAIL Use the reviewed ROVOR service scope only. Write an actual private reusable asset, not a plan or commissioned client result. No invented customer, contact, price, deadline, guarantee, publication, private data or account information.';
const promptTemplate=nativePythonPrompt('html',template);
export function campaignItem(task){
 const m=/^service-catalog-campaign-([a-z-]+)__(retail|home-service|appointment|professional|hospitality|specialty)__(landing|discovery|handoff|edit|rig|scene|website|quality)-(v1|repair-v2)$/.exec(task||'');if(!m)return null;
 const s=services.findIndex(x=>x[0]===m[1]),a=audiences.findIndex(x=>x[0]===m[2]),f=formats.findIndex(x=>x[0]===m[3]);if(s<0||a<0||f<0)return null;
 const sv=services[s],au=audiences[a],fo=formats[f],repair=m[4]==='repair-v2';
 if(f>=3&&(!roleAudienceAllowed(s,a,f)||repair&&task!==STRUCTURED_FAILURE_TASK.replace(/-v1$/,'-repair-v2')))return null;
 return {task,id:id(s,a,f,repair),kind:'html',employee:fo[3],title:(repair?'Correct ':'')+sv[1]+' · '+au[1]+' '+fo[1],prompt:promptTemplate.replace('SERVICE',sv[1]).replace('PROBLEM',sv[2]).replace('AUDIENCE',au[1]).replace('NEED',au[2]).replace('FORMAT',fo[1]).replace('DETAIL',fo[2])};
}
export function campaignOpportunities(){
 return services.flatMap(s=>audiences.flatMap(a=>formats.slice(0,3).map(f=>campaignItem(PREFIX+s[0]+'__'+a[0]+'__'+f[0]+'-v1'))));
}
// Curated cross-role production resources, one distinct audience per
// service/role. Interleave roles before extending ordinary marketing copy.
export function campaignRoleOpportunities(){
 const initial=services.flatMap((s,si)=>formats.slice(3).map((f,fi)=>campaignItem(PREFIX+s[0]+'__'+audiences[(si+fi)%audiences.length][0]+'__'+f[0]+'-v1')));
 const item=([s,a,f])=>campaignItem(PREFIX+services[s][0]+'__'+audiences[a][0]+'__'+formats[f][0]+'-v1');
 const historical=[...initial,...followthroughRoles.map(item)];
 const seen=new Set(historical.map(x=>x.id));
 // Round-robin by audience across services and the two proven formats.
 // nextCatalogAssignment matches durable task/id/title and will never
 // dispatch an already-attempted member of this coverage matrix.
 const missing=audiences.flatMap((a,ai)=>services.flatMap((s,si)=>coverageFormats.map(f=>item([si,ai,f])))).filter(x=>!seen.has(x.id));
 return [...historical,...missing];
}
export const campaignEmployeeSql=j=>`((${j}.employee='Saul' AND (${j}.task_id GLOB '*__landing-v1' OR ${j}.task_id GLOB '*__landing-repair-v2' OR ${j}.task_id GLOB '*__discovery-v1' OR ${j}.task_id GLOB '*__discovery-repair-v2' OR ${j}.task_id GLOB '*__handoff-v1' OR ${j}.task_id GLOB '*__handoff-repair-v2'))
 OR (${j}.employee='Gus' AND (${j}.task_id GLOB '*__discovery-v1' OR ${j}.task_id GLOB '*__discovery-repair-v2' OR ${j}.task_id GLOB '*__handoff-v1' OR ${j}.task_id GLOB '*__handoff-repair-v2'))
 OR (${j}.employee='Jane' AND ${j}.task_id GLOB '*__edit-v1')
 OR (${j}.employee='Jesse' AND ${j}.task_id GLOB '*__rig-v1')
 OR (${j}.employee='Gale' AND ${j}.task_id GLOB '*__scene-v1')
 OR (${j}.employee='Mike' AND ${j}.task_id GLOB '*__website-v1')
 OR (${j}.employee='Hank' AND (${j}.task_id GLOB '*__quality-v1' OR ${j}.task_id='${STRUCTURED_FAILURE_TASK.replace(/-v1$/,'-repair-v2')}')))`;
const q=s=>"'"+s.replaceAll("'","''")+"'";
const pick=(alias,i)=>'json_extract('+alias+'.value,\'$['+i+']\')';
const expectedPrompt=promptTemplate.split(/(SERVICE|PROBLEM|AUDIENCE|NEED|FORMAT|DETAIL)/).map(x=>({SERVICE:pick('s',1),PROBLEM:pick('s',2),AUDIENCE:pick('a',1),NEED:pick('a',2),FORMAT:pick('f',1),DETAIL:pick('f',2)})[x]||q(x)).join('||');
// Exact same immutable identity and public prompt at admission. Compact
// dimensions rather than embedding seventy-two complete prompts in SQL.
export const campaignAdmissionSql=`EXISTS(SELECT 1 FROM json_each(${q(JSON.stringify(services))}) s,json_each(${q(JSON.stringify(audiences))}) a,json_each(${q(JSON.stringify(formats))}) f
 WHERE (f.key<3 OR a.key=(s.key+f.key-3)%6 OR f.key IN (${coverageFormats.join(',')})) AND j.task_id=${q(PREFIX)}||${pick('s',0)}||'__'||${pick('a',0)}||'__'||${pick('f',0)}||'-v1'
 AND j.id=${q(JOB)}||printf('%02x%02x%02x',s.key,a.key,f.key)
 AND j.title=${pick('s',1)}||' · '||${pick('a',1)}||' '||${pick('f',1)} AND j.prompt=${expectedPrompt})`;

// Only the exact first release's definitive format failures may receive one
// corrected attempt. Unknown outcomes, successful files, subsequent release
// failures, and duplicate repair identities are never eligible.
export const campaignFailedFormatProofSql=p=>`(${p}.source_commit='${FAILED_RELEASE}' OR (${p}.id='${STRUCTURED_FAILURE_ID}' AND ${p}.task_id='${STRUCTURED_FAILURE_TASK}' AND ${p}.source_commit='${STRUCTURED_FAILURE_RELEASE}'
 AND ${p}.finished_at=1798637159098 AND EXISTS(SELECT 1 FROM hud_hosted_workforce_claims c WHERE c.job_id=${p}.id AND c.provider='groq' AND c.route='groq/openai/gpt-oss-120b' AND c.actual_model='openai/gpt-oss-120b' AND c.authorized_at=1798637157221)
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=${p}.id))) AND ${p}.state='failed' AND ${p}.error_code='invalid_receipt' AND ${p}.output IS NULL AND ${p}.output_sha256 IS NULL`;
export const campaignRepairAdmissionSql=`EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs old
 WHERE old.id='${JOB}'||substr(j.id,length('${REPAIR_JOB}')+1)
 AND old.task_id=replace(j.task_id,'-repair-v2','-v1') AND ${campaignFailedFormatProofSql('old')}
 AND EXISTS(SELECT 1 FROM (SELECT old.task_id,old.id,old.title,old.prompt) j WHERE ${campaignAdmissionSql})
 AND j.task_id=replace(old.task_id,'-v1','-repair-v2') AND j.id='${REPAIR_JOB}'||substr(old.id,length('${JOB}')+1)
 AND j.title='Correct '||old.title AND j.prompt=old.prompt)`;
// A repeated receipt-contract failure is a defect, not useful work.
// Hold this exact campaign lane on the failing release only; other existing
// objectives and owner requests still run. A new release wakes it.
export async function campaignReceiptHold(db,commit){
 if(!commit)return false;
 const {results}=await db.prepare("SELECT state,error_code FROM hud_cloud_workforce_jobs WHERE task_id LIKE 'service-catalog-campaign-%' AND source_commit=? ORDER BY created_at DESC LIMIT 3").bind(commit).all();
 return results.length===3&&results.every(r=>r.state==='failed'&&r.error_code==='invalid_receipt');
}
export async function nextCampaignRepair(db){
 const {results}=await db.prepare(`SELECT old.task_id,old.id,old.title,old.prompt FROM hud_cloud_workforce_jobs old
 WHERE old.task_id LIKE 'service-catalog-campaign-%-v1' AND ${campaignFailedFormatProofSql('old')}
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs n WHERE n.task_id=replace(old.task_id,'-v1','-repair-v2') OR n.id='${REPAIR_JOB}'||substr(old.id,length('${JOB}')+1))
 ORDER BY old.created_at,old.id`).all();
 for(const old of results){
  const item=campaignItem(old.task_id);
  if(item&&item.id===old.id&&item.title===old.title&&item.prompt===old.prompt)return campaignItem(old.task_id.replace(/-v1$/,'-repair-v2'));
 }
 return null;
}
