import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readGithubDiscovery} from '../integrations/hud-cloud/github-app.mjs';
import {currentDiscoveryCandidates} from '../integrations/hud-cloud/discovery-candidates.mjs';

const NOW=Date.UTC(2027,0,1,2), TOKEN='mock-installation-token-123456';
const REPO='https://api.github.com/repos/TeamRovor/rovor-video-engine';
const row=(number,title,extra={})=>({number,title,state:'open',updated_at:new Date(NOW-60000).toISOString(),assignees:[],labels:[],repository_url:REPO,...extra});
const mixed=[...Array.from({length:7},(_,i)=>row(1500+i,'Open PR',{pull_request:{}})),row(1486,'P0: Stop workforce starvation')];
const fixture=(issues,answer)=>{
 const calls=[];
 const send=async(url,init)=>{
  calls.push(url);
  assert.equal(init.method,'GET');
  assert.equal(init.headers.Authorization,'Bearer '+TOKEN);
  assert.equal(init.redirect,'manual');
  const u=new URL(url);
  if(u.pathname==='/search/issues'){
   assert.equal(u.searchParams.get('q'),'repo:TeamRovor/rovor-video-engine is:issue is:open no:assignee');
   assert.equal(u.searchParams.get('sort'),'updated');
   assert.equal(u.searchParams.get('order'),'desc');
   assert.equal(u.searchParams.get('per_page'),'8');
   return typeof answer==='function'?answer():Response.json(answer);
  }
  if(u.pathname.endsWith('/issues'))return Response.json(issues);
  if(u.pathname.endsWith('/pulls'))return Response.json([]);
  if(u.pathname.endsWith('/actions/runs'))return Response.json({workflow_runs:[]});
  throw Error('unexpected route');
 };
 return {calls,send};
};
test('mixed PR-heavy issue page cannot hide an actual unassigned P0 issue',async()=>{
 const later=row(1314,'P0: Prevent VPS rollout starvation');
 const f=fixture(mixed,{incomplete_results:false,items:[mixed[7],later]});
 const data=await readGithubDiscovery(TOKEN,f.send);
 const out=await currentDiscoveryCandidates(data,NOW,new Set(['issue-1486']),async()=>{throw Error('unexpected preflight')});
 assert.deepEqual(out.map(x=>x.key),['issue-1314']);
 assert.equal(f.calls.length,5);
 assert.equal(data.issues.filter(x=>x.number===1486).length,1);
});
test('search unavailable, incomplete, or malformed does not suppress bounded original evidence',async()=>{
 for(const answer of [()=>new Response(null,{status:429,headers:{'Retry-After':'60'}}),{incomplete_results:true,items:[row(1314,'P0: Hidden issue')]},{incomplete_results:false,items:null}]){
  const f=fixture(mixed,answer);
  const data=await readGithubDiscovery(TOKEN,f.send);
  assert.deepEqual(data.issues,mixed);
  assert.equal(f.calls.length,5);
 }
});
test('no extra lookup when ordinary issue list is not crowded by PRs',async()=>{
 const f=fixture([row(1486,'P0: Stop starvation')],null);
 const data=await readGithubDiscovery(TOKEN,f.send);
 assert.equal(data.issues.length,1);
 assert.equal(f.calls.length,4);
});
test('issue-only search does not admit another repo, PR, assigned, or closed issue',async()=>{
 const f=fixture(mixed,{incomplete_results:false,items:[
  row(1314,'P0: Actual issue'),
  row(90,'P0: Other repository',{repository_url:'https://api.github.com/repos/example/other'}),
  row(91,'P0: PR',{pull_request:{}}),
  row(92,'P0: Assigned',{assignees:[{login:'someone'}]}),
  row(93,'P0: Closed',{state:'closed'}),
 ]});
 const data=await readGithubDiscovery(TOKEN,f.send);
 assert.deepEqual(data.issues.map(x=>x.number).sort((a,b)=>a-b),[1314,1486]);
});
