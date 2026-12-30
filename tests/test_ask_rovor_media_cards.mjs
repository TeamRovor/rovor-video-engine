import test from 'node:test';
import assert from 'node:assert/strict';
import {mountLocalChatMedia} from '../dashboard/command-center/native-v8-9/studio-image.mjs';

const id='11111111-1111-4111-8111-111111111111';
const picture={id,name:'rovor-edited-photo.png',width:960,height:1200,detail:'Edited locally · original unchanged',blob:new Blob(['photo'],{type:'image/png'})};
const video={...picture,name:'rovor-trimmed-video.mp4',width:1920,height:1080,blob:new Blob(['video'],{type:'video/mp4'})};

function fixture(record,{sharing=true,sharingFails=false,dialogSupport=true}={}){
 const created=[],revoked=[],observers=[],shares=[];
 const win=new EventTarget();
 win.URL={createObjectURL(blob){const url='blob:fixture-'+created.length;created.push({url,blob});return url;},revokeObjectURL(url){revoked.push(url);}};
 win.File=File;
 win.navigator={canShare:()=>sharing,async share(payload){shares.push(payload);if(sharingFails)throw Error('unavailable');}};
 win.MutationObserver=class{constructor(cb){this.cb=cb;observers.push(this);}observe(){}disconnect(){this.disconnected=true;}};
 class Element extends EventTarget{
  constructor(doc,tag){super();this.ownerDocument=doc;this.tagName=tag.toUpperCase();this.children=[];this.style={};this.attributes={};this.parent=null;if(tag==='dialog'&&dialogSupport){this.showModal=()=>this.open=true;this.close=()=>{this.open=false;this.dispatchEvent(new Event('close'));};}}
  append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
  setAttribute(k,v){this.attributes[k]=v;}
  get isConnected(){return this===this.ownerDocument.body||!!this.parent?.isConnected;}
  focus(){this.ownerDocument.activeElement=this;}
  remove(){this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;for(const o of observers)if(!o.disconnected)o.cb([{removedNodes:[this]}]);}
 }
 const doc={defaultView:win,createElement(tag){return new Element(doc,tag);}};
 doc.body=doc.createElement('body');
 const host=doc.createElement('article');doc.body.append(host);
 const database={transaction:()=>({objectStore:()=>({get:()=>{const q={result:record};queueMicrotask(()=>q.onsuccess());return q;}})}),close(){}};
 const prior=globalThis.indexedDB;
 globalThis.indexedDB={open:()=>{const q={result:database};queueMicrotask(()=>q.onsuccess());return q;}};
 const find=(node,fn)=>fn(node)?node:node.children.map(n=>find(n,fn)).find(Boolean);
 const byLabel=(node,label)=>find(node,n=>n.textContent===label);
 const byTag=(node,tag)=>find(node,n=>n.tagName===tag);
 const pagehide=persisted=>{const event=new Event('pagehide');Object.defineProperty(event,'persisted',{value:persisted});win.dispatchEvent(event);};
 return {host,doc,win,created,revoked,observers,shares,byLabel,byTag,pagehide,restore(){globalThis.indexedDB=prior;}};
}

test('saved image has stable aspect ratio, accessible full-size viewing, download and supported native share',async()=>{
 const f=fixture(picture,{sharingFails:true});
 try{
  await mountLocalChatMedia(f.host,{id,type:'image/png'});
  const card=f.host.children[0],image=f.byTag(card,'IMG'),download=f.byLabel(card,'Download image'),view=f.byLabel(card,'View full-size image'),dialog=f.byTag(card,'DIALOG');
  assert.equal(card.attributes['aria-label'],'Edited image');
  assert.equal(image.alt,'Edited photo or video frame');assert.equal(image.style.aspectRatio,'960 / 1200');assert.equal(image.loading,'lazy');
  assert.equal(download.download,picture.name);assert.equal(download.href,f.created[0].url);
  assert.match(download.style.cssText,/min-height:44px/);
  const click=new Event('click',{cancelable:true});view.dispatchEvent(click);
  assert.equal(click.defaultPrevented,true);assert.equal(dialog.open,true);
  assert.equal(f.byTag(dialog,'IMG').src,download.href);
  f.byLabel(dialog,'Close image').dispatchEvent(new Event('click'));
  assert.equal(dialog.open,false);assert.equal(f.doc.activeElement,view);
  const share=f.byLabel(card,'Share image');share.dispatchEvent(new Event('click'));
  await Promise.resolve();
  assert.equal(f.shares.length,1);assert.equal(f.shares[0].files[0].name,picture.name);assert.equal(share.disabled,false);
  assert.ok(f.byLabel(card,'Sharing unavailable. Download the file instead.'));
 }finally{f.pagehide(false);f.restore();}
});

test('native video controls stay available and unsupported share has a download fallback',async()=>{
 const f=fixture(video,{sharing:false});
 try{
  await mountLocalChatMedia(f.host,{id,type:'video/mp4',sessionOnly:true});
  const card=f.host.children[0],preview=f.byTag(card,'VIDEO');
  assert.equal(preview.controls,true);assert.equal(preview.playsInline,true);assert.equal(preview.preload,'metadata');
  assert.equal(f.byLabel(card,'Download video').download,video.name);
  assert.equal(f.byLabel(card,'Share video'),undefined);
  assert.equal(f.byLabel(card,'View full-size image'),undefined);
  assert.ok(f.byLabel(card,video.detail+' · this session only'));
 }finally{f.pagehide(false);f.restore();}
});

test('multiple cards share one observer and revoke only detached or permanently discarded URLs',async()=>{
 const f=fixture(picture,{sharing:false,dialogSupport:false});
 try{
  await mountLocalChatMedia(f.host,{id,type:'image/png'});await mountLocalChatMedia(f.host,{id,type:'image/png'});
  assert.equal(f.observers.length,1);
  const view=f.byLabel(f.host.children[0],'View full-size image');
  assert.equal(view.target,'_blank');assert.equal(view.rel,'noopener');assert.equal(view.href,f.created[0].url);
  f.pagehide(true);assert.deepEqual(f.revoked,[]);
  f.host.children[0].remove();assert.deepEqual(f.revoked,[f.created[0].url]);assert.equal(f.observers[0].disconnected,undefined);
  f.pagehide(false);assert.deepEqual(f.revoked,f.created.map(x=>x.url));assert.equal(f.observers[0].disconnected,true);
 }finally{f.restore();}
});

test('missing local file does not offer phantom media controls',async()=>{
 const f=fixture(null);
 try{
  await mountLocalChatMedia(f.host,{id,type:'image/png'});
  assert.match(f.host.children[0].textContent,/unavailable on this device/);assert.equal(f.created.length,0);
  assert.equal(f.byLabel(f.host,'Download image'),undefined);
 }finally{f.restore();}
});
