import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../website/public/index.html',import.meta.url),'utf8');
const scripts=[...html.matchAll(/<script(?: [^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const code=scripts.find(s=>s.includes('function enter()'));
function visit(hash=''){
 const events=new Map(),requests=[],focus=[],scroll=[],frames=[];
 const el=id=>({id,inert:id==='site',dataset:{src:'/assets/concept-raster.webp'},
  addEventListener:(type,listener)=>events.set(id+':'+type,listener),
  setAttribute(k,v){this[k]=v;if(k==='href')requests.push(v);},
  hasAttribute(k){return Object.hasOwn(this,k);},removeAttribute(k){delete this[k];},
  focus:()=>focus.push(id),scrollIntoView:()=>scroll.push(id)});
 const nodes=Object.fromEntries(['enter','start-project','site','hub','concept-raster-image','contact','home','brand'].map(id=>[id,el(id)]));
 const history={replaceState:(_a,_b,url)=>history.url=url};
 const target={location:{hash,pathname:'/',search:'?ref=direct'},history,
  $:s=>s==='.nav .brand'?nodes.brand:nodes[s.slice(1)],$$:()=>[],
  requestAnimationFrame:f=>frames.push(f),document:{body:{classList:{add(){},remove(){}}},getElementById:id=>nodes[id]}};
 const start=code.indexOf('const hashAliases='),end=code.indexOf('\n',code.indexOf("$$('.return-hub')"));
 assert.ok(start>=0&&end>start);vm.runInNewContext(code.slice(start,end),target);
 return {requests,focus,scroll,nodes,events,history,paint:()=>frames.splice(0).forEach(f=>f())};
}
test('landing has no eager concept download, preserves branding, employee path and the inquiry form',()=>{
 for(const script of scripts)new vm.Script(script);
 assert.doesNotMatch(html,/\shref="\/assets\/concept-raster\.webp"/);
 assert.match(html,/<link rel="canonical" href="https:\/\/www\.rovordigital\.com\/">/);
 assert.match(html,/property="og:image" content="https:\/\/www\.rovordigital\.com\/favicon\.png"/);
 assert.match(html,/rel="apple-touch-icon"[^>]+apple-touch-icon\.png/);
 assert.match(html,/class="hub-shortcuts"[^>]*>.*href="\/employees\/"/);
 assert.match(html,/name="project-inquiry" method="POST" data-netlify="true" netlify-honeypot="bot-field"/);
 const v=visit();assert.equal(v.requests.length,0);
 for(const event of ['focus','pointerdown','click'])v.events.get('enter:'+event)({});
 v.paint();assert.deepEqual(v.requests,['/assets/concept-raster.webp']);assert.deepEqual(v.scroll,['home']);assert.equal(v.nodes.site.inert,false);
});
test('direct inquiry, shared contact links and modified clicks',()=>{
 const v=visit(),activate=v.events.get('start-project:click');
 activate({button:0,metaKey:true,preventDefault:()=>assert.fail()});assert.equal(v.requests.length,0);
 let prevented=false;activate({button:0,preventDefault:()=>{prevented=true;}});v.paint();
 assert.ok(prevented);assert.equal(v.history.url,'/?ref=direct#contact');
 for(const h of [v,visit('#start'),visit('#contact')]){
  h.paint();assert.deepEqual(h.scroll,['contact']);assert.deepEqual(h.focus,['contact']);assert.equal(h.nodes.site.inert,false);
 }
});
