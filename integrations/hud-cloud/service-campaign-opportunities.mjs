// Real private agency sales/delivery collateral, not fictional client posts.
// Each exact service/customer-context/deliverable gap has one durable identity.
import {nativePythonPrompt} from './native-python-tools.mjs';
const services=[
 ['branding','Branding','inconsistent visual identity'],
 ['advertising','Advertising & local presence','visibility without a clear next step'],
 ['experience','Customer experience','friction between inquiry and booking'],
 ['renovation','Complete digital renovation','a confusing or outdated digital experience']
];
const audiences=[
 ['retail','Independent retail','finding products, hours and a reason to visit'],
 ['home-service','Home services','understanding scope and requesting a quote'],
 ['appointment','Appointment-based businesses','finding a suitable service and booking'],
 ['professional','Professional services','building confidence before a consultation'],
 ['hospitality','Local hospitality','discovering an offering and making an inquiry'],
 ['specialty','Specialty makers and studios','understanding the craft and commissioning work']
];
const formats=[
 ['landing','landing page copy','Write actual ready-to-adapt hero, supporting copy, customer problem and next-step invitation, with a clear service fit.'],
 ['discovery','client discovery guide','Write actual client-facing symptoms, questions to ask, evidence to request and next-step decision criteria.'],
 ['handoff','delivery preparation guide','Write actual project-preparation instructions, what scope to confirm, quality checks and handoff steps.']
];
const PREFIX='service-catalog-campaign-',JOB='gc-native-python-6f41e9c4a503826e0b2a8d9c02';
const id=(s,a,f)=>JOB+s.toString(16).padStart(2,'0')+a.toString(16).padStart(2,'0')+f.toString(16).padStart(2,'0');
const template='Walter: create a distinct HTML companion for ROVOR campaign coverage. Service: SERVICE. Problem: PROBLEM. Customer context: AUDIENCE; practical need: NEED. Deliverable: FORMAT. DETAIL Use the reviewed ROVOR service scope only. Write an actual private reusable asset, not a plan or commissioned client result. No invented customer, contact, price, deadline, guarantee, publication, private data or account information.';
const promptTemplate=nativePythonPrompt('html',template);
export function campaignItem(task){
 const m=/^service-catalog-campaign-([a-z-]+)__(retail|home-service|appointment|professional|hospitality|specialty)__(landing|discovery|handoff)-v1$/.exec(task||'');if(!m)return null;
 const s=services.findIndex(x=>x[0]===m[1]),a=audiences.findIndex(x=>x[0]===m[2]),f=formats.findIndex(x=>x[0]===m[3]);if(s<0||a<0||f<0)return null;
 const sv=services[s],au=audiences[a],fo=formats[f];
 return {task,id:id(s,a,f),kind:'html',title:sv[1]+' · '+au[1]+' '+fo[1],prompt:promptTemplate.replace('SERVICE',sv[1]).replace('PROBLEM',sv[2]).replace('AUDIENCE',au[1]).replace('NEED',au[2]).replace('FORMAT',fo[1]).replace('DETAIL',fo[2])};
}
export function campaignOpportunities(){
 return services.flatMap(s=>audiences.flatMap(a=>formats.map(f=>campaignItem(PREFIX+s[0]+'__'+a[0]+'__'+f[0]+'-v1'))));
}
const q=s=>"'"+s.replaceAll("'","''")+"'";
const pick=(alias,i)=>'json_extract('+alias+'.value,\'$['+i+']\')';
const expectedPrompt=promptTemplate.split(/(SERVICE|PROBLEM|AUDIENCE|NEED|FORMAT|DETAIL)/).map(x=>({SERVICE:pick('s',1),PROBLEM:pick('s',2),AUDIENCE:pick('a',1),NEED:pick('a',2),FORMAT:pick('f',1),DETAIL:pick('f',2)})[x]||q(x)).join('||');
// Exact same immutable identity and public prompt at admission. Compact
// dimensions rather than embedding seventy-two complete prompts in SQL.
export const campaignAdmissionSql=`EXISTS(SELECT 1 FROM json_each(${q(JSON.stringify(services))}) s,json_each(${q(JSON.stringify(audiences))}) a,json_each(${q(JSON.stringify(formats))}) f
 WHERE j.task_id=${q(PREFIX)}||${pick('s',0)}||'__'||${pick('a',0)}||'__'||${pick('f',0)}||'-v1'
 AND j.id=${q(JOB)}||printf('%02x%02x%02x',s.key,a.key,f.key)
 AND j.title=${pick('s',1)}||' · '||${pick('a',1)}||' '||${pick('f',1)} AND j.prompt=${expectedPrompt})`;
