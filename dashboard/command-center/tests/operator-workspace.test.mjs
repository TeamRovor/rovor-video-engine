import test from 'node:test';
import assert from 'node:assert/strict';
import {workforceEvidence,engineeringEvidence} from '../native-v8-9/operator-workspace.mjs';
const now=Date.parse('2026-12-22T07:00:00Z');
const snapshot={
 source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,enabled:false,
 admission:{source:'read_only_private_D1',observed_at:now,queued_jobs:0,running_or_uncertain:1,pending_reviews:3}
};
test('operator status uses actual D1 STOP, pending review and uncertain running count',()=>{
 assert.deepEqual(workforceEvidence(snapshot,now),{enabled:false,observedAt:now,queued:0,running:1,reviews:3});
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
