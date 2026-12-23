// Small owner-private UTF-8 documents. Not workforce artifacts, project
// knowledge, a provider attachment, public hosting, or an external drive.
const DOC_MAX=16384,ACTIVE_MAX=20,ID_MAX=1000;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const SHA=/^[a-f0-9]{64}$/;
const NAME=/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,79}\.(?:txt|md|json)$/i;
const ret=(status,body)=>({status,body});
const keys=(v,w)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===w;
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
function decode(raw){
 if(typeof raw!=='string'||raw.length>Math.ceil(DOC_MAX/3)*4||raw.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(raw))return null;
 try{
  const str=atob(raw);if(btoa(str)!==raw||!str.length||str.length>DOC_MAX)return null;
  const bytes=new Uint8Array(str.length);for(let i=0;i<str.length;i++)bytes[i]=str.charCodeAt(i);
  const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text))return null;
  return bytes;
 }catch{return null;}
}
const item=r=>({id:r.id,name:r.name,bytes:r.bytes,sha256:r.sha256,created_at:r.created_at,href:'/api/hud/owner/document/'+r.id+'/'+r.sha256});
const source='private_d1_owner_documents';
export async function ownerDocumentIndex(db){
 const [list,count]=await db.batch([
  db.prepare('SELECT id,name,bytes,sha256,created_at FROM hud_owner_documents WHERE deleted_at IS NULL ORDER BY created_at DESC,id LIMIT 20'),
  db.prepare('SELECT COUNT(*) AS total FROM hud_owner_documents')]);
 const rows=list.results??[];
 return ret(200,{source,items:rows.map(item),active_limit:ACTIVE_MAX,file_byte_limit:DOC_MAX,
  total_saved_bytes:rows.reduce((n,r)=>n+r.bytes,0),lifetime_id_limit:ID_MAX,used_ids:count.results?.[0]?.total??null});
}
// Explicit owner-only content lookup. The query is in a POST body, never a
// search URL; no text is indexed, returned, copied into projects or sent to AI.
export async function searchOwnerDocumentContent(db,b,now){
 if(!keys(b,'query')||typeof b.query!=='string'||b.query!==b.query.trim()||b.query.length<2||b.query.length>80||/[\x00-\x1f\x7f]/.test(b.query))
  return ret(400,{error:'invalid_document_search'});
 try{
  const rows=(await db.prepare('SELECT id,name,bytes,sha256,created_at,content_b64 FROM hud_owner_documents WHERE deleted_at IS NULL ORDER BY created_at DESC,id LIMIT 21').bind().all()).results;
  if(!Array.isArray(rows)||rows.length>ACTIVE_MAX)return ret(503,{error:'private_document_search_unavailable'});
  const query=b.query.toLowerCase(),matches=[];let unreadable=0;
  for(const r of rows){
   const bytes=decode(r?.content_b64);
   if(!r||!UUID.test(r.id)||!NAME.test(r.name)||!SHA.test(r.sha256)||!Number.isSafeInteger(r.created_at)||r.created_at<=0||r.created_at>now||
     !bytes||bytes.length!==r.bytes||await digest(bytes)!==r.sha256){unreadable++;continue;}
   if(new TextDecoder().decode(bytes).toLowerCase().includes(query))matches.push(item(r));
  }
  return ret(200,{source:'private_d1_owner_document_search',query:b.query,observed_at:now,scanned:rows.length,unreadable,items:matches.slice(0,8),more:matches.length>8});
 }catch{return ret(503,{error:'private_document_search_unavailable'});}
}
export async function saveOwnerDocument(db,b,now){
 if(!keys(b,'action,content_b64,id,name,sha256')||b.action!=='save'||typeof b.id!=='string'||!UUID.test(b.id)||
    typeof b.name!=='string'||!NAME.test(b.name)||typeof b.sha256!=='string'||!SHA.test(b.sha256))return ret(400,{error:'invalid_owner_document'});
 const bytes=decode(b.content_b64);if(!bytes||await digest(bytes)!==b.sha256)return ret(400,{error:'invalid_document_bytes'});
 const lookup=()=>db.prepare('SELECT * FROM hud_owner_documents WHERE id=?').bind(b.id).first();
 const same=r=>r&&r.deleted_at===null&&r.name===b.name&&r.sha256===b.sha256&&r.bytes===bytes.length&&r.content_b64===b.content_b64;
 const old=await lookup();if(old)return same(old)?ret(200,{source,item:item(old),duplicate:true}):ret(409,{error:'document_id_conflict_or_removed'});
 const r=await db.prepare(`INSERT INTO hud_owner_documents(id,name,bytes,sha256,content_b64,created_at)
  SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM hud_owner_documents WHERE deleted_at IS NULL)<?
  AND (SELECT COUNT(*) FROM hud_owner_documents)<? ON CONFLICT DO NOTHING`).bind(b.id,b.name,bytes.length,b.sha256,b.content_b64,now,ACTIVE_MAX,ID_MAX).run();
 const saved=await lookup();if(!same(saved))return ret(409,{error:'document_capacity_or_conflict'});
 return ret(r.meta?.changes===1?201:200,{source,item:item(saved),duplicate:r.meta?.changes!==1});
}
export async function removeOwnerDocument(db,b,now){
 if(!keys(b,'action,id,sha256')||b.action!=='remove'||typeof b.id!=='string'||!UUID.test(b.id)||typeof b.sha256!=='string'||!SHA.test(b.sha256))return ret(400,{error:'invalid_owner_document'});
 // Explicit removal scrubs current name and bytes, retaining a minimal ID
 // tombstone so a delayed upload retry cannot resurrect it. No backup claim.
 const r=await db.prepare(`UPDATE hud_owner_documents SET name='',bytes=0,content_b64='',deleted_at=?
   WHERE id=? AND sha256=? AND deleted_at IS NULL`).bind(now,b.id,b.sha256).run();
 const row=await db.prepare('SELECT id,sha256,deleted_at,bytes,name,content_b64 FROM hud_owner_documents WHERE id=?').bind(b.id).first();
 if(!row||row.sha256!==b.sha256||row.deleted_at===null||row.name||row.bytes!==0||row.content_b64)return ret(409,{error:'document_removal_unconfirmed'});
 return ret(200,{source,id:b.id,removed:true,duplicate:r.meta?.changes!==1});
}
export async function ownerDocumentFile(db,id,sha){
 if(!UUID.test(id)||!SHA.test(sha))return ret(400,{error:'invalid_document_reference'});
 const r=await db.prepare('SELECT * FROM hud_owner_documents WHERE id=? AND deleted_at IS NULL').bind(id).first();
 if(!r||r.sha256!==sha||!NAME.test(r.name))return ret(404,{error:'document_unavailable_or_changed'});
 const bytes=decode(r.content_b64);
 if(!bytes||bytes.length!==r.bytes||await digest(bytes)!==sha)return ret(404,{error:'document_unavailable_or_changed'});
 return new Response(bytes,{headers:{'Content-Type':'text/plain; charset=utf-8','Content-Disposition':'attachment; filename="'+r.name+'"',
  'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-ROVOR-Output-SHA256':sha}});
}

// Owner-only project attachments refer to an immutable document digest.
// No contents or filenames are duplicated into the project ledger/handoff.
const projectDocSource='private_d1_project_documents';
const projectRevision=(db,id)=>db.prepare('SELECT MAX(revision) AS revision FROM hud_project_revisions WHERE id=?').bind(id);
const projectDocs=(db,id)=>db.prepare(`SELECT d.id,d.name,d.bytes,d.sha256,d.created_at,l.linked_at FROM hud_project_document_links l
 JOIN hud_owner_documents d ON d.id=l.document_id AND d.sha256=l.sha256 AND d.deleted_at IS NULL
 WHERE l.project_id=? ORDER BY l.linked_at DESC,d.id LIMIT 12`).bind(id);
export async function readProjectDocuments(db,id,revision){
 if(!UUID.test(id)||!Number.isSafeInteger(revision)||revision<1||revision>10000)return ret(400,{error:'invalid_project_query'});
 const [p,d]=await db.batch([projectRevision(db,id),projectDocs(db,id)]);
 if(p.results?.[0]?.revision!==revision)return ret(409,{error:'project_revision_conflict'});
 return ret(200,{source:projectDocSource,project_id:id,project_revision:revision,items:d.results.map(r=>({...item(r),linked_at:r.linked_at}))});
}
export async function changeProjectDocument(db,b,now){
 if(!keys(b,'action,document_id,project_id,project_revision,sha256')||!['link','unlink'].includes(b.action)||
    typeof b.project_id!=='string'||!UUID.test(b.project_id)||typeof b.document_id!=='string'||!UUID.test(b.document_id)||typeof b.sha256!=='string'||!SHA.test(b.sha256)||!Number.isSafeInteger(b.project_revision)||b.project_revision<1||b.project_revision>10000)
  return ret(400,{error:'invalid_project_document_link'});
 if((await projectRevision(db,b.project_id).first())?.revision!==b.project_revision)return ret(409,{error:'project_revision_conflict'});
 if(b.action==='link'){
  const row=await db.prepare('SELECT * FROM hud_owner_documents WHERE id=? AND sha256=? AND deleted_at IS NULL').bind(b.document_id,b.sha256).first();
  const bytes=decode(row?.content_b64);
  if(!row||!NAME.test(row.name)||!bytes||bytes.length!==row.bytes||await digest(bytes)!==b.sha256)return ret(409,{error:'document_unavailable_or_changed'});
  await db.prepare(`INSERT INTO hud_project_document_links(project_id,document_id,sha256,linked_at)
   SELECT ?,?,?,? WHERE (SELECT MAX(revision) FROM hud_project_revisions WHERE id=?)=?
   AND EXISTS(SELECT 1 FROM hud_owner_documents WHERE id=? AND sha256=? AND deleted_at IS NULL AND content_b64=?)
   AND (SELECT COUNT(*) FROM hud_project_document_links l JOIN hud_owner_documents d ON d.id=l.document_id AND d.sha256=l.sha256 AND d.deleted_at IS NULL WHERE l.project_id=?)<12
   ON CONFLICT DO NOTHING`).bind(b.project_id,b.document_id,b.sha256,now,b.project_id,b.project_revision,b.document_id,b.sha256,row.content_b64,b.project_id).run();
 }else{
  await db.prepare(`DELETE FROM hud_project_document_links WHERE project_id=? AND document_id=? AND sha256=?
    AND (SELECT MAX(revision) FROM hud_project_revisions WHERE id=?)=?`).bind(b.project_id,b.document_id,b.sha256,b.project_id,b.project_revision).run();
 }
 const result=await readProjectDocuments(db,b.project_id,b.project_revision);
 if(result.status!==200)return result;
 const linked=result.body.items.find(x=>x.id===b.document_id);
 if(b.action==='link'?linked?.sha256!==b.sha256:!!linked)return ret(409,{error:'document_link_conflict_or_capacity'});
 return result;
}
