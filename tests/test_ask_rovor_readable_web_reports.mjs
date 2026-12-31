import test from 'node:test';
import assert from 'node:assert/strict';
import {readableToolReport,paintReadableToolReport,mountToolReportLibrary} from '../dashboard/command-center/native-v8-9/studio-web-links.mjs';
const now=Date.now(),sha256='a'.repeat(64),id='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
const homepage={source:'rovor_public_website_tool',tool:'website.inspect_home',observed_at:now,state:'inspected_prefix',http_status:200,title:'<script>Literal page title</script>',description_tag:true,viewport_tag:true,canonical_tag:false,sample_bytes:524288,static_accessibility:{language:'missing',viewport_zoom:'restriction_declared'}};
const original=JSON.stringify(homepage);
const f={kind:'website',tool:'website.inspect_home',path:null,id,actor:'owner',finished_at:now,bytes:new TextEncoder().encode(original).length,sha256,href:'/api/hud/tools/report/website/'+id+'/'+sha256};
const packet={source:'private_d1_tool_reports',items:[f],next:null,more:false,unreadable:0};

function mock(){
 const doc={};
 const node=(tag,cls='',text='')=>({
  tag,cls,_text:String(text),children:[],style:{},dataset:{},attrs:{},hidden:false,open:false,isConnected:true,disabled:false,
  set textContent(x){this._text=String(x);this.children=[];},get textContent(){return this._text+this.children.map(x=>x.textContent).join('');},
  append(...xs){this.children.push(...xs);},replaceChildren(...xs){this._text='';this.children=xs;},setAttribute(k,v){this.attrs[k]=v;},
  focus(){this.focused=true;},scrollIntoView(){},find(fn){if(fn(this))return this;for(const x of this.children){const n=x.find(fn);if(n)return n;}return null;},
 });
 const make=(d,tag,cls='',text='')=>node(tag,cls,text);
 const button=(d,label,onClick)=>Object.assign(node('button','',label),{onClick});
 const group=(d,kicker,title)=>{const el=node('section','');el.append(node('p','',kicker),node('h3','',title));return el;};
 const linked=(d,label,href)=>Object.assign(node('a','',label),{href});
 return {doc,node,make,button,group,linked,icon:()=>node('svg'),time:()=> 'Today',win:{setTimeout:()=>1,clearTimeout(){}},isActive:()=>true,isDestroyed:()=>false,openWebsite(){}};
}
const flush=()=>new Promise(r=>setImmediate(r));
test('homepage summary presents exact observed metadata and limits, not raw keys or false ranking claims',()=>{
 const model=readableToolReport(f,homepage);
 assert.equal(model.sections[0].status,'Partial HTML inspected');
 assert.equal(model.sections[0].tone,'limited');
 assert.deepEqual(model.sections[0].facts.filter(x=>['Mobile viewport','Canonical link','HTML language','Mobile zoom'].includes(x[0])),[['Mobile viewport','Present'],['Canonical link','Not found'],['HTML language','Missing'],['Mobile zoom','Restriction declared']]);
 assert.match(model.limitation,/bounded HTML sample/);
 const h=mock(),host=h.node('div');paintReadableToolReport(h.doc,h.make,host,model);
 assert.match(host.textContent,/Literal page title/);assert.equal(host.find(x=>x.tag==='script'),null);
 assert.doesNotMatch(host.textContent,/rovor_public_website_tool|viewport_tag|sample_sha256/);
});
test('failed and redirect link checks stay scoped; unknown or mismatched evidence is not marked successful',()=>{
 const link={...f,tool:'website.check_link',path:'/about'},result={source:homepage.source,tool:link.tool,path:'/about',state:'redirect_observed',http_status:301,observed_at:now};
 const model=readableToolReport(link,result);
 assert.match(model.sections[0].status,/not followed/);assert.match(model.limitation,/not a visual page inspection/);
 assert.equal(readableToolReport(link,{...result,path:'/other'}).sections.length,0);
 assert.equal(readableToolReport(f,{...homepage,http_status:503}).sections[0].tone,'limited');
 assert.equal(readableToolReport(f,{...homepage,state:'__proto__'}).sections.length,0);
 assert.equal(readableToolReport(f,{...homepage,observed_at:now+1}).sections.length,0);
});
test('search discovery shows both actual files and does not claim indexing',()=>{
 const search={...f,kind:'search-discovery',tool:'search.discovery'};
 const result={source:'rovor_public_search_discovery',observed_at:now,files:[{kind:'robots',state:'observed_robots',http_status:200,wildcard_agent:true,root_disallow_directive:false,declares_site_sitemap:true},{kind:'sitemap',state:'observed_sitemap',http_status:200,document_type:'urlset',location_elements:0,homepage_listed:false}]};
 const model=readableToolReport(search,result);
 assert.equal(model.sections.length,2);assert.deepEqual(model.sections[1].facts,[['Response','HTTP 200'],['Listed locations','0'],['Homepage','Not listed'],['Document','URL list']]);
 assert.match(model.limitation,/not a Google indexing check/);
 assert.equal(readableToolReport(search,{...result,files:[result.files[0],result.files[0]]}).sections.length,0);
});
test('report library reads only on tap, opens human summary with optional exact raw original and preserves download',async()=>{
 const h=mock(),calls=[];const lib=mountToolReportLibrary({...h,readToolReports:async()=>packet,readToolReport:async(...args)=>{calls.push(args);return original;}});
 await lib.load();assert.equal(calls.length,0);
 const raw=lib.root.find(x=>x.cls==='rw-report-original'),view=lib.root.find(x=>x.dataset.toolReportPreview==='true'),summary=lib.root.find(x=>x.cls==='rw-report-summary');
 assert.equal(raw.hidden,true);assert.equal(view.disabled,false);
 view.onClick();await flush();
 assert.equal(calls.length,1);assert.equal(calls[0][0],f.href);assert.equal(calls[0][1],f.sha256);
 assert.equal(raw.open,false);assert.equal(raw.hidden,false);assert.equal(raw.find(x=>x.tag==='pre').textContent,original);
 assert.match(summary.textContent,/Partial HTML inspected/);assert.doesNotMatch(summary.textContent,/rovor_public_website_tool/);
 assert.equal(lib.root.find(x=>x.dataset.toolReport==='true').href,f.href);
 raw.open=true;lib.root.find(x=>x.tag==='button'&&x.textContent==='Close report preview').onClick();
 assert.equal(raw.hidden,true);assert.equal(raw.open,false);assert.equal(raw.find(x=>x.tag==='pre').textContent,'');assert.equal(summary.textContent,'');assert.equal(view.focused,true);
});
test('failed read is recoverable without new scan, and closing pending read clears stale content',async()=>{
 const h=mock();let attempts=0,pending;const lib=mountToolReportLibrary({...h,readToolReports:async()=>packet,readToolReport:async()=>{attempts++;if(attempts===1)return original+'changed';if(attempts===2)return original;return new Promise(r=>{pending=r;});}});
 await lib.load();const view=lib.root.find(x=>x.dataset.toolReportPreview==='true'),retry=lib.root.find(x=>x.tag==='button'&&x.textContent==='Retry saved preview'),summary=lib.root.find(x=>x.cls==='rw-report-summary');
 view.onClick();await flush();assert.equal(retry.hidden,false);assert.equal(summary.textContent,'');
 retry.onClick();await flush();assert.equal(retry.hidden,true);assert.match(summary.textContent,/Homepage/);
 view.onClick();await flush();lib.clear();pending(original);await flush();assert.equal(summary.textContent,'');assert.equal(lib.root.find(x=>x.cls==='rw-report-original').hidden,true);
});
