// Deterministic checks for authorized reusable creative-production files.
// No guessing about live customer assets or project specifications.
const MANIFEST='rovor-video-asset-manifest-20261228',QC='rovor-video-export-qc-20261228';
const pending=s=>/^(?:\s*|pending|unknown|not yet (?:confirmed|assigned|verified)|tbd|to be (?:confirmed|assigned|verified))$/i.test(s.trim());
export const SUPERVISOR_QUALITY_REASONS=Object.freeze({
 manifest_unverified_fields:'Leave all unverified rights statuses, filenames, formats, specifications, versions and delivery locations blank or Pending; use clearly labeled reusable role rows, not fictional asset facts.',
 qc_unverified_specs:'Replace fixed asset IDs, aspect ratios, dimensions, frame rates, codec versions, audio thresholds, caption tolerances, safe margins, platform and filename assumptions with comparisons to the actual approved project requirements.',
 qc_recorded_decision:'Leave evidence, results and reviewer entirely blank until a real inspection occurs.',
 template_structure:'Use exact columns and distinct actionable rows. Leave unverified rights, observations, status and reviewer blank or Pending. Do not claim inspection.'
});
function csv(text){
 const rows=[];let row=[],field='',quoted=false;
 for(let i=0;i<text.length;i++){const ch=text[i];
  if(ch==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++;}else if(quoted||field==='')quoted=!quoted;else return null;}
  else if(!quoted&&ch===','){row.push(field);field='';}
  else if(!quoted&&(ch==='\n'||ch==='\r')){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(field);if(row.some(s=>s!==''))rows.push(row);row=[];field='';}
  else field+=ch;
 }
 if(quoted)return null;
 row.push(field);if(row.some(s=>s!==''))rows.push(row);return rows;
}
// Match the authorized worksheet by its entire schema, including reordered
// columns. Only a fixed label ever leaves this classifier, never a cell.
const handoffs=[
 {title:'Media relink and version integrity register',
  columns:'check_item,expected_reference,actual_reference,verification_method,status,corrective_action,verified_by',
  pending:['actual_reference','status','verified_by'],action:'verification_method'},
 {title:'Asset provenance and rights evidence register',
  columns:'asset_role,source_reference,rights_evidence,usage_scope,restriction,verification_action,status',
  pending:['source_reference','rights_evidence','usage_scope','restriction','status'],action:'verification_action'},
 {title:'Moho and Blender interchange preflight',
  columns:'handoff_step,source_requirement,validation_method,recovery_action,observed_result,status,verified_by',
  pending:['observed_result','status','verified_by'],action:'validation_method'}
];
const column=x=>x.trim().toLowerCase().replace(/[ -]+/g,'_');
function handoffSchema(header){
 return handoffs.find(h=>h.columns.split(',').every(k=>header.includes(k)));
}
export function verifiedHandoffTopic(header){
 return handoffSchema(header.map(column))?.title||null;
}
export function supervisorQualityRule(taskId,artifact){
 const continuation=/^walter-continuation-[a-f0-9]{40}$/.test(taskId);
 if((!continuation&&![MANIFEST,QC].includes(taskId))||typeof artifact!=='string')return null;
 const rows=csv(artifact);if(!rows||rows.length<2)return 'template_structure';
 const header=rows.shift().map(column);
 if(continuation){
  // A task/status summary is not a usable operational worksheet. The
  // program must produce actual process-specific entries, not old titles.
  if(header.some(k=>!k)||new Set(header).size!==header.length)return 'template_structure';
  const schema=handoffSchema(header);
  if(schema){
   const key=header.indexOf(schema.columns.split(',')[0]),action=header.indexOf(schema.action);
   const keys=new Set();
   for(const row of rows){
    const name=row[key]?.trim().toLowerCase();
    if(!name||keys.has(name)||!row[action]||pending(row[action])||
      schema.pending.some(field=>!pending(row[header.indexOf(field)]||'')))return 'template_structure';
    keys.add(name);
   }
  }
  const taskSummary=['task_id','title','status','description'].every(k=>header.includes(k));
  return taskSummary||rows.length<6||header.length<4||rows.some(r=>r.length!==header.length)||(!schema&&new Set(rows.map(r=>r[0]?.trim()).filter(Boolean)).size<6)?'template_structure':null;
 }
 const aliases={asset_role:['asset_role','role'],rights_status:['rights_status','rights'],version:['version'],delivery_location:['delivery_location','location'],filename:['filename','file_name']};
 const index=k=>(aliases[k]||[k]).map(x=>header.indexOf(x)).find(x=>x>=0)??-1;
 const required=taskId===MANIFEST?['asset_id','asset_role','filename','format','aspect_ratio','duration','rights_status','version','delivery_location','notes']:['check_id','asset_id','category','inspection','evidence','result','notes','reviewer'];
 if(required.some(k=>index(k)<0)||rows.some(r=>r.length!==header.length))return 'template_structure';
 const val=(r,k)=>r[index(k)]||'';
 if(taskId===MANIFEST){
  if(rows.length<6)return 'template_structure';
  return rows.some(r=>['filename','format','aspect_ratio','duration','rights_status','version','delivery_location'].some(k=>!pending(val(r,k))))?'manifest_unverified_fields':null;
 }
 if(rows.length<12)return 'template_structure';
 if(rows.some(r=>['evidence','result','reviewer'].some(k=>val(r,k).trim()!=='')))return 'qc_recorded_decision';
 // Fixed delivery parameters are not part of the canonical brief. Do not
 // reject ordinary check IDs, examples of roles, or references to agreed specs.
 const fixed=/\b\d{1,4}\s*[x×:]\s*\d{1,4}\b|\b\d+(?:\.\d+)?\s*(?:fps|db|ms|%|hz|kbps|mbps|kbit|mbit)(?![a-z0-9])|(?:\bH\.?26[45]\b|\bHEVC\b|\bHDMI\b|\blevel\s+\d(?:\.\d)?\b|\b[a-z0-9_-]+\.(?:mp4|mov|mkv|avi)\b)/i;
 return rows.some(r=>!pending(val(r,'asset_id'))||fixed.test(val(r,'inspection')+' '+val(r,'notes')))?'qc_unverified_specs':null;
}
