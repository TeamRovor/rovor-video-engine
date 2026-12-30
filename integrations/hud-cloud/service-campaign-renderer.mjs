// Trusted private editable agency collateral from literal model copy.
// Each resource has a distinct concrete format, no arbitrary markup or links.
const prefix='Walter: create a distinct HTML companion for ROVOR campaign coverage. ';
const specs={
 landing:['Landing page copy',['Headline and hero','Supporting copy','Customer problem and service fit','Call to action']],
 discovery:['Client discovery guide',['Recognize the symptoms','Questions to ask','Evidence to request','Fit or next step']],
 handoff:['Delivery preparation guide',['What to prepare','Scope to confirm','Quality checks','Handoff']],
 edit:['Video edit assembly map',['Opening and hook','Story or demonstration beat','Edit continuity','Closing action']],
 rig:['2D animation production board',['Visual beat and pose','Layer and rig structure','Timing and transitions','Handoff checks']],
 scene:['3D studio scene board',['Scene composition','Geometry and materials','Camera and lighting','Render handoff']],
 website:['Website implementation content deck',['Primary user journey','Content and hierarchy','Interaction behavior','Acceptance checks']],
 quality:['Acceptance verification card',['Evidence to collect','Success criteria','Failure and correction','Handoff decision']]
};
export const campaignKind=brief=>typeof brief==='string'&&brief.startsWith(prefix)?Object.keys(specs).find(k=>brief.includes('Deliverable: '+specs[k][0].toLowerCase()+'. '))||null:null;
export const campaignClientBrief=brief=>campaignKind(brief)?brief.replace(prefix,"Write actual ROVOR client-facing business copy for this exact service and customer context. "):null;
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const literal=(s,min,max)=>typeof s==='string'&&s.trim()===s&&s.length>=min&&s.length<=max&&!/[<>\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/.test(s)&&!/(?:https?:\/\/|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b|\b(?:password|credential|api key|private key|access token)\b)/i.test(s);
// Explicit provider-independent JSON contract, with safe normalization for
// equivalent response shapes and whitespace. Never strip unsafe markup or
// silently truncate useful content. The sandbox performs independent checks.
export const campaignInstruction=kind=>'Return exactly one JSON object like {"headline":"your actual headline","sections":["first actual paragraph","second actual paragraph","third actual paragraph","fourth actual paragraph"],"next_action":"your actual next action"}. Replace every example string with original useful copy. The four sections correspond, in order, to: '+specs[kind][1].join('; ')+'. Use a headline of 8–160 characters, four distinct paragraphs of 35–650 characters each (one or two useful sentences), and a next_action of 12–350 characters. Write the actual business words a prospective client can use, not instructions to produce the file. For delivery preparation describe what the customer supplies, the business scope to agree, practical quality criteria and handoff responsibilities. Never discuss building an HTML companion, code, markup, CSS, packaging files, internal storage or generating the document itself. Make the copy specific to the exact service and customer need. No Markdown, HTML, external links, invented clients, prices, guarantees, deadlines, private information or publication.';
const normalized=s=>typeof s==='string'?s.trim().replace(/\r?\n[ \t]*/g,' ').replace(/\t/g,' '):s;
function parseCampaign(raw){
 if(typeof raw!=='string'||raw.length>5000)return null;
 let a;try{const t=raw.trim(),f=/^\x60{3}(?:json)?[ \t]*\r?\n([\s\S]+?)\r?\n\x60{3}$/i.exec(t);a=JSON.parse(f?f[1]:t);}catch{return null;}
 if(a&&!Array.isArray(a)&&typeof a==='object'&&Object.keys(a).sort().join(',')==='headline,next_action,sections')a=[a.headline,a.sections,a.next_action];
 if(Array.isArray(a)&&a.length===6)a=[a[0],a.slice(1,5),a[5]];
 if(!Array.isArray(a)||a.length!==3||!Array.isArray(a[1])||a[1].length!==4)return null;
 const out=[normalized(a[0]),a[1].map(x=>normalized(x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')==='heading,paragraph'?x.paragraph:x)),normalized(a[2])];
 if(!literal(out[0],8,160)||!out[1].every(s=>literal(s,35,650))||new Set(out[1].map(s=>s.toLowerCase())).size!==4||!literal(out[2],12,350))return null;
 return out;
}
export function renderCampaignResource(raw,kind){
 const spec=specs[kind],a=parseCampaign(raw);if(!spec||!a)return null;
 const css='*{box-sizing:border-box}html{background:#111922;color:#f0f6fb;font:16px system-ui,sans-serif}body{margin:0}main{max-width:900px;margin:auto;padding:clamp(22px,5vw,56px)}header{border-bottom:1px solid #435468;padding:24px 0}h1{font-size:clamp(32px,6vw,52px);line-height:1.08;margin:12px 0}h2{font-size:22px;color:#a6d8ff;margin:0 0 12px}p{line-height:1.65;color:#d5e0e9;margin:0}section{background:#192735;border:1px solid #3b5063;border-radius:15px;padding:22px;margin:14px 0}.label{font-size:13px;letter-spacing:.12em;color:#a6d8ff}.next{background:#173640}';
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ROVOR Digital | '+spec[0]+'</title><style>'+css+'</style></head><body><main><header><p class="label">ROVOR DIGITAL · '+escape(spec[0])+'</p><h1>'+escape(a[0])+'</h1></header>'+a[1].map((p,i)=>'<section><h2>'+escape(spec[1][i])+'</h2><p>'+escape(p)+'</p></section>').join('')+'<section class="next"><h2>Next step</h2><p>'+escape(a[2])+'</p></section></main></body></html>';
}
