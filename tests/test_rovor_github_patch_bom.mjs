import test from 'node:test';
import assert from 'node:assert/strict';
import {decodePatchBlob,replaceExact} from '../integrations/hud-cloud/github-patch-gateway.mjs';

test('owner-reviewed replacement preserves every unapproved UTF-8 BOM byte',()=>{
 const before='\uFEFF# Heading\r\nColor: blue\r\n';
 const bytes=Buffer.from(before,'utf8');
 const decoded=decodePatchBlob(bytes);
 assert.deepEqual(Buffer.from(decoded,'utf8'),bytes);
 const changed=replaceExact(decoded,'Color: blue','Color: white');
 assert.deepEqual(Buffer.from(changed,'utf8'),Buffer.from('\uFEFF# Heading\r\nColor: white\r\n','utf8'));
 // An explicitly approved anchor can itself include the BOM.
 assert.equal(replaceExact(decoded,'\uFEFF# Heading','\uFEFF# Updated'),'\uFEFF# Updated\r\nColor: blue\r\n');
});

test('source decoding preserves ordinary UTF-8 and rejects invalid bytes',()=>{
 const plain='Heading — café\r\n';
 assert.equal(decodePatchBlob(Buffer.from(plain,'utf8')),plain);
 assert.throws(()=>decodePatchBlob(Uint8Array.from([0xef,0xbb,0xbf,0xc3,0x28])));
});
