import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../dashboard/command-center/native-v8-9/hud-chat.js',import.meta.url),'utf8');
const pack=vm.runInNewContext(src.slice(src.indexOf('  const ownerReplyText='),src.indexOf('  // Group only by explicit route prefixes'))+'\npackHostedConversation',{TextEncoder});
const model='groq/test';
const answer=content=>({role:'assistant',outcome:'complete',content});
const user=content=>({role:'user',content});
for(const body of ['x'.repeat(22000),'🎨'.repeat(8500),'"\n'.repeat(8500)]){
 test('keeps the third prompt and earlier questions across '+body.length+' characters',()=>{
  const history=[user('first'),answer('done'),user('second'),answer('start'+body+'end')];
  const original=JSON.stringify(history),current='  third?\n';
  const {messages,shortened}=pack(history,current,model);
  assert.equal(shortened,1);
  assert.deepEqual(Array.from(messages,m=>m.content).slice(0,3),['first','done','second']);
  assert.match(messages[3].content,/^start.*omitted.*end$/s);
  assert.equal(messages[3].content.isWellFormed(),true);
  assert.equal(messages.at(-1).content,current);
  assert.equal(JSON.stringify(history),original);
  assert(Buffer.byteLength(JSON.stringify({model,context:false,messages,confirm_send:'selected_hosted_provider_v1'}))<=28500);
 });
}
test('private failures, internal actions and unsent prompts stay out',()=>{
 const previous=[{...user('secret'),not_sent:true},{...answer('secret'),outcome:'failed'},answer(JSON.stringify({rovor_action:'secret',text:'x'.repeat(25000)}))];
 const result=pack(previous,'go',model);
 assert.doesNotMatch(JSON.stringify(result.messages),/secret|rovor_action/);
 assert.match(result.messages[0].content,/No additional work was started/);
});
test('29 messages maximum and no clipping of current input',()=>{
 const result=pack(Array.from({length:40},()=>answer('ok')),'a'.repeat(20000),model);
 assert.equal(result.messages.length,29);
 assert.equal(result.messages.at(-1).content.length,20000);
 assert.match(pack([],'a'.repeat(20001),model).error,/20,000/);
});
