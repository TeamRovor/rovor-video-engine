import test from 'node:test';
import assert from 'node:assert/strict';
import {groundedIntent} from '../dashboard/command-center/native-v8-9/chat-read-intents.mjs';
const latest={kind:'files',query:'motion clip',videos:true,latest:true};
test('plain-language requests open the latest verified saved video without a model call',()=>{
 for(const request of [
  'Show me the video you just made','Where is the video you created?',
  'Where’s the last animation you made?','Let me see the latest video',
  'Can I watch the last animation?','Can you play the video you rendered for me?',
  'I want to watch the video we made','Could I see our most recent finished clip?',
  'Where can I find the video ROVOR produced?','Play the completed video you made, please',
  'Show me the latest video','Show me your latest video','Please open the last saved motion clip',
  'Show me the video you have just finished'
 ])assert.deepEqual(groundedIntent(request),latest,request);
});
test('new work and ambiguous requests are not replaced by latest-video retrieval',()=>{
 for(const request of [
  'Make a new video','Create the video you described','Edit the video you just made',
  'Show me how to create the video','Could you make a video?',
  'What is the video you made about?','Find the video I uploaded',
  'Show me the video you will make','Show me a video we could make',
  'Show me the product video you made','Show me the video','Can I watch it?',
  "Don't play the latest video",'Never show the video you made',
  'What if we made the latest video?','Show me the latest video and edit it'
 ])assert.notDeepEqual(groundedIntent(request),latest,request);
 assert.deepEqual(groundedIntent('Show my saved videos'),{kind:'files',query:'motion clip',videos:true});
 assert.deepEqual(groundedIntent('Play the portrait video'),{kind:'files',query:'portrait blender product motion clip',videos:true});
});
