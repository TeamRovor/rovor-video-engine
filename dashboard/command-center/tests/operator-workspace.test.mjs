import test from 'node:test';
import assert from 'node:assert/strict';
import {workforceEvidence,workforceNext,engineeringEvidence,workspaceCapabilities} from '../native-v8-9/operator-workspace.mjs';
const now=Date.parse('2026-12-22T07:00:00Z');
const snapshot={
 source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,enabled:false,
 admission:{source:'read_only_private_D1',observed_at:now,queued_jobs:0,running_or_uncertain:1,pending_reviews:3}
};
test('operator status uses actual D1 STOP, pending review and uncertain running count',()=>{
 assert.deepEqual(workforceEvidence(snapshot,now),{enabled:false,observedAt:now,queued:0,running:1,reviews:3,reviewLimit:null,recurring:null,transport:null,contact:null,contactAt:null,readiness:null,discoveries:null});
 for(const bad of [{...snapshot,mac_required:true},{...snapshot,source:'legacy'},{...snapshot,enabled:'false'},
  {...snapshot,admission:{...snapshot.admission,observed_at:now-300001}},
  {...snapshot,admission:{...snapshot.admission,pending_reviews:-1}}])assert.equal(workforceEvidence(bad,now),null);
});
test('engineering state is distinct and never treated as workforce execution',()=>{
 assert.equal(engineeringEvidence({mode:'stale',tasks:[]}),null);
 assert.deepEqual(engineeringEvidence({mode:'verified',sha:'0123456789abcdef',tasks:[
  {status:'active'},{status:'active'},{status:'ready'},{status:'blocked'},{status:'done'},{status:'unknown'}]}),
  {counts:{active:2,blocked:1,ready:1,done:1},sha:'01234567'});
});

const hosted={...snapshot,execution_transport:'hosted_omniroute',recurring_execution_authorized:false,
 hosted_presence:{source:'authenticated_private_hosted_policy',last_contact_at:now-1000,contact_fresh:true,inference_proven:false},
 admission:{...snapshot.admission,running_or_uncertain:0,pending_review_limit:3,fresh_unattempted_discoveries:6},
 start_readiness:{source:'read_only_private_D1',observed_at:now,prior_owner_pass:true,stopped:true,standing_inactive:true,
 queue_clear:true,review_slot_available:false,attempt_slot_available:true}};
test('home reports actual hosted contact and full review queue, not running inference',()=>{
 const m=workforceEvidence(hosted,now);assert.equal(m.contact,'fresh');assert.equal(m.recurring,false);
 assert.equal(workforceNext(m).title,'Review queue full');assert.equal(workforceNext(m).action,'Review 3 results');
 for(const v of [{...hosted.hosted_presence,last_contact_at:now-120001},{...hosted.hosted_presence,contact_fresh:false}])
  assert.equal(workforceEvidence({...hosted,hosted_presence:v},now).contact,'stale');
 for(const v of [{...hosted.hosted_presence,last_contact_at:now+1},{...hosted.hosted_presence,inference_proven:true},{source:'unknown'}])
  assert.equal(workforceEvidence({...hosted,hosted_presence:v},now).contact,'unknown');
});
test('review or START guidance follows D1 readiness and never arms the worker',()=>{
 const reduced={...hosted,admission:{...hosted.admission,pending_reviews:2},start_readiness:{...hosted.start_readiness,review_slot_available:true}};
 assert.equal(workforceNext(workforceEvidence(reduced,now)).title,'Ready for owner START');
 for(const change of [{prior_owner_pass:false},{queue_clear:false},{attempt_slot_available:false},{standing_inactive:false},{observed_at:now-1},{stopped:false}]){
  const m=workforceEvidence({...reduced,start_readiness:{...reduced.start_readiness,...change}},now);
  assert.equal(workforceNext(m).title,'Workforce paused');
 }
 const running={...reduced,enabled:true,recurring_execution_authorized:true,start_readiness:{...reduced.start_readiness,stopped:false,standing_inactive:false}};
 assert.equal(workforceNext(workforceEvidence(running,now)).title,'Results ready for review');
 assert.equal(workforceNext(workforceEvidence({...running,recurring_execution_authorized:false},now)).title,'Recurring work not confirmed');
 assert.equal(workforceNext(workforceEvidence({...running,hosted_presence:{...running.hosted_presence,contact_fresh:false}},now)).title,'Worker contact not current');
 assert.equal(workforceNext(workforceEvidence({...running,admission:{...running.admission,running_or_uncertain:1}},now)).title,'Work in flight');
 assert.equal(workforceNext(null).title,'Check workforce');
});

test('workspace capabilities separate supported actions from unverified integrations',()=>{
 const rows=workspaceCapabilities();
 assert.equal(rows.length,12);assert.equal(new Set(rows.map(r=>r.id)).size,12);
 assert.ok(rows.every(r=>r.state==='unverified'));
 for(const id of ['drive','google','creative','website']){
  const r=rows.find(r=>r.id===id);assert.equal(r.action,null);assert.equal(r.group,'management');
 }
 assert.equal(rows.find(r=>r.id==='assign').action,'assign');
 assert.equal(rows.find(r=>r.id==='review').action,'review');
 assert.ok(!rows.some(r=>/ready|operational/i.test(r.state)));
});
test('hosted contact / usage / review evidence are independently identified and never assert execution',()=>{
 const usage={source:'hosted_omniroute_saved_usage',observedAt:now,reported:9,fresh:true};
 const engineering={sha:'01234567'};
 const rows=workspaceCapabilities({workforce:workforceEvidence(hosted,now),usage,engineering});
 const get=id=>rows.find(r=>r.id===id);
 assert.equal(get('review').state,'ledger_observed');assert.match(get('review').detail,/3 results/);
 assert.equal(get('gateway').state,'contact_observed');assert.match(get('gateway').detail,/not a successful inference/);
 assert.equal(get('intelligence').state,'usage_reported');assert.match(get('intelligence').detail,/not free-route proof/);
 assert.equal(get('projects').state,'source_verified');
 assert.equal(get('drive').state,'unverified');
 assert.equal(workspaceCapabilities({usage:{...usage,fresh:false}}).find(r=>r.id==='intelligence').state,'usage_dated');
 assert.equal(workspaceCapabilities({usage:{...usage,source:'legacy'}}).find(r=>r.id==='intelligence').state,'unverified');
 assert.equal(workspaceCapabilities({workforce:{observedAt:now,enabled:'yes'}}).find(r=>r.id==='review').state,'unverified');
});
