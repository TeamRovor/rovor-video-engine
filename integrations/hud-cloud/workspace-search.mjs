// Authenticated search returns metadata only. Owner-authored private knowledge may be matched locally. Fixed SQL, literal substring matching,
// bounded result groups; no content, secrets, private prompts, model calls or
// remote gateway refresh. The full retained records stay behind their own APIs.
import {hostedUsageSnapshot} from './omniroute-access.mjs';
import {enrichArtworkProvenance} from './concept-image.mjs';
import {nativeSearchFileMetadata} from './artifact-library.mjs';
const LIMIT=8,ID=/^[a-z0-9][a-z0-9-]{0,149}$/,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,SHA=/^[a-f0-9]{64}$/;
const providers=new Set(['gemini','groq','nvidia','mistral','cloudflare-ai','openrouter','cohere','sambanova','huggingface','bazaarlink']);
const valid=(v,n)=>typeof v==='string'&&v.trim()&&v.length<=n;
function group(rows){return {items:rows.slice(0,LIMIT),more:rows.length>LIMIT};}
export async function findWorkspace(db,params,now=Date.now(),owner=false){
 const keys=[...params.keys()],q=params.get('q');
 if(keys.length!==1||keys[0]!=='q'||typeof q!=='string'||q!==q.trim()||q.length<2||q.length>80||/[\x00-\x1f\x7f]/.test(q))
  return {status:400,body:{error:'invalid_search_query'}};
 const projects=(await db.prepare(`SELECT r.id,r.title,r.stage,r.updated_at
 FROM hud_project_revisions r JOIN (SELECT id,MAX(revision) revision FROM hud_project_revisions GROUP BY id) p
 ON r.id=p.id AND r.revision=p.revision
 WHERE instr(lower(r.title),lower(?))>0 OR instr(lower(r.id),lower(?))>0
 ORDER BY r.updated_at DESC,r.id LIMIT 9`).bind(q,q).all()).results.filter(x=>UUID.test(x.id)&&valid(x.title,120));
 // Search owner-authored notes locally but return only metadata, never note
 // bodies, private project objectives, prompts, or deliverable contents.
 const knowledge=(await db.prepare(`SELECT n.id,n.project_id,n.kind,n.title,n.updated_at,p.title AS project_title
 FROM hud_project_knowledge n JOIN hud_project_revisions p ON p.id=n.project_id
 AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=n.project_id)
 WHERE n.deleted_at IS NULL AND (instr(lower(n.title),lower(?))>0 OR instr(lower(n.body),lower(?))>0
 OR instr(lower(n.kind),lower(?))>0 OR instr(lower(n.id),lower(?))>0)
 ORDER BY n.updated_at DESC,n.id LIMIT 9`).bind(q,q,q,q).all()).results
 .filter(x=>UUID.test(x.id)&&UUID.test(x.project_id)&&valid(x.title,100)&&valid(x.project_title,120)&&['decision','requirement','context','risk'].includes(x.kind));
 const jobs=(await db.prepare(`SELECT id,title,employee,state,human_review,COALESCE(finished_at,started_at,created_at) AS at,
 CASE WHEN state='needs_review' AND output IS NOT NULL AND length(output)>0 AND length(output_sha256)=64 AND length(CAST(output AS BLOB))<=120000 THEN output_sha256 ELSE NULL END AS file_sha,
 CASE WHEN state='needs_review' AND output IS NOT NULL AND length(output)>0 AND length(output_sha256)=64 AND length(CAST(output AS BLOB))<=120000 THEN length(CAST(output AS BLOB)) ELSE NULL END AS file_bytes
 FROM hud_cloud_workforce_jobs WHERE instr(lower(title),lower(?))>0 OR instr(lower(employee),lower(?))>0 OR instr(lower(id),lower(?))>0
 ORDER BY at DESC,id LIMIT 9`).bind(q,q,q).all()).results.filter(x=>ID.test(x.id)&&valid(x.title,180)&&valid(x.employee,50))
 .map(x=>typeof x.file_sha==='string'&&SHA.test(x.file_sha)&&Number.isSafeInteger(x.file_bytes)&&x.file_bytes>0&&x.file_bytes<=120000?x:{...x,file_sha:null,file_bytes:null});
 // A native source/tool receipt is not an actual saved file. Return
 // the exact metadata from the same visibility proof used by Files.
 const nativeJobs=jobs.filter(x=>x.id.startsWith('gc-native-python-'));
 const nativeFiles=await nativeSearchFileMetadata(db,nativeJobs.map(x=>x.id),now);
 for(const x of nativeJobs)Object.assign(x,nativeFiles.get(x.id)||{file_sha:null,file_bytes:null});
 const employees=(await db.prepare(`SELECT employee AS name,COUNT(*) AS recorded_jobs FROM hud_cloud_workforce_jobs
 WHERE instr(lower(employee),lower(?))>0 GROUP BY employee ORDER BY employee LIMIT 9`).bind(q).all()).results.filter(x=>valid(x.name,50));
 // Concept prompts here are the explicitly public prompts the owner approved,
 // already visible in the authenticated image gallery. Never search AI chat,
 // idea text, private project objectives, workforce prompts or deliverable bytes.
 const images=(await db.prepare(`SELECT id,prompt,aspect,started_at,finished_at,state,reason,cache,width,height,size AS bytes,sha256
 FROM hud_concept_images WHERE state='saved' AND content IS NOT NULL AND size BETWEEN 32 AND 512000 AND length(content)=size AND (instr(lower(prompt),lower(?))>0 OR instr(lower(id),lower(?))>0)
 ORDER BY started_at DESC,id LIMIT 9`).bind(q,q).all()).results.filter(x=>UUID.test(x.id)&&valid(x.prompt,480)&&SHA.test(x.sha256));
 await enrichArtworkProvenance(db,images);
 // Unknown-origin null-cache rows must not invalidate independent search results.
 const visibleImages=images.filter(x=>['MISS','HIT'].includes(x.cache)||x.artwork);
 let models=[],model_observed_at=null;
 // New workforce-only providers may not exist in OmniRoute's retained
 // nine-provider catalog. Surface their actual recent zero-cost employee
 // model identities as recorded usage, never as current eligibility.
 try{
  const {results=[]}=await db.prepare(`SELECT u.provider,u.actual_model AS model,MAX(u.recorded_at) AS observed
   FROM hud_hosted_workforce_usage u JOIN hud_cloud_workforce_jobs j ON j.id=u.job_id
    AND j.output_sha256=u.output_sha256 AND j.actual_model=u.actual_model AND j.finished_at=u.recorded_at
   JOIN hud_hosted_workforce_claims c ON c.job_id=u.job_id AND c.route=u.requested_model AND c.provider=u.provider AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
   WHERE u.provider IN ('bazaarlink','kilo','requesty','clodfree','orcafree') AND j.state='needs_review' AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
    AND u.requested_model=u.provider||'/'||u.actual_model AND length(j.output_sha256)=64 AND j.output_sha256 NOT GLOB '*[^0-9a-f]*'
    AND u.recorded_at BETWEEN ? AND ? AND (instr(lower(u.actual_model),lower(?))>0 OR instr(lower(u.provider),lower(?))>0)
   GROUP BY u.provider,u.actual_model ORDER BY observed DESC,u.provider,u.actual_model LIMIT 9`).bind(now-30*86400000,now,q,q).all();
  models=results.filter(r=>typeof r.model==='string'&&/^[A-Za-z0-9@._:/+~-]{1,180}$/.test(r.model)).map(r=>({provider:r.provider,model:r.model,source:'logged'}));
  if(models.length)model_observed_at=now;
 }catch{/* Preserve ordinary metadata results if the optional history cannot be read. */}
 // The model catalog is an optional retained data source. A failed read
 // must not take down independent project, document or workforce search.
 const hosted=await hostedUsageSnapshot(db,now).catch(()=>null);
 if(Number.isSafeInteger(hosted?.observed_at)&&hosted.observed_at>0&&hosted.model_details.length>0){
  model_observed_at=model_observed_at??hosted.observed_at;const query=q.toLowerCase(),seen=new Set(models.map(x=>x.provider+'/'+x.model));
  for(const detail of hosted.model_details){
   if(models.length>LIMIT)break;
   if(!providers.has(detail.provider))continue;
   for(const [source,list] of [['catalog',detail.catalog?.models],['logged',detail.usage?.models]]){
    for(const m of list||[]){
     if(!valid(m.id,180)||!(m.id.toLowerCase().includes(query)||detail.provider.toLowerCase().includes(query)))continue;
     const key=detail.provider+'/'+m.id;if(seen.has(key))continue;seen.add(key);
     models.push({provider:detail.provider,model:m.id,source});
     if(models.length>LIMIT)break;
    }
    if(models.length>LIMIT)break;
   }
   if(models.length>LIMIT)break;
  }
 }
 // The owner document index is more restricted than the ordinary private
 // search. Do not even query filenames for a reader; no contents are read.
 const documents=owner===true?(await db.prepare(`SELECT id,name,bytes,sha256,created_at FROM hud_owner_documents
 WHERE deleted_at IS NULL AND (instr(lower(name),lower(?))>0 OR instr(lower(id),lower(?))>0)
 ORDER BY created_at DESC,id LIMIT 9`).bind(q,q).all()).results.filter(x=>UUID.test(x.id)&&/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,79}\.(?:txt|md|json)$/i.test(x.name)&&Number.isSafeInteger(x.bytes)&&x.bytes>0&&x.bytes<=16384&&SHA.test(x.sha256)&&Number.isSafeInteger(x.created_at))
 .map(x=>({...x,href:'/api/hud/owner/document/'+x.id+'/'+x.sha256})):null;
 return {status:200,body:{source:'private_d1_workspace_search',observed_at:now,query:q,projects:group(projects),knowledge:group(knowledge),jobs:group(jobs),
  employees:group(employees),images:group(visibleImages),models:group(models),model_observed_at,...(documents!==null?{documents:group(documents)}:{})}};
}
