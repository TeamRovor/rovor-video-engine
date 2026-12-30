import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {campaignOpportunities,campaignItem,campaignAdmissionSql} from '../integrations/hud-cloud/service-campaign-opportunities.mjs';
import {campaignKind,renderCampaignResource} from '../integrations/hud-cloud/service-campaign-renderer.mjs';
import {prepareNativePythonRequest,nativePythonTextReceipt,nativePythonReceiptRouteAllowed,parseNativePythonPrompt} from '../integrations/hud-cloud/native-python-tools.mjs';
import {serviceHtmlQualityRule} from '../integrations/hud-cloud/supervisor-quality.mjs';
const route={provider:'groq',route:'groq/openai/gpt-oss-20b',actual_model:'openai/gpt-oss-20b'};
const raw=JSON.stringify(['Build an identity shoppers recognize',[
 'Connect the visual identity to the decisions customers make at the storefront.',
 'Confirm the products and the customer journey before selecting visual elements.',
 'Make information legible and consistent wherever customers encounter the shop.',
 'Agree which pieces of identity guidance are needed before beginning the work.'
 ],'Discuss the existing identity and identify the assets that need the most attention.']);
test('72 private service-resource opportunities use unique exact scope, identity and trusted output',()=>{
 const items=campaignOpportunities();
 assert.equal(items.length,72);
 for(const field of ['id','task','title','prompt'])assert.equal(new Set(items.map(x=>x[field])).size,72);
 const db=new DatabaseSync(':memory:');
 const check=db.prepare('WITH j(task_id,id,title,prompt) AS (VALUES(?,?,?,?)) SELECT 1 FROM j WHERE '+campaignAdmissionSql);
 for(const item of items){
  assert.deepEqual(campaignItem(item.task),item);
  const ok=x=>!!check.get(x.task,x.id,x.title,x.prompt);
  assert.ok(ok(item));
  for(const field of ['task','id','title','prompt'])assert.equal(ok({...item,[field]:item[field]+'x'}),false);
  const brief=parseNativePythonPrompt(item.prompt).brief;
  const kind=campaignKind(brief);
  const prepared=prepareNativePythonRequest(item,route);
  assert.equal(prepared.mode.service_content,kind);
  const html=renderCampaignResource(raw,kind);
  assert.match(html,/<\/html>$/);
  const [headline,sections,next_action]=JSON.parse(raw);
  const object=JSON.stringify({headline,sections,next_action});
  assert.equal(renderCampaignResource(object,kind),html);
  assert.equal(renderCampaignResource(JSON.stringify([headline,...sections,next_action]),kind),html);
  assert.equal(renderCampaignResource(JSON.stringify({headline:' '+headline+' ',sections:sections.map((paragraph,i)=>({heading:'Section '+i,paragraph})),next_action}),kind),html);
  const longer=JSON.stringify({headline,sections:sections.map(p=>p+' '+p+' '+p+' '+p),next_action});
  assert.match(renderCampaignResource(longer,kind),/<\/html>$/);
  assert.equal(renderCampaignResource(JSON.stringify({headline,sections,next_action,extra:'unexpected'}),kind),null);
  assert.equal(serviceHtmlQualityRule(item.task,brief,html),null);
  assert.equal(serviceHtmlQualityRule(item.task,brief,html.replace('Agree which pieces','We include two rounds of revisions. Agree which pieces')),'template_structure');
  assert.equal(renderCampaignResource(raw.replace('Connect the','<script>Connect the'),kind),null);
  const receipt=nativePythonTextReceipt({choices:[{finish_reason:'stop',message:{role:'assistant',content:raw}}]},'html','request-123',kind);
  assert.ok(receipt);
  assert.ok(nativePythonReceiptRouteAllowed(item.prompt,receipt,route.provider,route.route,route.actual_model,'request-123'));
 }
 assert.equal(campaignItem('service-catalog-campaign-arbitrary__retail__landing-v1'),null);
 db.close();
});
