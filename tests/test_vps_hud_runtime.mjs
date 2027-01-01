import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import application from '../integrations/hud-cloud/worker.mjs';
import {openHudDatabase} from '../integrations/hud-cloud/vps-runtime/sqlite-d1.mjs';
import {createVpsHudRuntime} from '../integrations/hud-cloud/vps-runtime/runtime.mjs';
const fixture='test-only-'.repeat(5),employee='https://employees.rovordigital.com',canonical='https://rovor-hud-telemetry.rovordigital.workers.dev';
const schema=readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8');
test('existing application handles real workforce status locally; direct employee origin denies private service routes',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'hud-runtime-')),file=join(dir,'hud.sqlite');const setup=openHudDatabase(file,{initialize:true});setup.exec(schema);setup.close();
 const runtime=createVpsHudRuntime({application,environment:{HUD_READER_TOKEN:fixture,HUD_WRITER_TOKEN:'writer-'+fixture},filename:file,edgeSecret:fixture});
 t.after(async()=>{await runtime.close();rmSync(dir,{recursive:true,force:true});});
 const p='/api/hud/workforce/status';
 const anonymous=await runtime.fetchEmployee(new Request(employee+p));assert.equal(anonymous.status,401);
 const signed=await runtime.fetchEmployee(new Request(employee+p,{headers:{Cookie:'rovor_hud_reader='+fixture}}));assert.equal(signed.status,200,await signed.clone().text());const body=await signed.json();assert.equal(body.enabled,false);assert.equal(signed.headers.get('Cache-Control'),'private, no-store, max-age=0');
 const denied=await runtime.fetchEmployee(new Request(employee+'/api/hud/workforce/hosted/policy',{method:'POST',headers:{Origin:employee,Authorization:'Bearer writer-'+fixture},body:'{}'}));assert.equal(denied.status,403);
 const internal=await runtime.fetchInternal(new Request(canonical+p,{headers:{Authorization:'Bearer '+fixture}}));assert.equal(internal.status,200,await internal.clone().text());
});

test('only the authoritative runtime grants the large packet capability, not request metadata',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'hud-packet-runtime-')),file=join(dir,'hud.sqlite');const setup=openHudDatabase(file,{initialize:true});setup.exec(schema);setup.close();
 const runtime=createVpsHudRuntime({application:{fetch:(_request,env)=>Response.json({capacity:env.ROVOR_VPS_PACKET_CAPACITY===true})},environment:{ROVOR_VPS_PACKET_CAPACITY:false},filename:file,edgeSecret:fixture});
 t.after(async()=>{await runtime.close();rmSync(dir,{recursive:true,force:true});});
 const r=await runtime.fetchEmployee(new Request(employee+'/api/hud/projects/delivery-packet',{headers:{'X-ROVOR-VPS-Packet-Capacity':'false'}}));assert.deepEqual(await r.json(),{capacity:true});
});

test('authoritative VPS restores its existing configured read-only discovery, explicit false remains off',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'hud-discovery-runtime-')),file=join(dir,'hud.sqlite');const setup=openHudDatabase(file,{initialize:true});setup.exec(schema);setup.close();
 const configured={ROVOR_GITHUB_APP_ID:'123',ROVOR_GITHUB_INSTALLATION_ID:'456',ROVOR_GITHUB_APP_PRIVATE_KEY:'-----BEGIN PRIVATE KEY-----\n'+'A'.repeat(600)+'\n-----END PRIVATE KEY-----'};
 for(const [environment,want] of [[configured,'true'],[{...configured,ROVOR_NATIVE_DISCOVERY_ENABLED:'false'},'false'],[{},'absent']]){
  const runtime=createVpsHudRuntime({application:{fetch:(_request,env)=>Response.json({enabled:env.ROVOR_NATIVE_DISCOVERY_ENABLED??'absent'})},environment,filename:file,edgeSecret:fixture});
  assert.equal((await(await runtime.fetchEmployee(new Request(employee+'/api/hud/workforce/native-discovery'))).json()).enabled,want);await runtime.close();
 }
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
});

test('VPS scheduling starts core application without contacting optional remote artwork readiness',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'hud-artwork-cron-')),file=join(dir,'hud.sqlite');const setup=openHudDatabase(file,{initialize:true});setup.exec(schema);setup.close();
 let requests=0,called=0;
 t.mock.method(globalThis,'fetch',async()=>{requests++;throw Error('optional artwork unavailable');});
 const runtime=createVpsHudRuntime({application:{fetch:()=>new Response(),scheduled:(event,env)=>{
  called++;assert.equal(event.scheduledTime,1000);assert.equal(env.ROVOR_VPS_ARTWORK_BRIDGE,true);assert.equal(env.AI.ready,false);return {status:'completed'};
 }},environment:{ROVOR_ARTWORK_ENABLED:'1',ROVOR_ARTWORK_ACCOUNT_SHA256:'a'.repeat(64)},filename:file,edgeSecret:fixture});
 t.after(async()=>{await runtime.close();rmSync(dir,{recursive:true,force:true});});
 assert.deepEqual(await runtime.scheduled({scheduledTime:1000}),{status:'completed'});
 assert.equal(called,1);assert.equal(requests,0);
});
