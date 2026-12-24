import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateOwnerReview, latestOwnerReviews} from '../integrations/hud-cloud/cloud-reviews.mjs';
const now = Date.parse('2026-12-05T09:00:00Z');
const receipt = {id:'worker-draft-1',commit_sha:'a'.repeat(40),completed_at:'2026-12-05T08:00:00Z'};
const review = {schema_version:1,source:'github_owner_issue',author:'TeamRovor',issue_number:1,
  receipt_id:receipt.id,commit_sha:receipt.commit_sha,decision:'pass',reason:'',
  created_at:'2026-12-05T08:30:00Z',issue_url:'https://github.com/TeamRovor/rovor-video-engine/issues/1'};
test('owner review requires an unambiguous receipt and real UTC completion evidence',()=>{
  assert.deepEqual(validateOwnerReview(review,[receipt],now),review);
  for (const completed_at of [undefined,null,'invalid','2026-12-05','2026-02-30T08:00:00Z','2026-12-05T08:40:00Z']) {
    assert.throws(()=>validateOwnerReview(review,[{...receipt,completed_at}],now),/Invalid owner review/);
  }
  for (const subjects of [[receipt,receipt],[receipt,{...receipt,commit_sha:'b'.repeat(40)}]]) {
    assert.throws(()=>validateOwnerReview(review,subjects,now),/Invalid owner review/);
  }
  for (const completed_at of ['2026-12-05T08:00:00.1Z','2026-12-05T08:00:00.123Z'])
    assert.deepEqual(validateOwnerReview(review,[{...receipt,completed_at}],now),review);
});
test('invalid decision time is rejected; append-only superseding decisions remain supported',()=>{
  for (const created_at of [undefined,'2026-12-05','2026-02-30T08:30:00Z','2026-12-05T09:06:00Z'])
    assert.throws(()=>validateOwnerReview({...review,created_at},[receipt],now),/Invalid owner review/);
  assert.throws(()=>validateOwnerReview(review,[receipt],NaN),/Invalid owner review/);
  const newer={...review,decision:'fail',issue_number:2,issue_url:'https://github.com/TeamRovor/rovor-video-engine/issues/2'};
  assert.deepEqual(latestOwnerReviews([newer,review],[receipt],now),[newer]);
  assert.equal(review.decision,'pass');
});
