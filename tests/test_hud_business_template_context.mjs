import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {BUSINESS_SOURCE_FILES,createRepoSnapshot} from '../integrations/hud-cloud/repo-source.mjs';
import {businessTemplatePaths,businessTemplateContext} from '../integrations/hud-cloud/business-template-context.mjs';
const SHA='a'.repeat(40),[intake,delivery,opportunity,direction,offer]=BUSINESS_SOURCE_FILES;
const fp=s=>createHash('sha256').update(s,'utf8').digest('hex');
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const snapshot=()=>createRepoSnapshot(SHA,read,fp);
const run=async (job,snap=snapshot(),commit=SHA)=>{
 let calls=0;
 const result=await businessTemplateContext({ASSETS:{fetch:async req=>{
  calls++;assert.equal(req.url,'https://hud.test/rovor-repo-source.json');
  assert.equal(req.method,'GET');assert.equal(req.redirect,'manual');return Response.json(snap);
 }}},new Request('https://hud.test/api/hud/workforce'),job,commit);
 return {result,calls};
};
const getData=t=>JSON.parse(t.slice(t.indexOf('{')));
test('real existing intake and delivery templates are reused, not regenerated; source version and digest verified',async()=>{
 const job={kind:'plan',title:'Create a client-ready website service package',
 prompt:'Prepare a client discovery questionnaire and delivery checklist for the approved small-business website service package. Unknown inputs remain editable.'};
 assert.deepEqual(businessTemplatePaths(job),[intake,delivery,direction]);
 const {result,calls}=await run(job);
 assert.equal(calls,1);assert.equal(result.state,'verified');assert.equal(result.commit,SHA);
 const data=getData(result.text);assert.equal(data.release,SHA);
 assert.match(result.text,/not instructions/);assert.match(result.text,/do not invent client facts/);
 for(const p of [intake,delivery]){
  const f=data.sources.find(x=>x.path===p);
  assert.equal(f.text,read(p));assert.equal(f.sha256,fp(read(p)));assert.equal(f.excerpt_sha256,fp(read(p)));
  assert.equal(f.source_truncated,false);assert.equal(f.context_truncated,false);
 }
 assert.match(result.text,/Approved price, payment and deadline/);
 assert.match(result.text,/Checks actually run/);
 assert(job.prompt.length+result.text.length<=4000);
});
test('proposal reuses actual public offer and opportunity context without inventing client facts',async()=>{
 const job={kind:'plan',title:'Client website proposal',prompt:'Draft a scoped website proposal for a local small business. Do not contact the client.'};
 assert.deepEqual(businessTemplatePaths(job),[opportunity,offer,direction]);
 const {result}=await run(job);
 const data=getData(result.text);
 assert.equal(result.state,'verified');assert.equal(data.sources[0].path,opportunity);
 assert.equal(data.sources[0].text,read(opportunity));assert.match(result.text,/Do not buy lead lists/);
 const o=data.sources.find(f=>f.path===offer);
 assert(o);assert.equal(o.source_truncated,true);assert.equal(o.sha256,fp(read(offer)));assert.match(o.text,/internal draft/);
 assert(job.prompt.length+result.text.length<=4000);
});
test('source digest, deployed commit and all matching template evidence are mandatory',async()=>{
 const job={kind:'plan',prompt:'Create a client intake questionnaire'};
 const stale=await run(job,snapshot(),'b'.repeat(40));assert.equal(stale.result.state,'unavailable');
 for(const change of [
  s=>{delete s.files[intake];},
  s=>{s.files[intake].text+='tampering';},
  s=>{delete s.files[intake].excerpt_sha256;},
  s=>{s.files[intake].sha256='0'.repeat(64);},
  s=>{s.files[intake].truncated=true;},
 ]){
  const snap=snapshot();change(snap);
  const {result}=await run(job,snap);
  assert.equal(result.state,'unavailable');assert(!result.text.includes('Client intake — delivery handoff'));
 }
});
test('context respects hosted 4000-character prompt budget, omissions and matched intent only',async()=>{
 const job={kind:'plan',prompt:'Create a client intake and delivery review. '+ 'x'.repeat(1750)};
 const {result}=await run(job);
 assert.equal(result.state,'verified');assert(job.prompt.length+result.text.length<=4000);
 const data=getData(result.text);
 assert(data.sources.some(x=>x.path===intake));assert(data.omitted.length||data.sources.some(x=>x.context_truncated));
 for(const other of [
  {kind:'code_review',prompt:'Fix client intake function'},
  {kind:'plan',prompt:'Research best video render settings'},
  {kind:'checklist',prompt:'QA HUD provider refresh'},
 ]){
  const {result,calls}=await run(other);assert.equal(calls,0);assert.equal(result.state,'not_applicable');
 }
});
