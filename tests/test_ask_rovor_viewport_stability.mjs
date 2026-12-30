import test from 'node:test';
import assert from 'node:assert/strict';
import {installChatViewport} from '../dashboard/command-center/native-v8-9/chat-viewport.mjs';

// Realistic bounded scroll geometry; a resize can deliver a scroll event
// before the viewport's animation-frame handler, as on mobile browsers.
function harness({mobile=true,welcome=false,top=900}={}){
 let frame,actualTop=top,clientHeight=400,measured=44,composerHeight=44,viewportHeight=800;
 const win=Object.assign(new EventTarget(),{
  innerWidth:mobile?390:1400,innerHeight:viewportHeight,
  matchMedia:()=>({matches:mobile}),requestAnimationFrame:fn=>{frame=fn;return 1;},
  cancelAnimationFrame:()=>{frame=null;},MutationObserver:class{observe(){}disconnect(){}}
 });
 win.parent=win;
 const doc=Object.assign(new EventTarget(),{defaultView:win,documentElement:{classList:{add(){},remove(){}}}});
 const layout=()=>{clientHeight=viewportHeight-356-composerHeight;};
 const input=Object.assign(new EventTarget(),{value:'',clientWidth:300,style:{
  setProperty(_,value){composerHeight=parseInt(value,10);layout();},
  removeProperty(){composerHeight=44;layout();}
 }});
 Object.defineProperty(input,'scrollHeight',{get:()=>measured});
 const root={dataset:{rwView:'ai'},style:{
  setProperty(name,value){if(name==='--rw-chat-height'){viewportHeight=parseInt(value,10);layout();}},
  removeProperty(){}
 }};
 const log=Object.assign(new EventTarget(),{scrollHeight:1300,querySelector:()=>welcome?{}:null});
 Object.defineProperties(log,{
  clientHeight:{get:()=>clientHeight},
  scrollTop:{get:()=>Math.min(actualTop,Math.max(0,log.scrollHeight-clientHeight)),
   set:v=>{actualTop=Math.max(0,Math.min(v,Math.max(0,log.scrollHeight-clientHeight)));}}
 });
 const panel=Object.assign(new EventTarget(),{dataset:{open:'true',workspace:'true'},querySelector:k=>k==='form textarea'?input:k==='#rvc-log'?log:{}});
 const close=installChatViewport({ownerDocument:doc,querySelector:()=>root},panel);
 const flush=()=>{assert.ok(frame,'layout frame scheduled');const run=frame;frame=null;run();};
 const scroll=v=>{log.scrollTop=v;log.dispatchEvent(new Event('scroll'));};
 const changeHeight=height=>{
  win.innerHeight=height;viewportHeight=height;layout();
  log.dispatchEvent(new Event('scroll'));win.dispatchEvent(new Event('resize'));flush();
 };
 const type=(value,height)=>{input.value=value;measured=height;input.dispatchEvent(new Event('input'));flush();};
 const focus=()=>{doc.activeElement=input;input.dispatchEvent(new Event('focus'));flush();};
 const latest=()=>assert.equal(log.scrollHeight-log.clientHeight-log.scrollTop,0);
 flush();
 return {log,scroll,changeHeight,type,focus,latest,close,flush};
}

test('opening an iPhone keyboard and resizing its composer preserves latest following',()=>{
 const h=harness();
 h.latest();h.focus();h.changeHeight(550);h.latest();
 h.type('first line\nsecond line',95);h.latest();
 h.changeHeight(800);h.latest();
 h.close();
});

test('reading earlier chat is not pulled back to latest during typing or keyboard resizing',()=>{
 const h=harness();
 h.scroll(180);h.focus();h.changeHeight(550);assert.equal(h.log.scrollTop,180);
 h.type('a long question',180);assert.equal(h.log.scrollTop,180);
 h.changeHeight(800);assert.equal(h.log.scrollTop,180);
 h.scroll(h.log.scrollHeight);h.type('one more line',95);h.latest();
 h.close();
});

test('welcome starts at the top, then lets users read actions while typing',()=>{
 const h=harness({welcome:true,top:230});
 assert.equal(h.log.scrollTop,0);
 h.focus();h.changeHeight(550);assert.equal(h.log.scrollTop,0);
 h.scroll(160);h.type('first line',60);assert.equal(h.log.scrollTop,160);
 h.type('first line\nsecond line',90);assert.equal(h.log.scrollTop,160);
 h.changeHeight(560);assert.equal(h.log.scrollTop,160);
 h.close();
});

test('desktop composer grows without pulling the reader away from their chosen position',()=>{
 const h=harness({mobile:false});
 h.latest();h.type('multiple lines',108);h.latest();
 h.scroll(300);h.type('more lines',132);assert.equal(h.log.scrollTop,300);
 h.changeHeight(720);assert.equal(h.log.scrollTop,300);
 h.scroll(h.log.scrollHeight);h.type('',44);h.latest();h.close();
});
