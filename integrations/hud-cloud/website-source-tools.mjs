// Only the existing public root HTML may enter the website editing lane.
// No Netlify credential, site settings, employee entrance, form, auth,
// redirect, header, verification or script changes are model-authorized.
export const WEBSITE_ROOT_PATH='website/public/index.html';
// Service names resolve against the current root's exact data-service
// identity, not against model-supplied selectors or ordinal positions.
const serviceNames=[
 ['website','websites?'],
 ['branding','(?:branding|brand identity)'],
 ['social','(?:social(?: media)?|creative content)'],
 ['ads','(?:campaigns?|advertising|ads|local presence)'],
 ['systems','(?:strategy|digital systems|systems)']
];
const serviceTargets=serviceNames.flatMap(([service,name])=>[
 {id:'service_'+service+'_heading',pattern:new RegExp('\\b'+name+' (?:service(?: card)?|card) (?:headline|heading|title)\\b','i'),section:'services',service,tag:'h3'},
 {id:'service_'+service+'_copy',pattern:new RegExp('\\b'+name+' (?:service(?: card)?|card) (?:copy|description|paragraph)\\b','i'),section:'services',service,tag:'p'}
]);
const targets=[
 {id:'hero_heading',pattern:/\b(?:hero|homepage|home page) (?:headline|heading|title)\b/i,section:'home',tag:'h1'},
 {id:'hero_copy',pattern:/\b(?:hero|homepage|home page) (?:copy|description|paragraph)\b/i,section:'home',tag:'p'},
 {id:'experience_heading',pattern:/\b(?:experience|example projects|renovation experience) (?:headline|heading|title)\b/i,section:'experience',tag:'h2'},
 {id:'experience_copy',pattern:/\b(?:experience|example projects|renovation experience) (?:intro|description|copy|paragraph)\b/i,section:'experience',tag:'p'},
 {id:'services_heading',pattern:/\bservices (?:headline|heading|title)\b/i,section:'services',tag:'h2'},
 {id:'services_copy',pattern:/\bservices (?:intro|description|copy|paragraph)\b/i,section:'services',tag:'p'},
 {id:'proof_heading',pattern:/\b(?:proof|trust|working with rovor) (?:headline|heading|title)\b/i,section:'proof',tag:'h2'},
 {id:'proof_copy',pattern:/\b(?:proof|trust|working with rovor) (?:intro|description|copy|paragraph)\b/i,section:'proof',tag:'p'},
 {id:'approach_heading',pattern:/\bapproach (?:headline|heading|title)\b/i,section:'approach',tag:'h2'},
 {id:'approach_copy',pattern:/\bapproach (?:intro|description|copy|paragraph)\b/i,section:'approach',tag:'p'},
 {id:'contact_heading',pattern:/\bcontact (?:headline|heading|title)\b/i,section:'contact',tag:'h2'},
 {id:'contact_copy',pattern:/\bcontact (?:intro|description|copy|paragraph)\b/i,section:'contact',tag:'p'},
 {id:'proof_typography',pattern:/\b(?:proof|trust) (?:heading size|heading typography|font size)\b/i,selector:'.trust-head h2'},
 {id:'contact_typography',pattern:/\bcontact intro (?:width|typography|color)\b/i,selector:'.contact-intro p'},
 ...serviceTargets
];
const text=(v,n)=>typeof v==='string'&&v.length>0&&new TextEncoder().encode(v).length<=n&&!/[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(v);
const unsafe=/(?:\b(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b|https?:\/\/|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b|javascript:|data:|-----BEGIN|(?:gh[pousr]_|github_pat_|AIza|sk-)[A-Za-z0-9_-]{12,}|(?:api[_-]?key|access[_-]?token|password|secret)\s*[:=])/i;
export function websiteRepairTarget(request){
 if(typeof request!=='string'||!/^\s*Fix the public website:\s*/i.test(request))return null;
 if(!text(request.trim(),500)||unsafe.test(request)||/\b(?:employee entrance|access key|login|authentication|credentials?|password|security header|redirect|tracking|analytics|script|form submission|form action|netlify settings|google verification|dns)\b/i.test(request))return false;
 if(/\b(?:headline|heading|title|intro|description|copy|paragraph)\s*(?:and|&|,)\s*(?:the\s+)?(?:headline|heading|title|intro|description|copy|paragraph)\b/i.test(request))return false;
 const typography=targets.filter(x=>x.selector&&x.pattern.test(request));
 const textTargets=targets.filter(x=>!x.selector&&x.pattern.test(request));
 // "proof heading size" naturally matches both patterns for one target.
 // Do not silently prefer typography over a second independent text edit.
 if(typography.length&&(typography.length!==1||textTargets.some(x=>!(typography[0].id==='proof_typography'&&x.id==='proof_heading'))))return false;
 const found=typography.length?typography:textTargets;
 return found.length===1?found[0]:false;
}
export function websiteTargetById(id){return targets.find(x=>x.id===id)||null;}
const esc=v=>v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function websiteSourceExcerpt(content,target){
 if(typeof content!=='string'||new TextEncoder().encode(content).length>220000||!target)return null;
 let snippet=null,offset=-1;
 if(target.selector){
  const styles=[...content.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)];
  if(!styles.length)return null;
  const match=styles.flatMap(style=>[...style[1].matchAll(new RegExp(esc(target.selector)+'\\{[^{}]+\\}','g'))]);
  if(match.length!==1)return null;snippet=match[0][0];offset=content.indexOf(snippet);
 }else{
  const open=[...content.matchAll(new RegExp('<section\\b[^>]*\\bid="'+esc(target.section)+'"[^>]*>','gi'))];
  if(open.length!==1)return null;
  const start=open[0].index,end=content.indexOf('</section>',start);
  if(end<0||/<section\b/i.test(content.slice(start+open[0][0].length,end)))return null;
  const section=content.slice(start,end);
  let scoped=section,scopedOffset=start;
  if(target.service){
   // Trust only a unique existing service-row button in the services
   // section. Its data identity, event target and all markup stay intact.
   const rows=[...section.matchAll(new RegExp('<button\\b[^>]*\\sdata-service="'+esc(target.service)+'"[^>]*>[\\s\\S]*?<\\/button>','gi'))];
   if(rows.length!==1||/<button\b/i.test(rows[0][0].slice(rows[0][0].indexOf('>')+1)))return null;
   scoped=rows[0][0];scopedOffset=start+rows[0].index;
  }
  const matches=[...scoped.matchAll(new RegExp('<'+target.tag+'(?: [^>]*)?>[\\s\\S]*?<\\/'+target.tag+'>','gi'))];
  const match=matches[0];if(!match||target.service&&matches.length!==1)return null;
  snippet=match[0];offset=scopedOffset+match.index;
  // Contact-copy explicitly means the first intro paragraph, never form/help.
  if(target.section==='contact'&&section.indexOf('<form')>=0&&match.index>section.indexOf('<form'))return null;
 }
 if(!text(snippet,1500)||offset<0||content.indexOf(snippet)!==offset||content.indexOf(snippet,offset+1)!==-1)return null;
 if(!safeWebsiteSourceChange({before:snippet,after:snippet},target,{same:true}))return null;
 const start_line=content.slice(0,offset).split('\n').length,end_line=start_line+snippet.split('\n').length-1;
 return {snippet,start_line,end_line};
}
const tags=/<\/?(?:h1|h2|h3|p|em|span)(?: [^<>]+)?>|<br\s*\/?>/gi;
function textElement(value){
 if(!text(value,1500)||unsafe.test(value))return null;
 const outer=/^<(h1|h2|h3|p)(?: [^<>]+)?>[\s\S]*<\/\1>$/.exec(value);
 if(!outer)return null;
 const markup=value.match(tags)||[];
 if(!markup.length||/[<>]/.test(value.replace(tags,''))||/\b(?:href|src|on[a-z]+)\s*=|<form|<button|<input|<a\b/i.test(value))return null;
 const pieces=value.split(tags);
 return {tag:outer[1],markup,pieces};
}
function cssRule(value,target){
 if(!text(value,1500)||!target?.selector||!value.startsWith(target.selector+'{')||!value.endsWith('}')||/[{}\\]/.test(value.slice(target.selector.length+1,-1)))return null;
 const pairs=value.slice(target.selector.length+1,-1).split(';');
 if(pairs.some(p=>!p||!p.includes(':')))return null;
 return pairs.map(x=>({key:x.slice(0,x.indexOf(':')),value:x.slice(x.indexOf(':')+1)}));
}
function styleValue(key,value){
 if(!['font-size','line-height','max-width','color'].includes(key)||!/^[\w#.,%()+ /-]{1,80}$/.test(value)||/url|expression|https?|javascript|var\(|none|hidden|transparent/i.test(value))return false;
 if(key==='color'){
  if(!/^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(value))return false;
  const luminance=hex=>{let h=hex.slice(1);if(h.length===3)h=h.split('').map(x=>x+x).join('');return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255).map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[0.2126,0.7152,0.0722][i],0);};
  // Exact existing contact background is #d5edaa; require normal-text contrast.
  const bg=luminance('#d5edaa'),fg=luminance(value);
  return (Math.max(bg,fg)+0.05)/(Math.min(bg,fg)+0.05)>=4.5;
 }
 if(key==='max-width')return /^(?:[2-9]\d\d|1[01]\d\d|1200)px$/.test(value);
 if(key==='line-height')return /^(?:1(?:\.\d+)?|2(?:\.0+)?)$/.test(value);
 const fixed=/^(\d{1,3})px$/.exec(value);
 if(fixed)return +fixed[1]>=24&&+fixed[1]<=100;
 const match=/^clamp\((\d{1,3})px,(\d+(?:\.\d+)?)vw,(\d{1,3})px\)$/.exec(value);
 return !!match&&+match[1]>=24&&+match[1]<=+match[3]&&+match[3]<=100&&+match[2]>=1&&+match[2]<=12;
}
export function safeWebsiteSourceChange(change,target,{same=false}={}){
 if(!change||!target||!same&&change.before===change.after)return false;
 if(target.selector){
  const a=cssRule(change.before,target),b=cssRule(change.after,target);if(!a||!b||a.length!==b.length||a.some((x,i)=>x.key!==b[i].key))return false;
  const changed=a.flatMap((x,i)=>x.value===b[i].value?[]:[i]);return same?changed.length===0:changed.length===1&&styleValue(b[changed[0]].key,b[changed[0]].value);
 }
 const a=textElement(change.before),b=textElement(change.after);
 if(!a||!b||a.tag!==target.tag||b.tag!==target.tag||JSON.stringify(a.markup)!==JSON.stringify(b.markup)||a.pieces.length!==b.pieces.length)return false;
 const visible=b.pieces.join('').trim();
 return same?change.before===change.after:a.pieces.some((x,i)=>x!==b.pieces[i])&&visible.length>0&&visible.length<=(target.tag==='p'?600:120);
}

export function verifyWebsiteRootDelta(before,after){
 if(typeof before!=='string'||typeof after!=='string'||before===after)return false;
 for(const target of targets){
  const a=websiteSourceExcerpt(before,target),b=websiteSourceExcerpt(after,target);
  if(a&&b&&safeWebsiteSourceChange({before:a.snippet,after:b.snippet},target)&&before.replace(a.snippet,()=>b.snippet)===after)return true;
 }
 return false;
}
