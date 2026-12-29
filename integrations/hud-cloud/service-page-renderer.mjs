// Public service-page copy is rendered by trusted code. Models supply only
// literal copy; the existing sandbox policy remains unchanged.
const labels={branding:'Branding',advertising:'Advertising & local presence',experience:'Customer experience',renovation:'Complete digital renovation'};
export const SERVICE_FIT_LABEL='Service fit and project discovery';
export const publicServiceLabel=brief=>typeof brief!=='string'?null:brief.startsWith('Walter: create a distinct HTML companion for ROVOR business operations and client-ready website services. The independent accepted service catalog contains Branding, Advertising & local presence, Customer experience, and Complete digital renovation. ')?SERVICE_FIT_LABEL:brief.startsWith('Walter: create a distinct HTML companion for ROVOR business operations. The current public ROVOR inquiry menu includes ')?Object.values(labels).find(label=>brief.startsWith('Walter: create a distinct HTML companion for ROVOR business operations. The current public ROVOR inquiry menu includes '+label+'. '))||null:null;
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const field=(s,min,max)=>typeof s==='string'&&s.length>=min&&s.length<=max&&s.trim()===s&&!/[\x00-\x1f\x7f<>\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/.test(s)&&!/(?:https?:\/\/|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b|\b(?:password|credential|api key|private key|access token)\b)/i.test(s);
const css='*{box-sizing:border-box}html{background:#0d1219;color:#edf4fa;font:16px system-ui,sans-serif}body{margin:0}main{max-width:960px;margin:auto;padding:clamp(20px,5vw,64px)}header{padding:28px 0 34px;border-bottom:1px solid #385165}h1{font-size:clamp(32px,6vw,62px);line-height:1.07;max-width:780px;margin:16px 0 22px;letter-spacing:-.05em}h2{font-size:24px;margin:0 0 12px;color:#d7eaf7}h3{font-size:19px;color:#d7eaf7}p,li{line-height:1.65;color:#c5d4df}p{margin:0 0 14px}.mark{color:#a8dcff;letter-spacing:.16em;font-size:12px;font-weight:700}.service{color:#92b4ca;font-size:14px}.lede{font-size:20px;max-width:690px}.grid{display:flex;flex-wrap:wrap;gap:14px;padding:26px 0}.grid section{flex:1 1 320px}.grid section,article{padding:24px;border:1px solid #395160;border-radius:18px;background:#15212e}.action{padding:26px;border:1px solid #4b879e;border-radius:18px;background:#122c38;margin:12px 0 32px}footer{font-size:13px;color:#9ab0bf;border-top:1px solid #385165;padding:18px 0}span{overflow-wrap:anywhere}table{width:100%;border-collapse:collapse}td,th{border:1px solid #385165;padding:8px;text-align:left}ul,ol{padding-left:24px}';
const wrap=(label,body)=>'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ROVOR Digital | '+escape(label)+'</title><style>'+css+'</style></head><body><main><p class="mark">ROVOR DIGITAL</p><p class="service">'+escape(label)+' · Private working page</p>'+body+'<footer>Private working page. Terms and approvals remain subject to the project brief.</footer></main></body></html>';
export function renderPublicServiceContent(raw,label){
 if(![...Object.values(labels),SERVICE_FIT_LABEL].includes(label)||typeof raw!=='string'||raw.length>6000)return null;
 const text=raw.trim(),fence=/^\x60{3}(?:json)?[ \t]*\r?\n([\s\S]+?)\r?\n\x60{3}$/i.exec(text);let v;
 try{v=JSON.parse(fence?fence[1]:text);}catch{return null;}
 if(!Array.isArray(v)||v.length!==4||!field(v[0],8,100)||!field(v[1],40,350)||!Array.isArray(v[2])||v[2].length!==4||!field(v[3],20,220))return null;
 if(!v[2].every(x=>Array.isArray(x)&&x.length===2&&field(x[0],4,65)&&field(x[1],45,450))||new Set(v[2].map(x=>x[0].toLowerCase())).size!==4)return null;
 if(label===SERVICE_FIT_LABEL&&v[2].some((x,i)=>x[0]!==Object.values(labels)[i]))return null;
 return wrap(label,'<header><h1>'+escape(v[0])+'</h1><p class="lede">'+escape(v[1])+'</p></header><div class="grid">'+v[2].map(x=>'<section><h2>'+escape(x[0])+'</h2><p>'+escape(x[1])+'</p></section>').join('')+'</div><section class="action"><h2>Discuss your project</h2><p>'+escape(v[3])+'</p></section>');
}
// One local deterministic repair of a definitively rejected exact-service
// HTML print literal. Retain the provider's visible copy; replace invalid
// presentation and interactive wrappers with trusted, inert markup. Fail
// closed on scripts, unknown markup, unbalanced tags or omitted body.
const structural=new Set('main section article header footer div p h1 h2 h3 h4 h5 h6 table thead tbody tfoot tr td th ul li ol dl dt dd strong em b i span br hr pre code caption'.split(' '));
const renamed={nav:'div',aside:'section',figure:'div',figcaption:'p',small:'span',a:'span',button:'span',address:'p'};
const voids=new Set(['br','hr']);
export function reflowPublicServiceHtml(html,task){
 const key=Object.keys(labels).find(k=>task==='service-coverage-'+k+'-v1');
 if(!key||typeof html!=='string'||html.length>6500||!/^\s*(?:<!doctype html>\s*)?<html(?:\s[^<>]*)?>[\s\S]+<\/html>\s*$/i.test(html)||/<\/?(?:script|iframe|object|embed|form|input|select|textarea|img|video|audio|svg|math|template|base|link)\b|<!ENTITY|<\?xml/i.test(html))return null;
 const match=[...html.matchAll(/<body(?:\s[^<>]*)?>([\s\S]+?)<\/body\s*>/gi)];if(match.length!==1)return null;
 const body=match[0][1].replace(/<!--([\s\S]*?)-->/g,(_,x)=>/--|[<>]/.test(x)?'<!--invalid-->':'').replace(/<style(?:\s[^<>]*)?>[\s\S]*?<\/style\s*>/gi,'');
 if(/<!--|-->/.test(body))return null;
 const tags=/<\/?([a-z][a-z0-9]*)(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>/gi,stack=[];let pos=0,out='',visible=0;
 for(let t;(t=tags.exec(body));){
  const text=body.slice(pos,t.index);
  if(text.includes('<')||/(?:https?:\/\/|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b)/i.test(text))return null;
  visible+=text.trim().length;out+=text;pos=tags.lastIndex;
  const name=t[1].toLowerCase(),tag=renamed[name]||name,close=t[0].startsWith('</');
  if(!structural.has(tag)||/\son[a-z]+\s*=|\s(?:src|srcset|formaction|action)\s*=/i.test(t[0]))return null;
  if(close){if(voids.has(name)||stack.pop()!==name)return null;out+='</'+tag+'>';}
  else if(voids.has(name)){out+='<'+tag+'>';}
  else {if(/\/\s*>$/.test(t[0]))return null;stack.push(name);out+='<'+tag+'>';}
 }
 const tail=body.slice(pos);if(stack.length||tail.includes('<')||/(?:https?:\/\/|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b)/i.test(tail))return null;
 visible+=tail.trim().length;out+=tail;
 if(visible<180||!/<h[12]>[^<]+<\/h[12]>/i.test(out))return null;
 return wrap(labels[key],out);
}
