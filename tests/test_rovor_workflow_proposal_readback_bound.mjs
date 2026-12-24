import test from 'node:test';
import assert from 'node:assert/strict';
import {findOwnerPassedProposals} from '../tools/cloud_workflow_proposal_bridge.mjs';

const readerToken='r'.repeat(40);
const encoder=new TextEncoder();
const status=JSON.stringify({source:'existing_cloudflare_hud_gemini_workforce',
 mac_required:false,site_review_ledger_synced:false,items:[]});
const read=send=>findOwnerPassedProposals({readerToken,send});

test('private status accepts exactly the byte limit and rejects one byte beyond',async()=>{
 const payload=status.padEnd(100000,' ');
 assert.deepEqual(await read(async()=>new Response(payload)),[]);
 await assert.rejects(()=>read(async()=>new Response(payload+' ')),/private_d1_response_oversized/);
});

test('private readback stops consuming an oversized streaming response',async()=>{
 let cancelled=false,pulls=0;
 const stream=new ReadableStream({
  pull(controller){pulls++;controller.enqueue(new Uint8Array(50001));},
  cancel(){cancelled=true;}
 });
 await assert.rejects(()=>read(async()=>new Response(stream)),/private_d1_response_oversized/);
 assert.equal(cancelled,true);
 assert(pulls<5,'the reader must stop before consuming the remaining stream');
});

test('byte limit is enforced for multibyte JSON; invalid UTF-8 is not repaired',async()=>{
 const payload=JSON.stringify({...JSON.parse(status),padding:'é'.repeat(55000)});
 assert(payload.length<100000);
 assert(encoder.encode(payload).byteLength>100000);
 await assert.rejects(()=>read(async()=>new Response(payload)),/private_d1_response_oversized/);
 const prefix=encoder.encode(status.slice(0,-1)+',"padding":"');
 const suffix=encoder.encode('"}');
 const invalid=new Uint8Array(prefix.length+1+suffix.length);
 invalid.set(prefix);invalid[prefix.length]=0xff;invalid.set(suffix,prefix.length+1);
 await assert.rejects(()=>read(async()=>new Response(invalid)),/private_d1_response_invalid/);
});

test('the same bounded readback applies to private draft responses',async()=>{
 const row={id:'gc-'+'a'.repeat(48),task_id:'cloud-walter-workflow-factory-20261110',
  employee:'Walter',kind:'plan',state:'needs_review',actual_model:'gemini-3.5-flash-lite',
  human_review:'passed',reviewed_at:Date.now()-1000,output_sha256:'a'.repeat(64)};
 let calls=0;
 await assert.rejects(()=>read(async()=>{
  calls++;
  return calls===1?Response.json({...JSON.parse(status),items:[row]}):new Response(' '.repeat(100001));
 }),/private_d1_response_oversized/);
 assert.equal(calls,2);
});
