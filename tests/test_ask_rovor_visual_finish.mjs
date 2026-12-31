import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const html=readFileSync(new URL('../dashboard/command-center/native-v8-9/index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../dashboard/command-center/native-v8-9/ask-finish.css',import.meta.url),'utf8');
test('finish is isolated to the existing AI workspace',()=>{
  assert.match(html, /<link rel="stylesheet" href="\.\/ask-finish\.css">/);
  assert.ok(Buffer.byteLength(html,'utf8')<450000,'Preserve existing initial HUD payload limit');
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
test('the actual conversation has one quiet welcome and distinct message surfaces',()=>{
  assert.match(css,/\.ask-crown svg \{display:none\}/);
  assert.match(css,/\.ask-insignia:after \{width:47px;height:36px\}/);
  assert.match(css,/\.rvc-action-welcome \.ask-pills\s*\{[\s\S]*?grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(css,/\.rvc-action-welcome \.ask-pill\[aria-expanded=true\]/);
  assert.match(css,/#rvc-log \.rvc-msg \{padding:0!important;border:0!important;box-shadow:none!important;background:transparent!important\}/);
  assert.match(css,/\.rvc-user \.rvc-message-body \{width:fit-content;box-sizing:border-box;min-width:0;max-width:min\(88%,650px\)/);
  assert.match(css,/\.rvc-bot \.rvc-message-body \{[\s\S]*?line-height:1\.66!important;max-width:100%/);
});
test('execution styling follows actual receipt states and preserves accessible actions',()=>{
  assert.match(css,/\.ask-stage\[data-state=active\]/);
  assert.match(css,/\.ask-stage\[data-state=done\] \{color:var\(--ask-success\)/);
  assert.match(css,/\.ask-step:is\(\[data-phase=complete\],\[data-phase=inspected\]\)/);
  assert.match(css,/\.ask-step\[data-phase=failed\]/);
  assert.match(css,/\.rvc-sidebar \.rvc-sessions button\[aria-current=true\]/);
  assert.match(css,/:is\(button,a,select,summary\):focus-visible/);
  assert.match(css,/\.rvc-msg>\.rvc-copy:not\(\[hidden\]\)\s*\{[\s\S]*?min-height:44px!important/);
  assert.doesNotMatch(css,/\.rvc-stop[^{]*\{[^}]*display:none/i);
  assert.doesNotMatch(css,/\.rw-stop[^{]*\{/i,'Global STOP is not restyled or hidden');
});
test('the quiet palette maintains strong text contrast',()=>{
  const luma=hex=>{
    const v=hex.match(/../g).map(c=>parseInt(c,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return .2126*v[0]+.7152*v[1]+.0722*v[2];
  };
  const val=name=>css.match(new RegExp('--ask-'+name+':#([0-9a-f]{6})(?:;|\\b)'))[1];
  for(const bg of ['canvas','surface','raised'])for(const fg of ['ink','subtle','accent']){
    const a=luma(val(bg)),b=luma(val(fg));
    assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5,fg+' on '+bg);
  }
});
test('live assignment receipts and verified file links receive equivalent treatment',()=>{
  assert.match(css,/\.rvc-receipt\[data-stage\]\s*\{[\s\S]*?border-radius:16px!important/);
  assert.match(css,/li\[data-state=complete\]/);
  assert.match(css,/li\[data-state=current\]/);
  assert.match(css,/\.rvc-receipt\[data-stage=ready\]/);
  assert.match(css,/\.rvc-receipt\[data-stage=attention\]/);
  assert.match(css,/a\.rvc-copy\[href\^="\/api\/hud\/"\]:not\(\[hidden\]\)/);
});
test('saved deliverable cards keep original media controls and make verified actions easy to find',()=>{
  assert.match(css,/\.rvc-owner-overview\.rvc-owner-inline\s*\{[\s\S]*?width:100%!important;max-width:100%!important/);
  assert.match(css,/\.rvc-inline-card:has\(\.rvc-inline-page-grid,\.rvc-inline-checklist,\.rvc-inline-table,\.rvc-inline-package\)/);
  assert.match(css,/\.rvc-inline-actions \.rvc-overview-action\s*\{[\s\S]*?min-height:44px!important/);
  assert.match(css,/\.rvc-inline-actions \.rvc-overview-action\[data-secondary=true\]/);
  assert.match(css,/@container\(min-width:390px\)/);
  assert.match(css,/\.rvc-inline-media audio \{display:block;width:100%;min-height:44px/);
  assert.doesNotMatch(css,/\.rvc-inline-media[^{}]*\{[^{}]*display:none/);
});

test('default Ask ROVOR uses a distinct command bar, authentic insignia and substantial input dock',()=>{
  const redesign=css.split('/* ROVOR conversation material system')[1];
  assert.ok(redesign, 'the default screen redesign is present');
  assert.match(redesign,/\.rvc-main>header\s*\{[\s\S]*?min-height:64px!important/);
  assert.match(redesign,/\.rvc-main>header>strong>span\s*\{[\s\S]*?width:28px!important/);
  assert.match(redesign,/\.rvc-quick-new:not\(\[hidden\]\)\s*\{[\s\S]*?background:#c2e8ff!important/);
  assert.match(redesign,/\.rvc-user \.rvc-message-body\s*\{[\s\S]*?border:0!important;border-radius:20px 20px 6px 20px!important/);
  assert.match(redesign,/\.rvc-action-welcome \.ask-pills \{grid-template-columns:minmax\(0,1fr\)!important/);
  assert.match(redesign,/\.rvc-main footer form\s*\{[\s\S]*?grid-template-columns:48px minmax\(0,1fr\) 48px!important/);
  assert.match(redesign,/\[data-chat-keyboard=true\][\s\S]*?grid-template-columns:44px minmax\(0,1fr\) 44px!important/);
  assert.match(redesign,/\.rvc-stop:not\(\[hidden\]\)/);
  assert.doesNotMatch(redesign,/grid-row:|position:\s*fixed|100dvh|\.rvc-stop[^{}]*\{[^{}]*display:none/,'Preserve the existing inline composition and keyboard ownership');
});
