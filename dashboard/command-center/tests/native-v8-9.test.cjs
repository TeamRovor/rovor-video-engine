'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const base=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(base,'native-v8-9','index.html'),'utf8');
test('v8.9 native UI is self-contained and previous versions remain accessible',()=>{
 assert.match(html,/<title>ROVOR DIGITAL · Command Center<\/title>/);
 assert.ok(Buffer.byteLength(html,'utf8')<450000,'Initial HUD exceeds the reduced payload budget');
 assert.ok((html.match(/data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/=]{1000,}/g)||[]).length>=5,'Missing self-contained, non-placeholder visual assets');
 assert.ok((html.match(/data:image\//g)||[]).length>=5);
 assert.ok(!html.includes('<div class="top-glyph"></div>'));
 assert.ok(fs.existsSync(path.join(base,'native','index.html')),'Missing v8.5 rollback');
 assert.ok(fs.existsSync(path.join(base,'exact','index.html')),'Missing exact-image rollback');
});
test('all six cards are real scroll regions with an affordance and summary-count switch',()=>{
 for(const id of ['tasksPanel','workloadPanel','activityPanel','systemsList','quotaPreview','sourcePreview']){
   assert.match(html,new RegExp('id="'+id+'"'));
 }
 assert.match(html,/role="region"/);
 assert.match(html,/class="panel-body preview-scroll"/);
 assert.match(html,/id="taskScopeButton"/);
 assert.match(html,/preview-has-more/);
 assert.match(html,/SCROLL  ↓/);
 assert.match(html,/\.task-entry\s*\{[^}]*flex-shrink:\s*0/s);
 assert.match(html,/min-height:\s*40px/);
 assert.match(html,/min-height:\s*44px/);
});
test('focus modules match cockpit style and preserve scroll positions',()=>{
 assert.match(html,/\.drawer\{isolation:isolate;/);
 assert.match(html,/\.screen\{position:fixed;/);
 assert.match(html,/previewPositions/);
 assert.match(html,/aria-modal="true"/);
 assert.match(html,/Escape/);
 assert.match(html,/prefers-reduced-motion:reduce/);
 assert.match(html,/coordination\/tasks\.json/);
 assert.match(html,/coordination\/work-routing\.json/);
 assert.match(html,/state\.mode='verified'/);
 const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)];
 assert.equal(scripts.length,1);
 assert.doesNotThrow(()=>new vm.Script(scripts[0][1]));
});
test('new route is default but older pages still exist',()=>{
 const home=fs.readFileSync(path.join(base,'index.html'),'utf8');
 assert.match(home,/workforce \? '\.\/workforce\/' : '\.\/native-v8-9\/'/);
 assert.match(home,/new URLSearchParams\(location\.search\)/);
 assert.match(home,/url=\.\/native-v8-9\//);
});

test('Pages upload and deployment use one artifact per workflow attempt',()=>{
 const workflow=fs.readFileSync(path.resolve(base,'../../.github/workflows/deploy-command-center-pages.yml'),'utf8');
 const identifier='github-pages-'+'$'+'{{ github.run_id }}-'+'$'+'{{ github.run_attempt }}';
 assert.ok(workflow.includes('name: '+identifier));
 assert.ok(workflow.includes('artifact_name: '+identifier));
 assert.equal(workflow.split(identifier).length,3);
 const upload=workflow.indexOf('uses: actions/upload-pages-artifact@v3');
 const settle=workflow.indexOf('run: sleep 60');
 const deploy=workflow.indexOf('uses: actions/deploy-pages@v4');
 assert.ok(upload>=0&&upload<settle&&settle<deploy,'bounded indexing grace precedes the only deployment');
 assert.equal((workflow.match(/uses: actions\/deploy-pages@v4/g)||[]).length,1);

});

test('owner landing shows one conversation shortcut and hides it when typing',()=>{
 const shell=html.split('/* Conversation-first private shell */')[1].split('</style>')[0];
 assert.ok(shell.includes('.ask-inbox,.ask-resume>:nth-child(n+2)'));
 assert.ok(shell.includes('[data-chat-keyboard=true] #rvc .ask-resume{display:none!important}'));
 assert.ok(shell.includes('.ask-resume:not([hidden]) .ask-file:first-child'));
 assert.match(shell,/\.rw-command \.rw-quick:nth-child\(n\+4\)\{background:transparent!important;min-height:48px;flex-direction:row/);
 assert.match(shell,/\[data-chat-keyboard=true\] #rvc \.rvc-action-welcome :is\(\.ask-crown,\.ask-pills,\.ask-palette,\.rvc-welcome-shortcuts\)\{display:none!important\}/);
 assert.match(shell,/\.rvc-welcome-shortcuts summary\{min-height:44px/);
 assert.ok(!shell.includes('.rw-home-controls{display:none'));
});
