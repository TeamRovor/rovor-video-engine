// Exact public-safe creative objectives already accepted or definitively
// failed at independent review. Convert valid CSV text in the private runtime;
// otherwise build the approved blank template, not a fabricated model receipt.
import {supervisorReviewProofSql,supervisorQualityFindingSql} from './supervisor-policy.mjs';
import {walterVerdict} from './walter-review-format.mjs';
const PROJECT='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1';
const HASH=/^[a-f0-9]{64}$/,enc=new TextEncoder(),hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const spec=(employee,title,filename,prompt,header,roles,roleCol,blankCols)=>({employee,title,filename,prompt,header:header.split(','),roles,roleCol,blankCols});
const SPECS=Object.freeze({
 'rovor-creative-video-shot-list-20261228':spec('Jane','Video shot & edit continuity sheet','video-shot-continuity.csv','Build a reusable spreadsheet-readable CSV with shot_id, scene, purpose, footage_reference, framing, duration, audio_reference, edit_status, review_notes. Include blank or Pending template rows for introduction, b-roll, demonstration, interview, transition and closing call to action. No invented footage, location, production timing, customer, render, or external links. Return only spreadsheet-readable CSV text, no code or commentary.','shot_id,scene,purpose,footage_reference,framing,duration,audio_reference,edit_status,review_notes',[['Introduction',/intro/],['B-roll',/b.?roll/],['Demonstration',/demonstrat|demo/],['Interview',/interview/],['Transition',/transition/],['Closing call to action',/clos|call.to.action|cta/]],1,[3,5,6,7]),
 'rovor-creative-moho-rig-handoff-20261228':spec('Jesse','Moho rig & timing handoff','moho-rig-handoff.csv','Create a reusable Moho 2D animation asset and rig handoff CSV. Fields: asset_role, file_reference, layer_name, rig_group, bone_reference, mouth_shape, frame_range, rights_status, validation_status, notes. Include template rows for character reference, torso, head, eyes, hands, mouth shapes, audio timing and background. All actual filenames, timing, rights and outcomes blank or Pending. Do not claim Moho rendered anything. Return only spreadsheet-readable CSV text, no code or commentary.','asset_role,file_reference,layer_name,rig_group,bone_reference,mouth_shape,frame_range,rights_status,validation_status,notes',[['Character reference',/character/],['Torso',/torso/],['Head',/head/],['Eyes',/eyes?/],['Hands',/hands?/],['Mouth shapes',/mouth/],['Audio timing',/audio|timing/],['Background',/background/]],0,[1,6,7,8]),
 'rovor-creative-blender-scene-manifest-20261228':spec('Gale','Blender scene & asset manifest','blender-scene-manifest.csv','Create a reusable Blender 3D production handoff CSV. Fields: asset_role, object_or_collection, source_file, material_reference, texture_reference, units, camera_reference, lighting_reference, delivery_format, rights_status, inspection_notes. Include blank template rows for geometry, materials, textures, rig, camera, lighting, animation and final export. Do not invent files, units, rights, camera, or render. Return only spreadsheet-readable CSV text, no code or commentary.','asset_role,object_or_collection,source_file,material_reference,texture_reference,units,camera_reference,lighting_reference,delivery_format,rights_status,inspection_notes',[['Geometry',/geometry/],['Materials',/materials?/],['Textures',/textures?/],['Rig',/rig/],['Camera',/camera/],['Lighting',/lighting/],['Animation',/animation/],['Final export',/export/]],0,[1,2,3,4,5,6,7,8,9])
});
export const CREATIVE_WORKSHEET_PROJECT=PROJECT;
export const creativeWorksheetSpec=id=>Object.hasOwn(SPECS,id)?SPECS[id]:null;
const pending=value=>/^(?:|pending|tbd|n\/a|not (?:provided|supplied|verified)|unverified|unassigned|to be determined)(?:\s*)$/i.test(value.replace(/^\[|\]$/g,'').trim());
const safeCell=value=>typeof value==='string'&&value.length<=250&&!/[\x00-\x1f\x7f<>\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/.test(value)&&!/^\s*[=+@-]/.test(value)&&!/(?:https?:\/\/|www\.|javascript:|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b)/i.test(value);
const csv=rows=>rows.map(row=>row.map(cell=>/[,"]/.test(cell)?'"'+cell.replaceAll('"','""')+'"':cell).join(',')).join('\r\n')+'\r\n';
// Strict single-line fields, escaped quotes, bounded rows and bytes. A
// spreadsheet formula or private path cannot become an executable cell.
function parseCsv(value){
 if(typeof value!=='string'||enc.encode(value).length>9000)return null;
 let s=value.replace(/^\ufeff/,'').trim();
 const fence=/^\x60\x60\x60(?:csv)?[ \t]*\r?\n([\s\S]*?)\r?\n\x60\x60\x60$/i.exec(s);if(fence)s=fence[1];
 const rows=[];let row=[],cell='',quoted=false,closed=false;
 const push=()=>{if(!safeCell(cell.trim()))throw Error('cell');row.push(cell.trim());cell='';closed=false;};
 const pushRow=()=>{push();rows.push(row);row=[];if(rows.length>31)throw Error('rows');};
 try{for(let i=0;i<s.length;i++){
  const c=s[i];if(quoted){if(c==='\r'||c==='\n')return null;if(c==='"'){if(s[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;continue;}
  if(c===','){push();continue;}if(c==='\r'||c==='\n'){if(c==='\r'){if(s[i+1]!=='\n')return null;i++;}pushRow();continue;}
  if(c==='"'){if(cell||closed)return null;quoted=true;continue;}if(closed){if(c===' '||c==='\t')continue;return null;}cell+=c;
 }if(quoted)return null;if(row.length||cell||closed)pushRow();return rows;}catch{return null;}
}
export function normalizeCreativeWorksheet(taskId,output){
 const s=creativeWorksheetSpec(taskId),rows=parseCsv(output);if(!s||!rows||rows.length!==s.roles.length+1||rows[0].join(',').toLowerCase()!==s.header.join(','))return null;
 const data=rows.slice(1),remaining=[...s.roles];for(const row of data){
  if(row.length!==s.header.length||s.blankCols.some(i=>!pending(row[i])))return null;
  const match=remaining.findIndex(([,pattern])=>pattern.test(row[s.roleCol].toLowerCase()));if(match<0)return null;remaining.splice(match,1);
 }
 if(remaining.length)return null;return csv([s.header,...data]);
}
export function blankCreativeWorksheet(taskId){
 const s=creativeWorksheetSpec(taskId);if(!s)return null;
 return csv([s.header,...s.roles.map(([role],i)=>{const r=Array(s.header.length).fill('');r[s.roleCol]=role;if(s.roleCol===1)r[0]='SHOT-'+String(i+1).padStart(2,'0');return r;})]);
}
export function createCreativeWorksheet(taskId,output,reviewed){
 const spec=creativeWorksheetSpec(taskId);if(!spec)return null;
 const normalized=reviewed===true?normalizeCreativeWorksheet(taskId,output):null;
 return normalized?{content:normalized,mode:'reviewed_csv'}:{content:blankCreativeWorksheet(taskId),mode:'validated_blank_template'};
}
// Reads only these two accepted exact CSV objectives or the one exact failed
// review after a genuine positive original. No private task/model replay.
export async function creativeWorksheetRecords(db,project,revision=null,now=Date.now()){
 if(project!==PROJECT||revision!==null&&(!Number.isSafeInteger(revision)||revision<1))return [];
 const ids=Object.keys(SPECS);
 const {results=[]}=await db.prepare(`SELECT j.id,j.task_id,j.prompt,j.employee,j.output,j.output_sha256,j.kind,j.revision,oa.canonical_job_id,oa.project_revision,
   w.output review_output,w.output_sha256 review_sha,w.error_code verdict,
   CASE WHEN w.error_code='walter_accepted' AND ${supervisorReviewProofSql('sr')} AND NOT ${supervisorQualityFindingSql('sr')} THEN 1 ELSE 0 END accepted
   FROM hud_project_objective_assignments oa JOIN hud_cloud_workforce_jobs j ON j.id=oa.job_id AND j.task_id=oa.task_id AND j.revision=oa.task_revision AND j.source_commit=oa.source_commit
   JOIN hud_project_assignment_links l ON l.job_id=j.id AND l.project_id=oa.project_id
   JOIN hud_project_revisions p ON p.id=oa.project_id AND p.revision=oa.project_revision AND p.stage='active' AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id)
   JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND length(u.request_id)>0
   JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.route=u.requested_model AND c.provider=u.provider AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
   JOIN hud_supervisor_reviews sr ON sr.parent_job_id=j.id AND sr.reviewer_id='wr-'||j.id AND sr.parent_output_sha256=j.output_sha256 AND sr.parent_provider=u.provider AND sr.project_id=oa.project_id AND sr.project_revision=oa.project_revision AND sr.series_approved_at=oa.series_approved_at AND sr.artifact_sha256 IS NULL
   JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id AND w.employee='Walter' AND w.task_id=j.id AND w.revision=j.output_sha256 AND w.human_review<>'failed'
   WHERE oa.project_id=? AND (? IS NULL OR p.revision=?) AND oa.task_revision='v2' AND oa.objective='develop-content-engine'
    AND j.task_id IN (${ids.map(()=>'?').join(',')}) AND j.state='needs_review' AND j.human_review<>'failed' AND length(j.output)<=9000
    AND NOT EXISTS(SELECT 1 FROM hud_native_python_requests n WHERE n.job_id=j.id)
    AND (w.error_code='walter_accepted' AND ${supervisorReviewProofSql('sr')} AND NOT ${supervisorQualityFindingSql('sr')}
     OR j.task_id='rovor-creative-blender-scene-manifest-20261228' AND w.state='failed' AND w.error_code='invalid_receipt' AND w.output IS NULL AND w.output_sha256 IS NULL AND w.finished_at<=?
       AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage i WHERE i.job_id=w.id) AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_claims cl WHERE cl.job_id=w.id AND cl.expires_at>?))
   ORDER BY j.task_id LIMIT 4`).bind(project,revision,revision,...ids,now,now).all();
 const out=[];for(const r of results){
  const s=creativeWorksheetSpec(r.task_id);if(!s||r.prompt!==s.prompt||r.employee!==s.employee||r.kind!=='plan'||r.revision!=='v2'||!HASH.test(r.output_sha256||'')||typeof r.output!=='string'||await hash(r.output)!==r.output_sha256)continue;
  const canonical='gc-'+(await hash(JSON.stringify([r.task_id,'v2',s.employee,'plan',s.prompt]))).slice(0,48),id='gc-objective-'+(await hash(JSON.stringify([r.task_id,'v2',PROJECT]))).slice(0,40);
  if(r.id!==id||r.canonical_job_id!==canonical)continue;
  if(r.accepted===1&&(!HASH.test(r.review_sha||'')||typeof r.review_output!=='string'||r.review_output.length>1200||await hash(r.review_output)!==r.review_sha||walterVerdict(r.review_output)!=='walter_accepted'))continue;
  if(r.accepted!==1&&r.verdict!=='invalid_receipt')continue;
  const file=createCreativeWorksheet(r.task_id,r.output,r.accepted===1);if(!file)continue;
  const sha256=await hash(file.content),bytes=enc.encode(file.content).length;
  out.push({id:r.id,task_id:r.task_id,title:s.title,filename:s.filename,source_sha256:r.output_sha256,sha256,bytes,mode:file.mode,project_revision:r.project_revision,href:'/api/hud/projects/creative-worksheet/'+r.id+'/'+sha256,content:file.content});
 }
 return out.length<=3?out:[];
}
export async function projectCreativeWorksheets(db,project,revision,now){
 return (await creativeWorksheetRecords(db,project,revision,now)).map(({content,...ref})=>ref);
}
export async function creativeWorksheetFile(db,id,digest,now){
 if(!/^gc-objective-[a-f0-9]{40}$/.test(id||'')||!HASH.test(digest||''))return null;
 const f=(await creativeWorksheetRecords(db,PROJECT,null,now)).find(x=>x.id===id&&x.sha256===digest);if(!f)return null;
 return new Response(f.content,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="ROVOR-'+f.filename+'"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-ROVOR-Artifact-SHA256':f.sha256,'Content-Security-Policy':"default-src 'none'; sandbox"}});
}
