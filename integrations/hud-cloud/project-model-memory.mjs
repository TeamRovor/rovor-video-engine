// Owner-directed memory is a reference to existing private project knowledge,
// not a duplicate transcript and never an automatic grant to a provider.
export const MODEL_MEMORY_PROJECT='a8c81b20-2dd6-4cf6-a839-881339d22901';
const SOURCE='private_rovor_model_memory_v1',CONFIRM='rovor_project_memory_v1';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const SECRET=/-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|AIza|sk-|xox[baprs]-)[A-Za-z0-9_-]{12,}|(?:api[ _-]?key|access[ _-]?token|password|secret)\s*[:=]\s*[^\s]{5,}/i;
const CONTACT=/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}|\b\d{10}\b|\b\d{3}-\d{2}-\d{4}\b|\b(?:\d[ -]?){13,19}\b/i;
const text=v=>typeof v==='string'&&v===v.trim()&&v.length>=1&&v.length<=600&&!/[\x00-\x1f\x7f]/.test(v)&&!SECRET.test(v);
const canShare=v=>text(v)&&!CONTACT.test(v);
const ret=(status,body)=>({status,body});
const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===k;
const project=db=>db.prepare('SELECT revision,stage FROM hud_project_revisions WHERE id=? ORDER BY revision DESC LIMIT 1').bind(MODEL_MEMORY_PROJECT).first();
const join=`FROM hud_project_model_memory m JOIN hud_project_knowledge n
 ON n.project_id=m.project_id AND n.id=m.note_id AND n.revision=m.note_revision
 WHERE m.project_id=? AND n.deleted_at IS NULL`;
async function rows(db,shared=false){
 const p=await project(db);if(!p||p.stage==='closed')return [];
 const list=(await db.prepare(`SELECT n.id,n.body,n.revision,m.updated_at,m.model_allowed ${join}
 ${shared?'AND m.model_allowed=1':''} ORDER BY m.updated_at DESC,n.id LIMIT 24`).bind(MODEL_MEMORY_PROJECT).all()).results;
 return list.filter(n=>UUID.test(n.id||'')&&Number.isSafeInteger(n.revision)&&text(n.body)&&(!shared||canShare(n.body)))
  .map(n=>({id:n.id,text:n.body,shared:n.model_allowed===1,updated_at:n.updated_at}));
}
export async function readProjectModelMemory(db,shared=false){
 const notes=await rows(db,shared);
 return ret(200,{source:SOURCE,notes:shared?notes.slice(0,8):notes});
}
// Server-side selection pool: every explicitly approved note, so an older
// relevant fact is not hidden behind eight newer ones. Callers still bound
// how much is forwarded.
export async function readApprovedModelMemory(db){return (await rows(db,true)).filter(n=>n.shared===true);}
const STOP=new Set('about after again also always and any are been before being but can could did does doing done each for from get give has have how into its just keep let make more must need never not now only our out over please rovor rovordigital same should some tell than that the their them then there these they this those too use using very want was were what when where which who why will with without work would you your'.split(' '));
const GROUPS={site:'web',website:'web',webpage:'web',homepage:'web',landing:'web',customer:'client',buyer:'client',prospect:'client',pricing:'price',cost:'price',quote:'price',proposal:'price',offer:'price',branding:'brand',logo:'brand',colour:'color',palette:'color',film:'video',animation:'video',motion:'video',footage:'video',employee:'staff',worker:'staff',workforce:'staff',agent:'staff',staff:'staff',team:'staff',onboarding:'intake',handoff:'delivery',deliver:'delivery',delivered:'delivery',tone:'voice',writing:'voice',wording:'voice',copy:'voice',style:'voice',server:'vps',uptime:'vps',outage:'vps',route:'provider',model:'provider',inference:'provider',marketing:'market',advertising:'market',campaign:'market',social:'market'};
function terms(value){
 const out=new Set();
 for(const raw of String(value||'').toLowerCase().match(/[a-z0-9]{3,}/g)||[]){
  if(STOP.has(raw))continue;
  const word=raw.length>4&&raw.endsWith('ies')?raw.slice(0,-3)+'y':raw.length>3&&raw.endsWith('s')&&!raw.endsWith('ss')?raw.slice(0,-1):raw;
  if(STOP.has(word))continue;
  out.add(word);
  const group=Object.hasOwn(GROUPS,word)?GROUPS[word]:null;
  if(group)out.add('~'+group);
 }
 return out;
}
export function modelMemoryScore(note,topic){
 const wanted=topic instanceof Set?topic:terms(topic);let score=0;
 for(const t of terms(note))if(wanted.has(t))score+=t[0]==='~'?1:2;
 return score;
}
// Stable: equally relevant notes keep their newest-first order.
export function rankModelMemory(notes,topic){
 if(!Array.isArray(notes))return [];
 const wanted=terms(topic);
 if(!wanted.size)return notes.slice();
 return notes.map((note,i)=>({note,i,score:modelMemoryScore(note?.text,wanted)})).sort((a,b)=>b.score-a.score||a.i-b.i).map(x=>x.note);
}
export async function changeProjectModelMemory(db,b,now){
 if(!Number.isSafeInteger(now)||now<=0||b?.confirm!==CONFIRM)return ret(400,{error:'invalid_model_memory'});
 const p=await project(db);if(!p||p.stage==='closed')return ret(409,{error:'memory_project_unavailable'});
 const forgetting=b.action==='forget_memory',remembering=b.action==='remember_memory';
 if(!forgetting&&!remembering||!keys(b,forgetting?'action,confirm,text':'action,confirm,id,share_with_models,text')||!text(b.text)||
    remembering&&(!UUID.test(b.id||'')||typeof b.share_with_models!=='boolean'||b.share_with_models&&!canShare(b.text)))return ret(400,{error:'invalid_model_memory'});
 const matches=(await db.prepare(`SELECT n.id,n.revision,m.model_allowed ${join} AND n.body=? ORDER BY n.id LIMIT 2`).bind(MODEL_MEMORY_PROJECT,b.text).all()).results;
 if(matches.length>1)return ret(409,{error:'memory_ambiguous'});
 const prior=matches[0];
 if(forgetting){
  if(!prior)return ret(200,{source:SOURCE,forgotten:true,duplicate:true});
  const a=db.prepare(`UPDATE hud_project_knowledge SET title='',body='',deleted_at=?,updated_at=?,revision=revision+1
   WHERE project_id=? AND id=? AND revision=? AND deleted_at IS NULL`).bind(now,now,MODEL_MEMORY_PROJECT,prior.id,prior.revision);
  const c=db.prepare('DELETE FROM hud_project_model_memory WHERE project_id=? AND note_id=? AND note_revision=? AND changes()=1').bind(MODEL_MEMORY_PROJECT,prior.id,prior.revision);
  const r=await db.batch([a,c]);if(r[0]?.meta?.changes!==1||r[1]?.meta?.changes!==1)return ret(409,{error:'memory_revision_changed'});
  return ret(200,{source:SOURCE,forgotten:true});
 }
 const allowed=b.share_with_models?1:0;
 if(prior){
  const r=await db.prepare(`UPDATE hud_project_model_memory SET model_allowed=?,updated_at=? WHERE project_id=? AND note_id=? AND note_revision=?
    AND EXISTS(SELECT 1 FROM hud_project_knowledge n WHERE n.project_id=? AND n.id=? AND n.revision=? AND n.deleted_at IS NULL)`)
   .bind(allowed,now,MODEL_MEMORY_PROJECT,prior.id,prior.revision,MODEL_MEMORY_PROJECT,prior.id,prior.revision).run();
  if(r.meta?.changes!==1)return ret(409,{error:'memory_revision_changed'});
  return ret(200,{source:SOURCE,saved:true,shared:b.share_with_models,duplicate:true});
 }
 const title='Memory: '+b.text.slice(0,90);
 const a=db.prepare(`INSERT OR IGNORE INTO hud_project_knowledge(project_id,id,revision,kind,title,body,updated_at)
   SELECT ?,?,1,'context',?,?,?
   WHERE EXISTS(SELECT 1 FROM hud_project_revisions p WHERE p.id=? AND p.revision=? AND p.stage<>'closed' AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id))
    AND (SELECT COUNT(*) FROM hud_project_knowledge WHERE project_id=? AND deleted_at IS NULL)<24
    AND (SELECT COUNT(*) FROM hud_project_knowledge WHERE project_id=?)<256
    AND NOT EXISTS(SELECT 1 ${join} AND n.body=?)`).bind(MODEL_MEMORY_PROJECT,b.id,title,b.text,now,MODEL_MEMORY_PROJECT,p.revision,MODEL_MEMORY_PROJECT,MODEL_MEMORY_PROJECT,MODEL_MEMORY_PROJECT,b.text);
 const c=db.prepare('INSERT INTO hud_project_model_memory(project_id,note_id,note_revision,model_allowed,updated_at) SELECT ?,?,1,?,? WHERE changes()=1').bind(MODEL_MEMORY_PROJECT,b.id,allowed,now);
 const r=await db.batch([a,c]);
 if(r[0]?.meta?.changes===1&&r[1]?.meta?.changes===1)return ret(200,{source:SOURCE,saved:true,shared:b.share_with_models});
 return ret(409,{error:'memory_capacity_or_revision_changed'});
}
