// One explicitly attached, locally normalized JPEG for the exact existing
// approved free Gemini vision route. No URLs, filenames, metadata sharing,
// text substitutes, alternate providers, model-generated action authority.
import {GEMINI_ROUTE} from './hosted-gemini-free.mjs';
export const VISION_ROUTE=GEMINI_ROUTE;
export const VISION_MAX_BYTES=192*1024;
export const VISION_MAX_DIMENSION=1280;
export const VISION_BODY_MAX=384*1024;
const HASH=/^[a-f0-9]{64}$/;
const keys=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===k;
const positive=v=>Number.isSafeInteger(v)&&v>0;
function jpegDimensions(data){
 if(data.length<16||data[0]!==255||data[1]!==216||data.at(-2)!==255||data.at(-1)!==217)return null;
 let at=2,dimensions=null;
 while(at<data.length-2){
  if(data[at++]!==255)return null;
  while(data[at]===255)at++;
  const marker=data[at++];
  if(marker===218){ // Scan payload may contain stuffed FF bytes or restart markers.
   if(at+2>data.length||!dimensions)return null;
   const size=(data[at]<<8)|data[at+1];
   if(size<2||at+size>=data.length-2)return null;
   at+=size;
   while(at<data.length-2){
    if(data[at++]!==255)continue;
    while(data[at]===255)at++;
    if(data[at]===0||data[at]>=208&&data[at]<=215){at++;continue;}
    at--;break; // Continue parsing any subsequent progressive scan header.
   }
   if(at===data.length-2)return dimensions;
   continue;
  }
  if(at+2>data.length||marker===0||marker===216||marker===217||marker>=208&&marker<=215)return null;
  const segment=(data[at]<<8)|data[at+1];
  if(segment<2||at+segment>data.length-2)return null;
  if(marker===192||marker===194){
   if(dimensions||segment<8||data[at+2]!==8)return null;
   dimensions={height:(data[at+3]<<8)|data[at+4],width:(data[at+5]<<8)|data[at+6]};
  }
  // Browser canvas output has no EXIF/GPS, arbitrary comments or source
  // filenames. Admit only JFIF or standard ICC colour profile APP segments.
  if(marker===254||marker>=225&&marker<=239&&marker!==226)return null;
  if(marker===224&&(segment<7||String.fromCharCode(...data.slice(at+2,at+7))!=='JFIF\0'))return null;
  if(marker===226&&(segment<14||String.fromCharCode(...data.slice(at+2,at+14))!=='ICC_PROFILE\0'))return null;
  at+=segment;
 }
 return null;
}
export function parseVisionAttachment(x){
 if(!keys(x,'base64,bytes,height,mime_type,sha256,width')||x.mime_type!=='image/jpeg'||!HASH.test(x.sha256||'')||
    !positive(x.bytes)||x.bytes>VISION_MAX_BYTES||!positive(x.width)||x.width>VISION_MAX_DIMENSION||
    !positive(x.height)||x.height>VISION_MAX_DIMENSION||typeof x.base64!=='string'||x.base64.length!==Math.ceil(x.bytes/3)*4||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(x.base64))return null;
 try{
  const raw=atob(x.base64);
  if(raw.length!==x.bytes||btoa(raw)!==x.base64)return null;
  const data=Uint8Array.from(raw,c=>c.charCodeAt(0)),size=jpegDimensions(data);
  if(!size||size.width!==x.width||size.height!==x.height)return null;
  return {attachment:{mime_type:x.mime_type,width:x.width,height:x.height,bytes:x.bytes,sha256:x.sha256,base64:x.base64},data};
 }catch{return null;}
}
export async function verifyVisionAttachment(x){
 const p=parseVisionAttachment(x);if(!p)return null;
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',p.data)),c=>c.toString(16).padStart(2,'0')).join('');
 return digest===p.attachment.sha256?p.attachment:null;
}
export const visionPart=x=>({type:'image_url',image_url:{url:'data:image/jpeg;base64,'+x.base64}});
