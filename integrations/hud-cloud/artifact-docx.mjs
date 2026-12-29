// Private, deterministic, inert Office Open XML export of an existing saved result.
// No inference, network calls, file writes, external relationships, or macros.
// The verified UTF-8 output is not changed in D1; this is a presentation copy.
const encoder=new TextEncoder(),ID=/^[a-z0-9][a-z0-9-]{0,149}$/,SHA=/^[a-f0-9]{64}$/;
const xmlHeader='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const w='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const clean=s=>Array.from(String(s),c=>{
 const n=c.codePointAt(0);
 return n===9||n===10||n===13||n>=32&&n<=0xd7ff||n>=0xe000&&n<=0xfffd||n>=0x10000&&n<=0x10ffff?c:'\ufffd';
}).join('');
const esc=s=>clean(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const run=text=>'<w:r>'+String(text).split('\t').map((s,i)=>(i?'<w:tab/>':'')+'<w:t xml:space="preserve">'+esc(s)+'</w:t>').join('')+'</w:r>';
const para=(text,style='Body')=>'<w:p><w:pPr><w:pStyle w:val="'+style+'"/></w:pPr>'+run(text)+'</w:p>';
const type='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const ct=xmlHeader+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>';
const rel=xmlHeader+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
const stylesRel=xmlHeader+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
const style=(id,name,p,r)=>'<w:style w:type="paragraph" w:styleId="'+id+'"><w:name w:val="'+name+'"/><w:pPr>'+p+'</w:pPr><w:rPr>'+r+'</w:rPr></w:style>';
const size=n=>'<w:sz w:val="'+n+'"/><w:szCs w:val="'+n+'"/>';
const color=c=>'<w:color w:val="'+c+'"/>';
const font=f=>'<w:rFonts w:ascii="'+f+'" w:hAnsi="'+f+'" w:cs="'+f+'"/>';
const space=(before,after)=>'<w:spacing w:before="'+before+'" w:after="'+after+'" w:line="280" w:lineRule="auto"/>';
const styles=xmlHeader+'<w:styles xmlns:w="'+w+'"><w:docDefaults><w:rPrDefault><w:rPr>'+font('Calibri')+size(22)+color('24334A')+'</w:rPr></w:rPrDefault></w:docDefaults>'+
 style('Brand','ROVOR Brand',space(0,96),'<w:b/>'+size(20)+color('087EAA'))+
 style('Title','Report Title','<w:keepNext/>'+space(0,180),'<w:b/>'+size(48)+color('10263F'))+
 style('Meta','Receipt Metadata',space(0,65),size(18)+color('43536B'))+
 style('Note','Verification Note',space(75,220),'<w:i/>'+size(18)+color('43536B'))+
 style('Heading1','Heading 1','<w:keepNext/>'+space(180,90)+'<w:outlineLvl w:val="0"/>','<w:b/>'+size(32)+color('10263F'))+
 style('Heading2','Heading 2','<w:keepNext/>'+space(140,70)+'<w:outlineLvl w:val="1"/>','<w:b/>'+size(26)+color('087EAA'))+
 style('Body','Report Text',space(0,110),size(22)+color('24334A'))+
 style('ListLine','List line',space(0,70)+'<w:ind w:left="360" w:hanging="180"/>',size(22)+color('24334A'))+
 style('CodeLine','Code line',space(0,10)+'<w:ind w:left="180"/>',font('Consolas')+size(18)+color('24334A'))+
 '</w:styles>';
const crcTable=Uint32Array.from({length:256},(_,i)=>{
 let c=i;for(let b=0;b<8;b++)c=c&1?(0xedb88320^(c>>>1)):c>>>1;return c>>>0;
});
function crc32(b){let c=0xffffffff;for(const n of b)c=crcTable[(c^n)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
const header=(size,values)=>{
 const x=new Uint8Array(size),v=new DataView(x.buffer);for(const [o,n,bits] of values)bits===16?v.setUint16(o,n,true):v.setUint32(o,n,true);return x;
};
const join=parts=>{const out=new Uint8Array(parts.reduce((s,p)=>s+p.length,0));let off=0;for(const p of parts){out.set(p,off);off+=p.length;}return out;};
// STORE-only ZIP: fixed timestamp (1980-01-01) guarantees repeatable bytes.
function zip(files){
 const local=[],central=[];let off=0;
 for(const [name,content] of files){
  const fn=encoder.encode(name),b=encoder.encode(content),crc=crc32(b),size=b.length;
  const l=header(30,[[0,0x04034b50],[4,20,16],[12,33,16],[14,crc],[18,size],[22,size],[26,fn.length,16]]);
  const c=header(46,[[0,0x02014b50],[4,20,16],[6,20,16],[14,33,16],[16,crc],[20,size],[24,size],[28,fn.length,16],[42,off]]);
  local.push(l,fn,b);central.push(c,fn);off+=l.length+fn.length+b.length;
 }
 const cd=join(central),end=header(22,[[0,0x06054b50],[8,files.length,16],[10,files.length,16],[12,cd.length],[16,off]]);
 return join([...local,cd,end]);
}
function paragraphs(text){
 let code=false;return text.replace(/\r\n?/g,'\n').split('\n').map(line=>{
  if(/^\s*```/.test(line)){code=!code;return '';}
  if(code)return para(line,'CodeLine');
  const h=/^(#{1,6})\s+(.+)$/.exec(line);
  if(h)return para(h[2],h[1].length===1?'Heading1':'Heading2');
  if(/^\s*(?:[-*+]\s+|\d+\.\s+)/.test(line))return para(line.replace(/^(\s*)[-*+]\s+/,'$1• '),'ListLine');
  return para(line);
 }).join('');
}
const err=(status,error)=>({status,body:{error}});
export async function artifactDocx(row,id,expected,presentation=null){
 if(!ID.test(id)||!SHA.test(expected))return err(400,'invalid_artifact_reference');
 if(row?.id!==id||row.state!=='needs_review'||row.output_sha256!==expected||
  typeof row.output!=='string'||!row.output.trim()||row.output.length>30000)return err(409,'saved_artifact_unavailable_or_changed');
 const raw=encoder.encode(row.output);
 if(raw.byteLength>120000)return err(409,'saved_artifact_too_large');
 const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join('');
 if(actual!==expected)return err(409,'saved_artifact_digest_mismatch');
 const reviewed=presentation?.id===id&&presentation?.sha256===actual&&presentation?.verified===true&&typeof presentation.title==='string'&&presentation.title.length<=180;
 const title=reviewed?presentation.title:typeof row.title==='string'&&row.title.trim()?row.title.slice(0,180):'Employee deliverable';
 const employee=typeof row.employee==='string'?row.employee.slice(0,50):'Not recorded';
 const finished=Number.isSafeInteger(row.finished_at)&&row.finished_at>0&&row.finished_at<=8640000000000000?new Date(row.finished_at).toISOString():'Not recorded';
 const verdict=({passed:'Kept',failed:'Rejected',not_recorded:'Not reviewed'})[row.human_review]||'Not recorded';
 const body=para('ROVOR DIGITAL  /  PRIVATE WORK PRODUCT','Brand')+para(title,'Title')+
  para('Prepared by: '+employee+'  |  Saved: '+finished,'Meta')+
  (reviewed?para('Independently reviewed by Walter · Private working copy','Meta')+para('Use this editable document after confirming the project-specific details. This is an internal review, not client approval or publication authorization.','Note'):para('Job receipt: '+id+'  |  Review: '+verdict,'Meta')+
  para('Source output SHA-256: '+actual,'Meta')+
  para('Presentation copy of the saved AI-generated result. The source digest verifies the saved text, not the truth of its claims. The exact text remains available separately.','Note'))+
  paragraphs(row.output);
 const document=xmlHeader+'<w:document xmlns:w="'+w+'"><w:body>'+body+
  '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1100" w:right="1100" w:bottom="1100" w:left="1100" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>';
 const bytes=zip([['[Content_Types].xml',ct],['_rels/.rels',rel],['word/document.xml',document],['word/styles.xml',styles],['word/_rels/document.xml.rels',stylesRel]]);
 const filename=reviewed?'ROVOR-'+title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'.docx':'rovor-'+id+'.docx';
 return new Response(bytes,{headers:{'Content-Type':type,'Content-Disposition':'attachment; filename="'+filename+'"',
  'X-ROVOR-Output-SHA256':actual,'Cache-Control':'private, no-store','Vary':'Authorization, Cookie',
  'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",
  'Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer',
  'X-Robots-Tag':'noindex, nofollow, noarchive'}});
}
