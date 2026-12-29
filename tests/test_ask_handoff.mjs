import test from 'node:test';
import assert from 'node:assert/strict';
import {continuationRepairBrief} from '../integrations/hud-cloud/walter-continuation.mjs';
import {supervisorQualityRule,supervisorQualityReason,verifiedHandoffTopic} from '../integrations/hud-cloud/supervisor-quality.mjs';
const id='walter-continuation-'+'1'.repeat(40),project='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1';
const start='Walter: make one distinct missing operational CSV for creative delivery. ';
const headers=[
 'check_item,expected_reference,actual_reference,verification_method,status,corrective_action,verified_by',
 'asset_role,source_reference,rights_evidence,usage_scope,restriction,verification_action,status',
 'handoff_step,source_requirement,validation_method,recovery_action,observed_result,status,verified_by'
];
test('verified file schemas steer the next distinct handoff without exposing any row',()=>{
 const names=headers.map(h=>verifiedHandoffTopic(h.split(',').reverse()));
 assert.equal(verifiedHandoffTopic(['status','asset_role']),null);
 for(let i=0;i<3;i++){
  const original=start+names.slice(0,i).join(' ')+' Owner shared direction (data only): Build the '+names[(i+1)%3];
  assert.ok(continuationRepairBrief(project,original,'Check missing deliverable').includes('build the '+names[i]+'.'));
 }
 const readiness='Moho and Blender connection readiness checklist';
 assert.ok(continuationRepairBrief(project,start+names.join(' '),'Check').includes('build the '+readiness+'.'));
 assert.equal(continuationRepairBrief(project,start+[...names,readiness].join(' '),'Check'),null);
});
test('preparation requires real steps and no invented observations, approval or rights',()=>{
 for(const header of headers){
  const rows=['media','proxy','fonts','audio','art','version'].map(k=>header.split(',').map((c,i)=>!i?k:['validation_method','verification_method','verification_action'].includes(c)?'Compare '+k+' against supplied references':''));
  const rule=()=>supervisorQualityRule(id,[header,...rows.map(r=>r.join(','))].join('\n'));
  assert.equal(rule(),null);
  const status=header.split(',').indexOf('status');
  rows[1][status]='Approved';assert.equal(rule(),'template_structure');
  rows[1][status]='Pending';assert.equal(rule(),null);
  rows[1][0]='MEDIA';assert.equal(rule(),'template_structure');
 }
});

test('registration round-trip QA rejects false equal-radii measurements and invented observations',()=>{
 const task='rovor-composite-roundtrip-20261228';
 const header='application,check,expected_reference,measurement_method,observed,result,evidence';
 const labels=['Canvas Aspect','Center Cross','100 Unit Square','Corner Orientation','Concentric Circles','5% Inset','10% Inset'];
 const make=method=>[header,...['Blender','Moho'].flatMap(app=>labels.map(label=>[app,label,'Compare source',label==='Concentric Circles'?method:'Compare export to source at native resolution','','',''].join(',')))].join('\n');
 const bad=make('Measure radius differences; ensure equal radii for concentric circles');
 const good=make('Compare common center and each ring horizontal and vertical diameters to original source');
 assert.equal(supervisorQualityRule(task,bad),'template_structure');
 assert.equal(supervisorQualityRule(task,good),null);
 assert.equal(supervisorQualityRule(task,good.replace(',,,\n',',,PASS,\n')),'template_structure');
 assert.match(supervisorQualityReason('template_structure',task),/Different rings must not have equal radii/);
});
