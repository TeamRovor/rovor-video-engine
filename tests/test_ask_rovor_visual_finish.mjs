import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const html=readFileSync(new URL('../dashboard/command-center/native-v8-9/index.html',import.meta.url),'utf8');
const start=html.indexOf('/* Ask ROVOR visual finish');
const end=html.indexOf('/* Native conversation feedback */',start);
const css=html.slice(start,end);
test('finish is isolated to the existing AI workspace',()=>{
  assert.ok(start>0&&end>start);
  assert.match(css,/#rovor-workspace-host \.rw\.rd-desktop\[data-rw-view=ai\] #rvc\.rw-chat-focused/);
  assert.match(css,/\.rvc-main>header \.rvc-model-slot select\s*\{[\s\S]*?min-height:44px!important/);
  assert.match(css,/form textarea\s*\{[\s\S]*?font-size:16px!important/);
  assert.match(css,/@media\(max-width:360px\)/);
  assert.doesNotMatch(css,/position:\s*fixed|100vh|100dvh/);
});
test('the existing send, stop, jump and progress state stay usable',()=>{
  assert.match(css,/\.rvc-jump-latest:not\(\[hidden\]\)\s*\{[\s\S]*?left:auto!important;right:/);
  assert.match(css,/\.rvc-stop:not\(\[hidden\]\)/);
  assert.match(css,/button\[type=submit\]:disabled \{opacity:\.38!important\}/);
  assert.match(css,/\[data-response-phase=queued\].*border-color:/);
  assert.match(css,/\[data-response-phase=running\].*border-color:/);
});
test('no perpetual paint animation and reduced motion is respected',()=>{
  assert.match(css,/backdrop-filter:none!important/);
  assert.match(css,/form\[data-waiting=true\] \{background-image:none!important;animation:none!important\}/);
  assert.match(css,/form\[data-response-phase=running\]::before \{animation:none!important/);
  assert.doesNotMatch(html,/@keyframes rovorWait/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
});
