import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {compileReviewedWorkflow,findOwnerPassedProposals} from '../tools/cloud_workflow_proposal_bridge.mjs';
import {publishReviewed} from '../tools/publish_reviewed_workflow_proposals.mjs';

const id='gc-'+'a'.repeat(48);
const name='rovor-mobile-hud-regression';
const content=JSON.stringify({
 workflow_id:name,
 name:'ROVOR Mobile HUD Regression',
 description:'Check the existing ROVOR HUD phone drawer and cloud review security on demand',
 template:'node-test',
 tests:['tests/test_hud_mobile_drawer_stability.mjs','tests/test_hud_private_review_page.mjs'],
 schedule:'manual'
});
const sha=x=>createHash('sha256').update(x,'utf8').digest('hex');
const digest=sha(content);
const token='r'.repeat(40);
const ownerRow={id,task_id:'cloud-walter-workflow-factory-20261110',
 employee:'Walter',kind:'plan',state:'needs_review',actual_model:'gemini-3.5-flash-lite',
 human_review:'passed',reviewed_at:Date.now()-1000,output_sha256:digest};
const status=items=>({
 source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,
 site_review_ledger_synced:false,items
});
function http(items=[ownerRow],draftOverrides={}){
 const seen=[];
 const send=async(url,opts)=>{
  const path=new URL(url).pathname;
  seen.push({path,authorized:opts.headers.Authorization==='Bearer '+token});
  if(path==='/api/hud/workforce/status')return Response.json(status(items));
  if(path==='/api/hud/workforce/draft/'+id)
   return Response.json({id,state:'needs_review',human_review:'passed',
    output_sha256:digest,output:content,...draftOverrides});
  throw Error('unexpected_private_endpoint');
 };
 return {seen,send};
}
const env={
 GITHUB_REPOSITORY:'TeamRovor/rovor-video-engine',
 GITHUB_REF:'refs/heads/main',
 GITHUB_EVENT_NAME:'schedule',
 GITHUB_TOKEN:'g'.repeat(40),
 ROVOR_HUD_READER_TOKEN:token
};

test('scheduled workflow factory retries only safe transient private reads, not denial or GitHub writes',async()=>{
 let count=0;const waits=[];
 const recovered=await findOwnerPassedProposals({readerToken:token,pause:async ms=>waits.push(ms),send:async(_url,opts)=>{
  assert.equal(opts.method,'GET');count++;
  if(count===1)throw TypeError('transport');
  if(count===2)return new Response('temporary',{status:503});
  return Response.json(status([]));
 }});
 assert.deepEqual(recovered,[]);assert.equal(count,3);assert.deepEqual(waits,[500,1000]);
 count=0;await assert.rejects(findOwnerPassedProposals({readerToken:token,pause:async()=>assert.fail('must not retry 403'),send:async()=>{count++;return new Response('denied',{status:403});}}),/private_d1_http_403/);
 assert.equal(count,1);
 count=0;await assert.rejects(findOwnerPassedProposals({readerToken:token,pause:async()=>{},send:async()=>{count++;throw TypeError('transport');}}),/private_d1_transport_unavailable/);assert.equal(count,3);
});
test('owner-PASS model spec compiles only safe fixed GitHub Actions text',()=>{
 const plan=compileReviewedWorkflow(content,digest);
 assert.equal(plan.id,name);
 assert.equal(plan.schedule,'manual');
 assert.match(plan.yaml,/name: "ROVOR Mobile HUD Regression"/);
 assert.match(plan.yaml,/workflow_dispatch:/);
 assert.match(plan.yaml,/permissions:\n  contents: read/);
 assert.match(plan.yaml,/node --test tests\/test_hud_mobile_drawer_stability\.mjs/);
 assert.doesNotMatch(plan.yaml,/schedule:|secrets\.|contents: write|pull-requests: write|curl |bash |eval\(/);
 assert.equal(plan.yaml.split('run: |').length,2);
 assert.equal(plan.yaml.split('node --test').length,3);
});

test('cadence is bounded and controlled by reviewed JSON, never arbitrary cron',()=>{
 const data=JSON.parse(content);data.schedule='every-4-hours';
 const text=JSON.stringify(data);
 assert.match(compileReviewedWorkflow(text,sha(text)).yaml,/cron: "17 \*\/4 \* \* \*"/);
 data.schedule='@reboot';
 assert.throws(()=>compileReviewedWorkflow(JSON.stringify(data),sha(JSON.stringify(data))),
  /workflow_spec_not_allowlisted/);
});

test('model cannot inject shell, new actions, unsafe paths, extra keys, or tamper digest',()=>{
 const obj=JSON.parse(content);
 const bad=[
  {...obj,tests:['tests/../../../etc/passwd']},
  {...obj,tests:['tests/test_hud_mobile_drawer_stability.mjs; echo hi']},
  {...obj,tests:['.github/workflows/deploy-private-hud-cloudflare.yml']},
  {...obj,tests:['tests/test_hud_mobile_drawer_stability.mjs','tests/test_hud_mobile_drawer_stability.mjs']},
  {...obj,template:'run-shell'},
  {...obj,name:'ROVOR hello\npermissions: write-all'},
  {...obj,description:'Write to GitHub! ${{ secrets.GITHUB_TOKEN }}'},
  {...obj,run:'rm -rf /'},
  {...obj,schedule:'* * * * *'},
  {...obj,workflow_id:'../../.github/workflows/evil'},
 ];
 for(const proposal of bad){const text=JSON.stringify(proposal);
  assert.throws(()=>compileReviewedWorkflow(text,sha(text)),/workflow_spec_not_allowlisted/);
 }
 assert.throws(()=>compileReviewedWorkflow(content,'0'.repeat(64)),/private_draft_digest_mismatch/);
 assert.throws(()=>compileReviewedWorkflow('Here is your JSON:\n'+content,sha('Here is your JSON:\n'+content)),
  /workflow_spec_not_json/);
});

test('private D1 excludes FAIL, pending, wrong model and old task; only PASS is fetched',async()=>{
 const fail={...ownerRow,human_review:'failed'};
 const unchecked={...ownerRow,human_review:'not_recorded'};
 const wrong={...ownerRow,actual_model:'unknown'};
 const historical={...ownerRow,task_id:'cloud-gemini-website-offer-pilot-20261110'};
 for(const item of [fail,unchecked,wrong,historical]){
  const m=http([item]);
  assert.deepEqual(await findOwnerPassedProposals({readerToken:token,send:m.send}),[]);
  assert.equal(m.seen.length,1,'never fetch or expose unchecked draft');
 }
 const good=http();
 const list=await findOwnerPassedProposals({readerToken:token,send:good.send});
 assert.equal(list.length,1);
 assert.equal(list[0].receipt,digest);
 assert.deepEqual(good.seen.map(x=>x.path),['/api/hud/workforce/status','/api/hud/workforce/draft/'+id]);
 assert(good.seen.every(x=>x.authorized));
 const wrongDigest=http([ownerRow],{output_sha256:'0'.repeat(64)});
 await assert.rejects(()=>findOwnerPassedProposals({readerToken:token,send:wrongDigest.send}),
  /private_review_readback_invalid/);
});

test('scheduled publisher never touches GitHub when no owner-PASS proposal',async()=>{
 const calls=[];
 const work=await publishReviewed({env,send:http([]).send,
  git(...args){calls.push(args);return '';},
  read(){throw Error('must not read git');},
  write(){throw Error('must not write git');}
 });
 assert.equal(work.state,'no_owner_passed_workflow_proposal');
 assert.equal(work.created,0);
 assert.deepEqual(calls,[]);
});

test('owner approved spec creates review-only PR, not a workflow installation',async()=>{
 const calls=[],written=new Map();
 const result=await publishReviewed({env,send:http().send,
  git(cmd,args){
   calls.push([cmd,...args]);
   if(cmd==='git'&&args[0]==='ls-remote')return '';
   if(cmd==='git'&&args[0]==='status')return '';
   if(cmd==='gh')return 'https://github.com/TeamRovor/rovor-video-engine/pull/999';
   return '';
  },
  exists:()=>false,
  mkdir:()=>{},
  write(file,body){written.set(file,body);}
 });
 assert.equal(result.created,1);
 const path=[...written.keys()][0];
 assert.match(path,/coordination\/workflow-proposals\/rovor-mobile-hud-regression\.yml$/);
 assert.match(written.get(path),/node --test tests\/test_hud_private_review_page\.mjs/);
 assert(calls.some(([cmd,...args])=>cmd==='gh'&&args[0]==='pr'&&args[1]==='create'));
 assert(calls.some(([cmd,...args])=>cmd==='git'&&args[0]==='push'));
 assert(!calls.some(([cmd,...args])=>cmd==='git'&&args[0]==='push'&&args.includes('main')));
 assert(!calls.some(([cmd,...args])=>cmd==='gh'&&args.includes('merge')));
});


const proposalRel='coordination/workflow-proposals/'+name+'.yml';
const proposalBranch='rovor/workflow-proposal-'+id.slice(3,19);
const existingHead='b'.repeat(40);
const approvedYaml=compileReviewedWorkflow(content,digest).yaml;
const goodExistingPR={
 number:999,
 url:'https://github.com/TeamRovor/rovor-video-engine/pull/999',
 state:'OPEN',baseRefName:'main',headRefName:proposalBranch,headRefOid:existingHead,
 changedFiles:1,files:[{path:proposalRel}]
};
function existingRemote({yaml=approvedYaml,
 pr=goodExistingPR,lsRemote=existingHead+'\trefs/heads/'+proposalBranch+'\n'}={}){
 const calls=[];
 function git(command,args){
  calls.push([command,...args]);
  if(command==='git'){
   if(args[0]==='ls-remote')return lsRemote;
   if(args[0]==='fetch')return '';
   if(args[0]==='rev-parse')return existingHead+'\n';
   if(args[0]==='show')return yaml;
  }
  if(command==='gh'&&args[0]==='pr'&&args[1]==='list')return JSON.stringify([pr]);
  throw Error('unexpected_publisher_side_effect');
 }
 return {calls,git};
}

test('existing branch counts only after immutable content, scope and PR identity match',async()=>{
 const mock=existingRemote();
 const result=await publishReviewed({env,send:http().send,git:mock.git,
  exists:()=>false,write(){throw Error('must_not_write');}});
 assert.equal(result.created,0);
 assert.equal(result.existing,1);
 assert(mock.calls.some(([cmd,...args])=>cmd==='git'&&args[0]==='fetch'));
 assert(mock.calls.some(([cmd,...args])=>cmd==='git'&&args[0]==='show'));
 assert(!mock.calls.some(([cmd,...args])=>cmd==='git'&&
  ['checkout','push','commit'].includes(args[0])));
 assert(!mock.calls.some(([cmd,...args])=>cmd==='gh'&&args[1]==='create'));
});

test('altered existing branch content or unrelated files are never accepted',async()=>{
 for(const mutation of [
  {yaml:approvedYaml.replace('contents: read','contents: write')},
  {pr:{...goodExistingPR,changedFiles:2,
   files:[{path:proposalRel},{path:'.github/workflows/unsafe.yml'}]}},
  {pr:{...goodExistingPR,files:[{path:'.github/workflows/unsafe.yml'}]}},
  {pr:{...goodExistingPR,changedFiles:2,files:[{path:proposalRel}]}},
  {lsRemote:'bad_sha\trefs/heads/'+proposalBranch+'\n'}
 ]){
  const mock=existingRemote(mutation);
  await assert.rejects(()=>publishReviewed({env,send:http().send,
   git:mock.git,exists:()=>false}),/existing_proposal_branch_unreviewable/);
  assert(!mock.calls.some(([cmd,...args])=>cmd==='gh'&&args[1]==='create'));
  assert(!mock.calls.some(([cmd,...args])=>cmd==='git'&&args[0]==='push'));
 }
});

test('existing PR must name the fetched exact head, main base and open/merged state',async()=>{
 for(const altered of [
  {headRefOid:'d'.repeat(40)},
  {baseRefName:'other'},
  {headRefName:'rovor/workflow-proposal-someone-else'},
  {state:'CLOSED'},
  {url:'https://example.com/pull/999'}
 ]){
  const mock=existingRemote({pr:{...goodExistingPR,...altered}});
  await assert.rejects(()=>publishReviewed({env,send:http().send,
   git:mock.git,exists:()=>false}),/existing_proposal_branch_unreviewable/);
 }
});

test('recovers an exact owner-PASS branch after a failed PR create without another push',async()=>{
 const calls=[],base='c'.repeat(40);
 function git(command,args){
  calls.push([command,...args]);
  if(command==='git'){
   if(args[0]==='ls-remote')return (args.at(-1)==='refs/heads/main'?base:existingHead)+'\t'+args.at(-1)+'\n';
   if(args[0]==='fetch')return '';
   if(args[0]==='rev-parse')return existingHead+'\n';
   if(args[0]==='show')return approvedYaml;
  }
  if(command==='gh'&&args[0]==='api'){
   assert.equal(args[1],'repos/TeamRovor/rovor-video-engine/compare/'+base+'...'+existingHead);
   return JSON.stringify({status:'ahead',files:[{filename:proposalRel,status:'added'}]});
  }
  if(command==='gh'&&args[1]==='list')return '[]';
  if(command==='gh'&&args[1]==='create')return goodExistingPR.url+'\n';
  if(command==='gh'&&args[1]==='view')return JSON.stringify(goodExistingPR);
  throw Error('unexpected_recovery_side_effect');
 }
 const result=await publishReviewed({env,send:http().send,git,exists:()=>false,write(){throw Error('must_not_write');}});
 assert.equal(result.created,1);
 assert.equal(result.existing,0);
 assert.equal(calls.filter(x=>x[0]==='gh'&&x[2]==='create').length,1);
 assert(!calls.some(x=>x[0]==='git'&&['push','checkout','commit'].includes(x[1])));
});

test('recovery refuses unsafe compare results, changed head and unconfirmed PR creation',async()=>{
 const base='c'.repeat(40);
 for(const mode of ['extra','wrong','renamed','behind','moved','post_mismatch']){
  let branchReads=0,created=0;
  function git(command,args){
   if(command==='git'){
    if(args[0]==='ls-remote'){
     const isMain=args.at(-1)==='refs/heads/main';
     if(!isMain)branchReads++;
     const sha=isMain?base:mode==='moved'&&branchReads>1?'d'.repeat(40):existingHead;
     return sha+'\t'+args.at(-1)+'\n';
    }
    if(args[0]==='fetch')return '';
    if(args[0]==='rev-parse')return existingHead+'\n';
    if(args[0]==='show')return approvedYaml;
   }
   if(command==='gh'&&args[1]==='list')return '[]';
   if(command==='gh'&&args[0]==='api'){
    const file={filename:proposalRel,status:'added'};
    return JSON.stringify({status:mode==='behind'?'behind':'ahead',
     files:mode==='extra'?[file,{filename:'.github/workflows/unsafe.yml',status:'added'}]:
      mode==='wrong'?[{...file,filename:'wrong.yml'}]:
      mode==='renamed'?[{...file,status:'renamed',previous_filename:'other.yml'}]:[file]});
   }
   if(command==='gh'&&args[1]==='create'){created++;return goodExistingPR.url;}
   if(command==='gh'&&args[1]==='view')return JSON.stringify({...goodExistingPR,headRefOid:'e'.repeat(40)});
   throw Error('unexpected_recovery_side_effect');
  }
  await assert.rejects(()=>publishReviewed({env,send:http().send,git,exists:()=>false}),
   mode==='post_mismatch'?/proposal_pr_create_unconfirmed/:/existing_proposal_branch_unreviewable/);
  assert.equal(created,mode==='post_mismatch'?1:0);
 }
});

test('bridge runs continuously with no inference only on trusted main and production credentials',async()=>{
 const workflow=readFileSync(new URL('../.github/workflows/rovor-ai-workflow-factory.yml',import.meta.url),'utf8');
 assert.match(workflow,/cron: "11 \*\/2 \* \* \*"/);
 assert.match(workflow,/github\.ref == 'refs\/heads\/main'/);
 assert.match(workflow,/environment: rovor-hud-production/);
 assert.match(workflow,/contents: write\n      pull-requests: write/);
 assert.match(workflow,/ROVOR_HUD_READER_TOKEN: \$\{\{ secrets\.ROVOR_HUD_READER_TOKEN \}\}/);
 assert.doesNotMatch(workflow,/ROVOR_HUD_WRITER_TOKEN|GEMINI_API_KEY|ROVOR_WORKFORCE_ACTION|\.\/api\/hud\/workforce\/tick/);
 await assert.rejects(()=>publishReviewed({env:{...env,GITHUB_REF:'refs/heads/pull/1'},
  send:http().send}),/trusted_main_credentials_required/);
});

test('Walter is a new unapproved v2 task until explicit one-click owner authorization',()=>{
 const tasks=JSON.parse(readFileSync(new URL('../coordination/tasks.json',import.meta.url),'utf8')).tasks;
 const candidate=tasks.find(x=>x.id==='cloud-walter-workflow-factory-20261110');
 assert(candidate);
 assert.equal(candidate.cloud_inference.approved_for_cloud,false);
 assert.equal(candidate.cloud_inference.revision,'v2');
 assert.equal(candidate.cloud_inference.employee,'Walter');
 assert.equal(candidate.cloud_inference.kind,'plan');
 const y=readFileSync(new URL('../.github/workflows/run-walter-workflow-once.yml',import.meta.url),'utf8');
 assert.match(y,/name: RUN WALTER ONCE - propose GitHub workflow/);
 assert.match(y,/workflow_dispatch:/);
 assert.match(y,/approve_walter_workflow_draft:[\s\S]*?default: false/);
 assert.match(y,/ROVOR_WORKFORCE_ACTION: pilot_once/);
 assert.match(y,/ROVOR_WORKFORCE_TASK_ID: cloud-walter-workflow-factory-20261110/);
 assert.match(y,/ROVOR_WORKFORCE_REVISION: v2/);
 assert.match(y,/ROVOR_OWNER_CONFIRMS_NEW_TASK: \$\{\{ inputs\.approve_walter_workflow_draft \}\}/);
 assert.doesNotMatch(y,/ROVOR_OWNER_CONFIRMS_NEW_TASK: true|type: choice/);
});
