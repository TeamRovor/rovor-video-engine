// Fixed private app descriptors for the authenticated HUD browser. The
// browser's app entries never enter this table: only a generated id, a
// closed-enum recipe and creation time. No model, arbitrary content or code.
const KIND=Object.freeze({tasks:'ROVOR Project Tracker',leads:'ROVOR Lead Tracker',inventory:'ROVOR Inventory Tracker',quote:'ROVOR Quote Calculator'});
const FORMAT='rovor.app.preview.v1',SOURCE='private_native_app_previews',MAX=100;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,SHA=/^[a-f0-9]{64}$/;
const isKind=k=>typeof k==='string'&&Object.hasOwn(KIND,k);
const descriptor=kind=>new TextEncoder().encode(JSON.stringify({format:FORMAT,kind,title:KIND[kind]}));
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
const result=(status,body)=>({status,body});
const get=(db,id)=>db.prepare('SELECT id,kind,created_at FROM hud_native_app_previews WHERE id=?').bind(id).first();
async function item(row){
 if(!row||!UUID.test(row.id||'')||!isKind(row.kind)||!Number.isSafeInteger(row.created_at)||row.created_at<1)return null;
 const bytes=descriptor(row.kind),sha256=await digest(bytes);
 return {id:row.id,kind:row.kind,name:'rovor-app-'+row.kind+'-'+row.id.slice(0,8)+'.json',bytes:bytes.length,sha256,created_at:row.created_at,href:'/api/hud/tools/app-preview/'+row.id+'/'+sha256};
}
export async function saveNativeAppDescriptor(db,b,now=Date.now()){
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).sort().join(',')!=='id,kind'||typeof b.id!=='string'||!UUID.test(b.id)||!isKind(b.kind)||!Number.isSafeInteger(now)||now<1)return result(400,{error:'invalid_app_descriptor'});
 // Duplicate identity returns the original even if STOP is active. No new
 // writes or duplicate files are made on reconciliation.
 let old=await get(db,b.id);
 if(old)return old.kind===b.kind?result(200,{source:SOURCE,item:await item(old),duplicate:true}):result(409,{error:'app_descriptor_conflict'});
 const written=await db.prepare(`INSERT INTO hud_native_app_previews(id,kind,created_at) SELECT ?,?,?
   WHERE (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
   AND (SELECT COUNT(*) FROM hud_native_app_previews)<? ON CONFLICT DO NOTHING`).bind(b.id,b.kind,now,MAX).run();
 old=await get(db,b.id);
 if(!old){
  const control=await db.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').first();
  return result(409,{error:control?.enabled!==1?'app_preview_stopped':'app_preview_capacity'});
 }
 if(old.kind!==b.kind)return result(409,{error:'app_descriptor_conflict'});
 return result(written.meta?.changes===1?201:200,{source:SOURCE,item:await item(old),duplicate:written.meta?.changes!==1});
}
export async function readNativeAppIndex(db){
 const rows=(await db.prepare('SELECT id,kind,created_at FROM hud_native_app_previews ORDER BY created_at DESC,id LIMIT 100').all()).results||[];
 const items=await Promise.all(rows.map(item));
 if(items.some(x=>!x))return result(503,{error:'app_descriptor_index_unverified'});
 return result(200,{source:SOURCE,items,limit:MAX,inference_used:false,external_publication:false});
}
export async function nativeAppDescriptorFile(db,id,sha256){
 if(!UUID.test(id||'')||!SHA.test(sha256||''))return null;
 const row=await get(db,id),receipt=await item(row);
 if(!receipt||receipt.sha256!==sha256)return null;
 const bytes=descriptor(row.kind);
 return new Response(bytes,{headers:{'Content-Type':'text/plain; charset=utf-8','Content-Disposition':'attachment; filename="'+receipt.name+'"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-ROVOR-Output-SHA256':sha256}});
}
