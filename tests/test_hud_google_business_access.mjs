import test from 'node:test';
import assert from 'node:assert/strict';
import {googleBusinessStatus,googleBusinessScopes} from '../integrations/hud-cloud/google-business-access.mjs';
const account='fixture@example.invalid',access='fixture-access-token-123456789',refresh='fixture-refresh-token-123456789',clientSecret='fixture-client-secret-123456789';
const env={ROVOR_GOOGLE_ACCOUNT_EMAIL:account,ROVOR_GOOGLE_CLIENT_ID:'fixture-client-123456789.apps.googleusercontent.com',ROVOR_GOOGLE_CLIENT_SECRET:clientSecret,ROVOR_GOOGLE_REFRESH_TOKEN:refresh,ROVOR_GOOGLE_ANALYTICS_PROPERTY:'10001234',ROVOR_GOOGLE_SEARCH_CONSOLE_SITE:'https://www.rovordigital.com/'};
const fixture=(over={})=>{
 let calls=[];const send=async(raw,opt)=>{
  const u=new URL(raw);calls.push({url:u.href,method:opt.method});
  assert.equal(opt.redirect,'error');assert.equal(opt.cache,'no-store');assert(opt.signal);
  if(u.hostname==='oauth2.googleapis.com'){assert.equal(opt.method,'POST');assert.equal(opt.body.get('refresh_token'),refresh);return Response.json({access_token:access,expires_in:3600,token_type:'Bearer',scope:(over.scopes||googleBusinessScopes).join(' ')});}
  assert.equal(opt.headers.Authorization,'Bearer '+access);
  if(u.hostname==='openidconnect.googleapis.com')return Response.json({email:over.email||account,email_verified:true,sub:'fixture-user'});
  if(u.hostname==='gmail.googleapis.com'){if(over.gmailDenied)return new Response('private-error-'+access,{status:403});return Response.json({id:'INBOX',messagesTotal:10,messagesUnread:3});}
  if(u.pathname==='/drive/v3/files')return Response.json({files:[{id:'PRIVATE-FILE-ID-never-leak',name:'private-name'}]});
  if(u.pathname.includes('calendarList'))return Response.json({items:[{id:'private-calendar'}]});
  if(u.hostname==='people.googleapis.com')return Response.json({totalItems:2,connections:[{names:['PRIVATE-PERSON']}]});
  if(u.hostname==='analyticsdata.googleapis.com'){assert.equal(opt.method,'POST');assert.equal(u.pathname,'/v1beta/properties/10001234:runReport');assert.deepEqual(JSON.parse(opt.body).metrics.map(x=>x.name),['activeUsers','screenPageViews','sessions']);return Response.json({metricHeaders:['activeUsers','screenPageViews','sessions'].map(name=>({name})),rowCount:1,rows:[{metricValues:['12','24','17'].map(value=>({value}))}]});}
  if(u.pathname.startsWith('/webmasters/v3/sites/'))return Response.json({siteUrl:env.ROVOR_GOOGLE_SEARCH_CONSOLE_SITE,permissionLevel:'siteOwner'});
  throw Error('unexpected URL');
 };return {send,calls};
};
test('missing private credentials reports authorization required without touching Google',async()=>{
 const r=await googleBusinessStatus({},()=>{throw Error('network forbidden')});
 assert.equal(r.state,'authorization_required');assert.equal(r.services.length,8);assert.equal(r.account_verified,false);
});
test('all allowed scopes independently verify eight services and redact private payloads',async()=>{
 const f=fixture(),r=await googleBusinessStatus(env,f.send);
 assert.equal(r.state,'verified_readonly');assert.equal(r.account_verified,true);
 assert.deepEqual(r.services.find(s=>s.service==='analytics'),{service:'analytics',state:'verified_readonly',window_days:7,active_users:12,views:24,sessions:17});
 assert.equal(r.services.find(s=>s.service==='gmail').unread,3);
 const raw=JSON.stringify(r);for(const sensitive of [access,refresh,clientSecret,account,'PRIVATE-FILE-ID','PRIVATE-PERSON','private-calendar','10001234'])assert.equal(raw.includes(sensitive),false);
 assert.equal(f.calls.length,10);
});
test('wrong business identity and overly broad token grant never reach service APIs',async()=>{
 for(const over of [{email:'different@example.invalid'},{scopes:[...googleBusinessScopes,'https://www.googleapis.com/auth/gmail.modify']}]){const f=fixture(over),r=await googleBusinessStatus(env,f.send);assert.equal(r.account_verified,false);assert(f.calls.length<=2);assert(r.services.every(s=>s.state!=='verified_readonly'));}
});
test('scope missing and provider refusal isolated from other verified services',async()=>{
 const f=fixture({gmailDenied:true,scopes:googleBusinessScopes.filter(x=>!x.endsWith('contacts.readonly'))});
 const r=await googleBusinessStatus(env,f.send);
 assert.equal(r.state,'partial');assert.equal(r.services.find(s=>s.service==='gmail').state,'access_denied');
 assert.equal(r.services.find(s=>s.service==='people').state,'scope_required');assert.equal(f.calls.some(c=>c.url.includes('people.googleapis.com')),false);
 assert.equal(r.services.find(s=>s.service==='analytics').state,'verified_readonly');
});
test('analytics unconfigured property never guesses an arbitrary property',async()=>{
 const f=fixture(),r=await googleBusinessStatus({...env,ROVOR_GOOGLE_ANALYTICS_PROPERTY:''},f.send);
 assert.equal(r.services.find(s=>s.service==='analytics').state,'property_required');assert.equal(f.calls.some(c=>c.url.includes('analyticsdata.googleapis.com')),false);
});
