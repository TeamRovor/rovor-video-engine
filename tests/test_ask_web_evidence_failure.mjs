import test from 'node:test';
import assert from 'node:assert/strict';
import {publicWebToolSummary,publicWebsitePrompt} from '../dashboard/command-center/native-v8-9/operator-workspace.mjs';

const now=Date.UTC(2026,11,31,12),digest='a'.repeat(64);
const receipt=result=>({id:'fixture-receipt',started_at:now-100,finished_at:now,result});
const home=(state,http_status,extra={})=>({source:'rovor_website_receipts',in_progress:false,receipt:receipt({
 source:'rovor_public_website_tool',tool:'website.inspect_home',final_url:'https://rovordigital.com/',observed_at:now,state,http_status,...extra
})});
const file=(kind,state,http_status,extra={})=>({kind,url:'https://rovordigital.com/'+(kind==='robots'?'robots.txt':'sitemap.xml'),state,http_status,...extra});
const discovery=(robots,sitemap,extra={})=>({source:'rovor_search_discovery_receipts',in_progress:false,receipt:receipt({
 source:'rovor_public_search_discovery',observed_at:now,files:[robots,sitemap]
}),...extra});
const missing=kind=>file(kind,'unavailable',null);
const robots=file('robots','observed_robots',200,{sha256:digest,bytes:80,wildcard_agent:true,root_disallow_directive:false,declares_site_sitemap:true,sitemap_directives:1});
const sitemap=file('sitemap','observed_sitemap',200,{sha256:digest,bytes:100,document_type:'urlset',location_elements:1,homepage_listed:true});

test('STOP and unreachable homepage receipts are not completed HTTP inspections',()=>{
 for(const state of ['stopped_before_fetch','unavailable']){
  const value=home(state,null),result=publicWebToolSummary('website',value,now);
  assert.equal(result.unavailable,true);assert.match(result.text,/no HTTP response/);
  assert.match(result.text,state==='stopped_before_fetch'?/stopped before fetching/:/website read unavailable/);
  assert.doesNotMatch(result.text,/Checked at/);assert.equal(publicWebsitePrompt('website',value,now),null);
 }
});

test('two discovery files with zero HTTP observations keep the saved facts but never stage a model prompt',()=>{
 for(const extra of [{},{in_progress:true},{reused:true}]){
  const value=discovery(missing('robots'),missing('sitemap'),extra),result=publicWebToolSummary('search-discovery',value,now);
  assert.equal(result.unavailable,true);assert.match(result.text,/robots\.txt: no HTTP response · unavailable/);
  assert.match(result.text,/sitemap\.xml: no HTTP response · unavailable/);
  assert.doesNotMatch(result.text,/Checked at|Last completed observation|Reused the saved check/);
  assert.equal(publicWebsitePrompt('search-discovery',value,now),null);
 }
});

test('partial or failed-but-real HTTP observations remain actionable without claiming indexing',()=>{
 for(const observed of [robots,file('robots','http_error',404)]){
  const value=discovery(observed,missing('sitemap'));
  assert.equal(publicWebToolSummary('search-discovery',value,now).unavailable,false);
  const prompt=publicWebsitePrompt('search-discovery',value,now);assert.match(prompt,new RegExp('HTTP '+observed.http_status));
  assert.match(prompt,/no HTTP response/);assert.match(prompt,/No indexing submission/);
 }
 const value=home('http_error',503);assert.equal(publicWebToolSummary('website',value,now).unavailable,false);
 assert.match(publicWebToolSummary('website',value,now).text,/HTTP 503 · HTTP error/);
 assert.equal(publicWebsitePrompt('website',value,now),null);
});

test('real successful and bounded homepage and full discovery receipts preserve verified facts',()=>{
 for(const [state,extra] of [['inspected',{sha256:digest,bytes:120}],['inspected_prefix',{sample_sha256:digest,sample_bytes:120}]]){
  const value=home(state,200,{...extra,description_tag:true,title:'private-like title never staged'});
  assert.equal(publicWebToolSummary('website',value,now).unavailable,false);
  assert.match(publicWebsitePrompt('website',value,now),/Description metadata: observed/);
  assert.doesNotMatch(publicWebsitePrompt('website',value,now),/private-like title/);
 }
 const value=discovery(robots,sitemap),result=publicWebToolSummary('search-discovery',value,now);
 assert.equal(result.unavailable,false);assert.match(result.text,/1 location; homepage listed/);
 assert.match(publicWebsitePrompt('search-discovery',value,now),/SHA-256/);
});

test('missing and malformed receipts retain fail-closed behavior',()=>{
 const absent={source:'rovor_search_discovery_receipts',in_progress:true,receipt:null};
 assert.equal(publicWebToolSummary('search-discovery',absent,now).unavailable,true);
 assert.equal(publicWebsitePrompt('search-discovery',absent,now),null);
 const invalid=discovery(file('robots','unavailable',700),missing('sitemap'));
 assert.equal(publicWebToolSummary('search-discovery',invalid,now),null);
 assert.equal(publicWebsitePrompt('search-discovery',invalid,now),null);
});
