import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifiedDiscoverySourceCandidate as candidate} from '../integrations/hud-cloud/verified-discovery-source-map.mjs';

const NOW=1800000000000,REPO='TeamRovor/rovor-video-engine',MAIN='main';
const SHA='a'.repeat(40),PATH='dashboard/command-center/native-v8-9/example.mjs';
const hash=(name,data)=>createHash(name).update(data).digest('hex');
const blob=s=>hash('sha1',Buffer.concat([Buffer.from('blob '+Buffer.byteLength(s)+'\0'),Buffer.from(s)]));
const buildRule=(before='function example(){\n return stale;\n}')=>({
 id:'reviewed-product-finding-v1:'+JSON.stringify([PATH,before]),
 check:'example-regression-v1',path:PATH,find:before.split('\n')[0],
 ...(before.includes('\n')?{endFind:before.split('\n').at(-1)}:{}),expectedBefore:before
});
const session=rule=>hash('sha256',rule.id);
function fixture(){
 const rule=buildRule(),identity=session(rule),content='// café\n'+rule.expectedBefore+'\n';
 return {now:NOW,observation:{kind:'verified_main_check_failure_v1',repository:REPO,branch:MAIN,head_repository:REPO,
   workflow_id:81,workflow_path:'.github/workflows/specific-test.yml',event:'workflow_run',run_id:100,run_attempt:1,
   job_id:1001,check_run_id:1002,job_key:'product-test',check_key:'known-regression',failure_key:'specific-assertion-v1',
   head_sha:SHA,current_main_sha:SHA,status:'completed',conclusion:'failure',check_conclusion:'failure',
   latest_comparable_run_id:100,latest_comparable_run_attempt:1,latest_comparable_status:'completed',latest_comparable_conclusion:'failure',
   observed_at:NOW-20,completed_at:NOW-1000},
  registrations:[{repository:REPO,workflow_id:81,workflow_path:'.github/workflows/specific-test.yml',event:'workflow_run',
    job_key:'product-test',check_key:'known-regression',failure_key:'specific-assertion-v1',
    rule_check:rule.check,rule_session_sha256:identity}],rules:[rule],
  source:{repository:REPO,branch:MAIN,commit_sha:SHA,path:PATH,content,blob_sha:blob(content)},
  standing:{repository:REPO,branch:MAIN,current_main_sha:SHA,path:PATH,standing_active:true,stop_open:true,
    public_source_authorized:true,observed_at:NOW-10,approved_at:NOW-10000,expires_at:NOW+1000},
  attempts:{kind:'reviewed_product_session_sha256',complete:true,observed_at:NOW-1,queried_session_sha256:identity,session_present:false}};
}
function replaceSource(f,content){f.source.content=content;f.source.blob_sha=blob(content);}
test('exact failing current check maps only to the existing registered source session',async()=>{
 const f=fixture(),out=await candidate(f);
 assert.deepEqual(out,{kind:'verified_discovery_source_candidate_v1',repository:REPO,branch:MAIN,
   rule_check:f.rules[0].check,session_sha256:session(f.rules[0]),path:PATH,commit_sha:SHA,blob_sha:f.source.blob_sha});
 assert(Object.isFrozen(out));
 const rendered=JSON.stringify(out);
 for(const value of [f.rules[0].id,f.rules[0].expectedBefore,f.source.content,f.observation.failure_key])
   assert(!rendered.includes(value));
});
test('untrusted, stale, future, ambiguous, superseded or wrong exact metadata fails closed',async()=>{
 for(const [key,value] of Object.entries({kind:'review',repository:'other/repo',head_repository:'other/repo',branch:'dev',
   workflow_id:82,workflow_path:'.github/workflows/other.yml',event:'pull_request',run_id:99,run_attempt:2,
   job_id:0,check_run_id:'1002',job_key:'other-job',check_key:'other-check',failure_key:'generic-observe',
   head_sha:'b'.repeat(40),current_main_sha:'b'.repeat(40),status:'in_progress',conclusion:'success',
   check_conclusion:'cancelled',latest_comparable_run_id:101,latest_comparable_run_attempt:2,
   latest_comparable_status:'in_progress',latest_comparable_conclusion:'success',observed_at:NOW+1,completed_at:NOW+1})){
  const f=fixture();f.observation[key]=value;assert.equal(await candidate(f),null,key);
 }
 const stale=fixture();stale.observation.observed_at=NOW-120001;assert.equal(await candidate(stale),null);
 const old=fixture();old.observation.completed_at=NOW-36*3600000-1;assert.equal(await candidate(old),null);
 const unregistered=fixture();unregistered.registrations=[];assert.equal(await candidate(unregistered),null);
 const duplicate=fixture();duplicate.registrations.push({...duplicate.registrations[0]});assert.equal(await candidate(duplicate),null);
 const wrong=fixture();wrong.registrations[0].rule_session_sha256='b'.repeat(64);assert.equal(await candidate(wrong),null);
});
test('standing approval, current repository/path/SHA and independently hashed blob are required',async()=>{
 for(const [key,value] of Object.entries({repository:'other/repo',branch:'dev',current_main_sha:'b'.repeat(40),
   path:'other-file.mjs',standing_active:false,stop_open:false,public_source_authorized:false,
   observed_at:NOW-120001,approved_at:NOW+1,expires_at:NOW})){
  const f=fixture();f.standing[key]=value;assert.equal(await candidate(f),null,key);
 }
 for(const [key,value] of Object.entries({repository:'other/repo',branch:'dev',commit_sha:'b'.repeat(40),
   path:'../other.mjs',blob_sha:'b'.repeat(40),content:null})){
  const f=fixture();f.source[key]=value;assert.equal(await candidate(f),null,key);
 }
 const altered=fixture();altered.source.content+='// unrelated change';assert.equal(await candidate(altered),null);
 const oversized=fixture();replaceSource(oversized,oversized.source.content+'é'.repeat(150001));assert.equal(await candidate(oversized),null);
});
test('unique original exact whole-line anchor is required; changed, duplicated or resolved source is rejected',async()=>{
 const f=fixture(),before=f.rules[0].expectedBefore;
 for(const content of ['already fixed\n',before.replace('stale','new'),before+'\n'+before,
   '// prefix '+before+'\n',before+'\n// function example(){\n',before+'\n// }\n']){
  const g=fixture();replaceSource(g,content);assert.equal(await candidate(g),null,content.slice(0,60));
 }
 const resolved=fixture();resolved.rules[0].resolvedFind='// corrected';replaceSource(resolved,before+'\n// corrected\n');
 assert.equal(await candidate(resolved),null);
 const wrongRule=fixture();wrongRule.rules[0].id='changed';assert.equal(await candidate(wrongRule),null);
 const ambiguous=fixture();ambiguous.rules.push({...ambiguous.rules[0]});assert.equal(await candidate(ambiguous),null);
});
test('immutable history blocks previous attempts regardless of run, commit or unrelated source changes',async()=>{
 const f=fixture(),first=await candidate(f);
 f.observation.run_id=101;f.observation.latest_comparable_run_id=101;f.observation.job_id=2001;f.observation.check_run_id=2002;
 const sha='c'.repeat(40);f.observation.head_sha=sha;f.observation.current_main_sha=sha;
 f.source.commit_sha=sha;f.standing.current_main_sha=sha;
 replaceSource(f,'// unrelated addition\n'+f.source.content);
 const second=await candidate(f);
 assert.equal(second.session_sha256,first.session_sha256);
 assert.notEqual(second.blob_sha,first.blob_sha);
 f.attempts.session_present=true;assert.equal(await candidate(f),null);
 f.attempts.session_present=false;f.attempts.complete=false;assert.equal(await candidate(f),null);
 f.attempts.complete=true;f.attempts.queried_session_sha256='b'.repeat(64);assert.equal(await candidate(f),null);
 f.attempts.queried_session_sha256=first.session_sha256;f.attempts.observed_at=NOW-120001;assert.equal(await candidate(f),null);
});
test('new anchor revision requires explicit updated maintainer mapping; same anchor reintroduction is never replayed',async()=>{
 const f=fixture(),old=session(f.rules[0]),changed=buildRule('function example(){\n return changedButStillDefective;\n}');
 f.attempts.session_present=true;f.rules=[changed];replaceSource(f,changed.expectedBefore+'\n');
 assert.equal(await candidate(f),null,'old registered revision cannot map to a changed anchor');
 f.registrations[0].rule_session_sha256=session(changed);
 f.attempts.queried_session_sha256=session(changed);f.attempts.session_present=false;
 assert.equal((await candidate(f)).session_sha256,session(changed));
 f.rules=[buildRule()];f.registrations[0].rule_session_sha256=old;f.attempts.queried_session_sha256=old;f.attempts.session_present=true;replaceSource(f,f.rules[0].expectedBefore+'\n');
 assert.equal(await candidate(f),null,'same anchor and immutable attempt remains blocked');
});
test('a protected one-line rule uses exact whole-line source matching',async()=>{
 const f=fixture(),rule=buildRule('const enabled = false;');
 f.rules=[rule];f.registrations[0].rule_session_sha256=session(rule);f.attempts.queried_session_sha256=session(rule);
 replaceSource(f,'// source\n'+rule.expectedBefore+'\n');assert.equal((await candidate(f)).session_sha256,session(rule));
 replaceSource(f,'// source\n'+rule.expectedBefore+' // changed\n');assert.equal(await candidate(f),null);
});
test('protected registry anchor uses exactly the gateway ledger identity (fixture proof, not live failure)',async()=>{
 const {VERIFIED_SOURCE_FINDINGS}=await import('../integrations/hud-cloud/verified-source-findings.mjs');
 const entry=VERIFIED_SOURCE_FINDINGS.find(x=>x.check==='provider-employee-model-navigation-v1');
 assert(entry,'protected regression fixture remains registered');
 const lines=entry.before.split('\n');
 const rule={...buildRule(entry.before),id:'reviewed-product-finding-v1:'+JSON.stringify([entry.path,entry.before]),
  path:entry.path,check:entry.check,find:lines[0],endFind:lines.at(-1)};
 const f=fixture();f.rules=[rule];f.registrations[0].rule_check=rule.check;f.registrations[0].rule_session_sha256=session(rule);f.attempts.queried_session_sha256=session(rule);
 f.source.path=rule.path;f.standing.path=rule.path;replaceSource(f,entry.before+'\n');
 const out=await candidate(f);assert.equal(out.session_sha256,session(rule));assert.equal(out.path,entry.path);
});
test('actual authorized HUD chat source uses existing path-specific byte cap; other paths do not',async()=>{
 const {readFileSync}=await import('node:fs');
 const path='dashboard/command-center/native-v8-9/hud-chat.js';
 const actual=readFileSync(new URL('../'+path,import.meta.url),'utf8');
 // Fixture-only registration of an exact unique current source line; no claim
 // that this line is defective or a real workflow supports this mapping.
 const before=actual.split('\n').find(line=>/^\s*(?:import|const) /.test(line)&&line.length>15&&line.length<1000&&actual.split(line).length===2);
 assert(before,'exact single-line source fixture');
 const rule={...buildRule(before),id:'reviewed-product-finding-v1:'+JSON.stringify([path,before]),path};
 const f=fixture();f.rules=[rule];f.registrations[0].rule_session_sha256=session(rule);
 f.attempts.queried_session_sha256=session(rule);f.source.path=path;f.standing.path=path;replaceSource(f,actual);
 assert.equal((await candidate(f))?.blob_sha,blob(actual),'actual authorized source is not excluded by generic cap');
 const bytes=Buffer.byteLength(actual);assert(bytes<=400000);
 const atCap=actual+' '.repeat(400000-bytes);replaceSource(f,atCap);assert.equal((await candidate(f))?.blob_sha,blob(atCap));
 replaceSource(f,atCap+' ');assert.equal(await candidate(f),null,'400001 bytes rejected for chat');
 const other=fixture(),nonChat=other.source.content+' '.repeat(300001-Buffer.byteLength(other.source.content));
 replaceSource(other,nonChat);assert.equal(await candidate(other),null,'generic 300001 byte source remains rejected');
});
