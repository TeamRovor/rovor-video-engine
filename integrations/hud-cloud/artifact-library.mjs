// Private read-only index of actual persisted workforce deliverables. It does
// not grant storage credentials, acceptance, inference or download permission.
const ID=/^[a-z0-9][a-z0-9-]{0,149}$/,HASH=/^[a-f0-9]{64}$/;
export const ARTIFACT_PAGE_SIZE=24;
const ret=(status,body)=>({status,body});
export async function listArtifacts(db,params,now=Date.now()){
 const keys=[...params.keys()],query=params.get('q')||'',at=params.get('before_at'),id=params.get('before_id');
 if(keys.some(k=>!['q','before_at','before_id'].includes(k))||new Set(keys).size!==keys.length||
    query.length>80||/[\x00-\x1f\x7f]/.test(query)||((at===null)!==(id===null))||
    (at!==null&&(!/^[1-9][0-9]{0,15}$/.test(at)||!Number.isSafeInteger(+at)||+at>now||!ID.test(id))))
  return ret(400,{error:'invalid_artifact_query'});
 try{
  // Stable keyset pagination, including ties. Bound the response, never emit
  // output/prompt text. Search is literal metadata only, not content search.
  const q=query.trim(),rows=(await db.prepare(`SELECT id,title,employee,finished_at,output_sha256,human_review,
   LENGTH(CAST(output AS BLOB)) AS bytes FROM hud_cloud_workforce_jobs
   WHERE state='needs_review' AND finished_at IS NOT NULL AND finished_at>0 AND finished_at<=?
   AND length(output_sha256)=64 AND output_sha256 NOT GLOB '*[^0-9a-f]*'
   AND output IS NOT NULL AND length(output)>0 AND length(output)<=30000
   AND LENGTH(CAST(output AS BLOB))<=120000
   AND (?='' OR instr(lower(title),lower(?))>0 OR instr(lower(employee),lower(?))>0 OR instr(id,lower(?))>0)
   AND (? IS NULL OR finished_at<? OR (finished_at=? AND id<?))
   ORDER BY finished_at DESC,id DESC LIMIT ?`).bind(now,q,q,q,q,at===null?null:+at,+at,+at,id,ARTIFACT_PAGE_SIZE+1).all()).results;
  if(!Array.isArray(rows)||rows.length>ARTIFACT_PAGE_SIZE+1||rows.some(r=>typeof r.id!=='string'||!ID.test(r.id)||typeof r.output_sha256!=='string'||!HASH.test(r.output_sha256)||
   typeof r.title!=='string'||!r.title.trim()||r.title.length>180||typeof r.employee!=='string'||!r.employee.trim()||r.employee.length>50||
   !Number.isSafeInteger(r.finished_at)||r.finished_at<=0||r.finished_at>now||!Number.isSafeInteger(r.bytes)||r.bytes<1||r.bytes>120000||
   !['not_recorded','passed','failed'].includes(r.human_review)))return ret(503,{error:'artifact_index_invalid'});
  const items=rows.slice(0,ARTIFACT_PAGE_SIZE),last=items.at(-1);
  return ret(200,{source:'private_d1_artifact_index',observed_at:now,query:q,items,
   next:rows.length>ARTIFACT_PAGE_SIZE?{before_at:last.finished_at,before_id:last.id}:null});
 }catch{return ret(503,{error:'private_artifact_index_unavailable'});}
}
