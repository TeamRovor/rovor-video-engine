// Owner-only business-service read adapter. Credentials are injected through
// the existing private server configuration, never accepted from a browser,
// exposed in responses, persisted in source, or forwarded to an AI provider.
const scope='https://www.googleapis.com/auth/';
const GRANTS=Object.freeze({
 gmail:scope+'gmail.metadata',
 drive:scope+'drive.metadata.readonly',
 calendar:scope+'calendar.calendarlist.readonly',
 people:scope+'contacts.readonly',
 analytics:scope+'analytics.readonly',
 search_console:scope+'webmasters.readonly'
});
const EMAIL=new Set(['email',scope+'userinfo.email']);
const ALLOWED=new Set(['openid',...EMAIL,...Object.values(GRANTS)]);
const ORDER=['gmail','drive','docs','sheets','calendar','people','analytics','search_console'];
const REQUIRED={gmail:GRANTS.gmail,drive:GRANTS.drive,docs:GRANTS.drive,sheets:GRANTS.drive,calendar:GRANTS.calendar,people:GRANTS.people,analytics:GRANTS.analytics,search_console:GRANTS.search_console};
const whole=n=>Number.isSafeInteger(n)&&n>=0;
const plain=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const secret=(s,max=4096)=>typeof s==='string'&&s.length>=16&&s.length<=max&&/^[!-~]+$/.test(s);
const email=s=>typeof s==='string'&&s.length<=254&&/^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/.test(s);
function settings(env){
 const account=env.ROVOR_GOOGLE_ACCOUNT_EMAIL,client=env.ROVOR_GOOGLE_CLIENT_ID,clientSecret=env.ROVOR_GOOGLE_CLIENT_SECRET,refresh=env.ROVOR_GOOGLE_REFRESH_TOKEN;
 if(!email(account)||typeof client!=='string'||!/^[a-zA-Z0-9_-]{10,150}\.apps\.googleusercontent\.com$/.test(client)||!secret(clientSecret)||!secret(refresh))return null;
 const property=env.ROVOR_GOOGLE_ANALYTICS_PROPERTY;
 const site=env.ROVOR_GOOGLE_SEARCH_CONSOLE_SITE;
 return {account,client,clientSecret,refresh,property:typeof property==='string'&&/^[1-9][0-9]{0,19}$/.test(property)?property:null,site:site==='https://www.rovordigital.com/'||site==='sc-domain:rovordigital.com'?site:null};
}
export const googleBusinessScopes=Object.freeze(['openid','email',...Object.values(GRANTS)]);
const allRows=state=>ORDER.map(service=>({service,state}));
function result(state,rows=allRows(state),verified=false){return {source:'rovor_google_business_readonly',state,account_verified:verified,services:rows};}
class ReadFailure extends Error{constructor(reason){super(reason);this.reason=reason;}}
async function readJSON(send,url,options={}){
 let r;try{r=await send(url,{...options,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)});}catch{throw new ReadFailure('unavailable');}
 if(!r||!r.ok||r.redirected||!r.body){await r?.body?.cancel().catch(()=>{});throw new ReadFailure(r?.status===401||r?.status===403?'access_denied':r?.status===429?'temporarily_limited':'unavailable');}
 const reader=r.body.getReader(),pieces=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536)throw new ReadFailure('unconfirmed_response');pieces.push(value);}}
 catch(e){throw e instanceof ReadFailure?e:new ReadFailure('unavailable');}finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(size);let at=0;for(const p of pieces){bytes.set(p,at);at+=p.length;}
 try{const doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));if(!plain(doc))throw Error();return doc;}catch{throw new ReadFailure('unconfirmed_response');}
}
async function tokenFor(cfg,send){
 const body=new URLSearchParams({client_id:cfg.client,client_secret:cfg.clientSecret,refresh_token:cfg.refresh,grant_type:'refresh_token'});
 const t=await readJSON(send,'https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body});
 if(!secret(t.access_token)||String(t.token_type).toLowerCase()!=='bearer'||!whole(t.expires_in)||t.expires_in<60||t.expires_in>86400||typeof t.scope!=='string'||t.scope.length>4096)throw new ReadFailure('authorization_unconfirmed');
 const scopes=new Set(t.scope.trim().split(/\s+/));
 if([...scopes].some(s=>!ALLOWED.has(s))||!scopes.has('openid')||![...EMAIL].some(s=>scopes.has(s)))throw new ReadFailure('authorization_scope_invalid');
 const headers={Authorization:'Bearer '+t.access_token,Accept:'application/json'};
 const profile=await readJSON(send,'https://openidconnect.googleapis.com/v1/userinfo',{method:'GET',headers});
 if(profile.email_verified!==true||profile.email!==cfg.account||typeof profile.sub!=='string'||!profile.sub)throw new ReadFailure('account_mismatch');
 return {headers,scopes};
}
const url=(base,params)=>base+'?'+new URLSearchParams(params);
const distinguish=(doc,key)=>Array.isArray(doc[key])&&doc[key].length<=1;
async function verify(service,cfg,send,headers){
 const get=target=>readJSON(send,target,{method:'GET',headers});
 if(service==='gmail'){
  const d=await get(url('https://gmail.googleapis.com/gmail/v1/users/me/labels/INBOX',{fields:'id,messagesTotal,messagesUnread'}));
  if(d.id!=='INBOX'||!whole(d.messagesTotal)||!whole(d.messagesUnread)||d.messagesUnread>d.messagesTotal)throw new ReadFailure('unconfirmed_response');
  return {unread:d.messagesUnread};
 }
 if(['drive','docs','sheets'].includes(service)){
  const kind=service==='docs'?'application/vnd.google-apps.document':service==='sheets'?'application/vnd.google-apps.spreadsheet':null;
  const d=await get(url('https://www.googleapis.com/drive/v3/files',{pageSize:'1',fields:'files(id)',q:'trashed = false'+(kind?" and mimeType = '"+kind+"'":'')}));
  if(!distinguish(d,'files')||d.files.some(f=>!plain(f)||typeof f.id!=='string'||!f.id))throw new ReadFailure('unconfirmed_response');
  return {access:'metadata_only'};
 }
 if(service==='calendar'){
  const d=await get(url('https://www.googleapis.com/calendar/v3/users/me/calendarList',{maxResults:'1',fields:'items(id)'}));
  if(!distinguish(d,'items')||d.items.some(f=>!plain(f)||typeof f.id!=='string'||!f.id))throw new ReadFailure('unconfirmed_response');
  return {access:'calendar_list_only'};
 }
 if(service==='people'){
  const d=await get(url('https://people.googleapis.com/v1/people/me/connections',{pageSize:'1',personFields:'metadata',fields:'totalItems'}));
  if(!whole(d.totalItems))throw new ReadFailure('unconfirmed_response');
  return {access:'contacts_count_only',contacts:d.totalItems};
 }
 if(service==='analytics'){
  if(!cfg.property)throw new ReadFailure('property_required');
  const metrics=['activeUsers','screenPageViews','sessions'];
  // Google Analytics runReport POST is a read-only report query, not an
  // account or property mutation. No dimensions or individual user rows.
  const d=await readJSON(send,'https://analyticsdata.googleapis.com/v1beta/properties/'+cfg.property+':runReport',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({dateRanges:[{startDate:'7daysAgo',endDate:'yesterday'}],metrics:metrics.map(name=>({name})),limit:1})});
  if(!Array.isArray(d.metricHeaders)||d.metricHeaders.length!==metrics.length||d.metricHeaders.some((h,i)=>h.name!==metrics[i])||d.rowCount!==1||!distinguish(d,'rows')||d.rows.length!==1||!Array.isArray(d.rows[0].metricValues)||d.rows[0].metricValues.length!==3)throw new ReadFailure('unconfirmed_response');
  const values=d.rows[0].metricValues.map(v=>typeof v.value==='string'&&/^\d{1,15}$/.test(v.value)?Number(v.value):null);
  if(values.some(v=>!whole(v)))throw new ReadFailure('unconfirmed_response');
  return {window_days:7,active_users:values[0],views:values[1],sessions:values[2]};
 }
 if(service==='search_console'){
  if(!cfg.site)throw new ReadFailure('property_required');
  const d=await get('https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(cfg.site));
  if(d.siteUrl!==cfg.site||!['siteOwner','siteFullUser','siteRestrictedUser'].includes(d.permissionLevel))throw new ReadFailure('unconfirmed_response');
  return {access:'property_readonly'};
 }
 throw new ReadFailure('unconfirmed_response');
}
export async function googleBusinessStatus(env,send=fetch){
 const cfg=settings(env);
 if(!cfg)return result('authorization_required');
 let context;try{context=await tokenFor(cfg,send);}catch(e){return result(e instanceof ReadFailure?e.reason:'unavailable');}
 const rows=new Array(ORDER.length);let index=0;
 async function slot(){for(;;){const i=index++;if(i>=ORDER.length)return;const service=ORDER[i];
  if(!context.scopes.has(REQUIRED[service])){rows[i]={service,state:'scope_required'};continue;}
  try{const evidence=await verify(service,cfg,send,context.headers);rows[i]={service,state:'verified_readonly',...evidence};}
  catch(e){rows[i]={service,state:e instanceof ReadFailure?e.reason:'unavailable'};}
 }}
 await Promise.all(Array.from({length:3},()=>slot()));
 return result(rows.every(r=>r.state==='verified_readonly')?'verified_readonly':rows.some(r=>r.state==='verified_readonly')?'partial':'unavailable',rows,true);
}
