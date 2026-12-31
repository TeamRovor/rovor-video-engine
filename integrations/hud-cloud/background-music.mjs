// Owner-requested, original sample-free music. No provider or external audio,
// no model execution, no added scheduler. Bounded stereo PCM on the existing VPS.
export const BACKGROUND_MUSIC_RECIPE='original-background-music-v1';
export const BACKGROUND_MUSIC_TITLE='Original background music';
export const BACKGROUND_MUSIC_STYLES=Object.freeze(['studio','ambient','cinematic','upbeat']);
export const BACKGROUND_MUSIC_SECONDS=Object.freeze([4,8,12]);
const RATE=24000,CHANNELS=2;
export const BACKGROUND_MUSIC_BYTES=Object.freeze(BACKGROUND_MUSIC_SECONDS.map(s=>44+RATE*s*CHANNELS*2));
const ID=/^[a-f0-9]{32}$/,SHA=/^[a-f0-9]{64}$/,COMMIT=/^[a-f0-9]{40}$/;
const ret=(status,body)=>({status,body}),fail=(status,error)=>ret(status,{error});
const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
const ascii=(b,i,s)=>{for(let j=0;j<s.length;j++)b[i+j]=s.charCodeAt(j);};
const b64=b=>{let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s);};
const ready=env=>env?.ROVOR_VPS_PACKET_CAPACITY===true&&env.DB&&COMMIT.test(env.ROVOR_HUD_RELEASE_SHA||'');
const requestOK=b=>b&&typeof b==='object'&&!Array.isArray(b)&&Object.keys(b).sort().join(',')==='client_id,seconds,style'&&ID.test(b.client_id||'')&&BACKGROUND_MUSIC_SECONDS.includes(b.seconds)&&BACKGROUND_MUSIC_STYLES.includes(b.style);
const stateRow=r=>({id:r.id,state:'complete',style:r.style,seconds:r.seconds,title:r.title,sha256:r.sha256,bytes:r.bytes,
 preview:'/api/hud/tools/original-audio-preview/'+r.id+'/'+r.sha256,download:'/api/hud/tools/original-audio-file/'+r.id+'/'+r.sha256});
const byId=(db,id)=>db.prepare('SELECT id,style,seconds,title,sha256,bytes FROM hud_background_music WHERE id=?').bind(id).first();
const gate='(SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1';
const TAU=2*Math.PI,note=n=>440*2**((n-69)/12);
const profiles={
 studio:{bpm:112,pad:.08,pluck:.13,bass:.12,kick:.075,hat:.026,minor:false},
 ambient:{bpm:76,pad:.13,pluck:.09,bass:.05,kick:0,hat:0,minor:false},
 cinematic:{bpm:88,pad:.13,pluck:.085,bass:.13,kick:.065,hat:.012,minor:true},
 upbeat:{bpm:132,pad:.06,pluck:.14,bass:.14,kick:.10,hat:.037,minor:false}
};
function rngFrom(id){
 let seed=(parseInt(id.slice(0,8),16)^parseInt(id.slice(8,16),16)^parseInt(id.slice(16,24),16)^parseInt(id.slice(24),16))>>>0;
 return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
const fade=(age,duration,attack,release)=>Math.max(0,Math.min(1,age/attack,(duration-age)/release));
const soft=x=>Math.tanh(x*1.12)*.83;
export function renderBackgroundMusic(id,style,seconds){
 if(!requestOK({client_id:id,style,seconds}))return null;
 const p=profiles[style],rand=rngFrom(id),root=47+Math.floor(rand()*9),scale=p.minor?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11];
 const degree=d=>root+scale[d%7]+12*Math.floor(d/7),beat=60/p.bpm,bar=4*beat,step=beat/2;
 // Distinct original chord voicings and seeded arpeggio pattern, never an
 // imported recording or a transcription of another work.
 const choices=p.minor?[[0,5,3,4],[0,3,6,4],[0,2,5,4]]:[[0,4,5,3],[0,2,3,4],[0,5,1,4]];
 const prog=choices[Math.floor(rand()*choices.length)],bars=Math.ceil(seconds/bar);
 const chords=Array.from({length:bars},(_,b)=>[0,2,4,6].map(d=>note(degree(prog[b%4]+d)+12*(d===6?1:0))));
 const basses=Array.from({length:bars},(_,b)=>note(degree(prog[b%4])-12));
 const pattern=Array.from({length:Math.ceil(seconds/step)},(_,i)=>{
  const chord=chords[Math.min(chords.length-1,Math.floor(i*step/bar))],which=Math.floor(rand()*chord.length);
  return {freq:chord[which]*2,pan:rand()*.64-.32,gain:.68+rand()*.32};
 });
 const frames=RATE*seconds,out=new Uint8Array(44+frames*4),v=new DataView(out.buffer);
 ascii(out,0,'RIFF');v.setUint32(4,out.length-8,true);ascii(out,8,'WAVE');ascii(out,12,'fmt ');
 v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,RATE,true);
 v.setUint32(28,RATE*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);ascii(out,36,'data');v.setUint32(40,frames*4,true);
 let noise=0;
 for(let i=0;i<frames;i++){
  const t=i/RATE,b=Math.min(chords.length-1,Math.floor(t/bar)),u=t-b*bar,chord=chords[b],e=fade(u,bar,.17,.20),overall=fade(t,seconds,.07,.24);
  let padL=0,padR=0;
  for(let j=0;j<chord.length;j++){
   const f=chord[j],pan=j%2?.24:-.24,voice=(Math.sin(TAU*f*t)+.14*Math.sin(TAU*f*2*t))/4;
   padL+=voice*(1-pan);padR+=voice*(1+pan);
  }
  const n=Math.min(pattern.length-1,Math.floor(t/step)),a=t-n*step,m=pattern[n],env=Math.min(a/.008,1)*Math.exp(-a/(style==='ambient'?.31:.14));
  const lead=(Math.sin(TAU*m.freq*a)+.21*Math.sin(TAU*2.003*m.freq*a)*Math.exp(-a/.075))*env*m.gain*p.pluck;
  const pulse=t%beat,bass=Math.sin(TAU*basses[b]*t)*fade(pulse,beat,.024,.12)*p.bass*.8;
  const kick=p.kick*Math.sin(TAU*(45*pulse+8*(1-Math.exp(-pulse*13))))*Math.exp(-pulse*18)*Math.min(pulse/.004,1);
  const raw=rand()*2-1,high=raw-noise;noise=raw*.45+noise*.55;
  const hat=p.hat*high*Math.exp(-a*38)*Math.min(a/.004,1),l=(padL*e*p.pad+lead*(1-m.pan)+bass+kick+hat*.73)*overall,r=(padR*e*p.pad+lead*(1+m.pan)+bass+kick+hat*.94)*overall;
  v.setInt16(44+i*4,Math.round(soft(l)*32767),true);v.setInt16(46+i*4,Math.round(soft(r)*32767),true);
 }
 return out;
}
export function validBackgroundMusic(bytes,seconds){
 if(!(bytes instanceof Uint8Array)||!BACKGROUND_MUSIC_SECONDS.includes(seconds)||bytes.length!==44+RATE*seconds*4)return false;
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),a=(i,n)=>String.fromCharCode(...bytes.subarray(i,i+n));
 return a(0,4)==='RIFF'&&v.getUint32(4,true)===bytes.length-8&&a(8,4)==='WAVE'&&a(12,4)==='fmt '&&v.getUint32(16,true)===16&&v.getUint16(20,true)===1&&v.getUint16(22,true)===2&&v.getUint32(24,true)===RATE&&v.getUint32(28,true)===RATE*4&&v.getUint16(32,true)===4&&v.getUint16(34,true)===16&&a(36,4)==='data'&&v.getUint32(40,true)===bytes.length-44;
}
export async function queueBackgroundMusic(env,b,now=Date.now()){
 if(!ready(env))return fail(404,'background_music_unavailable');
 if(!requestOK(b)||!Number.isSafeInteger(now)||now<=0)return fail(400,'invalid_background_music_request');
 const db=env.DB,old=await byId(db,b.client_id);
 if(old)return old.style===b.style&&old.seconds===b.seconds?ret(200,{job:stateRow(old),inference_used:false}):fail(409,'background_music_reference_conflict');
 if(!await db.prepare('SELECT 1 AS admitted WHERE '+gate).first())return fail(409,'workforce_stopped');
 // Render before the atomic insert, rechecking STOP at commit. A concurrent
 // retry produces the same bytes but may persist only one immutable receipt.
 const bytes=renderBackgroundMusic(b.client_id,b.style,b.seconds);
 if(!validBackgroundMusic(bytes,b.seconds))return fail(503,'background_music_render_unconfirmed');
 const sha=await digest(bytes);
 const saved=await db.prepare('INSERT OR IGNORE INTO hud_background_music(id,style,seconds,title,recipe_version,source_commit,content_b64,sha256,bytes,saved_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE '+gate)
  .bind(b.client_id,b.style,b.seconds,BACKGROUND_MUSIC_TITLE,BACKGROUND_MUSIC_RECIPE,env.ROVOR_HUD_RELEASE_SHA,b64(bytes),sha,bytes.length,now).run();
 const row=await byId(db,b.client_id);
 if(row&&row.style===b.style&&row.seconds===b.seconds&&row.sha256===sha&&row.bytes===bytes.length)return ret(saved.meta?.changes===1?201:200,{job:stateRow(row),inference_used:false});
 return fail(409,row?'background_music_reference_conflict':'workforce_stopped');
}
export async function readBackgroundMusic(env,id){
 if(!ready(env)||!ID.test(id||''))return fail(404,'background_music_unavailable');
 const row=await byId(env.DB,id);return row?ret(200,{job:stateRow(row),inference_used:false}):fail(404,'background_music_unavailable');
}
export async function backgroundMusicFile(db,id,sha,preview=false){
 try{
  if(!ID.test(id||'')||!SHA.test(sha||''))return null;
  const row=await db.prepare('SELECT style,seconds,recipe_version,source_commit,content_b64,bytes,sha256 FROM hud_background_music WHERE id=? AND sha256=?').bind(id,sha).first();
  if(!row||row.recipe_version!==BACKGROUND_MUSIC_RECIPE||!COMMIT.test(row.source_commit||'')||!BACKGROUND_MUSIC_STYLES.includes(row.style)||!BACKGROUND_MUSIC_SECONDS.includes(row.seconds)||!BACKGROUND_MUSIC_BYTES.includes(row.bytes)||typeof row.content_b64!=='string'||row.content_b64.length!==4*Math.ceil(row.bytes/3))return null;
  const bytes=Uint8Array.from(atob(row.content_b64),x=>x.charCodeAt(0));
  if(!validBackgroundMusic(bytes,row.seconds)||bytes.length!==row.bytes||await digest(bytes)!==sha)return null;
  return new Response(bytes,{headers:{'Content-Type':'audio/wav','Content-Length':String(bytes.length),'Content-Disposition':(preview?'inline':'attachment')+'; filename="rovor-original-background-music.wav"','X-ROVOR-Artifact-SHA256':sha,'Cache-Control':'private, no-store','Vary':'Authorization, Cookie','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; media-src 'self'; script-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'",'Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive'}});
 }catch{return null;}
}
