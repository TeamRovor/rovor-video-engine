// Matches the canonical Jesse and Gale assignments. No native application,
// network, asset access or script evaluation is needed to check a handoff.
const specs={
 moho:{
  name:'Moho',fields:'asset_role,file_reference,layer_name,rig_group,bone_reference,mouth_shape,frame_range,rights_status,validation_status,notes',
  roles:['character reference','torso','head','eyes','hands','mouth shapes','audio timing','background'],
  required:['file_reference','rights_status']
 },
 blender:{
  name:'Blender',fields:'asset_role,object_or_collection,source_file,material_reference,texture_reference,units,camera_reference,lighting_reference,delivery_format,rights_status,inspection_notes',
  roles:['geometry','materials','textures','rig','camera','lighting','animation','final export'],
  required:['source_file','rights_status']
 }
};
const getSpec=kind=>{if(!Object.hasOwn(specs,kind))throw Error('unknown_handoff');return specs[kind];};
export function handoffTemplate(kind){
 const {fields,roles}=getSpec(kind);
 return [fields,...roles.map(role=>role+','.repeat(fields.split(',').length-1)),''].join('\r\n');
}
// Bounded comma-delimited records, including embedded newlines and escaped quotes.
function records(text){
 if(typeof text!=='string'||text.length>120000||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text))return null;
 const rows=[];let row=[],cell='',quoted=false,closed=false;
 text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')+'\n';
 for(let i=0;i<text.length;i++){
  const ch=text[i];
  if(quoted){
   if(ch!=='"')cell+=ch;
   else if(text[i+1]==='"'){cell+='"';i++;}
   else {quoted=false;closed=true;}
  }else if(ch===','||ch==='\n'){
   row.push(cell.trim());cell='';closed=false;
   if(row.length>24)return null;
   if(ch==='\n'){if(row.length>1||row[0])rows.push(row);row=[];if(rows.length>257)return null;}
  }else if(closed)return null;
  else if(ch==='"'){if(cell)return null;quoted=true;}
  else cell+=ch;
 }
 return quoted?null:rows;
}
const norm=v=>v.trim().toLowerCase().replace(/[_ -]+/g,' ');
const missing=v=>/^(?:|_+|pending|unknown|tbd|n\/a|none|not provided)$/i.test(v);
export function inspectHandoff(text,kind){
 const {name,fields,roles,required}=getSpec(kind),columns=fields.split(','),rows=records(text);
 const invalid=issue=>({valid:false,issues:[issue],summary:name+' handoff needs correction.'});
 if(!rows?.length)return invalid('Use a plain CSV with one header and up to 256 data rows.');
 const [head,...body]=rows,keys=head.map(norm);
 if(keys.length!==columns.length||new Set(keys).size!==keys.length||columns.some(k=>!keys.includes(norm(k))))
  return invalid('Use the '+name+' template headers once each. Check for missing, duplicate or extra columns.');
 const get=(r,k)=>r[keys.indexOf(norm(k))];
 const seen=new Set(),open=new Set(),issues=[];
 let references=0,rights=0;
 for(const [i,r] of body.entries()){
  if(r.length!==head.length)return invalid('Record '+(i+2)+' has the wrong number of columns.');
  if(r.some(cell=>/^[=+@-]/.test(cell)))return invalid('Record '+(i+2)+' has a possible spreadsheet formula. Use plain text.');
  const role=norm(get(r,'asset_role'));
  if(!role)return invalid('Record '+(i+2)+' needs an asset role.');
  seen.add(role);
  if(missing(get(r,required[0]))){references++;open.add(i);}
  if(missing(get(r,required[1]))){rights++;open.add(i);}
  if(kind==='moho'){
   const range=get(r,'frame_range');
   if(!missing(range)){
    const m=/^(\d{1,8})\s*[-–:]\s*(\d{1,8})$/.exec(range);
    if(!m||Number(m[2])<Number(m[1]))return invalid('Record '+(i+2)+' needs an ascending frame range such as 1-60.');
   }
  }
 }
 const absent=roles.filter(role=>!seen.has(role));
 if(absent.length)issues.push('Missing roles · '+absent.join(', ')+'.');
 if(references)issues.push('Source references pending on '+references+' of '+body.length+' rows.');
 if(rights)issues.push('Rights information pending on '+rights+' of '+body.length+' rows.');
 const valid=!absent.length;
 return {valid,issues,rows:body.length,incomplete:open.size,summary:name+' · '+(valid?'All required roles and columns are present.':'Required roles are missing.')+' This checks the sheet only. Assets, rights and rendering remain unverified.'};
}

// Repair only unambiguous template formatting in a separate copy. Keep the
// source digest, approval state and any filled asset metadata untouched.
export function prepareHandoff(original,kind){
 const {fields,roles}=getSpec(kind),count=fields.split(',').length;
 const fence=/^\s*\x60{3}(?:csv)?[ \t]*\r?\n([\s\S]*?)\r?\n\x60{3}\s*$/i.exec(original);
 const rows=records(fence?fence[1]:original);
 const rejected=()=>inspectHandoff(original,kind);
 if(!rows||rows[0]?.join(',')!==fields||rows[0].length!==count)return rejected();
 let padded=0,placeholders=0,percent=0;
 for(const row of rows.slice(1)){
  if(row.length<count&&row.length>1&&roles.includes(norm(row[0]))&&row.slice(1).every(v=>v==='')){
   while(row.length<count)row.push('');
   padded++;
  }
  if(row.length!==count)return rejected();
  for(let i=1;i<row.length-1;i++)if(row[i]==='_'){row[i]='';placeholders++;}
  if(kind==='moho'&&norm(row[0])==='audio timing'&&row[6]==='0-100%'){
   row[6]='';percent++;
  }
 }
 const csv=rows.map(row=>row.map(v=>/[",\n]/.test(v)?'"'+v.replaceAll('"','""')+'"':v).join(',')).join('\r\n')+'\r\n';
 const report=inspectHandoff(csv,kind);
 if(!report.valid)return rejected();
 const changes=[];
 if(fence)changes.push('removed the code fence');
 if(padded)changes.push('restored blank columns on '+padded+' rows');
 if(placeholders)changes.push('cleared underscore placeholders');
 if(percent)changes.push('left percentage timing blank until exact frames are known');
 if(changes.length)report.summary='Prepared a corrected copy. I '+changes.join(' and ')+'. '+report.summary;
 return {...report,csv};
}
