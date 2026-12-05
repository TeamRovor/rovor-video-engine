import test from 'node:test';
import assert from 'node:assert/strict';
import {findOwnerPassedProposals} from '../tools/cloud_workflow_proposal_bridge.mjs';

const readerToken='r'.repeat(40);
const enc=new TextEncoder();
const valid=JSON.stringify({source:'existing_cloudflare_hud_gemini_workforce',
 mac_required:false,site_review_ledger_synced:false,items:[],padding:'€'});
function stream(chunks){
 let reads=0,cancelled=false;
 const body=new ReadableStream({
  pull(c){if(reads===chunks.length)c.close();else c.enqueue(chunks[reads++]);},
  cancel(){cancelled=true;}
 },{highWaterMark:0});
 return {response:new Response(body),reads:()=>reads,cancelled:()=>cancelled};
}
test('private review bridge rejects oversized UTF-8 stream before consuming later chunks',async()=>{
 const m=stream([enc.encode('€'.repeat(20000)),enc.encode('€'.repeat(20000)),enc.encode('must not read')]);
 let requests=0;
 await assert.rejects(findOwnerPassedProposals({readerToken,send:async()=>{requests++;return m.response;}}),
  /private_d1_response_oversized/);
 assert.equal(requests,1);
 assert.equal(m.reads(),2);
 assert.equal(m.cancelled(),true);
});
test('private review bridge decodes UTF-8 split across chunk boundaries',async()=>{
 const bytes=enc.encode(valid),i=bytes.indexOf(0xe2);
 assert(i>0);
 const m=stream([bytes.slice(0,i+1),bytes.slice(i+1,i+2),bytes.slice(i+2)]);
 assert.deepEqual(await findOwnerPassedProposals({readerToken,send:async()=>m.response}),[]);
 assert.equal(m.reads(),3);
});
test('invalid UTF-8 is denied and unread response is cancelled',async()=>{
 const m=stream([Uint8Array.of(0xff),enc.encode('must not read')]);
 await assert.rejects(findOwnerPassedProposals({readerToken,send:async()=>m.response}),
  /private_d1_response_invalid/);
 assert.equal(m.reads(),1);
 assert.equal(m.cancelled(),true);
});
test('empty response body fails closed',async()=>{
 await assert.rejects(findOwnerPassedProposals({readerToken,send:async()=>new Response(null)}),
  /private_d1_response_invalid/);
});
