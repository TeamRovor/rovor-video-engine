import test from 'node:test';
import assert from 'node:assert/strict';
import {findOwnerPassedProposals} from '../tools/cloud_workflow_proposal_bridge.mjs';

const encoder=new TextEncoder();
const base={source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,site_review_ledger_synced:false,items:[]};
const read=response=>findOwnerPassedProposals({readerToken:'r'.repeat(40),send:async()=>response});
const json=padding=>encoder.encode(JSON.stringify({...base,padding}));

test('valid exactly 100000 byte JSON remains readable across UTF-8 chunk boundaries',async()=>{
 const empty=json('').length;
 const bytes=json('é'+'x'.repeat(100000-empty-2));
 assert.equal(bytes.length,100000);
 const split=bytes.indexOf(0xc3)+1;
 const response=new Response(new ReadableStream({start(c){
  c.enqueue(bytes.subarray(0,split));c.enqueue(bytes.subarray(split));c.close();
 }}));
 assert.deepEqual(await read(response),[]);
});
test('chunked response aborts at byte cap without reading all chunks',async()=>{
 let pulls=0,cancelled=false;
 const response=new Response(new ReadableStream({
  pull(c){pulls++;if(pulls===10){c.close();return;}c.enqueue(new Uint8Array(60000));},
  cancel(){cancelled=true;}
 }));
 await assert.rejects(()=>read(response),/private_d1_response_oversized/);
 assert.equal(cancelled,true);
 assert(pulls<10);
});
test('multibyte JSON exceeding the byte cap is rejected despite smaller character count',async()=>{
 const bytes=json('é'.repeat(50000));
 assert(bytes.length>100000);
 await assert.rejects(()=>read(new Response(bytes)),/private_d1_response_oversized/);
});
test('malformed UTF-8 and missing response body fail closed',async()=>{
 await assert.rejects(()=>read(new Response(Uint8Array.of(0xc3,0x28))),/private_d1_response_invalid/);
 await assert.rejects(()=>read(new Response(null)),/private_d1_response_invalid/);
});
