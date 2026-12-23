export async function recordHostedContact(db,now=Date.now()){
 if(!Number.isSafeInteger(now)||now<=0)return false;
 await db.prepare(`INSERT INTO hud_hosted_worker_contact(id,observed_at) VALUES(1,?)
   ON CONFLICT(id) DO UPDATE SET observed_at=excluded.observed_at
   WHERE observed_at<=excluded.observed_at-60000`).bind(now).run();
 const contact=await db.prepare('SELECT observed_at FROM hud_hosted_worker_contact WHERE id=1').first();
 return Number.isSafeInteger(contact?.observed_at)&&contact.observed_at>0&&contact.observed_at<=now&&now-contact.observed_at<60000;
}
export async function hostedPresence(db,now=Date.now()){
 const row=await db.prepare('SELECT observed_at FROM hud_hosted_worker_contact WHERE id=1').first();
 const observed=Number.isSafeInteger(row?.observed_at)&&row.observed_at>0&&row.observed_at<=now?row.observed_at:null;
 return {source:'authenticated_private_hosted_policy',last_contact_at:observed,contact_fresh:observed!==null&&now-observed<=120000,
   last_route_verified_at:null,route_proof_fresh:false,route:null,inference_proven:false};
}
