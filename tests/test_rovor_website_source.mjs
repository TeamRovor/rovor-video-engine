import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {websiteRepairTarget,websiteTargetById,websiteSourceExcerpt,safeWebsiteSourceChange,verifyWebsiteRootDelta,WEBSITE_ROOT_PATH} from '../integrations/hud-cloud/website-source-tools.mjs';
const root=readFileSync(new URL('../'+WEBSITE_ROOT_PATH,import.meta.url),'utf8');
test('exact public root exposes only unique approved text and safe style targets',()=>{
 const ids=['hero_heading','hero_copy','experience_heading','experience_copy','services_heading','services_copy','proof_heading','proof_copy','approach_heading','approach_copy','contact_heading','contact_copy','proof_typography','contact_typography',...['website','branding','social','ads','systems'].flatMap(service=>['service_'+service+'_heading','service_'+service+'_copy'])];
 const pinned=new Set();
 for(const id of ids){
  const target=websiteTargetById(id),source=websiteSourceExcerpt(root,target);
  assert.ok(source,id);assert.ok(source.start_line>0);assert.equal(root.indexOf(source.snippet),root.lastIndexOf(source.snippet));
  assert(!pinned.has(source.snippet),id);pinned.add(source.snippet);
 }
 assert.equal(pinned.size,24);
 assert.equal(websiteRepairTarget('Fix the public website: shorten the hero description').id,'hero_copy');
 for(const input of ['Fix the public website: change form submission','Fix the public website: replace the hero heading with https://example.org','Fix the public website: change employee entrance','Fix the public website: revise hero heading and services heading','Fix the public website: redesign everything'])assert.equal(websiteRepairTarget(input),false,input);
});
test('specialists can update each real service card or section without changing any interaction',()=>{
 for(const [name,id] of [['website','website'],['branding','branding'],['social media','social'],['campaigns','ads'],['digital systems','systems']]){
  for(const [phrase,kind,tag] of [['heading','heading','h3'],['copy','copy','p']]){
   const target=websiteRepairTarget('Fix the public website: improve '+name+' service card '+phrase);
   assert.equal(target.id,'service_'+id+'_'+kind);
   const before=websiteSourceExcerpt(root,target).snippet;
   const row=root.match(new RegExp('<button\\b[^>]*data-service="'+id+'"[^>]*>[\\s\\S]*?<\\/button>'))[0];
   assert(row.includes(before));assert(before.startsWith('<'+tag+'>'));
   const after='<'+tag+'>A clearer '+name+' offering</'+tag+'>';
   const next=root.replace(before,()=>after);
   assert.equal(safeWebsiteSourceChange({before,after},target),true);
   assert.equal(verifyWebsiteRootDelta(root,next),true);
   assert.equal(verifyWebsiteRootDelta(root,next.replace('data-service="'+id+'"','data-service="other"')),false);
   assert.equal(verifyWebsiteRootDelta(root,next.replace(after,after.replace('<'+tag+'>','<'+tag+' onclick="bad()">'))),false);
   assert.equal(websiteSourceExcerpt(root.replace(row,row+row),target),null);
  }
 }
 for(const [phrase,id] of [['experience heading','experience_heading'],['experience intro','experience_copy'],['proof copy','proof_copy'],['approach copy','approach_copy']]){
  const t=websiteRepairTarget('Fix the public website: improve '+phrase);assert.equal(t.id,id);
  assert(websiteSourceExcerpt(root,t));
 }
 for(const request of ['website service card heading and branding service copy','proof heading size and social service copy','experience heading and approach copy','website service card heading and copy']){
  assert.equal(websiteRepairTarget('Fix the public website: improve '+request),false,request);
 }
 const t=websiteTargetById('service_website_heading');
 assert.equal(safeWebsiteSourceChange({before:'<p>Website services</p>',after:'<p>Changed</p>'},t),false);
});
test('employee edit preserves original exact root besides a bounded selected node',()=>{
 const target=websiteTargetById('hero_copy'),before=websiteSourceExcerpt(root,target).snippet;
 const after='<p>Websites, branding, content, and digital marketing for a clearer digital presence.</p>';
 const next=root.replace(before,()=>after);
 assert.equal(safeWebsiteSourceChange({before,after},target),true);
 assert.equal(verifyWebsiteRootDelta(root,next),true);
 for(const malicious of [next+'\n',next.replace('<form','<form onsubmit="bad()"'),next.replace('<script','<script src="https://example.org"'),next.replace(after,after.replace('</p>','<a href="/">Link</a></p>')),next.replace(after,after.replace('<p>','<p onclick="bad()">'))])assert.equal(verifyWebsiteRootDelta(root,malicious),false);
 const css=websiteTargetById('proof_typography'),rule=websiteSourceExcerpt(root,css).snippet;
 assert.equal(verifyWebsiteRootDelta(root,root.replace(rule,rule.replace('46px','44px'))),true);
 assert.equal(verifyWebsiteRootDelta(root,root.replace(rule,rule.replace('46px','0px'))),false);
 assert.equal(verifyWebsiteRootDelta(root,root.replace(rule,rule.replace('46px','44px').replace('76px','78px').replace('font-size','display'))),false);
});
