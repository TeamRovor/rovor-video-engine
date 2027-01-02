import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {learnedSourceLessons,sourceLesson,withSourceLessons,withoutSourceLessons} from '../integrations/hud-cloud/source-skill-lessons.mjs';

const NOW=1700000000000, path='tools/example.mjs', employee='Mike';
const hash=text=>createHash('sha256').update(text).digest('hex');
const row=(request_id,job_id,reason='The variable limit is undefined in this scope.')=>{
 const snippet='const n=1;',output='{}',review='ESCALATE\n'+reason;
 return {request_id,job_id,path,employee,observed_at:NOW-1,reason:'independent_review_escalated',snippet,output,review,snippet_sha256:hash(snippet),output_sha256:hash(output),review_sha256:hash(review)};
};
const read=async rows=>learnedSourceLessons({prepare(){return {bind(){return {all:async()=>({results:rows})};}};}},{requestId:'current',path,employee,now:NOW},()=>null);

test('duplicate receipts, retries and alternate request attribution cannot establish recurring coaching',async()=>{
 const first=row('request-a','job-a');
 assert.deepEqual(await read([first,first,row('request-a','retry-a'),row('request-alias','job-a')]),[]);
 assert.deepEqual(await read([first,row('request-b','job-b')]),['undeclared']);
});

test('only verified failure receipts can contribute to recurrence; a bad duplicate cannot suppress proof',async()=>{
 const a=row('request-a','job-a'),b=row('request-b','job-b');
 const invalid={...a,output_sha256:'0'.repeat(64)};
 assert.deepEqual(await read([invalid,b]),[]);
 assert.deepEqual(await read([invalid,a,b]),['undeclared']);
});

test('distinct lessons from one task remain useful, but coaching is unique and bounded',async()=>{
 const a=row('request-a','job-a','The proposal only adds a comment without implementation.');
 const b=row('request-a','retry-a','The proposed change is incomplete.');
 const c=row('request-b','job-b','The proposed change is incomplete.');
 assert.deepEqual(await read([a,b,c]),['incomplete','comment_only']);
 const prompt='Header.\n{"exact":true}',coached=withSourceLessons(prompt,['title','title','noop','summary']);
 assert.equal(coached.split(sourceLesson('title')).length,2);
 assert.ok(coached.includes(sourceLesson('noop')));
 assert.ok(!coached.includes(sourceLesson('summary')));
 assert.equal(withoutSourceLessons(coached),prompt);
 const edge='Header.\n'+'x'.repeat(2750);
 assert.equal(withSourceLessons(edge,['title','title']),edge);
});
