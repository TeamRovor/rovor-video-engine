import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {websiteRepairTarget,websiteTargetById,websiteSourceExcerpt,safeWebsiteSourceChange,verifyWebsiteRootDelta,WEBSITE_ROOT_PATH} from '../integrations/hud-cloud/website-source-tools.mjs';
const root=readFileSync(new URL('../'+WEBSITE_ROOT_PATH,import.meta.url),'utf8');
test('exact public root exposes only unique approved text and safe style targets',()=>{
 for(const id of ['hero_heading','hero_copy','services_heading','services_copy','proof_heading','approach_heading','contact_heading','contact_copy','proof_typography','contact_typography']){
  const target=websiteTargetById(id),source=websiteSourceExcerpt(root,target);
  assert.ok(source,id);assert.ok(source.start_line>0);assert.equal(root.indexOf(source.snippet),root.lastIndexOf(source.snippet));
 }
 assert.equal(websiteRepairTarget('Fix the public website: shorten the hero description').id,'hero_copy');
 for(const input of ['Fix the public website: change form submission','Fix the public website: replace the hero heading with https://example.org','Fix the public website: change employee entrance','Fix the public website: revise hero heading and services heading','Fix the public website: redesign everything'])assert.equal(websiteRepairTarget(input),false,input);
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
