import test from 'node:test';
import assert from 'node:assert/strict';
import {groundedProviders} from '../dashboard/command-center/native-v8-9/chat-private-read-tools.mjs';
const now=Date.now(),providers=[['groq','Groq'],['gemini','Gemini']];
const row=(provider,selectable_routes,extra={})=>({provider,selectable_routes,...extra});
const admission=rows=>({source:'private_hosted_route_admission',mac_required:false,observed_at:now,providers:rows});
const workforce=row('requesty',1,{workforce_only:true,output_count_30d:1});
const catalog={source:'registered_private_railway_chat',transport:'hosted_omniroute',mac_required:false,online:true,last_seen_at:now,models:['groq/model']};
test('route-admission fallback separates chat routes from workforce-only routes',()=>{
 const report=groundedProviders(admission([row('groq',1),workforce]),null,now,null,providers,{overview:true});
 assert.match(report.brief,/1 provider selectable/);
 assert.match(report.brief,/1 additional provider for employee work only/);
 assert.match(report.brief,/Live chat availability is unverified/);
 assert.match(report.text,/Confirmed selectable models: 1/);
 assert.doesNotMatch(report.text,/Confirmed selectable models: 2/);
});
test('employee-only fallback cannot imply any chat model',()=>{
 const report=groundedProviders(admission([row('groq',0),workforce]),null,now,null,providers,{});
 assert.match(report.brief,/No current selectable route confirmed/);
 assert.match(report.brief,/employee work only/);
 assert.doesNotMatch(report.brief,/Available: Requesty/);
});
test('fresh catalog retains separate counts and exact provider focus',()=>{
 const data=admission([row('groq',1),workforce]);
 assert.match(groundedProviders(data,null,now,catalog,providers,{overview:true}).brief,/1 provider available for chat; 1 additional for employee work/);
 assert.match(groundedProviders(data,null,now,catalog,providers,{provider:'requesty'}).brief,/Requesty: public workforce only/);
});
test('STOP suppresses workforce-only availability claims',()=>{
 const result=groundedProviders(admission([workforce]),null,now,{...catalog,online:false,models:[],stopped:true},providers,{overview:true});
 assert.match(result.brief,/STOP active/);
 assert.doesNotMatch(result.brief,/additional provider/);
 assert.doesNotMatch(result.text,/selectable for employee work/);
});
test('contradictory chat catalog containing employee-only model rejects evidence',()=>{
 assert.throws(()=>groundedProviders(admission([workforce]),null,now,{...catalog,models:['requesty/model']},[...providers,['requesty','Requesty']],{}),/provider_snapshots_conflict/);
});
