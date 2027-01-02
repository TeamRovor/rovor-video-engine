import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeDirectReceiptEnvelope,parseNativeDirectReceipt,DIRECT_NATIVE_FORMAT} from '../integrations/hud-cloud/native-direct-source.mjs';

const path='dashboard/command-center/native-v8-9/hud-mobile.css';
const canonical=JSON.stringify({path});
const callId='call_fixture';
const doc=raw=>({choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:[{type:'function',id:callId,function:{name:'read_repo_excerpt',arguments:raw}}]}}]});
const envelope={format:DIRECT_NATIVE_FORMAT,id:callId,name:'read_repo_excerpt',arguments:{path}};

test('valid literal path and ordinary JSON structural whitespace preserve exact receipt',()=>{
 for(const raw of [canonical,' { "path" : '+JSON.stringify(path)+' } ','\t{\r\n"path"\t:\n'+JSON.stringify(path)+'\r\n}\t']){
  const result=nativeDirectReceiptEnvelope(doc(raw),path);
  assert.deepEqual(result,envelope);
  assert.deepEqual(parseNativeDirectReceipt(JSON.stringify(result),path),envelope);
 }
});
test('wrong literal paths and non-JSON whitespace fail closed',()=>{
 for(const ch of [' ','\t','\n','\r','\u00a0','\u2003','\u2028','\u2029']){
  assert.equal(nativeDirectReceiptEnvelope(doc(canonical.replace('hud-mobile','hud'+ch+'-mobile')),path),null,JSON.stringify(ch));
 }
 for(const raw of ['\u00a0'+canonical,canonical+'\u2028',canonical+'\u2029',canonical.replace('"path"','"pa th"'),canonical.replace('hud-mobile','hud-mobile-other')]){
  assert.equal(nativeDirectReceiptEnvelope(doc(raw),path),null,JSON.stringify(raw));
 }
});
test('extra or duplicate keys, malformed JSON and incorrect argument types reject',()=>{
 for(const raw of [JSON.stringify({path,extra:true}),'{"path":"other","path":'+JSON.stringify(path)+'}', '{"path":'+JSON.stringify(path)+',"path":'+JSON.stringify(path)+'}',canonical.slice(0,-1),canonical+'{}','{"path":1}',JSON.stringify([path]),'{"path":null}',canonical.replace('native-v8-9','native\\u002dv8-9')]){
  assert.equal(nativeDirectReceiptEnvelope(doc(raw),path),null,raw);
 }
});
test('tool choice and finish shape checks remain intact',()=>{
 for(const alter of [
  x=>{x.choices[0].finish_reason='stop';},x=>{x.choices[0].message.role='user';},
  x=>{x.choices[0].message.content='not a tool';},x=>{x.choices[0].message.function_call={};},
  x=>{x.choices[0].message.tool_calls.push(x.choices[0].message.tool_calls[0]);},
  x=>{x.choices[0].message.tool_calls[0].function.name='other';},
  x=>{x.choices[0].message.tool_calls[0].id='bad id';},
  x=>{x.choices.push(x.choices[0]);}
 ]){
  const x=doc(canonical);alter(x);assert.equal(nativeDirectReceiptEnvelope(x,path),null);
 }
 assert.equal(nativeDirectReceiptEnvelope(doc(canonical),'other'),null);
});
