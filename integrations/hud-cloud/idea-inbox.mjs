// Owner-private Ask ROVOR idea inbox. A queue receipt is not an AI job or
// approval to start inference, create GitHub branches, or spend model quota.
const MAX_TEXT=1600;
const MAX_PER_DAY=30;
const COOLDOWN_MS=5000;
const DAY_MS=86400000;
const invalid=()=>({status:400,body:{error:'invalid_idea'}});
export function validateIdea(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||
    Object.keys(value).length!==1||typeof value.text!=='string')return null;
  const text=value.text.trim();
  if(text.length<8||text.length>MAX_TEXT||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text))return null;
  // Reject common pasted credential forms; user must not put secrets in ideas.
  if(/-----BEGIN [A-Z ]*PRIVATE KEY-----|\bgh[pousr]_[A-Za-z0-9_]{20,}|\bsk-[A-Za-z0-9_-]{20,}|Bearer\s+[A-Za-z0-9._~+/-]{20,}/i.test(text))return null;
  return text;
}
export async function submitIdea(db,body,now=Date.now(),uuid=()=>crypto.randomUUID()){
  const content=validateIdea(body);
  if(!content||!Number.isSafeInteger(now)||now<=0)return invalid();
  const day=Math.floor(now/DAY_MS);
  let reservation;
  try{
    reservation=await db.prepare(`INSERT INTO hud_idea_intake_limits(day_id,submissions,last_at)
      VALUES (?,1,?) ON CONFLICT(day_id) DO UPDATE SET
      submissions=hud_idea_intake_limits.submissions+1,last_at=excluded.last_at
      WHERE hud_idea_intake_limits.submissions<? AND
            hud_idea_intake_limits.last_at<=? RETURNING submissions`)
      .bind(day,now,MAX_PER_DAY,now-COOLDOWN_MS).first();
  }catch{return {status:503,body:{error:'idea_inbox_unavailable'}};}
  if(!reservation)return {status:429,body:{error:'idea_inbox_rate_limited'}};
  const id=uuid();
  if(typeof id!=='string'||!/^[a-f0-9-]{36}$/i.test(id))
    return {status:503,body:{error:'idea_inbox_unavailable'}};
  try{
    await db.prepare(`INSERT INTO hud_idea_inbox(id,created_at,content,state,source)
      VALUES (?,?,?,'pending_review','ask_rovor')`).bind(id,now,content).run();
    return {status:202,body:{id,state:'pending_review',queued:true,
      owner_review_required:true,model_call_started:false,mac_required:false}};
  }catch{return {status:503,body:{error:'idea_inbox_unavailable'}};}
}
export async function listIdeas(db){
  try{
    const result=await db.prepare(`SELECT id,created_at,content,state,source FROM hud_idea_inbox
      UNION ALL SELECT id,created_at,content,state,'autonomous_discovery' AS source
      FROM hud_auto_discovery_inbox
      ORDER BY created_at DESC,id DESC LIMIT 20`).bind().all();
    return {status:200,body:{source:'private_rovor_idea_inbox',
      execution_authorized:false,mac_required:false,
      items:(result.results||[]).map(row=>({id:row.id,created_at:new Date(row.created_at).toISOString(),
        text:row.content,state:row.state,source:row.source}))}};
  }catch{return {status:503,body:{error:'idea_inbox_unavailable'}};}
}

// Authenticated browser manual idea history. The existing combined recent reader
// inbox stays unchanged. These are saved ideas, never approved work packets.
const IDEA_ID=/^[a-f0-9-]{36}$/i;
export async function listSavedIdeas(db,params){
 const keys=[...params.keys()].sort().join(','),raw=params.get('before_at'),id=params.get('before_id');
 const archived=params.get('view')==='archived';
 if(!['saved','archived'].includes(params.get('view'))||!['view','before_at,before_id,view'].includes(keys)||
    (keys!=='view'&&(!/^[1-9][0-9]{0,15}$/.test(raw||'')||!Number.isSafeInteger(Number(raw))||!IDEA_ID.test(id||''))))return invalid();
 try{
  const where=keys==='view'?'':' AND (i.created_at,i.id)<(?,?)';
  const query=db.prepare(`SELECT i.id,i.created_at,i.content,i.state,i.source FROM hud_idea_inbox i
   WHERE i.source='ask_rovor' AND i.state='pending_review' AND ${archived?'':'NOT '}EXISTS
   (SELECT 1 FROM hud_idea_archive a WHERE a.id=i.id)${where} ORDER BY i.created_at DESC,i.id DESC LIMIT 21`);
  const rows=(await query.bind(...(keys==='view'?[]:[Number(raw),id])).all()).results||[];
  const page=rows.slice(0,20),last=page.at(-1),more=rows.length>20;
  const items=page.filter(r=>IDEA_ID.test(r.id)&&Number.isSafeInteger(r.created_at)&&r.created_at>0&&typeof r.content==='string'&&r.content.length>=8&&r.content.length<=MAX_TEXT)
   .map(r=>({id:r.id,created_at:new Date(r.created_at).toISOString(),text:r.content,state:archived?'archived':r.state,source:r.source}));
  const next=more&&last&&IDEA_ID.test(last.id)&&Number.isSafeInteger(last.created_at)&&last.created_at>0?{at:last.created_at,id:last.id}:null;
  return {status:200,body:{source:archived?'private_rovor_archived_ideas':'private_rovor_saved_ideas',execution_authorized:false,mac_required:false,items,more,next,unreadable:page.length-items.length}};
 }catch{return {status:503,body:{error:'idea_inbox_unavailable'}};}
}

// Explicit per-idea browser action. Only the archive marker changes; the original
// text, intake limits, model queue, and automatic discovery remain untouched.
export async function setIdeaArchive(db,body,now=Date.now()){
 if(!body||typeof body!=='object'||Array.isArray(body)||
    Object.keys(body).sort().join(',')!=='action,id'||typeof body.id!=='string'||!IDEA_ID.test(body.id)||
    !['archive','restore'].includes(body.action)||!Number.isSafeInteger(now)||now<=0)return invalid();
 const archived=body.action==='archive';
 try{
  const result=archived?await db.prepare(`INSERT INTO hud_idea_archive(id,archived_at)
    SELECT id,? FROM hud_idea_inbox WHERE id=? AND source='ask_rovor' AND state='pending_review'
    ON CONFLICT(id) DO UPDATE SET archived_at=hud_idea_archive.archived_at RETURNING id`).bind(now,body.id).first()
   :await db.prepare('DELETE FROM hud_idea_archive WHERE id=? RETURNING id').bind(body.id).first();
  if(result?.id!==body.id)return {status:404,body:{error:'saved_idea_not_found'}};
  return {status:200,body:{id:body.id,archived,execution_authorized:false,model_call_started:false}};
 }catch{return {status:503,body:{error:'idea_inbox_unavailable'}};}
}
