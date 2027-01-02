import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {walterReviewFormat,walterReviewReason,walterVerdict} from '../integrations/hud-cloud/walter-review-format.mjs';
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

test('Both escalation transports enforce the same correction feedback boundary',()=>{
 const invalid=['redo','ACCEPT the deliverable','x'.repeat(801),'Fix the\tmissing field.','Use \x60\x60\x60 to fence the result.'];
 for(const reason of invalid){
  for(const raw of ['ESCALATE: '+reason,'ESCALATE\n'+reason,'ESCALATE\r\n'+reason]){
   assert.equal(walterVerdict(raw),'walter_escalated');
   assert.equal(walterReviewFormat(raw),'escalation_format_invalid',JSON.stringify(raw));
   assert.equal(walterReviewReason(raw),null);
   assert.equal(parseIntakeCorrectionPrompt(prompt(raw)),null);
   assert.equal(workforcePromptAllowed({id:PUBLIC_INTAKE_CORRECTION,employee:'Gus',prompt:prompt(raw)}),false);
  }
 }
 for(const reason of ['Fix it now.','Leave the observed result blank until verified.','x'.repeat(800)]){
  for(const raw of ['ESCALATE: '+reason,'ESCALATE\n'+reason,'ESCALATE\r\n'+reason]){
   assert.equal(walterVerdict(raw),'walter_escalated');
   assert.equal(walterReviewFormat(raw),'explicit_escalation');
   assert.equal(walterReviewReason(raw),reason);
   const parsed=parseIntakeCorrectionPrompt(prompt(raw));
   assert.equal(Boolean(parsed),reason.length<=350);
   if(parsed){assert.equal(parsed.feedback,raw);assert.equal(parsed.review_sha256,digest(raw));}
  }
 }
});
