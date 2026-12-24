// Existing authenticated workspace data only. No model route selection,
// provider credentials, new authority or arbitrary destinations. Isolated
// from the large chat shell to keep its reviewed-source size bound intact.
import * as quotaAtlas from './mission-atlas.mjs';
import {validArtworkProvenance,artworkStatus} from './operator-workspace.mjs';
const groundedTime=(v,now)=>Number.isSafeInteger(v)&&v>0&&v<=now+60000;
const groundedRecent=(v,now,age)=>groundedTime(v,now)&&now-v<=age;
export function groundedGithub(data,now=Date.now()){
    const snap=data?.snapshot,sha=/^[a-f0-9]{40}$/,ids=v=>Array.isArray(v)&&v.length<=8&&v.every(n=>Number.isSafeInteger(n)&&n>0)&&new Set(v).size===v.length;
    if(data?.source!=='rovor_private_repo_catchup'||data.private_reader_required!==true||data.mac_required!==false||data.model_called!==false||data.repository_written!==false||
       !['ready','read_unavailable'].includes(data.state)||!groundedTime(data.observed_at,now)||!groundedTime(data.checked_at,now)||data.checked_at<data.observed_at||
       !sha.test(snap?.head_sha||'')||!Array.isArray(snap.recent_commit_shas)||snap.recent_commit_shas.length<1||snap.recent_commit_shas.length>4||
       snap.recent_commit_shas[0]!==snap.head_sha||!snap.recent_commit_shas.every(v=>sha.test(v))||new Set(snap.recent_commit_shas).size!==snap.recent_commit_shas.length||
       snap.scanned_commit_count!==snap.recent_commit_shas.length||!Array.isArray(snap.changed_paths)||snap.changed_paths.length>24||
       !snap.changed_paths.every(p=>typeof p==='string'&&p.length>0&&p.length<=200&&!/[\u0000-\u001f\u007f]/.test(p))||typeof snap.changed_paths_truncated!=='boolean'||
       !ids(snap.failed_run_ids)||!ids(snap.recent_success_run_ids)||!ids(snap.open_issue_numbers)||!ids(snap.open_pr_numbers))
      throw Error('github_snapshot_unavailable');
    const fresh=data.state==='ready'&&groundedRecent(data.observed_at,now,7200000)&&data.snapshot_freshness==='fresh';
    const lines=[fresh?'Latest saved GitHub main-branch checkpoint.':'Last successful GitHub checkpoint (current repository state is not verified).',
      'Main: '+snap.head_sha.slice(0,12)+' · '+snap.scanned_commit_count+' recent commits inspected.',
      'Recent changed files:'+(!snap.changed_paths.length?' none returned.':'')];
    for(const path of snap.changed_paths.slice(0,7))lines.push('• '+path);
    if(snap.changed_paths_truncated||snap.changed_paths.length>7)lines.push('Additional paths are not shown; open the commit for the full diff.');
    lines.push('Recent sampled GitHub runs: '+snap.recent_success_run_ids.length+' successful and '+snap.failed_run_ids.length+' failed. Failed runs may have been superseded; this is not an unresolved-failure count.',
      'Open issues: '+snap.open_issue_numbers.length+' sampled; open pull requests: '+snap.open_pr_numbers.length+' sampled.',
      'Last successful read: '+new Date(data.observed_at).toLocaleString()+'. GitHub commits do not by themselves prove a live HUD deployment.');
    return {text:lines.join('\n'),unavailable:!fresh,links:snap.recent_commit_shas.map((id,i)=>({label:(i===0?'Open main commit ':'Open commit ')+id.slice(0,12),href:'https://github.com/TeamRovor/rovor-video-engine/commit/'+id}))};
  }
export function groundedCapacity(usage,direct,intent,now=Date.now(),atlas=quotaAtlas,admission=null){
    // Reuse the exact same source, consistency, age, reset and estimate
    // exclusion validators as the Connection Center. No separate quota math.
    const model=atlas.deriveHostedAtlas(usage,now),limits=atlas.measuredHostedLimits(model,now);
    const open=atlas.directOpenRouterAllowance(direct,now),lastOpen=atlas.lastReportedOpenRouterAllowance(direct,now),lastHosted=atlas.lastReportedHostedLimits(model,now);
    const providers=Array.isArray(intent.providers)&&intent.providers.length?intent.providers:atlas.PROVIDERS.map(p=>p.id);
    const known=[],unknown=[],activity=[],historical=[],chatActivity=[],employeeActivity=[];
    const chat=atlas.recordedChatUsage(admission?.chat_recorded_usage,now),employee=atlas.hostedAdmissionEvidence(admission,now);
    const number=n=>n.toLocaleString('en-US',{maximumFractionDigits:2});
    for(const id of providers){
      const name=atlas.PROVIDERS.find(p=>p.id===id)?.label||(id==='bazaarlink'?'BazaarLink':null);
      if(!name)continue;
      const readings=limits.filter(q=>q.provider===id);
      if(id==='openrouter'&&open&&!readings.some(q=>q.label==='Requests / day'))readings.push({...open,provider:id,name,label:'Free requests / day (direct account)',currency:null,direct:true});
      if(!readings.length)unknown.push(name);
      const old=lastHosted.filter(q=>q.provider===id);
      if(id==='openrouter'&&lastOpen&&!readings.some(q=>q.label==='Requests / day'))old.push({...lastOpen,label:'Free requests / day (direct account)',currency:null});
      for(const q of old)historical.push('• '+name+' · '+q.label+': '+number(q.left)+' / '+number(q.total)+(q.currency?' '+q.currency:'')+' reported left at '+new Date(q.observedAt).toLocaleString()+'. Current remaining allowance is unknown.');

      for(const q of readings)known.push('• '+name+' · '+q.label+': '+number(q.left)+' / '+number(q.total)+(q.currency?' '+q.currency:'')+' left; '+number(q.used)+' used. '+(q.reset===null?'Reset not reported.':'Reset '+new Date(q.reset).toLocaleString()+'.')+' Read '+new Date(q.observedAt).toLocaleString()+'.'+(q.direct?' Separate direct account, not verified hosted access.':q.currency?' Account budget, not free inference entitlement.':''));
      const provider=id==='cloudflare'?'cloudflare-ai':id;
      const work=employee?.rows.find(r=>r.provider===provider);
      if(work?.outputCount>0)employeeActivity.push('• '+name+': '+number(work.outputCount)+' verified outputs'+(work.receiptInput!==undefined?', '+number(work.receiptInput)+' input / '+number(work.receiptOutput)+' output tokens':'')+' at $0.');
      const recorded=chat?.get(provider);
      if(recorded)chatActivity.push('• '+name+': '+number(recorded.replies)+' replies, '+number(recorded.input_tokens)+' input / '+number(recorded.output_tokens)+' output tokens at $0, since '+new Date(recorded.first_at).toLocaleString()+'.');
      const row=model.rows.find(r=>r.id===id);
      if(row&&Number.isSafeInteger(row.attempts)&&Number.isSafeInteger(row.tokens))activity.push('• '+name+': '+number(row.attempts)+' logged calls, '+number(row.tokens)+' logged tokens.');
    }
    const lines=known.length?['Verified account capacity (not a model eligibility guarantee):',...known]:['No current exact remaining account allowance is verified for this request.'];
    if(unknown.length)lines.push('Remaining allowance unknown: '+unknown.join(', ')+'. Unknown is not zero.');
    if(historical.length)lines.push('Last reported account readings (historical, not current capacity):',...historical);
    if(activity.length){
      lines.push('Saved OmniRoute activity (retained connection history, not remaining quota; '+new Date(model.observedAt).toLocaleString()+'):',...activity);
    }
    if(employeeActivity.length)lines.push('Verified employee output receipts (30 days, separate from OmniRoute logs):',...employeeActivity);
    if(chatActivity.length)lines.push('Recorded Ask AI replies (separate from OmniRoute log history; older replies were not backfilled):',...chatActivity);
    lines.push('Limits have different units and cannot be added into one free-credit total. Cloudflare neuron estimates are not exact account allowance.');
    return {text:lines.join('\n'),unavailable:known.length===0,links:[{label:'Provider usage and limits',href:'/usage?view=cloud'}]};
  }
export async function runUsageRefresh(intent,fetcher=fetch,clock=Date.now,loadAtlas=()=>Promise.resolve(quotaAtlas)){
    const links=[{label:'Provider usage and limits',href:'/usage?view=cloud'}];
    const unconfirmed=()=>({text:'A fresh hosted usage reading could not be independently confirmed. Saved readings remain available. No inference was requested, and I did not retry the refresh.',unavailable:true,links});
    try{
      // Exact existing normal-key browser endpoint. No model, raw key,
      // alternate provider or configuration change, and never auto-retry.
      const response=await fetcher('/api/hud/owner/omniroute-usage',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'},signal:AbortSignal.timeout(65000)});
      if(!response.ok)return unconfirmed();
      const receipt=await response.json(),at=clock();
      if(receipt?.source!=='hosted_omniroute_owner_refresh'||!['refreshed','reused'].includes(receipt.state)||receipt.model_call_started!==false||
         !Number.isSafeInteger(receipt.observed_at)||receipt.observed_at<=0||Math.abs(at-receipt.observed_at)>120000)return unconfirmed();
      const get=async path=>{
        const r=await fetcher(path,{method:'GET',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000)});
        if(!r.ok)throw Error('usage_read_unconfirmed');return r.json();
      };
      const [usage,direct,atlas,admission]=await Promise.all([get('/api/hud/omniroute/hosted-usage?view=summary'),get('/api/hud/provider-catalogs').catch(()=>null),loadAtlas(),get('/api/hud/omniroute/route-admission').catch(()=>null)]);
      const now=clock(),model=atlas.deriveHostedAtlas(usage,now);
      if(usage?.source!=='hosted_omniroute_saved_usage'||!Number.isSafeInteger(usage.observed_at)||usage.observed_at<receipt.observed_at||
         usage.observed_at>now+60000||model.observedAt!==usage.observed_at)return unconfirmed();
      const result=groundedCapacity(usage,direct,intent,now,atlas,admission);
      return {...result,text:(receipt.state==='reused'&&usage.observed_at===receipt.observed_at?'Recent hosted reading reused':'Hosted provider readings updated')+' · '+new Date(usage.observed_at).toLocaleString()+'. No inference.\n\n'+result.text,refreshConfirmed:true};
    }catch{return unconfirmed();}
  }

// The actual private artwork index, not a prompt or a fabricated generation.
// Present saved originals and independent review evidence without inference.
const ART_RECIPE={ 'launch-visual':'Launch visual','website-hero':'Website hero','social-poster':'Social poster','production-card':'Production card','motion-reference':'Motion reference','editorial-brand':'Editorial brand','service-card':'Service card','identity-study':'Identity study'};
const artHash=/^[a-f0-9]{64}$/,artId=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const artCount=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000;
export function groundedArtwork(data,intent={},now=Date.now()){
 if(data?.source!=='private_d1_brand_artwork'||!groundedRecent(data.observed_at,now,300000)||
    !Array.isArray(data.items)||data.items.length>24||!artCount(data.artwork_count)||data.artwork_count<data.items.length||
    !artCount(data.shortlisted_count)||data.shortlisted_count>data.artwork_count||!artCount(data.review_attempt_count)||
    !artCount(data.reserved_neuron_estimate_today)||!artCount(data.local_reservation_cap)||data.local_reservation_cap===0||
    data.reserved_neuron_estimate_today>data.local_reservation_cap||data.provider_usage_verified!==false)
  throw Error('artwork_snapshot_unavailable');
 const saved=[];
 for(const row of data.items){
  if(row?.state!=='saved')continue;
  const proof={...row,mime:row.image_mime,feedback_category:row.feedback_category??undefined};
  if(!artId.test(row.id||'')||!artHash.test(row.image_sha256||'')||
     row.href!=='/api/hud/tools/concept-image/'+row.id+'/'+row.image_sha256||
     !Number.isSafeInteger(row.size)||row.size<32||row.size>512000||
     !Number.isSafeInteger(row.width)||row.width<32||row.width>768||!Number.isSafeInteger(row.height)||row.height<32||row.height>768||
     !groundedTime(row.finished_at,now)||!validArtworkProvenance(proof))throw Error('artwork_saved_evidence_invalid');
  saved.push({...row,proof});
 }
 if(new Set(saved.map(x=>x.id)).size!==saved.length)throw Error('artwork_saved_evidence_invalid');
 const reviewed=saved.filter(x=>['shortlisted','rejected'].includes(x.review_state)),rejected=reviewed.filter(x=>x.review_state==='rejected');
 const lines=[data.artwork_count+' recorded artwork runs. '+saved.length+' saved original'+(saved.length===1?'':'s')+' among '+data.items.length+' recent records.',
  'Independent reviews in these saved records: '+reviewed.length+' completed, '+rejected.length+' rejected, '+(saved.length-reviewed.length)+' not confirmed. '+data.shortlisted_count+' shortlisted across the recorded artwork library.'];
 const shown=saved.sort((a,b)=>b.finished_at-a.finished_at).slice(0,intent.latest===true?1:4),links=[];
 for(const [i,row] of shown.entries()){
  const label=ART_RECIPE[row.recipe]||'Artwork concept';
  lines.push('• '+label+' ('+row.width+' × '+row.height+') — '+artworkStatus(row.proof)+'.');
  if(['rejected','shortlisted'].includes(row.review_state)){
   lines.push('  '+row.reason);
   if(row.review_state==='shortlisted')lines.push('  Suggested use: '+row.recommendation+'. Not published.');
  }
  links.push({label:i===0?'Open latest saved artwork':'Open saved artwork '+(i+1),href:row.href});
 }
 if(saved.length>shown.length)lines.push('More saved originals are available in Creative Studio.');
 lines.push('Artwork lane: '+data.reserved_neuron_estimate_today+' / '+data.local_reservation_cap+' estimated neurons reserved today, not measured Cloudflare account usage. Read '+new Date(data.observed_at).toLocaleString()+'.');
 links.push({label:'Creative Studio',href:'/#workspace=creative'});
 return {text:lines.join('\n'),unavailable:false,links};
}

// Exact saved private workforce artifacts. A read-only preview is fetched
// only when explicitly requested and its original bytes match the index.
const fileId=/^[a-z0-9][a-z0-9-]{0,149}$/;
const fileText=(s,max=120)=>typeof s==='string'?s.trim().replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,max):'';
const filePeople=['Walter','Mike','Jane','Jesse','Gale','Gus','Saul','Hank'];
export async function groundedFiles(data,intent={},now=Date.now(),fetcher=fetch,crypt=globalThis.crypto){
 const employee=filePeople.includes(intent.employee)?intent.employee:null;
 if(data?.source!=='private_d1_artifact_index'||!groundedRecent(data.observed_at,now,300000)||!Array.isArray(data.items)||data.items.length>24||
    (employee&&data.query!==employee))throw Error('files_snapshot_unavailable');
 const candidates=data.items.filter(f=>!employee||f?.employee===employee);
 if(candidates.some(f=>!fileId.test(f?.id||'')||!artHash.test(f.output_sha256||'')||!fileText(f.title)||!fileText(f.employee))||new Set(candidates.map(f=>f.id)).size!==candidates.length)throw Error('files_snapshot_invalid');
 const rows=candidates;
 if(!rows.length)return {text:employee?'No saved deliverables for '+employee+' were returned by the private file index.':'No saved workforce deliverables were returned by the private file index.',links:[]};
 const shown=rows.slice(0,5),links=shown.map(f=>({label:fileText(f.title),href:'/api/hud/workforce/artifact/'+f.id+'/'+f.output_sha256}));
 const lines=[employee?'Latest saved deliverables from '+employee+':':'Latest saved workforce deliverables:'];
 for(const f of shown)lines.push('• '+fileText(f.title)+' — '+fileText(f.employee)+(['passed','failed','not_recorded'].includes(f.human_review)?' · '+({passed:'owner review passed',failed:'owner review failed',not_recorded:'owner review not recorded'})[f.human_review]:'')+'.');
 if(data.next)lines.push('More records are available in Files.');
 if(intent.preview===true){
  const first=shown[0];
  try{
   if(!Number.isSafeInteger(first.bytes)||first.bytes<1||first.bytes>120000||!crypt?.subtle)throw Error('artifact_preview_unavailable');
   const r=await fetcher(links[0].href,{method:'GET',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000)});
   if(!r.ok||!/^text\/plain(?:;|$)/i.test(r.headers.get('Content-Type')||'')||r.headers.get('X-ROVOR-Output-SHA256')!==first.output_sha256)throw Error('artifact_preview_unverified');
   const raw=await r.arrayBuffer();
   if(raw.byteLength!==first.bytes||raw.byteLength>120000)throw Error('artifact_preview_unverified');
   const digest=Array.from(new Uint8Array(await crypt.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join('');
   if(digest!==first.output_sha256)throw Error('artifact_preview_unverified');
   const chars=Array.from(new TextDecoder('utf-8',{fatal:true}).decode(raw)),excerpt=chars.slice(0,1200).join('');
   lines.push('Verified original excerpt — '+fileText(first.title)+':\n'+excerpt+(chars.length>1200?'\n[Preview ends; open the original for the full deliverable.]':''));
  }catch{lines.push('The saved file preview could not be independently verified. No output text was guessed or rerun.');}
 }
 lines.push('Read from the private file index at '+new Date(data.observed_at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})+'.');
 return {text:lines.join('\n'),links};
}
