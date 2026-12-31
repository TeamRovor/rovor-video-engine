import test from 'node:test';
import assert from 'node:assert/strict';
import {mountMotionGallery,bindMotionPreview} from '../dashboard/command-center/native-v8-9/project-terminal-files.mjs';

const key='a'.repeat(32),digest='b'.repeat(64);
const terminal='/api/hud/tools/terminal-preview/'+key+'/'+digest;
const media='/api/hud/tools/media-preview/'+key+'/'+digest;
const portrait='Portrait Blender product motion clip';
function fixture({modalFail=false}={}){
 const assigned=[];
 const win={setTimeout,clearTimeout,location:{assign:url=>assigned.push(url)}};
 class Element extends EventTarget {
  constructor(doc,tag){
   super();this.ownerDocument=doc;this.tagName=tag.toUpperCase();this.children=[];this.attributes={};this.dataset={};this.parent=null;this.className='';this.textContent='';
   this.classList={add:c=>{this.className=[...new Set((this.className+' '+c).trim().split(/\s+/))].join(' ');}};
   if(tag==='dialog'){this.showModal=()=>{if(modalFail)throw Error('unavailable');this.open=true;};this.close=()=>{this.open=false;this.dispatchEvent(new Event('close'));};}
   if(tag==='video'){this.play=async()=>{this.played=true;};this.pause=()=>{this.paused=true;};this.load=()=>{this.released=true;};}
  }
  get href(){return this.attributes.href;}set href(v){this.attributes.href=v;}
  get src(){return this.attributes.src;}set src(v){this.attributes.src=v;}
  get isConnected(){return this===this.ownerDocument.body||!!this.parent?.isConnected;}
  get childElementCount(){return this.children.length;}
  setAttribute(k,v){this.attributes[k]=v;}getAttribute(k){return this.attributes[k]??null;}removeAttribute(k){delete this.attributes[k];}
  append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
  replaceChildren(...nodes){for(const n of this.children)n.parent=null;this.children=[];this.append(...nodes);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null;}
  focus(){this.ownerDocument.activeElement=this;}
 }
 const doc={defaultView:win,createElement(tag){return new Element(doc,tag);},querySelector(q){if(q==='dialog.rw-motion-dialog')return all(doc.body,n=>n.tagName==='DIALOG'&&n.className==='rw-motion-dialog')[0]||null;}};
 doc.body=doc.createElement('body');
 function all(node,predicate){return [...(predicate(node)?[node]:[]),...node.children.flatMap(n=>all(n,predicate))];}
 function click(node){const e=new Event('click',{cancelable:true});Object.defineProperty(e,'button',{value:0});node.dispatchEvent(e);return e;}
 return {doc,assigned,all,click};
}
const files=[
 {terminal:true,title:portrait,previewHref:terminal,at:10},
 {media:true,title:'Original product animation with soundtrack',previewHref:media,at:20},
 {terminal:true,title:portrait,previewHref:'https://external.invalid'+terminal,at:30},
 {terminal:true,title:'Unknown file',previewHref:terminal,at:40}];
test('gallery exposes exact saved MP4 downloads and visible play/poster entrypoints, never foreign or unknown files',async()=>{
 const f=fixture(),gallery=mountMotionGallery(f.doc,{load:async()=>({files})});f.doc.body.append(gallery.root);await gallery.refresh();
 const downloads=f.all(gallery.root,n=>n.className.includes('rv-download'));
 assert.equal(downloads.length,2);assert.deepEqual(downloads.map(n=>[n.href,n.download]),[[media,'rovor-product-motion-with-sound.mp4'],[terminal,'rovor-product-motion-portrait.mp4']]);
 assert.match(downloads[1].getAttribute('aria-label'),/Portrait.*MP4/);
 const covers=f.all(gallery.root,n=>n.className.includes('rv-visual'));
 assert.equal(covers.length,2);assert.equal(covers[1].getAttribute('aria-label'),'Play '+portrait);
 const styles=f.all(gallery.root,n=>n.tagName==='STYLE').map(n=>n.textContent).join('');
 assert.match(styles,/\.rv-library-compact \.rv-video-actions \.rw-video-play\{display:inline-flex\}/);
 assert.doesNotMatch(styles,/\.rv-library-compact \.rv-caption \.rw-button\{display:none\}/);
});
test('portrait player uses exact video, adapts to metadata, keeps native controls and cleans up on close',()=>{
 const f=fixture(),link=f.doc.createElement('a');link.href=terminal;f.doc.body.append(link);bindMotionPreview(link,portrait);
 assert.equal(f.click(link).defaultPrevented,true);
 const dialog=f.doc.querySelector('dialog.rw-motion-dialog'),video=f.all(dialog,n=>n.tagName==='VIDEO')[0],close=f.all(dialog,n=>n.tagName==='BUTTON')[0],save=f.all(dialog,n=>n.tagName==='A')[0];
 assert.equal(dialog.open,true);assert.equal(f.doc.activeElement,close);
 assert.equal(video.dataset.orientation,'portrait');assert.equal(video.controls,true);assert.equal(video.playsInline,true);assert.equal(video.src,terminal);assert.equal(save.href,terminal);assert.equal(save.download,'rovor-product-motion-portrait.mp4');
 video.videoWidth=1920;video.videoHeight=1080;video.dispatchEvent(new Event('loadedmetadata'));assert.equal(video.dataset.orientation,'landscape');
 dialog.close();assert.equal(video.paused,true);assert.equal(video.released,true);assert.equal(video.getAttribute('src'),null);assert.equal(f.doc.activeElement,link);assert.equal(f.doc.querySelector('dialog.rw-motion-dialog'),null);
});
test('failed in-app playback control releases media and opens only the exact saved URL',()=>{
 const f=fixture({modalFail:true}),link=f.doc.createElement('a');link.href=terminal;f.doc.body.append(link);bindMotionPreview(link,portrait);
 assert.equal(f.click(link).defaultPrevented,true);assert.deepEqual(f.assigned,[terminal]);assert.equal(f.doc.querySelector('dialog.rw-motion-dialog'),null);
});
test('unknown titles and malformed URLs never create a motion player',()=>{
 const f=fixture();for(const [title,href]of [[portrait,'https://external.invalid'+terminal],['Unknown file',terminal],[portrait,terminal+'?other=1']]){
  const link=f.doc.createElement('a');link.href=href;f.doc.body.append(link);bindMotionPreview(link,title);assert.equal(f.click(link).defaultPrevented,false);
 }
 assert.equal(f.doc.querySelector('dialog.rw-motion-dialog'),null);assert.deepEqual(f.assigned,[]);
});

test('actual saved ROVOR commercial identifies itself in the gallery and playback label',async()=>{
 const f=fixture(),title='ROVOR Digital connected presence commercial';
 const gallery=mountMotionGallery(f.doc,{load:async()=>({files:[{media:true,title,previewHref:media,at:30}]})});f.doc.body.append(gallery.root);await gallery.refresh();
 const names=f.all(gallery.root,n=>n.tagName==='STRONG');
 assert.equal(names.length,1);assert.equal(names[0].textContent,'ROVOR Digital commercial');
 const play=f.all(gallery.root,n=>n.className.includes('rw-video-play')&&n.className.includes('rw-primary'))[0];
 assert.match(play.getAttribute('aria-label'),/^Play ROVOR Digital commercial · /);
 assert.equal(play.href,media);
 const download=f.all(gallery.root,n=>n.className.includes('rv-download'))[0];
 assert.equal(download.download,'rovor-digital-commercial.mp4');assert.equal(download.href,media);
 assert.equal(f.click(play).defaultPrevented,true);
 const dialog=f.doc.querySelector('dialog.rw-motion-dialog');
 assert.equal(f.all(dialog,n=>n.tagName==='H2')[0].textContent,'ROVOR Digital commercial');
 dialog.close();
});
