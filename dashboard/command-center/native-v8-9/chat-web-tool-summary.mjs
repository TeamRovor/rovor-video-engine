// A model sees only predefined observations from the public home page or
// two public discovery files. Exclude page title/text, arbitrary URLs,
// receipt/actor identifiers, private reports and all user data.
// The discovery validator admits only an HTTP status or null, so a saved
// attempt alone cannot establish externally observed website evidence.
const hasDiscoveryHttpEvidence=files=>files.some(file=>file.http_status!==null);
export function buildPublicWebsitePrompt(kind,value,now,searchDiscoveryEvidence){
 const parts=['ROVOR Digital — publicly observable website evidence, not a deployment or indexing claim.'];
 if(kind==='website'){
  const r=value?.source==='rovor_website_receipts'?value.receipt?.result:null;
  const partial=r?.state==='inspected_prefix';
  if(!r||r.source!=='rovor_public_website_tool'||r.tool!=='website.inspect_home'||!['inspected','inspected_prefix'].includes(r.state)||
     !['https://rovordigital.com/','https://www.rovordigital.com/'].includes(r.final_url)||!Number.isSafeInteger(r.observed_at)||r.observed_at<=0||r.observed_at>now+5000||
     !Number.isInteger(r.http_status)||r.http_status<200||r.http_status>=300)return null;
  const digest=partial?r.sample_sha256:r.sha256,bytes=partial?r.sample_bytes:r.bytes;
  if(!/^[a-f0-9]{64}$/.test(digest||'')||!Number.isSafeInteger(bytes)||bytes<1||bytes>1048576)return null;
  parts.push('Public URL: '+r.final_url,'Observed: '+new Date(r.observed_at).toISOString(),'HTTP '+r.http_status+(partial?' · sampled HTML prefix':' · retrieved HTML'),
   'Observed bytes: '+bytes+' · SHA-256 '+digest);
  for(const [key,label] of [['description_tag','Description metadata'],['viewport_tag','Viewport metadata'],['canonical_tag','Canonical metadata']])if(typeof r[key]==='boolean')parts.push(label+': '+(r[key]?'observed':'not observed'));
  const a=r.static_accessibility;
  if(a&&['declared','missing','empty','ambiguous','unobserved'].includes(a.language)&&['restriction_declared','no_restriction_observed','missing','ambiguous','unobserved'].includes(a.viewport_zoom)){
   parts.push('Static HTML language: '+a.language,'Static viewport zoom: '+a.viewport_zoom);
  }
  parts.push('Do not infer visual accessibility, link validity, SEO rank or whole-page contents from a limited/static observation.');
 }else if(kind==='search-discovery'){
  const report=searchDiscoveryEvidence(value,now);
  if(!report?.receipt||report.receipt.observedAt<=0||!hasDiscoveryHttpEvidence(report.receipt.files))return null;
  parts.push('Observed: '+new Date(report.receipt.observedAt).toISOString());
  for(const x of report.receipt.files){
   parts.push(x.url+' · '+(x.http_status===null?'no HTTP response':'HTTP '+x.http_status)+' · '+x.state);
   if(x.sha256)parts.push('Observed bytes: '+x.bytes+' · SHA-256 '+x.sha256);
   if(x.state==='observed_robots')parts.push('Wildcard agent: '+x.wildcard_agent+' · root disallow observed: '+x.root_disallow_directive+' · site sitemap declaration: '+x.declares_site_sitemap);
   if(x.state==='observed_sitemap')parts.push('Document: '+x.document_type+' · locations: '+x.location_elements+' · homepage listed: '+(x.homepage_listed===null?'not checked':x.homepage_listed));
  }
  parts.push('No indexing submission, crawling, full robots policy evaluation, or child sitemap inspection was performed.');
 }else return null;
 parts.push('Help me prioritize one concrete public website improvement from these exact observations. If evidence is incomplete, state what source or rendered check is needed. Do not claim any edit, external access, or publication occurred.');
 return parts.join('\n');
}
// Direct chat uses these existing private receipts, not a fabricated browser
// assistant answer. Only fixed public facts are rendered; no raw page text.
export function summarizePublicWebTool(kind,value,now,{publicWebsitePrompt,searchDiscoveryEvidence}){
 if(!['website','search-discovery'].includes(kind))return null;
 const expected=kind==='website'?'rovor_website_receipts':'rovor_search_discovery_receipts';
 if(value?.source!==expected||typeof value.in_progress!=='boolean')return null;
 const receipt=value.receipt;
 if(receipt===null)return {text:value.in_progress?'A check is already running. No completed result is available yet. Open Web Studio to follow the saved result.':'No completed website check was returned. Open Web Studio to read saved results.',unavailable:true};
 const r=receipt?.result;
 if(typeof receipt?.id!=='string'||!receipt.id||receipt.id.length>100||!Number.isSafeInteger(receipt.started_at)||!Number.isSafeInteger(receipt.finished_at)||
    receipt.started_at>receipt.finished_at||receipt.finished_at>now+5000||!Number.isSafeInteger(r?.observed_at)||r.observed_at<=0||
    r.observed_at<receipt.started_at||r.observed_at>receipt.finished_at)return null;
 const stamp=new Date(r.observed_at).toLocaleString();
 const lead=value.in_progress?'A newer check is in progress. Last completed observation: '+stamp+'.':value.reused===true?'Reused the saved check from '+stamp+'.':'Checked at '+stamp+'.';
 const pieces=[lead];
 let unavailable=false;
 const status=x=>x===null?'no HTTP response':'HTTP '+x;
 if(kind==='website'){
  const urlOk=['https://rovordigital.com/','https://www.rovordigital.com/'].includes(r.final_url);
  const states={inspected:'HTML retrieved',inspected_prefix:'bounded HTML sample retrieved',redirect_rejected:'redirect not followed outside the allowed company homepage',http_error:'HTTP error',not_html:'response was not HTML',unavailable:'website read unavailable',stopped_before_fetch:'stopped before fetching'};
  if(r.source!=='rovor_public_website_tool'||r.tool!=='website.inspect_home'||!urlOk||(r.requested_url!==undefined&&!['https://rovordigital.com/','https://www.rovordigital.com/'].includes(r.requested_url))||!Object.hasOwn(states,r.state)||
     !(r.http_status===null||Number.isInteger(r.http_status)&&r.http_status>=100&&r.http_status<=599))return null;
  unavailable=r.http_status===null||r.state==='stopped_before_fetch';
  pieces.push('ROVOR homepage: '+status(r.http_status)+' · '+states[r.state]+'.');
  if(['inspected','inspected_prefix'].includes(r.state)){
   if(!publicWebsitePrompt('website',value,now))return null;
   const fields=[['description_tag','Description'],['viewport_tag','Mobile viewport'],['canonical_tag','Canonical link']].filter(([key])=>typeof r[key]==='boolean');
   if(fields.length)pieces.push(fields.map(([key,label])=>label+': '+(r[key]?'present':'not observed')).join(' · ')+'.');
   const a=r.static_accessibility;
   if(a&&['declared','missing','empty','ambiguous','unobserved'].includes(a.language)&&['restriction_declared','no_restriction_observed','missing','ambiguous','unobserved'].includes(a.viewport_zoom)){
    if(a.language==='missing'||a.language==='empty')pieces.push('Accessibility: the page language is not declared.');
    if(a.viewport_zoom==='restriction_declared')pieces.push('Accessibility: review the declared mobile zoom restriction.');
   }
   pieces.push('This is a static homepage observation, not a rendered accessibility audit or full-site crawl.');
  }
 }else{
  const proof=searchDiscoveryEvidence(value,now);if(!proof?.receipt)return null;
  unavailable=!hasDiscoveryHttpEvidence(proof.receipt.files);
  for(const f of proof.receipt.files){
   if(f.kind==='robots'&&f.state==='observed_robots')pieces.push('robots.txt: '+status(f.http_status)+' · wildcard user agent '+(f.wildcard_agent?'found':'not observed')+'; root disallow '+(f.root_disallow_directive?'observed':'not observed')+'; sitemap declaration '+(f.declares_site_sitemap?'found':'not observed')+'.');
   else if(f.kind==='sitemap'&&f.state==='observed_sitemap')pieces.push('sitemap.xml: '+status(f.http_status)+' · '+f.location_elements+' location'+(f.location_elements===1?'':'s')+'; homepage '+(f.homepage_listed===null?'not checked':f.homepage_listed?'listed':'not listed')+'.');
   else pieces.push((f.kind==='robots'?'robots.txt':'sitemap.xml')+': '+status(f.http_status)+' · '+f.state.replaceAll('_',' ')+'.');
  }
  pieces.push(unavailable?'No HTTP observation of either discovery file was confirmed.':'This checks the two public discovery files, not Google indexing or child sitemap contents.');
 }
 if(unavailable)pieces[0]=value.in_progress?'A newer check is in progress. Last recorded attempt: '+stamp+'.':value.reused===true?'Reused the saved attempt from '+stamp+'.':'Attempt recorded at '+stamp+'.';
 return {text:pieces.join('\n\n'),unavailable};
}
