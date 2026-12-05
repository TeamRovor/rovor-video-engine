import test from 'node:test';
import assert from 'node:assert/strict';
import {directProviderCatalog} from '../integrations/hud-cloud/direct-provider-catalog.mjs';

test('native OpenRouter discovery only advertises explicitly zero-priced free models', async () => {
 const rows = [
  {id:'example/numeric:free',pricing:{prompt:0,completion:0}},
  {id:'example/decimal:free',pricing:{prompt:'0.0000',completion:'0'}},
  {id:'example/boolean:free',pricing:{prompt:false,completion:0}},
  {id:'example/blank:free',pricing:{prompt:'',completion:0}},
  {id:'example/space:free',pricing:{prompt:0,completion:'   '}},
  {id:'example/underflow:free',pricing:{prompt:'1e-999',completion:0}},
  {id:'example/array:free',pricing:{prompt:[],completion:0}},
  {id:'example/missing:free',pricing:{prompt:0}},
  {id:'example/paid:free',pricing:{prompt:'0.001',completion:0}},
  {id:'example/no-free-suffix',pricing:{prompt:0,completion:0}}
 ];
 const calls=[];
 const send=async (url, options)=>{
  calls.push([url,options.method]);
  return Response.json(url.endsWith('/key')?{data:{free_model_daily_requests:{used:1,limit:50,remaining:49}}}:{data:rows});
 };
 const actual=await directProviderCatalog({OPENROUTER_API_KEY:'synthetic-test-key-only'},'openrouter',send);
 assert.equal(actual.status,'catalog_received');
 assert.deepEqual(actual.models,['example/numeric:free','example/decimal:free']);
 assert.deepEqual(actual.free_model_daily_requests,{used:1,limit:50,remaining:49});
 assert.deepEqual(calls,[['https://openrouter.ai/api/v1/key','GET'],['https://openrouter.ai/api/v1/models','GET']]);
 assert.equal(actual.siteD1,false);
});
