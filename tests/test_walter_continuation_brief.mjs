import assert from 'node:assert/strict';
import {walterContinuationPrompt} from '../integrations/hud-cloud/walter-continuation.mjs';
import {pythonBrief} from '../integrations/hud-cloud/native-python-tools.mjs';

const scope='ROVOR business operations and client-ready website services';
const anchor={title:'Client website delivery acceptance checklist workbook'};
const context=n=>Array.from({length:n},(_,i)=>({title:'Editable client operations handoff tracker number '+i,state:'accepted'}));
const columns='Task_ID/Owner/Stage/Due_Date/Status/Evidence/Approval/Next_Action/Notes';

// A short history keeps its full titles and gains the recorded lesson.
const short=walterContinuationPrompt(scope,anchor,context(2),[],[],['qc_recorded_decision','unknown_rule']);
assert.ok(short.brief.includes('handoff tracker number 1 [A]'));
assert.ok(short.brief.includes('Lessons from rejected work: leave evidence, result and reviewer blank until inspected.'));
assert.ok(!short.brief.includes('unknown_rule'));

// A long history previously exceeded the budget and ended continuation.
for(const [titles,prior] of [[10,5],[24,12],[48,12]]){
 const result=walterContinuationPrompt(scope,anchor,context(titles),[],Array(prior).fill(columns),['template_structure']);
 assert.ok(result,'a next assignment brief must still be produced');
 assert.ok(pythonBrief(result.brief));
}

// Owner direction is added before lessons and keeps its reference.
const note={id:'00000000-0000-4000-8000-000000000000',text:'Favor client delivery work.',updated_at:1};
const directed=walterContinuationPrompt(scope,anchor,context(2),[note],[],['template_structure']);
assert.deepEqual(directed.refs,[{id:note.id,at:1}]);
assert.ok(directed.brief.indexOf('Owner shared direction')<directed.brief.indexOf('Lessons from rejected work'));
console.log('walter continuation brief: ok');
