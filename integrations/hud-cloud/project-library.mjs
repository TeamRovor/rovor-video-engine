// Private owner-managed project plans. Revisions are append-only. No job,
// model, sharing, publishing, or provider calls occur on this path.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const ID=/^[a-z0-9][a-z0-9-]{0,149}$/,HASH=/^[a-f0-9]{64}$/;
const STAGES=['draft','active','quality','review','closed'],PRIORITIES=['normal','high','low'];
const LIMIT=100,ret=(status,body)=>({status,body});
const keys=(obj,wanted)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).sort().join(',')===wanted;
const string=(v,min,max)=>typeof v==='string'&&v===v.trim()&&v.length>=min&&v.length<=max&&!/[\x00-\x08\x0b-\x1f\x7f]/.test(v);
const summary=r=>{const milestones=JSON.parse(r.milestones);return {id:r.id,revision:r.revision,title:r.title,priority:r.priority,stage:r.stage,updated_at:r.updated_at,milestones_total:milestones.length,milestones_done:milestones.filter(m=>m.done===true).length};};
const details=r=>({...summary(r),objective:r.objective,next_action:r.next_action,milestones:JSON.parse(r.milestones),artifact:r.artifact_id?{id:r.artifact_id,sha256:r.artifact_sha256}:null});
const source='private_d1_project_library';
const latest=(db,id)=>db.prepare('SELECT * FROM hud_project_revisions WHERE id=? ORDER BY revision DESC LIMIT 1').bind(id).first();
export async function readProjects(db,params,now=Date.now()){
 const p=[...params.keys()],id=params.get('id');
 if(p.length>(id?1:0)||p.some(k=>k!=='id')||(id!==null&&!UUID.test(id)))return ret(400,{error:'invalid_project_query'});
 if(id){
  const r=await latest(db,id);if(!r)return ret(404,{error:'project_not_found'});
  const history=(await db.prepare('SELECT revision,stage,updated_at FROM hud_project_revisions WHERE id=? ORDER BY revision DESC LIMIT 12').bind(id).all()).results;
  return ret(200,{source,observed_at:now,project:details(r),history});
 }
 const {results}=await db.prepare(`SELECT r.id,r.revision,r.title,r.priority,r.stage,r.updated_at,r.milestones
   FROM hud_project_revisions r JOIN (SELECT id,MAX(revision) revision FROM hud_project_revisions GROUP BY id) h
   ON r.id=h.id AND r.revision=h.revision ORDER BY r.updated_at DESC,r.id DESC LIMIT ${LIMIT}`).all();
 return ret(200,{source,observed_at:now,items:results.map(summary),capacity:LIMIT});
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
    b.milestones.some(x=>!keys(x,'done,title')||typeof x.done!=='boolean'||!string(x.title,1,180))||
    (b.base_revision===0&&b.stage!=='draft')||
    (b.artifact!==null&&(!keys(b.artifact,'id,sha256')||typeof b.artifact.id!=='string'||typeof b.artifact.sha256!=='string'||!ID.test(b.artifact.id)||!HASH.test(b.artifact.sha256))))
  return ret(400,{error:'invalid_project'});
 const milestones=JSON.stringify(b.milestones.map(m=>({title:m.title,done:m.done})));
 const same=r=>r.revision===b.base_revision+1&&r.title===b.title&&r.objective===b.objective&&r.next_action===b.next_action&&
   r.priority===b.priority&&r.stage===b.stage&&r.milestones===milestones&&r.artifact_id===(b.artifact?.id??null)&&r.artifact_sha256===(b.artifact?.sha256??null);
 const existing=()=>db.prepare('SELECT * FROM hud_project_revisions WHERE id=? AND request_id=?').bind(b.id,b.request_id).first();
 const replay=await existing();
 if(replay)return same(replay)?ret(200,{source,project:details(replay),duplicate:true}):ret(409,{error:'request_id_conflict'});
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
 if(saved&&same(saved))return ret(result.meta.changes?201:200,{source,project:details(saved),duplicate:!result.meta.changes});
 if(saved)return ret(409,{error:'request_id_conflict'});
 const current=await latest(db,b.id);
 return ret(409,{error:current||b.base_revision>0?'project_revision_conflict':'project_capacity_reached'});
}
