// Existing project library, not a second storage system. Only exact saved
// archive paths from the authenticated project response are rendered.
const names={website_starter_kit:'Website starter kit',brand_asset_kit:'ROVOR brand kit',brand_motion_clip:'Silent logo animation',brand_raster_kit:'Transparent logo PNG and app icon kit',blender_studio_scene:'Editable Blender studio scene and preview'};
// The project library is one responsive workspace; selection never creates another scroll container.
export function mountProjectLayout(doc,make,rows,editor){
 const layout=make(doc,'div','rw-project-layout'),back=make(doc,'button','rw-button rw-project-back','‹ All projects');
 back.type='button';back.onclick=()=>{rows.scrollIntoView({block:'start'});let selected=rows.querySelector('[aria-current=true]');(selected||rows.querySelector('button'))?.focus({preventScroll:true});};
 editor.prepend(back);
 layout.append(rows,editor,make(doc,'style','',`
 .rw-project-layout{display:grid;align-items:start;grid-template-columns:minmax(0,1fr);gap:18px;min-width:0}
 .rw-project-layout .rw-project-rows{gap:8px;scroll-margin-top:84px}
 .rw-project-layout .rw-project-row{border-radius:15px;background:linear-gradient(145deg,#142739,#101c29);min-height:76px}
 .rw-project-layout .rw-project-row[aria-current=true]{border-color:#82dcff;background:linear-gradient(145deg,#234559,#142b3a);box-shadow:inset 3px 0 #8ee6ff}
 .rw-project-layout .rw-project-name strong{font-size:14px;line-height:1.26}.rw-project-layout .rw-project-name small{font-size:12px;line-height:1.45}
 .rw-project-layout .rw-project-editor{scroll-margin-top:84px}.rw-project-layout .rw-project-editor h3{overflow-wrap:anywhere;scroll-margin-top:84px}
 .rw-project-layout .rw-project-back{justify-self:start;font-size:12px;min-height:44px}
 @media(min-width:1130px){
 .rw-project-layout:has(.rw-project-editor:not([hidden])){grid-template-columns:minmax(220px,25%) minmax(0,1fr);gap:22px}
 .rw-project-layout .rw-project-editor{border-top:0;border-left:1px solid #b8dafa25;padding:0 0 0 20px}
 .rw-project-layout .rw-project-row{grid-template-columns:minmax(0,1fr) 14px;gap:6px;padding:13px}
 .rw-project-layout .rw-project-name{grid-column:1;grid-row:1}.rw-project-layout .rw-project-stage{grid-column:1;grid-row:2;justify-self:start}.rw-project-layout .rw-project-chevron{grid-column:2;grid-row:1}
 .rw-project-layout .rw-project-back{display:none}
 }`));
 return layout;
}
export function focusProjectHeading(heading,win){
 heading.setAttribute('tabindex','-1');heading.focus({preventScroll:true});
 if(win.innerWidth<1130)(heading.parentElement||heading).scrollIntoView({block:'start'});
}
export function markProjectSelection(rows,id){
 for(const row of rows.querySelectorAll?.('[data-project-id]')||[])row.setAttribute('aria-current',String(row.dataset.projectId===id));
}
export function projectFileTitle(title){
 if(typeof title!=='string')return '';
 const cleaned=title.replace(/^Walter: next operational file after .+$/i,'Saved operational worksheet').replace(/^(?:Create|Build|Prepare|Design) (?:the |a |an )?(?:editable |reusable )?/i,'');
 return cleaned?cleaned[0].toUpperCase()+cleaned.slice(1):title;
}
export function mountProjectTerminalFiles({doc,make,linked,icon}){
 const box=make(doc,'section','rw-panel rw-project-shelf');box.hidden=true;
 const title=make(doc,'div','rw-project-shelf-heading'),list=make(doc,'div','rw-list rw-project-file-grid'),media=make(doc,'div','rw-list rw-project-group rw-project-file-grid rw-project-media-grid'),progress=make(doc,'div','rw-list rw-project-group rw-project-file-grid'),toolsList=make(doc,'div','rw-list');
 const fileHeading=make(doc,'h3','','Saved project files'),jump=make(doc,'div','rw-actions'),studioJump=make(doc,'button','rw-button','Studio media ↓'),progressJump=make(doc,'button','rw-button','Progress ↓');
 studioJump.type=progressJump.type='button';studioJump.onclick=()=>mediaTitle.scrollIntoView({block:'start'});progressJump.onclick=()=>progressTitle.scrollIntoView({block:'start'});jump.append(studioJump,progressJump);title.append(fileHeading,jump);
 const mediaTitle=make(doc,'h3','rw-project-group-title','Studio media and source files'),progressTitle=make(doc,'h3','rw-project-group-title','Verified project progress');
 box.append(title,list,mediaTitle,media,progressTitle,progress,toolsList,make(doc,'style','',`\n/* Project files are grouped by how they are used, not their technical receipts. */\n.rw-project-file-head{display:flex;align-items:center;gap:12px;min-width:0}\n.rw-project-file-head .rw-file-icon{flex:none}\n.rw-project-file-head .rw-file-name{min-width:0;display:grid;gap:4px}\n.rw-project-file-head strong{overflow-wrap:anywhere;font-size:14px}\n.rw-project-file-head small{color:#9db7ce;font-size:12px}\n.rw-project-group-title{margin:18px 0 10px;font-size:16px;letter-spacing:-.01em}\n.rw-project-group-title[hidden]{display:none!important}\n.rw-project-original{margin-top:4px;color:#a6b9cc;font-size:12px}\n.rw-project-original summary{padding:6px;cursor:pointer;min-height:32px}\n.rw-project-original a{margin-top:8px}\n@media(max-width:520px){.rw-project-file-head{gap:9px}.rw-project-file-head strong{font-size:13px}.rw-project-group-title{margin-top:16px}}\n\n.rw-project-group[hidden]{display:none!important}
 .rw-project-shelf{min-width:0;padding:14px!important}
 .rw-project-shelf-heading{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:12px}.rw-project-shelf-heading h3{margin:0}
 .rw-project-shelf-heading .rw-button{min-height:44px;font-size:12px;padding:7px 10px}
 .rw-project-shelf-heading button[hidden]{display:none!important}
 .rw-project-shelf .rw-project-file-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:10px;align-items:stretch}
 .rw-project-shelf .rw-project-file-grid>.rw-list-item{display:flex;flex-direction:column;gap:9px;border:1px solid #b8dafa25;border-radius:15px;padding:12px;background:linear-gradient(152deg,#142638,#0e1b28);min-width:0}
 .rw-project-shelf .rw-project-file-grid>.rw-list-item>a:last-child,.rw-project-shelf .rw-project-file-grid>.rw-list-item>.rw-actions{margin-top:auto}
 .rw-project-shelf .rw-project-file-grid .rw-button{min-height:44px;font-size:12px;justify-content:center;text-align:center;white-space:normal;overflow-wrap:anywhere}
 .rw-project-shelf .rw-project-file-grid .rw-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
 .rw-project-shelf .rw-project-file-grid .rw-actions>.rw-button{flex:1 1 110px}
 .rw-project-shelf .rw-project-group-title{scroll-margin-top:84px}
 .rw-project-thumbnail{width:100%;aspect-ratio:16/9;object-fit:contain;display:block;border-radius:10px;background:#08111b;border:1px solid #b8dafa16}
 .rw-project-thumbnail[hidden]{display:none!important}
 @media(max-width:520px){.rw-project-shelf{padding:10px!important}.rw-project-shelf .rw-project-file-grid{grid-template-columns:minmax(0,1fr)}}
 `));
 const symbols={doc:'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6',page:'M3 5h18v14H3zM3 9h18M7 13h5m-5 3h8',motion:'M5 3h14v18H5zM10 9l5 3-5 3z',asset:'M12 3l8 5v8l-8 5-8-5V8zM12 12l8-4M12 12L4 8m8 4v9',check:'M4 7h16v13H4zM8 7V4h8v3M9 13l2 2 4-4'};
 function cardHeader(card,kind,label,caption){
  const row=make(doc,'div','rw-project-file-head'),mark=make(doc,'span','rw-file-icon'),copy=make(doc,'span','rw-file-name');
  mark.setAttribute?.('aria-hidden','true');if(typeof icon==='function')mark.append(icon(doc,symbols[kind]||symbols.doc));else mark.textContent=kind==='motion'?'▶':'▤';
  copy.append(make(doc,'strong','',label),make(doc,'small','',caption));row.append(mark,copy);card.append(row);
 }

 function appendReview(card,ref){
  const r=ref.independent_review;
  if(!r)return;
  const verified=r.verified===true&&r.state==='needs_review'&&['walter_accepted','walter_escalated'].includes(r.verdict)&&typeof r.provider==='string'&&Number.isSafeInteger(r.tokens_input)&&r.tokens_input>0&&Number.isSafeInteger(r.tokens_output)&&r.tokens_output>0;
  const label=verified?(r.verdict==='walter_accepted'?'Independent copy review: accepted (not publication approval)':'Independent copy review: needs further review'):r.state==='queued'||r.state==='running'?'Independent copy review in progress':'Independent copy review not verified';
  card.append(make(doc,'small','',label));
  if(verified&&typeof r.reason==='string'&&r.reason.length>0&&r.reason.length<=800){const detail=make(doc,'details','rw-project-original');detail.append(make(doc,'summary','','Internal review details'),make(doc,'small','',r.reason));card.append(detail);}
 }
 function load(rows,website,python,social,checks,revision,portfolio,recovered,motionEdition,businessDocs,quote,creativeWorksheets,mediaWorkbook,serviceCatalog){
  list.replaceChildren();media.replaceChildren();progress.replaceChildren();toolsList.replaceChildren();box.hidden=true;media.hidden=mediaTitle.hidden=progress.hidden=progressTitle.hidden=studioJump.hidden=progressJump.hidden=true;
  const states={ready:'Ready',queued:'Queued',executing:'Running',blocked:'Needs internal work',verified:'Verified',waiting_for_review:'Private draft ready'};
  if(Array.isArray(checks)&&checks.length<=4&&Number.isSafeInteger(revision))for(const c of checks){
   if(!c||!Object.hasOwn(states,c.state)||!Number.isSafeInteger(c.checked_at)||c.checked_at<1||
      ![c.objective,c.employee,c.next_action].every(s=>typeof s==='string'&&s.length>0&&s.length<=180))continue;
   const digest=typeof c.artifact_sha256==='string'&&/^[a-f0-9]{64}$/.test(c.artifact_sha256);
   const verified=['verified','waiting_for_review'].includes(c.state);
   const card=make(doc,'div','rw-list-item');
   card.style.minWidth='0';card.style.overflowWrap='anywhere';
   cardHeader(card,'check',c.objective,verified&&!digest?'Still being verified':states[c.state]);
   card.append(make(doc,'span','',verified&&!digest?'Internal verification is pending.':c.next_action));
   progress.append(card);progress.hidden=progressTitle.hidden=progressJump.hidden=false;box.hidden=false;
  }
  if(/^service-catalog-v1-[a-f0-9]{32}$/.test(serviceCatalog?.id||'')&&/^[a-f0-9]{64}$/.test(serviceCatalog.sha256||'')&&serviceCatalog.revision===revision&&serviceCatalog.source_count===4&&Number.isSafeInteger(serviceCatalog.bytes)&&serviceCatalog.bytes>=1000&&serviceCatalog.bytes<=40000&&serviceCatalog.href==='/api/hud/projects/website-preview/a8c81b20-2dd6-4cf6-a839-881339d22901/'+serviceCatalog.id+'/'+serviceCatalog.sha256){
   const card=make(doc,'div','rw-list-item'),actions=make(doc,'div','rw-actions'),preview=linked(doc,'Open service catalog',serviceCatalog.href,'rw-button'),download=linked(doc,'Download editable HTML',serviceCatalog.href+'?download=1','rw-button');
   preview.target='_blank';preview.rel='noopener noreferrer';download.rel='noreferrer';download.download='rovor-service-catalog.html';cardHeader(card,'page','ROVOR service catalog','Four independently reviewed service pages');actions.append(preview,download);card.append(actions);list.append(card);box.hidden=false;
  }
  if(mediaWorkbook?.kind==='verified_client_media_workbook'&&mediaWorkbook.project_id==='1cefd927-4346-4b7e-8fe0-0c84b77a51a1'&&mediaWorkbook.revision===revision&&mediaWorkbook.source_count===5&&Number.isSafeInteger(mediaWorkbook.bytes)&&mediaWorkbook.bytes>0&&mediaWorkbook.bytes<=250000&&/^[a-f0-9]{64}$/.test(mediaWorkbook.sha256||'')&&mediaWorkbook.href==='/api/hud/projects/client-media-workbook?id='+mediaWorkbook.project_id+'&revision='+revision+'&sha256='+mediaWorkbook.sha256){
   const card=make(doc,'div','rw-list-item'),download=linked(doc,'Download editable workbook',mediaWorkbook.href,'rw-button');download.download='';download.rel='noreferrer';cardHeader(card,'doc','Client media handoff workbook','Excel · 5 verified working sheets');card.append(download);list.append(card);box.hidden=false;
  }
  if(quote?.kind==='blank_client_quote_template'&&quote.project_id==='1cefd927-4346-4b7e-8fe0-0c84b77a51a1'&&quote.revision===revision&&quote.bytes===7550&&quote.sha256==='aa3f1b38b0a535d5733f9730f68cf131bb839b0e26c27ff2dbb059f021cefa46'&&quote.href==='/api/hud/projects/client-quote-template?id='+quote.project_id+'&revision='+revision){
   const card=make(doc,'div','rw-list-item'),download=linked(doc,'Download editable workbook',quote.href,'rw-button');download.download='';download.rel='noreferrer';cardHeader(card,'doc','Quote and asset intake workbook','Blank working template · ready to edit');card.append(download);list.append(card);box.hidden=false;
  }
  const approvedBusinessIds=['gc-biz-client-operations-intake-v1','gc-biz-client-operations-intake-correction-v1','gc-biz-client-operations-delivery-v1','gc-biz-inquiry-response-kit-v1','gc-biz-local-website-seo-kit-v1'];
  if(Array.isArray(businessDocs)&&businessDocs.length<=5)for(const file of businessDocs){
   if(!file||file.verified!==true||!approvedBusinessIds.includes(file.id)||!/^[a-f0-9]{64}$/.test(file.sha256||'')||file.href!=='/api/hud/workforce/artifact/'+file.id+'/'+file.sha256+'/reviewed-docx'||typeof file.title!=='string'||!file.title.trim()||file.title.length>180)continue;
   const card=make(doc,'div','rw-list-item'),download=linked(doc,'Download editable document',file.href,'rw-button');download.download='';download.rel='noreferrer';cardHeader(card,'doc',file.title,'Reviewed by Walter · Private working copy');card.append(download);list.append(card);box.hidden=false;
  }
  const worksheetNames={'rovor-creative-video-shot-list-20261228':'Video shot & edit continuity sheet','rovor-creative-moho-rig-handoff-20261228':'Moho rig & timing handoff','rovor-creative-blender-scene-manifest-20261228':'Blender scene & asset manifest'};
  if(Array.isArray(creativeWorksheets)&&creativeWorksheets.length<=3)for(const f of creativeWorksheets){
   if(!f||!Object.hasOwn(worksheetNames,f.task_id)||f.title!==worksheetNames[f.task_id]||f.project_revision!==revision||!/^gc-objective-[a-f0-9]{40}$/.test(f.id||'')||!/^[a-f0-9]{64}$/.test(f.sha256||'')||!['reviewed_csv','validated_blank_template'].includes(f.mode)||!Number.isSafeInteger(f.bytes)||f.bytes<1||f.bytes>22000||f.href!=='/api/hud/projects/creative-worksheet/'+f.id+'/'+f.sha256)continue;
   const card=make(doc,'div','rw-list-item'),download=linked(doc,'Download editable CSV',f.href,'rw-button');download.download='';download.rel='noreferrer';cardHeader(card,'doc',f.title,f.mode==='reviewed_csv'?'Reviewed by Walter · Editable CSV':'Validated blank worksheet · Ready to edit');card.append(download);list.append(card);box.hidden=false;
  }
  if(website&&['gc-biz-client-website-copy-v1','gc-biz-client-website-copy-schema-v1'].includes(website.job_id)&&/^[a-f0-9]{64}$/.test(website.sha256||'')&&website.href==='/api/hud/projects/website-preview/a8c81b20-2dd6-4cf6-a839-881339d22901/'+website.job_id+'/'+website.sha256){
   const card=make(doc,'div','rw-list-item'),link=linked(doc,'Open website preview',website.href,'rw-button');link.target='_blank';link.rel='noopener noreferrer';cardHeader(card,'page','ROVOR website draft','Private preview');appendReview(card,website);card.append(link);list.append(card);box.hidden=false;
  }
  if(social&&social.job_id==='gc-biz-social-content-copy-v1'&&/^[a-f0-9]{64}$/.test(social.sha256||'')&&social.href==='/api/hud/projects/website-preview/a8c81b20-2dd6-4cf6-a839-881339d22901/'+social.job_id+'/'+social.sha256){
   const card=make(doc,'div','rw-list-item'),actions=make(doc,'div','rw-actions'),preview=linked(doc,'Open service page',social.href,'rw-button'),download=linked(doc,'Download editable HTML',social.href,'rw-button');
   preview.target='_blank';preview.rel='noopener noreferrer';download.rel='noreferrer';download.download='rovor-social-content.html';
   actions.append(preview,download);cardHeader(card,'page','Social & content service page','Private editable page');appendReview(card,social);card.append(actions);list.append(card);box.hidden=false;
  }
  if(/^motion-edition-[a-f0-9]{32}$/.test(motionEdition?.id||'')&&/^[a-f0-9]{64}$/.test(motionEdition.sha256||'')&&motionEdition.href==='/api/hud/projects/website-preview/a8c81b20-2dd6-4cf6-a839-881339d22901/'+motionEdition.id+'/'+motionEdition.sha256&&Number.isSafeInteger(motionEdition.bytes)&&motionEdition.bytes>=1000&&motionEdition.bytes<=6291456){
   const card=make(doc,'div','rw-list-item'),actions=make(doc,'div','rw-actions'),preview=linked(doc,'Open playable portfolio',motionEdition.href,'rw-button'),download=linked(doc,'Download offline HTML',motionEdition.href+'?download=1','rw-button');
   preview.target='_blank';preview.rel='noopener noreferrer';download.rel='noreferrer';download.download='rovor-studio-motion-portfolio.html';
   cardHeader(card,'motion','ROVOR motion portfolio · original studio edition','Private presentation');card.append(actions);actions.append(preview,download);list.append(card);box.hidden=false;
  }
  if(portfolio?.job_id==='gc-objective-2e6f5d222b6f0a7eb91a7dbb5f8b2a96d81c54d9'&&/^[a-f0-9]{64}$/.test(portfolio.sha256||'')&&portfolio.href==='/api/hud/projects/website-preview/a8c81b20-2dd6-4cf6-a839-881339d22901/'+portfolio.job_id+'/'+portfolio.sha256){
   const card=make(doc,'div','rw-list-item'),actions=make(doc,'div','rw-actions'),preview=linked(doc,'Open portfolio preview',portfolio.href,'rw-button'),download=linked(doc,'Download editable HTML',portfolio.href+'?download=1','rw-button');
   preview.target='_blank';preview.rel='noopener noreferrer';download.rel='noreferrer';download.download='rovor-original-studio-portfolio.html';
   actions.append(preview,download);cardHeader(card,'page','Original studio portfolio','Private studio preview');card.append(actions);list.append(card);box.hidden=false;
  }
  if(Array.isArray(recovered)&&recovered.length<=8)for(const r of recovered){
   if(!r||!/^[a-f0-9]{32}$/.test(r.id||'')||!/^[a-f0-9]{64}$/.test(r.sha256||'')||r.href!=='/api/hud/tools/recovered-file/'+r.id+'/'+r.sha256||!Number.isSafeInteger(r.bytes)||r.bytes<1||r.bytes>22000||typeof r.title!=='string'||!r.title.trim()||r.title.length>180||r.artifact_type!==undefined&&r.artifact_type!=='html')continue;
   const html=r.artifact_type==='html',card=make(doc,'div','rw-list-item'),link=linked(doc,html?'Download editable page':'Download worksheet',r.href,'rw-button');link.download='';link.rel='noreferrer';const review=r.independent_review,accepted=review?.verified===true&&review.verdict==='walter_accepted',rejected=review?.verified===true&&review.verdict==='walter_escalated';cardHeader(card,html?'page':'doc',r.title,accepted?'Reviewed by Walter · Private working copy':rejected?'Needs internal correction':review?.state==='queued'||review?.state==='running'?'Walter review pending':html?'Private editable preview':'Ready to edit');if(html){const preview=linked(doc,'Open private preview',r.href.replace('/recovered-file/','/recovered-preview/'),'rw-button');preview.target='_blank';preview.rel='noopener noreferrer';card.append(preview);}card.append(link);list.append(card);box.hidden=false;
  }
  if(Array.isArray(python)&&python.length<=12)for(const r of python){
   if(!r||!['csv','html','svg'].includes(r.artifact_type)||!/^[a-f0-9]{32}$/.test(r.id||'')||!/^[a-f0-9]{64}$/.test(r.artifact_sha256||'')||r.href!=='/api/hud/tools/python-file/'+r.id+'/'+r.artifact_sha256||!Number.isSafeInteger(r.bytes)||r.bytes<1||r.bytes>22000)continue;
   const card=make(doc,'div','rw-list-item'),link=linked(doc,'Download editable '+r.artifact_type.toUpperCase(),r.href,'rw-button');link.download='';link.rel='noreferrer';cardHeader(card,r.artifact_type==='html'?'page':r.artifact_type==='svg'?'asset':'doc',typeof r.title==='string'&&r.title.trim()&&r.title.length<=180?projectFileTitle(r.title):r.artifact_type==='html'?'Private page draft':'Editable '+r.artifact_type.toUpperCase()+' file','Ready to edit');
   if(r.artifact_type==='html'){const preview=linked(doc,'Open private preview',r.href.replace('/python-file/','/python-preview/'),'rw-button');preview.target='_blank';preview.rel='noopener noreferrer';card.append(preview);}
   card.append(link);list.append(card);box.hidden=false;
  }
  if(Number.isSafeInteger(revision)&&revision>0){
   const tools=make(doc,'details','rw-list-item');
   tools.append(make(doc,'summary','','Animation handoffs'));
   tools.addEventListener('toggle',()=>{
    if(!tools.open||tools.childElementCount>1)return;
    const actions=make(doc,'div','rw-actions'),notice=make(doc,'small','','Choose a template or check a filled CSV on this device. No upload or native app required.');
    notice.setAttribute('role','status');
    function download(label,csv){
     const link=doc.createElement('a'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
     link.href=url;link.download='ROVOR-'+label+'-handoff.csv';actions.append(link);link.click();link.remove();
     setTimeout(()=>URL.revokeObjectURL(url),30000);
    }
    let check=0;
    for(const [kind,label] of [['moho','Moho'],['blender','Blender']]){
     const template=make(doc,'button','rw-button',label+' template'),choose=make(doc,'button','rw-button','Check '+label+' CSV');
     template.type=choose.type='button';
     const file=make(doc,'input','');file.type='file';file.accept='.csv,text/csv';file.hidden=true;
     template.onclick=async()=>{
      try{
       const {handoffTemplate}=await import('./creative-preflight.mjs');
       if(!tools.isConnected)return;
       download(label,handoffTemplate(kind));
      }catch{notice.textContent='The template did not load. Reopen this project to try again.';}
     };
     choose.onclick=()=>file.click();
     file.onchange=async()=>{
      const candidate=file.files?.[0];if(!candidate)return;
      const current=++check;file.value='';
      if(candidate.size>120000||!candidate.size){notice.textContent='Choose a nonempty CSV up to 120 KB.';return;}
      notice.textContent='Checking '+label+' sheet…';
      try{
       const [{inspectHandoff},raw]=await Promise.all([import('./creative-preflight.mjs'),candidate.arrayBuffer()]);
       if(check!==current||!tools.isConnected)return;
       const report=inspectHandoff(new TextDecoder('utf-8',{fatal:true}).decode(raw),kind);
       notice.textContent=[report.summary,...report.issues].join(' ');
      }catch{if(check===current)notice.textContent='Could not check this file. Use a UTF-8 CSV.';}
     };
     const employee=kind==='moho'?'Jesse':'Gale';
     const saved=make(doc,'button','rw-button','Check '+employee+'’s draft');
     saved.type='button';
     saved.onclick=async()=>{
      const current=++check;saved.disabled=true;notice.textContent='Verifying '+employee+'’s saved handoff…';
      try{
       const {readGroundedWorkspace}=await import('./chat-private-read-tools.mjs');
       const result=await readGroundedWorkspace({kind:'files',employee,handoff:true,preview:true});
       if(current!==check||!tools.isConnected)return;
       const report=result.handoff;
       if(!report){notice.textContent='No matching draft could be verified. The blank template is still available.';return;}
       notice.textContent=[report.summary,...report.issues].join(' ');
       if(report.valid&&report.csv){
        const copy=make(doc,'button','rw-button','Download checked '+label+' copy');
        copy.type='button';copy.onclick=()=>download(label+'-checked',report.csv);notice.append(' ',copy);
       }
      }catch{if(current===check)notice.textContent='The saved draft could not be checked.';}
      finally{saved.disabled=false;}
     };
     const group=make(doc,'div','rw-actions');group.append(saved,template,choose,file);actions.append(group);
    }
    tools.append(actions,notice);
   });
   toolsList.append(tools);box.hidden=false;
  }
  if(!Array.isArray(rows)||rows.length>8)return;
  for(const r of rows){
   if(!r||!Object.hasOwn(names,r.operation)||!/^[a-f0-9]{32}$/.test(r.id||'')||!/^[a-f0-9]{64}$/.test(r.sha256||'')||
    r.href!=='/api/hud/tools/terminal-file/'+r.id+'/'+r.sha256||r.preview!=='/api/hud/tools/terminal-preview/'+r.id+'/'+r.sha256||
    !Number.isSafeInteger(r.bytes)||r.bytes<22||r.bytes>(r.operation==='blender_studio_scene'?2097152:131072))continue;
   const card=make(doc,'div','rw-list-item'),actions=make(doc,'div','rw-actions');
   const preview=linked(doc,'Open preview',r.preview,'rw-button'),download=linked(doc,'Download files (ZIP)',r.href.replace('/terminal-file/','/terminal-package/'),'rw-button'),receipt=linked(doc,'Original receipt ZIP',r.href,'rw-button');
   preview.target='_blank';preview.rel='noopener noreferrer';download.rel=receipt.rel='noreferrer';download.download=receipt.download='';
   const motion=['product_motion','product_motion_portrait'].includes(r.profile)||r.operation==='brand_motion_clip';bindMotionPreview(preview,r.profile==='product_motion_portrait'?'Portrait Blender product motion clip':r.profile==='product_motion'?'Original Blender product motion clip':r.operation==='brand_motion_clip'?'ROVOR brand motion clip':null);
   actions.append(preview,download);
   const archive=make(doc,'details','rw-project-original');archive.append(make(doc,'summary','','Original source archive'),receipt);receipt.textContent='Download original archive';
   cardHeader(card,motion?'motion':'asset',(r.operation==='blender_studio_scene'&&({character:'Original 3D character · Blender and GLB',product_pedestal:'Editable Blender product pedestal',editorial_tunnel:'Editable Blender editorial tunnel',product_composite_handoff:'Blender-to-2D compositing handoff',product_motion:'Original Blender product motion clip',product_motion_portrait:'Portrait Blender product motion clip'})[r.profile])||names[r.operation],motion?'Ready to play':'Editable source and preview');
   if(motion||r.operation==='blender_studio_scene'){
    const photo=make(doc,'img','rw-project-thumbnail');photo.alt='';photo.loading='lazy';photo.decoding='async';photo.onerror=()=>{photo.hidden=true;};photo.src=r.preview+(motion?'?poster=1':'');card.append(photo);
   }
   card.append(actions,archive);media.append(card);media.hidden=mediaTitle.hidden=studioJump.hidden=false;box.hidden=false;
  }
 }
 return {box,load,clear:()=>load([])};
}

export function projectZipIntent(text){
    const m=/^(?:please |(?:can|could|would) you )*(?:export|package|download|zip|prepare|build|create|make) (?:me )?(?:(?:a|the|our|my) )?(?:private )?(?:rovor (?:digital )?)?(website|client delivery(?: operations)?) (?:project (?:as (?:a )?)?|delivery )?(?:zip(?: file)?|packet|bundle)(?: please)?[.!?]?$/i.exec(text.trim().replace(/\s+/g,' '));
    return m?(/^website$/i.test(m[1])?'website':'client'):null;
  }

 // Verified same-origin video playback stays inside the employee workspace.
 const motionTitles=new Set(['Original Blender product motion clip','Portrait Blender product motion clip','ROVOR brand motion clip','Original product animation with soundtrack','Original ROVOR studio motion ident','Revised ROVOR studio motion ident','ROVOR Digital connected presence commercial']);
 const motionDownloadNames={'ROVOR Digital connected presence commercial':'rovor-digital-commercial.mp4','Revised ROVOR studio motion ident':'rovor-studio-motion-revision.mp4','Original ROVOR studio motion ident':'rovor-studio-motion-ident.mp4','Original product animation with soundtrack':'rovor-product-motion-with-sound.mp4','ROVOR brand motion clip':'rovor-brand-motion-silent.mp4','Portrait Blender product motion clip':'rovor-product-motion-portrait.mp4','Original Blender product motion clip':'rovor-product-motion-silent.mp4'};
 const motionHref=/^\/api\/hud\/tools\/(?:terminal|media)-preview\/[a-f0-9]{32}\/[a-f0-9]{64}$/;
 function motionDownload(link,href,title){
  if(!motionTitles.has(title)||!motionHref.test(href||''))return false;
  link.href=href;link.download=motionDownloadNames[title];link.rel='noreferrer';
  link.textContent='Download MP4';link.setAttribute('aria-label','Download '+title+' (MP4)');return true;
 }
 export function bindMotionPreview(link,title){
  if(!motionTitles.has(title))return;
  const href=link.getAttribute('href');
   if(!motionHref.test(href||''))return;
  link.textContent='Play video';link.removeAttribute('target');link.classList.add('rw-video-play');
  link.addEventListener('click',event=>{
   if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   const doc=link.ownerDocument;const dialog=doc.createElement('dialog');
   if(typeof dialog.showModal!=='function')return;
   event.preventDefault();
   const previous=doc.querySelector('dialog.rw-motion-dialog');if(previous?.open)previous.close();
   dialog.className='rw-motion-dialog';dialog.setAttribute('aria-label',title);
   const header=doc.createElement('header'),copy=doc.createElement('div'),eyebrow=doc.createElement('small'),heading=doc.createElement('h2'),close=doc.createElement('button');
   eyebrow.textContent='ROVOR STUDIO · VIDEO';heading.textContent=title==='ROVOR Digital connected presence commercial'?'ROVOR Digital commercial':title==='Revised ROVOR studio motion ident'?'Revised ROVOR studio motion ident':title==='Original ROVOR studio motion ident'?'ROVOR studio motion ident':title==='Original product animation with soundtrack'?'Product animation with soundtrack':title==='ROVOR brand motion clip'?'ROVOR logo animation':title==='Portrait Blender product motion clip'?'Portrait product animation · 9:16':'Product animation';copy.append(eyebrow,heading);
   close.type='button';close.className='rw-motion-close';close.textContent='×';close.setAttribute('aria-label','Close video');close.onclick=()=>dialog.close();header.append(copy,close);
    const video=doc.createElement('video');video.controls=true;video.playsInline=true;video.preload='metadata';video.poster=href+'?poster=1';video.src=href;video.setAttribute('aria-label',title);
    video.dataset.orientation=title==='Portrait Blender product motion clip'?'portrait':'landscape';
    video.addEventListener('loadedmetadata',()=>{if(video.videoWidth>0&&video.videoHeight>0)video.dataset.orientation=video.videoHeight>video.videoWidth?'portrait':video.videoHeight===video.videoWidth?'square':'landscape';},{once:true});
   const footer=doc.createElement('footer'),status=doc.createElement('span'),save=doc.createElement('a');status.textContent=title==='ROVOR Digital connected presence commercial'?'Original • MP4 • Synthesized effects':title==='Revised ROVOR studio motion ident'?'Revised • MP4 • Original audio':title==='Original ROVOR studio motion ident'?'Original • MP4 • Synthesized effects':title==='Original product animation with soundtrack'?'Original • MP4 • Soundtrack':'Original • MP4 • Silent';status.setAttribute('role','status');
    motionDownload(save,href,title);save.className='rw-motion-save';footer.append(status,save);
   video.addEventListener('error',()=>{status.textContent='Playback unavailable. Try downloading the original.'});
   const style=doc.createElement('style');style.textContent=motionViewerCSS;dialog.append(style,header,video,footer);doc.body.append(dialog);
    const release=()=>{video.pause();video.removeAttribute('src');video.load();dialog.remove();};
    dialog.addEventListener('close',()=>{release();if(link.isConnected)link.focus({preventScroll:true});},{once:true});
    try{dialog.showModal();close.focus({preventScroll:true});video.play().catch(()=>{});}catch{release();doc.defaultView.location.assign(href);}
  });
 }

// The chat renders exact, validated private links; reuse the same native player.
export function bindChatMotionLinks(panel){
 const log=panel?.querySelector('#rvc-log');if(!log)return ()=>{};
 const labels={'Play product animation':'Original Blender product motion clip','Play portrait product animation':'Portrait Blender product motion clip','Play ROVOR logo animation':'ROVOR brand motion clip','Play product animation with soundtrack':'Original product animation with soundtrack','Play ROVOR studio motion revision':'Revised ROVOR studio motion ident','Play ROVOR studio motion ident':'Original ROVOR studio motion ident'};
 const selector='a.rvc-copy[href^="/api/hud/tools/terminal-preview/"],a.rvc-copy[href^="/api/hud/tools/media-preview/"]';
 const bind=link=>{
  const label=link.textContent,href=link.getAttribute('href');if(!Object.hasOwn(labels,label)||link.dataset.motionBound||!/^\/api\/hud\/tools\/(?:terminal|media)-preview\/[a-f0-9]{32}\/[a-f0-9]{64}$/.test(href||''))return;
  const inline=!!link.closest('.rvc-inline-card'),original=inline?[...link.childNodes]:null;
  link.dataset.motionBound='true';bindMotionPreview(link,labels[label]);
  if(inline){link.classList.remove('rw-video-play');link.replaceChildren(...original);}
  else link.textContent=label;
 };
 const scan=node=>{if(node.nodeType!==1)return;if(node.matches(selector))bind(node);for(const link of node.querySelectorAll(selector))bind(link);};
 scan(log);
 const observer=new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)scan(node);});
 observer.observe(log,{childList:true,subtree:true});return ()=>observer.disconnect();
}

const motionViewerCSS="\n/* Native, private media viewer: one calm full-width player, no new tab. */\n.rw-motion-dialog{box-sizing:border-box;color:#ecf5fc;background:#111b28;border:1px solid #3b5369;border-radius:24px;padding:clamp(14px,3vw,24px);width:min(620px,calc(100% - 24px));max-height:calc(100dvh - 24px);overflow:auto;box-shadow:0 24px 85px #0009;font:15px/1.45 system-ui,sans-serif}\n.rw-motion-dialog::backdrop{background:#040b16d9;backdrop-filter:blur(7px)}\n.rw-motion-dialog header,.rw-motion-dialog footer{display:flex;align-items:center;justify-content:space-between;gap:12px}\n.rw-motion-dialog header{margin-bottom:16px}.rw-motion-dialog header div{min-width:0}\n.rw-motion-dialog small{display:block;color:#8bbbd1;font-size:10px;font-weight:700;letter-spacing:.16em}\n.rw-motion-dialog h2{margin:4px 0 0;font-size:clamp(17px,4vw,21px);line-height:1.25;letter-spacing:-.025em}\n.rw-motion-close{flex:none;width:44px;height:44px;border:1px solid #3b5268;background:#233347;color:#fff;border-radius:50%;font:26px/1 system-ui;cursor:pointer}\n.rw-motion-dialog video{display:block;width:100%;max-height:min(58dvh,520px);aspect-ratio:16/9;object-fit:contain;background:#05090f;border-radius:15px;margin-inline:auto}.rw-motion-dialog video[data-orientation=portrait]{width:min(100%,33dvh);aspect-ratio:9/16}.rw-motion-dialog video[data-orientation=square]{width:min(100%,58dvh);aspect-ratio:1}\n.rw-motion-dialog footer{margin-top:16px;flex-wrap:wrap;color:#a4becf;font-size:12px}\n.rw-motion-save{display:inline-flex;align-items:center;min-height:44px;padding:0 15px;border:1px solid #42667d;border-radius:12px;background:#204058;color:#f5fbff;font-weight:650;font-size:14px;text-decoration:none}\n.rw-motion-save:focus-visible,.rw-motion-close:focus-visible{outline:2px solid #9de4ff;outline-offset:3px}\n@media(max-height:500px){.rw-motion-dialog{padding:12px;max-height:calc(100dvh - 16px)}.rw-motion-dialog header{margin-bottom:8px}.rw-motion-dialog footer{margin-top:8px}.rw-motion-dialog video{max-height:calc(100dvh - 152px)}}\n@media(prefers-reduced-motion:reduce){.rw-motion-dialog::backdrop{backdrop-filter:none}}\n";

export function mountMotionGallery(doc,{load}){
 const el=(tag,cls,text)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
 const root=el('section','rw-card rv-gallery'),heading=el('h2','','Videos'),text=el('p','rw-muted','Watch completed studio work. Everything here is saved and ready to play.');
 const cards=el('div','rv-gallery-grid'),status=el('p','rw-muted','Select Videos to load saved clips.');status.setAttribute('role','status');
 const retry=el('button','rw-button','Refresh videos');retry.type='button';retry.hidden=true;retry.onclick=()=>void refresh(true);
 const style=el('style');style.textContent=`
  .rv-result-older{display:none!important}.rv-gallery{min-width:0}.rv-gallery h2{font-size:clamp(22px,6vw,30px);letter-spacing:-.04em}.rv-gallery-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:16px;margin:16px 0}
 @media(prefers-reduced-motion:no-preference){.rv-caption .rw-button:active{transform:scale(.98)}.rv-caption .rw-button{transition:transform .1s ease}.rw-motion-dialog[open]{animation:rv-reveal .16s ease-out}@keyframes rv-reveal{from{opacity:0;transform:translateY(6px)}}}
 .rv-card{min-width:0;overflow:hidden;border:1px solid #b1d9fe28;border-radius:20px;background:#101d2d;box-shadow:0 9px 26px #0002}
 .rv-visual{display:block;position:relative;aspect-ratio:1.4;background:#0a111c;overflow:hidden;color:white;text-decoration:none}
 .rv-visual img{width:100%;height:100%;object-fit:cover;display:block}
 .rv-play-symbol{display:grid;place-items:center;position:absolute;inset:50% auto auto 50%;transform:translate(-50%,-50%);width:58px;height:58px;border-radius:50%;background:#0f1e30cc;border:1px solid #ffffff75;color:#fff;font:21px system-ui;backdrop-filter:blur(8px)}
 .rv-caption{padding:15px;display:flex;flex-direction:column;gap:10px}.rv-caption strong{font-size:17px;letter-spacing:-.02em}.rv-caption small{color:#b4cbdc;font-size:13px}
   .rv-video-actions{display:flex;gap:8px;flex-wrap:wrap}.rv-caption .rw-button{min-height:44px;justify-content:center;text-align:center;flex:1 1 auto}.rv-library-compact .rv-gallery-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.rv-library-compact .rv-visual{aspect-ratio:1.75}.rv-library-compact .rv-card{border-radius:14px}.rv-library-compact .rv-caption{gap:4px;padding:10px}.rv-library-compact .rv-caption strong{font-size:14px}.rv-library-compact .rv-video-actions .rw-video-play{display:inline-flex}.rv-library-compact .rv-video-actions .rv-download{font-size:12px;padding:6px}.rv-library-compact .rv-play-symbol{width:40px;height:40px;font-size:16px}.rv-visual:focus-visible,.rv-download:focus-visible{outline:2px solid #b6ebff;outline-offset:-2px}
 @media(max-width:500px){.rv-gallery-grid:not(.rv-library-compact .rv-gallery-grid){grid-template-columns:1fr;gap:12px}.rv-card{border-radius:17px}.rv-visual{aspect-ratio:1.6}.rv-caption{padding:12px}}`;
 root.append(style,heading,text,cards,status,retry);
 let lastLoadedAt=0,ctl=null,signature=null;
 const date=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
 async function refresh(force=false){
  if(ctl||(!force&&lastLoadedAt&&Date.now()-lastLoadedAt<30000))return;ctl=new AbortController();const controller=ctl;
  const timer=doc.defaultView.setTimeout(()=>controller.abort(),10000);status.textContent='Loading videos…';retry.hidden=true;
  try{
   const model=await load(controller.signal);if(!model)throw Error('Video library unavailable');
   const files=model.files.filter(f=>(f.terminal||f.media)&&motionTitles.has(f.title)&&/^\/api\/hud\/tools\/(?:terminal|media)-preview\/[a-f0-9]{32}\/[a-f0-9]{64}$/.test(f.previewHref));
   files.sort((a,b)=>b.at-a.at);
   // Preserve the focused control and loaded posters on unchanged reads.
   const key=JSON.stringify(files.map(f=>[f.previewHref,f.title,f.at]));
   if(key===signature&&files.length){status.textContent='';lastLoadedAt=Date.now();return;}
   const rows=[];
   for(const f of files){
    const card=el('article','rv-card'),cover=el('a','rv-visual');cover.href=f.previewHref;
    bindMotionPreview(cover,f.title);cover.setAttribute('aria-label','Play '+f.title);
    const img=el('img');img.src=f.previewHref+'?poster=1';img.alt='';img.loading=rows.length?'lazy':'eager';img.decoding='async';img.addEventListener('error',()=>{img.hidden=true});
    cover.replaceChildren(img,el('span','rv-play-symbol','▶'));
     const details=el('div','rv-caption'),name=el('strong','',f.media?(f.title==='ROVOR Digital connected presence commercial'?'ROVOR Digital commercial':f.title==='Revised ROVOR studio motion ident'?'Revised ROVOR studio motion ident':f.title==='Original ROVOR studio motion ident'?'ROVOR studio motion ident':'Product animation with soundtrack'):f.title==='ROVOR brand motion clip'?'ROVOR logo animation':f.title==='Portrait Blender product motion clip'?'Portrait product animation · 9:16':'Product animation'),meta=el('small','','Saved video · MP4'),actions=el('div','rv-video-actions'),play=el('a','rw-button rw-primary'),download=el('a','rw-button rv-download');play.href=f.previewHref;bindMotionPreview(play,f.title);motionDownload(download,f.previewHref,f.title);
    if(Number.isSafeInteger(f.at)&&f.at>0&&f.at<=8640000000000000)meta.textContent=date.format(f.at)+' · MP4';
    play.setAttribute('aria-label','Play '+name.textContent+' · '+meta.textContent);
     actions.append(play,download);details.append(name,meta,actions);card.append(cover,details);rows.push(card);
   }
   cards.replaceChildren(...rows);signature=key;status.textContent=rows.length?'':'No saved videos yet.';lastLoadedAt=rows.length?Date.now():0;retry.hidden=rows.length>0;
  }catch{lastLoadedAt=0;status.textContent=cards.childElementCount?'Could not refresh videos. Your previously loaded clips are still available.':'Videos could not load. Refresh to try again.';retry.hidden=false;}
  finally{doc.defaultView.clearTimeout(timer);if(ctl===controller)ctl=null;}
 }
 return {root,refresh};
}

/** A small ready-only shelf, loaded independently of the rest of Home. */
export function mountOwnerReadyShelf(doc,{load,openFiles}){
 const make=(tag,cls,text)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;};
 const root=make('section','rw-card rh-ready-shelf'),head=make('header','rh-shelf-header'),copy=make('div',''),title=make('h2','','Latest work'),sub=make('p','rw-muted','Finished files, ready to open.'),more=make('button','rw-button','View all');more.type='button';more.onclick=openFiles;
 copy.append(title,sub);head.append(copy,more);
 const list=make('div','rh-ready-list'),status=make('p','rw-muted','Loading recent files…');status.setAttribute('role','status');
 const style=make('style');style.textContent=`
 #rovor-workspace-host .rh-owner-home[data-rw-view=overview] [data-view-section=overview]{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
 #rovor-workspace-host .rh-owner-home[data-rw-view=overview] [data-view-section=overview]>*{grid-row:auto!important;grid-column:1!important;min-width:0}
 #rovor-workspace-host .rh-owner-home .rh-ready-shelf{padding:18px;align-self:start;border-radius:22px;background:linear-gradient(155deg,#142233,#111a25);border:1px solid #b8dafa25}
 .rh-shelf-header{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:14px}
 .rh-shelf-header h2{font-size:clamp(20px,4vw,24px);letter-spacing:-.04em;margin:0}.rh-shelf-header p{margin:3px 0 0;font-size:12px}
 .rh-shelf-header .rw-button{flex:none;font-size:12px;min-height:44px;white-space:nowrap}
 .rh-ready-list{display:flex;flex-direction:column;gap:9px}.rh-ready-file{display:grid;grid-template-columns:44px minmax(0,1fr) auto;align-items:center;gap:10px;padding:10px;border-radius:14px;background:#0d1825;border:1px solid #a8d3ff1f;min-width:0}
 .rh-ready-mark{display:grid;place-items:center;width:44px;height:44px;border-radius:11px;background:#1e3449;color:#b9e8ff;font-size:20px;overflow:hidden}.rh-ready-mark img{width:100%;height:100%;object-fit:cover}
 .rh-ready-name{min-width:0;display:flex;flex-direction:column;gap:3px}.rh-ready-name strong{font-size:14px;line-height:1.3;overflow-wrap:anywhere}.rh-ready-name small{font-size:12px;color:#a9bed0}
 .rh-ready-file a{font-size:12px;min-height:44px;white-space:nowrap;padding:8px;justify-content:center;text-align:center}.rh-system-details{width:100%}.rh-system-details>summary{font-weight:650;font-size:14px;cursor:pointer;padding:10px}.rh-system-metrics{display:grid;gap:4px}.rh-secondary-actions{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin:10px 0}
 .rh-secondary-actions .rw-quick{min-height:44px}.rh-secondary-actions svg{width:22px;height:22px}
 #rovor-workspace-host .rh-owner-home[data-rw-view=overview] .rw-attention .rw-priority{padding:16px!important}#rovor-workspace-host .rh-owner-home[data-rw-view=overview] .rw-attention h2{font-size:20px}
 #rovor-workspace-host .rh-owner-home[data-rw-view=overview] .rw-home-controls{margin:0!important}#rovor-workspace-host .rh-owner-home .rw-home-controls .rw-stop-workforce:not(:disabled){background:#301a23!important;color:#ffd0d5!important;border:1px solid #9c5263!important}
 @media(min-width:881px){
  #rovor-workspace-host .rh-owner-home[data-rw-view=overview] [data-view-section=overview]{grid-template-columns:minmax(0,1.2fr) minmax(300px,1fr);column-gap:20px}
  #rovor-workspace-host .rh-owner-home[data-rw-view=overview] [data-view-section=overview]>.rd-stage{grid-column:1!important;grid-row:1!important}
  #rovor-workspace-host .rh-owner-home[data-rw-view=overview] [data-view-section=overview]>.rw-home-controls{grid-column:1!important;grid-row:2!important}
  #rovor-workspace-host .rh-owner-home[data-rw-view=overview] [data-view-section=overview]>.rw-command{grid-column:1!important;grid-row:3!important}
  #rovor-workspace-host .rh-owner-home[data-rw-view=overview] [data-view-section=overview]>.rh-ready-shelf{grid-column:2!important;grid-row:1/span 3!important}
  #rovor-workspace-host .rh-owner-home[data-rw-view=overview] [data-view-section=overview]>.rw-attention{grid-column:1!important;grid-row:4!important}
  #rovor-workspace-host .rh-owner-home[data-rw-view=overview] [data-view-section=overview]>.rw-readout{grid-column:2!important;grid-row:4!important;align-self:start}
  #rovor-workspace-host .rh-owner-home[data-rw-view=overview] [data-view-section=overview]>.rd-recent,#rovor-workspace-host .rh-owner-home[data-rw-view=overview] [data-view-section=overview]>.rw-secondary-apps,#rovor-workspace-host .rh-owner-home[data-rw-view=overview] [data-view-section=overview]>.rw-home-access{grid-column:1/-1!important}
 }
 @media(max-width:500px){.rh-ready-file{grid-template-columns:40px minmax(0,1fr) auto;gap:7px;padding:8px}.rh-ready-mark{width:40px;height:40px}.rh-ready-file a{padding:6px}.rh-ready-name strong{font-size:13px}#rovor-workspace-host .rh-owner-home .rh-ready-shelf{padding:13px}}
 `;
 root.append(style,head,list,status);
 let loaded=0,ctl=null;
 async function refresh(){
  if(ctl||loaded&&Date.now()-loaded<30000)return;ctl=new AbortController();const current=ctl,timer=doc.defaultView.setTimeout(()=>current.abort(),8000);
  try{
   const result=await load(current.signal);if(!result)throw Error('latest_files_unavailable');
   const rows=result.files.slice(0,3).map(f=>{
    const motion=(f.terminal||f.media)&&motionTitles.has(f.title),row=make('article','rh-ready-file'),mark=make('div','rh-ready-mark',motion?'▶':f.portfolio?'▣':'▤');mark.setAttribute('aria-hidden','true');
    if(motion){const img=make('img');img.src=f.previewHref+'?poster=1';img.alt='';img.loading='lazy';mark.replaceChildren(img);}
    const title=f.title==='Original Blender product motion clip'?'Product animation':f.title==='Portrait Blender product motion clip'?'Portrait product animation · 9:16':f.title==='ROVOR brand motion clip'?'ROVOR logo animation':f.edition?'Studio motion portfolio':f.title;
    const text=make('div','rh-ready-name');text.append(make('strong','',title),make('small','',motion?'Video':f.portfolio?'Website preview':f.terminal?'Creative asset':'Saved document'));
    const link=make('a','rw-button rw-primary',motion?'Play':f.previewHref?'Open':'Download');link.href=f.previewHref||f.href;
    if(motion){bindMotionPreview(link,f.title);link.textContent='Play';link.setAttribute('aria-label','Play '+title);}
    else if(f.previewHref){link.target='_blank';link.rel='noopener noreferrer';link.setAttribute('aria-label','Open '+title);}
    else{link.download='';link.setAttribute('aria-label','Download '+title);}
    row.append(mark,text,link);return row;
   });
   list.replaceChildren(...rows);status.textContent=rows.length?'':'No finished files yet.';loaded=rows.length?Date.now():0;
  }catch{if(!list.childElementCount)status.textContent='Recent files unavailable. Open Files to try again.';}
  finally{doc.defaultView.clearTimeout(timer);if(ctl===current)ctl=null;}
 }
 return {root,refresh};
}

// The strict owner index stays unchanged; optional creative action evidence is validated separately.
export function projectProgress(data){
 const progress=data.creative_progress,keys=['creative-templates','creative-animation','creative-commercial'];
 if(progress!==undefined&&(!progress||progress.project_id!=='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1'||!data.items.some(x=>x.id===progress.project_id&&x.revision===progress.revision)||!Array.isArray(progress.actions)||progress.actions.length!==3||progress.actions.some(x=>!x||!keys.includes(x.action)||!['ready','queued','executing','blocked','verified','waiting_for_review'].includes(x.state))||new Set(progress.actions.map(x=>x.action)).size!==3))data={...data,creative_progress:undefined};
 const business=data.business_progress;
 if(business!==undefined&&(!business||business.project_id!=='a8c81b20-2dd6-4cf6-a839-881339d22901'||business.toolchain_verified!==true||!data.items.some(x=>x.id===business.project_id&&x.revision===business.revision&&x.stage==='active')||!Number.isSafeInteger(business.checked_at)||business.checked_at<1||business.checked_at>data.observed_at||data.observed_at-business.checked_at>900000))data={...data,business_progress:undefined};
 const client=data.client_progress;
 if(client!==undefined&&(!client||client.project_id!=='1cefd927-4346-4b7e-8fe0-0c84b77a51a1'||client.media_handoff_verified!==true||!data.items.some(x=>x.id===client.project_id&&x.revision===client.revision&&x.stage==='active')||!Number.isSafeInteger(client.checked_at)||client.checked_at<1||client.checked_at>data.observed_at||data.observed_at-client.checked_at>900000))data={...data,client_progress:undefined};
 return data;
}
export function projectListLabel(data,p){
 const progress=data.creative_progress?.project_id===p.id?data.creative_progress.actions:null;
 const ready=progress?.filter(x=>x.state==='verified').map(x=>({'creative-templates':'Planning files ready','creative-animation':'Animation handoff ready','creative-commercial':'Delivery checklist verified'})[x.action])||[];
 const core=data.business_progress?.project_id===p.id&&data.business_progress?.revision===p.revision&&data.business_progress.toolchain_verified===true;
 const handoff=data.client_progress?.project_id===p.id&&data.client_progress?.revision===p.revision&&data.client_progress.media_handoff_verified===true;
 const state=ready.length?ready.join(' · '):core?'Core employee tools verified':handoff?'Media handoff files verified':p.milestones_total&&p.milestones_done===p.milestones_total?'Plan complete':p.milestones_done?'Milestones underway':'Work planned';
 return ({high:'High',normal:'Normal',low:'Low'})[p.priority]+' priority · '+state;
}
