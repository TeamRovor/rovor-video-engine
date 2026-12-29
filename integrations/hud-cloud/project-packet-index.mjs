// A private offline table of contents. Only actual packaged members are links.
// Titles are data, never markup or executable code. No network or scripts.
const safePath=/^(?:PROJECT-BRIEF\.txt|website\/(?:social-content|services|services-repaired|service-catalog)\.html|client\/(?:quote-and-asset-intake\.xlsx|media-handoff-workbook\.xlsx|delivery-and-acceptance\.md)|employee\/[a-z0-9-]{1,150}\.txt|terminal\/[a-f0-9]{32}\.zip|python\/[a-f0-9]{32}\.(?:csv|html|svg)|recovered\/[a-f0-9]{32}\.(?:csv|html)|portfolio\/motion-edition-[a-f0-9]{32}\.html|creative\/(?:video-shot-continuity|moho-rig-handoff|blender-scene-manifest)\.csv|documents\/[a-f0-9-]{36}\.(?:txt|md|json))$/;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label=(value,fallback)=>typeof value==='string'&&value.trim()&&!/[\x00-\x1f\x7f]/.test(value)?value.trim().replace(/^Walter: Source follow-through ·\s*/,'').replace(/^Correct\s+/,'').split(' (')[0].slice(0,120):fallback;
const groups=[
 ['start','Project overview','◉'],['client','Client forms & handoff','▤'],['web','Website & presentation','◇'],
 ['creative','Editable creative files','✦'],['media','Studio media & source','▣'],['docs','Linked documents','▧'],['drafts','Saved employee drafts','≡']
];
function card(e){
 if(!e||typeof e.path!=='string'||!safePath.test(e.path))return null;
 const p=e.path;
 switch(e.kind){
  case 'owner_project_brief':return ['start','Project brief','Current saved plan'];
  case 'blank_client_quote_template':case 'derived_client_quote_workbook':return ['client','Quote & asset intake workbook','Excel · blank working template'];
  case 'verified_client_media_workbook':return ['client','Client media handoff workbook','Excel · five verified working sheets'];
  case 'derived_client_handoff':return ['client','Delivery & acceptance checklist','Editable working copy'];
  case 'rendered_employee_website':return ['web',p.endsWith('social-content.html')?'Social & content service page':p.endsWith('services-repaired.html')?'Website service page · latest draft':'Website service page','Editable HTML · private draft'];
  case 'reviewed_service_catalog':return ['web','ROVOR service catalog','Four independently reviewed service pages'];
  case 'project_motion_portfolio':return ['web','ROVOR motion portfolio','Offline HTML presentation'];
  case 'project_python_artifact':return [e.artifact_type==='html'?'web':'creative',label(e.title,'Editable '+String(e.artifact_type).toUpperCase()+' file'),String(e.artifact_type).toUpperCase()+' · saved working file'];
  case 'project_creative_worksheet':return ['creative',label(e.title,'Editable creative worksheet'),e.mode==='reviewed_csv'?'CSV · reviewed by Walter':'CSV · validated blank template'];
  case 'project_recovered_template':return [p.endsWith('.html')?'web':'creative',label(e.title,'Recovered working file'),p.endsWith('.html')?'Editable HTML · working copy':'CSV · editable worksheet'];
  case 'project_terminal_archive':return ['media',label(e.title,({website_starter_kit:'Website starter kit',brand_asset_kit:'Brand asset kit',brand_motion_clip:'Brand motion clip',brand_raster_kit:'Transparent logo & app icon kit',blender_studio_scene:'Blender studio source & preview'})[e.operation]||'Studio archive'),'ZIP · extract to open'];
  case 'linked_owner_document':return ['docs',label(e.original_name,'Linked document'),'Existing private document'];
  case 'verified_employee_result':return ['drafts',label(e.title,'Saved employee draft'),e.review==='kept'?'Kept working notes':'Private working notes'];
  default:return null;
 }
}
export function renderProjectPacketIndex(entries){
 if(!Array.isArray(entries)||entries.length>64)throw Error('project_index_evidence_invalid');
 const sections=groups.map(([key,title,icon])=>{
  const rows=entries.map(e=>[e,card(e)]).filter(([e,c])=>c?.[0]===key);
  if(!rows.length)return '';
  const body=rows.map(([e,c])=>'<a class="file" href="'+esc(e.path)+'"><span class="icon" aria-hidden="true">'+icon+'</span><span><strong>'+esc(c[1])+'</strong><small>'+esc(c[2])+'</small></span><span class="arrow" aria-hidden="true">›</span></a>').join('');
  return key==='drafts'?'<details><summary>'+title+'</summary><div class="cards">'+body+'</div></details>':'<section><h2>'+title+'</h2><div class="cards">'+body+'</div></section>';
 }).join('');
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>ROVOR · Start here</title><style>*{box-sizing:border-box}body{margin:0;background:#111824;color:#eef5ff;font:16px/1.45 system-ui,-apple-system,sans-serif}main{max-width:860px;margin:auto;padding:clamp(18px,5vw,44px)}header{padding:0 0 24px;border-bottom:1px solid #3e4c60}.brand{color:#9bd9f3;font-size:12px;letter-spacing:.16em;font-weight:800}h1{font-size:clamp(26px,5vw,40px);line-height:1.1;margin:10px 0 12px}p{color:#c6d1df;margin:0 0 8px}h2,summary{font-size:18px;margin:25px 0 12px;font-weight:700}details:not([open]) .cards{display:none}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:10px}.file{display:flex;align-items:center;gap:12px;border:1px solid #3b4c61;background:#1b2839;border-radius:15px;padding:13px;text-decoration:none;color:#f1f7ff;min-width:0;overflow-wrap:anywhere}.file:hover{border-color:#96d7f5;background:#25384c}.file:focus-visible,summary:focus-visible{outline:3px solid #9bd9f3;outline-offset:3px}.icon{display:grid;place-items:center;width:40px;height:40px;flex:0 0 40px;border-radius:12px;background:#29455b;color:#a2e1fa;font-size:22px}.file strong{display:block;font-size:15px}.file small{display:block;color:#c0ccdb;margin-top:4px}.arrow{margin-left:auto;color:#a2e1fa;font-size:24px}footer{margin-top:30px;padding-top:16px;border-top:1px solid #3e4c60;color:#aebccc;font-size:13px}</style></head><body><main><header><div class="brand">ROVOR DIGITAL</div><h1>Your project files</h1><p>Extract the ZIP first, then open this page. Select a file below to open the saved working copy.</p><p>Private materials only. Review before sharing or publishing.</p></header>'+sections+'<footer>Technical source and verification details remain in the package manifest. Working files are not client approval.</footer></main></body></html>';
}
