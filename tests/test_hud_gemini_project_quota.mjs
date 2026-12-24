import test from 'node:test';
import assert from 'node:assert/strict';
import {readGoogleGeminiQuota,reduceGoogleMonitoringMetrics} from '../integrations/hud-cloud/gemini-cloud-monitoring.mjs';
const NOW=Date.parse('2026-10-28T04:40:00.000Z');
const project='gen-lang-client-0511388545';
const base={GEMINI_MONITOR_PROJECT:project,GEMINI_MONITOR_SERVICE_ACCOUNT_EMAIL:'observer@project.iam.gserviceaccount.com',
 GEMINI_MONITOR_SERVICE_ACCOUNT_KEY:'fake private test material'};
const point=(v,kind='usage',at=NOW)=>({interval:{startTime:new Date(at-60000).toISOString(),endTime:new Date(at).toISOString()},
 value:{int64Value:String(v)}});
const metric=(v,kind,model='gemini-3.1-flash-lite',name='GenerateRequestsPerMinute-FreeTier')=>({
 metric:{labels:{model,limit_name:name,method:kind==='usage'?'GenerateContent':undefined}},
 resource:{labels:{location:'global'}},points:[point(v,kind,NOW-10000)]
});
const docs=()=>[
 {timeSeries:[metric(15,'limit')]},{timeSeries:[metric(3,'usage')]},
 {timeSeries:[metric(250000,'limit')]},{timeSeries:[metric(100,'usage')]}
];
test('Google quota collector does nothing without independently scoped project identity',async()=>{
 let calls=0;
 const r=await readGoogleGeminiQuota({}, {fetcher:async()=>{calls++;throw Error('network must not be called');},now:NOW});
 assert.equal(r.status,'not_configured');assert.equal(calls,0);
});
test('verified Google model-labeled free tier quota gauges and deltas produce scoped samples, not remaining',()=>{
 const r=reduceGoogleMonitoringMetrics(docs(),NOW);
 assert.equal(r.length,2);
 assert.deepEqual(r.map(x=>x.unit),['requests','input_tokens']);
 assert.equal(r[0].model,'gemini-3.1-flash-lite');
 assert.equal(r[0].sampled_usage,3);assert.equal(r[0].limit,15);
 assert.equal(r[0].reset_at,null);assert.equal(r[0].scope,'google_project_sample');
 assert.equal(r[0].source,'google_cloud_monitoring_free_tier_project_metrics');
 assert.equal(Object.hasOwn(r[0],'remaining'),false);
});
test('collector polls only four official Cloud Monitoring GET metrics with scoped token, no inference or paid endpoint',async()=>{
 const paths=[];
 const reports=docs();
 const result=await readGoogleGeminiQuota(base,{
  now:NOW,tokenProvider:async()=> 'test-auth-token-at-least-20-characters',
  fetcher:async(url,options)=>{
   const u=new URL(url);paths.push(u);
   assert.equal(options.method,'GET');
   assert.equal(options.redirect,'manual');
   assert.equal(options.headers.Authorization,'Bearer test-auth-token-at-least-20-characters');
   assert.equal(u.hostname,'monitoring.googleapis.com');
   assert.equal(u.pathname,'/v3/projects/'+project+'/timeSeries');
   assert.match(u.searchParams.get('filter'),/^metric\.type = "generativelanguage\.googleapis\.com\/quota\/generate_content_free_tier_/);
   assert.ok(u.searchParams.get('filter').endsWith('/limit"')||u.searchParams.get('filter').endsWith('/usage"'));
   return Response.json(reports[paths.length-1]);
  }
 });
 assert.equal(paths.length,4);assert.equal(result.status,'sampled_project_quota');
 assert.equal(result.project,project);assert.equal(result.models.length,2);
 assert.equal(JSON.stringify(result).includes('test-auth-token'),false);
});
test('invalid, duplicate, stale, mismatched and unpaired samples fail closed',()=>{
 for(const change of [
  d=>d[1].timeSeries=[],
  d=>d[1].timeSeries[0].points[0].value.int64Value='-1',
  d=>d[0].timeSeries[0].points[0].value.int64Value='0',
  d=>d[1].timeSeries[0].metric.labels.model='gemini-other-model',
  d=>d[1].timeSeries[0].points[0].interval.endTime=new Date(NOW-800000).toISOString(),
  d=>d[1].timeSeries.push(structuredClone(d[1].timeSeries[0])),
  d=>d[1].timeSeries[0].points[0].value.int64Value='9999999999'
 ]){
  const d=docs();change(d);const r=reduceGoogleMonitoringMetrics(d,NOW);
  assert.equal(r.some(x=>x.unit==='requests'),false);
 }
 assert.throws(()=>reduceGoogleMonitoringMetrics([{},{}],NOW),/invalid_metric_response/);
});
test('permission errors return safely redacted status and never claim quota',async()=>{
 const result=await readGoogleGeminiQuota(base,{now:NOW,
  tokenProvider:async()=> 'test-auth-token-at-least-20-characters',
  fetcher:async()=>new Response('very private internal details',{status:403})});
 assert.deepEqual(result,{source:'google_cloud_monitoring',status:'permission_denied',models:[]});
});
test('pagination is never silently interpreted as comprehensive project metric readings',async()=>{
 const result=await readGoogleGeminiQuota(base,{now:NOW,
  tokenProvider:async()=> 'test-auth-token-at-least-20-characters',
  fetcher:async()=>Response.json({timeSeries:[],nextPageToken:'more'})});
 assert.equal(result.status,'metric_page_incomplete');
 assert.deepEqual(result.models,[]);
});

test('Cloudflare Google Monitoring never follows a redirect to another host',async()=>{
 let calls=0;
 const result=await readGoogleGeminiQuota(base,{now:NOW,
  tokenProvider:async()=> 'test-auth-token-at-least-20-characters',
  fetcher:async(url,options)=>{
   calls++;assert.equal(options.redirect,'manual');
   return new Response(null,{status:302,headers:{Location:'https://not-google.example/steal'}});
  }});
 assert.equal(calls,1);
 assert.notEqual(result.status,'sampled_project_quota');
 assert.deepEqual(result.models,[]);
});

import {createHash} from 'node:crypto';
import {boundGeminiLimitRows,readBoundGeminiLimits,publicBoundGeminiLimits} from '../integrations/hud-cloud/gemini-project-limits.mjs';
import {boundGeminiProjectLimits} from '../dashboard/command-center/native-v8-9/mission-atlas.mjs';
import {groundedCapacity} from '../dashboard/command-center/native-v8-9/chat-private-read-tools.mjs';
const exactModel='gemini-3.5-flash-lite',fixtureNumber='1234567890';
const digest=s=>createHash('sha256').update(s).digest('hex');
const metricName=kind=>'generativelanguage.googleapis.com/generate_content_free_tier_'+kind;
const limitDoc=(kind='requests',unit='1/min/{project}/{model}',buckets=[{dimensions:{model:exactModel},effectiveLimit:'15'}])=>({metric:metricName(kind),consumerQuotaLimits:[{metric:metricName(kind),unit,quotaBuckets:buckets}]});
function boundFixture(){
 const key='AIza'+'a'.repeat(35),row={connection_id:'fixture',marker:digest(key.slice(0,8)+'****'+key.slice(-4)),project_sha256:digest(project+'\n'+fixtureNumber),verified_at:NOW};
 let enabled=1;
 const env={...base,GEMINI_MONITOR_SERVICE_ACCOUNT_EMAIL:'observer@'+project+'.iam.gserviceaccount.com',GEMINI_MONITOR_SERVICE_ACCOUNT_KEY:'-----BEGIN PRIVATE KEY----- fixture',
  GEMINI_API_KEY:key,ROVOR_HOSTED_GEMINI_MODEL:exactModel,DB:{prepare:sql=>({first:async()=>sql.includes('workforce_control')?{enabled}:row})}};
 const tokenProvider=async(e,send,now,scope)=>{assert.equal(scope,'https://www.googleapis.com/auth/cloud-platform.read-only');return 'test-token-at-least-twenty-characters';};
 const calls=[],send=async(url,opts)=>{
  const u=new URL(url);calls.push(u);assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');
  if(u.hostname==='apikeys.googleapis.com'){assert.equal(u.pathname,'/v2/keys:lookupKey');assert.equal(u.searchParams.get('keyString'),key);return Response.json({parent:'projects/'+fixtureNumber+'/locations/global',name:'projects/'+fixtureNumber+'/locations/global/keys/fixture'});}
  if(u.hostname==='cloudresourcemanager.googleapis.com'){assert.equal(u.pathname,'/v3/projects/'+fixtureNumber);return Response.json({name:'projects/'+fixtureNumber,projectId:project,state:'ACTIVE'});}
  assert.equal(u.hostname,'serviceusage.googleapis.com');assert.equal(u.searchParams.get('view'),'FULL');assert(u.pathname.startsWith('/v1beta1/projects/'+fixtureNumber+'/services/generativelanguage.googleapis.com/consumerQuotaMetrics/'));
  const kind=decodeURIComponent(u.pathname).endsWith('input_token_count')?'input_token_count':'requests';
  return Response.json(kind==='requests'?limitDoc():limitDoc(kind,'1/d/{project}/{model}',[{dimensions:{model:'models/'+exactModel},effectiveLimit:'250000'}]));
 };
 return {env,row,send,calls,tokenProvider,stop:()=>{enabled=0;}};
}
test('only exact free model effective limit buckets are reported, without remaining allowance',()=>{
 const docs=[limitDoc('requests','1/min/{project}/{model}',[
  {dimensions:{model:exactModel},effectiveLimit:'15'},{dimensions:{},effectiveLimit:'9999'},
  {dimensions:{model:'other-model'},effectiveLimit:'999'}, {dimensions:{model:exactModel},effectiveLimit:'-1'}
 ]),limitDoc('input_token_count','1/d/{project}/{model}/{location}',[{dimensions:{model:exactModel,location:'global'},effectiveLimit:'250000'}])];
 const rows=boundGeminiLimitRows(docs,exactModel);
 assert.deepEqual(rows.map(q=>[q.unit,q.window,q.limit,q.location]),[['requests','minute',15,null],['input_tokens','day',250000,'global']]);
 assert(rows.every(q=>!Object.hasOwn(q,'remaining')));
 assert.deepEqual(boundGeminiLimitRows([docs[0],docs[0]],exactModel),[]);
 assert.deepEqual(boundGeminiLimitRows([limitDoc('paid_requests')],exactModel),[]);
 assert.deepEqual(boundGeminiLimitRows([limitDoc('requests','1/min/{project}/{model}/{region}',[{dimensions:{model:exactModel,region:42},effectiveLimit:'5'}])],exactModel),[]);
});
test('same verified Gemini project uses only read-only service metadata and public result strips binding IDs',async()=>{
 const f=boundFixture(),r=await readBoundGeminiLimits(f.env,NOW,f.send,f.tokenProvider,()=>NOW);
 assert.equal(r.state,'verified_limits');assert.equal(f.calls.length,4);assert.equal(r.limits.length,2);
 const pub=await publicBoundGeminiLimits(f.env,r,NOW);
 assert.deepEqual(Object.keys(pub),['source','state','observed_at','limits']);
 assert(!JSON.stringify(pub).includes(f.row.marker));
 const document={source:'cloudflare_site_catalog_bridge',mac_required:false,gemini_project_limits:pub};
 assert.equal(boundGeminiProjectLimits(document,NOW).rows.length,2);
 assert.equal(boundGeminiProjectLimits(document,NOW+3600001),null);
 const duplicate=structuredClone(document);duplicate.gemini_project_limits.limits.push(duplicate.gemini_project_limits.limits[0]);assert.equal(boundGeminiProjectLimits(duplicate,NOW),null);
 const chat=groundedCapacity({},document,{providers:['gemini']},NOW);
 assert.match(chat.text,/Remaining allowance unknown: Gemini/);
 assert.match(chat.text,/Gemini verified project ceilings \(not remaining allowance\)/);
 assert.equal(chat.unavailable,true);
 f.row.marker='b'.repeat(64);assert.equal((await publicBoundGeminiLimits(f.env,r,NOW)).state,'binding_unverified');
});
test('STOP, mismatched project and unverified binding cannot read or advertise effective ceilings',async()=>{
 const f=boundFixture();f.stop();assert.equal((await readBoundGeminiLimits(f.env,NOW,f.send,f.tokenProvider,()=>NOW)).state,'stopped');assert.equal(f.calls.length,0);
 const m=boundFixture();m.row.project_sha256='f'.repeat(64);assert.equal((await readBoundGeminiLimits(m.env,NOW,m.send,m.tokenProvider,()=>NOW)).state,'project_mismatch');assert.equal(m.calls.length,2);
 const idle=boundFixture();idle.row.verified_at=NOW-86400000;assert.equal((await readBoundGeminiLimits(idle.env,NOW,idle.send,idle.tokenProvider,()=>NOW)).state,'verified_limits');assert.equal(idle.calls.length,4);
 const invalid=boundFixture();invalid.row.verified_at=0;assert.equal((await readBoundGeminiLimits(invalid.env,NOW,invalid.send,invalid.tokenProvider,()=>NOW)).state,'binding_unverified');assert.equal(invalid.calls.length,0);
});

import {boundGeminiProjectSampleInfo} from '../dashboard/command-center/native-v8-9/mission-atlas.mjs';
test('Service Usage denial can use already-approved exact-project Monitoring samples, never remaining quota',async()=>{
 const f=boundFixture(),monitorCalls=[],scopes=[];
 const d=docs();for(const doc of d)for(const row of doc.timeSeries)row.metric.labels.model=exactModel;
 const token=async(e,send,now,scope)=>{scopes.push(scope);return 'test-token-at-least-twenty-characters';};
 const send=async(url,opts)=>{
  const u=new URL(url);assert.equal(opts.method,'GET');
  if(u.hostname==='serviceusage.googleapis.com')return new Response(null,{status:403});
  if(u.hostname==='monitoring.googleapis.com'){assert.equal(u.pathname,'/v3/projects/'+project+'/timeSeries');const i=monitorCalls.length;monitorCalls.push(u);return Response.json(d[i]);}
  return f.send(url,opts);
 };
 const result=await readBoundGeminiLimits(f.env,NOW,send,token,()=>NOW);
 assert.equal(result.state,'permission_denied');assert.equal(result.stage,'service_usage');assert.deepEqual(result.limits,[]);
 assert.equal(result.monitoring.state,'sampled_project_quota');assert.equal(result.monitoring.rows.length,2);assert.equal(monitorCalls.length,4);
 assert.deepEqual(scopes,['https://www.googleapis.com/auth/cloud-platform.read-only','https://www.googleapis.com/auth/monitoring.read']);
 const pub=await publicBoundGeminiLimits(f.env,result,NOW);assert.equal(pub.monitoring.rows.length,2);
 assert(!JSON.stringify(pub).includes(project));assert(!JSON.stringify(pub).includes(f.row.marker));
 const doc={source:'cloudflare_site_catalog_bridge',mac_required:false,gemini_project_limits:pub};
 assert.equal(boundGeminiProjectLimits(doc,NOW),null);
 const sample=boundGeminiProjectSampleInfo(doc,NOW);assert.equal(sample.rows.length,2);assert.equal(sample.monitoringState,'sampled_project_quota');
 assert.equal(sample.rows[0].usage,3);assert.equal(sample.rows[0].limit,15);
 assert.match(sample.status,/Service Usage quota API/);
 const chat=groundedCapacity({},doc,{providers:['gemini']},NOW);
 assert.match(chat.text,/Actual project Monitoring samples \(not current remaining allowance\)/);
 assert.match(chat.text,/Remaining allowance unknown: Gemini/);assert.equal(chat.unavailable,true);
 assert.equal(boundGeminiProjectSampleInfo(doc,NOW+900001).rows.length,0);
});
test('key identity permission denial never invokes the alternate Monitoring scope or claims a quota',async()=>{
 const f=boundFixture();let reads=0,scopes=[];
 const r=await readBoundGeminiLimits(f.env,NOW,async()=>{reads++;return new Response(null,{status:403});},async(e,s,n,scope)=>{scopes.push(scope);return 'test-token-at-least-twenty-characters';},()=>NOW);
 assert.equal(r.state,'permission_denied');assert.equal(r.stage,'key_lookup');assert.equal(reads,1);assert.equal(scopes.length,1);assert(!r.monitoring);
});
