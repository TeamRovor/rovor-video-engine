import {test} from 'node:test';
import assert from 'node:assert/strict';
import {groundedIntent,naturalUsageRefresh} from '../dashboard/command-center/native-v8-9/chat-read-intents.mjs';
const providers=[['Gemini','gemini'],['Google Gemini','gemini'],['Groq','groq'],['OpenRouter','openrouter'],['Open Router','openrouter'],['Cloudflare Workers AI','cloudflare'],['NVIDIA','nvidia'],['Mistral','mistral'],['Cohere','cohere'],['Samba Nova','sambanova'],['Hugging Face','huggingface'],['BazaarLink','bazaarlink'],['Kilo Gateway','kilo'],['Kilo','kilo'],['Requesty','requesty'],['CLōD','clodfree'],['clodfree','clodfree'],['OrcaRouter','orcafree']];
test('exact bare named quota and model requests use the existing authenticated read intents',()=>{
 for(const [name,id] of providers){
  assert.deepEqual(groundedIntent(name+' usage'),{kind:'capacity',providers:[id]},name);
  assert.deepEqual(groundedIntent(name+' models'),{kind:'providers',provider:id==='cloudflare'?'cloudflare-ai':id},name);
 }
});
test('explicit supplemental refresh commands keep existing exact provider scope',()=>{
 for(const [name,id] of providers.filter(([,id])=>['kilo','requesty','clodfree','orcafree'].includes(id))){
  assert.deepEqual(naturalUsageRefresh('refresh '+name+' allowance'),{kind:'capacity',providers:[id]},name);
  assert.deepEqual(naturalUsageRefresh('Could you recheck '+name+' rate limits?'),{kind:'capacity',providers:[id]},name);
  assert.equal(naturalUsageRefresh('What is my '+name+' quota?'),null,name);
 }
 assert.deepEqual(naturalUsageRefresh('refresh Gemini usage'),{kind:'capacity',providers:['gemini']});
});
test('not general capability advice, vague model requests, or negated/compound refresh commands',()=>{
 for(const q of ['Kilo models for beginners','which Groq model should I choose','what does Gemini model mean','compare Gemini and Groq','unknown provider usage','never refresh CLōD usage','refresh Kilo usage and change providers','refresh Kilo quota?']){
  assert.equal(naturalUsageRefresh(q),null,q);
 }
 assert.equal(groundedIntent('Kilo models for beginners'),null);
 assert.equal(groundedIntent('do not show Requesty models'),null);
 assert.equal(groundedIntent('which Groq model should I choose'),null);
});
