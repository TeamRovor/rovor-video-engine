import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {exactModelUsage,hostedCatalog,fitModelDetail,catalogChunks,hostedCounts,connectionInventory} from '../integrations/hud-cloud/omniroute-door.mjs';
import {modelDetail,assembleCatalog,hostedUsageSnapshot,usageScreen,exactHostedLimits} from '../integrations/hud-cloud/omniroute-access.mjs';
const NOW=Date.parse('2026-12-22T07:00:00Z');
const row=(id,model,status,input,output)=>({id,model,status,provider:'groq',connectionId:'internal-id',path:'/v1/chat/completions',tokens:{in:input,out:output},requestedModel:'not-the-actual-model',apiKeyId:'not-for-export',account:'do-not-export'});
const raw=[row('a','model-a',200,2,7),row('b','model-a-high',429,0,0),row('c','model-a',201,4,6)];
const totals={count:3,inputTokens:6,outputTokens:13};
test('exact model grouping does not conflate requested aliases, similarly named IDs or raw fields',()=>{
 const result=exactModelUsage(raw,totals,2,'groq','internal-id');
 assert.deepEqual(result,{coverage:'complete',models:[
  {id:'model-a',calls:2,ok:2,input_tokens:6,output_tokens:13},
  {id:'model-a-high',calls:1,ok:0,input_tokens:0,output_tokens:0}]});
 assert.doesNotMatch(JSON.stringify(result),/internal-id|not-for-export|do-not-export|not-the-actual-model/);
});
test('exact model evidence rejects incomplete, mixed or malformed reports, ignores verified in-memory extras',()=>{
 for(const rows of [raw.slice(0,2),[...raw.slice(0,2),raw[0]],
  [...raw.slice(0,2),{...raw[2],connectionId:'other'}],
  [...raw.slice(0,2),{...raw[2],path:'/api/providers/test'}],
  [...raw.slice(0,2),{...raw[2],model:'<unsafe>'}],
  [...raw.slice(0,2),{...raw[2],active:true}]])assert.equal(exactModelUsage(rows,totals,2,'groq','internal-id'),null);
 assert.equal(exactModelUsage(raw,{...totals,inputTokens:7},2,'groq','internal-id'),null);
 assert.equal(exactModelUsage(raw,totals,3,'groq','internal-id'),null);
 assert.deepEqual(exactModelUsage([...raw,{...raw[0],id:'transient',completed:true}],totals,2,'groq','internal-id'),exactModelUsage(raw,totals,2,'groq','internal-id'));
 assert.deepEqual(exactModelUsage([],{count:0,inputTokens:0,outputTokens:0},0,'groq','internal-id'),{coverage:'complete',models:[]});
});
test('catalog exposes validated IDs only, never promotes a conflicting free tag or hides partial coverage',()=>{
 const result=hostedCatalog({catalog:{groq:{models:[{id:'gr/a',free:true,type:'chat',secret:'hidden'},
  {id:'gr/a',free:false},{id:'gr/b',free:true},{id:'gr/image',type:'image'},{id:'<invalid>'}]}}},'groq');
 assert.deepEqual(result,{reported:2,complete:false,models:[{id:'gr/a',free_tag:false},{id:'gr/b',free_tag:true}]});
 const large={at:NOW,provider:'groq',usage:{coverage:'complete',models:[]},catalog:{reported:1600,complete:true,models:Array.from({length:1600},(_,i)=>({id:'gr/model-'+i+'-'.repeat(45),free_tag:false}))}};
 const limited=fitModelDetail(large);
 assert.equal(limited.catalog.complete,false);assert.equal(limited.catalog.reported,1600);
 assert(new TextEncoder().encode(JSON.stringify(limited)).length<=26000);
});
test('hosted gateway uses one bounded exact row query and separately reads configured catalog, never inference',async()=>{
 const paths=[];
 const read=async p=>{paths.push(p);
   if(p==='/api/providers')return {connections:[{provider:'groq',id:'internal-id',isActive:true}]};
   if(p==='/api/models/catalog?configuredOnly=1')return {catalog:{groq:{models:[{id:'gr/model-a',free:true}]}}};
   if(p==='/api/usage/internal-id')return {quotas:{}};
   return {rows:raw,totals:p.includes('status=ok')?{...totals,count:2}:totals};
 };
 const report=await hostedCounts(read,()=>NOW,{includeModels:true});
 assert.deepEqual(report.rows,[{provider:'groq',calls:3,ok:2,tokens:19,limits:[]}]);
 assert.deepEqual(report.details[0].usage,exactModelUsage(raw,totals,2,'groq','internal-id'));
 assert.equal(report.details[0].catalog.models[0].id,'gr/model-a');
 assert(paths.some(p=>p.includes('excludeTests=1&limit=250'))&&paths.every(p=>/^\/api\/(?:providers|usage\/|models\/catalog)/.test(p)));
 assert.doesNotMatch(JSON.stringify(report),/internal-id|not-for-export|do-not-export/);
});
test('real connection inventory is independent from call history and strips all account metadata',async()=>{
 const input=[{provider:'groq',id:'private-1',isActive:true,apiKey:'secret'},{provider:'groq',id:'private-2',isActive:false,email:'hidden'},{provider:'gemini',id:'private-3',isActive:true},{provider:'mistral',id:'private-4'}];
 const inventory=connectionInventory(input);
 assert.equal(inventory.length,9);assert.deepEqual(inventory.find(x=>x.provider==='groq'),{provider:'groq',connection_count:2,enabled_count:1});
 assert.deepEqual(inventory.find(x=>x.provider==='mistral'),{provider:'mistral',connection_count:1,enabled_count:null});
 assert.deepEqual(inventory.find(x=>x.provider==='nvidia'),{provider:'nvidia',connection_count:0,enabled_count:0});
 assert.doesNotMatch(JSON.stringify(inventory),/private-|secret|hidden/);
 assert.equal(connectionInventory([...input,input[0]]),null);
 const report=await hostedCounts(async p=>{if(p==='/api/providers')return {connections:input};throw Error('usage unavailable');},()=>NOW);
 assert.deepEqual(report.rows,[]);assert.deepEqual(report.inventory,inventory);
});
test('multiple active accounts contribute exact provider call totals, never combined quotas or partial totals',async()=>{
 const ids=['private-1','private-2'];let fail=false,askedQuota=false;
 const read=async p=>{
  if(p==='/api/providers')return {connections:ids.map(id=>({provider:'groq',id,isActive:true}))};
  if(p.startsWith('/api/usage/')&&!p.includes('call-logs')){askedQuota=true;return {quotas:{}};}
  const id=ids.find(x=>p.includes('connectionId='+x));
  if(!id||fail&&id===ids[1])throw Error('not available');
  const rows=[{...row(id,'same-model',200,3,4),connectionId:id}];
  return {rows,totals:{count:1,inputTokens:3,outputTokens:4}};
 };
 const report=await hostedCounts(read,()=>NOW,{includeModels:true});
 assert.deepEqual(report.rows,[{provider:'groq',calls:2,ok:2,tokens:14,limits:[]}]);
 assert.deepEqual(report.details[0].usage,{coverage:'complete',models:[{id:'same-model',calls:2,ok:2,input_tokens:6,output_tokens:8}]});
 assert.equal(askedQuota,false);assert.equal(report.inventory.find(x=>x.provider==='groq').enabled_count,2);
 fail=true;const partial=await hostedCounts(read,()=>NOW,{includeModels:true});
 assert.deepEqual(partial.rows,[]);assert.equal(partial.inventory.find(x=>x.provider==='groq').connection_count,2);
});
function dbFixture(){
 const sql=new DatabaseSync(':memory:');sql.exec(fs.readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 return {prepare(query){const stmt=sql.prepare(query);let args=[];const api={bind(...a){args=a;return api},async first(){return stmt.get(...args)||null},async all(){return {results:stmt.all(...args)}},async run(){return {meta:{changes:Number(stmt.run(...args).changes)}}}};return api;}};
}
test('inventory-only readback proves configured counts without false zero usage or leaked account details',async()=>{
 const db=dbFixture(),inventory=connectionInventory([{id:'private',provider:'groq',isActive:true}]).map(x=>({...x,secret:'not-for-export'}));
 const {hostedReport}=await import('../integrations/hud-cloud/omniroute-access.mjs');
 const clean=hostedReport({at:NOW,rows:[],inventory},NOW);
 assert(clean);assert.doesNotMatch(JSON.stringify(clean),/private|not-for-export/);
 assert.equal(hostedReport({at:NOW,rows:[],inventory:[...inventory.slice(0,8),inventory[0]]},NOW),null);
 db.prepare('INSERT INTO hud_omni_hosted(id,observed_at,report) VALUES(1,?,?)').bind(NOW,JSON.stringify(clean)).run();
 const readback=await hostedUsageSnapshot(db,NOW);
 assert.equal(readback.observed_at,NOW);assert.deepEqual(readback.providers,[]);
 assert.equal(readback.connection_inventory.find(x=>x.provider==='groq').enabled_count,1);
 const page=await (await usageScreen(db,null,NOW,'cloud')).text();
 assert.match(page,/1 of 9 configured providers/);assert.match(page,/No hosted call log available/);assert.doesNotMatch(page,/0 model calls · 0 tokens across reported connections/);
});
test('only same observation and provider model details persist through the existing private gateway channel',async()=>{
 const db=dbFixture(),credential='c'.repeat(64),pin=createHash('sha256').update(credential).digest('hex'),origin='https://test-models.up.railway.app';
 const code=fs.readFileSync(new URL('../integrations/hud-cloud/omniroute-access.mjs',import.meta.url),'utf8').replace(/const verifier = '[a-f0-9]{64}'/,"const verifier = '"+pin+"'");
 const {channel}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 const send=(data,key=credential,from=origin)=>channel(new Request('https://hud.example/api/hud/omniroute/console-channel',{method:'POST',headers:{Authorization:'Bearer '+key},body:JSON.stringify({...data,origin:from})}),db,NOW,r=>r.json());
 assert.equal((await send({action:'register',healthy:true})).status,204);
 const parent={provider:'groq',calls:3,ok:2,tokens:19,limits:[]};
 assert.equal((await send({action:'hosted',data:{at:NOW,rows:[parent]}})).status,204);
 const data={at:NOW,provider:'groq',usage:exactModelUsage(raw,totals,2,'groq','internal-id'),catalog:{reported:1,complete:true,models:[{id:'gr/model-a',free_tag:true,secret:'not-for-export'}]}};
 assert.equal(modelDetail({...data,at:NOW-1},parent,NOW),null);
 assert.equal((await send({action:'hosted-models',data},'a'.repeat(64))).status,401);
 assert.equal((await send({action:'hosted-models',data},credential,'https://wrong-origin.up.railway.app')).status,403);
 assert.equal((await send({action:'hosted-models',data:{...data,at:NOW-1}})).status,422);
 assert.equal((await send({action:'hosted-models',data:{...data,usage:{coverage:'complete',models:[]}}})).status,422);
 assert.equal((await send({action:'hosted-models',data})).status,204);
 const result=await hostedUsageSnapshot(db,NOW);assert.equal(result.model_details.length,1);assert.equal(result.model_details[0].usage.models.length,2);
 let summaryReads=0;
 const summary=await hostedUsageSnapshot({...db,prepare(q){summaryReads++;assert(!q.includes('hud_omni_models')&&!q.includes('hud_omni_model_catalog_parts'));return db.prepare(q);}},NOW,false);
 assert.equal(summaryReads,1);assert.equal(summary.detail_mode,'summary');assert.deepEqual(summary.model_details,[]);
 assert.deepEqual(summary.providers,result.providers);assert.equal(summary.observed_at,result.observed_at);

 assert.doesNotMatch(JSON.stringify(result),/not-for-export|internal-id/);
 const html=await (await usageScreen(db,null,NOW,'cloud')).text();
 assert.match(html,/model-a-high/);assert.match(html,/gr\/model-a/);assert.match(html,/Per-model allowance unknown/);
 // Old detail cannot be blended with a newer aggregate read.
 await db.prepare('UPDATE hud_omni_hosted SET observed_at=?,report=? WHERE id=1').bind(NOW+1,JSON.stringify({at:NOW+1,rows:[parent]})).run();
 assert.deepEqual((await hostedUsageSnapshot(db,NOW+1)).model_details,[]);
});

test('large provider catalogs reassemble completely from bounded chunks while missing chunks stay partial',async()=>{
 const provider='groq',at=NOW,catalog={reported:700,complete:true,models:Array.from({length:700},(_,i)=>({id:'gr/model-'+i+'-'.repeat(80),free_tag:false}))};
 const parts=catalogChunks(at,provider,catalog);
 assert(parts.length>1&&parts.every(p=>new TextEncoder().encode(JSON.stringify(p)).length<26000));
 assert.deepEqual(assembleCatalog([...parts].reverse(),at,provider,catalog.reported),catalog);
 assert.equal(assembleCatalog(parts.slice(1),at,provider,catalog.reported),null);
 assert.equal(assembleCatalog([parts[0],parts[0],...parts.slice(2)],at,provider,catalog.reported),null);
 const db=dbFixture(),credential='d'.repeat(64),pin=createHash('sha256').update(credential).digest('hex'),origin='https://catalog-tests.up.railway.app';
 const code=fs.readFileSync(new URL('../integrations/hud-cloud/omniroute-access.mjs',import.meta.url),'utf8').replace(/const verifier = '[a-f0-9]{64}'/,"const verifier = '"+pin+"'");
 const {channel}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 const send=data=>channel(new Request('https://private.example/api/hud/omniroute/console-channel',{method:'POST',headers:{Authorization:'Bearer '+credential},body:JSON.stringify({...data,origin})}),db,NOW,r=>r.json());
 await send({action:'register',healthy:true});
 await send({action:'hosted',data:{at,rows:[{provider,calls:0,ok:0,tokens:0,limits:[]}]}});
 const detail=fitModelDetail({at,provider,usage:{coverage:'complete',models:[]},catalog:{...catalog,models:[...catalog.models]}});
 assert.equal(detail.catalog.complete,false);
 assert.equal((await send({action:'hosted-models',data:detail})).status,204);
 assert.equal((await send({action:'hosted-catalog-part',data:{...parts[0],at:at-1}})).status,422);
 for(const part of parts.slice(0,-1))assert.equal((await send({action:'hosted-catalog-part',data:part})).status,204);
 assert.equal((await hostedUsageSnapshot(db,NOW)).model_details[0].catalog.complete,false);
 assert.equal((await send({action:'hosted-catalog-part',data:parts.at(-1)})).status,204);
 const full=(await hostedUsageSnapshot(db,NOW)).model_details[0].catalog;
 assert.deepEqual(full,catalog);
});

test('verified allowance display never renders unknown, estimated, stale or inconsistent gauges',async()=>{
 const db=dbFixture(),q={key:'requests_per_day',total:50,left:36,used:14,reset:null,currency:null};
 const hosted={at:NOW,rows:[{provider:'groq',calls:0,ok:0,tokens:0,limits:[q,{...q,key:'tokens_per_minute',left:37}]},{provider:'cloudflare-ai',calls:0,ok:0,tokens:0,limits:[{...q,key:'neurons'}]}]};
 assert.equal(exactHostedLimits(hosted,NOW).length,1);
 assert.equal(exactHostedLimits(hosted,NOW+900001).length,0);
 assert.equal(exactHostedLimits({...hosted,rows:[{...hosted.rows[0],limits:[{...q,reset:NOW}]}]},NOW).length,0);
 await db.prepare('INSERT INTO hud_omni_hosted(id,observed_at,report) VALUES(1,?,?)').bind(NOW,JSON.stringify(hosted)).run();
 const html=await (await usageScreen(db,null,NOW,'cloud')).text();
 assert.equal((html.match(/<meter /g)||[]).length,1);assert.match(html,/36 of 50 left/);
 assert.match(html,/Provider connections &amp; model catalog/);assert.doesNotMatch(html,/— calls|Estimated neurons/);
 const stale=await (await usageScreen(db,null,NOW+900001,'cloud')).text();
 assert.doesNotMatch(stale,/<meter /);assert.match(stale,/No current exact hosted allowance reported/);
});

test('saved history computes the exact input plus output token aggregate',async()=>{
 const db=dbFixture(),providers=['openrouter','groq','gemini','nvidia','cloudflare-ai','mistral','cohere','sambanova','huggingface'];
 const report={at:NOW,rows:providers.map(provider=>({provider,calls:3,ok:1,ti:1,too:2,daily:2,completed:1,dt:2})),meter:null};
 await db.prepare('INSERT INTO hud_omni_import(id,observed_at,report) VALUES(1,?,?)').bind(NOW,JSON.stringify(report)).run();
 const html=await (await usageScreen(db,null,NOW,'history')).text();
 assert.match(html,/27 model calls · 27 tokens/);
 assert.doesNotMatch(html,/— tokens/);
});

test('aggregate is saved before model scans and oversized accounts never read futile detailed logs',async()=>{
 const trace=[];let published=false;
 const huge={count:446,inputTokens:100,outputTokens:200},small={count:3,inputTokens:6,outputTokens:13};
 const read=async path=>{
  trace.push(path);
  if(path==='/api/providers')return {connections:[{provider:'groq',id:'huge',isActive:true},{provider:'gemini',id:'small',isActive:true}]};
  if(path.includes('/api/models/catalog'))return {catalog:{groq:{models:[{id:'groq/a',type:'chat'}]}}};
  if(path==='/api/usage/huge')return {quotas:{}};
  const q=new URL('https://fixture.invalid'+path).searchParams,large=q.get('connectionId')==='huge',t=large?huge:small;
  if(q.get('limit')==='250'){
   assert(published,'large detail scan must wait until the aggregate is durably saved');
   assert.equal(large,false,'known above-cap account must not request raw detail rows');
   return {rows:raw.map(x=>({...x,provider:'gemini',connectionId:'small'})),totals:small};
  }
  return {rows:[],totals:q.get('status')==='ok'?{...t,count:large?417:2}:t};
 };
 const result=await hostedCounts(read,()=>NOW,{includeModels:true,publishAggregate:async aggregate=>{
  assert.equal(aggregate.rows.find(x=>x.provider==='groq').calls,446);
  assert(!trace.some(x=>x.includes('limit=250')));published=true;return 204;
 }});
 assert.equal(result.publication,204);assert.equal(result.details.find(x=>x.provider==='groq').usage,null);
 assert.deepEqual(result.details.find(x=>x.provider==='gemini').usage,exactModelUsage(raw.map(x=>({...x,provider:'gemini',connectionId:'small'})),small,2,'gemini','small'));
 assert.equal(trace.filter(x=>x.includes('limit=250')).length,1);
});

test('changed detail counters cannot be attached to an earlier saved aggregate',async()=>{
 let aggregate=null;
 const read=async path=>{
  if(path==='/api/providers')return {connections:[{provider:'groq',id:'internal-id',isActive:true}]};
  if(path==='/api/usage/internal-id')return {quotas:{}};
  if(path.includes('/api/models/catalog'))return {catalog:{}};
  if(path.includes('limit=250')){assert(aggregate);return {rows:raw,totals:{...totals,count:4}};}
  return {rows:[],totals:path.includes('status=ok')?{...totals,count:2}:totals};
 };
 const result=await hostedCounts(read,()=>NOW,{includeModels:true,publishAggregate:async value=>{aggregate=value;return 204;}});
 assert.equal(aggregate.rows[0].calls,3);assert.equal(result.details[0].usage,null);
});
