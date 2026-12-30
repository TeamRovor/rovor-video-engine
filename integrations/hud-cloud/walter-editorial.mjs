// Renewable private social artwork. One stable identity per intended issue,
// independent of deployment, retries, project edits and the worker clock.
// Rotate independent, coprime design dimensions, not a dated copy of a job.
import {nativePythonPrompt} from './native-python-tools.mjs';
const DAY=86400000, PREFIX='service-catalog-post-', JOB='gc-native-python-5a91d12f33ab74c5e6099fac';
// Prepare a full rolling month of private campaign assets. This is a
// planning lead time, not an inference or lifetime task cap; each day adds
// one new exact identity, and prior seven-day admissions remain valid.
export const editorialHorizon=30;
const topics=[
 'Recognizable branding at thumbnail size','A local ad and its matching landing page',
 'One clear next step after an inquiry','A website migration without lost inquiries',
 'A consistent storefront and social identity','Local discovery through accurate opening hours',
 'A shorter mobile quote request','A homepage with one primary action',
 'A color system that works in monochrome','A neighborhood offer with a clear audience',
 'A useful appointment confirmation','Replacing a cluttered mobile menu',
 'A legible type hierarchy','A focused campaign for repeat visitors',
 'A handoff from inquiry to booking','Keeping useful old links alive'
];
const contexts=['bike workshop','coffee shop','landscape studio','barbershop','flower shop','pottery studio','bakery','fitness studio','bookstore','car detailer','furniture maker','photography studio','tailor','pet groomer','plant nursery','print shop','music school'];
const design=['cut paper in terracotta and cream','technical line art on midnight blue','bold cobalt and lemon geometric relief','forest and ivory editorial woodcut','black and orange Swiss grid','turquoise and plum abstract collage','burgundy and sand architectural forms','high contrast charcoal and mint silhouettes','warm coral and indigo isometric blocks','red and pale blue screen print','aqua and deep ink concentric contours'];
const brief='Walter: create a distinct SVG companion for the reviewed ROVOR service catalog. Design an original square social post about TOPIC for a fictional CONTEXT. Art direction: STYLE. Draw a central, specific illustration from simple vector shapes. Use a short compelling headline and one practical takeaway, no more than 18 visible words altogether. Use a 1080 square viewBox, large text and generous margins. No logo, fake company name, contact details, dates, prices, guarantees, external resources, scripts, filters or stylesheets. Output private editable artwork only, never publish.';
const template=nativePythonPrompt('svg',brief);
const iso=day=>new Date(day*DAY).toISOString().slice(0,10);
export function editorialItem(task){
 if(typeof task!=='string'||!/^service-catalog-post-\d{4}-\d{2}-\d{2}$/.test(task))return null;
 const date=task.slice(PREFIX.length),day=Date.parse(date+'T00:00:00Z')/DAY;
 if(!Number.isSafeInteger(day)||day<=0||iso(day)!==date)return null;
 const topic=topics[day%topics.length],context=contexts[day%contexts.length],style=design[day%design.length];
 return {task,id:JOB+date.replaceAll('-',''),kind:'svg',title:date+' | '+topic+' for a '+context,
  prompt:template.replace('TOPIC',topic).replace('CONTEXT',context).replace('STYLE',style)};
}
export function editorialWindow(now){
 if(!Number.isSafeInteger(now)||now<=0||now>253402214400000)return [];
 return Array.from({length:editorialHorizon},(_,i)=>editorialItem(PREFIX+iso(Math.floor(now/DAY)+1+i)));
}
// Build the exact same packet at admission, including after a release. The
// queue timestamp anchors eligibility even if a lease crosses midnight.
const quote=s=>"'"+s.replaceAll("'","''")+"'";
const date='substr(j.task_id,'+(PREFIX.length+1)+')';
const day="CAST(strftime('%s',"+date+") AS INTEGER)/86400";
const pick=items=>"json_extract("+quote(JSON.stringify(items))+",'$['||((" +day+")%"+items.length+")||']')";
const sqlPrompt=template.split(/(TOPIC|CONTEXT|STYLE)/).map(s=>s==='TOPIC'?pick(topics):s==='CONTEXT'?pick(contexts):s==='STYLE'?pick(design):quote(s)).join('||');
export const editorialAdmissionSql=`(j.task_id='${PREFIX}'||date(${day}*86400,'unixepoch')
 AND ${day} BETWEEN CAST(j.created_at/86400000 AS INTEGER)+1 AND CAST(j.created_at/86400000 AS INTEGER)+${editorialHorizon}
 AND j.id='${JOB}'||replace(${date},'-','')
 AND j.title=${date}||' | '||${pick(topics)}||' for a '||${pick(contexts)}
 AND j.prompt=${sqlPrompt})`;
