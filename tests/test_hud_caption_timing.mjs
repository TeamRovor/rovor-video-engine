import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectCaptionTiming} from '../dashboard/command-center/native-v8-9/studio-video.mjs';
const srt=(id,start,end,body='Caption')=>id+'\n'+start+' --> '+end+'\n'+body;
test('SRT accepts exact touching intervals and UTF-8 BOM/CRLF without exposing captions',()=>{
 const raw='\uFEFF'+[srt(1,'00:00:01,000','00:00:02,000','Private text'),srt(2,'00:00:02,000','00:00:03,000')].join('\n\n').replaceAll('\n','\r\n');
 const result=inspectCaptionTiming(raw,'srt',3000);
 assert.equal(result.valid,true);assert.equal(result.cues,2);assert.equal(result.durationChecked,true);assert.deepEqual(result.warnings,[]);assert.ok(!JSON.stringify(result).includes('Private text'));
});
test('WebVTT supports named cues, notes and standard cue settings',()=>{
 const raw='WEBVTT\n\nNOTE description\nnot a cue\n\nintro\n00:00.000 --> 00:01.000 align:start\nHello\n\n00:00:01.000 --> 00:00:02.000\nWorld';
 const r=inspectCaptionTiming(raw,'vtt');assert.equal(r.valid,true);assert.equal(r.cues,2);assert.equal(r.durationChecked,false);
});
test('rejects invalid timestamps, missing sequence and nonpositive ranges',()=>{
 for(const text of ['00:00:00,000 --> 00:00:01,000\nHello',srt(1,'00:61:00,000','00:00:02,000'),srt(1,'00:00:02,000','00:00:02,000'),srt(1,'00:00:03,000','00:00:02,000'),srt(1,'00:00:00.000','00:00:02.000')])assert.equal(inspectCaptionTiming(text,'srt').valid,false);
});
test('flags out of order, elapsed duration and overlap with earlier long cue',()=>{
 const text=[srt(1,'00:00:01,000','00:00:10,000'),srt(2,'00:00:02,000','00:00:03,000'),srt(3,'00:00:01,500','00:00:04,000')].join('\n\n');
 const r=inspectCaptionTiming(text,'srt',9000);assert.equal(r.valid,false);assert.equal(r.warnings.length,2);assert.match(r.problems.join(' '),/beyond.*out of sequence/);
});
test('rejects empty captions, malformed UTF-8/control data and unsupported inputs',()=>{
 for(const [value,format] of [[srt(1,'00:00:00,000','00:00:01,000',''),'srt'],['WEBVTT\n\nNOTE only','vtt'],['WEBVTT\n00:00.000 --> 00:01.000\nHello','vtt'],['bad\u0000','srt'],['bad','txt'],['a'.repeat(1024*1024+1),'srt']])assert.equal(inspectCaptionTiming(value,format).valid,false);
});
