// The only browser entry to the hosted console is an existing HUD owner session.
// The deployment pin is a SHA-256 verifier of a random registration secret.
// It confers no authority on repository readers and is never used as a bearer.
const verifier = '7b2dee337861257ea24d8f27b9ffa4f9a37adbbe1332114989f53f8cc2ca272b';
const trusted = s => typeof s==='string' && /^https:\/\/[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.up\.railway\.app$/.test(s);
const hex = bytes => Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const hash = async s=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))));
const key = ()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const headers = {'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
 'X-Content-Type-Options':'nosniff','Cross-Origin-Opener-Policy':'same-origin'};
const deny=(status=403)=>new Response(null,{status,headers});
function screen(status,body,action="'self'"){
 return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<title>ROVOR · OmniRoute</title><style>body{background:#040c19;color:#f2f7ff;font:17px/1.5 system-ui;margin:0;padding:7vh 6vw}main{max-width:510px;margin:auto}small,a{color:#75e1fa}h1{font-size:36px;letter-spacing:-1px}p{color:#b4c9df}a,button{display:inline-block;padding:13px 0}button{background:#79e7ff;color:#00192a;border:0;border-radius:12px;font:bold 17px system-ui;padding:15px 22px;width:100%;cursor:pointer}</style>'+
  '<main><small>ROVOR DIGITAL &nbsp; / &nbsp; OWNER</small><h1>OmniRoute</h1>'+body+'<p><a href="/">Return to the HUD</a></p></main></html>',
  {status,headers:{...headers,'Content-Type':'text/html; charset=utf-8',
   'Content-Security-Policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'; style-src 'unsafe-inline'; form-action "+action}});
}
const entry='/api/hud/owner/omniroute';
export async function launch(request,db,owner,now){
 const url=new URL(request.url);
 if(url.search||!['GET','POST'].includes(request.method))return deny(400);
 if(!owner)return screen(403,'<p>Sign in as the HUD owner to manage this gateway.</p><a href="/login?next=%2Fapi%2Fhud%2Fowner%2Fomniroute">Owner sign-in</a>');
 if(request.method==='POST'&&request.headers.get('Origin')!==url.origin)return deny();
 const row=await db.prepare('SELECT origin,registered_at FROM hud_omni_console WHERE id=1').first();
 if(!trusted(row?.origin))return screen(503,'<p>The private gateway has not connected yet. No model request was sent.</p>');
 if(request.method==='GET')return screen(200,'<p>Open the hosted dashboard to manage providers and models. Your Mac can stay off.</p>'+
   '<p>This opens a 15-minute owner session. The workforce stays under the HUD’s separate STOP control.</p>'+
   '<form method="post" action="'+entry+'"><button>Open hosted OmniRoute</button></form>');
 const ticket=key(),handle=await hash(ticket);
 await db.prepare('DELETE FROM hud_omni_tickets WHERE expires_at<=?').bind(now).run();
 await db.prepare('INSERT INTO hud_omni_tickets(digest,origin,expires_at) VALUES(?,?,?)').bind(handle,row.origin,now+90000).run();
 const nonce=key();
 const page=screen(200,'<form id="launch" method="post" action="'+row.origin+'/enter"><input type="hidden" name="ticket" value="'+ticket+'"><button>Continue to OmniRoute</button></form>'+
  '<script nonce="'+nonce+'">document.getElementById("launch").submit()</script>',row.origin);
 page.headers.set('Content-Security-Policy',page.headers.get('Content-Security-Policy')+"; script-src 'nonce-"+nonce+"'");
 // The destination checks Origin and redeems the random ticket over a separate channel.
 page.headers.set('Referrer-Policy','origin');
 return page;
}
export async function channel(request,db,now,read){
 if(request.method!=='POST'||request.headers.has('Origin')||new URL(request.url).search)return deny();
 const bearer=/^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('Authorization')||'');
 if(!bearer||await hash(bearer[1])!==verifier)return deny(401);
 let data;try{data=await read(request);}catch{return deny(400);}
 if(!trusted(data?.origin))return deny(400);
 if(data.action==='register'&&data.healthy===true){
  // Never replace an existing destination on a second registration.
  const result=await db.prepare('INSERT INTO hud_omni_console(id,origin,registered_at) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET registered_at=excluded.registered_at WHERE origin=excluded.origin').bind(data.origin,now).run();
  if(result.meta.changes!==1)return deny(409);
  if(data.summary){
   const cleaned=importSummary(data.summary,now);
   if(!cleaned)return deny(422);
   await db.prepare('INSERT INTO hud_omni_import(id,observed_at,report) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET observed_at=excluded.observed_at,report=excluded.report WHERE excluded.observed_at>observed_at')
    .bind(cleaned.at,JSON.stringify(cleaned)).run();
  }
  return deny(204);
 }
 if(data.action==='hosted'){
  const clean=hostedReport(data.data,now);
  if(!clean||clean.at<now-180000)return deny(422);
  const r=await db.prepare('SELECT origin FROM hud_omni_console WHERE id=1').first();
  if(r?.origin!==data.origin)return deny();
  await db.prepare('INSERT INTO hud_omni_hosted(id,observed_at,report) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET observed_at=excluded.observed_at,report=excluded.report WHERE excluded.observed_at>observed_at')
   .bind(clean.at,JSON.stringify(clean)).run();
  return deny(204);
 }
 if(!['redeem','read-ticket'].includes(data.action)||typeof data.ticket!=='string'||!/^[a-f0-9]{64}$/.test(data.ticket))return deny(400);
 const result=await db.prepare('DELETE FROM hud_omni_tickets WHERE digest=? AND origin=? AND expires_at>? AND origin=(SELECT origin FROM hud_omni_console WHERE id=1)').bind(await hash((data.action==='read-ticket'?'usage:':'')+data.ticket),data.origin,now).run();
 return deny(result.meta.changes===1?204:403);
}

const names={openrouter:'OpenRouter',groq:'Groq',gemini:'Gemini',nvidia:'NVIDIA','cloudflare-ai':'Cloudflare AI',
 mistral:'Mistral',cohere:'Cohere',sambanova:'SambaNova',huggingface:'Hugging Face'};
const count=n=>Number.isSafeInteger(n)&&n>=0;
export function importSummary(doc,now){
 if(!count(doc?.at)||doc.at>now+60000||doc.at<1e12||!Array.isArray(doc.rows)||doc.rows.length!==9)return null;
 const rows=[];
 for(const r of doc.rows){
  if(typeof r?.provider!=='string'||!Object.hasOwn(names,r.provider)||rows.some(t=>t.provider===r.provider))return null;
  const {provider,calls,ok,ti,too,daily,completed,dt}=r;
  if(![calls,ok,ti,too,daily,completed,dt].every(count)||ok>calls||daily>calls||completed>daily||
     completed>ok||daily-completed>calls-ok||dt>ti+too)return null;
  rows.push({provider,calls,ok,ti,too,daily,completed,dt});
 }
 let meter=null;
 if(doc.meter){
  const {used,limit,remaining,observed_at}=doc.meter;
  if(![used,limit,remaining,observed_at].every(count)||used+remaining!==limit||!limit||
   observed_at>now+60000||observed_at<1e12)return null;
  meter={used,limit,remaining,observed_at};
 }
 return {at:doc.at,rows,meter};
}
const fmt=x=>count(x)?x.toLocaleString('en-US'):'—';
const stamp=x=>new Date(x).toLocaleString('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' CT';
function day(p){
 if(!Array.isArray(p?.models))return null;
 const rows=p.models.filter(x=>x.model_id!=='connection-test');
 const sum=field=>rows.every(m=>count(m[field+'_pacific_day']))?rows.reduce((n,m)=>n+m[field+'_pacific_day'],0):null;
 const calls=sum('attempts'),ok=sum('successes'),failed=sum('failures'),ti=sum('input_tokens_recorded'),to=sum('output_tokens_recorded');
 if(![calls,ok,failed].every(count)||calls!==ok+failed||p.models.reduce((n,m)=>n+m.attempts_pacific_day,0)!==p.attempts_pacific_day)return null;
 return {calls,ok,tokens:count(ti)&&count(to)&&rows.every(m=>m.input_tokens_coverage_pacific_day==='complete'&&m.output_tokens_coverage_pacific_day==='complete')?ti+to:null,
 checks:p.attempts_pacific_day-calls};
}

// A read ticket can only refresh aggregates. It never grants console access.
export async function requestCounts(request,db,owner,now,send=fetch){
 const url=new URL(request.url);
 if(!owner||request.method!=='POST'||request.headers.get('origin')!==url.origin||url.search)return deny();
 const row=await db.prepare('SELECT origin FROM hud_omni_console WHERE id=1').first();
 if(!trusted(row?.origin))return screen(503,'<p>The gateway is unavailable.</p><a href="/usage">Saved usage</a>');
 const ticket=key();
 await db.prepare('DELETE FROM hud_omni_tickets WHERE expires_at<=?').bind(now).run();
 await db.prepare('INSERT INTO hud_omni_tickets(digest,origin,expires_at) VALUES(?,?,?)').bind(await hash('usage:'+ticket),row.origin,now+90000).run();
 try{
  const r=await send(row.origin+'/usage-refresh',{method:'POST',headers:{'Content-Type':'text/plain'},
    redirect:'error',body:ticket,signal:AbortSignal.timeout(55000)});
  await r.body?.cancel();
  if(r.status===204)return Response.redirect(url.origin+'/usage?view=cloud',303);
 }catch{}
 return screen(503,'<p>The cloud reading could not refresh. Your saved totals are intact.</p><a href="/usage?view=cloud">Last cloud reading</a>');
}
const buckets={groq:{requests_per_day:'requests per day',tokens_per_minute:'tokens per minute'},
 'cloudflare-ai':{neurons:'daily neurons · estimated'},mistral:{'API Budget':'API budget'}};
export function hostedReport(data,now){
 if(!count(data?.at)||data.at>now+60000||data.at<1e12||!Array.isArray(data.rows)||!data.rows.length||data.rows.length>9)return null;
 const rows=[];
 for(const r of data.rows){
  if(typeof r?.provider!=='string'||!Object.hasOwn(names,r.provider)||rows.some(x=>x.provider===r.provider))return null;
  const {provider,calls,ok,tokens}=r;
  if(![calls,ok,tokens].every(count)||ok>calls||!Array.isArray(r.limits)||r.limits.length>2)return null;
  const limits=[];
  for(const q of r.limits){
   if(typeof q?.key!=='string'||!Object.hasOwn(buckets[provider]||{},q.key)||limits.some(t=>t.key===q.key))return null;
   const {key,total,left,used,reset,currency}=q;
   if(![total,left,used].every(n=>Number.isFinite(n)&&n>=0&&n<1e15)||!total||left>total||
     (reset!==null&&(!count(reset)||reset>8640000000000000))||
     (key==='API Budget'?typeof currency!=='string'||!/^[A-Z]{3}$/.test(currency):currency!==null))return null;
   limits.push({key,total,left,used,reset,currency});
  }
  rows.push({provider,calls,ok,tokens,limits});
 }
 return {at:data.at,rows};
}
// Same sanitized D1 aggregate used by the authenticated Cloud usage page.
 // No gateway wake, credentials, connection IDs, model requests, or mutation.
export async function hostedUsageSnapshot(db,now){
 const record=await db.prepare('SELECT report FROM hud_omni_hosted WHERE id=1').first();
 let hosted=null;
 try{if(record)hosted=hostedReport(JSON.parse(record.report),now);}catch{}
 return {source:'hosted_omniroute_saved_usage',window:'retained_current_connections',
  connection_checks_excluded:true,observed_at:hosted?.at??null,
  providers:hosted?.rows??[]};
}
function allowance(row){
 return (row.limits||[]).map(q=>'<div class="allowance">'+buckets[row.id][q.key]+
   ' · '+q.used+' used · '+q.left+' of '+q.total+' left '+(q.currency||'')+
   '<meter min="0" max="'+q.total+'" value="'+q.left+'"></meter>'+
   (q.reset?'Reset '+stamp(q.reset):'Reset unavailable')+'</div>').join('');
}

export async function usageScreen(db,report,now,view){
 const row=await db.prepare('SELECT report FROM hud_omni_import WHERE id=1').first();
 const saved=row?importSummary(JSON.parse(row.report),now):null;
 const u=report?.snapshot?.request_usage,seen=Date.parse(u?.observed_at);
 const current=u?.source==='omniroute_durable_call_logs'&&Number.isFinite(seen)&&seen<=now+5000&&u.providers?.length===9;
 const fresh=current&&report.connection==='fresh'&&u.freshness==='fresh'&&now-seen<=900000&&now<Date.parse(u.pacific_day_reset);
 const cloud=view==='cloud';
 const snapshot=cloud?await hostedUsageSnapshot(db,now):null;
 const hosted=snapshot?.observed_at?{at:snapshot.observed_at,rows:snapshot.providers}:null;
 const archive=view==='history'||view==='24h';
 const mode=cloud?'cloud':archive?view:'day';
 const title=cloud?'Hosted OmniRoute':mode==='history'?'Saved connection history':mode==='24h'?'Saved 24-hour window':fresh?'Today · Pacific time':'Last recorded Pacific day';
 const note=cloud?(hosted?hosted.rows.length+' of 9 connections · Last read '+stamp(hosted.at):'No reading yet. Sign in as owner to refresh.'):archive?(saved?'Snapshot ending '+stamp(saved.at):'Snapshot not yet received'):
    current?'As of '+stamp(seen)+(u.coverage==='partial'?' · Partial log':''):'Waiting for the first usage report';
 const rows=Object.keys(names).map(id=>{
  const r=saved?.rows.find(x=>x.provider===id);
  const d=current?day(u.providers.find(x=>x.provider===(id==='cloudflare-ai'?'cloudflare':id))):null;
  const v=cloud?hosted?.rows.find(x=>x.provider===id):!archive?d:!r?null:mode==='history'?{calls:r.calls,ok:r.ok,tokens:r.ti+r.to}:{calls:r.daily,ok:r.completed,tokens:r.dt};
  return {id,...v};
 }).sort((a,b)=>(b.calls||0)-(a.calls||0));
 const total=k=>rows.every(r=>count(r[k]))?rows.reduce((n,r)=>n+r[k],0):null;
 const meter=cloud?null:saved?.meter;
 const cards=rows.map(r=>(cloud?'<article id="provider-'+r.id+'">':'<article>')+'<b>'+names[r.id]+'</b><strong>'+fmt(r.calls)+' calls</strong><div>'+fmt(r.ok)+' succeeded · '+fmt(r.calls-r.ok)+(cloud?' other':' failed')+'</div><div>'+fmt(r.tokens)+' tokens</div>'+allowance(r)+'</article>').join('');
 const tabs=[['day','Daily log'],['cloud','Cloud'],['24h','Saved 24h'],['history','History']].map(([key,label])=>'<a href="/usage?view='+key+'"'+(key===mode?' aria-current="page"':'')+'>'+label+'</a>').join('');
 const balance=meter?'<aside><small>OPENROUTER · ACCOUNT READING</small><h2>'+fmt(meter.remaining)+' of '+fmt(meter.limit)+' left</h2><meter min="0" max="'+meter.limit+'" value="'+meter.remaining+'"></meter><p>'+fmt(meter.used)+' used · '+stamp(meter.observed_at)+' · Saved daily balance. Reset time unavailable.</p></aside>':'';
 const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>API usage · ROVOR</title>'+
 '<style>*{box-sizing:border-box}body{margin:auto;max-width:960px;padding:22px 16px 50px;background:#040b16;color:#edf6ff;font:16px/1.45 system-ui}nav,header,article{display:flex;gap:8px;align-items:center;flex-wrap:wrap}header,article{justify-content:space-between}nav a,header a{display:inline-block;color:#91e6ff;padding:12px 10px;border-radius:12px;text-decoration:none;font-weight:650;font-size:14px}header{border-bottom:1px solid #23354c}article,aside{padding:15px;border-radius:16px;background:#0d1c30;border:1px solid #233950}article div{font-size:14px;color:#b6cbe1}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:10px}article{display:grid;grid-template-columns:auto auto}article>*:nth-child(even){text-align:right}a[aria-current],aside{background:#10304a}aside{margin:16px 0}small,strong{color:#7be6ff}p{color:#adc3de;font-size:14px;margin:6px 0 16px}h2{margin:5px 0}h1{margin:22px 0 6px;letter-spacing:-1px}meter{width:100%;height:12px}aside p{margin:5px 0}.allowance{grid-column:1/-1;color:#91e6ff;text-align:left}button{background:#72e4ff;color:#04121b;border:0;font:650 16px system-ui;border-radius:14px;padding:13px 20px;margin-bottom:12px}</style>'+
 '<header><a href="/">‹ HUD</a><a href="/workforce-review.html">Review jobs</a><a href="'+entry+'">OmniRoute ↗</a></header>'+
 '<main><h1>API usage</h1><nav>'+tabs+'</nav><h2>'+title+'</h2><p>'+note+'</p><h2>'+fmt(total('calls'))+' model calls · '+fmt(total('tokens'))+' tokens</h2>'+
 (cloud?'<form action="/api/hud/owner/omniroute-usage" method="post"><button>Refresh cloud usage</button></form><p>Owner only · Reads the retained cloud log and available provider limits. Allow up to a minute if the gateway is asleep. No prompts are sent.</p>':'')+
 '<p>'+(cloud?'Cloud only. Totals cover retained API calls on the current connections. A success is an HTTP 2xx response. This view excludes the earlier Mac history.':(!archive&&count(total('checks'))?fmt(total('checks'))+' connection checks excluded. ':'Connection checks excluded. ')+
 (archive?'One active connection per provider at capture. History includes only matching connection IDs.':'OmniRoute calls grouped by provider. Reload to refresh.'))+'</p>'+
 '<section>'+cards+'</section>'+balance+'<p>Calls include failed attempts. Tokens are recorded input and output. A dash means unavailable. Balances are dated readings. Missing balances are unknown. Provider reset windows can differ from this log.</p></main></html>';
 return new Response(html,{headers:{...headers,'Content-Type':'text/html; charset=utf-8',
 'Content-Security-Policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'; style-src 'unsafe-inline'; form-action 'self'"}});
}
