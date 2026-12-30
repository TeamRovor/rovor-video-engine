import {campaignKind} from './service-campaign-renderer.mjs';
import {publicServiceLabel,SERVICE_FIT_LABEL} from './service-page-renderer.mjs';
import {isServiceCoverage,serviceCoverageLabels} from './service-coverage-opportunities.mjs';
// Deterministic checks for authorized reusable creative-production files.
// No guessing about live customer assets or project specifications.
const MANIFEST='rovor-video-asset-manifest-20261228',QC='rovor-video-export-qc-20261228',ROUNDTRIP='rovor-composite-roundtrip-20261228',CROSSWALK='rovor-client-media-handoff-crosswalk-20261229';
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
 {title:'Client change-control register',exact:true,columns:'change_request,requested_by,scope_impact,schedule_impact,cost_impact,decision,status,approved_by',
  labels:['request logged','scope checked','schedule checked','estimate checked','decision recorded','handoff updated'],
  pending:['requested_by','scope_impact','schedule_impact','cost_impact','decision','status','approved_by']},
 {title:'Client asset release evidence register',exact:true,columns:'asset_role,source_reference,rights_evidence,approved_usage,restriction,check_action,status',
  labels:['footage','image','logo','font','audio','illustration'],pending:['source_reference','rights_evidence','approved_usage','restriction','status'],action:'check_action'},
 {title:'Media relink and version integrity register',
  columns:'check_item,expected_reference,actual_reference,verification_method,status,corrective_action,verified_by',
  pending:['actual_reference','status','verified_by'],action:'verification_method'},
 {title:'Asset provenance and rights evidence register',
  columns:'asset_role,source_reference,rights_evidence,usage_scope,restriction,verification_action,status',
  pending:['source_reference','rights_evidence','usage_scope','restriction','status'],action:'verification_action'},
 {title:'Moho and Blender interchange preflight',
  columns:'handoff_step,source_requirement,validation_method,recovery_action,observed_result,status,verified_by',
  pending:['observed_result','status','verified_by'],action:'validation_method'},
 {title:'Moho and Blender connection readiness checklist',columns:'check_item,tool,expected_capability,verification_method,observed_result,status,verified_by',pending:['observed_result','status','verified_by'],action:'verification_method',checks:[/moho.*(?:executable|version)|(?:executable|version).*moho/i,/blender.*(?:executable|version)|(?:executable|version).*blender/i,/moho.*(?:command|export)|(?:command|export).*moho/i,/blender.*headless|headless.*blender/i,/workspace.*path|path.*workspace/i,/render.*(?:retrieval|output)|(?:retrieval|output).*render/i]}
];
const column=x=>x.trim().toLowerCase().replace(/[ -]+/g,'_');
function handoffSchema(header){
 return handoffs.find(h=>h.exact?header.join(',')===h.columns:h.columns.split(',').every(k=>header.includes(k)));
}
export function verifiedHandoffTopic(header){
 return handoffSchema(header.map(column))?.title||null;
}
// A registration chart is an actual calibration instrument, not merely a
// worksheet with seven named rows. Distinct concentric circles have distinct
// radii; an equal-radii check rejects a correct original. Check each ring's
// center and horizontal/vertical dimensions against the source instead.
const CLIENT_HTML_REASON='Rewrite the same client-facing resource as clear customer copy. Remove internal infrastructure, AI routing, quotas, safeguards and private dossier language. Do not invent support systems, emailed approvals or commitments. Follow the requested sections; an onboarding guide is not another FAQ.';
// A structurally valid page can still be unusable customer collateral. Only
// the exact approved business HTML continuation brief enters this check; it
// must not leak irrelevant internal platform details or repeat the source FAQ.
export function clientHtmlQualityRule(taskId,brief,artifact){
 if(!/^walter-continuation-[a-f0-9]{40}$/.test(taskId)||typeof brief!=='string'||!brief.startsWith('Walter: create a distinct HTML companion for ROVOR business operations and client-ready website services.')||typeof artifact!=='string')return null;
 const visible=artifact.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&(?:nbsp|#160);/gi,' ').replace(/\s+/g,' ');
 if(/\b(?:VPS|OmniRoute|Mac dependencies|zero[- ]cost (?:routing|effectiveness)|private dossier|active safeguards|provider routing|AI credits|centralized ticketing log)\b/i.test(visible))return 'template_structure';
 if(/not another FAQ/i.test(brief)&&/<h[1-6]\b[^>]*>[^<]*\bFAQ\b/i.test(artifact))return 'template_structure';
 // The verified onboarding guide can now seed a genuinely different copy
 // deck. A second guide or generic task list is not that deliverable.
 if(/Website content preparation pack/i.test(brief)){
  const headings=[...artifact.matchAll(/<h[2-4]\b[^>]*>([\s\S]*?)<\/h[2-4]\s*>/gi)].map(m=>m[1].replace(/<[^>]+>/g,' ').trim());
  const pages=[/\bhome(?:page)?\b/i,/\bservices?\b/i,/\babout\b/i,/\b(?:work|portfolio)\b/i,/\b(?:contact|inquiry)\b/i];
  if(pages.some(pattern=>!headings.some(h=>pattern.test(h)))||visible.trim().length<600||
     !/\b(?:evidence|facts|proof|reference)\b/i.test(visible)||!/\b(?:asset|image|photo|visual)\b/i.test(visible)||
     !/\b(?:call to action|CTA|next step|contact)\b/i.test(visible)||!/(?:\bPending\b|\[[^\]]{3,80}\])/i.test(visible))return 'template_structure';
 }

 return null;
}
// The actual private public-service brief leaves commercial terms unspecified.
// An independent model ACCEPT is not permission to invent commitments. Flag
// only clear fixed promises, not conditional examples or agreed scope options.
export function serviceHtmlQualityRule(taskId,brief,artifact){
 const service=serviceCoverageLabels.find(({key})=>taskId==='service-coverage-'+key+'-v1');
 const guide=taskId==='service-catalog-fit-guide-v1'&&publicServiceLabel(brief)===SERVICE_FIT_LABEL;
 const campaign=typeof taskId==='string'&&taskId.startsWith('service-catalog-campaign-')&&campaignKind(brief);
 if((!campaign&&!guide&&(!service||publicServiceLabel(brief)!==service.label))||typeof artifact!=='string')return null;
 if(guide&&(!serviceCoverageLabels.every(({label})=>artifact.includes('<h2>'+label.replaceAll('&','&amp;')+'</h2>'))||!/\b(?:choose|select|primary|start|prioritize)\b/i.test(artifact)||!/\b(?:combine|together|alongside|pair|also)\b/i.test(artifact)||!/\b(?:discovery|conversation|discuss)\b/i.test(artifact)))return 'template_structure';
 const visible=artifact.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<\/(?:p|li|section|article|h[1-6])\s*>/gi,'. ').replace(/<[^>]+>/g,' ').replace(/&(?:nbsp|#160);/gi,' ').replace(/&(?:mdash|ndash);/gi,' ').replace(/\s+/g,' ');
 // Actual live guide described HTML tags, inline CSS, and packaging its
 // own file rather than helping a client prepare for customer experience work.
 if(campaign&&/\b(?:HTML companion|HTML file structure|semantic tags|CSS is inlined|inline CSS|validation check on the HTML code|private asset (?:library|repository)|zip archive labeled|archive the validated HTML file)\b/i.test(visible))return 'template_structure';
 const number='(?:[0-9]+|one|two|three|four|five|six|seven|eight|nine|ten|unlimited)';
 const fixed=new RegExp('\\b'+number+'\\s+(?:included |free |complimentary )?(?:rounds? (?:of )?(?:changes|revisions?|feedback)|revisions?)(?:\\b|$)','i');
 const conditional=/\b(?:if agreed|as agreed|subject to|if requested|where appropriate|depending on|for example|may include|can include|could include|agree (?:on|the|whether|which)|confirm (?:the|which|whether)|to be agreed)\b/i;
 const provided=/\b(?:all|each|every|final)\s+(?:assets?|deliverables?|files?)\b[^.!?]{0,100}\b(?:provided|delivered|include|supplied)\b[^.!?]{0,100}\b(?:AI|PSD|EPS|SVG|PDF|INDD|FIG|Figma)\b/i;
 const recurring=/\b(?:monthly|weekly|daily|quarterly)\s+(?:performance |progress |analytics )?(?:dashboards?|reports?|updates?|monitoring)\b/i;
 const deadline=new RegExp('\\b(?:within|in)\\s+'+number+'\\s+(?:business |calendar )?(?:days?|weeks?|hours?)\\b','i');
 const guarantee=/\b(?:guaranteed (?:results?|rankings?|sales?|leads?|delivery|turnaround)|guarantee (?:results?|rankings?|sales?|leads?)|unlimited revisions?|free revisions?)\b/i;
 return visible.split(/[.!?]+\s*/).some(sentence=>!conditional.test(sentence)&&(fixed.test(sentence)||provided.test(sentence)||recurring.test(sentence)||deadline.test(sentence)||guarantee.test(sentence)))?'template_structure':null;
}
export function supervisorQualityReason(rule,taskId,artifactType,brief=null){
 if(rule==='template_structure'&&artifactType==='html'&&typeof taskId==='string'&&taskId.startsWith('service-catalog-campaign-'))return 'Write real customer-facing business copy for the exact service and customer context. Remove instructions about creating HTML, code, formatting, packaging or storing the document, and remove unapproved promises, timelines or fixed formats. Keep practical business questions, evidence, scope, quality and next steps.';
 if(rule==='template_structure'&&artifactType==='html'&&(isServiceCoverage(taskId)||taskId==='service-catalog-fit-guide-v1'))return 'Remove unapproved revision counts, specified delivery formats, fixed reporting cadence, guaranteed results and fixed timelines. Explain how those terms will be agreed in the project scope. Preserve the exact service, practical stages and invitation; no publication or client commitments.';
 if(rule==='template_structure'&&artifactType==='html'&&typeof brief==='string'&&/Website content preparation pack/i.test(brief))return 'Produce a real five-page copy deck: Home, Services, About, Work or Portfolio, Contact or Inquiry. Give each page copy, specific facts/evidence needed, asset role and call to action. Unknown facts stay Pending. Remove internal details and do not repeat the onboarding guide.';
 if(rule==='template_structure'&&artifactType==='html')return CLIENT_HTML_REASON;
 if(rule==='template_structure'&&taskId===CROSSWALK)return 'Use six exact asset roles and nine requested columns; each role needs its own input, required check and delivery role. Leave received file, version, observed result and evidence empty and status Pending.';
 if(rule==='template_structure'&&taskId===ROUNDTRIP)return 'For both Blender and Moho, compare source and exported chart first; each concentric ring must share a common center, have matching horizontal and vertical diameters within that ring, and retain its own source diameter. Different rings must not have equal radii. Keep observed, result and evidence blank.';
 return SUPERVISOR_QUALITY_REASONS[rule];
}
function roundtripQuality(header,rows){
 const required='application,check,expected_reference,measurement_method,observed,result,evidence'.split(',');
 if(header.length!==required.length||new Set(header).size!==header.length||required.some(k=>!header.includes(k))||rows.some(r=>r.length!==header.length))return 'template_structure';
 const value=(r,k)=>r[header.indexOf(k)].trim();
 if(rows.some(r=>!['blender','moho'].includes(value(r,'application').toLowerCase())||!value(r,'check')||!value(r,'expected_reference')||!value(r,'measurement_method')||['observed','result','evidence'].some(k=>value(r,k)!=='')))return 'template_structure';
 for(const app of ['blender','moho']){
  const group=rows.filter(r=>value(r,'application').toLowerCase()===app);
  const checks=[/canvas|aspect/i,/center|centre.*cross/i,/100.*square|square/i,/corner/i,/concentric|circle/i,/5\s*%|5 percent/i,/10\s*%|10 percent/i];
  if(checks.some(pattern=>!group.some(r=>pattern.test(value(r,'check')))))return 'template_structure';
  const circle=group.find(r=>/concentric|circle/i.test(value(r,'check')));
  const method=value(circle,'measurement_method');
  if(!/\b(?:horizontal|x.axis|x diameter)\b/i.test(method)||!/\b(?:vertical|y.axis|y diameter)\b/i.test(method)||!/\b(?:centers?|centres?)\b/i.test(method)||!/\b(?:source|original|reference)\b/i.test(method)||!/\b(?:diameters?|radii|radius)\b/i.test(method)||/\b(?:all|different|distinct) (?:rings|circles) (?:must have|should have|have|require) (?:equal|the same|same) (?:radii|radius|diameters?)/i.test(method))return 'template_structure';
 }
 return null;
}
// The crosswalk connects independently validated manifest and export QC
// prerequisites to the actual client handoff gap. It records no private
// asset observations or approvals before the owner supplies real files.
function mediaHandoffCrosswalkQuality(header,rows){
 const required='asset_role,required_input,verification_check,delivery_role,received_file,version,observed_result,evidence,status'.split(',');
 if(header.join(',')!==required.join(',')||rows.length!==6||rows.some(r=>r.length!==required.length))return 'template_structure';
 const rights=/rights|permission|licen[cs]e|clearance/i,play=/play|watch|view/i;
 const checks=new Map([
 ['source footage',[play,rights]],
 ['audio',[/clarity|intelligib|audib|listen/i,rights]],
 ['brand artwork',[/approved|agreed/i,/brand|artwork|logo/i,rights]],
 ['caption file',[/spell|accuracy|accurate/i,/sync|timing|align/i]],
 ['master video export',[/format|specification|codec/i,play]],
 ['social cut',[/approved|agreed/i,/variant|platform|channel|version/i,/caption|subtitle/i]]
 ]);
 const roles=new Set(),delivery=new Set();
 const fixed=/\b\d{1,4}\s*[x×:]\s*\d{1,4}\b|\b\d+(?:\.\d+)?\s*(?:fps|db|ms|hz|kbps|mbps)\b|\b[a-z0-9_-]+\.(?:mp4|mov|wav|png|srt|vtt)\b|https?:\/\//i;
 for(const row of rows){
  const [role,input,check,roleOut,...rest]=row.map(v=>v.trim()),key=role.toLowerCase(),patterns=checks.get(key);
  if(!patterns||roles.has(key)||delivery.has(roleOut.toLowerCase())||[input,check,roleOut].some(v=>v.length<4||pending(v)||fixed.test(v))||patterns.some(x=>!x.test(check))||
   rest.slice(0,4).some(v=>v!=='')||rest[4].toLowerCase()!=='pending')return 'template_structure';
  roles.add(key);delivery.add(roleOut.toLowerCase());
 }
 return null;
}
export function supervisorQualityRule(taskId,artifact,brief=null){
 const continuation=/^walter-continuation-[a-f0-9]{40}$/.test(taskId);
 if((!continuation&&![MANIFEST,QC,ROUNDTRIP,CROSSWALK].includes(taskId))||typeof artifact!=='string')return null;
 const rows=csv(artifact);if(!rows||rows.length<2)return 'template_structure';
 const header=rows.shift().map(column);
 if(taskId===ROUNDTRIP)return roundtripQuality(header,rows);
 if(taskId===CROSSWALK)return mediaHandoffCrosswalkQuality(header,rows);
 if(continuation){
  const expected=typeof brief==='string'&&brief.startsWith('Walter: make one distinct missing operational CSV for ROVOR client delivery, onboarding and reliable delivery handoff.')?handoffs.find(h=>h.exact&&brief.includes('Build the '+h.title+'.')):null;
  if(expected&&header.join(',')!==expected.columns)return 'template_structure';
  // A task/status summary is not a usable operational worksheet. The
  // program must produce actual process-specific entries, not old titles.
  if(header.some(k=>!k)||new Set(header).size!==header.length)return 'template_structure';
  const schema=handoffSchema(header);
  if(schema){
   const key=header.indexOf(schema.columns.split(',')[0]),action=header.indexOf(schema.action);
   if(schema.labels&&(rows.length!==schema.labels.length||rows.some(r=>r.length!==header.length)||!schema.labels.every(k=>rows.filter(r=>r[key]?.trim().toLowerCase()===k).length===1)))return 'template_structure';
   const keys=new Set();
   for(const row of rows){
    const name=row[key]?.trim().toLowerCase();
    if(!name||keys.has(name)||(schema.action&&(!row[action]||pending(row[action])))||
      schema.pending.some(field=>!pending(row[header.indexOf(field)]||'')))return 'template_structure';
    keys.add(name);
   }
   if(schema.title==='Client asset release evidence register'&&(new Set(rows.map(r=>r[action].trim().toLowerCase())).size!==rows.length||rows.some(r=>r[action].trim().length<12||!/licen[cs]e|rights|permission|release|authoriz|usage|ownership|owner|terms|consent|source/i.test(r[action]))))return 'template_structure';
   if(schema.checks&&schema.checks.some(pattern=>![...keys].some(name=>pattern.test(name))))return 'template_structure';
   if(schema.title==='Moho and Blender connection readiness checklist'){
    const at=k=>header.indexOf(k),val=(r,k)=>(r[at(k)]||'').trim();
    const mohoVersion=rows.find(r=>/moho.*(?:executable|version)|(?:executable|version).*moho/i.test(val(r,'check_item')));
    const mohoExport=rows.find(r=>/moho.*(?:command|export)|(?:command|export).*moho/i.test(val(r,'check_item')));
    // Installation evidence is not an executed CLI; supported export
    // formats and exact command flags depend on the installed edition.
    if(!mohoVersion||!mohoExport||!/(?:bundle|plist|application metadata|installed app|about dialog)/i.test(val(mohoVersion,'verification_method'))||
      !/(?:vendor|manual|documentation|documented)/i.test(val(mohoExport,'verification_method'))||
      [mohoVersion,mohoExport].some(r=>/(?:--version|\bFBX\b|\bOBJ\b)/i.test(val(r,'expected_capability')+' '+val(r,'verification_method'))))return 'template_structure';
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
