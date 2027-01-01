import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {JESSE_RIG_TASK,JESSE_RIG_PROMPT,JESSE_RIG_RECOVERY} from '../integrations/hud-cloud/jesse-expression-matrix-recovery.mjs';

function parse(line){
 const result=[];let field='',quoted=false;
 for(let i=0;i<line.length;i++){
  const ch=line[i];
  if(ch==='"'){if(quoted&&line[i+1]==='"'){field+='"';i++;}else quoted=!quoted;}
  else if(ch===','&&!quoted){result.push(field);field='';}
  else field+=ch;
 }
 assert.equal(quoted,false);result.push(field);return result;
}

test('exact approved Jesse v2 task identity and editable eight-shape worksheet',async()=>{
 const tasks=JSON.parse(await readFile(new URL('../coordination/tasks.json',import.meta.url),'utf8')).tasks;
 const task=tasks.find(t=>t.id===JESSE_RIG_TASK);
 // A canonical revision change must not silently expand the fixed recovery.
 assert.ok(task);
 if(task.cloud_inference.revision==='v2')assert.equal(task.cloud_inference.prompt,JESSE_RIG_PROMPT);
 assert.equal('gc-native-python-'+createHash('sha256').update(JSON.stringify([JESSE_RIG_TASK,'v2','csv','7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1'])).digest('hex').slice(0,32),'gc-native-python-18e99ac20c3564a4eae5be2efabc6280');
 const {artifact_type,text,recipe_version}=JESSE_RIG_RECOVERY;
 assert.equal(artifact_type,'csv');assert.equal(recipe_version,'v1');
 const lines=text.trimEnd().split('\r\n').map(parse);
 assert.deepEqual(lines[0],['shape_or_expression','intended_visual','required_layer_or_drawing','transition_check','audio_marker_reference','source_art_reference','observed_result','correction_note']);
 assert.deepEqual(lines.slice(1).map(r=>r[0]),['Closed mouth','Relaxed neutral','Open mouth','Rounded mouth','Wide mouth','Teeth-visible mouth','Blink','Brow change']);
 for(const row of lines.slice(1)){assert.equal(row.length,8);assert.ok(row.slice(0,4).every(Boolean));assert.deepEqual(row.slice(4),['','','','']);}
 assert.ok(Buffer.byteLength(text)>1200&&Buffer.byteLength(text)<22000);
});
