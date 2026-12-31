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
 assert.equal(derived.artifact_type,'svg');assert.equal(derived.employee,'Saul');assert.match(derived.brief,/distinct original editable editorial SVG/);assert.match(derived.brief,/hosted Blender renders verified; Moho access unconfirmed/);assert.doesNotMatch(derived.brief,/Blender are not connected/);assert.ok(pythonBrief(derived.brief));
 assert.equal(sourceFollowThrough('7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1',{...anchor,artifact_sha256:'unverified'}),null);
});

test('visual companion correction retains owner direction and actual review within the fixed brief size',async()=>{
 const {sourceFollowThrough,continuationRepairBrief}=await import('../integrations/hud-cloud/walter-continuation.mjs');
 const p='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1',anchor={title:'reusable internal creative delivery decision matrix',artifact_sha256:'a'.repeat(64)};
 const derived=sourceFollowThrough(p,anchor);
 const note=' Owner shared direction (data only): Focus on real reusable materials and verify every result before declaring completion.';
 const original=retainedContinuationLessons(derived.brief+note,['manifest_unverified_fields','qc_unverified_specs','qc_recorded_decision','template_structure']);
 const feedback='The working document lists assumed specifications and descriptions instead of a reusable decision worksheet. Replace the assumed values with explicit pending observations, concrete validation actions, and a clear empty approval field for the real project.';
 const fixed=continuationRepairBrief(p,original,feedback);
 assert.ok(fixed&&pythonBrief(fixed));assert.ok(fixed.startsWith('Walter: create a distinct HTML companion for '));assert.ok(fixed.includes(note));assert.ok(fixed.includes(feedback));assert.match(fixed,/reusable internal creative delivery decision matrix/);
});
