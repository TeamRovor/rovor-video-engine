import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {walterReviewFormat,walterReviewReason,walterVerdict,walterStoredVerdict} from '../integrations/hud-cloud/walter-review-format.mjs';
import {INTAKE_CORRECTION_PREFIX,PUBLIC_INTAKE_CORRECTION,parseIntakeCorrectionPrompt,workforcePromptAllowed} from '../integrations/hud-cloud/supervisor-policy.mjs';

const reason='Leave the observed result blank until verified.';
const digest=s=>createHash('sha256').update(s).digest('hex');
const packet=feedback=>({objective:'Create an editable public intake worksheet.',artifact_sha256:digest('Scope,Result'),review_sha256:digest(feedback),artifact:'Scope,Result',feedback});
const prompt=feedback=>INTAKE_CORRECTION_PREFIX+JSON.stringify(packet(feedback));

test('Walter retains a concrete explicit correction across transport variations',()=>{
 for(const raw of ['ESCALATE\n'+reason,'ESCALATE\r\n'+reason,' ESCALATE\n\n  '+reason+' \n','ESCALATE: '+reason,'ESCALATE : '+reason]){
  assert.equal(walterVerdict(raw),'walter_escalated');
  assert.equal(walterReviewFormat(raw),'explicit_escalation');
  assert.equal(walterReviewReason(raw),reason);
  const result=parseIntakeCorrectionPrompt(prompt(raw));
  assert.equal(result?.reason,reason);
  assert.equal(result.feedback,raw);
  assert.equal(result.review_sha256,digest(raw));
  assert.equal(workforcePromptAllowed({id:PUBLIC_INTAKE_CORRECTION,employee:'Gus',prompt:prompt(raw)}),true);
 }
});

test('Malformed, ambiguous or oversized feedback never authorizes an explicit escalation correction',()=>{
 for(const raw of ['ESCALATE','ESCALATE:','ESCALATE:'+reason,'ESCALATE: ACCEPT the deliverable','ESCALATE: redo','ESCALATE\n'+reason+'\nACCEPT','ESCALATE: '+reason+'\nExtra text','\x60\x60\x60\nESCALATE\n'+reason+'\n\x60\x60\x60','ESCALATE: '+'x'.repeat(801)]){
  assert.equal(walterVerdict(raw),'walter_escalated');
  assert.notEqual(walterReviewFormat(raw),'explicit_escalation');
  assert.equal(walterReviewReason(raw),null);
  assert.equal(parseIntakeCorrectionPrompt(prompt(raw)),null);
 }
 const long='ESCALATE: '+'x'.repeat(351);
 assert.equal(walterReviewFormat(long),'explicit_escalation');
 assert.equal(parseIntakeCorrectionPrompt(prompt(long)),null);
 assert.equal(parseIntakeCorrectionPrompt(INTAKE_CORRECTION_PREFIX+JSON.stringify({...packet('ESCALATE: '+reason),extra:true})),null);
});

test('Existing ACCEPT normalization and fail-closed contradictions retain their outcomes',()=>{
 for(const raw of ['ACCEPT\nThe worksheet is complete.','ACCEPT\n\nThe worksheet is complete.','ACCEPT: The worksheet is complete.']){
  assert.equal(walterVerdict(raw),'walter_accepted');
  assert.equal(walterReviewReason(raw),'The worksheet is complete.');
  assert.equal(parseIntakeCorrectionPrompt(prompt(raw)),null);
 }
 for(const raw of ['ACCEPT\nREJECT this incomplete worksheet.','ACCEPT\nI do not approve this.','ACCEPT\nReason text.\nAdditional line','The work is accepted.']){
  assert.equal(walterVerdict(raw),'walter_escalated');
  assert.equal(walterReviewReason(raw),null);
 }
});

test('period, dash and narrow whitelist ACCEPT forms stay fail-closed on contradictions',()=>{
 for(const raw of ['ACCEPT. The worksheet is complete.','ACCEPT - The worksheet is complete.','ACCEPT The change preserves every required field.','ACCEPT This edit keeps the original selector.']){
  assert.equal(walterVerdict(raw),'walter_accepted');
  assert.equal(walterReviewFormat(raw),'accept_normalizable');
  assert.ok(walterReviewReason(raw));
 }
 for(const raw of [
  'ACCEPT The change only if the tests pass later.',
  'ACCEPT. ESCALATE because the selector is missing.',
  'ACCEPT - I cannot accept this incomplete patch.',
  'ACCEPT is not warranted for this cosmetic rename.',
  'ACCEPT or ESCALATE after another look.',
  'ACCEPT The change, but the heading is missing.',
  'ACCEPT reason without punctuation'
 ]){
  assert.equal(walterVerdict(raw),'walter_escalated');
  assert.equal(walterReviewReason(raw),null);
 }
});

test('re-reading stored reviews cannot flip a recorded verdict or mismatch its error_code',()=>{
 const stored=[
  ['ACCEPT\nThe worksheet is complete.','walter_accepted'],
  ['ACCEPT: The worksheet is complete.','walter_accepted'],
  ['ESCALATE\nLeave the observed result blank until verified.','walter_escalated'],
  ['ACCEPT. The worksheet is complete.','walter_escalated'],
  ['ACCEPT The change preserves every required field.','walter_escalated'],
  ['ACCEPT with reservations: concrete reason.','walter_escalated']
 ];
 for(const [raw,error] of stored){
  const applied=walterStoredVerdict(raw,error);
  if(error==='walter_accepted')assert.equal(applied,'walter_accepted');
  else assert.equal(applied,walterVerdict(raw)===error?error:null);
  if(walterVerdict(raw)!==error)assert.equal(applied,null);
 }
 assert.equal(walterStoredVerdict('ACCEPT. The worksheet is complete.','walter_escalated'),null,'a newly allowed form cannot rewrite a stored escalation');
 assert.equal(walterStoredVerdict('ACCEPT\nThe worksheet is complete.','walter_accepted'),'walter_accepted');
 assert.equal(walterStoredVerdict('ESCALATE\nLeave the observed result blank until verified.','walter_escalated'),'walter_escalated');
});
