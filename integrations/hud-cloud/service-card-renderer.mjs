// Exact public service-catalog artwork. Model supplies short copy and palette,
// trusted code creates editable geometry that the existing sandbox can validate.
// The recovery uses approved service names only, not fabricated customer claims.
const prefix='Walter: create a distinct SVG companion for the reviewed ROVOR service catalog covering Branding, Advertising & local presence, Customer experience, and Complete digital renovation. ';
const cards=[
 ['agency-intro','Draw a distinct editable square marketing card','Your digital presence, connected.','DIGITAL SERVICES',14],
 ['branding-service','Make a square editorial service card for ROVOR Digital branding','One consistent visual identity.','BRANDING',12],
 ['local-campaign','Make a square service card illustrating the connection','From local visibility to inquiry.','ADVERTISING & LOCAL PRESENCE',14],
 ['experience-flow','Design a distinct square service card illustrating a clearer','Make every next step clear.','CUSTOMER EXPERIENCE',14],
 ['renovation-service','Design a square editorial service card contrasting','A clearer digital experience.','COMPLETE DIGITAL RENOVATION',14]
];
const palette={blue:['#0e1725','#18293e','#7bd7ff','#edf5fc'],clay:['#241d1b','#43322a','#ffb684','#fff1e7'],moss:['#131f1b','#294439','#badf9b','#f2f7df'],violet:['#171729','#3a3154','#d2b7ff','#f2efff']};
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export const serviceCardSpec=brief=>typeof brief==='string'&&brief.startsWith(prefix)?cards.find(c=>brief.slice(prefix.length).startsWith(c[1]))||null:null;
const cardFor=key=>cards.find(c=>c[0]===key);
const labelSets={
 'agency-intro':[['BRANDING',375,576],['ADVERTISING',705,576],['EXPERIENCE',375,836],['RENOVATION',705,836]],
 'branding-service':[['PRINT',325,850],['DIGITAL',755,850]],
 'local-campaign':[['AD',240,790],['PAGE',540,790],['INQUIRY',840,790]],
 'experience-flow':[['INQUIRY',220,775],['DETAILS',540,775],['BOOKING',860,775]],
 'renovation-service':[['BEFORE',325,850],['AFTER',755,850]]
};
const headerFor=(spec,version)=>version===2&&spec[0]==='local-campaign'?'LOCAL ADVERTISING':spec[3];
const headlineWordLimit=spec=>Math.min(7,spec[4]-words(headerFor(spec,2))-2-labelSets[spec[0]].length-1);

export const serviceCardTask=task=>typeof task==='string'?cards.find(c=>task==='service-catalog-business-'+c[0]+'-card-v1')||null:null;
const words=s=>s.trim().split(/\s+/).length;
const safeHeadline=s=>typeof s==='string'&&s.trim()===s&&s.length>=9&&s.length<=48&&!/[<>\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/.test(s)&&!/https?:|@|password|credential|guarantee|\d+%|\$|free trial/i.test(s);
const lines=s=>{const out=[];let line='';for(const word of s.split(/\s+/)){if(word.length>19)return null;if((line+' '+word).trim().length>22){out.push(line);line=word;}else line=(line+' '+word).trim();}if(line)out.push(line);return out.length<=2?out:null;};
export const serviceCardInstruction=spec=>'Return ONLY JSON ["headline","palette"]. Headline is a truthful, concise, original advertising thought for '+spec[3]+', 3–'+headlineWordLimit(spec)+' words, 9–48 characters, preferably under 35. Do not claim results, customers, rates or guarantees. Palette is exactly one of blue, clay, moss, violet. No code, SVG markup, logo or external links. The trusted studio renderer supplies the distinct geometry, layout and signature area.';
export function renderServiceCard(raw,key,version=2){
 const spec=cardFor(key);if(!spec||typeof raw!=='string'||raw.length>400)return null;
 const v=raw.trim(),f=/^\x60{3}(?:json)?\s*\n([\s\S]+?)\n\x60{3}$/i.exec(v);let data;
 try{data=JSON.parse(f?f[1]:v);}catch{return null;}
 if(!Array.isArray(data)||data.length!==2||!safeHeadline(data[0])||!Object.hasOwn(palette,data[1])||words(data[0])<3||(version===1?words(data[0])+words(spec[3])+2>spec[4]:words(data[0])>headlineWordLimit(spec)))return null;
 const l=lines(data[0]);if(!l)return null;
 const [bg,panel,accent,white]=palette[data[1]],r=(x,y,w,h,fill,radius=0,extra='')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+radius+'" fill="'+fill+'"'+extra+'/>',
  circle=(x,y,rad,fill,extra='')=>'<circle cx="'+x+'" cy="'+y+'" r="'+rad+'" fill="'+fill+'"'+extra+'/>',
  line=(x,y,X,Y,color,weight=5)=>'<line x1="'+x+'" y1="'+y+'" x2="'+X+'" y2="'+Y+'" stroke="'+color+'" stroke-width="'+weight+'" stroke-linecap="round"/>';
 const outline=' stroke="'+accent+'" stroke-width="3"',thin=' stroke="'+white+'" stroke-opacity=".18" stroke-width="2"';
 const tile=(x,y)=>r(x,y,260,220,panel,24,thin);
 let art='';
 if(key==='agency-intro'){
  art=tile(245,370)+tile(575,370)+tile(245,630)+tile(575,630)+
  '<polygon points="375,410 440,480 375,550 310,480" fill="'+accent+'"/>'+circle(705,480,67,'none',outline)+circle(705,480,31,accent)+
  r(308,680,134,120,accent,18)+r(335,704,80,72,bg,8)+line(620,785,788,695,accent,13)+circle(628,780,19,accent)+circle(788,695,19,accent);
 }else if(key==='branding-service'){
  art=r(145,420,360,390,panel,28,thin)+r(575,420,360,390,panel,28,thin)+r(180,455,290,120,accent,18)+
  '<polygon points="325,470 367,514 325,558 283,514" fill="'+bg+'"/>'+r(220,620,210,14,white,7)+r(220,650,150,10,accent,5)+r(615,455,280,260,bg,20)+
  '<polygon points="755,490 825,560 755,630 685,560" fill="'+accent+'"/>'+r(665,748,180,14,white,7)+line(505,615,575,615,accent,8);
 }else if(key==='local-campaign'){
  art=r(120,445,240,300,panel,28,thin)+r(420,445,240,300,panel,28,thin)+r(720,445,240,300,panel,28,thin)+
  '<polygon points="165,560 310,520 310,660 165,620" fill="'+accent+'"/>'+line(165,620,190,678,accent,10)+r(450,490,180,200,bg,16)+r(473,515,130,60,accent,8)+r(473,595,130,12,white,6)+r(473,622,90,10,accent,5)+
  r(755,520,170,126,accent,18)+'<path d="M785 645 L785 680 L820 645" fill="'+accent+'"/>'+line(790,561,880,561,bg,9)+line(790,590,850,590,bg,9)+line(360,595,420,595,accent,7)+line(660,595,720,595,accent,7);
 }else if(key==='experience-flow'){
  art=line(220,620,860,620,accent,8)+[220,540,860].map((x,i)=>circle(x,620,108,panel,outline)+circle(x,620,72,i===2?accent:bg,thin)).join('')+
  '<path d="M180 615 L210 645 L260 575 M500 615 L530 645 L580 575 M820 615 L850 645 L900 575" fill="none" stroke="'+white+'" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>';
 }else{
  art=r(145,420,360,390,panel,24,thin)+r(575,420,360,390,panel,24,thin)+r(172,448,306,334,bg,16)+r(602,448,306,334,bg,16)+
  r(193,470,124,88,accent,8)+r(345,494,99,34,white,6)+r(214,600,222,31,white,6)+r(188,655,103,98,accent,8)+r(342,690,98,48,white,6)+
  r(625,473,260,113,accent,10)+r(625,610,260,20,white,8)+r(625,652,200,12,white,6)+r(625,700,130,45,accent,20)+line(505,615,575,615,accent,8);
 }
 const text=(x,y,size,value,color=white,weight=700)=>'<text x="'+x+'" y="'+y+'" fill="'+color+'" font-family="Inter,Arial,sans-serif" font-size="'+size+'" font-weight="'+weight+'">'+esc(value)+'</text>';
 const labels=version===2?labelSets[key].map(([label,x,y])=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" fill="'+white+'" font-family="Inter,Arial,sans-serif" font-size="26" font-weight="700">'+esc(label)+'</text>').join(''):'';
 const mark=version===2?r(862,972,140,62,'none',12,thin)+'<text x="932" y="1012" text-anchor="middle" fill="'+accent+'" font-family="Inter,Arial,sans-serif" font-size="20" font-weight="700">MARK</text>':'';
 return '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">'+r(0,0,1080,1080,bg)+r(0,0,1080,12,accent)+text(78,91,30,headerFor(spec,version),accent)+l.map((v,i)=>text(78,177+i*82,68,v)).join('')+art+labels+line(78,948,1002,948,accent,2)+text(78,1017,25,'ROVOR DIGITAL',white)+mark+'</svg>';
}
export const renderServiceCardRecovery=task=>{const spec=serviceCardTask(task);return spec?renderServiceCard(JSON.stringify([spec[2],({'agency-intro':'blue','branding-service':'violet','local-campaign':'clay','experience-flow':'moss','renovation-service':'blue'})[spec[0]]]),spec[0],1):null;};
