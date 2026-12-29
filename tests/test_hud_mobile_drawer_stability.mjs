import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';

const html=readFileSync(new URL('../dashboard/command-center/native-v8-9/index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../dashboard/command-center/native-v8-9/hud-mobile.css',import.meta.url),'utf8');
const worker=readFileSync(new URL('../integrations/hud-cloud/worker.mjs',import.meta.url),'utf8');

test('native HUD retains core controls within the reduced initial payload budget',()=>{
 assert(Buffer.byteLength(html,'utf8')<450000,'initial HUD HTML must remain below 450 KB');
 for(const id of ['hud','glance','tasksPanel','workloadPanel','activityPanel','systemsList','quotaPreview','sourcePreview','interactiveEarth','coreButton','screen','drawerBody'])assert.match(html,new RegExp('id="'+id+'"'));
 const scripts=[...html.matchAll(/<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/g)];
 assert(scripts.length>0);
 for(const [i,m] of scripts.entries())new Script(m[1],{filename:'original-hud-'+i+'.js'});
});

test('five-second background telemetry skips re-renders while user scrolls or searches',()=>{
 assert.match(html,/const recentlyInteracting=\(\)=>performance\.now\(\)-lastLiveInteractionAt<1900/);
 assert.match(html,/document\.addEventListener\('touchmove',recordLiveInteraction/);
 assert.match(html,/document\.addEventListener\('scroll',recordLiveInteraction,true\)/);
 assert.match(html,/if\(!force&&popupHost\.firstElementChild&&[\s\S]*?recentlyInteracting\(\)/);
 assert.match(html,/document\.activeElement\?\.hasAttribute\('data-live-search'\)/);
 assert.match(html,/function applySearchFilter\(\)/);
 assert.match(html,/filter=event\.target\.value;[\s\S]*?applySearchFilter\(\)/);
 assert.doesNotMatch(html,/filter=event\.target\.value;paintPopup\(\)/);
 assert.match(html,/const outerScroll=popupHost\.closest\('\.drawer-inner'\)\?\.scrollTop/);
 assert.match(html,/outer\.scrollTop=outerScroll/);
 assert.match(html,/if\(b\.dataset\.liveTab\)\{tab=b\.dataset\.liveTab;redraw\(true\)/);
 assert.match(html,/finally\{inFlight=false;redraw\(\)/);
});

test('phone drawer has a stable viewport, readable tabs and a single vertical scroll owner',()=>{
 assert.match(worker,/<link rel="stylesheet" href="\/hud-mobile\.css">/);
 assert.match(css,/height:100dvh!important/);
 assert.match(css,/#screen \.drawer-inner/);
 assert.match(css,/overscroll-behavior-y:contain/);
 assert.match(css,/-webkit-overflow-scrolling:touch/);
 assert.match(css,/#rovor-workload-popup \.wl-model-scroll\{[\s\S]*?max-height:none!important/);
 assert.match(css,/#rovor-workload-popup \.wl-actions\{[\s\S]*?grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/#screen \.drawer-inner \.tool-input\{[\s\S]*?font-size:16px!important/);
 assert.match(html,/originalBodyOverflow=document\.body\.style\.overflow/);
 assert.match(html,/document\.body\.style\.overflow=originalBodyOverflow\?\?''/);
 assert.match(html,/\(pointer:coarse\), \(max-width:780px\)/);
});

test('mobile style is read-only and never alters paid routing or model permissions',()=>{
 assert.doesNotMatch(css,/api_key|token|secret|fetch\(|display:none!important.*\.drawer/);
 assert.doesNotMatch(worker,/GEMINI_ACTIVATE_ONCE.*true.*true/);
});

test('orbital shell uses the actual interactive Earth and native command routes',()=>{
 assert.match(html,/<div class="orb-stage">[\s\S]*?<div class="planet" id="interactiveEarth" tabindex="0" role="button"/);
 assert.match(html,/<button type="button" class="orb-mark orb-west" data-view="workload"/);
 assert.match(html,/<button type="button" class="orb-mark orb-east" data-view="activity"/);
 assert.match(html,/<button class="brand-core" id="coreButton"[^>]*aria-label="Open command console"/);
 assert.match(html,/id="rdWorkforce"[\s\S]*?id="rdQueued"[\s\S]*?id="rdRunning"[\s\S]*?id="rdReview"/);
 assert.match(html,/motion:!window\.matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches/);
 assert.match(html,/document\.body\.classList\.toggle\('motion-off',document\.hidden\|\|!state\.motion\)/);
 assert.match(html,/#hud \.deck \.core\{height:auto!important;min-height:0!important;max-height:none!important;display:flex!important/);
 assert.match(html,/open\(\['dashboard','workload','tasks','activity','settings'\]\[Number\(e\.key\)-1\]\)/);
});


test('video gallery recovers from an empty or temporarily unavailable saved file read',async()=>{
 const {mountMotionGallery}=await import('../dashboard/command-center/native-v8-9/project-terminal-files.mjs');
 const doc={defaultView:{setTimeout,clearTimeout},createElement(tag){return {tag,children:[],hidden:false,textContent:'',classList:{add(){}},setAttribute(k,v){this[k]=v},getAttribute(k){return this[k]},removeAttribute(k){delete this[k]},append(...a){this.children.push(...a)},replaceChildren(...a){this.children=a},get childElementCount(){return this.children.length},addEventListener(){}}}};
 const clip={terminal:true,title:'Original Blender product motion clip',previewHref:'/api/hud/tools/terminal-preview/'+'a'.repeat(32)+'/'+'b'.repeat(64)};
 let reads=0;const gallery=mountMotionGallery(doc,{load:async()=>{reads++;if(reads===1)return {files:[]};if(reads===3)throw Error('temporarily unavailable');return {files:[clip]};}});
 const [, , ,cards,status,retry]=gallery.root.children;
 await gallery.refresh();assert.equal(status.textContent,'No saved videos yet.');assert.equal(retry.hidden,false);
 await gallery.refresh();assert.equal(reads,2);assert.equal(cards.childElementCount,1);assert.equal(retry.hidden,true);
 await gallery.refresh();assert.equal(reads,2);
 await gallery.refresh(true);assert.equal(reads,3);assert.equal(cards.childElementCount,1);assert.equal(retry.hidden,false);
 await gallery.refresh();assert.equal(reads,4);assert.equal(cards.childElementCount,1);assert.equal(retry.hidden,true);
});
