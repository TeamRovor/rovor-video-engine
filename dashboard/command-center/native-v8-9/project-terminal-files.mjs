// Existing project library, not a second storage system. Only exact saved
// archive paths from the authenticated project response are rendered.
const names={website_starter_kit:'Website starter kit',brand_asset_kit:'ROVOR brand kit',brand_motion_clip:'Silent logo animation'};
export function mountProjectTerminalFiles({doc,make,linked}){
 const box=make(doc,'section','rw-panel');box.hidden=true;
 const title=make(doc,'h3','','Generated project files'),list=make(doc,'div','rw-list');
 box.append(title,list);
 function load(rows){
  list.replaceChildren();box.hidden=true;
  if(!Array.isArray(rows)||rows.length>8)return;
  for(const r of rows){
   if(!r||!Object.hasOwn(names,r.operation)||!/^[a-f0-9]{32}$/.test(r.id||'')||!/^[a-f0-9]{64}$/.test(r.sha256||'')||
    r.href!=='/api/hud/tools/terminal-file/'+r.id+'/'+r.sha256||r.preview!=='/api/hud/tools/terminal-preview/'+r.id+'/'+r.sha256||
    !Number.isSafeInteger(r.bytes)||r.bytes<22||r.bytes>131072)continue;
   const card=make(doc,'div','rw-list-item'),actions=make(doc,'div','rw-actions');
   const preview=linked(doc,'Open preview',r.preview,'rw-button'),download=linked(doc,'Download ZIP',r.href,'rw-button');
   preview.target='_blank';preview.rel='noopener noreferrer';download.rel='noreferrer';
   actions.append(preview,download);card.append(make(doc,'strong','',names[r.operation]),make(doc,'small','',Math.ceil(r.bytes/1024)+' KB · private verified archive'),actions);list.append(card);box.hidden=false;
  }
 }
 return {box,load,clear:()=>load([])};
}
