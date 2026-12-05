import test from 'node:test';
import assert from 'node:assert/strict';
import {directProviderCatalog} from '../integrations/hud-cloud/direct-provider-catalog.mjs';

const env={OPENROUTER_API_KEY:'x'.repeat(40)};
const model=(id,prompt,completion)=>({id:id+':free',pricing:{prompt,completion}});
test('native OpenRouter catalog only accepts explicit literal zero prices',async()=>{
 const malformed=[false,true,'',' ','0x0','0e0','1e-9999',[],[0],{},null,undefined,'0.0001',-1];
 const rows=[model('valid/text','0','0.000'),model('valid/number',0,0),
  ...malformed.flatMap((value,i)=>[
   model('invalid/prompt-'+i,value,0),model('invalid/completion-'+i,0,value)
  ])];
 const calls=[];
 const result=await directProviderCatalog(env,'openrouter',async(url,opts)=>{
  calls.push(url);
  assert.equal(opts.method,'GET');
  assert.equal(opts.redirect,'manual');
  assert.equal(opts.headers.Authorization,'Bearer '+env.OPENROUTER_API_KEY);
  if(url.endsWith('/key'))return Response.json({data:{}});
  return Response.json({data:rows});
 });
 assert.deepEqual(calls,['https://openrouter.ai/api/v1/key','https://openrouter.ai/api/v1/models']);
 assert.equal(result.status,'catalog_received');
 assert.deepEqual(result.models,['valid/text:free','valid/number:free']);
 assert.equal(result.free_model_daily_requests,undefined);
});
