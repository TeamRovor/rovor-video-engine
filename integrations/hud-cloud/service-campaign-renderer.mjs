// Trusted private editable agency collateral from literal model copy.
// Each resource has a distinct concrete format, no arbitrary markup or links.
const prefix='Walter: create a distinct HTML companion for ROVOR campaign coverage. ';
const specs={
 landing:['Landing page copy',['Headline and hero','Supporting copy','Customer problem and service fit','Call to action']],
 discovery:['Client discovery guide',['Recognize the symptoms','Questions to ask','Evidence to request','Fit or next step']],
 handoff:['Delivery preparation guide',['What to prepare','Scope to confirm','Quality checks','Handoff']]
};
export const campaignKind=brief=>typeof brief==='string'&&brief.startsWith(prefix)?Object.keys(specs).find(k=>brief.includes('Deliverable: '+specs[k][0].toLowerCase()+'. '))||null:null;
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const literal=(s,min,max)=>typeof s==='string'&&s.trim()===s&&s.length>=min&&s.length<=max&&!/[<>\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/.test(s)&&!/(?:https?:\/\/|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b|\b(?:password|credential|api key|private key|access token)\b)/i.test(s);
export const campaignInstruction=kind=>'Return only JSON [specific headline (10–95 characters), four literal paragraphs (45–300 characters each) in this exact order: '+specs[kind][1].join('; ')+', final concrete next action (15–150 characters)]. Each paragraph must provide actual useful customer-ready copy or guidance specific to the given service and customer problem. Do not name fictional clients, invent claims, rates, timelines, delivery guarantees or private information. No HTML, external links, scripts, publication or a plan about making the asset. The trusted template produces the editable private resource.';
export function renderCampaignResource(raw,kind){
 const spec=specs[kind];if(!spec||typeof raw!=='string'||raw.length>3000)return null;
 let a;try{const t=raw.trim(),f=/^\x60{3}(?:json)?\s*\n([\s\S]+?)\n\x60{3}$/i.exec(t);a=JSON.parse(f?f[1]:t);}catch{return null;}
 if(!Array.isArray(a)||a.length!==3||!literal(a[0],10,95)||!Array.isArray(a[1])||a[1].length!==4||!a[1].every(s=>literal(s,45,300))||new Set(a[1].map(s=>s.toLowerCase())).size!==4||!literal(a[2],15,150))return null;
 const css='*{box-sizing:border-box}html{background:#111922;color:#f0f6fb;font:16px system-ui,sans-serif}body{margin:0}main{max-width:900px;margin:auto;padding:clamp(22px,5vw,56px)}header{border-bottom:1px solid #435468;padding:24px 0}h1{font-size:clamp(32px,6vw,52px);line-height:1.08;margin:12px 0}h2{font-size:22px;color:#a6d8ff;margin:0 0 12px}p{line-height:1.65;color:#d5e0e9;margin:0}section{background:#192735;border:1px solid #3b5063;border-radius:15px;padding:22px;margin:14px 0}.label{font-size:13px;letter-spacing:.12em;color:#a6d8ff}.next{background:#173640}';
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ROVOR Digital | '+spec[0]+'</title><style>'+css+'</style></head><body><main><header><p class="label">ROVOR DIGITAL · '+escape(spec[0])+'</p><h1>'+escape(a[0])+'</h1></header>'+a[1].map((p,i)=>'<section><h2>'+escape(spec[1][i])+'</h2><p>'+escape(p)+'</p></section>').join('')+'<section class="next"><h2>Next step</h2><p>'+escape(a[2])+'</p></section></main></body></html>';
}
