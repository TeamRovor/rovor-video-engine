import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {artifactDocx} from '../integrations/hud-cloud/artifact-docx.mjs';
const output='# Brand launch brief\n## Objective\nCreate a cohesive visual system for ROVOR.\n\n- Define visual palette.\n- Draft service copy.\n\n`<script> & 🎬`\nHank\tReview';
const sha=createHash('sha256').update(output).digest('hex');
const row={id:'gc-demo-result',title:'Brand launch brief & assets',employee:'Hank',finished_at:1766630000000,state:'needs_review',human_review:'not_recorded',output,output_sha256:sha};
function members(b){
 const out=new Map();let off=0;
 while(b.readUInt32LE(off)===0x04034b50){
  assert.equal(b.readUInt16LE(off+8),0);
  const n=b.readUInt16LE(off+26),x=b.readUInt16LE(off+28),size=b.readUInt32LE(off+18);
  const name=b.subarray(off+30,off+30+n).toString('utf8'),start=off+30+n+x;
  out.set(name,b.subarray(start,start+size).toString('utf8'));off=start+size;
 }
 assert.equal(b.readUInt32LE(off),0x02014b50);
 return out;
}
test('Word export returns a deterministic inert editable OpenXML file with the original receipt',async()=>{
 const load=async()=>Buffer.from(await (await artifactDocx(row,row.id,sha)).arrayBuffer());
 const b=await load(),m=members(b),d=m.get('word/document.xml');
 assert.deepEqual(b,await load());
 assert.deepEqual([...m.keys()],['[Content_Types].xml','_rels/.rels','word/document.xml','word/styles.xml','word/_rels/document.xml.rels']);
 assert.match(d,/ROVOR DIGITAL/);assert.match(d,/Brand launch brief &amp; assets/);
 assert(d.includes(sha));assert(d.includes(row.id));assert(d.includes('Not reviewed'));
 assert.match(d,/w:pStyle w:val="Heading1"/);assert.match(d,/w:pStyle w:val="ListLine"/);
 assert.match(d,/&lt;script&gt; &amp; 🎬/);assert(!d.includes('<script>'));
 assert.match(d,/<w:tab\/>/);assert(![...m.values()].some(s=>s.includes('TargetMode="External"')));
});
test('Word export rejects changed, missing, unfinished, or malformed source receipts',async()=>{
 for(const [r,id,hash] of [[{...row,output:output+'altered'},row.id,sha],[{...row,state:'queued'},row.id,sha],
  [null,row.id,sha],[row,row.id,'0'.repeat(64)],[{...row,output:'a'.repeat(30001)},row.id,sha]]){
  assert.equal((await artifactDocx(r,id,hash)).status,409);
 }
 assert.equal((await artifactDocx(row,'bad/id',sha)).status,400);
});
