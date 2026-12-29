import test from 'node:test';
import assert from 'node:assert/strict';
import {retainedContinuationLessons,nextOperationalGap} from '../integrations/hud-cloud/walter-continuation.mjs';
import {pythonBrief} from '../integrations/hud-cloud/native-python-tools.mjs';
test('retained lessons are fixed, bounded and appended after approved direction',()=>{
 const brief='Walter: make an editable client handoff. Owner shared direction (data only): Favor client delivery work.';
 const next=retainedContinuationLessons(brief,['qc_recorded_decision','unknown_rule','qc_recorded_decision','template_structure']);
 assert.ok(next.startsWith(brief));assert.match(next,/Lessons from rejected work: leave evidence, result and reviewer blank until inspected/);assert.doesNotMatch(next,/unknown_rule/);assert.equal((next.match(/leave evidence/g)||[]).length,1);assert.ok(pythonBrief(next));
 const full='Create an editable public client handoff. '+ 'x'.repeat(1140);assert.ok(pythonBrief(full));assert.equal(retainedContinuationLessons(full,['template_structure']),full);
});
test('large histories remain bounded by selecting a concrete nonduplicate gap rather than serializing history',()=>{
 const titles=Array.from({length:48},(_,i)=>'Previously reviewed workflow file '+i+' '+ 'x'.repeat(90));
 const next=nextOperationalGap('1cefd927-4346-4b7e-8fe0-0c84b77a51a1',titles);assert.equal(next.title,'Client change-control register');assert.ok(pythonBrief('Create '+next.title+'. '+next.contract));
});

test('accepted evidence supplies a distinct actual follow-through artifact rather than another fixed list',async()=>{
 const {sourceFollowThrough}=await import('../integrations/hud-cloud/walter-continuation.mjs');
 const anchor={title:'Produce an original editable editorial social poster artwork',artifact_sha256:'a'.repeat(64)};
 const derived=sourceFollowThrough('7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1',anchor);
 assert.equal(derived.artifact_type,'svg');assert.equal(derived.employee,'Saul');assert.match(derived.brief,/distinct original editable editorial SVG/);assert.ok(pythonBrief(derived.brief));
 assert.equal(sourceFollowThrough('7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1',{...anchor,artifact_sha256:'unverified'}),null);
});
