import test from 'node:test';
import assert from 'node:assert/strict';
import {employeeNativeRequest,DELIVERY_LIMIT} from '../integrations/hud-cloud/native-code-tools.mjs';
import {providerRequest} from '../integrations/hud-cloud/railway-worker.mjs';

const other={route:'gemini/gemini-2.5-flash',provider:'gemini',actual_model:'gemini-2.5-flash'};
const groq={route:'groq/openai/gpt-oss-20b',provider:'groq',actual_model:'openai/gpt-oss-20b'};
const prompt='Create the complete worksheet.';
const build=(id,route)=>employeeNativeRequest({id,employee:'Gus',prompt},route);

test('written deliverables get room and are told the limit',async()=>{
 for(const id of ['gc-normal-job','rovor-creative-campaign-brief-20261228','gc-objective-'+'a'.repeat(40)]){
  const {request}=await build(id,other);
  assert.equal(request.max_tokens,4096,id);
  assert(request.messages[0].content.includes(DELIVERY_LIMIT),id);
  assert.deepEqual(request.messages[1],{role:'user',content:prompt});
 }
});
test('background GPT-OSS keeps its low-reasoning room from the worker',async()=>{
 const {request,mode}=await build('gc-normal-job',groq);
 const sent=providerRequest(groq,request,false,mode);
 assert.equal(sent.max_tokens,4096);
 assert.equal(sent.reasoning_effort,'low');
 assert(sent.messages[0].content.includes(DELIVERY_LIMIT));
});
test('reviews and exact patch jobs stay unchanged',async()=>{
 for(const id of ['wr-gc-normal-job','gc-patch-src-'+'d'.repeat(40)]){
  const {request}=await build(id,other);
  assert.equal(request.max_tokens,2048,id);
  assert(!request.messages[0].content.includes(DELIVERY_LIMIT),id);
 }
});
