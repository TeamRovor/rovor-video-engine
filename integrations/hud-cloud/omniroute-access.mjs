// The only browser entry to the hosted console is an existing HUD owner session.
// The deployment pin is a SHA-256 verifier of a random registration secret.
// It confers no authority on repository readers and is never used as a bearer.
const verifier = '7b2dee337861257ea24d8f27b9ffa4f9a37adbbe1332114989f53f8cc2ca272b';
const trusted = s => s==='https://omni.rovordigital.com' || typeof s==='string' && /^https:\/\/[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.up\.railway\.app$/.test(s);
const hex = bytes => Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const hash = async s=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))));
const key = ()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const headers = {'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
 'X-Content-Type-Options':'nosniff','Cross-Origin-Opener-Policy':'same-origin'};
const deny=(status=403)=>new Response(null,{status,headers});
function screen(status,body,action="'self'"){
 return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<title>ROVOR · OmniRoute</title><style>body{background:#040c19;color:#f2f7ff;font:17px/1.5 system-ui;margin:0;padding:7vh 6vw}main{max-width:510px;margin:auto}small,a{color:#75e1fa}h1{font-size:36px;letter-spacing:-1px}p{color:#b4c9df}a,button{display:inline-block;padding:13px 0}button{background:#79e7ff;color:#00192a;border:0;border-radius:12px;font:bold 17px system-ui;padding:15px 22px;width:100%;cursor:pointer}.model-detail,.model-note{grid-column:1/-1;text-align:left}.model-detail summary{cursor:pointer;padding:10px 0;color:#91e6ff;font-weight:650;min-height:44px}.model-table>div{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr) minmax(0,1fr);gap:8px;padding:8px 0;border-bottom:1px solid #31495c;overflow-wrap:anywhere}.model-head{color:#91e6ff}.model-catalog{max-height:300px;overflow:auto;overflow-wrap:anywhere}.model-catalog>div{padding:4px 0;text-align:left}.model-detail p{font-size:12px;color:#abc4d8}</style>'+
  '<main><small>ROVOR DIGITAL &nbsp; / &nbsp; OWNER</small><h1>OmniRoute</h1>'+body+'<p><a href="/">Return to the HUD</a></p></main></html>',
  {status,headers:{...headers,'Content-Type':'text/html; charset=utf-8',
   'Content-Security-Policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'; style-src 'unsafe-inline'; form-action "+action}});
}
const entry='/api/hud/owner/omniroute';
export async function launch(request,db,owner,now){
 const url=new URL(request.url);
 if(url.search||!['GET','POST'].includes(request.method))return deny(400);
 if(!owner)return screen(403,'<p>Manage your providers and choose models directly in the HUD. Gateway credentials remain protected.</p><a href="/#workspace=network">Open provider controls</a>');
 if(request.method==='POST'&&request.headers.get('Origin')!==url.origin)return deny();
 const row=await db.prepare('SELECT origin,registered_at FROM hud_omni_console WHERE id=1').first();
 if(!trusted(row?.origin))return screen(503,'<p>The private gateway has not connected yet. No model request was sent.</p>');
 if(request.method==='GET'){
  const page=screen(200,'<p>Open the hosted dashboard to manage providers and models. Your Mac can stay off.</p>'+
   '<p>This opens a 15-minute owner session. The workforce stays under the HUD’s separate STOP control.</p>'+
   '<form method="post" action="'+entry+'"><button>Manage provider connections</button></form>');
  // The Fetch standard serializes Origin as null on a navigation POST under
  // no-referrer. Share only the HUD origin (no path, cookie or ticket) so the
  // same-origin POST can satisfy the existing exact Origin/owner-session gate.
  page.headers.set('Referrer-Policy','origin');
  return page;
 }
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
// The companion process uses the existing scoped gateway credential, never
// the broad HUD writer token. Restrict it to the registered private gateway.
export async function authenticateConsoleWorker(request,db){
 if(request.method!=='POST'||request.headers.has('Origin')||new URL(request.url).search)return false;
 const bearer=/^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('Authorization')||'');
 const origin=request.headers.get('X-ROVOR-Console-Origin');
 if(!bearer||await hash(bearer[1])!==verifier||!trusted(origin))return false;
 return (await db.prepare('SELECT origin FROM hud_omni_console WHERE id=1').first())?.origin===origin;
}
// Bounded process-local evidence distinguishes a callback that entered the
// authenticated receiver from one that timed out before delivery. It is not
// an account reading or an additional scheduler, and contains no payload.
const aggregateIngress=new WeakMap();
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
  const record=state=>{if(data.origin==='https://omni.rovordigital.com'&&(aggregateIngress.get(db)?.observed_at??0)<=now)aggregateIngress.set(db,{observed_at:now,state});};
  record('received');
  try{
   const clean=hostedReport(data.data,now);
   if(!clean||clean.at<now-180000){record('rejected');return deny(422);}
   const r=await db.prepare('SELECT origin FROM hud_omni_console WHERE id=1').first();
   if(r?.origin!==data.origin){record('rejected');return deny();}
   const result=await db.prepare('INSERT INTO hud_omni_hosted(id,observed_at,report) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET observed_at=excluded.observed_at,report=excluded.report WHERE excluded.observed_at>observed_at')
    .bind(clean.at,JSON.stringify(clean)).run();
   record(result.meta?.changes===1?'stored':'retained');return deny(204);
  }catch(e){record('unconfirmed');throw e;}
 }
 if(data.action==='hosted-models'){
  const registered=await db.prepare('SELECT origin FROM hud_omni_console WHERE id=1').first();
  if(registered?.origin!==data.origin)return deny();
  const current=await db.prepare('SELECT report FROM hud_omni_hosted WHERE id=1').first();
  let hosted=null;try{hosted=current?hostedReport(JSON.parse(current.report),now):null;}catch{}
  const provider=hosted?.rows.find(r=>r.provider===data.data?.provider);
  const detail=provider&&hosted.at===data.data?.at?modelDetail(data.data,provider,hosted.at):null;
  if(!detail||detail.at<now-180000)return deny(422);
  await db.prepare('INSERT INTO hud_omni_models(provider,observed_at,report) VALUES(?,?,?) ON CONFLICT(provider) DO UPDATE SET observed_at=excluded.observed_at,report=excluded.report WHERE excluded.observed_at>observed_at')
   .bind(detail.provider,detail.at,JSON.stringify(detail)).run();
  return deny(204);
 }
 if(data.action==='hosted-catalog-part'){
  const registered=await db.prepare('SELECT origin FROM hud_omni_console WHERE id=1').first();
  if(registered?.origin!==data.origin)return deny();
  const current=await db.prepare('SELECT report FROM hud_omni_hosted WHERE id=1').first();
  let hosted=null;try{hosted=current?hostedReport(JSON.parse(current.report),now):null;}catch{}
  const part=catalogPart(data.data,hosted?.at);
  if(!part||part.at<now-180000||!hosted?.rows.some(r=>r.provider===part.provider))return deny(422);
  const stored=await db.prepare('SELECT observed_at FROM hud_omni_models WHERE provider=?').bind(part.provider).first();
  if(stored?.observed_at!==part.at)return deny(422);
  await db.prepare('INSERT INTO hud_omni_model_catalog_parts(provider,part,observed_at,report) VALUES(?,?,?,?) ON CONFLICT(provider,part) DO UPDATE SET observed_at=excluded.observed_at,report=excluded.report WHERE excluded.observed_at>observed_at')
   .bind(part.provider,part.index,part.at,JSON.stringify(part)).run();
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
// Both the owner button and the pre-existing cloud scheduler use this same
// pinned destination, one-use read-only ticket and validated D1 ingestion.
const USAGE_DOOR_FAILURES=new Set(['native_configuration','native_health','native_login','provider_read','aggregate_publish']);
async function refreshCounts(db,origin,now,send){
 const ticket=key();
 await db.prepare('DELETE FROM hud_omni_tickets WHERE expires_at<=?').bind(now).run();
 await db.prepare('INSERT INTO hud_omni_tickets(digest,origin,expires_at) VALUES(?,?,?)').bind(await hash('usage:'+ticket),origin,now+90000).run();
 try{
  // Workers supports manual redirect mode. 'error' can throw before any
  // request is sent. Manual mode + an exact 204 check prevents a ticket
  // from following an untrusted Location or accepting a redirect as success.
  const r=await send(origin+'/usage-refresh',{method:'POST',headers:{'Content-Type':'text/plain'},
    redirect:'manual',body:ticket,signal:AbortSignal.timeout(55000)});
  await r.body?.cancel().catch(()=>{});
  const stage=r.headers.get('X-ROVOR-Usage-Stage');
  return {accepted:r.status===204,http_status:Number.isSafeInteger(r.status)&&r.status>=100&&r.status<=599?r.status:null,stage:r.status===204?'gateway_acknowledged':
    USAGE_DOOR_FAILURES.has(stage)?stage:r.status===403?'gateway_denied':r.status===503?'gateway_unavailable':'gateway_unexpected_status'};
 }catch{}
 return {accepted:false,http_status:null,stage:'transport_unconfirmed'};
}
// A gateway may persist its authenticated aggregate before a later detail
// read or HTTP acknowledgement fails. Verify the actual stored report rather
// than replaying a ticket or treating a stale timestamp as a refresh.
function verifiedUsageRead(record,now,before,accepted){
 const at=record?.observed_at;
 if(!Number.isSafeInteger(at)||at<now-60000||at>now+60000||
    Number.isSafeInteger(before)&&at<before)return false;
 let report;try{report=hostedReport(JSON.parse(record.report),now);}catch{return false;}
 return report?.at===at&&(accepted===true||at>=now&&(!Number.isSafeInteger(before)||at>before));
}
export async function requestCounts(request,db,owner,now,send=fetch){
 const url=new URL(request.url);
 if(!owner||request.method!=='POST'||request.headers.get('origin')!==url.origin||url.search)return deny();
 const wantsJson=request.headers.get('Accept')==='application/json';
 const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
 const row=await db.prepare('SELECT origin FROM hud_omni_console WHERE id=1').first();
 if(!trusted(row?.origin))return wantsJson?reply(503,{error:'hosted_reading_unavailable'}):screen(503,'<p>The gateway is unavailable.</p><a href="/usage">Saved usage</a>');
 const before=(await db.prepare('SELECT observed_at FROM hud_omni_hosted WHERE id=1').first())?.observed_at;
 const outcome=await refreshCounts(db,row.origin,now,send);
 const current=await db.prepare('SELECT observed_at,report FROM hud_omni_hosted WHERE id=1').first();
 if(verifiedUsageRead(current,now,before,outcome.accepted)){
  if(!wantsJson)return Response.redirect(url.origin+'/usage?view=cloud',303);
  const after=current.observed_at;
  return reply(200,{source:'hosted_omniroute_owner_refresh',state:Number.isSafeInteger(before)&&before===after?'reused':'refreshed',observed_at:after,model_call_started:false});
 }
 return wantsJson?reply(503,{error:'hosted_reading_unconfirmed'}):screen(503,'<p>The cloud reading could not refresh. Your saved totals are intact.</p><a href="/usage?view=cloud">Last cloud reading</a>');
}
const USAGE_ACTIVE_INTERVAL=10*60_000,USAGE_ACTIVE_FRESH=9*60_000,
 USAGE_IDLE_INTERVAL=30*60_000,USAGE_IDLE_FRESH=29*60_000,USAGE_BACKOFF=20*60_000;
// Actual completed hosted inference can accelerate legacy idle readings.
// The registered VPS maintains current allowances independent of inference;
// a browser heartbeat, failed job, or catalog alone cannot imply usage.
async function hasNewHostedUsage(db,now){
 const row=await db.prepare(`SELECT
  EXISTS(SELECT 1 FROM hud_hosted_workforce_usage
   WHERE recorded_at>COALESCE((SELECT observed_at FROM hud_omni_hosted WHERE id=1),0)
   AND recorded_at<=?) OR
  EXISTS(SELECT 1 FROM hud_hosted_chat_jobs
   WHERE state='complete' AND cost_usd=0 AND tokens_input>0 AND tokens_output>0
   AND provider IS NOT NULL AND actual_model IS NOT NULL AND output_sha256 IS NOT NULL AND request_id IS NOT NULL
   AND finished_at>COALESCE((SELECT observed_at FROM hud_omni_hosted WHERE id=1),0)
   AND finished_at<=?) AS pending_usage`).bind(now,now).first();
 return row?.pending_usage===1;
}
// No new timer or HTTP endpoint. A single atomic lease in the existing 5-min
// cron prevents duplicate refreshes; STOP and a healthy registered destination
// are checked before issuing a ticket. A failed/uncertain read backs off and
// never changes the saved observation timestamp. This sends no inference.
export async function scheduledHostedUsage(db,now,send=fetch){
 const row=await db.prepare('SELECT origin FROM hud_omni_console WHERE id=1').first();
 if(!trusted(row?.origin))return {state:'unregistered'};
 const newUsage=await hasNewHostedUsage(db,now);
 // The production VPS is already always-on. Keep its read-only account
 // snapshot inside the existing 15-minute allowance freshness boundary.
 // The established failure backoff, atomic lease and STOP remain unchanged.
 const currentReadingNeeded=newUsage||row.origin==='https://omni.rovordigital.com';
 const claim=await db.prepare(`INSERT INTO hud_omni_usage_refresh(id,attempted_at,next_attempt_at)
 SELECT 1,?,? WHERE EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
 AND EXISTS(SELECT 1 FROM hud_omni_console WHERE id=1 AND origin=?)
 AND NOT EXISTS(SELECT 1 FROM hud_omni_hosted WHERE id=1 AND observed_at>=?)
 ON CONFLICT(id) DO UPDATE SET attempted_at=excluded.attempted_at,next_attempt_at=excluded.next_attempt_at
 WHERE hud_omni_usage_refresh.next_attempt_at<=excluded.attempted_at
 OR (?=1 AND hud_omni_usage_refresh.next_attempt_at=hud_omni_usage_refresh.attempted_at+?
    AND hud_omni_usage_refresh.attempted_at<=excluded.attempted_at-?)`)
 .bind(now,now+USAGE_BACKOFF,row.origin,now-(currentReadingNeeded?USAGE_ACTIVE_FRESH:USAGE_IDLE_FRESH),
    Number(currentReadingNeeded),USAGE_IDLE_INTERVAL,USAGE_ACTIVE_INTERVAL).run();
 if(claim.meta?.changes!==1)return {state:'not_due'};
 const before=(await db.prepare('SELECT observed_at FROM hud_omni_hosted WHERE id=1').first())?.observed_at;
 const outcome=await refreshCounts(db,row.origin,now,send);
 const current=await db.prepare('SELECT observed_at,report FROM hud_omni_hosted WHERE id=1').first();
 const verified=verifiedUsageRead(current,now,before,outcome.accepted);
 // Record only this existing scheduled attempt, not a new request, raw
 // error, private account identity or a changed saved usage timestamp.
 try{await db.prepare(`INSERT INTO hud_omni_usage_refresh_observation(id,attempted_at,state,stage,http_status)
 SELECT 1,?,?,?,? WHERE EXISTS(SELECT 1 FROM hud_omni_usage_refresh WHERE id=1 AND attempted_at=?)
 ON CONFLICT(id) DO UPDATE SET attempted_at=excluded.attempted_at,state=excluded.state,stage=excluded.stage,http_status=excluded.http_status
 WHERE excluded.attempted_at>=hud_omni_usage_refresh_observation.attempted_at`)
 .bind(now,verified?'confirmed':'unconfirmed',verified?'reading_confirmed':outcome.accepted?'reading_not_confirmed':outcome.stage,outcome.http_status,now).run();}catch{} // A diagnostics outage cannot undo a confirmed account reading.
 // A verified success grants the idle lease. The registered VPS or a new
 // completed receipt may shorten it; the distinct failed-read lease cannot.
 if(verified)await db.prepare('UPDATE hud_omni_usage_refresh SET next_attempt_at=? WHERE id=1 AND attempted_at=?').bind(now+USAGE_IDLE_INTERVAL,now).run();
 return {state:verified?'refreshed':'unconfirmed'};
}
const buckets={groq:{requests_per_day:'requests per day',tokens_per_minute:'tokens per minute'},
 'cloudflare-ai':{neurons:'daily neurons · estimated'},mistral:{'API Budget':'API budget'}};
export function hostedReport(data,now){
 if(!count(data?.at)||data.at>now+60000||data.at<1e12||!Array.isArray(data.rows)||data.rows.length>9)return null;
 let inventory=null;
 if(Object.hasOwn(data,'inventory')){
  if(!Array.isArray(data.inventory)||data.inventory.length!==Object.keys(names).length)return null;
  const seen=new Set();inventory=[];
  for(const row of data.inventory){
   const {provider,connection_count,enabled_count}=row||{};
   if(!Object.hasOwn(names,provider)||seen.has(provider)||!count(connection_count)||connection_count>1000||
    (enabled_count!==null&&(!count(enabled_count)||enabled_count>connection_count))||(connection_count===0&&enabled_count!==0))return null;
   seen.add(provider);inventory.push({provider,connection_count,enabled_count});
  }
  if(inventory.reduce((n,r)=>n+r.connection_count,0)>1000)return null;
 }
 if(!data.rows.length&&!inventory)return null;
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
 return {at:data.at,rows,...(inventory?{inventory}:{})};
}
const exactModelId=v=>typeof v==='string'&&v!=='-'&&/^[A-Za-z0-9@._:/+~-]{1,180}$/.test(v);
export function modelDetail(data,parent,at){
 if(!parent||data?.provider!==parent.provider||data.at!==at||!Object.hasOwn(names,data.provider)||!count(at))return null;
 let usage=null,catalog=null;
 if(data.usage!==null){
  if(data.usage?.coverage!=='complete'||!Array.isArray(data.usage.models)||data.usage.models.length>250)return null;
  const models=[],seen=new Set();let calls=0,ok=0,tokens=0;
  for(const m of data.usage.models){
   if(!exactModelId(m?.id)||seen.has(m.id)||![m.calls,m.ok,m.input_tokens,m.output_tokens].every(count)||!m.calls||m.ok>m.calls)return null;
   seen.add(m.id);calls+=m.calls;ok+=m.ok;tokens+=m.input_tokens+m.output_tokens;
   if(![calls,ok,tokens].every(count))return null;
   models.push({id:m.id,calls:m.calls,ok:m.ok,input_tokens:m.input_tokens,output_tokens:m.output_tokens});
  }
  if(calls!==parent.calls||ok!==parent.ok||tokens!==parent.tokens)return null;
  usage={coverage:'complete',models};
 }
 if(data.catalog!==null){
  if(!count(data.catalog?.reported)||typeof data.catalog.complete!=='boolean'||!Array.isArray(data.catalog.models)||
     data.catalog.models.length>1600||data.catalog.reported<data.catalog.models.length||
     (data.catalog.complete&&data.catalog.reported!==data.catalog.models.length))return null;
  const models=[],seen=new Set();
  for(const m of data.catalog.models){
   if(!exactModelId(m?.id)||seen.has(m.id)||typeof m.free_tag!=='boolean')return null;
   seen.add(m.id);models.push({id:m.id,free_tag:m.free_tag});
  }
  catalog={reported:data.catalog.reported,complete:data.catalog.complete,models};
 }
 return {at,provider:parent.provider,usage,catalog};
}
export function catalogPart(data,at){
 if(!data||!count(at)||data.at!==at||!Object.hasOwn(names,data.provider)||
    !count(data.parts)||data.parts<1||data.parts>16||!count(data.index)||data.index>=data.parts||
    !count(data.reported)||typeof data.complete!=='boolean'||!Array.isArray(data.models)||
    !data.models.length||data.models.length>1600||data.reported<data.models.length)return null;
 const seen=new Set(),models=[];
 for(const m of data.models){
  if(!exactModelId(m?.id)||seen.has(m.id)||typeof m.free_tag!=='boolean')return null;
  seen.add(m.id);models.push({id:m.id,free_tag:m.free_tag});
 }
 return {at,provider:data.provider,index:data.index,parts:data.parts,reported:data.reported,complete:data.complete,models};
}
export function assembleCatalog(parts,at,provider,reported){
 if(!Array.isArray(parts)||!parts.length||parts.length>16)return null;
 const ordered=parts.map(p=>catalogPart(p,at)).sort((a,b)=>(a?.index??-1)-(b?.index??-1));
 const first=ordered[0];
 if(!first||first.reported!==reported||ordered.length!==first.parts||ordered.some((p,i)=>!p||p.provider!==provider||p.index!==i||p.parts!==first.parts||p.reported!==reported||p.complete!==first.complete))return null;
 const models=ordered.flatMap(p=>p.models);
 if(models.length>1600||models.length>reported||new Set(models.map(m=>m.id)).size!==models.length||
    (first.complete&&models.length!==reported))return null;
 return {reported,complete:first.complete,models};
}
// Same sanitized D1 aggregate used by the authenticated Cloud usage page.
 // No gateway wake, credentials, connection IDs, model requests, or mutation.
// Derive current scheduled refresh evidence from the existing atomic lease.
// A failed reservation cannot be confused with a completed gateway read.
function vpsRefreshEvidence(row,now){
 if(row?.origin!=='https://omni.rovordigital.com')return null;
 const attempted=Number.isSafeInteger(row.attempted_at)&&row.attempted_at>0&&row.attempted_at<=now+60000?row.attempted_at:null;
 const lease=attempted!==null&&Number.isSafeInteger(row.next_attempt_at)?row.next_attempt_at:null;
 const confirmed=lease===attempted+USAGE_IDLE_INTERVAL&&attempted!==null;
 const backoff=lease===attempted+USAGE_BACKOFF&&attempted!==null;
 const state=row.enabled!==1?'stopped':attempted===null?'not_attempted':confirmed?'last_refresh_confirmed':
   backoff?(now-attempted<=60000?'refresh_pending_or_unconfirmed':'refresh_unconfirmed_backoff'):'unknown_lease';
 return {source:'registered_vps_usage_refresh_lease',state,last_attempt_at:attempted,
   next_eligible_at:confirmed?attempted+USAGE_ACTIVE_INTERVAL:backoff?lease:null};
}
export async function hostedUsageSnapshot(db,now,includeModels=true){
 const record=await db.prepare(`SELECT h.report,c.origin,r.attempted_at,r.next_attempt_at,w.enabled
  FROM (SELECT 1 AS id) anchor LEFT JOIN hud_omni_hosted h ON h.id=anchor.id
  LEFT JOIN hud_omni_console c ON c.id=anchor.id LEFT JOIN hud_omni_usage_refresh r ON r.id=anchor.id
  LEFT JOIN hud_cloud_workforce_control w ON w.id=anchor.id`).first();
 const refresh=vpsRefreshEvidence(record,now),ingress=aggregateIngress.get(db);
 let diagnostic=null;
 if(Number.isSafeInteger(refresh?.last_attempt_at))try{
  const row=await db.prepare('SELECT attempted_at,state,stage,http_status FROM hud_omni_usage_refresh_observation WHERE id=1 AND attempted_at=?').bind(refresh.last_attempt_at).first();
  if(row&&['confirmed','unconfirmed'].includes(row.state)&&(row.state==='confirmed')===(row.stage==='reading_confirmed')&&
    (USAGE_DOOR_FAILURES.has(row.stage)||['reading_confirmed','reading_not_confirmed','gateway_denied','gateway_unavailable','gateway_unexpected_status','transport_unconfirmed'].includes(row.stage))&&
    (row.http_status===null||Number.isSafeInteger(row.http_status)&&row.http_status>=100&&row.http_status<=599))diagnostic={attempted_at:row.attempted_at,state:row.state,stage:row.stage,http_status:row.http_status};
 }catch{} // Older stored readings remain usable during schema transition.
 let hosted=null;
 try{if(record)hosted=hostedReport(JSON.parse(record.report),now);}catch{}
 const model_details=[];
 if(hosted&&includeModels){
  try{
   const stored=await db.prepare('SELECT report FROM hud_omni_models WHERE observed_at=?').bind(hosted.at).all();
   for(const row of stored.results||[]){
    try{const data=JSON.parse(row.report),parent=hosted.rows.find(r=>r.provider===data.provider);
      const clean=modelDetail(data,parent,hosted.at);
      if(clean&&!model_details.some(x=>x.provider===clean.provider))model_details.push(clean);
    }catch{}
   }
  }catch{} // An older deployment with no details table still serves aggregates.
  try{
   const stored=await db.prepare('SELECT report FROM hud_omni_model_catalog_parts WHERE observed_at=?').bind(hosted.at).all();
   const parts=(stored.results||[]).flatMap(row=>{try{return [JSON.parse(row.report)];}catch{return [];}});
   for(const d of model_details)if(d.catalog&&!d.catalog.complete){
    const expanded=assembleCatalog(parts.filter(p=>p.provider===d.provider),hosted.at,d.provider,d.catalog.reported);
    if(expanded&&expanded.models.length>=d.catalog.models.length)d.catalog=expanded;
   }
  }catch{}
 }
 return {source:'hosted_omniroute_saved_usage',window:'retained_current_connections',
  connection_checks_excluded:true,observed_at:hosted?.at??null,
  providers:hosted?.rows??[],model_details,...(!includeModels?{detail_mode:'summary'}:{}),...(hosted?.inventory?{connection_inventory:hosted.inventory}:{}),...(refresh?{refresh}:{}),...(diagnostic?{refresh_diagnostic:diagnostic}:{}),...(ingress&&ingress.observed_at<=now&&now-ingress.observed_at<=3600000?{aggregate_ingress:ingress}:{})};
}
// Display only recent provider-reported balances with consistent arithmetic.
// Cloudflare estimated neurons, missing data, and elapsed reset windows are
// not exact remaining allowances. Never infer a balance from a call count.
export function exactHostedLimits(hosted,now){
 if(!hosted||!Number.isSafeInteger(hosted.at)||hosted.at>now||now-hosted.at>900000||!Array.isArray(hosted.rows))return [];
 return hosted.rows.flatMap(r=>(r.limits||[]).filter(q=>
  Object.hasOwn(buckets[r.provider]||{},q.key)&&q.key!=='neurons'&&
  [q.total,q.left,q.used].every(n=>Number.isFinite(n)&&n>=0)&&q.total>0&&q.left<=q.total&&q.used<=q.total&&
  (q.key==='API Budget'?/^[A-Z]{3}$/.test(q.currency||'')&&Math.abs(q.used+q.left-q.total)<0.000001:
   q.currency===null&&[q.total,q.left,q.used].every(Number.isSafeInteger)&&q.used+q.left===q.total)&&
  (q.reset===null||Number.isSafeInteger(q.reset)&&q.reset>now)
 ).map(q=>({id:r.provider,at:hosted.at,...q})));
}
function allowance(row){
 return (row.limits||[]).map(q=>'<div class="allowance">'+buckets[row.id][q.key]+
   ' · '+q.used+' used · '+q.left+' of '+q.total+' left '+(q.currency||'')+
   '<meter min="0" max="'+q.total+'" value="'+q.left+'"></meter>'+
   (q.reset?'Reset '+stamp(q.reset):'Reset unavailable')+'</div>').join('');
}

function modelReport(detail){
 if(!detail)return '<p class="model-note">No hosted model-detail reading for this provider.</p>';
 const u=detail.usage,c=detail.catalog;
 const logs=u?(u.models.length?'<div class="model-table" role="table" aria-label="Retained model usage"><div class="model-head" role="row"><b>Logged model ID</b><b>Calls / 2xx</b><b>Input / output tokens</b></div>'+
   u.models.map(m=>'<div role="row"><span>'+m.id+'</span><span>'+fmt(m.calls)+' / '+fmt(m.ok)+'</span><span>'+fmt(m.input_tokens)+' / '+fmt(m.output_tokens)+'</span></div>').join('')+'</div>':'<p>No model calls in the retained hosted log at this reading.</p>'):'<p>Exact model breakdown unavailable. Provider totals remain separate.</p>';
 const catalog=c?'<details><summary>'+fmt(c.models.length)+' / '+fmt(c.reported)+' listed chat routes'+(c.complete?'':' · partial')+'</summary><div class="model-catalog">'+
  c.models.map(m=>'<div>'+m.id+(m.free_tag?' <small>Free-tagged, unverified</small>':'')+'</div>').join('')+'</div></details>':'<p>Hosted model catalog not available.</p>';
 return '<details class="model-detail"><summary>Model usage &amp; hosted catalog</summary>'+logs+catalog+'<p>Per-model allowance unknown unless separately reported. Listed routes and free tags are not verified inference entitlement.</p></details>';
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
 const inventory=cloud?snapshot?.connection_inventory:null;
 const inventorySummary=inventory?inventory.filter(x=>x.connection_count>0).length+' of 9 configured providers · '+inventory.filter(x=>x.enabled_count>0).length+' with enabled connections'+(inventory.some(x=>x.enabled_count===null)?' · some enabled states unreported':'')+' · ':'';
 const note=cloud?(hosted?inventorySummary+hosted.rows.length+' of 9 usage reports · Last read '+stamp(hosted.at):'No reading yet. Refresh from your signed-in HUD.'):archive?(saved?'Snapshot ending '+stamp(saved.at):'Snapshot not yet received'):
    current?'As of '+stamp(seen)+(u.coverage==='partial'?' · Partial log':''):'Waiting for the first usage report';
 const refresh=cloud?snapshot?.refresh:null;
 // All values come from the fixed registered VPS lease, not the legacy Site.
 const refreshNote=refresh?.state==='stopped'?'Automatic VPS refresh is paused by STOP.':
   refresh?.state==='last_refresh_confirmed'?'Automatic VPS refresh confirmed at '+stamp(refresh.last_attempt_at)+'.':
   ['refresh_pending_or_unconfirmed','refresh_unconfirmed_backoff'].includes(refresh?.state)?'Last VPS refresh attempted at '+stamp(refresh.last_attempt_at)+'; not yet confirmed.':
   refresh?.state==='not_attempted'?'Automatic VPS refresh has not attempted a reading yet.':'Automatic refresh timing unavailable.';
 const nextNote=refresh?.state!=='stopped'&&Number.isSafeInteger(refresh?.next_eligible_at)?
   (refresh.next_eligible_at<=now?' Next scheduled attempt is eligible now; completion is not confirmed.':' Next eligible after '+stamp(refresh.next_eligible_at)+'; actual scheduler timing may vary.'):'';
 const diagnostic=cloud?snapshot?.refresh_diagnostic:null;
 const diagnosticLabels={native_configuration:'Gateway configuration incomplete.',native_health:'Gateway health could not be confirmed.',native_login:'Gateway sign-in could not be confirmed.',provider_read:'Provider account reading could not be confirmed.',aggregate_publish:'Saved reading could not be confirmed.',gateway_denied:'Gateway rejected the read request.',gateway_unavailable:'Gateway did not complete the read request.',gateway_unexpected_status:'Gateway returned an unexpected read response.',transport_unconfirmed:'Gateway read response was not received.',reading_not_confirmed:'A new stored reading was not verified.'};
 const diagnosticNote=diagnostic?.state==='unconfirmed'&&Object.hasOwn(diagnosticLabels,diagnostic.stage)?' '+diagnosticLabels[diagnostic.stage]:'';
 const rows=Object.keys(names).map(id=>{
  const r=saved?.rows.find(x=>x.provider===id);
  const d=current?day(u.providers.find(x=>x.provider===(id==='cloudflare-ai'?'cloudflare':id))):null;
  const v=cloud?hosted?.rows.find(x=>x.provider===id):!archive?d:!r?null:mode==='history'?{calls:r.calls,ok:r.ok,tokens:r.ti+r.too}:{calls:r.daily,ok:r.completed,tokens:r.dt};
  return {id,...v,connection:inventory?.find(c=>c.provider===id)??null,detail:cloud?snapshot?.model_details.find(d=>d.provider===id):null};
 }).sort((a,b)=>(b.calls||0)-(a.calls||0));
 const total=k=>rows.every(r=>count(r[k]))?rows.reduce((n,r)=>n+r[k],0):null;
 const meter=cloud?null:saved?.meter;
 const cards=rows.filter(r=>count(r.calls)&&count(r.ok)&&count(r.tokens)&&(!cloud||r.calls>0||r.tokens>0)).map(r=>'<article>'+'<b>'+names[r.id]+'</b><strong>'+fmt(r.calls)+' calls</strong><div>'+fmt(r.ok)+' succeeded · '+fmt(r.calls-r.ok)+(cloud?' other':' failed')+'</div><div>'+fmt(r.tokens)+' tokens</div>'+'</article>').join('');
 const measured=cloud?exactHostedLimits(hosted,now):[];
 const verified=cloud?'<h2>Verified account allowance</h2><p>Only recent, consistent provider-reported readings; not model access.</p>'+
   (measured.length?'<section class="verified-usage">'+measured.map(q=>'<article><b>'+names[q.id]+'</b><strong>'+buckets[q.id][q.key]+'</strong>'+allowance({id:q.id,limits:[q]})+'<small>Read '+stamp(q.at)+'</small></article>').join('')+'</section>':
    '<p>No current exact hosted allowance reported.</p>')+
   '<p><a href="/#workspace=network">Open Connection Center</a> for authenticated current account and provider details.</p>':'';
 const directory=cloud?'<details class="connection-directory"><summary>Provider connections &amp; model catalog</summary><div class="directory-grid">'+rows.map(r=>'<article id="provider-'+r.id+'"><b>'+names[r.id]+'</b><a href="/#workspace=network">View connection in HUD</a>'+(r.connection?'<div>'+(r.connection.connection_count===0?'No configured connection':fmt(r.connection.connection_count)+' configured · '+(r.connection.enabled_count===null?'enabled state unreported':fmt(r.connection.enabled_count)+' enabled'))+'</div>':'')+(r.detail?modelReport(r.detail):'')+'</article>').join('')+'</div></details>':'';
 const aggregate=cloud?(hosted?.rows.length?fmt(hosted.rows.reduce((sum,r)=>sum+r.calls,0))+' model calls · '+fmt(hosted.rows.reduce((sum,r)=>sum+r.tokens,0))+' tokens across reported connections':'No hosted call log available'):
  ([total('calls')===null?null:fmt(total('calls'))+' model calls',total('tokens')===null?null:fmt(total('tokens'))+' tokens'].filter(Boolean).join(' · ')||'No complete recorded totals');
 const tabs=[['day','Daily log'],['cloud','Cloud'],['24h','Saved 24h'],['history','History']].map(([key,label])=>'<a href="/usage?view='+key+'"'+(key===mode?' aria-current="page"':'')+'>'+label+'</a>').join('');
 const balance=meter?'<aside><small>OPENROUTER · ACCOUNT READING</small><h2>'+fmt(meter.remaining)+' of '+fmt(meter.limit)+' left</h2><meter min="0" max="'+meter.limit+'" value="'+meter.remaining+'"></meter><p>'+fmt(meter.used)+' used · '+stamp(meter.observed_at)+' · Saved daily balance. Reset time unavailable.</p></aside>':'';
 const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>API usage · ROVOR</title>'+
 '<style>*{box-sizing:border-box}body{margin:auto;max-width:960px;padding:22px 16px 50px;background:#040b16;color:#edf6ff;font:16px/1.45 system-ui}nav,header,article{display:flex;gap:8px;align-items:center;flex-wrap:wrap}header,article{justify-content:space-between}nav a,header a{display:inline-block;color:#91e6ff;padding:12px 10px;border-radius:12px;text-decoration:none;font-weight:650;font-size:14px}header{border-bottom:1px solid #23354c}article,aside{padding:15px;border-radius:16px;background:#0d1c30;border:1px solid #233950}article div{font-size:14px;color:#b6cbe1}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:10px}article{display:grid;grid-template-columns:auto auto}article>*:nth-child(even){text-align:right}a[aria-current],aside{background:#10304a}aside{margin:16px 0}small,strong{color:#7be6ff}p{color:#adc3de;font-size:14px;margin:6px 0 16px}h2{margin:5px 0}h1{margin:22px 0 6px;letter-spacing:-1px}meter{width:100%;height:12px}aside p{margin:5px 0}.allowance{grid-column:1/-1;color:#91e6ff;text-align:left}button{background:#72e4ff;color:#04121b;border:0;font:650 16px system-ui;border-radius:14px;padding:13px 20px;margin-bottom:12px}.connection-directory{margin-top:24px;border:1px solid #314a61;background:#101e31;padding:13px;border-radius:14px}.connection-directory summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:650}.directory-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:8px}.directory-grid a,main a{color:#9fdef5}.verified-usage article{padding:20px;grid-template-columns:minmax(0,1fr) auto}.verified-usage article small{grid-column:1/-1;color:#a7c4da}</style>'+
 '<header><a href="/">‹ HUD</a><a href="/workforce-review.html">Review jobs</a><a href="'+entry+'">OmniRoute ↗</a></header>'+
 '<main><h1>API usage</h1><nav>'+tabs+'</nav><h2>'+title+'</h2><p>'+note+'</p>'+(cloud?'<p>'+refreshNote+diagnosticNote+nextNote+'</p>':'')+verified+'<h2>'+aggregate+'</h2>'+
 (cloud?'<form action="/api/hud/owner/omniroute-usage" method="post"><button>Refresh cloud usage</button></form><p>Your signed-in HUD session can request a read-only refresh. Saved totals retain their real reading time. No prompts are sent.</p>':'')+
 '<p>'+(cloud?'Cloud only. Totals cover retained API calls on the current connections. A success is an HTTP 2xx response. This view excludes the earlier Mac history.':(!archive&&count(total('checks'))?fmt(total('checks'))+' connection checks excluded. ':'Connection checks excluded. ')+
 (archive?'One active connection per provider at capture. History includes only matching connection IDs.':'OmniRoute calls grouped by provider. Reload to refresh.'))+'</p>'+
 (cards?'<section>'+cards+'</section>':'<p>No recorded model activity to display.</p>')+directory+balance+'<p>Calls include failed attempts. Tokens are recorded input and output. Missing allowances are not displayed. Provider reset windows can differ from this log.</p></main></html>';
 // The same-origin navigation POST must retain the exact Origin required by
 // the employee gateway. no-referrer makes Chromium serialize it as null.
 // Only the origin is shared; existing session/CSRF/form-action gates remain.
 return new Response(html,{headers:{...headers,...(cloud?{'Referrer-Policy':'origin'}:{}),'Content-Type':'text/html; charset=utf-8',
 'Content-Security-Policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'; style-src 'unsafe-inline'; form-action 'self'"}});
}
