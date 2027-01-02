// Private, durable GitHub evidence discovery. This intake is restricted to
// the server-side HUD writer credential and NEVER authorizes an AI job,
// a provider call, a GitHub write, self-approval or a main deployment.
import {validateIdea} from './idea-inbox.mjs';
export const DAILY_AUTOMATED_LIMIT=6;
export const HOSTED_PENDING_DISCOVERY_LIMIT=6;
const FRESH=36*3600000;
// The original receipt is immutable; use a separately recorded exact proof.
export const discoveryEvidenceAt=`COALESCE((SELECT MAX(v.observed_at) FROM hud_auto_discovery_revalidations v
 WHERE v.discovery_key=d.discovery_key AND v.observed_at>d.created_at),d.created_at)`;
const unattempted=`NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs j WHERE j.task_id='cloud-discovery-'||d.discovery_key)`;
const freshUnattempted=`${discoveryEvidenceAt} BETWEEN ? AND ? AND ${unattempted}`;
const expiredUnattempted=`${discoveryEvidenceAt}<? AND ${unattempted}`;
const DAY=86400000;
const HISTORY_LIMIT=500,EXPIRED_WINDOW=500;
// Match the native five-minute rotation cadence. Keep a page stable for a
// full rotation even when only one expired evidence probe is available.
const EXPIRED_PAGE_INTERVAL=EXPIRED_WINDOW*5*60000;
const KEY=/^(run|issue|pr)-[1-9][0-9]{0,11}$/;
const denied=(status,error)=>({status,body:{error}});
export function validateDiscovery(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||
     Object.keys(value).sort().join(',')!=='key,priority,text')return null;
  const {key,priority}=value,text=validateIdea({text:value.text});
  if(typeof key!=='string'||!KEY.test(key)||!Number.isInteger(priority)||
     priority<1||priority>100||!text||
     !text.startsWith('[ROVOR-DISCOVERY:'+key+'] '))return null;
  return {key,priority,text};
}
export async function submitDiscovery(db,request,now=Date.now(),uuid=()=>crypto.randomUUID(),hostedPending=false){
  const value=validateDiscovery(request);
  if(!value||!Number.isSafeInteger(now)||now<1)return denied(400,'invalid_discovery');
  const id=uuid();
  if(typeof id!=='string'||!/^[a-f0-9-]{36}$/i.test(id))
    return denied(503,'discovery_store_unavailable');
  const day=Math.floor(now/DAY);
  try{
    // Native hosted discovery bounds only the currently unattempted queue;
    // completed/attempted historical evidence cannot exhaust the UTC day.
    // Legacy external writers retain their existing daily intake limit.
    const pending=hostedPending===true,cap=pending?HOSTED_PENDING_DISCOVERY_LIMIT:DAILY_AUTOMATED_LIMIT;
    const gate=pending?freshUnattempted:'d.day_id=?',args=pending?[now-FRESH,now]:[day];
    const inserted=await db.prepare(`INSERT INTO hud_auto_discovery_inbox
      (id,discovery_key,day_id,created_at,content,priority,state)
      SELECT ?,?,?,?,?,?,'pending_review'
      WHERE (SELECT COUNT(*) FROM hud_auto_discovery_inbox d WHERE ${gate})<?
      ON CONFLICT(discovery_key) DO NOTHING RETURNING id`)
      .bind(id,value.key,day,now,value.text,value.priority,...args,cap).first();
    if(!inserted){
      const duplicate=await db.prepare(`SELECT id FROM hud_auto_discovery_inbox
        WHERE discovery_key=?`).bind(value.key).first();
      if(duplicate)return {status:409,body:{state:'already_recorded',queued:false,
        model_call_started:false,owner_review_required:true}};
      return denied(429,pending?'hosted_discovery_queue_full':'daily_discovery_budget_reached');
    }
    return {status:202,body:{id,state:'pending_review',queued:true,
      source:'autonomous_discovery',model_call_started:false,
      owner_review_required:true,execution_authorized:false,mac_required:false}};
  }catch{return denied(503,'discovery_store_unavailable');}
}
// Internal native discovery only: the caller must first verify current GitHub
// metadata for this exact key. The original public writer API cannot call this.
export async function canRevalidateDiscovery(db,key,now){
 if(typeof key!=='string'||!KEY.test(key)||!Number.isSafeInteger(now)||now<1)return false;
 return !!await db.prepare(`SELECT 1 FROM hud_auto_discovery_inbox d WHERE d.discovery_key=? AND ${expiredUnattempted}`)
  .bind(key,now-FRESH).first();
}
export async function recordDiscoveryRevalidation(db,key,evidenceState,now,gateAt=now){
 if(typeof key!=='string'||!KEY.test(key)||!Number.isSafeInteger(now)||now<1||!Number.isSafeInteger(gateAt)||gateAt<now||gateAt-now>5*60000)return denied(400,'invalid_discovery_revalidation');
 const expected=key.startsWith('issue-')?'issue_open':key.startsWith('pr-')?'pull_open':'check_failed';
 if(evidenceState!==expected)return denied(400,'invalid_discovery_revalidation');
 try{
  const receipt=await db.prepare(`INSERT INTO hud_auto_discovery_revalidations(discovery_key,observed_at,evidence_state)
   SELECT d.discovery_key,?,? FROM hud_auto_discovery_inbox d
   JOIN hud_cloud_workforce_control c ON c.id=1 AND c.enabled=1
   JOIN hud_cloud_workforce_series s ON s.id=1 AND s.active=1 AND s.approved_at<=? AND s.expires_at>?
   WHERE d.discovery_key=? AND ${expiredUnattempted}
   AND (SELECT COUNT(*) FROM hud_auto_discovery_inbox d WHERE ${freshUnattempted})<?
   ON CONFLICT(discovery_key,observed_at) DO NOTHING RETURNING discovery_key`)
   .bind(now,evidenceState,gateAt,gateAt,key,now-FRESH,now-FRESH,now,HOSTED_PENDING_DISCOVERY_LIMIT).first();
  if(!receipt)return {status:409,body:{state:'already_recorded',queued:false,execution_authorized:false}};
  return {status:202,body:{state:'revalidated',queued:true,model_call_started:false,execution_authorized:false}};
 }catch{return denied(503,'discovery_store_unavailable');}
}
export async function discoveryStatus(db,now=Date.now()){
  try{
    const day=Math.floor(now/DAY);
    const count=await db.prepare(`SELECT COUNT(*) AS n FROM hud_auto_discovery_inbox
      WHERE day_id=?`).bind(day).first();
    const fresh=await db.prepare(`SELECT COUNT(*) AS n FROM hud_auto_discovery_inbox d WHERE ${freshUnattempted}`).bind(now-FRESH,now).first();
    // Receipt history and unattempted evidence are independent. Otherwise
    // 500 newer receipts can permanently hide an older unattempted source.
    const recent=await db.prepare(`SELECT discovery_key FROM hud_auto_discovery_inbox d
      ORDER BY created_at DESC,discovery_key ASC LIMIT ?`).bind(HISTORY_LIMIT).all();
    const expiredCount=await db.prepare(`SELECT COUNT(*) AS n FROM hud_auto_discovery_inbox d
      WHERE ${expiredUnattempted}`).bind(now-FRESH).first();
    if(!Number.isSafeInteger(count?.n)||count.n<0||!Number.isSafeInteger(fresh?.n)||fresh.n<0||
       !Number.isSafeInteger(expiredCount?.n)||expiredCount.n<0)return denied(503,'discovery_store_unavailable');
    const pages=Math.max(1,Math.ceil(expiredCount.n/EXPIRED_WINDOW));
    const offset=(Math.floor(now/EXPIRED_PAGE_INTERVAL)%pages)*EXPIRED_WINDOW;
    const readExpired=offset=>db.prepare(`SELECT discovery_key FROM hud_auto_discovery_inbox d
      WHERE ${expiredUnattempted} ORDER BY created_at ASC,discovery_key ASC LIMIT ? OFFSET ?`)
      .bind(now-FRESH,EXPIRED_WINDOW,offset).all();
    let expired=await readExpired(offset);
    // A concurrent attempt may have emptied the selected final page.
    if(offset>0&&!expired.results?.length)expired=await readExpired(0);
    return {status:200,body:{source:'private_rovor_discovery',
      execution_authorized:false,mac_required:false,submitted_today:count.n,
      daily_limit:DAILY_AUTOMATED_LIMIT,fresh_unattempted:fresh.n,hosted_pending_limit:HOSTED_PENDING_DISCOVERY_LIMIT,
      recent_keys:(recent.results||[]).map(x=>x.discovery_key).filter(x=>KEY.test(x)).slice(0,HISTORY_LIMIT),
      expired_unattempted_keys:(expired.results||[]).map(x=>x.discovery_key).filter(x=>KEY.test(x)).slice(0,EXPIRED_WINDOW)}};
  }catch{return denied(503,'discovery_store_unavailable');}
}
