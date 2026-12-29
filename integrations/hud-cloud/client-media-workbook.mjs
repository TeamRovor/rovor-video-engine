// One editable workbook compiled from five *actual* verified current-project
// files. No model call, private client media access, approval or new database.
import {storedZip} from './stored-zip.mjs';
import {verifiedClientMediaHandoffFiles,CLIENT_MEDIA_PROJECT} from './client-media-handoff-evidence.mjs';
import {verifiedClientNamedGap} from './walter-continuation.mjs';
import {supervisorQualityRule,verifiedHandoffTopic} from './supervisor-quality.mjs';

export const CLIENT_MEDIA_WORKBOOK_PATH='client/media-handoff-workbook.xlsx';
export const CLIENT_MEDIA_WORKBOOK_KIND='verified_client_media_workbook';
export const CLIENT_MEDIA_WORKBOOK_MIME='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const enc=new TextEncoder(),hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
const HASH=/^[a-f0-9]{64}$/;
const sheets=[
 {key:'manifest',label:'Asset manifest',task:'rovor-video-asset-manifest-20261228',description:'Record supplied files, versions, formats, rights and delivery location.'},
 {key:'qc',label:'Export QC',task:'rovor-video-export-qc-20261228',description:'Compare exports with the actual approved project specification.'},
 {key:'crosswalk',label:'Media crosswalk',task:'rovor-client-media-handoff-crosswalk-20261229',description:'Track every media role from required input to delivery and evidence.'},
 {key:'change',label:'Change control',topic:'Client change-control register',description:'Record request, scope, timing, cost and approval only when confirmed.'},
 {key:'rights',label:'Rights evidence',topic:'Client asset release evidence register',description:'Check source, licensing, restriction and approved usage per role.'}
];
const syntheticContinuation='walter-continuation-'+'0'.repeat(40);
const excelNS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const xml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
// Strict RFC4180-style literal row decoder. All workbook cells are written as
// explicit text, never Excel formulas, links or executable content.
function parseCsv(text){
 if(typeof text!=='string'||enc.encode(text).length>22000||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ufffe\uffff]/.test(text))return null;
 const rows=[];let row=[],field='',mode=0;
 const push=()=>{if(field.length>1000||/^[=+@-]/.test(field.trim())||row.length>=20)throw Error('invalid');row.push(field);field='';mode=0;};
 const finish=()=>{push();if(row.some(v=>v!==''))rows.push(row);row=[];if(rows.length>100)throw Error('invalid');};
 try{
  for(let i=0;i<text.length;i++){
   const c=text[i];
   if(mode===1){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else mode=2;}else field+=c;continue;}
   if(c===','){push();continue;}
   if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;finish();continue;}
   if(mode===2)return null;
   if(c==='"'){if(field!=='')return null;mode=1;continue;}
   field+=c;
  }
  if(mode===1)return null;
  if(row.length||field||mode===2)finish();
 }catch{return null;}
 if(rows.length<2||rows[0].length<2||rows.some(r=>r.length!==rows[0].length))return null;
 return rows;
}
const col=n=>String.fromCharCode(65+n);
function worksheet(rows,overview=false){
 const width=Array.from({length:rows[0].length},(_,i)=>Math.min(54,Math.max(14,Math.ceil(Math.max(...rows.map(r=>r[i].length))/2)+8,rows[0][i].length+3)));
 const last=col(rows[0].length-1)+rows.length;
 const data=rows.map((r,i)=>{
  const lines=Math.max(...r.map((v,j)=>Math.ceil(v.length/Math.max(10,width[j]-3))+v.split('\n').length-1));
  const height=i===0?32:Math.max(24,Math.min(95,lines*16+8)),style=i===0?1:overview||i%2===0?2:3;
  return '<row r="'+(i+1)+'" ht="'+height+'" customHeight="1">'+r.map((value,j)=>'<c r="'+col(j)+(i+1)+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+xml(value)+'</t></is></c>').join('')+'</row>';
 }).join('');
 return decl+'<worksheet xmlns="'+excelNS+'"><dimension ref="A1:'+last+'"/><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="24"/><cols>'+width.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+data+'</sheetData>'+(overview?'':'<autoFilter ref="A1:'+last+'"/>')+'</worksheet>';
}
const styles=decl+'<styleSheet xmlns="'+excelNS+'"><fonts count="2"><font><sz val="11"/><color rgb="FF172536"/><name val="Aptos"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Aptos"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF18334C"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8F1F7"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
// Deterministic, bounded standalone Office Open XML. The same builder is
// used to verify the packet independently from the five exact source members.
export function buildClientMediaWorkbook(inputs){
 if(!Array.isArray(inputs)||inputs.length!==sheets.length||new Set(inputs.map(x=>x?.key)).size!==sheets.length)return null;
 const pages=[];
 for(const spec of sheets){
  const found=inputs.find(x=>x?.key===spec.key),rows=parseCsv(found?.text);
  if(!rows||supervisorQualityRule(spec.task||syntheticContinuation,found.text)||spec.topic&&verifiedHandoffTopic(rows[0])!==spec.topic)return null;
  pages.push({name:spec.label,rows});
 }
 pages.unshift({name:'Start here',overview:true,rows:[['ROVOR DIGITAL • Client media delivery','How to use this workbook'],['Private working copy','These five editable sheets are compiled from the verified project files.'],...sheets.map(s=>[s.label,s.description]),['Before sharing','Actual client media, licence evidence and approvals are not recorded by this workbook. Complete those fields only from authorized source records.'],['Original files','The project retains the original independently reviewed or validated files. Editing this workbook does not alter those originals.']]});
 const types=decl+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+pages.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>';
 const pkgNS='http://schemas.openxmlformats.org/package/2006/relationships',officeNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const rootRels=decl+'<Relationships xmlns="'+pkgNS+'"><Relationship Id="rId1" Type="'+officeNS+'/officeDocument" Target="xl/workbook.xml"/></Relationships>';
 const wb=decl+'<workbook xmlns="'+excelNS+'" xmlns:r="'+officeNS+'"><bookViews><workbookView activeTab="0"/></bookViews><sheets>'+pages.map((p,i)=>'<sheet name="'+xml(p.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>';
 const wbRels=decl+'<Relationships xmlns="'+pkgNS+'">'+pages.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+officeNS+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="rId'+(pages.length+1)+'" Type="'+officeNS+'/styles" Target="styles.xml"/></Relationships>';
 const files=[['[Content_Types].xml',types],['_rels/.rels',rootRels],['xl/workbook.xml',wb],['xl/_rels/workbook.xml.rels',wbRels],['xl/styles.xml',styles],...pages.map((p,i)=>['xl/worksheets/sheet'+(i+1)+'.xml',worksheet(p.rows,p.overview)])];
 const bytes=storedZip(files.map(([name,value])=>[name,enc.encode(value)]));
 return bytes.length<=250000?bytes:null;
}
export async function clientMediaWorkbook(db,id,revision,now=Date.now()){
 if(id!==CLIENT_MEDIA_PROJECT||!Number.isSafeInteger(revision)||revision<1)return null;
 const p=await db.prepare('SELECT id,revision,stage FROM hud_project_revisions WHERE id=? ORDER BY revision DESC LIMIT 1').bind(id).first();
 if(p?.revision!==revision||p.stage!=='active')return null;
 const source=await verifiedClientMediaHandoffFiles(db,p,now);if(!source)return null;
 const first=await verifiedClientNamedGap(db,revision,source.series_approved_at,source.crosswalk,'Client change-control register',now);if(!first)return null;
 const second=await verifiedClientNamedGap(db,revision,source.series_approved_at,first,'Client asset release evidence register',now);if(!second)return null;
 const manifest=source.dependencies.find(d=>d.task_id===sheets[0].task),qc=source.dependencies.find(d=>d.task_id===sheets[1].task);
 if(!manifest||!qc)return null;
 const inputs=[manifest,qc,source.crosswalk,first,second].map((item,i)=>({key:sheets[i].key,...item}));
 if(inputs.some(x=>!HASH.test(x.sha)||!/^(?:recovered|python)\/[a-f0-9]{32}\.csv$/.test(x.path)))return null;
 const bytes=buildClientMediaWorkbook(inputs);if(!bytes)return null;
 const sha256=await hash(bytes),ref={kind:CLIENT_MEDIA_WORKBOOK_KIND,project_id:id,revision,bytes:bytes.length,sha256,source_count:5,sources:inputs.map(({key,path,sha})=>({key,path,sha256:sha})),href:'/api/hud/projects/client-media-workbook?id='+id+'&revision='+revision+'&sha256='+sha256};
 return {bytes,ref};
}
export async function clientMediaWorkbookReference(db,id,revision,now){return (await clientMediaWorkbook(db,id,revision,now))?.ref||null;}
export async function clientMediaWorkbookFile(db,id,revision,sha,now){
 if(!HASH.test(sha||''))return null;
 const w=await clientMediaWorkbook(db,id,revision,now);if(!w||w.ref.sha256!==sha)return null;
 return new Response(w.bytes,{headers:{'Content-Type':CLIENT_MEDIA_WORKBOOK_MIME,'Content-Disposition':'attachment; filename="ROVOR-client-media-handoff.xlsx"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-ROVOR-Artifact-SHA256':sha}});
}
