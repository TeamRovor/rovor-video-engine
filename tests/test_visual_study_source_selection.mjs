import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {unconsumedVisualStudySourceSql,pickVerifiedVisualStudySource} from '../integrations/hud-cloud/creative-study-opportunities.mjs';

const digest=s=>createHash('sha256').update(s).digest('hex');
const row=(id,output='ACCEPT\nThe editorial hierarchy is ready.')=>({
 native_id:id,source_job_id:id,source_sha256:digest(id),review_output:output,review_sha256:digest(output),verdict:'walter_accepted'
});

test('newest consumed study source does not shadow older eligible evidence',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  db.exec(`CREATE TABLE sources(project_id TEXT, project_revision INTEGER, id TEXT, artifact_sha256 TEXT, finished_at INTEGER);
   CREATE TABLE hud_project_visual_studies(project_id TEXT,project_revision INTEGER,source_job_id TEXT,source_sha256 TEXT);
   INSERT INTO sources VALUES ('p',1,'older','old-sha',100),('p',1,'newer','new-sha',200);
   INSERT INTO hud_project_visual_studies VALUES ('p',1,'newer','new-sha'),
     ('p',2,'older','old-sha'),('other',1,'older','old-sha'),('p',1,'older','other-sha');`);
  const actual=db.prepare(`SELECT j.id FROM sources j WHERE j.project_id='p' AND j.project_revision=1
   AND ${unconsumedVisualStudySourceSql('j','j','j')} ORDER BY j.finished_at DESC LIMIT 1`).get();
  assert.equal(actual.id,'older');
 }finally{db.close();}
});

test('corrupt review, mismatched verdict and unavailable artifact cannot shadow a verified older source',async()=>{
 const corrupt={...row('bad-hash'),review_sha256:'f'.repeat(64)};
 const mismatch={...row('bad-verdict'),verdict:'walter_escalated'};
 const missing=row('unavailable'),throwing=row('unreadable'),eligible=row('older'),later=row('later');
 const seen=[];
 const winner=await pickVerifiedVisualStudySource([corrupt,mismatch,missing,throwing,eligible,later],async r=>{
  seen.push(r.native_id);
  if(r===throwing)throw Error('archive_read_failed');
  return r===eligible||r===later;
 });
 assert.equal(winner,eligible);
 assert.deepEqual(seen,['unavailable','unreadable','older']);
 assert.equal(await pickVerifiedVisualStudySource([corrupt,mismatch,missing],async()=>false),null);
});
